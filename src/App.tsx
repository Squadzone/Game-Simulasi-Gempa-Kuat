import { useCallback, useEffect, useRef, useState } from 'react';
import GameScene, {
  type AssetLoadProgress,
  type HousePrepController,
  type HudSnapshot,
  type QuizController,
  type TouchInputState,
  type WorkSessionController,
} from './components/GameScene';
import SchoolScene from './components/SchoolScene';
import HUD from './components/HUD';
import SplashScreen from './components/SplashScreen';
import HouseScene, { type HouseRunResult } from './components/HouseScene';
import TsunamiScene, { type TsunamiController } from './components/TsunamiScene';
import {
  TSUNAMI_QUIZ_BANK,
  getActiveTsunamiProtocolStations,
  getTsunamiPreset,
  isTsunamiBreakerRequired,
  type TsunamiRunResult,
} from './game/tsunamiEngine';
import {
  buildHouseResultTimeline,
  buildTsunamiResultTimeline,
  hasOpenDialogInDom,
  resolveInitialTargetMagnitude,
  resolveRankGradeLabel,
} from './game/uiGuards';
import {
  EMERGENCY_BAG_MAX_SLOTS,
  HOUSE_PREP_DURATION_SEC,
  isHouseStoveFireActive,
  loadEmergencyBagSelection,
  loadHouseLighting,
  saveEmergencyBagSelection,
  saveHouseLighting,
  type HouseLightingMode,
} from './game/houseEngine';
import {
  DEFAULT_MAGNITUDE,
  FLOOR_LABELS,
  WORK_SESSION_DURATION,
  buildDecisionLog,
  getChallengeModeConfig,
  getFloorObjectiveSteps,
  getMagnitudePreset,
  getSchoolObjectiveSteps,
  getStudentGradeConfig,
  loadCampaignProgress,
  loadStudentGrade,
  saveCampaignProgress,
  saveStudentGrade,
  type CampaignProgress,
  type ChallengeMode,
  type FloorId,
  type GameMode,
  type PuzzleFlags,
  type RunStats,
  type ScenarioId,
  type SplitTimePoint,
  type StudentGrade,
} from './game/earthquakeEngine';
import {
  appendRunHistory,
  buildRecordKey,
  evaluateEarnedBadges,
  loadModeRecords,
  loadRunHistory,
  loadUnlockedBadges,
  mergeAndSaveBadges,
  recordRunResult,
  saveModeRecords,
  saveRunHistory,
  type BadgeDef,
  type ModeRecordMap,
  type RunHistoryEntry,
} from './game/progression';
import {
  evaluateDailyChallengeRun,
  loadDailyChallengeState,
  saveDailyChallengeState,
  type DailyChallengeState,
  type DailyMissionDef,
} from './game/dailyChallenge';
import {
  buildHouseHazardMap,
  buildTsunamiHazardMap,
  createPreviewHazardMap,
} from './game/cascadingHazards';
import type { RadioSubtitle } from './utils/radioAlert';
import { resetNpcCueAudio, setNpcCueAudioMuted } from './utils/npcCueAudio';
import { isMobileTouchLayout } from './utils/deviceMode';
import menuBgBuilding from './assets/images/menu_bg_building_1798722270709.jpg';
import menuBgSchool from './assets/images/menu_bg_school_1798722269349.jpg';
import menuBgTsunami from './assets/images/menu_bg_tsunami_1798722270586.jpg';
import menuBgHouse from './assets/images/menu_bg_house_1798722270693.jpg';

const MENU_BACKDROPS = [
  { key: 'building', src: menuBgBuilding },
  { key: 'school', src: menuBgSchool },
  { key: 'tsunami', src: menuBgTsunami },
  { key: 'house', src: menuBgHouse },
] as const;

type MenuBackdropKey = (typeof MENU_BACKDROPS)[number]['key'];

function getMenuBackdropKey(challengeMode: ChallengeMode): MenuBackdropKey {
  if (challengeMode === 'student') return 'school';
  if (challengeMode === 'tsunami') return 'tsunami';
  if (challengeMode === 'house') return 'house';
  return 'building';
}

const MAGNITUDE_KEY = 'simulasi_gempa_kuat_magnitude';
const CHALLENGE_KEY = 'simulasi_gempa_kuat_challenge';
const FULL_SCENARIO_ID: ScenarioId = 'campaign';

function getInitialUrlParams() {
  try {
    const params = new URLSearchParams(window.location.search);
    const modeParam = params.get('mode');
    const gradeParam = params.get('grade');
    return {
      modeParam:
        modeParam === 'student' ||
        modeParam === 'normal' ||
        modeParam === 'time_attack' ||
        modeParam === 'blackout' ||
        modeParam === 'night_aftershock' ||
        modeParam === 'random_start' ||
        modeParam === 'tsunami' ||
        modeParam === 'house'
          ? (modeParam as ChallengeMode)
          : null,
      gradeParam:
        gradeParam === 'sd' || gradeParam === 'smp' || gradeParam === 'sma'
          ? (gradeParam as StudentGrade)
          : null,
    };
  } catch {
    return { modeParam: null, gradeParam: null };
  }
}

function createInitialHud(
  challengeMode: ChallengeMode = 'normal',
  studentGrade: StudentGrade = 'sd',
  targetMagnitude: number = DEFAULT_MAGNITUDE,
): HudSnapshot {
  const isStudent = challengeMode === 'student';
  const isHouse = challengeMode === 'house';
  const isTsunami = challengeMode === 'tsunami';
  const startFloor: FloorId = isStudent || isHouse || isTsunami ? 'floor1' : 'floor5';
  const evacuationOpen = false;
  const doorBreached = false;
  const flags: PuzzleFlags = {
    evacuationOpen,
    gasValveClosed: isStudent,
    powerF5Off: false,
    liftLockF5: isStudent,
    breakerF4Off: isStudent,
    upsF4Off: isStudent,
    alarmF4Pulled: false,
    stoveF3Off: isStudent,
    valveF3Closed: isStudent,
    spillMarkF3: isStudent,
    hasExtinguisher: isStudent,
    fireExtinguished: isStudent,
    mcbShutOff: isStudent,
    doorLatchF2Opened: isStudent,
    doorReleased: isStudent,
    hasGoBag: false,
    mainDoorOpened: false,
    wireBarrierF1: isStudent,
  };
  const objectiveSteps = isStudent
    ? getSchoolObjectiveSteps(
        flags,
        doorBreached,
        [],
        false,
        { inspectedDesk: false, inspectedWindow: false, inspectedDoor: false },
        'calm',
      )
    : getFloorObjectiveSteps(
        startFloor,
        FULL_SCENARIO_ID,
        flags,
        doorBreached,
        [],
        false,
        { inspectedDesk: false, inspectedWindow: false, inspectedDoor: false },
        'seated_work',
      );

  return {
    phase: isStudent || isHouse || isTsunami ? 'calm' : 'seated_work',
    phaseLabel: isHouse
      ? 'Rakit Tas Siaga!'
      : isTsunami
        ? 'Siaga Pesisir'
        : isStudent
          ? 'Kelas Siaga'
          : 'Jam Kerja',
    hint: isHouse
      ? isMobileTouchLayout()
        ? 'Masukkan 6 barang penting ke Tas Siaga dekat pintu'
        : 'Masukkan 6 barang penting ke Tas Siaga dekat pintu [E]'
      : isTsunami
        ? 'Bersiap evakuasi ke bukit aman'
        : isStudent
          ? 'Kenali meja kelas, jendela kaca & pintu keluar'
          : 'Centang persiapan di terminal meja',
    activeFloor: startFloor,
    objectiveSummary: isHouse
      ? 'Ruang Tamu · Rakit Tas Siaga (0/6)'
      : isTsunami
        ? 'Pesisir · Menunggu tanda bahaya'
        : isStudent
          ? `Kelas 1 · ${objectiveSteps[0]?.label ?? 'Kenali meja belajar kokoh'}`
          : `${FLOOR_LABELS.floor5} · ${objectiveSteps[0]?.label ?? 'Selesaikan checklist kerja'}`,
    objectiveSteps: isHouse || isTsunami ? [] : objectiveSteps,
    waypointScreen: null,
    compassHeadingDeg: 0,
    compassMarkers: [],
    magnitude: 0.0,
    intensity: 0,
    health: 100,
    focus: 100,
    focusBlur: 0,
    elapsed: 0,
    progress: 0,
    inShelter: false,
    isCrouching: false,
    isHoldingOn: false,
    isProtectingHead: false,
    evacuationOpen,
    playerArea: isStudent || isHouse || isTsunami ? 'hall' : 'office',
    stumbling: false,
    dangerZoneLabel: null,
    elevatorWarningActive: false,
    nearJammedDoor: false,
    doorBreachProgress: 0,
    doorBreached,
    hasExtinguisher: false,
    doorReleased: isStudent || isHouse || isTsunami,
    npcsSaved: 0,
    npcsTotal: isHouse ? 4 : isStudent || isTsunami ? 6 : 11,
    hazardsCleared: 0,
    hazardsTotal: isStudent
      ? 3
      : isHouse
        ? isHouseStoveFireActive(targetMagnitude)
          ? 4
          : 3
        : isTsunami
          ? TSUNAMI_QUIZ_BANK.length +
            (isTsunamiBreakerRequired(targetMagnitude) ? 1 : 0) +
            getActiveTsunamiProtocolStations(targetMagnitude).length
          : 15,
    contextualPrompt: null,
    medkitHealedAt: 0,
    steamBlur: 0,
    smokeLevel: 0,
    electricFlash: 0,
    chromaticIntensity: 0,
    damageFlash: 0,
    pointerLocked: false,
    assetSource: 'procedural',
    seismographSignal: 0,
    distanceToAssembly: isHouse ? 14 : isTsunami ? 260 : isStudent ? 22 : 68,
    workSession: {
      active: !isStudent && !isHouse && !isTsunami,
      elapsed: 0,
      duration: WORK_SESSION_DURATION,
      tasksCompleted: [false, false, false],
      warningTriggered: false,
    },
    zoneLesson: null,
    challengeMode,
    studentGrade,
    activeRoomLabel: isHouse
      ? 'Ruang Tamu'
      : isTsunami
        ? 'Area Pesisir'
        : isStudent
          ? 'Kelas 1'
          : undefined,
    timeRemaining: isHouse
      ? HOUSE_PREP_DURATION_SEC
      : isTsunami
        ? getTsunamiPreset(targetMagnitude).waveArrivalSec
        : challengeMode === 'time_attack'
          ? (getChallengeModeConfig('time_attack').timeLimitSec ?? 420)
          : null,
    quizCorrect: 0,
    quizTotal: 0,
    hazardsSpotted: 0,
    hazardsSpotTotal: 3,
    obstacleCue: null,
    minimap: null,
    aftershockWarning:
      import.meta.env.DEV &&
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('previewWarning') === '1'
        ? {
            active: true,
            secondsLeft: 3.4,
            progress: 0.24,
            expectedMagnitude: 6.8,
            source: 'timeline',
          }
        : null,
  };
}

const INITIAL_SUBTITLE: RadioSubtitle = {
  active: false,
  text: '',
  tone: 'info',
};

function createInitialLoadProgress(challengeMode: ChallengeMode): AssetLoadProgress {
  return {
    modeGroup:
      challengeMode === 'tsunami'
        ? 'tsunami'
        : challengeMode === 'house'
          ? 'house'
          : challengeMode === 'student'
            ? 'school'
            : 'building',
    loaded: 0,
    total: 1,
    ratio: 0,
    stages: {
      structure: false,
      environment: false,
      props: false,
      characters: false,
    },
    allLoaded: false,
  };
}

export default function App() {
  const [urlOverrides] = useState(getInitialUrlParams);
  const [mode, setMode] = useState<GameMode>(() => {
    const params = new URLSearchParams(window.location.search);
    if (import.meta.env.DEV && params.get('previewResults') === '1') return 'victory';
    if (import.meta.env.DEV && params.get('previewWarning') === '1') return 'playing';
    return params.get('autostart') === '1' ? 'playing' : 'title';
  });
  const [splashVisible, setSplashVisible] = useState<boolean>(() => {
    const params = new URLSearchParams(window.location.search);
    if (
      import.meta.env.DEV &&
      (params.get('previewResults') === '1' ||
        params.get('previewWarning') === '1' ||
        params.get('nosplash') === '1')
    ) {
      return false;
    }
    return params.get('autostart') === '1';
  });
  const [studentGrade, setStudentGrade] = useState<StudentGrade>(() => {
    return urlOverrides.gradeParam ?? loadStudentGrade();
  });
  const [challengeMode, setChallengeMode] = useState<ChallengeMode>(() => {
    if (urlOverrides.modeParam) return urlOverrides.modeParam;
    try {
      const saved = localStorage.getItem(CHALLENGE_KEY) as ChallengeMode | null;
      if (
        saved === 'normal' ||
        saved === 'time_attack' ||
        saved === 'blackout' ||
        saved === 'night_aftershock' ||
        saved === 'random_start' ||
        saved === 'student' ||
        saved === 'tsunami' ||
        saved === 'house'
      ) {
        return saved;
      }
    } catch {
      // ignore
    }
    return 'normal';
  });
  const [loadProgress, setLoadProgress] = useState<AssetLoadProgress>(() =>
    createInitialLoadProgress(challengeMode),
  );
  const loadProgressRef = useRef<AssetLoadProgress>(loadProgress);
  const nosplashParam =
    import.meta.env.DEV &&
    new URLSearchParams(window.location.search).get('nosplash') === '1';
  const [targetMagnitude, setTargetMagnitude] = useState<number>(() => {
    let savedRaw: string | null = null;
    try {
      savedRaw = localStorage.getItem(MAGNITUDE_KEY);
    } catch {
      savedRaw = null;
    }
    return resolveInitialTargetMagnitude({
      challengeMode,
      urlModeParam: urlOverrides.modeParam,
      urlGradeParam: urlOverrides.gradeParam,
      studentGrade,
      savedMagnitudeRaw: savedRaw,
    });
  });
  const [briefingOpen, setBriefingOpen] = useState<boolean>(false);
  const [muted, setMuted] = useState(false);
  const [restartToken, setRestartToken] = useState(0);
  const [hud, setHud] = useState<HudSnapshot>(() =>
    createInitialHud(challengeMode, studentGrade, targetMagnitude),
  );
  const handleHudUpdate = useCallback((next: HudSnapshot) => {
    if (
      import.meta.env.DEV &&
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('previewWarning') === '1'
    ) {
      setHud({
        ...next,
        workSession: { ...next.workSession, active: false },
        aftershockWarning: next.aftershockWarning ?? {
          active: true,
          secondsLeft: 3.4,
          progress: 0.24,
          expectedMagnitude: 6.8,
          source: 'timeline',
        },
      });
      return;
    }
    setHud(next);
  }, []);
  const [subtitle, setSubtitle] = useState<RadioSubtitle>(INITIAL_SUBTITLE);
  const [stats, setStats] = useState<RunStats | null>(() => {
    const params = new URLSearchParams(window.location.search);
    if (!import.meta.env.DEV || params.get('previewResults') !== '1') return null;
    return {
      scenarioId: FULL_SCENARIO_ID,
      challengeMode,
      survivedTime: 210,
      peakMagnitude: 6.0,
      shelterAccuracy: 28,
      damageTaken: 12,
      hitsTaken: 1,
      finalHealth: 88,
      finalFocus: 10,
      minFocus: 10,
      completed: true,
      safetyScore: 88,
      safetyRank: 'A',
      safetyGrade: 'Tanggap Darurat',
      npcsSaved: 5,
      npcsTotal: 6,
      hazardsCleared: 13,
      hazardsTotal: 15,
      workTasksCompleted: 0,
      reachedFloor: 'floor1',
      checklist: {
        dropCoverHold: true,
        stayedInsideDuringPeak: true,
        protectedDuringAftershock: true,
        avoidedElevator: true,
        neutralizedHazards: true,
        rescuedSurvivors: true,
        reachedAssemblyPoint: true,
      },
      decisionLog: buildDecisionLog({
        workTasksDoneCount: 0,
        dropCoverHold: true,
        stayedInsideDuringPeak: true,
        avoidedElevator: true,
        npc1Saved: true,
        hazardsCleared: 13,
        hazardsTotal: 15,
        protectedDuringAftershock: true,
        aftershockOccurred: true,
        hasGoBag: true,
        npcsSaved: 4,
        npcsTotal: 6,
        completed: true,
      }),
      distanceTraveled: 84,
      splitTimes: [
        { distanceM: 10, elapsedSec: 28 },
        { distanceM: 20, elapsedSec: 54 },
        { distanceM: 30, elapsedSec: 78 },
        { distanceM: 40, elapsedSec: 101 },
        { distanceM: 50, elapsedSec: 127 },
        { distanceM: 60, elapsedSec: 152 },
        { distanceM: 70, elapsedSec: 179 },
        { distanceM: 80, elapsedSec: 204 },
      ],
      hazardMap: createPreviewHazardMap(challengeMode),
      routeReplay: {
        mode: challengeMode === 'student' ? 'student' : challengeMode === 'house' ? 'house' : 'building',
        durationSec: 210,
        points: [
          { t: 0, normX: 18, normY: 15, floor: 'floor5', kind: 'start', label: 'Mulai Lt. 5' },
          { t: 10, normX: 29, normY: 15, floor: 'floor5', kind: 'shelter', label: 'Berlindung di kolong meja' },
          { t: 24, normX: 46, normY: 15, floor: 'floor5', kind: 'move' },
          { t: 36, normX: 64, normY: 15, floor: 'floor5', kind: 'move' },
          { t: 48, normX: 66, normY: 33, floor: 'floor4', kind: 'move' },
          { t: 60, normX: 55, normY: 33, floor: 'floor4', kind: 'mistake', label: 'Terbentur plafon gypsum runtuh' },
          { t: 62, normX: 52, normY: 33, floor: 'floor4', kind: 'crawl', label: 'Merangkak presisi di bawah plafon gypsum' },
          { t: 74, normX: 38, normY: 33, floor: 'floor4', kind: 'calm', label: 'Tenangkan penyintas' },
          { t: 88, normX: 22, normY: 33, floor: 'floor4', kind: 'move' },
          { t: 102, normX: 24, normY: 51, floor: 'floor3', kind: 'move' },
          { t: 118, normX: 44, normY: 51, floor: 'floor3', kind: 'valve', label: 'Tutup katup pipa uap darurat' },
          { t: 136, normX: 68, normY: 51, floor: 'floor3', kind: 'move' },
          { t: 154, normX: 66, normY: 69, floor: 'floor2', kind: 'detour', label: 'Ambil jalur alternatif' },
          { t: 174, normX: 36, normY: 69, floor: 'floor2', kind: 'move' },
          { t: 192, normX: 38, normY: 87, floor: 'floor1', kind: 'move' },
          { t: 210, normX: 16, normY: 87, floor: 'floor1', kind: 'finish', label: 'Titik Kumpul Aman' },
        ],
        mistakes: [
          {
            id: 'prev_err_1',
            t: 60,
            normX: 55,
            normY: 33,
            floorLabel: 'Lt. 4',
            kind: 'obstacle',
            title: 'Terbentur plafon gypsum runtuh',
            tip: 'Tekan Ctrl / tombol Jongkok untuk merangkak di bawah plafon gypsum.',
            severity: 'medium',
          },
        ],
        detours: [
          {
            id: 'dyn_f4_corridor',
            label: 'Plafon Gypsum Runtuh Lt. 4',
            normX: 52,
            normY: 33,
            detourNormX: 56,
            detourNormY: 35,
            floorLabel: 'Lt. 4',
            triggered: true,
            bypassedCleanly: true,
            kind: 'crawl_gypsum',
          },
          {
            id: 'dyn_f3_corridor',
            label: 'Pipa Uap Panas Lt. 3',
            normX: 44,
            normY: 51,
            detourNormX: 47,
            detourNormY: 53,
            floorLabel: 'Lt. 3',
            triggered: true,
            bypassedCleanly: true,
            kind: 'steam_pipe',
            valveCleared: true,
          },
        ],
      },
    };
  });
  const [cameraMode, setCameraMode] = useState<'third' | 'first'>('third');
  const [colorblindMode, setColorblindMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('sgk_colorblind_mode') === '1';
    } catch {
      return false;
    }
  });
  const [startFloorOverride, setStartFloorOverride] = useState<FloorId | null>(null);
  const [campaignProgress, setCampaignProgress] = useState<CampaignProgress>(() =>
    loadCampaignProgress(),
  );
  const campaignProgressRef = useRef<CampaignProgress>(campaignProgress);
  campaignProgressRef.current = campaignProgress;
  const [modeRecords, setModeRecords] = useState<ModeRecordMap>(() => loadModeRecords());
  const modeRecordsRef = useRef<ModeRecordMap>(modeRecords);
  modeRecordsRef.current = modeRecords;
  const [runHistory, setRunHistory] = useState<RunHistoryEntry[]>(() => loadRunHistory());
  const runHistoryRef = useRef<RunHistoryEntry[]>(runHistory);
  runHistoryRef.current = runHistory;
  const [unlockedBadges, setUnlockedBadges] = useState<BadgeDef['id'][]>(() =>
    loadUnlockedBadges(),
  );
  const [lastRunBadges, setLastRunBadges] = useState<BadgeDef['id'][]>([]);
  const [dailyState, setDailyState] = useState<DailyChallengeState>(() =>
    loadDailyChallengeState(),
  );
  const dailyStateRef = useRef<DailyChallengeState>(dailyState);
  dailyStateRef.current = dailyState;
  const [newlyCompletedDailyIds, setNewlyCompletedDailyIds] = useState<string[]>([]);
  const [recordFlags, setRecordFlags] = useState<{
    isNewBestScore: boolean;
    isNewBestTime: boolean;
  }>({ isNewBestScore: false, isNewBestTime: false });
  const [prevBestSplits, setPrevBestSplits] = useState<SplitTimePoint[] | null>(() => {
    const params = new URLSearchParams(window.location.search);
    if (!import.meta.env.DEV || params.get('previewResults') !== '1') return null;
    return [
      { distanceM: 10, elapsedSec: 32 },
      { distanceM: 20, elapsedSec: 58 },
      { distanceM: 30, elapsedSec: 81 },
      { distanceM: 40, elapsedSec: 109 },
      { distanceM: 50, elapsedSec: 132 },
      { distanceM: 60, elapsedSec: 150 },
      { distanceM: 70, elapsedSec: 176 },
      { distanceM: 80, elapsedSec: 212 },
    ];
  });
  const [quizSeed, setQuizSeed] = useState<number>(() => (Date.now() ^ Math.floor(Math.random() * 0xffff)) >>> 0);

  const [activeQuizFloor, setActiveQuizFloor] = useState<FloorId | null>(null);
  const [houseBagIds, setHouseBagIds] = useState<string[]>(() =>
    loadEmergencyBagSelection(),
  );
  const [houseLighting, setHouseLighting] = useState<HouseLightingMode>(() =>
    loadHouseLighting(),
  );

  const workControlRef = useRef<WorkSessionController | null>(null);
  const quizControlRef = useRef<QuizController | null>(null);
  const tsunamiControlRef = useRef<TsunamiController | null>(null);
  const housePrepControlRef = useRef<HousePrepController | null>(null);
  const seismographValueRef = useRef<number>(0);
  const healthBarRef = useRef<HTMLDivElement | null>(null);
  const damageVignetteRef = useRef<HTMLDivElement | null>(null);
  const touchInputRef = useRef<TouchInputState>({
    moveX: 0,
    moveY: 0,
    lookDeltaX: 0,
    lookDeltaY: 0,
    crouching: false,
    holdAction: false,
    breachDoor: false,
    jumpRequested: false,
    zoomDelta: 0,
    zoomReset: false,
  });

  useEffect(() => {
    const attr =
      mode === 'victory' || mode === 'gameover' ? 'gameover' : mode;
    document.body.dataset.state = attr;
    if (mode !== 'playing') {
      resetNpcCueAudio();
    }
  }, [mode]);

  useEffect(() => {
    setNpcCueAudioMuted(muted);
  }, [muted]);

  const resetTouchInputs = useCallback(() => {
    touchInputRef.current.crouching = false;
    touchInputRef.current.holdAction = false;
    touchInputRef.current.breachDoor = false;
    touchInputRef.current.jumpRequested = false;
    touchInputRef.current.moveX = 0;
    touchInputRef.current.moveY = 0;
    touchInputRef.current.lookDeltaX = 0;
    touchInputRef.current.lookDeltaY = 0;
    touchInputRef.current.zoomDelta = 0;
    touchInputRef.current.zoomReset = false;
  }, []);

  const handleAssetLoadProgress = useCallback((next: AssetLoadProgress) => {
    loadProgressRef.current = next;
    setLoadProgress(next);
  }, []);

  const ensureSplashIfLoading = useCallback(
    (targetChallengeMode: ChallengeMode = challengeMode) => {
      const neededGroup: 'building' | 'school' | 'tsunami' | 'house' =
        targetChallengeMode === 'tsunami'
          ? 'tsunami'
          : targetChallengeMode === 'house'
            ? 'house'
            : targetChallengeMode === 'student'
              ? 'school'
              : 'building';
      const cur = loadProgressRef.current;
      if (!cur.allLoaded || cur.modeGroup !== neededGroup) {
        if (cur.modeGroup !== neededGroup) {
          const resetProgress: AssetLoadProgress = {
            ...cur,
            modeGroup: neededGroup,
            allLoaded: false,
            ratio: Math.min(cur.ratio, 0.25),
            stages: {
              ...cur.stages,
              characters: false,
              props: false,
            },
          };
          loadProgressRef.current = resetProgress;
          setLoadProgress(resetProgress);
        }
        if (!nosplashParam) {
          setSplashVisible(true);
        }
      }
    },
    [challengeMode, nosplashParam],
  );

  const handleStart = useCallback(() => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    resetTouchInputs();
    setStartFloorOverride(null);
    setStats(null);
    setLastRunBadges([]);
    setRecordFlags({ isNewBestScore: false, isNewBestTime: false });
    setPrevBestSplits(null);
    setQuizSeed((s) => (s * 1664525 + 1013904223 + (Date.now() & 0xff)) >>> 0);
    setSubtitle(INITIAL_SUBTITLE);
    setActiveQuizFloor(null);
    setHud(createInitialHud(challengeMode, studentGrade, targetMagnitude));
    setBriefingOpen(true);
    ensureSplashIfLoading(challengeMode);
    setRestartToken((n) => n + 1);
    setMode('playing');
  }, [resetTouchInputs, challengeMode, studentGrade, targetMagnitude, ensureSplashIfLoading]);

  const handleDismissBriefing = useCallback(() => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    setBriefingOpen(false);
  }, []);

  const handleSplashComplete = useCallback(() => {
    setSplashVisible(false);
  }, []);

  useEffect(() => {
    if (mode !== 'title' || splashVisible) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        const target = e.target as HTMLElement | null;
        if (
          target?.closest?.('button, a, input, select, textarea, [role="dialog"], [role="alertdialog"], [role="radio"], [role="tab"]') ||
          hasOpenDialogInDom()
        ) {
          return;
        }
        e.preventDefault();
        const startBtn = document.querySelector<HTMLButtonElement>('[data-start="true"]');
        if (startBtn) {
          startBtn.click();
        } else {
          handleStart();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, splashVisible, handleStart]);

  useEffect(() => {
    if (mode !== 'playing' || !briefingOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        handleDismissBriefing();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [mode, briefingOpen, handleDismissBriefing]);

  const handleResume = useCallback(() => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    setMode('playing');
  }, []);

  const handleRestart = useCallback(() => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    resetTouchInputs();
    setBriefingOpen(false);
    setStartFloorOverride(null);
    setStats(null);
    setLastRunBadges([]);
    setRecordFlags({ isNewBestScore: false, isNewBestTime: false });
    setPrevBestSplits(null);
    setQuizSeed((s) => (s * 1664525 + 1013904223 + (Date.now() & 0xff)) >>> 0);
    setSubtitle(INITIAL_SUBTITLE);
    setActiveQuizFloor(null);
    setHud(createInitialHud(challengeMode, studentGrade, targetMagnitude));
    ensureSplashIfLoading(challengeMode);
    setRestartToken((n) => n + 1);
    setMode('playing');
  }, [resetTouchInputs, challengeMode, studentGrade, targetMagnitude, ensureSplashIfLoading]);

  const handleBackToTitle = useCallback(() => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    resetTouchInputs();
    setBriefingOpen(false);
    setActiveQuizFloor(null);
    setStartFloorOverride(null);
    setStats(null);
    setSubtitle(INITIAL_SUBTITLE);
    setSplashVisible(false);
    const resetProgress = createInitialLoadProgress(challengeMode);
    loadProgressRef.current = resetProgress;
    setLoadProgress(resetProgress);
    setRestartToken((n) => n + 1);
    setMode('title');
  }, [resetTouchInputs, challengeMode]);

  const handleTogglePause = useCallback(() => {
    setMode((prev) =>
      prev === 'playing' ? 'paused' : prev === 'paused' ? 'playing' : prev,
    );
  }, []);

  const handleToggleMute = useCallback(() => {
    setMuted((m) => !m);
  }, []);

  const handleToggleCameraMode = useCallback(() => {
    setCameraMode((prev) => (prev === 'third' ? 'first' : 'third'));
  }, []);

  const handleToggleTsunamiSeaView = useCallback(() => {
    tsunamiControlRef.current?.toggleSeaView();
  }, []);

  const handleToggleHouseBagItem = useCallback((id: string) => {
    setHouseBagIds((prev) => {
      const next = prev.includes(id)
        ? prev.filter((x) => x !== id)
        : prev.length < EMERGENCY_BAG_MAX_SLOTS
          ? [...prev, id]
          : prev;
      saveEmergencyBagSelection(next);
      return next;
    });
  }, []);

  const handleSelectHouseLighting = useCallback((next: HouseLightingMode) => {
    setHouseLighting(next);
    saveHouseLighting(next);
  }, []);

  const handleHouseFinishPrep = useCallback(() => {
    housePrepControlRef.current?.finishPrep();
  }, []);

  const handleHouseDropItem = useCallback(() => {
    housePrepControlRef.current?.dropCarriedItem();
  }, []);

  const handleHouseRemoveBagItem = useCallback((id: string) => {
    housePrepControlRef.current?.removePackedItem(id);
  }, []);

  const handleHouseInteractPrep = useCallback(() => {
    housePrepControlRef.current?.interactPrep();
  }, []);

  const handleToggleColorblindMode = useCallback(() => {
    setColorblindMode((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('sgk_colorblind_mode', next ? '1' : '0');
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const handleCompleteWorkTask = useCallback((index: 0 | 1 | 2) => {
    workControlRef.current?.completeTask(index);
  }, []);

  const handleSkipWork = useCallback(() => {
    workControlRef.current?.skipWork();
  }, []);

  const handleSelectMagnitude = useCallback((mag: number) => {
    const preset = getMagnitudePreset(mag);
    setTargetMagnitude(preset.value);
    try {
      localStorage.setItem(MAGNITUDE_KEY, String(preset.value));
    } catch {
      // ignore
    }
  }, []);

  const handleSelectChallengeMode = useCallback(
    (nextMode: ChallengeMode) => {
      const nextGroup: 'building' | 'school' | 'tsunami' | 'house' =
        nextMode === 'tsunami'
          ? 'tsunami'
          : nextMode === 'house'
            ? 'house'
            : nextMode === 'student'
              ? 'school'
              : 'building';
      if (loadProgressRef.current.modeGroup !== nextGroup) {
        const nextProgress: AssetLoadProgress = {
          ...loadProgressRef.current,
          modeGroup: nextGroup,
          allLoaded: false,
          ratio: Math.min(loadProgressRef.current.ratio, 0.25),
          stages: {
            ...loadProgressRef.current.stages,
            characters: false,
            props: false,
          },
        };
        loadProgressRef.current = nextProgress;
        setLoadProgress(nextProgress);
      }
      setChallengeMode(nextMode);
      if (nextMode === 'tsunami') {
        const preset = getTsunamiPreset(targetMagnitude);
        setTargetMagnitude(preset.magnitude);
      }
      try {
        localStorage.setItem(CHALLENGE_KEY, nextMode);
      } catch {
        // ignore
      }
    },
    [targetMagnitude],
  );

  const handleSelectStudentGrade = useCallback((nextGrade: StudentGrade) => {
    setStudentGrade(nextGrade);
    saveStudentGrade(nextGrade);
  }, []);

  const handleSelectDailyMission = useCallback(
    (mission: DailyMissionDef) => {
      if (mission.modeHint !== 'any') {
        handleSelectChallengeMode(mission.modeHint);
      }
      if (mission.minMagnitude && targetMagnitude < mission.minMagnitude) {
        handleSelectMagnitude(mission.minMagnitude);
      }
    },
    [handleSelectChallengeMode, handleSelectMagnitude, targetMagnitude],
  );

  const handleQuizTrigger = useCallback((floor: FloorId) => {
    setActiveQuizFloor(floor);
  }, []);

  const handleQuizAnswer = useCallback((isCorrect: boolean) => {
    quizControlRef.current?.recordAnswer(isCorrect);
  }, []);

  const handleQuizClose = useCallback(() => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    setActiveQuizFloor(null);
  }, []);

  const handleGameEnd = useCallback(
    (finalStats: RunStats) => {
      setBriefingOpen(false);
      setActiveQuizFloor(null);
      setStats(finalStats);
      const recordKey = buildRecordKey(challengeMode, targetMagnitude, studentGrade);

      const recRes = recordRunResult(
        modeRecordsRef.current,
        recordKey,
        finalStats.safetyScore,
        finalStats.survivedTime,
        finalStats.completed,
        finalStats.splitTimes,
      );
      modeRecordsRef.current = recRes.next;
      saveModeRecords(recRes.next);
      setModeRecords(recRes.next);
      setRecordFlags({
        isNewBestScore: recRes.isNewBestScore,
        isNewBestTime: recRes.isNewBestTime,
      });
      setPrevBestSplits(recRes.prevBestSplits);

      const earned = evaluateEarnedBadges(finalStats, challengeMode, targetMagnitude);
      setLastRunBadges(earned);
      setUnlockedBadges(mergeAndSaveBadges(earned));

      const evalRes = evaluateDailyChallengeRun(
        dailyStateRef.current,
        finalStats,
        challengeMode,
        targetMagnitude,
      );
      dailyStateRef.current = evalRes.nextState;
      saveDailyChallengeState(evalRes.nextState);
      setDailyState(evalRes.nextState);
      setNewlyCompletedDailyIds(evalRes.newlyCompletedIds);

      const entry: RunHistoryEntry = {
        id: `run-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
        timestamp: Date.now(),
        challengeMode,
        studentGrade: challengeMode === 'student' ? studentGrade : undefined,
        magnitude: targetMagnitude,
        score: finalStats.safetyScore,
        rank: finalStats.safetyRank,
        survivedTime: Math.round(finalStats.survivedTime),
        npcsSaved: finalStats.npcsSaved,
        npcsTotal: finalStats.npcsTotal,
        completed: finalStats.completed,
      };
      const nextHistory = appendRunHistory(runHistoryRef.current, entry, 15);
      runHistoryRef.current = nextHistory;
      saveRunHistory(nextHistory);
      setRunHistory(nextHistory);

      const nextCampaign: CampaignProgress = {
        unlockedChapter: 3,
        bestScore: Math.max(campaignProgressRef.current.bestScore, finalStats.safetyScore),
        bestTime: Math.max(
          campaignProgressRef.current.bestTime,
          Math.floor(finalStats.survivedTime),
        ),
      };
      campaignProgressRef.current = nextCampaign;
      saveCampaignProgress(nextCampaign);
      setCampaignProgress(nextCampaign);

      setMode(finalStats.completed ? 'victory' : 'gameover');
    },
    [challengeMode, targetMagnitude, studentGrade],
  );

  const handleTsunamiFinish = useCallback(
    (res: TsunamiRunResult) => {
      const mappedRank: RunStats['safetyRank'] = res.safetyRank;
      const statsObj: RunStats = {
        scenarioId: FULL_SCENARIO_ID,
        survivedTime: res.elapsedSimSec,
        peakMagnitude: res.magnitude,
        shelterAccuracy: res.completed ? 100 : 40,
        damageTaken: Math.max(0, 100 - res.healthLeft),
        hitsTaken: Math.max(0, Math.round((100 - res.healthLeft) / 20)),
        finalHealth: res.healthLeft,
        finalFocus: res.finalFocus ?? 100,
        minFocus: res.minFocus ?? res.finalFocus ?? 100,
        completed: res.completed,
        safetyScore: res.score,
        safetyRank: mappedRank,
        safetyGrade: resolveRankGradeLabel(mappedRank),
        npcsSaved: res.taskNpcsSaved,
        npcsTotal: res.taskNpcsTotal,
        hazardsCleared:
          res.quizCorrect +
          (isTsunamiBreakerRequired(res.magnitude) && res.breakerCut ? 1 : 0) +
          (res.protocolDone ?? 0) +
          (res.mitigationDone ?? 0),
        hazardsTotal:
          TSUNAMI_QUIZ_BANK.length +
          (isTsunamiBreakerRequired(res.magnitude) ? 1 : 0) +
          (res.protocolTotal ?? getActiveTsunamiProtocolStations(res.magnitude).length) +
          (res.mitigationTotal ?? 5),
        workTasksCompleted: 0,
        reachedFloor: 'floor1',
        checklist: {
          dropCoverHold: Boolean(res.protectedDuringQuake),
          stayedInsideDuringPeak: Boolean(res.protectedDuringQuake),
          protectedDuringAftershock: res.completed,
          avoidedElevator: true,
          neutralizedHazards:
            Boolean(res.breakerCut) ||
            res.quizCorrect > 0 ||
            (res.protocolDone ?? 0) > 0 ||
            (res.mitigationDone ?? 0) > 0,
          rescuedSurvivors: res.taskNpcsSaved >= res.taskNpcsTotal,
          reachedAssemblyPoint: res.completed,
        },
        decisionLog: [
          {
            id: 'tsunami_quake_response',
            floor: 'floor1',
            title: 'Respons Gempa',
            choiceLabel: res.protectedDuringQuake
              ? 'Berlindung saat guncangan awal'
              : 'Tidak merunduk saat guncangan puncak',
            isSafe: Boolean(res.protectedDuringQuake),
            impactText: res.breakerCut
              ? 'Panel listrik pantai diputus'
              : 'Panel listrik pantai belum diputus',
            lesson: 'Lindungi kepala saat gempa, lalu menjauh dari pantai.',
          },
          {
            id: 'tsunami_protocol_sop',
            floor: 'floor1',
            title: 'Prosedur Tsunami 5 Menit',
            choiceLabel: `${res.protocolDone ?? 0}/${res.protocolTotal ?? getActiveTsunamiProtocolStations(res.magnitude).length} prosedur dilakukan`,
            isSafe:
              (res.protocolDone ?? 0) >=
              (res.protocolTotal ?? getActiveTsunamiProtocolStations(res.magnitude).length),
            impactText: 'Sirine · Tas Siaga · Katup Gas · Rambu Bukit · Radio Posko',
            lesson: 'Setiap prosedur pesisir menekan risiko kebakaran, salah arah, dan korban susulan.',
          },
          {
            id: 'tsunami_mitigation_self',
            floor: 'floor1',
            title: 'Mitigasi Mandiri & TES',
            choiceLabel: `${res.mitigationDone ?? 0}/${res.mitigationTotal ?? 5} tantangan mitigasi`,
            isSafe: (res.mitigationDone ?? 0) >= 3,
            impactText: 'Radio BMKG · Pelampung · Pita SAR · Drainase · Inspeksi TES Lt.2',
            lesson: 'Mitigasi mandiri mempercepat evakuasi dan membantu tim SAR bekerja efektif.',
          },
          {
            id: 'tsunami_outcome',
            floor: 'floor1',
            title:
              res.evacuationRoute === 'vertical_shelter'
                ? 'Evakuasi Vertikal (TES)'
                : 'Evakuasi Bukit',
            choiceLabel: res.completed
              ? res.evacuationRoute === 'vertical_shelter'
                ? `Tiba di Dek Atap TES (${res.maxElevationM} m)`
                : `Tiba di Titik Kumpul Bukit (${res.maxElevationM} m)`
              : `Tertahan di elevasi ${res.maxElevationM} m`,
            isSafe: res.completed,
            impactText: `Warga: ${res.taskNpcsSaved}/${res.taskNpcsTotal} · P3K: ${res.medkitsUsed ?? 0}`,
            lesson: `Menuju elevasi aman ≥ ${getTsunamiPreset(res.magnitude).safeElevationM} m (Bukit Aman atau Dek Atap TES).`,
          },
          ...(res.quizTotal > 0
            ? [
                {
                  id: 'tsunami_quiz',
                  floor: 'floor1' as FloorId,
                  title: 'Kuis Pesisir',
                  choiceLabel: `${res.quizCorrect}/${res.quizTotal} benar`,
                  isSafe: res.quizCorrect >= res.quizTotal,
                  impactText:
                    res.quizCorrect >= res.quizTotal
                      ? 'Semua kuis benar'
                      : `${res.quizTotal - res.quizCorrect} jawaban salah`,
                  lesson: 'Tunggu pengumuman resmi sebelum kembali ke pantai.',
                },
              ]
            : []),
        ],
        distanceTraveled: res.distanceTraveled,
        splitTimes: res.splitTimes,
        challengeMode: 'tsunami',
        quizCorrect: res.quizCorrect,
        quizTotal: res.quizTotal,
        timeline: buildTsunamiResultTimeline(res),
        hazardMap: buildTsunamiHazardMap({
          magnitude: res.magnitude,
          breakerCut: Boolean(res.breakerCut),
          completed: res.completed,
          completedProtocolIds: res.completedProtocolIds,
          completedMitigationIds: res.completedMitigationIds,
          evacuationRoute: res.evacuationRoute,
        }),
        routeReplay: res.routeReplay,
      };
      handleGameEnd(statsObj);
    },
    [handleGameEnd],
  );

  const handleHouseFinish = useCallback(
    (res: HouseRunResult) => {
      const mappedRank: RunStats['safetyRank'] = res.safetyRank;
      const hasStoveFire = isHouseStoveFireActive(res.peakMagnitude);
      const hazardsCleared =
        (res.gasClosed ? 1 : 0) +
        (res.mcbTripped ? 1 : 0) +
        (res.bagPicked ? 1 : 0) +
        (hasStoveFire && res.stoveFireOut ? 1 : 0);
      const hazardsTotal = hasStoveFire ? 4 : 3;
      if (res.bagItemIds.length > 0) {
        setHouseBagIds(res.bagItemIds);
      }
      const statsObj: RunStats = {
        scenarioId: FULL_SCENARIO_ID,
        survivedTime: res.elapsedSec,
        peakMagnitude: res.peakMagnitude,
        shelterAccuracy: res.dropCoverHeld ? 100 : 35,
        damageTaken: Math.max(0, 100 - res.healthLeft),
        hitsTaken: Math.max(0, Math.round((100 - res.healthLeft) / 20)),
        finalHealth: res.healthLeft,
        finalFocus: res.finalFocus ?? 100,
        minFocus: res.minFocus ?? res.finalFocus ?? 100,
        completed: res.completed,
        safetyScore: res.safetyScore,
        safetyRank: mappedRank,
        safetyGrade: res.safetyGrade,
        npcsSaved: res.familySaved,
        npcsTotal: res.familyTotal,
        hazardsCleared,
        hazardsTotal,
        workTasksCompleted: res.bagEssentialCount,
        reachedFloor: 'floor1',
        checklist: {
          dropCoverHold: res.dropCoverHeld,
          stayedInsideDuringPeak: res.dropCoverHeld,
          protectedDuringAftershock: Boolean(res.aftershockProtected ?? res.completed),
          avoidedElevator: true,
          neutralizedHazards: res.gasClosed && res.mcbTripped,
          rescuedSurvivors: res.familySaved >= res.familyTotal,
          reachedAssemblyPoint: res.completed,
        },
        decisionLog: [
          {
            id: 'house_shelter',
            floor: 'floor1',
            title: 'Berlindung Saat Gempa',
            choiceLabel: res.dropCoverHeld
              ? 'Berlindung di kolong meja'
              : 'Tidak berlindung penuh di kolong meja',
            isSafe: res.dropCoverHeld,
            impactText: `Susulan: ${res.aftershockProtected ? 'Aman' : 'Terpapar'} · P3K: ${res.medkitsUsed ?? 0}`,
            lesson: 'Berlindung di kolong meja hingga guncangan reda.',
          },
          {
            id: 'house_mitigation',
            floor: 'floor1',
            title: 'Gas & Listrik',
            choiceLabel: hasStoveFire
              ? `LPG: ${res.gasClosed ? 'Tutup' : 'Buka'} · MCB: ${res.mcbTripped ? 'Mati' : 'Nyala'} · Api: ${res.stoveFireOut ? 'Padam' : 'Aktif'}`
              : `LPG: ${res.gasClosed ? 'Tutup' : 'Buka'} · MCB: ${res.mcbTripped ? 'Mati' : 'Nyala'}`,
            isSafe: res.gasClosed && res.mcbTripped,
            impactText: `Tas Siaga: ${res.bagPicked ? `${res.bagEssentialCount}/6 barang penting` : 'Belum diambil'}`,
            lesson: 'Tutup regulator LPG dan matikan MCB sebelum keluar.',
          },
          {
            id: 'house_family',
            floor: 'floor1',
            title: 'Evakuasi Keluarga',
            choiceLabel: `${res.familySaved}/${res.familyTotal} anggota keluarga selamat`,
            isSafe: res.familySaved >= res.familyTotal,
            impactText: res.completed
              ? 'Tiba di halaman terbuka'
              : 'Evakuasi belum selesai',
            lesson: 'Dampingi keluarga keluar menuju halaman terbuka.',
          },
        ],
        distanceTraveled: res.distanceTraveled,
        splitTimes: res.splitTimes,
        challengeMode: 'house',
        quizCorrect: res.quizCorrect,
        quizTotal: res.quizTotal,
        timeline: buildHouseResultTimeline({
          elapsedSec: res.elapsedSec,
          peakMagnitude: res.peakMagnitude,
          completed: res.completed,
          dropCoverHeld: res.dropCoverHeld,
          gasClosed: res.gasClosed,
          mcbTripped: res.mcbTripped,
          bagPicked: res.bagPicked,
          bagEssentialCount: res.bagEssentialCount,
          familySaved: res.familySaved,
          familyTotal: res.familyTotal,
          stoveFireOut: res.stoveFireOut,
          hasStoveFire,
        }),
        hazardMap: buildHouseHazardMap({
          magnitude: res.peakMagnitude,
          gasClosed: res.gasClosed,
          mcbTripped: res.mcbTripped,
          bagPicked: res.bagPicked,
          stoveFireOut: Boolean(res.stoveFireOut),
          completed: res.completed,
        }),
        routeReplay: res.routeReplay,
      };
      handleGameEnd(statsObj);
    },
    [handleGameEnd],
  );

  const is3DSceneActive = mode === 'playing' || mode === 'paused';
  const isTsunamiActive = is3DSceneActive && challengeMode === 'tsunami';
  const isHouseActive = is3DSceneActive && challengeMode === 'house';
  const isGameSceneActive = is3DSceneActive && !isTsunamiActive && !isHouseActive;
  const activeMenuBackdropKey = getMenuBackdropKey(challengeMode);

  const activeRecordKey = buildRecordKey(challengeMode, targetMagnitude, studentGrade);
  const activeModeRecord = modeRecords[activeRecordKey] ?? null;

  return (
    <main className="relative w-full h-full overflow-hidden bg-[#0a1220]">
      {!is3DSceneActive && (
        <div
          aria-hidden="true"
          data-testid="static-menu-bg"
          data-backdrop={activeMenuBackdropKey}
          className="fixed inset-0 z-0 overflow-hidden bg-[#0a1220] pointer-events-none select-none"
        >
          {MENU_BACKDROPS.map(({ key, src }) => (
            <img
              key={key}
              src={src}
              alt=""
              decoding="async"
              className={`absolute inset-0 w-full h-full object-cover object-center transition-opacity duration-300 ${
                activeMenuBackdropKey === key ? 'opacity-100' : 'opacity-0'
              }`}
            />
          ))}
          <div className="absolute inset-0 bg-gradient-to-b from-[#071222]/65 via-[#071222]/45 to-[#071222]/75" />
        </div>
      )}

      {isTsunamiActive ? (
        <TsunamiScene
          mode={mode}
          restartToken={restartToken}
          magnitude={getTsunamiPreset(targetMagnitude).magnitude}
          isPlaying={!splashVisible && !briefingOpen && mode === 'playing'}
          muted={muted}
          cameraMode={cameraMode}
          colorblindMode={colorblindMode}
          touchInputRef={touchInputRef}
          seismographValueRef={seismographValueRef}
          healthBarRef={healthBarRef}
          damageVignetteRef={damageVignetteRef}
          tsunamiControlRef={tsunamiControlRef}
          onHudUpdate={handleHudUpdate}
          onSubtitle={setSubtitle}
          onTogglePause={handleTogglePause}
          onToggleMute={handleToggleMute}
          onToggleCameraMode={handleToggleCameraMode}
          onRequestRestart={handleRestart}
          onLoadProgress={handleAssetLoadProgress}
          onFinishRun={handleTsunamiFinish}
        />
      ) : isHouseActive ? (
        <HouseScene
          mode={mode}
          restartToken={restartToken}
          isPlaying={!splashVisible && !briefingOpen && mode === 'playing'}
          muted={muted}
          cameraMode={cameraMode}
          colorblindMode={colorblindMode}
          targetMagnitude={targetMagnitude}
          lightingMode={houseLighting}
          bagItemIds={houseBagIds}
          housePrepControlRef={housePrepControlRef}
          touchInputRef={touchInputRef}
          seismographValueRef={seismographValueRef}
          healthBarRef={healthBarRef}
          damageVignetteRef={damageVignetteRef}
          onHudUpdate={handleHudUpdate}
          onSubtitle={setSubtitle}
          onTogglePause={handleTogglePause}
          onToggleMute={handleToggleMute}
          onToggleCameraMode={handleToggleCameraMode}
          onRequestRestart={handleRestart}
          onLoadProgress={handleAssetLoadProgress}
          onFinishRun={handleHouseFinish}
        />
      ) : isGameSceneActive ? (
        challengeMode === 'student' ? (
          <SchoolScene
            mode={mode}
            briefingPaused={briefingOpen || splashVisible}
            restartToken={restartToken}
            muted={muted}
            cameraMode={cameraMode}
            targetMagnitude={targetMagnitude}
            studentGrade={studentGrade}
            quizPaused={activeQuizFloor !== null}
            colorblindMode={colorblindMode}
            touchInputRef={touchInputRef}
            quizControlRef={quizControlRef}
            seismographValueRef={seismographValueRef}
            healthBarRef={healthBarRef}
            damageVignetteRef={damageVignetteRef}
            onHudUpdate={handleHudUpdate}
            onAssetLoadProgress={handleAssetLoadProgress}
            onSubtitle={setSubtitle}
            onQuizTrigger={handleQuizTrigger}
            onGameEnd={handleGameEnd}
            onTogglePause={handleTogglePause}
            onToggleMute={handleToggleMute}
            onToggleCameraMode={handleToggleCameraMode}
            onRequestRestart={handleRestart}
          />
        ) : (
          <GameScene
            mode={mode}
            briefingPaused={briefingOpen || splashVisible}
            restartToken={restartToken}
            muted={muted}
            cameraMode={cameraMode}
            targetMagnitude={targetMagnitude}
            scenarioId={FULL_SCENARIO_ID}
            challengeMode={challengeMode}
            quizPaused={activeQuizFloor !== null}
            colorblindMode={colorblindMode}
            startFloorOverride={startFloorOverride}
            touchInputRef={touchInputRef}
            workControlRef={workControlRef}
            quizControlRef={quizControlRef}
            seismographValueRef={seismographValueRef}
            healthBarRef={healthBarRef}
            damageVignetteRef={damageVignetteRef}
            onHudUpdate={handleHudUpdate}
            onAssetLoadProgress={handleAssetLoadProgress}
            onSubtitle={setSubtitle}
            onQuizTrigger={handleQuizTrigger}
            onGameEnd={handleGameEnd}
            onTogglePause={handleTogglePause}
            onToggleMute={handleToggleMute}
            onToggleCameraMode={handleToggleCameraMode}
            onRequestRestart={handleRestart}
          />
        )
      ) : null}

      <HUD
        mode={mode}
        briefingOpen={briefingOpen && !splashVisible}
        hud={hud}
        subtitle={subtitle}
        muted={muted}
        cameraMode={cameraMode}
        colorblindMode={colorblindMode}
        targetMagnitude={targetMagnitude}
        challengeMode={challengeMode}
        studentGrade={studentGrade}
        activeQuizFloor={activeQuizFloor}
        quizSeed={quizSeed}
        campaignProgress={campaignProgress}
        modeRecord={activeModeRecord}
        modeRecords={modeRecords}
        runHistory={runHistory}
        recordFlags={recordFlags}
        bestSplits={prevBestSplits ?? activeModeRecord?.bestSplits ?? null}
        lastRunBadges={lastRunBadges}
        unlockedBadges={unlockedBadges}
        dailyState={dailyState}
        newlyCompletedDailyIds={newlyCompletedDailyIds}
        stats={stats}
        houseBagIds={houseBagIds}
        houseLighting={houseLighting}
        seismographValueRef={seismographValueRef}
        healthBarRef={healthBarRef}
        damageVignetteRef={damageVignetteRef}
        touchInputRef={touchInputRef}
        onStart={handleStart}
        onDismissBriefing={handleDismissBriefing}
        onResume={handleResume}
        onRestart={handleRestart}
        onBackToTitle={handleBackToTitle}
        onToggleMute={handleToggleMute}
        onTogglePause={handleTogglePause}
        onToggleCameraMode={handleToggleCameraMode}
        onToggleColorblindMode={handleToggleColorblindMode}
        onSelectMagnitude={handleSelectMagnitude}
        onSelectChallengeMode={handleSelectChallengeMode}
        onSelectStudentGrade={handleSelectStudentGrade}
        onSelectDailyMission={handleSelectDailyMission}
        onToggleHouseBagItem={handleToggleHouseBagItem}
        onSelectHouseLighting={handleSelectHouseLighting}
        onHouseFinishPrep={handleHouseFinishPrep}
        onHouseDropItem={handleHouseDropItem}
        onHouseRemoveBagItem={handleHouseRemoveBagItem}
        onHouseInteractPrep={handleHouseInteractPrep}
        onToggleTsunamiSeaView={handleToggleTsunamiSeaView}
        onQuizAnswer={handleQuizAnswer}
        onQuizClose={handleQuizClose}
        onCompleteWorkTask={handleCompleteWorkTask}
        onSkipWork={handleSkipWork}
      />

      {splashVisible && mode === 'playing' && (
        <SplashScreen
          loadProgress={loadProgress}
          challengeMode={challengeMode}
          studentGrade={studentGrade}
          colorblindMode={colorblindMode}
          onComplete={handleSplashComplete}
        />
      )}
    </main>
  );
}
