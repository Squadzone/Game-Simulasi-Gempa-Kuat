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
        summary: 'Merunduk di bawah meja kokoh dan lindungi kepala saat guncangan utama.',
        keyTip: 'Drop, Cover, Hold On · Jauhi kaca.',
        accentHex: '#10b981',
        visual: 'duck_cover',
      },
      {
        id: 'off_2',
        stepNumber: 2,
        title: 'Amankan Bahaya Lantai',
        shortLabel: 'Bahaya',
        summary: 'Tutup katup gas, matikan panel listrik, dan padamkan api dengan APAR.',
        keyTip: 'Cek ikon bahaya kuning/merah di koridor.',
        accentHex: '#f59e0b',
        visual: 'hazard_shutoff',
      },
      {
        id: 'off_3',
        stepNumber: 3,
        title: 'Evakuasi Rekan Kerja',
        shortLabel: 'Penyintas',
        summary: 'Hampiri rekan yang terjebak atau cedera, lalu ajak turun bersama.',
        keyTip: 'Tahan aksi di dekat rekan hingga ia ikut.',
        accentHex: '#38bdf8',
        visual: 'escort_survivor',
      },
      {
        id: 'off_4',
        stepNumber: 4,
        title: 'Tangga Darurat Hijau',
        shortLabel: 'Tangga',
        summary: 'Jangan naik lift. Ikuti panah hijau turun tangga ke Titik Kumpul.',
        keyTip: 'Lompati puing rendah · Merunduk di plafon rendah.',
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
        title: 'Berlindung di Kolong Meja',
        shortLabel: 'Meja',
        summary: 'Masuk ke bawah meja belajar dan pegang kaki meja selama gempa.',
        keyTip: 'Tunggu guncangan reda sebelum keluar.',
        accentHex: '#10b981',
        visual: 'classroom_cover',
      },
      {
        id: 'sch_2',
        stepNumber: 2,
        title: 'Jauhi Kaca & Rak Tinggi',
        shortLabel: 'Jauhi Kaca',
        summary: 'Keluar kelas dengan tertib, hindari pecahan kaca dan rak roboh.',
        keyTip: 'Merunduk di area plafon rendah.',
        accentHex: '#f59e0b',
        visual: 'avoid_glass',
      },
      {
        id: 'sch_3',
        stepNumber: 3,
        title: 'Ajak Teman Sekelas',
        shortLabel: 'Teman',
        summary: 'Hampiri teman yang panik di kelas, lalu keluar bersama ke pintu utama.',
        keyTip: 'Mode belajar santai tanpa penalti HP.',
        accentHex: '#38bdf8',
        visual: 'classmates_line',
      },
      {
        id: 'sch_4',
        stepNumber: 4,
        title: 'Berkumpul di Lapangan',
        shortLabel: 'Lapangan',
        summary: 'Ikuti panah hijau ke lapangan terbuka jauh dari gedung dan pohon.',
        keyTip: 'Tunggu aba-aba guru di lapangan.',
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
        title: 'Siapkan Tas Siaga',
        shortLabel: 'Tas Siaga',
        summary: 'Masukkan 6 barang penting: air, senter, P3K, peluit, dokumen, ransum.',
        keyTip: 'Peluit memanggil keluarga lebih cepat.',
        accentHex: '#f59e0b',
        visual: 'go_bag',
      },
      {
        id: 'hse_2',
        stepNumber: 2,
        title: 'Berlindung Saat Gempa',
        shortLabel: 'Berlindung',
        summary: 'Merunduk di kolong meja makan, meja belajar, atau sisi aman ranjang.',
        keyTip: 'Jauhi cermin, lemari tinggi, dan kaca.',
        accentHex: '#10b981',
        visual: 'house_cover',
      },
      {
        id: 'hse_3',
        stepNumber: 3,
        title: 'Matikan Gas LPG & MCB',
        shortLabel: 'Gas & MCB',
        summary: 'Tutup regulator gas, padamkan api kompor dengan APAR, dan matikan MCB.',
        keyTip: 'Lompati papan puing di jalur dapur.',
        accentHex: '#f59e0b',
        visual: 'house_shutoff',
      },
      {
        id: 'hse_4',
        stepNumber: 4,
        title: 'Tuntun Keluarga Keluar',
        shortLabel: 'Keluarga',
        summary: 'Ajak Ibu, Kakek, Nenek, Adik, dan bawa Tas Siaga ke halaman terbuka.',
        keyTip: 'Dampingi Kakek dan Nenek perlahan.',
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
        title: 'Kenali Tanda Alam',
        shortLabel: 'Tanda Laut',
        summary: 'Gempa kuat yang lama dan air laut surut menandakan bahaya tsunami.',
        keyTip: 'ETA gelombang 5 menit · Segera jauhi pantai.',
        accentHex: '#38bdf8',
        visual: 'sea_warning',
      },
      {
        id: 'tsu_2',
        stepNumber: 2,
        title: 'Prosedur Pesisir & Panel MCB',
        shortLabel: 'SOP Pantai',
        summary: 'Bunyikan sirine pantai, putus panel MCB, ambil Tas Siaga, dan tutup katup gas LPG.',
        keyTip: 'Jauhi genangan dekat kabel aktif.',
        accentHex: '#f59e0b',
        visual: 'coast_breaker',
      },
      {
        id: 'tsu_3',
        stepNumber: 3,
        title: 'Ajak Warga & Rambu Jalur',
        shortLabel: 'Rintangan',
        summary: 'Ajak warga naik, tegakkan rambu bukit, lompati pohon tumbang, dan merunduk di bawah kabel.',
        keyTip: 'Ambil jalur alternatif jika ada longsor.',
        accentHex: '#f59e0b',
        visual: 'road_obstacles',
      },
      {
        id: 'tsu_4',
        stepNumber: 4,
        title: 'Lapor Posko & Bukit Aman (≥ 20m)',
        shortLabel: 'Bukit Aman',
        summary: 'Mendaki melewati 20 meter, lapor di Radio Posko Bukit Aman, dan tunggu info resmi BMKG.',
        keyTip: 'Jangan turun saat gelombang pertama mereda.',
        accentHex: '#10b981',
        visual: 'hill_safe',
      },
    ],
  },
};

export function getEvacuationGuide(
  challengeMode: ChallengeMode,
  tsunamiSafeElevationM?: number,
): EvacuationGuideConfig {
  const base = EVACUATION_GUIDES[resolveEvacuationGuideMode(challengeMode)];
  if (base.mode !== 'tsunami' || !tsunamiSafeElevationM || !Number.isFinite(tsunamiSafeElevationM)) {
    return base;
  }
  const elev = Math.round(tsunamiSafeElevationM);
  const steps = base.steps.map((step) =>
    step.id === 'tsu_4'
      ? {
          ...step,
          title: `Capai Bukit Aman (≥ ${elev}m)`,
          summary: `Terus mendaki melewati ketinggian ${elev} meter hingga pos puncak bukit.`,
        }
      : step,
  ) as unknown as EvacuationGuideConfig['steps'];
  return {
    ...base,
    routeBadge: `Pantai → Bukit ≥ ${elev}m`,
    steps,
  };
}
