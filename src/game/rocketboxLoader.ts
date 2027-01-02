import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

export const ROCKETBOX_PLAYER_URL = '/assets/rocketbox/Construction_Male_06.low.glb';

export const ROCKETBOX_NPC_URLS = {
  worker: '/assets/rocketbox/Business_Male_03.low.glb',
  floor4: '/assets/rocketbox/Business_Male_02.low.glb',
  medic: '/assets/rocketbox/Medical_Male_01.low.glb',
  floor2: '/assets/rocketbox/Security_Male_01.low.glb',
  floor1: '/assets/rocketbox/Male_Adult_17.low.glb',
  tech: '/assets/rocketbox/Business_Male_06.low.glb',
  exec: '/assets/rocketbox/Business_Female_01.low.glb',
  noc: '/assets/rocketbox/Business_Female_02.low.glb',
  male03: '/assets/rocketbox/Male_Adult_03.low.glb',
  admin: '/assets/rocketbox/Business_Female_03.low.glb',
  female02: '/assets/rocketbox/Female_Adult_02.low.glb',
  // Legacy aliases kept for reference/backward compatibility
  floor3: '/assets/rocketbox/Business_Male_06.low.glb',
  female01: '/assets/rocketbox/Female_Adult_01.low.glb',
  male07: '/assets/rocketbox/Construction_Male_07.low.glb',
  male08: '/assets/rocketbox/Construction_Male_08.low.glb',
} as const;

export const ROCKETBOX_CHILD_URLS = {
  male: '/assets/rocketbox/Male_Child_01.low.glb',
  female: '/assets/rocketbox/Female_Child_01.low.glb',
} as const;

export interface DriverJoints {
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
}

export interface RocketboxSyncState {
  dt: number;
  isAirborne: boolean;
  crouchBlend: number; // 0..1 for hands-and-knees crawl / kneel / crouch_cover / crawl_injured
  isSeated: boolean;
  isInjuredSit: boolean;
  isCrawling: boolean;
  isTurtleProtect?: boolean;
  handGroundBlend?: number;
  forearmGroundBlend?: number;
  leftAnkleOverride?: number;
  rightAnkleOverride?: number;
  ankleOverrideBlend?: number;
  pelvisPitch?: number;
  pelvisYaw?: number;
  pelvisRoll?: number;
}

export interface RocketboxCharacterInstance {
  modelPivot: THREE.Group;
  syncFromDriver: (joints: DriverJoints, state?: RocketboxSyncState) => void;
  dispose: () => void;
}

interface CalibratedBone {
  bone: THREE.Object3D;
  restLocalQuat: THREE.Quaternion;
  parentRestCharQuat: THREE.Quaternion;
  parentRestCharQuatInv: THREE.Quaternion;
}

// Reusable scratch objects to guarantee zero GC allocations inside the render loop
const _deltaQ = new THREE.Quaternion();
const _invNeckQ = new THREE.Quaternion();
const _pelvisQ = new THREE.Quaternion();
const _invPelvisQ = new THREE.Quaternion();
const _hipQ = new THREE.Quaternion();
const _footQ = new THREE.Quaternion();
const _tmpEuler = new THREE.Euler();
const _tmpDir = new THREE.Vector3();
const _tmpPosA = new THREE.Vector3();
const _tmpPosB = new THREE.Vector3();
const _tmpPivotPos = new THREE.Vector3();
const _tmpPivotScale = new THREE.Vector3();
const _tmpParentQ = new THREE.Quaternion();
const _tmpParentQInv = new THREE.Quaternion();
const _targetDown = new THREE.Vector3(0, -1, 0);
const _tmpBox = new THREE.Box3();

const PROCEDURAL_HIP_REST_Y = 0.94;
const DEFAULT_SYNC_STATE: RocketboxSyncState = {
  dt: 0.016,
  isAirborne: false,
  crouchBlend: 0,
  isSeated: false,
  isInjuredSit: false,
  isCrawling: false,
};

// Priority concurrency queue & per-URL cache so each GLB is downloaded cleanly
// without overwhelming mobile connections alongside Poly Haven requests.
const gltfCache = new Map<string, Promise<GLTF>>();

function getRocketboxMaxConcurrent(): number {
  if (typeof window === 'undefined') return 4;
  const isSmallOrTouch =
    window.innerWidth < 768 ||
    Boolean(window.matchMedia?.('(pointer: coarse)')?.matches);
  return isSmallOrTouch ? 2 : 4;
}

const ROCKETBOX_MAX_ATTEMPTS = 3;
let activeRocketboxLoads = 0;
interface QueuedRocketboxTask {
  highPriority: boolean;
  run: () => void;
}
const rocketboxQueue: QueuedRocketboxTask[] = [];

function pumpRocketboxQueue(): void {
  const maxConcurrent = getRocketboxMaxConcurrent();
  while (activeRocketboxLoads < maxConcurrent && rocketboxQueue.length > 0) {
    const next = rocketboxQueue.shift();
    if (!next) break;
    activeRocketboxLoads += 1;
    next.run();
  }
}

function enqueueRocketboxTask<T>(fn: () => Promise<T>, highPriority: boolean): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const task: QueuedRocketboxTask = {
      highPriority,
      run: () => {
        fn()
          .then(resolve, reject)
          .finally(() => {
            activeRocketboxLoads = Math.max(0, activeRocketboxLoads - 1);
            pumpRocketboxQueue();
          });
      },
    };
    if (highPriority) {
      const insertIdx = rocketboxQueue.findIndex((item) => !item.highPriority);
      if (insertIdx === -1) rocketboxQueue.push(task);
      else rocketboxQueue.splice(insertIdx, 0, task);
    } else {
      rocketboxQueue.push(task);
    }
    pumpRocketboxQueue();
  });
}

function createIsolatedLoader(): GLTFLoader {
  const loader = new GLTFLoader();
  loader.setCrossOrigin('anonymous');
  loader.setMeshoptDecoder(MeshoptDecoder);
  return loader;
}

async function loadSingleGltf(
  url: string,
  timeoutMs: number,
  cacheMode: RequestCache = 'default',
): Promise<GLTF> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  let buffer: ArrayBuffer;
  try {
    const [res] = await Promise.all([
      fetch(url, { signal: controller.signal, cache: cacheMode }),
      MeshoptDecoder?.ready ?? Promise.resolve(),
    ]);
    if (!res.ok) {
      throw new Error(`Rocketbox HTTP ${res.status} (${url})`);
    }
    buffer = await res.arrayBuffer();
  } catch (err) {
    if (timedOut) {
      throw new Error(`Rocketbox GLTF timeout (${url})`);
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
  }

  const loader = createIsolatedLoader();
  return await new Promise<GLTF>((resolve, reject) => {
    loader.parse(buffer, '/assets/rocketbox/', resolve, reject);
  });
}

function delayMs(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

async function fetchRocketboxGltf(
  url: string,
  highPriority = false,
  timeoutMs = 20000,
): Promise<GLTF> {
  let cached = gltfCache.get(url);
  if (!cached) {
    cached = enqueueRocketboxTask(async () => {
      let lastErr: unknown;
      for (let attempt = 1; attempt <= ROCKETBOX_MAX_ATTEMPTS; attempt++) {
        try {
          const gltf = await loadSingleGltf(url, timeoutMs, attempt > 1 ? 'reload' : 'default');
          gltf.scene.traverse((child) => {
            const mesh = child as THREE.Mesh;
            if (!mesh.isMesh) return;
            if (mesh.geometry) {
              mesh.geometry.userData.__sharedCache = true;
            }
            const mat = mesh.material;
            if (Array.isArray(mat)) {
              for (const m of mat) {
                if (m) m.userData.__sharedCache = true;
              }
            } else if (mat) {
              mat.userData.__sharedCache = true;
            }
          });
          return gltf;
        } catch (err) {
          lastErr = err;
          if (attempt < ROCKETBOX_MAX_ATTEMPTS) {
            await delayMs(attempt * 800);
          }
        }
      }
      throw lastErr;
    }, highPriority).catch((err) => {
      gltfCache.delete(url);
      throw err;
    });
    gltfCache.set(url, cached);
  }
  return cached;
}

function alignBoneDirection(
  root: THREE.Object3D,
  bone: THREE.Object3D | undefined,
  child: THREE.Object3D | undefined,
  targetCharDir: THREE.Vector3,
): void {
  if (!bone || !child || !bone.parent) return;
  root.updateMatrixWorld(true);
  bone.getWorldPosition(_tmpPosA);
  child.getWorldPosition(_tmpPosB);
  _tmpDir.subVectors(_tmpPosB, _tmpPosA);
  if (_tmpDir.lengthSq() < 1e-8) return;
  _tmpDir.normalize();

  _deltaQ.setFromUnitVectors(_tmpDir, targetCharDir);
  bone.parent.getWorldQuaternion(_tmpParentQ);
  _tmpParentQInv.copy(_tmpParentQ).invert();
  bone.quaternion.premultiply(_tmpParentQInv.multiply(_deltaQ).multiply(_tmpParentQ));
  root.updateMatrixWorld(true);
}

function calibrateBone(
  root: THREE.Object3D,
  bone: THREE.Object3D | undefined,
): CalibratedBone | null {
  if (!bone || !bone.parent) return null;
  root.updateMatrixWorld(true);
  const parentRestCharQuat = bone.parent.getWorldQuaternion(new THREE.Quaternion());
  return {
    bone,
    restLocalQuat: bone.quaternion.clone(),
    parentRestCharQuat,
    parentRestCharQuatInv: parentRestCharQuat.clone().invert(),
  };
}

function applyCharacterDelta(entry: CalibratedBone | null, driverQuat: THREE.Quaternion): void {
  if (!entry) return;
  entry.bone.quaternion
    .copy(entry.parentRestCharQuatInv)
    .multiply(driverQuat)
    .multiply(entry.parentRestCharQuat)
    .multiply(entry.restLocalQuat);
}

function getEulerX(quat: THREE.Quaternion): number {
  _tmpEuler.setFromQuaternion(quat, 'XYZ');
  return _tmpEuler.x;
}

function getRelativeY(bone: THREE.Object3D | undefined, pivotWorldY: number): number {
  if (!bone) return Infinity;
  bone.getWorldPosition(_tmpPosA);
  return _tmpPosA.y - pivotWorldY;
}

/**
 * Loads and clones a Rocketbox Bip01 GLB character, normalizes its facing to -Z,
 * relaxes its A-pose arms/legs to match our procedural CharacterRig rest pose,
 * decouples clavicles from neck rotation, applies pose-aware ankle flex, and
 * grounds feet/knees/hands dynamically with zero GC allocations per frame.
 */
export async function loadRocketboxCharacter(
  url: string,
  allowShadows: boolean,
  highPriority = false,
): Promise<RocketboxCharacterInstance> {
  const gltf = await fetchRocketboxGltf(url, highPriority);
  const clonedScene = SkeletonUtils.clone(gltf.scene);

  // Configure meshes & PBR materials safely (preserve cached textures/geometries)
  clonedScene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = allowShadows;
    mesh.receiveShadow = allowShadows;
    mesh.frustumCulled = false;

    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of mats) {
      if (!mat) continue;
      const std = mat as THREE.MeshStandardMaterial;
      if (std.map) {
        std.map.colorSpace = THREE.SRGBColorSpace;
        std.map.anisotropy = Math.max(std.map.anisotropy, 4);
      }
      if (std.normalMap) {
        std.normalMap.anisotropy = Math.max(std.normalMap.anisotropy, 4);
      }
      if (std.roughnessMap) {
        std.roughnessMap.anisotropy = Math.max(std.roughnessMap.anisotropy, 4);
      }
    }
  });

  // Wrap model inside modelPivot rotated PI around Y so GLB (+Z forward) faces game forward (-Z)
  const modelPivot = new THREE.Group();
  modelPivot.name = 'rocketboxModelPivot';
  modelPivot.rotation.y = Math.PI;
  modelPivot.add(clonedScene);

  // Calibrate inside an isolated identity-rotated parent so rest quaternions stay world-yaw invariant
  const calibRoot = new THREE.Group();
  calibRoot.add(modelPivot);
  calibRoot.updateMatrixWorld(true);

  // Ground feet flush on y = 0 based on actual mesh bounds
  _tmpBox.setFromObject(clonedScene);
  if (Number.isFinite(_tmpBox.min.y) && Math.abs(_tmpBox.min.y) < 0.5) {
    clonedScene.position.y -= _tmpBox.min.y;
  }
  calibRoot.updateMatrixWorld(true);

  const byName = (name: string): THREE.Object3D | undefined =>
    clonedScene.getObjectByName(name) ??
    clonedScene.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(name));

  // Relax A-pose arms and legs straight down (-Y) so CharacterRig deltas map 1:1
  alignBoneDirection(calibRoot, byName('Bip01 L UpperArm'), byName('Bip01 L Forearm'), _targetDown);
  alignBoneDirection(calibRoot, byName('Bip01 L Forearm'), byName('Bip01 L Hand'), _targetDown);
  alignBoneDirection(calibRoot, byName('Bip01 R UpperArm'), byName('Bip01 R Forearm'), _targetDown);
  alignBoneDirection(calibRoot, byName('Bip01 R Forearm'), byName('Bip01 R Hand'), _targetDown);
  alignBoneDirection(calibRoot, byName('Bip01 L Thigh'), byName('Bip01 L Calf'), _targetDown);
  alignBoneDirection(calibRoot, byName('Bip01 L Calf'), byName('Bip01 L Foot'), _targetDown);
  alignBoneDirection(calibRoot, byName('Bip01 R Thigh'), byName('Bip01 R Calf'), _targetDown);
  alignBoneDirection(calibRoot, byName('Bip01 R Calf'), byName('Bip01 R Foot'), _targetDown);

  const pelvisBone = byName('Bip01 Pelvis');
  const pelvisRestPos = pelvisBone ? pelvisBone.position.clone() : new THREE.Vector3(0, 0.895, 0);
  const hipScale = pelvisRestPos.y / PROCEDURAL_HIP_REST_Y;

  // Ground contact probe bones
  const lToeBone = byName('Bip01 L Toe0');
  const rToeBone = byName('Bip01 R Toe0');
  const lFootBone = byName('Bip01 L Foot');
  const rFootBone = byName('Bip01 R Foot');
  const lKneeBone = byName('Bip01 L Calf');
  const rKneeBone = byName('Bip01 R Calf');
  const lForearmBone = byName('Bip01 L Forearm');
  const rForearmBone = byName('Bip01 R Forearm');
  const lHandBone = byName('Bip01 L Hand');
  const rHandBone = byName('Bip01 R Hand');

  // Note: In Rocketbox Bip01:
  // 1) Thighs are parented under "Bip01 Spine", NOT "Bip01 Pelvis" -> drive lean on Spine1/Spine2!
  // 2) Clavicles are parented under "Bip01 Neck", NOT "Bip01 Spine2" -> counter-rotate by inverse(neck)!
  const bindings = {
    pelvis: calibrateBone(calibRoot, pelvisBone),
    spine: calibrateBone(calibRoot, byName('Bip01 Spine1')),
    chest: calibrateBone(calibRoot, byName('Bip01 Spine2')),
    neck: calibrateBone(calibRoot, byName('Bip01 Neck')),
    head: calibrateBone(calibRoot, byName('Bip01 Head')),
    leftClavicle: calibrateBone(calibRoot, byName('Bip01 L Clavicle')),
    rightClavicle: calibrateBone(calibRoot, byName('Bip01 R Clavicle')),
    leftShoulder: calibrateBone(calibRoot, byName('Bip01 L UpperArm')),
    leftElbow: calibrateBone(calibRoot, byName('Bip01 L Forearm')),
    rightShoulder: calibrateBone(calibRoot, byName('Bip01 R UpperArm')),
    rightElbow: calibrateBone(calibRoot, byName('Bip01 R Forearm')),
    leftHip: calibrateBone(calibRoot, byName('Bip01 L Thigh')),
    leftKnee: calibrateBone(calibRoot, byName('Bip01 L Calf')),
    leftFoot: calibrateBone(calibRoot, lFootBone),
    rightHip: calibrateBone(calibRoot, byName('Bip01 R Thigh')),
    rightKnee: calibrateBone(calibRoot, byName('Bip01 R Calf')),
    rightFoot: calibrateBone(calibRoot, rFootBone),
  };

  const missingBindings = Object.entries(bindings)
    .filter(([, entry]) => !entry)
    .map(([key]) => key);
  if (!pelvisBone || missingBindings.length > 0) {
    console.warn(`Rocketbox rig (${url}) missing bones:`, {
      pelvis: Boolean(pelvisBone),
      missingBindings,
    });
  }

  // Detach from temporary calibration root so caller can mount inside CharacterRig.root
  calibRoot.remove(modelPivot);

  let groundOffsetY = 0;

  const syncFromDriver = (joints: DriverJoints, state: RocketboxSyncState = DEFAULT_SYNC_STATE) => {
    if (pelvisBone) {
      // Model pivot is rotated PI around Y, so flip X/Z offsets into GLB local space
      pelvisBone.position.set(
        pelvisRestPos.x - joints.hips.position.x * hipScale,
        joints.hips.position.y * hipScale,
        pelvisRestPos.z - joints.hips.position.z * hipScale,
      );
    }

    // Rotate actual Bip01 Pelvis flat during crawl so there is no artificial 27cm lower-back hump,
    // then counter-rotate thighs so leg angles remain cleanly in upright character space.
    const pPitch = state.pelvisPitch ?? 0;
    const pYaw = state.pelvisYaw ?? 0;
    const pRoll = state.pelvisRoll ?? 0;
    _tmpEuler.set(pPitch, pYaw, pRoll, 'XYZ');
    _pelvisQ.setFromEuler(_tmpEuler);
    _invPelvisQ.copy(_pelvisQ).invert();
    applyCharacterDelta(bindings.pelvis, _pelvisQ);

    applyCharacterDelta(bindings.spine, joints.spine.quaternion);
    applyCharacterDelta(bindings.chest, joints.chest.quaternion);
    applyCharacterDelta(bindings.neck, joints.neck.quaternion);
    applyCharacterDelta(bindings.head, joints.head.quaternion);

    // CRITICAL: Keep shoulders anchored to the chest (Spine2) instead of moving with Neck tilts
    _invNeckQ.copy(joints.neck.quaternion).invert();
    applyCharacterDelta(bindings.leftClavicle, _invNeckQ);
    applyCharacterDelta(bindings.rightClavicle, _invNeckQ);

    applyCharacterDelta(bindings.leftShoulder, joints.leftShoulder.quaternion);
    applyCharacterDelta(bindings.leftElbow, joints.leftElbow.quaternion);
    applyCharacterDelta(bindings.rightShoulder, joints.rightShoulder.quaternion);
    applyCharacterDelta(bindings.rightElbow, joints.rightElbow.quaternion);

    _hipQ.copy(_invPelvisQ).multiply(joints.leftHip.quaternion);
    applyCharacterDelta(bindings.leftHip, _hipQ);
    applyCharacterDelta(bindings.leftKnee, joints.leftKnee.quaternion);

    _hipQ.copy(_invPelvisQ).multiply(joints.rightHip.quaternion);
    applyCharacterDelta(bindings.rightHip, _hipQ);
    applyCharacterDelta(bindings.rightKnee, joints.rightKnee.quaternion);

    // Pose-aware ankle flex so feet roll heel-to-toe when walking, rest flat when seated,
    // support independent front-flat / rear-relaxed ankles during half-kneeling stand-up,
    // and rest instep flat behind horizontal shins during quadruped crawling.
    const lLegPitch = getEulerX(joints.leftHip.quaternion) + getEulerX(joints.leftKnee.quaternion);
    const rLegPitch = getEulerX(joints.rightHip.quaternion) + getEulerX(joints.rightKnee.quaternion);

    const standAnkleL = THREE.MathUtils.clamp(-lLegPitch * (state.isSeated ? 1.0 : 0.7), -0.65, 0.65);
    const standAnkleR = THREE.MathUtils.clamp(-rLegPitch * (state.isSeated ? 1.0 : 0.7), -0.65, 0.65);

    let targetAnkleL = state.isInjuredSit
      ? -0.25
      : THREE.MathUtils.lerp(standAnkleL, -1.05, state.crouchBlend);
    let targetAnkleR = state.isInjuredSit
      ? -0.25
      : THREE.MathUtils.lerp(standAnkleR, -1.05, state.crouchBlend);

    const overrideBlend = state.ankleOverrideBlend ?? 0;
    if (overrideBlend > 0.001) {
      if (state.leftAnkleOverride !== undefined) {
        targetAnkleL = THREE.MathUtils.lerp(targetAnkleL, state.leftAnkleOverride, overrideBlend);
      }
      if (state.rightAnkleOverride !== undefined) {
        targetAnkleR = THREE.MathUtils.lerp(targetAnkleR, state.rightAnkleOverride, overrideBlend);
      }
    }

    targetAnkleL = THREE.MathUtils.clamp(targetAnkleL, -1.45, 0.65);
    targetAnkleR = THREE.MathUtils.clamp(targetAnkleR, -1.45, 0.65);

    _tmpEuler.set(targetAnkleL, 0, 0, 'XYZ');
    _footQ.setFromEuler(_tmpEuler);
    applyCharacterDelta(bindings.leftFoot, _footQ);

    _tmpEuler.set(targetAnkleR, 0, 0, 'XYZ');
    _footQ.setFromEuler(_tmpEuler);
    applyCharacterDelta(bindings.rightFoot, _footQ);

    // Smooth world-invariant vertical grounding (boneWorldY - pivotWorldY cancels parent height)
    let targetGroundOffset = 0;
    if (!state.isAirborne) {
      modelPivot.updateMatrixWorld(true);
      modelPivot.getWorldPosition(_tmpPivotPos);
      const pivotY = _tmpPivotPos.y;

      const footMargin = THREE.MathUtils.lerp(0.095, 0.045, state.crouchBlend);
      let minY = Math.min(
        getRelativeY(lToeBone, pivotY) - 0.015,
        getRelativeY(rToeBone, pivotY) - 0.015,
        getRelativeY(lFootBone, pivotY) - footMargin,
        getRelativeY(rFootBone, pivotY) - footMargin,
      );

      // Continuous ground-contact probe blending avoids vertical bob/pop during crouch transitions
      const kneeGroundBlend = THREE.MathUtils.smoothstep(state.crouchBlend, 0.16, 0.44);
      if (kneeGroundBlend > 0.001) {
        const kneeMinY = Math.min(
          getRelativeY(lKneeBone, pivotY) - 0.055,
          getRelativeY(rKneeBone, pivotY) - 0.055,
        );
        if (kneeMinY < minY) {
          minY = THREE.MathUtils.lerp(minY, kneeMinY, kneeGroundBlend);
        }

        const forearmBlend =
          state.forearmGroundBlend !== undefined
            ? THREE.MathUtils.clamp(state.forearmGroundBlend, 0, 1)
            : state.isCrawling || state.isTurtleProtect
              ? kneeGroundBlend
              : 0;
        if (forearmBlend > 0.001) {
          const forearmMinY = Math.min(
            getRelativeY(lForearmBone, pivotY) - 0.044,
            getRelativeY(rForearmBone, pivotY) - 0.044,
          );
          if (forearmMinY < minY) {
            minY = THREE.MathUtils.lerp(minY, forearmMinY, forearmBlend);
          }
        }

        const handBlend =
          state.handGroundBlend !== undefined
            ? THREE.MathUtils.clamp(state.handGroundBlend, 0, 1)
            : state.isCrawling
              ? kneeGroundBlend
              : 0;
        if (handBlend > 0.001) {
          const handMinY = Math.min(
            getRelativeY(lHandBone, pivotY) - 0.032,
            getRelativeY(rHandBone, pivotY) - 0.032,
          );
          if (handMinY < minY) {
            minY = THREE.MathUtils.lerp(minY, handMinY, handBlend);
          }
        }
      } else if (state.isInjuredSit) {
        minY = Math.min(minY, getRelativeY(pelvisBone, pivotY) - 0.13);
      }

      if (Number.isFinite(minY)) {
        let scaleY = 1;
        if (modelPivot.parent) {
          modelPivot.parent.getWorldScale(_tmpPivotScale);
          if (Number.isFinite(_tmpPivotScale.y) && _tmpPivotScale.y > 0.05) {
            scaleY = _tmpPivotScale.y;
          }
        }
        targetGroundOffset = THREE.MathUtils.clamp(-minY / scaleY, -0.22, 0.22);
      }
    }

    const dt = Math.min(Math.max(state.dt || 0.016, 0.001), 0.05);
    groundOffsetY = THREE.MathUtils.damp(groundOffsetY, targetGroundOffset, 12.5, dt);
    modelPivot.position.y = groundOffsetY;
  };

  const dispose = () => {
    // Only detach clone & dispose SkeletonUtils-created skeleton bones/matrices.
    // Shared geometries/materials from gltfCache must stay intact for other clones.
    modelPivot.removeFromParent();
    clonedScene.traverse((obj) => {
      const skinned = obj as THREE.SkinnedMesh;
      if (skinned.isSkinnedMesh && skinned.skeleton) {
        skinned.skeleton.dispose();
      }
    });
  };

  return { modelPivot, syncFromDriver, dispose };
}
