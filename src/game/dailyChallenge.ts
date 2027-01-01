import { getStudentGradeConfig, type ChallengeMode, type RunStats } from './earthquakeEngine';

export type DailyMissionMetric =
  | 'complete_any'
  | 'high_mag'
  | 'fast_run'
  | 'zero_damage'
  | 'high_focus'
  | 'tsunami_win'
  | 'house_bag_full'
  | 'school_win'
  | 'house_family_all'
  | 'dark_mode_win'
  | 'save_npcs'
  | 'no_elevator'
  | 'quiz_perfect'
  | 'tsunami_6_citizens'
  | 'hazards_master';

export interface DailyMissionDef {
  id: string;
  title: string;
  modeHint: ChallengeMode | 'any';
  minMagnitude?: number;
  target: number;
  metric: DailyMissionMetric;
}

export interface DailyMissionStatus extends DailyMissionDef {
  progress: number;
  completed: boolean;
}

export interface DailyChallengeState {
  dateKey: string;
  progress: Record<string, number>;
  completedIds: string[];
  streakDays: number;
  lastCompletedDateKey: string | null;
}

const DAILY_STORAGE_KEY = 'sgk_daily_challenge_v1';

const SLOT_CORE_MISSIONS: readonly DailyMissionDef[] = [
  {
    id: 'daily_complete_1',
    title: 'Selesaikan 1 kali latihan evakuasi',
    modeHint: 'any',
    target: 1,
    metric: 'complete_any',
  },
  {
    id: 'daily_high_mag',
    title: 'Selamat saat gempa M 7.4 ke atas',
    modeHint: 'normal',
    minMagnitude: 7.4,
    target: 1,
    metric: 'high_mag',
  },
  {
    id: 'daily_fast_run',
    title: 'Evakuasi cepat (maks. 6 menit atau target sekolah)',
    modeHint: 'any',
    target: 1,
    metric: 'fast_run',
  },
  {
    id: 'daily_zero_damage',
    title: 'Sampai titik kumpul tanpa terluka',
    modeHint: 'any',
    target: 1,
    metric: 'zero_damage',
  },
  {
    id: 'daily_high_focus',
    title: 'Tetap tenang hingga akhir (Fokus minimal 70%)',
    modeHint: 'any',
    target: 1,
    metric: 'high_focus',
  },
];

const SLOT_MODE_MISSIONS: readonly DailyMissionDef[] = [
  {
    id: 'daily_tsunami_hill',
    title: 'Selamat sampai Bukit Aman di Mode Tsunami',
    modeHint: 'tsunami',
    minMagnitude: 7.4,
    target: 1,
    metric: 'tsunami_win',
  },
  {
    id: 'daily_house_bag',
    title: 'Lengkapi 6 isi Tas Siaga di Mode Rumah',
    modeHint: 'house',
    target: 6,
    metric: 'house_bag_full',
  },
  {
    id: 'daily_school_safe',
    title: 'Tiba di lapangan aman Mode Sekolah',
    modeHint: 'student',
    target: 1,
    metric: 'school_win',
  },
  {
    id: 'daily_house_family',
    title: 'Ajak semua 4 anggota keluarga keluar rumah',
    modeHint: 'house',
    target: 4,
    metric: 'house_family_all',
  },
  {
    id: 'daily_dark_mode',
    title: 'Selesaikan latihan Pemadaman atau Susulan Malam',
    modeHint: 'blackout',
    target: 1,
    metric: 'dark_mode_win',
  },
];

const SLOT_SKILL_MISSIONS: readonly DailyMissionDef[] = [
  {
    id: 'daily_save_4',
    title: 'Bantu minimal 4 rekan atau warga keluar aman',
    modeHint: 'any',
    target: 4,
    metric: 'save_npcs',
  },
  {
    id: 'daily_no_lift',
    title: 'Keluar gedung lewat tangga darurat tanpa memakai lift',
    modeHint: 'normal',
    target: 1,
    metric: 'no_elevator',
  },
  {
    id: 'daily_quiz_all',
    title: 'Jawab semua kuis keselamatan dengan benar',
    modeHint: 'any',
    target: 1,
    metric: 'quiz_perfect',
  },
  {
    id: 'daily_tsunami_6',
    title: 'Ajak semua 6 warga menuju Bukit Aman Tsunami',
    modeHint: 'tsunami',
    minMagnitude: 7.4,
    target: 6,
    metric: 'tsunami_6_citizens',
  },
  {
    id: 'daily_hazards_master',
    title: 'Atasi minimal 80% bahaya darurat dalam 1 latihan',
    modeHint: 'any',
    target: 1,
    metric: 'hazards_master',
  },
];

export function getTodayDateKey(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getPreviousDateKey(dateKey: string): string {
  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return '';
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  dt.setDate(dt.getDate() - 1);
  return getTodayDateKey(dt);
}

function hashDateKey(dateKey: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < dateKey.length; i++) {
    h ^= dateKey.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

export function getDailyMissions(dateKey: string = getTodayDateKey()): DailyMissionDef[] {
  const h = hashDateKey(dateKey);
  const m0 = SLOT_CORE_MISSIONS[h % SLOT_CORE_MISSIONS.length];
  const m1 = SLOT_MODE_MISSIONS[(h >>> 4) % SLOT_MODE_MISSIONS.length];
  const m2 = SLOT_SKILL_MISSIONS[(h >>> 8) % SLOT_SKILL_MISSIONS.length];
  return [m0, m1, m2];
}

export function createFreshDailyState(
  dateKey: string = getTodayDateKey(),
  prevStreakDays = 0,
  lastCompletedDateKey: string | null = null,
): DailyChallengeState {
  const yesterday = getPreviousDateKey(dateKey);
  const keepStreak =
    lastCompletedDateKey === dateKey || lastCompletedDateKey === yesterday;
  return {
    dateKey,
    progress: {},
    completedIds: [],
    streakDays: keepStreak ? prevStreakDays : 0,
    lastCompletedDateKey,
  };
}

export function loadDailyChallengeState(
  todayKey: string = getTodayDateKey(),
): DailyChallengeState {
  try {
    const raw = localStorage.getItem(DAILY_STORAGE_KEY);
    if (!raw) return createFreshDailyState(todayKey);
    const parsed = JSON.parse(raw) as Partial<DailyChallengeState>;
    if (!parsed || typeof parsed !== 'object') {
      return createFreshDailyState(todayKey);
    }
    const lastCompleted =
      typeof parsed.lastCompletedDateKey === 'string'
        ? parsed.lastCompletedDateKey
        : null;
    const prevStreak =
      typeof parsed.streakDays === 'number' && parsed.streakDays >= 0
        ? Math.floor(parsed.streakDays)
        : 0;
    if (parsed.dateKey !== todayKey) {
      return createFreshDailyState(todayKey, prevStreak, lastCompleted);
    }
    return {
      dateKey: todayKey,
      progress:
        parsed.progress && typeof parsed.progress === 'object'
          ? { ...parsed.progress }
          : {},
      completedIds: Array.isArray(parsed.completedIds)
        ? parsed.completedIds.filter((id): id is string => typeof id === 'string')
        : [],
      streakDays: prevStreak,
      lastCompletedDateKey: lastCompleted,
    };
  } catch {
    return createFreshDailyState(todayKey);
  }
}

export function saveDailyChallengeState(state: DailyChallengeState): void {
  try {
    localStorage.setItem(DAILY_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

export function buildDailyMissionStatuses(
  state: DailyChallengeState,
  dateKey: string = state.dateKey,
): DailyMissionStatus[] {
  const missions = getDailyMissions(dateKey);
  return missions.map((m) => {
    const p = Math.min(m.target, Math.max(0, state.progress[m.id] ?? 0));
    const completed = state.completedIds.includes(m.id) || p >= m.target;
    return {
      ...m,
      progress: completed ? m.target : p,
      completed,
    };
  });
}

function computeMissionRunValue(
  mission: DailyMissionDef,
  stats: RunStats,
  challengeMode: ChallengeMode,
  magnitude: number,
): number {
  switch (mission.metric) {
    case 'complete_any':
      return stats.completed ? 1 : 0;
    case 'high_mag':
      return stats.completed && magnitude >= (mission.minMagnitude ?? 7.4) ? 1 : 0;
    case 'fast_run': {
      const fastLimitSec =
        challengeMode === 'student'
          ? getStudentGradeConfig(stats.studentGrade ?? 'sd').speedTargetSec
          : challengeMode === 'tsunami' || challengeMode === 'house'
            ? 180
            : 360;
      return stats.completed && stats.survivedTime > 0 && stats.survivedTime <= fastLimitSec
        ? 1
        : 0;
    }
    case 'zero_damage':
      return stats.completed && stats.damageTaken <= 0 && stats.finalHealth >= 100 ? 1 : 0;
    case 'high_focus':
      return stats.completed && stats.finalFocus >= 70 ? 1 : 0;
    case 'tsunami_win':
      return stats.completed && challengeMode === 'tsunami' ? 1 : 0;
    case 'house_bag_full':
      return challengeMode === 'house'
        ? Math.min(mission.target, Math.max(0, stats.workTasksCompleted))
        : 0;
    case 'school_win':
      return stats.completed && challengeMode === 'student' ? 1 : 0;
    case 'house_family_all':
      return stats.completed && challengeMode === 'house'
        ? Math.min(mission.target, Math.max(0, stats.npcsSaved))
        : 0;
    case 'dark_mode_win':
      return stats.completed &&
        (challengeMode === 'blackout' || challengeMode === 'night_aftershock')
        ? 1
        : 0;
    case 'save_npcs':
      return Math.min(mission.target, Math.max(0, stats.npcsSaved));
    case 'no_elevator':
      return stats.completed &&
        challengeMode !== 'student' &&
        challengeMode !== 'tsunami' &&
        challengeMode !== 'house' &&
        stats.checklist.avoidedElevator
        ? 1
        : 0;
    case 'quiz_perfect':
      return stats.completed &&
        (stats.quizTotal ?? 0) > 0 &&
        stats.quizCorrect === stats.quizTotal
        ? 1
        : 0;
    case 'tsunami_6_citizens':
      return stats.completed && challengeMode === 'tsunami'
        ? Math.min(mission.target, Math.max(0, stats.npcsSaved))
        : 0;
    case 'hazards_master':
      return stats.completed &&
        stats.hazardsTotal > 0 &&
        stats.hazardsCleared / stats.hazardsTotal >= 0.8
        ? 1
        : 0;
    default:
      return 0;
  }
}

export function evaluateDailyChallengeRun(
  prevState: DailyChallengeState,
  stats: RunStats,
  challengeMode: ChallengeMode,
  magnitude: number,
  todayKey: string = getTodayDateKey(),
): {
  nextState: DailyChallengeState;
  newlyCompletedIds: string[];
  missions: DailyMissionStatus[];
} {
  const base: DailyChallengeState =
    prevState.dateKey === todayKey
      ? {
          ...prevState,
          progress: { ...prevState.progress },
          completedIds: [...prevState.completedIds],
        }
      : createFreshDailyState(
          todayKey,
          prevState.streakDays,
          prevState.lastCompletedDateKey,
        );

  const defs = getDailyMissions(todayKey);
  const newlyCompletedIds: string[] = [];

  for (const m of defs) {
    const alreadyDone = base.completedIds.includes(m.id);
    const val = computeMissionRunValue(m, stats, challengeMode, magnitude);
    const nextProgress = Math.min(
      m.target,
      Math.max(base.progress[m.id] ?? 0, val),
    );
    base.progress[m.id] = nextProgress;
    if (!alreadyDone && nextProgress >= m.target) {
      base.completedIds.push(m.id);
      newlyCompletedIds.push(m.id);
    }
  }

  if (base.completedIds.length > 0 && base.lastCompletedDateKey !== todayKey) {
    const yesterday = getPreviousDateKey(todayKey);
    base.streakDays =
      base.lastCompletedDateKey === yesterday ? base.streakDays + 1 : 1;
    base.lastCompletedDateKey = todayKey;
  }

  return {
    nextState: base,
    newlyCompletedIds,
    missions: buildDailyMissionStatuses(base, todayKey),
  };
}
