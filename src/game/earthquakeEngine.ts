import type { HazardMapPoint } from './cascadingHazards';
import {
  computeArrivalDecelFactor,
  computeAssemblySlotOffset,
} from './npcCrowdMotion';

export type QuakePhase =
  | 'seated_work'
  | 'calm'
  | 'p_wave'
  | 's_wave'
  | 'aftershock_calm_1'
  | 'aftershock_1'
  | 'aftershock_calm_2'
  | 'aftershock_2'
  | 'resolved';

export type GameMode = 'title' | 'playing' | 'paused' | 'victory' | 'gameover';

export type FloorId = 'floor5' | 'floor4' | 'floor3' | 'floor2' | 'floor1';

export const FLOOR_HEIGHT = 3.5;

export const FLOOR_ELEVATION: Record<FloorId, number> = {
  floor5: 14.0,
  floor4: 10.5,
  floor3: 7.0,
  floor2: 3.5,
  floor1: 0.0,
};

export const FLOOR_LABELS: Record<FloorId, string> = {
  floor5: 'Lantai 5 · Kantor Utama',
  floor4: 'Lantai 4 · Server & IT',
  floor3: 'Lantai 3 · Kafetaria & Klinik',
  floor2: 'Lantai 2 · Arsip & Utilitas',
  floor1: 'Lantai 1 · Lobby & Halaman',
};

export const FLOOR_SHORT_LABELS: Record<FloorId, string> = {
  floor5: 'Lt. 5',
  floor4: 'Lt. 4',
  floor3: 'Lt. 3',
  floor2: 'Lt. 2',
  floor1: 'Lt. 1',
};

export function getFloorFromY(y: number): FloorId {
  if (y >= 12.25) return 'floor5';
  if (y >= 8.75) return 'floor4';
  if (y >= 5.25) return 'floor3';
  if (y >= 1.75) return 'floor2';
  return 'floor1';
}

export type ScenarioId = 'campaign' | 'chapter1' | 'chapter2' | 'chapter3';

export type InteractableType =
  | 'door_breach'
  | 'gas_valve'
  | 'power_panel_f5'
  | 'lift_lock_f5'
  | 'breaker_f4'
  | 'ups_f4'
  | 'alarm_pull_f4'
  | 'stove_f3'
  | 'valve_f3'
  | 'spill_mark_f3'
  | 'extinguisher'
  | 'fire_panel'
  | 'mcb_breaker'
  | 'door_latch_f2'
  | 'door_release'
  | 'go_bag'
  | 'main_exit_door'
  | 'wire_barrier_f1'
  | 'npc_rescue'
  | 'npc_assist'
  | 'hazard_spot'
  | 'medkit';

export type InteractableStatus =
  | 'locked'
  | 'ready'
  | 'in_progress'
  | 'completed';

export interface InteractableNode {
  id: string;
  floor: FloorId;
  type: InteractableType;
  label: string;
  hint: string;
  x: number;
  y?: number;
  z: number;
  radius: number;
  holdDuration: number; // seconds to hold [F]/touch
  progress: number; // 0..1
  status: InteractableStatus;
  requiresFlag?: 'hasExtinguisher' | 'doorReleased' | 'evacuationOpen' | 'mainDoorOpened';
  missingHint?: string;
  npcId?: string;
}

export interface PuzzleFlags {
  evacuationOpen: boolean;
  gasValveClosed: boolean;
  powerF5Off: boolean;
  liftLockF5: boolean;
  breakerF4Off: boolean;
  upsF4Off: boolean;
  alarmF4Pulled: boolean;
  stoveF3Off: boolean;
  valveF3Closed: boolean;
  spillMarkF3: boolean;
  hasExtinguisher: boolean;
  fireExtinguished: boolean;
  mcbShutOff: boolean;
  doorLatchF2Opened: boolean;
  doorReleased: boolean;
  hasGoBag: boolean;
  mainDoorOpened: boolean;
  wireBarrierF1: boolean;
}

export type NpcStatus =
  | 'trapped'
  | 'following'
  | 'crouching'
  | 'injured'
  | 'safe';

export type NpcRole =
  | 'worker'
  | 'panicked'
  | 'injured'
  | 'support'
  | 'senior'
  | 'technician';

export interface NpcCompanion {
  id: string;
  name: string;
  floor: FloorId;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  status: NpcStatus;
  isProtecting: boolean;
  followSlotIndex: number;
  trailCursor?: number;
  stuckTimer?: number;
  steerBias?: 1 | -1;
  role?: NpcRole;
  roleLabel?: string;
  roleSpeedMult?: number;
  rescueHint?: string;
}

export type ChallengeMode =
  | 'normal'
  | 'time_attack'
  | 'blackout'
  | 'night_aftershock'
  | 'random_start'
  | 'student'
  | 'tsunami'
  | 'house';

export interface ChallengeModeConfig {
  id: ChallengeMode;
  label: string;
  shortDesc: string;
  badge: string;
  timeLimitSec?: number;
}

export const CHALLENGE_MODES: readonly ChallengeModeConfig[] = [
  {
    id: 'normal',
    label: 'Normal',
    shortDesc: 'Gedung 5 lantai & bantu 11 rekan',
    badge: 'Standar',
  },
  {
    id: 'time_attack',
    label: 'Time Attack',
    shortDesc: 'Kejar waktu 7 menit',
    badge: '07:00',
    timeLimitSec: 420,
  },
  {
    id: 'blackout',
    label: 'Pemadaman',
    shortDesc: 'Lampu mati, jalan pakai senter',
    badge: 'Gelap',
  },
  {
    id: 'night_aftershock',
    label: 'Susulan Malam',
    shortDesc: 'Gempa susulan di malam gelap',
    badge: 'Malam',
  },
  {
    id: 'random_start',
    label: 'Gempa Acak',
    shortDesc: 'Mulai dari lantai yang berbeda',
    badge: 'Acak',
  },
  {
    id: 'student',
    label: 'Mode Sekolah',
    shortDesc: 'Sekolah untuk SD, SMP & SMA',
    badge: 'Sekolah',
  },
  {
    id: 'tsunami',
    label: 'Mode Tsunami',
    shortDesc: 'Lari dari pantai ke bukit tinggi',
    badge: 'Pesisir',
  },
  {
    id: 'house',
    label: 'Mode Rumah',
    shortDesc: 'Siapkan tas & ajak keluarga keluar',
    badge: 'Keluarga',
  },
];

export function getChallengeModeConfig(id: ChallengeMode = 'normal'): ChallengeModeConfig {
  return CHALLENGE_MODES.find((m) => m.id === id) ?? CHALLENGE_MODES[0];
}

export type StudentGrade = 'sd' | 'smp' | 'sma';

export interface StudentGradeConfig {
  id: StudentGrade;
  label: string;
  shortLabel: string;
  badge: string;
  characterScale: number;
  defaultMagnitude: number;
  speedTargetSec: number;
  description: string;
}

export const STUDENT_GRADES: readonly StudentGradeConfig[] = [
  {
    id: 'sd',
    label: 'SD (Kelas 1–6)',
    shortLabel: 'SD',
    badge: 'SD',
    characterScale: 0.78,
    defaultMagnitude: 6.0,
    speedTargetSec: 210,
    description:
      'Belajar santai tanpa batas waktu. Ikuti suara panduan dan ajak teman sekelas keluar ke lapangan.',
  },
  {
    id: 'smp',
    label: 'SMP (Kelas 7–9)',
    shortLabel: 'SMP',
    badge: 'SMP',
    characterScale: 0.88,
    defaultMagnitude: 6.0,
    speedTargetSec: 180,
    description:
      'Lewati lorong kelas, matikan sakelar listrik, ambil P3K di UKS, lalu bantu teman menuju lapangan.',
  },
  {
    id: 'sma',
    label: 'SMA (Kelas 10–12)',
    shortLabel: 'SMA',
    badge: 'SMA',
    characterScale: 0.96,
    defaultMagnitude: 6.0,
    speedTargetSec: 150,
    description:
      'Latihan lengkap 8 kelas: amankan sumber bahaya di sekolah dan bawa semua 6 teman ke lapangan aman.',
  },
];

export function getStudentGradeConfig(grade: StudentGrade = 'sd'): StudentGradeConfig {
  return STUDENT_GRADES.find((g) => g.id === grade) ?? STUDENT_GRADES[0];
}

const STUDENT_GRADE_STORAGE_KEY = 'simulasi_gempa_student_grade_v1';

export function loadStudentGrade(): StudentGrade {
  try {
    const raw = localStorage.getItem(STUDENT_GRADE_STORAGE_KEY);
    if (raw === 'sd' || raw === 'smp' || raw === 'sma') return raw;
    return 'sd';
  } catch {
    return 'sd';
  }
}

export function saveStudentGrade(grade: StudentGrade): void {
  try {
    localStorage.setItem(STUDENT_GRADE_STORAGE_KEY, grade);
  } catch {
    // Ignore storage errors
  }
}

export interface FloorQuizQuestion {
  floor: FloorId;
  title: string;
  question: string;
  options: [string, string, string];
  correctIndex: 0 | 1 | 2;
  explanation: string;
}

export const FLOOR_QUIZ_BANK: Record<FloorId, FloorQuizQuestion> = {
  floor5: {
    floor: 'floor5',
    title: 'Kuis · Lt. 5',
    question: 'Tindakan paling aman saat guncangan kuat berlangsung di kantor?',
    options: [
      'Berlari ke arah lift',
      'Merunduk di bawah meja kokoh & lindungi kepala',
      'Berdiri dekat jendela kaca',
    ],
    correctIndex: 1,
    explanation: 'Berlindung di bawah meja melindungi kepala dari benda jatuh dan kaca.',
  },
  floor4: {
    floor: 'floor4',
    title: 'Kuis · Lt. 4',
    question: 'Mengapa lift dilarang dipakai saat atau sesudah gempa?',
    options: [
      'Listrik bisa padam dan rel lift berisiko terjepit',
      'Lift hanya untuk tamu lantai satu',
      'Lift bergerak terlalu cepat',
    ],
    correctIndex: 0,
    explanation: 'Listrik padam dan rel bergeser membuat lift rawan macet. Pakai tangga darurat.',
  },
  floor3: {
    floor: 'floor3',
    title: 'Kuis · Lt. 3',
    question: 'Langkah pertama saat melewati dapur pascagempa?',
    options: [
      'Menyalakan lampu utama',
      'Mematikan kompor dan menutup katup gas/uap',
      'Menyiram panel listrik dengan air',
    ],
    correctIndex: 1,
    explanation: 'Memutus sumber panas dan gas mencegah kebakaran sekunder.',
  },
  floor2: {
    floor: 'floor2',
    title: 'Kuis · Lt. 2',
    question: 'Ada genangan air dekat kabel listrik putus. Apa yang dilakukan?',
    options: [
      'Melangkah cepat melewati genangan',
      'Memegang dinding logam sambil melompat',
      'Matikan MCB terlebih dahulu & hindari genangan',
    ],
    correctIndex: 2,
    explanation: 'Air menghantarkan listrik. Putus daya dari MCB untuk cegah sengatan.',
  },
  floor1: {
    floor: 'floor1',
    title: 'Kuis · Lt. 1',
    question: 'Di mana posisi berkumpul yang benar setelah keluar gedung?',
    options: [
      'Di depan pintu bawah kanopi gedung',
      'Di Titik Kumpul terbuka, jauh dari bangunan & kabel',
      'Di samping tiang listrik dan pohon besar',
    ],
    correctIndex: 1,
    explanation: 'Area terbuka aman dari reruntuhan kaca, pohon tumbang, dan kabel putus.',
  },
};

export type StudentQuizStageKey = 'floor5' | 'floor3' | 'floor1';

export const STUDENT_QUIZ_BANK: Record<
  StudentGrade,
  Record<StudentQuizStageKey, FloorQuizQuestion>
> = {
  sd: {
    floor5: {
      floor: 'floor5',
      title: 'Kuis Kelas 1 (SD)',
      question: 'Kalau kelas tiba-tiba bergoyang, apa yang kamu lakukan?',
      options: [
        'Berlari keluar kelas sambil berteriak',
        'Masuk bawah meja, lindungi kepala & pegang kaki meja',
        'Berdiri melihat keluar jendela kaca',
      ],
      correctIndex: 1,
      explanation: 'Merunduk di bawah meja melindungi kepala sampai guncangan berhenti.',
    },
    floor3: {
      floor: 'floor3',
      title: 'Kuis Koridor (SD)',
      question: 'Koridor ada rak jatuh dan pecahan kaca. Kita lewat mana?',
      options: [
        'Lari di atas pecahan kaca',
        'Pilih sisi koridor yang bersih dari kaca',
        'Diam di ruangan gelap',
      ],
      correctIndex: 1,
      explanation: 'Lewat sisi yang bersih agar kaki tidak terluka pecahan kaca.',
    },
    floor1: {
      floor: 'floor1',
      title: 'Kuis Lapangan (SD)',
      question: 'Di halaman luar, tempat paling aman berkumpul adalah?',
      options: [
        'Titik Kumpul hijau di tengah lapangan',
        'Di bawah atap kaca atau samping tiang listrik',
        'Masuk lagi ke kelas ambil mainan',
      ],
      correctIndex: 0,
      explanation: 'Tunggu di Titik Kumpul lapangan bersama guru dan teman.',
    },
  },
  smp: {
    floor5: {
      floor: 'floor5',
      title: 'Kuis Kelas 1 (SMP)',
      question: 'Mengapa harus menjauhi jendela kaca dan lemari tinggi saat gempa?',
      options: [
        'Kaca bisa pecah dan lemari berisiko roboh menimpa',
        'Jendela memantulkan suara sirene lebih keras',
        'Agar papan tulis lebih terang',
      ],
      correctIndex: 0,
      explanation: 'Pecahan kaca dan lemari roboh adalah penyebab utama cedera di kelas.',
    },
    floor3: {
      floor: 'floor3',
      title: 'Kuis Koridor (SMP)',
      question: 'Mengapa sakelar listrik koridor dimatikan sebelum keluar?',
      options: [
        'Menghemat biaya listrik',
        'Mencegah korsleting dan percikan api',
        'Supaya bel berbunyi otomatis',
      ],
      correctIndex: 1,
      explanation: 'Memutus listrik mencegah sengatan dan kebakaran pascagempa.',
    },
    floor1: {
      floor: 'floor1',
      title: 'Kuis Lapangan (SMP)',
      question: 'Langkah penting saat tiba di Titik Kumpul lapangan?',
      options: [
        'Lapor ke guru, cek kelengkapan teman, siapkan P3K UKS',
        'Langsung pulang sendiri tanpa melapor',
        'Berkerumun di depan tembok kelas',
      ],
      correctIndex: 0,
      explanation: 'Pendataan di Titik Kumpul memastikan tidak ada teman yang tertinggal.',
    },
  },
  sma: {
    floor5: {
      floor: 'floor5',
      title: 'Kuis Kelas 1 (SMA)',
      question: 'Protokol tepat saat gelombang S mengguncang ruang kelas?',
      options: [
        'Segera lari menembus koridor',
        'Drop, Cover, Hold On di kolong meja hingga reda lalu evakuasi',
        'Amankan laptop dulu sebelum merunduk',
      ],
      correctIndex: 1,
      explanation: 'Sebagian besar cedera terjadi saat berlari ketika bangunan masih bergoyang.',
    },
    floor3: {
      floor: 'floor3',
      title: 'Kuis Koridor (SMA)',
      question: 'Sikap tim saat melewati balok plafon rendah di koridor?',
      options: [
        'Berjalan tegak cepat',
        'Merunduk, lindungi kepala, pilih jalur aman & beri aba-aba',
        'Cari jalan pintas menembus jendela kaca',
      ],
      correctIndex: 1,
      explanation: 'Jaga postur rendah dan beri aba-aba agar rombongan aman melintas.',
    },
    floor1: {
      floor: 'floor1',
      title: 'Kuis Lapangan (SMA)',
      question: 'Mengapa Titik Kumpul berada di lapangan terbuka jauh dari gedung?',
      options: [
        'Aman dari puing susulan & mudah dijangkau tim medis/UKS',
        'Lebih cepat keluar ke jalan raya',
        'Agar suara alarm terdengar dari luar pagar',
      ],
      correctIndex: 0,
      explanation: 'Lapangan terbuka aman dari runtuhan susulan dan memudahkan koordinasi.',
    },
  },
};

export interface PreparednessItem {
  id: string;
  label: string;
  detail: string;
}

export const PREPAREDNESS_CHECKLIST: readonly PreparednessItem[] = [
  {
    id: 'tas_siaga',
    label: 'Tas Siaga Bencana (Go-Bag) siap di dekat pintu',
    detail: 'Air minum, senter, peluit, baterai cadangan, dokumen penting, dan obat pribadi.',
  },
  {
    id: 'rute_evakuasi',
    label: 'Kenali jalur tangga darurat & Titik Kumpul terdekat',
    detail: 'Pastikan seluruh anggota keluarga/tim tahu minimal 2 rute keluar tanpa lift.',
  },
  {
    id: 'amankan_perabot',
    label: 'Ikat/kunci lemari tinggi & benda berat di dinding',
    detail: 'Mencegah lemari atau rak buku tumbang menimpa penghuni saat guncangan kuat.',
  },
  {
    id: 'panel_gas_listrik',
    label: 'Tahu lokasi katup gas, sakelar utama, dan MCB',
    detail: 'Latih cara mematikan gas serta listrik dengan cepat pascagempa.',
  },
  {
    id: 'kotak_p3k',
    label: 'Kotak P3K & APAR mudah dijangkau',
    detail: 'Periksa masa kedaluwarsa obat, perban, serta tekanan tabung APAR secara berkala.',
  },
  {
    id: 'kontak_darurat',
    label: 'Daftar kontak darurat & titik temu keluarga',
    detail: 'Simpan nomor darurat lokal dan sepakati lokasi kumpul jika sinyal seluler terputus.',
  },
];

export const STUDENT_PREPAREDNESS_CHECKLIST: readonly PreparednessItem[] = [
  {
    id: 'tas_sekolah_siaga',
    label: 'Siapkan botol minum, peluit kecil & kartu identitas di tas sekolah',
    detail: 'Membantu bertahan & mudah dikenali guru apabila harus menunggu di lapangan sekolah.',
  },
  {
    id: 'kenali_jalur_kelas',
    label: 'Hafalkan pintu kelas, jalur koridor & rute ke lapangan',
    detail: 'Jika ada rintangan di koridor, kamu tahu sisi jalur aman untuk melintas menuju lapangan.',
  },
  {
    id: 'hafal_dcho',
    label: 'Praktikkan Drop, Cover, Hold On di bawah meja belajar',
    detail: 'Merunduk, lindungi kepala & leher dengan lengan, serta pegang kaki meja sampai getaran berhenti.',
  },
  {
    id: 'jauhi_kaca_lemari',
    label: 'Jauhi jendela kaca, papan gantung, dan rak buku tinggi saat bergetar',
    detail: 'Posisi paling aman saat jam pelajaran adalah di sisi dalam ruang dekat meja kokoh.',
  },
  {
    id: 'tolong_teman_uks',
    label: 'Ajak teman sekelas & lapor ke guru/UKS di Titik Kumpul',
    detail: 'Jangan meninggalkan teman yang panik atau terluka; bergerak teratur tanpa dorong-dorongan.',
  },
  {
    id: 'nomor_orangtua',
    label: 'Hafalkan nomor telepon orang tua & titik jemput resmi sekolah',
    detail: 'Tunggu di lapangan Titik Kumpul sampai guru menyerahkan siswa ke orang tua dengan aman.',
  },
];

export const TSUNAMI_PREPAREDNESS_CHECKLIST: readonly PreparednessItem[] = [
  {
    id: 'tsunami_rute_tinggi',
    label: 'Kenali jalur evakuasi & titik kumpul dataran tinggi (≥ 20 m)',
    detail: 'Pastikan seluruh keluarga hafal rute tercepat menuju bukit atau bangunan tinggi aman.',
  },
  {
    id: 'tsunami_tanda_alam',
    label: 'Waspadai gempa kuat lama & air laut surut tiba-tiba',
    detail: 'Jangan menunggu sirene jika gempa terasa lama atau laut surut—segera lari menjauhi pantai.',
  },
  {
    id: 'tsunami_tas_pesisir',
    label: 'Siapkan Tas Siaga Pesisir (air, senter, peluit, dokumen penting)',
    detail: 'Letakkan di dekat pintu agar mudah dibawa saat evakuasi cepat.',
  },
  {
    id: 'tsunami_jangan_kembali',
    label: 'Jangan turun ke pantai sebelum otoritas menyatakan aman',
    detail: 'Gelombang susulan dapat datang berkali-kali dan lebih besar dari gelombang pertama.',
  },
  {
    id: 'tsunami_bantu_lansia',
    label: 'Sepakati titik temu & pembagian pendamping lansia/anak',
    detail: 'Ajak warga sekitar yang rentan saat bergerak bersama menuju perbukitan.',
  },
];

export const HOUSE_PREPAREDNESS_CHECKLIST: readonly PreparednessItem[] = [
  {
    id: 'house_tas_siaga',
    label: 'Siapkan 1 Tas Siaga Bencana Keluarga di dekat pintu keluar',
    detail: 'Isi air minum, P3K, senter, peluit, dokumen kedap air, dan makanan siap santap.',
  },
  {
    id: 'house_katup_gas',
    label: 'Tahu letak katup regulator LPG & panel MCB listrik rumah',
    detail: 'Segera matikan gas dan listrik setelah gempa reda untuk mencegah kebakaran.',
  },
  {
    id: 'house_meja_kokoh',
    label: 'Tetapkan area berlindung aman jauh dari kaca & lemari tinggi',
    detail: 'Latih seluruh keluarga melakukan Drop, Cover, Hold On di bawah meja makan atau kerja yang kokoh.',
  },
  {
    id: 'house_pendamping_lansia',
    label: 'Pembagian peran pendampingan lansia & anak saat evakuasi',
    detail: 'Lansia dan anak perlu dipandu perlahan agar tidak terpisah di lorong atau teras gelap.',
  },
  {
    id: 'house_titik_halaman',
    label: 'Sepakati Titik Kumpul Keluarga di halaman terbuka bebas kabel',
    detail: 'Jauhi pagar beton rapuh, tiang listrik, dan atap genteng setelah keluar rumah.',
  },
];

const PREP_CHECKLIST_STORAGE_KEY = 'simulasi_gempa_kuat_prep_v1';

export function loadPreparednessChecklist(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(PREP_CHECKLIST_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out: Record<string, boolean> = {};
    for (const item of [
      ...PREPAREDNESS_CHECKLIST,
      ...STUDENT_PREPAREDNESS_CHECKLIST,
      ...TSUNAMI_PREPAREDNESS_CHECKLIST,
      ...HOUSE_PREPAREDNESS_CHECKLIST,
    ]) {
      out[item.id] = Boolean(parsed[item.id]);
    }
    return out;
  } catch {
    return {};
  }
}

export function savePreparednessChecklist(state: Record<string, boolean>): void {
  try {
    localStorage.setItem(PREP_CHECKLIST_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export interface ScenarioConfig {
  id: ScenarioId;
  title: string;
  shortLabel: string;
  durationHint: string;
  description: string;
  startFloor: FloorId;
  targetGoal: 'stairs_to_floor3' | 'stairs_to_floor1' | 'assembly_point';
  chapterIndex: number; // 0 for campaign, 1..3 for individual scenarios
  npcTotal: number;
}

export const SCENARIO_CONFIGS: readonly ScenarioConfig[] = [
  {
    id: 'campaign',
    title: 'Simulasi Penuh 5 Lt.',
    shortLabel: 'Lt. 5 → Titik Kumpul',
    durationHint: '6–10 mnt',
    description:
      'Eksplorasi gedung 5 lantai beserta ruangan sayap: evakuasi 11 rekan lewat tangga darurat hingga Titik Kumpul.',
    startFloor: 'floor5',
    targetGoal: 'assembly_point',
    chapterIndex: 0,
    npcTotal: 11,
  },
  {
    id: 'chapter1',
    title: 'Zona Atas · Lt. 5–4',
    shortLabel: 'Kantor, Rapat & NOC',
    durationHint: '3–4 mnt',
    description:
      'Lt. 5 & sayap rapat timur, tutup gas, lalu turun ke Lt. 4 Server & ruang NOC hingga tangga Lt. 3.',
    startFloor: 'floor5',
    targetGoal: 'stairs_to_floor3',
    chapterIndex: 1,
    npcTotal: 4,
  },
  {
    id: 'chapter2',
    title: 'Zona Tengah · Lt. 3–2',
    shortLabel: 'Klinik, Rawat & Arsip',
    durationHint: '3–4 mnt',
    description:
      'Lt. 3 klinik & ruang rawat, APAR di Arsip & dokumentasi Lt. 2, matikan MCB lobby, dan hadapi gempa susulan.',
    startFloor: 'floor3',
    targetGoal: 'stairs_to_floor1',
    chapterIndex: 2,
    npcTotal: 5,
  },
  {
    id: 'chapter3',
    title: 'Zona Bawah · Lt. 1',
    shortLabel: 'Lobby, Kafe & Halaman',
    durationHint: '2–3 mnt',
    description:
      'Tarik tuas fail-safe, evakuasi tamu lobby & ruang tunggu timur, buka pintu utama, dan jauhi kabel listrik.',
    startFloor: 'floor1',
    targetGoal: 'assembly_point',
    chapterIndex: 3,
    npcTotal: 2,
  },
];

export function getScenarioConfig(id: ScenarioId = 'campaign'): ScenarioConfig {
  return SCENARIO_CONFIGS.find((s) => s.id === id) ?? SCENARIO_CONFIGS[0];
}

export interface CampaignProgress {
  unlockedChapter: number; // 1..3 (campaign & chapter 1 always unlocked)
  bestScore: number;
  bestTime: number;
}

const PROGRESS_STORAGE_KEY = 'simulasi_gempa_kuat_campaign_v1';

export function loadCampaignProgress(): CampaignProgress {
  try {
    const raw = localStorage.getItem(PROGRESS_STORAGE_KEY);
    if (!raw) {
      return { unlockedChapter: 1, bestScore: 0, bestTime: 0 };
    }
    const parsed = JSON.parse(raw) as Partial<CampaignProgress>;
    return {
      unlockedChapter: clamp(Math.round(parsed.unlockedChapter ?? 1), 1, 3),
      bestScore: Math.max(0, Math.round(parsed.bestScore ?? 0)),
      bestTime: Math.max(0, Math.round(parsed.bestTime ?? 0)),
    };
  } catch {
    return { unlockedChapter: 1, bestScore: 0, bestTime: 0 };
  }
}

export function saveCampaignProgress(next: CampaignProgress): void {
  try {
    localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
}

export interface PhaseDefinition {
  id: QuakePhase;
  label: string;
  hint: string;
  duration: number;
  baseIntensity: number;
  peakIntensity: number;
  baseMagnitude: number;
  peakMagnitude: number;
  directionX: number;
  directionZ: number;
  powerState: 'on' | 'flicker' | 'emergency';
  isShakingHazard: boolean;
}

export interface MagnitudePreset {
  value: number;
  label: string;
  difficulty: string;
  mmiLevel: 6 | 7 | 8 | 9;
  damageTier: 1 | 2 | 3 | 4;
  medkitCount: number;
  intensityScale: number;
  damageScale: number;
  aftershock1: number;
  aftershock2: number;
  debrisRateScale: number;
  crackDensity: number;
  glassBreakFraction: number;
  wallBreachEnabled: boolean;
  scatterForceScale: number;
  ceilingDropCount: number;
  dustDensityScale: number;
  blackoutIntensity: number;
  exteriorDamageScale: number;
}

export const MAGNITUDE_PRESETS: readonly MagnitudePreset[] = [
  {
    value: 6.0,
    label: 'M 6.0',
    difficulty: 'Ringan',
    mmiLevel: 6,
    damageTier: 1,
    medkitCount: 3,
    intensityScale: 0.48,
    damageScale: 0.55,
    aftershock1: 4.6,
    aftershock2: 4.9,
    debrisRateScale: 0.55,
    crackDensity: 0.28,
    glassBreakFraction: 0.22,
    wallBreachEnabled: false,
    scatterForceScale: 0.38,
    ceilingDropCount: 1,
    dustDensityScale: 0.28,
    blackoutIntensity: 0.22,
    exteriorDamageScale: 0.25,
  },
  {
    value: 7.4,
    label: 'M 7.4',
    difficulty: 'Kuat',
    mmiLevel: 7,
    damageTier: 2,
    medkitCount: 5,
    intensityScale: 0.72,
    damageScale: 0.78,
    aftershock1: 5.6,
    aftershock2: 5.9,
    debrisRateScale: 0.8,
    crackDensity: 0.56,
    glassBreakFraction: 0.5,
    wallBreachEnabled: false,
    scatterForceScale: 0.75,
    ceilingDropCount: 3,
    dustDensityScale: 0.56,
    blackoutIntensity: 0.48,
    exteriorDamageScale: 0.52,
  },
  {
    value: 8.2,
    label: 'M 8.2',
    difficulty: 'Sangat Kuat',
    mmiLevel: 8,
    damageTier: 3,
    medkitCount: 8,
    intensityScale: 0.86,
    damageScale: 0.9,
    aftershock1: 6.2,
    aftershock2: 6.5,
    debrisRateScale: 0.92,
    crackDensity: 0.82,
    glassBreakFraction: 0.78,
    wallBreachEnabled: false,
    scatterForceScale: 1.12,
    ceilingDropCount: 6,
    dustDensityScale: 0.82,
    blackoutIntensity: 0.78,
    exteriorDamageScale: 0.8,
  },
  {
    value: 9.1,
    label: 'M 9.1',
    difficulty: 'Ekstrem',
    mmiLevel: 9,
    damageTier: 4,
    medkitCount: 12,
    intensityScale: 1.0,
    damageScale: 1.0,
    aftershock1: 6.8,
    aftershock2: 7.1,
    debrisRateScale: 1.0,
    crackDensity: 1.0,
    glassBreakFraction: 1.0,
    wallBreachEnabled: true,
    scatterForceScale: 1.5,
    ceilingDropCount: 10,
    dustDensityScale: 1.0,
    blackoutIntensity: 1.0,
    exteriorDamageScale: 1.0,
  },
];

export const DEFAULT_MAGNITUDE = 9.1;

export function getMagnitudePreset(targetMagnitude = DEFAULT_MAGNITUDE): MagnitudePreset {
  let best = MAGNITUDE_PRESETS[MAGNITUDE_PRESETS.length - 1];
  let bestDiff = Math.abs(targetMagnitude - best.value);
  for (const preset of MAGNITUDE_PRESETS) {
    const diff = Math.abs(targetMagnitude - preset.value);
    if (diff < bestDiff) {
      best = preset;
      bestDiff = diff;
    }
  }
  return best;
}

export interface MagnitudeTaskDifficulty {
  damageTier: 1 | 2 | 3 | 4;
  /** Multiplier applied to interactive hold durations (0.72x at M 6.0 -> 1.18x at M 9.1). */
  holdDurationScale: number;
  /** Whether the school classroom door jams and needs breaching. */
  schoolDoorJammed: boolean;
  /** Whether the school corridor electrical panel needs shutting off. */
  schoolPowerTaskActive: boolean;
  /** Secondary building mitigation tasks gated by magnitude tier. */
  buildingLiftLockActive: boolean;
  buildingUpsTaskActive: boolean;
  buildingSpillMarkActive: boolean;
  buildingDoorLatchActive: boolean;
  buildingWireBarrierActive: boolean;
  /** Whether heavy collapsed rubble/barricade obstacles appear in corridors. */
  corridorRubbleActive: boolean;
}

/**
 * Scales task complexity, door jams, secondary utility shutoffs, and corridor obstacles
 * across M 6.0 (Ringan) -> M 7.4 (Kuat) -> M 8.2 (Sangat Kuat) -> M 9.1 (Ekstrem).
 */
export function getMagnitudeTaskDifficulty(targetMagnitude = DEFAULT_MAGNITUDE): MagnitudeTaskDifficulty {
  const tier = getMagnitudePreset(targetMagnitude).damageTier;
  return {
    damageTier: tier,
    holdDurationScale: tier === 1 ? 0.72 : tier === 2 ? 0.88 : tier === 3 ? 1.0 : 1.18,
    schoolDoorJammed: tier >= 2,
    schoolPowerTaskActive: tier >= 2,
    buildingLiftLockActive: tier >= 3,
    buildingUpsTaskActive: tier >= 3,
    buildingSpillMarkActive: tier >= 2,
    buildingDoorLatchActive: tier >= 2,
    buildingWireBarrierActive: tier >= 2,
    corridorRubbleActive: tier >= 2,
  };
}

export interface EarthquakeDamageProfile {
  magnitude: number;
  mmiLevel: 6 | 7 | 8 | 9;
  damageTier: 1 | 2 | 3 | 4;
  medkitCount: number;
  /** Visible wall damage layers based on current seismic phase progression (0..damageTier). */
  activeWallTier: 0 | 1 | 2 | 3 | 4;
  /** Visible window crack/shatter layers based on current seismic phase progression (0..damageTier). */
  activeGlassTier: 0 | 1 | 2 | 3 | 4;
  showBreachHoles: boolean;
  /** Normalized 0..1 fraction of dynamic props eligible to topple/throw off surfaces. */
  propScatterFraction: number;
  scatterForceScale: number;
  ceilingDropTarget: number;
  /** Normalized 0..1 indoor dust haze opacity scaled by magnitude and phase progression. */
  dustOpacity: number;
  /** Normalized 0..1 blackout/flicker depth scaled by magnitude and phase progression. */
  powerFlickerDepth: number;
  /** Normalized 0..1 exterior courtyard damage scale (rubble, asphalt cracks, streetlamp tilt). */
  exteriorDamageScale: number;
}

export function computeEarthquakeDamageProfile(
  targetMagnitude: number,
  phase: QuakePhase,
  phaseProgress: number,
): EarthquakeDamageProfile {
  const preset = getMagnitudePreset(targetMagnitude);
  const clampedP = Math.max(0, Math.min(1, phaseProgress));
  let progressionScale = 0;

  if (phase === 'calm' || phase === 'seated_work') {
    progressionScale = 0;
  } else if (phase === 'p_wave') {
    progressionScale = 0.28 + clampedP * 0.22;
  } else if (phase === 's_wave') {
    progressionScale = 0.52 + clampedP * 0.48;
  } else {
    progressionScale = 1.0;
  }

  const rawTier = Math.round(preset.damageTier * progressionScale);
  const activeWallTier = Math.max(0, Math.min(preset.damageTier, rawTier)) as 0 | 1 | 2 | 3 | 4;
  const activeGlassTier =
    phase === 'p_wave' && clampedP < 0.5
      ? (0 as const)
      : (Math.max(0, Math.min(preset.damageTier, Math.ceil(preset.damageTier * progressionScale))) as 0 | 1 | 2 | 3 | 4);

  const showBreachHoles =
    preset.wallBreachEnabled && activeWallTier >= 4;

  const propScatterFraction =
    progressionScale <= 0
      ? 0
      : Math.min(1, preset.crackDensity * Math.min(1, progressionScale * 1.15));

  const ceilingDropTarget =
    phase === 'calm' || phase === 'seated_work'
      ? 0
      : phase === 'p_wave'
        ? Math.min(1, Math.floor(preset.ceilingDropCount * 0.25))
        : Math.max(1, Math.round(preset.ceilingDropCount * (phase === 's_wave' ? 0.35 + clampedP * 0.65 : 1)));

  const dustPhaseFactor =
    phase === 'calm' || phase === 'seated_work'
      ? 0
      : phase === 'p_wave'
        ? 0.25 + clampedP * 0.2
        : phase === 's_wave'
          ? 0.55 + clampedP * 0.45
          : phase === 'aftershock_1' || phase === 'aftershock_2'
            ? 0.85
            : 0.58;

  const dustOpacity = Math.min(1, preset.dustDensityScale * dustPhaseFactor);
  const powerFlickerDepth =
    progressionScale <= 0 ? 0 : Math.min(1, preset.blackoutIntensity * progressionScale);
  const exteriorDamageScale =
    progressionScale <= 0 ? 0 : Math.min(1, preset.exteriorDamageScale * progressionScale);

  return {
    magnitude: preset.value,
    mmiLevel: preset.mmiLevel,
    damageTier: preset.damageTier,
    medkitCount: preset.medkitCount,
    activeWallTier,
    activeGlassTier,
    showBreachHoles,
    propScatterFraction,
    scatterForceScale: preset.scatterForceScale,
    ceilingDropTarget,
    dustOpacity,
    powerFlickerDepth,
    exteriorDamageScale,
  };
}

export const CALM_PHASE_DURATION = 45.0;

export const PHASE_TIMELINE: readonly PhaseDefinition[] = [
  {
    id: 'calm',
    label: 'Normal',
    hint: 'Amati meja kokoh, jauhi kaca',
    duration: CALM_PHASE_DURATION,
    baseIntensity: 0,
    peakIntensity: 0.04,
    baseMagnitude: 0.0,
    peakMagnitude: 0.9,
    directionX: 1,
    directionZ: 0.2,
    powerState: 'on',
    isShakingHazard: false,
  },
  {
    id: 'p_wave',
    label: 'Gelombang P',
    hint: 'Gempa! Berlindung bawah meja',
    duration: 5.5,
    baseIntensity: 0.14,
    peakIntensity: 0.44,
    baseMagnitude: 3.4,
    peakMagnitude: 5.4,
    directionX: 0.35,
    directionZ: 0.94,
    powerState: 'flicker',
    isShakingHazard: false,
  },
  {
    id: 's_wave',
    label: 'Gempa Utama',
    hint: 'Merunduk & tahan bertahan!',
    duration: 18.0,
    baseIntensity: 0.65,
    peakIntensity: 1.0,
    baseMagnitude: 6.8,
    peakMagnitude: 9.1,
    directionX: 1.0,
    directionZ: 0.42,
    powerState: 'flicker',
    isShakingHazard: true,
  },
  {
    id: 'aftershock_calm_1',
    label: 'Evakuasi',
    hint: 'Pintu macet! Dobrak keluar',
    duration: 24.0,
    baseIntensity: 0.06,
    peakIntensity: 0.12,
    baseMagnitude: 1.8,
    peakMagnitude: 2.8,
    directionX: -0.6,
    directionZ: 0.8,
    powerState: 'emergency',
    isShakingHazard: false,
  },
  {
    id: 'aftershock_1',
    label: 'Gempa Susulan',
    hint: 'Gempa susulan! Merunduk & lindungi kepala',
    duration: 11.0,
    baseIntensity: 0.48,
    peakIntensity: 0.84,
    baseMagnitude: 5.6,
    peakMagnitude: 6.8,
    directionX: -0.5,
    directionZ: 0.86,
    powerState: 'emergency',
    isShakingHazard: true,
  },
  {
    id: 'aftershock_calm_2',
    label: 'Evakuasi',
    hint: 'Tangga Darurat (Hijau) — Jauhi Lift!',
    duration: 15.0,
    baseIntensity: 0.05,
    peakIntensity: 0.1,
    baseMagnitude: 1.6,
    peakMagnitude: 2.4,
    directionX: 0.7,
    directionZ: -0.7,
    powerState: 'emergency',
    isShakingHazard: false,
  },
  {
    id: 'aftershock_2',
    label: 'Gempa Susulan',
    hint: 'Susulan kuat! Lindungi kepala',
    duration: 10.0,
    baseIntensity: 0.52,
    peakIntensity: 0.88,
    baseMagnitude: 5.9,
    peakMagnitude: 7.1,
    directionX: 0.78,
    directionZ: -0.62,
    powerState: 'emergency',
    isShakingHazard: true,
  },
];

export const TOTAL_QUAKE_DURATION = PHASE_TIMELINE.reduce(
  (sum, phase) => sum + phase.duration,
  0,
);

export interface QuakeSample {
  phase: QuakePhase;
  label: string;
  hint: string;
  elapsed: number;
  phaseElapsed: number;
  phaseProgress: number;
  totalProgress: number;
  intensity: number; // 0..1
  magnitude: number; // 0..9.1
  directionX: number;
  directionZ: number;
  powerState: 'on' | 'flicker' | 'emergency';
  isShakingHazard: boolean;
  evacuationOpen: boolean;
  isComplete: boolean;
}

export interface AxisBox {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY?: number;
  maxY?: number;
  floor?: FloorId;
  label?: string;
}

export interface WalkableZone3D extends AxisBox {
  y: number;
  rampAxis?: 'x' | 'z';
  yStart?: number;
  yEnd?: number;
}

export interface ShelterZone extends AxisBox {
  topY: number;
  baseY?: number;
}

export interface SeismicNoiseSample {
  x: number;
  y: number;
  z: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  seismographSignal: number;
}

export type SafetyRank = 'S' | 'A' | 'B' | 'C';

export const WORK_SESSION_DURATION = 60;

export interface WorkSessionSnapshot {
  active: boolean;
  elapsed: number;
  duration: number;
  tasksCompleted: [boolean, boolean, boolean];
  warningTriggered: boolean;
}

export interface DecisionLogEntry {
  id: string;
  floor: FloorId;
  title: string;
  choiceLabel: string;
  isSafe: boolean;
  impactText: string;
  lesson: string;
}

export interface DecisionLogInput {
  workTasksDoneCount: number;
  dropCoverHold: boolean;
  stayedInsideDuringPeak: boolean;
  avoidedElevator: boolean;
  npc1Saved: boolean;
  hazardsCleared: number;
  hazardsTotal: number;
  protectedDuringAftershock: boolean;
  aftershockOccurred: boolean;
  hasGoBag: boolean;
  npcsSaved: number;
  npcsTotal: number;
  completed: boolean;
}

export interface PrologChecklist {
  inspectedDesk: boolean;
  inspectedWindow: boolean;
  inspectedDoor: boolean;
}

export interface FocusStepInput {
  currentFocus: number;
  dt: number;
  inShelter: boolean;
  isHoldingOn: boolean;
  isProtectingHead: boolean;
  isShakingHazard: boolean;
  isAftershock: boolean;
  isSprinting: boolean;
  isDarkEmergency: boolean;
  inDangerZone: boolean;
  inCourtyard: boolean;
}

export interface SafetyChecklist {
  dropCoverHold: boolean;
  stayedInsideDuringPeak: boolean;
  protectedDuringAftershock: boolean;
  avoidedElevator: boolean;
  neutralizedHazards: boolean;
  rescuedSurvivors: boolean;
  reachedAssemblyPoint: boolean;
}

export interface SplitTimePoint {
  distanceM: number;
  elapsedSec: number;
}

export interface RunStats {
  scenarioId: ScenarioId;
  survivedTime: number;
  peakMagnitude: number;
  shelterAccuracy: number; // 0..100 integer
  damageTaken: number;
  hitsTaken: number;
  finalHealth: number;
  finalFocus: number;
  minFocus: number;
  completed: boolean;
  safetyScore: number; // 0..100
  safetyRank: SafetyRank;
  safetyGrade: string;
  npcsSaved: number;
  npcsTotal: number;
  hazardsCleared: number;
  hazardsTotal: number;
  workTasksCompleted: number;
  reachedFloor: FloorId;
  checklist: SafetyChecklist;
  decisionLog: DecisionLogEntry[];
  challengeMode?: ChallengeMode;
  studentGrade?: StudentGrade;
  quizCorrect?: number;
  quizTotal?: number;
  roleBonus?: number;
  timeBonus?: number;
  hazardsSpotted?: number;
  hazardsSpotTotal?: number;
  timeline?: TimelineEventEntry[];
  splitTimes?: SplitTimePoint[];
  distanceTraveled?: number;
  hazardMap?: HazardMapPoint[];
  routeReplay?: import('./routeReplay').RouteReplayData;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Evaluates baseline earthquake timeline scaled by chosen target magnitude preset (M 6.0 - M 9.1).
 */
export function evaluateEarthquake(
  elapsed: number,
  targetMagnitude = DEFAULT_MAGNITUDE,
): QuakeSample {
  const t = Math.max(0, elapsed);
  const preset = getMagnitudePreset(targetMagnitude);
  const magScale = preset.value / 9.1;
  let cursor = 0;

  for (const phase of PHASE_TIMELINE) {
    const end = cursor + phase.duration;
    if (t < end) {
      const phaseElapsed = t - cursor;
      const p = clamp(phaseElapsed / phase.duration, 0, 1);

      let envelope = 0;
      if (phase.id === 'calm') {
        envelope = smoothstep(0.85, 1.0, p);
      } else if (phase.id === 'p_wave') {
        envelope = smoothstep(0.0, 0.85, p);
      } else if (phase.id === 's_wave') {
        const rise = smoothstep(0.0, 0.18, p);
        const fall = 1 - smoothstep(0.82, 1.0, p) * 0.6;
        const pulse =
          0.82 +
          0.18 * Math.sin(p * Math.PI * 4.2 - 0.5) * (1 - p * 0.15);
        envelope = clamp(rise * fall * pulse, 0, 1);
      } else if (phase.id === 'aftershock_calm_1' || phase.id === 'aftershock_calm_2') {
        envelope = 0.4 + 0.4 * Math.cos(p * Math.PI * 2);
      } else {
        const rise = smoothstep(0.0, 0.18, p);
        const fall = 1 - smoothstep(0.72, 1.0, p) * 0.75;
        const pulse = 0.86 + 0.14 * Math.sin(p * Math.PI * 2.8);
        envelope = clamp(rise * fall * pulse, 0, 1);
      }

      const rawIntensity =
        phase.baseIntensity +
        (phase.peakIntensity - phase.baseIntensity) * envelope;
      const intensity =
        phase.id === 'calm' ? rawIntensity : rawIntensity * preset.intensityScale;

      let baseMag = phase.baseMagnitude * magScale;
      let peakMag = phase.peakMagnitude * magScale;
      if (phase.id === 's_wave') {
        baseMag = Math.max(3.6, preset.value - 2.3);
        peakMag = preset.value;
      } else if (phase.id === 'aftershock_1') {
        baseMag = Math.max(3.2, preset.aftershock1 - 1.2);
        peakMag = preset.aftershock1;
      } else if (phase.id === 'aftershock_2') {
        baseMag = Math.max(3.4, preset.aftershock2 - 1.2);
        peakMag = preset.aftershock2;
      } else if (phase.id === 'calm') {
        baseMag = phase.baseMagnitude;
        peakMag = phase.peakMagnitude;
      }

      const magnitude = baseMag + (peakMag - baseMag) * envelope;

      let label = phase.label;
      let hint = phase.hint;
      if (phase.id === 'p_wave') {
        hint = `Gempa M ${preset.value.toFixed(1)}! Berlindung bawah meja`;
      } else if (phase.id === 's_wave') {
        label = `Gempa Utama M ${preset.value.toFixed(1)}`;
      } else if (phase.id === 'aftershock_1') {
        label = `Gempa Susulan M ${preset.aftershock1.toFixed(1)}`;
        hint = `Susulan M ${preset.aftershock1.toFixed(1)}! Merunduk & lindungi kepala`;
      } else if (phase.id === 'aftershock_2') {
        label = `Gempa Susulan M ${preset.aftershock2.toFixed(1)}`;
        hint = `Susulan M ${preset.aftershock2.toFixed(1)}! Lindungi kepala`;
      }

      let powerState = phase.powerState;
      if (phase.id === 's_wave' && p > 0.28) {
        powerState = 'emergency';
      }

      const evacuationOpen =
        phase.id !== 'calm' && phase.id !== 'p_wave' && phase.id !== 's_wave';

      return {
        phase: phase.id,
        label,
        hint,
        elapsed: t,
        phaseElapsed,
        phaseProgress: p,
        totalProgress: clamp(t / TOTAL_QUAKE_DURATION, 0, 1),
        intensity: clamp(intensity, 0, 1),
        magnitude: Number(clamp(magnitude, 0, preset.value).toFixed(1)),
        directionX: phase.directionX,
        directionZ: phase.directionZ,
        powerState,
        isShakingHazard: phase.isShakingHazard,
        evacuationOpen,
        isComplete: false,
      };
    }
    cursor = end;
  }

  return {
    phase: 'resolved',
    label: 'Evakuasi Lanjutan',
    hint: 'Jauhi bahaya! Menuju tangga atau Titik Kumpul',
    elapsed: t,
    phaseElapsed: 0,
    phaseProgress: 1,
    totalProgress: 1,
    intensity: 0.05,
    magnitude: 1.6,
    directionX: 0.2,
    directionZ: -0.2,
    powerState: 'emergency',
    isShakingHazard: false,
    evacuationOpen: true,
    isComplete: true,
  };
}

/**
 * Night-time aftershock variation timeline:
 * - Emergency lighting remains active throughout the entire run (night blackout mood).
 * - Keeps the 45s initial readiness inspection window, main P-wave/S-wave trigger,
 *   then drives shorter calm windows and varied periodic night aftershock waves with
 *   a brief pre-tremor warning before strong shaking peaks.
 */
export function evaluateNightAftershockQuake(
  elapsed: number,
  targetMagnitude = DEFAULT_MAGNITUDE,
): QuakeSample {
  const t = Math.max(0, elapsed);
  const preset = getMagnitudePreset(targetMagnitude);

  if (t < 68) {
    const base = evaluateEarthquake(t, targetMagnitude);
    return {
      ...base,
      powerState: 'emergency',
      hint:
        base.phase === 'calm'
          ? 'Malam hari & listrik padam! Cek meja kokoh, jendela & pintu sebelum susulan'
          : base.hint,
    };
  }

  const afterStart = t - 68;
  const cycleDuration = 28;
  const cycleIdx = Math.floor(afterStart / cycleDuration);
  const cycleElapsed = afterStart % cycleDuration;
  const isStrongEvenWave = cycleIdx % 2 === 1;
  const peakMag = isStrongEvenWave
    ? preset.aftershock2
    : Math.max(4.4, Number((preset.aftershock1 + 0.2).toFixed(1)));

  // 0..13s: dim-light evacuation window between aftershocks
  if (cycleElapsed < 13) {
    return {
      phase: isStrongEvenWave ? 'aftershock_calm_2' : 'aftershock_calm_1',
      label: 'Evakuasi Malam (Lampu Darurat)',
      hint: 'Lampu darurat redup — ikuti jalur panah hijau & bersiap hadapi susulan',
      elapsed: t,
      phaseElapsed: cycleElapsed,
      phaseProgress: cycleElapsed / 13,
      totalProgress: clamp(t / TOTAL_QUAKE_DURATION, 0, 1),
      intensity: 0.06 * preset.intensityScale,
      magnitude: 2.2,
      directionX: cycleIdx % 2 === 0 ? 0.45 : -0.45,
      directionZ: -0.35,
      powerState: 'emergency',
      isShakingHazard: false,
      evacuationOpen: true,
      isComplete: false,
    };
  }

  // 13..15.5s: brief night pre-tremor warning cue
  if (cycleElapsed < 15.5) {
    const p = (cycleElapsed - 13) / 2.5;
    return {
      phase: isStrongEvenWave ? 'aftershock_2' : 'aftershock_1',
      label: 'Getaran Awal Susulan Malam',
      hint: 'Getaran awal terasa! Berhenti, merunduk & lindungi kepala sekarang',
      elapsed: t,
      phaseElapsed: cycleElapsed - 13,
      phaseProgress: p,
      totalProgress: clamp(t / TOTAL_QUAKE_DURATION, 0, 1),
      intensity: clamp((0.18 + 0.16 * p) * preset.intensityScale, 0, 1),
      magnitude: Number(clamp(3.1 + 1.1 * p, 0, preset.value).toFixed(1)),
      directionX: -0.58,
      directionZ: 0.72,
      powerState: 'emergency',
      isShakingHazard: false,
      evacuationOpen: true,
      isComplete: false,
    };
  }

  // 15.5..26s: active night aftershock shaking peak
  if (cycleElapsed < 26) {
    const p = (cycleElapsed - 15.5) / 10.5;
    const env = smoothstep(0, 0.18, p) * (1 - smoothstep(0.76, 1.0, p) * 0.72);
    const waveShape = 0.85 + 0.15 * Math.sin(p * Math.PI * 5);
    const mag = Math.max(3.6, peakMag - 1.3) + 1.3 * env;
    return {
      phase: isStrongEvenWave ? 'aftershock_2' : 'aftershock_1',
      label: `Susulan Malam M ${peakMag.toFixed(1)}`,
      hint: `Gempa susulan malam M ${peakMag.toFixed(1)}! Tahan [E] & lindungi kepala`,
      elapsed: t,
      phaseElapsed: cycleElapsed - 15.5,
      phaseProgress: p,
      totalProgress: clamp(t / TOTAL_QUAKE_DURATION, 0, 1),
      intensity: clamp((0.52 + 0.42 * env * waveShape) * preset.intensityScale, 0, 1),
      magnitude: Number(clamp(mag, 0, preset.value).toFixed(1)),
      directionX: isStrongEvenWave ? -0.78 : 0.68,
      directionZ: isStrongEvenWave ? 0.62 : -0.74,
      powerState: 'emergency',
      isShakingHazard: true,
      evacuationOpen: true,
      isComplete: false,
    };
  }

  // 26..28s: brief settling transition before next evacuation window
  const settleP = (cycleElapsed - 26) / 2;
  return {
    phase: 'aftershock_calm_2',
    label: 'Susulan Mereda · Lanjutkan Evakuasi',
    hint: 'Guncangan mereda — lanjutkan evakuasi perlahan mengikuti lampu darurat',
    elapsed: t,
    phaseElapsed: cycleElapsed - 26,
    phaseProgress: settleP,
    totalProgress: clamp(t / TOTAL_QUAKE_DURATION, 0, 1),
    intensity: clamp((0.14 * (1 - settleP) + 0.05) * preset.intensityScale, 0, 1),
    magnitude: Number((2.8 - 0.6 * settleP).toFixed(1)),
    directionX: 0.25,
    directionZ: -0.25,
    powerState: 'emergency',
    isShakingHazard: false,
    evacuationOpen: true,
    isComplete: false,
  };
}

/**
 * Hybrid scenario-aware earthquake timeline:
 * - Campaign & Chapter 1 start with the full main quake sequence (calm -> P -> S -> evacuation),
 *   then cycle periodic tremors across the 5-8 minute multi-floor descent.
 * - Night aftershock mode routes through evaluateNightAftershockQuake for dim-emergency periodic waves.
 * - Chapter 2 & Chapter 3 jump straight into post-main-quake evacuation with scheduled aftershocks.
 */
export function evaluateScenarioQuake(
  elapsed: number,
  scenarioId: ScenarioId,
  targetMagnitude = DEFAULT_MAGNITUDE,
  challengeMode?: ChallengeMode,
): QuakeSample {
  if (challengeMode === 'night_aftershock') {
    return evaluateNightAftershockQuake(elapsed, targetMagnitude);
  }

  const t = Math.max(0, elapsed);
  const preset = getMagnitudePreset(targetMagnitude);

  if (scenarioId === 'chapter2' || scenarioId === 'chapter3') {
    const cycle = t % 48;
    if (cycle >= 18 && cycle < 29) {
      const p = (cycle - 18) / 11;
      const env = smoothstep(0, 0.2, p) * (1 - smoothstep(0.75, 1.0, p) * 0.7);
      const peakMag = scenarioId === 'chapter2' ? preset.aftershock1 : preset.aftershock2;
      const mag = Math.max(3.4, peakMag - 1.4) + 1.4 * env;
      return {
        phase: scenarioId === 'chapter2' ? 'aftershock_1' : 'aftershock_2',
        label: `Gempa Susulan M ${peakMag.toFixed(1)}`,
        hint: `Susulan M ${peakMag.toFixed(1)}! Merunduk & lindungi kepala`,
        elapsed: t,
        phaseElapsed: cycle - 18,
        phaseProgress: p,
        totalProgress: clamp(t / 140, 0, 1),
        intensity: clamp((0.5 + 0.36 * env) * preset.intensityScale, 0, 1),
        magnitude: Number(clamp(mag, 0, preset.value).toFixed(1)),
        directionX: -0.55,
        directionZ: 0.82,
        powerState: 'emergency',
        isShakingHazard: true,
        evacuationOpen: true,
        isComplete: false,
      };
    }
    return {
      phase: 'aftershock_calm_2',
      label: scenarioId === 'chapter2' ? 'Evakuasi Lt. 2' : 'Evakuasi Lt. 1',
      hint:
        scenarioId === 'chapter2'
          ? 'Padamkan api, matikan MCB, cari tangga hijau'
          : 'Tarik tuas rilis & keluar menuju Titik Kumpul',
      elapsed: t,
      phaseElapsed: cycle,
      phaseProgress: cycle / 48,
      totalProgress: clamp(t / 140, 0, 1),
      intensity: 0.05 * preset.intensityScale,
      magnitude: 2.1,
      directionX: 0.4,
      directionZ: -0.5,
      powerState: 'emergency',
      isShakingHazard: false,
      evacuationOpen: true,
      isComplete: false,
    };
  }

  const baseSample = evaluateEarthquake(t, targetMagnitude);
  if (scenarioId === 'campaign' && baseSample.isComplete) {
    // Periodic late-campaign aftershock pulses (every 55s after base timeline)
    const extra = t - TOTAL_QUAKE_DURATION;
    const waveMod = extra % 55;
    if (waveMod >= 22 && waveMod < 33) {
      const p = (waveMod - 22) / 11;
      const env = smoothstep(0, 0.2, p) * (1 - smoothstep(0.75, 1.0, p) * 0.7);
      const peakMag = preset.aftershock2;
      return {
        ...baseSample,
        phase: 'aftershock_2',
        label: `Gempa Susulan M ${peakMag.toFixed(1)}`,
        hint: `Susulan M ${peakMag.toFixed(1)}! Merunduk & lindungi kepala`,
        intensity: clamp((0.52 + 0.36 * env) * preset.intensityScale, 0, 1),
        magnitude: Number(clamp(peakMag - 1.2 + 1.2 * env, 0, preset.value).toFixed(1)),
        isShakingHazard: true,
        isComplete: false,
      };
    }
  }
  return baseSample;
}

export const AFTERSHOCK_WARNING_LEAD_SEC = 4.5;

export interface AftershockWarningInfo {
  active: boolean;
  secondsLeft: number;
  progress: number;
  expectedMagnitude: number;
  source: 'timeline' | 'corridor' | 'house';
}

/**
 * Computes whether a scheduled aftershock is imminent within `leadSec` seconds so
 * audio and visual early-warning cues can prepare the player to drop, crouch, and hold.
 */
export function computeAftershockEarlyWarning(
  elapsed: number,
  scenarioId: ScenarioId,
  targetMagnitude = DEFAULT_MAGNITUDE,
  challengeMode?: ChallengeMode,
  leadSec = AFTERSHOCK_WARNING_LEAD_SEC,
): AftershockWarningInfo | null {
  const t = Math.max(0, Number.isFinite(elapsed) ? elapsed : 0);
  const lead = Math.max(1, leadSec);
  const preset = getMagnitudePreset(targetMagnitude);

  const makeResult = (secondsLeft: number, expectedMagnitude: number): AftershockWarningInfo => {
    const clampedLeft = Math.max(0, Math.min(lead, Number(secondsLeft.toFixed(2))));
    return {
      active: true,
      secondsLeft: clampedLeft,
      progress: clamp(1 - clampedLeft / lead, 0, 1),
      expectedMagnitude: Number(expectedMagnitude.toFixed(1)),
      source: 'timeline',
    };
  };

  if (challengeMode === 'night_aftershock') {
    if (t < 68) {
      // Base P-wave at 45s is main quake; no timeline aftershock before 68s
      return null;
    }
    const afterStart = t - 68;
    const cycleDuration = 28;
    const cycleIdx = Math.floor(afterStart / cycleDuration);
    const cycleElapsed = afterStart % cycleDuration;
    const isStrongEvenWave = cycleIdx % 2 === 1;
    const peakMag = isStrongEvenWave
      ? preset.aftershock2
      : Math.max(4.4, Number((preset.aftershock1 + 0.2).toFixed(1)));
    // Pre-tremor warning ramps cleanly into 13.0s mark; warn during [13 - lead, 13)
    if (cycleElapsed >= 13 - lead && cycleElapsed < 13) {
      return makeResult(13 - cycleElapsed, peakMag);
    }
    return null;
  }

  if (scenarioId === 'chapter2' || scenarioId === 'chapter3') {
    const cycle = t % 48;
    const peakMag = scenarioId === 'chapter2' ? preset.aftershock1 : preset.aftershock2;
    if (cycle >= 18 - lead && cycle < 18) {
      return makeResult(18 - cycle, peakMag);
    }
    return null;
  }

  // Standard PHASE_TIMELINE aftershock_1 starts at 92.5s (after aftershock_calm_1)
  // and aftershock_2 starts at 118.5s (after aftershock_calm_2)
  const aftershock1Start = 45.0 + 5.5 + 18.0 + 24.0; // 92.5s
  const aftershock2Start = aftershock1Start + 11.0 + 15.0; // 118.5s
  if (t >= aftershock1Start - lead && t < aftershock1Start) {
    return makeResult(aftershock1Start - t, preset.aftershock1);
  }
  if (t >= aftershock2Start - lead && t < aftershock2Start) {
    return makeResult(aftershock2Start - t, preset.aftershock2);
  }

  if (scenarioId === 'campaign' && t >= TOTAL_QUAKE_DURATION) {
    const extra = t - TOTAL_QUAKE_DURATION;
    const waveMod = extra % 55;
    if (waveMod >= 22 - lead && waveMod < 22) {
      return makeResult(22 - waveMod, preset.aftershock2);
    }
  }

  return null;
}

/**
 * Heavy megathrust multi-frequency seismic noise generator (M 9.1 calibrated).
 */
export function sampleSeismicNoise(
  time: number,
  intensity: number,
  dirX = 1,
  dirZ = 0.3,
): SeismicNoiseSample {
  if (intensity <= 0.001) {
    return {
      x: 0,
      y: 0,
      z: 0,
      rotX: 0,
      rotY: 0,
      rotZ: 0,
      seismographSignal: Math.sin(time * 2.1) * 0.015,
    };
  }

  const norm = Math.hypot(dirX, dirZ) || 1;
  const nx = dirX / norm;
  const nz = dirZ / norm;

  const lowRoll =
    Math.sin(time * 5.1) * 0.55 +
    Math.sin(time * 3.1 + 1.3) * 0.3 +
    Math.sin(time * 8.4 + 2.1) * 0.15;

  const crossRoll =
    Math.sin(time * 6.8 + 0.8) * 0.48 +
    Math.cos(time * 4.4 + 2.7) * 0.34 +
    Math.sin(time * 11.2 + 0.3) * 0.18;

  const vert =
    Math.sin(time * 13.5 + 1.5) * 0.42 +
    Math.sin(time * 21.3 + 0.5) * 0.3 +
    Math.cos(time * 7.8 + 2.0) * 0.28;

  const highFreq =
    (Math.sin(time * 27.7 + 0.4) * 0.55 + Math.cos(time * 35.1 + 1.7) * 0.45) *
    intensity;

  const power = intensity * intensity;
  const ampPos = 0.016 + power * 0.118;
  const ampRot = 0.006 + power * 0.056;

  const x = (lowRoll * nx - crossRoll * nz * 0.6 + highFreq * 0.28) * ampPos;
  const z = (lowRoll * nz + crossRoll * nx * 0.6 + highFreq * 0.28) * ampPos;
  const y = (vert * 0.8 + highFreq * 0.25) * ampPos * 0.72;

  const rotX = (vert * 0.65 + crossRoll * 0.35) * ampRot * 0.85;
  const rotY = (crossRoll * 0.7 + highFreq * 0.2) * ampRot * 0.6;
  const rotZ = (lowRoll * 0.9 + highFreq * 0.3) * ampRot * 1.25;

  const seismographSignal = clamp(
    (lowRoll * 0.5 + vert * 0.35 + highFreq * 0.5) * (0.08 + intensity * 0.92),
    -1,
    1,
  );

  return { x, y, z, rotX, rotY, rotZ, seismographSignal };
}

export function isPointUnderShelter(
  x: number,
  z: number,
  isCrouching: boolean,
  shelters: readonly ShelterZone[],
  margin = 0.12,
  playerY?: number,
): boolean {
  if (!isCrouching) return false;
  return shelters.some((s) => {
    if (playerY !== undefined && s.baseY !== undefined && Math.abs(playerY - s.baseY) > 1.1) {
      return false;
    }
    return (
      x >= s.minX - margin &&
      x <= s.maxX + margin &&
      z >= s.minZ - margin &&
      z <= s.maxZ + margin
    );
  });
}

export function getDangerZoneAt(
  x: number,
  z: number,
  dangerZones: readonly AxisBox[],
): AxisBox | null {
  for (const zone of dangerZones) {
    if (x >= zone.minX && x <= zone.maxX && z >= zone.minZ && z <= zone.maxZ) {
      return zone;
    }
  }
  return null;
}

export function isPointInBox(x: number, z: number, box: AxisBox): boolean {
  return x >= box.minX && x <= box.maxX && z >= box.minZ && z <= box.maxZ;
}

export function isPointUnderLowHazard(
  x: number,
  z: number,
  zones: readonly AxisBox[],
  pad = 0,
): boolean {
  for (const box of zones) {
    if (
      x >= box.minX - pad &&
      x <= box.maxX + pad &&
      z >= box.minZ - pad &&
      z <= box.maxZ + pad
    ) {
      return true;
    }
  }
  return false;
}

export function calculateDamage(
  baseDamage: number,
  inShelter: boolean,
  inDangerZone: boolean,
  isCrouching: boolean,
  isHoldingOn = false,
  isProtectingHead = false,
): number {
  if (inShelter) {
    return isHoldingOn ? 0 : Math.round(baseDamage * 0.14);
  }
  const hazardMult = inDangerZone ? 1.25 : 1.0;
  const crouchMult = isCrouching ? 0.58 : 1.0;
  const protectMult = isProtectingHead ? 0.35 : 1.0;
  return Math.round(baseDamage * hazardMult * crouchMult * protectMult);
}

export function sampleZoneY(zone: WalkableZone3D, x: number, z: number): number {
  if (!zone.rampAxis || zone.yStart === undefined || zone.yEnd === undefined) {
    return zone.y;
  }
  if (zone.rampAxis === 'x') {
    const span = Math.max(0.01, zone.maxX - zone.minX);
    const t = clamp((x - zone.minX) / span, 0, 1);
    return zone.yStart + (zone.yEnd - zone.yStart) * t;
  }
  const span = Math.max(0.01, zone.maxZ - zone.minZ);
  const t = clamp((z - zone.minZ) / span, 0, 1);
  return zone.yStart + (zone.yEnd - zone.yStart) * t;
}

export function resolveWalkablePosition3D(
  prevX: number,
  prevY: number,
  prevZ: number,
  nextX: number,
  nextZ: number,
  radius: number,
  walkableZones: readonly WalkableZone3D[],
  solidBoxes: readonly AxisBox[],
): { x: number; y: number; z: number; floor: FloorId } {
  const findSurfaceY = (x: number, z: number, refY: number): number | null => {
    let bestY: number | null = null;
    let bestDiff = Infinity;
    for (const zone of walkableZones) {
      const inset = zone.rampAxis ? Math.min(0.04, radius * 0.12) : 0;
      if (
        x >= zone.minX + inset &&
        x <= zone.maxX - inset &&
        z >= zone.minZ + inset &&
        z <= zone.maxZ - inset
      ) {
        const sy = sampleZoneY(zone, x, z);
        const diff = Math.abs(sy - refY);
        if (diff <= 1.25 && diff < bestDiff) {
          bestDiff = diff;
          bestY = sy;
        }
      }
    }
    return bestY;
  };

  const stepAxis = (
    startX: number,
    startY: number,
    startZ: number,
    endX: number,
    endZ: number,
  ): { x: number; y: number; z: number } => {
    const dist = Math.hypot(endX - startX, endZ - startZ);
    if (dist <= 1e-6) return { x: startX, y: startY, z: startZ };
    const steps = Math.max(1, Math.ceil(dist / 0.06));
    let lx = startX;
    let ly = startY;
    let lz = startZ;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const cx = startX + (endX - startX) * t;
      const cz = startZ + (endZ - startZ) * t;
      const sy = findSurfaceY(cx, cz, ly);
      if (sy !== null) {
        lx = cx;
        ly = sy;
        lz = cz;
      } else {
        break;
      }
    }
    return { x: lx, y: ly, z: lz };
  };

  // Helper that resolves one small sub-step cleanly (direct + axis slide + 4-pass circle-vs-AABB)
  const resolveSingleStep = (
    sPrevX: number,
    sPrevY: number,
    sPrevZ: number,
    sNextX: number,
    sNextZ: number,
  ): { x: number; y: number; z: number } => {
    const direct = stepAxis(sPrevX, sPrevY, sPrevZ, sNextX, sNextZ);
    let px = direct.x;
    let py = direct.y;
    let pz = direct.z;

    // If direct movement hit a walkable boundary, evaluate axis sliding (X-then-Z vs Z-then-X)
    if (Math.hypot(sNextX - px, sNextZ - pz) > 1e-4) {
      const aX = stepAxis(sPrevX, sPrevY, sPrevZ, sNextX, sPrevZ);
      const aXZ = stepAxis(aX.x, aX.y, aX.z, aX.x, sNextZ);
      const distA = Math.hypot(aXZ.x - sPrevX, aXZ.z - sPrevZ);

      const bZ = stepAxis(sPrevX, sPrevY, sPrevZ, sPrevX, sNextZ);
      const bZX = stepAxis(bZ.x, bZ.y, bZ.z, sNextX, bZ.z);
      const distB = Math.hypot(bZX.x - sPrevX, bZX.z - sPrevZ);

      const distDirect = Math.hypot(direct.x - sPrevX, direct.z - sPrevZ);
      const bestDist = Math.max(distDirect, distA, distB);

      if (bestDist === distA && distA > distDirect) {
        px = aXZ.x;
        py = aXZ.y;
        pz = aXZ.z;
      } else if (bestDist === distB && distB > distDirect) {
        px = bZX.x;
        py = bZX.y;
        pz = bZX.z;
      }
    }

    const overlapsAnySolid = (cx: number, cz: number, cy: number): boolean => {
      const f = getFloorFromY(cy);
      const rSq = radius * radius;
      for (const b of solidBoxes) {
        if (b.floor && b.floor !== f) continue;
        if (b.minY !== undefined && cy < b.minY - 0.35) continue;
        if (b.maxY !== undefined && cy >= b.maxY - 0.05) continue;
        const bx = clamp(cx, b.minX, b.maxX);
        const bz = clamp(cz, b.minZ, b.maxZ);
        const dxB = cx - bx;
        const dzB = cz - bz;
        if (dxB * dxB + dzB * dzB < rSq - 1e-6) return true;
      }
      return false;
    };

    // 6-pass constraint solver converges cleanly at tight perpendicular walls, doorways & stair landings
    for (let pass = 0; pass < 6; pass++) {
      const playerFloor = getFloorFromY(py);
      let anyCorrected = false;
      for (const box of solidBoxes) {
        if (box.floor && box.floor !== playerFloor) continue;
        if (box.minY !== undefined && py < box.minY - 0.35) continue;
        if (box.maxY !== undefined && py >= box.maxY - 0.05) continue;

        const closestX = clamp(px, box.minX, box.maxX);
        const closestZ = clamp(pz, box.minZ, box.maxZ);
        const dx = px - closestX;
        const dz = pz - closestZ;
        const distSq = dx * dx + dz * dz;

        if (distSq < radius * radius) {
          anyCorrected = true;
          const saveX = px;
          const saveY = py;
          const saveZ = pz;
          if (distSq > 1e-6) {
            const dist = Math.sqrt(distSq);
            const push = radius - dist + 0.002;
            const candX = px + (dx / dist) * push;
            const candZ = pz + (dz / dist) * push;
            const sy = findSurfaceY(candX, candZ, py);
            if (sy !== null) {
              px = candX;
              pz = candZ;
              py = sy;
            } else {
              // Slide along single axis if diagonal push reaches outside
              const syX = findSurfaceY(candX, pz, py);
              if (syX !== null) {
                px = candX;
                py = syX;
              } else {
                const syZ = findSurfaceY(px, candZ, py);
                if (syZ !== null) {
                  pz = candZ;
                  py = syZ;
                } else {
                  px = saveX;
                  py = saveY;
                  pz = saveZ;
                }
              }
            }
          } else {
            const candidates: Array<{ x: number; z: number; dist: number }> = [
              { x: box.minX - radius - 0.002, z: pz, dist: Math.abs(px - (box.minX - radius)) },
              { x: box.maxX + radius + 0.002, z: pz, dist: Math.abs((box.maxX + radius) - px) },
              { x: px, z: box.minZ - radius - 0.002, dist: Math.abs(pz - (box.minZ - radius)) },
              { x: px, z: box.maxZ + radius + 0.002, dist: Math.abs((box.maxZ + radius) - pz) },
              { x: box.minX - radius - 0.002, z: box.maxZ + radius + 0.002, dist: Math.hypot(px - (box.minX - radius), pz - (box.maxZ + radius)) },
              { x: box.minX - radius - 0.002, z: box.minZ - radius - 0.002, dist: Math.hypot(px - (box.minX - radius), pz - (box.minZ - radius)) },
              { x: box.maxX + radius + 0.002, z: box.maxZ + radius + 0.002, dist: Math.hypot(px - (box.maxX + radius), pz - (box.maxZ + radius)) },
              { x: box.maxX + radius + 0.002, z: box.minZ - radius - 0.002, dist: Math.hypot(px - (box.maxX + radius), pz - (box.minZ - radius)) },
            ].sort((a, b) => a.dist - b.dist);

            let escaped = false;
            let firstWalkable: { x: number; y: number; z: number } | null = null;
            for (const c of candidates) {
              const sy = findSurfaceY(c.x, c.z, py);
              if (sy === null) continue;
              if (!firstWalkable) {
                firstWalkable = { x: c.x, y: sy, z: c.z };
              }
              if (!overlapsAnySolid(c.x, c.z, sy)) {
                px = c.x;
                pz = c.z;
                py = sy;
                escaped = true;
                break;
              }
            }
            if (!escaped) {
              if (firstWalkable && !overlapsAnySolid(sPrevX, sPrevY, sPrevZ)) {
                px = sPrevX;
                py = sPrevY;
                pz = sPrevZ;
              } else if (firstWalkable) {
                px = firstWalkable.x;
                py = firstWalkable.y;
                pz = firstWalkable.z;
              } else {
                // Fall back to pre-step safe position if truly wedged inside solid box
                px = sPrevX;
                py = sPrevY;
                pz = sPrevZ;
              }
            }
          }
        }
      }
      if (!anyCorrected) break;
    }

    return { x: px, y: py, z: pz };
  };

  // Swept sub-stepping prevents tunneling through thin interior walls on sprint/lag frames
  const totalMove = Math.hypot(nextX - prevX, nextZ - prevZ);
  const maxSubStep = Math.max(0.08, radius * 0.45);
  if (totalMove <= maxSubStep || totalMove <= 1e-6) {
    const r = resolveSingleStep(prevX, prevY, prevZ, nextX, nextZ);
    return { x: r.x, y: r.y, z: r.z, floor: getFloorFromY(r.y) };
  }

  const subSteps = Math.min(24, Math.ceil(totalMove / maxSubStep));
  const stepDX = (nextX - prevX) / subSteps;
  const stepDZ = (nextZ - prevZ) / subSteps;
  let cx = prevX;
  let cy = prevY;
  let cz = prevZ;
  for (let s = 0; s < subSteps; s++) {
    const r = resolveSingleStep(cx, cy, cz, cx + stepDX, cz + stepDZ);
    const movedSub = Math.hypot(r.x - cx, r.z - cz);
    cx = r.x;
    cy = r.y;
    cz = r.z;
    if (movedSub < 1e-4) break;
  }

  return { x: cx, y: cy, z: cz, floor: getFloorFromY(cy) };
}

export function resolveWalkablePosition(
  prevX: number,
  prevZ: number,
  nextX: number,
  nextZ: number,
  radius: number,
  walkableZones: readonly AxisBox[],
  solidBoxes: readonly AxisBox[],
): { x: number; z: number } {
  const zones3d: WalkableZone3D[] = walkableZones.map((z) => ({ ...z, y: 0 }));
  const res = resolveWalkablePosition3D(
    prevX,
    0,
    prevZ,
    nextX,
    nextZ,
    radius,
    zones3d,
    solidBoxes,
  );
  return { x: res.x, z: res.z };
}

export function clampPlayerPosition(
  x: number,
  z: number,
  radius: number,
  roomHalfW: number,
  roomHalfD: number,
  solidBoxes: readonly AxisBox[],
): { x: number; z: number } {
  let px = clamp(x, -roomHalfW + radius, roomHalfW - radius);
  let pz = clamp(z, -roomHalfD + radius, roomHalfD - radius);

  for (const box of solidBoxes) {
    const closestX = clamp(px, box.minX, box.maxX);
    const closestZ = clamp(pz, box.minZ, box.maxZ);
    const dx = px - closestX;
    const dz = pz - closestZ;
    const distSq = dx * dx + dz * dz;

    if (distSq < radius * radius) {
      if (distSq > 1e-6) {
        const dist = Math.sqrt(distSq);
        const push = radius - dist;
        px += (dx / dist) * push;
        pz += (dz / dist) * push;
      } else {
        const dLeft = Math.abs(px - box.minX);
        const dRight = Math.abs(box.maxX - px);
        const dTop = Math.abs(pz - box.minZ);
        const dBottom = Math.abs(box.maxZ - pz);
        const m = Math.min(dLeft, dRight, dTop, dBottom);
        if (m === dLeft) px = box.minX - radius;
        else if (m === dRight) px = box.maxX + radius;
        else if (m === dTop) pz = box.minZ - radius;
        else pz = box.maxZ + radius;
      }
    }
  }

  return {
    x: clamp(px, -roomHalfW + radius, roomHalfW - radius),
    z: clamp(pz, -roomHalfD + radius, roomHalfD - radius),
  };
}

export interface ContextualEvaluation {
  node: InteractableNode | null;
  eligible: boolean;
  blockedMessage: string | null;
}

export function isInteractableEligible(
  node: InteractableNode,
  flags: PuzzleFlags,
): { eligible: boolean; blockedMessage: string | null } {
  if (!node.requiresFlag) return { eligible: true, blockedMessage: null };
  if (node.requiresFlag === 'evacuationOpen' && !flags.evacuationOpen) {
    return {
      eligible: false,
      blockedMessage: node.missingHint ?? 'Tunggu guncangan utama mereda',
    };
  }
  if (node.requiresFlag === 'hasExtinguisher' && !flags.hasExtinguisher) {
    return {
      eligible: false,
      blockedMessage: node.missingHint ?? 'Ambil tabung APAR dulu',
    };
  }
  if (node.requiresFlag === 'doorReleased' && !flags.doorReleased) {
    return {
      eligible: false,
      blockedMessage: node.missingHint ?? 'Tarik tuas rilis manual dulu',
    };
  }
  if (node.requiresFlag === 'mainDoorOpened' && !flags.mainDoorOpened) {
    return {
      eligible: false,
      blockedMessage: node.missingHint ?? 'Buka pintu keluar utama dulu',
    };
  }
  return { eligible: true, blockedMessage: null };
}

export function findNearestInteractable(
  nodes: readonly InteractableNode[],
  activeFloor: FloorId,
  playerX: number,
  playerZ: number,
  flags: PuzzleFlags,
  playerY?: number,
): ContextualEvaluation {
  let bestNode: InteractableNode | null = null;
  let bestDist = Infinity;

  for (const node of nodes) {
    if (node.status === 'completed') continue;
    const nodeY = node.y ?? FLOOR_ELEVATION[node.floor];
    if (playerY !== undefined) {
      if (Math.abs(playerY - nodeY) > 1.75) continue;
    } else if (node.floor !== activeFloor) {
      continue;
    }
    const dist = Math.hypot(playerX - node.x, playerZ - node.z);
    if (dist <= node.radius && dist < bestDist) {
      bestDist = dist;
      bestNode = node;
    }
  }

  if (!bestNode) {
    return { node: null, eligible: false, blockedMessage: null };
  }

  const check = isInteractableEligible(bestNode, flags);
  return {
    node: bestNode,
    eligible: check.eligible,
    blockedMessage: check.blockedMessage,
  };
}

export function advanceInteractableHold(
  node: InteractableNode,
  isHolding: boolean,
  dt: number,
): boolean {
  if (node.status === 'completed') return false;
  if (isHolding) {
    node.status = 'in_progress';
    const dur = Math.max(0.25, node.holdDuration);
    node.progress = clamp(node.progress + dt / dur, 0, 1);
    if (node.progress >= 1) {
      node.status = 'completed';
      return true;
    }
  } else {
    node.progress = Math.max(0, node.progress - dt * 0.35);
    if (node.progress <= 0.001) {
      node.progress = 0;
      node.status = 'ready';
    }
  }
  return false;
}

export interface TrailPoint {
  x: number;
  y: number;
  z: number;
}

export function dampAngleRad(
  current: number,
  target: number,
  lambda: number,
  dt: number,
): number {
  const twoPi = Math.PI * 2;
  const diff = ((((target - current) % twoPi) + twoPi + Math.PI) % twoPi) - Math.PI;
  const alpha = 1 - Math.exp(-Math.max(0, lambda) * Math.max(0, dt));
  return current + diff * alpha;
}

export function computeNpcTargetSpeed(params: {
  moved: boolean;
  isInjured: boolean;
  aftershockActive: boolean;
  inCourtyard: boolean;
  distToTarget: number;
  roleSpeedMult?: number;
}): number {
  if (!params.moved) return 0;
  const mult = clamp(params.roleSpeedMult ?? 1, 0.72, 1.25);
  if (params.isInjured) {
    return (params.inCourtyard ? 2.15 : 1.85) * mult;
  }
  if (params.aftershockActive && !params.inCourtyard) {
    return 1.85 * mult;
  }
  if (params.inCourtyard) {
    const catchup = clamp((params.distToTarget - 1.4) / 2.2, 0, 1);
    return (3.1 + catchup * 0.95) * mult;
  }
  const indoorCatchup = clamp((params.distToTarget - 2.6) / 2.8, 0, 1);
  return (2.65 + indoorCatchup * 1.35) * mult;
}

export function stepNpcCompanion3D(
  npc: NpcCompanion,
  playerX: number,
  playerY: number,
  playerZ: number,
  playerYaw: number,
  aftershockActive: boolean,
  playerProtecting: boolean,
  dt: number,
  walkableZones: readonly WalkableZone3D[],
  solidBoxes: readonly AxisBox[],
  trail: readonly TrailPoint[] = [],
  assemblyTarget?: { x: number; z: number; radius: number },
): { moved: boolean; movedDist: number; tookAftershockDamage: boolean } {
  if (npc.status === 'trapped' || npc.status === 'safe') {
    npc.isProtecting = false;
    return { moved: false, movedDist: 0, tookAftershockDamage: false };
  }

  let tookAftershockDamage = false;

  if (aftershockActive) {
    if (playerProtecting) {
      npc.status = 'crouching';
      npc.isProtecting = true;
      return { moved: false, movedDist: 0, tookAftershockDamage: false };
    }
    npc.isProtecting = false;
    npc.hp = Math.max(20, npc.hp - dt * 3.0);
    if (npc.hp < 50) npc.status = 'injured';
    tookAftershockDamage = true;
  } else {
    npc.isProtecting = false;
    if (npc.status === 'crouching') {
      npc.status = npc.hp >= 40 ? 'following' : 'injured';
    } else if (npc.hp >= 40) {
      npc.status = 'following';
    }
  }

  const backX = Math.sin(playerYaw);
  const backZ = Math.cos(playerYaw);
  const sideX = Math.cos(playerYaw);
  const sideZ = -Math.sin(playerYaw);
  const inStairFlight = (x: number, z: number) =>
    (Math.abs(x) > 4.65 && z >= 3.8 && z <= 8.3) ||
    walkableZones.some(
      (wz) =>
        Boolean(wz.rampAxis) &&
        x >= wz.minX - 0.35 &&
        x <= wz.maxX + 0.35 &&
        z >= wz.minZ - 0.35 &&
        z <= wz.maxZ + 0.35,
    );
  const nearNarrowCorridor =
    (npc.z >= 3.8 && npc.z <= 8.3) || (playerZ >= 3.8 && playerZ <= 8.3);
  const inOpenCourtyard = playerX < -5.2 || npc.x < -5.2;
  const npcOnStairs = inStairFlight(npc.x, npc.z) || inStairFlight(playerX, playerZ);
  const slotSide = npcOnStairs
    ? 0
    : inOpenCourtyard
      ? ((npc.followSlotIndex % 3) - 1) * 0.65
      : nearNarrowCorridor
        ? (npc.followSlotIndex % 2 === 0 ? -0.32 : 0.32)
        : (npc.followSlotIndex % 2 === 0 ? -0.48 : 0.48);
  const slotDist = npcOnStairs
    ? 0.95 + npc.followSlotIndex * 0.72
    : inOpenCourtyard
      ? 1.25 + Math.floor(npc.followSlotIndex / 3) * 0.95
      : 1.15 + Math.floor(npc.followSlotIndex / 2) * 0.78;

  let targetX = playerX + backX * slotDist + sideX * slotSide;
  let targetZ = playerZ + backZ * slotDist + sideZ * slotSide;
  let headingToAssemblySlot = false;
  let assemblyFaceYaw: number | null = null;

  // Follow player's breadcrumb trail smoothly down switchback stairwells across all 5 floors
  const distToPlayer = Math.hypot(playerX - npc.x, playerZ - npc.z) + Math.abs(playerY - npc.y) * 1.4;
  if (trail.length > 0) {
    let cursor = npc.trailCursor ?? 0;
    if (cursor >= trail.length) cursor = trail.length - 1;
    // Only warp if the companion was left far behind across multiple floors; otherwise jog to catch up smoothly
    if ((distToPlayer > 14.5 || Math.abs(playerY - npc.y) > 4.2) && trail.length >= 3) {
      const safeIdx = Math.max(0, trail.length - 3);
      const pt = trail[safeIdx];
      const safePt = resolveWalkablePosition3D(
        pt.x,
        pt.y,
        pt.z,
        pt.x,
        pt.z,
        0.24,
        walkableZones,
        solidBoxes,
      );
      npc.x = safePt.x;
      npc.y = safePt.y;
      npc.z = safePt.z;
      npc.floor = safePt.floor;
      npc.trailCursor = safeIdx;
      return { moved: true, movedDist: 0, tookAftershockDamage };
    }
    while (cursor < trail.length - 1) {
      const wp = trail[cursor];
      const d = Math.hypot(wp.x - npc.x, wp.z - npc.z);
      if (d < 0.55 && Math.abs(wp.y - npc.y) < 1.1) {
        cursor += 1;
      } else {
        break;
      }
    }
    npc.trailCursor = cursor;
    if (cursor < trail.length - 1 || Math.abs(playerY - npc.y) > 0.45) {
      targetX = trail[cursor].x;
      targetZ = trail[cursor].z;
    }
  }

  // Rescued companion moves autonomously to the assembly slot in courtyard without needing player to lead
  const hasPendingCornerTrail = trail.length > 0 && (npc.trailCursor ?? 0) < trail.length - 1;
  const inCourtyardArea = npc.x < -5.0;
  if (
    assemblyTarget &&
    (inCourtyardArea || (!hasPendingCornerTrail && (playerX < -5.2 || (Math.abs(npc.y) <= 0.8 && playerY > 2.0))))
  ) {
    if (inCourtyardArea || playerX < -5.2) {
      const slot = computeAssemblySlotOffset(
        npc.followSlotIndex,
        11,
        1.25,
        Math.max(2.3, assemblyTarget.radius - 0.35),
        npc.followSlotIndex * 1.17 + 0.4,
      );
      targetX = assemblyTarget.x + slot.x;
      targetZ = assemblyTarget.z + slot.z;
      assemblyFaceYaw = slot.faceInwardYaw;
      headingToAssemblySlot = true;
    } else if (Math.abs(npc.y) <= 0.8 && playerY > 2.0) {
      targetX = -5.1;
      targetZ = 0.0;
      headingToAssemblySlot = true;
    }
  }

  // Keep natural personal spacing once the NPC has caught up to the player's latest waypoint
  const playerDistXZ = Math.hypot(playerX - npc.x, playerZ - npc.z);
  if (
    !headingToAssemblySlot &&
    !hasPendingCornerTrail &&
    playerDistXZ < 0.88 &&
    Math.abs(playerY - npc.y) < 0.95
  ) {
    return { moved: false, movedDist: 0, tookAftershockDamage };
  }

  const dx = targetX - npc.x;
  const dz = targetZ - npc.z;
  const dist = Math.hypot(dx, dz);

  if (headingToAssemblySlot && dist <= 0.34) {
    if (assemblyFaceYaw !== null) {
      npc.yaw = assemblyFaceYaw;
    }
    return { moved: false, movedDist: 0, tookAftershockDamage };
  }

  if (dist > 0.22) {
    const catchupBonus =
      npc.status === 'injured' || aftershockActive
        ? 0
        : clamp((distToPlayer - 3.2) / 3.5, 0, 1) * 0.95;
    const baseSpeed =
      npc.status === 'injured'
        ? inOpenCourtyard
          ? 2.35
          : 2.15
        : aftershockActive
          ? 1.85
          : (inOpenCourtyard ? 3.75 : 3.45) + catchupBonus;
    const decel = headingToAssemblySlot ? computeArrivalDecelFactor(dist, 2.2, 0.28) : 1;
    const speed = baseSpeed * (npc.roleSpeedMult ?? 1) * Math.max(0.28, decel);
    const step = Math.min(dist, speed * dt);
    const dirX = dx / dist;
    const dirZ = dz / dist;
    const npcRadius = npcOnStairs ? 0.21 : 0.24;

    let resolved = resolveWalkablePosition3D(
      npc.x,
      npc.y,
      npc.z,
      npc.x + dirX * step,
      npc.z + dirZ * step,
      npcRadius,
      walkableZones,
      solidBoxes,
    );
    let movedDist = Math.hypot(resolved.x - npc.x, resolved.z - npc.z);
    let steerX = dirX;
    let steerZ = dirZ;

    // Smart side-biased tangent wall-sliding prevents corner ping-ponging on doorways, stairs & fallen debris
    const startX = npc.x;
    const startZ = npc.z;
    if (movedDist < step * 0.35 && step > 0.008) {
      const bias: 1 | -1 = npc.steerBias ?? (npc.followSlotIndex % 2 === 0 ? 1 : -1);
      const magAngles = [0.52, 1.05, 1.57, 2.09, 2.62]; // 30°, 60°, 90°, 120°, 150° (U-pocket back-out)
      let bestResolved = resolved;
      let bestScore = movedDist;
      let bestBias: 1 | -1 = bias;
      for (const mag of magAngles) {
        const obtusePenalty = mag > 1.7 ? -0.15 * step : 0;
        for (const side of [bias, -bias] as Array<1 | -1>) {
          const ang = mag * side;
          const ca = Math.cos(ang);
          const sa = Math.sin(ang);
          const tx = dirX * ca - dirZ * sa;
          const tz = dirX * sa + dirZ * ca;
          const cand = resolveWalkablePosition3D(
            npc.x,
            npc.y,
            npc.z,
            npc.x + tx * step,
            npc.z + tz * step,
            npcRadius,
            walkableZones,
            solidBoxes,
          );
          const candDist = Math.hypot(cand.x - npc.x, cand.z - npc.z);
          const gainToward = (cand.x - npc.x) * dirX + (cand.z - npc.z) * dirZ;
          const biasBonus = side === bias ? 0.04 * step : 0;
          const score = candDist + Math.max(0, gainToward) * 0.65 + biasBonus + obtusePenalty;
          if (candDist > step * 0.2 && score > bestScore) {
            bestScore = score;
            bestResolved = cand;
            movedDist = candDist;
            steerX = tx;
            steerZ = tz;
            bestBias = side;
          }
        }
      }
      if (bestScore > Math.hypot(resolved.x - npc.x, resolved.z - npc.z)) {
        npc.steerBias = bestBias;
        resolved = bestResolved;
      }
    } else if (movedDist >= step * 0.85) {
      // Clear preferred steer side once open path resumes
      npc.steerBias = undefined;
    }

    npc.x = resolved.x;
    npc.y = resolved.y;
    npc.z = resolved.z;
    npc.floor = resolved.floor;

    const netGainToward = (npc.x - startX) * dirX + (npc.z - startZ) * dirZ;
    const isRealProgress = movedDist > step * 0.35 && netGainToward > step * 0.45;
    if (movedDist > 0.002 && isRealProgress) {
      npc.stuckTimer = Math.max(0, (npc.stuckTimer ?? 0) - dt * 1.5);
      npc.yaw = Math.atan2(-steerX, -steerZ);
      return { moved: true, movedDist, tookAftershockDamage };
    }
    if (movedDist > 0.002) {
      // Moving sideways/backward inside a pocket: allow slow stuckTimer accumulation so dead-ends still recover
      npc.stuckTimer = (npc.stuckTimer ?? 0) + dt * 0.55;
      npc.yaw = Math.atan2(-steerX, -steerZ);
      if (npc.stuckTimer <= 1.25) {
        return { moved: true, movedDist, tookAftershockDamage };
      }
    }

    // Flip preferred slide side if pinned against a corner
    npc.steerBias = (npc.steerBias ?? 1) === 1 ? -1 : 1;

    // Track persistent corner stall across multi-floor stairwells and advance/recover breadcrumb safely
    npc.stuckTimer = (npc.stuckTimer ?? 0) + (movedDist > 0.002 ? 0 : dt);
    if (npc.stuckTimer > 0.45 && trail.length > 0) {
      let cur = npc.trailCursor ?? 0;
      if (cur < trail.length - 1) {
        let bestIdx = Math.min(trail.length - 1, cur + 1);
        let bestD = Infinity;
        for (let k = cur + 1; k < Math.min(trail.length, cur + 8); k++) {
          const d = Math.hypot(trail[k].x - npc.x, trail[k].z - npc.z) + Math.abs(trail[k].y - npc.y) * 1.6;
          if (d < bestD) {
            bestD = d;
            bestIdx = k;
          }
        }
        npc.trailCursor = bestIdx;
      }
      if (npc.stuckTimer > 1.25) {
        const recoverIdx = Math.min(trail.length - 1, npc.trailCursor ?? trail.length - 1);
        const rp = trail[recoverIdx];
        const safeRecover = resolveWalkablePosition3D(
          rp.x,
          rp.y,
          rp.z,
          rp.x,
          rp.z,
          npcRadius,
          walkableZones,
          solidBoxes,
        );
        npc.x = safeRecover.x;
        npc.y = safeRecover.y;
        npc.z = safeRecover.z;
        npc.floor = safeRecover.floor;
        npc.stuckTimer = 0;
        return { moved: true, movedDist: 0, tookAftershockDamage };
      }
    }
  }

  return { moved: false, movedDist: 0, tookAftershockDamage };
}

export function stepNpcCompanion(
  npc: NpcCompanion,
  playerX: number,
  playerZ: number,
  playerYaw: number,
  aftershockActive: boolean,
  playerProtecting: boolean,
  dt: number,
  walkableZones: readonly AxisBox[],
  solidBoxes: readonly AxisBox[],
): { moved: boolean; tookAftershockDamage: boolean } {
  const zones3d: WalkableZone3D[] = walkableZones.map((z) => ({ ...z, y: npc.y ?? 0 }));
  return stepNpcCompanion3D(
    npc,
    playerX,
    npc.y ?? 0,
    playerZ,
    playerYaw,
    aftershockActive,
    playerProtecting,
    dt,
    zones3d,
    solidBoxes,
  );
}

export function calculateShelterAccuracy(
  coveredHazardTime: number,
  totalHazardTime: number,
): number {
  if (totalHazardTime <= 0.01) return 100;
  return Math.round(clamp((coveredHazardTime / totalHazardTime) * 100, 0, 100));
}

export function stepFocus(input: FocusStepInput): number {
  const dt = clamp(input.dt, 0, 0.25);
  let delta = 0;

  if (input.inShelter && input.isHoldingOn) {
    delta += 8.5;
  } else if (input.isAftershock && input.isProtectingHead) {
    delta += 5.0;
  } else if (!input.inCourtyard && (input.isShakingHazard || input.isAftershock)) {
    delta -= input.isSprinting ? 4.8 : 2.1;
  } else if (input.inCourtyard && !input.isShakingHazard && !input.isAftershock) {
    delta += 3.5;
  } else if (input.isProtectingHead && !input.isShakingHazard) {
    delta += 2.8;
  } else if (!input.inDangerZone && !input.isShakingHazard && !input.isAftershock) {
    // Allow players who stay calm between tremors to steadily catch their breath
    delta += 1.6;
  }

  if (input.inDangerZone && (input.isShakingHazard || input.isAftershock)) {
    delta -= 2.4;
  }
  if (input.isDarkEmergency && !input.inCourtyard && !input.inShelter && !input.isProtectingHead) {
    delta -= 0.25;
  }

  return clamp(input.currentFocus + delta * dt, 0, 100);
}

export function computeSafetyScore(
  checklist: SafetyChecklist,
  metrics?: { completed?: boolean; finalHealth?: number; finalFocus?: number },
): {
  score: number;
  grade: string;
  rank: SafetyRank;
} {
  let score = 0;
  if (checklist.dropCoverHold) score += 18;
  if (checklist.stayedInsideDuringPeak) score += 14;
  if (checklist.protectedDuringAftershock) score += 14;
  if (checklist.avoidedElevator) score += 12;
  if (checklist.neutralizedHazards) score += 16;
  if (checklist.rescuedSurvivors) score += 11;
  if (checklist.reachedAssemblyPoint) score += 15;

  const completed = metrics?.completed ?? checklist.reachedAssemblyPoint;
  const hp = metrics?.finalHealth ?? 100;
  const focus = metrics?.finalFocus ?? 100;

  let rank: SafetyRank = 'C';
  let grade = 'Perlu Latihan';
  if (completed && checklist.avoidedElevator && score >= 88 && hp >= 65 && focus >= 65) {
    rank = 'S';
    grade = 'Siaga Utama';
  } else if (completed && score >= 68) {
    rank = 'A';
    grade = 'Tanggap Darurat';
  }

  return { score, grade, rank };
}

export function buildDecisionLog(input: DecisionLogInput): DecisionLogEntry[] {
  const entries: DecisionLogEntry[] = [
    {
      id: 'prolog_work',
      floor: 'floor5',
      title: 'Kesiapan Awal',
      choiceLabel:
        input.workTasksDoneCount >= 3
          ? 'Persiapan meja kerja selesai (3/3)'
          : input.workTasksDoneCount > 0
            ? `Persiapan meja selesai sebagian (${input.workTasksDoneCount}/3)`
            : 'Melewati persiapan meja kerja',
      isSafe: input.workTasksDoneCount >= 2,
      impactText:
        input.workTasksDoneCount >= 3
          ? '+Fokus awal'
          : 'Tanpa tambahan fokus awal',
      lesson:
        'Mengenali meja kokoh dan tangga darurat mempercepat reaksi awal.',
    },
    {
      id: 'peak_response',
      floor: 'floor5',
      title: 'Puncak Gempa',
      choiceLabel:
        input.dropCoverHold && input.stayedInsideDuringPeak
          ? 'Berlindung di kolong meja'
          : !input.stayedInsideDuringPeak
            ? 'Keluar saat guncangan masih memuncak'
            : 'Tidak bertahan penuh di bawah meja',
      isSafe: input.dropCoverHold && input.stayedInsideDuringPeak,
      impactText:
        input.dropCoverHold && input.stayedInsideDuringPeak
          ? 'Nyawa & fokus terjaga'
          : 'Terpapar risiko puing plafon',
      lesson:
        'Berlindung di kolong meja sampai guncangan reda.',
    },
    {
      id: 'vertical_route',
      floor: 'floor5',
      title: 'Tangga & Rekan',
      choiceLabel:
        input.avoidedElevator && input.npc1Saved
          ? 'Tangga darurat & ajak Rekan Lt. 5'
          : !input.avoidedElevator
            ? 'Mencoba jalur Lift saat darurat'
            : 'Turun tanpa mengajak Rekan Lt. 5',
      isSafe: input.avoidedElevator && input.npc1Saved,
      impactText: !input.avoidedElevator
        ? 'Korsleting (-14 HP, -14 Focus)'
        : input.npc1Saved
          ? 'Rekan bergabung aman'
          : 'Rekan Lt. 5 tertinggal',
      lesson:
        'Jangan gunakan lift saat atau sesudah gempa.',
    },
    {
      id: 'hazard_control',
      floor: 'floor4',
      title: 'Gas, Listrik & Api',
      choiceLabel:
        input.hazardsCleared >= Math.max(1, input.hazardsTotal - 2)
          ? `Bahaya diatasi (${input.hazardsCleared}/${input.hazardsTotal})`
          : `Sebagian bahaya dilewati (${input.hazardsCleared}/${input.hazardsTotal})`,
      isSafe: input.hazardsCleared >= Math.max(1, input.hazardsTotal - 2),
      impactText:
        input.hazardsCleared >= Math.max(1, input.hazardsTotal - 2)
          ? 'Gas, listrik & api diputus'
          : 'Jalur masih berisiko',
      lesson:
        'Matikan kompor, gas, listrik, dan api kecil untuk cegah kebakaran.',
    },
  ];

  if (input.aftershockOccurred) {
    entries.push({
      id: 'aftershock_protocol',
      floor: 'floor3',
      title: 'Gempa Susulan',
      choiceLabel: input.protectedDuringAftershock
        ? 'Berhenti, merunduk & lindungi kepala'
        : 'Tetap berdiri saat gempa susulan',
      isSafe: input.protectedDuringAftershock,
      impactText: input.protectedDuringAftershock
        ? 'Rombongan aman'
        : 'Keseimbangan goyah',
      lesson:
        'Saat gempa susulan, berhenti, merunduk, dan lindungi kepala.',
    });
  }

  entries.push({
    id: 'gobag_rescue',
    floor: 'floor1',
    title: 'Tas Siaga & Titik Kumpul',
    choiceLabel: input.completed
      ? input.hasGoBag && input.npcsSaved >= input.npcsTotal
        ? `Tas Siaga & ${input.npcsSaved}/${input.npcsTotal} penyintas`
        : input.hasGoBag
          ? `Tas Siaga (${input.npcsSaved}/${input.npcsTotal} penyintas)`
          : `Tanpa Tas Siaga (${input.npcsSaved}/${input.npcsTotal} penyintas)`
      : 'Belum mencapai Titik Kumpul',
    isSafe: input.completed && input.hasGoBag && input.npcsSaved >= Math.max(1, input.npcsTotal - 1),
    impactText: input.completed
      ? input.hasGoBag
        ? 'Perbekalan darurat lengkap'
        : 'Keluar tanpa Tas Siaga'
      : 'Evakuasi belum selesai',
    lesson:
      'Bawa Tas Siaga bila aman dan kumpul di area terbuka.',
  });

  return entries;
}

export function formatTimeMMSS(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}

export interface ObjectiveStep {
  id: string;
  label: string;
  status: 'done' | 'active' | 'pending';
}

export interface ActiveWaypoint {
  label: string;
  floor: FloorId;
  x: number;
  y: number;
  z: number;
  kind: 'shelter' | 'action' | 'npc' | 'exit';
}

function finalizeObjectiveSteps(
  raw: Array<{ id: string; label: string; done: boolean }>,
): ObjectiveStep[] {
  let foundActive = false;
  return raw.map((item) => {
    if (item.done) {
      return { id: item.id, label: item.label, status: 'done' };
    }
    if (!foundActive) {
      foundActive = true;
      return { id: item.id, label: item.label, status: 'active' };
    }
    return { id: item.id, label: item.label, status: 'pending' };
  });
}

export function getFloorObjectiveSteps(
  activeFloor: FloorId,
  scenarioId: ScenarioId,
  flags: PuzzleFlags,
  doorBreached: boolean,
  npcs: readonly NpcCompanion[],
  completed = false,
  prolog?: PrologChecklist,
  phase?: QuakePhase,
  taskDifficulty?: MagnitudeTaskDifficulty,
): ObjectiveStep[] {
  if (activeFloor === 'floor5') {
    if (phase === 'seated_work') {
      return finalizeObjectiveSteps([
        {
          id: 'work-desk',
          label: '1. Berlindung di kolong meja (Merangkak & E)',
          done: Boolean(prolog?.inspectedDesk),
        },
        {
          id: 'work-route',
          label: '2. Amankan bahaya & jauhi lift (Tahan F)',
          done: Boolean(prolog?.inspectedDoor),
        },
        {
          id: 'work-warning',
          label: '3. Turun lewat tangga hijau ke titik kumpul',
          done: Boolean(prolog?.inspectedWindow),
        },
        {
          id: 'work-standby',
          label: 'Siap latihan — klik Mengerti & Mulai',
          done: false,
        },
      ]);
    }

    if (prolog && phase === 'calm' && !flags.evacuationOpen && !doorBreached) {
      return finalizeObjectiveSteps([
        {
          id: 'prolog-desk',
          label: 'Kenali titik aman: Meja Kokoh',
          done: prolog.inspectedDesk,
        },
        {
          id: 'prolog-window',
          label: 'Kenali area bahaya: Jendela Kaca',
          done: prolog.inspectedWindow,
        },
        {
          id: 'prolog-door',
          label: 'Kenali jalur: Pintu Keluar',
          done: prolog.inspectedDoor,
        },
        {
          id: 'f5-shelter',
          label: 'Siap berlindung saat gempa tiba',
          done: false,
        },
      ]);
    }

    const npc1 = npcs.find((n) => n.id === 'npc-1');
    const items: Array<{ id: string; label: string; done: boolean }> = [
      {
        id: 'f5-shelter',
        label: 'Berlindung di bawah meja',
        done: flags.evacuationOpen || doorBreached,
      },
      {
        id: 'f5-door',
        label: 'Dobrak pintu ke koridor',
        done: doorBreached,
      },
      {
        id: 'f5-gas',
        label: 'Tutup katup gas bocor',
        done: flags.gasValveClosed,
      },
      {
        id: 'f5-power',
        label: 'Matikan panel listrik koridor',
        done: flags.powerF5Off,
      },
      ...(!taskDifficulty || taskDifficulty.buildingLiftLockActive
        ? [
            {
              id: 'f5-lift-lock',
              label: 'Aktifkan alarm darurat Lt. 5',
              done: flags.liftLockF5,
            },
          ]
        : []),
    ];
    if (npc1) {
      items.push({
        id: 'f5-npc1',
        label: 'Ajak Rekan Kerja (Lt. 5)',
        done: npc1.status !== 'trapped',
      });
    }
    const npc7 = npcs.find((n) => n.id === 'npc-7');
    if (npc7) {
      items.push({
        id: 'f5-npc7',
        label: 'Ajak Manajer Ruang Rapat Timur',
        done: npc7.status !== 'trapped',
      });
    }
    items.push({
      id: 'f5-stairs',
      label: 'Turun Tangga Barat ke Lt. 4',
      done: false,
    });
    return finalizeObjectiveSteps(items);
  }

  if (activeFloor === 'floor4') {
    const npc2 = npcs.find((n) => n.id === 'npc-2');
    const items: Array<{ id: string; label: string; done: boolean }> = [
      {
        id: 'f4-breaker',
        label: 'Matikan sakelar rak Server IT',
        done: flags.breakerF4Off,
      },
      ...(!taskDifficulty || taskDifficulty.buildingUpsTaskActive
        ? [
            {
              id: 'f4-ups',
              label: 'Matikan baterai cadangan UPS',
              done: flags.upsF4Off,
            },
          ]
        : []),
      {
        id: 'f4-alarm',
        label: 'Tarik alarm darurat gedung',
        done: flags.alarmF4Pulled,
      },
    ];
    if (npc2) {
      items.push({
        id: 'f4-npc2',
        label: 'Ajak teknisi Ruang Server',
        done: npc2.status !== 'trapped',
      });
    }
    const npc8 = npcs.find((n) => n.id === 'npc-8');
    if (npc8) {
      items.push({
        id: 'f4-npc8',
        label: 'Ajak Analis Ruang NOC Barat',
        done: npc8.status !== 'trapped',
      });
    }
    items.push({
      id: 'f4-stairs',
      label:
        scenarioId === 'chapter1'
          ? 'Turun Tangga Timur ke Lt. 3 (Selesai)'
          : 'Turun Tangga Timur ke Lt. 3',
      done: completed,
    });
    return finalizeObjectiveSteps(items);
  }

  if (activeFloor === 'floor3') {
    const npc3 = npcs.find((n) => n.id === 'npc-3');
    const items: Array<{ id: string; label: string; done: boolean }> = [
      {
        id: 'f3-stove',
        label: 'Matikan kompor dapur kafetaria',
        done: flags.stoveF3Off,
      },
      {
        id: 'f3-valve',
        label: 'Tutup katup uap Kafetaria',
        done: flags.valveF3Closed,
      },
      ...(!taskDifficulty || taskDifficulty.buildingSpillMarkActive
        ? [
            {
              id: 'f3-spill-mark',
              label: 'Pasang rambu lantai licin',
              done: flags.spillMarkF3,
            },
          ]
        : []),
    ];
    if (npc3) {
      items.push({
        id: 'f3-npc3',
        label: 'Ajak staf Klinik Darurat',
        done: npc3.status !== 'trapped',
      });
    }
    const npc9 = npcs.find((n) => n.id === 'npc-9');
    if (npc9) {
      items.push({
        id: 'f3-npc9',
        label: 'Ajak Pasien Ruang Rawat Timur',
        done: npc9.status !== 'trapped',
      });
    }
    items.push({
      id: 'f3-stairs',
      label: 'Turun Tangga Barat ke Lt. 2',
      done: false,
    });
    return finalizeObjectiveSteps(items);
  }

  if (activeFloor === 'floor2') {
    const npc4 = npcs.find((n) => n.id === 'npc-4');
    const items: Array<{ id: string; label: string; done: boolean }> = [
      {
        id: 'f2-apar',
        label: 'Ambil tabung APAR',
        done: flags.hasExtinguisher,
      },
      {
        id: 'f2-fire',
        label: 'Padamkan api panel listrik',
        done: flags.fireExtinguished,
      },
      {
        id: 'f2-mcb',
        label: 'Matikan MCB Ruang Utilitas',
        done: flags.mcbShutOff,
      },
      ...(!taskDifficulty || taskDifficulty.buildingDoorLatchActive
        ? [
            {
              id: 'f2-latch',
              label: 'Buka grendel pintu darurat',
              done: flags.doorLatchF2Opened,
            },
          ]
        : []),
    ];
    if (npc4) {
      items.push({
        id: 'f2-npc4',
        label: 'Ajak staf Ruang Arsip',
        done: npc4.status !== 'trapped',
      });
    }
    const npc6 = npcs.find((n) => n.id === 'npc-6');
    if (npc6) {
      items.push({
        id: 'f2-npc6',
        label: 'Beri P3K Teknisi Fasilitas',
        done: npc6.status !== 'trapped',
      });
    }
    const npc10 = npcs.find((n) => n.id === 'npc-10');
    if (npc10) {
      items.push({
        id: 'f2-npc10',
        label: 'Ajak Staf Ruang Dokumentasi',
        done: npc10.status !== 'trapped',
      });
    }
    items.push({
      id: 'f2-stairs',
      label:
        scenarioId === 'chapter2'
          ? 'Turun Tangga Timur ke Lt. 1 (Selesai)'
          : 'Turun Tangga Timur ke Lt. 1',
      done: completed,
    });
    return finalizeObjectiveSteps(items);
  }

  const npc5 = npcs.find((n) => n.id === 'npc-5');
  const items: Array<{ id: string; label: string; done: boolean }> = [
    {
      id: 'f1-release',
      label: 'Tarik tuas rilis Pos Keamanan',
      done: flags.doorReleased,
    },
    {
      id: 'f1-gobag',
      label: 'Ambil Tas Siaga Bencana',
      done: flags.hasGoBag,
    },
  ];
  if (npc5) {
    items.push({
      id: 'f1-npc5',
      label: 'Ajak pengunjung lobby keluar',
      done: npc5.status !== 'trapped',
    });
  }
  const npc11 = npcs.find((n) => n.id === 'npc-11');
  if (npc11) {
    items.push({
      id: 'f1-npc11',
      label: 'Ajak Tamu Ruang Tunggu Timur',
      done: npc11.status !== 'trapped',
    });
  }
  items.push(
    {
      id: 'f1-exit',
      label: 'Buka pintu keluar utama',
      done: flags.mainDoorOpened,
    },
    ...(!taskDifficulty || taskDifficulty.buildingWireBarrierActive
      ? [
          {
            id: 'f1-wire-barrier',
            label: 'Pasang barikade kabel listrik luar',
            done: flags.wireBarrierF1,
          },
        ]
      : []),
    {
      id: 'f1-assembly',
      label: 'Capai area Titik Kumpul',
      done: completed,
    },
  );
  return finalizeObjectiveSteps(items);
}

export interface WaypointPositions {
  floor5Shelters: readonly { x: number; z: number }[];
  floor5Window?: { x: number; z: number };
  floor5Door: { x: number; z: number };
  floor5GasValve: { x: number; z: number };
  floor5Power: { x: number; z: number };
  floor5LiftLock: { x: number; z: number };
  floor5Stairs: { x: number; z: number };
  floor4Breaker: { x: number; z: number };
  floor4Ups: { x: number; z: number };
  floor4Alarm: { x: number; z: number };
  floor4Stairs: { x: number; z: number };
  floor3Stove: { x: number; z: number };
  floor3Valve: { x: number; z: number };
  floor3SpillMark: { x: number; z: number };
  floor3Stairs: { x: number; z: number };
  floor2Extinguisher: { x: number; z: number };
  floor2Fire: { x: number; z: number };
  floor2Mcb: { x: number; z: number };
  floor2Latch: { x: number; z: number };
  floor2Stairs: { x: number; z: number };
  floor1Release: { x: number; z: number };
  floor1GoBag: { x: number; z: number };
  floor1Exit: { x: number; z: number };
  floor1WireBarrier: { x: number; z: number };
  floor1Assembly: { x: number; z: number };
}

export function getActiveObjectiveTarget(
  activeFloor: FloorId,
  flags: PuzzleFlags,
  doorBreached: boolean,
  inShelter: boolean,
  playerX: number,
  playerZ: number,
  npcs: readonly NpcCompanion[],
  pos: WaypointPositions,
  prolog?: PrologChecklist,
  phase?: QuakePhase,
): ActiveWaypoint {
  const elev = FLOOR_ELEVATION[activeFloor];

  if (activeFloor === 'floor5') {
    if (prolog && phase === 'calm' && !flags.evacuationOpen && !doorBreached) {
      if (!prolog.inspectedDesk) {
        const s = pos.floor5Shelters[1] ?? pos.floor5Shelters[0] ?? { x: -1.65, z: 2.1 };
        return {
          label: 'Orientasi: Meja Kokoh',
          floor: 'floor5',
          x: s.x,
          y: elev + 0.92,
          z: s.z,
          kind: 'shelter',
        };
      }
      if (!prolog.inspectedWindow) {
        const w = pos.floor5Window ?? { x: 0, z: -2.4 };
        return {
          label: 'Orientasi: Jendela Kaca',
          floor: 'floor5',
          x: w.x,
          y: elev + 1.35,
          z: w.z,
          kind: 'action',
        };
      }
      if (!prolog.inspectedDoor) {
        return {
          label: 'Orientasi: Pintu Keluar',
          floor: 'floor5',
          x: pos.floor5Door.x,
          y: elev + 1.4,
          z: pos.floor5Door.z,
          kind: 'action',
        };
      }
    }

    if (!flags.evacuationOpen) {
      let best = pos.floor5Shelters[0] ?? { x: -1.65, z: -0.25 };
      let bestD = Infinity;
      for (const s of pos.floor5Shelters) {
        const d = Math.hypot(playerX - s.x, playerZ - s.z);
        if (d < bestD) {
          bestD = d;
          best = s;
        }
      }
      return {
        label: inShelter ? 'Bertahan Bawah Meja' : 'Berlindung Bawah Meja',
        floor: 'floor5',
        x: best.x,
        y: elev + 0.92,
        z: best.z,
        kind: 'shelter',
      };
    }
    if (!doorBreached) {
      return {
        label: 'Dobrak Pintu Keluar',
        floor: 'floor5',
        x: pos.floor5Door.x,
        y: elev + 1.4,
        z: pos.floor5Door.z,
        kind: 'action',
      };
    }
    if (!flags.gasValveClosed) {
      return {
        label: 'Tutup Katup Gas',
        floor: 'floor5',
        x: pos.floor5GasValve.x,
        y: elev + 1.35,
        z: pos.floor5GasValve.z,
        kind: 'action',
      };
    }
    if (!flags.powerF5Off) {
      return {
        label: 'Matikan Panel Listrik',
        floor: 'floor5',
        x: pos.floor5Power.x,
        y: elev + 1.4,
        z: pos.floor5Power.z,
        kind: 'action',
      };
    }
    if (!flags.liftLockF5) {
      return {
        label: 'Aktifkan Alarm Darurat',
        floor: 'floor5',
        x: pos.floor5LiftLock.x,
        y: elev + 1.35,
        z: pos.floor5LiftLock.z,
        kind: 'action',
      };
    }
    const npc1 = npcs.find((n) => n.id === 'npc-1' && n.status === 'trapped');
    if (npc1) {
      return {
        label: 'Ajak Rekan Kerja',
        floor: 'floor5',
        x: npc1.x,
        y: elev + 1.45,
        z: npc1.z,
        kind: 'npc',
      };
    }
    const npc7 = npcs.find((n) => n.id === 'npc-7' && n.status === 'trapped');
    if (npc7) {
      return {
        label: 'Ajak Manajer R. Rapat',
        floor: 'floor5',
        x: npc7.x,
        y: elev + 1.45,
        z: npc7.z,
        kind: 'npc',
      };
    }
    return {
      label: 'Tangga Barat → Lt. 4',
      floor: 'floor5',
      x: pos.floor5Stairs.x,
      y: elev + 1.45,
      z: pos.floor5Stairs.z,
      kind: 'exit',
    };
  }

  if (activeFloor === 'floor4') {
    if (!flags.breakerF4Off) {
      return {
        label: 'Matikan Sakelar Server',
        floor: 'floor4',
        x: pos.floor4Breaker.x,
        y: elev + 1.4,
        z: pos.floor4Breaker.z,
        kind: 'action',
      };
    }
    if (!flags.upsF4Off) {
      return {
        label: 'Matikan Baterai UPS',
        floor: 'floor4',
        x: pos.floor4Ups.x,
        y: elev + 1.35,
        z: pos.floor4Ups.z,
        kind: 'action',
      };
    }
    if (!flags.alarmF4Pulled) {
      return {
        label: 'Tarik Alarm Darurat',
        floor: 'floor4',
        x: pos.floor4Alarm.x,
        y: elev + 1.38,
        z: pos.floor4Alarm.z,
        kind: 'action',
      };
    }
    const npc2 = npcs.find((n) => n.id === 'npc-2' && n.status === 'trapped');
    if (npc2) {
      return {
        label: 'Selamatkan Teknisi IT',
        floor: 'floor4',
        x: npc2.x,
        y: elev + 1.45,
        z: npc2.z,
        kind: 'npc',
      };
    }
    const npc8 = npcs.find((n) => n.id === 'npc-8' && n.status === 'trapped');
    if (npc8) {
      return {
        label: 'Ajak Analis NOC',
        floor: 'floor4',
        x: npc8.x,
        y: elev + 1.45,
        z: npc8.z,
        kind: 'npc',
      };
    }
    return {
      label: 'Tangga Timur → Lt. 3',
      floor: 'floor4',
      x: pos.floor4Stairs.x,
      y: elev + 1.45,
      z: pos.floor4Stairs.z,
      kind: 'exit',
    };
  }

  if (activeFloor === 'floor3') {
    if (!flags.stoveF3Off) {
      return {
        label: 'Matikan Kompor Dapur',
        floor: 'floor3',
        x: pos.floor3Stove.x,
        y: elev + 1.25,
        z: pos.floor3Stove.z,
        kind: 'action',
      };
    }
    if (!flags.valveF3Closed) {
      return {
        label: 'Tutup Katup Uap',
        floor: 'floor3',
        x: pos.floor3Valve.x,
        y: elev + 1.35,
        z: pos.floor3Valve.z,
        kind: 'action',
      };
    }
    if (!flags.spillMarkF3) {
      return {
        label: 'Pasang Rambu Licin',
        floor: 'floor3',
        x: pos.floor3SpillMark.x,
        y: elev + 0.95,
        z: pos.floor3SpillMark.z,
        kind: 'action',
      };
    }
    const npc3 = npcs.find((n) => n.id === 'npc-3' && n.status === 'trapped');
    if (npc3) {
      return {
        label: 'Selamatkan Staf Medis',
        floor: 'floor3',
        x: npc3.x,
        y: elev + 1.45,
        z: npc3.z,
        kind: 'npc',
      };
    }
    const npc9 = npcs.find((n) => n.id === 'npc-9' && n.status === 'trapped');
    if (npc9) {
      return {
        label: 'Bantu Pasien R. Rawat',
        floor: 'floor3',
        x: npc9.x,
        y: elev + 1.45,
        z: npc9.z,
        kind: 'npc',
      };
    }
    return {
      label: 'Tangga Barat → Lt. 2',
      floor: 'floor3',
      x: pos.floor3Stairs.x,
      y: elev + 1.45,
      z: pos.floor3Stairs.z,
      kind: 'exit',
    };
  }

  if (activeFloor === 'floor2') {
    if (!flags.hasExtinguisher) {
      return {
        label: 'Ambil Tabung APAR',
        floor: 'floor2',
        x: pos.floor2Extinguisher.x,
        y: elev + 1.15,
        z: pos.floor2Extinguisher.z,
        kind: 'action',
      };
    }
    if (!flags.fireExtinguished) {
      return {
        label: 'Padamkan Api Panel',
        floor: 'floor2',
        x: pos.floor2Fire.x,
        y: elev + 1.35,
        z: pos.floor2Fire.z,
        kind: 'action',
      };
    }
    if (!flags.mcbShutOff) {
      return {
        label: 'Matikan Panel MCB',
        floor: 'floor2',
        x: pos.floor2Mcb.x,
        y: elev + 1.45,
        z: pos.floor2Mcb.z,
        kind: 'action',
      };
    }
    if (!flags.doorLatchF2Opened) {
      return {
        label: 'Buka Grendel Pintu',
        floor: 'floor2',
        x: pos.floor2Latch.x,
        y: elev + 1.35,
        z: pos.floor2Latch.z,
        kind: 'action',
      };
    }
    const npc4 = npcs.find((n) => n.id === 'npc-4' && n.status === 'trapped');
    if (npc4) {
      return {
        label: `Selamatkan ${npc4.name}`,
        floor: 'floor2',
        x: npc4.x,
        y: elev + 1.45,
        z: npc4.z,
        kind: 'npc',
      };
    }
    const npc6 = npcs.find((n) => n.id === 'npc-6' && n.status === 'trapped');
    if (npc6) {
      return {
        label: 'Rawat Teknisi Fasilitas',
        floor: 'floor2',
        x: npc6.x,
        y: elev + 1.45,
        z: npc6.z,
        kind: 'npc',
      };
    }
    const npc10 = npcs.find((n) => n.id === 'npc-10' && n.status === 'trapped');
    if (npc10) {
      return {
        label: 'Ajak Staf Dokumentasi',
        floor: 'floor2',
        x: npc10.x,
        y: elev + 1.45,
        z: npc10.z,
        kind: 'npc',
      };
    }
    return {
      label: 'Tangga Timur → Lt. 1',
      floor: 'floor2',
      x: pos.floor2Stairs.x,
      y: elev + 1.45,
      z: pos.floor2Stairs.z,
      kind: 'exit',
    };
  }

  if (!flags.doorReleased) {
    return {
      label: 'Tarik Tuas Rilis',
      floor: 'floor1',
      x: pos.floor1Release.x,
      y: elev + 1.35,
      z: pos.floor1Release.z,
      kind: 'action',
    };
  }
  if (!flags.hasGoBag) {
    return {
      label: 'Ambil Tas Siaga',
      floor: 'floor1',
      x: pos.floor1GoBag.x,
      y: elev + 0.95,
      z: pos.floor1GoBag.z,
      kind: 'action',
    };
  }
  const npc5 = npcs.find((n) => n.id === 'npc-5' && n.status === 'trapped');
  if (npc5) {
    return {
      label: 'Selamatkan Pengunjung',
      floor: 'floor1',
      x: npc5.x,
      y: elev + 1.45,
      z: npc5.z,
      kind: 'npc',
    };
  }
  const npc11 = npcs.find((n) => n.id === 'npc-11' && n.status === 'trapped');
  if (npc11) {
    return {
      label: 'Ajak Tamu R. Tunggu',
      floor: 'floor1',
      x: npc11.x,
      y: elev + 1.45,
      z: npc11.z,
      kind: 'npc',
    };
  }
  if (!flags.mainDoorOpened) {
    return {
      label: 'Buka Pintu Utama',
      floor: 'floor1',
      x: pos.floor1Exit.x,
      y: elev + 1.45,
      z: pos.floor1Exit.z,
      kind: 'action',
    };
  }
  if (!flags.wireBarrierF1) {
    return {
      label: 'Pasang Barikade Kabel',
      floor: 'floor1',
      x: pos.floor1WireBarrier.x,
      y: elev + 0.95,
      z: pos.floor1WireBarrier.z,
      kind: 'action',
    };
  }
  return {
    label: 'Titik Kumpul Aman',
    floor: 'floor1',
    x: pos.floor1Assembly.x,
    y: elev + 1.55,
    z: pos.floor1Assembly.z,
    kind: 'exit',
  };
}

export interface FloorPathPoint {
  x: number;
  z: number;
}

export interface ZoneLessonToast {
  title: string;
  lesson: string;
}

export function getFloorLessonToast(arrivedFloor: FloorId): ZoneLessonToast | null {
  if (arrivedFloor === 'floor4') {
    return {
      title: 'Lantai 5 Dilewati · Tangga Barat',
      lesson: 'Memutus gas & listrik serta mengunci pengaman lift menjaga jalur turun aman tanpa terjepit.',
    };
  }
  if (arrivedFloor === 'floor3') {
    return {
      title: 'Lantai 4 Aman · Zona Tengah',
      lesson: 'Mematikan sakelar server, baterai UPS, dan menarik alarm gedung mencegah sengatan serta mempercepat evakuasi.',
    };
  }
  if (arrivedFloor === 'floor2') {
    return {
      title: 'Lantai 3 Aman · Menuju Arsip',
      lesson: 'Mematikan kompor, menutup katup uap, dan menandai lantai licin melindungi rombongan dari luka bakar & terpeleset.',
    };
  }
  if (arrivedFloor === 'floor1') {
    return {
      title: 'Lantai 2 Aman · Menuju Lobby',
      lesson: 'Memadamkan api panel dengan APAR sebelum mematikan MCB dan melepas grendel menjaga rute bawah tetap aman.',
    };
  }
  return null;
}

export function computeFloorPathWaypoints(
  activeFloor: FloorId,
  playerX: number,
  playerZ: number,
  target: Pick<ActiveWaypoint, 'floor' | 'x' | 'z'>,
): FloorPathPoint[] {
  if (target.floor !== activeFloor) {
    return [{ x: target.x, z: target.z }];
  }

  const points: FloorPathPoint[] = [];
  let sx = playerX;
  let sz = playerZ;

  // Route cleanly through annex room doorways when entering or exiting side wings
  if (activeFloor === 'floor5') {
    const pIn = playerX > 4.55;
    const tIn = target.x > 4.55;
    if (!pIn && tIn) {
      if (playerZ > 4.05) {
        points.push({ x: 2.05, z: 3.55 });
      }
      points.push({ x: 4.5, z: -3.3 });
    } else if (pIn && !tIn) {
      points.push({ x: 4.5, z: -3.3 });
      sx = 4.5;
      sz = -3.3;
      if (sz < 3.45 && target.z > 3.95) {
        points.push({ x: 2.05, z: 3.55 });
      }
    } else if (!pIn && !tIn && ((sz < 3.45 && target.z > 3.95) || (sz > 4.05 && target.z < 3.35))) {
      points.push({ x: 2.05, z: 3.55 });
    }
  } else if (activeFloor === 'floor4') {
    const pIn = playerX < -4.65;
    const tIn = target.x < -4.65;
    if (!pIn && tIn) {
      if (playerZ > 4.05) {
        const westDist = Math.hypot(playerX - -2.6, playerZ - 3.8) + Math.hypot(-4.62 - -2.6, 0.2 - 3.8);
        const eastDist = Math.hypot(playerX - 3.4, playerZ - 3.8) + Math.hypot(-4.62 - 3.4, 0.2 - 3.8);
        points.push(westDist < eastDist ? { x: -2.6, z: 3.8 } : { x: 3.4, z: 3.8 });
      }
      points.push({ x: -4.62, z: 0.2 });
    } else if (pIn && !tIn) {
      points.push({ x: -4.62, z: 0.2 });
      sx = -4.62;
      sz = 0.2;
      if (target.z > 4.05) {
        const westDist = Math.hypot(sx - -2.6, sz - 3.8) + Math.hypot(target.x - -2.6, target.z - 3.8);
        const eastDist = Math.hypot(sx - 3.4, sz - 3.8) + Math.hypot(target.x - 3.4, target.z - 3.8);
        points.push(westDist < eastDist ? { x: -2.6, z: 3.8 } : { x: 3.4, z: 3.8 });
      }
    } else if (!pIn && !tIn) {
      const crossingSouth = sz < 3.65 && target.z > 4.05;
      const crossingNorth = sz > 4.15 && target.z < 3.55;
      if (crossingSouth || crossingNorth) {
        const westDist = Math.hypot(sx - -2.6, sz - 3.8) + Math.hypot(target.x - -2.6, target.z - 3.8);
        const eastDist = Math.hypot(sx - 3.4, sz - 3.8) + Math.hypot(target.x - 3.4, target.z - 3.8);
        points.push(westDist < eastDist ? { x: -2.6, z: 3.8 } : { x: 3.4, z: 3.8 });
      }
    }
  } else if (activeFloor === 'floor3') {
    const pIn = playerX > 4.95;
    const tIn = target.x > 4.95;
    if (!pIn && tIn) {
      if (playerZ > 4.05) {
        const westDist = Math.hypot(playerX - -2.4, playerZ - 3.8) + Math.hypot(4.92 - -2.4, -2.3 - 3.8);
        const eastDist = Math.hypot(playerX - 3.2, playerZ - 3.8) + Math.hypot(4.92 - 3.2, -2.3 - 3.8);
        points.push(westDist < eastDist ? { x: -2.4, z: 3.8 } : { x: 3.2, z: 3.8 });
      }
      points.push({ x: 4.92, z: -2.3 });
    } else if (pIn && !tIn) {
      points.push({ x: 4.92, z: -2.3 });
      sx = 4.92;
      sz = -2.3;
      if (target.z > 4.05) {
        const westDist = Math.hypot(sx - -2.4, sz - 3.8) + Math.hypot(target.x - -2.4, target.z - 3.8);
        const eastDist = Math.hypot(sx - 3.2, sz - 3.8) + Math.hypot(target.x - 3.2, target.z - 3.8);
        points.push(westDist < eastDist ? { x: -2.4, z: 3.8 } : { x: 3.2, z: 3.8 });
      }
    } else if (!pIn && !tIn) {
      const crossingSouth = sz < 3.65 && target.z > 4.05;
      const crossingNorth = sz > 4.15 && target.z < 3.55;
      if (crossingSouth || crossingNorth) {
        const westDist = Math.hypot(sx - -2.4, sz - 3.8) + Math.hypot(target.x - -2.4, target.z - 3.8);
        const eastDist = Math.hypot(sx - 3.2, sz - 3.8) + Math.hypot(target.x - 3.2, target.z - 3.8);
        points.push(westDist < eastDist ? { x: -2.4, z: 3.8 } : { x: 3.2, z: 3.8 });
      }
    }
  } else if (activeFloor === 'floor2') {
    const pIn = playerX < -5.15;
    const tIn = target.x < -5.15;
    if (!pIn && tIn) {
      if (playerZ < 3.35 && playerX > -1.45) {
        points.push({ x: -1.6, z: 0.0 });
      }
      points.push({ x: -5.12, z: -0.1 });
    } else if (pIn && !tIn) {
      points.push({ x: -5.12, z: -0.1 });
      sx = -5.12;
      sz = -0.1;
      if (target.z < 3.35 && target.x > -1.45) {
        points.push({ x: -1.6, z: 0.0 });
      }
    } else if (
      !pIn &&
      !tIn &&
      sz < 3.35 &&
      target.z < 3.35 &&
      ((sx < -1.7 && target.x > -1.45) || (sx > -1.45 && target.x < -1.7))
    ) {
      points.push({ x: -1.6, z: 0.0 });
    }
  } else if (activeFloor === 'floor1') {
    const pIn = playerX > 5.35;
    const tIn = target.x > 5.35;
    if (pIn !== tIn) {
      points.push({ x: 5.32, z: 2.3 });
      sx = 5.32;
      sz = 2.3;
    }
    if (sx > -4.35 && target.x < -5.2) {
      points.push({ x: -4.5, z: 1.6 });
    }
  }

  points.push({ x: target.x, z: target.z });
  return points;
}

// ---------------------------------------------------------------------------
// Mode Pelajar (1-Story 8-Classroom School Helpers)
// ---------------------------------------------------------------------------

export interface SchoolClassroomBound {
  id: string;
  label: string;
  row: 'north' | 'south';
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  centerX: number;
  centerZ: number;
}

export const SCHOOL_CLASSROOM_BOUNDS: readonly SchoolClassroomBound[] = [
  { id: 'kelas-1', label: 'Kelas 1', row: 'north', minX: 15.5, maxX: 22.5, minZ: -9.8, maxZ: -1.8, centerX: 19.0, centerZ: -5.8 },
  { id: 'kelas-2', label: 'Kelas 2', row: 'north', minX: 8.5, maxX: 15.5, minZ: -9.8, maxZ: -1.8, centerX: 12.0, centerZ: -5.8 },
  { id: 'kelas-3', label: 'Kelas 3', row: 'north', minX: 1.5, maxX: 8.5, minZ: -9.8, maxZ: -1.8, centerX: 5.0, centerZ: -5.8 },
  { id: 'kelas-4', label: 'Kelas 4 · Lab', row: 'north', minX: -5.5, maxX: 1.5, minZ: -9.8, maxZ: -1.8, centerX: -2.0, centerZ: -5.8 },
  { id: 'kelas-5', label: 'Kelas 5', row: 'south', minX: 15.5, maxX: 22.5, minZ: 1.8, maxZ: 9.8, centerX: 19.0, centerZ: 5.8 },
  { id: 'kelas-6', label: 'Kelas 6 · UKS', row: 'south', minX: 8.5, maxX: 15.5, minZ: 1.8, maxZ: 9.8, centerX: 12.0, centerZ: 5.8 },
  { id: 'kelas-7', label: 'Kelas 7', row: 'south', minX: 1.5, maxX: 8.5, minZ: 1.8, maxZ: 9.8, centerX: 5.0, centerZ: 5.8 },
  { id: 'kelas-8', label: 'Kelas 8', row: 'south', minX: -5.5, maxX: 1.5, minZ: 1.8, maxZ: 9.8, centerX: -2.0, centerZ: 5.8 },
];

export function getClassroomLabelAt(x: number, z: number): string {
  if (x < -5.5) return 'Lapangan Sekolah';
  for (const room of SCHOOL_CLASSROOM_BOUNDS) {
    if (x >= room.minX && x <= room.maxX && z >= room.minZ && z <= room.maxZ) {
      return room.label;
    }
  }
  return 'Koridor Sekolah';
}

export interface SchoolObjectivePositions {
  shelters: readonly { x: number; z: number }[];
  windowZone: { x: number; z: number };
  doorBreach: { x: number; z: number };
  powerPanel: { x: number; z: number };
  uksBag: { x: number; z: number };
  uksBagLabel?: string;
  alarm: { x: number; z: number };
  mainExit: { x: number; z: number };
  assembly: { x: number; z: number };
}

export function getSchoolObjectiveSteps(
  flags: PuzzleFlags,
  doorBreached: boolean,
  npcs: readonly NpcCompanion[],
  completed = false,
  prolog?: PrologChecklist,
  phase?: QuakePhase,
  uksRoomLabel?: string,
  taskDifficulty?: MagnitudeTaskDifficulty,
): ObjectiveStep[] {
  if (prolog && phase === 'calm' && !flags.evacuationOpen) {
    return finalizeObjectiveSteps([
      {
        id: 'sch-prolog-desk',
        label: 'Kenali meja belajar kokoh (Kelas 1)',
        done: prolog.inspectedDesk,
      },
      {
        id: 'sch-prolog-window',
        label: 'Kenali area jendela kaca kelas',
        done: prolog.inspectedWindow,
      },
      {
        id: 'sch-prolog-door',
        label: 'Kenali pintu keluar Kelas 1',
        done: prolog.inspectedDoor,
      },
      {
        id: 'sch-ready',
        label: 'Siap merunduk saat guncangan mulai',
        done: false,
      },
    ]);
  }

  const roomOf = (n: NpcCompanion, fallback: string) =>
    n.roleLabel && /Kelas/i.test(n.roleLabel) ? n.roleLabel : fallback;

  const npc1 = npcs.find((n) => n.id === 'npc-1');
  const npc2 = npcs.find((n) => n.id === 'npc-2');
  const npc3 = npcs.find((n) => n.id === 'npc-3');
  const npc4 = npcs.find((n) => n.id === 'npc-4');
  const npc5 = npcs.find((n) => n.id === 'npc-5');
  const npc6 = npcs.find((n) => n.id === 'npc-6');

  const items: Array<{ id: string; label: string; done: boolean }> = [
    {
      id: 'sch-shelter',
      label: 'Berlindung bawah meja (Kelas 1)',
      done: flags.evacuationOpen,
    },
    ...(!taskDifficulty || taskDifficulty.schoolDoorJammed
      ? [
          {
            id: 'sch-door',
            label: 'Buka pintu Kelas 1 ke koridor',
            done: doorBreached,
          },
        ]
      : []),
  ];
  if (npc1) {
    items.push({
      id: 'sch-npc1',
      label: `Ajak ${npc1.name} (${roomOf(npc1, 'Kelas 1')})`,
      done: npc1.status !== 'trapped',
    });
  }
  if (npc6) {
    items.push({
      id: 'sch-npc6',
      label: `Ajak ${npc6.name} (${roomOf(npc6, 'Kelas 2')})`,
      done: npc6.status !== 'trapped',
    });
  }
  if (npc2) {
    items.push({
      id: 'sch-npc2',
      label: `Ajak ${npc2.name} (${roomOf(npc2, 'Kelas 3')})`,
      done: npc2.status !== 'trapped',
    });
  }
  if (npc5) {
    items.push({
      id: 'sch-npc5',
      label: `Ajak ${npc5.name} (${roomOf(npc5, 'Kelas 7')})`,
      done: npc5.status !== 'trapped',
    });
  }
  items.push({
    id: 'sch-uks',
    label: `Ambil Tas P3K (${uksRoomLabel || 'Kelas 6 · UKS'})`,
    done: flags.hasGoBag,
  });
  if (npc4) {
    items.push({
      id: 'sch-npc4',
      label: `Ajak ${npc4.name} (${roomOf(npc4, 'Kelas 6 · UKS')})`,
      done: npc4.status !== 'trapped',
    });
  }
  if (npc3) {
    items.push({
      id: 'sch-npc3',
      label: `Ajak ${npc3.name} (${roomOf(npc3, 'Kelas 4 · Lab')})`,
      done: npc3.status !== 'trapped',
    });
  }
  items.push(
    ...(!taskDifficulty || taskDifficulty.schoolPowerTaskActive
      ? [
          {
            id: 'sch-power',
            label: 'Matikan sakelar listrik koridor',
            done: flags.powerF5Off,
          },
        ]
      : []),
    {
      id: 'sch-alarm',
      label: 'Tekan bel alarm sekolah',
      done: flags.alarmF4Pulled,
    },
    {
      id: 'sch-exit',
      label: 'Buka pintu keluar sekolah',
      done: flags.mainDoorOpened,
    },
    {
      id: 'sch-assembly',
      label: 'Berkumpul di Lapangan Titik Kumpul',
      done: completed,
    },
  );
  return finalizeObjectiveSteps(items);
}

export function getSchoolActiveObjectiveTarget(
  flags: PuzzleFlags,
  doorBreached: boolean,
  inShelter: boolean,
  playerX: number,
  playerZ: number,
  npcs: readonly NpcCompanion[],
  pos: SchoolObjectivePositions,
  prolog?: PrologChecklist,
  phase?: QuakePhase,
): ActiveWaypoint {
  if (prolog && phase === 'calm' && !flags.evacuationOpen) {
    if (!prolog.inspectedDesk) {
      const s = pos.shelters[0] ?? { x: 19.0, z: -4.2 };
      return {
        label: 'Amati Meja Belajar',
        floor: 'floor1',
        x: s.x,
        y: 0.9,
        z: s.z,
        kind: 'shelter',
      };
    }
    if (!prolog.inspectedWindow) {
      return {
        label: 'Kenali Jendela Kaca',
        floor: 'floor1',
        x: pos.windowZone.x,
        y: 1.35,
        z: pos.windowZone.z,
        kind: 'action',
      };
    }
    if (!prolog.inspectedDoor) {
      return {
        label: 'Kenali Pintu Kelas 1',
        floor: 'floor1',
        x: pos.doorBreach.x,
        y: 1.35,
        z: pos.doorBreach.z,
        kind: 'action',
      };
    }
  }

  if (!flags.evacuationOpen) {
    let best = pos.shelters[0] ?? { x: 19.0, z: -4.2 };
    let bestD = Infinity;
    for (const s of pos.shelters) {
      const d = Math.hypot(playerX - s.x, playerZ - s.z);
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    }
    return {
      label: inShelter ? 'Bertahan Bawah Meja' : 'Merunduk Bawah Meja',
      floor: 'floor1',
      x: best.x,
      y: 0.92,
      z: best.z,
      kind: 'shelter',
    };
  }

  if (!doorBreached) {
    return {
      label: 'Buka Pintu Kelas 1',
      floor: 'floor1',
      x: pos.doorBreach.x,
      y: 1.35,
      z: pos.doorBreach.z,
      kind: 'action',
    };
  }

  const schoolNpcRoom = (n: NpcCompanion, fallback: string) =>
    n.roleLabel && /Kelas/i.test(n.roleLabel) ? n.roleLabel : fallback;

  const npc1 = npcs.find((n) => n.id === 'npc-1' && n.status === 'trapped');
  if (npc1) {
    return {
      label: `Ajak ${npc1.name} (${schoolNpcRoom(npc1, 'Kelas 1')})`,
      floor: 'floor1',
      x: npc1.x,
      y: 1.3,
      z: npc1.z,
      kind: 'npc',
    };
  }

  const npc6 = npcs.find((n) => n.id === 'npc-6' && n.status === 'trapped');
  if (npc6) {
    return {
      label: `Ajak ${npc6.name} (${schoolNpcRoom(npc6, 'Kelas 2')})`,
      floor: 'floor1',
      x: npc6.x,
      y: 1.3,
      z: npc6.z,
      kind: 'npc',
    };
  }

  const npc2 = npcs.find((n) => n.id === 'npc-2' && n.status === 'trapped');
  if (npc2) {
    return {
      label: `Ajak ${npc2.name} (${schoolNpcRoom(npc2, 'Kelas 3')})`,
      floor: 'floor1',
      x: npc2.x,
      y: 1.3,
      z: npc2.z,
      kind: 'npc',
    };
  }

  const npc5 = npcs.find((n) => n.id === 'npc-5' && n.status === 'trapped');
  if (npc5) {
    return {
      label: `Ajak ${npc5.name} (${schoolNpcRoom(npc5, 'Kelas 7')})`,
      floor: 'floor1',
      x: npc5.x,
      y: 1.3,
      z: npc5.z,
      kind: 'npc',
    };
  }

  if (!flags.hasGoBag) {
    return {
      label: `Tas P3K (${pos.uksBagLabel ?? 'Kelas 6 · UKS'})`,
      floor: 'floor1',
      x: pos.uksBag.x,
      y: 0.95,
      z: pos.uksBag.z,
      kind: 'action',
    };
  }

  const npc4 = npcs.find((n) => n.id === 'npc-4' && n.status === 'trapped');
  if (npc4) {
    return {
      label: `Ajak ${npc4.name} (${schoolNpcRoom(npc4, 'UKS')})`,
      floor: 'floor1',
      x: npc4.x,
      y: 1.3,
      z: npc4.z,
      kind: 'npc',
    };
  }

  const npc3 = npcs.find((n) => n.id === 'npc-3' && n.status === 'trapped');
  if (npc3) {
    return {
      label: `Ajak ${npc3.name} (${schoolNpcRoom(npc3, 'Kelas 4')})`,
      floor: 'floor1',
      x: npc3.x,
      y: 1.3,
      z: npc3.z,
      kind: 'npc',
    };
  }

  if (!flags.powerF5Off) {
    return {
      label: 'Matikan Listrik Koridor',
      floor: 'floor1',
      x: pos.powerPanel.x,
      y: 1.35,
      z: pos.powerPanel.z,
      kind: 'action',
    };
  }

  if (!flags.alarmF4Pulled) {
    return {
      label: 'Tekan Alarm Sekolah',
      floor: 'floor1',
      x: pos.alarm.x,
      y: 1.35,
      z: pos.alarm.z,
      kind: 'action',
    };
  }

  if (!flags.mainDoorOpened) {
    return {
      label: 'Pintu Keluar Sekolah',
      floor: 'floor1',
      x: pos.mainExit.x,
      y: 1.4,
      z: pos.mainExit.z,
      kind: 'exit',
    };
  }

  return {
    label: 'Titik Kumpul Lapangan',
    floor: 'floor1',
    x: pos.assembly.x,
    y: 1.5,
    z: pos.assembly.z,
    kind: 'exit',
  };
}

type SchoolNavNodeId =
  | 'kelas-1'
  | 'kelas-2'
  | 'kelas-3'
  | 'kelas-4'
  | 'kelas-5'
  | 'kelas-6'
  | 'kelas-7'
  | 'kelas-8'
  | 'corr-1'
  | 'corr-2'
  | 'corr-3'
  | 'corr-4'
  | 'yard';

function getSchoolNavNode(x: number, z: number): SchoolNavNodeId {
  if (x < -5.45) return 'yard';
  for (const room of SCHOOL_CLASSROOM_BOUNDS) {
    if (x >= room.minX && x <= room.maxX && z >= room.minZ && z <= room.maxZ) {
      return room.id as SchoolNavNodeId;
    }
  }
  if (x >= 15.5) return 'corr-1';
  if (x >= 8.5) return 'corr-2';
  if (x >= 1.5) return 'corr-3';
  return 'corr-4';
}

const SCHOOL_NAV_EDGES: Record<
  SchoolNavNodeId,
  Array<{ to: SchoolNavNodeId; via: FloorPathPoint; center: FloorPathPoint }>
> = {
  'kelas-1': [{ to: 'corr-1', via: { x: 19.0, z: -1.8 }, center: { x: 19.0, z: 0.0 } }],
  'kelas-2': [{ to: 'corr-2', via: { x: 12.0, z: -1.8 }, center: { x: 12.0, z: 0.0 } }],
  'kelas-3': [{ to: 'corr-3', via: { x: 5.0, z: -1.8 }, center: { x: 5.0, z: 0.0 } }],
  'kelas-4': [{ to: 'corr-4', via: { x: -2.0, z: -1.8 }, center: { x: -2.0, z: 0.0 } }],
  'kelas-5': [{ to: 'corr-1', via: { x: 19.0, z: 1.8 }, center: { x: 19.0, z: 0.0 } }],
  'kelas-6': [{ to: 'corr-2', via: { x: 12.0, z: 1.8 }, center: { x: 12.0, z: 0.0 } }],
  'kelas-7': [{ to: 'corr-3', via: { x: 5.0, z: 1.8 }, center: { x: 5.0, z: 0.0 } }],
  'kelas-8': [{ to: 'corr-4', via: { x: -2.0, z: 1.8 }, center: { x: -2.0, z: 0.0 } }],

  'corr-1': [
    { to: 'kelas-1', via: { x: 19.0, z: -1.8 }, center: { x: 19.0, z: -5.8 } },
    { to: 'kelas-5', via: { x: 19.0, z: 1.8 }, center: { x: 19.0, z: 5.8 } },
    { to: 'corr-2', via: { x: 15.5, z: 0.0 }, center: { x: 12.0, z: 0.0 } },
  ],
  'corr-2': [
    { to: 'kelas-2', via: { x: 12.0, z: -1.8 }, center: { x: 12.0, z: -5.8 } },
    { to: 'kelas-6', via: { x: 12.0, z: 1.8 }, center: { x: 12.0, z: 5.8 } },
    { to: 'corr-1', via: { x: 15.5, z: 0.0 }, center: { x: 19.0, z: 0.0 } },
    { to: 'corr-3', via: { x: 8.5, z: 0.95 }, center: { x: 5.0, z: 0.0 } },
  ],
  'corr-3': [
    { to: 'kelas-3', via: { x: 5.0, z: -1.8 }, center: { x: 5.0, z: -5.8 } },
    { to: 'kelas-7', via: { x: 5.0, z: 1.8 }, center: { x: 5.0, z: 5.8 } },
    { to: 'corr-2', via: { x: 8.5, z: 0.95 }, center: { x: 12.0, z: 0.0 } },
    { to: 'corr-4', via: { x: 1.5, z: 0.0 }, center: { x: -2.0, z: 0.0 } },
  ],
  'corr-4': [
    { to: 'kelas-4', via: { x: -2.0, z: -1.8 }, center: { x: -2.0, z: -5.8 } },
    { to: 'kelas-8', via: { x: -2.0, z: 1.8 }, center: { x: -2.0, z: 5.8 } },
    { to: 'corr-3', via: { x: 1.5, z: 0.0 }, center: { x: 5.0, z: 0.0 } },
    { to: 'yard', via: { x: -5.5, z: 0.0 }, center: { x: -8.5, z: 0.0 } },
  ],
  yard: [{ to: 'corr-4', via: { x: -5.5, z: 0.0 }, center: { x: -2.0, z: 0.0 } }],
};

/**
 * Doorway-aware shortest path across the 8 independent classrooms, central corridor (safely passing
 * partial fallen bookcase at x=8.5 and shattered glass at x in [-4.8, -3.2]), and west courtyard exit.
 */
export function computeSchoolPathWaypoints(
  playerX: number,
  playerZ: number,
  target: Pick<ActiveWaypoint, 'x' | 'z'>,
): FloorPathPoint[] {
  const startNode = getSchoolNavNode(playerX, playerZ);
  const endNode = getSchoolNavNode(target.x, target.z);

  if (startNode === endNode) {
    // Route safely along south corridor lane (z = +0.95) when crossing shattered glass in west corridor
    if (
      startNode === 'corr-4' &&
      ((playerX > -3.2 && target.x < -4.8) || (playerX < -4.8 && target.x > -3.2)) &&
      (playerZ < 0.25 || target.z < 0.25)
    ) {
      return [
        { x: -3.2, z: 0.95 },
        { x: -4.95, z: 0.95 },
        { x: target.x, z: target.z },
      ];
    }
    return [{ x: target.x, z: target.z }];
  }

  // BFS shortest path over the school graph
  const queue: SchoolNavNodeId[] = [startNode];
  const visited = new Set<SchoolNavNodeId>([startNode]);
  const parent = new Map<
    SchoolNavNodeId,
    { prev: SchoolNavNodeId; via: FloorPathPoint; center: FloorPathPoint }
  >();

  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (cur === endNode) break;
    for (const edge of SCHOOL_NAV_EDGES[cur]) {
      if (!visited.has(edge.to)) {
        visited.add(edge.to);
        parent.set(edge.to, { prev: cur, via: edge.via, center: edge.center });
        queue.push(edge.to);
      }
    }
  }

  const waypoints: FloorPathPoint[] = [];
  if (visited.has(endNode)) {
    const steps: Array<{ node: SchoolNavNodeId; via: FloorPathPoint; center: FloorPathPoint }> = [];
    let cur: SchoolNavNodeId = endNode;
    while (cur !== startNode) {
      const link = parent.get(cur);
      if (!link) break;
      steps.push({ node: cur, via: link.via, center: link.center });
      cur = link.prev;
    }
    steps.reverse();

    const SAFE_CORRIDOR_LANE_Z = 0.95;
    for (let i = 0; i < steps.length; i++) {
      const st = steps[i];
      if (st.node === 'yard') {
        waypoints.push({ x: -4.0, z: SAFE_CORRIDOR_LANE_Z });
      }
      waypoints.push(st.via);
      if (st.node === 'corr-4' && i === 0 && startNode === 'yard') {
        waypoints.push({ x: -4.0, z: SAFE_CORRIDOR_LANE_Z });
      }
    }
  }

  waypoints.push({ x: target.x, z: target.z });
  return waypoints;
}

export function computeStudentSafetyScore(
  checklist: SafetyChecklist,
  metrics: {
    completed: boolean;
    npcsSaved: number;
    npcsTotal: number;
    quizCorrect?: number;
    quizTotal?: number;
  },
): {
  score: number;
  grade: string;
  rank: SafetyRank;
} {
  // Relaxed learning evaluation: zero HP/time penalty, rewards completing practice steps & teamwork
  let score = 35; // Base participation credit in learning mode
  if (checklist.dropCoverHold) score += 15;
  if (checklist.stayedInsideDuringPeak) score += 10;
  if (checklist.neutralizedHazards) score += 15;
  if (metrics.completed || checklist.reachedAssemblyPoint) score += 15;
  const npcRatio =
    metrics.npcsTotal > 0 ? clamp(metrics.npcsSaved / metrics.npcsTotal, 0, 1) : 1;
  score += Math.round(npcRatio * 10);
  const qTotal = metrics.quizTotal ?? 0;
  const qCorrect = metrics.quizCorrect ?? 0;
  if (qTotal > 0 && qCorrect === qTotal) {
    score = Math.min(100, score + 5);
  }
  const finalScore = clamp(score, 0, 100);
  let rank: SafetyRank = 'A';
  let grade = 'Pelajar Siaga';
  if (finalScore >= 85 && metrics.completed) {
    rank = 'S';
    grade = 'Duta Siaga Sekolah';
  } else if (finalScore < 60 && !metrics.completed) {
    rank = 'A';
    grade = 'Terus Berlatih';
  }
  return { score: finalScore, grade, rank };
}

export function buildStudentDecisionLog(input: DecisionLogInput): DecisionLogEntry[] {
  return [
    {
      id: 'student_dcho',
      floor: 'floor1',
      title: 'Langkah 1 · Berlindung di Kelas 1',
      choiceLabel:
        input.dropCoverHold && input.stayedInsideDuringPeak
          ? 'Merunduk di kolong meja kelas & melindungi kepala hingga gempa reda'
          : 'Berlatih mencari meja kelas sebagai pelindung pertama',
      isSafe: input.dropCoverHold,
      impactText: input.dropCoverHold
        ? 'Kepala terlindungi dari kaca jendela & benda jatuh'
        : 'Ingat selalu merunduk bawah meja sebelum keluar kelas',
      lesson:
        'Saat ruang kelas berguncang, jangan langsung lari keluar. Merunduk di bawah meja, lindungi kepala, dan pegang kaki meja.',
    },
    {
      id: 'student_detour',
      floor: 'floor1',
      title: 'Langkah 2 · Evakuasi Koridor Sekolah',
      choiceLabel: 'Melewati sisi koridor yang aman saat terhalang rak jatuh',
      isSafe: true,
      impactText: 'Menghindari rak buku tumbang & pecahan kaca di koridor',
      lesson:
        'Jika koridor sekolah terhalang, pilih sisi jalan yang aman dan bebas hambatan untuk menuju jalur keluar.',
    },
    {
      id: 'student_mitigation',
      floor: 'floor1',
      title: 'Langkah 3 · Listrik, Tas P3K & Alarm',
      choiceLabel:
        input.hazardsCleared >= 2 || input.hasGoBag
          ? 'Mematikan sakelar listrik, menekan alarm & membawa Tas P3K UKS'
          : 'Mengenal lokasi sakelar listrik, kotak P3K UKS & bel sekolah',
      isSafe: input.hazardsCleared >= 1 || input.hasGoBag,
      impactText: 'Mengurangi risiko korsleting & menyiapkan pertolongan pertama di lapangan',
      lesson:
        'Mematikan listrik koridor mencegah korsleting, dan kotak P3K UKS sangat berguna di Titik Kumpul.',
    },
    {
      id: 'student_teamwork',
      floor: 'floor1',
      title: 'Langkah 4 · Teman Sekelas & Titik Kumpul',
      choiceLabel: input.completed
        ? `Mengajak ${input.npcsSaved}/${input.npcsTotal} teman menuju Titik Kumpul lapangan`
        : 'Menuju area terbuka Lapangan Sekolah',
      isSafe: input.completed && input.npcsSaved >= Math.max(1, input.npcsTotal - 1),
      impactText: input.completed
        ? 'Seluruh siswa berkumpul aman di area terbuka jauh dari bangunan'
        : 'Selesaikan rute hingga tanda hijau Titik Kumpul lapangan',
      lesson:
        'Selalu ajak teman sekelas agar tidak ada yang tertinggal, lalu tunggu guru di Titik Kumpul lapangan.',
    },
  ];
}

/**
 * Computes Y-axis rotation for a floor chevron whose geometry tip points along local +Z.
 * Rotating local (0, 0, +1) around +Y by theta produces (sin(theta), 0, cos(theta)).
 */
export function computeFloorChevronAngle(dx: number, dz: number): number {
  return Math.atan2(dx, dz);
}

export type NavTargetKind = 'shelter' | 'action' | 'npc' | 'exit';

export interface NavTargetColorPalette {
  chevronHex: number;
  beaconHex: number;
}

/**
 * Resolves unified 3D floor chevron & target beacon hex colors matching target kind and colorblind mode
 * across Gempa Kuat, Mode Pelajar, Mode Rumah, and Mode Tsunami.
 */
export function resolveNavTargetColors(
  kind: NavTargetKind,
  colorblindMode = false,
): NavTargetColorPalette {
  if (kind === 'shelter' || kind === 'exit') {
    return colorblindMode
      ? { chevronHex: 0xf0e442, beaconHex: 0xf0e442 }
      : { chevronHex: 0x00ff88, beaconHex: 0x00a859 };
  }
  if (kind === 'npc') {
    return colorblindMode
      ? { chevronHex: 0x56b4e9, beaconHex: 0x56b4e9 }
      : { chevronHex: 0x38bdf8, beaconHex: 0x38bdf8 };
  }
  return colorblindMode
    ? { chevronHex: 0xe69f00, beaconHex: 0xe69f00 }
    : { chevronHex: 0xf5a623, beaconHex: 0xf5a623 };
}

/**
 * Computes local X-axis pitch (for rotation.order = 'YXZ') so a floor chevron or ribbon pointing
 * along local +Z aligns flush with sloped terrain without clipping uphill or floating downhill.
 */
export function computeTerrainSlopePitch(
  heightBehind: number,
  heightAhead: number,
  spanDist: number,
): number {
  const safeSpan = Math.max(0.05, spanDist);
  const rawPitch = -Math.atan2(heightAhead - heightBehind, safeSpan);
  const clamped = clamp(rawPitch, -0.68, 0.68);
  return clamped === 0 ? 0 : clamped;
}

export function evaluateSplashProgress(
  elapsedMs: number,
  minDurationMs: number,
  allLoaded: boolean,
  assetRatio: number,
  safetyVerified = true,
): { readyToFinish: boolean; displayRatio: number; percent: number } {
  const safeMin = Math.max(1, minDurationMs);
  const safeElapsed = Math.max(0, elapsedMs);
  const safeAsset = clamp(assetRatio, 0, 1);
  const timeRatio = Math.min(1, safeElapsed / safeMin);
  const readyToFinish =
    safeElapsed >= safeMin && Boolean(allLoaded) && safeAsset >= 1 && Boolean(safetyVerified);
  const displayRatio = readyToFinish
    ? 1
    : safeElapsed < safeMin
      ? Math.min(0.96, safeAsset * 0.42 + timeRatio * 0.54)
      : Math.min(0.99, Math.max(safeAsset * 0.99, 0.54 + safeAsset * 0.44));
  const rawPercent = Math.round(displayRatio * 100);
  return {
    readyToFinish,
    displayRatio,
    percent: readyToFinish ? 100 : Math.min(99, rawPercent),
  };
}

export interface RunVariation {
  variantId: 0 | 1 | 2;
  /** X offset in meters for the school corridor collapsed bookcase / secondary rubble (keeps doorways & wide detour open). */
  schoolBarricadeX: number;
  /** Z lane side for school glass shard fan ('north' or 'south'). */
  schoolGlassSide: 'north' | 'south';
  /** Secondary rubble Z offset for Floors 4-1 corridor hazard variation. */
  buildingRubbleZ: number;
  /** Delay before electrical arc surge peaks intensify during S-wave/aftershock. */
  arcIntervalSec: number;
}

export function generateRunVariation(seed: number, magnitude = DEFAULT_MAGNITUDE): RunVariation {
  const normalized = Math.abs(Math.floor(seed)) % 3;
  const variantId = normalized as 0 | 1 | 2;
  const schoolBarricadeX = variantId === 0 ? 8.5 : variantId === 1 ? 15.5 : 1.5;
  const schoolGlassSide: 'north' | 'south' = variantId === 1 ? 'south' : 'north';
  const buildingRubbleZ = variantId === 0 ? 6.6 : variantId === 1 ? 5.1 : 6.0;
  const preset = getMagnitudePreset(magnitude);
  const arcIntervalSec = Math.max(2.2, 5.4 - preset.damageTier * 0.72);
  return {
    variantId,
    schoolBarricadeX,
    schoolGlassSide,
    buildingRubbleZ,
    arcIntervalSec,
  };
}

export type ObstacleCue = 'crouch' | 'jump' | 'danger' | null;

export interface MinimapNpcPin {
  x: number;
  z: number;
  injured: boolean;
  following: boolean;
}

export interface MinimapHazardPin {
  x: number;
  z: number;
  w: number;
  d: number;
  kind: 'crouch' | 'jump' | 'danger' | 'block' | 'task';
}

export interface MinimapState {
  isSchool: boolean;
  isTsunami?: boolean;
  isHouse?: boolean;
  shorelineZ?: number;
  waveFrontZ?: number;
  houseRooms?: Array<{ x: number; z: number; w: number; d: number; label: string }>;
  annexRect?: { minX: number; maxX: number; minZ: number; maxZ: number };
  floorLabel: string;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  playerX: number;
  playerZ: number;
  playerYaw: number;
  targetX: number | null;
  targetZ: number | null;
  exitX: number;
  exitZ: number;
  npcs: MinimapNpcPin[];
  hazards: MinimapHazardPin[];
}

export type TimelineEventKind = 'mistake' | 'milestone' | 'rescue' | 'prep';

export interface TimelineEventEntry {
  id: string;
  timeSec: number;
  floor: FloorId;
  kind: TimelineEventKind;
  title: string;
  detail: string;
}

export function appendTimelineEvent(
  list: TimelineEventEntry[],
  entry: Omit<TimelineEventEntry, 'timeSec'> & { timeSec: number },
  dedupeWindowSec = 4.5,
  maxEntries = 24,
): TimelineEventEntry[] {
  const roundedTime = Math.max(0, Math.round(entry.timeSec));
  const duplicate = list.find(
    (e) => e.id === entry.id && Math.abs(e.timeSec - roundedTime) <= dedupeWindowSec,
  );
  if (duplicate) return list;
  const next = [...list, { ...entry, timeSec: roundedTime }];
  if (next.length > maxEntries) {
    return next.slice(next.length - maxEntries);
  }
  return next;
}

export interface IndoorSmokeInput {
  isIndoors: boolean;
  isCrouching: boolean;
  isProtectingHead: boolean;
  nearActiveFire: boolean;
  nearActiveSteam: boolean;
  quakeIntensity: number;
  isAftershock: boolean;
  damageTier: number;
}

export interface IndoorSmokeState {
  smokeLevel: number;
  isDense: boolean;
  needsCrouch: boolean;
  focusDrainPerSec: number;
}

export function evaluateIndoorSmokeHazard(input: IndoorSmokeInput): IndoorSmokeState {
  if (!input.isIndoors) {
    return { smokeLevel: 0, isDense: false, needsCrouch: false, focusDrainPerSec: 0 };
  }
  const sourceSmoke =
    (input.nearActiveFire ? 0.65 : 0) +
    (input.nearActiveSteam ? 0.55 : 0);
  const dustSmoke =
    input.quakeIntensity > 0.48 || input.isAftershock
      ? Math.min(0.68, (input.quakeIntensity * 0.45 + (input.isAftershock ? 0.22 : 0)) * (0.55 + input.damageTier * 0.14))
      : 0;
  const raw = Math.min(1, sourceSmoke + dustSmoke);
  const crouchScale = input.isCrouching ? 0.36 : input.isProtectingHead ? 0.72 : 1.0;
  const effectiveLevel = Number(Math.min(1, raw * crouchScale).toFixed(3));
  const isDense = raw >= 0.44;
  const needsCrouch = isDense && !input.isCrouching;
  const focusDrainPerSec = needsCrouch ? Number((1.6 + raw * 2.2).toFixed(2)) : 0;
  return {
    smokeLevel: effectiveLevel,
    isDense,
    needsCrouch,
    focusDrainPerSec,
  };
}

/**
 * Computes normalized Web Audio stereo pan (-0.85..+0.85) from a world source relative to player position & yaw.
 */
export function computeSpatialAudioPan(
  playerX: number,
  playerZ: number,
  playerYaw: number,
  sourceX: number,
  sourceZ: number,
): number {
  const dx = sourceX - playerX;
  const dz = sourceZ - playerZ;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.05) return 0;
  // Camera right vector matches Three.js forward = (-sin(yaw), 0, -cos(yaw)) -> right = (cos(yaw), 0, -sin(yaw))
  const rightX = Math.cos(playerYaw);
  const rightZ = -Math.sin(playerYaw);
  const dot = (dx * rightX + dz * rightZ) / dist;
  return Math.max(-0.85, Math.min(0.85, Number(dot.toFixed(3))));
}

export type CompassMarkerKind = 'task' | 'npc' | 'shelter' | 'exit';

export interface CompassMarker {
  id: string;
  label: string;
  kind: CompassMarkerKind;
  isPrimary: boolean;
  bearingDeg: number;
  relativeAngleDeg: number;
  distanceM: number;
}

/**
 * Converts Three.js camera/player yaw (forward = (-sin(yaw), 0, -cos(yaw)))
 * into clockwise compass degrees where North (-Z) = 0°, East (+X) = 90°, South (+Z) = 180°, West (-X) = 270°.
 */
export function computeCompassHeadingDeg(yaw: number): number {
  const deg = (Math.atan2(-Math.sin(yaw), Math.cos(yaw)) * 180) / Math.PI;
  return Math.round(((deg % 360) + 360) % 360) % 360;
}

const COMPASS_CARDINALS = ['U', 'TL', 'T', 'TG', 'S', 'BD', 'B', 'BL'] as const;

export function formatCompassCardinal(headingDeg: number): string {
  const norm = ((headingDeg % 360) + 360) % 360;
  const idx = Math.round(norm / 45) % 8;
  return COMPASS_CARDINALS[idx];
}

export function computeCompassMarker(
  id: string,
  label: string,
  kind: CompassMarkerKind,
  isPrimary: boolean,
  playerX: number,
  playerZ: number,
  playerYaw: number,
  targetX: number,
  targetZ: number,
): CompassMarker {
  const dx = targetX - playerX;
  const dz = targetZ - playerZ;
  const distanceM = Math.max(0, Math.round(Math.hypot(dx, dz)));
  const bearingRaw = (Math.atan2(dx, -dz) * 180) / Math.PI;
  const bearingDeg = Math.round(((bearingRaw % 360) + 360) % 360) % 360;

  const fx = -Math.sin(playerYaw);
  const fz = -Math.cos(playerYaw);
  const rx = Math.cos(playerYaw);
  const rz = -Math.sin(playerYaw);
  const forwardDot = dx * fx + dz * fz;
  const rightDot = dx * rx + dz * rz;
  const relativeAngleDeg =
    distanceM < 0.05 ? 0 : Math.round((Math.atan2(rightDot, forwardDot) * 180) / Math.PI);

  return {
    id,
    label,
    kind,
    isPrimary,
    bearingDeg,
    relativeAngleDeg,
    distanceM,
  };
}

export function buildCompassMarkers(params: {
  playerX: number;
  playerZ: number;
  playerYaw: number;
  activeFloor: FloorId;
  activeTarget: ActiveWaypoint;
  interactables: readonly InteractableNode[];
  npcs: readonly NpcCompanion[];
  phase: QuakePhase;
  evacuationOpen: boolean;
  isStudentSession: boolean;
}): CompassMarker[] {
  const {
    playerX,
    playerZ,
    playerYaw,
    activeFloor,
    activeTarget,
    interactables,
    npcs,
    phase,
    evacuationOpen,
    isStudentSession,
  } = params;

  const primaryKind: CompassMarkerKind =
    activeTarget.kind === 'npc'
      ? 'npc'
      : activeTarget.kind === 'shelter'
        ? 'shelter'
        : activeTarget.kind === 'exit'
          ? 'exit'
          : 'task';

  const primary = computeCompassMarker(
    'primary-target',
    activeTarget.label,
    primaryKind,
    true,
    playerX,
    playerZ,
    playerYaw,
    activeTarget.x,
    activeTarget.z,
  );

  const showFloorPins =
    evacuationOpen ||
    phase === 'calm' ||
    phase === 'aftershock_calm_1' ||
    phase === 'aftershock_calm_2' ||
    isStudentSession;

  if (!showFloorPins) {
    return [primary];
  }

  const secondary: Array<CompassMarker & { x: number; z: number }> = [];

  for (const node of interactables) {
    if (node.floor !== activeFloor) continue;
    if (node.status === 'completed') continue;
    if (node.type === 'medkit' || node.type === 'npc_rescue' || node.type === 'npc_assist') continue;
    if (node.type === 'hazard_spot' && phase !== 'calm') continue;
    if (node.type !== 'hazard_spot' && !evacuationOpen) continue;
    if (Math.hypot(node.x - activeTarget.x, node.z - activeTarget.z) < 0.55) continue;

    const kind: CompassMarkerKind = node.type === 'main_exit_door' ? 'exit' : 'task';
    secondary.push({
      ...computeCompassMarker(node.id, node.label, kind, false, playerX, playerZ, playerYaw, node.x, node.z),
      x: node.x,
      z: node.z,
    });
  }

  for (const npc of npcs) {
    if (npc.hp <= 0 || npc.floor !== activeFloor) continue;
    if (npc.status !== 'trapped' && npc.status !== 'injured') continue;
    if (Math.hypot(npc.x - activeTarget.x, npc.z - activeTarget.z) < 0.55) continue;
    const roomSuffix =
      isStudentSession && npc.roleLabel && /Kelas/i.test(npc.roleLabel) ? ` (${npc.roleLabel})` : '';
    secondary.push({
      ...computeCompassMarker(
        `npc-pin-${npc.id}`,
        `${npc.name}${roomSuffix}`,
        'npc',
        false,
        playerX,
        playerZ,
        playerYaw,
        npc.x,
        npc.z,
      ),
      x: npc.x,
      z: npc.z,
    });
  }

  secondary.sort((a, b) => a.distanceM - b.distanceM);

  const result: CompassMarker[] = [primary];
  for (const item of secondary.slice(0, 4)) {
    result.push({
      id: item.id,
      label: item.label,
      kind: item.kind,
      isPrimary: false,
      bearingDeg: item.bearingDeg,
      relativeAngleDeg: item.relativeAngleDeg,
      distanceM: item.distanceM,
    });
  }
  return result;
}

