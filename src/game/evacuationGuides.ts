import type { ChallengeMode } from './earthquakeEngine';

export type EvacuationGuideMode = 'office' | 'school' | 'house' | 'tsunami';

export type EvacuationStepVisual =
  | 'duck_cover'
  | 'hazard_shutoff'
  | 'escort_survivor'
  | 'green_stairs'
  | 'classroom_cover'
  | 'avoid_glass'
  | 'classmates_line'
  | 'school_yard'
  | 'go_bag'
  | 'house_cover'
  | 'house_shutoff'
  | 'family_yard'
  | 'sea_warning'
  | 'coast_breaker'
  | 'road_obstacles'
  | 'hill_safe';

export interface EvacuationGuideStep {
  id: string;
  stepNumber: 1 | 2 | 3 | 4;
  title: string;
  shortLabel: string;
  summary: string;
  keyTip: string;
  accentHex: string;
  visual: EvacuationStepVisual;
}

export interface EvacuationGuideConfig {
  mode: EvacuationGuideMode;
  modeBadge: string;
  title: string;
  routeBadge: string;
  steps: readonly [
    EvacuationGuideStep,
    EvacuationGuideStep,
    EvacuationGuideStep,
    EvacuationGuideStep,
  ];
}

export function resolveEvacuationGuideMode(challengeMode: ChallengeMode): EvacuationGuideMode {
  if (challengeMode === 'student') return 'school';
  if (challengeMode === 'house') return 'house';
  if (challengeMode === 'tsunami') return 'tsunami';
  return 'office';
}

export const EVACUATION_GUIDES: Record<EvacuationGuideMode, EvacuationGuideConfig> = {
  office: {
    mode: 'office',
    modeBadge: 'Gedung 5 Lantai',
    title: 'Panduan Evakuasi Darurat',
    routeBadge: 'Lt. 5 → Titik Kumpul',
    steps: [
      {
        id: 'off_1',
        stepNumber: 1,
        title: 'Berlindung di Kolong Meja',
        shortLabel: 'Berlindung',
        summary: 'Segera merunduk di bawah meja kerja kokoh dan lindungi kepala selama guncangan utama berlangsung.',
        keyTip: 'Drop, Cover, Hold On · Jauhi jendela kaca.',
        accentHex: '#10b981',
        visual: 'duck_cover',
      },
      {
        id: 'off_2',
        stepNumber: 2,
        title: 'Amankan Bahaya Lantai',
        shortLabel: 'Bahaya',
        summary: 'Tutup katup gas/uap, matikan panel listrik yang memercik, dan gunakan APAR bila ada titik api.',
        keyTip: 'Perhatikan simbol bahaya kuning/merah di rute koridor.',
        accentHex: '#f59e0b',
        visual: 'hazard_shutoff',
      },
      {
        id: 'off_3',
        stepNumber: 3,
        title: 'Evakuasi & Dampingi Rekan',
        shortLabel: 'Penyintas',
        summary: 'Hampiri rekan yang terluka atau terjebak, stabilkan kondisinya, lalu tuntun bersama menuju lantai dasar.',
        keyTip: 'Tahan aksi di dekat rekan hingga status berubah mengikuti.',
        accentHex: '#38bdf8',
        visual: 'escort_survivor',
      },
      {
        id: 'off_4',
        stepNumber: 4,
        title: 'Tangga Darurat Hijau',
        shortLabel: 'Tangga',
        summary: 'Jangan pernah masuk lift. Ikuti penanda panah hijau menuruni tangga darurat hingga Titik Kumpul luar.',
        keyTip: 'Lompati puing rendah atau merunduk di bawah balok plafon.',
        accentHex: '#10b981',
        visual: 'green_stairs',
      },
    ],
  },
  school: {
    mode: 'school',
    modeBadge: 'Mode Sekolah · 8 Kelas',
    title: 'Panduan Evakuasi Sekolah',
    routeBadge: 'Kelas → Lapangan',
    steps: [
      {
        id: 'sch_1',
        stepNumber: 1,
        title: 'Lindungi Kepala di Kolong Meja',
        shortLabel: 'Meja',
        summary: 'Saat gempa mengguncang kelas, segera masuk ke bawah meja belajar dan pegang kaki meja dengan kuat.',
        keyTip: 'Jangan berlari keluar saat guncangan masih kuat.',
        accentHex: '#10b981',
        visual: 'classroom_cover',
      },
      {
        id: 'sch_2',
        stepNumber: 2,
        title: 'Jauhi Kaca & Rak Tinggi',
        shortLabel: 'Jauhi Kaca',
        summary: 'Setelah guncangan reda, keluar dengan tertib sambil menghindari pecahan kaca jendela dan rak buku roboh.',
        keyTip: 'Merunduk bila melewati area plafon rendah.',
        accentHex: '#f59e0b',
        visual: 'avoid_glass',
      },
      {
        id: 'sch_3',
        stepNumber: 3,
        title: 'Ajak Teman Sekelas Bersama',
        shortLabel: 'Teman',
        summary: 'Periksa teman yang panik atau tertinggal di ruang kelas dan ajak berjalan bersama keluar menuju pintu utama.',
        keyTip: 'Mode belajar santai: tanpa penalti HP.',
        accentHex: '#38bdf8',
        visual: 'classmates_line',
      },
      {
        id: 'sch_4',
        stepNumber: 4,
        title: 'Berkumpul di Lapangan Aman',
        shortLabel: 'Lapangan',
        summary: 'Ikuti jalur panah hijau menuju lapangan terbuka yang jauh dari bangunan dan pohon besar.',
        keyTip: 'Tunggu arahan guru sebelum kembali ke gedung.',
        accentHex: '#10b981',
        visual: 'school_yard',
      },
    ],
  },
  house: {
    mode: 'house',
    modeBadge: 'Mode Rumah Keluarga',
    title: 'Panduan Evakuasi Rumah',
    routeBadge: 'Rumah → Halaman',
    steps: [
      {
        id: 'hse_1',
        stepNumber: 1,
        title: 'Siapkan Tas Siaga Bencana',
        shortLabel: 'Tas Siaga',
        summary: 'Pilih 6 barang esensial (air, senter, P3K, peluit, dokumen, masker) dan hindari barang tidak perlu.',
        keyTip: 'Peluit membantu memanggil keluarga lebih cepat.',
        accentHex: '#f59e0b',
        visual: 'go_bag',
      },
      {
        id: 'hse_2',
        stepNumber: 2,
        title: 'Berlindung Saat Guncangan',
        shortLabel: 'Berlindung',
        summary: 'Masuk ke kolong meja makan kokoh, meja belajar, atau sisi aman ranjang sambil melindungi kepala.',
        keyTip: 'Jauhi cermin, lemari tinggi, dan kaca jendela.',
        accentHex: '#10b981',
        visual: 'house_cover',
      },
      {
        id: 'hse_3',
        stepNumber: 3,
        title: 'Matikan Gas LPG & MCB Listrik',
        shortLabel: 'Gas & MCB',
        summary: 'Setelah guncangan mereda, tutup regulator gas dapur, padamkan api kompor dengan APAR, dan matikan MCB.',
        keyTip: 'Lompati papan puing dapur bila menghalangi jalan.',
        accentHex: '#f59e0b',
        visual: 'house_shutoff',
      },
      {
        id: 'hse_4',
        stepNumber: 4,
        title: 'Tuntun Keluarga ke Halaman',
        shortLabel: 'Keluarga',
        summary: 'Ajak Ibu, Kakek, Nenek, dan Adik. Ambil Tas Siaga dekat pintu lalu tuntun semua ke halaman terbuka.',
        keyTip: 'Dampingi Kakek dan Nenek dengan langkah stabil.',
        accentHex: '#38bdf8',
        visual: 'family_yard',
      },
    ],
  },
  tsunami: {
    mode: 'tsunami',
    modeBadge: 'Mode Tsunami Pesisir',
    title: 'Panduan Evakuasi Tsunami',
    routeBadge: 'Pantai → Bukit ≥ 20m',
    steps: [
      {
        id: 'tsu_1',
        stepNumber: 1,
        title: 'Kenali Tanda Bahaya Alam',
        shortLabel: 'Tanda Laut',
        summary: 'Gempa kuat yang lama dan air laut surut mendadak adalah peringatan tsunami alami. Jangan tunggu sirene.',
        keyTip: 'Waktu tiba gelombang 5 menit — segera bergerak menjauhi pantai.',
        accentHex: '#38bdf8',
        visual: 'sea_warning',
      },
      {
        id: 'tsu_2',
        stepNumber: 2,
        title: 'Putus Panel Listrik Pantai',
        shortLabel: 'Panel MCB',
        summary: 'Bila aman di jalur awal, putus panel listrik pantai agar kabel putus di desa tidak membahayakan warga.',
        keyTip: 'Hindari genangan air dekat kabel listrik aktif.',
        accentHex: '#f59e0b',
        visual: 'coast_breaker',
      },
      {
        id: 'tsu_3',
        stepNumber: 3,
        title: 'Ajak Warga & Atasi Rintangan',
        shortLabel: 'Rintangan',
        summary: 'Ajak warga pesisir ikut naik, lompati pohon tumbang/barikade beton, dan merunduk di bawah kabel menjuntai.',
        keyTip: 'Ikuti cabang jalur alternatif bila terjadi longsor.',
        accentHex: '#f59e0b',
        visual: 'road_obstacles',
      },
      {
        id: 'tsu_4',
        stepNumber: 4,
        title: 'Capai Bukit Aman (≥ 20m)',
        shortLabel: 'Bukit Aman',
        summary: 'Terus menanjak melewati batas aman elevasi 20 meter hingga tiba di pos evakuasi puncak bukit.',
        keyTip: 'Pantau sisa waktu dan elevasi pada HUD kiri bawah.',
        accentHex: '#10b981',
        visual: 'hill_safe',
      },
    ],
  },
};

export function getEvacuationGuide(challengeMode: ChallengeMode): EvacuationGuideConfig {
  return EVACUATION_GUIDES[resolveEvacuationGuideMode(challengeMode)];
}
