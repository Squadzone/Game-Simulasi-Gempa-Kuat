/**
 * Pure, zero-allocation cubic-bezier camera transition controller for smooth
 * first-person <-> third-person perspective switching and vertical floor changes
 * across Building, School, House, and Tsunami (TES vertical shelter) scenes.
 */

export type CameraViewMode = 'first' | 'third';

export type CubicBezierTuple = readonly [x1: number, y1: number, x2: number, y2: number];

/** Smooth ease-in-out curve for 1P <-> 3P camera transitions (responsive start, gentle settle). */
export const CAMERA_PERSPECTIVE_BEZIER: CubicBezierTuple = [0.42, 0.0, 0.18, 1.0];

/** Cinematic ease curve for vertical floor transitions (stairwells / TES decks). */
export const CAMERA_FLOOR_BEZIER: CubicBezierTuple = [0.25, 0.1, 0.25, 1.0];

export const CAMERA_PERSPECTIVE_DURATION_SEC = 0.48;
export const CAMERA_PERSPECTIVE_FLOOR_DURATION_SEC = 0.58;
export const CAMERA_FLOOR_DURATION_SEC = 0.54;

function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

function sampleBezierCoord(p1: number, p2: number, u: number): number {
  const inv = 1 - u;
  return 3 * inv * inv * u * p1 + 3 * inv * u * u * p2 + u * u * u;
}

function sampleBezierDerivative(p1: number, p2: number, u: number): number {
  const inv = 1 - u;
  return 3 * inv * inv * p1 + 6 * inv * u * (p2 - p1) + 3 * u * u * (1 - p2);
}

/**
 * Evaluates a CSS-compatible cubic-bezier(x1, y1, x2, y2) curve at normalized time `t`.
 * Uses Newton-Raphson with bounded bisection fallback so it is strictly stable for all t in [0, 1].
 */
export function evaluateCubicBezier(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  t: number,
): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  if (x1 === y1 && x2 === y2) return t;

  const targetX = t;
  const cx1 = clamp01(x1);
  const cx2 = clamp01(x2);

  // Solve B_x(u) = targetX using Newton-Raphson first
  let u = targetX;
  for (let i = 0; i < 6; i++) {
    const err = sampleBezierCoord(cx1, cx2, u) - targetX;
    if (Math.abs(err) < 1e-6) {
      return sampleBezierCoord(y1, y2, u);
    }
    const slope = sampleBezierDerivative(cx1, cx2, u);
    if (Math.abs(slope) < 1e-6) break;
    u -= err / slope;
    if (u <= 0 || u >= 1) break;
  }

  // Fallback bisection guarantees monotonic convergence inside [0, 1]
  let lo = 0;
  let hi = 1;
  u = targetX;
  for (let i = 0; i < 10; i++) {
    const x = sampleBezierCoord(cx1, cx2, u);
    if (Math.abs(x - targetX) < 1e-6) break;
    if (x < targetX) lo = u;
    else hi = u;
    u = 0.5 * (lo + hi);
  }
  return sampleBezierCoord(y1, y2, u);
}

export function evaluateBezierPreset(preset: CubicBezierTuple, t: number): number {
  return evaluateCubicBezier(preset[0], preset[1], preset[2], preset[3], t);
}

export interface CameraTransitionState {
  perspectiveMode: CameraViewMode;
  perspectiveFrom: number;
  perspectiveTo: number;
  perspectiveProgress: number;
  perspectiveDurationSec: number;
  perspectiveBlend: number;
  isPerspectiveTransitioning: boolean;

  floorKey: string | number;
  floorFromY: number;
  floorToY: number;
  floorProgress: number;
  floorDurationSec: number;
  floorTransitionActive: boolean;
  floorEaseWeight: number;
  cameraElevationY: number;
  /** Subtle extra vertical lift during simultaneous floor + perspective transitions. */
  floorTransitionArcY: number;
}

export interface CameraTransitionInput {
  mode: CameraViewMode;
  targetElevationY: number;
  floorKey: string | number;
  dt: number;
  snap?: boolean;
  /** Smoothness rate for small continuous vertical motion (stairs/slopes) when not switching floor. */
  slopeFollowLambda?: number;
}

export function createCameraTransitionState(
  initialMode: CameraViewMode,
  initialElevationY = 0,
  initialFloorKey: string | number = 0,
): CameraTransitionState {
  const target = initialMode === 'third' ? 1 : 0;
  return {
    perspectiveMode: initialMode,
    perspectiveFrom: target,
    perspectiveTo: target,
    perspectiveProgress: 1,
    perspectiveDurationSec: CAMERA_PERSPECTIVE_DURATION_SEC,
    perspectiveBlend: target,
    isPerspectiveTransitioning: false,

    floorKey: initialFloorKey,
    floorFromY: initialElevationY,
    floorToY: initialElevationY,
    floorProgress: 1,
    floorDurationSec: CAMERA_FLOOR_DURATION_SEC,
    floorTransitionActive: false,
    floorEaseWeight: 1,
    cameraElevationY: initialElevationY,
    floorTransitionArcY: 0,
  };
}

export function snapCameraTransition(
  state: CameraTransitionState,
  mode: CameraViewMode,
  elevationY: number,
  floorKey: string | number,
): CameraTransitionState {
  const target = mode === 'third' ? 1 : 0;
  state.perspectiveMode = mode;
  state.perspectiveFrom = target;
  state.perspectiveTo = target;
  state.perspectiveProgress = 1;
  state.perspectiveDurationSec = CAMERA_PERSPECTIVE_DURATION_SEC;
  state.perspectiveBlend = target;
  state.isPerspectiveTransitioning = false;

  state.floorKey = floorKey;
  state.floorFromY = elevationY;
  state.floorToY = elevationY;
  state.floorProgress = 1;
  state.floorDurationSec = CAMERA_FLOOR_DURATION_SEC;
  state.floorTransitionActive = false;
  state.floorEaseWeight = 1;
  state.cameraElevationY = elevationY;
  state.floorTransitionArcY = 0;
  return state;
}

/**
 * Steps 1P <-> 3P perspective blending and floor-change elevation easing in place.
 * Interrupting either transition starts seamlessly from the current eased value (zero snaps).
 */
export function stepCameraTransition(
  state: CameraTransitionState,
  input: CameraTransitionInput,
): CameraTransitionState {
  if (input.snap) {
    return snapCameraTransition(state, input.mode, input.targetElevationY, input.floorKey);
  }

  const dt = Math.min(Math.max(input.dt, 0), 0.05);

  // 1. Detect floor change -> kick off cubic-bezier floor elevation transition
  if (input.floorKey !== state.floorKey) {
    state.floorKey = input.floorKey;
    state.floorFromY = state.cameraElevationY;
    state.floorToY = input.targetElevationY;
    state.floorProgress = 0;
    const heightSpan = Math.abs(state.floorToY - state.floorFromY);
    state.floorDurationSec = Math.max(
      CAMERA_FLOOR_DURATION_SEC,
      Math.min(0.72, CAMERA_FLOOR_DURATION_SEC + heightSpan * 0.02),
    );
    state.floorTransitionActive = true;
    state.floorEaseWeight = 0;
  } else if (state.floorTransitionActive) {
    // Track continuous target adjustments (e.g., walking along stairs while floor transition completes)
    state.floorToY = input.targetElevationY;
  }

  if (state.floorTransitionActive) {
    state.floorProgress = clamp01(state.floorProgress + dt / state.floorDurationSec);
    const easedFloor = evaluateBezierPreset(CAMERA_FLOOR_BEZIER, state.floorProgress);
    state.floorEaseWeight = easedFloor;
    state.cameraElevationY = state.floorFromY + (state.floorToY - state.floorFromY) * easedFloor;
    if (state.floorProgress >= 1) {
      state.floorTransitionActive = false;
      state.floorEaseWeight = 1;
      state.cameraElevationY = state.floorToY;
    }
  } else {
    const lambda = input.slopeFollowLambda ?? 20;
    const alpha = dt > 0 ? 1 - Math.exp(-lambda * dt) : 0;
    state.cameraElevationY += (input.targetElevationY - state.cameraElevationY) * alpha;
    state.floorToY = input.targetElevationY;
    state.floorFromY = state.cameraElevationY;
    state.floorEaseWeight = 1;
  }

  // 2. Detect 1P <-> 3P switch -> kick off cubic-bezier perspective blend from current eased value
  const desiredTarget = input.mode === 'third' ? 1 : 0;
  if (input.mode !== state.perspectiveMode) {
    state.perspectiveMode = input.mode;
    state.perspectiveFrom = state.perspectiveBlend;
    state.perspectiveTo = desiredTarget;
    state.perspectiveProgress = 0;
    // Slightly lengthen perspective swing when changing floors simultaneously for gentler motion
    const remainingDist = Math.abs(state.perspectiveTo - state.perspectiveFrom);
    const baseDur = state.floorTransitionActive
      ? CAMERA_PERSPECTIVE_FLOOR_DURATION_SEC
      : CAMERA_PERSPECTIVE_DURATION_SEC;
    state.perspectiveDurationSec = Math.max(0.22, baseDur * Math.max(0.5, remainingDist));
    state.isPerspectiveTransitioning = remainingDist > 1e-4;
  }

  if (state.isPerspectiveTransitioning) {
    state.perspectiveProgress = clamp01(
      state.perspectiveProgress + dt / state.perspectiveDurationSec,
    );
    const easedP = evaluateBezierPreset(CAMERA_PERSPECTIVE_BEZIER, state.perspectiveProgress);
    state.perspectiveBlend =
      state.perspectiveFrom + (state.perspectiveTo - state.perspectiveFrom) * easedP;
    if (state.perspectiveProgress >= 1) {
      state.perspectiveBlend = state.perspectiveTo;
      state.isPerspectiveTransitioning = false;
    }
  } else {
    state.perspectiveBlend = desiredTarget;
  }

  // Subtle vertical dolly arc when switching 1P <-> 3P mid floor-change so framing feels lifted & organic
  if (state.isPerspectiveTransitioning && state.floorTransitionActive) {
    const pArc = Math.sin(state.perspectiveProgress * Math.PI);
    const fArc = Math.sin(state.floorProgress * Math.PI);
    state.floorTransitionArcY = pArc * fArc * 0.14;
  } else {
    state.floorTransitionArcY = 0;
  }

  return state;
}

/**
 * Computes a smoothed position follow damping rate that softens slightly during
 * cubic-bezier perspective or floor transitions without lagging steady gameplay.
 */
export function computeTransitionFollowDampRate(
  isPerspectiveTransitioning: boolean,
  isFloorTransitioning: boolean,
): number {
  if (isPerspectiveTransitioning && isFloorTransitioning) return 8.8;
  if (isPerspectiveTransitioning) return 10.2;
  if (isFloorTransitioning) return 10.8;
  return 13.5;
}

/** Maps player elevation inside the TES vertical evacuation shelter to discrete floor levels. */
export function getTsunamiShelterFloorKey(inTesFootprint: boolean, elevationY: number): number {
  if (!inTesFootprint || elevationY < 2.6) return 0;
  if (elevationY < 6.8) return 1;
  if (elevationY < 11.2) return 2;
  if (elevationY < 15.8) return 3;
  if (elevationY < 20.1) return 4;
  return 5;
}
