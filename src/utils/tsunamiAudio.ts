import type { TsunamiRuntimeState } from '../game/tsunamiEngine';

/**
 * Procedural Web Audio soundscape for Tsunami Evacuation mode.
 * Zero external MP3 assets: ocean surf, drawback hiss, coastal siren, approaching roar, and quake rumble.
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
  private sirenOsc: OscillatorNode | null = null;
  private sirenGain: GainNode | null = null;
  private muted = false;
  private active = false;

  public unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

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

    // Coastal warning siren oscillator
    const sirenOsc = ctx.createOscillator();
    sirenOsc.type = 'triangle';
    sirenOsc.frequency.value = 540;
    const sirenGain = ctx.createGain();
    sirenGain.gain.value = 0.0;
    sirenOsc.connect(sirenGain).connect(ctx.destination);
    sirenOsc.start();
    this.sirenOsc = sirenOsc;
    this.sirenGain = sirenGain;

    this.active = true;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted && this.ctx) {
      const now = this.ctx.currentTime;
      this.surfGain?.gain.setTargetAtTime(0, now, 0.08);
      this.roarGain?.gain.setTargetAtTime(0, now, 0.08);
      this.sirenGain?.gain.setTargetAtTime(0, now, 0.08);
    }
  }

  public update(state: TsunamiRuntimeState, timeSec: number, paused: boolean): void {
    if (!this.active || !this.ctx || !this.surfGain || !this.surfFilter || !this.roarGain || !this.roarFilter || !this.sirenOsc || !this.sirenGain) {
      return;
    }
    const now = this.ctx.currentTime;
    if (this.muted || paused) {
      this.surfGain.gain.setTargetAtTime(0, now, 0.12);
      this.roarGain.gain.setTargetAtTime(0, now, 0.12);
      this.sirenGain.gain.setTargetAtTime(0, now, 0.12);
      return;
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

    // Rumble for earthquake & roaring tsunami wall
    const roarLevel = Math.max(
      state.quakeIntensity * 0.34,
      state.phase === 'approaching' ? 0.16 + Math.min(0.28, state.waveHeightM * 0.018) : 0,
      state.phase === 'inundation' ? 0.42 : 0,
    );
    const roarFreq = state.phase === 'inundation' ? 210 : state.quakeIntensity > 0.2 ? 95 : 140;
    this.roarGain.gain.setTargetAtTime(roarLevel, now, 0.15);
    this.roarFilter.frequency.setTargetAtTime(roarFreq, now, 0.18);

    // Coastal warning siren: slow warble 480Hz <-> 760Hz
    if (state.sirenActive) {
      const warble = 0.5 + 0.5 * Math.sin(timeSec * 2.1);
      this.sirenOsc.frequency.setTargetAtTime(480 + warble * 280, now, 0.08);
      this.sirenGain.gain.setTargetAtTime(0.055, now, 0.14);
    } else {
      this.sirenGain.gain.setTargetAtTime(0, now, 0.18);
    }
  }

  public playChime(kind: 'rescue' | 'quiz_ok' | 'quiz_err' | 'victory'): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const notes =
      kind === 'victory'
        ? [523.25, 659.25, 783.99, 1046.5]
        : kind === 'rescue'
          ? [587.33, 880]
          : kind === 'quiz_ok'
            ? [659.25, 880]
            : [280, 220];

    notes.forEach((freq, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = kind === 'quiz_err' ? 'sawtooth' : 'triangle';
      osc.frequency.value = freq;
      const start = now + idx * 0.1;
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(kind === 'quiz_err' ? 0.06 : 0.1, start + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.24);
      osc.connect(g).connect(this.ctx.destination);
      osc.start(start);
      osc.stop(start + 0.26);
    });
  }

  public dispose(): void {
    this.active = false;
    try {
      this.surfSrc?.stop();
      this.roarSrc?.stop();
      this.sirenOsc?.stop();
      void this.ctx?.close().catch(() => {});
    } catch {
      // ignore
    }
    this.ctx = null;
    this.noiseBuffer = null;
    this.surfSrc = null;
    this.roarSrc = null;
    this.surfGain = null;
    this.roarGain = null;
    this.sirenOsc = null;
    this.sirenGain = null;
  }
}
