import {
  computeCompassHeadingDeg,
  computeCompassMarker,
  type CompassMarker,
  type ObjectiveStep,
} from './earthquakeEngine';

export type TsunamiMagnitude = 7.4 | 8.2 | 9.1;

export type TsunamiPhase =
  | 'normal_waves'
  | 'quake_alert'
  | 'receding'
  | 'approaching'
  | 'inundation'
  | 'resolved';

export type TsunamiTimeScale = 1 | 2 | 4;

export interface TsunamiMagnitudePreset {
  magnitude: TsunamiMagnitude;
  label: string;
  subtitle: string;
  referenceEvent: string;
  normalEndSec: number;
  quakeDurationSec: number;
  recedeDurationSec: number;
  /** Real-world arrival time (seconds since earthquake onset) of first tsunami wave at shoreline (z=0). */
  waveArrivalSec: number;
  /** Visual & physical crest height above mean sea level (meters). */
  peakWaveHeightM: number;
  /** Recommended safe elevation (meters) for near-field coastal hills. */
  safeElevationM: number;
  /** How far back (negative Z meters) the ocean shoreline recedes during drawback. */
  maxDrawbackM: number;
  /** How far inland (+Z meters) the wave peak surges at maximum inundation. */
  maxRunupZ: number;
  /** Coseismic coastal subsidence during megathrust events (meters). */
  subsidenceM: number;
}

/**
 * Calibrated near-field coastal tsunami presets:
 * - M 7.4 (Fast near-field): 25s strong shaking, ~5 min wave arrival.
 * - M 8.2 (Moderate megathrust): 90s shaking, ~11 min wave arrival.
 * - M 9.1 (Extreme megathrust): 240s shaking, ~18 min wave arrival, ≥20m safe elevation.
 */
export const TSUNAMI_MAGNITUDE_PRESETS: Record<TsunamiMagnitude, TsunamiMagnitudePreset> = {
  7.4: {
    magnitude: 7.4,
    label: 'M 7.4',
    subtitle: 'Dekat Pantai · Cepat',
    referenceEvent: 'Gelombang Cepat (~5 mnt)',
    normalEndSec: 8,
    quakeDurationSec: 25,
    recedeDurationSec: 65,
    waveArrivalSec: 300,
    peakWaveHeightM: 5.8,
    safeElevationM: 10,
    maxDrawbackM: 44,
    maxRunupZ: 64,
    subsidenceM: 0.25,
  },
  8.2: {
    magnitude: 8.2,
    label: 'M 8.2',
    subtitle: 'Megathrust · Menengah',
    referenceEvent: 'Gelombang Menengah (~11 mnt)',
    normalEndSec: 8,
    quakeDurationSec: 90,
    recedeDurationSec: 180,
    waveArrivalSec: 660,
    peakWaveHeightM: 10.2,
    safeElevationM: 15,
    maxDrawbackM: 68,
    maxRunupZ: 96,
    subsidenceM: 0.65,
  },
  9.1: {
    magnitude: 9.1,
    label: 'M 9.1',
    subtitle: 'Megathrust · Ekstrem',
    referenceEvent: 'Gelombang Besar (~18 mnt)',
    normalEndSec: 8,
    quakeDurationSec: 240,
    recedeDurationSec: 300,
    waveArrivalSec: 1080,
    peakWaveHeightM: 15.6,
    safeElevationM: 20,
    maxDrawbackM: 94,
    maxRunupZ: 128,
    subsidenceM: 1.25,
  },
};

export const TSUNAMI_MAGNITUDE_LIST: readonly TsunamiMagnitude[] = [7.4, 8.2, 9.1];

export function getTsunamiPreset(mag: number): TsunamiMagnitudePreset {
  if (mag >= 8.7) return TSUNAMI_MAGNITUDE_PRESETS[9.1];
  if (mag >= 7.8) return TSUNAMI_MAGNITUDE_PRESETS[8.2];
  return TSUNAMI_MAGNITUDE_PRESETS[7.4];
}

// ---------------------------------------------------------------------------
// World Geometry & Analytic Heightfield (single source of truth)
// ---------------------------------------------------------------------------

export const TSUNAMI_WORLD = {
  minX: -44,
  maxX: 44,
  oceanMinZ: -175,
  shoreZ: 0,
  beachEndZ: 24,
  coastalRoadStartZ: 24,
  coastalRoadEndZ: 34,
  villageStartZ: 34,
  villageEndZ: 74,
  hillStartZ: 74,
  hillTopStartZ: 144,
  hillTopEndZ: 170,
  maxZ: 170,
  safeZoneCenter: { x: 0, z: 156 },
  safeZoneRadius: 11.5,
  playerStart: { x: -4, z: 12 },
} as const;

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0 || 1)));
  return t * t * (3 - 2 * t);
}

/**
 * Center X offset of the winding uphill evacuation road from village to hilltop safe zone.
 */
export function getEvacRoadCenterX(z: number): number {
  if (z <= TSUNAMI_WORLD.coastalRoadEndZ) return 0;
  if (z <= TSUNAMI_WORLD.villageEndZ) {
    const t = smoothstep(TSUNAMI_WORLD.coastalRoadEndZ, TSUNAMI_WORLD.villageEndZ, z);
    return Math.sin(t * Math.PI * 0.85) * 4.5;
  }
  const t = smoothstep(TSUNAMI_WORLD.villageEndZ, TSUNAMI_WORLD.hillTopStartZ, z);
  return Math.sin(t * Math.PI * 2.0) * 11.5 * (1 - 0.65 * smoothstep(0.75, 1, t));
}

/**
 * Analytic ground elevation (meters above mean sea level).
 * Used identically for 3D terrain mesh, building/prop grounding, player slope physics,
 * all 15 NPCs, and tsunami water inundation hazard detection.
 */
export function getTsunamiTerrainHeight(x: number, z: number): number {
  let h = 0;

  if (z < 0) {
    // Gentle sandy nearshore shelf dropping deeper offshore so drawback exposes wide seabed
    const distOff = -z;
    h = 0.25 - smoothstep(0, 140, distOff) * 8.2 - distOff * 0.012;
  } else if (z < TSUNAMI_WORLD.beachEndZ) {
    // Beach public zone: 0.25m -> 2.6m
    h = 0.25 + smoothstep(0, TSUNAMI_WORLD.beachEndZ, z) * 2.35;
  } else if (z < TSUNAMI_WORLD.coastalRoadEndZ) {
    // Coastal road shoulder & asphalt corridor: 2.6m -> 3.1m
    h = 2.6 + smoothstep(TSUNAMI_WORLD.coastalRoadStartZ, TSUNAMI_WORLD.coastalRoadEndZ, z) * 0.5;
  } else if (z < TSUNAMI_WORLD.villageEndZ) {
    // Residential village gently sloping up: 3.1m -> 7.4m
    h = 3.1 + smoothstep(TSUNAMI_WORLD.villageStartZ, TSUNAMI_WORLD.villageEndZ, z) * 4.3;
  } else if (z < TSUNAMI_WORLD.hillTopStartZ) {
    // Hill climb leading to 20m safe elevation: 7.4m -> 20.8m
    h = 7.4 + smoothstep(TSUNAMI_WORLD.hillStartZ, TSUNAMI_WORLD.hillTopStartZ, z) * 13.4;
  } else {
    // Safe hilltop plateau: 20.8m -> 22.0m
    h = 20.8 + smoothstep(TSUNAMI_WORLD.hillTopStartZ, TSUNAMI_WORLD.hillTopEndZ, z) * 1.2;
  }

  // Natural flanking ridges/headlands on extreme X edges (prevents rectangular void borders)
  const absX = Math.abs(x);
  if (absX > 36 && z > -18) {
    const sideMask = smoothstep(36, 74, absX) * smoothstep(-18, 22, z);
    h += sideMask * (7.5 + Math.sin(z * 0.09 + x * 0.05) * 1.4);
  }

  // Subtle organic ground undulation away from road centerline and safe zone
  const roadDist = Math.abs(x - getEvacRoadCenterX(z));
  const roadFlatMask =
    z >= TSUNAMI_WORLD.coastalRoadStartZ && z <= TSUNAMI_WORLD.coastalRoadEndZ
      ? 0
      : smoothstep(3.2, 8.5, roadDist);
  const safeFlatMask = smoothstep(
    TSUNAMI_WORLD.safeZoneRadius - 2,
    TSUNAMI_WORLD.safeZoneRadius + 10,
    Math.hypot(x - TSUNAMI_WORLD.safeZoneCenter.x, z - TSUNAMI_WORLD.safeZoneCenter.z),
  );
  const detail =
    (Math.sin(x * 0.14 + z * 0.09) * 0.18 + Math.cos(x * 0.07 - z * 0.13) * 0.14) *
    roadFlatMask *
    safeFlatMask;

  return h + (z > 6 ? detail : 0);
}

// ---------------------------------------------------------------------------
// Real-Time Tsunami State & Wave Kinematics
// ---------------------------------------------------------------------------

export interface TsunamiRuntimeState {
  phase: TsunamiPhase;
  phaseLabel: string;
  /** Seconds elapsed since simulation start (at 1x real time). */
  simTimeSec: number;
  /** Seconds elapsed since earthquake started (<=0 during normal waves). */
  sinceQuakeSec: number;
  /** Estimated seconds until first tsunami crest reaches shoreline (z=0). */
  waveEtaSec: number;
  /** 0..1 shaking intensity. */
  quakeIntensity: number;
  /** 0..1 recession intensity during drawback phase. */
  drawbackRatio: number;
  /** Current shoreline position on Z axis (negative during drawback, positive during surge). */
  shorelineZ: number;
  /** Position of main tsunami wave front along Z axis. */
  waveFrontZ: number;
  /** Current height of approaching/surging tsunami crest above MSL. */
  waveHeightM: number;
  /** Overall coastal subsidence applied during shaking (meters). */
  subsidenceM: number;
  /** 0..1 storm sky mood progression. */
  stormMood: number;
  /** Whether emergency siren should be sounding. */
  sirenActive: boolean;
  /** Whether crowd NPCs should automatically evacuate uphill. */
  crowdEvacuating: boolean;
}

export function evaluateTsunamiState(
  simTimeSec: number,
  preset: TsunamiMagnitudePreset,
): TsunamiRuntimeState {
  const t = Math.max(0, simTimeSec);
  const normalEnd = preset.normalEndSec;
  const sinceQuake = t - normalEnd;
  const quakeEnd = preset.quakeDurationSec;
  const recedeEnd = Math.min(preset.waveArrivalSec - 42, quakeEnd + preset.recedeDurationSec);
  const approachStart = Math.max(recedeEnd, preset.waveArrivalSec - 75);
  const arrival = preset.waveArrivalSec;
  const inundationPeak = arrival + 55;
  const waveEtaSec = Math.max(0, arrival - Math.max(0, sinceQuake));

  let phase: TsunamiPhase = 'normal_waves';
  let phaseLabel = 'Ombak Normal';
  let quakeIntensity = 0;
  let drawbackRatio = 0;
  let shorelineZ = 0;
  let waveFrontZ = -190;
  let waveHeightM = 0.45;
  let subsidenceM = 0;
  let stormMood = 0;
  let sirenActive = false;
  let crowdEvacuating = false;

  if (sinceQuake < 0) {
    phase = 'normal_waves';
    phaseLabel = 'Ombak Pantai Normal';
    waveHeightM = 0.45;
    shorelineZ = Math.sin(t * 0.7) * 1.1;
  } else if (sinceQuake < quakeEnd) {
    phase = 'quake_alert';
    phaseLabel = `Gempa Kuat ${preset.label}`;
    const qNorm = sinceQuake / Math.max(1, quakeEnd);
    const envelope = Math.min(1, qNorm * 6) * (0.72 + 0.28 * (1 - qNorm * 0.35));
    const magScale = preset.magnitude >= 9.0 ? 1.0 : preset.magnitude >= 8.0 ? 0.85 : 0.7;
    quakeIntensity = Math.min(1, envelope * magScale);
    subsidenceM = preset.subsidenceM * smoothstep(0.15, 0.95, qNorm);
    stormMood = smoothstep(0, 1, qNorm) * 0.32;
    drawbackRatio = smoothstep(0.45, 1.0, qNorm) * 0.28;
    shorelineZ = -drawbackRatio * preset.maxDrawbackM;
    crowdEvacuating = sinceQuake >= Math.min(10, quakeEnd * 0.35);
    sirenActive = sinceQuake >= Math.min(14, quakeEnd * 0.5);
  } else if (sinceQuake < approachStart) {
    phase = 'receding';
    phaseLabel = 'Laut Surut! Segera ke Bukit';
    const rNorm = (sinceQuake - quakeEnd) / Math.max(1, approachStart - quakeEnd);
    drawbackRatio = 0.28 + 0.72 * smoothstep(0, 0.85, rNorm);
    shorelineZ = -drawbackRatio * preset.maxDrawbackM;
    subsidenceM = preset.subsidenceM;
    stormMood = 0.32 + rNorm * 0.33;
    sirenActive = true;
    crowdEvacuating = true;
    waveFrontZ = -175 + smoothstep(0.35, 1, rNorm) * 42;
    waveHeightM = 0.9 + smoothstep(0.3, 1, rNorm) * preset.peakWaveHeightM * 0.28;
  } else if (sinceQuake < arrival) {
    phase = 'approaching';
    phaseLabel = 'Gelombang Tsunami Mendekat!';
    const aNorm = (sinceQuake - approachStart) / Math.max(1, arrival - approachStart);
    drawbackRatio = Math.max(0.15, 1 - smoothstep(0.25, 1.0, aNorm) * 0.85);
    shorelineZ = -drawbackRatio * preset.maxDrawbackM * (1 - aNorm * 0.65);
    waveFrontZ = -133 + aNorm * 133;
    waveHeightM = preset.peakWaveHeightM * (0.28 + 0.72 * smoothstep(0, 0.9, aNorm));
    subsidenceM = preset.subsidenceM;
    stormMood = 0.65 + aNorm * 0.3;
    sirenActive = true;
    crowdEvacuating = true;
  } else if (sinceQuake < inundationPeak + 90) {
    phase = 'inundation';
    phaseLabel = 'Tsunami Menghantam Daratan!';
    const iNorm = Math.min(1, (sinceQuake - arrival) / Math.max(1, inundationPeak - arrival));
    const ebbNorm = smoothstep(inundationPeak, inundationPeak + 90, sinceQuake);
    drawbackRatio = 0;
    waveFrontZ = smoothstep(0, 1, iNorm) * preset.maxRunupZ - ebbNorm * 26;
    shorelineZ = waveFrontZ;
    waveHeightM = preset.peakWaveHeightM * (1 - ebbNorm * 0.32);
    subsidenceM = preset.subsidenceM;
    stormMood = 0.95;
    sirenActive = true;
    crowdEvacuating = true;
  } else {
    phase = 'resolved';
    phaseLabel = 'Gelombang Pertama Mereda';
    drawbackRatio = 0;
    waveFrontZ = preset.maxRunupZ * 0.55;
    shorelineZ = waveFrontZ;
    waveHeightM = preset.peakWaveHeightM * 0.45;
    subsidenceM = preset.subsidenceM;
    stormMood = 0.72;
    sirenActive = false;
    crowdEvacuating = true;
  }

  return {
    phase,
    phaseLabel,
    simTimeSec: t,
    sinceQuakeSec: sinceQuake,
    waveEtaSec,
    quakeIntensity,
    drawbackRatio,
    shorelineZ,
    waveFrontZ,
    waveHeightM,
    subsidenceM,
    stormMood,
    sirenActive,
    crowdEvacuating,
  };
}

/**
 * Water surface elevation at world (x, z) for hazard checks and shader parity.
 * Returns null if location is dry (above current water reach).
 */
export function getTsunamiWaterSurfaceY(
  x: number,
  z: number,
  state: TsunamiRuntimeState,
  timeSec: number,
): number | null {
  const ripple = Math.sin(z * 0.22 + timeSec * 1.9 + x * 0.08) * 0.16;

  if (state.phase === 'normal_waves') {
    if (z > state.shorelineZ + 1.8) return null;
    return 0.32 + ripple;
  }

  if (state.phase === 'quake_alert' || state.phase === 'receding') {
    if (z > state.shorelineZ + 0.5) return null;
    return -0.2 - state.drawbackRatio * 1.8 + ripple * 0.5;
  }

  if (state.phase === 'approaching') {
    const behindFront = z <= state.waveFrontZ + 4;
    if (z <= state.shorelineZ) return -0.15 + ripple * 0.6;
    if (!behindFront) return null;
    const distBehind = Math.max(0, state.waveFrontZ - z);
    const crestShape = Math.exp(-Math.pow(distBehind / 18, 2));
    return Math.max(0.2, state.waveHeightM * (0.45 + 0.55 * crestShape)) + ripple;
  }

  // Inundation / resolved: advancing flood bore sweeping inland up to waveFrontZ
  if (z > state.waveFrontZ) return null;
  const depthFactor = smoothstep(state.waveFrontZ, state.waveFrontZ - 26, z);
  const boreSlope = 0.62 + 0.38 * depthFactor;
  return state.waveHeightM * boreSlope + ripple * 1.4 - state.subsidenceM * 0.2;
}

// ---------------------------------------------------------------------------
// All 15 Rocketbox NPCs (6 Task NPCs + 9 Auto-Evacuating Crowd NPCs)
// ---------------------------------------------------------------------------

export interface TsunamiNpcDef {
  id: string;
  name: string;
  roleLabel: string;
  url: string;
  isTaskNpc: boolean;
  scale: number;
  startX: number;
  startZ: number;
  yaw: number;
  safeOffsetX: number;
  safeOffsetZ: number;
  runSpeed: number;
}

export const TSUNAMI_TASK_NPCS: readonly TsunamiNpcDef[] = [
  {
    id: 'ts_task_1',
    name: 'Pak Arif',
    roleLabel: 'Nelayan Pantai',
    url: '/assets/rocketbox/Male_Adult_17.low.glb',
    isTaskNpc: true,
    scale: 1.0,
    startX: 9.5,
    startZ: 14.0,
    yaw: Math.PI,
    safeOffsetX: -4.2,
    safeOffsetZ: -2.0,
    runSpeed: 5.5,
  },
  {
    id: 'ts_task_2',
    name: 'Rina',
    roleLabel: 'Pengunjung Pantai',
    url: '/assets/rocketbox/Female_Child_01.low.glb',
    isTaskNpc: true,
    scale: 0.92,
    startX: -12.0,
    startZ: 16.5,
    yaw: 0.4,
    safeOffsetX: -2.2,
    safeOffsetZ: 1.8,
    runSpeed: 5.2,
  },
  {
    id: 'ts_task_3',
    name: 'Pak Hendra',
    roleLabel: 'Petugas Pantai',
    url: '/assets/rocketbox/Security_Male_01.low.glb',
    isTaskNpc: true,
    scale: 1.0,
    startX: 3.5,
    startZ: 29.5,
    yaw: Math.PI,
    safeOffsetX: 2.5,
    safeOffsetZ: -2.5,
    runSpeed: 5.6,
  },
  {
    id: 'ts_task_4',
    name: 'Pak Budi',
    roleLabel: 'Warga Perumahan',
    url: '/assets/rocketbox/Business_Male_02.low.glb',
    isTaskNpc: true,
    scale: 1.0,
    startX: -11.5,
    startZ: 46.5,
    yaw: 1.2,
    safeOffsetX: 4.5,
    safeOffsetZ: 0.8,
    runSpeed: 5.3,
  },
  {
    id: 'ts_task_5',
    name: 'Pak Joko',
    roleLabel: 'Pekerja Bangunan',
    url: '/assets/rocketbox/Construction_Male_06.low.glb',
    isTaskNpc: true,
    scale: 1.0,
    startX: 11.4,
    startZ: 56.0,
    yaw: -1.4,
    safeOffsetX: -4.8,
    safeOffsetZ: 2.8,
    runSpeed: 5.5,
  },
  {
    id: 'ts_task_6',
    name: 'Dimas',
    roleLabel: 'Anak Kampung',
    url: '/assets/rocketbox/Male_Child_01.low.glb',
    isTaskNpc: true,
    scale: 0.92,
    startX: 7.5,
    startZ: 71.0,
    yaw: -0.9,
    safeOffsetX: 2.4,
    safeOffsetZ: 3.2,
    runSpeed: 5.2,
  },
];

export const TSUNAMI_CROWD_NPCS: readonly TsunamiNpcDef[] = [
  {
    id: 'ts_crowd_1',
    name: 'Warga 1',
    roleLabel: 'Warga',
    url: '/assets/rocketbox/Business_Male_06.low.glb',
    isTaskNpc: false,
    scale: 1.0,
    startX: -18.0,
    startZ: 12.0,
    yaw: Math.PI * 0.9,
    safeOffsetX: -7.5,
    safeOffsetZ: 4.0,
    runSpeed: 5.1,
  },
  {
    id: 'ts_crowd_2',
    name: 'Warga 2',
    roleLabel: 'Warga',
    url: '/assets/rocketbox/Construction_Male_07.low.glb',
    isTaskNpc: false,
    scale: 1.0,
    startX: 17.5,
    startZ: 15.5,
    yaw: Math.PI * 1.1,
    safeOffsetX: 7.2,
    safeOffsetZ: 3.6,
    runSpeed: 5.4,
  },
  {
    id: 'ts_crowd_3',
    name: 'Warga 3',
    roleLabel: 'Warga',
    url: '/assets/rocketbox/Construction_Male_08.low.glb',
    isTaskNpc: false,
    scale: 1.0,
    startX: -6.0,
    startZ: 31.0,
    yaw: 0.6,
    safeOffsetX: -6.5,
    safeOffsetZ: -4.2,
    runSpeed: 5.0,
  },
  {
    id: 'ts_crowd_4',
    name: 'Pelajar 1',
    roleLabel: 'Anak Pantai',
    url: '/assets/rocketbox/anak_laki_hijau.glb',
    isTaskNpc: false,
    scale: 0.88,
    startX: 4.0,
    startZ: 13.5,
    yaw: -0.3,
    safeOffsetX: 6.2,
    safeOffsetZ: -3.5,
    runSpeed: 4.9,
  },
  {
    id: 'ts_crowd_5',
    name: 'Pelajar 2',
    roleLabel: 'Anak Pantai',
    url: '/assets/rocketbox/anak_laki_kuning.glb',
    isTaskNpc: false,
    scale: 0.88,
    startX: 10.6,
    startZ: 42.0,
    yaw: -1.1,
    safeOffsetX: -5.8,
    safeOffsetZ: 5.0,
    runSpeed: 5.2,
  },
  {
    id: 'ts_crowd_6',
    name: 'Pelajar 3',
    roleLabel: 'Anak Pantai',
    url: '/assets/rocketbox/anak_laki_merah.glb',
    isTaskNpc: false,
    scale: 0.88,
    startX: -17.0,
    startZ: 53.0,
    yaw: 1.4,
    safeOffsetX: 5.4,
    safeOffsetZ: 5.4,
    runSpeed: 5.3,
  },
  {
    id: 'ts_crowd_7',
    name: 'Pelajar 4',
    roleLabel: 'Anak Pantai',
    url: '/assets/rocketbox/anak_perempuan_biru.glb',
    isTaskNpc: false,
    scale: 0.88,
    startX: -4.5,
    startZ: 60.0,
    yaw: 0.2,
    safeOffsetX: -3.0,
    safeOffsetZ: 6.0,
    runSpeed: 4.8,
  },
  {
    id: 'ts_crowd_8',
    name: 'Pelajar 5',
    roleLabel: 'Anak Pantai',
    url: '/assets/rocketbox/anak_perempuan_oranye.glb',
    isTaskNpc: false,
    scale: 0.88,
    startX: 18.0,
    startZ: 66.0,
    yaw: -1.6,
    safeOffsetX: 3.4,
    safeOffsetZ: 6.1,
    runSpeed: 5.1,
  },
  {
    id: 'ts_crowd_9',
    name: 'Pelajar 6',
    roleLabel: 'Anak Pantai',
    url: '/assets/rocketbox/anak_perempuan_toska.glb',
    isTaskNpc: false,
    scale: 0.88,
    startX: 1.5,
    startZ: 88.0,
    yaw: 0.0,
    safeOffsetX: 0.0,
    safeOffsetZ: 5.6,
    runSpeed: 4.7,
  },
];

export const ALL_TSUNAMI_NPCS: readonly TsunamiNpcDef[] = [
  ...TSUNAMI_TASK_NPCS,
  ...TSUNAMI_CROWD_NPCS,
];

// ---------------------------------------------------------------------------
// Modular Village Houses & Evacuation Colliders
// ---------------------------------------------------------------------------

export interface TsunamiHouseSpec {
  id: string;
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  rotY: number;
  wallTint: number;
  roofTint: number;
  hasPorch: boolean;
}

export const TSUNAMI_HOUSES: readonly TsunamiHouseSpec[] = [
  // Left village cluster (clear wide central winding road)
  { id: 'h1', x: -19, z: 42, w: 7.4, d: 6.2, h: 3.6, rotY: 0.04, wallTint: 0xf4efe4, roofTint: 0xb85c3a, hasPorch: true },
  { id: 'h2', x: -29, z: 44, w: 6.8, d: 5.8, h: 3.4, rotY: -0.08, wallTint: 0xe6ecf0, roofTint: 0x9c4d35, hasPorch: false },
  { id: 'h3', x: -16, z: 58, w: 8.2, d: 6.4, h: 3.9, rotY: 0.06, wallTint: 0xf2e4cf, roofTint: 0xa44a32, hasPorch: true },
  { id: 'h4', x: -28, z: 62, w: 7.0, d: 6.0, h: 3.5, rotY: 0.02, wallTint: 0xe5efe8, roofTint: 0x7e3f2d, hasPorch: false },
  { id: 'h5', x: -18, z: 73, w: 6.8, d: 5.4, h: 3.5, rotY: -0.05, wallTint: 0xf7f2e8, roofTint: 0xba5f3d, hasPorch: true },

  // Right village cluster
  { id: 'h6', x: 18, z: 41, w: 7.6, d: 6.0, h: 3.6, rotY: -0.06, wallTint: 0xeee9dd, roofTint: 0xa64e34, hasPorch: true },
  { id: 'h7', x: 29, z: 45, w: 7.0, d: 5.8, h: 3.5, rotY: 0.05, wallTint: 0xf3e8d8, roofTint: 0x8b442f, hasPorch: false },
  { id: 'h8', x: 19, z: 56, w: 8.0, d: 6.5, h: 4.1, rotY: -0.04, wallTint: 0xe4edf2, roofTint: 0xb15536, hasPorch: true },
  { id: 'h9', x: 30, z: 61, w: 6.8, d: 5.8, h: 3.4, rotY: -0.09, wallTint: 0xf4ebe0, roofTint: 0x994a33, hasPorch: false },
  { id: 'h10', x: 21, z: 72, w: 7.2, d: 5.6, h: 3.6, rotY: 0.04, wallTint: 0xe8efe6, roofTint: 0xa95235, hasPorch: true },

  // Lower hill edge cottages flanking road
  { id: 'h11', x: -18, z: 89, w: 6.2, d: 5.2, h: 3.4, rotY: 0.14, wallTint: 0xf5efe6, roofTint: 0xa54f34, hasPorch: true },
  { id: 'h12', x: 22, z: 92, w: 6.4, d: 5.2, h: 3.5, rotY: -0.15, wallTint: 0xebe6db, roofTint: 0x8c4530, hasPorch: true },
];

export interface TsunamiColliderRect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export function getTsunamiHouseColliders(): TsunamiColliderRect[] {
  return TSUNAMI_HOUSES.map((h) => {
    const porchLeft = h.hasPorch && h.x > 0 ? 1.45 : 0;
    const porchRight = h.hasPorch && h.x < 0 ? 1.45 : 0;
    return {
      minX: h.x - h.w * 0.54 - porchLeft,
      maxX: h.x + h.w * 0.54 + porchRight,
      minZ: h.z - h.d * 0.54,
      maxZ: h.z + h.d * 0.54,
    };
  });
}

export type TsunamiObstacleKind = 'jump' | 'crouch' | 'danger';

export interface TsunamiObstacleDef {
  id: string;
  label: string;
  kind: TsunamiObstacleKind;
  x: number;
  z: number;
  w: number;
  d: number;
  rotY?: number;
  clearedByBreaker?: boolean;
}

/**
 * Real-world earthquake hazards along the coastal road & hillside evacuation route.
 * Become active once the earthquake hits (`phase !== 'normal_waves'`), so players
 * experience jump [Space], crouch [C], hazard dodging, and breaker shut-off just
 * like Mode Gempa Kuat.
 */
export const TSUNAMI_OBSTACLES: readonly TsunamiObstacleDef[] = [
  {
    id: 'ts_obs_rubble_beach',
    label: 'Puing Jalan Pesisir',
    kind: 'danger',
    x: 1.8,
    z: 30.5,
    w: 2.2,
    d: 1.5,
  },
  {
    id: 'ts_obs_log_road',
    label: 'Batang Pohon Tumbang (Lompat [Space])',
    kind: 'jump',
    x: getEvacRoadCenterX(40),
    z: 40,
    w: 4.8,
    d: 1.15,
    rotY: 0.08,
  },
  {
    id: 'ts_obs_wire_village',
    label: 'Kabel Listrik Menjuntai (Merunduk [C])',
    kind: 'crouch',
    x: getEvacRoadCenterX(51),
    z: 51,
    w: 5.4,
    d: 1.1,
    clearedByBreaker: true,
  },
  {
    id: 'ts_obs_barrier_mid',
    label: 'Barikade Beton Retak (Lompat [Space])',
    kind: 'jump',
    x: getEvacRoadCenterX(64) - 0.6,
    z: 64,
    w: 3.6,
    d: 1.0,
    rotY: -0.14,
  },
  {
    id: 'ts_obs_mud_hill',
    label: 'Lumpur & Batu Longsor',
    kind: 'danger',
    x: getEvacRoadCenterX(80) + 1.2,
    z: 80,
    w: 2.8,
    d: 2.2,
  },
  {
    id: 'ts_obs_log_hill',
    label: 'Dahan Pohon Bukit (Lompat [Space])',
    kind: 'jump',
    x: getEvacRoadCenterX(96),
    z: 96,
    w: 4.6,
    d: 1.1,
    rotY: 0.12,
  },
  {
    id: 'ts_obs_wire_upper',
    label: 'Kabel Tiang Miring (Merunduk [C])',
    kind: 'crouch',
    x: getEvacRoadCenterX(112),
    z: 112,
    w: 5.2,
    d: 1.1,
    clearedByBreaker: true,
  },
  {
    id: 'ts_obs_boulder_upper',
    label: 'Batu Longsor Lereng',
    kind: 'danger',
    x: getEvacRoadCenterX(126) - 1.4,
    z: 126,
    w: 2.3,
    d: 2.0,
  },
];

export interface TsunamiMedkitDef {
  id: string;
  label: string;
  x: number;
  z: number;
}

export const TSUNAMI_MEDKITS: readonly TsunamiMedkitDef[] = [
  { id: 'ts_med_beach', label: 'Kotak P3K Pantai', x: -5.4, z: 22.2 },
  { id: 'ts_med_village', label: 'Kotak P3K Desa', x: getEvacRoadCenterX(58) + 4.0, z: 58 },
  { id: 'ts_med_hill', label: 'Kotak P3K Bukit', x: getEvacRoadCenterX(104) - 4.0, z: 104 },
];

export const TSUNAMI_COASTAL_BREAKER = {
  id: 'ts_breaker',
  label: 'Putus Panel Listrik Pantai',
  x: 6.2,
  z: 34.4,
} as const;

export function resolveTsunamiCollision(
  x: number,
  z: number,
  radius = 0.6,
  colliders: readonly TsunamiColliderRect[] = getTsunamiHouseColliders(),
): { x: number; z: number } {
  let nx = Math.max(TSUNAMI_WORLD.minX + radius, Math.min(TSUNAMI_WORLD.maxX - radius, x));
  let nz = Math.max(4, Math.min(TSUNAMI_WORLD.maxZ - 4, z));

  for (const r of colliders) {
    const cx = Math.max(r.minX, Math.min(r.maxX, nx));
    const cz = Math.max(r.minZ, Math.min(r.maxZ, nz));
    const dx = nx - cx;
    const dz = nz - cz;
    const d2 = dx * dx + dz * dz;
    if (d2 < radius * radius) {
      if (d2 > 1e-6) {
        const d = Math.sqrt(d2);
        const push = radius - d;
        nx += (dx / d) * push;
        nz += (dz / d) * push;
      } else {
        // Inside box: push to nearest face
        const dLeft = Math.abs(nx - r.minX);
        const dRight = Math.abs(r.maxX - nx);
        const dBack = Math.abs(nz - r.minZ);
        const dFront = Math.abs(r.maxZ - nz);
        const m = Math.min(dLeft, dRight, dBack, dFront);
        if (m === dLeft) nx = r.minX - radius;
        else if (m === dRight) nx = r.maxX + radius;
        else if (m === dBack) nz = r.minZ - radius;
        else nz = r.maxZ + radius;
      }
    }
  }
  return { x: nx, z: nz };
}

// ---------------------------------------------------------------------------
// Tsunami Quiz Bank (3 Checkpoints along the Evacuation Route)
// ---------------------------------------------------------------------------

export interface TsunamiQuizQuestion {
  id: string;
  triggerZ: number;
  title: string;
  question: string;
  options: [string, string, string];
  correctIndex: 0 | 1 | 2;
  explanation: string;
}

export const TSUNAMI_QUIZ_BANK: readonly TsunamiQuizQuestion[] = [
  {
    id: 'ts_quiz_beach',
    triggerZ: 28,
    title: 'Pos Kuis 1 · Tanda Alam Tsunami',
    question: 'Ketika gempa kuat selesai dan air laut tiba-tiba surut jauh dari pantai, tindakan paling tepat adalah?',
    options: [
      'Menunggu di bibir pantai untuk memotret ikan yang terdampar',
      'Segera lari menuju tempat tinggi/bukit tanpa menunggu sirine resmi',
      'Mengendarai mobil menyusuri garis pantai untuk melihat ombak',
    ],
    correctIndex: 1,
    explanation: 'Air laut yang surut cepat adalah tanda alam klasik gelombang tsunami akan datang; segera evakuasi ke tempat tinggi.',
  },
  {
    id: 'ts_quiz_village',
    triggerZ: 68,
    title: 'Pos Kuis 2 · Ketinggian Zona Aman',
    question: 'Berapa perkiraan ketinggian minimum area bukit yang aman saat evakuasi tsunami besar?',
    options: [
      'Minimal sekitar 20 meter di atas permukaan laut',
      'Cukup 2 meter di atas jalan raya pantai',
      'Bertahan di lantai 1 rumah dekat bibir pantai',
    ],
    correctIndex: 0,
    explanation: 'Jika gempa kuat terasa lama, segera menjauh dari pantai dan naik ke dataran tinggi minimal sekitar 20 meter.',
  },
  {
    id: 'ts_quiz_hill',
    triggerZ: 146,
    title: 'Pos Kuis 3 · Di Zona Aman Bukit',
    question: 'Setelah gelombang tsunami pertama mereda, bolehkah warga langsung turun kembali ke perumahan pantai?',
    options: [
      'Boleh asalkan matahari sudah terlihat cerah kembali',
      'Boleh jika hanya ingin memeriksa kendaraan yang diparkir',
      'Tidak boleh; tsunami datang bergelombang — tunggu pernyataan aman resmi',
    ],
    correctIndex: 2,
    explanation: 'Tsunami biasanya terdiri dari beberapa rangkaian gelombang susulan yang bisa lebih besar dari gelombang pertama.',
  },
];

export interface TsunamiRunResult {
  completed: boolean;
  magnitude: TsunamiMagnitude;
  score: number;
  safetyRank: 'S' | 'A' | 'B' | 'C';
  elapsedSimSec: number;
  maxElevationM: number;
  taskNpcsSaved: number;
  taskNpcsTotal: number;
  crowdNpcsSafe: number;
  crowdNpcsTotal: number;
  quizCorrect: number;
  quizTotal: number;
  healthLeft: number;
  minFocus?: number;
  finalFocus?: number;
  breakerCut?: boolean;
  medkitsUsed?: number;
  protectedDuringQuake?: boolean;
  distanceTraveled?: number;
  splitTimes?: Array<{ distanceM: number; elapsedSec: number }>;
}

export function computeTsunamiScore(params: {
  completed: boolean;
  magnitude: TsunamiMagnitude;
  healthLeft: number;
  taskNpcsSaved: number;
  quizCorrect: number;
  quizTotal: number;
  elapsedSimSec: number;
}): { score: number; safetyRank: 'S' | 'A' | 'B' | 'C' } {
  const preset = getTsunamiPreset(params.magnitude);
  let score = 0;
  if (params.completed) score += 34;
  score += Math.round((Math.max(0, Math.min(100, params.healthLeft)) / 100) * 18);
  score += Math.round((Math.max(0, Math.min(6, params.taskNpcsSaved)) / 6) * 20);
  if (params.quizTotal > 0) {
    score += Math.round((params.quizCorrect / params.quizTotal) * 12);
  } else if (params.completed) {
    score += 12;
  }
  const speedRatio = Math.max(0, 1 - params.elapsedSimSec / Math.max(1, preset.waveArrivalSec * 1.15));
  if (params.completed) {
    score += Math.round(speedRatio * 16);
  }

  const safetyScore = Math.max(0, Math.min(100, score));
  const safetyRank: 'S' | 'A' | 'B' | 'C' =
    safetyScore >= 90 ? 'S' : safetyScore >= 75 ? 'A' : safetyScore >= 58 ? 'B' : 'C';

  return { score: safetyScore, safetyRank };
}

export function buildTsunamiObjectives(params: {
  phase: TsunamiPhase;
  taskSaved: number;
  taskTotal: number;
  elevationM: number;
  safeElevationM: number;
  distToHillM: number;
}): ObjectiveStep[] {
  const quakeDone = params.phase !== 'normal_waves';
  const npcsDone = params.taskSaved >= params.taskTotal;
  const hillDone =
    params.distToHillM <= 8 && params.elevationM >= params.safeElevationM;

  return [
    {
      id: 'ts_obj_alert',
      label: quakeDone
        ? 'Tanda alam terdeteksi — segera naik ke bukit'
        : 'Pantau tanda gempa kuat & surut air laut',
      status: quakeDone ? 'done' : 'active',
    },
    {
      id: 'ts_obj_npcs',
      label: `Ajak warga pesisir ikut (${params.taskSaved}/${params.taskTotal})`,
      status: npcsDone ? 'done' : quakeDone ? 'active' : 'pending',
    },
    {
      id: 'ts_obj_hill',
      label: `Capai Titik Kumpul Bukit Aman (≥ ${params.safeElevationM} m)`,
      status: hillDone ? 'done' : quakeDone ? 'active' : 'pending',
    },
  ];
}

export function buildTsunamiCompassMarkers(params: {
  playerX: number;
  playerZ: number;
  camYaw: number;
  pendingTaskNpcs: ReadonlyArray<{ id: string; name: string; x: number; z: number }>;
}): { headingDeg: number; markers: CompassMarker[] } {
  // Tsunami camYaw=0 looks toward +Z (inland/hill), whereas computeCompassHeadingDeg
  // assumes forward = -Z at yaw=0. Shifting by Math.PI aligns world bearings identically.
  const viewYaw = params.camYaw + Math.PI;
  const headingDeg = computeCompassHeadingDeg(viewYaw);

  const hillMarker = computeCompassMarker(
    'ts_hill_safe',
    'Bukit Aman',
    'exit',
    true,
    params.playerX,
    params.playerZ,
    viewYaw,
    TSUNAMI_WORLD.safeZoneCenter.x,
    TSUNAMI_WORLD.safeZoneCenter.z,
  );

  const npcMarkers = params.pendingTaskNpcs
    .map((npc) =>
      computeCompassMarker(
        npc.id,
        `Ajak ${npc.name}`,
        'npc',
        false,
        params.playerX,
        params.playerZ,
        viewYaw,
        npc.x,
        npc.z,
      ),
    )
    .sort((a, b) => a.distanceM - b.distanceM)
    .slice(0, 3);

  return {
    headingDeg,
    markers: [hillMarker, ...npcMarkers],
  };
}

export type TsunamiZoneLessonKey = 'pantai_rawan' | 'jalan_evakuasi' | 'lereng_menanjak' | 'bukit_aman';

export function getTsunamiZoneLesson(
  key: TsunamiZoneLessonKey,
  safeElevationM = 20,
): { title: string; body: string; tone: 'info' | 'warning' | 'safe' } {
  switch (key) {
    case 'pantai_rawan':
      return {
        title: 'Zona Pesisir Rawan',
        body: 'Bila gempa kuat terasa lama atau air laut surut drastis, segera jauhi garis pantai tanpa menunggu sirine resmi.',
        tone: 'warning',
      };
    case 'jalan_evakuasi':
      return {
        title: 'Jalur Evakuasi Pesisir',
        body: 'Ikuti rambu hijau menuju dataran tinggi dengan berjalan kaki; hindari kendaraan yang berpotensi macet.',
        tone: 'info',
      };
    case 'lereng_menanjak':
      return {
        title: 'Lereng Menuju Zona Aman',
        body: `Terus mendaki hingga melampaui ketinggian aman sekitar ${safeElevationM} meter dan waspadai kabel listrik atau puing.`,
        tone: 'info',
      };
    case 'bukit_aman':
      return {
        title: 'Zona Aman Perbukitan',
        body: 'Tetap berada di atas bukit sampai ada pengumuman resmi karena tsunami dapat datang dalam beberapa gelombang.',
        tone: 'safe',
      };
  }
}

export function computeTsunamiPathWaypoints(
  startX: number,
  startZ: number,
  targetX: number,
  targetZ: number,
): Array<{ x: number; z: number }> {
  const dist = Math.hypot(targetX - startX, targetZ - startZ);
  if (dist < 1.0) {
    return [{ x: targetX, z: targetZ }];
  }

  // Jika tujuan berada di atas lereng bukit evakuasi (z menuju perbukitan)
  const isEvacRoute = targetZ > startZ + 6;
  if (!isEvacRoute) {
    return [{ x: targetX, z: targetZ }];
  }

  const waypoints: Array<{ x: number; z: number }> = [];
  const startRoadX = getEvacRoadCenterX(startZ);
  const isOffRoad = Math.abs(startX - startRoadX) > 3.0;

  let currentZ = startZ;
  if (isOffRoad) {
    const entryZ = Math.min(targetZ - 2, startZ + 6);
    waypoints.push({ x: getEvacRoadCenterX(entryZ), z: entryZ });
    currentZ = entryZ;
  }

  // Langkah sepanjang jalan evakuasi setiap 12 meter
  const step = 12;
  for (let z = currentZ + step; z < targetZ - 4; z += step) {
    waypoints.push({ x: getEvacRoadCenterX(z), z });
  }

  waypoints.push({ x: targetX, z: targetZ });
  return waypoints;
}

