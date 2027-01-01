import {
  computeCompassHeadingDeg,
  type CompassMarker,
  type FloorQuizQuestion,
  type ObjectiveStep,
} from './earthquakeEngine';

export type HouseLightingMode = 'day' | 'night';
export type HousePhase = 'prep_bag' | 'calm' | 'shaking' | 'evacuation' | 'aftershock' | 'resolved';

export const HOUSE_PREP_DURATION_SEC = 120;
export const TAS_SIAGA_MODEL_URL = '/assets/polyhaven/models/vintage_suitcase/vintage_suitcase.glb';
export const TAS_SIAGA_POS = { x: -1.65, y: 0, z: 4.25 } as const;

export interface EmergencyBagItemDef {
  id: string;
  label: string;
  shortDesc: string;
  weightKg: number;
  essential: boolean;
  bonusLabel: string;
  category: 'logistik' | 'medis' | 'alat' | 'dokumen' | 'distractor';
  modelUrl: string;
  targetSizeM: number;
  rotationY?: number;
  surfaceLabel: string;
  roomLabel: string;
  surfacePos: { x: number; y: number; z: number };
  pickupPos: { x: number; z: number };
}

export const EMERGENCY_BAG_MAX_SLOTS = 6;

export const EMERGENCY_BAG_ITEMS: readonly EmergencyBagItemDef[] = [
  {
    id: 'water',
    label: 'Termos & Air Minum (3L)',
    shortDesc: 'Hidrasi darurat keluarga 72 jam',
    weightKg: 3.0,
    essential: true,
    bonusLabel: '+8 Focus Maksimal & pemulihan stamina cepat',
    category: 'logistik',
    modelUrl: '/assets/polyhaven/models/modified_thermos/modified_thermos.glb',
    targetSizeM: 0.42,
    rotationY: -0.6,
    surfaceLabel: 'Meja Dapur Timur',
    roomLabel: 'Dapur',
    surfacePos: { x: 6.38, y: 0.84, z: -3.65 },
    pickupPos: { x: 5.55, z: -3.65 },
  },
  {
    id: 'first_aid',
    label: 'Kotak P3K & Obat Pribadi',
    shortDesc: 'Perban, antiseptik, obat rutin kakek/nenek',
    weightKg: 0.9,
    essential: true,
    bonusLabel: '+20 HP darurat saat Tas Siaga diambil',
    category: 'medis',
    modelUrl: '/assets/polyhaven/models/medical_box/medical_box.glb',
    targetSizeM: 0.44,
    rotationY: 0.3,
    surfaceLabel: 'Meja Makan',
    roomLabel: 'Ruang Makan',
    surfacePos: { x: 3.78, y: 0.86, z: -0.22 },
    pickupPos: { x: 2.72, z: -0.22 },
  },
  {
    id: 'flashlight',
    label: 'Senter LED & Baterai Cadangan',
    shortDesc: 'Penerangan saat listrik padam malam hari',
    weightKg: 0.5,
    essential: true,
    bonusLabel: 'Jangkauan senter +45% saat mode Malam',
    category: 'alat',
    modelUrl: '/assets/polyhaven/models/signal_flashlight/signal_flashlight.glb',
    targetSizeM: 0.36,
    rotationY: 0.8,
    surfaceLabel: 'Meja Belajar Anak 2',
    roomLabel: 'Kamar Anak 2',
    surfacePos: { x: -6.12, y: 0.815, z: 4.72 },
    pickupPos: { x: -6.12, z: 3.72 },
  },
  {
    id: 'whistle',
    label: 'Radio Darurat & Peluit',
    shortDesc: 'Sinyal lokasi & informasi darurat saat jaringan putus',
    weightKg: 0.4,
    essential: true,
    bonusLabel: 'Radius panggil anggota keluarga +2.5 m',
    category: 'alat',
    modelUrl: '/assets/polyhaven/models/vintage_radio_transceiver/vintage_radio_transceiver.glb',
    targetSizeM: 0.40,
    rotationY: 0.4,
    surfaceLabel: 'Sudut Meja Makan',
    roomLabel: 'Ruang Makan',
    surfacePos: { x: 4.82, y: 0.86, z: -0.88 },
    pickupPos: { x: 4.82, z: -1.78 },
  },
  {
    id: 'documents',
    label: 'Dokumen Penting Kedap Air',
    shortDesc: 'KK, KTP, akta, kartu asuransi dalam map zip',
    weightKg: 0.4,
    essential: true,
    bonusLabel: '+8 poin Skor Kesiapsiagaan Keluarga',
    category: 'dokumen',
    modelUrl: '/assets/polyhaven/models/binder_notebook/binder_notebook.glb',
    targetSizeM: 0.40,
    rotationY: 0.25,
    surfaceLabel: 'Atas Kasur Utama',
    roomLabel: 'Kamar Utama',
    surfacePos: { x: -5.05, y: 0.61, z: -4.95 },
    pickupPos: { x: -3.95, z: -4.95 },
  },
  {
    id: 'food_bar',
    label: 'Kotak Ransum & Powerbank',
    shortDesc: 'Ransum energi tinggi + daya komunikasi',
    weightKg: 0.8,
    essential: true,
    bonusLabel: 'Stabilitas Focus ekstra saat gempa susulan',
    category: 'logistik',
    modelUrl: '/assets/polyhaven/models/plastic_crate_01/plastic_crate_01.glb',
    targetSizeM: 0.42,
    rotationY: -0.25,
    surfaceLabel: 'Meja Dapur Utara',
    roomLabel: 'Dapur',
    surfacePos: { x: 3.38, y: 0.84, z: -5.78 },
    pickupPos: { x: 3.38, z: -4.85 },
  },
  {
    id: 'console_game',
    label: 'Laptop Hiburan Berat',
    shortDesc: 'Hiburan berat — menyita ruang tas tanpa fungsi darurat',
    weightKg: 1.9,
    essential: false,
    bonusLabel: 'Beban ekstra tanpa manfaat evakuasi',
    category: 'distractor',
    modelUrl: '/assets/polyhaven/models/classic_laptop/classic_laptop.glb',
    targetSizeM: 0.44,
    rotationY: 0.45,
    surfaceLabel: 'Kasur Anak 1',
    roomLabel: 'Kamar Anak 1',
    surfacePos: { x: -5.55, y: 0.54, z: -1.15 },
    pickupPos: { x: -4.25, z: -1.15 },
  },
  {
    id: 'glass_decor',
    label: 'Pigura Kaca Pajangan',
    shortDesc: 'Rentan pecah melukai saat tas terguncang',
    weightKg: 1.8,
    essential: false,
    bonusLabel: 'Berisiko memperlambat gerak evakuasi',
    category: 'distractor',
    modelUrl: '/assets/polyhaven/models/hanging_picture_frame_01/hanging_picture_frame_01.glb',
    targetSizeM: 0.44,
    rotationY: Math.PI,
    surfaceLabel: 'Meja TV Ruang Tamu',
    roomLabel: 'Ruang Tamu',
    surfacePos: { x: 2.55, y: 0.56, z: 4.85 },
    pickupPos: { x: 2.55, z: 4.02 },
  },
  {
    id: 'large_pillow',
    label: 'Pot Tanaman Hias Besar',
    shortDesc: 'Memakan separuh kapasitas tas dan mudah pecah',
    weightKg: 2.4,
    essential: false,
    bonusLabel: 'Tidak efisien untuk tas evakuasi ringkas',
    category: 'distractor',
    modelUrl: '/assets/polyhaven/models/potted_plant_01/potted_plant_01.glb',
    targetSizeM: 0.50,
    rotationY: 0.6,
    surfaceLabel: 'Sofa Ruang Tamu',
    roomLabel: 'Ruang Tamu',
    surfacePos: { x: 5.85, y: 0.44, z: 4.42 },
    pickupPos: { x: 5.05, z: 4.45 },
  },
  {
    id: 'high_heels',
    label: 'Kotak Perkakas Logam Berat',
    shortDesc: 'Berat & kaku — menyita ruang tas evakuasi ringkas',
    weightKg: 2.8,
    essential: false,
    bonusLabel: 'Mengurangi kelincahan di rute evakuasi',
    category: 'distractor',
    modelUrl: '/assets/polyhaven/models/metal_tool_chest/metal_tool_chest.glb',
    targetSizeM: 0.46,
    rotationY: -0.7,
    surfaceLabel: 'Depan Lemari Utama',
    roomLabel: 'Kamar Utama',
    surfacePos: { x: -5.35, y: 0.0, z: -3.15 },
    pickupPos: { x: -4.45, z: -3.15 },
  },
];

export function getEmergencyBagItem(id: string): EmergencyBagItemDef | undefined {
  return EMERGENCY_BAG_ITEMS.find((i) => i.id === id);
}

export const DEFAULT_EMERGENCY_BAG_IDS: readonly string[] = [
  'water',
  'first_aid',
  'flashlight',
  'whistle',
  'documents',
  'food_bar',
];

export interface EmergencyBagEvaluation {
  selectedIds: string[];
  essentialCount: number;
  distractorCount: number;
  totalWeightKg: number;
  readinessScore: number; // 0..100
  hasFlashlight: boolean;
  hasFirstAid: boolean;
  hasWhistle: boolean;
  hasDocuments: boolean;
  hasWaterOrFood: boolean;
  speedPenaltyFactor: number;
}

export function evaluateEmergencyBag(rawIds: readonly string[]): EmergencyBagEvaluation {
  const validSet = new Set(EMERGENCY_BAG_ITEMS.map((i) => i.id));
  const deduped: string[] = [];
  for (const id of rawIds) {
    if (validSet.has(id) && !deduped.includes(id)) {
      deduped.push(id);
    }
    if (deduped.length >= EMERGENCY_BAG_MAX_SLOTS) break;
  }

  let essentialCount = 0;
  let distractorCount = 0;
  let totalWeightKg = 0;

  for (const id of deduped) {
    const def = EMERGENCY_BAG_ITEMS.find((i) => i.id === id);
    if (!def) continue;
    totalWeightKg += def.weightKg;
    if (def.essential) essentialCount += 1;
    else distractorCount += 1;
  }

  const readinessScore = Math.max(
    0,
    Math.min(
      100,
      Math.round((essentialCount / EMERGENCY_BAG_MAX_SLOTS) * 100 - distractorCount * 8),
    ),
  );
  const speedPenaltyFactor = distractorCount >= 2 ? 0.92 : distractorCount === 1 ? 0.96 : 1.0;

  return {
    selectedIds: deduped,
    essentialCount,
    distractorCount,
    totalWeightKg: Number(totalWeightKg.toFixed(1)),
    readinessScore,
    hasFlashlight: deduped.includes('flashlight'),
    hasFirstAid: deduped.includes('first_aid'),
    hasWhistle: deduped.includes('whistle'),
    hasDocuments: deduped.includes('documents'),
    hasWaterOrFood: deduped.includes('water') || deduped.includes('food_bar'),
    speedPenaltyFactor,
  };
}

export interface HouseRoomDef {
  id:
    | 'teras'
    | 'ruang_tamu'
    | 'ruang_keluarga'
    | 'ruang_makan'
    | 'dapur'
    | 'kamar_utama'
    | 'kamar_anak_1'
    | 'kamar_anak_2'
    | 'kamar_mandi_utama'
    | 'kamar_mandi'
    | 'halaman';
  label: string;
  x: number; // center
  z: number;
  w: number;
  d: number;
}

/**
 * Real-world SNI / Tipe 120+ 1-Story Indonesian Home (14.0m x 12.0m = 168m² indoor):
 * - 3 Bedrooms (Kamar Utama 3.8×4.0m, Kamar Anak 1 3.8×4.0m, Kamar Anak 2 3.8×4.0m)
 * - 2 Bathrooms (Kamar Mandi Utama en-suite 2.2×2.1m, Kamar Mandi Umum 2.2×2.1m)
 * - Ruang Tamu, Ruang Keluarga, Ruang Makan, Dapur, Teras Depan, Halaman Terbuka
 */
export const HOUSE_ROOMS: readonly HouseRoomDef[] = [
  { id: 'kamar_utama', label: 'Kamar Utama', x: -5.1, z: -4.5, w: 3.8, d: 4.0 },
  { id: 'kamar_anak_1', label: 'Kamar Anak 1', x: -5.1, z: -0.5, w: 3.8, d: 4.0 },
  { id: 'kamar_anak_2', label: 'Kamar Anak 2', x: -5.1, z: 3.5, w: 3.8, d: 4.0 },
  { id: 'kamar_mandi_utama', label: 'Kamar Mandi 1', x: -2.1, z: -5.45, w: 2.2, d: 2.1 },
  { id: 'kamar_mandi', label: 'Kamar Mandi 2', x: 0.1, z: -5.45, w: 2.2, d: 2.1 },
  { id: 'dapur', label: 'Dapur', x: 4.1, z: -4.5, w: 5.8, d: 4.0 },
  { id: 'ruang_keluarga', label: 'Ruang Keluarga', x: -0.4, z: -1.45, w: 5.6, d: 5.9 },
  { id: 'ruang_makan', label: 'Ruang Makan', x: 4.7, z: -0.5, w: 4.6, d: 4.0 },
  { id: 'ruang_tamu', label: 'Ruang Tamu', x: 1.9, z: 3.5, w: 10.2, d: 4.0 },
  { id: 'teras', label: 'Teras Depan', x: 0.0, z: 6.8, w: 14.0, d: 2.6 },
  { id: 'halaman', label: 'Halaman Terbuka', x: 0.0, z: 13.05, w: 20.0, d: 9.9 },
];

export interface HouseColliderBox {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  kind: 'wall' | 'furniture' | 'fence';
  crouchPassable?: boolean;
}

/**
 * 1-Story Indonesian Family House Footprint (3 Bedrooms, 2 Bathrooms, 4 Social/Service Rooms):
 * Interior X: [-7.0, 7.0] (14.0m wide), Z: [-6.5, 5.5] (12.0m deep)
 * Porch (Teras) Z: [5.5, 8.1]
 * Yard (Halaman Terbuka) X: [-10.0, 10.0], Z: [8.1, 18.0]
 * Titik Kumpul Keluarga: (x: 0.0, z: 14.2)
 * Clear doorways >= 1.4m wide throughout every room!
 */
export const HOUSE_WORLD = {
  bounds: { minX: -9.8, maxX: 9.8, minZ: -6.3, maxZ: 17.6 },
  playerSpawn: { x: 0.4, z: 2.8 },
  assemblyCenter: { x: 0.0, z: 14.2 },
  assemblyRadius: 2.6,
} as const;

export const HOUSE_COLLIDERS: readonly HouseColliderBox[] = [
  // Exterior North Wall (z = -6.5)
  { id: 'wall_n', minX: -7.15, maxX: 7.15, minZ: -6.65, maxZ: -6.35, kind: 'wall' },
  // Exterior West Wall (x = -7.0)
  { id: 'wall_w', minX: -7.15, maxX: -6.85, minZ: -6.65, maxZ: 5.65, kind: 'wall' },
  // Exterior East Wall (x = 7.0)
  { id: 'wall_e', minX: 6.85, maxX: 7.15, minZ: -6.65, maxZ: 5.65, kind: 'wall' },
  // Front South Wall (z = 5.5) with wide 2.1m front entrance doorway x in [-0.55, +1.55]
  { id: 'wall_s_left', minX: -7.15, maxX: -0.55, minZ: 5.35, maxZ: 5.65, kind: 'wall' },
  { id: 'wall_s_right', minX: 1.55, maxX: 7.15, minZ: 5.35, maxZ: 5.65, kind: 'wall' },

  // West Wing Bedroom Corridor Wall along x = -3.2 (Z: -6.5 .. +5.5)
  // Door KM1–Kamar Utama: Z in [-6.15, -4.75] (1.4m)
  // Door Kamar Utama–Ruang Keluarga: Z in [-4.05, -2.55] (1.5m)
  // Door Kamar Anak 1–Ruang Keluarga: Z in [-1.25, +0.35] (1.6m)
  // Door Kamar Anak 2–Ruang Tamu: Z in [+1.95, +3.55] (1.6m)
  { id: 'part_west_1', minX: -3.32, maxX: -3.08, minZ: -6.5, maxZ: -6.15, kind: 'wall' },
  { id: 'part_west_2', minX: -3.32, maxX: -3.08, minZ: -4.75, maxZ: -4.05, kind: 'wall' },
  { id: 'part_west_3', minX: -3.32, maxX: -3.08, minZ: -2.55, maxZ: -1.25, kind: 'wall' },
  { id: 'part_west_4', minX: -3.32, maxX: -3.08, minZ: 0.35, maxZ: 1.95, kind: 'wall' },
  { id: 'part_west_5', minX: -3.32, maxX: -3.08, minZ: 3.55, maxZ: 5.5, kind: 'wall' },

  // West Wing Room Dividers (Kamar Utama | Kamar Anak 1 | Kamar Anak 2)
  { id: 'part_ku_ka1', minX: -7.0, maxX: -3.2, minZ: -2.62, maxZ: -2.38, kind: 'wall' },
  { id: 'part_ka1_ka2', minX: -7.0, maxX: -3.2, minZ: 1.38, maxZ: 1.62, kind: 'wall' },

  // Bathrooms Core (KM 1 en-suite X:-3.2..-1.0, KM 2 shared X:-1.0..+1.2, Z:-6.5..-4.4)
  { id: 'part_km1_km2', minX: -1.12, maxX: -0.88, minZ: -6.5, maxZ: -4.4, kind: 'wall' },
  { id: 'part_km2_dapur', minX: 1.08, maxX: 1.32, minZ: -6.5, maxZ: -4.3, kind: 'wall' },
  // KM1 solid south wall + KM2 doorway X in [-0.7, +0.85] (1.55m wide)
  { id: 'part_km_s1', minX: -3.2, maxX: -0.7, minZ: -4.52, maxZ: -4.28, kind: 'wall' },
  { id: 'part_km_s2', minX: 0.85, maxX: 1.32, minZ: -4.52, maxZ: -4.28, kind: 'wall' },

  // Decorative Low Wooden Screen separating Ruang Tamu & Ruang Makan (keeps clear walkways on both sides)
  { id: 'screen_tamu_makan', minX: 3.0, maxX: 5.4, minZ: 1.38, maxZ: 1.62, kind: 'furniture' },

  // Key furniture colliders aligned 1:1 with visible 3D furniture across all 9 rooms
  { id: 'bed_utama', minX: -6.75, maxX: -4.45, minZ: -6.25, maxZ: -4.25, kind: 'furniture' },
  { id: 'wardrobe_utama', minX: -6.75, maxX: -5.95, minZ: -3.95, maxZ: -2.68, kind: 'furniture' },
  { id: 'km1_fixtures', minX: -2.85, maxX: -1.15, minZ: -6.35, maxZ: -5.85, kind: 'furniture' },
  { id: 'km2_fixtures', minX: -0.82, maxX: 1.02, minZ: -6.35, maxZ: -5.55, kind: 'furniture' },

  { id: 'bed_anak_1', minX: -6.75, maxX: -4.85, minZ: -2.25, maxZ: -0.45, kind: 'furniture' },
  { id: 'bookshelf_anak_1', minX: -6.75, maxX: -5.95, minZ: 0.1, maxZ: 1.28, kind: 'furniture' },
  { id: 'desk_anak_1', minX: -5.65, maxX: -4.15, minZ: 0.62, maxZ: 1.32, kind: 'furniture' },

  { id: 'bed_anak_2', minX: -6.75, maxX: -4.95, minZ: 1.75, maxZ: 3.55, kind: 'furniture' },
  { id: 'study_desk_anak', minX: -6.7, maxX: -4.85, minZ: 4.25, maxZ: 5.25, kind: 'furniture', crouchPassable: true },
  { id: 'wardrobe_anak_2', minX: -4.4, maxX: -3.45, minZ: 4.55, maxZ: 5.28, kind: 'furniture' },

  { id: 'kitchen_fridge_laundry', minX: 1.45, maxX: 3.05, minZ: -6.28, maxZ: -5.52, kind: 'furniture' },
  { id: 'kitchen_counter_n', minX: 3.15, maxX: 6.78, minZ: -6.28, maxZ: -5.45, kind: 'furniture' },
  { id: 'kitchen_counter_e', minX: 6.02, maxX: 6.78, minZ: -5.45, maxZ: -2.95, kind: 'furniture' },

  { id: 'sofa_keluarga', minX: -1.45, maxX: 0.65, minZ: -2.45, maxZ: -1.55, kind: 'furniture' },
  { id: 'coffee_keluarga', minX: -1.0, maxX: 0.2, minZ: -1.15, maxZ: -0.45, kind: 'furniture' },
  { id: 'tv_keluarga', minX: -1.15, maxX: 0.45, minZ: 0.35, maxZ: 0.98, kind: 'furniture' },
  { id: 'console_keluarga', minX: -2.26, maxX: -1.1, minZ: -4.26, maxZ: -3.74, kind: 'furniture' },
  { id: 'side_table_hall', minX: -3.06, maxX: -2.46, minZ: 1.24, maxZ: 1.72, kind: 'furniture' },

  { id: 'dining_table', minX: 3.3, maxX: 5.3, minZ: -1.35, maxZ: 0.35, kind: 'furniture', crouchPassable: true },
  { id: 'dining_sideboard', minX: 6.1, maxX: 6.85, minZ: -1.8, maxZ: 0.6, kind: 'furniture' },

  { id: 'sofa_tamu', minX: 5.3, maxX: 6.75, minZ: 2.2, maxZ: 4.8, kind: 'furniture' },
  { id: 'coffee_tamu', minX: 3.6, maxX: 4.8, minZ: 3.0, maxZ: 4.1, kind: 'furniture' },
  { id: 'tv_console', minX: 2.15, maxX: 3.65, minZ: 4.55, maxZ: 5.22, kind: 'furniture' },
];

export interface HouseShelterSpot {
  id: string;
  label: string;
  x: number;
  z: number;
  radius: number;
}

export const HOUSE_SHELTER_SPOTS: readonly HouseShelterSpot[] = [
  { id: 'shelter_dining', label: 'Kolong Meja Makan Kokoh', x: 4.3, z: -0.5, radius: 1.55 },
  { id: 'shelter_desk_anak', label: 'Kolong Meja Belajar Anak 2', x: -5.75, z: 4.75, radius: 1.3 },
  { id: 'shelter_bed_side', label: 'Sisi Aman Ranjang Kamar Utama', x: -3.9, z: -5.2, radius: 1.25 },
];

export interface HouseTaskDef {
  id: 'gas_valve' | 'mcb_panel' | 'tas_siaga';
  label: string;
  roomLabel: string;
  x: number;
  z: number;
  holdDurationSec: number;
}

export const HOUSE_TASKS: readonly HouseTaskDef[] = [
  {
    id: 'gas_valve',
    label: 'Tutup Regulator Gas LPG',
    roomLabel: 'Dapur',
    x: 5.45,
    z: -4.65,
    holdDurationSec: 1.2,
  },
  {
    id: 'mcb_panel',
    label: 'Matikan MCB Listrik Rumah',
    roomLabel: 'Ruang Tamu',
    x: -2.65,
    z: 4.45,
    holdDurationSec: 1.1,
  },
  {
    id: 'tas_siaga',
    label: 'Ambil Tas Siaga Bencana',
    roomLabel: 'Dekat Pintu Depan',
    x: TAS_SIAGA_POS.x,
    z: TAS_SIAGA_POS.z,
    holdDurationSec: 0.85,
  },
];

export type HouseObstacleKind = 'jump' | 'crouch' | 'danger';

export interface HouseObstacleDef {
  id: string;
  label: string;
  kind: HouseObstacleKind;
  x: number;
  z: number;
  w: number;
  d: number;
  /** Cleared by turning off MCB (for low sagging live wires) */
  clearedByMcb?: boolean;
  /** Minimum earthquake magnitude required for this obstacle to appear */
  minMagnitude: number;
}

/**
 * Post-quake indoor obstacles (appear only once shaking begins, scaled by magnitude:
 * M 6.0 -> 2 light hazards, M 7.4 -> 3, M 8.2 -> 4 (+ live dangling cable), M 9.1 -> all 5).
 */
export const HOUSE_OBSTACLES: readonly HouseObstacleDef[] = [
  {
    id: 'obs_glass_tamu',
    label: 'Pecahan Kaca Meja TV',
    kind: 'danger',
    x: 3.35,
    z: 4.15,
    w: 1.1,
    d: 0.72,
    minMagnitude: 6.0,
  },
  {
    id: 'obs_shelf_anak',
    label: 'Balok Rak Jatuh (Lompat [Space])',
    kind: 'jump',
    x: -2.15,
    z: 2.85,
    w: 0.6,
    d: 0.94,
    minMagnitude: 6.0,
  },
  {
    id: 'obs_debris_kitchen',
    label: 'Puing Papan Dapur (Lompat [Space])',
    kind: 'jump',
    x: 4.2,
    z: -2.35,
    w: 1.75,
    d: 0.62,
    minMagnitude: 7.4,
  },
  {
    id: 'obs_wire_hall',
    label: 'Kabel Listrik Menjuntai (Merunduk [C])',
    kind: 'crouch',
    x: 0.5,
    z: 4.85,
    w: 1.9,
    d: 0.55,
    clearedByMcb: true,
    minMagnitude: 8.2,
  },
  {
    id: 'obs_glass_utama',
    label: 'Pecahan Cermin Lorong',
    kind: 'danger',
    x: -2.4,
    z: -1.65,
    w: 1.1,
    d: 0.85,
    minMagnitude: 9.1,
  },
];

export function getActiveHouseObstacles(magnitude: number): HouseObstacleDef[] {
  return HOUSE_OBSTACLES.filter((o) => magnitude >= o.minMagnitude);
}

export function isHouseStoveFireActive(magnitude: number): boolean {
  return magnitude >= 7.4;
}

export function getHouseTaskHoldScale(magnitude: number): number {
  if (magnitude >= 8.7) return 1.18;
  if (magnitude >= 7.8) return 1.02;
  if (magnitude >= 6.7) return 0.88;
  return 0.74;
}

export interface HouseMedkitDef {
  id: string;
  label: string;
  x: number;
  z: number;
  minMagnitude: number;
}

export const HOUSE_MEDKITS: readonly HouseMedkitDef[] = [
  { id: 'house_med_hall', label: 'Kotak P3K Lorong', x: 0.1, z: -3.55, minMagnitude: 6.0 },
  { id: 'house_med_terrace', label: 'Kotak P3K Teras', x: -2.8, z: 6.6, minMagnitude: 7.4 },
];

export const HOUSE_EXTINGUISHER_POS = { x: 2.7, z: -2.9 } as const;
export const HOUSE_STOVE_FIRE_POS = { x: 4.2, z: -5.85 } as const;

export interface HouseFamilyNpcDef {
  id: 'istri' | 'kakek' | 'nenek' | 'anak';
  name: string;
  roleLabel: string;
  modelUrl: string;
  roomLabel: string;
  spawnX: number;
  spawnZ: number;
  speedMul: number; // Kakek/Nenek need steady escorted pacing
  priority: number;
}

export const HOUSE_FAMILY_NPCS: readonly HouseFamilyNpcDef[] = [
  {
    id: 'istri',
    name: 'Ibu / Istri',
    roleLabel: 'Ibu di Dapur',
    modelUrl: '/assets/rocketbox/Female_Adult_01.low.glb',
    roomLabel: 'Dapur',
    spawnX: 4.5,
    spawnZ: -3.6,
    speedMul: 0.96,
    priority: 1,
  },
  {
    id: 'kakek',
    name: 'Kakek',
    roleLabel: 'Kakek di Ruang Tamu',
    modelUrl: '/assets/rocketbox/Male_Adult_03.low.glb',
    roomLabel: 'Ruang Tamu',
    spawnX: 2.8,
    spawnZ: 3.3,
    speedMul: 0.68,
    priority: 2,
  },
  {
    id: 'nenek',
    name: 'Nenek',
    roleLabel: 'Nenek di Kamar Utama',
    modelUrl: '/assets/rocketbox/Female_Adult_02.low.glb',
    roomLabel: 'Kamar Utama',
    spawnX: -4.0,
    spawnZ: -3.4,
    speedMul: 0.66,
    priority: 3,
  },
  {
    id: 'anak',
    name: 'Adik / Anak',
    roleLabel: 'Anak di Kamar Anak 2',
    modelUrl: '/assets/rocketbox/Female_Child_01.low.glb',
    roomLabel: 'Kamar Anak 2',
    spawnX: -4.2,
    spawnZ: 2.7,
    speedMul: 0.92,
    priority: 4,
  },
];

export interface HouseQuizQuestion extends FloorQuizQuestion {
  id: string;
}

export const HOUSE_QUIZ_BANK: readonly HouseQuizQuestion[] = [
  {
    id: 'house_quiz_lpg',
    floor: 'floor3',
    title: 'Kuis Dapur & Gas',
    question: 'Tercium bau gas di dekat kompor setelah gempa mereda. Langkah paling aman?',
    options: [
      'Menyalakan sakelar lampu dapur',
      'Tutup regulator LPG, jauhkan api/listrik, buka ventilasi',
      'Menyalakan kompor untuk mengecek aliran gas',
    ],
    correctIndex: 1,
    explanation: 'Percikan listrik atau api bisa menyulut gas LPG. Tutup regulator dan buka ventilasi.',
  },
  {
    id: 'house_quiz_elderly',
    floor: 'floor2',
    title: 'Kuis Evakuasi Keluarga',
    question: 'Cara tepat mengevakuasi lansia keluar rumah setelah gempa:',
    options: [
      'Lari duluan ke halaman dan biarkan menyusul sendiri',
      'Dampingi perlahan, hindari kaca, matikan MCB bila aman',
      'Minta menunggu di depan lemari besar',
    ],
    correctIndex: 1,
    explanation: 'Dampingi lansia secara langsung dan pastikan jalur bebas pecahan kaca.',
  },
  {
    id: 'house_quiz_tas',
    floor: 'floor1',
    title: 'Kuis Tas Siaga',
    question: 'Mengapa Tas Siaga diletakkan dekat pintu keluar?',
    options: [
      'Mudah diraih cepat saat keluar tanpa kembali ke kamar',
      'Mudah dibongkar tiap malam untuk mainan',
      'Agar lemari dapur tidak penuh',
    ],
    correctIndex: 0,
    explanation: 'Tas Siaga dekat pintu bisa langsung dibawa saat keluar rumah.',
  },
];

export const HOUSE_QUIZ_VARIANTS: Readonly<Record<string, readonly HouseQuizQuestion[]>> = {
  house_quiz_lpg: [
    HOUSE_QUIZ_BANK[0],
    {
      id: 'house_quiz_lpg',
      floor: 'floor3',
      title: 'Kuis Dapur & Api',
      question: 'Jika muncul percikan api kecil di dekat kompor pascagempa, langkah paling tepat adalah?',
      options: [
        'Tutup katup gas terlebih dahulu lalu padamkan dengan APAR atau kain basah',
        'Biarkan api menyala sambil menutup semua jendela dapur',
        'Semprotkan parfum atau pengharum ruangan ke arah api',
      ],
      correctIndex: 0,
      explanation: 'Memutus suplai gas LPG dan memakai APAR menghentikan api sebelum membesar.',
    },
  ],
  house_quiz_elderly: [
    HOUSE_QUIZ_BANK[1],
    {
      id: 'house_quiz_elderly',
      floor: 'floor2',
      title: 'Kuis Listrik & Keluarga',
      question: 'Mengapa panel MCB rumah dianjurkan dimatikan sebelum keluar bila jalur aman?',
      options: [
        'Mencegah korsleting dan kebakaran dari kabel rusak saat rumah ditinggal',
        'Supaya jam dinding rumah berhenti berputar',
        'Agar pintu depan otomatis terbuka sendiri',
      ],
      correctIndex: 0,
      explanation: 'Kabel terkelupas akibat guncangan bisa memicu kebakaran jika listrik tetap menyala.',
    },
  ],
  house_quiz_tas: [
    HOUSE_QUIZ_BANK[2],
    {
      id: 'house_quiz_tas',
      floor: 'floor1',
      title: 'Kuis Isi Tas Siaga',
      question: 'Barang wajib mana yang harus diprioritaskan di dalam Tas Siaga Keluarga?',
      options: [
        'Air minum, kotak P3K, senter, peluit, obat rutin, dan dokumen penting',
        'Konsol game, hiasan meja, dan pajangan keramik',
        'Peralatan masak berat dan tumpukan majalah lama',
      ],
      correctIndex: 0,
      explanation: 'Prioritaskan kebutuhan bertahan hidup 72 jam pertama dan dokumen identitas keluarga.',
    },
  ],
};

export function pickHouseQuiz(
  quizId: string,
  rng: () => number = Math.random,
): HouseQuizQuestion | null {
  const pool = HOUSE_QUIZ_VARIANTS[quizId];
  if (pool && pool.length > 0) {
    return pool[Math.floor(rng() * pool.length) % pool.length];
  }
  return HOUSE_QUIZ_BANK.find((q) => q.id === quizId) ?? null;
}

export function getHouseSolidObstacleColliders(
  magnitude: number,
  obstaclesActive: boolean,
  allowJumpOver = false,
  dynamicBoxes: readonly { id: string; minX: number; maxX: number; minZ: number; maxZ: number }[] = [],
): HouseColliderBox[] {
  const out: HouseColliderBox[] = [];
  if (obstaclesActive) {
    for (const obs of getActiveHouseObstacles(magnitude)) {
      if (obs.kind === 'jump' && !allowJumpOver) {
        out.push({
          id: obs.id,
          minX: obs.x - obs.w * 0.44,
          maxX: obs.x + obs.w * 0.44,
          minZ: obs.z - obs.d * 0.44,
          maxZ: obs.z + obs.d * 0.44,
          kind: 'furniture',
        });
      }
    }
  }
  for (const box of dynamicBoxes) {
    out.push({
      id: box.id,
      minX: box.minX,
      maxX: box.maxX,
      minZ: box.minZ,
      maxZ: box.maxZ,
      kind: 'wall',
    });
  }
  return out;
}

function resolveCircleBoxHouse(
  nx: number,
  nz: number,
  radius: number,
  c: HouseColliderBox,
): { x: number; z: number; hit: boolean } {
  const cx = Math.max(c.minX, Math.min(c.maxX, nx));
  const cz = Math.max(c.minZ, Math.min(c.maxZ, nz));
  const dx = nx - cx;
  const dz = nz - cz;
  const d2 = dx * dx + dz * dz;
  if (d2 >= radius * radius) {
    return { x: nx, z: nz, hit: false };
  }
  if (d2 > 1e-6) {
    const d = Math.sqrt(d2);
    const push = radius - d + 0.002;
    return { x: nx + (dx / d) * push, z: nz + (dz / d) * push, hit: true };
  }
  // Center is strictly inside collider: eject to nearest face
  const dLeft = Math.abs(nx - c.minX);
  const dRight = Math.abs(c.maxX - nx);
  const dTop = Math.abs(nz - c.minZ);
  const dBottom = Math.abs(c.maxZ - nz);
  const m = Math.min(dLeft, dRight, dTop, dBottom);
  if (m === dLeft) return { x: c.minX - radius - 0.002, z: nz, hit: true };
  if (m === dRight) return { x: c.maxX + radius + 0.002, z: nz, hit: true };
  if (m === dTop) return { x: nx, z: c.minZ - radius - 0.002, hit: true };
  return { x: nx, z: c.maxZ + radius + 0.002, hit: true };
}

export function resolveHouseCollision(
  x: number,
  z: number,
  radius = 0.34,
  isCrouching = false,
  extraColliders: readonly HouseColliderBox[] = [],
): { x: number; z: number } {
  const minBX = HOUSE_WORLD.bounds.minX + radius;
  const maxBX = HOUSE_WORLD.bounds.maxX - radius;
  const minBZ = HOUSE_WORLD.bounds.minZ + radius;
  const maxBZ = HOUSE_WORLD.bounds.maxZ - radius;
  let nx = Math.max(minBX, Math.min(maxBX, x));
  let nz = Math.max(minBZ, Math.min(maxBZ, z));

  const overlapsAnyHouseBox = (cx: number, cz: number): boolean => {
    const rSq = radius * radius - 1e-6;
    const check = (list: readonly HouseColliderBox[]): boolean => {
      for (const box of list) {
        if (isCrouching && box.crouchPassable) continue;
        const bx = Math.max(box.minX, Math.min(box.maxX, cx));
        const bz = Math.max(box.minZ, Math.min(box.maxZ, cz));
        const dxB = cx - bx;
        const dzB = cz - bz;
        if (dxB * dxB + dzB * dzB < rSq) return true;
      }
      return false;
    };
    return check(HOUSE_COLLIDERS) || check(extraColliders);
  };

  const resolveList = (list: readonly HouseColliderBox[]): boolean => {
    let hitAny = false;
    for (const c of list) {
      if (isCrouching && c.crouchPassable) continue;
      const cx = Math.max(c.minX, Math.min(c.maxX, nx));
      const cz = Math.max(c.minZ, Math.min(c.maxZ, nz));
      const dx = nx - cx;
      const dz = nz - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= radius * radius) continue;
      hitAny = true;
      if (d2 > 1e-6) {
        const res = resolveCircleBoxHouse(nx, nz, radius, c);
        nx = res.x;
        nz = res.z;
      } else {
        // Strictly inside collider: try 4 faces + 4 corners and prefer one clear of other boxes
        const cands: Array<{ x: number; z: number; dist: number }> = [
          { x: c.minX - radius - 0.002, z: nz, dist: Math.abs(nx - (c.minX - radius)) },
          { x: c.maxX + radius + 0.002, z: nz, dist: Math.abs((c.maxX + radius) - nx) },
          { x: nx, z: c.minZ - radius - 0.002, dist: Math.abs(nz - (c.minZ - radius)) },
          { x: nx, z: c.maxZ + radius + 0.002, dist: Math.abs((c.maxZ + radius) - nz) },
          { x: c.minX - radius - 0.002, z: c.maxZ + radius + 0.002, dist: Math.hypot(nx - (c.minX - radius), nz - (c.maxZ + radius)) },
          { x: c.minX - radius - 0.002, z: c.minZ - radius - 0.002, dist: Math.hypot(nx - (c.minX - radius), nz - (c.minZ - radius)) },
          { x: c.maxX + radius + 0.002, z: c.maxZ + radius + 0.002, dist: Math.hypot(nx - (c.maxX + radius), nz - (c.maxZ + radius)) },
          { x: c.maxX + radius + 0.002, z: c.minZ - radius - 0.002, dist: Math.hypot(nx - (c.maxX + radius), nz - (c.minZ - radius)) },
        ].sort((a, b) => a.dist - b.dist);
        let picked = cands[0];
        for (const cand of cands) {
          const clampedX = Math.max(minBX, Math.min(maxBX, cand.x));
          const clampedZ = Math.max(minBZ, Math.min(maxBZ, cand.z));
          if (!overlapsAnyHouseBox(clampedX, clampedZ)) {
            picked = { x: clampedX, z: clampedZ, dist: cand.dist };
            break;
          }
        }
        nx = picked.x;
        nz = picked.z;
      }
    }
    return hitAny;
  };

  for (let pass = 0; pass < 6; pass++) {
    const h1 = resolveList(HOUSE_COLLIDERS);
    const h2 = resolveList(extraColliders);
    nx = Math.max(minBX, Math.min(maxBX, nx));
    nz = Math.max(minBZ, Math.min(maxBZ, nz));
    if (!h1 && !h2) break;
  }

  return { x: nx, z: nz };
}

/**
 * Swept movement helper for House mode that prevents tunneling through thin 0.24m interior walls.
 */
export function stepHousePosition(
  prevX: number,
  prevZ: number,
  nextX: number,
  nextZ: number,
  radius = 0.34,
  isCrouching = false,
  extraColliders: readonly HouseColliderBox[] = [],
): { x: number; z: number } {
  const totalDist = Math.hypot(nextX - prevX, nextZ - prevZ);
  const maxSub = Math.max(0.08, radius * 0.35);
  if (totalDist <= maxSub || totalDist <= 1e-6) {
    return resolveHouseCollision(nextX, nextZ, radius, isCrouching, extraColliders);
  }
  const steps = Math.min(20, Math.ceil(totalDist / maxSub));
  const stepX = (nextX - prevX) / steps;
  const stepZ = (nextZ - prevZ) / steps;
  let cx = prevX;
  let cz = prevZ;
  for (let i = 0; i < steps; i++) {
    const r = resolveHouseCollision(cx + stepX, cz + stepZ, radius, isCrouching, extraColliders);
    const moved = Math.hypot(r.x - cx, r.z - cz);
    cx = r.x;
    cz = r.z;
    if (moved < 1e-4) break;
  }
  return { x: cx, z: cz };
}

/**
 * Tangent wall-sliding steering step for House family NPCs so they smoothly bypass corners,
 * fallen shelves, and dynamic roof beams instead of pinning against obstacles.
 */
export function steerHouseNpcStep(
  x: number,
  z: number,
  targetX: number,
  targetZ: number,
  stepDist: number,
  radius: number,
  extraColliders: readonly HouseColliderBox[] = [],
  steerBias: 1 | -1 = 1,
): { x: number; z: number; movedDist: number; steerX: number; steerZ: number; steerBias: 1 | -1 } {
  const dx = targetX - x;
  const dz = targetZ - z;
  const dist = Math.hypot(dx, dz);
  if (dist < 1e-4 || stepDist <= 1e-5) {
    return { x, z, movedDist: 0, steerX: 0, steerZ: 0, steerBias };
  }
  const step = Math.min(dist, stepDist);
  const dirX = dx / dist;
  const dirZ = dz / dist;

  let best = stepHousePosition(x, z, x + dirX * step, z + dirZ * step, radius, false, extraColliders);
  let bestMoved = Math.hypot(best.x - x, best.z - z);
  let bestSteerX = dirX;
  let bestSteerZ = dirZ;
  let bestBias: 1 | -1 = steerBias;

  if (bestMoved < step * 0.4) {
    const magAngles = [0.52, 1.05, 1.57, 2.09, 2.62]; // 30°, 60°, 90°, 120°, 150° (U-pocket back-out)
    let bestScore = bestMoved;
    for (const mag of magAngles) {
      const obtusePenalty = mag > 1.7 ? -0.15 * step : 0;
      for (const side of [steerBias, -steerBias] as Array<1 | -1>) {
        const ang = mag * side;
        const ca = Math.cos(ang);
        const sa = Math.sin(ang);
        const tx = dirX * ca - dirZ * sa;
        const tz = dirX * sa + dirZ * ca;
        const cand = stepHousePosition(x, z, x + tx * step, z + tz * step, radius, false, extraColliders);
        const cd = Math.hypot(cand.x - x, cand.z - z);
        const gain = (cand.x - x) * dirX + (cand.z - z) * dirZ;
        const score = cd + Math.max(0, gain) * 0.6 + (side === steerBias ? 0.03 * step : 0) + obtusePenalty;
        if (cd > step * 0.18 && score > bestScore) {
          bestScore = score;
          best = cand;
          bestMoved = cd;
          bestSteerX = tx;
          bestSteerZ = tz;
          bestBias = side;
        }
      }
    }
    if (bestMoved < step * 0.12) {
      bestBias = steerBias === 1 ? -1 : 1;
    }
  }

  return {
    x: best.x,
    z: best.z,
    movedDist: bestMoved,
    steerX: bestSteerX,
    steerZ: bestSteerZ,
    steerBias: bestBias,
  };
}

export function getHouseRoomAt(x: number, z: number): HouseRoomDef {
  for (const room of HOUSE_ROOMS) {
    if (
      Math.abs(x - room.x) <= room.w * 0.5 &&
      Math.abs(z - room.z) <= room.d * 0.5
    ) {
      return room;
    }
  }
  return z >= 8.1 ? HOUSE_ROOMS[HOUSE_ROOMS.length - 1] : HOUSE_ROOMS[8];
}

export function isInsideHouseShelter(x: number, z: number): HouseShelterSpot | null {
  for (const spot of HOUSE_SHELTER_SPOTS) {
    if (Math.hypot(x - spot.x, z - spot.z) <= spot.radius) {
      return spot;
    }
  }
  return null;
}

export function evaluateHousePhaseState(params: {
  elapsedSec: number;
  isAtAssembly: boolean;
  allFamilySafe: boolean;
  prepDone?: boolean;
  quakeStartSec?: number;
  targetMagnitude?: number;
}): {
  phase: HousePhase;
  phaseLabel: string;
  magnitude: number;
  quakeIntensity: number;
  prepTimeRemaining: number | null;
  aftershockWarningSec: number | null;
  aftershockExpectedMag: number | null;
} {
  const { elapsedSec, isAtAssembly, allFamilySafe } = params;
  const prepDone = params.prepDone ?? true;
  const quakeStartSec = params.quakeStartSec ?? 0;
  const baseMag = params.targetMagnitude ?? 6.4;
  // Normalize severity cleanly across M 6.0 .. M 9.1
  const severity = Math.max(0.4, Math.min(1.0, (baseMag - 4.8) / 4.3));
  const shakeDurationSec = 10 + Math.round(severity * 10); // 14..20s
  const quakeEndSec = 5.0 + shakeDurationSec;
  const aftershockStartSec = quakeEndSec + 25.0;
  const aftershockEndSec = aftershockStartSec + 7.0 + Math.round(severity * 4);
  const aftershockMag = Number(Math.max(4.5, baseMag - 1.3).toFixed(1));
  const aftershockWarnLeadSec = 4.5;

  if (isAtAssembly && allFamilySafe && prepDone) {
    return {
      phase: 'resolved',
      phaseLabel: 'Keluarga Selamat',
      magnitude: 0,
      quakeIntensity: 0,
      prepTimeRemaining: null,
      aftershockWarningSec: null,
      aftershockExpectedMag: null,
    };
  }
  if (!prepDone && elapsedSec < HOUSE_PREP_DURATION_SEC) {
    return {
      phase: 'prep_bag',
      phaseLabel: 'Rakit Tas Siaga!',
      magnitude: 0,
      quakeIntensity: 0,
      prepTimeRemaining: Math.max(0, HOUSE_PREP_DURATION_SEC - elapsedSec),
      aftershockWarningSec: null,
      aftershockExpectedMag: null,
    };
  }

  const sinceQuake = Math.max(0, elapsedSec - quakeStartSec);
  if (sinceQuake < 5.0) {
    return {
      phase: 'calm',
      phaseLabel: 'Siaga Rumah',
      magnitude: 0,
      quakeIntensity: 0,
      prepTimeRemaining: null,
      aftershockWarningSec: null,
      aftershockExpectedMag: null,
    };
  }
  if (sinceQuake < quakeEndSec) {
    const t = (sinceQuake - 5.0) / shakeDurationSec;
    const intensity = Math.sin(t * Math.PI) * (0.65 + severity * 0.45);
    return {
      phase: 'shaking',
      phaseLabel: 'Guncangan Utama!',
      magnitude: baseMag,
      quakeIntensity: Math.max(0.22, Math.min(1.0, intensity)),
      prepTimeRemaining: null,
      aftershockWarningSec: null,
      aftershockExpectedMag: null,
    };
  }
  // Brief aftershock window if player is still inside
  if (sinceQuake >= aftershockStartSec && sinceQuake <= aftershockEndSec && !isAtAssembly) {
    return {
      phase: 'aftershock',
      phaseLabel: 'Gempa Susulan!',
      magnitude: aftershockMag,
      quakeIntensity: Math.min(0.85, 0.36 + severity * 0.42),
      prepTimeRemaining: null,
      aftershockWarningSec: null,
      aftershockExpectedMag: null,
    };
  }
  const warningActive =
    !isAtAssembly &&
    sinceQuake >= aftershockStartSec - aftershockWarnLeadSec &&
    sinceQuake < aftershockStartSec;
  return {
    phase: 'evacuation',
    phaseLabel: 'Evakuasi Keluarga',
    magnitude: Number(Math.max(0.4, severity * 0.8).toFixed(1)),
    quakeIntensity: 0,
    prepTimeRemaining: null,
    aftershockWarningSec: warningActive
      ? Math.max(0, Number((aftershockStartSec - sinceQuake).toFixed(2)))
      : null,
    aftershockExpectedMag: warningActive ? aftershockMag : null,
  };
}

export function buildHouseObjectives(params: {
  phase: HousePhase;
  packedCount?: number;
  dropCoverHeld: boolean;
  gasClosed: boolean;
  mcbTripped: boolean;
  bagPicked: boolean;
  familyJoined: number;
  familyTotal: number;
  familyInYard: number;
  playerInYard: boolean;
  isTouchMode?: boolean;
}): ObjectiveStep[] {
  const allTasksDone = params.gasClosed && params.mcbTripped && params.bagPicked;
  const allFamilyJoined = params.familyJoined >= params.familyTotal;
  const allSafeInYard = params.playerInYard && params.familyInYard >= params.familyTotal;
  const isPrep = params.phase === 'prep_bag';
  const packedCount = params.packedCount ?? EMERGENCY_BAG_MAX_SLOTS;

  const shelterDone = params.dropCoverHeld;
  const steps: ObjectiveStep[] = [];

  if (params.packedCount !== undefined) {
    steps.push({
      id: 'house_prep_bag',
      label: `Masukkan 6 barang ke Tas Siaga (${packedCount}/${EMERGENCY_BAG_MAX_SLOTS})`,
      status: isPrep ? 'active' : 'done',
    });
  }

  steps.push(
    {
      id: 'house_shelter',
      label: params.isTouchMode
        ? 'Berlindung di kolong meja saat guncangan'
        : 'Berlindung di kolong meja saat guncangan [C+E]',
      status: shelterDone
        ? 'done'
        : params.phase === 'shaking' || params.phase === 'calm'
          ? 'active'
          : 'pending',
    },
    {
      id: 'house_mitigation',
      label: `Matikan Gas LPG, MCB & Ambil Tas Siaga (${Number(params.gasClosed) + Number(params.mcbTripped) + Number(params.bagPicked)}/3)`,
      status: allTasksDone
        ? 'done'
        : params.phase !== 'prep_bag' && params.phase !== 'calm' && params.phase !== 'shaking'
          ? 'active'
          : 'pending',
    },
    {
      id: 'house_family',
      label: `Ajak seluruh keluarga keluar (${params.familyJoined}/${params.familyTotal})`,
      status: allFamilyJoined
        ? 'done'
        : allTasksDone || params.phase === 'evacuation'
          ? 'active'
          : 'pending',
    },
    {
      id: 'house_yard',
      label: `Berkumpul bersama di Titik Kumpul Halaman (${params.familyInYard}/${params.familyTotal})`,
      status: allSafeInYard
        ? 'done'
        : allFamilyJoined
          ? 'active'
          : 'pending',
    },
  );

  return steps;
}

export function buildHouseCompassMarkers(params: {
  playerX: number;
  playerZ: number;
  camYaw: number;
  phase: HousePhase;
  dropCoverHeld: boolean;
  gasClosed: boolean;
  mcbTripped: boolean;
  bagPicked: boolean;
  carriedItemId?: string | null;
  packedItemIds?: readonly string[];
  pendingFamily: Array<{ id: string; name: string; x: number; z: number }>;
}): { headingDeg: number; markers: CompassMarker[] } {
  const headingDeg = computeCompassHeadingDeg(params.camYaw);
  const wrapAngle = (targetX: number, targetZ: number) => {
    const dx = targetX - params.playerX;
    const dz = targetZ - params.playerZ;
    const worldAngle = (Math.atan2(dx, -dz) * 180) / Math.PI;
    const normWorld = ((worldAngle % 360) + 360) % 360;
    const rel = ((normWorld - headingDeg + 540) % 360) - 180;
    return { bearingDeg: normWorld, rel, dist: Math.round(Math.hypot(dx, dz)) };
  };

  const markers: CompassMarker[] = [];
  if (params.phase === 'prep_bag') {
    const bagW = wrapAngle(TAS_SIAGA_POS.x, TAS_SIAGA_POS.z);
    if (params.carriedItemId) {
      markers.push({
        id: 'tas_siaga_drop',
        label: 'Tas Siaga',
        kind: 'task',
        bearingDeg: bagW.bearingDeg,
        distanceM: bagW.dist,
        relativeAngleDeg: bagW.rel,
        isPrimary: true,
      });
    } else {
      const packed = new Set(params.packedItemIds ?? []);
      if (packed.size < EMERGENCY_BAG_MAX_SLOTS) {
        const available = EMERGENCY_BAG_ITEMS.filter((it) => !packed.has(it.id));
        const sorted = available
          .map((it) => ({ it, w: wrapAngle(it.pickupPos.x, it.pickupPos.z) }))
          .sort((a, b) => a.w.dist - b.w.dist)
          .slice(0, 4);
        for (const entry of sorted) {
          markers.push({
            id: `item_${entry.it.id}`,
            label: entry.it.label.split(' ')[0],
            kind: 'task',
            bearingDeg: entry.w.bearingDeg,
            distanceM: entry.w.dist,
            relativeAngleDeg: entry.w.rel,
            isPrimary: false,
          });
        }
      }
      markers.push({
        id: 'tas_siaga_drop',
        label: 'Tas Siaga',
        kind: 'exit',
        bearingDeg: bagW.bearingDeg,
        distanceM: bagW.dist,
        relativeAngleDeg: bagW.rel,
        isPrimary: packed.size >= EMERGENCY_BAG_MAX_SLOTS,
      });
    }
  } else if (params.phase === 'shaking' && !params.dropCoverHeld) {
    const s = HOUSE_SHELTER_SPOTS[0];
    const w = wrapAngle(s.x, s.z);
    markers.push({
      id: s.id,
      label: s.label,
      kind: 'shelter',
      bearingDeg: w.bearingDeg,
      distanceM: w.dist,
      relativeAngleDeg: w.rel,
      isPrimary: true,
    });
  } else {
    if (!params.gasClosed) {
      const t = HOUSE_TASKS[0];
      const w = wrapAngle(t.x, t.z);
      markers.push({
        id: t.id,
        label: 'Katup LPG',
        kind: 'task',
        bearingDeg: w.bearingDeg,
        distanceM: w.dist,
        relativeAngleDeg: w.rel,
        isPrimary: false,
      });
    }
    if (!params.mcbTripped) {
      const t = HOUSE_TASKS[1];
      const w = wrapAngle(t.x, t.z);
      markers.push({
        id: t.id,
        label: 'MCB Listrik',
        kind: 'task',
        bearingDeg: w.bearingDeg,
        distanceM: w.dist,
        relativeAngleDeg: w.rel,
        isPrimary: false,
      });
    }
    if (!params.bagPicked) {
      const t = HOUSE_TASKS[2];
      const w = wrapAngle(t.x, t.z);
      markers.push({
        id: t.id,
        label: 'Tas Siaga',
        kind: 'task',
        bearingDeg: w.bearingDeg,
        distanceM: w.dist,
        relativeAngleDeg: w.rel,
        isPrimary: false,
      });
    }
    for (const f of params.pendingFamily) {
      const w = wrapAngle(f.x, f.z);
      markers.push({
        id: `fam_${f.id}`,
        label: f.name,
        kind: 'npc',
        bearingDeg: w.bearingDeg,
        distanceM: w.dist,
        relativeAngleDeg: w.rel,
        isPrimary: false,
      });
    }
    const exitW = wrapAngle(HOUSE_WORLD.assemblyCenter.x, HOUSE_WORLD.assemblyCenter.z);
    markers.push({
      id: 'house_yard_exit',
      label: 'Titik Kumpul',
      kind: 'exit',
      bearingDeg: exitW.bearingDeg,
      distanceM: exitW.dist,
      relativeAngleDeg: exitW.rel,
      isPrimary: false,
    });
  }

  markers.sort((a, b) => a.distanceM - b.distanceM);
  if (markers.length > 0 && !markers.some((m) => m.isPrimary)) {
    markers[0].isPrimary = true;
  }

  return { headingDeg, markers };
}

export function computeHouseScore(params: {
  completed: boolean;
  healthLeft: number;
  dropCoverHeld: boolean;
  gasClosed: boolean;
  mcbTripped: boolean;
  bagPicked: boolean;
  bagEval: EmergencyBagEvaluation;
  familySaved: number;
  familyTotal: number;
  quizCorrect: number;
  quizTotal: number;
  elapsedSec: number;
}): { safetyScore: number; safetyRank: 'S' | 'A' | 'B' | 'C'; safetyGrade: string } {
  let score = 0;
  if (params.completed) score += 28;
  score += Math.round((Math.max(0, Math.min(100, params.healthLeft)) / 100) * 16);
  if (params.dropCoverHeld) score += 12;
  if (params.gasClosed) score += 10;
  if (params.mcbTripped) score += 8;
  if (params.bagPicked) {
    score += 4 + Math.round((params.bagEval.readinessScore / 100) * 8);
  }
  if (params.familyTotal > 0) {
    score += Math.round((params.familySaved / params.familyTotal) * 10);
  }
  if (params.quizTotal > 0) {
    score += Math.round((params.quizCorrect / params.quizTotal) * 4);
  } else if (params.completed) {
    score += 4;
  }
  if (params.completed && params.elapsedSec <= 125) {
    score += 4;
  }

  const safetyScore = Math.max(0, Math.min(100, score));
  const safetyRank: 'S' | 'A' | 'B' | 'C' =
    safetyScore >= 90 ? 'S' : safetyScore >= 76 ? 'A' : safetyScore >= 58 ? 'B' : 'C';
  const safetyGrade =
    safetyRank === 'S'
      ? 'Keluarga Sangat Siaga'
      : safetyRank === 'A'
        ? 'Keluarga Tanggap'
        : safetyRank === 'B'
          ? 'Cukup Siap'
          : 'Perlu Latihan Lagi';

  return { safetyScore, safetyRank, safetyGrade };
}

const BAG_STORAGE_KEY = 'sgk_emergency_bag_v1';
const HOUSE_LIGHTING_KEY = 'sgk_house_lighting_v1';

export function loadEmergencyBagSelection(): string[] {
  try {
    const raw = localStorage.getItem(BAG_STORAGE_KEY);
    if (!raw) return [...DEFAULT_EMERGENCY_BAG_IDS];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [...DEFAULT_EMERGENCY_BAG_IDS];
    }
    const evaluated = evaluateEmergencyBag(parsed.filter((x) => typeof x === 'string'));
    return evaluated.selectedIds.length > 0
      ? evaluated.selectedIds
      : [...DEFAULT_EMERGENCY_BAG_IDS];
  } catch {
    return [...DEFAULT_EMERGENCY_BAG_IDS];
  }
}

export function saveEmergencyBagSelection(ids: readonly string[]): void {
  try {
    localStorage.setItem(BAG_STORAGE_KEY, JSON.stringify(ids.slice(0, EMERGENCY_BAG_MAX_SLOTS)));
  } catch {
    // ignore storage quota errors
  }
}

export function loadHouseLighting(): HouseLightingMode {
  try {
    const raw = localStorage.getItem(HOUSE_LIGHTING_KEY);
    return raw === 'night' ? 'night' : 'day';
  } catch {
    return 'day';
  }
}

export function saveHouseLighting(mode: HouseLightingMode): void {
  try {
    localStorage.setItem(HOUSE_LIGHTING_KEY, mode);
  } catch {
    // ignore
  }
}

export type HouseZoneLessonKey = 'dapur_lpg' | 'ruang_makan_shelter' | 'panel_mcb' | 'halaman_aman';

export function getHouseZoneLesson(key: HouseZoneLessonKey): {
  title: string;
  body: string;
  tone: 'info' | 'warning' | 'safe';
} {
  switch (key) {
    case 'dapur_lpg':
      return {
        title: 'Zona Dapur & Gas LPG',
        body: 'Segera matikan kompor dan tutup regulator tabung LPG setelah guncangan mereda untuk mencegah kebocoran serta ledakan.',
        tone: 'warning',
      };
    case 'ruang_makan_shelter':
      return {
        title: 'Kolong Meja Kokoh',
        body: 'Saat gempa kuat mengguncang, terapkan Merunduk, Berlindung, dan Bertahan di kolong meja kokoh jauh dari kaca.',
        tone: 'info',
      };
    case 'panel_mcb':
      return {
        title: 'Panel Listrik MCB',
        body: 'Matikan sakelar MCB sebelum meninggalkan rumah agar tidak terjadi korsleting listrik akibat kabel rusak.',
        tone: 'warning',
      };
    case 'halaman_aman':
      return {
        title: 'Titik Kumpul Halaman Terbuka',
        body: 'Jauhi bangunan, kaca, tiang listrik, dan pohon besar. Pastikan seluruh anggota keluarga sudah berkumpul lengkap.',
        tone: 'safe',
      };
  }
}

export type HouseNavRegion =
  | 'kamar_utama'
  | 'kamar_anak_1'
  | 'kamar_anak_2'
  | 'dapur'
  | 'teras'
  | 'halaman'
  | 'central';

export function getHouseNavRegion(x: number, z: number): HouseNavRegion {
  if (z > 8.1) return 'halaman';
  if (z >= 5.5) return 'teras';
  if (x < -3.15) {
    if (z < -2.45) return 'kamar_utama';
    if (z < 1.45) return 'kamar_anak_1';
    return 'kamar_anak_2';
  }
  if (x > 1.25 && z < -2.45) return 'dapur';
  return 'central';
}

export function computeHousePathWaypoints(
  startX: number,
  startZ: number,
  targetX: number,
  targetZ: number,
): Array<{ x: number; z: number }> {
  const startReg = getHouseNavRegion(startX, startZ);
  const targetReg = getHouseNavRegion(targetX, targetZ);

  if (startReg === targetReg) {
    return [{ x: targetX, z: targetZ }];
  }

  const rawPoints: Array<{ x: number; z: number }> = [];

  // 1. Keluar dari kamar tertutup jika mulai di dalam kamar
  if (startReg === 'kamar_utama') {
    rawPoints.push({ x: -2.9, z: -3.3 });
  } else if (startReg === 'kamar_anak_1') {
    rawPoints.push({ x: -2.9, z: -0.45 });
  } else if (startReg === 'kamar_anak_2') {
    rawPoints.push({ x: -2.9, z: 2.75 });
  } else if (startReg === 'dapur') {
    rawPoints.push({ x: 2.5, z: -2.3 });
  } else if (startReg === 'halaman' && targetReg !== 'halaman' && targetReg !== 'teras') {
    rawPoints.push({ x: 0.5, z: 8.2 });
    rawPoints.push({ x: 0.5, z: 5.8 });
    rawPoints.push({ x: 0.5, z: 5.0 });
  } else if (startReg === 'teras' && targetReg !== 'teras' && targetReg !== 'halaman') {
    rawPoints.push({ x: 0.5, z: 5.8 });
    rawPoints.push({ x: 0.5, z: 5.0 });
  }

  // 2. Transisi dalam ruang ke luar (teras/halaman) bila menuju luar
  const isStartIndoor = startZ < 5.5;
  const isTargetOutdoor = targetZ >= 5.5;
  if (isStartIndoor && isTargetOutdoor) {
    rawPoints.push({ x: 0.5, z: 5.2 });
    rawPoints.push({ x: 0.5, z: 5.8 });
    if (targetZ > 8.1) {
      rawPoints.push({ x: 0.5, z: 8.2 });
    }
  }

  // 3. Masuk ke kamar tujuan jika target berada di dalam kamar tertutup
  if (targetReg === 'kamar_utama') {
    rawPoints.push({ x: -2.9, z: -3.3 });
  } else if (targetReg === 'kamar_anak_1') {
    rawPoints.push({ x: -2.9, z: -0.45 });
  } else if (targetReg === 'kamar_anak_2') {
    rawPoints.push({ x: -2.9, z: 2.75 });
  } else if (targetReg === 'dapur') {
    rawPoints.push({ x: 2.5, z: -2.3 });
  }

  // 4. Titik tujuan akhir
  rawPoints.push({ x: targetX, z: targetZ });

  // Filter titik yang terlalu dekat (< 0.35m) untuk mencegah jitter panah
  const filtered: Array<{ x: number; z: number }> = [];
  let prevX = startX;
  let prevZ = startZ;
  for (const pt of rawPoints) {
    const d = Math.hypot(pt.x - prevX, pt.z - prevZ);
    if (d >= 0.35) {
      filtered.push(pt);
      prevX = pt.x;
      prevZ = pt.z;
    }
  }
  if (
    filtered.length === 0 ||
    Math.hypot(filtered[filtered.length - 1].x - targetX, filtered[filtered.length - 1].z - targetZ) > 0.05
  ) {
    filtered.push({ x: targetX, z: targetZ });
  }

  return filtered;
}

