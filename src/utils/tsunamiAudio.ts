import type { TsunamiRuntimeState } from '../game/tsunamiEngine';
import {
  computeCriticalStressAudioParams,
  computeMagnitudeRumbleParams,
  computeStructuralStressAudioParams,
} from './audioEngine';
import { ContextSfxBank, type SfxSampleKey } from './sfxSampleLoader';

/**
 * Hybrid Web Audio + natural acoustic MP3 soundscape for Tsunami Evacuation mode.
 */
export class TsunamiAudioEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private surfSrc: AudioBufferSourceNode | null = null;
  private roarSrc: AudioBufferSourceNode | null = null;
  private surfGain: GainNode | null = null;
  private surfFilter: BiquadFilterNode | null = null;
  private roarGain: GainNode | null = null;
  private roarFilter: BiquadFilterNode | null = null;
  private sirenLoopSrc: AudioBufferSourceNode | null = null;
  private sirenGain: GainNode | null = null;
  private sfxBank = new ContextSfxBank();
  private muted = false;
  private paused = false;
  private active = false;
  private heartbeatTimer = 0;
  private breathTimer = 0;
  private creakTimer = 0;
  private nextCreakWait = 1.6;
  private lastUpdateSec = 0;

  private stopSirenLoop(): void {
    if (this.sirenLoopSrc) {
      try {
        this.sirenLoopSrc.stop();
        this.sirenLoopSrc.disconnect();
      } catch {
        // ignore
      }
      this.sirenLoopSrc = null;
    }
  }

  public unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'closed') {
        this.ctx = null;
        this.active = false;
      } else {
        if (this.ctx.state === 'suspended') {
          void this.ctx.resume().catch(() => {});
        }
        return;
      }
    }
    if (typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      // 3s brown-ish ocean noise buffer
      const len = ctx.sampleRate * 3;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.04 * white) / 1.04;
        data[i] = Math.max(-1, Math.min(1, last * 2.8));
      }
      this.noiseBuffer = buf;

      // Surf channel
      const surfSrc = ctx.createBufferSource();
      surfSrc.buffer = buf;
      surfSrc.loop = true;
      const surfFilter = ctx.createBiquadFilter();
      surfFilter.type = 'lowpass';
      surfFilter.frequency.value = 320;
      const surfGain = ctx.createGain();
      surfGain.gain.value = 0.0;
      surfSrc.connect(surfFilter).connect(surfGain).connect(ctx.destination);
      surfSrc.start();
      this.surfSrc = surfSrc;
      this.surfFilter = surfFilter;
      this.surfGain = surfGain;

      // Deep wave roar / quake rumble channel
      const roarSrc = ctx.createBufferSource();
      roarSrc.buffer = buf;
      roarSrc.loop = true;
      const roarFilter = ctx.createBiquadFilter();
      roarFilter.type = 'lowpass';
      roarFilter.frequency.value = 110;
      const roarGain = ctx.createGain();
      roarGain.gain.value = 0.0;
      roarSrc.connect(roarFilter).connect(roarGain).connect(ctx.destination);
      roarSrc.start();
      this.roarSrc = roarSrc;
      this.roarFilter = roarFilter;
      this.roarGain = roarGain;

      // Coastal warning siren bus (fed by looping sfxCoastalSiren.mp3)
      const sirenGain = ctx.createGain();
      sirenGain.gain.value = 0.0;
      sirenGain.connect(ctx.destination);
      this.sirenGain = sirenGain;

      this.active = true;
      this.sfxBank.preload(ctx, [
        'sfxCoastalSiren',
        'sfxRescueChime',
        'sfxMedkitRelief',
        'sfxQuizErr',
        'sfxVictory',
      ]);
    } catch {
      this.ctx = null;
      this.active = false;
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.stopSirenLoop();
      if (this.ctx && this.ctx.state !== 'closed') {
        const now = this.ctx.currentTime;
        this.surfGain?.gain.setTargetAtTime(0, now, 0.08);
        this.roarGain?.gain.setTargetAtTime(0, now, 0.08);
        this.sirenGain?.gain.setTargetAtTime(0, now, 0.08);
      }
    }
  }

  public pause(): void {
    this.paused = true;
    this.heartbeatTimer = 0;
    this.breathTimer = 0;
    this.creakTimer = 0;
    this.stopSirenLoop();
    if (!this.ctx || this.ctx.state === 'closed') return;
    const now = this.ctx.currentTime;
    this.surfGain?.gain.setTargetAtTime(0, now, 0.08);
    this.roarGain?.gain.setTargetAtTime(0, now, 0.08);
    this.sirenGain?.gain.setTargetAtTime(0, now, 0.08);
  }

  public reset(): void {
    this.lastUpdateSec = 0;
    this.heartbeatTimer = 0;
    this.breathTimer = 0;
    this.creakTimer = 0;
    this.nextCreakWait = 1.6;
    this.stopSirenLoop();
    if (!this.ctx || this.ctx.state === 'closed') return;
    const now = this.ctx.currentTime;
    try {
      this.surfGain?.gain.cancelScheduledValues(now);
      this.surfGain?.gain.setValueAtTime(0, now);
      this.roarGain?.gain.cancelScheduledValues(now);
      this.roarGain?.gain.setValueAtTime(0, now);
      this.sirenGain?.gain.cancelScheduledValues(now);
      this.sirenGain?.gain.setValueAtTime(0, now);
    } catch {
      // ignore
    }
  }

  public update(
    state: TsunamiRuntimeState,
    timeSec: number,
    paused: boolean,
    health = 100,
    magnitude = 7.4,
  ): void {
    this.paused = paused;
    if (
      !this.active ||
      !this.ctx ||
      this.ctx.state === 'closed' ||
      !this.surfGain ||
      !this.surfFilter ||
      !this.roarGain ||
      !this.roarFilter ||
      !this.sirenGain
    ) {
      return;
    }
    const now = this.ctx.currentTime;
    const dt = Math.max(0, Math.min(0.25, timeSec - this.lastUpdateSec));
    this.lastUpdateSec = timeSec;
    if (this.muted || paused) {
      this.heartbeatTimer = 0;
      this.breathTimer = 0;
      this.creakTimer = 0;
      this.stopSirenLoop();
      this.surfGain.gain.setTargetAtTime(0, now, 0.12);
      this.roarGain.gain.setTargetAtTime(0, now, 0.12);
      this.sirenGain.gain.setTargetAtTime(0, now, 0.12);
      return;
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }

    // Rhythmic surf modulates softer during drawback hiss, louder as wave nears
    const wavePulse = 0.5 + 0.5 * Math.sin(timeSec * 0.9);
    const surfVol =
      state.phase === 'receding'
        ? 0.055 + state.drawbackRatio * 0.04
        : 0.085 + wavePulse * 0.06;
    const surfFreq = state.phase === 'receding' ? 680 : 280 + wavePulse * 240;
    this.surfGain.gain.setTargetAtTime(surfVol, now, 0.18);
    this.surfFilter.frequency.setTargetAtTime(surfFreq, now, 0.22);

    // Dynamic rumble for earthquake (scaled by chosen magnitude) & roaring tsunami wall
    const quakeRumble = computeMagnitudeRumbleParams(magnitude, state.quakeIntensity);
    const roarLevel = Math.max(
      quakeRumble.brownGain * 0.65,
      state.phase === 'approaching' ? 0.16 + Math.min(0.28, state.waveHeightM * 0.018) : 0,
      state.phase === 'inundation' ? 0.42 : 0,
    );
    const roarFreq =
      state.phase === 'inundation'
        ? 210
        : state.quakeIntensity > 0.18
          ? quakeRumble.brownCutoffHz * 0.85
          : 140;
    this.roarGain.gain.setTargetAtTime(roarLevel, now, 0.15);
    this.roarFilter.frequency.setTargetAtTime(roarFreq, now, 0.18);

    // Coastal village timber & corrugated-roof creaks during seismic shaking
    const structFx = computeStructuralStressAudioParams(magnitude, state.quakeIntensity, 'house');
    if (structFx.active) {
      this.creakTimer += dt;
      if (this.creakTimer >= this.nextCreakWait) {
        this.creakTimer = 0;
        this.nextCreakWait = structFx.creakIntervalSec * (0.8 + Math.random() * 0.55);
        this.playCoastalStructureCreak(structFx.creakIntensity, structFx.pitchMul);
      }
    } else {
      this.creakTimer = 0;
    }

    // Coastal warning siren: looping distant atmospheric MP3 horn
    if (state.sirenActive) {
      if (!this.sirenLoopSrc) {
        const buf = this.sfxBank.get('sfxCoastalSiren');
        if (buf) {
          try {
            const src = this.ctx.createBufferSource();
            src.buffer = buf;
            src.loop = true;
            src.connect(this.sirenGain);
            src.start(now);
            this.sirenLoopSrc = src;
          } catch {
            // ignore race
          }
        } else {
          void this.sfxBank.load(this.ctx, 'sfxCoastalSiren');
        }
      }
      this.sirenGain.gain.setTargetAtTime(0.18, now, 0.2);
    } else {
      this.sirenGain.gain.setTargetAtTime(0, now, 0.18);
      if (this.sirenLoopSrc && this.sirenGain.gain.value < 0.002) {
        try {
          this.sirenLoopSrc.stop();
          this.sirenLoopSrc.disconnect();
        } catch {
          // ignore
        }
        this.sirenLoopSrc = null;
      }
    }

    // Critical HP heartbeat & tense breathing
    const stressFx = computeCriticalStressAudioParams(health, state.quakeIntensity);
    if (stressFx.heartbeatActive) {
      this.heartbeatTimer += dt;
      if (this.heartbeatTimer >= stressFx.heartbeatIntervalSec) {
        this.heartbeatTimer = 0;
        this.playHeartbeat(stressFx.heartbeatGain);
      }
    } else {
      this.heartbeatTimer = 0;
    }
    if (stressFx.breathActive) {
      this.breathTimer += dt;
      if (this.breathTimer >= stressFx.breathIntervalSec) {
        this.breathTimer = 0;
        this.playTenseBreath(stressFx.breathGain, stressFx.breathDurationSec);
      }
    } else {
      this.breathTimer = 0;
    }
  }

  private playCoastalStructureCreak(intensity: number, pitchMul: number): void {
    if (this.muted || !this.ctx || this.ctx.state === 'closed' || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const inten = Math.max(0.25, Math.min(1.2, intensity));
    const pm = Math.max(0.65, Math.min(1.3, pitchMul));

    const groan = this.ctx.createOscillator();
    groan.type = 'triangle';
    const base = (108 + Math.random() * 64) * pm;
    groan.frequency.setValueAtTime(base, now);
    groan.frequency.linearRampToValueAtTime(base * 0.72, now + 0.44);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = base * 2.8;
    bp.Q.value = 6.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.068 * inten, now + 0.06);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    groan.connect(bp).connect(g).connect(this.ctx.destination);
    groan.start(now);
    groan.stop(now + 0.5);

    const rattle = this.ctx.createBufferSource();
    rattle.buffer = this.noiseBuffer;
    const rbp = this.ctx.createBiquadFilter();
    rbp.type = 'bandpass';
    rbp.frequency.value = (1350 + Math.random() * 720) * pm;
    rbp.Q.value = 4.2;
    const rg = this.ctx.createGain();
    rg.gain.setValueAtTime(0.001, now + 0.08);
    rg.gain.linearRampToValueAtTime(0.048 * inten, now + 0.1);
    rg.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    rattle.connect(rbp).connect(rg).connect(this.ctx.destination);
    rattle.start(now + 0.08, Math.random() * 1.1, 0.18);
  }

  private playHeartbeat(volume: number): void {
    if (this.muted || !this.ctx || this.ctx.state === 'closed') return;
    const now = this.ctx.currentTime;
    const thump = (offset: number, amp: number, freq: number) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + offset);
      osc.frequency.exponentialRampToValueAtTime(28, now + offset + 0.11);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(amp, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.14);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.15);
    };
    thump(0, volume, 64);
    thump(0.2, volume * 0.72, 54);
  }

  private playTenseBreath(volume: number, durationSec: number): void {
    if (this.muted || !this.ctx || !this.noiseBuffer || this.ctx.state === 'closed') return;
    const now = this.ctx.currentTime;
    const half = durationSec * 0.48;
    const phase = (offset: number, dur: number, f0: number, f1: number, amp: number) => {
      if (!this.ctx || !this.noiseBuffer) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(f0, now + offset);
      bp.frequency.linearRampToValueAtTime(f1, now + offset + dur);
      bp.Q.value = 1.9;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0008, now + offset);
      g.gain.linearRampToValueAtTime(amp, now + offset + dur * 0.32);
      g.gain.exponentialRampToValueAtTime(0.0008, now + offset + dur);
      src.connect(bp).connect(g).connect(this.ctx.destination);
      src.start(now + offset, Math.random() * 1.2, dur + 0.04);
    };
    phase(0, half, 920, 1520, volume * 0.85);
    phase(half + 0.08, half * 1.15, 1180, 620, volume);
  }

  public playChime(kind: 'rescue' | 'medkit' | 'quiz_ok' | 'quiz_err' | 'victory'): void {
    if (this.muted || (this.paused && kind !== 'victory' && kind !== 'quiz_ok' && kind !== 'quiz_err') || !this.ctx || this.ctx.state === 'closed') return;
    const ctxRef = this.ctx;
    const key: SfxSampleKey =
      kind === 'victory'
        ? 'sfxVictory'
        : kind === 'medkit'
          ? 'sfxMedkitRelief'
          : kind === 'quiz_err'
            ? 'sfxQuizErr'
            : 'sfxRescueChime';
    const volume = kind === 'victory' ? 0.42 : kind === 'medkit' ? 0.4 : 0.34;
    const rate = kind === 'quiz_ok' ? 1.08 : 1.0;

    const trigger = (buf: AudioBuffer) => {
      if (this.muted || !this.ctx || this.ctx !== ctxRef || ctxRef.state === 'closed') return;
      try {
        const src = ctxRef.createBufferSource();
        src.buffer = buf;
        src.playbackRate.value = rate;
        const g = ctxRef.createGain();
        g.gain.value = volume;
        src.connect(g).connect(ctxRef.destination);
        src.start();
      } catch {
        // ignore playback race
      }
    };

    const cached = this.sfxBank.get(key);
    if (cached) {
      trigger(cached);
    } else {
      void this.sfxBank.load(ctxRef, key).then((buf) => {
        if (buf) trigger(buf);
      });
    }
  }

  public playElectricZap(): void {
    if (this.muted || this.paused || !this.ctx || this.ctx.state === 'closed') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const bp = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.linearRampToValueAtTime(62, now + 0.16);
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(920, now);
    bp.Q.value = 1.6;
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(bp).connect(g).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);

    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 3200;
      bp.Q.value = 2.4;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.09, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      src.connect(bp).connect(ng).connect(this.ctx.destination);
      src.start(now);
      src.stop(now + 0.2);
    }
  }

  public playDebrisImpact(strength = 0.85): void {
    if (this.muted || this.paused || !this.ctx || this.ctx.state === 'closed' || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const s = Math.max(0.2, Math.min(1.2, strength));
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(340, now);
    lp.frequency.exponentialRampToValueAtTime(85, now + 0.36);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.24 * s, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    src.connect(lp).connect(g).connect(this.ctx.destination);
    src.start(now);
    src.stop(now + 0.44);
  }

  public dispose(): void {
    this.active = false;
    try {
      this.surfSrc?.stop();
      this.roarSrc?.stop();
      this.sirenLoopSrc?.stop();
      void this.ctx?.close().catch(() => {});
    } catch {
      // ignore
    }
    this.sfxBank.clear();
    this.ctx = null;
    this.noiseBuffer = null;
    this.surfSrc = null;
    this.roarSrc = null;
    this.surfGain = null;
    this.roarGain = null;
    this.sirenLoopSrc = null;
    this.sirenGain = null;
  }
}
