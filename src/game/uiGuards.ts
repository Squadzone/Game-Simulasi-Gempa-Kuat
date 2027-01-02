import {
  DEFAULT_MAGNITUDE,
  FLOOR_SHORT_LABELS,
  getMagnitudePreset,
  getStudentGradeConfig,
  type ChallengeMode,
  type FloorId,
  type SafetyRank,
  type StudentGrade,
  type TimelineEventEntry,
} from './earthquakeEngine';
import { getTsunamiPreset, type TsunamiMagnitude } from './tsunamiEngine';

/**
 * Pure helper utilities shared by App, HUD, and the 4 3D simulation scenes
 * to keep modal/keyboard guards, rank labels, initial magnitude resolution,
 * and cross-mode timeline generation deterministic and unit-testable.
 */

export function resolveRankGradeLabel(rank: SafetyRank): string {
  switch (rank) {
    case 'S':
      return 'Sangat Aman';
    case 'A':
      return 'Aman & Sigap';
    case 'B':
      return 'Cukup Aman';
    default:
      return 'Perlu Latihan';
  }
}

export function resolveTimelineLocationLabel(opts: {
  isStudent: boolean;
  isTsunami: boolean;
  isHouse: boolean;
  floor: FloorId;
}): string {
  if (opts.isTsunami) return 'Pesisir';
  if (opts.isHouse) return 'Rumah';
  if (opts.isStudent) return 'Sekolah';
  return FLOOR_SHORT_LABELS[opts.floor];
}

export function resolveInitialTargetMagnitude(opts: {
  challengeMode: ChallengeMode;
  urlModeParam: ChallengeMode | null;
  urlGradeParam: StudentGrade | null;
  studentGrade: StudentGrade;
  savedMagnitudeRaw: string | null;
}): number {
  const parsedSaved = opts.savedMagnitudeRaw ? Number(opts.savedMagnitudeRaw) : NaN;
  const hasSaved = Number.isFinite(parsedSaved) && parsedSaved > 0;

  if (opts.urlGradeParam && !hasSaved) {
    return getStudentGradeConfig(opts.urlGradeParam).defaultMagnitude;
  }

  const isTsunami = opts.challengeMode === 'tsunami' || opts.urlModeParam === 'tsunami';
  const isStudent =
    opts.challengeMode === 'student' ||
    opts.urlModeParam === 'student' ||
    Boolean(opts.urlGradeParam);

  if (hasSaved) {
    const snapped = getMagnitudePreset(parsedSaved).value;
    return isTsunami ? getTsunamiPreset(snapped).magnitude : snapped;
  }

  if (isStudent) {
    return getStudentGradeConfig(opts.urlGradeParam ?? opts.studentGrade).defaultMagnitude;
  }

  return isTsunami ? getTsunamiPreset(DEFAULT_MAGNITUDE).magnitude : DEFAULT_MAGNITUDE;
}

export function shouldIgnoreSceneKeyShortcut(opts: {
  hasOpenDialog: boolean;
  isFormControl: boolean;
}): boolean {
  return opts.hasOpenDialog || opts.isFormControl;
}

export function hasOpenDialogInDom(root: Document | null = typeof document !== 'undefined' ? document : null): boolean {
  if (!root) return false;
  return Boolean(
    root.querySelector(
      '[role="dialog"], [role="alertdialog"], [data-testid="hints-modal"], [data-testid="prestart-option-modal"]',
    ),
  );
}

/**
 * Checks whether an overlay dialog OTHER than the base pause menu is currently open
 * (e.g. exit confirmation, control hints, pre-start confirmation, or in-run quiz).
 */
export function hasBlockingOverlayModal(
  root: Document | null = typeof document !== 'undefined' ? document : null,
): boolean {
  if (!root) return false;
  return Boolean(
    root.querySelector(
      '[role="alertdialog"], [data-testid="hints-modal"], [data-testid="prestart-option-modal"], [data-testid="floor-quiz-modal"], [data-testid="tsunami-quiz-modal"], [data-testid="house-quiz-modal"]',
    ),
  );
}

export function isInteractiveFormElement(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el || !el.tagName) return false;
  return (
    el.tagName === 'INPUT' ||
    el.tagName === 'TEXTAREA' ||
    el.tagName === 'SELECT' ||
    Boolean(el.isContentEditable)
  );
}

export function buildTsunamiResultTimeline(res: {
  elapsedSimSec: number;
  magnitude: TsunamiMagnitude;
  completed: boolean;
  maxElevationM: number;
  taskNpcsSaved: number;
  taskNpcsTotal: number;
  quizCorrect: number;
  quizTotal: number;
  breakerCut?: boolean;
  protocolDone?: number;
  protocolTotal?: number;
  mitigationDone?: number;
  mitigationTotal?: number;
  evacuationRoute?: 'hilltop' | 'vertical_shelter';
  protectedDuringQuake?: boolean;
}): TimelineEventEntry[] {
  const dur = Math.max(1, Math.round(res.elapsedSimSec));
  const preset = getTsunamiPreset(res.magnitude);
  const events: TimelineEventEntry[] = [];

  events.push({
    id: 'ts_quake_cover',
    timeSec: Math.min(18, Math.max(4, Math.round(dur * 0.12))),
    floor: 'floor1',
    kind: res.protectedDuringQuake ? 'prep' : 'mistake',
    title: res.protectedDuringQuake
      ? 'Berlindung saat gempa pesisir'
      : 'Tidak berlindung saat gempa awal',
    detail: res.protectedDuringQuake
      ? `Melindungi kepala saat gempa ${preset.label} sebelum lari ke dataran tinggi.`
      : `Tetap berdiri saat guncangan ${preset.label}; segera merunduk lalu evakuasi ke bukit.`,
  });

  events.push({
    id: 'ts_breaker',
    timeSec: Math.min(dur, Math.max(10, Math.round(dur * 0.32))),
    floor: 'floor1',
    kind: res.breakerCut ? 'milestone' : 'mistake',
    title: res.breakerCut
      ? 'Panel listrik pantai diputus'
      : 'Panel listrik pantai belum diputus',
    detail: res.breakerCut
      ? 'Memutus arus listrik mencegah bahaya sengatan di area genangan.'
      : 'Memutus panel listrik pesisir saat aman mengurangi risiko korsleting air laut.',
  });

  if (res.protocolTotal && res.protocolTotal > 0) {
    const pDone = Math.max(0, Math.min(res.protocolTotal, res.protocolDone ?? 0));
    events.push({
      id: 'ts_protocol_sop',
      timeSec: Math.min(dur, Math.max(12, Math.round(dur * 0.44))),
      floor: 'floor1',
      kind: pDone >= res.protocolTotal ? 'prep' : pDone > 0 ? 'milestone' : 'mistake',
      title: `Prosedur darurat tsunami (${pDone}/${res.protocolTotal})`,
      detail:
        pDone >= res.protocolTotal
          ? 'Seluruh prosedur pantai hingga bukit (sirine, tas siaga, gas, rambu, radio posko) selesai.'
          : `${pDone} dari ${res.protocolTotal} prosedur darurat berhasil dijalankan sepanjang rute 5 menit.`,
    });
  }

  if (res.mitigationTotal && res.mitigationTotal > 0) {
    const mDone = Math.max(0, Math.min(res.mitigationTotal, res.mitigationDone ?? 0));
    events.push({
      id: 'ts_mitigation_self',
      timeSec: Math.min(dur, Math.max(13, Math.round(dur * 0.54))),
      floor: 'floor1',
      kind: mDone >= res.mitigationTotal ? 'prep' : mDone > 0 ? 'milestone' : 'mistake',
      title: `Mitigasi mandiri & TES (${mDone}/${res.mitigationTotal})`,
      detail:
        res.evacuationRoute === 'vertical_shelter'
          ? `Simulasi evakuasi vertikal ke Dek Atap TES berhasil (${mDone}/${res.mitigationTotal} tantangan mitigasi).`
          : `${mDone} dari ${res.mitigationTotal} tantangan mitigasi mandiri (radio BMKG, pelampung, pita SAR, drainase, TES) diselesaikan.`,
    });
  }

  if (res.taskNpcsTotal > 0) {
    events.push({
      id: 'ts_citizens',
      timeSec: Math.min(dur, Math.max(14, Math.round(dur * 0.62))),
      floor: 'floor1',
      kind: res.taskNpcsSaved > 0 ? 'rescue' : 'mistake',
      title: `Evakuasi warga pesisir (${res.taskNpcsSaved}/${res.taskNpcsTotal})`,
      detail:
        res.taskNpcsSaved >= res.taskNpcsTotal
          ? 'Seluruh warga prioritas berhasil diajak mengungsi menuju bukit aman.'
          : res.taskNpcsSaved > 0
            ? `${res.taskNpcsSaved} dari ${res.taskNpcsTotal} warga prioritas berhasil diajak mengungsi.`
            : 'Belum ada warga prioritas yang sempat diajak menuju titik kumpul.',
    });
  }

  if (res.quizTotal > 0) {
    events.push({
      id: 'ts_quiz',
      timeSec: Math.min(dur, Math.max(16, Math.round(dur * 0.78))),
      floor: 'floor1',
      kind: res.quizCorrect >= res.quizTotal ? 'prep' : 'mistake',
      title: `Kuis keselamatan pesisir (${res.quizCorrect}/${res.quizTotal} benar)`,
      detail:
        res.quizCorrect >= res.quizTotal
          ? 'Semua keputusan darurat pesisir dijawab dengan tepat.'
          : `${res.quizTotal - res.quizCorrect} jawaban kuis masih keliru; tinjau ulang prosedur tsunami.`,
    });
  }

  events.push({
    id: 'ts_finish',
    timeSec: dur,
    floor: 'floor1',
    kind: res.completed ? 'milestone' : 'mistake',
    title: res.completed
      ? `Tiba di Bukit Aman (${res.maxElevationM} m)`
      : `Evakuasi terhenti di elevasi ${res.maxElevationM} m`,
    detail: res.completed
      ? `Berhasil mencapai ketinggian aman ≥ ${preset.safeElevationM} m sebelum gelombang puncak.`
      : `Belum mencapai zona aman ≥ ${preset.safeElevationM} m.`,
  });

  return events.sort((a, b) => a.timeSec - b.timeSec);
}

export function buildHouseResultTimeline(res: {
  elapsedSec: number;
  peakMagnitude: number;
  completed: boolean;
  dropCoverHeld: boolean;
  gasClosed: boolean;
  mcbTripped: boolean;
  bagPicked: boolean;
  bagEssentialCount: number;
  familySaved: number;
  familyTotal: number;
  stoveFireOut?: boolean;
  hasStoveFire: boolean;
}): TimelineEventEntry[] {
  const dur = Math.max(1, Math.round(res.elapsedSec));
  const events: TimelineEventEntry[] = [];

  events.push({
    id: 'hs_bag',
    timeSec: Math.min(dur, 4),
    floor: 'floor1',
    kind: res.bagPicked ? 'prep' : 'mistake',
    title: res.bagPicked
      ? `Tas Siaga dibawa (${res.bagEssentialCount} barang penting)`
      : 'Tas Siaga tertinggal di rumah',
    detail: res.bagPicked
      ? 'Perlengkapan darurat keluarga berhasil dibawa keluar rumah.'
      : 'Ambil Tas Siaga Bencana sebelum keluar agar kebutuhan darurat terpenuhi.',
  });

  events.push({
    id: 'hs_cover',
    timeSec: Math.min(dur, Math.max(6, Math.round(dur * 0.22))),
    floor: 'floor1',
    kind: res.dropCoverHeld ? 'milestone' : 'mistake',
    title: res.dropCoverHeld
      ? 'Drop, Cover & Hold On di kolong meja'
      : 'Tidak berlindung penuh saat guncangan utama',
    detail: res.dropCoverHeld
      ? `Berlindung di kolong meja kokoh saat gempa M ${res.peakMagnitude.toFixed(1)}.`
      : 'Segera merunduk di bawah meja kokoh dan lindungi kepala saat rumah berguncang.',
  });

  events.push({
    id: 'hs_utilities',
    timeSec: Math.min(dur, Math.max(10, Math.round(dur * 0.48))),
    floor: 'floor1',
    kind: res.gasClosed && res.mcbTripped ? 'milestone' : 'mistake',
    title:
      res.gasClosed && res.mcbTripped
        ? 'Gas LPG & panel MCB diamankan'
        : 'Pengamanan utilitas rumah belum lengkap',
    detail: `Gas LPG: ${res.gasClosed ? 'Tertutup' : 'Belum ditutup'} · Listrik MCB: ${
      res.mcbTripped ? 'Dimatikan' : 'Masih menyala'
    }${res.hasStoveFire ? ` · Api kompor: ${res.stoveFireOut ? 'Padam' : 'Belum padam'}` : ''}.`,
  });

  if (res.familyTotal > 0) {
    events.push({
      id: 'hs_family',
      timeSec: Math.min(dur, Math.max(14, Math.round(dur * 0.74))),
      floor: 'floor1',
      kind: res.familySaved >= res.familyTotal ? 'rescue' : 'mistake',
      title: `Evakuasi keluarga (${res.familySaved}/${res.familyTotal})`,
      detail:
        res.familySaved >= res.familyTotal
          ? 'Seluruh anggota keluarga berkumpul aman di halaman terbuka.'
          : `${res.familySaved} dari ${res.familyTotal} anggota keluarga tiba di halaman aman.`,
    });
  }

  events.push({
    id: 'hs_finish',
    timeSec: dur,
    floor: 'floor1',
    kind: res.completed ? 'milestone' : 'mistake',
    title: res.completed
      ? 'Tiba di Halaman Terbuka Aman'
      : 'Evakuasi rumah belum tuntas',
    detail: res.completed
      ? 'Seluruh keluarga berhasil menjauh dari bangunan dan kabel listrik.'
      : 'Pastikan seluruh anggota keluarga mencapai halaman terbuka jauh dari bangunan.',
  });

  return events.sort((a, b) => a.timeSec - b.timeSec);
}

/**
 * Deterministic SplashScreen completion readiness check:
 * finishes once minDuration has passed and all assets loaded,
 * or 1s after minDuration when >= 75% loaded, or at hard failsafe (6.5s).
 */
export function isSplashReadyToComplete(
  elapsedMs: number,
  minDurationMs: number,
  allLoaded: boolean,
  ratio: number,
): boolean {
  const safeElapsed = Math.max(0, Number.isFinite(elapsedMs) ? elapsedMs : 0);
  const safeRatio = Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 0));
  return (
    (safeElapsed >= minDurationMs && allLoaded) ||
    (safeElapsed >= minDurationMs + 1000 && safeRatio >= 0.75) ||
    safeElapsed >= 6500
  );
}

