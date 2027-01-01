import { FLOOR_ELEVATION, type FloorId } from './earthquakeEngine';
import { getEvacRoadCenterX } from './tsunamiEngine';

export type DynamicCollapseState = 'armed' | 'falling' | 'blocked';
export type DynamicBranchSide = 'north' | 'south' | 'west' | 'east';

export interface SolidBox2D {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface DynamicRouteEvent {
  id: string;
  scene: 'building' | 'house' | 'tsunami';
  floor?: FloorId;
  branchSide: DynamicBranchSide;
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
  detourWaypoint: { x: number; z: number };
  detourLabel: string;
  state: DynamicCollapseState;
  fallProgress: number; // 0 = overhead/armed, 1 = landed on ground
}

export const COLLAPSE_FALL_DURATION_SEC = 0.55;

export function chooseBranchBit(seed: number, salt: number): 0 | 1 {
  const mixed = (Math.imul(seed ^ 0x9e3779b9, 2654435761) ^ Math.imul(salt + 17, 2246822519)) >>> 0;
  return (mixed & 1) as 0 | 1;
}

/**
 * Generates deterministic dynamic corridor collapse events with guaranteed clear branching detours
 * for Gedung 5 Lantai (Floor 4 & Floor 3 wide corridors: x in [-5.08, 5.28], z in [3.8, 8.18]).
 * Every blocked lane leaves >= 2.0m clear bypass width on the opposite side.
 */
export function createBuildingDynamicEvents(seed: number): DynamicRouteEvent[] {
  const f4Bit = chooseBranchBit(seed, 4);
  const f3Bit: 0 | 1 = f4Bit === 0 ? 1 : 0; // Alternate branch between floors
  const f4Elev = FLOOR_ELEVATION.floor4;
  const f3Elev = FLOOR_ELEVATION.floor3;

  const f4BlocksSouth = f4Bit === 0;
  const f3BlocksSouth = f3Bit === 0;

  return [
    {
      id: 'dyn_f4_corridor',
      scene: 'building',
      floor: 'floor4',
      branchSide: f4BlocksSouth ? 'north' : 'south',
      triggerCenter: { x: -1.8, z: 6.0 },
      triggerRadius: 3.1,
      blockerBox: f4BlocksSouth
        ? {
            minX: -0.45,
            maxX: 0.95,
            minZ: 6.05,
            maxZ: 8.12,
            minY: f4Elev,
            maxY: f4Elev + 1.65,
          }
        : {
            minX: -0.45,
            maxX: 0.95,
            minZ: 3.88,
            maxZ: 5.95,
            minY: f4Elev,
            maxY: f4Elev + 1.65,
          },
      detourWaypoint: f4BlocksSouth ? { x: 0.25, z: 4.85 } : { x: 0.25, z: 7.1 },
      detourLabel: f4BlocksSouth ? 'Jalur Alternatif Utara' : 'Jalur Alternatif Selatan',
      state: 'armed',
      fallProgress: 0,
    },
    {
      id: 'dyn_f3_corridor',
      scene: 'building',
      floor: 'floor3',
      branchSide: f3BlocksSouth ? 'north' : 'south',
      triggerCenter: { x: 1.9, z: 6.0 },
      triggerRadius: 3.1,
      blockerBox: f3BlocksSouth
        ? {
            minX: -0.55,
            maxX: 0.85,
            minZ: 6.05,
            maxZ: 8.12,
            minY: f3Elev,
            maxY: f3Elev + 1.65,
          }
        : {
            minX: -0.55,
            maxX: 0.85,
            minZ: 3.88,
            maxZ: 5.95,
            minY: f3Elev,
            maxY: f3Elev + 1.65,
          },
      detourWaypoint: f3BlocksSouth ? { x: 0.15, z: 4.85 } : { x: 0.15, z: 7.1 },
      detourLabel: f3BlocksSouth ? 'Jalur Alternatif Utara' : 'Jalur Alternatif Selatan',
      state: 'armed',
      fallProgress: 0,
    },
  ];
}

/**
 * Generates a dynamic falling roof-beam barricade in Mode Rumah (Ruang Keluarga / Ruang Tamu).
 * Stays strictly clear of all bedroom doorways (x = -3.2) and the front exit doorway (z = 5.5).
 */
export function createHouseDynamicEvents(seed: number): DynamicRouteEvent[] {
  const blockEast = chooseBranchBit(seed, 11) === 0;
  return [
    {
      id: 'dyn_house_living',
      scene: 'house',
      branchSide: blockEast ? 'west' : 'east',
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
    isSolid: ev.state === 'blocked' || ev.fallProgress >= 0.45,
  };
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
