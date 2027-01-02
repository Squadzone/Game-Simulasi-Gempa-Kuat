import {
  isPointInBox,
  type AxisBox,
  type FloorId,
  type ShelterZone,
} from './earthquakeEngine';

function clampVal(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export interface ShelterDeskCollisionParams {
  playerX: number;
  playerZ: number;
  nextX: number;
  nextZ: number;
  shelters: readonly ShelterZone[];
  playerRadius: number;
  padRatio: number;
}

/**
 * Prevents standing players from walking directly through shelter desks while allowing
 * free axis-aligned sliding along desk edges (crouching players slip cleanly underneath).
 */
export function resolveShelterDeskCollision(
  params: ShelterDeskCollisionParams,
): { x: number; z: number } {
  const { playerX, playerZ, shelters, playerRadius, padRatio } = params;
  let { nextX, nextZ } = params;
  const deskPad = playerRadius * padRatio;

  for (const shelter of shelters) {
    const padded: AxisBox = {
      id: shelter.id,
      minX: shelter.minX - deskPad,
      maxX: shelter.maxX + deskPad,
      minZ: shelter.minZ - deskPad,
      maxZ: shelter.maxZ + deskPad,
    };
    const wasInside = isPointInBox(playerX, playerZ, padded);
    if (!wasInside && isPointInBox(nextX, nextZ, padded)) {
      const cx = (padded.minX + padded.maxX) * 0.5;
      const cz = (padded.minZ + padded.maxZ) * 0.5;
      const tryX = !isPointInBox(nextX, playerZ, padded);
      const tryZ = !isPointInBox(playerX, nextZ, padded);
      if (tryX && !tryZ) {
        nextZ = playerZ;
      } else if (tryZ && !tryX) {
        nextX = playerX;
      } else {
        const dxS = Math.abs(playerX - cx) / Math.max(0.01, padded.maxX - padded.minX);
        const dzS = Math.abs(playerZ - cz) / Math.max(0.01, padded.maxZ - padded.minZ);
        if (dxS > dzS) nextX = playerX;
        else nextZ = playerZ;
      }
    }
  }

  return { x: nextX, z: nextZ };
}

/**
 * Blocks a standing player from entering a low-clearance obstacle while sliding smoothly
 * along the unblocked wall/corridor axis.
 */
export function resolveLowObstacleAxisSlide(params: {
  playerX: number;
  playerZ: number;
  nextX: number;
  nextZ: number;
  zone: AxisBox;
}): { x: number; z: number } {
  const { playerX, playerZ, zone } = params;
  let { nextX, nextZ } = params;
  if (isPointInBox(nextX, nextZ, zone)) {
    if (!isPointInBox(nextX, playerZ, zone)) nextZ = playerZ;
    else if (!isPointInBox(playerX, nextZ, zone)) nextX = playerX;
    else {
      nextX = playerX;
      nextZ = playerZ;
    }
  }
  return { x: nextX, z: nextZ };
}

/**
 * Triggers progressive tactile/bandage audio cues at 28% and 72% hold completion for
 * medkit dressing and injured survivor stabilization.
 */
export function stepMedkitHoldAudioState(params: {
  progress: number;
  nodeId: string;
  playedSteps: Set<string>;
  pan: number;
  playStep: (stepIndex: 0 | 1, pan: number) => void;
}): void {
  const { progress, nodeId, playedSteps, pan, playStep } = params;
  const k0 = `${nodeId}:0`;
  const k1 = `${nodeId}:1`;
  if (progress < 0.14) {
    playedSteps.delete(k0);
    playedSteps.delete(k1);
    return;
  }
  if (progress >= 0.28 && !playedSteps.has(k0)) {
    playedSteps.add(k0);
    playStep(0, pan);
  }
  if (progress >= 0.72 && !playedSteps.has(k1)) {
    playedSteps.add(k1);
    playStep(1, pan);
  }
}

export interface ScreenProjectionResult {
  x: number;
  y: number;
  rawX: number;
  rawY: number;
  inFront: boolean;
  onScreen: boolean;
}

/**
 * Converts projected NDC coordinates (-1..1) into normalized screen coordinates (0..1)
 * with front/behind handling and configurable HUD safe-margin clamping.
 */
export function computeScreenProjectionCoords(params: {
  ndcX: number;
  ndcY: number;
  ndcZ: number;
  clampMinX?: number;
  clampMaxX?: number;
  clampMinY?: number;
  clampMaxY?: number;
  onScreenMinX?: number;
  onScreenMaxX?: number;
  onScreenMinY?: number;
  onScreenMaxY?: number;
  flipBehindX?: boolean;
  behindY?: number;
  screenWidth?: number;
  screenHeight?: number;
}): ScreenProjectionResult {
  const inFront = params.ndcZ >= -1 && params.ndcZ <= 1;
  let sx = params.ndcX * 0.5 + 0.5;
  let sy = -params.ndcY * 0.5 + 0.5;
  if (!inFront && params.flipBehindX) {
    sx = 1 - sx;
    sy = params.behindY ?? 0.82;
  }
  const osMinX = params.onScreenMinX ?? 0.06;
  const osMaxX = params.onScreenMaxX ?? 0.94;
  const osMinY = params.onScreenMinY ?? 0.12;
  const osMaxY = params.onScreenMaxY ?? 0.84;
  const onScreen = inFront && sx >= osMinX && sx <= osMaxX && sy >= osMinY && sy <= osMaxY;

  return {
    x: clampVal(sx, params.clampMinX ?? 0.08, params.clampMaxX ?? 0.92),
    y: clampVal(sy, params.clampMinY ?? 0.14, params.clampMaxY ?? 0.82),
    rawX: sx,
    rawY: sy,
    inFront,
    onScreen,
  };
}

export interface AftershockWarningCueResult {
  wasActive: boolean;
  cooldownSec: number;
  cueKind: 'onset' | 'pulse' | null;
}

/**
 * Gates aftershock early-warning audio cues cleanly between initial onset and rhythmic
 * pre-tremor pulses without triggering duplicate chimes on consecutive frames.
 */
export function advanceAftershockPreTremorState(params: {
  isPlayingActive: boolean;
  warningActive: boolean;
  warningSecondsLeft: number;
  wasActive: boolean;
  cooldownSec: number;
  dt: number;
  computeCadenceSec: (secondsLeft: number) => number;
}): AftershockWarningCueResult {
  if (!params.isPlayingActive || !params.warningActive) {
    return { wasActive: false, cooldownSec: 0, cueKind: null };
  }
  if (!params.wasActive) {
    return {
      wasActive: true,
      cooldownSec: params.computeCadenceSec(params.warningSecondsLeft),
      cueKind: 'onset',
    };
  }
  const nextCooldown = params.cooldownSec - params.dt;
  if (nextCooldown <= 0) {
    return {
      wasActive: true,
      cooldownSec: params.computeCadenceSec(params.warningSecondsLeft),
      cueKind: 'pulse',
    };
  }
  return {
    wasActive: true,
    cooldownSec: nextCooldown,
    cueKind: null,
  };
}

export function computeVisualHudPostEffects(params: {
  health: number;
  damageFlash: number;
  electricFlash: number;
  totalTime: number;
  effectiveMagnitude: number;
  effectiveIntensity: number;
}): { vignetteOpacity: number; chromaticIntensity: number } {
  const lowHpPulse =
    params.health < 40
      ? ((40 - params.health) / 40) * (0.24 + 0.12 * Math.sin(params.totalTime * 4.5))
      : 0;
  const peakMagNorm = clampVal((params.effectiveMagnitude - 5.4) / 3.7, 0, 1);
  const peakIntNorm = clampVal((params.effectiveIntensity - 0.55) / 0.5, 0, 1);
  const peakEdgePulse =
    peakIntNorm * peakMagNorm * (0.14 + 0.08 * Math.abs(Math.sin(params.totalTime * 15.0)));
  const vignetteOpacity = Math.min(
    0.84,
    Math.max(peakEdgePulse, params.damageFlash * 0.72 + lowHpPulse),
  );
  const chromaticIntensity = Math.min(
    1,
    Math.max(
      params.effectiveIntensity > 0.68 ? (params.effectiveIntensity - 0.68) / 0.32 : 0,
      params.electricFlash * 0.9,
      params.damageFlash * 0.5,
    ),
  );
  return { vignetteOpacity, chromaticIntensity };
}

export function resolveBuildingFloorShortLabel(floor: FloorId): string {
  switch (floor) {
    case 'floor5':
      return 'Lt. 5';
    case 'floor4':
      return 'Lt. 4';
    case 'floor3':
      return 'Lt. 3';
    case 'floor2':
      return 'Lt. 2';
    case 'floor1':
    default:
      return 'Lt. 1';
  }
}

export function clampBuildingPostSeparationDoorBarriers(params: {
  floor: FloorId;
  prevX: number;
  prevZ: number;
  nextX: number;
  nextZ: number;
  doorBreached: boolean;
  fireExtinguished: boolean;
  mainDoorOpened: boolean;
  roomHalfD: number;
  mainExitDoorLineX: number;
}): { x: number; z: number } {
  let x = params.nextX;
  let z = params.nextZ;

  if (
    params.floor === 'floor5' &&
    !params.doorBreached &&
    params.prevZ <= params.roomHalfD + 0.05 &&
    z > params.roomHalfD - 0.16
  ) {
    z = params.roomHalfD - 0.16;
  } else if (
    params.floor === 'floor2' &&
    !params.fireExtinguished &&
    Math.abs(z) < 1.15 &&
    ((params.prevX <= -1.45 && x > -1.75) || (params.prevX >= -1.75 && x < -1.45))
  ) {
    x = params.prevX;
  } else if (
    params.floor === 'floor1' &&
    !params.mainDoorOpened &&
    params.prevX >= params.mainExitDoorLineX &&
    x < params.mainExitDoorLineX + 0.25
  ) {
    x = Math.max(x, params.mainExitDoorLineX + 0.25);
  }

  return { x, z };
}

export function clampSchoolPostSeparationDoorBarriers(params: {
  prevX: number;
  prevZ: number;
  nextX: number;
  nextZ: number;
  doorBreached: boolean;
  mainDoorOpened: boolean;
  mainExitDoorLineX: number;
}): { x: number; z: number } {
  let x = params.nextX;
  let z = params.nextZ;

  if (!params.doorBreached) {
    if (params.prevX > 18.2 && params.prevX < 19.8 && params.prevZ <= -1.65 && z > -1.98) {
      z = -1.98;
    }
    if (params.prevX >= 15.5 && x < 15.7) {
      x = 15.7;
    }
  }
  if (
    !params.mainDoorOpened &&
    params.prevX >= params.mainExitDoorLineX &&
    x < params.mainExitDoorLineX + 0.25
  ) {
    x = Math.max(x, params.mainExitDoorLineX + 0.25);
  }

  return { x, z };
}
