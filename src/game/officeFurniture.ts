import * as THREE from 'three';
import type { AxisBox, FloorId } from './earthquakeEngine';
import { FLOOR_ELEVATION } from './earthquakeEngine';
import { loadPolyHavenModel } from '../utils/polyHavenLoader';

export interface FurniturePlacement {
  floor: FloorId;
  assetId:
    | 'sofa_02'
    | 'GreenChair_01'
    | 'drawer_cabinet'
    | 'steel_frame_shelves_01'
    | 'metal_office_desk'
    | 'modern_coffee_table_01'
    | 'classic_laptop'
    | 'television_02'
    | 'wall_clock'
    | 'potted_plant_02'
    | 'CoffeeCart_01'
    | 'office_notepads'
    | 'stationery_supplies'
    | 'vintage_microwave'
    | 'vintage_electric_kettle'
    | 'security_camera_01'
    | 'metal_trash_can'
    | 'desk_lamp_arm_01'
    | 'signal_flashlight'
    | 'vintage_radio_transceiver'
    | 'clipboard'
    | 'binder_notebook'
    | 'Megaphone_01'
    | 'modified_thermos'
    | 'hanging_picture_frame_02'
    | 'dining_chair_02'
    | 'dining_table'
    | 'painted_wooden_cabinet'
    | 'wooden_bookshelf_worn'
    | 'chinese_screen_panels'
    | 'wheelchair_01'
    | 'vintage_crutches_01'
    | 'medical_tape'
    | 'industrial_storage_cart'
    | 'modular_airduct_rectangular_01'
    | 'modular_airduct_circular_01'
    | 'power_box_01';
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  rotY?: number;
  /** Add a solid collision box around ground-level furniture so players never clip through it */
  solid?: boolean;
  /** Optional fallback color if Poly Haven download fails/offline */
  fallbackColor?: number;
  /** Optional extra desktop monitor/keyboard rig on top of a metal_office_desk */
  addDesktopPc?: boolean;
}

export interface SplitAcPlacement {
  floor: FloorId;
  x: number;
  y: number;
  z: number;
  rotY: number;
  temp?: string;
}

export interface ExtraSurfaceSpec {
  floor: FloorId;
  x: number;
  z: number;
  w: number;
  h: number;
  d: number;
  rotY?: number;
}

export interface OfficeFurnitureHandle {
  updateSurfaceTopY: (floor: FloorId, x: number, z: number, actualTopY: number) => void;
  clearRetryTimers: () => void;
}

export interface PopulateOfficeFurnitureParams {
  floorGroups: Record<FloorId, THREE.Group>;
  allSolidObstacles: AxisBox[];
  allowShadows: boolean;
  fitModelToBox: (model: THREE.Object3D, w: number, h: number, d: number) => THREE.Group;
  isDisposed: () => boolean;
  extraSurfaces?: ExtraSurfaceSpec[];
  onModelLoaded?: (fittedRoot?: THREE.Object3D) => void;
  onModelQueued?: () => void;
  onModelSettled?: () => void;
}

/* ===========================
 * CANVAS SIGN / SCREEN HELPERS
 * =========================== */

function makeCanvasTex(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createAcDisplayTexture(temp = '22°C'): THREE.CanvasTexture {
  return makeCanvasTex(128, 48, (ctx, w, h) => {
    ctx.fillStyle = '#091522';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 28px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(temp, 68, 25);
    ctx.fillStyle = '#10b981';
    ctx.beginPath();
    ctx.arc(18, 24, 6, 0, Math.PI * 2);
    ctx.fill();
  });
}

function createMonitorTexture(): THREE.CanvasTexture {
  return makeCanvasTex(256, 144, (ctx) => {
    const grad = ctx.createLinearGradient(0, 0, 0, 144);
    grad.addColorStop(0, '#0f294a');
    grad.addColorStop(1, '#09182c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 144);
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(0, 0, 256, 18);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(8, 26, 48, 108);
    ctx.fillStyle = 'rgba(15, 118, 110, 0.28)';
    ctx.fillRect(64, 26, 182, 48);
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(72, 62);
    ctx.lineTo(106, 52);
    ctx.lineTo(138, 56);
    ctx.lineTo(176, 38);
    ctx.lineTo(234, 42);
    ctx.stroke();
    ctx.fillStyle = 'rgba(226,232,240,0.45)';
    for (let i = 0; i < 4; i++) {
      ctx.fillRect(68, 86 + i * 12, 120 + (i % 2) * 44, 6);
    }
  });
}

function addWallBoard(
  parent: THREE.Group,
  w: number,
  h: number,
  tex: THREE.CanvasTexture,
  x: number,
  y: number,
  z: number,
  rotY: number,
  emissiveHex?: number,
  emissiveIntensity = 0,
): void {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.45,
    metalness: 0.65,
  });
  const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, h + 0.08, 0.045), frameMat);
  g.add(frame);
  const faceMat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: emissiveHex ? 0.24 : 0.62,
    metalness: 0.06,
    ...(emissiveHex
      ? { emissive: emissiveHex, emissiveMap: tex, emissiveIntensity }
      : {}),
  });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), faceMat);
  face.position.z = 0.026;
  g.add(face);
  parent.add(g);
}

/* ===========================
 * PROCEDURAL REALISTIC OFFICE FIXTURES
 * =========================== */

export function buildSplitAcUnit(temp = '22°C', allowShadows = false): THREE.Group {
  const group = new THREE.Group();
  group.name = 'splitAcUnit';

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xeaf0f6,
    roughness: 0.34,
    metalness: 0.08,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.42,
    metalness: 0.2,
  });
  const ventMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.72,
    metalness: 0.25,
  });

  const casing = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.31, 0.22), bodyMat);
  casing.position.set(0, 0, 0.11);
  casing.castShadow = allowShadows;
  casing.receiveShadow = allowShadows;
  group.add(casing);

  const fascia = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.21, 0.05), bodyMat);
  fascia.position.set(0, 0.04, 0.23);
  fascia.rotation.x = 0.08;
  group.add(fascia);

  for (let i = -2; i <= 2; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.012, 0.02), trimMat);
    slat.position.set(0, 0.156, 0.06 + (i + 2) * 0.032);
    group.add(slat);
  }

  const slot = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.062, 0.04), ventMat);
  slot.position.set(0, -0.095, 0.205);
  group.add(slot);

  const louver = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.014, 0.058), trimMat);
  louver.position.set(0, -0.105, 0.235);
  louver.rotation.x = 0.42;
  group.add(louver);

  const accent = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.012, 0.014), trimMat);
  accent.position.set(0, -0.045, 0.246);
  group.add(accent);

  const displayTex = createAcDisplayTexture(temp);
  const displayMat = new THREE.MeshStandardMaterial({
    map: displayTex,
    emissive: 0x0ea5e9,
    emissiveMap: displayTex,
    emissiveIntensity: 0.95,
    roughness: 0.2,
  });
  const display = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.06), displayMat);
  display.position.set(0.32, 0.03, 0.258);
  group.add(display);

  return group;
}

function buildDesktopPcSet(monitorTex: THREE.CanvasTexture): THREE.Group {
  const g = new THREE.Group();
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.42,
    metalness: 0.52,
  });
  const screenMat = new THREE.MeshStandardMaterial({
    map: monitorTex,
    emissive: 0x3b82f6,
    emissiveMap: monitorTex,
    emissiveIntensity: 0.65,
    roughness: 0.16,
  });

  const base = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.016, 0.14), darkMat);
  base.position.set(0, 0.008, -0.14);
  g.add(base);
  const neck = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.18, 0.03), darkMat);
  neck.position.set(0, 0.1, -0.16);
  g.add(neck);
  const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.34, 0.025), darkMat);
  bezel.position.set(0, 0.28, -0.14);
  g.add(bezel);
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.3), screenMat);
  panel.position.set(0, 0.28, -0.125);
  g.add(panel);
  const kb = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.015, 0.13), darkMat);
  kb.position.set(-0.02, 0.008, 0.09);
  g.add(kb);
  const mouse = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.024, 0.09), darkMat);
  mouse.position.set(0.24, 0.012, 0.09);
  g.add(mouse);
  const tower = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.34, 0.32), darkMat);
  tower.position.set(0.42, 0.17, -0.06);
  g.add(tower);
  const powerLed = new THREE.Mesh(
    new THREE.SphereGeometry(0.008, 6, 6),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
  );
  powerLed.position.set(0.42, 0.3, 0.102);
  g.add(powerLed);

  return g;
}

function buildWaterDispenser(x: number, z: number, rotY: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xe6edf4, roughness: 0.28, metalness: 0.2 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.4, metalness: 0.55 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.52, metalness: 0.25 });
  const bottleMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.56,
    roughness: 0.12,
    metalness: 0.08,
  });

  // Plinth base & cabinet body with rounded beveled front fascia
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.05, 0.36), darkMat);
  plinth.position.y = 0.025;
  g.add(plinth);
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.9, 0.33), whiteMat);
  body.position.y = 0.5;
  g.add(body);
  const doorSeam = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.46, 0.015), trimMat);
  doorSeam.position.set(0, 0.31, 0.165);
  g.add(doorSeam);
  const recess = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.065), darkMat);
  recess.position.set(0, 0.72, 0.145);
  g.add(recess);
  const dripTray = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.022, 0.1), trimMat);
  dripTray.position.set(0, 0.61, 0.17);
  g.add(dripTray);
  const hotTap = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.052, 0.045), new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.35 }));
  hotTap.position.set(-0.055, 0.78, 0.18);
  g.add(hotTap);
  const coldTap = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.052, 0.045), new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.35 }));
  coldTap.position.set(0.055, 0.78, 0.18);
  g.add(coldTap);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.06, 16), trimMat);
  collar.position.y = 0.975;
  g.add(collar);
  // Sculpted gallon jug with neck & shoulder taper
  const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.132, 0.132, 0.32, 16), bottleMat);
  bottle.position.y = 1.15;
  g.add(bottle);
  const shoulder = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.132, 0.09, 16), bottleMat);
  shoulder.position.y = 1.355;
  g.add(shoulder);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.042, 0.03, 12), new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.3 }));
  cap.position.y = 1.405;
  g.add(cap);
  return g;
}

function buildOfficePrinterTop(): THREE.Group {
  const g = new THREE.Group();
  const shellMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.34, metalness: 0.18 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.48, metalness: 0.32 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.34, 0.46), shellMat);
  body.position.y = 0.17;
  g.add(body);
  const cassette = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.09, 0.03), darkMat);
  cassette.position.set(0, 0.075, 0.228);
  g.add(cassette);
  const scannerLid = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.06, 0.44), darkMat);
  scannerLid.position.y = 0.37;
  g.add(scannerLid);
  const adf = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.045, 0.3), shellMat);
  adf.position.set(-0.08, 0.42, -0.02);
  g.add(adf);
  const paperTray = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.015, 0.24), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.9 }));
  paperTray.position.set(0, 0.24, 0.22);
  g.add(paperTray);
  const statusLed = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 6), new THREE.MeshBasicMaterial({ color: 0x22c55e }));
  statusLed.position.set(0.22, 0.25, 0.236);
  g.add(statusLed);
  return g;
}

function buildRefrigerator(x: number, z: number, rotY: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  const sideMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.42, metalness: 0.65 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.24, metalness: 0.82 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.38, metalness: 0.72 });
  // Cabinet carcass & toe-kick
  const kick = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.08, 0.62), trimMat);
  kick.position.set(0, 0.04, -0.02);
  g.add(kick);
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.78, 1.76, 0.62), sideMat);
  body.position.set(0, 0.96, -0.02);
  g.add(body);
  // Sculpted upper & lower stainless doors with recessed center reveal
  const upperDoor = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.62, 0.055), steelMat);
  upperDoor.position.set(0, 1.52, 0.315);
  g.add(upperDoor);
  const lowerDoor = new THREE.Mesh(new THREE.BoxGeometry(0.76, 1.09, 0.055), steelMat);
  lowerDoor.position.set(0, 0.64, 0.315);
  g.add(lowerDoor);
  const seam = new THREE.Mesh(new THREE.BoxGeometry(0.77, 0.022, 0.06), trimMat);
  seam.position.set(0, 1.2, 0.318);
  g.add(seam);
  // Ice/water dispenser bay on lower door
  const iceBay = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 0.03), trimMat);
  iceBay.position.set(0.18, 0.96, 0.342);
  g.add(iceBay);
  const iceLed = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.02, 0.01), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
  iceLed.position.set(0.18, 1.06, 0.356);
  g.add(iceLed);
  // Tubular brushed steel handles
  const h1 = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.38, 10), trimMat);
  h1.position.set(-0.27, 1.52, 0.378);
  g.add(h1);
  const h2 = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.48, 10), trimMat);
  h2.position.set(-0.27, 0.88, 0.378);
  g.add(h2);
  return g;
}



function buildKeyCabinet(x: number, y: number, z: number, rotY: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  const tex = makeCanvasTex(128, 160, (ctx) => {
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, 0, 128, 160);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(8, 10, 112, 26);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('KUNCI', 64, 29);
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        ctx.fillStyle = (r + c) % 3 === 0 ? '#ef4444' : '#e2e8f0';
        ctx.fillRect(18 + c * 26, 52 + r * 24, 14, 14);
      }
    }
  });
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.44, 0.1),
    new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.45, metalness: 0.6 }),
  );
  g.add(box);
  const door = new THREE.Mesh(
    new THREE.PlaneGeometry(0.32, 0.4),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4 }),
  );
  door.position.z = 0.053;
  g.add(door);
  return g;
}

function pushBoxObstacle(
  list: AxisBox[],
  id: string,
  floor: FloorId,
  x: number,
  z: number,
  w: number,
  h: number,
  d: number,
  rotY = 0,
): void {
  const cos = Math.abs(Math.cos(rotY));
  const sin = Math.abs(Math.sin(rotY));
  const halfX = (w * cos + d * sin) * 0.5;
  const halfZ = (w * sin + d * cos) * 0.5;
  const elev = FLOOR_ELEVATION[floor];
  list.push({
    id,
    minX: x - halfX + 0.03,
    maxX: x + halfX - 0.03,
    minZ: z - halfZ + 0.03,
    maxZ: z + halfZ - 0.03,
    minY: elev,
    maxY: elev + h,
    floor,
  });
}

/* ===========================
 * SPLIT AC & POLY HAVEN PLACEMENTS
 * =========================== */

export const SPLIT_AC_PLACEMENTS: ReadonlyArray<SplitAcPlacement> = [
  { floor: 'floor5', x: -4.48, y: 2.45, z: -4.4, rotY: Math.PI / 2, temp: '21°C' },
  { floor: 'floor5', x: 4.48, y: 2.45, z: -4.4, rotY: -Math.PI / 2, temp: '22°C' },
  { floor: 'floor4', x: -4.49, y: 2.45, z: -4.4, rotY: Math.PI / 2, temp: '18°C' },
  { floor: 'floor4', x: 4.79, y: 2.45, z: -4.4, rotY: -Math.PI / 2, temp: '18°C' },
  { floor: 'floor3', x: -4.49, y: 2.45, z: -4.4, rotY: Math.PI / 2, temp: '23°C' },
  { floor: 'floor3', x: 4.79, y: 2.45, z: -4.4, rotY: -Math.PI / 2, temp: '22°C' },
  { floor: 'floor2', x: -4.99, y: 2.45, z: -4.4, rotY: Math.PI / 2, temp: '20°C' },
  { floor: 'floor2', x: 4.79, y: 2.45, z: -4.4, rotY: -Math.PI / 2, temp: '21°C' },
  { floor: 'floor1', x: -4.96, y: 2.48, z: -3.2, rotY: Math.PI / 2, temp: '22°C' },
  { floor: 'floor1', x: 5.18, y: 2.48, z: -3.2, rotY: -Math.PI / 2, temp: '23°C' },
];

export const OFFICE_FURNITURE_PLACEMENTS: ReadonlyArray<FurniturePlacement> = [
  // === FLOOR 5: RUANG KERJA EKSEKUTIF & RUANG RAPAT ===
  { floor: 'floor5', assetId: 'sofa_02', x: -2.72, y: 0, z: -5.35, w: 2.0, h: 0.88, d: 0.9, rotY: 0, solid: true, fallbackColor: 0x3b4d63 },
  { floor: 'floor5', assetId: 'modern_coffee_table_01', x: -2.72, y: 0, z: -4.3, w: 1.05, h: 0.44, d: 0.62, rotY: 0, solid: true, fallbackColor: 0x6b4c35 },
  { floor: 'floor5', assetId: 'office_notepads', x: -2.58, y: 0.44, z: -4.27, w: 0.28, h: 0.06, d: 0.22, rotY: 0.25 },
  { floor: 'floor5', assetId: 'potted_plant_02', x: -4.12, y: 0, z: -6.18, w: 0.58, h: 1.05, d: 0.58, rotY: 0.4, solid: true, fallbackColor: 0x2f6f44 },
  { floor: 'floor5', assetId: 'metal_office_desk', x: 2.2, y: 0, z: -5.2, w: 1.5, h: 0.76, d: 0.78, rotY: 0, solid: true, fallbackColor: 0x64748b, addDesktopPc: true },
  { floor: 'floor5', assetId: 'GreenChair_01', x: 2.2, y: 0, z: -4.35, w: 0.56, h: 0.88, d: 0.56, rotY: Math.PI, fallbackColor: 0x2b6e56 },
  { floor: 'floor5', assetId: 'classic_laptop', x: 1.72, y: 0.76, z: -5.0, w: 0.36, h: 0.24, d: 0.28, rotY: 0 },
  { floor: 'floor5', assetId: 'desk_lamp_arm_01', x: 1.56, y: 0.76, z: -5.42, w: 0.28, h: 0.44, d: 0.28, rotY: 0.35 },
  { floor: 'floor5', assetId: 'stationery_supplies', x: 2.66, y: 0.76, z: -4.96, w: 0.22, h: 0.16, d: 0.16, rotY: 0 },
  { floor: 'floor5', assetId: 'drawer_cabinet', x: -4.05, y: 0, z: -3.15, w: 0.62, h: 1.15, d: 0.48, rotY: Math.PI / 2, solid: true, fallbackColor: 0x475569 },
  { floor: 'floor5', assetId: 'steel_frame_shelves_01', x: 4.02, y: 0, z: -4.45, w: 1.18, h: 1.85, d: 0.46, rotY: -Math.PI / 2, solid: true, fallbackColor: 0x4b5563 },
  { floor: 'floor5', assetId: 'metal_trash_can', x: 4.1, y: 0, z: -1.78, w: 0.34, h: 0.62, d: 0.34, rotY: -Math.PI / 2, fallbackColor: 0x334155 },
  { floor: 'floor5', assetId: 'metal_trash_can', x: 4.1, y: 0, z: -2.14, w: 0.34, h: 0.62, d: 0.34, rotY: -Math.PI / 2, fallbackColor: 0x334155 },
  { floor: 'floor5', assetId: 'potted_plant_02', x: 3.95, y: 0, z: -6.1, w: 0.64, h: 1.05, d: 0.64, rotY: -0.5, solid: true, fallbackColor: 0x2f6f44 },
  { floor: 'floor5', assetId: 'CoffeeCart_01', x: 4.42, y: 0, z: 8.28, w: 0.68, h: 0.88, d: 0.48, rotY: -Math.PI / 2, solid: true, fallbackColor: 0x6b4c35 },
  { floor: 'floor5', assetId: 'office_notepads', x: 3.48, y: 0.76, z: 9.72, w: 0.24, h: 0.06, d: 0.18, rotY: 0 },
  { floor: 'floor5', assetId: 'clipboard', x: 3.82, y: 0.76, z: 9.68, w: 0.22, h: 0.04, d: 0.26, rotY: 0 },
  { floor: 'floor5', assetId: 'dining_chair_02', x: 2.64, y: 0, z: 9.72, w: 0.52, h: 0.88, d: 0.52, rotY: Math.PI / 2, fallbackColor: 0x4b5563 },
  { floor: 'floor5', assetId: 'dining_chair_02', x: 3.65, y: 0, z: 9.02, w: 0.52, h: 0.88, d: 0.52, rotY: 0, fallbackColor: 0x4b5563 },
  { floor: 'floor5', assetId: 'television_02', x: 4.42, y: 1.55, z: -1.9, w: 0.14, h: 0.72, d: 1.18, rotY: -Math.PI / 2 },
  { floor: 'floor5', assetId: 'security_camera_01', x: -4.2, y: 2.76, z: 4.45, w: 0.26, h: 0.18, d: 0.28, rotY: -Math.PI * 0.35 },
  // Floor 5 East co-working island (fills center-right empty floor, clear of Annex door & NPC-1)
  { floor: 'floor5', assetId: 'metal_office_desk', x: 2.05, y: 0, z: -1.55, w: 1.5, h: 0.76, d: 0.78, rotY: 0, solid: true, fallbackColor: 0x64748b, addDesktopPc: true },
  { floor: 'floor5', assetId: 'GreenChair_01', x: 2.05, y: 0, z: -0.78, w: 0.56, h: 0.88, d: 0.56, rotY: Math.PI, fallbackColor: 0x2b6e56 },
  { floor: 'floor5', assetId: 'desk_lamp_arm_01', x: 1.46, y: 0.76, z: -1.76, w: 0.28, h: 0.44, d: 0.28, rotY: 0.35 },
  { floor: 'floor5', assetId: 'binder_notebook', x: 2.56, y: 0.76, z: -1.42, w: 0.26, h: 0.08, d: 0.3, rotY: -0.2 },
  { floor: 'floor5', assetId: 'modified_thermos', x: 2.58, y: 0.76, z: -1.76, w: 0.1, h: 0.26, d: 0.1, rotY: 0.3 },
  // Floor 5 North window credenza (fills center gap beneath back window)
  { floor: 'floor5', assetId: 'painted_wooden_cabinet', x: -0.15, y: 0, z: -6.18, w: 1.35, h: 0.68, d: 0.44, rotY: 0, solid: true, fallbackColor: 0x475569 },
  { floor: 'floor5', assetId: 'binder_notebook', x: -0.48, y: 0.68, z: -6.16, w: 0.26, h: 0.08, d: 0.3, rotY: 0.15 },
  { floor: 'floor5', assetId: 'office_notepads', x: 0.05, y: 0.68, z: -6.15, w: 0.26, h: 0.06, d: 0.2, rotY: -0.12 },
  { floor: 'floor5', assetId: 'stationery_supplies', x: 0.36, y: 0.68, z: -6.18, w: 0.22, h: 0.15, d: 0.18, rotY: 0.2 },
  // Floor 5 foreground Desk 2 chair & desktop props (chair non-solid so under-desk shelter stays clear)
  { floor: 'floor5', assetId: 'GreenChair_01', x: -1.65, y: 0, z: 2.98, w: 0.56, h: 0.88, d: 0.56, rotY: Math.PI, fallbackColor: 0x2b6e56 },
  { floor: 'floor5', assetId: 'classic_laptop', x: -1.42, y: 0.86, z: 2.02, w: 0.36, h: 0.24, d: 0.28, rotY: 0.12 },
  { floor: 'floor5', assetId: 'desk_lamp_arm_01', x: -2.28, y: 0.86, z: 1.88, w: 0.28, h: 0.44, d: 0.28, rotY: 0.4 },
  // Floor 5 West wall filing cabinet & South-East print station
  { floor: 'floor5', assetId: 'drawer_cabinet', x: -4.12, y: 0, z: -0.35, w: 0.64, h: 1.12, d: 0.48, rotY: Math.PI / 2, solid: true, fallbackColor: 0x475569 },
  { floor: 'floor5', assetId: 'industrial_storage_cart', x: 3.98, y: 0, z: 2.38, w: 0.78, h: 0.76, d: 0.56, rotY: -Math.PI / 2, solid: true, fallbackColor: 0x475569 },
  { floor: 'floor5', assetId: 'potted_plant_02', x: 3.95, y: 0, z: 3.25, w: 0.55, h: 0.98, d: 0.55, rotY: -0.3, solid: true, fallbackColor: 0x2f6f44 },
  { floor: 'floor5', assetId: 'hanging_picture_frame_02', x: 4.44, y: 1.65, z: 2.25, w: 0.92, h: 0.64, d: 0.06, rotY: -Math.PI / 2 },
  // Floor 5 corridor accents
  { floor: 'floor5', assetId: 'potted_plant_02', x: 4.32, y: 0, z: 6.85, w: 0.56, h: 1.0, d: 0.56, rotY: 0.5, solid: true, fallbackColor: 0x2f6f44 },
  { floor: 'floor5', assetId: 'hanging_picture_frame_02', x: -1.5, y: 1.72, z: 4.06, w: 0.95, h: 0.66, d: 0.06, rotY: 0 },

  // === FLOOR 4: RUANG OPERASIONAL & SERVER IT ===
  { floor: 'floor4', assetId: 'metal_office_desk', x: -2.6, y: 0, z: -5.3, w: 1.55, h: 0.76, d: 0.78, rotY: 0, solid: true, fallbackColor: 0x64748b, addDesktopPc: true },
  { floor: 'floor4', assetId: 'GreenChair_01', x: -2.6, y: 0, z: -4.42, w: 0.56, h: 0.88, d: 0.56, rotY: Math.PI, fallbackColor: 0x2b6e56 },
  { floor: 'floor4', assetId: 'classic_laptop', x: -3.08, y: 0.76, z: -5.12, w: 0.36, h: 0.24, d: 0.28, rotY: 0.22 },
  { floor: 'floor4', assetId: 'desk_lamp_arm_01', x: -3.22, y: 0.76, z: -5.48, w: 0.28, h: 0.44, d: 0.28, rotY: 0.3 },
  { floor: 'floor4', assetId: 'stationery_supplies', x: -2.05, y: 0.76, z: -5.12, w: 0.22, h: 0.15, d: 0.18, rotY: -0.3 },
  { floor: 'floor4', assetId: 'metal_office_desk', x: 2.35, y: 0, z: -5.3, w: 1.55, h: 0.76, d: 0.78, rotY: 0, solid: true, fallbackColor: 0x64748b, addDesktopPc: true },
  { floor: 'floor4', assetId: 'GreenChair_01', x: 2.35, y: 0, z: -4.42, w: 0.56, h: 0.88, d: 0.56, rotY: Math.PI, fallbackColor: 0x2b6e56 },
  { floor: 'floor4', assetId: 'office_notepads', x: 1.85, y: 0.76, z: -5.12, w: 0.26, h: 0.06, d: 0.2, rotY: 0.18 },
  { floor: 'floor4', assetId: 'clipboard', x: 2.86, y: 0.76, z: -5.06, w: 0.22, h: 0.04, d: 0.24, rotY: 0 },
  { floor: 'floor4', assetId: 'steel_frame_shelves_01', x: 4.35, y: 0, z: -4.4, w: 1.25, h: 1.9, d: 0.48, rotY: -Math.PI / 2, solid: true, fallbackColor: 0x4b5563 },
  { floor: 'floor4', assetId: 'drawer_cabinet', x: -4.08, y: 0, z: -4.15, w: 0.65, h: 1.15, d: 0.5, rotY: Math.PI / 2, solid: true, fallbackColor: 0x475569 },
  { floor: 'floor4', assetId: 'potted_plant_02', x: -4.0, y: 0, z: -5.9, w: 0.6, h: 1.0, d: 0.6, rotY: 0.3, solid: true, fallbackColor: 0x2f6f44 },
  { floor: 'floor4', assetId: 'potted_plant_02', x: 4.2, y: 0, z: -5.9, w: 0.6, h: 1.0, d: 0.6, rotY: -0.4, solid: true, fallbackColor: 0x2f6f44 },
  { floor: 'floor4', assetId: 'television_02', x: 4.74, y: 1.55, z: -1.8, w: 0.14, h: 0.72, d: 1.18, rotY: -Math.PI / 2 },
  { floor: 'floor4', assetId: 'wall_clock', x: -4.46, y: 2.15, z: -1.8, w: 0.08, h: 0.38, d: 0.38, rotY: Math.PI / 2 },
  { floor: 'floor4', assetId: 'security_camera_01', x: 4.55, y: 2.75, z: 3.3, w: 0.26, h: 0.18, d: 0.28, rotY: -Math.PI * 0.78 },
  { floor: 'floor4', assetId: 'power_box_01', x: 4.35, y: 0, z: -3.2, w: 0.66, h: 1.65, d: 0.56, rotY: -Math.PI / 2, solid: true, fallbackColor: 0x1e293b },
  // Floor 4 North diagnostic credenza, South-Center ops terminal & East-South storage
  { floor: 'floor4', assetId: 'painted_wooden_cabinet', x: 0.0, y: 0, z: -5.85, w: 1.35, h: 0.78, d: 0.52, rotY: 0, solid: true, fallbackColor: 0x334155 },
  { floor: 'floor4', assetId: 'classic_laptop', x: -0.22, y: 0.78, z: -5.82, w: 0.36, h: 0.24, d: 0.28, rotY: 0.15 },
  { floor: 'floor4', assetId: 'office_notepads', x: 0.38, y: 0.78, z: -5.8, w: 0.26, h: 0.06, d: 0.2, rotY: -0.2 },
  { floor: 'floor4', assetId: 'metal_office_desk', x: 0.45, y: 0, z: 3.22, w: 1.45, h: 0.76, d: 0.66, rotY: Math.PI, solid: true, fallbackColor: 0x64748b, addDesktopPc: true },
  { floor: 'floor4', assetId: 'industrial_storage_cart', x: -0.95, y: 0, z: 3.26, w: 0.68, h: 0.74, d: 0.52, rotY: Math.PI, solid: true, fallbackColor: 0x475569 },
  { floor: 'floor4', assetId: 'drawer_cabinet', x: 4.42, y: 0, z: 1.55, w: 0.64, h: 1.15, d: 0.48, rotY: -Math.PI / 2, solid: true, fallbackColor: 0x475569 },
  { floor: 'floor4', assetId: 'metal_trash_can', x: 4.44, y: 0, z: 2.25, w: 0.34, h: 0.62, d: 0.34, rotY: -Math.PI / 2, fallbackColor: 0x334155 },

  // === FLOOR 3: DAPUR, KAFETARIA & RUANG KLINIK ===
  { floor: 'floor3', assetId: 'sofa_02', x: -2.55, y: 0, z: -5.45, w: 2.0, h: 0.88, d: 0.9, rotY: 0, solid: true, fallbackColor: 0x3b4d63 },
  { floor: 'floor3', assetId: 'modern_coffee_table_01', x: -2.85, y: 0, z: -4.4, w: 1.05, h: 0.44, d: 0.62, rotY: 0, solid: true, fallbackColor: 0x6b4c35 },
  { floor: 'floor3', assetId: 'CoffeeCart_01', x: -4.05, y: 0, z: -3.55, w: 0.68, h: 0.88, d: 0.48, rotY: Math.PI / 2, solid: true, fallbackColor: 0x6b4c35 },
  { floor: 'floor3', assetId: 'painted_wooden_cabinet', x: 0.56, y: 0, z: -1.65, w: 1.16, h: 0.86, d: 0.58, rotY: 0, solid: true, fallbackColor: 0x334155 },
  { floor: 'floor3', assetId: 'metal_trash_can', x: -4.08, y: 0, z: -1.62, w: 0.34, h: 0.62, d: 0.34, rotY: Math.PI / 2, fallbackColor: 0x334155 },
  { floor: 'floor3', assetId: 'metal_trash_can', x: -4.08, y: 0, z: -1.98, w: 0.34, h: 0.62, d: 0.34, rotY: Math.PI / 2, fallbackColor: 0x334155 },
  // Poly Haven kitchen appliances on cafeteria side counter (x = 0.42, y = 0.90m surface beside electric_stove)
  { floor: 'floor3', assetId: 'vintage_microwave', x: 0.42, y: 0.90, z: -1.65, w: 0.46, h: 0.30, d: 0.34, rotY: 0 },
  { floor: 'floor3', assetId: 'vintage_electric_kettle', x: 0.88, y: 0.90, z: -1.65, w: 0.20, h: 0.24, d: 0.20, rotY: -0.4 },
  // Poly Haven industrial range exhaust hood & duct flue above electric_stove
  { floor: 'floor3', assetId: 'modular_airduct_rectangular_01', x: -0.5, y: 2.02, z: -1.65, w: 1.15, h: 0.28, d: 0.62, rotY: Math.PI / 2 },
  { floor: 'floor3', assetId: 'modular_airduct_circular_01', x: -0.5, y: 2.3, z: -1.78, w: 0.34, h: 1.05, d: 0.34, rotY: 0 },
  // Center cafeteria dining set (Poly Haven dining_table + dining_chair_02)
  { floor: 'floor3', assetId: 'dining_table', x: 0.15, y: 0, z: -5.0, w: 1.1, h: 0.76, d: 0.74, rotY: 0, solid: true, fallbackColor: 0x6b4c35 },
  { floor: 'floor3', assetId: 'dining_chair_02', x: -0.72, y: 0, z: -5.0, w: 0.52, h: 0.86, d: 0.52, rotY: Math.PI / 2, fallbackColor: 0x2b6e56 },
  { floor: 'floor3', assetId: 'dining_chair_02', x: 1.02, y: 0, z: -5.0, w: 0.52, h: 0.86, d: 0.52, rotY: -Math.PI / 2, fallbackColor: 0x2b6e56 },
  { floor: 'floor3', assetId: 'modified_thermos', x: 0.18, y: 0.76, z: -4.95, w: 0.1, h: 0.26, d: 0.1, rotY: 0.2 },
  // NE clinic consultation desk, privacy screen, wheelchair & crutches (all Poly Haven)
  { floor: 'floor3', assetId: 'metal_office_desk', x: 2.85, y: 0, z: -5.3, w: 1.45, h: 0.76, d: 0.76, rotY: 0, solid: true, fallbackColor: 0x64748b, addDesktopPc: true },
  { floor: 'floor3', assetId: 'GreenChair_01', x: 2.85, y: 0, z: -4.45, w: 0.56, h: 0.88, d: 0.56, rotY: Math.PI, fallbackColor: 0x2b6e56 },
  { floor: 'floor3', assetId: 'office_notepads', x: 2.38, y: 0.76, z: -5.12, w: 0.26, h: 0.06, d: 0.2, rotY: 0.12 },
  { floor: 'floor3', assetId: 'clipboard', x: 3.36, y: 0.76, z: -5.06, w: 0.22, h: 0.04, d: 0.24, rotY: 0 },
  { floor: 'floor3', assetId: 'medical_tape', x: 2.46, y: 0.76, z: -5.48, w: 0.12, h: 0.08, d: 0.12, rotY: 0.3 },
  { floor: 'floor3', assetId: 'chinese_screen_panels', x: 1.18, y: 0, z: -3.2, w: 1.65, h: 1.75, d: 0.26, rotY: Math.PI / 2, fallbackColor: 0xbae6fd },
  { floor: 'floor3', assetId: 'wheelchair_01', x: 3.42, y: 0, z: -2.52, w: 0.72, h: 0.94, d: 0.88, rotY: -Math.PI * 0.72, solid: true, fallbackColor: 0x475569 },
  { floor: 'floor3', assetId: 'vintage_crutches_01', x: 4.35, y: 0, z: -2.4, w: 0.32, h: 1.24, d: 0.28, rotY: -Math.PI * 0.4 },
  { floor: 'floor3', assetId: 'steel_frame_shelves_01', x: 4.35, y: 0, z: -4.35, w: 1.2, h: 1.85, d: 0.46, rotY: -Math.PI / 2, solid: true, fallbackColor: 0x4b5563 },
  { floor: 'floor3', assetId: 'drawer_cabinet', x: 4.32, y: 0, z: -0.9, w: 0.62, h: 1.12, d: 0.48, rotY: -Math.PI / 2, solid: true, fallbackColor: 0x475569 },
  { floor: 'floor3', assetId: 'potted_plant_02', x: -4.05, y: 0, z: -5.85, w: 0.6, h: 1.0, d: 0.6, rotY: 0.25, solid: true, fallbackColor: 0x2f6f44 },
  { floor: 'floor3', assetId: 'wall_clock', x: -4.46, y: 2.15, z: -1.6, w: 0.08, h: 0.38, d: 0.38, rotY: Math.PI / 2 },
  { floor: 'floor3', assetId: 'hanging_picture_frame_02', x: 1.9, y: 1.78, z: -6.34, w: 0.95, h: 0.68, d: 0.06, rotY: 0 },
  { floor: 'floor3', assetId: 'television_02', x: 4.74, y: 1.55, z: 0.6, w: 0.14, h: 0.72, d: 1.18, rotY: -Math.PI / 2 },
  // Floor 3 West-South cafeteria seating, South-Center sideboard & South-East clinic rack
  { floor: 'floor3', assetId: 'dining_table', x: -3.62, y: 0, z: 1.95, w: 1.15, h: 0.76, d: 0.76, rotY: Math.PI / 2, solid: true, fallbackColor: 0x6b4c35 },
  { floor: 'floor3', assetId: 'dining_chair_02', x: -3.62, y: 0, z: 1.18, w: 0.52, h: 0.86, d: 0.52, rotY: 0, fallbackColor: 0x2b6e56 },
  { floor: 'floor3', assetId: 'dining_chair_02', x: -3.62, y: 0, z: 2.72, w: 0.52, h: 0.86, d: 0.52, rotY: Math.PI, fallbackColor: 0x2b6e56 },
  { floor: 'floor3', assetId: 'modified_thermos', x: -3.62, y: 0.76, z: 1.95, w: 0.1, h: 0.26, d: 0.1, rotY: 0.3 },
  { floor: 'floor3', assetId: 'painted_wooden_cabinet', x: -0.35, y: 0, z: 3.28, w: 1.35, h: 0.86, d: 0.52, rotY: Math.PI, solid: true, fallbackColor: 0x475569 },
  { floor: 'floor3', assetId: 'vintage_electric_kettle', x: -0.62, y: 0.86, z: 3.28, w: 0.2, h: 0.24, d: 0.2, rotY: 0.4 },
  { floor: 'floor3', assetId: 'potted_plant_02', x: 0.65, y: 0, z: 3.28, w: 0.56, h: 0.98, d: 0.56, rotY: 0.2, solid: true, fallbackColor: 0x2f6f44 },
  { floor: 'floor3', assetId: 'steel_frame_shelves_01', x: 4.4, y: 0, z: 1.55, w: 1.15, h: 1.82, d: 0.46, rotY: -Math.PI / 2, solid: true, fallbackColor: 0x4b5563 },

  // === FLOOR 2: RUANG ARSIP & RUANG UTILITAS ===
  { floor: 'floor2', assetId: 'metal_office_desk', x: -3.35, y: 0, z: -5.3, w: 1.45, h: 0.76, d: 0.74, rotY: 0, solid: true, fallbackColor: 0x64748b },
  { floor: 'floor2', assetId: 'classic_laptop', x: -3.35, y: 0.76, z: -5.25, w: 0.36, h: 0.24, d: 0.28, rotY: 0.1 },
  { floor: 'floor2', assetId: 'stationery_supplies', x: -2.85, y: 0.76, z: -5.18, w: 0.22, h: 0.15, d: 0.18, rotY: 0.3 },
  { floor: 'floor2', assetId: 'binder_notebook', x: -3.82, y: 0.76, z: -5.22, w: 0.26, h: 0.08, d: 0.3, rotY: -0.22 },
  { floor: 'floor2', assetId: 'GreenChair_01', x: -3.35, y: 0, z: -4.48, w: 0.56, h: 0.88, d: 0.56, rotY: Math.PI, fallbackColor: 0x2b6e56 },
  { floor: 'floor2', assetId: 'wooden_bookshelf_worn', x: -4.55, y: 0, z: -3.55, w: 1.25, h: 1.9, d: 0.46, rotY: Math.PI / 2, solid: true, fallbackColor: 0x6b4c35 },
  { floor: 'floor2', assetId: 'drawer_cabinet', x: -2.18, y: 0, z: -3.45, w: 0.6, h: 1.15, d: 0.46, rotY: -Math.PI / 2, solid: true, fallbackColor: 0x475569 },
  { floor: 'floor2', assetId: 'sofa_02', x: -0.15, y: 0, z: -5.45, w: 1.95, h: 0.88, d: 0.88, rotY: 0, solid: true, fallbackColor: 0x3b4d63 },
  { floor: 'floor2', assetId: 'modern_coffee_table_01', x: -0.15, y: 0, z: -4.4, w: 1.0, h: 0.44, d: 0.6, rotY: 0, solid: true, fallbackColor: 0x6b4c35 },
  { floor: 'floor2', assetId: 'industrial_storage_cart', x: 1.62, y: 0, z: -5.85, w: 0.72, h: 0.74, d: 0.58, rotY: 0, solid: true, fallbackColor: 0x475569 },
  { floor: 'floor2', assetId: 'steel_frame_shelves_01', x: 2.85, y: 0, z: -5.85, w: 1.5, h: 1.92, d: 0.48, rotY: 0, solid: true, fallbackColor: 0x4b5563 },
  { floor: 'floor2', assetId: 'drawer_cabinet', x: 4.35, y: 0, z: -4.98, w: 0.65, h: 1.15, d: 0.48, rotY: -Math.PI / 2, solid: true, fallbackColor: 0x475569 },
  { floor: 'floor2', assetId: 'potted_plant_02', x: 4.25, y: 0, z: -5.85, w: 0.6, h: 1.0, d: 0.6, rotY: -0.3, solid: true, fallbackColor: 0x2f6f44 },
  { floor: 'floor2', assetId: 'wall_clock', x: 4.74, y: 2.15, z: -1.6, w: 0.08, h: 0.38, d: 0.38, rotY: -Math.PI / 2 },
  // Floor 2 West archive cabinet, East sorting desk, East wall bookshelf & Utility shelf
  { floor: 'floor2', assetId: 'drawer_cabinet', x: -4.58, y: 0, z: 2.85, w: 0.62, h: 1.15, d: 0.48, rotY: Math.PI / 2, solid: true, fallbackColor: 0x475569 },
  { floor: 'floor2', assetId: 'metal_office_desk', x: 0.45, y: 0, z: 2.95, w: 1.4, h: 0.76, d: 0.68, rotY: Math.PI, solid: true, fallbackColor: 0x64748b },
  { floor: 'floor2', assetId: 'binder_notebook', x: 0.15, y: 0.76, z: 2.92, w: 0.26, h: 0.08, d: 0.3, rotY: 0.18 },
  { floor: 'floor2', assetId: 'clipboard', x: 0.75, y: 0.76, z: 2.94, w: 0.22, h: 0.04, d: 0.26, rotY: -0.25 },
  { floor: 'floor2', assetId: 'wooden_bookshelf_worn', x: 4.44, y: 0, z: -2.55, w: 1.25, h: 1.88, d: 0.46, rotY: -Math.PI / 2, solid: true, fallbackColor: 0x6b4c35 },
  { floor: 'floor2', assetId: 'steel_frame_shelves_01', x: -4.68, y: 0, z: 4.65, w: 1.15, h: 1.85, d: 0.44, rotY: Math.PI / 2, solid: true, fallbackColor: 0x4b5563 },

  // === FLOOR 1: LOBBY RESEPSIONIS & RUANG SECURITY ===
  { floor: 'floor1', assetId: 'sofa_02', x: -1.85, y: 0, z: -4.5, w: 2.15, h: 0.88, d: 0.92, rotY: 0, solid: true, fallbackColor: 0x3b4d63 },
  { floor: 'floor1', assetId: 'modern_coffee_table_01', x: -1.85, y: 0, z: -3.35, w: 1.12, h: 0.44, d: 0.65, rotY: 0, solid: true, fallbackColor: 0x6b4c35 },
  { floor: 'floor1', assetId: 'GreenChair_01', x: -3.25, y: 0, z: -3.35, w: 0.56, h: 0.88, d: 0.56, rotY: Math.PI / 2, fallbackColor: 0x2b6e56 },
  { floor: 'floor1', assetId: 'GreenChair_01', x: -0.45, y: 0, z: -3.35, w: 0.56, h: 0.88, d: 0.56, rotY: -Math.PI / 2, fallbackColor: 0x2b6e56 },
  { floor: 'floor1', assetId: 'potted_plant_02', x: -4.4, y: 0, z: -4.7, w: 0.68, h: 1.15, d: 0.68, rotY: 0.4, solid: true, fallbackColor: 0x2f6f44 },
  { floor: 'floor1', assetId: 'potted_plant_02', x: 0.95, y: 0, z: -4.7, w: 0.68, h: 1.15, d: 0.68, rotY: -0.4, solid: true, fallbackColor: 0x2f6f44 },
  { floor: 'floor1', assetId: 'drawer_cabinet', x: -4.55, y: 0, z: -2.25, w: 0.64, h: 1.15, d: 0.48, rotY: Math.PI / 2, solid: true, fallbackColor: 0x475569 },
  { floor: 'floor1', assetId: 'metal_trash_can', x: -4.52, y: 0, z: 3.97, w: 0.34, h: 0.62, d: 0.34, rotY: Math.PI / 2, fallbackColor: 0x334155 },
  { floor: 'floor1', assetId: 'metal_trash_can', x: -4.52, y: 0, z: 4.33, w: 0.34, h: 0.62, d: 0.34, rotY: Math.PI / 2, fallbackColor: 0x334155 },
  { floor: 'floor1', assetId: 'television_02', x: -1.85, y: 1.68, z: -5.33, w: 1.55, h: 0.88, d: 0.14, rotY: 0 },
  { floor: 'floor1', assetId: 'wall_clock', x: -1.85, y: 2.55, z: -5.35, w: 0.38, h: 0.38, d: 0.08, rotY: 0 },
  { floor: 'floor1', assetId: 'stationery_supplies', x: -0.1, y: 0.78, z: 1.15, w: 0.28, h: 0.18, d: 0.22, rotY: -Math.PI / 2 },
  { floor: 'floor1', assetId: 'binder_notebook', x: -0.05, y: 0.78, z: 2.15, w: 0.26, h: 0.08, d: 0.3, rotY: 0.22 },
  { floor: 'floor1', assetId: 'classic_laptop', x: -0.08, y: 0.78, z: 1.65, w: 0.38, h: 0.24, d: 0.3, rotY: -Math.PI / 2 },
  { floor: 'floor1', assetId: 'security_camera_01', x: -4.8, y: 2.78, z: -0.1, w: 0.26, h: 0.18, d: 0.28, rotY: Math.PI * 0.28 },
  // Security Command Booth
  { floor: 'floor1', assetId: 'metal_office_desk', x: 3.3, y: 0, z: -4.45, w: 1.5, h: 0.76, d: 0.76, rotY: 0, solid: true, fallbackColor: 0x64748b, addDesktopPc: true },
  { floor: 'floor1', assetId: 'GreenChair_01', x: 3.3, y: 0, z: -3.6, w: 0.56, h: 0.88, d: 0.56, rotY: Math.PI, fallbackColor: 0x2b6e56 },
  { floor: 'floor1', assetId: 'classic_laptop', x: 2.82, y: 0.76, z: -4.28, w: 0.34, h: 0.24, d: 0.26, rotY: 0 },
  { floor: 'floor1', assetId: 'office_notepads', x: 3.42, y: 0.76, z: -4.21, w: 0.22, h: 0.06, d: 0.18, rotY: 0 },
  { floor: 'floor1', assetId: 'Megaphone_01', x: 4.76, y: 1.85, z: -2.4, w: 0.24, h: 0.2, d: 0.32, rotY: -0.45 },
  { floor: 'floor1', assetId: 'signal_flashlight', x: 3.86, y: 0.76, z: -4.22, w: 0.14, h: 0.1, d: 0.2, rotY: 0 },
  { floor: 'floor1', assetId: 'vintage_radio_transceiver', x: 2.76, y: 0.76, z: -4.64, w: 0.24, h: 0.2, d: 0.16, rotY: 0 },
  { floor: 'floor1', assetId: 'steel_frame_shelves_01', x: 4.78, y: 0, z: -2.4, w: 1.2, h: 1.85, d: 0.45, rotY: -Math.PI / 2, solid: true, fallbackColor: 0x4b5563 },
  // Floor 1 South Lobby waiting lounge, East credenza & Security Booth cabinet
  { floor: 'floor1', assetId: 'sofa_02', x: -2.1, y: 0, z: 7.52, w: 2.1, h: 0.88, d: 0.9, rotY: Math.PI, solid: true, fallbackColor: 0x3b4d63 },
  { floor: 'floor1', assetId: 'modern_coffee_table_01', x: -2.1, y: 0, z: 6.38, w: 1.05, h: 0.44, d: 0.6, rotY: 0, solid: true, fallbackColor: 0x6b4c35 },
  { floor: 'floor1', assetId: 'office_notepads', x: -2.0, y: 0.44, z: 6.38, w: 0.26, h: 0.06, d: 0.2, rotY: 0.22 },
  { floor: 'floor1', assetId: 'GreenChair_01', x: -3.55, y: 0, z: 6.6, w: 0.56, h: 0.88, d: 0.56, rotY: Math.PI * 0.4, fallbackColor: 0x2b6e56 },
  { floor: 'floor1', assetId: 'potted_plant_02', x: -4.45, y: 0, z: 7.55, w: 0.64, h: 1.12, d: 0.64, rotY: 0.3, solid: true, fallbackColor: 0x2f6f44 },
  { floor: 'floor1', assetId: 'potted_plant_02', x: 0.35, y: 0, z: 7.55, w: 0.64, h: 1.12, d: 0.64, rotY: -0.4, solid: true, fallbackColor: 0x2f6f44 },
  { floor: 'floor1', assetId: 'painted_wooden_cabinet', x: 4.72, y: 0, z: 4.75, w: 1.15, h: 0.86, d: 0.48, rotY: -Math.PI / 2, solid: true, fallbackColor: 0x475569 },
  { floor: 'floor1', assetId: 'drawer_cabinet', x: 4.55, y: 0, z: -0.45, w: 0.62, h: 1.12, d: 0.48, rotY: -Math.PI / 2, solid: true, fallbackColor: 0x475569 },
];

/**
 * Adds bespoke room-function details so every room clearly reads as its real role:
 * Executive Office, Meeting Alcove, IT Ops/NOC, Kitchen/Cafeteria, Clinic, Archive, Utility, Lobby, Security Command.
 */
function populateRoomSpecificDetails(
  floorGroups: Record<FloorId, THREE.Group>,
  allSolidObstacles: AxisBox[],
): { floor2PrinterTop?: THREE.Group; floor5PrinterTop?: THREE.Group } {
  let floor2PrinterTop: THREE.Group | undefined;
  let floor5PrinterTop: THREE.Group | undefined;
  const rugMat = new THREE.MeshStandardMaterial({
    color: 0x3f4756,
    roughness: 0.94,
    metalness: 0.02,
  });
  const rugWarmMat = new THREE.MeshStandardMaterial({
    color: 0x52453a,
    roughness: 0.94,
    metalness: 0.02,
  });
  // === FLOOR 5: Executive Office & Meeting Room ===
  const f5 = floorGroups.floor5;
  if (f5) {
    // Whiteboard "RENCANA EVAKUASI & TARGET Q4" on West wall
    const wbTex = makeCanvasTex(512, 256, (ctx, w, h) => {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#003A70';
      ctx.fillRect(0, 0, w, 46);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 24px sans-serif';
      ctx.fillText('RUANG KERJA · PAPAN TARGET & K3', 20, 31);
      ctx.strokeStyle = '#0ea5e9';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(32, 180);
      ctx.lineTo(130, 145);
      ctx.lineTo(240, 160);
      ctx.lineTo(350, 95);
      ctx.lineTo(465, 76);
      ctx.stroke();
      ctx.fillStyle = '#1e293b';
      ctx.font = '18px sans-serif';
      ctx.fillText('• Drop, Cover, Hold On saat gempa', 26, 214);
      ctx.fillText('• Kumpul di Halaman Barat (Titik Kumpul)', 26, 240);
    });
    addWallBoard(f5, 1.9, 0.95, wbTex, -4.46, 1.62, -4.4, Math.PI / 2);

    // Meeting alcove presentation screen on East wall of alcove
    const meetTex = makeCanvasTex(512, 256, (ctx, w, h) => {
      ctx.fillStyle = '#0b223d';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#009B4D';
      ctx.fillRect(0, 0, w, 48);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 26px sans-serif';
      ctx.fillText('AGENDA RAPAT TIM · Q4 2026', 24, 33);
      ctx.fillStyle = '#f5a623';
      ctx.font = '20px sans-serif';
      ctx.fillText('1. Audit Struktur & Jalur Tangga Darurat', 28, 102);
      ctx.fillText('2. Simulasi Evakuasi 5 Lantai (Tanpa Lift)', 28, 142);
      ctx.fillText('3. Pemeriksaan APAR & Panel MCB', 28, 182);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '16px monospace';
      ctx.fillText('STATUS: SIAGA K3 · 0 INSIDEN', 28, 228);
    });
    addWallBoard(f5, 1.65, 0.86, meetTex, 4.74, 1.72, 8.95, -Math.PI / 2, 0x0ea5e9, 0.35);

    // Water dispenser & dual Poly Haven trash bin hitbox
    f5.add(buildWaterDispenser(-4.22, -1.9, Math.PI / 2));
    pushBoxObstacle(allSolidObstacles, 'f5-water-disp', 'floor5', -4.22, -1.9, 0.36, 1.38, 0.36);
    pushBoxObstacle(allSolidObstacles, 'f5-trash-bin', 'floor5', 4.1, -1.96, 0.72, 0.66, 0.38, -Math.PI / 2);

    // Woven area rug grounding the East co-working workstation
    const f5EastRug = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.012, 2.35), rugWarmMat);
    f5EastRug.position.set(2.05, 0.006, -1.42);
    f5EastRug.receiveShadow = true;
    f5.add(f5EastRug);

    // Office multifunction printer resting on South-East storage cart
    const f5Printer = buildOfficePrinterTop();
    f5Printer.position.set(3.98, 0.76, 2.38);
    f5Printer.rotation.y = -Math.PI / 2;
    f5.add(f5Printer);
    floor5PrinterTop = f5Printer;
  }

  // === FLOOR 4: Server & IT Operations Room (NOC) ===
  const f4 = floorGroups.floor4;
  if (f4) {
    // Glowing NOC Operations Wall Dashboard
    const nocTex = makeCanvasTex(512, 256, (ctx, w, h) => {
      ctx.fillStyle = '#071324';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(0, 0, w, 38);
      ctx.fillStyle = '#e0f2fe';
      ctx.font = 'bold 20px monospace';
      ctx.fillText('NOC · MONITORING SERVER & BMS GEDUNG', 18, 26);
      // 3 KPI tiles
      const labels = ['UPS BACKUP', 'TEMP RACK', 'DAYA UTAMA'];
      const vals = ['98%', '18.2°C', 'TRIP'];
      const cols = ['#10b981', '#38bdf8', '#f59e0b'];
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = '#0f2540';
        ctx.fillRect(18 + i * 162, 54, 150, 74);
        ctx.fillStyle = '#94a3b8';
        ctx.font = '14px monospace';
        ctx.fillText(labels[i], 30 + i * 162, 78);
        ctx.fillStyle = cols[i];
        ctx.font = 'bold 26px monospace';
        ctx.fillText(vals[i], 30 + i * 162, 114);
      }
      // Signal bars
      for (let i = 0; i < 16; i++) {
        const bh = 18 + Math.sin(i * 0.9) * 26 + 32;
        ctx.fillStyle = i > 12 ? '#f59e0b' : '#22d3ee';
        ctx.fillRect(22 + i * 29, 232 - bh, 18, bh);
      }
    });
    addWallBoard(f4, 2.2, 1.05, nocTex, -4.46, 1.72, -3.9, Math.PI / 2, 0x0284c7, 0.55);

    // Industrial UPS Battery status LED strip overlaid on Poly Haven power_box_01 placement
    for (let i = 0; i < 4; i++) {
      const led = new THREE.Mesh(
        new THREE.BoxGeometry(0.055, 0.024, 0.015),
        new THREE.MeshBasicMaterial({ color: i === 2 ? 0xf59e0b : 0x10b981 }),
      );
      led.position.set(4.06, 1.44, -3.34 + i * 0.095);
      f4.add(led);
    }
  }

  // === FLOOR 3: Dapur, Kafetaria & Klinik P3K ===
  const f3 = floorGroups.floor3;
  if (f3) {
    // 2-door stainless Refrigerator & Water Dispenser clear of coffee table and kitchen counter
    f3.add(buildRefrigerator(-1.75, -4.15, Math.PI / 2));
    pushBoxObstacle(allSolidObstacles, 'f3-fridge', 'floor3', -1.75, -4.15, 0.76, 1.82, 0.68, Math.PI / 2);
    f3.add(buildWaterDispenser(1.65, -4.45, 0));
    pushBoxObstacle(allSolidObstacles, 'f3-water-disp', 'floor3', 1.65, -4.45, 0.36, 1.38, 0.36);
    pushBoxObstacle(allSolidObstacles, 'f3-trash-bin', 'floor3', -4.08, -1.8, 0.72, 0.66, 0.38, Math.PI / 2);

    // Kitchen side prep counter top right beside Poly Haven electric_stove & painted_wooden_cabinet
    const counterMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.38, metalness: 0.25 });
    const counterTop = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.05, 0.6), counterMat);
    counterTop.position.set(0.56, 0.875, -1.65);
    f3.add(counterTop);

    // Cafeteria Menu Board on West Wall
    const menuTex = makeCanvasTex(384, 256, (ctx, w, h) => {
      ctx.fillStyle = '#1f2937';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#f5a623';
      ctx.font = 'bold 28px sans-serif';
      ctx.fillText('DAPUR & KAFETARIA', 24, 42);
      ctx.fillStyle = '#e5e7eb';
      ctx.font = '18px sans-serif';
      ctx.fillText('• Kopi Hitam / Latte ....... Ready', 24, 92);
      ctx.fillText('• Teh Hangat / Jahe ........ Ready', 24, 128);
      ctx.fillText('• Roti Bakar & Snack ....... Ready', 24, 164);
      ctx.fillStyle = '#34d399';
      ctx.font = 'bold 16px sans-serif';
      ctx.fillText('MATIKAN KOMPOR & KRAN SAAT GEMPA!', 24, 218);
    });
    addWallBoard(f3, 1.35, 0.88, menuTex, -4.46, 1.72, -3.55, Math.PI / 2);

    // Clinic First-Aid Poster on East Wall
    const medTex = makeCanvasTex(384, 256, (ctx, w, h) => {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#d92d20';
      ctx.fillRect(0, 0, w, 52);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 26px sans-serif';
      ctx.fillText('+ KLINIK P3K KANTOR', 24, 35);
      ctx.fillStyle = '#1e293b';
      ctx.font = '18px sans-serif';
      ctx.fillText('1. Periksa luka & pendarahan', 24, 98);
      ctx.fillText('2. Gunakan perban steril / kotak P3K', 24, 134);
      ctx.fillText('3. Bantu rekan bergerak ke Titik Kumpul', 24, 170);
      ctx.fillStyle = '#009B4D';
      ctx.font = 'bold 18px sans-serif';
      ctx.fillText('CALL CENTER DARURAT: 112', 24, 220);
    });
    addWallBoard(f3, 1.35, 0.88, medTex, 4.74, 1.7, -3.2, -Math.PI / 2);
  }

  // === FLOOR 2: Ruang Arsip & Ruang Utilitas ===
  const f2 = floorGroups.floor2;
  if (f2) {
    // Office Multifunction Printer/Copier unit resting on Poly Haven industrial_storage_cart
    const printerTop = buildOfficePrinterTop();
    printerTop.position.set(1.62, 0.74, -5.85);
    f2.add(printerTop);
    floor2PrinterTop = printerTop;

    // Archive Label Sign
    const archTex = makeCanvasTex(384, 180, (ctx, w, h) => {
      ctx.fillStyle = '#003A70';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#f5a623';
      ctx.font = 'bold 26px sans-serif';
      ctx.fillText('RUANG ARSIP DOKUMEN', 26, 56);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '20px sans-serif';
      ctx.fillText('Rak A: Kontrak & Legal (2020–2023)', 26, 102);
      ctx.fillText('Rak B: Laporan Keuangan (2024–2026)', 26, 138);
    });
    addWallBoard(f2, 1.45, 0.68, archTex, -1.73, 1.95, -4.4, -Math.PI / 2);

    // Utility Room High-Voltage Safety Poster
    const hvTex = makeCanvasTex(320, 220, (ctx, w, h) => {
      ctx.fillStyle = '#f5a623';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(10, 10, w - 20, 56);
      ctx.fillStyle = '#f5a623';
      ctx.font = 'bold 26px sans-serif';
      ctx.fillText('AWAS TEGANGAN TINGGI', 18, 48);
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 18px sans-serif';
      ctx.fillText('Turunkan tuas MCB sebelum', 24, 112);
      ctx.fillText('melintasi genangan air!', 24, 142);
      ctx.fillText('Gunakan APAR utk api listrik.', 24, 182);
    });
    addWallBoard(f2, 0.95, 0.64, hvTex, -4.96, 1.72, 4.95, Math.PI / 2);
  }

  // === FLOOR 1: Lobby Resepsionis & Ruang Security ===
  const f1 = floorGroups.floor1;
  if (f1) {
    // Building Directory Signboard in North Lobby
    const dirTex = makeCanvasTex(384, 512, (ctx, w, h) => {
      ctx.fillStyle = '#08203c';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#009B4D';
      ctx.fillRect(0, 0, w, 72);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 28px sans-serif';
      ctx.fillText('DIREKTORI GEDUNG', 34, 46);
      const floors = [
        ['LT. 5', 'Ruang Kerja & Rapat'],
        ['LT. 4', 'Server & Operasional IT'],
        ['LT. 3', 'Dapur, Kafetaria & Klinik'],
        ['LT. 2', 'Arsip & Panel Utilitas'],
        ['LT. 1', 'Lobby & Ruang Security'],
      ];
      floors.forEach(([num, label], i) => {
        const y = 132 + i * 68;
        ctx.fillStyle = '#f5a623';
        ctx.font = 'bold 26px monospace';
        ctx.fillText(num, 26, y);
        ctx.fillStyle = '#e2e8f0';
        ctx.font = '20px sans-serif';
        ctx.fillText(label, 122, y);
        ctx.fillStyle = 'rgba(255,255,255,0.14)';
        ctx.fillRect(26, y + 18, w - 52, 2);
      });
      ctx.fillStyle = '#73eba9';
      ctx.font = 'bold 16px sans-serif';
      ctx.fillText('EVAKUASI → TANGGA HIJAU', 34, 482);
    });
    addWallBoard(f1, 1.05, 1.42, dirTex, 1.48, 1.55, -2.55, -Math.PI / 2);

    // Water Dispenser & Trash Bin hitbox in Lobby
    f1.add(buildWaterDispenser(-4.6, -0.7, Math.PI / 2));
    pushBoxObstacle(allSolidObstacles, 'f1-water-disp', 'floor1', -4.6, -0.7, 0.36, 1.38, 0.36);
    pushBoxObstacle(allSolidObstacles, 'f1-trash-bin', 'floor1', -4.52, 4.15, 0.72, 0.66, 0.38, Math.PI / 2);

    // Security Command Booth: 4-Feed CCTV Video Wall + Key Cabinet
    const cctvTex = makeCanvasTex(512, 288, (ctx, w, h) => {
      ctx.fillStyle = '#07111e';
      ctx.fillRect(0, 0, w, h);
      const feeds = ['CAM 01 · LOBBY UTAMA', 'CAM 02 · TANGGA BARAT', 'CAM 03 · KORIDOR LT. 4', 'CAM 04 · TITIK KUMPUL'];
      for (let i = 0; i < 4; i++) {
        const x = (i % 2) * 252 + 8;
        const y = Math.floor(i / 2) * 140 + 8;
        ctx.fillStyle = '#132a42';
        ctx.fillRect(x, y, 244, 132);
        // Subtle simulated room perspective lines
        ctx.strokeStyle = 'rgba(148, 197, 245, 0.25)';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 36, y + 32, 172, 76);
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(x + 18, y + 18, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#e2e8f0';
        ctx.font = 'bold 13px monospace';
        ctx.fillText(feeds[i], x + 30, y + 22);
        ctx.fillStyle = '#38bdf8';
        ctx.font = '11px monospace';
        ctx.fillText('REC ● LIVE', x + 168, y + 122);
      }
    });
    addWallBoard(f1, 1.95, 1.1, cctvTex, 3.3, 1.72, -5.36, 0, 0x0ea5e9, 0.55);
    f1.add(buildKeyCabinet(1.76, 1.52, -3.55, Math.PI / 2));

    // North & South lobby waiting lounge area rugs
    const f1NorthRug = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.012, 2.5), rugMat);
    f1NorthRug.position.set(-1.85, 0.006, -3.7);
    f1NorthRug.receiveShadow = true;
    f1.add(f1NorthRug);
    const f1SouthRug = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.012, 2.3), rugMat);
    f1SouthRug.position.set(-2.1, 0.006, 6.85);
    f1SouthRug.receiveShadow = true;
    f1.add(f1SouthRug);
  }
  return { floor2PrinterTop, floor5PrinterTop };
}

/**
 * Populates all 5 building floors with indoor split AC units, desktop PC rigs,
 * function-specific interior storytelling fixtures (kitchen, meeting room, NOC,
 * clinic, archive, utility, reception, security command booth), and cached
 * Poly Haven CC0 office furniture.
 */
const SUPPORTING_SURFACE_ASSETS = new Set<FurniturePlacement['assetId']>([
  'metal_office_desk',
  'modern_coffee_table_01',
  'dining_table',
  'industrial_storage_cart',
  'steel_frame_shelves_01',
  'painted_wooden_cabinet',
]);

interface SurfaceMountRecord {
  floor: FloorId;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  expectedTopY: number;
  mountGroup: THREE.Group;
}

function makeSurfaceRecord(
  parent: THREE.Group,
  floor: FloorId,
  x: number,
  z: number,
  w: number,
  expectedTopY: number,
  d: number,
  rotY = 0,
): SurfaceMountRecord {
  const cos = Math.abs(Math.cos(rotY));
  const sin = Math.abs(Math.sin(rotY));
  const halfX = (w * cos + d * sin) * 0.5 + 0.06;
  const halfZ = (w * sin + d * cos) * 0.5 + 0.06;
  const mountGroup = new THREE.Group();
  mountGroup.position.set(0, expectedTopY, 0);
  parent.add(mountGroup);
  return {
    floor,
    minX: x - halfX,
    maxX: x + halfX,
    minZ: z - halfZ,
    maxZ: z + halfZ,
    expectedTopY,
    mountGroup,
  };
}

export function populateBuildingOfficeFurniture(params: PopulateOfficeFurnitureParams): OfficeFurnitureHandle {
  const {
    floorGroups,
    allSolidObstacles,
    allowShadows,
    fitModelToBox,
    isDisposed,
    extraSurfaces,
    onModelLoaded,
    onModelQueued,
    onModelSettled,
  } = params;
  const monitorTex = createMonitorTexture();

  // 1. Place wall-mounted split AC units synchronously on every floor
  for (const ac of SPLIT_AC_PLACEMENTS) {
    const parent = floorGroups[ac.floor];
    if (!parent) continue;
    const unit = buildSplitAcUnit(ac.temp ?? '22°C', allowShadows);
    unit.position.set(ac.x, ac.y, ac.z);
    unit.rotation.y = ac.rotY;
    parent.add(unit);
  }

  // 2. Place function-specific architectural/interior fixtures synchronously
  const { floor2PrinterTop, floor5PrinterTop } = populateRoomSpecificDetails(floorGroups, allSolidObstacles);

  // 3. Register supporting surface mount groups so tabletop props & PCs snap flush to actual fitted GLB heights
  const surfaces: SurfaceMountRecord[] = [];
  const itemSurfaceByIndex = new Map<number, SurfaceMountRecord>();

  OFFICE_FURNITURE_PLACEMENTS.forEach((item, idx) => {
    const parent = floorGroups[item.floor];
    if (!parent || !SUPPORTING_SURFACE_ASSETS.has(item.assetId)) return;
    const rec = makeSurfaceRecord(parent, item.floor, item.x, item.z, item.w, item.y + item.h, item.d, item.rotY ?? 0);
    surfaces.push(rec);
    itemSurfaceByIndex.set(idx, rec);
  });

  if (extraSurfaces) {
    for (const ex of extraSurfaces) {
      const parent = floorGroups[ex.floor];
      if (!parent) continue;
      surfaces.push(makeSurfaceRecord(parent, ex.floor, ex.x, ex.z, ex.w, ex.h, ex.d, ex.rotY ?? 0));
    }
  }

  const findSurfaceForPoint = (floor: FloorId, x: number, y: number, z: number): SurfaceMountRecord | undefined =>
    surfaces.find(
      (s) =>
        s.floor === floor &&
        x >= s.minX &&
        x <= s.maxX &&
        z >= s.minZ &&
        z <= s.maxZ &&
        Math.abs(y - s.expectedTopY) <= 0.14,
    );

  // Attach procedural multifunction printers to industrial_storage_cart surface mounts
  if (floor2PrinterTop) {
    const printerSurface = findSurfaceForPoint('floor2', 1.62, 0.74, -5.85);
    if (printerSurface) {
      printerSurface.mountGroup.add(floor2PrinterTop);
      floor2PrinterTop.position.set(1.62, 0, -5.85);
    }
  }
  if (floor5PrinterTop) {
    const f5PrinterSurface = findSurfaceForPoint('floor5', 3.98, 0.76, 2.38);
    if (f5PrinterSurface) {
      f5PrinterSurface.mountGroup.add(floor5PrinterTop);
      floor5PrinterTop.position.set(3.98, 0, 2.38);
    }
  }

  const updateSurfaceTopY = (floor: FloorId, x: number, z: number, actualTopY: number) => {
    for (const s of surfaces) {
      if (s.floor === floor && x >= s.minX && x <= s.maxX && z >= s.minZ && z <= s.maxZ) {
        s.mountGroup.position.y = actualTopY;
        s.mountGroup.updateMatrix();
        s.mountGroup.updateMatrixWorld(true);
      }
    }
  };

  const pendingRetryTimers = new Set<number>();
  const clearRetryTimers = () => {
    for (const tid of pendingRetryTimers) {
      window.clearTimeout(tid);
    }
    pendingRetryTimers.clear();
  };
  const scheduleRetry = (fn: () => void, delayMs: number) => {
    const tid = window.setTimeout(() => {
      pendingRetryTimers.delete(tid);
      if (!isDisposed()) fn();
    }, delayMs);
    pendingRetryTimers.add(tid);
  };

  // 4. Place solid collision boxes + desktop PCs synchronously, then stream cached Poly Haven GLTFs
  OFFICE_FURNITURE_PLACEMENTS.forEach((item, idx) => {
    const parent = floorGroups[item.floor];
    if (!parent) return;
    const rotY = item.rotY ?? 0;

    if (item.solid) {
      pushBoxObstacle(
        allSolidObstacles,
        `ph-furn-${item.floor}-${item.assetId}-${idx}`,
        item.floor,
        item.x,
        item.z,
        item.w,
        item.h,
        item.d,
        rotY,
      );
    }

    const ownedSurface = itemSurfaceByIndex.get(idx);
    if (item.addDesktopPc) {
      const pc = buildDesktopPcSet(monitorTex);
      if (ownedSurface) {
        pc.position.set(item.x + 0.14, 0, item.z - 0.04);
        pc.rotation.y = rotY;
        ownedSurface.mountGroup.add(pc);
      } else {
        pc.position.set(item.x + 0.14, item.y + item.h, item.z - 0.04);
        pc.rotation.y = rotY;
        parent.add(pc);
      }
    }

    const mountedSurface =
      !ownedSurface && item.y > 0.3 && item.y < 2.2
        ? findSurfaceForPoint(item.floor, item.x, item.y, item.z)
        : undefined;

    // Lightweight placeholder for ground furniture (cleanly replaced when Poly Haven GLTF loads)
    const fallbackGroup = new THREE.Group();
    const isSmallProp =
      item.y > 0.4 ||
      item.assetId === 'classic_laptop' ||
      item.assetId === 'office_notepads' ||
      item.assetId === 'stationery_supplies' ||
      item.assetId === 'vintage_microwave' ||
      item.assetId === 'vintage_electric_kettle' ||
      item.assetId === 'security_camera_01' ||
      item.assetId === 'desk_lamp_arm_01' ||
      item.assetId === 'signal_flashlight' ||
      item.assetId === 'vintage_radio_transceiver' ||
      item.assetId === 'clipboard' ||
      item.assetId === 'binder_notebook' ||
      item.assetId === 'Megaphone_01' ||
      item.assetId === 'modified_thermos' ||
      item.assetId === 'hanging_picture_frame_02';
    if (!isSmallProp) {
      if (item.assetId === 'potted_plant_02') {
        const pot = new THREE.Mesh(
          new THREE.CylinderGeometry(item.w * 0.26, item.w * 0.2, item.h * 0.34, 10),
          new THREE.MeshStandardMaterial({ color: 0x6b5344, roughness: 0.85 }),
        );
        pot.position.set(item.x, item.y + item.h * 0.17, item.z);
        const foliage = new THREE.Mesh(
          new THREE.DodecahedronGeometry(item.w * 0.34, 0),
          new THREE.MeshStandardMaterial({ color: 0x2c4c3b, roughness: 0.9 }),
        );
        foliage.position.set(item.x, item.y + item.h * 0.58, item.z);
        fallbackGroup.add(pot, foliage);
      } else if (item.assetId === 'GreenChair_01') {
        const seatMat = new THREE.MeshStandardMaterial({ color: 0x334e48, roughness: 0.78 });
        const seat = new THREE.Mesh(new THREE.BoxGeometry(item.w * 0.82, 0.06, item.d * 0.8), seatMat);
        seat.position.set(item.x, item.y + item.h * 0.48, item.z);
        seat.rotation.y = rotY;
        const back = new THREE.Mesh(new THREE.BoxGeometry(item.w * 0.8, item.h * 0.42, 0.05), seatMat);
        back.position.set(
          item.x - Math.sin(rotY) * item.d * 0.36,
          item.y + item.h * 0.72,
          item.z - Math.cos(rotY) * item.d * 0.36,
        );
        back.rotation.y = rotY;
        fallbackGroup.add(seat, back);
      } else {
        const fbMat = new THREE.MeshStandardMaterial({
          color: item.fallbackColor ?? 0x475569,
          roughness: 0.72,
          metalness: 0.15,
        });
        const fbMesh = new THREE.Mesh(
          new THREE.BoxGeometry(item.w * 0.9, item.h * 0.9, item.d * 0.9),
          fbMat,
        );
        fbMesh.position.set(item.x, item.y + item.h * 0.45, item.z);
        fbMesh.rotation.y = rotY;
        fbMesh.castShadow = allowShadows;
        fbMesh.receiveShadow = allowShadows;
        fallbackGroup.add(fbMesh);
      }
      parent.add(fallbackGroup);
    }

    onModelQueued?.();
    const priority = item.floor === 'floor5' ? 'high' : 'normal';
    const maxPropAttempts = 3;
    const attemptLoad = (attempt: number) => {
      if (isDisposed()) return;
      void loadPolyHavenModel(item.assetId, 40000, priority)
        .then((model) => {
          if (isDisposed()) return;
          if (!model) {
            const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
            if (!isOffline && attempt < maxPropAttempts) {
              scheduleRetry(() => attemptLoad(attempt + 1), 1500 * attempt);
              return;
            }
            onModelSettled?.();
            return;
          }
          model.rotation.y = rotY;
          model.traverse((child) => {
            if ((child as THREE.Mesh).isMesh) {
              const mesh = child as THREE.Mesh;
              mesh.castShadow = allowShadows && item.h > 0.35;
              mesh.receiveShadow = allowShadows;
            }
          });
          const fitted = fitModelToBox(model, item.w, item.h, item.d);
          if (mountedSurface) {
            fitted.position.set(item.x, item.y - mountedSurface.expectedTopY, item.z);
          } else {
            fitted.position.set(item.x, item.y, item.z);
          }
          if (ownedSurface) {
            fitted.updateMatrixWorld(true);
            const fittedBox = new THREE.Box3().setFromObject(fitted);
            ownedSurface.mountGroup.position.y = fittedBox.max.y;
            ownedSurface.mountGroup.updateMatrix();
            ownedSurface.mountGroup.updateMatrixWorld(true);
          }
          if (fallbackGroup.parent) {
            fallbackGroup.parent.remove(fallbackGroup);
            fallbackGroup.traverse((fb) => {
              const fbMesh = fb as THREE.Mesh;
              if (!fbMesh.isMesh) return;
              fbMesh.geometry?.dispose();
              const mats = Array.isArray(fbMesh.material) ? fbMesh.material : [fbMesh.material];
              for (const m of mats) m?.dispose();
            });
          }
          if (mountedSurface) {
            mountedSurface.mountGroup.add(fitted);
          } else {
            parent.add(fitted);
          }
          fitted.updateMatrixWorld(true);
          fitted.traverse((o) => {
            o.matrixAutoUpdate = false;
            o.updateMatrix();
          });
          onModelLoaded?.(fitted);
          onModelSettled?.();
        })
        .catch(() => {
          if (isDisposed()) return;
          const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
          if (!isOffline && attempt < maxPropAttempts) {
            scheduleRetry(() => attemptLoad(attempt + 1), 1500 * attempt);
            return;
          }
          onModelSettled?.();
        });
    };
    attemptLoad(1);
  });

  return { updateSurfaceTopY, clearRetryTimers };
}
