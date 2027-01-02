export interface NpcVisualMotionState {
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  moveHold: number;
  yawRate: number;
  reactionLeft: number;
}

export interface AssemblySlotOffset {
  x: number;
  z: number;
  faceInwardYaw: number;
}

const GOLDEN_ANGLE_RAD = 2.399963229728653;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function expAlpha(lambda: number, dt: number): number {
  return 1 - Math.exp(-Math.max(0, lambda) * Math.max(0, dt));
}

function wrapAngleRad(diff: number): number {
  const twoPi = Math.PI * 2;
  return ((((diff % twoPi) + twoPi + Math.PI) % twoPi) - Math.PI);
}

function dampAngleLocal(current: number, target: number, lambda: number, dt: number): number {
  return current + wrapAngleRad(target - current) * expAlpha(lambda, dt);
}

/**
 * Distributes evacuating NPCs organically across an assembly point (titik kumpul)
 * using a golden-angle spiral so crowds scatter naturally without stacking or forming rigid rows.
 */
export function computeAssemblySlotOffset(
  index: number,
  total: number,
  minRadius = 1.2,
  maxRadius = 4.6,
  seed = 0,
): AssemblySlotOffset {
  const safeTotal = Math.max(1, total);
  const safeIdx = Math.max(0, index);
  const norm = (safeIdx + 0.5) / safeTotal;
  const rSpan = Math.max(0, maxRadius - minRadius);
  const jitterR = Math.sin(seed * 2.13 + safeIdx * 1.71) * 0.12 * rSpan;
  const radius = clamp(minRadius + Math.sqrt(norm) * rSpan + jitterR, minRadius, maxRadius);
  const angle = safeIdx * GOLDEN_ANGLE_RAD + seed * 0.65;
  const x = Math.cos(angle) * radius;
  const z = Math.sin(angle) * radius;
  // Face slightly inward toward the group/assembly center once arrived (facing -Z convention)
  const faceInwardYaw = Math.atan2(x, z);
  return { x, z, faceInwardYaw };
}

/**
 * Returns a deterministic staggered human reaction delay (seconds) so evacuating crowds
 * break into motion organically over a beat rather than moving on the exact same frame.
 */
export function computeCrowdReactionDelay(
  index: number,
  seed = 0,
  urgencyBoost = 0,
): number {
  const wave = (Math.sin(seed * 3.17 + index * 1.93) + 1) * 0.5;
  const rankFrac = (index % 6) / 6;
  const raw = 0.1 + wave * 0.42 + rankFrac * 0.28;
  const scale = clamp(1 - urgencyBoost * 0.55, 0.35, 1);
  return clamp(raw * scale, 0.06, 0.88);
}

/**
 * Low-frequency organic lateral lane drift so running crowds weave naturally
 * instead of moving in robotic parallel rails.
 */
export function computeCrowdLateralWeave(
  seed: number,
  timeSec: number,
  laneSpread = 2.1,
  congestionFactor = 0,
): number {
  const baseLane = Math.sin(seed) * laneSpread;
  const drift =
    Math.sin(timeSec * 0.65 + seed * 1.9) * (0.45 + congestionFactor * 0.35) +
    Math.cos(timeSec * 1.15 + seed * 0.7) * 0.22;
  return clamp(baseLane + drift, -laneSpread * 1.18, laneSpread * 1.18);
}

/**
 * Smooth cubic ease-out deceleration factor [0..1] as an NPC approaches its assembly spot.
 */
export function computeArrivalDecelFactor(
  distToSpot: number,
  slowRadius = 2.4,
  stopRadius = 0.35,
): number {
  if (distToSpot <= stopRadius) return 0;
  if (distToSpot >= slowRadius) return 1;
  const t = clamp((distToSpot - stopRadius) / Math.max(0.05, slowRadius - stopRadius), 0, 1);
  return t * t * (3 - 2 * t);
}

export interface StepNpcVisualMotionParams {
  rawX: number;
  rawY: number;
  rawZ: number;
  rawYaw: number;
  dt: number;
  moved: boolean;
  actualMovedDist: number;
  targetSpeed: number;
  panicLevel: number; // 0..100
  isEvacuating: boolean;
  isInjured: boolean;
  inSafeZone: boolean;
  posLambda?: number;
  yawLambda?: number;
  warpThreshold?: number;
}

export interface StepNpcVisualMotionResult {
  state: NpcVisualMotionState;
  isMoving: boolean;
  urgency: number;
  turnRate: number;
}

/**
 * Advances damped visual transform, grounded animation speed, smoothed turn rate (for corner
 * banking), and evacuation urgency with zero allocations when mutating an existing state object.
 */
export function stepNpcVisualMotion(
  prev: NpcVisualMotionState | undefined,
  params: StepNpcVisualMotionParams,
): StepNpcVisualMotionResult {
  const dt = clamp(params.dt, 0.001, 0.1);
  const warpThreshold = params.warpThreshold ?? 4.2;
  const jumpDist = prev
    ? Math.hypot(params.rawX - prev.x, params.rawZ - prev.z) + Math.abs(params.rawY - prev.y)
    : warpThreshold + 1;

  let state: NpcVisualMotionState;
  if (!prev || jumpDist > warpThreshold) {
    state = prev ?? {
      x: params.rawX,
      y: params.rawY,
      z: params.rawZ,
      yaw: params.rawYaw,
      speed: 0,
      moveHold: 0,
      yawRate: 0,
      reactionLeft: 0,
    };
    state.x = params.rawX;
    state.y = params.rawY;
    state.z = params.rawZ;
    state.yaw = params.rawYaw;
    state.speed = params.moved ? Math.min(params.targetSpeed, 2.5) : 0;
    state.moveHold = params.moved ? 0.12 : 0;
    state.yawRate = 0;
  } else {
    state = prev;
    const posA = expAlpha(params.posLambda ?? 14.0, dt);
    const yA = expAlpha((params.posLambda ?? 14.0) + 2.5, dt);
    state.x += (params.rawX - state.x) * posA;
    state.y += (params.rawY - state.y) * yA;
    state.z += (params.rawZ - state.z) * posA;

    const prevYaw = state.yaw;
    state.yaw = dampAngleLocal(state.yaw, params.rawYaw, params.yawLambda ?? 11.5, dt);
    const instYawRate = clamp(wrapAngleRad(state.yaw - prevYaw) / dt, -4.5, 4.5);
    const yawRateA = expAlpha(9.5, dt);
    state.yawRate += (instYawRate - state.yawRate) * yawRateA;

    if (params.moved) {
      state.moveHold = 0.13;
    } else {
      state.moveHold = Math.max(0, state.moveHold - dt);
    }

    // Ground animation speed in real displacement so feet don't moonwalk when blocked by obstacles
    const realSpeed = clamp(params.actualMovedDist / dt, 0, 7.5);
    const intentSpeed = params.moved || state.moveHold > 0.02 ? Math.max(0, params.targetSpeed) : 0;
    const desiredSpeed =
      params.moved
        ? realSpeed > 0.05
          ? realSpeed * 0.68 + intentSpeed * 0.32
          : Math.min(intentSpeed, 0.45)
        : state.moveHold > 0.02
          ? state.speed * 0.72
          : 0;

    const speedLambda = desiredSpeed > state.speed ? 11.0 : 8.5;
    state.speed += (desiredSpeed - state.speed) * expAlpha(speedLambda, dt);
    if (state.speed < 0.04 && !params.moved) {
      state.speed = 0;
    }
  }

  const panicNorm = clamp(params.panicLevel / 100, 0, 1);
  const speedNorm = clamp((state.speed - 1.5) / 2.8, 0, 1);
  const rawUrgency = params.inSafeZone
    ? panicNorm * 0.18 + speedNorm * 0.25
    : params.isEvacuating
      ? clamp(0.32 + panicNorm * 0.42 + speedNorm * 0.34, 0, 1)
      : panicNorm * 0.55;
  const urgency = params.isInjured ? rawUrgency * 0.55 : clamp(rawUrgency, 0, 1);
  const isMoving = params.moved || state.moveHold > 0.02 || state.speed > 0.24;

  return {
    state,
    isMoving,
    urgency,
    turnRate: state.yawRate,
  };
}

export type DynamicLocomotionGait = 'idle' | 'walk' | 'run' | 'limp';

export interface DynamicLocomotionPlanInput {
  currentLocomotion: DynamicLocomotionGait;
  smoothedSpeed: number;
  wantTrapped: boolean;
  isRisingFromFloor: boolean;
  isHoldingOn: boolean;
  isPushingDoor: boolean;
  isCrouching: boolean;
  isProtectingHead: boolean;
  stumbling: boolean;
  isInjured: boolean;
  urgency: number; // 0..1
  turnRate: number; // rad/s
  slopeGrade: number; // positive = uphill, negative = downhill
  nowSec: number;
}

export interface DynamicLocomotionPlan {
  locomotion: DynamicLocomotionGait;
  timeScale: number;
  fadeSec: number;
  sprintLeanX: number;
  bankRoll: number;
  shoulderRoll: number;
  franticHeadYaw: number;
  armDriveBoost: number;
}

/**
 * Pure locomotion & secondary-motion planner used by CharacterRig so evacuating NPCs
 * transition crisply into hurried running (even while shielding their head), bank naturally
 * into turns, lean into uphill sprints, and glance urgently while scattering.
 */
export function computeDynamicLocomotionPlan(
  input: DynamicLocomotionPlanInput,
): DynamicLocomotionPlan {
  const urgency = clamp(input.urgency, 0, 1);
  const speed = Math.max(0, input.smoothedSpeed);
  let locomotion: DynamicLocomotionGait = 'idle';

  if (
    !input.wantTrapped &&
    !input.isRisingFromFloor &&
    speed > 0.14 &&
    !input.isHoldingOn &&
    !input.isPushingDoor
  ) {
    if (input.stumbling || input.isInjured) {
      locomotion = 'limp';
    } else if (!input.isCrouching) {
      // Urgent evacuating NPCs break into a realistic hurried run at lower speed and
      // keep running legs even while arms shield their head!
      const allowUrgentProtectRun = input.isProtectingHead && urgency >= 0.42;
      const canRun = !input.isProtectingHead || allowUrgentProtectRun;
      const enterRunSpeed = urgency >= 0.45 ? 2.68 : 3.75;
      const stayRunSpeed = urgency >= 0.45 ? 2.15 : 3.15;
      if (
        canRun &&
        (input.currentLocomotion === 'run' ? speed >= stayRunSpeed : speed >= enterRunSpeed)
      ) {
        locomotion = 'run';
      } else {
        locomotion = 'walk';
      }
    } else {
      locomotion = 'walk';
    }
  }

  const slopeFactor = clamp(1 - input.slopeGrade * 0.18, 0.82, 1.15);
  let timeScale = 1.0;
  if (locomotion === 'walk') {
    timeScale = clamp((speed / 2.55) * (1 + urgency * 0.1) * slopeFactor, 0.72, 1.48);
  } else if (locomotion === 'run') {
    timeScale = clamp((speed / 4.45) * (1 + urgency * 0.12) * slopeFactor, 0.82, 1.52);
  } else if (locomotion === 'limp') {
    timeScale = clamp(speed / 1.85, 0.74, 1.38);
  }

  // Snappier break-out transition when startled into an evacuation run
  const fadeSec =
    locomotion === 'run' && input.currentLocomotion === 'idle' && urgency >= 0.4
      ? 0.14
      : locomotion === 'idle' || input.currentLocomotion === 'idle'
        ? 0.2
        : 0.24;

  const movingFactor = clamp((speed - 0.35) / 3.2, 0, 1);
  // Forward torso drive: steeper lean when sprinting urgently or climbing uphill
  const sprintLeanX =
    locomotion === 'run' || locomotion === 'walk'
      ? -(movingFactor * (0.06 + urgency * 0.14) + Math.max(0, input.slopeGrade) * 0.22 * movingFactor)
      : 0;

  // Natural physical banking into sharp turns (scaled by speed so stationary turns stay upright)
  const clampedTurn = clamp(input.turnRate, -4.0, 4.0);
  const bankRoll = clamp(-clampedTurn * movingFactor * 0.055, -0.18, 0.18);
  const shoulderRoll = clamp(-clampedTurn * movingFactor * 0.04, -0.13, 0.13);

  // Subtle alert/panicked head glances while scattering (turns slightly toward turn direction + periodic check)
  const glanceOsc =
    urgency > 0.35 && movingFactor > 0.2
      ? Math.sin(input.nowSec * (1.75 + urgency * 1.1)) * 0.16 * urgency
      : 0;
  const turnHeadLead = clamp(clampedTurn * 0.09, -0.22, 0.22);
  const franticHeadYaw = clamp(turnHeadLead + glanceOsc, -0.34, 0.34);

  const armDriveBoost = locomotion === 'run' ? urgency * movingFactor : urgency * movingFactor * 0.45;

  return {
    locomotion,
    timeScale,
    fadeSec,
    sprintLeanX,
    bankRoll,
    shoulderRoll,
    franticHeadYaw,
    armDriveBoost,
  };
}
