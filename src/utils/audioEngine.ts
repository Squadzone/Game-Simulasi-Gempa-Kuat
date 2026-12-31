export interface MagnitudeRumbleParams {
  freqA: number;
  freqB: number;
  lowpassHz: number;
  lowpassQ: number;
  oscGain: number;
  brownCutoffHz: number;
  brownGain: number;
  deepCutoffHz: number;
  deepGain: number;
}

/**
 * Pure helper mapping earthquake magnitude (M 0.0 - M 9.1+) and current shaking intensity
 * to Web Audio API oscillator frequencies, low-pass cutoff/Q, and rumble gains.
 */
export function computeMagnitudeRumbleParams(
  magnitude: number,
  intensity: number,
): MagnitudeRumbleParams {
  const safeInt = Math.max(0, Math.min(1.5, Number.isFinite(intensity) ? intensity : 0));
  const safeMag = Math.max(0, Number.isFinite(magnitude) ? magnitude : 0);
  const magNorm = Math.min(1, safeMag / 9.1);
  const active = safeInt > 0.015;

  // Higher magnitude lowers fundamental sub-bass slightly while opening resonant roar
  const freqA = 24 + (1 - magNorm) * 14 + safeInt * 12;
  const freqB = 36 + (1 - magNorm) * 18 + safeInt * 18;
  const lowpassHz = 58 + magNorm * 110 + safeInt * 95;
  const lowpassQ = 1.1 + magNorm * 1.9;
  const pwr = safeInt * safeInt;

  const oscGain = active
    ? Math.min(0.62, (0.03 + pwr * 0.34) * (0.55 + magNorm * 0.78))
    : 0;
  const brownCutoffHz = 72 + magNorm * 145 + safeInt * 155;
  const brownGain = active
    ? Math.min(0.68, (0.05 + safeInt * 0.46) * (0.52 + magNorm * 0.8))
    : 0;
  const deepCutoffHz = 46 + magNorm * 38 + safeInt * 42;
  const deepGain = active
    ? Math.min(0.58, (0.06 + pwr * 0.38) * (0.5 + magNorm * 0.82))
    : 0;

  return {
    freqA,
    freqB,
    lowpassHz,
    lowpassQ,
    oscGain,
    brownCutoffHz,
    brownGain,
    deepCutoffHz,
    deepGain,
  };
}

export type SirenVariant = 'office_warble' | 'klaxon_pulse' | 'school_bell';
export type RubbleMaterial = 'plaster' | 'gravel' | 'glass_dust';
export type NpcPanicType = 'shout' | 'gasp' | 'call' | 'pant';

export interface EvacuationSirenParams {
  frequency: number;
  subFrequency: number;
  gain: number;
  subGain: number;
  filterCutoff: number;
  filterQ: number;
}

/**
 * Pure helper calculating frequency modulation and attenuation for emergency evacuation siren.
 * Supports:
 * - 'office_warble': Smooth 660Hz–980Hz FM sweep over 1.1s cycle.
 * - 'klaxon_pulse': Alternating hi-lo horn (820Hz / 540Hz) for urgent stairwell/corridor alarm.
 * - 'school_bell': Vibrating electric school bell (0.7s ring / 0.3s gap with metallic partial).
 */
export function computeEvacuationSirenParams(
  active: boolean,
  elapsedSec: number,
  volume = 0.22,
  inCourtyard = false,
  variant: SirenVariant = 'office_warble',
): EvacuationSirenParams {
  if (!active) {
    return {
      frequency: 660,
      subFrequency: 990,
      gain: 0,
      subGain: 0,
      filterCutoff: 1600,
      filterQ: 2.2,
    };
  }
  const safeVol = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0.22));
  const safeTime = Math.max(0, Number.isFinite(elapsedSec) ? elapsedSec : 0);

  let frequency = 660;
  let subFrequency = 990;
  let env = 1;
  let subRatio = 0;
  let indoorCutoff = 2500;
  let indoorQ = 2.5;

  if (variant === 'klaxon_pulse') {
    const step = (safeTime % 0.96) / 0.96;
    const isHi = step < 0.46;
    const gap = step >= 0.44 && step < 0.5 || step >= 0.92;
    frequency = isHi ? 820 : 540;
    subFrequency = isHi ? 410 : 270;
    env = gap ? 0.12 : 1.0;
    subRatio = 0.32;
    indoorCutoff = 2100;
    indoorQ = 2.1;
  } else if (variant === 'school_bell') {
    const cycle = safeTime % 1.05;
    const ringing = cycle < 0.72;
    const hammerJitter = ringing ? Math.sin(safeTime * 2 * Math.PI * 19) : 0;
    frequency = 1180 + hammerJitter * 42;
    subFrequency = 1795 - hammerJitter * 55;
    env = ringing ? 0.78 + 0.22 * Math.abs(hammerJitter) : 0.0;
    subRatio = 0.55;
    indoorCutoff = 3400;
    indoorQ = 3.2;
  } else {
    const cycle = (safeTime % 1.1) / 1.1;
    const mod = 0.5 - 0.5 * Math.cos(cycle * Math.PI * 2);
    frequency = 660 + mod * 320;
    subFrequency = frequency * 1.5;
    subRatio = 0.1;
    indoorCutoff = 2500;
    indoorQ = 2.5;
  }

  const finalGain = (inCourtyard ? safeVol * 0.38 : safeVol) * env;
  const subGain = finalGain * subRatio;
  const filterCutoff = inCourtyard ? Math.min(indoorCutoff, 1150) : indoorCutoff;
  const filterQ = inCourtyard ? 1.6 : indoorQ;

  return {
    frequency,
    subFrequency,
    gain: finalGain,
    subGain,
    filterCutoff,
    filterQ,
  };
}

export interface LightRubbleGrainParams {
  delaySec: number;
  durationSec: number;
  noiseBandHz: number;
  noiseGain: number;
  tinkFreqHz: number;
  tinkGain: number;
}

/**
 * Pure helper computing acoustic micro-grain scatter properties for falling plaster,
 * rolling gravel pebbles, and fine shattered glass dust.
 */
export function computeLightRubbleGrain(
  grainIndex: number,
  totalGrains: number,
  intensity = 0.6,
  material: RubbleMaterial = 'plaster',
): LightRubbleGrainParams {
  const safeTot = Math.max(1, Math.floor(Number.isFinite(totalGrains) ? totalGrains : 6));
  const idx = Math.max(0, Math.min(safeTot - 1, Number.isFinite(grainIndex) ? grainIndex : 0));
  const safeInt = Math.max(0.1, Math.min(1.5, Number.isFinite(intensity) ? intensity : 0.6));

  const progress = idx / safeTot;
  const delaySec = progress * 0.38 + (idx % 3) * 0.035;
  const durationScale = material === 'gravel' ? 1.25 : material === 'glass_dust' ? 0.8 : 1.0;
  const durationSec = (0.08 + (1 - progress) * 0.12 * safeInt) * durationScale;

  let noiseBandHz = 1400 + ((idx * 377) % 1900);
  let noiseGain = (0.05 + 0.08 * (1 - progress * 0.6)) * safeInt;
  let tinkFreqHz = 2200 + ((idx * 563) % 2400);
  let tinkGain = (idx % 2 === 0 ? 0.04 : 0.02) * safeInt;

  if (material === 'gravel') {
    noiseBandHz = 620 + ((idx * 241) % 980);
    noiseGain = (0.075 + 0.095 * (1 - progress * 0.5)) * safeInt;
    tinkFreqHz = 950 + ((idx * 317) % 1100);
    tinkGain = (idx % 2 === 0 ? 0.05 : 0.028) * safeInt;
  } else if (material === 'glass_dust') {
    noiseBandHz = 2900 + ((idx * 521) % 2400);
    noiseGain = (0.045 + 0.07 * (1 - progress * 0.55)) * safeInt;
    tinkFreqHz = 3600 + ((idx * 733) % 2800);
    tinkGain = (0.048 + (idx % 3 === 0 ? 0.022 : 0)) * safeInt;
  }

  return {
    delaySec,
    durationSec,
    noiseBandHz,
    noiseGain,
    tinkFreqHz,
    tinkGain,
  };
}

export interface NpcPanicVocalParams {
  basePitchHz: number;
  peakPitchHz: number;
  formantF1Hz: number;
  formantF2Hz: number;
  durationSec: number;
  aspirationNoiseGain: number;
  vocalGain: number;
}

/**
 * Pure helper calculating formant synthesis vocal parameters (pitch, F1/F2 formants, aspiration)
 * across male, female, and child voice characteristics and panic intent (shout, gasp, call, pant).
 */
export function computeNpcPanicVocalParams(
  gender: 'male' | 'female' | 'child' = 'female',
  type: NpcPanicType = 'shout',
  voiceSeed = 0,
): NpcPanicVocalParams {
  let basePitchHz = 250;
  let formantF1Hz = 850;
  let formantF2Hz = 1850;

  if (gender === 'male') {
    basePitchHz = 160;
    formantF1Hz = 700;
    formantF2Hz = 1350;
  } else if (gender === 'child') {
    basePitchHz = 340;
    formantF1Hz = 980;
    formantF2Hz = 2200;
  }

  // Deterministic subtle voice individuality (±8%) while preserving child > female > male hierarchy
  const safeSeed = Number.isFinite(voiceSeed) ? Math.max(-1, Math.min(1, voiceSeed)) : 0;
  const pitchMult = 1 + safeSeed * 0.08;
  basePitchHz *= pitchMult;
  formantF1Hz *= 1 + safeSeed * 0.04;
  formantF2Hz *= 1 + safeSeed * 0.04;

  let durationSec = 0.42;
  let peakPitchHz = basePitchHz * 1.9;
  let aspirationNoiseGain = 0.05;
  let vocalGain = 0.26;

  if (type === 'gasp') {
    durationSec = 0.26;
    peakPitchHz = basePitchHz * 1.3;
    aspirationNoiseGain = 0.08;
    vocalGain = 0.14;
  } else if (type === 'pant') {
    durationSec = 0.22;
    peakPitchHz = basePitchHz * 1.12;
    aspirationNoiseGain = 0.11;
    vocalGain = 0.06;
  } else if (type === 'call') {
    durationSec = 0.65;
    peakPitchHz = basePitchHz * 1.6;
    aspirationNoiseGain = 0.03;
    vocalGain = 0.25;
  }

  return {
    basePitchHz,
    peakPitchHz,
    formantF1Hz,
    formantF2Hz,
    durationSec,
    aspirationNoiseGain,
    vocalGain,
  };
}

/**
 * Procedural Web Audio API sound engine for Simulasi Gempa Kuat (M 9.1).
 * Zero external MP3 files; initializes safely on first user gesture.
 */
export class EarthquakeAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;

  private rumbleOscA: OscillatorNode | null = null;
  private rumbleOscB: OscillatorNode | null = null;
  private rumbleFilter: BiquadFilterNode | null = null;
  private rumbleOscGain: GainNode | null = null;

  private brownSource: AudioBufferSourceNode | null = null;
  private brownDeepSource: AudioBufferSourceNode | null = null;
  private rattleSource: AudioBufferSourceNode | null = null;
  private brownNoiseGain: GainNode | null = null;
  private brownNoiseFilter: BiquadFilterNode | null = null;
  private brownDeepGain: GainNode | null = null;
  private brownDeepFilter: BiquadFilterNode | null = null;
  private lfoOscA: OscillatorNode | null = null;
  private lfoOscB: OscillatorNode | null = null;

  private humOscA: OscillatorNode | null = null;
  private humOscB: OscillatorNode | null = null;
  private humGain: GainNode | null = null;

  private rattleGain: GainNode | null = null;
  private steamGain: GainNode | null = null;
  private steamFilter: BiquadFilterNode | null = null;
  private steamSource: AudioBufferSourceNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private sirenOsc: OscillatorNode | null = null;
  private sirenSubOsc: OscillatorNode | null = null;
  private sirenFilter: BiquadFilterNode | null = null;
  private sirenGain: GainNode | null = null;
  private sirenSubGain: GainNode | null = null;
  private sirenStartTime = 0;
  private sirenBurstUntil = 0;

  private muted = false;
  private paused = false;
  private initialized = false;
  private heartbeatTimer = 0;
  private powerWasOn = true;
  private outcomeNodes: Array<{ osc: OscillatorNode; gain: GainNode }> = [];

  public isMuted(): boolean {
    return this.muted;
  }

  public init(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state !== 'running' && this.ctx.state !== 'closed' && !this.paused) {
        void this.ctx.resume();
      }
      return;
    }

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.85;
      master.connect(ctx.destination);
      this.masterGain = master;

      // Short procedural room impulse reverb
      const reverb = ctx.createConvolver();
      reverb.buffer = this.createImpulseResponse(ctx, 1.35, 2.8);
      const reverbGain = ctx.createGain();
      reverbGain.gain.value = 0.28;
      reverb.connect(reverbGain);
      reverbGain.connect(master);
      this.reverbNode = reverb;

      // Reusable white noise buffer
      this.noiseBuffer = this.createWhiteNoiseBuffer(ctx, 2.5);

      // Sub-bass earthquake rumble (dual oscillators 34Hz & 51Hz)
      const rumbleOscA = ctx.createOscillator();
      rumbleOscA.type = 'sine';
      rumbleOscA.frequency.value = 34;

      const rumbleOscB = ctx.createOscillator();
      rumbleOscB.type = 'triangle';
      rumbleOscB.frequency.value = 51;

      const rumbleFilter = ctx.createBiquadFilter();
      rumbleFilter.type = 'lowpass';
      rumbleFilter.frequency.value = 95;
      rumbleFilter.Q.value = 1.4;

      const rumbleOscGain = ctx.createGain();
      rumbleOscGain.gain.value = 0.0;

      rumbleOscA.connect(rumbleFilter);
      rumbleOscB.connect(rumbleFilter);
      rumbleFilter.connect(rumbleOscGain);
      rumbleOscGain.connect(master);
      rumbleOscA.start();
      rumbleOscB.start();

      this.rumbleOscA = rumbleOscA;
      this.rumbleOscB = rumbleOscB;
      this.rumbleFilter = rumbleFilter;
      this.rumbleOscGain = rumbleOscGain;

      // Low-pass filtered brown noise for tectonic roar
      const brownBuffer = this.createBrownNoiseBuffer(ctx, 3.0);
      const brownSource = ctx.createBufferSource();
      brownSource.buffer = brownBuffer;
      brownSource.loop = true;

      const brownFilter = ctx.createBiquadFilter();
      brownFilter.type = 'lowpass';
      brownFilter.frequency.value = 120;
      brownFilter.Q.value = 1.4;

      const brownGain = ctx.createGain();
      brownGain.gain.value = 0.0;

      brownSource.connect(brownFilter);
      brownFilter.connect(brownGain);
      brownGain.connect(master);
      brownSource.start();

      this.brownSource = brownSource;
      this.brownNoiseFilter = brownFilter;
      this.brownNoiseGain = brownGain;

      // Secondary deeper brown-noise body layer for organic tectonic weight
      const brownDeepSrc = ctx.createBufferSource();
      brownDeepSrc.buffer = brownBuffer;
      brownDeepSrc.loop = true;

      const brownDeepFilter = ctx.createBiquadFilter();
      brownDeepFilter.type = 'lowpass';
      brownDeepFilter.frequency.value = 68;
      brownDeepFilter.Q.value = 2.0;

      const brownDeepGain = ctx.createGain();
      brownDeepGain.gain.value = 0.0;

      brownDeepSrc.connect(brownDeepFilter);
      brownDeepFilter.connect(brownDeepGain);
      brownDeepGain.connect(master);
      brownDeepSrc.start();

      this.brownDeepSource = brownDeepSrc;
      this.brownDeepFilter = brownDeepFilter;
      this.brownDeepGain = brownDeepGain;

      // Subtle random-feeling dual LFO oscillators modulating rumble filter & sub-bass pitch
      const lfoA = ctx.createOscillator();
      lfoA.type = 'sine';
      lfoA.frequency.value = 0.37;
      const lfoAGain = ctx.createGain();
      lfoAGain.gain.value = 24;
      lfoA.connect(lfoAGain);
      lfoAGain.connect(brownFilter.frequency);
      lfoA.start();

      const lfoB = ctx.createOscillator();
      lfoB.type = 'triangle';
      lfoB.frequency.value = 0.21;
      const lfoBGain = ctx.createGain();
      lfoBGain.gain.value = 5.5;
      lfoB.connect(lfoBGain);
      lfoBGain.connect(rumbleOscA.frequency);
      lfoB.start();

      this.lfoOscA = lfoA;
      this.lfoOscB = lfoB;

      // High-frequency metallic / glass rattle layer
      const rattleSource = ctx.createBufferSource();
      rattleSource.buffer = this.noiseBuffer;
      rattleSource.loop = true;

      const rattleFilter = ctx.createBiquadFilter();
      rattleFilter.type = 'bandpass';
      rattleFilter.frequency.value = 2600;
      rattleFilter.Q.value = 4.2;

      const rattleGain = ctx.createGain();
      rattleGain.gain.value = 0.0;

      rattleSource.connect(rattleFilter);
      rattleFilter.connect(rattleGain);
      rattleGain.connect(master);
      rattleSource.start();

      this.rattleSource = rattleSource;
      this.rattleGain = rattleGain;

      // Pressurized steam / water pipe hiss layer (corridor obstacle 3)
      const steamSource = ctx.createBufferSource();
      steamSource.buffer = this.noiseBuffer;
      steamSource.loop = true;

      const steamFilter = ctx.createBiquadFilter();
      steamFilter.type = 'bandpass';
      steamFilter.frequency.value = 3400;
      steamFilter.Q.value = 0.85;

      const steamGain = ctx.createGain();
      steamGain.gain.value = 0.0;

      steamSource.connect(steamFilter);
      steamFilter.connect(steamGain);
      steamGain.connect(master);
      steamSource.start();

      this.steamSource = steamSource;
      this.steamFilter = steamFilter;
      this.steamGain = steamGain;

      // Subtle fluorescent lamp electrical hum (60Hz + 120Hz)
      const humOscA = ctx.createOscillator();
      humOscA.type = 'sawtooth';
      humOscA.frequency.value = 60;

      const humOscB = ctx.createOscillator();
      humOscB.type = 'sine';
      humOscB.frequency.value = 120;

      const humFilter = ctx.createBiquadFilter();
      humFilter.type = 'bandpass';
      humFilter.frequency.value = 120;
      humFilter.Q.value = 3.0;

      const humGain = ctx.createGain();
      humGain.gain.value = 0.018;

      humOscA.connect(humFilter);
      humOscB.connect(humFilter);
      humFilter.connect(humGain);
      humGain.connect(master);
      humOscA.start();
      humOscB.start();

      this.humOscA = humOscA;
      this.humOscB = humOscB;
      this.humGain = humGain;

      // Continuous building evacuation siren (oscillator + harmonic/bell sub layer)
      const sirenOsc = ctx.createOscillator();
      sirenOsc.type = 'sawtooth';
      sirenOsc.frequency.value = 660;

      const sirenSubOsc = ctx.createOscillator();
      sirenSubOsc.type = 'triangle';
      sirenSubOsc.frequency.value = 990;

      const sirenFilter = ctx.createBiquadFilter();
      sirenFilter.type = 'bandpass';
      sirenFilter.frequency.value = 1850;
      sirenFilter.Q.value = 2.4;

      const sirenGain = ctx.createGain();
      sirenGain.gain.value = 0.0;

      const sirenSubGain = ctx.createGain();
      sirenSubGain.gain.value = 0.0;

      sirenOsc.connect(sirenFilter);
      sirenFilter.connect(sirenGain);
      sirenGain.connect(master);
      sirenGain.connect(reverbGain);

      sirenSubOsc.connect(sirenFilter);
      sirenSubOsc.connect(sirenSubGain);
      sirenSubGain.connect(master);
      sirenSubGain.connect(reverbGain);

      sirenOsc.start();
      sirenSubOsc.start();

      this.sirenOsc = sirenOsc;
      this.sirenSubOsc = sirenSubOsc;
      this.sirenFilter = sirenFilter;
      this.sirenGain = sirenGain;
      this.sirenSubGain = sirenSubGain;
      this.sirenStartTime = ctx.currentTime;

      this.initialized = true;
    } catch {
      // Fail gracefully if Web Audio is unavailable
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      const target = muted || this.paused ? 0 : 0.85;
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.05);
    }
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.stopLoopLayers();
    } else if (this.ctx && this.ctx.state !== 'running' && this.ctx.state !== 'closed' && !this.muted) {
      void this.ctx.resume().catch(() => {});
    }
    if (this.masterGain && this.ctx) {
      const target = this.muted || paused ? 0 : 0.85;
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.05);
    }
  }

  public stopOutcomeStings(): void {
    for (const item of this.outcomeNodes) {
      try {
        item.osc.stop();
        item.osc.disconnect();
        item.gain.disconnect();
      } catch {
        // ignore already stopped nodes
      }
    }
    this.outcomeNodes = [];
  }

  public stopLoopLayers(): void {
    if (!this.ctx || !this.initialized) return;
    const now = this.ctx.currentTime;
    const silenceGain = (g: GainNode | null) => {
      if (!g) return;
      try {
        g.gain.cancelScheduledValues(now);
        g.gain.setValueAtTime(0, now);
      } catch {
        // ignore
      }
    };
    silenceGain(this.rumbleOscGain);
    silenceGain(this.brownNoiseGain);
    silenceGain(this.brownDeepGain);
    silenceGain(this.rattleGain);
    silenceGain(this.humGain);
    silenceGain(this.steamGain);
    silenceGain(this.sirenGain);
    silenceGain(this.sirenSubGain);
    this.sirenBurstUntil = 0;
    this.heartbeatTimer = 0;
  }

  public stopAll(suspendCtx = false): void {
    this.stopOutcomeStings();
    this.stopLoopLayers();
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      try {
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setValueAtTime(0, now);
      } catch {
        // ignore
      }
    }
    if (suspendCtx && this.ctx?.state === 'running') {
      void this.ctx.suspend().catch(() => {});
    }
  }

  /**
   * Called once per simulation frame to smoothly modulate continuous layers.
   */
  public update(
    dt: number,
    intensity: number,
    powerState: 'on' | 'flicker' | 'emergency',
    health: number,
    isPlaying: boolean,
    magnitude = 0,
  ): void {
    if (!this.ctx || !this.initialized) return;
    const now = this.ctx.currentTime;

    if (!isPlaying || this.paused) {
      this.rumbleOscGain?.gain.setTargetAtTime(0, now, 0.12);
      this.brownNoiseGain?.gain.setTargetAtTime(0, now, 0.12);
      this.brownDeepGain?.gain.setTargetAtTime(0, now, 0.12);
      this.rattleGain?.gain.setTargetAtTime(0, now, 0.12);
      this.humGain?.gain.setTargetAtTime(0, now, 0.12);
      this.steamGain?.gain.setTargetAtTime(0, now, 0.1);
      this.sirenGain?.gain.setTargetAtTime(0, now, 0.1);
      this.sirenSubGain?.gain.setTargetAtTime(0, now, 0.1);
      return;
    }

    const rumble = computeMagnitudeRumbleParams(magnitude, intensity);

    // Gentle organic drift for sub-bass & brown noise layers
    const organicWave =
      Math.sin(now * 0.73) * 0.5 + Math.cos(now * 1.19) * 0.5;

    if (this.rumbleOscA && this.rumbleOscB && this.rumbleOscGain) {
      this.rumbleOscA.frequency.setTargetAtTime(rumble.freqA + organicWave * 2.4, now, 0.09);
      this.rumbleOscB.frequency.setTargetAtTime(rumble.freqB - organicWave * 3.0, now, 0.09);
      if (this.rumbleFilter) {
        this.rumbleFilter.frequency.setTargetAtTime(
          Math.max(40, rumble.lowpassHz + organicWave * 16),
          now,
          0.1,
        );
        this.rumbleFilter.Q.setTargetAtTime(rumble.lowpassQ, now, 0.14);
      }
      this.rumbleOscGain.gain.setTargetAtTime(rumble.oscGain, now, 0.09);
    }

    if (this.brownNoiseGain && this.brownNoiseFilter) {
      this.brownNoiseFilter.frequency.setTargetAtTime(
        Math.max(55, rumble.brownCutoffHz + organicWave * 28),
        now,
        0.12,
      );
      this.brownNoiseGain.gain.setTargetAtTime(rumble.brownGain, now, 0.1);
    }

    if (this.brownDeepGain && this.brownDeepFilter) {
      this.brownDeepFilter.frequency.setTargetAtTime(
        Math.max(38, rumble.deepCutoffHz + organicWave * 10),
        now,
        0.14,
      );
      this.brownDeepGain.gain.setTargetAtTime(rumble.deepGain, now, 0.12);
    }

    if (this.steamFilter) {
      this.steamFilter.frequency.setTargetAtTime(3200 + Math.sin(now * 2.3) * 480, now, 0.12);
    }

    if (this.rattleGain) {
      const rattleTarget = intensity > 0.28 ? (intensity - 0.28) * 0.1 : 0;
      this.rattleGain.gain.setTargetAtTime(rattleTarget, now, 0.08);
    }

    const powerOn = powerState !== 'emergency';
    if (this.powerWasOn && !powerOn) {
      this.playPowerRelayClick();
    }
    this.powerWasOn = powerOn;

    if (this.humGain) {
      const humTarget =
        powerState === 'on'
          ? 0.016
          : powerState === 'flicker'
            ? (Math.sin(now * 37) > -0.2 ? 0.02 : 0.002)
            : 0.0;
      this.humGain.gain.setTargetAtTime(humTarget, now, 0.025);
    }

    // Dynamic heartbeat when HP < 30% (intense & accelerating) or during peak shaking
    if (health < 30 || intensity > 0.8) {
      const hpRatio = health < 30 ? Math.max(0, health / 30) : 1;
      const rate = health < 30 ? 0.44 + hpRatio * 0.34 : 0.72;
      this.heartbeatTimer += dt;
      if (this.heartbeatTimer >= rate) {
        this.heartbeatTimer = 0;
        const vol = health < 30 ? 0.38 - hpRatio * 0.14 : 0.12;
        this.playHeartbeat(Math.min(0.42, vol));
      }
    } else {
      this.heartbeatTimer = 0;
    }
  }

  public playDebrisImpact(strength = 0.8): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.muted || this.paused) {
      return;
    }
    const now = this.ctx.currentTime;
    const pitchJitter = 0.88 + Math.random() * 0.24;

    // Concrete thud
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(115 * pitchJitter, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.22);

    const oscGain = this.ctx.createGain();
    oscGain.gain.setValueAtTime(0.32 * strength, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

    osc.connect(oscGain);
    oscGain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.25);

    // Plaster crumble noise burst
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = (620 + Math.random() * 480) * pitchJitter;
    filter.Q.value = 1.6;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.28 * strength, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    if (this.reverbNode) gain.connect(this.reverbNode);

    src.start(now, Math.random() * 1.2, 0.38);
  }

  private connectSpatialOutput(node: AudioNode, pan = 0, sendReverb = true): void {
    if (!this.ctx || !this.masterGain) return;
    const clampedPan = Math.max(-0.9, Math.min(0.9, pan));
    if (typeof this.ctx.createStereoPanner === 'function' && Math.abs(clampedPan) > 0.04) {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = clampedPan;
      node.connect(panner);
      panner.connect(this.masterGain);
      if (sendReverb && this.reverbNode) panner.connect(this.reverbNode);
    } else {
      node.connect(this.masterGain);
      if (sendReverb && this.reverbNode) node.connect(this.reverbNode);
    }
  }

  public playSpatialCreak(pan = 0, intensity = 0.65): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted || this.paused) return;
    const now = this.ctx.currentTime;
    const inten = Math.max(0.25, Math.min(1.2, intensity));
    const baseFreq = 76 + Math.random() * 58;

    // Low straining beam / timber groan
    const groan = this.ctx.createOscillator();
    groan.type = 'sawtooth';
    groan.frequency.setValueAtTime(baseFreq, now);
    groan.frequency.linearRampToValueAtTime(baseFreq * (0.82 + Math.random() * 0.28), now + 0.35);
    groan.frequency.linearRampToValueAtTime(baseFreq * 0.68, now + 0.62);

    const gFilter = this.ctx.createBiquadFilter();
    gFilter.type = 'bandpass';
    gFilter.frequency.setValueAtTime(240 + Math.random() * 210, now);
    gFilter.Q.value = 5.4;

    const gGain = this.ctx.createGain();
    gGain.gain.setValueAtTime(0.001, now);
    gGain.gain.linearRampToValueAtTime(0.11 * inten, now + 0.09);
    gGain.gain.exponentialRampToValueAtTime(0.001, now + 0.66);

    groan.connect(gFilter);
    gFilter.connect(gGain);
    this.connectSpatialOutput(gGain, pan, true);
    groan.start(now);
    groan.stop(now + 0.68);

    // Subtle dry drywall/wood stress snap
    const snap = this.ctx.createBufferSource();
    snap.buffer = this.noiseBuffer;
    const sFilter = this.ctx.createBiquadFilter();
    sFilter.type = 'bandpass';
    sFilter.frequency.value = 1150 + Math.random() * 650;
    sFilter.Q.value = 3.8;
    const sGain = this.ctx.createGain();
    sGain.gain.setValueAtTime(0.001, now + 0.14);
    sGain.gain.linearRampToValueAtTime(0.075 * inten, now + 0.16);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.29);
    snap.connect(sFilter);
    sFilter.connect(sGain);
    this.connectSpatialOutput(sGain, pan, true);
    snap.start(now + 0.14, Math.random() * 1.2, 0.18);
  }

  public playConcreteCrack(severity = 1, pan = 0): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.muted || this.paused) {
      return;
    }
    const clampedSev = Math.max(0.5, Math.min(2.0, severity));
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1400 - (clampedSev - 0.5) * 260, now);
    filter.frequency.exponentialRampToValueAtTime(220, now + 0.14 * clampedSev);
    filter.Q.value = 3.2;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.18 * clampedSev, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18 * clampedSev);

    src.connect(filter);
    filter.connect(gain);
    this.connectSpatialOutput(gain, pan, true);
    src.start(now, Math.random() * 1.4, 0.22 * clampedSev);

    // Deep structural groan/thud on severe crack or wall breach
    if (clampedSev >= 1.25) {
      const thud = this.ctx.createOscillator();
      thud.type = 'triangle';
      thud.frequency.setValueAtTime(92, now);
      thud.frequency.exponentialRampToValueAtTime(34, now + 0.34);
      const tGain = this.ctx.createGain();
      tGain.gain.setValueAtTime(0.24 * Math.min(1.4, clampedSev * 0.72), now);
      tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
      thud.connect(tGain);
      this.connectSpatialOutput(tGain, pan, false);
      thud.start(now);
      thud.stop(now + 0.4);
    }
  }

  public playPowerRelayClick(): void {
    if (!this.ctx || !this.masterGain || this.muted || this.paused) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.04);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  public playFootstep(isCrouching: boolean): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.muted || this.paused) {
      return;
    }
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = isCrouching ? 290 : 520 + Math.random() * 140;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(isCrouching ? 0.035 : 0.065, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now, Math.random() * 1.5, 0.1);
  }

  public updateSteamHiss(level: number): void {
    if (!this.ctx || !this.steamGain) return;
    const now = this.ctx.currentTime;
    const target = this.muted || this.paused ? 0 : Math.max(0, Math.min(1, level)) * 0.22;
    this.steamGain.gain.setTargetAtTime(target, now, 0.08);
  }

  public playDoorCreak(): void {
    if (!this.ctx || !this.masterGain || this.muted || this.paused) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    const base = 135 + Math.random() * 45;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.linearRampToValueAtTime(base * 0.72, now + 0.16);
    osc.frequency.linearRampToValueAtTime(base * 1.08, now + 0.3);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 540;
    filter.Q.value = 4.6;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.34);
  }

  public playDoorSlam(): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.muted || this.paused) {
      return;
    }
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.22);

    const oGain = this.ctx.createGain();
    oGain.gain.setValueAtTime(0.42, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);

    osc.connect(oGain);
    oGain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.28);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 820;
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.28, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    src.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.masterGain);
    if (this.reverbNode) nGain.connect(this.reverbNode);
    src.start(now, Math.random(), 0.22);
  }

  public playGlassCrunch(): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.muted || this.paused) {
      return;
    }
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 2800 + Math.random() * 1400;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now, Math.random() * 1.4, 0.16);
  }

  public playGlassShatter(severity = 1): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.muted || this.paused) {
      return;
    }
    const now = this.ctx.currentTime;
    const sev = Math.max(0.6, Math.min(1.6, severity));

    // Initial sharp crack transient
    const crack = this.ctx.createBufferSource();
    crack.buffer = this.noiseBuffer;
    const crackFilter = this.ctx.createBiquadFilter();
    crackFilter.type = 'highpass';
    crackFilter.frequency.value = 2100;
    const crackGain = this.ctx.createGain();
    crackGain.gain.setValueAtTime(0.22 * sev, now);
    crackGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    crack.connect(crackFilter);
    crackFilter.connect(crackGain);
    crackGain.connect(this.masterGain);
    if (this.reverbNode) crackGain.connect(this.reverbNode);
    crack.start(now, Math.random() * 1.0, 0.22);

    // Cascading crystalline shard tinkles
    const shardCount = Math.round(4 + sev * 3);
    for (let i = 0; i < shardCount; i++) {
      const delay = 0.03 + i * (0.04 + Math.random() * 0.035);
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(2400 + Math.random() * 3400, now + delay);
      osc.frequency.exponentialRampToValueAtTime(1600 + Math.random() * 1200, now + delay + 0.09);
      const sGain = this.ctx.createGain();
      sGain.gain.setValueAtTime(0.001, now + delay);
      sGain.gain.linearRampToValueAtTime(0.045 * sev, now + delay + 0.008);
      sGain.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.085);
      osc.connect(sGain);
      sGain.connect(this.masterGain);
      if (this.reverbNode) sGain.connect(this.reverbNode);
      osc.start(now + delay);
      osc.stop(now + delay + 0.1);
    }
  }

  public playElevatorDing(): void {
    if (!this.ctx || !this.masterGain || this.muted || this.paused) return;
    const now = this.ctx.currentTime;
    [1318.5, 1760].forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, now + i * 0.16);
      gain.gain.linearRampToValueAtTime(0.11, now + i * 0.16 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.16 + 0.55);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + i * 0.16);
      osc.stop(now + i * 0.16 + 0.58);
    });
  }

  public playElectricZap(pan = 0): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.muted || this.paused) {
      return;
    }
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.linearRampToValueAtTime(840, now + 0.06);
    osc.frequency.linearRampToValueAtTime(180, now + 0.18);

    const oGain = this.ctx.createGain();
    oGain.gain.setValueAtTime(0.24, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    osc.connect(oGain);
    this.connectSpatialOutput(oGain, pan, false);
    osc.start(now);
    osc.stop(now + 0.24);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 3200;
    filter.Q.value = 1.4;
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.32, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    src.connect(filter);
    filter.connect(nGain);
    this.connectSpatialOutput(nGain, pan, false);
    src.start(now, Math.random(), 0.28);
  }

  public playValveTurn(): void {
    if (!this.ctx || !this.masterGain || this.muted || this.paused) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    const f = 190 + Math.random() * 65;
    osc.frequency.setValueAtTime(f, now);
    osc.frequency.linearRampToValueAtTime(f * 0.78, now + 0.14);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  public playExtinguisherSpray(): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.muted || this.paused) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 2800;
    filter.Q.value = 0.7;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now, Math.random() * 1.1, 0.26);
  }

  public playBreakerClunk(): void {
    if (!this.ctx || !this.masterGain || this.muted || this.paused) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.09);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  public playNpcRescueChime(): void {
    if (!this.ctx || !this.masterGain || this.muted || this.paused) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25].forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, now + i * 0.09);
      gain.gain.linearRampToValueAtTime(0.09, now + i * 0.09 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.09 + 0.35);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + i * 0.09);
      osc.stop(now + i * 0.09 + 0.38);
    });
  }

  /**
   * Modulates continuous emergency building evacuation siren with variant switching,
   * burst ducking, and courtyard high-frequency attenuation.
   */
  public updateEvacuationSiren(
    active: boolean,
    volume = 0.22,
    inCourtyard = false,
    variant: SirenVariant = 'office_warble',
  ): void {
    if (!this.ctx || !this.initialized || !this.sirenOsc || !this.sirenGain || !this.sirenFilter) {
      return;
    }
    const now = this.ctx.currentTime;
    if (!active || this.muted || this.paused) {
      this.sirenGain.gain.setTargetAtTime(0, now, 0.12);
      this.sirenSubGain?.gain.setTargetAtTime(0, now, 0.12);
      return;
    }
    const elapsed = now - this.sirenStartTime;
    const duckFactor = now < this.sirenBurstUntil ? 0.14 : 1.0;
    const params = computeEvacuationSirenParams(
      active,
      elapsed,
      volume * duckFactor,
      inCourtyard,
      variant,
    );
    const freqTau = variant === 'klaxon_pulse' || variant === 'school_bell' ? 0.018 : 0.05;
    this.sirenOsc.type = variant === 'school_bell' ? 'square' : 'sawtooth';
    this.sirenOsc.frequency.setTargetAtTime(params.frequency, now, freqTau);
    this.sirenSubOsc?.frequency.setTargetAtTime(params.subFrequency, now, freqTau);
    this.sirenFilter.frequency.setTargetAtTime(params.filterCutoff, now, 0.08);
    this.sirenFilter.Q.setTargetAtTime(params.filterQ, now, 0.08);
    this.sirenGain.gain.setTargetAtTime(params.gain, now, variant === 'school_bell' ? 0.025 : 0.08);
    this.sirenSubGain?.gain.setTargetAtTime(params.subGain, now, variant === 'school_bell' ? 0.02 : 0.08);
  }

  /**
   * One-shot piercing emergency siren / alarm burst (klaxon horn, warble, or electric school bell).
   * Ducks the continuous siren cleanly to prevent dissonant dual-siren beating.
   */
  public playEvacuationSirenBurst(
    durationSec = 4.0,
    pan = 0,
    variant: SirenVariant = 'klaxon_pulse',
  ): void {
    if (!this.ctx || !this.masterGain || this.muted || this.paused) return;
    const now = this.ctx.currentTime;
    const dur = Math.max(1.0, Math.min(8.0, durationSec));
    this.sirenBurstUntil = Math.max(this.sirenBurstUntil, now + dur);

    if (variant === 'school_bell') {
      const rings = Math.max(2, Math.floor(dur / 0.85));
      for (let i = 0; i < rings; i++) {
        const ringStart = now + i * 0.85;
        const ringLen = 0.62;
        [1180, 1795, 2580].forEach((freq, idx) => {
          if (!this.ctx) return;
          const osc = this.ctx.createOscillator();
          osc.type = idx === 0 ? 'square' : 'sine';
          osc.frequency.setValueAtTime(freq, ringStart);
          const lfo = this.ctx.createOscillator();
          lfo.type = 'sine';
          lfo.frequency.value = 18.5;
          const lfoGain = this.ctx.createGain();
          lfoGain.gain.value = idx === 0 ? 38 : 65;
          lfo.connect(lfoGain);
          lfoGain.connect(osc.frequency);

          const gain = this.ctx.createGain();
          const peak = idx === 0 ? 0.095 : idx === 1 ? 0.065 : 0.032;
          gain.gain.setValueAtTime(0.001, ringStart);
          gain.gain.linearRampToValueAtTime(peak, ringStart + 0.015);
          gain.gain.setValueAtTime(peak, ringStart + ringLen - 0.06);
          gain.gain.exponentialRampToValueAtTime(0.001, ringStart + ringLen);

          osc.connect(gain);
          this.connectSpatialOutput(gain, pan, true);
          osc.start(ringStart);
          lfo.start(ringStart);
          osc.stop(ringStart + ringLen + 0.03);
          lfo.stop(ringStart + ringLen + 0.03);
        });
      }
      return;
    }

    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    if (variant === 'klaxon_pulse') {
      const steps = Math.max(2, Math.floor(dur / 0.48));
      osc.frequency.setValueAtTime(820, now);
      for (let i = 0; i < steps; i++) {
        const t = now + i * 0.48;
        osc.frequency.setValueAtTime(i % 2 === 0 ? 820 : 540, t);
      }
    } else {
      const sweeps = Math.floor(dur / 0.5);
      osc.frequency.setValueAtTime(650, now);
      for (let i = 0; i < sweeps; i++) {
        const t = now + i * 0.5;
        osc.frequency.linearRampToValueAtTime(960, t + 0.25);
        osc.frequency.linearRampToValueAtTime(650, t + 0.5);
      }
    }

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = variant === 'klaxon_pulse' ? 1650 : 1850;
    filter.Q.value = variant === 'klaxon_pulse' ? 2.1 : 2.4;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.08);
    gain.gain.setValueAtTime(0.24, now + dur - 0.2);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(filter);
    filter.connect(gain);
    this.connectSpatialOutput(gain, pan, true);
    osc.start(now);
    osc.stop(now + dur + 0.05);
  }

  /**
   * Staggered acoustic trickles of plaster mortar, rolling gravel pebbles, or fine glass dust.
   */
  public playLightRubbleScatter(
    intensity = 0.6,
    pan = 0,
    material: RubbleMaterial = 'plaster',
  ): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.muted || this.paused) return;
    const now = this.ctx.currentTime;
    const count = material === 'gravel' ? 7 : material === 'glass_dust' ? 8 : 6;
    for (let i = 0; i < count; i++) {
      const grain = computeLightRubbleGrain(i, count, intensity, material);
      const grainTime = now + grain.delaySec;

      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(grain.noiseBandHz, grainTime);
      filter.Q.value = material === 'glass_dust' ? 4.8 : material === 'gravel' ? 2.4 : 3.8;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, grainTime);
      gain.gain.linearRampToValueAtTime(grain.noiseGain, grainTime + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, grainTime + grain.durationSec);

      src.connect(filter);
      filter.connect(gain);
      this.connectSpatialOutput(gain, pan + (Math.random() * 0.24 - 0.12), true);
      src.start(grainTime, Math.random() * 1.4, grain.durationSec);

      if (grain.tinkGain > 0.005) {
        const tinkOsc = this.ctx.createOscillator();
        tinkOsc.type = material === 'glass_dust' ? 'sine' : 'triangle';
        tinkOsc.frequency.setValueAtTime(grain.tinkFreqHz, grainTime + 0.01);
        tinkOsc.frequency.exponentialRampToValueAtTime(
          grain.tinkFreqHz * (material === 'gravel' ? 0.45 : 0.6),
          grainTime + (material === 'glass_dust' ? 0.055 : 0.04),
        );

        const tinkGain = this.ctx.createGain();
        tinkGain.gain.setValueAtTime(grain.tinkGain, grainTime + 0.01);
        tinkGain.gain.exponentialRampToValueAtTime(
          0.001,
          grainTime + (material === 'glass_dust' ? 0.065 : 0.045),
        );

        tinkOsc.connect(tinkGain);
        this.connectSpatialOutput(tinkGain, pan + (Math.random() * 0.18 - 0.09), material === 'glass_dust');
        tinkOsc.start(grainTime + 0.01);
        tinkOsc.stop(grainTime + (material === 'glass_dust' ? 0.07 : 0.05));
      }
    }
  }

  /**
   * Hollow acoustic gypsum/ceiling tile drop impact paired with subtle flaking plaster dust.
   */
  public playCeilingTileDrop(pan = 0, strength = 0.7): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.muted || this.paused) return;
    const now = this.ctx.currentTime;
    const amp = Math.max(0.2, Math.min(1.1, strength));
    const jitter = 0.88 + Math.random() * 0.24;

    const slap = this.ctx.createOscillator();
    slap.type = 'triangle';
    slap.frequency.setValueAtTime(165 * jitter, now);
    slap.frequency.exponentialRampToValueAtTime(48 * jitter, now + 0.14);

    const sGain = this.ctx.createGain();
    sGain.gain.setValueAtTime(0.22 * amp, now);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    slap.connect(sGain);
    this.connectSpatialOutput(sGain, pan, true);
    slap.start(now);
    slap.stop(now + 0.18);

    // Follow-up light drywall dust scatter
    this.playLightRubbleScatter(0.45 * amp, pan, 'plaster');
  }

  /**
   * Procedural vocal formant synthesis modeling terrified NPC shouts, gasps, distress calls, and nervous panting.
   */
  public playNpcPanicReaction(
    gender: 'male' | 'female' | 'child' = 'female',
    type: NpcPanicType = 'shout',
    pan = 0,
    voiceSeed = 0,
  ): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.muted || this.paused) return;
    const now = this.ctx.currentTime;
    const params = computeNpcPanicVocalParams(gender, type, voiceSeed);

    if (type !== 'pant') {
      const vocalOsc = this.ctx.createOscillator();
      vocalOsc.type = 'sawtooth';
      vocalOsc.frequency.setValueAtTime(params.basePitchHz, now);
      vocalOsc.frequency.linearRampToValueAtTime(params.peakPitchHz, now + params.durationSec * 0.35);
      vocalOsc.frequency.exponentialRampToValueAtTime(
        Math.max(60, params.basePitchHz * 0.85),
        now + params.durationSec,
      );

      const f1 = this.ctx.createBiquadFilter();
      f1.type = 'bandpass';
      f1.frequency.setValueAtTime(params.formantF1Hz, now);
      f1.Q.value = 4.2;

      const f2 = this.ctx.createBiquadFilter();
      f2.type = 'bandpass';
      f2.frequency.setValueAtTime(params.formantF2Hz, now);
      f2.Q.value = 5.0;

      const vocalGain = this.ctx.createGain();
      vocalGain.gain.setValueAtTime(0.001, now);
      vocalGain.gain.linearRampToValueAtTime(params.vocalGain, now + 0.04);
      vocalGain.gain.exponentialRampToValueAtTime(0.001, now + params.durationSec);

      vocalOsc.connect(f1);
      vocalOsc.connect(f2);
      f1.connect(vocalGain);
      f2.connect(vocalGain);

      this.connectSpatialOutput(vocalGain, pan, true);
      vocalOsc.start(now);
      vocalOsc.stop(now + params.durationSec + 0.02);
    }

    if (params.aspirationNoiseGain > 0.01) {
      const breathRepeats = type === 'pant' ? 2 : 1;
      for (let b = 0; b < breathRepeats; b++) {
        const bStart = now + b * 0.28;
        const breathSrc = this.ctx.createBufferSource();
        breathSrc.buffer = this.noiseBuffer;

        const breathFilter = this.ctx.createBiquadFilter();
        breathFilter.type = 'bandpass';
        breathFilter.frequency.setValueAtTime(
          type === 'pant' ? (b === 0 ? 1850 : 1250) : 1600,
          bStart,
        );
        breathFilter.Q.value = type === 'pant' ? 2.4 : 1.8;

        const breathGain = this.ctx.createGain();
        breathGain.gain.setValueAtTime(0.001, bStart);
        breathGain.gain.linearRampToValueAtTime(params.aspirationNoiseGain, bStart + 0.045);
        breathGain.gain.exponentialRampToValueAtTime(0.001, bStart + params.durationSec * 0.85);

        breathSrc.connect(breathFilter);
        breathFilter.connect(breathGain);
        this.connectSpatialOutput(breathGain, pan, true);
        breathSrc.start(bStart, Math.random() * 1.5, params.durationSec);
      }
    }
  }

  public playOutcomeSting(victory: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted || this.paused) return;
    this.stopOutcomeStings();
    const now = this.ctx.currentTime;
    if (victory) {
      const notes = [261.63, 329.63, 392.0];
      notes.forEach((freq, i) => {
        if (!this.ctx || !this.masterGain) return;
        const osc = this.ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = freq;
        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.001, now + i * 0.12);
        gain.gain.linearRampToValueAtTime(0.11, now + i * 0.12 + 0.06);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 1.4);
        osc.connect(gain);
        gain.connect(this.masterGain);
        const entry = { osc, gain };
        this.outcomeNodes.push(entry);
        osc.onended = () => {
          this.outcomeNodes = this.outcomeNodes.filter((n) => n !== entry);
        };
        osc.start(now + i * 0.12);
        osc.stop(now + 1.45);
      });
    } else {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(92, now);
      osc.frequency.exponentialRampToValueAtTime(36, now + 0.9);
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 180;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.0);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      const entry = { osc, gain };
      this.outcomeNodes.push(entry);
      osc.onended = () => {
        this.outcomeNodes = this.outcomeNodes.filter((n) => n !== entry);
      };
      osc.start(now);
      osc.stop(now + 1.05);
    }
  }

  private playHeartbeat(volume: number): void {
    if (!this.ctx || !this.masterGain || this.muted || this.paused) return;
    const now = this.ctx.currentTime;
    const thump = (offset: number, amp: number, freq: number) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + offset);
      osc.frequency.exponentialRampToValueAtTime(28, now + offset + 0.11);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(amp, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.14);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + offset);
      osc.stop(now + offset + 0.15);
    };

    thump(0, volume, 64);
    thump(0.2, volume * 0.72, 54);
  }

  private createWhiteNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private createBrownNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0.0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.02 * white) / 1.02;
      lastOut = data[i];
      data[i] *= 3.2;
    }
    return buffer;
  }

  private createImpulseResponse(
    ctx: AudioContext,
    duration: number,
    decay: number,
  ): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * duration);
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
      }
    }
    return impulse;
  }

  public dispose(): void {
    try {
      this.humOscA?.stop();
      this.humOscB?.stop();
      this.rumbleOscA?.stop();
      this.rumbleOscB?.stop();
      this.lfoOscA?.stop();
      this.lfoOscB?.stop();
      this.brownSource?.stop();
      this.brownDeepSource?.stop();
      this.rattleSource?.stop();
      this.steamSource?.stop();
      this.sirenOsc?.stop();
      this.sirenSubOsc?.stop();
      void this.ctx?.close();
    } catch {
      // ignore teardown errors
    }
    this.ctx = null;
    this.initialized = false;
  }
}
