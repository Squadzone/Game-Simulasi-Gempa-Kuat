import * as THREE from 'three';
import {
  EMERGENCY_BAG_ITEMS,
  HOUSE_COLLIDERS,
  HOUSE_EXTINGUISHER_POS,
  HOUSE_MEDKITS,
  HOUSE_OBSTACLES,
  HOUSE_SHELTER_SPOTS,
  HOUSE_STOVE_FIRE_POS,
  HOUSE_TASKS,
  HOUSE_WORLD,
  TAS_SIAGA_MODEL_URL,
  TAS_SIAGA_POS,
  type HouseLightingMode,
} from './houseEngine';
import {
  createProceduralPBR,
  disposePBRSet,
  fitModelToBox,
  loadCoastalPolyHavenTexture,
  loadPolyHavenModel,
  type PBRMaterialMaps,
} from '../utils/polyHavenLoader';
import houseCeramicFloorUrl from '../assets/images/house_ceramic_floor_1798781828540.jpg';
import tropicalYardGrassUrl from '../assets/images/tropical_yard_grass_1798781828360.jpg';
import wovenQuiltedFabricUrl from '../assets/images/woven_quilted_fabric_1798781828473.jpg';
import mcbBreakerPanelUrl from '../assets/images/mcb_breaker_panel_1798781846233.jpg';

export const HOUSE_WORLD_PROP_TOTAL = 1 + EMERGENCY_BAG_ITEMS.length;

export interface HouseWorldItemHandle {
  id: string;
  group: THREE.Group;
  modelRoot: THREE.Group;
  ring: THREE.Mesh;
  ringMat: THREE.MeshStandardMaterial;
  baseY: number;
  handMesh: THREE.Group | null;
}

export interface HouseWorldHandle {
  group: THREE.Group;
  wallPendants: THREE.PointLight[];
  windowMats: THREE.MeshStandardMaterial[];
  ceilingLamps: THREE.MeshStandardMaterial[];
  gasValveWheel: THREE.Group;
  gasLeakParticles: THREE.Points;
  mcbHandle: THREE.Mesh;
  mcbLedMat: THREE.MeshStandardMaterial;
  tasSiagaGroup: THREE.Group;
  bagDropRing: THREE.Mesh;
  itemHandles: Map<string, HouseWorldItemHandle>;
  assemblyRing: THREE.Mesh;
  shelterBeacons: THREE.Mesh[];
  interiorPropsToShake: THREE.Object3D[];
  setFrontCutaway: (hidden: boolean) => void;
  applyLighting: (mode: HouseLightingMode, blackoutActive: boolean) => void;
  updateVisuals: (params: {
    timeSec: number;
    quakeIntensity: number;
    gasClosed: boolean;
    mcbTripped: boolean;
    bagPicked: boolean;
    lighting: HouseLightingMode;
    isPrepPhase?: boolean;
    obstaclesActive?: boolean;
    stoveFireOut?: boolean;
    hasExtinguisher?: boolean;
    usedMedkitIds?: ReadonlySet<string>;
    activeMagnitude?: number;
    packedItemIds?: ReadonlySet<string>;
    carriedItemId?: string | null;
    nearestItemId?: string | null;
    nearBagDrop?: boolean;
  }) => void;
  dispose: () => void;
}

function extractAssetIdFromModelUrl(url: string): string {
  const parts = url.split('/').filter(Boolean);
  return parts.length >= 2 ? parts[parts.length - 2] : url;
}

function normalizeAndSeatGLB(root: THREE.Object3D, targetSizeM: number): THREE.Group {
  const wrapper = new THREE.Group();
  root.updateMatrixWorld(true);
  const rawBox = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  rawBox.getSize(size);
  rawBox.getCenter(center);
  const maxDim = Math.max(size.x, size.y, size.z, 0.001);
  const scale = targetSizeM / maxDim;
  root.scale.setScalar(scale);
  root.position.set(-center.x * scale, -rawBox.min.y * scale, -center.z * scale);
  wrapper.add(root);
  return wrapper;
}

function createHouseSignTex(
  title: string,
  subtitle: string,
  bg: string,
  fg: string,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = fg;
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 34px "Barlow Condensed", sans-serif';
  ctx.fillText(title, 256, 74, 460);
  ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(subtitle, 256, 130, 460);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildHouseWorld(options?: {
  isMobile?: boolean;
  onPropSettled?: () => void;
}): HouseWorldHandle {
  const isMobile = Boolean(options?.isMobile);
  const onPropSettled = options?.onPropSettled;
  let disposed = false;
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  const pbrSets: PBRMaterialMaps[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // Async Poly Haven GLB furniture/prop helper (never dispose shared cached clones!)
  const placeRoomGLB = (opts: {
    assetId: string;
    x: number;
    y?: number;
    z: number;
    w: number;
    h: number;
    d: number;
    rotY?: number;
    shakeable?: boolean;
    fallback?: THREE.Object3D;
    parent?: THREE.Object3D;
  }) => {
    const holder = new THREE.Group();
    holder.position.set(opts.x, opts.y ?? 0, opts.z);
    holder.rotation.y = opts.rotY ?? 0;
    if (opts.fallback) {
      holder.add(opts.fallback);
    }
    (opts.parent ?? group).add(holder);
    if (opts.shakeable) {
      interiorPropsToShake.push(holder);
    }

    loadPolyHavenModel(opts.assetId, 40000, 'normal').then((loaded) => {
      if (disposed || !loaded) return;
      loaded.traverse((child) => {
        const mesh = child as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.castShadow = false;
          mesh.receiveShadow = true;
        }
      });
      const fitted = fitModelToBox(loaded, opts.w, opts.h, opts.d);
      if (opts.fallback) {
        opts.fallback.visible = false;
      }
      holder.add(fitted);
    });
    return holder;
  };

  // Procedural PBR sets + Nano Banana high-detail albedo textures
  const floorTilePBR = createProceduralPBR('floorTile', 6);
  const woodPBR = createProceduralPBR('woodOak', 2);
  const plasterPBR = createProceduralPBR('plasterWall', 3);
  const fabricPBR = createProceduralPBR('fabric', 2);
  const rugPBR = createProceduralPBR('rugFabric', 2);
  const metalPBR = createProceduralPBR('brushedMetal', 1);
  pbrSets.push(floorTilePBR, woodPBR, plasterPBR, fabricPBR, rugPBR, metalPBR);

  const texLoader = new THREE.TextureLoader();
  const loadBananaTex = (url: string, repeatX: number, repeatY: number): THREE.Texture => {
    const tex = texLoader.load(url);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = 4;
    textures.push(tex);
    return tex;
  };
  const ceramicFloorTex = loadBananaTex(houseCeramicFloorUrl, 5.5, 4.8);
  const terraceTileTex = loadBananaTex(houseCeramicFloorUrl, 4.5, 1.4);
  const yardGrassTex = loadBananaTex(tropicalYardGrassUrl, 13, 13);
  const quiltedFabricTex = loadBananaTex(wovenQuiltedFabricUrl, 2.2, 2.2);
  const mcbFrontTex = loadBananaTex(mcbBreakerPanelUrl, 1, 1);
  mcbFrontTex.wrapS = THREE.ClampToEdgeWrapping;
  mcbFrontTex.wrapT = THREE.ClampToEdgeWrapping;

  const floorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: ceramicFloorTex,
      normalMap: floorTilePBR.normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: floorTilePBR.roughnessMap,
      roughness: 0.36,
      metalness: 0.04,
    }),
  );
  const bathFloorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd8eef7,
      map: ceramicFloorTex,
      roughness: 0.26,
      metalness: 0.06,
    }),
  );
  const yardGrassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: yardGrassTex,
      roughness: 0.94,
      metalness: 0.0,
    }),
  );
  const terraceMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdcd0bf,
      map: terraceTileTex,
      normalMap: floorTilePBR.normalMap,
      normalScale: new THREE.Vector2(0.4, 0.4),
      roughness: 0.72,
      metalness: 0.04,
    }),
  );
  const wallOuterMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf1ebe0,
      map: plasterPBR.map,
      normalMap: plasterPBR.normalMap,
      roughness: 0.85,
      metalness: 0.02,
    }),
  );
  const wallInnerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf7f4ec,
      map: plasterPBR.map,
      roughness: 0.82,
      metalness: 0.02,
    }),
  );
  const backsplashMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdbeafe,
      map: floorTilePBR.map,
      roughness: 0.25,
      metalness: 0.06,
    }),
  );
  const woodMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x7c5032,
      map: woodPBR.map,
      normalMap: woodPBR.normalMap,
      roughness: 0.58,
      metalness: 0.05,
    }),
  );
  const darkWoodMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x4b2f1d,
      map: woodPBR.map,
      roughness: 0.62,
      metalness: 0.06,
    }),
  );
  const whiteWoodMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.52,
      metalness: 0.04,
    }),
  );
  const sofaMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2d5478,
      map: fabricPBR.map,
      normalMap: fabricPBR.normalMap,
      roughness: 0.88,
    }),
  );
  const sofaGuestMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x64748b,
      map: quiltedFabricTex,
      normalMap: fabricPBR.normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.86,
    }),
  );
  const bedSheetUtamaMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf4f1ea,
      map: quiltedFabricTex,
      normalMap: fabricPBR.normalMap,
      normalScale: new THREE.Vector2(0.35, 0.35),
      roughness: 0.84,
    }),
  );
  const duvetUtamaMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b6992,
      map: quiltedFabricTex,
      normalMap: fabricPBR.normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.84,
    }),
  );
  const bedSheetAnak1Mat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf5b041,
      map: quiltedFabricTex,
      normalMap: fabricPBR.normalMap,
      normalScale: new THREE.Vector2(0.4, 0.4),
      roughness: 0.84,
    }),
  );
  const bedSheetAnak2Mat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      map: quiltedFabricTex,
      normalMap: fabricPBR.normalMap,
      normalScale: new THREE.Vector2(0.4, 0.4),
      roughness: 0.84,
    }),
  );
  const pillowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: quiltedFabricTex,
      roughness: 0.86,
    }),
  );
  const metalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      map: metalPBR.map,
      normalMap: metalPBR.normalMap,
      roughness: 0.32,
      metalness: 0.8,
    }),
  );
  const stainlessMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      map: metalPBR.map,
      roughness: 0.28,
      metalness: 0.82,
    }),
  );
  const porcelainMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.18,
      metalness: 0.08,
    }),
  );
  const glassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      roughness: 0.1,
      metalness: 0.15,
      transparent: true,
      opacity: 0.42,
    }),
  );
  const counterMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.38,
      metalness: 0.12,
    }),
  );
  const graniteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.26,
      metalness: 0.14,
    }),
  );
  const roofMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xb8593c,
      roughness: 0.72,
      metalness: 0.06,
    }),
  );
  void loadCoastalPolyHavenTexture('clayRoof', 4).then((roofMaps) => {
    if (disposed) {
      disposePBRSet(roofMaps);
      return;
    }
    pbrSets.push(roofMaps);
    roofMat.color.setHex(0xffffff);
    roofMat.map = roofMaps.map;
    roofMat.normalMap = roofMaps.normalMap;
    roofMat.roughnessMap = roofMaps.roughnessMap;
    roofMat.needsUpdate = true;
  });
  const rugFamilyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc29b6f,
      map: rugPBR.map,
      roughness: 0.94,
    }),
  );
  const rugGuestMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x64748b,
      map: rugPBR.map,
      roughness: 0.92,
    }),
  );
  const rugKidsMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      map: rugPBR.map,
      roughness: 0.92,
    }),
  );

  // 1. Exterior Yard & Floor Slabs (Interior X: -7..7, Z: -6.5..5.5 -> 14.0m x 12.0m = 168m²)
  const yardGround = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(60, 60)), yardGrassMat);
  yardGround.rotation.x = -Math.PI / 2;
  yardGround.position.set(0, -0.02, 5.5);
  yardGround.receiveShadow = true;
  group.add(yardGround);

  // Interior Tile Floor (14.3 x 12.2 centered at z = -0.5)
  const houseFloor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(14.3, 0.06, 12.2)), floorMat);
  houseFloor.position.set(0, -0.03, -0.5);
  houseFloor.receiveShadow = true;
  group.add(houseFloor);

  // Bathroom wet-floor ceramic tile insets (KM1 & KM2)
  const km1Floor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.14, 0.01, 2.04)), bathFloorMat);
  km1Floor.position.set(-2.1, 0.002, -5.45);
  km1Floor.receiveShadow = true;
  group.add(km1Floor);
  const km2Floor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.14, 0.01, 2.04)), bathFloorMat);
  km2Floor.position.set(0.1, 0.002, -5.45);
  km2Floor.receiveShadow = true;
  group.add(km2Floor);

  // Front Terrace Slab (Teras Depan) Z: 5.5..8.2 at y = -0.025
  const terraceSlab = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(14.3, 0.05, 2.7)), terraceMat);
  terraceSlab.position.set(0, -0.025, 6.85);
  terraceSlab.receiveShadow = true;
  group.add(terraceSlab);

  // Concrete walkway from front door (x=0.5, z=8.2) to assembly center (x=0.0, z=14.2)
  const walkway = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.2, 0.03, 6.2)), terraceMat);
  walkway.position.set(0.3, -0.005, 11.2);
  walkway.receiveShadow = true;
  group.add(walkway);

  // 2. Walls (aligned 1:1 with HOUSE_COLLIDERS kind === 'wall', height = 2.95m)
  const WALL_H = 2.95;
  const frontCutawayObjects: THREE.Object3D[] = [];
  for (const c of HOUSE_COLLIDERS) {
    if (c.kind !== 'wall') continue;
    const w = c.maxX - c.minX;
    const d = c.maxZ - c.minZ;
    const isOuter = c.id.startsWith('wall_');
    const wallMesh = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(w, WALL_H, d)),
      isOuter ? wallOuterMat : wallInnerMat,
    );
    wallMesh.position.set((c.minX + c.maxX) * 0.5, WALL_H * 0.5, (c.minZ + c.maxZ) * 0.5);
    wallMesh.castShadow = !isMobile;
    wallMesh.receiveShadow = true;
    group.add(wallMesh);
    if (c.minZ >= 5.3) {
      frontCutawayObjects.push(wallMesh);
    }
  }

  // Doorway lintel headers across all 6 interior & exterior doorways (y = 2.2 .. 2.95)
  const lintelData = [
    { x: 0.5, z: 5.5, w: 2.1, d: 0.3, isFront: true }, // Front main doorway
    { x: -3.2, z: -5.45, w: 0.24, d: 1.4, isFront: false }, // KM 1 en-suite door
    { x: -3.2, z: -3.3, w: 0.24, d: 1.5, isFront: false }, // Kamar Utama door
    { x: -3.2, z: -0.45, w: 0.24, d: 1.6, isFront: false }, // Kamar Anak 1 door
    { x: -3.2, z: 2.75, w: 0.24, d: 1.6, isFront: false }, // Kamar Anak 2 door
    { x: 0.075, z: -4.4, w: 1.55, d: 0.24, isFront: false }, // KM 2 shared door
  ];
  for (const l of lintelData) {
    const lintel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(l.w, 0.75, l.d)), wallInnerMat);
    lintel.position.set(l.x, 2.575, l.z);
    group.add(lintel);
    if (l.isFront) {
      frontCutawayObjects.push(lintel);
    }
  }

  // Terrace Canopy Roof + Columns (Z: 5.5..8.2) + Gable Fascia Trim
  const canopy = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(14.8, 0.16, 2.9)), roofMat);
  canopy.position.set(0, 3.04, 6.8);
  canopy.castShadow = !isMobile;
  group.add(canopy);
  frontCutawayObjects.push(canopy);
  for (const px of [-6.7, -1.6, 2.8, 6.7]) {
    const pillar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.22, 2.98, 0.22)), wallOuterMat);
    pillar.position.set(px, 1.49, 8.0);
    pillar.castShadow = !isMobile;
    group.add(pillar);
    frontCutawayObjects.push(pillar);
  }

  const frontFascia = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(14.6, 0.28, 0.34)), roofMat);
  frontFascia.position.set(0, WALL_H + 0.14, 5.5);
  group.add(frontFascia);
  frontCutawayObjects.push(frontFascia);
  const backFascia = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(14.6, 0.28, 0.34)), roofMat);
  backFascia.position.set(0, WALL_H + 0.14, -6.5);
  group.add(backFascia);

  // Exterior Front Windows (Kamar Anak 2 & Ruang Tamu)
  const windowMats: THREE.MeshStandardMaterial[] = [];
  const createWindowMat = () => {
    const m = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xbae6fd,
        emissive: 0xfef3c7,
        emissiveIntensity: 0.22,
        roughness: 0.15,
        metalness: 0.2,
      }),
    );
    windowMats.push(m);
    return m;
  };
  const winPositions = [
    { x: -5.1, y: 1.55, z: 5.52, w: 1.9, d: 0.34 },
    { x: 4.3, y: 1.55, z: 5.52, w: 2.3, d: 0.34 },
  ];
  for (const wp of winPositions) {
    const frame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(wp.w + 0.14, 1.24, wp.d)), darkWoodMat);
    frame.position.set(wp.x, wp.y, wp.z);
    group.add(frame);
    frontCutawayObjects.push(frame);
    const glass = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(wp.w, 1.08, wp.d + 0.04)), createWindowMat());
    glass.position.set(wp.x, wp.y, wp.z);
    group.add(glass);
    frontCutawayObjects.push(glass);
  }
  let frontCutawayHidden = false;
  const setFrontCutaway = (hidden: boolean) => {
    if (hidden === frontCutawayHidden) return;
    frontCutawayHidden = hidden;
    for (const obj of frontCutawayObjects) {
      obj.visible = !hidden;
    }
  };

  // 3. Ceiling Sconce Lamps + 3 Strategic PointLights across house wings (high FPS + even lighting)
  const wallPendants: THREE.PointLight[] = [];
  const ceilingLamps: THREE.MeshStandardMaterial[] = [];
  const lampSpecs: Array<{ x: number; z: number; hasLight: boolean }> = [
    { x: 3.6, z: 3.5, hasLight: false }, // Ruang Tamu
    { x: -0.2, z: 0.4, hasLight: true }, // Central Living / Family / Tamu PointLight
    { x: 4.3, z: -0.5, hasLight: false }, // Ruang Makan (pendant sconce)
    { x: 4.4, z: -3.5, hasLight: true }, // Dapur / Dining PointLight
    { x: -5.1, z: -4.5, hasLight: false }, // Kamar Utama
    { x: -5.1, z: -0.5, hasLight: true }, // West Wing Bedrooms PointLight
    { x: -5.1, z: 3.5, hasLight: false }, // Kamar Anak 2
    { x: -2.1, z: -5.45, hasLight: false }, // Kamar Mandi 1
    { x: 0.1, z: -5.45, hasLight: false }, // Kamar Mandi 2
    { x: 0.5, z: 6.9, hasLight: false }, // Teras Depan
  ];
  for (const ls of lampSpecs) {
    const lampMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfff7ed,
        emissive: 0xfde68a,
        emissiveIntensity: 0.9,
      }),
    );
    ceilingLamps.push(lampMat);
    const sconce = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.19, 0.07, 12)), lampMat);
    sconce.position.set(ls.x, 2.9, ls.z);
    group.add(sconce);
    if (ls.z >= 5.3) {
      frontCutawayObjects.push(sconce);
    }

    if (ls.hasLight && (!isMobile || wallPendants.length === 0)) {
      const pt = new THREE.PointLight(0xffe7b8, isMobile ? 2.05 : 1.65, isMobile ? 22 : 16, 1.35);
      pt.position.set(ls.x, 2.68, ls.z);
      group.add(pt);
      wallPendants.push(pt);
    }
  }

  // 4. Complete Real-World Room Furnishings (aligned 1:1 with HOUSE_COLLIDERS)
  const interiorPropsToShake: THREE.Object3D[] = [];

  // --- 4a. KAMAR UTAMA (X: -7.0..-3.2, Z: -6.5..-2.5) ---
  // King bed (X: -6.75..-4.45, Z: -6.25..-4.25), mattress top EXACTLY y = 0.58 for documents item!
  const bedBaseU = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.26, 0.28, 1.96)), darkWoodMat);
  bedBaseU.position.set(-5.6, 0.22, -5.25);
  bedBaseU.castShadow = true;
  bedBaseU.receiveShadow = true;
  group.add(bedBaseU);
  for (const [lx, lz] of [[-6.62, -6.12], [-4.58, -6.12], [-6.62, -4.38], [-4.58, -4.38]]) {
    const leg = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.04, 0.032, 0.1, 8)), darkWoodMat);
    leg.position.set(lx, 0.05, lz);
    group.add(leg);
  }
  const headboardU = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.12, 1.12, 1.98)), darkWoodMat);
  headboardU.position.set(-6.68, 0.56, -5.25);
  headboardU.castShadow = true;
  group.add(headboardU);
  const headboardPadU = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.06, 0.62, 1.76)), duvetUtamaMat);
  headboardPadU.position.set(-6.60, 0.76, -5.25);
  group.add(headboardPadU);
  const mattressU = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.14, 0.22, 1.84)), bedSheetUtamaMat);
  mattressU.position.set(-5.58, 0.47, -5.25);
  mattressU.receiveShadow = true;
  group.add(mattressU);
  const duvetU = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.18, 0.05, 1.86)), duvetUtamaMat);
  duvetU.position.set(-5.1, 0.585, -5.25);
  group.add(duvetU);
  // Folded quilt cuff at duvet edge + sculpted rounded pillows + Indonesian guling (bolster)
  const duvetFold = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.035, 1.78, 5, 10)), bedSheetUtamaMat);
  duvetFold.rotation.x = Math.PI / 2;
  duvetFold.position.set(-5.68, 0.59, -5.25);
  group.add(duvetFold);
  for (const pz of [-5.7, -4.8]) {
    const pil = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.11, 0.42, 6, 10)), pillowMat);
    pil.rotation.x = Math.PI / 2;
    pil.scale.set(1.65, 1.0, 0.62);
    pil.position.set(-6.34, 0.635, pz);
    group.add(pil);
  }
  const bolsterU = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.095, 0.66, 6, 10)), pillowMat);
  bolsterU.rotation.z = Math.PI / 2;
  bolsterU.position.set(-5.88, 0.645, -5.25);
  group.add(bolsterU);
  const rugUtama = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.6, 0.012, 1.5)), rugFamilyMat);
  rugUtama.position.set(-4.35, 0.006, -5.2);
  group.add(rugUtama);

  // Master Wardrobe (X: -6.75..-5.95, Z: -3.95..-2.68)
  const wardrobeU = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.76, 2.02, 1.24)), darkWoodMat);
  wardrobeU.position.set(-6.35, 1.01, -3.315);
  group.add(wardrobeU);
  for (const hz of [-3.42, -3.21]) {
    const handle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.04, 0.24, 0.03)), stainlessMat);
    handle.position.set(-5.95, 1.08, hz);
    group.add(handle);
  }
  // Wall mirror & AC unit in Kamar Utama
  const mirrorU = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.82, 1.05, 0.04)), glassMat);
  mirrorU.position.set(-4.5, 1.52, -2.65);
  group.add(mirrorU);
  const mirrorFrameU = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.9, 1.13, 0.03)), darkWoodMat);
  mirrorFrameU.position.set(-4.5, 1.52, -2.66);
  group.add(mirrorFrameU);
  const acUtama = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 0.26, 0.88)), whiteWoodMat);
  acUtama.position.set(-6.75, 2.48, -4.9);
  group.add(acUtama);
  placeRoomGLB({
    assetId: 'hanging_picture_frame_01',
    x: -5.4,
    y: 1.55,
    z: -6.31,
    w: 0.72,
    h: 0.54,
    d: 0.08,
  });

  // --- 4b. KAMAR MANDI 1 (EN-SUITE, X: -3.2..-1.0, Z: -6.5..-4.4) ---
  // Kloset duduk (-2.5, -6.08) facing +Z
  const toiletBase1 = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.2, 0.38, 14)), porcelainMat);
  toiletBase1.position.set(-2.5, 0.19, -6.06);
  group.add(toiletBase1);
  const toiletSeat1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.38, 0.06, 0.42)), porcelainMat);
  toiletSeat1.position.set(-2.5, 0.41, -6.02);
  group.add(toiletSeat1);
  const toiletTank1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.4, 0.46, 0.18)), porcelainMat);
  toiletTank1.position.set(-2.5, 0.62, -6.26);
  group.add(toiletTank1);
  // Glass shower enclosure + rain showerhead on east side (X: -2.0..-1.15, Z: -6.35..-5.85)
  const showerGlass = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.03, 1.95, 0.56)), glassMat);
  showerGlass.position.set(-1.98, 0.98, -6.08);
  group.add(showerGlass);
  const showerPipe = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.02, 0.02, 1.35, 8)), stainlessMat);
  showerPipe.position.set(-1.55, 1.5, -6.28);
  group.add(showerPipe);
  const showerHead = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.12, 0.12, 0.03, 12)), stainlessMat);
  showerHead.position.set(-1.55, 2.18, -6.1);
  group.add(showerHead);
  // Compact sink vanity + mirror on east wall (-1.28, -4.9)
  const sinkPed1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 0.82, 0.44)), whiteWoodMat);
  sinkPed1.position.set(-1.3, 0.41, -4.9);
  group.add(sinkPed1);
  const sinkBowl1 = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.16, 0.13, 0.12, 14)), porcelainMat);
  sinkBowl1.position.set(-1.3, 0.85, -4.9);
  group.add(sinkBowl1);
  const mirrorKm1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.03, 0.68, 0.46)), glassMat);
  mirrorKm1.position.set(-1.14, 1.52, -4.9);
  group.add(mirrorKm1);

  // --- 4c. KAMAR MANDI 2 (UMUM, X: -1.0..1.2, Z: -6.5..-4.4) ---
  // Bathtub (X: -0.82..1.02, Z: -6.35..-5.55)
  const tubOuter = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.78, 0.56, 0.78)), porcelainMat);
  tubOuter.position.set(0.1, 0.28, -5.95);
  group.add(tubOuter);
  const tubWater = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.56, 0.04, 0.58)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x7dd3fc, roughness: 0.12, metalness: 0.1 })),
  );
  tubWater.position.set(0.1, 0.55, -5.95);
  group.add(tubWater);
  const tubFaucet = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.025, 0.025, 0.24, 8)), stainlessMat);
  tubFaucet.position.set(-0.65, 0.68, -5.95);
  group.add(tubFaucet);
  // Corner wall sink & mirror on East wall (x = 0.94, z = -4.95)
  const sinkPed2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 0.82, 0.42)), whiteWoodMat);
  sinkPed2.position.set(0.92, 0.41, -4.95);
  group.add(sinkPed2);
  const sinkBowl2 = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.11, 0.11, 14)), porcelainMat);
  sinkBowl2.position.set(0.92, 0.85, -4.95);
  group.add(sinkBowl2);
  const mirrorKm2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.03, 0.65, 0.44)), glassMat);
  mirrorKm2.position.set(1.06, 1.5, -4.95);
  group.add(mirrorKm2);
  placeRoomGLB({
    assetId: 'metal_trash_can',
    x: -0.78,
    z: -4.95,
    w: 0.26,
    h: 0.38,
    d: 0.26,
  });

  // --- 4d. KAMAR ANAK 1 (X: -7.0..-3.2, Z: -2.5..1.5) ---
  // Bed (X: -6.75..-4.85, Z: -2.25..-0.45), mattress top EXACTLY y = 0.54 for console_game item!
  const bedBaseA1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.88, 0.34, 1.78)), woodMat);
  bedBaseA1.position.set(-5.8, 0.17, -1.35);
  group.add(bedBaseA1);
  const mattressA1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.76, 0.2, 1.66)), bedSheetAnak1Mat);
  mattressA1.position.set(-5.78, 0.44, -1.35);
  group.add(mattressA1);
  const pilA1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.38, 0.11, 0.56)), pillowMat);
  pilA1.position.set(-6.36, 0.59, -1.35);
  group.add(pilA1);
  const rugA1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.5, 0.012, 1.4)), rugKidsMat);
  rugA1.position.set(-4.35, 0.006, -0.8);
  group.add(rugA1);

  // Bookshelf Anak 1 (X: -6.75..-5.95, Z: 0.1..1.28)
  const shelfA1Fallback = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.74, 1.78, 1.1)), woodMat);
  shelfA1Fallback.position.y = 0.89;
  placeRoomGLB({
    assetId: 'wooden_bookshelf_worn',
    x: -6.35,
    z: 0.69,
    w: 0.76,
    h: 1.82,
    d: 1.14,
    rotY: Math.PI / 2,
    fallback: shelfA1Fallback,
  });
  placeRoomGLB({
    assetId: 'book_encyclopedia_set_01',
    x: -6.32,
    y: 0.96,
    z: 0.68,
    w: 0.32,
    h: 0.28,
    d: 0.46,
    shakeable: true,
  });

  // Play/Study Table Anak 1 (X: -5.65..-4.15, Z: 0.62..1.32)
  const deskA1Fallback = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.42, 0.75, 0.66)), woodMat);
  deskA1Fallback.position.y = 0.375;
  placeRoomGLB({
    assetId: 'WoodenTable_02',
    x: -4.9,
    z: 0.97,
    w: 1.44,
    h: 0.76,
    d: 0.66,
    fallback: deskA1Fallback,
  });
  placeRoomGLB({
    assetId: 'fern_02',
    x: -4.45,
    y: 0.76,
    z: 0.96,
    w: 0.36,
    h: 0.42,
    d: 0.36,
    shakeable: true,
  });

  // --- 4e. KAMAR ANAK 2 (X: -7.0..-3.2, Z: 1.5..5.5) ---
  // Bed Anak 2 (X: -6.75..-4.95, Z: 1.75..3.55)
  const bedBaseA2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.78, 0.34, 1.78)), woodMat);
  bedBaseA2.position.set(-5.85, 0.17, 2.65);
  group.add(bedBaseA2);
  const mattressA2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.66, 0.2, 1.66)), bedSheetAnak2Mat);
  mattressA2.position.set(-5.82, 0.44, 2.65);
  group.add(mattressA2);
  const pilA2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.36, 0.11, 0.56)), pillowMat);
  pilA2.position.set(-6.38, 0.59, 2.65);
  group.add(pilA2);
  const rugAnak2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.5, 0.012, 1.4)), rugKidsMat);
  rugAnak2.position.set(-4.55, 0.006, 2.75);
  group.add(rugAnak2);
  placeRoomGLB({
    assetId: 'hanging_picture_frame_01',
    x: -6.84,
    y: 1.58,
    z: 2.65,
    w: 0.08,
    h: 0.56,
    d: 0.72,
    rotY: Math.PI / 2,
  });

  // Study Desk SHELTER SPOT (X: -6.7..-4.85, Z: 4.25..5.25) — OPEN UNDERNEATH, top = 0.815 for flashlight!
  const deskGroup = new THREE.Group();
  const deskTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.84, 0.07, 0.98)), woodMat);
  deskTop.position.set(-5.775, 0.78, 4.75);
  deskGroup.add(deskTop);
  for (const [dx, dz] of [
    [-6.62, 4.32],
    [-4.92, 4.32],
    [-6.62, 5.18],
    [-4.92, 5.18],
  ]) {
    const leg = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 0.745, 0.08)), darkWoodMat);
    leg.position.set(dx, 0.3725, dz);
    deskGroup.add(leg);
  }
  group.add(deskGroup);
  placeRoomGLB({
    assetId: 'classic_laptop',
    x: -5.32,
    y: 0.815,
    z: 4.82,
    w: 0.42,
    h: 0.28,
    d: 0.34,
    rotY: Math.PI,
    shakeable: true,
  });
  placeRoomGLB({
    assetId: 'desk_lamp_arm_01',
    x: -6.48,
    y: 0.815,
    z: 5.02,
    w: 0.34,
    h: 0.46,
    d: 0.34,
    rotY: 0.5,
    shakeable: true,
  });
  placeRoomGLB({
    assetId: 'stationery_supplies',
    x: -5.65,
    y: 0.815,
    z: 5.06,
    w: 0.26,
    h: 0.16,
    d: 0.2,
  });
  placeRoomGLB({
    assetId: 'SchoolChair_01',
    x: -5.22,
    z: 3.92,
    w: 0.46,
    h: 0.78,
    d: 0.48,
    rotY: 0.15,
  });

  // Wardrobe Anak 2 (X: -4.4..-3.45, Z: 4.55..5.28)
  const wardA2Fallback = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.92, 1.85, 0.7)), whiteWoodMat);
  wardA2Fallback.position.y = 0.925;
  placeRoomGLB({
    assetId: 'painted_wooden_cabinet',
    x: -3.92,
    z: 4.91,
    w: 0.92,
    h: 1.85,
    d: 0.7,
    rotY: Math.PI,
    fallback: wardA2Fallback,
  });

  // --- 4f. DAPUR (X: 1.2..7.0, Z: -6.5..-2.5) ---
  // Two-door stainless Refrigerator (X: 1.48..2.22, Z: -6.25..-5.55)
  const fridgeBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.74, 1.92, 0.68)), stainlessMat);
  fridgeBody.position.set(1.85, 0.96, -5.9);
  group.add(fridgeBody);
  const fridgeSeamV = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.018, 1.88, 0.02)), counterMat);
  fridgeSeamV.position.set(1.85, 0.96, -5.55);
  group.add(fridgeSeamV);
  for (const hx of [1.78, 1.92]) {
    const h = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.03, 0.52, 0.04)), darkWoodMat);
    h.position.set(hx, 1.15, -5.53);
    group.add(h);
  }

  // Front-loading Washing Machine (X: 2.34..3.02, Z: -6.24..-5.58)
  const washerBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.66, 0.86, 0.64)), whiteWoodMat);
  washerBody.position.set(2.68, 0.43, -5.91);
  group.add(washerBody);
  const washerDrum = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.19, 0.19, 0.06, 16)), glassMat);
  washerDrum.rotation.x = Math.PI / 2;
  washerDrum.position.set(2.68, 0.42, -5.57);
  group.add(washerDrum);
  const washerRim = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.2, 0.025, 8, 18)), stainlessMat);
  washerRim.position.set(2.68, 0.42, -5.57);
  group.add(washerRim);

  // Kitchen Counter L-shape (N: X: 3.15..6.78, Z: -6.28..-5.45; E: X: 6.02..6.78, Z: -5.45..-2.95)
  // Top surface EXACTLY y = 0.84 for water & food_bar!
  const kitchenN = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.62, 0.8, 0.82)), counterMat);
  kitchenN.position.set(4.96, 0.4, -5.86);
  group.add(kitchenN);
  const kitchenNTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.66, 0.04, 0.86)), graniteMat);
  kitchenNTop.position.set(4.96, 0.82, -5.86);
  group.add(kitchenNTop);
  const kitchenE = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.74, 0.8, 2.5)), counterMat);
  kitchenE.position.set(6.4, 0.4, -4.2);
  group.add(kitchenE);
  const kitchenETop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.78, 0.04, 2.54)), graniteMat);
  kitchenETop.position.set(6.4, 0.82, -4.2);
  group.add(kitchenETop);

  // Kitchen Backsplash + Overhead Wall Cabinets
  const backsplash = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.62, 0.84, 0.04)), backsplashMat);
  backsplash.position.set(4.96, 1.26, -6.32);
  group.add(backsplash);
  const upperCab1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.1, 0.62, 0.38)), whiteWoodMat);
  upperCab1.position.set(3.45, 2.02, -6.16);
  group.add(upperCab1);
  const rangeHood = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.95, 0.28, 0.56)), stainlessMat);
  rangeHood.position.set(HOUSE_STOVE_FIRE_POS.x, 1.92, -6.02);
  group.add(rangeHood);
  const upperCab2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.6, 0.62, 0.38)), whiteWoodMat);
  upperCab2.position.set(5.85, 2.02, -6.16);
  group.add(upperCab2);

  // Stove at HOUSE_STOVE_FIRE_POS (4.2, -5.85) + Microwave + Sink + Kettle + Pot
  const stoveTopFallback = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.86, 0.12, 0.62)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3, metalness: 0.65 })),
  );
  stoveTopFallback.position.y = 0.06;
  placeRoomGLB({
    assetId: 'electric_stove',
    x: HOUSE_STOVE_FIRE_POS.x,
    y: 0.84,
    z: HOUSE_STOVE_FIRE_POS.z,
    w: 0.86,
    h: 0.24,
    d: 0.62,
    fallback: stoveTopFallback,
  });
  placeRoomGLB({
    assetId: 'vintage_microwave',
    x: 5.2,
    y: 0.84,
    z: -5.94,
    w: 0.54,
    h: 0.34,
    d: 0.4,
  });
  // Kitchen sink basin & gooseneck faucet (6.28, 0.84, -5.88)
  const kSinkBasin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.68, 0.04, 0.48)), stainlessMat);
  kSinkBasin.position.set(6.28, 0.85, -5.88);
  group.add(kSinkBasin);
  const kFaucet = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.02, 0.02, 0.26, 8)), stainlessMat);
  kFaucet.position.set(6.28, 0.98, -6.14);
  group.add(kFaucet);
  placeRoomGLB({
    assetId: 'vintage_electric_kettle',
    x: 6.38,
    y: 0.84,
    z: -4.65,
    w: 0.26,
    h: 0.3,
    d: 0.26,
    shakeable: true,
  });
  placeRoomGLB({
    assetId: 'pot_enamel_01',
    x: 6.38,
    y: 0.84,
    z: -5.18,
    w: 0.32,
    h: 0.22,
    d: 0.32,
    shakeable: true,
  });
  placeRoomGLB({
    assetId: 'metal_trash_can',
    x: 1.55,
    z: -4.75,
    w: 0.32,
    h: 0.48,
    d: 0.32,
  });

  // --- 4g. RUANG KELUARGA (X: -3.2..2.4, Z: -4.4..1.5) ---
  const rugFamily = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.2, 0.012, 3.6)), rugFamilyMat);
  rugFamily.position.set(-0.35, 0.006, -0.75);
  group.add(rugFamily);

  // Family Sofa (X: -1.45..0.65, Z: -2.45..-1.55) facing +Z
  const sofaFamFallback = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.05, 0.78, 0.88)), sofaMat);
  sofaFamFallback.position.y = 0.39;
  placeRoomGLB({
    assetId: 'sofa_02',
    x: -0.4,
    z: -2.0,
    w: 2.08,
    h: 0.88,
    d: 0.88,
    fallback: sofaFamFallback,
  });

  // Family Coffee Table (X: -1.0..0.2, Z: -1.15..-0.45)
  const coffeeFamFallback = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.16, 0.42, 0.66)), woodMat);
  coffeeFamFallback.position.y = 0.21;
  placeRoomGLB({
    assetId: 'modern_coffee_table_01',
    x: -0.4,
    z: -0.8,
    w: 1.18,
    h: 0.44,
    d: 0.68,
    fallback: coffeeFamFallback,
  });

  // Family TV Credenza + Television (X: -1.15..0.45, Z: 0.35..0.98) facing -Z
  const tvFamCabFallback = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.56, 0.56, 0.58)), darkWoodMat);
  tvFamCabFallback.position.y = 0.28;
  placeRoomGLB({
    assetId: 'drawer_cabinet',
    x: -0.35,
    z: 0.665,
    w: 1.56,
    h: 0.58,
    d: 0.6,
    rotY: Math.PI,
    fallback: tvFamCabFallback,
  });
  placeRoomGLB({
    assetId: 'television_02',
    x: -0.35,
    y: 0.58,
    z: 0.665,
    w: 0.96,
    h: 0.64,
    d: 0.28,
    rotY: Math.PI,
    shakeable: true,
  });
  placeRoomGLB({
    assetId: 'potted_plant_01',
    x: -2.75,
    z: 0.95,
    w: 0.46,
    h: 0.88,
    d: 0.46,
    shakeable: true,
  });
  placeRoomGLB({
    assetId: 'wall_clock',
    x: 1.55,
    y: 2.02,
    z: -6.32,
    w: 0.42,
    h: 0.42,
    d: 0.08,
  });
  // Family North Console Credenza & Wall Art (against KM1 south wall, clear of KM2 & Kamar Utama doors)
  const consoleFamFallback = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.12, 0.82, 0.46)), woodMat);
  consoleFamFallback.position.y = 0.41;
  placeRoomGLB({
    assetId: 'painted_wooden_cabinet',
    x: -1.68,
    z: -4.0,
    w: 1.12,
    h: 0.82,
    d: 0.46,
    fallback: consoleFamFallback,
  });
  placeRoomGLB({
    assetId: 'hanging_picture_frame_02',
    x: -1.68,
    y: 1.58,
    z: -4.24,
    w: 0.84,
    h: 0.6,
    d: 0.06,
  });
  // Hallway accent side table + lamp against solid West partition between Ruang Keluarga & Kamar Anak 2
  const sideTableHallFallback = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.56, 0.6, 0.44)), woodMat);
  sideTableHallFallback.position.y = 0.3;
  placeRoomGLB({
    assetId: 'WoodenTable_02',
    x: -2.76,
    z: 1.48,
    w: 0.56,
    h: 0.6,
    d: 0.44,
    fallback: sideTableHallFallback,
  });
  placeRoomGLB({
    assetId: 'desk_lamp_arm_01',
    x: -2.76,
    y: 0.6,
    z: 1.48,
    w: 0.28,
    h: 0.4,
    d: 0.28,
    rotY: Math.PI / 2,
    shakeable: true,
  });

  // --- 4h. RUANG MAKAN (X: 2.4..7.0, Z: -2.5..1.5) ---
  // Dining Table SHELTER SPOT (X: 3.3..5.3, Z: -1.35..0.35) — OPEN UNDERNEATH, tabletop top EXACTLY y = 0.86!
  const diningGroup = new THREE.Group();
  const diningTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.96, 0.07, 1.66)), woodMat);
  diningTop.position.set(4.3, 0.825, -0.5);
  diningTop.receiveShadow = true;
  diningGroup.add(diningTop);
  for (const [dx, dz] of [
    [3.42, -1.22],
    [5.18, -1.22],
    [3.42, 0.22],
    [5.18, 0.22],
  ]) {
    const leg = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.1, 0.79, 0.1)), darkWoodMat);
    leg.position.set(dx, 0.395, dz);
    diningGroup.add(leg);
  }
  group.add(diningGroup);

  // Dining Chairs tucked neatly on North/South edges (keeping West x=2.72 & NE x=4.82 clear for item pickup!)
  for (const ch of [
    { x: 3.85, z: -1.42, rotY: 0 },
    { x: 3.85, z: 0.45, rotY: Math.PI },
    { x: 4.8, z: 0.45, rotY: Math.PI },
  ]) {
    placeRoomGLB({
      assetId: 'dining_chair_02',
      x: ch.x,
      z: ch.z,
      w: 0.48,
      h: 0.88,
      d: 0.5,
      rotY: ch.rotY,
    });
  }

  // Dining Sideboard (X: 6.1..6.85, Z: -1.8..0.6)
  const sideboardMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.72, 0.86, 2.34)), woodMat);
  sideboardMesh.position.set(6.48, 0.43, -0.6);
  group.add(sideboardMesh);
  placeRoomGLB({
    assetId: 'modified_thermos',
    x: 6.48,
    y: 0.86,
    z: -0.95,
    w: 0.18,
    h: 0.34,
    d: 0.18,
    shakeable: true,
  });
  placeRoomGLB({
    assetId: 'hanging_picture_frame_02',
    x: 6.84,
    y: 1.62,
    z: -0.6,
    w: 0.08,
    h: 0.62,
    d: 0.84,
    rotY: -Math.PI / 2,
  });

  // --- 4i. RUANG TAMU (X: -3.2..7.0, Z: 1.5..5.5) ---
  // Slatted Divider Screen between Ruang Tamu & Ruang Makan (X: 3.0..5.4, Z: 1.38..1.62)
  const screenFallback = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.36, 1.85, 0.14)), darkWoodMat);
  screenFallback.position.y = 0.925;
  placeRoomGLB({
    assetId: 'chinese_screen_panels',
    x: 4.2,
    z: 1.5,
    w: 2.36,
    h: 1.88,
    d: 0.2,
    fallback: screenFallback,
  });

  const rugGuest = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.6, 0.012, 3.1)), rugGuestMat);
  rugGuest.position.set(4.55, 0.006, 3.45);
  group.add(rugGuest);

  // Guest Sofa (X: 5.3..6.75, Z: 2.2..4.8) — seat height EXACTLY y = 0.44 for throw_pillows_01!
  const sofaGuestFrame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.36, 0.16, 2.54)), darkWoodMat);
  sofaGuestFrame.position.set(6.02, 0.18, 3.5);
  group.add(sofaGuestFrame);
  for (const [slx, slz] of [[5.44, 2.34], [6.6, 2.34], [5.44, 4.66], [6.6, 4.66]]) {
    const sLeg = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.036, 0.024, 0.12, 8)), darkWoodMat);
    sLeg.position.set(slx, 0.06, slz);
    group.add(sLeg);
  }
  // 3 segmented plush seat cushions + tufted backrests
  for (let ci = 0; ci < 3; ci++) {
    const cz = 2.75 + ci * 0.75;
    const seatCush = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.16, 0.18, 0.71)), sofaGuestMat);
    seatCush.position.set(5.94, 0.35, cz);
    seatCush.receiveShadow = true;
    group.add(seatCush);
    const backCush = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.46, 0.7)), sofaGuestMat);
    backCush.position.set(6.46, 0.65, cz);
    backCush.rotation.z = -0.1;
    group.add(backCush);
  }
  const sofaGuestBack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 0.78, 2.54)), sofaGuestMat);
  sofaGuestBack.position.set(6.62, 0.49, 3.5);
  group.add(sofaGuestBack);
  for (const az of [2.3, 4.7]) {
    const arm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.36, 0.52, 0.2)), sofaGuestMat);
    arm.position.set(6.02, 0.36, az);
    group.add(arm);
    const armTop = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.095, 1.18, 6, 10)), sofaGuestMat);
    armTop.rotation.z = Math.PI / 2;
    armTop.position.set(6.02, 0.62, az);
    group.add(armTop);
  }

  // Guest Coffee Table (X: 3.6..4.8, Z: 3.0..4.1)
  const coffeeGuestFallback = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.15, 0.42, 1.05)), darkWoodMat);
  coffeeGuestFallback.position.y = 0.21;
  placeRoomGLB({
    assetId: 'modern_coffee_table_01',
    x: 4.2,
    z: 3.55,
    w: 1.18,
    h: 0.44,
    d: 1.06,
    fallback: coffeeGuestFallback,
  });

  // Guest TV/Display Console (X: 2.15..3.65, Z: 4.55..5.22) — top EXACTLY y = 0.56 for glass_decor!
  const tvConsole = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.48, 0.56, 0.64)), darkWoodMat);
  tvConsole.position.set(2.9, 0.28, 4.88);
  group.add(tvConsole);
  placeRoomGLB({
    assetId: 'television_02',
    x: 3.25,
    y: 0.56,
    z: 4.92,
    w: 0.72,
    h: 0.5,
    d: 0.24,
    rotY: Math.PI,
    shakeable: true,
  });
  placeRoomGLB({
    assetId: 'potted_plant_02',
    x: 6.45,
    z: 5.05,
    w: 0.46,
    h: 0.92,
    d: 0.46,
    shakeable: true,
  });
  placeRoomGLB({
    assetId: 'GreenChair_01',
    x: 4.2,
    z: 2.15,
    w: 0.72,
    h: 0.84,
    d: 0.72,
    rotY: 0.15,
  });
  placeRoomGLB({
    assetId: 'hanging_picture_frame_02',
    x: 6.84,
    y: 1.62,
    z: 3.5,
    w: 0.08,
    h: 0.64,
    d: 0.92,
    rotY: -Math.PI / 2,
  });
  // Entryway welcome mat just inside front double door
  const entryMat = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.6, 0.01, 0.82)), rugFamilyMat);
  entryMat.position.set(0.5, 0.005, 4.92);
  group.add(entryMat);

  // --- 4j. TERAS DEPAN FURNITURE (Z: 5.5..8.1, clear of walkway x=0.5 & medkit (-2.8, 6.6)) ---
  placeRoomGLB({
    assetId: 'painted_wooden_bench',
    x: 4.6,
    z: 6.15,
    w: 1.55,
    h: 0.86,
    d: 0.64,
    rotY: 0,
  });
  placeRoomGLB({
    assetId: 'WoodenTable_02',
    x: 4.6,
    z: 7.1,
    w: 1.05,
    h: 0.55,
    d: 0.65,
  });
  placeRoomGLB({
    assetId: 'painted_wooden_bench',
    x: -4.85,
    z: 6.15,
    w: 1.45,
    h: 0.86,
    d: 0.62,
    rotY: 0,
  });
  placeRoomGLB({
    assetId: 'potted_plant_01',
    x: -3.75,
    z: 6.05,
    w: 0.44,
    h: 0.86,
    d: 0.44,
  });
  placeRoomGLB({
    assetId: 'shrub_02',
    x: -6.2,
    z: 7.65,
    w: 0.75,
    h: 0.75,
    d: 0.75,
  });
  placeRoomGLB({
    assetId: 'shrub_02',
    x: 6.2,
    z: 7.65,
    w: 0.75,
    h: 0.75,
    d: 0.75,
  });

  // Shelter Floor Mats / Glow Indicators beneath all 3 shelter spots
  const shelterBeacons: THREE.Mesh[] = [];
  const shelterMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x16a34a,
      emissiveIntensity: 0.55,
      transparent: true,
      opacity: 0.42,
      roughness: 0.5,
    }),
  );
  for (const spot of HOUSE_SHELTER_SPOTS) {
    const ring = new THREE.Mesh(trackGeo(new THREE.RingGeometry(0.5, 0.72, 24)), shelterMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(spot.x, 0.014, spot.z);
    group.add(ring);
    shelterBeacons.push(ring);
  }

  // 5. Interactive Task Props:
  // 5a. Composite 8-part Indonesian 3kg LPG Melon Cylinder + Brass Regulator + Braided Hose in Dapur
  const lpgPos = { x: 5.45, z: -5.12 };
  const lpgGroup = new THREE.Group();
  lpgGroup.position.set(lpgPos.x, 0, lpgPos.z);

  const lpgGreenMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x22a858,
      roughness: 0.34,
      metalness: 0.34,
    }),
  );
  const lpgRimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x15803d,
      roughness: 0.44,
      metalness: 0.42,
    }),
  );
  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd4a546,
      roughness: 0.26,
      metalness: 0.84,
    }),
  );
  const hoseMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.68,
      metalness: 0.14,
    }),
  );

  // Rolled steel bottom foot ring
  const lpgFoot = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.195, 0.055, 18, 1, true)), lpgRimMat);
  lpgFoot.position.y = 0.028;
  lpgGroup.add(lpgFoot);

  // Sculpted LatheGeometry melon pressure vessel (realistic rounded shoulders & center weld seam)
  const melonProfile = [
    new THREE.Vector2(0.01, 0.04),
    new THREE.Vector2(0.17, 0.05),
    new THREE.Vector2(0.225, 0.11),
    new THREE.Vector2(0.235, 0.26),
    new THREE.Vector2(0.238, 0.275), // center weld ridge
    new THREE.Vector2(0.235, 0.29),
    new THREE.Vector2(0.225, 0.43),
    new THREE.Vector2(0.165, 0.50),
    new THREE.Vector2(0.07, 0.535),
    new THREE.Vector2(0.032, 0.55),
  ];
  const lpgBody = new THREE.Mesh(trackGeo(new THREE.LatheGeometry(melonProfile, 22)), lpgGreenMat);
  lpgBody.castShadow = true;
  lpgBody.receiveShadow = true;
  lpgGroup.add(lpgBody);

  // Protective top collar handle guard
  const lpgCollar = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.135, 0.142, 0.12, 18, 1, true)),
    lpgRimMat,
  );
  lpgCollar.position.y = 0.565;
  lpgGroup.add(lpgCollar);

  // Brass neck + regulator block + dial gauge
  const brassNeck = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.026, 0.03, 0.09, 10)), brassMat);
  brassNeck.position.y = 0.58;
  lpgGroup.add(brassNeck);
  const regBody = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.052, 0.052, 0.052, 14)), metalMat);
  regBody.position.set(0.025, 0.625, -0.02);
  lpgGroup.add(regBody);
  const gaugeDial = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.026, 0.026, 0.018, 12)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25 })),
  );
  gaugeDial.position.set(0.025, 0.658, -0.02);
  lpgGroup.add(gaugeDial);

  // Curved braided rubber gas hose running from regulator up toward kitchen counter
  const hoseCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.06, 0.62, -0.03),
    new THREE.Vector3(0.24, 0.66, -0.18),
    new THREE.Vector3(0.45, 0.52, -0.45),
    new THREE.Vector3(0.62, 0.72, -0.62),
  ]);
  const gasHose = new THREE.Mesh(trackGeo(new THREE.TubeGeometry(hoseCurve, 14, 0.014, 7, false)), hoseMat);
  lpgGroup.add(gasHose);
  group.add(lpgGroup);

  const gasValveWheel = new THREE.Group();
  gasValveWheel.position.set(lpgPos.x, 0.66, lpgPos.z);
  const valveStem = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.022, 0.024, 0.08, 8)), brassMat);
  gasValveWheel.add(valveStem);
  const redValveMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35, metalness: 0.18 }));
  const valveRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.088, 0.018, 8, 18)), redValveMat);
  valveRing.rotation.x = Math.PI / 2;
  valveRing.position.y = 0.045;
  gasValveWheel.add(valveRing);
  const spokeA = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.16, 0.016, 0.022)), redValveMat);
  spokeA.position.y = 0.045;
  const spokeB = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.022, 0.016, 0.16)), redValveMat);
  spokeB.position.y = 0.045;
  gasValveWheel.add(spokeA, spokeB);
  group.add(gasValveWheel);

  // Gas leak hiss particles
  const leakCount = 24;
  const leakPositions = new Float32Array(leakCount * 3);
  for (let i = 0; i < leakCount; i++) {
    leakPositions[i * 3] = lpgPos.x + (Math.random() - 0.5) * 0.22;
    leakPositions[i * 3 + 1] = 0.66 + (i / leakCount) * 0.9;
    leakPositions[i * 3 + 2] = lpgPos.z + (Math.random() - 0.5) * 0.22;
  }
  const leakGeo = trackGeo(new THREE.BufferGeometry());
  leakGeo.setAttribute('position', new THREE.BufferAttribute(leakPositions, 3));
  const gasLeakParticles = new THREE.Points(
    leakGeo,
    trackMat(
      new THREE.PointsMaterial({
        color: 0xe2e8f0,
        size: 0.12,
        transparent: true,
        opacity: 0.55,
      }),
    ),
  );
  group.add(gasLeakParticles);

  // 5b. Composite 3D PLN MCB Electrical Panel mounted flush on interior corridor wall (x = -3.02, z = 4.45)
  const mcbSideMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b4654, roughness: 0.42, metalness: 0.6 }));
  const mcbFaceMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: mcbFrontTex,
      roughness: 0.36,
      metalness: 0.45,
    }),
  );
  const mcbBox = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.14, 0.62, 0.54)),
    [mcbFaceMat, mcbSideMat, mcbSideMat, mcbSideMat, mcbSideMat, mcbSideMat],
  );
  mcbBox.position.set(-3.01, 1.48, HOUSE_TASKS[1].z);
  mcbBox.castShadow = true;
  group.add(mcbBox);
  // Twin PVC/steel electrical conduit pipes running up into ceiling
  for (const cz of [HOUSE_TASKS[1].z - 0.12, HOUSE_TASKS[1].z + 0.12]) {
    const conduit = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.018, 0.018, 1.15, 8)), metalMat);
    conduit.position.set(-3.04, 2.32, cz);
    group.add(conduit);
  }
  const mcbLeverPlate = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.03, 0.18, 0.16)), mcbSideMat);
  mcbLeverPlate.position.set(-2.93, 1.46, HOUSE_TASKS[1].z - 0.11);
  group.add(mcbLeverPlate);
  const mcbHandle = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.075, 0.095, 0.13)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.32, metalness: 0.15 })),
  );
  mcbHandle.position.set(-2.90, 1.46, HOUSE_TASKS[1].z - 0.11);
  group.add(mcbHandle);
  const mcbLedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 1.5,
    }),
  );
  const mcbLedBezel = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.046, 0.046, 0.025, 12)), stainlessMat);
  mcbLedBezel.rotation.z = Math.PI / 2;
  mcbLedBezel.position.set(-2.935, 1.69, HOUSE_TASKS[1].z + 0.15);
  group.add(mcbLedBezel);
  const mcbLed = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.034, 10, 10)), mcbLedMat);
  mcbLed.position.set(-2.92, 1.69, HOUSE_TASKS[1].z + 0.15);
  group.add(mcbLed);

  // 5c. Tas Siaga Bencana Station (Poly Haven vintage_suitcase) at TAS_SIAGA_POS (-1.65, 0, 4.25)
  const bagDropMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.65,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
    }),
  );
  const bagDropRing = new THREE.Mesh(trackGeo(new THREE.RingGeometry(0.46, 0.64, 28)), bagDropMat);
  bagDropRing.rotation.x = -Math.PI / 2;
  bagDropRing.position.set(TAS_SIAGA_POS.x, 0.018, TAS_SIAGA_POS.z);
  group.add(bagDropRing);

  const tasStandMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.72,
      metalness: 0.1,
    }),
  );
  const tasStand = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.42, 0.45, 0.04, 20)), tasStandMat);
  tasStand.position.set(TAS_SIAGA_POS.x, 0.02, TAS_SIAGA_POS.z);
  group.add(tasStand);

  const tasSiagaGroup = new THREE.Group();
  tasSiagaGroup.position.set(TAS_SIAGA_POS.x, 0.04, TAS_SIAGA_POS.z);
  const bagFallback = new THREE.Group();
  const bagBody = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.48, 0.34, 0.24)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.62 })),
  );
  bagBody.position.y = 0.17;
  bagFallback.add(bagBody);
  const bagReflective = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.49, 0.06, 0.25)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.55,
      }),
    ),
  );
  bagReflective.position.y = 0.22;
  bagFallback.add(bagReflective);
  tasSiagaGroup.add(bagFallback);

  const bagCrossBadge = new THREE.Group();
  bagCrossBadge.position.set(0, 0.62, 0);
  const crossBack = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.14, 0.14, 0.025, 16)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfef3c7, emissiveIntensity: 0.35 })),
  );
  crossBack.rotation.x = Math.PI / 2;
  bagCrossBadge.add(crossBack);
  const crossMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xb91c1c, emissiveIntensity: 0.5 }));
  const crossV = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.055, 0.16, 0.036)), crossMat);
  const crossH = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.16, 0.055, 0.036)), crossMat);
  bagCrossBadge.add(crossV, crossH);
  tasSiagaGroup.add(bagCrossBadge);
  group.add(tasSiagaGroup);

  loadPolyHavenModel(extractAssetIdFromModelUrl(TAS_SIAGA_MODEL_URL), 40000, 'high')
    .then((sceneRoot) => {
      if (!sceneRoot || disposed) {
        if (!disposed) onPropSettled?.();
        return;
      }
      const seated = normalizeAndSeatGLB(sceneRoot, 0.64);
      seated.rotation.y = Math.PI * 0.18;
      sceneRoot.traverse((child) => {
        const mesh = child as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.castShadow = !isMobile;
          mesh.receiveShadow = true;
        }
      });
      bagFallback.visible = false;
      tasSiagaGroup.add(seated);
      onPropSettled?.();
    })
    .catch((err) => {
      console.warn('Poly Haven tas siaga model failed, using procedural fallback', err);
      if (!disposed) onPropSettled?.();
    });

  // 5d. All 10 Emergency Bag Items (Poly Haven GLBs via cached loader) spread cleanly across the house
  const itemHandles = new Map<string, HouseWorldItemHandle>();
  const sharedRingGeo = trackGeo(new THREE.RingGeometry(0.24, 0.34, 24));
  const fallbackBoxGeo = trackGeo(new THREE.BoxGeometry(0.22, 0.22, 0.22));
  const fallbackBoxMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.45 }),
  );

  for (const item of EMERGENCY_BAG_ITEMS) {
    const itemGroup = new THREE.Group();
    itemGroup.position.set(item.surfacePos.x, item.surfacePos.y, item.surfacePos.z);

    const modelRoot = new THREE.Group();
    const fallbackMesh = new THREE.Mesh(fallbackBoxGeo, fallbackBoxMat);
    fallbackMesh.position.y = 0.11;
    modelRoot.add(fallbackMesh);
    itemGroup.add(modelRoot);

    const ringMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.72,
        transparent: true,
        opacity: 0.62,
        side: THREE.DoubleSide,
      }),
    );
    const ring = new THREE.Mesh(sharedRingGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, 0.015, 0);
    itemGroup.add(ring);

    group.add(itemGroup);

    const handle: HouseWorldItemHandle = {
      id: item.id,
      group: itemGroup,
      modelRoot,
      ring,
      ringMat,
      baseY: item.surfacePos.y,
      handMesh: null,
    };
    itemHandles.set(item.id, handle);

    loadPolyHavenModel(extractAssetIdFromModelUrl(item.modelUrl), 40000, 'high')
      .then((sceneRoot) => {
        if (!sceneRoot || disposed) {
          if (!disposed) onPropSettled?.();
          return;
        }
        const seated = normalizeAndSeatGLB(sceneRoot, item.targetSizeM);
        if (item.rotationY) seated.rotation.y = item.rotationY;
        sceneRoot.traverse((child) => {
          const mesh = child as THREE.Mesh;
          if (mesh.isMesh) {
            mesh.castShadow = !isMobile;
            mesh.receiveShadow = true;
          }
        });
        fallbackMesh.visible = false;
        modelRoot.add(seated);

        const handClone = seated.clone(true);
        handClone.scale.multiplyScalar(0.88);
        handle.handMesh = handClone;
        onPropSettled?.();
      })
      .catch((err) => {
        console.warn(`Poly Haven item model failed for ${item.id}, using procedural fallback`, err);
        if (!disposed) onPropSettled?.();
      });
  }

  // 5e. Post-quake obstacles, Stove Fire, Poly Haven APAR Extinguisher & Medkit Stations
  const obstacleRoot = new THREE.Group();
  obstacleRoot.visible = false;
  const obstacleGroups = new Map<string, THREE.Group>();
  const wireSparkMeshes: THREE.Mesh[] = [];
  const shardMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.28,
      roughness: 0.08,
      metalness: 0.65,
      transparent: true,
      opacity: 0.85,
    }),
  );
  const hazardStripeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xb45309,
      emissiveIntensity: 0.28,
      roughness: 0.55,
    }),
  );
  const cableMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.4 }),
  );
  const sparkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0x38bdf8,
      emissiveIntensity: 2.2,
    }),
  );

  for (const obs of HOUSE_OBSTACLES) {
    const og = new THREE.Group();
    og.position.set(obs.x, 0, obs.z);
    if (obs.kind === 'danger') {
      const baseRing = new THREE.Mesh(
        trackGeo(new THREE.RingGeometry(0.45, 0.55, 20)),
        trackMat(
          new THREE.MeshStandardMaterial({
            color: 0xef4444,
            emissive: 0xb91c1c,
            emissiveIntensity: 0.35,
            transparent: true,
            opacity: 0.45,
            side: THREE.DoubleSide,
          }),
        ),
      );
      baseRing.rotation.x = -Math.PI / 2;
      baseRing.position.y = 0.012;
      og.add(baseRing);
      for (let i = 0; i < 9; i++) {
        const ang = (i / 9) * Math.PI * 2;
        const r = 0.14 + (i % 3) * 0.15;
        const shard = new THREE.Mesh(
          trackGeo(new THREE.ConeGeometry(0.065 + (i % 2) * 0.03, 0.05, 3)),
          shardMat,
        );
        shard.position.set(Math.cos(ang) * r, 0.025, Math.sin(ang) * r * 0.78);
        shard.rotation.set(0.3 * (i % 3), ang, 0.25);
        og.add(shard);
      }
    } else if (obs.kind === 'jump') {
      // Orient plank across walking axis (either wide-X or wide-Z depending on obs.w vs obs.d)
      const pw = Math.max(obs.w, obs.d) === obs.w ? obs.w : obs.w * 0.56;
      const pd = Math.max(obs.w, obs.d) === obs.d ? obs.d : obs.d * 0.56;
      const plank = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(pw, 0.32, pd)), darkWoodMat);
      plank.position.y = 0.16;
      og.add(plank);
      const stripe = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(pw + 0.02, 0.06, pd + 0.04)),
        hazardStripeMat,
      );
      stripe.position.y = 0.3;
      og.add(stripe);
    } else if (obs.kind === 'crouch') {
      const wireCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-obs.w * 0.5, 2.20, 0),
        new THREE.Vector3(-obs.w * 0.2, 1.44, 0.05),
        new THREE.Vector3(0, 1.36, 0),
        new THREE.Vector3(obs.w * 0.2, 1.44, -0.05),
        new THREE.Vector3(obs.w * 0.5, 2.20, 0),
      ]);
      const wireMesh = new THREE.Mesh(
        trackGeo(new THREE.TubeGeometry(wireCurve, 12, 0.028, 6, false)),
        cableMat,
      );
      og.add(wireMesh);
      const spark = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.09, 0)), sparkMat);
      spark.position.set(0, 1.34, 0);
      og.add(spark);
      wireSparkMeshes.push(spark);
    }
    obstacleGroups.set(obs.id, og);
    obstacleRoot.add(og);
  }
  group.add(obstacleRoot);

  // Small Kitchen Stove Fire
  const stoveFireGroup = new THREE.Group();
  stoveFireGroup.position.set(HOUSE_STOVE_FIRE_POS.x, 1.04, HOUSE_STOVE_FIRE_POS.z);
  stoveFireGroup.visible = false;
  const fireOuterMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xea580c,
      emissiveIntensity: 1.9,
      transparent: true,
      opacity: 0.88,
    }),
  );
  const fireInnerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfacc15,
      emissiveIntensity: 2.2,
    }),
  );
  const flameOuter = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.28, 0.65, 8)), fireOuterMat);
  flameOuter.position.y = 0.32;
  const flameInner = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.14, 0.42, 7)), fireInnerMat);
  flameInner.position.y = 0.22;
  const stoveFireLight = new THREE.PointLight(0xf97316, 0, 5.5, 1.8);
  stoveFireLight.position.y = 0.55;
  stoveFireGroup.add(flameOuter, flameInner, stoveFireLight);
  group.add(stoveFireGroup);

  // Poly Haven APAR Fire Extinguisher at HOUSE_EXTINGUISHER_POS
  const aparGroup = new THREE.Group();
  aparGroup.position.set(HOUSE_EXTINGUISHER_POS.x, 0, HOUSE_EXTINGUISHER_POS.z);
  const aparRing = new THREE.Mesh(
    trackGeo(new THREE.RingGeometry(0.22, 0.32, 20)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: 0xdc2626,
        emissiveIntensity: 0.6,
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
      }),
    ),
  );
  aparRing.rotation.x = -Math.PI / 2;
  aparRing.position.y = 0.015;
  aparGroup.add(aparRing);
  const aparFallback = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.09, 0.09, 0.48, 12)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35, metalness: 0.25 })),
  );
  aparFallback.position.y = 0.24;
  aparGroup.add(aparFallback);
  group.add(aparGroup);

  loadPolyHavenModel('korean_fire_extinguisher_01', 40000, 'normal').then((sceneRoot) => {
    if (!sceneRoot || disposed) return;
    const seated = normalizeAndSeatGLB(sceneRoot, 0.58);
    aparFallback.visible = false;
    aparGroup.add(seated);
  });

  // Poly Haven Medkit Stations for Mode Rumah
  const medkitHandles = new Map<string, THREE.Group>();
  const medkitRingGeo = trackGeo(new THREE.RingGeometry(0.24, 0.34, 20));
  const medkitRingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x16a34a,
      emissiveIntensity: 0.65,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    }),
  );
  for (const mk of HOUSE_MEDKITS) {
    const mg = new THREE.Group();
    mg.position.set(mk.x, 0, mk.z);
    const mRing = new THREE.Mesh(medkitRingGeo, medkitRingMat);
    mRing.rotation.x = -Math.PI / 2;
    mRing.position.y = 0.015;
    mg.add(mRing);
    const mFallback = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.32, 0.18, 0.24)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.4 })),
    );
    mFallback.position.y = 0.09;
    mg.add(mFallback);
    medkitHandles.set(mk.id, mg);
    group.add(mg);

    loadPolyHavenModel('medical_box', 40000, 'normal').then((sceneRoot) => {
      if (!sceneRoot || disposed) return;
      const seated = normalizeAndSeatGLB(sceneRoot, 0.42);
      mFallback.visible = false;
      mg.add(seated);
    });
  }

  // 6. Outdoor Yard Assembly Zone + Signage + Fence + Backdrop Trees
  const assemblyRing = new THREE.Mesh(
    trackGeo(new THREE.RingGeometry(1.9, 2.55, 36)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x22c55e,
        emissive: 0x16a34a,
        emissiveIntensity: 0.8,
        side: THREE.DoubleSide,
      }),
    ),
  );
  assemblyRing.rotation.x = -Math.PI / 2;
  assemblyRing.position.set(HOUSE_WORLD.assemblyCenter.x, 0.015, HOUSE_WORLD.assemblyCenter.z);
  group.add(assemblyRing);

  const assemblyPad = new THREE.Mesh(
    trackGeo(new THREE.CircleGeometry(1.9, 32)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x065f46,
        emissive: 0x047857,
        emissiveIntensity: 0.3,
        roughness: 0.75,
      }),
    ),
  );
  assemblyPad.rotation.x = -Math.PI / 2;
  assemblyPad.position.set(HOUSE_WORLD.assemblyCenter.x, 0.008, HOUSE_WORLD.assemblyCenter.z);
  group.add(assemblyPad);

  const signTex = createHouseSignTex(
    'TITIK KUMPUL KELUARGA',
    'HALAMAN TERBUKA AMAN',
    '#064e3b',
    '#ecfdf5',
  );
  textures.push(signTex);
  const pole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.05, 0.06, 2.4, 10)), metalMat);
  pole.position.set(-2.6, 1.2, 14.8);
  group.add(pole);
  const signBoard = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.1, 0.78, 0.08)),
    trackMat(new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.45 })),
  );
  signBoard.position.set(-2.6, 2.35, 14.8);
  group.add(signBoard);

  // Yard boundary fences around perimeter (left x=-9.85, right x=9.85, far z=17.85)
  const fenceMat = woodMat;
  for (const fx of [-9.85, 9.85]) {
    const rail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 1.05, 24.8)), fenceMat);
    rail.position.set(fx, 0.525, 5.6);
    group.add(rail);
  }
  const frontFenceL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(8.4, 1.0, 0.16)), fenceMat);
  frontFenceL.position.set(-5.7, 0.5, 17.85);
  group.add(frontFenceL);
  const frontFenceR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(8.4, 1.0, 0.16)), fenceMat);
  frontFenceR.position.set(5.7, 0.5, 17.85);
  group.add(frontFenceR);

  // Composite multi-tiered tropical garden trees outside perimeter (subtle wind sway!)
  const trunkMat = darkWoodMat;
  const leafMatA = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e6b3a, roughness: 0.86 }));
  const leafMatB = trackMat(new THREE.MeshStandardMaterial({ color: 0x2c8146, roughness: 0.82 }));
  const leafMatC = trackMat(new THREE.MeshStandardMaterial({ color: 0x17532d, roughness: 0.9 }));
  const treeCrownsToSway: THREE.Group[] = [];
  const treeCoords: Array<[number, number, number]> = [
    [-11.8, 10.5, 1.05],
    [-12.2, 16.2, 1.15],
    [11.6, 9.8, 0.98],
    [12.0, 15.8, 1.12],
    [-8.5, 16.1, 0.92],
    [8.2, 16.0, 1.0],
  ];
  for (let ti = 0; ti < treeCoords.length; ti++) {
    const [tx, tz, sc] = treeCoords[ti];
    const treeGroup = new THREE.Group();
    treeGroup.position.set(tx, 0, tz);
    treeGroup.scale.setScalar(sc);

    const rootFlare = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.26, 0.42, 0.55, 8)), trunkMat);
    rootFlare.position.y = 0.275;
    treeGroup.add(rootFlare);

    const trunk = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.16, 0.27, 2.35, 9)), trunkMat);
    trunk.position.y = 1.45;
    trunk.castShadow = true;
    treeGroup.add(trunk);

    const crownPivot = new THREE.Group();
    crownPivot.position.y = 2.4;
    for (let bi = 0; bi < 3; bi++) {
      const ang = (bi / 3) * Math.PI * 2 + ti * 0.7;
      const bough = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.06, 0.11, 1.1, 7)), trunkMat);
      bough.position.set(Math.cos(ang) * 0.36, 0.38, Math.sin(ang) * 0.36);
      bough.rotation.z = -Math.cos(ang) * 0.55;
      bough.rotation.x = Math.sin(ang) * 0.55;
      crownPivot.add(bough);
    }

    const clusters: Array<[number, number, number, number, THREE.Material]> = [
      [0, 1.05, 0, 1.18, leafMatB],
      [-0.78, 0.52, 0.36, 0.92, leafMatA],
      [0.75, 0.62, -0.32, 0.88, leafMatA],
      [0.12, 0.48, 0.78, 0.85, leafMatC],
      [-0.22, 0.68, -0.74, 0.84, leafMatC],
    ];
    for (const [cx, cy, cz, cr, cm] of clusters) {
      const cl = new THREE.Mesh(trackGeo(new THREE.IcosahedronGeometry(cr, 1)), cm);
      cl.position.set(cx, cy, cz);
      cl.scale.set(1.12, 0.76, 1.08);
      cl.castShadow = true;
      crownPivot.add(cl);
    }
    treeGroup.add(crownPivot);
    treeCrownsToSway.push(crownPivot);
    group.add(treeGroup);
  }

  let lastLightKey = '';
  const applyLighting = (mode: HouseLightingMode, blackoutActive: boolean) => {
    const key = `${mode}:${blackoutActive ? 1 : 0}`;
    if (key === lastLightKey) return;
    lastLightKey = key;
    const isNight = mode === 'night';
    const powerIntensity = blackoutActive ? 0.08 : isNight ? 1.85 : 0.9;
    for (const pt of wallPendants) {
      pt.intensity = powerIntensity;
    }
    for (const lm of ceilingLamps) {
      lm.emissiveIntensity = blackoutActive ? 0.05 : isNight ? 1.25 : 0.6;
    }
    for (const wm of windowMats) {
      wm.color.setHex(isNight ? 0x1e3a5f : 0xbae6fd);
      wm.emissiveIntensity = blackoutActive ? 0.04 : isNight ? 0.38 : 0.15;
    }
  };

  const updateVisuals: HouseWorldHandle['updateVisuals'] = ({
    timeSec,
    quakeIntensity,
    gasClosed,
    mcbTripped,
    bagPicked,
    lighting,
    isPrepPhase = false,
    obstaclesActive = false,
    stoveFireOut = false,
    hasExtinguisher = false,
    usedMedkitIds,
    activeMagnitude = 6.4,
    packedItemIds,
    carriedItemId = null,
    nearestItemId = null,
    nearBagDrop = false,
  }) => {
    applyLighting(lighting, mcbTripped);

    obstacleRoot.visible = obstaclesActive && !isPrepPhase;
    if (obstacleRoot.visible) {
      for (const obs of HOUSE_OBSTACLES) {
        const og = obstacleGroups.get(obs.id);
        if (!og) continue;
        const enabledByMag = activeMagnitude >= obs.minMagnitude;
        og.visible = enabledByMag && (!obs.clearedByMcb || !mcbTripped);
      }
      const sparkOn = activeMagnitude >= 8.2 && !mcbTripped && Math.sin(timeSec * 23) > 0.35;
      for (const sp of wireSparkMeshes) {
        sp.visible = sparkOn;
        if (sparkOn) {
          const sScale = 0.75 + Math.abs(Math.sin(timeSec * 37)) * 0.95;
          sp.scale.setScalar(sScale);
        }
      }
    }

    const showFire = obstaclesActive && !isPrepPhase && !stoveFireOut;
    stoveFireGroup.visible = showFire;
    stoveFireLight.intensity = showFire ? 1.3 + Math.sin(timeSec * 19) * 0.35 : 0;
    if (showFire) {
      flameOuter.scale.set(
        0.92 + Math.sin(timeSec * 17) * 0.14,
        0.85 + Math.cos(timeSec * 21) * 0.22,
        0.92 + Math.sin(timeSec * 15) * 0.14,
      );
      flameInner.scale.set(
        0.88 + Math.cos(timeSec * 23) * 0.15,
        0.82 + Math.sin(timeSec * 27) * 0.2,
        0.88 + Math.cos(timeSec * 19) * 0.15,
      );
    }
    aparGroup.visible = !hasExtinguisher && !stoveFireOut;

    for (const mk of HOUSE_MEDKITS) {
      const mg = medkitHandles.get(mk.id);
      if (!mg) continue;
      const used = usedMedkitIds ? usedMedkitIds.has(mk.id) : false;
      mg.visible = !isPrepPhase && !used && activeMagnitude >= mk.minMagnitude;
    }

    gasValveWheel.rotation.y = gasClosed ? Math.PI * 0.75 : timeSec * 1.4;
    gasLeakParticles.visible = !gasClosed && !isPrepPhase;
    if (gasLeakParticles.visible) {
      const posAttr = gasLeakParticles.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < posAttr.count; i++) {
        let ny = posAttr.getY(i) + 0.015;
        if (ny > 1.55) ny = 0.66;
        posAttr.setY(i, ny);
      }
      posAttr.needsUpdate = true;
    }

    mcbHandle.rotation.z = mcbTripped ? 0.65 : -0.45;
    mcbLedMat.color.setHex(mcbTripped ? 0x22c55e : 0xef4444);
    mcbLedMat.emissive.setHex(mcbTripped ? 0x22c55e : 0xef4444);

    tasSiagaGroup.visible = !bagPicked;
    bagDropRing.visible = !bagPicked;
    if (!bagPicked) {
      tasSiagaGroup.position.y =
        0.04 + (isPrepPhase ? Math.sin(timeSec * 2.6) * 0.012 : Math.sin(timeSec * 3.1) * 0.016);
      bagCrossBadge.rotation.y = timeSec * 1.6;
      const dropPulse =
        nearBagDrop || (isPrepPhase && Boolean(carriedItemId))
          ? 1.0 + Math.sin(timeSec * 6.0) * 0.1
          : 1.0 + Math.sin(timeSec * 2.8) * 0.04;
      bagDropRing.scale.set(dropPulse, dropPulse, 1);
      bagDropMat.color.setHex(carriedItemId ? 0x22c55e : 0xf59e0b);
      bagDropMat.emissive.setHex(carriedItemId ? 0x16a34a : 0xd97706);
      bagDropMat.opacity = nearBagDrop ? 0.92 : isPrepPhase ? 0.68 : 0.48;
    }

    let idx = 0;
    for (const [id, handle] of itemHandles) {
      idx += 1;
      const isPacked = packedItemIds ? packedItemIds.has(id) : false;
      const isCarried = carriedItemId === id;
      const showOnSurface = !isPacked && !isCarried;
      handle.group.visible = showOnSurface;
      if (!showOnSurface) continue;

      handle.ring.visible = isPrepPhase;
      if (isPrepPhase) {
        const isNearest = nearestItemId === id;
        const bob = Math.sin(timeSec * 2.8 + idx * 0.9) * 0.025;
        handle.modelRoot.position.y = Math.max(0, bob + 0.02);
        handle.ringMat.color.setHex(isNearest ? 0xf59e0b : 0x38bdf8);
        handle.ringMat.emissive.setHex(isNearest ? 0xd97706 : 0x0284c7);
        handle.ringMat.opacity = isNearest ? 0.92 : 0.55;
        const rScale = isNearest
          ? 1.16 + Math.sin(timeSec * 6) * 0.08
          : 1.0 + Math.sin(timeSec * 2.8 + idx) * 0.05;
        handle.ring.scale.set(rScale, rScale, 1);
      } else {
        handle.modelRoot.position.y = 0;
      }
    }

    const pulse = 1 + Math.sin(timeSec * 3.4) * 0.04;
    assemblyRing.scale.set(pulse, pulse, 1);

    // Gentle tropical breeze sway + seismic rustle on yard trees
    const treeAmp = 0.024 + quakeIntensity * 0.065;
    const treeFreq = quakeIntensity > 0.08 ? 6.5 : 1.25;
    for (let i = 0; i < treeCrownsToSway.length; i++) {
      const crown = treeCrownsToSway[i];
      crown.rotation.z = Math.sin(timeSec * treeFreq + i * 1.15) * treeAmp;
      crown.rotation.x = Math.cos(timeSec * (treeFreq * 0.78) + i * 0.85) * (treeAmp * 0.6);
    }

    if (quakeIntensity > 0.05) {
      for (let i = 0; i < interiorPropsToShake.length; i++) {
        const obj = interiorPropsToShake[i];
        obj.rotation.z = Math.sin(timeSec * 32 + i * 2.1) * 0.045 * quakeIntensity;
      }
    } else {
      for (const obj of interiorPropsToShake) {
        obj.rotation.z = 0;
      }
    }
  };

  const dispose = () => {
    disposed = true;
    for (const g of geometries) g.dispose();
    for (const m of materials) m.dispose();
    for (const t of textures) t.dispose();
    for (const s of pbrSets) disposePBRSet(s);
  };

  return {
    group,
    wallPendants,
    windowMats,
    ceilingLamps,
    gasValveWheel,
    gasLeakParticles,
    mcbHandle,
    mcbLedMat,
    tasSiagaGroup,
    bagDropRing,
    itemHandles,
    assemblyRing,
    shelterBeacons,
    interiorPropsToShake,
    setFrontCutaway,
    applyLighting,
    updateVisuals,
    dispose,
  };
}
