import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Award,
  BarChart3,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Contrast,
  Eye,
  Flame,
  Hand,
  Hammer,
  HeartPulse,
  HelpCircle,
  History,
  Home,
  Info,
  Map as MapIcon,
  Moon,
  Navigation,
  Package,
  Pause,
  Play,
  RotateCw,
  Share2,
  Shield,
  ShieldAlert,
  Square,
  Sun,
  User,
  Users,
  Volume2,
  VolumeX,
  Waves,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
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
import type { ActionPose } from '../game/playerCharacter';
import type { RadioSubtitle } from '../utils/radioAlert';
import { cleanTouchControlText, isMobileTouchLayout } from '../utils/deviceMode';
import GameIcon from './GameIcon';
import type { HudSnapshot, TouchInputState } from './GameScene';
import ShowcaseAnimation from './ShowcaseAnimation';

function renderContextualActionIcon(pose?: ActionPose) {
  const cls = 'w-3.5 h-3.5 shrink-0';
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
        compact ? 'px-2 py-1 w-full' : 'px-2.5 py-1.5 w-[312px] max-w-[38vw]'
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
                    isNorth ? 'text-[#F5A623]' : 'text-[#93c5fd]/85'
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
            .replace(/^Stabilkan\s*&\s*/i, '')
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
      title: 'Saat Guncangan: Drop, Cover, Hold On',
      detail: isTouch
        ? '+2 Focus · Merunduk di kolong meja kokoh & tahan tombol Bertahan sampai reda'
        : '+2 Focus · Merangkak di kolong meja kokoh & tahan Bertahan/E sampai reda',
    },
    {
      index: 1,
      title: 'Evakuasi: Atasi Bahaya & Tanpa Lift',
      detail: isTouch
        ? '+2 Focus · Tahan tombol Aksi untuk dobrak pintu, tutup gas/uap, matikan MCB & APAR'
        : '+2 Focus · Tahan Aksi/F untuk dobrak pintu, tutup gas/uap, matikan MCB & APAR',
    },
    {
      index: 2,
      title: 'Tangga Hijau & Selamatkan Rekan',
      detail: '+2 Focus · Ajak rekan ikut & ikuti panah hijau menuju Titik Kumpul Lt. 1',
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
  const [touchCrouching, setTouchCrouching] = useState(false);
  const [touchHolding, setTouchHolding] = useState(false);
  const [touchInteracting, setTouchInteracting] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const [showHints, setShowHints] = useState(false);
  const [titleHistoryOpenMobile, setTitleHistoryOpenMobile] = useState(false);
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
    'evaluasi' | 'log' | 'timeline' | 'checklist' | 'splits'
  >('evaluasi');
  const [timelineOnlyMistakes, setTimelineOnlyMistakes] = useState(false);
  const [quizSelected, setQuizSelected] = useState<number | null>(null);
  const [prepChecks, setPrepChecks] = useState<Record<string, boolean>>(() =>
    loadPreparednessChecklist(),
  );
  const [objectiveOpen, setObjectiveOpen] = useState<boolean>(() => !detectTouchLayout());
  const prevTouchLayoutRef = useRef<boolean>(detectTouchLayout());
  const [medkitVisible, setMedkitVisible] = useState(false);
  const [joystickKnob, setJoystickKnob] = useState({ x: 0, y: 0 });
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
    setJoystickKnob({ x: 0, y: 0 });
    touchInputRef.current.moveX = 0;
    touchInputRef.current.moveY = 0;
  };

  useEffect(() => {
    const check = () => {
      const touch = detectTouchLayout();
      setIsTouchDevice(touch);
      if (touch) setShowHints(false);
      if (touch !== prevTouchLayoutRef.current) {
        prevTouchLayoutRef.current = touch;
        setObjectiveOpen(!touch);
      }
    };
    check();
    window.addEventListener('resize', check);
    const mq = window.matchMedia?.('(pointer: coarse)');
    mq?.addEventListener?.('change', check);
    return () => {
      window.removeEventListener('resize', check);
      mq?.removeEventListener?.('change', check);
    };
  }, []);

  useEffect(() => {
    if (mode !== 'playing' && mode !== 'title') {
      setShowHints(false);
    }
    if (mode === 'victory' || mode === 'gameover') {
      setResultTab('evaluasi');
    }
    if (mode !== 'playing') {
      setTouchCrouching(false);
      touchInputRef.current.crouching = false;
      resetHoldInput();
      resetInteractInput();
      resetJoyInput();
      lookTouchRef.current = null;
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
    const onWindowBlur = () => {
      resetHoldInput();
      resetInteractInput();
      resetJoyInput();
      lookPointersRef.current.clear();
      lookTouchRef.current = null;
    };
    window.addEventListener('pointerup', onWindowPointerEnd);
    window.addEventListener('pointercancel', onWindowPointerEnd);
    window.addEventListener('blur', onWindowBlur);
    return () => {
      window.removeEventListener('pointerup', onWindowPointerEnd);
      window.removeEventListener('pointercancel', onWindowPointerEnd);
      window.removeEventListener('blur', onWindowBlur);
    };
  }, []);

  useEffect(() => {
    if (mode === 'playing' && hud.elapsed < 0.08 && !hud.isCrouching && touchCrouching) {
      setTouchCrouching(false);
      touchInputRef.current.crouching = false;
    }
  }, [mode, hud.elapsed, hud.isCrouching, touchCrouching, touchInputRef]);

  useEffect(() => {
    setQuizSelected(null);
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
    if (!contextualKey) {
      resetInteractInput();
    } else {
      resetInteractInput();
    }
  }, [contextualKey]);

  // Clear all active touch inputs on window blur / tab switch / visibility change
  useEffect(() => {
    const clearAll = () => {
      resetHoldInput();
      resetInteractInput();
      resetJoyInput();
      lookTouchRef.current = null;
    };
    window.addEventListener('blur', clearAll);
    document.addEventListener('visibilitychange', clearAll);
    return () => {
      window.removeEventListener('blur', clearAll);
      document.removeEventListener('visibilitychange', clearAll);
    };
  }, []);

  useEffect(() => {
    if (!hud.medkitHealedAt) {
      setMedkitVisible(false);
      return;
    }
    const remaining = 3000 - (Date.now() - hud.medkitHealedAt);
    if (remaining <= 0) {
      setMedkitVisible(false);
      return;
    }
    setMedkitVisible(true);
    const t = window.setTimeout(() => setMedkitVisible(false), remaining);
    return () => window.clearTimeout(t);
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
      if (e.key === 'Escape') setShowHints(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showHints]);

  // Mini real-time seismograph (#0072CE normal, #F5A623 warning, #D92D20 peak)
  useEffect(() => {
    if (mode !== 'playing') return;
    let raf = 0;
    let acc = 0;
    let last = performance.now();

    const draw = () => {
      const now = performance.now();
      acc += (now - last) / 1000;
      last = now;

      const canvas = seismoCanvasRef.current;
      const drawInterval = isTouchDevice ? 0.05 : 0.033;
      if (canvas && acc >= drawInterval) {
        acc = 0;
        const hist = seismoHistoryRef.current;
        hist.shift();
        hist.push(seismographValueRef.current);

        const ctx = canvas.getContext('2d');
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

          const isPeak = hud.magnitude >= 5.5;
          const isWarn = hud.magnitude >= 2.5;
          const glowRatio = Math.max(0, Math.min(1, (hud.magnitude - 2.0) / 7.1));
          const strokeColor = isPeak ? '#ff4b40' : isWarn ? '#F5A623' : '#38a3ff';
          const glowColor = isPeak
            ? 'rgba(217, 45, 32, 0.95)'
            : isWarn
              ? 'rgba(245, 166, 35, 0.85)'
              : 'rgba(0, 114, 206, 0.7)';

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
          ctx.strokeStyle = isPeak ? '#ffdad6' : isWarn ? '#ffe5ad' : '#9ad0ff';
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.restore();
        }
      }
      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [mode, hud.magnitude, isTouchDevice, seismographValueRef]);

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
    const maxR = isTouchDevice ? 34 : 38;
    let dx = px - cx;
    let dy = py - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setJoystickKnob({ x: dx, y: dy });
    touchInputRef.current.moveX = dx / maxR;
    touchInputRef.current.moveY = -dy / maxR;
  };

  const handleJoyStart = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (joyOriginRef.current) return; // Ignore second finger touching joystick area
    const rect = e.currentTarget.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    joyOriginRef.current = { id: e.pointerId, cx, cy };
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
    lookPointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!lookTouchRef.current) {
      lookTouchRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
      safeSetPointerCapture(e.currentTarget, e.pointerId);
    }
  };

  const handleLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const pt = lookPointersRef.current.get(e.pointerId);
    if (!pt) return;
    const dx = e.clientX - pt.x;
    const dy = e.clientY - pt.y;
    lookPointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // Multi-touch pinch / multi-finger gesture in look zone: freeze camera look rotation to prevent jerky spin
    if (lookPointersRef.current.size >= 2) {
      return;
    }

    if (lookTouchRef.current?.id === e.pointerId) {
      lookTouchRef.current.x = e.clientX;
      lookTouchRef.current.y = e.clientY;
      touchInputRef.current.lookDeltaX += dx;
      touchInputRef.current.lookDeltaY += dy;
    }
  };

  const handleLookEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    safeReleasePointerCapture(e.currentTarget, e.pointerId);
    lookPointersRef.current.delete(e.pointerId);
    if (lookTouchRef.current?.id === e.pointerId) {
      const next = lookPointersRef.current.entries().next().value as [number, { x: number; y: number }] | undefined;
      lookTouchRef.current = next ? { id: next[0], x: next[1].x, y: next[1].y } : null;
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
    const text = statsIsStudent
      ? `Mode Pelajar ${getStudentGradeConfig(stats.studentGrade ?? studentGrade).shortLabel} (${magLabel}) — ${stats.safetyGrade} · Skor: ${stats.safetyScore}/100, Teman Bersama: ${stats.npcsSaved}/${stats.npcsTotal}, Waktu: ${formatTimeMMSS(stats.survivedTime)}.`
      : statsIsTsunami
        ? `Mode Tsunami (${magLabel}) — Rank ${stats.safetyRank} · Skor: ${stats.safetyScore}/100 (${stats.safetyGrade}), Warga Tugas: ${stats.npcsSaved}/${stats.npcsTotal}, Waktu: ${formatTimeMMSS(stats.survivedTime)}.`
        : statsIsHouse
          ? `Mode Rumah (M ${stats.peakMagnitude.toFixed(1)}) — Rank ${stats.safetyRank} · Skor: ${stats.safetyScore}/100 (${stats.safetyGrade}), Keluarga Selamat: ${stats.npcsSaved}/${stats.npcsTotal}, Waktu: ${formatTimeMMSS(stats.survivedTime)}.`
          : `Simulasi Gempa Kuat (${magLabel}) — Rank ${stats.safetyRank} · Skor: ${stats.safetyScore}/100 (${stats.safetyGrade}), Rekan Selamat: ${stats.npcsSaved}/${stats.npcsTotal}, Waktu: ${formatTimeMMSS(stats.survivedTime)}.`;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Simulasi Gempa Kuat', text });
        return;
      }
    } catch {
      // Fallback to clipboard
    }
    try {
      await navigator.clipboard?.writeText(text);
    } catch {
      // ignore
    }
    setShareCopied(true);
    if (shareTimerRef.current !== null) {
      window.clearTimeout(shareTimerRef.current);
    }
    shareTimerRef.current = window.setTimeout(() => {
      shareTimerRef.current = null;
      setShareCopied(false);
    }, 2400);
  };

  const magColor =
    hud.magnitude >= 6.0
      ? 'text-[#D92D20]'
      : hud.magnitude >= 3.0
        ? 'text-[#F5A623]'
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
          background:
            'radial-gradient(circle at center, rgba(217,45,32,0) 48%, rgba(217,45,32,0.72) 100%)',
        }}
      />

      {/* TITLE SCREEN (Tactile 3D K3 Emergency Console) */}
      {mode === 'title' && (
        <div
          className="fixed inset-0 pointer-events-auto flex flex-col justify-between p-4 sm:p-5 md:px-8 md:py-5 overflow-y-auto touch-pan-y overscroll-contain"
          style={{
            background:
              'linear-gradient(105deg, rgba(0,22,48,0.94) 0%, rgba(0,42,84,0.78) 54%, rgba(6,14,26,0.28) 100%)',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="k3-nameplate px-2.5 py-1.5 rounded-lg flex items-center gap-2 text-[11px] sm:text-xs font-semibold text-[#E2E8F0] tracking-wide">
              <span className="k3-rivet shrink-0" aria-hidden="true" />
              <GameIcon size={20} className="shrink-0" />
              <span className="ml-0.5 truncate">Simulasi Gempa Kuat · Panduan Evakuasi</span>
              <span className="k3-rivet shrink-0 hidden sm:inline-block" aria-hidden="true" />
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {!isTouchDevice && (
                <button
                  type="button"
                  data-testid="hints-button"
                  onClick={() => setShowHints((v) => !v)}
                  className="k3-btn k3-btn-blue h-9 px-3 flex items-center gap-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  <HelpCircle className="w-4 h-4" />
                  Cara Bermain
                </button>
              )}
              <button
                type="button"
                onClick={onToggleMute}
                aria-label={muted ? 'Nyalakan suara' : 'Bisukan suara'}
                className="k3-btn k3-btn-blue w-9 h-9 flex items-center justify-center rounded-lg cursor-pointer"
              >
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="w-full max-w-[1140px] mx-auto my-auto py-1 flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4 lg:gap-6">
            <div className="w-full max-w-[540px] shrink-0">
              {/* Recessed 3D Title Lockup & Seismic Oscilloscope Plate */}
              <div className="k3-panel rounded-xl p-2.5 sm:p-3 mb-2 max-w-[496px]">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <GameIcon size={46} className="shrink-0 hidden sm:block drop-shadow-[0_4px_10px_rgba(0,0,0,0.45)]" />
                    <div className="leading-[0.9] min-w-0">
                      <div className="font-display text-3xl sm:text-[36px] font-extrabold tracking-wide text-[#FFFFFF] drop-shadow-[0_2px_0_rgba(0,18,40,0.9)]">
                        SIMULASI
                      </div>
                      <div className="font-display text-[36px] sm:text-[42px] font-extrabold tracking-wide text-[#FFFFFF] drop-shadow-[0_2px_0_rgba(0,18,40,0.9)]">
                        GEMPA KUAT
                      </div>
                    </div>
                  </div>
                  <div className="k3-recess rounded-lg px-2.5 py-1 text-right shrink-0">
                    <div className="text-[9px] font-mono-num tracking-widest uppercase text-[#93c5fd]/80">
                      Skala
                    </div>
                    <div className="font-mono-num text-xl sm:text-2xl font-extrabold text-[#F5A623] leading-none drop-shadow-[0_0_10px_rgba(245,166,35,0.45)]">
                      {magLabel}
                    </div>
                  </div>
                </div>

                {/* Live Animated Gameplay Showcase */}
                <div className="mt-2">
                  <ShowcaseAnimation
                    isStudent={isStudentSelected}
                    isTsunami={isTsunamiSelected}
                    isHouse={isHouseSelected}
                    height={86}
                  />
                </div>
              </div>

              {/* Primary Main Menu Selector: 4 Modes (2x2 mobile, 4-column desktop) */}
              <div
                className="k3-panel rounded-xl p-2 mb-2 max-w-lg"
                role="radiogroup"
                aria-label="Pilih mode simulasi utama"
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[10px] sm:text-[11px] font-bold text-[#93c5fd] uppercase tracking-wider">
                    Pilih Mode Simulasi
                  </span>
                  <span className="k3-rivet" aria-hidden="true" />
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 sm:gap-2">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={isQuakeBuildingSelected}
                    data-testid="main-mode-quake"
                    onClick={() => onSelectChallengeMode(lastQuakeBuildingModeRef.current)}
                    className={`k3-btn min-h-[56px] px-1.5 sm:px-2 py-2 rounded-lg text-center flex flex-col items-center justify-center cursor-pointer ${
                      isQuakeBuildingSelected ? 'k3-btn-amber font-bold' : 'k3-btn-blue'
                    }`}
                  >
                    <div className="text-[11px] font-extrabold leading-tight">
                      Gempa Kuat
                    </div>
                    <div
                      className={`text-[9.5px] leading-tight mt-0.5 ${
                        isQuakeBuildingSelected
                          ? 'text-[#0a1424]/85 font-semibold'
                          : 'text-[#E2E8F0]/80'
                      }`}
                    >
                      Gedung 5 Lt.
                    </div>
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={isStudentSelected}
                    data-testid="challenge-mode-student"
                    onClick={() => onSelectChallengeMode('student')}
                    className={`k3-btn min-h-[56px] px-1.5 sm:px-2 py-2 rounded-lg text-center flex flex-col items-center justify-center cursor-pointer ${
                      isStudentSelected ? 'k3-btn-green font-bold' : 'k3-btn-blue'
                    }`}
                  >
                    <div className="text-[11px] font-extrabold leading-tight">
                      Mode Sekolah
                    </div>
                    <div
                      className={`text-[9.5px] leading-tight mt-0.5 ${
                        isStudentSelected
                          ? 'text-[#052013]/90 font-semibold'
                          : 'text-[#E2E8F0]/80'
                      }`}
                    >
                      8 Kelas 1 Lt.
                    </div>
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={isTsunamiSelected}
                    data-testid="challenge-mode-tsunami"
                    onClick={() => onSelectChallengeMode('tsunami')}
                    className={`k3-btn min-h-[56px] px-1.5 sm:px-2 py-2 rounded-lg text-center flex flex-col items-center justify-center cursor-pointer ${
                      isTsunamiSelected ? 'k3-btn-green font-bold' : 'k3-btn-blue'
                    }`}
                  >
                    <div className="text-[11px] font-extrabold leading-tight">
                      Mode Tsunami
                    </div>
                    <div
                      className={`text-[9.5px] leading-tight mt-0.5 ${
                        isTsunamiSelected
                          ? 'text-[#052013]/90 font-semibold'
                          : 'text-[#E2E8F0]/80'
                      }`}
                    >
                      Pantai → Bukit
                    </div>
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={isHouseSelected}
                    data-testid="challenge-mode-house"
                    onClick={() => onSelectChallengeMode('house')}
                    className={`k3-btn min-h-[56px] px-1.5 sm:px-2 py-2 rounded-lg text-center flex flex-col items-center justify-center cursor-pointer ${
                      isHouseSelected ? 'k3-btn-green font-bold' : 'k3-btn-blue'
                    }`}
                  >
                    <div className="text-[11px] font-extrabold leading-tight flex items-center gap-1">
                      <Home className="w-3 h-3 shrink-0" />
                      Mode Rumah
                    </div>
                    <div
                      className={`text-[9.5px] leading-tight mt-0.5 ${
                        isHouseSelected
                          ? 'text-[#052013]/90 font-semibold'
                          : 'text-[#E2E8F0]/80'
                      }`}
                    >
                      Tas Siaga &amp; Kel.
                    </div>
                  </button>
                </div>
              </div>

              {/* Magnitude Difficulty Switchboard (for Mode Gempa Kuat, Mode Sekolah & Mode Rumah) */}
              {!isTsunamiSelected && (
                <div className="k3-panel rounded-xl p-2 mb-2 max-w-lg" role="radiogroup" aria-label="Pilih kekuatan magnitudo">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[10px] sm:text-[11px] font-bold text-[#93c5fd] uppercase tracking-wider">
                      Tingkat Kesulitan · Magnitudo
                    </span>
                    <span className="k3-rivet" aria-hidden="true" />
                  </div>
                  <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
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
                          className={`k3-btn min-h-[54px] px-1.5 py-2 rounded-lg text-center flex flex-col items-center justify-center cursor-pointer ${
                            active ? 'k3-btn-amber font-bold' : 'k3-btn-blue'
                          }`}
                        >
                          <div className="flex justify-center gap-0.5 mb-1" aria-hidden="true">
                            {[0, 1, 2, 3].map((pip) => (
                              <span
                                key={pip}
                                className={`w-1.5 h-1 rounded-[1px] ${
                                  pip <= idx
                                    ? active
                                      ? 'bg-[#0a1424]'
                                      : idx >= 3
                                        ? 'bg-[#ff6b61]'
                                        : 'bg-[#F5A623]'
                                    : active
                                      ? 'bg-[#0a1424]/25'
                                      : 'bg-white/20'
                                }`}
                              />
                            ))}
                          </div>
                          <div className="font-mono-num text-xs sm:text-sm font-bold leading-tight">
                            {preset.label}
                          </div>
                          <div
                            className={`text-[10px] leading-tight mt-0.5 ${
                              active ? 'text-[#0a1424]/85 font-semibold' : 'text-[#E2E8F0]/80'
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
                <div className="k3-panel rounded-xl p-2 mb-2 max-w-lg" role="radiogroup" aria-label="Pilih mode latihan dan tantangan">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[10px] sm:text-[11px] font-bold text-[#93c5fd] uppercase tracking-wider">
                      Mode Latihan &amp; Tantangan
                    </span>
                    <span className="text-[10px] font-mono-num text-[#F5A623] font-semibold">
                      {getChallengeModeConfig(challengeMode).badge}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-6 gap-1.5 sm:gap-2">
                    {quakeModes.map((item, idx) => {
                      const active = challengeMode === item.id;
                      const spanClass =
                        idx === 0
                          ? 'col-span-2 sm:col-span-2'
                          : idx < 3
                            ? 'sm:col-span-2'
                            : 'sm:col-span-3';
                      return (
                        <button
                          key={item.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          data-testid={`challenge-mode-${item.id}`}
                          onClick={() => onSelectChallengeMode(item.id)}
                          className={`k3-btn min-h-[50px] px-2.5 py-2 rounded-lg text-center flex flex-col items-center justify-center cursor-pointer ${spanClass} ${
                            active ? 'k3-btn-green font-bold' : 'k3-btn-slate'
                          }`}
                        >
                          <div className="text-[11px] sm:text-xs font-bold leading-tight">
                            {item.label}
                          </div>
                          <div
                            className={`text-[9.5px] sm:text-[10px] leading-tight mt-0.5 ${
                              active ? 'text-[#052013]/90 font-semibold' : 'text-[#E2E8F0]/80'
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
                  className="k3-panel-green rounded-xl p-2.5 mb-2 max-w-lg"
                  role="radiogroup"
                  aria-label="Pilih jenjang sekolah pelajar"
                >
                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 mb-1.5">
                    <span className="text-[10px] sm:text-[11px] font-bold text-[#73eba9] uppercase tracking-wider">
                      Jenjang Sekolah · 8 Ruang Kelas
                    </span>
                    <span className="text-[10px] font-mono-num text-[#E2E8F0] font-semibold">
                      Tanpa Batas Waktu &amp; HP
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 mb-1.5">
                    {STUDENT_GRADES.map((g) => {
                      const active = studentGrade === g.id;
                      return (
                        <button
                          key={g.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          data-testid={`student-grade-${g.id}`}
                          onClick={() => onSelectStudentGrade(g.id)}
                          className={`k3-btn min-h-[52px] px-2 py-2 rounded-lg text-center flex flex-col items-center justify-center cursor-pointer ${
                            active ? 'k3-btn-amber font-bold' : 'k3-btn-blue'
                          }`}
                        >
                          <div className="text-xs sm:text-sm font-extrabold leading-tight">
                            {g.shortLabel}
                          </div>
                          <div
                            className={`text-[10px] leading-tight mt-0.5 ${
                              active ? 'text-[#0a1424]/85 font-semibold' : 'text-[#E2E8F0]/80'
                            }`}
                          >
                            {g.label.replace(`${g.shortLabel} `, '')}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[11px] text-[#E2E8F0]/90 leading-snug">
                    {getStudentGradeConfig(studentGrade).description}
                  </p>
                </div>
              )}

              {/* Tsunami Magnitude Difficulty Panel (visible when Mode Tsunami selected) */}
              {isTsunamiSelected && (
                <div
                  data-testid="tsunami-mag-panel"
                  className="k3-panel-amber rounded-xl p-2.5 mb-2 max-w-lg"
                  role="radiogroup"
                  aria-label="Pilih tingkat magnitudo tsunami"
                >
                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 mb-1.5">
                    <span className="text-[10px] sm:text-[11px] font-bold text-[#F5A623] uppercase tracking-wider">
                      Evakuasi Tsunami · Pantai ke Bukit
                    </span>
                    <span className="text-[10px] font-mono-num text-[#E2E8F0] font-semibold">
                      6 Warga Tugas · 9 Warga Pantai
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 mb-1.5">
                    {TSUNAMI_MAGNITUDE_LIST.map((m) => {
                      const p = TSUNAMI_MAGNITUDE_PRESETS[m];
                      const active = Math.abs(targetMagnitude - m) < 0.25;
                      return (
                        <button
                          key={m}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          data-testid={`tsunami-mag-${String(m).replace('.', '_')}`}
                          onClick={() => onSelectMagnitude(m)}
                          className={`k3-btn min-h-[54px] px-2 py-2 rounded-lg text-center flex flex-col items-center justify-center cursor-pointer ${
                            active ? 'k3-btn-amber font-bold' : 'k3-btn-blue'
                          }`}
                        >
                          <div className="text-xs sm:text-sm font-extrabold font-mono-num leading-tight">
                            {p.label}
                          </div>
                          <div
                            className={`text-[10px] leading-tight mt-0.5 ${
                              active ? 'text-[#0a1424]/85 font-semibold' : 'text-[#E2E8F0]/80'
                            }`}
                          >
                            ETA {Math.round(p.waveArrivalSec / 60)} mnt
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[11px] text-[#E2E8F0]/90 leading-snug">
                    {getTsunamiPreset(targetMagnitude).subtitle} · Guncangan{' '}
                    {getTsunamiPreset(targetMagnitude).quakeDurationSec} dtk · Target aman ≥{' '}
                    {getTsunamiPreset(targetMagnitude).safeElevationM} m.
                  </p>
                </div>
              )}

              {/* Mode Rumah: Pencahayaan Siang/Malam + Info Fase Persiapan 2 Menit */}
              {isHouseSelected && (
                <div
                  data-testid="house-setup-panel"
                  className="k3-panel-amber rounded-xl p-2.5 mb-2 max-w-lg"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                    <span className="text-[10px] sm:text-[11px] font-bold text-[#F5A623] uppercase tracking-wider flex items-center gap-1.5">
                      <Package className="w-3.5 h-3.5" />
                      Persiapan Tas Siaga · 02:00
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        data-testid="house-light-day"
                        onClick={() => onSelectHouseLighting?.('day')}
                        className={`k3-btn px-2 py-1 rounded text-[10px] font-bold flex items-center gap-1 cursor-pointer ${
                          houseLighting === 'day' ? 'k3-btn-amber' : 'k3-btn-slate'
                        }`}
                      >
                        <Sun className="w-3 h-3" />
                        Siang
                      </button>
                      <button
                        type="button"
                        data-testid="house-light-night"
                        onClick={() => onSelectHouseLighting?.('night')}
                        className={`k3-btn px-2 py-1 rounded text-[10px] font-bold flex items-center gap-1 cursor-pointer ${
                          houseLighting === 'night' ? 'k3-btn-amber' : 'k3-btn-slate'
                        }`}
                      >
                        <Moon className="w-3 h-3" />
                        Malam
                      </button>
                    </div>
                  </div>
                  <p className="text-[11px] leading-snug text-[#E2E8F0]">
                    Anda punya <strong className="text-[#fde047]">2 menit</strong> sebelum gempa untuk mencari <strong className="text-[#73eba9]">{EMERGENCY_BAG_MAX_SLOTS} barang penting</strong> dan memasukkannya ke Tas Siaga dekat pintu.
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1 text-[10px] font-mono-num text-[#93c5fd]">
                    <span>10 barang tersebar di ruangan</span>
                    <span>
                      {isTouchDevice ? 'Ketuk tombol Aksi untuk Ambil & Masukkan' : '[E] Ambil & Masukkan'} · M{' '}
                      {targetMagnitude.toFixed(1)}
                    </span>
                  </div>
                </div>
              )}

              <div className="max-w-lg flex flex-col items-center justify-center gap-2.5 mt-2">
                <button
                  type="button"
                  data-start="true"
                  onClick={onStart}
                  className="k3-btn k3-btn-green min-h-[48px] w-full sm:w-auto sm:min-w-[240px] px-8 py-3.5 font-bold text-sm tracking-wide rounded-xl flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  Mulai Simulasi
                </button>
                {(modeRecord || campaignProgress.bestScore > 0 || unlockedBadges.length > 0) && (
                  <div className="k3-recess rounded-lg px-3 py-2 text-xs text-[#E2E8F0] font-mono-num flex flex-wrap items-center gap-x-2.5 gap-y-1">
                    {(modeRecord?.bestScore ?? campaignProgress.bestScore) > 0 && (
                      <span>
                        Rekor Mode:{' '}
                        <span className="text-[#F5A623] font-bold">
                          {modeRecord ? modeRecord.bestScore : campaignProgress.bestScore}
                        </span>
                        {modeRecord && modeRecord.bestTime > 0 && (
                          <>
                            {' '}· <span className="text-[#73eba9] font-bold">{formatTimeMMSS(modeRecord.bestTime)}</span>
                          </>
                        )}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 text-[#93c5fd]">
                      <Award className="w-3.5 h-3.5 text-[#F5A623]" />
                      Lencana {unlockedBadges.length}/{K3_BADGES.length}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Evacuation Statistics & Cross-Session Comparison Panel */}
            <div className="w-full max-w-[540px] lg:max-w-[460px] flex flex-col">
              <button
                type="button"
                data-testid="toggle-title-history"
                aria-expanded={titleHistoryOpenMobile}
                onClick={() => setTitleHistoryOpenMobile((v) => !v)}
                className="lg:hidden k3-btn k3-btn-blue w-full px-3 py-2 rounded-xl flex items-center justify-between text-xs font-semibold cursor-pointer mb-2"
              >
                <span className="inline-flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-[#F5A623]" />
                  <span>Statistik &amp; Riwayat Evakuasi</span>
                </span>
                <span className="inline-flex items-center gap-1.5 font-mono-num text-[#93c5fd]">
                  <span>{titleSummary.totalRuns} Sesi</span>
                  {titleHistoryOpenMobile ? (
                    <ChevronUp className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                </span>
              </button>

              <section
                data-testid="title-history-panel"
                aria-label="Statistik dan riwayat evakuasi terbaik"
                className={`${
                  titleHistoryOpenMobile ? 'flex' : 'hidden'
                } lg:flex k3-panel rounded-xl p-3 flex-col gap-2.5 lg:max-h-[540px]`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <BarChart3 className="w-4 h-4 text-[#F5A623] shrink-0" />
                    <h2 className="text-xs font-bold uppercase tracking-wider text-[#93c5fd] truncate">
                      Statistik &amp; Riwayat Evakuasi
                    </h2>
                  </div>
                  <span className="text-[10px] font-mono-num text-[#E2E8F0]/80 shrink-0">
                    Lencana {unlockedBadges.length}/{K3_BADGES.length}
                  </span>
                </div>

                {/* Top Summary Strip */}
                <div className="grid grid-cols-3 gap-2">
                  <div className="k3-recess rounded-lg px-2.5 py-1.5">
                    <div className="text-[9.5px] text-[#93c5fd]/80 uppercase tracking-wide">
                      Skor Terbaik
                    </div>
                    <div className="font-mono-num text-base font-extrabold text-[#F5A623] leading-tight">
                      {titleSummary.overallBestScore > 0 ? titleSummary.overallBestScore : '-'}
                    </div>
                  </div>
                  <div className="k3-recess rounded-lg px-2.5 py-1.5">
                    <div className="text-[9.5px] text-[#93c5fd]/80 uppercase tracking-wide">
                      Tercepat
                    </div>
                    <div className="font-mono-num text-base font-extrabold text-[#73eba9] leading-tight">
                      {titleSummary.overallFastestTime > 0
                        ? formatTimeMMSS(titleSummary.overallFastestTime)
                        : '-'}
                    </div>
                  </div>
                  <div className="k3-recess rounded-lg px-2.5 py-1.5">
                    <div className="text-[9.5px] text-[#93c5fd]/80 uppercase tracking-wide">
                      Tingkat Selamat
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
                      Perbandingan Lintas Mode
                    </span>
                    <span className="text-[10px] font-mono-num text-[#93c5fd]/80">
                      {titleSummary.totalCompletions}/{titleSummary.totalRuns} Selesai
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
                              ? 'border-[#009B4D]/70 bg-[#009B4D]/15'
                              : 'border-white/12 bg-[#04152a]/70'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-bold text-[#FFFFFF] truncate">
                              {row.label}
                            </span>
                            <span className="font-mono-num text-[10px] text-[#F5A623] font-bold shrink-0">
                              {row.bestScore > 0 ? `${row.bestScore}` : '-'}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-1 mt-0.5 text-[10px] font-mono-num text-[#cbd5e1]/85">
                            <span>
                              {row.bestTime > 0 ? formatTimeMMSS(row.bestTime) : 'Belum selesai'}
                            </span>
                            <span>
                              {row.runs > 0 ? `${row.completions}/${row.runs} (${row.winRatePct}%)` : '0 sesi'}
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
                      <History className="w-3 h-3 text-[#93c5fd]" />
                      Riwayat Sesi Terbaru
                    </span>
                    <span className="text-[10px] font-mono-num text-[#93c5fd]/80">
                      {titleSummary.recentRuns.length} catatan
                    </span>
                  </div>

                  {titleSummary.recentRuns.length === 0 ? (
                    <div
                      data-testid="title-history-empty"
                      className="k3-recess rounded-lg px-3 py-3 text-[11px] text-[#cbd5e1]/85 leading-snug"
                    >
                      Belum ada riwayat sesi. Selesaikan satu mode untuk melihat skor dan waktu terbaik.
                    </div>
                  ) : (
                    <div className="overflow-y-auto touch-pan-y overscroll-contain max-h-[192px] pr-0.5 flex flex-col gap-1.5">
                      {titleSummary.recentRuns.map((run) => {
                        const scoreDeltaText =
                          run.isBestScore
                            ? 'Rekor'
                            : run.scoreDeltaFromBest !== null && run.scoreDeltaFromBest < 0
                              ? `${run.scoreDeltaFromBest} vs PB`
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
                                    run.completed ? 'text-[#73eba9]' : 'text-[#fca5a5]'
                                  }`}
                                >
                                  {run.modeLabel}
                                </span>
                                <span className="font-mono-num text-[10px] text-[#93c5fd] shrink-0">
                                  M {run.magnitude.toFixed(1)}
                                  {run.studentGrade ? ` · ${run.studentGrade.toUpperCase()}` : ''}
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5 font-mono-num shrink-0">
                                <span className="font-bold text-[#F5A623]">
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
                                · {run.completed ? 'Selamat' : 'Gagal'}
                              </span>
                              <span className="flex items-center gap-1.5 shrink-0">
                                {scoreDeltaText && (
                                  <span
                                    className={
                                      run.isBestScore ? 'text-[#F5A623] font-bold' : 'text-[#cbd5e1]/75'
                                    }
                                  >
                                    {scoreDeltaText}
                                  </span>
                                )}
                                {timeDeltaText && (
                                  <span
                                    className={
                                      run.isBestTime ? 'text-[#73eba9] font-bold' : 'text-[#fca5a5]/85'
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

          <div className="flex justify-end text-xs text-[#E2E8F0] pt-2">
            <div className="k3-nameplate px-3 py-2 rounded-lg text-right leading-snug relative">
              <div className="flex items-center justify-end gap-2">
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
        <>
          {(cameraMode === 'first' && !hud.workSession.active) && (
            <div
              className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            >
              <div className="w-1.5 h-1.5 rounded-full bg-white/70 border border-[#003A70]" />
            </div>
          )}

          {/* 3D Projected Waypoint Marker */}
          {!briefingOpen && hud.waypointScreen && hud.waypointScreen.visible && (
            <div
              data-testid="waypoint-indicator"
              className="fixed -translate-x-1/2 -translate-y-1/2 z-10 pointer-events-none"
              style={{
                left: `clamp(92px, ${hud.waypointScreen.x * 100}%, calc(100vw - 92px))`,
                top: isTouchDevice
                  ? `clamp(${
                      (subtitle.active || hud.elevatorWarningActive || hud.zoneLesson
                        ? objectiveOpen
                          ? 286
                          : 174
                        : objectiveOpen
                          ? 214
                          : 108) + (!hud.workSession.active && hud.compassMarkers.length > 0 ? 54 : 0)
                    }px, ${hud.waypointScreen.y * 100}%, calc(100vh - 230px))`
                  : `clamp(118px, ${hud.waypointScreen.y * 100}%, calc(100vh - 190px))`,
              }}
            >
              <div
                className={`px-2 py-1 rounded border text-[11px] font-semibold flex items-center gap-1.5 whitespace-nowrap shadow ${
                  hud.waypointScreen.kind === 'shelter'
                    ? 'bg-[#003A70]/92 border-[#009B4D] text-[#73eba9]'
                    : hud.waypointScreen.kind === 'npc'
                      ? 'bg-[#003A70]/92 border-[#38a3ff] text-[#9ad0ff]'
                      : hud.waypointScreen.kind === 'exit'
                        ? 'bg-[#003A70]/92 border-[#00c462] text-[#7ef0b3]'
                        : 'bg-[#003A70]/92 border-[#F5A623] text-[#F5A623]'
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
                <span className="text-[#FFFFFF]">
                  {isTouchDevice ? cleanTouchControlText(hud.waypointScreen.label) : hud.waypointScreen.label}
                </span>
                <span className="font-mono-num">{hud.waypointScreen.distance}m</span>
              </div>
            </div>
          )}

          {/* Medkit Heal Notification */}
          {!briefingOpen && medkitVisible && (
            <div className="fixed top-28 sm:top-[92px] left-1/2 -translate-x-1/2 z-20 bg-[#003A70]/95 border border-[#009B4D] rounded px-3.5 py-1.5 flex items-center gap-2 text-xs font-bold text-[#73eba9] pointer-events-none whitespace-nowrap">
              <HeartPulse className="w-4 h-4 shrink-0" />
              <span>+30 HP · Kotak P3K Diambil</span>
            </div>
          )}

          {isTouchDevice && !briefingOpen && !hud.workSession.active && (
            <div
              data-look-zone="true"
              onPointerDown={handleLookStart}
              onPointerMove={handleLookMove}
              onPointerUp={handleLookEnd}
              onPointerCancel={handleLookEnd}
              onLostPointerCapture={handleLookEnd}
              className="fixed right-0 top-[96px] bottom-[84px] left-[36%] pointer-events-auto touch-none select-none"
              aria-label="Area geser kamera"
            />
          )}

          {/* Top Bar Wrapper */}
          <div className="relative z-20 flex flex-col gap-1.5 p-2.5 sm:p-4 md:p-5 pointer-events-none">
            {isTouchDevice ? (
              <>
                {/* Mobile Portrait: Single-Row Tactile 3D Top Bar */}
                <div
                  data-testid="mobile-top-bar"
                  className="h-11 k3-panel rounded-lg px-2.5 flex items-center justify-between gap-2 pointer-events-auto"
                  style={{
                    borderColor:
                      hud.magnitude >= 5.5
                        ? 'rgba(217, 45, 32, 0.9)'
                        : hud.magnitude >= 2.5
                          ? 'rgba(245, 166, 35, 0.8)'
                          : undefined,
                  }}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`font-mono-num text-xs font-extrabold leading-none shrink-0 ${magColor}`}>
                      M {hud.magnitude.toFixed(1)}
                    </span>
                    <div className="k3-recess rounded px-1 py-0.5 shrink-0">
                      <canvas
                        ref={seismoCanvasRef}
                        width={72}
                        height={18}
                        className="w-[36px] h-[12px] block"
                        aria-label="Grafik seismograf"
                      />
                    </div>
                    <span
                      className={`text-[10px] font-semibold truncate ${
                        hud.phase === 'p_wave'
                          ? 'text-[#F5A623]'
                          : hud.evacuationOpen
                            ? 'text-[#7ef0b3]'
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

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      tabIndex={-1}
                      data-testid="camera-toggle"
                      disabled={hud.workSession.active}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        if (isTsunamiMode && onToggleTsunamiSeaView) {
                          onToggleTsunamiSeaView();
                        } else if (!hud.workSession.active) {
                          onToggleCameraMode();
                        }
                      }}
                      aria-label={
                        isTsunamiMode
                          ? hud.tsunamiTelemetry?.lookingAtSea
                            ? 'Hadap kembali ke arah bukit aman'
                            : 'Lihat arah laut dan gelombang'
                          : hud.workSession.active
                            ? 'Kamera First-Person terkunci saat duduk bekerja'
                            : cameraMode === 'third'
                              ? 'Ubah ke kamera First-Person'
                              : 'Ubah ke kamera Third-Person'
                      }
                      className={`k3-btn k3-btn-slate h-6 px-1.5 flex items-center gap-0.5 rounded-md text-[10px] font-bold font-mono-num whitespace-nowrap ${
                        hud.workSession.active ? 'opacity-80 cursor-default' : 'cursor-pointer'
                      }`}
                    >
                      {isTsunamiMode ? (
                        <Waves className={`w-3 h-3 ${hud.tsunamiTelemetry?.lookingAtSea ? 'text-[#38bdf8]' : 'text-[#73eba9]'}`} />
                      ) : hud.workSession.active || cameraMode === 'first' ? (
                        <Eye className="w-3 h-3 text-[#73eba9]" />
                      ) : (
                        <User className="w-3 h-3 text-[#F5A623]" />
                      )}
                      <span>
                        {isTsunamiMode
                          ? hud.tsunamiTelemetry?.lookingAtSea
                            ? 'Bukit'
                            : 'Laut'
                          : hud.workSession.active
                            ? '1P'
                            : cameraMode === 'third'
                              ? '3P'
                              : '1P'}
                      </span>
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
                        className="k3-btn k3-btn-slate h-6 px-1.5 flex items-center gap-0.5 rounded-md text-[10px] font-bold font-mono-num whitespace-nowrap cursor-pointer"
                      >
                        {cameraMode === 'first' ? (
                          <Eye className="w-3 h-3 text-[#73eba9]" />
                        ) : (
                          <User className="w-3 h-3 text-[#F5A623]" />
                        )}
                        <span>{cameraMode === 'first' ? '1P' : '3P'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onToggleMute();
                      }}
                      aria-label={muted ? 'Nyalakan suara' : 'Bisukan suara'}
                      className="k3-btn k3-btn-slate w-6 h-6 flex items-center justify-center rounded-md cursor-pointer"
                    >
                      {muted ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
                    </button>
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onTogglePause();
                      }}
                      aria-label="Jeda permainan"
                      className="k3-btn k3-btn-slate w-6 h-6 flex items-center justify-center rounded-md cursor-pointer"
                    >
                      <Pause className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                {/* Mobile Compact Mini Compass Bar */}
                {!briefingOpen && !hud.workSession.active && hud.compassMarkers.length > 0 && (
                  <MiniCompassBar
                    headingDeg={hud.compassHeadingDeg}
                    markers={hud.compassMarkers}
                    compact
                  />
                )}

                {/* Mobile Portrait: Collapsed-by-Default 1-Line Objective Accordion */}
                {!briefingOpen && (
                  <div
                    data-testid="objective-list"
                    className="w-full k3-panel rounded-lg pointer-events-auto"
                  >
                    <button
                      type="button"
                      tabIndex={-1}
                      aria-expanded={objectiveOpen}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        setObjectiveOpen((v) => !v);
                      }}
                      className="w-full px-2 py-1 flex items-center justify-between gap-1.5 text-left text-[10.5px] font-semibold text-[#FFFFFF] cursor-pointer"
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
                      {objectiveOpen ? (
                        <ChevronUp className="w-3.5 h-3.5 text-[#E2E8F0] shrink-0" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5 text-[#E2E8F0] shrink-0" />
                      )}
                    </button>
                    {objectiveOpen && (
                      <div className="px-2.5 pb-2 pt-1 border-t border-[#0072CE]/35 flex flex-col gap-1">
                        {hud.objectiveSteps.map((step) => (
                          <div
                            key={step.id}
                            className={`flex items-start gap-1.5 text-[11px] leading-tight ${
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
                                className={`w-2 h-2 rounded-sm shrink-0 mt-1 ${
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
                    className="k3-panel rounded-md px-2 py-0.5 flex items-center justify-between gap-2 text-[10px] font-semibold text-[#fef08a] pointer-events-none"
                  >
                    <span className="truncate">
                      Inspeksi Ruangan (Tahan Aksi)
                      {hud.phase === 'calm'
                        ? ` · ${Math.max(0, Math.ceil(CALM_PHASE_DURATION - hud.elapsed))}d`
                        : ''}
                    </span>
                    <span className="font-mono-num font-bold shrink-0 ml-1">
                      {hud.hazardsSpotted}/{hud.hazardsSpotTotal}
                    </span>
                  </div>
                )}

                {/* Mobile Single-Slot Alert (prevents stacked banners from covering the player in portrait mode) */}
                {hud.elevatorWarningActive ? (
                  <div className="bg-[#D92D20]/95 border border-white/40 rounded px-2.5 py-1 text-center w-full pointer-events-none">
                    <div className="flex items-center justify-center gap-1 text-[10.5px] font-bold text-[#FFFFFF]">
                      <AlertTriangle className="w-3 h-3 shrink-0" />
                      Jangan gunakan lift! Lewat tangga darurat!
                    </div>
                  </div>
                ) : !briefingOpen && !hud.workSession.active && hud.zoneLesson ? (
                  <div
                    data-testid="zone-lesson-toast"
                    className="bg-[#00284e]/90 border border-[#009B4D]/75 rounded px-2 py-1 flex items-start gap-1.5 w-full pointer-events-none"
                  >
                    <Info className="w-3 h-3 text-[#73eba9] shrink-0 mt-0.5" />
                    <div className="min-w-0 text-[10px] leading-tight line-clamp-2">
                      <span className="font-bold text-[#73eba9] mr-1">{hud.zoneLesson.title}:</span>
                      <span className="text-[#FFFFFF]">{hud.zoneLesson.lesson}</span>
                    </div>
                  </div>
                ) : subtitle.active ? (
                  <div
                    className="k3-panel rounded-lg px-2 py-1 w-full pointer-events-none"
                    style={{
                      borderColor:
                        subtitle.tone === 'danger'
                          ? '#D92D20'
                          : subtitle.tone === 'safe'
                            ? '#009B4D'
                            : '#F5A623',
                    }}
                    role="status"
                    aria-live="polite"
                  >
                    <div className="text-[10px] leading-tight line-clamp-2">
                      <span
                        className="inline-block font-bold tracking-wide px-1 py-px rounded mr-1"
                        style={{
                          backgroundColor:
                            subtitle.tone === 'danger'
                              ? 'rgba(217,45,32,0.28)'
                              : subtitle.tone === 'safe'
                                ? 'rgba(0,155,77,0.28)'
                                : 'rgba(245,166,35,0.22)',
                          color:
                            subtitle.tone === 'danger'
                              ? '#ff8e86'
                              : subtitle.tone === 'safe'
                                ? '#73eba9'
                                : '#F5A623',
                        }}
                      >
                        {subtitle.tone === 'danger' ? 'BAHAYA' : subtitle.tone === 'safe' ? 'AMAN' : 'SIAGA'}
                      </span>
                      <span className="text-[#FFFFFF]">{cleanTouchControlText(subtitle.text)}</span>
                    </div>
                  </div>
                ) : null}
              </>
            ) : (
              /* Desktop Header Layout */
              <div className="flex items-start justify-between gap-2">
                <div className="flex flex-col gap-1.5 shrink-0">
                  {/* Top-left Tactile 3D Seismograph Panel */}
                  <div
                    className="k3-panel rounded-xl px-3.5 py-2.5 min-w-[208px] transition-shadow duration-150"
                    style={{
                      borderColor:
                        hud.magnitude >= 5.5
                          ? 'rgba(217, 45, 32, 0.9)'
                          : hud.magnitude >= 2.5
                            ? 'rgba(245, 166, 35, 0.8)'
                            : undefined,
                    }}
                  >
                      <div className="flex items-baseline justify-between gap-4 mb-1.5">
                        <div className={`font-mono-num text-2xl font-extrabold leading-none ${magColor}`}>
                          M {hud.magnitude.toFixed(1)}
                        </div>
                        <div
                          className={`text-xs font-mono-num font-bold ${
                            hud.timeRemaining !== null && hud.timeRemaining <= 45
                              ? 'text-[#ff8e86]'
                              : 'text-[#E2E8F0]'
                          }`}
                        >
                          {hud.timeRemaining !== null
                            ? `⏱ ${formatTimeMMSS(hud.timeRemaining)}`
                            : formatTimeMMSS(hud.elapsed)}
                        </div>
                      </div>
                    <div className="k3-recess rounded-md px-1.5 py-1 mb-1.5">
                      <canvas
                        ref={seismoCanvasRef}
                        width={176}
                        height={28}
                        className="w-[176px] h-[28px] block"
                        aria-label="Grafik seismograf"
                      />
                    </div>
                    <div className="text-[11px] font-semibold text-[#FFFFFF] flex items-center justify-between gap-2">
                      <span
                        className={
                          hud.phase === 'p_wave'
                            ? 'text-[#F5A623]'
                            : hud.phase === 's_wave'
                              ? 'text-[#FFFFFF]'
                              : hud.evacuationOpen
                                ? 'text-[#7ef0b3]'
                                : 'text-[#E2E8F0]'
                        }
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
                      className="k3-panel rounded-lg max-w-[268px] pointer-events-auto"
                    >
                      <button
                        type="button"
                        tabIndex={-1}
                        aria-expanded={objectiveOpen}
                        onClick={(e) => {
                          e.currentTarget.blur();
                          setObjectiveOpen((v) => !v);
                        }}
                        className="w-full px-2.5 py-1.5 flex items-center justify-between gap-2 text-left text-[11px] font-semibold text-[#FFFFFF] hover:bg-[#004c92]/60 cursor-pointer"
                      >
                        <span className="truncate">
                          {activeLocationLabel} · Objektif ·{' '}
                          {challengeMode === 'house'
                            ? 'Keluarga'
                            : challengeMode === 'tsunami'
                              ? 'Warga'
                              : isStudentMode
                                ? 'Teman'
                                : 'Rekan'}{' '}
                          {hud.npcsSaved}/{hud.npcsTotal}
                        </span>
                        {objectiveOpen ? (
                          <ChevronUp className="w-3.5 h-3.5 text-[#E2E8F0] shrink-0" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5 text-[#E2E8F0] shrink-0" />
                        )}
                      </button>
                      {objectiveOpen && (
                        <div className="px-2.5 pb-2 pt-0.5 border-t border-[#0072CE]/35 flex flex-col gap-1">
                          {hud.objectiveSteps.map((step) => (
                            <div
                              key={step.id}
                              className={`flex items-start gap-1.5 text-[11px] leading-tight ${
                                step.status === 'done'
                                  ? 'text-[#73eba9]/80 line-through'
                                  : step.status === 'active'
                                    ? 'text-[#FFFFFF] font-semibold'
                                    : 'text-[#E2E8F0]/65'
                              }`}
                            >
                              {step.status === 'done' ? (
                                <Check className="w-3 h-3 text-[#00c462] shrink-0 mt-0.5" />
                              ) : (
                                <span
                                  className={`w-2 h-2 rounded-sm shrink-0 mt-1 ${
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
                      className="k3-panel rounded-lg px-2.5 py-1.5 max-w-[268px] flex items-center justify-between gap-2 text-[11px] font-semibold text-[#fef08a] pointer-events-none"
                    >
                      <span className="flex items-center gap-1.5 truncate">
                        <Wrench className="w-3.5 h-3.5 text-[#F5A623] shrink-0" />
                        <span>
                          {isTouchDevice ? 'Inspeksi Ruangan (Tahan Aksi)' : 'Inspeksi Ruangan [F]'}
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
                      } else if (!hud.workSession.active) {
                        onToggleCameraMode();
                      }
                    }}
                    aria-label={
                      isTsunamiMode
                        ? hud.tsunamiTelemetry?.lookingAtSea
                          ? 'Hadap kembali ke arah bukit aman'
                          : isTouchDevice
                            ? 'Lihat arah laut dan gelombang'
                            : 'Lihat arah laut dan gelombang (B)'
                        : hud.workSession.active
                          ? 'Kamera First-Person terkunci saat duduk bekerja'
                          : cameraMode === 'third'
                            ? 'Ubah ke kamera First-Person'
                            : 'Ubah ke kamera Third-Person'
                    }
                    className={`k3-btn k3-btn-blue h-9 px-2.5 flex items-center gap-1 rounded-lg text-xs font-bold font-mono-num whitespace-nowrap ${
                      hud.workSession.active ? 'opacity-80 cursor-default' : 'cursor-pointer'
                    }`}
                  >
                    {isTsunamiMode ? (
                      <Waves className={`w-3.5 h-3.5 ${hud.tsunamiTelemetry?.lookingAtSea ? 'text-[#38bdf8]' : 'text-[#73eba9]'}`} />
                    ) : hud.workSession.active || cameraMode === 'first' ? (
                      <Eye className="w-3.5 h-3.5 text-[#73eba9]" />
                    ) : (
                      <User className="w-3.5 h-3.5 text-[#F5A623]" />
                    )}
                    <span>
                      {isTsunamiMode
                        ? hud.tsunamiTelemetry?.lookingAtSea
                          ? isTouchDevice
                            ? 'Bukit'
                            : 'Bukit [B]'
                          : isTouchDevice
                            ? 'Laut'
                            : 'Laut [B]'
                        : hud.workSession.active
                          ? '1P'
                          : cameraMode === 'third'
                            ? '3P'
                            : '1P'}
                    </span>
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
                      className="k3-btn k3-btn-blue h-9 px-2.5 flex items-center gap-1 rounded-lg text-xs font-bold font-mono-num whitespace-nowrap cursor-pointer"
                    >
                      {cameraMode === 'first' ? (
                        <Eye className="w-3.5 h-3.5 text-[#73eba9]" />
                      ) : (
                        <User className="w-3.5 h-3.5 text-[#F5A623]" />
                      )}
                      <span>
                        {isTouchDevice
                          ? cameraMode === 'first'
                            ? '1P'
                            : '3P'
                          : cameraMode === 'first'
                            ? '1P [V]'
                            : '3P [V]'}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="hints-button"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      setShowHints((v) => !v);
                    }}
                    aria-label="Cara bermain"
                    className="k3-btn k3-btn-blue h-9 px-2.5 flex items-center gap-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    <HelpCircle className="w-4 h-4" />
                    <span className="hidden sm:inline">Hints</span>
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onToggleMute();
                    }}
                    aria-label={muted ? 'Nyalakan suara' : 'Bisukan suara'}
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
                        className="k3-panel rounded-lg p-1.5 shadow-lg pointer-events-none"
                      >
                        <div className="flex items-center justify-between text-[9px] font-bold text-[#cbd5e1] mb-1 px-0.5">
                          <span className="truncate max-w-[100px]">{mm.floorLabel}</span>
                          <span className={colorblindMode ? 'text-[#f0e442]' : 'text-[#73eba9]'}>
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
                            <rect x={mapX(-4.6)} y={mapY(-3.4)} width={mapX(4.8) - mapX(-4.6)} height={mapY(8.2) - mapY(-3.4)} fill="#1e3a5f" stroke="#475569" strokeWidth={0.8} opacity={0.72} rx={2} />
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

          {/* Desktop Top-Center Mini Compass Bar */}
          {!isTouchDevice && !briefingOpen && !hud.workSession.active && hud.compassMarkers.length > 0 && (
            <div className="fixed top-3 left-1/2 -translate-x-1/2 z-20 pointer-events-none">
              <MiniCompassBar
                headingDeg={hud.compassHeadingDeg}
                markers={hud.compassMarkers}
              />
            </div>
          )}

          {/* Desktop Center-Top Elevator Danger Banner or Floor Educational Lesson */}
          {!isTouchDevice && hud.elevatorWarningActive && (
            <div className="fixed top-[92px] left-1/2 -translate-x-1/2 z-20 max-w-md w-[92vw] bg-[#D92D20]/95 border border-white/40 rounded px-4 py-2.5 text-center">
              <div className="flex items-center justify-center gap-2 text-sm font-bold text-[#FFFFFF]">
                <AlertTriangle className="w-4 h-4" />
                Jangan gunakan lift! Lewat tangga darurat!
              </div>
            </div>
          )}

          {!isTouchDevice &&
            !briefingOpen &&
            !hud.workSession.active &&
            !hud.elevatorWarningActive &&
            hud.zoneLesson && (
              <div
                data-testid="zone-lesson-toast"
                className="fixed top-[92px] left-1/2 -translate-x-1/2 z-20 max-w-md w-[90vw] bg-[#00284e]/94 border border-[#009B4D]/80 rounded px-3.5 py-2 flex items-start gap-2.5 shadow-lg pointer-events-none"
              >
                <Info className="w-4 h-4 text-[#73eba9] shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#73eba9] leading-tight">
                    {hud.zoneLesson.title}
                  </div>
                  <div className="text-[11px] text-[#FFFFFF] leading-snug mt-0.5">
                    {hud.zoneLesson.lesson}
                  </div>
                </div>
              </div>
            )}

          {/* Mode Rumah: Live 3D Tas Siaga Packing Tray during 2-minute prep phase */}
          {hud.houseBagPrep?.active && (
            <div
              data-testid="house-bag-prep-panel"
              className={`fixed z-20 pointer-events-auto k3-panel-amber rounded-xl p-2.5 shadow-xl ${
                isTouchDevice
                  ? 'right-2.5 top-[148px] w-[196px] max-w-[54vw] max-h-[calc(100vh-240px)] overflow-y-auto'
                  : 'right-4 bottom-24 w-[280px]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="text-[10px] font-bold text-[#F5A623] uppercase tracking-wider flex items-center gap-1">
                  <Package className="w-3.5 h-3.5 shrink-0" />
                  Tas Siaga {hud.houseBagPrep.packedIds.length}/{hud.houseBagPrep.maxSlots}
                </span>
                <span className="text-[10px] font-mono-num text-[#E2E8F0]">
                  {hud.houseBagPrep.totalWeightKg} kg
                </span>
              </div>

              {hud.houseBagPrep.carriedItemId && (() => {
                const carried = getEmergencyBagItem(hud.houseBagPrep.carriedItemId!);
                if (!carried) return null;
                return (
                  <div className="mb-1.5 px-2 py-1.5 rounded-lg bg-[#0072CE]/25 border border-[#38bdf8]/60 flex items-center justify-between gap-1.5">
                    <div className="min-w-0">
                      <div className="text-[9px] font-bold uppercase text-[#93c5fd] leading-tight">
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
                      className="k3-btn k3-btn-slate px-1.5 py-1 rounded text-[9px] font-bold shrink-0 cursor-pointer"
                    >
                      Lepas
                    </button>
                  </div>
                );
              })()}

              <div className="grid grid-cols-2 gap-1 mb-1.5">
                {Array.from({ length: hud.houseBagPrep.maxSlots }).map((_, idx) => {
                  const id = hud.houseBagPrep!.packedIds[idx];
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
                })}
              </div>

              <div className="flex gap-1.5">
                {hud.contextualPrompt?.eligible && isTouchDevice && (
                  <button
                    type="button"
                    onClick={() => onHouseInteractPrep?.()}
                    className="k3-btn k3-btn-blue flex-1 py-1.5 rounded-lg text-[10px] font-bold cursor-pointer"
                  >
                    {hud.houseBagPrep.carriedItemId && hud.houseBagPrep.nearBagDrop
                      ? 'Masukkan Tas'
                      : 'Ambil Barang'}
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
            return (
              <div className="fixed left-1/2 -translate-x-1/2 bottom-36 z-20 k3-panel-amber rounded-xl px-4 py-2.5 min-w-[260px] text-center">
                <div className="text-xs font-bold text-[#F5A623] mb-1.5 flex items-center justify-center gap-1.5">
                  {p.eligible && renderContextualActionIcon(p.actionPose)}
                  <span>
                    {p.eligible
                      ? isInstantPrompt
                        ? p.label
                        : `${p.label} · Tahan [F]`
                      : p.blockedMessage}
                  </span>
                </div>
                {p.eligible && !isInstantPrompt && (
                  <div className="k3-recess w-full h-2.5 rounded-sm overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-[#f59e0b] to-[#fde047] transition-[width] duration-75"
                      style={{ width: `${Math.round(p.progress * 100)}%` }}
                    />
                  </div>
                )}
              </div>
            );
          })()}

          {/* Desktop Radio Emergency Broadcast Subtitle Banner */}
          {!isTouchDevice && subtitle.active && (
            <div
              className="fixed left-1/2 -translate-x-1/2 bottom-24 max-w-2xl w-[92vw] k3-panel rounded-xl px-4 py-2.5 z-20"
              style={{
                borderColor:
                  subtitle.tone === 'danger'
                    ? '#D92D20'
                    : subtitle.tone === 'safe'
                      ? '#009B4D'
                      : '#F5A623',
              }}
              role="status"
              aria-live="polite"
            >
              <span
                className="text-xs font-bold tracking-wide mr-2"
                style={{
                  color:
                    subtitle.tone === 'danger'
                      ? '#ff8e86'
                      : subtitle.tone === 'safe'
                        ? '#73eba9'
                        : '#F5A623',
                }}
              >
                {challengeMode === 'house'
                  ? 'INFO RUMAH:'
                  : challengeMode === 'tsunami'
                    ? 'PERINGATAN TSUNAMI:'
                    : challengeMode === 'student'
                      ? 'INFO SEKOLAH:'
                      : 'INFO GEDUNG:'}
              </span>
              <span className="text-xs md:text-sm text-[#FFFFFF] leading-snug">
                {subtitle.text}
              </span>
            </div>
          )}

          {/* Seated Workstation Interactive SOP Panel (First-Person Prolog) */}
          {!briefingOpen && hud.workSession.active && (
            <div className="fixed inset-x-2.5 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 bottom-[98px] sm:bottom-[88px] z-20 sm:w-full sm:max-w-[460px] pointer-events-auto">
              <div
                data-testid="work-terminal-panel"
                className="k3-panel rounded-xl overflow-hidden"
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
                      SOP Evakuasi Gempabumi · Lt. 5
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                    <span className="text-[10px] sm:text-[11px] font-mono-num font-semibold text-[#73eba9]">
                      {hud.workSession.tasksCompleted.filter(Boolean).length}/3 SOP
                    </span>
                    <span className="k3-recess text-[10px] sm:text-[11px] font-mono-num px-1.5 sm:px-2 py-0.5 rounded-md text-[#F5A623]">
                      -{formatTimeMMSS(Math.max(0, hud.workSession.duration - hud.workSession.elapsed))}
                    </span>
                  </div>
                </div>

                {hud.workSession.warningTriggered && (
                  <div className="bg-[#F5A623]/20 border-b border-[#F5A623]/55 px-3 py-1 flex items-center gap-2 text-[10.5px] sm:text-[11px] font-semibold text-[#F5A623]">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>Terasa getaran awal lantai! Bersiap berdiri dan berlindung di bawah meja</span>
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
                            ? 'k3-panel-green text-[#73eba9] cursor-default'
                            : 'k3-btn-blue text-[#FFFFFF] cursor-pointer'
                        }`}
                      >
                        <div className="mt-0.5 shrink-0">
                          {done ? (
                            <CheckSquare className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#00c462]" />
                          ) : (
                            <Square className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#F5A623]" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className={`text-[11px] sm:text-xs font-semibold leading-tight ${done ? 'line-through opacity-85' : ''}`}>
                            {task.index + 1}. {task.title}
                          </div>
                          <div className="text-[9.5px] sm:text-[11px] text-[#E2E8F0]/85 leading-tight mt-0.5">
                            {done ? 'SOP dipahami & tercatat' : task.detail}
                          </div>
                        </div>
                      </button>
                    );
                  })}

                  <div className="pt-0.5 sm:pt-1 flex items-center justify-between gap-2">
                    <span className="text-[9.5px] sm:text-[11px] text-[#E2E8F0]/80 leading-tight">
                      Baca &amp; centang SOP sebelum guncangan dimulai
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
          <div className="flex items-end justify-between px-2 pb-2 pt-0.5 sm:p-4 md:p-6 gap-3">
            <div
              className={`k3-panel rounded-xl ${
                isTouchDevice
                  ? 'px-2 py-1.5 min-w-[136px] max-w-[162px]'
                  : 'px-3.5 py-2.5 min-w-[228px]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <div className="flex items-center gap-1 min-w-0">
                  {hud.inShelter || hud.isProtectingHead ? (
                    <Shield className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#34d399] shrink-0" />
                  ) : hud.dangerZoneLabel || hud.stumbling ? (
                    <ShieldAlert className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#ff6b61] shrink-0" />
                  ) : (
                    <Shield className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#E2E8F0] shrink-0" />
                  )}
                  <span
                    className={`text-[11px] sm:text-xs font-bold truncate ${
                      hud.inShelter || hud.isProtectingHead
                        ? 'text-[#73eba9]'
                        : hud.dangerZoneLabel || hud.stumbling
                          ? 'text-[#ff8e86]'
                          : 'text-[#FFFFFF]'
                    }`}
                  >
                    {statusText}
                  </span>
                </div>
                <span className="font-mono-num text-[11px] sm:text-xs font-bold text-[#73eba9] shrink-0">
                  {isStudentMode ? `${activeGradeConfig.shortLabel} · Aman` : `${Math.round(hud.health)} HP`}
                </span>
              </div>
              <div className="k3-recess w-full h-2.5 rounded-sm overflow-hidden">
                <div
                  ref={healthBarRef}
                  className="h-full w-full origin-left transition-colors duration-200"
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
              <div className="flex items-center justify-between gap-2 mt-1.5 mb-0.5">
                <span className="text-[10px] sm:text-[11px] font-medium text-[#cbd5e1] truncate">
                  {isStudentMode ? (
                    isTouchDevice ? (
                      <>
                        Santai · <span className="text-[#73eba9] font-bold">0 Penalti</span>
                      </>
                    ) : (
                      <>
                        Mode Santai · <span className="text-[#73eba9] font-bold">Tanpa Penalti HP</span>
                      </>
                    )
                  ) : isTsunamiMode && hud.tsunamiTelemetry ? (
                    <>
                      <span className="sm:hidden">Elev · </span>
                      <span className="hidden sm:inline">Elevasi · </span>
                      <span
                        className={
                          hud.tsunamiTelemetry.elevationM >= hud.tsunamiTelemetry.safeElevationM
                            ? 'text-[#73eba9] font-bold'
                            : 'text-[#F5A623] font-bold'
                        }
                      >
                        <span className="hidden sm:inline">Warga </span>
                        {hud.tsunamiTelemetry.crowdSafe}/{hud.tsunamiTelemetry.crowdTotal}
                      </span>
                    </>
                  ) : (
                    <>
                      Focus ·{' '}
                      <span
                        className={
                          hud.focus >= 65
                            ? 'text-[#73eba9] font-bold'
                            : hud.focus >= 40
                              ? 'text-[#F5A623] font-bold'
                              : 'text-[#ff8e86] font-bold'
                        }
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
              <div className="k3-recess w-full h-2 rounded-sm overflow-hidden">
                <div
                  data-testid="focus-bar"
                  className="h-full w-full origin-left transition-colors duration-200"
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

            {!isTouchDevice && (
              <div className="flex flex-col items-center gap-1.5">
                {hud.obstacleCue && !hud.contextualPrompt && (
                  <div
                    data-testid="obstacle-cue"
                    className={`flex items-center gap-1.5 px-3 py-1 rounded-lg border-2 text-xs font-black tracking-wide shadow-lg ${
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
                        <ArrowDown className="w-4 h-4 shrink-0" />
                        <span>
                          {hud.smokeLevel >= 0.42 && !hud.isCrouching
                            ? 'ASAP TEBAL · MERUNDUK [C]'
                            : 'MERUNDUK [C]'}
                        </span>
                      </>
                    ) : hud.obstacleCue === 'jump' ? (
                      <>
                        <ArrowUp className="w-4 h-4 shrink-0" />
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
                  <div className="hidden md:block text-xs font-medium text-[#FFFFFF] k3-panel rounded-lg px-3.5 py-2 max-w-md text-center">
                    {hud.hint}
                  </div>
                )}
              </div>
            )}

            {!isTouchDevice && (
              <div className="text-[11px] text-[#E2E8F0] k3-panel rounded-lg px-3 py-2 text-right whitespace-nowrap shrink-0">
                {hud.workSession.active
                  ? 'Centang SOP · atau Mengerti & Mulai'
                  : hud.pointerLocked
                    ? 'ESC lepas kursor · Tahan E bertahan'
                    : 'Klik / geser untuk melihat'}
              </div>
            )}
          </div>

          {/* Mobile Obstacle Cue centered cleanly above bottom touch controls */}
          {isTouchDevice && !briefingOpen && !hud.workSession.active && hud.obstacleCue && !hud.contextualPrompt && (
            <div className="fixed left-1/2 -translate-x-1/2 bottom-[206px] z-20 pointer-events-none">
              <div
                data-testid="obstacle-cue"
                className={`flex items-center gap-1.5 px-3 py-1 rounded-lg border-2 text-[11px] font-black tracking-wide shadow-lg whitespace-nowrap ${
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
                    <ArrowDown className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {hud.smokeLevel >= 0.42 && !hud.isCrouching
                        ? 'ASAP TEBAL · KETUK MERUNDUK'
                        : 'MERUNDUK'}
                    </span>
                  </>
                ) : hud.obstacleCue === 'jump' ? (
                  <>
                    <ArrowUp className="w-3.5 h-3.5 shrink-0" />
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

          {/* Mobile Touch Controls (Simplified larger ergonomic joystick & action buttons) */}
          {isTouchDevice && !briefingOpen && !hud.workSession.active && (
            <div className="fixed inset-x-0 bottom-[96px] z-20 px-3 flex items-end justify-between pointer-events-none gap-3">
              <div
                data-joy-zone="true"
                onPointerDown={handleJoyStart}
                onPointerMove={handleJoyMove}
                onPointerUp={handleJoyEnd}
                onPointerCancel={handleJoyEnd}
                onLostPointerCapture={handleJoyEnd}
                className="w-[88px] h-[88px] shrink-0 rounded-full k3-panel relative flex items-center justify-center pointer-events-auto touch-none select-none shadow-xl"
                aria-label="Joystick gerak"
              >
                <div className="w-14 h-14 rounded-full k3-recess pointer-events-none" />
                <div
                  className="absolute w-11 h-11 rounded-full k3-btn-amber pointer-events-none shadow-md"
                  style={{
                    transform: `translate(${joystickKnob.x}px, ${joystickKnob.y}px)`,
                  }}
                />
              </div>

              <div className="flex flex-col items-end gap-2 pointer-events-auto max-w-[58vw]">
                {/* Blocked hint or inline progress bar + contextual action button */}
                {hud.contextualPrompt && !hud.contextualPrompt.eligible && hud.contextualPrompt.blockedMessage && (
                  <div className="k3-panel-amber rounded-lg px-2.5 py-1 text-[10px] font-semibold text-[#F5A623] text-right pointer-events-none">
                    {cleanTouchControlText(hud.contextualPrompt.blockedMessage)}
                  </div>
                )}
                {hud.contextualPrompt && hud.contextualPrompt.eligible && (
                  <div className="w-full flex flex-col gap-1">
                    {hud.contextualPrompt.progress > 0.01 && (
                      <div className="k3-recess w-full h-2 rounded-sm overflow-hidden pointer-events-none">
                        <div
                          className="h-full bg-gradient-to-r from-[#f59e0b] to-[#fde047] transition-[width] duration-75"
                          style={{ width: `${Math.round(hud.contextualPrompt.progress * 100)}%` }}
                        />
                      </div>
                    )}
                    <button
                      type="button"
                      data-testid="touch-contextual-action"
                      onPointerDown={handleInteractStart}
                      onPointerUp={handleInteractEnd}
                      onPointerCancel={handleInteractEnd}
                      onLostPointerCapture={handleInteractEnd}
                      onContextMenu={(e) => e.preventDefault()}
                      className={`k3-btn w-full min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 touch-none select-none whitespace-nowrap ${
                        touchInteracting ? 'k3-btn-amber k3-btn-pressed' : 'k3-btn-amber'
                      }`}
                    >
                      {renderContextualActionIcon(hud.contextualPrompt.actionPose)}
                      <span className="truncate">{cleanTouchControlText(hud.contextualPrompt.label)}</span>
                    </button>
                  </div>
                )}
                <button
                  type="button"
                  onPointerDown={handleHoldStart}
                  onPointerUp={handleHoldEnd}
                  onPointerCancel={handleHoldEnd}
                  onLostPointerCapture={handleHoldEnd}
                  onContextMenu={(e) => e.preventDefault()}
                  className={`k3-btn w-full min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 touch-none select-none whitespace-nowrap ${
                    touchHolding ? 'k3-btn-green k3-btn-pressed' : 'k3-btn-blue'
                  }`}
                >
                  <Hand className="w-4 h-4 shrink-0" />
                  {hud.evacuationOpen ? 'Lindungi' : 'Bertahan'}
                </button>
                <div className="flex gap-2 w-full">
                  <button
                    type="button"
                    onPointerDown={handleTouchJumpDown}
                    onContextMenu={(e) => e.preventDefault()}
                    className="k3-btn k3-btn-blue flex-1 min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1 touch-none select-none whitespace-nowrap"
                    aria-label="Lompat"
                  >
                    <ArrowUp className="w-4 h-4 shrink-0" />
                    Lompat
                  </button>
                  <button
                    type="button"
                    onPointerDown={handleTouchCrouchDown}
                    onContextMenu={(e) => e.preventDefault()}
                    className={`k3-btn flex-1 min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1 touch-none select-none whitespace-nowrap ${
                      touchCrouching ? 'k3-btn-green' : 'k3-btn-blue'
                    }`}
                  >
                    <ArrowDown className="w-4 h-4 shrink-0" />
                    {touchCrouching ? 'Berdiri' : 'Merunduk'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* First-Time Mission Briefing Card */}
          {briefingOpen && (
            <div className="fixed inset-0 z-30 bg-[#00172e]/78 flex items-center justify-center p-4 pointer-events-auto overflow-y-auto touch-pan-y overscroll-contain">
              <div
                data-testid="mission-briefing"
                className="w-full max-w-lg k3-panel rounded-xl overflow-hidden my-auto"
              >
                <div className="bg-[#003A70]/90 px-5 py-4 border-b border-[#0072CE]/45 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-[11px] font-semibold text-[#F5A623] uppercase tracking-wider">
                      Misi Evakuasi · Gedung 5 Lantai · {magLabel}
                    </div>
                    <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#FFFFFF] leading-tight">
                      Panduan Singkat Keselamatan
                    </h2>
                  </div>
                  <div className="k3-recess px-2.5 py-1 rounded-md text-[11px] font-mono-num font-bold text-[#73eba9] shrink-0">
                    Lt. 5 → Titik Kumpul
                  </div>
                </div>

                <div className="p-5 flex flex-col gap-3.5 text-xs sm:text-sm text-[#E2E8F0]">
                  <p className="leading-snug text-[#FFFFFF]">
                    Telusuri gedung 5 lantai dari lantai atas hingga titik kumpul di halaman luar.
                  </p>

                  <div className="k3-recess flex flex-col gap-2 rounded-lg p-3.5">
                    <div className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-sm bg-[#009B4D] text-[#FFFFFF] text-xs font-bold flex items-center justify-center shrink-0">
                        1
                      </span>
                      <div>
                        <div className="font-semibold text-[#FFFFFF]">Merangkak & Berlindung</div>
                        <div className="text-xs text-[#E2E8F0]/85">
                          Saat guncangan memuncak, merunduk di bawah meja kokoh dan tahan posisi sampai mereda.
                        </div>
                      </div>
                    </div>
                    <div className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-sm bg-[#F5A623] text-[#001d3b] text-xs font-bold flex items-center justify-center shrink-0">
                        2
                      </span>
                      <div>
                        <div className="font-semibold text-[#FFFFFF]">Atasi Bahaya & Ajak Rekan</div>
                        <div className="text-xs text-[#E2E8F0]/85">
                          Tutup katup gas atau uap, matikan panel listrik, padamkan api dengan APAR, dan ajak rekan ikut keluar.
                        </div>
                      </div>
                    </div>
                    <div className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-sm bg-[#0072CE] text-[#FFFFFF] text-xs font-bold flex items-center justify-center shrink-0">
                        3
                      </span>
                      <div>
                        <div className="font-semibold text-[#FFFFFF]">Lewat Tangga Darurat Hijau</div>
                        <div className="text-xs text-[#E2E8F0]/85">
                          Turun lewat tangga darurat bertanda hijau dan hindari lift sampai tiba di Titik Kumpul.
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="text-[11px] text-[#E2E8F0]/85 k3-recess rounded-lg px-3 py-2">
                    {isTouchDevice
                      ? 'Kontrol: Joystick kiri untuk bergerak ke segala arah (dorong penuh untuk lari), geser sisi kanan untuk melihat, serta tombol Lompat, Merangkak, Bertahan, dan Aksi.'
                      : 'Kontrol: WASD gerak bebas 360°, Shift lari, Space lompat, C merangkak/berdiri, Mouse putar kamera bebas, tahan E bertahan, tahan F interaksi.'}
                  </div>

                  <button
                    type="button"
                    data-testid="dismiss-briefing"
                    onClick={onDismissBriefing}
                    className="k3-btn k3-btn-green w-full py-3 px-5 font-bold text-sm rounded-xl cursor-pointer"
                  >
                    Mulai Evakuasi
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* PAUSED MODAL */}
      {mode === 'paused' && (
        <div className="fixed inset-0 bg-[#00172e]/72 flex items-center justify-center p-6 pointer-events-auto">
          <div className="w-full max-w-sm k3-panel rounded-xl overflow-hidden text-center">
            <div className="bg-[#003A70]/90 px-6 py-4 border-b border-[#0072CE]/40">
              <div className="text-[11px] text-[#73eba9] font-semibold mb-0.5">
                {isStudentMode
                  ? `Mode Pelajar ${activeGradeConfig.shortLabel} · Sekolah 1 Lantai (8 Kelas)`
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
                onClick={onBackToTitle}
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
          <div className="fixed inset-0 z-30 bg-[#001428]/78 flex items-center justify-center p-4 pointer-events-auto">
            <div
              data-testid="floor-quiz-modal"
              className="w-full max-w-md k3-panel rounded-xl overflow-hidden shadow-2xl"
            >
              <div className="bg-[#003A70] px-4 py-3 border-b border-[#0072CE]/45 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-[#F5A623]">
                  <HelpCircle className="w-4 h-4 shrink-0" />
                  <span>{quiz.title}</span>
                </div>
                <span className="text-[10px] font-mono-num text-[#93c5fd] font-semibold">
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
                        ? 'k3-btn k3-btn-green text-[#052013] font-bold'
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
                          if (answered) return;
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
                        ? 'bg-[#009B4D]/20 border-[#009B4D]/55 text-[#d1fae5]'
                        : 'bg-[#D92D20]/20 border-[#D92D20]/55 text-[#fee2e2]'
                    }`}
                  >
                    <div className="font-bold mb-0.5">
                      {isCorrect ? 'Benar! (+5 Focus)' : 'Salah — pelajari prosedur ini:'}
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
        <div className="fixed inset-0 z-30 bg-[#00172e]/82 flex items-center justify-center p-3 sm:p-5 pointer-events-auto">
          <div
            data-testid="results-modal"
            className="w-full max-w-2xl k3-panel rounded-xl overflow-hidden max-h-[88vh] sm:max-h-[90vh] flex flex-col"
          >
            {/* Compact Sticky Header */}
            <div className="bg-[#003A70]/90 px-4 py-3 sm:px-5 sm:py-3.5 border-b border-[#0072CE]/45 flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-[#E2E8F0] leading-tight">
                  {statsIsStudent
                    ? `Sekolah 1 Lantai (8 Kelas) · ${getStudentGradeConfig(stats.studentGrade ?? studentGrade).label} · ${magLabel}`
                    : statsIsTsunami
                      ? `Pesisir Pantai → Perbukitan · ${magLabel} · Mode Tsunami`
                      : statsIsHouse
                        ? `Rumah Keluarga 1 Lantai · M ${stats.peakMagnitude.toFixed(1)} · Mode Rumah`
                        : `Gedung 5 Lantai · ${magLabel} · ${getChallengeModeConfig(stats.challengeMode ?? challengeMode).label}`}
                </div>
                <h2
                  className={`font-display text-xl sm:text-3xl font-bold tracking-wide leading-tight truncate ${
                    stats.completed ? 'text-[#73eba9]' : 'text-[#ff8e86]'
                  }`}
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
              <div className="flex items-center gap-2.5 shrink-0">
                <div
                  data-testid="final-rank-badge"
                  className={`w-11 h-11 sm:w-12 sm:h-12 rounded-lg flex flex-col items-center justify-center shrink-0 ${
                    stats.safetyRank === 'S'
                      ? 'k3-btn-green'
                      : stats.safetyRank === 'A'
                        ? 'k3-btn-amber'
                        : 'k3-btn-red'
                  }`}
                >
                  <span className="text-[8px] uppercase tracking-wider leading-none opacity-90">
                    Rank
                  </span>
                  <span className="font-display text-xl sm:text-2xl font-extrabold leading-none">
                    {stats.safetyRank}
                  </span>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-[10px] text-[#E2E8F0] leading-tight">Skor</div>
                  <div className="font-mono-num text-2xl sm:text-3xl font-bold text-[#F5A623] leading-none">
                    {stats.safetyScore}
                  </div>
                  <div className="text-[10px] font-semibold text-[#FFFFFF] leading-tight mt-0.5">
                    {stats.safetyGrade}
                  </div>
                </div>
              </div>
            </div>

            {/* Compact Summary Metrics Strip (always visible, zero bloat) */}
            <div className="px-3.5 pt-2.5 pb-2 sm:px-5 sm:pt-3 border-b border-white/10 shrink-0 bg-[#051a33]/80">
              <div className={`grid gap-1.5 ${statsIsTsunami ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3 sm:grid-cols-6'}`}>
                <div className="k3-recess rounded-lg px-2 py-1.5">
                  <div className="text-[10px] text-[#E2E8F0]/80 leading-tight">Waktu</div>
                  <div className="font-mono-num text-xs sm:text-sm font-semibold text-[#FFFFFF]">
                    {formatTimeMMSS(stats.survivedTime)}
                  </div>
                </div>
                <div className="k3-recess rounded-lg px-2 py-1.5">
                  <div className="text-[10px] text-[#E2E8F0]/80 leading-tight">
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
                    <div className="k3-recess rounded-lg px-2 py-1.5">
                      <div className="text-[10px] text-[#E2E8F0]/80 leading-tight">Focus</div>
                      <div className="font-mono-num text-xs sm:text-sm font-semibold text-[#73eba9]">
                        {Math.round(stats.finalFocus)}%
                      </div>
                    </div>
                    <div className="k3-recess rounded-lg px-2 py-1.5">
                      <div className="text-[10px] text-[#E2E8F0]/80 leading-tight">Berlindung</div>
                      <div className="font-mono-num text-xs sm:text-sm font-semibold text-[#FFFFFF]">
                        {stats.shelterAccuracy}%
                      </div>
                    </div>
                  </>
                )}
                <div className="k3-recess rounded-lg px-2 py-1.5">
                  <div className="text-[10px] text-[#E2E8F0]/80 leading-tight">
                    {statsIsStudent
                      ? 'Teman'
                      : statsIsTsunami
                        ? 'Warga Tugas'
                        : statsIsHouse
                          ? 'Keluarga'
                          : 'Rekan Selamat'}
                  </div>
                  <div className="font-mono-num text-xs sm:text-sm font-semibold text-[#73eba9]">
                    {stats.npcsSaved}/{stats.npcsTotal}
                  </div>
                </div>
                <div className="k3-recess rounded-lg px-2 py-1.5">
                  <div className="text-[10px] text-[#E2E8F0]/80 leading-tight">
                    {statsIsStudent
                      ? 'Tugas'
                      : statsIsTsunami
                        ? 'Kuis Pesisir'
                        : statsIsHouse
                          ? 'Mitigasi'
                          : 'Bahaya'}
                  </div>
                  <div className="font-mono-num text-xs sm:text-sm font-semibold text-[#F5A623]">
                    {statsIsTsunami
                      ? `${stats.quizCorrect ?? 0}/${stats.quizTotal ?? 0}`
                      : `${stats.hazardsCleared}/${stats.hazardsTotal}`}
                  </div>
                </div>
              </div>

              {/* Compact Extra Stats Row (Kuis / Bonus Peran / Waktu) */}
              <div className="flex flex-wrap items-center gap-1.5 mt-1.5 text-[10.5px] font-mono-num">
                <span className="k3-recess rounded px-2 py-0.5 text-[#E2E8F0]">
                  Kuis: <strong className="text-[#F5A623]">{stats.quizCorrect ?? 0}/{stats.quizTotal ?? 0}</strong>
                </span>
                {(stats.roleBonus ?? 0) > 0 && (
                  <span className="k3-recess rounded px-2 py-0.5 text-[#73eba9]">
                    Bonus Peran: +{stats.roleBonus}
                  </span>
                )}
                {(stats.timeBonus ?? 0) > 0 && (
                  <span className="k3-recess rounded px-2 py-0.5 text-[#93c5fd]">
                    Bonus Waktu: +{stats.timeBonus}
                  </span>
                )}
                {(stats.hazardsSpotTotal ?? 0) > 0 && (
                  <span className="k3-recess rounded px-2 py-0.5 text-[#fef08a]">
                    Inspeksi Ruangan: {stats.hazardsSpotted ?? 0}/{stats.hazardsSpotTotal}
                  </span>
                )}
                {(recordFlags?.isNewBestScore || recordFlags?.isNewBestTime) && (
                  <span className="k3-recess rounded px-2 py-0.5 text-[#73eba9] border border-[#009B4D]/55 font-bold">
                    {recordFlags.isNewBestScore && recordFlags.isNewBestTime
                      ? 'REKOR SKOR & WAKTU BARU'
                      : recordFlags.isNewBestScore
                        ? 'REKOR SKOR BARU'
                        : 'REKOR WAKTU BARU'}
                  </span>
                )}
              </div>

              {/* Compact Earned K3 Badges Strip */}
              {unlockedBadges.length > 0 && (
                <div
                  data-testid="k3-badges-strip"
                  className="flex flex-wrap items-center gap-1.5 mt-1.5"
                >
                  <span className="text-[10px] font-semibold text-[#93c5fd] inline-flex items-center gap-1 mr-0.5">
                    <Award className="w-3 h-3 text-[#F5A623]" />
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
                            : 'bg-[#051a33]/80 border-white/15 text-[#E2E8F0]'
                        }`}
                      >
                        {b.title}
                      </span>
                    );
                  })}
                </div>
              )}

              {/* Result Tab Switcher */}
              <div
                className={`grid gap-1.5 mt-2 ${statsIsTsunami ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-2 sm:grid-cols-5'}`}
                role="tablist"
                aria-label="Detail hasil evakuasi"
              >
                <button
                  type="button"
                  role="tab"
                  data-testid="tab-evaluasi"
                  aria-selected={resultTab === 'evaluasi'}
                  onClick={() => setResultTab('evaluasi')}
                  className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
                    resultTab === 'evaluasi'
                      ? 'k3-btn k3-btn-blue text-[#FFFFFF]'
                      : 'k3-btn k3-btn-slate text-[#E2E8F0]'
                  }`}
                >
                  Evaluasi ({checklistRows.filter((c) => c.ok).length}/{checklistRows.length})
                </button>
                <button
                  type="button"
                  role="tab"
                  data-testid="tab-log"
                  aria-selected={resultTab === 'log'}
                  onClick={() => setResultTab('log')}
                  className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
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
                  className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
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
                    className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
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
                  className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
                    statsIsTsunami ? '' : 'col-span-2 sm:col-span-1'
                  } ${
                    resultTab === 'checklist'
                      ? 'k3-btn k3-btn-green text-[#052013]'
                      : 'k3-btn k3-btn-slate text-[#E2E8F0]'
                  }`}
                >
                  Checklist ({activePrepChecklist.filter((i) => prepChecks[i.id]).length}/{activePrepChecklist.length})
                </button>
              </div>
            </div>

            {/* Single Clean Scrollable Body */}
            <div className="flex-1 min-h-0 overflow-y-auto touch-pan-y overscroll-contain px-3.5 py-2.5 sm:px-5 sm:py-3.5">
              {resultTab === 'timeline' ? (
                <div data-testid="mistake-timeline-section" className="flex flex-col gap-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-0.5">
                    <span className="text-xs font-semibold text-[#F5A623]">
                      Linimasa Kejadian &amp; Kesalahan Evakuasi
                    </span>
                    <button
                      type="button"
                      data-testid="timeline-filter-mistakes"
                      onClick={() => setTimelineOnlyMistakes((v) => !v)}
                      className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer border transition-colors ${
                        timelineOnlyMistakes
                          ? 'bg-[#D92D20]/30 border-[#f87171] text-[#fecaca]'
                          : 'bg-[#051a33]/80 border-white/20 text-[#E2E8F0]'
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
                        <div className="rounded-lg border border-white/15 bg-[#051a33]/65 px-3 py-4 text-center text-xs text-[#E2E8F0]/80">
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
                              : 'bg-[#0072CE]/18 border-[#38a3ff]/50'
                            : ev.kind === 'prep'
                              ? 'bg-[#F5A623]/14 border-[#F5A623]/45'
                              : 'bg-[#009B4D]/15 border-[#009B4D]/45';
                      const badgeCls =
                        ev.kind === 'mistake'
                          ? colorblindMode
                            ? 'bg-[#e69f00]/30 text-[#ffedd5]'
                            : 'bg-[#D92D20]/35 text-[#ff8e86]'
                          : ev.kind === 'rescue'
                            ? colorblindMode
                              ? 'bg-[#56b4e9]/30 text-[#e0f2fe]'
                              : 'bg-[#0072CE]/35 text-[#93c5fd]'
                            : ev.kind === 'prep'
                              ? 'bg-[#F5A623]/30 text-[#fde047]'
                              : 'bg-[#009B4D]/35 text-[#73eba9]';
                      return (
                        <div
                          key={`${ev.id}-${ev.timeSec}-${idx}`}
                          className={`rounded-lg border p-2.5 text-xs leading-snug ${cardCls}`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-0.5">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="font-mono-num text-[11px] font-bold text-[#F5A623] shrink-0">
                                {formatTimeMMSS(ev.timeSec)}
                              </span>
                              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-black/30 text-[#E2E8F0] shrink-0">
                                {statsIsStudent ? 'Sekolah' : FLOOR_SHORT_LABELS[ev.floor]}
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
                  <div className="text-xs font-semibold text-[#73eba9] mb-1">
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
                            ? 'bg-[#009B4D]/18 border-[#009B4D]/55'
                            : 'bg-[#051a33]/65 border-white/15 hover:border-[#0072CE]/60'
                        }`}
                      >
                        {checked ? (
                          <CheckSquare className="w-4 h-4 text-[#00c462] shrink-0 mt-0.5" />
                        ) : (
                          <Square className="w-4 h-4 text-[#E2E8F0]/60 shrink-0 mt-0.5" />
                        )}
                        <div>
                          <div className={`text-xs font-semibold leading-snug ${checked ? 'text-[#FFFFFF]' : 'text-[#E2E8F0]'}`}>
                            {item.label}
                          </div>
                          <div className="text-[11px] text-[#E2E8F0]/75 leading-snug mt-0.5">
                            {item.detail}
                          </div>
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
                        <div className="rounded-lg border border-white/15 bg-[#051a33]/70 p-4 text-center text-xs text-[#E2E8F0]/80">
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
                              Perbandingan Split Timer per 10 Meter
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
                            <span className="inline-flex items-center gap-1.5 text-[#F5A623] font-semibold">
                              <span className="w-3 h-0 border-t-2 border-dashed border-[#F5A623] inline-block" />
                              Terbaik (PB)
                            </span>
                          </div>
                        </div>

                        <div className="rounded-lg border border-white/15 bg-[#051a33]/85 p-2">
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
                                stroke="#051a33"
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
                                stroke="#051a33"
                                strokeWidth="1.2"
                              />
                            ))}
                          </svg>
                        </div>

                        <div className="rounded-lg border border-white/15 overflow-hidden">
                          <div className="grid grid-cols-4 bg-[#07264a] text-[10px] font-semibold uppercase tracking-wide text-[#E2E8F0]/80 px-2.5 py-1.5">
                            <span>Jarak</span>
                            <span className="text-right">Sesi Ini</span>
                            <span className="text-right">Terbaik (PB)</span>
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
                                  className="grid grid-cols-4 px-2.5 py-1.5 text-[11px] bg-[#051a33]/60 tabular-nums"
                                >
                                  <span className="font-semibold text-[#FFFFFF]">{d} m</span>
                                  <span className="text-right text-[#38bdf8] font-medium">
                                    {cur !== undefined ? `${cur.toFixed(1)}d` : '-'}
                                  </span>
                                  <span className="text-right text-[#F5A623] font-medium">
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
                                      ? 'PB'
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
                  className={
                    stats.decisionLog && stats.decisionLog.length > 0 && resultTab !== 'evaluasi'
                      ? 'hidden md:block'
                      : 'block'
                  }
                >
                  <div className="hidden md:block text-xs font-semibold text-[#FFFFFF] mb-2">
                    Evaluasi Kesiapsiagaan
                  </div>
                  <div className="flex flex-col gap-1.5">
                    {checklistRows.map((item) => (
                      <div
                        key={item.text}
                        className="flex items-start gap-2 text-[11px] sm:text-xs leading-snug"
                      >
                        {item.ok ? (
                          <CheckSquare className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#009B4D] shrink-0 mt-0.5" />
                        ) : (
                          <Square className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#E2E8F0]/55 shrink-0 mt-0.5" />
                        )}
                        <span className={item.ok ? 'text-[#FFFFFF]' : 'text-[#E2E8F0]/75'}>
                          {item.text}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {stats.decisionLog && stats.decisionLog.length > 0 && (
                  <div
                    data-testid="decision-log-section"
                    className={resultTab !== 'log' ? 'hidden md:block' : 'block'}
                  >
                    <div className="hidden md:block text-xs font-semibold text-[#FFFFFF] mb-2">
                      Log Keputusan Evakuasi
                    </div>
                    <div className="flex flex-col gap-2">
                      {stats.decisionLog.map((entry) => (
                        <div
                          key={entry.id}
                          className={`rounded border p-2 text-[11px] leading-snug ${
                            entry.isSafe
                              ? 'bg-[#009B4D]/14 border-[#009B4D]/45'
                              : 'bg-[#D92D20]/14 border-[#D92D20]/45'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-0.5">
                            <span className="font-bold text-[#FFFFFF]">{entry.title}</span>
                            <span
                              className={`text-[10px] font-semibold px-1.5 py-0.5 rounded shrink-0 ${
                                entry.isSafe
                                  ? 'bg-[#009B4D]/35 text-[#73eba9]'
                                  : 'bg-[#D92D20]/35 text-[#ff8e86]'
                              }`}
                            >
                              {entry.isSafe ? 'Aman' : 'Berisiko'}
                            </span>
                          </div>
                          <div className="font-medium text-[#E2E8F0]">{entry.choiceLabel}</div>
                          <div className="text-[#F5A623] text-[10px] mt-0.5">{entry.impactText}</div>
                          <div className="text-[#E2E8F0]/80 text-[10px] mt-0.5">
                            Pelajaran: {entry.lesson}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              )}
            </div>

            {/* Sticky Bottom Action Bar (always reachable without scrolling) */}
            <div className="shrink-0 border-t border-[#0072CE]/40 bg-[#002244] px-3.5 py-2.5 sm:px-5 sm:py-3 flex flex-col gap-2">
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  data-start="true"
                  onClick={onRestart}
                  className="k3-btn k3-btn-green w-full py-2.5 px-3 text-xs sm:text-sm font-bold rounded-xl cursor-pointer"
                >
                  Ulangi
                </button>
                <button
                  type="button"
                  onClick={handleShareScore}
                  className="k3-btn k3-btn-blue w-full py-2.5 px-3 text-xs sm:text-sm font-bold rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  {shareCopied ? 'Tersalin' : 'Bagikan Skor'}
                </button>
              </div>
              <div className="flex flex-col gap-2 pt-1">
                <span className="text-[11px] text-[#E2E8F0] font-mono-num">
                  Skor Terbaik Mode Ini: {modeRecord ? modeRecord.bestScore : campaignProgress.bestScore}
                  {modeRecord && modeRecord.bestTime > 0 ? ` · Rekor Waktu: ${formatTimeMMSS(modeRecord.bestTime)}` : ''}
                </span>
                <button
                  type="button"
                  onClick={onBackToTitle}
                  className="k3-btn k3-btn-red w-full py-2.5 px-4 text-xs sm:text-sm font-bold rounded-xl cursor-pointer text-center"
                >
                  Kembali ke Menu
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Desktop-only Hints Modal */}
      {!isTouchDevice && showHints && (mode === 'title' || mode === 'playing') && (
        <div
          className="fixed inset-0 z-30 bg-[#00172e]/72 flex items-center justify-center p-6 pointer-events-auto"
          onClick={() => setShowHints(false)}
        >
          <div
            className="w-full max-w-xl k3-panel rounded-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
            data-testid="hints-modal"
          >
            <div className="bg-[#003A70] px-5 py-3.5 border-b border-[#0072CE]/40 flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#FFFFFF]">
                <HelpCircle className="w-4 h-4 text-[#F5A623]" />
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
                ['WASD / Panah', 'Bergerak 360°'],
                ['Shift', 'Lari cepat'],
                ['Mouse', 'Putar kamera bebas'],
                ['C / Ctrl', 'Merangkak / berdiri'],
                ['E (Tahan)', 'Bertahan / Lindungi'],
                ['F (Tahan)', 'Interaksi (Dobrak/APAR/Rekan)'],
                ['V', 'Kamera 3P / 1P'],
                ['Space', 'Lompat / berdiri'],
                ['P', 'Jeda simulasi'],
                ['M', 'Bisukan / nyalakan audio'],
                ['R', 'Ulangi dari awal'],
                ['ESC', 'Tutup / lepas kursor'],
              ].map(([key, label]) => (
                <div key={key} className="flex items-center justify-between gap-2 border-b border-[#0072CE]/25 pb-1.5">
                  <span className="font-mono-num font-semibold text-[#F5A623] whitespace-nowrap">{key}</span>
                  <span className="text-[#E2E8F0] text-right whitespace-nowrap">{label}</span>
                </div>
              ))}
            </div>
            <div className="px-5 pb-4 text-[11px] text-[#E2E8F0]/90">
              {challengeMode === 'student' || isStudentMode
                ? `Prosedur Sekolah 8 Kelas: merunduk di bawah meja kelas saat ${magLabel}, lewati sisi koridor yang aman jika ada halangan, matikan listrik & ambil P3K UKS, ajak teman menuju Titik Kumpul lapangan.`
                : `Prosedur: merunduk di bawah meja saat ${magLabel}, hentikan bahaya gas/api/listrik, selamatkan rekan, dan capai Titik Kumpul.`}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
