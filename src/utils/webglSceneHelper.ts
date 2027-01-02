import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { FloorId } from '../game/earthquakeEngine';
import {
  classifyDeviceTier,
  getRenderQualityProfile,
  IDEAL_GAME_FPS,
  type DeviceTier,
  type RenderQualityProfile,
} from '../game/renderPerf';
import type { OfficeMaterials } from '../game/sceneBuilders';
import {
  createProceduralPBR,
  createSoftParticleTexture,
  disposePBRSet,
  loadPolyHavenHDRI,
  loadPolyHavenTexture,
  type PBRMaterialMaps,
  type TextureKind,
} from './polyHavenLoader';

export const SCENE_TEXTURE_KINDS: readonly TextureKind[] = [
  'concreteWall',
  'floorTile',
  'woodOak',
  'ceilingTile',
  'brushedMetal',
  'rugFabric',
  'asphalt',
  'rubble',
  'fabric',
] as const;

export function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas').getContext('webgl2');
    if (!probe) return true;
    const ext = probe.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
    const gpu = String(probe.getParameter(param));
    probe.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function detectDeviceQuality(isSoftwareGl: boolean): {
  tier: DeviceTier;
  profile: RenderQualityProfile;
  isMobileOrTablet: boolean;
  isPhone: boolean;
} {
  const hasCoarsePointer = Boolean(window.matchMedia?.('(pointer: coarse)').matches);
  const maxTouchPoints = typeof navigator !== 'undefined' ? (navigator.maxTouchPoints ?? 0) : 0;
  const tier = classifyDeviceTier({
    width: window.innerWidth,
    height: window.innerHeight,
    hasCoarsePointer,
    maxTouchPoints,
    isSoftwareGl,
  });
  const profile = getRenderQualityProfile(tier, window.devicePixelRatio || 1);
  return {
    tier,
    profile,
    isMobileOrTablet: tier === 'phone' || tier === 'tablet',
    isPhone: tier === 'phone',
  };
}

export function configureMountedWebGLRenderer(
  renderer: THREE.WebGLRenderer,
  mount: HTMLDivElement,
  initialDpr: number,
): void {
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.setPixelRatio(initialDpr);
  renderer.setSize(
    mount.clientWidth || window.innerWidth,
    mount.clientHeight || window.innerHeight,
  );
  renderer.shadowMap.enabled = false;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.setAttribute('data-testid', 'game-canvas');
  mount.appendChild(renderer.domElement);
}

export function createAdaptiveDprController(
  isSoftwareGl: boolean,
  isMobile: boolean,
  profile?: RenderQualityProfile,
) {
  const fallbackProfile =
    profile ?? getRenderQualityProfile(isSoftwareGl ? 'software' : isMobile ? 'phone' : 'desktop', window.devicePixelRatio || 1);
  const baseMaxDpr = fallbackProfile.maxDpr;
  const minAdaptiveDpr = fallbackProfile.minDpr;
  let currentDpr = fallbackProfile.initialDpr;
  let ewmaFrameMs = 1000 / Math.max(1, fallbackProfile.targetFps);
  let ewmaWorkMs = 8.0;
  let dprAdjustCooldown = 3.5;

  return {
    getInitialDpr: () => currentDpr,
    getCurrentDpr: () => currentDpr,
    step: (
      rawDt: number,
      dt: number,
      renderer: THREE.WebGLRenderer,
      workMs?: number,
      targetFps = IDEAL_GAME_FPS,
    ) => {
      if (isSoftwareGl || rawDt <= 0.001 || rawDt >= 0.14) return;
      const targetFrameMs = 1000 / Math.max(1, targetFps);
      ewmaFrameMs = ewmaFrameMs * 0.92 + rawDt * 1000 * 0.08;
      if (typeof workMs === 'number' && Number.isFinite(workMs)) {
        ewmaWorkMs = ewmaWorkMs * 0.9 + Math.min(80, Math.max(0, workMs)) * 0.1;
      }
      dprAdjustCooldown -= dt;
      if (dprAdjustCooldown <= 0) {
        const droppingFrames = ewmaFrameMs > targetFrameMs * 1.28;
        const heavyWork = typeof workMs === 'number' && ewmaWorkMs > targetFrameMs * 0.68;
        const smoothHeadroom =
          ewmaFrameMs <= targetFrameMs * 1.1 &&
          (typeof workMs !== 'number' || ewmaWorkMs < targetFrameMs * 0.36);

        if ((droppingFrames || heavyWork) && currentDpr > minAdaptiveDpr + 0.02) {
          currentDpr = Math.max(minAdaptiveDpr, Number((currentDpr - 0.12).toFixed(2)));
          renderer.setPixelRatio(currentDpr);
          dprAdjustCooldown = 3.5;
        } else if (smoothHeadroom && currentDpr < baseMaxDpr - 0.02) {
          currentDpr = Math.min(baseMaxDpr, Number((currentDpr + 0.08).toFixed(2)));
          renderer.setPixelRatio(currentDpr);
          dprAdjustCooldown = 5.5;
        }
      }
    },
  };
}

export function createTextureWarmupQueue() {
  const warmedTextures = new WeakSet<THREE.Texture>();
  const pendingGpuTextures: THREE.Texture[] = [];

  const enqueueTexture = (tex: THREE.Texture | null | undefined) => {
    if (!tex || warmedTextures.has(tex)) return;
    warmedTextures.add(tex);
    pendingGpuTextures.push(tex);
  };

  const enqueueObjectTextures = (root: THREE.Object3D) => {
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || !mesh.material) return;
      const matsList = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const rawMat of matsList) {
        const mat = rawMat as THREE.MeshStandardMaterial;
        enqueueTexture(mat.map);
        enqueueTexture(mat.normalMap);
        enqueueTexture(mat.roughnessMap);
        enqueueTexture(mat.metalnessMap);
        enqueueTexture(mat.aoMap);
        enqueueTexture(mat.emissiveMap);
        enqueueTexture(mat.alphaMap);
      }
    });
  };

  const flushBatch = (renderer: THREE.WebGLRenderer, budget: number) => {
    for (let u = 0; u < budget && pendingGpuTextures.length > 0; u++) {
      const tex = pendingGpuTextures.shift();
      if (!tex) break;
      try {
        renderer.initTexture(tex);
      } catch {
        // Ignore disposed or unsupported texture uploads
      }
    }
  };

  return {
    enqueueTexture,
    enqueueObjectTextures,
    flushBatch,
    pendingCount: () => pendingGpuTextures.length,
  };
}

export interface SceneMaterialKit {
  mats: OfficeMaterials;
  pbrSets: Record<TextureKind, PBRMaterialMaps>;
  particleTex: THREE.CanvasTexture;
  envTotal: number;
  getEnvDone: () => number;
  isEnvQueued: () => boolean;
  kickOffEnvironmentAssets: () => void;
  dispose: () => void;
}

export function createSceneMaterialKit(params: {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  maxAnisotropy: number;
  isDisposed: () => boolean;
  enqueueTexture: (tex: THREE.Texture | null | undefined) => void;
  onAssetSourcePolyhaven: () => void;
  onProgressStep: () => void;
}): SceneMaterialKit {
  const {
    renderer,
    scene,
    maxAnisotropy,
    isDisposed,
    enqueueTexture,
    onAssetSourcePolyhaven,
    onProgressStep,
  } = params;

  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const envScene = new RoomEnvironment();
  const envTarget = pmremGenerator.fromScene(envScene, 0.04);
  envScene.dispose();
  scene.environment = envTarget.texture;
  scene.environmentIntensity = 0.44;
  pmremGenerator.dispose();

  const pbrSets: Record<TextureKind, PBRMaterialMaps> = {
    concreteWall: createProceduralPBR('concreteWall', maxAnisotropy),
    floorTile: createProceduralPBR('floorTile', maxAnisotropy),
    woodOak: createProceduralPBR('woodOak', maxAnisotropy),
    ceilingTile: createProceduralPBR('ceilingTile', maxAnisotropy),
    brushedMetal: createProceduralPBR('brushedMetal', maxAnisotropy),
    rugFabric: createProceduralPBR('rugFabric', maxAnisotropy),
    asphalt: createProceduralPBR('asphalt', maxAnisotropy),
    rubble: createProceduralPBR('rubble', maxAnisotropy),
    fabric: createProceduralPBR('fabric', maxAnisotropy),
  };

  const mats: OfficeMaterials = {
    wall: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: pbrSets.concreteWall.map,
      roughnessMap: pbrSets.concreteWall.roughnessMap,
      normalMap: pbrSets.concreteWall.normalMap,
      aoMap: pbrSets.concreteWall.aoMap,
      aoMapIntensity: 0.75,
      roughness: 0.92,
      metalness: 0.04,
    }),
    floor: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: pbrSets.floorTile.map,
      roughnessMap: pbrSets.floorTile.roughnessMap,
      normalMap: pbrSets.floorTile.normalMap,
      aoMap: pbrSets.floorTile.aoMap,
      aoMapIntensity: 0.72,
      roughness: 0.86,
      metalness: 0.04,
      envMapIntensity: 0.35,
    }),
    wood: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: pbrSets.woodOak.map,
      roughnessMap: pbrSets.woodOak.roughnessMap,
      normalMap: pbrSets.woodOak.normalMap,
      aoMap: pbrSets.woodOak.aoMap,
      aoMapIntensity: 0.8,
      roughness: 0.64,
      metalness: 0.04,
    }),
    ceiling: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: pbrSets.ceilingTile.map,
      roughnessMap: pbrSets.ceilingTile.roughnessMap,
      normalMap: pbrSets.ceilingTile.normalMap,
      aoMap: pbrSets.ceilingTile.aoMap,
      aoMapIntensity: 0.8,
      roughness: 0.95,
      metalness: 0.02,
    }),
    metal: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: pbrSets.brushedMetal.map,
      roughnessMap: pbrSets.brushedMetal.roughnessMap,
      normalMap: pbrSets.brushedMetal.normalMap,
      aoMap: pbrSets.brushedMetal.aoMap,
      roughness: 0.36,
      metalness: 0.82,
    }),
    rug: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: pbrSets.rugFabric.map,
      roughnessMap: pbrSets.rugFabric.roughnessMap,
      normalMap: pbrSets.rugFabric.normalMap,
      aoMap: pbrSets.rugFabric.aoMap,
      roughness: 0.95,
      metalness: 0.02,
    }),
    asphalt: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: pbrSets.asphalt.map,
      roughnessMap: pbrSets.asphalt.roughnessMap,
      normalMap: pbrSets.asphalt.normalMap,
      aoMap: pbrSets.asphalt.aoMap,
      aoMapIntensity: 0.78,
      roughness: 0.92,
      metalness: 0.04,
    }),
    rubble: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: pbrSets.rubble.map,
      roughnessMap: pbrSets.rubble.roughnessMap,
      normalMap: pbrSets.rubble.normalMap,
      aoMap: pbrSets.rubble.aoMap,
      aoMapIntensity: 0.82,
      roughness: 0.94,
      metalness: 0.04,
    }),
    fabric: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: pbrSets.fabric.map,
      roughnessMap: pbrSets.fabric.roughnessMap,
      normalMap: pbrSets.fabric.normalMap,
      aoMap: pbrSets.fabric.aoMap,
      roughness: 0.88,
      metalness: 0.03,
    }),
  };

  const matByKind: Record<TextureKind, THREE.MeshStandardMaterial> = {
    concreteWall: mats.wall,
    floorTile: mats.floor,
    woodOak: mats.wood,
    ceilingTile: mats.ceiling,
    brushedMetal: mats.metal,
    rugFabric: mats.rug,
    asphalt: mats.asphalt,
    rubble: mats.rubble,
    fabric: mats.fabric,
  };

  const particleTex = createSoftParticleTexture(64);
  const envTotal = SCENE_TEXTURE_KINDS.length + 1;
  let envQueued = false;
  let envDone = 0;
  let loadedHdrEnv: THREE.Texture | null = null;

  const kickOffEnvironmentAssets = () => {
    if (envQueued || isDisposed()) return;
    envQueued = true;
    SCENE_TEXTURE_KINDS.forEach((kind) => {
      void loadPolyHavenTexture(kind, maxAnisotropy)
        .then((loaded) => {
          if (isDisposed()) {
            disposePBRSet(loaded);
            return;
          }
          if (loaded.source === 'polyhaven') {
            const prev = pbrSets[kind];
            pbrSets[kind] = loaded;
            const m = matByKind[kind];
            m.map = loaded.map;
            m.roughnessMap = loaded.roughnessMap;
            m.normalMap = loaded.normalMap;
            m.aoMap = loaded.aoMap;
            m.needsUpdate = true;
            enqueueTexture(loaded.map);
            enqueueTexture(loaded.roughnessMap);
            enqueueTexture(loaded.normalMap);
            enqueueTexture(loaded.aoMap);
            disposePBRSet(prev);
            onAssetSourcePolyhaven();
          } else {
            disposePBRSet(loaded);
          }
        })
        .finally(() => {
          envDone += 1;
          if (!isDisposed()) onProgressStep();
        });
    });

    void loadPolyHavenHDRI('modern_evening_street', renderer, 35000, isDisposed)
      .then((hdrMap) => {
        if (!hdrMap) return;
        if (isDisposed()) {
          hdrMap.dispose();
          return;
        }
        loadedHdrEnv = hdrMap;
        scene.environment = hdrMap;
        scene.environmentIntensity = 0.56;
        envTarget.dispose();
        onAssetSourcePolyhaven();
      })
      .finally(() => {
        envDone += 1;
        if (!isDisposed()) onProgressStep();
      });
  };

  const dispose = () => {
    SCENE_TEXTURE_KINDS.forEach((k) => disposePBRSet(pbrSets[k]));
    particleTex.dispose();
    if (loadedHdrEnv) {
      loadedHdrEnv.dispose();
    } else {
      envTarget.dispose();
    }
  };

  return {
    mats,
    pbrSets,
    particleTex,
    envTotal,
    getEnvDone: () => envDone,
    isEnvQueued: () => envQueued,
    kickOffEnvironmentAssets,
    dispose,
  };
}

export function freezeStaticSubtree(root: THREE.Object3D, excludeSet?: Set<THREE.Object3D>): void {
  root.traverse((obj) => {
    if (excludeSet?.has(obj)) return;
    if ((obj as THREE.Light).isLight || (obj as THREE.Points).isPoints) return;
    obj.matrixAutoUpdate = false;
    obj.updateMatrix();
  });
}

const _occTmpBox = new THREE.Box3();
const _occTmpSize = new THREE.Vector3();

export function collectStructuralOccluders(group: THREE.Group): THREE.Object3D[] {
  const list: THREE.Object3D[] = [];
  group.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    if (!mat || (mat as THREE.Material & { transparent?: boolean }).transparent) return;
    const n = mesh.name.toLowerCase();
    if (
      n.includes('decal') ||
      n.includes('shard') ||
      n.includes('glass') ||
      n.includes('light') ||
      n.includes('ring')
    ) {
      return;
    }
    _occTmpBox.setFromObject(mesh);
    _occTmpBox.getSize(_occTmpSize);
    const wideAxes =
      (_occTmpSize.x > 0.45 ? 1 : 0) +
      (_occTmpSize.y > 0.45 ? 1 : 0) +
      (_occTmpSize.z > 0.45 ? 1 : 0);
    const maxAxis = Math.max(_occTmpSize.x, _occTmpSize.y, _occTmpSize.z);
    if (wideAxes >= 2 && maxAxis >= 1.25) {
      list.push(mesh);
    }
  });
  return list;
}

export function createNavigationVisuals(scene: THREE.Scene) {
  const beaconGroup = new THREE.Group();
  const beaconRingMat = new THREE.MeshBasicMaterial({
    color: 0xf5a623,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });
  const beaconRing = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.46, 28), beaconRingMat);
  beaconRing.rotation.x = -Math.PI / 2;
  beaconGroup.add(beaconRing);
  const beaconBeamMat = new THREE.MeshBasicMaterial({
    color: 0xf5a623,
    transparent: true,
    opacity: 0.11,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const beaconBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.26, 0.78, 16, 1, true),
    beaconBeamMat,
  );
  beaconBeam.position.y = 0.39;
  beaconGroup.add(beaconBeam);
  beaconGroup.visible = false;
  scene.add(beaconGroup);

  const objBeaconGeo = new THREE.RingGeometry(0.36, 0.48, 28);
  const objBeaconMat = new THREE.MeshBasicMaterial({
    color: 0xf5a623,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const objBeaconMesh = new THREE.Mesh(objBeaconGeo, objBeaconMat);
  objBeaconMesh.rotation.x = -Math.PI / 2;
  objBeaconMesh.renderOrder = 5;
  objBeaconMesh.visible = false;
  scene.add(objBeaconMesh);

  const CHEVRON_COUNT = 12;
  const chevronShape = new THREE.Shape();
  chevronShape.moveTo(0, 0.25);
  chevronShape.lineTo(0.25, -0.14);
  chevronShape.lineTo(0.11, -0.14);
  chevronShape.lineTo(0, 0.05);
  chevronShape.lineTo(-0.11, -0.14);
  chevronShape.lineTo(-0.25, -0.14);
  chevronShape.closePath();
  const chevronGeo = new THREE.ShapeGeometry(chevronShape);
  chevronGeo.rotateX(Math.PI / 2);

  const chevronHaloShape = new THREE.Shape();
  chevronHaloShape.moveTo(0, 0.38);
  chevronHaloShape.lineTo(0.38, -0.22);
  chevronHaloShape.lineTo(0.14, -0.22);
  chevronHaloShape.lineTo(0, 0.01);
  chevronHaloShape.lineTo(-0.14, -0.22);
  chevronHaloShape.lineTo(-0.38, -0.22);
  chevronHaloShape.closePath();
  const chevronHaloGeo = new THREE.ShapeGeometry(chevronHaloShape);
  chevronHaloGeo.rotateX(Math.PI / 2);

  const chevronMeshes: Array<{
    mesh: THREE.Mesh;
    mat: THREE.MeshBasicMaterial;
    halo: THREE.Mesh;
    haloMat: THREE.MeshBasicMaterial;
  }> = [];
  for (let i = 0; i < CHEVRON_COUNT; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xf5a623,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.NormalBlending,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const mesh = new THREE.Mesh(chevronGeo, mat);
    mesh.renderOrder = 6;
    mesh.visible = false;
    scene.add(mesh);

    const haloMat = new THREE.MeshBasicMaterial({
      color: 0xf5a623,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const halo = new THREE.Mesh(chevronHaloGeo, haloMat);
    halo.renderOrder = 5;
    halo.visible = false;
    scene.add(halo);

    chevronMeshes.push({ mesh, mat, halo, haloMat });
  }

  const trailRibbonGeo = new THREE.PlaneGeometry(0.14, 1);
  trailRibbonGeo.rotateX(-Math.PI / 2);
  const trailRibbons: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial }> = [];
  for (let i = 0; i < CHEVRON_COUNT + 1; i++) {
    const rMat = new THREE.MeshBasicMaterial({
      color: 0x00ff88,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.NormalBlending,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const rMesh = new THREE.Mesh(trailRibbonGeo, rMat);
    rMesh.renderOrder = 4;
    rMesh.visible = false;
    scene.add(rMesh);
    trailRibbons.push({ mesh: rMesh, mat: rMat });
  }
  const trailPointsScratch: Array<{ x: number; z: number }> = Array.from(
    { length: CHEVRON_COUNT + 1 },
    () => ({ x: 0, z: 0 }),
  );

  const interactFocusGroup = new THREE.Group();
  const interactFocusRingGeo = new THREE.RingGeometry(0.46, 0.62, 28);
  const interactFocusRingMat = new THREE.MeshBasicMaterial({
    color: 0xf5a623,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });
  const interactFocusRing = new THREE.Mesh(interactFocusRingGeo, interactFocusRingMat);
  interactFocusRing.rotation.x = -Math.PI / 2;
  interactFocusGroup.add(interactFocusRing);
  const interactFocusHaloMat = new THREE.MeshBasicMaterial({
    color: 0xf5a623,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
  });
  const interactFocusHalo = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.42, 0.95, 18, 1, true),
    interactFocusHaloMat,
  );
  interactFocusHalo.position.y = 0.48;
  interactFocusGroup.add(interactFocusHalo);
  interactFocusGroup.visible = false;
  scene.add(interactFocusGroup);

  const hideAll = () => {
    beaconGroup.visible = false;
    objBeaconMesh.visible = false;
    interactFocusGroup.visible = false;
    for (const c of chevronMeshes) {
      c.mesh.visible = false;
      c.halo.visible = false;
    }
    for (const r of trailRibbons) r.mesh.visible = false;
  };

  const setChevronColors = (hex: number) => {
    for (const ch of chevronMeshes) {
      ch.mat.color.setHex(hex);
    }
  };

  const updateNavigationVisuals = (params: {
    showObjective: boolean;
    totalTime: number;
    playerX: number;
    playerZ: number;
    activeFloor: FloorId;
    activeFloorY: number;
    targetX: number;
    targetZ: number;
    targetFloor: FloorId;
    targetFloorY: number;
    targetKind: string;
    beaconHex: number;
    chevronHex: number;
    waypoints: Array<{ x: number; z: number }>;
    isDarkTrail: boolean;
    isPanicTrail: boolean;
    computeChevronAngle: (dx: number, dz: number) => number;
    activeInteractNode: { x: number; z: number; y: number; type: string } | null;
    activeInteractEligible: boolean;
  }) => {
    const {
      showObjective,
      totalTime,
      playerX,
      playerZ,
      activeFloor,
      activeFloorY,
      targetX,
      targetZ,
      targetFloor,
      targetFloorY,
      targetKind,
      beaconHex,
      chevronHex,
      waypoints,
      isDarkTrail,
      isPanicTrail,
      computeChevronAngle,
      activeInteractNode,
      activeInteractEligible,
    } = params;

    if (showObjective) {
      beaconGroup.visible = true;
      beaconGroup.position.set(targetX, targetFloorY + 0.03, targetZ);
      beaconRingMat.color.setHex(beaconHex);
      beaconBeamMat.color.setHex(beaconHex);
      const beaconDist = Math.hypot(playerX - targetX, playerZ - targetZ);
      beaconBeamMat.opacity =
        targetFloor === activeFloor
          ? Math.min(0.14, Math.max(0, (beaconDist - 0.9) * 0.08))
          : 0.12;
      beaconRingMat.opacity =
        targetFloor === activeFloor && beaconDist < 0.9 ? 0.35 : 0.78;
      beaconRing.scale.setScalar(1 + Math.sin(totalTime * 4.2) * 0.14);
    } else {
      beaconGroup.visible = false;
    }

    const showObjRing = showObjective && targetKind !== 'npc';
    objBeaconMesh.visible = showObjRing;
    if (showObjRing) {
      objBeaconMesh.position.set(targetX, targetFloorY + 0.034, targetZ);
      objBeaconMesh.scale.setScalar(1 + Math.sin(totalTime * 4.2) * 0.12);
      objBeaconMat.color.setHex(beaconHex);
      objBeaconMat.opacity = 0.56 + Math.sin(totalTime * 4.2) * 0.22;
    }

    if (showObjective && targetFloor === activeFloor) {
      const glowBoost = isDarkTrail ? 1.55 : isPanicTrail ? 1.32 : 1.0;
      const pulseSpeed = isDarkTrail || isPanicTrail ? 7.4 : 5.2;
      const chevY = activeFloorY + 0.045;
      const ribbonY = activeFloorY + 0.036;
      let placed = 0;
      let prevX = playerX;
      let prevZ = playerZ;
      const stepMeters = 1.1;
      let trailCount = 1;
      trailPointsScratch[0].x = playerX;
      trailPointsScratch[0].z = playerZ;

      for (const wp of waypoints) {
        const segDx = wp.x - prevX;
        const segDz = wp.z - prevZ;
        const segLen = Math.hypot(segDx, segDz);
        if (segLen > 0.85) {
          const dirAngle = computeChevronAngle(segDx, segDz);
          const startD = placed === 0 ? 0.95 : 0.35;
          for (let d = startD; d < segLen - 0.45 && placed < CHEVRON_COUNT; d += stepMeters) {
            const t = d / segLen;
            const cx = prevX + segDx * t;
            const cz = prevZ + segDz * t;
            const slot = chevronMeshes[placed];
            const wave = 0.5 + 0.5 * Math.sin(totalTime * pulseSpeed - placed * 0.72);
            const coreOpacity = Math.min(0.98, (0.56 + wave * 0.4) * (glowBoost > 1 ? 1.12 : 1));
            const haloOpacity = Math.min(0.86, (0.2 + wave * 0.34) * glowBoost);
            const haloScale = 1 + wave * (isDarkTrail || isPanicTrail ? 0.22 : 0.12);

            slot.mesh.visible = true;
            slot.mesh.position.set(cx, chevY, cz);
            slot.mesh.rotation.y = dirAngle;
            slot.mat.color.setHex(chevronHex);
            slot.mat.opacity = coreOpacity;

            slot.halo.visible = true;
            slot.halo.position.set(cx, chevY - 0.004, cz);
            slot.halo.rotation.y = dirAngle;
            slot.halo.scale.setScalar(haloScale);
            slot.haloMat.color.setHex(chevronHex);
            slot.haloMat.opacity = haloOpacity;

            const tp = trailPointsScratch[trailCount];
            tp.x = cx;
            tp.z = cz;
            trailCount += 1;
            placed += 1;
          }
        }
        prevX = wp.x;
        prevZ = wp.z;
        if (placed >= CHEVRON_COUNT) break;
      }
      for (let i = placed; i < CHEVRON_COUNT; i++) {
        chevronMeshes[i].mesh.visible = false;
        chevronMeshes[i].halo.visible = false;
      }

      let ribbonIdx = 0;
      for (let i = 0; i < trailCount - 1 && ribbonIdx < trailRibbons.length; i++) {
        const a = trailPointsScratch[i];
        const b = trailPointsScratch[i + 1];
        const rdx = b.x - a.x;
        const rdz = b.z - a.z;
        const rLen = Math.hypot(rdx, rdz);
        if (rLen < 0.2 || rLen > 4.5) continue;
        const r = trailRibbons[ribbonIdx];
        const rWave = 0.5 + 0.5 * Math.sin(totalTime * pulseSpeed - i * 0.72);
        r.mesh.visible = true;
        r.mesh.position.set((a.x + b.x) * 0.5, ribbonY, (a.z + b.z) * 0.5);
        r.mesh.rotation.y = Math.atan2(rdx, rdz);
        r.mesh.scale.set(isDarkTrail || isPanicTrail ? 1.35 : 1.0, 1, rLen);
        r.mat.color.setHex(chevronHex);
        r.mat.opacity = Math.min(0.68, (0.28 + rWave * 0.24) * glowBoost);
        ribbonIdx += 1;
      }
      for (let i = ribbonIdx; i < trailRibbons.length; i++) {
        trailRibbons[i].mesh.visible = false;
      }
    } else {
      for (const c of chevronMeshes) {
        c.mesh.visible = false;
        c.halo.visible = false;
      }
      for (const r of trailRibbons) r.mesh.visible = false;
    }

    if (showObjective && activeInteractNode) {
      interactFocusGroup.visible = true;
      interactFocusGroup.position.set(
        activeInteractNode.x,
        activeInteractNode.y + 0.044,
        activeInteractNode.z,
      );
      const focusHex = !activeInteractEligible
        ? 0xff5a4f
        : activeInteractNode.type === 'npc_rescue' || activeInteractNode.type === 'medkit'
          ? 0x00c462
          : 0xf5a623;
      interactFocusRingMat.color.setHex(focusHex);
      interactFocusHaloMat.color.setHex(focusHex);
      interactFocusRing.scale.setScalar(1 + Math.sin(totalTime * 6.0) * 0.14);
      interactFocusRingMat.opacity = activeInteractEligible
        ? 0.65 + Math.sin(totalTime * 6.0) * 0.25
        : 0.72;
      interactFocusHaloMat.opacity = activeInteractEligible
        ? 0.18 + Math.sin(totalTime * 6.0) * 0.08
        : 0.14;
    } else {
      interactFocusGroup.visible = false;
    }
  };

  const dispose = () => {
    objBeaconGeo.dispose();
    objBeaconMat.dispose();
    chevronGeo.dispose();
    chevronHaloGeo.dispose();
    for (const c of chevronMeshes) {
      c.mat.dispose();
      c.haloMat.dispose();
    }
    trailRibbonGeo.dispose();
    for (const r of trailRibbons) r.mat.dispose();
    interactFocusRingGeo.dispose();
    interactFocusRingMat.dispose();
    interactFocusHalo.geometry.dispose();
    interactFocusHaloMat.dispose();
    beaconRing.geometry.dispose();
    beaconRingMat.dispose();
    beaconBeam.geometry.dispose();
    beaconBeamMat.dispose();
  };

  return {
    hideAll,
    setChevronColors,
    updateNavigationVisuals,
    dispose,
  };
}

export function createPlasterDustEmitter(scene: THREE.Scene, isMobile: boolean) {
  const count = isMobile ? 48 : 84;
  const positions = new Float32Array(count * 3);
  const speeds = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 10;
    positions[i * 3 + 1] = Math.random() * 3.1;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 10;
    speeds[i] = 0.25 + Math.random() * 0.48;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color: 0xd8d1c5,
    size: 0.075,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.visible = false;
  scene.add(points);

  return {
    reset: () => {
      points.visible = false;
      mat.opacity = 0;
    },
    update: (params: {
      yardDustActive: boolean;
      isCourtyard: boolean;
      dustOpacity: number;
      quakeIntensity: number;
      aftershockActive: boolean;
      noiseX: number;
      noiseZ: number;
      playerX: number;
      groundY: number;
      playerZ: number;
      dt: number;
    }) => {
      const show = (!params.isCourtyard && params.dustOpacity > 0.03) || params.yardDustActive;
      points.visible = show;
      if (!show) return;
      mat.opacity = params.yardDustActive
        ? Math.min(0.62, 0.26 + params.quakeIntensity * 0.42 + (params.aftershockActive ? 0.16 : 0))
        : Math.min(0.46, params.dustOpacity * 0.44);
      const attr = geo.attributes.position as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      const swayX = params.yardDustActive
        ? -1.45 - params.quakeIntensity * 2.2
        : params.noiseX * 3.5;
      const swayZ = params.noiseZ * (params.yardDustActive ? 2.4 : 3.5);
      for (let i = 0; i < count; i++) {
        const idx = i * 3;
        arr[idx] += swayX * params.dt;
        arr[idx + 1] -=
          speeds[i] * (params.yardDustActive ? 0.55 : 0.65 + params.dustOpacity * 1.1) * params.dt;
        arr[idx + 2] += swayZ * params.dt;
        if (params.yardDustActive) {
          if (arr[idx + 1] < 0.08 || arr[idx] < -14.5) {
            arr[idx] = -5.15 - Math.random() * 1.1;
            arr[idx + 1] = 1.6 + Math.random() * 4.2;
            arr[idx + 2] = (Math.random() - 0.5) * 10.5;
          }
        } else if (arr[idx + 1] < params.groundY + 0.1 || arr[idx + 1] > params.groundY + 3.25) {
          arr[idx] = params.playerX + (Math.random() - 0.5) * 11;
          arr[idx + 1] = params.groundY + 2.65 + Math.random() * 0.55;
          arr[idx + 2] = params.playerZ + (Math.random() - 0.5) * 11;
        }
      }
      attr.needsUpdate = true;
    },
    dispose: () => {
      geo.dispose();
      mat.dispose();
      scene.remove(points);
    },
  };
}

export function createAmbientAndBreachDust(
  scene: THREE.Scene,
  particleTex: THREE.Texture,
  isMobile: boolean,
  baseFloorY: number,
  roomHeight: number,
) {
  const dustCount = isMobile ? 56 : 128;
  const dustPositions = new Float32Array(dustCount * 3);
  const dustSpeeds = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    dustPositions[i * 3] = (Math.random() - 0.5) * 10 - 0.2;
    dustPositions[i * 3 + 1] = baseFloorY + Math.random() * roomHeight;
    dustPositions[i * 3 + 2] = -3.6 + Math.random() * 11.2;
    dustSpeeds[i * 3] = (Math.random() - 0.5) * 0.48;
    dustSpeeds[i * 3 + 1] = 0.28 + Math.random() * 0.65;
    dustSpeeds[i * 3 + 2] = (Math.random() - 0.5) * 0.48;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
  const dustMat = new THREE.PointsMaterial({
    color: 0xd9d1c5,
    size: 0.06,
    map: particleTex,
    transparent: true,
    opacity: 0.09,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const ambientPoints = new THREE.Points(dustGeo, dustMat);
  scene.add(ambientPoints);

  const breachCount = isMobile ? 22 : 42;
  const breachPos = new Float32Array(breachCount * 3);
  const breachVel = new Float32Array(breachCount * 3);
  const breachLife = new Float32Array(breachCount);
  for (let i = 0; i < breachCount; i++) {
    breachPos[i * 3 + 1] = -20;
    breachLife[i] = 0;
  }
  const breachGeo = new THREE.BufferGeometry();
  breachGeo.setAttribute('position', new THREE.BufferAttribute(breachPos, 3));
  const breachMat = new THREE.PointsMaterial({
    color: 0xd9cfc1,
    size: 0.16,
    map: particleTex,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const breachPoints = new THREE.Points(breachGeo, breachMat);
  scene.add(breachPoints);
  let breachCursor = 0;

  const resetBreach = () => {
    for (let i = 0; i < breachCount; i++) {
      breachPos[i * 3 + 1] = -20;
      breachLife[i] = 0;
    }
    breachGeo.attributes.position.needsUpdate = true;
  };

  const emitDoorDust = (centerX: number, baseElev: number, doorZ: number, count: number, speedScale: number) => {
    for (let k = 0; k < count; k++) {
      const i = breachCursor;
      breachCursor = (breachCursor + 1) % breachCount;
      const i3 = i * 3;
      breachPos[i3] = centerX + (Math.random() - 0.5) * 1.1;
      breachPos[i3 + 1] = baseElev + 0.4 + Math.random() * 1.9;
      breachPos[i3 + 2] = doorZ + (Math.random() - 0.5) * 0.28;
      breachVel[i3] = (Math.random() - 0.5) * 1.8 * speedScale;
      breachVel[i3 + 1] = (0.4 + Math.random() * 1.2) * speedScale;
      breachVel[i3 + 2] = (Math.random() > 0.35 ? -1 : 1) * (0.6 + Math.random() * 1.5) * speedScale;
      breachLife[i] = 0.55 + Math.random() * 0.65;
    }
    breachGeo.attributes.position.needsUpdate = true;
  };

  const spawnRubbleBurst = (x: number, y: number, z: number, count: number, spread = 1.2) => {
    for (let k = 0; k < count; k++) {
      const i = breachCursor;
      breachCursor = (breachCursor + 1) % breachCount;
      const i3 = i * 3;
      breachPos[i3] = x + (Math.random() - 0.5) * spread;
      breachPos[i3 + 1] = y + (Math.random() - 0.35) * 0.55;
      breachPos[i3 + 2] = z + (Math.random() - 0.5) * spread;
      breachVel[i3] = (Math.random() - 0.5) * 1.9;
      breachVel[i3 + 1] = -0.35 - Math.random() * 0.9;
      breachVel[i3 + 2] = (Math.random() - 0.5) * 1.9;
      breachLife[i] = 0.8 + Math.random() * 0.85;
    }
    breachGeo.attributes.position.needsUpdate = true;
  };

  const step = (params: {
    opacity: number;
    size: number;
    turbulence: number;
    fallSpeed: number;
    noiseX: number;
    noiseZ: number;
    playerX: number;
    groundY: number;
    playerZ: number;
    dt: number;
  }) => {
    dustMat.opacity = params.opacity;
    dustMat.size = params.size;
    for (let i = 0; i < dustCount; i++) {
      const i3 = i * 3;
      dustPositions[i3] += (dustSpeeds[i3] * params.turbulence + params.noiseX * 18) * params.dt;
      dustPositions[i3 + 1] -= dustSpeeds[i3 + 1] * params.fallSpeed * params.dt;
      dustPositions[i3 + 2] += (dustSpeeds[i3 + 2] * params.turbulence + params.noiseZ * 18) * params.dt;
      if (dustPositions[i3 + 1] < params.groundY - 0.3 || dustPositions[i3 + 1] > params.groundY + roomHeight + 0.6) {
        dustPositions[i3 + 1] = params.groundY + roomHeight;
        dustPositions[i3] = params.playerX + (Math.random() - 0.5) * 10.5;
        dustPositions[i3 + 2] = params.playerZ + (Math.random() - 0.5) * 10.5;
      }
    }
    dustGeo.attributes.position.needsUpdate = true;

    let anyBreachDust = false;
    for (let i = 0; i < breachCount; i++) {
      if (breachLife[i] <= 0) continue;
      anyBreachDust = true;
      breachLife[i] -= params.dt;
      const i3 = i * 3;
      if (breachLife[i] <= 0) {
        breachPos[i3 + 1] = -20;
      } else {
        breachPos[i3] += breachVel[i3] * params.dt;
        breachPos[i3 + 1] += breachVel[i3 + 1] * params.dt;
        breachPos[i3 + 2] += breachVel[i3 + 2] * params.dt;
        breachVel[i3 + 1] -= 1.65 * params.dt;
        breachVel[i3] *= 0.96;
        breachVel[i3 + 2] *= 0.96;
      }
    }
    if (anyBreachDust) {
      breachGeo.attributes.position.needsUpdate = true;
    }
  };

  return {
    setAmbientOpacity: (opacity: number) => {
      dustMat.opacity = opacity;
    },
    resetBreach,
    emitDoorDust,
    spawnRubbleBurst,
    step,
    dispose: () => {
      dustGeo.dispose();
      dustMat.dispose();
      breachGeo.dispose();
      breachMat.dispose();
      scene.remove(ambientPoints);
      scene.remove(breachPoints);
    },
  };
}

export interface DebrisPoolSlot {
  active: boolean;
  telegraph: number;
  x: number;
  z: number;
  floorY: number;
  y: number;
  vy: number;
  rotSpeedX: number;
  rotSpeedZ: number;
  damage: number;
  mesh: THREE.Mesh;
  ring: THREE.Mesh;
}

export function createDebrisPool(scene: THREE.Scene, allowShadows: boolean, initialFloorY: number, roomHeight: number, count = 10) {
  const debrisGeo = new THREE.DodecahedronGeometry(0.15, 0);
  const debrisMat = new THREE.MeshStandardMaterial({
    color: 0x9f998f,
    roughness: 0.94,
    metalness: 0.04,
  });
  const ringGeo = new THREE.RingGeometry(0.24, 0.42, 24);
  const slots: DebrisPoolSlot[] = [];

  for (let i = 0; i < count; i++) {
    const mesh = new THREE.Mesh(debrisGeo, debrisMat);
    mesh.scale.set(1.1 + (i % 3) * 0.22, 0.48 + (i % 2) * 0.2, 0.95);
    mesh.visible = false;
    mesh.castShadow = allowShadows;
    scene.add(mesh);

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xf5a623,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.028;
    ring.visible = false;
    scene.add(ring);

    slots.push({
      active: false,
      telegraph: 0,
      x: 0,
      z: 0,
      floorY: initialFloorY,
      y: initialFloorY + roomHeight,
      vy: 0,
      rotSpeedX: 2.8,
      rotSpeedZ: 2.1,
      damage: 15,
      mesh,
      ring,
    });
  }

  return {
    slots,
    resetAll: () => {
      for (const s of slots) {
        s.active = false;
        s.mesh.visible = false;
        s.ring.visible = false;
      }
    },
    spawnAt: (x: number, z: number, floorY: number, spawnRelY: number, damage: number): boolean => {
      const slot = slots.find((d) => !d.active);
      if (!slot) return false;
      slot.active = true;
      slot.telegraph = 0.78;
      slot.x = x;
      slot.z = z;
      slot.floorY = floorY;
      slot.y = floorY + spawnRelY;
      slot.vy = 0;
      slot.rotSpeedX = (Math.random() - 0.5) * 6;
      slot.rotSpeedZ = (Math.random() - 0.5) * 6;
      slot.damage = damage;
      slot.mesh.position.set(x, slot.y, z);
      slot.mesh.visible = false;
      slot.ring.position.set(x, floorY + 0.028, z);
      slot.ring.visible = true;
      (slot.ring.material as THREE.MeshBasicMaterial).opacity = 0.55;
      return true;
    },
    stepAll: (
      dt: number,
      onLanded: (slot: DebrisPoolSlot) => void,
    ) => {
      for (const slot of slots) {
        if (!slot.active) continue;
        if (slot.telegraph > 0) {
          slot.telegraph -= dt;
          const p = 1 - Math.max(0, slot.telegraph) / 0.78;
          slot.ring.scale.setScalar(1.38 - p * 0.42);
          (slot.ring.material as THREE.MeshBasicMaterial).opacity = 0.35 + p * 0.6;
          if (slot.telegraph <= 0) {
            slot.mesh.visible = true;
            slot.vy = -1.2;
          }
        } else {
          slot.vy -= 12.2 * dt;
          slot.y += slot.vy * dt;
          slot.mesh.position.y = Math.max(slot.floorY + 0.08, slot.y);
          slot.mesh.rotation.x += slot.rotSpeedX * dt;
          slot.mesh.rotation.z += slot.rotSpeedZ * dt;
          if (slot.y <= slot.floorY + 0.14) {
            slot.active = false;
            slot.mesh.visible = false;
            slot.ring.visible = false;
            onLanded(slot);
          }
        }
      }
    },
    dispose: () => {
      debrisGeo.dispose();
      debrisMat.dispose();
      ringGeo.dispose();
      for (const s of slots) {
        (s.ring.material as THREE.MeshBasicMaterial).dispose();
        scene.remove(s.mesh);
        scene.remove(s.ring);
      }
    },
  };
}

export function createAfterDrawPacer(
  renderer: THREE.WebGLRenderer,
  isDisposed: () => boolean,
) {
  let timerId = 0;
  let activeSync: WebGLSync | null = null;
  let activeGl: WebGL2RenderingContext | null = null;

  const clear = () => {
    clearTimeout(timerId);
    timerId = 0;
    if (activeSync && activeGl) {
      try {
        activeGl.deleteSync(activeSync);
      } catch {
        // Ignore lost-context sync deletion errors
      }
      activeSync = null;
      activeGl = null;
    }
  };

  const schedule = (cb: () => void) => {
    clear();
    const gl = renderer.getContext() as WebGL2RenderingContext;
    if (gl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      activeSync = sync;
      activeGl = gl;
      gl.flush();
      let polls = 0;
      const poll = () => {
        if (isDisposed()) {
          clear();
          return;
        }
        polls += 1;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED && polls < 25) {
          timerId = window.setTimeout(poll, 25);
        } else {
          if (sync && activeSync === sync) {
            gl.deleteSync(sync);
            activeSync = null;
            activeGl = null;
          }
          timerId = window.setTimeout(cb, 200);
        }
      };
      timerId = window.setTimeout(poll, 25);
    } else {
      timerId = window.setTimeout(cb, 200);
    }
  };

  return {
    schedule,
    scheduleDelay: (cb: () => void, ms: number) => {
      clear();
      timerId = window.setTimeout(cb, ms);
    },
    clear,
  };
}

export { disposeSceneResources } from '../game/renderPerf';


