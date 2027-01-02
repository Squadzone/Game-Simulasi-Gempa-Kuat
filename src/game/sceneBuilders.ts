import * as THREE from 'three';
import {
  FLOOR_ELEVATION,
  type AxisBox,
  type ShelterZone,
  type WalkableZone3D,
} from './earthquakeEngine';
import { ensureUV2 } from '../utils/polyHavenLoader';
import {
  buildRealisticGlassShardFan,
  buildRealisticLowRubbleMound,
  createDamageLayer,
  createGlassCrackTexture,
  createWallCrackTexture,
  type BuildingDamageLayer,
  type DynamicScatterProp,
} from './quakeDamageSystem';

export const ROOM_HALF_W = 4.5;
export const ROOM_HALF_D = 3.8;
export const ROOM_HEIGHT = 3.35;

export interface MovableProp {
  mesh: THREE.Object3D;
  homePos: THREE.Vector3;
  homeRot: THREE.Euler;
  velX: number;
  velZ: number;
  tiltZ: number;
  tiltX: number;
  mass: number;
  fallen: boolean;
}

export interface PendantFixture {
  pivot: THREE.Group;
  fixtureGroup: THREE.Group;
  emissiveMat: THREE.MeshStandardMaterial;
  angleX: number;
  angleZ: number;
  velX: number;
  velZ: number;
}

export interface CeilingTileItem {
  mesh: THREE.Mesh;
  homeY: number;
  fallen: boolean;
  velY: number;
  rotSpeedX: number;
  rotSpeedZ: number;
}

/**
 * Lightweight acoustic ceiling tiles positioned just below ceiling height
 * so they can detach, spin, and settle onto the floor during strong shaking.
 */
export function buildCeilingTileSet(
  parent: THREE.Group,
  coords: ReadonlyArray<[number, number]>,
  ceilingY: number,
  _mat: THREE.Material,
  seedOffset = 0,
): CeilingTileItem[] {
  const geo = new THREE.BoxGeometry(0.88, 0.024, 0.88);
  const tileMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.94,
    metalness: 0.02,
  });
  const items: CeilingTileItem[] = [];
  coords.forEach(([x, z], idx) => {
    const mesh = new THREE.Mesh(geo, tileMat);
    const homeY = ceilingY - 0.022;
    mesh.position.set(x, homeY, z);
    parent.add(mesh);
    const phase = idx * 1.7 + seedOffset;
    items.push({
      mesh,
      homeY,
      fallen: false,
      velY: 0,
      rotSpeedX: (Math.sin(phase) >= 0 ? 1 : -1) * (0.9 + (idx % 3) * 0.35),
      rotSpeedZ: (Math.cos(phase) >= 0 ? 1 : -1) * (0.7 + ((idx + 1) % 3) * 0.3),
    });
  });
  return items;
}

export interface ParticleEmitterRef {
  points: THREE.Points;
  positions: Float32Array;
  velocities: Float32Array;
  origin: THREE.Vector3;
}

export interface StairwellResult {
  group: THREE.Group;
  walkableZones: WalkableZone3D[];
  solidObstacles: AxisBox[];
  occluders: THREE.Object3D[];
}

export interface OfficeSceneObjects {
  floor5Group: THREE.Group;
  stairW54: StairwellResult;
  shelters: ShelterZone[];
  dangerZones: AxisBox[];
  solidObstacles: AxisBox[];
  walkableZones: WalkableZone3D[];
  officeBounds: AxisBox;
  doorBreachZone: AxisBox;
  glassZones: AxisBox[];
  lowBeamZone: AxisBox;
  puddleZone: AxisBox;
  steamZone: AxisBox;
  steamOrigin: { x: number; z: number };
  gasValvePos: { x: number; z: number };
  valveWheel: THREE.Object3D;
  powerPanelPos: { x: number; z: number };
  powerPanelBoxGroup: THREE.Group;
  powerPanelLedMesh: THREE.Mesh;
  powerPanelHandle: THREE.Group;
  powerPanelLedMat: THREE.MeshStandardMaterial;
  liftLockPos: { x: number; z: number };
  liftLockBoxGroup: THREE.Group;
  liftLockLedMesh: THREE.Mesh;
  liftLockHandle: THREE.Group;
  liftLockLedMat: THREE.MeshStandardMaterial;
  applyTaskLayout: (slots: {
    floor5GasValve: { x: number; z: number; anchorX?: number };
    floor5PowerPanel: { x: number; z: number; anchorX?: number };
    floor5LiftLock: { x: number; z: number; anchorX?: number };
  }) => void;
  rubbleGroups: THREE.Group[];
  npc1Spawn: { x: number; z: number };
  aftershockTrigger: AxisBox;
  elevatorTrigger: AxisBox;
  officeDoorPivot: THREE.Group;
  doorFrameGroup: THREE.Group;
  wallCracksGroup: THREE.Group;
  officeWindowShards: THREE.Group;
  elevatorDoorLeft: THREE.Mesh;
  elevatorDoorRight: THREE.Mesh;
  elevatorInnerGlowMat: THREE.MeshBasicMaterial;
  elevatorSignMat: THREE.MeshStandardMaterial;
  steamEmitter: ParticleEmitterRef;
  elevatorSparkEmitter: ParticleEmitterRef;
  pendants: PendantFixture[];
  movableProps: MovableProp[];
  ceilingTiles: CeilingTileItem[];
  bookshelfGroup: THREE.Group;
  bookshelfHomeRotZ: number;
  chairGroup: THREE.Group;
  plantGroup: THREE.Group;
  fireAlarmGroup: THREE.Group;
  deskLampGroup: THREE.Group | null;
  deskMugGroup: THREE.Group | null;
  deskBookStackGroup: THREE.Group | null;
  clockGroup: THREE.Group;
  framedArt: THREE.Group;
  framedArtInner: THREE.Group;
  meetTableGroup: THREE.Group;
  fallenCabInner: THREE.Group;
  gasPipeGroup: THREE.Group;
  clockMinuteHand: THREE.Object3D;
  clockHourHand: THREE.Object3D;
  emergencyGlowMat: THREE.MeshStandardMaterial;
  mainLight: THREE.PointLight;
  emergencyLight: THREE.PointLight;
  deskLampBulbMat: THREE.MeshStandardMaterial;
  exitSignMat: THREE.MeshStandardMaterial;
  windowGlassMat: THREE.MeshStandardMaterial;
  shelterDecalMats: THREE.MeshBasicMaterial[];
  skylineMesh: THREE.Group;
  windowCrackMesh: THREE.LineSegments;
  damageLayer: BuildingDamageLayer;
  dynamicProps: DynamicScatterProp[];
  medkitPos: { x: number; z: number };
  medkitGroup: THREE.Group;
  medkitTarget: THREE.Group;
  medkitStations: MedkitStation[];
}

export interface MedkitStation {
  id: string;
  label: string;
  x: number;
  z: number;
  group: THREE.Group;
  target: THREE.Group;
  minMedkitCount: number;
}

export interface OfficeMaterials {
  wall: THREE.MeshStandardMaterial;
  floor: THREE.MeshStandardMaterial;
  wood: THREE.MeshStandardMaterial;
  ceiling: THREE.MeshStandardMaterial;
  metal: THREE.MeshStandardMaterial;
  rug: THREE.MeshStandardMaterial;
  asphalt: THREE.MeshStandardMaterial;
  rubble: THREE.MeshStandardMaterial;
  fabric: THREE.MeshStandardMaterial;
}

function createSkylineTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0.0, '#0d1424');
  sky.addColorStop(0.36, '#1a2438');
  sky.addColorStop(0.62, '#3a3444');
  sky.addColorStop(0.8, '#8a5846');
  sky.addColorStop(1.0, '#2a2224');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Soft feathered dusk cloud wisps using radial gradients
  for (let i = 0; i < 14; i++) {
    const cx = ((i * 89) % (w + 80)) - 40;
    const cy = 140 + (i % 5) * 34;
    const rx = 140 + (i % 4) * 55;
    const ry = 22 + (i % 3) * 10;
    const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, rx);
    grad.addColorStop(0.0, 'rgba(224, 152, 112, 0.16)');
    grad.addColorStop(0.55, 'rgba(182, 120, 108, 0.06)');
    grad.addColorStop(1.0, 'rgba(182, 120, 108, 0.0)');
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    ctx.translate(-cx, -cy);
    ctx.fillStyle = grad;
    ctx.fillRect(cx - rx, cy - rx, rx * 2, rx * 2);
    ctx.restore();
  }

  let seed = 13;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const drawLayer = (
    color: string,
    minW: number,
    maxW: number,
    minH: number,
    maxH: number,
    windowAlpha: number,
  ) => {
    let x = -20;
    while (x < w + 40) {
      const bw = minW + rand() * (maxW - minW);
      const bh = minH + rand() * (maxH - minH);
      const by = h - bh;
      ctx.fillStyle = color;
      ctx.fillRect(x, by, bw, bh);

      if (rand() > 0.72) {
        ctx.fillRect(x + bw * 0.48, by - 22, 2.5, 22);
        ctx.fillStyle = 'rgba(235, 76, 62, 0.85)';
        ctx.fillRect(x + bw * 0.48 - 1, by - 25, 4.5, 4);
      }

      const cols = Math.floor((bw - 10) / 8);
      const rows = Math.floor((bh - 20) / 11);
      for (let r = 0; r < rows; r++) {
        if (rand() > 0.62) continue;
        for (let c = 0; c < cols; c++) {
          if (rand() > 0.56) {
            const warm = rand() > 0.3;
            ctx.fillStyle = warm
              ? `rgba(255, 208, 138, ${windowAlpha * (0.55 + rand() * 0.45)})`
              : `rgba(182, 212, 240, ${windowAlpha * (0.4 + rand() * 0.4)})`;
            ctx.fillRect(x + 6 + c * 8, by + 10 + r * 11, 4.5, 5.5);
          }
        }
      }
      x += bw + 4 + rand() * 14;
    }
  };

  drawLayer('#1d202b', 36, 78, 140, 290, 0.35);
  drawLayer('#12151d', 44, 92, 95, 245, 0.68);
  drawLayer('#0a0c11', 50, 110, 65, 175, 0.82);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createArtworkTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 384;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#d8d2c7';
  ctx.fillRect(0, 0, 512, 384);
  ctx.fillStyle = '#003a70';
  ctx.fillRect(58, 52, 190, 280);
  ctx.fillStyle = '#a85a3a';
  ctx.beginPath();
  ctx.arc(312, 190, 96, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#f1ece1';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(42, 260);
  ctx.lineTo(470, 145);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSignTexture(
  bgHex: string,
  borderHex: string,
  text: string,
  subtext?: string,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = subtext ? 192 : 144;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = borderHex;
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);

  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (subtext) {
    ctx.font = 'bold 54px sans-serif';
    ctx.fillText(text, canvas.width / 2, 74);
    ctx.font = 'bold 30px sans-serif';
    ctx.fillStyle = '#E2E8F0';
    ctx.fillText(subtext, canvas.width / 2, 134);
  } else {
    ctx.font = 'bold 56px sans-serif';
    ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createClockFaceTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#ebe6dc';
  ctx.beginPath();
  ctx.arc(128, 128, 124, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2;
    const isHour = i % 5 === 0;
    const r0 = isHour ? 92 : 106;
    const r1 = 114;
    ctx.strokeStyle = isHour ? '#1a1c20' : '#6c6e72';
    ctx.lineWidth = isHour ? 5 : 2;
    ctx.beginPath();
    ctx.moveTo(128 + Math.cos(a) * r0, 128 + Math.sin(a) * r0);
    ctx.lineTo(128 + Math.cos(a) * r1, 128 + Math.sin(a) * r1);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createShelterTapeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 128);

  // Safety Green (#009B4D) industrial corner tape
  ctx.strokeStyle = 'rgba(0, 155, 77, 0.85)';
  ctx.lineWidth = 6;
  const b = 10;
  const L = 34;

  ctx.beginPath();
  ctx.moveTo(b, b + L);
  ctx.lineTo(b, b);
  ctx.lineTo(b + L, b);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(256 - b - L, b);
  ctx.lineTo(256 - b, b);
  ctx.lineTo(256 - b, b + L);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(b, 128 - b - L);
  ctx.lineTo(b, 128 - b);
  ctx.lineTo(b + L, 128 - b);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(256 - b - L, 128 - b);
  ctx.lineTo(256 - b, 128 - b);
  ctx.lineTo(256 - b, 128 - b - L);
  ctx.stroke();

  ctx.fillStyle = 'rgba(0, 155, 77, 0.14)';
  ctx.fillRect(b + 4, b + 4, 256 - (b + 4) * 2, 128 - (b + 4) * 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createAssemblyPadTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 512);

  ctx.strokeStyle = '#009B4D';
  ctx.lineWidth = 18;
  ctx.beginPath();
  ctx.arc(256, 256, 232, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = 'rgba(0, 155, 77, 0.22)';
  ctx.beginPath();
  ctx.arc(256, 256, 222, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 42px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TITIK', 256, 226);
  ctx.fillText('KUMPUL', 256, 286);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMonitorScreenTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 288;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#002142';
  ctx.fillRect(0, 0, 512, 288);
  ctx.fillStyle = '#003a70';
  ctx.fillRect(0, 0, 512, 32);
  ctx.fillStyle = '#0072ce';
  ctx.fillRect(16, 11, 116, 10);

  ctx.strokeStyle = 'rgba(130, 195, 240, 0.25)';
  ctx.lineWidth = 1.5;
  for (let y = 52; y < 260; y += 26) {
    ctx.beginPath();
    ctx.moveTo(28, y);
    ctx.lineTo(484, y);
    ctx.stroke();
  }
  ctx.fillStyle = '#f5a623';
  ctx.fillRect(28, 60, 130, 14);
  ctx.fillStyle = '#0072ce';
  ctx.fillRect(28, 92, 210, 12);
  ctx.fillStyle = '#009b4d';
  ctx.fillRect(28, 118, 175, 10);

  ctx.strokeStyle = '#f5a623';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let x = 280; x < 480; x += 4) {
    const wy =
      195 + Math.sin(x * 0.14) * 20 * Math.exp(-Math.pow((x - 380) / 55, 2));
    if (x === 280) ctx.moveTo(x, wy);
    else ctx.lineTo(x, wy);
  }
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function addBoxMesh(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  castShadow = true,
  receiveShadow = true,
): THREE.Mesh {
  const geo = ensureUV2(new THREE.BoxGeometry(w, h, d));
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  parent.add(mesh);
  return mesh;
}

function buildSturdyDesk(
  mats: OfficeMaterials,
  x: number,
  z: number,
  width: number,
  depth: number,
  hasHeroProps: boolean,
  movableProps: MovableProp[],
  shelterDecalMats: THREE.MeshBasicMaterial[],
  shelterTapeTex: THREE.Texture,
  monitorTex: THREE.Texture,
): {
  group: THREE.Group;
  shelter: ShelterZone;
  solidLegs: AxisBox[];
  deskLampLight?: THREE.PointLight;
  deskLampBulbMat?: THREE.MeshStandardMaterial;
  deskLampGroup?: THREE.Group;
  deskMugGroup?: THREE.Group;
  deskBookStackGroup?: THREE.Group;
} {
  const group = new THREE.Group();
  group.position.set(x, 0, z);

  const height = 0.86;
  const topThickness = 0.055;
  const topY = height - topThickness / 2;

  addBoxMesh(group, width, topThickness, depth, mats.wood, 0, topY, 0, true, true);

  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: 0x22252a,
    roughness: 0.42,
    metalness: 0.72,
  });
  addBoxMesh(
    group,
    width - 0.06,
    0.025,
    depth - 0.06,
    darkTrimMat,
    0,
    height - topThickness - 0.0125,
    0,
    true,
    true,
  );

  const legW = 0.065;
  const legH = height - topThickness;
  const legOffsetX = width / 2 - 0.08;
  const legOffsetZ = depth / 2 - 0.09;

  for (const sx of [-1, 1]) {
    addBoxMesh(group, legW, legH, legW, mats.metal, sx * legOffsetX, legH / 2, -legOffsetZ);
    addBoxMesh(group, legW, legH, legW, mats.metal, sx * legOffsetX, legH / 2, legOffsetZ);
    addBoxMesh(group, legW, 0.045, depth - 0.14, mats.metal, sx * legOffsetX, 0.0225, 0);
    addBoxMesh(group, 0.04, 0.04, depth - 0.16, mats.metal, sx * legOffsetX, legH * 0.45, 0);
    const padMat = new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.92, metalness: 0.05 });
    addBoxMesh(group, 0.08, 0.014, 0.08, padMat, sx * legOffsetX, 0.007, -legOffsetZ, false, true);
    addBoxMesh(group, 0.08, 0.014, 0.08, padMat, sx * legOffsetX, 0.007, legOffsetZ, false, true);
  }

  addBoxMesh(
    group,
    width - 0.22,
    0.26,
    0.032,
    darkTrimMat,
    0,
    height - topThickness - 0.16,
    -depth / 2 + 0.08,
  );

  if (hasHeroProps) {
    const pedX = -width / 2 + 0.27;
    const pedMat = new THREE.MeshStandardMaterial({ color: 0x4b3526, roughness: 0.62, metalness: 0.04 });
    addBoxMesh(group, 0.36, 0.56, depth - 0.24, pedMat, pedX, 0.28, 0);
    const handleMat = new THREE.MeshStandardMaterial({ color: 0xc2c6cc, roughness: 0.28, metalness: 0.88 });
    for (let d = 0; d < 3; d++) {
      addBoxMesh(group, 0.16, 0.018, 0.025, handleMat, pedX, 0.18 + d * 0.16, (depth - 0.24) / 2 + 0.012);
    }
  }

  const decalMat = new THREE.MeshBasicMaterial({
    map: shelterTapeTex,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  shelterDecalMats.push(decalMat);
  const bayWidth = hasHeroProps ? width - 0.55 : width - 0.24;
  const bayOffsetX = hasHeroProps ? 0.18 : 0;
  const decal = new THREE.Mesh(
    new THREE.PlaneGeometry(bayWidth, depth - 0.12),
    decalMat,
  );
  decal.rotation.x = -Math.PI / 2;
  decal.position.set(bayOffsetX, 0.012, 0);
  group.add(decal);

  let deskLampLight: THREE.PointLight | undefined;
  let deskLampBulbMat: THREE.MeshStandardMaterial | undefined;
  let deskLampGroup: THREE.Group | undefined;
  let deskMugGroup: THREE.Group | undefined;
  let deskBookStackGroup: THREE.Group | undefined;

  if (hasHeroProps) {
    const monitor = new THREE.Group();
    monitor.position.set(x + 0.1, height, z - 0.24);
    const screenMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: monitorTex,
      emissive: 0x0066b3,
      emissiveMap: monitorTex,
      emissiveIntensity: 0.65,
      roughness: 0.22,
      metalness: 0.1,
    });
    const bezelMat = new THREE.MeshStandardMaterial({ color: 0x1a1d22, roughness: 0.48, metalness: 0.45 });
    addBoxMesh(monitor, 0.26, 0.018, 0.18, bezelMat, 0, 0.009, 0);
    addBoxMesh(monitor, 0.045, 0.22, 0.032, bezelMat, 0, 0.12, -0.04);
    addBoxMesh(monitor, 0.68, 0.4, 0.032, bezelMat, 0, 0.31, -0.01);
    const displayPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.64, 0.36), screenMat);
    displayPlane.position.set(0, 0.31, 0.007);
    monitor.add(displayPlane);
    movableProps.push({
      mesh: monitor,
      homePos: monitor.position.clone(),
      homeRot: monitor.rotation.clone(),
      velX: 0,
      velZ: 0,
      tiltZ: 0,
      tiltX: 0,
      mass: 2.2,
      fallen: false,
    });

    const kb = new THREE.Group();
    kb.position.set(x + 0.1, height, z + 0.12);
    addBoxMesh(kb, 0.44, 0.018, 0.15, bezelMat, 0, 0.009, 0, true, true);
    const keycapMat = new THREE.MeshStandardMaterial({ color: 0x2a2e35, roughness: 0.65, metalness: 0.1 });
    addBoxMesh(kb, 0.41, 0.008, 0.12, keycapMat, 0, 0.02, 0, false, true);
    movableProps.push({
      mesh: kb,
      homePos: kb.position.clone(),
      homeRot: kb.rotation.clone(),
      velX: 0,
      velZ: 0,
      tiltZ: 0,
      tiltX: 0,
      mass: 0.9,
      fallen: false,
    });

    const mug = new THREE.Group();
    mug.position.set(x + 0.56, height, z + 0.14);
    deskMugGroup = mug;
    const ceramicMat = new THREE.MeshStandardMaterial({ color: 0xd9d2c5, roughness: 0.25, metalness: 0.05 });
    const mugBody = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.04, 0.105, 16), ceramicMat);
    mugBody.position.y = 0.0525;
    mugBody.castShadow = true;
    mug.add(mugBody);
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.007, 8, 14, Math.PI), ceramicMat);
    handle.rotation.z = -Math.PI / 2;
    handle.position.set(0.04, 0.054, 0);
    mug.add(handle);
    movableProps.push({
      mesh: mug,
      homePos: mug.position.clone(),
      homeRot: mug.rotation.clone(),
      velX: 0,
      velZ: 0,
      tiltZ: 0,
      tiltX: 0,
      mass: 0.35,
      fallen: false,
    });

    const lamp = new THREE.Group();
    lamp.position.set(x - 0.58, height, z - 0.18);
    deskLampGroup = lamp;
    const lampMat = new THREE.MeshStandardMaterial({ color: 0x282b30, roughness: 0.38, metalness: 0.78 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.105, 0.024, 18), lampMat);
    base.position.y = 0.012;
    lamp.add(base);
    addBoxMesh(lamp, 0.022, 0.34, 0.022, lampMat, -0.02, 0.18, 0);
    const arm = addBoxMesh(lamp, 0.26, 0.02, 0.02, lampMat, 0.08, 0.36, 0);
    arm.rotation.z = 0.24;
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.12, 18, 1, true), lampMat);
    shade.material.side = THREE.DoubleSide;
    shade.position.set(0.21, 0.34, 0);
    shade.rotation.z = 0.22;
    lamp.add(shade);

    deskLampBulbMat = new THREE.MeshStandardMaterial({
      color: 0xffecd0,
      emissive: 0xffb86c,
      emissiveIntensity: 2.2,
      roughness: 0.2,
    });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 10), deskLampBulbMat);
    bulb.position.set(0.21, 0.31, 0);
    lamp.add(bulb);

    movableProps.push({
      mesh: lamp,
      homePos: lamp.position.clone(),
      homeRot: lamp.rotation.clone(),
      velX: 0,
      velZ: 0,
      tiltZ: 0,
      tiltX: 0,
      mass: 1.4,
      fallen: false,
    });
  } else {
    const bookStack = new THREE.Group();
    bookStack.position.set(x - 0.38, height, z - 0.12);
    deskBookStackGroup = bookStack;
    const bColors = [0x003a70, 0x009b4d, 0x9c8256];
    bColors.forEach((c, idx) => {
      const mat = new THREE.MeshStandardMaterial({ color: c, roughness: 0.78, metalness: 0.05 });
      const b = addBoxMesh(bookStack, 0.26 - idx * 0.02, 0.042, 0.19, mat, 0, 0.021 + idx * 0.042, 0);
      b.rotation.y = (idx - 1) * 0.12;
    });
    movableProps.push({
      mesh: bookStack,
      homePos: bookStack.position.clone(),
      homeRot: bookStack.rotation.clone(),
      velX: 0,
      velZ: 0,
      tiltZ: 0,
      tiltX: 0,
      mass: 0.9,
      fallen: false,
    });
  }

  const baseY = FLOOR_ELEVATION.floor5;
  const shelter: ShelterZone = {
    id: hasHeroProps ? 'desk-hero' : 'desk-secondary',
    minX: x + bayOffsetX - bayWidth / 2,
    maxX: x + bayOffsetX + bayWidth / 2,
    minZ: z - depth / 2 + 0.08,
    maxZ: z + depth / 2 - 0.08,
    topY: height - topThickness,
    baseY,
  };

  const solidLegs: AxisBox[] = [
    {
      id: `${shelter.id}-leg-l`,
      minX: x - legOffsetX - 0.06,
      maxX: x - legOffsetX + (hasHeroProps ? 0.38 : 0.06),
      minZ: z - depth / 2,
      maxZ: z + depth / 2,
      minY: baseY,
      maxY: baseY + 1.2,
      floor: 'floor5',
    },
    {
      id: `${shelter.id}-leg-r`,
      minX: x + legOffsetX - 0.06,
      maxX: x + legOffsetX + 0.06,
      minZ: z - depth / 2,
      maxZ: z + depth / 2,
      minY: baseY,
      maxY: baseY + 1.2,
      floor: 'floor5',
    },
  ];

  return {
    group,
    shelter,
    solidLegs,
    deskLampLight,
    deskLampBulbMat,
    deskLampGroup,
    deskMugGroup,
    deskBookStackGroup,
  };
}

function buildOfficeChair(mats: OfficeMaterials, x: number, z: number, rotY: number): THREE.Group {
  const chair = new THREE.Group();
  chair.position.set(x, 0, z);
  chair.rotation.y = rotY;

  const fabricMat = new THREE.MeshStandardMaterial({ color: 0x262a31, roughness: 0.92, metalness: 0.02 });
  const plasticMat = new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.56, metalness: 0.15 });

  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const arm = addBoxMesh(chair, 0.31, 0.028, 0.036, mats.metal, Math.cos(a) * 0.15, 0.068, Math.sin(a) * 0.15);
    arm.rotation.y = -a;
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.022, 12), plasticMat);
    wheel.rotation.x = Math.PI / 2;
    wheel.position.set(Math.cos(a) * 0.28, 0.026, Math.sin(a) * 0.28);
    chair.add(wheel);
  }

  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, 0.39, 14), mats.metal);
  stem.position.y = 0.26;
  stem.castShadow = true;
  chair.add(stem);

  addBoxMesh(chair, 0.5, 0.075, 0.48, fabricMat, 0, 0.47, 0);
  addBoxMesh(chair, 0.44, 0.025, 0.42, plasticMat, 0, 0.425, 0);
  addBoxMesh(chair, 0.06, 0.34, 0.035, mats.metal, 0, 0.64, 0.23);
  addBoxMesh(chair, 0.44, 0.46, 0.055, fabricMat, 0, 0.78, 0.2);

  for (const sx of [-1, 1]) {
    addBoxMesh(chair, 0.035, 0.2, 0.04, plasticMat, sx * 0.26, 0.58, 0.02);
    addBoxMesh(chair, 0.06, 0.028, 0.28, plasticMat, sx * 0.26, 0.69, 0.02);
  }
  return chair;
}

function buildTallBookshelf(mats: OfficeMaterials, x: number, z: number): THREE.Group {
  const group = new THREE.Group();
  group.position.set(x, 0, z);

  const w = 0.48;
  const h = 2.38;
  const d = 1.9;

  addBoxMesh(group, 0.04, h, d, mats.metal, -w / 2 + 0.02, h / 2, 0);
  addBoxMesh(group, 0.04, h, d, mats.metal, w / 2 - 0.02, h / 2, 0);
  addBoxMesh(group, 0.03, h, d, mats.wood, w / 2 - 0.035, h / 2, 0);

  const shelfLevels = [0.08, 0.56, 1.04, 1.52, 2.0, 2.34];
  const binderColors = [0x003a70, 0x7c3e32, 0x007a3d, 0x998055, 0x2c323b, 0x0072ce];

  shelfLevels.forEach((sy, idx) => {
    addBoxMesh(group, w, 0.036, d, mats.wood, 0, sy, 0);
    if (idx < shelfLevels.length - 1) {
      let bz = -d / 2 + 0.14;
      let bi = idx * 7;
      while (bz < d / 2 - 0.14) {
        if (bi % 5 === 3) {
          bz += 0.14;
          bi++;
          continue;
        }
        const bw = 0.065 + ((bi * 17) % 10) * 0.005;
        const bh = 0.28 + ((bi * 13) % 8) * 0.015;
        const mat = new THREE.MeshStandardMaterial({
          color: binderColors[bi % binderColors.length],
          roughness: 0.78,
          metalness: 0.05,
        });
        const book = addBoxMesh(group, 0.28, bh, bw, mat, -0.02, sy + 0.018 + bh / 2, bz);
        if (bi % 4 === 0) book.rotation.x = 0.08;
        bz += bw + 0.02;
        bi++;
      }
    }
  });
  return group;
}

function buildPendantLamp(mats: OfficeMaterials, x: number, z: number): PendantFixture {
  const pivot = new THREE.Group();
  pivot.position.set(x, ROOM_HEIGHT, z);

  const drop = 0.78;
  const cableGeo = new THREE.CylinderGeometry(0.007, 0.007, drop, 6);
  const rosetteGeo = new THREE.CylinderGeometry(0.032, 0.036, 0.024, 12);
  for (const sx of [-0.55, 0.55]) {
    const rosette = new THREE.Mesh(rosetteGeo, mats.metal);
    rosette.position.set(sx, -0.012, 0);
    pivot.add(rosette);
    const cable = new THREE.Mesh(cableGeo, mats.metal);
    cable.position.set(sx, -drop / 2, 0);
    pivot.add(cable);
  }

  const fixtureGroup = new THREE.Group();
  fixtureGroup.position.set(0, -drop - 0.075, 0);
  addBoxMesh(fixtureGroup, 1.55, 0.075, 0.19, mats.metal, 0, 0.04, 0, true, false);
  pivot.add(fixtureGroup);

  const emissiveMat = new THREE.MeshStandardMaterial({
    color: 0xfff4e0,
    emissive: 0xffd7a8,
    emissiveIntensity: 2.3,
    roughness: 0.25,
    metalness: 0.0,
  });
  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.02, 0.11), emissiveMat);
  diffuser.position.set(0, -drop - 0.074, 0);
  pivot.add(diffuser);

  return { pivot, fixtureGroup, emissiveMat, angleX: 0, angleZ: 0, velX: 0, velZ: 0 };
}

function buildPottedPlant(x: number, z: number): THREE.Group {
  const group = new THREE.Group();
  group.position.set(x, 0, z);

  const potMat = new THREE.MeshStandardMaterial({ color: 0x3b3835, roughness: 0.85, metalness: 0.04 });
  const soilMat = new THREE.MeshStandardMaterial({ color: 0x261e18, roughness: 0.96, metalness: 0.0 });
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x3c4d30, roughness: 0.82, metalness: 0.02 });
  const leafMat = new THREE.MeshStandardMaterial({
    color: 0x2e5a37,
    roughness: 0.48,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });

  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.44, 16), potMat);
  pot.position.y = 0.22;
  pot.castShadow = true;
  pot.receiveShadow = true;
  group.add(pot);

  const soil = new THREE.Mesh(new THREE.CircleGeometry(0.225, 16), soilMat);
  soil.rotation.x = -Math.PI / 2;
  soil.position.y = 0.425;
  group.add(soil);

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + (i % 2) * 0.2;
    const h = 0.45 + (i % 3) * 0.18;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, h, 8), stemMat);
    stem.position.set(Math.cos(a) * 0.08, 0.42 + h * 0.42, Math.sin(a) * 0.08);
    stem.rotation.z = -Math.cos(a) * 0.34;
    stem.rotation.x = Math.sin(a) * 0.34;
    group.add(stem);

    const leaf = new THREE.Mesh(new THREE.CircleGeometry(0.14 + (i % 2) * 0.04, 10), leafMat);
    leaf.scale.set(1.0, 1.45, 1.0);
    leaf.position.set(Math.cos(a) * 0.24, 0.46 + h * 0.8, Math.sin(a) * 0.24);
    leaf.rotation.x = -Math.PI / 2 + 0.52;
    leaf.rotation.z = -a;
    leaf.castShadow = true;
    group.add(leaf);
  }
  return group;
}

export function buildOutdoorTree(x: number, z: number, scale = 1): THREE.Group {
  const tree = new THREE.Group();
  tree.position.set(x, 0, z);
  tree.scale.setScalar(scale);

  const barkMat = new THREE.MeshStandardMaterial({ color: 0x4a392c, roughness: 0.92, metalness: 0.0 });
  const leafMatA = new THREE.MeshStandardMaterial({ color: 0x265432, roughness: 0.82, metalness: 0.02 });
  const leafMatB = new THREE.MeshStandardMaterial({ color: 0x1e4429, roughness: 0.86, metalness: 0.02 });

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 2.2, 10), barkMat);
  trunk.position.y = 1.1;
  trunk.castShadow = true;
  tree.add(trunk);

  const blobs = [
    { x: 0, y: 2.9, z: 0, r: 1.05, m: leafMatA },
    { x: 0.65, y: 2.5, z: 0.3, r: 0.72, m: leafMatB },
    { x: -0.6, y: 2.55, z: -0.25, r: 0.78, m: leafMatA },
    { x: 0.1, y: 3.55, z: -0.15, r: 0.68, m: leafMatB },
  ];
  blobs.forEach((b) => {
    const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(b.r, 1), b.m);
    crown.position.set(b.x, b.y, b.z);
    crown.castShadow = true;
    tree.add(crown);
  });
  return tree;
}

export function buildFloorDecal(
  kind: 'scorch' | 'injury',
  x: number,
  z: number,
  radius = 0.65,
): THREE.Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 128, 128);
    if (kind === 'scorch') {
      const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
      grad.addColorStop(0, 'rgba(12, 12, 14, 0.92)');
      grad.addColorStop(0.45, 'rgba(28, 24, 20, 0.72)');
      grad.addColorStop(0.75, 'rgba(55, 42, 32, 0.35)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 128, 128);
      for (let i = 0; i < 10; i++) {
        const ang = (i / 10) * Math.PI * 2 + i * 0.4;
        const r = 18 + (i % 3) * 14;
        ctx.fillStyle = 'rgba(18, 14, 12, 0.35)';
        ctx.beginPath();
        ctx.arc(64 + Math.cos(ang) * r, 64 + Math.sin(ang) * r, 8 + (i % 4) * 3, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 52);
      grad.addColorStop(0, 'rgba(115, 16, 18, 0.78)');
      grad.addColorStop(0.45, 'rgba(92, 14, 16, 0.52)');
      grad.addColorStop(0.78, 'rgba(72, 14, 14, 0.18)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 128, 128);
      for (let i = 0; i < 7; i++) {
        const ang = i * 1.15;
        const r = 22 + (i % 3) * 11;
        ctx.fillStyle = 'rgba(110, 16, 16, 0.48)';
        ctx.beginPath();
        ctx.arc(64 + Math.cos(ang) * r, 64 + Math.sin(ang) * r, 3 + (i % 3) * 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(radius, 20), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, 0.016, z);
  return mesh;
}

export function buildMedkitGroup(
  x: number,
  y: number,
  z: number,
): { group: THREE.Group; boxTarget: THREE.Group } {
  const group = new THREE.Group();
  group.position.set(x, y, z);

  const boxMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35, metalness: 0.08 });
  const redCrossMat = new THREE.MeshStandardMaterial({
    color: 0xd92d20,
    emissive: 0xd92d20,
    emissiveIntensity: 0.45,
    roughness: 0.3,
  });
  const handleMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.4 });

  // Grounded steel pedestal stand + safety floor ring (preserved when boxTarget swaps to Poly Haven medical_box)
  addBoxMesh(group, 0.55, 0.62, 0.42, handleMat, 0, 0.31, 0, false, true);
  addBoxMesh(group, 0.6, 0.04, 0.46, handleMat, 0, 0.61, 0, false, true);

  const boxTarget = new THREE.Group();
  boxTarget.position.set(0, 0.62, 0);
  addBoxMesh(boxTarget, 0.44, 0.14, 0.32, boxMat, 0, 0.07, 0, false, true);
  addBoxMesh(boxTarget, 0.14, 0.02, 0.045, redCrossMat, 0, 0.145, 0, false, false);
  addBoxMesh(boxTarget, 0.045, 0.02, 0.14, redCrossMat, 0, 0.145, 0, false, false);
  group.add(boxTarget);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.32, 0.42, 24),
    new THREE.MeshBasicMaterial({ color: 0x009b4d, side: THREE.DoubleSide, transparent: true, opacity: 0.75 }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.025;
  group.add(ring);

  return { group, boxTarget };
}

/**
 * Industrial spoked gate valve handwheel (rim + 4 cross spokes + center hub + stem).
 */
export function buildValveWheel(radius = 0.15): THREE.Group {
  const wheel = new THREE.Group();
  const redMat = new THREE.MeshStandardMaterial({ color: 0xd92d20, roughness: 0.38, metalness: 0.35 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.82 });
  const rim = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.022, 10, 22), redMat);
  wheel.add(rim);
  const spokeGeo = new THREE.CylinderGeometry(0.012, 0.012, radius * 1.92, 8);
  const spokeA = new THREE.Mesh(spokeGeo, redMat);
  wheel.add(spokeA);
  const spokeB = new THREE.Mesh(spokeGeo, redMat);
  spokeB.rotation.z = Math.PI / 2;
  wheel.add(spokeB);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.048, 6), steelMat);
  hub.rotation.x = Math.PI / 2;
  wheel.add(hub);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.12, 8), steelMat);
  stem.rotation.x = Math.PI / 2;
  stem.position.z = 0.06;
  wheel.add(stem);
  return wheel;
}

/**
 * Reusable 1-story switchback stairwell tower (West x in [-9.2, -5.0], East x in [5.2, 9.4], z in [3.8, 8.2]).
 * Connects yTop <-> yMid <-> yBot with real concrete steps, safety yellow nosing, soffits, handrails, and signs.
 */
export function buildSwitchbackStairwell(
  id: string,
  mats: OfficeMaterials,
  side: 'west' | 'east',
  yTop: number,
  yBot: number,
  fromLabel: string,
  toLabel: string,
  includeTopCeiling: boolean,
): StairwellResult {
  const group = new THREE.Group();
  group.name = id;

  const yMid = (yTop + yBot) * 0.5;
  const H = 3.35;
  const shaftBot = yBot;
  const shaftTop = yTop + H;
  const shaftH = shaftTop - shaftBot;
  const shaftMidY = (shaftBot + shaftTop) * 0.5;

  const stepMat = new THREE.MeshStandardMaterial({
    color: 0x4b5159,
    roughness: 0.92,
    metalness: 0.04,
    roughnessMap: mats.wall.roughnessMap,
    normalMap: mats.wall.normalMap,
    normalScale: new THREE.Vector2(0.18, 0.18),
  });
  const noseMat = new THREE.MeshStandardMaterial({
    color: 0x7d6c45,
    roughness: 0.85,
    metalness: 0.05,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const railMat = new THREE.MeshStandardMaterial({ color: 0x5c6876, roughness: 0.42, metalness: 0.72 });
  const postMat = new THREE.MeshStandardMaterial({ color: 0x3b4450, roughness: 0.5, metalness: 0.68 });
  const stripMat = new THREE.MeshStandardMaterial({
    color: 0xfef3dc,
    emissive: 0xffd29d,
    emissiveIntensity: 0.48,
    roughness: 0.35,
  });

  const occluders: THREE.Object3D[] = [];
  const addSolidPart = (
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    asOccluder = true,
  ) => {
    const m = addBoxMesh(group, w, h, d, mat, x, y, z, false, true);
    if (asOccluder) occluders.push(m);
    return m;
  };

  const isWest = side === 'west';
  const shaftMinX = isWest ? -9.2 : 5.2;
  const shaftMaxX = isWest ? -5.0 : 9.4;
  const shaftMidX = (shaftMinX + shaftMaxX) * 0.5;
  const innerDoorX = isWest ? -5.0 : 5.2;
  const outerEndX = isWest ? -9.2 : 9.4;

  // Outer perimeter walls spanning full height [shaftBot, shaftTop]
  addSolidPart(0.24, shaftH, 4.4, mats.wall, outerEndX + (isWest ? -0.12 : 0.12), shaftMidY, 6.0);
  addSolidPart(4.4, shaftH, 0.24, mats.wall, shaftMidX, shaftMidY, 3.8 - 0.12);
  addSolidPart(4.4, shaftH, 0.24, mats.wall, shaftMidX, shaftMidY, 8.2 + 0.12);

  // Inner corridor-facing wall (x = innerDoorX) split cleanly for top doorway (z in [4.1, 5.7]) & bottom doorway (z in [6.3, 7.9])
  // Lower level portion [yBot, yBot + 3.5]
  addSolidPart(0.22, 3.5, 2.5, mats.wall, innerDoorX, yBot + 1.75, 5.05); // blocks z in [3.8, 6.3]
  addSolidPart(0.22, 1.1, 1.9, mats.wall, innerDoorX, yBot + 2.95, 7.1); // lintel above z in [6.3, 7.9]
  addSolidPart(0.22, 3.5, 0.4, mats.wall, innerDoorX, yBot + 1.75, 8.05);
  // Upper level portion [yTop, yTop + H]
  addSolidPart(0.22, H, 0.35, mats.wall, innerDoorX, yTop + H * 0.5, 3.95);
  addSolidPart(0.22, 0.95, 1.7, mats.wall, innerDoorX, yTop + 2.88, 4.9); // lintel above z in [4.1, 5.7]
  addSolidPart(0.22, H, 2.55, mats.wall, innerDoorX, yTop + H * 0.5, 6.95); // blocks z in [5.7, 8.2]

  // Bottom slab & top roof cap
  addSolidPart(4.4, 0.14, 4.4, mats.floor, shaftMidX, yBot - 0.07, 6.0);
  if (includeTopCeiling) {
    addSolidPart(4.4, 0.16, 4.4, mats.ceiling, shaftMidX, shaftTop + 0.08, 6.0);
  } else {
    addSolidPart(4.4, 0.14, 4.4, mats.ceiling, shaftMidX, shaftTop - 0.07, 6.0);
  }

  // Center Divider Wall separating North Flight 1 (z <= 5.7) and South Flight 2 (z >= 6.3)
  const divMinX = isWest ? -8.02 : 5.2;
  const divMaxX = isWest ? -5.0 : 8.22;
  const divW = divMaxX - divMinX;
  const divCenterX = (divMinX + divMaxX) * 0.5;
  addSolidPart(divW, shaftH, 0.48, mats.wall, divCenterX, shaftMidY, 6.0);

  // Landings (top at yTop, mid at yMid, bottom at yBot)
  const topLandX = isWest ? -5.38 : 5.58;
  const midLandX = isWest ? -8.62 : 8.82;
  addSolidPart(0.95, 0.14, 1.66, mats.floor, topLandX, yTop - 0.07, 4.9);
  addSolidPart(1.12, 0.16, 3.86, mats.floor, midLandX, yMid - 0.08, 6.0);
  addSolidPart(0.95, 0.14, 1.66, mats.floor, topLandX, yBot - 0.07, 7.1);

  // Concrete Stair Steps & Sloped Soffits
  const buildFlightSteps = (
    flightZ: number,
    xStart: number,
    xEnd: number,
    yStart: number,
    yEnd: number,
  ) => {
    const steps = 10;
    const dx = xEnd - xStart;
    const dy = yEnd - yStart;
    const stepW = Math.abs(dx) / steps;
    const dirSign = Math.sign(dx);

    for (let i = 0; i < steps; i++) {
      const tMid = (i + 0.5) / steps;
      const tTop = (i + 1) / steps;
      const sx = xStart + dx * tMid;
      const sy = yStart + dy * tTop;
      // Non-overlapping step blocks to eliminate z-fighting stripes
      addBoxMesh(group, Math.max(0.05, stepW - 0.004), 0.18, 1.58, stepMat, sx, sy - 0.09, flightZ, false, true);
      addBoxMesh(
        group,
        0.028,
        0.012,
        1.52,
        noseMat,
        sx + dirSign * (stepW * 0.44),
        sy + 0.008,
        flightZ,
        false,
        false,
      );
    }

    // Sloped concrete soffit under flight
    const len = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    const soffit = new THREE.Mesh(ensureUV2(new THREE.BoxGeometry(len, 0.18, 1.58)), mats.wall);
    soffit.position.set((xStart + xEnd) * 0.5, (yStart + yEnd) * 0.5 - 0.2, flightZ);
    soffit.rotation.z = angle;
    group.add(soffit);
    occluders.push(soffit);

    // Wall-mounted steel grab rail tucked cleanly on the center divider wall face
    const innerRailZ = flightZ < 6.0 ? 5.64 : 6.36;
    const bracketZ = flightZ < 6.0 ? 5.71 : 6.29;
    const railMidX = (xStart + xEnd) * 0.5;
    const railMidY = (yStart + yEnd) * 0.5 + 0.92;
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, len + 0.12, 10), railMat);
    rail.position.set(railMidX, railMidY, innerRailZ);
    rail.rotation.z = angle - Math.PI / 2;
    group.add(rail);

    const bracketCount = 4;
    for (let b = 0; b < bracketCount; b++) {
      const t = (b + 0.5) / bracketCount;
      const bx = xStart + dx * t;
      const by = yStart + dy * t + 0.92;
      addBoxMesh(group, 0.036, 0.036, 0.14, postMat, bx, by, bracketZ, false, false);
    }
  };

  if (isWest) {
    buildFlightSteps(4.9, -5.7, -8.15, yTop, yMid);
    buildFlightSteps(7.1, -8.15, -5.7, yMid, yBot);
  } else {
    buildFlightSteps(4.9, 5.9, 8.35, yTop, yMid);
    buildFlightSteps(7.1, 8.35, 5.9, yMid, yBot);
  }

  // Clean horizontal recessed sconces mounted flush against the stairwell walls & mid-landing ceiling
  addBoxMesh(group, 0.18, 0.04, 2.2, stripMat, midLandX, yMid + 2.75, 6.0, false, false);
  addBoxMesh(
    group,
    0.04,
    0.075,
    0.92,
    stripMat,
    outerEndX + (isWest ? 0.03 : -0.03),
    yMid + 2.4,
    6.0,
    false,
    false,
  );
  addBoxMesh(group, 0.95, 0.055, 0.04, stripMat, shaftMidX, yTop + 2.55, 3.84, false, false);
  addBoxMesh(group, 0.95, 0.055, 0.04, stripMat, shaftMidX, yBot + 2.55, 8.16, false, false);

  const midSignTex = createSignTexture('#009B4D', '#FFFFFF', `TURUN ↓ ${toLabel}`, `DARI ${fromLabel}`);
  const midSignMat = new THREE.MeshStandardMaterial({
    map: midSignTex,
    emissive: 0x009b4d,
    emissiveMap: midSignTex,
    emissiveIntensity: 0.95,
    roughness: 0.3,
  });
  addBoxMesh(
    group,
    0.06,
    0.46,
    1.45,
    midSignMat,
    outerEndX + (isWest ? 0.04 : -0.04),
    yMid + 1.85,
    6.0,
    false,
    false,
  );

  const exitSignTex = createSignTexture('#003A70', '#009B4D', toLabel, '↑ KELUAR TANGGA');
  const exitSignMat = new THREE.MeshStandardMaterial({
    map: exitSignTex,
    emissive: 0x004c92,
    emissiveMap: exitSignTex,
    emissiveIntensity: 0.8,
    roughness: 0.3,
  });
  addBoxMesh(group, 0.06, 0.38, 1.25, exitSignMat, innerDoorX + (isWest ? -0.14 : 0.14), yBot + 2.48, 7.1, false, false);

  const walkableZones: WalkableZone3D[] = isWest
    ? [
        { id: `${id}-top`, minX: -5.95, maxX: -4.45, minZ: 4.26, maxZ: 5.42, y: yTop },
        { id: `${id}-f1`, minX: -8.35, maxX: -5.55, minZ: 4.26, maxZ: 5.42, y: yTop, rampAxis: 'x', yStart: yMid, yEnd: yTop },
        { id: `${id}-mid`, minX: -8.98, maxX: -7.95, minZ: 4.26, maxZ: 7.74, y: yMid },
        { id: `${id}-f2`, minX: -8.35, maxX: -5.55, minZ: 6.58, maxZ: 7.74, y: yMid, rampAxis: 'x', yStart: yMid, yEnd: yBot },
        { id: `${id}-bot`, minX: -5.95, maxX: -4.45, minZ: 6.58, maxZ: 7.74, y: yBot },
      ]
    : [
        { id: `${id}-top`, minX: 4.65, maxX: 6.15, minZ: 4.26, maxZ: 5.42, y: yTop },
        { id: `${id}-f1`, minX: 5.75, maxX: 8.55, minZ: 4.26, maxZ: 5.42, y: yTop, rampAxis: 'x', yStart: yTop, yEnd: yMid },
        { id: `${id}-mid`, minX: 8.15, maxX: 9.18, minZ: 4.26, maxZ: 7.74, y: yMid },
        { id: `${id}-f2`, minX: 5.75, maxX: 8.55, minZ: 6.58, maxZ: 7.74, y: yMid, rampAxis: 'x', yStart: yBot, yEnd: yMid },
        { id: `${id}-bot`, minX: 4.65, maxX: 6.15, minZ: 6.58, maxZ: 7.74, y: yBot },
      ];

  const solidObstacles: AxisBox[] = [
    {
      id: `${id}-center-divider`,
      minX: divMinX - 0.04,
      maxX: divMaxX + 0.04,
      minZ: 5.58,
      maxZ: 6.42,
      minY: shaftBot,
      maxY: shaftTop,
    },
    {
      id: `${id}-north-wall`,
      minX: shaftMinX - 0.15,
      maxX: shaftMaxX + 0.15,
      minZ: 3.68,
      maxZ: 4.14,
      minY: shaftBot,
      maxY: shaftTop,
    },
    {
      id: `${id}-south-wall`,
      minX: shaftMinX - 0.15,
      maxX: shaftMaxX + 0.15,
      minZ: 7.86,
      maxZ: 8.32,
      minY: shaftBot,
      maxY: shaftTop,
    },
    {
      id: `${id}-outer-wall`,
      minX: isWest ? -9.4 : 9.32,
      maxX: isWest ? -9.12 : 9.6,
      minZ: 3.7,
      maxZ: 8.3,
      minY: shaftBot,
      maxY: shaftTop,
    },
  ];

  return { group, walkableZones, solidObstacles, occluders };
}

/**
 * Builds Floor 5 (top floor, y = 14.0m) office & evacuation corridor connected to West Stairwell -> Floor 4.
 */
export function buildOfficeScene(
  rootScene: THREE.Scene,
  mats: OfficeMaterials,
  isSoftwareGl: boolean,
  particleTex?: THREE.Texture,
): OfficeSceneObjects {
  const elev = FLOOR_ELEVATION.floor5;
  const floor5Group = new THREE.Group();
  floor5Group.name = 'floor5Group';
  floor5Group.position.y = elev;
  rootScene.add(floor5Group);
  const scene = floor5Group;

  const movableProps: MovableProp[] = [];
  const ceilingTiles: CeilingTileItem[] = [];
  const shelterDecalMats: THREE.MeshBasicMaterial[] = [];
  const shelters: ShelterZone[] = [];
  const solidObstacles: AxisBox[] = [];

  const shelterTapeTex = createShelterTapeTexture();
  const monitorTex = createMonitorScreenTexture();

  // Floor (Office + Corridor continuous tile — extended 3.0m northward for freer movement & dodging)
  const F5_NORTH_EXT = 3.0;
  const f5MinZ = -ROOM_HALF_D - F5_NORTH_EXT; // -6.8
  const f5Depth = ROOM_HALF_D - f5MinZ; // 10.6
  const f5MidZ = (f5MinZ + ROOM_HALF_D) / 2; // -1.5

  const floorGeo = ensureUV2(new THREE.PlaneGeometry(ROOM_HALF_W * 2, f5Depth));
  const floor = new THREE.Mesh(floorGeo, mats.floor);
  floor.rotation.x = -Math.PI / 2;
  floor.position.z = f5MidZ;
  floor.receiveShadow = true;
  scene.add(floor);

  // Woven Area Rug in center-west office zone
  const rugGeo = ensureUV2(new THREE.BoxGeometry(4.4, 0.024, 4.6));
  const rug = new THREE.Mesh(rugGeo, mats.rug);
  rug.position.set(-1.35, 0.012, 0.75);
  rug.receiveShadow = true;
  scene.add(rug);

  // Ceiling slab backing
  const plenumMat = new THREE.MeshStandardMaterial({ color: 0x1b1e22, roughness: 0.94, metalness: 0.08 });
  const plenum = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_HALF_W * 2, f5Depth), plenumMat);
  plenum.rotation.x = Math.PI / 2;
  plenum.position.set(0, ROOM_HEIGHT + 0.14, f5MidZ);
  scene.add(plenum);

  // Acoustic Ceiling Tiles
  const cols = 4;
  const rows = 5;
  const tileW = (ROOM_HALF_W * 2) / cols;
  const tileD = f5Depth / rows;
  const tileGeo = ensureUV2(new THREE.BoxGeometry(tileW - 0.04, 0.04, tileD - 0.04));

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const tx = -ROOM_HALF_W + tileW * (c + 0.5);
      const tz = f5MinZ + tileD * (r + 0.5);
      const tile = new THREE.Mesh(tileGeo, mats.ceiling);
      tile.position.set(tx, ROOM_HEIGHT, tz);
      tile.receiveShadow = true;
      scene.add(tile);
      ceilingTiles.push({
        mesh: tile,
        homeY: ROOM_HEIGHT,
        fallen: false,
        velY: 0,
        rotSpeedX: Math.sin(r * 3 + c) * 0.9 || 0.5,
        rotSpeedZ: Math.cos(c * 4 + r) * 0.9 || -0.4,
      });
    }
  }

  for (let c = 0; c <= cols; c++) {
    const x = -ROOM_HALF_W + tileW * c;
    addBoxMesh(scene, 0.05, 0.05, f5Depth, mats.metal, x, ROOM_HEIGHT - 0.01, f5MidZ, false, true);
  }
  for (let r = 0; r <= rows; r++) {
    const z = f5MinZ + tileD * r;
    addBoxMesh(scene, ROOM_HALF_W * 2, 0.05, 0.05, mats.metal, 0, ROOM_HEIGHT - 0.01, z, false, true);
  }

  // Office West & East Walls (East wall split for Ruang Rapat Timur doorway at z in [-4.2, -2.4])
  addBoxMesh(scene, 0.24, ROOM_HEIGHT, f5Depth + 0.2, mats.wall, -ROOM_HALF_W - 0.12, ROOM_HEIGHT / 2, f5MidZ, false, true);
  // North segment: -6.9..-4.2 (len 2.7, mid -5.55); South segment: -2.4..3.9 (len 6.3, mid 0.75)
  addBoxMesh(scene, 0.24, ROOM_HEIGHT, 2.7, mats.wall, ROOM_HALF_W + 0.12, ROOM_HEIGHT / 2, -5.55, false, true);
  addBoxMesh(scene, 0.24, ROOM_HEIGHT, 6.3, mats.wall, ROOM_HALF_W + 0.12, ROOM_HEIGHT / 2, 0.75, false, true);
  addBoxMesh(scene, 0.24, ROOM_HEIGHT - 2.42, 1.8, mats.wall, ROOM_HALF_W + 0.12, 2.42 + (ROOM_HEIGHT - 2.42) / 2, -3.3, false, true);

  // Office South Wall SPLIT for REAL OPEN DOORWAY at x in [1.45, 2.65]
  const doorX = 2.05;
  const doorW = 1.2;
  const leftPierW = doorX - doorW / 2 - -ROOM_HALF_W; // -4.5..1.45 = 5.95
  const rightPierW = ROOM_HALF_W - (doorX + doorW / 2); // 2.65..4.5 = 1.85
  addBoxMesh(scene, leftPierW, ROOM_HEIGHT, 0.24, mats.wall, -ROOM_HALF_W + leftPierW / 2, ROOM_HEIGHT / 2, ROOM_HALF_D + 0.12, false, true);
  addBoxMesh(scene, rightPierW, ROOM_HEIGHT, 0.24, mats.wall, doorX + doorW / 2 + rightPierW / 2, ROOM_HEIGHT / 2, ROOM_HALF_D + 0.12, false, true);
  addBoxMesh(scene, doorW, ROOM_HEIGHT - 2.38, 0.24, mats.wall, doorX, 2.38 + (ROOM_HEIGHT - 2.38) / 2, ROOM_HALF_D + 0.12, false, true);

  // Steel Door Frame Jambs inside skewed group (deforms under M 9.1!)
  const doorFrameGroup = new THREE.Group();
  doorFrameGroup.position.set(doorX, 1.19, ROOM_HALF_D + 0.12);
  addBoxMesh(doorFrameGroup, 0.08, 2.38, 0.28, mats.metal, -doorW / 2 + 0.04, 0, 0, false, true);
  addBoxMesh(doorFrameGroup, 0.08, 2.38, 0.28, mats.metal, doorW / 2 - 0.04, 0, 0, false, true);
  addBoxMesh(doorFrameGroup, doorW, 0.08, 0.28, mats.metal, 0, 1.15, 0, false, true);
  scene.add(doorFrameGroup);

  // Animated Hinged Door (jammed by M 9.1 until player holds [F] to breach!)
  const officeDoorPivot = new THREE.Group();
  officeDoorPivot.position.set(doorX - doorW / 2 + 0.08, 0, ROOM_HALF_D + 0.16);
  const doorSlab = addBoxMesh(officeDoorPivot, doorW - 0.16, 2.28, 0.06, mats.wood, (doorW - 0.16) / 2, 1.14, 0, true, true);
  const handleMat = new THREE.MeshStandardMaterial({ color: 0xc2c6cc, roughness: 0.28, metalness: 0.88 });
  addBoxMesh(doorSlab, 0.16, 0.032, 0.12, handleMat, (doorW - 0.16) / 2 - 0.16, -0.1, 0, false, false);
  scene.add(officeDoorPivot);

  // Baseboards
  addBoxMesh(scene, 0.06, 0.14, f5Depth, mats.wood, -ROOM_HALF_W + 0.03, 0.07, f5MidZ, false, true);
  addBoxMesh(scene, 0.06, 0.14, f5Depth, mats.wood, ROOM_HALF_W - 0.03, 0.07, f5MidZ, false, true);

  // Corner Columns (with solid collision so character never clips through corners)
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const cx = sx * (ROOM_HALF_W - 0.18);
      const cz = sz > 0 ? ROOM_HALF_D - 0.18 : f5MinZ + 0.18;
      addBoxMesh(scene, 0.46, ROOM_HEIGHT, 0.46, mats.wall, cx, ROOM_HEIGHT / 2, cz, true, true);
      solidObstacles.push({
        id: `f5-corner-col-${sx > 0 ? 'e' : 'w'}-${sz > 0 ? 's' : 'n'}`,
        minX: cx - 0.24,
        maxX: cx + 0.24,
        minZ: cz - 0.24,
        maxZ: cz + 0.24,
        minY: elev,
        maxY: elev + ROOM_HEIGHT,
        floor: 'floor5',
      });
    }
  }
  // Outer office wall collision rails (keeping doorway x in [1.45, 2.65] wide open)
  solidObstacles.push(
    { id: 'f5-wall-n', minX: -ROOM_HALF_W - 0.3, maxX: ROOM_HALF_W + 0.3, minZ: f5MinZ - 0.3, maxZ: f5MinZ + 0.02, minY: elev, maxY: elev + ROOM_HEIGHT, floor: 'floor5' },
    { id: 'f5-wall-w', minX: -ROOM_HALF_W - 0.3, maxX: -ROOM_HALF_W + 0.02, minZ: f5MinZ - 0.3, maxZ: ROOM_HALF_D + 0.3, minY: elev, maxY: elev + ROOM_HEIGHT, floor: 'floor5' },
    { id: 'f5-wall-e-n', minX: ROOM_HALF_W - 0.02, maxX: ROOM_HALF_W + 0.3, minZ: f5MinZ - 0.3, maxZ: -4.2, minY: elev, maxY: elev + ROOM_HEIGHT, floor: 'floor5' },
    { id: 'f5-wall-e-s', minX: ROOM_HALF_W - 0.02, maxX: ROOM_HALF_W + 0.3, minZ: -2.4, maxZ: ROOM_HALF_D + 0.3, minY: elev, maxY: elev + ROOM_HEIGHT, floor: 'floor5' },
    { id: 'f5-wall-sl', minX: -ROOM_HALF_W - 0.3, maxX: 1.44, minZ: ROOM_HALF_D - 0.02, maxZ: ROOM_HALF_D + 0.26, minY: elev, maxY: elev + ROOM_HEIGHT, floor: 'floor5' },
    { id: 'f5-wall-sr', minX: 2.66, maxX: ROOM_HALF_W + 0.3, minZ: ROOM_HALF_D - 0.02, maxZ: ROOM_HALF_D + 0.26, minY: elev, maxY: elev + ROOM_HEIGHT, floor: 'floor5' },
  );

  // North Panoramic Window
  const winW = 6.9;
  const sideW = (ROOM_HALF_W * 2 - winW) / 2;
  addBoxMesh(scene, sideW, ROOM_HEIGHT, 0.28, mats.wall, -ROOM_HALF_W + sideW / 2, ROOM_HEIGHT / 2, f5MinZ - 0.1, false, true);
  addBoxMesh(scene, sideW, ROOM_HEIGHT, 0.28, mats.wall, ROOM_HALF_W - sideW / 2, ROOM_HEIGHT / 2, f5MinZ - 0.1, false, true);
  addBoxMesh(scene, winW, 0.34, 0.34, mats.wall, 0, 0.17, f5MinZ - 0.08, false, true);
  addBoxMesh(scene, winW, 0.32, 0.34, mats.wall, 0, ROOM_HEIGHT - 0.16, f5MinZ - 0.08, false, true);
  addBoxMesh(scene, winW + 0.06, 0.045, 0.38, mats.metal, 0, 0.36, f5MinZ - 0.06, false, true);
  for (let m = -2; m <= 2; m++) {
    addBoxMesh(scene, 0.065, ROOM_HEIGHT - 0.68, 0.12, mats.metal, m * (winW / 4) * 0.85, 1.7, f5MinZ - 0.02, false, false);
  }
  addBoxMesh(scene, winW, 0.055, 0.12, mats.metal, 0, 2.38, f5MinZ - 0.02, false, false);

  const windowGlassMat = new THREE.MeshStandardMaterial({
    color: 0xaad0e6,
    metalness: 0.12,
    roughness: 0.1,
    transparent: true,
    opacity: isSoftwareGl ? 0.2 : 0.24,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const glassPane = new THREE.Mesh(new THREE.PlaneGeometry(winW, ROOM_HEIGHT - 0.68), windowGlassMat);
  glassPane.position.set(0, 1.7, f5MinZ - 0.04);
  glassPane.renderOrder = 2;
  scene.add(glassPane);

  // Spiderweb glass crack lines
  const crackPts: number[] = [];
  const crackOrigins = [
    [-1.4, 1.65],
    [1.65, 1.4],
  ];
  crackOrigins.forEach(([ox, oy]) => {
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.2;
      const len1 = 0.25 + (i % 3) * 0.18;
      const len2 = len1 + 0.28 + (i % 2) * 0.22;
      const mx = ox + Math.cos(a) * len1;
      const my = oy + Math.sin(a) * len1;
      crackPts.push(ox, oy, 0, mx, my, 0);
      crackPts.push(mx, my, 0, mx + Math.cos(a + 0.25) * (len2 - len1), my + Math.sin(a + 0.25) * (len2 - len1), 0);
    }
  });
  const crackGeo = new THREE.BufferGeometry();
  crackGeo.setAttribute('position', new THREE.Float32BufferAttribute(crackPts, 3));
  const windowCrackMesh = new THREE.LineSegments(
    crackGeo,
    new THREE.LineBasicMaterial({ color: 0xe6f2f8, transparent: true, opacity: 0.72 }),
  );
  windowCrackMesh.position.set(0, 0, f5MinZ - 0.01);
  windowCrackMesh.visible = false;
  scene.add(windowCrackMesh);

  // Wide M 9.1 structural cracks across office & corridor walls (revealed during S-wave)
  const wallCracksGroup = new THREE.Group();
  const wallCrackMat = new THREE.MeshBasicMaterial({
    color: 0x1c1917,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
  });
  const addCrackRibbon = (
    px: number,
    py: number,
    pz: number,
    rotY: number,
    segments: Array<[number, number, number, number]>,
  ) => {
    const cg = new THREE.Group();
    cg.position.set(px, py, pz);
    cg.rotation.y = rotY;
    segments.forEach(([x, y, w, ang]) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.022), wallCrackMat);
      m.position.set(x, y, 0.01);
      m.rotation.z = ang;
      cg.add(m);
    });
    wallCracksGroup.add(cg);
  };
  addCrackRibbon(-ROOM_HALF_W + 0.02, 1.85, 0.0, Math.PI / 2, [
    [0, 0, 1.1, 0.8],
    [0.42, -0.36, 0.85, -0.45],
    [-0.38, 0.45, 0.72, 1.15],
  ]);
  addCrackRibbon(ROOM_HALF_W - 0.02, 2.05, 1.85, -Math.PI / 2, [
    [0, 0, 1.25, -0.92],
    [-0.4, -0.48, 0.76, 0.65],
    [0.35, 0.42, 0.65, -0.35],
  ]);
  addCrackRibbon(-0.6, 2.1, ROOM_HALF_D - 0.01, Math.PI, [
    [0, 0, 1.4, 0.75],
    [0.52, -0.42, 0.9, -0.55],
    [-0.5, 0.35, 0.7, 1.05],
  ]);
  addCrackRibbon(2.05, 2.86, ROOM_HALF_D - 0.01, Math.PI, [
    [-0.55, -0.1, 0.65, 0.95],
    [0.55, -0.12, 0.62, -1.05],
  ]);
  wallCracksGroup.visible = false;
  scene.add(wallCracksGroup);

  // Shattered floor glass shards near North panoramic window (M 9.1 peak)
  const shardMat = new THREE.MeshStandardMaterial({
    color: 0xd4f0ff,
    emissive: 0x3b6078,
    emissiveIntensity: 0.25,
    roughness: 0.1,
    metalness: 0.42,
    transparent: true,
    opacity: 0.82,
    side: THREE.DoubleSide,
  });
  const shardGeo = new THREE.CircleGeometry(0.14, 3);
  const officeWindowShards = new THREE.Group();
  for (let i = 0; i < 28; i++) {
    const s = new THREE.Mesh(shardGeo, shardMat);
    s.rotation.x = -Math.PI / 2;
    s.rotation.z = (i * 1.9) % (Math.PI * 2);
    const sc = 0.45 + (i % 4) * 0.32;
    s.scale.set(sc, sc * 1.4, 1);
    s.position.set(
      -3.2 + ((i * 0.63) % 6.4),
      0.018,
      f5MinZ + 0.22 + ((i * 0.37) % 1.35),
    );
    officeWindowShards.add(s);
  }
  officeWindowShards.visible = false;
  scene.add(officeWindowShards);

  // Tiered Magnitude-Scaled Structural & Panoramic Window Damage Layer for Floor 5 (MMI VI–IX)
  const damageLayer = createDamageLayer();
  scene.add(damageLayer.root);

  const f5Crack1 = createWallCrackTexture('hairline', 211);
  const f5Crack2 = createWallCrackTexture('diagonal', 223);
  const f5Crack3 = createWallCrackTexture('x_crack', 239);
  const f5Crack4 = createWallCrackTexture('breach', 251);
  const f5Glass1 = createGlassCrackTexture(1, 263);
  const f5Glass2 = createGlassCrackTexture(2, 277);
  const f5Glass3 = createGlassCrackTexture(3, 283);
  const f5Glass4 = createGlassCrackTexture(4, 293);

  const makeF5WallMat = (tex: THREE.CanvasTexture, opacity: number) =>
    new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
  const f5WallMats = [
    makeF5WallMat(f5Crack1, 0.78),
    makeF5WallMat(f5Crack2, 0.9),
    makeF5WallMat(f5Crack3, 0.95),
    makeF5WallMat(f5Crack4, 0.99),
  ];
  const f5GlassMats = [
    new THREE.MeshBasicMaterial({ map: f5Glass1, transparent: true, opacity: 0.72, depthWrite: false, side: THREE.DoubleSide }),
    new THREE.MeshBasicMaterial({ map: f5Glass2, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }),
    new THREE.MeshBasicMaterial({ map: f5Glass3, transparent: true, opacity: 0.92, depthWrite: false, side: THREE.DoubleSide }),
    new THREE.MeshBasicMaterial({ map: f5Glass4, transparent: true, opacity: 0.96, depthWrite: false, side: THREE.DoubleSide }),
  ];

  const addF5WallDamage = (
    minTier: 1 | 2 | 3 | 4,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    rotY: number,
    rubbleAt?: { rx: number; rz: number; seed: number },
  ) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), f5WallMats[minTier - 1]);
    m.position.set(x, y, z);
    m.rotation.y = rotY;
    m.visible = false;
    damageLayer.root.add(m);
    damageLayer.wallOverlays.push({ mesh: m, minTier });
    if (rubbleAt) {
      const rb = buildRealisticLowRubbleMound(1.4, 0.85, mats.rubble, rubbleAt.seed);
      rb.position.set(rubbleAt.rx, 0, rubbleAt.rz);
      rb.visible = false;
      damageLayer.root.add(rb);
      damageLayer.breachRubble.push({ mesh: rb, minTier });
    }
  };

  // Escalating wall cracks on West, East, South office walls + corridor walls
  addF5WallDamage(1, -ROOM_HALF_W + 0.03, 1.55, -0.25, 2.0, 2.1, Math.PI / 2);
  addF5WallDamage(1, -0.9, 1.65, ROOM_HALF_D - 0.02, 2.0, 2.1, Math.PI);
  addF5WallDamage(1, -0.4, 1.55, 7.56, 2.1, 2.1, Math.PI);

  addF5WallDamage(2, ROOM_HALF_W - 0.03, 1.6, 1.85, 2.3, 2.2, -Math.PI / 2);
  addF5WallDamage(2, 2.9, 1.6, ROOM_HALF_D - 0.02, 2.1, 2.1, Math.PI);
  addF5WallDamage(2, -1.4, 1.6, 4.06, 2.3, 2.2, 0);

  addF5WallDamage(3, -ROOM_HALF_W + 0.03, 1.5, 2.1, 2.6, 2.5, Math.PI / 2);
  addF5WallDamage(3, -0.6, 1.55, ROOM_HALF_D - 0.02, 2.5, 2.4, Math.PI);
  addF5WallDamage(3, -2.6, 1.6, 7.56, 2.6, 2.4, Math.PI);

  // MMI IX (M 9.1) severe wall breaches (tembok jebol + rebar + rubble pile)
  addF5WallDamage(4, -ROOM_HALF_W + 0.04, 1.48, -0.4, 2.45, 2.2, Math.PI / 2, { rx: -ROOM_HALF_W + 0.5, rz: -0.4, seed: 801 });
  addF5WallDamage(4, -0.8, 1.48, ROOM_HALF_D - 0.03, 2.4, 2.15, Math.PI, { rx: -0.8, rz: ROOM_HALF_D - 0.48, seed: 811 });
  addF5WallDamage(4, 0.9, 1.45, 7.57, 2.2, 2.1, Math.PI, { rx: 0.9, rz: 7.05, seed: 823 });

  // Panoramic North window escalating glass cracks + inward jagged glass shard fans
  const f5WinZ = f5MinZ - 0.015;
  for (const [tier, w, opacityOff] of [
    [1, winW * 0.48, 0.004],
    [2, winW * 0.72, 0.008],
    [3, winW * 0.94, 0.012],
    [4, winW * 0.98, 0.016],
  ] as const) {
    const gm = new THREE.Mesh(new THREE.PlaneGeometry(w, ROOM_HEIGHT - 0.74), f5GlassMats[tier - 1]);
    gm.position.set(tier === 1 ? -1.4 : 0, 1.7, f5WinZ + opacityOff);
    gm.visible = false;
    damageLayer.root.add(gm);
    damageLayer.glassOverlays.push({ mesh: gm, minTier: tier });
  }
  const f5Fan2 = buildRealisticGlassShardFan(-1.2, f5MinZ + 0.12, 3.6, 1.25, 22, 831);
  f5Fan2.visible = false;
  damageLayer.root.add(f5Fan2);
  damageLayer.glassOverlays.push({ mesh: f5Fan2, minTier: 2 });
  const f5Fan4 = buildRealisticGlassShardFan(0.2, f5MinZ + 0.15, 7.4, 1.85, 42, 841);
  f5Fan4.visible = false;
  damageLayer.root.add(f5Fan4);
  damageLayer.glassOverlays.push({ mesh: f5Fan4, minTier: 4 });
  damageLayer.reset();

  // Exterior 3D dusk city skyline silhouette towers visible from Floors 5-1 & courtyard
  const skylineTex = createSkylineTexture();
  const skylineMesh = new THREE.Group();
  skylineMesh.name = 'skyline3DGroup';
  const duskBackdrop = new THREE.Mesh(
    new THREE.PlaneGeometry(76, 46),
    new THREE.MeshBasicMaterial({ map: skylineTex, fog: false }),
  );
  duskBackdrop.position.set(0, 12.5, -38);
  skylineMesh.add(duskBackdrop);

  const towerDefs: Array<[number, number, number, number, number, number]> = [
    [-21, -20, 6.2, 24, 5.4, 0x16202e],
    [-13.5, -24, 5.4, 30, 5.2, 0x1b2636],
    [-6.2, -19, 4.8, 20, 4.6, 0x141d29],
    [0.6, -26, 6.8, 33, 5.8, 0x192434],
    [7.8, -21, 5.0, 26, 5.0, 0x141e2b],
    [14.2, -25, 6.0, 29, 5.4, 0x1c2838],
    [22.0, -22, 6.6, 22, 5.6, 0x172230],
    [-9.5, -31, 7.2, 36, 6.0, 0x121924],
    [4.4, -32, 7.8, 38, 6.4, 0x131b27],
  ];
  const litWinMatWarm = new THREE.MeshBasicMaterial({ color: 0xd9b87a, fog: false });
  const litWinMatCool = new THREE.MeshBasicMaterial({ color: 0x7ba1c2, fog: false });
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xd93829, fog: false });
  const winGeo = new THREE.PlaneGeometry(0.24, 0.16);

  towerDefs.forEach(([tx, tz, tw, th, td, hex], idx) => {
    const tMat = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.9, metalness: 0.15, fog: true });
    const tower = new THREE.Mesh(new THREE.BoxGeometry(tw, th, td), tMat);
    tower.position.set(tx, th * 0.5 - 6, tz);
    skylineMesh.add(tower);

    const roofRim = new THREE.Mesh(new THREE.BoxGeometry(tw + 0.25, 0.4, td + 0.25), tMat);
    roofRim.position.set(tx, th - 5.9, tz);
    skylineMesh.add(roofRim);

    if (th >= 28) {
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.2, 6), tMat);
      mast.position.set(tx, th - 4.7, tz);
      skylineMesh.add(mast);
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), beaconMat);
      beacon.position.set(tx, th - 3.6, tz);
      skylineMesh.add(beacon);
    }

    const colsW = Math.max(2, Math.floor(tw / 1.35));
    const rowsH = Math.max(6, Math.floor(th / 2.2));
    const faceZ = tz + td * 0.5 + 0.04;
    for (let r = 1; r < rowsH; r++) {
      for (let c = 0; c < colsW; c++) {
        const hash = Math.sin(idx * 31.7 + r * 12.9898 + c * 78.233) * 43758.5453;
        const frac = hash - Math.floor(hash);
        if (frac > 0.72) {
          const wMesh = new THREE.Mesh(winGeo, frac > 0.87 ? litWinMatCool : litWinMatWarm);
          wMesh.position.set(
            tx - (tw * 0.36) + (colsW > 1 ? (c / (colsW - 1)) * tw * 0.72 : 0),
            r * 2.1 - 3.2,
            faceZ,
          );
          skylineMesh.add(wMesh);
        }
      }
    }
  });
  rootScene.add(skylineMesh);

  // Illuminated Safety Green (#009B4D) KELUAR sign above office doorway
  const exitSignTex = createSignTexture('#009B4D', '#FFFFFF', 'KELUAR');
  const exitSignMat = new THREE.MeshStandardMaterial({
    map: exitSignTex,
    emissive: 0x009b4d,
    emissiveMap: exitSignTex,
    emissiveIntensity: 0.95,
    roughness: 0.3,
  });
  addBoxMesh(scene, 0.72, 0.24, 0.08, exitSignMat, doorX, 2.66, ROOM_HALF_D - 0.04, false, false);

  // Emergency Twin-Lamp Backup Fixture above door
  const emergencyGlowMat = new THREE.MeshStandardMaterial({
    color: 0x3b1214,
    emissive: 0xd92d20,
    emissiveIntensity: 0.12,
    roughness: 0.2,
  });
  addBoxMesh(scene, 0.36, 0.14, 0.12, mats.metal, doorX, 2.95, ROOM_HALF_D - 0.06, false, false);
  for (const sx of [-0.11, 0.11]) {
    const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.056, 0.09, 12), emergencyGlowMat);
    bulb.rotation.x = Math.PI / 2;
    bulb.position.set(doorX + sx, 2.95, ROOM_HALF_D - 0.14);
    scene.add(bulb);
  }

  // Wall Clock & Artwork
  const clockGroup = new THREE.Group();
  clockGroup.position.set(-ROOM_HALF_W + 0.04, 2.38, -1.15);
  clockGroup.rotation.y = Math.PI / 2;
  clockGroup.add(new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.024, 12, 28), mats.metal));
  clockGroup.add(
    new THREE.Mesh(
      new THREE.CircleGeometry(0.23, 28),
      new THREE.MeshStandardMaterial({ map: createClockFaceTexture(), roughness: 0.55 }),
    ),
  );
  const handMat = new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.4 });
  const clockHourHand = new THREE.Group();
  addBoxMesh(clockHourHand, 0.016, 0.11, 0.01, handMat, 0, 0.045, 0.012, false, false);
  clockGroup.add(clockHourHand);
  const clockMinuteHand = new THREE.Group();
  addBoxMesh(clockMinuteHand, 0.01, 0.17, 0.01, handMat, 0, 0.075, 0.018, false, false);
  clockGroup.add(clockMinuteHand);
  scene.add(clockGroup);

  const framedArt = new THREE.Group();
  framedArt.position.set(-ROOM_HALF_W + 0.04, 1.72, 1.15);
  framedArt.rotation.y = Math.PI / 2;
  const framedArtInner = new THREE.Group();
  framedArt.add(framedArtInner);
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x3b2c22, roughness: 0.58, metalness: 0.06 });
  addBoxMesh(framedArtInner, 1.38, 1.04, 0.045, frameMat, 0, 0, 0, true, false);
  const artCanvas = new THREE.Mesh(
    new THREE.PlaneGeometry(1.24, 0.9),
    new THREE.MeshStandardMaterial({ map: createArtworkTexture(), roughness: 0.68 }),
  );
  artCanvas.position.z = 0.026;
  framedArtInner.add(artCanvas);
  scene.add(framedArt);

  // Shelter Desks
  const desk1 = buildSturdyDesk(mats, -1.65, -0.25, 2.2, 1.08, true, movableProps, shelterDecalMats, shelterTapeTex, monitorTex);
  scene.add(desk1.group);
  shelters.push(desk1.shelter);
  solidObstacles.push(...desk1.solidLegs);

  const desk2 = buildSturdyDesk(mats, -1.65, 2.1, 1.86, 0.96, false, movableProps, shelterDecalMats, shelterTapeTex, monitorTex);
  scene.add(desk2.group);
  shelters.push(desk2.shelter);
  solidObstacles.push(...desk2.solidLegs);

  for (const prop of movableProps) scene.add(prop.mesh);

  // Additional real-world Floor 5 office clutter & dynamic scatterable props
  const dynamicProps: DynamicScatterProp[] = [];
  const registerF5Dynamic = (
    mesh: THREE.Object3D,
    mass: number,
    floorY: number,
    restHalfH: number,
    scatterRank: number,
  ) => {
    scene.add(mesh);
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
  const f5BookGeo = new THREE.BoxGeometry(0.18, 0.036, 0.25);
  const f5BinderGeo = new THREE.BoxGeometry(0.26, 0.3, 0.08);
  const f5CupGeo = new THREE.CylinderGeometry(0.036, 0.032, 0.1, 10);
  const f5BoxGeo = new THREE.BoxGeometry(0.42, 0.3, 0.32);
  const f5FolderColors = [0x1d4ed8, 0xb91c1c, 0x0f766e, 0xd97706, 0x475569];
  const f5BoxMat = new THREE.MeshStandardMaterial({ color: 0xb6895b, roughness: 0.9 });
  const f5PaperMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.9 });

  const deskClutterItems: Array<{ x: number; y: number; z: number; kind: 'book' | 'binder' | 'cup' | 'paper' | 'box'; rank: number; mass: number; halfH: number; rotY: number }> = [
    { x: -2.28, y: 0.77, z: -0.45, kind: 'binder', rank: 0.14, mass: 0.65, halfH: 0.15, rotY: 0.28 },
    { x: -2.42, y: 0.76, z: -0.15, kind: 'book', rank: 0.22, mass: 0.55, halfH: 0.018, rotY: -0.32 },
    { x: -1.02, y: 0.78, z: -0.52, kind: 'cup', rank: 0.09, mass: 0.32, halfH: 0.05, rotY: 0 },
    { x: -1.42, y: 0.755, z: 0.08, kind: 'paper', rank: 0.06, mass: 0.22, halfH: 0.008, rotY: 0.18 },
    { x: -2.22, y: 0.77, z: 2.28, kind: 'book', rank: 0.35, mass: 0.58, halfH: 0.018, rotY: 0.4 },
    { x: -1.12, y: 0.77, z: 1.92, kind: 'binder', rank: 0.46, mass: 0.72, halfH: 0.15, rotY: -0.25 },
    { x: -1.35, y: 0.78, z: 2.38, kind: 'cup', rank: 0.18, mass: 0.35, halfH: 0.05, rotY: 0 },
    // Archive cardboard boxes & crates resting around office walls & bookshelf
    { x: 3.45, y: 0.15, z: 0.85, kind: 'box', rank: 0.38, mass: 1.15, halfH: 0.15, rotY: 0.22 },
    { x: 3.65, y: 0.15, z: 1.32, kind: 'box', rank: 0.62, mass: 1.35, halfH: 0.15, rotY: -0.18 },
    { x: -3.75, y: 0.15, z: -2.15, kind: 'box', rank: 0.28, mass: 1.05, halfH: 0.15, rotY: 0.35 },
    { x: -3.95, y: 0.15, z: 0.95, kind: 'box', rank: 0.74, mass: 1.25, halfH: 0.15, rotY: -0.1 },
    // Extra books near fallen cabinet in corridor
    { x: 2.85, y: 0.15, z: 4.55, kind: 'box', rank: 0.42, mass: 1.1, halfH: 0.15, rotY: 0.12 },
  ];
  deskClutterItems.forEach((it, idx) => {
    let m: THREE.Mesh;
    if (it.kind === 'book') {
      m = new THREE.Mesh(f5BookGeo, new THREE.MeshStandardMaterial({ color: f5FolderColors[idx % f5FolderColors.length], roughness: 0.75 }));
    } else if (it.kind === 'binder') {
      m = new THREE.Mesh(f5BinderGeo, new THREE.MeshStandardMaterial({ color: f5FolderColors[(idx + 2) % f5FolderColors.length], roughness: 0.7 }));
    } else if (it.kind === 'cup') {
      m = new THREE.Mesh(f5CupGeo, new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.35, metalness: 0.2 }));
    } else if (it.kind === 'paper') {
      m = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.014, 0.29), f5PaperMat);
    } else {
      m = new THREE.Mesh(f5BoxGeo, f5BoxMat);
    }
    m.position.set(it.x, it.y, it.z);
    m.rotation.y = it.rotY;
    registerF5Dynamic(m, it.mass, 0, it.halfH, it.rank);
  });

  // Floor 5 P3K Medkit Stations (2 evenly distributed open-aisle points: office + west corridor)
  const medkitPos = { x: -3.45, z: 2.85 };
  const { group: medkitGroup, boxTarget: medkitTarget } = buildMedkitGroup(medkitPos.x, 0, medkitPos.z);
  scene.add(medkitGroup);
  const medkitPosB = { x: -3.65, z: 5.85 };
  const { group: medkitGroupB, boxTarget: medkitTargetB } = buildMedkitGroup(medkitPosB.x, 0, medkitPosB.z);
  scene.add(medkitGroupB);
  const medkitStations: MedkitStation[] = [
    { id: 'medkit-f5', label: 'Ambil Kotak P3K Kantor', x: medkitPos.x, z: medkitPos.z, group: medkitGroup, target: medkitTarget, minMedkitCount: 3 },
    { id: 'medkit-f5-cor', label: 'Ambil Kotak P3K Koridor Lt. 5', x: medkitPosB.x, z: medkitPosB.z, group: medkitGroupB, target: medkitTargetB, minMedkitCount: 8 },
  ];

  const chair = buildOfficeChair(mats, -1.52, 0.72, 0.04);
  scene.add(chair);
  movableProps.push({
    mesh: chair,
    homePos: chair.position.clone(),
    homeRot: chair.rotation.clone(),
    velX: 0,
    velZ: 0,
    tiltZ: 0,
    tiltX: 0,
    mass: 1.8,
    fallen: false,
  });

  const bookshelfGroup = buildTallBookshelf(mats, ROOM_HALF_W - 0.3, -0.3);
  scene.add(bookshelfGroup);
  solidObstacles.push({
    id: 'bookshelf-solid',
    minX: ROOM_HALF_W - 0.62,
    maxX: ROOM_HALF_W,
    minZ: -1.32,
    maxZ: 0.72,
    minY: elev,
    maxY: elev + 2.5,
    floor: 'floor5',
  });

  const plantGroup = buildPottedPlant(3.65, -2.85);
  scene.add(plantGroup);
  solidObstacles.push({
    id: 'plant-solid',
    minX: 3.3,
    maxX: 4.0,
    minZ: -3.2,
    maxZ: -2.5,
    minY: elev,
    maxY: elev + 1.5,
    floor: 'floor5',
  });

  const pendants: PendantFixture[] = [
    buildPendantLamp(mats, -1.5, -0.25),
    buildPendantLamp(mats, 1.55, -0.35),
  ];
  pendants.forEach((p) => scene.add(p.pivot));

  // Pooled Primary Light & Emergency Light (repositioned dynamically to activeFloor inside GameScene loop)
  const mainLight = new THREE.PointLight(0xffe7c8, 16, 17, 1.45);
  mainLight.position.set(0, elev + 2.75, 0.4);
  if (!isSoftwareGl) {
    mainLight.castShadow = true;
    mainLight.shadow.mapSize.set(1024, 1024);
    mainLight.shadow.bias = -0.001;
  }
  rootScene.add(mainLight);

  const emergencyLight = new THREE.PointLight(0xd92d20, 0.0, 15, 1.4);
  emergencyLight.position.set(doorX, elev + 2.75, ROOM_HALF_D - 0.75);
  rootScene.add(emergencyLight);

  // =========================================================================
  // EVACUATION CORRIDOR (z in [4.04, 7.6], x in [-5.0, 4.8])
  // Connects seamlessly to West Switchback Stairwell at x = -5.0, z in [4.1, 5.7]
  // =========================================================================
  const corMinX = -5.0;
  const corMaxX = 4.8;
  const corMinZ = ROOM_HALF_D + 0.24; // 4.04
  const corMaxZ = 7.6;
  const corW = corMaxX - corMinX;
  const corD = corMaxZ - corMinZ;
  const corMidX = (corMinX + corMaxX) / 2;
  const corMidZ = (corMinZ + corMaxZ) / 2;

  const corFloor = new THREE.Mesh(ensureUV2(new THREE.PlaneGeometry(corW + 0.2, corD + 0.8)), mats.floor);
  corFloor.rotation.x = -Math.PI / 2;
  corFloor.position.set(corMidX, -0.01, corMidZ - 0.1);
  corFloor.receiveShadow = true;
  scene.add(corFloor);

  const corCeiling = new THREE.Mesh(ensureUV2(new THREE.PlaneGeometry(corW + 0.2, corD + 0.8)), mats.ceiling);
  corCeiling.rotation.x = Math.PI / 2;
  corCeiling.position.set(corMidX, 3.22, corMidZ - 0.1);
  scene.add(corCeiling);

  // Corridor South Wall SPLIT for Meeting Alcove doorway (x in [2.3, 3.7])
  addBoxMesh(scene, 7.3, 3.25, 0.24, mats.wall, -1.35, 1.625, corMaxZ + 0.12, false, true);
  addBoxMesh(scene, 1.25, 3.25, 0.24, mats.wall, 4.3, 1.625, corMaxZ + 0.12, false, true);
  addBoxMesh(scene, 1.5, 0.85, 0.24, mats.wall, 3.0, 2.825, corMaxZ + 0.12, false, true);

  // Meeting Alcove (z in [7.7, 10.4], x in [1.9, 4.8]) where NPC #1 awaits rescue
  const meetFloor = new THREE.Mesh(ensureUV2(new THREE.PlaneGeometry(3.1, 2.9)), mats.rug);
  meetFloor.rotation.x = -Math.PI / 2;
  meetFloor.position.set(3.35, -0.006, 9.05);
  meetFloor.receiveShadow = true;
  scene.add(meetFloor);

  const meetCeil = new THREE.Mesh(ensureUV2(new THREE.PlaneGeometry(3.1, 2.9)), mats.ceiling);
  meetCeil.rotation.x = Math.PI / 2;
  meetCeil.position.set(3.35, 3.22, 9.05);
  scene.add(meetCeil);

  addBoxMesh(scene, 0.24, 3.25, 2.9, mats.wall, 1.78, 1.625, 9.05, false, true);
  addBoxMesh(scene, 0.24, 3.25, 2.9, mats.wall, 4.92, 1.625, 9.05, false, true);
  addBoxMesh(scene, 3.3, 3.25, 0.24, mats.wall, 3.35, 1.625, 10.48, false, true);
  const meetTableGroup = new THREE.Group();
  meetTableGroup.position.set(3.65, 0, 9.72);
  addBoxMesh(meetTableGroup, 1.35, 0.06, 0.72, mats.wood, 0, 0.72, 0, false, true);
  addBoxMesh(meetTableGroup, 0.08, 0.7, 0.65, mats.metal, -0.58, 0.35, 0, false, true);
  addBoxMesh(meetTableGroup, 0.08, 0.7, 0.65, mats.metal, 0.58, 0.35, 0, false, true);
  scene.add(meetTableGroup);

  const meetSignTex = createSignTexture('#003A70', '#F5A623', 'RUANG RAPAT', 'CEK PENYINTAS');
  const meetSignMat = new THREE.MeshStandardMaterial({
    map: meetSignTex,
    emissive: 0x004c92,
    emissiveMap: meetSignTex,
    emissiveIntensity: 0.65,
    roughness: 0.35,
  });
  addBoxMesh(scene, 1.05, 0.32, 0.05, meetSignMat, 3.0, 2.66, corMaxZ - 0.04, false, false);

  // Corridor East Wall (behind Lift) & Corridor North-West fill wall (x in [-5.0, -4.5], z = 3.92)
  addBoxMesh(scene, 0.24, 3.25, corD + 0.4, mats.wall, corMaxX + 0.12, 1.625, corMidZ, false, true);
  addBoxMesh(scene, 0.6, 3.25, 0.24, mats.wall, -4.8, 1.625, ROOM_HALF_D + 0.12, false, true);

  // Corridor West Wall at x = -5.0 split cleanly for West Stairwell doorway (z in [4.1, 5.7])
  addBoxMesh(scene, 0.24, 3.25, 0.2, mats.wall, corMinX - 0.12, 1.625, 4.0, false, true);
  addBoxMesh(scene, 0.24, 3.25, 2.1, mats.wall, corMinX - 0.12, 1.625, 6.75, false, true);
  addBoxMesh(scene, 0.24, 0.9, 1.8, mats.wall, corMinX - 0.12, 2.82, 4.9, false, true);

  const safetyStripeMat = new THREE.MeshStandardMaterial({ color: 0x003a70, roughness: 0.55, metalness: 0.1 });
  addBoxMesh(scene, 6.8, 0.14, 0.04, safetyStripeMat, -1.2, 1.15, corMaxZ - 0.01, false, false);

  // =========================================================================
  // OBSTACLE 2 — Reflective Glass Shards, Fallen Cabinet & Low Tilted Beam
  // =========================================================================
  const glassZones: AxisBox[] = [
    { id: 'glass-1', minX: 0.35, maxX: 1.25, minZ: 4.95, maxZ: 5.85, label: 'Pecahan Kaca' },
    { id: 'glass-2', minX: -0.92, maxX: 0.18, minZ: 6.15, maxZ: 7.28, label: 'Pecahan Kaca' },
  ];
  glassZones.forEach((gz, idx) => {
    const fan = buildRealisticGlassShardFan(
      (gz.minX + gz.maxX) * 0.5,
      gz.minZ + 0.06,
      Math.max(0.75, gz.maxX - gz.minX),
      Math.max(0.85, gz.maxZ - gz.minZ),
      26,
      900 + idx * 31,
    );
    scene.add(fan);
  });

  // Fallen metal filing cabinet partially blocking north lane of corridor (swapped to Poly Haven drawer_cabinet)
  const fallenCab = new THREE.Group();
  fallenCab.position.set(0.22, 0.25, 4.46);
  fallenCab.rotation.z = Math.PI / 2;
  fallenCab.rotation.y = 0.18;
  const fallenCabInner = new THREE.Group();
  fallenCabInner.position.set(0, -0.68, 0);
  const cabMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.46, metalness: 0.65 });
  addBoxMesh(fallenCabInner, 0.5, 1.48, 0.68, cabMat, 0, 0.74, 0, false, true);
  for (let d = 0; d < 3; d++) {
    addBoxMesh(fallenCabInner, 0.03, 0.14, 0.22, handleMat, 0.255, 0.28 + d * 0.42, 0, false, false);
  }
  fallenCab.add(fallenCabInner);
  scene.add(fallenCab);
  solidObstacles.push({
    id: 'fallen-cabinet',
    minX: -0.55,
    maxX: 0.98,
    minZ: 4.04,
    maxZ: 4.88,
    minY: elev,
    maxY: elev + 1.2,
    floor: 'floor5',
  });

  // Low-hanging collapsed concrete ceiling beam (forces player to crouch [C]!)
  const beamMat = mats.rubble;
  const lowBeam = addBoxMesh(scene, 0.56, 0.36, corD + 0.12, beamMat, -0.36, 1.38, corMidZ, false, true);
  lowBeam.rotation.set(0.065, 0.03, 0.11);
  // Broken secondary plaster slab resting diagonally atop the collapsed beam
  const brokenSlab = addBoxMesh(scene, 0.44, 0.12, 1.85, beamMat, -0.28, 1.56, corMidZ - 0.85, false, false);
  brokenSlab.rotation.set(-0.14, 0.16, -0.18);
  // Yellow/Black hazard warning tape stripes angled with collapsed beam
  const hazardMat = new THREE.MeshStandardMaterial({
    color: 0xf5a623,
    emissive: 0xf5a623,
    emissiveIntensity: 0.28,
    roughness: 0.5,
  });
  const lowTrim = addBoxMesh(scene, 0.58, 0.065, corD - 0.12, hazardMat, -0.36, 1.18, corMidZ, false, false);
  lowTrim.rotation.set(0.065, 0.03, 0.11);
  // Support hanging bent cables/rods holding tilted collapsed beam
  for (const [bx, bz, tilt] of [
    [-0.5, 4.55, 0.14],
    [-0.22, 5.9, -0.12],
    [-0.44, 7.1, 0.16],
  ]) {
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.85, 6), mats.metal);
    cable.position.set(bx, 2.32, bz);
    cable.rotation.set(tilt * 0.6, 0, tilt);
    scene.add(cable);
  }

  // Wall-mounted Fire Alarm station beside corridor exit (swappable with Poly Haven fire_alarm)
  const fireAlarmGroup = new THREE.Group();
  fireAlarmGroup.position.set(1.18, 1.38, ROOM_HALF_D + 0.25);
  addBoxMesh(
    fireAlarmGroup,
    0.16,
    0.22,
    0.08,
    new THREE.MeshStandardMaterial({ color: 0xd92d20, roughness: 0.35 }),
    0,
    0.11,
    0,
    false,
    true,
  );
  scene.add(fireAlarmGroup);

  // =========================================================================
  // OBSTACLE 3 — Leaking Gas/Water Pipe, Wet Puddle & Steam Emitter
  // =========================================================================
  const pipeMat = new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.35, metalness: 0.85 });
  const gasPipeGroup = new THREE.Group();
  gasPipeGroup.position.set(-1.65, 0, corMaxZ - 0.12);
  addBoxMesh(gasPipeGroup, 0.16, 2.9, 0.16, pipeMat, 0, 1.45, 0, false, true);
  scene.add(gasPipeGroup);
  const valveWheel = buildValveWheel(0.145);
  valveWheel.position.set(-1.65, 1.25, corMaxZ - 0.28);
  scene.add(valveWheel);
  solidObstacles.push({
    id: 'steam-pipe-solid',
    minX: -1.92,
    maxX: -1.38,
    minZ: corMaxZ - 0.42,
    maxZ: corMaxZ,
    minY: elev,
    maxY: elev + 3.0,
    floor: 'floor5',
  });

  // Floor 5 Corridor Main Electrical Sub-Panel at (0.85, corMaxZ - 0.14) with bolted floor pedestal & ceiling conduit
  const powerPanelPos = { x: 0.85, z: corMaxZ - 0.52 };
  const powerPanelPedestal = addBoxMesh(scene, 0.36, 0.96, 0.18, mats.metal, 0.85, 0.48, corMaxZ - 0.14, false, true);
  const powerPanelBackplate = addBoxMesh(scene, 0.72, 1.04, 0.04, mats.metal, 0.85, 1.4, corMaxZ - 0.03, false, true);
  const powerPanelConduit = addBoxMesh(scene, 0.08, 1.48, 0.08, mats.metal, 0.85, 2.52, corMaxZ - 0.1, false, true);
  const powerPanelBoxGroup = new THREE.Group();
  powerPanelBoxGroup.position.set(0.85, 0.95, corMaxZ - 0.14);
  addBoxMesh(powerPanelBoxGroup, 0.58, 0.86, 0.18, mats.metal, 0, 0.43, 0, false, true);
  scene.add(powerPanelBoxGroup);
  const powerPanelLedMat = new THREE.MeshStandardMaterial({
    color: 0xd92d20,
    emissive: 0xd92d20,
    emissiveIntensity: 1.5,
    roughness: 0.25,
  });
  const powerPanelLedMesh = addBoxMesh(scene, 0.12, 0.06, 0.04, powerPanelLedMat, 0.85, 1.68, corMaxZ - 0.25, false, false);
  const powerPanelHandle = new THREE.Group();
  powerPanelHandle.position.set(0.85, 1.32, corMaxZ - 0.25);
  addBoxMesh(
    powerPanelHandle,
    0.08,
    0.22,
    0.08,
    new THREE.MeshStandardMaterial({ color: 0xf5a623, roughness: 0.4 }),
    0,
    0.06,
    -0.04,
    false,
    false,
  );
  scene.add(powerPanelHandle);
  const powerPanelObstacle = {
    id: 'f5-power-panel',
    minX: 0.52,
    maxX: 1.18,
    minZ: corMaxZ - 0.24,
    maxZ: corMaxZ,
    minY: elev,
    maxY: elev + 1.9,
    floor: 'floor5' as const,
  };
  solidObstacles.push(powerPanelObstacle);

  // Floor 5 Task: Emergency Alarm Pull Station on safe west corridor wall (far from Lift, leading toward Tangga Barat)
  const liftLockPos = { x: -3.35, z: corMaxZ - 0.56 };
  const liftLockConduit = addBoxMesh(scene, 0.06, 1.55, 0.06, mats.metal, -3.35, 2.08, corMaxZ - 0.06, false, true);
  const liftLockBoxGroup = new THREE.Group();
  liftLockBoxGroup.position.set(-3.35, 1.18, corMaxZ - 0.14);
  addBoxMesh(
    liftLockBoxGroup,
    0.22,
    0.28,
    0.12,
    new THREE.MeshStandardMaterial({ color: 0xd92d20, roughness: 0.35 }),
    0,
    0.14,
    0,
    false,
    true,
  );
  scene.add(liftLockBoxGroup);
  const liftLockLedMat = new THREE.MeshStandardMaterial({
    color: 0xd92d20,
    emissive: 0xd92d20,
    emissiveIntensity: 1.6,
    roughness: 0.25,
  });
  const liftLockLedMesh = addBoxMesh(scene, 0.08, 0.06, 0.035, liftLockLedMat, -3.35, 1.5, corMaxZ - 0.22, false, false);
  const liftLockHandle = new THREE.Group();
  liftLockHandle.position.set(-3.35, 1.28, corMaxZ - 0.22);
  addBoxMesh(
    liftLockHandle,
    0.06,
    0.16,
    0.07,
    new THREE.MeshStandardMaterial({ color: 0xf5a623, roughness: 0.4 }),
    0,
    0.02,
    -0.025,
    false,
    false,
  );
  scene.add(liftLockHandle);
  const liftLockSignTex = createSignTexture('#B42318', '#FFFFFF', 'ALARM DARURAT', 'TEKAN & JAUHI LIFT');
  const liftLockSignMesh = addBoxMesh(
    scene,
    0.76,
    0.26,
    0.04,
    new THREE.MeshStandardMaterial({ map: liftLockSignTex, emissive: 0xb42318, emissiveMap: liftLockSignTex, emissiveIntensity: 0.65 }),
    -3.35,
    1.88,
    corMaxZ - 0.05,
    false,
    false,
  );

  // Corridor Rubble Clusters (each wrapped in a Group to swap cleanly with Poly Haven boulder_01)
  const rubbleGeo = ensureUV2(new THREE.DodecahedronGeometry(0.18, 0));
  const rubbleOffsets = [
    [-0.95, 0, 4.28, 1.1],
    [-1.18, 0, 4.46, 0.85],
    [0.52, 0, 5.18, 0.72],
    [-0.25, 0, 7.25, 0.78],
  ];
  const rubbleGroups: THREE.Group[] = [];
  rubbleOffsets.forEach(([rx, ry, rz, rs]) => {
    const rg = new THREE.Group();
    rg.position.set(rx, ry, rz);
    const chunk = new THREE.Mesh(rubbleGeo, beamMat);
    chunk.position.set(0, 0.12 * rs, 0);
    chunk.scale.set(rs * 1.2, rs * 0.65, rs);
    chunk.rotation.set(rx * 2, rz, 0.4);
    chunk.castShadow = !isSoftwareGl;
    chunk.receiveShadow = true;
    rg.add(chunk);
    scene.add(rg);
    rubbleGroups.push(rg);
  });
  solidObstacles.push({
    id: 'rubble-north-west',
    minX: -1.32,
    maxX: -0.78,
    minZ: corMinZ,
    maxZ: 4.58,
    minY: elev,
    maxY: elev + 1.0,
    floor: 'floor5',
  });

  // Glossy slippery water puddle
  const puddleMat = new THREE.MeshStandardMaterial({
    color: 0x162436,
    roughness: 0.06,
    metalness: 0.62,
    transparent: true,
    opacity: 0.72,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const puddleMesh = new THREE.Mesh(new THREE.CircleGeometry(1.05, 20), puddleMat);
  puddleMesh.rotation.x = -Math.PI / 2;
  puddleMesh.scale.set(0.82, 1.2, 1);
  puddleMesh.position.set(-1.65, 0.018, 6.28);
  scene.add(puddleMesh);

  // Steam particle emitter shooting out from broken pipe
  const STEAM_COUNT = 75;
  const steamPos = new Float32Array(STEAM_COUNT * 3);
  const steamVel = new Float32Array(STEAM_COUNT * 3);
  for (let i = 0; i < STEAM_COUNT; i++) {
    steamPos[i * 3] = -1.65 + (Math.random() - 0.5) * 0.6;
    steamPos[i * 3 + 1] = 0.8 + Math.random() * 1.1;
    steamPos[i * 3 + 2] = 7.35 - Math.random() * 1.8;
    steamVel[i * 3] = (Math.random() - 0.5) * 0.55;
    steamVel[i * 3 + 1] = 0.15 + Math.random() * 0.55;
    steamVel[i * 3 + 2] = -(1.4 + Math.random() * 1.4);
  }
  const steamGeo = new THREE.BufferGeometry();
  steamGeo.setAttribute('position', new THREE.BufferAttribute(steamPos, 3));
  const steamMat = new THREE.PointsMaterial({
    color: 0xdcebf5,
    size: 0.14,
    map: particleTex ?? null,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const steamPoints = new THREE.Points(steamGeo, steamMat);
  scene.add(steamPoints);
  const steamEmitter: ParticleEmitterRef = {
    points: steamPoints,
    positions: steamPos,
    velocities: steamVel,
    origin: new THREE.Vector3(-1.65, 1.25, 7.35),
  };

  // --- LIFT / ELEVATOR (LEFT side when looking south: x = corMaxX = 4.8) ---
  const elevZ = 5.8;
  const steelDoorMat = new THREE.MeshStandardMaterial({
    color: 0x7b8490,
    roughness: 0.28,
    metalness: 0.82,
  });
  const elevatorInnerGlowMat = new THREE.MeshBasicMaterial({ color: 0xffd28a });
  const elevBack = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 2.25), elevatorInnerGlowMat);
  elevBack.rotation.y = -Math.PI / 2;
  elevBack.position.set(corMaxX - 0.01, 1.13, elevZ);
  scene.add(elevBack);

  addBoxMesh(scene, 0.14, 2.38, 1.72, mats.metal, corMaxX - 0.02, 1.19, elevZ, false, true);
  const elevatorDoorLeft = addBoxMesh(scene, 0.08, 2.26, 0.72, steelDoorMat, corMaxX - 0.08, 1.13, elevZ - 0.4, false, true);
  const elevatorDoorRight = addBoxMesh(scene, 0.08, 2.26, 0.72, steelDoorMat, corMaxX - 0.08, 1.13, elevZ + 0.4, false, true);

  const elevSignTex = createSignTexture('#D92D20', '#FFFFFF', 'LIFT', 'JANGAN DIGUNAKAN');
  const elevatorSignMat = new THREE.MeshStandardMaterial({
    map: elevSignTex,
    emissive: 0xd92d20,
    emissiveMap: elevSignTex,
    emissiveIntensity: 0.9,
    roughness: 0.3,
  });
  addBoxMesh(scene, 0.08, 0.38, 1.05, elevatorSignMat, corMaxX - 0.06, 2.66, elevZ, false, false);

  addBoxMesh(scene, 0.06, 0.24, 0.12, mats.metal, corMaxX - 0.06, 1.2, elevZ - 0.98, false, false);
  const elevBtn = new THREE.Mesh(
    new THREE.SphereGeometry(0.03, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xf5a623 }),
  );
  elevBtn.position.set(corMaxX - 0.1, 1.2, elevZ - 0.98);
  scene.add(elevBtn);

  const E_SPARK_COUNT = 28;
  const eSparkPos = new Float32Array(E_SPARK_COUNT * 3);
  const eSparkVel = new Float32Array(E_SPARK_COUNT * 3);
  for (let i = 0; i < E_SPARK_COUNT; i++) {
    eSparkPos[i * 3] = corMaxX - 0.18;
    eSparkPos[i * 3 + 1] = 1.6;
    eSparkPos[i * 3 + 2] = elevZ;
    eSparkVel[i * 3] = -(1.2 + Math.random() * 2.2);
    eSparkVel[i * 3 + 1] = 0.8 + Math.random() * 2.4;
    eSparkVel[i * 3 + 2] = (Math.random() - 0.5) * 2.4;
  }
  const eSparkGeo = new THREE.BufferGeometry();
  eSparkGeo.setAttribute('position', new THREE.BufferAttribute(eSparkPos, 3));
  const eSparkMat = new THREE.PointsMaterial({
    color: 0xffec99,
    size: 0.12,
    map: particleTex ?? null,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
  });
  const eSparkPoints = new THREE.Points(eSparkGeo, eSparkMat);
  scene.add(eSparkPoints);
  const elevatorSparkEmitter: ParticleEmitterRef = {
    points: eSparkPoints,
    positions: eSparkPos,
    velocities: eSparkVel,
    origin: new THREE.Vector3(corMaxX - 0.18, 1.6, elevZ),
  };

  // Directional Guide Sign on South Wall facing exiting player
  const guideTex = createSignTexture('#003A70', '#009B4D', '← LIFT  |  TANGGA →', 'GUNAKAN TANGGA DARURAT');
  const guideMat = new THREE.MeshStandardMaterial({
    map: guideTex,
    emissive: 0x004c92,
    emissiveMap: guideTex,
    emissiveIntensity: 0.55,
    roughness: 0.35,
  });
  addBoxMesh(scene, 1.65, 0.58, 0.06, guideMat, doorX, 2.15, corMaxZ - 0.04, false, false);

  // --- WEST TANGGA DARURAT (x = -5.0, z in [4.1, 5.7]) ---
  const stairSignTex = createSignTexture('#009B4D', '#FFFFFF', 'TANGGA DARURAT', 'TURUN KE LT. 4');
  const stairSignMat = new THREE.MeshStandardMaterial({
    map: stairSignTex,
    emissive: 0x009b4d,
    emissiveMap: stairSignTex,
    emissiveIntensity: 1.15,
    roughness: 0.25,
  });
  addBoxMesh(scene, 0.08, 0.42, 1.28, stairSignMat, corMinX + 0.06, 2.68, 4.9, false, false);

  // Green floor guide strip leading West (-X) straight into West Stairwell
  const guideStripMat = new THREE.MeshBasicMaterial({
    color: 0x009b4d,
    transparent: true,
    opacity: 0.72,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const strip = new THREE.Mesh(new THREE.PlaneGeometry(6.8, 0.28), guideStripMat);
  strip.rotation.x = -Math.PI / 2;
  strip.position.set(-1.5, 0.015, 4.9);
  scene.add(strip);

  // Build real continuous West Switchback Stairwell (floor5 y=14.0 -> floor4 y=10.5)
  const stairW54 = buildSwitchbackStairwell(
    'stair-w-5-4',
    mats,
    'west',
    FLOOR_ELEVATION.floor5,
    FLOOR_ELEVATION.floor4,
    'Lt. 5',
    'Lt. 4',
    true,
  );
  rootScene.add(stairW54.group);

  const dangerZones: AxisBox[] = [
    {
      id: 'window-zone',
      minX: -3.6,
      maxX: 3.6,
      minZ: f5MinZ,
      maxZ: f5MinZ + 1.7,
      label: 'Kaca Jendela',
    },
    {
      id: 'bookshelf-zone',
      minX: 2.25,
      maxX: ROOM_HALF_W,
      minZ: -1.55,
      maxZ: 0.95,
      label: 'Lemari Tinggi',
    },
    {
      id: 'lamp-zone-east',
      minX: 0.65,
      maxX: 2.45,
      minZ: -0.95,
      maxZ: 0.25,
      label: 'Bawah Lampu Gantung',
    },
  ];

  // Connected Walkable Floor Zones for Floor 5 + Stairwell W54
  const walkableZones: WalkableZone3D[] = [
    { id: 'f5-office', minX: -ROOM_HALF_W, maxX: ROOM_HALF_W, minZ: f5MinZ, maxZ: ROOM_HALF_D, y: elev },
    { id: 'f5-doorway', minX: 1.35, maxX: 2.75, minZ: ROOM_HALF_D - 0.75, maxZ: corMinZ + 0.75, y: elev },
    { id: 'f5-corridor', minX: corMinX, maxX: corMaxX, minZ: corMinZ, maxZ: corMaxZ, y: elev },
    { id: 'f5-meeting-door', minX: 2.2, maxX: 3.8, minZ: corMaxZ - 0.5, maxZ: corMaxZ + 0.5, y: elev },
    { id: 'f5-meeting-alcove', minX: 1.92, maxX: 4.78, minZ: corMaxZ + 0.1, maxZ: 10.35, y: elev },
    ...stairW54.walkableZones,
  ];
  solidObstacles.push(
    { id: 'f5-cor-sl', minX: -5.2, maxX: 2.3, minZ: corMaxZ - 0.02, maxZ: corMaxZ + 0.28, minY: elev, maxY: elev + 3.25, floor: 'floor5' },
    { id: 'f5-cor-sr', minX: 3.7, maxX: 5.05, minZ: corMaxZ - 0.02, maxZ: corMaxZ + 0.28, minY: elev, maxY: elev + 3.25, floor: 'floor5' },
    { id: 'f5-cor-e', minX: corMaxX - 0.02, maxX: corMaxX + 0.3, minZ: corMinZ - 0.1, maxZ: corMaxZ + 0.25, minY: elev, maxY: elev + 3.25, floor: 'floor5' },
    { id: 'f5-cor-w-south', minX: corMinX - 0.28, maxX: corMinX + 0.02, minZ: 5.72, maxZ: corMaxZ + 0.25, minY: elev, maxY: elev + 3.25, floor: 'floor5' },
    { id: 'f5-meet-w', minX: 1.64, maxX: 1.92, minZ: corMaxZ, maxZ: 10.6, minY: elev, maxY: elev + 3.25, floor: 'floor5' },
    { id: 'f5-meet-e', minX: 4.78, maxX: 5.06, minZ: corMaxZ, maxZ: 10.6, minY: elev, maxY: elev + 3.25, floor: 'floor5' },
    { id: 'f5-meet-s', minX: 1.64, maxX: 5.06, minZ: 10.34, maxZ: 10.62, minY: elev, maxY: elev + 3.25, floor: 'floor5' },
    { id: 'f5-meet-desk', minX: 3.16, maxX: 4.54, minZ: 9.38, maxZ: 10.12, minY: elev, maxY: elev + 0.85, floor: 'floor5' },
  );
  solidObstacles.push(...stairW54.solidObstacles);
  const gasValvePos = { x: -1.65, z: 7.1 };

  const puddleZone: AxisBox = { id: 'puddle', minX: -2.48, maxX: -0.82, minZ: 5.05, maxZ: corMaxZ };
  const steamZone: AxisBox = { id: 'steam-zone', minX: -2.48, maxX: -0.82, minZ: 4.65, maxZ: corMaxZ };
  const steamOrigin = { x: -1.65, z: 7.35 };

  return {
    floor5Group,
    stairW54,
    shelters,
    dangerZones,
    solidObstacles,
    walkableZones,
    officeBounds: { id: 'office', minX: -ROOM_HALF_W, maxX: ROOM_HALF_W, minZ: f5MinZ, maxZ: ROOM_HALF_D },
    doorBreachZone: { id: 'door-breach', minX: doorX - 0.9, maxX: doorX + 0.9, minZ: 2.55, maxZ: 4.1 },
    glassZones,
    lowBeamZone: { id: 'low-beam', minX: -0.78, maxX: 0.08, minZ: corMinZ, maxZ: corMaxZ },
    puddleZone,
    steamZone,
    steamOrigin,
    gasValvePos,
    valveWheel,
    powerPanelPos,
    powerPanelBoxGroup,
    powerPanelLedMesh,
    powerPanelHandle,
    powerPanelLedMat,
    liftLockPos,
    liftLockBoxGroup,
    liftLockLedMesh,
    liftLockHandle,
    liftLockLedMat,
    applyTaskLayout: (slots: {
      floor5GasValve: { x: number; z: number; anchorX?: number };
      floor5PowerPanel: { x: number; z: number; anchorX?: number };
      floor5LiftLock: { x: number; z: number; anchorX?: number };
    }) => {
      const gx = slots.floor5GasValve.anchorX ?? slots.floor5GasValve.x;
      gasValvePos.x = slots.floor5GasValve.x;
      gasValvePos.z = slots.floor5GasValve.z;
      gasPipeGroup.position.x = gx;
      gasPipeGroup.updateMatrix();
      gasPipeGroup.updateMatrixWorld(true);
      valveWheel.position.x = gx;
      valveWheel.updateMatrix();
      valveWheel.updateMatrixWorld(true);
      steamEmitter.origin.x = gx;
      steamOrigin.x = gx;
      puddleZone.minX = gx - 0.83;
      puddleZone.maxX = gx + 0.83;
      puddleMesh.position.x = gx;
      puddleMesh.updateMatrix();
      puddleMesh.updateMatrixWorld(true);
      steamZone.minX = gx - 0.83;
      steamZone.maxX = gx + 0.83;
      const gasObs = solidObstacles.find((o) => o.id === 'steam-pipe-solid');
      if (gasObs) {
        gasObs.minX = gx - 0.27;
        gasObs.maxX = gx + 0.27;
      }

      const px = slots.floor5PowerPanel.anchorX ?? slots.floor5PowerPanel.x;
      powerPanelPos.x = slots.floor5PowerPanel.x;
      powerPanelPos.z = slots.floor5PowerPanel.z;
      for (const obj of [
        powerPanelPedestal,
        powerPanelBackplate,
        powerPanelConduit,
        powerPanelBoxGroup,
        powerPanelLedMesh,
        powerPanelHandle,
      ]) {
        obj.position.x = px;
        obj.updateMatrix();
        obj.updateMatrixWorld(true);
      }
      powerPanelObstacle.minX = px - 0.33;
      powerPanelObstacle.maxX = px + 0.33;

      const lx = slots.floor5LiftLock.anchorX ?? slots.floor5LiftLock.x;
      liftLockPos.x = slots.floor5LiftLock.x;
      liftLockPos.z = slots.floor5LiftLock.z;
      for (const obj of [
        liftLockConduit,
        liftLockBoxGroup,
        liftLockLedMesh,
        liftLockHandle,
        liftLockSignMesh,
      ]) {
        obj.position.x = lx;
        obj.updateMatrix();
        obj.updateMatrixWorld(true);
      }
    },
    rubbleGroups,
    npc1Spawn: { x: 2.85, z: 9.05 },
    aftershockTrigger: { id: 'aftershock-corridor', minX: -0.4, maxX: 1.5, minZ: corMinZ, maxZ: corMaxZ },
    elevatorTrigger: { id: 'lift-trap', minX: corMaxX - 1.25, maxX: corMaxX, minZ: elevZ - 0.95, maxZ: elevZ + 0.95 },
    officeDoorPivot,
    doorFrameGroup,
    wallCracksGroup,
    officeWindowShards,
    elevatorDoorLeft,
    elevatorDoorRight,
    elevatorInnerGlowMat,
    elevatorSignMat,
    steamEmitter,
    elevatorSparkEmitter,
    pendants,
    movableProps,
    ceilingTiles,
    bookshelfGroup,
    bookshelfHomeRotZ: bookshelfGroup.rotation.z,
    chairGroup: chair,
    plantGroup,
    fireAlarmGroup,
    deskLampGroup: desk1.deskLampGroup ?? null,
    deskMugGroup: desk1.deskMugGroup ?? null,
    deskBookStackGroup: desk2.deskBookStackGroup ?? null,
    clockGroup,
    framedArt,
    framedArtInner,
    meetTableGroup,
    fallenCabInner,
    gasPipeGroup,
    clockMinuteHand,
    clockHourHand,
    emergencyGlowMat,
    mainLight,
    emergencyLight,
    deskLampBulbMat: desk1.deskLampBulbMat!,
    exitSignMat,
    windowGlassMat,
    shelterDecalMats,
    skylineMesh,
    windowCrackMesh,
    damageLayer,
    dynamicProps,
    medkitPos,
    medkitGroup,
    medkitTarget,
    medkitStations,
  };
}
