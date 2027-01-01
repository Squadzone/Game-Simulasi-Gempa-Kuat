export type ActionPose =
  | 'push_door'
  | 'turn_valve'
  | 'flip_switch'
  | 'pull_lever'
  | 'turn_knob'
  | 'spray_apar'
  | 'help_npc'
  | 'use_medkit'
  | 'pickup_low';

export interface Vec3Euler {
  x: number;
  y: number;
  z: number;
}

export interface ActionPoseOutput {
  hipY: number;
  pelvisPitch: number;
  pelvisYaw: number;
  pelvisRoll: number;
  spine: Vec3Euler;
  chest: Vec3Euler;
  neck: Vec3Euler;
  head: Vec3Euler;
  leftShoulder: Vec3Euler;
  leftElbow: number;
  rightShoulder: Vec3Euler;
  rightElbow: number;
  leftHip: Vec3Euler;
  leftKnee: number;
  rightHip: Vec3Euler;
  rightKnee: number;
  leftAnkleOverride?: number;
  rightAnkleOverride?: number;
  ankleOverrideBlend: number;
}

export interface ActionPoseInput {
  pose: ActionPose;
  /** Continuous oscillation clock in cycles (e.g., totalTime * 2.1). */
  breachPulse: number;
  /** Optional interaction progress [0..1] when holding F on an interactive node. */
  progress?: number;
}

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

const smoothstep = (edge0: number, edge1: number, x: number): number => {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
};

/**
 * Pure biomechanical keyframes for the 8 interactive emergency actions.
 *
 * Coordinate conventions (Three.js Euler 'XYZ', character faces -Z, +Y up, +X right):
 * - Shoulder: +X raises arm forward (-Z); Z swings horizontally (left -Z outward, right +Z outward).
 *   IMPORTANT: when arm is raised near horizontal (x ≈ 1.57), keep y = 0 unless intentional axial
 *   twist is desired, because Ry rotates the elbow hinge axis sideways in 'XYZ' order.
 * - Elbow: +X bends forearm forward/upward (range [0, 2.45]).
 * - Hip: +X swings thigh forward (-Z), -X swings backward (+Z); leftHip -Z outward, rightHip +Z outward.
 * - Knee: -X bends shin backward (+Z) (range [-2.35, 0]).
 * - Neck/Head X: +X looks UP (chin up), -X looks DOWN (chin down).
 * - pelvisPitch: negative leans torso forward cleanly from the hips with a neutral spine.
 */
export function computeActionPose(input: ActionPoseInput): ActionPoseOutput {
  const { pose, breachPulse } = input;
  const cycle = breachPulse * Math.PI * 2;
  const hasProgress = typeof input.progress === 'number' && Number.isFinite(input.progress);
  const phase01 = hasProgress
    ? clamp01(input.progress!)
    : ((breachPulse * 0.55) % 1 + 1) % 1;

  if (pose === 'flip_switch') {
    // Arc-flash safety stance: stand slightly angled off-center to the left of the panel,
    // neutral spine, right arm executes: reach (0..0.30) -> contact pause (0.30..0.52)
    // -> decisive downward snap (0.52..0.76) -> confirm hold (0.76..1.0).
    const reach = smoothstep(0.0, 0.30, phase01);
    const snap = smoothstep(0.52, 0.76, phase01);
    const shoulderX = lerp(lerp(0.88, 1.66, reach), 1.18, snap);
    const elbowX = lerp(lerp(0.92, 0.30, reach), 0.74, snap);
    const bodyDip = snap * 0.04;
    // Brief gaze aversion right as the breaker snaps down
    const avert = Math.sin(smoothstep(0.50, 0.80, phase01) * Math.PI) * 0.14;

    return {
      hipY: 0.93 - bodyDip,
      pelvisPitch: -0.05 - snap * 0.03,
      pelvisYaw: -0.28,
      pelvisRoll: 0,
      spine: { x: -0.04 - snap * 0.03, y: 0.06, z: 0 },
      chest: { x: -0.02, y: 0.10 - snap * 0.06, z: 0 },
      neck: { x: lerp(0.04, -0.08, snap), y: 0.14 + avert, z: 0 },
      head: { x: lerp(0.02, -0.10, snap), y: 0.08 + avert * 0.6, z: 0 },
      leftShoulder: { x: 0.14, y: 0, z: -0.18 },
      leftElbow: 0.42,
      rightShoulder: { x: shoulderX, y: 0, z: 0.08 },
      rightElbow: elbowX,
      leftHip: { x: 0.18 + snap * 0.04, y: -0.06, z: -0.10 },
      leftKnee: -0.22 - snap * 0.08,
      rightHip: { x: -0.16, y: 0.08, z: 0.10 },
      rightKnee: -0.16 - snap * 0.08,
      ankleOverrideBlend: 0,
    };
  }

  if (pose === 'pull_lever') {
    // Square braced stance: reach high -> grip pause -> firm downward pull driven by hips/legs
    // and right lat/elbow (NO backward hyperextension past vertical!).
    const reach = smoothstep(0.0, 0.28, phase01);
    const pull = smoothstep(0.42, 0.84, phase01);
    const shoulderX = lerp(lerp(1.05, 1.98, reach), 1.02, pull);
    const elbowX = lerp(lerp(0.75, 0.22, reach), 1.44, pull);

    return {
      hipY: 0.90 - pull * 0.10,
      pelvisPitch: lerp(-0.08, -0.18, pull),
      pelvisYaw: -0.10,
      pelvisRoll: 0,
      spine: { x: lerp(-0.06, -0.04, pull), y: -0.06 + pull * 0.10, z: 0 },
      chest: { x: lerp(-0.02, 0.04, pull), y: -0.04 + pull * 0.08, z: 0 },
      neck: { x: lerp(0.14, -0.10, pull), y: 0.08, z: 0 },
      head: { x: lerp(0.08, -0.08, pull), y: 0.04, z: 0 },
      leftShoulder: { x: 0.34 - pull * 0.08, y: 0, z: -0.24 },
      leftElbow: 0.56 + pull * 0.16,
      rightShoulder: { x: shoulderX, y: 0, z: 0.08 },
      rightElbow: elbowX,
      leftHip: { x: 0.34 + pull * 0.12, y: -0.06, z: -0.12 },
      leftKnee: -0.44 - pull * 0.22,
      rightHip: { x: -0.14 + pull * 0.10, y: 0.06, z: 0.12 },
      rightKnee: -0.32 - pull * 0.24,
      ankleOverrideBlend: 0,
    };
  }

  if (pose === 'turn_valve') {
    // Two-handed opposing rim grip (9 & 3 o'clock) turning industrial handwheel in a TRUE
    // vertical plane using X + Z (sy = 0 so elbows stay natural!), driven by torso torque.
    const wheelS = Math.sin(cycle * 0.92);
    const wheelC = Math.cos(cycle * 0.92);

    return {
      hipY: 0.87,
      pelvisPitch: -0.14,
      pelvisYaw: -wheelS * 0.08,
      pelvisRoll: 0,
      spine: { x: -0.06, y: -wheelS * 0.10, z: -wheelC * 0.04 },
      chest: { x: -0.04, y: -wheelS * 0.12, z: -wheelC * 0.04 },
      neck: { x: -0.06, y: wheelS * 0.14, z: 0 },
      head: { x: -0.04, y: wheelS * 0.08, z: 0 },
      leftShoulder: {
        x: 1.50 + wheelS * 0.26,
        y: 0,
        z: -0.22 + wheelC * 0.14,
      },
      leftElbow: 0.72 - wheelS * 0.18,
      rightShoulder: {
        x: 1.50 - wheelS * 0.26,
        y: 0,
        z: 0.22 - wheelC * 0.14,
      },
      rightElbow: 0.72 + wheelS * 0.18,
      leftHip: { x: 0.30, y: -0.08, z: -0.12 },
      leftKnee: -0.38,
      rightHip: { x: -0.20, y: 0.08, z: 0.12 },
      rightKnee: -0.26,
      ankleOverrideBlend: 0,
    };
  }

  if (pose === 'turn_knob') {
    // Lean slightly over stove counter, gaze clearly DOWN at knob, left hand braces counter edge,
    // right forearm steady (NO arm swirling) performing crisp push-in + subtle axial wrist twist.
    const press = smoothstep(0.08, 0.32, phase01);
    const twist = smoothstep(0.32, 0.82, phase01);
    const pushOffset = press * 0.08 + Math.sin(cycle * 0.6) * 0.015;

    return {
      hipY: 0.89,
      pelvisPitch: -0.18,
      pelvisYaw: -0.06,
      pelvisRoll: 0,
      spine: { x: -0.08, y: -0.04, z: 0 },
      chest: { x: -0.04, y: -0.06, z: 0 },
      neck: { x: -0.20, y: 0.04, z: 0 },
      head: { x: -0.18, y: 0.02, z: 0 },
      leftShoulder: { x: 0.74, y: 0, z: -0.14 },
      leftElbow: 0.80,
      rightShoulder: { x: 1.06 + pushOffset, y: lerp(0, 0.24, twist), z: 0.06 },
      rightElbow: 0.86 - press * 0.12,
      leftHip: { x: 0.30, y: -0.05, z: -0.08 },
      leftKnee: -0.34,
      rightHip: { x: 0.06, y: 0.05, z: 0.08 },
      rightKnee: -0.22,
      ankleOverrideBlend: 0,
    };
  }

  if (pose === 'use_medkit') {
    // Smooth, responsive 3-stage P3K first-aid sequence:
    // 1) Ergonomic kneel & flip kit latch open (0.00..0.24)
    // 2) Steady left-hand cradle + circular two-pass bandage wrap (0.24..0.74)
    // 3) Gentle palm seal press & smooth knee rise back to ready stance (0.74..1.00)
    const lower = hasProgress ? smoothstep(0.0, 0.24, phase01) : 1;
    const rise = hasProgress ? smoothstep(0.75, 1.0, phase01) : 0;
    const kneel = lower * (1 - rise);
    const latchOpen = hasProgress
      ? smoothstep(0.08, 0.20, phase01) * (1 - smoothstep(0.20, 0.32, phase01))
      : 0;
    const wrapBand = hasProgress
      ? smoothstep(0.20, 0.31, phase01) * (1 - smoothstep(0.69, 0.80, phase01))
      : 1;
    const wrapOsc = hasProgress
      ? Math.sin(clamp01((phase01 - 0.20) / 0.54) * Math.PI * 4)
      : Math.sin(cycle * 0.96);
    const sealPress = hasProgress
      ? Math.sin(clamp01((phase01 - 0.65) / 0.16) * Math.PI) * 0.58
      : 0;
    const wrap = wrapOsc * wrapBand;
    const breathe = Math.sin(cycle * 1.15) * 0.014 * kneel;

    return {
      hipY: lerp(0.88, 0.54, kneel) + rise * 0.025 - sealPress * 0.022,
      pelvisPitch: lerp(-0.10, -0.26, kneel) - sealPress * 0.04,
      pelvisYaw: lerp(0, -0.07, kneel) + breathe * 1.4,
      pelvisRoll: -0.02 * kneel + breathe,
      spine: {
        x: lerp(-0.04, -0.10, kneel) - sealPress * 0.025,
        y: lerp(0, -0.04, kneel) + wrap * 0.02,
        z: 0,
      },
      chest: {
        x: lerp(-0.02, -0.06, kneel),
        y: lerp(0, -0.04, kneel) + wrap * 0.045,
        z: 0,
      },
      neck: { x: lerp(-0.08, -0.24, kneel), y: 0.04 * kneel + wrap * 0.025, z: 0 },
      head: { x: lerp(-0.04, -0.19, kneel), y: 0.03 * kneel + wrap * 0.025, z: 0 },
      // Left forearm supports & steadies kit / wounded limb near chest-waist height
      leftShoulder: {
        x: lerp(0.78, 1.14, kneel) + sealPress * 0.06 - latchOpen * 0.05,
        y: 0,
        z: lerp(-0.18, -0.21, kneel),
      },
      leftElbow: lerp(0.96, 1.26, kneel) + sealPress * 0.08,
      // Right hand lifts latch, wraps dressing cleanly around limb, then presses seal
      rightShoulder: {
        x: lerp(0.84, 1.20, kneel) + latchOpen * 0.14 + wrap * 0.20 + sealPress * 0.09,
        y: 0,
        z: lerp(0.18, 0.09, kneel) - wrap * 0.12,
      },
      rightElbow: lerp(0.86, 1.18, kneel) - latchOpen * 0.12 - wrap * 0.34 - sealPress * 0.10,
      leftHip: { x: lerp(0.38, 1.28, kneel), y: -0.08 * kneel, z: -0.12 * kneel },
      leftKnee: lerp(-0.46, -1.48, kneel),
      rightHip: { x: lerp(0.12, 0.44, kneel), y: 0.08 * kneel, z: 0.12 * kneel },
      rightKnee: lerp(-0.28, -1.34, kneel),
      leftAnkleOverride: lerp(0.04, 0.20, kneel),
      rightAnkleOverride: lerp(-0.08, -0.48, kneel),
      ankleOverrideBlend: lerp(0.15, 0.84, kneel),
    };
  }

  if (pose === 'help_npc') {
    // Grounded half-kneeling rescue & calm reassurance beside survivor:
    // - With progress [0..1]: lower (0..0.25) -> steady bilateral shoulder reassurance (0.25..0.72) -> lift up (0.72..1.0)
    // - Without progress: calm grounded half-kneel with gentle breathing reassurance cadence (no erratic waving).
    const cue = 0.5 - 0.5 * Math.cos(cycle * 0.58);
    const lower = hasProgress ? smoothstep(0.0, 0.25, phase01) : 1;
    const assistUp = hasProgress ? smoothstep(0.72, 1.0, phase01) : 0;
    const kneel = lower * (1 - assistUp);
    const steadyPulse = hasProgress
      ? Math.sin(clamp01((phase01 - 0.22) / 0.50) * Math.PI * 2) * 0.5 + 0.5
      : cue;
    const support = steadyPulse * kneel;
    const calmPat = hasProgress ? Math.sin(clamp01((phase01 - 0.26) / 0.44) * Math.PI * 3) * 0.045 * kneel : 0;

    return {
      hipY: lerp(0.85, 0.50, kneel) + support * 0.032 + assistUp * 0.02,
      pelvisPitch: lerp(-0.10, -0.22, kneel),
      pelvisYaw: lerp(-0.04, -0.11, kneel),
      pelvisRoll: -0.025 * kneel,
      spine: { x: lerp(-0.04, -0.08, kneel), y: lerp(-0.02, -0.07, kneel), z: 0 },
      chest: { x: lerp(-0.02, -0.04, kneel), y: lerp(-0.02, -0.06, kneel) + calmPat * 0.35, z: 0 },
      neck: { x: lerp(-0.04, -0.16, kneel), y: lerp(0.02, 0.08, kneel), z: 0 },
      head: { x: lerp(-0.02, -0.12, kneel), y: lerp(0.01, 0.05, kneel), z: 0 },
      leftShoulder: {
        x: lerp(0.76, 1.24, kneel) + support * 0.08,
        y: 0,
        z: lerp(-0.16, -0.22, kneel),
      },
      leftElbow: lerp(0.98, 0.88, kneel) - support * 0.08,
      rightShoulder: {
        x: lerp(0.72, 1.19, kneel) + support * 0.09 + calmPat,
        y: 0,
        z: lerp(0.16, 0.20, kneel),
      },
      rightElbow: lerp(0.94, 0.84, kneel) - support * 0.06 - calmPat * 0.8,
      leftHip: { x: lerp(0.32, 1.32, kneel), y: -0.08 * kneel, z: -0.14 * kneel },
      leftKnee: lerp(-0.38, -1.52, kneel),
      rightHip: { x: lerp(-0.04, 0.20, kneel), y: 0.08 * kneel, z: 0.14 * kneel },
      rightKnee: lerp(-0.26, -1.24, kneel),
      leftAnkleOverride: lerp(0.02, 0.18, kneel),
      rightAnkleOverride: lerp(-0.08, -0.56, kneel),
      ankleOverrideBlend: lerp(0.10, 0.85, kneel),
    };
  }

  if (pose === 'pickup_low') {
    // Safe ergonomic squat pickup: wide slightly staggered stance, neutral flat back hinged from
    // pelvis (never rounded!), head looks DOWN at object on reach then levels up during leg lift.
    const lift = hasProgress
      ? smoothstep(0.32, 0.92, phase01)
      : 0.5 - 0.5 * Math.cos(cycle * 0.55);

    return {
      hipY: lerp(0.48, 0.78, lift),
      pelvisPitch: lerp(-0.44, -0.12, lift),
      pelvisYaw: 0,
      pelvisRoll: 0,
      spine: { x: lerp(-0.10, -0.04, lift), y: 0, z: 0 },
      chest: { x: 0.04, y: 0, z: 0 },
      neck: { x: lerp(-0.22, -0.02, lift), y: 0, z: 0 },
      head: { x: lerp(-0.16, 0.0, lift), y: 0, z: 0 },
      leftShoulder: { x: lerp(0.92, 0.68, lift), y: 0, z: -0.10 },
      leftElbow: lerp(0.26, 1.04, lift),
      rightShoulder: { x: lerp(0.92, 0.68, lift), y: 0, z: 0.10 },
      rightElbow: lerp(0.26, 1.04, lift),
      leftHip: { x: lerp(1.42, 0.68, lift), y: -0.12, z: -0.20 },
      leftKnee: lerp(-1.62, -0.82, lift),
      rightHip: { x: lerp(1.30, 0.56, lift), y: 0.12, z: 0.20 },
      rightKnee: lerp(-1.48, -0.68, lift),
      leftAnkleOverride: lerp(0.28, 0.08, lift),
      rightAnkleOverride: lerp(0.24, 0.06, lift),
      ankleOverrideBlend: lerp(0.85, 0.25, lift),
    };
  }

  if (pose === 'spray_apar') {
    // PASS technique: low bladed staggered athletic stance, right hand holds carry/squeeze handle
    // snug near right hip, left hand aims nozzle LOW at base of fire, smooth ~45° horizontal sweep
    // driven from core/shoulders (spine.y + chest.y) + true Rz (sy = 0), head locked on fire base.
    const sweep = Math.sin(cycle * 0.95);

    return {
      hipY: 0.80,
      pelvisPitch: -0.12,
      pelvisYaw: 0.18,
      pelvisRoll: 0,
      spine: { x: -0.06, y: 0.14 + sweep * 0.12, z: 0 },
      chest: { x: -0.04, y: 0.12 + sweep * 0.14, z: 0 },
      neck: { x: -0.08, y: -0.16 - sweep * 0.14, z: 0 },
      head: { x: -0.06, y: -0.10 - sweep * 0.10, z: 0 },
      rightShoulder: { x: 0.64, y: 0, z: 0.14 },
      rightElbow: 1.32,
      leftShoulder: { x: 1.04, y: 0, z: -0.06 + sweep * 0.24 },
      leftElbow: 0.56,
      leftHip: { x: 0.44, y: -0.10, z: -0.14 },
      leftKnee: -0.52,
      rightHip: { x: -0.30, y: 0.10, z: 0.14 },
      rightKnee: -0.28,
      ankleOverrideBlend: 0,
    };
  }

  // push_door: athletic staggered lunge pushing jammed door straight ahead at chest height.
  // Counteract negative torso lean (pelvis+spine+chest ≈ -0.32..-0.40) so worldArmPitch stays
  // near horizontal chest level (≈ 1.50..1.56 rad), coil elbows (0.68) -> drive firm (0.28),
  // keep eyes level on the door, and brace back foot on ball of foot.
  const drive = 0.5 - 0.5 * Math.cos(cycle * 0.85);

  return {
    hipY: 0.85 - drive * 0.04,
    pelvisPitch: -0.22 - drive * 0.08,
    pelvisYaw: -0.04,
    pelvisRoll: 0,
    spine: { x: -0.06, y: 0.02, z: 0 },
    chest: { x: -0.04, y: 0.04, z: 0 },
    neck: { x: 0.24 + drive * 0.08, y: -0.04, z: 0 },
    head: { x: 0.06, y: -0.02, z: 0 },
    leftShoulder: { x: 1.82 + drive * 0.14, y: 0, z: -0.14 },
    leftElbow: 0.68 - drive * 0.40,
    rightShoulder: { x: 1.82 + drive * 0.14, y: 0, z: 0.14 },
    rightElbow: 0.68 - drive * 0.40,
    leftHip: { x: 0.54 + drive * 0.08, y: 0, z: -0.09 },
    leftKnee: -0.62 - drive * 0.10,
    rightHip: { x: -0.44 - drive * 0.08, y: 0, z: 0.09 },
    rightKnee: -0.14 + drive * 0.04,
    leftAnkleOverride: 0.12,
    rightAnkleOverride: -0.24,
    ankleOverrideBlend: 0.65,
  };
}

export interface JumpArcPoseInput {
  /** Normalized jump arc progress in [0..1]: 0=takeoff, 0.5=apex hurdle tuck, 1=landing reach. */
  jumpPhase: number;
  /** Touchdown cushion progress in [0..1]: 1 right at impact, decays smoothly to 0. */
  landingRecovery: number;
}

export interface JumpArcPoseOutput {
  spinePitch: number;
  chestPitch: number;
  neckPitch: number;
  headPitch: number;
  leftHipX: number;
  rightHipX: number;
  leftKneeX: number;
  rightKneeX: number;
  leftShoulder: Vec3Euler;
  rightShoulder: Vec3Euler;
  leftElbow: number;
  rightElbow: number;
  leftAnkle: number;
  rightAnkle: number;
  landingWeight: number;
  landingHipDrop: number;
  landingSpinePitch: number;
  landingHipX: number;
  landingKneeX: number;
}

/**
 * Pure phased jump/vault pose helper for clearing small obstacles smoothly.
 * Keeps anatomical joint limits (elbows >= 0.1, knees <= 0) across the full arc.
 */
export function computeJumpArcPose(input: JumpArcPoseInput): JumpArcPoseOutput {
  const phase = Number.isFinite(input.jumpPhase) ? clamp01(input.jumpPhase) : 0.5;
  const recovery = Number.isFinite(input.landingRecovery) ? clamp01(input.landingRecovery) : 0;

  // Segment blend weights: takeoff (0 -> 0.28), apex hurdle tuck (0.28 -> 0.68), landing brace (0.68 -> 1)
  const toApex = smoothstep(0.06, 0.42, phase);
  const toLand = smoothstep(0.58, 0.96, phase);

  // Takeoff -> Apex -> Land interpolation
  const spinePitch = lerp(lerp(-0.18, -0.30, toApex), -0.14, toLand);
  const chestPitch = lerp(lerp(-0.08, -0.12, toApex), -0.06, toLand);
  const neckPitch = lerp(lerp(0.14, 0.22, toApex), 0.10, toLand);
  const headPitch = lerp(lerp(0.02, 0.06, toApex), 0.02, toLand);

  // Staggered hurdle tuck clears low rubble/thresholds cleanly without static mid-air freezing
  const leftHipX = lerp(lerp(0.76, 1.18, toApex), 0.56, toLand);
  const rightHipX = lerp(lerp(-0.22, 0.64, toApex), 0.34, toLand);
  const leftKneeX = lerp(lerp(-0.88, -1.78, toApex), -0.74, toLand);
  const rightKneeX = lerp(lerp(-0.42, -1.32, toApex), -0.58, toLand);

  // Driving arm swing on takeoff -> wide counter-balance at apex -> bracing forward-out on landing
  const leftShoulder: Vec3Euler = {
    x: lerp(lerp(1.48, 1.12, toApex), 0.72, toLand),
    y: lerp(lerp(-0.10, -0.18, toApex), -0.12, toLand),
    z: lerp(lerp(-0.24, -0.58, toApex), -0.44, toLand),
  };
  const rightShoulder: Vec3Euler = {
    x: lerp(lerp(0.92, 0.84, toApex), 0.68, toLand),
    y: lerp(lerp(0.10, 0.18, toApex), 0.12, toLand),
    z: lerp(lerp(0.28, 0.62, toApex), 0.44, toLand),
  };
  const leftElbow = lerp(lerp(0.72, 1.05, toApex), 0.68, toLand);
  const rightElbow = lerp(lerp(0.84, 1.08, toApex), 0.68, toLand);

  // Pointed toes during takeoff/apex transitioning to dorsiflexed landing readiness
  const leftAnkle = lerp(lerp(-0.48, -0.36, toApex), 0.14, toLand);
  const rightAnkle = lerp(lerp(-0.56, -0.42, toApex), 0.12, toLand);

  // Soft eased landing squat cushion
  const landingWeight = Math.sin(recovery * Math.PI) * 0.62;
  const landingHipDrop = Math.sin(recovery * Math.PI) * 0.12;
  const landingSpinePitch = -0.20;
  const landingHipX = 0.46;
  const landingKneeX = -0.82;

  return {
    spinePitch,
    chestPitch,
    neckPitch,
    headPitch,
    leftHipX,
    rightHipX,
    leftKneeX,
    rightKneeX,
    leftShoulder,
    rightShoulder,
    leftElbow,
    rightElbow,
    leftAnkle,
    rightAnkle,
    landingWeight,
    landingHipDrop,
    landingSpinePitch,
    landingHipX,
    landingKneeX,
  };
}

