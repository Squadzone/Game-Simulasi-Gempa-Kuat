import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  applyPlayerCalmAction,
  computeNpcPanicStep,
  getNpcPanicTier,
  pickCalmReassuranceLine,
  pickMedkitReliefLine,
  pickNpcDialogue,
  shouldEmitNpcDialogue,
  type NpcDialogueTrigger,
  type NpcPanicSnapshot,
  type NpcSpeechBubbleState,
} from '../game/npcDialogues';
import {
  computeDebrisDustProfile,
  computeLayeredCameraShake,
} from '../game/shakeAndDust';
import {
  computeHudEmitInterval,
  computeOptimalAnisotropy,
} from '../game/renderPerf';
import {
  applyPinchZoomScale,
  applyWheelZoomDelta,
  getPlayfieldPinchTouches,
  isPlayfieldZoomTarget,
} from '../game/cameraZoom';
import { playNpcDialogCueMp3, preloadNpcDialogCueMp3s } from '../utils/npcCueAudio';
import { resolveBuildingFootstepSurface } from '../game/footstepSurface';
import {
  DEFAULT_MAGNITUDE,
  FLOOR_ELEVATION,
  WORK_SESSION_DURATION,
  FLOOR_LABELS,
  advanceInteractableHold,
  appendTimelineEvent,
  buildCompassMarkers,
  buildDecisionLog,
  buildStudentDecisionLog,
  calculateDamage,
  calculateShelterAccuracy,
  computeAftershockEarlyWarning,
  computeCompassHeadingDeg,
  computeEarthquakeDamageProfile,
  computeFloorChevronAngle,
  resolveNavTargetColors,
  computeFloorPathWaypoints,
  computeNpcTargetSpeed,
  computeSafetyScore,
  computeSchoolPathWaypoints,
  computeSpatialAudioPan,
  computeStudentSafetyScore,
  dampAngleRad,
  evaluateIndoorSmokeHazard,
  evaluateScenarioQuake,
  findNearestInteractable,
  generateRunVariation,
  getActiveObjectiveTarget,
  getChallengeModeConfig,
  getClassroomLabelAt,
  getDangerZoneAt,
  getFloorFromY,
  getFloorLessonToast,
  getFloorObjectiveSteps,
  getMagnitudePreset,
  getMagnitudeTaskDifficulty,
  getScenarioConfig,
  getSchoolActiveObjectiveTarget,
  getSchoolObjectiveSteps,
  getStudentGradeConfig,
  isPointInBox,
  isPointUnderLowHazard,
  isPointUnderShelter,
  resolveWalkablePosition3D,
  sampleSeismicNoise,
  stepFocus,
  stepNpcCompanion3D,
  type ActiveWaypoint,
  type AftershockWarningInfo,
  type AxisBox,
  type ChallengeMode,
  type CompassMarker,
  type FloorId,
  type GameMode,
  type InteractableNode,
  type MinimapHazardPin,
  type MinimapNpcPin,
  type MinimapState,
  type NpcCompanion,
  type NpcRole,
  type ObjectiveStep,
  type ObstacleCue,
  type PrologChecklist,
  type PuzzleFlags,
  type QuakePhase,
  type RunStats,
  type RunVariation,
  type SafetyChecklist,
  type ScenarioId,
  type SchoolObjectivePositions,
  type SplitTimePoint,
  type StudentGrade,
  type TimelineEventEntry,
  type TimelineEventKind,
  type TrailPoint,
  type WalkableZone3D,
  type WaypointPositions,
  type WorkSessionSnapshot,
  type ZoneLessonToast,
} from '../game/earthquakeEngine';
import {
  computeSmoothCameraCrouchParams,
  createSmoothCameraCrouchParams,
} from '../game/crouchPoseBlending';
import {
  ROOM_HALF_D,
  ROOM_HALF_W,
  ROOM_HEIGHT,
  buildOfficeScene,
  type OfficeMaterials,
} from '../game/sceneBuilders';
import {
  buildFloor1Scene,
  buildFloor2Scene,
  buildFloor3Scene,
  buildFloor4Scene,
} from '../game/floorBuilders';
import { buildSchoolScene } from '../game/schoolBuilder';
import { buildFloorAnnexRooms } from '../game/annexRooms';
import { generateRunLayout, type RunLayout } from '../game/runLayout';
import {
  createBuildingDynamicEvents,
  createSchoolDynamicEvents,
  evaluateDynamicObstaclePassage,
  isNearDynamicValve,
  resolveActorSeparation,
  stepDynamicCollapseEvent,
  type DynamicRouteEvent,
} from '../game/dynamicRoutes';
import {
  projectWorldToMapNorm,
  recordRouteMistakeWithTrail,
  recordRoutePoint,
  type RouteDetourSummary,
  type RouteMistake,
  type RoutePoint,
} from '../game/routeReplay';
import {
  buildDynamicCollapseMesh,
  createDustBurstSystem,
  createShortCircuitArcSystem,
  createSmokePlumeSystem,
  createStructuralCrackSystem,
} from '../utils/environmentalFx';
import {
  buildBuildingHazardMap,
  computeCameraPullDampRate,
  dampScalarExp,
} from '../game/cascadingHazards';
import { recordSplitPoint } from '../game/progression';
import { stepDynamicScatterProp } from '../game/quakeDamageSystem';
import { populateBuildingOfficeFurniture } from '../game/officeFurniture';
import {
  buildPlayerCharacter,
  type ActionPose,
  type CharacterRig,
  type CharacterRole,
} from '../game/playerCharacter';
import {
  EarthquakeAudioEngine,
  type NpcPanicType,
  type RubbleMaterial,
  type SirenVariant,
} from '../utils/audioEngine';
import {
  createProceduralPBR,
  createSoftParticleTexture,
  disposePBRSet,
  fitModelToBox,
  loadPolyHavenHDRI,
  loadPolyHavenModel,
  loadPolyHavenTexture,
  type PBRMaterialMaps,
  type TextureKind,
} from '../utils/polyHavenLoader';
import {
  RADIO_MESSAGES,
  RadioAlertSystem,
  formatPWaveMessage,
  type RadioMessageKey,
  type RadioSubtitle,
} from '../utils/radioAlert';
import { isMobileTouchLayout } from '../utils/deviceMode';

export type PlayerArea =
  | 'office'
  | 'corridor'
  | 'stairwell'
  | 'hall'
  | 'archive'
  | 'lobby'
  | 'courtyard';

export interface ContextualPrompt {
  id: string;
  label: string;
  progress: number;
  eligible: boolean;
  blockedMessage: string | null;
  actionPose: ActionPose;
}

function getActionPoseForNodeType(type: InteractableNode['type']): ActionPose {
  switch (type) {
    case 'power_panel_f5':
    case 'breaker_f4':
    case 'ups_f4':
    case 'mcb_breaker':
      return 'flip_switch';
    case 'lift_lock_f5':
    case 'alarm_pull_f4':
    case 'door_latch_f2':
    case 'door_release':
      return 'pull_lever';
    case 'gas_valve':
    case 'valve_f3':
      return 'turn_valve';
    case 'stove_f3':
      return 'turn_knob';
    case 'npc_rescue':
    case 'npc_assist':
      return 'help_npc';
    case 'medkit':
      return 'use_medkit';
    case 'hazard_spot':
    case 'extinguisher':
    case 'go_bag':
    case 'spill_mark_f3':
    case 'wire_barrier_f1':
      return 'pickup_low';
    case 'fire_panel':
      return 'spray_apar';
    case 'door_breach':
    case 'main_exit_door':
    default:
      return 'push_door';
  }
}

export interface WaypointScreenIndicator {
  x: number;
  y: number;
  visible: boolean;
  onScreen: boolean;
  distance: number;
  label: string;
  kind: ActiveWaypoint['kind'];
  bearingDeg?: number;
  relativeAngleDeg?: number;
}

export interface HudSnapshot {
  phase: QuakePhase;
  phaseLabel: string;
  hint: string;
  activeFloor: FloorId;
  objectiveSummary: string;
  objectiveSteps: ObjectiveStep[];
  waypointScreen: WaypointScreenIndicator | null;
  compassHeadingDeg: number;
  compassMarkers: CompassMarker[];
  magnitude: number;
  intensity: number;
  health: number;
  focus: number;
  focusBlur: number;
  elapsed: number;
  progress: number;
  inShelter: boolean;
  isCrouching: boolean;
  isHoldingOn: boolean;
  isProtectingHead: boolean;
  evacuationOpen: boolean;
  playerArea: PlayerArea;
  stumbling: boolean;
  dangerZoneLabel: string | null;
  elevatorWarningActive: boolean;
  nearJammedDoor: boolean;
  doorBreachProgress: number;
  doorBreached: boolean;
  hasExtinguisher: boolean;
  doorReleased: boolean;
  npcsSaved: number;
  npcsTotal: number;
  hazardsCleared: number;
  hazardsTotal: number;
  contextualPrompt: ContextualPrompt | null;
  medkitHealedAt: number;
  steamBlur: number;
  smokeLevel: number;
  electricFlash: number;
  chromaticIntensity: number;
  damageFlash: number;
  pointerLocked: boolean;
  assetSource: 'procedural' | 'polyhaven';
  seismographSignal: number;
  distanceToAssembly: number;
  workSession: WorkSessionSnapshot;
  zoneLesson: ZoneLessonToast | null;
  challengeMode: ChallengeMode;
  studentGrade?: StudentGrade;
  activeRoomLabel?: string;
  timeRemaining: number | null;
  quizCorrect: number;
  quizTotal: number;
  hazardsSpotted: number;
  hazardsSpotTotal: number;
  obstacleCue: ObstacleCue;
  minimap: MinimapState | null;
  tsunamiTelemetry?: {
    waveEtaSec: number;
    elevationM: number;
    safeElevationM: number;
    crowdSafe: number;
    crowdTotal: number;
    inWater: boolean;
    lookingAtSea: boolean;
  };
  houseTelemetry?: {
    gasValveClosed: boolean;
    breakerTripped: boolean;
    emergencyBagPicked: boolean;
    bagEssCount: number;
    bagTotalCount: number;
    bagLightingBonus: boolean;
  };
  houseBagPrep?: {
    active: boolean;
    timeRemainingSec: number;
    maxSlots: number;
    packedIds: string[];
    carriedItemId: string | null;
    nearestItemId: string | null;
    nearBagDrop: boolean;
    readinessScore: number;
    essentialCount: number;
    totalWeightKg: number;
  };
  npcBubble?: NpcSpeechBubbleState | null;
  npcPanicIndicator?: NpcPanicSnapshot | null;
  aftershockWarning?: AftershockWarningInfo | null;
}

export interface QuizController {
  recordAnswer: (isCorrect: boolean) => void;
}

export interface WorkSessionController {
  completeTask: (index: 0 | 1 | 2) => void;
  skipWork: () => void;
}

export interface HousePrepController {
  finishPrep: () => void;
  dropCarriedItem: () => void;
  removePackedItem: (id: string) => void;
  interactPrep: () => void;
}

export interface TouchInputState {
  moveX: number;
  moveY: number;
  lookDeltaX: number;
  lookDeltaY: number;
  crouching: boolean;
  holdAction: boolean;
  breachDoor: boolean;
  jumpRequested: boolean;
  zoomDelta?: number;
  zoomReset?: boolean;
}

export interface AssetLoadProgress {
  modeGroup?: 'building' | 'school' | 'tsunami' | 'house';
  loaded: number;
  total: number;
  ratio: number;
  charsLoaded?: number;
  charsTotal?: number;
  envLoaded?: number;
  envTotal?: number;
  propsLoaded?: number;
  propsTotal?: number;
  stages: {
    structure: boolean;
    environment: boolean;
    props: boolean;
    characters: boolean;
  };
  allLoaded: boolean;
}

interface GameSceneProps {
  mode: GameMode;
  briefingPaused: boolean;
  restartToken: number;
  muted: boolean;
  cameraMode: 'third' | 'first';
  targetMagnitude: number;
  scenarioId: ScenarioId;
  challengeMode?: ChallengeMode;
  studentGrade?: StudentGrade;
  quizPaused?: boolean;
  colorblindMode?: boolean;
  startFloorOverride: FloorId | null;
  touchInputRef: React.MutableRefObject<TouchInputState>;
  workControlRef: React.MutableRefObject<WorkSessionController | null>;
  quizControlRef?: React.MutableRefObject<QuizController | null>;
  seismographValueRef: React.MutableRefObject<number>;
  healthBarRef: React.MutableRefObject<HTMLDivElement | null>;
  damageVignetteRef: React.MutableRefObject<HTMLDivElement | null>;
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onAssetLoadProgress?: (progress: AssetLoadProgress) => void;
  onSubtitle: (sub: RadioSubtitle) => void;
  onQuizTrigger?: (floor: FloorId) => void;
  onGameEnd: (stats: RunStats) => void;
  onTogglePause: () => void;
  onToggleMute: () => void;
  onToggleCameraMode: () => void;
  onRequestRestart: () => void;
}

interface DebrisSlot {
  active: boolean;
  telegraph: number;
  x: number;
  z: number;
  floorY: number;
  y: number;
  vy: number;
  rotSpeedX: number;
  rotSpeedZ: number;
  damage: number;
  mesh: THREE.Mesh;
  ring: THREE.Mesh;
}

const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _tmpFogColor = new THREE.Color();
const _shoulder = new THREE.Vector3();
const _desiredCamPos = new THREE.Vector3();
const _camDir = new THREE.Vector3();
const _rayDir = new THREE.Vector3();
const _smoothCamPos = new THREE.Vector3();
const _g1pPos = new THREE.Vector3();
const _g1pLook = new THREE.Vector3();
const _g3pPos = new THREE.Vector3();
const _g3pLook = new THREE.Vector3();
const _gSmoothLook = new THREE.Vector3();
const _tmpBox = new THREE.Box3();
const _tmpBoxSize = new THREE.Vector3();
const _projVec = new THREE.Vector3();

const SPAWN_POS = { x: 0.95, z: 2.25 };
const SPAWN_YAW = 0.68;
const SPAWN_PITCH = -0.06;

const EYE_STAND = 1.62;
const EYE_CROUCH = 0.44;
const PLAYER_RADIUS = 0.3;

const TEXTURE_KINDS: TextureKind[] = [
  'concreteWall',
  'floorTile',
  'woodOak',
  'ceilingTile',
  'brushedMetal',
  'rugFabric',
  'asphalt',
  'rubble',
  'fabric',
];

const FLOOR_RANK: Record<FloorId, number> = {
  floor5: 0,
  floor4: 1,
  floor3: 2,
  floor2: 3,
  floor1: 4,
};

function safeVibrate(pattern: number | number[]): void {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  try {
    const nav = navigator as unknown as { userActivation?: { hasBeenActive?: boolean } };
    if (nav.userActivation && nav.userActivation.hasBeenActive === false) return;
    navigator.vibrate(pattern);
  } catch {
    // Ignore Vibration API security errors in iframe/sandboxes
  }
}

export default function GameScene({
  mode,
  briefingPaused,
  restartToken,
  muted,
  cameraMode,
  targetMagnitude,
  scenarioId,
  challengeMode = 'normal',
  studentGrade = 'sd',
  quizPaused = false,
  colorblindMode = false,
  startFloorOverride,
  touchInputRef,
  workControlRef,
  quizControlRef,
  seismographValueRef,
  healthBarRef,
  damageVignetteRef,
  onHudUpdate,
  onAssetLoadProgress,
  onSubtitle,
  onQuizTrigger,
  onGameEnd,
  onTogglePause,
  onToggleMute,
  onToggleCameraMode,
  onRequestRestart,
}: GameSceneProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const modeRef = useRef<GameMode>(mode);
  const briefingPausedRef = useRef<boolean>(briefingPaused || quizPaused);
  const mutedRef = useRef<boolean>(muted);
  const cameraModeRef = useRef<'third' | 'first'>(cameraMode);
  const colorblindModeRef = useRef<boolean>(colorblindMode);
  const targetMagnitudeRef = useRef<number>(targetMagnitude ?? DEFAULT_MAGNITUDE);
  const scenarioIdRef = useRef<ScenarioId>(scenarioId);
  const challengeModeRef = useRef<ChallengeMode>(challengeMode);
  const studentGradeRef = useRef<StudentGrade>(studentGrade);
  const startFloorOverrideRef = useRef<FloorId | null>(startFloorOverride);
  const restartTokenRef = useRef<number>(restartToken);
  const callbacksRef = useRef({
    onHudUpdate,
    onAssetLoadProgress,
    onSubtitle,
    onQuizTrigger,
    onGameEnd,
    onTogglePause,
    onToggleMute,
    onToggleCameraMode,
    onRequestRestart,
  });

  useEffect(() => {
    callbacksRef.current = {
      onHudUpdate,
      onAssetLoadProgress,
      onSubtitle,
      onQuizTrigger,
      onGameEnd,
      onTogglePause,
      onToggleMute,
      onToggleCameraMode,
      onRequestRestart,
    };
  }, [
    onHudUpdate,
    onAssetLoadProgress,
    onSubtitle,
    onQuizTrigger,
    onGameEnd,
    onTogglePause,
    onToggleMute,
    onToggleCameraMode,
    onRequestRestart,
  ]);

  const resetFnRef = useRef<(() => void) | null>(null);
  const audioRef = useRef<EarthquakeAudioEngine | null>(null);
  const radioRef = useRef<RadioAlertSystem | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);

  useEffect(() => {
    modeRef.current = mode;
    if (mode !== 'playing' && document.pointerLockElement) {
      try {
        document.exitPointerLock?.();
      } catch {
        // Ignore pointer lock exit errors in sandboxed iframes
      }
    }
    if (mode === 'title') {
      audioRef.current?.stopAll(true);
      radioRef.current?.reset();
      radioRef.current?.setActive(false);
      safeVibrate(0);
    } else if (mode === 'victory' || mode === 'gameover') {
      audioRef.current?.stopAll(true);
      radioRef.current?.setActive(false);
      safeVibrate(0);
    } else {
      radioRef.current?.setActive(true);
      radioRef.current?.setPaused(mode === 'paused' || briefingPausedRef.current);
      audioRef.current?.setPaused(mode === 'paused' || briefingPausedRef.current);
    }
  }, [mode]);

  useEffect(() => {
    const paused = briefingPaused || quizPaused;
    briefingPausedRef.current = paused;
    if (modeRef.current === 'playing') {
      audioRef.current?.setPaused(paused);
      radioRef.current?.setPaused(paused);
    }
  }, [briefingPaused, quizPaused]);

  useEffect(() => {
    mutedRef.current = muted;
    audioRef.current?.setMuted(muted);
    radioRef.current?.setMuted(muted);
  }, [muted]);

  useEffect(() => {
    cameraModeRef.current = cameraMode;
  }, [cameraMode]);

  useEffect(() => {
    colorblindModeRef.current = colorblindMode;
  }, [colorblindMode]);

  useEffect(() => {
    targetMagnitudeRef.current = targetMagnitude;
  }, [targetMagnitude]);

  useEffect(() => {
    scenarioIdRef.current = scenarioId;
  }, [scenarioId]);

  useEffect(() => {
    challengeModeRef.current = challengeMode;
  }, [challengeMode]);

  useEffect(() => {
    studentGradeRef.current = studentGrade;
  }, [studentGrade]);

  useEffect(() => {
    startFloorOverrideRef.current = startFloorOverride;
  }, [startFloorOverride]);

  useEffect(() => {
    scenarioIdRef.current = scenarioId;
    challengeModeRef.current = challengeMode;
    studentGradeRef.current = studentGrade;
    startFloorOverrideRef.current = startFloorOverride;
    if (restartToken !== restartTokenRef.current) {
      restartTokenRef.current = restartToken;
      resetFnRef.current?.();
    }
  }, [restartToken, scenarioId, challengeMode, studentGrade, startFloorOverride]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const isMobile = Boolean(
      window.matchMedia?.('(pointer: coarse)').matches || window.innerWidth < 768,
    );

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl && !isMobile,
        powerPreference: 'high-performance',
        stencil: false,
        preserveDrawingBuffer: false,
      });
    } catch {
      setWebglError('Peramban tidak dapat menampilkan simulasi.');
      callbacksRef.current.onAssetLoadProgress?.({
        loaded: 1,
        total: 1,
        ratio: 1,
        stages: {
          structure: true,
          environment: true,
          props: true,
          characters: true,
        },
        allLoaded: true,
      });
      return;
    }
    setWebglError(null);

    let loadInitComplete = false;
    let firstFrameRendered = false;
    let fontsReady = !document.fonts?.ready;
    let envQueued = false;
    const envTotal = TEXTURE_KINDS.length + 1;
    let envDone = 0;
    let officePropsQueued = false;
    let officePropsTotal = 0;
    let officePropsDone = 0;
    let schoolPropsQueued = false;
    let schoolPropsTotal = 0;
    let schoolPropsDone = 0;
    let adultCharsTotal = 0;
    let adultCharsDone = 0;
    let studentCharsTotal = 0;
    let studentCharsDone = 0;
    let waitingSecondaryForAdultChars = false;
    let waitingSecondaryForStudentChars = false;
    let adultCharsRemaining = 0;
    let studentCharsRemaining = 0;
    let progressQueued = false;

    const emitAssetProgressNow = () => {
      progressQueued = false;
      const activeModeGroup: 'building' | 'school' =
        challengeModeRef.current === 'student' ? 'school' : 'building';
      const waitingSecondary =
        activeModeGroup === 'school'
          ? waitingSecondaryForStudentChars
          : waitingSecondaryForAdultChars;
      const activeCharsQueued =
        activeModeGroup === 'school' ? studentCharsQueued : adultCharsQueued;
      const charsTotal =
        activeModeGroup === 'school' ? studentCharsTotal : adultCharsTotal;
      const charsDone =
        activeModeGroup === 'school' ? studentCharsDone : adultCharsDone;
      const propsQueued =
        activeModeGroup === 'school' ? schoolPropsQueued : officePropsQueued;
      const propsTotal =
        activeModeGroup === 'school' ? schoolPropsTotal : officePropsTotal;
      const propsDone =
        activeModeGroup === 'school' ? schoolPropsDone : officePropsDone;

      const structureReady = firstFrameRendered && loadInitComplete;
      const environmentReady = envQueued && envDone >= envTotal;
      const propsReady =
        loadInitComplete && !waitingSecondary && propsQueued && propsDone >= propsTotal;
      const charactersReady =
        activeCharsQueued && charsTotal > 0 && charsDone >= charsTotal;
      const total = 2 + envTotal + Math.max(1, propsTotal) + Math.max(1, charsTotal);
      const loaded =
        (firstFrameRendered ? 1 : 0) +
        (fontsReady ? 1 : 0) +
        Math.min(envDone, envTotal) +
        Math.min(propsDone, propsTotal) +
        Math.min(charsDone, charsTotal);
      const charPart = charsTotal > 0 ? Math.min(1, charsDone / charsTotal) : 0;
      const envPart = envTotal > 0 ? Math.min(1, envDone / envTotal) : 0;
      const propPart = propsQueued
        ? (propsTotal > 0 ? Math.min(1, propsDone / propsTotal) : 1)
        : 0;
      const weightedRatio = Math.min(
        1,
        (firstFrameRendered ? 0.05 : 0) +
          (fontsReady ? 0.03 : 0) +
          charPart * 0.38 +
          envPart * 0.16 +
          propPart * 0.38,
      );
      const allLoaded =
        structureReady &&
        fontsReady &&
        environmentReady &&
        propsReady &&
        charactersReady;
      callbacksRef.current.onAssetLoadProgress?.({
        modeGroup: activeModeGroup,
        loaded,
        total,
        ratio: allLoaded ? 1 : weightedRatio,
        charsLoaded: charsDone,
        charsTotal,
        envLoaded: envDone,
        envTotal,
        propsLoaded: propsDone,
        propsTotal,
        stages: {
          structure: structureReady,
          environment: environmentReady,
          props: propsReady,
          characters: charactersReady,
        },
        allLoaded,
      });
    };

    const scheduleAssetProgress = () => {
      if (progressQueued || disposed) return;
      progressQueued = true;
      queueMicrotask(() => {
        if (!disposed) emitAssetProgressNow();
      });
    };

    if (document.fonts?.ready) {
      void document.fonts.ready.finally(() => {
        fontsReady = true;
        scheduleAssetProgress();
      });
    }
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    const baseMaxDpr = isSoftwareGl
      ? 1
      : isMobile
        ? Math.min(window.devicePixelRatio || 1, 1.25)
        : Math.min(window.devicePixelRatio || 1, 1.5);
    const minAdaptiveDpr = isSoftwareGl ? 1 : isMobile ? 0.85 : 1.0;
    let currentDpr = isSoftwareGl ? 0.8 : baseMaxDpr;
    let ewmaFrameMs = 16.6;
    let dprAdjustCooldown = 0;
    renderer.setPixelRatio(currentDpr);
    renderer.setSize(
      mount.clientWidth || window.innerWidth,
      mount.clientHeight || window.innerHeight,
    );
    renderer.shadowMap.enabled = false;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.setAttribute('data-testid', 'game-canvas');
    mount.appendChild(renderer.domElement);

    const maxAnisotropy = computeOptimalAnisotropy({
      isMobile,
      isSoftwareGl,
      deviceMax: renderer.capabilities.getMaxAnisotropy?.() || 1,
    });

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x111a28);
    const fog = new THREE.FogExp2(0x161d28, 0.024);
    scene.fog = fog;

    // R1: Lightweight indoor plaster dust haze emitter (no extra dynamic PointLights)
    const PLASTER_DUST_COUNT = isMobile ? 64 : 112;
    const plasterDustPositions = new Float32Array(PLASTER_DUST_COUNT * 3);
    const plasterDustSpeeds = new Float32Array(PLASTER_DUST_COUNT);
    for (let i = 0; i < PLASTER_DUST_COUNT; i++) {
      plasterDustPositions[i * 3] = (Math.random() - 0.5) * 10;
      plasterDustPositions[i * 3 + 1] = Math.random() * 3.1;
      plasterDustPositions[i * 3 + 2] = (Math.random() - 0.5) * 10;
      plasterDustSpeeds[i] = 0.25 + Math.random() * 0.48;
    }
    const plasterDustGeo = new THREE.BufferGeometry();
    plasterDustGeo.setAttribute('position', new THREE.BufferAttribute(plasterDustPositions, 3));
    const plasterDustMat = new THREE.PointsMaterial({
      color: 0xd8d1c5,
      size: 0.075,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      sizeAttenuation: true,
    });
    const plasterDustPoints = new THREE.Points(plasterDustGeo, plasterDustMat);
    plasterDustPoints.frustumCulled = false;
    plasterDustPoints.visible = false;
    scene.add(plasterDustPoints);
    let prevActiveWallTier = 0;
    let prevActiveGlassTier = 0;

    const camera = new THREE.PerspectiveCamera(
      68,
      (mount.clientWidth || window.innerWidth) /
        Math.max(1, mount.clientHeight || window.innerHeight),
      0.08,
      isMobile ? 65 : 105,
    );

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.44;
    pmremGenerator.dispose();

    const hemiLight = new THREE.HemisphereLight(0xa4bad2, 0x473a30, 0.6);
    scene.add(hemiLight);

    const windowRimLight = new THREE.DirectionalLight(0xe6a678, 0.95);
    windowRimLight.position.set(1.2, 18.0, -14.0);
    scene.add(windowRimLight);

    // Always-visible flashlight SpotLight toggled solely via intensity for blackout mode (zero shader recompile)
    const flashlight = new THREE.SpotLight(0xfff3d6, 0, 24, Math.PI * 0.17, 0.52, 1.15);
    flashlight.position.set(0, 15.5, 2.0);
    flashlight.target.position.set(0, 14.5, -2.0);
    scene.add(flashlight);
    scene.add(flashlight.target);

    const pbrSets: Record<TextureKind, PBRMaterialMaps> = {
      concreteWall: createProceduralPBR('concreteWall', maxAnisotropy),
      floorTile: createProceduralPBR('floorTile', maxAnisotropy),
      woodOak: createProceduralPBR('woodOak', maxAnisotropy),
      ceilingTile: createProceduralPBR('ceilingTile', maxAnisotropy),
      brushedMetal: createProceduralPBR('brushedMetal', maxAnisotropy),
      rugFabric: createProceduralPBR('rugFabric', maxAnisotropy),
      asphalt: createProceduralPBR('asphalt', maxAnisotropy),
      rubble: createProceduralPBR('rubble', maxAnisotropy),
      fabric: createProceduralPBR('fabric', maxAnisotropy),
    };

    const mats: OfficeMaterials = {
      wall: new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: pbrSets.concreteWall.map,
        roughnessMap: pbrSets.concreteWall.roughnessMap,
        normalMap: pbrSets.concreteWall.normalMap,
        aoMap: pbrSets.concreteWall.aoMap,
        aoMapIntensity: 0.75,
        roughness: 0.92,
        metalness: 0.04,
      }),
      floor: new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: pbrSets.floorTile.map,
        roughnessMap: pbrSets.floorTile.roughnessMap,
        normalMap: pbrSets.floorTile.normalMap,
        aoMap: pbrSets.floorTile.aoMap,
        aoMapIntensity: 0.72,
        roughness: 0.86,
        metalness: 0.04,
        envMapIntensity: 0.35,
      }),
      wood: new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: pbrSets.woodOak.map,
        roughnessMap: pbrSets.woodOak.roughnessMap,
        normalMap: pbrSets.woodOak.normalMap,
        aoMap: pbrSets.woodOak.aoMap,
        aoMapIntensity: 0.8,
        roughness: 0.64,
        metalness: 0.04,
      }),
      ceiling: new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: pbrSets.ceilingTile.map,
        roughnessMap: pbrSets.ceilingTile.roughnessMap,
        normalMap: pbrSets.ceilingTile.normalMap,
        aoMap: pbrSets.ceilingTile.aoMap,
        aoMapIntensity: 0.8,
        roughness: 0.95,
        metalness: 0.02,
      }),
      metal: new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: pbrSets.brushedMetal.map,
        roughnessMap: pbrSets.brushedMetal.roughnessMap,
        normalMap: pbrSets.brushedMetal.normalMap,
        aoMap: pbrSets.brushedMetal.aoMap,
        roughness: 0.36,
        metalness: 0.82,
      }),
      rug: new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: pbrSets.rugFabric.map,
        roughnessMap: pbrSets.rugFabric.roughnessMap,
        normalMap: pbrSets.rugFabric.normalMap,
        aoMap: pbrSets.rugFabric.aoMap,
        roughness: 0.95,
        metalness: 0.02,
      }),
      asphalt: new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: pbrSets.asphalt.map,
        roughnessMap: pbrSets.asphalt.roughnessMap,
        normalMap: pbrSets.asphalt.normalMap,
        aoMap: pbrSets.asphalt.aoMap,
        aoMapIntensity: 0.78,
        roughness: 0.92,
        metalness: 0.04,
      }),
      rubble: new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: pbrSets.rubble.map,
        roughnessMap: pbrSets.rubble.roughnessMap,
        normalMap: pbrSets.rubble.normalMap,
        aoMap: pbrSets.rubble.aoMap,
        aoMapIntensity: 0.82,
        roughness: 0.94,
        metalness: 0.04,
      }),
      fabric: new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: pbrSets.fabric.map,
        roughnessMap: pbrSets.fabric.roughnessMap,
        normalMap: pbrSets.fabric.normalMap,
        aoMap: pbrSets.fabric.aoMap,
        roughness: 0.88,
        metalness: 0.03,
      }),
    };

    const particleTex = createSoftParticleTexture(64);
    const allowShadows = !isSoftwareGl && !isMobile;

    // Build all 5 continuous building floors + 1-story 8-classroom school arena (toggled without scene cuts)
    const office = buildOfficeScene(scene, mats, !allowShadows, particleTex); // Floor 5 (y = 14.0)
    const floor4 = buildFloor4Scene(scene, mats, !allowShadows, particleTex); // Floor 4 (y = 10.5)
    const floor3 = buildFloor3Scene(scene, mats, !allowShadows, particleTex); // Floor 3 (y = 7.0)
    const floor2 = buildFloor2Scene(scene, mats, particleTex);                // Floor 2 (y = 3.5)
    const floor1 = buildFloor1Scene(scene, mats, particleTex);                // Floor 1 (y = 0.0)
    const annexRooms = buildFloorAnnexRooms(scene, mats);                     // Annex wings Lt. 5 - Lt. 1
    const school = buildSchoolScene(scene, mats);                             // School Mode (y = 0.0)
    school.schoolGroup.visible = false;

    // Reparent all hazard PointLights directly to scene at exact world coordinates so toggling
    // floor group visibility NEVER changes NUM_POINT_LIGHTS or triggers WebGL shader recompile freezes!
    const reparentFloorLight = (light: THREE.PointLight, floorId: FloorId) => {
      light.position.y += FLOOR_ELEVATION[floorId];
      light.intensity = 0;
      light.visible = true;
      scene.add(light);
    };
    reparentFloorLight(floor3.stoveFireLight, 'floor3');
    reparentFloorLight(floor2.fireLight, 'floor2');
    reparentFloorLight(floor2.lobbySparkLight, 'floor2');
    reparentFloorLight(floor1.wireSparkLight, 'floor1');

    const allWalkableZones: WalkableZone3D[] = [
      ...office.walkableZones,
      ...annexRooms.floor5.walkableZones,
      ...floor4.walkableZones,
      ...annexRooms.floor4.walkableZones,
      ...floor3.walkableZones,
      ...annexRooms.floor3.walkableZones,
      ...floor2.walkableZones,
      ...annexRooms.floor2.walkableZones,
      ...floor1.walkableZones,
      ...annexRooms.floor1.walkableZones,
    ];
    const allSolidObstacles: AxisBox[] = [
      ...office.solidObstacles,
      ...annexRooms.floor5.solidObstacles,
      ...floor4.solidObstacles,
      ...annexRooms.floor4.solidObstacles,
      ...floor3.solidObstacles,
      ...annexRooms.floor3.solidObstacles,
      ...floor2.solidObstacles,
      ...annexRooms.floor2.solidObstacles,
      ...floor1.solidObstacles,
      ...annexRooms.floor1.solidObstacles,
    ];

    const schoolObjectivePositions: SchoolObjectivePositions = {
      shelters: school.shelters.map((s) => ({
        x: (s.minX + s.maxX) * 0.5,
        z: (s.minZ + s.maxZ) * 0.5,
      })),
      windowZone: school.windowZonePos,
      doorBreach: school.doorBreachPos,
      powerPanel: school.powerPanelPos,
      uksBag: school.uksBagPos,
      alarm: school.alarmPos,
      mainExit: school.mainExitPos,
      assembly: school.assemblyZone,
    };

    const waypointPositions: WaypointPositions = {
      floor5Shelters: office.shelters.map((s) => ({
        x: (s.minX + s.maxX) * 0.5,
        z: (s.minZ + s.maxZ) * 0.5,
      })),
      floor5Window: { x: 0, z: -2.4 },
      floor5Door: { x: 2.05, z: 3.55 },
      floor5GasValve: office.gasValvePos,
      floor5Power: office.powerPanelPos,
      floor5LiftLock: office.liftLockPos,
      floor5Stairs: { x: -5.0, z: 4.9 },
      floor4Breaker: floor4.breakerPos,
      floor4Ups: floor4.upsPos,
      floor4Alarm: floor4.alarmPos,
      floor4Stairs: { x: 5.2, z: 4.9 },
      floor3Stove: floor3.stovePos,
      floor3Valve: floor3.valvePos,
      floor3SpillMark: floor3.spillMarkPos,
      floor3Stairs: { x: -5.0, z: 4.9 },
      floor2Extinguisher: floor2.extinguisherPos,
      floor2Fire: { x: floor2.firePos.x + 0.55, z: floor2.firePos.z },
      floor2Mcb: floor2.mcbPos,
      floor2Latch: floor2.latchPos,
      floor2Stairs: { x: 5.2, z: 4.9 },
      floor1Release: floor1.doorReleasePos,
      floor1GoBag: floor1.goBagPos,
      floor1Exit: floor1.mainExitPos,
      floor1WireBarrier: floor1.wireBarrierPos,
      floor1Assembly: floor1.assemblyZone,
    };

    // 3D Pulsing Objective Beacon Mesh
    const beaconGroup = new THREE.Group();
    const beaconRingMat = new THREE.MeshBasicMaterial({
      color: 0xf5a623,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    const beaconRing = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.46, 28), beaconRingMat);
    beaconRing.rotation.x = -Math.PI / 2;
    beaconGroup.add(beaconRing);
    const beaconBeamMat = new THREE.MeshBasicMaterial({
      color: 0xf5a623,
      transparent: true,
      opacity: 0.11,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const beaconBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.26, 0.78, 16, 1, true),
      beaconBeamMat,
    );
    beaconBeam.position.y = 0.39;
    beaconGroup.add(beaconBeam);
    beaconGroup.visible = false;
    scene.add(beaconGroup);

    let onAdultCharSettled = () => {
      adultCharsDone += 1;
      adultCharsRemaining = Math.max(0, adultCharsRemaining - 1);
      scheduleAssetProgress();
    };
    let onStudentCharSettled = () => {
      studentCharsDone += 1;
      studentCharsRemaining = Math.max(0, studentCharsRemaining - 1);
      scheduleAssetProgress();
    };

    // Articulated player character rig (Adult + Student Child Male) - deferred until needed by active mode
    const character = buildPlayerCharacter(
      mats,
      allowShadows,
      'player',
      () => onAdultCharSettled(),
      true,
    );
    character.root.position.set(SPAWN_POS.x, FLOOR_ELEVATION.floor5, SPAWN_POS.z);
    character.root.rotation.y = SPAWN_YAW;
    scene.add(character.root);

    const studentCharacter = buildPlayerCharacter(
      mats,
      allowShadows,
      'player_child',
      () => onStudentCharSettled(),
      true,
    );
    studentCharacter.setVisible(false);
    scene.add(studentCharacter.root);

    // 11 NPC companion rigs & rescue ground rings (all local Rocketbox assets across main & annex rooms)
    const npcRigDefs: Array<{ id: string; role: CharacterRole }> = [
      { id: 'npc-1', role: 'npc_worker' },
      { id: 'npc-2', role: 'npc_it' },
      { id: 'npc-3', role: 'npc_medic' },
      { id: 'npc-4', role: 'npc_archive' },
      { id: 'npc-5', role: 'npc_lobby' },
      { id: 'npc-6', role: 'npc_tech' },
      { id: 'npc-7', role: 'npc_exec' },
      { id: 'npc-8', role: 'npc_noc' },
      { id: 'npc-9', role: 'npc_patient' },
      { id: 'npc-10', role: 'npc_admin' },
      { id: 'npc-11', role: 'npc_guest' },
    ];
    const npcRigs = new Map<string, { rig: CharacterRig; marker: THREE.Mesh }>();
    const npcMarkerGeo = new THREE.RingGeometry(0.32, 0.44, 24);
    const npcMarkerMat = new THREE.MeshBasicMaterial({
      color: 0x009b4d,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    for (const def of npcRigDefs) {
      const rig = buildPlayerCharacter(
        mats,
        allowShadows,
        def.role,
        () => onAdultCharSettled(),
        true,
      );
      rig.setVisible(false);
      scene.add(rig.root);

      const marker = new THREE.Mesh(npcMarkerGeo, npcMarkerMat);
      marker.rotation.x = -Math.PI / 2;
      marker.position.y = 0.03;
      marker.visible = false;
      scene.add(marker);

      npcRigs.set(def.id, { rig, marker });
    }

    // 6 School classmate child NPC rigs, each with its own anak_*.glb model and distinct phase offset
    const studentNpcRigDefs: Array<{ id: string; role: CharacterRole; model: string; phaseOffset: number }> = [
      { id: 'npc-1', role: 'npc_boy', model: 'anak_laki_hijau', phaseOffset: 0.7 },
      { id: 'npc-2', role: 'npc_girl', model: 'anak_perempuan_biru', phaseOffset: 1.55 },
      { id: 'npc-3', role: 'npc_boy', model: 'anak_laki_kuning', phaseOffset: 2.35 },
      { id: 'npc-4', role: 'npc_girl', model: 'anak_perempuan_oranye', phaseOffset: 3.2 },
      { id: 'npc-5', role: 'npc_boy', model: 'anak_laki_merah', phaseOffset: 4.1 },
      { id: 'npc-6', role: 'npc_girl', model: 'anak_perempuan_toska', phaseOffset: 5.05 },
    ];
    const studentNpcRigs = new Map<string, CharacterRig>();
    for (const def of studentNpcRigDefs) {
      const sRig = buildPlayerCharacter(
        mats,
        allowShadows,
        def.role,
        () => onStudentCharSettled(),
        true,
        `/assets/rocketbox/${def.model}.glb`,
        def.phaseOffset,
      );
      sRig.setVisible(false);
      scene.add(sRig.root);
      studentNpcRigs.set(def.id, sRig);
    }

    let adultCharsQueued = false;
    const ensureAdultCharsLoaded = () => {
      if (adultCharsQueued) return;
      adultCharsQueued = true;
      waitingSecondaryForAdultChars = true;
      const batchCount = 1 + npcRigs.size;
      adultCharsRemaining += batchCount;
      adultCharsTotal += batchCount;
      scheduleAssetProgress();
      character.ensureLoaded();
      for (const { rig } of npcRigs.values()) rig.ensureLoaded();
    };

    let studentCharsQueued = false;
    const ensureStudentCharsLoaded = () => {
      if (studentCharsQueued) return;
      studentCharsQueued = true;
      waitingSecondaryForStudentChars = true;
      const batchCount = 1 + studentNpcRigs.size;
      studentCharsRemaining += batchCount;
      studentCharsTotal += batchCount;
      scheduleAssetProgress();
      studentCharacter.ensureLoaded();
      for (const sRig of studentNpcRigs.values()) sRig.ensureLoaded();
    };

    // Reusable diegetic 3D ground ring directly under the active objective target
    const objBeaconGeo = new THREE.RingGeometry(0.36, 0.48, 28);
    const objBeaconMat = new THREE.MeshBasicMaterial({
      color: 0xf5a623,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    const objBeaconMesh = new THREE.Mesh(objBeaconGeo, objBeaconMat);
    objBeaconMesh.rotation.x = -Math.PI / 2;
    objBeaconMesh.renderOrder = 5;
    objBeaconMesh.visible = false;
    scene.add(objBeaconMesh);

    // Luminous 3D Floor Direction Chevrons + Additive Halo + Connecting Floor Ribbon Trail
    const CHEVRON_COUNT = 12;
    const chevronShape = new THREE.Shape();
    chevronShape.moveTo(0, 0.25);
    chevronShape.lineTo(0.25, -0.14);
    chevronShape.lineTo(0.11, -0.14);
    chevronShape.lineTo(0, 0.05);
    chevronShape.lineTo(-0.11, -0.14);
    chevronShape.lineTo(-0.25, -0.14);
    chevronShape.closePath();
    const chevronGeo = new THREE.ShapeGeometry(chevronShape);
    // Rotate +90° around X so shape tip (0, +0.25, 0) points along local +Z, matching computeFloorChevronAngle(dx, dz)
    chevronGeo.rotateX(Math.PI / 2);

    const chevronHaloShape = new THREE.Shape();
    chevronHaloShape.moveTo(0, 0.38);
    chevronHaloShape.lineTo(0.38, -0.22);
    chevronHaloShape.lineTo(0.14, -0.22);
    chevronHaloShape.lineTo(0, 0.01);
    chevronHaloShape.lineTo(-0.14, -0.22);
    chevronHaloShape.lineTo(-0.38, -0.22);
    chevronHaloShape.closePath();
    const chevronHaloGeo = new THREE.ShapeGeometry(chevronHaloShape);
    chevronHaloGeo.rotateX(Math.PI / 2);

    const chevronMeshes: Array<{
      mesh: THREE.Mesh;
      mat: THREE.MeshBasicMaterial;
      halo: THREE.Mesh;
      haloMat: THREE.MeshBasicMaterial;
    }> = [];
    for (let i = 0; i < CHEVRON_COUNT; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xf5a623,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.NormalBlending,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const mesh = new THREE.Mesh(chevronGeo, mat);
      mesh.renderOrder = 6;
      mesh.visible = false;
      scene.add(mesh);

      const haloMat = new THREE.MeshBasicMaterial({
        color: 0xf5a623,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      const halo = new THREE.Mesh(chevronHaloGeo, haloMat);
      halo.renderOrder = 5;
      halo.visible = false;
      scene.add(halo);

      chevronMeshes.push({ mesh, mat, halo, haloMat });
    }

    const trailRibbonGeo = new THREE.PlaneGeometry(0.14, 1);
    trailRibbonGeo.rotateX(-Math.PI / 2);
    const trailRibbons: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial }> = [];
    for (let i = 0; i < CHEVRON_COUNT + 1; i++) {
      const rMat = new THREE.MeshBasicMaterial({
        color: 0x00ff88,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.NormalBlending,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const rMesh = new THREE.Mesh(trailRibbonGeo, rMat);
      rMesh.renderOrder = 4;
      rMesh.visible = false;
      scene.add(rMesh);
      trailRibbons.push({ mesh: rMesh, mat: rMat });
    }
    const trailPointsScratch: Array<{ x: number; z: number }> = Array.from(
      { length: CHEVRON_COUNT + 1 },
      () => ({ x: 0, z: 0 }),
    );

    // Active Interactable Highlight Ring & Vertical Marker Halo
    const interactFocusGroup = new THREE.Group();
    const interactFocusRingGeo = new THREE.RingGeometry(0.46, 0.62, 28);
    const interactFocusRingMat = new THREE.MeshBasicMaterial({
      color: 0xf5a623,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    const interactFocusRing = new THREE.Mesh(interactFocusRingGeo, interactFocusRingMat);
    interactFocusRing.rotation.x = -Math.PI / 2;
    interactFocusGroup.add(interactFocusRing);
    const interactFocusHaloMat = new THREE.MeshBasicMaterial({
      color: 0xf5a623,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    });
    const interactFocusHalo = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.42, 0.95, 18, 1, true),
      interactFocusHaloMat,
    );
    interactFocusHalo.position.y = 0.48;
    interactFocusGroup.add(interactFocusHalo);
    interactFocusGroup.visible = false;
    scene.add(interactFocusGroup);

    // Collect opaque structural wall/slab/stair meshes only so 3P camera raycast skips interior small furniture/boxes
    scene.updateMatrixWorld(true);
    const freezeStaticSubtree = (root: THREE.Object3D, excludeSet?: Set<THREE.Object3D>) => {
      root.traverse((obj) => {
        if (excludeSet?.has(obj)) return;
        if ((obj as THREE.Light).isLight || (obj as THREE.Points).isPoints) return;
        obj.matrixAutoUpdate = false;
        obj.updateMatrix();
      });
    };
    const collectOccluders = (group: THREE.Group): THREE.Object3D[] => {
      const list: THREE.Object3D[] = [];
      group.traverse((obj) => {
        if (!(obj as THREE.Mesh).isMesh) return;
        const mesh = obj as THREE.Mesh;
        const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
        if (!mat || (mat as THREE.Material & { transparent?: boolean }).transparent) return;
        const n = mesh.name.toLowerCase();
        if (
          n.includes('decal') ||
          n.includes('shard') ||
          n.includes('glass') ||
          n.includes('light') ||
          n.includes('ring')
        ) {
          return;
        }
        _tmpBox.setFromObject(mesh);
        _tmpBox.getSize(_tmpBoxSize);
        const wideAxes =
          (_tmpBoxSize.x > 0.45 ? 1 : 0) +
          (_tmpBoxSize.y > 0.45 ? 1 : 0) +
          (_tmpBoxSize.z > 0.45 ? 1 : 0);
        const maxAxis = Math.max(_tmpBoxSize.x, _tmpBoxSize.y, _tmpBoxSize.z);
        if (wideAxes >= 2 && maxAxis >= 1.25) {
          list.push(mesh);
        }
      });
      return list;
    };

    const floor5Occ = [
      ...collectOccluders(office.floor5Group),
      ...annexRooms.floor5.occluders,
      ...office.stairW54.occluders,
    ];
    const floor4Occ = [
      ...collectOccluders(floor4.floor4Group),
      ...annexRooms.floor4.occluders,
      ...floor4.occluders,
      ...office.stairW54.occluders,
      ...floor4.stairE43.occluders,
    ];
    const floor3Occ = [
      ...collectOccluders(floor3.floor3Group),
      ...annexRooms.floor3.occluders,
      ...floor3.occluders,
      ...floor4.stairE43.occluders,
      ...floor3.stairW32.occluders,
    ];
    const floor2Occ = [
      ...collectOccluders(floor2.floor2Group),
      ...annexRooms.floor2.occluders,
      ...floor2.occluders,
      ...floor3.stairW32.occluders,
      ...floor2.stairE21.occluders,
    ];
    const floor1Occ = [
      ...collectOccluders(floor1.floor1Group),
      ...annexRooms.floor1.occluders,
      ...floor1.occluders,
      ...floor2.stairE21.occluders,
    ];
    const occludersByFloor: Record<FloorId, THREE.Object3D[]> = {
      floor5: floor5Occ,
      floor4: floor4Occ,
      floor3: floor3Occ,
      floor2: floor2Occ,
      floor1: floor1Occ,
    };
    const camRaycaster = new THREE.Raycaster();
    const _probeOrigin = new THREE.Vector3();
    const CAM_RAY_OFFSETS: ReadonlyArray<[number, number]> = [
      [0, 0],
    ];

    const triggerHaptic = (pattern: number | number[]) => {
      if (!isMobile || mutedRef.current) return;
      safeVibrate(pattern);
    };

    let assetSource: 'procedural' | 'polyhaven' = 'procedural';
    let disposed = false;
    let loadedHdrEnv: THREE.Texture | null = null;

    const matByKind: Record<TextureKind, THREE.MeshStandardMaterial> = {
      concreteWall: mats.wall,
      floorTile: mats.floor,
      woodOak: mats.wood,
      ceilingTile: mats.ceiling,
      brushedMetal: mats.metal,
      rugFabric: mats.rug,
      asphalt: mats.asphalt,
      rubble: mats.rubble,
      fabric: mats.fabric,
    };

    // Time-sliced GPU texture pre-warm queue so hidden floors never stall on first visibility
    const warmedTextures = new WeakSet<THREE.Texture>();
    const pendingGpuTextures: THREE.Texture[] = [];
    const enqueueTexture = (tex: THREE.Texture | null | undefined) => {
      if (!tex || warmedTextures.has(tex)) return;
      warmedTextures.add(tex);
      pendingGpuTextures.push(tex);
    };
    const enqueueObjectTextures = (root: THREE.Object3D) => {
      root.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh || !mesh.material) return;
        const matsList = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const rawMat of matsList) {
          const mat = rawMat as THREE.MeshStandardMaterial;
          enqueueTexture(mat.map);
          enqueueTexture(mat.normalMap);
          enqueueTexture(mat.roughnessMap);
          enqueueTexture(mat.metalnessMap);
          enqueueTexture(mat.aoMap);
          enqueueTexture(mat.emissiveMap);
          enqueueTexture(mat.alphaMap);
        }
      });
    };
    const floorGroupList: THREE.Group[] = [
      office.floor5Group,
      floor4.floor4Group,
      floor3.floor3Group,
      floor2.floor2Group,
      floor1.floor1Group,
    ];
    for (const fg of floorGroupList) enqueueObjectTextures(fg);
    // Freeze static structural meshes across all 5 floors & school (animated handles/flames/pivots stay dynamic)
    const dynamicAnimatedNodes = new Set<THREE.Object3D>([
      office.officeDoorPivot,
      office.doorFrameGroup,
      office.valveWheel,
      office.powerPanelHandle,
      office.liftLockHandle,
      office.bookshelfGroup,
      office.framedArt,
      office.framedArtInner,
      office.clockGroup,
      office.clockMinuteHand,
      office.clockHourHand,
      office.elevatorDoorLeft,
      office.elevatorDoorRight,
      office.chairGroup,
      office.plantGroup,
      office.fireAlarmGroup,
      ...(office.deskLampGroup ? [office.deskLampGroup] : []),
      ...(office.deskMugGroup ? [office.deskMugGroup] : []),
      ...(office.deskBookStackGroup ? [office.deskBookStackGroup] : []),
      office.meetTableGroup,
      office.fallenCabInner,
      office.gasPipeGroup,
      office.powerPanelBoxGroup,
      office.liftLockBoxGroup,
      ...office.rubbleGroups,
      ...office.pendants.map((p) => p.pivot),
      ...office.pendants.map((p) => p.fixtureGroup),
      ...office.movableProps.map((m) => m.mesh),
      ...office.dynamicProps.map((m) => m.mesh),
      office.clockGroup,
      ...office.medkitStations.map((ms) => ms.group),
      ...office.ceilingTiles.map((t) => t.mesh),
      floor4.breakerBoxGroup,
      floor4.breakerLedMesh,
      floor4.breakerHandle,
      floor4.upsBoxGroup,
      floor4.upsLedMesh,
      floor4.upsHandle,
      floor4.alarmBoxGroup,
      floor4.alarmLedMesh,
      floor4.alarmHandle,
      ...floor4.medkitStations.map((ms) => ms.group),
      ...floor4.ceilingTiles.map((t) => t.mesh),
      floor4.variantRubbleGroup,
      floor3.stoveGroup,
      floor3.stoveLedMesh,
      floor3.stoveFlameGroup,
      ...floor3.stoveFlameGroup.children,
      floor3.steamPipeGroup,
      floor3.valveWheel,
      floor3.spillMarkGroup,
      floor3.spillGuideRing,
      ...floor3.medkitStations.map((ms) => ms.group),
      ...floor3.ceilingTiles.map((t) => t.mesh),
      floor3.variantRubbleGroup,
      floor2.extinguisherMeshGroup,
      floor2.mcbBoxGroup,
      floor2.mcbLedMesh,
      floor2.mcbHandle,
      floor2.latchBoxGroup,
      floor2.latchLedMesh,
      floor2.latchHandle,
      ...floor2.medkitStations.map((ms) => ms.group),
      ...floor2.ceilingTiles.map((t) => t.mesh),
      floor2.variantRubbleGroup,
      floor1.doorReleaseBoxGroup,
      floor1.doorReleaseLedMesh,
      floor1.doorReleaseLever,
      floor1.goBagGroup,
      floor1.mainExitLeftPivot,
      floor1.mainExitRightPivot,
      floor1.wireBarrierGroup,
      floor1.wireBarrierGuideRing,
      ...floor1.medkitStations.map((ms) => ms.group),
      ...floor1.ceilingTiles.map((t) => t.mesh),
      floor1.variantRubbleGroup,
      school.doorPivot,
      school.powerBoxGroup,
      school.powerHandle,
      school.alarmGroup,
      school.alarmHandle,
      school.uksBagGroup,
      ...school.medkitStations.map((ms) => ms.group),
      ...school.dynamicProps.map((p) => p.mesh),
      ...school.swayingLamps.map((l) => l.pivot),
      ...school.tiltingWalls,
      ...school.ceilingTiles.map((t) => t.mesh),
      school.yardLampPivot,
      school.mainExitLeftPivot,
      school.mainExitRightPivot,
    ]);
    freezeStaticSubtree(office.floor5Group, dynamicAnimatedNodes);
    freezeStaticSubtree(floor4.floor4Group, dynamicAnimatedNodes);
    freezeStaticSubtree(floor3.floor3Group, dynamicAnimatedNodes);
    freezeStaticSubtree(floor2.floor2Group, dynamicAnimatedNodes);
    freezeStaticSubtree(floor1.floor1Group, dynamicAnimatedNodes);
    freezeStaticSubtree(school.schoolGroup, dynamicAnimatedNodes);
    let warmupFloorCursor = 0;
    let fullSceneCompiled = false;
    let lastCullRank = -1;

    const kickOffEnvironmentAssets = () => {
      if (envQueued || disposed) return;
      envQueued = true;
      TEXTURE_KINDS.forEach((kind) => {
        void loadPolyHavenTexture(kind, maxAnisotropy)
          .then((loaded) => {
            if (disposed) {
              disposePBRSet(loaded);
              return;
            }
            if (loaded.source === 'polyhaven') {
              const prev = pbrSets[kind];
              pbrSets[kind] = loaded;
              const m = matByKind[kind];
              m.map = loaded.map;
              m.roughnessMap = loaded.roughnessMap;
              m.normalMap = loaded.normalMap;
              m.aoMap = loaded.aoMap;
              m.needsUpdate = true;
              enqueueTexture(loaded.map);
              enqueueTexture(loaded.roughnessMap);
              enqueueTexture(loaded.normalMap);
              enqueueTexture(loaded.aoMap);
              disposePBRSet(prev);
              assetSource = 'polyhaven';
            } else {
              disposePBRSet(loaded);
            }
          })
          .finally(() => {
            envDone += 1;
            scheduleAssetProgress();
          });
      });

      void loadPolyHavenHDRI('modern_evening_street', renderer)
        .then((hdrMap) => {
          if (!hdrMap) return;
          if (disposed) {
            hdrMap.dispose();
            return;
          }
          loadedHdrEnv = hdrMap;
          scene.environment = hdrMap;
          scene.environmentIntensity = 0.56;
          envTarget.dispose();
          assetSource = 'polyhaven';
        })
        .finally(() => {
          envDone += 1;
          scheduleAssetProgress();
        });
    };

    const swapGroupWithModel = (
      targetGroup: THREE.Group,
      assetId: string,
      targetW: number,
      targetH: number,
      targetD: number,
      rotY = 0,
      onFitted?: (localBox: THREE.Box3) => void,
      priority: 'high' | 'normal' = 'normal',
    ) => {
      officePropsTotal += 1;
      const maxPropAttempts = 3;
      const attemptSwap = (attempt: number) => {
        if (disposed) return;
        void loadPolyHavenModel(assetId, 40000, priority)
          .then((model) => {
            if (disposed) return;
            if (!model) {
              const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
              if (!isOffline && attempt < maxPropAttempts) {
                window.setTimeout(() => attemptSwap(attempt + 1), 1500 * attempt);
                return;
              }
              officePropsDone += 1;
              scheduleAssetProgress();
              return;
            }
            model.rotation.y = rotY;
            model.traverse((child) => {
              if ((child as THREE.Mesh).isMesh) {
                const mesh = child as THREE.Mesh;
                mesh.castShadow = allowShadows;
                mesh.receiveShadow = allowShadows;
              }
            });
            const fitted = fitModelToBox(model, targetW, targetH, targetD);
            const keptRings: THREE.Object3D[] = [];
            for (const child of [...targetGroup.children]) {
              if ((child as THREE.Mesh).geometry?.type === 'RingGeometry') {
                keptRings.push(child);
              } else {
                targetGroup.remove(child);
              }
            }
            targetGroup.add(fitted);
            for (const ring of keptRings) {
              if (!ring.parent) targetGroup.add(ring);
            }
            if (onFitted) {
              fitted.updateMatrixWorld(true);
              const localBox = new THREE.Box3().setFromObject(fitted);
              // Convert world Box3 into targetGroup's local space so LEDs/levers bolt flush onto the model
              targetGroup.updateMatrixWorld(true);
              const invMat = targetGroup.matrixWorld.clone().invert();
              localBox.applyMatrix4(invMat);
              onFitted(localBox);
            }
            fitted.updateMatrixWorld(true);
            fitted.traverse((o) => {
              o.matrixAutoUpdate = false;
              o.updateMatrix();
            });
            enqueueObjectTextures(fitted);
            assetSource = 'polyhaven';
            officePropsDone += 1;
            scheduleAssetProgress();
          })
          .catch(() => {
            if (disposed) return;
            const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
            if (!isOffline && attempt < maxPropAttempts) {
              window.setTimeout(() => attemptSwap(attempt + 1), 1500 * attempt);
              return;
            }
            officePropsDone += 1;
            scheduleAssetProgress();
          });
      };
      attemptSwap(1);
    };

    const snapFrontControls = (
      group: THREE.Group,
      box: THREE.Box3,
      faceDir: '+z' | '-z' | '+x' | '-x',
      ledMesh?: THREE.Mesh,
      handleGroup?: THREE.Group,
    ) => {
      const gx = group.position.x;
      const gy = group.position.y;
      const gz = group.position.z;
      const midX = (box.min.x + box.max.x) * 0.5;
      const midY = (box.min.y + box.max.y) * 0.5;
      const midZ = (box.min.z + box.max.z) * 0.5;
      const ledY = Math.max(box.min.y + 0.12, box.max.y - 0.11);
      if (faceDir === '+z') {
        if (ledMesh) ledMesh.position.set(gx + midX, gy + ledY, gz + box.max.z + 0.015);
        if (handleGroup) handleGroup.position.set(gx + midX, gy + midY, gz + box.max.z + 0.015);
      } else if (faceDir === '-z') {
        if (ledMesh) ledMesh.position.set(gx + midX, gy + ledY, gz + box.min.z - 0.015);
        if (handleGroup) handleGroup.position.set(gx + midX, gy + midY, gz + box.min.z - 0.015);
      } else if (faceDir === '+x') {
        if (ledMesh) ledMesh.position.set(gx + box.max.x + 0.015, gy + ledY, gz + midZ);
        if (handleGroup) handleGroup.position.set(gx + box.max.x + 0.015, gy + midY, gz + midZ);
      } else {
        if (ledMesh) ledMesh.position.set(gx + box.min.x - 0.015, gy + ledY, gz + midZ);
        if (handleGroup) handleGroup.position.set(gx + box.min.x - 0.015, gy + midY, gz + midZ);
      }
      if (ledMesh) {
        ledMesh.updateMatrix();
        ledMesh.updateMatrixWorld(true);
      }
      if (handleGroup) {
        handleGroup.updateMatrix();
        handleGroup.updateMatrixWorld(true);
      }
    };

    const placeAccentModel = (
      parent: THREE.Group,
      assetId: string,
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      rotY = 0,
      priority: 'high' | 'normal' = 'normal',
      rotX = 0,
      rotZ = 0,
    ) => {
      officePropsTotal += 1;
      const maxPropAttempts = 3;
      const attemptAccent = (attempt: number) => {
        if (disposed) return;
        void loadPolyHavenModel(assetId, 40000, priority)
          .then((model) => {
            if (disposed) return;
            if (!model) {
              const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
              if (!isOffline && attempt < maxPropAttempts) {
                window.setTimeout(() => attemptAccent(attempt + 1), 1500 * attempt);
                return;
              }
              officePropsDone += 1;
              scheduleAssetProgress();
              return;
            }
            model.rotation.set(rotX, rotY, rotZ);
            model.traverse((child) => {
              if ((child as THREE.Mesh).isMesh) {
                const mesh = child as THREE.Mesh;
                mesh.castShadow = allowShadows;
                mesh.receiveShadow = allowShadows;
              }
            });
            const fitted = fitModelToBox(model, w, h, d);
            fitted.position.set(x, y, z);
            parent.add(fitted);
            fitted.updateMatrixWorld(true);
            fitted.traverse((o) => {
              o.matrixAutoUpdate = false;
              o.updateMatrix();
            });
            enqueueObjectTextures(fitted);
            officePropsDone += 1;
            scheduleAssetProgress();
          })
          .catch(() => {
            if (disposed) return;
            const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
            if (!isOffline && attempt < maxPropAttempts) {
              window.setTimeout(() => attemptAccent(attempt + 1), 1500 * attempt);
              return;
            }
            officePropsDone += 1;
            scheduleAssetProgress();
          });
      };
      attemptAccent(1);
    };

    let officeAssetsQueued = false;
    const ensureOfficeAssetsQueued = () => {
      if (officeAssetsQueued || disposed) return;
      officeAssetsQueued = true;
      officePropsQueued = true;
      let meetTableActualTopY: number | null = null;
      let officeFurnitureHandle: { updateSurfaceTopY: (floor: 'floor5' | 'floor4' | 'floor3' | 'floor2' | 'floor1', x: number, z: number, actualTopY: number) => void } | null = null;
      swapGroupWithModel(office.chairGroup, 'SchoolChair_01', 0.56, 0.86, 0.56, 0, undefined, 'high');
    swapGroupWithModel(office.plantGroup, 'potted_plant_01', 0.78, 1.26, 0.78, 0, undefined, 'high');
    swapGroupWithModel(office.bookshelfGroup, 'modern_wooden_cabinet', 0.56, 2.25, 1.85, -Math.PI / 2, undefined, 'high');
    swapGroupWithModel(office.fireAlarmGroup, 'fire_alarm', 0.22, 0.28, 0.14, 0, undefined, 'high');
    swapGroupWithModel(floor3.fireAlarmGroup, 'fire_alarm', 0.22, 0.28, 0.14);
    swapGroupWithModel(floor2.extinguisherMeshGroup, 'korean_fire_extinguisher_01', 0.36, 0.82, 0.36);

    if (office.deskLampGroup) {
      swapGroupWithModel(office.deskLampGroup, 'desk_lamp_arm_01', 0.32, 0.48, 0.32, 0.3, undefined, 'high');
    }
    if (office.deskMugGroup) {
      swapGroupWithModel(office.deskMugGroup, 'modified_thermos', 0.09, 0.24, 0.09, 0, undefined, 'high');
    }
    if (office.deskBookStackGroup) {
      swapGroupWithModel(office.deskBookStackGroup, 'book_encyclopedia_set_01', 0.32, 0.22, 0.26, 0, undefined, 'high');
    }
    swapGroupWithModel(office.clockGroup, 'wall_clock', 0.48, 0.48, 0.08, 0, () => {
      office.clockGroup.position.y = 2.14;
    }, 'high');
    const savedArtwork = office.framedArtInner.children.find(
      (c) => (c as THREE.Mesh).geometry?.type === 'PlaneGeometry',
    );
    swapGroupWithModel(office.framedArtInner, 'hanging_picture_frame_01', 1.38, 1.04, 0.08, 0, (box) => {
      office.framedArtInner.position.y = -0.52;
      if (savedArtwork) {
        savedArtwork.position.set(
          (box.min.x + box.max.x) * 0.5,
          (box.min.y + box.max.y) * 0.5,
          box.max.z + 0.008,
        );
        office.framedArtInner.add(savedArtwork);
      }
    }, 'high');
    office.pendants.forEach((p) => {
      swapGroupWithModel(p.fixtureGroup, 'mounted_fluorescent_lights', 1.55, 0.14, 0.22, 0, undefined, 'high');
    });
    swapGroupWithModel(office.meetTableGroup, 'WoodenTable_02', 1.35, 0.76, 0.72, 0, (box) => {
      meetTableActualTopY = office.meetTableGroup.position.y + box.max.y;
      officeFurnitureHandle?.updateSurfaceTopY('floor5', 3.65, 9.72, meetTableActualTopY);
    }, 'high');
    swapGroupWithModel(office.fallenCabInner, 'drawer_cabinet', 0.62, 1.48, 0.68, Math.PI / 2, undefined, 'high');
    swapGroupWithModel(office.gasPipeGroup, 'modular_industrial_pipes_01', 0.22, 2.9, 0.22, 0, undefined, 'high');

    // Swap ALL electrical panels, alarms, stove, medkits, racks, obstacles, and outdoor flora with Poly Haven models
    // AND bolt every LED/handle/flame flush onto the actual fitted model surface!
    swapGroupWithModel(office.powerPanelBoxGroup, 'power_box_01', 0.62, 0.88, 0.22, Math.PI, (box) => {
      snapFrontControls(office.powerPanelBoxGroup, box, '-z', office.powerPanelLedMesh, office.powerPanelHandle);
    }, 'high');
    swapGroupWithModel(office.liftLockBoxGroup, 'fire_alarm', 0.24, 0.34, 0.14, Math.PI, (box) => {
      snapFrontControls(office.liftLockBoxGroup, box, '-z', office.liftLockLedMesh, office.liftLockHandle);
    }, 'high');
    office.rubbleGroups.forEach((rg, idx) => {
      swapGroupWithModel(rg, 'boulder_01', 0.52, 0.34, 0.48, idx * 1.15, undefined, 'high');
    });

    floor4.serverRackGroups.forEach((rg) => {
      swapGroupWithModel(rg, 'worn_metal_rack', 0.85, 2.18, 1.65, Math.PI / 2);
    });
    swapGroupWithModel(floor4.ductBodyGroup, 'modular_airduct_rectangular_01', 1.15, 0.52, 4.3);
    placeAccentModel(floor4.floor4Group, 'modular_electric_cables', 2.05, 0, -1.25, 0.95, 0.12, 0.95, 0.4);
    swapGroupWithModel(floor4.breakerBoxGroup, 'power_box_01', 0.68, 0.92, 0.28, 0, (box) => {
      snapFrontControls(floor4.breakerBoxGroup, box, '+z', floor4.breakerLedMesh, floor4.breakerHandle);
      floor4.breakerSparkEmitter.origin.set(
        floor4.breakerBoxGroup.position.x + (box.min.x + box.max.x) * 0.5,
        floor4.breakerBoxGroup.position.y + (box.min.y + box.max.y) * 0.5,
        floor4.breakerBoxGroup.position.z + box.max.z + 0.04,
      );
    });
    swapGroupWithModel(floor4.upsBoxGroup, 'utility_box_02', 0.28, 0.44, 0.18, -Math.PI / 2, (box) => {
      snapFrontControls(floor4.upsBoxGroup, box, '-x', floor4.upsLedMesh, floor4.upsHandle);
    });
    swapGroupWithModel(floor4.alarmBoxGroup, 'fire_alarm', 0.22, 0.32, 0.14, Math.PI / 2, (box) => {
      snapFrontControls(floor4.alarmBoxGroup, box, '+x', floor4.alarmLedMesh, floor4.alarmHandle);
    });
    swapGroupWithModel(office.medkitTarget, 'medical_box', 0.42, 0.28, 0.32, 0);
    swapGroupWithModel(floor4.medkitTarget, 'medical_box', 0.42, 0.28, 0.32, 0);

    swapGroupWithModel(floor3.steamPipeGroup, 'modular_industrial_pipes_01', 0.22, 3.35, 0.22, Math.PI / 2);
    swapGroupWithModel(floor3.stoveGroup, 'electric_stove', 0.82, 0.9, 0.64, 0, (box) => {
      const gx = floor3.stoveGroup.position.x;
      const gz = floor3.stoveGroup.position.z;
      const topY = floor3.stoveGroup.position.y + box.max.y;
      floor3.stoveLedMesh.position.set(gx, topY - 0.12, gz + box.max.z + 0.012);
      floor3.stoveLedMesh.updateMatrix();
      floor3.stoveLedMesh.updateMatrixWorld(true);
      floor3.stoveFlameGroup.children.forEach((child, idx) => {
        child.position.set(gx + (idx === 0 ? -0.18 : 0.18), topY + 0.01, gz + 0.02);
      });
      // Leave right burner clear so roaring burner flame stays boldly visible next to boiling enamel pot
      placeAccentModel(floor3.floor3Group, 'pot_enamel_01', gx - 0.18, topY, gz + 0.02, 0.24, 0.18, 0.24, 0.2);
    });
    swapGroupWithModel(floor3.spillMarkGroup, 'WetFloorSign_01', 0.36, 0.66, 0.36, 0.25);
    swapGroupWithModel(floor3.clinicBedGroup, 'GothicBed_01', 0.96, 0.92, 1.92, 0);
    swapGroupWithModel(floor3.medkitTarget, 'medical_box', 0.42, 0.28, 0.32, 0);

    floor2.shelfGroups.forEach((sg, idx) => {
      swapGroupWithModel(sg, 'worn_metal_rack', 2.4, 2.05, 0.62, 0, (box) => {
        placeAccentModel(
          floor2.floor2Group,
          idx % 2 === 0 ? 'wooden_crate_01' : 'plastic_crate_01',
          sg.position.x - 0.65,
          sg.position.y + box.max.y,
          sg.position.z,
          0.46,
          0.34,
          0.4,
          0.15 * (idx + 1),
        );
      });
    });
    swapGroupWithModel(floor2.fireBoxGroup, 'power_box_01', 0.24, 1.35, 0.54, Math.PI / 2);
    swapGroupWithModel(floor2.mcbBoxGroup, 'power_box_01', 0.68, 0.92, 0.26, Math.PI, (box) => {
      snapFrontControls(floor2.mcbBoxGroup, box, '-z', floor2.mcbLedMesh, floor2.mcbHandle);
    });
    swapGroupWithModel(floor2.latchBoxGroup, 'gate_latch_01', 0.24, 0.44, 0.28, -Math.PI / 2, (box) => {
      snapFrontControls(floor2.latchBoxGroup, box, '-x', floor2.latchLedMesh, floor2.latchHandle);
    });
    placeAccentModel(floor2.floor2Group, 'modular_electric_cables', 2.65, 0, 5.65, 1.1, 0.12, 0.95, -0.3);

    placeAccentModel(floor1.floor1Group, 'modular_electric_cables', -8.0, 0, -0.05, 1.15, 0.12, 0.95, 0.5);
    swapGroupWithModel(floor1.doorReleaseBoxGroup, 'utility_box_01', 0.42, 1.08, 0.68, Math.PI / 2, (box) => {
      snapFrontControls(floor1.doorReleaseBoxGroup, box, '+x', floor1.doorReleaseLedMesh, floor1.doorReleaseLever);
    });
    for (const ms of [
      ...office.medkitStations,
      ...floor4.medkitStations,
      ...floor3.medkitStations,
      ...floor2.medkitStations,
      ...floor1.medkitStations,
      ...school.medkitStations,
    ]) {
      swapGroupWithModel(ms.target, 'medical_box', 0.42, 0.28, 0.32, 0);
    }
    floor1.wireBarrierGroup.children.forEach((child) => {
      swapGroupWithModel(child as THREE.Group, 'concrete_road_barrier', 1.38, 0.84, 0.54, 0);
    });
    floor1.treeGroups.forEach((slot) => {
      swapGroupWithModel(slot.group, slot.assetId, slot.w, slot.h, slot.d, slot.rotY);
    });
    floor1.shrubGroups.forEach((slot) => {
      swapGroupWithModel(slot.group, slot.assetId, slot.w, slot.h, slot.d, slot.rotY);
    });
    floor1.outdoorPropGroups.forEach((slot) => {
      swapGroupWithModel(slot.group, slot.assetId, slot.w, slot.h, slot.d, slot.rotY);
    });
    swapGroupWithModel(floor1.fallenPoleGroup, 'modular_electricity_poles', 0.9, 5.2, 0.9, 0);

    placeAccentModel(office.floor5Group, 'WetFloorSign_01', -2.35, 0, 5.25, 0.34, 0.62, 0.34, 0.45, 'high');
    placeAccentModel(office.floor5Group, 'small_lpg_tank', -2.18, 0, 7.28, 0.32, 0.56, 0.32, 0.2, 'high');
    placeAccentModel(floor3.floor3Group, 'small_lpg_tank', -1.28, 0, -1.72, 0.32, 0.56, 0.32, -0.35);
    placeAccentModel(floor2.floor2Group, 'WetFloorSign_01', 0.45, 0, 4.35, 0.34, 0.62, 0.34, -0.35);
    placeAccentModel(floor2.floor2Group, 'cardboard_box_01', -0.95, 0, 2.35, 0.48, 0.38, 0.42, 0.28);
    placeAccentModel(floor2.floor2Group, 'metal_tool_chest', -4.35, 0, 4.25, 0.54, 0.34, 0.32, Math.PI / 2);

    // Realistic earthquake-damaged Poly Haven wreckage framing corridor crawl passages & rubble margins (100% local GLB)
    // Floor 5: toppled cabinet, collapsed overhead duct, overturned chair, fallen boxes & plaster rubble
    placeAccentModel(office.floor5Group, 'modern_wooden_cabinet', -1.72, 0, 7.42, 0.92, 0.72, 0.56, 0.22, 'high', 0.14, 1.32);
    placeAccentModel(office.floor5Group, 'modular_airduct_rectangular_01', -0.36, 1.56, 5.6, 0.95, 0.42, 1.9, 0.12, 'high', 0.18, -0.22);
    placeAccentModel(office.floor5Group, 'SchoolChair_01', 1.36, 0, 7.36, 0.58, 0.52, 0.56, -0.45, 'high', 1.24, 0.2);
    placeAccentModel(office.floor5Group, 'cardboard_box_01', 0.88, 0, 4.22, 0.46, 0.36, 0.42, 0.48, 'high', 0.16, -0.22);
    placeAccentModel(office.floor5Group, 'wooden_crate_01', 0.95, 0.32, 4.24, 0.38, 0.3, 0.36, -0.35, 'high', -0.1, 0.18);
    placeAccentModel(office.floor5Group, 'boulder_01', -1.35, 0, 7.52, 0.54, 0.32, 0.46, 0.9, 'high', 0.1, 0.18);

    // Floor 4: leaning server rack, fallen industrial pipes, tipped tool chest & concrete chunks flanking AC duct
    placeAccentModel(floor4.floor4Group, 'worn_metal_rack', 2.28, 0, 7.46, 0.82, 1.92, 0.58, -0.25, 'normal', 0.1, 0.32);
    placeAccentModel(floor4.floor4Group, 'modular_industrial_pipes_01', 0.22, 0, 7.52, 1.45, 0.28, 0.32, 0.28, 'normal', 1.42, 0.22);
    placeAccentModel(floor4.floor4Group, 'metal_tool_chest', -0.42, 0, 7.56, 0.54, 0.36, 0.34, 0.4, 'normal', 0.12, 0.28);
    placeAccentModel(floor4.floor4Group, 'plastic_crate_01', 1.96, 0, 4.26, 0.44, 0.34, 0.4, -0.38, 'normal', 0.14, 0.2);
    placeAccentModel(floor4.floor4Group, 'boulder_01', 2.22, 0, 4.46, 0.52, 0.3, 0.44, 1.4, 'normal', 0.08, -0.15);

    // Floor 3: overturned dining table & chair, leaning screen partition, fallen cabinet & crate debris framing crawl canopy
    placeAccentModel(floor3.floor3Group, 'dining_table', -1.78, 0, 6.25, 0.86, 0.72, 1.45, 0.18, 'normal', 0.08, 1.38);
    placeAccentModel(floor3.floor3Group, 'dining_chair_02', -2.02, 0, 7.45, 0.52, 0.48, 0.54, 0.52, 'normal', 1.26, -0.18);
    placeAccentModel(floor3.floor3Group, 'chinese_screen_panels', 0.22, 0, 7.52, 1.15, 1.55, 0.22, -0.22, 'normal', 0.14, -0.28);
    placeAccentModel(floor3.floor3Group, 'painted_wooden_cabinet', 3.72, 0, 7.48, 0.88, 0.68, 0.54, -0.32, 'normal', 0.18, -1.24);
    placeAccentModel(floor3.floor3Group, 'wooden_crate_01', -1.88, 0, 4.28, 0.46, 0.34, 0.42, 0.42, 'normal', -0.12, 0.2);
    placeAccentModel(floor3.floor3Group, 'boulder_01', -1.62, 0, 4.52, 0.48, 0.28, 0.44, 2.1, 'normal', 0.1, 0.14);

    // Floor 2: leaning bookshelf, skewed storage cart & stacked rubble pile
    placeAccentModel(floor2.floor2Group, 'wooden_bookshelf_worn', 3.38, 0, 7.52, 1.1, 1.85, 0.48, 0.24, 'normal', 0.12, -0.34);
    placeAccentModel(floor2.floor2Group, 'industrial_storage_cart', -1.68, 0, 7.44, 0.78, 0.82, 0.52, -0.42, 'normal', 0.08, 0.2);
    placeAccentModel(floor2.floor2Group, 'boulder_01', -2.28, 0, 7.48, 0.56, 0.34, 0.48, 0.75, 'normal', 0.1, 0.22);
    placeAccentModel(floor2.floor2Group, 'wooden_crate_01', -2.05, 0.26, 7.52, 0.42, 0.32, 0.38, 0.65, 'normal', -0.14, 0.24);

    // Floor 1: fractured lobby road barrier, plaster pile & tipped planter away from main exit path
    placeAccentModel(floor1.floor1Group, 'concrete_road_barrier_02', -4.25, 0, 6.95, 1.15, 0.68, 0.46, 0.42, 'normal', 0.06, 0.14);
    placeAccentModel(floor1.floor1Group, 'boulder_01', -3.55, 0, 7.28, 0.54, 0.32, 0.46, 1.25, 'normal', 0.1, -0.16);
    placeAccentModel(floor1.floor1Group, 'potted_plant_01', 3.88, 0, 7.18, 0.76, 0.66, 0.68, -0.5, 'normal', 1.22, 0.18);

    officeFurnitureHandle = populateBuildingOfficeFurniture({
      floorGroups: {
        floor5: office.floor5Group,
        floor4: floor4.floor4Group,
        floor3: floor3.floor3Group,
        floor2: floor2.floor2Group,
        floor1: floor1.floor1Group,
      },
      allSolidObstacles,
      allowShadows,
      fitModelToBox,
      isDisposed: () => disposed,
      extraSurfaces: [
        { floor: 'floor5', x: 3.65, z: 9.72, w: 1.35, h: 0.76, d: 0.72 },
      ],
      onModelLoaded: (fittedRoot) => {
        if (fittedRoot) enqueueObjectTextures(fittedRoot);
        assetSource = 'polyhaven';
      },
      onModelQueued: () => {
        officePropsTotal += 1;
      },
      onModelSettled: () => {
        officePropsDone += 1;
        scheduleAssetProgress();
      },
    });
    if (meetTableActualTopY !== null) {
      officeFurnitureHandle.updateSurfaceTopY('floor5', 3.65, 9.72, meetTableActualTopY);
    }
    };

    if (challengeModeRef.current === 'student') {
      ensureStudentCharsLoaded();
    } else {
      ensureAdultCharsLoaded();
    }
    loadInitComplete = true;
    scheduleAssetProgress();

    // Floating Dust Particle System (follows active playerY elevation)
    const DUST_COUNT = isMobile ? 76 : 185;
    const dustPositions = new Float32Array(DUST_COUNT * 3);
    const dustSpeeds = new Float32Array(DUST_COUNT * 3);
    for (let i = 0; i < DUST_COUNT; i++) {
      dustPositions[i * 3] = (Math.random() - 0.5) * 10 - 0.2;
      dustPositions[i * 3 + 1] = FLOOR_ELEVATION.floor5 + Math.random() * ROOM_HEIGHT;
      dustPositions[i * 3 + 2] = -3.6 + Math.random() * 11.2;
      dustSpeeds[i * 3] = (Math.random() - 0.5) * 0.48;
      dustSpeeds[i * 3 + 1] = 0.28 + Math.random() * 0.65;
      dustSpeeds[i * 3 + 2] = (Math.random() - 0.5) * 0.48;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
    const dustMat = new THREE.PointsMaterial({
      color: 0xd9d1c5,
      size: 0.06,
      map: particleTex,
      transparent: true,
      opacity: 0.09,
      depthWrite: false,
      sizeAttenuation: true,
    });
    scene.add(new THREE.Points(dustGeo, dustMat));

    // Door Breach & Rubble Crack Dust Burst Pool (reused with zero extra draw calls)
    const BREACH_DUST_COUNT = isMobile ? 28 : 56;
    const breachDustPos = new Float32Array(BREACH_DUST_COUNT * 3);
    const breachDustVel = new Float32Array(BREACH_DUST_COUNT * 3);
    const breachDustLife = new Float32Array(BREACH_DUST_COUNT);
    for (let i = 0; i < BREACH_DUST_COUNT; i++) {
      breachDustPos[i * 3 + 1] = -20;
      breachDustLife[i] = 0;
    }
    const breachDustGeo = new THREE.BufferGeometry();
    breachDustGeo.setAttribute('position', new THREE.BufferAttribute(breachDustPos, 3));
    const breachDustMat = new THREE.PointsMaterial({
      color: 0xd9cfc1,
      size: 0.16,
      map: particleTex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      sizeAttenuation: true,
    });
    scene.add(new THREE.Points(breachDustGeo, breachDustMat));

    // Progressive structural wall & floor cracks (building floors + school wing)
    const buildingCracks = createStructuralCrackSystem(
      [
        { x: -3.2, y: FLOOR_ELEVATION.floor5 + 1.55, z: -3.45, w: 1.9, h: 1.6, rotY: 0, threshold: 0.14 },
        { x: 2.1, y: FLOOR_ELEVATION.floor5 + 1.45, z: 3.45, w: 1.7, h: 1.5, rotY: Math.PI, threshold: 0.24 },
        { x: 0.2, y: FLOOR_ELEVATION.floor5 + 0.025, z: 1.1, w: 2.3, h: 2.0, rotX: -Math.PI / 2, threshold: 0.3 },
        { x: -1.6, y: FLOOR_ELEVATION.floor4 + 1.55, z: 3.72, w: 2.0, h: 1.6, rotY: 0, threshold: 0.22 },
        { x: 1.4, y: FLOOR_ELEVATION.floor4 + 0.025, z: 6.0, w: 2.6, h: 2.2, rotX: -Math.PI / 2, threshold: 0.34 },
        { x: 0.6, y: FLOOR_ELEVATION.floor3 + 1.5, z: 8.22, w: 2.1, h: 1.6, rotY: Math.PI, threshold: 0.28 },
        { x: -1.2, y: FLOOR_ELEVATION.floor3 + 0.025, z: 6.0, w: 2.4, h: 2.1, rotX: -Math.PI / 2, threshold: 0.42 },
        { x: 1.2, y: FLOOR_ELEVATION.floor2 + 1.5, z: 3.72, w: 1.9, h: 1.5, rotY: 0, threshold: 0.36 },
        { x: -0.8, y: FLOOR_ELEVATION.floor1 + 1.55, z: 3.72, w: 2.0, h: 1.6, rotY: 0, threshold: 0.46 },
      ],
      41,
    );
    scene.add(buildingCracks.group);

    const schoolCracks = createStructuralCrackSystem(
      [
        { x: 18.0, y: 1.55, z: -5.45, w: 2.0, h: 1.6, rotY: 0, threshold: 0.14 },
        { x: 12.2, y: 1.5, z: 1.85, w: 2.1, h: 1.6, rotY: Math.PI, threshold: 0.24 },
        { x: 6.2, y: 1.5, z: -1.85, w: 2.0, h: 1.6, rotY: 0, threshold: 0.34 },
        { x: 9.5, y: 0.025, z: 0.0, w: 2.5, h: 2.1, rotX: -Math.PI / 2, threshold: 0.26 },
        { x: 2.1, y: 0.025, z: 0.0, w: 2.3, h: 1.9, rotX: -Math.PI / 2, threshold: 0.42 },
      ],
      59,
    );
    school.schoolGroup.add(schoolCracks.group);

    const collapseDust = createDustBurstSystem(isMobile ? 48 : 96, 0xd8cfc0, 0.16);
    scene.add(collapseDust.points);

    // Cascading smoke plumes (Floor 3 kitchen/stove & Floor 2 fire) + short-circuit arcs
    const buildingSmoke = createSmokePlumeSystem(
      [
        { id: 'f3_stove_smoke', x: floor3.stovePos.x, y: FLOOR_ELEVATION.floor3 + 1.05, z: floor3.stovePos.z, spread: 0.9, height: 2.3 },
        { id: 'f2_fire_smoke', x: floor2.firePos.x, y: FLOOR_ELEVATION.floor2 + 0.85, z: floor2.firePos.z, spread: 0.95, height: 2.4 },
      ],
      isMobile ? 16 : 26,
      0x4b5563,
      1.4,
    );
    scene.add(buildingSmoke.points);

    const buildingArcs = createShortCircuitArcSystem(
      [
        { id: 'f4_breaker_arc', x: floor4.breakerPos.x, y: FLOOR_ELEVATION.floor4 + 1.45, z: floor4.breakerPos.z, radius: 5.5 },
        { id: 'f2_mcb_arc', x: floor2.mcbPos.x, y: FLOOR_ELEVATION.floor2 + 1.45, z: floor2.mcbPos.z, radius: 5.5 },
      ],
      !isSoftwareGl,
    );
    scene.add(buildingArcs.group);

    const schoolArcs = createShortCircuitArcSystem(
      [
        { id: 'sch_power_arc', x: school.powerPanelPos.x, y: 1.45, z: school.powerPanelPos.z, radius: 5.2 },
      ],
      !isSoftwareGl,
    );
    school.schoolGroup.add(schoolArcs.group);

    // Dynamic corridor collapses on Floor 4 & Floor 3 with clear opposite bypass lane
    let buildingDynVisuals: Array<{
      ev: DynamicRouteEvent;
      vis: ReturnType<typeof buildDynamicCollapseMesh>;
      parentGroup: THREE.Group;
      cx: number;
      cy: number;
      cz: number;
    }> = [];
    const bypassedBuildingDetours = new Set<string>();
    const rebuildBuildingDynamicEvents = (seedVal: number, schoolBarricadeX = 8.5) => {
      for (const old of buildingDynVisuals) {
        old.vis.dispose();
        old.parentGroup.remove(old.vis.root);
      }
      const evs: Array<{ ev: DynamicRouteEvent; parentGroup: THREE.Group }> = [
        ...createBuildingDynamicEvents(seedVal).map((ev) => ({
          ev,
          parentGroup:
            ev.floor === 'floor2'
              ? floor2.floor2Group
              : ev.floor === 'floor3'
                ? floor3.floor3Group
                : floor4.floor4Group,
        })),
        ...createSchoolDynamicEvents(seedVal, schoolBarricadeX).map((ev) => ({
          ev,
          parentGroup: school.schoolGroup,
        })),
      ];
      buildingDynVisuals = evs.map(({ ev, parentGroup }) => {
        const w = ev.blockerBox.maxX - ev.blockerBox.minX;
        const d = ev.blockerBox.maxZ - ev.blockerBox.minZ;
        const h = ev.blockerBox.maxY - ev.blockerBox.minY;
        const cx = (ev.blockerBox.minX + ev.blockerBox.maxX) * 0.5;
        const cz = (ev.blockerBox.minZ + ev.blockerBox.maxZ) * 0.5;
        const cy = ev.blockerBox.minY;
        const vis = buildDynamicCollapseMesh(
          w,
          d,
          h,
          ev.detourWaypoint.x,
          ev.detourWaypoint.z,
          cx,
          cz,
          ev.theme ?? 'concrete',
          {
            kind: ev.kind,
            baseY: cy,
            clearanceY: ev.clearanceY,
            valvePos: ev.valvePos,
          },
        );
        vis.root.position.set(cx, 0, cz);
        parentGroup.add(vis.root);
        return { ev, vis, parentGroup, cx, cy, cz };
      });
    };
    rebuildBuildingDynamicEvents(1, 8.5);
    let structuralStress = 0;

    const doorCenterX = (office.doorBreachZone.minX + office.doorBreachZone.maxX) * 0.5;
    let breachDustCursor = 0;
    const emitBreachDust = (count: number, speedScale: number) => {
      const baseElev = FLOOR_ELEVATION.floor5;
      for (let k = 0; k < count; k++) {
        const i = breachDustCursor;
        breachDustCursor = (breachDustCursor + 1) % BREACH_DUST_COUNT;
        const i3 = i * 3;
        breachDustPos[i3] = doorCenterX + (Math.random() - 0.5) * 1.1;
        breachDustPos[i3 + 1] = baseElev + 0.4 + Math.random() * 1.9;
        breachDustPos[i3 + 2] = ROOM_HALF_D + (Math.random() - 0.5) * 0.28;
        breachDustVel[i3] = (Math.random() - 0.5) * 1.8 * speedScale;
        breachDustVel[i3 + 1] = (0.4 + Math.random() * 1.2) * speedScale;
        breachDustVel[i3 + 2] = (Math.random() > 0.35 ? -1 : 1) * (0.6 + Math.random() * 1.5) * speedScale;
        breachDustLife[i] = 0.55 + Math.random() * 0.65;
      }
      breachDustGeo.attributes.position.needsUpdate = true;
    };
    const spawnRubbleDustBurst = (x: number, y: number, z: number, count: number, spread = 1.2) => {
      for (let k = 0; k < count; k++) {
        const i = breachDustCursor;
        breachDustCursor = (breachDustCursor + 1) % BREACH_DUST_COUNT;
        const i3 = i * 3;
        breachDustPos[i3] = x + (Math.random() - 0.5) * spread;
        breachDustPos[i3 + 1] = y + (Math.random() - 0.35) * 0.55;
        breachDustPos[i3 + 2] = z + (Math.random() - 0.5) * spread;
        breachDustVel[i3] = (Math.random() - 0.5) * 1.9;
        breachDustVel[i3 + 1] = -0.35 - Math.random() * 0.9;
        breachDustVel[i3 + 2] = (Math.random() - 0.5) * 1.9;
        breachDustLife[i] = 0.8 + Math.random() * 0.85;
      }
      breachDustGeo.attributes.position.needsUpdate = true;
    };

    // Falling Debris Pool (world coordinates relative to current floor)
    const DEBRIS_COUNT = 10;
    const debrisGeo = new THREE.DodecahedronGeometry(0.15, 0);
    const debrisMat = new THREE.MeshStandardMaterial({
      color: 0x9f998f,
      roughness: 0.94,
      metalness: 0.04,
    });
    const ringGeo = new THREE.RingGeometry(0.24, 0.42, 24);
    const debrisPool: DebrisSlot[] = [];

    for (let i = 0; i < DEBRIS_COUNT; i++) {
      const mesh = new THREE.Mesh(debrisGeo, debrisMat);
      mesh.scale.set(1.1 + (i % 3) * 0.22, 0.48 + (i % 2) * 0.2, 0.95);
      mesh.visible = false;
      mesh.castShadow = allowShadows;
      scene.add(mesh);

      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xf5a623,
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.028;
      ring.visible = false;
      scene.add(ring);

      debrisPool.push({
        active: false,
        telegraph: 0,
        x: 0,
        z: 0,
        floorY: FLOOR_ELEVATION.floor5,
        y: FLOOR_ELEVATION.floor5 + ROOM_HEIGHT,
        vy: 0,
        rotSpeedX: 2.8,
        rotSpeedZ: 2.1,
        damage: 15,
        mesh,
        ring,
      });
    }

    const audio = new EarthquakeAudioEngine();
    audio.setMuted(mutedRef.current);
    audioRef.current = audio;

    const radio = new RadioAlertSystem((sub) => {
      callbacksRef.current.onSubtitle(sub);
    });
    radio.setMuted(mutedRef.current);
    radio.setActive(modeRef.current === 'playing' && !briefingPausedRef.current);
    radio.setPaused(modeRef.current !== 'playing' || briefingPausedRef.current);
    radioRef.current = radio;

    // Simulation State
    const keys = new Set<string>();
    let activeFloor: FloorId = 'floor5';
    let cullFloor: FloorId = 'floor5';
    let highestFloorReached: FloorId = 'floor5';
    let playerX = SPAWN_POS.x;
    let playerZ = SPAWN_POS.z;
    let groundY = FLOOR_ELEVATION.floor5;
    let visualGroundY = groundY;
    let jumpOffsetY = 0;
    let playerVy = 0;
    let onGround = true;
    let crouchToggle = false;
    let interactLockedUntilRelease = false;
    let lastInteractNodeId: string | null = null;
    let eyeHeight = EYE_STAND;
    let yaw = SPAWN_YAW;
    let pitch = SPAWN_PITCH;
    let bobPhase = 0;
    let footstepAccum = 0;
    let playerTrail: TrailPoint[] = [];

    let elapsed = 0;
    let totalTime = 0;
    let workActive = true;
    let workElapsed = 0;
    let workTasks: [boolean, boolean, boolean] = [false, false, false];
    let workPreTremorFired = false;
    let health = 100;
    let focus = 100;
    let minFocus = 100;
    let focusBonusAwarded = false;
    let prolog: PrologChecklist = {
      inspectedDesk: false,
      inspectedWindow: false,
      inspectedDoor: false,
    };
    let damageTaken = 0;
    let hitsTaken = 0;
    let peakMagnitude = 0;
    let distanceTraveled = 0;
    let splitTimes: SplitTimePoint[] = [];
    let routePoints: RoutePoint[] = [];
    let routeMistakes: RouteMistake[] = [];
    let coveredHazardTime = 0;
    let totalHazardTime = 0;
    let holdCoverTime = 0;
    let aftershockProtectTime = 0;
    let exitedDuringPeak = false;
    let elevatorTriggered = false;
    let elevatorWarningTimer = 0;
    let elevatorSparkTimer = 0;
    let elevatorDingTimer = 3.2;
    let doorBreached = false;
    let doorBreachProgress = 0;
    let doorCreakTimer = 0;
    let doorDustTimer = 0;
    let doorOpenAngle = 0;
    let charYaw = SPAWN_YAW;
    let prevCamMode: 'third' | 'first' = cameraModeRef.current;
    let camModeBlend = cameraModeRef.current === 'first' ? 0 : 1;
    let camLookSnapped = true;
    let camSnapped = true;
    let hapticCooldown = 0;
    let pWaveHapticFired = false;
    let sWaveHapticFired = false;
    let velSlideX = 0;
    let velSlideZ = 0;
    let glassTickTimer = 0;
    let steamBlur = 0;
    let smokeLevel = 0;
    let steamDmgTimer = 0;
    let fireDmgTimer = 0;
    let lobbyShockTimer = 0;
    let wireTickTimer = 0;
    let facadeTickTimer = 0;
    let electricFlash = 0;
    let activeRunVariant: RunVariation = generateRunVariation(0, targetMagnitudeRef.current);
    let activeRunLayout: RunLayout = generateRunLayout();
    let runVariantCounter = 0;
    let arcBurstTimer = 3.2;
    let creakTimer = 1.8;
    let smokeMistakeTimer = 0;
    let dropCoverRecorded = false;
    let bookshelfSecured = false;
    let hazardsSpotted = 0;
    let hazardsSpotTotal = 3;
    let timelineEvents: TimelineEventEntry[] = [];
    let corridorAftershockTriggered = false;
    let floor4AftershockTriggered = false;
    let floor2AftershockTriggered = false;
    let corridorAftershockTimer = 0;
    let corridorAftershockWarnTimer = 0;
    const corridorAftershockWarnTotal = 3.5;
    let aftershockWarnWasActive = false;
    let aftershockWarnAudioCooldown = 0;
    let sprayTickTimer = 0;
    let valveSpinAngle = 0;
    let mainDoorAngle = 0;
    let trauma = 0;
    let damageFlash = 0;
    let medkitHealedAt = 0;
    let actionPulseTimer = 0;
    let actionPulseDur = 0.6;
    let actionPulsePose: ActionPose = 'use_medkit';
    let debrisSpawnTimer = 0.8;
    let crackTimer = 2.0;
    let lightRubbleTimer = 1.6;
    const npcPanicTimers = new Map<string, number>();
    const npcPanicLevels = new Map<string, number>();
    const medkitStepPlayed = new Set<string>();
    let npcPanicGlobalCooldown = 0;
    let dynSteamValveHold = 0;
    let dynSteamWarningCooldown = 0;
    let dynGypsumBumpCooldown = 0;
    let lastDynValveEventId: string | null = null;
    let activeDynSteamEv: DynamicRouteEvent | null = null;
    let inDynGypsumCrawl = false;
    let inDynSteamJet = false;
    let pendingCalmNpcId: string | null = null;
    let lastCalmActionAt = -999;
    let calmQuickRequested = false;
    const onCalmNpcEvent = (e: Event) => {
      const detail = (e as CustomEvent<{ npcId?: string }>).detail;
      if (detail?.npcId) pendingCalmNpcId = detail.npcId;
    };
    window.addEventListener('sgk-calm-npc', onCalmNpcEvent);
    const npcDialogueLastAt = new Map<string, number>();
    let npcDialogueGlobalLastAt = -999;
    let npcDialogueSeed = 0;
    let activeNpcBubble: {
      npcId: string;
      speaker: string;
      roleLabel?: string;
      emotion: NpcSpeechBubbleState['emotion'];
      text: string;
      ttl: number;
    } | null = null;
    const tryEmitNpcDialogue = (
      speakerNpc: NpcCompanion,
      trigger: NpcDialogueTrigger,
      priority: 'normal' | 'high' = 'normal',
      ttl = 3.8,
    ) => {
      const lastNpc = npcDialogueLastAt.get(speakerNpc.id) ?? -999;
      if (!shouldEmitNpcDialogue(totalTime, npcDialogueGlobalLastAt, lastNpc, priority)) return;
      const line = pickNpcDialogue(trigger, speakerNpc.role, npcDialogueSeed++);
      npcDialogueLastAt.set(speakerNpc.id, totalTime);
      npcDialogueGlobalLastAt = totalTime;
      activeNpcBubble = {
        npcId: speakerNpc.id,
        speaker: speakerNpc.name,
        roleLabel: speakerNpc.roleLabel,
        emotion: line.emotion,
        text: line.text,
        ttl,
      };
      playNpcDialogCueMp3(line.emotion, {
        muted: mutedRef.current,
        pan: computeSpatialAudioPan(playerX, playerZ, charYaw, speakerNpc.x, speakerNpc.z),
      });
    };
    preloadNpcDialogCueMp3s();
    const getNpcVoiceProfile = (
      npcId: string,
      studentMode: boolean,
    ): { gender: 'male' | 'female' | 'child'; voiceSeed: number } => {
      if (studentMode) {
        const childSeeds: Record<string, number> = {
          'npc-1': -0.7, // Dimas (boy)
          'npc-2': 0.35, // Siti (girl)
          'npc-3': -0.35, // Budi (boy)
          'npc-4': 0.6, // Ayu (girl)
          'npc-5': -0.1, // Raka (boy)
          'npc-6': 0.85, // Putri (girl)
        };
        return { gender: 'child', voiceSeed: childSeeds[npcId] ?? 0 };
      }
      const adultSeeds: Record<string, { gender: 'male' | 'female'; seed: number }> = {
        'npc-1': { gender: 'male', seed: -0.8 },
        'npc-2': { gender: 'male', seed: 0.55 },
        'npc-3': { gender: 'male', seed: -0.3 },
        'npc-4': { gender: 'male', seed: 0.2 },
        'npc-5': { gender: 'male', seed: -0.55 },
        'npc-6': { gender: 'male', seed: 0.75 },
        'npc-7': { gender: 'female', seed: -0.4 },
        'npc-8': { gender: 'female', seed: 0.35 },
        'npc-9': { gender: 'male', seed: -0.15 },
        'npc-10': { gender: 'female', seed: 0.65 },
        'npc-11': { gender: 'female', seed: 0.1 },
      };
      const profile = adultSeeds[npcId];
      return { gender: profile?.gender ?? 'male', voiceSeed: profile?.seed ?? 0 };
    };
    let dangerTickTimer = 0;
    let ended = false;
    let hudEmitTimer = 0;
    let pointerLocked = false;
    let isDraggingLook = false;
    let lastDragX = 0;
    let lastDragY = 0;
    let visitedFloors = new Set<FloorId>(['floor5']);
    let quizzedFloors = new Set<FloorId>();
    let quizCorrect = 0;
    let quizTotal = 0;
    let roleBonus = 0;
    let timeRemaining: number | null = null;
    let zoneLesson: ZoneLessonToast | null = null;
    let zoneLessonTimer = 0;
    let contextLost = false;
    let camPullDist = 2.95;
    let camCrouchBlend = 0;
    let camCoverBlend = 0;
    let camLowCeilingBlend = 0;
    const _camCrouchParams = createSmoothCameraCrouchParams();
    let isStudentSession = challengeModeRef.current === 'student';
    let lastTitleStudentMode: boolean = challengeModeRef.current === 'student';

    let flags: PuzzleFlags = {
      evacuationOpen: false,
      gasValveClosed: false,
      powerF5Off: false,
      liftLockF5: false,
      breakerF4Off: false,
      upsF4Off: false,
      alarmF4Pulled: false,
      stoveF3Off: false,
      valveF3Closed: false,
      spillMarkF3: false,
      hasExtinguisher: false,
      fireExtinguished: false,
      mcbShutOff: false,
      doorLatchF2Opened: false,
      doorReleased: false,
      hasGoBag: false,
      mainDoorOpened: false,
      wireBarrierF1: false,
    };

    let npcs: NpcCompanion[] = [];
    const npcVisualStates = new Map<
      string,
      { x: number; y: number; z: number; yaw: number; speed: number; moveHold: number }
    >();
    let interactables: InteractableNode[] = [];

    const createInteractables = (scenId: ScenarioId, startFloor: FloorId): InteractableNode[] => {
      const medkitCount = getMagnitudePreset(targetMagnitudeRef.current).medkitCount;
      const nodes: InteractableNode[] = [
        {
          id: 'hazard-f5-bookshelf',
          floor: 'floor5',
          type: 'hazard_spot',
          label: 'Kaitkan Rak Buku Tinggi',
          hint: 'Pasang pengait dinding rak buku sebelum guncangan datang',
          x: 4.15,
          y: FLOOR_ELEVATION.floor5,
          z: -0.3,
          radius: 1.75,
          holdDuration: 0.7,
          progress: 0,
          status: startFloor === 'floor5' ? 'ready' : 'completed',
        },
        {
          id: 'hazard-f5-cabinet',
          floor: 'floor5',
          type: 'hazard_spot',
          label: 'Kunci Laci Lemari Arsip',
          hint: 'Kunci laci besi agar tidak meluncur saat gempabumi',
          x: -3.75,
          y: FLOOR_ELEVATION.floor5,
          z: -3.15,
          radius: 1.75,
          holdDuration: 0.7,
          progress: 0,
          status: startFloor === 'floor5' ? 'ready' : 'completed',
        },
        {
          id: 'hazard-f5-monitor',
          floor: 'floor5',
          type: 'hazard_spot',
          label: 'Turunkan Monitor Meja Kerja',
          hint: 'Amankan perangkat meja kerja sebelum gempa memuncak',
          x: -1.5,
          y: FLOOR_ELEVATION.floor5,
          z: 0.45,
          radius: 1.75,
          holdDuration: 0.7,
          progress: 0,
          status: startFloor === 'floor5' ? 'ready' : 'completed',
        },
        {
          id: 'npc-assist-active',
          floor: startFloor,
          type: 'npc_assist',
          label: 'Stabilkan Rekan Cedera',
          hint: 'Beri pertolongan pertama agar rekan bisa berjalan kembali',
          x: 0,
          y: FLOOR_ELEVATION[startFloor],
          z: 0,
          radius: 2.1,
          holdDuration: 0.95,
          progress: 0,
          status: 'completed',
        },
        ...office.medkitStations.map((ms) => ({
          id: ms.id,
          floor: 'floor5' as FloorId,
          type: 'medkit' as const,
          label: ms.label,
          hint: 'Pulihkan +30 HP sebelum melanjutkan evakuasi',
          x: ms.x,
          y: FLOOR_ELEVATION.floor5,
          z: ms.z,
          radius: 1.4,
          holdDuration: 0.65,
          progress: 0,
          status: (startFloor === 'floor5' && ms.minMedkitCount <= medkitCount ? 'ready' : 'completed') as InteractableNode['status'],
        })),
        {
          id: 'door-breach-f5',
          floor: 'floor5',
          type: 'door_breach',
          label: 'Dobrak Pintu Macet',
          hint: 'Tahan untuk mendobrak pintu ke koridor',
          x: 2.05,
          y: FLOOR_ELEVATION.floor5,
          z: 3.55,
          radius: 1.6,
          holdDuration: 2.2,
          progress: 0,
          status: startFloor === 'floor5' ? 'ready' : 'completed',
          requiresFlag: 'evacuationOpen',
          missingHint: 'Tunggu guncangan utama mereda',
        },
        {
          id: 'gas-valve-f5',
          floor: 'floor5',
          type: 'gas_valve',
          label: 'Tutup Katup Gas',
          hint: 'Putar katup merah untuk hentikan uap bocor',
          x: office.gasValvePos.x,
          y: FLOOR_ELEVATION.floor5,
          z: office.gasValvePos.z,
          radius: 1.5,
          holdDuration: 1.5,
          progress: 0,
          status: startFloor === 'floor5' ? 'ready' : 'completed',
        },
        {
          id: 'power-panel-f5',
          floor: 'floor5',
          type: 'power_panel_f5',
          label: 'Matikan Panel Listrik',
          hint: 'Putuskan sub-panel koridor untuk cegah korsleting',
          x: office.powerPanelPos.x,
          y: FLOOR_ELEVATION.floor5,
          z: office.powerPanelPos.z,
          radius: 1.55,
          holdDuration: 1.2,
          progress: 0,
          status: startFloor === 'floor5' ? 'ready' : 'completed',
        },
        {
          id: 'lift-lock-f5',
          floor: 'floor5',
          type: 'lift_lock_f5',
          label: 'Aktifkan Alarm Darurat',
          hint: 'Bunyikan alarm darurat di jalur aman menuju tangga (jauhi lift)',
          x: office.liftLockPos.x,
          y: FLOOR_ELEVATION.floor5,
          z: office.liftLockPos.z,
          radius: 1.55,
          holdDuration: 1.0,
          progress: 0,
          status: startFloor === 'floor5' ? 'ready' : 'completed',
        },
        {
          id: 'npc-1-f5',
          floor: 'floor5',
          type: 'npc_rescue',
          label: 'Ajak Rekan Kerja',
          hint: 'Rekan Lt. 5 siap bergerak cepat ikut turun Tangga Barat',
          x: 2.35,
          y: FLOOR_ELEVATION.floor5,
          z: 0.85,
          radius: 2.05,
          holdDuration: 0.5,
          progress: 0,
          status: startFloor === 'floor5' ? 'ready' : 'completed',
          requiresFlag: 'evacuationOpen',
          missingHint: 'Berlindung dulu hingga guncangan mereda',
          npcId: 'npc-1',
        },
        {
          id: 'breaker-f4',
          floor: 'floor4',
          type: 'breaker_f4',
          label: 'Matikan Sakelar Server',
          hint: 'Putus arus listrik rak server yang memercik',
          x: floor4.breakerPos.x,
          y: FLOOR_ELEVATION.floor4,
          z: floor4.breakerPos.z,
          radius: 1.6,
          holdDuration: 1.3,
          progress: 0,
          status: FLOOR_RANK[startFloor] <= FLOOR_RANK.floor4 ? 'ready' : 'completed',
        },
        {
          id: 'ups-f4',
          floor: 'floor4',
          type: 'ups_f4',
          label: 'Matikan Baterai UPS Server',
          hint: 'Nonaktifkan cadangan daya baterai UPS agar rak aman total',
          x: floor4.upsPos.x,
          y: FLOOR_ELEVATION.floor4,
          z: floor4.upsPos.z,
          radius: 1.5,
          holdDuration: 1.1,
          progress: 0,
          status: FLOOR_RANK[startFloor] <= FLOOR_RANK.floor4 ? 'ready' : 'completed',
        },
        {
          id: 'alarm-pull-f4',
          floor: 'floor4',
          type: 'alarm_pull_f4',
          label: 'Tarik Alarm Darurat',
          hint: 'Bunyikan alarm darurat di dinding barat untuk seluruh penghuni',
          x: floor4.alarmPos.x,
          y: FLOOR_ELEVATION.floor4,
          z: floor4.alarmPos.z,
          radius: 1.55,
          holdDuration: 1.0,
          progress: 0,
          status: FLOOR_RANK[startFloor] <= FLOOR_RANK.floor4 ? 'ready' : 'completed',
        },
        ...floor4.medkitStations.map((ms) => ({
          id: ms.id,
          floor: 'floor4' as FloorId,
          type: 'medkit' as const,
          label: ms.label,
          hint: 'Pulihkan +30 HP untuk persiapan turun',
          x: ms.x,
          y: FLOOR_ELEVATION.floor4,
          z: ms.z,
          radius: 1.4,
          holdDuration: 0.65,
          progress: 0,
          status: (FLOOR_RANK[startFloor] <= FLOOR_RANK.floor4 && ms.minMedkitCount <= medkitCount ? 'ready' : 'completed') as InteractableNode['status'],
        })),
        {
          id: 'npc-2-f4',
          floor: 'floor4',
          type: 'npc_rescue',
          label: 'Tenangkan Teknisi IT',
          hint: 'Teknisi panik di Ruang Server — tahan untuk menenangkan',
          x: floor4.npc2Spawn.x,
          y: FLOOR_ELEVATION.floor4,
          z: floor4.npc2Spawn.z,
          radius: 2.05,
          holdDuration: 1.05,
          progress: 0,
          status: FLOOR_RANK[startFloor] <= FLOOR_RANK.floor4 ? 'ready' : 'completed',
          npcId: 'npc-2',
        },
        {
          id: 'stove-f3',
          floor: 'floor3',
          type: 'stove_f3',
          label: 'Matikan Kompor Dapur',
          hint: 'Matikan api kompor kafetaria agar tidak memicu kebakaran',
          x: floor3.stovePos.x,
          y: FLOOR_ELEVATION.floor3,
          z: floor3.stovePos.z,
          radius: 1.6,
          holdDuration: 1.2,
          progress: 0,
          status: FLOOR_RANK[startFloor] <= FLOOR_RANK.floor3 ? 'ready' : 'completed',
        },
        {
          id: 'valve-f3',
          floor: 'floor3',
          type: 'valve_f3',
          label: 'Tutup Katup Uap Kafetaria',
          hint: 'Hentikan semburan uap dapur sebelum lewat tangga',
          x: floor3.valvePos.x,
          y: FLOOR_ELEVATION.floor3,
          z: floor3.valvePos.z,
          radius: 1.6,
          holdDuration: 1.4,
          progress: 0,
          status: FLOOR_RANK[startFloor] <= FLOOR_RANK.floor3 ? 'ready' : 'completed',
        },
        {
          id: 'spill-mark-f3',
          floor: 'floor3',
          type: 'spill_mark_f3',
          label: 'Pasang Papan Tumpahan Licin',
          hint: 'Tandai tumpahan minyak/air agar rekan tidak terpeleset',
          x: floor3.spillMarkPos.x,
          y: FLOOR_ELEVATION.floor3,
          z: floor3.spillMarkPos.z,
          radius: 1.6,
          holdDuration: 0.9,
          progress: 0,
          status: FLOOR_RANK[startFloor] <= FLOOR_RANK.floor3 ? 'ready' : 'completed',
        },
        ...floor3.medkitStations.map((ms) => ({
          id: ms.id,
          floor: 'floor3' as FloorId,
          type: 'medkit' as const,
          label: ms.label,
          hint: 'Pulihkan +30 HP di lantai tiga',
          x: ms.x,
          y: FLOOR_ELEVATION.floor3,
          z: ms.z,
          radius: 1.4,
          holdDuration: 0.65,
          progress: 0,
          status: (FLOOR_RANK[startFloor] <= FLOOR_RANK.floor3 && ms.minMedkitCount <= medkitCount ? 'ready' : 'completed') as InteractableNode['status'],
        })),
        {
          id: 'npc-3-f3',
          floor: 'floor3',
          type: 'npc_rescue',
          label: 'Tenangkan & Topang Staf Medis',
          hint: 'Staf cedera ringan — bantu tenangkan & topang sebelum jalan (+12 HP)',
          x: floor3.npc3Spawn.x,
          y: FLOOR_ELEVATION.floor3,
          z: floor3.npc3Spawn.z,
          radius: 2.05,
          holdDuration: 1.15,
          progress: 0,
          status: FLOOR_RANK[startFloor] <= FLOOR_RANK.floor3 ? 'ready' : 'completed',
          npcId: 'npc-3',
        },
        {
          id: 'extinguisher-f2',
          floor: 'floor2',
          type: 'extinguisher',
          label: 'Ambil Tabung APAR',
          hint: 'Ambil pemadam api untuk memadamkan panel',
          x: floor2.extinguisherPos.x,
          y: FLOOR_ELEVATION.floor2,
          z: floor2.extinguisherPos.z,
          radius: 1.5,
          holdDuration: 0.7,
          progress: 0,
          status: FLOOR_RANK[startFloor] <= FLOOR_RANK.floor2 ? 'ready' : 'completed',
        },
        {
          id: 'fire-f2',
          floor: 'floor2',
          type: 'fire_panel',
          label: 'Padamkan Api Panel',
          hint: 'Semprotkan APAR ke api panel listrik',
          x: floor2.firePos.x + 0.55,
          y: FLOOR_ELEVATION.floor2,
          z: floor2.firePos.z,
          radius: 1.9,
          holdDuration: 1.7,
          progress: 0,
          status: FLOOR_RANK[startFloor] <= FLOOR_RANK.floor2 ? 'ready' : 'completed',
          requiresFlag: 'hasExtinguisher',
          missingHint: 'Ambil tabung APAR di Arsip Barat dulu',
        },
        {
          id: 'mcb-f2',
          floor: 'floor2',
          type: 'mcb_breaker',
          label: 'Matikan Panel MCB',
          hint: 'Putuskan listrik genangan air lobby',
          x: floor2.mcbPos.x,
          y: FLOOR_ELEVATION.floor2,
          z: floor2.mcbPos.z,
          radius: 1.6,
          holdDuration: 1.3,
          progress: 0,
          status: FLOOR_RANK[startFloor] <= FLOOR_RANK.floor2 ? 'ready' : 'completed',
        },
        {
          id: 'door-latch-f2',
          floor: 'floor2',
          type: 'door_latch_f2',
          label: 'Buka Grendel Pintu',
          hint: 'Lepas grendel pintu darurat di sisi timur Arsip',
          x: floor2.latchPos.x,
          y: FLOOR_ELEVATION.floor2,
          z: floor2.latchPos.z,
          radius: 1.55,
          holdDuration: 1.0,
          progress: 0,
          status: FLOOR_RANK[startFloor] <= FLOOR_RANK.floor2 ? 'ready' : 'completed',
        },
        ...floor2.medkitStations.map((ms) => ({
          id: ms.id,
          floor: 'floor2' as FloorId,
          type: 'medkit' as const,
          label: ms.label,
          hint: 'Pulihkan +30 HP sebelum melanjutkan turun',
          x: ms.x,
          y: FLOOR_ELEVATION.floor2,
          z: ms.z,
          radius: 1.4,
          holdDuration: 0.65,
          progress: 0,
          status: (FLOOR_RANK[startFloor] <= FLOOR_RANK.floor2 && ms.minMedkitCount <= medkitCount ? 'ready' : 'completed') as InteractableNode['status'],
        })),
        {
          id: 'npc-4-f2',
          floor: 'floor2',
          type: 'npc_rescue',
          label: 'Ajak Staf Arsip',
          hint: 'Pendamping stabil di Arsip Timur (+8 Focus)',
          x: floor2.npc4Spawn.x,
          y: FLOOR_ELEVATION.floor2,
          z: floor2.npc4Spawn.z,
          radius: 2.05,
          holdDuration: 0.55,
          progress: 0,
          status: FLOOR_RANK[startFloor] <= FLOOR_RANK.floor2 ? 'ready' : 'completed',
          npcId: 'npc-4',
        },
        {
          id: 'npc-6-f2',
          floor: 'floor2',
          type: 'npc_rescue',
          label: 'Tenangkan & Rawat Teknisi',
          hint: 'Teknisi Fasilitas cedera di Arsip Barat — bantu rawat lukanya (+10 HP)',
          x: -3.45,
          y: FLOOR_ELEVATION.floor2,
          z: -2.6,
          radius: 2.15,
          holdDuration: 1.15,
          progress: 0,
          status: FLOOR_RANK[startFloor] <= FLOOR_RANK.floor2 ? 'ready' : 'completed',
          npcId: 'npc-6',
        },
        {
          id: 'door-release-f1',
          floor: 'floor1',
          type: 'door_release',
          label: 'Tarik Tuas Rilis Pintu',
          hint: 'Lepas kunci fail-safe pintu keluar utama',
          x: floor1.doorReleasePos.x,
          y: FLOOR_ELEVATION.floor1,
          z: floor1.doorReleasePos.z,
          radius: 1.6,
          holdDuration: 1.3,
          progress: 0,
          status: 'ready',
        },
        {
          id: 'go-bag-f1',
          floor: 'floor1',
          type: 'go_bag',
          label: 'Ambil Tas Siaga',
          hint: 'Ambil Tas Siaga Bencana di tepi meja resepsionis',
          x: floor1.goBagPos.x,
          y: FLOOR_ELEVATION.floor1,
          z: floor1.goBagPos.z,
          radius: 1.55,
          holdDuration: 0.75,
          progress: 0,
          status: 'ready',
        },
        ...floor1.medkitStations.map((ms) => ({
          id: ms.id,
          floor: 'floor1' as FloorId,
          type: 'medkit' as const,
          label: ms.label,
          hint: 'Pulihkan +30 HP sebelum keluar ke halaman',
          x: ms.x,
          y: FLOOR_ELEVATION.floor1,
          z: ms.z,
          radius: 1.4,
          holdDuration: 0.65,
          progress: 0,
          status: (ms.minMedkitCount <= medkitCount ? 'ready' : 'completed') as InteractableNode['status'],
        })),
        {
          id: 'main-exit-f1',
          floor: 'floor1',
          type: 'main_exit_door',
          label: 'Buka Pintu Utama',
          hint: 'Dorong pintu keluar menuju halaman terbuka',
          x: floor1.mainExitPos.x,
          y: FLOOR_ELEVATION.floor1,
          z: floor1.mainExitPos.z,
          radius: 1.75,
          holdDuration: 1.6,
          progress: 0,
          status: 'ready',
          requiresFlag: 'doorReleased',
          missingHint: 'Tarik tuas rilis di Pos Keamanan dulu',
        },
        {
          id: 'wire-barrier-f1',
          floor: 'floor1',
          type: 'wire_barrier_f1',
          label: 'Pasang Barikade Kabel Listrik',
          hint: 'Amankan area tiang & kabel listrik putus sebelum ke Titik Kumpul',
          x: floor1.wireBarrierPos.x,
          y: FLOOR_ELEVATION.floor1,
          z: floor1.wireBarrierPos.z,
          radius: 1.9,
          holdDuration: 1.1,
          progress: 0,
          status: 'ready',
          requiresFlag: 'mainDoorOpened',
          missingHint: 'Buka pintu keluar utama menuju halaman dulu',
        },
      ];

      if (scenId === 'campaign' || scenId === 'chapter1') {
        nodes.push(
          {
            id: 'npc-7-f5',
            floor: 'floor5',
            type: 'npc_rescue',
            label: 'Ajak Manajer Rapat Timur',
            hint: 'Dampingi staf dari Ruang Rapat Timur (Lt. 5)',
            x: annexRooms.floor5.npcSpawn.x,
            y: FLOOR_ELEVATION.floor5,
            z: annexRooms.floor5.npcSpawn.z,
            radius: 2.1,
            holdDuration: 0.6,
            progress: 0,
            status: FLOOR_RANK[startFloor] <= FLOOR_RANK.floor5 ? 'ready' : 'completed',
            npcId: 'npc-7',
          },
          {
            id: 'npc-8-f4',
            floor: 'floor4',
            type: 'npc_rescue',
            label: 'Ajak Analis NOC Barat',
            hint: 'Evakuasi analis jaringan dari Ruang NOC IT (Lt. 4)',
            x: annexRooms.floor4.npcSpawn.x,
            y: FLOOR_ELEVATION.floor4,
            z: annexRooms.floor4.npcSpawn.z,
            radius: 2.1,
            holdDuration: 0.65,
            progress: 0,
            status: FLOOR_RANK[startFloor] <= FLOOR_RANK.floor4 ? 'ready' : 'completed',
            npcId: 'npc-8',
          },
        );
      }
      if (scenId === 'campaign' || scenId === 'chapter2') {
        nodes.push(
          {
            id: 'npc-9-f3',
            floor: 'floor3',
            type: 'npc_rescue',
            label: 'Bantu Pasien Ruang Rawat',
            hint: 'Dampingi pasien keluar dari Ruang Rawat Klinik (Lt. 3)',
            x: annexRooms.floor3.npcSpawn.x,
            y: FLOOR_ELEVATION.floor3,
            z: annexRooms.floor3.npcSpawn.z,
            radius: 2.2,
            holdDuration: 0.9,
            progress: 0,
            status: FLOOR_RANK[startFloor] <= FLOOR_RANK.floor3 ? 'ready' : 'completed',
            npcId: 'npc-9',
          },
          {
            id: 'npc-10-f2',
            floor: 'floor2',
            type: 'npc_rescue',
            label: 'Ajak Staf Dokumentasi',
            hint: 'Panggil staf dari Ruang Dokumentasi Barat (Lt. 2)',
            x: annexRooms.floor2.npcSpawn.x,
            y: FLOOR_ELEVATION.floor2,
            z: annexRooms.floor2.npcSpawn.z,
            radius: 2.1,
            holdDuration: 0.6,
            progress: 0,
            status: FLOOR_RANK[startFloor] <= FLOOR_RANK.floor2 ? 'ready' : 'completed',
            npcId: 'npc-10',
          },
        );
      }
      if (scenId === 'campaign' || scenId === 'chapter3') {
        nodes.push(
          {
            id: 'npc-5-f1',
            floor: 'floor1',
            type: 'npc_rescue',
            label: 'Selamatkan Pengunjung',
            hint: 'Ajak pengunjung lobby menuju Titik Kumpul',
            x: floor1.npc5Spawn.x,
            y: FLOOR_ELEVATION.floor1,
            z: floor1.npc5Spawn.z,
            radius: 2.05,
            holdDuration: 0.55,
            progress: 0,
            status: 'ready',
            npcId: 'npc-5',
          },
          {
            id: 'npc-11-f1',
            floor: 'floor1',
            type: 'npc_rescue',
            label: 'Ajak Tamu Ruang Tunggu',
            hint: 'Evakuasi tamu dari Ruang Tunggu & Kafe Timur (Lt. 1)',
            x: annexRooms.floor1.npcSpawn.x,
            y: FLOOR_ELEVATION.floor1,
            z: annexRooms.floor1.npcSpawn.z,
            radius: 2.1,
            holdDuration: 0.6,
            progress: 0,
            status: 'ready',
            npcId: 'npc-11',
          },
        );
      }
      return nodes;
    };

    const createSchoolInteractables = (): InteractableNode[] => [
      {
        id: 'hazard-sch-bookshelf',
        floor: 'floor1',
        type: 'hazard_spot',
        label: 'Amankan Rak Buku Kelas',
        hint: 'Rapikan & tahan kait rak sudut sebelum gempa datang',
        x: 16.55,
        y: 0,
        z: -2.45,
        radius: 1.75,
        holdDuration: 0.65,
        progress: 0,
        status: 'ready',
      },
      {
        id: 'hazard-sch-window',
        floor: 'floor1',
        type: 'hazard_spot',
        label: 'Tutup Kait Jendela Kaca',
        hint: 'Kunci kait jendela & tirai agar pecahan kaca tertahan',
        x: 19.0,
        y: 0,
        z: -8.65,
        radius: 1.8,
        holdDuration: 0.65,
        progress: 0,
        status: 'ready',
      },
      {
        id: 'hazard-sch-bag',
        floor: 'floor1',
        type: 'hazard_spot',
        label: 'Rapikan Tas di Lorong Meja',
        hint: 'Singkirkan penghalang lorong agar evakuasi cepat',
        x: 17.85,
        y: 0,
        z: -4.35,
        radius: 1.75,
        holdDuration: 0.65,
        progress: 0,
        status: 'ready',
      },
      {
        id: 'npc-assist-active',
        floor: 'floor1',
        type: 'npc_assist',
        label: 'Stabilkan Teman Cedera',
        hint: 'Bantu teman yang terluka sebelum lanjut ke lapangan',
        x: 18,
        y: 0,
        z: -4,
        radius: 2.1,
        holdDuration: 0.85,
        progress: 0,
        status: 'completed',
      },
      {
        id: 'door-breach-f5',
        floor: 'floor1',
        type: 'door_breach',
        label: 'Buka Pintu Kelas 1',
        hint: 'Tahan untuk membuka pintu kelas ke koridor sekolah',
        x: school.doorBreachPos.x,
        y: 0,
        z: school.doorBreachPos.z,
        radius: 1.35,
        holdDuration: 0.9,
        progress: 0,
        status: 'ready',
        requiresFlag: 'evacuationOpen',
        missingHint: 'Merunduk di bawah meja sampai guncangan reda',
      },
      {
        id: 'power-panel-school',
        floor: 'floor1',
        type: 'power_panel_f5',
        label: 'Matikan Listrik Koridor',
        hint: 'Putuskan sakelar listrik koridor agar bebas korsleting',
        x: school.powerPanelPos.x,
        y: 0,
        z: school.powerPanelPos.z,
        radius: 1.65,
        holdDuration: 0.85,
        progress: 0,
        status: 'ready',
      },
      {
        id: 'uks-bag-school',
        floor: 'floor1',
        type: 'go_bag',
        label: 'Ambil Tas P3K UKS',
        hint: 'Ambil kotak P3K dari ruang Kelas 6 · UKS',
        x: school.uksBagPos.x,
        y: 0,
        z: school.uksBagPos.z,
        radius: 1.75,
        holdDuration: 0.6,
        progress: 0,
        status: 'ready',
      },
      {
        id: 'alarm-school',
        floor: 'floor1',
        type: 'alarm_pull_f4',
        label: 'Tekan Alarm Sekolah',
        hint: 'Bunyikan bel evakuasi sekolah sebelum keluar ke lapangan',
        x: school.alarmPos.x,
        y: 0,
        z: school.alarmPos.z,
        radius: 1.65,
        holdDuration: 0.75,
        progress: 0,
        status: 'ready',
      },
      {
        id: 'main-exit-school',
        floor: 'floor1',
        type: 'main_exit_door',
        label: 'Buka Pintu Keluar Sekolah',
        hint: 'Dorong pintu kaca menuju lapangan Titik Kumpul',
        x: school.mainExitPos.x,
        y: 0,
        z: school.mainExitPos.z,
        radius: 1.85,
        holdDuration: 0.9,
        progress: 0,
        status: 'ready',
      },
      {
        id: 'npc-1-sch',
        floor: 'floor1',
        type: 'npc_rescue',
        label: 'Ajak Dimas (Kelas 1)',
        hint: 'Ajak teman sekelas ikut evakuasi keluar',
        x: school.classmateSpawns.npc1.x,
        y: 0,
        z: school.classmateSpawns.npc1.z,
        radius: 2.0,
        holdDuration: 0.45,
        progress: 0,
        status: 'ready',
        npcId: 'npc-1',
      },
      {
        id: 'npc-2-sch',
        floor: 'floor1',
        type: 'npc_rescue',
        label: 'Ajak Siti (Kelas 3)',
        hint: 'Ajak Siti bergabung dengan rombongan',
        x: school.classmateSpawns.npc2.x,
        y: 0,
        z: school.classmateSpawns.npc2.z,
        radius: 2.0,
        holdDuration: 0.45,
        progress: 0,
        status: 'ready',
        npcId: 'npc-2',
      },
      {
        id: 'npc-3-sch',
        floor: 'floor1',
        type: 'npc_rescue',
        label: 'Ajak Budi (Kelas 4)',
        hint: 'Ajak Budi keluar dari ruang Lab Kelas 4',
        x: school.classmateSpawns.npc3.x,
        y: 0,
        z: school.classmateSpawns.npc3.z,
        radius: 2.0,
        holdDuration: 0.45,
        progress: 0,
        status: 'ready',
        npcId: 'npc-3',
      },
      {
        id: 'npc-4-sch',
        floor: 'floor1',
        type: 'npc_rescue',
        label: 'Ajak Ayu (Kelas 6 · UKS)',
        hint: 'Ajak Ayu dari ruang UKS menuju lapangan',
        x: school.classmateSpawns.npc4.x,
        y: 0,
        z: school.classmateSpawns.npc4.z,
        radius: 2.0,
        holdDuration: 0.45,
        progress: 0,
        status: 'ready',
        npcId: 'npc-4',
      },
      {
        id: 'npc-5-sch',
        floor: 'floor1',
        type: 'npc_rescue',
        label: 'Ajak Raka (Kelas 7)',
        hint: 'Ajak Raka di Kelas 7 ikut ke Titik Kumpul',
        x: school.classmateSpawns.npc5.x,
        y: 0,
        z: school.classmateSpawns.npc5.z,
        radius: 2.0,
        holdDuration: 0.45,
        progress: 0,
        status: 'ready',
        npcId: 'npc-5',
      },
      {
        id: 'npc-6-sch',
        floor: 'floor1',
        type: 'npc_rescue',
        label: 'Ajak Putri (Kelas 2)',
        hint: 'Ajak Putri di Kelas 2 ikut ke Titik Kumpul',
        x: school.classmateSpawns.npc6.x,
        y: 0,
        z: school.classmateSpawns.npc6.z,
        radius: 2.0,
        holdDuration: 0.45,
        progress: 0,
        status: 'ready',
        npcId: 'npc-6',
      },
      ...school.medkitStations
        .filter((ms) => ms.minMedkitCount <= getMagnitudePreset(targetMagnitudeRef.current).medkitCount)
        .map((ms) => ({
          id: ms.id,
          floor: 'floor1' as FloorId,
          type: 'medkit' as const,
          label: ms.label,
          hint: 'Pulihkan +30 HP selama evakuasi sekolah',
          x: ms.x,
          y: 0,
          z: ms.z,
          radius: 1.5,
          holdDuration: 0.6,
          progress: 0,
          status: 'ready' as const,
        })),
    ];

    const ensureSchoolAssetsQueued = () => {
      if (disposed) return;
      schoolPropsQueued = true;
      school.loadSchoolAssets(
        allowShadows,
        () => disposed,
        enqueueObjectTextures,
        () => {
          schoolPropsTotal += 1;
        },
        () => {
          schoolPropsDone += 1;
          scheduleAssetProgress();
        },
      );
    };

    onAdultCharSettled = () => {
      adultCharsDone += 1;
      adultCharsRemaining = Math.max(0, adultCharsRemaining - 1);
      if (adultCharsRemaining === 0 && waitingSecondaryForAdultChars) {
        waitingSecondaryForAdultChars = false;
        kickOffEnvironmentAssets();
        ensureOfficeAssetsQueued();
      }
      scheduleAssetProgress();
    };
    onStudentCharSettled = () => {
      studentCharsDone += 1;
      studentCharsRemaining = Math.max(0, studentCharsRemaining - 1);
      if (studentCharsRemaining === 0 && waitingSecondaryForStudentChars) {
        waitingSecondaryForStudentChars = false;
        kickOffEnvironmentAssets();
        ensureSchoolAssetsQueued();
      }
      scheduleAssetProgress();
    };

    const setBuildingHierarchyVisible = (showBuilding: boolean, cullRankVal = 0) => {
      if (!showBuilding) {
        office.floor5Group.visible = false;
        annexRooms.floor5.group.visible = false;
        floor4.floor4Group.visible = false;
        annexRooms.floor4.group.visible = false;
        floor3.floor3Group.visible = false;
        annexRooms.floor3.group.visible = false;
        floor2.floor2Group.visible = false;
        annexRooms.floor2.group.visible = false;
        floor1.floor1Group.visible = false;
        annexRooms.floor1.group.visible = false;
        office.stairW54.group.visible = false;
        floor4.stairE43.group.visible = false;
        floor3.stairW32.group.visible = false;
        floor2.stairE21.group.visible = false;
        school.schoolGroup.visible = true;
      } else {
        school.schoolGroup.visible = false;
        office.stairW54.group.visible = true;
        floor4.stairE43.group.visible = true;
        floor3.stairW32.group.visible = true;
        floor2.stairE21.group.visible = true;
        const showF5 = Math.abs(FLOOR_RANK.floor5 - cullRankVal) <= 1;
        const showF4 = Math.abs(FLOOR_RANK.floor4 - cullRankVal) <= 1;
        const showF3 = Math.abs(FLOOR_RANK.floor3 - cullRankVal) <= 1;
        const showF2 = Math.abs(FLOOR_RANK.floor2 - cullRankVal) <= 1;
        const showF1 = Math.abs(FLOOR_RANK.floor1 - cullRankVal) <= 1;
        office.floor5Group.visible = showF5;
        annexRooms.floor5.group.visible = showF5;
        floor4.floor4Group.visible = showF4;
        annexRooms.floor4.group.visible = showF4;
        floor3.floor3Group.visible = showF3;
        annexRooms.floor3.group.visible = showF3;
        floor2.floor2Group.visible = showF2;
        annexRooms.floor2.group.visible = showF2;
        floor1.floor1Group.visible = showF1;
        annexRooms.floor1.group.visible = showF1;
      }
    };

    const resetSimulation = () => {
      const scenId = scenarioIdRef.current;
      const cfg = getScenarioConfig(scenId);
      const activeChallenge = challengeModeRef.current;
      isStudentSession = activeChallenge === 'student';
      const gradeCfg = getStudentGradeConfig(studentGradeRef.current);

      const randomFloorPool: FloorId[] = ['floor5', 'floor4', 'floor3', 'floor2'];
      const startFloor: FloorId = isStudentSession
        ? 'floor1'
        : startFloorOverrideRef.current ??
          (activeChallenge === 'random_start'
            ? randomFloorPool[Math.floor(Math.random() * randomFloorPool.length)]
            : cfg.startFloor);

      activeFloor = startFloor;
      cullFloor = startFloor;
      lastCullRank = -1;
      highestFloorReached = startFloor;
      visitedFloors = new Set<FloorId>([startFloor]);
      quizzedFloors = new Set<FloorId>();
      quizCorrect = 0;
      quizTotal = 0;
      roleBonus = 0;
      timeRemaining = getChallengeModeConfig(activeChallenge).timeLimitSec ?? null;

      keys.clear();
      groundY = FLOOR_ELEVATION[startFloor];
      jumpOffsetY = 0;
      playerVy = 0;
      onGround = true;
      eyeHeight = EYE_STAND;
      bobPhase = 0;
      footstepAccum = 0;

      elapsed = 0;
      workActive = !isStudentSession && startFloor === 'floor5';
      workElapsed = 0;
      workTasks = [false, false, false];
      workPreTremorFired = false;
      health = 100;
      focus = 100;
      minFocus = 100;
      focusBonusAwarded = false;
      prolog = {
        inspectedDesk: !isStudentSession && startFloor !== 'floor5',
        inspectedWindow: !isStudentSession && startFloor !== 'floor5',
        inspectedDoor: !isStudentSession && startFloor !== 'floor5',
      };
      damageTaken = 0;
      hitsTaken = 0;
      peakMagnitude = 0;
      distanceTraveled = 0;
      splitTimes = [];
      routePoints = [];
      routeMistakes = [];
      bypassedBuildingDetours.clear();
      coveredHazardTime = 0;
      totalHazardTime = 0;
      holdCoverTime = 0;
      aftershockProtectTime = 0;
      exitedDuringPeak = false;
      elevatorTriggered = false;
      elevatorWarningTimer = 0;
      elevatorSparkTimer = 0;
      elevatorDingTimer = 3.2;
      const magDiff = getMagnitudeTaskDifficulty(targetMagnitudeRef.current);
      doorBreached = isStudentSession
        ? !magDiff.schoolDoorJammed
        : startFloor !== 'floor5';
      doorBreachProgress = doorBreached ? 1 : 0;
      doorCreakTimer = 0;
      doorDustTimer = 0;
      doorOpenAngle = doorBreached ? -Math.PI * 0.68 : 0;
      crouchToggle = false;
      interactLockedUntilRelease = false;
      lastInteractNodeId = null;
      camModeBlend = cameraModeRef.current === 'first' ? 0 : 1;
      camLookSnapped = true;
      camSnapped = true;
      hapticCooldown = 0;
      pWaveHapticFired = !isStudentSession && startFloor !== 'floor5';
      sWaveHapticFired = !isStudentSession && startFloor !== 'floor5';
      velSlideX = 0;
      velSlideZ = 0;
      glassTickTimer = 0;
      steamBlur = 0;
      smokeLevel = 0;
      steamDmgTimer = 0;
      fireDmgTimer = 0;
      lobbyShockTimer = 0;
      wireTickTimer = 0;
      facadeTickTimer = 0;
      electricFlash = 0;
      creakTimer = 1.8;
      smokeMistakeTimer = 0;
      dropCoverRecorded = false;
      bookshelfSecured = false;
      hazardsSpotted = 0;
      hazardsSpotTotal = !isStudentSession && startFloor !== 'floor5' ? 0 : 3;
      timelineEvents = [];
      corridorAftershockTriggered = false;
      floor4AftershockTriggered = false;
      floor2AftershockTriggered = false;
      corridorAftershockTimer = 0;
      corridorAftershockWarnTimer = 0;
      aftershockWarnWasActive = false;
      aftershockWarnAudioCooldown = 0;
      sprayTickTimer = 0;
      valveSpinAngle = 0;
      mainDoorAngle = 0;
      trauma = 0;
      damageFlash = 0;
      medkitHealedAt = 0;
      medkitStepPlayed.clear();
      actionPulseTimer = 0;
      actionPulseDur = 0.6;
      actionPulsePose = 'use_medkit';
      debrisSpawnTimer = 0.8;
      crackTimer = 2.0;
      dangerTickTimer = 0;
      ended = false;
      hudEmitTimer = 1;
      zoneLesson = null;
      zoneLessonTimer = 0;
      camPullDist = 2.95;

      // Generate fresh per-run randomized task/prop slots and NPC spawns (never repeating previous run)
      activeRunLayout = generateRunLayout(undefined, activeRunLayout);
      structuralStress = 0;
      buildingCracks.reset();
      schoolCracks.reset();
      rebuildBuildingDynamicEvents(
        activeRunLayout.seed,
        activeRunLayout.microEvents.schoolBarricadeX,
      );
      office.applyTaskLayout(activeRunLayout.buildingTasks);
      floor4.applyTaskLayout(activeRunLayout.buildingTasks);
      floor3.applyTaskLayout(activeRunLayout.buildingTasks);
      floor2.applyTaskLayout(activeRunLayout.buildingTasks);
      floor1.applyTaskLayout(activeRunLayout.buildingTasks);
      school.applyTaskLayout(activeRunLayout.schoolTasks);
      schoolObjectivePositions.uksBagLabel = activeRunLayout.schoolTasks.uksBag.label;

      if (isStudentSession) {
        ensureStudentCharsLoaded();
        if (!waitingSecondaryForStudentChars) {
          kickOffEnvironmentAssets();
          ensureSchoolAssetsQueued();
        }
        flags = {
          evacuationOpen: false,
          gasValveClosed: true,
          powerF5Off: !magDiff.schoolPowerTaskActive,
          liftLockF5: true,
          breakerF4Off: true,
          upsF4Off: true,
          alarmF4Pulled: false,
          stoveF3Off: true,
          valveF3Closed: true,
          spillMarkF3: true,
          hasExtinguisher: true,
          fireExtinguished: true,
          mcbShutOff: true,
          doorLatchF2Opened: true,
          doorReleased: true,
          hasGoBag: false,
          mainDoorOpened: false,
          wireBarrierF1: true,
        };
        interactables = createSchoolInteractables();
        for (const node of interactables) {
          if (node.holdDuration > 0.35) {
            node.holdDuration = Math.max(
              0.45,
              Number((node.holdDuration * magDiff.holdDurationScale).toFixed(2)),
            );
          }
          if (node.id === 'door-breach-f5' && !magDiff.schoolDoorJammed) {
            node.status = 'completed';
          }
          if (node.id === 'power-panel-school' && !magDiff.schoolPowerTaskActive) {
            node.status = 'completed';
          }
        }
        playerX = school.spawnPos.x;
        playerZ = school.spawnPos.z;
        yaw = school.spawnPos.yaw;
        pitch = -0.04;
      } else {
        ensureAdultCharsLoaded();
        if (!waitingSecondaryForAdultChars) {
          kickOffEnvironmentAssets();
          ensureOfficeAssetsQueued();
        }
        flags = {
          evacuationOpen: startFloor !== 'floor5',
          gasValveClosed: startFloor !== 'floor5',
          powerF5Off: startFloor !== 'floor5',
          liftLockF5: startFloor !== 'floor5' || !magDiff.buildingLiftLockActive,
          breakerF4Off: FLOOR_RANK[startFloor] > FLOOR_RANK.floor4,
          upsF4Off: FLOOR_RANK[startFloor] > FLOOR_RANK.floor4 || !magDiff.buildingUpsTaskActive,
          alarmF4Pulled: FLOOR_RANK[startFloor] > FLOOR_RANK.floor4,
          stoveF3Off: FLOOR_RANK[startFloor] > FLOOR_RANK.floor3,
          valveF3Closed: FLOOR_RANK[startFloor] > FLOOR_RANK.floor3,
          spillMarkF3: FLOOR_RANK[startFloor] > FLOOR_RANK.floor3 || !magDiff.buildingSpillMarkActive,
          hasExtinguisher: startFloor === 'floor1',
          fireExtinguished: startFloor === 'floor1',
          mcbShutOff: startFloor === 'floor1',
          doorLatchF2Opened: startFloor === 'floor1' || !magDiff.buildingDoorLatchActive,
          doorReleased: false,
          hasGoBag: false,
          mainDoorOpened: false,
          wireBarrierF1: !magDiff.buildingWireBarrierActive,
        };

        interactables = createInteractables(scenId, startFloor);
        for (const node of interactables) {
          if (node.holdDuration > 0.35) {
            node.holdDuration = Math.max(
              0.45,
              Number((node.holdDuration * magDiff.holdDurationScale).toFixed(2)),
            );
          }
          if (node.type === 'lift_lock_f5' && !magDiff.buildingLiftLockActive) node.status = 'completed';
          if (node.type === 'ups_f4' && !magDiff.buildingUpsTaskActive) node.status = 'completed';
          if (node.type === 'spill_mark_f3' && !magDiff.buildingSpillMarkActive) node.status = 'completed';
          if (node.type === 'door_latch_f2' && !magDiff.buildingDoorLatchActive) node.status = 'completed';
          if (node.type === 'wire_barrier_f1' && !magDiff.buildingWireBarrierActive) node.status = 'completed';
        }

        if (startFloor === 'floor5') {
          if (workActive) {
            playerX = -1.52;
            playerZ = 0.82;
            yaw = 0.04;
            pitch = -0.02;
          } else {
            playerX = SPAWN_POS.x;
            playerZ = SPAWN_POS.z;
            yaw = SPAWN_YAW;
            pitch = SPAWN_PITCH;
          }
        } else if (startFloor === 'floor4') {
          playerX = floor4.spawnPos.x;
          playerZ = floor4.spawnPos.z;
          yaw = floor4.spawnPos.yaw;
          pitch = -0.04;
        } else if (startFloor === 'floor3') {
          playerX = floor3.spawnPos.x;
          playerZ = floor3.spawnPos.z;
          yaw = floor3.spawnPos.yaw;
          pitch = -0.04;
        } else if (startFloor === 'floor2') {
          playerX = floor2.spawnPos.x;
          playerZ = floor2.spawnPos.z;
          yaw = floor2.spawnPos.yaw;
          pitch = -0.04;
        } else {
          playerX = floor1.spawnPos.x;
          playerZ = floor1.spawnPos.z;
          yaw = floor1.spawnPos.yaw;
          pitch = -0.04;
        }
      }
      charYaw = yaw;
      visualGroundY = groundY;
      playerTrail = [{ x: playerX, y: groundY, z: playerZ }];

      // Configure NPCs with distinct roles based on scenario & starting floor
      const makeNpc = (
        id: string,
        name: string,
        floor: FloorId,
        x: number,
        z: number,
        yawVal: number,
        slot: number,
        role: NpcRole,
        roleLabel: string,
        roleSpeedMult: number,
        broughtAlong = false,
      ): NpcCompanion => ({
        id,
        name,
        floor: broughtAlong ? startFloor : floor,
        x: broughtAlong ? playerX + (slot % 2 === 0 ? -0.45 : 0.45) : x,
        y: FLOOR_ELEVATION[broughtAlong ? startFloor : floor],
        z: broughtAlong ? playerZ + 0.55 + Math.floor(slot / 2) * 0.45 : z,
        yaw: yawVal,
        hp: role === 'injured' || role === 'technician' ? 76 : 100,
        status: broughtAlong ? 'following' : 'trapped',
        isProtecting: false,
        followSlotIndex: slot,
        trailCursor: 0,
        role,
        roleLabel,
        roleSpeedMult,
      });

      if (isStudentSession) {
        const sN = activeRunLayout.schoolNpcs;
        npcs = [
          makeNpc('npc-1', 'Dimas', 'floor1', sN['npc-1'].x, sN['npc-1'].z, sN['npc-1'].yaw, 0, 'worker', sN['npc-1'].areaLabel ?? 'Kelas 1', 1.04),
          makeNpc('npc-2', 'Siti', 'floor1', sN['npc-2'].x, sN['npc-2'].z, sN['npc-2'].yaw, 1, 'support', sN['npc-2'].areaLabel ?? 'Kelas 3', 1.02),
          makeNpc('npc-3', 'Budi', 'floor1', sN['npc-3'].x, sN['npc-3'].z, sN['npc-3'].yaw, 2, 'worker', sN['npc-3'].areaLabel ?? 'Kelas 4', 1.0),
          makeNpc('npc-4', 'Ayu', 'floor1', sN['npc-4'].x, sN['npc-4'].z, sN['npc-4'].yaw, 3, 'support', sN['npc-4'].areaLabel ?? 'Kelas 6 · UKS', 1.02),
          makeNpc('npc-5', 'Raka', 'floor1', sN['npc-5'].x, sN['npc-5'].z, sN['npc-5'].yaw, 4, 'worker', sN['npc-5'].areaLabel ?? 'Kelas 7', 1.04),
          makeNpc('npc-6', 'Putri', 'floor1', sN['npc-6'].x, sN['npc-6'].z, sN['npc-6'].yaw, 5, 'support', sN['npc-6'].areaLabel ?? 'Kelas 2', 1.02),
        ];
      } else if (scenId === 'chapter1') {
        const bN = activeRunLayout.buildingNpcs;
        npcs = [
          makeNpc('npc-1', 'Rekan Kerja (Lt. 5)', 'floor5', bN['npc-1'].x, bN['npc-1'].z, bN['npc-1'].yaw, 0, 'worker', 'Sigap', 1.06),
          makeNpc('npc-7', 'Manajer (R. Rapat Timur)', 'floor5', annexRooms.floor5.npcSpawn.x, annexRooms.floor5.npcSpawn.z, annexRooms.floor5.npcSpawn.yaw, 1, 'support', 'Koordinator', 1.0),
          makeNpc('npc-2', 'Teknisi Server IT', 'floor4', bN['npc-2'].x, bN['npc-2'].z, bN['npc-2'].yaw, 2, 'panicked', 'Panik', 0.94),
          makeNpc('npc-8', 'Analis NOC (Lt. 4)', 'floor4', annexRooms.floor4.npcSpawn.x, annexRooms.floor4.npcSpawn.z, annexRooms.floor4.npcSpawn.yaw, 3, 'technician', 'Sigap', 1.02),
        ];
      } else if (scenId === 'chapter2') {
        const bN = activeRunLayout.buildingNpcs;
        npcs = [
          makeNpc('npc-3', 'Staf Klinik', 'floor3', bN['npc-3'].x, bN['npc-3'].z, bN['npc-3'].yaw, 0, 'injured', 'Cedera Ringan', 0.84),
          makeNpc('npc-9', 'Pasien (R. Rawat)', 'floor3', annexRooms.floor3.npcSpawn.x, annexRooms.floor3.npcSpawn.z, annexRooms.floor3.npcSpawn.yaw, 1, 'senior', 'Pendampingan', 0.8),
          makeNpc('npc-4', 'Petugas Arsip', 'floor2', bN['npc-4'].x, bN['npc-4'].z, bN['npc-4'].yaw, 2, 'support', 'Koordinator', 1.02),
          makeNpc('npc-6', 'Teknisi Fasilitas', 'floor2', bN['npc-6'].x, bN['npc-6'].z, bN['npc-6'].yaw, 3, 'technician', 'Perlu P3K', 0.86),
          makeNpc('npc-10', 'Staf Dokumentasi', 'floor2', annexRooms.floor2.npcSpawn.x, annexRooms.floor2.npcSpawn.z, annexRooms.floor2.npcSpawn.yaw, 4, 'worker', 'Sigap', 1.0),
        ];
      } else if (scenId === 'chapter3') {
        const bN = activeRunLayout.buildingNpcs;
        npcs = [
          makeNpc('npc-5', 'Pengunjung Lobby', 'floor1', bN['npc-5'].x, bN['npc-5'].z, bN['npc-5'].yaw, 0, 'senior', 'Pendampingan', 0.8),
          makeNpc('npc-11', 'Tamu (R. Tunggu)', 'floor1', annexRooms.floor1.npcSpawn.x, annexRooms.floor1.npcSpawn.z, annexRooms.floor1.npcSpawn.yaw, 1, 'panicked', 'Panik', 0.94),
        ];
      } else {
        const bN = activeRunLayout.buildingNpcs;
        npcs = [
          makeNpc('npc-1', 'Rekan Kerja (Lt. 5)', 'floor5', bN['npc-1'].x, bN['npc-1'].z, bN['npc-1'].yaw, 0, 'worker', 'Sigap', 1.06, FLOOR_RANK[startFloor] > FLOOR_RANK.floor5),
          makeNpc('npc-7', 'Manajer (R. Rapat Timur)', 'floor5', annexRooms.floor5.npcSpawn.x, annexRooms.floor5.npcSpawn.z, annexRooms.floor5.npcSpawn.yaw, 1, 'support', 'Koordinator', 1.0, FLOOR_RANK[startFloor] > FLOOR_RANK.floor5),
          makeNpc('npc-2', 'Teknisi Server IT', 'floor4', bN['npc-2'].x, bN['npc-2'].z, bN['npc-2'].yaw, 2, 'panicked', 'Panik', 0.94, FLOOR_RANK[startFloor] > FLOOR_RANK.floor4),
          makeNpc('npc-8', 'Analis NOC (Lt. 4)', 'floor4', annexRooms.floor4.npcSpawn.x, annexRooms.floor4.npcSpawn.z, annexRooms.floor4.npcSpawn.yaw, 3, 'technician', 'Sigap', 1.02, FLOOR_RANK[startFloor] > FLOOR_RANK.floor4),
          makeNpc('npc-3', 'Staf Klinik', 'floor3', bN['npc-3'].x, bN['npc-3'].z, bN['npc-3'].yaw, 4, 'injured', 'Cedera Ringan', 0.84, FLOOR_RANK[startFloor] > FLOOR_RANK.floor3),
          makeNpc('npc-9', 'Pasien (R. Rawat)', 'floor3', annexRooms.floor3.npcSpawn.x, annexRooms.floor3.npcSpawn.z, annexRooms.floor3.npcSpawn.yaw, 5, 'senior', 'Pendampingan', 0.8, FLOOR_RANK[startFloor] > FLOOR_RANK.floor3),
          makeNpc('npc-4', 'Petugas Arsip', 'floor2', bN['npc-4'].x, bN['npc-4'].z, bN['npc-4'].yaw, 6, 'support', 'Koordinator', 1.02, FLOOR_RANK[startFloor] > FLOOR_RANK.floor2),
          makeNpc('npc-6', 'Teknisi Fasilitas', 'floor2', bN['npc-6'].x, bN['npc-6'].z, bN['npc-6'].yaw, 7, 'technician', 'Perlu P3K', 0.86, FLOOR_RANK[startFloor] > FLOOR_RANK.floor2),
          makeNpc('npc-10', 'Staf Dokumentasi', 'floor2', annexRooms.floor2.npcSpawn.x, annexRooms.floor2.npcSpawn.z, annexRooms.floor2.npcSpawn.yaw, 8, 'worker', 'Sigap', 1.0, FLOOR_RANK[startFloor] > FLOOR_RANK.floor2),
          makeNpc('npc-5', 'Pengunjung Lobby', 'floor1', bN['npc-5'].x, bN['npc-5'].z, bN['npc-5'].yaw, 9, 'senior', 'Pendampingan', 0.8, false),
          makeNpc('npc-11', 'Tamu (R. Tunggu)', 'floor1', annexRooms.floor1.npcSpawn.x, annexRooms.floor1.npcSpawn.z, annexRooms.floor1.npcSpawn.yaw, 10, 'panicked', 'Panik', 0.94, false),
        ];
      }

      // Sync NPC rescue interactable positions & dynamic classroom labels strictly to activeRunLayout
      for (const node of interactables) {
        if (node.type === 'npc_rescue' && node.npcId) {
          const matchedNpc = npcs.find((n) => n.id === node.npcId);
          if (matchedNpc) {
            node.x = matchedNpc.x;
            node.z = matchedNpc.z;
            if (isStudentSession && matchedNpc.roleLabel) {
              node.label = `Ajak ${matchedNpc.name} (${matchedNpc.roleLabel})`;
              node.hint = `Ajak ${matchedNpc.name} di ${matchedNpc.roleLabel} ikut ke Titik Kumpul`;
            }
          }
        } else if (isStudentSession && node.id === 'uks-bag-school') {
          const uksRoom = activeRunLayout.schoolTasks.uksBag.label;
          node.label = `Ambil Tas P3K (${uksRoom})`;
          node.hint = `Bawa perlengkapan P3K dari ${uksRoom}`;
        }
      }

      if (import.meta.env.DEV) {
        (window as unknown as Record<string, unknown>).__SGK_LAYOUT__ = {
          seed: activeRunLayout.seed,
          mode: isStudentSession ? 'student' : 'building',
          tasks: isStudentSession ? activeRunLayout.schoolTasks : activeRunLayout.buildingTasks,
          npcs: npcs.map((n) => ({ id: n.id, name: n.name, floor: n.floor, x: n.x, z: n.z, roleLabel: n.roleLabel })),
        };
      }

      for (let i = 0; i < BREACH_DUST_COUNT; i++) {
        breachDustPos[i * 3 + 1] = -20;
        breachDustLife[i] = 0;
      }
      breachDustGeo.attributes.position.needsUpdate = true;

      character.reset();
      character.root.position.set(playerX, groundY, playerZ);
      character.root.rotation.y = charYaw;
      character.root.scale.setScalar(1);

      studentCharacter.reset();
      studentCharacter.root.position.set(playerX, groundY, playerZ);
      studentCharacter.root.rotation.y = charYaw;
      studentCharacter.root.scale.setScalar(gradeCfg.characterScale);
      if (isStudentSession) {
        character.setVisible(false);
      } else {
        studentCharacter.setVisible(false);
      }

      npcVisualStates.clear();
      for (const { rig, marker } of npcRigs.values()) {
        rig.reset();
        rig.setVisible(false);
        marker.visible = false;
      }
      for (const sRig of studentNpcRigs.values()) {
        sRig.reset();
        sRig.setVisible(false);
        sRig.root.scale.setScalar(gradeCfg.characterScale);
      }

      setBuildingHierarchyVisible(!isStudentSession, FLOOR_RANK[startFloor]);

      radio.reset();
      audio.updateSteamHiss(0);
      audio.updateEvacuationSiren(false);
      lightRubbleTimer = 1.6;
      npcPanicTimers.clear();
      npcPanicLevels.clear();
      npcPanicGlobalCooldown = 0;
      dynSteamValveHold = 0;
      dynSteamWarningCooldown = 0;
      dynGypsumBumpCooldown = 0;
      lastDynValveEventId = null;
      activeDynSteamEv = null;
      inDynGypsumCrawl = false;
      inDynSteamJet = false;
      pendingCalmNpcId = null;
      lastCalmActionAt = -999;
      calmQuickRequested = false;
      npcDialogueLastAt.clear();
      npcDialogueGlobalLastAt = -999;
      activeNpcBubble = null;

      // Reset School 1-story objects
      school.doorPivot.rotation.y = isStudentSession && doorBreached ? -Math.PI * 0.68 : 0;
      school.powerHandle.rotation.x = isStudentSession && flags.powerF5Off ? -0.9 : 0;
      school.powerLedMat.color.setHex(isStudentSession && flags.powerF5Off ? 0x16a34a : 0xd92d20);
      school.powerLedMat.emissive.setHex(isStudentSession && flags.powerF5Off ? 0x16a34a : 0xd92d20);
      school.alarmHandle.rotation.z = 0;
      school.alarmLedMat.color.setHex(0xf5a623);
      school.alarmLedMat.emissive.setHex(0xf5a623);
      school.uksBagGroup.visible = true;
      school.mainExitLeftPivot.rotation.y = 0;
      school.mainExitRightPivot.rotation.y = 0;
      const resetPreset = getMagnitudePreset(targetMagnitudeRef.current);
      activeRunVariant = generateRunVariation(runVariantCounter++, targetMagnitudeRef.current);
      activeRunVariant.schoolBarricadeX = activeRunLayout.microEvents.schoolBarricadeX;
      activeRunVariant.schoolGlassSide = activeRunLayout.microEvents.schoolGlassSide;
      arcBurstTimer = activeRunVariant.arcIntervalSec;
      school.applyRunVariant(activeRunVariant);
      floor4.variantRubbleGroup.visible = magDiff.corridorRubbleActive;
      floor3.variantRubbleGroup.visible = magDiff.corridorRubbleActive;
      floor2.variantRubbleGroup.visible = magDiff.corridorRubbleActive;
      floor1.variantRubbleGroup.visible = magDiff.corridorRubbleActive;
      floor4.variantRubbleGroup.position.z = activeRunVariant.buildingRubbleZ;
      floor3.variantRubbleGroup.position.z = Math.max(4.8, activeRunVariant.buildingRubbleZ - 0.3);
      floor2.variantRubbleGroup.position.z = Math.max(4.8, activeRunVariant.buildingRubbleZ - 0.6);
      floor1.variantRubbleGroup.position.z = activeRunVariant.buildingRubbleZ;
      for (const ct of [
        ...school.ceilingTiles,
        ...floor4.ceilingTiles,
        ...floor3.ceilingTiles,
        ...floor2.ceilingTiles,
        ...floor1.ceilingTiles,
      ]) {
        ct.mesh.position.y = ct.homeY;
        ct.mesh.rotation.set(0, 0, 0);
        ct.fallen = false;
        ct.velY = 0;
      }
      school.damageLayer.reset();
      prevActiveWallTier = 0;
      prevActiveGlassTier = 0;
      plasterDustPoints.visible = false;
      plasterDustMat.opacity = 0;
      radio.setMagnitudeSeverity(targetMagnitudeRef.current);
      for (const lamp of school.swayingLamps) {
        lamp.angleX = 0;
        lamp.angleZ = 0;
        lamp.velX = 0;
        lamp.velZ = 0;
        lamp.pivot.rotation.set(0, 0, 0);
      }
      for (const board of school.tiltingWalls) {
        board.rotation.z = 0;
      }
      school.yardLampPivot.rotation.set(0, 0, 0);
      for (const sp of school.dynamicProps) {
        sp.mesh.position.copy(sp.homePos);
        sp.mesh.rotation.copy(sp.homeRot);
        sp.velX = 0;
        sp.velY = 0;
        sp.velZ = 0;
        sp.angVelX = 0;
        sp.angVelZ = 0;
        sp.thrown = false;
        sp.settled = false;
      }
      for (const ms of school.medkitStations) {
        ms.group.visible = isStudentSession && ms.minMedkitCount <= resetPreset.medkitCount;
      }

      // Reset Floor 5 objects
      office.officeDoorPivot.rotation.y = doorOpenAngle;
      office.doorFrameGroup.rotation.z = 0;
      office.clockGroup.rotation.z = 0;
      office.wallCracksGroup.visible = false;
      office.officeWindowShards.visible = false;
      office.damageLayer.reset();
      for (const ms of office.medkitStations) {
        ms.group.visible = !isStudentSession && startFloor === 'floor5' && ms.minMedkitCount <= resetPreset.medkitCount;
      }
      for (const dp of office.dynamicProps) {
        dp.mesh.position.copy(dp.homePos);
        dp.mesh.rotation.copy(dp.homeRot);
        dp.velX = 0;
        dp.velY = 0;
        dp.velZ = 0;
        dp.angVelX = 0;
        dp.angVelZ = 0;
        dp.thrown = false;
        dp.settled = false;
      }
      office.valveWheel.rotation.z = 0;
      office.powerPanelHandle.rotation.x = 0;
      office.powerPanelLedMat.color.setHex(0xd92d20);
      office.powerPanelLedMat.emissive.setHex(0xd92d20);
      office.liftLockHandle.rotation.set(0, 0, 0);
      office.liftLockLedMat.color.setHex(0xd92d20);
      office.liftLockLedMat.emissive.setHex(0xd92d20);
      office.steamEmitter.points.visible = !isStudentSession && startFloor === 'floor5';
      for (const p of office.movableProps) {
        p.mesh.position.copy(p.homePos);
        p.mesh.rotation.copy(p.homeRot);
        p.velX = 0;
        p.velZ = 0;
        p.tiltX = 0;
        p.tiltZ = 0;
        p.fallen = false;
      }
      for (const t of office.ceilingTiles) {
        t.mesh.position.y = t.homeY;
        t.mesh.rotation.set(0, 0, 0);
        t.fallen = false;
        t.velY = 0;
      }
      for (const f of office.pendants) {
        f.angleX = 0;
        f.angleZ = 0;
        f.velX = 0;
        f.velZ = 0;
        f.pivot.rotation.set(0, 0, 0);
      }
      office.bookshelfGroup.rotation.z = office.bookshelfHomeRotZ;
      office.framedArt.rotation.z = 0;
      office.windowCrackMesh.visible = false;
      office.elevatorDoorLeft.position.z = 5.8 - 0.4;
      office.elevatorDoorRight.position.z = 5.8 + 0.4;
      (office.elevatorSparkEmitter.points.material as THREE.PointsMaterial).opacity = 0;
      office.mainLight.position.set(
        isStudentSession ? school.spawnPos.x : 0,
        FLOOR_ELEVATION[startFloor] + 2.75,
        isStudentSession ? school.spawnPos.z : startFloor === 'floor5' ? 0.4 : 2.2,
      );
      office.mainLight.intensity = 16;
      office.emergencyLight.position.set(2.05, FLOOR_ELEVATION[startFloor] + 2.75, startFloor === 'floor5' ? 3.05 : 5.2);
      office.emergencyLight.intensity = 0;
      office.emergencyGlowMat.emissiveIntensity = 0.12;
      office.deskLampBulbMat.emissiveIntensity = 2.2;

      // Reset Floor 4 objects
      floor4.breakerHandle.rotation.x = 0;
      floor4.breakerLedMat.color.setHex(0xd92d20);
      floor4.breakerLedMat.emissive.setHex(0xd92d20);
      floor4.breakerSparkEmitter.points.visible = !isStudentSession && FLOOR_RANK[startFloor] <= FLOOR_RANK.floor4;
      floor4.upsHandle.rotation.z = 0;
      floor4.upsLedMat.color.setHex(0xd92d20);
      floor4.upsLedMat.emissive.setHex(0xd92d20);
      floor4.alarmHandle.rotation.z = 0;
      floor4.alarmLedMat.color.setHex(0xf5a623);
      floor4.alarmLedMat.emissive.setHex(0xf5a623);
      for (const ms of floor4.medkitStations) {
        ms.group.visible = !isStudentSession && FLOOR_RANK[startFloor] <= FLOOR_RANK.floor4 && ms.minMedkitCount <= resetPreset.medkitCount;
      }
      floor4.damageLayer.reset();

      // Reset Floor 3 objects
      floor3.stoveFlameGroup.visible = !isStudentSession && FLOOR_RANK[startFloor] <= FLOOR_RANK.floor3;
      floor3.stoveFireLight.intensity = !isStudentSession && FLOOR_RANK[startFloor] <= FLOOR_RANK.floor3 ? 2.8 : 0;
      floor3.stoveLedMat.color.setHex(0xd92d20);
      floor3.stoveLedMat.emissive.setHex(0xd92d20);
      floor3.valveWheel.rotation.z = 0;
      floor3.steamEmitter.points.visible = !isStudentSession && FLOOR_RANK[startFloor] <= FLOOR_RANK.floor3;
      floor3.spillMarkGroup.visible = false;
      floor3.spillGuideRing.visible = !isStudentSession && FLOOR_RANK[startFloor] <= FLOOR_RANK.floor3;
      for (const ms of floor3.medkitStations) {
        ms.group.visible = !isStudentSession && FLOOR_RANK[startFloor] <= FLOOR_RANK.floor3 && ms.minMedkitCount <= resetPreset.medkitCount;
      }
      floor3.damageLayer.reset();

      // Reset Floor 2 objects
      floor2.extinguisherMeshGroup.visible = !isStudentSession && FLOOR_RANK[startFloor] <= FLOOR_RANK.floor2;
      floor2.fireGroup.visible = !isStudentSession && FLOOR_RANK[startFloor] <= FLOOR_RANK.floor2;
      floor2.fireLight.intensity = !isStudentSession && FLOOR_RANK[startFloor] <= FLOOR_RANK.floor2 ? 5.2 : 0;
      floor2.mcbHandle.rotation.x = 0;
      floor2.mcbLedMat.color.setHex(0xd92d20);
      floor2.mcbLedMat.emissive.setHex(0xd92d20);
      floor2.latchHandle.rotation.z = 0;
      floor2.latchLedMat.color.setHex(0xd92d20);
      floor2.latchLedMat.emissive.setHex(0xd92d20);
      floor2.lobbySparkLight.intensity = !isStudentSession && FLOOR_RANK[startFloor] <= FLOOR_RANK.floor2 ? 5.0 : 0;
      (floor2.lobbySparkEmitter.points.material as THREE.PointsMaterial).opacity =
        !isStudentSession && FLOOR_RANK[startFloor] <= FLOOR_RANK.floor2 ? 0.9 : 0;
      for (const ms of floor2.medkitStations) {
        ms.group.visible = !isStudentSession && FLOOR_RANK[startFloor] <= FLOOR_RANK.floor2 && ms.minMedkitCount <= resetPreset.medkitCount;
      }
      floor2.damageLayer.reset();

      // Reset Floor 1 objects
      floor1.doorReleaseLever.rotation.z = -0.25;
      floor1.doorReleaseLedMat.color.setHex(0xd92d20);
      floor1.doorReleaseLedMat.emissive.setHex(0xd92d20);
      floor1.goBagGroup.visible = true;
      floor1.mainExitLeftPivot.rotation.y = 0;
      floor1.mainExitRightPivot.rotation.y = 0;
      for (const ms of floor1.medkitStations) {
        ms.group.visible = !isStudentSession && ms.minMedkitCount <= resetPreset.medkitCount;
      }
      floor1.damageLayer.reset();
      floor1.wireBarrierGroup.visible = false;
      floor1.wireBarrierGuideRing.visible = true;

      for (const d of debrisPool) {
        d.active = false;
        d.mesh.visible = false;
        d.ring.visible = false;
      }

      fog.density = isStudentSession ? 0.012 : 0.024;
      fog.color.setHex(isStudentSession ? 0x1e2c3e : 0x161d28);
      hemiLight.intensity = isStudentSession ? 0.88 : 0.62;
      if (healthBarRef.current) healthBarRef.current.style.transform = 'scaleX(1)';
      if (damageVignetteRef.current) damageVignetteRef.current.style.opacity = '0';

      if (modeRef.current === 'playing' && !briefingPausedRef.current) {
        if (isStudentSession) {
          radio.broadcast(RADIO_MESSAGES.schoolStart, 'info', 'chime', 7000);
        } else if (startFloor === 'floor3') {
          radio.broadcast(RADIO_MESSAGES.floor3Entry, 'info', 'chime', 7000);
        } else if (startFloor === 'floor1') {
          radio.broadcast(RADIO_MESSAGES.floor1Entry, 'info', 'chime', 7000);
        }
      }
    };

    resetSimulation();
    resetFnRef.current = resetSimulation;

    const standUpFromDesk = (jumpToPWave: boolean) => {
      if (!workActive) return;
      workActive = false;
      playerX = -0.35;
      playerZ = 0.72;
      groundY = FLOOR_ELEVATION.floor5;
      visualGroundY = groundY;
      yaw = 0.42;
      pitch = -0.05;
      charYaw = yaw;
      camSnapped = true;
      eyeHeight = EYE_STAND;
      character.reset();
      character.root.position.set(playerX, groundY, playerZ);
      character.root.rotation.y = charYaw;
      playerTrail = [{ x: playerX, y: groundY, z: playerZ }];
      elapsed = jumpToPWave ? 45.0 : 0;
      if (!jumpToPWave) {
        workPreTremorFired = false;
        pWaveHapticFired = false;
        sWaveHapticFired = false;
        flags.evacuationOpen = false;
        trauma = 0;
        damageFlash = 0;
      }
      hudEmitTimer = 1;
      audio.init();
      radio.unlock();
      audio.playDoorCreak();
    };

    workControlRef.current = {
      completeTask: (index: 0 | 1 | 2) => {
        if (!workActive || ended) return;
        if (!workTasks[index]) {
          workTasks[index] = true;
          if (index === 0) prolog.inspectedDesk = true;
          else if (index === 1) prolog.inspectedDoor = true;
          else if (index === 2) prolog.inspectedWindow = true;
          addFocus(2);
          if (workTasks[0] && workTasks[1] && workTasks[2] && !focusBonusAwarded) {
            focusBonusAwarded = true;
            addFocus(4);
          }
          audio.init();
          radio.unlock();
          audio.playNpcRescueChime();
          // Nudge session forward gently so interactive checks feel responsive
          if (workElapsed < WORK_SESSION_DURATION - 11) {
            workElapsed = Math.min(WORK_SESSION_DURATION - 11, workElapsed + 4.5);
          }
          hudEmitTimer = 1;
        }
      },
      skipWork: () => {
        if (!workActive || ended) return;
        standUpFromDesk(false);
      },
    };

    if (quizControlRef) {
      quizControlRef.current = {
        recordAnswer: (isCorrect: boolean) => {
          quizTotal += 1;
          if (isCorrect) {
            quizCorrect += 1;
            addFocus(5);
            audio.playNpcRescueChime();
          }
          hudEmitTimer = 1;
        },
      };
    }

    const getPlayerArea = (floor: FloorId, x: number, z: number): PlayerArea => {
      if (isStudentSession) {
        if (x < school.mainExitDoorLineX) return 'courtyard';
        if (Math.abs(z) <= 1.8) return 'corridor';
        return 'office';
      }
      if (floor === 'floor1') {
        return x < floor1.mainExitDoorLineX ? 'courtyard' : 'lobby';
      }
      if (x < -5.05 || x > 5.25) return 'stairwell';
      if (floor === 'floor2') {
        return z > 3.4 ? 'lobby' : 'archive';
      }
      if (floor === 'floor3' || floor === 'floor4') {
        return z > 3.8 ? 'corridor' : 'hall';
      }
      if (z > ROOM_HALF_D + 0.2) return 'corridor';
      return 'office';
    };

    const spawnDebris = (quakeIntensity: number, floor: FloorId, area: PlayerArea, allowFacade = false) => {
      if (area === 'courtyard' && !allowFacade) return;
      const slot = debrisPool.find((d) => !d.active);
      if (!slot) return;

      const elev = FLOOR_ELEVATION[floor];
      let sx = playerX + (Math.random() - 0.5) * 2.2;
      let sz = playerZ + (Math.random() - 0.5) * 2.2;
      let spawnRelY = ROOM_HEIGHT - 0.12;

      if (floor === 'floor5') {
        if (area === 'office') {
          sx = THREE.MathUtils.clamp(sx, -ROOM_HALF_W + 0.5, ROOM_HALF_W - 0.5);
          sz = THREE.MathUtils.clamp(sz, -ROOM_HALF_D + 0.5, ROOM_HALF_D - 0.5);
        } else {
          sx = THREE.MathUtils.clamp(sx, -4.6, 4.4);
          sz = THREE.MathUtils.clamp(sz, 4.2, 7.2);
        }
      } else if (floor === 'floor4' || floor === 'floor3') {
        sx = THREE.MathUtils.clamp(sx, -4.3, 4.5);
        sz = THREE.MathUtils.clamp(sz, -3.1, 7.8);
      } else if (floor === 'floor2') {
        sx = THREE.MathUtils.clamp(sx, -4.6, 4.8);
        sz = THREE.MathUtils.clamp(sz, -3.1, 7.6);
      } else {
        if (area === 'courtyard') {
          sx = THREE.MathUtils.clamp(sx, -6.2, -5.0);
          sz = THREE.MathUtils.clamp(sz, -3.5, 3.4);
          spawnRelY = 8.4;
        } else {
          sx = THREE.MathUtils.clamp(sx, -4.4, 4.6);
          sz = THREE.MathUtils.clamp(sz, -1.8, 7.6);
        }
      }

      slot.active = true;
      slot.telegraph = 0.78;
      slot.x = sx;
      slot.z = sz;
      slot.floorY = elev;
      slot.y = elev + spawnRelY;
      slot.vy = 0;
      slot.rotSpeedX = (Math.random() - 0.5) * 6;
      slot.rotSpeedZ = (Math.random() - 0.5) * 6;
      const preset = getMagnitudePreset(targetMagnitudeRef.current);
      const baseDmg = floor === 'floor5' && area === 'office' ? 14 + Math.round(quakeIntensity * 12) : 12;
      slot.damage = Math.max(4, Math.round(baseDmg * preset.damageScale));

      slot.mesh.position.set(sx, slot.y, sz);
      slot.mesh.visible = false;
      slot.ring.position.set(sx, elev + 0.028, sz);
      slot.ring.visible = true;
      (slot.ring.material as THREE.MeshBasicMaterial).opacity = 0.55;
      audio.playConcreteCrack();
    };

    const countHazards = (scenId: ScenarioId) => {
      const magDiff = getMagnitudeTaskDifficulty(targetMagnitudeRef.current);
      if (isStudentSession) {
        const powerActive = magDiff.schoolPowerTaskActive;
        return {
          cleared:
            (powerActive && flags.powerF5Off ? 1 : 0) +
            (flags.hasGoBag ? 1 : 0) +
            (flags.alarmF4Pulled ? 1 : 0),
          total: 2 + (powerActive ? 1 : 0),
        };
      }
      if (scenId === 'chapter1') {
        const liftActive = magDiff.buildingLiftLockActive;
        const upsActive = magDiff.buildingUpsTaskActive;
        return {
          cleared:
            (flags.gasValveClosed ? 1 : 0) +
            (flags.powerF5Off ? 1 : 0) +
            (liftActive && flags.liftLockF5 ? 1 : 0) +
            (flags.breakerF4Off ? 1 : 0) +
            (upsActive && flags.upsF4Off ? 1 : 0) +
            (flags.alarmF4Pulled ? 1 : 0),
          total: 4 + (liftActive ? 1 : 0) + (upsActive ? 1 : 0),
        };
      }
      if (scenId === 'chapter2') {
        const spillActive = magDiff.buildingSpillMarkActive;
        const latchActive = magDiff.buildingDoorLatchActive;
        return {
          cleared:
            (flags.stoveF3Off ? 1 : 0) +
            (flags.valveF3Closed ? 1 : 0) +
            (spillActive && flags.spillMarkF3 ? 1 : 0) +
            (flags.fireExtinguished ? 1 : 0) +
            (flags.mcbShutOff ? 1 : 0) +
            (latchActive && flags.doorLatchF2Opened ? 1 : 0),
          total: 4 + (spillActive ? 1 : 0) + (latchActive ? 1 : 0),
        };
      }
      if (scenId === 'chapter3') {
        const wireActive = magDiff.buildingWireBarrierActive;
        return {
          cleared:
            (flags.doorReleased ? 1 : 0) +
            (flags.hasGoBag ? 1 : 0) +
            (wireActive && flags.wireBarrierF1 ? 1 : 0),
          total: 2 + (wireActive ? 1 : 0),
        };
      }
      const liftActive = magDiff.buildingLiftLockActive;
      const upsActive = magDiff.buildingUpsTaskActive;
      const spillActive = magDiff.buildingSpillMarkActive;
      const latchActive = magDiff.buildingDoorLatchActive;
      const wireActive = magDiff.buildingWireBarrierActive;
      return {
        cleared:
          (flags.gasValveClosed ? 1 : 0) +
          (flags.powerF5Off ? 1 : 0) +
          (liftActive && flags.liftLockF5 ? 1 : 0) +
          (flags.breakerF4Off ? 1 : 0) +
          (upsActive && flags.upsF4Off ? 1 : 0) +
          (flags.alarmF4Pulled ? 1 : 0) +
          (flags.stoveF3Off ? 1 : 0) +
          (flags.valveF3Closed ? 1 : 0) +
          (spillActive && flags.spillMarkF3 ? 1 : 0) +
          (flags.fireExtinguished ? 1 : 0) +
          (flags.mcbShutOff ? 1 : 0) +
          (latchActive && flags.doorLatchF2Opened ? 1 : 0) +
          (flags.doorReleased ? 1 : 0) +
          (flags.hasGoBag ? 1 : 0) +
          (wireActive && flags.wireBarrierF1 ? 1 : 0),
        total:
          10 +
          (liftActive ? 1 : 0) +
          (upsActive ? 1 : 0) +
          (spillActive ? 1 : 0) +
          (latchActive ? 1 : 0) +
          (wireActive ? 1 : 0),
      };
    };

    const buildChecklist = (completed: boolean): SafetyChecklist => {
      const scenId = scenarioIdRef.current;
      const hz = countHazards(scenId);
      const savedCount = npcs.filter((n) => n.status !== 'trapped' && n.hp > 0).length;
      if (isStudentSession) {
        return {
          dropCoverHold: holdCoverTime >= 0.8 || coveredHazardTime >= 1.8 || flags.evacuationOpen,
          stayedInsideDuringPeak: !exitedDuringPeak,
          protectedDuringAftershock: true,
          avoidedElevator: true,
          neutralizedHazards: hz.cleared >= Math.min(2, hz.total),
          rescuedSurvivors: npcs.length === 0 || savedCount >= 1,
          reachedAssemblyPoint: completed,
        };
      }
      const dropOk =
        scenId === 'chapter2' || scenId === 'chapter3'
          ? aftershockProtectTime >= 0.6 || holdCoverTime >= 0.6 || coveredHazardTime >= 1.2
          : holdCoverTime >= 1.2 || coveredHazardTime >= 3.0;
      return {
        dropCoverHold: dropOk,
        stayedInsideDuringPeak: !exitedDuringPeak,
        protectedDuringAftershock:
          aftershockProtectTime >= 0.8 ||
          !(corridorAftershockTriggered || floor4AftershockTriggered || floor2AftershockTriggered),
        avoidedElevator: !elevatorTriggered,
        neutralizedHazards: hz.cleared >= Math.max(1, hz.total - (scenId === 'campaign' ? 2 : 0)),
        rescuedSurvivors: npcs.length === 0 || savedCount >= 1,
        reachedAssemblyPoint: completed,
      };
    };

    const finishRun = (completed: boolean) => {
      if (ended) return;
      ended = true;
      const scenId = scenarioIdRef.current;
      if (completed) {
        for (const n of npcs) {
          if (n.status !== 'trapped') {
            n.status = 'safe';
            n.hp = Math.max(20, n.hp);
          }
        }
      }
      // Immediately silence all game SFX, loops, radio queue, and Web Speech when run ends
      audio.stopAll(true);
      radio.setActive(false);
      const checklist = buildChecklist(completed);
      const finalHp = completed ? health : 0;
      const finalFocusVal = Math.round(focus);
      const hz = countHazards(scenId);
      const npcsSaved = npcs.filter((n) => n.status !== 'trapped' && n.hp > 0).length;

      const { score, grade, rank } = isStudentSession
        ? computeStudentSafetyScore(checklist, {
            completed,
            npcsSaved,
            npcsTotal: npcs.length,
            quizCorrect,
            quizTotal,
          })
        : computeSafetyScore(checklist, {
            completed,
            finalHealth: finalHp,
            finalFocus: finalFocusVal,
          });

      const npc1Entry = npcs.find((n) => n.id === 'npc-1');
      const npc1Saved = npc1Entry
        ? npc1Entry.status !== 'trapped' && npc1Entry.hp > 0
        : npcs.length === 0 || npcsSaved >= 1;
      const workTasksDoneCount = workTasks.filter(Boolean).length;
      const decisionInput = {
        workTasksDoneCount,
        dropCoverHold: checklist.dropCoverHold,
        stayedInsideDuringPeak: checklist.stayedInsideDuringPeak,
        avoidedElevator: checklist.avoidedElevator,
        npc1Saved,
        hazardsCleared: hz.cleared,
        hazardsTotal: hz.total,
        protectedDuringAftershock: checklist.protectedDuringAftershock,
        aftershockOccurred:
          corridorAftershockTriggered || floor4AftershockTriggered || floor2AftershockTriggered,
        hasGoBag: flags.hasGoBag,
        npcsSaved,
        npcsTotal: npcs.length,
        completed,
      };
      const decisionLog = isStudentSession
        ? buildStudentDecisionLog(decisionInput)
        : buildDecisionLog(decisionInput);

      const timeAttackLimitSec =
        getChallengeModeConfig('time_attack').timeLimitSec ?? 420;
      const timeBonus =
        completed && challengeModeRef.current === 'time_attack' && timeRemaining !== null
          ? Math.round(Math.min(15, (timeRemaining / timeAttackLimitSec) * 15))
          : 0;
      const quizBonus = Math.min(10, quizCorrect * 2);
      const totalScore = isStudentSession
        ? score
        : Math.min(100, Math.max(score, Math.min(100, score + Math.min(12, roleBonus + timeBonus + quizBonus))));

      const stats: RunStats = {
        scenarioId: scenId,
        survivedTime: elapsed,
        peakMagnitude,
        shelterAccuracy: calculateShelterAccuracy(coveredHazardTime, totalHazardTime),
        damageTaken,
        hitsTaken,
        finalHealth: isStudentSession ? 100 : finalHp,
        finalFocus: isStudentSession ? 100 : finalFocusVal,
        minFocus: isStudentSession ? 100 : Math.round(minFocus),
        completed,
        safetyScore: totalScore,
        safetyRank: rank,
        safetyGrade: grade,
        npcsSaved,
        npcsTotal: npcs.length,
        hazardsCleared: hz.cleared,
        hazardsTotal: hz.total,
        workTasksCompleted: workTasksDoneCount,
        reachedFloor: highestFloorReached,
        checklist,
        decisionLog,
        challengeMode: challengeModeRef.current,
        studentGrade: isStudentSession ? studentGradeRef.current : undefined,
        quizCorrect,
        quizTotal,
        roleBonus,
        timeBonus,
        hazardsSpotted,
        hazardsSpotTotal,
        timeline: timelineEvents,
        splitTimes,
        distanceTraveled: Math.round(distanceTraveled),
        hazardMap: buildBuildingHazardMap(flags, isStudentSession),
        routeReplay: (() => {
          const replayMode = isStudentSession ? 'student' : 'building';
          const fin = projectWorldToMapNorm(replayMode, playerX, playerZ, activeFloor);
          const simDur = Math.max(1, Math.round(elapsed));
          const finalPts = recordRoutePoint(routePoints, {
            t: simDur,
            normX: fin.normX,
            normY: fin.normY,
            floor: activeFloor,
            kind: 'finish',
          });
          const relevantDyn = buildingDynVisuals.filter((it) =>
            isStudentSession ? it.ev.scene === 'school' : it.ev.scene === 'building',
          );
          const detours: RouteDetourSummary[] = relevantDyn.map((item) => {
            const bn = projectWorldToMapNorm(replayMode, item.cx, item.cz, item.ev.floor);
            const dn = projectWorldToMapNorm(
              replayMode,
              item.ev.detourWaypoint.x,
              item.ev.detourWaypoint.z,
              item.ev.floor,
            );
            return {
              id: item.ev.id,
              label: item.ev.hazardLabel ?? item.ev.detourLabel,
              normX: bn.normX,
              normY: bn.normY,
              detourNormX: dn.normX,
              detourNormY: dn.normY,
              floorLabel: isStudentSession
                ? 'Koridor Sekolah'
                : FLOOR_LABELS[item.ev.floor ?? 'floor4'],
              triggered: item.ev.state !== 'armed',
              bypassedCleanly:
                bypassedBuildingDetours.has(item.ev.id) || Boolean(item.ev.valveCleared),
              kind: item.ev.kind,
              valveCleared: item.ev.valveCleared,
            };
          });
          return {
            mode: replayMode,
            durationSec: simDur,
            points: finalPts,
            mistakes: routeMistakes,
            detours,
          };
        })(),
      };
      callbacksRef.current.onGameEnd(stats);
    };

    const recordTimeline = (
      kind: TimelineEventKind,
      title: string,
      detail: string,
      dedupeWindowSec = 5.0,
    ) => {
      timelineEvents = appendTimelineEvent(
        timelineEvents,
        {
          id: `${kind}:${title}`,
          timeSec: Math.max(0, Math.round(elapsed)),
          floor: activeFloor,
          kind,
          title,
          detail,
        },
        dedupeWindowSec,
      );
      if (kind === 'mistake') {
        const replayMode = isStudentSession ? 'student' : 'building';
        const mp = projectWorldToMapNorm(replayMode, playerX, playerZ, activeFloor);
        const resM = recordRouteMistakeWithTrail(
          routeMistakes,
          routePoints,
          {
            id: `bm_${Math.round(elapsed * 10)}_${routeMistakes.length}`,
            t: elapsed,
            normX: mp.normX,
            normY: mp.normY,
            floorLabel: isStudentSession ? 'Sekolah' : FLOOR_LABELS[activeFloor],
            kind: title.toLowerCase().includes('lift')
              ? 'hazard'
              : title.toLowerCase().includes('api') || title.toLowerCase().includes('listrik')
                ? 'hazard'
                : 'damage',
            title,
            tip: detail,
            severity: 'high',
          },
          activeFloor,
          dedupeWindowSec,
        );
        routeMistakes = resM.mistakes;
        routePoints = resM.points;
      }
    };

    const addFocus = (delta: number) => {
      if (isStudentSession) return;
      focus = THREE.MathUtils.clamp(focus + delta, 0, 100);
      if (focus < minFocus) minFocus = focus;
    };

    const applyDamage = (amount: number, strong = true) => {
      if (amount <= 0 || ended) return;
      if (isStudentSession) {
        trauma = Math.min(0.32, trauma + (strong ? 0.16 : 0.08));
        return;
      }
      health = Math.max(0, health - amount);
      damageTaken += amount;
      hitsTaken += 1;
      addFocus(-Math.max(2, Math.round(amount * 0.38)));
      damageFlash = Math.min(1, damageFlash + (strong ? 0.72 : 0.42));
      trauma = Math.min(1, trauma + (strong ? 0.62 : 0.35));
      triggerHaptic(strong ? [100, 40, 120] : 75);

      if (healthBarRef.current) {
        healthBarRef.current.style.transform = `scaleX(${Math.max(0, health / 100)})`;
      }
      if (health <= 0) finishRun(false);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const code = e.code;
      const activePlay = modeRef.current === 'playing' && !briefingPausedRef.current;
      if (
        code === 'Space' ||
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight'
      ) {
        if (activePlay) e.preventDefault();
      }
      if (code === 'KeyM' && !e.repeat) {
        callbacksRef.current.onToggleMute();
        return;
      }
      if (code === 'KeyV' && !e.repeat && activePlay) {
        if (!workActive) {
          callbacksRef.current.onToggleCameraMode();
        }
        return;
      }
      if (activePlay && (code === 'Equal' || code === 'NumpadAdd')) {
        e.preventDefault();
        targetCamZoom = THREE.MathUtils.clamp(targetCamZoom - 0.16, 0.65, 2.1);
        return;
      }
      if (activePlay && (code === 'Minus' || code === 'NumpadSubtract')) {
        e.preventDefault();
        targetCamZoom = THREE.MathUtils.clamp(targetCamZoom + 0.16, 0.65, 2.1);
        return;
      }
      if (activePlay && (code === 'Digit0' || code === 'Numpad0') && !e.repeat) {
        e.preventDefault();
        targetCamZoom = 1.12;
        return;
      }
      if ((code === 'Escape' || code === 'KeyP') && !e.repeat) {
        if (
          (modeRef.current === 'playing' && !briefingPausedRef.current) ||
          modeRef.current === 'paused'
        ) {
          callbacksRef.current.onTogglePause();
        }
        return;
      }
      if (code === 'KeyR' && !e.repeat && modeRef.current !== 'title' && !briefingPausedRef.current) {
        callbacksRef.current.onRequestRestart();
        return;
      }
      if (activePlay) {
        audio.init();
        radio.unlock();
        if (!workActive) {
          if (code === 'KeyC' && !e.repeat) {
            crouchToggle = !crouchToggle;
          }
          if (code === 'KeyQ' && !e.repeat) {
            calmQuickRequested = true;
          }
          if (code === 'Space' && !e.repeat) {
            if (crouchToggle) {
              crouchToggle = false;
            } else if (onGround && eyeHeight > EYE_CROUCH + 0.25) {
              playerVy = 3.35;
              onGround = false;
            }
          }
        }
        keys.add(code);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => keys.delete(e.code);

    const onMouseMove = (e: MouseEvent) => {
      if (modeRef.current !== 'playing' || briefingPausedRef.current) return;
      const sens = 0.0022;
      if (pointerLocked) {
        yaw -= e.movementX * sens;
        pitch = THREE.MathUtils.clamp(pitch - e.movementY * sens, -1.12, 1.05);
      } else if (isDraggingLook) {
        const dx = e.clientX - lastDragX;
        const dy = e.clientY - lastDragY;
        lastDragX = e.clientX;
        lastDragY = e.clientY;
        yaw -= dx * sens * 1.45;
        pitch = THREE.MathUtils.clamp(pitch - dy * sens * 1.45, -1.12, 1.05);
      }
      if (workActive) {
        yaw = THREE.MathUtils.clamp(yaw, -0.55, 0.63);
        pitch = THREE.MathUtils.clamp(pitch, -0.38, 0.35);
      }
    };

    const onPointerDown = (e: MouseEvent) => {
      if (modeRef.current !== 'playing' || briefingPausedRef.current) return;
      audio.init();
      radio.unlock();
      isDraggingLook = true;
      lastDragX = e.clientX;
      lastDragY = e.clientY;
      if (!isMobile && !pointerLocked && e.button === 0 && renderer.domElement.requestPointerLock) {
        try {
          const maybePromise = renderer.domElement.requestPointerLock() as unknown as Promise<void> | undefined;
          maybePromise?.catch?.(() => {});
        } catch {
          // ignore
        }
      }
    };

    const onMouseUp = () => {
      isDraggingLook = false;
    };
    const onPointerLockChange = () => {
      pointerLocked = document.pointerLockElement === renderer.domElement;
    };
    const onWindowBlur = () => {
      keys.clear();
      isDraggingLook = false;
      isPinchingZoom = false;
      pinchLastDist = 0;
      interactLockedUntilRelease = false;
      lastInteractNodeId = null;
    };
    const onResize = () => {
      if (!mount) return;
      const w = mount.clientWidth || window.innerWidth;
      const h = Math.max(1, mount.clientHeight || window.innerHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      if (firstFrameRendered && !contextLost && !disposed) {
        try {
          renderer.render(scene, camera);
        } catch {
          // ignore
        }
      }
    };
    const onContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
      setWebglError('Tampilan dijeda oleh peramban. Ketuk Muat Ulang jika tidak pulih.');
    };
    const onContextRestored = () => {
      contextLost = false;
      setWebglError(null);
      camSnapped = true;
    };

    let targetCamZoom = 1.12;
    let camZoom = 1.12;
    let isPinchingZoom = false;
    let pinchLastDist = 0;

    const onWheelZoom = (e: WheelEvent) => {
      if (modeRef.current !== 'playing' || briefingPausedRef.current) return;
      if (!isPlayfieldZoomTarget(e.target)) return;
      e.preventDefault();
      targetCamZoom = applyWheelZoomDelta(targetCamZoom, e.deltaY, e.deltaMode);
    };

    const onTouchStartPinch = (e: TouchEvent) => {
      if (modeRef.current !== 'playing' || briefingPausedRef.current) return;
      const pair = getPlayfieldPinchTouches(e.touches);
      if (pair) {
        const [t0, t1] = pair;
        isDraggingLook = false;
        isPinchingZoom = true;
        pinchLastDist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
      }
    };

    const onTouchMovePinch = (e: TouchEvent) => {
      if (!isPinchingZoom) return;
      if (modeRef.current !== 'playing' || briefingPausedRef.current) {
        isPinchingZoom = false;
        pinchLastDist = 0;
        return;
      }
      const pair = getPlayfieldPinchTouches(e.touches);
      if (!pair) return;
      const [t0, t1] = pair;
      const dist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
      if (pinchLastDist > 8 && dist > 8) {
        targetCamZoom = applyPinchZoomScale(targetCamZoom, pinchLastDist, dist);
        e.preventDefault();
      }
      pinchLastDist = dist;
    };

    const onTouchEndPinch = (e: TouchEvent) => {
      if (!getPlayfieldPinchTouches(e.touches)) {
        isPinchingZoom = false;
        pinchLastDist = 0;
      }
    };

    // requestAnimationFrame stops in a hidden tab, so pause audio and game here.
    const onVisibilityChange = () => {
      if (!document.hidden) return;
      onWindowBlur();
      audio.stopAll(true);
      radio.stop();
      if (modeRef.current === 'playing' && !briefingPausedRef.current) {
        callbacksRef.current.onTogglePause();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('blur', onWindowBlur);
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    const resizeObs =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => onResize())
        : null;
    resizeObs?.observe(mount);
    window.addEventListener('wheel', onWheelZoom, { passive: false });
    window.addEventListener('touchstart', onTouchStartPinch, { passive: true });
    window.addEventListener('touchmove', onTouchMovePinch, { passive: false });
    window.addEventListener('touchend', onTouchEndPinch, { passive: true });
    window.addEventListener('touchcancel', onTouchEndPinch, { passive: true });
    document.addEventListener('pointerlockchange', onPointerLockChange);
    renderer.domElement.addEventListener('mousedown', onPointerDown);
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    if (!isSoftwareGl) renderer.compile(scene, camera);

    let lastTime = performance.now();
    let rafId = 0;
    let timerId = 0;
    let softwareStaticRendered = false;
    let softwareTitleStaticKey = '';

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        let polls = 0;
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          polls += 1;
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED && polls < 25) {
            timerId = window.setTimeout(poll, 25);
          } else {
            if (sync) gl.deleteSync(sync);
            timerId = window.setTimeout(cb, 200);
          }
        };
        timerId = window.setTimeout(poll, 25);
      } else {
        timerId = window.setTimeout(cb, 200);
      }
    }

    const tick = () => {
      if (disposed) return;

      const now = performance.now();
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
      totalTime += dt;

      if (!isSoftwareGl && rawDt > 0.001 && rawDt < 0.12) {
        ewmaFrameMs = ewmaFrameMs * 0.94 + rawDt * 1000 * 0.06;
        dprAdjustCooldown -= dt;
        if (dprAdjustCooldown <= 0) {
          if (ewmaFrameMs > 28 && currentDpr > minAdaptiveDpr) {
            currentDpr = Math.max(minAdaptiveDpr, Number((currentDpr - 0.15).toFixed(2)));
            renderer.setPixelRatio(currentDpr);
            dprAdjustCooldown = 4.0;
          } else if (ewmaFrameMs < 18 && currentDpr < baseMaxDpr) {
            currentDpr = Math.min(baseMaxDpr, Number((currentDpr + 0.1).toFixed(2)));
            renderer.setPixelRatio(currentDpr);
            dprAdjustCooldown = 6.0;
          }
        }
      }

      const currentMode = modeRef.current;
      const isBriefing = currentMode === 'playing' && briefingPausedRef.current;
      const scenId = scenarioIdRef.current;
      const audioShouldPause =
        currentMode === 'paused' ||
        currentMode === 'victory' ||
        currentMode === 'gameover' ||
        ended ||
        isBriefing;
      audio.setPaused(audioShouldPause);

      // Incrementally pre-upload queued GLB/PBR textures so newly revealed floors never hitch
      if (pendingGpuTextures.length > 0 && !isSoftwareGl) {
        const uploadBudget = currentMode === 'title' || isBriefing ? 8 : 4;
        for (let u = 0; u < uploadBudget && pendingGpuTextures.length > 0; u++) {
          const tex = pendingGpuTextures.shift()!;
          try {
            renderer.initTexture(tex);
          } catch {
            // Ignore disposed or unsupported texture uploads
          }
        }
      }

      // Progressive time-sliced shader warmup (mode-aware so both Mode Anak and 5-floor building pre-compile cleanly)
      const isTitleStudentView = currentMode === 'title' && challengeModeRef.current === 'student';
      const activeStudentFlag = currentMode === 'title' ? isTitleStudentView : isStudentSession;
      const activePropsQueued = activeStudentFlag ? schoolPropsQueued : officePropsQueued;
      const activePropsDone = activeStudentFlag ? schoolPropsDone : officePropsDone;
      const activePropsTotal = activeStudentFlag ? schoolPropsTotal : officePropsTotal;
      const waitingSecondaryWarmup = activeStudentFlag
        ? waitingSecondaryForStudentChars
        : waitingSecondaryForAdultChars;
      if (
        !fullSceneCompiled &&
        !isSoftwareGl &&
        loadInitComplete &&
        !waitingSecondaryWarmup &&
        envQueued &&
        envDone >= envTotal &&
        activePropsQueued &&
        activePropsDone >= activePropsTotal &&
        pendingGpuTextures.length === 0 &&
        (currentMode === 'title' || isBriefing)
      ) {
        if (activeStudentFlag) {
          const prevVisible = school.schoolGroup.visible;
          school.schoolGroup.visible = true;
          try {
            renderer.compile(scene, camera);
          } catch {
            // Safe fallback if driver rejects compile pass
          }
          school.schoolGroup.visible = prevVisible;
          fullSceneCompiled = true;
          lastCullRank = -1;
        } else {
          if (warmupFloorCursor < floorGroupList.length) {
            const targetGroup = floorGroupList[warmupFloorCursor];
            const prevVisible = targetGroup.visible;
            targetGroup.visible = true;
            try {
              renderer.compile(scene, camera);
            } catch {
              // Safe fallback if driver rejects compile pass
            }
            targetGroup.visible = prevVisible;
            warmupFloorCursor += 1;
          }
          if (warmupFloorCursor >= floorGroupList.length) {
            fullSceneCompiled = true;
            lastCullRank = -1;
          }
        }
      }

      // Hysteresis around floor elevation thresholds prevents visibility thrashing near landings/boundaries
      const hyst = 0.45;
      if (cullFloor === 'floor5' && groundY < 12.25 - hyst) cullFloor = getFloorFromY(groundY);
      else if (cullFloor === 'floor4' && (groundY > 12.25 + hyst || groundY < 8.75 - hyst)) cullFloor = getFloorFromY(groundY);
      else if (cullFloor === 'floor3' && (groundY > 8.75 + hyst || groundY < 5.25 - hyst)) cullFloor = getFloorFromY(groundY);
      else if (cullFloor === 'floor2' && (groundY > 5.25 + hyst || groundY < 1.75 - hyst)) cullFloor = getFloorFromY(groundY);
      else if (cullFloor === 'floor1' && groundY > 1.75 + hyst) cullFloor = getFloorFromY(groundY);
      if (activeFloor !== cullFloor && Math.abs(FLOOR_RANK[activeFloor] - FLOOR_RANK[cullFloor]) > 1) {
        cullFloor = activeFloor;
      }

      // Cull non-adjacent floors (only distant 2+ floors away) WITHOUT toggling PointLight.visible!
      // Toggling PointLight.visible changes NUM_POINT_LIGHTS and forces a full WebGL shader recompile hitch on floor change.
      if (activeStudentFlag !== lastTitleStudentMode) {
        lastTitleStudentMode = activeStudentFlag;
        lastCullRank = -1;
        warmupFloorCursor = 0;
        fullSceneCompiled = false;
        if (activeStudentFlag) {
          ensureStudentCharsLoaded();
          if (!waitingSecondaryForStudentChars) {
            kickOffEnvironmentAssets();
            ensureSchoolAssetsQueued();
          }
        } else {
          ensureAdultCharsLoaded();
          if (!waitingSecondaryForAdultChars) {
            kickOffEnvironmentAssets();
            ensureOfficeAssetsQueued();
          }
        }
        scheduleAssetProgress();
      }
      const cullRank = currentMode === 'title' ? FLOOR_RANK.floor5 : FLOOR_RANK[cullFloor];
      if (cullRank !== lastCullRank) {
        lastCullRank = cullRank;
        setBuildingHierarchyVisible(!activeStudentFlag, cullRank);
      }
      // Control distant point lights via intensity = 0 (already handled below) so shaders never recompile
      if (currentMode === 'title' || activeStudentFlag || activeFloor !== 'floor3' || flags.stoveF3Off) floor3.stoveFireLight.intensity = 0;
      if (currentMode === 'title' || activeStudentFlag || activeFloor !== 'floor2' || flags.fireExtinguished) floor2.fireLight.intensity = 0;
      if (currentMode === 'title' || activeStudentFlag || activeFloor !== 'floor2' || flags.mcbShutOff) floor2.lobbySparkLight.intensity = 0;
      if (currentMode === 'title' || activeStudentFlag || activeFloor !== 'floor1') floor1.wireSparkLight.intensity = 0;

      if (!activeStudentFlag) {
        office.clockMinuteHand.rotation.z = -totalTime * 0.04;
        office.clockHourHand.rotation.z = -totalTime * 0.004 - 1.2;
      }

      if (currentMode === 'title') {
        const sway = Math.sin(totalTime * 0.24);
        if (isTitleStudentView) {
          camera.position.set(
            16.35 + sway * 0.24,
            1.54 + Math.cos(totalTime * 0.31) * 0.04,
            -3.55 + Math.cos(totalTime * 0.19) * 0.16,
          );
          _lookTarget.set(19.6, 1.15, -5.4 + sway * 0.16);
          hemiLight.intensity = 0.96;
          office.mainLight.position.set(19.0, 2.42, -5.8);
          office.mainLight.intensity = 7.5;
          school.shelterDecalMats.forEach((m) => {
            m.opacity = 0.25;
          });
        } else {
          const f5Y = FLOOR_ELEVATION.floor5;
          const isTitleNightAftershock = challengeModeRef.current === 'night_aftershock';
          camera.position.set(
            1.35 + sway * 0.55,
            f5Y + 1.62 + Math.cos(totalTime * 0.31) * 0.06,
            2.15 + Math.cos(totalTime * 0.19) * 0.25,
          );
          _lookTarget.set(-0.95, f5Y + 1.05, -0.75 + sway * 0.25);
          office.mainLight.position.set(0, f5Y + 2.75, 0.4);
          office.mainLight.intensity = isTitleNightAftershock ? 0 : 16;
          office.emergencyLight.position.set(2.05, f5Y + 2.75, 3.05);
          office.emergencyLight.intensity = isTitleNightAftershock
            ? 2.25 + Math.sin(totalTime * 2.4) * 0.35
            : 0;
          office.emergencyGlowMat.emissiveIntensity = isTitleNightAftershock ? 1.65 : 0.12;
          hemiLight.intensity = isTitleNightAftershock ? 0.18 : 0.6;
          windowRimLight.intensity = isTitleNightAftershock ? 0.14 : 0.95;
          flashlight.intensity = 0;
          fog.color.setHex(isTitleNightAftershock ? 0x090f1a : 0x161d28);
        }
        camera.lookAt(_lookTarget);
        audio.setPaused(true);
        beaconGroup.visible = false;
        interactFocusGroup.visible = false;
        for (const c of chevronMeshes) {
          c.mesh.visible = false;
          c.halo.visible = false;
        }
        for (const r of trailRibbons) r.mesh.visible = false;
        office.shelterDecalMats.forEach((m) => {
          m.opacity = 0;
        });

        dustMat.opacity = 0.09;
        character.setVisible(false);
        studentCharacter.setVisible(false);
        for (const { rig, marker } of npcRigs.values()) {
          rig.setVisible(false);
          marker.visible = false;
        }
        for (const sRig of studentNpcRigs.values()) {
          sRig.setVisible(false);
        }

        const titleKey = `${activeStudentFlag}:${challengeModeRef.current}`;
        if (isSoftwareGl && softwareTitleStaticKey === titleKey && firstFrameRendered) {
          timerId = window.setTimeout(tick, 180);
          return;
        }
        if (!contextLost) {
          renderer.render(scene, camera);
          if (isSoftwareGl) softwareTitleStaticKey = titleKey;
        }
        if (!firstFrameRendered) {
          firstFrameRendered = true;
          scheduleAssetProgress();
        }
        if (isSoftwareGl) afterDraw(tick);
        else rafId = requestAnimationFrame(tick);
        return;
      }
      softwareTitleStaticKey = '';

      const isPlayingActive = currentMode === 'playing' && !ended && !isBriefing;

      if (isPlayingActive) {
        if (workActive) {
          workElapsed += dt;
          radio.triggerOnce('work_start', RADIO_MESSAGES.workStart, 'info', 'chime', 7000);
          if (workElapsed >= 50 && !workPreTremorFired) {
            workPreTremorFired = true;
            radio.triggerOnce('work_pre_tremor', RADIO_MESSAGES.workPreTremor, 'warning', 'chime', 6500);
            triggerHaptic([55, 45, 55]);
          }
          if (workElapsed >= WORK_SESSION_DURATION) {
            standUpFromDesk(false);
          }
        } else {
          elapsed += dt;
          if (timeRemaining !== null) {
            timeRemaining = Math.max(0, timeRemaining - dt);
            if (timeRemaining <= 0) {
              finishRun(false);
            }
          }
        }
      }

      const preset = getMagnitudePreset(targetMagnitudeRef.current);
      const isNightAftershockMode =
        !isStudentSession && challengeModeRef.current === 'night_aftershock';
      const quake = evaluateScenarioQuake(
        elapsed,
        isStudentSession ? 'campaign' : scenId,
        preset.value,
        challengeModeRef.current,
      );
      const activePhase: QuakePhase = workActive ? 'seated_work' : quake.phase;
      const activePowerState = isStudentSession
        ? 'on'
        : isNightAftershockMode
          ? 'emergency'
          : workActive
            ? workPreTremorFired
              ? 'flicker'
              : 'on'
            : quake.powerState;
      const preTremorRatio =
        workActive && workPreTremorFired
          ? THREE.MathUtils.clamp((workElapsed - 50) / 10, 0, 1)
          : 0;
      const baseIntensity = workActive
        ? workPreTremorFired
          ? 0.06 + preTremorRatio * 0.1
          : 0
        : quake.intensity;
      const baseMagnitude = workActive ? (workPreTremorFired ? 2.4 + preTremorRatio * 0.6 : 0.0) : quake.magnitude;

      if (quake.evacuationOpen) flags.evacuationOpen = true;
      if (baseMagnitude > peakMagnitude) peakMagnitude = baseMagnitude;

      if (isPlayingActive && isStudentSession) {
        if (quake.phase === 'p_wave') {
          radio.triggerOnce('sch_p_wave', RADIO_MESSAGES.schoolPWave, 'warning', 'chime', 7000);
          if (!pWaveHapticFired) {
            pWaveHapticFired = true;
            triggerHaptic([70, 50, 70]);
          }
        } else if (quake.phase === 's_wave') {
          radio.triggerOnce('sch_s_wave', RADIO_MESSAGES.schoolSWave, 'warning', 'squelch', 7500);
          if (!sWaveHapticFired) {
            sWaveHapticFired = true;
            triggerHaptic([120, 50, 150]);
          }
        } else if (quake.evacuationOpen) {
          radio.triggerOnce('sch_evac', RADIO_MESSAGES.schoolEvacOpen, 'safe', 'chime', 8000);
        }
      } else if (isPlayingActive && activeFloor === 'floor5' && !workActive) {
        if (quake.phase === 'calm') {
          radio.triggerOnce('prolog_f5', RADIO_MESSAGES.prolog, 'info', 'chime', 6500);
        } else if (quake.phase === 'p_wave') {
          radio.triggerOnce('p_wave', formatPWaveMessage(preset.value), 'warning', 'chime', 8000);
          if (!pWaveHapticFired) {
            pWaveHapticFired = true;
            triggerHaptic([80, 60, 80]);
          }
        } else if (quake.phase === 's_wave') {
          radio.triggerOnce('s_wave', RADIO_MESSAGES.sWave, 'danger', 'squelch', 8000);
          if (!sWaveHapticFired) {
            sWaveHapticFired = true;
            triggerHaptic([160, 60, 220, 60, 160]);
          }
        } else if (quake.evacuationOpen) {
          radio.triggerOnce('evac', RADIO_MESSAGES.evacuation, 'safe', 'chime', 10000);
        }
      }

      const touch = touchInputRef.current;
      if (isPlayingActive && (Math.abs(touch.lookDeltaX) > 0 || Math.abs(touch.lookDeltaY) > 0)) {
        if (!isPinchingZoom) {
          yaw -= touch.lookDeltaX * 0.0045;
          pitch = THREE.MathUtils.clamp(pitch - touch.lookDeltaY * 0.0045, -1.12, 1.05);
          if (workActive) {
            yaw = THREE.MathUtils.clamp(yaw, -0.55, 0.63);
            pitch = THREE.MathUtils.clamp(pitch, -0.38, 0.35);
          }
        }
        touch.lookDeltaX = 0;
        touch.lookDeltaY = 0;
      }

      // Player crouch is strictly user-controlled via C/Ctrl keys or touch toggle (no auto-crouching)
      const isCrouching =
        !workActive &&
        (crouchToggle ||
          keys.has('ControlLeft') ||
          keys.has('ControlRight') ||
          touch.crouching);

      const holdKeyPressed = !workActive && (keys.has('KeyE') || touch.holdAction);
      const rawInteractPressed = !workActive && (keys.has('KeyF') || touch.breachDoor);
      if (!rawInteractPressed) {
        interactLockedUntilRelease = false;
        lastInteractNodeId = null;
      }

      let moveForward = 0;
      let moveRight = 0;
      if (isPlayingActive && !workActive) {
        if (keys.has('KeyW') || keys.has('ArrowUp')) moveForward += 1;
        if (keys.has('KeyS') || keys.has('ArrowDown')) moveForward -= 1;
        if (keys.has('KeyD') || keys.has('ArrowRight')) moveRight += 1;
        if (keys.has('KeyA') || keys.has('ArrowLeft')) moveRight -= 1;
        moveForward += touch.moveY;
        moveRight += touch.moveX;

        if (touch.jumpRequested) {
          touch.jumpRequested = false;
          if (crouchToggle || touch.crouching) {
            crouchToggle = false;
            touch.crouching = false;
          } else if (onGround && eyeHeight > EYE_CROUCH + 0.25) {
            playerVy = 3.35;
            onGround = false;
          }
        }
      } else {
        touch.jumpRequested = false;
      }

      const moveLen = Math.hypot(moveForward, moveRight);
      if (moveLen > 1) {
        moveForward /= moveLen;
        moveRight /= moveLen;
      }

      const area = getPlayerArea(activeFloor, playerX, playerZ);
      const inShelter = isStudentSession
        ? isPointUnderShelter(playerX, playerZ, isCrouching, school.shelters, 0.12, groundY)
        : activeFloor === 'floor5' &&
          isPointUnderShelter(playerX, playerZ, isCrouching, office.shelters, 0.12, groundY);
      const isHoldingOn = inShelter && holdKeyPressed;
      const isProtectingHead = holdKeyPressed && !inShelter && area !== 'courtyard';

      // =====================================================================
      // CONTEXTUAL INTERACTION EVALUATION ([F] / Touch Action)
      // =====================================================================
      if (flags.evacuationOpen) {
        for (const n of interactables) {
          if (n.type === 'hazard_spot' && n.status !== 'completed') {
            n.status = 'completed';
            n.progress = 0;
          }
        }
      }
      const injuredFollowNpc = npcs.find((n) => n.status === 'injured' && n.hp > 0);
      const assistNode = interactables.find((n) => n.id === 'npc-assist-active');
      if (assistNode) {
        if (injuredFollowNpc && isPlayingActive) {
          assistNode.floor = injuredFollowNpc.floor;
          assistNode.x = injuredFollowNpc.x;
          assistNode.y = injuredFollowNpc.y;
          assistNode.z = injuredFollowNpc.z;
          assistNode.npcId = injuredFollowNpc.id;
          assistNode.label = `Stabilkan ${injuredFollowNpc.name}`;
          if (assistNode.status === 'completed') {
            assistNode.status = 'ready';
            assistNode.progress = 0;
          }
        } else {
          assistNode.status = 'completed';
          assistNode.progress = 0;
        }
      }

      const evalCtx = isPlayingActive
        ? findNearestInteractable(interactables, activeFloor, playerX, playerZ, flags, groundY)
        : { node: null, eligible: false, blockedMessage: null };

      const activeNode = evalCtx.node;
      if (lastInteractNodeId && activeNode?.id !== lastInteractNodeId && rawInteractPressed) {
        interactLockedUntilRelease = true;
      }
      const interactKeyPressed = Boolean(
        rawInteractPressed && !interactLockedUntilRelease && activeNode && evalCtx.eligible,
      );
      if (interactKeyPressed && activeNode) {
        lastInteractNodeId = activeNode.id;
      }
      const isInteractingNow = interactKeyPressed;

      for (const node of interactables) {
        if (node === activeNode && evalCtx.eligible) {
          const justCompleted = advanceInteractableHold(node, interactKeyPressed, dt);
          if (node.type === 'door_breach') {
            doorBreachProgress = node.progress;
          }
          if (interactKeyPressed && node.status === 'in_progress') {
            if (node.type === 'door_breach') {
              trauma = Math.min(1, trauma + dt * 0.85);
              doorCreakTimer -= dt;
              doorDustTimer -= dt;
              if (doorDustTimer <= 0) {
                doorDustTimer = 0.2;
                emitBreachDust(isMobile ? 4 : 8, 0.9);
                pitch = THREE.MathUtils.clamp(pitch + 0.012, -1.12, 1.05);
                triggerHaptic(35);
              }
              if (doorCreakTimer <= 0) {
                doorCreakTimer = 0.52;
                audio.playDoorCreak();
                audio.playConcreteCrack();
                audio.playLightRubbleScatter(0.45, 0, 'gravel');
              }
            } else if (node.type === 'gas_valve') {
              valveSpinAngle += dt * 7.5;
              office.valveWheel.rotation.z = valveSpinAngle;
            } else if (node.type === 'valve_f3') {
              valveSpinAngle += dt * 7.5;
              floor3.valveWheel.rotation.z = valveSpinAngle;
            } else if (node.type === 'power_panel_f5') {
              if (isStudentSession) school.powerHandle.rotation.x = -0.95 * node.progress;
              else office.powerPanelHandle.rotation.x = -0.95 * node.progress;
            } else if (node.type === 'lift_lock_f5') {
              office.liftLockHandle.rotation.x = -0.85 * node.progress;
            } else if (node.type === 'breaker_f4') {
              floor4.breakerHandle.rotation.x = 0.85 * node.progress;
            } else if (node.type === 'ups_f4') {
              floor4.upsHandle.rotation.z = -0.85 * node.progress;
            } else if (node.type === 'alarm_pull_f4') {
              if (isStudentSession) school.alarmHandle.rotation.z = -0.65 * node.progress;
              else floor4.alarmHandle.rotation.z = -0.65 * node.progress;
            } else if (node.type === 'mcb_breaker') {
              floor2.mcbHandle.rotation.x = 0.85 * node.progress;
            } else if (node.type === 'door_latch_f2') {
              floor2.latchHandle.rotation.z = 0.85 * node.progress;
            } else if (node.type === 'door_release') {
              floor1.doorReleaseLever.rotation.z = -0.25 - 0.85 * node.progress;
            } else if (node.type === 'fire_panel') {
              sprayTickTimer -= dt;
              if (sprayTickTimer <= 0) {
                sprayTickTimer = 0.42;
                audio.playExtinguisherSpray();
              }
            } else if (node.type === 'medkit') {
              // Real-time calming while applying dressing to injured survivor/self
              let medPan = 0;
              let bestPanDist = 9.5;
              for (const n of npcs) {
                if (n.hp <= 0) continue;
                const dMed = Math.hypot(playerX - n.x, playerZ - n.z);
                if (n.floor === activeFloor || (n.status !== 'trapped' && dMed <= 8.5)) {
                  const curP = npcPanicLevels.get(n.id) ?? 48;
                  npcPanicLevels.set(n.id, Math.max(10, curP - 22 * dt));
                  if (dMed < bestPanDist) {
                    bestPanDist = dMed;
                    medPan = computeSpatialAudioPan(playerX, playerZ, charYaw, n.x, n.z);
                  }
                }
              }
              if (node.progress < 0.14) {
                medkitStepPlayed.delete(`${node.id}:0`);
                medkitStepPlayed.delete(`${node.id}:1`);
              } else {
                if (node.progress >= 0.28 && !medkitStepPlayed.has(`${node.id}:0`)) {
                  medkitStepPlayed.add(`${node.id}:0`);
                  audio.playMedkitApplyStep(0, medPan);
                }
                if (node.progress >= 0.72 && !medkitStepPlayed.has(`${node.id}:1`)) {
                  medkitStepPlayed.add(`${node.id}:1`);
                  audio.playMedkitApplyStep(1, medPan);
                }
              }
            } else if ((node.type === 'npc_assist' || node.type === 'npc_rescue') && node.npcId) {
              const curP = npcPanicLevels.get(node.npcId) ?? 65;
              npcPanicLevels.set(node.npcId, Math.max(12, curP - 28 * dt));
              if (node.type === 'npc_assist') {
                const assistTarget = npcs.find((n) => n.id === node.npcId);
                const assistPan = assistTarget
                  ? computeSpatialAudioPan(playerX, playerZ, charYaw, assistTarget.x, assistTarget.z)
                  : 0;
                if (node.progress < 0.14) {
                  medkitStepPlayed.delete(`${node.id}:0`);
                  medkitStepPlayed.delete(`${node.id}:1`);
                } else {
                  if (node.progress >= 0.28 && !medkitStepPlayed.has(`${node.id}:0`)) {
                    medkitStepPlayed.add(`${node.id}:0`);
                    audio.playMedkitApplyStep(0, assistPan);
                  }
                  if (node.progress >= 0.72 && !medkitStepPlayed.has(`${node.id}:1`)) {
                    medkitStepPlayed.add(`${node.id}:1`);
                    audio.playMedkitApplyStep(1, assistPan);
                  }
                }
              }
            }
          }
          if (justCompleted) {
            interactLockedUntilRelease = true;
            lastInteractNodeId = null;
            hudEmitTimer = 1;
            if (node.type === 'door_breach') {
              doorBreached = true;
              if (callbacksRef.current.onQuizTrigger && !quizzedFloors.has('floor5')) {
                quizzedFloors.add('floor5');
                window.setTimeout(() => {
                  if (!disposed && !ended && modeRef.current === 'playing') {
                    callbacksRef.current.onQuizTrigger?.('floor5');
                  }
                }, 340);
              }
              doorBreachProgress = 1;
              audio.playDoorSlam();
              audio.playLightRubbleScatter(0.8, 0, 'gravel');
              trauma = Math.min(1, trauma + (isStudentSession ? 0.25 : 0.72));
              if (!isStudentSession) emitBreachDust(isMobile ? 24 : 48, 1.85);
              triggerHaptic([140, 45, 110]);
              recordTimeline('milestone', node.label, 'Pintu darurat dibuka setelah guncangan mereda', 2);
            } else if (node.type === 'hazard_spot') {
              hazardsSpotted += 1;
              addFocus(5);
              roleBonus += 2;
              if (node.id === 'hazard-f5-bookshelf') {
                bookshelfSecured = true;
                office.bookshelfGroup.rotation.z = office.bookshelfHomeRotZ;
              }
              audio.playNpcRescueChime();
              triggerHaptic(55);
              recordTimeline('prep', node.label, 'Potensi bahaya furnitur diamankan sebelum gempa memuncak', 1);
            } else if (node.type === 'gas_valve') {
              flags.gasValveClosed = true;
              addFocus(6);
              office.steamEmitter.points.visible = false;
              audio.updateSteamHiss(0);
              audio.playValveTurn();
              radio.broadcast(RADIO_MESSAGES.gasShut, 'safe', 'chime', 5500);
              triggerHaptic(70);
              recordTimeline('milestone', 'Tutup Katup Gas Lt. 5', 'Kebocoran uap panas di koridor berhasil dihentikan', 2);
            } else if (node.type === 'power_panel_f5') {
              flags.powerF5Off = true;
              addFocus(6);
              if (isStudentSession) {
                school.powerHandle.rotation.x = -0.95;
                school.powerLedMat.color.setHex(0x009b4d);
                school.powerLedMat.emissive.setHex(0x009b4d);
                radio.broadcast(RADIO_MESSAGES.schoolPowerOff, 'safe', 'chime', 5500);
              } else {
                office.powerPanelHandle.rotation.x = -0.95;
                office.powerPanelLedMat.color.setHex(0x009b4d);
                office.powerPanelLedMat.emissive.setHex(0x009b4d);
                radio.broadcast(RADIO_MESSAGES.powerF5Off, 'safe', 'chime', 5500);
              }
              audio.playBreakerClunk();
              triggerHaptic(85);
              recordTimeline('milestone', node.label, 'Arus listrik koridor diputus untuk cegah korsleting', 2);
            } else if (node.type === 'lift_lock_f5') {
              flags.liftLockF5 = true;
              addFocus(6);
              office.liftLockHandle.rotation.x = -0.85;
              office.liftLockLedMat.color.setHex(0x009b4d);
              office.liftLockLedMat.emissive.setHex(0x009b4d);
              audio.playBreakerClunk();
              audio.playEvacuationSirenBurst(3.2, 0, 'klaxon_pulse');
              radio.broadcast(RADIO_MESSAGES.liftLockF5, 'safe', 'chime', 5500);
              triggerHaptic([80, 40, 80]);
              recordTimeline('milestone', 'Alarm Darurat Lt. 5 Aktif', 'Penghuni diarahkan ke Tangga Darurat Barat', 2);
            } else if (node.type === 'breaker_f4') {
              flags.breakerF4Off = true;
              addFocus(6);
              floor4.breakerHandle.rotation.x = 0.85;
              floor4.breakerLedMat.color.setHex(0x009b4d);
              floor4.breakerLedMat.emissive.setHex(0x009b4d);
              floor4.breakerSparkEmitter.points.visible = false;
              audio.playBreakerClunk();
              radio.broadcast(RADIO_MESSAGES.breakerOff, 'safe', 'chime', 5500);
              triggerHaptic(85);
              recordTimeline('milestone', 'Matikan Sakelar Server Lt. 4', 'Percikan arus pada rak server IT dihentikan', 2);
            } else if (node.type === 'ups_f4') {
              flags.upsF4Off = true;
              addFocus(6);
              floor4.upsHandle.rotation.z = -0.85;
              floor4.upsLedMat.color.setHex(0x009b4d);
              floor4.upsLedMat.emissive.setHex(0x009b4d);
              audio.playBreakerClunk();
              radio.broadcast(RADIO_MESSAGES.upsF4Off, 'safe', 'chime', 5500);
              triggerHaptic(85);
              recordTimeline('milestone', 'Matikan Baterai UPS Server', 'Cadangan daya bertegangan tinggi diamankan', 2);
            } else if (node.type === 'alarm_pull_f4') {
              flags.alarmF4Pulled = true;
              addFocus(6);
              if (isStudentSession) {
                school.alarmHandle.rotation.z = -0.65;
                school.alarmLedMat.color.setHex(0x009b4d);
                school.alarmLedMat.emissive.setHex(0x009b4d);
                radio.broadcast(RADIO_MESSAGES.schoolAlarmDone, 'safe', 'chime', 5500);
              } else {
                floor4.alarmHandle.rotation.z = -0.65;
                floor4.alarmLedMat.color.setHex(0x009b4d);
                floor4.alarmLedMat.emissive.setHex(0x009b4d);
                radio.broadcast(RADIO_MESSAGES.alarmF4Pulled, 'safe', 'chime', 5500);
              }
              audio.playEvacuationSirenBurst(
                4.5,
                0,
                isStudentSession ? 'school_bell' : 'klaxon_pulse',
              );
              triggerHaptic([80, 40, 80]);
              recordTimeline('milestone', node.label, 'Bel evakuasi dibunyikan untuk seluruh area', 2);
            } else if (node.type === 'stove_f3') {
              flags.stoveF3Off = true;
              addFocus(6);
              floor3.stoveFlameGroup.visible = false;
              floor3.stoveFireLight.intensity = 0;
              floor3.stoveLedMat.color.setHex(0x009b4d);
              floor3.stoveLedMat.emissive.setHex(0x009b4d);
              audio.playValveTurn();
              radio.broadcast(RADIO_MESSAGES.stoveF3Off, 'safe', 'chime', 5500);
              triggerHaptic(75);
              recordTimeline('milestone', 'Matikan Kompor Dapur Lt. 3', 'Api kompor kafetaria dimatikan sebelum meluas', 2);
            } else if (node.type === 'valve_f3') {
              flags.valveF3Closed = true;
              addFocus(6);
              floor3.steamEmitter.points.visible = false;
              audio.updateSteamHiss(0);
              audio.playValveTurn();
              radio.broadcast(RADIO_MESSAGES.valveF3Closed, 'safe', 'chime', 5500);
              triggerHaptic(70);
              recordTimeline('milestone', 'Tutup Katup Uap Lt. 3', 'Semburan uap kafetaria dihentikan', 2);
            } else if (node.type === 'spill_mark_f3') {
              flags.spillMarkF3 = true;
              addFocus(6);
              floor3.spillMarkGroup.visible = true;
              floor3.spillGuideRing.visible = false;
              audio.playNpcRescueChime();
              radio.broadcast(RADIO_MESSAGES.spillMarkF3, 'safe', 'chime', 5500);
              triggerHaptic(65);
            } else if (node.type === 'extinguisher') {
              flags.hasExtinguisher = true;
              floor2.extinguisherMeshGroup.visible = false;
              audio.playValveTurn();
              triggerHaptic(60);
            } else if (node.type === 'fire_panel') {
              flags.fireExtinguished = true;
              addFocus(6);
              floor2.fireGroup.visible = false;
              floor2.fireLight.intensity = 0;
              audio.playExtinguisherSpray();
              radio.broadcast(RADIO_MESSAGES.fireCleared, 'safe', 'chime', 5500);
              triggerHaptic(80);
              recordTimeline('milestone', 'Padamkan Api Panel Lt. 2', 'Kebakaran panel berhasil dipadamkan memakai APAR', 2);
            } else if (node.type === 'mcb_breaker') {
              flags.mcbShutOff = true;
              addFocus(6);
              floor2.mcbHandle.rotation.x = 0.85;
              floor2.mcbLedMat.color.setHex(0x009b4d);
              floor2.mcbLedMat.emissive.setHex(0x009b4d);
              floor2.lobbySparkLight.intensity = 0;
              (floor2.lobbySparkEmitter.points.material as THREE.PointsMaterial).opacity = 0;
              audio.playBreakerClunk();
              radio.broadcast(RADIO_MESSAGES.mcbOff, 'safe', 'chime', 5500);
              triggerHaptic(85);
              recordTimeline('milestone', 'Matikan MCB Utama Lt. 2', 'Genangan air di koridor bebas sengatan listrik', 2);
            } else if (node.type === 'door_latch_f2') {
              flags.doorLatchF2Opened = true;
              addFocus(6);
              floor2.latchHandle.rotation.z = 0.85;
              floor2.latchLedMat.color.setHex(0x009b4d);
              floor2.latchLedMat.emissive.setHex(0x009b4d);
              audio.playBreakerClunk();
              radio.broadcast(RADIO_MESSAGES.doorLatchF2Opened, 'safe', 'chime', 5500);
              triggerHaptic(75);
            } else if (node.type === 'door_release') {
              flags.doorReleased = true;
              addFocus(6);
              floor1.doorReleaseLever.rotation.z = -1.1;
              floor1.doorReleaseLedMat.color.setHex(0x009b4d);
              floor1.doorReleaseLedMat.emissive.setHex(0x009b4d);
              audio.playBreakerClunk();
              radio.broadcast(RADIO_MESSAGES.doorReleased, 'safe', 'chime', 5500);
              triggerHaptic(85);
              recordTimeline('milestone', 'Tarik Tuas Rilis Lobi Lt. 1', 'Kunci pintu keluar darurat lobi dilepas', 2);
            } else if (node.type === 'go_bag') {
              flags.hasGoBag = true;
              addFocus(8);
              if (isStudentSession) {
                school.uksBagGroup.visible = false;
                radio.broadcast(RADIO_MESSAGES.schoolUksPicked, 'safe', 'chime', 5500);
              } else {
                floor1.goBagGroup.visible = false;
                radio.broadcast(RADIO_MESSAGES.goBagPicked, 'safe', 'chime', 5500);
              }
              audio.playNpcRescueChime();
              triggerHaptic(65);
              recordTimeline('prep', node.label, 'Perlengkapan darurat & P3K dibawa saat evakuasi', 2);
            } else if (node.type === 'main_exit_door') {
              flags.mainDoorOpened = true;
              audio.playDoorSlam();
              trauma = Math.min(1, trauma + (isStudentSession ? 0.12 : 0.35));
              triggerHaptic([100, 40, 80]);
              recordTimeline('milestone', node.label, 'Berhasil keluar dari gedung menuju area halaman', 2);
              if (isStudentSession && callbacksRef.current.onQuizTrigger && !quizzedFloors.has('floor1')) {
                quizzedFloors.add('floor1');
                window.setTimeout(() => {
                  if (!disposed && !ended && modeRef.current === 'playing') {
                    callbacksRef.current.onQuizTrigger?.('floor1');
                  }
                }, 340);
              }
            } else if (node.type === 'wire_barrier_f1') {
              flags.wireBarrierF1 = true;
              addFocus(8);
              floor1.wireBarrierGroup.visible = true;
              floor1.wireBarrierGuideRing.visible = false;
              audio.playBreakerClunk();
              radio.broadcast(RADIO_MESSAGES.wireBarrierF1, 'safe', 'chime', 5500);
              triggerHaptic([75, 35, 75]);
              recordTimeline('milestone', 'Amankan Area Kabel Putus', 'Barikade pengaman dipasang di depan halaman', 2);
            } else if (node.type === 'medkit') {
              health = Math.min(100, health + 30);
              let relievedSpeaker: NpcCompanion | null = null;
              let relievedDist = 9.5;
              for (const n of npcs) {
                if (n.status !== 'trapped') {
                  n.hp = Math.min(100, n.hp + 25);
                  if (n.hp >= 40 && n.status === 'injured') n.status = 'following';
                }
                const dMed = Math.hypot(playerX - n.x, playerZ - n.z);
                const prevPanic = npcPanicLevels.get(n.id);
                if (prevPanic !== undefined && (n.floor === activeFloor || dMed <= 9.5)) {
                  npcPanicLevels.set(n.id, applyPlayerCalmAction(prevPanic));
                }
                if (n.hp > 0 && n.status !== 'trapped' && dMed < relievedDist) {
                  relievedDist = dMed;
                  relievedSpeaker = n;
                }
              }
              if (relievedSpeaker) {
                const reliefLine = pickMedkitReliefLine(npcDialogueSeed++);
                npcDialogueLastAt.set(relievedSpeaker.id, totalTime);
                npcDialogueGlobalLastAt = totalTime;
                activeNpcBubble = {
                  npcId: relievedSpeaker.id,
                  speaker: relievedSpeaker.name,
                  roleLabel: relievedSpeaker.roleLabel,
                  emotion: reliefLine.emotion,
                  text: reliefLine.text,
                  ttl: 3.6,
                };
                playNpcDialogCueMp3('relieved', {
                  muted: mutedRef.current,
                  pan: computeSpatialAudioPan(playerX, playerZ, charYaw, relievedSpeaker.x, relievedSpeaker.z),
                });
              }
              addFocus(8);
              medkitHealedAt = Date.now();
              if (healthBarRef.current) {
                healthBarRef.current.style.transform = `scaleX(${Math.max(0, health / 100)})`;
              }
              if (isStudentSession) {
                const ms = school.medkitStations.find((s) => s.id === node.id);
                if (ms) ms.group.visible = false;
              } else {
                const bStations =
                  node.floor === 'floor5'
                    ? office.medkitStations
                    : node.floor === 'floor4'
                      ? floor4.medkitStations
                      : node.floor === 'floor3'
                        ? floor3.medkitStations
                        : node.floor === 'floor2'
                          ? floor2.medkitStations
                          : floor1.medkitStations;
                const ms = bStations.find((s) => s.id === node.id);
                if (ms) ms.group.visible = false;
              }
              const medPan = relievedSpeaker
                ? computeSpatialAudioPan(playerX, playerZ, charYaw, relievedSpeaker.x, relievedSpeaker.z)
                : 0;
              audio.playMedkitReliefChime(medPan);
              actionPulsePose = 'use_medkit';
              actionPulseDur = 0.98;
              actionPulseTimer = 0.98;
              triggerHaptic(60);
              recordTimeline('rescue', node.label, 'Kesehatan diri dan rombongan dipulihkan (+30 HP)', 2);
            } else if (node.type === 'npc_assist' && node.npcId) {
              const injuredTarget = npcs.find((n) => n.id === node.npcId);
              if (injuredTarget) {
                injuredTarget.hp = Math.min(100, injuredTarget.hp + 38);
                injuredTarget.status = 'following';
                npcPanicLevels.set(
                  injuredTarget.id,
                  applyPlayerCalmAction(npcPanicLevels.get(injuredTarget.id) ?? 65),
                );
                for (const mate of npcs) {
                  if (mate.id !== injuredTarget.id && mate.status === 'following' && Math.hypot(playerX - mate.x, playerZ - mate.z) <= 6.5) {
                    npcPanicLevels.set(mate.id, Math.max(8, (npcPanicLevels.get(mate.id) ?? 30) - 18));
                  }
                }
                tryEmitNpcDialogue(injuredTarget, 'rescued', 'high', 4.0);
                addFocus(7);
                roleBonus += 3;
                audio.playMedkitReliefChime(
                  computeSpatialAudioPan(playerX, playerZ, charYaw, injuredTarget.x, injuredTarget.z),
                );
                actionPulsePose = 'help_npc';
                actionPulseDur = 0.95;
                actionPulseTimer = 0.95;
                triggerHaptic([60, 35, 60]);
                recordTimeline(
                  'rescue',
                  `Stabilkan ${injuredTarget.name}`,
                  'Pertolongan pertama berhasil, penyintas siap berjalan kembali',
                  2,
                );
              }
            } else if (node.type === 'npc_rescue' && node.npcId) {
              const targetNpc = npcs.find((n) => n.id === node.npcId);
              if (targetNpc && targetNpc.status === 'trapped') {
                const followingCount = npcs.filter((n) => n.status !== 'trapped').length;
                targetNpc.status = 'following';
                npcPanicLevels.set(
                  targetNpc.id,
                  applyPlayerCalmAction(npcPanicLevels.get(targetNpc.id) ?? 72),
                );
                for (const mate of npcs) {
                  if (mate.id !== targetNpc.id && mate.status === 'following' && Math.hypot(playerX - mate.x, playerZ - mate.z) <= 6.5) {
                    npcPanicLevels.set(mate.id, Math.max(8, (npcPanicLevels.get(mate.id) ?? 30) - 16));
                  }
                }
                tryEmitNpcDialogue(targetNpc, 'rescued', 'high', 4.2);
                targetNpc.followSlotIndex = followingCount;
                targetNpc.trailCursor = Math.max(0, playerTrail.length - 1);
                if (targetNpc.role === 'technician') {
                  health = Math.min(100, health + 10);
                  targetNpc.hp = 96;
                  roleBonus += 4;
                  addFocus(10);
                  if (healthBarRef.current) {
                    healthBarRef.current.style.transform = `scaleX(${Math.max(0, health / 100)})`;
                  }
                } else if (targetNpc.role === 'injured') {
                  health = Math.min(100, health + 12);
                  targetNpc.hp = 92;
                  roleBonus += 3;
                  addFocus(8);
                  if (healthBarRef.current) {
                    healthBarRef.current.style.transform = `scaleX(${Math.max(0, health / 100)})`;
                  }
                } else if (targetNpc.role === 'support') {
                  roleBonus += 2;
                  addFocus(12);
                } else if (targetNpc.role === 'panicked') {
                  roleBonus += 3;
                  addFocus(9);
                } else if (targetNpc.role === 'senior') {
                  roleBonus += 3;
                  addFocus(8);
                } else {
                  roleBonus += 2;
                  addFocus(8);
                }
                audio.playNpcRescueChime();
                actionPulsePose = 'help_npc';
                actionPulseDur = 0.95;
                actionPulseTimer = 0.95;
                radio.broadcast(
                  isStudentSession ? RADIO_MESSAGES.schoolNpcJoined : RADIO_MESSAGES.npcJoined,
                  'safe',
                  'chime',
                  5000,
                );
                triggerHaptic([55, 35, 55]);
                recordTimeline(
                  'rescue',
                  `Selamatkan ${targetNpc.name}`,
                  `${targetNpc.roleLabel} distabilkan dan bergabung ke rombongan`,
                  1.5,
                );
              }
            }
          }
        } else if (node.status !== 'completed' && node.progress > 0) {
          advanceInteractableHold(node, false, dt);
          if (node.type === 'door_breach') doorBreachProgress = node.progress;
        }
      }

      // Smoothly animate jammed classroom/office door & main exit double doors
      const targetDoorAngle = doorBreached ? -Math.PI * 0.68 : -doorBreachProgress * 0.14;
      doorOpenAngle = THREE.MathUtils.damp(doorOpenAngle, targetDoorAngle, 4.5, dt);
      if (isStudentSession) {
        school.doorPivot.rotation.y = doorOpenAngle;
      } else {
        office.officeDoorPivot.rotation.y = doorOpenAngle;
      }

      const targetMainAngle = flags.mainDoorOpened ? Math.PI * 0.52 : 0;
      mainDoorAngle = THREE.MathUtils.damp(mainDoorAngle, targetMainAngle, 4.5, dt);
      if (isStudentSession) {
        school.mainExitLeftPivot.rotation.y = mainDoorAngle;
        school.mainExitRightPivot.rotation.y = -mainDoorAngle;
      } else {
        floor1.mainExitLeftPivot.rotation.y = mainDoorAngle;
        floor1.mainExitRightPivot.rotation.y = -mainDoorAngle;
      }

      if (!isStudentSession && activeFloor === 'floor5') {
        const frameSkewTarget = quake.phase === 'calm' || quake.phase === 'p_wave' ? 0 : -0.048;
        office.doorFrameGroup.rotation.z = THREE.MathUtils.damp(
          office.doorFrameGroup.rotation.z,
          frameSkewTarget,
          1.5,
          dt,
        );
      }

      // Forced Aftershock Triggers across Floors 5, 4, 2 (arm 3.5s pre-tremor warning first)
      if (
        isPlayingActive &&
        activeFloor === 'floor5' &&
        quake.evacuationOpen &&
        !corridorAftershockTriggered &&
        corridorAftershockTimer <= 0 &&
        corridorAftershockWarnTimer <= 0 &&
        isPointInBox(playerX, playerZ, office.aftershockTrigger)
      ) {
        corridorAftershockTriggered = true;
        corridorAftershockWarnTimer = corridorAftershockWarnTotal;
        trauma = Math.min(1, trauma + 0.14);
      }
      if (
        isPlayingActive &&
        activeFloor === 'floor4' &&
        !floor4AftershockTriggered &&
        corridorAftershockTimer <= 0 &&
        corridorAftershockWarnTimer <= 0 &&
        isPointInBox(playerX, playerZ, floor4.aftershockTrigger)
      ) {
        floor4AftershockTriggered = true;
        corridorAftershockWarnTimer = corridorAftershockWarnTotal;
        trauma = Math.min(1, trauma + 0.14);
      }
      if (
        isPlayingActive &&
        activeFloor === 'floor2' &&
        !floor2AftershockTriggered &&
        corridorAftershockTimer <= 0 &&
        corridorAftershockWarnTimer <= 0 &&
        isPointInBox(playerX, playerZ, floor2.aftershockTrigger)
      ) {
        floor2AftershockTriggered = true;
        corridorAftershockWarnTimer = corridorAftershockWarnTotal;
        trauma = Math.min(1, trauma + 0.14);
      }
      if (corridorAftershockWarnTimer > 0 && isPlayingActive) {
        if (area === 'courtyard') {
          corridorAftershockWarnTimer = 0;
        } else {
          corridorAftershockWarnTimer = Math.max(0, corridorAftershockWarnTimer - dt);
          if (corridorAftershockWarnTimer <= 0) {
            corridorAftershockTimer = activeFloor === 'floor4' ? 8.0 : 8.5;
            const trigKey =
              activeFloor === 'floor5'
                ? 'corridor_aftershock'
                : activeFloor === 'floor4'
                  ? 'floor4_aftershock'
                  : 'floor2_aftershock';
            radio.triggerOnce(trigKey, RADIO_MESSAGES.aftershock, 'danger', 'squelch', 7200);
            audio.playConcreteCrack();
          }
        }
      }
      if (corridorAftershockTimer > 0 && isPlayingActive) {
        corridorAftershockTimer = Math.max(0, corridorAftershockTimer - dt);
      }

      const aftershockActive =
        corridorAftershockTimer > 0 ||
        quake.phase === 'aftershock_1' ||
        quake.phase === 'aftershock_2';

      const timelineAftershockWarn =
        isPlayingActive && !workActive && !ended && area !== 'courtyard' && !aftershockActive
          ? computeAftershockEarlyWarning(
              elapsed,
              isStudentSession ? 'campaign' : scenId,
              preset.value,
              challengeModeRef.current,
            )
          : null;
      const corridorAftershockWarn: AftershockWarningInfo | null =
        isPlayingActive &&
        !workActive &&
        !ended &&
        area !== 'courtyard' &&
        !aftershockActive &&
        corridorAftershockWarnTimer > 0
          ? {
              active: true,
              secondsLeft: Number(corridorAftershockWarnTimer.toFixed(2)),
              progress: THREE.MathUtils.clamp(
                1 - corridorAftershockWarnTimer / corridorAftershockWarnTotal,
                0,
                1,
              ),
              expectedMagnitude: Number(preset.aftershock1.toFixed(1)),
              source: 'corridor',
            }
          : null;
      const activeAftershockWarning = corridorAftershockWarn ?? timelineAftershockWarn;

      if (isPlayingActive && activeAftershockWarning) {
        if (!aftershockWarnWasActive) {
          aftershockWarnWasActive = true;
          audio.playAftershockEarlyWarning('onset', 0.45);
          triggerHaptic([60, 70, 60]);
          aftershockWarnAudioCooldown = EarthquakeAudioEngine.computeCadenceSec(
            activeAftershockWarning.secondsLeft,
          );
        } else {
          aftershockWarnAudioCooldown -= dt;
          if (aftershockWarnAudioCooldown <= 0) {
            audio.playAftershockEarlyWarning('pulse', activeAftershockWarning.progress);
            aftershockWarnAudioCooldown = EarthquakeAudioEngine.computeCadenceSec(
              activeAftershockWarning.secondsLeft,
            );
          }
        }
      } else {
        aftershockWarnWasActive = false;
        aftershockWarnAudioCooldown = 0;
      }

      const warnPreTremorIntensity =
        activeAftershockWarning && !aftershockActive
          ? 0.08 + 0.08 * activeAftershockWarning.progress
          : 0;
      const effectiveIntensity =
        corridorAftershockTimer > 0
          ? Math.max(
              baseIntensity,
              0.72 * preset.intensityScale * Math.min(1, corridorAftershockTimer / 2.2),
            )
          : Math.max(baseIntensity, warnPreTremorIntensity);
      const effectiveMagnitude =
        corridorAftershockTimer > 0
          ? Math.max(baseMagnitude, preset.aftershock1)
          : baseMagnitude;
      if (effectiveMagnitude > peakMagnitude) peakMagnitude = effectiveMagnitude;

      // Track Readiness Checklist Metrics
      if (isPlayingActive && !workActive) {
        if (isHoldingOn && (quake.phase === 'p_wave' || quake.phase === 's_wave' || quake.isShakingHazard)) {
          holdCoverTime += dt;
          if (!dropCoverRecorded && holdCoverTime >= 1.1) {
            dropCoverRecorded = true;
            recordTimeline(
              'milestone',
              'Berlindung Drop, Cover, Hold On',
              'Berlindung di bawah meja kokoh saat guncangan memuncak',
              2,
            );
          }
        }
        if (quake.isShakingHazard) {
          totalHazardTime += dt;
          if (inShelter) coveredHazardTime += dt;
        }
        if (aftershockActive && isCrouching && holdKeyPressed) {
          aftershockProtectTime += dt;
        }
      }

      const stumbling =
        isPlayingActive &&
        !workActive &&
        !isStudentSession &&
        ((activeFloor === 'floor5' && quake.phase === 's_wave' && area !== 'office') ||
          (aftershockActive && area !== 'courtyard' && moveLen > 0.35 && !isCrouching));
      if (!workActive && quake.phase === 's_wave' && area !== 'office' && (isStudentSession || activeFloor === 'floor5')) {
        exitedDuringPeak = true;
        recordTimeline(
          'mistake',
          'Keluar Ruangan Saat S-Wave',
          'Meninggalkan meja lindung ketika guncangan gempa masih memuncak',
          9,
        );
      }

      // =====================================================================
      // FLOOR-SPECIFIC HAZARDS (Across Building Floors or 1-Story School)
      // =====================================================================
      let inGlass = false;
      let inSteam = false;
      let inPuddle = false;
      let inSlipSpill = false;
      let underLowObstacle = false;
      let inLobbyShock = false;
      let inFireBurn = false;
      let inWire = false;

      if (isStudentSession) {
        audio.updateSteamHiss(0);
        steamBlur = 0;
        underLowObstacle = isPointInBox(playerX, playerZ, school.lowCeilingZone);
        inGlass = isPlayingActive && isPointInBox(playerX, playerZ, school.glassZone);
        if (inGlass && moveLen > 0.25) {
          glassTickTimer -= dt;
          if (glassTickTimer <= 0) {
            glassTickTimer = 1.65;
            audio.playGlassCrunch();
            radio.triggerOnce('sch_glass_step', RADIO_MESSAGES.schoolGlassHint, 'warning', 'chime', 5500);
          }
        } else {
          glassTickTimer = Math.max(0, glassTickTimer - dt * 0.5);
        }
        if (isPlayingActive && Math.abs(playerZ) < 1.75 && playerX < 10.5 && playerX > 6.5) {
          radio.triggerOnce('sch_detour', RADIO_MESSAGES.schoolDetourHint, 'info', 'chime', 6500);
        }
        if (isPlayingActive && Math.abs(playerZ) < 1.75 && playerX < 0.2 && playerX > -2.2) {
          radio.triggerOnce('sch_crawl', RADIO_MESSAGES.schoolCrawlHint, 'info', 'chime', 6000);
        }
        if (isPlayingActive && playerX < -5.6) {
          radio.triggerOnce('sch_yard', RADIO_MESSAGES.schoolYardHint, 'safe', 'chime', 6000);
        }
      } else if (activeFloor === 'floor5') {
        inGlass =
          isPlayingActive &&
          area === 'corridor' &&
          office.glassZones.some((g) => isPointInBox(playerX, playerZ, g));
        if (inGlass && moveLen > 0.25) {
          glassTickTimer -= dt;
          if (glassTickTimer <= 0) {
            glassTickTimer = isCrouching ? 1.5 : 1.0;
            audio.playGlassCrunch();
            trauma = Math.min(1, trauma + 0.24);
            applyDamage(isCrouching ? 2 : 5, false);
            recordTimeline('mistake', 'Menginjak Pecahan Kaca Koridor', 'Berjalan melintasi pecahan kaca tanpa memilih sisi aman', 7);
          }
        } else {
          glassTickTimer = Math.max(0, glassTickTimer - dt * 0.5);
        }

        underLowObstacle = isPointInBox(playerX, playerZ, office.lowBeamZone);
        inPuddle = isPlayingActive && isPointInBox(playerX, playerZ, office.puddleZone);
        inSteam =
          isPlayingActive &&
          !flags.gasValveClosed &&
          isPointInBox(playerX, playerZ, office.steamZone);
        const steamDist = Math.hypot(playerX - office.steamOrigin.x, playerZ - office.steamOrigin.z);
        const hissLevel =
          isPlayingActive && !flags.gasValveClosed && area !== 'office'
            ? THREE.MathUtils.clamp(1 - steamDist / 7.5, 0, 1)
            : 0;
        audio.updateSteamHiss(hissLevel);

        if (inSteam && !holdKeyPressed) {
          steamBlur = Math.min(1, steamBlur + dt * 2.1);
          steamDmgTimer -= dt;
          if (steamDmgTimer <= 0) {
            steamDmgTimer = 1.4;
            applyDamage(3, false);
            recordTimeline('mistake', 'Terpapar Kebocoran Uap Lt. 5', 'Melewati pipa bocor sebelum katup gas ditutup', 7);
          }
        } else {
          steamBlur = Math.max(0, steamBlur - dt * (holdKeyPressed ? 2.6 : 1.4));
        }

        if (isPlayingActive && area === 'corridor' && !elevatorTriggered) {
          elevatorDingTimer -= dt;
          if (elevatorDingTimer <= 0) {
            elevatorDingTimer = 5.4;
            audio.playElevatorDing();
          }
        }
        if (isPlayingActive && isPointInBox(playerX, playerZ, office.elevatorTrigger)) {
          if (!elevatorTriggered) {
            elevatorTriggered = true;
            elevatorWarningTimer = 7.5;
            elevatorSparkTimer = 1.8;
            electricFlash = 0.85;
            trauma = Math.min(1, trauma + 0.86);
            office.elevatorDoorLeft.position.z = 5.8 - 0.56;
            office.elevatorDoorRight.position.z = 5.8 + 0.56;
            addFocus(-14);
            applyDamage(14, true);
            audio.playElectricZap(computeSpatialAudioPan(playerX, playerZ, charYaw, 4.4, 5.8));
            audio.playDebrisImpact(0.95);
            radio.broadcast(RADIO_MESSAGES.elevatorDanger, 'danger', 'danger', 7500);
            recordTimeline('mistake', 'Mendekati Lift Saat Gempa', 'Pintu lift macet & korslet — wajib gunakan Tangga Darurat', 10);
          } else if (elevatorWarningTimer <= 0) {
            elevatorWarningTimer = 5.0;
          }
        }
      } else if (activeFloor === 'floor4') {
        underLowObstacle = isPointInBox(playerX, playerZ, floor4.lowDuctZone);
        audio.updateSteamHiss(0);
        steamBlur = Math.max(0, steamBlur - dt * 2.5);
      } else if (activeFloor === 'floor3') {
        underLowObstacle = isPointInBox(playerX, playerZ, floor3.crawlTableZone);
        inSlipSpill = isPlayingActive && isPointInBox(playerX, playerZ, floor3.slipZone);
        inSteam =
          isPlayingActive &&
          !flags.valveF3Closed &&
          isPointInBox(playerX, playerZ, floor3.steamZone);
        const steamDist = Math.hypot(playerX - floor3.steamOrigin.x, playerZ - floor3.steamOrigin.z);
        const hissLevel =
          isPlayingActive && !flags.valveF3Closed
            ? THREE.MathUtils.clamp(1 - steamDist / 7.5, 0, 1)
            : 0;
        audio.updateSteamHiss(hissLevel);

        if (inSteam && !holdKeyPressed) {
          steamBlur = Math.min(1, steamBlur + dt * 2.1);
          steamDmgTimer -= dt;
          if (steamDmgTimer <= 0) {
            steamDmgTimer = 1.4;
            applyDamage(3, false);
            recordTimeline('mistake', 'Terpapar Uap Dapur Lt. 3', 'Tidak menutup katup uap atau melindungi wajah', 7);
          }
        } else {
          steamBlur = Math.max(0, steamBlur - dt * (holdKeyPressed ? 2.6 : 1.4));
        }
      } else {
        audio.updateSteamHiss(0);
        steamBlur = Math.max(0, steamBlur - dt * 2.5);
      }

      if (elevatorWarningTimer > 0) elevatorWarningTimer = Math.max(0, elevatorWarningTimer - dt);
      if (elevatorSparkTimer > 0) elevatorSparkTimer = Math.max(0, elevatorSparkTimer - dt);

      if (activeFloor === 'floor2') {
        inFireBurn =
          isPlayingActive &&
          !flags.fireExtinguished &&
          isPointInBox(playerX, playerZ, floor2.fireZone);
        if (inFireBurn) {
          fireDmgTimer -= dt;
          if (fireDmgTimer <= 0) {
            fireDmgTimer = 1.25;
            applyDamage(isProtectingHead ? 3 : 5, false);
            recordTimeline('mistake', 'Terkena Api Panel Lt. 2', 'Mendekati api panel sebelum memadamkannya memakai APAR', 7);
          }
        } else {
          fireDmgTimer = Math.max(0, fireDmgTimer - dt * 0.5);
        }

        inLobbyShock =
          isPlayingActive &&
          !flags.mcbShutOff &&
          isPointInBox(playerX, playerZ, floor2.electrifiedPuddleZone);
        if (inLobbyShock) {
          lobbyShockTimer -= dt;
          if (lobbyShockTimer <= 0) {
            lobbyShockTimer = 1.45;
            electricFlash = 0.85;
            trauma = Math.min(1, trauma + 0.52);
            audio.playElectricZap(computeSpatialAudioPan(playerX, playerZ, charYaw, 2.4, 5.85));
            applyDamage(11, true);
            recordTimeline('mistake', 'Menginjak Genangan Berarus Listrik', 'Melewati genangan air sebelum mematikan panel MCB', 7);
          }
        } else {
          lobbyShockTimer = Math.max(0, lobbyShockTimer - dt * 0.6);
        }
      }

      if (activeFloor === 'floor1') {
        inGlass = isPlayingActive && isPointInBox(playerX, playerZ, floor1.lobbyGlassZone);
        if (inGlass && moveLen > 0.25) {
          glassTickTimer -= dt;
          if (glassTickTimer <= 0) {
            glassTickTimer = isCrouching ? 1.55 : 1.05;
            audio.playGlassCrunch();
            trauma = Math.min(1, trauma + 0.2);
            applyDamage(isCrouching ? 2 : 4, false);
            recordTimeline('mistake', 'Terkena Pecahan Kaca Lobi', 'Tidak memutari area pecahan kaca di lobi dasar', 7);
          }
        } else {
          glassTickTimer = Math.max(0, glassTickTimer - dt * 0.5);
        }

        inWire = isPlayingActive && isPointInBox(playerX, playerZ, floor1.electricWireZone);
        if (inWire) {
          wireTickTimer -= dt;
          if (wireTickTimer <= 0) {
            wireTickTimer = 1.45;
            electricFlash = 0.9;
            trauma = Math.min(1, trauma + 0.6);
            audio.playElectricZap(computeSpatialAudioPan(playerX, playerZ, charYaw, -7.95, -0.15));
            applyDamage(14, true);
            recordTimeline('mistake', 'Mendekati Kabel Listrik Putus', 'Melewati kabel bertegangan di halaman luar gedung', 7);
          }
        } else {
          wireTickTimer = Math.max(0, wireTickTimer - dt * 0.6);
        }

        const inFacadeZone =
          isPlayingActive && isPointInBox(playerX, playerZ, floor1.facadeDangerZone);
        if (inFacadeZone) {
          facadeTickTimer -= dt;
          if (facadeTickTimer <= 0) {
            facadeTickTimer = 2.4;
            spawnDebris(0.7, 'floor1', 'courtyard', true);
          }
        }
      }

      // Interactive indoor smoke & ceiling plaster haze hazard (merunduk mengurangi paparan)
      const smokeSourceDist = isStudentSession
        ? Math.hypot(playerX - -0.9, playerZ)
        : activeFloor === 'floor5'
          ? Math.hypot(playerX - office.steamOrigin.x, playerZ - office.steamOrigin.z)
          : activeFloor === 'floor3'
            ? Math.hypot(playerX - floor3.steamOrigin.x, playerZ - floor3.steamOrigin.z)
            : activeFloor === 'floor2'
              ? Math.hypot(playerX - floor2.firePos.x, playerZ - floor2.firePos.z)
              : Math.hypot(playerX - 0.5, playerZ - 5.5);
      const smokeEval = isPlayingActive
        ? evaluateIndoorSmokeHazard({
            isIndoors: area !== 'courtyard',
            isCrouching,
            isProtectingHead,
            nearActiveFire:
              inFireBurn ||
              (activeFloor === 'floor2' && !flags.fireExtinguished && smokeSourceDist < 4.5),
            nearActiveSteam:
              inSteam ||
              (((activeFloor === 'floor5' && !flags.gasValveClosed) ||
                (activeFloor === 'floor3' && !flags.valveF3Closed)) &&
                smokeSourceDist < 4.8),
            quakeIntensity: effectiveIntensity,
            isAftershock: aftershockActive,
            damageTier: preset.damageTier,
          })
        : { smokeLevel: 0, isDense: false, needsCrouch: false, focusDrainPerSec: 0 };
      smokeLevel = THREE.MathUtils.damp(smokeLevel, smokeEval.smokeLevel, 3.2, dt);
      if (isPlayingActive && !workActive && smokeEval.needsCrouch && smokeEval.focusDrainPerSec > 0) {
        addFocus(-smokeEval.focusDrainPerSec * dt);
        smokeMistakeTimer += dt;
        if (smokeMistakeTimer >= 4.2) {
          smokeMistakeTimer = 0;
          recordTimeline(
            'mistake',
            'Berdiri di Asap Tebal',
            'Tidak merunduk di zona asap & debu tebal sehingga mengganggu penglihatan & fokus',
            7,
          );
        }
      } else {
        smokeMistakeTimer = Math.max(0, smokeMistakeTimer - dt * 0.5);
      }

      electricFlash = Math.max(0, electricFlash - dt * 2.8);

      // =====================================================================
      // PLAYER LOCOMOTION & CONTINUOUS 3D 5-FLOOR COLLISION
      // =====================================================================
      const targetEye = isHoldingOn
        ? 0.39
        : isCrouching
          ? EYE_CROUCH
          : isProtectingHead
            ? moveLen > 0.12
              ? 1.32
              : 0.96
            : EYE_STAND;
      const eyeDampRate = targetEye < eyeHeight ? 7.2 : 5.6;
      eyeHeight = THREE.MathUtils.damp(eyeHeight, targetEye, eyeDampRate, dt);

      const touchPushMag = Math.hypot(touch.moveX, touch.moveY);
      const isSprinting =
        isPlayingActive &&
        moveLen > 0.15 &&
        !isCrouching &&
        !isHoldingOn &&
        !isProtectingHead &&
        !stumbling &&
        (keys.has('ShiftLeft') || keys.has('ShiftRight') || touchPushMag > 0.88);

      const moveSpeed = stumbling
        ? 1.25
        : inGlass && !isCrouching
          ? 1.55
          : inSlipSpill
            ? isCrouching
              ? 1.78
              : 2.12
            : isCrouching
              ? 1.98
              : isProtectingHead
                ? 2.45
                : isSprinting
                  ? 4.65
                  : 3.15;

      const noise = sampleSeismicNoise(
        totalTime,
        isPlayingActive && area !== 'courtyard'
          ? effectiveIntensity
          : isPlayingActive
            ? effectiveIntensity * 0.25
            : effectiveIntensity * 0.2,
        quake.directionX,
        quake.directionZ,
      );
      seismographValueRef.current = noise.seismographSignal;

      _forward.set(-Math.sin(yaw), 0, -Math.cos(yaw)).normalize();
      _right.crossVectors(_forward, _up).normalize();

      const targetVx = (_forward.x * moveForward + _right.x * moveRight) * moveSpeed;
      const targetVz = (_forward.z * moveForward + _right.z * moveRight) * moveSpeed;

      if (inPuddle || inSlipSpill) {
        velSlideX = THREE.MathUtils.damp(velSlideX, targetVx, 1.85, dt);
        velSlideZ = THREE.MathUtils.damp(velSlideZ, targetVz, 1.85, dt);
      } else {
        const velDamp = moveLen > 0.05 ? 18.0 : 22.0;
        velSlideX = THREE.MathUtils.damp(velSlideX, targetVx, velDamp, dt);
        velSlideZ = THREE.MathUtils.damp(velSlideZ, targetVz, velDamp, dt);
      }

      let dx = velSlideX * dt;
      let dz = velSlideZ * dt;

      if (
        isPlayingActive &&
        (quake.isShakingHazard || corridorAftershockTimer > 0) &&
        !isHoldingOn &&
        area !== 'courtyard'
      ) {
        dx += noise.x * 16 * dt;
        dz += noise.z * 16 * dt;
      }

      // Update progressive structural wall/floor cracks, collapse dust & dynamic branching corridor collapses
      if (isPlayingActive && effectiveIntensity > 0.05) {
        structuralStress = Math.min(1, structuralStress + effectiveIntensity * dt * 0.12);
      }
      buildingCracks.group.visible = !isStudentSession;
      if (isStudentSession) {
        schoolCracks.update(structuralStress, dt);
      } else {
        buildingCracks.update(structuralStress, dt);
      }
      collapseDust.updateAmbient(
        playerX,
        groundY,
        playerZ,
        3.2,
        effectiveIntensity > 0.08 ? effectiveIntensity * 0.75 : 0,
        dt,
      );

      // Step cascading smoke plumes & short-circuit electric arcs across building/school
      const activeBuildingSmoke = new Set<string>();
      const activeBuildingArcs = new Set<string>();
      const activeSchoolArcs = new Set<string>();
      if (!isStudentSession && flags.evacuationOpen) {
        if (!flags.stoveF3Off) activeBuildingSmoke.add('f3_stove_smoke');
        if (!flags.fireExtinguished) activeBuildingSmoke.add('f2_fire_smoke');
        if (!flags.breakerF4Off) activeBuildingArcs.add('f4_breaker_arc');
        if (!flags.mcbShutOff) activeBuildingArcs.add('f2_mcb_arc');
      } else if (isStudentSession && flags.evacuationOpen && !flags.powerF5Off) {
        activeSchoolArcs.add('sch_power_arc');
      }
      buildingSmoke.update(activeBuildingSmoke, totalTime, dt);
      buildingArcs.update(activeBuildingArcs, totalTime);
      schoolArcs.update(activeSchoolArcs, totalTime);

      dynSteamWarningCooldown = Math.max(0, dynSteamWarningCooldown - dt);
      dynGypsumBumpCooldown = Math.max(0, dynGypsumBumpCooldown - dt);
      inDynGypsumCrawl = false;
      inDynSteamJet = false;
      let nearDynValveEv: DynamicRouteEvent | null = null;
      let nearDynValveVis: (typeof buildingDynVisuals)[number] | null = null;

      const dynamicSolidBoxes: AxisBox[] = [];
      for (const item of buildingDynVisuals) {
        const matchesScene = isStudentSession
          ? item.ev.scene === 'school'
          : item.ev.scene === 'building';
        if (!matchesScene) continue;
        const sameFloor = isStudentSession ? true : activeFloor === item.ev.floor;
        const phaseReady = isStudentSession
          ? isPlayingActive && doorBreached
          : isPlayingActive && sameFloor && flags.evacuationOpen;
        const stepRes = stepDynamicCollapseEvent(
          item.ev,
          playerX,
          playerZ,
          phaseReady,
          dt,
        );
        if (stepRes.justTriggered) {
          item.vis.fallingGroup.visible = true;
          item.vis.detourGroup.visible = true;
          audio.playDebrisImpact(item.ev.kind === 'steam_pipe' ? 0.65 : 0.95);
          collapseDust.triggerBurst(item.cx, item.cy + 0.5, item.cz, 2.0);
          radio.broadcast(
            `${item.ev.hazardLabel ?? 'Plafon koridor runtuh'}! ${
              item.ev.kind === 'crawl_gypsum'
                ? 'Merangkak rendah untuk melintas!'
                : item.ev.kind === 'steam_pipe'
                  ? 'Tutup katup darurat di sisi koridor!'
                  : `Ambil ${item.ev.detourLabel}.`
            }`,
            'danger',
            'danger',
            4400,
            isStudentSession ? 'schoolDetourHint' : 'aftershock',
          );
        }
        if (stepRes.justLanded && item.ev.kind !== 'steam_pipe') {
          collapseDust.triggerBurst(item.cx, item.cy + 0.25, item.cz, 2.4);
          audio.playDebrisImpact(0.88);
        }
        if (item.ev.state !== 'armed') {
          item.vis.fallingGroup.visible = true;
          item.vis.detourGroup.visible = true;
          if (item.ev.kind === 'steam_pipe') {
            item.vis.fallingGroup.position.y = 0;
            if (item.vis.steamGroup) {
              item.vis.steamGroup.visible = !item.ev.valveCleared;
              if (!item.ev.valveCleared) {
                const sPulse = 0.94 + Math.sin(totalTime * 9.5) * 0.1;
                item.vis.steamGroup.scale.set(sPulse, 1, sPulse);
              }
            }
          } else {
            const dropH = item.ev.kind === 'crawl_gypsum' ? 1.45 : 2.65;
            item.vis.fallingGroup.position.y = (1 - item.ev.fallProgress) * dropH;
          }
          item.vis.detourGroup.position.y = 0.02 + Math.sin(totalTime * 4.5) * 0.015;
          if (
            sameFloor &&
            Math.hypot(playerX - item.ev.detourWaypoint.x, playerZ - item.ev.detourWaypoint.z) <= 1.35
          ) {
            if (!bypassedBuildingDetours.has(item.ev.id)) {
              bypassedBuildingDetours.add(item.ev.id);
              const replayMode = isStudentSession ? 'student' : 'building';
              const dp = projectWorldToMapNorm(replayMode, playerX, playerZ, activeFloor);
              routePoints = recordRoutePoint(routePoints, {
                t: elapsed,
                normX: dp.normX,
                normY: dp.normY,
                floor: activeFloor,
                kind: 'detour',
                label: item.ev.detourLabel,
              });
            }
          }
        }

        if (sameFloor && item.ev.state !== 'armed') {
          const passage = evaluateDynamicObstaclePassage(item.ev, playerX, playerZ, isCrouching);
          if (item.ev.kind === 'crawl_gypsum') {
            if (passage.underGypsum) {
              inDynGypsumCrawl = true;
            }
            if (passage.hitHead && dynGypsumBumpCooldown <= 0 && !ended) {
              dynGypsumBumpCooldown = 2.6;
              health = Math.max(5, health - 3);
              damageFlash = Math.min(0.65, damageFlash + 0.35);
              audio.playDebrisImpact(0.5);
              const mp = projectWorldToMapNorm(isStudentSession ? 'student' : 'building', playerX, playerZ, activeFloor);
              const gypRes = recordRouteMistakeWithTrail(
                routeMistakes,
                routePoints,
                {
                  id: `gyp_${Math.round(elapsed * 10)}`,
                  t: elapsed,
                  normX: mp.normX,
                  normY: mp.normY,
                  floorLabel: FLOOR_LABELS[activeFloor],
                  kind: 'obstacle',
                  title: 'Terbentur plafon gypsum',
                  tip: 'Aktifkan mode merangkak [C] untuk melewati plafon gypsum rendah dengan aman.',
                  severity: 'medium',
                },
                activeFloor,
              );
              routeMistakes = gypRes.mistakes;
              routePoints = gypRes.points;
              radio.broadcast('Plafon gypsum rendah! Merangkak sebelum melintas.', 'warning', 'squelch', 3200);
            }
            if (passage.blocksMovement) {
              dynamicSolidBoxes.push({
                id: item.ev.id,
                minX: item.ev.blockerBox.minX,
                maxX: item.ev.blockerBox.maxX,
                minZ: item.ev.blockerBox.minZ,
                maxZ: item.ev.blockerBox.maxZ,
                minY: item.ev.blockerBox.minY,
                maxY: item.ev.blockerBox.maxY,
              });
            }
          } else if (item.ev.kind === 'steam_pipe') {
            if (passage.inSteamJet) {
              inDynSteamJet = true;
              health = Math.max(5, health - 6.5 * dt);
              steamBlur = Math.min(0.65, steamBlur + dt * 1.15);
              if (dynSteamWarningCooldown <= 0 && !ended) {
                dynSteamWarningCooldown = 3.2;
                const mp = projectWorldToMapNorm(isStudentSession ? 'student' : 'building', playerX, playerZ, activeFloor);
                const stmRes = recordRouteMistakeWithTrail(
                  routeMistakes,
                  routePoints,
                  {
                    id: `stm_${Math.round(elapsed * 10)}`,
                    t: elapsed,
                    normX: mp.normX,
                    normY: mp.normY,
                    floorLabel: FLOOR_LABELS[activeFloor],
                    kind: 'hazard',
                    title: 'Terkena semburan pipa uap panas',
                    tip: 'Tutup katup pelepas tekanan darurat di sisi koridor sebelum melintas.',
                    severity: 'high',
                  },
                  activeFloor,
                );
                routeMistakes = stmRes.mistakes;
                routePoints = stmRes.points;
              }
            }
            if (isNearDynamicValve(item.ev, playerX, playerZ, 1.95)) {
              nearDynValveEv = item.ev;
              nearDynValveVis = item;
            }
          } else if (stepRes.isSolid) {
            dynamicSolidBoxes.push({
              id: item.ev.id,
              minX: item.ev.blockerBox.minX,
              maxX: item.ev.blockerBox.maxX,
              minZ: item.ev.blockerBox.minZ,
              maxZ: item.ev.blockerBox.maxZ,
              minY: item.ev.blockerBox.minY,
              maxY: item.ev.blockerBox.maxY,
            });
          }
        }
      }

      activeDynSteamEv = nearDynValveEv;
      if (nearDynValveEv && nearDynValveVis && !activeNode) {
        if (lastDynValveEventId !== nearDynValveEv.id) {
          lastDynValveEventId = nearDynValveEv.id;
          dynSteamValveHold = 0;
        }
        if (rawInteractPressed) {
          dynSteamValveHold = Math.min(1, dynSteamValveHold + dt / 1.15);
          if (nearDynValveVis.vis.valveWheel) {
            nearDynValveVis.vis.valveWheel.rotation.z -= dt * 6.8;
          }
          if (dynSteamValveHold >= 1) {
            nearDynValveEv.valveCleared = true;
            dynSteamValveHold = 0;
            activeDynSteamEv = null;
            if (nearDynValveVis.vis.steamGroup) {
              nearDynValveVis.vis.steamGroup.visible = false;
            }
            addFocus(8);
            audio.playValveTurn();
            triggerHaptic(75);
            radio.broadcast('Katup tekanan darurat ditutup! Jalur uap kini aman.', 'safe', 'chime', 4200);
            const vp = projectWorldToMapNorm(isStudentSession ? 'student' : 'building', playerX, playerZ, activeFloor);
            routePoints = recordRoutePoint(routePoints, {
              t: elapsed,
              normX: vp.normX,
              normY: vp.normY,
              floor: activeFloor,
              kind: 'valve',
              label: 'Tutup katup pelepas tekanan darurat',
            });
            recordTimeline('milestone', 'Tutup Katup Uap Darurat', 'Tekanan pipa uap panas di koridor berhasil dihentikan', 2);
          }
        } else if (dynSteamValveHold > 0) {
          dynSteamValveHold = Math.max(0, dynSteamValveHold - dt * 1.4);
        }
      } else {
        dynSteamValveHold = Math.max(0, dynSteamValveHold - dt * 1.8);
      }

      if (isPlayingActive && !ended) {
        const replayMode = isStudentSession ? 'student' : 'building';
        const rp = projectWorldToMapNorm(replayMode, playerX, playerZ, activeFloor);
        const pointKind =
          routePoints.length === 0
            ? 'start'
            : isCrouching && (underLowObstacle || inDynGypsumCrawl)
              ? 'crawl'
              : isHoldingOn
                ? 'shelter'
                : 'move';
        routePoints = recordRoutePoint(routePoints, {
          t: elapsed,
          normX: rp.normX,
          normY: rp.normY,
          floor: activeFloor,
          kind: pointKind,
          label: pointKind === 'crawl' ? 'Merangkak melewati plafon rendah' : undefined,
        });
      }

      const activeWalkableZones = isStudentSession ? school.walkableZones : allWalkableZones;
      const activeSolidObstacles = isStudentSession
        ? dynamicSolidBoxes.length > 0
          ? [...school.solidObstacles, ...dynamicSolidBoxes]
          : school.solidObstacles
        : dynamicSolidBoxes.length > 0
          ? [...allSolidObstacles, ...dynamicSolidBoxes]
          : allSolidObstacles;

      if (isPlayingActive) {
        let nextX = playerX + dx;
        let nextZ = playerZ + dz;

        if (isStudentSession) {
          // Keep student inside Kelas 1 until guncangan stops & door is opened
          if (!doorBreached && playerX > 18.2 && playerX < 19.8 && playerZ <= -1.65 && nextZ > -1.98) {
            nextZ = -1.98;
          }
          if (!doorBreached && playerX >= 15.5 && nextX < 15.7) {
            nextX = 15.7;
          }
          if (!isCrouching && !underLowObstacle && isPointInBox(nextX, nextZ, school.lowCeilingZone)) {
            if (!isPointInBox(nextX, playerZ, school.lowCeilingZone)) nextZ = playerZ;
            else if (!isPointInBox(playerX, nextZ, school.lowCeilingZone)) nextX = playerX;
            else {
              nextX = playerX;
              nextZ = playerZ;
            }
          }
          if (
            !flags.mainDoorOpened &&
            playerX >= school.mainExitDoorLineX &&
            nextX < school.mainExitDoorLineX + 0.25
          ) {
            nextX = Math.max(nextX, school.mainExitDoorLineX + 0.25);
          }
          if (!isCrouching) {
            const deskPad = PLAYER_RADIUS * 0.72;
            for (const shelter of school.shelters) {
              const padded: AxisBox = {
                id: shelter.id,
                minX: shelter.minX - deskPad,
                maxX: shelter.maxX + deskPad,
                minZ: shelter.minZ - deskPad,
                maxZ: shelter.maxZ + deskPad,
              };
              const wasInside = isPointInBox(playerX, playerZ, padded);
              if (!wasInside && isPointInBox(nextX, nextZ, padded)) {
                const cx = (padded.minX + padded.maxX) * 0.5;
                const cz = (padded.minZ + padded.maxZ) * 0.5;
                const tryX = !isPointInBox(nextX, playerZ, padded);
                const tryZ = !isPointInBox(playerX, nextZ, padded);
                if (tryX && !tryZ) {
                  nextZ = playerZ;
                } else if (tryZ && !tryX) {
                  nextX = playerX;
                } else {
                  const dxS = Math.abs(playerX - cx) / Math.max(0.01, padded.maxX - padded.minX);
                  const dzS = Math.abs(playerZ - cz) / Math.max(0.01, padded.maxZ - padded.minZ);
                  if (dxS > dzS) nextX = playerX;
                  else nextZ = playerZ;
                }
              }
            }
          }
        } else if (activeFloor === 'floor5') {
          if (!doorBreached && playerZ <= ROOM_HALF_D + 0.05 && nextZ > ROOM_HALF_D - 0.16) {
            nextZ = ROOM_HALF_D - 0.16;
          }
          if (!isCrouching && !underLowObstacle && isPointInBox(nextX, nextZ, office.lowBeamZone)) {
            if (!isPointInBox(nextX, playerZ, office.lowBeamZone)) nextZ = playerZ;
            else if (!isPointInBox(playerX, nextZ, office.lowBeamZone)) nextX = playerX;
            else {
              nextX = playerX;
              nextZ = playerZ;
            }
          }
          if (!isCrouching) {
            const deskPad = PLAYER_RADIUS * 0.8;
            for (const shelter of office.shelters) {
              const padded: AxisBox = {
                id: shelter.id,
                minX: shelter.minX - deskPad,
                maxX: shelter.maxX + deskPad,
                minZ: shelter.minZ - deskPad,
                maxZ: shelter.maxZ + deskPad,
              };
              const wasInside = isPointInBox(playerX, playerZ, padded);
              if (!wasInside && isPointInBox(nextX, nextZ, padded)) {
                const cx = (padded.minX + padded.maxX) * 0.5;
                const cz = (padded.minZ + padded.maxZ) * 0.5;
                const tryX = !isPointInBox(nextX, playerZ, padded);
                const tryZ = !isPointInBox(playerX, nextZ, padded);
                if (tryX && !tryZ) {
                  nextZ = playerZ;
                } else if (tryZ && !tryX) {
                  nextX = playerX;
                } else {
                  const dxS = Math.abs(playerX - cx) / Math.max(0.01, padded.maxX - padded.minX);
                  const dzS = Math.abs(playerZ - cz) / Math.max(0.01, padded.maxZ - padded.minZ);
                  if (dxS > dzS) nextX = playerX;
                  else nextZ = playerZ;
                }
              }
            }
          }
        } else if (activeFloor === 'floor4') {
          if (!isCrouching && !underLowObstacle && isPointInBox(nextX, nextZ, floor4.lowDuctZone)) {
            if (!isPointInBox(nextX, playerZ, floor4.lowDuctZone)) nextZ = playerZ;
            else if (!isPointInBox(playerX, nextZ, floor4.lowDuctZone)) nextX = playerX;
            else {
              nextX = playerX;
              nextZ = playerZ;
            }
          }
        } else if (activeFloor === 'floor3') {
          if (!isCrouching && !underLowObstacle && isPointInBox(nextX, nextZ, floor3.crawlTableZone)) {
            if (!isPointInBox(nextX, playerZ, floor3.crawlTableZone)) nextZ = playerZ;
            else if (!isPointInBox(playerX, nextZ, floor3.crawlTableZone)) nextX = playerX;
            else {
              nextX = playerX;
              nextZ = playerZ;
            }
          }
        } else if (activeFloor === 'floor2') {
          // Block crossing partition fire doorway until extinguished with APAR
          if (
            !flags.fireExtinguished &&
            Math.abs(nextZ) < 1.15 &&
            ((playerX <= -1.45 && nextX > -1.75) || (playerX >= -1.75 && nextX < -1.45))
          ) {
            nextX = playerX;
          }
        } else if (activeFloor === 'floor1') {
          if (
            !flags.mainDoorOpened &&
            playerX >= floor1.mainExitDoorLineX &&
            nextX < floor1.mainExitDoorLineX + 0.25
          ) {
            nextX = Math.max(nextX, floor1.mainExitDoorLineX + 0.25);
          }
        }

        const resolved = resolveWalkablePosition3D(
          playerX,
          groundY,
          playerZ,
          nextX,
          nextZ,
          PLAYER_RADIUS,
          activeWalkableZones,
          activeSolidObstacles,
        );
        let resolvedX = resolved.x;
        let resolvedZ = resolved.z;
        let resolvedGroundY = resolved.y;

        if (!isStudentSession && activeFloor === 'floor5' && !isCrouching) {
          const chX = office.chairGroup.position.x;
          const chZ = office.chairGroup.position.z;
          const cdx = resolvedX - chX;
          const cdz = resolvedZ - chZ;
          const cDist = Math.hypot(cdx, cdz);
          const minChairDist = 0.58;
          if (cDist > 0.001 && cDist < minChairDist) {
            const push = minChairDist - cDist;
            const pushed = resolveWalkablePosition3D(
              resolvedX,
              resolvedGroundY,
              resolvedZ,
              resolvedX + (cdx / cDist) * push,
              resolvedZ + (cdz / cDist) * push,
              PLAYER_RADIUS,
              activeWalkableZones,
              activeSolidObstacles,
            );
            resolvedX = pushed.x;
            resolvedZ = pushed.z;
            resolvedGroundY = pushed.y;
          }
        }

        const stepDist = Math.hypot(resolvedX - playerX, resolvedZ - playerZ);
        const moveDist3D = Math.hypot(
          resolvedX - playerX,
          resolvedGroundY - groundY,
          resolvedZ - playerZ,
        );
        if (isPlayingActive && !workActive && moveDist3D > 0 && moveDist3D < 2.0) {
          const prevDist = distanceTraveled;
          distanceTraveled += moveDist3D;
          splitTimes = recordSplitPoint(splitTimes, prevDist, distanceTraveled, elapsed, 10);
        }
        playerX = resolvedX;
        playerZ = resolvedZ;
        groundY = resolvedGroundY;

        const prevFloor = activeFloor;
        activeFloor = isStudentSession ? 'floor1' : getFloorFromY(groundY);
        if (FLOOR_RANK[activeFloor] > FLOOR_RANK[highestFloorReached]) {
          highestFloorReached = activeFloor;
        }

        if (isStudentSession) {
          // Trigger Corridor & Hazard Quiz cleanly when crossing into West School Wing
          if (
            playerX < 6.0 &&
            Math.abs(playerZ) < 1.75 &&
            callbacksRef.current.onQuizTrigger &&
            !quizzedFloors.has('floor3')
          ) {
            quizzedFloors.add('floor3');
            window.setTimeout(() => {
              if (!disposed && !ended && modeRef.current === 'playing') {
                callbacksRef.current.onQuizTrigger?.('floor3');
              }
            }, 340);
          }
        } else if (activeFloor !== prevFloor && !visitedFloors.has(activeFloor)) {
          visitedFloors.add(activeFloor);
          const toast = getFloorLessonToast(activeFloor);
          if (toast) {
            zoneLesson = toast;
            zoneLessonTimer = 5.6;
          }
          if (activeFloor === 'floor4') {
            radio.triggerOnce('f4_entry', RADIO_MESSAGES.floor4Entry, 'info', 'chime', 7000);
          } else if (activeFloor === 'floor3') {
            if (scenId === 'chapter1') {
              finishRun(true);
            } else {
              radio.triggerOnce('f3_entry', RADIO_MESSAGES.floor3Entry, 'info', 'chime', 7000);
              triggerHaptic([60, 40, 60]);
            }
          } else if (activeFloor === 'floor2') {
            radio.triggerOnce('f2_entry', RADIO_MESSAGES.floor2Entry, 'info', 'chime', 7000);
          } else if (activeFloor === 'floor1') {
            if (scenId === 'chapter2') {
              finishRun(true);
            } else {
              radio.triggerOnce('f1_entry', RADIO_MESSAGES.floor1Entry, 'info', 'chime', 7000);
              triggerHaptic([60, 40, 60]);
            }
          }
          if (activeFloor === activeRunLayout.microEvents.earlyFlickerFloor) {
            const flickerAudioKey: RadioMessageKey | undefined =
              activeFloor === 'floor4'
                ? 'microFlicker_floor4'
                : activeFloor === 'floor3'
                  ? 'microFlicker_floor3'
                  : activeFloor === 'floor2'
                    ? 'microFlicker_floor2'
                    : undefined;
            radio.triggerOnce(
              `micro_flicker_${activeFloor}`,
              activeRunLayout.microEvents.flavorNote,
              'warning',
              'chime',
              5200,
              flickerAudioKey,
            );
          }
          if (callbacksRef.current.onQuizTrigger && !quizzedFloors.has(activeFloor)) {
            const arrivedFloorForQuiz = activeFloor;
            quizzedFloors.add(arrivedFloorForQuiz);
            window.setTimeout(() => {
              if (!disposed && !ended && modeRef.current === 'playing') {
                callbacksRef.current.onQuizTrigger?.(arrivedFloorForQuiz);
              }
            }, 340);
          }
        }
        if (zoneLessonTimer > 0 && isPlayingActive) {
          zoneLessonTimer = Math.max(0, zoneLessonTimer - dt);
          if (zoneLessonTimer <= 0) zoneLesson = null;
        }

        // Breadcrumb recording for smooth multi-floor stairwell & classroom NPC following
        const lastPt = playerTrail[playerTrail.length - 1];
        if (!lastPt || Math.hypot(playerX - lastPt.x, groundY - lastPt.y, playerZ - lastPt.z) >= 0.45) {
          if (playerTrail.length < 700) {
            playerTrail.push({ x: playerX, y: groundY, z: playerZ });
          } else {
            playerTrail.shift();
            playerTrail.push({ x: playerX, y: groundY, z: playerZ });
            for (const n of npcs) {
              if (n.trailCursor && n.trailCursor > 0) n.trailCursor -= 1;
            }
          }
        }

        if (stepDist > 0.0005 && onGround) {
          bobPhase += stepDist * (isCrouching ? 4.8 : 6.4);
          footstepAccum += stepDist;
          const stepSurface = resolveBuildingFootstepSurface(
            activeFloor,
            playerX,
            groundY,
            playerZ,
            activeWalkableZones,
            isStudentSession,
          );
          const strideThreshold =
            stepSurface === 'stairs' ? (isCrouching ? 0.72 : 0.6) : isCrouching ? 0.85 : 0.72;
          if (footstepAccum > strideThreshold) {
            footstepAccum = 0;
            const sprintingStep =
              !isCrouching && (keys.has('ShiftLeft') || keys.has('ShiftRight'));
            audio.playFootstep(isCrouching, stepSurface, sprintingStep);
          }
        }

        if (!onGround || jumpOffsetY > 0) {
          playerVy -= 10.8 * dt;
          jumpOffsetY += playerVy * dt;
          if (jumpOffsetY <= 0) {
            jumpOffsetY = 0;
            playerVy = 0;
            onGround = true;
          }
        }
      }

      const activeAssembly = isStudentSession ? school.assemblyZone : floor1.assemblyZone;
      const distToAssembly =
        isStudentSession || activeFloor === 'floor1'
          ? Math.hypot(playerX - activeAssembly.x, playerZ - activeAssembly.z)
          : (4 - FLOOR_RANK[activeFloor]) * 18 + Math.hypot(playerX - floor1.assemblyZone.x, playerZ - floor1.assemblyZone.z);

      if (
        isPlayingActive &&
        (isStudentSession || activeFloor === 'floor1') &&
        flags.mainDoorOpened &&
        distToAssembly <= activeAssembly.radius
      ) {
        finishRun(true);
      }

      // Prolog 3-point orientation detection (non-blocking during initial calm phase)
      if (isPlayingActive && !workActive && quake.phase === 'calm' && (isStudentSession || activeFloor === 'floor5')) {
        const prologShelters = isStudentSession ? school.shelters : office.shelters;
        const winLimitCheck = isStudentSession ? playerZ < -8.5 && playerX > 15.5 : playerZ < -1.85;
        const doorTargetX = isStudentSession ? school.doorBreachPos.x : 2.05;
        const doorTargetZ = isStudentSession ? school.doorBreachPos.z : 3.55;

        if (
          !prolog.inspectedDesk &&
          (inShelter ||
            prologShelters.some(
              (s) =>
                Math.hypot(
                  playerX - (s.minX + s.maxX) * 0.5,
                  playerZ - (s.minZ + s.maxZ) * 0.5,
                ) < 1.55,
            ))
        ) {
          prolog.inspectedDesk = true;
          audio.playNpcRescueChime();
        }
        if (!prolog.inspectedWindow && winLimitCheck) {
          prolog.inspectedWindow = true;
          audio.playNpcRescueChime();
        }
        if (!prolog.inspectedDoor && Math.hypot(playerX - doorTargetX, playerZ - doorTargetZ) < 1.65) {
          prolog.inspectedDoor = true;
          audio.playNpcRescueChime();
        }
        if (
          !focusBonusAwarded &&
          prolog.inspectedDesk &&
          prolog.inspectedWindow &&
          prolog.inspectedDoor
        ) {
          focusBonusAwarded = true;
          addFocus(8);
        }
      }

      // =====================================================================
      // STEP NPC COMPANIONS & VISUAL RIGS (Building Adults OR School Classmates)
      // =====================================================================
      npcPanicGlobalCooldown = Math.max(0, npcPanicGlobalCooldown - dt);
      if (activeNpcBubble) {
        activeNpcBubble.ttl -= dt;
        if (activeNpcBubble.ttl <= 0) {
          activeNpcBubble = null;
        }
      }
      if (isPlayingActive && (smokeEval.needsCrouch || inFireBurn || inWire || inLobbyShock)) {
        const nearbyFollower = npcs.find(
          (n) =>
            n.status === 'following' &&
            n.floor === activeFloor &&
            Math.hypot(playerX - n.x, playerZ - n.z) < 7.5,
        );
        if (nearbyFollower) {
          tryEmitNpcDialogue(
            nearbyFollower,
            inFireBurn ? 'fire_hazard' : inWire || inLobbyShock ? 'electric_hazard' : 'smoke_hazard',
            'normal',
            3.6,
          );
        }
      }
      let npcLoopIdx = 0;
      for (const npc of npcs) {
        npcLoopIdx += 1;
        const entry = npcRigs.get(npc.id);
        if (!entry) continue;
        const childRig = isStudentSession ? studentNpcRigs.get(npc.id) : undefined;
        const activeNpcRig = childRig ?? entry.rig;
        if (isStudentSession) {
          entry.rig.setVisible(false);
        } else {
          studentNpcRigs.get(npc.id)?.setVisible(false);
        }
        const npcNearFloor =
          isStudentSession ||
          npc.status !== 'trapped' ||
          Math.abs(FLOOR_RANK[npc.floor] - FLOOR_RANK[cullFloor]) <= 1;
        const visible = npc.status !== 'safe' && npcNearFloor;
        activeNpcRig.setVisible(visible);
        entry.marker.visible = visible && (npc.status === 'trapped' || npc.status === 'injured');

        if (!visible) continue;

        let moved = false;
        let coworkerTrappedPose: 'none' | 'crouch_cover' | 'point_lift' | undefined;
        if (!isStudentSession && npc.id === 'npc-1' && npc.status === 'trapped') {
          // Keep npc-1 at its randomized spawn coordinate (Ruang Rapat / Kantor Timur / Dekat Jendela Utara)
          // instead of snapping back to a hardcoded desk coordinate.
          const homeNpc1 = activeRunLayout.buildingNpcs['npc-1'];
          const goalX = homeNpc1.x;
          const goalZ = homeNpc1.z;
          const goalYaw = homeNpc1.yaw;
          coworkerTrappedPose =
            workActive || quake.phase === 'calm'
              ? 'none'
              : 'crouch_cover';

          const coworkerNode = interactables.find((n) => n.id === 'npc-1-f5');
          const waitingForPlayerRescue =
            coworkerNode?.status === 'in_progress' ||
            Math.hypot(playerX - npc.x, playerZ - npc.z) < 2.25;
          if (isPlayingActive && !waitingForPlayerRescue) {
            const dx = goalX - npc.x;
            const dz = goalZ - npc.z;
            const dist = Math.hypot(dx, dz);
            if (dist > 0.12) {
              const step = Math.min(dist, 2.2 * dt);
              const safeNpc1 = resolveWalkablePosition3D(
                npc.x,
                npc.y,
                npc.z,
                npc.x + (dx / dist) * step,
                npc.z + (dz / dist) * step,
                0.24,
                activeWalkableZones,
                activeSolidObstacles,
              );
              moved = Math.hypot(safeNpc1.x - npc.x, safeNpc1.z - npc.z) > 0.002;
              npc.x = safeNpc1.x;
              npc.y = safeNpc1.y;
              npc.z = safeNpc1.z;
              npc.yaw = dampAngleRad(npc.yaw, Math.atan2(-dx, -dz), 10, dt);
            } else {
              npc.yaw = dampAngleRad(npc.yaw, goalYaw, 8, dt);
            }
          } else if (isPlayingActive && waitingForPlayerRescue) {
            npc.yaw = dampAngleRad(npc.yaw, Math.atan2(-(playerX - npc.x), -(playerZ - npc.z)), 9, dt);
          }
          if (coworkerNode) {
            coworkerNode.x = npc.x;
            coworkerNode.z = npc.z;
          }
        } else if (isPlayingActive && npc.status !== 'trapped') {
          if (area === 'courtyard') {
            npc.hp = Math.min(100, npc.hp + dt * 2.5);
          }
          const prevNpcStatus = npc.status;
          const stepRes = stepNpcCompanion3D(
            npc,
            playerX,
            groundY,
            playerZ,
            charYaw,
            !isStudentSession && aftershockActive && area !== 'courtyard',
            isProtectingHead || isCrouching,
            dt,
            activeWalkableZones,
            activeSolidObstacles,
            playerTrail,
          );
          if (prevNpcStatus !== 'injured' && npc.status === 'injured') {
            const pan = computeSpatialAudioPan(playerX, playerZ, charYaw, npc.x, npc.z);
            const voice = getNpcVoiceProfile(npc.id, isStudentSession);
            audio.playNpcPanicReaction(voice.gender, 'shout', pan, voice.voiceSeed);
            npcPanicGlobalCooldown = Math.max(npcPanicGlobalCooldown, 1.4);
            recordTimeline(
              'mistake',
              `${npc.name} Terluka Saat Susulan`,
              isMobileTouchLayout()
                ? 'Tidak berlindung saat gempa susulan — hampiri & tahan tombol Aksi untuk menstabilkan'
                : 'Tidak berlindung saat gempa susulan — hampiri & tahan [F] untuk menstabilkan',
              8,
            );
          }
          moved = stepRes.moved;
        }

        const npcOnStairwell =
          !isStudentSession &&
          ((Math.abs(npc.x) > 4.55 && npc.z >= 3.6 && npc.z <= 8.5) ||
            allWalkableZones.some(
              (wz) =>
                Boolean(wz.rampAxis) &&
                npc.x >= wz.minX - 0.35 &&
                npc.x <= wz.maxX + 0.35 &&
                npc.z >= wz.minZ - 0.35 &&
                npc.z <= wz.maxZ + 0.35,
            ));
        const npcUnderLow = isStudentSession
          ? isPointUnderLowHazard(npc.x, npc.z, [school.lowCeilingZone], 0.45)
          : !npcOnStairwell &&
            Math.abs(npc.x) < 4.5 &&
            ((npc.floor === 'floor5' && isPointUnderLowHazard(npc.x, npc.z, [office.lowBeamZone], 0.45)) ||
              (npc.floor === 'floor4' && isPointUnderLowHazard(npc.x, npc.z, [floor4.lowDuctZone], 0.45)) ||
              (npc.floor === 'floor3' && isPointUnderLowHazard(npc.x, npc.z, [floor3.crawlTableZone], 0.45)));

        const victimPose =
          npc.status === 'trapped'
            ? isStudentSession
              ? quake.isShakingHazard
                ? 'crouch_cover'
                : 'none'
              : npc.id === 'npc-1'
                ? moved
                  ? 'none'
                  : coworkerTrappedPose ?? 'crouch_cover'
                : npc.id === 'npc-2'
                  ? 'injured_sit'
                  : npc.id === 'npc-3' || npc.id === 'npc-7' || npc.id === 'npc-8' || npc.id === 'npc-10'
                    ? 'crouch_cover'
                    : npc.id === 'npc-4'
                      ? 'crawl_injured'
                      : 'injured_sit'
            : 'none';

        const npcIsInjured =
          npc.status === 'injured' ||
          npc.hp < 70 ||
          (!isStudentSession &&
            (npc.id === 'npc-2' ||
              npc.id === 'npc-3' ||
              npc.id === 'npc-4' ||
              npc.id === 'npc-5' ||
              npc.id === 'npc-6' ||
              npc.id === 'npc-9'));
        const npcInCourtyard = isStudentSession
          ? npc.x < -5.2
          : npc.floor === 'floor1' && npc.x < -4.8;
        const distToPlayerForPanic = Math.hypot(playerX - npc.x, playerZ - npc.z);
        const curPanic = npcPanicLevels.get(npc.id) ?? (npc.role === 'panicked' ? 76 : npc.status === 'trapped' ? 58 : 28);
        const nextPanic = computeNpcPanicStep({
          current: curPanic,
          role: npc.role ?? 'support',
          quakeIntensity: effectiveIntensity,
          aftershockActive,
          inSafeZone: npcInCourtyard,
          nearHazard: Boolean(inSteam || inDynSteamJet || inFireBurn || inWire || inLobbyShock),
          playerDist: distToPlayerForPanic,
          isRescued: npc.status !== 'trapped',
          dt,
        });
        npcPanicLevels.set(npc.id, nextPanic);
        const npcPanic = !npcInCourtyard && (effectiveIntensity > 0.32 || aftershockActive || nextPanic >= 68);
        const visKey = `${isStudentSession ? 's' : 'b'}:${npc.id}`;
        let vis = npcVisualStates.get(visKey);
        const jumpDist = vis
          ? Math.hypot(npc.x - vis.x, npc.z - vis.z) + Math.abs(npc.y - vis.y)
          : 999;
        if (!vis || jumpDist > 4.2) {
          vis = {
            x: npc.x,
            y: npc.y,
            z: npc.z,
            yaw: npc.yaw,
            speed: 0,
            moveHold: moved ? 0.14 : 0,
          };
          npcVisualStates.set(visKey, vis);
        } else {
          vis.x = THREE.MathUtils.damp(vis.x, npc.x, 12.5, dt);
          vis.y = THREE.MathUtils.damp(vis.y, npc.y, 14.0, dt);
          vis.z = THREE.MathUtils.damp(vis.z, npc.z, 12.5, dt);
          vis.yaw = dampAngleRad(vis.yaw, npc.yaw, 9.5, dt);
          if (moved) {
            vis.moveHold = 0.14;
          } else {
            vis.moveHold = Math.max(0, vis.moveHold - dt);
          }
          const distToPlayer = Math.hypot(playerX - npc.x, playerZ - npc.z);
          const targetAnimSpeed = computeNpcTargetSpeed({
            moved: moved || vis.moveHold > 0.02,
            isInjured: npcIsInjured,
            aftershockActive,
            inCourtyard: npcInCourtyard,
            distToTarget: distToPlayer,
            roleSpeedMult: npc.roleSpeedMult,
          });
          vis.speed = THREE.MathUtils.damp(vis.speed, targetAnimSpeed, 8.5, dt);
        }

        const smoothMoving = moved || vis.moveHold > 0.02 || vis.speed > 0.32;
        activeNpcRig.root.position.set(vis.x, vis.y, vis.z);
        activeNpcRig.root.rotation.y = vis.yaw;
        activeNpcRig.update({
          dt,
          speed: vis.speed,
          isMoving: smoothMoving,
          stumbling: !npcInCourtyard && aftershockActive && !npc.isProtecting,
          isInjured: npcIsInjured,
          isCrouching:
            !npcOnStairwell &&
            !npcInCourtyard &&
            (npc.status === 'crouching' || npcUnderLow || effectiveIntensity > 0.42 || aftershockActive),
          inShelter: false,
          isHoldingOn: false,
          isProtectingHead:
            !npcInCourtyard &&
            (npc.isProtecting || npcUnderLow || npc.status === 'crouching' || npcPanic),
          isPushingDoor: false,
          breachPulse: totalTime * (npcPanic ? 3.2 : 2.1),
          shakeIntensity: npcInCourtyard ? effectiveIntensity * 0.35 : effectiveIntensity,
          trappedPose: victimPose,
        });

        if (entry.marker.visible) {
          entry.marker.position.set(vis.x, vis.y + 0.03, vis.z);
          const pulse = 1 + Math.sin(totalTime * (npcIsInjured ? 6.5 : 4.5)) * (npcIsInjured ? 0.18 : 0.12);
          entry.marker.scale.setScalar(pulse);
          const mMat = entry.marker.material as THREE.MeshBasicMaterial;
          if (mMat && mMat.color) {
            mMat.color.setHex(
              npcIsInjured
                ? colorblindModeRef.current ? 0xe69f00 : 0xf97316
                : colorblindModeRef.current ? 0x56b4e9 : 0x38bdf8,
            );
          }
        }

        // Periodic acoustic panic vocalization / distress call (staggered to avoid simultaneous screaming)
        if (
          isPlayingActive &&
          (npcPanic || (npc.status === 'trapped' && Math.hypot(playerX - npc.x, playerZ - npc.z) < 6.5))
        ) {
          const prevTimer = npcPanicTimers.get(npc.id);
          const timer =
            prevTimer === undefined
              ? 1.0 + npcLoopIdx * 0.85 + Math.random() * 2.0
              : prevTimer - dt;
          if (timer <= 0) {
            if (npcPanicGlobalCooldown <= 0) {
              npcPanicTimers.set(npc.id, 4.6 + Math.random() * 4.2);
              const dist = Math.hypot(playerX - npc.x, playerZ - npc.z);
              if (dist < 15.0) {
                const pan = computeSpatialAudioPan(playerX, playerZ, charYaw, npc.x, npc.z);
                const voice = getNpcVoiceProfile(npc.id, isStudentSession);
                const type: NpcPanicType =
                  npc.status === 'trapped'
                    ? 'call'
                    : effectiveIntensity > 0.65
                      ? Math.random() < 0.72
                        ? 'shout'
                        : 'gasp'
                      : Math.random() < 0.55
                        ? 'gasp'
                        : 'pant';
                audio.playNpcPanicReaction(voice.gender, type, pan, voice.voiceSeed);
                npcPanicGlobalCooldown = 1.65 + Math.random() * 1.35;
                if (dist < 10.0) {
                  const dlgTrigger: NpcDialogueTrigger =
                    npc.status === 'trapped'
                      ? effectiveIntensity > 0.35
                        ? 'trapped_quake'
                        : 'trapped_calm'
                      : npc.status === 'injured'
                        ? 'injured_slow'
                        : aftershockActive || effectiveIntensity > 0.48
                          ? 'aftershock_duck'
                          : 'stairs_reminder';
                  tryEmitNpcDialogue(npc, dlgTrigger, 'normal', 3.7);
                }
              }
            } else {
              npcPanicTimers.set(npc.id, 0.45 + Math.random() * 0.55);
            }
          } else {
            npcPanicTimers.set(npc.id, timer);
          }
        }
      }

      // Solid actor-to-actor separation (Player <-> NPCs & NPC <-> NPC) on the same floor, followed by walkable re-clamp
      if (isPlayingActive && npcs.length > 0) {
        const bActors = [
          { x: playerX, z: playerZ, y: groundY, radius: PLAYER_RADIUS, immovable: workActive },
          ...npcs.map((n) => ({
            x: n.x,
            z: n.z,
            y: n.y,
            radius: 0.3,
            immovable: n.status === 'trapped',
          })),
        ];
        resolveActorSeparation(bActors, 1.1);
        if (!workActive) {
          const pClamp = resolveWalkablePosition3D(
            playerX,
            groundY,
            playerZ,
            bActors[0].x,
            bActors[0].z,
            PLAYER_RADIUS,
            activeWalkableZones,
            activeSolidObstacles,
          );
          playerX = pClamp.x;
          playerZ = pClamp.z;
          groundY = pClamp.y;
        }
        for (let i = 0; i < npcs.length; i++) {
          const n = npcs[i];
          if (n.status === 'trapped') continue;
          const nClamp = resolveWalkablePosition3D(
            n.x,
            n.y,
            n.z,
            bActors[i + 1].x,
            bActors[i + 1].z,
            0.3,
            activeWalkableZones,
            activeSolidObstacles,
          );
          n.x = nClamp.x;
          n.z = nClamp.z;
          n.y = nClamp.y;
        }
      }

      const activeDanger = isStudentSession
        ? getDangerZoneAt(playerX, playerZ, school.dangerZones)
        : activeFloor === 'floor5' && area === 'office'
          ? getDangerZoneAt(playerX, playerZ, office.dangerZones)
          : null;

      if (isPlayingActive) {
        const nextFocus = stepFocus({
          currentFocus: focus,
          dt,
          inShelter,
          isHoldingOn,
          isProtectingHead,
          isShakingHazard: quake.isShakingHazard,
          isAftershock: aftershockActive,
          isSprinting,
          isDarkEmergency: quake.powerState === 'emergency',
          inDangerZone: Boolean(
            activeDanger || inGlass || inSteam || inFireBurn || inLobbyShock || inWire,
          ),
          inCourtyard: area === 'courtyard',
        });
        focus = nextFocus;
        if (focus < minFocus) minFocus = focus;
      }
      const focusBlur = focus < 40 ? THREE.MathUtils.clamp((40 - focus) / 40, 0, 1) : 0;

      // =====================================================================
      // POOLED LIGHTING, FOG & PARTICLES ACROSS ALL FLOORS
      // =====================================================================
      const frameDmgProfile = computeEarthquakeDamageProfile(
        targetMagnitudeRef.current,
        quake.phase,
        quake.phaseProgress,
      );
      let mainPowerMult = 1.0;
      const isMicroFlickerFloor =
        !isStudentSession &&
        activeFloor === activeRunLayout.microEvents.earlyFlickerFloor &&
        elapsed >= 45.0 &&
        activePowerState !== 'emergency';
      if (activePowerState === 'flicker' || isMicroFlickerFloor) {
        const f1 = Math.sin(totalTime * 29.0);
        const f2 = Math.cos(totalTime * 47.0 + 1.2);
        const dropFloor = Math.max(0.05, 0.55 - frameDmgProfile.powerFlickerDepth * 0.5);
        mainPowerMult = f1 * f2 > -0.35 + frameDmgProfile.powerFlickerDepth * 0.28 ? 0.88 + 0.12 * f1 : dropFloor;
      } else if (activePowerState === 'emergency' || elevatorWarningTimer > 5.0) {
        mainPowerMult = 0.0;
      }

      const lightBaseY = groundY;
      office.mainLight.position.set(
        isStudentSession ? playerX : 0,
        isStudentSession ? lightBaseY + 2.42 : lightBaseY + 2.75,
        isStudentSession ? playerZ : activeFloor === 'floor5' ? 0.4 : 2.0,
      );
      office.emergencyLight.position.set(
        activeFloor === 'floor5' ? 2.05 : 0,
        lightBaseY + 2.75,
        activeFloor === 'floor5' ? 3.05 : 4.8,
      );

      const isBlackoutMode = !isStudentSession && challengeModeRef.current === 'blackout';
      if (isStudentSession) {
        hemiLight.intensity = THREE.MathUtils.damp(hemiLight.intensity, 0.96, 8, dt);
      }
      office.mainLight.intensity = THREE.MathUtils.damp(
        office.mainLight.intensity,
        area === 'courtyard'
          ? 0
          : isStudentSession
            ? 7.5
            : isNightAftershockMode
              ? 0
              : (isBlackoutMode ? 1.5 : 15) * (activeFloor === 'floor5' ? mainPowerMult : 0.72),
        18,
        dt,
      );
      const nightFlickerDip =
        isNightAftershockMode && aftershockActive
          ? 0.42 * Math.abs(Math.sin(totalTime * 19.5))
          : 0;
      const emergencyTarget = isStudentSession
        ? 0
        : isNightAftershockMode
          ? Math.max(1.25, 2.35 + Math.sin(totalTime * 2.4) * 0.35 - nightFlickerDip)
          : activePowerState === 'emergency'
            ? (isBlackoutMode ? 3.8 : 7.2) + Math.sin(totalTime * 2.2) * 0.5
            : activePowerState === 'flicker'
              ? isBlackoutMode ? 2.0 : 1.5
              : isBlackoutMode ? 2.4 : 0.0;
      office.emergencyLight.intensity = THREE.MathUtils.damp(
        office.emergencyLight.intensity,
        emergencyTarget,
        8,
        dt,
      );

      office.deskLampBulbMat.emissiveIntensity = isNightAftershockMode
        ? 0
        : (isBlackoutMode ? 0.35 : 2.2) * mainPowerMult;
      office.pendants.forEach((p) => {
        p.emissiveMat.emissiveIntensity = isNightAftershockMode
          ? 0
          : (isBlackoutMode ? 0.28 : 2.3) * mainPowerMult;
      });
      office.emergencyGlowMat.emissiveIntensity = isNightAftershockMode
        ? Math.max(1.1, 1.75 - nightFlickerDip * 0.65)
        : activePowerState === 'emergency' || isBlackoutMode
          ? 2.8
          : 0.12;

      const decalTargetOpacity =
        !isStudentSession && activeFloor === 'floor5' && !workActive
          ? inShelter
            ? 0.82
            : quake.phase === 'p_wave' || quake.isShakingHazard
              ? 0.62
              : 0.28
          : 0;
      const shelterHex = colorblindModeRef.current ? 0x56b4e9 : 0x22c55e;
      const chevronHex = colorblindModeRef.current ? 0xf0e442 : 0x34d399;
      office.shelterDecalMats.forEach((m) => {
        m.color.setHex(shelterHex);
        m.opacity = THREE.MathUtils.damp(m.opacity, decalTargetOpacity, 5, dt);
      });

      const schoolDecalOpacity =
        isStudentSession && !doorBreached
          ? inShelter
            ? 0.82
            : quake.phase === 'p_wave' || quake.isShakingHazard
              ? 0.6
              : 0.28
          : 0;
      school.shelterDecalMats.forEach((m) => {
        m.color.setHex(shelterHex);
        m.opacity = THREE.MathUtils.damp(m.opacity, schoolDecalOpacity, 5, dt);
      });
      for (const ch of chevronMeshes) {
        ch.mat.color.setHex(chevronHex);
      }

      hemiLight.intensity = THREE.MathUtils.damp(
        hemiLight.intensity,
        isStudentSession
          ? area === 'courtyard' ? 1.05 : 0.88
          : isNightAftershockMode
            ? area === 'courtyard' ? 0.22 : 0.18
            : isBlackoutMode
              ? area === 'courtyard' ? 0.32 : 0.17
              : area === 'courtyard' ? 0.96 : activePowerState === 'emergency' ? 0.42 : 0.62,
        3.5,
        dt,
      );
      windowRimLight.intensity = THREE.MathUtils.damp(
        windowRimLight.intensity,
        isNightAftershockMode ? 0.12 : isBlackoutMode ? 0.24 : 0.95,
        3.5,
        dt,
      );

      // Update player/camera flashlight beam in blackout mode (toggle intensity only)
      flashlight.intensity = THREE.MathUtils.damp(
        flashlight.intensity,
        isBlackoutMode && currentMode === 'playing' ? (area === 'courtyard' ? 24 : 46) : 0,
        10,
        dt,
      );
      if (isBlackoutMode) {
        flashlight.position.set(camera.position.x, camera.position.y - 0.12, camera.position.z);
        camera.getWorldDirection(_camDir);
        flashlight.target.position.copy(camera.position).addScaledVector(_camDir, 7.5);
        flashlight.target.updateMatrixWorld();
      }

      const targetFogDensity =
        area === 'courtyard'
          ? (isNightAftershockMode ? 0.022 : isBlackoutMode ? 0.018 : 0.014) + frameDmgProfile.dustOpacity * 0.012
          : (isNightAftershockMode ? 0.029 : isBlackoutMode ? 0.025 : 0.02) + baseIntensity * 0.045 + frameDmgProfile.dustOpacity * 0.026;
      fog.density = THREE.MathUtils.damp(fog.density, targetFogDensity, 2.5, dt);
      const targetFogHex = isNightAftershockMode
        ? area === 'courtyard'
          ? 0x060b16
          : 0x100b10
        : isBlackoutMode
          ? 0x0a1322
          : area === 'courtyard'
            ? 0x162233
            : activePowerState === 'emergency'
              ? 0x1b1214
              : 0x161d28;
      _tmpFogColor.setHex(targetFogHex);
      fog.color.lerp(_tmpFogColor, Math.min(1, dt * 1.8));

      if (currentMode !== 'paused' && !isBriefing) {
        const dmgProfile = frameDmgProfile;

        // R2: Sync glass shatter & concrete crack/breach SFX once per tier escalation
        if (dmgProfile.activeGlassTier > prevActiveGlassTier) {
          prevActiveGlassTier = dmgProfile.activeGlassTier;
          if (currentMode === 'playing') {
            audio.playGlassShatter(0.68 + dmgProfile.activeGlassTier * 0.22);
          }
        }
        if (dmgProfile.activeWallTier > prevActiveWallTier) {
          prevActiveWallTier = dmgProfile.activeWallTier;
          if (currentMode === 'playing') {
            audio.playConcreteCrack(
              dmgProfile.showBreachHoles ? 1.85 : 0.78 + dmgProfile.activeWallTier * 0.24,
            );
          }
        }

        // R1 + Facade Dust: Indoor ceiling plaster dust & stronger aftershock courtyard facade plume
        const yardDustActive = area === 'courtyard' && (aftershockActive || quake.intensity > 0.25);
        const showDust = (area !== 'courtyard' && dmgProfile.dustOpacity > 0.03) || yardDustActive;
        plasterDustPoints.visible = showDust;
        if (showDust) {
          const targetDustAlpha = yardDustActive
            ? Math.min(0.62, 0.26 + quake.intensity * 0.42 + (aftershockActive ? 0.16 : 0))
            : Math.min(0.46, dmgProfile.dustOpacity * 0.44);
          plasterDustMat.opacity = targetDustAlpha;
          const dAttr = plasterDustGeo.attributes.position as THREE.BufferAttribute;
          const dArr = dAttr.array as Float32Array;
          const swayX = yardDustActive ? -1.45 - quake.intensity * 2.2 : noise.x * 3.5;
          const swayZ = noise.z * (yardDustActive ? 2.4 : 3.5);
          for (let i = 0; i < PLASTER_DUST_COUNT; i++) {
            const idx = i * 3;
            dArr[idx] += swayX * dt;
            dArr[idx + 1] -= plasterDustSpeeds[i] * (yardDustActive ? 0.55 : 0.65 + dmgProfile.dustOpacity * 1.1) * dt;
            dArr[idx + 2] += swayZ * dt;
            if (yardDustActive) {
              if (dArr[idx + 1] < 0.08 || dArr[idx] < -14.5) {
                dArr[idx] = -5.15 - Math.random() * 1.1;
                dArr[idx + 1] = 1.6 + Math.random() * 4.2;
                dArr[idx + 2] = (Math.random() - 0.5) * 10.5;
              }
            } else if (dArr[idx + 1] < groundY + 0.1 || dArr[idx + 1] > groundY + 3.25) {
              dArr[idx] = playerX + (Math.random() - 0.5) * 11;
              dArr[idx + 1] = groundY + 2.65 + Math.random() * 0.55;
              dArr[idx + 2] = playerZ + (Math.random() - 0.5) * 11;
            }
          }
          dAttr.needsUpdate = true;
        }

        if (isStudentSession) {
          // R3: Swaying School Hanging Fluorescent Lamps
          for (const lamp of school.swayingLamps) {
            const fx = noise.z * 85 + Math.sin(totalTime * 1.7) * quake.intensity * 0.38;
            const fz = -noise.x * 85 + Math.cos(totalTime * 2.0) * quake.intensity * 0.38;
            lamp.velX += (-12.5 * lamp.angleX - 0.65 * lamp.velX + fx) * dt;
            lamp.velZ += (-12.5 * lamp.angleZ - 0.65 * lamp.velZ + fz) * dt;
            lamp.angleX = THREE.MathUtils.clamp(lamp.angleX + lamp.velX * dt, -0.52, 0.52);
            lamp.angleZ = THREE.MathUtils.clamp(lamp.angleZ + lamp.velZ * dt, -0.52, 0.52);
            lamp.pivot.rotation.set(lamp.angleX, 0, lamp.angleZ);
          }
          // R4: Tilting wall notice boards / mading frames
          if (quake.intensity > 0.18 || dmgProfile.activeWallTier >= 2) {
            for (let wi = 0; wi < school.tiltingWalls.length; wi++) {
              const b = school.tiltingWalls[wi];
              const dir = wi % 2 === 0 ? 1 : -1;
              b.rotation.z = THREE.MathUtils.damp(
                b.rotation.z,
                dir * (0.04 + 0.085 * dmgProfile.scatterForceScale) + noise.rotZ * 1.4,
                2.2,
                dt,
              );
            }
          }
          // R5: Exterior courtyard lamp post tilt
          school.yardLampPivot.rotation.z = THREE.MathUtils.damp(
            school.yardLampPivot.rotation.z,
            -0.14 * dmgProfile.exteriorDamageScale,
            1.8,
            dt,
          );
          school.damageLayer.applyProfile(
            dmgProfile.activeWallTier,
            dmgProfile.activeGlassTier,
            dmgProfile.showBreachHoles,
          );
          if (quake.intensity > 0.14 || school.dynamicProps.some((p) => p.thrown && !p.settled)) {
            for (let pi = 0; pi < school.dynamicProps.length; pi++) {
              const dp = school.dynamicProps[pi];
              const ang = (pi * 2.39996) % (Math.PI * 2);
              stepDynamicScatterProp(
                dp,
                dt,
                noise.x,
                noise.z,
                noise.rotZ,
                quake.intensity,
                dmgProfile.scatterForceScale,
                dmgProfile.propScatterFraction,
                Math.cos(ang),
                Math.sin(ang),
              );
            }
          }
          // Falling ceiling tiles inside School classrooms & corridor
          if (dmgProfile.ceilingDropTarget > 0) {
            const targetDrops = Math.min(school.ceilingTiles.length, dmgProfile.ceilingDropTarget + 2);
            let fallenCount = 0;
            for (const ct of school.ceilingTiles) if (ct.fallen) fallenCount++;
            if (fallenCount < targetDrops && (quake.intensity > 0.25 || aftershockActive)) {
              const candidate = school.ceilingTiles[(fallenCount * 5 + 1) % school.ceilingTiles.length];
              if (candidate && !candidate.fallen) {
                candidate.fallen = true;
                candidate.velY = -0.38;
              }
            }
          }
          for (const t of school.ceilingTiles) {
            if (t.fallen && t.mesh.position.y > 0.05) {
              const prevY = t.mesh.position.y;
              t.velY -= 9.8 * dt;
              t.mesh.position.y = Math.max(0.04, t.mesh.position.y + t.velY * dt);
              if (t.mesh.position.y > 0.08) {
                t.mesh.rotation.x += t.rotSpeedX * dt;
                t.mesh.rotation.z += t.rotSpeedZ * dt;
              } else if (prevY > 0.05 && isPlayingActive) {
                const pan = computeSpatialAudioPan(playerX, playerZ, charYaw, t.mesh.position.x, t.mesh.position.z);
                audio.playCeilingTileDrop(pan, Math.max(0.45, effectiveIntensity));
              }
            }
          }
        } else {
          // Floor 5 dynamic quake props
          if (activeFloor === 'floor5' || activeFloor === 'floor4') {
            for (const p of office.pendants) {
              const forceX = noise.z * 92 + Math.sin(totalTime * 1.6) * quake.intensity * 0.45;
              const forceZ = -noise.x * 92 + Math.cos(totalTime * 1.9) * quake.intensity * 0.45;
              p.velX += (-12.5 * p.angleX - 0.65 * p.velX + forceX) * dt;
              p.velZ += (-12.5 * p.angleZ - 0.65 * p.velZ + forceZ) * dt;
              p.angleX = THREE.MathUtils.clamp(p.angleX + p.velX * dt, -0.58, 0.58);
              p.angleZ = THREE.MathUtils.clamp(p.angleZ + p.velZ * dt, -0.58, 0.58);
              p.pivot.rotation.set(p.angleX, 0, p.angleZ);
            }
          }

          office.damageLayer.applyProfile(
            dmgProfile.activeWallTier,
            dmgProfile.activeGlassTier,
            dmgProfile.showBreachHoles,
          );
          floor4.damageLayer.applyProfile(
            dmgProfile.activeWallTier,
            dmgProfile.activeGlassTier,
            dmgProfile.showBreachHoles,
          );
          floor3.damageLayer.applyProfile(
            dmgProfile.activeWallTier,
            dmgProfile.activeGlassTier,
            dmgProfile.showBreachHoles,
          );
          floor2.damageLayer.applyProfile(
            dmgProfile.activeWallTier,
            dmgProfile.activeGlassTier,
            dmgProfile.showBreachHoles,
          );
          floor1.damageLayer.applyProfile(
            dmgProfile.activeWallTier,
            dmgProfile.activeGlassTier,
            dmgProfile.showBreachHoles,
          );
          if (activeFloor === 'floor5' && (quake.intensity > 0.14 || office.dynamicProps.some((p) => p.thrown && !p.settled))) {
            for (let pi = 0; pi < office.dynamicProps.length; pi++) {
              const dp = office.dynamicProps[pi];
              const ang = (pi * 2.39996 + 0.7) % (Math.PI * 2);
              stepDynamicScatterProp(
                dp,
                dt,
                noise.x,
                noise.z,
                noise.rotZ,
                quake.intensity,
                dmgProfile.scatterForceScale,
                dmgProfile.propScatterFraction,
                Math.cos(ang),
                Math.sin(ang),
              );
            }
          }

          if (quake.intensity > 0.18 && activeFloor === 'floor5') {
            for (const prop of office.movableProps) {
              const slide = (quake.intensity - 0.16) * (0.28 / prop.mass) * dmgProfile.scatterForceScale;
              prop.velX += (noise.x * 18 * slide - prop.velX * 3.5) * dt;
              prop.velZ += (noise.z * 18 * slide - prop.velZ * 3.5) * dt;
              const maxOffset = (prop.mass > 1.7 ? 0.28 : 0.24) * Math.max(0.65, dmgProfile.scatterForceScale);
              prop.mesh.position.x = THREE.MathUtils.clamp(
                prop.mesh.position.x + prop.velX * dt,
                prop.homePos.x - maxOffset,
                prop.homePos.x + maxOffset,
              );
              prop.mesh.position.z = THREE.MathUtils.clamp(
                prop.mesh.position.z + prop.velZ * dt,
                prop.homePos.z - maxOffset,
                prop.homePos.z + maxOffset,
              );
              prop.mesh.rotation.z = prop.homeRot.z + noise.rotZ * (2.0 / Math.max(0.6, prop.mass)) * dmgProfile.scatterForceScale;
              prop.mesh.rotation.x = prop.homeRot.x + noise.rotX * (1.8 / Math.max(0.6, prop.mass)) * dmgProfile.scatterForceScale;
            }
            office.framedArt.rotation.z = THREE.MathUtils.damp(
              office.framedArt.rotation.z,
              0.08 + 0.14 * dmgProfile.scatterForceScale + noise.rotZ * 2.5,
              2.4,
              dt,
            );
            office.clockGroup.rotation.z = THREE.MathUtils.damp(
              office.clockGroup.rotation.z,
              -0.06 - 0.11 * dmgProfile.scatterForceScale + noise.rotZ * 1.8,
              2.2,
              dt,
            );
            if (!bookshelfSecured) {
              office.bookshelfGroup.rotation.z =
                office.bookshelfHomeRotZ +
                Math.max(0, (quake.intensity - 0.28) * 0.14 * dmgProfile.scatterForceScale) +
                Math.abs(noise.rotZ) * 1.4;
            }
          }

          office.windowCrackMesh.visible = dmgProfile.activeGlassTier >= 2;
          office.wallCracksGroup.visible = dmgProfile.activeWallTier >= 2;
          office.officeWindowShards.visible = dmgProfile.activeGlassTier >= 3;

          if (!flags.gasValveClosed && activeFloor === 'floor5') {
            const sp = office.steamEmitter.positions;
            const sv = office.steamEmitter.velocities;
            for (let i = 0; i < sp.length; i += 3) {
              sp[i] += sv[i] * dt;
              sp[i + 1] += sv[i + 1] * dt;
              sp[i + 2] += sv[i + 2] * dt;
              if (sp[i + 2] < 4.55 || sp[i + 1] > 2.5) {
                sp[i] = office.steamEmitter.origin.x + (Math.random() - 0.5) * 0.25;
                sp[i + 1] = office.steamEmitter.origin.y + (Math.random() - 0.5) * 0.2;
                sp[i + 2] = office.steamEmitter.origin.z;
              }
            }
            office.steamEmitter.points.geometry.attributes.position.needsUpdate = true;
          }

          const eSparkMat = office.elevatorSparkEmitter.points.material as THREE.PointsMaterial;
          if (elevatorSparkTimer > 0 && activeFloor === 'floor5') {
            eSparkMat.opacity = 0.95;
            const ep = office.elevatorSparkEmitter.positions;
            const ev = office.elevatorSparkEmitter.velocities;
            for (let i = 0; i < ep.length; i += 3) {
              ep[i] += ev[i] * dt;
              ep[i + 1] += ev[i + 1] * dt;
              ep[i + 2] += ev[i + 2] * dt;
              ev[i + 1] -= 6.5 * dt;
              if (ep[i + 1] < 0.08) {
                ep[i] = office.elevatorSparkEmitter.origin.x;
                ep[i + 1] = office.elevatorSparkEmitter.origin.y;
                ep[i + 2] = office.elevatorSparkEmitter.origin.z;
              }
            }
            office.elevatorSparkEmitter.points.geometry.attributes.position.needsUpdate = true;
          } else {
            eSparkMat.opacity = 0;
          }

          if (!isStudentSession && dmgProfile.ceilingDropTarget > 0) {
            const targetDrops = Math.min(office.ceilingTiles.length, dmgProfile.ceilingDropTarget);
            let fallenCount = 0;
            for (const ct of office.ceilingTiles) if (ct.fallen) fallenCount++;
            if (fallenCount < targetDrops) {
              const candidate = office.ceilingTiles[(fallenCount * 5 + 2) % office.ceilingTiles.length];
              if (candidate && !candidate.fallen) {
                candidate.fallen = true;
                candidate.velY = -0.35;
              }
            }
          }
          if (activeFloor === 'floor5' || activeFloor === 'floor4') {
            for (const t of office.ceilingTiles) {
              if (t.fallen && t.mesh.position.y > 0.05) {
                const prevY = t.mesh.position.y;
                t.velY -= 9.8 * dt;
                t.mesh.position.y = Math.max(0.04, t.mesh.position.y + t.velY * dt);
                if (t.mesh.position.y > 0.08) {
                  t.mesh.rotation.x += t.rotSpeedX * dt;
                  t.mesh.rotation.z += t.rotSpeedZ * dt;
                } else if (prevY > 0.05 && isPlayingActive && activeFloor === 'floor5') {
                  const pan = computeSpatialAudioPan(playerX, playerZ, charYaw, t.mesh.position.x, t.mesh.position.z);
                  audio.playCeilingTileDrop(pan, Math.max(0.45, effectiveIntensity));
                }
              }
            }
          }
          // Falling ceiling tiles on Floors 4, 3, 2, and 1
          const activeFloorTiles =
            activeFloor === 'floor4'
              ? floor4.ceilingTiles
              : activeFloor === 'floor3'
                ? floor3.ceilingTiles
                : activeFloor === 'floor2'
                  ? floor2.ceilingTiles
                  : activeFloor === 'floor1'
                    ? floor1.ceilingTiles
                    : null;
          if (activeFloorTiles) {
            if (dmgProfile.ceilingDropTarget > 0) {
              const targetDrops = Math.min(activeFloorTiles.length, dmgProfile.ceilingDropTarget);
              let fallenCount = 0;
              for (const ct of activeFloorTiles) if (ct.fallen) fallenCount++;
              if (fallenCount < targetDrops) {
                const candidate = activeFloorTiles[(fallenCount * 3 + 1) % activeFloorTiles.length];
                if (candidate && !candidate.fallen) {
                  candidate.fallen = true;
                  candidate.velY = -0.35;
                }
              }
            }
            for (const t of activeFloorTiles) {
              if (t.fallen && t.mesh.position.y > 0.05) {
                const prevY = t.mesh.position.y;
                t.velY -= 9.8 * dt;
                t.mesh.position.y = Math.max(0.04, t.mesh.position.y + t.velY * dt);
                if (t.mesh.position.y > 0.08) {
                  t.mesh.rotation.x += t.rotSpeedX * dt;
                  t.mesh.rotation.z += t.rotSpeedZ * dt;
                } else if (prevY > 0.05 && isPlayingActive) {
                  const pan = computeSpatialAudioPan(playerX, playerZ, charYaw, t.mesh.position.x, t.mesh.position.z);
                  audio.playCeilingTileDrop(pan, Math.max(0.45, effectiveIntensity));
                }
              }
            }
          }
          // Periodic dynamic electrical arc surge events scaled by magnitude & run variant
          if (
            currentMode === 'playing' &&
            ((activeFloor === 'floor4' && !flags.breakerF4Off) ||
              (activeFloor === 'floor2' && !flags.mcbShutOff) ||
              activeFloor === 'floor1')
          ) {
            arcBurstTimer -= dt * (aftershockActive ? 1.5 : 1.0);
            if (arcBurstTimer <= 0) {
              arcBurstTimer = activeRunVariant.arcIntervalSec;
              if (effectiveIntensity > 0.12 || aftershockActive || activeFloor === 'floor2' || activeFloor === 'floor1') {
                electricFlash = Math.max(electricFlash, 0.42);
                const arcSrcX = activeFloor === 'floor4' ? 4.35 : activeFloor === 'floor2' ? 2.4 : -7.95;
                const arcSrcZ = activeFloor === 'floor4' ? -3.2 : activeFloor === 'floor2' ? 5.85 : -0.15;
                audio.playElectricZap(computeSpatialAudioPan(playerX, playerZ, charYaw, arcSrcX, arcSrcZ));
              }
            }
          }

          // Floor 4 Breaker Sparks
          if (!flags.breakerF4Off && activeFloor === 'floor4') {
            const bp = floor4.breakerSparkEmitter.positions;
            const bv = floor4.breakerSparkEmitter.velocities;
            for (let i = 0; i < bp.length; i += 3) {
              bp[i] += bv[i] * dt;
              bp[i + 1] += bv[i + 1] * dt;
              bp[i + 2] += bv[i + 2] * dt;
              bv[i + 1] -= 5.2 * dt;
              if (bp[i + 1] < 0.08) {
                bp[i] = floor4.breakerSparkEmitter.origin.x;
                bp[i + 1] = floor4.breakerSparkEmitter.origin.y;
                bp[i + 2] = floor4.breakerSparkEmitter.origin.z;
              }
            }
            floor4.breakerSparkEmitter.points.geometry.attributes.position.needsUpdate = true;
          }

          // Floor 3 Steam & Stove Flames
          if (!flags.stoveF3Off) {
            floor3.stoveFireLight.intensity =
              activeFloor === 'floor3' ? 2.8 + Math.sin(totalTime * 21) * 0.75 + Math.cos(totalTime * 33) * 0.35 : 0;
            if (activeFloor === 'floor3') {
              floor3.stoveFlameGroup.children.forEach((burner, idx) => {
                const pulse = 0.92 + Math.sin(totalTime * 22 + idx * 1.9) * 0.14;
                burner.scale.set(1, pulse, 1);
              });
            }
          }
          if (!flags.valveF3Closed && activeFloor === 'floor3') {
            const sp3 = floor3.steamEmitter.positions;
            const sv3 = floor3.steamEmitter.velocities;
            for (let i = 0; i < sp3.length; i += 3) {
              sp3[i] += sv3[i] * dt;
              sp3[i + 1] += sv3[i + 1] * dt;
              sp3[i + 2] += sv3[i + 2] * dt;
              if (sp3[i] > -2.15 || sp3[i + 1] > 2.4) {
                sp3[i] = floor3.steamEmitter.origin.x + (Math.random() - 0.5) * 0.18;
                sp3[i + 1] = floor3.steamEmitter.origin.y + (Math.random() - 0.5) * 0.2;
                sp3[i + 2] = floor3.steamEmitter.origin.z + (Math.random() - 0.5) * 0.24;
              }
            }
            floor3.steamEmitter.points.geometry.attributes.position.needsUpdate = true;
          }

          // Floor 2 Fire & Sparks
          if (!flags.fireExtinguished) {
            floor2.fireLight.intensity = activeFloor === 'floor2' ? 4.6 + Math.sin(totalTime * 19) * 1.4 : 0;
            if (activeFloor === 'floor2') {
              const fp = floor2.fireEmitter.positions;
              const fv = floor2.fireEmitter.velocities;
              for (let i = 0; i < fp.length; i += 3) {
                fp[i] += fv[i] * dt;
                fp[i + 1] += fv[i + 1] * dt;
                fp[i + 2] += fv[i + 2] * dt;
                if (fp[i + 1] > 1.6) {
                  fp[i] = (Math.random() - 0.5) * 0.4;
                  fp[i + 1] = 0.1;
                  fp[i + 2] = (Math.random() - 0.5) * 1.3;
                }
              }
              floor2.fireEmitter.points.geometry.attributes.position.needsUpdate = true;
            }
          }
          if (!flags.mcbShutOff) {
            const pulse = Math.sin(totalTime * 35) * Math.cos(totalTime * 49);
            floor2.lobbySparkLight.intensity =
              activeFloor === 'floor2' ? (pulse > 0.1 ? 5.2 + Math.random() * 2.0 : 0.6) : 0;
            if (activeFloor === 'floor2') {
              const lp = floor2.lobbySparkEmitter.positions;
              const lv = floor2.lobbySparkEmitter.velocities;
              for (let i = 0; i < lp.length; i += 3) {
                lp[i] += lv[i] * dt;
                lp[i + 1] += lv[i + 1] * dt;
                lp[i + 2] += lv[i + 2] * dt;
                lv[i + 1] -= 5.6 * dt;
                if (lp[i + 1] < 0.05) {
                  lp[i] = floor2.lobbySparkEmitter.origin.x;
                  lp[i + 1] = floor2.lobbySparkEmitter.origin.y;
                  lp[i + 2] = floor2.lobbySparkEmitter.origin.z;
                  lv[i] = (Math.random() - 0.5) * 2.1;
                  lv[i + 1] = 0.8 + Math.random() * 2.0;
                  lv[i + 2] = (Math.random() - 0.5) * 2.1;
                }
              }
              floor2.lobbySparkEmitter.points.geometry.attributes.position.needsUpdate = true;
            }
          }

          // Floor 1 Wire Sparks (strictly disabled in Mode Anak & title screen)
          const arcPulse = Math.sin(totalTime * 37) * Math.cos(totalTime * 53);
          floor1.wireSparkLight.intensity =
            activeFloor === 'floor1' ? (arcPulse > 0.15 ? 5.5 + Math.random() * 2.2 : 0.4) : 0;
          if (activeFloor === 'floor1') {
            const wp = floor1.wireSparkEmitter.positions;
            const wv = floor1.wireSparkEmitter.velocities;
            for (let i = 0; i < wp.length; i += 3) {
              wp[i] += wv[i] * dt;
              wp[i + 1] += wv[i + 1] * dt;
              wp[i + 2] += wv[i + 2] * dt;
              wv[i + 1] -= 5.8 * dt;
              if (wp[i + 1] < 0.04) {
                wp[i] = floor1.wireSparkEmitter.origin.x;
                wp[i + 1] = floor1.wireSparkEmitter.origin.y;
                wp[i + 2] = floor1.wireSparkEmitter.origin.z;
                wv[i] = (Math.random() - 0.5) * 1.9;
                wv[i + 1] = 0.8 + Math.random() * 1.9;
                wv[i + 2] = (Math.random() - 0.5) * 1.9;
              }
            }
            floor1.wireSparkEmitter.points.geometry.attributes.position.needsUpdate = true;
          }
        }

        // Billowing falling plaster dust band anchored around current player elevation
        const dustProfile = computeDebrisDustProfile(effectiveIntensity, effectiveMagnitude);
        dustMat.opacity = dustProfile.ambientOpacity;
        dustMat.size = dustProfile.ambientSize;
        for (let i = 0; i < DUST_COUNT; i++) {
          const i3 = i * 3;
          dustPositions[i3] += (dustSpeeds[i3] * dustProfile.turbulence + noise.x * 18) * dt;
          dustPositions[i3 + 1] -= dustSpeeds[i3 + 1] * dustProfile.fallSpeed * dt;
          dustPositions[i3 + 2] += (dustSpeeds[i3 + 2] * dustProfile.turbulence + noise.z * 18) * dt;
          if (dustPositions[i3 + 1] < groundY - 0.3 || dustPositions[i3 + 1] > groundY + ROOM_HEIGHT + 0.6) {
            dustPositions[i3 + 1] = groundY + ROOM_HEIGHT;
            dustPositions[i3] = playerX + (Math.random() - 0.5) * 10.5;
            dustPositions[i3 + 2] = playerZ + (Math.random() - 0.5) * 10.5;
          }
        }
        dustGeo.attributes.position.needsUpdate = true;

        let anyBreachDust = false;
        for (let i = 0; i < BREACH_DUST_COUNT; i++) {
          if (breachDustLife[i] <= 0) continue;
          anyBreachDust = true;
          breachDustLife[i] -= dt;
          const i3 = i * 3;
          if (breachDustLife[i] <= 0) {
            breachDustPos[i3 + 1] = -20;
          } else {
            breachDustPos[i3] += breachDustVel[i3] * dt;
            breachDustPos[i3 + 1] += breachDustVel[i3 + 1] * dt;
            breachDustPos[i3 + 2] += breachDustVel[i3 + 2] * dt;
            breachDustVel[i3 + 1] -= 1.65 * dt;
            breachDustVel[i3] *= 0.96;
            breachDustVel[i3 + 2] *= 0.96;
          }
        }
        if (anyBreachDust) {
          breachDustGeo.attributes.position.needsUpdate = true;
        }
      }

      // Debris & danger zone damage
      if (isPlayingActive && (quake.isShakingHazard || corridorAftershockTimer > 0) && area !== 'courtyard') {
        debrisSpawnTimer -= dt;
        const baseInterval = THREE.MathUtils.lerp(1.85, 0.78, effectiveIntensity);
        const interval = baseInterval / Math.max(0.45, preset.debrisRateScale);
        if (debrisSpawnTimer <= 0) {
          debrisSpawnTimer = interval;
          spawnDebris(effectiveIntensity, activeFloor, area);
        }

        crackTimer -= dt;
        if (crackTimer <= 0) {
          crackTimer = 2.6 + Math.random() * 2.2;
          const wallSide = Math.random() < 0.5 ? -4.4 : 4.4;
          const crackZ = playerZ + (Math.random() - 0.5) * 3.0;
          const pan = computeSpatialAudioPan(playerX, playerZ, charYaw, wallSide, crackZ);
          audio.playConcreteCrack(0.85 + effectiveIntensity * 0.55, pan);
          const crackBurst = computeDebrisDustProfile(effectiveIntensity, effectiveMagnitude).plumeBurstCount;
          spawnRubbleDustBurst(
            THREE.MathUtils.clamp(playerX + (Math.random() - 0.5) * 3.2, -4.6, 4.6),
            groundY + ROOM_HEIGHT - 0.35,
            crackZ,
            crackBurst,
            1.6,
          );
          trauma = Math.min(1, trauma + Math.min(0.28, effectiveIntensity * 0.24));
        }

        creakTimer -= dt;
        if (creakTimer <= 0) {
          creakTimer = 1.9 + Math.random() * 2.0;
          const beamX = playerX + (Math.random() < 0.5 ? -3.5 : 3.5);
          const beamZ = playerZ + (Math.random() - 0.5) * 4.5;
          const pan = computeSpatialAudioPan(playerX, playerZ, charYaw, beamX, beamZ);
          audio.playSpatialCreak(pan, Math.max(0.38, effectiveIntensity));
        }

        lightRubbleTimer -= dt;
        if (lightRubbleTimer <= 0) {
          lightRubbleTimer = THREE.MathUtils.lerp(3.2, 1.4, effectiveIntensity) + Math.random() * 1.2;
          const rubbleX = playerX + (Math.random() - 0.5) * 5.0;
          const rubbleZ = playerZ + (Math.random() - 0.5) * 5.0;
          const pan = computeSpatialAudioPan(playerX, playerZ, charYaw, rubbleX, rubbleZ);
          const roll = Math.random();
          const material: RubbleMaterial =
            frameDmgProfile.activeGlassTier >= 2 && roll < 0.34
              ? 'glass_dust'
              : roll < 0.68
                ? 'plaster'
                : 'gravel';
          audio.playLightRubbleScatter(Math.max(0.4, effectiveIntensity), pan, material);
        }

        if (activeDanger && !inShelter && quake.intensity > 0.56) {
          dangerTickTimer += dt;
          if (dangerTickTimer >= 2.4) {
            dangerTickTimer = 0;
            const dmg = calculateDamage(7, inShelter, true, isCrouching, isHoldingOn, isProtectingHead);
            applyDamage(dmg, false);
            audio.playDebrisImpact(0.6);
          }
        } else {
          dangerTickTimer = Math.max(0, dangerTickTimer - dt * 0.5);
        }
      } else if (isPlayingActive && flags.evacuationOpen && area !== 'courtyard') {
        // Subtle post-quake settling trickles (flaking plaster / fine glass dust) indoors
        lightRubbleTimer -= dt * 0.42;
        if (lightRubbleTimer <= 0) {
          lightRubbleTimer = 4.6 + Math.random() * 4.4;
          const rubbleX = playerX + (Math.random() - 0.5) * 6.5;
          const rubbleZ = playerZ + (Math.random() - 0.5) * 6.5;
          const pan = computeSpatialAudioPan(playerX, playerZ, charYaw, rubbleX, rubbleZ);
          const mat: RubbleMaterial =
            frameDmgProfile.activeGlassTier >= 2 && Math.random() < 0.4 ? 'glass_dust' : 'plaster';
          audio.playLightRubbleScatter(0.28 + Math.random() * 0.14, pan, mat);
        }
      }

      if (currentMode !== 'paused' && !isBriefing) {
        for (const slot of debrisPool) {
          if (!slot.active) continue;
          if (slot.telegraph > 0) {
            slot.telegraph -= dt;
            const p = 1 - Math.max(0, slot.telegraph) / 0.78;
            slot.ring.scale.setScalar(1.38 - p * 0.42);
            (slot.ring.material as THREE.MeshBasicMaterial).opacity = 0.35 + p * 0.6;
            if (slot.telegraph <= 0) {
              slot.mesh.visible = true;
              slot.vy = -1.2;
            }
          } else {
            slot.vy -= 12.2 * dt;
            slot.y += slot.vy * dt;
            slot.mesh.position.y = Math.max(slot.floorY + 0.08, slot.y);
            slot.mesh.rotation.x += slot.rotSpeedX * dt;
            slot.mesh.rotation.z += slot.rotSpeedZ * dt;

            if (slot.y <= slot.floorY + 0.14) {
              slot.active = false;
              slot.mesh.visible = false;
              slot.ring.visible = false;
              audio.playDebrisImpact(0.85);
              trauma = Math.min(1, trauma + 0.16);

              const dist = Math.hypot(playerX - slot.x, playerZ - slot.z);
              if (isPlayingActive && Math.abs(groundY - slot.floorY) < 1.2 && dist < 1.15) {
                const dmg = calculateDamage(
                  slot.damage,
                  inShelter,
                  Boolean(activeDanger),
                  isCrouching,
                  isHoldingOn,
                  isProtectingHead,
                );
                applyDamage(dmg, true);
              }
            }
          }
        }
      }

      trauma = Math.max(0, trauma - dt * 1.45);
      damageFlash = Math.max(0, damageFlash - dt * 1.65);
      const lowHpPulse =
        health < 40 ? ((40 - health) / 40) * (0.24 + 0.12 * Math.sin(totalTime * 4.5)) : 0;
      const peakMagNorm = Math.max(0, Math.min(1, (effectiveMagnitude - 5.4) / 3.7));
      const peakIntNorm = Math.max(0, Math.min(1, (effectiveIntensity - 0.55) / 0.5));
      const peakEdgePulse =
        peakIntNorm * peakMagNorm * (0.14 + 0.08 * Math.abs(Math.sin(totalTime * 15.0)));
      if (damageVignetteRef.current) {
        damageVignetteRef.current.style.opacity = String(
          Math.min(0.84, Math.max(peakEdgePulse, damageFlash * 0.72 + lowHpPulse)),
        );
      }

      const audioIntensity = Math.max(baseIntensity, warnPreTremorIntensity * 0.65);
      audio.update(
        dt,
        area === 'courtyard' ? baseIntensity * 0.35 : audioIntensity,
        activePowerState,
        health,
        isPlayingActive,
        area === 'courtyard' ? effectiveMagnitude * 0.45 : effectiveMagnitude,
        isStudentSession ? 'school' : 'office',
      );

      const sirenActive = isPlayingActive && (flags.evacuationOpen || flags.alarmF4Pulled);
      const sirenVariant: SirenVariant = isStudentSession
        ? 'school_bell'
        : flags.alarmF4Pulled || aftershockActive
          ? 'klaxon_pulse'
          : 'office_warble';
      audio.updateEvacuationSiren(sirenActive, 0.22, area === 'courtyard', sirenVariant);

      if (isPlayingActive && area !== 'courtyard' && effectiveIntensity > 0.35) {
        hapticCooldown -= dt;
        if (hapticCooldown <= 0) {
          hapticCooldown = 0.38;
          triggerHaptic(Math.round(28 + effectiveIntensity * 65));
        }
      }

      visualGroundY = THREE.MathUtils.damp(visualGroundY, groundY, 20, dt);

      // Player Character Rig & Omnidirectional Free-Look Camera (1P locked at desk during work prolog)
      const activePlayerRig = isStudentSession ? studentCharacter : character;
      if (isStudentSession) {
        character.setVisible(false);
      } else {
        studentCharacter.setVisible(false);
      }
      const isThirdPerson = workActive ? false : cameraModeRef.current === 'third';
      if (prevCamMode !== cameraModeRef.current) {
        prevCamMode = cameraModeRef.current;
        camLookSnapped = false;
      }
      const targetBlend = isThirdPerson ? 1 : 0;
      const isPerspectiveTransitioning = Math.abs(camModeBlend - targetBlend) > 0.015;
      camModeBlend = camSnapped
        ? targetBlend
        : dampScalarExp(camModeBlend, targetBlend, 8.2, dt);
      const blendT = camModeBlend * camModeBlend * (3 - 2 * camModeBlend);
      const playerWorldY = visualGroundY + jumpOffsetY;
      activePlayerRig.root.position.set(playerX, playerWorldY, playerZ);

      let targetCharYaw = charYaw;
      if (!isThirdPerson) {
        targetCharYaw = yaw;
      } else if (isInteractingNow && activeNode) {
        const ix = activeNode.x - playerX;
        const iz = activeNode.z - playerZ;
        if (Math.hypot(ix, iz) > 0.05) {
          targetCharYaw = Math.atan2(-ix, -iz);
        }
      } else if (isPlayingActive && moveLen > 0.08 && !isHoldingOn) {
        const mvX = _forward.x * moveForward + _right.x * moveRight;
        const mvZ = _forward.z * moveForward + _right.z * moveRight;
        if (Math.hypot(mvX, mvZ) > 0.01) {
          targetCharYaw = Math.atan2(-mvX, -mvZ);
        }
      }

      let angleDiff = targetCharYaw - charYaw;
      while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
      while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
      charYaw += angleDiff * Math.min(1, 12 * dt);
      activePlayerRig.root.rotation.y = charYaw;
      if (isInteractingNow) {
        actionPulseTimer = 0;
      } else if (actionPulseTimer > 0) {
        actionPulseTimer = Math.max(0, actionPulseTimer - dt);
      }
      const hasActionFollowThrough = !isInteractingNow && actionPulseTimer > 0 && !isCrouching && onGround;
      const followProgress =
        hasActionFollowThrough && actionPulseDur > 0
          ? 0.72 + (1 - actionPulseTimer / actionPulseDur) * 0.28
          : undefined;
      activePlayerRig.update({
        dt,
        speed: moveLen > 0.1 ? moveSpeed : 0,
        isMoving: isPlayingActive && moveLen > 0.12,
        isAirborne: !onGround,
        jumpPhase: !onGround ? THREE.MathUtils.clamp(0.5 - (playerVy / 3.35) * 0.5, 0, 1) : undefined,
        stumbling,
        isEscorting: npcs.some(
          (n) => (n.status === 'following' || n.status === 'injured') && n.hp > 0,
        ),
        isCrouching,
        inShelter,
        isHoldingOn,
        isProtectingHead,
        isPushingDoor: isInteractingNow || hasActionFollowThrough,
        actionPose:
          isInteractingNow && activeNode
            ? getActionPoseForNodeType(activeNode.type)
            : hasActionFollowThrough
              ? actionPulsePose
              : activeNode
                ? getActionPoseForNodeType(activeNode.type)
                : 'push_door',
        actionProgress:
          isInteractingNow && activeNode
            ? activeNode.progress
            : followProgress,
        breachPulse: totalTime * 2.1,
        shakeIntensity: effectiveIntensity,
        trappedPose: workActive ? 'seated_work' : 'none',
      });

      const walkBob = onGround ? Math.sin(bobPhase) * (stumbling ? 0.055 : 0.022) : 0;
      const holdDamp = isHoldingOn ? 0.25 : 1.0;
      const layeredShake = computeLayeredCameraShake(
        totalTime,
        effectiveIntensity,
        trauma,
        effectiveMagnitude,
        holdDamp,
      );

      const panicPitch = focusBlur > 0.02 ? Math.cos(totalTime * 2.1) * 0.014 * focusBlur : 0;
      const panicRoll = focusBlur > 0.02 ? Math.sin(totalTime * 2.8) * 0.024 * focusBlur : 0;
      if (touchInputRef.current.zoomReset) {
        targetCamZoom = 1.12;
        touchInputRef.current.zoomReset = false;
      }
      if (touchInputRef.current.zoomDelta) {
        targetCamZoom = THREE.MathUtils.clamp(
          targetCamZoom + touchInputRef.current.zoomDelta,
          0.65,
          2.1,
        );
        touchInputRef.current.zoomDelta = 0;
      }
      camZoom = dampScalarExp(camZoom, targetCamZoom, 9.5, dt);
      const fov1P = 68 + (camZoom - 1.0) * 18;
      const fov3P = 68 + (camZoom - 1.0) * 10;
      const baseFov = THREE.MathUtils.lerp(fov1P, fov3P, blendT);
      const targetFov = THREE.MathUtils.clamp(baseFov - focusBlur * 4 + layeredShake.fovDelta, 52, 96);
      if (Math.abs(camera.fov - targetFov) > 0.08) {
        camera.fov = dampScalarExp(camera.fov, targetFov, 7.5, dt);
        camera.updateProjectionMatrix();
      }

      const cosP = Math.cos(pitch);
      const sinP = Math.sin(pitch);
      _camDir.set(-Math.sin(yaw) * cosP, sinP, -Math.cos(yaw) * cosP).normalize();
      _right.set(Math.cos(yaw), 0, -Math.sin(yaw)).normalize();

      // 1P eye pose
      const activeEyeHeight = workActive
        ? 1.18
        : eyeHeight * (isStudentSession ? getStudentGradeConfig(studentGradeRef.current).characterScale : 1);
      _g1pPos.set(playerX, playerWorldY + activeEyeHeight + walkBob, playerZ);
      _g1pLook.copy(_g1pPos).addScaledVector(_camDir, 4.5);

      if (blendT > 0.01) {
        const isPortrait = camera.aspect < 0.85;
        const childCamLift = isStudentSession ? getStudentGradeConfig(studentGradeRef.current).characterScale : 1;
        const wantCamCrouch = isCrouching || isHoldingOn;
        const wantCamCover = isHoldingOn || (isCrouching && isProtectingHead);
        if (camSnapped) {
          camCrouchBlend = wantCamCrouch ? 1 : 0;
          camCoverBlend = wantCamCover ? 1 : 0;
        } else {
          camCrouchBlend = dampScalarExp(
            camCrouchBlend,
            wantCamCrouch ? 1 : 0,
            wantCamCrouch ? 6.8 : 5.2,
            dt,
          );
          camCoverBlend = dampScalarExp(
            camCoverBlend,
            wantCamCover ? 1 : 0,
            wantCamCover ? 8.2 : 6.4,
            dt,
          );
        }
        computeSmoothCameraCrouchParams(
          camCrouchBlend,
          camCoverBlend,
          isPortrait,
          childCamLift,
          _camCrouchParams,
        );
        const shoulderY = playerWorldY + _camCrouchParams.shoulderYOffset;
        const targetDist = _camCrouchParams.baseDist * camZoom;
        const sideOffset = _camCrouchParams.sideOffset;

        _shoulder.set(playerX, shoulderY, playerZ);
        const heightLift = _camCrouchParams.heightLift;
        _g3pPos
          .copy(_shoulder)
          .addScaledVector(_right, sideOffset)
          .addScaledVector(_camDir, -targetDist)
          .addScaledVector(_up, heightLift);

        let maxCamY = groundY + ROOM_HEIGHT - 0.18;
        if (area !== 'courtyard') {
          const nearLowCeiling = isStudentSession
            ? isPointUnderLowHazard(playerX, playerZ, [school.lowCeilingZone], 0.42)
            : (activeFloor === 'floor5' && isPointUnderLowHazard(playerX, playerZ, [office.lowBeamZone], 0.42)) ||
              (activeFloor === 'floor4' && isPointUnderLowHazard(playerX, playerZ, [floor4.lowDuctZone], 0.42)) ||
              (activeFloor === 'floor3' && isPointUnderLowHazard(playerX, playerZ, [floor3.crawlTableZone], 0.42));
          camLowCeilingBlend = camSnapped
            ? nearLowCeiling
              ? 1
              : 0
            : dampScalarExp(camLowCeilingBlend, nearLowCeiling ? 1 : 0, nearLowCeiling ? 9.0 : 5.5, dt);
          maxCamY = THREE.MathUtils.lerp(
            groundY + ROOM_HEIGHT - 0.18,
            groundY + 1.02,
            camLowCeilingBlend,
          );
          _g3pPos.y = THREE.MathUtils.clamp(_g3pPos.y, groundY + 0.42, maxCamY);
        } else {
          camLowCeilingBlend = 0;
          _g3pPos.y = Math.max(0.45, _g3pPos.y);
        }

        _rayDir.subVectors(_g3pPos, _shoulder);
        const rayDist = _rayDir.length();
        const minSafeDist = _camCrouchParams.minSafeDist;
        let targetPullDist = rayDist;
        let blockedLift = 0;
        if (rayDist > 0.05) {
          _rayDir.divideScalar(rayDist);
          let closestHit = rayDist;
          const activeOccluders = isStudentSession ? school.occluders : occludersByFloor[activeFloor];
          for (const [ox, oy] of CAM_RAY_OFFSETS) {
            _probeOrigin
              .copy(_shoulder)
              .addScaledVector(_right, ox)
              .addScaledVector(_up, oy);
            camRaycaster.set(_probeOrigin, _rayDir);
            camRaycaster.near = 0.35;
            camRaycaster.far = closestHit;
            const hits = camRaycaster.intersectObjects(activeOccluders, false);
            if (hits.length > 0 && hits[0].distance < closestHit) {
              closestHit = hits[0].distance;
            }
          }
          if (closestHit < rayDist) {
            const clearance = Math.max(minSafeDist, closestHit - 0.24);
            targetPullDist = Math.min(rayDist, clearance);
            blockedLift = Math.min(0.42, (rayDist - closestHit) * 0.28);
          }
        }
        // Asymmetric smooth damping when pulling in around obstacles or transitioning 1P <-> 3P
        const pullDamp = computeCameraPullDampRate(
          camPullDist,
          targetPullDist,
          isPerspectiveTransitioning,
        );
        camPullDist = camSnapped
          ? targetPullDist
          : dampScalarExp(camPullDist, targetPullDist, pullDamp, dt);
        if (rayDist > 0.05) {
          _g3pPos.copy(_shoulder).addScaledVector(_rayDir, camPullDist);
          if (blockedLift > 0) {
            _g3pPos.y =
              area !== 'courtyard'
                ? Math.min(maxCamY, _g3pPos.y + blockedLift)
                : _g3pPos.y + blockedLift;
          }
        }

        const lookYOffset = _camCrouchParams.lookYOffset;
        _g3pLook
          .copy(_shoulder)
          .addScaledVector(_right, _camCrouchParams.lookRightOffset)
          .addScaledVector(_up, lookYOffset)
          .addScaledVector(_camDir, 4.5);

        _desiredCamPos.lerpVectors(_g1pPos, _g3pPos, blendT);
        _lookTarget.lerpVectors(_g1pLook, _g3pLook, blendT);
        _desiredCamPos.y += walkBob * 0.45 * blendT;

        activePlayerRig.setVisible(blendT > 0.22 && camPullDist > 0.62);
      } else {
        _desiredCamPos.copy(_g1pPos);
        _lookTarget.copy(_g1pLook);
        activePlayerRig.setVisible(false);
      }

      if (camSnapped) {
        _smoothCamPos.copy(_desiredCamPos);
        _gSmoothLook.copy(_lookTarget);
        camSnapped = false;
        camLookSnapped = true;
      } else {
        const posDamp = isPerspectiveTransitioning ? 10.5 : 13.5;
        const posAlpha = 1 - Math.exp(-posDamp * dt);
        _smoothCamPos.lerp(_desiredCamPos, posAlpha);
        const lookAlpha = 1 - Math.exp(-(camLookSnapped ? 18 : 11.5) * dt);
        _gSmoothLook.lerp(_lookTarget, lookAlpha);
        camLookSnapped = false;
      }

      const rollExtra = stumbling
        ? Math.sin(totalTime * 5) * THREE.MathUtils.lerp(0.08, 0.06, blendT)
        : inSlipSpill && moveLen > 0.25
          ? Math.sin(totalTime * 4.5) * THREE.MathUtils.lerp(0.04, 0.03, blendT)
          : 0;

      if (blendT <= 0.01) {
        camera.position.set(
          _g1pPos.x + noise.x * holdDamp + layeredShake.offsetX,
          _g1pPos.y + noise.y * holdDamp + layeredShake.offsetY,
          _g1pPos.z + noise.z * holdDamp + layeredShake.offsetZ,
        );
        camera.rotation.order = 'YXZ';
        camera.rotation.set(
          pitch + noise.rotX * holdDamp + layeredShake.rotX + panicPitch,
          yaw + noise.rotY * holdDamp + layeredShake.rotY,
          noise.rotZ * holdDamp + layeredShake.rotZ + panicRoll + rollExtra,
        );
      } else {
        camera.position.set(
          _smoothCamPos.x + noise.x * holdDamp + layeredShake.offsetX,
          _smoothCamPos.y + noise.y * holdDamp + layeredShake.offsetY,
          _smoothCamPos.z + noise.z * holdDamp + layeredShake.offsetZ,
        );
        camera.lookAt(_gSmoothLook);
        camera.rotateX(noise.rotX * holdDamp + layeredShake.rotX + panicPitch);
        camera.rotateZ(noise.rotZ * holdDamp + layeredShake.rotZ + panicRoll + rollExtra);
      }

      // Compute Active 3D Objective Beacon & Projected Screen Waypoint
      const activeTarget = isStudentSession
        ? getSchoolActiveObjectiveTarget(
            flags,
            doorBreached,
            inShelter,
            playerX,
            playerZ,
            npcs,
            schoolObjectivePositions,
            prolog,
            activePhase,
          )
        : getActiveObjectiveTarget(
            activeFloor,
            flags,
            doorBreached,
            inShelter,
            playerX,
            playerZ,
            npcs,
            waypointPositions,
            prolog,
            activePhase,
          );
      const navColors = resolveNavTargetColors(activeTarget.kind, colorblindModeRef.current);
      if (currentMode === 'playing' && !ended && !workActive) {
        beaconGroup.visible = true;
        beaconGroup.position.set(activeTarget.x, FLOOR_ELEVATION[activeTarget.floor] + 0.03, activeTarget.z);
        beaconRingMat.color.setHex(navColors.beaconHex);
        beaconBeamMat.color.setHex(navColors.beaconHex);
        const beaconDist = Math.hypot(playerX - activeTarget.x, playerZ - activeTarget.z);
        beaconBeamMat.opacity =
          activeTarget.floor === activeFloor
            ? Math.min(0.14, Math.max(0, (beaconDist - 0.9) * 0.08))
            : 0.12;
        beaconRingMat.opacity =
          activeTarget.floor === activeFloor && beaconDist < 0.9 ? 0.35 : 0.78;
        const bPulse = 1 + Math.sin(totalTime * 4.2) * 0.14;
        beaconRing.scale.setScalar(bPulse);
      } else {
        beaconGroup.visible = false;
      }

      const showBeacon =
        currentMode === 'playing' && !ended && !workActive && activeTarget.kind !== 'npc';
      objBeaconMesh.visible = showBeacon;
      if (showBeacon) {
        const pulseScale = 1 + Math.sin(totalTime * 4.2) * 0.12;
        objBeaconMesh.position.set(
          activeTarget.x,
          FLOOR_ELEVATION[activeTarget.floor] + 0.034,
          activeTarget.z,
        );
        objBeaconMesh.scale.setScalar(pulseScale);
        objBeaconMat.color.setHex(navColors.beaconHex);
        objBeaconMat.opacity = 0.56 + Math.sin(totalTime * 4.2) * 0.22;
      }

      // Luminous 3D Floor Direction Chevrons + Connecting Glow Trail (boosted in dark/emergency/panic)
      if (currentMode === 'playing' && !ended && !workActive && activeTarget.floor === activeFloor) {
        const waypoints = isStudentSession
          ? computeSchoolPathWaypoints(playerX, playerZ, activeTarget)
          : computeFloorPathWaypoints(activeFloor, playerX, playerZ, activeTarget);
        const isDarkTrail =
          !isStudentSession &&
          (challengeModeRef.current === 'blackout' ||
            challengeModeRef.current === 'night_aftershock' ||
            activePowerState === 'emergency');
        const isPanicTrail = focus < 45 || effectiveIntensity > 0.35;
        const glowBoost = isDarkTrail ? 1.55 : isPanicTrail ? 1.32 : 1.0;
        const pulseSpeed = isDarkTrail || isPanicTrail ? 7.4 : 5.2;

        const targetHex = navColors.chevronHex;
        const chevY = FLOOR_ELEVATION[activeFloor] + 0.045;
        const ribbonY = FLOOR_ELEVATION[activeFloor] + 0.036;
        let placed = 0;
        let prevX = playerX;
        let prevZ = playerZ;
        const stepMeters = 1.1;
        let trailCount = 1;
        trailPointsScratch[0].x = playerX;
        trailPointsScratch[0].z = playerZ;

        for (const wp of waypoints) {
          const segDx = wp.x - prevX;
          const segDz = wp.z - prevZ;
          const segLen = Math.hypot(segDx, segDz);
          if (segLen > 0.85) {
            const dirAngle = computeFloorChevronAngle(segDx, segDz);
            const startD = placed === 0 ? 0.95 : 0.35;
            for (let d = startD; d < segLen - 0.45 && placed < CHEVRON_COUNT; d += stepMeters) {
              const t = d / segLen;
              const cx = prevX + segDx * t;
              const cz = prevZ + segDz * t;
              const slot = chevronMeshes[placed];
              const wave = 0.5 + 0.5 * Math.sin(totalTime * pulseSpeed - placed * 0.72);
              const coreOpacity = Math.min(0.98, (0.56 + wave * 0.4) * (glowBoost > 1 ? 1.12 : 1));
              const haloOpacity = Math.min(0.86, (0.2 + wave * 0.34) * glowBoost);
              const haloScale = 1 + wave * (isDarkTrail || isPanicTrail ? 0.22 : 0.12);

              slot.mesh.visible = true;
              slot.mesh.position.set(cx, chevY, cz);
              slot.mesh.rotation.y = dirAngle;
              slot.mat.color.setHex(targetHex);
              slot.mat.opacity = coreOpacity;

              slot.halo.visible = true;
              slot.halo.position.set(cx, chevY - 0.004, cz);
              slot.halo.rotation.y = dirAngle;
              slot.halo.scale.setScalar(haloScale);
              slot.haloMat.color.setHex(targetHex);
              slot.haloMat.opacity = haloOpacity;

              const tp = trailPointsScratch[trailCount];
              tp.x = cx;
              tp.z = cz;
              trailCount += 1;
              placed += 1;
            }
          }
          prevX = wp.x;
          prevZ = wp.z;
          if (placed >= CHEVRON_COUNT) break;
        }
        for (let i = placed; i < CHEVRON_COUNT; i++) {
          chevronMeshes[i].mesh.visible = false;
          chevronMeshes[i].halo.visible = false;
        }

        let ribbonIdx = 0;
        for (let i = 0; i < trailCount - 1 && ribbonIdx < trailRibbons.length; i++) {
          const a = trailPointsScratch[i];
          const b = trailPointsScratch[i + 1];
          const rdx = b.x - a.x;
          const rdz = b.z - a.z;
          const rLen = Math.hypot(rdx, rdz);
          if (rLen < 0.2 || rLen > 4.5) continue;
          const r = trailRibbons[ribbonIdx];
          const rWave = 0.5 + 0.5 * Math.sin(totalTime * pulseSpeed - i * 0.72);
          r.mesh.visible = true;
          r.mesh.position.set((a.x + b.x) * 0.5, ribbonY, (a.z + b.z) * 0.5);
          r.mesh.rotation.y = Math.atan2(rdx, rdz);
          r.mesh.scale.set(isDarkTrail || isPanicTrail ? 1.35 : 1.0, 1, rLen);
          r.mat.color.setHex(targetHex);
          r.mat.opacity = Math.min(0.68, (0.28 + rWave * 0.24) * glowBoost);
          ribbonIdx += 1;
        }
        for (let i = ribbonIdx; i < trailRibbons.length; i++) {
          trailRibbons[i].mesh.visible = false;
        }
      } else {
        for (const c of chevronMeshes) {
          c.mesh.visible = false;
          c.halo.visible = false;
        }
        for (const r of trailRibbons) r.mesh.visible = false;
      }

      // Highlight Pulse on Nearest Interactive Object
      if (currentMode === 'playing' && !ended && !workActive && activeNode) {
        interactFocusGroup.visible = true;
        const nodeY = activeNode.y ?? FLOOR_ELEVATION[activeNode.floor];
        interactFocusGroup.position.set(activeNode.x, nodeY + 0.044, activeNode.z);
        const focusHex = !evalCtx.eligible
          ? 0xff5a4f
          : activeNode.type === 'npc_rescue' || activeNode.type === 'medkit'
            ? 0x00c462
            : 0xf5a623;
        interactFocusRingMat.color.setHex(focusHex);
        interactFocusHaloMat.color.setHex(focusHex);
        const fPulse = 1 + Math.sin(totalTime * 6.0) * 0.14;
        interactFocusRing.scale.setScalar(fPulse);
        interactFocusRingMat.opacity = evalCtx.eligible ? 0.65 + Math.sin(totalTime * 6.0) * 0.25 : 0.72;
        interactFocusHaloMat.opacity = evalCtx.eligible ? 0.18 + Math.sin(totalTime * 6.0) * 0.08 : 0.14;
      } else {
        interactFocusGroup.visible = false;
      }

      hudEmitTimer += dt;
      const hudInterval = computeHudEmitInterval({
        isMobile,
        isPausedOrStatic:
          modeRef.current === 'paused' ||
          briefingPausedRef.current ||
          modeRef.current === 'victory' ||
          modeRef.current === 'gameover',
        isHighIntensity: effectiveIntensity > 0.35 || aftershockActive,
      });
      if (hudEmitTimer >= hudInterval) {
        hudEmitTimer = 0;

        const activeRoomLabel = isStudentSession ? getClassroomLabelAt(playerX, playerZ) : undefined;
        const activeMagDiff = getMagnitudeTaskDifficulty(targetMagnitudeRef.current);
        const objectiveSteps = isStudentSession
          ? getSchoolObjectiveSteps(
              flags,
              doorBreached,
              npcs,
              ended,
              prolog,
              activePhase,
              activeRunLayout.schoolTasks.uksBag.label,
              activeMagDiff,
            )
          : getFloorObjectiveSteps(
              activeFloor,
              scenId,
              flags,
              doorBreached,
              npcs,
              ended,
              prolog,
              activePhase,
              activeMagDiff,
            );
        const activeStep = objectiveSteps.find((s) => s.status === 'active') ?? objectiveSteps[objectiveSteps.length - 1];
        const floorNumLabel = isStudentSession
          ? activeRoomLabel ?? 'Kelas 1'
          : activeFloor === 'floor5'
            ? 'Lt. 5'
            : activeFloor === 'floor4'
              ? 'Lt. 4'
              : activeFloor === 'floor3'
                ? 'Lt. 3'
                : activeFloor === 'floor2'
                  ? 'Lt. 2'
                  : 'Lt. 1';
        const objectiveSummary = `${floorNumLabel} · ${activeStep?.label ?? activeTarget.label}`;

        // Compute projected 2D screen indicator from 3D objective point
        camera.updateMatrixWorld();
        _projVec.set(activeTarget.x, activeTarget.y + 0.45, activeTarget.z);
        _projVec.project(camera);
        const inFront = _projVec.z >= -1 && _projVec.z <= 1;
        let sx = _projVec.x * 0.5 + 0.5;
        let sy = -_projVec.y * 0.5 + 0.5;
        if (!inFront) {
          sx = 1 - sx;
          sy = 0.82;
        }
        const onScreen = inFront && sx >= 0.06 && sx <= 0.94 && sy >= 0.12 && sy <= 0.84;
        const clampedX = THREE.MathUtils.clamp(sx, 0.08, 0.92);
        const clampedY = THREE.MathUtils.clamp(sy, 0.14, 0.82);
        const targetDistMeters = Math.max(
          1,
          Math.round(
            Math.hypot(
              activeTarget.x - playerX,
              activeTarget.z - playerZ,
              activeTarget.y - (groundY + 1.2),
            ),
          ),
        );

        const waypointScreen: WaypointScreenIndicator | null =
          currentMode === 'playing' && !ended && !workActive
            ? {
                x: clampedX,
                y: clampedY,
                visible: true,
                onScreen,
                distance: targetDistMeters,
                label: activeTarget.label,
                kind: activeTarget.kind,
              }
            : null;

        let npcBubble: NpcSpeechBubbleState | null = null;
        if (currentMode === 'playing' && !ended && activeNpcBubble) {
          const speakerObj = npcs.find((n) => n.id === activeNpcBubble?.npcId);
          if (speakerObj) {
            _projVec.set(speakerObj.x, speakerObj.y + 1.98, speakerObj.z);
            _projVec.project(camera);
            const bInFront = _projVec.z >= -1 && _projVec.z <= 1;
            const bx = _projVec.x * 0.5 + 0.5;
            const by = -_projVec.y * 0.5 + 0.5;
            const bOnScreen =
              bInFront &&
              speakerObj.floor === activeFloor &&
              bx >= 0.08 &&
              bx <= 0.92 &&
              by >= 0.12 &&
              by <= 0.78 &&
              Math.hypot(playerX - speakerObj.x, playerZ - speakerObj.z) < 13.0;
            npcBubble = {
              npcId: activeNpcBubble.npcId,
              speaker: activeNpcBubble.speaker,
              roleLabel: activeNpcBubble.roleLabel,
              emotion: activeNpcBubble.emotion,
              text: activeNpcBubble.text,
              screenX: THREE.MathUtils.clamp(bx, 0.14, 0.86),
              screenY: THREE.MathUtils.clamp(by, 0.18, 0.72),
              visible: true,
              onScreen: bOnScreen,
              ttl: activeNpcBubble.ttl,
            };
          }
        }

        let npcPanicIndicator: NpcPanicSnapshot | null = null;
        if (currentMode === 'playing' && !ended) {
          let bestNpc: NpcCompanion | null = null;
          let bestDist = 11.5;
          let bestLevel = 0;
          for (const cand of npcs) {
            if (cand.hp <= 0 || cand.floor !== activeFloor) continue;
            const lvl = npcPanicLevels.get(cand.id) ?? 0;
            if (lvl < 34) continue;
            const d = Math.hypot(playerX - cand.x, playerZ - cand.z);
            if (d < bestDist || (d < 8.0 && lvl > bestLevel + 18)) {
              bestDist = d;
              bestLevel = lvl;
              bestNpc = cand;
            }
          }

          if (calmQuickRequested) {
            calmQuickRequested = false;
            if (!pendingCalmNpcId && bestNpc && bestDist <= 8.5) {
              pendingCalmNpcId = bestNpc.id;
            }
          }

          if (pendingCalmNpcId) {
            const targetCalm = npcs.find((n) => n.id === pendingCalmNpcId && n.hp > 0);
            pendingCalmNpcId = null;
            if (
              targetCalm &&
              targetCalm.floor === activeFloor &&
              elapsed - lastCalmActionAt >= 1.2 &&
              Math.hypot(playerX - targetCalm.x, playerZ - targetCalm.z) <= 8.5
            ) {
              lastCalmActionAt = elapsed;
              const reduced = applyPlayerCalmAction(npcPanicLevels.get(targetCalm.id) ?? 65);
              npcPanicLevels.set(targetCalm.id, reduced);
              for (const mate of npcs) {
                if (
                  mate.id !== targetCalm.id &&
                  mate.hp > 0 &&
                  mate.floor === activeFloor &&
                  Math.hypot(playerX - mate.x, playerZ - mate.z) <= 5.5
                ) {
                  npcPanicLevels.set(mate.id, Math.max(10, (npcPanicLevels.get(mate.id) ?? 42) - 32));
                }
              }
              const reassure = pickCalmReassuranceLine(npcDialogueSeed++);
              activeNpcBubble = {
                npcId: targetCalm.id,
                speaker: targetCalm.name,
                roleLabel: targetCalm.roleLabel,
                emotion: reassure.emotion,
                text: reassure.text,
                ttl: 3.4,
              };
              playNpcDialogCueMp3('relieved', {
                muted: mutedRef.current,
                pan: computeSpatialAudioPan(playerX, playerZ, charYaw, targetCalm.x, targetCalm.z),
              });
              if (!isInteractingNow && onGround && !isCrouching) {
                actionPulsePose = 'help_npc';
                actionPulseDur = 0.65;
                actionPulseTimer = 0.65;
              }
              audio.playNpcRescueChime();
              addFocus(4);
              const cp = projectWorldToMapNorm(isStudentSession ? 'student' : 'building', playerX, playerZ, activeFloor);
              routePoints = recordRoutePoint(routePoints, {
                t: elapsed,
                normX: cp.normX,
                normY: cp.normY,
                floor: activeFloor,
                kind: 'calm',
                label: `Menenangkan ${targetCalm.name}`,
              });
              bestLevel = reduced;
            }
          }

          if (bestNpc && bestLevel >= 34) {
            _projVec.set(bestNpc.x, bestNpc.y + 1.68, bestNpc.z);
            _projVec.project(camera);
            const pInFront = _projVec.z >= -1 && _projVec.z <= 1;
            const px = _projVec.x * 0.5 + 0.5;
            const py = -_projVec.y * 0.5 + 0.5;
            const pOnScreen =
              pInFront && px >= 0.08 && px <= 0.92 && py >= 0.14 && py <= 0.80;
            npcPanicIndicator = {
              npcId: bestNpc.id,
              speaker: bestNpc.name,
              level: Math.round(bestLevel),
              tier: getNpcPanicTier(bestLevel),
              screenX: THREE.MathUtils.clamp(px, 0.14, 0.86),
              screenY: THREE.MathUtils.clamp(py, 0.18, 0.72),
              onScreen: pOnScreen,
              canCalm: bestDist <= 8.5 && elapsed - lastCalmActionAt >= 1.2,
            };
          }
        }

        // Compute Contextual Hint (zero desktop keyboard strings on touch)
        const isTouchNow = isMobileTouchLayout();
        const aftershockMagLabel = preset.aftershock1.toFixed(1);

        const obstacleCue: ObstacleCue =
          inWire || inLobbyShock || inFireBurn || inSteam || inGlass
            ? 'danger'
            : smokeEval.needsCrouch ||
                underLowObstacle ||
                (activeFloor === 'floor5' && area === 'corridor' && playerX < 0.7 && playerX > -0.78) ||
                (activeFloor === 'floor4' && Math.abs(playerX - 1.0) < 1.2 && playerZ > 3.8) ||
                (activeFloor === 'floor3' && Math.abs(playerX + 0.9) < 1.2 && playerZ > 3.8) ||
                (isStudentSession && playerX > -2.3 && playerX < 0.5 && Math.abs(playerZ) < 1.75)
              ? 'crouch'
              : (isStudentSession && Math.abs(playerX - 13.8) < 1.6 && Math.abs(playerZ + 0.35) < 1.5) ||
                  (!isStudentSession && activeFloor !== 'floor5' && Math.abs(playerZ - activeRunVariant.buildingRubbleZ) < 1.25)
                ? 'jump'
                : null;

        const minimapNpcs: MinimapNpcPin[] = npcs
          .filter((n) => n.hp > 0 && n.floor === activeFloor)
          .map((n) => ({
            x: n.x,
            z: n.z,
            injured: n.status === 'injured' || n.hp < 70,
            following: n.status === 'following',
          }));

        const minimapHazards: MinimapHazardPin[] = isStudentSession
          ? [
              { x: activeRunVariant.schoolBarricadeX, z: -0.82, w: 1.2, d: 1.85, kind: 'block' },
              { x: -0.9, z: 0, w: 1.2, d: 3.5, kind: 'crouch' },
              { x: -4.0, z: activeRunVariant.schoolGlassSide === 'south' ? 0.85 : -0.85, w: 1.6, d: 1.75, kind: 'danger' },
              { x: 13.8, z: -0.35, w: 1.1, d: 2.2, kind: 'jump' },
            ]
          : activeFloor === 'floor5'
            ? [
                { x: 0.0, z: 5.8, w: 1.4, d: 3.2, kind: 'crouch' },
                { x: -2.0, z: 5.8, w: 1.5, d: 1.6, kind: 'danger' },
              ]
            : activeFloor === 'floor4'
              ? [
                  { x: 1.0, z: 6.0, w: 1.3, d: 4.2, kind: 'crouch' },
                  { x: 2.8, z: activeRunVariant.buildingRubbleZ, w: 1.1, d: 0.9, kind: 'jump' },
                ]
              : activeFloor === 'floor3'
                ? [
                    { x: -0.9, z: 6.0, w: 1.3, d: 4.2, kind: 'crouch' },
                    { x: -3.4, z: -2.65, w: 2.0, d: 1.4, kind: 'danger' },
                    { x: 1.6, z: Math.max(4.8, activeRunVariant.buildingRubbleZ - 0.3), w: 1.1, d: 0.9, kind: 'jump' },
                  ]
                : activeFloor === 'floor2'
                  ? [
                      { x: -1.6, z: 0, w: 1.5, d: 1.9, kind: 'danger' },
                      { x: 2.4, z: 5.85, w: 4.4, d: 3.6, kind: 'danger' },
                    ]
                  : [
                      { x: -7.95, z: -0.15, w: 1.4, d: 1.7, kind: 'danger' },
                      { x: -5.5, z: 0.65, w: 1.2, d: 5.5, kind: 'danger' },
                      { x: 1.2, z: activeRunVariant.buildingRubbleZ, w: 1.1, d: 0.9, kind: 'jump' },
                    ];

        const activeAnnexBounds = isStudentSession
          ? undefined
          : annexRooms[activeFloor].bounds;
        const minimapExit = isStudentSession
          ? { x: school.assemblyZone.x, z: school.assemblyZone.z }
          : activeFloor === 'floor1'
            ? { x: floor1.assemblyZone.x, z: floor1.assemblyZone.z }
            : activeFloor === 'floor4' || activeFloor === 'floor2'
              ? { x: 5.2, z: 4.9 }
              : { x: -5.0, z: 4.9 };

        const minimap: MinimapState | null =
          currentMode === 'playing' && !ended
            ? {
                isSchool: isStudentSession,
                annexRect: activeAnnexBounds,
                floorLabel: floorNumLabel,
                bounds: isStudentSession
                  ? { minX: -14.5, maxX: 23.0, minZ: -10.2, maxZ: 10.2 }
                  : { minX: -13.5, maxX: 11.0, minZ: -7.0, maxZ: 8.8 },
                playerX,
                playerZ,
                playerYaw: charYaw,
                targetX: activeTarget.x,
                targetZ: activeTarget.z,
                exitX: minimapExit.x,
                exitZ: minimapExit.z,
                npcs: minimapNpcs,
                hazards: minimapHazards,
              }
            : null;

        let dynamicHint = workActive
          ? workPreTremorFired
            ? 'Terasa getaran halus! Bersiap berdiri dan berlindung'
            : 'Selesaikan checklist kesiapsiagaan di komputer kerja'
          : quake.hint;
        if (workActive) {
          // Keep work-phase hint cleanly visible without corridor hazard overrides
        } else if (elevatorWarningTimer > 0) {
          dynamicHint = 'Tangga Darurat (Hijau) — Jauhi Lift!';
        } else if (inWire) {
          dynamicHint = 'Awas kabel listrik! Menjauh segera';
        } else if (inLobbyShock) {
          dynamicHint = 'Genangan berarus! Matikan MCB di Ruang Utilitas';
        } else if (inFireBurn) {
          dynamicHint = 'Awas api panel! Gunakan APAR terlebih dahulu';
        } else if (activeNode) {
          dynamicHint = evalCtx.eligible
            ? isTouchNow
              ? `${activeNode.label} — Tahan tombol aksi`
              : `${activeNode.label} — Tahan [F]`
            : activeNode.missingHint ?? dynamicHint;
        } else if (aftershockActive && area !== 'courtyard') {
          dynamicHint = isTouchNow
            ? `Susulan M ${aftershockMagLabel}! Merunduk & lindungi`
            : `Gempa susulan M ${aftershockMagLabel}! Merunduk [C] & tahan [E]`;
        } else if (activeDynSteamEv) {
          dynamicHint = isTouchNow
            ? 'Pipa uap bocor! Tahan tombol aksi untuk tutup katup'
            : 'Pipa uap bocor! Tahan [F] untuk tutup katup darurat';
        } else if (inDynGypsumCrawl && isCrouching) {
          dynamicHint = 'Merangkak rendah — lanjut melewati plafon gypsum!';
        } else if (inSteam || inDynSteamJet) {
          dynamicHint = isTouchNow
            ? 'Uap bocor! Tahan Lindungi atau tutup katup'
            : 'Uap bocor! Tahan [E] atau tutup katup';
        } else if (
          underLowObstacle ||
          (activeFloor === 'floor5' && area === 'corridor' && playerX < 0.7 && playerX > -0.78 && !isCrouching)
        ) {
          dynamicHint = isTouchNow ? 'Halangan rendah! Ketuk Merunduk' : 'Halangan rendah! Merunduk [C]';
        } else if (activeFloor === 'floor4' && Math.abs(playerX - 1.0) < 1.1 && playerZ > 3.8 && !isCrouching) {
          dynamicHint = isTouchNow ? 'Saluran AC rendah! Ketuk Merunduk' : 'Saluran AC rendah! Merunduk [C]';
        } else if (activeFloor === 'floor3' && Math.abs(playerX + 0.9) < 1.1 && playerZ > 3.8 && !isCrouching) {
          dynamicHint = isTouchNow ? 'Meja terbalik! Ketuk Merunduk' : 'Meja terbalik! Merunduk [C]';
        } else if (inSlipSpill) {
          dynamicHint = 'Lantai licin! Hati-hati tumpahan di kafetaria';
        } else if (inGlass) {
          dynamicHint =
            activeFloor === 'floor1'
              ? 'Awas pecahan kaca lobi! Putari lewat sisi aman'
              : 'Awas kaca pecah! Lewat sisi aman';
        } else if (stumbling) {
          dynamicHint = 'Jangan keluar! Kembali bawah meja';
        } else if (inShelter && !isHoldingOn && (quake.phase === 'p_wave' || quake.isShakingHazard)) {
          dynamicHint = isTouchNow ? 'Tahan tombol Bertahan!' : 'Tahan [E] bertahan!';
        } else if (inShelter && isHoldingOn) {
          dynamicHint = 'Drop, Cover, Hold On aktif';
        } else if (quake.evacuationOpen) {
          dynamicHint = objectiveSummary;
        }

        const hz = countHazards(scenId);
        const npcsSaved = npcs.filter((n) => n.status !== 'trapped' && n.hp > 0).length;

        const chromaticIntensity = Math.min(
          1,
          Math.max(
            effectiveIntensity > 0.68 ? (effectiveIntensity - 0.68) / 0.32 : 0,
            electricFlash * 0.9,
            damageFlash * 0.5,
          ),
        );

        const compassHeadingDeg = computeCompassHeadingDeg(charYaw);
        const compassMarkers =
          currentMode === 'playing' && !ended
            ? buildCompassMarkers({
                playerX,
                playerZ,
                playerYaw: charYaw,
                activeFloor,
                activeTarget,
                interactables,
                npcs,
                phase: activePhase,
                evacuationOpen: quake.evacuationOpen,
                isStudentSession,
              })
            : [];
        const primaryCompassMarker = compassMarkers[0];
        const enrichedWaypointScreen = waypointScreen
          ? {
              ...waypointScreen,
              bearingDeg: primaryCompassMarker?.bearingDeg,
              relativeAngleDeg: primaryCompassMarker?.relativeAngleDeg,
            }
          : null;

        callbacksRef.current.onHudUpdate({
          phase: activePhase,
          phaseLabel: workActive
            ? workPreTremorFired
              ? 'Getaran Awal'
              : 'Jam Kerja'
            : corridorAftershockTimer > 0
              ? `Gempa Susulan M ${aftershockMagLabel}`
              : quake.label,
          hint: dynamicHint,
          activeFloor,
          objectiveSummary,
          objectiveSteps,
          waypointScreen: enrichedWaypointScreen,
          npcBubble,
          npcPanicIndicator,
          aftershockWarning: activeAftershockWarning,
          compassHeadingDeg,
          compassMarkers,
          magnitude: effectiveMagnitude,
          intensity: effectiveIntensity,
          health,
          focus: Math.round(focus),
          focusBlur,
          elapsed: workActive ? workElapsed : elapsed,
          progress: workActive
            ? Math.min(1, workElapsed / WORK_SESSION_DURATION)
            : quake.totalProgress,
          inShelter,
          isCrouching,
          isHoldingOn,
          isProtectingHead,
          evacuationOpen: quake.evacuationOpen,
          playerArea: area,
          stumbling,
          dangerZoneLabel:
            activeDanger?.label ??
            (inGlass
              ? 'Pecahan Kaca'
              : inWire
                ? 'Kabel Listrik'
                : inLobbyShock
                  ? 'Air Berarus'
                  : inFireBurn
                    ? 'Api Panel'
                    : inSteam
                      ? 'Pipa Uap'
                      : null),
          elevatorWarningActive: elevatorWarningTimer > 0,
          nearJammedDoor: activeNode?.type === 'door_breach',
          doorBreachProgress,
          doorBreached,
          hasExtinguisher: flags.hasExtinguisher,
          doorReleased: flags.doorReleased,
          npcsSaved,
          npcsTotal: npcs.length,
          hazardsCleared: hz.cleared,
          hazardsTotal: hz.total,
          contextualPrompt: activeNode
            ? {
                id: activeNode.id,
                label: activeNode.label,
                progress: activeNode.progress,
                eligible: evalCtx.eligible,
                blockedMessage: evalCtx.blockedMessage,
                actionPose: getActionPoseForNodeType(activeNode.type),
              }
            : activeDynSteamEv
              ? {
                  id: activeDynSteamEv.id,
                  label: 'Tutup Katup Tekanan Darurat',
                  progress: dynSteamValveHold,
                  eligible: true,
                  blockedMessage: null,
                  actionPose: 'turn_valve',
                }
              : null,
          medkitHealedAt,
          steamBlur,
          smokeLevel,
          electricFlash,
          chromaticIntensity,
          damageFlash,
          pointerLocked,
          assetSource,
          seismographSignal: noise.seismographSignal,
          distanceToAssembly: Math.round(distToAssembly),
          workSession: {
            active: workActive,
            elapsed: workElapsed,
            duration: WORK_SESSION_DURATION,
            tasksCompleted: [workTasks[0], workTasks[1], workTasks[2]],
            warningTriggered: workPreTremorFired,
          },
          zoneLesson,
          challengeMode: challengeModeRef.current,
          studentGrade: isStudentSession ? studentGradeRef.current : undefined,
          activeRoomLabel,
          timeRemaining,
          quizCorrect,
          quizTotal,
          hazardsSpotted,
          hazardsSpotTotal,
          obstacleCue,
          minimap,
        });
      }

      const isStaticSoftwareFrame =
        isSoftwareGl &&
        (currentMode === 'paused' ||
          isBriefing ||
          currentMode === 'victory' ||
          currentMode === 'gameover' ||
          ended);
      if (!isStaticSoftwareFrame) {
        softwareStaticRendered = false;
      }
      if (isStaticSoftwareFrame && softwareStaticRendered) {
        timerId = window.setTimeout(tick, 140);
        return;
      }

      if (!contextLost) {
        renderer.render(scene, camera);
        if (isStaticSoftwareFrame) {
          softwareStaticRendered = true;
        }
      }
      if (!firstFrameRendered) {
        firstFrameRendered = true;
        scheduleAssetProgress();
      }
      if (isSoftwareGl) afterDraw(tick);
      else rafId = requestAnimationFrame(tick);
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      clearTimeout(timerId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('blur', onWindowBlur);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
      resizeObs?.disconnect();
      window.removeEventListener('wheel', onWheelZoom);
      window.removeEventListener('touchstart', onTouchStartPinch);
      window.removeEventListener('touchmove', onTouchMovePinch);
      window.removeEventListener('touchend', onTouchEndPinch);
      window.removeEventListener('touchcancel', onTouchEndPinch);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      renderer.domElement.removeEventListener('mousedown', onPointerDown);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      audio.dispose();
      radio.dispose();
      TEXTURE_KINDS.forEach((k) => disposePBRSet(pbrSets[k]));
      particleTex.dispose();
      if (loadedHdrEnv) {
        loadedHdrEnv.dispose();
      } else {
        envTarget.dispose();
      }
      character.dispose();
      studentCharacter.dispose();
      for (const { rig } of npcRigs.values()) rig.dispose();
      for (const sRig of studentNpcRigs.values()) sRig.dispose();
      for (const anx of Object.values(annexRooms)) anx.dispose();
      npcMarkerGeo.dispose();
      objBeaconGeo.dispose();
      objBeaconMat.dispose();
      chevronGeo.dispose();
      chevronHaloGeo.dispose();
      for (const c of chevronMeshes) {
        c.mat.dispose();
        c.haloMat.dispose();
      }
      trailRibbonGeo.dispose();
      for (const r of trailRibbons) r.mat.dispose();
      interactFocusRingGeo.dispose();
      interactFocusRingMat.dispose();
      interactFocusHalo.geometry.dispose();
      interactFocusHaloMat.dispose();
      npcMarkerMat.dispose();
      beaconRing.geometry.dispose();
      beaconRingMat.dispose();
      beaconBeam.geometry.dispose();
      beaconBeamMat.dispose();
      dustGeo.dispose();
      dustMat.dispose();
      breachDustGeo.dispose();
      breachDustMat.dispose();
      buildingCracks.dispose();
      scene.remove(buildingCracks.group);
      schoolCracks.dispose();
      school.schoolGroup.remove(schoolCracks.group);
      collapseDust.dispose();
      scene.remove(collapseDust.points);
      buildingSmoke.dispose();
      scene.remove(buildingSmoke.points);
      buildingArcs.dispose();
      scene.remove(buildingArcs.group);
      schoolArcs.dispose();
      school.schoolGroup.remove(schoolArcs.group);
      window.removeEventListener('sgk-calm-npc', onCalmNpcEvent);
      for (const item of buildingDynVisuals) {
        item.vis.dispose();
        item.parentGroup.remove(item.vis.root);
      }
      debrisGeo.dispose();
      debrisMat.dispose();
      ringGeo.dispose();
      // Dispose any remaining scene-owned geometries and materials (office & school builders)
      const disposedGeos = new Set<THREE.BufferGeometry>();
      const disposedMats = new Set<THREE.Material>();
      scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry && !disposedGeos.has(mesh.geometry)) {
          disposedGeos.add(mesh.geometry);
          mesh.geometry.dispose();
        }
        const mat = mesh.material;
        if (Array.isArray(mat)) {
          for (const m of mat) {
            if (m && !disposedMats.has(m)) {
              disposedMats.add(m);
              m.dispose();
            }
          }
        } else if (mat && !disposedMats.has(mat)) {
          disposedMats.add(mat);
          mat.dispose();
        }
      });
      renderer.dispose();
      renderer.forceContextLoss?.();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, [touchInputRef, seismographValueRef, healthBarRef, damageVignetteRef]);

  return (
    <div
      ref={mountRef}
      className="fixed inset-0 w-full h-full bg-[#0a1220] touch-none"
      aria-label="Arena Simulasi Gempa Kuat"
    >
      {webglError && (
        <div
          data-testid="webgl-fallback-card"
          className="fixed inset-0 z-40 bg-[#0a1220] flex flex-col items-center justify-center p-6 text-center"
        >
          <div className="max-w-sm k3-panel rounded-2xl p-6">
            <h2 className="font-display text-2xl font-bold text-[#FFFFFF] mb-2">
              Pemulihan Tampilan
            </h2>
            <p className="text-xs text-[#cbd5e1] leading-relaxed mb-4">
              {webglError}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="k3-btn k3-btn-green px-5 py-2.5 text-[#052e23] text-xs font-bold rounded-lg cursor-pointer"
            >
              Muat Ulang Simulasi
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
