import type { NpcRole } from './earthquakeEngine';

export type NpcEmotion = 'panicked' | 'urgent' | 'cautious' | 'injured' | 'relieved' | 'helpful';

export type NpcDialogueTrigger =
  | 'trapped_quake'
  | 'trapped_calm'
  | 'rescued'
  | 'aftershock_duck'
  | 'smoke_hazard'
  | 'electric_hazard'
  | 'fire_hazard'
  | 'injured_slow'
  | 'stairs_reminder'
  | 'reached_safe';

export interface NpcDialogueLine {
  emotion: NpcEmotion;
  text: string;
}

export interface NpcSpeechBubbleState {
  npcId: string;
  speaker: string;
  roleLabel?: string;
  emotion: NpcEmotion;
  text: string;
  screenX: number;
  screenY: number;
  visible: boolean;
  onScreen: boolean;
  ttl: number;
}

const DIALOGUE_BANK: Record<NpcDialogueTrigger, readonly NpcDialogueLine[]> = {
  trapped_quake: [
    { emotion: 'panicked', text: 'Tolong! Lemari mau jatuh!' },
    { emotion: 'panicked', text: 'Guncangan makin keras! Ayo keluar!' },
    { emotion: 'urgent', text: 'Bahaya di sini! Pandu aku keluar!' },
    { emotion: 'panicked', text: 'Awas kaca pecah! Jangan dekat jendela!' },
  ],
  trapped_calm: [
    { emotion: 'urgent', text: 'Syukurlah! Ayo turun ke titik kumpul.' },
    { emotion: 'cautious', text: 'Tunggu, aku ikut keluar!' },
    { emotion: 'helpful', text: 'Koridor depan berantakan, hati-hati.' },
    { emotion: 'relieved', text: 'Aku sudah siap, ayo lewat jalur aman.' },
  ],
  rescued: [
    { emotion: 'relieved', text: 'Makasih! Aku ikut di belakangmu.' },
    { emotion: 'helpful', text: 'Siap ikut! Jangan naik lift ya!' },
    { emotion: 'relieved', text: 'Untung datang! Ke tangga hijau!' },
    { emotion: 'helpful', text: 'Ayo bareng, pastikan tidak ada yang tertinggal!' },
  ],
  aftershock_duck: [
    { emotion: 'panicked', text: 'Susulan! Merunduk, lindungi kepala!' },
    { emotion: 'urgent', text: 'Tahan dulu! Jangan lari saat goyang!' },
    { emotion: 'cautious', text: 'Jauhi kaca sampai guncangan reda!' },
    { emotion: 'panicked', text: 'Lindungi leher dan kepala, tunggu reda!' },
  ],
  smoke_hazard: [
    { emotion: 'cautious', text: 'Asap tebal! Membungkuk rendah!' },
    { emotion: 'urgent', text: 'Uhuk... asap pekat! Lewat bawah!' },
    { emotion: 'cautious', text: 'Tutup hidung, terus jalan keluar!' },
    { emotion: 'urgent', text: 'Udara bersih di dekat lantai, merangkak!' },
  ],
  electric_hazard: [
    { emotion: 'urgent', text: 'Awas korsleting! Jauhi logam & air!' },
    { emotion: 'panicked', text: 'Kabel memercik! Matikan panel dulu!' },
    { emotion: 'cautious', text: 'Awas kabel putus, ambil sisi aman.' },
    { emotion: 'urgent', text: 'Jangan injak genangan dekat kabel itu!' },
  ],
  fire_hazard: [
    { emotion: 'panicked', text: 'Ada api! Semprot pakai APAR!' },
    { emotion: 'urgent', text: 'Panas! Jangan sampai jalan tertutup!' },
    { emotion: 'helpful', text: 'Ambil APAR di dinding dekat sini!' },
    { emotion: 'urgent', text: 'Arahkan semprotan ke pangkal api!' },
  ],
  injured_slow: [
    { emotion: 'injured', text: 'Kakiku terkilir, jangan ditinggal...' },
    { emotion: 'injured', text: 'Lututku nyeri, beri ruang menyusul.' },
    { emotion: 'cautious', text: 'Pelan-pelan ya, aku masih bisa jalan.' },
    { emotion: 'injured', text: 'Tolong bantu perlahan ke arah tangga.' },
  ],
  stairs_reminder: [
    { emotion: 'helpful', text: 'Tangga darurat di tanda hijau!' },
    { emotion: 'cautious', text: 'Tangga licin, pegang susuran.' },
    { emotion: 'helpful', text: 'Satu baris di tangga, jangan dorong-dorongan!' },
  ],
  reached_safe: [
    { emotion: 'relieved', text: 'Akhirnya sampai titik kumpul! Lega.' },
    { emotion: 'relieved', text: 'Syukurlah semua selamat keluar!' },
    { emotion: 'helpful', text: 'Jauhi gedung, waspada susulan.' },
    { emotion: 'relieved', text: 'Lapor absen tim dulu biar lengkap semua.' },
  ],
};

const ROLE_OVERRIDES: Partial<Record<NpcRole, Partial<Record<NpcDialogueTrigger, NpcDialogueLine>>>> = {
  panicked: {
    trapped_quake: { emotion: 'panicked', text: 'Aku panik sekali! Cepat tolong!' },
    rescued: { emotion: 'relieved', text: 'Huff... jangan tinggalkan aku ya!' },
  },
  senior: {
    rescued: { emotion: 'relieved', text: 'Makasih, Nak. Aku ikut pelan-pelan.' },
    stairs_reminder: { emotion: 'cautious', text: 'Pelan di tangga ya, turun teratur.' },
  },
  injured: {
    rescued: { emotion: 'injured', text: 'Kakiku sakit, tuntun pelan ke bawah.' },
    trapped_quake: { emotion: 'injured', text: 'Susah berdiri! Bantu aku keluar!' },
  },
  technician: {
    electric_hazard: { emotion: 'helpful', text: 'Matikan MCB dan UPS sebelum lewat!' },
    rescued: { emotion: 'helpful', text: 'Siap ikut! Cek gas dan listrik aman.' },
  },
  support: {
    aftershock_duck: { emotion: 'helpful', text: 'Tenang semua! Lindungi kepala!' },
    reached_safe: { emotion: 'relieved', text: 'Bagus! Cek jumlah rekan di sini.' },
  },
};

export function pickNpcDialogue(
  trigger: NpcDialogueTrigger,
  role?: NpcRole,
  seed = 0,
): NpcDialogueLine {
  const roleLine = role ? ROLE_OVERRIDES[role]?.[trigger] : undefined;
  if (roleLine) return roleLine;

  const list = DIALOGUE_BANK[trigger];
  const idx = Math.abs(Math.floor(seed)) % list.length;
  return list[idx] ?? list[0];
}

export function shouldEmitNpcDialogue(
  nowSec: number,
  lastGlobalSec: number,
  lastNpcSec: number,
  priority: 'normal' | 'high' = 'normal',
): boolean {
  const globalCooldown = priority === 'high' ? 2.4 : 5.2;
  const npcCooldown = priority === 'high' ? 6.5 : 14.0;
  return nowSec - lastGlobalSec >= globalCooldown && nowSec - lastNpcSec >= npcCooldown;
}

export function getNpcEmotionLabel(emotion: NpcEmotion): string {
  switch (emotion) {
    case 'panicked':
      return 'Panik';
    case 'urgent':
      return 'Mendesak';
    case 'cautious':
      return 'Waspada';
    case 'injured':
      return 'Cedera';
    case 'relieved':
      return 'Lega';
    case 'helpful':
      return 'Siaga';
  }
}

export type HouseFamilyId = 'istri' | 'kakek' | 'nenek' | 'anak';
export type HouseFamilyDialogueTrigger =
  | 'shaking'
  | 'gas_warning'
  | 'joined'
  | 'aftershock'
  | 'reached_yard';

const HOUSE_FAMILY_DIALOGUES: Record<HouseFamilyId, Record<HouseFamilyDialogueTrigger, NpcDialogueLine>> = {
  istri: {
    shaking: { emotion: 'panicked', text: 'Gempa besar! Lindungi kepala dulu!' },
    gas_warning: { emotion: 'urgent', text: 'Bau gas! Tutup regulator LPG dulu!' },
    joined: { emotion: 'relieved', text: 'Aku ikut! Cek MCB dan tas siaga ya.' },
    aftershock: { emotion: 'cautious', text: 'Susulan! Jauhi lemari dapur!' },
    reached_yard: { emotion: 'relieved', text: 'Alhamdulillah, sampai halaman!' },
  },
  kakek: {
    shaking: { emotion: 'cautious', text: 'Kuat sekali... jauhi kaca!' },
    gas_warning: { emotion: 'cautious', text: 'Jangan nyalakan listrik kalau ada gas.' },
    joined: { emotion: 'relieved', text: 'Makasih, Nak. Kakek ikut pelan.' },
    aftershock: { emotion: 'urgent', text: 'Tahan dulu, awas puing lantai.' },
    reached_yard: { emotion: 'relieved', text: 'Lega di halaman. Cek semua kumpul.' },
  },
  nenek: {
    shaking: { emotion: 'panicked', text: 'Nenek berlindung di samping ranjang!' },
    gas_warning: { emotion: 'cautious', text: 'Hati-hati di dapur, tutup gasnya.' },
    joined: { emotion: 'injured', text: 'Lutut nenek gemetar, tuntun pelan.' },
    aftershock: { emotion: 'panicked', text: 'Masih goyang! Dampingi nenek!' },
    reached_yard: { emotion: 'relieved', text: 'Syukurlah semua selamat di luar.' },
  },
  anak: {
    shaking: { emotion: 'panicked', text: 'Takut! Aku di bawah meja sekarang!' },
    gas_warning: { emotion: 'urgent', text: 'Ada bau gas dari arah dapur!' },
    joined: { emotion: 'relieved', text: 'Ayo keluar bareng, jangan tinggal!' },
    aftershock: { emotion: 'panicked', text: 'Goyang lagi! Aku tutup kepala!' },
    reached_yard: { emotion: 'helpful', text: 'Sudah di halaman! Tunggu yang lain!' },
  },
};

export function pickHouseFamilyDialogue(
  memberId: HouseFamilyId,
  trigger: HouseFamilyDialogueTrigger,
): NpcDialogueLine {
  return HOUSE_FAMILY_DIALOGUES[memberId][trigger];
}

export type TsunamiCitizenDialogueTrigger =
  | 'quake_alert'
  | 'receding_sea'
  | 'approaching_wave'
  | 'joined'
  | 'reached_hill'
  | 'breaker_warning'
  | 'crowd_warning'
  | 'tes_shelter';

const TSUNAMI_CITIZEN_DIALOGUES: Record<TsunamiCitizenDialogueTrigger, readonly NpcDialogueLine[]> = {
  quake_alert: [
    { emotion: 'panicked', text: 'Gempa kuat! Waspada tsunami!' },
    { emotion: 'urgent', text: 'Tahan dulu, lalu jauhi pantai!' },
    { emotion: 'panicked', text: 'Guncangan panjang! Siap lari ke tempat tinggi!' },
    { emotion: 'urgent', text: 'Ajak anak-anak dan lansia menjauh dari bibir pantai!' },
  ],
  receding_sea: [
    { emotion: 'urgent', text: 'Air laut surut! Lari ke bukit!' },
    { emotion: 'panicked', text: 'Jangan rekam di pantai! Naik bukit!' },
    { emotion: 'urgent', text: 'Tanda tsunami jelas! Jangan berhenti di jalan!' },
    { emotion: 'panicked', text: 'Cepat! Air bakal balik jauh lebih tinggi!' },
  ],
  approaching_wave: [
    { emotion: 'panicked', text: 'Ombak bergemuruh! Terus naik!' },
    { emotion: 'urgent', text: 'Jangan menoleh! Lari ke atas!' },
    { emotion: 'panicked', text: 'Suara laut makin keras! Ke puncak bukit sekarang!' },
    { emotion: 'urgent', text: 'Jangan kembali ambil barang! Selamatkan diri!' },
  ],
  joined: [
    { emotion: 'relieved', text: 'Makasih! Ayo naik bukit bareng!' },
    { emotion: 'helpful', text: 'Aku ikut! Awas kabel & puing!' },
    { emotion: 'relieved', text: 'Syukurlah kamu ajak aku! Ikut di belakangmu!' },
    { emotion: 'helpful', text: 'Siap! Kita lewat jalur hijau terus ke atas!' },
  ],
  reached_hill: [
    { emotion: 'relieved', text: 'Sampai bukit! Tunggu info resmi.' },
    { emotion: 'cautious', text: 'Jangan turun, waspada ombak susulan.' },
    { emotion: 'relieved', text: 'Alhamdulillah tinggi dan aman di sini!' },
    { emotion: 'helpful', text: 'Bantu cek keluarga lain yang belum sampai.' },
  ],
  breaker_warning: [
    { emotion: 'urgent', text: 'Tiang listrik tumbang! Putus MCB!' },
    { emotion: 'cautious', text: 'Awas kabel menjuntai, merunduk!' },
    { emotion: 'urgent', text: 'Jangan injak kabel basah sebelum listrik diputus!' },
    { emotion: 'cautious', text: 'Matikan panel listrik pantai dulu supaya aman!' },
  ],
  crowd_warning: [
    { emotion: 'urgent', text: 'Ikut arus ke bukit! Jangan dorong-dorongan!' },
    { emotion: 'panicked', text: 'Cepat semuanya, naik ke jalur evakuasi hijau!' },
    { emotion: 'helpful', text: 'Jaga jarak aman, utamakan anak dan lansia!' },
    { emotion: 'urgent', text: 'Gedung TES di kiri atau Bukit Aman di depan!' },
  ],
  tes_shelter: [
    { emotion: 'helpful', text: 'Gedung TES kuat! Naik ramp sampai dek atap!' },
    { emotion: 'urgent', text: 'Terus naik ke atas 21 meter, jangan berhenti di bawah!' },
    { emotion: 'relieved', text: 'Rute vertikal TES aman kalau bukit terlalu jauh!' },
    { emotion: 'cautious', text: 'Pegang susuran ramp saat naik ke dek atap TES!' },
  ],
};

export function pickTsunamiCitizenDialogue(
  trigger: TsunamiCitizenDialogueTrigger,
  seed = 0,
): NpcDialogueLine {
  const list = TSUNAMI_CITIZEN_DIALOGUES[trigger];
  const idx = Math.abs(Math.floor(seed)) % list.length;
  return list[idx] ?? list[0];
}

export type NpcPanicTier = 'calm' | 'anxious' | 'panic';

export interface NpcPanicSnapshot {
  npcId: string;
  speaker: string;
  level: number; // 0..100
  tier: NpcPanicTier;
  screenX: number; // 0..1 viewport projection
  screenY: number; // 0..1 viewport projection
  onScreen: boolean;
  canCalm: boolean;
}

const CALM_REASSURANCE_LINES: readonly NpcDialogueLine[] = [
  { emotion: 'relieved', text: 'Oke... napas dalam, aku ikut kamu!' },
  { emotion: 'helpful', text: 'Terima kasih, aku lebih tenang sekarang!' },
  { emotion: 'relieved', text: 'Baik, tetap merunduk dan jalan teratur.' },
];

export function pickCalmReassuranceLine(seed = 0): NpcDialogueLine {
  const idx = Math.abs(Math.floor(seed)) % CALM_REASSURANCE_LINES.length;
  return CALM_REASSURANCE_LINES[idx] ?? CALM_REASSURANCE_LINES[0];
}

const MEDKIT_RELIEF_LINES: readonly NpcDialogueLine[] = [
  { emotion: 'relieved', text: 'Lukanya sudah dibalut, jauh lebih lega. Ayo lanjut!' },
  { emotion: 'helpful', text: 'Terima kasih sudah diobati, aku kuat jalan lagi!' },
  { emotion: 'relieved', text: 'Perbannya pas dan aman. Ayo terus menuju titik kumpul!' },
];

export function pickMedkitReliefLine(seed = 0): NpcDialogueLine {
  const idx = Math.abs(Math.floor(seed)) % MEDKIT_RELIEF_LINES.length;
  return MEDKIT_RELIEF_LINES[idx] ?? MEDKIT_RELIEF_LINES[0];
}

export function getNpcPanicTier(level: number): NpcPanicTier {
  if (level >= 68) return 'panic';
  if (level >= 34) return 'anxious';
  return 'calm';
}

export function getNpcPanicLabel(tier: NpcPanicTier): string {
  switch (tier) {
    case 'panic':
      return 'Panik';
    case 'anxious':
      return 'Cemas';
    default:
      return 'Tenang';
  }
}

export function applyPlayerCalmAction(current: number): number {
  const safe = Number.isFinite(current) ? current : 50;
  return Math.max(8, safe - 52);
}

/**
 * Pure deterministic panic meter integrator (0..100) for evacuation survivors.
 * Panic rises during strong shaking, aftershocks, or near hazards, and eases
 * in safe zones or when staying close to the player.
 */
export function computeNpcPanicStep(params: {
  current: number;
  role?: NpcRole;
  quakeIntensity: number;
  aftershockActive: boolean;
  inSafeZone: boolean;
  nearHazard: boolean;
  playerDist: number;
  isRescued: boolean;
  dt: number;
}): number {
  const dt = Math.max(0, Math.min(0.25, params.dt));
  if (params.inSafeZone) {
    return Math.max(0, params.current - 22 * dt);
  }

  const roleSensitivity =
    params.role === 'panicked'
      ? 1.38
      : params.role === 'senior' || params.role === 'injured'
        ? 1.16
        : params.role === 'support' || params.role === 'technician'
          ? 0.78
          : 1.0;

  let target = params.quakeIntensity * 85 * roleSensitivity;
  if (params.aftershockActive) target += 28;
  if (params.nearHazard) target += 24;
  if (!params.isRescued) target += 18;
  if (params.playerDist < 4.0) {
    target -= params.isRescued ? 24 : 10;
  }

  const clampedTarget = Math.max(0, Math.min(100, target));
  const rate = clampedTarget > params.current ? 16 * roleSensitivity : 9.5;
  const delta = (clampedTarget - params.current) * Math.min(1, rate * dt * 0.14);
  return Math.max(0, Math.min(100, params.current + delta));
}


