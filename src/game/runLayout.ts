import type { FloorId } from './earthquakeEngine';

export interface PlacedSlot {
  /** World X coordinate where the player interacts / actor stands */
  x: number;
  /** World Z coordinate where the player interacts / actor stands */
  z: number;
  /** Optional wall-mounted anchor X (when prop mesh attaches flush to a wall) */
  anchorX?: number;
  /** Optional wall-mounted anchor Z */
  anchorZ?: number;
  /** Optional Y rotation in radians for facing into the room/corridor */
  rotY?: number;
  /** Short Indonesian room hint for dynamic logs or labels */
  label: string;
}

export interface BuildingTaskSlots {
  floor5GasValve: PlacedSlot;
  floor5PowerPanel: PlacedSlot;
  floor5LiftLock: PlacedSlot;
  floor4Breaker: PlacedSlot;
  floor4Ups: PlacedSlot;
  floor4Alarm: PlacedSlot;
  floor3Stove: PlacedSlot;
  floor3Valve: PlacedSlot;
  floor3SpillMark: PlacedSlot;
  floor2Extinguisher: PlacedSlot;
  floor2Mcb: PlacedSlot;
  floor2Latch: PlacedSlot;
  floor1DoorRelease: PlacedSlot;
  floor1GoBag: PlacedSlot;
  floor1WireBarrier: PlacedSlot;
}

export interface SchoolTaskSlots {
  powerPanel: PlacedSlot;
  alarm: PlacedSlot;
  uksBag: PlacedSlot;
}

export interface NpcSpawnSlot {
  x: number;
  z: number;
  yaw: number;
  floor: FloorId;
  areaLabel?: string;
}

export interface MicroEvents {
  /** Floor where corridor emergency lights flicker earlier during descent */
  earlyFlickerFloor: 'floor4' | 'floor3' | 'floor2';
  /** Extra rubble side inside the school corridor detour */
  schoolGlassSide: 'north' | 'south';
  /** School fallen bookcase X position along central corridor */
  schoolBarricadeX: number;
  /** Subtle flavor cue shown when descent begins */
  flavorNote: string;
}

export interface RunLayout {
  seed: number;
  buildingTasks: BuildingTaskSlots;
  buildingNpcs: Record<'npc-1' | 'npc-2' | 'npc-3' | 'npc-4' | 'npc-5' | 'npc-6', NpcSpawnSlot>;
  schoolTasks: SchoolTaskSlots;
  schoolNpcs: Record<'npc-1' | 'npc-2' | 'npc-3' | 'npc-4' | 'npc-5' | 'npc-6', NpcSpawnSlot>;
  microEvents: MicroEvents;
}

export interface Rect2D {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

// ---------------------------------------------------------------------------
// Curated Safe Slots — Building 5-Floor Mode (Verified clear of doorways/walls)
// ---------------------------------------------------------------------------

export const BUILDING_TASK_SLOT_POOLS = {
  // Floor 5 Corridor: z in [4.04, 7.6], x in [-5.0, 5.0]; Meeting door x in [2.2, 3.8], z=7.6
  // All 3 corridor wall tasks permute across 3 widely separated anchors (-4.10, -1.65, 1.25)
  floor5GasValve: [
    { x: -1.65, z: 7.05, anchorX: -1.65, anchorZ: 7.48, rotY: 0, label: 'Koridor Tengah Selatan' },
    { x: -4.1, z: 7.05, anchorX: -4.1, anchorZ: 7.48, rotY: 0, label: 'Dekat Tangga Barat' },
    { x: 1.25, z: 7.05, anchorX: 1.25, anchorZ: 7.48, rotY: 0, label: 'Dekat Pintu Ruang Rapat' },
  ],
  floor5PowerPanel: [
    { x: 1.25, z: 7.05, anchorX: 1.25, anchorZ: 7.46, rotY: 0, label: 'Dekat Pintu Ruang Rapat' },
    { x: -1.65, z: 7.05, anchorX: -1.65, anchorZ: 7.46, rotY: 0, label: 'Koridor Tengah Selatan' },
    { x: -4.1, z: 7.05, anchorX: -4.1, anchorZ: 7.46, rotY: 0, label: 'Dekat Tangga Barat' },
  ],
  floor5LiftLock: [
    { x: -4.1, z: 7.04, anchorX: -4.1, anchorZ: 7.46, rotY: 0, label: 'Dekat Tangga Barat' },
    { x: 1.25, z: 7.04, anchorX: 1.25, anchorZ: 7.46, rotY: 0, label: 'Dekat Pintu Ruang Rapat' },
    { x: -1.65, z: 7.04, anchorX: -1.65, anchorZ: 7.46, rotY: 0, label: 'Koridor Tengah Selatan' },
  ],
  // Floor 4 Server Hall: x in [-4.5, 4.7], z in [-5.0, 3.5]; Racks at x=±1.1, z=-1.65/1.15
  floor4Breaker: [
    { x: 2.45, z: -0.95, anchorX: 2.45, anchorZ: -1.65, rotY: 0, label: 'Rak Timur Laut' },
    { x: 2.45, z: 1.85, anchorX: 2.45, anchorZ: 1.15, rotY: 0, label: 'Rak Tenggara' },
    { x: -2.45, z: -0.95, anchorX: -2.45, anchorZ: -1.65, rotY: 0, label: 'Rak Barat Laut' },
  ],
  floor4Ups: [
    { x: 3.45, z: -3.2, anchorX: 4.02, anchorZ: -3.2, rotY: 0, label: 'Sudut Timur Laut Server' },
    { x: 3.45, z: -0.55, anchorX: 4.02, anchorZ: -0.55, rotY: 0, label: 'Lorong Timur Server' },
    { x: 3.45, z: -4.85, anchorX: 4.02, anchorZ: -4.85, rotY: 0, label: 'Ujung Utara Timur Server' },
  ],
  floor4Alarm: [
    { x: -3.85, z: -2.1, anchorX: -4.48, anchorZ: -2.1, rotY: Math.PI / 2, label: 'Dinding Barat Utara' },
    { x: -3.85, z: 1.65, anchorX: -4.48, anchorZ: 1.65, rotY: Math.PI / 2, label: 'Dinding Barat Selatan' },
    { x: -3.85, z: -4.65, anchorX: -4.48, anchorZ: -4.65, rotY: Math.PI / 2, label: 'Sudut Barat Laut Server' },
  ],
  // Floor 3 Cafeteria & Clinic: Hall x in [-4.5, 4.8], z in [-6.3, 3.8]; Bed x in [1.48, 2.52], z in [-2.8, -0.8]
  floor3Stove: [
    { x: -0.5, z: -0.82, anchorX: -0.5, anchorZ: -1.65, rotY: 0, label: 'Meja Dapur Tengah' },
  ],
  floor3Valve: [
    { x: -3.75, z: -2.65, anchorX: -4.44, anchorZ: -2.65, rotY: -Math.PI / 2, label: 'Dinding Barat Dapur' },
    { x: -3.75, z: -4.65, anchorX: -4.44, anchorZ: -4.65, rotY: -Math.PI / 2, label: 'Dinding Barat Utara' },
    { x: -3.75, z: -0.45, anchorX: -4.44, anchorZ: -0.45, rotY: -Math.PI / 2, label: 'Dinding Barat Selatan' },
  ],
  floor3SpillMark: [
    { x: -1.95, z: 0.45, anchorX: -1.95, anchorZ: 0.45, rotY: 0, label: 'Jalur Tengah Barat' },
    { x: 0.45, z: 1.35, anchorX: 0.45, anchorZ: 1.35, rotY: 0, label: 'Lorong Kafetaria Tengah' },
    { x: 2.85, z: 2.05, anchorX: 2.85, anchorZ: 2.05, rotY: -0.35, label: 'Dekat Pintu Timur' },
  ],
  // Floor 2 Archive & Utility: shelves at (0.35, ±1.7), partition x=-1.6 (door [-0.95, 0.95] blocked by fire)
  floor2Extinguisher: [
    { x: -4.18, z: 1.55, anchorX: -4.72, anchorZ: 1.55, rotY: 0, label: 'Dinding Barat Selatan Arsip' },
    { x: -4.18, z: -1.85, anchorX: -4.72, anchorZ: -1.85, rotY: 0, label: 'Dinding Barat Tengah Arsip' },
    { x: -4.18, z: -4.35, anchorX: -4.72, anchorZ: -4.35, rotY: 0, label: 'Sudut Barat Laut Arsip' },
  ],
  floor2Mcb: [
    { x: -1.9, z: 5.55, anchorX: -1.9, anchorZ: 5.82, rotY: 0, label: 'Dinding Selatan Utilitas' },
  ],
  floor2Latch: [
    { x: 4.15, z: 2.35, anchorX: 4.72, anchorZ: 2.35, rotY: 0, label: 'Dinding Timur Selatan Arsip' },
    { x: 4.15, z: -0.85, anchorX: 4.72, anchorZ: -0.85, rotY: 0, label: 'Dinding Timur Tengah Arsip' },
    { x: 4.15, z: -4.25, anchorX: 4.72, anchorZ: -4.25, rotY: 0, label: 'Dinding Timur Utara Arsip' },
  ],
  // Floor 1 Lobby & Courtyard: Security Booth x in [1.75, 4.95], z in [-5.4, 0.48]; Reception x in [-0.82, 0.62], z in [0.52, 3.08]
  floor1DoorRelease: [
    { x: 2.55, z: -1.35, anchorX: 1.98, anchorZ: -1.35, rotY: 0, label: 'Dinding Barat Pos Keamanan' },
    { x: 2.55, z: -3.85, anchorX: 1.98, anchorZ: -3.85, rotY: 0, label: 'Sudut Utara Pos Keamanan' },
  ],
  floor1GoBag: [
    { x: -0.1, z: 3.85, anchorX: -0.1, anchorZ: 3.85, rotY: 0.35, label: 'Depan Resepsionis' },
    { x: 2.6, z: 2.45, anchorX: 2.6, anchorZ: 2.45, rotY: -0.5, label: 'Sisi Timur Resepsionis' },
    { x: -2.75, z: 4.45, anchorX: -2.75, anchorZ: 4.45, rotY: 0.8, label: 'Sayap Selatan Lobby' },
    { x: -2.45, z: -2.55, anchorX: -2.45, anchorZ: -2.55, rotY: 1.1, label: 'Lobby Barat Laut' },
  ],
  floor1WireBarrier: [
    { x: -8.95, z: 0.55, anchorX: -8.95, anchorZ: 0.55, rotY: 0, label: 'Halaman Tengah' },
    { x: -8.85, z: 3.15, anchorX: -8.85, anchorZ: 3.15, rotY: 0.15, label: 'Sisi Selatan Jalur Keluar' },
    { x: -8.85, z: -2.15, anchorX: -8.85, anchorZ: -2.15, rotY: -0.18, label: 'Sisi Utara Jalur Keluar' },
  ],
} satisfies Record<keyof BuildingTaskSlots, PlacedSlot[]>;

export const BUILDING_NPC_SPAWN_POOLS: Record<
  'npc-1' | 'npc-2' | 'npc-3' | 'npc-4' | 'npc-5' | 'npc-6',
  NpcSpawnSlot[]
> = {
  'npc-1': [
    { x: 2.85, z: 8.95, yaw: Math.PI, floor: 'floor5', areaLabel: 'Ruang Rapat' },
    { x: 2.25, z: 0.65, yaw: Math.PI / 2, floor: 'floor5', areaLabel: 'Kantor Timur' },
    { x: -2.75, z: -3.35, yaw: 0.35, floor: 'floor5', areaLabel: 'Dekat Jendela Utara' },
  ],
  'npc-2': [
    { x: -2.8, z: -3.15, yaw: 0.3, floor: 'floor4', areaLabel: 'Server Barat Laut' },
    { x: 0.05, z: -3.55, yaw: 0.0, floor: 'floor4', areaLabel: 'Lorong Utara Server' },
    { x: -2.65, z: 2.15, yaw: Math.PI * 0.7, floor: 'floor4', areaLabel: 'Barat Daya Server' },
  ],
  'npc-3': [
    // Fixed from (2.8, -0.8) which clipped the corner of f3-clinic-bed (maxX=2.52, maxZ=-0.8)!
    { x: 3.45, z: -0.25, yaw: -0.4, floor: 'floor3', areaLabel: 'Klinik Timur' },
    { x: 3.65, z: -3.65, yaw: -0.9, floor: 'floor3', areaLabel: 'Klinik Utara' },
    { x: 1.45, z: 2.05, yaw: Math.PI * 0.85, floor: 'floor3', areaLabel: 'Kafetaria Selatan' },
  ],
  'npc-4': [
    { x: 2.4, z: -2.85, yaw: 0.4, floor: 'floor2', areaLabel: 'Arsip Utara' },
    { x: 2.95, z: -4.45, yaw: -0.35, floor: 'floor2', areaLabel: 'Sudut Timur Laut Arsip' },
    { x: 2.65, z: 0.25, yaw: -Math.PI / 2, floor: 'floor2', areaLabel: 'Lorong Tengah Arsip' },
  ],
  'npc-5': [
    { x: 1.2, z: 5.4, yaw: Math.PI, floor: 'floor1', areaLabel: 'Lobby Tengah' },
    { x: -2.45, z: -2.35, yaw: 0.6, floor: 'floor1', areaLabel: 'Lobby Barat Laut' },
    { x: 2.95, z: 5.15, yaw: -2.2, floor: 'floor1', areaLabel: 'Lobby Tenggara' },
  ],
  'npc-6': [
    { x: -3.45, z: -3.15, yaw: 0.0, floor: 'floor2', areaLabel: 'Arsip Barat Utara' },
    { x: -3.25, z: -0.85, yaw: 0.35, floor: 'floor2', areaLabel: 'Arsip Barat Tengah' },
    { x: -3.55, z: -4.85, yaw: 0.5, floor: 'floor2', areaLabel: 'Sudut Barat Arsip' },
  ],
};

// ---------------------------------------------------------------------------
// Curated Safe Slots — Mode Pelajar (School, verified clear of doors & desks!)
// Classroom doorways on X = 19.0, 12.0, 5.0, -2.0 (width 1.2m -> ±0.6m)
// ---------------------------------------------------------------------------

export const SCHOOL_TASK_SLOT_POOLS = {
  // All slots on solid corridor walls strictly between classroom doorways (19.0, 12.0, 5.0, -2.0)
  powerPanel: [
    { x: -0.25, z: -1.28, anchorX: -0.25, anchorZ: -1.66, rotY: 0, label: 'Koridor Utara (Timur Kelas 4)' },
    { x: 1.5, z: -1.28, anchorX: 1.5, anchorZ: -1.66, rotY: 0, label: 'Koridor Utara (Antara K3 & K4)' },
    { x: 8.5, z: 1.28, anchorX: 8.5, anchorZ: 1.66, rotY: Math.PI, label: 'Koridor Selatan (Antara K6 & K7)' },
    { x: 15.5, z: -1.28, anchorX: 15.5, anchorZ: -1.66, rotY: 0, label: 'Koridor Utara (Antara K1 & K2)' },
    { x: 15.5, z: 1.28, anchorX: 15.5, anchorZ: 1.66, rotY: Math.PI, label: 'Koridor Selatan (Antara K5 & K6)' },
    { x: -4.55, z: 1.28, anchorX: -4.55, anchorZ: 1.66, rotY: Math.PI, label: 'Koridor Barat Selatan' },
  ],
  alarm: [
    { x: -4.55, z: -1.28, anchorX: -4.55, anchorZ: -1.66, rotY: 0, label: 'Koridor Barat Utara' },
    { x: -4.55, z: 1.28, anchorX: -4.55, anchorZ: 1.66, rotY: Math.PI, label: 'Koridor Barat Selatan' },
    { x: 2.85, z: 1.28, anchorX: 2.85, anchorZ: 1.66, rotY: Math.PI, label: 'Koridor Selatan (Barat Kelas 7)' },
    { x: 8.5, z: -1.28, anchorX: 8.5, anchorZ: -1.66, rotY: 0, label: 'Koridor Utara (Antara K2 & K3)' },
    { x: 15.5, z: 1.28, anchorX: 15.5, anchorZ: 1.66, rotY: Math.PI, label: 'Koridor Selatan (Antara K5 & K6)' },
    { x: 1.5, z: -1.28, anchorX: 1.5, anchorZ: -1.66, rotY: 0, label: 'Koridor Utara (Antara K3 & K4)' },
  ],
  // Open center aisles across 4 southern classrooms (Kelas 5, 6, 7, 8)
  uksBag: [
    { x: 13.4, z: 5.8, anchorX: 13.4, anchorZ: 5.8, rotY: 0, label: 'Kelas 6 · UKS' },
    { x: 20.4, z: 5.8, anchorX: 20.4, anchorZ: 5.8, rotY: 0.4, label: 'Kelas 5' },
    { x: 6.4, z: 5.8, anchorX: 6.4, anchorZ: 5.8, rotY: -0.35, label: 'Kelas 7' },
    { x: -0.6, z: 5.8, anchorX: -0.6, anchorZ: 5.8, rotY: 0.2, label: 'Kelas 8' },
  ],
} satisfies Record<keyof SchoolTaskSlots, PlacedSlot[]>;

// Verified open center-aisle spawn slots across all 8 classrooms (strictly clear of doors & desks!)
const SCHOOL_CLASSROOM_AISLE_SLOTS: readonly NpcSpawnSlot[] = [
  { x: 20.8, z: -5.8, yaw: Math.PI, floor: 'floor1', areaLabel: 'Kelas 1' },
  { x: 12.0, z: -5.8, yaw: 0.15, floor: 'floor1', areaLabel: 'Kelas 2' },
  { x: 5.0, z: -5.8, yaw: 0.25, floor: 'floor1', areaLabel: 'Kelas 3' },
  { x: -2.0, z: -5.8, yaw: -0.35, floor: 'floor1', areaLabel: 'Kelas 4 · Lab' },
  { x: 18.6, z: 5.8, yaw: -0.3, floor: 'floor1', areaLabel: 'Kelas 5' },
  { x: 11.4, z: 5.8, yaw: 0.1, floor: 'floor1', areaLabel: 'Kelas 6 · UKS' },
  { x: 4.6, z: 5.8, yaw: -0.2, floor: 'floor1', areaLabel: 'Kelas 7' },
  { x: -2.4, z: 5.8, yaw: 0.45, floor: 'floor1', areaLabel: 'Kelas 8' },
];

export const SCHOOL_NPC_SPAWN_POOLS: Record<
  'npc-1' | 'npc-2' | 'npc-3' | 'npc-4' | 'npc-5' | 'npc-6',
  NpcSpawnSlot[]
> = {
  'npc-1': [...SCHOOL_CLASSROOM_AISLE_SLOTS],
  'npc-2': [...SCHOOL_CLASSROOM_AISLE_SLOTS],
  'npc-3': [...SCHOOL_CLASSROOM_AISLE_SLOTS],
  'npc-4': [...SCHOOL_CLASSROOM_AISLE_SLOTS],
  'npc-5': [...SCHOOL_CLASSROOM_AISLE_SLOTS],
  'npc-6': [...SCHOOL_CLASSROOM_AISLE_SLOTS],
};

// Doorway mouth exclusion rects (used by automated spatial checks)
export const BUILDING_DOORWAY_EXCLUSIONS: Record<FloorId, Rect2D[]> = {
  floor5: [
    { id: 'f5-office-door', minX: 1.35, maxX: 2.75, minZ: 3.35, maxZ: 4.45 },
    { id: 'f5-meet-door', minX: 2.2, maxX: 3.8, minZ: 7.25, maxZ: 8.15 },
  ],
  floor4: [
    { id: 'f4-door-w', minX: -3.45, maxX: -1.75, minZ: 3.25, maxZ: 4.35 },
    { id: 'f4-door-e', minX: 2.55, maxX: 4.25, minZ: 3.25, maxZ: 4.35 },
  ],
  floor3: [
    { id: 'f3-door-w', minX: -3.25, maxX: -1.55, minZ: 3.25, maxZ: 4.35 },
    { id: 'f3-door-e', minX: 2.35, maxX: 4.05, minZ: 3.25, maxZ: 4.35 },
  ],
  floor2: [
    { id: 'f2-door-arr-util', minX: -4.25, maxX: -2.55, minZ: 5.45, maxZ: 6.55 },
    { id: 'f2-door-util-arch', minX: -3.85, maxX: -2.15, minZ: 3.05, maxZ: 3.95 },
    { id: 'f2-door-arch-lob', minX: 2.35, maxX: 4.05, minZ: 3.05, maxZ: 3.95 },
    { id: 'f2-door-util-lob', minX: -1.55, maxX: -0.75, minZ: 4.05, maxZ: 5.65 },
  ],
  floor1: [
    { id: 'f1-main-exit', minX: -5.45, maxX: -4.35, minZ: 0.55, maxZ: 2.65 },
    { id: 'f1-booth-door', minX: 2.45, maxX: 4.05, minZ: 0.15, maxZ: 1.05 },
  ],
};

export const SCHOOL_DOORWAY_EXCLUSIONS: Rect2D[] = [
  { id: 'sch-k1-door', minX: 18.35, maxX: 19.65, minZ: -2.25, maxZ: -1.35 },
  { id: 'sch-k2-door', minX: 11.35, maxX: 12.65, minZ: -2.25, maxZ: -1.35 },
  { id: 'sch-k3-door', minX: 4.35, maxX: 5.65, minZ: -2.25, maxZ: -1.35 },
  { id: 'sch-k4-door', minX: -2.65, maxX: -1.35, minZ: -2.25, maxZ: -1.35 },
  { id: 'sch-k5-door', minX: 18.35, maxX: 19.65, minZ: 1.35, maxZ: 2.25 },
  { id: 'sch-k6-door', minX: 11.35, maxX: 12.65, minZ: 1.35, maxZ: 2.25 },
  { id: 'sch-k7-door', minX: 4.35, maxX: 5.65, minZ: 1.35, maxZ: 2.25 },
  { id: 'sch-k8-door', minX: -2.65, maxX: -1.35, minZ: 1.35, maxZ: 2.25 },
  { id: 'sch-main-exit', minX: -5.95, maxX: -4.95, minZ: -1.1, maxZ: 1.1 },
];

/** Deterministic mulberry32 PRNG */
export function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickFrom<T>(arr: readonly T[], rng: () => number): T {
  const idx = Math.floor(rng() * arr.length);
  return arr[Math.max(0, Math.min(arr.length - 1, idx))];
}

function pickDistinctSlot(
  pool: readonly NpcSpawnSlot[],
  avoid: ReadonlyArray<{ x: number; z: number }>,
  minDist: number,
  rng: () => number,
): NpcSpawnSlot {
  const candidates = pool.filter((s) =>
    avoid.every((a) => Math.hypot(s.x - a.x, s.z - a.z) >= minDist),
  );
  return pickFrom(candidates.length > 0 ? candidates : pool, rng);
}

const FLICKER_FLOORS: readonly ('floor4' | 'floor3' | 'floor2')[] = [
  'floor4',
  'floor3',
  'floor2',
];

const FLAVOR_NOTES: Record<'floor4' | 'floor3' | 'floor2', string> = {
  floor4: 'Lampu koridor Lt. 4 mulai berkedip lebih awal.',
  floor3: 'Lampu area klinik Lt. 3 tidak stabil akibat getaran.',
  floor2: 'Penerangan ruang arsip Lt. 2 melemah — perhatikan arah panel MCB.',
};

const SCHOOL_BARRICADE_X_POOL = [14.8, 13.6, 15.6] as const;

function shuffleCopy<T>(arr: readonly T[], rng: () => number): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

function pickDifferentFrom<T extends { x: number; z: number }>(
  pool: readonly T[],
  prev: { x: number; z: number } | undefined,
  rng: () => number,
): T {
  if (!prev || pool.length <= 1) return pickFrom(pool, rng);
  const filtered = pool.filter((s) => Math.hypot(s.x - prev.x, s.z - prev.z) > 0.2);
  return pickFrom(filtered.length > 0 ? filtered : pool, rng);
}

let entropyCounter = 0;

function getEntropySeed(): number {
  entropyCounter = (entropyCounter + 1) >>> 0;
  const counterSalt = Math.imul(entropyCounter, 0x9e3779b9) >>> 0;
  try {
    const buf = new Uint32Array(1);
    globalThis.crypto?.getRandomValues?.(buf);
    if (buf[0] !== 0) return (buf[0] ^ (Date.now() & 0xffffffff) ^ counterSalt) >>> 0;
  } catch {
    // fallback below
  }
  return (
    ((Math.floor(Math.random() * 0xffffffff) ^ Date.now() ^ counterSalt) +
      Math.floor(Math.random() * 99991)) >>>
    0
  );
}

export function generateRunLayout(seed?: number, prevLayout?: RunLayout): RunLayout {
  const resolvedSeed = seed !== undefined ? seed >>> 0 : getEntropySeed();
  const rng = createSeededRng(resolvedSeed);

  // Permute Floor 5 corridor wall anchors (-4.10, -1.65, 1.25) so gas/power/alarm clearly swap spots!
  const f5Anchors: PlacedSlot[] = [
    { x: -4.1, z: 7.05, anchorX: -4.1, anchorZ: 7.46, rotY: 0, label: 'Dekat Tangga Barat' },
    { x: -1.65, z: 7.05, anchorX: -1.65, anchorZ: 7.48, rotY: 0, label: 'Koridor Tengah Selatan' },
    { x: 1.25, z: 7.05, anchorX: 1.25, anchorZ: 7.46, rotY: 0, label: 'Dekat Pintu Ruang Rapat' },
  ];
  let f5Perm = shuffleCopy(f5Anchors, rng);
  if (
    prevLayout &&
    Math.hypot(
      f5Perm[0].x - prevLayout.buildingTasks.floor5GasValve.x,
      f5Perm[0].z - prevLayout.buildingTasks.floor5GasValve.z,
    ) < 0.2
  ) {
    f5Perm = [f5Perm[1], f5Perm[2], f5Perm[0]];
  }

  const prevBT = prevLayout?.buildingTasks;
  const buildingTasks: BuildingTaskSlots = {
    floor5GasValve: f5Perm[0],
    floor5PowerPanel: f5Perm[1],
    floor5LiftLock: f5Perm[2],
    floor4Breaker: pickDifferentFrom(
      BUILDING_TASK_SLOT_POOLS.floor4Breaker,
      prevBT?.floor4Breaker,
      rng,
    ),
    floor4Ups: pickDifferentFrom(BUILDING_TASK_SLOT_POOLS.floor4Ups, prevBT?.floor4Ups, rng),
    floor4Alarm: pickDifferentFrom(BUILDING_TASK_SLOT_POOLS.floor4Alarm, prevBT?.floor4Alarm, rng),
    floor3Stove: pickFrom(BUILDING_TASK_SLOT_POOLS.floor3Stove, rng),
    floor3Valve: pickDifferentFrom(BUILDING_TASK_SLOT_POOLS.floor3Valve, prevBT?.floor3Valve, rng),
    floor3SpillMark: pickDifferentFrom(
      BUILDING_TASK_SLOT_POOLS.floor3SpillMark,
      prevBT?.floor3SpillMark,
      rng,
    ),
    floor2Extinguisher: pickDifferentFrom(
      BUILDING_TASK_SLOT_POOLS.floor2Extinguisher,
      prevBT?.floor2Extinguisher,
      rng,
    ),
    floor2Mcb: pickFrom(BUILDING_TASK_SLOT_POOLS.floor2Mcb, rng),
    floor2Latch: pickDifferentFrom(BUILDING_TASK_SLOT_POOLS.floor2Latch, prevBT?.floor2Latch, rng),
    floor1DoorRelease: pickDifferentFrom(
      BUILDING_TASK_SLOT_POOLS.floor1DoorRelease,
      prevBT?.floor1DoorRelease,
      rng,
    ),
    floor1GoBag: pickDifferentFrom(BUILDING_TASK_SLOT_POOLS.floor1GoBag, prevBT?.floor1GoBag, rng),
    floor1WireBarrier: pickDifferentFrom(
      BUILDING_TASK_SLOT_POOLS.floor1WireBarrier,
      prevBT?.floor1WireBarrier,
      rng,
    ),
  };

  const prevBN = prevLayout?.buildingNpcs;
  const f2Npc4Pool = BUILDING_NPC_SPAWN_POOLS['npc-4'].filter(
    (s) => !prevBN || Math.hypot(s.x - prevBN['npc-4'].x, s.z - prevBN['npc-4'].z) > 0.2,
  );
  const f2Npc4 = pickDistinctSlot(
    f2Npc4Pool.length > 0 ? f2Npc4Pool : BUILDING_NPC_SPAWN_POOLS['npc-4'],
    [buildingTasks.floor2Latch],
    1.1,
    rng,
  );
  const f2Npc6Pool = BUILDING_NPC_SPAWN_POOLS['npc-6'].filter(
    (s) => !prevBN || Math.hypot(s.x - prevBN['npc-6'].x, s.z - prevBN['npc-6'].z) > 0.2,
  );
  const f2Npc6 = pickDistinctSlot(
    f2Npc6Pool.length > 0 ? f2Npc6Pool : BUILDING_NPC_SPAWN_POOLS['npc-6'],
    [f2Npc4, buildingTasks.floor2Extinguisher],
    1.1,
    rng,
  );
  const buildingNpcs: RunLayout['buildingNpcs'] = {
    'npc-1': pickDifferentFrom(BUILDING_NPC_SPAWN_POOLS['npc-1'], prevBN?.['npc-1'], rng),
    'npc-2': pickDistinctSlot(
      BUILDING_NPC_SPAWN_POOLS['npc-2'].filter(
        (s) => !prevBN || Math.hypot(s.x - prevBN['npc-2'].x, s.z - prevBN['npc-2'].z) > 0.2,
      ),
      [buildingTasks.floor4Alarm, buildingTasks.floor4Breaker, buildingTasks.floor4Ups],
      1.05,
      rng,
    ),
    'npc-3': pickDistinctSlot(
      BUILDING_NPC_SPAWN_POOLS['npc-3'].filter(
        (s) => !prevBN || Math.hypot(s.x - prevBN['npc-3'].x, s.z - prevBN['npc-3'].z) > 0.2,
      ),
      [buildingTasks.floor3Stove, buildingTasks.floor3Valve],
      1.05,
      rng,
    ),
    'npc-4': f2Npc4,
    'npc-5': pickDistinctSlot(
      BUILDING_NPC_SPAWN_POOLS['npc-5'].filter(
        (s) => !prevBN || Math.hypot(s.x - prevBN['npc-5'].x, s.z - prevBN['npc-5'].z) > 0.2,
      ),
      [buildingTasks.floor1GoBag],
      1.15,
      rng,
    ),
    'npc-6': f2Npc6,
  };

  // School tasks: guarantee powerPanel and alarm never share the same wall spot and differ from prev run
  const prevST = prevLayout?.schoolTasks;
  const schoolPower = pickDifferentFrom(
    SCHOOL_TASK_SLOT_POOLS.powerPanel,
    prevST?.powerPanel,
    rng,
  );
  const alarmCandidates = SCHOOL_TASK_SLOT_POOLS.alarm.filter(
    (s) => Math.hypot(s.x - schoolPower.x, s.z - schoolPower.z) > 2.0,
  );
  const schoolAlarm = pickDifferentFrom(
    alarmCandidates.length > 0 ? alarmCandidates : SCHOOL_TASK_SLOT_POOLS.alarm,
    prevST?.alarm,
    rng,
  );
  const schoolUks = pickDifferentFrom(SCHOOL_TASK_SLOT_POOLS.uksBag, prevST?.uksBag, rng);
  const schoolTasks: SchoolTaskSlots = {
    powerPanel: schoolPower,
    alarm: schoolAlarm,
    uksBag: schoolUks,
  };

  // School NPCs: shuffle 6 classmates cleanly across all 8 distinct classrooms (strictly clear of doors & desks!)
  let shuffledRooms = shuffleCopy(SCHOOL_CLASSROOM_AISLE_SLOTS, rng);
  const prevSN = prevLayout?.schoolNpcs;
  if (
    prevSN &&
    shuffledRooms[0].areaLabel === prevSN['npc-1'].areaLabel
  ) {
    // Rotate array so npc-1..6 shift classrooms on back-to-back restarts
    shuffledRooms = [...shuffledRooms.slice(1), shuffledRooms[0]];
  }
  const schoolNpcs: RunLayout['schoolNpcs'] = {
    'npc-1': shuffledRooms[0],
    'npc-2': shuffledRooms[1],
    'npc-3': shuffledRooms[2],
    'npc-4': shuffledRooms[3],
    'npc-5': shuffledRooms[4],
    'npc-6': shuffledRooms[5],
  };

  const earlyFlickerFloor = pickFrom(FLICKER_FLOORS, rng);
  const schoolGlassSide: 'north' | 'south' = rng() < 0.5 ? 'north' : 'south';
  const schoolBarricadeX = pickFrom(SCHOOL_BARRICADE_X_POOL, rng);

  return {
    seed: resolvedSeed,
    buildingTasks,
    buildingNpcs,
    schoolTasks,
    schoolNpcs,
    microEvents: {
      earlyFlickerFloor,
      schoolGlassSide,
      schoolBarricadeX,
      flavorNote: FLAVOR_NOTES[earlyFlickerFloor],
    },
  };
}

export function isPointInRect(x: number, z: number, r: Rect2D, margin = 0): boolean {
  return (
    x >= r.minX - margin &&
    x <= r.maxX + margin &&
    z >= r.minZ - margin &&
    z <= r.maxZ + margin
  );
}
