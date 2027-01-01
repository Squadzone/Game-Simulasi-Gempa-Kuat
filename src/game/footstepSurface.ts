import type { FloorId, WalkableZone3D } from './earthquakeEngine';

export type FootstepSurface = 'ceramic' | 'carpet' | 'stairs';

export type FootstepSampleKey =
  | 'stepCeramic1'
  | 'stepCeramic2'
  | 'stepCeramic3'
  | 'stepCarpet1'
  | 'stepCarpet2'
  | 'stepCarpet3'
  | 'stepStairs1'
  | 'stepStairs2'
  | 'stepStairs3';

export interface CarpetZone2D {
  id: string;
  floor: FloorId | 'house';
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface FootstepAudioProfile {
  surface: FootstepSurface;
  sampleKeys: readonly [FootstepSampleKey, FootstepSampleKey, FootstepSampleKey];
  gain: number;
  reverbSend: number;
  minRate: number;
  maxRate: number;
  fallbackLowpassHz: number;
  lowpassHz: number;
  eqType: 'highshelf' | 'peaking';
  eqFreqHz: number;
  eqGainDb: number;
  attackFadeSec: number;
  wetPreDelaySec: number;
  thumpFreqHz: number;
  thumpGain: number;
  stereoSpread: number;
}

export const FOOTSTEP_SAMPLE_PATHS: Record<FootstepSampleKey, string> = {
  stepCeramic1: '/audio/stepCeramic1.mp3',
  stepCeramic2: '/audio/stepCeramic2.mp3',
  stepCeramic3: '/audio/stepCeramic3.mp3',
  stepCarpet1: '/audio/stepCarpet1.mp3',
  stepCarpet2: '/audio/stepCarpet2.mp3',
  stepCarpet3: '/audio/stepCarpet3.mp3',
  stepStairs1: '/audio/stepStairs1.mp3',
  stepStairs2: '/audio/stepStairs2.mp3',
  stepStairs3: '/audio/stepStairs3.mp3',
};

/**
 * Exact 2D bounds of woven area rugs & carpeted alcoves placed in the 5-story building
 * (mirrors sceneBuilders.ts & officeFurniture.ts).
 */
export const BUILDING_CARPET_ZONES: readonly CarpetZone2D[] = [
  // Floor 5 center-west office woven area rug: center (-1.35, 0.75), size 4.4 x 4.6
  { id: 'f5-office-rug', floor: 'floor5', minX: -3.55, maxX: 0.85, minZ: -1.55, maxZ: 3.05 },
  // Floor 5 east co-working rug: center (2.05, -1.42), size 2.45 x 2.35
  { id: 'f5-east-rug', floor: 'floor5', minX: 0.825, maxX: 3.275, minZ: -2.595, maxZ: -0.245 },
  // Floor 5 south meeting alcove carpeted floor: center (3.35, 9.05), size 3.1 x 2.9
  { id: 'f5-meeting-carpet', floor: 'floor5', minX: 1.8, maxX: 4.9, minZ: 7.6, maxZ: 10.5 },
  // Floor 1 north lobby waiting lounge rug: center (-1.85, -3.7), size 3.6 x 2.5
  { id: 'f1-north-lobby-rug', floor: 'floor1', minX: -3.65, maxX: -0.05, minZ: -4.95, maxZ: -2.45 },
  // Floor 1 south lobby waiting lounge rug: center (-2.1, 6.85), size 3.4 x 2.3
  { id: 'f1-south-lobby-rug', floor: 'floor1', minX: -3.8, maxX: -0.4, minZ: 5.7, maxZ: 8.0 },
];

/**
 * Exact 2D bounds of rugs and welcome mat placed in Mode Rumah
 * (mirrors houseWorldBuilder.ts).
 */
export const HOUSE_CARPET_ZONES: readonly CarpetZone2D[] = [
  // Kamar utama rug: center (-4.35, -5.2), size 1.6 x 1.5
  { id: 'house-master-rug', floor: 'house', minX: -5.15, maxX: -3.55, minZ: -5.95, maxZ: -4.45 },
  // Kamar anak 1 rug: center (-4.35, -0.8), size 1.5 x 1.4
  { id: 'house-kids1-rug', floor: 'house', minX: -5.1, maxX: -3.6, minZ: -1.5, maxZ: -0.1 },
  // Kamar anak 2 rug: center (-4.55, 2.75), size 1.5 x 1.4
  { id: 'house-kids2-rug', floor: 'house', minX: -5.3, maxX: -3.8, minZ: 2.05, maxZ: 3.45 },
  // Ruang keluarga large rug: center (-0.35, -0.75), size 3.2 x 3.6
  { id: 'house-family-rug', floor: 'house', minX: -1.95, maxX: 1.25, minZ: -2.55, maxZ: 1.05 },
  // Ruang tamu rug: center (4.55, 3.45), size 2.6 x 3.1
  { id: 'house-guest-rug', floor: 'house', minX: 3.25, maxX: 5.85, minZ: 1.9, maxZ: 5.0 },
  // Entryway welcome mat: center (0.5, 4.92), size 1.6 x 0.82
  { id: 'house-entry-mat', floor: 'house', minX: -0.3, maxX: 1.3, minZ: 4.51, maxZ: 5.33 },
];

function zoneElevationAt(z: WalkableZone3D, x: number, posZ: number): number {
  if (z.rampAxis === 'x' && z.yStart !== undefined && z.yEnd !== undefined) {
    const t = Math.max(0, Math.min(1, (x - z.minX) / Math.max(0.001, z.maxX - z.minX)));
    return z.yStart + (z.yEnd - z.yStart) * t;
  }
  if (z.rampAxis === 'z' && z.yStart !== undefined && z.yEnd !== undefined) {
    const t = Math.max(0, Math.min(1, (posZ - z.minZ) / Math.max(0.001, z.maxZ - z.minZ)));
    return z.yStart + (z.yEnd - z.yStart) * t;
  }
  return z.y;
}

/**
 * Determines whether player coordinates fall on an emergency stairwell flight or landing
 * inside the shaft (without misclassifying adjacent corridor doorways or annex rooms).
 */
export function isOnEmergencyStairs(
  x: number,
  y: number,
  z: number,
  walkableZones: readonly WalkableZone3D[],
): boolean {
  for (let i = 0; i < walkableZones.length; i++) {
    const zone = walkableZones[i];
    const isStairZone = Boolean(zone.rampAxis) || zone.id.includes('stair');
    if (!isStairZone) continue;

    if (x < zone.minX - 0.05 || x > zone.maxX + 0.05 || z < zone.minZ - 0.05 || z > zone.maxZ + 0.05) {
      continue;
    }

    // For top/bottom doorway threshold pads, require crossing inside the actual stairwell shaft
    const isThresholdLanding = !zone.rampAxis && (zone.id.endsWith('-top') || zone.id.endsWith('-bot'));
    if (isThresholdLanding && x > -5.0 && x < 5.2) {
      continue;
    }

    const expectedY = zoneElevationAt(zone, x, z);
    if (Math.abs(y - expectedY) <= 0.72) {
      return true;
    }
  }
  return false;
}

/**
 * Resolves the player's current floor surface in the 5-story Building or 1-story School mode.
 * Priority: emergency stairs > carpet rug > ceramic tile floor.
 */
export function resolveBuildingFootstepSurface(
  floor: FloorId,
  x: number,
  y: number,
  z: number,
  walkableZones: readonly WalkableZone3D[],
  isStudentMode: boolean,
): FootstepSurface {
  if (isStudentMode) {
    return 'ceramic';
  }
  if (isOnEmergencyStairs(x, y, z, walkableZones)) {
    return 'stairs';
  }
  for (let i = 0; i < BUILDING_CARPET_ZONES.length; i++) {
    const c = BUILDING_CARPET_ZONES[i];
    if (c.floor === floor && x >= c.minX && x <= c.maxX && z >= c.minZ && z <= c.maxZ) {
      return 'carpet';
    }
  }
  return 'ceramic';
}

/**
 * Resolves the player's current floor surface in Mode Rumah (1-story Family House).
 * Returns 'carpet' on bedroom/family/living room rugs & welcome mat, otherwise 'ceramic'.
 */
export function resolveHouseFootstepSurface(x: number, z: number): FootstepSurface {
  for (let i = 0; i < HOUSE_CARPET_ZONES.length; i++) {
    const c = HOUSE_CARPET_ZONES[i];
    if (x >= c.minX && x <= c.maxX && z >= c.minZ && z <= c.maxZ) {
      return 'carpet';
    }
  }
  return 'ceramic';
}

/**
 * Returns acoustic playback parameters (MP3 variation pool, gain, chamber reverb send,
 * and organic playback rate window) tailored to surface material and movement stance.
 */
export function getFootstepAudioProfile(
  surface: FootstepSurface,
  isCrouching: boolean,
  isSprinting = false,
): FootstepAudioProfile {
  const stanceGain = isCrouching ? 0.56 : isSprinting ? 1.18 : 1.0;
  const rateShift = isCrouching ? -0.06 : isSprinting ? 0.05 : 0;

  if (surface === 'carpet') {
    return {
      surface,
      sampleKeys: ['stepCarpet1', 'stepCarpet2', 'stepCarpet3'],
      gain: Number((0.18 * stanceGain).toFixed(4)),
      reverbSend: 0.03,
      minRate: 0.94 + rateShift,
      maxRate: 1.04 + rateShift,
      fallbackLowpassHz: isCrouching ? 210 : 320,
      lowpassHz: isCrouching ? 680 : isSprinting ? 1320 : 1120,
      eqType: 'peaking',
      eqFreqHz: 125,
      eqGainDb: 3.0,
      attackFadeSec: isCrouching ? 0.018 : 0.014,
      wetPreDelaySec: 0.004,
      thumpFreqHz: 78,
      thumpGain: Number((0.024 * stanceGain).toFixed(4)),
      stereoSpread: 0.07,
    };
  }

  if (surface === 'stairs') {
    return {
      surface,
      sampleKeys: ['stepStairs1', 'stepStairs2', 'stepStairs3'],
      gain: Number((0.32 * stanceGain).toFixed(4)),
      reverbSend: 0.44,
      minRate: 0.92 + rateShift,
      maxRate: 1.07 + rateShift,
      fallbackLowpassHz: isCrouching ? 520 : 980,
      lowpassHz: isCrouching ? 2900 : isSprinting ? 5200 : 4600,
      eqType: 'peaking',
      eqFreqHz: 460,
      eqGainDb: 4.2,
      attackFadeSec: 0.0045,
      wetPreDelaySec: 0.036,
      thumpFreqHz: 126,
      thumpGain: Number((0.042 * stanceGain).toFixed(4)),
      stereoSpread: 0.15,
    };
  }

  return {
    surface: 'ceramic',
    sampleKeys: ['stepCeramic1', 'stepCeramic2', 'stepCeramic3'],
    gain: Number((0.25 * stanceGain).toFixed(4)),
    reverbSend: 0.16,
    minRate: 0.95 + rateShift,
    maxRate: 1.07 + rateShift,
    fallbackLowpassHz: isCrouching ? 360 : 720,
    lowpassHz: isCrouching ? 3400 : isSprinting ? 6400 : 5800,
    eqType: 'highshelf',
    eqFreqHz: 2250,
    eqGainDb: isCrouching ? 1.5 : 3.2,
    attackFadeSec: 0.0035,
    wetPreDelaySec: 0.012,
    thumpFreqHz: 104,
    thumpGain: Number((0.028 * stanceGain).toFixed(4)),
    stereoSpread: 0.12,
  };
}
