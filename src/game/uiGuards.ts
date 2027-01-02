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
import type { AssetLoadProgress } from './sceneTypes';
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
 * Verifies every 3D loading gate in AssetLoadProgress before allowing SplashScreen
 * to exit into the game loop:
 * - allLoaded flag and ratio >= 1.0
 * - all 4 stage flags (structure, environment, props, characters)
 * - concrete loaded counters for characters, props, and environment assets
 */
export function verifySplashAssetSafety(progress: AssetLoadProgress | null | undefined): boolean {
  if (!progress || !progress.allLoaded) return false;
  if (!Number.isFinite(progress.ratio) || progress.ratio < 1) return false;
  if (!Number.isFinite(progress.total) || progress.total <= 0) return false;
  if (!Number.isFinite(progress.loaded) || progress.loaded < progress.total) return false;

  const { stages } = progress;
  if (
    !stages ||
    !stages.structure ||
    !stages.environment ||
    !stages.props ||
    !stages.characters
  ) {
    return false;
  }

  const charsTotal = progress.charsTotal ?? 0;
  const charsLoaded = progress.charsLoaded ?? 0;
  if (charsTotal <= 0 || charsLoaded < charsTotal) return false;

  if (progress.propsTotal !== undefined && progress.propsTotal > 0) {
    if ((progress.propsLoaded ?? 0) < progress.propsTotal) return false;
  }

  if (progress.envTotal !== undefined && progress.envTotal > 0) {
    if ((progress.envLoaded ?? 0) < progress.envTotal) return false;
  }

  return true;
}

/**
 * Deterministic SplashScreen completion readiness check:
 * strictly waits until minDuration has elapsed AND every 3D model, texture,
 * and environment asset in the active scene has settled safely (`allLoaded === true`).
 */
export function isSplashReadyToComplete(
  elapsedMs: number,
  minDurationMs: number,
  allLoaded: boolean,
  ratio = 0,
  progress?: AssetLoadProgress,
): boolean {
  const safeElapsed = Math.max(0, Number.isFinite(elapsedMs) ? elapsedMs : 0);
  const safeMin = Math.max(0, Number.isFinite(minDurationMs) ? minDurationMs : 0);
  const safeRatio = Number.isFinite(ratio) ? ratio : 0;
  if (progress) {
    return (
      safeElapsed >= safeMin &&
      Boolean(allLoaded) &&
      safeRatio >= 1 &&
      verifySplashAssetSafety(progress)
    );
  }
  return safeElapsed >= safeMin && Boolean(allLoaded) && safeRatio >= 1;
}

export interface FloatingHudRectInput {
  visible: boolean;
  onScreen: boolean;
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  npcId?: string;
}

export interface FloatingHudOffsets {
  /** Extra upward pixel lift applied to the on-screen NPC panic card so it clears the waypoint pill. */
  panicLiftPx: number;
  /** Normalized Y anchor used for panic indicator when lifted above a higher waypoint. */
  panicAnchorY: number;
  /** Extra upward pixel lift applied to the on-screen NPC speech bubble so it clears waypoint & panic cards. */
  bubbleLiftPx: number;
  /** Normalized Y anchor used for speech bubble when lifted above a higher marker. */
  bubbleAnchorY: number;
  /** Whether the panic card should dock cleanly into the bottom-left safe corner to avoid crowding. */
  dockPanicBottom: boolean;
  /** Whether the speech bubble should dock cleanly into the bottom-left safe corner to avoid crowding. */
  dockBubbleBottom: boolean;
}

/**
 * Pure screen-space anti-overlap solver for projected 3D HUD badges:
 * keeps waypoint pill (`Ajak Rina 9m`), panic bar (`Rina / Cemas 38%`), and speech bubble
 * cleanly separated without colliding on top of the same character head or top-right minimap.
 */
export function computeNonOverlappingHudOffsets(params: {
  waypoint?: FloatingHudRectInput | null;
  panic?: FloatingHudRectInput | null;
  bubble?: FloatingHudRectInput | null;
  isTouchDevice: boolean;
  isCompactLandscape: boolean;
}): FloatingHudOffsets {
  const { waypoint, panic, bubble, isTouchDevice, isCompactLandscape } = params;
  const xOverlap = 0.16;
  const yOverlap = isTouchDevice ? 0.14 : 0.11;

  const isClose = (a: FloatingHudRectInput, b: FloatingHudRectInput): boolean =>
    Math.abs(a.x - b.x) < xOverlap && Math.abs(a.y - b.y) < yOverlap;

  let dockPanicBottom = false;
  let panicLiftPx = 0;
  let panicAnchorY = panic?.y ?? 0.5;

  if (panic?.visible) {
    const sameAsBubble = Boolean(bubble?.visible && bubble.npcId && panic.npcId === bubble.npcId);
    if (!panic.onScreen || sameAsBubble) {
      dockPanicBottom = true;
    } else if (waypoint?.visible && waypoint.onScreen && isClose(panic, waypoint)) {
      const topY = Math.min(panic.y, waypoint.y);
      const nearTopRightMinimap = !isTouchDevice && panic.x > 0.7 && topY < 0.36;
      const nearTopEdge = isTouchDevice && topY < 0.34;
      if (isCompactLandscape || nearTopRightMinimap || nearTopEdge) {
        dockPanicBottom = true;
      } else {
        // Waypoint uses -translate-y-1/2 (~15px top half) + 13-15px clean gap
        panicAnchorY = topY;
        panicLiftPx = isTouchDevice ? 28 : 30;
      }
    }
  }

  let dockBubbleBottom = false;
  let bubbleLiftPx = 0;
  let bubbleAnchorY = bubble?.y ?? 0.5;

  if (bubble?.visible) {
    if (!bubble.onScreen) {
      dockBubbleBottom = true;
    } else {
      const hitsWaypoint = Boolean(waypoint?.visible && waypoint.onScreen && isClose(bubble, waypoint));
      const hitsPanic = Boolean(
        panic?.visible && panic.onScreen && !dockPanicBottom && isClose(bubble, panic),
      );
      if (hitsPanic) {
        const topY = Math.min(bubble.y, panicAnchorY, hitsWaypoint && waypoint ? waypoint.y : bubble.y);
        if (isCompactLandscape || topY < 0.3) {
          dockBubbleBottom = true;
        } else {
          bubbleAnchorY = topY;
          bubbleLiftPx = panicLiftPx + (isTouchDevice ? 70 : 76);
        }
      } else if (hitsWaypoint && waypoint) {
        const topY = Math.min(bubble.y, waypoint.y);
        const nearTopRightMinimap = !isTouchDevice && bubble.x > 0.7 && topY < 0.36;
        if (isCompactLandscape || nearTopRightMinimap || topY < 0.28) {
          dockBubbleBottom = true;
        } else {
          bubbleAnchorY = topY;
          bubbleLiftPx = isTouchDevice ? 30 : 32;
        }
      }
    }
  }

  return {
    panicLiftPx,
    panicAnchorY,
    bubbleLiftPx,
    bubbleAnchorY,
    dockPanicBottom,
    dockBubbleBottom,
  };
}


