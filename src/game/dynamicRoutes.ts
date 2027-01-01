import { FLOOR_ELEVATION, type FloorId } from './earthquakeEngine';
import { getEvacRoadCenterX } from './tsunamiEngine';

export type DynamicCollapseState = 'armed' | 'falling' | 'blocked';
export type DynamicBranchSide = 'north' | 'south' | 'west' | 'east';
export type DynamicObstacleKind = 'block' | 'crawl_gypsum' | 'steam_pipe';

export interface SolidBox2D {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface DynamicRouteEvent {
  id: string;
  scene: 'building' | 'school' | 'house' | 'tsunami';
  floor?: FloorId;
  branchSide: DynamicBranchSide;
  kind?: DynamicObstacleKind;
  theme?: 'concrete' | 'wood' | 'rock';
  hazardLabel?: string;
  triggerCenter: { x: number; z: number };
  triggerRadius: number;
  blockerBox: {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
    minY: number;
    maxY: number;
  };
  /** Clearance gap from floor (m) for 'crawl_gypsum' slabs players must crawl under. */
  clearanceY?: number;
  /** Accessible emergency pressure-release valve location for 'steam_pipe' leaks. */
  valvePos?: { x: number; z: number };
  valveCleared?: boolean;
  detourWaypoint: { x: number; z: number };
  detourLabel: string;
  state: DynamicCollapseState;
  fallProgress: number; // 0 = overhead/armed, 1 = landed/settled
}

export const COLLAPSE_FALL_DURATION_SEC = 0.55;

export function chooseBranchBit(seed: number, salt: number): 0 | 1 {
  const mixed = (Math.imul(seed ^ 0x9e3779b9, 2654435761) ^ Math.imul(salt + 17, 2246822519)) >>> 0;
  return (mixed & 1) as 0 | 1;
}

/**
 * Generates deterministic dynamic corridor collapse events with guaranteed clear branching detours
 * for Gedung 5 Lantai (Floor 4, Floor 3 & Floor 2 wide corridors).
 * Every blocked lane leaves >= 2.0m clear bypass width on the opposite side and stays clear of doors.
 */
export function createBuildingDynamicEvents(seed: number): DynamicRouteEvent[] {
  const f4Bit = chooseBranchBit(seed, 4);
  const f3Bit: 0 | 1 = f4Bit === 0 ? 1 : 0; // Alternate branch between floors
  const f2Bit = chooseBranchBit(seed, 9);
  const f4Elev = FLOOR_ELEVATION.floor4;
  const f3Elev = FLOOR_ELEVATION.floor3;
  const f2Elev = FLOOR_ELEVATION.floor2;

  const f4BlocksSouth = f4Bit === 0;
  const f3BlocksSouth = f3Bit === 0;
  const f2BlocksSouth = f2Bit === 0;

  return [
    {
      id: 'dyn_f4_corridor',
      scene: 'building',
      floor: 'floor4',
      branchSide: f4BlocksSouth ? 'north' : 'south',
      kind: 'crawl_gypsum',
      theme: 'concrete',
      hazardLabel: 'Plafon gypsum runtuh — merangkak!',
      triggerCenter: { x: -1.8, z: 6.0 },
      triggerRadius: 3.5,
      clearanceY: 0.94,
      blockerBox: {
        minX: -0.45,
        maxX: 0.95,
        minZ: 4.15,
        maxZ: 7.85,
        minY: f4Elev + 0.94,
        maxY: f4Elev + 2.38,
      },
      detourWaypoint: { x: 1.55, z: 6.0 },
      detourLabel: 'Merangkak di Bawah Gypsum',
      state: 'armed',
      fallProgress: 0,
    },
    {
      id: 'dyn_f3_corridor',
      scene: 'building',
      floor: 'floor3',
      branchSide: f3BlocksSouth ? 'north' : 'south',
      kind: 'steam_pipe',
      theme: 'concrete',
      hazardLabel: 'Pipa uap panas bocor — tutup katup!',
      triggerCenter: { x: 1.9, z: 6.0 },
      triggerRadius: 3.4,
      valvePos: {
        x: 1.38,
        z: f3BlocksSouth ? 5.25 : 6.75,
      },
      valveCleared: false,
      blockerBox: f3BlocksSouth
        ? {
            minX: -0.55,
            maxX: 0.85,
            minZ: 6.05,
            maxZ: 8.12,
            minY: f3Elev,
            maxY: f3Elev + 1.85,
          }
        : {
            minX: -0.55,
            maxX: 0.85,
            minZ: 3.88,
            maxZ: 5.95,
            minY: f3Elev,
            maxY: f3Elev + 1.85,
          },
      detourWaypoint: f3BlocksSouth ? { x: 0.15, z: 4.85 } : { x: 0.15, z: 7.1 },
      detourLabel: f3BlocksSouth ? 'Katup Darurat / Jalur Utara' : 'Katup Darurat / Jalur Selatan',
      state: 'armed',
      fallProgress: 0,
    },
    {
      id: 'dyn_f2_corridor',
      scene: 'building',
      floor: 'floor2',
      branchSide: f2BlocksSouth ? 'north' : 'south',
      kind: 'block',
      theme: 'wood',
      hazardLabel: 'Rak arsip roboh di koridor',
      // Strictly between Utility divider (x=-1.05) and Archive East doorway (x=2.4)
      triggerCenter: { x: 2.3, z: 5.9 },
      triggerRadius: 3.2,
      blockerBox: f2BlocksSouth
        ? {
            minX: 0.55,
            maxX: 1.85,
            minZ: 6.05,
            maxZ: 8.05,
            minY: f2Elev,
            maxY: f2Elev + 1.55,
          }
        : {
            minX: 0.55,
            maxX: 1.85,
            minZ: 3.98,
            maxZ: 5.92,
            minY: f2Elev,
            maxY: f2Elev + 1.55,
          },
      detourWaypoint: f2BlocksSouth ? { x: 1.2, z: 4.85 } : { x: 1.2, z: 7.05 },
      detourLabel: f2BlocksSouth ? 'Jalur Alternatif Utara' : 'Jalur Alternatif Selatan',
      state: 'armed',
      fallProgress: 0,
    },
  ];
}

/**
 * Generates a dynamic falling ceiling-panel / shelf collapse inside the School central corridor
 * (x in [-5.45, 22.4], z in [-1.72, 1.72]) while staying clear of the static bookcase barricade
 * and shattered glass fan, always leaving >= 1.65m clear bypass lane on the opposite side.
 */
export function createSchoolDynamicEvents(
  seed: number,
  staticBarricadeX = 8.5,
): DynamicRouteEvent[] {
  const blockNorth = chooseBranchBit(seed, 31) === 0;
  // Pick a clear X well away from the static barricade and west glass shards (x in [-4.0, -1.7])
  const centerX =
    staticBarricadeX < 5
      ? 11.8
      : staticBarricadeX < 12
        ? 3.2
        : 5.8;

  return [
    {
      id: 'dyn_school_corridor',
      scene: 'school',
      floor: 'floor1',
      branchSide: blockNorth ? 'south' : 'north',
      theme: blockNorth ? 'concrete' : 'wood',
      hazardLabel: blockNorth ? 'Panel plafon koridor jatuh' : 'Lemari koridor roboh',
      triggerCenter: { x: centerX + 2.4, z: 0.0 },
      triggerRadius: 3.8,
      blockerBox: blockNorth
        ? {
            minX: centerX - 0.6,
            maxX: centerX + 0.6,
            minZ: -1.68,
            maxZ: -0.08,
            minY: 0,
            maxY: 1.45,
          }
        : {
            minX: centerX - 0.6,
            maxX: centerX + 0.6,
            minZ: 0.08,
            maxZ: 1.68,
            minY: 0,
            maxY: 1.45,
          },
      detourWaypoint: blockNorth ? { x: centerX, z: 0.92 } : { x: centerX, z: -0.92 },
      detourLabel: blockNorth ? 'Jalur Selasar Selatan' : 'Jalur Selasar Utara',
      state: 'armed',
      fallProgress: 0,
    },
  ];
}

/**
 * Generates dynamic falling roof-beam / cabinet barricades in Mode Rumah (Ruang Keluarga / Ruang Tamu).
 * Stays strictly clear of all bedroom doorways (x = -3.2) and the front exit doorway center (x in [-0.7, 0.7], z = 5.5).
 */
export function createHouseDynamicEvents(seed: number): DynamicRouteEvent[] {
  const blockEast = chooseBranchBit(seed, 11) === 0;
  const secondEast = !blockEast;
  return [
    {
      id: 'dyn_house_living',
      scene: 'house',
      branchSide: blockEast ? 'west' : 'east',
      theme: 'concrete',
      hazardLabel: 'Balok atap runtuh',
      triggerCenter: { x: 0.2, z: 2.3 },
      triggerRadius: 3.6,
      blockerBox: blockEast
        ? {
            minX: 0.75,
            maxX: 2.15,
            minZ: 1.7,
            maxZ: 2.6,
            minY: 0,
            maxY: 1.5,
          }
        : {
            minX: -1.75,
            maxX: -0.35,
            minZ: 1.7,
            maxZ: 2.6,
            minY: 0,
            maxY: 1.5,
          },
      detourWaypoint: blockEast ? { x: -0.95, z: 2.15 } : { x: 1.35, z: 2.15 },
      detourLabel: blockEast ? 'Jalur Alternatif Barat' : 'Jalur Alternatif Timur',
      state: 'armed',
      fallProgress: 0,
    },
    {
      id: 'dyn_house_entry',
      scene: 'house',
      branchSide: secondEast ? 'west' : 'east',
      theme: 'wood',
      hazardLabel: 'Lemari dekat pintu roboh',
      triggerCenter: { x: 0.0, z: 3.1 },
      triggerRadius: 3.4,
      blockerBox: secondEast
        ? {
            minX: 1.45,
            maxX: 2.65,
            minZ: 3.4,
            maxZ: 4.25,
            minY: 0,
            maxY: 1.35,
          }
        : {
            minX: -2.45,
            maxX: -1.25,
            minZ: 3.4,
            maxZ: 4.25,
            minY: 0,
            maxY: 1.35,
          },
      detourWaypoint: secondEast ? { x: 0.15, z: 3.9 } : { x: 0.15, z: 3.9 },
      detourLabel: secondEast ? 'Lewat Jalur Tengah' : 'Lewat Jalur Tengah',
      state: 'armed',
      fallProgress: 0,
    },
  ];
}

/**
 * Generates dynamic landslide / fallen-pole lane collapses along the Tsunami uphill evacuation road.
 * Blocks half the road so the opposite lane stays >= 3.4m wide and clearly navigable,
 * placed in guaranteed obstacle-free road segments (z = 78 and z = 108).
 */
export function createTsunamiDynamicEvents(
  seed: number,
  magnitude: number,
): DynamicRouteEvent[] {
  const villageBlockWest = chooseBranchBit(seed, 21) === 0;
  const z1 = 78;
  const cx1 = getEvacRoadCenterX(z1);

  const events: DynamicRouteEvent[] = [
    {
      id: 'dyn_ts_village',
      scene: 'tsunami',
      branchSide: villageBlockWest ? 'east' : 'west',
      theme: villageBlockWest ? 'wood' : 'rock',
      hazardLabel: villageBlockWest ? 'Pohon & tiang tumbang' : 'Reruntuhan menutup jalur',
      triggerCenter: { x: cx1, z: z1 - 12 },
      triggerRadius: 16,
      blockerBox: villageBlockWest
        ? {
            minX: cx1 - 3.4,
            maxX: cx1 - 0.1,
            minZ: z1 - 1.3,
            maxZ: z1 + 1.3,
            minY: 0,
            maxY: 2.4,
          }
        : {
            minX: cx1 + 0.1,
            maxX: cx1 + 3.4,
            minZ: z1 - 1.3,
            maxZ: z1 + 1.3,
            minY: 0,
            maxY: 2.4,
          },
      detourWaypoint: { x: villageBlockWest ? cx1 + 2.3 : cx1 - 2.3, z: z1 },
      detourLabel: villageBlockWest ? 'Jalur Alternatif Kanan' : 'Jalur Alternatif Kiri',
      state: 'armed',
      fallProgress: 0,
    },
  ];

  if (magnitude >= 8.0) {
    const hillBlockWest = !villageBlockWest;
    const z2 = 108;
    const cx2 = getEvacRoadCenterX(z2);
    events.push({
      id: 'dyn_ts_hill',
      scene: 'tsunami',
      branchSide: hillBlockWest ? 'east' : 'west',
      theme: 'rock',
      hazardLabel: 'Longsor lereng bukit',
      triggerCenter: { x: cx2, z: z2 - 14 },
      triggerRadius: 18,
      blockerBox: hillBlockWest
        ? {
            minX: cx2 - 3.4,
            maxX: cx2 - 0.1,
            minZ: z2 - 1.35,
            maxZ: z2 + 1.35,
            minY: 0,
            maxY: 2.6,
          }
        : {
            minX: cx2 + 0.1,
            maxX: cx2 + 3.4,
            minZ: z2 - 1.35,
            maxZ: z2 + 1.35,
            minY: 0,
            maxY: 2.6,
          },
      detourWaypoint: { x: hillBlockWest ? cx2 + 2.4 : cx2 - 2.4, z: z2 },
      detourLabel: hillBlockWest ? 'Jalur Lereng Kanan' : 'Jalur Lereng Kiri',
      state: 'armed',
      fallProgress: 0,
    });
  }

  return events;
}

export function stepDynamicCollapseEvent(
  ev: DynamicRouteEvent,
  playerX: number,
  playerZ: number,
  phaseReady: boolean,
  dt: number,
): { justTriggered: boolean; justLanded: boolean; isSolid: boolean } {
  let justTriggered = false;
  let justLanded = false;

  if (ev.state === 'armed' && phaseReady) {
    const dist = Math.hypot(
      playerX - ev.triggerCenter.x,
      playerZ - ev.triggerCenter.z,
    );
    if (dist <= ev.triggerRadius) {
      ev.state = 'falling';
      ev.fallProgress = 0.01;
      justTriggered = true;
    }
  }

  if (ev.state === 'falling') {
    ev.fallProgress = Math.min(
      1,
      ev.fallProgress + Math.max(0, dt) / COLLAPSE_FALL_DURATION_SEC,
    );
    if (ev.fallProgress >= 1) {
      ev.state = 'blocked';
      justLanded = true;
    }
  }

  return {
    justTriggered,
    justLanded,
    isSolid:
      ev.kind === 'steam_pipe'
        ? false // Steam jet hurts & warns rather than acting as an invisible wall
        : ev.state === 'blocked' || ev.fallProgress >= 0.45,
  };
}

/**
 * Evaluates actor interaction with specialized dynamic corridor hazards:
 * - 'crawl_gypsum': requires crouching/crawling underneath low overhead slab; standing bumps head.
 * - 'steam_pipe': scalds players who enter the hot steam plume before closing the emergency valve.
 * - 'block': solid debris barrier requiring detour bypass.
 */
export function evaluateDynamicObstaclePassage(
  ev: DynamicRouteEvent,
  px: number,
  pz: number,
  isCrouching: boolean,
): {
  blocksMovement: boolean;
  underGypsum: boolean;
  hitHead: boolean;
  inSteamJet: boolean;
} {
  const active = ev.state === 'blocked' || ev.fallProgress >= 0.45;
  if (!active) {
    return { blocksMovement: false, underGypsum: false, hitHead: false, inSteamJet: false };
  }

  const b = ev.blockerBox;
  const insideXZ = px >= b.minX && px <= b.maxX && pz >= b.minZ && pz <= b.maxZ;
  const nearXZ = px >= b.minX - 0.35 && px <= b.maxX + 0.35 && pz >= b.minZ - 0.25 && pz <= b.maxZ + 0.25;

  if (ev.kind === 'crawl_gypsum') {
    if (!nearXZ) {
      return { blocksMovement: false, underGypsum: false, hitHead: false, inSteamJet: false };
    }
    if (isCrouching) {
      return { blocksMovement: false, underGypsum: insideXZ, hitHead: false, inSteamJet: false };
    }
    return { blocksMovement: true, underGypsum: false, hitHead: nearXZ, inSteamJet: false };
  }

  if (ev.kind === 'steam_pipe') {
    const activeSteam = !ev.valveCleared && insideXZ;
    return { blocksMovement: false, underGypsum: false, hitHead: false, inSteamJet: activeSteam };
  }

  return { blocksMovement: true, underGypsum: false, hitHead: false, inSteamJet: false };
}

export function isNearDynamicValve(
  ev: DynamicRouteEvent,
  px: number,
  pz: number,
  radius = 1.85,
): boolean {
  if (ev.kind !== 'steam_pipe' || ev.valveCleared || ev.state === 'armed' || !ev.valvePos) {
    return false;
  }
  return Math.hypot(px - ev.valvePos.x, pz - ev.valvePos.z) <= radius;
}

/**
 * Resolves circle vs AABB penetration cleanly on the XZ plane so actors never clip inside solid objects.
 */
export function pushPointOutOfBox2D(
  x: number,
  z: number,
  radius: number,
  box: SolidBox2D,
): { x: number; z: number; collided: boolean } {
  const cx = Math.max(box.minX, Math.min(box.maxX, x));
  const cz = Math.max(box.minZ, Math.min(box.maxZ, z));
  const dx = x - cx;
  const dz = z - cz;
  const d2 = dx * dx + dz * dz;
  if (d2 >= radius * radius) {
    return { x, z, collided: false };
  }
  if (d2 > 1e-6) {
    const d = Math.sqrt(d2);
    const push = radius - d;
    return {
      x: x + (dx / d) * push,
      z: z + (dz / d) * push,
      collided: true,
    };
  }
  // Center is inside the box: push to nearest face
  const dLeft = Math.abs(x - box.minX);
  const dRight = Math.abs(box.maxX - x);
  const dBack = Math.abs(z - box.minZ);
  const dFront = Math.abs(box.maxZ - z);
  const m = Math.min(dLeft, dRight, dBack, dFront);
  if (m === dLeft) return { x: box.minX - radius, z, collided: true };
  if (m === dRight) return { x: box.maxX + radius, z, collided: true };
  if (m === dBack) return { x, z: box.minZ - radius, collided: true };
  return { x, z: box.maxZ + radius, collided: true };
}

export interface SolidActor2D {
  x: number;
  z: number;
  y?: number;
  radius: number;
  immovable?: boolean;
}

/**
 * Prevents player and NPCs from clipping through each other on the same elevation.
 * Runs 2 deterministic relaxation passes with zero extra allocations per pair.
 */
export function resolveActorSeparation(
  actors: SolidActor2D[],
  maxFloorDiff = 1.2,
): void {
  const n = actors.length;
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < n; i++) {
      const a = actors[i];
      const ay = a.y ?? 0;
      for (let j = i + 1; j < n; j++) {
        const b = actors[j];
        const by = b.y ?? 0;
        if (Math.abs(ay - by) > maxFloorDiff) continue;
        const minDist = a.radius + b.radius;
        let dx = b.x - a.x;
        let dz = b.z - a.z;
        const d2 = dx * dx + dz * dz;
        if (d2 >= minDist * minDist) continue;
        let d = Math.sqrt(d2);
        if (d < 1e-4) {
          const fallbackAng = ((i * 7 + j * 13) % 8) * (Math.PI / 4);
          dx = Math.cos(fallbackAng);
          dz = Math.sin(fallbackAng);
          d = 1;
        }
        const overlap = minDist - d;
        const nx = dx / d;
        const nz = dz / d;
        if (a.immovable && !b.immovable) {
          b.x += nx * overlap;
          b.z += nz * overlap;
        } else if (!a.immovable && b.immovable) {
          a.x -= nx * overlap;
          a.z -= nz * overlap;
        } else if (!a.immovable && !b.immovable) {
          const half = overlap * 0.5;
          a.x -= nx * half;
          a.z -= nz * half;
          b.x += nx * half;
          b.z += nz * half;
        }
      }
    }
  }
}
