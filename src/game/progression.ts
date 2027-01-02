import {
  CHALLENGE_MODES,
  FLOOR_QUIZ_BANK,
  STUDENT_QUIZ_BANK,
  getChallengeModeConfig,
  getStudentGradeConfig,
  type ChallengeMode,
  type FloorId,
  type FloorQuizQuestion,
  type RunStats,
  type SplitTimePoint,
  type StudentGrade,
  type StudentQuizStageKey,
} from './earthquakeEngine';

export interface ModeRecordEntry {
  bestScore: number;
  bestTime: number;
  runs: number;
  completions: number;
  bestSplits?: SplitTimePoint[];
}

export type ModeRecordMap = Record<string, ModeRecordEntry>;

export function recordSplitPoint(
  splits: SplitTimePoint[],
  prevDistM: number,
  nextDistM: number,
  elapsedSec: number,
  stepM = 10,
): SplitTimePoint[] {
  if (stepM <= 0 || nextDistM <= prevDistM) return splits;
  const prevBucket = Math.floor(prevDistM / stepM);
  const nextBucket = Math.floor(nextDistM / stepM);
  if (nextBucket <= prevBucket) return splits;

  const roundedElapsed = Number(Math.max(0, elapsedSec).toFixed(1));
  const existingMarks = new Set(splits.map((s) => s.distanceM));
  let updated: SplitTimePoint[] | null = null;
  for (let b = prevBucket + 1; b <= nextBucket; b++) {
    const distanceM = b * stepM;
    if (distanceM <= 0 || existingMarks.has(distanceM)) continue;
    if (!updated) updated = [...splits];
    updated.push({ distanceM, elapsedSec: roundedElapsed });
  }
  return updated ?? splits;
}

export interface BadgeDef {
  id:
    | 'full_team'
    | 'speed_evac'
    | 'quiz_master'
    | 'sharp_inspector'
    | 'dark_navigator'
    | 'm91_survivor'
    | 'no_elevator'
    | 'calm_rescuer'
    | 'tsunami_hill_safe'
    | 'tsunami_6_rescued'
    | 'tsunami_m91_survivor'
    | 'house_bag_ready'
    | 'house_mitigation'
    | 'house_family_safe';
  title: string;
  desc: string;
}

export const K3_BADGES: readonly BadgeDef[] = [
  { id: 'full_team', title: 'Tim Lengkap', desc: 'Ajak semua rekan (11 orang di gedung) sampai ke Titik Kumpul.' },
  { id: 'speed_evac', title: 'Evakuasi Kilat', desc: 'Selesai cepat dalam batas waktu latihan gedung atau sekolah.' },
  { id: 'quiz_master', title: 'Ahli Kuis', desc: 'Jawab semua pertanyaan kuis keselamatan dengan benar.' },
  { id: 'sharp_inspector', title: 'Inspektur Teliti', desc: 'Selesaikan semua 3 pemeriksaan kesiapan awal sebelum gempa.' },
  { id: 'dark_navigator', title: 'Penjelajah Gelap', desc: 'Selesaikan latihan Pemadaman atau Susulan Malam sampai selamat.' },
  { id: 'm91_survivor', title: 'Tangguh M 9.1', desc: 'Selamat sampai titik kumpul pada gempa terkuat M 9.1.' },
  { id: 'no_elevator', title: 'Patuh Tangga', desc: 'Selalu pakai tangga darurat dan tidak menyentuh lift.' },
  { id: 'calm_rescuer', title: 'Pelindung Sigap', desc: 'Langsung merunduk dan lindungi kepala saat gempa susulan.' },
  { id: 'tsunami_hill_safe', title: 'Puncak Bukit Aman', desc: 'Berhasil sampai ke Bukit Aman saat evakuasi tsunami.' },
  { id: 'tsunami_6_rescued', title: 'Penyelamat Pesisir', desc: 'Bantu semua 6 warga naik ke Bukit Aman.' },
  { id: 'tsunami_m91_survivor', title: 'Penyintas Tsunami M 9.1', desc: 'Selamat menghadapi gelombang besar tsunami M 9.1.' },
  { id: 'house_bag_ready', title: 'Perakit Tas Siaga', desc: 'Masukkan 6 perlengkapan penting ke dalam Tas Siaga.' },
  { id: 'house_mitigation', title: 'Rumah Aman LPG & MCB', desc: 'Tutup gas LPG, matikan listrik MCB, lalu bawa Tas Siaga.' },
  { id: 'house_family_safe', title: 'Keluarga Selamat', desc: 'Ajak semua 4 anggota keluarga berkumpul di halaman aman.' },
];

const RECORDS_STORAGE_KEY = 'sgk_mode_records_v1';
const BADGES_STORAGE_KEY = 'sgk_unlocked_badges_v1';
const RUN_HISTORY_STORAGE_KEY = 'sgk_run_history_v1';

export function buildRecordKey(
  challengeMode: ChallengeMode,
  magnitude: number,
  studentGrade?: StudentGrade,
): string {
  const magKey = magnitude.toFixed(1);
  if (challengeMode === 'student') {
    return `student_${studentGrade ?? 'sd'}_M${magKey}`;
  }
  return `${challengeMode}_M${magKey}`;
}

export function loadModeRecords(): ModeRecordMap {
  try {
    const raw = localStorage.getItem(RECORDS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as ModeRecordMap;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function recordRunResult(
  records: ModeRecordMap,
  key: string,
  score: number,
  survivedTime: number,
  completed: boolean,
  runSplits?: SplitTimePoint[],
): {
  next: ModeRecordMap;
  isNewBestScore: boolean;
  isNewBestTime: boolean;
  prevBestSplits: SplitTimePoint[] | null;
} {
  const prev = records[key];
  const roundedTime = Math.max(0, Math.round(survivedTime));
  const isNewBestScore = !prev || score > prev.bestScore;
  const isNewBestTime =
    completed &&
    (!prev || prev.completions === 0 || (roundedTime > 0 && (prev.bestTime <= 0 || roundedTime < prev.bestTime)));
  const prevBestSplits =
    prev?.bestSplits && prev.bestSplits.length > 0 ? prev.bestSplits.map((p) => ({ ...p })) : null;
  const hasRunSplits = Boolean(runSplits && runSplits.length > 0);

  const nextEntry: ModeRecordEntry = {
    bestScore: prev ? Math.max(prev.bestScore, score) : score,
    bestTime:
      isNewBestTime
        ? roundedTime
        : prev
          ? prev.bestTime
          : completed
            ? roundedTime
            : 0,
    runs: (prev?.runs ?? 0) + 1,
    completions: (prev?.completions ?? 0) + (completed ? 1 : 0),
    bestSplits:
      isNewBestTime && hasRunSplits
        ? runSplits!.map((p) => ({ ...p }))
        : prev?.bestSplits,
  };

  const next: ModeRecordMap = { ...records, [key]: nextEntry };
  return { next, isNewBestScore, isNewBestTime, prevBestSplits };
}

export function saveModeRecords(records: ModeRecordMap): void {
  try {
    localStorage.setItem(RECORDS_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // ignore storage errors
  }
}

export function evaluateEarnedBadges(
  stats: RunStats,
  challengeMode: ChallengeMode,
  targetMagnitude: number,
): BadgeDef['id'][] {
  const earned: BadgeDef['id'][] = [];
  if (stats.completed && stats.npcsSaved >= stats.npcsTotal && stats.npcsTotal > 0) {
    earned.push('full_team');
  }
  const timeThreshold =
    challengeMode === 'student'
      ? getStudentGradeConfig(stats.studentGrade ?? 'sd').speedTargetSec
      : (getChallengeModeConfig('time_attack').timeLimitSec ?? 420);
  if (stats.completed && stats.survivedTime <= timeThreshold) {
    earned.push('speed_evac');
  }
  if (
    stats.completed &&
    stats.quizTotal !== undefined &&
    stats.quizTotal > 0 &&
    stats.quizCorrect === stats.quizTotal
  ) {
    earned.push('quiz_master');
  }
  if (
    challengeMode !== 'house' &&
    challengeMode !== 'tsunami' &&
    stats.workTasksCompleted >= 3
  ) {
    earned.push('sharp_inspector');
  }
  if (stats.completed && (challengeMode === 'blackout' || challengeMode === 'night_aftershock')) {
    earned.push('dark_navigator');
  }
  if (stats.completed && targetMagnitude >= 9.0) {
    earned.push('m91_survivor');
  }
  if (
    stats.completed &&
    challengeMode !== 'student' &&
    challengeMode !== 'tsunami' &&
    challengeMode !== 'house' &&
    stats.checklist.avoidedElevator
  ) {
    earned.push('no_elevator');
  }
  if (stats.completed && challengeMode !== 'tsunami' && stats.checklist.protectedDuringAftershock) {
    earned.push('calm_rescuer');
  }
  if (stats.completed && challengeMode === 'tsunami') {
    earned.push('tsunami_hill_safe');
    if (stats.npcsSaved >= 6) {
      earned.push('tsunami_6_rescued');
    }
    if (targetMagnitude >= 9.0) {
      earned.push('tsunami_m91_survivor');
    }
  }
  if (stats.completed && challengeMode === 'house') {
    if (stats.workTasksCompleted >= 6) {
      earned.push('house_bag_ready');
    }
    if (stats.hazardsCleared >= 3) {
      earned.push('house_mitigation');
    }
    if (stats.npcsSaved >= stats.npcsTotal && stats.npcsTotal >= 4) {
      earned.push('house_family_safe');
    }
  }
  return earned;
}

export function loadUnlockedBadges(): BadgeDef['id'][] {
  try {
    const raw = localStorage.getItem(BADGES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as BadgeDef['id'][]) : [];
  } catch {
    return [];
  }
}

export function mergeAndSaveBadges(newlyEarned: readonly BadgeDef['id'][]): BadgeDef['id'][] {
  const existing = loadUnlockedBadges();
  const merged = Array.from(new Set([...existing, ...newlyEarned]));
  try {
    localStorage.setItem(BADGES_STORAGE_KEY, JSON.stringify(merged));
  } catch {
    // ignore storage errors
  }
  return merged;
}

export interface RunHistoryEntry {
  id: string;
  timestamp: number;
  challengeMode: ChallengeMode;
  studentGrade?: StudentGrade;
  magnitude: number;
  score: number;
  rank: RunStats['safetyRank'];
  survivedTime: number;
  npcsSaved: number;
  npcsTotal: number;
  completed: boolean;
}

export interface ModeComparisonRow {
  modeId: ChallengeMode;
  label: string;
  badge: string;
  runs: number;
  completions: number;
  winRatePct: number;
  bestScore: number;
  bestTime: number;
  latestScore: number | null;
}

export interface RunComparisonItem extends RunHistoryEntry {
  modeLabel: string;
  scoreDeltaFromBest: number | null;
  timeDeltaFromBest: number | null;
  isBestScore: boolean;
  isBestTime: boolean;
}

export interface ModeComparisonSummary {
  modeRows: ModeComparisonRow[];
  recentRuns: RunComparisonItem[];
  totalRuns: number;
  totalCompletions: number;
  overallBestScore: number;
  overallFastestTime: number;
}

export function loadRunHistory(): RunHistoryEntry[] {
  try {
    const raw = localStorage.getItem(RUN_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is RunHistoryEntry =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof item.id === 'string' &&
        typeof item.score === 'number' &&
        typeof item.survivedTime === 'number',
    );
  } catch {
    return [];
  }
}

export function saveRunHistory(history: readonly RunHistoryEntry[]): void {
  try {
    localStorage.setItem(RUN_HISTORY_STORAGE_KEY, JSON.stringify(history));
  } catch {
    // ignore storage errors
  }
}

export function appendRunHistory(
  history: readonly RunHistoryEntry[],
  entry: RunHistoryEntry,
  maxEntries = 15,
): RunHistoryEntry[] {
  const filtered = history.filter((item) => item.id !== entry.id);
  return [entry, ...filtered].slice(0, Math.max(1, maxEntries));
}

function parseModeFromRecordKey(key: string): ChallengeMode | null {
  if (key.startsWith('tsunami_')) return 'tsunami';
  if (key.startsWith('house_')) return 'house';
  if (key.startsWith('student_')) return 'student';
  if (key.startsWith('night_aftershock_')) return 'night_aftershock';
  if (key.startsWith('time_attack_')) return 'time_attack';
  if (key.startsWith('random_start_')) return 'random_start';
  if (key.startsWith('blackout_')) return 'blackout';
  if (key.startsWith('normal_')) return 'normal';
  return null;
}

export function buildModeComparisonSummary(
  records: ModeRecordMap,
  history: readonly RunHistoryEntry[],
): ModeComparisonSummary {
  const perMode = new Map<
    ChallengeMode,
    {
      runs: number;
      completions: number;
      bestScore: number;
      bestTime: number;
      latestScore: number | null;
    }
  >();

  for (const cfg of CHALLENGE_MODES) {
    perMode.set(cfg.id, {
      runs: 0,
      completions: 0,
      bestScore: 0,
      bestTime: 0,
      latestScore: null,
    });
  }

  const seededFromRecords = new Set<ChallengeMode>();
  for (const [key, entry] of Object.entries(records)) {
    const modeId = parseModeFromRecordKey(key);
    if (!modeId || !entry) continue;
    const agg = perMode.get(modeId)!;
    const entryRuns = entry.runs ?? 0;
    if (entryRuns > 0) {
      seededFromRecords.add(modeId);
    }
    agg.runs += entryRuns;
    agg.completions += entry.completions ?? 0;
    agg.bestScore = Math.max(agg.bestScore, entry.bestScore ?? 0);
    if (entry.bestTime > 0 && (agg.bestTime === 0 || entry.bestTime < agg.bestTime)) {
      agg.bestTime = entry.bestTime;
    }
  }

  // Fallback/supplement from runHistory if records wasn't seeded or lacks latestScore
  for (const run of history) {
    const agg = perMode.get(run.challengeMode);
    if (!agg) continue;
    if (agg.latestScore === null) {
      agg.latestScore = run.score;
    }
    if (!seededFromRecords.has(run.challengeMode)) {
      agg.runs += 1;
      if (run.completed) agg.completions += 1;
      agg.bestScore = Math.max(agg.bestScore, run.score);
      if (run.completed && run.survivedTime > 0) {
        const rounded = Math.round(run.survivedTime);
        agg.bestTime = agg.bestTime === 0 ? rounded : Math.min(agg.bestTime, rounded);
      }
    }
  }

  const modeRows: ModeComparisonRow[] = CHALLENGE_MODES.map((cfg) => {
    const agg = perMode.get(cfg.id)!;
    return {
      modeId: cfg.id,
      label: cfg.label,
      badge: cfg.badge,
      runs: agg.runs,
      completions: agg.completions,
      winRatePct: agg.runs > 0 ? Math.round((agg.completions / agg.runs) * 100) : 0,
      bestScore: agg.bestScore,
      bestTime: agg.bestTime,
      latestScore: agg.latestScore,
    };
  });

  let totalRuns = 0;
  let totalCompletions = 0;
  let overallBestScore = 0;
  let overallFastestTime = 0;

  for (const row of modeRows) {
    totalRuns += row.runs;
    totalCompletions += row.completions;
    overallBestScore = Math.max(overallBestScore, row.bestScore);
    if (row.bestTime > 0 && (overallFastestTime === 0 || row.bestTime < overallFastestTime)) {
      overallFastestTime = row.bestTime;
    }
  }

  const recentRuns: RunComparisonItem[] = history.map((run) => {
    const recKey = buildRecordKey(run.challengeMode, run.magnitude, run.studentGrade);
    const exactRecord = records[recKey];
    const modeRow = modeRows.find((r) => r.modeId === run.challengeMode);
    const refBestScore = exactRecord?.bestScore ?? modeRow?.bestScore ?? run.score;
    const refBestTime = exactRecord?.bestTime ?? modeRow?.bestTime ?? 0;
    const roundedTime = Math.max(0, Math.round(run.survivedTime));

    return {
      ...run,
      modeLabel: getChallengeModeConfig(run.challengeMode).label,
      scoreDeltaFromBest: refBestScore > 0 ? run.score - refBestScore : null,
      timeDeltaFromBest:
        run.completed && refBestTime > 0 && roundedTime > 0
          ? roundedTime - refBestTime
          : null,
      isBestScore: refBestScore > 0 && run.score >= refBestScore,
      isBestTime:
        run.completed &&
        refBestTime > 0 &&
        roundedTime > 0 &&
        roundedTime <= refBestTime,
    };
  });

  return {
    modeRows,
    recentRuns,
    totalRuns,
    totalCompletions,
    overallBestScore,
    overallFastestTime,
  };
}

// ---------------------------------------------------------------------------
// Expanded Shuffled Quiz Bank (Building 5-floor + Student SD/SMP/SMA)
// ---------------------------------------------------------------------------

const EXTRA_FLOOR_QUIZZES: Record<FloorId, FloorQuizQuestion[]> = {
  floor5: [
    FLOOR_QUIZ_BANK.floor5,
    {
      floor: 'floor5',
      title: 'Kuis Evakuasi · Lt. 5',
      question: 'Mengapa penting menutup katup gas sebelum meninggalkan lantai atas?',
      options: [
        'Mencegah kebocoran dan ledakan saat guncangan susulan',
        'Supaya suhu ruangan kantor menjadi lebih dingin',
        'Agar suara alarm gedung terdengar lebih pelan',
      ],
      correctIndex: 0,
      explanation: 'Gas yang bocor dapat memicu kebakaran sekunder jika bertemu percikan listrik.',
    },
    {
      floor: 'floor5',
      title: 'Kuis Evakuasi · Lt. 5',
      question: 'Jika pintu ruang kerja macet miring akibat gempa, langkah aman apa yang tepat?',
      options: [
        'Menunggu di dekat jendela kaca sampai tim luar datang',
        'Dobrak pintu bersama rekan secara terukur atau cari jalur keluar alternatif',
        'Memecahkan kaca jendela lantai 5 untuk melompat turun',
      ],
      correctIndex: 1,
      explanation: 'Jangan mendekati kaca atau melompat dari ketinggian; buka akses pintu darurat dengan aman.',
    },
  ],
  floor4: [
    FLOOR_QUIZ_BANK.floor4,
    {
      floor: 'floor4',
      title: 'Kuis Evakuasi · Lt. 4',
      question: 'Apa bahaya utama baterai UPS dan rak server setelah gempa besar?',
      options: [
        'Hanya memperlambat koneksi internet gedung',
        'Risiko arus pendek tegangan tinggi dan percikan api',
        'Membuat tangga darurat menjadi licin karena air',
      ],
      correctIndex: 1,
      explanation: 'Memutus sakelar dan baterai cadangan UPS mencegah korsleting di ruang server.',
    },
    {
      floor: 'floor4',
      title: 'Kuis Evakuasi · Lt. 4',
      question: 'Saat melewati lorong dengan asap tebal di lantai 4, bagaimana posisi tubuh terbaik?',
      options: [
        'Berlari tegak secepat mungkin sambil menahan napas',
        'Merunduk rendah mendekati lantai karena udara bersih berada di bawah',
        'Berdiri diam di dekat panel listrik sampai asap hilang',
      ],
      correctIndex: 1,
      explanation: 'Asap panas naik ke atas; merunduk menjaga penglihatan dan mengurangi inhalasi asap.',
    },
  ],
  floor3: [
    FLOOR_QUIZ_BANK.floor3,
    {
      floor: 'floor3',
      title: 'Kuis Evakuasi · Lt. 3',
      question: 'Mengapa rambu lantai licin perlu dipasang di jalur evakuasi kafetaria?',
      options: [
        'Agar rombongan yang mengikuti di belakang tidak terpeleset',
        'Menghias lorong yang gelap supaya lebih berwarna',
        'Mengganti fungsi lampu darurat di tangga',
      ],
      correctIndex: 0,
      explanation: 'Tumpahan air atau uap membuat evakuasi cepat sangat rawan cedera jatuh.',
    },
    {
      floor: 'floor3',
      title: 'Kuis Evakuasi · Lt. 3',
      question: 'Ketika bertemu rekan yang cedera ringan di lantai 3, tindakan prioritasnya adalah?',
      options: [
        'Meninggalkannya agar catatan waktu lebih cepat',
        'Periksa kondisi, beri pertolongan dasar/P3K bila tersedia, lalu bantu menuruni tangga',
        'Mengangkatnya masuk ke dalam lift gedung',
      ],
      correctIndex: 1,
      explanation: 'Bantu penyintas dengan aman lewat tangga darurat dan hindari lift.',
    },
  ],
  floor2: [
    FLOOR_QUIZ_BANK.floor2,
    {
      floor: 'floor2',
      title: 'Kuis Evakuasi · Lt. 2',
      question: 'Alat apa yang paling tepat untuk memadamkan api kecil di panel listrik?',
      options: [
        'Air dari keran kamar mandi terdekat',
        'APAR sesuai kelas kebakaran listrik setelah daya diputus',
        'Kertas arsip basah untuk menutup percikan',
      ],
      correctIndex: 1,
      explanation: 'Jangan siram api listrik dengan air karena berisiko sengatan listrik.',
    },
    {
      floor: 'floor2',
      title: 'Kuis Evakuasi · Lt. 2',
      question: 'Apa yang harus dilakukan jika gempa susulan terasa saat menuruni tangga darurat?',
      options: [
        'Berhenti sejenak di bordes yang stabil, merunduk dan lindungi kepala hingga reda',
        'Melompati beberapa anak tangga sekaligus agar cepat ke bawah',
        'Berlari masuk kembali ke ruang arsip yang penuh rak tinggi',
      ],
      correctIndex: 0,
      explanation: 'Berhenti dan lindungi kepala di area tangga yang stabil mencegah jatuh beruntun.',
    },
  ],
  floor1: [
    FLOOR_QUIZ_BANK.floor1,
    {
      floor: 'floor1',
      title: 'Kuis Evakuasi · Lt. 1',
      question: 'Apa manfaat membawa Tas Siaga Darurat saat menuju Titik Kumpul?',
      options: [
        'Menambah beban lari agar olahraga lebih maksimal',
        'Menyediakan air, P3K, senter, dan peluit saat menunggu bantuan',
        'Dipakai untuk mengganjal pintu lift tetap terbuka',
      ],
      correctIndex: 1,
      explanation: 'Perlengkapan dasar di Tas Siaga sangat membantu selama menunggu tim penyelamat.',
    },
    {
      floor: 'floor1',
      title: 'Kuis Evakuasi · Lt. 1',
      question: 'Di area luar gedung lantai 1, lokasi Titik Kumpul yang aman memiliki ciri apa?',
      options: [
        'Berada tepat di bawah dinding kaca fasad supaya teduh',
        'Lapangan terbuka jauh dari tiang listrik, pohon besar, dan potensi runtuhan fasad',
        'Di dalam parkiran basement tertutup di bawah gedung',
      ],
      correctIndex: 1,
      explanation: 'Titik Kumpul wajib di ruang terbuka agar aman dari kaca jatuh atau kabel putus.',
    },
  ],
};

const EXTRA_STUDENT_QUIZZES: Record<StudentQuizStageKey, FloorQuizQuestion[]> = {
  floor5: [
    {
      floor: 'floor5',
      title: 'Kuis Kelas 1 · Kesiapsiagaan',
      question: 'Saat gempa masih terasa kuat, bagian tubuh mana yang wajib paling dilindungi?',
      options: [
        'Kepala dan leher dengan tangan atau tas di bawah meja',
        'Lutut sambil berlari cepat ke lorong',
        'Tangan dengan memegang kaca jendela',
      ],
      correctIndex: 0,
      explanation: 'Melindungi kepala dan leher mengurangi risiko cedera serius dari benda jatuh.',
    },
    {
      floor: 'floor5',
      title: 'Kuis Kelas 1 · Posisi Aman',
      question: 'Apa arti langkah Drop, Cover, Hold On di dalam ruang kelas?',
      options: [
        'Berdiri, membuka jendela, lalu melambai ke luar',
        'Merunduk, berlindung di kolong meja kokoh, dan pegang kaki meja hingga reda',
        'Berlari berebutan keluar pintu kelas saat guncangan memuncak',
      ],
      correctIndex: 1,
      explanation: 'Drop, Cover, Hold On melindungi tubuh dari benda jatuh sampai guncangan berhenti.',
    },
  ],
  floor3: [
    {
      floor: 'floor3',
      title: 'Kuis Koridor · Kerja Sama',
      question: 'Jika ada teman yang bingung di dalam kelas saat evakuasi dimulai, apa yang dilakukan?',
      options: [
        'Tinggalkan saja supaya kamu sampai duluan',
        'Ajak dengan tenang mengikuti jalur hijau bersama rombongan',
        'Ajak kembali melihat rak buku yang roboh',
      ],
      correctIndex: 1,
      explanation: 'Evakuasi yang tenang dan saling mengajak membantu semua siswa selamat bersama.',
    },
    {
      floor: 'floor3',
      title: 'Kuis Koridor · Tertib Berjalan',
      question: 'Mengapa siswa tidak boleh berlari saling dorong di koridor sekolah saat evakuasi?',
      options: [
        'Karena bisa memicu terjatuh dan terinjak di pintu keluar',
        'Supaya sepatu sekolah tidak cepat kotor',
        'Karena bel sekolah belum berbunyi tiga kali',
      ],
      correctIndex: 0,
      explanation: 'Berjalan cepat namun tertib menjaga jalur keluar tetap lancar dan aman bagi semua.',
    },
  ],
  floor1: [
    {
      floor: 'floor1',
      title: 'Kuis Lapangan · Sesudah Gempa',
      question: 'Bolehkah langsung masuk kembali ke kelas setelah guncangan pertama berhenti?',
      options: [
        'Boleh jika hanya mengambil pensil yang tertinggal',
        'Tidak boleh sebelum guru/petugas memastikan aman dari susulan',
        'Boleh sambil berlari lewat pintu kaca',
      ],
      correctIndex: 1,
      explanation: 'Gempa susulan bisa terjadi kapan saja; tetap tunggu arahan di Titik Kumpul.',
    },
    {
      floor: 'floor1',
      title: 'Kuis Lapangan · Pendataan Kelas',
      question: 'Setibanya di Titik Kumpul lapangan sekolah, hal penting apa yang harus dilakukan?',
      options: [
        'Langsung pulang sendiri tanpa melapor ke guru',
        'Berbaris per kelas agar guru dapat mengecek kehadiran semua siswa',
        'Bermain di dekat tembok pagar yang retak',
      ],
      correctIndex: 1,
      explanation: 'Pendataan kehadiran membantu memastikan tidak ada teman yang masih tertinggal di dalam.',
    },
  ],
};

export function shuffleQuizOptions(
  quiz: FloorQuizQuestion,
  rng: () => number,
): FloorQuizQuestion {
  const indexed = quiz.options.map((text, idx) => ({
    text,
    isCorrect: idx === quiz.correctIndex,
  }));
  for (let i = indexed.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = indexed[i];
    indexed[i] = indexed[j];
    indexed[j] = tmp;
  }
  const newCorrect = indexed.findIndex((o) => o.isCorrect) as 0 | 1 | 2;
  return {
    ...quiz,
    options: [indexed[0].text, indexed[1].text, indexed[2].text],
    correctIndex: newCorrect,
  };
}

export function pickRunQuiz(
  floor: FloorId,
  isStudentMode: boolean,
  studentGrade: StudentGrade,
  rng: () => number,
): FloorQuizQuestion {
  if (isStudentMode) {
    const stageKey: StudentQuizStageKey =
      floor === 'floor5' || floor === 'floor4'
        ? 'floor5'
        : floor === 'floor3' || floor === 'floor2'
          ? 'floor3'
          : 'floor1';
    const base = STUDENT_QUIZ_BANK[studentGrade][stageKey];
    const pool = [base, ...EXTRA_STUDENT_QUIZZES[stageKey]];
    const picked = pool[Math.floor(rng() * pool.length) % pool.length];
    return shuffleQuizOptions(picked, rng);
  }
  const pool = EXTRA_FLOOR_QUIZZES[floor] ?? [FLOOR_QUIZ_BANK[floor]];
  const picked = pool[Math.floor(rng() * pool.length) % pool.length];
  return shuffleQuizOptions(picked, rng);
}
