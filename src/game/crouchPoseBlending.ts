/**
 * Pure, allocation-free math helpers for smooth biomechanical posture transitions:
 * Standing <-> Half-Kneel <-> Quadruped Crouch/Crawl <-> Protect Head <-> Under-Desk Cover-Hold,
 * plus earthquake tremor bracing under desks and continuous 1P/3P camera crouch framing.
 */

const KNOT_T = [0, 0.28, 0.55, 0.78, 1.0] as const;

export function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

export function lerpScalar(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smoothstepRange(edge0: number, edge1: number, x: number): number {
  if (edge1 === edge0) return x < edge0 ? 0 : 1;
  const u = clamp01((x - edge0) / (edge1 - edge0));
  return u * u * (3 - 2 * u);
}

/** Frame-rate independent exponential smoothing (matches THREE.MathUtils.damp). */
export function dampExp(current: number, target: number, lambda: number, dt: number): number {
  if (dt <= 0) return current;
  const alpha = 1 - Math.exp(-lambda * dt);
  return current + (target - current) * alpha;
}

/**
 * Computes a monotone-preserving Fritsch-Carlson tangent at knot i given neighbor slopes.
 * Guarantees C1 velocity continuity across knots with zero overshoot.
 */
function monotoneTangent(dPrev: number, dNext: number): number {
  if (dPrev === 0 || dNext === 0) return 0;
  if ((dPrev > 0 && dNext < 0) || (dPrev < 0 && dNext > 0)) return 0;
  // Harmonic mean preserves monotonicity and avoids sharp corners
  return (2 * dPrev * dNext) / (dPrev + dNext);
}

/**
 * C1-smooth monotone cubic Hermite interpolation across the 5 biomechanical crouch knots:
 *   t = 0.00 : Standing upright
 *   t = 0.28 : Controlled knee-drive descent / ascent
 *   t = 0.55 : Half-kneeling upright transition
 *   t = 0.78 : Half-kneeling forward weight shift
 *   t = 1.00 : Quadruped hands-and-knees crawl
 */
export function sampleSegSmooth(
  tRaw: number,
  v0: number,
  v1: number,
  v2: number,
  v3: number,
  v4: number,
): number {
  const t = clamp01(tRaw);
  if (t <= 0) return v0;
  if (t >= 1) return v4;

  const h0 = KNOT_T[1] - KNOT_T[0]; // 0.28
  const h1 = KNOT_T[2] - KNOT_T[1]; // 0.27
  const h2 = KNOT_T[3] - KNOT_T[2]; // 0.23
  const h3 = KNOT_T[4] - KNOT_T[3]; // 0.22

  const d0 = (v1 - v0) / h0;
  const d1 = (v2 - v1) / h1;
  const d2 = (v3 - v2) / h2;
  const d3 = (v4 - v3) / h3;

  // Endpoint tangents ease gently into rest states (0 and 1) without overshooting
  const m0 = d0 * 0.55;
  const m1 = monotoneTangent(d0, d1);
  const m2 = monotoneTangent(d1, d2);
  const m3 = monotoneTangent(d2, d3);
  const m4 = d3 * 0.55;

  let a: number;
  let b: number;
  let ma: number;
  let mb: number;
  let h: number;
  let u: number;

  if (t <= KNOT_T[1]) {
    a = v0;
    b = v1;
    ma = m0;
    mb = m1;
    h = h0;
    u = (t - KNOT_T[0]) / h;
  } else if (t <= KNOT_T[2]) {
    a = v1;
    b = v2;
    ma = m1;
    mb = m2;
    h = h1;
    u = (t - KNOT_T[1]) / h;
  } else if (t <= KNOT_T[3]) {
    a = v2;
    b = v3;
    ma = m2;
    mb = m3;
    h = h2;
    u = (t - KNOT_T[2]) / h;
  } else {
    a = v3;
    b = v4;
    ma = m3;
    mb = m4;
    h = h3;
    u = (t - KNOT_T[3]) / h;
  }

  const u2 = u * u;
  const u3 = u2 * u;
  const h00 = 2 * u3 - 3 * u2 + 1;
  const h10 = u3 - 2 * u2 + u;
  const h01 = -2 * u3 + 3 * u2;
  const h11 = u3 - u2;
  return h00 * a + h10 * h * ma + h01 * b + h11 * h * mb;
}

export interface PostureTransitionState {
  crouchWeight: number;
  coverHoldWeight: number;
  protectWeight: number;
  protectMoveBlend: number;
  crawlGaitBlend: number;
  crawlPhase: number;
  quakeBraceBlend: number;
  currentHipY: number;
}

export interface PostureTransitionInput {
  dt: number;
  wantCrouch: boolean;
  wantCoverHold: boolean;
  wantProtect: boolean;
  wantPush: boolean;
  wantTrapped: boolean;
  isRisingFromFloor: boolean;
  isMoving: boolean;
  smoothedSpeed: number;
  shakeIntensity: number;
  trappedHipY: number;
  riseHipY: number;
  actionHipY: number;
  poseTrappedWeight: number;
  posePushWeight: number;
}

export function createInitialPostureState(): PostureTransitionState {
  return {
    crouchWeight: 0,
    coverHoldWeight: 0,
    protectWeight: 0,
    protectMoveBlend: 0,
    crawlGaitBlend: 0,
    crawlPhase: 0,
    quakeBraceBlend: 0,
    currentHipY: 0.94,
  };
}

/**
 * Advances all posture transition weights and hip height continuously with zero hard snaps.
 * Mutates `state` in place for zero GC allocations in render loops.
 */
export function stepPostureTransitionState(
  state: PostureTransitionState,
  input: PostureTransitionInput,
): PostureTransitionState {
  const dt = Math.min(Math.max(input.dt, 0.001), 0.05);
  const shake = clamp01(input.shakeIntensity);

  // 1. Asymmetric smooth damping for Standing <-> Half-Kneel <-> Quadruped Crouch
  // Dropping down during an earthquake feels urgent yet fluid; standing back up has weight & drive.
  const targetCrouch = input.wantCrouch ? 1 : 0;
  const crouchLambda = input.wantCrouch
    ? 6.4 + shake * 2.2
    : input.isMoving
      ? 5.4
      : 4.4;
  state.crouchWeight = dampExp(state.crouchWeight, targetCrouch, crouchLambda, dt);
  if (targetCrouch === 0 && state.crouchWeight < 0.0015) state.crouchWeight = 0;
  if (targetCrouch === 1 && state.crouchWeight > 0.9985) state.crouchWeight = 1;

  // 2. Smooth Cover-Hold (under desk leg grip) and Protect-Head weights
  const coverTarget = input.wantCoverHold ? 1 : 0;
  state.coverHoldWeight = dampExp(
    state.coverHoldWeight,
    coverTarget,
    input.wantCoverHold ? 9.5 : 7.2,
    dt,
  );
  if (coverTarget === 0 && state.coverHoldWeight < 0.0015) state.coverHoldWeight = 0;
  if (coverTarget === 1 && state.coverHoldWeight > 0.9985) state.coverHoldWeight = 1;

  const protectTarget = input.wantProtect ? 1 : 0;
  state.protectWeight = dampExp(
    state.protectWeight,
    protectTarget,
    input.wantProtect ? 10.2 : 7.6,
    dt,
  );
  if (protectTarget === 0 && state.protectWeight < 0.0015) state.protectWeight = 0;
  if (protectTarget === 1 && state.protectWeight > 0.9985) state.protectWeight = 1;

  // 3. Smooth split between stationary protective squat vs moving protective hunch
  const moveFactor = clamp01((input.smoothedSpeed - 0.12) / 0.85);
  const targetProtectMove = input.isMoving ? moveFactor : 0;
  state.protectMoveBlend = dampExp(state.protectMoveBlend, targetProtectMove, 8.2, dt);

  // 4. Smooth under-desk crawling gait start/stop (eliminates instant freeze/pop on stop or E-press)
  const crawlActive =
    input.wantCrouch &&
    input.isMoving &&
    !input.wantCoverHold &&
    !input.wantProtect &&
    !input.wantPush;
  const crawlSpeedNorm = clamp01(input.smoothedSpeed / 1.45);
  const targetCrawlGait = crawlActive ? Math.max(0.28, crawlSpeedNorm) : 0;
  state.crawlGaitBlend = dampExp(
    state.crawlGaitBlend,
    targetCrawlGait,
    crawlActive ? 8.8 : 7.2,
    dt,
  );
  if (!crawlActive && state.crawlGaitBlend < 0.002) {
    state.crawlGaitBlend = 0;
  }

  // Advance crawl stride phase proportional to actual speed & taper smoothly as character stops
  if (state.crawlGaitBlend > 0.002 && state.crouchWeight > 0.2) {
    const cadence = (2.8 + Math.min(2.6, input.smoothedSpeed) * 2.15) * (0.28 + 0.72 * state.crawlGaitBlend);
    state.crawlPhase += dt * cadence;
  }

  // 5. Earthquake tremor bracing ramp (smooth on P-wave / S-wave surges)
  const targetBrace =
    !input.wantTrapped && !input.isRisingFromFloor && shake > 0.08
      ? clamp01((shake - 0.08) / 0.92)
      : 0;
  state.quakeBraceBlend = dampExp(state.quakeBraceBlend, targetBrace, 5.8, dt);

  // 6. Continuous weighted target hip height (zero boolean jumps!)
  const crouchHipCurve = sampleSegSmooth(state.crouchWeight, 0.94, 0.75, 0.55, 0.425, 0.365);
  const standProtectHipY = lerpScalar(0.47, 0.76, state.protectMoveBlend);
  const crawlProtectFactor = smoothstepRange(0.06, 0.48, state.crouchWeight);
  const protectTargetHipY = lerpScalar(standProtectHipY, 0.34, crawlProtectFactor);

  // Layer base crouch -> protect -> cover-hold -> push -> trapped/rise smoothly
  let hipTarget = crouchHipCurve;
  hipTarget = lerpScalar(hipTarget, protectTargetHipY, state.protectWeight);
  hipTarget = lerpScalar(hipTarget, 0.32, state.coverHoldWeight);
  if (input.posePushWeight > 0.001) {
    hipTarget = lerpScalar(hipTarget, input.actionHipY, clamp01(input.posePushWeight));
  }
  if (input.isRisingFromFloor) {
    hipTarget = input.riseHipY;
  } else if (input.poseTrappedWeight > 0.001) {
    hipTarget = lerpScalar(hipTarget, input.trappedHipY, clamp01(input.poseTrappedWeight));
  }

  const hipLambda = input.isRisingFromFloor
    ? 13.0
    : state.crouchWeight > 0.01 || state.coverHoldWeight > 0.01 || state.protectWeight > 0.01
      ? 11.5
      : 9.5;
  state.currentHipY = dampExp(state.currentHipY, hipTarget, hipLambda, dt);

  return state;
}

export interface UnderDeskQuakeBrace {
  pelvisRoll: number;
  pelvisYaw: number;
  spinePitch: number;
  chestPitch: number;
  chestRoll: number;
  headPitch: number;
  hipDrop: number;
  shoulderWiden: number;
}

export function createUnderDeskQuakeBrace(): UnderDeskQuakeBrace {
  return {
    pelvisRoll: 0,
    pelvisYaw: 0,
    spinePitch: 0,
    chestPitch: 0,
    chestRoll: 0,
    headPitch: 0,
    hipDrop: 0,
    shoulderWiden: 0,
  };
}

/**
 * Computes physically grounded tremor bracing while crouched, crawling under a desk,
 * holding a desk leg, or curling to protect the head during an earthquake.
 * Keeps head strictly tucked lower (never lifts head upward toward 0.74m desk underside).
 */
export function computeUnderDeskQuakeBrace(
  timeSec: number,
  quakeBraceBlend: number,
  crouchWeight: number,
  coverHoldWeight: number,
  protectWeight: number,
  out: UnderDeskQuakeBrace = createUnderDeskQuakeBrace(),
): UnderDeskQuakeBrace {
  const b = clamp01(quakeBraceBlend);
  const lowPosture = clamp01(Math.max(crouchWeight, coverHoldWeight, protectWeight));
  const amp = b * lowPosture;

  if (amp <= 0.001) {
    out.pelvisRoll = 0;
    out.pelvisYaw = 0;
    out.spinePitch = 0;
    out.chestPitch = 0;
    out.chestRoll = 0;
    out.headPitch = 0;
    out.hipDrop = 0;
    out.shoulderWiden = 0;
    return out;
  }

  // Gripping a sturdy desk leg stabilizes lateral sway significantly (~60% reduction)
  const holdStability = 1 - 0.6 * clamp01(coverHoldWeight);
  const wavePrimary = Math.sin(timeSec * 12.6) * 0.65 + Math.sin(timeSec * 19.3 + 1.1) * 0.35;
  const waveCounter = Math.cos(timeSec * 9.8 + 0.4);
  const joltEnvelope = 0.55 + 0.45 * Math.sin(timeSec * 4.2);

  out.pelvisRoll = wavePrimary * 0.048 * amp * holdStability;
  out.pelvisYaw = waveCounter * 0.032 * amp * holdStability;
  // Defensive downward tuck so torso & head stay even lower beneath the 0.74m tabletop
  out.spinePitch = -0.055 * amp * joltEnvelope;
  out.chestPitch = -0.042 * amp * joltEnvelope;
  out.chestRoll = -wavePrimary * 0.038 * amp * holdStability;
  // Head tucks slightly downward (never upward)
  out.headPitch = -0.095 * amp * (0.65 + 0.35 * Math.abs(wavePrimary));
  // Lower center of gravity 0..2.2cm into the floor during heavy shaking
  out.hipDrop = 0.022 * amp * joltEnvelope;
  // Widen supporting elbows slightly for stability while crawling through tremors
  out.shoulderWiden = 0.065 * amp * (1 - clamp01(coverHoldWeight)) * (1 - clamp01(protectWeight));

  return out;
}

/**
 * Estimates peak crown height (m) of the crouched/crawling/cover character to verify
 * safe clearance beneath standard 0.74m office/classroom/dining desks.
 */
export function estimateCrouchedHeadClearanceY(
  hipY: number,
  pelvisPitch: number,
  headPitchDelta: number,
): number {
  // At horizontal crawl (pelvisPitch = -1.56 rad), torso projects almost horizontally,
  // putting shoulder/crown roughly hipY + 0.23m - defensive tuck.
  const uprightFactor = clamp01(1 - Math.abs(pelvisPitch) / 1.56);
  const tuckRelief = Math.max(0, -headPitchDelta) * 0.18;
  return hipY + 0.23 + uprightFactor * 0.58 - tuckRelief;
}

export interface SmoothCameraCrouchParams {
  shoulderYOffset: number;
  baseDist: number;
  sideOffset: number;
  heightLift: number;
  minSafeDist: number;
  lookRightOffset: number;
  lookYOffset: number;
}

export function createSmoothCameraCrouchParams(): SmoothCameraCrouchParams {
  return {
    shoulderYOffset: 1.48,
    baseDist: 3.05,
    sideOffset: 0.38,
    heightLift: 0.28,
    minSafeDist: 1.08,
    lookRightOffset: 0.28,
    lookYOffset: 0,
  };
}

/**
 * Continuous 3P camera crouch & under-desk cover framing parameters.
 * Eliminates the single-frame 0.76m shoulder & distance snap when toggling crouch or cover-hold.
 */
export function computeSmoothCameraCrouchParams(
  crouchBlendRaw: number,
  coverBlendRaw: number,
  isPortrait: boolean,
  childCamLift = 1,
  out: SmoothCameraCrouchParams = createSmoothCameraCrouchParams(),
): SmoothCameraCrouchParams {
  const c = clamp01(crouchBlendRaw);
  const cv = clamp01(coverBlendRaw);

  // Use smoothstep on the camera crouch curve for subtle ease-in/out follow feel
  const cs = c * c * (3 - 2 * c);
  const cvs = cv * cv * (3 - 2 * cv);

  const crouchShoulder = lerpScalar(0.72, 0.62, cvs);
  out.shoulderYOffset = lerpScalar(1.48, crouchShoulder, cs) * childCamLift;

  const standDist = isPortrait ? 3.55 : 3.05;
  const crouchDist = lerpScalar(isPortrait ? 2.48 : 2.18, isPortrait ? 2.24 : 1.96, cvs);
  out.baseDist = lerpScalar(standDist, crouchDist, cs);

  const crouchSide = lerpScalar(0.22, 0.16, cvs);
  out.sideOffset = isPortrait ? 0.0 : lerpScalar(0.38, crouchSide, cs);

  const standLift = isPortrait ? 0.46 : 0.28;
  const crouchLift = lerpScalar(isPortrait ? 0.28 : 0.20, isPortrait ? 0.22 : 0.15, cvs);
  out.heightLift = lerpScalar(standLift, crouchLift, cs);

  out.minSafeDist = lerpScalar(1.08, lerpScalar(0.90, 0.82, cvs), cs);
  out.lookRightOffset = isPortrait ? 0.0 : lerpScalar(0.28, lerpScalar(0.16, 0.12, cvs), cs);
  out.lookYOffset = isPortrait
    ? lerpScalar(-0.16, lerpScalar(-0.10, -0.08, cvs), cs)
    : lerpScalar(0.0, -0.04, cvs * cs);

  return out;
}
