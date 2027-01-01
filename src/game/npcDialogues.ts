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
    { emotion: 'panicked', text: 'Tolong! Lemari hampir jatuh, aku tidak berani bergerak!' },
    { emotion: 'panicked', text: 'Gempa makin kencang! Cepat ajak aku keluar dari sini!' },
    { emotion: 'urgent', text: 'Di sini berbahaya! Tolong pandu aku ke jalur aman!' },
  ],
  trapped_calm: [
    { emotion: 'urgent', text: 'Syukurlah ada yang datang! Ayo segera turun ke titik kumpul.' },
    { emotion: 'cautious', text: 'Tolong tunggu sebentar, aku ikut keluar bersama tim!' },
    { emotion: 'helpful', text: 'Jalan koridor depan masih berantakan, ayo hati-hati.' },
  ],
  rescued: [
    { emotion: 'relieved', text: 'Terima kasih sudah menjemputku! Aku ikut di belakangmu.' },
    { emotion: 'helpful', text: 'Siap, aku mengikutimu! Jangan pakai lift ya!' },
    { emotion: 'relieved', text: 'Untung kamu datang. Ayo menuju tangga darurat hijau!' },
  ],
  aftershock_duck: [
    { emotion: 'panicked', text: 'Gempa susulan! Merunduk dan lindungi kepala sekarang!' },
    { emotion: 'urgent', text: 'Tahan dulu! Jangan lari saat guncangan kuat!' },
    { emotion: 'cautious', text: 'Merapat jauh dari kaca jendela sampai guncangan reda!' },
  ],
  smoke_hazard: [
    { emotion: 'cautious', text: 'Asap tebal! Membungkuk rendah supaya tidak sesak napas!' },
    { emotion: 'urgent', text: 'Uhuk... asapnya pekat! Cepat lewat jalur yang lebih rendah!' },
    { emotion: 'cautious', text: 'Tutup hidung dan mulut pakai kain, ayo terus bergerak!' },
  ],
  electric_hazard: [
    { emotion: 'urgent', text: 'Awas korsleting listrik! Jangan sentuh logam atau genangan air!' },
    { emotion: 'panicked', text: 'Ada percikan kabel! Jaga jarak dan matikan panel dulu!' },
    { emotion: 'cautious', text: 'Hati-hati kabel putus di lantai, kita lewat sisi aman.' },
  ],
  fire_hazard: [
    { emotion: 'panicked', text: 'Ada api! Jauhi sumber panas atau semprot dengan APAR!' },
    { emotion: 'urgent', text: 'Panas sekali! Jangan sampai jalan keluar tertutup asap api!' },
    { emotion: 'helpful', text: 'Ambil APAR di dekat dinding jika api masih kecil!' },
  ],
  injured_slow: [
    { emotion: 'injured', text: 'Kakiku terkilir... aku jalan pelan, tolong jangan ditinggal.' },
    { emotion: 'injured', text: 'Aduh, lututku nyeri. Beri aku ruang untuk menyusul.' },
    { emotion: 'cautious', text: 'Pelan-pelan ya, aku masih bisa ikut sampai titik kumpul.' },
  ],
  stairs_reminder: [
    { emotion: 'helpful', text: 'Tangga darurat ada di tanda hijau! Lewat sana lebih aman.' },
    { emotion: 'cautious', text: 'Awas anak tangga licin, pegang susuran saat turun.' },
  ],
  reached_safe: [
    { emotion: 'relieved', text: 'Akhirnya sampai di titik kumpul! Rasanya lega sekali.' },
    { emotion: 'relieved', text: 'Syukurlah semuanya selamat keluar dari gedung!' },
    { emotion: 'helpful', text: 'Tetap jauh dari bangunan untuk jaga-jaga gempa susulan.' },
  ],
};

const ROLE_OVERRIDES: Partial<Record<NpcRole, Partial<Record<NpcDialogueTrigger, NpcDialogueLine>>>> = {
  panicked: {
    trapped_quake: { emotion: 'panicked', text: 'Astaga, aku panik sekali! Cepat tolong aku!' },
    rescued: { emotion: 'relieved', text: 'Huff... jantungku masih kencang, jangan tinggalkan aku!' },
  },
  senior: {
    rescued: { emotion: 'relieved', text: 'Terima kasih, Nak. Aku akan mengikuti langkahmu pelan-pelan.' },
    stairs_reminder: { emotion: 'cautious', text: 'Pelan-pelan di tangga ya, kita turun dengan teratur.' },
  },
  injured: {
    rescued: { emotion: 'injured', text: 'Pergelangan kakiku sakit, tolong pandu perlahan ke bawah.' },
    trapped_quake: { emotion: 'injured', text: 'Aku kesulitan berdiri! Tolong bantu aku keluar!' },
  },
  technician: {
    electric_hazard: { emotion: 'helpful', text: 'Panel MCB dan UPS harus dimatikan dulu sebelum dilewati!' },
    rescued: { emotion: 'helpful', text: 'Aku siap ikut! Pastikan katup gas dan listrik sudah aman.' },
  },
  support: {
    aftershock_duck: { emotion: 'helpful', text: 'Tetap tenang semua! Lindungi kepala dan tunggu aba-aba.' },
    reached_safe: { emotion: 'relieved', text: 'Bagus! Ayo bantu cek jumlah rekan di titik kumpul.' },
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
    shaking: { emotion: 'panicked', text: 'Gempa besar! Cepat lindungi kepala dan cek kompor nanti!' },
    gas_warning: { emotion: 'urgent', text: 'Bau gas di dapur! Tutup regulator LPG sebelum keluar!' },
    joined: { emotion: 'relieved', text: 'Aku ikut! Ayo pastikan MCB listrik dan tas siaga aman.' },
    aftershock: { emotion: 'cautious', text: 'Ada susulan! Merunduk jauh dari lemari dapur!' },
    reached_yard: { emotion: 'relieved', text: 'Alhamdulillah, aku sudah di halaman aman!' },
  },
  kakek: {
    shaking: { emotion: 'cautious', text: 'Aduh, guncangannya kuat sekali... jauhkan diri dari kaca!' },
    gas_warning: { emotion: 'cautious', text: 'Jangan nyalakan listrik dulu kalau gas masih terbuka.' },
    joined: { emotion: 'relieved', text: 'Terima kasih, Nak. Kakek berjalan pelan mengikutimu.' },
    aftershock: { emotion: 'urgent', text: 'Tahan dulu, jangan terburu-buru melewati puing.' },
    reached_yard: { emotion: 'relieved', text: 'Lega rasanya sampai halaman. Pastikan semua berkumpul.' },
  },
  nenek: {
    shaking: { emotion: 'panicked', text: 'Ya Tuhan, lindungi kami! Nenek berlindung di samping ranjang!' },
    gas_warning: { emotion: 'cautious', text: 'Hati-hati di dapur ya, jangan lupa tutup gas.' },
    joined: { emotion: 'injured', text: 'Lutut nenek gemetar, tolong tuntun pelan-pelan ke pintu.' },
    aftershock: { emotion: 'panicked', text: 'Masih bergetar! Tolong tetap dampingi nenek!' },
    reached_yard: { emotion: 'relieved', text: 'Syukurlah semuanya selamat sampai luar rumah.' },
  },
  anak: {
    shaking: { emotion: 'panicked', text: 'Aku takut! Aku merunduk di bawah meja sekarang!' },
    gas_warning: { emotion: 'urgent', text: 'Cepat, ada bau aneh dari arah dapur!' },
    joined: { emotion: 'relieved', text: 'Ayo keluar bareng! Jangan tinggalin aku!' },
    aftershock: { emotion: 'panicked', text: 'Lagi goyang lagi! Aku tutup kepala pakai tangan!' },
    reached_yard: { emotion: 'helpful', text: 'Aku sudah di titik kumpul! Tinggal tunggu yang lain!' },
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
  | 'breaker_warning';

const TSUNAMI_CITIZEN_DIALOGUES: Record<TsunamiCitizenDialogueTrigger, readonly NpcDialogueLine[]> = {
  quake_alert: [
    { emotion: 'panicked', text: 'Gempa pesisir sangat kuat! Waspada potensi tsunami!' },
    { emotion: 'urgent', text: 'Tahan dulu di tempat aman, lalu segera menjauh dari pantai!' },
  ],
  receding_sea: [
    { emotion: 'urgent', text: 'Air laut surut jauh! Itu tanda tsunami — lari ke bukit!' },
    { emotion: 'panicked', text: 'Jangan memotret di pantai! Cepat naik ke tempat tinggi!' },
  ],
  approaching_wave: [
    { emotion: 'panicked', text: 'Suara ombak makin keras! Lari terus ke atas bukit!' },
    { emotion: 'urgent', text: 'Jangan menoleh lama! Terus mendaki ke zona aman!' },
  ],
  joined: [
    { emotion: 'relieved', text: 'Terima kasih mengajakku! Ayo naik ke bukit bersama!' },
    { emotion: 'helpful', text: 'Aku ikut di belakangmu! Hindari kabel dan reruntuhan!' },
  ],
  reached_hill: [
    { emotion: 'relieved', text: 'Akhirnya sampai di bukit! Tunggu pengumuman resmi dulu.' },
    { emotion: 'cautious', text: 'Syukurlah selamat! Jangan turun dulu, takut gelombang susulan.' },
  ],
  breaker_warning: [
    { emotion: 'urgent', text: 'Awas tiang listrik tumbang! Putus panel atau merunduk!' },
    { emotion: 'cautious', text: 'Kabel menjuntai berbahaya, jaga jarak dan tetap waspada!' },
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

