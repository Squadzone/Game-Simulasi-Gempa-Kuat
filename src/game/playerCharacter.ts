import * as THREE from 'three';
import type { OfficeMaterials } from './sceneBuilders';
import {
  ROCKETBOX_CHILD_URLS,
  ROCKETBOX_NPC_URLS,
  ROCKETBOX_PLAYER_URL,
  loadRocketboxCharacter,
  type DriverJoints,
  type RocketboxCharacterInstance,
} from './rocketboxLoader';

import {
  computeActionPose,
  computeJumpArcPose,
  type ActionPose,
} from './actionPoses';
import {
  computeUnderDeskQuakeBrace,
  createInitialPostureState,
  createUnderDeskQuakeBrace,
  sampleSegSmooth,
  smoothstepRange,
  stepPostureTransitionState,
} from './crouchPoseBlending';
import { computeDynamicLocomotionPlan } from './npcCrowdMotion';
export type { ActionPose } from './actionPoses';

export type LocomotionState = 'idle' | 'walk' | 'run' | 'limp';
export type EvacuationPose =
  | 'none'
  | 'crouch'
  | 'cover_hold'
  | 'protect_head'
  | 'push_door';

export type TrappedPose =
  | 'none'
  | 'injured_sit'
  | 'crouch_cover'
  | 'crawl_injured'
  | 'point_lift'
  | 'seated_work';

export interface CharacterUpdateInput {
  dt: number;
  speed: number;
  isMoving: boolean;
  isAirborne?: boolean;
  /** Optional normalized jump arc progress [0..1] (0=takeoff, 0.5=apex hurdle tuck, 1=landing brace). */
  jumpPhase?: number;
  stumbling: boolean;
  isInjured?: boolean;
  /** True when the character is actively escorting/evacuating rescued survivors. */
  isEscorting?: boolean;
  isCrouching: boolean;
  inShelter: boolean;
  isHoldingOn: boolean;
  isProtectingHead: boolean;
  isPushingDoor: boolean;
  actionPose?: ActionPose;
  actionProgress?: number; // 0..1 progress while holding F on an interactive node
  breachPulse: number; // 0..1 rhythmic heave/cycle while holding F
  shakeIntensity: number;
  trappedPose?: TrappedPose;
  /** Optional 0..1 evacuation urgency for snappier sprint transitions, forward lean & alert glances. */
  urgency?: number;
  /** Optional signed yaw velocity (rad/s) for natural banking into turns. */
  turnRate?: number;
  /** Optional terrain slope grade (>0 uphill, <0 downhill) for uphill lean & cadence scaling. */
  slopeGrade?: number;
}

export interface CharacterRig {
  root: THREE.Group;
  hips: THREE.Group;
  spine: THREE.Group;
  chest: THREE.Group;
  neck: THREE.Group;
  head: THREE.Group;
  leftShoulder: THREE.Group;
  leftElbow: THREE.Group;
  rightShoulder: THREE.Group;
  rightElbow: THREE.Group;
  leftHip: THREE.Group;
  leftKnee: THREE.Group;
  rightHip: THREE.Group;
  rightKnee: THREE.Group;
  update: (input: CharacterUpdateInput) => void;
  setVisible: (visible: boolean) => void;
  ensureLoaded: () => void;
  isModelLoaded: () => boolean;
  reset: () => void;
  dispose: () => void;
}

// Pre-allocated math helpers so the render loop allocates zero objects
const _targetEuler = new THREE.Euler();
const _targetQuat = new THREE.Quaternion();

function makeQuat(x: number, y: number, z: number): THREE.Quaternion {
  _targetEuler.set(x, y, z, 'XYZ');
  return _targetQuat.setFromEuler(_targetEuler);
}

/**
 * Helper to create smooth procedural AnimationClip tracks for base locomotion
 * so AnimationMixer handles real fadeOut(0.3)/fadeIn(0.3) crossfading.
 */
function buildLocomotionClips(): Record<LocomotionState, THREE.AnimationClip> {
  const q = (x: number, y: number, z: number) => {
    const e = new THREE.Euler(x, y, z, 'XYZ');
    const qt = new THREE.Quaternion().setFromEuler(e);
    return [qt.x, qt.y, qt.z, qt.w];
  };

  // IDLE: subtle breathing chest rise & relaxed arms hanging naturally OUTSIDE torso
  const idle = new THREE.AnimationClip('idle', 2.6, [
    new THREE.VectorKeyframeTrack('hips.position', [0, 1.3, 2.6], [0, 0.94, 0, 0, 0.952, 0, 0, 0.94, 0]),
    new THREE.QuaternionKeyframeTrack('spine.quaternion', [0, 1.3, 2.6], [...q(0.02, 0, 0), ...q(-0.02, 0, 0), ...q(0.02, 0, 0)]),
    // Left arm (-X): negative Z swings OUTWARD away from torso. Right arm (+X): positive Z swings OUTWARD.
    new THREE.QuaternionKeyframeTrack('leftShoulder.quaternion', [0, 1.3, 2.6], [...q(0.04, 0, -0.09), ...q(0.02, 0, -0.115), ...q(0.04, 0, -0.09)]),
    new THREE.QuaternionKeyframeTrack('rightShoulder.quaternion', [0, 1.3, 2.6], [...q(0.04, 0, 0.09), ...q(0.02, 0, 0.115), ...q(0.04, 0, 0.09)]),
    // Forward gentle elbow flex (+X bends forearm forward toward -Z)
    new THREE.QuaternionKeyframeTrack('leftElbow.quaternion', [0, 1.3, 2.6], [...q(0.18, 0, 0), ...q(0.14, 0, 0), ...q(0.18, 0, 0)]),
    new THREE.QuaternionKeyframeTrack('rightElbow.quaternion', [0, 1.3, 2.6], [...q(0.18, 0, 0), ...q(0.14, 0, 0), ...q(0.18, 0, 0)]),
    // Subtle standing weight-shift micro-motion prevents Three.js PropertyMixer from skipping leg updates after crouch/jump overrides
    new THREE.QuaternionKeyframeTrack('leftHip.quaternion', [0, 1.3, 2.6], [...q(0.02, 0, -0.025), ...q(0.012, 0, -0.028), ...q(0.02, 0, -0.025)]),
    new THREE.QuaternionKeyframeTrack('rightHip.quaternion', [0, 1.3, 2.6], [...q(0.02, 0, 0.025), ...q(0.028, 0, 0.022), ...q(0.02, 0, 0.025)]),
    new THREE.QuaternionKeyframeTrack('leftKnee.quaternion', [0, 1.3, 2.6], [...q(-0.04, 0, 0), ...q(-0.056, 0, 0), ...q(-0.04, 0, 0)]),
    new THREE.QuaternionKeyframeTrack('rightKnee.quaternion', [0, 1.3, 2.6], [...q(-0.04, 0, 0), ...q(-0.026, 0, 0), ...q(-0.04, 0, 0)]),
  ]);

  // WALK: natural opposing arm/leg swing & gentle bob (facing -Z: +X swings -Y forward, -X leans +Y forward)
  const walk = new THREE.AnimationClip('walk', 0.92, [
    new THREE.VectorKeyframeTrack(
      'hips.position',
      [0, 0.23, 0.46, 0.69, 0.92],
      [0, 0.915, 0, 0, 0.955, 0, 0, 0.915, 0, 0, 0.955, 0, 0, 0.915, 0],
    ),
    new THREE.QuaternionKeyframeTrack(
      'spine.quaternion',
      [0, 0.46, 0.92],
      [...q(-0.06, -0.065, 0), ...q(-0.06, 0.065, 0), ...q(-0.06, -0.065, 0)],
    ),
    new THREE.QuaternionKeyframeTrack(
      'leftHip.quaternion',
      [0, 0.46, 0.92],
      [...q(0.46, 0, -0.02), ...q(-0.4, 0, -0.02), ...q(0.46, 0, -0.02)],
    ),
    new THREE.QuaternionKeyframeTrack(
      'rightHip.quaternion',
      [0, 0.46, 0.92],
      [...q(-0.4, 0, 0.02), ...q(0.46, 0, 0.02), ...q(-0.4, 0, 0.02)],
    ),
    new THREE.QuaternionKeyframeTrack(
      'leftKnee.quaternion',
      [0, 0.23, 0.46, 0.69, 0.92],
      [...q(-0.14, 0, 0), ...q(-0.56, 0, 0), ...q(-0.16, 0, 0), ...q(-0.24, 0, 0), ...q(-0.14, 0, 0)],
    ),
    new THREE.QuaternionKeyframeTrack(
      'rightKnee.quaternion',
      [0, 0.23, 0.46, 0.69, 0.92],
      [...q(-0.16, 0, 0), ...q(-0.24, 0, 0), ...q(-0.14, 0, 0), ...q(-0.56, 0, 0), ...q(-0.16, 0, 0)],
    ),
    new THREE.QuaternionKeyframeTrack(
      'leftShoulder.quaternion',
      [0, 0.23, 0.46, 0.69, 0.92],
      [...q(-0.34, 0, -0.09), ...q(0.04, 0, -0.08), ...q(0.38, 0, -0.09), ...q(0.04, 0, -0.08), ...q(-0.34, 0, -0.09)],
    ),
    new THREE.QuaternionKeyframeTrack(
      'rightShoulder.quaternion',
      [0, 0.23, 0.46, 0.69, 0.92],
      [...q(0.38, 0, 0.09), ...q(0.04, 0, 0.08), ...q(-0.34, 0, 0.09), ...q(0.04, 0, 0.08), ...q(0.38, 0, 0.09)],
    ),
    new THREE.QuaternionKeyframeTrack(
      'leftElbow.quaternion',
      [0, 0.23, 0.46, 0.69, 0.92],
      [...q(0.28, 0, 0), ...q(0.36, 0, 0), ...q(0.52, 0, 0), ...q(0.38, 0, 0), ...q(0.28, 0, 0)],
    ),
    new THREE.QuaternionKeyframeTrack(
      'rightElbow.quaternion',
      [0, 0.23, 0.46, 0.69, 0.92],
      [...q(0.52, 0, 0), ...q(0.38, 0, 0), ...q(0.28, 0, 0), ...q(0.36, 0, 0), ...q(0.52, 0, 0)],
    ),
  ]);

  // RUN: smooth athletic stride, natural mid-stance drive & fluid arm pump
  const run = new THREE.AnimationClip('run', 0.64, [
    new THREE.VectorKeyframeTrack(
      'hips.position',
      [0, 0.16, 0.32, 0.48, 0.64],
      [0, 0.89, 0, 0, 0.96, 0, 0, 0.89, 0, 0, 0.96, 0, 0, 0.89, 0],
    ),
    new THREE.QuaternionKeyframeTrack(
      'spine.quaternion',
      [0, 0.16, 0.32, 0.48, 0.64],
      [...q(-0.21, -0.11, 0.02), ...q(-0.18, 0, -0.01), ...q(-0.21, 0.11, -0.02), ...q(-0.18, 0, 0.01), ...q(-0.21, -0.11, 0.02)],
    ),
    new THREE.QuaternionKeyframeTrack(
      'leftHip.quaternion',
      [0, 0.16, 0.32, 0.48, 0.64],
      [...q(0.68, 0, -0.02), ...q(0.08, 0, -0.02), ...q(-0.56, 0, -0.02), ...q(0.14, 0, -0.02), ...q(0.68, 0, -0.02)],
    ),
    new THREE.QuaternionKeyframeTrack(
      'rightHip.quaternion',
      [0, 0.16, 0.32, 0.48, 0.64],
      [...q(-0.56, 0, 0.02), ...q(0.14, 0, 0.02), ...q(0.68, 0, 0.02), ...q(0.08, 0, 0.02), ...q(-0.56, 0, 0.02)],
    ),
    new THREE.QuaternionKeyframeTrack(
      'leftKnee.quaternion',
      [0, 0.16, 0.32, 0.48, 0.64],
      [...q(-0.24, 0, 0), ...q(-0.88, 0, 0), ...q(-0.30, 0, 0), ...q(-0.44, 0, 0), ...q(-0.24, 0, 0)],
    ),
    new THREE.QuaternionKeyframeTrack(
      'rightKnee.quaternion',
      [0, 0.16, 0.32, 0.48, 0.64],
      [...q(-0.30, 0, 0), ...q(-0.44, 0, 0), ...q(-0.24, 0, 0), ...q(-0.88, 0, 0), ...q(-0.30, 0, 0)],
    ),
    new THREE.QuaternionKeyframeTrack(
      'leftShoulder.quaternion',
      [0, 0.16, 0.32, 0.48, 0.64],
      [...q(-0.56, 0, -0.10), ...q(0.06, 0, -0.09), ...q(0.64, 0, -0.10), ...q(0.06, 0, -0.09), ...q(-0.56, 0, -0.10)],
    ),
    new THREE.QuaternionKeyframeTrack(
      'rightShoulder.quaternion',
      [0, 0.16, 0.32, 0.48, 0.64],
      [...q(0.64, 0, 0.10), ...q(0.06, 0, 0.09), ...q(-0.56, 0, 0.10), ...q(0.06, 0, 0.09), ...q(0.64, 0, 0.10)],
    ),
    new THREE.QuaternionKeyframeTrack(
      'leftElbow.quaternion',
      [0, 0.16, 0.32, 0.48, 0.64],
      [...q(1.12, 0, 0), ...q(1.20, 0, 0), ...q(1.28, 0, 0), ...q(1.20, 0, 0), ...q(1.12, 0, 0)],
    ),
    new THREE.QuaternionKeyframeTrack(
      'rightElbow.quaternion',
      [0, 0.16, 0.32, 0.48, 0.64],
      [...q(1.28, 0, 0), ...q(1.20, 0, 0), ...q(1.12, 0, 0), ...q(1.20, 0, 0), ...q(1.28, 0, 0)],
    ),
  ]);

  // LIMP / STUMBLE: uneven swaying balance stride with arms spread OUTWARD for stability
  const limp = new THREE.AnimationClip('limp', 1.15, [
    new THREE.VectorKeyframeTrack(
      'hips.position',
      [0, 0.28, 0.57, 0.86, 1.15],
      [0.05, 0.88, 0, -0.06, 0.94, 0, 0.04, 0.84, 0, -0.07, 0.92, 0, 0.05, 0.88, 0],
    ),
    new THREE.QuaternionKeyframeTrack(
      'spine.quaternion',
      [0, 0.35, 0.72, 1.15],
      [...q(-0.2, 0.06, 0.11), ...q(-0.16, -0.08, -0.12), ...q(-0.26, 0.05, 0.09), ...q(-0.2, 0.06, 0.11)],
    ),
    new THREE.QuaternionKeyframeTrack(
      'leftHip.quaternion',
      [0, 0.57, 1.15],
      [...q(0.34, 0, -0.05), ...q(-0.28, 0, -0.04), ...q(0.34, 0, -0.05)],
    ),
    new THREE.QuaternionKeyframeTrack(
      'rightHip.quaternion',
      [0, 0.57, 1.15],
      [...q(-0.36, 0, 0.05), ...q(0.24, 0, 0.06), ...q(-0.36, 0, 0.05)],
    ),
    new THREE.QuaternionKeyframeTrack('leftKnee.quaternion', [0, 0.57, 1.15], [...q(-0.32, 0, 0), ...q(-0.45, 0, 0), ...q(-0.32, 0, 0)]),
    new THREE.QuaternionKeyframeTrack('rightKnee.quaternion', [0, 0.57, 1.15], [...q(-0.48, 0, 0), ...q(-0.18, 0, 0), ...q(-0.48, 0, 0)]),
    new THREE.QuaternionKeyframeTrack(
      'leftShoulder.quaternion',
      [0, 0.57, 1.15],
      [...q(-0.18, 0, -0.34), ...q(0.3, 0, -0.38), ...q(-0.18, 0, -0.34)],
    ),
    new THREE.QuaternionKeyframeTrack(
      'rightShoulder.quaternion',
      [0, 0.57, 1.15],
      [...q(0.3, 0, 0.36), ...q(-0.18, 0, 0.32), ...q(0.3, 0, 0.36)],
    ),
    new THREE.QuaternionKeyframeTrack('leftElbow.quaternion', [0, 0.57, 1.15], [...q(0.48, 0, 0), ...q(0.60, 0, 0), ...q(0.48, 0, 0)]),
    new THREE.QuaternionKeyframeTrack('rightElbow.quaternion', [0, 0.57, 1.15], [...q(0.60, 0, 0), ...q(0.50, 0, 0), ...q(0.60, 0, 0)]),
  ]);

  return { idle, walk, run, limp };
}

export type CharacterRole =
  | 'player'
  | 'player_child'
  | 'npc_worker'
  | 'npc_it'
  | 'npc_medic'
  | 'npc_archive'
  | 'npc_lobby'
  | 'npc_tech'
  | 'npc_exec'
  | 'npc_noc'
  | 'npc_patient'
  | 'npc_admin'
  | 'npc_guest'
  | 'npc_boy'
  | 'npc_girl';

export function getRocketboxUrlForRole(role: CharacterRole): string {
  switch (role) {
    case 'player_child':
    case 'npc_boy':
      return ROCKETBOX_CHILD_URLS.male;
    case 'npc_girl':
      return ROCKETBOX_CHILD_URLS.female;
    case 'player':
      return ROCKETBOX_PLAYER_URL;
    case 'npc_it':
      return ROCKETBOX_NPC_URLS.floor4;
    case 'npc_medic':
      return ROCKETBOX_NPC_URLS.medic;
    case 'npc_archive':
      return ROCKETBOX_NPC_URLS.floor2;
    case 'npc_lobby':
      return ROCKETBOX_NPC_URLS.floor1;
    case 'npc_tech':
      return ROCKETBOX_NPC_URLS.tech;
    case 'npc_exec':
      return ROCKETBOX_NPC_URLS.exec;
    case 'npc_admin':
      return ROCKETBOX_NPC_URLS.admin;
    case 'npc_noc':
      return ROCKETBOX_NPC_URLS.noc;
    case 'npc_guest':
      return ROCKETBOX_NPC_URLS.female02;
    case 'npc_patient':
      return ROCKETBOX_NPC_URLS.male03;
    case 'npc_worker':
    default:
      return ROCKETBOX_NPC_URLS.worker;
  }
}

/**
 * Builds a proportional articulated human character wearing a safety vest
 * and helmet, textured with loaded Poly Haven PBR maps.
 * Uses CapsuleGeometry / SphereGeometry / CylinderGeometry (zero plain boxes).
 */
export function buildPlayerCharacter(
  mats: OfficeMaterials,
  allowShadows: boolean,
  role: CharacterRole = 'player',
  onModelSettled?: () => void,
  deferLoad = false,
  modelUrl?: string,
  phaseOffset?: number,
): CharacterRig {
  const root = new THREE.Group();
  root.name = role === 'player' || role === 'player_child' ? 'playerCharacter' : `npc_${role}`;

  const shirtHex =
    role === 'player_child' || role === 'npc_boy' || role === 'npc_girl'
      ? 0xe2e8f0
      : role === 'npc_worker'
      ? 0x344955
      : role === 'npc_it'
        ? 0x334155
        : role === 'npc_medic'
          ? 0x2f4f4f
          : role === 'npc_archive'
            ? 0x3f3f46
            : role === 'npc_lobby'
              ? 0x2c3e50
              : role === 'npc_tech'
                ? 0x4b3d2a
                : 0x253b52;
  const vestHex =
    role === 'player_child'
      ? 0x0284c7
      : role === 'npc_boy'
        ? 0x0369a1
        : role === 'npc_girl'
          ? 0xbe123c
          : role === 'player'
      ? 0xc47e1a
      : role === 'npc_worker'
        ? 0x4d7c5c
        : role === 'npc_it'
          ? 0x526b82
          : role === 'npc_tech'
            ? 0xb45309
          : role === 'npc_medic'
            ? 0x9e3b38
            : role === 'npc_archive'
              ? 0x5c727e
              : 0xb56d3b;

  // Reuse Poly Haven rough_linen PBR maps for crisp woven clothing richness
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xd9a884,
    roughness: 0.68,
    metalness: 0.02,
  });
  const shirtMat = new THREE.MeshStandardMaterial({
    color: shirtHex,
    roughnessMap: mats.fabric.roughnessMap,
    normalMap: mats.fabric.normalMap,
    normalScale: new THREE.Vector2(0.28, 0.28),
    roughness: 0.86,
    metalness: 0.04,
  });
  const vestMat = new THREE.MeshStandardMaterial({
    color: vestHex, // High-visibility safety vest
    roughnessMap: mats.fabric.roughnessMap,
    normalMap: mats.fabric.normalMap,
    normalScale: new THREE.Vector2(0.24, 0.24),
    roughness: 0.62,
    metalness: 0.06,
  });
  const reflectiveMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    emissive: 0x334155,
    emissiveIntensity: 0.35,
    roughness: 0.25,
    metalness: 0.72,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: 0x1e2530,
    roughnessMap: mats.fabric.roughnessMap,
    normalMap: mats.fabric.normalMap,
    normalScale: new THREE.Vector2(0.3, 0.3),
    roughness: 0.9,
    metalness: 0.04,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: 0x14171c,
    roughness: 0.52,
    metalness: 0.2,
  });
  const helmetMat = new THREE.MeshStandardMaterial({
    color: 0xeaecef,
    roughnessMap: mats.metal.roughnessMap,
    roughness: 0.42,
    metalness: 0.14,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: 0x201a16,
    roughness: 0.85,
    metalness: 0.05,
  });

  const setupShadow = (m: THREE.Mesh) => {
    m.castShadow = allowShadows;
    m.receiveShadow = allowShadows;
    return m;
  };

  // Joint hierarchy facing -Z (same forward convention as Three.js camera)
  const hips = new THREE.Group();
  hips.name = 'hips';
  hips.position.set(0, 0.94, 0);
  root.add(hips);

  // Sculpted rounded pelvis/hips (natural human profile from behind while crawling or standing)
  const pelvis = setupShadow(
    new THREE.Mesh(new THREE.CapsuleGeometry(0.118, 0.10, 8, 14), pantsMat),
  );
  pelvis.rotation.z = Math.PI / 2;
  pelvis.position.set(0, 0.015, 0);
  pelvis.scale.set(0.88, 1.0, 0.84);
  hips.add(pelvis);

  // Slim utility belt hugging waist
  const belt = setupShadow(
    new THREE.Mesh(new THREE.CylinderGeometry(0.144, 0.142, 0.036, 18), bootMat),
  );
  belt.position.y = 0.088;
  belt.scale.set(1.06, 1, 0.72);
  hips.add(belt);

  // Small radio pouch with slim antenna clipped neatly at back-right hip
  const beltPouch = setupShadow(
    new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.082, 0.036), bootMat),
  );
  beltPouch.position.set(0.098, 0.088, 0.105);
  hips.add(beltPouch);
  const radioAnt = setupShadow(
    new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.005, 0.09, 6), bootMat),
  );
  radioAnt.position.set(0.114, 0.165, 0.105);
  hips.add(radioAnt);

  // Spine & Chest
  const spine = new THREE.Group();
  spine.name = 'spine';
  spine.position.set(0, 0.085, 0);
  hips.add(spine);

  const abdomen = setupShadow(
    new THREE.Mesh(new THREE.CylinderGeometry(0.152, 0.136, 0.22, 18), shirtMat),
  );
  abdomen.position.y = 0.105;
  abdomen.scale.set(1.04, 1, 0.70);
  spine.add(abdomen);

  const chest = new THREE.Group();
  chest.name = 'chest';
  chest.position.set(0, 0.20, 0);
  spine.add(chest);

  // Tailored athletic navy upper torso (no bulging shoulder ball)
  const upperShirt = setupShadow(
    new THREE.Mesh(new THREE.CylinderGeometry(0.178, 0.150, 0.28, 18), shirtMat),
  );
  upperShirt.position.y = 0.125;
  upperShirt.scale.set(1.08, 1, 0.68);
  chest.add(upperShirt);

  const collarLine = setupShadow(
    new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.258, 8, 14), shirtMat),
  );
  collarLine.rotation.z = Math.PI / 2;
  collarLine.position.set(0, 0.236, 0);
  collarLine.scale.set(0.96, 1.0, 1.08);
  chest.add(collarLine);

  // Subtle trapezius slope connecting shirt collar naturally into neck
  const traps = setupShadow(
    new THREE.Mesh(new THREE.CylinderGeometry(0.086, 0.156, 0.065, 14), shirtMat),
  );
  traps.position.set(0, 0.265, 0.005);
  traps.scale.set(1.12, 1.0, 0.72);
  chest.add(traps);

  // Fitted high-visibility amber safety vest hugging torso cleanly
  const torso = setupShadow(
    new THREE.Mesh(new THREE.CylinderGeometry(0.174, 0.158, 0.285, 18), vestMat),
  );
  torso.position.y = 0.105;
  torso.scale.set(1.06, 1, 0.74);
  chest.add(torso);

  // Neat shoulder straps over collarbone connecting front & back vest panels
  [-0.095, 0.095].forEach((sx) => {
    const strap = setupShadow(
      new THREE.Mesh(new THREE.CapsuleGeometry(0.028, 0.13, 6, 10), vestMat),
    );
    strap.rotation.x = Math.PI / 2;
    strap.position.set(sx, 0.252, 0);
    strap.scale.set(1.2, 1.0, 0.72);
    chest.add(strap);
  });

  // Reflective safety stripes wrapping vest cleanly (horizontal + vertical)
  const stripeLower = setupShadow(
    new THREE.Mesh(new THREE.CylinderGeometry(0.170, 0.164, 0.028, 18), reflectiveMat),
  );
  stripeLower.position.y = 0.025;
  stripeLower.scale.set(1.07, 1, 0.75);
  chest.add(stripeLower);

  const stripeUpper = setupShadow(
    new THREE.Mesh(new THREE.CylinderGeometry(0.178, 0.172, 0.028, 18), reflectiveMat),
  );
  stripeUpper.position.y = 0.135;
  stripeUpper.scale.set(1.07, 1, 0.75);
  chest.add(stripeUpper);

  [-0.095, 0.095].forEach((sx) => {
    const vStripeBack = setupShadow(
      new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.21, 0.012), reflectiveMat),
    );
    vStripeBack.position.set(sx, 0.14, 0.13);
    chest.add(vStripeBack);

    const vStripeFront = setupShadow(
      new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.21, 0.012), reflectiveMat),
    );
    vStripeFront.position.set(sx, 0.14, -0.13);
    chest.add(vStripeFront);
  });

  // Slim dark safety backpack strap accent on back (subtle, realistic)
  const backBadge = new THREE.Mesh(
    new THREE.BoxGeometry(0.088, 0.042, 0.012),
    new THREE.MeshStandardMaterial({ color: 0x007a3d, roughness: 0.45 }),
  );
  backBadge.position.set(0, 0.185, 0.132);
  chest.add(backBadge);

  // Neck & Head
  const neck = new THREE.Group();
  neck.name = 'neck';
  neck.position.set(0, 0.29, 0);
  chest.add(neck);

  const neckMesh = setupShadow(
    new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.068, 0.118, 14), skinMat),
  );
  neckMesh.position.set(0, 0.042, 0.006);
  neck.add(neckMesh);

  const head = new THREE.Group();
  head.name = 'head';
  head.position.set(0, 0.10, 0);
  neck.add(head);

  const skull = setupShadow(
    new THREE.Mesh(new THREE.SphereGeometry(0.112, 16, 14), skinMat),
  );
  skull.position.y = 0.095;
  skull.scale.set(0.92, 1.04, 0.98);
  head.add(skull);

  // Full hair cap covering back and nape cleanly
  const hairBack = setupShadow(
    new THREE.Mesh(new THREE.SphereGeometry(0.114, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.72), hairMat),
  );
  hairBack.rotation.x = -0.32;
  hairBack.position.set(0, 0.104, 0.018);
  hairBack.scale.set(0.93, 1.02, 0.99);
  head.add(hairBack);

  const isChildRole = role === 'player_child' || role === 'npc_boy' || role === 'npc_girl';
  if (!isChildRole) {
    // Safety hard hat (white with safety blue front stripe)
    const helmet = setupShadow(
      new THREE.Mesh(
        new THREE.SphereGeometry(0.132, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.54),
        helmetMat,
      ),
    );
    helmet.position.y = 0.122;
    helmet.scale.set(0.96, 0.96, 1.04);
    head.add(helmet);

    const brim = setupShadow(
      new THREE.Mesh(
        new THREE.CylinderGeometry(0.135, 0.148, 0.018, 18),
        helmetMat,
      ),
    );
    brim.position.set(0, 0.118, -0.02);
    brim.scale.set(0.98, 1, 1.12);
    head.add(brim);

    const helmetBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.132, 0.134, 0.022, 18),
      new THREE.MeshStandardMaterial({ color: 0x0072ce, roughness: 0.4 }),
    );
    helmetBand.position.set(0, 0.138, 0);
    helmetBand.scale.set(0.97, 1, 1.05);
    head.add(helmetBand);
  }

  // Arms helper (natural shoulder slope, sleeve cuff, tapered forearm & articulated multi-finger hand)
  const buildArm = (side: -1 | 1, prefix: 'left' | 'right') => {
    const shoulder = new THREE.Group();
    shoulder.name = `${prefix}Shoulder`;
    shoulder.position.set(side * 0.204, 0.222, 0);
    chest.add(shoulder);

    const deltoid = setupShadow(
      new THREE.Mesh(new THREE.SphereGeometry(0.058, 14, 10), shirtMat),
    );
    deltoid.scale.set(0.92, 1.02, 0.94);
    shoulder.add(deltoid);

    const upperArm = setupShadow(
      new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.165, 6, 12), shirtMat),
    );
    upperArm.position.y = -0.115;
    upperArm.scale.set(0.96, 1.0, 1.02);
    shoulder.add(upperArm);

    const elbow = new THREE.Group();
    elbow.name = `${prefix}Elbow`;
    elbow.position.set(0, -0.246, 0);
    shoulder.add(elbow);

    const cuff = setupShadow(
      new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.042, 0.042, 14), shirtMat),
    );
    cuff.position.y = 0.016;
    elbow.add(cuff);

    const elbowJoint = setupShadow(
      new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), skinMat),
    );
    elbow.add(elbowJoint);

    const forearm = setupShadow(
      new THREE.Mesh(new THREE.CapsuleGeometry(0.031, 0.155, 6, 12), skinMat),
    );
    forearm.position.y = -0.106;
    forearm.scale.set(0.95, 1.0, 1.06);
    elbow.add(forearm);

    // Subtle wristwatch accent on left forearm for human scale detail
    if (side === -1) {
      const watch = setupShadow(
        new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.031, 0.018, 12), bootMat),
      );
      watch.position.y = -0.195;
      elbow.add(watch);
    }

    // Articulated human hand silhouette (wrist + flattened palm + thumb + 4 slim natural fingers)
    const wrist = setupShadow(
      new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), skinMat),
    );
    wrist.position.y = -0.204;
    wrist.scale.set(0.96, 1.0, 1.16);
    elbow.add(wrist);

    const palm = setupShadow(
      new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.06, 0.064), skinMat),
    );
    palm.position.set(0, -0.236, -0.002);
    elbow.add(palm);

    const thumb = setupShadow(
      new THREE.Mesh(new THREE.CapsuleGeometry(0.0095, 0.028, 5, 6), skinMat),
    );
    thumb.position.set(-side * 0.005, -0.235, -0.039);
    thumb.rotation.x = 0.56;
    thumb.rotation.z = side * 0.24;
    elbow.add(thumb);

    const fingerOffsets = [-0.022, -0.007, 0.008, 0.022];
    const fingerLengths = [0.028, 0.034, 0.032, 0.025];
    for (let f = 0; f < 4; f++) {
      const fMesh = setupShadow(
        new THREE.Mesh(new THREE.CapsuleGeometry(0.0072, fingerLengths[f], 4, 6), skinMat),
      );
      fMesh.position.set(-side * 0.003, -0.278 - (fingerLengths[f] - 0.025) * 0.35, fingerOffsets[f]);
      fMesh.rotation.x = 0.14;
      fMesh.rotation.z = -side * 0.12;
      elbow.add(fMesh);
    }

    return { shoulder, elbow };
  };

  const leftArm = buildArm(-1, 'left');
  const rightArm = buildArm(1, 'right');

  // Legs helper (clean proportional hips, thighs, knees, shins, and boots)
  const buildLeg = (side: -1 | 1, prefix: 'left' | 'right') => {
    const hip = new THREE.Group();
    hip.name = `${prefix}Hip`;
    hip.position.set(side * 0.092, -0.02, 0);
    hips.add(hip);

    const hipJoint = setupShadow(
      new THREE.Mesh(new THREE.SphereGeometry(0.072, 12, 10), pantsMat),
    );
    hip.add(hipJoint);

    const thigh = setupShadow(
      new THREE.Mesh(new THREE.CylinderGeometry(0.076, 0.062, 0.42, 14), pantsMat),
    );
    thigh.position.y = -0.21;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.name = `${prefix}Knee`;
    knee.position.set(0, -0.41, 0);
    hip.add(knee);

    const kneeJoint = setupShadow(
      new THREE.Mesh(new THREE.SphereGeometry(0.062, 12, 10), pantsMat),
    );
    knee.add(kneeJoint);

    const shin = setupShadow(
      new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.050, 0.41, 14), pantsMat),
    );
    shin.position.y = -0.205;
    knee.add(shin);

    const boot = setupShadow(
      new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.125, 8, 12), bootMat),
    );
    boot.rotation.x = Math.PI / 2;
    boot.position.set(0, -0.425, -0.052);
    boot.scale.set(1.04, 1, 0.76);
    knee.add(boot);

    return { hip, knee };
  };

  const leftLeg = buildLeg(-1, 'left');
  const rightLeg = buildLeg(1, 'right');

  // AnimationMixer + crossfade actions
  const mixer = new THREE.AnimationMixer(root);
  const clips = buildLocomotionClips();
  const actions: Record<LocomotionState, THREE.AnimationAction> = {
    idle: mixer.clipAction(clips.idle),
    walk: mixer.clipAction(clips.walk),
    run: mixer.clipAction(clips.run),
    limp: mixer.clipAction(clips.limp),
  };

  let currentLocomotion: LocomotionState = 'idle';
  actions.idle.play();

  const crossfadeTo = (next: LocomotionState, customFadeSec?: number) => {
    if (next === currentLocomotion) return;
    const prevAction = actions[currentLocomotion];
    const nextAction = actions[next];
    const fadeSec =
      customFadeSec ?? (next === 'idle' || currentLocomotion === 'idle' ? 0.2 : 0.25);
    nextAction.reset();
    // Desynchronize crowd stride cycles using roleOffset so evacuating NPCs never run in robotic lockstep
    const clipDur = nextAction.getClip().duration;
    if (roleOffset !== 0 && clipDur > 0.1) {
      nextAction.time = Math.abs(roleOffset * 0.37) % clipDur;
    }
    nextAction.setEffectiveWeight(1).fadeIn(fadeSec).play();
    prevAction.fadeOut(fadeSec);
    currentLocomotion = next;
  };

  // Persistent procedural blend weights so pose transitions slerp smoothly without single-frame jumps
  const posture = createInitialPostureState();
  const quakeBrace = createUnderDeskQuakeBrace();
  let smoothedSpeed = 0;
  let wasAirborne = false;
  let airTimeSec = 0;
  let landingRecovery = 0;
  let injuredBlend = 0;
  let escortBlend = 0;
  let limpPhase = 0;
  let posePushWeight = 0;
  let activeActionPose: ActionPose = 'push_door';
  let poseJumpWeight = 0;
  let poseTrappedWeight = 0;
  let activeTrappedPose: TrappedPose = 'none';
  let npcRiseProgress = 1; // 0 = grounded trapped pose, 1 = standing upright
  let wasGroundedTrapped = false;
  let lastGroundedPose: TrappedPose = 'none';

  const roleOffset =
    phaseOffset !== undefined
      ? phaseOffset
      : role === 'npc_it'
        ? 1.15
        : role === 'npc_medic'
          ? 2.4
          : role === 'npc_archive'
            ? 3.7
            : role === 'npc_lobby'
              ? 4.95
              : role === 'npc_tech'
                ? 1.75
                : role === 'npc_exec'
                  ? 2.95
                  : role === 'npc_noc'
                    ? 4.15
                    : role === 'npc_patient'
                      ? 5.35
                      : role === 'npc_admin'
                        ? 0.9
                        : role === 'npc_guest'
                          ? 3.3
                          : role === 'npc_worker'
                            ? 0.55
                            : 0;

  // C1-smooth monotone cubic interpolation for Standing (0) <-> Ascent (0.28)
  // <-> Half-Kneel Upright (0.55) <-> Half-Kneel Weight Shift (0.78) <-> Quadruped (1.0)
  const sampleSeg = sampleSegSmooth;

  const driverJoints: DriverJoints = {
    hips,
    spine,
    chest,
    neck,
    head,
    leftShoulder: leftArm.shoulder,
    leftElbow: leftArm.elbow,
    rightShoulder: rightArm.shoulder,
    rightElbow: rightArm.elbow,
    leftHip: leftLeg.hip,
    leftKnee: leftLeg.knee,
    rightHip: rightLeg.hip,
    rightKnee: rightLeg.knee,
  };

  // Load Rocketbox Bip01 GLB asynchronously; keep procedural rig visible until ready (or if offline)
  const MAX_AUTO_RETRIES = 6;
  let disposed = false;
  let isLoading = false;
  let loadSucceeded = false;
  let loadFailed = false;
  let settledReported = false;
  let retryCount = 0;
  let lastAttemptAt = 0;
  let retryTimer: number | null = null;
  let rocketbox: RocketboxCharacterInstance | null = null;
  const isPlayerPriority = role === 'player' || role === 'player_child';
  const markSettled = () => {
    if (!settledReported) {
      settledReported = true;
      onModelSettled?.();
    }
  };
  const clearRetryTimer = () => {
    if (retryTimer !== null) {
      window.clearTimeout(retryTimer);
      retryTimer = null;
    }
  };
  const hideProceduralMeshes = () => {
    hips.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.visible = false;
      }
    });
  };
  const ensureLoaded = () => {
    if (isLoading || loadSucceeded || disposed) return;
    clearRetryTimer();
    isLoading = true;
    loadFailed = false;
    lastAttemptAt = performance.now();
    void loadRocketboxCharacter(modelUrl ?? getRocketboxUrlForRole(role), allowShadows, isPlayerPriority)
      .then((instance) => {
        if (disposed) {
          instance.dispose();
          return;
        }
        rocketbox = instance;
        loadSucceeded = true;
        hideProceduralMeshes();
        root.add(instance.modelPivot);
        instance.syncFromDriver(driverJoints);
        markSettled();
      })
      .catch((err) => {
        loadFailed = true;
        retryCount += 1;
        console.warn(`Failed to load Rocketbox GLB for ${role}, keeping procedural fallback.`, err);
        const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
        if (!disposed && !isOffline && retryCount < MAX_AUTO_RETRIES) {
          const delayMs = Math.min(8000, 1500 * retryCount);
          retryTimer = window.setTimeout(() => {
            retryTimer = null;
            if (!disposed && !loadSucceeded) ensureLoaded();
          }, delayMs);
        } else {
          // Only fall back to settled procedural rig once offline or all auto-retries exhausted
          markSettled();
        }
      })
      .finally(() => {
        isLoading = false;
      });
  };
  const maybeRetryLoad = () => {
    if (
      loadFailed &&
      !isLoading &&
      !loadSucceeded &&
      !disposed &&
      retryCount < MAX_AUTO_RETRIES &&
      performance.now() - lastAttemptAt >= 5000
    ) {
      ensureLoaded();
    }
  };
  if (!deferLoad) {
    ensureLoaded();
  }

  const update = (input: CharacterUpdateInput) => {
    maybeRetryLoad();
    const dt = Math.min(Math.max(input.dt, 0.001), 0.05);
    const blendAlpha = Math.min(1, 8 * dt);

    // 1. Base locomotion AnimationMixer selection + fadeOut(0.3)/fadeIn(0.3)
    const trappedPose: TrappedPose = input.trappedPose ?? 'none';
    const wantTrapped = trappedPose !== 'none';
    if (wantTrapped) {
      activeTrappedPose = trappedPose;
      if (
        trappedPose === 'injured_sit' ||
        trappedPose === 'crawl_injured' ||
        trappedPose === 'crouch_cover'
      ) {
        wasGroundedTrapped = true;
        lastGroundedPose = trappedPose;
        npcRiseProgress = 0;
      } else {
        wasGroundedTrapped = false;
        npcRiseProgress = 1;
      }
    } else if (wasGroundedTrapped && npcRiseProgress < 1) {
      // Smooth assisted rise from floor: push -> half-kneeling -> stand (~0.95s)
      npcRiseProgress = Math.min(1, npcRiseProgress + dt * 1.05);
      if (npcRiseProgress >= 1) {
        wasGroundedTrapped = false;
        lastGroundedPose = 'none';
      }
    }

    const wantCoverHold = !wantTrapped && input.inShelter && input.isHoldingOn;
    const wantCrouch = !wantTrapped && (input.isCrouching || wantCoverHold);
    const wantPush = !wantTrapped && input.isPushingDoor;
    if (wantPush && input.actionPose) {
      activeActionPose = input.actionPose;
    }
    const wantProtect = !wantTrapped && input.isProtectingHead && !wantCoverHold && !wantPush;
    const wantJump = !wantTrapped && Boolean(input.isAirborne) && !wantCrouch && !wantCoverHold && !wantPush;
    const isRisingFromFloor = !wantTrapped && wasGroundedTrapped && npcRiseProgress < 1;

    const rawSpeed = input.isMoving ? Math.max(0, input.speed) : 0;
    smoothedSpeed = THREE.MathUtils.damp(smoothedSpeed, rawSpeed, 10, dt);
    const airborneNow = Boolean(input.isAirborne);
    if (airborneNow) {
      airTimeSec += dt;
    } else if (wasAirborne) {
      if (!wantTrapped && !wantCrouch) {
        landingRecovery = 1;
      }
      airTimeSec = 0;
    } else {
      airTimeSec = 0;
    }
    wasAirborne = airborneNow;
    if (landingRecovery > 0) {
      landingRecovery = Math.max(0, landingRecovery - dt * 3.4);
    }

    const nowSec = performance.now() * 0.001 + roleOffset;
    const locoPlan = computeDynamicLocomotionPlan({
      currentLocomotion,
      smoothedSpeed,
      wantTrapped,
      isRisingFromFloor,
      isHoldingOn: input.isHoldingOn,
      isPushingDoor: input.isPushingDoor,
      isCrouching: input.isCrouching,
      isProtectingHead: input.isProtectingHead,
      stumbling: input.stumbling,
      isInjured: Boolean(input.isInjured),
      urgency: input.urgency ?? 0,
      turnRate: input.turnRate ?? 0,
      slopeGrade: input.slopeGrade ?? 0,
      nowSec,
    });
    crossfadeTo(locoPlan.locomotion, locoPlan.fadeSec);
    actions[currentLocomotion].timeScale = locoPlan.timeScale;
    mixer.update(dt);

    if (input.isInjured && input.isMoving && !wantCrouch && !wantTrapped) {
      limpPhase += dt * (3.8 + Math.min(2.2, input.speed * 0.65));
    }

    posePushWeight = THREE.MathUtils.damp(
      posePushWeight,
      wantPush ? 1 : 0,
      wantPush ? 9.5 : 5.8,
      dt,
    );
    poseJumpWeight = THREE.MathUtils.damp(poseJumpWeight, wantJump ? 1 : 0, wantJump ? 16 : 12, dt);
    const effectiveJumpPhase =
      typeof input.jumpPhase === 'number' && Number.isFinite(input.jumpPhase)
        ? THREE.MathUtils.clamp(input.jumpPhase, 0, 1)
        : THREE.MathUtils.clamp(airTimeSec / 0.56, 0, 1);
    const jumpArc = computeJumpArcPose({
      jumpPhase: effectiveJumpPhase,
      landingRecovery,
    });
    const wantInjuredOverlay =
      Boolean(input.isInjured) &&
      !wantTrapped &&
      !isRisingFromFloor &&
      !wantCrouch &&
      !wantProtect &&
      !wantPush;
    injuredBlend = THREE.MathUtils.damp(
      injuredBlend,
      wantInjuredOverlay ? (input.isMoving ? 0.85 : 0.62) : 0,
      9,
      dt,
    );
    const wantEscortOverlay =
      Boolean(input.isEscorting) &&
      !wantTrapped &&
      !isRisingFromFloor &&
      !wantCrouch &&
      !wantCoverHold &&
      !wantPush &&
      !wantProtect &&
      !wantJump &&
      !input.isInjured;
    escortBlend = THREE.MathUtils.damp(escortBlend, wantEscortOverlay ? 1 : 0, 6.5, dt);
    poseTrappedWeight = THREE.MathUtils.lerp(
      poseTrappedWeight,
      wantTrapped ? 1 : 0,
      wantTrapped ? Math.min(1, 12 * dt) : isRisingFromFloor ? Math.min(1, 10 * dt) : blendAlpha,
    );
    if (!wantTrapped && !isRisingFromFloor && poseTrappedWeight <= 0.01) {
      activeTrappedPose = 'none';
    }

    // 3. Continuous posture weights & hip height synchronized across crouch / crawl / protect / cover-hold
    const trappedHipY =
      activeTrappedPose === 'injured_sit'
        ? 0.16
        : activeTrappedPose === 'seated_work'
          ? 0.54
          : activeTrappedPose === 'point_lift'
            ? 0.90
            : activeTrappedPose === 'crouch_cover'
              ? 0.34
              : 0.24;
    const actionPoseOut =
      posePushWeight > 0.01 || wantPush
        ? computeActionPose({
            pose: activeActionPose,
            breachPulse: input.breachPulse,
            progress: input.actionProgress,
          })
        : null;
    const actionHipY = actionPoseOut ? actionPoseOut.hipY : 0.92;
    const riseHipY = sampleSeg(
      1 - npcRiseProgress,
      0.94,
      0.78,
      0.56,
      0.44,
      lastGroundedPose === 'injured_sit' ? 0.16 : lastGroundedPose === 'crouch_cover' ? 0.34 : 0.24,
    );

    stepPostureTransitionState(posture, {
      dt,
      wantCrouch,
      wantCoverHold,
      wantProtect,
      wantPush,
      wantTrapped,
      isRisingFromFloor,
      isMoving: input.isMoving,
      smoothedSpeed,
      shakeIntensity: input.shakeIntensity,
      trappedHipY,
      riseHipY,
      actionHipY,
      poseTrappedWeight,
      posePushWeight,
    });

    const poseCrouchWeight = posture.crouchWeight;
    const poseCoverHoldWeight = posture.coverHoldWeight;
    const poseProtectWeight = posture.protectWeight;
    const currentHipY = posture.currentHipY;

    const now = performance.now() * 0.001 + roleOffset;
    computeUnderDeskQuakeBrace(
      now,
      posture.quakeBraceBlend,
      poseCrouchWeight,
      poseCoverHoldWeight,
      poseProtectWeight,
      quakeBrace,
    );

    const landDip = landingRecovery > 0.01 ? jumpArc.landingHipDrop : 0;
    if (
      wantTrapped ||
      isRisingFromFloor ||
      poseTrappedWeight > 0.01 ||
      wantCrouch ||
      wantCoverHold ||
      wantProtect ||
      poseProtectWeight > 0.01 ||
      poseCoverHoldWeight > 0.01 ||
      wantPush ||
      posePushWeight > 0.01 ||
      poseCrouchWeight > 0.005 ||
      landDip > 0.002 ||
      quakeBrace.hipDrop > 0.001 ||
      Math.abs(currentHipY - 0.94) > 0.004
    ) {
      hips.position.y = Math.max(0.14, currentHipY - landDip - quakeBrace.hipDrop);
    }

    let leftAnkleOverride: number | undefined;
    let rightAnkleOverride: number | undefined;
    let ankleOverrideBlend = 0;
    let pelvisPitch = 0;
    let pelvisYaw = 0;
    let pelvisRoll = 0;

    // 4. Procedural bone slerping over AnimationMixer output (weight 0..1 blends cleanly to 100%)
    if (isRisingFromFloor) {
      // Smooth grounded -> floor-push -> half-kneeling -> stand sequence for rescued NPCs
      const p = 1 - npcRiseProgress; // 1 = grounded, 0 = standing
      const blendW = Math.min(1, THREE.MathUtils.smoothstep(p, 0, 0.18));
      pelvisPitch = sampleSeg(
        p,
        0.0,
        -0.16,
        -0.28,
        lastGroundedPose === 'injured_sit' ? -0.18 : lastGroundedPose === 'crouch_cover' ? -0.32 : -1.04,
        lastGroundedPose === 'injured_sit' ? 0.16 : lastGroundedPose === 'crouch_cover' ? -0.34 : -1.56,
      );
      pelvisRoll = sampleSeg(p, 0, 0, 0, -0.05, lastGroundedPose === 'injured_sit' ? -0.12 : 0);
      spine.quaternion.slerp(makeQuat(sampleSeg(p, 0, -0.12, -0.18, -0.22, 0.06), 0, 0), blendW);
      chest.quaternion.slerp(makeQuat(sampleSeg(p, 0, -0.06, -0.06, -0.04, 0.14), 0, 0), blendW);
      neck.quaternion.slerp(makeQuat(sampleSeg(p, 0, 0.08, 0.12, 0.44, lastGroundedPose === 'crouch_cover' ? 0.24 : 0.88), 0, 0), blendW);
      head.quaternion.slerp(makeQuat(sampleSeg(p, 0, 0, 0, 0.04, 0.10), 0, 0), blendW);
      leftLeg.hip.quaternion.slerp(
        makeQuat(sampleSeg(p, 0.02, 0.78, 1.50, lastGroundedPose === 'injured_sit' ? 1.44 : 0.48, lastGroundedPose === 'injured_sit' ? 1.38 : -0.88), 0, -0.08),
        blendW,
      );
      leftLeg.knee.quaternion.slerp(
        makeQuat(sampleSeg(p, -0.04, -0.84, -1.52, lastGroundedPose === 'injured_sit' ? -0.72 : -1.16, lastGroundedPose === 'injured_sit' ? -0.24 : -0.86), 0, 0),
        blendW,
      );
      rightLeg.hip.quaternion.slerp(
        makeQuat(sampleSeg(p, 0.02, 0.10, -0.08, lastGroundedPose === 'injured_sit' ? 1.24 : -0.45, lastGroundedPose === 'injured_sit' ? 1.66 : -1.18), 0, 0.08),
        blendW,
      );
      rightLeg.knee.quaternion.slerp(
        makeQuat(sampleSeg(p, -0.04, -0.34, -1.42, lastGroundedPose === 'injured_sit' ? -1.42 : -1.04, lastGroundedPose === 'injured_sit' ? -1.44 : -0.44), 0, 0),
        blendW,
      );
      leftArm.shoulder.quaternion.slerp(makeQuat(sampleSeg(p, 0.04, 0.26, 0.48, 0.85, lastGroundedPose === 'injured_sit' ? -0.34 : 1.72), 0, -0.18), blendW);
      leftArm.elbow.quaternion.slerp(makeQuat(sampleSeg(p, 0.18, 0.36, 0.62, 0.78, lastGroundedPose === 'injured_sit' ? 0.10 : 0.92), 0, 0), blendW);
      rightArm.shoulder.quaternion.slerp(makeQuat(sampleSeg(p, 0.04, 0.18, 0.34, 0.78, lastGroundedPose === 'injured_sit' ? 0.72 : 1.62), 0, 0.14), blendW);
      rightArm.elbow.quaternion.slerp(makeQuat(sampleSeg(p, 0.18, 0.32, 0.48, 0.92, lastGroundedPose === 'injured_sit' ? 1.56 : 0.78), 0, 0), blendW);
      if (p > 0.1 && p < 0.94) {
        leftAnkleOverride = sampleSeg(p, 0, 0.06, 0.04, -0.26, -0.58);
        rightAnkleOverride = sampleSeg(p, 0, -0.12, -0.95, -0.85, -0.58);
        ankleOverrideBlend = Math.min(
          THREE.MathUtils.smoothstep(p, 0.1, 0.26),
          1 - THREE.MathUtils.smoothstep(p, 0.82, 0.94),
        );
      }
    } else if (poseTrappedWeight > 0.01) {
      const w = poseTrappedWeight;
      if (activeTrappedPose === 'injured_sit') {
        // Biomechanical rib-guarding seated injury pose: lean slightly onto extended left arm/hip,
        // right arm clamped protectively over ribs, shallow rapid breathing + occasional wince
        const painBreath = Math.sin(now * 3.8) * 0.028;
        const flinch = Math.pow(Math.max(0, Math.sin(now * 0.72)), 14) * 0.09;
        pelvisPitch = THREE.MathUtils.lerp(pelvisPitch, 0.16, w);
        pelvisRoll = THREE.MathUtils.lerp(pelvisRoll, -0.13, w);
        spine.quaternion.slerp(makeQuat(-0.20 + painBreath - flinch * 0.5, -0.10, -0.06), w);
        chest.quaternion.slerp(makeQuat(-0.10 + painBreath * 1.3 - flinch * 0.6, -0.12, 0.09), w);
        neck.quaternion.slerp(makeQuat(0.14 + flinch * 0.4, 0.14, 0.05), w);
        head.quaternion.slerp(makeQuat(0.08 + flinch, Math.sin(now * 0.85) * 0.16, 0.08), w);
        // Left leg relaxed low on floor, right knee bent protectively to relieve abdominal tension
        leftLeg.hip.quaternion.slerp(makeQuat(1.38, -0.16, -0.14), w);
        leftLeg.knee.quaternion.slerp(makeQuat(-0.22, 0, 0), w);
        rightLeg.hip.quaternion.slerp(makeQuat(1.66, 0.18, 0.14), w);
        rightLeg.knee.quaternion.slerp(makeQuat(-1.42, 0, 0), w);
        // Left hand bracing the floor behind-left; right hand clamped tight over injured ribs
        leftArm.shoulder.quaternion.slerp(makeQuat(-0.36, 0.08, -0.38), w);
        leftArm.elbow.quaternion.slerp(makeQuat(0.10, 0, 0), w);
        rightArm.shoulder.quaternion.slerp(makeQuat(0.72 + painBreath + flinch, 0.62, -0.32), w);
        rightArm.elbow.quaternion.slerp(makeQuat(1.62 + flinch * 0.5, 0, 0), w);
        leftAnkleOverride = -0.18;
        rightAnkleOverride = 0.16;
        ankleOverrideBlend = Math.max(ankleOverrideBlend, w * 0.85);
      } else if (activeTrappedPose === 'crawl_injured') {
        // Grounded injured drag-crawl with head lifted clearly above forearms (no head-first dive!)
        const pull = Math.sin(now * 2.25);
        const pullL = Math.max(0, pull);
        const pullR = Math.max(0, -pull);
        const breath = Math.sin(now * 3.1) * 0.025;
        pelvisPitch = THREE.MathUtils.lerp(pelvisPitch, -1.58, w);
        pelvisYaw = THREE.MathUtils.lerp(pelvisYaw, pull * 0.06, w);
        pelvisRoll = THREE.MathUtils.lerp(pelvisRoll, pull * 0.03, w);
        spine.quaternion.slerp(makeQuat(0.08 + breath, -pull * 0.05, pull * 0.03), w);
        chest.quaternion.slerp(makeQuat(0.16 + breath * 1.2, -pull * 0.04, 0), w);
        neck.quaternion.slerp(makeQuat(0.86, 0, 0), w);
        head.quaternion.slerp(makeQuat(0.12, Math.sin(now * 1.05) * 0.16, 0), w);
        // Healthy left knee supports weight; injured right leg trails behind flatter
        leftLeg.hip.quaternion.slerp(makeQuat(0.18 + pull * 0.18, 0, -0.08), w);
        leftLeg.knee.quaternion.slerp(makeQuat(-1.52 - pullL * 0.16, 0, 0), w);
        rightLeg.hip.quaternion.slerp(makeQuat(-0.34 + pullR * 0.08, 0.06, 0.09), w);
        rightLeg.knee.quaternion.slerp(makeQuat(-0.46 - pullR * 0.08, 0, 0), w);
        // Forearms alternate bracing & pulling torso forward
        leftArm.shoulder.quaternion.slerp(makeQuat(1.52 - pull * 0.24, 0, -0.10), w);
        leftArm.elbow.quaternion.slerp(makeQuat(0.48 + pullL * 0.24, 0, 0), w);
        rightArm.shoulder.quaternion.slerp(makeQuat(1.56 + pull * 0.18, 0, 0.12), w);
        rightArm.elbow.quaternion.slerp(makeQuat(0.44 + pullR * 0.22, 0, 0), w);
      } else if (activeTrappedPose === 'seated_work') {
        const typeTap = Math.sin(now * 8.5) * 0.045;
        spine.quaternion.slerp(makeQuat(-0.08, 0, 0), w);
        chest.quaternion.slerp(makeQuat(-0.06, 0, 0), w);
        neck.quaternion.slerp(makeQuat(0.08, 0, 0), w);
        head.quaternion.slerp(makeQuat(0.02, Math.sin(now * 0.8) * 0.04, 0), w);
        leftLeg.hip.quaternion.slerp(makeQuat(1.48, 0, -0.05), w);
        rightLeg.hip.quaternion.slerp(makeQuat(1.48, 0, 0.05), w);
        leftLeg.knee.quaternion.slerp(makeQuat(-1.42, 0, 0), w);
        rightLeg.knee.quaternion.slerp(makeQuat(-1.42, 0, 0), w);
        leftArm.shoulder.quaternion.slerp(makeQuat(0.72 + typeTap, -0.16, 0.04), w);
        rightArm.shoulder.quaternion.slerp(makeQuat(0.72 - typeTap, 0.16, -0.04), w);
        leftArm.elbow.quaternion.slerp(makeQuat(1.1, 0, 0), w);
        rightArm.elbow.quaternion.slerp(makeQuat(1.1, 0, 0), w);
      } else if (activeTrappedPose === 'point_lift') {
        // Expressive two-way warning: glancing between player and Lift while waving toward stairwell
        const pulse = Math.sin(now * 5.2) * 0.12;
        const glance = Math.sin(now * 1.9);
        const wave = Math.sin(now * 3.8) * 0.24;
        pelvisYaw = THREE.MathUtils.lerp(pelvisYaw, glance * 0.08, w);
        spine.quaternion.slerp(makeQuat(-0.14, -0.10 + glance * 0.06, 0), w);
        chest.quaternion.slerp(makeQuat(-0.08, -0.10 + glance * 0.08, 0), w);
        neck.quaternion.slerp(makeQuat(0.06, 0.14 - glance * 0.18, 0), w);
        head.quaternion.slerp(makeQuat(0.02, glance * 0.34, 0), w);
        leftLeg.hip.quaternion.slerp(makeQuat(0.24, 0, -0.07), w);
        rightLeg.hip.quaternion.slerp(makeQuat(-0.18, 0, 0.07), w);
        leftLeg.knee.quaternion.slerp(makeQuat(-0.34, 0, 0), w);
        rightLeg.knee.quaternion.slerp(makeQuat(-0.22, 0, 0), w);
        // Right arm points urgently toward elevator; left arm waves protectively toward safe stairwell
        rightArm.shoulder.quaternion.slerp(makeQuat(1.56 + pulse, 0.08, -0.04), w);
        rightArm.elbow.quaternion.slerp(makeQuat(0.14 + Math.max(0, -pulse), 0, 0), w);
        leftArm.shoulder.quaternion.slerp(makeQuat(1.08 + wave * 0.3, -0.26, -0.44 + wave * 0.45), w);
        leftArm.elbow.quaternion.slerp(makeQuat(0.72 + Math.abs(wave) * 0.4, 0, 0), w);
      } else {
        // crouch_cover: tucked kneeling turtle-curl (elbows down by head/knees, hands clasped on nape/crown, rounded back)
        const shiver = Math.sin(now * 11.5) * (0.008 + input.shakeIntensity * 0.014);
        const breath = Math.sin(now * 3.2) * 0.018;
        pelvisPitch = THREE.MathUtils.lerp(pelvisPitch, -1.52, w);
        spine.quaternion.slerp(makeQuat(-0.06 + breath * 0.7, 0, shiver), w);
        chest.quaternion.slerp(makeQuat(-0.10 + breath, 0, shiver * 0.6), w);
        neck.quaternion.slerp(makeQuat(-0.18, 0, 0), w);
        head.quaternion.slerp(makeQuat(-0.22, 0, 0), w);
        leftLeg.hip.quaternion.slerp(makeQuat(0.90, -0.04, -0.07), w);
        rightLeg.hip.quaternion.slerp(makeQuat(0.90, 0.04, 0.07), w);
        leftLeg.knee.quaternion.slerp(makeQuat(-2.26, 0, 0), w);
        rightLeg.knee.quaternion.slerp(makeQuat(-2.26, 0, 0), w);
        leftArm.shoulder.quaternion.slerp(makeQuat(2.38, -0.28, 0.22), w);
        rightArm.shoulder.quaternion.slerp(makeQuat(2.38, 0.28, -0.22), w);
        leftArm.elbow.quaternion.slerp(makeQuat(1.82, 0, 0), w);
        rightArm.elbow.quaternion.slerp(makeQuat(1.82, 0, 0), w);
        leftAnkleOverride = -1.08;
        rightAnkleOverride = -1.08;
        ankleOverrideBlend = Math.max(ankleOverrideBlend, w * 0.95);
      }
    }

    if (poseCrouchWeight > 0.005) {
      const p = poseCrouchWeight;
      // Smoothly ramped crawl stride (zero instant freeze when stopping or pressing E under a desk)
      const gaitScale = smoothstepRange(0.56, 0.96, p) * posture.crawlGaitBlend;
      const swing = Math.sin(posture.crawlPhase) * gaitScale;
      const liftL = Math.max(0, Math.sin(posture.crawlPhase)) * gaitScale;
      const liftR = Math.max(0, -Math.sin(posture.crawlPhase)) * gaitScale;
      const yawRock = Math.sin(posture.crawlPhase) * 0.042 * gaitScale;
      const rollRock = Math.cos(posture.crawlPhase) * 0.022 * gaitScale;

      // Flat horizontal hands-and-knees human crawl (-1.56 rad spine) with slight upward chest curve
      // so head/shoulders stay cleanly below 0.74m desk clearance and hands/knees rest on the floor.
      pelvisPitch = sampleSeg(p, 0.0, -0.22, -0.45, -1.06, -1.56);
      pelvisYaw = yawRock + quakeBrace.pelvisYaw * p;
      pelvisRoll = rollRock + quakeBrace.pelvisRoll * p;

      const chX = sampleSeg(p, 0.0, 0.0, 0.0, 0.06, 0.14) + quakeBrace.chestPitch * p;
      const protectNeckTuck = poseProtectWeight * (1 - poseCoverHoldWeight);
      const neckEndX = THREE.MathUtils.lerp(0.82, 0.56, protectNeckTuck);
      const nkX = sampleSeg(p, 0.0, 0.08, 0.20, 0.48, neckEndX) + quakeBrace.headPitch * 0.45 * p;
      const hdX = sampleSeg(p, 0.0, 0.0, 0.0, 0.04, 0.08) + quakeBrace.headPitch * 0.7 * p;

      // Vertical thighs straight down from hips to knees; horizontal shins back along floor
      const lhX = sampleSeg(p, 0.02, 0.78, 1.48, 0.56, 0.08 + swing * 0.24);
      const lhY = sampleSeg(p, 0.0, 0.0, -0.05, -0.04, -0.03);
      const lhZ = sampleSeg(p, -0.025, -0.04, -0.06, -0.06, -0.06);
      const lkX = sampleSeg(p, -0.04, -0.84, -1.62, -1.56, -1.50 - liftL * 0.14);

      const rhX = sampleSeg(p, 0.02, 0.12, 0.20, 0.12, 0.08 - swing * 0.24);
      const rhZ = sampleSeg(p, 0.025, 0.04, 0.05, 0.06, 0.06);
      const rkX = sampleSeg(p, -0.04, -0.34, -1.48, -1.50, -1.50 - liftR * 0.14);

      const blendW = THREE.MathUtils.smoothstep(p, 0, 0.22);
      spine.quaternion.slerp(
        makeQuat(0.06 + quakeBrace.spinePitch * p, -yawRock * 0.3, quakeBrace.chestRoll * 0.45 * p),
        blendW,
      );
      chest.quaternion.slerp(
        makeQuat(chX, -yawRock * 0.5, -rollRock * 0.5 + quakeBrace.chestRoll * p),
        blendW,
      );
      neck.quaternion.slerp(makeQuat(nkX, 0, 0), blendW);
      head.quaternion.slerp(makeQuat(hdX, 0, 0), blendW);

      leftLeg.hip.quaternion.slerp(makeQuat(lhX, lhY, lhZ), blendW);
      leftLeg.knee.quaternion.slerp(makeQuat(lkX, 0, 0), blendW);
      rightLeg.hip.quaternion.slerp(makeQuat(rhX, 0, rhZ), blendW);
      rightLeg.knee.quaternion.slerp(makeQuat(rkX, 0, 0), blendW);

      if (p > 0.08 && p < 0.96) {
        leftAnkleOverride = sampleSeg(p, 0.0, 0.06, 0.04, -0.38, -1.02);
        rightAnkleOverride = sampleSeg(p, 0.0, -0.14, -0.78, -0.92, -1.02);
        ankleOverrideBlend = Math.min(
          THREE.MathUtils.smoothstep(p, 0.08, 0.24),
          1 - THREE.MathUtils.smoothstep(p, 0.82, 0.96),
        );
      }

      // Always apply crouch/crawl support arms first so Cover-Hold / Protect-Head / Push slerp
      // smoothly over them instead of snapping arms back to standing idle on frame 1!
      const braceWiden = quakeBrace.shoulderWiden * p;
      const lsX = sampleSeg(p, 0.04, 0.24, 0.58, 1.24, 1.56 - swing * 0.24);
      const lsZ = sampleSeg(p, -0.09, -0.10, -0.10, -0.08, -0.08) - braceWiden;
      const leX = sampleSeg(p, 0.18, 0.34, 0.52, 0.36, 0.14 + liftR * 0.22 - liftL * 0.10);

      const rsX = sampleSeg(p, 0.04, 0.06, 0.38, 1.18, 1.56 + swing * 0.24);
      const rsZ = sampleSeg(p, 0.09, 0.10, 0.10, 0.08, 0.08) + braceWiden;
      const reX = sampleSeg(p, 0.18, 0.28, 0.42, 0.34, 0.14 + liftL * 0.22 - liftR * 0.10);

      leftArm.shoulder.quaternion.slerp(makeQuat(lsX, 0, lsZ), blendW);
      leftArm.elbow.quaternion.slerp(makeQuat(leX, 0, 0), blendW);
      rightArm.shoulder.quaternion.slerp(makeQuat(rsX, 0, rsZ), blendW);
      rightArm.elbow.quaternion.slerp(makeQuat(reX, 0, 0), blendW);
    }

    if (poseCoverHoldWeight > 0.008) {
      // COVER + HOLD ON (under desk): low horizontal kneel tucked cleanly beneath 0.74m tabletop
      // with stabilized tremor bracing while right hand grips the sturdy table leg
      const w = poseCoverHoldWeight;
      pelvisPitch = THREE.MathUtils.lerp(pelvisPitch, -1.54, w);
      pelvisYaw = THREE.MathUtils.lerp(pelvisYaw, -0.04 + quakeBrace.pelvisYaw, w);
      pelvisRoll = THREE.MathUtils.lerp(pelvisRoll, quakeBrace.pelvisRoll, w);
      spine.quaternion.slerp(
        makeQuat(0.02 + quakeBrace.spinePitch, 0, quakeBrace.chestRoll * 0.4),
        w,
      );
      chest.quaternion.slerp(
        makeQuat(0.10 + quakeBrace.chestPitch, 0.04, quakeBrace.chestRoll * 0.8),
        w,
      );
      neck.quaternion.slerp(makeQuat(0.72 + quakeBrace.headPitch * 0.4, 0, 0), w);
      head.quaternion.slerp(makeQuat(-0.06 + quakeBrace.headPitch * 0.65, 0, 0), w);
      leftLeg.hip.quaternion.slerp(makeQuat(0.18, 0, -0.08), w);
      rightLeg.hip.quaternion.slerp(makeQuat(0.14, 0, 0.08), w);
      leftLeg.knee.quaternion.slerp(makeQuat(-1.76, 0, 0), w);
      rightLeg.knee.quaternion.slerp(makeQuat(-1.72, 0, 0), w);
      // Right arm reaches straight ahead low to grip sturdy table leg
      rightArm.shoulder.quaternion.slerp(makeQuat(2.04, 0, 0.10), w);
      rightArm.elbow.quaternion.slerp(makeQuat(0.56, 0, 0), w);
      // Left arm tucked neatly over helmet/nape staying well below tabletop clearance
      leftArm.shoulder.quaternion.slerp(makeQuat(2.38, -0.22, 0.22), w);
      leftArm.elbow.quaternion.slerp(makeQuat(1.82, 0, 0), w);
    }

    if (posePushWeight > 0.01 && actionPoseOut) {
      // 8 distinct biomechanically grounded interaction poses (player holds F / touch action)
      const w = posePushWeight;
      pelvisPitch = THREE.MathUtils.lerp(pelvisPitch, actionPoseOut.pelvisPitch, w);
      pelvisYaw = THREE.MathUtils.lerp(pelvisYaw, actionPoseOut.pelvisYaw, w);
      pelvisRoll = THREE.MathUtils.lerp(pelvisRoll, actionPoseOut.pelvisRoll, w);
      spine.quaternion.slerp(makeQuat(actionPoseOut.spine.x, actionPoseOut.spine.y, actionPoseOut.spine.z), w);
      chest.quaternion.slerp(makeQuat(actionPoseOut.chest.x, actionPoseOut.chest.y, actionPoseOut.chest.z), w);
      neck.quaternion.slerp(makeQuat(actionPoseOut.neck.x, actionPoseOut.neck.y, actionPoseOut.neck.z), w);
      head.quaternion.slerp(makeQuat(actionPoseOut.head.x, actionPoseOut.head.y, actionPoseOut.head.z), w);
      leftArm.shoulder.quaternion.slerp(
        makeQuat(actionPoseOut.leftShoulder.x, actionPoseOut.leftShoulder.y, actionPoseOut.leftShoulder.z),
        w,
      );
      leftArm.elbow.quaternion.slerp(makeQuat(actionPoseOut.leftElbow, 0, 0), w);
      rightArm.shoulder.quaternion.slerp(
        makeQuat(actionPoseOut.rightShoulder.x, actionPoseOut.rightShoulder.y, actionPoseOut.rightShoulder.z),
        w,
      );
      rightArm.elbow.quaternion.slerp(makeQuat(actionPoseOut.rightElbow, 0, 0), w);
      leftLeg.hip.quaternion.slerp(
        makeQuat(actionPoseOut.leftHip.x, actionPoseOut.leftHip.y, actionPoseOut.leftHip.z),
        w,
      );
      leftLeg.knee.quaternion.slerp(makeQuat(actionPoseOut.leftKnee, 0, 0), w);
      rightLeg.hip.quaternion.slerp(
        makeQuat(actionPoseOut.rightHip.x, actionPoseOut.rightHip.y, actionPoseOut.rightHip.z),
        w,
      );
      rightLeg.knee.quaternion.slerp(makeQuat(actionPoseOut.rightKnee, 0, 0), w);
      if (actionPoseOut.ankleOverrideBlend > 0.005) {
        const ab = actionPoseOut.ankleOverrideBlend * w;
        if (ab >= ankleOverrideBlend) {
          leftAnkleOverride = actionPoseOut.leftAnkleOverride;
          rightAnkleOverride = actionPoseOut.rightAnkleOverride;
          ankleOverrideBlend = ab;
        }
      }
    }

    if (poseProtectWeight > 0.008) {
      // PROTECT HEAD:
      // - When crawling/crouching: tucked kneeling turtle-curl (rounded low back, head tucked down,
      //   elbows near floor beside knees, hands clasped on nape/crown, reactive tremor bracing).
      // - When standing still: deep flat-footed protective squat (jongkok) covering head/nape.
      // - When walking/evacuating: braced low protective hunch so legs stride naturally while arms shield head!
      const w = poseProtectWeight;
      const deepCrouchKeep = smoothstepRange(0.55, 0.85, poseCrouchWeight);
      const crawlBlendFactor =
        THREE.MathUtils.smoothstep(poseCrouchWeight, 0.22, 0.65) *
        (1 - posture.protectMoveBlend * (1 - deepCrouchKeep));
      const curlW = w * crawlBlendFactor;
      const uprightW = w * (1 - crawlBlendFactor);
      if (uprightW > 0.008) {
        const moveMix = posture.protectMoveBlend;
        const squatLegW = uprightW * (1 - moveMix);
        const walkLegFlexW = uprightW * moveMix * 0.26;

        const spinePitch = THREE.MathUtils.lerp(-0.62, -0.26, moveMix) + quakeBrace.spinePitch;
        const chestPitch = THREE.MathUtils.lerp(-0.16, -0.12, moveMix) + quakeBrace.chestPitch;
        const neckPitch = THREE.MathUtils.lerp(0.16, 0.10, moveMix) + quakeBrace.headPitch * 0.35;
        const headPitch = THREE.MathUtils.lerp(-0.22, -0.16, moveMix) + quakeBrace.headPitch * 0.6;

        pelvisPitch = THREE.MathUtils.lerp(pelvisPitch, 0, uprightW * moveMix);
        pelvisRoll = THREE.MathUtils.lerp(pelvisRoll, quakeBrace.pelvisRoll * 0.85, uprightW);
        spine.quaternion.slerp(makeQuat(spinePitch, 0, quakeBrace.chestRoll * 0.45), uprightW);
        chest.quaternion.slerp(makeQuat(chestPitch, 0, quakeBrace.chestRoll * 0.75), uprightW);
        neck.quaternion.slerp(makeQuat(neckPitch, 0, 0), uprightW);
        head.quaternion.slerp(makeQuat(headPitch, 0, 0), uprightW);

        // Stationary protective squat legs blend smoothly into soft knee flex when walking
        if (squatLegW > 0.008) {
          leftLeg.hip.quaternion.slerp(makeQuat(1.72, -0.16, -0.18), squatLegW);
          rightLeg.hip.quaternion.slerp(makeQuat(1.72, 0.16, 0.18), squatLegW);
          leftLeg.knee.quaternion.slerp(makeQuat(-2.14, 0, 0), squatLegW);
          rightLeg.knee.quaternion.slerp(makeQuat(-2.14, 0, 0), squatLegW);
        }
        if (walkLegFlexW > 0.008) {
          leftLeg.hip.quaternion.slerp(makeQuat(0.30, -0.04, -0.06), walkLegFlexW);
          rightLeg.hip.quaternion.slerp(makeQuat(0.30, 0.04, 0.06), walkLegFlexW);
          leftLeg.knee.quaternion.slerp(makeQuat(-0.42, 0, 0), walkLegFlexW);
          rightLeg.knee.quaternion.slerp(makeQuat(-0.42, 0, 0), walkLegFlexW);
        }

        if (squatLegW >= ankleOverrideBlend && squatLegW > 0.02) {
          leftAnkleOverride = 0.36;
          rightAnkleOverride = 0.36;
          ankleOverrideBlend = squatLegW;
        }
      }
      if (curlW > 0.008) {
        const shiver = Math.sin(now * 11.5) * (0.005 + input.shakeIntensity * 0.011);
        const breath = Math.sin(now * 3.2) * 0.014;
        pelvisPitch = THREE.MathUtils.lerp(pelvisPitch, -1.52, curlW);
        pelvisRoll = THREE.MathUtils.lerp(pelvisRoll, quakeBrace.pelvisRoll * 0.75, curlW);
        pelvisYaw = THREE.MathUtils.lerp(pelvisYaw, quakeBrace.pelvisYaw * 0.6, curlW);
        spine.quaternion.slerp(
          makeQuat(-0.06 + breath * 0.7 + quakeBrace.spinePitch, 0, shiver + quakeBrace.chestRoll * 0.45),
          curlW,
        );
        chest.quaternion.slerp(
          makeQuat(-0.10 + breath + quakeBrace.chestPitch, 0, shiver * 0.6 + quakeBrace.chestRoll * 0.65),
          curlW,
        );
        neck.quaternion.slerp(makeQuat(-0.18 + quakeBrace.headPitch * 0.45, 0, 0), curlW);
        head.quaternion.slerp(makeQuat(-0.22 + quakeBrace.headPitch * 0.65, 0, 0), curlW);
        leftLeg.hip.quaternion.slerp(makeQuat(0.90, -0.04, -0.07), curlW);
        rightLeg.hip.quaternion.slerp(makeQuat(0.90, 0.04, 0.07), curlW);
        leftLeg.knee.quaternion.slerp(makeQuat(-2.26, 0, 0), curlW);
        rightLeg.knee.quaternion.slerp(makeQuat(-2.26, 0, 0), curlW);
        if (curlW >= ankleOverrideBlend) {
          leftAnkleOverride = -1.08;
          rightAnkleOverride = -1.08;
          ankleOverrideBlend = Math.max(ankleOverrideBlend, curlW * 0.95);
        }
      }
      // Apply head-shielding arms ONCE at full poseProtectWeight so hands stay firmly locked
      // over helmet/nape with zero mid-transition droop between squat, walk-hunch, and turtle-curl!
      leftArm.shoulder.quaternion.slerp(makeQuat(2.38, -0.28, 0.22), w);
      rightArm.shoulder.quaternion.slerp(makeQuat(2.38, 0.28, -0.22), w);
      leftArm.elbow.quaternion.slerp(makeQuat(1.82, 0, 0), w);
      rightArm.elbow.quaternion.slerp(makeQuat(1.82, 0, 0), w);
    }

    if (poseJumpWeight > 0.01) {
      // Phased athletic obstacle-vault arc: takeoff drive -> hurdle tuck apex -> landing brace
      const w = poseJumpWeight;
      spine.quaternion.slerp(makeQuat(jumpArc.spinePitch, 0, 0), w);
      chest.quaternion.slerp(makeQuat(jumpArc.chestPitch, 0, 0), w);
      neck.quaternion.slerp(makeQuat(jumpArc.neckPitch, 0, 0), w);
      head.quaternion.slerp(makeQuat(jumpArc.headPitch, 0, 0), w);
      leftLeg.hip.quaternion.slerp(makeQuat(jumpArc.leftHipX, 0, -0.08), w);
      rightLeg.hip.quaternion.slerp(makeQuat(jumpArc.rightHipX, 0, 0.08), w);
      leftLeg.knee.quaternion.slerp(makeQuat(jumpArc.leftKneeX, 0, 0), w);
      rightLeg.knee.quaternion.slerp(makeQuat(jumpArc.rightKneeX, 0, 0), w);
      if (!wantProtect) {
        leftArm.shoulder.quaternion.slerp(
          makeQuat(jumpArc.leftShoulder.x, jumpArc.leftShoulder.y, jumpArc.leftShoulder.z),
          w,
        );
        rightArm.shoulder.quaternion.slerp(
          makeQuat(jumpArc.rightShoulder.x, jumpArc.rightShoulder.y, jumpArc.rightShoulder.z),
          w,
        );
        leftArm.elbow.quaternion.slerp(makeQuat(jumpArc.leftElbow, 0, 0), w);
        rightArm.elbow.quaternion.slerp(makeQuat(jumpArc.rightElbow, 0, 0), w);
      }
      leftAnkleOverride = jumpArc.leftAnkle;
      rightAnkleOverride = jumpArc.rightAnkle;
      ankleOverrideBlend = Math.max(ankleOverrideBlend, w);
    } else if (landingRecovery > 0.02 && !wantTrapped && !wantCrouch && !wantCoverHold && !wantPush) {
      // Soft knee/hip squat cushion absorbing landing momentum
      const lw = jumpArc.landingWeight;
      spine.quaternion.slerp(makeQuat(jumpArc.landingSpinePitch, 0, 0), lw);
      leftLeg.hip.quaternion.slerp(makeQuat(jumpArc.landingHipX, 0, -0.05), lw);
      rightLeg.hip.quaternion.slerp(makeQuat(jumpArc.landingHipX, 0, 0.05), lw);
      leftLeg.knee.quaternion.slerp(makeQuat(jumpArc.landingKneeX, 0, 0), lw);
      rightLeg.knee.quaternion.slerp(makeQuat(jumpArc.landingKneeX, 0, 0), lw);
    }

    // Smoothly blended antalgic limp overlay for rescued injured NPCs
    if (injuredBlend > 0.01 && !wantTrapped && !isRisingFromFloor && !wantCrouch && !wantProtect && !wantPush) {
      const w = injuredBlend;
      const stepDip = input.isMoving ? Math.max(0, Math.sin(limpPhase)) : 0;
      const breath = Math.sin(now * 3.0) * 0.02;
      pelvisRoll = THREE.MathUtils.lerp(pelvisRoll, -0.06 - stepDip * 0.08, w);
      spine.quaternion.slerp(makeQuat(-0.14 - stepDip * 0.08 + breath, -0.05, 0.09 + stepDip * 0.06), w);
      chest.quaternion.slerp(makeQuat(-0.08 + breath * 1.2, -0.06, 0.06), w);
      neck.quaternion.slerp(makeQuat(0.10, 0.04, -0.05), w);
      // Right arm clamped protectively against ribs while left arm balances freely
      rightArm.shoulder.quaternion.slerp(makeQuat(0.68 + stepDip * 0.06, 0.54, -0.28), w);
      rightArm.elbow.quaternion.slerp(makeQuat(1.52 + stepDip * 0.08, 0, 0), w);
      if (input.isMoving) {
        leftArm.shoulder.quaternion.slerp(makeQuat(0.24 - Math.sin(limpPhase) * 0.20, 0, -0.22), w * 0.58);
        leftArm.elbow.quaternion.slerp(makeQuat(0.55, 0, 0), w * 0.58);
      }
    }

    // Subtle protective escort poise & periodic rearward check-in glance when guiding survivors
    if (escortBlend > 0.01) {
      const ew = escortBlend * 0.42;
      const checkPhase = Math.max(0, Math.sin(now * 0.85));
      const checkYaw = checkPhase * checkPhase * 0.28;
      spine.quaternion.slerp(makeQuat(-0.06, checkYaw * 0.2, 0), ew);
      neck.quaternion.slerp(makeQuat(0.03, checkYaw * 0.45, 0), ew);
      head.quaternion.slerp(makeQuat(0, checkYaw * 0.55, 0), ew);
      if (input.isMoving) {
        leftArm.shoulder.quaternion.slerp(makeQuat(0.52, -0.08, -0.22), ew * 0.6);
        leftArm.elbow.quaternion.slerp(makeQuat(0.88, 0, 0), ew * 0.6);
      }
    }

    // Responsive evacuation sprint lean, turn banking, and alert head glancing
    if (
      !wantTrapped &&
      !isRisingFromFloor &&
      !wantCoverHold &&
      !wantCrouch &&
      !wantPush &&
      !wantJump &&
      (Math.abs(locoPlan.sprintLeanX) > 0.005 ||
        Math.abs(locoPlan.bankRoll) > 0.005 ||
        Math.abs(locoPlan.franticHeadYaw) > 0.005)
    ) {
      const bankW = Math.min(1, 9.5 * dt);
      pelvisRoll = THREE.MathUtils.lerp(pelvisRoll, pelvisRoll + locoPlan.bankRoll, 0.72);
      if (poseProtectWeight < 0.35) {
        spine.quaternion.slerp(
          makeQuat(locoPlan.sprintLeanX, locoPlan.franticHeadYaw * 0.14, locoPlan.shoulderRoll),
          bankW,
        );
        chest.quaternion.slerp(
          makeQuat(locoPlan.sprintLeanX * 0.5, locoPlan.franticHeadYaw * 0.18, locoPlan.shoulderRoll * 0.8),
          bankW,
        );
        neck.quaternion.slerp(
          makeQuat(-locoPlan.sprintLeanX * 0.42, locoPlan.franticHeadYaw * 0.48, -locoPlan.shoulderRoll * 0.35),
          bankW,
        );
        head.quaternion.slerp(
          makeQuat(-locoPlan.sprintLeanX * 0.28, locoPlan.franticHeadYaw * 0.62, 0),
          bankW,
        );
      } else {
        // Head-shielding sprinters still lean subtly into turns & forward motion
        spine.quaternion.slerp(
          makeQuat(-0.28 + locoPlan.sprintLeanX * 0.45, 0, locoPlan.shoulderRoll * 0.9),
          bankW * 0.65,
        );
      }
    }

    // Subtle tremor body sway during strong shaking
    if (input.shakeIntensity > 0.25 && !wantTrapped && !wantCoverHold && !wantCrouch && !isRisingFromFloor) {
      const jitter = Math.sin(now * 18.0) * 0.04 * input.shakeIntensity;
      chest.quaternion.slerp(makeQuat(jitter, 0, jitter * 0.9), Math.min(1, 5 * dt));
    }

    // Desynchronized breathing, weight shift & alert glance for standing/waiting NPCs and player
    if (
      !wantTrapped &&
      !isRisingFromFloor &&
      poseTrappedWeight <= 0.01 &&
      poseCrouchWeight <= 0.01 &&
      !wantCoverHold &&
      !wantPush &&
      !wantProtect &&
      !input.isInjured &&
      escortBlend <= 0.25
    ) {
      const breath = Math.sin(now * 2.3) * 0.016;
      const isNpcRole = role !== 'player' && role !== 'player_child';
      const sway = isNpcRole && !input.isMoving ? Math.sin(now * 0.9) * 0.028 : 0;
      const glance = isNpcRole && !input.isMoving ? Math.sin(now * 0.55) * 0.16 : 0;
      pelvisRoll = THREE.MathUtils.lerp(pelvisRoll, sway, 0.5);
      chest.quaternion.slerp(makeQuat(breath, sway * 0.4, -sway * 0.5), Math.min(1, 6 * dt));
      neck.quaternion.slerp(makeQuat(-breath * 0.5, glance * 0.4, 0), Math.min(1, 6 * dt));
      head.quaternion.slerp(makeQuat(0, glance * 0.6, 0), Math.min(1, 6 * dt));
    }

    const trappedCrouch =
      activeTrappedPose === 'crouch_cover' || activeTrappedPose === 'crawl_injured';
    const crouchBlend = Math.max(
      poseCrouchWeight,
      poseCoverHoldWeight,
      trappedCrouch ? poseTrappedWeight : 0,
      isRisingFromFloor && lastGroundedPose !== 'injured_sit' ? 1 - npcRiseProgress : 0,
    );
    const crawlArmSupportFactor =
      smoothstepRange(0.55, 0.92, poseCrouchWeight) *
      (1 - poseCoverHoldWeight) *
      (1 - poseProtectWeight);
    const handGroundBlend = Math.max(
      crawlArmSupportFactor,
      activeTrappedPose === 'crawl_injured' ? poseTrappedWeight : 0,
    );
    const forearmGroundBlend = Math.max(
      handGroundBlend,
      smoothstepRange(0.32, 0.78, poseCrouchWeight) *
        Math.max(poseProtectWeight, poseCoverHoldWeight * 0.85),
      trappedCrouch ? poseTrappedWeight : 0,
    );
    rocketbox?.syncFromDriver(driverJoints, {
      dt,
      isAirborne: Boolean(input.isAirborne),
      crouchBlend,
      isSeated: activeTrappedPose === 'seated_work' && poseTrappedWeight > 0.5,
      isInjuredSit:
        (activeTrappedPose === 'injured_sit' && poseTrappedWeight > 0.5) ||
        (isRisingFromFloor && lastGroundedPose === 'injured_sit' && npcRiseProgress < 0.35),
      isCrawling:
        crawlArmSupportFactor > 0.5 ||
        (activeTrappedPose === 'crawl_injured' && poseTrappedWeight > 0.5),
      isTurtleProtect:
        (poseCrouchWeight > 0.35 && poseProtectWeight > 0.35) ||
        (activeTrappedPose === 'crouch_cover' && poseTrappedWeight > 0.5),
      handGroundBlend,
      forearmGroundBlend,
      leftAnkleOverride,
      rightAnkleOverride,
      ankleOverrideBlend,
      pelvisPitch,
      pelvisYaw,
      pelvisRoll,
    });
  };

  const setVisible = (visible: boolean) => {
    root.visible = visible;
    if (visible) {
      maybeRetryLoad();
    }
  };

  const reset = () => {
    Object.values(actions).forEach((a) => a.stop());
    currentLocomotion = 'idle';
    actions.idle.reset().setEffectiveWeight(1).play();
    smoothedSpeed = 0;
    wasAirborne = false;
    airTimeSec = 0;
    landingRecovery = 0;
    injuredBlend = 0;
    escortBlend = 0;
    limpPhase = 0;
    posture.crouchWeight = 0;
    posture.coverHoldWeight = 0;
    posture.protectWeight = 0;
    posture.protectMoveBlend = 0;
    posture.crawlGaitBlend = 0;
    posture.crawlPhase = 0;
    posture.quakeBraceBlend = 0;
    posture.currentHipY = 0.94;
    posePushWeight = 0;
    activeActionPose = 'push_door';
    poseJumpWeight = 0;
    poseTrappedWeight = 0;
    activeTrappedPose = 'none';
    npcRiseProgress = 1;
    wasGroundedTrapped = false;
    lastGroundedPose = 'none';
    hips.position.set(0, 0.94, 0);
    rocketbox?.syncFromDriver(driverJoints);
    if (loadFailed) {
      clearRetryTimer();
      retryCount = 0;
      ensureLoaded();
    }
  };

  const dispose = () => {
    disposed = true;
    clearRetryTimer();
    // Detach shared Rocketbox GLB clone BEFORE traversing procedural meshes for disposal
    if (rocketbox) {
      rocketbox.dispose();
      rocketbox = null;
    }
    mixer.stopAllAction();
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry.dispose();
        const mat = mesh.material;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else mat.dispose();
      }
    });
  };

  return {
    root,
    hips,
    spine,
    chest,
    neck,
    head,
    leftShoulder: leftArm.shoulder,
    leftElbow: leftArm.elbow,
    rightShoulder: rightArm.shoulder,
    rightElbow: rightArm.elbow,
    leftHip: leftLeg.hip,
    leftKnee: leftLeg.knee,
    rightHip: rightLeg.hip,
    rightKnee: rightLeg.knee,
    update,
    setVisible,
    ensureLoaded,
    isModelLoaded: () => loadSucceeded,
    reset,
    dispose,
  };
}
