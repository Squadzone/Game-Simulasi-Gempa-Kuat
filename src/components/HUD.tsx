import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Award,
  BarChart3,
  BookOpen,
  Building2,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  Contrast,
  Eye,
  Flame,
  Flashlight,
  GraduationCap,
  Hammer,
  HeartPulse,
  HelpCircle,
  History,
  Home,
  Layers,
  Map as MapIcon,
  MessageCircle,
  Moon,
  Mountain,
  Navigation,
  Package,
  Pause,
  Play,
  Radio,
  RotateCw,
  Share2,
  Shield,
  ShieldAlert,
  Shuffle,
  SlidersHorizontal,
  Square,
  Sun,
  Target,
  Timer,
  User,
  Users,
  Volume2,
  VolumeX,
  Waves,
  Wrench,
  X,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  buildDailyMissionStatuses,
  type DailyChallengeState,
  type DailyMissionDef,
} from '../game/dailyChallenge';
import {
  computeNonOverlappingHudOffsets,
  resolveTimelineLocationLabel,
} from '../game/uiGuards';
import { getHazardMapSummary } from '../game/cascadingHazards';
import { buildAdaptivePostRunQuiz } from '../game/adaptiveQuiz';
import {
  SCHOOL_STRUCTURAL_CHECKS,
  evaluateStructuralInspection,
  getStructuralConditionStyle,
  type StructuralCondition,
} from '../game/structuralInspection';
import { RouteReplayMap } from './RouteReplayMap';
import { getNpcEmotionLabel, getNpcPanicLabel } from '../game/npcDialogues';
import {
  CALM_PHASE_DURATION,
  CHALLENGE_MODES,
  FLOOR_SHORT_LABELS,
  HOUSE_PREPAREDNESS_CHECKLIST,
  MAGNITUDE_PRESETS,
  PREPAREDNESS_CHECKLIST,
  STUDENT_GRADES,
  STUDENT_PREPAREDNESS_CHECKLIST,
  TSUNAMI_PREPAREDNESS_CHECKLIST,
  formatCompassCardinal,
  formatTimeMMSS,
  getChallengeModeConfig,
  getStudentGradeConfig,
  loadPreparednessChecklist,
  savePreparednessChecklist,
  type CampaignProgress,
  type ChallengeMode,
  type CompassMarker,
  type FloorId,
  type GameMode,
  type RunStats,
  type SplitTimePoint,
  type StudentGrade,
} from '../game/earthquakeEngine';
import {
  TSUNAMI_MAGNITUDE_LIST,
  TSUNAMI_MAGNITUDE_PRESETS,
  TSUNAMI_QUIZ_BANK,
  getActiveTsunamiObstacles,
  getTsunamiPreset,
} from '../game/tsunamiEngine';
import {
  EMERGENCY_BAG_MAX_SLOTS,
  getEmergencyBagItem,
  type HouseLightingMode,
} from '../game/houseEngine';
import {
  K3_BADGES,
  buildModeComparisonSummary,
  pickRunQuiz,
  type BadgeDef,
  type ModeRecordEntry,
  type ModeRecordMap,
  type RunHistoryEntry,
} from '../game/progression';
import { createSeededRng } from '../game/runLayout';
import {
  getSemanticAlertPalette,
  resolveHudEmergencyStatus,
  resolveHudResponsiveLayout,
} from '../game/hudStatus';
import { computeJoystickVector, resolveTouchControlsMetrics } from '../game/touchLayout';
import {
  createInitialTitleOptionConfirmed,
  getTitleActiveSummary,
  markTitleOptionConfirmed,
  needsPreStartOptionModal,
  resolveTitleModeFamily,
  type TitleModeFamily,
  type TitleOptionConfirmedMap,
} from '../game/titleSetupGate';
import type { ActionPose } from '../game/playerCharacter';
import type { RadioSubtitle } from '../utils/radioAlert';
import {
  cleanTouchControlText,
  isCompactLandscapeViewport,
  isMobileTouchLayout,
} from '../utils/deviceMode';
import GameIcon from './GameIcon';
import { PreStartOptionModal } from './PreStartOptionModal';
import {
  CrouchPoseIcon,
  JumpPoseIcon,
  ProtectHeadIcon,
  StandPoseIcon,
} from './ActionIcons';
import EvacuationGuideModal from './EvacuationGuideModal';
import ReturnMenuConfirmModal, { type ExitConfirmSource } from './ReturnMenuConfirmModal';
import type { HudSnapshot, TouchInputState } from '../game/sceneTypes';
import ShowcaseAnimation from './ShowcaseAnimation';

function renderContextualActionIcon(pose?: ActionPose, sizeClass = 'w-3.5 h-3.5') {
  const cls = `${sizeClass} shrink-0`;
  switch (pose) {
    case 'flip_switch':
      return <Zap className={cls} />;
    case 'pull_lever':
      return <ArrowDown className={cls} />;
    case 'turn_valve':
    case 'turn_knob':
      return <RotateCw className={cls} />;
    case 'help_npc':
      return <Users className={cls} />;
    case 'use_medkit':
      return <HeartPulse className={cls} />;
    case 'pickup_low':
      return <Package className={cls} />;
    case 'spray_apar':
      return <Flame className={cls} />;
    case 'push_door':
    default:
      return <Hammer className={cls} />;
  }
}

const COMPASS_TICKS: ReadonlyArray<{ deg: number; label: string | null }> = Array.from(
  { length: 24 },
  (_, i) => {
    const deg = i * 15;
    const labels: Record<number, string> = {
      0: 'U',
      45: 'TL',
      90: 'T',
      135: 'TG',
      180: 'S',
      225: 'BD',
      270: 'B',
      315: 'BL',
    };
    return { deg, label: labels[deg] ?? null };
  },
);

function compassMarkerColor(kind: CompassMarker['kind']): string {
  switch (kind) {
    case 'npc':
      return '#38bdf8';
    case 'shelter':
      return '#22c55e';
    case 'exit':
      return '#4ade80';
    case 'task':
    default:
      return '#f59e0b';
  }
}

function MiniCompassBar({
  headingDeg,
  markers,
  compact = false,
}: {
  headingDeg: number;
  markers: CompassMarker[];
  compact?: boolean;
}) {
  if (markers.length === 0) return null;
  const primary = markers[0];
  const secondary = markers.slice(1, compact ? 3 : 4);
  const visibleMarkers = [primary, ...secondary];
  const cardinal = formatCompassCardinal(headingDeg);
  const halfFov = 75;

  return (
    <div
      data-testid="mini-compass"
      className={`k3-panel rounded-lg pointer-events-none select-none ${
        compact ? 'px-2 py-1 w-full md:max-w-[330px]' : 'px-2.5 py-1.5 w-[264px] lg:w-[312px] max-w-[35vw]'
      }`}
    >
      <div className="flex items-center justify-between gap-2 text-[10px] leading-none mb-1">
        <span className="font-mono-num font-extrabold text-[#FFFFFF] shrink-0">
          {headingDeg}° {cardinal}
        </span>
        <span className="truncate text-[#E2E8F0] font-semibold">
          {primary.label}
        </span>
        <span
          className="font-mono-num font-bold shrink-0"
          style={{ color: compassMarkerColor(primary.kind) }}
        >
          {primary.distanceM}m
        </span>
      </div>

      {/* Sliding bearing tape */}
      <div className="relative h-4 rounded bg-[#041426]/90 border border-[#3b82f6]/30 overflow-hidden">
        <div
          className="absolute left-1/2 top-0 bottom-0 w-px bg-[#F5A623]/90 z-10"
          aria-hidden="true"
        />
        {COMPASS_TICKS.map((tick) => {
          const delta = ((tick.deg - headingDeg + 540) % 360) - 180;
          if (Math.abs(delta) > halfFov + 5) return null;
          const pct = 50 + (delta / halfFov) * 50;
          const isNorth = tick.deg === 0;
          return (
            <div
              key={tick.deg}
              className="absolute top-0 bottom-0 -translate-x-1/2 flex flex-col items-center justify-between py-0.5"
              style={{ left: `${pct}%` }}
            >
              <span
                className={`w-px ${
                  tick.label ? 'h-1.5 bg-[#cbd5e1]/65' : 'h-1 bg-[#64748b]/50'
                }`}
              />
              {tick.label && (
                <span
                  className={`font-mono-num text-[8px] font-bold leading-none ${
                    isNorth ? 'text-[#f59e0b]' : 'text-[#cbd5e1]/85'
                  }`}
                >
                  {tick.label}
                </span>
              )}
            </div>
          );
        })}

        {visibleMarkers.map((m) => {
          const clamped = Math.max(-72, Math.min(72, m.relativeAngleDeg));
          const pct = 50 + (clamped / halfFov) * 50;
          const color = compassMarkerColor(m.kind);
          const offLeft = m.relativeAngleDeg < -72;
          const offRight = m.relativeAngleDeg > 72;
          return (
            <div
              key={m.id}
              data-testid={`compass-pin-${m.id}`}
              className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 flex items-center gap-0.5 z-20"
              style={{ left: `${pct}%`, color }}
              title={`${m.label} (${m.distanceM}m)`}
            >
              {offLeft && <span className="text-[8px] font-bold leading-none">◀</span>}
              <span
                className={`inline-block rotate-45 border border-[#041426] ${
                  m.isPrimary ? 'w-2.5 h-2.5' : 'w-2 h-2 opacity-90'
                }`}
                style={{ backgroundColor: color }}
              />
              {offRight && <span className="text-[8px] font-bold leading-none">▶</span>}
            </div>
          );
        })}
      </div>

      {/* Directional distance indicators */}
      <div className="flex items-center justify-between gap-2 mt-1 text-[9.5px] leading-none overflow-hidden">
        {visibleMarkers.map((m) => {
          const color = compassMarkerColor(m.kind);
          const shortLabel = m.label
            .replace(/^Ajak\s+/i, '')
            .replace(/^(Stabilkan|Tenangkan)\s*(&\s*)?/i, '')
            .replace(/^Matikan\s+/i, '')
            .replace(/^Tutup\s+/i, '')
            .replace(/^Ambil\s+/i, '');
          return (
            <div
              key={m.id}
              className="flex items-center gap-1 min-w-0"
              style={{ color }}
            >
              <ArrowUp
                className="w-2.5 h-2.5 shrink-0"
                style={{ transform: `rotate(${m.relativeAngleDeg}deg)` }}
                aria-hidden="true"
              />
              <span className="text-[#E2E8F0] truncate max-w-[78px]">
                {shortLabel}
              </span>
              <span className="font-mono-num font-bold shrink-0">
                {m.distanceM}m
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

interface HUDProps {
  mode: GameMode;
  briefingOpen: boolean;
  hud: HudSnapshot;
  subtitle: RadioSubtitle;
  muted: boolean;
  cameraMode: 'third' | 'first';
  colorblindMode?: boolean;
  targetMagnitude: number;
  challengeMode: ChallengeMode;
  studentGrade: StudentGrade;
  activeQuizFloor: FloorId | null;
  quizSeed?: number;
  campaignProgress: CampaignProgress;
  modeRecord?: ModeRecordEntry | null;
  modeRecords?: ModeRecordMap;
  runHistory?: RunHistoryEntry[];
  recordFlags?: { isNewBestScore: boolean; isNewBestTime: boolean };
  bestSplits?: SplitTimePoint[] | null;
  lastRunBadges?: BadgeDef['id'][];
  unlockedBadges?: BadgeDef['id'][];
  dailyState?: DailyChallengeState | null;
  newlyCompletedDailyIds?: string[];
  stats: RunStats | null;
  seismographValueRef: React.MutableRefObject<number>;
  healthBarRef: React.MutableRefObject<HTMLDivElement | null>;
  damageVignetteRef: React.MutableRefObject<HTMLDivElement | null>;
  touchInputRef: React.MutableRefObject<TouchInputState>;
  onStart: () => void;
  onDismissBriefing: () => void;
  onResume: () => void;
  onRestart: () => void;
  onBackToTitle: () => void;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onToggleCameraMode: () => void;
  onToggleColorblindMode?: () => void;
  onSelectMagnitude: (magnitude: number) => void;
  onSelectChallengeMode: (mode: ChallengeMode) => void;
  onSelectStudentGrade: (grade: StudentGrade) => void;
  onSelectDailyMission?: (mission: DailyMissionDef) => void;
  onQuizAnswer: (isCorrect: boolean) => void;
  onQuizClose: () => void;
  onCompleteWorkTask: (index: 0 | 1 | 2) => void;
  onSkipWork: () => void;
  houseBagIds?: string[];
  houseLighting?: HouseLightingMode;
  onToggleHouseBagItem?: (id: string) => void;
  onSelectHouseLighting?: (mode: HouseLightingMode) => void;
  onHouseFinishPrep?: () => void;
  onHouseDropItem?: () => void;
  onHouseRemoveBagItem?: (id: string) => void;
  onHouseInteractPrep?: () => void;
  onToggleTsunamiSeaView?: () => void;
}

function getWorkTasksMeta(isTouch: boolean): Array<{ index: 0 | 1 | 2; title: string; detail: string }> {
  return [
    {
      index: 0,
      title: 'Berlindung di Kolong Meja',
      detail: isTouch
        ? '+2 Fokus · Masuk ke bawah meja & tahan Bertahan'
        : '+2 Fokus · Masuk ke bawah meja & tahan E',
    },
    {
      index: 1,
      title: 'Matikan Bahaya & Jauhi Lift',
      detail: isTouch
        ? '+2 Fokus · Tahan Aksi untuk pintu, gas, MCB & APAR'
        : '+2 Fokus · Tahan F untuk pintu, gas, MCB & APAR',
    },
    {
      index: 2,
      title: 'Turun Tangga Hijau Bersama',
      detail: '+2 Fokus · Ajak rekan keluar ke Titik Kumpul Lt. 1',
    },
  ];
}

export default function HUD({
  mode,
  briefingOpen,
  hud,
  subtitle,
  muted,
  cameraMode,
  targetMagnitude,
  challengeMode,
  studentGrade,
  activeQuizFloor,
  quizSeed = 1,
  campaignProgress,
  modeRecord = null,
  modeRecords = {},
  runHistory = [],
  recordFlags,
  bestSplits = null,
  lastRunBadges = [],
  unlockedBadges = [],
  dailyState = null,
  newlyCompletedDailyIds = [],
  stats,
  seismographValueRef,
  healthBarRef,
  damageVignetteRef,
  touchInputRef,
  onStart,
  onDismissBriefing,
  onResume,
  onRestart,
  onBackToTitle,
  onToggleMute,
  onTogglePause,
  onToggleCameraMode,
  onToggleColorblindMode,
  onSelectMagnitude,
  onSelectChallengeMode,
  onSelectStudentGrade,
  onSelectDailyMission,
  onQuizAnswer,
  onQuizClose,
  onCompleteWorkTask,
  onSkipWork,
  colorblindMode = false,
  houseBagIds: _houseBagIds = [],
  houseLighting = 'day',
  onToggleHouseBagItem: _onToggleHouseBagItem,
  onSelectHouseLighting,
  onHouseFinishPrep,
  onHouseDropItem,
  onHouseRemoveBagItem,
  onHouseInteractPrep,
  onToggleTsunamiSeaView,
}: HUDProps) {
  const detectTouchLayout = () => isMobileTouchLayout();

  const seismoCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const seismoHistoryRef = useRef<number[]>(new Array(96).fill(0));
  const [isTouchDevice, setIsTouchDevice] = useState<boolean>(detectTouchLayout);
  const [isCompactLandscape, setIsCompactLandscape] = useState<boolean>(isCompactLandscapeViewport);
  const [touchCrouching, setTouchCrouching] = useState(false);
  const [touchHolding, setTouchHolding] = useState(false);
  const [touchInteracting, setTouchInteracting] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const [showHints, setShowHints] = useState(false);
  const [exitConfirmSource, setExitConfirmSource] = useState<ExitConfirmSource | null>(null);
  const [titleHistoryOpenMobile, setTitleHistoryOpenMobile] = useState(false);
  const [confirmedTitleOptions, setConfirmedTitleOptions] = useState<TitleOptionConfirmedMap>(
    createInitialTitleOptionConfirmed,
  );
  const [preStartModalOpen, setPreStartModalOpen] = useState(false);
  useEffect(() => {
    if (mode === 'title' || mode === 'playing') {
      setExitConfirmSource(null);
    }
    if (mode === 'title') {
      setConfirmedTitleOptions(createInitialTitleOptionConfirmed());
      setPreStartModalOpen(false);
    } else {
      setPreStartModalOpen(false);
    }
  }, [mode]);
  const confirmTitleOption = (family: TitleModeFamily) => {
    setConfirmedTitleOptions((prev) => markTitleOptionConfirmed(prev, family));
  };
  const activeTitleFamily = resolveTitleModeFamily(challengeMode);
  const activeTitleOptionConfirmed = confirmedTitleOptions[activeTitleFamily];
  const activeTitleSummaryText = getTitleActiveSummary({
    challengeMode,
    studentGrade,
    houseLighting,
    targetMagnitude,
    confirmed: activeTitleOptionConfirmed,
  });
  const handleRequestStart = () => {
    if (needsPreStartOptionModal(confirmedTitleOptions, challengeMode)) {
      setPreStartModalOpen(true);
      return;
    }
    onStart();
  };
  const dailyMissions = useMemo(
    () => (dailyState ? buildDailyMissionStatuses(dailyState) : []),
    [dailyState],
  );
  const dailyDoneCount = useMemo(
    () => dailyMissions.filter((m) => m.completed).length,
    [dailyMissions],
  );
  const titleSummary = useMemo(
    () => buildModeComparisonSummary(modeRecords, runHistory),
    [modeRecords, runHistory],
  );
  const activeQuiz = useMemo(() => {
    if (!activeQuizFloor) return null;
    const floorHash =
      activeQuizFloor === 'floor5'
        ? 5
        : activeQuizFloor === 'floor4'
          ? 4
          : activeQuizFloor === 'floor3'
            ? 3
            : activeQuizFloor === 'floor2'
              ? 2
              : 1;
    return pickRunQuiz(
      activeQuizFloor,
      challengeMode === 'student',
      studentGrade,
      createSeededRng((quizSeed + floorHash * 2654435761) >>> 0),
    );
  }, [activeQuizFloor, challengeMode, studentGrade, quizSeed]);
  const [minimapOpen, setMinimapOpen] = useState<boolean>(() => !detectTouchLayout());
  const [resultTab, setResultTab] = useState<
    'evaluasi' | 'struktur' | 'kuis' | 'log' | 'timeline' | 'checklist' | 'splits' | 'peta'
  >('evaluasi');
  const [resultsDailyOpen, setResultsDailyOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : false,
  );
  const [selectedHazardId, setSelectedHazardId] = useState<string | null>(null);
  const [timelineOnlyMistakes, setTimelineOnlyMistakes] = useState(false);
  const [quizSelected, setQuizSelected] = useState<number | null>(null);
  const quizAnsweredRef = useRef(false);
  const [postRunQuizAnswers, setPostRunQuizAnswers] = useState<Record<string, number>>({});
  const adaptiveQuiz = useMemo(() => (stats ? buildAdaptivePostRunQuiz(stats) : []), [stats]);
  const [structuralAnswers, setStructuralAnswers] = useState<Record<string, StructuralCondition>>({});
  const [structuralStepIdx, setStructuralStepIdx] = useState(0);
  const structuralSummary = useMemo(
    () => evaluateStructuralInspection(structuralAnswers),
    [structuralAnswers],
  );
  const [prepChecks, setPrepChecks] = useState<Record<string, boolean>>(() =>
    loadPreparednessChecklist(),
  );
  const [objectiveOpen, setObjectiveOpen] = useState<boolean>(() => !detectTouchLayout());
  const [houseBagOpen, setHouseBagOpen] = useState<boolean>(() => !detectTouchLayout());
  const prevTouchLayoutRef = useRef<boolean>(detectTouchLayout());
  const [medkitVisible, setMedkitVisible] = useState(false);
  const [medkitExiting, setMedkitExiting] = useState(false);
  const [medkitEdgeKey, setMedkitEdgeKey] = useState(0);
  const [touchMetrics, setTouchMetrics] = useState(() =>
    resolveTouchControlsMetrics(
      typeof window !== 'undefined' ? window.innerWidth : 390,
      typeof window !== 'undefined' ? window.innerHeight : 844,
    ),
  );
  const [hudLayout, setHudLayout] = useState(() =>
    resolveHudResponsiveLayout({
      width: typeof window !== 'undefined' ? window.innerWidth : 1280,
      height: typeof window !== 'undefined' ? window.innerHeight : 800,
      isTouchDevice: detectTouchLayout(),
    }),
  );
  const [joyActive, setJoyActive] = useState(false);
  const joyKnobRef = useRef<HTMLDivElement | null>(null);
  const joyOriginRef = useRef<{ id: number; cx: number; cy: number } | null>(null);
  const lookTouchRef = useRef<{ id: number; x: number; y: number } | null>(null);
  const holdPointersRef = useRef<Set<number>>(new Set());
  const interactPointersRef = useRef<Set<number>>(new Set());
  const shareTimerRef = useRef<number | null>(null);
  const lastQuakeBuildingModeRef = useRef<ChallengeMode>(
    challengeMode !== 'tsunami' && challengeMode !== 'student' && challengeMode !== 'house'
      ? challengeMode
      : 'normal',
  );
  if (challengeMode !== 'tsunami' && challengeMode !== 'student' && challengeMode !== 'house') {
    lastQuakeBuildingModeRef.current = challengeMode;
  }
  const quakeModes = useMemo(
    () =>
      CHALLENGE_MODES.filter(
        (item) => item.id !== 'tsunami' && item.id !== 'student' && item.id !== 'house',
      ),
    [],
  );
  const isTsunamiSelected = challengeMode === 'tsunami';
  const isStudentSelected = challengeMode === 'student';
  const isHouseSelected = challengeMode === 'house';
  const isQuakeBuildingSelected = !isTsunamiSelected && !isStudentSelected && !isHouseSelected;
  const contextualKey = hud.contextualPrompt?.eligible ? hud.contextualPrompt.label : null;
  const activeObjectiveStep =
    hud.objectiveSteps.find((step) => step.status === 'active') ?? hud.objectiveSteps[0];

  const resetInteractInput = () => {
    interactPointersRef.current.clear();
    setTouchInteracting(false);
    touchInputRef.current.breachDoor = false;
  };

  const resetHoldInput = () => {
    holdPointersRef.current.clear();
    setTouchHolding(false);
    touchInputRef.current.holdAction = false;
  };

  const resetJoyInput = () => {
    joyOriginRef.current = null;
    setJoyActive(false);
    if (joyKnobRef.current) {
      joyKnobRef.current.style.transform = 'translate3d(0px, 0px, 0)';
    }
    touchInputRef.current.moveX = 0;
    touchInputRef.current.moveY = 0;
  };

  const resetLookInput = () => {
    lookPointersRef.current.clear();
    lookTouchRef.current = null;
    touchInputRef.current.lookDeltaX = 0;
    touchInputRef.current.lookDeltaY = 0;
  };

  useEffect(() => {
    const check = () => {
      const touch = detectTouchLayout();
      setIsTouchDevice(touch);
      setIsCompactLandscape(isCompactLandscapeViewport());
      setTouchMetrics(resolveTouchControlsMetrics(window.innerWidth, window.innerHeight));
      setHudLayout(
        resolveHudResponsiveLayout({
          width: window.innerWidth,
          height: window.innerHeight,
          isTouchDevice: touch,
        }),
      );
      if (touch) setShowHints(false);
      if (touch !== prevTouchLayoutRef.current) {
        prevTouchLayoutRef.current = touch;
        setObjectiveOpen(!touch);
        setHouseBagOpen(!touch);
      }
    };
    check();
    window.addEventListener('resize', check);
    window.addEventListener('orientationchange', check);
    const mq = window.matchMedia?.('(pointer: coarse)');
    mq?.addEventListener?.('change', check);
    return () => {
      window.removeEventListener('resize', check);
      window.removeEventListener('orientationchange', check);
      mq?.removeEventListener?.('change', check);
    };
  }, []);

  useEffect(() => {
    if (mode !== 'playing' && mode !== 'title') {
      setShowHints(false);
    }
    if (mode === 'victory' || mode === 'gameover') {
      setResultTab('evaluasi');
      setResultsDailyOpen(
        newlyCompletedDailyIds.length > 0 ||
          (typeof window !== 'undefined' && window.innerWidth >= 1024),
      );
      setSelectedHazardId(null);
      setTimelineOnlyMistakes(false);
      setPostRunQuizAnswers({});
      setStructuralAnswers({});
      setStructuralStepIdx(0);
    }
    if (mode !== 'playing') {
      setTouchCrouching(false);
      touchInputRef.current.crouching = false;
      resetHoldInput();
      resetInteractInput();
      resetJoyInput();
      resetLookInput();
    }
  }, [mode]);

  useEffect(() => {
    const onWindowPointerEnd = (e: PointerEvent) => {
      if (holdPointersRef.current.has(e.pointerId)) {
        holdPointersRef.current.delete(e.pointerId);
        const active = holdPointersRef.current.size > 0;
        setTouchHolding(active);
        touchInputRef.current.holdAction = active;
      }
      if (interactPointersRef.current.has(e.pointerId)) {
        interactPointersRef.current.delete(e.pointerId);
        const active = interactPointersRef.current.size > 0;
        setTouchInteracting(active);
        touchInputRef.current.breachDoor = active;
      }
      if (lookPointersRef.current.has(e.pointerId)) {
        lookPointersRef.current.delete(e.pointerId);
        if (lookTouchRef.current?.id === e.pointerId) {
          const next = lookPointersRef.current.entries().next().value as [number, { x: number; y: number }] | undefined;
          lookTouchRef.current = next ? { id: next[0], x: next[1].x, y: next[1].y } : null;
        }
      }
      if (joyOriginRef.current?.id === e.pointerId) {
        resetJoyInput();
      }
    };
    const clearAllTouchInputs = () => {
      resetHoldInput();
      resetInteractInput();
      resetJoyInput();
      resetLookInput();
    };
    const onVisibilityChange = () => {
      if (document.hidden) clearAllTouchInputs();
    };
    window.addEventListener('pointerup', onWindowPointerEnd);
    window.addEventListener('pointercancel', onWindowPointerEnd);
    window.addEventListener('blur', clearAllTouchInputs);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('pointerup', onWindowPointerEnd);
      window.removeEventListener('pointercancel', onWindowPointerEnd);
      window.removeEventListener('blur', clearAllTouchInputs);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  useEffect(() => {
    if (mode !== 'playing') return;
    if (touchCrouching && !hud.isCrouching && !touchInputRef.current.crouching) {
      setTouchCrouching(false);
    } else if (hud.elapsed < 0.08 && !hud.isCrouching && touchCrouching) {
      setTouchCrouching(false);
      touchInputRef.current.crouching = false;
    }
  }, [mode, hud.elapsed, hud.isCrouching, touchCrouching, touchInputRef]);

  useEffect(() => {
    setQuizSelected(null);
    quizAnsweredRef.current = false;
  }, [activeQuizFloor]);

  const togglePrepCheck = (id: string) => {
    setPrepChecks((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      savePreparednessChecklist(next);
      return next;
    });
  };

  // Reset stuck interact button whenever the target changes, completes, or leaves range
  useEffect(() => {
    resetInteractInput();
  }, [contextualKey]);

  useEffect(() => {
    if (!hud.medkitHealedAt) {
      setMedkitVisible(false);
      setMedkitExiting(false);
      return;
    }
    const remaining = 3000 - (Date.now() - hud.medkitHealedAt);
    if (remaining <= 0) {
      setMedkitVisible(false);
      setMedkitExiting(false);
      return;
    }
    setMedkitVisible(true);
    setMedkitExiting(false);
    setMedkitEdgeKey(hud.medkitHealedAt);
    const fadeLeadMs = 340;
    const exitDelay = Math.max(0, remaining - fadeLeadMs);
    const tFade = window.setTimeout(() => setMedkitExiting(true), exitDelay);
    const tHide = window.setTimeout(() => {
      setMedkitVisible(false);
      setMedkitExiting(false);
    }, remaining);
    return () => {
      window.clearTimeout(tFade);
      window.clearTimeout(tHide);
    };
  }, [hud.medkitHealedAt]);

  useEffect(() => {
    return () => {
      if (shareTimerRef.current !== null) {
        window.clearTimeout(shareTimerRef.current);
        shareTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!showHints) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setShowHints(false);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [showHints]);

  const seismoMagRef = useRef(hud.magnitude);
  const seismoColorblindRef = useRef(colorblindMode);
  seismoMagRef.current = hud.magnitude;
  seismoColorblindRef.current = colorblindMode;

  // Mini real-time seismograph (#0072CE normal, #F5A623 warning, #D92D20 peak)
  useEffect(() => {
    if (mode !== 'playing') return;
    let timerId = 0;
    let disposed = false;
    const drawIntervalMs = isTouchDevice ? 50 : 34;
    let cachedCanvas: HTMLCanvasElement | null = null;
    let cachedCtx: CanvasRenderingContext2D | null = null;

    const draw = () => {
      if (disposed) return;
      const canvas = seismoCanvasRef.current;
      if (canvas && !document.hidden) {
        const hist = seismoHistoryRef.current;
        hist.shift();
        hist.push(seismographValueRef.current);

        if (canvas !== cachedCanvas) {
          cachedCanvas = canvas;
          cachedCtx = canvas.getContext('2d');
        }
        const ctx = cachedCtx;
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          const mid = h / 2;
          ctx.clearRect(0, 0, w, h);

          ctx.strokeStyle = 'rgba(226, 232, 240, 0.2)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(0, mid);
          ctx.lineTo(w, mid);
          ctx.stroke();

          const liveMag = seismoMagRef.current;
          const isPeak = liveMag >= 5.5;
          const isWarn = liveMag >= 2.5;
          const glowRatio = Math.max(0, Math.min(1, (liveMag - 2.0) / 7.1));
          const palette = getSemanticAlertPalette(seismoColorblindRef.current);
          const strokeColor = isPeak
            ? palette.seismoDangerStroke
            : isWarn
              ? palette.seismoWarnStroke
              : palette.seismoNormalStroke;
          const glowColor = isPeak
            ? palette.seismoDangerGlow
            : isWarn
              ? palette.seismoWarnGlow
              : palette.seismoNormalGlow;

          ctx.beginPath();
          for (let i = 0; i < hist.length; i++) {
            const x = (i / (hist.length - 1)) * w;
            const y = mid - hist[i] * (mid - 4);
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }

          ctx.save();
          ctx.strokeStyle = strokeColor;
          ctx.lineWidth = 2.6 + glowRatio * 1.4;
          if (!isTouchDevice || isWarn) {
            ctx.shadowColor = glowColor;
            ctx.shadowBlur = isTouchDevice ? 2 + glowRatio * 9 : 3 + glowRatio * 15;
          }
          ctx.globalAlpha = 0.45 + glowRatio * 0.45;
          ctx.stroke();
          ctx.restore();

          ctx.save();
          ctx.strokeStyle = isPeak
            ? palette.seismoDangerCore
            : isWarn
              ? palette.seismoWarnCore
              : palette.seismoNormalCore;
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.restore();
        }
      }
      timerId = window.setTimeout(draw, document.hidden ? 250 : drawIntervalMs);
    };

    draw();
    return () => {
      disposed = true;
      window.clearTimeout(timerId);
    };
  }, [mode, isTouchDevice, seismographValueRef]);

  const safeSetPointerCapture = (el: HTMLElement, pointerId: number) => {
    try {
      if (!el.hasPointerCapture?.(pointerId)) {
        el.setPointerCapture(pointerId);
      }
    } catch {
      // Ignore pointer capture errors when gesture is preempted
    }
  };

  const safeReleasePointerCapture = (el: HTMLElement, pointerId: number) => {
    try {
      if (el.hasPointerCapture?.(pointerId)) {
        el.releasePointerCapture(pointerId);
      }
    } catch {
      // Ignore release errors
    }
  };

  const updateJoy = (px: number, py: number, cx: number, cy: number) => {
    const vec = computeJoystickVector(
      px - cx,
      py - cy,
      touchMetrics.joystickMaxRadiusPx,
      0.1,
    );
    if (joyKnobRef.current) {
      joyKnobRef.current.style.transform = `translate3d(${vec.knobX}px, ${vec.knobY}px, 0)`;
    }
    touchInputRef.current.moveX = vec.moveX;
    touchInputRef.current.moveY = vec.moveY;
  };

  const handleJoyStart = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (joyOriginRef.current) return; // Ignore second finger touching joystick area
    const rect = e.currentTarget.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    joyOriginRef.current = { id: e.pointerId, cx, cy };
    setJoyActive(true);
    safeSetPointerCapture(e.currentTarget, e.pointerId);
    updateJoy(e.clientX, e.clientY, cx, cy);
  };

  const handleJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!joyOriginRef.current || joyOriginRef.current.id !== e.pointerId) return;
    e.stopPropagation();
    updateJoy(e.clientX, e.clientY, joyOriginRef.current.cx, joyOriginRef.current.cy);
  };

  const handleJoyEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!joyOriginRef.current || joyOriginRef.current.id !== e.pointerId) return;
    e.stopPropagation();
    safeReleasePointerCapture(e.currentTarget, e.pointerId);
    resetJoyInput();
  };

  const lookPointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());

  const handleLookStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    lookPointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    safeSetPointerCapture(e.currentTarget, e.pointerId);
    if (lookPointersRef.current.size === 1) {
      lookTouchRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    } else {
      // Multi-finger gesture (e.g. 2-finger pinch zoom): suspend single-finger look rotation
      lookTouchRef.current = null;
    }
  };

  const handleLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const pt = lookPointersRef.current.get(e.pointerId);
    if (!pt) return;
    const rawDx = e.clientX - pt.x;
    const rawDy = e.clientY - pt.y;
    lookPointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // Multi-touch pinch / multi-finger gesture in look zone: freeze camera look rotation to prevent jerky spin
    if (lookPointersRef.current.size >= 2) {
      return;
    }

    if (lookTouchRef.current?.id === e.pointerId) {
      lookTouchRef.current.x = e.clientX;
      lookTouchRef.current.y = e.clientY;
      // Clamp extreme single-event spikes (e.g., palm/edge jumps) for silky smooth rotation
      const clampedDx = Math.max(-90, Math.min(90, rawDx));
      const clampedDy = Math.max(-90, Math.min(90, rawDy));
      touchInputRef.current.lookDeltaX += clampedDx;
      touchInputRef.current.lookDeltaY += clampedDy;
    } else if (lookPointersRef.current.size === 1) {
      // Re-anchor remaining finger cleanly after pinch release so camera never snaps
      lookTouchRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    }
  };

  const handleLookEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    safeReleasePointerCapture(e.currentTarget, e.pointerId);
    lookPointersRef.current.delete(e.pointerId);
    if (lookPointersRef.current.size === 1) {
      const next = lookPointersRef.current.entries().next().value as [number, { x: number; y: number }] | undefined;
      lookTouchRef.current = next ? { id: next[0], x: next[1].x, y: next[1].y } : null;
    } else if (lookPointersRef.current.size === 0) {
      lookTouchRef.current = null;
    }
  };

  const handleHoldStart = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    e.preventDefault();
    holdPointersRef.current.add(e.pointerId);
    safeSetPointerCapture(e.currentTarget, e.pointerId);
    setTouchHolding(true);
    touchInputRef.current.holdAction = true;
  };

  const handleHoldEnd = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    safeReleasePointerCapture(e.currentTarget, e.pointerId);
    holdPointersRef.current.delete(e.pointerId);
    const active = holdPointersRef.current.size > 0;
    setTouchHolding(active);
    touchInputRef.current.holdAction = active;
  };

  const handleInteractStart = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    e.preventDefault();
    interactPointersRef.current.add(e.pointerId);
    safeSetPointerCapture(e.currentTarget, e.pointerId);
    setTouchInteracting(true);
    touchInputRef.current.breachDoor = true;
  };

  const handleInteractEnd = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    safeReleasePointerCapture(e.currentTarget, e.pointerId);
    interactPointersRef.current.delete(e.pointerId);
    const active = interactPointersRef.current.size > 0;
    setTouchInteracting(active);
    touchInputRef.current.breachDoor = active;
  };

  const handleTouchCrouchDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    e.preventDefault();
    const next = !touchCrouching;
    setTouchCrouching(next);
    touchInputRef.current.crouching = next;
  };

  const handleTouchJumpDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    e.preventDefault();
    if (touchCrouching) {
      setTouchCrouching(false);
      touchInputRef.current.crouching = false;
    }
    touchInputRef.current.jumpRequested = true;
  };

  const handleZoomStep = (delta: number) => {
    touchInputRef.current.zoomDelta = (touchInputRef.current.zoomDelta ?? 0) + delta;
  };

  const magLabel =
    challengeMode === 'tsunami'
      ? getTsunamiPreset(targetMagnitude).label
      : `M ${targetMagnitude.toFixed(1)}`;
  const isStudentMode = hud.challengeMode === 'student';
  const isTsunamiMode = hud.challengeMode === 'tsunami';
  const isHouseMode = hud.challengeMode === 'house';
  const activeGrade = hud.studentGrade ?? studentGrade;
  const activeGradeConfig = getStudentGradeConfig(activeGrade);
  const activeLocationLabel = isStudentMode
    ? (hud.activeRoomLabel ?? 'Sekolah')
    : isTsunamiMode
      ? (hud.activeRoomLabel ?? 'Pesisir')
      : isHouseMode
        ? (hud.activeRoomLabel ?? 'Rumah')
        : FLOOR_SHORT_LABELS[hud.activeFloor];
  const statsIsStudent = (stats?.challengeMode ?? challengeMode) === 'student';
  const statsIsTsunami = (stats?.challengeMode ?? challengeMode) === 'tsunami';
  const statsIsHouse = (stats?.challengeMode ?? challengeMode) === 'house';
  const activePrepChecklist = statsIsStudent
    ? STUDENT_PREPAREDNESS_CHECKLIST
    : statsIsTsunami
      ? TSUNAMI_PREPAREDNESS_CHECKLIST
      : statsIsHouse
        ? HOUSE_PREPAREDNESS_CHECKLIST
        : PREPAREDNESS_CHECKLIST;

  const handleShareScore = async () => {
    if (!stats) return;
    const houseMagText = `M ${Math.max(stats.peakMagnitude || 0, targetMagnitude).toFixed(1)}`;
    const text = statsIsStudent
      ? `Mode Sekolah ${getStudentGradeConfig(stats.studentGrade ?? studentGrade).shortLabel} (${magLabel}) — ${stats.safetyGrade} · Skor: ${stats.safetyScore}/100, Teman Bersama: ${stats.npcsSaved}/${stats.npcsTotal}, Waktu: ${formatTimeMMSS(stats.survivedTime)}.`
      : statsIsTsunami
        ? `Mode Tsunami (${magLabel}) — Peringkat ${stats.safetyRank} · Skor: ${stats.safetyScore}/100 (${stats.safetyGrade}), Warga Dibantu: ${stats.npcsSaved}/${stats.npcsTotal}, Waktu: ${formatTimeMMSS(stats.survivedTime)}.`
        : statsIsHouse
          ? `Mode Rumah (${houseMagText}) — Peringkat ${stats.safetyRank} · Skor: ${stats.safetyScore}/100 (${stats.safetyGrade}), Keluarga Selamat: ${stats.npcsSaved}/${stats.npcsTotal}, Waktu: ${formatTimeMMSS(stats.survivedTime)}.`
          : `Simulasi Gempa Kuat (${magLabel}) — Peringkat ${stats.safetyRank} · Skor: ${stats.safetyScore}/100 (${stats.safetyGrade}), Rekan Selamat: ${stats.npcsSaved}/${stats.npcsTotal}, Waktu: ${formatTimeMMSS(stats.survivedTime)}.`;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Simulasi Gempa Kuat', text });
        return;
      }
    } catch (err) {
      if ((err as { name?: string } | null)?.name === 'AbortError') {
        return;
      }
      // Fallback to clipboard
    }
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        copied = true;
      }
    } catch {
      copied = false;
    }
    if (!copied && typeof document !== 'undefined') {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', 'true');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        ta.style.pointerEvents = 'none';
        document.body.appendChild(ta);
        ta.select();
        copied = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        copied = false;
      }
    }
    if (!copied) return;
    setShareCopied(true);
    if (shareTimerRef.current !== null) {
      window.clearTimeout(shareTimerRef.current);
    }
    shareTimerRef.current = window.setTimeout(() => {
      shareTimerRef.current = null;
      setShareCopied(false);
    }, 2400);
  };

  const emergencyStatus = resolveHudEmergencyStatus({
    health: hud.health,
    focus: hud.focus,
    magnitude: hud.magnitude,
    phase: hud.phase,
    timeRemaining: hud.timeRemaining,
    isStudentMode,
    isTsunamiMode,
    inShelter: hud.inShelter,
    isProtectingHead: hud.isProtectingHead,
    dangerZoneLabel: hud.dangerZoneLabel,
    stumbling: hud.stumbling,
    elevatorWarningActive: hud.elevatorWarningActive,
    aftershockWarningActive: Boolean(hud.aftershockWarning?.active),
    tsunamiElevationM: hud.tsunamiTelemetry?.elevationM ?? null,
    tsunamiSafeElevationM: hud.tsunamiTelemetry?.safeElevationM ?? null,
  });

  const aftershockWarn =
    mode === 'playing' &&
    !briefingOpen &&
    !hud.workSession.active &&
    !hud.elevatorWarningActive &&
    hud.aftershockWarning?.active
      ? hud.aftershockWarning
      : null;
  const aftershockCoverReady =
    hud.isHoldingOn || (hud.isCrouching && hud.isProtectingHead);
  const aftershockActionHint = aftershockCoverReady
    ? 'Posisi Berlindung Siap'
    : hud.isCrouching || hud.inShelter
      ? isTouchDevice
        ? 'Tahan tombol Bertahan!'
        : 'Tahan [E] untuk lindungi kepala!'
      : isTouchDevice
        ? 'Ketuk Merunduk & tahan Bertahan'
        : 'Merunduk [C] & tahan [E] bersiap!';

  const alertPalette = getSemanticAlertPalette(colorblindMode);
  const magColor =
    hud.magnitude >= 6.0
      ? colorblindMode
        ? 'text-[#ff9c4a]'
        : 'text-[#ff6b61]'
      : hud.magnitude >= 3.0
        ? colorblindMode
          ? 'text-[#f0e442]'
          : 'text-[#f59e0b]'
        : 'text-[#FFFFFF]';

  const statusText = hud.isHoldingOn
    ? 'Bertahan Aman'
    : hud.isProtectingHead
      ? 'Lindungi Kepala'
      : hud.inShelter
        ? isTouchDevice
          ? 'Berlindung'
          : 'Berlindung [E]'
        : hud.dangerZoneLabel
          ? isStudentMode
            ? `Hati-hati: ${hud.dangerZoneLabel}`
            : `Bahaya: ${hud.dangerZoneLabel}`
          : hud.isCrouching
            ? 'Merangkak'
            : hud.evacuationOpen
              ? 'Evakuasi'
              : 'Siaga';

  const checklistRows = stats
    ? statsIsStudent
      ? [
          {
            ok: stats.checklist.dropCoverHold,
            text: `Merunduk di bawah meja kelas saat guncangan (${magLabel})`,
          },
          {
            ok: stats.checklist.stayedInsideDuringPeak,
            text: 'Menunggu guncangan reda di dalam kelas',
          },
          {
            ok: stats.checklist.protectedDuringAftershock,
            text: 'Berhenti & melindungi kepala saat getaran susulan',
          },
          {
            ok: stats.checklist.neutralizedHazards,
            text: 'Mematikan listrik koridor, tekan alarm & ambil Tas P3K UKS',
          },
          {
            ok: stats.checklist.rescuedSurvivors,
            text: `Mengajak teman sekelas bersama (${stats.npcsSaved}/${stats.npcsTotal})`,
          },
          {
            ok: stats.checklist.reachedAssemblyPoint,
            text: 'Berkumpul di Titik Kumpul Lapangan Sekolah',
          },
        ]
      : statsIsTsunami
        ? [
            {
              ok: stats.checklist.dropCoverHold,
              text: `Waspadai guncangan kuat (${magLabel}) di kawasan pesisir`,
            },
            {
              ok: stats.checklist.stayedInsideDuringPeak,
              text: 'Mengenali tanda bahaya alami & laut surut sebelum gelombang tiba',
            },
            {
              ok: stats.checklist.rescuedSurvivors,
              text: `Mengajak warga tugas menuju dataran tinggi (${stats.npcsSaved}/${stats.npcsTotal})`,
            },
            {
              ok: stats.checklist.neutralizedHazards,
              text: `Menjawab kuis keselamatan pesisir dengan tepat (${stats.quizCorrect ?? 0}/${stats.quizTotal ?? 0})`,
            },
            {
              ok: stats.checklist.reachedAssemblyPoint,
              text: 'Mencapai Titik Kumpul Perbukitan di elevasi aman',
            },
          ]
        : statsIsHouse
          ? [
              {
                ok: stats.checklist.dropCoverHold,
                text: 'Drop, Cover, Hold On di kolong meja makan/belajar saat gempa rumah',
              },
              {
                ok: stats.checklist.neutralizedHazards,
                text: 'Menutup regulator LPG, mematikan panel MCB & mengambil Tas Siaga',
              },
              {
                ok: stats.checklist.rescuedSurvivors,
                text: `Mendampingi 4 anggota keluarga termasuk lansia (${stats.npcsSaved}/${stats.npcsTotal})`,
              },
              {
                ok: stats.checklist.reachedAssemblyPoint,
                text: 'Berkumpul aman di Titik Kumpul Halaman Terbuka',
              },
            ]
          : [
            {
              ok: stats.checklist.dropCoverHold,
              text: `Drop, Cover, Hold On saat guncangan utama ${magLabel}`,
            },
            {
              ok: stats.checklist.stayedInsideDuringPeak,
              text: 'Tidak keluar saat guncangan memuncak',
            },
            {
              ok: stats.checklist.protectedDuringAftershock,
              text: 'Berhenti & lindungi kepala saat gempa susulan',
            },
            {
              ok: stats.checklist.avoidedElevator,
              text: 'Pilih Tangga Darurat, jauhi Lift',
            },
            {
              ok: stats.checklist.neutralizedHazards,
              text: 'Netralkan bahaya darurat (katup gas / APAR / MCB / tuas)',
            },
            {
              ok: stats.checklist.rescuedSurvivors,
              text: `Selamatkan penyintas di sekitar jalur (${stats.npcsSaved}/${stats.npcsTotal})`,
            },
            {
              ok: stats.checklist.reachedAssemblyPoint,
              text: 'Capai Titik Kumpul di area terbuka',
            },
          ]
    : [];

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between">
      {/* Lightweight chromatic aberration edge shift */}
      {mode === 'playing' && hud.chromaticIntensity > 0.04 && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            opacity: hud.chromaticIntensity * 0.55,
            boxShadow:
              'inset 8px 0 22px rgba(217,45,32,0.52), inset -8px 0 22px rgba(0,114,206,0.52)',
          }}
        />
      )}

      {/* Leaking pipe steam haze vision overlay (edge-only, behind HUD chrome) */}
      {mode === 'playing' && hud.steamBlur > 0.04 && (
        <div
          className="fixed inset-0 z-0 pointer-events-none transition-opacity duration-100"
          style={{
            opacity: Math.min(0.65, hud.steamBlur * 0.65),
            background:
              'radial-gradient(circle at center, rgba(226,238,248,0) 42%, rgba(208,224,238,0.48) 100%)',
          }}
        />
      )}

      {/* Indoor smoke & suspended plaster dust haze (mitigated by crouching) */}
      {mode === 'playing' && hud.smokeLevel > 0.05 && (
        <div
          data-testid="indoor-smoke-overlay"
          className="fixed inset-0 z-0 pointer-events-none transition-opacity duration-150"
          style={{
            opacity: Math.min(0.72, hud.smokeLevel * 0.72),
            background:
              'radial-gradient(circle at center, rgba(148,163,184,0.12) 22%, rgba(71,85,105,0.62) 72%, rgba(30,41,59,0.88) 100%)',
          }}
        />
      )}

      {/* Electric shock flash overlay */}
      {mode === 'playing' && hud.electricFlash > 0.04 && (
        <div
          className="fixed inset-0 z-0 pointer-events-none"
          style={{
            opacity: hud.electricFlash * 0.48,
            background:
              'radial-gradient(circle at center, rgba(255,248,196,0.08) 38%, rgba(92,196,255,0.52) 100%)',
          }}
        />
      )}

      {/* Peripheral low-focus tension / tunnel blur vignette */}
      {mode === 'playing' && hud.focusBlur > 0.04 && (
        <div
          data-testid="focus-blur-vignette"
          className="fixed inset-0 z-0 pointer-events-none transition-opacity duration-150"
          style={{
            opacity: Math.min(0.72, hud.focusBlur * 0.72),
            background:
              'radial-gradient(circle at center, rgba(0,22,48,0) 44%, rgba(0,18,40,0.58) 82%, rgba(8,12,24,0.82) 100%)',
            boxShadow: `inset 0 0 ${Math.round(28 + hud.focusBlur * 38)}px rgba(0, 14, 32, 0.75)`,
          }}
        />
      )}

      {/* Peripheral red damage / low-HP vignette */}
      <div
        ref={damageVignetteRef}
        className="fixed inset-0 z-0 pointer-events-none opacity-0 transition-opacity duration-100"
        style={{
          background: `radial-gradient(circle at center, rgba(${alertPalette.vignetteRgb},0) 48%, rgba(${alertPalette.vignetteRgb},0.72) 100%)`,
        }}
      />

      {/* Smooth soothing perimeter bloom when P3K treatment restores health & calms survivors */}
      {mode === 'playing' && !briefingOpen && medkitVisible && medkitEdgeKey > 0 && (
        <div
          key={`med-edge-${medkitEdgeKey}`}
          aria-hidden="true"
          className={`fixed inset-0 z-0 pointer-events-none ${
            colorblindMode ? 'k3-medkit-heal-edge-cb' : 'k3-medkit-heal-edge'
          }`}
        />
      )}

      {/* TITLE SCREEN (Tactile 3D K3 Emergency Console) */}
      {mode === 'title' && (
        <div
          className="fixed inset-0 pointer-events-auto flex flex-col justify-between gap-3 sm:gap-3 lg:gap-2 px-3.5 py-3 sm:px-6 sm:py-4 lg:px-8 lg:py-4 overflow-y-auto touch-pan-y overscroll-contain ui-screen-enter"
          style={{
            background:
              'linear-gradient(110deg, rgba(15,27,45,0.95) 0%, rgba(19,34,56,0.8) 54%, rgba(10,18,30,0.34) 100%)',
          }}
        >
          <div className="flex items-center justify-between gap-2.5 shrink-0">
            <div className="k3-nameplate px-3 py-2 lg:px-2.5 lg:py-1.5 rounded-lg flex items-center gap-2 text-xs sm:text-[13px] lg:text-xs font-semibold text-[#e2e8f0] tracking-wide min-w-0">
              <span className="k3-rivet shrink-0" aria-hidden="true" />
              <GameIcon size={20} className="shrink-0" />
              <span className="ml-0.5 truncate">Simulasi Gempa Kuat</span>
              <span className="k3-rivet shrink-0 hidden sm:inline-block" aria-hidden="true" />
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {!isTouchDevice && (
                <button
                  type="button"
                  data-testid="hints-button"
                  onClick={() => setShowHints((v) => !v)}
                  aria-label="Cara bermain"
                  title="Cara bermain"
                  className="k3-btn k3-btn-blue w-11 h-11 lg:w-9 lg:h-9 flex items-center justify-center rounded-lg cursor-pointer"
                >
                  <HelpCircle className="w-4.5 h-4.5 lg:w-4 lg:h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={onToggleMute}
                aria-label={muted ? 'Nyalakan suara' : 'Bisukan suara'}
                title={muted ? 'Nyalakan suara' : 'Bisukan suara'}
                className="k3-btn k3-btn-blue w-11 h-11 lg:w-9 lg:h-9 flex items-center justify-center rounded-lg cursor-pointer"
              >
                {muted ? (
                  <VolumeX className="w-4.5 h-4.5 lg:w-4 lg:h-4" />
                ) : (
                  <Volume2 className="w-4.5 h-4.5 lg:w-4 lg:h-4" />
                )}
              </button>
            </div>
          </div>

          <div className="w-full max-w-[1140px] mx-auto my-auto py-0.5 flex flex-col items-center lg:flex-row [@media(orientation:landscape)_and_(max-height:520px)]:flex-row lg:items-start [@media(orientation:landscape)_and_(max-height:520px)]:items-start lg:justify-between [@media(orientation:landscape)_and_(max-height:520px)]:justify-between gap-3 sm:gap-3 lg:gap-6">
            <div className="w-full max-w-[640px] lg:max-w-[520px] [@media(orientation:landscape)_and_(max-height:520px)]:max-w-[52%] shrink-0 flex flex-col gap-3 sm:gap-2.5 lg:gap-2">
              {/* Recessed 3D Title Lockup & Seismic Oscilloscope Plate */}
              <div className="k3-panel rounded-xl p-3 sm:p-3.5 lg:p-3 w-full ui-panel-enter ui-stagger-1">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <GameIcon size={46} className="shrink-0 hidden sm:block drop-shadow-[0_4px_10px_rgba(0,0,0,0.45)]" />
                    <div className="leading-[0.94] min-w-0">
                      <div className="font-display text-[30px] sm:text-[38px] lg:text-[36px] font-extrabold tracking-wide text-[#FFFFFF] drop-shadow-[0_2px_0_rgba(0,18,40,0.9)]">
                        SIMULASI
                      </div>
                      <div className="font-display text-[34px] sm:text-[44px] lg:text-[42px] font-extrabold tracking-wide text-[#FFFFFF] drop-shadow-[0_2px_0_rgba(0,18,40,0.9)]">
                        GEMPA KUAT
                      </div>
                    </div>
                  </div>
                  <div className="k3-recess rounded-lg px-3 py-2 lg:px-2.5 lg:py-1.5 text-right shrink-0 border-l-2 border-l-[#f59e0b]/70">
                    <div className="text-[10px] lg:text-[9px] font-mono-num tracking-widest uppercase text-[#94a3b8] flex items-center justify-end gap-1">
                      <Activity className="w-3 h-3 lg:w-2.5 lg:h-2.5 text-[#f59e0b]" />
                      Skala
                    </div>
                    <div className="font-mono-num text-xl sm:text-2xl font-extrabold text-[#f59e0b] leading-none mt-0.5 drop-shadow-[0_0_8px_rgba(245,158,11,0.35)]">
                      {magLabel}
                    </div>
                  </div>
                </div>

                {/* Live Animated Gameplay Showcase */}
                <div className="mt-2.5 sm:mt-3 lg:mt-2 [@media(orientation:landscape)_and_(max-height:520px)]:hidden">
                  <ShowcaseAnimation
                    isStudent={isStudentSelected}
                    isTsunami={isTsunamiSelected}
                    isHouse={isHouseSelected}
                    height={72}
                  />
                </div>
              </div>

              {/* Primary Main Menu Selector: 4 Modes (2x2 mobile, 4-column tablet/desktop) */}
              <div
                className="k3-panel rounded-xl p-3 sm:p-4 lg:p-2.5 w-full ui-panel-enter ui-stagger-2"
                role="radiogroup"
                aria-label="Pilih mode simulasi utama"
              >
                <div className="flex items-center justify-between mb-2.5 lg:mb-1.5 px-0.5">
                  <span className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs lg:text-[11px] font-bold text-[#cbd5e1] uppercase tracking-wider">
                    <Layers className="w-3.5 h-3.5 text-[#f59e0b]" />
                    Pilih Lokasi Simulasi
                  </span>
                  <span className="k3-rivet" aria-hidden="true" />
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5 lg:gap-2">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={isQuakeBuildingSelected}
                    data-testid="main-mode-quake"
                    onClick={() => onSelectChallengeMode(lastQuakeBuildingModeRef.current)}
                    className={`k3-btn min-h-[84px] sm:min-h-[90px] lg:min-h-[72px] px-2.5 py-2.5 lg:px-2 lg:py-2 rounded-xl lg:rounded-lg text-center flex flex-col items-center justify-center gap-1.5 lg:gap-1 cursor-pointer ${
                      isQuakeBuildingSelected ? 'k3-btn-amber font-bold' : 'k3-btn-blue'
                    }`}
                  >
                    <span
                      className={`w-8 h-8 sm:w-9 sm:h-9 lg:w-7 lg:h-7 rounded-lg lg:rounded-md flex items-center justify-center shrink-0 ${
                        isQuakeBuildingSelected
                          ? 'bg-[#0f172a]/12 text-[#0f172a]'
                          : 'bg-[#f59e0b]/15 text-[#fbbf24] border border-[#f59e0b]/30'
                      }`}
                    >
                      <Building2 className="w-4.5 h-4.5 lg:w-4 lg:h-4" />
                    </span>
                    <div className="text-xs sm:text-[13px] lg:text-[10.5px] font-extrabold leading-tight">
                      Mode Gempa Kuat
                    </div>
                    <div
                      className={`text-[10.5px] sm:text-[11px] lg:text-[9px] leading-tight ${
                        isQuakeBuildingSelected
                          ? 'text-[#0f172a]/80 font-semibold'
                          : 'text-[#94a3b8]'
                      }`}
                    >
                      Kantor 5 Lantai
                    </div>
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={isStudentSelected}
                    data-testid="challenge-mode-student"
                    onClick={() => onSelectChallengeMode('student')}
                    className={`k3-btn min-h-[84px] sm:min-h-[90px] lg:min-h-[72px] px-2.5 py-2.5 lg:px-2 lg:py-2 rounded-xl lg:rounded-lg text-center flex flex-col items-center justify-center gap-1.5 lg:gap-1 cursor-pointer ${
                      isStudentSelected ? 'k3-btn-green font-bold' : 'k3-btn-blue'
                    }`}
                  >
                    <span
                      className={`w-8 h-8 sm:w-9 sm:h-9 lg:w-7 lg:h-7 rounded-lg lg:rounded-md flex items-center justify-center shrink-0 ${
                        isStudentSelected
                          ? 'bg-[#052e23]/12 text-[#052e23]'
                          : 'bg-[#10b981]/15 text-[#34d399] border border-[#10b981]/30'
                      }`}
                    >
                      <GraduationCap className="w-4.5 h-4.5 lg:w-4 lg:h-4" />
                    </span>
                    <div className="text-xs sm:text-[13px] lg:text-[10.5px] font-extrabold leading-tight">
                      Mode Sekolah
                    </div>
                    <div
                      className={`text-[10.5px] sm:text-[11px] lg:text-[9px] leading-tight ${
                        isStudentSelected
                          ? 'text-[#052e23]/80 font-semibold'
                          : 'text-[#94a3b8]'
                      }`}
                    >
                      8 Ruang Kelas
                    </div>
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={isTsunamiSelected}
                    data-testid="challenge-mode-tsunami"
                    onClick={() => onSelectChallengeMode('tsunami')}
                    className={`k3-btn min-h-[84px] sm:min-h-[90px] lg:min-h-[72px] px-2.5 py-2.5 lg:px-2 lg:py-2 rounded-xl lg:rounded-lg text-center flex flex-col items-center justify-center gap-1.5 lg:gap-1 cursor-pointer ${
                      isTsunamiSelected ? 'k3-btn-green font-bold' : 'k3-btn-blue'
                    }`}
                  >
                    <span
                      className={`w-8 h-8 sm:w-9 sm:h-9 lg:w-7 lg:h-7 rounded-lg lg:rounded-md flex items-center justify-center shrink-0 ${
                        isTsunamiSelected
                          ? 'bg-[#052e23]/12 text-[#052e23]'
                          : 'bg-[#38bdf8]/15 text-[#7dd3fc] border border-[#38bdf8]/30'
                      }`}
                    >
                      <Waves className="w-4.5 h-4.5 lg:w-4 lg:h-4" />
                    </span>
                    <div className="text-xs sm:text-[13px] lg:text-[10.5px] font-extrabold leading-tight">
                      Mode Tsunami
                    </div>
                    <div
                      className={`text-[10.5px] sm:text-[11px] lg:text-[9px] leading-tight ${
                        isTsunamiSelected
                          ? 'text-[#052e23]/80 font-semibold'
                          : 'text-[#94a3b8]'
                      }`}
                    >
                      Pantai ke Bukit
                    </div>
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={isHouseSelected}
                    data-testid="challenge-mode-house"
                    onClick={() => onSelectChallengeMode('house')}
                    className={`k3-btn min-h-[84px] sm:min-h-[90px] lg:min-h-[72px] px-2.5 py-2.5 lg:px-2 lg:py-2 rounded-xl lg:rounded-lg text-center flex flex-col items-center justify-center gap-1.5 lg:gap-1 cursor-pointer ${
                      isHouseSelected ? 'k3-btn-green font-bold' : 'k3-btn-blue'
                    }`}
                  >
                    <span
                      className={`w-8 h-8 sm:w-9 sm:h-9 lg:w-7 lg:h-7 rounded-lg lg:rounded-md flex items-center justify-center shrink-0 ${
                        isHouseSelected
                          ? 'bg-[#052e23]/12 text-[#052e23]'
                          : 'bg-[#a78bfa]/15 text-[#c4b5fd] border border-[#a78bfa]/30'
                      }`}
                    >
                      <Home className="w-4.5 h-4.5 lg:w-4 lg:h-4" />
                    </span>
                    <div className="text-xs sm:text-[13px] lg:text-[10.5px] font-extrabold leading-tight">
                      Mode Rumah
                    </div>
                    <div
                      className={`text-[10.5px] sm:text-[11px] lg:text-[9px] leading-tight ${
                        isHouseSelected
                          ? 'text-[#052e23]/80 font-semibold'
                          : 'text-[#94a3b8]'
                      }`}
                    >
                      Rumah &amp; Keluarga
                    </div>
                  </button>
                </div>
              </div>

              {/* Magnitude Difficulty Switchboard (for Mode Gempa Kuat, Mode Sekolah & Mode Rumah) */}
              {!isTsunamiSelected && (
                <div className="k3-panel rounded-xl p-3 sm:p-4 lg:p-2.5 w-full ui-panel-swap" role="radiogroup" aria-label="Pilih kekuatan magnitudo">
                  <div className="flex items-center justify-between mb-2.5 lg:mb-1.5 px-0.5">
                    <span className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs lg:text-[11px] font-bold text-[#cbd5e1] uppercase tracking-wider">
                      <Activity className="w-3.5 h-3.5 text-[#f59e0b]" />
                      Kekuatan Gempa (Magnitudo)
                    </span>
                    <span className="k3-rivet" aria-hidden="true" />
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5 lg:gap-2">
                    {MAGNITUDE_PRESETS.map((preset, idx) => {
                      const active = Math.abs(targetMagnitude - preset.value) < 0.05;
                      return (
                        <button
                          key={preset.value}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          data-testid={`mag-preset-${preset.value}`}
                          onClick={() => onSelectMagnitude(preset.value)}
                          className={`k3-btn min-h-[60px] sm:min-h-[66px] lg:min-h-[54px] px-2.5 py-2.5 lg:px-1.5 lg:py-2 rounded-xl lg:rounded-lg text-center flex flex-col items-center justify-center cursor-pointer ${
                            active ? 'k3-btn-amber font-bold' : 'k3-btn-blue'
                          }`}
                        >
                          <div className="flex justify-center gap-1 lg:gap-0.5 mb-1.5 lg:mb-1" aria-hidden="true">
                            {[0, 1, 2, 3].map((pip) => (
                              <span
                                key={pip}
                                className={`w-2 h-1 lg:w-1.5 rounded-[1px] ${
                                  pip <= idx
                                    ? active
                                      ? 'bg-[#0f172a]'
                                      : idx >= 3
                                        ? 'bg-[#ef4444]'
                                        : 'bg-[#f59e0b]'
                                    : active
                                      ? 'bg-[#0f172a]/25'
                                      : 'bg-white/15'
                                }`}
                              />
                            ))}
                          </div>
                          <div className="font-mono-num text-sm sm:text-[15px] lg:text-sm font-bold leading-tight">
                            {preset.label}
                          </div>
                          <div
                            className={`text-[11px] sm:text-xs lg:text-[10px] leading-tight mt-0.5 ${
                              active ? 'text-[#0f172a]/80 font-semibold' : 'text-[#94a3b8]'
                            }`}
                          >
                            {preset.difficulty}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Building Earthquake Sub-Mode Switchboard (visible when Mode Gempa Kuat selected) */}
              {isQuakeBuildingSelected && (
                <div className="k3-panel rounded-xl p-3 sm:p-4 lg:p-2.5 w-full ui-panel-swap" role="radiogroup" aria-label="Pilih mode latihan dan tantangan">
                  <div className="flex items-center justify-between gap-2 mb-2.5 lg:mb-1.5 px-0.5">
                    <span className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs lg:text-[11px] font-bold text-[#cbd5e1] uppercase tracking-wider">
                      <SlidersHorizontal className="w-3.5 h-3.5 text-[#10b981]" />
                      Jenis Latihan
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded border ${
                          confirmedTitleOptions.quake
                            ? 'bg-[#10b981]/18 border-[#10b981]/45 text-[#6ee7b7]'
                            : 'bg-[#f59e0b]/18 border-[#f59e0b]/45 text-[#fde68a]'
                        }`}
                      >
                        {confirmedTitleOptions.quake ? (
                          <>
                            <Check className="w-3 h-3" />
                            Dipilih
                          </>
                        ) : (
                          'Wajib dipilih'
                        )}
                      </span>
                      <span className="text-[11px] lg:text-[10px] font-mono-num text-[#fbbf24] font-semibold px-2 py-0.5 rounded bg-[#0f172a]/60 border border-[#f59e0b]/30">
                        {getChallengeModeConfig(challengeMode).badge}
                      </span>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 sm:gap-2.5 lg:gap-2">
                    {quakeModes.map((item, idx) => {
                      const active = challengeMode === item.id;
                      const spanClass =
                        idx === 0
                          ? 'col-span-2 sm:col-span-2'
                          : idx < 3
                            ? 'sm:col-span-2'
                            : 'sm:col-span-3';
                      const SubIcon =
                        item.id === 'time_attack'
                          ? Timer
                          : item.id === 'blackout'
                            ? Flashlight
                            : item.id === 'night_aftershock'
                              ? Moon
                              : item.id === 'random_start'
                                ? Shuffle
                                : Shield;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          data-testid={`challenge-mode-${item.id}`}
                          onClick={() => {
                            onSelectChallengeMode(item.id);
                            confirmTitleOption('quake');
                          }}
                          className={`k3-btn min-h-[60px] sm:min-h-[66px] lg:min-h-[50px] px-3 py-2.5 lg:px-2.5 lg:py-2 rounded-xl lg:rounded-lg text-center flex flex-col items-center justify-center cursor-pointer ${spanClass} ${
                            active ? 'k3-btn-green font-bold' : 'k3-btn-slate'
                          }`}
                        >
                          <div className="text-xs sm:text-[13px] lg:text-xs font-bold leading-tight inline-flex items-center gap-1.5">
                            <SubIcon
                              className={`w-3.5 h-3.5 shrink-0 ${
                                active ? 'text-[#052e23]' : 'text-[#fbbf24]'
                              }`}
                            />
                            {item.label}
                          </div>
                          <div
                            className={`text-[11px] sm:text-[11.5px] lg:text-[10px] leading-snug mt-1 lg:mt-0.5 ${
                              active ? 'text-[#052e23]/80 font-semibold' : 'text-[#94a3b8]'
                            }`}
                          >
                            {item.shortDesc}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* School Grade Selector (visible when Mode Sekolah selected) */}
              {isStudentSelected && (
                <div
                  data-testid="student-grade-panel"
                  className="k3-panel-green rounded-xl p-3 sm:p-4 lg:p-2.5 w-full ui-panel-swap"
                  role="radiogroup"
                  aria-label="Pilih jenjang sekolah pelajar"
                >
                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 mb-2.5 lg:mb-1.5">
                    <span className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs lg:text-[11px] font-bold text-[#6ee7b7] uppercase tracking-wider">
                      <GraduationCap className="w-3.5 h-3.5" />
                      Pilih Jenjang Sekolah
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded border ${
                        confirmedTitleOptions.student
                          ? 'bg-[#10b981]/18 border-[#10b981]/45 text-[#6ee7b7]'
                          : 'bg-[#f59e0b]/18 border-[#f59e0b]/45 text-[#fde68a]'
                      }`}
                    >
                      {confirmedTitleOptions.student ? (
                        <>
                          <Check className="w-3 h-3" />
                          Dipilih
                        </>
                      ) : (
                        'Wajib dipilih'
                      )}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 sm:gap-2.5 lg:gap-2 mb-2.5 lg:mb-1.5">
                    {STUDENT_GRADES.map((g) => {
                      const active = studentGrade === g.id;
                      const GradeIcon =
                        g.id === 'sd' ? BookOpen : g.id === 'smp' ? Compass : Award;
                      return (
                        <button
                          key={g.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          data-testid={`student-grade-${g.id}`}
                          onClick={() => {
                            onSelectStudentGrade(g.id);
                            confirmTitleOption('student');
                          }}
                          className={`k3-btn min-h-[72px] sm:min-h-[76px] lg:min-h-[58px] px-2 py-2.5 lg:py-2 rounded-xl lg:rounded-lg text-center flex flex-col items-center justify-center gap-1 lg:gap-0.5 cursor-pointer ${
                            active ? 'k3-btn-amber font-bold' : 'k3-btn-blue'
                          }`}
                        >
                          <div className="text-xs sm:text-sm font-extrabold leading-tight inline-flex items-center gap-1">
                            <GradeIcon
                              className={`w-3.5 h-3.5 shrink-0 ${
                                active ? 'text-[#0f172a]' : 'text-[#6ee7b7]'
                              }`}
                            />
                            {g.shortLabel}
                          </div>
                          <div
                            className={`text-[10.5px] sm:text-[11px] lg:text-[10px] leading-tight ${
                              active ? 'text-[#0f172a]/80 font-semibold' : 'text-[#cbd5e1]'
                            }`}
                          >
                            {g.label.replace(`${g.shortLabel} `, '')}
                          </div>
                          <div
                            className={`text-[10px] lg:text-[9px] font-mono-num leading-tight inline-flex items-center gap-1 ${
                              active ? 'text-[#0f172a]/75 font-bold' : 'text-[#6ee7b7]'
                            }`}
                          >
                            <Clock className="w-2.5 h-2.5 shrink-0" />
                            {formatTimeMMSS(g.speedTargetSec)}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  <div className="text-[11.5px] sm:text-xs lg:text-[10px] text-[#cbd5e1] leading-relaxed lg:leading-snug px-0.5">
                    {getStudentGradeConfig(studentGrade).description}
                  </div>
                </div>
              )}

              {/* Tsunami Magnitude Difficulty Panel (visible when Mode Tsunami selected) */}
              {isTsunamiSelected && (
                <div
                  data-testid="tsunami-mag-panel"
                  className="k3-panel-amber rounded-xl p-3 sm:p-4 lg:p-2.5 w-full ui-panel-swap"
                  role="radiogroup"
                  aria-label="Pilih tingkat magnitudo tsunami"
                >
                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 mb-2.5 lg:mb-1.5">
                    <span className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs lg:text-[11px] font-bold text-[#fbbf24] uppercase tracking-wider">
                      <Waves className="w-3.5 h-3.5" />
                      Evakuasi Tsunami · Pantai ke Bukit
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded border ${
                        confirmedTitleOptions.tsunami
                          ? 'bg-[#10b981]/18 border-[#10b981]/45 text-[#6ee7b7]'
                          : 'bg-[#f59e0b]/18 border-[#f59e0b]/45 text-[#fde68a]'
                      }`}
                    >
                      {confirmedTitleOptions.tsunami ? (
                        <>
                          <Check className="w-3 h-3" />
                          Dipilih
                        </>
                      ) : (
                        'Wajib dipilih'
                      )}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 sm:gap-2.5 lg:gap-2 mb-2.5 lg:mb-1.5">
                    {TSUNAMI_MAGNITUDE_LIST.map((m) => {
                      const p = TSUNAMI_MAGNITUDE_PRESETS[m];
                      const active = Math.abs(getTsunamiPreset(targetMagnitude).magnitude - m) < 0.25;
                      const etaMin = p.waveArrivalSec / 60;
                      const etaLabel = Number.isInteger(etaMin)
                        ? `${etaMin} mnt`
                        : `${etaMin.toFixed(1).replace('.', ',')} mnt`;
                      const obsCount = getActiveTsunamiObstacles(m).length;
                      return (
                        <button
                          key={m}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          data-testid={`tsunami-mag-${String(m).replace('.', '_')}`}
                          onClick={() => {
                            onSelectMagnitude(m);
                            confirmTitleOption('tsunami');
                          }}
                          className={`k3-btn min-h-[74px] sm:min-h-[78px] lg:min-h-[62px] px-2 py-2.5 lg:py-2 rounded-xl lg:rounded-lg text-center flex flex-col items-center justify-center gap-1 lg:gap-0.5 cursor-pointer ${
                            active ? 'k3-btn-amber font-bold' : 'k3-btn-blue'
                          }`}
                        >
                          <div className="text-xs sm:text-sm font-extrabold font-mono-num leading-tight inline-flex items-center gap-1">
                            <Activity
                              className={`w-3.5 h-3.5 shrink-0 ${
                                active ? 'text-[#0f172a]' : 'text-[#fbbf24]'
                              }`}
                            />
                            {p.label}
                          </div>
                          <div
                            className={`text-[10.5px] sm:text-[11px] lg:text-[10px] leading-tight inline-flex items-center gap-1 ${
                              active ? 'text-[#0f172a]/85 font-bold' : 'text-[#fde68a] font-semibold'
                            }`}
                          >
                            <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
                            {obsCount} Rintangan
                          </div>
                          <div
                            className={`text-[10px] lg:text-[9.5px] leading-tight inline-flex items-center gap-1 ${
                              active ? 'text-[#0f172a]/75 font-semibold' : 'text-[#94a3b8]'
                            }`}
                          >
                            <Clock className="w-2.5 h-2.5 shrink-0" />
                            {etaLabel}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  <div className="text-[11px] sm:text-xs lg:text-[10.5px] font-mono-num text-[#cbd5e1] flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3 text-[#fbbf24]" />
                      Gempa {getTsunamiPreset(targetMagnitude).quakeDurationSec} detik
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Mountain className="w-3 h-3 text-[#34d399]" />
                      Bukit aman ≥ {getTsunamiPreset(targetMagnitude).safeElevationM} m
                    </span>
                  </div>
                </div>
              )}

              {/* Mode Rumah: Pencahayaan Siang/Malam + Info Fase Persiapan 2 Menit */}
              {isHouseSelected && (
                <div
                  data-testid="house-setup-panel"
                  className="k3-panel-amber rounded-xl p-3 sm:p-4 lg:p-2.5 w-full ui-panel-swap"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2 lg:mb-1.5">
                    <span className="text-[11px] sm:text-xs lg:text-[11px] font-bold text-[#f59e0b] uppercase tracking-wider flex items-center gap-1.5">
                      <Package className="w-3.5 h-3.5" />
                      Siapkan Tas Siaga (2 Menit)
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded border ${
                          confirmedTitleOptions.house
                            ? 'bg-[#10b981]/18 border-[#10b981]/45 text-[#6ee7b7]'
                            : 'bg-[#f59e0b]/18 border-[#f59e0b]/45 text-[#fde68a]'
                        }`}
                      >
                        {confirmedTitleOptions.house ? (
                          <>
                            <Check className="w-3 h-3" />
                            Dipilih
                          </>
                        ) : (
                          'Wajib dipilih'
                        )}
                      </span>
                      <button
                        type="button"
                        data-testid="house-light-day"
                        onClick={() => {
                          onSelectHouseLighting?.('day');
                          confirmTitleOption('house');
                        }}
                        aria-label="Pencahayaan siang"
                        title="Siang"
                        className={`k3-btn min-h-[40px] lg:min-h-[30px] px-3 lg:px-2 rounded-lg flex items-center justify-center gap-1.5 text-xs lg:text-[11px] font-semibold cursor-pointer ${
                          houseLighting === 'day' ? 'k3-btn-amber' : 'k3-btn-slate'
                        }`}
                      >
                        <Sun className="w-3.5 h-3.5 shrink-0" />
                        <span>Siang</span>
                      </button>
                      <button
                        type="button"
                        data-testid="house-light-night"
                        onClick={() => {
                          onSelectHouseLighting?.('night');
                          confirmTitleOption('house');
                        }}
                        aria-label="Pencahayaan malam"
                        title="Malam"
                        className={`k3-btn min-h-[40px] lg:min-h-[30px] px-3 lg:px-2 rounded-lg flex items-center justify-center gap-1.5 text-xs lg:text-[11px] font-semibold cursor-pointer ${
                          houseLighting === 'night' ? 'k3-btn-amber' : 'k3-btn-slate'
                        }`}
                      >
                        <Moon className="w-3.5 h-3.5 shrink-0" />
                        <span>Malam</span>
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11.5px] sm:text-xs lg:text-[10.5px] font-mono-num text-[#cbd5e1] leading-snug">
                    <span>Masukkan {EMERGENCY_BAG_MAX_SLOTS} barang penting sebelum gempa datang</span>
                    <span className="text-[#94a3b8]">
                      {isTouchDevice ? 'Pakai Tombol Aksi' : 'Tekan [E] ambil'} · M {targetMagnitude.toFixed(1)}
                    </span>
                  </div>
                </div>
              )}

              <div className="w-full flex flex-col items-center justify-center gap-1.5 pt-0.5 lg:pt-1 max-sm:sticky max-sm:-bottom-3 max-sm:z-20 max-sm:bg-[#0c1728]/96 max-sm:border-t max-sm:border-slate-400/20 max-sm:py-2 max-sm:px-3.5 max-sm:-mx-3.5 max-sm:w-[calc(100%+1.75rem)]">
                <div
                  data-testid="title-setup-summary"
                  className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-md border ${
                    activeTitleOptionConfirmed
                      ? 'bg-[#10b981]/14 border-[#10b981]/40 text-[#a7f3d0]'
                      : 'bg-[#f59e0b]/14 border-[#f59e0b]/40 text-[#fde68a]'
                  }`}
                >
                  {activeTitleOptionConfirmed ? (
                    <Check className="w-3 h-3 shrink-0 text-[#34d399]" />
                  ) : (
                    <SlidersHorizontal className="w-3 h-3 shrink-0 text-[#fbbf24]" />
                  )}
                  <span className="truncate">{activeTitleSummaryText}</span>
                </div>
                <button
                  type="button"
                  data-start="true"
                  onClick={handleRequestStart}
                  className="k3-btn k3-btn-green min-h-[50px] sm:min-h-[52px] lg:min-h-[48px] w-full sm:max-w-[320px] lg:w-auto lg:min-w-[240px] px-8 py-3 font-bold text-[15px] lg:text-sm tracking-wide rounded-xl flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Play className="w-4.5 h-4.5 lg:w-4 lg:h-4 fill-current" />
                  Mulai Simulasi
                </button>
                {(modeRecord || campaignProgress.bestScore > 0 || unlockedBadges.length > 0) && (
                  <div className="k3-recess rounded-lg px-3.5 py-2 text-xs text-[#E2E8F0] font-mono-num flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
                    {(modeRecord?.bestScore ?? campaignProgress.bestScore) > 0 && (
                      <span>
                        Rekor Mode:{' '}
                        <span className="text-[#f59e0b] font-bold">
                          {modeRecord ? modeRecord.bestScore : campaignProgress.bestScore}
                        </span>
                        {modeRecord && modeRecord.bestTime > 0 && (
                          <>
                            {' '}· <span className="text-[#6ee7b7] font-bold">{formatTimeMMSS(modeRecord.bestTime)}</span>
                          </>
                        )}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 text-[#cbd5e1]">
                      <Award className="w-3.5 h-3.5 text-[#f59e0b]" />
                      Lencana {unlockedBadges.length}/{K3_BADGES.length}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Evacuation Statistics & Cross-Session Comparison Panel */}
            <div className="w-full max-w-[640px] lg:max-w-[460px] flex flex-col">
              <button
                type="button"
                data-testid="toggle-title-history"
                aria-expanded={titleHistoryOpenMobile}
                onClick={() => setTitleHistoryOpenMobile((v) => !v)}
                className="lg:hidden k3-btn k3-btn-blue min-h-[48px] w-full px-4 py-3 rounded-xl flex items-center justify-between text-[13px] sm:text-sm font-semibold cursor-pointer mb-2.5"
              >
                <span className="inline-flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-[#f59e0b]" />
                  <span>Catatan &amp; Hasil Latihan</span>
                </span>
                <span className="inline-flex items-center gap-1.5 font-mono-num text-[#cbd5e1]">
                  <span>{titleSummary.totalRuns} Kali</span>
                  {titleHistoryOpenMobile ? (
                    <ChevronUp className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                </span>
              </button>

              <section
                data-testid="title-history-panel"
                aria-label="Catatan dan hasil latihan evakuasi"
                className={`${
                  titleHistoryOpenMobile ? 'flex' : 'hidden'
                } lg:flex k3-panel rounded-xl p-3.5 sm:p-4 lg:p-3 flex-col gap-2.5 lg:gap-2 lg:max-h-[560px] ui-panel-enter ui-stagger-3`}
              >
                {/* Compact Daily Training Targets */}
                {dailyMissions.length > 0 && (
                  <div
                    data-testid="title-daily-panel"
                    className="k3-recess rounded-lg p-2.5 lg:p-2 border border-[#F5A623]/30 flex flex-col gap-2 lg:gap-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs lg:text-[11px] font-bold text-[#fef08a]">
                        <Target className="w-3.5 h-3.5 text-[#f59e0b]" />
                        Misi Harian ({dailyDoneCount}/{dailyMissions.length})
                      </span>
                      <span className="text-[11px] lg:text-[10px] font-mono-num font-bold px-2 py-0.5 rounded bg-[#0f1b2d]/85 border border-[#10b981]/40 text-[#6ee7b7]">
                        Beruntun {dailyState?.streakDays ?? 0} hari
                      </span>
                    </div>
                    <div className="flex flex-col gap-1.5 lg:gap-1">
                      {dailyMissions.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => !m.completed && onSelectDailyMission?.(m)}
                          className={`w-full text-left min-h-[40px] lg:min-h-0 px-2.5 py-2 lg:px-2 lg:py-1 rounded-lg lg:rounded flex items-center justify-between gap-2 text-xs lg:text-[10.5px] transition-colors ${
                            m.completed
                              ? 'bg-[#10b981]/15 text-[#a7f3d0] border border-[#10b981]/30 cursor-default'
                              : 'bg-[#0f1b2d]/75 text-[#e2e8f0] border border-white/10 hover:border-[#f59e0b]/45 cursor-pointer'
                          }`}
                        >
                          <span className="inline-flex items-center gap-2 lg:gap-1.5 min-w-0 truncate">
                            <span
                              className={`w-4 h-4 lg:w-3.5 lg:h-3.5 rounded flex items-center justify-center shrink-0 ${
                                m.completed
                                  ? 'bg-[#10b981] text-[#052e23]'
                                  : 'border border-white/25 text-transparent'
                              }`}
                            >
                              <Check className="w-2.5 h-2.5" />
                            </span>
                            <span className={`truncate ${m.completed ? 'line-through opacity-80' : ''}`}>
                              {m.title}
                            </span>
                          </span>
                          <span className="font-mono-num text-[11px] lg:text-[10px] shrink-0 text-[#94a3b8]">
                            {m.progress}/{m.target}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <BarChart3 className="w-4 h-4 text-[#f59e0b] shrink-0" />
                    <h2 className="text-xs font-bold uppercase tracking-wider text-[#cbd5e1] truncate">
                      Catatan &amp; Hasil Latihan
                    </h2>
                  </div>
                  <span className="text-[11px] lg:text-[10px] font-mono-num text-[#E2E8F0]/80 shrink-0">
                    Lencana {unlockedBadges.length}/{K3_BADGES.length}
                  </span>
                </div>

                {/* Top Summary Strip */}
                <div className="grid grid-cols-3 gap-2">
                  <div className="k3-recess rounded-lg px-2.5 py-1.5">
                    <div className="text-[9.5px] text-[#cbd5e1]/80 uppercase tracking-wide">
                      Nilai Terbaik
                    </div>
                    <div className="font-mono-num text-base font-extrabold text-[#f59e0b] leading-tight">
                      {titleSummary.overallBestScore > 0 ? titleSummary.overallBestScore : '-'}
                    </div>
                  </div>
                  <div className="k3-recess rounded-lg px-2.5 py-1.5">
                    <div className="text-[9.5px] text-[#cbd5e1]/80 uppercase tracking-wide">
                      Waktu Tercepat
                    </div>
                    <div className="font-mono-num text-base font-extrabold text-[#6ee7b7] leading-tight">
                      {titleSummary.overallFastestTime > 0
                        ? formatTimeMMSS(titleSummary.overallFastestTime)
                        : '-'}
                    </div>
                  </div>
                  <div className="k3-recess rounded-lg px-2.5 py-1.5">
                    <div className="text-[9.5px] text-[#cbd5e1]/80 uppercase tracking-wide">
                      Kelulusan
                    </div>
                    <div className="font-mono-num text-base font-extrabold text-[#FFFFFF] leading-tight">
                      {titleSummary.totalRuns > 0
                        ? `${Math.round((titleSummary.totalCompletions / titleSummary.totalRuns) * 100)}%`
                        : '0%'}
                    </div>
                  </div>
                </div>

                {/* Per-Mode Best Comparison */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#E2E8F0]/85">
                      Hasil Tiap Mode
                    </span>
                    <span className="text-[10px] font-mono-num text-[#cbd5e1]/80">
                      {titleSummary.totalCompletions}/{titleSummary.totalRuns} Berhasil
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {titleSummary.modeRows.map((row) => {
                      const isCurrent = row.modeId === challengeMode;
                      return (
                        <div
                          key={row.modeId}
                          data-testid={`history-mode-${row.modeId}`}
                          className={`rounded-lg border px-2 py-1.5 text-[11px] ${
                            isCurrent
                              ? 'border-[#10b981]/70 bg-[#10b981]/15'
                              : 'border-white/12 bg-[#04152a]/70'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-bold text-[#FFFFFF] truncate">
                              {row.label}
                            </span>
                            <span className="font-mono-num text-[10px] text-[#f59e0b] font-bold shrink-0">
                              {row.bestScore > 0 ? `${row.bestScore}` : '-'}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-1 mt-0.5 text-[10px] font-mono-num text-[#cbd5e1]/85">
                            <span>
                              {row.bestTime > 0 ? formatTimeMMSS(row.bestTime) : 'Belum pernah'}
                            </span>
                            <span>
                              {row.runs > 0 ? `${row.completions}/${row.runs} (${row.winRatePct}%)` : '0 kali'}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Recent Session Comparison List */}
                <div className="flex flex-col min-h-0 flex-1">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#E2E8F0]/85 inline-flex items-center gap-1">
                      <History className="w-3 h-3 text-[#cbd5e1]" />
                      Latihan Terakhir
                    </span>
                    <span className="text-[10px] font-mono-num text-[#cbd5e1]/80">
                      {titleSummary.recentRuns.length} catatan
                    </span>
                  </div>

                  {titleSummary.recentRuns.length === 0 ? (
                    <div
                      data-testid="title-history-empty"
                      className="k3-recess rounded-lg px-3 py-3 text-[11px] text-[#cbd5e1]/85 leading-snug"
                    >
                      Belum ada catatan latihan. Pilih lokasi di samping untuk mulai simulasi.
                    </div>
                  ) : (
                    <div className="overflow-y-auto touch-pan-y overscroll-contain max-h-[192px] pr-0.5 flex flex-col gap-1.5">
                      {titleSummary.recentRuns.map((run) => {
                        const scoreDeltaText =
                          run.isBestScore
                            ? 'Rekor'
                            : run.scoreDeltaFromBest !== null && run.scoreDeltaFromBest < 0
                              ? `${run.scoreDeltaFromBest} dari rekor`
                              : null;
                        const timeDeltaText =
                          run.isBestTime
                            ? 'Tercepat'
                            : run.timeDeltaFromBest !== null && run.timeDeltaFromBest > 0
                              ? `+${run.timeDeltaFromBest}d`
                              : null;
                        return (
                          <div
                            key={run.id}
                            data-testid="history-session-row"
                            className="rounded-lg border border-white/12 bg-[#04152a]/75 px-2.5 py-1.5 text-[11px]"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span
                                  className={`font-bold truncate ${
                                    run.completed ? 'text-[#6ee7b7]' : 'text-[#fca5a5]'
                                  }`}
                                >
                                  {run.modeLabel}
                                </span>
                                <span className="font-mono-num text-[10px] text-[#cbd5e1] shrink-0">
                                  M {run.magnitude.toFixed(1)}
                                  {run.studentGrade ? ` · ${run.studentGrade.toUpperCase()}` : ''}
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5 font-mono-num shrink-0">
                                <span className="font-bold text-[#f59e0b]">
                                  {run.score}
                                </span>
                                <span className="text-[10px] text-[#E2E8F0]/80">
                                  ({run.rank})
                                </span>
                              </div>
                            </div>

                            <div className="flex items-center justify-between gap-2 mt-0.5 text-[10px] font-mono-num text-[#cbd5e1]/85">
                              <span>
                                {formatTimeMMSS(run.survivedTime)} · {run.npcsSaved}/{run.npcsTotal}{' '}
                                {run.challengeMode === 'house'
                                  ? 'Keluarga'
                                  : run.challengeMode === 'tsunami'
                                    ? 'Warga'
                                    : run.challengeMode === 'student'
                                      ? 'Teman'
                                      : 'Rekan'}{' '}
                                · {run.completed ? 'Selamat' : 'Belum Selesai'}
                              </span>
                              <span className="flex items-center gap-1.5 shrink-0">
                                {scoreDeltaText && (
                                  <span
                                    className={
                                      run.isBestScore ? 'text-[#f59e0b] font-bold' : 'text-[#cbd5e1]/75'
                                    }
                                  >
                                    {scoreDeltaText}
                                  </span>
                                )}
                                {timeDeltaText && (
                                  <span
                                    className={
                                      run.isBestTime ? 'text-[#6ee7b7] font-bold' : 'text-[#fca5a5]/85'
                                    }
                                  >
                                    {timeDeltaText}
                                  </span>
                                )}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </section>
            </div>
          </div>

          <div className="flex justify-center lg:justify-end text-xs text-[#E2E8F0] pt-2 pb-1 shrink-0">
            <div className="k3-nameplate px-3.5 py-2 rounded-lg text-center lg:text-right leading-snug relative">
              <div className="flex items-center justify-center lg:justify-end gap-2">
                <span className="text-[#FFFFFF] font-semibold">Simulasi Gempa Kuat</span>
                <span className="k3-rivet shrink-0" aria-hidden="true" />
              </div>
              <div className="text-[11px] text-[#cbd5e1]">
                Dibuat oleh Yanuar Harry © Tahun 2026
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PLAYING HUD */}
      {mode === 'playing' && (
        <div className="fixed inset-0 flex flex-col justify-between pointer-events-none ui-hud-fade-enter">
          {aftershockWarn && (
            <div
              data-testid="aftershock-warning-edge"
              aria-hidden="true"
              className={`fixed inset-0 pointer-events-none z-10 ${
                colorblindMode ? 'k3-prewarning-edge-cb' : 'k3-prewarning-edge'
              }`}
            />
          )}
          {(cameraMode === 'first' && !hud.workSession.active) && (
            <div
              className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            >
              <div className="w-1.5 h-1.5 rounded-full bg-white/70 border border-slate-900" />
            </div>
          )}

          {/* Anti-overlap layout for projected 3D HUD badges (bubble, panic meter, waypoint) */}
          {!briefingOpen && (() => {
            const floatingOffsets = computeNonOverlappingHudOffsets({
              waypoint: hud.waypointScreen?.visible
                ? {
                    visible: true,
                    onScreen: hud.waypointScreen.onScreen,
                    x: hud.waypointScreen.x,
                    y: hud.waypointScreen.y,
                  }
                : null,
              panic:
                hud.npcPanicIndicator && !hud.workSession.active
                  ? {
                      visible: true,
                      onScreen: hud.npcPanicIndicator.onScreen,
                      x: hud.npcPanicIndicator.screenX,
                      y: hud.npcPanicIndicator.screenY,
                      npcId: hud.npcPanicIndicator.npcId,
                    }
                  : null,
              bubble: hud.npcBubble?.visible
                ? {
                    visible: true,
                    onScreen: hud.npcBubble.onScreen,
                    x: hud.npcBubble.screenX,
                    y: hud.npcBubble.screenY,
                    npcId: hud.npcBubble.npcId,
                  }
                : null,
              isTouchDevice,
              isCompactLandscape,
            });
            const touchHidden =
              isTouchDevice && (objectiveOpen || Boolean(hud.houseBagPrep?.active && houseBagOpen));
            const cornerBottomPx = isCompactLandscape ? 84 : isTouchDevice ? 196 : 100;
            const bubbleTopMin = isCompactLandscape ? 76 : isTouchDevice ? 156 : 88;
            const bubbleTopMax = isCompactLandscape ? 112 : isTouchDevice ? 225 : 140;
            const panicTopMin = isCompactLandscape ? 72 : isTouchDevice ? 150 : 86;
            const panicTopMax = isCompactLandscape ? 110 : isTouchDevice ? 225 : 140;

            return (
              <>
                {/* Emotional NPC Speech Bubble (3D projected when on-screen, corner callout when offscreen/cramped) */}
                {hud.npcBubble &&
                  hud.npcBubble.visible &&
                  !touchHidden &&
                  (() => {
                    const b = hud.npcBubble;
                    const emotionStyle =
                      b.emotion === 'panicked'
                        ? 'border-[#ef4444]/60 bg-[#2a151b]/92 text-[#fecaca]'
                        : b.emotion === 'injured'
                          ? 'border-[#f97316]/60 bg-[#2b1c12]/92 text-[#fed7aa]'
                          : b.emotion === 'urgent'
                            ? 'border-[#f59e0b]/60 bg-[#272013]/92 text-[#fde68a]'
                            : b.emotion === 'relieved'
                              ? 'border-[#10b981]/55 bg-[#0f2924]/92 text-[#a7f3d0]'
                              : 'border-slate-400/40 bg-[#142235]/92 text-[#e2e8f0]';
                    const badgeStyle =
                      b.emotion === 'panicked'
                        ? 'bg-[#ef4444]/25 text-[#fca5a5]'
                        : b.emotion === 'injured'
                          ? 'bg-[#f97316]/25 text-[#fdba74]'
                          : b.emotion === 'urgent'
                            ? 'bg-[#f59e0b]/25 text-[#fde68a]'
                            : b.emotion === 'relieved'
                              ? 'bg-[#10b981]/25 text-[#6ee7b7]'
                              : 'bg-slate-400/20 text-[#cbd5e1]';
                    const dockBottom = floatingOffsets.dockBubbleBottom;
                    const bubbleBottomOffset =
                      floatingOffsets.dockPanicBottom && hud.npcPanicIndicator
                        ? cornerBottomPx + 84
                        : cornerBottomPx;
                    return (
                      <div
                        key={`${b.npcId}-${b.text}`}
                        data-testid="npc-speech-bubble"
                        className={`fixed z-20 pointer-events-none ui-panel-swap ${
                          isTouchDevice
                            ? isCompactLandscape
                              ? 'max-w-[220px]'
                              : 'max-w-[205px]'
                            : 'max-w-[270px]'
                        } ${!dockBottom ? '-translate-x-1/2 -translate-y-full' : ''}`}
                        style={
                          !dockBottom
                            ? {
                                left: `clamp(${isTouchDevice ? 112 : 124}px, ${b.screenX * 100}%, calc(100vw - ${isTouchDevice ? 112 : 124}px))`,
                                top: `clamp(${bubbleTopMin}px, calc(${floatingOffsets.bubbleAnchorY * 100}% - ${floatingOffsets.bubbleLiftPx}px), calc(100vh - ${bubbleTopMax}px))`,
                              }
                            : {
                                left: '12px',
                                bottom: `${bubbleBottomOffset}px`,
                              }
                        }
                      >
                        <div className={`rounded-xl border px-2.5 py-1.5 sm:py-2 shadow-xl ${emotionStyle}`}>
                          <div className="flex items-center justify-between gap-2 mb-0.5">
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-white truncate">
                              <MessageCircle className="w-3 h-3 shrink-0 opacity-85" />
                              {b.speaker}
                            </span>
                            <span
                              className={`text-[8.5px] sm:text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded shrink-0 ${badgeStyle}`}
                            >
                              {getNpcEmotionLabel(b.emotion)}
                            </span>
                          </div>
                          <p className="text-[10.5px] sm:text-[11px] leading-snug font-medium line-clamp-2">
                            &ldquo;{b.text}&rdquo;
                          </p>
                        </div>
                      </div>
                    );
                  })()}

                {/* Interactive NPC Panic Indicator with quick calm trigger */}
                {hud.npcPanicIndicator &&
                  !hud.workSession.active &&
                  !touchHidden &&
                  (() => {
                    const p = hud.npcPanicIndicator;
                    const isHighPanic = p.tier === 'panic';
                    const accentBorder = isHighPanic
                      ? alertPalette.dangerBorder
                      : alertPalette.warnBorder;
                    const accentBar = isHighPanic
                      ? alertPalette.seismoDangerStroke
                      : alertPalette.seismoWarnStroke;
                    const accentText = isHighPanic
                      ? alertPalette.seismoDangerCore
                      : alertPalette.seismoWarnCore;
                    const placeBottom = floatingOffsets.dockPanicBottom;
                    return (
                      <div
                        data-testid="npc-panic-indicator"
                        className={`fixed z-21 pointer-events-auto ui-panel-swap ${
                          placeBottom ? '' : '-translate-x-1/2 -translate-y-full'
                        }`}
                        style={
                          placeBottom
                            ? {
                                left: '12px',
                                bottom: `${cornerBottomPx}px`,
                              }
                            : {
                                left: `clamp(${isTouchDevice ? 96 : 112}px, ${p.screenX * 100}%, calc(100vw - ${isTouchDevice ? 96 : 112}px))`,
                                top: `clamp(${panicTopMin}px, calc(${floatingOffsets.panicAnchorY * 100}% - ${floatingOffsets.panicLiftPx}px), calc(100vh - ${panicTopMax}px))`,
                              }
                        }
                      >
                        <div
                          className="rounded-xl border bg-[#0c1a2d]/95 px-2.5 py-1.5 shadow-xl min-w-[172px] max-w-[235px]"
                          style={{ borderColor: accentBorder }}
                        >
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="text-[10px] font-bold text-white truncate">
                              {p.speaker}
                            </span>
                            <span
                              className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded shrink-0"
                              style={{
                                backgroundColor: `${accentBar}26`,
                                color: accentText,
                              }}
                            >
                              {getNpcPanicLabel(p.tier)} {p.level}%
                            </span>
                          </div>
                          <div className="k3-recess w-full h-1.5 rounded-full overflow-hidden mb-1.5">
                            <div
                              className="h-full transition-all duration-150"
                              style={{
                                width: `${Math.max(8, Math.min(100, p.level))}%`,
                                backgroundColor: accentBar,
                              }}
                            />
                          </div>
                          {p.canCalm && (
                            <button
                              type="button"
                              data-testid="calm-npc-btn"
                              onClick={() =>
                                window.dispatchEvent(
                                  new CustomEvent('sgk-calm-npc', { detail: { npcId: p.npcId } }),
                                )
                              }
                              className="w-full py-1 px-2 rounded-lg text-[10px] font-bold bg-[#0ea5e9]/25 hover:bg-[#0ea5e9]/40 border border-[#38bdf8]/60 text-[#e0f2fe] flex items-center justify-center gap-1 cursor-pointer"
                            >
                              <HeartPulse className="w-3 h-3 shrink-0" />
                              <span>{isTouchDevice ? 'Tenangkan' : 'Tenangkan [Q]'}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })()}
              </>
            );
          })()}

          {/* Educational Zone Micro-Lesson Toast & Medkit Toast now render inside unified non-overlapping top/center stacks below */}

          {/* 3D Projected Waypoint Marker */}
          {!briefingOpen &&
            hud.waypointScreen &&
            hud.waypointScreen.visible &&
            (!isTouchDevice || !(hud.houseBagPrep?.active && houseBagOpen)) && (
            <div
              data-testid="waypoint-indicator"
              className="fixed -translate-x-1/2 -translate-y-1/2 z-10 pointer-events-none"
              style={{
                left: isTouchDevice
                  ? `clamp(108px, ${hud.waypointScreen.x * 100}%, calc(100vw - 108px))`
                  : `clamp(112px, ${hud.waypointScreen.x * 100}%, calc(100vw - 112px))`,
                top: isTouchDevice
                  ? `clamp(${
                      (subtitle.active || hud.elevatorWarningActive || hud.zoneLesson
                        ? objectiveOpen
                          ? 288
                          : 178
                        : objectiveOpen
                          ? 218
                          : 112) +
                      (!isCompactLandscape && !hud.workSession.active && hud.compassMarkers.length > 0 ? 58 : 0) +
                      (hud.houseBagPrep?.active ? 56 : 0)
                    }px, ${hud.waypointScreen.y * 100}%, calc(100vh - ${isCompactLandscape ? 120 : 230}px))`
                  : `clamp(118px, ${hud.waypointScreen.y * 100}%, calc(100vh - 190px))`,
              }}
            >
              <div
                className={`px-2 py-1 rounded border text-[11px] font-semibold flex items-center gap-1.5 whitespace-nowrap shadow ${
                  isTouchDevice ? 'max-w-[200px]' : 'max-w-[320px]'
                } ${
                  hud.waypointScreen.kind === 'shelter' || hud.waypointScreen.kind === 'exit'
                    ? colorblindMode
                      ? 'bg-[#16263c]/92 border-[#F0E442] text-[#F0E442]'
                      : 'bg-[#16263c]/92 border-[#00c462] text-[#7ef0b3]'
                    : hud.waypointScreen.kind === 'npc'
                      ? colorblindMode
                        ? 'bg-[#16263c]/92 border-[#56B4E9] text-[#a5dcff]'
                        : 'bg-[#16263c]/92 border-[#38bdf8] text-[#9ad0ff]'
                      : colorblindMode
                        ? 'bg-[#16263c]/92 border-[#E69F00] text-[#ffd27a]'
                        : 'bg-[#16263c]/92 border-[#F5A623] text-[#f59e0b]'
                } ${hud.waypointScreen.onScreen ? 'border-solid' : 'border-dashed opacity-90'}`}
              >
                {!hud.waypointScreen.onScreen && hud.waypointScreen.relativeAngleDeg !== undefined && (
                  <ArrowUp
                    className="w-3 h-3 shrink-0"
                    style={{ transform: `rotate(${hud.waypointScreen.relativeAngleDeg}deg)` }}
                    aria-hidden="true"
                  />
                )}
                {hud.waypointScreen.kind === 'shelter' ? (
                  <Shield className="w-3 h-3 shrink-0" />
                ) : hud.waypointScreen.kind === 'npc' ? (
                  <Users className="w-3 h-3 shrink-0" />
                ) : hud.waypointScreen.kind === 'exit' ? (
                  <Navigation className="w-3 h-3 shrink-0" />
                ) : (
                  <Wrench className="w-3 h-3 shrink-0" />
                )}
                <span className="text-[#FFFFFF] truncate min-w-0">
                  {isTouchDevice ? cleanTouchControlText(hud.waypointScreen.label) : hud.waypointScreen.label}
                </span>
                <span className="font-mono-num shrink-0">{hud.waypointScreen.distance}m</span>
              </div>
            </div>
          )}

          {/* Medkit Heal Notification rendered inside unified top/center stack to prevent overlap */}

          {isTouchDevice && !briefingOpen && (
            <div
              data-look-zone="true"
              onPointerDown={handleLookStart}
              onPointerMove={handleLookMove}
              onPointerUp={handleLookEnd}
              onPointerCancel={handleLookEnd}
              onLostPointerCapture={handleLookEnd}
              onContextMenu={(e) => e.preventDefault()}
              className="fixed inset-0 z-10 pointer-events-auto touch-none select-none"
              aria-label="Area geser kamera"
            />
          )}

          {/* Top Bar Wrapper */}
          <div
            className={`relative z-20 flex flex-col pointer-events-none ${
              isTouchDevice && isCompactLandscape
                ? 'gap-1 px-2.5 pt-1.5 pb-0'
                : 'gap-1.5 p-2.5 sm:p-4 md:p-5'
            }`}
          >
            {isTouchDevice ? (
              <>
                {/* Mobile Portrait & Landscape: Single-Row Tactile 3D Top Bar */}
                <div
                  data-testid="mobile-top-bar"
                  data-colorblind-mode={colorblindMode ? 'true' : 'false'}
                  data-emergency-level={
                    emergencyStatus.isHealthCritical || emergencyStatus.seismicLevel === 'danger'
                      ? 'danger'
                      : emergencyStatus.isFocusCritical || emergencyStatus.seismicLevel === 'warning'
                        ? 'warning'
                        : 'normal'
                  }
                  className={`${
                    isCompactLandscape ? 'h-9' : 'h-11'
                  } k3-panel k3-seismo-panel rounded-lg px-2.5 flex items-center justify-between gap-2 pointer-events-auto ${
                    emergencyStatus.isHealthCritical || emergencyStatus.seismicLevel === 'danger'
                      ? colorblindMode
                        ? 'k3-cb-seismo-danger'
                        : 'k3-seismo-danger'
                      : emergencyStatus.isFocusCritical || emergencyStatus.seismicLevel === 'warning'
                        ? colorblindMode
                          ? 'k3-cb-seismo-warning'
                          : 'k3-seismo-warning'
                        : ''
                  }`}
                >
                  <div className="relative z-10 flex items-center gap-1.5 sm:gap-2 min-w-0">
                    <span className={`font-mono-num text-xs ${hudLayout.isTabletTouch ? 'sm:text-sm' : ''} font-extrabold leading-none shrink-0 transition-colors duration-200 ${magColor}`}>
                      M {hud.magnitude.toFixed(1)}
                    </span>
                    {hudLayout.showSeismoBadgeOnTouch && emergencyStatus.seismoBadgeLabel && (
                      <span
                        data-testid="mobile-seismo-badge"
                        className={`k3-badge-enter text-[8.5px] ${hudLayout.isTabletTouch ? 'text-[9.5px] px-1.5' : 'px-1'} font-extrabold tracking-wider py-px rounded border shrink-0 ${
                          emergencyStatus.seismicLevel === 'danger'
                            ? colorblindMode
                              ? 'bg-[#d55e00]/32 border-[#fdba74]/75 text-[#ffedd5]'
                              : 'bg-[#dc2626]/28 border-[#f87171]/60 text-[#fecaca]'
                            : colorblindMode
                              ? 'bg-[#ca8a04]/30 border-[#f0e442]/75 text-[#fefce8]'
                              : 'bg-[#d97706]/26 border-[#fbbf24]/55 text-[#fde68a]'
                        }`}
                      >
                        {emergencyStatus.seismoBadgeLabel}
                      </span>
                    )}
                    <div className="k3-recess rounded px-1 py-0.5 shrink-0">
                      <canvas
                        ref={seismoCanvasRef}
                        width={72}
                        height={18}
                        className={`${hudLayout.isTabletTouch ? 'w-[54px] h-[14px]' : 'w-[36px] h-[12px]'} block`}
                        aria-label="Grafik seismograf"
                      />
                    </div>
                    <span
                      className={`text-[10px] ${hudLayout.isTabletTouch ? 'sm:text-[11px]' : ''} font-semibold truncate transition-colors duration-200 ${
                        emergencyStatus.isCountdownUrgent
                          ? colorblindMode
                            ? 'text-[#fdba74]'
                            : 'text-[#ff8e86]'
                          : hud.phase === 'p_wave'
                            ? colorblindMode
                              ? 'text-[#f0e442]'
                              : 'text-[#f59e0b]'
                            : hud.evacuationOpen
                              ? colorblindMode
                                ? 'text-[#7dd3fc]'
                                : 'text-[#7ef0b3]'
                              : 'text-[#E2E8F0]'
                      }`}
                    >
                      {hud.timeRemaining !== null
                        ? `${formatTimeMMSS(hud.timeRemaining)}`
                        : hud.phaseLabel}{' '}
                      ·{' '}
                      {hud.evacuationOpen
                        ? `${hud.distanceToAssembly}m`
                        : `${Math.round(hud.progress * 100)}%`}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                    <button
                      type="button"
                      tabIndex={-1}
                      data-testid="camera-toggle"
                      onClick={(e) => {
                        e.currentTarget.blur();
                        if (isTsunamiMode && onToggleTsunamiSeaView) {
                          onToggleTsunamiSeaView();
                        } else {
                          onToggleCameraMode();
                        }
                      }}
                      aria-label={
                        isTsunamiMode
                          ? hud.tsunamiTelemetry?.lookingAtSea
                            ? 'Hadap kembali ke arah bukit aman'
                            : 'Lihat arah laut dan gelombang'
                          : cameraMode === 'third'
                            ? 'Ubah ke kamera First-Person'
                            : 'Ubah ke kamera Third-Person'
                      }
                      title={
                        isTsunamiMode
                          ? hud.tsunamiTelemetry?.lookingAtSea
                            ? 'Hadap Bukit'
                            : 'Lihat Laut'
                          : cameraMode === 'first'
                            ? 'Kamera 1P'
                            : 'Kamera 3P'
                      }
                      className={`k3-btn k3-btn-slate ${hudLayout.utilityBtnSizeClass} flex items-center justify-center rounded-md cursor-pointer`}
                    >
                      {isTsunamiMode ? (
                        hud.tsunamiTelemetry?.lookingAtSea ? (
                          <Mountain className="w-3.5 h-3.5 text-[#6ee7b7]" />
                        ) : (
                          <Waves className="w-3.5 h-3.5 text-[#38bdf8]" />
                        )
                      ) : cameraMode === 'first' ? (
                        <Eye className="w-3.5 h-3.5 text-[#6ee7b7]" />
                      ) : (
                        <User className="w-3.5 h-3.5 text-[#f59e0b]" />
                      )}
                    </button>
                    {isTsunamiMode && (
                      <button
                        type="button"
                        tabIndex={-1}
                        data-testid="tsunami-pov-toggle"
                        onClick={(e) => {
                          e.currentTarget.blur();
                          onToggleCameraMode();
                        }}
                        aria-label={
                          cameraMode === 'third'
                            ? 'Ubah ke kamera First-Person'
                            : 'Ubah ke kamera Third-Person'
                        }
                        title={cameraMode === 'first' ? 'Kamera 1P' : 'Kamera 3P'}
                        className={`k3-btn k3-btn-slate ${hudLayout.utilityBtnSizeClass} flex items-center justify-center rounded-md cursor-pointer`}
                      >
                        {cameraMode === 'first' ? (
                          <Eye className="w-3.5 h-3.5 text-[#6ee7b7]" />
                        ) : (
                          <User className="w-3.5 h-3.5 text-[#f59e0b]" />
                        )}
                      </button>
                    )}
                    <button
                      type="button"
                      tabIndex={-1}
                      data-testid="zoom-out-btn"
                      onClick={(e) => {
                        e.currentTarget.blur();
                        handleZoomStep(0.2);
                      }}
                      aria-label="Perkecil tampilan kamera"
                      title="Zoom Out"
                      className={`k3-btn k3-btn-slate ${hudLayout.utilityBtnSizeClass} flex items-center justify-center rounded-md cursor-pointer`}
                    >
                      <ZoomOut className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      tabIndex={-1}
                      data-testid="zoom-in-btn"
                      onClick={(e) => {
                        e.currentTarget.blur();
                        handleZoomStep(-0.2);
                      }}
                      aria-label="Perbesar tampilan kamera"
                      title="Zoom In"
                      className={`k3-btn k3-btn-slate ${hudLayout.utilityBtnSizeClass} flex items-center justify-center rounded-md cursor-pointer`}
                    >
                      <ZoomIn className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onToggleMute();
                      }}
                      aria-label={muted ? 'Nyalakan suara' : 'Bisukan suara'}
                      title={muted ? 'Nyalakan suara' : 'Bisukan suara'}
                      className={`k3-btn k3-btn-slate ${hudLayout.utilityBtnSizeClass} flex items-center justify-center rounded-md cursor-pointer`}
                    >
                      {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onTogglePause();
                      }}
                      aria-label="Jeda permainan"
                      title="Jeda"
                      className={`k3-btn k3-btn-slate ${hudLayout.utilityBtnSizeClass} flex items-center justify-center rounded-md cursor-pointer`}
                    >
                      <Pause className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Responsive Touch Secondary Header: 2-column on Tablet, stacked compact strips on Phone */}
                {!briefingOpen && (
                  <div
                    className={`flex ${
                      hudLayout.isTabletTouch
                        ? 'flex-row items-start justify-between gap-2.5'
                        : 'flex-col gap-1.5'
                    }`}
                  >
                    {/* Collapsed-by-Default Objective Accordion */}
                    <div
                      data-testid="objective-list"
                      className={`${
                        hudLayout.isTabletTouch ? 'w-full max-w-[300px]' : 'w-full'
                      } k3-panel k3-hud-surface rounded-lg pointer-events-auto`}
                    >
                      <button
                        type="button"
                        tabIndex={-1}
                        aria-expanded={objectiveOpen}
                        onClick={(e) => {
                          e.currentTarget.blur();
                          setObjectiveOpen((v) => !v);
                        }}
                        className="w-full px-2.5 py-1.5 flex items-center justify-between gap-1.5 text-left text-[10.5px] sm:text-[11px] font-semibold text-[#FFFFFF] cursor-pointer"
                      >
                        <span className="truncate">
                          {objectiveOpen
                            ? `${activeLocationLabel} · Objektif · ${
                                challengeMode === 'house'
                                  ? 'Keluarga'
                                  : challengeMode === 'tsunami'
                                    ? 'Warga'
                                    : isStudentMode
                                      ? 'Teman'
                                      : 'Rekan'
                              } ${hud.npcsSaved}/${hud.npcsTotal}`
                            : `${activeLocationLabel} · ${cleanTouchControlText(activeObjectiveStep?.label ?? 'Evakuasi')} · ${hud.npcsSaved}/${hud.npcsTotal}`}
                        </span>
                        <ChevronDown
                          className={`w-3.5 h-3.5 text-[#E2E8F0] shrink-0 transition-transform duration-200 ${
                            objectiveOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                      {objectiveOpen && (
                        <div className="px-2.5 pb-2 pt-1 border-t border-slate-400/20 flex flex-col gap-1 k3-drawer-body">
                          {hud.objectiveSteps.map((step) => (
                            <div
                              key={step.id}
                              className={`flex items-start gap-1.5 text-[11px] leading-tight transition-colors duration-200 ${
                                step.status === 'done'
                                  ? 'text-[#86efac]/95 line-through decoration-[#22c55e]/75'
                                  : step.status === 'active'
                                    ? 'text-[#FFFFFF] font-semibold'
                                    : 'text-[#E2E8F0]/65'
                              }`}
                            >
                              {step.status === 'done' ? (
                                <Check className="w-3 h-3 text-[#00c462] shrink-0 mt-0.5" />
                              ) : (
                                <span
                                  className={`w-2 h-2 rounded-sm shrink-0 mt-1 transition-colors duration-200 ${
                                    step.status === 'active' ? 'bg-[#F5A623]' : 'bg-[#E2E8F0]/40'
                                  }`}
                                />
                              )}
                              <span>{cleanTouchControlText(step.label)}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Touch Mini Compass Bar (hidden on ultra-short landscape screens to keep center clear) */}
                    {!isCompactLandscape &&
                      !hud.workSession.active &&
                      hud.compassMarkers.length > 0 && (
                      <div className={hudLayout.isTabletTouch ? 'w-full max-w-[330px] shrink-0' : 'w-full'}>
                        <MiniCompassBar
                          headingDeg={hud.compassHeadingDeg}
                          markers={hud.compassMarkers}
                          compact
                        />
                      </div>
                    )}
                  </div>
                )}

                {!briefingOpen &&
                  !hud.workSession.active &&
                  !hud.evacuationOpen &&
                  !hud.houseBagPrep?.active &&
                  challengeMode !== 'house' &&
                  challengeMode !== 'tsunami' &&
                  hud.hazardsSpotTotal > 0 && (
                  <div
                    data-testid="prequake-spot-badge"
                    className={`k3-panel k3-hud-enter-top rounded-md px-2 py-0.5 flex items-center justify-between gap-2 text-[10px] font-semibold text-[#fef08a] pointer-events-none ${
                      hudLayout.isTabletTouch ? 'max-w-[300px]' : ''
                    }`}
                  >
                    <span className="truncate">
                      Cek Kondisi Ruang (Tahan Aksi)
                      {hud.phase === 'calm'
                        ? ` · ${Math.max(0, Math.ceil(CALM_PHASE_DURATION - hud.elapsed))}d`
                        : ''}
                    </span>
                    <span className="font-mono-num font-bold shrink-0 ml-1">
                      {hud.hazardsSpotted}/{hud.hazardsSpotTotal}
                    </span>
                  </div>
                )}

                {/* Touch Single-Slot Alert (prevents stacked banners from covering playfield) */}
                {hud.elevatorWarningActive ? (
                  <div
                    className={`border border-white/40 rounded px-2.5 py-1 text-center w-full md:max-w-[440px] md:self-center pointer-events-none k3-hud-enter-top k3-alert-beacon ${
                      colorblindMode ? 'k3-cb-alert-danger' : 'k3-alert-beacon-danger'
                    }`}
                    style={{ backgroundColor: alertPalette.dangerBannerBg }}
                  >
                    <div className="relative z-10 flex items-center justify-center gap-1 text-[10.5px] font-bold text-[#FFFFFF]">
                      <AlertTriangle className="w-3 h-3 shrink-0" />
                      Jangan gunakan lift! Lewat tangga darurat!
                    </div>
                  </div>
                ) : aftershockWarn ? (
                  <div
                    data-testid="aftershock-warning-banner"
                    role="alert"
                    aria-live="assertive"
                    className="k3-panel rounded-lg px-2.5 py-1.5 w-full md:max-w-[440px] md:self-center pointer-events-none k3-hud-enter-top border"
                    style={{
                      borderColor: aftershockCoverReady
                        ? alertPalette.safeBorder
                        : alertPalette.warnBorder,
                    }}
                  >
                    <div className="flex items-center justify-between gap-2 text-[10.5px] font-bold">
                      <span
                        className="inline-flex items-center gap-1 truncate"
                        style={{
                          color: aftershockCoverReady
                            ? alertPalette.safeBorder
                            : alertPalette.seismoWarnCore,
                        }}
                      >
                        <ShieldAlert className="w-3.5 h-3.5 shrink-0 animate-pulse" />
                        <span>Susulan ~M {aftershockWarn.expectedMagnitude.toFixed(1)}</span>
                      </span>
                      <span className="font-mono-num text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-[#0a1628]/85 text-white shrink-0">
                        {aftershockWarn.secondsLeft.toFixed(1)} dtk
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-0.5 text-[10px] font-semibold">
                      <span
                        className={
                          aftershockCoverReady
                            ? colorblindMode
                              ? 'text-[#bae6fd]'
                              : 'text-[#a7f3d0]'
                            : 'text-[#fef3c7]'
                        }
                      >
                        {aftershockActionHint}
                      </span>
                      {aftershockCoverReady && (
                        <Check
                          className={`w-3.5 h-3.5 shrink-0 ${
                            colorblindMode ? 'text-[#56b4e9]' : 'text-[#34d399]'
                          }`}
                        />
                      )}
                    </div>
                    <div className="k3-recess w-full h-1 rounded-full overflow-hidden mt-1">
                      <div
                        className="h-full w-full origin-left k3-gauge-fill-fast"
                        style={{
                          backgroundColor: aftershockCoverReady
                            ? alertPalette.safeBorder
                            : alertPalette.seismoWarnStroke,
                          transform: `scaleX(${Math.max(0, Math.min(1, 1 - aftershockWarn.progress))})`,
                        }}
                      />
                    </div>
                  </div>
                ) : subtitle.active ? (
                  <div
                    key={`${subtitle.tone}-${subtitle.channel}`}
                    className={`k3-panel k3-alert-beacon k3-hud-enter-top rounded-lg px-2 py-1 w-full md:max-w-[460px] md:self-center pointer-events-none ${
                      subtitle.tone === 'danger'
                        ? colorblindMode
                          ? 'k3-cb-alert-danger'
                          : 'k3-alert-beacon-danger'
                        : ''
                    }`}
                    style={{
                      borderColor:
                        subtitle.tone === 'danger'
                          ? alertPalette.dangerBorder
                          : subtitle.tone === 'safe'
                            ? alertPalette.safeBorder
                            : alertPalette.warnBorder,
                    }}
                    role="status"
                    aria-live="polite"
                  >
                    <div className="relative z-10 text-[10px] sm:text-[11px] leading-tight line-clamp-2">
                      <span
                        className="inline-flex items-center gap-0.5 font-bold tracking-wide px-1 py-px rounded mr-1"
                        style={{
                          backgroundColor:
                            subtitle.tone === 'danger'
                              ? 'rgba(239,68,68,0.25)'
                              : subtitle.tone === 'safe'
                                ? 'rgba(16,185,129,0.24)'
                                : 'rgba(245,158,11,0.22)',
                          color:
                            subtitle.tone === 'danger'
                              ? '#fca5a5'
                              : subtitle.tone === 'safe'
                                ? '#6ee7b7'
                                : '#fbbf24',
                        }}
                      >
                        {subtitle.channel !== 'home' && <Radio className="w-2.5 h-2.5 shrink-0 k3-radio-pulse" />}
                        {subtitle.tone === 'danger' ? 'BAHAYA' : subtitle.tone === 'safe' ? 'AMAN' : 'SIAGA'}
                      </span>
                      <span className="text-[#FFFFFF]">{cleanTouchControlText(subtitle.text)}</span>
                    </div>
                  </div>
                ) : !briefingOpen && medkitVisible ? (
                  <div
                    key={`med-toast-${hud.medkitHealedAt}`}
                    data-testid="medkit-heal-toast"
                    className={`self-center max-w-[340px] bg-[#16263c]/95 border rounded-lg px-3 pt-1.5 pb-1.5 flex flex-col gap-1 pointer-events-none whitespace-nowrap k3-hud-surface overflow-hidden ${
                      medkitExiting ? 'k3-medkit-toast-exit' : 'k3-hud-enter-top'
                    }`}
                    style={{
                      borderColor: colorblindMode ? '#56b4e9' : '#10b981',
                      color: colorblindMode ? '#bae6fd' : '#6ee7b7',
                    }}
                  >
                    <div className="flex items-center gap-1.5 text-[11px] font-bold">
                      <HeartPulse className="w-3.5 h-3.5 shrink-0 animate-pulse" />
                      <span>
                        {challengeMode === 'house' || challengeMode === 'tsunami'
                          ? '+25 HP · Luka Dibalut Rapi'
                          : '+30 HP · Luka Dibalut & Tenang'}
                      </span>
                    </div>
                    <div className="w-full h-1 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full w-full k3-medkit-drain"
                        style={{
                          backgroundColor: colorblindMode ? '#56b4e9' : '#34d399',
                        }}
                      />
                    </div>
                  </div>
                ) : !briefingOpen &&
                  hud.zoneLesson &&
                  (!objectiveOpen || hudLayout.isTabletTouch) &&
                  !(hud.houseBagPrep?.active && houseBagOpen) ? (
                  <div
                    data-testid="zone-lesson-toast"
                    className="self-center max-w-[350px] md:max-w-[420px] w-full pointer-events-none ui-panel-swap"
                  >
                    <div className="k3-panel rounded-xl border border-[#10b981]/50 px-3 py-1.5 flex items-start gap-2 shadow-lg">
                      <BookOpen className="w-3.5 h-3.5 text-[#6ee7b7] shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-[#6ee7b7] leading-tight truncate">
                          {hud.zoneLesson.title}
                        </div>
                        <p className="text-[10.5px] text-[#E2E8F0] leading-snug line-clamp-2 mt-0.5">
                          {hud.zoneLesson.lesson}
                        </p>
                      </div>
                    </div>
                  </div>
                ) : null}

                {/* Mobile & Tablet Mode Rumah: Collapsible Tas Siaga Tray stacked cleanly inside top column */}
                {hud.houseBagPrep?.active && (
                  <div
                    data-testid="house-bag-prep-panel"
                    className={`w-full md:max-w-[390px] pointer-events-auto k3-panel-amber !bg-[#142235]/96 rounded-xl shadow-xl ui-panel-swap ${
                      houseBagOpen
                        ? isCompactLandscape
                          ? 'p-2 max-h-[calc(100dvh-190px)] overflow-y-auto'
                          : 'p-2 max-h-[calc(100dvh-320px)] overflow-y-auto'
                        : 'px-2.5 py-1.5'
                    }`}
                  >
                    {!houseBagOpen ? (
                      <div className="flex items-center justify-between gap-1.5">
                        <button
                          type="button"
                          data-testid="house-bag-toggle"
                          onClick={() => setHouseBagOpen(true)}
                          className="flex items-center gap-1.5 min-w-0 text-left cursor-pointer"
                        >
                          <Package className="w-3.5 h-3.5 text-[#f59e0b] shrink-0" />
                          <span className="text-[10.5px] font-bold text-[#f59e0b] whitespace-nowrap">
                            Tas {hud.houseBagPrep.packedIds.length}/{hud.houseBagPrep.maxSlots}
                          </span>
                          <span className="text-[10px] font-mono-num text-[#6ee7b7] whitespace-nowrap">
                            Utama {hud.houseBagPrep.essentialCount}/6
                          </span>
                          <span className="text-[9.5px] font-mono-num text-[#cbd5e1] hidden xs:inline whitespace-nowrap">
                            · {hud.houseBagPrep.totalWeightKg} kg
                          </span>
                          <ChevronDown className="w-3.5 h-3.5 text-[#f59e0b] shrink-0" />
                        </button>
                        <div className="flex items-center gap-1 shrink-0">
                          {hud.contextualPrompt?.eligible && (
                            <button
                              type="button"
                              onClick={() => onHouseInteractPrep?.()}
                              aria-label={
                                hud.houseBagPrep.carriedItemId && hud.houseBagPrep.nearBagDrop
                                  ? 'Masukkan ke tas siaga'
                                  : 'Ambil barang'
                              }
                              title={
                                hud.houseBagPrep.carriedItemId && hud.houseBagPrep.nearBagDrop
                                  ? 'Masukkan Tas'
                                  : 'Ambil Barang'
                              }
                              className="k3-btn k3-btn-blue w-7 h-7 flex items-center justify-center rounded-md cursor-pointer"
                            >
                              <Package className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            data-testid="house-finish-prep"
                            onClick={() => onHouseFinishPrep?.()}
                            aria-label={
                              hud.houseBagPrep.packedIds.length >= hud.houseBagPrep.maxSlots
                                ? 'Siap dan mulai gempa'
                                : 'Selesai persiapan awal'
                            }
                            title={
                              hud.houseBagPrep.packedIds.length >= hud.houseBagPrep.maxSlots
                                ? 'Mulai Gempa'
                                : 'Selesai Awal'
                            }
                            className={`k3-btn w-7 h-7 flex items-center justify-center rounded-md cursor-pointer ${
                              hud.houseBagPrep.packedIds.length >= hud.houseBagPrep.maxSlots
                                ? 'k3-btn-green'
                                : 'k3-btn-amber'
                            }`}
                          >
                            {hud.houseBagPrep.packedIds.length >= hud.houseBagPrep.maxSlots ? (
                              <Play className="w-3.5 h-3.5 fill-current" />
                            ) : (
                              <Check className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <span className="text-[10px] font-bold text-[#f59e0b] uppercase tracking-wider flex items-center gap-1">
                            <Package className="w-3.5 h-3.5 shrink-0" />
                            Tas Siaga {hud.houseBagPrep.packedIds.length}/{hud.houseBagPrep.maxSlots}
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="text-[9.5px] font-mono-num font-bold text-[#6ee7b7]">
                              Utama {hud.houseBagPrep.essentialCount}/6
                            </span>
                            <span className="text-[10px] font-mono-num text-[#E2E8F0]">
                              {hud.houseBagPrep.totalWeightKg} kg
                            </span>
                            <button
                              type="button"
                              data-testid="house-bag-collapse"
                              aria-label="Tutup panel tas siaga"
                              title="Tutup panel"
                              onClick={() => setHouseBagOpen(false)}
                              className="k3-btn k3-btn-slate p-0.5 rounded cursor-pointer"
                            >
                              <ChevronUp className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {hud.houseBagPrep.carriedItemId && (() => {
                          const carried = getEmergencyBagItem(hud.houseBagPrep.carriedItemId!);
                          if (!carried) return null;
                          return (
                            <div className="mb-1.5 px-2 py-1.5 rounded-lg bg-slate-600/25 border border-[#38bdf8]/60 flex items-center justify-between gap-1.5">
                              <div className="min-w-0">
                                <div className="text-[9px] font-bold uppercase text-[#cbd5e1] leading-tight">
                                  Sedang Dibawa
                                </div>
                                <div className="text-[10.5px] font-semibold text-white truncate">
                                  {carried.label}
                                </div>
                              </div>
                              <button
                                type="button"
                                data-testid="house-drop-carried"
                                onClick={() => onHouseDropItem?.()}
                                aria-label="Lepas barang"
                                title="Lepas barang"
                                className="k3-btn k3-btn-slate w-7 h-7 flex items-center justify-center rounded shrink-0 cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          );
                        })()}

                        <div className="grid grid-cols-3 gap-1 mb-1.5">
                          {(() => {
                            const bagPrep = hud.houseBagPrep;
                            if (!bagPrep) return null;
                            return Array.from({ length: bagPrep.maxSlots }).map((_, idx) => {
                              const id = bagPrep.packedIds[idx];
                              const def = id ? getEmergencyBagItem(id) : undefined;
                              return def ? (
                                <button
                                  key={`${id}-${idx}`}
                                  type="button"
                                  title={`Keluarkan ${def.label}`}
                                  onClick={() => onHouseRemoveBagItem?.(def.id)}
                                  className="k3-btn k3-btn-blue px-1.5 py-1 rounded text-[9.5px] font-semibold flex items-center justify-between gap-1 min-w-0 cursor-pointer"
                                >
                                  <span className="truncate">{def.label.split(' ')[0]}</span>
                                  <X className="w-2.5 h-2.5 shrink-0 opacity-80" />
                                </button>
                              ) : (
                                <div
                                  key={`slot-${idx}`}
                                  className="k3-recess px-1.5 py-1 rounded text-[9.5px] text-[#94a3b8] text-center border border-dashed border-white/15"
                                >
                                  Slot {idx + 1}
                                </div>
                              );
                            });
                          })()}
                        </div>

                        <div className="flex gap-1.5">
                          {hud.contextualPrompt?.eligible && (
                            <button
                              type="button"
                              onClick={() => onHouseInteractPrep?.()}
                              aria-label={
                                hud.houseBagPrep.carriedItemId && hud.houseBagPrep.nearBagDrop
                                  ? 'Masukkan ke tas siaga'
                                  : 'Ambil barang'
                              }
                              title={
                                hud.houseBagPrep.carriedItemId && hud.houseBagPrep.nearBagDrop
                                  ? 'Masukkan Tas'
                                  : 'Ambil Barang'
                              }
                              className="k3-btn k3-btn-blue w-9 h-8 flex items-center justify-center rounded-lg shrink-0 cursor-pointer"
                            >
                              <Package className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            data-testid="house-finish-prep"
                            onClick={() => onHouseFinishPrep?.()}
                            className={`k3-btn flex-1 py-1.5 px-2 rounded-lg text-[10.5px] font-bold cursor-pointer ${
                              hud.houseBagPrep.packedIds.length >= hud.houseBagPrep.maxSlots
                                ? 'k3-btn-green'
                                : 'k3-btn-amber'
                            }`}
                          >
                            {hud.houseBagPrep.packedIds.length >= hud.houseBagPrep.maxSlots
                              ? 'Siap · Mulai Gempa'
                              : 'Selesai Awal'}
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </>
            ) : (
              /* Desktop Header Layout */
              <div className="flex items-start justify-between gap-2">
                <div className="flex flex-col gap-1.5 shrink-0">
                  {/* Top-left Tactile 3D Seismograph Panel */}
                  <div
                    data-testid="seismograph-panel"
                    data-colorblind-mode={colorblindMode ? 'true' : 'false'}
                    data-emergency-level={emergencyStatus.seismicLevel}
                    className={`k3-panel k3-seismo-panel rounded-xl px-3.5 py-2.5 min-w-[208px] ${
                      emergencyStatus.seismicLevel === 'danger'
                        ? colorblindMode
                          ? 'k3-cb-seismo-danger'
                          : 'k3-seismo-danger'
                        : emergencyStatus.seismicLevel === 'warning'
                          ? colorblindMode
                            ? 'k3-cb-seismo-warning'
                            : 'k3-seismo-warning'
                          : ''
                    }`}
                  >
                      <div className="relative z-10 flex items-baseline justify-between gap-3 mb-1.5">
                        <div className="flex items-center gap-1.5">
                          <div className={`font-mono-num text-2xl font-extrabold leading-none transition-colors duration-200 ${magColor}`}>
                            M {hud.magnitude.toFixed(1)}
                          </div>
                          {emergencyStatus.seismoBadgeLabel && (
                            <span
                              key={emergencyStatus.seismoBadgeLabel}
                              className={`k3-badge-enter text-[9px] font-extrabold tracking-wider px-1.5 py-0.5 rounded border ${
                                emergencyStatus.seismicLevel === 'danger'
                                  ? colorblindMode
                                    ? 'bg-[#d55e00]/32 border-[#fdba74]/75 text-[#ffedd5]'
                                    : 'bg-[#dc2626]/28 border-[#f87171]/60 text-[#fecaca]'
                                  : colorblindMode
                                    ? 'bg-[#ca8a04]/30 border-[#f0e442]/75 text-[#fefce8]'
                                    : 'bg-[#d97706]/26 border-[#fbbf24]/55 text-[#fde68a]'
                              }`}
                            >
                              {emergencyStatus.seismoBadgeLabel}
                            </span>
                          )}
                        </div>
                        <div
                          className={`text-xs font-mono-num font-bold transition-colors duration-200 ${
                            emergencyStatus.isCountdownUrgent
                              ? colorblindMode
                                ? 'text-[#fdba74]'
                                : 'text-[#ff8e86]'
                              : 'text-[#E2E8F0]'
                          }`}
                        >
                          {hud.timeRemaining !== null
                            ? `⏱ ${formatTimeMMSS(hud.timeRemaining)}`
                            : formatTimeMMSS(hud.elapsed)}
                        </div>
                      </div>
                    <div className="relative z-10 k3-recess rounded-md px-1.5 py-1 mb-1.5">
                      <canvas
                        ref={seismoCanvasRef}
                        width={176}
                        height={28}
                        className="w-[176px] h-[28px] block"
                        aria-label="Grafik seismograf"
                      />
                    </div>
                    <div className="relative z-10 text-[11px] font-semibold text-[#FFFFFF] flex items-center justify-between gap-2">
                      <span
                        className={`transition-colors duration-200 ${
                          hud.phase === 'p_wave'
                            ? colorblindMode
                              ? 'text-[#f0e442]'
                              : 'text-[#f59e0b]'
                            : hud.phase === 's_wave'
                              ? 'text-[#FFFFFF]'
                              : hud.evacuationOpen
                                ? colorblindMode
                                  ? 'text-[#7dd3fc]'
                                  : 'text-[#7ef0b3]'
                                : 'text-[#E2E8F0]'
                        }`}
                      >
                        {hud.phaseLabel}
                      </span>
                      <span className="font-mono-num text-[#E2E8F0]">
                        {hud.evacuationOpen
                          ? `${hud.distanceToAssembly}m`
                          : `${Math.round(hud.progress * 100)}%`}
                      </span>
                    </div>
                  </div>

                  {/* Collapsible Per-Floor Active Objective Checklist */}
                  {!briefingOpen && (
                    <div
                      data-testid="objective-list"
                      className="k3-panel k3-hud-surface rounded-lg max-w-[268px] pointer-events-auto"
                    >
                      <button
                        type="button"
                        tabIndex={-1}
                        aria-expanded={objectiveOpen}
                        onClick={(e) => {
                          e.currentTarget.blur();
                          setObjectiveOpen((v) => !v);
                        }}
                        className="w-full px-2.5 py-1.5 flex items-center justify-between gap-2 text-left text-[11px] font-semibold text-[#FFFFFF] hover:bg-[#004c92]/60 transition-colors duration-150 cursor-pointer"
                      >
                        <span className="truncate">
                          {activeLocationLabel} · Tugas ·{' '}
                          {challengeMode === 'house'
                            ? 'Keluarga'
                            : challengeMode === 'tsunami'
                              ? 'Warga'
                              : isStudentMode
                                ? 'Teman'
                                : 'Rekan'}{' '}
                          {hud.npcsSaved}/{hud.npcsTotal}
                        </span>
                        <ChevronDown
                          className={`w-3.5 h-3.5 text-[#E2E8F0] shrink-0 transition-transform duration-200 ${
                            objectiveOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                      {objectiveOpen && (
                        <div className="px-2.5 pb-2 pt-0.5 border-t border-slate-400/20 flex flex-col gap-1 k3-drawer-body">
                          {hud.objectiveSteps.map((step) => (
                            <div
                              key={step.id}
                              className={`flex items-start gap-1.5 text-[11px] leading-tight transition-colors duration-200 ${
                                step.status === 'done'
                                  ? 'text-[#6ee7b7]/80 line-through'
                                  : step.status === 'active'
                                    ? 'text-[#FFFFFF] font-semibold'
                                    : 'text-[#E2E8F0]/65'
                              }`}
                            >
                              {step.status === 'done' ? (
                                <Check className="w-3 h-3 text-[#00c462] shrink-0 mt-0.5" />
                              ) : (
                                <span
                                  className={`w-2 h-2 rounded-sm shrink-0 mt-1 transition-colors duration-200 ${
                                    step.status === 'active'
                                      ? 'bg-[#F5A623]'
                                      : 'bg-[#E2E8F0]/40'
                                  }`}
                                />
                              )}
                              <span>{isTouchDevice ? cleanTouchControlText(step.label) : step.label}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {!briefingOpen &&
                    !hud.workSession.active &&
                    !hud.evacuationOpen &&
                    !hud.houseBagPrep?.active &&
                    challengeMode !== 'house' &&
                    challengeMode !== 'tsunami' &&
                    hud.hazardsSpotTotal > 0 && (
                    <div
                      data-testid="prequake-spot-badge"
                      className="k3-panel k3-hud-enter-top rounded-lg px-2.5 py-1.5 max-w-[268px] flex items-center justify-between gap-2 text-[11px] font-semibold text-[#fef08a] pointer-events-none"
                    >
                      <span className="flex items-center gap-1.5 truncate">
                        <Wrench className="w-3.5 h-3.5 text-[#f59e0b] shrink-0" />
                        <span>
                          {isTouchDevice ? 'Cek Kondisi Ruang (Tahan Aksi)' : 'Cek Kondisi Ruang [F]'}
                          {hud.phase === 'calm'
                            ? ` · ${Math.max(0, Math.ceil(CALM_PHASE_DURATION - hud.elapsed))}d`
                            : ''}
                        </span>
                      </span>
                      <span className="font-mono-num font-bold text-[#FFFFFF] shrink-0">
                        {hud.hazardsSpotted}/{hud.hazardsSpotTotal}
                      </span>
                    </div>
                  )}
                </div>

                {/* Top-right Tactile 3D Utility Controls */}
                <div className="flex flex-col items-end gap-2 pointer-events-auto shrink-0">
                  <div className="flex items-center gap-1.5 sm:gap-2">
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="minimap-toggle"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      setMinimapOpen((v) => !v);
                    }}
                    aria-label={minimapOpen ? 'Sembunyikan peta lantai' : 'Tampilkan peta lantai'}
                    title={minimapOpen ? 'Sembunyikan denah' : 'Tampilkan denah'}
                    className={`k3-btn h-9 w-9 flex items-center justify-center rounded-lg cursor-pointer ${
                      minimapOpen ? 'k3-btn-green' : 'k3-btn-blue'
                    }`}
                  >
                    <MapIcon className="w-4 h-4" />
                  </button>
                  {onToggleColorblindMode && (
                    <button
                      type="button"
                      tabIndex={-1}
                      data-testid="colorblind-toggle"
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onToggleColorblindMode();
                      }}
                      aria-label={
                        colorblindMode
                          ? 'Matikan mode kontras tinggi ramah buta warna'
                          : 'Aktifkan mode kontras tinggi ramah buta warna'
                      }
                      title={colorblindMode ? 'Matikan kontras tinggi' : 'Aktifkan kontras tinggi'}
                      aria-pressed={colorblindMode}
                      className={`k3-btn h-9 w-9 flex items-center justify-center rounded-lg cursor-pointer ${
                        colorblindMode ? 'k3-btn-amber' : 'k3-btn-blue'
                      }`}
                    >
                      <Contrast className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="camera-toggle"
                    disabled={hud.workSession.active}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      if (isTsunamiMode && onToggleTsunamiSeaView) {
                        onToggleTsunamiSeaView();
                      } else {
                        onToggleCameraMode();
                      }
                    }}
                    aria-label={
                      isTsunamiMode
                        ? hud.tsunamiTelemetry?.lookingAtSea
                          ? 'Hadap kembali ke arah bukit aman (B)'
                          : 'Lihat arah laut dan gelombang (B)'
                        : cameraMode === 'third'
                          ? 'Ubah ke kamera First-Person (V)'
                          : 'Ubah ke kamera Third-Person (V)'
                    }
                    title={
                      isTsunamiMode
                        ? hud.tsunamiTelemetry?.lookingAtSea
                          ? 'Hadap Bukit [B]'
                          : 'Lihat Laut [B]'
                        : cameraMode === 'first'
                          ? 'Kamera 1P [V]'
                          : 'Kamera 3P [V]'
                    }
                    className="k3-btn k3-btn-blue w-9 h-9 flex items-center justify-center rounded-lg cursor-pointer"
                  >
                    {isTsunamiMode ? (
                      hud.tsunamiTelemetry?.lookingAtSea ? (
                        <Mountain className="w-4 h-4 text-[#6ee7b7]" />
                      ) : (
                        <Waves className="w-4 h-4 text-[#38bdf8]" />
                      )
                    ) : cameraMode === 'first' ? (
                      <Eye className="w-4 h-4 text-[#6ee7b7]" />
                    ) : (
                      <User className="w-4 h-4 text-[#f59e0b]" />
                    )}
                  </button>
                  {isTsunamiMode && (
                    <button
                      type="button"
                      tabIndex={-1}
                      data-testid="tsunami-pov-toggle"
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onToggleCameraMode();
                      }}
                      aria-label={
                        cameraMode === 'third'
                          ? 'Ubah ke kamera First-Person (V)'
                          : 'Ubah ke kamera Third-Person (V)'
                      }
                      title={cameraMode === 'first' ? 'Kamera 1P [V]' : 'Kamera 3P [V]'}
                      className="k3-btn k3-btn-blue w-9 h-9 flex items-center justify-center rounded-lg cursor-pointer"
                    >
                      {cameraMode === 'first' ? (
                        <Eye className="w-4 h-4 text-[#6ee7b7]" />
                      ) : (
                        <User className="w-4 h-4 text-[#f59e0b]" />
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="zoom-out-btn"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      handleZoomStep(0.18);
                    }}
                    aria-label="Perkecil tampilan kamera (-)"
                    title="Zoom Out (-)"
                    className="k3-btn k3-btn-blue w-9 h-9 flex items-center justify-center rounded-lg cursor-pointer"
                  >
                    <ZoomOut className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="zoom-in-btn"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      handleZoomStep(-0.18);
                    }}
                    aria-label="Perbesar tampilan kamera (+)"
                    title="Zoom In (+)"
                    className="k3-btn k3-btn-blue w-9 h-9 flex items-center justify-center rounded-lg cursor-pointer"
                  >
                    <ZoomIn className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="hints-button"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      setShowHints((v) => !v);
                    }}
                    aria-label="Panduan kontrol"
                    title="Panduan kontrol"
                    className="k3-btn k3-btn-blue w-9 h-9 flex items-center justify-center rounded-lg cursor-pointer"
                  >
                    <HelpCircle className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onToggleMute();
                    }}
                    aria-label={muted ? 'Nyalakan suara' : 'Bisukan suara'}
                    title={muted ? 'Nyalakan suara [M]' : 'Bisukan suara [M]'}
                    className="k3-btn k3-btn-blue w-9 h-9 flex items-center justify-center rounded-lg cursor-pointer"
                  >
                    {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onTogglePause();
                    }}
                    aria-label="Jeda permainan"
                    title="Jeda [P]"
                    className="k3-btn k3-btn-blue w-9 h-9 flex items-center justify-center rounded-lg cursor-pointer"
                  >
                    <Pause className="w-4 h-4" />
                  </button>
                  </div>
                  {/* Compact 2D Floorplan Minimap */}
                  {minimapOpen && hud.minimap && (() => {
                    const mm = hud.minimap;
                    const W = 160;
                    const H = mm.isSchool ? 88 : 104;
                    const spanX = Math.max(1, mm.bounds.maxX - mm.bounds.minX);
                    const spanZ = Math.max(1, mm.bounds.maxZ - mm.bounds.minZ);
                    const mapX = (wx: number) => ((wx - mm.bounds.minX) / spanX) * (W - 12) + 6;
                    const mapY = (wz: number) => ((wz - mm.bounds.minZ) / spanZ) * (H - 12) + 6;
                    const px = mapX(mm.playerX);
                    const py = mapY(mm.playerZ);
                    const deg = (-mm.playerYaw * 180) / Math.PI;
                    const exitFill = colorblindMode ? '#56b4e9' : '#22c55e';
                    const targetFill = colorblindMode ? '#f0e442' : '#f59e0b';
                    const dangerFill = colorblindMode ? '#e69f00' : '#ef4444';
                    const crouchFill = colorblindMode ? '#56b4e9' : '#3b82f6';
                    return (
                      <div
                        data-testid="floorplan-minimap"
                        className="k3-panel k3-hud-enter-right rounded-lg p-1.5 shadow-lg pointer-events-none"
                      >
                        <div className="flex items-center justify-between text-[9px] font-bold text-[#cbd5e1] mb-1 px-0.5">
                          <span className="truncate max-w-[100px]">{mm.floorLabel}</span>
                          <span className={colorblindMode ? 'text-[#f0e442]' : 'text-[#6ee7b7]'}>
                            {colorblindMode ? 'Kontras' : 'Denah'}
                          </span>
                        </div>
                        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="rounded bg-[#06182c]/90 border border-[#3b82f6]/35 block">
                          <defs>
                            <pattern id="cbStripe" width="6" height="6" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
                              <line x1="0" y1="0" x2="0" y2="6" stroke="#111827" strokeWidth="2.4" />
                            </pattern>
                          </defs>
                          {/* Floor / Corridor / Coastal / House Room outlines */}
                          {mm.isTsunami ? (
                            <g>
                              {/* Sea / receding or advancing wave zone */}
                              <rect
                                x={mapX(mm.bounds.minX)}
                                y={mapY(mm.bounds.minZ)}
                                width={W - 12}
                                height={Math.max(4, mapY(mm.shorelineZ ?? 14) - mapY(mm.bounds.minZ))}
                                fill="#0369a1"
                                opacity={0.72}
                              />
                              {/* Beach shoreline strip */}
                              <rect
                                x={mapX(mm.bounds.minX)}
                                y={mapY(mm.shorelineZ ?? 14)}
                                width={W - 12}
                                height={Math.max(4, mapY(36) - mapY(mm.shorelineZ ?? 14))}
                                fill="#c2a36b"
                                opacity={0.45}
                              />
                              {typeof mm.waveFrontZ === 'number' && mm.waveFrontZ > mm.bounds.minZ && (
                                <line
                                  x1={mapX(mm.bounds.minX)}
                                  y1={mapY(mm.waveFrontZ)}
                                  x2={mapX(mm.bounds.maxX)}
                                  y2={mapY(mm.waveFrontZ)}
                                  stroke="#38bdf8"
                                  strokeWidth={2}
                                />
                              )}
                              {/* Rising hillside contour */}
                              <rect
                                x={mapX(mm.bounds.minX)}
                                y={mapY(118)}
                                width={W - 12}
                                height={Math.max(4, mapY(mm.bounds.maxZ) - mapY(118))}
                                fill="#14532d"
                                opacity={0.55}
                              />
                              {/* Main evacuation road */}
                              <line
                                x1={mapX(0)}
                                y1={mapY(22)}
                                x2={mapX(mm.exitX)}
                                y2={mapY(mm.exitZ)}
                                stroke="#94a3b8"
                                strokeWidth={2.5}
                                strokeDasharray="3 2"
                                opacity={0.7}
                              />
                              {/* TES Vertical Evacuation Shelter footprint */}
                              <g>
                                <rect
                                  x={mapX(-32)}
                                  y={mapY(24.4)}
                                  width={Math.max(12, mapX(-16) - mapX(-32))}
                                  height={Math.max(7, mapY(33.6) - mapY(24.4))}
                                  fill="#0ea5e9"
                                  fillOpacity={0.38}
                                  stroke="#38bdf8"
                                  strokeWidth={1.1}
                                  rx={1.5}
                                />
                                <text
                                  x={mapX(-24)}
                                  y={mapY(29) + 2.5}
                                  textAnchor="middle"
                                  fontSize={6.5}
                                  fontWeight={800}
                                  fill="#e0f2fe"
                                >
                                  TES
                                </text>
                              </g>
                            </g>
                          ) : mm.isHouse && mm.houseRooms ? (
                            <g>
                              {mm.houseRooms.map((rm, ri) => (
                                <rect
                                  key={ri}
                                  x={mapX(rm.x - rm.w * 0.5)}
                                  y={mapY(rm.z - rm.d * 0.5)}
                                  width={Math.abs(mapX(rm.x + rm.w * 0.5) - mapX(rm.x - rm.w * 0.5))}
                                  height={Math.abs(mapY(rm.z + rm.d * 0.5) - mapY(rm.z - rm.d * 0.5))}
                                  fill={rm.label === 'Halaman Terbuka' ? '#0f3d28' : '#1e3a5f'}
                                  stroke="#64748b"
                                  strokeWidth={0.8}
                                  opacity={0.78}
                                />
                              ))}
                            </g>
                          ) : mm.isSchool ? (
                            <g>
                              <rect x={mapX(-5.5)} y={mapY(-9.8)} width={mapX(22.5) - mapX(-5.5)} height={mapY(-1.8) - mapY(-9.8)} fill="#0f2744" stroke="#475569" strokeWidth={0.8} opacity={0.75} />
                              <rect x={mapX(-5.5)} y={mapY(1.8)} width={mapX(22.5) - mapX(-5.5)} height={mapY(9.8) - mapY(1.8)} fill="#0f2744" stroke="#475569" strokeWidth={0.8} opacity={0.75} />
                              {[1.5, 8.5, 15.5].map((pxWall) => (
                                <g key={pxWall}>
                                  <line x1={mapX(pxWall)} y1={mapY(-9.8)} x2={mapX(pxWall)} y2={mapY(-1.8)} stroke="#475569" strokeWidth={0.7} />
                                  <line x1={mapX(pxWall)} y1={mapY(1.8)} x2={mapX(pxWall)} y2={mapY(9.8)} stroke="#475569" strokeWidth={0.7} />
                                </g>
                              ))}
                              <rect x={mapX(-5.5)} y={mapY(-1.8)} width={mapX(22.5) - mapX(-5.5)} height={mapY(1.8) - mapY(-1.8)} fill="#1e3a5f" opacity={0.72} rx={1} />
                            </g>
                          ) : (
                            <g>
                              <rect x={mapX(-4.6)} y={mapY(-3.4)} width={mapX(4.8) - mapX(-4.6)} height={mapY(8.2) - mapY(-3.4)} fill="#1e3a5f" stroke="#475569" strokeWidth={0.8} opacity={0.72} rx={2} />
                              {mm.annexRect && (
                                <rect
                                  x={mapX(mm.annexRect.minX)}
                                  y={mapY(mm.annexRect.minZ)}
                                  width={Math.abs(mapX(mm.annexRect.maxX) - mapX(mm.annexRect.minX))}
                                  height={Math.abs(mapY(mm.annexRect.maxZ) - mapY(mm.annexRect.minZ))}
                                  fill="#1d4ed8"
                                  stroke="#60a5fa"
                                  strokeWidth={0.8}
                                  opacity={0.48}
                                  rx={1.5}
                                />
                              )}
                            </g>
                          )}
                          {/* Hazards */}
                          {mm.hazards.map((hz, hi) => {
                            if (hz.kind === 'task') {
                              return (
                                <circle
                                  key={hi}
                                  cx={mapX(hz.x)}
                                  cy={mapY(hz.z)}
                                  r={2.8}
                                  fill="#38bdf8"
                                  stroke="#0f172a"
                                  strokeWidth={0.9}
                                  opacity={0.95}
                                />
                              );
                            }
                            const hx = mapX(hz.x - hz.w * 0.5);
                            const hy = mapY(hz.z - hz.d * 0.5);
                            const hw = Math.max(4, Math.abs(mapX(hz.x + hz.w * 0.5) - hx));
                            const hh = Math.max(4, Math.abs(mapY(hz.z + hz.d * 0.5) - hy));
                            const fill = hz.kind === 'crouch' ? crouchFill : hz.kind === 'jump' ? targetFill : dangerFill;
                            return (
                              <g key={hi}>
                                <rect x={hx} y={hy} width={hw} height={hh} fill={fill} opacity={colorblindMode ? 0.92 : 0.72} rx={1} />
                                {colorblindMode && <rect x={hx} y={hy} width={hw} height={hh} fill="url(#cbStripe)" opacity={0.48} rx={1} />}
                              </g>
                            );
                          })}
                          {/* Exit / Stairs marker */}
                          <rect x={mapX(mm.exitX) - 4} y={mapY(mm.exitZ) - 4} width={8} height={8} fill={exitFill} stroke="#ffffff" strokeWidth={1.2} rx={1.5} />
                          {/* Objective target diamond */}
                          {mm.targetX !== null && mm.targetZ !== null && (
                            <polygon
                              points={`${mapX(mm.targetX)},${mapY(mm.targetZ) - 4.5} ${mapX(mm.targetX) + 4.5},${mapY(mm.targetZ)} ${mapX(mm.targetX)},${mapY(mm.targetZ) + 4.5} ${mapX(mm.targetX) - 4.5},${mapY(mm.targetZ)}`}
                              fill={targetFill}
                              stroke="#0f172a"
                              strokeWidth={1}
                            />
                          )}
                          {/* NPC pins */}
                          {mm.npcs.map((n, ni) => (
                            <circle
                              key={ni}
                              cx={mapX(n.x)}
                              cy={mapY(n.z)}
                              r={n.injured ? 3.2 : 2.5}
                              fill={n.injured ? dangerFill : '#93c5fd'}
                              stroke="#0f172a"
                              strokeWidth={0.9}
                            />
                          ))}
                          {/* Player heading arrow */}
                          <g transform={`translate(${px},${py}) rotate(${deg})`}>
                            <polygon points="0,-5.5 4,4.5 0,2.5 -4,4.5" fill="#ffffff" stroke="#0f172a" strokeWidth={1} />
                          </g>
                        </svg>
                      </div>
                    );
                  })()}
                </div>
              </div>
            )}
          </div>

          {/* Desktop Unified Center Header Stack (Compass + Emergency Alerts + Medkit/Lesson Toasts, Zero Overlap) */}
          {!isTouchDevice && (
            <div className="fixed top-[66px] xl:top-3 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-2 pointer-events-none max-w-md w-[92vw]">
              {!briefingOpen && !hud.workSession.active && hud.compassMarkers.length > 0 && (
                <div className="k3-hud-enter-top">
                  <MiniCompassBar
                    headingDeg={hud.compassHeadingDeg}
                    markers={hud.compassMarkers}
                  />
                </div>
              )}

              {hud.elevatorWarningActive ? (
                <div
                  className={`w-full border border-white/40 rounded-lg px-4 py-2.5 text-center k3-hud-enter-top k3-alert-beacon ${
                    colorblindMode ? 'k3-cb-alert-danger' : 'k3-alert-beacon-danger'
                  }`}
                  style={{ backgroundColor: alertPalette.dangerBannerBg }}
                >
                  <div className="relative z-10 flex items-center justify-center gap-2 text-sm font-bold text-[#FFFFFF]">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    Jangan gunakan lift! Lewat tangga darurat!
                  </div>
                </div>
              ) : aftershockWarn ? (
                <div
                  data-testid="aftershock-warning-banner"
                  role="alert"
                  aria-live="assertive"
                  className="w-full k3-panel rounded-xl px-4 py-2.5 pointer-events-none k3-hud-enter-top border shadow-2xl"
                  style={{
                    borderColor: aftershockCoverReady
                      ? alertPalette.safeBorder
                      : alertPalette.warnBorder,
                  }}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <ShieldAlert
                        className="w-4 h-4 shrink-0 animate-pulse"
                        style={{
                          color: aftershockCoverReady
                            ? alertPalette.safeBorder
                            : alertPalette.seismoWarnCore,
                        }}
                      />
                      <div className="min-w-0">
                        <div
                          className="text-[10px] font-extrabold uppercase tracking-wider leading-none"
                          style={{
                            color: aftershockCoverReady
                              ? alertPalette.safeBorder
                              : alertPalette.seismoWarnCore,
                          }}
                        >
                          Peringatan Dini Gempa Susulan
                        </div>
                        <div className="text-xs font-bold text-white mt-0.5 truncate">
                          Perkiraan ~M {aftershockWarn.expectedMagnitude.toFixed(1)} ·{' '}
                          <span
                            className={
                              aftershockCoverReady
                                ? colorblindMode
                                  ? 'text-[#bae6fd]'
                                  : 'text-[#a7f3d0]'
                                : 'text-[#fef3c7]'
                            }
                          >
                            {aftershockActionHint}
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {aftershockCoverReady && (
                        <span
                          className={`inline-flex items-center justify-center w-5 h-5 rounded-full border ${
                            colorblindMode
                              ? 'bg-[#56b4e9]/25 border-[#56b4e9]/70 text-[#bae6fd]'
                              : 'bg-[#10b981]/25 border-[#34d399]/60 text-[#6ee7b7]'
                          }`}
                        >
                          <Check className="w-3 h-3" />
                        </span>
                      )}
                      <span className="font-mono-num text-sm font-extrabold px-2 py-0.5 rounded-md bg-[#091526]/90 border border-white/15 text-white">
                        {aftershockWarn.secondsLeft.toFixed(1)} dtk
                      </span>
                    </div>
                  </div>
                  <div className="k3-recess w-full h-1.5 rounded-full overflow-hidden mt-2">
                    <div
                      className="h-full w-full origin-left k3-gauge-fill-fast"
                      style={{
                        backgroundColor: aftershockCoverReady
                          ? alertPalette.safeBorder
                          : alertPalette.seismoWarnStroke,
                        transform: `scaleX(${Math.max(0, Math.min(1, 1 - aftershockWarn.progress))})`,
                      }}
                    />
                  </div>
                </div>
              ) : null}

              {!briefingOpen && medkitVisible && (
                <div
                  key={`med-toast-${hud.medkitHealedAt}`}
                  data-testid="medkit-heal-toast"
                  className={`bg-[#16263c]/95 border rounded-lg px-3.5 pt-1.5 pb-2 flex flex-col gap-1 pointer-events-none whitespace-nowrap k3-hud-surface overflow-hidden ${
                    medkitExiting ? 'k3-medkit-toast-exit' : 'k3-hud-enter-top'
                  }`}
                  style={{
                    borderColor: colorblindMode ? '#56b4e9' : '#10b981',
                    color: colorblindMode ? '#bae6fd' : '#6ee7b7',
                  }}
                >
                  <div className="flex items-center gap-2 text-xs font-bold">
                    <HeartPulse className="w-4 h-4 shrink-0 animate-pulse" />
                    <span>
                      {challengeMode === 'house' || challengeMode === 'tsunami'
                        ? '+25 HP · Luka Dibalut Rapi'
                        : '+30 HP · Luka Dibalut & Rekan Lebih Tenang'}
                    </span>
                  </div>
                  <div className="w-full h-1 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full w-full k3-medkit-drain"
                      style={{
                        backgroundColor: colorblindMode ? '#56b4e9' : '#34d399',
                      }}
                    />
                  </div>
                </div>
              )}

              {!briefingOpen &&
                hud.zoneLesson &&
                !hud.elevatorWarningActive &&
                !subtitle.active && (
                <div
                  data-testid="zone-lesson-toast"
                  className="w-full pointer-events-none ui-panel-swap"
                >
                  <div className="k3-panel rounded-xl border border-[#10b981]/50 px-3 py-2 flex items-start gap-2 shadow-lg">
                    <BookOpen className="w-3.5 h-3.5 text-[#6ee7b7] shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-[#6ee7b7] leading-tight truncate">
                        {hud.zoneLesson.title}
                      </div>
                      <p className="text-[11px] text-[#E2E8F0] leading-snug line-clamp-2 mt-0.5">
                        {hud.zoneLesson.lesson}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Desktop Mode Rumah: Live 3D Tas Siaga Packing Tray */}
          {!isTouchDevice && hud.houseBagPrep?.active && (
            <div
              data-testid="house-bag-prep-panel"
              className="fixed z-20 pointer-events-auto k3-panel-amber rounded-xl shadow-xl ui-panel-swap right-4 bottom-24 w-[284px] p-2.5"
            >
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="text-[10px] font-bold text-[#f59e0b] uppercase tracking-wider flex items-center gap-1">
                  <Package className="w-3.5 h-3.5 shrink-0" />
                  Tas Siaga {hud.houseBagPrep.packedIds.length}/{hud.houseBagPrep.maxSlots}
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-[9.5px] font-mono-num font-bold text-[#6ee7b7]">
                    Utama {hud.houseBagPrep.essentialCount}/6
                  </span>
                  <span className="text-[10px] font-mono-num text-[#E2E8F0]">
                    {hud.houseBagPrep.totalWeightKg} kg
                  </span>
                </div>
              </div>

              {hud.houseBagPrep.carriedItemId && (() => {
                const carried = getEmergencyBagItem(hud.houseBagPrep.carriedItemId!);
                if (!carried) return null;
                return (
                  <div className="mb-1.5 px-2 py-1.5 rounded-lg bg-slate-600/25 border border-[#38bdf8]/60 flex items-center justify-between gap-1.5">
                    <div className="min-w-0">
                      <div className="text-[9px] font-bold uppercase text-[#cbd5e1] leading-tight">
                        Sedang Dibawa
                      </div>
                      <div className="text-[10.5px] font-semibold text-white truncate">
                        {carried.label}
                      </div>
                    </div>
                    <button
                      type="button"
                      data-testid="house-drop-carried"
                      onClick={() => onHouseDropItem?.()}
                      aria-label="Lepas barang"
                      title="Lepas barang"
                      className="k3-btn k3-btn-slate w-7 h-7 flex items-center justify-center rounded shrink-0 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })()}

              <div className="grid grid-cols-2 gap-1 mb-1.5">
                {(() => {
                  const bagPrep = hud.houseBagPrep;
                  if (!bagPrep) return null;
                  return Array.from({ length: bagPrep.maxSlots }).map((_, idx) => {
                    const id = bagPrep.packedIds[idx];
                    const def = id ? getEmergencyBagItem(id) : undefined;
                    return def ? (
                      <button
                        key={`${id}-${idx}`}
                        type="button"
                        title={`Keluarkan ${def.label}`}
                        onClick={() => onHouseRemoveBagItem?.(def.id)}
                        className="k3-btn k3-btn-blue px-1.5 py-1 rounded text-[9.5px] font-semibold flex items-center justify-between gap-1 min-w-0 cursor-pointer"
                      >
                        <span className="truncate">{def.label.split(' ')[0]}</span>
                        <X className="w-2.5 h-2.5 shrink-0 opacity-80" />
                      </button>
                    ) : (
                      <div
                        key={`slot-${idx}`}
                        className="k3-recess px-1.5 py-1 rounded text-[9.5px] text-[#94a3b8] text-center border border-dashed border-white/15"
                      >
                        Slot {idx + 1}
                      </div>
                    );
                  });
                })()}
              </div>

              <div className="flex gap-1.5">
                <button
                  type="button"
                  data-testid="house-finish-prep"
                  onClick={() => onHouseFinishPrep?.()}
                  className={`k3-btn flex-1 py-1.5 px-2 rounded-lg text-[10.5px] font-bold cursor-pointer ${
                    hud.houseBagPrep.packedIds.length >= hud.houseBagPrep.maxSlots
                      ? 'k3-btn-green'
                      : 'k3-btn-amber'
                  }`}
                >
                  {hud.houseBagPrep.packedIds.length >= hud.houseBagPrep.maxSlots
                    ? 'Siap · Mulai Gempa'
                    : 'Selesai Awal'}
                </button>
              </div>
            </div>
          )}

          {/* Desktop Unified Contextual Interaction Bar ([F] or single-tap [E] during prep) */}
          {!isTouchDevice && hud.contextualPrompt && (() => {
            const p = hud.contextualPrompt;
            const isInstantPrompt =
              p.id.startsWith('item_') ||
              p.id === 'tas_siaga_drop' ||
              p.id === 'house_apar' ||
              p.id === 'house_fire' ||
              p.id.startsWith('house_med_') ||
              p.id === 'ts_breaker' ||
              p.id.startsWith('ts_med_') ||
              p.id.startsWith('ts_task_');
            const isMedicalAction =
              p.actionPose === 'use_medkit' || p.actionPose === 'help_npc';
            const isMedHoldPhase2 = isMedicalAction && p.progress > 0.68;
            const isMedHoldActive = isMedicalAction && p.progress > 0.08;
            const medicalPhaseLabel =
              p.actionPose === 'use_medkit'
                ? p.progress > 0.68
                  ? 'Merekatkan perban agar aman...'
                  : p.progress > 0.22
                    ? 'Membuka P3K & membalut luka...'
                    : null
                : p.actionPose === 'help_npc' && p.progress > 0.22
                  ? p.progress > 0.68
                    ? 'Membantu penyintas berdiri perlahan...'
                    : 'Menenangkan & membantu penyintas...'
                  : null;
            return (
              <div
                className={`fixed left-1/2 -translate-x-1/2 bottom-36 z-20 k3-hud-enter-bottom k3-hud-surface rounded-xl px-4 py-2.5 min-w-[260px] text-center ${
                  isMedHoldPhase2 && !colorblindMode
                    ? 'k3-panel-green'
                    : isMedHoldPhase2 && colorblindMode
                      ? 'k3-panel border-[#56b4e9]'
                      : 'k3-panel-amber'
                }`}
              >
                <div
                  className={`text-xs font-bold mb-1.5 flex items-center justify-center gap-1.5 transition-colors duration-200 ${
                    isMedHoldPhase2
                      ? colorblindMode
                        ? 'text-[#bae6fd]'
                        : 'text-[#6ee7b7]'
                      : 'text-[#f59e0b]'
                  }`}
                >
                  {p.eligible && renderContextualActionIcon(p.actionPose)}
                  <span>
                    {p.eligible
                      ? medicalPhaseLabel ?? (isInstantPrompt ? p.label : `${p.label} · Tahan [F]`)
                      : p.blockedMessage}
                  </span>
                  {p.eligible && isMedHoldActive && !isInstantPrompt && (
                    <span className="font-mono-num text-[10px] px-1.5 py-0.5 rounded bg-black/30 text-white/90">
                      {isMedHoldPhase2 ? '2/2' : '1/2'}
                    </span>
                  )}
                </div>
                {p.eligible && !isInstantPrompt && (
                  <div className="k3-recess w-full h-2.5 rounded-sm overflow-hidden">
                    <div
                      className={`h-full w-full origin-left k3-gauge-fill-fast ${
                        isMedicalAction
                          ? colorblindMode
                            ? 'bg-gradient-to-r from-[#56b4e9] to-[#bae6fd]'
                            : 'bg-gradient-to-r from-[#10b981] to-[#6ee7b7]'
                          : 'bg-gradient-to-r from-[#f59e0b] to-[#fde047]'
                      }`}
                      style={{ transform: `scaleX(${Math.max(0, Math.min(1, p.progress))})` }}
                    />
                  </div>
                )}
              </div>
            );
          })()}

          {/* Desktop Radio Emergency Broadcast Subtitle Banner */}
          {!isTouchDevice && subtitle.active && (
            <div
              key={`${subtitle.tone}-${subtitle.channel}`}
              className={`fixed left-1/2 -translate-x-1/2 ${
                hud.workSession.active
                  ? 'top-3 max-w-xl k3-hud-enter-top'
                  : 'bottom-24 max-w-2xl k3-hud-enter-bottom'
              } w-[92vw] k3-panel k3-alert-beacon rounded-xl px-4 py-2.5 z-20 ${
                subtitle.tone === 'danger'
                  ? colorblindMode
                    ? 'k3-cb-alert-danger'
                    : 'k3-alert-beacon-danger'
                  : ''
              }`}
              style={{
                borderColor:
                  subtitle.tone === 'danger'
                    ? alertPalette.dangerBorder
                    : subtitle.tone === 'safe'
                      ? alertPalette.safeBorder
                      : alertPalette.warnBorder,
              }}
              role="status"
              aria-live="polite"
            >
              <span
                className="relative z-10 inline-flex items-center gap-1.5 text-xs font-bold tracking-wide mr-2"
                style={{
                  color:
                    subtitle.tone === 'danger'
                      ? '#fca5a5'
                      : subtitle.tone === 'safe'
                        ? '#6ee7b7'
                        : '#fbbf24',
                }}
              >
                {subtitle.channel !== 'home' && <Radio className="w-3.5 h-3.5 shrink-0 k3-radio-pulse" />}
                {subtitle.channel === 'home' || challengeMode === 'house'
                  ? 'INFO RUMAH:'
                  : subtitle.channel === 'walkie' || challengeMode === 'tsunami'
                    ? 'WALKIE-TALKIE TSUNAMI:'
                    : challengeMode === 'student'
                      ? 'INTERKOM SEKOLAH:'
                      : 'INTERKOM GEDUNG:'}
              </span>
              <span className="relative z-10 text-xs md:text-sm text-[#FFFFFF] leading-snug">
                {subtitle.text}
              </span>
            </div>
          )}

          {/* Seated Workstation Interactive SOP Panel (First-Person Prolog) */}
          {!briefingOpen && hud.workSession.active && (
            <div className="fixed inset-x-2.5 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 bottom-[98px] sm:bottom-[88px] z-20 sm:w-full sm:max-w-[460px] pointer-events-auto">
              <div
                data-testid="work-terminal-panel"
                className="k3-panel k3-hud-enter-bottom rounded-xl overflow-hidden"
              >
                <div className="bg-[#0b3563] px-3 py-1.5 sm:py-2 border-b border-white/15 flex items-center justify-between gap-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-2.5 h-2.5 rounded-full shrink-0 border border-black/40 ${
                        hud.workSession.warningTriggered
                          ? 'bg-[#F5A623] shadow-[0_0_8px_rgba(245,166,35,0.85)]'
                          : 'bg-[#00c462] shadow-[0_0_8px_rgba(0,196,98,0.75)]'
                      }`}
                    />
                    <span className="text-[11px] sm:text-xs font-bold text-[#FFFFFF] tracking-wide truncate">
                      Persiapan di Meja Kerja · Lt. 5
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                    <span className="text-[10px] sm:text-[11px] font-mono-num font-semibold text-[#6ee7b7]">
                      {hud.workSession.tasksCompleted.filter(Boolean).length}/3 Cek
                    </span>
                    <span className="k3-recess text-[10px] sm:text-[11px] font-mono-num px-1.5 sm:px-2 py-0.5 rounded-md text-[#f59e0b]">
                      -{formatTimeMMSS(Math.max(0, hud.workSession.duration - hud.workSession.elapsed))}
                    </span>
                  </div>
                </div>

                {hud.workSession.warningTriggered && (
                  <div className="bg-[#F5A623]/20 border-b border-[#F5A623]/55 px-3 py-1 flex items-center gap-2 text-[10.5px] sm:text-[11px] font-semibold text-[#f59e0b] k3-hud-enter-top">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>Getaran awal! Bersiap berlindung</span>
                  </div>
                )}

                <div className="p-2 sm:p-3 flex flex-col gap-1.5 sm:gap-2">
                  {getWorkTasksMeta(isTouchDevice).map((task) => {
                    const done = hud.workSession.tasksCompleted[task.index];
                    return (
                      <button
                        key={task.index}
                        type="button"
                        data-testid={`work-task-${task.index}`}
                        disabled={done}
                        onClick={() => onCompleteWorkTask(task.index)}
                        className={`w-full text-left px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-lg flex items-start gap-2 transition-all ${
                          done
                            ? 'k3-panel-green text-[#6ee7b7] cursor-default'
                            : 'k3-btn-blue text-[#FFFFFF] cursor-pointer'
                        }`}
                      >
                        <div className="mt-0.5 shrink-0">
                          {done ? (
                            <CheckSquare className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#00c462]" />
                          ) : (
                            <Square className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#f59e0b]" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className={`text-[11px] sm:text-xs font-semibold leading-tight ${done ? 'line-through opacity-85' : ''}`}>
                            {task.index + 1}. {task.title}
                          </div>
                          <div className="text-[9.5px] sm:text-[11px] text-[#E2E8F0]/85 leading-tight mt-0.5">
                            {done ? 'Selesai' : task.detail}
                          </div>
                        </div>
                      </button>
                    );
                  })}

                  <div className="pt-0.5 sm:pt-1 flex items-center justify-between gap-2">
                    <span className="text-[9.5px] sm:text-[11px] text-[#E2E8F0]/80 leading-tight">
                      Centang sebelum mulai
                    </span>
                    <button
                      type="button"
                      data-testid="skip-work-btn"
                      onClick={onSkipWork}
                      className="k3-btn k3-btn-amber px-3 sm:px-3.5 py-1.5 rounded-lg text-[11px] sm:text-xs font-bold shrink-0 cursor-pointer"
                    >
                      Mengerti &amp; Mulai
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Bottom Bar (Tactile 3D Status & Gauges) */}
          <div
            className={`flex items-end ${
              isTouchDevice
                ? isCompactLandscape
                  ? 'fixed bottom-2.5 left-1/2 -translate-x-1/2 z-20 justify-center pointer-events-none'
                  : 'fixed z-20 pointer-events-none'
                : 'justify-between px-2 pb-2 pt-0.5 sm:p-4 md:p-6 gap-3'
            }`}
            style={
              isTouchDevice && !isCompactLandscape
                ? {
                    left: `${touchMetrics.deckSidePaddingPx}px`,
                    bottom: `calc(env(safe-area-inset-bottom, 0px) + ${
                      hud.workSession.active ? 10 : touchMetrics.statusBottomOffsetPx
                    }px)`,
                  }
                : undefined
            }
          >
            {(() => {
              const {
                isHealthCritical,
                isHealthWarning,
                isFocusCritical,
                criticalState,
                panelLevel,
                statusBadgeLabel,
              } = emergencyStatus;
              const criticalPanelClass = isHealthCritical
                ? 'k3-panel-critical-hp'
                : isFocusCritical
                  ? 'k3-panel-critical-focus'
                  : panelLevel === 'warning' || panelLevel === 'danger'
                    ? 'k3-panel-warning'
                    : '';
              return (
            <div
              data-testid="status-hud-panel"
              data-critical-state={criticalState}
              data-emergency-level={panelLevel}
              className={`k3-panel k3-hud-status-panel rounded-xl ${criticalPanelClass} ${
                isTouchDevice
                  ? isCompactLandscape
                    ? 'px-2 py-1 min-w-[144px] max-w-[184px]'
                    : hudLayout.isTabletTouch
                      ? 'px-3 py-2 min-w-[188px] max-w-[236px]'
                      : touchMetrics.isCompactPortrait
                        ? 'px-2 py-1 min-w-[126px] max-w-[152px]'
                        : 'px-2.5 py-1.5 min-w-[146px] max-w-[180px]'
                  : 'px-3.5 py-2.5 min-w-[228px]'
              }`}
            >
              <div className="relative z-10 flex items-center justify-between gap-2 mb-1">
                <div className="flex items-center gap-1 min-w-0">
                  {hud.inShelter || hud.isProtectingHead ? (
                    <Shield className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#34d399] shrink-0 transition-colors duration-200" />
                  ) : hud.dangerZoneLabel || hud.stumbling || isHealthCritical ? (
                    <ShieldAlert className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#ff6b61] shrink-0 transition-colors duration-200" />
                  ) : (
                    <Shield className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#E2E8F0] shrink-0 transition-colors duration-200" />
                  )}
                  <span
                    className={`text-[11px] sm:text-xs font-bold truncate transition-colors duration-200 ${
                      hud.inShelter || hud.isProtectingHead
                        ? 'text-[#6ee7b7]'
                        : hud.dangerZoneLabel || hud.stumbling || isHealthCritical
                          ? 'text-[#ff8e86]'
                          : 'text-[#FFFFFF]'
                    }`}
                  >
                    {statusText}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {statusBadgeLabel && (!isTouchDevice || hudLayout.showStatusBadgeOnTouch) && (
                    <span
                      key={statusBadgeLabel}
                      data-testid="status-emergency-badge"
                      className={`k3-badge-enter text-[8.5px] sm:text-[9px] font-extrabold tracking-wider px-1 sm:px-1.5 py-px rounded border ${
                        panelLevel === 'danger'
                          ? colorblindMode
                            ? 'bg-[#d55e00]/32 border-[#fdba74]/75 text-[#ffedd5]'
                            : 'bg-[#dc2626]/28 border-[#f87171]/60 text-[#fecaca]'
                          : colorblindMode
                            ? 'bg-[#ca8a04]/30 border-[#f0e442]/75 text-[#fefce8]'
                            : 'bg-[#d97706]/26 border-[#fbbf24]/55 text-[#fde68a]'
                      }`}
                    >
                      {statusBadgeLabel}
                    </span>
                  )}
                  <span
                    data-testid="hp-value"
                    className={`font-mono-num text-[11px] sm:text-xs font-bold shrink-0 transition-colors duration-200 ${
                      isHealthCritical
                        ? 'text-[#fca5a5]'
                        : isHealthWarning
                          ? 'text-[#fcd34d]'
                          : 'text-[#6ee7b7]'
                    }`}
                  >
                    {isStudentMode ? `${activeGradeConfig.shortLabel} · Aman` : `${Math.round(hud.health)} HP`}
                  </span>
                </div>
              </div>
              <div
                className={`relative z-10 k3-recess w-full h-2.5 rounded-sm overflow-hidden transition-[border-color,box-shadow] duration-200 ${
                  isHealthCritical ? 'k3-recess-critical-hp' : ''
                }`}
              >
                <div
                  ref={healthBarRef}
                  className="h-full w-full origin-left k3-gauge-fill"
                  style={{
                    background: isStudentMode
                      ? 'linear-gradient(180deg, #34d399 0%, #008c45 100%)'
                      : hud.health > 50
                        ? 'linear-gradient(180deg, #34d399 0%, #008c45 100%)'
                        : hud.health > 25
                          ? 'linear-gradient(180deg, #fcd34d 0%, #d97706 100%)'
                          : 'linear-gradient(180deg, #f87171 0%, #b91c1c 100%)',
                    transform: isStudentMode ? 'scaleX(1)' : `scaleX(${Math.max(0, hud.health / 100)})`,
                  }}
                />
              </div>
              <div className="relative z-10 flex items-center justify-between gap-2 mt-1.5 mb-0.5">
                <span className="text-[10px] sm:text-[11px] font-medium text-[#cbd5e1] truncate">
                  {isStudentMode ? (
                    isTouchDevice ? (
                      <>
                        Santai · <span className="text-[#6ee7b7] font-bold">Nyawa Penuh</span>
                      </>
                    ) : (
                      <>
                        Latihan Santai · <span className="text-[#6ee7b7] font-bold">Nyawa Tetap Penuh</span>
                      </>
                    )
                  ) : isTsunamiMode && hud.tsunamiTelemetry ? (
                    <>
                      <span className="sm:hidden">Elev · </span>
                      <span className="hidden sm:inline">Elevasi · </span>
                      <span
                        className={`transition-colors duration-200 ${
                          hud.tsunamiTelemetry.elevationM >= hud.tsunamiTelemetry.safeElevationM
                            ? 'text-[#6ee7b7] font-bold'
                            : 'text-[#f59e0b] font-bold'
                        }`}
                      >
                        <span className="hidden sm:inline">Warga </span>
                        {hud.tsunamiTelemetry.crowdSafe}/{hud.tsunamiTelemetry.crowdTotal}
                      </span>
                    </>
                  ) : (
                    <>
                      Fokus ·{' '}
                      <span
                        className={`transition-colors duration-200 ${
                          hud.focus >= 65
                            ? 'text-[#6ee7b7] font-bold'
                            : hud.focus >= 40
                              ? 'text-[#f59e0b] font-bold'
                              : 'text-[#ff8e86] font-bold'
                        }`}
                      >
                        {hud.focus >= 65 ? 'Tenang' : hud.focus >= 40 ? 'Gugup' : 'Panik'}
                      </span>
                    </>
                  )}
                </span>
                <span
                  data-testid="focus-value"
                  className="font-mono-num text-[10px] sm:text-[11px] font-bold text-[#FFFFFF] shrink-0"
                >
                  {isTsunamiMode && hud.tsunamiTelemetry
                    ? `${hud.tsunamiTelemetry.elevationM}m/${hud.tsunamiTelemetry.safeElevationM}m`
                    : `${Math.round(hud.focus)}%`}
                </span>
              </div>
              <div
                className={`relative z-10 k3-recess w-full h-2 rounded-sm overflow-hidden transition-[border-color,box-shadow] duration-200 ${
                  isFocusCritical ? 'k3-recess-critical-focus' : ''
                }`}
              >
                <div
                  data-testid="focus-bar"
                  className="h-full w-full origin-left k3-gauge-fill"
                  style={{
                    background:
                      isStudentMode ||
                      (isTsunamiMode && hud.tsunamiTelemetry
                        ? hud.tsunamiTelemetry.elevationM >= hud.tsunamiTelemetry.safeElevationM
                        : hud.focus >= 65)
                        ? 'linear-gradient(180deg, #34d399 0%, #008c45 100%)'
                        : (isTsunamiMode && hud.tsunamiTelemetry
                              ? hud.tsunamiTelemetry.elevationM >= hud.tsunamiTelemetry.safeElevationM * 0.5
                              : hud.focus >= 40)
                          ? 'linear-gradient(180deg, #fcd34d 0%, #d97706 100%)'
                          : 'linear-gradient(180deg, #f87171 0%, #b91c1c 100%)',
                    transform: `scaleX(${Math.max(
                      0,
                      Math.min(
                        1,
                        isTsunamiMode && hud.tsunamiTelemetry
                          ? hud.tsunamiTelemetry.elevationM /
                              Math.max(1, hud.tsunamiTelemetry.safeElevationM)
                          : hud.focus / 100,
                      ),
                    )})`,
                  }}
                />
              </div>
            </div>
              );
            })()}

            {!isTouchDevice && (
              <div className="flex flex-col items-center gap-1.5">
                {hud.obstacleCue && !hud.contextualPrompt && (
                  <div
                    key={hud.obstacleCue}
                    data-testid="obstacle-cue"
                    className={`flex items-center gap-1.5 px-3 py-1 rounded-lg border-2 text-xs font-black tracking-wide shadow-lg k3-hud-enter-bottom k3-hud-surface ${
                      hud.obstacleCue === 'crouch'
                        ? colorblindMode
                          ? 'bg-[#0b3b5c] border-[#56b4e9] text-[#e0f2fe]'
                          : 'bg-[#1d4ed8]/90 border-[#93c5fd] text-white'
                        : hud.obstacleCue === 'jump'
                          ? colorblindMode
                            ? 'bg-[#4a3b00] border-[#f0e442] text-[#fef9c3]'
                            : 'bg-[#b45309]/92 border-[#fde047] text-white'
                          : colorblindMode
                            ? 'bg-[#5c2c00] border-[#e69f00] text-[#ffedd5]'
                            : 'bg-[#991b1b]/92 border-[#fca5a5] text-white'
                    }`}
                  >
                    {hud.obstacleCue === 'crouch' ? (
                      <>
                        <CrouchPoseIcon className="w-4 h-4 shrink-0" />
                        <span>
                          {hud.smokeLevel >= 0.42 && !hud.isCrouching
                            ? 'ASAP TEBAL · MERUNDUK [C]'
                            : 'MERUNDUK [C]'}
                        </span>
                      </>
                    ) : hud.obstacleCue === 'jump' ? (
                      <>
                        <JumpPoseIcon className="w-4 h-4 shrink-0" />
                        <span>LOMPAT [SPASI]</span>
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        <span>WASPADA BAHAYA</span>
                      </>
                    )}
                  </div>
                )}
                {hud.hint && !hud.contextualPrompt && (
                  <div className="hidden md:block text-xs font-medium text-[#FFFFFF] k3-panel k3-hud-enter-bottom rounded-lg px-3.5 py-2 max-w-md text-center">
                    {hud.hint}
                  </div>
                )}
              </div>
            )}

            {!isTouchDevice && (
              <div className="text-[11px] text-[#E2E8F0] k3-panel rounded-lg px-3 py-2 text-right whitespace-nowrap shrink-0">
                {hud.workSession.active
                  ? 'Centang persiapan · atau Mengerti & Mulai'
                  : hud.pointerLocked
                    ? 'ESC lepas kursor · Tahan E bertahan'
                    : 'Klik / geser untuk melihat'}
              </div>
            )}
          </div>

          {/* Mobile Obstacle Cue centered cleanly above bottom touch controls */}
          {isTouchDevice && !briefingOpen && !hud.workSession.active && hud.obstacleCue && !hud.contextualPrompt && (
            <div
              className="fixed left-1/2 -translate-x-1/2 z-20 pointer-events-none"
              style={{
                bottom: `calc(env(safe-area-inset-bottom, 0px) + ${touchMetrics.obstacleCueBottomPx}px)`,
              }}
            >
              <div
                key={hud.obstacleCue}
                data-testid="obstacle-cue"
                className={`flex items-center gap-1.5 px-3 py-1 rounded-lg border-2 text-[11px] font-black tracking-wide shadow-lg whitespace-nowrap k3-hud-enter-bottom k3-hud-surface ${
                  hud.obstacleCue === 'crouch'
                    ? colorblindMode
                      ? 'bg-[#0b3b5c] border-[#56b4e9] text-[#e0f2fe]'
                      : 'bg-[#1d4ed8]/90 border-[#93c5fd] text-white'
                    : hud.obstacleCue === 'jump'
                      ? colorblindMode
                        ? 'bg-[#4a3b00] border-[#f0e442] text-[#fef9c3]'
                        : 'bg-[#b45309]/92 border-[#fde047] text-white'
                      : colorblindMode
                        ? 'bg-[#5c2c00] border-[#e69f00] text-[#ffedd5]'
                        : 'bg-[#991b1b]/92 border-[#fca5a5] text-white'
                }`}
              >
                {hud.obstacleCue === 'crouch' ? (
                  <>
                    <CrouchPoseIcon className="w-4 h-4 shrink-0" />
                    <span>
                      {hud.smokeLevel >= 0.42 && !hud.isCrouching
                        ? 'ASAP TEBAL · MERUNDUK'
                        : 'MERUNDUK'}
                    </span>
                  </>
                ) : hud.obstacleCue === 'jump' ? (
                  <>
                    <JumpPoseIcon className="w-4 h-4 shrink-0" />
                    <span>LOMPAT</span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>WASPADA BAHAYA</span>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Mobile Touch Controls (Ergonomic thumb-zone deck for small portrait & landscape screens) */}
          {isTouchDevice && !briefingOpen && !hud.workSession.active && (
            <div
              data-testid="touch-controls-deck"
              data-touch-profile={touchMetrics.profile}
              className="fixed inset-x-0 z-20 flex items-end justify-between pointer-events-none gap-2.5"
              style={{
                bottom: `calc(env(safe-area-inset-bottom, 0px) + ${touchMetrics.deckBottomOffsetPx}px)`,
                paddingLeft: `${touchMetrics.deckSidePaddingPx}px`,
                paddingRight: `${touchMetrics.deckSidePaddingPx}px`,
              }}
            >
              <div
                data-joy-zone="true"
                onPointerDown={handleJoyStart}
                onPointerMove={handleJoyMove}
                onPointerUp={handleJoyEnd}
                onPointerCancel={handleJoyEnd}
                onLostPointerCapture={handleJoyEnd}
                onContextMenu={(e) => e.preventDefault()}
                className={`shrink-0 rounded-full k3-panel relative flex items-center justify-center pointer-events-auto touch-none select-none shadow-xl transition-[border-color,box-shadow] duration-150 ${
                  joyActive
                    ? 'border-[#f59e0b]/80 shadow-[0_0_0_2px_rgba(245,158,11,0.3),0_10px_24px_rgba(0,0,0,0.5)]'
                    : ''
                }`}
                style={{
                  width: `${touchMetrics.joystickSizePx}px`,
                  height: `${touchMetrics.joystickSizePx}px`,
                }}
                aria-label="Joystick gerak"
              >
                {/* Invisible extended hit halo for forgiving thumb landings on small phones */}
                <span className="absolute -inset-2.5 rounded-full pointer-events-auto" aria-hidden="true" />
                <div
                  className="rounded-full k3-recess pointer-events-none relative"
                  style={{
                    width: `${touchMetrics.joystickInnerPx}px`,
                    height: `${touchMetrics.joystickInnerPx}px`,
                  }}
                >
                  <span className="absolute top-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-slate-300/45" />
                  <span className="absolute bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-slate-300/45" />
                  <span className="absolute left-1 top-1/2 -translate-y-1/2 w-1 h-1 rounded-full bg-slate-300/45" />
                  <span className="absolute right-1 top-1/2 -translate-y-1/2 w-1 h-1 rounded-full bg-slate-300/45" />
                </div>
                <div
                  ref={joyKnobRef}
                  className={`absolute rounded-full k3-btn-amber pointer-events-none shadow-md ${
                    joyActive ? '' : 'transition-transform duration-150 ease-out'
                  }`}
                  style={{
                    width: `${touchMetrics.joystickKnobPx}px`,
                    height: `${touchMetrics.joystickKnobPx}px`,
                    transform: 'translate3d(0px, 0px, 0)',
                  }}
                />
              </div>

              <div
                data-testid="touch-action-cluster"
                className={`flex flex-col items-end pointer-events-auto ${
                  touchMetrics.isCompactLandscape ? 'gap-1.5' : 'gap-2'
                }`}
                style={{
                  maxWidth: `${touchMetrics.actionClusterMaxWidthPx}px`,
                }}
              >
                {/* Blocked hint above icon cluster when interaction is unavailable */}
                {hud.contextualPrompt && !hud.contextualPrompt.eligible && hud.contextualPrompt.blockedMessage && (
                  <div className="k3-panel-amber k3-hud-enter-bottom rounded-lg px-2 py-1 text-[10px] font-semibold text-[#f59e0b] text-right pointer-events-none max-w-[160px] leading-tight">
                    {cleanTouchControlText(hud.contextualPrompt.blockedMessage)}
                  </div>
                )}

                {/* Top Icon Row: Contextual Action (when eligible) + Bertahan / Lindungi Kepala */}
                <div className={`flex items-center justify-end ${touchMetrics.isCompactLandscape ? 'gap-1.5' : 'gap-2.5'}`}>
                  {hud.contextualPrompt && hud.contextualPrompt.eligible && (
                    <div className="relative flex flex-col items-center k3-hud-enter-bottom">
                      <button
                        type="button"
                        data-testid="touch-contextual-action"
                        onPointerDown={handleInteractStart}
                        onPointerUp={handleInteractEnd}
                        onPointerCancel={handleInteractEnd}
                        onLostPointerCapture={handleInteractEnd}
                        onContextMenu={(e) => e.preventDefault()}
                        aria-label={cleanTouchControlText(hud.contextualPrompt.label)}
                        title={cleanTouchControlText(hud.contextualPrompt.label)}
                        className={`k3-btn rounded-2xl flex items-center justify-center touch-none select-none shadow-lg ${
                          touchInteracting ? 'k3-btn-amber k3-btn-pressed' : 'k3-btn-amber'
                        }`}
                        style={{
                          width: `${touchMetrics.actionButtonSizePx}px`,
                          height: `${touchMetrics.actionButtonSizePx}px`,
                        }}
                      >
                        {renderContextualActionIcon(
                          hud.contextualPrompt.actionPose,
                          touchMetrics.isCompactLandscape ? 'w-5 h-5' : 'w-6 h-6',
                        )}
                      </button>
                      {hud.contextualPrompt.progress > 0.01 && (
                        <div className="k3-recess w-full h-1.5 rounded-sm overflow-hidden pointer-events-none mt-1">
                          <div
                            className="h-full w-full origin-left bg-gradient-to-r from-[#f59e0b] to-[#fde047] k3-gauge-fill-fast"
                            style={{ transform: `scaleX(${Math.max(0, Math.min(1, hud.contextualPrompt.progress))})` }}
                          />
                        </div>
                      )}
                    </div>
                  )}

                  <button
                    type="button"
                    data-testid="touch-hold-btn"
                    onPointerDown={handleHoldStart}
                    onPointerUp={handleHoldEnd}
                    onPointerCancel={handleHoldEnd}
                    onLostPointerCapture={handleHoldEnd}
                    onContextMenu={(e) => e.preventDefault()}
                    aria-label={hud.evacuationOpen ? 'Lindungi kepala' : 'Bertahan'}
                    title={hud.evacuationOpen ? 'Lindungi kepala' : 'Bertahan'}
                    aria-pressed={touchHolding}
                    className={`k3-btn rounded-2xl flex items-center justify-center touch-none select-none shadow-lg ${
                      touchHolding
                        ? 'k3-btn-green k3-btn-pressed ring-2 ring-[#6ee7b7]/80'
                        : aftershockWarn
                          ? colorblindMode
                            ? 'k3-btn-blue ring-2 ring-[#f0e442] animate-pulse'
                            : 'k3-btn-blue ring-2 ring-[#f59e0b] animate-pulse'
                          : 'k3-btn-blue'
                    }`}
                    style={{
                      width: `${touchMetrics.actionButtonSizePx}px`,
                      height: `${touchMetrics.actionButtonSizePx}px`,
                    }}
                  >
                    <ProtectHeadIcon
                      className={touchMetrics.isCompactLandscape ? 'w-5 h-5' : 'w-6 h-6'}
                    />
                  </button>
                </div>

                {/* Bottom Icon Row: Merunduk / Berdiri + Melompat */}
                <div className={`flex items-center justify-end ${touchMetrics.isCompactLandscape ? 'gap-1.5' : 'gap-2.5'}`}>
                  <button
                    type="button"
                    data-testid="touch-crouch-btn"
                    onPointerDown={handleTouchCrouchDown}
                    onContextMenu={(e) => e.preventDefault()}
                    aria-label={touchCrouching ? 'Berdiri' : 'Merunduk'}
                    title={touchCrouching ? 'Berdiri' : 'Merunduk'}
                    aria-pressed={touchCrouching}
                    className={`k3-btn rounded-2xl flex items-center justify-center touch-none select-none shadow-lg ${
                      touchCrouching
                        ? 'k3-btn-green ring-2 ring-[#6ee7b7]/80'
                        : aftershockWarn
                          ? colorblindMode
                            ? 'k3-btn-blue ring-2 ring-[#f0e442] animate-pulse'
                            : 'k3-btn-blue ring-2 ring-[#f59e0b] animate-pulse'
                          : 'k3-btn-blue'
                    }`}
                    style={{
                      width: `${touchMetrics.actionButtonSizePx}px`,
                      height: `${touchMetrics.actionButtonSizePx}px`,
                    }}
                  >
                    {touchCrouching ? (
                      <StandPoseIcon
                        className={touchMetrics.isCompactLandscape ? 'w-5 h-5' : 'w-6 h-6'}
                      />
                    ) : (
                      <CrouchPoseIcon
                        className={touchMetrics.isCompactLandscape ? 'w-5 h-5' : 'w-6 h-6'}
                      />
                    )}
                  </button>

                  <button
                    type="button"
                    data-testid="touch-jump-btn"
                    onPointerDown={handleTouchJumpDown}
                    onContextMenu={(e) => e.preventDefault()}
                    aria-label="Melompat"
                    title="Melompat"
                    className="k3-btn k3-btn-blue rounded-2xl flex items-center justify-center touch-none select-none shadow-lg"
                    style={{
                      width: `${touchMetrics.actionButtonSizePx}px`,
                      height: `${touchMetrics.actionButtonSizePx}px`,
                    }}
                  >
                    <JumpPoseIcon
                      className={touchMetrics.isCompactLandscape ? 'w-5 h-5' : 'w-6 h-6'}
                    />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Interactive Multi-Mode Evacuation Guide Modal */}
          {briefingOpen && (
            <EvacuationGuideModal
              challengeMode={challengeMode}
              magLabel={magLabel}
              targetMagnitude={targetMagnitude}
              gradeLabel={isStudentMode ? activeGradeConfig.shortLabel : undefined}
              isTouchDevice={isTouchDevice}
              onDismiss={onDismissBriefing}
            />
          )}
        </div>
      )}

      {/* PAUSED MODAL */}
      {mode === 'paused' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Simulasi dijeda"
          className="fixed inset-0 z-30 bg-[#091220]/82 flex items-center justify-center p-4 sm:p-6 pointer-events-auto ui-overlay-enter"
        >
          <div
            data-scrollable="true"
            className="w-full max-w-sm max-h-[90dvh] overflow-y-auto k3-panel rounded-xl text-center ui-modal-enter"
          >
            <div className="bg-[#16263c]/92 px-6 py-4 border-b border-slate-400/25">
              <div className="text-[11px] text-[#6ee7b7] font-semibold mb-0.5">
                {challengeMode === 'house'
                  ? 'Mode Rumah · Rumah Keluarga 1 Lantai'
                  : challengeMode === 'tsunami'
                    ? 'Mode Tsunami · Evakuasi Pesisir ke Bukit Aman'
                    : isStudentMode
                      ? `Mode Sekolah ${activeGradeConfig.shortLabel} · Sekolah 1 Lantai (8 Kelas)`
                      : 'Simulasi Gempa Kuat · Gedung 5 Lantai'}
              </div>
              <h2 className="font-display text-3xl font-bold tracking-wide text-[#FFFFFF]">
                Dijeda
              </h2>
              <p className="text-xs text-[#E2E8F0] mt-1 font-mono-num">
                {hud.phaseLabel} · {formatTimeMMSS(hud.elapsed)} · M {hud.magnitude.toFixed(1)}
              </p>
            </div>
            <div className="p-6 flex flex-col gap-3">
              <button
                type="button"
                onClick={onResume}
                className="k3-btn k3-btn-green w-full py-2.5 px-4 text-sm font-bold rounded-xl flex items-center justify-center gap-2 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                Lanjutkan
              </button>
              {onToggleColorblindMode && (
                <button
                  type="button"
                  onClick={onToggleColorblindMode}
                  aria-pressed={colorblindMode}
                  className={`k3-btn w-full py-2.5 px-4 text-xs font-bold rounded-xl flex items-center justify-center gap-2 cursor-pointer ${
                    colorblindMode ? 'k3-btn-amber' : 'k3-btn-blue'
                  }`}
                >
                  <Contrast className="w-4 h-4" />
                  {colorblindMode ? 'Kontras Tinggi: Aktif' : 'Kontras Tinggi: Nonaktif'}
                </button>
              )}
              <button
                type="button"
                onClick={onRestart}
                className="k3-btn k3-btn-blue w-full py-2.5 px-4 text-sm font-semibold rounded-xl cursor-pointer"
              >
                Main Lagi
              </button>
              <button
                type="button"
                data-testid="pause-back-to-menu-btn"
                onClick={() => setExitConfirmSource('paused')}
                className="k3-btn k3-btn-red w-full py-2.5 px-4 text-sm font-bold rounded-xl cursor-pointer text-center"
              >
                Kembali ke Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ACTIVE FLOOR EVACUATION QUIZ MODAL */}
      {mode === 'playing' && activeQuizFloor && activeQuiz && (() => {
        const quiz = activeQuiz;
        const answered = quizSelected !== null;
        const isCorrect = quizSelected === quiz.correctIndex;
        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={quiz.title}
            className="fixed inset-0 z-30 bg-[#091220]/84 flex items-center justify-center p-4 pointer-events-auto ui-overlay-enter"
          >
            <div
              data-testid="floor-quiz-modal"
              data-scrollable="true"
              className="w-full max-w-md max-h-[90dvh] overflow-y-auto k3-panel rounded-xl shadow-2xl ui-modal-enter"
            >
              <div className="bg-[#16263c] px-4 py-3 border-b border-slate-400/25 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-[#f59e0b]">
                  <HelpCircle className="w-4 h-4 shrink-0" />
                  <span>{quiz.title}</span>
                </div>
                <span className="text-[10px] font-mono-num text-[#cbd5e1] font-semibold">
                  {isStudentMode ? 'Kuis Sekolah' : 'Bonus +5 Focus'}
                </span>
              </div>
              <div className="p-4 flex flex-col gap-3">
                <p className="text-xs sm:text-sm font-semibold text-[#FFFFFF] leading-snug">
                  {quiz.question}
                </p>
                <div className="flex flex-col gap-2">
                  {quiz.options.map((opt, idx) => {
                    const selected = quizSelected === idx;
                    const rightOpt = idx === quiz.correctIndex;
                    const styleClass = !answered
                      ? 'k3-btn k3-btn-blue text-[#FFFFFF]'
                      : rightOpt
                        ? 'k3-btn k3-btn-green text-[#052e23] font-bold'
                        : selected
                          ? 'k3-btn k3-btn-red text-[#FFFFFF]'
                          : 'k3-btn k3-btn-slate opacity-60 text-[#E2E8F0]';
                    return (
                      <button
                        key={opt}
                        type="button"
                        disabled={answered}
                        data-testid={`quiz-option-${idx}`}
                        onClick={() => {
                          if (answered || quizAnsweredRef.current) return;
                          quizAnsweredRef.current = true;
                          setQuizSelected(idx);
                          onQuizAnswer(idx === quiz.correctIndex);
                        }}
                        className={`${styleClass} w-full px-3 py-2.5 rounded-lg text-left text-xs leading-snug flex items-start gap-2 cursor-pointer`}
                      >
                        <span className="font-mono-num font-bold shrink-0">
                          {String.fromCharCode(65 + idx)}.
                        </span>
                        <span>{opt}</span>
                      </button>
                    );
                  })}
                </div>
                {answered && (
                  <div
                    className={`rounded-lg border p-2.5 text-[11px] leading-snug ${
                      isCorrect
                        ? 'bg-[#10b981]/20 border-[#10b981]/55 text-[#d1fae5]'
                        : 'bg-[#D92D20]/20 border-[#D92D20]/55 text-[#fee2e2]'
                    }`}
                  >
                    <div className="font-bold mb-0.5">
                      {isCorrect
                        ? isStudentMode
                          ? 'Benar! Hebat.'
                          : 'Benar! (+5 Fokus)'
                        : 'Salah.'}
                    </div>
                    <div>{quiz.explanation}</div>
                  </div>
                )}
                {answered && (
                  <button
                    type="button"
                    data-testid="quiz-continue-btn"
                    onClick={onQuizClose}
                    className="k3-btn k3-btn-amber w-full py-2.5 rounded-xl text-xs sm:text-sm font-bold cursor-pointer"
                  >
                    Lanjut Evakuasi
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* VICTORY / GAME OVER MODAL */}
      {(mode === 'victory' || mode === 'gameover') && stats && (
        <div
          className={`fixed inset-0 z-30 bg-[#091220]/86 flex items-center justify-center pointer-events-auto ui-overlay-enter ${
            isCompactLandscape ? 'p-1.5' : 'p-2 sm:p-4'
          }`}
        >
          <div
            data-testid="results-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Hasil evaluasi simulasi"
            className={`w-full max-w-2xl k3-panel rounded-xl overflow-hidden flex flex-col ui-modal-enter ${
              isCompactLandscape ? 'max-h-[96dvh]' : 'max-h-[94dvh] sm:max-h-[92dvh]'
            }`}
          >
            {/* Compact Sticky Header */}
            <div
              className={`bg-[#16263c]/92 border-b border-slate-400/25 flex items-center justify-between gap-2.5 shrink-0 ${
                isCompactLandscape ? 'px-3 py-1.5' : 'px-3.5 py-2.5 sm:px-5 sm:py-3'
              }`}
            >
              <div className="min-w-0">
                <div className="text-[10.5px] sm:text-[11px] font-semibold text-[#E2E8F0] leading-tight truncate">
                  {statsIsStudent
                    ? `Sekolah 1 Lantai (8 Kelas) · ${getStudentGradeConfig(stats.studentGrade ?? studentGrade).label} · ${magLabel}`
                    : statsIsTsunami
                      ? `Pesisir Pantai → Perbukitan · ${magLabel} · Mode Tsunami`
                      : statsIsHouse
                        ? `Rumah Keluarga 1 Lantai · M ${Math.max(stats.peakMagnitude || 0, targetMagnitude).toFixed(1)} · Mode Rumah`
                        : `Gedung 5 Lantai · ${magLabel} · ${getChallengeModeConfig(stats.challengeMode ?? challengeMode).label}`}
                </div>
                <h2
                  className={`font-display font-bold tracking-wide leading-tight truncate mt-0.5 ${
                    isCompactLandscape ? 'text-base sm:text-lg' : 'text-lg sm:text-2xl'
                  } ${stats.completed ? 'text-[#6ee7b7]' : 'text-[#ff8e86]'}`}
                >
                  {statsIsStudent
                    ? 'Rapor Kesiapsiagaan Pelajar'
                    : statsIsTsunami
                      ? stats.completed
                        ? 'Titik Kumpul Bukit Tercapai'
                        : 'Evakuasi Tsunami Gagal'
                      : statsIsHouse
                        ? stats.completed
                          ? 'Keluarga Selamat di Halaman'
                          : 'Evakuasi Rumah Belum Selesai'
                        : stats.completed
                          ? 'Titik Kumpul Tercapai'
                          : 'Evakuasi Gagal'}
                </h2>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <div
                  data-testid="final-rank-badge"
                  className={`rounded-lg flex flex-col items-center justify-center shrink-0 ${
                    isCompactLandscape
                      ? 'min-w-[46px] px-1.5 h-9'
                      : 'min-w-[48px] px-1.5 h-10 sm:min-w-[54px] sm:h-11'
                  } ${
                    stats.safetyRank === 'S'
                      ? 'k3-btn-green'
                      : stats.safetyRank === 'A'
                        ? 'k3-btn-amber'
                        : stats.safetyRank === 'B'
                          ? 'k3-btn-blue'
                          : 'k3-btn-red'
                  }`}
                >
                  <span className="text-[7px] sm:text-[7.5px] uppercase tracking-tight leading-none opacity-90">
                    Peringkat
                  </span>
                  <span
                    className={`font-display font-extrabold leading-none mt-0.5 ${
                      isCompactLandscape ? 'text-base' : 'text-lg sm:text-2xl'
                    }`}
                  >
                    {stats.safetyRank}
                  </span>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-[9.5px] text-[#E2E8F0] leading-tight">Skor</div>
                  <div
                    className={`font-mono-num font-bold text-[#f59e0b] leading-none ${
                      isCompactLandscape ? 'text-lg' : 'text-xl sm:text-2xl'
                    }`}
                  >
                    {stats.safetyScore}
                  </div>
                  <div className="text-[9.5px] font-semibold text-[#FFFFFF] leading-tight mt-0.5">
                    {stats.safetyGrade}
                  </div>
                </div>
              </div>
            </div>

            {/* Unified Scrollable Body: Summary scrolls cleanly away, 1-row Tab Bar sticks at top */}
            <div
              data-scrollable="true"
              className="flex-1 min-h-0 overflow-y-auto touch-pan-y overscroll-contain"
            >
              {/* Compact Summary Metrics Strip (scrolls smoothly on portrait HP/Tablet so content gets full height) */}
              <div className="px-3.5 pt-2.5 pb-2 sm:px-5 sm:pt-3 bg-[#0f1b2d]/65">
                <div
                  className={`grid gap-1.5 ${
                    statsIsTsunami ? 'grid-cols-4' : 'grid-cols-3 sm:grid-cols-6'
                  }`}
                >
                  <div className="k3-recess rounded-lg px-2 py-1">
                    <div className="text-[9.5px] sm:text-[10px] text-[#E2E8F0]/80 leading-tight truncate">
                      Waktu
                    </div>
                    <div className="font-mono-num text-xs sm:text-sm font-semibold text-[#FFFFFF]">
                      {formatTimeMMSS(stats.survivedTime)}
                    </div>
                  </div>
                  <div className="k3-recess rounded-lg px-2 py-1">
                    <div className="text-[9.5px] sm:text-[10px] text-[#E2E8F0]/80 leading-tight truncate">
                      {statsIsStudent ? 'Jenjang' : 'HP Akhir'}
                    </div>
                    <div className="font-mono-num text-xs sm:text-sm font-semibold text-[#FFFFFF]">
                      {statsIsStudent
                        ? getStudentGradeConfig(stats.studentGrade ?? studentGrade).shortLabel
                        : `${Math.round(stats.finalHealth)}%`}
                    </div>
                  </div>
                  {!statsIsTsunami && (
                    <>
                      <div className="k3-recess rounded-lg px-2 py-1">
                        <div className="text-[9.5px] sm:text-[10px] text-[#E2E8F0]/80 leading-tight truncate">
                          Fokus
                        </div>
                        <div className="font-mono-num text-xs sm:text-sm font-semibold text-[#6ee7b7]">
                          {Math.round(stats.finalFocus)}%
                        </div>
                      </div>
                      <div className="k3-recess rounded-lg px-2 py-1">
                        <div className="text-[9.5px] sm:text-[10px] text-[#E2E8F0]/80 leading-tight truncate">
                          Berlindung
                        </div>
                        <div className="font-mono-num text-xs sm:text-sm font-semibold text-[#FFFFFF]">
                          {stats.shelterAccuracy}%
                        </div>
                      </div>
                    </>
                  )}
                  <div className="k3-recess rounded-lg px-2 py-1">
                    <div className="text-[9.5px] sm:text-[10px] text-[#E2E8F0]/80 leading-tight truncate">
                      {statsIsStudent
                        ? 'Teman'
                        : statsIsTsunami
                          ? 'Warga'
                          : statsIsHouse
                            ? 'Keluarga'
                            : 'Rekan'}
                    </div>
                    <div className="font-mono-num text-xs sm:text-sm font-semibold text-[#6ee7b7]">
                      {stats.npcsSaved}/{stats.npcsTotal}
                    </div>
                  </div>
                  <div className="k3-recess rounded-lg px-2 py-1">
                    <div className="text-[9.5px] sm:text-[10px] text-[#E2E8F0]/80 leading-tight truncate">
                      {statsIsStudent
                        ? 'Tugas'
                        : statsIsTsunami
                          ? 'Kuis'
                          : statsIsHouse
                            ? 'Aman'
                            : 'Bahaya'}
                    </div>
                    <div className="font-mono-num text-xs sm:text-sm font-semibold text-[#f59e0b]">
                      {statsIsTsunami
                        ? `${stats.quizCorrect ?? 0}/${Math.max(TSUNAMI_QUIZ_BANK.length, stats.quizTotal ?? 0)}`
                        : `${stats.hazardsCleared}/${stats.hazardsTotal}`}
                    </div>
                  </div>
                </div>

                {/* Compact Extra Stats Row (Kuis / Bonus Peran / Waktu / Rekor) */}
                {(!statsIsTsunami ||
                  (stats.roleBonus ?? 0) > 0 ||
                  (stats.timeBonus ?? 0) > 0 ||
                  (stats.hazardsSpotTotal ?? 0) > 0 ||
                  recordFlags?.isNewBestScore ||
                  recordFlags?.isNewBestTime) && (
                  <div className="flex flex-wrap items-center gap-1.5 mt-1.5 text-[10px] font-mono-num">
                    {!statsIsTsunami && (
                      <span className="k3-recess rounded px-2 py-0.5 text-[#E2E8F0]">
                        Kuis:{' '}
                        <strong className="text-[#f59e0b]">
                          {stats.quizCorrect ?? 0}/{stats.quizTotal ?? 0}
                        </strong>
                      </span>
                    )}
                    {(stats.roleBonus ?? 0) > 0 && (
                      <span className="k3-recess rounded px-2 py-0.5 text-[#6ee7b7]">
                        Bonus Peran: +{stats.roleBonus}
                      </span>
                    )}
                    {(stats.timeBonus ?? 0) > 0 && (
                      <span className="k3-recess rounded px-2 py-0.5 text-[#cbd5e1]">
                        Bonus Waktu: +{stats.timeBonus}
                      </span>
                    )}
                    {(stats.hazardsSpotTotal ?? 0) > 0 && (
                      <span className="k3-recess rounded px-2 py-0.5 text-[#fef08a]">
                        Cek Ruangan: {stats.hazardsSpotted ?? 0}/{stats.hazardsSpotTotal}
                      </span>
                    )}
                    {(recordFlags?.isNewBestScore || recordFlags?.isNewBestTime) && (
                      <span className="k3-recess rounded px-2 py-0.5 text-[#6ee7b7] border border-[#10b981]/55 font-bold">
                        {recordFlags.isNewBestScore && recordFlags.isNewBestTime
                          ? 'REKOR SKOR & WAKTU BARU'
                          : recordFlags.isNewBestScore
                            ? 'REKOR SKOR BARU'
                            : 'REKOR WAKTU BARU'}
                      </span>
                    )}
                  </div>
                )}

                {/* Compact Earned K3 Badges Strip */}
                {unlockedBadges.length > 0 && (
                  <div
                    data-testid="k3-badges-strip"
                    className="flex flex-wrap items-center gap-1.5 mt-1.5"
                  >
                    <span className="text-[10px] font-semibold text-[#cbd5e1] inline-flex items-center gap-1 mr-0.5">
                      <Award className="w-3 h-3 text-[#f59e0b]" />
                      Lencana ({unlockedBadges.length}/{K3_BADGES.length}):
                    </span>
                    {K3_BADGES.filter((b) => unlockedBadges.includes(b.id)).map((b) => {
                      const isNew = lastRunBadges.includes(b.id);
                      return (
                        <span
                          key={b.id}
                          title={b.desc}
                          className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${
                            isNew
                              ? 'bg-[#F5A623]/22 border-[#F5A623]/75 text-[#fef08a]'
                              : 'bg-[#0f1b2d]/80 border-white/15 text-[#E2E8F0]'
                          }`}
                        >
                          {b.title}
                        </span>
                      );
                    })}
                  </div>
                )}

                {/* Collapsible Daily Target Strip (1 compact bar on portrait HP/Tablet, tap to expand) */}
                {dailyMissions.length > 0 && (
                  <div
                    data-testid="results-daily-strip"
                    className="mt-1.5 k3-recess rounded-lg border border-[#F5A623]/30 overflow-hidden"
                  >
                    <button
                      type="button"
                      aria-expanded={resultsDailyOpen}
                      onClick={() => setResultsDailyOpen((prev) => !prev)}
                      className="w-full px-2.5 py-1.5 flex items-center justify-between gap-2 text-[10.5px] cursor-pointer text-left"
                    >
                      <span className="inline-flex items-center gap-1 font-bold text-[#fef08a]">
                        <Target className="w-3 h-3 text-[#f59e0b] shrink-0" />
                        Misi Harian: {dailyDoneCount}/{dailyMissions.length}
                      </span>
                      <span className="inline-flex items-center gap-1.5 font-mono-num font-bold text-[#6ee7b7] shrink-0">
                        <span>Beruntun {dailyState?.streakDays ?? 0} hari</span>
                        <ChevronDown
                          className={`w-3.5 h-3.5 text-[#cbd5e1] transition-transform duration-200 ${
                            resultsDailyOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </span>
                    </button>
                    {resultsDailyOpen && (
                      <div className="px-2 pb-2 grid grid-cols-1 sm:grid-cols-3 gap-1 border-t border-white/10 pt-1.5">
                        {dailyMissions.map((m) => {
                          const justDone = newlyCompletedDailyIds.includes(m.id);
                          return (
                            <div
                              key={m.id}
                              className={`px-2 py-1 rounded text-[10px] flex items-center justify-between gap-1.5 border ${
                                justDone
                                  ? 'bg-[#F5A623]/22 border-[#F5A623]/75 text-[#fef08a] font-semibold'
                                  : m.completed
                                    ? 'bg-[#10b981]/20 border-[#10b981]/45 text-[#bbf7d0]'
                                    : 'bg-[#0f1b2d]/75 border-white/10 text-[#CBD5E1]'
                              }`}
                            >
                              <span className="inline-flex items-center gap-1 min-w-0 truncate">
                                {m.completed && <Check className="w-3 h-3 shrink-0 text-[#4ade80]" />}
                                <span className="truncate">{m.title}</span>
                              </span>
                              <span className="font-mono-num shrink-0">
                                {m.progress}/{m.target}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Sticky Single-Row Horizontal Scrollable Tab Switcher */}
              <div className="sticky top-0 z-10 bg-[#0f1b2d]/98 border-y border-white/12 px-3 sm:px-5 py-1.5">
                <div
                  className="flex flex-nowrap items-center gap-1.5 overflow-x-auto k3-no-scrollbar"
                  role="tablist"
                  aria-label="Detail hasil evakuasi"
                >
                  <button
                    type="button"
                    role="tab"
                    data-testid="tab-evaluasi"
                    aria-selected={resultTab === 'evaluasi'}
                    onClick={() => setResultTab('evaluasi')}
                    className={`shrink-0 py-1.5 px-2.5 rounded-lg text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap ${
                      resultTab === 'evaluasi'
                        ? 'k3-btn k3-btn-blue text-[#FFFFFF]'
                        : 'k3-btn k3-btn-slate text-[#E2E8F0]'
                    }`}
                  >
                    Evaluasi ({checklistRows.filter((c) => c.ok).length}/{checklistRows.length})
                  </button>
                  {statsIsStudent && (
                    <button
                      type="button"
                      role="tab"
                      data-testid="tab-struktur"
                      aria-selected={resultTab === 'struktur'}
                      onClick={() => setResultTab('struktur')}
                      className={`shrink-0 py-1.5 px-2.5 rounded-lg text-[11px] font-semibold transition-all cursor-pointer inline-flex items-center justify-center gap-1 whitespace-nowrap ${
                        resultTab === 'struktur'
                          ? 'k3-btn k3-btn-green text-[#052e23] font-bold'
                          : 'k3-btn k3-btn-slate text-[#6ee7b7]'
                      }`}
                    >
                      <Building2 className="w-3 h-3 shrink-0" />
                      Cek Struktur ({structuralSummary.inspectedCount}/{structuralSummary.totalCount})
                    </button>
                  )}
                  <button
                    type="button"
                    role="tab"
                    data-testid="tab-peta"
                    aria-selected={resultTab === 'peta'}
                    onClick={() => setResultTab('peta')}
                    className={`shrink-0 py-1.5 px-2.5 rounded-lg text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap ${
                      resultTab === 'peta'
                        ? 'k3-btn k3-btn-amber font-bold'
                        : 'k3-btn k3-btn-slate text-[#E2E8F0]'
                    }`}
                  >
                    Peta &amp; Rute
                  </button>
                  <button
                    type="button"
                    role="tab"
                    data-testid="tab-log"
                    aria-selected={resultTab === 'log'}
                    onClick={() => setResultTab('log')}
                    className={`shrink-0 py-1.5 px-2.5 rounded-lg text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap ${
                      resultTab === 'log'
                        ? 'k3-btn k3-btn-blue text-[#FFFFFF]'
                        : 'k3-btn k3-btn-slate text-[#E2E8F0]'
                    }`}
                  >
                    Log ({stats.decisionLog?.length ?? 0})
                  </button>
                  <button
                    type="button"
                    role="tab"
                    data-testid="tab-timeline"
                    aria-selected={resultTab === 'timeline'}
                    onClick={() => setResultTab('timeline')}
                    className={`shrink-0 py-1.5 px-2.5 rounded-lg text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap ${
                      resultTab === 'timeline'
                        ? 'k3-btn k3-btn-amber font-bold'
                        : 'k3-btn k3-btn-slate text-[#E2E8F0]'
                    }`}
                  >
                    Linimasa ({stats.timeline?.length ?? 0})
                  </button>
                  {!statsIsTsunami && (
                    <button
                      type="button"
                      role="tab"
                      data-testid="tab-splits"
                      aria-selected={resultTab === 'splits'}
                      onClick={() => setResultTab('splits')}
                      className={`shrink-0 py-1.5 px-2.5 rounded-lg text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap ${
                        resultTab === 'splits'
                          ? 'k3-btn k3-btn-blue text-[#FFFFFF]'
                          : 'k3-btn k3-btn-slate text-[#E2E8F0]'
                      }`}
                    >
                      Split 10m ({stats.splitTimes?.length ?? 0})
                    </button>
                  )}
                  <button
                    type="button"
                    role="tab"
                    data-testid="tab-checklist"
                    aria-selected={resultTab === 'checklist'}
                    onClick={() => setResultTab('checklist')}
                    className={`shrink-0 py-1.5 px-2.5 rounded-lg text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap ${
                      resultTab === 'checklist'
                        ? 'k3-btn k3-btn-green text-[#052e23]'
                        : 'k3-btn k3-btn-slate text-[#e2e8f0]'
                    }`}
                  >
                    Checklist ({activePrepChecklist.filter((i) => prepChecks[i.id]).length}/{activePrepChecklist.length})
                  </button>
                  <button
                    type="button"
                    role="tab"
                    data-testid="tab-adaptive-quiz"
                    aria-selected={resultTab === 'kuis'}
                    onClick={() => setResultTab('kuis')}
                    className={`shrink-0 py-1.5 px-2.5 rounded-lg text-[11px] font-semibold transition-all cursor-pointer inline-flex items-center justify-center gap-1 whitespace-nowrap ${
                      resultTab === 'kuis'
                        ? 'k3-btn k3-btn-amber font-bold'
                        : 'k3-btn k3-btn-slate text-[#fbbf24]'
                    }`}
                  >
                    <HelpCircle className="w-3 h-3 shrink-0" />
                    Kuis ({Object.keys(postRunQuizAnswers).length}/{adaptiveQuiz.length})
                  </button>
                </div>
              </div>

              {/* Active Tab Content */}
              <div className="px-3.5 py-2.5 sm:px-5 sm:py-3.5">
              {resultTab === 'struktur' && statsIsStudent ? (
                <div data-testid="structural-inspection-section" className="flex flex-col gap-3 ui-panel-swap">
                  <div className="k3-recess rounded-lg px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold text-[#6ee7b7] flex items-center gap-1.5">
                        <Building2 className="w-3.5 h-3.5 shrink-0" />
                        <span>Panduan Cek Keamanan Struktur Sekolah</span>
                      </div>
                      <div className="text-[11px] text-[#cbd5e1]">
                        Periksa 5 bagian bangunan sekolah sebelum memutuskan apakah kelas boleh dimasuki kembali.
                      </div>
                    </div>
                    <span className="font-mono-num text-xs font-bold px-2 py-1 rounded bg-[#0f1b2d] border border-[#10b981]/40 text-[#a7f3d0] shrink-0">
                      {structuralSummary.inspectedCount}/{structuralSummary.totalCount} Diperiksa
                    </span>
                  </div>

                  {/* Stepper Dots (1..5) */}
                  <div className="grid grid-cols-5 gap-1.5" role="group" aria-label="Titik pemeriksaan struktur sekolah">
                    {SCHOOL_STRUCTURAL_CHECKS.map((chk, idx) => {
                      const picked = structuralAnswers[chk.id];
                      const isActive = idx === structuralStepIdx;
                      const isRight = picked && picked === chk.expectedCondition;
                      return (
                        <button
                          key={chk.id}
                          type="button"
                          data-testid={`struct-step-${idx}`}
                          onClick={() => setStructuralStepIdx(idx)}
                          className={`py-1.5 px-1 rounded-lg text-[10.5px] font-bold border transition-all cursor-pointer flex items-center justify-center gap-1 ${
                            isActive
                              ? 'bg-[#213754] border-[#38bdf8] text-white'
                              : picked
                                ? isRight
                                  ? 'bg-[#10b981]/18 border-[#10b981]/50 text-[#a7f3d0]'
                                  : 'bg-[#f59e0b]/18 border-[#f59e0b]/50 text-[#fde68a]'
                                : 'bg-[#0f1b2d]/70 border-white/15 text-[#94a3b8]'
                          }`}
                        >
                          <span className="font-mono-num">{idx + 1}</span>
                          {picked && <Check className="w-3 h-3 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>

                  {structuralSummary.completedAll && (
                    <div
                      data-testid="structural-verdict-card"
                      className="rounded-xl border p-3.5 flex flex-col gap-2 ui-panel-swap"
                      style={{
                        borderColor:
                          structuralSummary.verdict === 'terlarang'
                            ? colorblindMode
                              ? '#d55e00'
                              : '#ef4444'
                            : structuralSummary.verdict === 'layak'
                              ? colorblindMode
                                ? '#56b4e9'
                                : '#10b981'
                              : '#f59e0b',
                        backgroundColor:
                          structuralSummary.verdict === 'terlarang'
                            ? colorblindMode
                              ? 'rgba(213, 94, 0, 0.16)'
                              : 'rgba(239, 68, 68, 0.14)'
                            : 'rgba(16, 185, 129, 0.14)',
                      }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs sm:text-sm font-extrabold text-white flex items-center gap-1.5">
                          <ShieldAlert className="w-4 h-4 text-[#fbbf24] shrink-0" />
                          <span>{structuralSummary.verdictTitle}</span>
                        </div>
                        <span className="font-mono-num text-[11px] font-bold px-2 py-0.5 rounded bg-black/35 text-[#fef08a]">
                          Ketepatan {structuralSummary.correctCount}/{structuralSummary.totalCount} ({structuralSummary.accuracyPct}%)
                        </span>
                      </div>
                      <p className="text-[11.5px] text-[#E2E8F0] leading-snug">
                        {structuralSummary.verdictSummary}
                      </p>
                      <div className="flex flex-col gap-1 pt-1 border-t border-white/10">
                        {structuralSummary.nextActionSteps.map((stepText) => (
                          <div
                            key={stepText}
                            className="text-[11px] text-[#cbd5e1] flex items-start gap-1.5 leading-snug"
                          >
                            <CheckSquare className="w-3.5 h-3.5 text-[#6ee7b7] shrink-0 mt-0.5" />
                            <span>{stepText}</span>
                          </div>
                        ))}
                      </div>
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setStructuralAnswers({});
                            setStructuralStepIdx(0);
                          }}
                          className="k3-btn k3-btn-slate px-3 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer inline-flex items-center gap-1.5"
                        >
                          <RotateCw className="w-3 h-3" />
                          Ulangi Cek Struktur
                        </button>
                      </div>
                    </div>
                  )}

                  {(() => {
                    const activeCheck =
                      SCHOOL_STRUCTURAL_CHECKS[structuralStepIdx] ?? SCHOOL_STRUCTURAL_CHECKS[0];
                    const picked = structuralAnswers[activeCheck.id];
                    const answered = picked !== undefined;
                    const isCorrect = picked === activeCheck.expectedCondition;
                    const conditionChoices: StructuralCondition[] = ['safe', 'minor_repair', 'unsafe'];

                    return (
                      <div className="rounded-xl border border-slate-400/25 bg-[#0f1b2d]/80 p-3.5 flex flex-col gap-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[#38bdf8]/15 text-[#7dd3fc] border border-[#38bdf8]/35">
                            {activeCheck.elementTag}
                          </span>
                          <span className="text-[10.5px] font-mono-num text-[#94a3b8]">
                            Titik {structuralStepIdx + 1} dari {SCHOOL_STRUCTURAL_CHECKS.length}
                          </span>
                        </div>
                        <div>
                          <div className="text-sm font-bold text-white leading-snug">
                            {activeCheck.zoneName}
                          </div>
                          <div className="mt-1.5 rounded-lg bg-[#16263c]/85 border border-white/10 px-3 py-2 text-xs text-[#E2E8F0] leading-relaxed">
                            <span className="font-semibold text-[#fbbf24]">Temuan lapangan: </span>
                            {activeCheck.observation}
                          </div>
                        </div>

                        <div className="text-[11px] font-semibold text-[#cbd5e1]">
                          Pilih status keamanan bagian ini:
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          {conditionChoices.map((cond) => {
                            const style = getStructuralConditionStyle(cond, colorblindMode);
                            const isPicked = picked === cond;
                            return (
                              <button
                                key={cond}
                                type="button"
                                data-testid={`struct-choice-${activeCheck.id}-${cond}`}
                                onClick={() =>
                                  setStructuralAnswers((prev) => ({
                                    ...prev,
                                    [activeCheck.id]: cond,
                                  }))
                                }
                                className="k3-btn px-3 py-2 rounded-lg text-xs font-bold border text-left sm:text-center cursor-pointer transition-all"
                                style={{
                                  borderColor: isPicked ? style.borderColor : 'rgba(148, 163, 184, 0.28)',
                                  backgroundColor: isPicked ? style.bgColor : 'rgba(15, 27, 45, 0.78)',
                                  color: isPicked ? style.textColor : '#E2E8F0',
                                }}
                              >
                                {style.label}
                              </button>
                            );
                          })}
                        </div>

                        {answered && (
                          <div
                            data-testid="struct-step-feedback"
                            className="rounded-lg px-3 py-2 text-[11px] leading-snug border"
                            style={
                              isCorrect
                                ? {
                                    borderColor: colorblindMode ? '#56b4e9' : 'rgba(16, 185, 129, 0.5)',
                                    backgroundColor: colorblindMode
                                      ? 'rgba(86, 180, 233, 0.14)'
                                      : 'rgba(16, 185, 129, 0.14)',
                                    color: colorblindMode ? '#e0f2fe' : '#a7f3d0',
                                  }
                                : {
                                    borderColor: colorblindMode ? '#e69f00' : 'rgba(245, 158, 11, 0.5)',
                                    backgroundColor: colorblindMode
                                      ? 'rgba(230, 159, 0, 0.15)'
                                      : 'rgba(245, 158, 11, 0.15)',
                                    color: '#fef3c7',
                                  }
                            }
                          >
                            <span className="font-bold mr-1">
                              {isCorrect
                                ? 'Penilaian tepat!'
                                : `Status yang tepat: ${getStructuralConditionStyle(activeCheck.expectedCondition, colorblindMode).label}.`}
                            </span>
                            {activeCheck.explanation}
                          </div>
                        )}

                        <div className="flex items-center justify-between gap-2 pt-1">
                          <button
                            type="button"
                            disabled={structuralStepIdx === 0}
                            onClick={() => setStructuralStepIdx((idx) => Math.max(0, idx - 1))}
                            className="k3-btn k3-btn-slate px-3 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-default"
                          >
                            Sebelumnya
                          </button>
                          <button
                            type="button"
                            data-testid="struct-next-btn"
                            disabled={structuralStepIdx >= SCHOOL_STRUCTURAL_CHECKS.length - 1}
                            onClick={() =>
                              setStructuralStepIdx((idx) =>
                                Math.min(SCHOOL_STRUCTURAL_CHECKS.length - 1, idx + 1),
                              )
                            }
                            className="k3-btn k3-btn-blue px-3 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-default"
                          >
                            Titik Berikutnya
                          </button>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              ) : resultTab === 'kuis' ? (
                <div data-testid="adaptive-quiz-section" className="flex flex-col gap-3 ui-panel-swap">
                  <div className="k3-recess rounded-lg px-3 py-2 flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold text-[#fbbf24]">
                        Kuis Keselamatan
                      </div>
                      <div className="text-[11px] text-[#cbd5e1]">
                        Ulasan singkat dari simulasi yang baru kamu jalani.
                      </div>
                    </div>
                    <span className="font-mono-num text-xs font-bold px-2 py-1 rounded bg-[#0f1b2d] border border-[#f59e0b]/40 text-[#fde68a] shrink-0">
                      Benar{' '}
                      {
                        adaptiveQuiz.filter(
                          (q) => postRunQuizAnswers[q.id] === q.correctIndex,
                        ).length
                      }
                      /{adaptiveQuiz.length}
                    </span>
                  </div>
                  {adaptiveQuiz.map((q, qi) => {
                    const picked = postRunQuizAnswers[q.id];
                    const answered = picked !== undefined;
                    const isRight = picked === q.correctIndex;
                    return (
                      <div
                        key={q.id}
                        className="rounded-xl border border-slate-400/20 bg-[#0f1b2d]/75 p-3 flex flex-col gap-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[#f59e0b]/15 text-[#fbbf24] border border-[#f59e0b]/30">
                            {q.tag}
                          </span>
                          <span className="text-[10px] font-mono-num text-[#94a3b8]">
                            Soal {qi + 1}/{adaptiveQuiz.length}
                          </span>
                        </div>
                        <p className="text-xs sm:text-sm font-semibold text-white leading-snug">
                          {q.question}
                        </p>
                        <div className="flex flex-col gap-1.5">
                          {q.options.map((opt, oi) => {
                            const isPicked = picked === oi;
                            const isCorrectOpt = oi === q.correctIndex;
                            const optClass = !answered
                              ? 'k3-btn k3-btn-blue text-[#e2e8f0]'
                              : isCorrectOpt
                                ? 'k3-btn k3-btn-green text-[#052e23] font-bold'
                                : isPicked
                                  ? 'k3-btn k3-btn-red text-white'
                                  : 'k3-btn k3-btn-slate opacity-60 text-[#cbd5e1]';
                            return (
                              <button
                                key={oi}
                                type="button"
                                disabled={answered}
                                data-testid={`adaptive-quiz-opt-${qi}-${oi}`}
                                onClick={() =>
                                  setPostRunQuizAnswers((prev) => ({
                                    ...prev,
                                    [q.id]: oi,
                                  }))
                                }
                                className={`w-full text-left px-3 py-2 rounded-lg text-[11px] sm:text-xs leading-snug cursor-pointer disabled:cursor-default ${optClass}`}
                              >
                                {opt}
                              </button>
                            );
                          })}
                        </div>
                        {answered && (
                          <div
                            className={`rounded-lg px-2.5 py-2 text-[11px] leading-snug border ${
                              isRight
                                ? 'bg-[#10b981]/15 border-[#10b981]/35 text-[#a7f3d0]'
                                : 'bg-[#ef4444]/15 border-[#ef4444]/35 text-[#fecaca]'
                            }`}
                          >
                            <span className="font-bold mr-1">
                              {isRight ? 'Tepat!' : 'Kurang tepat.'}
                            </span>
                            {q.explanation}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : resultTab === 'peta' ? (
                <RouteReplayMap
                  stats={stats}
                  hazardPoints={stats.hazardMap ?? []}
                  hazardSummary={getHazardMapSummary(stats.hazardMap)}
                  selectedHazardId={selectedHazardId}
                  onSelectHazardId={(id) => setSelectedHazardId(id)}
                  colorblindMode={colorblindMode}
                  isTsunami={statsIsTsunami}
                  isHouse={statsIsHouse}
                  isStudent={statsIsStudent}
                />
              ) : resultTab === 'timeline' ? (
                <div data-testid="mistake-timeline-section" className="flex flex-col gap-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-0.5">
                    <span className="text-xs font-semibold text-[#f59e0b]">
                      Linimasa Kejadian &amp; Kesalahan Evakuasi
                    </span>
                    <button
                      type="button"
                      data-testid="timeline-filter-mistakes"
                      onClick={() => setTimelineOnlyMistakes((v) => !v)}
                      className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer border transition-colors ${
                        timelineOnlyMistakes
                          ? 'bg-[#D92D20]/30 border-[#f87171] text-[#fecaca]'
                          : 'bg-[#0f1b2d]/80 border-white/20 text-[#E2E8F0]'
                      }`}
                    >
                      {timelineOnlyMistakes ? 'Hanya Kesalahan' : 'Tampilkan Semua'}
                    </button>
                  </div>
                  {(() => {
                    const rawEvents = stats.timeline ?? [];
                    const filtered = timelineOnlyMistakes
                      ? rawEvents.filter((ev) => ev.kind === 'mistake')
                      : rawEvents;
                    if (filtered.length === 0) {
                      return (
                        <div className="rounded-lg border border-white/15 bg-[#0f1b2d]/65 px-3 py-4 text-center text-xs text-[#E2E8F0]/80">
                          {timelineOnlyMistakes
                            ? 'Tidak ada kesalahan tercatat.'
                            : 'Belum ada catatan pada sesi ini.'}
                        </div>
                      );
                    }
                    return filtered.map((ev, idx) => {
                      const badgeText =
                        ev.kind === 'mistake'
                          ? 'Kesalahan'
                          : ev.kind === 'rescue'
                            ? 'Penyelamatan'
                            : ev.kind === 'prep'
                              ? 'Kesiapan'
                              : 'Tahap Aman';
                      const cardCls =
                        ev.kind === 'mistake'
                          ? colorblindMode
                            ? 'bg-[#5c2c00]/45 border-[#e69f00]'
                            : 'bg-[#D92D20]/16 border-[#D92D20]/50'
                          : ev.kind === 'rescue'
                            ? colorblindMode
                              ? 'bg-[#0b3b5c]/55 border-[#56b4e9]'
                              : 'bg-[#38bdf8]/18 border-[#38a3ff]/50'
                            : ev.kind === 'prep'
                              ? 'bg-[#F5A623]/14 border-[#F5A623]/45'
                              : 'bg-[#10b981]/15 border-[#10b981]/45';
                      const badgeCls =
                        ev.kind === 'mistake'
                          ? colorblindMode
                            ? 'bg-[#e69f00]/30 text-[#ffedd5]'
                            : 'bg-[#D92D20]/35 text-[#ff8e86]'
                          : ev.kind === 'rescue'
                            ? colorblindMode
                              ? 'bg-[#56b4e9]/30 text-[#e0f2fe]'
                              : 'bg-slate-600/35 text-[#cbd5e1]'
                            : ev.kind === 'prep'
                              ? 'bg-[#F5A623]/30 text-[#fde047]'
                              : 'bg-[#10b981]/35 text-[#6ee7b7]';
                      return (
                        <div
                          key={`${ev.id}-${ev.timeSec}-${idx}`}
                          className={`rounded-lg border p-2.5 text-xs leading-snug ${cardCls}`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-0.5">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="font-mono-num text-[11px] font-bold text-[#f59e0b] shrink-0">
                                {formatTimeMMSS(ev.timeSec)}
                              </span>
                              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-black/30 text-[#E2E8F0] shrink-0">
                                {resolveTimelineLocationLabel({
                                  isStudent: statsIsStudent,
                                  isTsunami: statsIsTsunami,
                                  isHouse: statsIsHouse,
                                  floor: ev.floor,
                                })}
                              </span>
                              <span className="font-bold text-[#FFFFFF] truncate">{ev.title}</span>
                            </div>
                            <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded shrink-0 ${badgeCls}`}>
                              {badgeText}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#E2E8F0]/85 leading-snug">
                            {isTouchDevice ? cleanTouchControlText(ev.detail) : ev.detail}
                          </div>
                        </div>
                      );
                    });
                  })()}
                </div>
              ) : resultTab === 'checklist' ? (
                <div data-testid="prep-checklist-section" className="flex flex-col gap-2">
                  <div className="text-xs font-semibold text-[#6ee7b7] mb-1">
                    {statsIsStudent
                      ? 'Checklist Kesiapsiagaan Sekolah'
                      : statsIsTsunami
                        ? 'Checklist Kesiapsiagaan Pesisir'
                        : statsIsHouse
                          ? 'Checklist Kesiapsiagaan Keluarga'
                          : 'Checklist Kesiapsiagaan Gedung'}
                  </div>
                  {activePrepChecklist.map((item) => {
                    const checked = Boolean(prepChecks[item.id]);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => togglePrepCheck(item.id)}
                        className={`w-full text-left rounded-lg border p-2.5 flex items-start gap-2.5 transition-colors cursor-pointer ${
                          checked
                            ? 'bg-[#10b981]/18 border-[#10b981]/55'
                            : 'bg-[#0f1b2d]/65 border-white/15 hover:border-slate-400/50'
                        }`}
                      >
                        {checked ? (
                          <CheckSquare className="w-4 h-4 text-[#00c462] shrink-0 mt-0.5" />
                        ) : (
                          <Square className="w-4 h-4 text-[#E2E8F0]/60 shrink-0 mt-0.5" />
                        )}
                        <div className={`text-xs font-semibold leading-snug ${checked ? 'text-[#FFFFFF]' : 'text-[#E2E8F0]'}`}>
                          {item.label}
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : resultTab === 'splits' ? (
                <div data-testid="split-timer-section" className="flex flex-col gap-3">
                  {(() => {
                    const currentSplits = stats.splitTimes ?? [];
                    const pbSplits = bestSplits ?? [];
                    const allDistances = Array.from(
                      new Set([
                        ...currentSplits.map((p) => p.distanceM),
                        ...pbSplits.map((p) => p.distanceM),
                      ]),
                    ).sort((a, b) => a - b);

                    if (allDistances.length === 0) {
                      return (
                        <div className="rounded-lg border border-white/15 bg-[#0f1b2d]/70 p-4 text-center text-xs text-[#E2E8F0]/80">
                          Belum ada data jarak tempuh 10 meter pada sesi ini.
                        </div>
                      );
                    }

                    const curMap = new Map(currentSplits.map((p) => [p.distanceM, p.elapsedSec]));
                    const pbMap = new Map(pbSplits.map((p) => [p.distanceM, p.elapsedSec]));
                    const maxDist = allDistances[allDistances.length - 1];
                    const maxTime = Math.max(
                      10,
                      ...currentSplits.map((p) => p.elapsedSec),
                      ...pbSplits.map((p) => p.elapsedSec),
                    );
                    const chartW = 540;
                    const chartH = 190;
                    const padL = 44;
                    const padR = 16;
                    const padT = 16;
                    const padB = 28;
                    const plotW = chartW - padL - padR;
                    const plotH = chartH - padT - padB;
                    const xOf = (d: number) => padL + (maxDist > 0 ? (d / maxDist) * plotW : 0);
                    const yOf = (t: number) => padT + plotH - (t / maxTime) * plotH;

                    const curLinePts = [
                      { d: 0, t: 0 },
                      ...currentSplits.map((p) => ({ d: p.distanceM, t: p.elapsedSec })),
                    ];
                    const pbLinePts =
                      pbSplits.length > 0
                        ? [{ d: 0, t: 0 }, ...pbSplits.map((p) => ({ d: p.distanceM, t: p.elapsedSec }))]
                        : [];

                    const toPolyline = (pts: Array<{ d: number; t: number }>) =>
                      pts.map((p) => `${xOf(p.d).toFixed(1)},${yOf(p.t).toFixed(1)}`).join(' ');

                    const yTicks = [0, 0.25, 0.5, 0.75, 1].map((r) => Math.round(maxTime * r));

                    return (
                      <>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="text-xs font-semibold text-[#FFFFFF]">
                              Catatan Waktu per 10 Meter
                            </div>
                            <div className="text-[11px] text-[#E2E8F0]/75">
                              Total jarak tempuh: {stats.distanceTraveled ?? maxDist}m
                            </div>
                          </div>
                          <div className="flex items-center gap-3 text-[11px]">
                            <span className="inline-flex items-center gap-1.5 text-[#38bdf8] font-semibold">
                              <span className="w-3 h-0.5 bg-[#38bdf8] inline-block" />
                              Sesi Ini
                            </span>
                            <span className="inline-flex items-center gap-1.5 text-[#f59e0b] font-semibold">
                              <span className="w-3 h-0 border-t-2 border-dashed border-[#F5A623] inline-block" />
                              Rekor Terbaik
                            </span>
                          </div>
                        </div>

                        <div className="rounded-lg border border-white/15 bg-[#0f1b2d]/85 p-2">
                          <svg
                            data-testid="split-timer-chart"
                            viewBox={`0 0 ${chartW} ${chartH}`}
                            className="w-full h-auto"
                            role="img"
                            aria-label="Grafik perbandingan waktu split evakuasi per 10 meter"
                          >
                            {yTicks.map((tv) => (
                              <g key={tv}>
                                <line
                                  x1={padL}
                                  y1={yOf(tv)}
                                  x2={chartW - padR}
                                  y2={yOf(tv)}
                                  stroke="rgba(255,255,255,0.12)"
                                  strokeWidth="1"
                                />
                                <text
                                  x={padL - 6}
                                  y={yOf(tv) + 3.5}
                                  textAnchor="end"
                                  fill="rgba(226,232,240,0.72)"
                                  fontSize="10"
                                >
                                  {tv}d
                                </text>
                              </g>
                            ))}

                            {allDistances.map((d) => (
                              <text
                                key={d}
                                x={xOf(d)}
                                y={chartH - 8}
                                textAnchor="middle"
                                fill="rgba(226,232,240,0.78)"
                                fontSize="10"
                              >
                                {d}m
                              </text>
                            ))}

                            {pbLinePts.length > 1 && (
                              <polyline
                                data-testid="split-series-pb"
                                fill="none"
                                stroke="#F5A623"
                                strokeWidth="2.2"
                                strokeDasharray="5 4"
                                points={toPolyline(pbLinePts)}
                              />
                            )}
                            {curLinePts.length > 1 && (
                              <polyline
                                data-testid="split-series-current"
                                fill="none"
                                stroke="#38bdf8"
                                strokeWidth="2.6"
                                points={toPolyline(curLinePts)}
                              />
                            )}

                            {pbSplits.map((p) => (
                              <circle
                                key={`pb-${p.distanceM}`}
                                cx={xOf(p.distanceM)}
                                cy={yOf(p.elapsedSec)}
                                r="3.4"
                                fill="#F5A623"
                                stroke="#0f1b2d"
                                strokeWidth="1"
                              />
                            ))}
                            {currentSplits.map((p) => (
                              <circle
                                key={`cur-${p.distanceM}`}
                                cx={xOf(p.distanceM)}
                                cy={yOf(p.elapsedSec)}
                                r="3.8"
                                fill="#38bdf8"
                                stroke="#0f1b2d"
                                strokeWidth="1.2"
                              />
                            ))}
                          </svg>
                        </div>

                        <div className="rounded-lg border border-white/15 overflow-hidden">
                          <div className="grid grid-cols-4 bg-[#16263c] text-[10px] font-semibold uppercase tracking-wide text-[#E2E8F0]/80 px-2.5 py-1.5">
                            <span>Jarak</span>
                            <span className="text-right">Sesi Ini</span>
                            <span className="text-right">Rekor Terbaik</span>
                            <span className="text-right">Selisih</span>
                          </div>
                          <div className="divide-y divide-white/10">
                            {allDistances.map((d) => {
                              const cur = curMap.get(d);
                              const pb = pbMap.get(d);
                              const delta = cur !== undefined && pb !== undefined ? cur - pb : null;
                              return (
                                <div
                                  key={d}
                                  className="grid grid-cols-4 px-2.5 py-1.5 text-[11px] bg-[#0f1b2d]/60 tabular-nums"
                                >
                                  <span className="font-semibold text-[#FFFFFF]">{d} m</span>
                                  <span className="text-right text-[#38bdf8] font-medium">
                                    {cur !== undefined ? `${cur.toFixed(1)}d` : '-'}
                                  </span>
                                  <span className="text-right text-[#f59e0b] font-medium">
                                    {pb !== undefined ? `${pb.toFixed(1)}d` : 'Baru'}
                                  </span>
                                  <span
                                    className={`text-right font-semibold ${
                                      delta === null
                                        ? 'text-[#E2E8F0]/60'
                                        : delta < 0
                                          ? 'text-[#34d399]'
                                          : delta > 0
                                            ? 'text-[#f87171]'
                                            : 'text-[#E2E8F0]'
                                    }`}
                                  >
                                    {delta === null
                                      ? 'Rekor'
                                      : delta === 0
                                        ? '0.0d'
                                        : `${delta > 0 ? '+' : ''}${delta.toFixed(1)}d`}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </>
                    );
                  })()}
                </div>
              ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <div
                  className={resultTab !== 'evaluasi' ? 'hidden md:block' : 'block'}
                >
                  <div className="hidden md:block text-xs font-semibold text-[#FFFFFF] mb-2">
                    Catatan Kesiapsiagaan
                  </div>
                  <div className="flex flex-col gap-1.5">
                    {checklistRows.map((item) => (
                      <div
                        key={item.text}
                        className="flex items-start gap-2 text-[11px] sm:text-xs leading-snug"
                      >
                        {item.ok ? (
                          <CheckSquare className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#10b981] shrink-0 mt-0.5" />
                        ) : (
                          <Square className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#E2E8F0]/55 shrink-0 mt-0.5" />
                        )}
                        <span className={item.ok ? 'text-[#FFFFFF]' : 'text-[#E2E8F0]/75'}>
                          {item.text}
                        </span>
                      </div>
                    ))}
                  </div>
                  {statsIsStudent && (
                    <div className="mt-3 rounded-lg border border-[#10b981]/40 bg-[#10b981]/12 p-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold text-[#6ee7b7]">
                          Langkah Lanjutan Siswa ({structuralSummary.inspectedCount}/{structuralSummary.totalCount})
                        </div>
                        <div className="text-[10.5px] text-[#E2E8F0]/85 leading-snug">
                          Periksa retak kolom, plafon, dan panel listrik sebelum masuk kembali ke kelas.
                        </div>
                      </div>
                      <button
                        type="button"
                        data-testid="open-structural-check-cta"
                        onClick={() => setResultTab('struktur')}
                        className="k3-btn k3-btn-green px-2.5 py-1.5 rounded-lg text-[11px] font-bold shrink-0 cursor-pointer"
                      >
                        Mulai Cek
                      </button>
                    </div>
                  )}
                </div>

                <div
                  data-testid="decision-log-section"
                  className={resultTab !== 'log' ? 'hidden md:block' : 'block'}
                >
                  <div className="hidden md:block text-xs font-semibold text-[#FFFFFF] mb-2">
                    Catatan Keputusanmu
                  </div>
                  {stats.decisionLog && stats.decisionLog.length > 0 ? (
                    <div className="flex flex-col gap-2">
                      {stats.decisionLog.map((entry) => (
                        <div
                          key={entry.id}
                          className={`rounded border p-2 text-[11px] leading-snug ${
                            entry.isSafe
                              ? 'bg-[#10b981]/14 border-[#10b981]/45'
                              : 'bg-[#D92D20]/14 border-[#D92D20]/45'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-0.5">
                            <span className="font-bold text-[#FFFFFF]">{entry.title}</span>
                            <span
                              className={`text-[10px] font-semibold px-1.5 py-0.5 rounded shrink-0 ${
                                entry.isSafe
                                  ? 'bg-[#10b981]/35 text-[#6ee7b7]'
                                  : 'bg-[#D92D20]/35 text-[#ff8e86]'
                              }`}
                            >
                              {entry.isSafe ? 'Aman' : 'Berisiko'}
                            </span>
                          </div>
                          <div className="font-medium text-[#E2E8F0]">{entry.choiceLabel}</div>
                          <div className="text-[#f59e0b] text-[10px] mt-0.5">{entry.impactText}</div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-lg border border-white/15 bg-[#0f1b2d]/65 px-3 py-4 text-center text-xs text-[#E2E8F0]/80">
                      Belum ada catatan keputusan pada sesi ini.
                    </div>
                  )}
                </div>
              </div>
              )}
              </div>
            </div>

            {/* Compact Single-Row Sticky Bottom Action Bar */}
            <div
              className={`shrink-0 border-t border-slate-400/25 bg-[#0f1b2d] flex flex-col ${
                isCompactLandscape ? 'px-3 py-1.5 gap-1' : 'px-3 py-2 sm:px-5 sm:py-2.5 gap-1.5'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-[10.5px] text-[#cbd5e1] font-mono-num">
                <span className="truncate">
                  Skor Terbaik Mode Ini:{' '}
                  <strong className="text-[#FFFFFF]">
                    {modeRecord ? modeRecord.bestScore : campaignProgress.bestScore}
                  </strong>
                </span>
                {modeRecord && modeRecord.bestTime > 0 && (
                  <span className="shrink-0 text-[#6ee7b7]">
                    Tercepat: {formatTimeMMSS(modeRecord.bestTime)}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  data-start="true"
                  onClick={onRestart}
                  className={`k3-btn k3-btn-green w-full px-2.5 text-xs sm:text-sm font-bold rounded-xl cursor-pointer ${
                    isCompactLandscape ? 'py-1.5' : 'py-2'
                  }`}
                >
                  Ulangi
                </button>
                <button
                  type="button"
                  onClick={handleShareScore}
                  className={`k3-btn k3-btn-blue w-full px-2.5 text-xs sm:text-sm font-bold rounded-xl flex items-center justify-center gap-1.5 cursor-pointer ${
                    isCompactLandscape ? 'py-1.5' : 'py-2'
                  }`}
                >
                  <Share2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">
                    {shareCopied ? 'Tersalin' : 'Bagikan'}
                  </span>
                </button>
                <button
                  type="button"
                  data-testid="result-back-to-menu-btn"
                  aria-label="Kembali ke Menu"
                  onClick={() => setExitConfirmSource('result')}
                  className={`k3-btn k3-btn-red w-full px-2.5 text-xs sm:text-sm font-bold rounded-xl cursor-pointer text-center ${
                    isCompactLandscape ? 'py-1.5' : 'py-2'
                  }`}
                >
                  <span className="sm:hidden">Menu</span>
                  <span className="hidden sm:inline">Kembali ke Menu</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Desktop-only Hints Modal */}
      {!isTouchDevice && showHints && (mode === 'title' || mode === 'playing') && (
        <div
          className="fixed inset-0 z-30 bg-[#091220]/72 flex items-center justify-center p-6 pointer-events-auto ui-overlay-enter"
          onClick={() => setShowHints(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Panduan kontrol"
            data-scrollable="true"
            className="w-full max-w-xl max-h-[90dvh] overflow-y-auto k3-panel rounded-xl ui-modal-enter"
            onClick={(e) => e.stopPropagation()}
            data-testid="hints-modal"
          >
            <div className="bg-[#16263c] px-5 py-3.5 border-b border-slate-400/25 flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#FFFFFF]">
                <HelpCircle className="w-4 h-4 text-[#f59e0b]" />
                Panduan Kontrol (Desktop)
              </div>
              <button
                type="button"
                onClick={() => setShowHints(false)}
                aria-label="Tutup panduan"
                className="w-7 h-7 flex items-center justify-center rounded hover:bg-white/10 text-[#E2E8F0] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 grid grid-cols-2 gap-x-5 gap-y-2.5 text-xs">
              {[
                ['WASD / Panah', 'Jalan / bergerak'],
                ['Shift', 'Berlari'],
                ['Mouse', 'Putar arah pandang'],
                ['Scroll / + / - / 0', 'Perbesar / perkecil layar'],
                ['C / Ctrl', 'Merangkak / berdiri'],
                ['E (Tahan)', 'Berlindung di tempat'],
                ['F (Tahan)', 'Pakai alat / bantu orang'],
                ['Q', 'Tenangkan orang panik'],
                ['V', 'Ganti sudut pandang'],
                ['Space', 'Lompat / berdiri'],
                ['P', 'Jeda latihan'],
                ['M', 'Bisukan / nyalakan suara'],
                ['R', 'Ulangi dari awal'],
                ['ESC', 'Tutup / lepas kursor'],
              ].map(([key, label]) => (
                <div key={key} className="flex items-center justify-between gap-2 border-b border-slate-400/20 pb-1.5">
                  <span className="font-mono-num font-semibold text-[#f59e0b] whitespace-nowrap">{key}</span>
                  <span className="text-[#E2E8F0] text-right whitespace-nowrap">{label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Pre-Start Mode Option Confirmation Modal */}
      {mode === 'title' && preStartModalOpen && (
        <PreStartOptionModal
          challengeMode={challengeMode}
          studentGrade={studentGrade}
          houseLighting={houseLighting}
          targetMagnitude={targetMagnitude}
          confirmed={activeTitleOptionConfirmed}
          onConfirmOption={confirmTitleOption}
          onSelectChallengeMode={onSelectChallengeMode}
          onSelectStudentGrade={onSelectStudentGrade}
          onSelectHouseLighting={onSelectHouseLighting}
          onSelectMagnitude={onSelectMagnitude}
          onClose={() => setPreStartModalOpen(false)}
          onConfirmStart={() => {
            setPreStartModalOpen(false);
            onStart();
          }}
        />
      )}

      {/* Two-step Exit Confirmation Modal */}
      {exitConfirmSource && (
        <ReturnMenuConfirmModal
          source={exitConfirmSource}
          modeLabel={
            challengeMode === 'house'
              ? 'Mode Rumah'
              : challengeMode === 'tsunami'
                ? 'Mode Tsunami'
                : isStudentMode
                  ? `Mode Sekolah ${activeGradeConfig.shortLabel}`
                  : 'Gedung 5 Lantai'
          }
          onCancel={() => setExitConfirmSource(null)}
          onConfirm={() => {
            setExitConfirmSource(null);
            onBackToTitle();
          }}
        />
      )}
    </div>
  );
}
