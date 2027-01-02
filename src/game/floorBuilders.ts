import * as THREE from 'three';
import {
  FLOOR_ELEVATION,
  type AxisBox,
  type WalkableZone3D,
} from './earthquakeEngine';
import { ensureUV2 } from '../utils/polyHavenLoader';
import {
  addBoxMesh,
  buildCeilingTileSet,
  buildFloorDecal,
  buildMedkitGroup,
  buildSwitchbackStairwell,
  buildValveWheel,
  createAssemblyPadTexture,
  createSignTexture,
  type CeilingTileItem,
  type MedkitStation,
  type OfficeMaterials,
  type ParticleEmitterRef,
  type StairwellResult,
} from './sceneBuilders';
import {
  buildRealisticGlassShardFan,
  buildRealisticLowRubbleMound,
  createDamageLayer,
  createWallCrackTexture,
  type BuildingDamageLayer,
} from './quakeDamageSystem';

const H = 3.35;

let cachedFloorCrackMats: THREE.MeshBasicMaterial[] | null = null;
function getSharedFloorCrackMats(): THREE.MeshBasicMaterial[] {
  if (cachedFloorCrackMats) return cachedFloorCrackMats;
  const makeMat = (kind: 'hairline' | 'diagonal' | 'x_crack' | 'breach', seed: number, opacity: number) => {
    const tex = createWallCrackTexture(kind, seed);
    tex.userData.__sharedCache = true;
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    mat.userData.__sharedCache = true;
    return mat;
  };
  cachedFloorCrackMats = [
    makeMat('hairline', 411, 0.78),
    makeMat('diagonal', 421, 0.9),
    makeMat('x_crack', 431, 0.95),
    makeMat('breach', 443, 0.99),
  ];
  return cachedFloorCrackMats;
}

function attachFloorDamageLayer(
  parent: THREE.Group,
  rubbleMat: THREE.Material,
  specs: Array<{
    minTier: 1 | 2 | 3 | 4;
    x: number;
    y: number;
    z: number;
    w: number;
    h: number;
    rotY: number;
    rubbleAt?: { rx: number; rz: number; seed: number };
  }>,
): BuildingDamageLayer {
  const layer = createDamageLayer();
  const matsArr = getSharedFloorCrackMats();
  for (const s of specs) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(s.w, s.h), matsArr[s.minTier - 1]);
    m.position.set(s.x, s.y, s.z);
    m.rotation.y = s.rotY;
    m.visible = false;
    layer.root.add(m);
    layer.wallOverlays.push({ mesh: m, minTier: s.minTier });
    if (s.rubbleAt) {
      const rb = buildRealisticLowRubbleMound(1.35, 0.85, rubbleMat, s.rubbleAt.seed);
      rb.position.set(s.rubbleAt.rx, 0, s.rubbleAt.rz);
      rb.visible = false;
      layer.root.add(rb);
      layer.breachRubble.push({ mesh: rb, minTier: s.minTier });
    }
  }
  layer.reset();
  parent.add(layer.root);
  return layer;
}

function createEmissiveStripMat(color = 0xfff3dc, emissive = 0xffd7a3, intensity = 1.6) {
  return new THREE.MeshStandardMaterial({
    color,
    emissive,
    emissiveIntensity: intensity,
    roughness: 0.25,
  });
}

export interface Floor4SceneObjects {
  floor4Group: THREE.Group;
  stairE43: StairwellResult;
  spawnPos: { x: number; z: number; yaw: number };
  walkableZones: WalkableZone3D[];
  solidObstacles: AxisBox[];
  occluders: THREE.Object3D[];
  lowDuctZone: AxisBox;
  breakerPos: { x: number; z: number };
  breakerBoxGroup: THREE.Group;
  breakerLedMesh: THREE.Mesh;
  breakerHandle: THREE.Group;
  breakerLedMat: THREE.MeshStandardMaterial;
  breakerSparkEmitter: ParticleEmitterRef;
  upsPos: { x: number; z: number };
  upsBoxGroup: THREE.Group;
  upsLedMesh: THREE.Mesh;
  upsHandle: THREE.Group;
  upsLedMat: THREE.MeshStandardMaterial;
  medkitPos: { x: number; z: number };
  medkitGroup: THREE.Group;
  medkitTarget: THREE.Group;
  medkitStations: MedkitStation[];
  alarmPos: { x: number; z: number };
  alarmBoxGroup: THREE.Group;
  alarmLedMesh: THREE.Mesh;
  alarmHandle: THREE.Group;
  alarmLedMat: THREE.MeshStandardMaterial;
  ductBodyGroup: THREE.Group;
  serverRackGroups: THREE.Group[];
  npc2Spawn: { x: number; z: number };
  aftershockTrigger: AxisBox;
  damageLayer: BuildingDamageLayer;
  ceilingTiles: CeilingTileItem[];
  variantRubbleGroup: THREE.Group;
  applyTaskLayout: (slots: {
    floor4Breaker?: { x: number; z: number; anchorX?: number; anchorZ?: number };
    floor4Ups: { x: number; z: number };
    floor4Alarm: { x: number; z: number };
  }) => void;
}

export interface Floor3SceneObjects {
  floor3Group: THREE.Group;
  stairW32: StairwellResult;
  spawnPos: { x: number; z: number; yaw: number };
  walkableZones: WalkableZone3D[];
  solidObstacles: AxisBox[];
  occluders: THREE.Object3D[];
  crawlTableZone: AxisBox;
  stovePos: { x: number; z: number };
  stoveGroup: THREE.Group;
  stoveLedMesh: THREE.Mesh;
  stoveLedMat: THREE.MeshStandardMaterial;
  stoveFlameGroup: THREE.Group;
  stoveFireLight: THREE.PointLight;
  slipZone: AxisBox;
  spillMarkPos: { x: number; z: number };
  spillMarkGroup: THREE.Group;
  spillGuideRing: THREE.Mesh;
  valvePos: { x: number; z: number };
  valveWheel: THREE.Object3D;
  steamZone: AxisBox;
  steamOrigin: { x: number; z: number };
  steamEmitter: ParticleEmitterRef;
  fireAlarmGroup: THREE.Group;
  clinicBedGroup: THREE.Group;
  steamPipeGroup: THREE.Group;
  medkitPos: { x: number; z: number };
  medkitGroup: THREE.Group;
  medkitTarget: THREE.Group;
  medkitStations: MedkitStation[];
  npc3Spawn: { x: number; z: number };
  damageLayer: BuildingDamageLayer;
  ceilingTiles: CeilingTileItem[];
  variantRubbleGroup: THREE.Group;
  applyTaskLayout: (slots: {
    floor3Valve: { x: number; z: number };
    floor3SpillMark: { x: number; z: number };
  }) => void;
}

export interface Floor2SceneObjects {
  floor2Group: THREE.Group;
  stairE21: StairwellResult;
  spawnPos: { x: number; z: number; yaw: number };
  walkableZones: WalkableZone3D[];
  solidObstacles: AxisBox[];
  occluders: THREE.Object3D[];
  extinguisherPos: { x: number; z: number };
  extinguisherMeshGroup: THREE.Group;
  firePos: { x: number; z: number };
  fireZone: AxisBox;
  fireGroup: THREE.Group;
  fireBoxGroup: THREE.Group;
  fireLight: THREE.PointLight;
  fireEmitter: ParticleEmitterRef;
  shelfGroups: THREE.Group[];
  mcbPos: { x: number; z: number };
  mcbBoxGroup: THREE.Group;
  mcbLedMesh: THREE.Mesh;
  mcbHandle: THREE.Group;
  mcbLedMat: THREE.MeshStandardMaterial;
  latchPos: { x: number; z: number };
  latchBoxGroup: THREE.Group;
  latchLedMesh: THREE.Mesh;
  latchHandle: THREE.Group;
  latchLedMat: THREE.MeshStandardMaterial;
  electrifiedPuddleZone: AxisBox;
  lobbySparkLight: THREE.PointLight;
  lobbySparkEmitter: ParticleEmitterRef;
  npc4Spawn: { x: number; z: number };
  aftershockTrigger: AxisBox;
  medkitPos: { x: number; z: number };
  medkitGroup: THREE.Group;
  medkitTarget: THREE.Group;
  medkitStations: MedkitStation[];
  damageLayer: BuildingDamageLayer;
  ceilingTiles: CeilingTileItem[];
  variantRubbleGroup: THREE.Group;
  applyTaskLayout: (slots: {
    floor2Extinguisher: { x: number; z: number };
    floor2Latch: { x: number; z: number };
  }) => void;
}

export interface OutdoorAssetSlot {
  group: THREE.Group;
  assetId: string;
  w: number;
  h: number;
  d: number;
  rotY: number;
}

export interface Floor1SceneObjects {
  floor1Group: THREE.Group;
  spawnPos: { x: number; z: number; yaw: number };
  walkableZones: WalkableZone3D[];
  solidObstacles: AxisBox[];
  occluders: THREE.Object3D[];
  doorReleasePos: { x: number; z: number };
  doorReleaseBoxGroup: THREE.Group;
  doorReleaseLedMesh: THREE.Mesh;
  doorReleaseLever: THREE.Group;
  doorReleaseLedMat: THREE.MeshStandardMaterial;
  goBagPos: { x: number; z: number };
  goBagGroup: THREE.Group;
  lobbyGlassZone: AxisBox;
  mainExitPos: { x: number; z: number };
  mainExitLeftPivot: THREE.Group;
  mainExitRightPivot: THREE.Group;
  mainExitDoorLineX: number;
  medkitPos: { x: number; z: number };
  medkitGroup: THREE.Group;
  medkitTarget: THREE.Group;
  medkitStations: MedkitStation[];
  wireBarrierPos: { x: number; z: number };
  wireBarrierGroup: THREE.Group;
  wireBarrierGuideRing: THREE.Mesh;
  treeGroups: OutdoorAssetSlot[];
  shrubGroups: OutdoorAssetSlot[];
  outdoorPropGroups: OutdoorAssetSlot[];
  fallenPoleGroup: THREE.Group;
  receptionDeskGroup: THREE.Group;
  npc5Spawn: { x: number; z: number };
  electricWireZone: AxisBox;
  facadeDangerZone: AxisBox;
  damageLayer: BuildingDamageLayer;
  assemblyZone: { x: number; z: number; radius: number };
  wireSparkLight: THREE.PointLight;
  wireSparkEmitter: ParticleEmitterRef;
  assemblyRingMat: THREE.MeshBasicMaterial;
  ceilingTiles: CeilingTileItem[];
  applyTaskLayout: (slots: {
    floor1DoorRelease: { x: number; z: number };
    floor1GoBag: { x: number; z: number; rotY?: number };
    floor1WireBarrier: { x: number; z: number; rotY?: number };
  }) => void;
  variantRubbleGroup: THREE.Group;
}

/**
 * FLOOR 4 (y = 10.5m): Server & IT Hall + Collapsed Low AC Duct + Breaker + NPC-2
 */
export function buildFloor4Scene(
  rootScene: THREE.Scene,
  mats: OfficeMaterials,
  isSoftwareGl: boolean,
  particleTex?: THREE.Texture,
): Floor4SceneObjects {
  const elev = FLOOR_ELEVATION.floor4;
  const floor4Group = new THREE.Group();
  floor4Group.name = 'floor4Group';
  floor4Group.position.y = elev;
  rootScene.add(floor4Group);
  const g = floor4Group;

  const solidObstacles: AxisBox[] = [];
  const occluders: THREE.Object3D[] = [];
  const addWall = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number) => {
    const m = addBoxMesh(g, w, h, d, mat, x, y, z, false, true);
    occluders.push(m);
    return m;
  };

  // 1. South Corridor (x in [-5.0, 5.2], z in [3.8, 8.2])
  // Connects West Stairwell W54 bottom exit (x = -5.0, z in [6.3, 7.9]) to East Stairwell E43 top door (x = 5.2, z in [4.1, 5.7])
  const corFloor = new THREE.Mesh(ensureUV2(new THREE.PlaneGeometry(10.4, 4.4)), mats.floor);
  corFloor.rotation.x = -Math.PI / 2;
  corFloor.position.set(0.1, 0, 6.0);
  corFloor.receiveShadow = true;
  g.add(corFloor);

  const corCeil = new THREE.Mesh(ensureUV2(new THREE.PlaneGeometry(10.4, 4.4)), mats.ceiling);
  corCeil.rotation.x = Math.PI / 2;
  corCeil.position.set(0.1, H, 6.0);
  g.add(corCeil);
  occluders.push(corCeil);

  // Corridor South Wall & East/West splits for stairs
  addWall(10.4, H, 0.24, mats.wall, 0.1, H / 2, 8.32);
  // West wall x = -5.12: open at z in [6.3, 7.9]
  addWall(0.24, H, 2.5, mats.wall, -5.12, H / 2, 5.05);
  addWall(0.24, H, 0.4, mats.wall, -5.12, H / 2, 8.05);
  addWall(0.24, 0.95, 1.8, mats.wall, -5.12, H - 0.475, 7.1);
  // East wall x = 5.32: open at z in [4.1, 5.7]
  addWall(0.24, H, 0.35, mats.wall, 5.32, H / 2, 3.95);
  addWall(0.24, H, 2.55, mats.wall, 5.32, H / 2, 6.95);
  addWall(0.24, 0.95, 1.8, mats.wall, 5.32, H - 0.475, 4.9);

  // 2. North Server & IT Hall (x in [-4.5, 4.8], z in [-6.4, 3.8] — expanded +3.0m north)
  const hallFloor = new THREE.Mesh(ensureUV2(new THREE.PlaneGeometry(9.6, 10.4)), mats.floor);
  hallFloor.rotation.x = -Math.PI / 2;
  hallFloor.position.set(0.15, 0, -1.3);
  hallFloor.receiveShadow = true;
  g.add(hallFloor);

  const hallCeil = new THREE.Mesh(ensureUV2(new THREE.PlaneGeometry(9.6, 10.4)), mats.ceiling);
  hallCeil.rotation.x = Math.PI / 2;
  hallCeil.position.set(0.15, H, -1.3);
  g.add(hallCeil);
  occluders.push(hallCeil);

  // Server Hall West wall split for Ruang NOC Barat doorway at z in [-0.6, 1.0]
  addWall(0.24, H, 5.9, mats.wall, -4.62, H / 2, -3.55);
  addWall(0.24, H, 2.9, mats.wall, -4.62, H / 2, 2.45);
  addWall(0.24, H - 2.42, 1.6, mats.wall, -4.62, 2.42 + (H - 2.42) / 2, 0.2);
  addWall(0.24, H, 10.4, mats.wall, 4.92, H / 2, -1.3);
  // North wall with glass window overlooking skyline
  addWall(1.4, H, 0.24, mats.wall, -3.9, H / 2, -6.52);
  addWall(1.4, H, 0.24, mats.wall, 4.2, H / 2, -6.52);
  addWall(6.8, 0.45, 0.26, mats.wall, 0.15, 0.225, -6.52);
  addWall(6.8, 0.45, 0.26, mats.wall, 0.15, H - 0.225, -6.52);
  const f4Glass = new THREE.Mesh(
    new THREE.PlaneGeometry(6.8, H - 0.9),
    new THREE.MeshStandardMaterial({ color: 0x9ac6e4, transparent: true, opacity: 0.22, roughness: 0.12, metalness: 0.1 }),
  );
  f4Glass.position.set(0.15, H / 2, -6.5);
  g.add(f4Glass);
  addBoxMesh(g, 6.86, 0.06, 0.34, mats.metal, 0.15, 0.46, -6.48, false, true);
  addBoxMesh(g, 6.86, 0.05, 0.18, mats.metal, 0.15, 2.38, -6.47, false, false);
  for (let m = -2; m <= 2; m++) {
    addBoxMesh(g, 0.065, H - 0.9, 0.12, mats.metal, 0.15 + m * 1.48, H / 2, -6.47, false, false);
  }

  // Partition between Server Hall & South Corridor (z = 3.8) with 2 open doorways:
  // West door x in [-3.4, -1.8], East door x in [2.6, 4.2]
  addWall(1.7, H, 0.24, mats.wall, -4.25, H / 2, 3.8);
  addWall(4.4, H, 0.24, mats.wall, 0.4, H / 2, 3.8);
  addWall(1.1, H, 0.24, mats.wall, 4.75, H / 2, 3.8);
  addWall(1.6, 0.95, 0.24, mats.wall, -2.6, H - 0.475, 3.8);
  addWall(1.6, 0.95, 0.24, mats.wall, 3.4, H - 0.475, 3.8);
  solidObstacles.push(
    { id: 'f4-part-1', minX: -5.2, maxX: -3.4, minZ: 3.62, maxZ: 3.98, minY: elev, maxY: elev + H, floor: 'floor4' },
    { id: 'f4-part-2', minX: -1.8, maxX: 2.6, minZ: 3.62, maxZ: 3.98, minY: elev, maxY: elev + H, floor: 'floor4' },
    { id: 'f4-part-3', minX: 4.2, maxX: 5.4, minZ: 3.62, maxZ: 3.98, minY: elev, maxY: elev + H, floor: 'floor4' },
  );

  // Collapsed Low AC Duct across Corridor (x in [0.4, 1.6], z in [3.8, 8.2], underside 1.12m)
  const ductHazardMat = new THREE.MeshStandardMaterial({
    color: 0xd99b26,
    emissive: 0xb07510,
    emissiveIntensity: 0.18,
    roughness: 0.65,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const ductBodyGroup = new THREE.Group();
  ductBodyGroup.position.set(1.0, 1.2, 6.0);
  ductBodyGroup.rotation.set(0.04, 0.025, -0.09);
  const ductMesh = addBoxMesh(ductBodyGroup, 1.12, 0.5, 4.25, mats.metal, 0, 0.25, 0, false, true);
  g.add(ductBodyGroup);
  occluders.push(ductMesh);
  const ductTrim = addBoxMesh(g, 1.14, 0.055, 4.24, ductHazardMat, 1.0, 1.16, 6.0, false, false);
  ductTrim.rotation.set(0.04, 0.025, -0.09);
  // Duct sheet-metal joint flanges for realistic industrial look
  for (const fz of [4.6, 6.0, 7.4]) {
    const fl = addBoxMesh(g, 1.18, 0.58, 0.055, mats.metal, 1.0, 1.44, fz, false, false);
    fl.rotation.set(0.04, 0.025, -0.09);
  }
  // Bent steel hanger rods anchored from collapsed duct corners to ceiling
  for (const cz of [4.5, 7.5]) {
    for (const [cx, tilt] of [
      [0.52, 0.14],
      [1.48, -0.1],
    ]) {
      const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, H - 1.66, 8), mats.metal);
      strap.position.set(cx, (1.68 + H) * 0.5, cz);
      strap.rotation.z = tilt;
      g.add(strap);
    }
  }

  // Server Racks inside Hall (two neat rows with wide center & side aisles, swapped to Poly Haven worn_metal_rack)
  const rackMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.42, metalness: 0.68 });
  const rackLedMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 1.5 });
  const rackCoords = [
    { id: 'f4-rack-nw', x: -1.1, z: -1.65 },
    { id: 'f4-rack-sw', x: -1.1, z: 1.15 },
    { id: 'f4-rack-ne', x: 1.1, z: -1.65 },
    { id: 'f4-rack-se', x: 1.1, z: 1.15 },
  ];
  const serverRackGroups: THREE.Group[] = [];
  for (const r of rackCoords) {
    const rg = new THREE.Group();
    rg.position.set(r.x, 0, r.z);
    addBoxMesh(rg, 0.85, 2.18, 1.65, rackMat, 0, 1.09, 0, !isSoftwareGl, true);
    g.add(rg);
    serverRackGroups.push(rg);
    // Crisp glowing server activity LED strip preserved beside the swapped rack frame
    addBoxMesh(g, 0.04, 0.05, 1.48, rackLedMat, r.x + (r.x < 0 ? -0.43 : 0.43), 1.85, r.z, false, false);
    addBoxMesh(g, 0.04, 0.05, 1.48, rackLedMat, r.x + (r.x < 0 ? 0.43 : -0.43), 1.45, r.z, false, false);
    solidObstacles.push({
      id: r.id,
      minX: r.x - 0.46,
      maxX: r.x + 0.46,
      minZ: r.z - 0.86,
      maxZ: r.z + 0.86,
      minY: elev,
      maxY: elev + 2.3,
      floor: 'floor4',
    });
  }

  // PUZZLE (Floor 4): Server Rack Main Breaker grounded on heavy steel plinth east of f4-rack-ne
  const breakerPos = { x: 2.45, z: -0.95 };
  const breakerStandGroup = new THREE.Group();
  breakerStandGroup.position.set(2.45, 0, -1.65);
  addBoxMesh(breakerStandGroup, 0.72, 0.72, 0.34, mats.metal, 0, 0.36, 0, false, true);
  addBoxMesh(breakerStandGroup, 0.08, H, 0.08, mats.metal, -0.21, H / 2, -0.07, false, true);
  addBoxMesh(breakerStandGroup, 0.08, H, 0.08, mats.metal, 0.21, H / 2, -0.07, false, true);
  addBoxMesh(breakerStandGroup, 0.96, 0.1, 0.12, mats.metal, 0, 2.08, -0.05, false, true);
  const bSignTex = createSignTexture('#003A70', '#F5A623', 'SAKELAR SERVER', 'MATIKAN ARUS RACK');
  addBoxMesh(
    breakerStandGroup,
    0.9,
    0.28,
    0.04,
    new THREE.MeshStandardMaterial({ map: bSignTex, emissive: 0x004c92, emissiveMap: bSignTex, emissiveIntensity: 0.75 }),
    0,
    2.08,
    0.01,
    false,
    false,
  );
  // Subtle scorch mark under sparking breaker plinth
  breakerStandGroup.add(buildFloorDecal('scorch', 0, 0.4, 0.72));
  g.add(breakerStandGroup);

  const breakerBoxGroup = new THREE.Group();
  breakerBoxGroup.position.set(2.45, 0.72, -1.65);
  addBoxMesh(breakerBoxGroup, 0.68, 0.92, 0.24, mats.metal, 0, 0.46, 0, false, true);
  g.add(breakerBoxGroup);
  solidObstacles.push({
    id: 'f4-breaker-box',
    minX: 2.06,
    maxX: 2.84,
    minZ: -1.86,
    maxZ: -1.44,
    minY: elev,
    maxY: elev + 1.9,
    floor: 'floor4',
  });

  const breakerLedMat = new THREE.MeshStandardMaterial({
    color: 0xd92d20,
    emissive: 0xd92d20,
    emissiveIntensity: 1.8,
    roughness: 0.25,
  });
  const breakerLedMesh = addBoxMesh(g, 0.12, 0.06, 0.035, breakerLedMat, 2.45, 1.44, -1.49, false, false);
  const breakerHandle = new THREE.Group();
  breakerHandle.position.set(2.45, 1.12, -1.49);
  addBoxMesh(
    breakerHandle,
    0.08,
    0.22,
    0.07,
    new THREE.MeshStandardMaterial({ color: 0xf5a623, roughness: 0.4, metalness: 0.25 }),
    0,
    0.07,
    0.04,
    false,
    false,
  );
  g.add(breakerHandle);
  // Injury stain near NPC-2
  g.add(buildFloorDecal('injury', -2.8, -1.8, 0.56));

  // Breaker spark particles
  const BS_COUNT = 20;
  const bsPos = new Float32Array(BS_COUNT * 3);
  const bsVel = new Float32Array(BS_COUNT * 3);
  for (let i = 0; i < BS_COUNT; i++) {
    bsPos[i * 3] = 2.45;
    bsPos[i * 3 + 1] = 1.18;
    bsPos[i * 3 + 2] = -1.42;
    bsVel[i * 3] = (Math.random() - 0.5) * 1.6;
    bsVel[i * 3 + 1] = 0.6 + Math.random() * 1.6;
    bsVel[i * 3 + 2] = 0.4 + Math.random() * 1.2;
  }
  const bsGeo = new THREE.BufferGeometry();
  bsGeo.setAttribute('position', new THREE.BufferAttribute(bsPos, 3));
  const bsPoints = new THREE.Points(
    bsGeo,
    new THREE.PointsMaterial({
      color: 0xffe484,
      size: 0.16,
      map: particleTex ?? null,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  g.add(bsPoints);
  const breakerSparkEmitter: ParticleEmitterRef = {
    points: bsPoints,
    positions: bsPos,
    velocities: bsVel,
    origin: new THREE.Vector3(2.45, 1.18, -1.42),
  };

  // Floor 4 NEW Task: UPS Battery Cutoff Switch mounted flush on West face of UPS Rack (4.02, 0.90, -3.2)
  const upsPos = { x: 3.45, z: -3.2 };
  const upsConduit = addBoxMesh(g, 0.06, H - 1.35, 0.06, mats.metal, 4.06, 2.02, -3.2, false, true);
  const upsBoxGroup = new THREE.Group();
  upsBoxGroup.position.set(4.02, 0.9, -3.2);
  addBoxMesh(upsBoxGroup, 0.18, 0.44, 0.28, mats.metal, 0, 0.22, 0, false, true);
  g.add(upsBoxGroup);
  const upsLedMat = new THREE.MeshStandardMaterial({
    color: 0xd92d20,
    emissive: 0xd92d20,
    emissiveIntensity: 1.6,
    roughness: 0.25,
  });
  const upsLedMesh = addBoxMesh(g, 0.035, 0.06, 0.08, upsLedMat, 3.92, 1.28, -3.2, false, false);
  const upsHandle = new THREE.Group();
  upsHandle.position.set(3.92, 1.1, -3.2);
  addBoxMesh(
    upsHandle,
    0.07,
    0.16,
    0.06,
    new THREE.MeshStandardMaterial({ color: 0xf5a623, roughness: 0.4 }),
    -0.025,
    0.02,
    0,
    false,
    false,
  );
  g.add(upsHandle);
  const upsSignTex = createSignTexture('#003A70', '#F5A623', 'CUTOFF UPS', 'MATIKAN BATERAI');
  const upsSignMesh = addBoxMesh(
    g,
    0.04,
    0.26,
    0.72,
    new THREE.MeshStandardMaterial({ map: upsSignTex, emissive: 0x004c92, emissiveMap: upsSignTex, emissiveIntensity: 0.72 }),
    4.06,
    1.86,
    -3.2,
    false,
    false,
  );

  // Medkit Stations on Floor 4 (2 evenly spread open-aisle points)
  const medkitPos = { x: -3.8, z: 1.8 };
  const { group: medkitGroup, boxTarget: medkitTarget } = buildMedkitGroup(medkitPos.x, 0, medkitPos.z);
  g.add(medkitGroup);
  const medkitPosB = { x: 3.65, z: -4.6 };
  const { group: medkitGroupB, boxTarget: medkitTargetB } = buildMedkitGroup(medkitPosB.x, 0, medkitPosB.z);
  g.add(medkitGroupB);
  const medkitStations: MedkitStation[] = [
    { id: 'medkit-f4', label: 'Ambil Kotak P3K Ruang Server', x: medkitPos.x, z: medkitPos.z, group: medkitGroup, target: medkitTarget, minMedkitCount: 5 },
    { id: 'medkit-f4-ne', label: 'Ambil Kotak P3K Sudut IT', x: medkitPosB.x, z: medkitPosB.z, group: medkitGroupB, target: medkitTargetB, minMedkitCount: 12 },
  ];

  // Emissive Ceiling Light Strips with slim dark housing frames
  const stripMat = createEmissiveStripMat(0xdcebf7, 0x7ab3df, 0.78);
  addBoxMesh(g, 3.68, 0.035, 0.28, mats.metal, -0.5, H - 0.015, 6.0, false, false);
  addBoxMesh(g, 3.6, 0.03, 0.18, stripMat, -0.5, H - 0.038, 6.0, false, false);
  addBoxMesh(g, 0.3, 0.035, 4.28, mats.metal, -2.8, H - 0.015, 0.2, false, false);
  addBoxMesh(g, 0.2, 0.03, 4.2, stripMat, -2.8, H - 0.038, 0.2, false, false);
  addBoxMesh(g, 0.3, 0.035, 4.28, mats.metal, 2.8, H - 0.015, 0.2, false, false);
  addBoxMesh(g, 0.2, 0.03, 4.2, stripMat, 2.8, H - 0.038, 0.2, false, false);

  // Architectural wall baseboards along Floor 4 Server Hall & Corridor
  addBoxMesh(g, 9.5, 0.12, 0.04, mats.metal, 0.15, 0.06, 8.18, false, false);
  addBoxMesh(g, 0.04, 0.12, 10.2, mats.metal, -4.49, 0.06, -1.3, false, false);
  addBoxMesh(g, 0.04, 0.12, 10.2, mats.metal, 4.79, 0.06, -1.3, false, false);

  // Directional Signs with backing trim frame
  const f4SignTex = createSignTexture('#003A70', '#009B4D', 'LANTAI 4 · SERVER IT', '← MENUJU TANGGA TIMUR');
  addBoxMesh(g, 1.44, 0.44, 0.03, mats.metal, 0.0, 2.64, 8.18, false, false);
  addBoxMesh(
    g,
    1.38,
    0.38,
    0.05,
    new THREE.MeshStandardMaterial({ map: f4SignTex, emissive: 0x004c92, emissiveMap: f4SignTex, emissiveIntensity: 0.72 }),
    0.0,
    2.64,
    8.14,
    false,
    false,
  );
  const f4ExitTex = createSignTexture('#009B4D', '#FFFFFF', 'TANGGA DARURAT', 'TURUN KE LT. 3');
  addBoxMesh(
    g,
    0.08,
    0.42,
    1.28,
    new THREE.MeshStandardMaterial({ map: f4ExitTex, emissive: 0x009b4d, emissiveMap: f4ExitTex, emissiveIntensity: 1.05 }),
    5.16,
    2.64,
    4.9,
    false,
    false,
  );

  // East Switchback Stairwell (floor4 y=10.5 -> floor3 y=7.0)
  const stairE43 = buildSwitchbackStairwell(
    'stair-e-4-3',
    mats,
    'east',
    FLOOR_ELEVATION.floor4,
    FLOOR_ELEVATION.floor3,
    'Lt. 4',
    'Lt. 3',
    true,
  );
  rootScene.add(stairE43.group);
  solidObstacles.push(
    { id: 'f4-cor-s', minX: -5.2, maxX: 5.4, minZ: 8.18, maxZ: 8.46, minY: elev, maxY: elev + H, floor: 'floor4' },
    { id: 'f4-cor-w-n', minX: -5.26, maxX: -4.98, minZ: 3.75, maxZ: 6.28, minY: elev, maxY: elev + H, floor: 'floor4' },
    { id: 'f4-cor-e-s', minX: 5.18, maxX: 5.46, minZ: 5.72, maxZ: 8.35, minY: elev, maxY: elev + H, floor: 'floor4' },
    { id: 'f4-hall-w-n', minX: -4.78, maxX: -4.48, minZ: -6.6, maxZ: -0.6, minY: elev, maxY: elev + H, floor: 'floor4' },
    { id: 'f4-hall-w-s', minX: -4.78, maxX: -4.48, minZ: 1.0, maxZ: 3.8, minY: elev, maxY: elev + H, floor: 'floor4' },
    { id: 'f4-hall-e', minX: 4.78, maxX: 5.08, minZ: -6.6, maxZ: 3.8, minY: elev, maxY: elev + H, floor: 'floor4' },
    { id: 'f4-hall-n', minX: -4.78, maxX: 5.08, minZ: -6.68, maxZ: -6.38, minY: elev, maxY: elev + H, floor: 'floor4' },
  );
  solidObstacles.push(...stairE43.solidObstacles);

  const walkableZones: WalkableZone3D[] = [
    { id: 'f4-corridor', minX: -5.08, maxX: 5.28, minZ: 3.8, maxZ: 8.18, y: elev },
    { id: 'f4-door-w', minX: -3.6, maxX: -1.6, minZ: 3.1, maxZ: 4.4, y: elev },
    { id: 'f4-door-e', minX: 2.4, maxX: 4.4, minZ: 3.1, maxZ: 4.4, y: elev },
    { id: 'f4-server-hall', minX: -4.5, maxX: 4.8, minZ: -6.38, maxZ: 3.82, y: elev },
    ...stairE43.walkableZones,
  ];

  // Floor 4 Manual Call Point / Emergency Alarm anchored flush to West Server Wall (x = -4.48) with vertical conduit
  const alarmPos = { x: -3.85, z: -1.5 };
  const alarmConduit = addBoxMesh(g, 0.05, H, 0.06, mats.metal, -4.49, H / 2, -1.5, false, true);
  const alarmBoxGroup = new THREE.Group();
  alarmBoxGroup.position.set(-4.48, 1.24, -1.5);
  addBoxMesh(alarmBoxGroup, 0.14, 0.34, 0.26, new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.42 }), 0, 0.17, 0, false, true);
  g.add(alarmBoxGroup);
  const alarmLedMat = new THREE.MeshStandardMaterial({
    color: 0xf5a623,
    emissive: 0xf5a623,
    emissiveIntensity: 1.4,
    roughness: 0.25,
  });
  const alarmLedMesh = addBoxMesh(g, 0.035, 0.055, 0.08, alarmLedMat, -4.39, 1.5, -1.5, false, false);
  const alarmHandle = new THREE.Group();
  alarmHandle.position.set(-4.39, 1.34, -1.5);
  addBoxMesh(alarmHandle, 0.06, 0.13, 0.08, new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35 }), 0.025, -0.02, 0, false, false);
  g.add(alarmHandle);

  const damageLayer = attachFloorDamageLayer(g, mats.rubble, [
    { minTier: 1, x: -2.0, y: 1.6, z: 8.17, w: 2.0, h: 2.1, rotY: Math.PI },
    { minTier: 2, x: 4.77, y: 1.6, z: 0.4, w: 2.2, h: 2.2, rotY: -Math.PI / 2 },
    { minTier: 3, x: 4.77, y: 1.55, z: -3.4, w: 2.5, h: 2.4, rotY: -Math.PI / 2 },
    { minTier: 4, x: -4.47, y: 1.48, z: -2.8, w: 2.35, h: 2.15, rotY: Math.PI / 2, rubbleAt: { rx: -4.02, rz: -2.8, seed: 1401 } },
  ]);

  const ceilingTiles = buildCeilingTileSet(
    g,
    [
      [-3.1, 6.2], [-1.0, 5.4], [2.6, 5.9],
      [-2.2, 1.4], [0.8, 0.9], [3.1, 1.2],
      [-1.5, -1.6], [2.2, -1.8],
    ],
    H,
    mats.ceiling,
    4,
  );
  const variantRubbleGroup = buildRealisticLowRubbleMound(0.95, 0.8, mats.rubble, 4109);
  variantRubbleGroup.position.set(2.8, 0, 6.6);
  g.add(variantRubbleGroup);

  return {
    floor4Group,
    stairE43,
    spawnPos: { x: -4.2, z: 7.1, yaw: -Math.PI / 2 },
    walkableZones,
    solidObstacles,
    occluders,
    lowDuctZone: { id: 'f4-low-duct', minX: 0.35, maxX: 1.65, minZ: 3.8, maxZ: 8.2 },
    breakerPos,
    breakerBoxGroup,
    breakerLedMesh,
    breakerHandle,
    breakerLedMat,
    breakerSparkEmitter,
    upsPos,
    upsBoxGroup,
    upsLedMesh,
    upsHandle,
    upsLedMat,
    medkitPos,
    medkitGroup,
    medkitTarget,
    medkitStations,
    alarmPos,
    alarmBoxGroup,
    alarmLedMesh,
    alarmHandle,
    alarmLedMat,
    ductBodyGroup,
    serverRackGroups,
    npc2Spawn: { x: -2.8, z: -1.8 },
    aftershockTrigger: { id: 'f4-aftershock', minX: -1.2, maxX: 3.8, minZ: -3.0, maxZ: 2.5 },
    damageLayer,
    ceilingTiles,
    variantRubbleGroup,
    applyTaskLayout: (slots: {
      floor4Breaker?: { x: number; z: number; anchorX?: number; anchorZ?: number };
      floor4Ups: { x: number; z: number };
      floor4Alarm: { x: number; z: number };
    }) => {
      if (slots.floor4Breaker) {
        const bx = slots.floor4Breaker.anchorX ?? slots.floor4Breaker.x;
        const bz = slots.floor4Breaker.anchorZ ?? slots.floor4Breaker.z - 0.7;
        breakerPos.x = slots.floor4Breaker.x;
        breakerPos.z = slots.floor4Breaker.z;
        breakerStandGroup.position.set(bx, 0, bz);
        breakerStandGroup.updateMatrix();
        breakerStandGroup.updateMatrixWorld(true);
        breakerBoxGroup.position.set(bx, 0.72, bz);
        breakerBoxGroup.updateMatrix();
        breakerBoxGroup.updateMatrixWorld(true);
        breakerLedMesh.position.set(bx, 1.44, bz + 0.16);
        breakerLedMesh.updateMatrix();
        breakerLedMesh.updateMatrixWorld(true);
        breakerHandle.position.set(bx, 1.12, bz + 0.16);
        breakerHandle.updateMatrix();
        breakerHandle.updateMatrixWorld(true);
        breakerSparkEmitter.origin.set(bx, 1.18, bz + 0.23);
        const bObs = solidObstacles.find((o) => o.id === 'f4-breaker-box');
        if (bObs) {
          bObs.minX = bx - 0.39;
          bObs.maxX = bx + 0.39;
          bObs.minZ = bz - 0.21;
          bObs.maxZ = bz + 0.21;
        }
      }

      const uz = slots.floor4Ups.z;
      upsPos.z = uz;
      for (const obj of [upsConduit, upsBoxGroup, upsLedMesh, upsHandle, upsSignMesh]) {
        obj.position.z = uz;
        obj.updateMatrix();
        obj.updateMatrixWorld(true);
      }

      const az = slots.floor4Alarm.z;
      alarmPos.z = az;
      for (const obj of [alarmConduit, alarmBoxGroup, alarmLedMesh, alarmHandle]) {
        obj.position.z = az;
        obj.updateMatrix();
        obj.updateMatrixWorld(true);
      }
    },
  };
}

/**
 * FLOOR 3 (y = 7.0m): Cafeteria & Emergency Clinic + Overturned Table Crawl + Steam Valve + NPC-3
 */
export function buildFloor3Scene(
  rootScene: THREE.Scene,
  mats: OfficeMaterials,
  isSoftwareGl: boolean,
  particleTex?: THREE.Texture,
): Floor3SceneObjects {
  const elev = FLOOR_ELEVATION.floor3;
  const floor3Group = new THREE.Group();
  floor3Group.name = 'floor3Group';
  floor3Group.position.y = elev;
  rootScene.add(floor3Group);
  const g = floor3Group;

  const solidObstacles: AxisBox[] = [];
  const occluders: THREE.Object3D[] = [];
  const addWall = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number) => {
    const m = addBoxMesh(g, w, h, d, mat, x, y, z, false, true);
    occluders.push(m);
    return m;
  };

  // 1. South Corridor (x in [-5.0, 5.2], z in [3.8, 8.2])
  // Connects East Stairwell E43 bottom exit (x = 5.2, z in [6.3, 7.9]) to West Stairwell W32 top door (x = -5.0, z in [4.1, 5.7])
  const corFloor = new THREE.Mesh(ensureUV2(new THREE.PlaneGeometry(10.4, 4.4)), mats.floor);
  corFloor.rotation.x = -Math.PI / 2;
  corFloor.position.set(0.1, 0, 6.0);
  corFloor.receiveShadow = true;
  g.add(corFloor);

  const corCeil = new THREE.Mesh(ensureUV2(new THREE.PlaneGeometry(10.4, 4.4)), mats.ceiling);
  corCeil.rotation.x = Math.PI / 2;
  corCeil.position.set(0.1, H, 6.0);
  g.add(corCeil);
  occluders.push(corCeil);

  addWall(10.4, H, 0.24, mats.wall, 0.1, H / 2, 8.32);
  // East wall x = 5.32: open at z in [6.3, 7.9]
  addWall(0.24, H, 2.5, mats.wall, 5.32, H / 2, 5.05);
  addWall(0.24, H, 0.4, mats.wall, 5.32, H / 2, 8.05);
  addWall(0.24, 0.95, 1.8, mats.wall, 5.32, H - 0.475, 7.1);
  // West wall x = -5.12: open at z in [4.1, 5.7]
  addWall(0.24, H, 0.35, mats.wall, -5.12, H / 2, 3.95);
  addWall(0.24, H, 2.55, mats.wall, -5.12, H / 2, 6.95);
  addWall(0.24, 0.95, 1.8, mats.wall, -5.12, H - 0.475, 4.9);

  // 2. North Cafeteria & Clinic Hall (x in [-4.5, 4.8], z in [-6.4, 3.8] — expanded +3.0m north)
  const hallFloor = new THREE.Mesh(ensureUV2(new THREE.PlaneGeometry(9.6, 10.4)), mats.floor);
  hallFloor.rotation.x = -Math.PI / 2;
  hallFloor.position.set(0.15, 0, -1.3);
  hallFloor.receiveShadow = true;
  g.add(hallFloor);

  const hallCeil = new THREE.Mesh(ensureUV2(new THREE.PlaneGeometry(9.6, 10.4)), mats.ceiling);
  hallCeil.rotation.x = Math.PI / 2;
  hallCeil.position.set(0.15, H, -1.3);
  g.add(hallCeil);
  occluders.push(hallCeil);

  addWall(0.24, H, 10.4, mats.wall, -4.62, H / 2, -1.3);
  // East wall split for Ruang Rawat Klinik Timur doorway at z in [-3.2, -1.4]
  addWall(0.24, H, 3.3, mats.wall, 4.92, H / 2, -4.85);
  addWall(0.24, H, 5.3, mats.wall, 4.92, H / 2, 1.25);
  addWall(0.24, H - 2.42, 1.8, mats.wall, 4.92, 2.42 + (H - 2.42) / 2, -2.3);
  addWall(1.4, H, 0.24, mats.wall, -3.9, H / 2, -6.52);
  addWall(1.4, H, 0.24, mats.wall, 4.2, H / 2, -6.52);
  addWall(6.8, 0.45, 0.26, mats.wall, 0.15, 0.225, -6.52);
  addWall(6.8, 0.45, 0.26, mats.wall, 0.15, H - 0.225, -6.52);
  const f3Glass = new THREE.Mesh(
    new THREE.PlaneGeometry(6.8, H - 0.9),
    new THREE.MeshStandardMaterial({ color: 0x9ac6e4, transparent: true, opacity: 0.22, roughness: 0.12, metalness: 0.1 }),
  );
  f3Glass.position.set(0.15, H / 2, -6.5);
  g.add(f3Glass);
  addBoxMesh(g, 6.86, 0.06, 0.34, mats.metal, 0.15, 0.46, -6.48, false, true);
  addBoxMesh(g, 6.86, 0.05, 0.18, mats.metal, 0.15, 2.38, -6.47, false, false);
  for (let m = -2; m <= 2; m++) {
    addBoxMesh(g, 0.065, H - 0.9, 0.12, mats.metal, 0.15 + m * 1.48, H / 2, -6.47, false, false);
  }

  // Corridor Partition (z = 3.8) with 2 open doorways: West [x -3.2..-1.6], East [x 2.4..4.0]
  addWall(1.9, H, 0.24, mats.wall, -4.15, H / 2, 3.8);
  addWall(4.0, H, 0.24, mats.wall, 0.4, H / 2, 3.8);
  addWall(1.3, H, 0.24, mats.wall, 4.65, H / 2, 3.8);
  addWall(1.6, 0.95, 0.24, mats.wall, -2.4, H - 0.475, 3.8);
  addWall(1.6, 0.95, 0.24, mats.wall, 3.2, H - 0.475, 3.8);
  solidObstacles.push(
    { id: 'f3-part-1', minX: -5.2, maxX: -3.2, minZ: 3.62, maxZ: 3.98, minY: elev, maxY: elev + H, floor: 'floor3' },
    { id: 'f3-part-2', minX: -1.6, maxX: 2.4, minZ: 3.62, maxZ: 3.98, minY: elev, maxY: elev + H, floor: 'floor3' },
    { id: 'f3-part-3', minX: 4.0, maxX: 5.4, minZ: 3.62, maxZ: 3.98, minY: elev, maxY: elev + H, floor: 'floor3' },
  );

  // Overturned Cafeteria Crawl Table / Fallen Ceiling Slab Obstacle across corridor (x in [-1.5, -0.3], z in [3.8, 8.2], underside ~1.10m)
  const f3CrawlSlab = addBoxMesh(g, 1.08, 0.3, 4.2, mats.wood, -0.9, 1.38, 6.0, !isSoftwareGl, true);
  f3CrawlSlab.rotation.set(-0.045, 0.03, 0.08);
  occluders.push(f3CrawlSlab);
  // Diagonal collapsed plaster plank resting on the crawl canopy
  const f3BrokenPlank = addBoxMesh(g, 0.82, 0.14, 1.9, mats.rubble, -0.82, 1.54, 5.2, false, false);
  f3BrokenPlank.rotation.set(0.11, -0.18, -0.14);
  // Steel table edge rails & underside warning trim
  const f3Rail = addBoxMesh(g, 1.12, 0.06, 4.26, mats.metal, -0.9, 1.2, 6.0, false, false);
  f3Rail.rotation.set(-0.045, 0.03, 0.08);
  const f3Trim = addBoxMesh(
    g,
    1.1,
    0.045,
    4.22,
    new THREE.MeshStandardMaterial({
      color: 0xd99b26,
      emissive: 0xb07510,
      emissiveIntensity: 0.16,
      roughness: 0.65,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
    -0.9,
    1.13,
    6.0,
    false,
    false,
  );
  f3Trim.rotation.set(-0.045, 0.03, 0.08);
  for (const rz of [4.3, 7.7]) {
    addBoxMesh(g, 0.12, 1.12, 0.12, mats.metal, -0.9, 0.56, rz, false, true);
    solidObstacles.push({
      id: `f3-table-post-${rz}`,
      minX: -1.0,
      maxX: -0.8,
      minZ: rz - 0.1,
      maxZ: rz + 0.1,
      minY: elev,
      maxY: elev + 1.2,
      floor: 'floor3',
    });
  }

  // Clinic Bed wrapped in Group for Poly Haven GothicBed_01 swap (no overlapping counter at stove (-0.5, -1.65)!)
  const clinicBedGroup = new THREE.Group();
  clinicBedGroup.position.set(2.0, 0, -1.8);
  const clinicMat = new THREE.MeshStandardMaterial({ color: 0xdbeafe, roughness: 0.7 });
  addBoxMesh(clinicBedGroup, 0.92, 0.56, 1.9, clinicMat, 0, 0.28, 0, false, true);
  g.add(clinicBedGroup);
  solidObstacles.push({ id: 'f3-clinic-bed', minX: 1.48, maxX: 2.52, minZ: -2.8, maxZ: -0.8, minY: elev, maxY: elev + 1.0, floor: 'floor3' });

  // PUZZLE (Floor 3): Kitchen Steam Pipe & Valve anchored flush on West Hall wall (x = -4.44, z = -2.65)
  const valvePos = { x: -3.75, z: -2.65 };
  const pipeMat = new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.35, metalness: 0.85 });
  const steamPipeGroup = new THREE.Group();
  steamPipeGroup.position.set(-4.44, 0, -2.65);
  addBoxMesh(steamPipeGroup, 0.16, H, 0.16, pipeMat, 0, H / 2, 0, false, true);
  g.add(steamPipeGroup);
  const steamFlangeBot = addBoxMesh(g, 0.24, 0.12, 0.28, mats.metal, -4.44, 0.06, -2.65, false, true);
  const steamFlangeTop = addBoxMesh(g, 0.24, 0.12, 0.28, mats.metal, -4.44, H - 0.06, -2.65, false, true);
  solidObstacles.push({ id: 'f3-steam-pipe', minX: -4.6, maxX: -4.24, minZ: -2.84, maxZ: -2.46, minY: elev, maxY: elev + 3.0, floor: 'floor3' });
  const valveWheel = buildValveWheel(0.155);
  valveWheel.rotation.y = -Math.PI / 2;
  valveWheel.position.set(-4.26, 1.25, -2.65);
  g.add(valveWheel);

  const STEAM_COUNT = 54;
  const spArr = new Float32Array(STEAM_COUNT * 3);
  const svArr = new Float32Array(STEAM_COUNT * 3);
  for (let i = 0; i < STEAM_COUNT; i++) {
    spArr[i * 3] = -4.25 + Math.random() * 1.65;
    spArr[i * 3 + 1] = 0.85 + Math.random() * 1.05;
    spArr[i * 3 + 2] = -2.65 + (Math.random() - 0.5) * 0.45;
    svArr[i * 3] = 1.2 + Math.random() * 1.1;
    svArr[i * 3 + 1] = 0.15 + Math.random() * 0.45;
    svArr[i * 3 + 2] = (Math.random() - 0.5) * 0.45;
  }
  const spGeo = new THREE.BufferGeometry();
  spGeo.setAttribute('position', new THREE.BufferAttribute(spArr, 3));
  const spPoints = new THREE.Points(
    spGeo,
    new THREE.PointsMaterial({
      color: 0xdcebf5,
      size: 0.13,
      map: particleTex ?? null,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    }),
  );
  g.add(spPoints);
  const steamEmitter: ParticleEmitterRef = {
    points: spPoints,
    positions: spArr,
    velocities: svArr,
    origin: new THREE.Vector3(-4.25, 1.25, -2.65),
  };

  // Wall-mounted Fire Alarm for Poly Haven GLTF swap
  const fireAlarmGroup = new THREE.Group();
  fireAlarmGroup.position.set(3.6, 1.38, 3.94);
  addBoxMesh(fireAlarmGroup, 0.16, 0.22, 0.08, new THREE.MeshStandardMaterial({ color: 0xd92d20 }), 0, 0.11, 0, false, true);
  g.add(fireAlarmGroup);

  // Medkit Stations on Floor 3 (3 evenly spread open-aisle points)
  const medkitPos = { x: 3.6, z: -2.4 };
  const { group: medkitGroup, boxTarget: medkitTarget } = buildMedkitGroup(medkitPos.x, 0, medkitPos.z);
  g.add(medkitGroup);
  const medkitPosB = { x: -3.35, z: -4.85 };
  const { group: medkitGroupB, boxTarget: medkitTargetB } = buildMedkitGroup(medkitPosB.x, 0, medkitPosB.z);
  g.add(medkitGroupB);
  const medkitPosC = { x: 2.8, z: 6.75 };
  const { group: medkitGroupC, boxTarget: medkitTargetC } = buildMedkitGroup(medkitPosC.x, 0, medkitPosC.z);
  g.add(medkitGroupC);
  const medkitStations: MedkitStation[] = [
    { id: 'medkit-f3', label: 'Ambil Kotak P3K Klinik', x: medkitPos.x, z: medkitPos.z, group: medkitGroup, target: medkitTarget, minMedkitCount: 3 },
    { id: 'medkit-f3-kit', label: 'Ambil Kotak P3K Dapur', x: medkitPosB.x, z: medkitPosB.z, group: medkitGroupB, target: medkitTargetB, minMedkitCount: 8 },
    { id: 'medkit-f3-cor', label: 'Ambil Kotak P3K Koridor Lt. 3', x: medkitPosC.x, z: medkitPosC.z, group: medkitGroupC, target: medkitTargetC, minMedkitCount: 12 },
  ];

  const stripMat = createEmissiveStripMat(0xfff4e0, 0xffd7a8, 1.35);
  addBoxMesh(g, 3.6, 0.04, 0.2, stripMat, 0.4, H - 0.03, 6.0, false, false);
  addBoxMesh(g, 0.22, 0.04, 4.2, stripMat, -2.6, H - 0.03, 0.2, false, false);
  addBoxMesh(g, 0.22, 0.04, 4.2, stripMat, 2.8, H - 0.03, 0.2, false, false);

  const f3SignTex = createSignTexture('#003A70', '#009B4D', 'LANTAI 3 · KLINIK', 'MENUJU TANGGA BARAT →');
  addBoxMesh(
    g,
    1.55,
    0.42,
    0.05,
    new THREE.MeshStandardMaterial({ map: f3SignTex, emissive: 0x004c92, emissiveMap: f3SignTex, emissiveIntensity: 0.85 }),
    0.1,
    2.62,
    8.16,
    false,
    false,
  );
  const f3ExitTex = createSignTexture('#009B4D', '#FFFFFF', 'TANGGA DARURAT', 'TURUN KE LT. 2');
  addBoxMesh(
    g,
    0.08,
    0.42,
    1.28,
    new THREE.MeshStandardMaterial({ map: f3ExitTex, emissive: 0x009b4d, emissiveMap: f3ExitTex, emissiveIntensity: 1.05 }),
    -4.96,
    2.64,
    4.9,
    false,
    false,
  );

  // West Switchback Stairwell (floor3 y=7.0 -> floor2 y=3.5)
  const stairW32 = buildSwitchbackStairwell(
    'stair-w-3-2',
    mats,
    'west',
    FLOOR_ELEVATION.floor3,
    FLOOR_ELEVATION.floor2,
    'Lt. 3',
    'Lt. 2',
    false,
  );
  rootScene.add(stairW32.group);
  solidObstacles.push(
    { id: 'f3-cor-s', minX: -5.2, maxX: 5.4, minZ: 8.18, maxZ: 8.46, minY: elev, maxY: elev + H, floor: 'floor3' },
    { id: 'f3-cor-e-n', minX: 5.18, maxX: 5.46, minZ: 3.75, maxZ: 6.28, minY: elev, maxY: elev + H, floor: 'floor3' },
    { id: 'f3-cor-w-s', minX: -5.26, maxX: -4.98, minZ: 5.72, maxZ: 8.35, minY: elev, maxY: elev + H, floor: 'floor3' },
    { id: 'f3-hall-w', minX: -4.78, maxX: -4.48, minZ: -6.6, maxZ: 3.8, minY: elev, maxY: elev + H, floor: 'floor3' },
    { id: 'f3-hall-e-n', minX: 4.78, maxX: 5.08, minZ: -6.6, maxZ: -3.2, minY: elev, maxY: elev + H, floor: 'floor3' },
    { id: 'f3-hall-e-s', minX: 4.78, maxX: 5.08, minZ: -1.4, maxZ: 3.8, minY: elev, maxY: elev + H, floor: 'floor3' },
    { id: 'f3-hall-n', minX: -4.78, maxX: 5.08, minZ: -6.68, maxZ: -6.38, minY: elev, maxY: elev + H, floor: 'floor3' },
  );
  solidObstacles.push(...stairW32.solidObstacles);

  const walkableZones: WalkableZone3D[] = [
    { id: 'f3-corridor', minX: -5.08, maxX: 5.28, minZ: 3.8, maxZ: 8.18, y: elev },
    { id: 'f3-door-w', minX: -3.4, maxX: -1.4, minZ: 3.1, maxZ: 4.4, y: elev },
    { id: 'f3-door-e', minX: 2.2, maxX: 4.2, minZ: 3.1, maxZ: 4.4, y: elev },
    { id: 'f3-hall', minX: -4.5, maxX: 4.8, minZ: -6.38, maxZ: 3.82, y: elev },
    ...stairW32.walkableZones,
  ];

  // Floor 3 Kitchen Electric/Gas Stove (-0.5, 0, -1.65) with visible roaring flame cones & fire PointLight
  const stovePos = { x: -0.5, z: -0.82 };
  const stoveGroup = new THREE.Group();
  stoveGroup.position.set(-0.5, 0, -1.65);
  addBoxMesh(stoveGroup, 0.78, 0.9, 0.6, mats.metal, 0, 0.45, 0, false, true);
  g.add(stoveGroup);
  solidObstacles.push({ id: 'f3-stove-body', minX: -0.92, maxX: -0.08, minZ: -1.98, maxZ: -1.32, minY: elev, maxY: elev + 1.1, floor: 'floor3' });
  const stoveLedMat = new THREE.MeshStandardMaterial({
    color: 0xd92d20,
    emissive: 0xd92d20,
    emissiveIntensity: 1.5,
    roughness: 0.25,
  });
  const stoveLedMesh = addBoxMesh(g, 0.12, 0.04, 0.035, stoveLedMat, -0.5, 0.86, -1.33, false, false);
  const stoveFlameGroup = new THREE.Group();
  const burnerFlameMat = new THREE.MeshBasicMaterial({
    color: 0xff7b29,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const blueCoreMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  for (const bx of [-0.68, -0.32]) {
    const burnerHolder = new THREE.Group();
    burnerHolder.position.set(bx, 0.92, -1.65);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.022, 6, 14), burnerFlameMat);
    ring.rotation.x = Math.PI / 2;
    burnerHolder.add(ring);
    const blueCone = new THREE.Mesh(new THREE.ConeGeometry(0.072, 0.11, 10), blueCoreMat);
    blueCone.position.y = 0.055;
    burnerHolder.add(blueCone);
    const outerCone = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.2, 10), burnerFlameMat);
    outerCone.position.y = 0.1;
    burnerHolder.add(outerCone);
    stoveFlameGroup.add(burnerHolder);
  }
  g.add(stoveFlameGroup);

  const stoveFireLight = new THREE.PointLight(0xff7b29, 2.8, 5.5, 1.7);
  stoveFireLight.position.set(-0.5, 1.35, -1.65);
  g.add(stoveFireLight);

  const slipZone: AxisBox = { id: 'f3-slip-spill', minX: -1.65, maxX: 0.75, minZ: -0.5, maxZ: 1.45, floor: 'floor3' };
  const spillMat = new THREE.MeshStandardMaterial({
    color: 0x3b4d5e,
    roughness: 0.08,
    metalness: 0.55,
    transparent: true,
    opacity: 0.62,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const spillMesh = new THREE.Mesh(new THREE.CircleGeometry(1.05, 22), spillMat);
  spillMesh.rotation.x = -Math.PI / 2;
  spillMesh.scale.set(1.12, 0.9, 1);
  spillMesh.position.set(-0.45, 0.014, 0.48);
  g.add(spillMesh);

  // Floor 3 NEW Task: Place Wet Floor Sign Warning beside liquid spill (-1.95, 0.45)
  const spillMarkPos = { x: -1.95, z: 0.45 };
  const spillGuideRing = new THREE.Mesh(
    new THREE.RingGeometry(0.28, 0.4, 24),
    new THREE.MeshBasicMaterial({ color: 0xf5a623, side: THREE.DoubleSide, transparent: true, opacity: 0.8 }),
  );
  spillGuideRing.rotation.x = -Math.PI / 2;
  spillGuideRing.position.set(spillMarkPos.x, 0.025, spillMarkPos.z);
  g.add(spillGuideRing);

  const spillMarkGroup = new THREE.Group();
  spillMarkGroup.position.set(-1.62, 0, 0.48);
  addBoxMesh(
    spillMarkGroup,
    0.3,
    0.62,
    0.3,
    new THREE.MeshStandardMaterial({ color: 0xf5a623, roughness: 0.45 }),
    0,
    0.31,
    0,
    false,
    true,
  );
  spillMarkGroup.visible = false;
  g.add(spillMarkGroup);

  const damageLayer = attachFloorDamageLayer(g, mats.rubble, [
    { minTier: 1, x: 1.2, y: 1.6, z: 8.17, w: 2.0, h: 2.1, rotY: Math.PI },
    { minTier: 2, x: -4.47, y: 1.6, z: 0.4, w: 2.2, h: 2.2, rotY: Math.PI / 2 },
    { minTier: 3, x: -4.47, y: 1.55, z: -4.0, w: 2.4, h: 2.35, rotY: Math.PI / 2 },
    { minTier: 4, x: 4.77, y: 1.48, z: 1.2, w: 2.35, h: 2.15, rotY: -Math.PI / 2, rubbleAt: { rx: 4.32, rz: 1.2, seed: 1301 } },
  ]);

  const ceilingTiles = buildCeilingTileSet(
    g,
    [
      [2.6, 6.2], [0.8, 5.5], [-2.9, 6.1],
      [-2.1, 1.5], [0.5, 1.2], [3.0, 0.8],
      [-1.4, -1.6], [2.1, -1.5],
    ],
    H,
    mats.ceiling,
    3,
  );
  const variantRubbleGroup = buildRealisticLowRubbleMound(0.95, 0.8, mats.rubble, 3109);
  variantRubbleGroup.position.set(1.6, 0, 6.0);
  g.add(variantRubbleGroup);

  const steamZone: AxisBox = { id: 'f3-steam-zone', minX: -4.48, maxX: -2.35, minZ: -3.35, maxZ: -1.95, floor: 'floor3' };
  const steamOrigin = { x: -4.25, z: -2.65 };

  return {
    floor3Group,
    stairW32,
    spawnPos: { x: 4.4, z: 7.1, yaw: Math.PI / 2 },
    walkableZones,
    solidObstacles,
    occluders,
    crawlTableZone: { id: 'f3-crawl-table', minX: -1.55, maxX: -0.25, minZ: 3.8, maxZ: 8.2 },
    stovePos,
    stoveGroup,
    stoveLedMesh,
    stoveLedMat,
    stoveFlameGroup,
    stoveFireLight,
    slipZone,
    spillMarkPos,
    spillMarkGroup,
    spillGuideRing,
    valvePos,
    valveWheel,
    steamZone,
    steamOrigin,
    steamEmitter,
    fireAlarmGroup,
    clinicBedGroup,
    steamPipeGroup,
    medkitPos,
    medkitGroup,
    medkitTarget,
    medkitStations,
    npc3Spawn: { x: 3.45, z: -0.25 },
    damageLayer,
    ceilingTiles,
    variantRubbleGroup,
    applyTaskLayout: (slots: {
      floor3Valve: { x: number; z: number };
      floor3SpillMark: { x: number; z: number };
    }) => {
      const vz = slots.floor3Valve.z;
      valvePos.z = vz;
      for (const obj of [steamPipeGroup, steamFlangeBot, steamFlangeTop, valveWheel]) {
        obj.position.z = vz;
        obj.updateMatrix();
        obj.updateMatrixWorld(true);
      }
      steamEmitter.origin.z = vz;
      steamOrigin.z = vz;
      steamZone.minZ = vz - 0.7;
      steamZone.maxZ = vz + 0.7;
      const vObs = solidObstacles.find((o) => o.id === 'f3-steam-pipe');
      if (vObs) {
        vObs.minZ = vz - 0.19;
        vObs.maxZ = vz + 0.19;
      }

      const sx = slots.floor3SpillMark.x;
      const sz = slots.floor3SpillMark.z;
      spillMarkPos.x = sx;
      spillMarkPos.z = sz;
      spillGuideRing.position.set(sx, 0.025, sz);
      spillGuideRing.updateMatrix();
      spillGuideRing.updateMatrixWorld(true);
      spillMarkGroup.position.set(sx, 0, sz);
      spillMarkGroup.updateMatrix();
      spillMarkGroup.updateMatrixWorld(true);
    },
  };
}

/**
 * FLOOR 2 (y = 3.5m): Utility MCB, Archive Fire + APAR, Flooded Lobby + NPC-4 -> East Stairwell E21
 */
export function buildFloor2Scene(
  rootScene: THREE.Scene,
  mats: OfficeMaterials,
  particleTex?: THREE.Texture,
): Floor2SceneObjects {
  const elev = FLOOR_ELEVATION.floor2;
  const floor2Group = new THREE.Group();
  floor2Group.name = 'floor2Group';
  floor2Group.position.y = elev;
  rootScene.add(floor2Group);
  const g = floor2Group;

  const solidObstacles: AxisBox[] = [];
  const occluders: THREE.Object3D[] = [];
  const addWall = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number) => {
    const m = addBoxMesh(g, w, h, d, mat, x, y, z, false, true);
    occluders.push(m);
    return m;
  };

  // 1. West Arrival Corridor from stairW32 (x in [-5.0, -0.8], z in [6.0, 8.2])
  const arrFloor = new THREE.Mesh(ensureUV2(new THREE.PlaneGeometry(4.4, 2.3)), mats.floor);
  arrFloor.rotation.x = -Math.PI / 2;
  arrFloor.position.set(-2.9, 0, 7.1);
  arrFloor.receiveShadow = true;
  g.add(arrFloor);

  const arrCeil = new THREE.Mesh(ensureUV2(new THREE.PlaneGeometry(4.4, 2.3)), mats.ceiling);
  arrCeil.rotation.x = Math.PI / 2;
  arrCeil.position.set(-2.9, H, 7.1);
  g.add(arrCeil);
  occluders.push(arrCeil);

  addWall(4.4, H, 0.24, mats.wall, -2.9, H / 2, 8.32);
  // West wall x = -5.12: open at z in [6.3, 7.9]
  addWall(0.24, H, 0.35, mats.wall, -5.12, H / 2, 6.15);
  addWall(0.24, H, 0.4, mats.wall, -5.12, H / 2, 8.05);
  addWall(0.24, 0.95, 1.8, mats.wall, -5.12, H - 0.475, 7.1);

  // 2. Utility Room (South-West: x in [-5.0, -1.2], z in [3.4, 6.0])
  const utilFloor = new THREE.Mesh(ensureUV2(new THREE.PlaneGeometry(4.0, 2.8)), mats.floor);
  utilFloor.rotation.x = -Math.PI / 2;
  utilFloor.position.set(-3.1, 0, 4.7);
  utilFloor.receiveShadow = true;
  g.add(utilFloor);

  const utilCeil = new THREE.Mesh(ensureUV2(new THREE.PlaneGeometry(4.0, 2.8)), mats.ceiling);
  utilCeil.rotation.x = Math.PI / 2;
  utilCeil.position.set(-3.1, H, 4.7);
  g.add(utilCeil);
  occluders.push(utilCeil);

  addWall(0.24, H, 2.8, mats.wall, -5.12, H / 2, 4.7);
  // Wall between Arrival Corridor & Utility (z = 6.0), open at x in [-4.2, -2.6]
  addWall(0.9, H, 0.22, mats.wall, -4.65, H / 2, 6.0);
  addWall(1.6, H, 0.22, mats.wall, -1.8, H / 2, 6.0);
  addWall(1.6, 0.95, 0.22, mats.wall, -3.4, H - 0.475, 6.0);
  solidObstacles.push(
    { id: 'f2-arr-part-w', minX: -5.2, maxX: -4.2, minZ: 5.85, maxZ: 6.15, minY: elev, maxY: elev + H, floor: 'floor2' },
    { id: 'f2-arr-part-e', minX: -2.6, maxX: -1.0, minZ: 5.85, maxZ: 6.15, minY: elev, maxY: elev + H, floor: 'floor2' },
  );

  // Wall between Utility & Lobby (x = -1.2, z in [3.4, 8.2]), open at z in [4.1, 5.6]
  addWall(0.22, H, 0.75, mats.wall, -1.2, H / 2, 3.77);
  addWall(0.22, H, 2.7, mats.wall, -1.2, H / 2, 6.95);
  addWall(0.22, 0.95, 1.5, mats.wall, -1.2, H - 0.475, 4.85);
  solidObstacles.push(
    { id: 'f2-util-div-n', minX: -1.35, maxX: -1.05, minZ: 3.4, maxZ: 4.1, minY: elev, maxY: elev + H, floor: 'floor2' },
    { id: 'f2-util-div-s', minX: -1.35, maxX: -1.05, minZ: 5.6, maxZ: 8.3, minY: elev, maxY: elev + H, floor: 'floor2' },
  );

  // PUZZLE 3 (Floor 2): Electrical MCB Panel inside Utility Room grounded with floor plinth & ceiling conduit
  const mcbPos = { x: -1.9, z: 5.55 };
  addBoxMesh(g, 0.42, 0.86, 0.18, mats.metal, -1.9, 0.43, 5.82, false, true);
  addBoxMesh(g, 0.08, 1.6, 0.08, mats.metal, -1.9, 2.55, 5.82, false, true);
  const mcbBoxGroup = new THREE.Group();
  mcbBoxGroup.position.set(-1.9, 0.86, 5.82);
  addBoxMesh(mcbBoxGroup, 0.68, 0.92, 0.22, mats.metal, 0, 0.46, 0, false, true);
  g.add(mcbBoxGroup);
  solidObstacles.push({
    id: 'f2-mcb-box',
    minX: -2.26,
    maxX: -1.54,
    minZ: 5.7,
    maxZ: 5.95,
    minY: elev,
    maxY: elev + 1.85,
    floor: 'floor2',
  });
  const mcbLedMat = new THREE.MeshStandardMaterial({
    color: 0xd92d20,
    emissive: 0xd92d20,
    emissiveIntensity: 1.8,
    roughness: 0.25,
  });
  const mcbLedMesh = addBoxMesh(g, 0.12, 0.06, 0.035, mcbLedMat, -1.9, 1.56, 5.69, false, false);
  const mcbHandle = new THREE.Group();
  mcbHandle.position.set(-1.9, 1.24, 5.69);
  addBoxMesh(
    mcbHandle,
    0.09,
    0.22,
    0.07,
    new THREE.MeshStandardMaterial({ color: 0xf5a623, roughness: 0.4, metalness: 0.25 }),
    0,
    0.07,
    -0.04,
    false,
    false,
  );
  g.add(mcbHandle);

  const mcbSignTex = createSignTexture('#003A70', '#F5A623', 'PANEL MCB', 'MATIKAN DAYA LOBBY');
  addBoxMesh(
    g,
    0.85,
    0.28,
    0.04,
    new THREE.MeshStandardMaterial({ map: mcbSignTex, emissive: 0x004c92, emissiveMap: mcbSignTex, emissiveIntensity: 0.65 }),
    -1.9,
    2.15,
    5.86,
    false,
    false,
  );

  // 3. Main Archive Hall (x in [-5.0, 4.8], z in [-6.4, 3.4] — expanded +3.0m north)
  const archFloor = new THREE.Mesh(ensureUV2(new THREE.PlaneGeometry(10.0, 10.0)), mats.floor);
  archFloor.rotation.x = -Math.PI / 2;
  archFloor.position.set(-0.1, 0, -1.5);
  archFloor.receiveShadow = true;
  g.add(archFloor);

  const archCeil = new THREE.Mesh(ensureUV2(new THREE.PlaneGeometry(10.0, 10.0)), mats.ceiling);
  archCeil.rotation.x = Math.PI / 2;
  archCeil.position.set(-0.1, H, -1.5);
  g.add(archCeil);
  occluders.push(archCeil);

  // West Archive wall split for Ruang Dokumentasi Barat doorway at z in [-1.0, 0.8]
  addWall(0.24, H, 5.5, mats.wall, -5.12, H / 2, -3.75);
  addWall(0.24, H, 2.7, mats.wall, -5.12, H / 2, 2.15);
  addWall(0.24, H - 2.42, 1.8, mats.wall, -5.12, 2.42 + (H - 2.42) / 2, -0.1);
  addWall(0.24, H, 10.0, mats.wall, 4.92, H / 2, -1.5);
  addWall(1.4, H, 0.24, mats.wall, -4.4, H / 2, -6.52);
  addWall(1.4, H, 0.24, mats.wall, 4.2, H / 2, -6.52);
  addWall(7.2, 0.45, 0.26, mats.wall, -0.1, 0.225, -6.52);
  addWall(7.2, 0.45, 0.26, mats.wall, -0.1, H - 0.225, -6.52);
  const f2Glass = new THREE.Mesh(
    new THREE.PlaneGeometry(7.2, H - 0.9),
    new THREE.MeshStandardMaterial({ color: 0x9ac6e4, transparent: true, opacity: 0.22, roughness: 0.12, metalness: 0.1 }),
  );
  f2Glass.position.set(-0.1, H / 2, -6.5);
  g.add(f2Glass);
  addBoxMesh(g, 7.26, 0.06, 0.34, mats.metal, -0.1, 0.46, -6.48, false, true);
  addBoxMesh(g, 7.26, 0.05, 0.18, mats.metal, -0.1, 2.38, -6.47, false, false);
  for (let m = -2; m <= 2; m++) {
    addBoxMesh(g, 0.065, H - 0.9, 0.12, mats.metal, -0.1 + m * 1.56, H / 2, -6.47, false, false);
  }

  // Archive South wall (z = 3.45):
  // Doorway 1: Utility -> Archive at x in [-3.8, -2.2]
  // Doorway 2: East Archive -> Lobby at x in [2.4, 4.0]
  addWall(1.3, H, 0.24, mats.wall, -4.45, H / 2, 3.45);
  addWall(4.6, H, 0.24, mats.wall, 0.1, H / 2, 3.45);
  addWall(1.0, H, 0.24, mats.wall, 4.5, H / 2, 3.45);
  addWall(1.6, 0.95, 0.24, mats.wall, -3.0, H - 0.475, 3.45);
  addWall(1.6, 0.95, 0.24, mats.wall, 3.2, H - 0.475, 3.45);
  solidObstacles.push(
    { id: 'f2-arch-s1', minX: -5.2, maxX: -3.8, minZ: 3.3, maxZ: 3.6, minY: elev, maxY: elev + H, floor: 'floor2' },
    { id: 'f2-arch-s2', minX: -2.2, maxX: 2.4, minZ: 3.3, maxZ: 3.6, minY: elev, maxY: elev + H, floor: 'floor2' },
    { id: 'f2-arch-s3', minX: 4.0, maxX: 5.3, minZ: 3.3, maxZ: 3.6, minY: elev, maxY: elev + H, floor: 'floor2' },
  );

  // Internal Partition at x = -1.6 with doorway at z in [-0.95, 0.95] blocked by Electrical Fire Panel
  addWall(0.22, H, 5.55, mats.wall, -1.6, H / 2, -3.725);
  addWall(0.22, H, 2.55, mats.wall, -1.6, H / 2, 2.22);
  addWall(0.22, 0.95, 1.9, mats.wall, -1.6, H - 0.475, 0);
  solidObstacles.push(
    { id: 'f2-arch-part-n', minX: -1.78, maxX: -1.42, minZ: -6.5, maxZ: -0.95, minY: elev, maxY: elev + H, floor: 'floor2' },
    { id: 'f2-arch-part-s', minX: -1.78, maxX: -1.42, minZ: 0.95, maxZ: 3.5, minY: elev, maxY: elev + H, floor: 'floor2' },
  );

  // Archive Metal Shelving Units (swapped to Poly Haven worn_metal_rack)
  const shelfMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5, metalness: 0.65 });
  const boxMat = new THREE.MeshStandardMaterial({ color: 0x8d6e4c, roughness: 0.82 });
  const shelfGroups: THREE.Group[] = [];
  [
    { x: 0.35, z: -1.7, id: 'f2-shelf-a' },
    { x: 0.35, z: 1.7, id: 'f2-shelf-b' },
  ].forEach((s) => {
    const sg = new THREE.Group();
    sg.position.set(s.x, 0, s.z);
    addBoxMesh(sg, 2.4, 2.05, 0.62, shelfMat, 0, 1.025, 0, false, true);
    addBoxMesh(sg, 0.52, 0.36, 0.44, boxMat, -0.6, 2.22, 0, false, true);
    addBoxMesh(sg, 0.48, 0.32, 0.42, boxMat, 0.5, 2.2, 0, false, true);
    g.add(sg);
    shelfGroups.push(sg);
    solidObstacles.push({
      id: s.id,
      minX: s.x - 1.24,
      maxX: s.x + 1.24,
      minZ: s.z - 0.34,
      maxZ: s.z + 0.34,
      minY: elev,
      maxY: elev + 2.3,
      floor: 'floor2',
    });
  });

  // PUZZLE 1 (Floor 2): Red APAR Fire Extinguisher anchored on West Archive Wall (-4.72, 1.4)
  const extinguisherPos = { x: -4.18, z: 1.4 };
  const aparBase = addBoxMesh(g, 0.32, 0.04, 0.32, mats.metal, -4.72, 0.02, 1.4, false, true);
  const aparBack = addBoxMesh(g, 0.04, 1.28, 0.38, new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.45 }), -4.98, 0.66, 1.4, false, true);
  const extinguisherMeshGroup = new THREE.Group();
  extinguisherMeshGroup.position.set(-4.72, 0, 1.4);
  const aparRedMat = new THREE.MeshStandardMaterial({ color: 0xd92d20, roughness: 0.32, metalness: 0.35 });
  const aparCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.56, 14), aparRedMat);
  aparCyl.position.y = 0.36;
  extinguisherMeshGroup.add(aparCyl);
  const aparNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.06, 0.1, 10), mats.metal);
  aparNeck.position.y = 0.68;
  extinguisherMeshGroup.add(aparNeck);
  const aparRing = new THREE.Mesh(
    new THREE.RingGeometry(0.32, 0.44, 24),
    new THREE.MeshBasicMaterial({ color: 0xf5a623, side: THREE.DoubleSide, transparent: true, opacity: 0.8 }),
  );
  aparRing.rotation.x = -Math.PI / 2;
  aparRing.position.y = 0.025;
  extinguisherMeshGroup.add(aparRing);
  g.add(extinguisherMeshGroup);

  const aparSignTex = createSignTexture('#D92D20', '#F5A623', 'APAR', 'PEMADAM API');
  const aparSignMesh = addBoxMesh(
    g,
    0.04,
    0.26,
    0.58,
    new THREE.MeshStandardMaterial({ map: aparSignTex, emissive: 0xaa2218, emissiveMap: aparSignTex, emissiveIntensity: 0.7 }),
    -4.96,
    1.56,
    1.4,
    false,
    false,
  );

  // PUZZLE 2 (Floor 2): Electrical Panel Fire anchored to partition edge (-1.6, -1.02)
  const firePos = { x: -1.6, z: 0.0 };
  const fireGroup = new THREE.Group();
  fireGroup.position.set(firePos.x, 0, firePos.z);
  const fireBoxGroup = new THREE.Group();
  fireBoxGroup.position.set(-0.04, 0, -1.02);
  addBoxMesh(fireBoxGroup, 0.24, 1.38, 0.54, mats.metal, 0, 0.69, 0, false, true);
  fireGroup.add(fireBoxGroup);

  const FIRE_COUNT = 34;
  const firePosArr = new Float32Array(FIRE_COUNT * 3);
  const fireVelArr = new Float32Array(FIRE_COUNT * 3);
  for (let i = 0; i < FIRE_COUNT; i++) {
    firePosArr[i * 3] = (Math.random() - 0.5) * 0.4;
    firePosArr[i * 3 + 1] = Math.random() * 1.35;
    firePosArr[i * 3 + 2] = (Math.random() - 0.5) * 1.4;
    fireVelArr[i * 3] = (Math.random() - 0.5) * 0.5;
    fireVelArr[i * 3 + 1] = 1.1 + Math.random() * 1.4;
    fireVelArr[i * 3 + 2] = (Math.random() - 0.5) * 0.5;
  }
  const fireGeo = new THREE.BufferGeometry();
  fireGeo.setAttribute('position', new THREE.BufferAttribute(firePosArr, 3));
  const firePoints = new THREE.Points(
    fireGeo,
    new THREE.PointsMaterial({
      color: 0xff8c2b,
      size: 0.34,
      map: particleTex ?? null,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  fireGroup.add(firePoints);
  g.add(fireGroup);
  // Char/scorch decal on floor under electrical panel fire + subtle injury stain near NPC-4
  g.add(buildFloorDecal('scorch', firePos.x, firePos.z, 1.05));
  g.add(buildFloorDecal('injury', 2.4, -2.1, 0.56));

  const fireLight = new THREE.PointLight(0xff6b21, 5.2, 8.5, 1.5);
  fireLight.position.set(firePos.x - 0.35, 1.25, firePos.z);
  g.add(fireLight);

  const fireEmitter: ParticleEmitterRef = {
    points: firePoints,
    positions: firePosArr,
    velocities: fireVelArr,
    origin: new THREE.Vector3(0, 0.15, 0),
  };

  // 4. Flooded Elevator Lobby (South-East: x in [-1.2, 5.2], z in [3.4, 8.2])
  const lobFloor = new THREE.Mesh(ensureUV2(new THREE.PlaneGeometry(6.6, 5.0)), mats.floor);
  lobFloor.rotation.x = -Math.PI / 2;
  lobFloor.position.set(2.0, -0.005, 5.8);
  lobFloor.receiveShadow = true;
  g.add(lobFloor);

  const lobCeil = new THREE.Mesh(ensureUV2(new THREE.PlaneGeometry(6.6, 5.0)), mats.ceiling);
  lobCeil.rotation.x = Math.PI / 2;
  lobCeil.position.set(2.0, H, 5.8);
  g.add(lobCeil);
  occluders.push(lobCeil);

  addWall(6.6, H, 0.24, mats.wall, 2.0, H / 2, 8.32);
  // Lobby East Wall x = 5.32 split for East Stairwell E21 top door (z in [4.1, 5.7])
  addWall(0.24, H, 0.75, mats.wall, 5.32, H / 2, 3.77);
  addWall(0.24, H, 2.55, mats.wall, 5.32, H / 2, 6.95);
  addWall(0.24, 0.95, 1.8, mats.wall, 5.32, H - 0.475, 4.9);

  // Flooded Electrified Puddle
  const puddleMat = new THREE.MeshStandardMaterial({
    color: 0x0f253a,
    roughness: 0.06,
    metalness: 0.7,
    transparent: true,
    opacity: 0.78,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const lobPuddle = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 3.9), puddleMat);
  lobPuddle.rotation.x = -Math.PI / 2;
  lobPuddle.position.set(2.4, 0.015, 5.85);
  g.add(lobPuddle);

  const lobbyWireCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(2.2, 3.3, 5.5),
    new THREE.Vector3(2.35, 1.4, 5.3),
    new THREE.Vector3(2.4, 0.08, 5.85),
  ]);
  g.add(
    new THREE.Mesh(
      new THREE.TubeGeometry(lobbyWireCurve, 12, 0.024, 6, false),
      new THREE.MeshBasicMaterial({ color: 0x1e293b }),
    ),
  );

  const lobbySparkLight = new THREE.PointLight(0x8ae0ff, 5.0, 8.0, 1.6);
  lobbySparkLight.position.set(2.4, 0.55, 5.85);
  g.add(lobbySparkLight);

  const L_SPARK_COUNT = 20;
  const lSparkPos = new Float32Array(L_SPARK_COUNT * 3);
  const lSparkVel = new Float32Array(L_SPARK_COUNT * 3);
  for (let i = 0; i < L_SPARK_COUNT; i++) {
    lSparkPos[i * 3] = 2.4;
    lSparkPos[i * 3 + 1] = 0.15;
    lSparkPos[i * 3 + 2] = 5.85;
    lSparkVel[i * 3] = (Math.random() - 0.5) * 2.1;
    lSparkVel[i * 3 + 1] = 0.8 + Math.random() * 2.0;
    lSparkVel[i * 3 + 2] = (Math.random() - 0.5) * 2.1;
  }
  const lSparkGeo = new THREE.BufferGeometry();
  lSparkGeo.setAttribute('position', new THREE.BufferAttribute(lSparkPos, 3));
  const lSparkPoints = new THREE.Points(
    lSparkGeo,
    new THREE.PointsMaterial({
      color: 0xaef2ff,
      size: 0.16,
      map: particleTex ?? null,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  g.add(lSparkPoints);
  const lobbySparkEmitter: ParticleEmitterRef = {
    points: lSparkPoints,
    positions: lSparkPos,
    velocities: lSparkVel,
    origin: new THREE.Vector3(2.4, 0.15, 5.85),
  };

  const stripMat = createEmissiveStripMat(0xdcebf7, 0x7ab3df, 0.78);
  addBoxMesh(g, 3.88, 0.035, 0.28, mats.metal, 0.0, H - 0.015, 0.0, false, false);
  addBoxMesh(g, 3.8, 0.03, 0.18, stripMat, 0.0, H - 0.038, 0.0, false, false);
  addBoxMesh(g, 2.28, 0.035, 0.26, mats.metal, -3.1, H - 0.015, 4.7, false, false);
  addBoxMesh(g, 2.2, 0.03, 0.16, stripMat, -3.1, H - 0.038, 4.7, false, false);
  addBoxMesh(g, 3.28, 0.035, 0.26, mats.metal, 2.0, H - 0.015, 5.6, false, false);
  addBoxMesh(g, 3.2, 0.03, 0.16, stripMat, 2.0, H - 0.038, 5.6, false, false);
  // Subtle lobby baseboard trim
  addBoxMesh(g, 6.5, 0.12, 0.04, mats.metal, 2.0, 0.06, 8.18, false, false);

  const f2ExitTex = createSignTexture('#009B4D', '#FFFFFF', 'TANGGA DARURAT', 'TURUN KE LT. 1');
  addBoxMesh(
    g,
    0.08,
    0.44,
    1.3,
    new THREE.MeshStandardMaterial({ map: f2ExitTex, emissive: 0x009b4d, emissiveMap: f2ExitTex, emissiveIntensity: 1.05 }),
    5.16,
    2.64,
    4.9,
    false,
    false,
  );

  // East Switchback Stairwell (floor2 y=3.5 -> floor1 y=0.0)
  const stairE21 = buildSwitchbackStairwell(
    'stair-e-2-1',
    mats,
    'east',
    FLOOR_ELEVATION.floor2,
    FLOOR_ELEVATION.floor1,
    'Lt. 2',
    'Lt. 1',
    false,
  );
  rootScene.add(stairE21.group);
  solidObstacles.push(
    { id: 'f2-south', minX: -5.2, maxX: 5.4, minZ: 8.18, maxZ: 8.46, minY: elev, maxY: elev + H, floor: 'floor2' },
    { id: 'f2-west-main-n', minX: -5.26, maxX: -4.98, minZ: -6.6, maxZ: -1.0, minY: elev, maxY: elev + H, floor: 'floor2' },
    { id: 'f2-west-main-s', minX: -5.26, maxX: -4.98, minZ: 0.8, maxZ: 6.28, minY: elev, maxY: elev + H, floor: 'floor2' },
    { id: 'f2-east-lob-s', minX: 5.18, maxX: 5.46, minZ: 5.72, maxZ: 8.35, minY: elev, maxY: elev + H, floor: 'floor2' },
    { id: 'f2-arch-e', minX: 4.78, maxX: 5.08, minZ: -6.6, maxZ: 3.55, minY: elev, maxY: elev + H, floor: 'floor2' },
    { id: 'f2-arch-n', minX: -5.26, maxX: 5.08, minZ: -6.68, maxZ: -6.38, minY: elev, maxY: elev + H, floor: 'floor2' },
  );
  solidObstacles.push(...stairE21.solidObstacles);

  const walkableZones: WalkableZone3D[] = [
    { id: 'f2-arrival', minX: -5.08, maxX: -1.15, minZ: 5.95, maxZ: 8.18, y: elev },
    { id: 'f2-door-arr-util', minX: -4.4, maxX: -2.4, minZ: 5.3, maxZ: 6.6, y: elev },
    { id: 'f2-utility', minX: -5.0, maxX: -1.2, minZ: 3.45, maxZ: 6.02, y: elev },
    { id: 'f2-door-util-arch', minX: -4.0, maxX: -2.0, minZ: 2.9, maxZ: 4.0, y: elev },
    { id: 'f2-archive', minX: -5.0, maxX: 4.8, minZ: -6.38, maxZ: 3.48, y: elev },
    { id: 'f2-door-arch-lob', minX: 2.2, maxX: 4.2, minZ: 2.9, maxZ: 4.0, y: elev },
    { id: 'f2-door-util-lob', minX: -1.7, maxX: -0.7, minZ: 3.9, maxZ: 5.8, y: elev },
    { id: 'f2-lobby', minX: -1.2, maxX: 5.28, minZ: 3.45, maxZ: 8.18, y: elev },
    ...stairE21.walkableZones,
  ];

  // Floor 2 Emergency Door Latch Box on dry east side of Archive doorway with grounded push-rod conduit
  const latchPos = { x: 4.15, z: 2.35 };
  const latchPlinth = addBoxMesh(g, 0.14, 1.04, 0.16, mats.metal, 4.74, 0.52, 2.35, false, true);
  const latchConduit = addBoxMesh(g, 0.06, H - 1.4, 0.06, mats.metal, 4.76, 2.1, 2.35, false, true);
  const latchBoxGroup = new THREE.Group();
  latchBoxGroup.position.set(4.72, 1.04, 2.35);
  addBoxMesh(latchBoxGroup, 0.14, 0.42, 0.24, mats.metal, 0, 0.21, 0, false, true);
  g.add(latchBoxGroup);
  const latchLedMat = new THREE.MeshStandardMaterial({
    color: 0xd92d20,
    emissive: 0xd92d20,
    emissiveIntensity: 1.4,
    roughness: 0.25,
  });
  const latchLedMesh = addBoxMesh(g, 0.035, 0.06, 0.07, latchLedMat, 4.63, 1.38, 2.35, false, false);
  const latchHandle = new THREE.Group();
  latchHandle.position.set(4.63, 1.22, 2.35);
  addBoxMesh(latchHandle, 0.07, 0.16, 0.055, new THREE.MeshStandardMaterial({ color: 0xf5a623, roughness: 0.38 }), -0.025, 0.02, 0, false, false);
  g.add(latchHandle);

  // Floor 2 P3K Medkit Stations (2 evenly spread open-aisle points, clear of utility-lobby doorway!)
  const medkitPos = { x: 2.95, z: 6.35 };
  const { group: medkitGroup, boxTarget: medkitTarget } = buildMedkitGroup(medkitPos.x, 0, medkitPos.z);
  g.add(medkitGroup);
  const medkitPosB = { x: 3.6, z: -4.2 };
  const { group: medkitGroupB, boxTarget: medkitTargetB } = buildMedkitGroup(medkitPosB.x, 0, medkitPosB.z);
  g.add(medkitGroupB);
  const medkitStations: MedkitStation[] = [
    { id: 'medkit-f2', label: 'Ambil Kotak P3K Lt. 2', x: medkitPos.x, z: medkitPos.z, group: medkitGroup, target: medkitTarget, minMedkitCount: 5 },
    { id: 'medkit-f2-arc', label: 'Ambil Kotak P3K Ruang Arsip', x: medkitPosB.x, z: medkitPosB.z, group: medkitGroupB, target: medkitTargetB, minMedkitCount: 12 },
  ];

  const damageLayer = attachFloorDamageLayer(g, mats.rubble, [
    { minTier: 1, x: -3.2, y: 1.6, z: 8.17, w: 2.0, h: 2.1, rotY: Math.PI },
    { minTier: 2, x: 0.4, y: 1.6, z: 3.6, w: 2.2, h: 2.2, rotY: 0 },
    { minTier: 3, x: 4.77, y: 1.55, z: -1.2, w: 2.4, h: 2.35, rotY: -Math.PI / 2 },
    { minTier: 4, x: 1.5, y: 1.48, z: 8.17, w: 2.35, h: 2.15, rotY: Math.PI, rubbleAt: { rx: 1.5, rz: 7.65, seed: 1201 } },
  ]);

  const ceilingTiles = buildCeilingTileSet(
    g,
    [
      [-2.8, 6.2], [-0.8, 5.9], [1.9, 5.8],
      [-2.4, 1.8], [0.9, 1.4], [2.9, 1.0],
      [-0.2, -1.6], [2.4, -1.4],
    ],
    H,
    mats.ceiling,
    2,
  );
  const variantRubbleGroup = buildRealisticLowRubbleMound(0.95, 0.8, mats.rubble, 2109);
  variantRubbleGroup.position.set(-2.0, 0, 5.1);
  g.add(variantRubbleGroup);

  return {
    floor2Group,
    stairE21,
    spawnPos: { x: -4.2, z: 7.1, yaw: -Math.PI / 2 },
    walkableZones,
    solidObstacles,
    occluders,
    extinguisherPos,
    extinguisherMeshGroup,
    firePos,
    fireZone: { id: 'f2-fire-zone', minX: -2.35, maxX: -0.85, minZ: -0.95, maxZ: 0.95, floor: 'floor2' },
    fireGroup,
    fireBoxGroup,
    fireLight,
    fireEmitter,
    shelfGroups,
    mcbPos,
    mcbBoxGroup,
    mcbLedMesh,
    mcbHandle,
    mcbLedMat,
    latchPos,
    latchBoxGroup,
    latchLedMesh,
    latchHandle,
    latchLedMat,
    electrifiedPuddleZone: { id: 'f2-elec-puddle', minX: 0.0, maxX: 4.8, minZ: 3.8, maxZ: 7.9, floor: 'floor2' },
    lobbySparkLight,
    lobbySparkEmitter,
    npc4Spawn: { x: 2.4, z: -2.1 },
    aftershockTrigger: { id: 'f2-aftershock-lobby', minX: 0.2, maxX: 3.2, minZ: 3.6, maxZ: 7.8 },
    medkitPos,
    medkitGroup,
    medkitTarget,
    medkitStations,
    applyTaskLayout: (slots: {
      floor2Extinguisher: { x: number; z: number };
      floor2Latch: { x: number; z: number };
    }) => {
      const ez = slots.floor2Extinguisher.z;
      extinguisherPos.z = ez;
      for (const obj of [aparBase, aparBack, aparSignMesh, extinguisherMeshGroup]) {
        obj.position.z = ez;
        obj.updateMatrix();
        obj.updateMatrixWorld(true);
      }

      const lz = slots.floor2Latch.z;
      latchPos.z = lz;
      for (const obj of [latchPlinth, latchConduit, latchBoxGroup, latchLedMesh, latchHandle]) {
        obj.position.z = lz;
        obj.updateMatrix();
        obj.updateMatrixWorld(true);
      }
    },
    damageLayer,
    ceilingTiles,
    variantRubbleGroup,
  };
}

/**
 * FLOOR 1 (y = 0.0m) + Outdoor Courtyard + Full 5-Story Building Exterior + Titik Kumpul
 */
export function buildFloor1Scene(
  rootScene: THREE.Scene,
  mats: OfficeMaterials,
  particleTex?: THREE.Texture,
): Floor1SceneObjects {
  const elev = FLOOR_ELEVATION.floor1;
  const floor1Group = new THREE.Group();
  floor1Group.name = 'floor1Group';
  floor1Group.position.y = elev;
  rootScene.add(floor1Group);
  const g = floor1Group;

  const solidObstacles: AxisBox[] = [];
  const occluders: THREE.Object3D[] = [];
  const addWall = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number) => {
    const m = addBoxMesh(g, w, h, d, mat, x, y, z, false, true);
    occluders.push(m);
    return m;
  };

  // 1. Ground Reception Lobby (x in [-5.0, 5.2], z in [-5.4, 8.2] — expanded +3.2m north)
  // East wall open at z in [6.3, 7.9] for stairE21 bottom exit
  const recFloor = new THREE.Mesh(ensureUV2(new THREE.PlaneGeometry(10.4, 13.8)), mats.floor);
  recFloor.rotation.x = -Math.PI / 2;
  recFloor.position.set(0.1, 0, 1.4);
  recFloor.receiveShadow = true;
  g.add(recFloor);

  const recCeil = new THREE.Mesh(ensureUV2(new THREE.PlaneGeometry(10.4, 13.8)), mats.ceiling);
  recCeil.rotation.x = Math.PI / 2;
  recCeil.position.set(0.1, H, 1.4);
  g.add(recCeil);
  occluders.push(recCeil);

  addWall(10.4, H, 0.24, mats.wall, 0.1, H / 2, -5.52);
  addWall(10.4, H, 0.24, mats.wall, 0.1, H / 2, 8.32);
  // East wall x = 5.32 split at z in [1.4, 3.2] (Ruang Tunggu & Kafe) and [6.3, 7.9] (stairE21 exit)
  addWall(0.24, H, 6.9, mats.wall, 5.32, H / 2, -2.05);
  addWall(0.24, H, 3.1, mats.wall, 5.32, H / 2, 4.75);
  addWall(0.24, H - 2.42, 1.8, mats.wall, 5.32, 2.42 + (H - 2.42) / 2, 2.3);
  addWall(0.24, H, 0.4, mats.wall, 5.32, H / 2, 8.05);
  addWall(0.24, 0.95, 1.8, mats.wall, 5.32, H - 0.475, 7.1);

  // West exterior wall x = -5.12 split for Main Exit Double Doors (z in [0.6, 2.6])
  addWall(0.28, H, 6.1, mats.wall, -5.12, H / 2, -2.45);
  addWall(0.28, H, 5.7, mats.wall, -5.12, H / 2, 5.45);
  addWall(0.28, 0.95, 2.0, mats.wall, -5.12, H - 0.475, 1.6);

  // Authentic multi-part Corporate Lobby Reception Desk (supports Poly Haven laptop/binder/stationery flush at y = 0.78m)
  const receptionDeskGroup = new THREE.Group();
  receptionDeskGroup.position.set(-0.1, 0, 1.8);
  const recDarkSlate = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.42, metalness: 0.58 });
  const recCounterTopMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.24, metalness: 0.45 });
  const recSlatMat = new THREE.MeshStandardMaterial({ color: 0x5c3d28, roughness: 0.68, metalness: 0.06 });
  const recBrassMat = new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.28, metalness: 0.85 });
  const recLedMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xf5c469,
    emissiveIntensity: 1.35,
    roughness: 0.2,
  });
  // Recessed dark toe-kick plinth
  addBoxMesh(receptionDeskGroup, 1.24, 0.12, 2.38, recDarkSlate, -0.02, 0.06, 0, false, true);
  // Staff recessed worktop (top surface strictly at y = 0.78m for props placed at x=-0.1..-0.05, y=0.78, z=1.15..2.15)
  addBoxMesh(receptionDeskGroup, 0.88, 0.055, 2.46, mats.wood, 0.22, 0.7525, 0, false, true);
  // Staff desk rear support pedestals (left & right cabinet drawers)
  addBoxMesh(receptionDeskGroup, 0.72, 0.605, 0.44, recDarkSlate, 0.24, 0.4225, -0.96, false, true);
  addBoxMesh(receptionDeskGroup, 0.72, 0.605, 0.44, recDarkSlate, 0.24, 0.4225, 0.96, false, true);
  // Main front guest modesty panel (walnut wood facing -X main exit entrance)
  addBoxMesh(receptionDeskGroup, 0.36, 0.92, 2.46, mats.wood, -0.44, 0.57, 0, false, true);
  // Vertical architectural wood slats framing the front facade
  for (let i = -5; i <= 5; i++) {
    addBoxMesh(receptionDeskGroup, 0.03, 0.86, 0.05, recSlatMat, -0.625, 0.57, i * 0.21, false, false);
  }
  // Raised guest transaction counter ledge (top y = 1.08m)
  addBoxMesh(receptionDeskGroup, 0.46, 0.055, 2.52, recCounterTopMat, -0.46, 1.055, 0, false, true);
  // Soft warm recessed LED accent cove strip under counter overhang (no PointLight overhead!)
  addBoxMesh(receptionDeskGroup, 0.024, 0.022, 2.38, recLedMat, -0.64, 1.01, 0, false, false);
  // Side wrap wing panels
  addBoxMesh(receptionDeskGroup, 1.28, 0.76, 0.06, recDarkSlate, 0, 0.38, -1.21, false, true);
  addBoxMesh(receptionDeskGroup, 1.28, 0.76, 0.06, recDarkSlate, 0, 0.38, 1.21, false, true);
  addBoxMesh(receptionDeskGroup, 0.58, 0.31, 0.08, mats.wood, -0.35, 0.915, -1.21, false, true);
  addBoxMesh(receptionDeskGroup, 0.58, 0.31, 0.08, mats.wood, -0.35, 0.915, 1.21, false, true);
  // Front Reception Signboard facing Main Exit / Lobby lounge (-X)
  const recSignCanvas = document.createElement('canvas');
  recSignCanvas.width = 512;
  recSignCanvas.height = 128;
  const rctx = recSignCanvas.getContext('2d');
  if (rctx) {
    rctx.fillStyle = '#08203c';
    rctx.fillRect(0, 0, 512, 128);
    rctx.strokeStyle = '#d9a441';
    rctx.lineWidth = 6;
    rctx.strokeRect(8, 8, 496, 112);
    rctx.fillStyle = '#f8fafc';
    rctx.font = 'bold 46px sans-serif';
    rctx.textAlign = 'center';
    rctx.fillText('RESEPSIONIS', 256, 66);
    rctx.fillStyle = '#f5c469';
    rctx.font = 'bold 22px sans-serif';
    rctx.fillText('LOBBY UTAMA · INFORMASI', 256, 102);
  }
  const recSignTex = new THREE.CanvasTexture(recSignCanvas);
  recSignTex.colorSpace = THREE.SRGBColorSpace;
  const recSignMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.42, 0.34),
    new THREE.MeshStandardMaterial({
      map: recSignTex,
      emissive: 0x0f2e54,
      emissiveMap: recSignTex,
      emissiveIntensity: 0.45,
      roughness: 0.25,
    }),
  );
  recSignMesh.rotation.y = -Math.PI / 2;
  recSignMesh.position.set(-0.648, 0.62, 0);
  receptionDeskGroup.add(recSignMesh);
  // Brass service bell & acrylic brochure holder on top of the raised guest counter
  const bellBase = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.015, 14), recDarkSlate);
  bellBase.position.set(-0.46, 1.09, -0.78);
  receptionDeskGroup.add(bellBase);
  const bellDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.044, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
    recBrassMat,
  );
  bellDome.position.set(-0.46, 1.096, -0.78);
  receptionDeskGroup.add(bellDome);
  addBoxMesh(receptionDeskGroup, 0.16, 0.22, 0.26, recDarkSlate, -0.46, 1.19, 0.85, false, false);
  g.add(receptionDeskGroup);
  solidObstacles.push({ id: 'f1-reception-desk', minX: -0.82, maxX: 0.62, minZ: 0.52, maxZ: 3.08, minY: elev, maxY: elev + 1.3, floor: 'floor1' });

  // Security Booth (North-East: x in [1.6, 4.8], z in [-5.4, 0.6])
  addWall(0.2, H, 6.0, mats.wall, 1.6, H / 2, -2.4);
  addWall(0.9, H, 0.2, mats.wall, 2.05, H / 2, 0.6);
  addWall(0.9, H, 0.2, mats.wall, 4.45, H / 2, 0.6);
  solidObstacles.push(
    { id: 'f1-booth-w', minX: 1.45, maxX: 1.75, minZ: -5.4, maxZ: 0.65, minY: elev, maxY: elev + H, floor: 'floor1' },
    { id: 'f1-booth-s1', minX: 1.55, maxX: 2.52, minZ: 0.48, maxZ: 0.72, minY: elev, maxY: elev + H, floor: 'floor1' },
    { id: 'f1-booth-s2', minX: 3.98, maxX: 4.95, minZ: 0.48, maxZ: 0.72, minY: elev, maxY: elev + H, floor: 'floor1' },
  );

  // Fail-Safe Manual Door Release Lever mounted flush against Security Booth West Wall (x = 1.98, z = -1.35)
  const doorReleasePos = { x: 2.55, z: -1.35 };
  const doorReleaseConduit = addBoxMesh(g, 0.14, H - 1.0, 0.12, mats.metal, 1.8, 2.0, -1.35, false, true);
  const doorReleaseBoxGroup = new THREE.Group();
  doorReleaseBoxGroup.position.set(1.98, 0, -1.35);
  addBoxMesh(doorReleaseBoxGroup, 0.42, 1.08, 0.68, mats.metal, 0, 0.54, 0, false, true);
  g.add(doorReleaseBoxGroup);
  solidObstacles.push({
    id: 'f1-door-release-box',
    minX: 1.72,
    maxX: 2.22,
    minZ: -1.72,
    maxZ: -0.98,
    minY: elev,
    maxY: elev + 1.5,
    floor: 'floor1',
  });
  const doorReleaseLedMat = new THREE.MeshStandardMaterial({
    color: 0xd92d20,
    emissive: 0xd92d20,
    emissiveIntensity: 1.8,
    roughness: 0.25,
  });
  const doorReleaseLedMesh = addBoxMesh(g, 0.035, 0.06, 0.14, doorReleaseLedMat, 2.21, 0.96, -1.35, false, false);
  const doorReleaseLever = new THREE.Group();
  doorReleaseLever.position.set(2.21, 0.72, -1.35);
  addBoxMesh(
    doorReleaseLever,
    0.07,
    0.26,
    0.075,
    new THREE.MeshStandardMaterial({ color: 0xf5a623, roughness: 0.35, metalness: 0.25 }),
    0.03,
    0.11,
    0,
    false,
    false,
  );
  g.add(doorReleaseLever);

  const boothSignTex = createSignTexture('#003A70', '#F5A623', 'POS KEAMANAN', 'TUAS RILIS PINTU');
  addBoxMesh(
    g,
    1.1,
    0.34,
    0.05,
    new THREE.MeshStandardMaterial({ map: boothSignTex, emissive: 0x004c92, emissiveMap: boothSignTex, emissiveIntensity: 0.7 }),
    3.25,
    2.45,
    0.66,
    false,
    false,
  );

  // Medkit Stations on Floor 1 (3 evenly spread open-aisle points)
  const medkitPos = { x: 4.1, z: 3.2 };
  const { group: medkitGroup, boxTarget: medkitTarget } = buildMedkitGroup(medkitPos.x, 0, medkitPos.z);
  g.add(medkitGroup);
  const medkitPosB = { x: -3.9, z: -3.9 };
  const { group: medkitGroupB, boxTarget: medkitTargetB } = buildMedkitGroup(medkitPosB.x, 0, medkitPosB.z);
  g.add(medkitGroupB);
  const medkitPosC = { x: 2.2, z: 6.9 };
  const { group: medkitGroupC, boxTarget: medkitTargetC } = buildMedkitGroup(medkitPosC.x, 0, medkitPosC.z);
  g.add(medkitGroupC);
  const medkitStations: MedkitStation[] = [
    { id: 'medkit-f1', label: 'Ambil Kotak P3K Lobby', x: medkitPos.x, z: medkitPos.z, group: medkitGroup, target: medkitTarget, minMedkitCount: 3 },
    { id: 'medkit-f1-nw', label: 'Ambil Kotak P3K Sayap Barat', x: medkitPosB.x, z: medkitPosB.z, group: medkitGroupB, target: medkitTargetB, minMedkitCount: 8 },
    { id: 'medkit-f1-s', label: 'Ambil Kotak P3K Tangga Lt. 1', x: medkitPosC.x, z: medkitPosC.z, group: medkitGroupC, target: medkitTargetC, minMedkitCount: 12 },
  ];

  // Main Exit Double Glass-Steel Doors at x = -5.06, z in [0.6, 2.6]
  const mainExitPos = { x: -4.5, z: 1.6 };
  const glassDoorMat = new THREE.MeshStandardMaterial({
    color: 0xaad0e6,
    roughness: 0.14,
    metalness: 0.22,
    transparent: true,
    opacity: 0.45,
  });

  const mainExitLeftPivot = new THREE.Group();
  mainExitLeftPivot.position.set(-5.06, 0, 0.62);
  addBoxMesh(mainExitLeftPivot, 0.07, 2.38, 0.96, glassDoorMat, 0, 1.19, 0.48, false, false);
  addBoxMesh(mainExitLeftPivot, 0.09, 2.38, 0.1, mats.metal, 0, 1.19, 0.05, false, true);
  addBoxMesh(mainExitLeftPivot, 0.09, 2.38, 0.1, mats.metal, 0, 1.19, 0.91, false, true);
  g.add(mainExitLeftPivot);

  const mainExitRightPivot = new THREE.Group();
  mainExitRightPivot.position.set(-5.06, 0, 2.58);
  addBoxMesh(mainExitRightPivot, 0.07, 2.38, 0.96, glassDoorMat, 0, 1.19, -0.48, false, false);
  addBoxMesh(mainExitRightPivot, 0.09, 2.38, 0.1, mats.metal, 0, 1.19, -0.05, false, true);
  addBoxMesh(mainExitRightPivot, 0.09, 2.38, 0.1, mats.metal, 0, 1.19, -0.91, false, true);
  g.add(mainExitRightPivot);

  // Steel jamb & header frame around Main Exit Double Doors for architectural depth
  addBoxMesh(g, 0.34, 2.48, 0.09, mats.metal, -5.06, 1.24, 0.56, false, true);
  addBoxMesh(g, 0.34, 2.48, 0.09, mats.metal, -5.06, 1.24, 2.64, false, true);
  addBoxMesh(g, 0.34, 0.11, 2.18, mats.metal, -5.06, 2.48, 1.6, false, true);

  // Reception Lobby baseboards
  addBoxMesh(g, 10.2, 0.12, 0.04, mats.metal, 0.1, 0.06, -5.39, false, false);
  addBoxMesh(g, 10.2, 0.12, 0.04, mats.metal, 0.1, 0.06, 8.19, false, false);

  const mainExitSignTex = createSignTexture('#009B4D', '#FFFFFF', 'PINTU KELUAR', 'MENUJU TITIK KUMPUL');
  addBoxMesh(g, 0.04, 0.46, 1.41, mats.metal, -4.96, 2.68, 1.6, false, false);
  addBoxMesh(
    g,
    0.08,
    0.4,
    1.35,
    new THREE.MeshStandardMaterial({ map: mainExitSignTex, emissive: 0x009b4d, emissiveMap: mainExitSignTex, emissiveIntensity: 0.85 }),
    -4.92,
    2.68,
    1.6,
    false,
    false,
  );

  const stripMat = createEmissiveStripMat(0xfff0d4, 0xffcf91, 0.72);
  addBoxMesh(g, 4.28, 0.035, 0.3, mats.metal, 0.2, H - 0.015, 1.8, false, false);
  addBoxMesh(g, 4.2, 0.03, 0.2, stripMat, 0.2, H - 0.038, 1.8, false, false);
  addBoxMesh(g, 4.28, 0.035, 0.3, mats.metal, 0.2, H - 0.015, 6.0, false, false);
  addBoxMesh(g, 4.2, 0.03, 0.2, stripMat, 0.2, H - 0.038, 6.0, false, false);

  // Solid Concrete Base under West Stairwell Tower (x in [-9.2, -5.0], z in [3.8, 8.2], y in [0, 3.5])
  addWall(4.4, 3.5, 4.5, mats.wall, -7.1, 1.75, 6.0);
  solidObstacles.push({
    id: 'f1-west-stair-base',
    minX: -9.3,
    maxX: -4.95,
    minZ: 3.7,
    maxZ: 8.3,
    minY: 0,
    maxY: 3.5,
    floor: 'floor1',
  });

  // 2. Full 5-Story Building Exterior Facade (visible from Courtyard looking East)
  const facadeGlassMat = new THREE.MeshStandardMaterial({
    color: 0x162b42,
    roughness: 0.16,
    metalness: 0.45,
    transparent: true,
    opacity: 0.85,
  });
  // Main building spine above West exit (x = -5.18, z in [-6.8, 3.8], y in [3.5, 17.6])
  addBoxMesh(g, 0.34, 14.1, 4.9, mats.wall, -5.18, 10.55, -4.25, false, true);
  addBoxMesh(g, 0.34, 14.1, 1.6, mats.wall, -5.18, 10.55, 3.0, false, true);
  for (let fl = 1; fl <= 4; fl++) {
    const fy = fl * 3.5;
    addBoxMesh(g, 0.36, 1.05, 4.4, mats.wall, -5.18, fy + 0.525, 0.1, false, true);
    addBoxMesh(g, 0.2, 2.35, 4.2, facadeGlassMat, -5.16, fy + 2.22, 0.1, false, false);
  }
  // Rooftop parapet cap
  addBoxMesh(g, 10.6, 0.55, 15.2, mats.wall, 0.1, 17.65, 0.75, false, true);

  // 3. Compact Fenced Exit Apron (x in [-13.4, -4.8], z in [-2.8, 4.9]) focused on Exit -> Titik Kumpul
  const plazaFloor = new THREE.Mesh(ensureUV2(new THREE.PlaneGeometry(8.8, 7.8)), mats.asphalt);
  plazaFloor.rotation.x = -Math.PI / 2;
  plazaFloor.position.set(-9.15, -0.01, 1.0);
  plazaFloor.receiveShadow = true;
  g.add(plazaFloor);

  const fenceRailMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.65 });
  const curbMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.85 });
  const yellowAccentMat = new THREE.MeshStandardMaterial({ color: 0xf5a623, roughness: 0.42 });

  // Low perimeter concrete curbs + safety fence enclosing compact exit yard
  addBoxMesh(g, 8.6, 0.14, 0.24, curbMat, -9.1, 0.07, -2.55, false, true);
  addBoxMesh(g, 0.24, 0.14, 6.4, curbMat, -13.15, 0.07, 0.6, false, true);
  addBoxMesh(g, 4.1, 0.14, 0.24, curbMat, -11.2, 0.07, 3.74, false, true);

  // Fence top/mid rails & posts
  addBoxMesh(g, 8.2, 0.05, 0.05, fenceRailMat, -9.0, 1.02, -2.55, false, false);
  addBoxMesh(g, 8.2, 0.04, 0.04, yellowAccentMat, -9.0, 0.56, -2.55, false, false);
  for (let fx = -13.1; fx <= -5.2; fx += 1.95) {
    addBoxMesh(g, 0.07, 1.08, 0.07, fenceRailMat, fx, 0.54, -2.55, false, false);
  }
  addBoxMesh(g, 0.05, 0.05, 6.3, fenceRailMat, -13.15, 1.02, 0.6, false, false);
  addBoxMesh(g, 0.04, 0.04, 6.3, yellowAccentMat, -13.15, 0.56, 0.6, false, false);
  for (let fz = -2.55; fz <= 3.75; fz += 1.57) {
    addBoxMesh(g, 0.07, 1.08, 0.07, fenceRailMat, -13.15, 0.54, fz, false, false);
  }
  addBoxMesh(g, 3.9, 0.05, 0.05, fenceRailMat, -11.2, 1.02, 3.74, false, false);
  addBoxMesh(g, 3.9, 0.04, 0.04, yellowAccentMat, -11.2, 0.56, 3.74, false, false);
  for (let fx = -13.1; fx <= -9.3; fx += 1.9) {
    addBoxMesh(g, 0.07, 1.08, 0.07, fenceRailMat, fx, 0.54, 3.74, false, false);
  }

  // Only essential building-edge props (zero heavy trees/shrubs/open-world props)
  const makeOutdoorSlot = (
    x: number,
    z: number,
    assetId: string,
    w: number,
    h: number,
    d: number,
    rotY = 0,
    fbColor = 0x475569,
  ): OutdoorAssetSlot => {
    const fg = new THREE.Group();
    fg.position.set(x, 0, z);
    addBoxMesh(fg, w * 0.55, h * 0.65, d * 0.55, new THREE.MeshStandardMaterial({ color: fbColor, roughness: 0.85 }), 0, h * 0.32, 0, false, true);
    g.add(fg);
    return { group: fg, assetId, w, h, d, rotY };
  };
  const treeGroups: OutdoorAssetSlot[] = [];
  const shrubGroups: OutdoorAssetSlot[] = [];
  const outdoorPropGroups: OutdoorAssetSlot[] = [
    makeOutdoorSlot(-6.15, 3.1, 'fire_hydrant', 0.4, 0.82, 0.4, Math.PI / 2, 0xd92d20),
    makeOutdoorSlot(-6.35, -2.02, 'concrete_road_barrier_02', 1.75, 0.82, 0.6, 0.1, 0x6b7280),
    makeOutdoorSlot(-5.38, -3.15, 'exterior_aircon_unit', 0.48, 0.82, 1.05, -Math.PI / 2, 0x94a3b8),
  ];
  solidObstacles.push(
    { id: 'f1-barrier-obs', minX: -7.25, maxX: -5.45, minZ: -2.38, maxZ: -1.68, minY: 0, maxY: 1.0, floor: 'floor1' },
  );

  // Fallen Utility Pole & Live Sparking Wires compactly placed inside Exit Apron
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x45494e, roughness: 0.72, metalness: 0.35 });
  const fallenPoleGroup = new THREE.Group();
  fallenPoleGroup.position.set(-7.35, 0, -1.25);
  fallenPoleGroup.rotation.z = 0.48;
  fallenPoleGroup.rotation.x = 0.42;
  const poleShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 4.6, 10), poleMat);
  poleShaft.position.y = 2.3;
  fallenPoleGroup.add(poleShaft);
  addBoxMesh(fallenPoleGroup, 1.4, 0.1, 0.1, mats.metal, 0, 4.15, 0, false, false);
  g.add(fallenPoleGroup);
  solidObstacles.push({ id: 'f1-pole-solid', minX: -7.75, maxX: -6.95, minZ: -1.65, maxZ: -0.85, minY: 0, maxY: 2.5, floor: 'floor1' });

  // Compact Task: Concrete Safety Barriers around downed live wire (-8.95, 0.55)
  const wireBarrierPos = { x: -8.95, z: 0.55 };
  const wireBarrierGuideRing = new THREE.Mesh(
    new THREE.RingGeometry(0.32, 0.46, 24),
    new THREE.MeshBasicMaterial({ color: 0xf5a623, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }),
  );
  wireBarrierGuideRing.rotation.x = -Math.PI / 2;
  wireBarrierGuideRing.position.set(wireBarrierPos.x, 0.025, wireBarrierPos.z);
  g.add(wireBarrierGuideRing);

  const wireBarrierGroup = new THREE.Group();
  [
    { x: -8.68, z: -0.35, rotY: 1.38 },
    { x: -8.76, z: 0.72, rotY: 1.66 },
  ].forEach(({ x: bx, z: bz, rotY }) => {
    const bSlot = new THREE.Group();
    bSlot.position.set(bx, 0, bz);
    bSlot.rotation.y = rotY;
    addBoxMesh(
      bSlot,
      1.35,
      0.82,
      0.52,
      new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.65 }),
      0,
      0.41,
      0,
      false,
      true,
    );
    wireBarrierGroup.add(bSlot);
  });
  wireBarrierGroup.visible = false;
  g.add(wireBarrierGroup);

  const wireMat = new THREE.MeshBasicMaterial({ color: 0x1e293b });
  const wc1 = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-7.75, 3.3, -0.65),
    new THREE.Vector3(-7.95, 1.1, -0.2),
    new THREE.Vector3(-8.0, 0.28, -0.05),
  ]);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(wc1, 14, 0.025, 6, false), wireMat));

  const wireSparkLight = new THREE.PointLight(0x9be2ff, 4.6, 8.0, 1.7);
  wireSparkLight.position.set(-8.0, 0.65, -0.05);
  g.add(wireSparkLight);

  const W_COUNT = 22;
  const wPos = new Float32Array(W_COUNT * 3);
  const wVel = new Float32Array(W_COUNT * 3);
  for (let i = 0; i < W_COUNT; i++) {
    wPos[i * 3] = -8.0;
    wPos[i * 3 + 1] = 0.35;
    wPos[i * 3 + 2] = -0.05;
    wVel[i * 3] = (Math.random() - 0.5) * 1.9;
    wVel[i * 3 + 1] = 0.8 + Math.random() * 1.9;
    wVel[i * 3 + 2] = (Math.random() - 0.5) * 1.9;
  }
  const wGeo = new THREE.BufferGeometry();
  wGeo.setAttribute('position', new THREE.BufferAttribute(wPos, 3));
  const wPoints = new THREE.Points(
    wGeo,
    new THREE.PointsMaterial({
      color: 0xfff3a1,
      size: 0.11,
      map: particleTex ?? null,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    }),
  );
  g.add(wPoints);
  const wireSparkEmitter: ParticleEmitterRef = {
    points: wPoints,
    positions: wPos,
    velocities: wVel,
    origin: new THREE.Vector3(-8.0, 0.35, -0.05),
  };

  // Titik Kumpul (Assembly Point) Green Ground Pad & Signpost compactly at (-11.1, 0, 1.6)
  const assemblyX = -11.1;
  const assemblyZ = 1.6;
  const assemblyRingMat = new THREE.MeshBasicMaterial({
    map: createAssemblyPadTexture(),
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const assemblyPad = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 3.6), assemblyRingMat);
  assemblyPad.rotation.x = -Math.PI / 2;
  assemblyPad.position.set(assemblyX, 0.02, assemblyZ);
  g.add(assemblyPad);

  const signPost = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 2.5, 10), mats.metal);
  signPost.position.set(assemblyX - 1.55, 1.25, assemblyZ);
  g.add(signPost);
  solidObstacles.push({
    id: 'f1-assembly-post',
    minX: assemblyX - 1.8,
    maxX: assemblyX - 1.3,
    minZ: assemblyZ - 0.28,
    maxZ: assemblyZ + 0.28,
    minY: 0,
    maxY: 2.8,
    floor: 'floor1',
  });

  const tkTex = createSignTexture('#009B4D', '#FFFFFF', 'TITIK KUMPUL', 'AREA AMAN EVAKUASI');
  const tkSign = new THREE.Mesh(
    new THREE.BoxGeometry(0.1, 0.6, 1.48),
    new THREE.MeshStandardMaterial({ map: tkTex, emissive: 0x009b4d, emissiveMap: tkTex, emissiveIntensity: 1.15 }),
  );
  tkSign.position.set(assemblyX - 1.55, 2.45, assemblyZ);
  g.add(tkSign);

  // Compact Walkable Exit Yard bounded directly inside fenced perimeter (no open world)
  const walkableZones: WalkableZone3D[] = [
    { id: 'f1-reception', minX: -5.15, maxX: 5.28, minZ: -5.38, maxZ: 8.18, y: elev },
    { id: 'f1-exit-door', minX: -5.7, maxX: -4.2, minZ: 0.45, maxZ: 2.75, y: elev },
    { id: 'f1-plaza-north', minX: -12.85, maxX: -4.4, minZ: -2.3, maxZ: 3.62, y: elev },
  ];

  solidObstacles.push(
    { id: 'f1-wall-n', minX: -5.26, maxX: 5.46, minZ: -5.68, maxZ: -5.38, minY: elev, maxY: elev + H, floor: 'floor1' },
    { id: 'f1-wall-s', minX: -5.26, maxX: 5.46, minZ: 8.18, maxZ: 8.46, minY: elev, maxY: elev + H, floor: 'floor1' },
    { id: 'f1-wall-e-n', minX: 5.18, maxX: 5.46, minZ: -5.55, maxZ: 1.4, minY: elev, maxY: elev + H, floor: 'floor1' },
    { id: 'f1-wall-e-m', minX: 5.18, maxX: 5.46, minZ: 3.2, maxZ: 6.28, minY: elev, maxY: elev + H, floor: 'floor1' },
    { id: 'f1-wall-w-n', minX: -5.28, maxX: -4.96, minZ: -5.55, maxZ: 0.58, minY: elev, maxY: elev + H, floor: 'floor1' },
    { id: 'f1-wall-w-s', minX: -5.28, maxX: -4.96, minZ: 2.62, maxZ: 8.35, minY: elev, maxY: elev + H, floor: 'floor1' },
  );

  // Floor 1 Large Red Emergency Backpack (Tas Siaga Merah) beside Reception Desk (safe south edge)
  const goBagPos = { x: -0.1, z: 3.65 };
  const goBagGroup = new THREE.Group();
  goBagGroup.position.set(goBagPos.x, 0, goBagPos.z);
  goBagGroup.rotation.y = 0.35;
  const packRedMat = new THREE.MeshStandardMaterial({ color: 0xc81e1e, roughness: 0.78, metalness: 0.04 });
  const packDarkRedMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.84, metalness: 0.04 });
  const strapMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.88, metalness: 0.05 });
  const reflectMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    emissive: 0x64748b,
    emissiveIntensity: 0.28,
    roughness: 0.28,
    metalness: 0.45,
  });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 });
  const zipMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.75 });
  // Reinforced bottom base pad
  addBoxMesh(goBagGroup, 0.44, 0.05, 0.26, strapMat, 0, 0.025, 0, false, true);
  // Main tall upright backpack body + rounded dome top
  addBoxMesh(goBagGroup, 0.42, 0.54, 0.24, packRedMat, 0, 0.32, 0, false, true);
  const topDome = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.12, 0.42, 12, 1, false, 0, Math.PI),
    packRedMat,
  );
  topDome.rotation.z = Math.PI / 2;
  topDome.rotation.y = Math.PI / 2;
  topDome.scale.set(1, 1, 0.88);
  topDome.position.set(0, 0.59, 0);
  goBagGroup.add(topDome);
  // Slightly darker back panel facing -Z
  addBoxMesh(goBagGroup, 0.4, 0.52, 0.04, strapMat, 0, 0.31, -0.12, false, false);
  // Top haul grab handle
  const bagHandle = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.014, 6, 12, Math.PI), strapMat);
  bagHandle.position.set(0, 0.69, -0.02);
  goBagGroup.add(bagHandle);
  // Large front zippered compartment pouch (+Z face)
  addBoxMesh(goBagGroup, 0.34, 0.34, 0.08, packDarkRedMat, 0, 0.26, 0.14, false, true);
  // Zipper tracks
  addBoxMesh(goBagGroup, 0.34, 0.014, 0.015, zipMat, 0, 0.42, 0.18, false, false);
  addBoxMesh(goBagGroup, 0.38, 0.014, 0.015, zipMat, 0, 0.54, 0.12, false, false);
  // Reflective high-visibility safety strip
  addBoxMesh(goBagGroup, 0.35, 0.04, 0.012, reflectMat, 0, 0.14, 0.182, false, false);
  // Bold white emergency first-aid cross emblem on front pouch
  addBoxMesh(goBagGroup, 0.11, 0.032, 0.012, whiteMat, 0, 0.31, 0.182, false, false);
  addBoxMesh(goBagGroup, 0.032, 0.11, 0.012, whiteMat, 0, 0.31, 0.182, false, false);
  // Side mesh pockets + water bottle peeking out right pocket
  addBoxMesh(goBagGroup, 0.05, 0.24, 0.18, strapMat, -0.225, 0.22, 0.01, false, false);
  addBoxMesh(goBagGroup, 0.05, 0.24, 0.18, strapMat, 0.225, 0.22, 0.01, false, false);
  const bottleMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.036, 0.036, 0.18, 10),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.22, metalness: 0.1, transparent: true, opacity: 0.85 }),
  );
  bottleMesh.position.set(0.24, 0.34, 0.01);
  goBagGroup.add(bottleMesh);
  // Two padded curved shoulder straps on back (-Z face)
  for (const sx of [-0.11, 0.11]) {
    addBoxMesh(goBagGroup, 0.065, 0.44, 0.035, packDarkRedMat, sx, 0.36, -0.155, false, false);
    addBoxMesh(goBagGroup, 0.05, 0.14, 0.02, strapMat, sx, 0.14, -0.15, false, false);
  }
  addBoxMesh(goBagGroup, 0.24, 0.028, 0.025, strapMat, 0, 0.38, -0.17, false, false);
  g.add(goBagGroup);

  // Shattered glass hazard inside Lobby approaching Main Exit (walkable detour around north/south)
  const lobbyGlassZone: AxisBox = {
    id: 'f1-lobby-glass',
    minX: -4.15,
    maxX: -2.45,
    minZ: 0.65,
    maxZ: 2.55,
    floor: 'floor1',
  };
  const lobbyGlassFan = buildRealisticGlassShardFan(-3.25, 0.85, 1.45, 1.55, 34, 1109);
  g.add(lobbyGlassFan);

  const damageLayer = attachFloorDamageLayer(g, mats.rubble, [
    { minTier: 1, x: 1.5, y: 1.6, z: 8.17, w: 2.0, h: 2.1, rotY: Math.PI },
    { minTier: 2, x: -2.2, y: 1.6, z: -5.37, w: 2.2, h: 2.2, rotY: 0 },
    { minTier: 3, x: -4.95, y: 1.55, z: -2.4, w: 2.4, h: 2.35, rotY: Math.PI / 2 },
    { minTier: 4, x: -0.8, y: 1.48, z: 8.17, w: 2.4, h: 2.15, rotY: Math.PI, rubbleAt: { rx: -0.8, rz: 7.6, seed: 1121 } },
  ]);

  // Exterior Courtyard Damage Overlays (scaled by magnitude via damageLayer!)
  const extCrackMat2 = new THREE.MeshBasicMaterial({
    map: createWallCrackTexture('diagonal', 1171),
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const extCrack2 = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.9), extCrackMat2);
  extCrack2.rotation.x = -Math.PI / 2;
  extCrack2.rotation.z = 0.25;
  extCrack2.position.set(-7.6, 0.018, 2.35);
  extCrack2.visible = false;
  damageLayer.root.add(extCrack2);
  damageLayer.wallOverlays.push({ mesh: extCrack2, minTier: 2 });

  const extRubble3 = buildRealisticLowRubbleMound(0.95, 1.35, mats.rubble, 1177);
  extRubble3.position.set(-5.8, 0, -1.65);
  extRubble3.visible = false;
  damageLayer.root.add(extRubble3);
  damageLayer.wallOverlays.push({ mesh: extRubble3, minTier: 3 });

  const extCrack4 = new THREE.Mesh(
    new THREE.PlaneGeometry(3.8, 2.4),
    new THREE.MeshBasicMaterial({
      map: createWallCrackTexture('x_crack', 1189),
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );
  extCrack4.rotation.x = -Math.PI / 2;
  extCrack4.rotation.z = -0.18;
  extCrack4.position.set(-9.1, 0.02, -0.7);
  extCrack4.visible = false;
  damageLayer.root.add(extCrack4);
  damageLayer.wallOverlays.push({ mesh: extCrack4, minTier: 4 });

  const extRubble4 = buildRealisticLowRubbleMound(1.1, 1.7, mats.rubble, 1193);
  extRubble4.position.set(-5.9, 0, 3.1);
  extRubble4.visible = false;
  damageLayer.root.add(extRubble4);
  damageLayer.wallOverlays.push({ mesh: extRubble4, minTier: 4 });

  const ceilingTiles = buildCeilingTileSet(
    g,
    [
      [2.6, 6.2], [0.2, 5.8], [-2.8, 5.5],
      [2.2, 1.8], [-0.4, 1.4], [-2.7, 1.2],
      [1.4, -1.5], [-2.2, -1.2],
    ],
    H,
    mats.ceiling,
    1,
  );
  const variantRubbleGroup = buildRealisticLowRubbleMound(0.95, 0.8, mats.rubble, 1109);
  variantRubbleGroup.position.set(1.2, 0, 6.6);
  g.add(variantRubbleGroup);

  return {
    floor1Group,
    spawnPos: { x: 4.4, z: 7.1, yaw: Math.PI / 2 },
    walkableZones,
    solidObstacles,
    occluders,
    doorReleasePos,
    doorReleaseBoxGroup,
    doorReleaseLedMesh,
    doorReleaseLever,
    doorReleaseLedMat,
    goBagPos,
    goBagGroup,
    lobbyGlassZone,
    mainExitPos,
    mainExitLeftPivot,
    mainExitRightPivot,
    mainExitDoorLineX: -5.0,
    medkitPos,
    medkitGroup,
    medkitTarget,
    medkitStations,
    wireBarrierPos,
    wireBarrierGroup,
    wireBarrierGuideRing,
    treeGroups,
    shrubGroups,
    outdoorPropGroups,
    fallenPoleGroup,
    receptionDeskGroup,
    npc5Spawn: { x: 1.2, z: 5.4 },
    electricWireZone: { id: 'f1-live-wire', minX: -8.65, maxX: -7.25, minZ: -1.0, maxZ: 0.7, floor: 'floor1' },
    facadeDangerZone: { id: 'f1-facade-danger', minX: -6.1, maxX: -4.9, minZ: -2.3, maxZ: 3.62, floor: 'floor1' },
    assemblyZone: { x: assemblyX, z: assemblyZ, radius: 2.1 },
    wireSparkLight,
    wireSparkEmitter,
    assemblyRingMat,
    damageLayer,
    ceilingTiles,
    variantRubbleGroup,
    applyTaskLayout: (slots: {
      floor1DoorRelease: { x: number; z: number };
      floor1GoBag: { x: number; z: number; rotY?: number };
      floor1WireBarrier: { x: number; z: number; rotY?: number };
    }) => {
      const rz = slots.floor1DoorRelease.z;
      doorReleasePos.z = rz;
      for (const obj of [
        doorReleaseConduit,
        doorReleaseBoxGroup,
        doorReleaseLedMesh,
        doorReleaseLever,
      ]) {
        obj.position.z = rz;
        obj.updateMatrix();
        obj.updateMatrixWorld(true);
      }
      const rObs = solidObstacles.find((o) => o.id === 'f1-door-release-box');
      if (rObs) {
        rObs.minZ = rz - 0.37;
        rObs.maxZ = rz + 0.37;
      }

      goBagPos.x = slots.floor1GoBag.x;
      goBagPos.z = slots.floor1GoBag.z;
      goBagGroup.position.set(slots.floor1GoBag.x, 0, slots.floor1GoBag.z);
      goBagGroup.rotation.y = slots.floor1GoBag.rotY ?? 0.35;
      goBagGroup.updateMatrix();
      goBagGroup.updateMatrixWorld(true);

      const wx = slots.floor1WireBarrier.x;
      const wz = slots.floor1WireBarrier.z;
      wireBarrierPos.x = wx;
      wireBarrierPos.z = wz;
      wireBarrierGuideRing.position.set(wx, 0.025, wz);
      wireBarrierGuideRing.updateMatrix();
      wireBarrierGuideRing.updateMatrixWorld(true);
      const dx = wx - -8.95;
      const dz = wz - 0.55;
      wireBarrierGroup.position.set(dx, 0, dz);
      wireBarrierGroup.updateMatrix();
      wireBarrierGroup.updateMatrixWorld(true);
    },
  };
}
