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
  /** Arrival time (seconds since earthquake onset) of first tsunami wave at shoreline (z=0): 300s (5 minutes) across all tiers. */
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
 * Calibrated near-field coastal tsunami presets (tsunamigenic earthquakes only: M 7.4 / M 8.2 / M 9.1).
 * All tiers share a fixed 5-minute (300s) tsunami arrival ETA; difficulty scales through
 * progressively heavier earthquake destruction & obstacle density along the evacuation route:
 * - M 7.4 (Kuat): 4 rintangan gempa (pohon tumbang, puing rumah, tiang listrik putus, barikade retak).
 * - M 8.2 (Sangat Kuat): 8 rintangan (+ mobil terguling, reruntuhan rumah, pohon bukit, longsor).
 * - M 9.1 (Ekstrem): 12 rintangan (+ mobil terguling atas, tiang listrik ke-2, rumah ambruk berat, pohon lereng).
 */
export const TSUNAMI_MAGNITUDE_PRESETS: Record<TsunamiMagnitude, TsunamiMagnitudePreset> = {
  7.4: {
    magnitude: 7.4,
    label: 'M 7.4',
    subtitle: 'Kuat · 4 Rintangan Gempa',
    referenceEvent: 'Tsunami Kuat (ETA 5 mnt)',
    normalEndSec: 8,
    quakeDurationSec: 20,
    recedeDurationSec: 80,
    waveArrivalSec: 300,
    peakWaveHeightM: 7.2,
    safeElevationM: 12,
    maxDrawbackM: 48,
    maxRunupZ: 74,
    subsidenceM: 0.35,
  },
  8.2: {
    magnitude: 8.2,
    label: 'M 8.2',
    subtitle: 'Sangat Kuat · 8 Rintangan Gempa',
    referenceEvent: 'Tsunami Megathrust (ETA 5 mnt)',
    normalEndSec: 8,
    quakeDurationSec: 26,
    recedeDurationSec: 76,
    waveArrivalSec: 300,
    peakWaveHeightM: 11.0,
    safeElevationM: 16,
    maxDrawbackM: 70,
    maxRunupZ: 102,
    subsidenceM: 0.7,
  },
  9.1: {
    magnitude: 9.1,
    label: 'M 9.1',
    subtitle: 'Ekstrem · 12 Rintangan Gempa',
    referenceEvent: 'Megathrust Ekstrem (ETA 5 mnt)',
    normalEndSec: 8,
    quakeDurationSec: 32,
    recedeDurationSec: 72,
    waveArrivalSec: 300,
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
  const recedeEnd = Math.min(preset.waveArrivalSec - 50, quakeEnd + preset.recedeDurationSec);
  const approachStart = Math.max(recedeEnd, preset.waveArrivalSec - 70);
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
    const magScale =
      preset.magnitude >= 9.0
        ? 1.0
        : preset.magnitude >= 8.0
          ? 0.86
          : 0.74;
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
    url: '/assets/rocketbox/Gardener_Male_01.low.glb',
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
    url: '/assets/rocketbox/Construction_Male_07.low.glb',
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
    url: '/assets/rocketbox/Sports_Male_01.low.glb',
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
    url: '/assets/rocketbox/Sports_Female_01.low.glb',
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
    url: '/assets/rocketbox/Female_Adult_05.low.glb',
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
  {
    id: 'ts_crowd_10',
    name: 'Bu Sari',
    roleLabel: 'Pengunjung Pantai',
    url: '/assets/rocketbox/Female_Adult_01.low.glb',
    isTaskNpc: false,
    scale: 0.98,
    startX: -14.5,
    startZ: 10.0,
    yaw: 0.9,
    safeOffsetX: -8.5,
    safeOffsetZ: -1.2,
    runSpeed: 5.0,
  },
  {
    id: 'ts_crowd_11',
    name: 'Bu Ratna',
    roleLabel: 'Pengunjung Pantai',
    url: '/assets/rocketbox/Female_Adult_02.low.glb',
    isTaskNpc: false,
    scale: 0.97,
    startX: 13.8,
    startZ: 10.5,
    yaw: -0.8,
    safeOffsetX: 8.4,
    safeOffsetZ: -0.8,
    runSpeed: 4.9,
  },
  {
    id: 'ts_crowd_12',
    name: 'Pak Rahmat',
    roleLabel: 'Warga Pesisir',
    url: '/assets/rocketbox/Male_Adult_03.low.glb',
    isTaskNpc: false,
    scale: 1.0,
    startX: 1.2,
    startZ: 18.0,
    yaw: Math.PI * 0.95,
    safeOffsetX: -0.4,
    safeOffsetZ: -3.2,
    runSpeed: 5.2,
  },
  {
    id: 'ts_crowd_13',
    name: 'dr. Arman',
    roleLabel: 'Relawan Medis',
    url: '/assets/rocketbox/Medical_Male_01.low.glb',
    isTaskNpc: false,
    scale: 1.0,
    startX: 16.2,
    startZ: 29.0,
    yaw: -1.2,
    safeOffsetX: 0.4,
    safeOffsetZ: -6.2,
    runSpeed: 5.4,
  },
  {
    id: 'ts_crowd_14',
    name: 'Bu Maya',
    roleLabel: 'Wisatawan',
    url: '/assets/rocketbox/Business_Female_01.low.glb',
    isTaskNpc: false,
    scale: 0.98,
    startX: -24.0,
    startZ: 14.5,
    yaw: 1.1,
    safeOffsetX: -4.8,
    safeOffsetZ: -6.0,
    runSpeed: 5.1,
  },
  {
    id: 'ts_crowd_15',
    name: 'Bu Nina',
    roleLabel: 'Warga Pesisir',
    url: '/assets/rocketbox/Business_Female_02.low.glb',
    isTaskNpc: false,
    scale: 0.97,
    startX: -2.0,
    startZ: 29.5,
    yaw: 0.35,
    safeOffsetX: -8.2,
    safeOffsetZ: 1.4,
    runSpeed: 5.2,
  },
  {
    id: 'ts_crowd_16',
    name: 'Bu Dini',
    roleLabel: 'Warga Desa',
    url: '/assets/rocketbox/Business_Female_03.low.glb',
    isTaskNpc: false,
    scale: 0.97,
    startX: 5.0,
    startZ: 38.5,
    yaw: -0.65,
    safeOffsetX: 8.0,
    safeOffsetZ: -5.0,
    runSpeed: 5.0,
  },
  {
    id: 'ts_crowd_17',
    name: 'Pak Wahyu',
    roleLabel: 'Warga Desa',
    url: '/assets/rocketbox/Business_Male_02.low.glb',
    isTaskNpc: false,
    scale: 1.0,
    startX: -9.5,
    startZ: 51.0,
    yaw: 1.0,
    safeOffsetX: -8.0,
    safeOffsetZ: 6.8,
    runSpeed: 5.3,
  },
  {
    id: 'ts_crowd_18',
    name: 'Pak Dedi',
    roleLabel: 'Warga Desa',
    url: '/assets/rocketbox/Business_Male_03.low.glb',
    isTaskNpc: false,
    scale: 1.0,
    startX: 12.5,
    startZ: 63.0,
    yaw: -1.1,
    safeOffsetX: 8.2,
    safeOffsetZ: 6.6,
    runSpeed: 5.2,
  },
  {
    id: 'ts_crowd_19',
    name: 'Pak Agus',
    roleLabel: 'Warga Bukit',
    url: '/assets/rocketbox/Business_Male_06.low.glb',
    isTaskNpc: false,
    scale: 1.0,
    startX: -8.5,
    startZ: 78.0,
    yaw: 0.7,
    safeOffsetX: 4.6,
    safeOffsetZ: -6.2,
    runSpeed: 5.3,
  },
  {
    id: 'ts_crowd_20',
    name: 'Pak Tono',
    roleLabel: 'Pekerja Desa',
    url: '/assets/rocketbox/Construction_Male_08.low.glb',
    isTaskNpc: false,
    scale: 1.0,
    startX: 7.8,
    startZ: 82.0,
    yaw: -0.9,
    safeOffsetX: -2.8,
    safeOffsetZ: -6.8,
    runSpeed: 5.4,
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

export type TsunamiObstacleVisualType =
  | 'fallen_tree'
  | 'damaged_house_debris'
  | 'snapped_pole_wire'
  | 'overturned_car'
  | 'concrete_barrier'
  | 'landslide';

export interface TsunamiObstacleDef {
  id: string;
  label: string;
  kind: TsunamiObstacleKind;
  visualType: TsunamiObstacleVisualType;
  x: number;
  z: number;
  w: number;
  d: number;
  rotY?: number;
  clearedByBreaker?: boolean;
  /** Minimum tsunamigenic earthquake magnitude required for this obstacle to spawn (7.4 / 8.2 / 9.1). */
  minMagnitude: TsunamiMagnitude;
}

/**
 * Earthquake-induced hazards along the coastal road & hillside evacuation route.
 * Filtered dynamically by chosen earthquake magnitude (all tiers have 5-minute ETA):
 * - M 7.4 (Kuat): 4 obstacles (fallen tree, damaged house rubble, snapped pole/wire, cracked barrier)
 * - M 8.2 (Sangat Kuat): 8 obstacles (+ overturned car, heavy house collapse, hill tree, landslide)
 * - M 9.1 (Ekstrem): 12 obstacles (+ 2nd overturned car, 2nd snapped utility pole, 3rd house collapse, upper fallen tree)
 */
export const TSUNAMI_OBSTACLES: readonly TsunamiObstacleDef[] = [
  // --- Tier 1: M 7.4 (4 obstacles) ---
  {
    id: 'ts_obs_tree_lower',
    label: 'Pohon Kelapa Tumbang (Lompat [Space])',
    kind: 'jump',
    visualType: 'fallen_tree',
    x: getEvacRoadCenterX(40),
    z: 40,
    w: 4.8,
    d: 1.15,
    rotY: 0.08,
    minMagnitude: 7.4,
  },
  {
    id: 'ts_obs_house_debris_1',
    label: 'Reruntuhan Rumah Rusak',
    kind: 'danger',
    visualType: 'damaged_house_debris',
    x: getEvacRoadCenterX(54) - 2.3,
    z: 54,
    w: 2.5,
    d: 2.0,
    rotY: 0.16,
    minMagnitude: 7.4,
  },
  {
    id: 'ts_obs_wire_village',
    label: 'Tiang Listrik Putus & Kabel Menjuntai (Merunduk [C])',
    kind: 'crouch',
    visualType: 'snapped_pole_wire',
    x: getEvacRoadCenterX(67),
    z: 67,
    w: 5.4,
    d: 1.1,
    clearedByBreaker: true,
    minMagnitude: 7.4,
  },
  {
    id: 'ts_obs_barrier_mid',
    label: 'Barikade Beton Retak (Lompat [Space])',
    kind: 'jump',
    visualType: 'concrete_barrier',
    x: getEvacRoadCenterX(96),
    z: 96,
    w: 4.0,
    d: 1.0,
    rotY: -0.1,
    minMagnitude: 7.4,
  },

  // --- Tier 2: M 8.2 (+4 -> 8 obstacles) ---
  {
    id: 'ts_obs_car_overturned_1',
    label: 'Mobil Terguling di Jalan Desa',
    kind: 'danger',
    visualType: 'overturned_car',
    x: getEvacRoadCenterX(47) + 2.2,
    z: 47,
    w: 2.5,
    d: 3.4,
    rotY: 0.24,
    minMagnitude: 8.2,
  },
  {
    id: 'ts_obs_house_debris_2',
    label: 'Dinding & Genteng Rumah Ambruk',
    kind: 'danger',
    visualType: 'damaged_house_debris',
    x: getEvacRoadCenterX(62) + 2.4,
    z: 62,
    w: 2.6,
    d: 2.1,
    rotY: -0.22,
    minMagnitude: 8.2,
  },
  {
    id: 'ts_obs_tree_mid',
    label: 'Pohon Tumbang Lereng Bukit (Lompat [Space])',
    kind: 'jump',
    visualType: 'fallen_tree',
    x: getEvacRoadCenterX(82),
    z: 82,
    w: 4.6,
    d: 1.15,
    rotY: -0.12,
    minMagnitude: 8.2,
  },
  {
    id: 'ts_obs_mud_hill',
    label: 'Batu & Tanah Longsor Lereng',
    kind: 'danger',
    visualType: 'landslide',
    x: getEvacRoadCenterX(120) - 2.1,
    z: 120,
    w: 2.7,
    d: 2.2,
    minMagnitude: 8.2,
  },

  // --- Tier 3: M 9.1 (+4 -> 12 obstacles) ---
  {
    id: 'ts_obs_house_debris_3',
    label: 'Reruntuhan Rumah Parah di Tikungan',
    kind: 'danger',
    visualType: 'damaged_house_debris',
    x: getEvacRoadCenterX(74) - 2.3,
    z: 74,
    w: 2.6,
    d: 2.2,
    rotY: 0.3,
    minMagnitude: 9.1,
  },
  {
    id: 'ts_obs_car_overturned_2',
    label: 'Mobil Terguling di Tanjakan Bukit',
    kind: 'danger',
    visualType: 'overturned_car',
    x: getEvacRoadCenterX(103) + 2.2,
    z: 103,
    w: 2.5,
    d: 3.4,
    rotY: -0.32,
    minMagnitude: 9.1,
  },
  {
    id: 'ts_obs_wire_upper',
    label: 'Tiang Listrik Patah Atas & Kabel Aktif (Merunduk [C])',
    kind: 'crouch',
    visualType: 'snapped_pole_wire',
    x: getEvacRoadCenterX(113),
    z: 113,
    w: 5.2,
    d: 1.1,
    clearedByBreaker: true,
    minMagnitude: 9.1,
  },
  {
    id: 'ts_obs_tree_upper',
    label: 'Pohon Besar Tumbang Puncak (Lompat [Space])',
    kind: 'jump',
    visualType: 'fallen_tree',
    x: getEvacRoadCenterX(132),
    z: 132,
    w: 4.6,
    d: 1.15,
    rotY: 0.14,
    minMagnitude: 9.1,
  },
];

export function getActiveTsunamiObstacles(magnitude: number): TsunamiObstacleDef[] {
  return TSUNAMI_OBSTACLES.filter((o) => magnitude >= o.minMagnitude);
}

export function isTsunamiBreakerRequired(magnitude: number): boolean {
  return magnitude >= 7.4;
}

export function computeTsunamiHazardCounts(params: {
  magnitude: number;
  quizCorrect?: number;
  breakerCut?: boolean;
  protocolDone?: number;
  protocolTotal?: number;
  mitigationDone?: number;
  mitigationTotal?: number;
}): { hazardsCleared: number; hazardsTotal: number } {
  const breakerRequired = isTsunamiBreakerRequired(params.magnitude);
  const protocolTotal =
    params.protocolTotal ?? getActiveTsunamiProtocolStations(params.magnitude).length;
  const mitigationTotal =
    params.mitigationTotal ?? getActiveTsunamiMitigationTasks(params.magnitude).length;
  const hazardsCleared =
    Math.max(0, params.quizCorrect ?? 0) +
    (breakerRequired && params.breakerCut ? 1 : 0) +
    Math.max(0, params.protocolDone ?? 0) +
    Math.max(0, params.mitigationDone ?? 0);
  const hazardsTotal =
    TSUNAMI_QUIZ_BANK.length +
    (breakerRequired ? 1 : 0) +
    protocolTotal +
    mitigationTotal;
  return { hazardsCleared, hazardsTotal };
}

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

export type TsunamiProtocolId =
  | 'ts_proto_siren'
  | 'ts_proto_go_bag'
  | 'ts_proto_gas_valve'
  | 'ts_proto_evac_sign'
  | 'ts_proto_headcount';

export interface TsunamiProtocolStationDef {
  id: TsunamiProtocolId;
  visualType: 'siren' | 'go_bag' | 'gas_valve' | 'evac_sign' | 'headcount';
  label: string;
  shortLabel: string;
  zoneLabel: string;
  description: string;
  radioDoneMessage: string;
  x: number;
  z: number;
  focusBonus: number;
  healthBonus: number;
  minMagnitude: TsunamiMagnitude;
}

/**
 * 5 authentic BMKG/BPBD tsunami evacuation SOP stations placed cleanly along the
 * 5-minute (300s) coastal-to-hilltop route. Active at ALL tsunami magnitudes
 * (M 7.4, M 8.2, M 9.1) so players have realistic procedural tasks at every tier.
 */
export const TSUNAMI_PROTOCOL_STATIONS: readonly TsunamiProtocolStationDef[] = [
  {
    id: 'ts_proto_siren',
    visualType: 'siren',
    label: 'Bunyikan Sirine Peringatan Pantai',
    shortLabel: 'Sirine Pantai',
    zoneLabel: 'Pantai',
    description: 'Aktifkan sirine lokal agar pengunjung pantai segera mengungsi ke dataran tinggi.',
    radioDoneMessage: 'Sirine pantai aktif! Warga pesisir mulai siaga menuju bukit.',
    x: -5.6,
    z: 25.8,
    focusBonus: 10,
    healthBonus: 0,
    minMagnitude: 7.4,
  },
  {
    id: 'ts_proto_go_bag',
    visualType: 'go_bag',
    label: 'Ambil Tas Siaga Darurat',
    shortLabel: 'Tas Siaga',
    zoneLabel: 'Desa Awal',
    description: 'Bawa perlengkapan penting (air, senter, peluit, obat) tanpa masuk ke rumah rusak.',
    radioDoneMessage: 'Tas Siaga darurat diamankan (+10 HP, +12 Fokus).',
    x: -4.6,
    z: 39.2,
    focusBonus: 12,
    healthBonus: 10,
    minMagnitude: 7.4,
  },
  {
    id: 'ts_proto_gas_valve',
    visualType: 'gas_valve',
    label: 'Tutup Katup Gas LPG Kampung',
    shortLabel: 'Katup Gas',
    zoneLabel: 'Desa Tengah',
    description: 'Tutup aliran gas tepi jalan agar tidak memicu kebakaran saat gelombang menghantam.',
    radioDoneMessage: 'Katup gas LPG ditutup! Risiko kebakaran susulan ditekan.',
    x: getEvacRoadCenterX(50.8) + 4.8,
    z: 50.8,
    focusBonus: 8,
    healthBonus: 0,
    minMagnitude: 7.4,
  },
  {
    id: 'ts_proto_evac_sign',
    visualType: 'evac_sign',
    label: 'Tegakkan Rambu Jalur Bukit',
    shortLabel: 'Rambu Bukit',
    zoneLabel: 'Kaki Bukit',
    description: 'Tegakkan rambu hijau yang miring akibat gempa agar warga di belakang tidak salah arah.',
    radioDoneMessage: 'Rambu jalur evakuasi ditegakkan dan terlihat jelas menuju bukit.',
    x: getEvacRoadCenterX(78.5) + 4.8,
    z: 78.5,
    focusBonus: 8,
    healthBonus: 0,
    minMagnitude: 7.4,
  },
  {
    id: 'ts_proto_headcount',
    visualType: 'headcount',
    label: 'Lapor Posko Radio Bukit Aman',
    shortLabel: 'Posko Radio',
    zoneLabel: 'Puncak Bukit',
    description: 'Lapor kedatangan ke posko dan tunggu pengumuman resmi BMKG/BPBD sebelum turun.',
    radioDoneMessage: 'Terdata di Posko Radio Bukit Aman. Tunggu informasi aman resmi!',
    x: getEvacRoadCenterX(141.5) + 4.2,
    z: 141.5,
    focusBonus: 10,
    healthBonus: 0,
    minMagnitude: 7.4,
  },
];

export function getActiveTsunamiProtocolStations(magnitude: number): TsunamiProtocolStationDef[] {
  return TSUNAMI_PROTOCOL_STATIONS.filter((s) => magnitude >= s.minMagnitude);
}

// ---------------------------------------------------------------------------
// Vertical Evacuation Shelter (TES — Tempat Evakuasi Sementara)
// Authentic Indonesian elevated stilt building with 4-flight switchback ramp
// rising smoothly from ground (~2.95m) -> Floor 2 Transit (12.0m) -> Rooftop (21.0m).
// Usable as an alternate safe refuge across ALL tsunami magnitudes (7.4 / 8.2 / 9.1).
// ---------------------------------------------------------------------------

export const TSUNAMI_VERTICAL_SHELTER = {
  id: 'ts_tes_shelter',
  name: 'Gedung TES Pesisir',
  centerX: -24,
  centerZ: 29,
  minX: -32.0,
  maxX: -16.0,
  minZ: 24.4,
  maxZ: 33.6,
  apronEndX: -13.2,
  southLaneMaxZ: 27.2,
  northLaneMinZ: 30.8,
  westLandingMaxX: -29.2,
  eastLandingMinX: -18.8,
  groundDeckY: 2.95,
  midDeckY: 12.0,
  upperTurnY: 16.5,
  roofDeckY: 21.0,
  flight1TopY: 7.45,
  entryCenter: { x: -13.0, z: 25.8 },
  roofCenter: { x: -24.0, z: 27.6 },
} as const;

export function isInsideVerticalShelterFootprint(
  x: number,
  z: number,
  pad = 0,
): boolean {
  const s = TSUNAMI_VERTICAL_SHELTER;
  return (
    x >= s.minX - pad &&
    x <= s.maxX + pad &&
    z >= s.minZ - pad &&
    z <= s.maxZ + pad
  );
}

/**
 * Returns the highest walkable slab/ramp elevation of the TES vertical shelter
 * reachable from `currentY` (max step-up 1.45m to prevent snapping up through ceilings).
 * Returns null if (x, z) is outside the shelter structure or no surface is reachable.
 */
export function getTsunamiVerticalShelterHeight(
  x: number,
  z: number,
  currentY: number,
): number | null {
  const s = TSUNAMI_VERTICAL_SHELTER;
  if (z < s.minZ - 0.15 || z > s.maxZ + 0.15) return null;
  if (x < s.minX - 0.15 || x > s.apronEndX + 0.15) return null;

  const candidates: number[] = [];
  const inSouth = z >= s.minZ - 0.15 && z <= s.southLaneMaxZ + 0.12;
  const inNorth = z >= s.northLaneMinZ - 0.12 && z <= s.maxZ + 0.15;
  const inWest = x >= s.minX - 0.15 && x <= s.westLandingMaxX + 0.12;
  const inEast = x >= s.eastLandingMinX - 0.12 && x <= s.maxX + 0.15;
  const inMidCore =
    x >= -26.2 && x <= s.eastLandingMinX + 0.15 && z >= s.southLaneMaxZ - 0.1 && z <= s.northLaneMinZ + 0.1;

  // Ground entry apron sloping smoothly from coastal road into East Ground Landing
  if (x >= s.maxX - 0.12 && x <= s.apronEndX + 0.15 && inSouth) {
    const startH = getTsunamiTerrainHeight(s.apronEndX, Math.max(s.minZ, Math.min(s.southLaneMaxZ, z)));
    const t = Math.max(0, Math.min(1, (s.apronEndX - x) / (s.apronEndX - s.maxX)));
    candidates.push(startH + (s.groundDeckY - startH) * t);
  }

  // Ground East Landing (y = 2.95)
  if (inEast && inSouth) {
    candidates.push(s.groundDeckY);
  }

  // Flight 1 (South lane, heading West -X): 2.95 -> 7.45
  if (inSouth && x >= s.westLandingMaxX - 0.12 && x <= s.eastLandingMinX + 0.12) {
    const t = Math.max(0, Math.min(1, (s.eastLandingMinX - x) / (s.eastLandingMinX - s.westLandingMaxX)));
    candidates.push(s.groundDeckY + (s.flight1TopY - s.groundDeckY) * t);
  }

  // West Landing 1 (y = 7.45, full Z span)
  if (inWest) {
    candidates.push(s.flight1TopY);
  }

  // Flight 2 (North lane, heading East +X): 7.45 -> 12.0
  if (inNorth && x >= s.westLandingMaxX - 0.12 && x <= s.eastLandingMinX + 0.12) {
    const t = Math.max(0, Math.min(1, (x - s.westLandingMaxX) / (s.eastLandingMinX - s.westLandingMaxX)));
    candidates.push(s.flight1TopY + (s.midDeckY - s.flight1TopY) * t);
  }

  // Floor 2 Transit Deck (y = 12.0): East landing full Z span + central inspection balcony
  if (inEast || inMidCore) {
    candidates.push(s.midDeckY);
  }

  // Flight 3 (South lane, heading West -X): 12.0 -> 16.5
  if (inSouth && x >= s.westLandingMaxX - 0.12 && x <= s.eastLandingMinX + 0.12) {
    const t = Math.max(0, Math.min(1, (s.eastLandingMinX - x) / (s.eastLandingMinX - s.westLandingMaxX)));
    candidates.push(s.midDeckY + (s.upperTurnY - s.midDeckY) * t);
  }

  // West Landing 2 (y = 16.5, full Z span)
  if (inWest) {
    candidates.push(s.upperTurnY);
  }

  // Flight 4 (North lane, heading East +X): 16.5 -> 21.0
  if (inNorth && x >= s.westLandingMaxX - 0.12 && x <= s.eastLandingMinX + 0.12) {
    const t = Math.max(0, Math.min(1, (x - s.westLandingMaxX) / (s.eastLandingMinX - s.westLandingMaxX)));
    candidates.push(s.upperTurnY + (s.roofDeckY - s.upperTurnY) * t);
  }

  // Rooftop Safe Deck (y = 21.0): East terrace (full Z) + main South/Central deck (clear of Flight 4 opening)
  if (inEast || (x >= s.westLandingMaxX - 0.12 && x <= s.eastLandingMinX + 0.12 && z >= s.minZ - 0.15 && z <= s.northLaneMinZ + 0.12)) {
    candidates.push(s.roofDeckY);
  }

  if (candidates.length === 0) return null;
  const maxStepUp = 1.45;
  let best: number | null = null;
  for (const h of candidates) {
    if (h <= currentY + maxStepUp) {
      if (best === null || h > best) best = h;
    }
  }
  return best;
}

export function getTsunamiWalkableSurfaceY(
  x: number,
  z: number,
  currentY: number,
): number {
  const groundY = getTsunamiTerrainHeight(x, z);
  const shelterY = getTsunamiVerticalShelterHeight(x, z, currentY);
  if (shelterY === null) return groundY;
  return Math.max(groundY, shelterY);
}

export function isOnVerticalShelterRoof(x: number, z: number, y: number): boolean {
  const s = TSUNAMI_VERTICAL_SHELTER;
  if (y < s.roofDeckY - 0.7) return false;
  const inEast = x >= s.eastLandingMinX - 0.1 && x <= s.maxX && z >= s.minZ && z <= s.maxZ;
  const inMain = x >= s.westLandingMaxX && x <= s.eastLandingMinX && z >= s.minZ && z <= s.northLaneMinZ;
  return inEast || inMain;
}

/**
 * Guardrail colliders keeping players safely on elevated TES ramps and decks
 * while leaving the ground floor open pilotis columns for free approach.
 */
export function getTsunamiVerticalShelterColliders(currentY: number): TsunamiColliderRect[] {
  const s = TSUNAMI_VERTICAL_SHELTER;
  if (currentY < s.groundDeckY - 0.35) return [];
  const t = 0.22;
  const out: TsunamiColliderRect[] = [];

  // Ground East Landing north rail (prevents slipping past the north columns right on entry)
  if (currentY >= s.groundDeckY - 0.05 && currentY < s.groundDeckY + 0.25) {
    out.push({
      minX: s.eastLandingMinX,
      maxX: s.maxX,
      minZ: s.southLaneMaxZ - t * 0.5,
      maxZ: s.southLaneMaxZ + t * 0.5,
    });
  }

  // Only enforce perimeter guardrails once player is actually inside/on the elevated shelter zone
  const onElevated = currentY >= s.groundDeckY + 0.25;
  if (onElevated) {
    // North, South, West outer walls
    out.push({ minX: s.minX - t, maxX: s.maxX + t, minZ: s.minZ - t, maxZ: s.minZ });
    out.push({ minX: s.minX - t, maxX: s.maxX + t, minZ: s.maxZ, maxZ: s.maxZ + t });
    out.push({ minX: s.minX - t, maxX: s.minX, minZ: s.minZ - t, maxZ: s.maxZ + t });
    // East outer wall (leaves South entry lane open only on ground deck)
    if (currentY >= 4.2) {
      out.push({ minX: s.maxX, maxX: s.maxX + t, minZ: s.minZ - t, maxZ: s.maxZ + t });
    } else {
      out.push({ minX: s.maxX, maxX: s.maxX + t, minZ: s.southLaneMaxZ, maxZ: s.maxZ + t });
    }
  }

  const onMidDeckBand = currentY >= s.midDeckY - 0.9 && currentY <= s.midDeckY + 0.85;

  // Interior lane handrails on ramps (keep turning landings and Rooftop main deck open!)
  if (currentY >= s.groundDeckY + 0.15 && currentY < s.roofDeckY - 0.85) {
    // Guardrail separating South ramp / Floor 2 balcony from the atrium / lower Flight 1
    out.push({
      minX: s.westLandingMaxX + 0.05,
      maxX: s.eastLandingMinX - 0.05,
      minZ: s.southLaneMaxZ - t * 0.5,
      maxZ: s.southLaneMaxZ + t * 0.5,
    });
    // Guardrail separating Floor 2 inspection balcony west edge from the central void
    if (onMidDeckBand) {
      out.push({
        minX: -26.2 - t * 0.5,
        maxX: -26.2 + t * 0.5,
        minZ: s.southLaneMaxZ - t * 0.5,
        maxZ: s.northLaneMinZ + t * 0.5,
      });
    }
    // Guardrail separating North ramp from central atrium (except Floor 2 transit bridge x > -26.2)
    const northBlockMaxX = onMidDeckBand ? -26.3 : s.eastLandingMinX - 0.05;
    if (northBlockMaxX > s.westLandingMaxX + 0.2) {
      out.push({
        minX: s.westLandingMaxX + 0.05,
        maxX: northBlockMaxX,
        minZ: s.northLaneMinZ - t * 0.5,
        maxZ: s.northLaneMinZ + t * 0.5,
      });
    }
  } else if (currentY >= s.roofDeckY - 0.85) {
    // Rooftop parapet along the Flight 4 stairwell opening so players don't drop backwards into the shaft
    out.push({
      minX: s.westLandingMaxX + 0.05,
      maxX: s.eastLandingMinX - 0.05,
      minZ: s.northLaneMinZ - t * 0.5,
      maxZ: s.northLaneMinZ + t * 0.5,
    });
    // Rooftop west parapet matching the rendered 3D safety rail (prevents dropping to West Landing 2)
    out.push({
      minX: s.westLandingMaxX - t * 0.5,
      maxX: s.westLandingMaxX + t * 0.5,
      minZ: s.minZ - t * 0.5,
      maxZ: s.northLaneMinZ + t * 0.5,
    });
  }

  return out;
}

// ---------------------------------------------------------------------------
// Varied Independent Self-Mitigation Challenges (all 3 tsunami magnitudes)
// ---------------------------------------------------------------------------

export type TsunamiMitigationId =
  | 'ts_mit_radio_check'
  | 'ts_mit_life_jacket'
  | 'ts_mit_neighbor_door'
  | 'ts_mit_sewer_drain'
  | 'ts_mit_tes_checklist';

export interface TsunamiMitigationTaskDef {
  id: TsunamiMitigationId;
  visualType: 'radio_check' | 'life_jacket' | 'neighbor_door' | 'sewer_drain' | 'tes_checklist';
  label: string;
  shortLabel: string;
  zoneLabel: string;
  description: string;
  radioDoneMessage: string;
  x: number;
  z: number;
  /** Optional elevated floor height (e.g., TES Floor 2 = 12.0m). Undefined = ground terrain. */
  elevationY?: number;
  focusBonus: number;
  healthBonus: number;
  minMagnitude: TsunamiMagnitude;
}

export const TSUNAMI_MITIGATION_TASKS: readonly TsunamiMitigationTaskDef[] = [
  {
    id: 'ts_mit_radio_check',
    visualType: 'radio_check',
    label: 'Verifikasi Radio Resmi BMKG',
    shortLabel: 'Radio BMKG',
    zoneLabel: 'Akses TES',
    description: 'Cek peringatan resmi BMKG/BPBD agar tidak termakan hoaks sebelum memilih rute.',
    radioDoneMessage: 'Info resmi BMKG terverifikasi! Pilih jalur Bukit Aman atau Gedung TES.',
    x: -11.4,
    z: 24.2,
    focusBonus: 10,
    healthBonus: 0,
    minMagnitude: 7.4,
  },
  {
    id: 'ts_mit_life_jacket',
    visualType: 'life_jacket',
    label: 'Siapkan Pelampung & Peluit',
    shortLabel: 'Pelampung',
    zoneLabel: 'Pantai Timur',
    description: 'Ambil pelampung & peluit darurat mandiri sebagai antisipasi arus banjir mendadak.',
    radioDoneMessage: 'Pelampung & peluit darurat siap! Keselamatan mandiri meningkat.',
    x: 11.8,
    z: 26.2,
    focusBonus: 8,
    healthBonus: 5,
    minMagnitude: 7.4,
  },
  {
    id: 'ts_mit_neighbor_door',
    visualType: 'neighbor_door',
    label: 'Tandai Rumah Kosong (Pita SAR)',
    shortLabel: 'Tanda SAR',
    zoneLabel: 'Desa Barat',
    description: 'Pasang pita hijau di depan rumah yang sudah kosong agar tim SAR fokus ke rumah lain.',
    radioDoneMessage: 'Rumah ditandai pita hijau SAR — proses penyisiran tim penyelamat makin cepat!',
    x: -11.8,
    z: 42.0,
    focusBonus: 8,
    healthBonus: 0,
    minMagnitude: 7.4,
  },
  {
    id: 'ts_mit_sewer_drain',
    visualType: 'sewer_drain',
    label: 'Buka Sumbatan Drainase Desa',
    shortLabel: 'Drainase',
    zoneLabel: 'Desa Tengah',
    description: 'Singkirkan puing dari selokan agar genangan cepat surut dan tidak menjebak warga.',
    radioDoneMessage: 'Saluran air bersih dari puing! Risiko genangan di jalur desa berkurang.',
    x: getEvacRoadCenterX(64.0) - 4.8,
    z: 64.0,
    focusBonus: 8,
    healthBonus: 5,
    minMagnitude: 7.4,
  },
  {
    id: 'ts_mit_tes_checklist',
    visualType: 'tes_checklist',
    label: 'Cek Jalur Vertikal Lt.2 TES',
    shortLabel: 'Cek TES Lt.2',
    zoneLabel: 'Gedung TES',
    description: 'Periksa penunjuk kapasitas & rute naik dek atap gedung TES saat simulasi vertikal.',
    radioDoneMessage: 'Inspeksi Lantai 2 TES selesai! Lanjutkan naik ke Dek Atap Aman (≥ 21 m).',
    x: -21.2,
    z: 29.0,
    elevationY: TSUNAMI_VERTICAL_SHELTER.midDeckY,
    focusBonus: 14,
    healthBonus: 10,
    minMagnitude: 7.4,
  },
];

export function getActiveTsunamiMitigationTasks(magnitude: number): TsunamiMitigationTaskDef[] {
  return TSUNAMI_MITIGATION_TASKS.filter((t) => magnitude >= t.minMagnitude);
}

export interface TsunamiMitigationProfile {
  magnitude: TsunamiMagnitude;
  title: string;
  targetMitigations: number;
  evacuationHint: string;
  tesSafeFloorLabel: string;
}

export const TSUNAMI_MITIGATION_PROFILES: Record<TsunamiMagnitude, TsunamiMitigationProfile> = {
  7.4: {
    magnitude: 7.4,
    title: 'Mitigasi Mandiri · Bukit / TES',
    targetMitigations: 3,
    evacuationHint: 'Gelombang maks 7.2 m — Bukit Aman atau Dek Atap TES (21 m) siap digunakan.',
    tesSafeFloorLabel: 'Dek Atap TES (21 m) atau Bukit Aman (≥ 12 m)',
  },
  8.2: {
    magnitude: 8.2,
    title: 'Megathrust · Mitigasi & Vertikal',
    targetMitigations: 4,
    evacuationHint: 'Gelombang maks 11.0 m — Wajib naik ke Bukit Aman atau Dek Atap TES (21 m).',
    tesSafeFloorLabel: 'Dek Atap TES (21 m) atau Bukit Aman (≥ 16 m)',
  },
  9.1: {
    magnitude: 9.1,
    title: 'Ekstrem · Mitigasi Penuh 5 Menit',
    targetMitigations: 5,
    evacuationHint: 'Gelombang maks 15.6 m — Jangan berhenti di lantai bawah; ke Dek Atap TES / Bukit!',
    tesSafeFloorLabel: 'Dek Atap TES (21 m) atau Bukit Aman (≥ 20 m)',
  },
};

export function getTsunamiMitigationProfile(magnitude: number): TsunamiMitigationProfile {
  const preset = getTsunamiPreset(magnitude);
  return TSUNAMI_MITIGATION_PROFILES[preset.magnitude];
}

export function getTsunamiSolidObstacleColliders(
  magnitude: number,
  allowJumpOver = false,
  dynamicBoxes: readonly { minX: number; maxX: number; minZ: number; maxZ: number }[] = [],
): TsunamiColliderRect[] {
  const out: TsunamiColliderRect[] = [];
  for (const obs of getActiveTsunamiObstacles(magnitude)) {
    const isSolidTall =
      obs.visualType === 'overturned_car' ||
      obs.visualType === 'damaged_house_debris' ||
      obs.visualType === 'landslide';
    const isSolidLow = obs.kind === 'jump' && !allowJumpOver;
    if (isSolidTall || isSolidLow) {
      // Account for slight yaw rotation by using a tight 0.44 half-extent footprint
      out.push({
        minX: obs.x - obs.w * 0.44,
        maxX: obs.x + obs.w * 0.44,
        minZ: obs.z - obs.d * 0.44,
        maxZ: obs.z + obs.d * 0.44,
      });
    }
  }
  for (const box of dynamicBoxes) {
    out.push({
      minX: box.minX,
      maxX: box.maxX,
      minZ: box.minZ,
      maxZ: box.maxZ,
    });
  }
  return out;
}

export function resolveTsunamiCollision(
  x: number,
  z: number,
  radius = 0.6,
  colliders: readonly TsunamiColliderRect[] = getTsunamiHouseColliders(),
): { x: number; z: number } {
  const minBX = TSUNAMI_WORLD.minX + radius;
  const maxBX = TSUNAMI_WORLD.maxX - radius;
  let nx = Math.max(minBX, Math.min(maxBX, x));
  let nz = Math.max(4, Math.min(TSUNAMI_WORLD.maxZ - 4, z));

  const overlapsAnyCollider = (cx: number, cz: number): boolean => {
    const rSq = radius * radius - 1e-6;
    for (const b of colliders) {
      const bx = Math.max(b.minX, Math.min(b.maxX, cx));
      const bz = Math.max(b.minZ, Math.min(b.maxZ, cz));
      const dxB = cx - bx;
      const dzB = cz - bz;
      if (dxB * dxB + dzB * dzB < rSq) return true;
    }
    return false;
  };

  for (let pass = 0; pass < 6; pass++) {
    let anyHit = false;
    for (const r of colliders) {
      const cx = Math.max(r.minX, Math.min(r.maxX, nx));
      const cz = Math.max(r.minZ, Math.min(r.maxZ, nz));
      const dx = nx - cx;
      const dz = nz - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 < radius * radius) {
        anyHit = true;
        if (d2 > 1e-6) {
          const d = Math.sqrt(d2);
          const push = radius - d + 0.002;
          nx += (dx / d) * push;
          nz += (dz / d) * push;
        } else {
          // Inside box: try 4 faces + 4 corners and prefer one clear of adjacent colliders
          const cands: Array<{ x: number; z: number; dist: number }> = [
            { x: r.minX - radius - 0.002, z: nz, dist: Math.abs(nx - (r.minX - radius)) },
            { x: r.maxX + radius + 0.002, z: nz, dist: Math.abs((r.maxX + radius) - nx) },
            { x: nx, z: r.minZ - radius - 0.002, dist: Math.abs(nz - (r.minZ - radius)) },
            { x: nx, z: r.maxZ + radius + 0.002, dist: Math.abs((r.maxZ + radius) - nz) },
            { x: r.minX - radius - 0.002, z: r.maxZ + radius + 0.002, dist: Math.hypot(nx - (r.minX - radius), nz - (r.maxZ + radius)) },
            { x: r.minX - radius - 0.002, z: r.minZ - radius - 0.002, dist: Math.hypot(nx - (r.minX - radius), nz - (r.minZ - radius)) },
            { x: r.maxX + radius + 0.002, z: r.maxZ + radius + 0.002, dist: Math.hypot(nx - (r.maxX + radius), nz - (r.maxZ + radius)) },
            { x: r.maxX + radius + 0.002, z: r.minZ - radius - 0.002, dist: Math.hypot(nx - (r.maxX + radius), nz - (r.minZ - radius)) },
          ].sort((a, b) => a.dist - b.dist);
          let picked = cands[0];
          for (const cand of cands) {
            const clampedX = Math.max(minBX, Math.min(maxBX, cand.x));
            const clampedZ = Math.max(4, Math.min(TSUNAMI_WORLD.maxZ - 4, cand.z));
            if (!overlapsAnyCollider(clampedX, clampedZ)) {
              picked = { x: clampedX, z: clampedZ, dist: cand.dist };
              break;
            }
          }
          nx = picked.x;
          nz = picked.z;
        }
      }
    }
    nx = Math.max(minBX, Math.min(maxBX, nx));
    nz = Math.max(4, Math.min(TSUNAMI_WORLD.maxZ - 4, nz));
    if (!anyHit) break;
  }
  return { x: nx, z: nz };
}

/**
 * Swept movement helper for Tsunami mode so high sprint speeds / lag frames cannot tunnel
 * through thin fallen trees, concrete barriers, or coastal village walls.
 */
export function stepTsunamiPosition(
  prevX: number,
  prevZ: number,
  nextX: number,
  nextZ: number,
  radius = 0.58,
  colliders: readonly TsunamiColliderRect[] = getTsunamiHouseColliders(),
): { x: number; z: number } {
  const totalDist = Math.hypot(nextX - prevX, nextZ - prevZ);
  const maxSub = Math.max(0.14, radius * 0.45);
  if (totalDist <= maxSub || totalDist <= 1e-6) {
    return resolveTsunamiCollision(nextX, nextZ, radius, colliders);
  }
  const steps = Math.min(24, Math.ceil(totalDist / maxSub));
  const stepX = (nextX - prevX) / steps;
  const stepZ = (nextZ - prevZ) / steps;
  let cx = prevX;
  let cz = prevZ;
  for (let i = 0; i < steps; i++) {
    const r = resolveTsunamiCollision(cx + stepX, cz + stepZ, radius, colliders);
    const moved = Math.hypot(r.x - cx, r.z - cz);
    cx = r.x;
    cz = r.z;
    if (moved < 1e-4) break;
  }
  return { x: cx, z: cz };
}

/**
 * Tangent wall-sliding steering step for Tsunami Task & Crowd NPCs around overturned cars,
 * house debris, fallen trees, landslides, and village houses.
 */
export function steerTsunamiNpcStep(
  x: number,
  z: number,
  velX: number,
  velZ: number,
  dt: number,
  radius = 0.52,
  colliders: readonly TsunamiColliderRect[] = getTsunamiHouseColliders(),
  steerBias: 1 | -1 = 1,
): { x: number; z: number; movedDist: number; steerX: number; steerZ: number; steerBias: 1 | -1 } {
  const speed = Math.hypot(velX, velZ);
  if (speed <= 0.05 || dt <= 0) {
    return { x, z, movedDist: 0, steerX: 0, steerZ: 0, steerBias };
  }
  const dirX = velX / speed;
  const dirZ = velZ / speed;
  const step = speed * dt;

  let best = stepTsunamiPosition(x, z, x + dirX * step, z + dirZ * step, radius, colliders);
  let bestMoved = Math.hypot(best.x - x, best.z - z);
  let bestSteerX = dirX;
  let bestSteerZ = dirZ;
  let bestBias: 1 | -1 = steerBias;

  if (bestMoved < step * 0.42) {
    const magAngles = [0.52, 1.05, 1.57, 2.09, 2.62]; // 30°, 60°, 90°, 120°, 150° (U-pocket back-out)
    let bestScore = bestMoved;
    for (const mag of magAngles) {
      const obtusePenalty = mag > 1.7 ? -0.15 * step : 0;
      for (const side of [steerBias, -steerBias] as Array<1 | -1>) {
        const ang = mag * side;
        const ca = Math.cos(ang);
        const sa = Math.sin(ang);
        const tx = dirX * ca - dirZ * sa;
        const tz = dirX * sa + dirZ * ca;
        const cand = stepTsunamiPosition(x, z, x + tx * step, z + tz * step, radius, colliders);
        const cd = Math.hypot(cand.x - x, cand.z - z);
        const gain = (cand.x - x) * dirX + (cand.z - z) * dirZ;
        const score = cd + Math.max(0, gain) * 0.6 + (side === steerBias ? 0.03 * step : 0) + obtusePenalty;
        if (cd > step * 0.18 && score > bestScore) {
          bestScore = score;
          best = cand;
          bestMoved = cd;
          bestSteerX = tx;
          bestSteerZ = tz;
          bestBias = side;
        }
      }
    }
    if (bestMoved < step * 0.12) {
      bestBias = steerBias === 1 ? -1 : 1;
    }
  }

  return {
    x: best.x,
    z: best.z,
    movedDist: bestMoved,
    steerX: bestSteerX,
    steerZ: bestSteerZ,
    steerBias: bestBias,
  };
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
    title: 'Pos Kuis 1 · Tanda Tsunami',
    question: 'Gempa kuat selesai dan air laut tiba-tiba surut jauh. Tindakan tepat?',
    options: [
      'Menunggu di bibir pantai untuk memotret',
      'Segera lari ke tempat tinggi/bukit tanpa menunggu sirine',
      'Mengendarai mobil menyusuri garis pantai',
    ],
    correctIndex: 1,
    explanation: 'Air laut surut cepat adalah tanda tsunami; segera lari ke tempat tinggi.',
  },
  {
    id: 'ts_quiz_village',
    triggerZ: 68,
    title: 'Pos Kuis 2 · Zona Aman',
    question: 'Berapa ketinggian aman minimum di bukit saat evakuasi tsunami?',
    options: [
      'Minimal 20 meter di atas permukaan laut',
      'Cukup 2 meter di atas jalan pantai',
      'Bertahan di lantai 1 dekat pantai',
    ],
    correctIndex: 0,
    explanation: 'Menjauh dari pantai dan naik ke ketinggian minimal 20 meter.',
  },
  {
    id: 'ts_quiz_hill',
    triggerZ: 146,
    title: 'Pos Kuis 3 · Gelombang Susulan',
    question: 'Setelah gelombang pertama mereda, bolehkah langsung turun ke pantai?',
    options: [
      'Boleh jika cuaca sudah cerah',
      'Boleh untuk mengecek kendaraan',
      'Tidak boleh — tunggu pernyataan aman resmi',
    ],
    correctIndex: 2,
    explanation: 'Tsunami datang bergelombang; gelombang susulan bisa lebih besar.',
  },
];

export const TSUNAMI_QUIZ_VARIANTS: Readonly<Record<string, readonly TsunamiQuizQuestion[]>> = {
  ts_quiz_beach: [
    TSUNAMI_QUIZ_BANK[0],
    {
      id: 'ts_quiz_beach',
      triggerZ: 28,
      title: 'Pos Kuis 1 · Evakuasi Mandiri',
      question: 'Mengapa evakuasi tsunami dianjurkan berjalan kaki daripada membawa mobil pribadi?',
      options: [
        'Kendaraan mudah terjebak macet, puing jalan, dan memperlambat warga lain',
        'Karena jalan menuju bukit tidak boleh dilalui roda',
        'Supaya bahan bakar mobil tetap penuh untuk besok',
      ],
      correctIndex: 0,
      explanation: 'Evakuasi berjalan kaki lebih gesit melewati jalan sempit dan tidak memicu kemacetan.',
    },
  ],
  ts_quiz_village: [
    TSUNAMI_QUIZ_BANK[1],
    {
      id: 'ts_quiz_village',
      triggerZ: 68,
      title: 'Pos Kuis 2 · Bahaya Jalur Desa',
      question: 'Saat melewati jalan desa yang ada tiang listrik miring dan genangan air, langkah amannya?',
      options: [
        'Matikan/jauhi sumber kabel beraliran listrik dan ambil sisi jalan yang kering',
        'Pegang kabel agar tidak menghalangi warga yang lewat',
        'Berhenti berteduh tepat di bawah tiang listrik yang miring',
      ],
      correctIndex: 0,
      explanation: 'Air menghantarkan listrik; hindari tiang/kabel jatuh atau putus daya bila aman.',
    },
  ],
  ts_quiz_hill: [
    TSUNAMI_QUIZ_BANK[2],
    {
      id: 'ts_quiz_hill',
      triggerZ: 146,
      title: 'Pos Kuis 3 · Ketahanan di Bukit',
      question: 'Setibanya di Bukit Aman, informasi resmi mana yang menjadi acuan untuk kembali turun?',
      options: [
        'Peringatan resmi BMKG/BPBD setempat bahwa ancaman tsunami telah berakhir',
        'Kabar berantai dari media sosial tanpa sumber resmi',
        'Perkiraan pribadi saat air terlihat mulai tenang 5 menit',
      ],
      correctIndex: 0,
      explanation: 'Selalu tunggu pencabutan peringatan tsunami resmi dari BMKG atau BPBD.',
    },
  ],
};

export function pickTsunamiQuiz(
  quizId: string,
  rng: () => number = Math.random,
): TsunamiQuizQuestion | null {
  const pool = TSUNAMI_QUIZ_VARIANTS[quizId];
  if (pool && pool.length > 0) {
    return pool[Math.floor(rng() * pool.length) % pool.length];
  }
  return TSUNAMI_QUIZ_BANK.find((q) => q.id === quizId) ?? null;
}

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
  protocolDone?: number;
  protocolTotal?: number;
  completedProtocolIds?: string[];
  mitigationDone?: number;
  mitigationTotal?: number;
  completedMitigationIds?: string[];
  evacuationRoute?: 'hilltop' | 'vertical_shelter';
  protectedDuringQuake?: boolean;
  distanceTraveled?: number;
  splitTimes?: Array<{ distanceM: number; elapsedSec: number }>;
  routeReplay?: import('./routeReplay').RouteReplayData;
}

export function computeTsunamiScore(params: {
  completed: boolean;
  magnitude: TsunamiMagnitude;
  healthLeft: number;
  taskNpcsSaved: number;
  quizCorrect: number;
  quizTotal: number;
  elapsedSimSec: number;
  protocolDone?: number;
  protocolTotal?: number;
  mitigationDone?: number;
  mitigationTotal?: number;
  evacuationRoute?: 'hilltop' | 'vertical_shelter';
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
  if (params.protocolTotal && params.protocolTotal > 0) {
    const pRatio = Math.max(0, Math.min(1, (params.protocolDone ?? 0) / params.protocolTotal));
    score += Math.round(pRatio * 8);
  }
  if (params.mitigationTotal && params.mitigationTotal > 0) {
    const mRatio = Math.max(0, Math.min(1, (params.mitigationDone ?? 0) / params.mitigationTotal));
    score += Math.round(mRatio * 8);
  }
  if (params.completed && params.evacuationRoute === 'vertical_shelter') {
    score += 4;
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
  protocolDone?: number;
  protocolTotal?: number;
  mitigationDone?: number;
  mitigationTotal?: number;
  onVerticalRoof?: boolean;
}): ObjectiveStep[] {
  const quakeDone = params.phase !== 'normal_waves';
  const npcsDone = params.taskSaved >= params.taskTotal;
  const hillDone =
    (params.distToHillM <= 8 && params.elevationM >= params.safeElevationM) ||
    Boolean(params.onVerticalRoof);

  const list: ObjectiveStep[] = [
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
  ];
  if (params.protocolTotal && params.protocolTotal > 0) {
    const pDone = Math.max(0, Math.min(params.protocolTotal, params.protocolDone ?? 0));
    list.push({
      id: 'ts_obj_protocol',
      label: `Prosedur darurat tsunami (${pDone}/${params.protocolTotal})`,
      status: pDone >= params.protocolTotal ? 'done' : quakeDone ? 'active' : 'pending',
    });
  }
  if (params.mitigationTotal && params.mitigationTotal > 0) {
    const mDone = Math.max(0, Math.min(params.mitigationTotal, params.mitigationDone ?? 0));
    list.push({
      id: 'ts_obj_mitigation',
      label: `Mitigasi mandiri & cek TES (${mDone}/${params.mitigationTotal})`,
      status: mDone >= params.mitigationTotal ? 'done' : quakeDone ? 'active' : 'pending',
    });
  }
  list.push({
    id: 'ts_obj_hill',
    label: `Bukit Aman atau Dek Atap TES (≥ ${params.safeElevationM} m)`,
    status: hillDone ? 'done' : quakeDone ? 'active' : 'pending',
  });
  return list;
}

export function buildTsunamiCompassMarkers(params: {
  playerX: number;
  playerZ: number;
  camYaw: number;
  pendingTaskNpcs: ReadonlyArray<{ id: string; name: string; x: number; z: number }>;
  pendingProtocolStations?: ReadonlyArray<{ id: string; shortLabel: string; x: number; z: number }>;
  pendingMitigationTasks?: ReadonlyArray<{ id: string; shortLabel: string; x: number; z: number }>;
  includeVerticalShelter?: boolean;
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

  const tesMarkers: CompassMarker[] = params.includeVerticalShelter
    ? [
        computeCompassMarker(
          TSUNAMI_VERTICAL_SHELTER.id,
          'Gedung TES',
          'exit',
          false,
          params.playerX,
          params.playerZ,
          viewYaw,
          TSUNAMI_VERTICAL_SHELTER.entryCenter.x,
          TSUNAMI_VERTICAL_SHELTER.entryCenter.z,
        ),
      ]
    : [];

  const protocolMarkers = (params.pendingProtocolStations ?? [])
    .map((st) =>
      computeCompassMarker(
        st.id,
        st.shortLabel,
        'task',
        false,
        params.playerX,
        params.playerZ,
        viewYaw,
        st.x,
        st.z,
      ),
    )
    .sort((a, b) => a.distanceM - b.distanceM)
    .slice(0, 1);

  const mitigationMarkers = (params.pendingMitigationTasks ?? [])
    .map((mt) =>
      computeCompassMarker(
        mt.id,
        mt.shortLabel,
        'task',
        false,
        params.playerX,
        params.playerZ,
        viewYaw,
        mt.x,
        mt.z,
      ),
    )
    .sort((a, b) => a.distanceM - b.distanceM)
    .slice(0, 1);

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
    markers: [hillMarker, ...protocolMarkers, ...mitigationMarkers, ...tesMarkers, ...npcMarkers],
  };
}

export type TsunamiZoneLessonKey =
  | 'pantai_rawan'
  | 'jalan_evakuasi'
  | 'lereng_menanjak'
  | 'bukit_aman'
  | 'evakuasi_vertikal';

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
        body: 'Ikuti rambu hijau menuju Bukit Aman atau Gedung TES (evakuasi vertikal) di sisi barat jalan pantai.',
        tone: 'info',
      };
    case 'lereng_menanjak':
      return {
        title: 'Lereng Menuju Zona Aman',
        body: `Terus mendaki hingga melampaui ketinggian aman sekitar ${safeElevationM} meter dan waspadai kabel listrik atau puing.`,
        tone: 'info',
      };
    case 'evakuasi_vertikal':
      return {
        title: 'Simulasi Evakuasi Vertikal (TES)',
        body: 'Gedung TES didesain berpilar terbuka agar air lewat di bawah; terus naik hingga Dek Atap Aman (21 m) melewati gelombang.',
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

