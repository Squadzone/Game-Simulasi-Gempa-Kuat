import * as THREE from 'three';
import type { AxisBox, RunVariation, ShelterZone, WalkableZone3D } from './earthquakeEngine';
import type { CeilingTileItem, OfficeMaterials } from './sceneBuilders';
import type { SchoolTaskSlots } from './runLayout';
import {
  ensureUV2,
  fitModelToBox,
  loadPolyHavenInstancedParts,
  loadPolyHavenModel,
} from '../utils/polyHavenLoader';
import {
  buildRealisticCollapsedShelf,
  buildRealisticGlassShardFan,
  buildRealisticLowRubbleMound,
  buildRealisticSaggingCeilingGrid,
  createDamageLayer,
  createGlassCrackTexture,
  createWallCrackTexture,
  type BuildingDamageLayer,
  type DynamicScatterProp,
} from './quakeDamageSystem';
import { buildCeilingTileSet, buildMedkitGroup } from './sceneBuilders';

export interface SchoolClassroomDef {
  id: string;
  label: string;
  row: 'north' | 'south';
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  centerX: number;
  centerZ: number;
}

/**
 * Real-world Indonesian School (Permendiknas 24/2007 standard):
 * - 4 classrooms along X per row (7.0m width each, total 28.0m building length from x = -5.5 to 22.5).
 * - Room depth 8.0m (North z in [-9.8, -1.8], South z in [1.8, 9.8], 56 m² per classroom).
 * - Room height 3.35m matching 5-story building proportions.
 * - Central corridor selasar 3.6m wide (z in [-1.8, 1.8]).
 * - Acoustically & structurally independent classrooms: solid permanent partition walls (no inter-room connecting doors).
 */
export const SCHOOL_CLASSROOMS: readonly SchoolClassroomDef[] = [
  { id: 'kelas-1', label: 'Kelas 1', row: 'north', minX: 15.5, maxX: 22.5, minZ: -9.8, maxZ: -1.8, centerX: 19.0, centerZ: -5.8 },
  { id: 'kelas-2', label: 'Kelas 2', row: 'north', minX: 8.5, maxX: 15.5, minZ: -9.8, maxZ: -1.8, centerX: 12.0, centerZ: -5.8 },
  { id: 'kelas-3', label: 'Kelas 3', row: 'north', minX: 1.5, maxX: 8.5, minZ: -9.8, maxZ: -1.8, centerX: 5.0, centerZ: -5.8 },
  { id: 'kelas-4', label: 'Kelas 4 · Lab', row: 'north', minX: -5.5, maxX: 1.5, minZ: -9.8, maxZ: -1.8, centerX: -2.0, centerZ: -5.8 },
  { id: 'kelas-5', label: 'Kelas 5', row: 'south', minX: 15.5, maxX: 22.5, minZ: 1.8, maxZ: 9.8, centerX: 19.0, centerZ: 5.8 },
  { id: 'kelas-6', label: 'Kelas 6 · UKS', row: 'south', minX: 8.5, maxX: 15.5, minZ: 1.8, maxZ: 9.8, centerX: 12.0, centerZ: 5.8 },
  { id: 'kelas-7', label: 'Kelas 7', row: 'south', minX: 1.5, maxX: 8.5, minZ: 1.8, maxZ: 9.8, centerX: 5.0, centerZ: 5.8 },
  { id: 'kelas-8', label: 'Kelas 8', row: 'south', minX: -5.5, maxX: 1.5, minZ: 1.8, maxZ: 9.8, centerX: -2.0, centerZ: 5.8 },
];

export interface SchoolMedkitStation {
  id: string;
  label: string;
  x: number;
  z: number;
  group: THREE.Group;
  target: THREE.Group;
  minMedkitCount: number;
}

export interface SchoolSceneObjects {
  schoolGroup: THREE.Group;
  shelters: ShelterZone[];
  dangerZones: AxisBox[];
  glassZone: AxisBox;
  lowCeilingZone: AxisBox;
  solidObstacles: AxisBox[];
  walkableZones: WalkableZone3D[];
  occluders: THREE.Object3D[];
  spawnPos: { x: number; z: number; yaw: number };
  windowZonePos: { x: number; z: number };
  doorBreachPos: { x: number; z: number };
  doorPivot: THREE.Group;
  doorLineZ: number;
  powerPanelPos: { x: number; z: number };
  powerBoxGroup: THREE.Group;
  powerHandle: THREE.Group;
  powerLedMat: THREE.MeshStandardMaterial;
  alarmPos: { x: number; z: number };
  alarmGroup: THREE.Group;
  alarmHandle: THREE.Group;
  alarmLedMat: THREE.MeshStandardMaterial;
  uksBagPos: { x: number; z: number };
  uksBagGroup: THREE.Group;
  medkitStations: SchoolMedkitStation[];
  dynamicProps: DynamicScatterProp[];
  swayingLamps: Array<{ pivot: THREE.Group; angleX: number; angleZ: number; velX: number; velZ: number }>;
  tiltingWalls: THREE.Object3D[];
  yardLampPivot: THREE.Group;
  damageLayer: BuildingDamageLayer;
  ceilingTiles: CeilingTileItem[];
  applyRunVariant: (variant: RunVariation) => void;
  applyTaskLayout: (slots: SchoolTaskSlots) => void;
  mainExitPos: { x: number; z: number };
  mainExitDoorLineX: number;
  mainExitLeftPivot: THREE.Group;
  mainExitRightPivot: THREE.Group;
  assemblyZone: { x: number; z: number; radius: number };
  shelterDecalMats: THREE.MeshBasicMaterial[];
  classmateSpawns: {
    npc1: { x: number; z: number };
    npc2: { x: number; z: number };
    npc3: { x: number; z: number };
    npc4: { x: number; z: number };
    npc5: { x: number; z: number };
    npc6: { x: number; z: number };
  };
  loadSchoolAssets: (
    allowShadows: boolean,
    isDisposed: () => boolean,
    enqueueTextures: (root: THREE.Object3D) => void,
    onQueued: () => void,
    onSettled: () => void,
  ) => void;
  clearAssetTimers: () => void;
}

const SCHOOL_HEIGHT = 3.35;

function makeSignTex(
  bg: string,
  fg: string,
  line1: string,
  line2?: string,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 192);
  ctx.strokeStyle = fg;
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, 492, 172);
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (line2) {
    ctx.font = 'bold 44px sans-serif';
    ctx.fillText(line1, 256, 70);
    ctx.font = '600 28px sans-serif';
    ctx.fillText(line2, 256, 128);
  } else {
    ctx.font = 'bold 54px sans-serif';
    ctx.fillText(line1, 256, 96);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeChalkboardTex(roomLabel: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#183f2e';
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = '#7c5338';
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, 498, 242);
  ctx.fillStyle = 'rgba(241, 245, 249, 0.86)';
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(roomLabel.toUpperCase(), 256, 72);
  ctx.font = '24px sans-serif';
  ctx.fillStyle = 'rgba(226, 232, 240, 0.78)';
  ctx.fillText('Siaga Gempa: Merunduk & Lindungi Kepala', 256, 132);
  ctx.fillText('Rute Aman -> Koridor -> Lapangan Sekolah', 256, 178);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeSchoolAssemblyPadTex(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 512);
  ctx.fillStyle = 'rgba(0, 155, 77, 0.28)';
  ctx.beginPath();
  ctx.arc(256, 256, 234, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#22c55e';
  ctx.lineWidth = 18;
  ctx.beginPath();
  ctx.arc(256, 256, 224, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.font = 'bold 54px sans-serif';
  ctx.fillText('TITIK KUMPUL', 256, 238);
  ctx.font = 'bold 34px sans-serif';
  ctx.fillStyle = '#bbf7d0';
  ctx.fillText('SEKOLAH AMAN', 256, 294);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeStaticInstancedBox(
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  transforms: Array<{ x: number; y: number; z: number; rotY?: number }>,
): THREE.InstancedMesh {
  const geo = ensureUV2(new THREE.BoxGeometry(w, h, d));
  const inst = new THREE.InstancedMesh(geo, mat, transforms.length);
  const dummy = new THREE.Object3D();
  transforms.forEach((t, i) => {
    dummy.position.set(t.x, t.y + h * 0.5, t.z);
    dummy.rotation.set(0, t.rotY ?? 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
  });
  inst.instanceMatrix.needsUpdate = true;
  inst.matrixAutoUpdate = false;
  inst.updateMatrix();
  return inst;
}

/**
 * Builds the 1-story School Building with 8 Classrooms + Central Corridor + Fenced Titik Kumpul.
 * Matches 5-story building scale and Indonesian Permendiknas 24/2007 standard (7x8m classrooms, 1.04m doors, 3.6m corridor).
 */
export function buildSchoolScene(
  scene: THREE.Scene,
  mats: OfficeMaterials,
): SchoolSceneObjects {
  const schoolGroup = new THREE.Group();
  schoolGroup.visible = false;
  scene.add(schoolGroup);

  const solidObstacles: AxisBox[] = [];
  const walkableZones: WalkableZone3D[] = [];
  const shelters: ShelterZone[] = [];
  const dangerZones: AxisBox[] = [];
  const occluders: THREE.Object3D[] = [];
  const shelterDecalMats: THREE.MeshBasicMaterial[] = [];

  const wallColorMat = new THREE.MeshStandardMaterial({
    color: 0xf4efe6,
    map: mats.wall.map,
    roughness: 0.88,
    metalness: 0.02,
  });
  const dadoMat = new THREE.MeshStandardMaterial({ color: 0x3b6998, roughness: 0.78 });
  const schoolFloorMat = new THREE.MeshStandardMaterial({
    color: 0xe6dfd2,
    map: mats.floor.map,
    roughness: 0.75,
    metalness: 0.05,
  });
  const corridorFloorMat = new THREE.MeshStandardMaterial({
    color: 0xd5dee8,
    map: mats.floor.map,
    roughness: 0.72,
    metalness: 0.05,
  });
  const glassWinMat = new THREE.MeshStandardMaterial({
    color: 0x9bd0ec,
    roughness: 0.14,
    metalness: 0.18,
    transparent: true,
    opacity: 0.42,
  });
  const stripEmissiveMat = new THREE.MeshStandardMaterial({
    color: 0xfff8e7,
    emissive: 0xffe4b5,
    emissiveIntensity: 0.85,
    roughness: 0.3,
  });

  const addStructWall = (
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    isOccluder = true,
  ): THREE.Mesh => {
    const m = new THREE.Mesh(ensureUV2(new THREE.BoxGeometry(w, h, d)), mat);
    m.position.set(x, y, z);
    m.matrixAutoUpdate = false;
    m.updateMatrix();
    schoolGroup.add(m);
    if (isOccluder) occluders.push(m);
    return m;
  };

  // 1. Continuous Floor Slab & Roof Ceiling (x in [-5.5, 22.5], z in [-9.8, 9.8])
  // Building spans X = 28.0m (center 8.5), Z = 19.6m (center 0)
  const mainFloor = new THREE.Mesh(ensureUV2(new THREE.PlaneGeometry(28.4, 19.8)), schoolFloorMat);
  mainFloor.rotation.x = -Math.PI / 2;
  mainFloor.position.set(8.5, 0.0, 0.0);
  mainFloor.matrixAutoUpdate = false;
  mainFloor.updateMatrix();
  schoolGroup.add(mainFloor);

  // Central corridor floor strip (z in [-1.8, 1.8], width 3.6m)
  const corridorStrip = new THREE.Mesh(ensureUV2(new THREE.PlaneGeometry(28.2, 3.6)), corridorFloorMat);
  corridorStrip.rotation.x = -Math.PI / 2;
  corridorStrip.position.set(8.5, 0.004, 0.0);
  corridorStrip.matrixAutoUpdate = false;
  corridorStrip.updateMatrix();
  schoolGroup.add(corridorStrip);

  const schoolCeilingMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    map: mats.ceiling.map,
    roughness: 0.92,
    metalness: 0.02,
  });
  addStructWall(28.6, 0.16, 20.0, schoolCeilingMat, 8.5, SCHOOL_HEIGHT + 0.08, 0.0, false);

  // Exterior perimeter walls:
  // North exterior wall (z = -9.8) & South exterior wall (z = +9.8) with window bands
  addStructWall(28.4, 1.05, 0.24, dadoMat, 8.5, 0.525, -9.85);
  addStructWall(28.4, 0.95, 0.24, wallColorMat, 8.5, 2.875, -9.85);
  addStructWall(28.4, 1.35, 0.08, glassWinMat, 8.5, 1.725, -9.85, false);

  addStructWall(28.4, 1.05, 0.24, dadoMat, 8.5, 0.525, 9.85);
  addStructWall(28.4, 0.95, 0.24, wallColorMat, 8.5, 2.875, 9.85);
  addStructWall(28.4, 1.35, 0.08, glassWinMat, 8.5, 1.725, 9.85, false);

  // East exterior wall (x = 22.5)
  addStructWall(0.24, SCHOOL_HEIGHT, 19.8, wallColorMat, 22.56, SCHOOL_HEIGHT * 0.5, 0.0);

  // West exterior wall (x = -5.5), open at center z in [-1.0, 1.0] for Main Double Exit Doors (2.00m opening matching Floor 1!)
  addStructWall(0.24, SCHOOL_HEIGHT, 8.85, wallColorMat, -5.56, SCHOOL_HEIGHT * 0.5, -5.425);
  addStructWall(0.24, SCHOOL_HEIGHT, 8.85, wallColorMat, -5.56, SCHOOL_HEIGHT * 0.5, 5.425);
  addStructWall(0.24, 0.87, 2.05, wallColorMat, -5.56, SCHOOL_HEIGHT - 0.435, 0.0);

  solidObstacles.push(
    { id: 'sch-ext-n', minX: -5.7, maxX: 22.7, minZ: -10.0, maxZ: -9.72, minY: 0, maxY: SCHOOL_HEIGHT },
    { id: 'sch-ext-s', minX: -5.7, maxX: 22.7, minZ: 9.72, maxZ: 10.0, minY: 0, maxY: SCHOOL_HEIGHT },
    { id: 'sch-ext-e', minX: 22.42, maxX: 22.75, minZ: -9.95, maxZ: 9.95, minY: 0, maxY: SCHOOL_HEIGHT },
    { id: 'sch-ext-w-n', minX: -5.72, maxX: -5.42, minZ: -9.95, maxZ: -1.0, minY: 0, maxY: SCHOOL_HEIGHT },
    { id: 'sch-ext-w-s', minX: -5.72, maxX: -5.42, minZ: 1.0, maxZ: 9.95, minY: 0, maxY: SCHOOL_HEIGHT },
  );

  // Shared subtle metal & threshold materials for school doors
  const doorHingeMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.78 });
  const corridorThresholdMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.75,
  });
  const doorLatchTransforms: Array<{ x: number; y: number; z: number; rotY: number }> = [];
  const fallbackLatchMeshes: THREE.Object3D[] = [];

  /**
   * Creates a single door leaf with dimensions matching 5-story building:
   * Width: 1.04m, Height: 2.28m, Thickness: 0.06m.
   */
  const createDoorLeaf = (
    length: number,
    axis: 'x' | 'z',
    sign: 1 | -1,
  ): { group: THREE.Group; latchLocal: THREE.Vector3; fallbackLatch: THREE.Mesh } => {
    const g = new THREE.Group();
    const h = 2.28;
    const thick = 0.06;
    const mid = sign * (length * 0.5);
    const leafGeo = ensureUV2(
      axis === 'x' ? new THREE.BoxGeometry(length, h, thick) : new THREE.BoxGeometry(thick, h, length),
    );
    const leaf = new THREE.Mesh(leafGeo, mats.wood);
    leaf.position.set(axis === 'x' ? mid : 0, h * 0.5, axis === 'z' ? mid : 0);
    g.add(leaf);

    // Subtle dark metal kickplate & recessed upper viewing window
    const kickGeo =
      axis === 'x'
        ? new THREE.BoxGeometry(length - 0.1, 0.2, thick + 0.012)
        : new THREE.BoxGeometry(thick + 0.012, 0.2, length - 0.1);
    const kick = new THREE.Mesh(kickGeo, doorHingeMat);
    kick.position.set(axis === 'x' ? mid : 0, 0.12, axis === 'z' ? mid : 0);
    g.add(kick);

    const winOff = sign * (length * 0.55);
    const winGeo =
      axis === 'x'
        ? new THREE.BoxGeometry(0.38, 0.68, thick + 0.016)
        : new THREE.BoxGeometry(thick + 0.016, 0.68, 0.38);
    const win = new THREE.Mesh(winGeo, glassWinMat);
    win.position.set(axis === 'x' ? winOff : 0, 1.5, axis === 'z' ? winOff : 0);
    g.add(win);

    // Two hinges near the jamb edge
    for (const hy of [0.44, 1.84]) {
      const hGeo =
        axis === 'x'
          ? new THREE.BoxGeometry(0.045, 0.12, thick + 0.02)
          : new THREE.BoxGeometry(thick + 0.02, 0.12, 0.045);
      const hinge = new THREE.Mesh(hGeo, doorHingeMat);
      const hOff = sign * 0.025;
      hinge.position.set(axis === 'x' ? hOff : 0, hy, axis === 'z' ? hOff : 0);
      g.add(hinge);
    }

    // Fallback handle/latch bar replaced once Poly Haven gate_latch_01 finishes loading
    const latchOff = sign * Math.max(0.16, length - 0.16);
    const latchGeo =
      axis === 'x'
        ? new THREE.BoxGeometry(0.12, 0.07, thick + 0.08)
        : new THREE.BoxGeometry(thick + 0.08, 0.07, 0.12);
    const fallbackLatch = new THREE.Mesh(latchGeo, doorHingeMat);
    fallbackLatch.position.set(axis === 'x' ? latchOff : 0, 1.0, axis === 'z' ? latchOff : 0);
    g.add(fallbackLatch);

    const latchLocal = new THREE.Vector3(
      axis === 'x' ? latchOff : 0,
      1.0,
      axis === 'z' ? latchOff : 0,
    );
    return { group: g, latchLocal, fallbackLatch };
  };

  // 2. SOLID PERMANENT PARTITION WALLS BETWEEN CLASSROOMS (NO CONNECTING DOORS!)
  // Separators at X = 1.5, 8.5, 15.5
  const colDividers = [1.5, 8.5, 15.5];
  for (const dx of colDividers) {
    // North classroom divider: continuous solid wall from z = -9.8 to -1.8 (depth 8.0m)
    addStructWall(0.22, SCHOOL_HEIGHT, 8.0, wallColorMat, dx, SCHOOL_HEIGHT * 0.5, -5.8);
    solidObstacles.push({
      id: `sch-n-div-${dx}`,
      minX: dx - 0.11,
      maxX: dx + 0.11,
      minZ: -9.85,
      maxZ: -1.75,
      minY: 0,
      maxY: SCHOOL_HEIGHT,
    });

    // South classroom divider: continuous solid wall from z = 1.8 to 9.8 (depth 8.0m)
    addStructWall(0.22, SCHOOL_HEIGHT, 8.0, wallColorMat, dx, SCHOOL_HEIGHT * 0.5, 5.8);
    solidObstacles.push({
      id: `sch-s-div-${dx}`,
      minX: dx - 0.11,
      maxX: dx + 0.11,
      minZ: 1.75,
      maxZ: 9.85,
      minY: 0,
      maxY: SCHOOL_HEIGHT,
    });
  }

  // 3. Corridor walls along z = -1.8 (North row) & z = +1.8 (South row) with 1.20m doorway opening into each classroom!
  // Door dimensions matching 5-story building: doorW = 1.20m, clear opening 1.04m between 0.08m jambs, header at 2.38m.
  const DOOR_OPENING_W = 1.20;
  const DOOR_LEAF_W = 1.04;
  const DOOR_FRAME_H = 2.38;

  for (const room of SCHOOL_CLASSROOMS) {
    const wallZ = room.row === 'north' ? -1.8 : 1.8;
    const doorMinX = room.centerX - DOOR_OPENING_W * 0.5; // centerX - 0.60
    const doorMaxX = room.centerX + DOOR_OPENING_W * 0.5; // centerX + 0.60
    const leftLen = doorMinX - room.minX; // 3.5 - 0.6 = 2.9m
    const rightLen = room.maxX - doorMaxX; // 3.5 - 0.6 = 2.9m

    // Solid wall left and right of doorway
    addStructWall(leftLen, SCHOOL_HEIGHT, 0.22, wallColorMat, room.minX + leftLen * 0.5, SCHOOL_HEIGHT * 0.5, wallZ);
    addStructWall(rightLen, SCHOOL_HEIGHT, 0.22, wallColorMat, doorMaxX + rightLen * 0.5, SCHOOL_HEIGHT * 0.5, wallZ);
    // Wall lintel above doorway
    addStructWall(DOOR_OPENING_W, SCHOOL_HEIGHT - DOOR_FRAME_H, 0.22, wallColorMat, room.centerX, DOOR_FRAME_H + (SCHOOL_HEIGHT - DOOR_FRAME_H) * 0.5, wallZ);

    // Door frame jambs (Poly Haven wood_table_worn via mats.wood)
    addStructWall(0.08, DOOR_FRAME_H, 0.26, mats.wood, doorMinX + 0.04, DOOR_FRAME_H * 0.5, wallZ, false);
    addStructWall(0.08, DOOR_FRAME_H, 0.26, mats.wood, doorMaxX - 0.04, DOOR_FRAME_H * 0.5, wallZ, false);
    addStructWall(DOOR_OPENING_W, 0.08, 0.26, mats.wood, room.centerX, DOOR_FRAME_H - 0.04, wallZ, false);

    // Subtle stone threshold strip
    const cThresh = new THREE.Mesh(new THREE.BoxGeometry(DOOR_LEAF_W, 0.016, 0.26), corridorThresholdMat);
    cThresh.position.set(room.centerX, 0.008, wallZ);
    cThresh.matrixAutoUpdate = false;
    cThresh.updateMatrix();
    schoolGroup.add(cThresh);

    // Classroom door leaves swing OUTWARD into corridor (or resting along corridor wall)
    if (room.id !== 'kelas-1') {
      const { group: openCorridorLeaf, latchLocal, fallbackLatch } = createDoorLeaf(DOOR_LEAF_W, 'x', 1);
      // Hinge at doorMinX + 0.06
      openCorridorLeaf.position.set(doorMinX + 0.06, 0, wallZ);
      openCorridorLeaf.rotation.y = room.row === 'north' ? -Math.PI * 0.46 : Math.PI * 0.46;
      openCorridorLeaf.updateMatrixWorld(true);
      const worldLatch = latchLocal.clone().applyMatrix4(openCorridorLeaf.matrixWorld);
      doorLatchTransforms.push({
        x: worldLatch.x,
        y: worldLatch.y,
        z: worldLatch.z,
        rotY: openCorridorLeaf.rotation.y,
      });
      fallbackLatchMeshes.push(fallbackLatch);
      openCorridorLeaf.traverse((o) => {
        o.matrixAutoUpdate = false;
        o.updateMatrix();
      });
      schoolGroup.add(openCorridorLeaf);
    }

    // Proportional classroom sign plaque (matching 5-story proportion 0.76m x 0.24m)
    const plaqueTex = makeSignTex('#003A70', '#FFFFFF', room.label.toUpperCase());
    const plaque = new THREE.Mesh(
      new THREE.BoxGeometry(0.85, 0.24, 0.03),
      new THREE.MeshStandardMaterial({ map: plaqueTex, roughness: 0.45 }),
    );
    plaque.position.set(room.centerX, 2.62, wallZ + (room.row === 'north' ? 0.12 : -0.12));
    plaque.matrixAutoUpdate = false;
    plaque.updateMatrix();
    schoolGroup.add(plaque);

    solidObstacles.push(
      { id: `sch-cwall-l-${room.id}`, minX: room.minX, maxX: doorMinX, minZ: wallZ - 0.12, maxZ: wallZ + 0.12, minY: 0, maxY: SCHOOL_HEIGHT },
      { id: `sch-cwall-r-${room.id}`, minX: doorMaxX, maxX: room.maxX, minZ: wallZ - 0.12, maxZ: wallZ + 0.12, minY: 0, maxY: SCHOOL_HEIGHT },
    );

    // Walkable interior of classroom + doorway connector
    walkableZones.push({
      id: `sch-room-${room.id}`,
      minX: room.minX + 0.14,
      maxX: room.maxX - 0.14,
      minZ: room.minZ + 0.14,
      maxZ: room.maxZ - 0.14,
      y: 0,
    });
    walkableZones.push({
      id: `sch-cdoor-${room.id}`,
      minX: doorMinX + 0.08,
      maxX: doorMaxX - 0.08,
      minZ: wallZ - 0.45,
      maxZ: wallZ + 0.45,
      y: 0,
    });
  }

  // Central Corridor Walkable Zone + West Main Exit Doorway + Courtyard
  walkableZones.push(
    { id: 'sch-corridor', minX: -5.45, maxX: 22.4, minZ: -1.72, maxZ: 1.72, y: 0 },
    { id: 'sch-main-door-gap', minX: -5.95, maxX: -5.1, minZ: -0.95, maxZ: 0.95, y: 0 },
    { id: 'sch-yard-compact', minX: -12.9, maxX: -5.4, minZ: -3.1, maxZ: 3.1, y: 0 },
  );

  // 4. Classroom Furniture Batches (InstancedMesh across all 8 rooms!)
  // 6 desks per classroom (3 columns along X, 2 rows along Z)
  const deskTransforms: Array<{ x: number; y: number; z: number; rotY: number }> = [];
  const chairTransforms: Array<{ x: number; y: number; z: number; rotY: number }> = [];
  const shelfTransforms: Array<{ x: number; y: number; z: number; rotY: number }> = [];
  const trashTransforms: Array<{ x: number; y: number; z: number; rotY: number }> = [];
  const clockTransforms: Array<{ x: number; y: number; z: number; rotY: number }> = [];
  const lightTransforms: Array<{ x: number; y: number; z: number; rotY: number }> = [];
  const teacherTableTransforms: Array<{ x: number; y: number; z: number; rotY: number }> = [];
  const lockerTransforms: Array<{ x: number; y: number; z: number; rotY: number }> = [];
  const supplyCabTransforms: Array<{ x: number; y: number; z: number; rotY: number }> = [];

  for (const room of SCHOOL_CLASSROOMS) {
    // 3 columns x 2 rows of student desks facing East (chalkboard on East partition wall!)
    const deskCols = [room.centerX - 1.5, room.centerX, room.centerX + 1.5];
    const deskRows = [room.centerZ - 1.6, room.centerZ + 1.6];
    const faceEast = Math.PI / 2;

    for (const dx of deskCols) {
      for (const dz of deskRows) {
        deskTransforms.push({ x: dx, y: 0, z: dz, rotY: faceEast });
        chairTransforms.push({ x: dx - 0.55, y: 0, z: dz, rotY: faceEast });

        // Under-desk Drop-Cover-Hold shelter zone (X = 0.58m depth, Z = 0.86m width when rotated faceEast)
        shelters.push({
          id: `sch-desk-${room.id}-${dx.toFixed(1)}-${dz.toFixed(1)}`,
          minX: dx - 0.38,
          maxX: dx + 0.38,
          minZ: dz - 0.48,
          maxZ: dz + 0.48,
          topY: 0.74,
          baseY: 0,
        });
      }
    }

    // Teacher table at front-corner of room (East wall, near window side) + matching teacher chair
    const teacherZ = room.row === 'north' ? room.minZ + 1.3 : room.maxZ - 1.3;
    teacherTableTransforms.push({ x: room.maxX - 1.0, y: 0, z: teacherZ, rotY: -Math.PI / 2 });
    chairTransforms.push({ x: room.maxX - 0.42, y: 0, z: teacherZ, rotY: -Math.PI / 2 });
    solidObstacles.push({
      id: `sch-teacher-desk-${room.id}`,
      minX: room.maxX - 1.35,
      maxX: room.maxX - 0.65,
      minZ: teacherZ - 0.62,
      maxZ: teacherZ + 0.62,
      minY: 0,
      maxY: 0.78,
    });

    // Bookshelf tucked against corridor corner wall of room
    const shelfZ = room.row === 'north' ? room.maxZ - 0.38 : room.minZ + 0.38;
    const shelfX = room.minX + 1.05;
    shelfTransforms.push({ x: shelfX, y: 0, z: shelfZ, rotY: room.row === 'north' ? Math.PI : 0 });
    solidObstacles.push({
      id: `sch-shelf-${room.id}`,
      minX: shelfX - 0.6,
      maxX: shelfX + 0.6,
      minZ: shelfZ - 0.25,
      maxZ: shelfZ + 0.25,
      minY: 0,
      maxY: 1.85,
    });

    // Trash can near classroom entrance corner
    const trashZ = room.row === 'north' ? room.maxZ - 0.38 : room.minZ + 0.38;
    trashTransforms.push({ x: room.maxX - 0.45, y: 0, z: trashZ, rotY: 0 });

    // Student storage locker tucked against bare West back wall (clear of desks, aisles & existing mading at z=-7.2)
    const lockerX = room.minX + 0.34;
    const lockerZ = room.row === 'north' ? room.minZ + 1.35 : room.maxZ - 1.35;
    lockerTransforms.push({ x: lockerX, y: 0, z: lockerZ, rotY: Math.PI / 2 });
    solidObstacles.push({
      id: `sch-locker-${room.id}`,
      minX: room.minX + 0.12,
      maxX: room.minX + 0.56,
      minZ: lockerZ - 0.56,
      maxZ: lockerZ + 0.56,
      minY: 0,
      maxY: 1.52,
    });

    // Classroom corner supply cabinet along corridor wall East of doorway (clear of doorway & trash can)
    const supplyCabX = room.maxX - 1.42;
    supplyCabTransforms.push({
      x: supplyCabX,
      y: 0,
      z: shelfZ,
      rotY: room.row === 'north' ? Math.PI : 0,
    });
    solidObstacles.push({
      id: `sch-supply-${room.id}`,
      minX: supplyCabX - 0.32,
      maxX: supplyCabX + 0.32,
      minZ: shelfZ - 0.22,
      maxZ: shelfZ + 0.22,
      minY: 0,
      maxY: 0.96,
    });

    // Back-wall Classroom Mading / Evacuation Bulletin Board centered on bare West partition wall
    const classMadingTex = makeSignTex('#1e3a5f', '#F5A623', `MADING ${room.label.toUpperCase()}`, 'JALUR EVAKUASI & JADWAL PIKET');
    const classMading = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.86, 1.42),
      new THREE.MeshStandardMaterial({ map: classMadingTex, roughness: 0.78 }),
    );
    classMading.position.set(room.minX + 0.13, 1.56, room.centerZ);
    classMading.matrixAutoUpdate = false;
    classMading.updateMatrix();
    schoolGroup.add(classMading);

    // Large authentic wall chalkboard centered on East partition wall
    const boardTex = makeChalkboardTex(room.label);
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 1.15, 2.4),
      new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.82 }),
    );
    board.position.set(room.maxX - 0.12, 1.6, room.centerZ);
    board.matrixAutoUpdate = false;
    board.updateMatrix();
    schoolGroup.add(board);

    // Wall clock above chalkboard
    clockTransforms.push({ x: room.maxX - 0.13, y: 2.45, z: room.centerZ, rotY: -Math.PI / 2 });

    // Classroom ceiling lights (flush beneath ceiling slab)
    lightTransforms.push(
      { x: room.centerX - 1.2, y: SCHOOL_HEIGHT - 0.04, z: room.centerZ, rotY: 0 },
      { x: room.centerX + 1.2, y: SCHOOL_HEIGHT - 0.04, z: room.centerZ, rotY: 0 },
    );

    // Danger zone along outer glass windows in each classroom
    const winMinZ = room.row === 'north' ? -9.75 : 8.35;
    const winMaxZ = room.row === 'north' ? -8.35 : 9.75;
    dangerZones.push({
      id: `sch-win-${room.id}`,
      minX: room.minX + 0.2,
      maxX: room.maxX - 0.2,
      minZ: winMinZ,
      maxZ: winMaxZ,
      label: 'Area Jendela Kaca',
    });
  }

  // Corridor ceiling lights spaced evenly along length
  for (const cx of [-3.0, 1.5, 6.0, 10.5, 15.0, 19.5]) {
    lightTransforms.push({ x: cx, y: SCHOOL_HEIGHT - 0.04, z: 0, rotY: 0 });
  }

  // Under-desk green orientation decals inside Kelas 1
  for (const dx of [19.0 - 1.5, 19.0, 19.0 + 1.5]) {
    for (const dz of [-5.8 - 1.6, -5.8 + 1.6]) {
      const dm = new THREE.MeshBasicMaterial({
        color: 0x00a859,
        transparent: true,
        opacity: 0.35,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const decal = new THREE.Mesh(new THREE.RingGeometry(0.24, 0.36, 20), dm);
      decal.rotation.x = -Math.PI / 2;
      decal.position.set(dx, 0.014, dz);
      decal.matrixAutoUpdate = false;
      decal.updateMatrix();
      schoolGroup.add(decal);
      shelterDecalMats.push(dm);
    }
  }

  // GPU-instanced Indonesian School Desks (0.86m x 0.58m x 0.74m)
  const deskSteelMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.42,
    metalness: 0.68,
  });
  const deskFootMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.88,
    metalness: 0.1,
  });
  const deskCubbyMat = new THREE.MeshStandardMaterial({
    color: 0xc29b6a,
    roughness: 0.72,
    metalness: 0.05,
  });
  const SCHOOL_DESK_W = 0.86;
  const SCHOOL_DESK_D = 0.58;
  const SCHOOL_DESK_H = 0.74;
  const SCHOOL_DESK_PARTS: Array<{
    w: number;
    h: number;
    d: number;
    lx: number;
    ly: number;
    lz: number;
    mat: THREE.Material;
  }> = [
    { w: SCHOOL_DESK_W, h: 0.036, d: SCHOOL_DESK_D, lx: 0, ly: SCHOOL_DESK_H - 0.018, lz: 0, mat: mats.wood },
    { w: SCHOOL_DESK_W - 0.1, h: 0.018, d: SCHOOL_DESK_D - 0.12, lx: 0, ly: 0.60, lz: 0.03, mat: deskCubbyMat },
    { w: SCHOOL_DESK_W - 0.1, h: 0.11, d: 0.02, lx: 0, ly: 0.655, lz: SCHOOL_DESK_D * 0.5 - 0.04, mat: deskSteelMat },
    { w: 0.02, h: 0.11, d: SCHOOL_DESK_D - 0.12, lx: -SCHOOL_DESK_W * 0.5 + 0.05, ly: 0.655, lz: 0.03, mat: deskCubbyMat },
    { w: 0.02, h: 0.11, d: SCHOOL_DESK_D - 0.12, lx: SCHOOL_DESK_W * 0.5 - 0.05, ly: 0.655, lz: 0.03, mat: deskCubbyMat },
    { w: 0.038, h: SCHOOL_DESK_H - 0.036, d: 0.038, lx: -0.39, ly: (SCHOOL_DESK_H - 0.036) * 0.5, lz: -0.245, mat: deskSteelMat },
    { w: 0.038, h: SCHOOL_DESK_H - 0.036, d: 0.038, lx: 0.39, ly: (SCHOOL_DESK_H - 0.036) * 0.5, lz: -0.245, mat: deskSteelMat },
    { w: 0.038, h: SCHOOL_DESK_H - 0.036, d: 0.038, lx: -0.39, ly: (SCHOOL_DESK_H - 0.036) * 0.5, lz: 0.245, mat: deskSteelMat },
    { w: 0.038, h: SCHOOL_DESK_H - 0.036, d: 0.038, lx: 0.39, ly: (SCHOOL_DESK_H - 0.036) * 0.5, lz: 0.245, mat: deskSteelMat },
    { w: 0.048, h: 0.024, d: 0.048, lx: -0.39, ly: 0.012, lz: -0.245, mat: deskFootMat },
    { w: 0.048, h: 0.024, d: 0.048, lx: 0.39, ly: 0.012, lz: -0.245, mat: deskFootMat },
    { w: 0.048, h: 0.024, d: 0.048, lx: -0.39, ly: 0.012, lz: 0.245, mat: deskFootMat },
    { w: 0.048, h: 0.024, d: 0.048, lx: 0.39, ly: 0.012, lz: 0.245, mat: deskFootMat },
    { w: 0.028, h: 0.028, d: 0.49, lx: -0.39, ly: 0.14, lz: 0, mat: deskSteelMat },
    { w: 0.028, h: 0.028, d: 0.49, lx: 0.39, ly: 0.14, lz: 0, mat: deskSteelMat },
    { w: 0.045, h: 0.02, d: 0.02, lx: 0.425, ly: 0.52, lz: -0.18, mat: deskFootMat },
  ];
  const studentDeskGroup = new THREE.Group();
  const deskDummy = new THREE.Object3D();
  const deskLocalVec = new THREE.Vector3();
  const deskRotQuat = new THREE.Quaternion();
  const yAxis = new THREE.Vector3(0, 1, 0);

  const woodParts = SCHOOL_DESK_PARTS.filter((p) => p.mat === mats.wood);
  for (const part of woodParts) {
    const geo = ensureUV2(new THREE.BoxGeometry(part.w, part.h, part.d));
    const inst = new THREE.InstancedMesh(geo, part.mat, deskTransforms.length);
    deskTransforms.forEach((t, idx) => {
      deskRotQuat.setFromAxisAngle(yAxis, t.rotY);
      deskLocalVec.set(part.lx, part.ly, part.lz).applyQuaternion(deskRotQuat);
      deskDummy.position.set(t.x + deskLocalVec.x, t.y + deskLocalVec.y, t.z + deskLocalVec.z);
      deskDummy.quaternion.copy(deskRotQuat);
      deskDummy.scale.set(1, 1, 1);
      deskDummy.updateMatrix();
      inst.setMatrixAt(idx, deskDummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    inst.matrixAutoUpdate = false;
    inst.updateMatrix();
    studentDeskGroup.add(inst);
  }

  const unitDeskBoxGeo = ensureUV2(new THREE.BoxGeometry(1, 1, 1));
  const batchedMaterials: THREE.Material[] = [deskCubbyMat, deskSteelMat, deskFootMat];
  for (const mat of batchedMaterials) {
    const matParts = SCHOOL_DESK_PARTS.filter((p) => p.mat === mat);
    if (matParts.length === 0) continue;
    const inst = new THREE.InstancedMesh(unitDeskBoxGeo, mat, deskTransforms.length * matParts.length);
    let writeIdx = 0;
    for (const part of matParts) {
      for (const t of deskTransforms) {
        deskRotQuat.setFromAxisAngle(yAxis, t.rotY);
        deskLocalVec.set(part.lx, part.ly, part.lz).applyQuaternion(deskRotQuat);
        deskDummy.position.set(t.x + deskLocalVec.x, t.y + deskLocalVec.y, t.z + deskLocalVec.z);
        deskDummy.quaternion.copy(deskRotQuat);
        deskDummy.scale.set(part.w, part.h, part.d);
        deskDummy.updateMatrix();
        inst.setMatrixAt(writeIdx++, deskDummy.matrix);
      }
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    inst.matrixAutoUpdate = false;
    inst.updateMatrix();
    studentDeskGroup.add(inst);
  }
  schoolGroup.add(studentDeskGroup);

  // Fallback procedural props
  const propBatchGroup = new THREE.Group();
  schoolGroup.add(propBatchGroup);

  const fallbackChairInst = makeStaticInstancedBox(
    0.44,
    0.68,
    0.44,
    new THREE.MeshStandardMaterial({ color: 0x3b6998, roughness: 0.7 }),
    chairTransforms,
  );
  const fallbackShelfInst = makeStaticInstancedBox(
    1.1,
    1.78,
    0.4,
    new THREE.MeshStandardMaterial({ color: 0x6b472e, roughness: 0.75 }),
    shelfTransforms,
  );
  const fallbackLightInst = makeStaticInstancedBox(
    1.35,
    0.05,
    0.2,
    stripEmissiveMat,
    lightTransforms.map((t) => ({ ...t, y: SCHOOL_HEIGHT - 0.05 })),
  );
  const fallbackTableInst = makeStaticInstancedBox(
    1.24,
    0.75,
    0.62,
    mats.wood,
    teacherTableTransforms,
  );
  // GPU-instanced classroom West-wall lockers (slate metal carcass + recessed door trim)
  const lockerCarcassInst = makeStaticInstancedBox(
    1.1,
    1.48,
    0.42,
    new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.56, metalness: 0.38 }),
    lockerTransforms,
  );
  const lockerTopInst = makeStaticInstancedBox(
    1.12,
    0.04,
    0.44,
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.48, metalness: 0.48 }),
    lockerTransforms.map((t) => ({ ...t, y: 1.48 })),
  );
  // GPU-instanced classroom corner supply cabinets (warm wood + light top)
  const supplyCabInst = makeStaticInstancedBox(
    0.58,
    0.92,
    0.4,
    new THREE.MeshStandardMaterial({ color: 0x7c5c3e, roughness: 0.72 }),
    supplyCabTransforms,
  );
  const supplyCabTopInst = makeStaticInstancedBox(
    0.62,
    0.04,
    0.42,
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.52 }),
    supplyCabTransforms.map((t) => ({ ...t, y: 0.92 })),
  );
  propBatchGroup.add(
    fallbackChairInst,
    fallbackShelfInst,
    fallbackLightInst,
    fallbackTableInst,
    lockerCarcassInst,
    lockerTopInst,
    supplyCabInst,
    supplyCabTopInst,
  );

  // Corridor East dead-end potted plants & School Evacuation Map Board (strictly east of Kelas 1/5 doors)
  const corrPotMat = new THREE.MeshStandardMaterial({ color: 0x8b5a3c, roughness: 0.84 });
  const corrLeafMat = new THREE.MeshStandardMaterial({ color: 0x2f6f44, roughness: 0.86 });
  for (const [idx, pz] of ([-1.32, 1.32] as const).entries()) {
    const px = 22.05;
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.38, 10), corrPotMat);
    pot.position.set(px, 0.19, pz);
    pot.matrixAutoUpdate = false;
    pot.updateMatrix();
    const foliage = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), corrLeafMat);
    foliage.position.set(px, 0.66, pz);
    foliage.matrixAutoUpdate = false;
    foliage.updateMatrix();
    schoolGroup.add(pot, foliage);
    solidObstacles.push({
      id: `sch-east-plant-${idx}`,
      minX: px - 0.25,
      maxX: px + 0.25,
      minZ: pz - 0.25,
      maxZ: pz + 0.25,
      minY: 0,
      maxY: 1.0,
    });
  }
  const eastEvacTex = makeSignTex('#003A70', '#FFFFFF', 'DENAH EVAKUASI SEKOLAH', 'KELUAR KE BARAT → LAPANGAN AMAN');
  const eastEvacBoard = new THREE.Mesh(
    new THREE.BoxGeometry(0.05, 0.92, 1.65),
    new THREE.MeshStandardMaterial({ map: eastEvacTex, roughness: 0.65 }),
  );
  eastEvacBoard.position.set(22.36, 1.62, 0);
  eastEvacBoard.matrixAutoUpdate = false;
  eastEvacBoard.updateMatrix();
  schoolGroup.add(eastEvacBoard);

  // 5. Interactive Props, Animated Doors, Partial Corridor Obstacle, Crawl Beam & Glass
  // 5a. Kelas 1 Corridor Door: hinged at x = 18.46, z = -1.8, doorW = 1.04m, swings outward into corridor
  const doorBreachPos = { x: 19.0, z: -2.35 };
  const doorLineZ = -1.8;
  const {
    group: doorPivot,
    latchLocal: kelas1LatchLocal,
    fallbackLatch: kelas1FallbackLatch,
  } = createDoorLeaf(DOOR_LEAF_W, 'x', 1);
  doorPivot.position.set(18.46, 0, -1.8);
  schoolGroup.add(doorPivot);

  // 5b. Realistic Toppled Corridor Bookcase Obstacle (FEMA E-74 style):
  // Located at x = 8.5 (between K2/K6 and K3/K7).
  // Blocks only the North half of the corridor: z in [-1.75, 0.15].
  // The South half (z in [0.25, 1.75]) stays clear as a generous 1.5m wide detour lane!
  const barrierMat = new THREE.MeshStandardMaterial({ color: 0x5c3d28, roughness: 0.8 });
  const fallenBarricade = buildRealisticCollapsedShelf(1.75, 0.92, 0.56, barrierMat, 211);
  fallenBarricade.position.set(8.5, 0, -0.82);
  schoolGroup.add(fallenBarricade);
  const barricadeObstacle: AxisBox = {
    id: 'sch-corridor-barricade',
    minX: 7.9,
    maxX: 9.1,
    minZ: -1.75,
    maxZ: 0.15,
    minY: 0,
    maxY: 1.6,
  };
  solidObstacles.push(barricadeObstacle);

  const detourTex = makeSignTex('#b45309', '#FFFFFF', 'JALUR TERHALANG', 'LEWATI SISI KANAN KORIDOR');
  const detourSign = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 0.44, 1.35),
    new THREE.MeshStandardMaterial({ map: detourTex, emissive: 0xd97706, emissiveMap: detourTex, emissiveIntensity: 0.55 }),
  );
  detourSign.position.set(9.15, 1.45, -0.8);
  schoolGroup.add(detourSign);

  // 5c. Realistic Buckled Acoustic Suspended Ceiling Grid (4 galvanized wires anchored to ceiling!)
  // Requires Crouch [C] across West Corridor x in [-1.5, -0.3], z in [-1.75, 1.75]
  const lowCeilingZone: AxisBox = {
    id: 'sch-low-ceiling',
    minX: -1.5,
    maxX: -0.3,
    minZ: -1.75,
    maxZ: 1.75,
  };
  const sagBeam = buildRealisticSaggingCeilingGrid(3.5, 1.2, SCHOOL_HEIGHT, 1.32);
  sagBeam.position.set(-0.9, 0, 0);
  sagBeam.traverse((o) => {
    o.matrixAutoUpdate = false;
    o.updateMatrix();
  });
  schoolGroup.add(sagBeam);
  const crouchSignTex = makeSignTex('#1d4ed8', '#FFFFFF', 'MERUNDUK [C]', 'PLAFON RENDAH');
  const crouchSign = new THREE.Mesh(
    new THREE.BoxGeometry(0.05, 0.36, 1.2),
    new THREE.MeshStandardMaterial({ map: crouchSignTex, emissive: 0x2563eb, emissiveMap: crouchSignTex, emissiveIntensity: 0.6 }),
  );
  crouchSign.position.set(-0.28, 1.65, 0);
  crouchSign.matrixAutoUpdate = false;
  crouchSign.updateMatrix();
  schoolGroup.add(crouchSign);

  // 5d. Organic Fan of Jagged Shattered Window Glass on North half of West Corridor (South lane safe!)
  const glassZone: AxisBox = {
    id: 'sch-corridor-glass',
    minX: -4.8,
    maxX: -3.2,
    minZ: -1.75,
    maxZ: 0.1,
  };
  const corridorGlassFan = buildRealisticGlassShardFan(-4.0, -1.7, 1.62, 1.75, 48, 41);
  schoolGroup.add(corridorGlassFan);

  // 5d2. Low jumpable/steppable fallen plaster rubble scatter in East corridor (height <= 0.34m)
  const lowCorridorRubble = buildRealisticLowRubbleMound(0.85, 2.25, mats.rubble, 313);
  lowCorridorRubble.position.set(13.8, 0, -0.35);
  lowCorridorRubble.traverse((o) => {
    o.matrixAutoUpdate = false;
    o.updateMatrix();
  });
  schoolGroup.add(lowCorridorRubble);

  // 5d3. Real-World Classroom & Corridor Clutter + Dynamic Scatterable Props
  const dynamicProps: DynamicScatterProp[] = [];
  const registerDynamicProp = (
    mesh: THREE.Object3D,
    mass: number,
    floorY: number,
    restHalfH: number,
    scatterRank: number,
  ) => {
    schoolGroup.add(mesh);
    dynamicProps.push({
      mesh,
      homePos: mesh.position.clone(),
      homeRot: mesh.rotation.clone(),
      velX: 0,
      velY: 0,
      velZ: 0,
      angVelX: 0,
      angVelZ: 0,
      mass,
      thrown: false,
      settled: false,
      floorY,
      restHalfH,
      scatterRank,
    });
  };

  // Shared materials & geometries for classroom lived-in clutter
  const bookGeo = new THREE.BoxGeometry(0.18, 0.036, 0.24);
  const notebookGeo = new THREE.BoxGeometry(0.16, 0.018, 0.22);
  const pencilCupGeo = new THREE.CylinderGeometry(0.038, 0.034, 0.11, 10);
  const bottleGeo = new THREE.CylinderGeometry(0.032, 0.034, 0.2, 10);
  const bottleCapGeo = new THREE.CylinderGeometry(0.016, 0.018, 0.028, 8);
  const backpackGeo = new THREE.BoxGeometry(0.28, 0.36, 0.16);
  const cardboardGeo = new THREE.BoxGeometry(0.42, 0.32, 0.34);
  const crateGeo = new THREE.BoxGeometry(0.48, 0.26, 0.36);

  const bookMats = [
    new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.72 }),
    new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.72 }),
    new THREE.MeshStandardMaterial({ color: 0x047857, roughness: 0.72 }),
    new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.72 }),
    new THREE.MeshStandardMaterial({ color: 0x6d28d9, roughness: 0.72 }),
  ];
  const notebookMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.88 });
  const cupMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.45, metalness: 0.2 });
  const bottleMats = [
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.22, metalness: 0.1, transparent: true, opacity: 0.85 }),
    new THREE.MeshStandardMaterial({ color: 0xfb7185, roughness: 0.35 }),
    new THREE.MeshStandardMaterial({ color: 0x4ade80, roughness: 0.3 }),
  ];
  const bagMats = [
    new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.82 }),
    new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.82 }),
    new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.82 }),
    new THREE.MeshStandardMaterial({ color: 0x4338ca, roughness: 0.82 }),
  ];
  const boxCardboardMat = new THREE.MeshStandardMaterial({ color: 0xb88b5a, roughness: 0.9 });
  const crateMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.65 });
  const corkMat = new THREE.MeshStandardMaterial({ color: 0xb0895c, roughness: 0.92 });
  const paperColors = [0xfef9c3, 0xdbeafe, 0xfce7f3, 0xdcfce7];

  let propCounter = 0;
  for (const room of SCHOOL_CLASSROOMS) {
    const isHeroRoom = room.id === 'kelas-1' || room.id === 'kelas-2' || room.id === 'kelas-3' || room.id === 'kelas-6';
    const deskCols = [room.centerX - 1.5, room.centerX, room.centerX + 1.5];
    const deskRows = [room.centerZ - 1.6, room.centerZ + 1.6];

    deskCols.forEach((dx, ci) => {
      deskRows.forEach((dz, ri) => {
        propCounter++;
        const rankBase = ((propCounter * 0.29) % 0.92) + 0.05;

        // Open/stacked textbook on every desk (scatters during quake!)
        const bk = new THREE.Mesh(bookGeo, bookMats[(propCounter + ci) % bookMats.length]);
        bk.position.set(dx + (ri === 0 ? 0.08 : -0.06), SCHOOL_DESK_H + 0.018, dz + (ci - 1) * 0.06);
        bk.rotation.y = (propCounter * 0.47) % 1.2 - 0.6;
        registerDynamicProp(bk, 0.55, 0, 0.018, rankBase);

        // Extra notebook + pencil cup + water bottle in hero rooms & alternating desks
        if (isHeroRoom || (ci + ri) % 2 === 0) {
          const nb = new THREE.Mesh(notebookGeo, notebookMat);
          nb.position.set(dx - 0.14, SCHOOL_DESK_H + 0.01, dz - 0.16);
          nb.rotation.y = 0.22 - ci * 0.18;
          registerDynamicProp(nb, 0.42, 0, 0.009, Math.min(0.95, rankBase * 0.8 + 0.04));

          const cup = new THREE.Mesh(pencilCupGeo, cupMat);
          cup.position.set(dx + 0.19, SCHOOL_DESK_H + 0.055, dz + 0.21);
          registerDynamicProp(cup, 0.35, 0, 0.055, Math.min(0.96, rankBase * 0.65));
        }

        if (isHeroRoom && (ci + ri) % 2 === 1) {
          const bGroup = new THREE.Group();
          bGroup.position.set(dx + 0.15, SCHOOL_DESK_H + 0.1, dz - 0.24);
          const bBody = new THREE.Mesh(bottleGeo, bottleMats[propCounter % bottleMats.length]);
          const bCap = new THREE.Mesh(bottleCapGeo, mats.metal);
          bCap.position.y = 0.114;
          bGroup.add(bBody, bCap);
          registerDynamicProp(bGroup, 0.32, 0, 0.1, Math.min(0.94, 0.12 + (propCounter % 7) * 0.1));
        }

        // Multi-part student backpack leaning beside desk leg (slightly shifts/falls!)
        if ((ci + ri) % 2 === 0) {
          const bagGroup = new THREE.Group();
          const bMat = bagMats[(propCounter + ri) % bagMats.length];
          const strapMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.9 });
          const mainPack = new THREE.Mesh(backpackGeo, bMat);
          mainPack.scale.set(0.95, 0.92, 0.88);
          const topFlap = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.25, 8), bMat);
          topFlap.rotation.z = Math.PI / 2;
          topFlap.position.set(0, 0.16, 0);
          const frontPocket = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.15, 0.055), bMat);
          frontPocket.position.set(0, -0.05, 0.088);
          const zipper = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.014, 0.062), mats.metal);
          zipper.position.set(0, 0.025, 0.09);
          for (const sx of [-0.07, 0.07]) {
            const strap = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.28, 0.025), strapMat);
            strap.position.set(sx, 0.02, -0.08);
            bagGroup.add(strap);
          }
          const handle = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.008, 6, 10, Math.PI), strapMat);
          handle.position.set(0, 0.22, -0.01);
          bagGroup.add(mainPack, topFlap, frontPocket, zipper, handle);
          bagGroup.position.set(dx + 0.08, 0.17, dz + 0.56 * (ri === 0 ? -1 : 1));
          bagGroup.rotation.set(ri === 0 ? -0.14 : 0.14, ri === 0 ? 0.2 : -0.25, 0);
          registerDynamicProp(bagGroup, 1.45, 0, 0.17, Math.min(0.96, 0.38 + (propCounter % 5) * 0.12));
        }
      });
    });

    // Teacher desk extra supplies stack (books + thermos/box)
    const teacherZ = room.row === 'north' ? room.minZ + 1.3 : room.maxZ - 1.3;
    const tStack = new THREE.Mesh(bookGeo, bookMats[(propCounter + 2) % bookMats.length]);
    tStack.position.set(room.maxX - 1.15, 0.78, teacherZ + 0.28);
    tStack.scale.set(1.15, 2.2, 1.05);
    registerDynamicProp(tStack, 0.9, 0, 0.04, 0.32 + ((propCounter % 4) * 0.15));

    // Wall Mading / Jadwal Pelajaran bulletin board on West partition wall of every classroom
    const madingGroup = new THREE.Group();
    madingGroup.position.set(room.minX + 0.14, 1.65, room.centerZ);
    madingGroup.rotation.y = Math.PI / 2;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.72, 1.04, 0.04), mats.wood);
    const cork = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.9, 0.05), corkMat);
    madingGroup.add(frame, cork);
    for (let p = 0; p < 6; p++) {
      const pm = new THREE.Mesh(
        new THREE.PlaneGeometry(0.36, 0.32),
        new THREE.MeshStandardMaterial({ color: paperColors[p % paperColors.length], roughness: 0.9 }),
      );
      pm.position.set(-0.5 + (p % 3) * 0.5, p < 3 ? 0.2 : -0.2, 0.028);
      pm.rotation.z = (p % 2 === 0 ? 1 : -1) * 0.04;
      madingGroup.add(pm);
    }
    madingGroup.traverse((o) => {
      o.matrixAutoUpdate = false;
      o.updateMatrix();
    });
    schoolGroup.add(madingGroup);

    // Toppling articulated extra chairs (reading corner & teacher bay — clear of student desk chairs!) & loose books
    const chairSeatGeo = new THREE.BoxGeometry(0.38, 0.036, 0.36);
    const chairBackGeo = new THREE.BoxGeometry(0.36, 0.3, 0.032);
    const chairLegGeo = new THREE.CylinderGeometry(0.015, 0.013, 0.44, 6);
    const chairPlasticMat = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.58 });
    const chairMetalMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.42, metalness: 0.65 });
    const looseChairOffsets: Array<[number, number, number]> = [
      [room.minX + 0.92, room.row === 'north' ? room.maxZ - 1.25 : room.minZ + 1.25, 0.16],
      [room.maxX - 0.95, room.row === 'north' ? room.minZ + 0.72 : room.maxZ - 0.72, 0.44],
    ];
    looseChairOffsets.forEach(([cx, cz, rank], li) => {
      const chair = new THREE.Group();
      const seat = new THREE.Mesh(chairSeatGeo, chairPlasticMat);
      seat.position.y = 0.44;
      const back = new THREE.Mesh(chairBackGeo, chairPlasticMat);
      back.position.set(0, 0.68, li === 0 ? 0.16 : -0.16);
      chair.add(seat, back);
      for (const lx of [-0.15, 0.15]) {
        for (const lz of [-0.14, 0.14]) {
          const leg = new THREE.Mesh(chairLegGeo, chairMetalMat);
          leg.position.set(lx, 0.22, lz);
          chair.add(leg);
        }
      }
      chair.position.set(cx, 0, cz);
      chair.rotation.y = li === 0 ? 0.48 : -0.35;
      registerDynamicProp(chair, 1.55, 0, 0.22, Math.min(0.92, rank + ((propCounter % 3) * 0.12)));

      // Extra small stack of loose books resting on chair seat / near corner shelf
      const looseBook = new THREE.Mesh(bookGeo, bookMats[(propCounter + li + 1) % bookMats.length]);
      looseBook.position.set(cx + (li === 0 ? 0.02 : -0.02), 0.476, cz);
      looseBook.rotation.y = 0.32 - li * 0.62;
      registerDynamicProp(looseBook, 0.48, 0, 0.018, Math.min(0.9, 0.14 + li * 0.2 + ((propCounter % 4) * 0.08)));
    });

    // Corner cardboard box near bookshelf (slides & tips under high magnitude)
    const shelfZ = room.row === 'north' ? room.maxZ - 0.5 : room.minZ + 0.5;
    const cBox = new THREE.Mesh(cardboardGeo, boxCardboardMat);
    cBox.position.set(room.minX + 1.85, 0.16, shelfZ);
    cBox.rotation.y = 0.22;
    registerDynamicProp(cBox, 1.15, 0, 0.16, Math.min(0.95, 0.26 + ((propCounter % 5) * 0.14)));
  }

  // Acoustic ceiling tiles across classrooms & central corridor (drop dynamically under strong quake!)
  const ceilingTiles = buildCeilingTileSet(
    schoolGroup,
    [
      [18.5, -5.2], [19.8, -6.4], [12.0, -5.0], [5.0, -5.6],
      [-2.0, -5.4], [12.0, 5.2], [5.0, 5.4], [-2.0, 5.2],
      [15.0, 0.2], [9.5, 0.6], [3.5, -0.4], [-3.2, 0.4],
    ],
    SCHOOL_HEIGHT,
    mats.ceiling,
    7,
  );

  const applyRunVariant = (variant: RunVariation) => {
    const bx = variant.schoolBarricadeX;
    fallenBarricade.position.set(bx, 0, -0.82);
    fallenBarricade.updateMatrixWorld(true);
    detourSign.position.set(bx + 0.65, 1.45, -0.8);
    detourSign.updateMatrixWorld(true);
    barricadeObstacle.minX = bx - 0.6;
    barricadeObstacle.maxX = bx + 0.6;
    barricadeObstacle.minZ = -1.75;
    barricadeObstacle.maxZ = 0.15;

    if (variant.schoolGlassSide === 'south') {
      glassZone.minZ = -0.1;
      glassZone.maxZ = 1.75;
      corridorGlassFan.position.set(0, 0, 0);
      corridorGlassFan.scale.z = -1;
    } else {
      glassZone.minZ = -1.75;
      glassZone.maxZ = 0.1;
      corridorGlassFan.position.set(0, 0, 0);
      corridorGlassFan.scale.z = 1;
    }
    corridorGlassFan.updateMatrixWorld(true);
  };

  // Corridor storage crates, boxes & safety notice board
  const corridorClutterDefs: Array<{ x: number; z: number; type: 'box' | 'crate'; rank: number; rot: number }> = [
    { x: 16.5, z: -1.42, type: 'box', rank: 0.22, rot: 0.14 },
    { x: 16.05, z: -1.36, type: 'crate', rank: 0.48, rot: -0.22 },
    { x: 11.4, z: 1.44, type: 'box', rank: 0.34, rot: 0.35 },
    { x: 6.2, z: -1.4, type: 'crate', rank: 0.58, rot: 0.08 },
    { x: 3.1, z: 1.42, type: 'box', rank: 0.18, rot: -0.18 },
    { x: 0.6, z: 1.44, type: 'box', rank: 0.65, rot: 0.26 },
  ];
  for (const cc of corridorClutterDefs) {
    const m = new THREE.Mesh(
      cc.type === 'box' ? cardboardGeo : crateGeo,
      cc.type === 'box' ? boxCardboardMat : crateMat,
    );
    m.position.set(cc.x, cc.type === 'box' ? 0.16 : 0.13, cc.z);
    m.rotation.y = cc.rot;
    registerDynamicProp(m, cc.type === 'box' ? 1.05 : 1.35, 0, cc.type === 'box' ? 0.16 : 0.13, cc.rank);
  }

  const safetyBoardTex = makeSignTex('#003A70', '#FDE047', 'PETA EVAKUASI', 'IKUTI ARAH PINTU BARAT');
  const safetyBoard = new THREE.Mesh(
    new THREE.BoxGeometry(1.45, 0.72, 0.05),
    new THREE.MeshStandardMaterial({ map: safetyBoardTex, roughness: 0.5 }),
  );
  safetyBoard.position.set(13.6, 1.65, -1.66);
  safetyBoard.matrixAutoUpdate = false;
  safetyBoard.updateMatrix();
  schoolGroup.add(safetyBoard);

  // 5d4. Tiered Magnitude-Scaled Structural & Window Damage Layer (MMI VI–IX)
  const damageLayer = createDamageLayer();
  schoolGroup.add(damageLayer.root);

  const crackTex1 = createWallCrackTexture('hairline', 11);
  const crackTex2 = createWallCrackTexture('diagonal', 23);
  const crackTex3 = createWallCrackTexture('x_crack', 37);
  const crackTex4 = createWallCrackTexture('breach', 53);
  const glassTex1 = createGlassCrackTexture(1, 71);
  const glassTex2 = createGlassCrackTexture(2, 83);
  const glassTex3 = createGlassCrackTexture(3, 97);
  const glassTex4 = createGlassCrackTexture(4, 109);

  const makeWallOverlayMat = (tex: THREE.CanvasTexture, opacity = 0.96) =>
    new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
  const wallOverlayMats = [
    makeWallOverlayMat(crackTex1, 0.78),
    makeWallOverlayMat(crackTex2, 0.9),
    makeWallOverlayMat(crackTex3, 0.95),
    makeWallOverlayMat(crackTex4, 0.99),
  ];
  const glassOverlayMats = [
    new THREE.MeshBasicMaterial({ map: glassTex1, transparent: true, opacity: 0.72, depthWrite: false, side: THREE.DoubleSide }),
    new THREE.MeshBasicMaterial({ map: glassTex2, transparent: true, opacity: 0.84, depthWrite: false, side: THREE.DoubleSide }),
    new THREE.MeshBasicMaterial({ map: glassTex3, transparent: true, opacity: 0.92, depthWrite: false, side: THREE.DoubleSide }),
    new THREE.MeshBasicMaterial({ map: glassTex4, transparent: true, opacity: 0.96, depthWrite: false, side: THREE.DoubleSide }),
  ];

  const addWallDamage = (
    minTier: 1 | 2 | 3 | 4,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    rotY: number,
    addRubbleAt?: { rx: number; rz: number; seed: number },
  ) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), wallOverlayMats[minTier - 1]);
    m.position.set(x, y, z);
    m.rotation.y = rotY;
    m.visible = false;
    damageLayer.root.add(m);
    damageLayer.wallOverlays.push({ mesh: m, minTier });

    if (addRubbleAt) {
      const rb = buildRealisticLowRubbleMound(1.45, 0.9, mats.rubble, addRubbleAt.seed);
      rb.position.set(addRubbleAt.rx, 0, addRubbleAt.rz);
      rb.visible = false;
      damageLayer.root.add(rb);
      damageLayer.breachRubble.push({ mesh: rb, minTier });
    }
  };

  // Classroom & corridor wall cracks escalating cleanly from Tier 1 (hairline) -> Tier 4 (breach/jebol)
  // Visible right inside Kelas 1 (spawn view) & along the whole evacuation route!
  addWallDamage(1, 15.63, 1.5, -7.2, 2.0, 2.1, Math.PI / 2);
  addWallDamage(1, 17.5, 1.6, -1.93, 2.1, 2.2, Math.PI);
  addWallDamage(1, 13.8, 1.6, -1.66, 2.0, 2.2, 0);
  addWallDamage(1, 6.4, 1.5, 1.66, 2.1, 2.1, Math.PI);
  addWallDamage(1, -3.9, 1.7, -1.66, 2.0, 2.1, 0);

  addWallDamage(2, 22.42, 1.55, -3.4, 2.4, 2.3, -Math.PI / 2);
  addWallDamage(2, 15.63, 1.65, -2.9, 2.3, 2.4, Math.PI / 2);
  addWallDamage(2, 14.2, 1.6, 1.66, 2.4, 2.3, Math.PI);
  addWallDamage(2, 7.2, 1.6, -1.66, 2.3, 2.3, 0);
  addWallDamage(2, 1.8, 1.65, 1.66, 2.3, 2.3, Math.PI);

  addWallDamage(3, 22.42, 1.55, -8.1, 2.5, 2.5, -Math.PI / 2);
  addWallDamage(3, 15.63, 1.55, -6.1, 2.7, 2.6, Math.PI / 2);
  addWallDamage(3, 21.0, 1.65, -1.93, 2.5, 2.5, Math.PI);
  addWallDamage(3, 10.0, 1.6, -1.66, 2.7, 2.5, 0);
  addWallDamage(3, 3.0, 1.6, 1.66, 2.6, 2.5, Math.PI);
  addWallDamage(3, -4.05, 1.6, 1.66, 2.6, 2.5, Math.PI);

  // MMI IX (M 9.1) severe wall breaches (tembok jebol + exposed rebar + floor rubble mounds)
  addWallDamage(4, 22.42, 1.5, -3.55, 2.35, 2.15, -Math.PI / 2, { rx: 21.95, rz: -3.55, seed: 547 });
  addWallDamage(4, 15.63, 1.48, -4.6, 2.55, 2.3, Math.PI / 2, { rx: 16.0, rz: -4.6, seed: 501 });
  addWallDamage(4, 14.0, 1.45, -1.66, 2.5, 2.25, 0, { rx: 14.0, rz: -1.35, seed: 509 });
  addWallDamage(4, 6.2, 1.45, 1.66, 2.5, 2.25, Math.PI, { rx: 6.2, rz: 1.35, seed: 521 });
  addWallDamage(4, -3.9, 1.48, -1.66, 2.2, 2.15, 0, { rx: -3.9, rz: -1.35, seed: 533 });

  // Window cracks & shattered interior glass shard fans along every classroom's North/South window band
  for (let ri = 0; ri < SCHOOL_CLASSROOMS.length; ri++) {
    const room = SCHOOL_CLASSROOMS[ri];
    const winZ = room.row === 'north' ? -9.78 : 9.78;
    const facingRot = room.row === 'north' ? 0 : Math.PI;
    const inwardSign = room.row === 'north' ? 1 : -1;

    // Tier 1: hairline fracture (all windows lightly cracked on M 6.0+)
    const g1 = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.32), glassOverlayMats[0]);
    g1.position.set(room.centerX - 1.2, 1.725, winZ);
    g1.rotation.y = facingRot;
    g1.visible = false;
    damageLayer.root.add(g1);
    damageLayer.glassOverlays.push({ mesh: g1, minTier: 1 });

    // Tier 2: spiderweb cracks (M 7.4+)
    const g2 = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 1.32), glassOverlayMats[1]);
    g2.position.set(room.centerX + 1.3, 1.725, winZ);
    g2.rotation.y = facingRot;
    g2.visible = false;
    damageLayer.root.add(g2);
    damageLayer.glassOverlays.push({ mesh: g2, minTier: 2 });

    // Tier 3 & 4: heavy shatter + punched-out dark holes + jagged glass shards spilling inside
    const g3 = new THREE.Mesh(new THREE.PlaneGeometry(6.6, 1.32), glassOverlayMats[2]);
    g3.position.set(room.centerX, 1.725, winZ + inwardSign * 0.01);
    g3.rotation.y = facingRot;
    g3.visible = false;
    damageLayer.root.add(g3);
    damageLayer.glassOverlays.push({ mesh: g3, minTier: 3 });

    const g4 = new THREE.Mesh(new THREE.PlaneGeometry(6.8, 1.32), glassOverlayMats[3]);
    g4.position.set(room.centerX, 1.725, winZ + inwardSign * 0.02);
    g4.rotation.y = facingRot;
    g4.visible = false;
    damageLayer.root.add(g4);
    damageLayer.glassOverlays.push({ mesh: g4, minTier: 4 });

    if (ri % 2 === 0 || room.id === 'kelas-1' || room.id === 'kelas-6') {
      const fan2 = buildRealisticGlassShardFan(room.centerX, winZ + inwardSign * 0.08, 2.8, inwardSign * 0.9, 18, 600 + ri * 17);
      fan2.visible = false;
      damageLayer.root.add(fan2);
      damageLayer.glassOverlays.push({ mesh: fan2, minTier: 2 });

      const fan4 = buildRealisticGlassShardFan(room.centerX, winZ + inwardSign * 0.12, 5.4, inwardSign * 1.45, 30, 700 + ri * 19);
      fan4.visible = false;
      damageLayer.root.add(fan4);
      damageLayer.glassOverlays.push({ mesh: fan4, minTier: 4 });
    }
  }
  damageLayer.reset();

  // 5d5. 12 Balanced School P3K Medkit Stations (all 8 classrooms + 4 corridor zones; 3/5/8/12 by magnitude!)
  const medkitStationDefs: Array<{ id: string; label: string; x: number; z: number; minMedkitCount: number }> = [
    // M 6.0 (3): Kelas 1, Koridor Tengah, Kelas 6 · UKS
    { id: 'sch-med-k1', label: 'Ambil Kotak P3K Kelas 1', x: 16.8, z: -3.1, minMedkitCount: 3 },
    { id: 'sch-med-cmw', label: 'Ambil Kotak P3K Koridor Tengah', x: 4.2, z: -1.25, minMedkitCount: 3 },
    { id: 'sch-med-k6', label: 'Ambil Kotak P3K Kelas 6 · UKS', x: 10.3, z: 3.05, minMedkitCount: 3 },
    // M 7.4 (+2 = 5): Kelas 3, Kelas 7
    { id: 'sch-med-k3', label: 'Ambil Kotak P3K Kelas 3', x: 3.1, z: -3.0, minMedkitCount: 5 },
    { id: 'sch-med-k7', label: 'Ambil Kotak P3K Kelas 7', x: 3.1, z: 3.05, minMedkitCount: 5 },
    // M 8.2 (+3 = 8): Kelas 2, Kelas 4 · Lab, Koridor Barat
    { id: 'sch-med-k2', label: 'Ambil Kotak P3K Kelas 2', x: 10.3, z: -3.0, minMedkitCount: 8 },
    { id: 'sch-med-k4', label: 'Ambil Kotak P3K Kelas 4 · Lab', x: -3.6, z: -3.0, minMedkitCount: 8 },
    { id: 'sch-med-cw', label: 'Ambil Kotak P3K Koridor Barat', x: -3.6, z: 1.35, minMedkitCount: 8 },
    // M 9.1 (+4 = 12): Kelas 5, Kelas 8, Koridor Timur, Koridor Tengah-Timur
    { id: 'sch-med-k5', label: 'Ambil Kotak P3K Kelas 5', x: 16.8, z: 3.05, minMedkitCount: 12 },
    { id: 'sch-med-k8', label: 'Ambil Kotak P3K Kelas 8', x: -3.6, z: 3.05, minMedkitCount: 12 },
    { id: 'sch-med-ce', label: 'Ambil Kotak P3K Koridor Timur', x: 19.0, z: 1.35, minMedkitCount: 12 },
    { id: 'sch-med-cme', label: 'Ambil Kotak P3K Koridor Tengah-Timur', x: 11.8, z: -1.25, minMedkitCount: 12 },
  ];
  const medkitStations: SchoolMedkitStation[] = medkitStationDefs.map((def) => {
    const { group, boxTarget } = buildMedkitGroup(def.x, 0, def.z);
    schoolGroup.add(group);
    return {
      id: def.id,
      label: def.label,
      x: def.x,
      z: def.z,
      group,
      target: boxTarget,
      minMedkitCount: def.minMedkitCount,
    };
  });

  // 5d6. R3 Swaying Hanging Fluorescent Fixtures (no extra dynamic PointLights!)
  const swayingLamps: Array<{ pivot: THREE.Group; angleX: number; angleZ: number; velX: number; velZ: number }> = [];
  const wireMat = new THREE.MeshBasicMaterial({ color: 0x1e293b });
  const lampBodyMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.65 });
  const lampTubeMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0xdbeafe,
    emissiveIntensity: 0.92,
    roughness: 0.25,
  });
  const swayPositions: Array<[number, number]> = [
    [19.0, -5.8], [12.0, -5.8], [5.0, -5.8], [-2.0, -5.8],
    [12.0, 5.8], [5.0, 5.8], [15.5, 0], [3.5, 0],
  ];
  for (const [lx, lz] of swayPositions) {
    const pivot = new THREE.Group();
    pivot.position.set(lx, SCHOOL_HEIGHT, lz);
    const wireGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.34, 6);
    const w1 = new THREE.Mesh(wireGeo, wireMat);
    w1.position.set(-0.42, -0.17, 0);
    const w2 = new THREE.Mesh(wireGeo, wireMat);
    w2.position.set(0.42, -0.17, 0);
    const housing = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.05, 0.16), lampBodyMat);
    housing.position.set(0, -0.35, 0);
    const tube = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.03, 0.09), lampTubeMat);
    tube.position.set(0, -0.385, 0);
    pivot.add(w1, w2, housing, tube);
    schoolGroup.add(pivot);
    swayingLamps.push({ pivot, angleX: 0, angleZ: 0, velX: 0, velZ: 0 });
  }

  // 5d7. R4 Tilting Wall Notice Boards / Mading Frames (react progressively to shaking!)
  const tiltingWalls: THREE.Object3D[] = [];
  const madingTex = makeSignTex('#0f4c81', '#F5A623', 'INFO SEKOLAH', 'SIAP SIAGA GEMPA');
  const madingMat = new THREE.MeshStandardMaterial({ map: madingTex, roughness: 0.72 });
  const madingPositions: Array<[number, number, number, number]> = [
    [15.62, 1.55, -7.2, Math.PI / 2],
    [8.62, 1.55, -7.2, Math.PI / 2],
    [1.62, 1.55, -7.2, Math.PI / 2],
    [13.85, 1.5, 1.66, Math.PI],
    [3.15, 1.5, -1.66, 0],
  ];
  for (const [mx, my, mz, rotY] of madingPositions) {
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.64, 0.045), madingMat);
    board.position.set(mx, my, mz);
    board.rotation.y = rotY;
    schoolGroup.add(board);
    tiltingWalls.push(board);
  }

  // 5e. School Electrical Breaker Box on solid North corridor wall (clear of Kelas 4 doorway!)
  const powerPanelPos = { x: -0.25, z: -1.28 };
  const powerBoxGroup = new THREE.Group();
  powerBoxGroup.position.set(-0.25, 1.15, -1.66);
  const pbMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.75, 0.18),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.65 }),
  );
  powerBoxGroup.add(pbMesh);
  const powerLedMat = new THREE.MeshStandardMaterial({ color: 0xd92d20, emissive: 0xd92d20, emissiveIntensity: 1.5 });
  const pbLed = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 10), powerLedMat);
  pbLed.position.set(0.16, 0.22, 0.1);
  powerBoxGroup.add(pbLed);
  const powerHandle = new THREE.Group();
  powerHandle.position.set(-0.1, 0, 0.1);
  const handleBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.26, 0.08),
    new THREE.MeshStandardMaterial({ color: 0xf5a623, roughness: 0.35 }),
  );
  powerHandle.add(handleBar);
  powerBoxGroup.add(powerHandle);
  schoolGroup.add(powerBoxGroup);

  // 5f. School Evacuation Alarm Pull Box on North corridor wall near West Exit (-5.15, 1.32, -1.65)
  const alarmPos = { x: -4.85, z: -1.3 };
  const alarmGroup = new THREE.Group();
  alarmGroup.position.set(-5.15, 1.32, -1.68);
  const alBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.32, 0.12),
    new THREE.MeshStandardMaterial({ color: 0xd92d20, roughness: 0.38 }),
  );
  alarmGroup.add(alBody);
  const alarmLedMat = new THREE.MeshStandardMaterial({ color: 0xf5a623, emissive: 0xf5a623, emissiveIntensity: 1.4 });
  const alLed = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 10), alarmLedMat);
  alLed.position.set(0, 0.11, 0.07);
  alarmGroup.add(alLed);
  const alarmHandle = new THREE.Group();
  alarmHandle.position.set(0, -0.04, 0.07);
  alarmHandle.add(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.05), new THREE.MeshStandardMaterial({ color: 0xffffff })));
  alarmGroup.add(alarmHandle);
  schoolGroup.add(alarmGroup);

  // 5g. UKS Emergency First-Aid Bag in Kelas 6 open center aisle (clear of student desks)
  const uksBagPos = { x: 13.4, z: 5.8 };
  const uksBagGroup = new THREE.Group();
  uksBagGroup.position.set(uksBagPos.x, 0, uksBagPos.z);
  const uksRed = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.52, 0.26),
    new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.72 }),
  );
  uksRed.position.y = 0.26;
  const crossW1 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 0.28), new THREE.MeshStandardMaterial({ color: 0xffffff }));
  crossW1.position.y = 0.28;
  const crossW2 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.18, 0.28), new THREE.MeshStandardMaterial({ color: 0xffffff }));
  crossW2.position.y = 0.28;
  uksBagGroup.add(uksRed, crossW1, crossW2);
  schoolGroup.add(uksBagGroup);

  // 5h. West Main School Double Glass Exit Doors (x = -5.56, z in [-1.0, 1.0], 2.00m opening matching Floor 1!)
  const mainExitPos = { x: -5.0, z: 0.0 };
  const mainExitDoorLineX = -5.5;
  const mainExitLeftPivot = new THREE.Group();
  mainExitLeftPivot.position.set(-5.56, 0, -0.96);
  const lDoorGlass = new THREE.Mesh(new THREE.BoxGeometry(0.07, 2.38, 0.96), glassWinMat);
  lDoorGlass.position.set(0, 1.19, 0.48);
  const lDoorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.09, 2.38, 0.1), mats.metal);
  lDoorFrame.position.set(0, 1.19, 0.05);
  mainExitLeftPivot.add(lDoorGlass, lDoorFrame);
  schoolGroup.add(mainExitLeftPivot);

  const mainExitRightPivot = new THREE.Group();
  mainExitRightPivot.position.set(-5.56, 0, 0.96);
  const rDoorGlass = new THREE.Mesh(new THREE.BoxGeometry(0.07, 2.38, 0.96), glassWinMat);
  rDoorGlass.position.set(0, 1.19, -0.48);
  const rDoorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.09, 2.38, 0.1), mats.metal);
  rDoorFrame.position.set(0, 1.19, -0.05);
  mainExitRightPivot.add(rDoorGlass, rDoorFrame);
  schoolGroup.add(mainExitRightPivot);

  const exitSignTex = makeSignTex('#009B4D', '#FFFFFF', 'PINTU KELUAR SEKOLAH', 'MENUJU LAPANGAN AMAN');
  const exitSign = new THREE.Mesh(
    new THREE.BoxGeometry(0.07, 0.42, 1.55),
    new THREE.MeshStandardMaterial({ map: exitSignTex, emissive: 0x009b4d, emissiveMap: exitSignTex, emissiveIntensity: 0.9 }),
  );
  exitSign.position.set(-5.4, 2.66, 0);
  exitSign.matrixAutoUpdate = false;
  exitSign.updateMatrix();
  schoolGroup.add(exitSign);

  // 6. Compact Fenced School Courtyard & Titik Kumpul (x in [-13.4, -5.5], z in [-3.4, 3.4])
  const yardFloor = new THREE.Mesh(ensureUV2(new THREE.PlaneGeometry(8.2, 7.0)), mats.asphalt);
  yardFloor.rotation.x = -Math.PI / 2;
  yardFloor.position.set(-9.5, -0.01, 0);
  yardFloor.matrixAutoUpdate = false;
  yardFloor.updateMatrix();
  schoolGroup.add(yardFloor);

  const fenceMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.55, metalness: 0.25 });
  const curbMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.85 });
  // West, North, South perimeter fences & curbs
  addStructWall(0.22, 0.14, 6.6, curbMat, -13.25, 0.07, 0, false);
  addStructWall(7.8, 0.14, 0.22, curbMat, -9.4, 0.07, -3.28, false);
  addStructWall(7.8, 0.14, 0.22, curbMat, -9.4, 0.07, 3.28, false);
  addStructWall(0.06, 0.06, 6.5, fenceMat, -13.25, 1.05, 0, false);
  addStructWall(7.7, 0.06, 0.06, fenceMat, -9.4, 1.05, -3.28, false);
  addStructWall(7.7, 0.06, 0.06, fenceMat, -9.4, 1.05, 3.28, false);
  for (let z = -3.2; z <= 3.2; z += 1.6) {
    addStructWall(0.08, 1.12, 0.08, fenceMat, -13.25, 0.56, z, false);
  }
  for (let x = -13.2; x <= -5.8; x += 1.85) {
    addStructWall(0.08, 1.12, 0.08, fenceMat, x, 0.56, -3.28, false);
    addStructWall(0.08, 1.12, 0.08, fenceMat, x, 0.56, 3.28, false);
  }

  const assemblyX = -10.8;
  const assemblyZ = 0.0;
  const assemblyPad = new THREE.Mesh(
    new THREE.PlaneGeometry(3.8, 3.8),
    new THREE.MeshBasicMaterial({
      map: makeSchoolAssemblyPadTex(),
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  assemblyPad.rotation.x = -Math.PI / 2;
  assemblyPad.position.set(assemblyX, 0.02, assemblyZ);
  assemblyPad.matrixAutoUpdate = false;
  assemblyPad.updateMatrix();
  schoolGroup.add(assemblyPad);

  const tkPost = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 2.7, 10), mats.metal);
  tkPost.position.set(assemblyX - 1.55, 1.35, assemblyZ);
  tkPost.matrixAutoUpdate = false;
  tkPost.updateMatrix();
  schoolGroup.add(tkPost);

  const tkSignTex = makeSignTex('#009B4D', '#FFFFFF', 'TITIK KUMPUL', 'LAPANGAN SEKOLAH');
  const tkSign = new THREE.Mesh(
    new THREE.BoxGeometry(0.1, 0.62, 1.52),
    new THREE.MeshStandardMaterial({ map: tkSignTex, emissive: 0x009b4d, emissiveMap: tkSignTex, emissiveIntensity: 1.1 }),
  );
  tkSign.position.set(assemblyX - 1.55, 2.55, assemblyZ);
  tkSign.matrixAutoUpdate = false;
  tkSign.updateMatrix();
  schoolGroup.add(tkSign);

  // R5 Exterior School Courtyard Lamp Post (tilts subtly at severe magnitudes) & Damage Overlays
  const yardLampPivot = new THREE.Group();
  yardLampPivot.position.set(-7.1, 0, -2.55);
  const ylPole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.065, 3.2, 8), mats.metal);
  ylPole.position.y = 1.6;
  const ylArm = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.07, 0.08), mats.metal);
  ylArm.position.set(0.28, 3.18, 0);
  const ylHead = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.09, 0.2),
    new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xfbbf24, emissiveIntensity: 0.72 }),
  );
  ylHead.position.set(0.54, 3.1, 0);
  yardLampPivot.add(ylPole, ylArm, ylHead);
  schoolGroup.add(yardLampPivot);

  const schExtCrack2 = new THREE.Mesh(
    new THREE.PlaneGeometry(3.0, 1.8),
    new THREE.MeshBasicMaterial({
      map: createWallCrackTexture('diagonal', 1411),
      transparent: true,
      opacity: 0.7,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );
  schExtCrack2.rotation.x = -Math.PI / 2;
  schExtCrack2.rotation.z = 0.3;
  schExtCrack2.position.set(-7.8, 0.018, 1.55);
  schExtCrack2.visible = false;
  damageLayer.root.add(schExtCrack2);
  damageLayer.wallOverlays.push({ mesh: schExtCrack2, minTier: 2 });

  const schExtRubble3 = buildRealisticLowRubbleMound(0.9, 1.3, mats.rubble, 1423);
  schExtRubble3.position.set(-6.15, 0, -2.0);
  schExtRubble3.visible = false;
  damageLayer.root.add(schExtRubble3);
  damageLayer.wallOverlays.push({ mesh: schExtRubble3, minTier: 3 });

  const schExtCrack4 = new THREE.Mesh(
    new THREE.PlaneGeometry(3.6, 2.2),
    new THREE.MeshBasicMaterial({
      map: createWallCrackTexture('x_crack', 1433),
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );
  schExtCrack4.rotation.x = -Math.PI / 2;
  schExtCrack4.rotation.z = -0.22;
  schExtCrack4.position.set(-8.8, 0.02, -0.9);
  schExtCrack4.visible = false;
  damageLayer.root.add(schExtCrack4);
  damageLayer.wallOverlays.push({ mesh: schExtCrack4, minTier: 4 });

  // 7. Async Loader: GPU-Instanced Poly Haven Classroom Props + Focal Accent Props
  let assetsLoadedOnce = false;
  const pendingRetryTimers = new Set<number>();
  const clearAssetTimers = () => {
    for (const tid of pendingRetryTimers) {
      window.clearTimeout(tid);
    }
    pendingRetryTimers.clear();
  };
  const scheduleRetry = (fn: () => void, delayMs: number, isDisposed: () => boolean) => {
    const tid = window.setTimeout(() => {
      pendingRetryTimers.delete(tid);
      if (!isDisposed()) fn();
    }, delayMs);
    pendingRetryTimers.add(tid);
  };
  const loadSchoolAssets = (
    allowShadows: boolean,
    isDisposed: () => boolean,
    enqueueTextures: (root: THREE.Object3D) => void,
    onQueued: () => void,
    onSettled: () => void,
  ) => {
    if (assetsLoadedOnce) return;
    assetsLoadedOnce = true;

    const maxPropAttempts = 3;
    const placeSingle = (
      assetId: string,
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      rotY = 0,
      targetParent: THREE.Object3D = schoolGroup,
    ) => {
      onQueued();
      const attemptSingle = (attempt: number) => {
        if (isDisposed()) return;
        void loadPolyHavenModel(assetId, 40000, 'high')
          .then((model) => {
            if (isDisposed()) return;
            if (!model) {
              const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
              if (!isOffline && attempt < maxPropAttempts) {
                scheduleRetry(() => attemptSingle(attempt + 1), 1500 * attempt, isDisposed);
                return;
              }
              onSettled();
              return;
            }
            model.rotation.y = rotY;
            const fitted = fitModelToBox(model, w, h, d);
            fitted.position.set(x, y, z);
            fitted.traverse((o) => {
              o.matrixAutoUpdate = false;
              o.updateMatrix();
            });
            targetParent.add(fitted);
            enqueueTextures(fitted);
            onSettled();
          })
          .catch(() => {
            if (isDisposed()) return;
            const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
            if (!isOffline && attempt < maxPropAttempts) {
              scheduleRetry(() => attemptSingle(attempt + 1), 1500 * attempt, isDisposed);
              return;
            }
            onSettled();
          });
      };
      attemptSingle(1);
    };

    const addInstancedBatch = (
      assetId: string,
      w: number,
      h: number,
      d: number,
      rotY: number,
      transforms: Array<{ x: number; y: number; z: number; rotY?: number }>,
      removeFallback?: THREE.Object3D,
      yOriginAtCenter = false,
      onPartsFitted?: (maxPartY: number) => void,
    ) => {
      onQueued();
      const attemptBatch = (attempt: number) => {
        if (isDisposed()) return;
        void loadPolyHavenInstancedParts(assetId, w, h, d, rotY, 'high')
          .then((parts) => {
            if (isDisposed()) return;
            if (!parts) {
              const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
              if (!isOffline && attempt < maxPropAttempts) {
                scheduleRetry(() => attemptBatch(attempt + 1), 1500 * attempt, isDisposed);
                return;
              }
              onSettled();
              return;
            }
            let maxPartY = h;
            const batchGroup = new THREE.Group();
            const dummy = new THREE.Object3D();
            let measuredTopY = -Infinity;
            for (const part of parts) {
              part.geometry.computeBoundingBox();
              if (part.geometry.boundingBox) {
                measuredTopY = Math.max(measuredTopY, part.geometry.boundingBox.max.y);
              }
              const inst = new THREE.InstancedMesh(part.geometry, part.material, transforms.length);
              inst.castShadow = allowShadows;
              inst.receiveShadow = allowShadows;
              transforms.forEach((t, idx) => {
                dummy.position.set(t.x, yOriginAtCenter ? t.y - h * 0.5 : t.y, t.z);
                dummy.rotation.set(0, t.rotY ?? 0, 0);
                dummy.scale.set(1, 1, 1);
                dummy.updateMatrix();
                inst.setMatrixAt(idx, dummy.matrix);
              });
              inst.instanceMatrix.needsUpdate = true;
              inst.computeBoundingSphere();
              inst.matrixAutoUpdate = false;
              inst.updateMatrix();
              batchGroup.add(inst);
            }
            if (Number.isFinite(measuredTopY) && measuredTopY > 0.2) {
              maxPartY = measuredTopY;
            }
            if (removeFallback?.parent) removeFallback.parent.remove(removeFallback);
            schoolGroup.add(batchGroup);
            enqueueTextures(batchGroup);
            onPartsFitted?.(maxPartY);
            onSettled();
          })
          .catch(() => {
            if (isDisposed()) return;
            const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
            if (!isOffline && attempt < maxPropAttempts) {
              scheduleRetry(() => attemptBatch(attempt + 1), 1500 * attempt, isDisposed);
              return;
            }
            onSettled();
          });
      };
      attemptBatch(1);
    };

    // Props in Kelas 1 & UKS
    placeSingle('binder_notebook', 19.0, SCHOOL_DESK_H, -7.4, 0.28, 0.08, 0.22, 0.15);
    placeSingle('stationery_supplies', 19.0, SCHOOL_DESK_H, -4.2, 0.24, 0.14, 0.18, -0.3);
    addInstancedBatch('SchoolChair_01', 0.46, 0.76, 0.46, 0, chairTransforms, fallbackChairInst);
    addInstancedBatch('wooden_bookshelf_worn', 1.15, 1.82, 0.42, 0, shelfTransforms, fallbackShelfInst);
    addInstancedBatch('mounted_fluorescent_lights', 1.4, 0.14, 0.22, 0, lightTransforms, fallbackLightInst, true);
    addInstancedBatch(
      'metal_office_desk',
      1.24,
      0.75,
      0.62,
      0,
      teacherTableTransforms,
      fallbackTableInst,
      false,
      (tableTopY) => {
        placeSingle('classic_laptop', 21.5, tableTopY, -8.5, 0.38, 0.28, 0.3, -Math.PI / 2);
        placeSingle('classic_laptop', 0.5, tableTopY, -8.5, 0.38, 0.28, 0.3, -Math.PI / 2);
        placeSingle('book_encyclopedia_set_01', 21.45, tableTopY, -8.1, 0.3, 0.2, 0.24, 0.2);
      },
    );
    addInstancedBatch('metal_trash_can', 0.32, 0.42, 0.32, 0, trashTransforms);
    addInstancedBatch('wall_clock', 0.42, 0.42, 0.07, 0, clockTransforms, undefined, true);

    // Gate latch hardware on classroom open doors
    if (doorLatchTransforms.length > 0) {
      addInstancedBatch(
        'gate_latch_01',
        0.18,
        0.16,
        0.15,
        0,
        doorLatchTransforms,
        undefined,
        true,
        () => {
          for (const fb of fallbackLatchMeshes) {
            if (fb.parent) fb.parent.remove(fb);
          }
        },
      );
    }

    // Gate latch on interactive Kelas 1 door
    onQueued();
    void loadPolyHavenModel('gate_latch_01', 40000, 'high')
      .then((model) => {
        if (!model || isDisposed()) return;
        const fitted = fitModelToBox(model, 0.18, 0.16, 0.15);
        fitted.position.set(kelas1LatchLocal.x, kelas1LatchLocal.y - 0.08, kelas1LatchLocal.z);
        if (kelas1FallbackLatch.parent) kelas1FallbackLatch.parent.remove(kelas1FallbackLatch);
        doorPivot.add(fitted);
        enqueueTextures(fitted);
      })
      .finally(() => onSettled());

    // School UKS & Corridor Safety Props
    placeSingle('medical_box', 0, 0.52, 0, 0.4, 0.26, 0.3, 0, uksBagGroup);
    placeSingle('korean_fire_extinguisher_01', -4.8, 0, 1.45, 0.32, 0.76, 0.32, 0);
    placeSingle('potted_plant_01', -4.9, 0, -1.45, 0.65, 1.08, 0.65, 0);
    // Wall poster on solid West partition wall of Kelas 1
    placeSingle('hanging_picture_frame_01', 15.65, 1.65, -4.5, 1.05, 0.78, 0.06, Math.PI / 2);
  };

  return {
    schoolGroup,
    shelters,
    dangerZones,
    glassZone,
    lowCeilingZone,
    solidObstacles,
    walkableZones,
    occluders,
    spawnPos: { x: 18.8, z: -5.2, yaw: -0.45 },
    windowZonePos: { x: 19.0, z: -9.0 },
    doorBreachPos,
    doorPivot,
    doorLineZ,
    powerPanelPos,
    powerBoxGroup,
    powerHandle,
    powerLedMat,
    alarmPos,
    alarmGroup,
    alarmHandle,
    alarmLedMat,
    uksBagPos,
    uksBagGroup,
    medkitStations,
    dynamicProps,
    swayingLamps,
    tiltingWalls,
    yardLampPivot,
    damageLayer,
    ceilingTiles,
    applyRunVariant,
    applyTaskLayout: (slots: SchoolTaskSlots) => {
      powerPanelPos.x = slots.powerPanel.x;
      powerPanelPos.z = slots.powerPanel.z;
      powerBoxGroup.position.set(
        slots.powerPanel.anchorX ?? slots.powerPanel.x,
        1.15,
        slots.powerPanel.anchorZ ?? -1.66,
      );
      powerBoxGroup.rotation.y = slots.powerPanel.rotY ?? 0;
      powerBoxGroup.updateMatrix();
      powerBoxGroup.updateMatrixWorld(true);

      alarmPos.x = slots.alarm.x;
      alarmPos.z = slots.alarm.z;
      alarmGroup.position.set(
        slots.alarm.anchorX ?? slots.alarm.x,
        1.32,
        slots.alarm.anchorZ ?? -1.66,
      );
      alarmGroup.rotation.y = slots.alarm.rotY ?? 0;
      alarmGroup.updateMatrix();
      alarmGroup.updateMatrixWorld(true);

      uksBagPos.x = slots.uksBag.x;
      uksBagPos.z = slots.uksBag.z;
      uksBagGroup.position.set(slots.uksBag.x, 0, slots.uksBag.z);
      uksBagGroup.rotation.y = slots.uksBag.rotY ?? 0;
      uksBagGroup.updateMatrix();
      uksBagGroup.updateMatrixWorld(true);
    },
    mainExitPos,
    mainExitDoorLineX,
    mainExitLeftPivot,
    mainExitRightPivot,
    assemblyZone: { x: assemblyX, z: assemblyZ, radius: 2.15 },
    shelterDecalMats,
    classmateSpawns: {
      npc1: { x: 20.8, z: -5.8 }, // Dimas in Kelas 1 open aisle
      npc2: { x: 5.0, z: -5.8 },  // Siti in Kelas 3 open aisle
      npc3: { x: -2.0, z: -5.8 }, // Budi in Kelas 4 open aisle
      npc4: { x: 11.4, z: 5.8 },  // Ayu in Kelas 6 UKS open aisle
      npc5: { x: 5.0, z: 5.8 },   // Raka in Kelas 7 open aisle
      npc6: { x: 12.0, z: -5.8 }, // Putri in Kelas 2 open aisle
    },
    loadSchoolAssets,
    clearAssetTimers,
  };
}
