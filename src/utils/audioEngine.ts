import {
  FOOTSTEP_SAMPLE_PATHS,
  getFootstepAudioProfile,
  type FootstepSampleKey,
  type FootstepSurface,
} from '../game/footstepSurface';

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

export interface WindCreakParams {
  windLowGain: number;
  windHighGain: number;
  windLowHz: number;
  windHighHz: number;
  windQ: number;
  creakActive: boolean;
  creakIntervalSec: number;
  creakIntensity: number;
}

/**
 * Pure helper mapping magnitude, shaking intensity, and time to sweeping strong wind
 * bandpass filters/gains and structural creak cadence.
 */
export function computeWindCreakParams(
  magnitude: number,
  intensity: number,
  elapsedSec: number,
): WindCreakParams {
  const safeInt = Math.max(0, Math.min(1.5, Number.isFinite(intensity) ? intensity : 0));
  const safeMag = Math.max(0, Number.isFinite(magnitude) ? magnitude : 0);
  const safeTime = Math.max(0, Number.isFinite(elapsedSec) ? elapsedSec : 0);
  const magNorm = Math.min(1, safeMag / 9.1);
  const activeWind = safeInt > 0.04;

  // Dual non-repeating gust envelopes
  const gustSlow = 0.5 + 0.5 * Math.sin(safeTime * 0.43 + Math.cos(safeTime * 0.19) * 0.8);
  const gustFast = 0.5 + 0.5 * Math.cos(safeTime * 0.97 + Math.sin(safeTime * 0.31) * 0.7);
  const gustMul = 0.48 + gustSlow * 0.42 + gustFast * 0.24;

  const baseWind = activeWind ? Math.min(1, (safeInt - 0.03) * 1.15) * (0.58 + magNorm * 0.52) : 0;
  const windLowGain = activeWind ? Math.min(0.24, baseWind * 0.135 * gustMul) : 0;
  const windHighGain = activeWind ? Math.min(0.14, baseWind * 0.072 * (0.4 + gustFast * 0.8)) : 0;

  const windLowHz = 185 + gustSlow * 215 + safeInt * 95 + magNorm * 65;
  const windHighHz = 680 + gustFast * 560 + safeInt * 280;
  const windQ = 2.6 + gustSlow * 2.1;

  const creakActive = safeInt > 0.14;
  const creakIntervalSec = creakActive
    ? Math.max(0.95, 3.6 - safeInt * 1.9 - magNorm * 0.75)
    : 4.5;
  const creakIntensity = creakActive
    ? Math.max(0.32, Math.min(1.15, 0.34 + safeInt * 0.62 + magNorm * 0.22))
    : 0;

  return {
    windLowGain,
    windHighGain,
    windLowHz,
    windHighHz,
    windQ,
    creakActive,
    creakIntervalSec,
    creakIntensity,
  };
}

export type StructuralAudioProfile = 'office' | 'school' | 'house';
export type MaterialStressKind = 'wood_creak' | 'concrete_groan' | 'steel_stress' | 'glass_rattle';

export interface StructuralStressAudioParams {
  active: boolean;
  shudderActive: boolean;
  shudderIntervalSec: number;
  shudderGain: number;
  shudderFreqHz: number;
  creakIntervalSec: number;
  creakIntensity: number;
  pitchMul: number;
  magNorm: number;
}

/**
 * Pure helper mapping selected earthquake magnitude, live shaking intensity, and building profile
 * to periodic structural slab shudders and material-creak cadence/pitch.
 */
export function computeStructuralStressAudioParams(
  magnitude: number,
  intensity: number,
  profile: StructuralAudioProfile = 'office',
): StructuralStressAudioParams {
  const safeInt = Math.max(0, Math.min(1.5, Number.isFinite(intensity) ? intensity : 0));
  const safeMag = Math.max(0, Number.isFinite(magnitude) ? magnitude : 0);
  const magNorm = Math.min(1, safeMag / 9.1);
  const active = safeInt > 0.12;

  const profilePitch = profile === 'office' ? 0.86 : profile === 'school' ? 0.98 : 1.1;
  const pitchMul = Math.max(0.68, profilePitch * (1.12 - magNorm * 0.28));

  const shudderActive = safeInt > 0.2 && safeMag >= 5.2;
  const shudderIntervalSec = shudderActive
    ? Math.max(1.15, 4.1 - magNorm * 1.9 - safeInt * 0.95)
    : 5.0;
  const shudderGain = shudderActive
    ? Math.min(0.42, (0.09 + safeInt * 0.18) * (0.55 + magNorm * 0.72) * (profile === 'office' ? 1.08 : profile === 'school' ? 0.96 : 0.88))
    : 0;
  const shudderFreqHz = Math.max(32, (74 - magNorm * 32) * (profile === 'office' ? 0.88 : profile === 'school' ? 0.98 : 1.08));

  const creakIntervalSec = active
    ? Math.max(0.72, 3.2 - safeInt * 1.45 - magNorm * 0.92)
    : 4.5;
  const creakIntensity = active
    ? Math.max(0.28, Math.min(1.22, 0.26 + safeInt * 0.56 + magNorm * 0.34))
    : 0;

  return {
    active,
    shudderActive,
    shudderIntervalSec,
    shudderGain,
    shudderFreqHz,
    creakIntervalSec,
    creakIntensity,
    pitchMul,
    magNorm,
  };
}

/**
 * Deterministic selector choosing a realistic material creak sound based on building structure
 * and normalized earthquake magnitude (M 0..9.1).
 */
export function pickMaterialStress(
  profile: StructuralAudioProfile,
  magNorm: number,
  roll01: number,
): MaterialStressKind {
  const m = Math.max(0, Math.min(1, Number.isFinite(magNorm) ? magNorm : 0));
  const r = Math.max(0, Math.min(0.9999, Number.isFinite(roll01) ? roll01 : 0));
  const glassChance = m >= 0.7 ? 0.18 + (m - 0.7) * 0.25 : m >= 0.55 ? 0.08 : 0.0;
  if (r < glassChance) return 'glass_rattle';
  const scaled = (r - glassChance) / Math.max(0.01, 1 - glassChance);

  if (profile === 'house') {
    if (scaled < 0.62) return 'wood_creak';
    if (scaled < 0.88) return 'concrete_groan';
    return 'steel_stress';
  }
  if (profile === 'school') {
    if (scaled < 0.44) return 'concrete_groan';
    if (scaled < 0.82) return 'wood_creak';
    return 'steel_stress';
  }
  // office: reinforced concrete & steel frame high-rise
  if (scaled < 0.52) return 'concrete_groan';
  if (scaled < 0.86) return 'steel_stress';
  return 'wood_creak';
}

export interface CriticalStressAudioParams {
  heartbeatActive: boolean;
  heartbeatIntervalSec: number;
  heartbeatGain: number;
  breathActive: boolean;
  breathIntervalSec: number;
  breathGain: number;
  breathDurationSec: number;
}

/**
 * Pure helper mapping player HP (0..100) and shaking intensity (0..1.5) to
 * accelerating heartbeat thumps and tense inhale/exhale breathing cues.
 */
export function computeCriticalStressAudioParams(
  health: number,
  intensity = 0,
): CriticalStressAudioParams {
  const safeHp = Math.max(0, Math.min(100, Number.isFinite(health) ? health : 100));
  const safeInt = Math.max(0, Math.min(1.5, Number.isFinite(intensity) ? intensity : 0));

  const lowHp = safeHp < 45;
  const hpNorm = lowHp ? safeHp / 45 : 1; // 0 (critical) -> 1 (threshold)
  const hpUrgency = lowHp ? 1 - hpNorm : 0;

  const heartbeatActive = lowHp || safeInt > 0.8;
  const heartbeatIntervalSec = lowHp
    ? Math.max(0.4, 0.92 - hpUrgency * 0.52)
    : 0.72;
  const heartbeatGain = lowHp
    ? Math.min(0.44, 0.14 + hpUrgency * 0.3)
    : 0.12;

  const breathActive = safeHp < 42;
  const breathNorm = breathActive ? safeHp / 42 : 1;
  const breathUrgency = breathActive ? 1 - breathNorm : 0;
  const breathIntervalSec = breathActive
    ? Math.max(1.25, 2.55 - breathUrgency * 1.3)
    : 3.0;
  const breathGain = breathActive
    ? Math.min(0.115, 0.036 + breathUrgency * 0.079)
    : 0;
  const breathDurationSec = breathActive
    ? Math.max(0.42, 0.78 - breathUrgency * 0.34)
    : 0.6;

  return {
    heartbeatActive,
    heartbeatIntervalSec,
    heartbeatGain,
    breathActive,
    breathIntervalSec,
    breathGain,
    breathDurationSec,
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
  private windLowSource: AudioBufferSourceNode | null = null;
  private windLowFilter: BiquadFilterNode | null = null;
  private windLowGain: GainNode | null = null;
  private windHighSource: AudioBufferSourceNode | null = null;
  private windHighFilter: BiquadFilterNode | null = null;
  private windHighGain: GainNode | null = null;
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
  private breathTimer = 0;
  private creakTimer = 0;
  private nextCreakWait = 1.8;
  private shudderTimer = 0;
  private nextShudderWait = 2.6;
  private powerWasOn = true;
  private outcomeNodes: Array<{ osc: OscillatorNode; gain: GainNode }> = [];
  private footstepBuffers = new Map<FootstepSampleKey, AudioBuffer>();
  private footstepPending = new Map<FootstepSampleKey, Promise<AudioBuffer | null>>();
  private lastFootstepIdx: Record<FootstepSurface, number> = {
    ceramic: -1,
    carpet: -1,
    stairs: -1,
  };
  private footstepStrideSide: -1 | 1 = 1;
  private lastFootstepAtCtx = -1;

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

      // Continuous strong wind bed (dual sweeping bandpass drafts)
      const windLowSrc = ctx.createBufferSource();
      windLowSrc.buffer = this.noiseBuffer;
      windLowSrc.loop = true;
      const windLowFilter = ctx.createBiquadFilter();
      windLowFilter.type = 'bandpass';
      windLowFilter.frequency.value = 260;
      windLowFilter.Q.value = 3.2;
      const windLowGain = ctx.createGain();
      windLowGain.gain.value = 0.0;
      windLowSrc.connect(windLowFilter);
      windLowFilter.connect(windLowGain);
      windLowGain.connect(master);
      const windReverbSend = ctx.createGain();
      windReverbSend.gain.value = 0.24;
      windLowGain.connect(windReverbSend);
      windReverbSend.connect(reverb);
      windLowSrc.start();

      this.windLowSource = windLowSrc;
      this.windLowFilter = windLowFilter;
      this.windLowGain = windLowGain;

      const windHighSrc = ctx.createBufferSource();
      windHighSrc.buffer = this.noiseBuffer;
      windHighSrc.loop = true;
      const windHighFilter = ctx.createBiquadFilter();
      windHighFilter.type = 'bandpass';
      windHighFilter.frequency.value = 960;
      windHighFilter.Q.value = 2.0;
      const windHighGain = ctx.createGain();
      windHighGain.gain.value = 0.0;
      windHighSrc.connect(windHighFilter);
      windHighFilter.connect(windHighGain);
      windHighGain.connect(master);
      windHighSrc.start();

      this.windHighSource = windHighSrc;
      this.windHighFilter = windHighFilter;
      this.windHighGain = windHighGain;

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
      humOscA.type = 'triangle';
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

      // Continuous building evacuation siren (warm acoustic horn triangle + harmonic sub layer)
      const sirenOsc = ctx.createOscillator();
      sirenOsc.type = 'triangle';
      sirenOsc.frequency.value = 660;

      const sirenSubOsc = ctx.createOscillator();
      sirenSubOsc.type = 'sine';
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
      this.preloadFootstepSamples();
    } catch {
      // Fail gracefully if Web Audio is unavailable
    }
  }

  private loadFootstepSample(key: FootstepSampleKey): Promise<AudioBuffer | null> {
    const cached = this.footstepBuffers.get(key);
    if (cached) return Promise.resolve(cached);
    const inflight = this.footstepPending.get(key);
    if (inflight) return inflight;
    if (!this.ctx || typeof fetch !== 'function') return Promise.resolve(null);

    const ctxRef = this.ctx;
    const task = (async () => {
      try {
        const res = await fetch(FOOTSTEP_SAMPLE_PATHS[key]);
        if (!res.ok) return null;
        const arr = await res.arrayBuffer();
        if (!this.ctx || this.ctx !== ctxRef || ctxRef.state === 'closed') return null;
        const decoded = await ctxRef.decodeAudioData(arr);
        this.footstepBuffers.set(key, decoded);
        return decoded;
      } catch {
        return null;
      } finally {
        this.footstepPending.delete(key);
      }
    })();

    this.footstepPending.set(key, task);
    return task;
  }

  private preloadFootstepSamples(): void {
    if (typeof window === 'undefined') return;
    (Object.keys(FOOTSTEP_SAMPLE_PATHS) as FootstepSampleKey[]).forEach((key) => {
      void this.loadFootstepSample(key);
    });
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
    silenceGain(this.windLowGain);
    silenceGain(this.windHighGain);
    silenceGain(this.sirenGain);
    silenceGain(this.sirenSubGain);
    this.sirenBurstUntil = 0;
    this.heartbeatTimer = 0;
    this.breathTimer = 0;
    this.creakTimer = 0;
    this.shudderTimer = 0;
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
    structuralProfile: StructuralAudioProfile = 'office',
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
      this.windLowGain?.gain.setTargetAtTime(0, now, 0.14);
      this.windHighGain?.gain.setTargetAtTime(0, now, 0.14);
      this.sirenGain?.gain.setTargetAtTime(0, now, 0.1);
      this.sirenSubGain?.gain.setTargetAtTime(0, now, 0.1);
      this.creakTimer = 0;
      this.shudderTimer = 0;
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

    // Sweeping strong wind gusts & dynamic magnitude-scaled building shudder + material creaks
    const envFx = computeWindCreakParams(magnitude, intensity, now);
    const stressStruct = computeStructuralStressAudioParams(magnitude, intensity, structuralProfile);
    if (this.windLowGain && this.windLowFilter) {
      this.windLowFilter.frequency.setTargetAtTime(envFx.windLowHz, now, 0.16);
      this.windLowFilter.Q.setTargetAtTime(envFx.windQ, now, 0.18);
      this.windLowGain.gain.setTargetAtTime(envFx.windLowGain, now, 0.16);
    }
    if (this.windHighGain && this.windHighFilter) {
      this.windHighFilter.frequency.setTargetAtTime(envFx.windHighHz, now, 0.14);
      this.windHighGain.gain.setTargetAtTime(envFx.windHighGain, now, 0.16);
    }
    if (stressStruct.shudderActive) {
      this.shudderTimer += dt;
      if (this.shudderTimer >= this.nextShudderWait) {
        this.shudderTimer = 0;
        this.nextShudderWait = stressStruct.shudderIntervalSec * (0.76 + Math.random() * 0.5);
        const pan = (Math.random() - 0.5) * 0.9;
        this.playBuildingShudder(
          stressStruct.shudderFreqHz * (0.9 + Math.random() * 0.2),
          stressStruct.shudderGain * (0.86 + Math.random() * 0.28),
          pan,
        );
      }
    } else {
      this.shudderTimer = 0;
      this.nextShudderWait = Math.min(this.nextShudderWait, 1.8);
    }
    if (stressStruct.active) {
      this.creakTimer += dt;
      if (this.creakTimer >= this.nextCreakWait) {
        this.creakTimer = 0;
        this.nextCreakWait = stressStruct.creakIntervalSec * (0.72 + Math.random() * 0.58);
        const pan = (Math.random() - 0.5) * 1.55;
        const material = pickMaterialStress(structuralProfile, stressStruct.magNorm, Math.random());
        this.playSpatialCreak(
          pan,
          stressStruct.creakIntensity * (0.84 + Math.random() * 0.32),
          material,
          stressStruct.pitchMul,
        );
      }
    } else {
      this.creakTimer = 0;
      this.nextCreakWait = Math.min(this.nextCreakWait, 1.4);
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

    // Dynamic heartbeat & tense breathing when HP is critical (< 45 / < 42) or peak shaking
    const stressFx = computeCriticalStressAudioParams(health, intensity);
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

  public playBuildingShudder(freqHz = 48, gain = 0.22, pan = 0): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted || this.paused) return;
    const now = this.ctx.currentTime;
    const safeFreq = Math.max(24, Math.min(95, freqHz));
    const safeGain = Math.max(0.02, Math.min(0.45, gain));

    // Deep structural slab/frame jolt
    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(safeFreq * 1.25, now);
    sub.frequency.exponentialRampToValueAtTime(safeFreq * 0.52, now + 0.55);

    const subGain = this.ctx.createGain();
    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(safeGain, now + 0.06);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.62);

    sub.connect(subGain);
    this.connectSpatialOutput(subGain, pan * 0.6, true);
    sub.start(now);
    sub.stop(now + 0.65);

    // Low-passed building rumble groan
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(160 + safeFreq * 1.4, now);
    lp.frequency.exponentialRampToValueAtTime(58, now + 0.78);
    lp.Q.value = 1.8;

    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.001, now);
    nGain.gain.linearRampToValueAtTime(safeGain * 0.65, now + 0.08);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.82);

    noise.connect(lp);
    lp.connect(nGain);
    this.connectSpatialOutput(nGain, pan, true);
    noise.start(now, Math.random() * 1.1, 0.85);
  }

  public playSpatialCreak(
    pan = 0,
    intensity = 0.65,
    material: MaterialStressKind = 'concrete_groan',
    pitchMul = 1.0,
  ): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted || this.paused) return;
    const now = this.ctx.currentTime;
    const inten = Math.max(0.25, Math.min(1.25, intensity));
    const pm = Math.max(0.6, Math.min(1.4, pitchMul));

    if (material === 'glass_rattle') {
      // Rapid high-frequency windowpane vibration bursts
      const bursts = inten > 0.75 ? 3 : 2;
      for (let i = 0; i < bursts; i++) {
        const start = now + i * (0.07 + Math.random() * 0.05);
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = (2600 + Math.random() * 1400) * pm;
        bp.Q.value = 8.5;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, start);
        g.gain.linearRampToValueAtTime(0.048 * inten, start + 0.012);
        g.gain.exponentialRampToValueAtTime(0.001, start + 0.095);
        src.connect(bp);
        bp.connect(g);
        this.connectSpatialOutput(g, pan, true);
        src.start(start, Math.random() * 1.2, 0.11);
      }
      return;
    }

    if (material === 'wood_creak') {
      // Organic stick-slip timber creak with higher formant snap
      const baseFreq = (118 + Math.random() * 72) * pm;
      const groan = this.ctx.createOscillator();
      groan.type = 'triangle';
      groan.frequency.setValueAtTime(baseFreq, now);
      groan.frequency.linearRampToValueAtTime(baseFreq * (1.14 + Math.random() * 0.24), now + 0.18);
      groan.frequency.linearRampToValueAtTime(baseFreq * 0.76, now + 0.44);

      const gFilter = this.ctx.createBiquadFilter();
      gFilter.type = 'bandpass';
      gFilter.frequency.setValueAtTime((480 + Math.random() * 260) * pm, now);
      gFilter.Q.value = 7.2;

      const gGain = this.ctx.createGain();
      gGain.gain.setValueAtTime(0.001, now);
      gGain.gain.linearRampToValueAtTime(0.095 * inten, now + 0.05);
      gGain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);

      groan.connect(gFilter);
      gFilter.connect(gGain);
      this.connectSpatialOutput(gGain, pan, true);
      groan.start(now);
      groan.stop(now + 0.5);

      const snap = this.ctx.createBufferSource();
      snap.buffer = this.noiseBuffer;
      const sFilter = this.ctx.createBiquadFilter();
      sFilter.type = 'bandpass';
      sFilter.frequency.value = (1450 + Math.random() * 750) * pm;
      sFilter.Q.value = 4.6;
      const sGain = this.ctx.createGain();
      sGain.gain.setValueAtTime(0.001, now + 0.11);
      sGain.gain.linearRampToValueAtTime(0.068 * inten, now + 0.125);
      sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);
      snap.connect(sFilter);
      sFilter.connect(sGain);
      this.connectSpatialOutput(sGain, pan, true);
      snap.start(now + 0.11, Math.random() * 1.2, 0.15);
      return;
    }

    if (material === 'steel_stress') {
      // Bowed metallic rebar / structural I-beam groan
      const baseFreq = (132 + Math.random() * 68) * pm;
      const metal = this.ctx.createOscillator();
      metal.type = 'triangle';
      metal.frequency.setValueAtTime(baseFreq, now);
      metal.frequency.exponentialRampToValueAtTime(baseFreq * (0.66 + Math.random() * 0.18), now + 0.72);
      const mFilter = this.ctx.createBiquadFilter();
      mFilter.type = 'bandpass';
      mFilter.frequency.setValueAtTime(baseFreq * 2.8, now);
      mFilter.frequency.linearRampToValueAtTime(baseFreq * 1.9, now + 0.68);
      mFilter.Q.value = 9.5;
      const mGain = this.ctx.createGain();
      mGain.gain.setValueAtTime(0.001, now);
      mGain.gain.linearRampToValueAtTime(0.062 * inten, now + 0.14);
      mGain.gain.exponentialRampToValueAtTime(0.001, now + 0.76);
      metal.connect(mFilter);
      mFilter.connect(mGain);
      this.connectSpatialOutput(mGain, pan, true);
      metal.start(now);
      metal.stop(now + 0.78);

      const scrape = this.ctx.createOscillator();
      scrape.type = 'triangle';
      scrape.frequency.setValueAtTime(baseFreq * 0.5, now + 0.04);
      scrape.frequency.linearRampToValueAtTime(baseFreq * 0.42, now + 0.62);
      const scFilter = this.ctx.createBiquadFilter();
      scFilter.type = 'bandpass';
      scFilter.frequency.value = baseFreq * 2.2;
      scFilter.Q.value = 5.2;
      const scGain = this.ctx.createGain();
      scGain.gain.setValueAtTime(0.001, now + 0.04);
      scGain.gain.linearRampToValueAtTime(0.042 * inten, now + 0.16);
      scGain.gain.exponentialRampToValueAtTime(0.001, now + 0.64);
      scrape.connect(scFilter);
      scFilter.connect(scGain);
      this.connectSpatialOutput(scGain, pan, true);
      scrape.start(now + 0.04);
      scrape.stop(now + 0.66);
      return;
    }

    // Default: concrete_groan — heavy low-frequency beam grinding + dry plaster stress
    const baseFreq = (70 + Math.random() * 52) * pm;
    const groan = this.ctx.createOscillator();
    groan.type = 'triangle';
    groan.frequency.setValueAtTime(baseFreq, now);
    groan.frequency.linearRampToValueAtTime(baseFreq * (0.8 + Math.random() * 0.24), now + 0.38);
    groan.frequency.linearRampToValueAtTime(baseFreq * 0.64, now + 0.7);

    const gFilter = this.ctx.createBiquadFilter();
    gFilter.type = 'bandpass';
    gFilter.frequency.setValueAtTime((210 + Math.random() * 190) * pm, now);
    gFilter.Q.value = 5.2;

    const gGain = this.ctx.createGain();
    gGain.gain.setValueAtTime(0.001, now);
    gGain.gain.linearRampToValueAtTime(0.115 * inten, now + 0.09);
    gGain.gain.exponentialRampToValueAtTime(0.001, now + 0.74);

    groan.connect(gFilter);
    gFilter.connect(gGain);
    this.connectSpatialOutput(gGain, pan, true);
    groan.start(now);
    groan.stop(now + 0.76);

    const grit = this.ctx.createBufferSource();
    grit.buffer = this.noiseBuffer;
    const sFilter = this.ctx.createBiquadFilter();
    sFilter.type = 'bandpass';
    sFilter.frequency.value = (920 + Math.random() * 580) * pm;
    sFilter.Q.value = 3.4;
    const sGain = this.ctx.createGain();
    sGain.gain.setValueAtTime(0.001, now + 0.14);
    sGain.gain.linearRampToValueAtTime(0.078 * inten, now + 0.17);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    grit.connect(sFilter);
    sFilter.connect(sGain);
    this.connectSpatialOutput(sGain, pan, true);
    grit.start(now + 0.14, Math.random() * 1.2, 0.22);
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
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.045);

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(720, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

    osc.connect(lp);
    lp.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.065);

    if (this.noiseBuffer) {
      const snap = this.ctx.createBufferSource();
      snap.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1650, now);
      bp.Q.value = 1.6;
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.09, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.032);
      snap.connect(bp);
      bp.connect(nGain);
      nGain.connect(this.masterGain);
      snap.start(now, Math.random() * 1.2, 0.04);
    }
  }

  public playFootstep(
    isCrouching: boolean,
    surface: FootstepSurface = 'ceramic',
    isSprinting = false,
  ): void {
    if (!this.ctx || !this.masterGain || this.muted || this.paused) {
      return;
    }
    const now = this.ctx.currentTime;
    const profile = getFootstepAudioProfile(surface, isCrouching, isSprinting);

    // Alternate slight left/right foot placement & soften back-to-back rapid steps
    this.footstepStrideSide = this.footstepStrideSide === 1 ? -1 : 1;
    const strideDelta = this.lastFootstepAtCtx >= 0 ? now - this.lastFootstepAtCtx : 1;
    this.lastFootstepAtCtx = now;
    const cadenceGainFactor = strideDelta < 0.28 ? 0.93 : 1.0;
    const organicGain = profile.gain * cadenceGainFactor * (0.94 + Math.random() * 0.12);
    const pan = this.footstepStrideSide * profile.stereoSpread;

    // Pick next non-repeating MP3 variant from the surface's 3-sample pool
    const prevIdx = this.lastFootstepIdx[surface];
    const stepOffset = Math.random() < 0.5 ? 1 : 2;
    const nextIdx = prevIdx < 0 ? Math.floor(Math.random() * 3) : (prevIdx + stepOffset) % 3;
    this.lastFootstepIdx[surface] = nextIdx;
    const sampleKey = profile.sampleKeys[nextIdx];
    const decoded = this.footstepBuffers.get(sampleKey);

    const routeToMaster = (node: AudioNode) => {
      if (!this.ctx || !this.masterGain) return;
      if (typeof this.ctx.createStereoPanner === 'function') {
        const panner = this.ctx.createStereoPanner();
        panner.pan.setValueAtTime(Math.max(-0.5, Math.min(0.5, pan)), now);
        node.connect(panner);
        panner.connect(this.masterGain);
      } else {
        node.connect(this.masterGain);
      }
    };

    // Subtle tactile heel-floor contact thump layered softly under sample/fallback
    const thumpOsc = this.ctx.createOscillator();
    thumpOsc.type = 'sine';
    const thumpJitter = 0.95 + Math.random() * 0.1;
    thumpOsc.frequency.setValueAtTime(profile.thumpFreqHz * thumpJitter, now);
    thumpOsc.frequency.exponentialRampToValueAtTime(
      Math.max(38, profile.thumpFreqHz * 0.5),
      now + 0.052,
    );
    const thumpGain = this.ctx.createGain();
    thumpGain.gain.setValueAtTime(0.0005, now);
    thumpGain.gain.linearRampToValueAtTime(
      profile.thumpGain * cadenceGainFactor,
      now + Math.min(0.012, profile.attackFadeSec + 0.004),
    );
    thumpGain.gain.exponentialRampToValueAtTime(0.0004, now + 0.068);
    thumpOsc.connect(thumpGain);
    routeToMaster(thumpGain);
    thumpOsc.start(now);
    thumpOsc.stop(now + 0.075);

    if (decoded) {
      const src = this.ctx.createBufferSource();
      src.buffer = decoded;
      src.playbackRate.value =
        profile.minRate + Math.random() * (profile.maxRate - profile.minRate);

      // Surface tonal shaping: EQ body/presence + high-frequency material damping
      const eq = this.ctx.createBiquadFilter();
      eq.type = profile.eqType;
      eq.frequency.setValueAtTime(profile.eqFreqHz, now);
      if (profile.eqType === 'peaking') {
        eq.Q.setValueAtTime(surface === 'stairs' ? 1.55 : 1.15, now);
      }
      eq.gain.setValueAtTime(profile.eqGainDb, now);

      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(profile.lowpassHz * (0.94 + Math.random() * 0.12), now);
      lp.Q.setValueAtTime(surface === 'carpet' ? 0.5 : 0.7, now);

      // Smooth onset envelope prevents sharp transient clicks, especially on carpet
      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.001, now);
      env.gain.linearRampToValueAtTime(organicGain, now + profile.attackFadeSec);

      src.connect(eq);
      eq.connect(lp);
      lp.connect(env);
      routeToMaster(env);

      // Spatially delayed early reflections & stairwell secondary bounce
      if (this.reverbNode && profile.reverbSend > 0.01) {
        const wet = this.ctx.createGain();
        wet.gain.setValueAtTime(organicGain * profile.reverbSend, now);
        if (typeof this.ctx.createDelay === 'function') {
          const delay = this.ctx.createDelay(0.2);
          delay.delayTime.setValueAtTime(profile.wetPreDelaySec, now);
          lp.connect(delay);
          delay.connect(wet);
          if (surface === 'stairs') {
            const stairEchoDelay = this.ctx.createDelay(0.25);
            stairEchoDelay.delayTime.setValueAtTime(0.092, now);
            const stairEchoGain = this.ctx.createGain();
            stairEchoGain.gain.setValueAtTime(organicGain * 0.19, now);
            lp.connect(stairEchoDelay);
            stairEchoDelay.connect(stairEchoGain);
            stairEchoGain.connect(this.reverbNode);
          }
        } else {
          lp.connect(wet);
        }
        wet.connect(this.reverbNode);
      }

      src.start(now);
      return;
    }

    // Trigger background MP3 fetch while using a gentle surface-shaped noise fallback for the very first step
    void this.loadFootstepSample(sampleKey);
    if (!this.noiseBuffer) return;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = profile.fallbackLowpassHz + Math.random() * 90;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(organicGain * 0.28, now + profile.attackFadeSec);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (surface === 'stairs' ? 0.14 : 0.09));

    src.connect(filter);
    filter.connect(gain);
    routeToMaster(gain);
    src.start(now, Math.random() * 1.5, 0.15);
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
    osc.type = 'triangle';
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
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.linearRampToValueAtTime(760, now + 0.06);
    osc.frequency.linearRampToValueAtTime(165, now + 0.18);

    const oscBp = this.ctx.createBiquadFilter();
    oscBp.type = 'bandpass';
    oscBp.frequency.value = 1100;
    oscBp.Q.value = 1.6;

    const oGain = this.ctx.createGain();
    oGain.gain.setValueAtTime(0.18, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    osc.connect(oscBp);
    oscBp.connect(oGain);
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
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(155, now);
    osc.frequency.exponentialRampToValueAtTime(40, now + 0.095);

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(560, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.115);

    osc.connect(lp);
    lp.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.125);

    if (this.noiseBuffer) {
      const latch = this.ctx.createBufferSource();
      latch.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1320, now);
      bp.Q.value = 1.8;
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.14, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      latch.connect(bp);
      bp.connect(nGain);
      nGain.connect(this.masterGain);
      latch.start(now, Math.random() * 1.2, 0.055);
    }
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
   * Subtle tactile feedback while unwrapping P3K kit & wrapping bandage around a survivor.
   */
  public playMedkitApplyStep(stepIndex: 0 | 1, pan = 0): void {
    if (!this.ctx || !this.masterGain || this.muted || this.paused) return;
    const now = this.ctx.currentTime;
    const safePan = Math.max(-0.85, Math.min(0.85, Number.isFinite(pan) ? pan : 0));

    let dest: AudioNode = this.masterGain;
    if (typeof this.ctx.createStereoPanner === 'function') {
      const panner = this.ctx.createStereoPanner();
      panner.pan.setValueAtTime(safePan, now);
      panner.connect(this.masterGain);
      dest = panner;
    }

    // Gentle fabric/gauze rustle
    if (this.noiseBuffer) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(stepIndex === 0 ? 1850 : 1450, now);
      bp.Q.setValueAtTime(1.6, now);
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.001, now);
      ng.gain.linearRampToValueAtTime(0.042, now + 0.035);
      ng.gain.exponentialRampToValueAtTime(0.0008, now + 0.16);
      noise.connect(bp);
      bp.connect(ng);
      ng.connect(dest);
      noise.start(now, Math.random() * 1.1, 0.18);
    }

    // Soft soothing confirmation tone (ascending from step 0 -> step 1)
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(stepIndex === 0 ? 440 : 523.25, now + 0.02);
    const tg = this.ctx.createGain();
    tg.gain.setValueAtTime(0.0008, now + 0.02);
    tg.gain.linearRampToValueAtTime(0.048, now + 0.055);
    tg.gain.exponentialRampToValueAtTime(0.0008, now + 0.28);
    osc.connect(tg);
    tg.connect(dest);
    osc.start(now + 0.02);
    osc.stop(now + 0.3);
  }

  /**
   * Warm, reassuring major-9th harmonic chime played when P3K treatment stabilizes the player & survivors.
   */
  public playMedkitReliefChime(pan = 0): void {
    if (!this.ctx || !this.masterGain || this.muted || this.paused) return;
    const now = this.ctx.currentTime;
    const safePan = Math.max(-0.85, Math.min(0.85, Number.isFinite(pan) ? pan : 0));

    let dest: AudioNode = this.masterGain;
    if (typeof this.ctx.createStereoPanner === 'function') {
      const panner = this.ctx.createStereoPanner();
      panner.pan.setValueAtTime(safePan, now);
      panner.connect(this.masterGain);
      dest = panner;
    }

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1600, now);
    filter.frequency.linearRampToValueAtTime(2900, now + 0.24);
    filter.frequency.exponentialRampToValueAtTime(1100, now + 0.85);
    filter.connect(dest);
    if (this.reverbNode) {
      const wet = this.ctx.createGain();
      wet.gain.setValueAtTime(0.24, now);
      filter.connect(wet);
      wet.connect(this.reverbNode);
    }

    const notes = [523.25, 659.25, 783.99, 1174.66]; // C5 - E5 - G5 - D6
    notes.forEach((freq, idx) => {
      if (!this.ctx) return;
      const startAt = now + idx * 0.068;
      const osc = this.ctx.createOscillator();
      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, startAt);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0008, startAt);
      g.gain.linearRampToValueAtTime(idx === 3 ? 0.055 : 0.072, startAt + 0.032);
      g.gain.exponentialRampToValueAtTime(0.0008, startAt + 0.62);

      osc.connect(g);
      g.connect(filter);
      osc.start(startAt);
      osc.stop(startAt + 0.65);
    });
  }

  /**
   * Computes non-spammy seismic early-warning audio ping intervals (in seconds)
   * that accelerate gently as the predicted aftershock approaches.
   */
  public static computeCadenceSec(secondsLeft: number): number {
    const rem = Math.max(0, Number.isFinite(secondsLeft) ? secondsLeft : 0);
    if (rem <= 1.4) return 0.55;
    if (rem <= 2.6) return 0.8;
    return 1.05;
  }

  /**
   * Distinct two-tone Earthquake Early Warning (EEW) chime paired with a subtle
   * low-frequency P-wave precursor thud so players get clear acoustic preparation time.
   */
  public playAftershockEarlyWarning(stage: 'onset' | 'pulse' = 'pulse', urgency01 = 0.5): void {
    if (!this.ctx || !this.masterGain || this.muted || this.paused) return;
    const now = this.ctx.currentTime;
    const u = Math.max(0, Math.min(1, Number.isFinite(urgency01) ? urgency01 : 0.5));

    // Soft bandpass-shaped dual-tone EEW chime (880Hz -> 660Hz -> 988Hz on onset; crisp double-pip on pulse)
    const tones =
      stage === 'onset'
        ? [
            { f: 880, offset: 0, dur: 0.13, peak: 0.14 },
            { f: 659.25, offset: 0.12, dur: 0.13, peak: 0.12 },
            { f: 987.77, offset: 0.25, dur: 0.22, peak: 0.15 },
          ]
        : [
            { f: 784 + u * 80, offset: 0, dur: 0.09, peak: 0.085 + u * 0.04 },
            { f: 1046.5 + u * 110, offset: 0.095, dur: 0.12, peak: 0.09 + u * 0.04 },
          ];

    for (const t of tones) {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(t.f, now + t.offset);

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(t.f * 1.15, now + t.offset);
      bp.Q.value = 1.6;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, now + t.offset);
      gain.gain.linearRampToValueAtTime(t.peak, now + t.offset + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + t.offset + t.dur);

      osc.connect(bp);
      bp.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + t.offset);
      osc.stop(now + t.offset + t.dur + 0.02);
    }

    // Subtle P-wave seismic sub-thump signaling primary compressional arrival
    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(stage === 'onset' ? 56 : 50 + u * 10, now);
    sub.frequency.exponentialRampToValueAtTime(34, now + 0.22);

    const subGain = this.ctx.createGain();
    const subPeak = stage === 'onset' ? 0.2 : 0.1 + u * 0.07;
    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(subPeak, now + 0.02);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

    sub.connect(subGain);
    subGain.connect(this.masterGain);
    sub.start(now);
    sub.stop(now + 0.26);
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
    this.sirenOsc.type = 'triangle';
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
        // Metallic acoustic bell partials (inharmonic bell ratios, zero raw square buzz)
        [1046, 1795, 2610, 3420].forEach((freq, idx) => {
          if (!this.ctx) return;
          const osc = this.ctx.createOscillator();
          osc.type = idx === 0 ? 'triangle' : 'sine';
          osc.frequency.setValueAtTime(freq, ringStart);
          const lfo = this.ctx.createOscillator();
          lfo.type = 'sine';
          lfo.frequency.value = 16.5;
          const lfoGain = this.ctx.createGain();
          lfoGain.gain.value = idx === 0 ? 18 : 34;
          lfo.connect(lfoGain);
          lfoGain.connect(osc.frequency);

          const gain = this.ctx.createGain();
          const peak = idx === 0 ? 0.085 : idx === 1 ? 0.058 : idx === 2 ? 0.032 : 0.018;
          gain.gain.setValueAtTime(0.001, ringStart);
          gain.gain.linearRampToValueAtTime(peak, ringStart + 0.012);
          gain.gain.setValueAtTime(peak * 0.85, ringStart + ringLen - 0.08);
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
    osc.type = 'triangle';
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
   * Organic non-robotic NPC reaction cues: shaped breath/gasp aspiration and soft human-presence exhale
   * (zero harsh sawtooth vocoder buzz).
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
    const dur = Math.max(0.18, Math.min(0.42, params.durationSec * 0.68));

    // Layer 1: Natural breath/gasp aspiration burst (soft filtered noise, never metallic/robotic)
    const breathRepeats = type === 'pant' ? 2 : 1;
    const breathAmp = Math.max(0.035, Math.min(0.11, params.aspirationNoiseGain * 1.15));
    for (let b = 0; b < breathRepeats; b++) {
      const bStart = now + b * 0.24;
      const breathSrc = this.ctx.createBufferSource();
      breathSrc.buffer = this.noiseBuffer;

      const breathBp = this.ctx.createBiquadFilter();
      breathBp.type = 'bandpass';
      const startFreq =
        type === 'gasp'
          ? gender === 'male'
            ? 980
            : 1380
          : type === 'pant'
            ? b === 0
              ? 1480
              : 1020
            : gender === 'male'
              ? 860
              : 1180;
      breathBp.frequency.setValueAtTime(startFreq, bStart);
      breathBp.frequency.exponentialRampToValueAtTime(
        Math.max(420, startFreq * (type === 'gasp' ? 1.32 : 0.72)),
        bStart + dur * 0.85,
      );
      breathBp.Q.value = type === 'pant' ? 1.9 : 1.4;

      const warmLp = this.ctx.createBiquadFilter();
      warmLp.type = 'lowpass';
      warmLp.frequency.setValueAtTime(2200, bStart);

      const breathGain = this.ctx.createGain();
      breathGain.gain.setValueAtTime(0.0008, bStart);
      breathGain.gain.linearRampToValueAtTime(breathAmp, bStart + 0.045);
      breathGain.gain.exponentialRampToValueAtTime(0.0008, bStart + dur);

      breathSrc.connect(breathBp);
      breathBp.connect(warmLp);
      warmLp.connect(breathGain);
      this.connectSpatialOutput(breathGain, pan, true);
      breathSrc.start(bStart, Math.random() * 1.5, dur + 0.04);
    }

    // Layer 2: Subtle muffled rustle / foot-scuff presence cue for urgent reactions (pure soft sine/noise)
    if (type === 'shout' || type === 'call') {
      const scuffSrc = this.ctx.createBufferSource();
      scuffSrc.buffer = this.noiseBuffer;
      const scuffLp = this.ctx.createBiquadFilter();
      scuffLp.type = 'lowpass';
      scuffLp.frequency.setValueAtTime(520, now);
      const scuffGain = this.ctx.createGain();
      scuffGain.gain.setValueAtTime(0.0008, now);
      scuffGain.gain.linearRampToValueAtTime(0.045, now + 0.025);
      scuffGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.16);
      scuffSrc.connect(scuffLp);
      scuffLp.connect(scuffGain);
      this.connectSpatialOutput(scuffGain, pan, true);
      scuffSrc.start(now, Math.random() * 1.5, 0.18);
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
      osc.type = 'triangle';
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

  private playTenseBreath(volume: number, durationSec: number): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted || this.paused) return;
    const now = this.ctx.currentTime;
    const half = durationSec * 0.48;
    const phase = (offset: number, dur: number, freqStart: number, freqEnd: number, amp: number) => {
      if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(freqStart, now + offset);
      filter.frequency.linearRampToValueAtTime(freqEnd, now + offset + dur);
      filter.Q.value = 1.9;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0008, now + offset);
      gain.gain.linearRampToValueAtTime(amp, now + offset + dur * 0.32);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + offset + dur);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      src.start(now + offset, Math.random() * 1.4, dur + 0.04);
    };

    // Short sharp inhale followed by softer shaky exhale
    phase(0, half, 920, 1520, volume * 0.85);
    phase(half + 0.08, half * 1.15, 1180, 620, volume);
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
      this.windLowSource?.stop();
      this.windHighSource?.stop();
      this.sirenOsc?.stop();
      this.sirenSubOsc?.stop();
      void this.ctx?.close();
    } catch {
      // ignore teardown errors
    }
    this.footstepBuffers.clear();
    this.footstepPending.clear();
    this.ctx = null;
    this.initialized = false;
  }
}
