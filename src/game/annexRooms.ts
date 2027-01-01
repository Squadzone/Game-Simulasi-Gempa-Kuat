import * as THREE from 'three';
import {
  FLOOR_ELEVATION,
  type AxisBox,
  type FloorId,
  type WalkableZone3D,
} from './earthquakeEngine';

export interface AnnexRoomBuildResult {
  group: THREE.Group;
  walkableZones: WalkableZone3D[];
  solidObstacles: AxisBox[];
  occluders: THREE.Object3D[];
  npcSpawn: { x: number; z: number; yaw: number };
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  dispose: () => void;
}

interface AnnexMats {
  wall: THREE.Material;
  floor: THREE.Material;
  ceiling: THREE.Material;
  wood: THREE.Material;
  metal: THREE.Material;
  rubble?: THREE.Material;
}

function makeRoomSignTexture(title: string, subtitle: string, accent = '#38bdf8'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0c2340';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 496, 112);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, 256, 56);
    ctx.fillStyle = accent;
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText(subtitle, 256, 94);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function addBox(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  occluders?: THREE.Object3D[],
  castShadow = false,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  parent.add(mesh);
  if (occluders) occluders.push(mesh);
  return mesh;
}

function addSolid(
  obstacles: AxisBox[],
  id: string,
  cx: number,
  cz: number,
  w: number,
  d: number,
  h: number,
  elev: number,
  floor: FloorId,
): void {
  obstacles.push({
    id,
    minX: cx - w / 2,
    maxX: cx + w / 2,
    minZ: cz - d / 2,
    maxZ: cz + d / 2,
    minY: elev,
    maxY: elev + h,
    floor,
  });
}

function addChair(
  parent: THREE.Group,
  mats: AnnexMats,
  x: number,
  z: number,
  rotY: number,
  fabricMat: THREE.Material,
  obstacles?: AxisBox[],
  id?: string,
  elev = 0,
  floor: FloorId = 'floor1',
): void {
  const cg = new THREE.Group();
  cg.position.set(x, 0, z);
  cg.rotation.y = rotY;
  addBox(cg, 0.44, 0.06, 0.42, fabricMat, 0, 0.46, 0);
  addBox(cg, 0.42, 0.44, 0.06, fabricMat, 0, 0.72, -0.18);
  for (const lx of [-0.17, 0.17]) {
    for (const lz of [-0.16, 0.16]) {
      addBox(cg, 0.04, 0.44, 0.04, mats.metal, lx, 0.22, lz);
    }
  }
  parent.add(cg);
  if (obstacles && id) {
    addSolid(obstacles, id, x, z, 0.46, 0.44, 0.92, elev, floor);
  }
}

function addPottedPlant(
  parent: THREE.Group,
  x: number,
  z: number,
  scale = 1,
  obstacles?: AxisBox[],
  id?: string,
  elev = 0,
  floor: FloorId = 'floor1',
): void {
  const pg = new THREE.Group();
  pg.position.set(x, 0, z);
  const potMat = new THREE.MeshStandardMaterial({ color: 0x57534e, roughness: 0.78 });
  const soilMat = new THREE.MeshStandardMaterial({ color: 0x3b2a1a, roughness: 0.95 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.65 });
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.22 * scale, 0.17 * scale, 0.36 * scale, 10), potMat);
  pot.position.y = 0.18 * scale;
  pg.add(pot);
  const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.2 * scale, 0.2 * scale, 0.04 * scale, 10), soilMat);
  soil.position.y = 0.35 * scale;
  pg.add(soil);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const frond = new THREE.Mesh(new THREE.SphereGeometry(0.2 * scale, 8, 6), leafMat);
    frond.scale.set(0.75, 1.35, 0.75);
    frond.position.set(Math.cos(a) * 0.11 * scale, 0.64 * scale + (i % 2) * 0.12 * scale, Math.sin(a) * 0.11 * scale);
    frond.rotation.z = -Math.cos(a) * 0.35;
    frond.rotation.x = Math.sin(a) * 0.35;
    pg.add(frond);
  }
  parent.add(pg);
  if (obstacles && id) {
    const s = 0.44 * scale;
    addSolid(obstacles, id, x, z, s, s, 0.95 * scale, elev, floor);
  }
}

function makeAnnexDisposer(group: THREE.Group, mats: AnnexMats): () => void {
  const shared = new Set<THREE.Material>([
    mats.wall,
    mats.floor,
    mats.ceiling,
    mats.wood,
    mats.metal,
    ...(mats.rubble ? [mats.rubble] : []),
  ]);
  return () => {
    const disposedMats = new Set<THREE.Material>();
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        const matList = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of matList) {
          if (m && !shared.has(m) && !disposedMats.has(m)) {
            disposedMats.add(m);
            const std = m as THREE.MeshStandardMaterial;
            std.map?.dispose();
            std.emissiveMap?.dispose();
            m.dispose();
          }
        }
      }
    });
    group.parent?.remove(group);
  };
}

function addShelfWithBoxes(
  parent: THREE.Group,
  _mats: AnnexMats,
  obstacles: AxisBox[],
  id: string,
  x: number,
  z: number,
  w: number,
  d: number,
  elev: number,
  floor: FloorId,
): void {
  const sg = new THREE.Group();
  sg.position.set(x, 0, z);
  const metalDark = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.68 });
  const boxColors = [0x9a7551, 0x7c5c3e, 0x64748b, 0x475569];
  for (const sx of [-w / 2 + 0.03, w / 2 - 0.03]) {
    for (const sz of [-d / 2 + 0.03, d / 2 - 0.03]) {
      addBox(sg, 0.05, 2.05, 0.05, metalDark, sx, 1.025, sz);
    }
  }
  for (let lv = 0; lv < 4; lv++) {
    const sy = 0.25 + lv * 0.56;
    addBox(sg, w, 0.04, d, metalDark, 0, sy, 0);
    const count = Math.max(2, Math.floor(w / 0.52));
    for (let bi = 0; bi < count; bi++) {
      const bx = -w / 2 + 0.3 + bi * ((w - 0.6) / Math.max(1, count - 1));
      const bh = 0.24 + ((lv + bi) % 3) * 0.06;
      const bMat = new THREE.MeshStandardMaterial({ color: boxColors[(lv + bi) % boxColors.length], roughness: 0.8 });
      addBox(sg, 0.34, bh, d * 0.72, bMat, bx, sy + 0.02 + bh / 2, 0);
    }
  }
  parent.add(sg);
  addSolid(obstacles, id, x, z, w + 0.06, d + 0.06, 2.1, elev, floor);
}

function addWallAndShell(
  g: THREE.Group,
  mats: AnnexMats,
  obstacles: AxisBox[],
  occluders: THREE.Object3D[],
  params: {
    floor: FloorId;
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
    elev: number;
    side: 'east' | 'west';
    doorMinZ: number;
    doorMaxZ: number;
    title: string;
    subtitle: string;
    accent: string;
    floorTint?: number;
  },
): void {
  const H = 3.5;
  const { floor, minX, maxX, minZ, maxZ, elev, side, doorMinZ, doorMaxZ } = params;
  const w = maxX - minX;
  const d = maxZ - minZ;
  const cx = (minX + maxX) / 2;
  const cz = (minZ + maxZ) / 2;

  // Floor & Ceiling
  const floorMat =
    params.floorTint !== undefined
      ? new THREE.MeshStandardMaterial({ color: params.floorTint, roughness: 0.62, metalness: 0.05 })
      : mats.floor;
  const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), floorMat);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.position.set(cx, 0.005, cz);
  floorMesh.receiveShadow = true;
  g.add(floorMesh);

  const ceilMesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mats.ceiling);
  ceilMesh.rotation.x = Math.PI / 2;
  ceilMesh.position.set(cx, H, cz);
  g.add(ceilMesh);
  occluders.push(ceilMesh);

  // Subtle emissive overhead LED ceiling panel (zero PointLight cost for mobile FPS)
  const ledMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0xe0f2fe,
    emissiveIntensity: 0.9,
    roughness: 0.25,
  });
  addBox(g, Math.min(2.2, w * 0.45), 0.04, Math.min(1.1, d * 0.18), ledMat, cx, H - 0.03, cz - 0.8);
  addBox(g, Math.min(2.2, w * 0.45), 0.04, Math.min(1.1, d * 0.18), ledMat, cx, H - 0.03, cz + 1.4);

  // Outer perimeter walls (North, South, Far Side)
  addBox(g, w + 0.24, H, 0.24, mats.wall, cx, H / 2, minZ - 0.12, occluders);
  addSolid(obstacles, `${floor}-anx-n`, cx, minZ - 0.12, w + 0.24, 0.24, H, elev, floor);

  addBox(g, w + 0.24, H, 0.24, mats.wall, cx, H / 2, maxZ + 0.12, occluders);
  addSolid(obstacles, `${floor}-anx-s`, cx, maxZ + 0.12, w + 0.24, 0.24, H, elev, floor);

  // Far side wall with panoramic skyline window
  const farX = side === 'east' ? maxX + 0.12 : minX - 0.12;
  addBox(g, 0.24, 0.85, d, mats.wall, farX, 0.425, cz, occluders);
  addBox(g, 0.24, 0.55, d, mats.wall, farX, H - 0.275, cz, occluders);
  addBox(g, 0.24, H, 1.0, mats.wall, farX, H / 2, minZ + 0.5, occluders);
  addBox(g, 0.24, H, 1.0, mats.wall, farX, H / 2, maxZ - 0.5, occluders);
  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(Math.max(1.2, d - 2.0), H - 1.4),
    new THREE.MeshStandardMaterial({ color: 0x9ac6e4, transparent: true, opacity: 0.22, roughness: 0.12, metalness: 0.1 }),
  );
  glass.position.set(farX, 0.85 + (H - 1.4) / 2, cz);
  glass.rotation.y = side === 'east' ? -Math.PI / 2 : Math.PI / 2;
  g.add(glass);
  addSolid(obstacles, `${floor}-anx-far`, farX, cz, 0.24, d + 0.24, H, elev, floor);

  // Door frame lintel & room sign facing into main hall
  const doorX = side === 'east' ? minX : maxX;
  const doorW = doorMaxZ - doorMinZ;
  const doorMidZ = (doorMinZ + doorMaxZ) / 2;
  addBox(g, 0.28, 0.08, doorW + 0.12, mats.metal, doorX, 2.42, doorMidZ);
  addBox(g, 0.28, 2.42, 0.08, mats.metal, doorX, 1.21, doorMinZ + 0.04);
  addBox(g, 0.28, 2.42, 0.08, mats.metal, doorX, 1.21, doorMaxZ - 0.04);
  const signTex = makeRoomSignTexture(params.title, params.subtitle, params.accent);
  const signMesh = addBox(
    g,
    0.04,
    0.34,
    1.55,
    new THREE.MeshStandardMaterial({ map: signTex, emissive: 0x1e3a5f, emissiveMap: signTex, emissiveIntensity: 0.55 }),
    doorX + (side === 'east' ? -0.18 : 0.18),
    2.78,
    doorMidZ,
  );
  signMesh.receiveShadow = false;
}

/**
 * Builds 5 realistic side-wing annex rooms (one per floor, strictly clear of stairwells & task anchors)
 * packed with grounded furniture and a dedicated safe rescue spawn for npc-7..npc-11.
 */
export function buildFloorAnnexRooms(
  rootScene: THREE.Scene,
  mats: AnnexMats,
): Record<FloorId, AnnexRoomBuildResult> {
  const results = {} as Record<FloorId, AnnexRoomBuildResult>;

  // ---- FLOOR 5 (East Wing: Ruang Rapat & Eksekutif Lt. 5) ----
  {
    const floor: FloorId = 'floor5';
    const elev = FLOOR_ELEVATION.floor5;
    const minX = 4.5, maxX = 9.6, minZ = -6.4, maxZ = 2.8;
    const doorMinZ = -4.2, doorMaxZ = -2.4;
    const g = new THREE.Group();
    g.name = 'floor5Annex';
    g.position.y = elev;
    rootScene.add(g);
    const solidObstacles: AxisBox[] = [];
    const occluders: THREE.Object3D[] = [];
    addWallAndShell(g, mats, solidObstacles, occluders, {
      floor, minX, maxX, minZ, maxZ, elev, side: 'east', doorMinZ, doorMaxZ,
      title: 'RUANG RAPAT TIMUR', subtitle: 'LANTAI 5 · EKSEKUTIF', accent: '#38bdf8', floorTint: 0x334155,
    });
    const fabric = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.78 });
    // Large conference table + 6 chairs
    addBox(g, 1.8, 0.08, 3.2, mats.wood, 7.1, 0.76, -0.8, undefined, true);
    for (const lx of [-0.72, 0.72]) {
      for (const lz of [-1.2, 1.2]) {
        addBox(g, 0.09, 0.72, 0.09, mats.metal, 7.1 + lx, 0.36, -0.8 + lz);
      }
    }
    addSolid(solidObstacles, 'f5-anx-table', 7.1, -0.8, 1.84, 3.24, 0.85, elev, floor);
    for (const [ci, cz] of ([-1.8, -0.8, 0.2] as const).entries()) {
      addChair(g, mats, 5.9, cz, Math.PI / 2, fabric, solidObstacles, `f5-anx-ch-w-${ci}`, elev, floor);
      addChair(g, mats, 8.3, cz, -Math.PI / 2, fabric, solidObstacles, `f5-anx-ch-e-${ci}`, elev, floor);
    }
    // Credenza cabinet along south wall + whiteboard + tall bookshelf + 2 potted plants
    addBox(g, 2.8, 0.9, 0.56, mats.wood, 7.1, 0.45, 2.35);
    addSolid(solidObstacles, 'f5-anx-cred', 7.1, 2.35, 2.84, 0.6, 0.95, elev, floor);
    addShelfWithBoxes(g, mats, solidObstacles, 'f5-anx-shelf', 7.1, -5.95, 2.4, 0.52, elev, floor);
    addBox(g, 0.06, 1.15, 2.4, new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25 }), 9.52, 1.7, -0.8);
    addPottedPlant(g, 5.15, 2.05, 1.05, solidObstacles, 'f5-anx-plant-1', elev, floor);
    addPottedPlant(g, 8.95, -5.75, 1.1, solidObstacles, 'f5-anx-plant-2', elev, floor);

    results.floor5 = {
      group: g,
      walkableZones: [
        { id: 'f5-anx-door', minX: 3.9, maxX: 5.2, minZ: doorMinZ, maxZ: doorMaxZ, y: elev },
        { id: 'f5-anx-room', minX: minX + 0.15, maxX: maxX - 0.15, minZ: minZ + 0.15, maxZ: maxZ - 0.15, y: elev },
      ],
      solidObstacles,
      occluders,
      npcSpawn: { x: 7.1, z: -4.15, yaw: Math.PI },
      bounds: { minX, maxX, minZ, maxZ },
      dispose: makeAnnexDisposer(g, mats),
    };
  }

  // ---- FLOOR 4 (West Wing: Ruang NOC & Monitoring IT) ----
  {
    const floor: FloorId = 'floor4';
    const elev = FLOOR_ELEVATION.floor4;
    const minX = -9.6, maxX = -4.62, minZ = -5.8, maxZ = 2.4;
    const doorMinZ = -0.6, doorMaxZ = 1.0;
    const g = new THREE.Group();
    g.name = 'floor4Annex';
    g.position.y = elev;
    rootScene.add(g);
    const solidObstacles: AxisBox[] = [];
    const occluders: THREE.Object3D[] = [];
    addWallAndShell(g, mats, solidObstacles, occluders, {
      floor, minX, maxX, minZ, maxZ, elev, side: 'west', doorMinZ, doorMaxZ,
      title: 'RUANG NOC IT', subtitle: 'LANTAI 4 · MONITORING', accent: '#22d3ee', floorTint: 0x1e293b,
    });
    const chairMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.72 });
    const screenMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0284c7, emissiveIntensity: 0.55, roughness: 0.25 });
    // Operator dual-monitor console desk + 2 chairs
    addBox(g, 2.4, 0.08, 0.85, mats.metal, -7.2, 0.76, -1.6);
    addBox(g, 0.08, 0.74, 0.75, mats.metal, -8.25, 0.37, -1.6);
    addBox(g, 0.08, 0.74, 0.75, mats.metal, -6.15, 0.37, -1.6);
    addBox(g, 0.62, 0.38, 0.04, screenMat, -7.65, 1.05, -1.85);
    addBox(g, 0.62, 0.38, 0.04, screenMat, -6.75, 1.05, -1.85);
    addSolid(solidObstacles, 'f4-anx-desk', -7.2, -1.6, 2.44, 0.9, 1.2, elev, floor);
    addChair(g, mats, -7.65, -0.78, Math.PI, chairMat, solidObstacles, 'f4-anx-ch-1', elev, floor);
    addChair(g, mats, -6.75, -0.78, Math.PI, chairMat, solidObstacles, 'f4-anx-ch-2', elev, floor);
    // Big network wall monitor on north wall + 2 spare racks + filing cabinet + dispenser + plant
    addBox(g, 2.8, 1.25, 0.08, screenMat, -7.1, 1.85, -5.7);
    addShelfWithBoxes(g, mats, solidObstacles, 'f4-anx-rack1', -8.85, -4.3, 0.9, 1.35, elev, floor);
    addShelfWithBoxes(g, mats, solidObstacles, 'f4-anx-rack2', -5.45, -4.3, 0.9, 1.35, elev, floor);
    addBox(g, 1.5, 1.0, 0.56, mats.metal, -7.2, 0.5, 1.95);
    addSolid(solidObstacles, 'f4-anx-cab', -7.2, 1.95, 1.54, 0.6, 1.05, elev, floor);
    addPottedPlant(g, -5.25, 1.85, 0.95, solidObstacles, 'f4-anx-plant-1', elev, floor);

    results.floor4 = {
      group: g,
      walkableZones: [
        { id: 'f4-anx-door', minX: -5.3, maxX: -4.0, minZ: doorMinZ, maxZ: doorMaxZ, y: elev },
        { id: 'f4-anx-room', minX: minX + 0.15, maxX: maxX - 0.15, minZ: minZ + 0.15, maxZ: maxZ - 0.15, y: elev },
      ],
      solidObstacles,
      occluders,
      npcSpawn: { x: -7.15, z: -3.55, yaw: 0 },
      bounds: { minX, maxX, minZ, maxZ },
      dispose: makeAnnexDisposer(g, mats),
    };
  }

  // ---- FLOOR 3 (East Wing: Ruang Rawat Klinik & Istirahat) ----
  {
    const floor: FloorId = 'floor3';
    const elev = FLOOR_ELEVATION.floor3;
    const minX = 4.92, maxX = 9.8, minZ = -5.8, maxZ = 2.4;
    const doorMinZ = -3.2, doorMaxZ = -1.4;
    const g = new THREE.Group();
    g.name = 'floor3Annex';
    g.position.y = elev;
    rootScene.add(g);
    const solidObstacles: AxisBox[] = [];
    const occluders: THREE.Object3D[] = [];
    addWallAndShell(g, mats, solidObstacles, occluders, {
      floor, minX, maxX, minZ, maxZ, elev, side: 'east', doorMinZ, doorMaxZ,
      title: 'RUANG RAWAT KLINIK', subtitle: 'LANTAI 3 · MEDIS', accent: '#34d399', floorTint: 0xdbeafe,
    });
    const sheetMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.72 });
    const blanketMat = new THREE.MeshStandardMaterial({ color: 0x0d9488, roughness: 0.8 });
    // Two hospital beds + pillows + side tables
    for (const [idx, bz] of [[1, -4.35], [2, 0.35]] as const) {
      addBox(g, 2.05, 0.56, 0.95, mats.metal, 8.35, 0.28, bz);
      addBox(g, 1.95, 0.18, 0.88, sheetMat, 8.35, 0.64, bz);
      addBox(g, 1.15, 0.08, 0.9, blanketMat, 7.95, 0.74, bz);
      addBox(g, 0.34, 0.12, 0.62, sheetMat, 9.05, 0.78, bz);
      addSolid(solidObstacles, `f3-anx-bed-${idx}`, 8.35, bz, 2.1, 1.0, 0.9, elev, floor);
    }
    // Medicine cabinet along north wall + doctor desk & chair + waiting bench + potted plant
    addBox(g, 1.8, 1.9, 0.5, sheetMat, 6.4, 0.95, -5.45);
    addSolid(solidObstacles, 'f3-anx-medcab', 6.4, -5.45, 1.85, 0.54, 1.95, elev, floor);
    addBox(g, 1.25, 0.08, 0.68, mats.wood, 6.1, 0.74, 1.55);
    addBox(g, 0.08, 0.72, 0.6, mats.metal, 5.55, 0.36, 1.55);
    addBox(g, 0.08, 0.72, 0.6, mats.metal, 6.65, 0.36, 1.55);
    addSolid(solidObstacles, 'f3-anx-docdesk', 6.1, 1.55, 1.3, 0.72, 0.82, elev, floor);
    addChair(g, mats, 6.1, 0.8, 0, blanketMat, solidObstacles, 'f3-anx-ch-1', elev, floor);
    addPottedPlant(g, 9.2, -1.9, 0.95, solidObstacles, 'f3-anx-plant-1', elev, floor);

    results.floor3 = {
      group: g,
      walkableZones: [
        { id: 'f3-anx-door', minX: 4.2, maxX: 5.6, minZ: doorMinZ, maxZ: doorMaxZ, y: elev },
        { id: 'f3-anx-room', minX: minX + 0.15, maxX: maxX - 0.15, minZ: minZ + 0.15, maxZ: maxZ - 0.15, y: elev },
      ],
      solidObstacles,
      occluders,
      npcSpawn: { x: 7.45, z: -2.2, yaw: -Math.PI / 2 },
      bounds: { minX, maxX, minZ, maxZ },
      dispose: makeAnnexDisposer(g, mats),
    };
  }

  // ---- FLOOR 2 (West Wing: Ruang Dokumentasi & Brankas Arsip) ----
  {
    const floor: FloorId = 'floor2';
    const elev = FLOOR_ELEVATION.floor2;
    const minX = -10.0, maxX = -5.12, minZ = -5.8, maxZ = 1.8;
    const doorMinZ = -1.0, doorMaxZ = 0.8;
    const g = new THREE.Group();
    g.name = 'floor2Annex';
    g.position.y = elev;
    rootScene.add(g);
    const solidObstacles: AxisBox[] = [];
    const occluders: THREE.Object3D[] = [];
    addWallAndShell(g, mats, solidObstacles, occluders, {
      floor, minX, maxX, minZ, maxZ, elev, side: 'west', doorMinZ, doorMaxZ,
      title: 'RUANG DOKUMENTASI', subtitle: 'LANTAI 2 · BRANKAS ARSIP', accent: '#f59e0b', floorTint: 0x44403c,
    });
    const chairMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.75 });
    // 3 archive racks + sorting table + 2 chairs + steel safe + potted plant
    addShelfWithBoxes(g, mats, solidObstacles, 'f2-anx-r1', -8.85, -4.1, 1.5, 0.58, elev, floor);
    addShelfWithBoxes(g, mats, solidObstacles, 'f2-anx-r2', -6.65, -4.1, 1.5, 0.58, elev, floor);
    addShelfWithBoxes(g, mats, solidObstacles, 'f2-anx-r3', -9.25, -0.5, 0.62, 2.2, elev, floor);
    addBox(g, 1.6, 0.08, 0.9, mats.wood, -7.2, 0.76, -1.9);
    addBox(g, 0.08, 0.72, 0.8, mats.metal, -7.9, 0.36, -1.9);
    addBox(g, 0.08, 0.72, 0.8, mats.metal, -6.5, 0.36, -1.9);
    addSolid(solidObstacles, 'f2-anx-table', -7.2, -1.9, 1.64, 0.94, 0.84, elev, floor);
    addChair(g, mats, -7.2, -1.05, Math.PI, chairMat, solidObstacles, 'f2-anx-ch-1', elev, floor);
    // Steel safe cabinet on south wall
    addBox(g, 0.95, 1.45, 0.72, new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.78 }), -7.5, 0.725, 1.32);
    addSolid(solidObstacles, 'f2-anx-safe', -7.5, 1.32, 1.0, 0.76, 1.5, elev, floor);
    addPottedPlant(g, -5.85, 1.25, 0.9, solidObstacles, 'f2-anx-plant-1', elev, floor);

    results.floor2 = {
      group: g,
      walkableZones: [
        { id: 'f2-anx-door', minX: -5.8, maxX: -4.5, minZ: doorMinZ, maxZ: doorMaxZ, y: elev },
        { id: 'f2-anx-room', minX: minX + 0.15, maxX: maxX - 0.15, minZ: minZ + 0.15, maxZ: maxZ - 0.15, y: elev },
      ],
      solidObstacles,
      occluders,
      npcSpawn: { x: -7.7, z: -2.95, yaw: 0.2 },
      bounds: { minX, maxX, minZ, maxZ },
      dispose: makeAnnexDisposer(g, mats),
    };
  }

  // ---- FLOOR 1 (East Wing: Ruang Tunggu Tamu & Kafe Lobi) ----
  {
    const floor: FloorId = 'floor1';
    const elev = FLOOR_ELEVATION.floor1;
    const minX = 5.32, maxX = 10.2, minZ = -4.8, maxZ = 4.4;
    const doorMinZ = 1.4, doorMaxZ = 3.2;
    const g = new THREE.Group();
    g.name = 'floor1Annex';
    g.position.y = elev;
    rootScene.add(g);
    const solidObstacles: AxisBox[] = [];
    const occluders: THREE.Object3D[] = [];
    addWallAndShell(g, mats, solidObstacles, occluders, {
      floor, minX, maxX, minZ, maxZ, elev, side: 'east', doorMinZ, doorMaxZ,
      title: 'RUANG TUNGGU & KAFE', subtitle: 'LANTAI 1 · SAYAP TIMUR', accent: '#fbbf24', floorTint: 0x3b2f2f,
    });
    const sofaMat = new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.8 });
    const cushionMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.82 });
    // L-shaped lounge sofa + coffee table + cafe bar counter + 2 stools + vending cabinet + 2 planters
    addBox(g, 2.5, 0.42, 0.85, sofaMat, 7.65, 0.21, -3.95);
    addBox(g, 2.5, 0.46, 0.2, sofaMat, 7.65, 0.65, -4.28);
    addBox(g, 0.42, 0.26, 0.16, cushionMat, 6.9, 0.56, -4.08);
    addBox(g, 0.42, 0.26, 0.16, cushionMat, 8.4, 0.56, -4.08);
    addSolid(solidObstacles, 'f1-anx-sofa', 7.65, -3.95, 2.56, 0.9, 0.95, elev, floor);
    // Coffee table
    addBox(g, 1.35, 0.08, 0.72, mats.wood, 7.65, 0.44, -2.55);
    addBox(g, 0.06, 0.42, 0.06, mats.metal, 7.1, 0.21, -2.3);
    addBox(g, 0.06, 0.42, 0.06, mats.metal, 8.2, 0.21, -2.8);
    addSolid(solidObstacles, 'f1-anx-coffee', 7.65, -2.55, 1.4, 0.76, 0.55, elev, floor);
    // Cafe bar counter along east wall + vending machine
    addBox(g, 0.76, 1.02, 2.6, mats.wood, 9.55, 0.51, 0.6);
    addBox(g, 0.82, 0.06, 2.68, mats.metal, 9.55, 1.04, 0.6);
    addSolid(solidObstacles, 'f1-anx-bar', 9.55, 0.6, 0.84, 2.68, 1.1, elev, floor);
    addBox(g, 0.95, 1.9, 0.78, new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.5 }), 9.5, 0.95, 3.65);
    addSolid(solidObstacles, 'f1-anx-vend', 9.5, 3.65, 1.0, 0.82, 1.95, elev, floor);
    addChair(g, mats, 8.4, 0.1, Math.PI / 2, cushionMat, solidObstacles, 'f1-anx-ch-1', elev, floor);
    addChair(g, mats, 8.4, 1.1, Math.PI / 2, cushionMat, solidObstacles, 'f1-anx-ch-2', elev, floor);
    addPottedPlant(g, 6.0, -4.15, 1.1, solidObstacles, 'f1-anx-plant-1', elev, floor);
    addPottedPlant(g, 6.0, 3.85, 1.0, solidObstacles, 'f1-anx-plant-2', elev, floor);

    results.floor1 = {
      group: g,
      walkableZones: [
        { id: 'f1-anx-door', minX: 4.65, maxX: 6.0, minZ: doorMinZ, maxZ: doorMaxZ, y: elev },
        { id: 'f1-anx-room', minX: minX + 0.15, maxX: maxX - 0.15, minZ: minZ + 0.15, maxZ: maxZ - 0.15, y: elev },
      ],
      solidObstacles,
      occluders,
      npcSpawn: { x: 7.45, z: -1.35, yaw: -Math.PI / 2 },
      bounds: { minX, maxX, minZ, maxZ },
      dispose: makeAnnexDisposer(g, mats),
    };
  }

  return results;
}
