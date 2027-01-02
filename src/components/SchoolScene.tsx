import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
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
  computeAssemblySlotOffset,
  computeArrivalDecelFactor,
  stepNpcVisualMotion,
  type NpcVisualMotionState,
} from '../game/npcCrowdMotion';
import {
  computeHudEmitInterval,
  computeOptimalAnisotropy,
  createFrameRatePacer,
  disposeSceneResources,
} from '../game/renderPerf';
import {
  hasBlockingOverlayModal,
  isInteractiveFormElement,
} from '../game/uiGuards';
import {
  applyPinchZoomScale,
  applyWheelZoomDelta,
  getPlayfieldPinchTouches,
  isPlayfieldZoomTarget,
} from '../game/cameraZoom';
import { playNpcDialogCueMp3, preloadNpcDialogCueMp3s, unlockNpcCueAudio } from '../utils/npcCueAudio';
import { resolveBuildingFootstepSurface } from '../game/footstepSurface';
import {
  DEFAULT_MAGNITUDE,
  WORK_SESSION_DURATION,
  advanceInteractableHold,
  appendTimelineEvent,
  buildCompassMarkers,
  buildStudentDecisionLog,
  computeAftershockEarlyWarning,
  computeCompassHeadingDeg,
  computeEarthquakeDamageProfile,
  computeFloorChevronAngle,
  computeNpcTargetSpeed,
  computeSchoolPathWaypoints,
  computeSpatialAudioPan,
  computeStudentSafetyScore,
  dampAngleRad,
  evaluateIndoorSmokeHazard,
  evaluateScenarioQuake,
  findNearestInteractable,
  generateRunVariation,
  getClassroomLabelAt,
  getDangerZoneAt,
  getMagnitudePreset,
  getMagnitudeTaskDifficulty,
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
  type AftershockWarningInfo,
  type AxisBox,
  type FloorId,
  type FloorPathPoint,
  type GameMode,
  type InteractableNode,
  type MinimapHazardPin,
  type MinimapNpcPin,
  type MinimapState,
  type NpcCompanion,
  type NpcRole,
  type ObstacleCue,
  type PrologChecklist,
  type PuzzleFlags,
  type QuakePhase,
  type RunStats,
  type RunVariation,
  type SafetyChecklist,
  type SchoolObjectivePositions,
  type SplitTimePoint,
  type StudentGrade,
  type TimelineEventEntry,
  type TimelineEventKind,
  type TrailPoint,
} from '../game/earthquakeEngine';
import {
  computeSmoothCameraCrouchParams,
  createSmoothCameraCrouchParams,
} from '../game/crouchPoseBlending';
import { ROOM_HEIGHT } from '../game/sceneBuilders';
import { buildSchoolScene } from '../game/schoolBuilder';
import { generateRunLayout, type RunLayout } from '../game/runLayout';
import {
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
  createStructuralCrackSystem,
} from '../utils/environmentalFx';
import {
  buildBuildingHazardMap,
  computeCameraPullDampRate,
  dampScalarExp,
} from '../game/cascadingHazards';
import {
  computeTransitionFollowDampRate,
  createCameraTransitionState,
  snapCameraTransition,
  stepCameraTransition,
} from '../game/cameraTransition';
import { recordSplitPoint } from '../game/progression';
import { stepDynamicScatterProp } from '../game/quakeDamageSystem';
import {
  buildPlayerCharacter,
  type ActionPose,
  type CharacterRig,
  type CharacterRole,
} from '../game/playerCharacter';
import {
  SCHOOL_COURTYARD_CROWD,
  type AmbientCrowdNpcDef,
} from '../game/ambientCrowd';
import {
  EarthquakeAudioEngine,
  type NpcPanicType,
  type RubbleMaterial,
} from '../utils/audioEngine';
import {
  RADIO_MESSAGES,
  RadioAlertSystem,
  resolveMagnitudeRadioAlert,
  type RadioSubtitle,
} from '../utils/radioAlert';
import { isMobileTouchLayout } from '../utils/deviceMode';
import {
  EYE_CROUCH,
  EYE_STAND,
  PLAYER_RADIUS,
  getActionPoseForNodeType,
  getNpcVoiceProfile,
  safeVibrate,
  type AssetLoadProgress,
  type HudSnapshot,
  type PlayerArea,
  type QuizController,
  type TouchInputState,
  type WaypointScreenIndicator,
} from '../game/sceneTypes';
import {
  advanceAftershockPreTremorState,
  clampSchoolPostSeparationDoorBarriers,
  computeScreenProjectionCoords,
  computeVisualHudPostEffects,
  resolveLowObstacleAxisSlide,
  resolveShelterDeskCollision,
  stepMedkitHoldAudioState,
} from '../game/sceneSimulationHelpers';
import {
  configureMountedWebGLRenderer,
  createAdaptiveDprController,
  createAfterDrawPacer,
  createAmbientAndBreachDust,
  createDebrisPool,
  createNavigationVisuals,
  createPlasterDustEmitter,
  createSceneMaterialKit,
  createTextureWarmupQueue,
  detectDeviceQuality,
  detectSoftwareWebGL,
  freezeStaticSubtree,
} from '../utils/webglSceneHelper';

interface SchoolSceneProps {
  mode: GameMode;
  briefingPaused: boolean;
  restartToken: number;
  muted: boolean;
  cameraMode: 'third' | 'first';
  targetMagnitude: number;
  studentGrade?: StudentGrade;
  quizPaused?: boolean;
  colorblindMode?: boolean;
  touchInputRef: React.MutableRefObject<TouchInputState>;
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
const _projVec = new THREE.Vector3();
const _probeOrigin = new THREE.Vector3();

export default function SchoolScene({
  mode,
  briefingPaused,
  restartToken,
  muted,
  cameraMode,
  targetMagnitude,
  studentGrade = 'sd',
  quizPaused = false,
  colorblindMode = false,
  touchInputRef,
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
}: SchoolSceneProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const modeRef = useRef<GameMode>(mode);
  const briefingPausedRef = useRef<boolean>(briefingPaused || quizPaused);
  const mutedRef = useRef<boolean>(muted);
  const cameraModeRef = useRef<'third' | 'first'>(cameraMode);
  const colorblindModeRef = useRef<boolean>(colorblindMode);
  const targetMagnitudeRef = useRef<number>(targetMagnitude ?? DEFAULT_MAGNITUDE);
  targetMagnitudeRef.current = targetMagnitude ?? DEFAULT_MAGNITUDE;
  const studentGradeRef = useRef<StudentGrade>(studentGrade);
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
    if (paused && document.pointerLockElement) {
      document.exitPointerLock?.();
    }
    if (modeRef.current === 'playing') {
      audioRef.current?.setPaused(paused);
      radioRef.current?.setActive(true);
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
    radioRef.current?.setMagnitudeSeverity(targetMagnitude);
  }, [targetMagnitude]);

  useEffect(() => {
    studentGradeRef.current = studentGrade;
  }, [studentGrade]);

  useEffect(() => {
    targetMagnitudeRef.current = targetMagnitude;
    studentGradeRef.current = studentGrade;
    if (restartToken !== restartTokenRef.current) {
      restartTokenRef.current = restartToken;
      resetFnRef.current?.();
    }
  }, [restartToken, targetMagnitude, studentGrade]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const { tier: deviceTier, profile: qualityProfile, isMobileOrTablet: isMobile } =
      detectDeviceQuality(isSoftwareGl);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: qualityProfile.antialias,
        powerPreference: 'high-performance',
        stencil: false,
        preserveDrawingBuffer: false,
      });
    } catch {
      setWebglError('Peramban tidak dapat menampilkan simulasi.');
      callbacksRef.current.onAssetLoadProgress?.({
        modeGroup: 'school',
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

    let disposed = false;
    let loadInitComplete = false;
    let firstFrameRendered = false;
    let fontsReady = !document.fonts?.ready;
    let schoolPropsQueued = false;
    let schoolPropsTotal = 0;
    let schoolPropsDone = 0;
    let studentCharsQueued = false;
    let studentCharsTotal = 0;
    let studentCharsDone = 0;
    let progressQueued = false;
    let assetSource: 'procedural' | 'polyhaven' = 'procedural';

    const dprCtrl = createAdaptiveDprController(isSoftwareGl, isMobile, qualityProfile);
    configureMountedWebGLRenderer(renderer, mount, dprCtrl.getInitialDpr());

    const maxAnisotropy = computeOptimalAnisotropy({
      isMobile,
      isSoftwareGl,
      deviceTier,
      deviceMax: renderer.capabilities.getMaxAnisotropy?.() || 1,
    });

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x111a28);
    const fog = new THREE.FogExp2(0x1e2c3e, 0.012);
    scene.fog = fog;

    const camera = new THREE.PerspectiveCamera(
      68,
      (mount.clientWidth || window.innerWidth) /
        Math.max(1, mount.clientHeight || window.innerHeight),
      0.08,
      qualityProfile.indoorFar,
    );

    const texQueue = createTextureWarmupQueue();

    const emitAssetProgressNow = () => {
      progressQueued = false;
      const envTotal = matKit.envTotal;
      const envDone = matKit.getEnvDone();
      const texturesReady = isSoftwareGl || texQueue.pendingCount() === 0;
      const shadersReady = isSoftwareGl || fullSceneCompiled;
      const structureReady = firstFrameRendered && loadInitComplete && shadersReady;
      const environmentReady = matKit.isEnvQueued() && envDone >= envTotal;
      const propsReady =
        loadInitComplete &&
        schoolPropsQueued &&
        schoolPropsDone >= schoolPropsTotal &&
        texturesReady;
      const charactersReady =
        studentCharsQueued && studentCharsTotal > 0 && studentCharsDone >= studentCharsTotal;

      const total =
        4 + envTotal + Math.max(1, schoolPropsTotal) + Math.max(1, studentCharsTotal);
      const loaded =
        (firstFrameRendered ? 1 : 0) +
        (fontsReady ? 1 : 0) +
        (texturesReady ? 1 : 0) +
        (shadersReady ? 1 : 0) +
        Math.min(envDone, envTotal) +
        Math.min(schoolPropsDone, schoolPropsTotal) +
        Math.min(studentCharsDone, studentCharsTotal);

      const charPart = studentCharsTotal > 0 ? Math.min(1, studentCharsDone / studentCharsTotal) : 0;
      const envPart = envTotal > 0 ? Math.min(1, envDone / envTotal) : 0;
      const propPart = schoolPropsQueued
        ? schoolPropsTotal > 0
          ? Math.min(1, schoolPropsDone / schoolPropsTotal)
          : 1
        : 0;
      const weightedRatio = Math.min(
        1,
        (firstFrameRendered ? 0.04 : 0) +
          (fontsReady ? 0.02 : 0) +
          charPart * 0.36 +
          envPart * 0.16 +
          propPart * 0.34 +
          (texturesReady ? 0.04 : 0) +
          (shadersReady ? 0.04 : 0),
      );
      const allLoaded =
        structureReady &&
        fontsReady &&
        environmentReady &&
        propsReady &&
        charactersReady;

      callbacksRef.current.onAssetLoadProgress?.({
        modeGroup: 'school',
        loaded,
        total,
        ratio: allLoaded ? 1 : weightedRatio,
        charsLoaded: studentCharsDone,
        charsTotal: studentCharsTotal,
        envLoaded: envDone,
        envTotal,
        propsLoaded: schoolPropsDone,
        propsTotal: schoolPropsTotal,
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

    const matKit = createSceneMaterialKit({
      renderer,
      scene,
      maxAnisotropy,
      isDisposed: () => disposed,
      enqueueTexture: texQueue.enqueueTexture,
      onAssetSourcePolyhaven: () => {
        assetSource = 'polyhaven';
      },
      onProgressStep: scheduleAssetProgress,
    });
    const { mats, particleTex } = matKit;
    const allowShadows = !isSoftwareGl && !isMobile;

    const hemiLight = new THREE.HemisphereLight(0xa4bad2, 0x473a30, 0.88);
    scene.add(hemiLight);

    const windowRimLight = new THREE.DirectionalLight(0xe6a678, 0.95);
    windowRimLight.position.set(1.2, 18.0, -14.0);
    scene.add(windowRimLight);

    const roomLight = new THREE.PointLight(0xfff5e4, 7.5, 22, 1.3);
    roomLight.position.set(18.8, 2.42, -5.2);
    scene.add(roomLight);

    // 1-Story 8-Classroom School Arena
    const school = buildSchoolScene(scene, mats);
    school.schoolGroup.visible = true;
    texQueue.enqueueObjectTextures(school.schoolGroup);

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

    const ensureSchoolAssetsQueued = () => {
      if (disposed || schoolPropsQueued) return;
      schoolPropsQueued = true;
      school.loadSchoolAssets(
        allowShadows,
        () => disposed,
        texQueue.enqueueObjectTextures,
        () => {
          schoolPropsTotal += 1;
        },
        () => {
          schoolPropsDone += 1;
          scheduleAssetProgress();
        },
      );
    };

    const onStudentCharSettled = () => {
      studentCharsDone += 1;
      scheduleAssetProgress();
    };

    const studentCharacter = buildPlayerCharacter(
      mats,
      allowShadows,
      'player_child',
      onStudentCharSettled,
      true,
    );
    studentCharacter.root.position.set(school.spawnPos.x, 0, school.spawnPos.z);
    studentCharacter.root.rotation.y = school.spawnPos.yaw;
    scene.add(studentCharacter.root);

    const studentNpcRigDefs: Array<{
      id: string;
      role: CharacterRole;
      model: string;
      phaseOffset: number;
    }> = [
      { id: 'npc-1', role: 'npc_boy', model: 'anak_laki_hijau', phaseOffset: 0.7 },
      { id: 'npc-2', role: 'npc_girl', model: 'anak_perempuan_biru', phaseOffset: 1.55 },
      { id: 'npc-3', role: 'npc_boy', model: 'anak_laki_kuning', phaseOffset: 2.35 },
      { id: 'npc-4', role: 'npc_girl', model: 'anak_perempuan_oranye', phaseOffset: 3.2 },
      { id: 'npc-5', role: 'npc_boy', model: 'anak_laki_merah', phaseOffset: 4.1 },
      { id: 'npc-6', role: 'npc_girl', model: 'anak_perempuan_toska', phaseOffset: 5.05 },
    ];
    const studentNpcRigs = new Map<string, { rig: CharacterRig; marker: THREE.Mesh }>();
    const npcMarkerGeo = new THREE.RingGeometry(0.32, 0.44, 24);
    const npcMarkerMatReady = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    const npcMarkerMatInjured = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    for (const def of studentNpcRigDefs) {
      const rig = buildPlayerCharacter(
        mats,
        allowShadows,
        def.role,
        onStudentCharSettled,
        true,
        `/assets/rocketbox/${def.model}.glb`,
        def.phaseOffset,
      );
      rig.setVisible(false);
      scene.add(rig.root);

      const marker = new THREE.Mesh(npcMarkerGeo, npcMarkerMatReady);
      marker.rotation.x = -Math.PI / 2;
      marker.position.y = 0.03;
      marker.visible = false;
      scene.add(marker);

      studentNpcRigs.set(def.id, { rig, marker });
    }

    // 6 ambient evacuating teachers, staff & student NPCs around exterior school courtyard (counted in preload, separate from 6 classmate counter)
    const schoolAmbientRigs: Array<{ def: AmbientCrowdNpcDef; rig: CharacterRig; yaw: number }> = [];
    for (const def of SCHOOL_COURTYARD_CROWD) {
      const rig = buildPlayerCharacter(
        mats,
        false,
        def.role,
        onStudentCharSettled,
        true,
        def.modelUrl,
        def.phaseOffset,
      );
      rig.root.position.set(def.x, def.y, def.z);
      rig.root.rotation.y = def.yaw;
      rig.root.scale.setScalar(def.scale);
      rig.setVisible(true);
      scene.add(rig.root);
      schoolAmbientRigs.push({ def, rig, yaw: def.yaw });
    }
    let schoolAmbientQueued = false;
    function ensureSchoolAmbientLoaded() {
      if (schoolAmbientQueued || disposed) return;
      schoolAmbientQueued = true;
      for (const item of schoolAmbientRigs) item.rig.ensureLoaded();
    }

    const ensureStudentCharsLoaded = () => {
      if (studentCharsQueued) return;
      studentCharsQueued = true;
      const batchCount = 1 + studentNpcRigs.size + schoolAmbientRigs.length;
      studentCharsTotal += batchCount;
      scheduleAssetProgress();
      studentCharacter.ensureLoaded();
      for (const { rig } of studentNpcRigs.values()) rig.ensureLoaded();
      ensureSchoolAmbientLoaded();
    };

    matKit.kickOffEnvironmentAssets();
    ensureSchoolAssetsQueued();
    ensureStudentCharsLoaded();
    loadInitComplete = true;
    scheduleAssetProgress();

    // Freeze static structural meshes in school
    scene.updateMatrixWorld(true);
    const dynamicSchoolNodes = new Set<THREE.Object3D>([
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
    freezeStaticSubtree(school.schoolGroup, dynamicSchoolNodes);

    const plasterDust = createPlasterDustEmitter(scene, isMobile);
    const ambientDust = createAmbientAndBreachDust(scene, particleTex, isMobile, 0, ROOM_HEIGHT);
    const navVisuals = createNavigationVisuals(scene);
    const debrisPool = createDebrisPool(scene, allowShadows, 0, ROOM_HEIGHT, 10);

    const schoolCracks = createStructuralCrackSystem(
      [
        { x: 22.41, y: 1.55, z: -5.6, w: 2.0, h: 1.6, rotY: -Math.PI / 2, threshold: 0.14 },
        { x: 13.8, y: 1.5, z: 1.67, w: 2.1, h: 1.6, rotY: Math.PI, threshold: 0.24 },
        { x: 7.0, y: 1.5, z: -1.67, w: 2.0, h: 1.6, rotY: 0, threshold: 0.34 },
        { x: 9.5, y: 0.025, z: 0.0, w: 2.5, h: 2.1, rotX: -Math.PI / 2, threshold: 0.26 },
        { x: 2.1, y: 0.025, z: 0.0, w: 2.3, h: 1.9, rotX: -Math.PI / 2, threshold: 0.42 },
      ],
      59,
    );
    school.schoolGroup.add(schoolCracks.group);

    const collapseDust = createDustBurstSystem(isMobile ? 48 : 96, 0xd8cfc0, 0.16);
    scene.add(collapseDust.points);

    const schoolArcs = createShortCircuitArcSystem(
      [{ id: 'sch_power_arc', x: school.powerPanelPos.x, y: 1.45, z: school.powerPanelPos.z, radius: 5.2 }],
      !isSoftwareGl,
    );
    school.schoolGroup.add(schoolArcs.group);

    let schoolDynVisuals: Array<{
      ev: DynamicRouteEvent;
      vis: ReturnType<typeof buildDynamicCollapseMesh>;
      parentGroup: THREE.Group;
      cx: number;
      cy: number;
      cz: number;
    }> = [];
    const bypassedDetours = new Set<string>();
    const rebuildSchoolDynamicEvents = (seedVal: number, schoolBarricadeX = 8.5) => {
      for (const old of schoolDynVisuals) {
        old.vis.dispose();
        old.parentGroup.remove(old.vis.root);
      }
      const evs = createSchoolDynamicEvents(seedVal, schoolBarricadeX);
      schoolDynVisuals = evs.map((ev) => {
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
        school.schoolGroup.add(vis.root);
        return { ev, vis, parentGroup: school.schoolGroup, cx, cy, cz };
      });
    };
    rebuildSchoolDynamicEvents(1, 8.5);

    const audio = new EarthquakeAudioEngine();
    audio.setMuted(mutedRef.current);
    audio.setPaused(modeRef.current !== 'playing' || briefingPausedRef.current);
    audioRef.current = audio;

    const radio = new RadioAlertSystem((sub) => {
      callbacksRef.current.onSubtitle(sub);
    });
    radio.setMuted(mutedRef.current);
    radio.setMagnitudeSeverity(targetMagnitudeRef.current);
    radio.setActive(modeRef.current === 'playing' || modeRef.current === 'paused');
    radio.setPaused(modeRef.current !== 'playing' || briefingPausedRef.current);
    radioRef.current = radio;

    const onGestureUnlockAudio = () => {
      audio.init();
      radio.unlock();
      unlockNpcCueAudio();
    };
    window.addEventListener('pointerdown', onGestureUnlockAudio, { capture: true, passive: true });
    window.addEventListener('touchstart', onGestureUnlockAudio, { capture: true, passive: true });
    window.addEventListener('keydown', onGestureUnlockAudio, { capture: true, passive: true });

    const camRaycaster = new THREE.Raycaster();
    const triggerHaptic = (pattern: number | number[]) => {
      if (!isMobile || mutedRef.current) return;
      safeVibrate(pattern);
    };

    const keys = new Set<string>();
    const activeFloor: FloorId = 'floor1';
    let playerX = school.spawnPos.x;
    let playerZ = school.spawnPos.z;
    const groundY = 0;
    let visualGroundY = 0;
    let jumpOffsetY = 0;
    let playerVy = 0;
    let onGround = true;
    let crouchToggle = false;
    let interactLockedUntilRelease = false;
    let lastInteractNodeId: string | null = null;
    let eyeHeight = EYE_STAND;
    let yaw = school.spawnPos.yaw;
    let pitch = -0.04;
    let bobPhase = 0;
    let footstepAccum = 0;
    let playerTrail: TrailPoint[] = [];
    const schoolEvacTrails = new Map<string, { wps: FloorPathPoint[]; cursor: number }>();

    let elapsed = 0;
    let totalTime = 0;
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
    let doorBreached = false;
    let doorBreachProgress = 0;
    let doorCreakTimer = 0;
    let doorOpenAngle = 0;
    let charYaw = school.spawnPos.yaw;
    let prevCamMode: 'third' | 'first' = cameraModeRef.current;
    const camTransition = createCameraTransitionState(cameraModeRef.current, groundY, 'school');
    let camLookSnapped = true;
    let camSnapped = true;
    let hapticCooldown = 0;
    let pWaveHapticFired = false;
    let sWaveHapticFired = false;
    let velSlideX = 0;
    let velSlideZ = 0;
    let glassTickTimer = 0;
    let arcBurstTimer = 3.2;
    let creakTimer = 1.8;
    let structuralStress = 0;
    let dropCoverRecorded = false;
    let hazardsSpotted = 0;
    const hazardsSpotTotal = 3;
    let timelineEvents: TimelineEventEntry[] = [];
    let aftershockWarnWasActive = false;
    let aftershockWarnAudioCooldown = 0;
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
    let prevActiveWallTier = 0;
    let prevActiveGlassTier = 0;
    let prolog: PrologChecklist = {
      inspectedDesk: false,
      inspectedWindow: false,
      inspectedDoor: false,
    };
    let focusBonusAwarded = false;
    let activeRunVariant: RunVariation = generateRunVariation(0, targetMagnitudeRef.current);
    let activeRunLayout: RunLayout = generateRunLayout();
    let runVariantCounter = 0;
    let fullSceneCompiled = false;
    let dangerTickTimer = 0;
    let ended = false;
    let hudEmitTimer = 0;
    let pointerLocked = false;
    let isDraggingLook = false;
    let lastDragX = 0;
    let lastDragY = 0;
    let quizzedFloors = new Set<FloorId>();
    let quizCorrect = 0;
    let quizTotal = 0;
    let zoneLessonTimer = 0;
    let contextLost = false;
    let camPullDist = 2.95;
    let camCrouchBlend = 0;
    let camCoverBlend = 0;
    let camLowCeilingBlend = 0;
    const _camCrouchParams = createSmoothCameraCrouchParams();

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

    let flags: PuzzleFlags = {
      evacuationOpen: false,
      gasValveClosed: true,
      powerF5Off: false,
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

    let npcs: NpcCompanion[] = [];
    const npcVisualStates = new Map<string, NpcVisualMotionState>();
    let interactables: InteractableNode[] = [];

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

    const countSchoolHazards = () => {
      const magDiff = getMagnitudeTaskDifficulty(targetMagnitudeRef.current);
      const powerActive = magDiff.schoolPowerTaskActive;
      return {
        cleared:
          (powerActive && flags.powerF5Off ? 1 : 0) +
          (flags.hasGoBag ? 1 : 0) +
          (flags.alarmF4Pulled ? 1 : 0),
        total: 2 + (powerActive ? 1 : 0),
      };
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
        const mp = projectWorldToMapNorm('student', playerX, playerZ, activeFloor);
        const resM = recordRouteMistakeWithTrail(
          routeMistakes,
          routePoints,
          {
            id: `bm_${Math.round(elapsed * 10)}_${routeMistakes.length}`,
            t: elapsed,
            normX: mp.normX,
            normY: mp.normY,
            floorLabel: 'Sekolah',
            kind: 'damage',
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

    const applyTraumaPulse = (amount: number, strong = true) => {
      if (amount <= 0 || ended) return;
      trauma = Math.min(0.32, trauma + (strong ? 0.16 : 0.08));
    };

    const finishRun = (completed: boolean) => {
      if (ended) return;
      ended = true;
      if (completed) {
        for (const n of npcs) {
          if (n.status !== 'trapped') {
            n.status = 'safe';
            n.hp = Math.max(20, n.hp);
          }
        }
      }
      audio.stopAll(true);
      radio.setActive(false);

      const hz = countSchoolHazards();
      const npcsSaved = npcs.filter((n) => n.status !== 'trapped' && n.hp > 0).length;
      const checklist: SafetyChecklist = {
        dropCoverHold: holdCoverTime >= 0.8 || coveredHazardTime >= 1.8 || flags.evacuationOpen,
        stayedInsideDuringPeak: !exitedDuringPeak,
        protectedDuringAftershock: true,
        avoidedElevator: true,
        neutralizedHazards: hz.cleared >= Math.min(2, hz.total),
        rescuedSurvivors: npcs.length === 0 || npcsSaved >= 1,
        reachedAssemblyPoint: completed,
      };
      const { score, grade, rank } = computeStudentSafetyScore(checklist, {
        completed,
        npcsSaved,
        npcsTotal: npcs.length,
        quizCorrect,
        quizTotal,
      });

      const npc1Entry = npcs.find((n) => n.id === 'npc-1');
      const npc1Saved = npc1Entry
        ? npc1Entry.status !== 'trapped' && npc1Entry.hp > 0
        : npcs.length === 0 || npcsSaved >= 1;
      const decisionLog = buildStudentDecisionLog({
        workTasksDoneCount: 0,
        dropCoverHold: checklist.dropCoverHold,
        stayedInsideDuringPeak: checklist.stayedInsideDuringPeak,
        avoidedElevator: checklist.avoidedElevator,
        npc1Saved,
        hazardsCleared: hz.cleared,
        hazardsTotal: hz.total,
        protectedDuringAftershock: checklist.protectedDuringAftershock,
        aftershockOccurred: false,
        hasGoBag: flags.hasGoBag,
        npcsSaved,
        npcsTotal: npcs.length,
        completed,
      });

      const fin = projectWorldToMapNorm('student', playerX, playerZ, activeFloor);
      const simDur = Math.max(1, Math.round(elapsed));
      const finalPts = recordRoutePoint(routePoints, {
        t: simDur,
        normX: fin.normX,
        normY: fin.normY,
        floor: activeFloor,
        kind: 'finish',
      });
      const detours: RouteDetourSummary[] = schoolDynVisuals.map((item) => {
        const bn = projectWorldToMapNorm('student', item.cx, item.cz, item.ev.floor);
        const dn = projectWorldToMapNorm(
          'student',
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
          floorLabel: 'Koridor Sekolah',
          triggered: item.ev.state !== 'armed',
          bypassedCleanly:
            bypassedDetours.has(item.ev.id) || Boolean(item.ev.valveCleared),
          kind: item.ev.kind,
          valveCleared: item.ev.valveCleared,
        };
      });

      const stats: RunStats = {
        scenarioId: 'campaign',
        survivedTime: elapsed,
        peakMagnitude,
        shelterAccuracy: coveredHazardTime > 0 && totalHazardTime > 0
          ? Math.round((coveredHazardTime / totalHazardTime) * 100)
          : 100,
        damageTaken: 0,
        hitsTaken: 0,
        finalHealth: 100,
        finalFocus: 100,
        minFocus: 100,
        completed,
        safetyScore: score,
        safetyRank: rank,
        safetyGrade: grade,
        npcsSaved,
        npcsTotal: npcs.length,
        hazardsCleared: hz.cleared,
        hazardsTotal: hz.total,
        workTasksCompleted: 0,
        reachedFloor: 'floor1',
        checklist,
        decisionLog,
        challengeMode: 'student',
        studentGrade: studentGradeRef.current,
        quizCorrect,
        quizTotal,
        roleBonus: 0,
        timeBonus: 0,
        hazardsSpotted,
        hazardsSpotTotal,
        timeline: timelineEvents,
        splitTimes,
        distanceTraveled: Math.round(distanceTraveled),
        hazardMap: buildBuildingHazardMap(flags, true),
        routeReplay: {
          mode: 'student',
          durationSec: simDur,
          points: finalPts,
          mistakes: routeMistakes,
          detours,
        },
      };
      callbacksRef.current.onGameEnd(stats);
    };

    const spawnDebris = (quakeIntensity: number) => {
      const sx = THREE.MathUtils.clamp(playerX + (Math.random() - 0.5) * 2.2, -4.4, 21.8);
      const sz = THREE.MathUtils.clamp(playerZ + (Math.random() - 0.5) * 2.2, -9.2, 9.2);
      const preset = getMagnitudePreset(targetMagnitudeRef.current);
      const baseDmg = 12 + Math.round(quakeIntensity * 8);
      const dmg = Math.max(4, Math.round(baseDmg * preset.damageScale));
      if (debrisPool.spawnAt(sx, sz, 0, ROOM_HEIGHT - 0.12, dmg)) {
        audio.playConcreteCrack();
      }
    };

    let targetCamZoom = 1.12;
    let camZoom = 1.12;
    const pendingQuizTimers = new Set<number>();
    const clearPendingQuizTimers = () => {
      for (const tid of pendingQuizTimers) window.clearTimeout(tid);
      pendingQuizTimers.clear();
    };
    const scheduleQuizTrigger = (floorId: FloorId) => {
      const tid = window.setTimeout(() => {
        pendingQuizTimers.delete(tid);
        if (!disposed && !ended && modeRef.current === 'playing' && !briefingPausedRef.current) {
          callbacksRef.current.onQuizTrigger?.(floorId);
        }
      }, 340);
      pendingQuizTimers.add(tid);
    };

    const resetSimulation = () => {
      clearPendingQuizTimers();
      targetCamZoom = 1.12;
      camZoom = 1.12;
      const gradeCfg = getStudentGradeConfig(studentGradeRef.current);
      ensureStudentCharsLoaded();
      matKit.kickOffEnvironmentAssets();
      ensureSchoolAssetsQueued();

      keys.clear();
      quizzedFloors = new Set<FloorId>();
      quizCorrect = 0;
      quizTotal = 0;
      jumpOffsetY = 0;
      playerVy = 0;
      onGround = true;
      eyeHeight = EYE_STAND;
      bobPhase = 0;
      footstepAccum = 0;
      elapsed = 0;
      peakMagnitude = 0;
      distanceTraveled = 0;
      splitTimes = [];
      routePoints = [];
      routeMistakes = [];
      bypassedDetours.clear();
      coveredHazardTime = 0;
      totalHazardTime = 0;
      holdCoverTime = 0;
      aftershockProtectTime = 0;
      exitedDuringPeak = false;

      const magDiff = getMagnitudeTaskDifficulty(targetMagnitudeRef.current);
      doorBreached = !magDiff.schoolDoorJammed;
      doorBreachProgress = doorBreached ? 1 : 0;
      doorCreakTimer = 0;
      doorOpenAngle = doorBreached ? -Math.PI * 0.68 : 0;
      crouchToggle = false;
      interactLockedUntilRelease = false;
      lastInteractNodeId = null;
      snapCameraTransition(camTransition, cameraModeRef.current, groundY, 'school');
      camLookSnapped = true;
      camSnapped = true;
      hapticCooldown = 0;
      pWaveHapticFired = false;
      sWaveHapticFired = false;
      velSlideX = 0;
      velSlideZ = 0;
      glassTickTimer = 0;
      creakTimer = 1.8;
      dropCoverRecorded = false;
      hazardsSpotted = 0;
      timelineEvents = [];
      aftershockWarnWasActive = false;
      aftershockWarnAudioCooldown = 0;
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
      zoneLessonTimer = 0;
      camPullDist = 2.95;
      prolog = { inspectedDesk: false, inspectedWindow: false, inspectedDoor: false };
      focusBonusAwarded = false;

      activeRunLayout = generateRunLayout(undefined, activeRunLayout);
      structuralStress = 0;
      schoolCracks.reset();
      rebuildSchoolDynamicEvents(
        activeRunLayout.seed,
        activeRunLayout.microEvents.schoolBarricadeX,
      );
      school.applyTaskLayout(activeRunLayout.schoolTasks);
      schoolArcs.setSourcePosition(
        'sch_power_arc',
        school.powerPanelPos.x,
        1.45,
        school.powerPanelPos.z,
      );
      schoolObjectivePositions.uksBagLabel = activeRunLayout.schoolTasks.uksBag.label;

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
      charYaw = yaw;
      visualGroundY = 0;
      playerTrail = [{ x: playerX, y: 0, z: playerZ }];
      schoolEvacTrails.clear();

      const makeNpc = (
        id: string,
        name: string,
        x: number,
        z: number,
        yawVal: number,
        slot: number,
        role: NpcRole,
        roleLabel: string,
        roleSpeedMult: number,
      ): NpcCompanion => ({
        id,
        name,
        floor: 'floor1',
        x,
        y: 0,
        z,
        yaw: yawVal,
        hp: 100,
        status: 'trapped',
        isProtecting: false,
        followSlotIndex: slot,
        trailCursor: 0,
        role,
        roleLabel,
        roleSpeedMult,
      });

      const sN = activeRunLayout.schoolNpcs;
      npcs = [
        makeNpc('npc-1', 'Dimas', sN['npc-1'].x, sN['npc-1'].z, sN['npc-1'].yaw, 0, 'worker', sN['npc-1'].areaLabel ?? 'Kelas 1', 1.04),
        makeNpc('npc-2', 'Siti', sN['npc-2'].x, sN['npc-2'].z, sN['npc-2'].yaw, 1, 'support', sN['npc-2'].areaLabel ?? 'Kelas 3', 1.02),
        makeNpc('npc-3', 'Budi', sN['npc-3'].x, sN['npc-3'].z, sN['npc-3'].yaw, 2, 'worker', sN['npc-3'].areaLabel ?? 'Kelas 4', 1.0),
        makeNpc('npc-4', 'Ayu', sN['npc-4'].x, sN['npc-4'].z, sN['npc-4'].yaw, 3, 'support', sN['npc-4'].areaLabel ?? 'Kelas 6 · UKS', 1.02),
        makeNpc('npc-5', 'Raka', sN['npc-5'].x, sN['npc-5'].z, sN['npc-5'].yaw, 4, 'worker', sN['npc-5'].areaLabel ?? 'Kelas 7', 1.04),
        makeNpc('npc-6', 'Putri', sN['npc-6'].x, sN['npc-6'].z, sN['npc-6'].yaw, 5, 'support', sN['npc-6'].areaLabel ?? 'Kelas 2', 1.02),
      ];

      for (const node of interactables) {
        if (node.type === 'npc_rescue' && node.npcId) {
          const matchedNpc = npcs.find((n) => n.id === node.npcId);
          if (matchedNpc) {
            node.x = matchedNpc.x;
            node.z = matchedNpc.z;
            if (matchedNpc.roleLabel) {
              node.label = `Ajak ${matchedNpc.name} (${matchedNpc.roleLabel})`;
              node.hint = `Ajak ${matchedNpc.name} di ${matchedNpc.roleLabel} ikut ke Titik Kumpul`;
            }
          }
        } else if (node.id === 'uks-bag-school') {
          const uksRoom = activeRunLayout.schoolTasks.uksBag.label;
          node.label = `Ambil Tas P3K (${uksRoom})`;
          node.hint = `Bawa perlengkapan P3K dari ${uksRoom}`;
        }
      }

      if (import.meta.env.DEV) {
        (window as unknown as Record<string, unknown>).__SGK_LAYOUT__ = {
          seed: activeRunLayout.seed,
          mode: 'student',
          tasks: activeRunLayout.schoolTasks,
          npcs: npcs.map((n) => ({
            id: n.id,
            name: n.name,
            floor: n.floor,
            x: n.x,
            z: n.z,
            roleLabel: n.roleLabel,
          })),
        };
      }

      ambientDust.resetBreach();
      studentCharacter.reset();
      studentCharacter.root.position.set(playerX, 0, playerZ);
      studentCharacter.root.rotation.y = charYaw;
      studentCharacter.root.scale.setScalar(gradeCfg.characterScale);

      npcVisualStates.clear();
      for (const { rig, marker } of studentNpcRigs.values()) {
        rig.reset();
        rig.setVisible(false);
        marker.visible = false;
        rig.root.scale.setScalar(gradeCfg.characterScale);
      }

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

      school.doorPivot.rotation.y = doorBreached ? -Math.PI * 0.68 : 0;
      school.powerHandle.rotation.x = flags.powerF5Off ? -0.9 : 0;
      school.powerLedMat.color.setHex(flags.powerF5Off ? 0x16a34a : 0xd92d20);
      school.powerLedMat.emissive.setHex(flags.powerF5Off ? 0x16a34a : 0xd92d20);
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
      for (const ct of school.ceilingTiles) {
        ct.mesh.position.y = ct.homeY;
        ct.mesh.rotation.set(0, 0, 0);
        ct.fallen = false;
        ct.velY = 0;
      }
      school.damageLayer.reset();
      prevActiveWallTier = 0;
      prevActiveGlassTier = 0;
      plasterDust.reset();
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
        ms.group.visible = ms.minMedkitCount <= resetPreset.medkitCount;
      }

      debrisPool.resetAll();
      fog.density = 0.012;
      fog.color.setHex(0x1e2c3e);
      hemiLight.intensity = 0.88;
      roomLight.position.set(playerX, 2.42, playerZ);
      roomLight.intensity = 7.5;
      if (healthBarRef.current) healthBarRef.current.style.transform = 'scaleX(1)';
      if (damageVignetteRef.current) damageVignetteRef.current.style.opacity = '0';

      if (modeRef.current === 'playing' && !briefingPausedRef.current) {
        radio.triggerOnce('sch_start', RADIO_MESSAGES.schoolStart, 'info', 'chime', 7000, 'schoolStart');
      }
    };

    resetSimulation();
    resetFnRef.current = resetSimulation;

    if (quizControlRef) {
      quizControlRef.current = {
        recordAnswer: (isCorrect: boolean) => {
          quizTotal += 1;
          if (isCorrect) {
            quizCorrect += 1;
            audio.playNpcRescueChime();
          }
          hudEmitTimer = 1;
        },
      };
    }

    const getSchoolArea = (x: number, z: number): PlayerArea => {
      if (x < school.mainExitDoorLineX) return 'courtyard';
      if (Math.abs(z) <= 1.8) return 'corridor';
      return 'office';
    };

    let isPinchingZoom = false;
    let pinchLastDist = 0;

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
        callbacksRef.current.onToggleCameraMode();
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
        if (hasBlockingOverlayModal() || isInteractiveFormElement(e.target)) {
          return;
        }
        if (
          (modeRef.current === 'playing' && !briefingPausedRef.current) ||
          modeRef.current === 'paused'
        ) {
          callbacksRef.current.onTogglePause();
        }
        return;
      }
      if (
        code === 'KeyR' &&
        !e.repeat &&
        modeRef.current !== 'title' &&
        !briefingPausedRef.current &&
        !hasBlockingOverlayModal() &&
        !isInteractiveFormElement(e.target)
      ) {
        callbacksRef.current.onRequestRestart();
        return;
      }
      if (activePlay) {
        audio.init();
        radio.unlock();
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
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => onResize()) : null;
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
    try {
      if (!isSoftwareGl) renderer.compile(scene, camera);
    } catch {
      // Safe fallback if driver rejects compile pass
    }

    const afterDrawPacer = createAfterDrawPacer(renderer, () => disposed);
    const framePacer = createFrameRatePacer(qualityProfile.targetFps);
    let lastTime = performance.now();
    let rafId = 0;
    let softwareStaticRendered = false;
    let softwareTitleStaticKey = '';

    let lastAudioShouldPause: boolean | null = null;

    const tick = () => {
      if (disposed) return;

      const now = performance.now();
      const currentMode = modeRef.current;
      const isBriefing = currentMode === 'playing' && briefingPausedRef.current;
      const isIdleStatic =
        currentMode === 'paused' ||
        currentMode === 'victory' ||
        currentMode === 'gameover' ||
        ended ||
        isBriefing;
      const activeTargetFps = isIdleStatic ? qualityProfile.idleFps : qualityProfile.targetFps;

      if (!isSoftwareGl && firstFrameRendered && !framePacer.shouldRender(now, activeTargetFps)) {
        rafId = requestAnimationFrame(tick);
        return;
      }

      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
      totalTime += dt;
      const audioShouldPause =
        currentMode === 'paused' ||
        currentMode === 'victory' ||
        currentMode === 'gameover' ||
        ended ||
        isBriefing;
      if (audioShouldPause !== lastAudioShouldPause) {
        lastAudioShouldPause = audioShouldPause;
        audio.setPaused(audioShouldPause);
      }

      if (texQueue.pendingCount() > 0 && !isSoftwareGl) {
        texQueue.flushBatch(renderer, currentMode === 'title' || isBriefing ? 16 : 4);
        if (texQueue.pendingCount() === 0) {
          scheduleAssetProgress();
        }
      }

      if (
        !fullSceneCompiled &&
        !isSoftwareGl &&
        loadInitComplete &&
        matKit.isEnvQueued() &&
        matKit.getEnvDone() >= matKit.envTotal &&
        schoolPropsQueued &&
        schoolPropsDone >= schoolPropsTotal &&
        studentCharsQueued &&
        studentCharsDone >= studentCharsTotal &&
        texQueue.pendingCount() === 0 &&
        (currentMode === 'title' || isBriefing)
      ) {
        try {
          renderer.compile(scene, camera);
        } catch {
          // Safe fallback if driver rejects compile pass
        }
        fullSceneCompiled = true;
        scheduleAssetProgress();
      }

      if (currentMode === 'title') {
        const sway = Math.sin(totalTime * 0.24);
        camera.position.set(
          16.35 + sway * 0.24,
          1.54 + Math.cos(totalTime * 0.31) * 0.04,
          -3.55 + Math.cos(totalTime * 0.19) * 0.16,
        );
        _lookTarget.set(19.6, 1.15, -5.4 + sway * 0.16);
        hemiLight.intensity = 0.96;
        roomLight.position.set(19.0, 2.42, -5.8);
        roomLight.intensity = 7.5;
        school.shelterDecalMats.forEach((m) => {
          m.opacity = 0.25;
        });
        camera.lookAt(_lookTarget);
        audio.setPaused(true);
        navVisuals.hideAll();
        ambientDust.setAmbientOpacity(0.09);
        studentCharacter.setVisible(false);
        for (const { rig, marker } of studentNpcRigs.values()) {
          rig.setVisible(false);
          marker.visible = false;
        }

        const titleKey = `student:${studentGradeRef.current}`;
        if (isSoftwareGl && softwareTitleStaticKey === titleKey && firstFrameRendered) {
          afterDrawPacer.scheduleDelay(tick, 180);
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
        if (isSoftwareGl) afterDrawPacer.schedule(tick);
        else rafId = requestAnimationFrame(tick);
        return;
      }
      softwareTitleStaticKey = '';

      const isPlayingActive = currentMode === 'playing' && !ended && !isBriefing;
      if (isPlayingActive) {
        elapsed += dt;
      }

      const preset = getMagnitudePreset(targetMagnitudeRef.current);
      const quake = evaluateScenarioQuake(elapsed, 'campaign', preset.value, 'student');
      const activePhase: QuakePhase = quake.phase;
      const baseIntensity = quake.intensity;
      const baseMagnitude = quake.magnitude;
      if (quake.evacuationOpen) flags.evacuationOpen = true;
      if (baseMagnitude > peakMagnitude) peakMagnitude = baseMagnitude;

      if (isPlayingActive) {
        if (quake.phase === 'calm') {
          radio.triggerOnce('sch_start', RADIO_MESSAGES.schoolStart, 'info', 'chime', 7000, 'schoolStart');
        } else if (quake.phase === 'p_wave') {
          const magAlert = resolveMagnitudeRadioAlert('school', preset.value);
          radio.setMagnitudeSeverity(magAlert.tier);
          radio.triggerOnce('sch_p_wave', magAlert.text, 'warning', 'chime', 7500, magAlert.messageKey);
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
      }

      const touch = touchInputRef.current;
      if (Math.abs(touch.lookDeltaX) > 0 || Math.abs(touch.lookDeltaY) > 0) {
        if (isPlayingActive && !isPinchingZoom) {
          yaw -= touch.lookDeltaX * 0.0045;
          pitch = THREE.MathUtils.clamp(pitch - touch.lookDeltaY * 0.0045, -1.12, 1.05);
        }
        touch.lookDeltaX = 0;
        touch.lookDeltaY = 0;
      }

      const isCrouching =
        crouchToggle ||
        keys.has('ControlLeft') ||
        keys.has('ControlRight') ||
        touch.crouching;

      const holdKeyPressed = keys.has('KeyE') || touch.holdAction;
      const rawInteractPressed = keys.has('KeyF') || touch.breachDoor;
      if (!rawInteractPressed) {
        interactLockedUntilRelease = false;
        lastInteractNodeId = null;
      }

      let moveForward = 0;
      let moveRight = 0;
      if (isPlayingActive) {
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

      const area = getSchoolArea(playerX, playerZ);
      const inShelter = isPointUnderShelter(playerX, playerZ, isCrouching, school.shelters, 0.12, groundY);
      const isHoldingOn = inShelter && holdKeyPressed;
      const isProtectingHead = holdKeyPressed && !inShelter && area !== 'courtyard';

      // Contextual Interactions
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
              if (doorCreakTimer <= 0) {
                doorCreakTimer = 0.52;
                audio.playDoorCreak();
                audio.playConcreteCrack();
              }
            } else if (node.type === 'power_panel_f5') {
              school.powerHandle.rotation.x = -0.95 * node.progress;
            } else if (node.type === 'alarm_pull_f4') {
              school.alarmHandle.rotation.z = -0.65 * node.progress;
            } else if (node.type === 'medkit') {
              let medPan = 0;
              let bestPanDist = 9.5;
              for (const n of npcs) {
                if (n.hp <= 0) continue;
                const dMed = Math.hypot(playerX - n.x, playerZ - n.z);
                if (n.status !== 'trapped' && dMed <= 8.5) {
                  const curP = npcPanicLevels.get(n.id) ?? 48;
                  npcPanicLevels.set(n.id, Math.max(10, curP - 22 * dt));
                  if (dMed < bestPanDist) {
                    bestPanDist = dMed;
                    medPan = computeSpatialAudioPan(playerX, playerZ, charYaw, n.x, n.z);
                  }
                }
              }
              stepMedkitHoldAudioState({
                progress: node.progress,
                nodeId: node.id,
                playedSteps: medkitStepPlayed,
                pan: medPan,
                playStep: (step, pan) => audio.playMedkitApplyStep(step, pan),
              });
            } else if ((node.type === 'npc_assist' || node.type === 'npc_rescue') && node.npcId) {
              const curP = npcPanicLevels.get(node.npcId) ?? 65;
              npcPanicLevels.set(node.npcId, Math.max(12, curP - 28 * dt));
              if (node.type === 'npc_assist') {
                const assistTarget = npcs.find((n) => n.id === node.npcId);
                const assistPan = assistTarget
                  ? computeSpatialAudioPan(playerX, playerZ, charYaw, assistTarget.x, assistTarget.z)
                  : 0;
                stepMedkitHoldAudioState({
                  progress: node.progress,
                  nodeId: node.id,
                  playedSteps: medkitStepPlayed,
                  pan: assistPan,
                  playStep: (step, pan) => audio.playMedkitApplyStep(step, pan),
                });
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
                scheduleQuizTrigger('floor5');
              }
              doorBreachProgress = 1;
              audio.playDoorSlam();
              audio.playLightRubbleScatter(0.8, 0, 'gravel');
              trauma = Math.min(1, trauma + 0.25);
              triggerHaptic([140, 45, 110]);
              recordTimeline('milestone', node.label, 'Pintu kelas dibuka setelah guncangan mereda', 2);
            } else if (node.type === 'hazard_spot') {
              hazardsSpotted += 1;
              audio.playNpcRescueChime();
              triggerHaptic(55);
              recordTimeline('prep', node.label, 'Potensi bahaya kelas diamankan sebelum gempa memuncak', 1);
            } else if (node.type === 'power_panel_f5') {
              flags.powerF5Off = true;
              school.powerHandle.rotation.x = -0.95;
              school.powerLedMat.color.setHex(0x009b4d);
              school.powerLedMat.emissive.setHex(0x009b4d);
              radio.broadcast(RADIO_MESSAGES.schoolPowerOff, 'safe', 'chime', 5500);
              audio.playBreakerClunk();
              triggerHaptic(85);
              recordTimeline('milestone', node.label, 'Arus listrik koridor diputus untuk cegah korsleting', 2);
            } else if (node.type === 'alarm_pull_f4') {
              flags.alarmF4Pulled = true;
              school.alarmHandle.rotation.z = -0.65;
              school.alarmLedMat.color.setHex(0x009b4d);
              school.alarmLedMat.emissive.setHex(0x009b4d);
              radio.broadcast(RADIO_MESSAGES.schoolAlarmDone, 'safe', 'chime', 5500);
              audio.playEvacuationSirenBurst(4.5, 0, 'school_bell');
              triggerHaptic([80, 40, 80]);
              recordTimeline('milestone', node.label, 'Bel evakuasi sekolah dibunyikan untuk seluruh kelas', 2);
            } else if (node.type === 'go_bag') {
              flags.hasGoBag = true;
              school.uksBagGroup.visible = false;
              radio.broadcast(RADIO_MESSAGES.schoolUksPicked, 'safe', 'chime', 5500);
              audio.playNpcRescueChime();
              triggerHaptic(65);
              recordTimeline('prep', node.label, 'Perlengkapan darurat & P3K UKS dibawa saat evakuasi', 2);
            } else if (node.type === 'main_exit_door') {
              flags.mainDoorOpened = true;
              audio.playDoorSlam();
              trauma = Math.min(1, trauma + 0.12);
              triggerHaptic([100, 40, 80]);
              recordTimeline('milestone', node.label, 'Berhasil keluar dari gedung sekolah menuju lapangan', 2);
              if (callbacksRef.current.onQuizTrigger && !quizzedFloors.has('floor1')) {
                quizzedFloors.add('floor1');
                scheduleQuizTrigger('floor1');
              }
            } else if (node.type === 'medkit') {
              let relievedSpeaker: NpcCompanion | null = null;
              let relievedDist = 9.5;
              for (const n of npcs) {
                if (n.status !== 'trapped') {
                  n.hp = Math.min(100, n.hp + 25);
                  if (n.hp >= 40 && n.status === 'injured') n.status = 'following';
                }
                const dMed = Math.hypot(playerX - n.x, playerZ - n.z);
                const prevPanic = npcPanicLevels.get(n.id);
                if (prevPanic !== undefined && dMed <= 9.5) {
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
              medkitHealedAt = Date.now();
              const ms = school.medkitStations.find((s) => s.id === node.id);
              if (ms) ms.group.visible = false;
              const medPan = relievedSpeaker
                ? computeSpatialAudioPan(playerX, playerZ, charYaw, relievedSpeaker.x, relievedSpeaker.z)
                : 0;
              audio.playMedkitReliefChime(medPan);
              actionPulsePose = 'use_medkit';
              actionPulseDur = 0.98;
              actionPulseTimer = 0.98;
              triggerHaptic(60);
              recordTimeline('rescue', node.label, 'Kondisi diri dan teman sekelas dipulihkan', 2);
            } else if (node.type === 'npc_assist' && node.npcId) {
              const injuredTarget = npcs.find((n) => n.id === node.npcId);
              if (injuredTarget) {
                injuredTarget.hp = Math.min(100, injuredTarget.hp + 38);
                injuredTarget.status = 'following';
                const wpsInjured = computeSchoolPathWaypoints(injuredTarget.x, injuredTarget.z, school.assemblyZone);
                schoolEvacTrails.set(injuredTarget.id, { wps: wpsInjured, cursor: 0 });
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
                  'Pertolongan pertama berhasil, teman siap berjalan kembali',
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
                const wps = computeSchoolPathWaypoints(targetNpc.x, targetNpc.z, school.assemblyZone);
                schoolEvacTrails.set(targetNpc.id, { wps, cursor: 0 });
                audio.playNpcRescueChime();
                actionPulsePose = 'help_npc';
                actionPulseDur = 0.95;
                actionPulseTimer = 0.95;
                radio.broadcast(RADIO_MESSAGES.schoolNpcJoined, 'safe', 'chime', 5000);
                triggerHaptic([55, 35, 55]);
                recordTimeline(
                  'rescue',
                  `Selamatkan ${targetNpc.name}`,
                  `${targetNpc.roleLabel} dievakuasi & menuju lapangan sekolah`,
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

      const targetDoorAngle = doorBreached ? -Math.PI * 0.68 : -doorBreachProgress * 0.14;
      doorOpenAngle = THREE.MathUtils.damp(doorOpenAngle, targetDoorAngle, 4.5, dt);
      school.doorPivot.rotation.y = doorOpenAngle;

      const targetMainAngle = flags.mainDoorOpened ? Math.PI * 0.52 : 0;
      mainDoorAngle = THREE.MathUtils.damp(mainDoorAngle, targetMainAngle, 4.5, dt);
      school.mainExitLeftPivot.rotation.y = mainDoorAngle;
      school.mainExitRightPivot.rotation.y = -mainDoorAngle;

      const aftershockActive =
        quake.phase === 'aftershock_1' || quake.phase === 'aftershock_2';
      const activeAftershockWarning: AftershockWarningInfo | null =
        isPlayingActive && !ended && area !== 'courtyard' && !aftershockActive
          ? computeAftershockEarlyWarning(elapsed, 'campaign', preset.value, 'student')
          : null;

      const warnCue = advanceAftershockPreTremorState({
        isPlayingActive,
        warningActive: Boolean(activeAftershockWarning),
        warningSecondsLeft: activeAftershockWarning?.secondsLeft ?? 0,
        wasActive: aftershockWarnWasActive,
        cooldownSec: aftershockWarnAudioCooldown,
        dt,
        computeCadenceSec: EarthquakeAudioEngine.computeCadenceSec,
      });
      aftershockWarnWasActive = warnCue.wasActive;
      aftershockWarnAudioCooldown = warnCue.cooldownSec;
      if (warnCue.cueKind === 'onset' && activeAftershockWarning) {
        audio.playAftershockEarlyWarning('onset', 0.45);
        triggerHaptic([60, 70, 60]);
      } else if (warnCue.cueKind === 'pulse' && activeAftershockWarning) {
        audio.playAftershockEarlyWarning('pulse', activeAftershockWarning.progress);
      }

      const warnPreTremorIntensity =
        activeAftershockWarning && !aftershockActive
          ? 0.08 + 0.08 * activeAftershockWarning.progress
          : 0;
      const effectiveIntensity = Math.max(baseIntensity, warnPreTremorIntensity);
      const effectiveMagnitude = baseMagnitude;
      if (effectiveMagnitude > peakMagnitude) peakMagnitude = effectiveMagnitude;

      if (isPlayingActive) {
        if (isHoldingOn && (quake.phase === 'p_wave' || quake.phase === 's_wave' || quake.isShakingHazard)) {
          holdCoverTime += dt;
          if (!dropCoverRecorded && holdCoverTime >= 1.1) {
            dropCoverRecorded = true;
            recordTimeline(
              'milestone',
              'Berlindung Drop, Cover, Hold On',
              'Berlindung di bawah meja sekolah kokoh saat guncangan memuncak',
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

      if (quake.phase === 's_wave' && area !== 'office') {
        exitedDuringPeak = true;
        recordTimeline(
          'mistake',
          'Keluar Kelas Saat S-Wave',
          'Meninggalkan meja lindung ketika guncangan gempa masih memuncak',
          9,
        );
      }

      audio.updateSteamHiss(0);
      const underLowObstacle = isPointInBox(playerX, playerZ, school.lowCeilingZone);
      const inGlass = isPlayingActive && isPointInBox(playerX, playerZ, school.glassZone);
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

      const smokeEval = isPlayingActive
        ? evaluateIndoorSmokeHazard({
            isIndoors: area !== 'courtyard',
            isCrouching,
            isProtectingHead,
            nearActiveFire: false,
            nearActiveSteam: false,
            quakeIntensity: effectiveIntensity,
            isAftershock: aftershockActive,
            damageTier: preset.damageTier,
          })
        : { smokeLevel: 0, isDense: false, needsCrouch: false, focusDrainPerSec: 0 };

      // Locomotion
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
        (keys.has('ShiftLeft') || keys.has('ShiftRight') || touchPushMag > 0.88);

      const moveSpeed = inGlass && !isCrouching
        ? 1.55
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
      const velDamp = moveLen > 0.05 ? 18.0 : 22.0;
      velSlideX = THREE.MathUtils.damp(velSlideX, targetVx, velDamp, dt);
      velSlideZ = THREE.MathUtils.damp(velSlideZ, targetVz, velDamp, dt);

      let dx = velSlideX * dt;
      let dz = velSlideZ * dt;
      if (isPlayingActive && quake.isShakingHazard && !isHoldingOn && area !== 'courtyard') {
        dx += noise.x * 16 * dt;
        dz += noise.z * 16 * dt;
      }

      if (isPlayingActive && effectiveIntensity > 0.05) {
        structuralStress = Math.min(1, structuralStress + effectiveIntensity * dt * 0.12);
      }
      schoolCracks.update(structuralStress, dt);
      collapseDust.updateAmbient(
        playerX,
        0,
        playerZ,
        3.2,
        effectiveIntensity > 0.08 ? effectiveIntensity * 0.75 : 0,
        dt,
      );

      const activeSchoolArcs = new Set<string>();
      if (flags.evacuationOpen && !flags.powerF5Off) {
        activeSchoolArcs.add('sch_power_arc');
      }
      schoolArcs.update(activeSchoolArcs, totalTime);

      dynSteamWarningCooldown = Math.max(0, dynSteamWarningCooldown - dt);
      dynGypsumBumpCooldown = Math.max(0, dynGypsumBumpCooldown - dt);
      inDynGypsumCrawl = false;
      inDynSteamJet = false;
      let nearDynValveEv: DynamicRouteEvent | null = null;
      let nearDynValveVis: (typeof schoolDynVisuals)[number] | null = null;

      const dynamicSolidBoxes: AxisBox[] = [];
      for (const item of schoolDynVisuals) {
        const phaseReady = isPlayingActive && doorBreached;
        const stepRes = stepDynamicCollapseEvent(item.ev, playerX, playerZ, phaseReady, dt);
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
            'schoolDetourHint',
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
          if (Math.hypot(playerX - item.ev.detourWaypoint.x, playerZ - item.ev.detourWaypoint.z) <= 1.35) {
            if (!bypassedDetours.has(item.ev.id)) {
              bypassedDetours.add(item.ev.id);
              const dp = projectWorldToMapNorm('student', playerX, playerZ, activeFloor);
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

          const passage = evaluateDynamicObstaclePassage(item.ev, playerX, playerZ, isCrouching);
          if (item.ev.kind === 'crawl_gypsum') {
            if (passage.underGypsum) inDynGypsumCrawl = true;
            if (passage.hitHead && dynGypsumBumpCooldown <= 0 && !ended) {
              dynGypsumBumpCooldown = 2.6;
              audio.playDebrisImpact(0.5);
              const mp = projectWorldToMapNorm('student', playerX, playerZ, activeFloor);
              const gypRes = recordRouteMistakeWithTrail(
                routeMistakes,
                routePoints,
                {
                  id: `gyp_${Math.round(elapsed * 10)}`,
                  t: elapsed,
                  normX: mp.normX,
                  normY: mp.normY,
                  floorLabel: 'Koridor Sekolah',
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
              if (dynSteamWarningCooldown <= 0 && !ended) {
                dynSteamWarningCooldown = 3.2;
                const mp = projectWorldToMapNorm('student', playerX, playerZ, activeFloor);
                const stmRes = recordRouteMistakeWithTrail(
                  routeMistakes,
                  routePoints,
                  {
                    id: `stm_${Math.round(elapsed * 10)}`,
                    t: elapsed,
                    normX: mp.normX,
                    normY: mp.normY,
                    floorLabel: 'Koridor Sekolah',
                    kind: 'hazard',
                    title: 'Terkena semburan pipa uap',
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
            audio.playValveTurn();
            triggerHaptic(75);
            radio.broadcast('Katup tekanan darurat ditutup! Jalur kini aman.', 'safe', 'chime', 4200);
            const vp = projectWorldToMapNorm('student', playerX, playerZ, activeFloor);
            routePoints = recordRoutePoint(routePoints, {
              t: elapsed,
              normX: vp.normX,
              normY: vp.normY,
              floor: activeFloor,
              kind: 'valve',
              label: 'Tutup katup pelepas tekanan darurat',
            });
            recordTimeline('milestone', 'Tutup Katup Uap Darurat', 'Tekanan pipa uap di koridor berhasil dihentikan', 2);
          }
        } else if (dynSteamValveHold > 0) {
          dynSteamValveHold = Math.max(0, dynSteamValveHold - dt * 1.4);
        }
      } else {
        dynSteamValveHold = Math.max(0, dynSteamValveHold - dt * 1.8);
      }

      if (isPlayingActive && !ended) {
        const rp = projectWorldToMapNorm('student', playerX, playerZ, activeFloor);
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

      const activeSolidObstacles =
        dynamicSolidBoxes.length > 0
          ? [...school.solidObstacles, ...dynamicSolidBoxes]
          : school.solidObstacles;

      if (isPlayingActive) {
        let nextX = playerX + dx;
        let nextZ = playerZ + dz;

        if (!doorBreached && playerX > 18.2 && playerX < 19.8 && playerZ <= -1.65 && nextZ > -1.98) {
          nextZ = -1.98;
        }
        if (!doorBreached && playerX >= 15.5 && nextX < 15.7) {
          nextX = 15.7;
        }
        if (!isCrouching && !underLowObstacle) {
          const lowSlide = resolveLowObstacleAxisSlide({
            playerX,
            playerZ,
            nextX,
            nextZ,
            zone: school.lowCeilingZone,
          });
          nextX = lowSlide.x;
          nextZ = lowSlide.z;
        }
        if (
          !flags.mainDoorOpened &&
          playerX >= school.mainExitDoorLineX &&
          nextX < school.mainExitDoorLineX + 0.25
        ) {
          nextX = Math.max(nextX, school.mainExitDoorLineX + 0.25);
        }
        if (!isCrouching) {
          const deskSlide = resolveShelterDeskCollision({
            playerX,
            playerZ,
            nextX,
            nextZ,
            shelters: school.shelters,
            playerRadius: PLAYER_RADIUS,
            padRatio: 0.72,
          });
          nextX = deskSlide.x;
          nextZ = deskSlide.z;
        }

        const resolved = resolveWalkablePosition3D(
          playerX,
          groundY,
          playerZ,
          nextX,
          nextZ,
          PLAYER_RADIUS,
          school.walkableZones,
          activeSolidObstacles,
        );
        const stepDist = Math.hypot(resolved.x - playerX, resolved.z - playerZ);
        if (stepDist > 0 && stepDist < 2.0) {
          const prevDist = distanceTraveled;
          distanceTraveled += stepDist;
          splitTimes = recordSplitPoint(splitTimes, prevDist, distanceTraveled, elapsed, 10);
        }
        playerX = resolved.x;
        playerZ = resolved.z;

        if (
          playerX < 6.0 &&
          Math.abs(playerZ) < 1.75 &&
          callbacksRef.current.onQuizTrigger &&
          !quizzedFloors.has('floor3')
        ) {
          quizzedFloors.add('floor3');
          scheduleQuizTrigger('floor3');
        }

        if (zoneLessonTimer > 0) {
          zoneLessonTimer = Math.max(0, zoneLessonTimer - dt);
        }

        const lastPt = playerTrail[playerTrail.length - 1];
        if (!lastPt || Math.hypot(playerX - lastPt.x, playerZ - lastPt.z) >= 0.45) {
          if (playerTrail.length < 700) {
            playerTrail.push({ x: playerX, y: 0, z: playerZ });
          } else {
            playerTrail.shift();
            playerTrail.push({ x: playerX, y: 0, z: playerZ });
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
            school.walkableZones,
            true,
          );
          const strideThreshold = isCrouching ? 0.85 : 0.72;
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

      const distToAssembly = Math.hypot(
        playerX - school.assemblyZone.x,
        playerZ - school.assemblyZone.z,
      );
      if (isPlayingActive && flags.mainDoorOpened && distToAssembly <= school.assemblyZone.radius) {
        finishRun(true);
      }

      if (isPlayingActive && quake.phase === 'calm') {
        if (
          !prolog.inspectedDesk &&
          (inShelter ||
            school.shelters.some(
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
        if (!prolog.inspectedWindow && playerZ < -8.5 && playerX > 15.5) {
          prolog.inspectedWindow = true;
          audio.playNpcRescueChime();
        }
        if (
          !prolog.inspectedDoor &&
          Math.hypot(playerX - school.doorBreachPos.x, playerZ - school.doorBreachPos.z) < 1.65
        ) {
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
        }
      }

      // Step Classmate NPCs
      if (isPlayingActive) {
        npcPanicGlobalCooldown = Math.max(0, npcPanicGlobalCooldown - dt);
        if (activeNpcBubble) {
          activeNpcBubble.ttl -= dt;
          if (activeNpcBubble.ttl <= 0) activeNpcBubble = null;
        }
      }
      if (isPlayingActive && smokeEval.needsCrouch) {
        const nearbyFollower = npcs.find(
          (n) => n.status === 'following' && Math.hypot(playerX - n.x, playerZ - n.z) < 7.5,
        );
        if (nearbyFollower) {
          tryEmitNpcDialogue(nearbyFollower, 'smoke_hazard', 'normal', 3.6);
        }
      }

      // Update ambient exterior school courtyard crowd every frame
      ensureSchoolAmbientLoaded();
      for (let ai = 0; ai < schoolAmbientRigs.length; ai++) {
        const amb = schoolAmbientRigs[ai];
        const distPlayer = Math.hypot(playerX - amb.def.x, playerZ - amb.def.z);
        const targetYaw =
          distPlayer < 6.5
            ? Math.atan2(-(playerX - amb.def.x), -(playerZ - amb.def.z))
            : amb.def.yaw + Math.sin(totalTime * 0.42 + amb.def.phaseOffset) * 0.14;
        amb.yaw = dampAngleRad(amb.yaw, targetYaw, 3.2, dt);
        amb.rig.root.rotation.y = amb.yaw;
        amb.rig.update({
          dt,
          speed: 0,
          isMoving: false,
          stumbling: false,
          isInjured: false,
          isCrouching: false,
          inShelter: false,
          isHoldingOn: false,
          isProtectingHead: effectiveIntensity > 0.34 && quake.phase !== 'calm',
          isPushingDoor: false,
          breachPulse: totalTime * 1.9 + amb.def.phaseOffset,
          shakeIntensity: effectiveIntensity * 0.28,
          trappedPose: 'none',
          urgency: quake.phase === 'calm' ? 0.18 : 0.45,
          turnRate: 0,
        });
      }

      let npcLoopIdx = 0;
      for (const npc of npcs) {
        npcLoopIdx += 1;
        const entry = studentNpcRigs.get(npc.id);
        if (!entry) continue;
        const visible = npc.status !== 'safe';
        entry.rig.setVisible(visible);
        entry.marker.visible = visible && (npc.status === 'trapped' || npc.status === 'injured');
        if (!visible) continue;

        let moved = false;
        let actualMovedDist = 0;
        if (isPlayingActive && npc.status !== 'trapped') {
          const npcInBuilding = npc.x >= -5.0;
          if (!npcInBuilding) {
            npc.hp = Math.min(100, npc.hp + dt * 2.5);
          }
          const prevNpcStatus = npc.status;

          if (aftershockActive && npcInBuilding) {
            if (isProtectingHead || isCrouching) {
              npc.status = 'crouching';
              npc.isProtecting = true;
            } else {
              npc.isProtecting = false;
              npc.hp = Math.max(20, npc.hp - dt * 3.0);
              if (npc.hp < 50) npc.status = 'injured';
            }
          } else {
            npc.isProtecting = false;
            if (npc.status === 'crouching') {
              npc.status = npc.hp >= 40 ? 'following' : 'injured';
            }
          }

          if (npc.status === 'crouching') {
            moved = false;
            actualMovedDist = 0;
          } else if (!npcInBuilding) {
            // Sudah berada di Lapangan Sekolah: berbaris tertib di slot Titik Kumpul
            const slot = computeAssemblySlotOffset(
              npc.followSlotIndex,
              6,
              1.15,
              Math.max(1.8, school.assemblyZone.radius - 0.35),
              npc.followSlotIndex * 1.05 + 0.3,
            );
            const targetX = school.assemblyZone.x + slot.x;
            const targetZ = school.assemblyZone.z + slot.z;
            const dx = targetX - npc.x;
            const dz = targetZ - npc.z;
            const dist = Math.hypot(dx, dz);
            if (dist <= 0.34) {
              npc.yaw = dampAngleRad(npc.yaw, slot.faceInwardYaw, 5.0, dt);
              moved = false;
              actualMovedDist = 0;
            } else {
              const decel = computeArrivalDecelFactor(dist, 2.2, 0.32);
              const speed = (npc.status === 'injured' ? 2.2 : 3.4) * Math.max(0.28, decel);
              const step = Math.min(dist, speed * dt);
              const dirX = dx / dist;
              const dirZ = dz / dist;
              const res = resolveWalkablePosition3D(
                npc.x,
                npc.y,
                npc.z,
                npc.x + dirX * step,
                npc.z + dirZ * step,
                0.24,
                school.walkableZones,
                activeSolidObstacles,
              );
              actualMovedDist = Math.hypot(res.x - npc.x, res.z - npc.z);
              npc.x = res.x;
              npc.z = res.z;
              npc.yaw = dampAngleRad(npc.yaw, Math.atan2(-dirX, -dirZ), 8.0, dt);
              moved = actualMovedDist > 0.001;
            }
          } else {
            // Masih di dalam gedung sekolah: evakuasi mandiri menyusuri rute kelas/koridor menuju lapangan
            let trailEntry = schoolEvacTrails.get(npc.id);
            if (!trailEntry || trailEntry.cursor >= trailEntry.wps.length) {
              const wps = computeSchoolPathWaypoints(npc.x, npc.z, school.assemblyZone);
              trailEntry = { wps, cursor: 0 };
              schoolEvacTrails.set(npc.id, trailEntry);
            }
            while (trailEntry.cursor < trailEntry.wps.length - 1) {
              const wp = trailEntry.wps[trailEntry.cursor];
              if (Math.hypot(wp.x - npc.x, wp.z - npc.z) < 0.65) {
                trailEntry.cursor++;
              } else {
                break;
              }
            }
            const curWp = trailEntry.wps[trailEntry.cursor] ?? school.assemblyZone;
            const dx = curWp.x - npc.x;
            const dz = curWp.z - npc.z;
            const dist = Math.hypot(dx, dz);
            if (dist > 0.08) {
              const speed = (npc.status === 'injured' ? 2.15 : 3.45) * (npc.roleSpeedMult ?? 1);
              const step = Math.min(dist, speed * dt);
              const dirX = dx / dist;
              const dirZ = dz / dist;
              let res = resolveWalkablePosition3D(
                npc.x,
                npc.y,
                npc.z,
                npc.x + dirX * step,
                npc.z + dirZ * step,
                0.24,
                school.walkableZones,
                activeSolidObstacles,
              );
              actualMovedDist = Math.hypot(res.x - npc.x, res.z - npc.z);
              if (actualMovedDist < step * 0.3 && step > 0.008) {
                const bias: 1 | -1 = npc.followSlotIndex % 2 === 0 ? 1 : -1;
                for (const ang of [0.52, 1.05, 1.57]) {
                  const ca = Math.cos(ang * bias);
                  const sa = Math.sin(ang * bias);
                  const tx = dirX * ca - dirZ * sa;
                  const tz = dirX * sa + dirZ * ca;
                  const cand = resolveWalkablePosition3D(
                    npc.x,
                    npc.y,
                    npc.z,
                    npc.x + tx * step,
                    npc.z + tz * step,
                    0.24,
                    school.walkableZones,
                    activeSolidObstacles,
                  );
                  const candDist = Math.hypot(cand.x - npc.x, cand.z - npc.z);
                  if (candDist > actualMovedDist) {
                    res = cand;
                    actualMovedDist = candDist;
                    break;
                  }
                }
              }
              npc.x = res.x;
              npc.z = res.z;
              npc.yaw = dampAngleRad(npc.yaw, Math.atan2(-dirX, -dirZ), 8.0, dt);
              moved = actualMovedDist > 0.001;

              if (npc.x < -4.8 && !flags.mainDoorOpened) {
                flags.mainDoorOpened = true;
              }
            }
          }

          if (prevNpcStatus !== 'injured' && npc.status === 'injured') {
            const pan = computeSpatialAudioPan(playerX, playerZ, charYaw, npc.x, npc.z);
            const voice = getNpcVoiceProfile(npc.id, true);
            audio.playNpcPanicReaction(voice.gender, 'shout', pan, voice.voiceSeed);
            npcPanicGlobalCooldown = Math.max(npcPanicGlobalCooldown, 1.4);
          }
        }

        const npcUnderLow = isPointUnderLowHazard(npc.x, npc.z, [school.lowCeilingZone], 0.45);
        const victimPose =
          npc.status === 'trapped'
            ? quake.isShakingHazard
              ? 'crouch_cover'
              : 'none'
            : 'none';
        const npcIsInjured = npc.status === 'injured' || npc.hp < 70;
        const npcInCourtyard = npc.x < -5.2;
        const distToPlayerForPanic = Math.hypot(playerX - npc.x, playerZ - npc.z);
        const curPanic =
          npcPanicLevels.get(npc.id) ??
          (npc.role === 'panicked' ? 76 : npc.status === 'trapped' ? 58 : 28);
        const nextPanic = computeNpcPanicStep({
          current: curPanic,
          role: npc.role ?? 'support',
          quakeIntensity: effectiveIntensity,
          aftershockActive,
          inSafeZone: npcInCourtyard,
          nearHazard: Boolean(inDynSteamJet),
          playerDist: distToPlayerForPanic,
          isRescued: npc.status !== 'trapped',
          dt,
        });
        npcPanicLevels.set(npc.id, nextPanic);
        const npcPanic =
          !npcInCourtyard && (effectiveIntensity > 0.32 || aftershockActive || nextPanic >= 68);

        const prevVis = npcVisualStates.get(npc.id);
        const targetAnimSpeed = computeNpcTargetSpeed({
          moved,
          isInjured: npcIsInjured,
          aftershockActive,
          inCourtyard: npcInCourtyard,
          distToTarget: distToPlayerForPanic,
          roleSpeedMult: npc.roleSpeedMult,
        });
        const motion = stepNpcVisualMotion(prevVis, {
          rawX: npc.x,
          rawY: npc.y,
          rawZ: npc.z,
          rawYaw: npc.yaw,
          dt,
          moved,
          actualMovedDist,
          targetSpeed: targetAnimSpeed,
          panicLevel: nextPanic,
          isEvacuating: npc.status !== 'trapped' && npc.status !== 'safe',
          isInjured: npcIsInjured,
          inSafeZone:
            npcInCourtyard &&
            Math.hypot(npc.x - school.assemblyZone.x, npc.z - school.assemblyZone.z) <=
              school.assemblyZone.radius + 0.6,
          posLambda: 14.0,
          yawLambda: 11.5,
        });
        const vis = motion.state;
        if (!prevVis) {
          npcVisualStates.set(npc.id, vis);
        }

        const smoothMoving = motion.isMoving;
        entry.rig.root.position.set(vis.x, vis.y, vis.z);
        entry.rig.root.rotation.y = vis.yaw;
        entry.rig.update({
          dt,
          speed: vis.speed,
          isMoving: smoothMoving,
          stumbling: !npcInCourtyard && aftershockActive && !npc.isProtecting,
          isInjured: npcIsInjured,
          isCrouching:
            !npcInCourtyard &&
            (npc.status === 'crouching' ||
              npcUnderLow ||
              effectiveIntensity > 0.42 ||
              aftershockActive),
          inShelter: false,
          isHoldingOn: false,
          isProtectingHead:
            !npcInCourtyard &&
            (npc.isProtecting || npcUnderLow || npc.status === 'crouching' || npcPanic),
          isPushingDoor: false,
          breachPulse: totalTime * (npcPanic ? 3.2 : 2.1),
          shakeIntensity: npcInCourtyard ? effectiveIntensity * 0.35 : effectiveIntensity,
          trappedPose: victimPose,
          urgency: motion.urgency,
          turnRate: motion.turnRate,
        });

        if (entry.marker.visible) {
          entry.marker.position.set(vis.x, vis.y + 0.03, vis.z);
          const pulse = 1 + Math.sin(totalTime * (npcIsInjured ? 6.5 : 4.5)) * (npcIsInjured ? 0.18 : 0.12);
          entry.marker.scale.setScalar(pulse);
          npcMarkerMatInjured.color.setHex(colorblindModeRef.current ? 0xe69f00 : 0xf97316);
          npcMarkerMatReady.color.setHex(colorblindModeRef.current ? 0x56b4e9 : 0x38bdf8);
          entry.marker.material = npcIsInjured ? npcMarkerMatInjured : npcMarkerMatReady;
        }

        if (
          isPlayingActive &&
          (npcPanic || (npc.status === 'trapped' && distToPlayerForPanic < 6.5))
        ) {
          const prevTimer = npcPanicTimers.get(npc.id);
          const timer =
            prevTimer === undefined
              ? 1.0 + npcLoopIdx * 0.85 + Math.random() * 2.0
              : prevTimer - dt;
          if (timer <= 0) {
            if (npcPanicGlobalCooldown <= 0) {
              npcPanicTimers.set(npc.id, 4.6 + Math.random() * 4.2);
              if (distToPlayerForPanic < 15.0) {
                const pan = computeSpatialAudioPan(playerX, playerZ, charYaw, npc.x, npc.z);
                const voice = getNpcVoiceProfile(npc.id, true);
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
                if (distToPlayerForPanic < 10.0) {
                  const dlgTrigger: NpcDialogueTrigger =
                    npc.status === 'trapped'
                      ? effectiveIntensity > 0.35
                        ? 'trapped_quake'
                        : 'trapped_calm'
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

      // Actor-to-actor separation
      if (isPlayingActive && npcs.length > 0) {
        const bActors = [
          { x: playerX, z: playerZ, y: groundY, radius: PLAYER_RADIUS, immovable: false },
          ...npcs.map((n) => ({
            x: n.x,
            z: n.z,
            y: n.y,
            radius: 0.3,
            immovable: n.status === 'trapped',
          })),
        ];
        resolveActorSeparation(bActors, 1.1);
        const pClamp = resolveWalkablePosition3D(
          playerX,
          groundY,
          playerZ,
          bActors[0].x,
          bActors[0].z,
          PLAYER_RADIUS,
          school.walkableZones,
          activeSolidObstacles,
        );
        const pDoorSafe = clampSchoolPostSeparationDoorBarriers({
          prevX: playerX,
          prevZ: playerZ,
          nextX: pClamp.x,
          nextZ: pClamp.z,
          doorBreached,
          mainDoorOpened: flags.mainDoorOpened,
          mainExitDoorLineX: school.mainExitDoorLineX,
        });
        playerX = pDoorSafe.x;
        playerZ = pDoorSafe.z;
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
            school.walkableZones,
            activeSolidObstacles,
          );
          n.x = nClamp.x;
          n.z = nClamp.z;
          n.y = nClamp.y;
        }
      }

      const activeDanger = getDangerZoneAt(playerX, playerZ, school.dangerZones);
      // Lighting & Visual Damage Profile
      const frameDmgProfile = computeEarthquakeDamageProfile(
        targetMagnitudeRef.current,
        quake.phase,
        quake.phaseProgress,
      );
      roomLight.position.set(playerX, 2.42, playerZ);
      roomLight.intensity = THREE.MathUtils.damp(
        roomLight.intensity,
        area === 'courtyard' ? 0 : 7.5,
        18,
        dt,
      );
      hemiLight.intensity = THREE.MathUtils.damp(
        hemiLight.intensity,
        area === 'courtyard' ? 1.05 : 0.88,
        3.5,
        dt,
      );
      windowRimLight.intensity = THREE.MathUtils.damp(windowRimLight.intensity, 0.95, 3.5, dt);

      const shelterHex = colorblindModeRef.current ? 0x56b4e9 : 0x22c55e;
      const schoolDecalOpacity = !doorBreached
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

      const targetFogDensity =
        (area === 'courtyard' ? 0.014 : 0.02 + baseIntensity * 0.045) +
        frameDmgProfile.dustOpacity * (area === 'courtyard' ? 0.012 : 0.026);
      fog.density = THREE.MathUtils.damp(fog.density, targetFogDensity, 2.5, dt);
      _tmpFogColor.setHex(area === 'courtyard' ? 0x162233 : 0x161d28);
      fog.color.lerp(_tmpFogColor, Math.min(1, dt * 1.8));

      if (currentMode !== 'paused' && !isBriefing) {
        if (frameDmgProfile.activeGlassTier > prevActiveGlassTier) {
          prevActiveGlassTier = frameDmgProfile.activeGlassTier;
          if (currentMode === 'playing') {
            audio.playGlassShatter(0.68 + frameDmgProfile.activeGlassTier * 0.22);
          }
        }
        if (frameDmgProfile.activeWallTier > prevActiveWallTier) {
          prevActiveWallTier = frameDmgProfile.activeWallTier;
          if (currentMode === 'playing') {
            audio.playConcreteCrack(
              frameDmgProfile.showBreachHoles ? 1.85 : 0.78 + frameDmgProfile.activeWallTier * 0.24,
            );
          }
        }

        plasterDust.update({
          yardDustActive: area === 'courtyard' && (aftershockActive || quake.intensity > 0.25),
          isCourtyard: area === 'courtyard',
          dustOpacity: frameDmgProfile.dustOpacity,
          quakeIntensity: quake.intensity,
          aftershockActive,
          noiseX: noise.x,
          noiseZ: noise.z,
          playerX,
          groundY,
          playerZ,
          dt,
        });

        for (const lamp of school.swayingLamps) {
          const fx = noise.z * 85 + Math.sin(totalTime * 1.7) * quake.intensity * 0.38;
          const fz = -noise.x * 85 + Math.cos(totalTime * 2.0) * quake.intensity * 0.38;
          lamp.velX += (-12.5 * lamp.angleX - 0.65 * lamp.velX + fx) * dt;
          lamp.velZ += (-12.5 * lamp.angleZ - 0.65 * lamp.velZ + fz) * dt;
          lamp.angleX = THREE.MathUtils.clamp(lamp.angleX + lamp.velX * dt, -0.52, 0.52);
          lamp.angleZ = THREE.MathUtils.clamp(lamp.angleZ + lamp.velZ * dt, -0.52, 0.52);
          lamp.pivot.rotation.set(lamp.angleX, 0, lamp.angleZ);
        }
        if (quake.intensity > 0.18 || frameDmgProfile.activeWallTier >= 2) {
          for (let wi = 0; wi < school.tiltingWalls.length; wi++) {
            const b = school.tiltingWalls[wi];
            const dir = wi % 2 === 0 ? 1 : -1;
            b.rotation.z = THREE.MathUtils.damp(
              b.rotation.z,
              dir * (0.04 + 0.085 * frameDmgProfile.scatterForceScale) + noise.rotZ * 1.4,
              2.2,
              dt,
            );
          }
        }
        school.yardLampPivot.rotation.z = THREE.MathUtils.damp(
          school.yardLampPivot.rotation.z,
          -0.14 * frameDmgProfile.exteriorDamageScale,
          1.8,
          dt,
        );
        school.damageLayer.applyProfile(
          frameDmgProfile.activeWallTier,
          frameDmgProfile.activeGlassTier,
          frameDmgProfile.showBreachHoles,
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
              frameDmgProfile.scatterForceScale,
              frameDmgProfile.propScatterFraction,
              Math.cos(ang),
              Math.sin(ang),
            );
          }
        }

        if (frameDmgProfile.ceilingDropTarget > 0) {
          const targetDrops = Math.min(school.ceilingTiles.length, frameDmgProfile.ceilingDropTarget + 2);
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

        const dustProfile = computeDebrisDustProfile(effectiveIntensity, effectiveMagnitude);
        ambientDust.step({
          opacity: dustProfile.ambientOpacity,
          size: dustProfile.ambientSize,
          turbulence: dustProfile.turbulence,
          fallSpeed: dustProfile.fallSpeed,
          noiseX: noise.x,
          noiseZ: noise.z,
          playerX,
          groundY,
          playerZ,
          dt,
        });
      }

      if (isPlayingActive && quake.isShakingHazard && area !== 'courtyard') {
        debrisSpawnTimer -= dt;
        const baseInterval = THREE.MathUtils.lerp(1.85, 0.78, effectiveIntensity);
        const interval = baseInterval / Math.max(0.45, preset.debrisRateScale);
        if (debrisSpawnTimer <= 0) {
          debrisSpawnTimer = interval;
          spawnDebris(effectiveIntensity);
        }

        crackTimer -= dt;
        if (crackTimer <= 0) {
          crackTimer = 2.6 + Math.random() * 2.2;
          const wallSide = Math.random() < 0.5 ? -4.4 : 4.4;
          const crackZ = playerZ + (Math.random() - 0.5) * 3.0;
          const pan = computeSpatialAudioPan(playerX, playerZ, charYaw, wallSide, crackZ);
          audio.playConcreteCrack(0.85 + effectiveIntensity * 0.55, pan);
          const crackBurst = computeDebrisDustProfile(effectiveIntensity, effectiveMagnitude).plumeBurstCount;
          ambientDust.spawnRubbleBurst(
            THREE.MathUtils.clamp(playerX + (Math.random() - 0.5) * 3.2, -4.6, 21.6),
            ROOM_HEIGHT - 0.35,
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
          audio.playSpatialCreak(
            computeSpatialAudioPan(playerX, playerZ, charYaw, beamX, beamZ),
            Math.max(0.38, effectiveIntensity),
          );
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
            applyTraumaPulse(5, false);
            audio.playDebrisImpact(0.6);
          }
        } else {
          dangerTickTimer = Math.max(0, dangerTickTimer - dt * 0.5);
        }
      } else if (isPlayingActive && flags.evacuationOpen && area !== 'courtyard') {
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
        debrisPool.stepAll(dt, (slot) => {
          audio.playDebrisImpact(0.85);
          trauma = Math.min(1, trauma + 0.16);
          const dist = Math.hypot(playerX - slot.x, playerZ - slot.z);
          if (isPlayingActive && dist < 1.15 && !inShelter) {
            applyTraumaPulse(slot.damage, true);
          }
        });
      }

      // Arc burst audio (school uses student corridor breaker)
      if (currentMode === 'playing' && flags.evacuationOpen && !flags.powerF5Off) {
        arcBurstTimer -= dt;
        if (arcBurstTimer <= 0) {
          arcBurstTimer = activeRunVariant.arcIntervalSec;
          audio.playElectricZap(
            computeSpatialAudioPan(
              playerX,
              playerZ,
              charYaw,
              school.powerPanelPos.x,
              school.powerPanelPos.z,
            ),
          );
        }
      }

      trauma = Math.max(0, trauma - dt * 1.45);
      damageFlash = Math.max(0, damageFlash - dt * 1.65);
      const postFx = computeVisualHudPostEffects({
        health: 100,
        damageFlash,
        electricFlash: 0,
        totalTime,
        effectiveMagnitude,
        effectiveIntensity,
      });
      if (damageVignetteRef.current) {
        damageVignetteRef.current.style.opacity = String(postFx.vignetteOpacity);
      }

      const audioIntensity = Math.max(baseIntensity, warnPreTremorIntensity * 0.65);
      audio.update(
        dt,
        area === 'courtyard' ? baseIntensity * 0.35 : audioIntensity,
        'on',
        100,
        isPlayingActive,
        area === 'courtyard' ? effectiveMagnitude * 0.45 : effectiveMagnitude,
        'school',
      );
      audio.updateEvacuationSiren(
        isPlayingActive && (flags.evacuationOpen || flags.alarmF4Pulled),
        0.22,
        area === 'courtyard',
        'school_bell',
      );

      if (isPlayingActive && area !== 'courtyard' && effectiveIntensity > 0.35) {
        hapticCooldown -= dt;
        if (hapticCooldown <= 0) {
          hapticCooldown = 0.38;
          triggerHaptic(Math.round(28 + effectiveIntensity * 65));
        }
      }

      const isThirdPerson = cameraModeRef.current === 'third';
      if (prevCamMode !== cameraModeRef.current) {
        prevCamMode = cameraModeRef.current;
        camLookSnapped = false;
      }
      stepCameraTransition(camTransition, {
        mode: cameraModeRef.current,
        targetElevationY: groundY,
        floorKey: 'school',
        dt,
        snap: camSnapped,
        slopeFollowLambda: 20,
      });
      visualGroundY = camTransition.cameraElevationY;
      const isPerspectiveTransitioning = camTransition.isPerspectiveTransitioning;
      const blendT = camTransition.perspectiveBlend;
      const playerWorldY = visualGroundY + jumpOffsetY;
      studentCharacter.root.position.set(playerX, playerWorldY, playerZ);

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
      studentCharacter.root.rotation.y = charYaw;

      if (isInteractingNow) {
        actionPulseTimer = 0;
      } else if (actionPulseTimer > 0) {
        actionPulseTimer = Math.max(0, actionPulseTimer - dt);
      }
      const hasActionFollowThrough =
        !isInteractingNow && actionPulseTimer > 0 && !isCrouching && onGround;
      const followProgress =
        hasActionFollowThrough && actionPulseDur > 0
          ? 0.72 + (1 - actionPulseTimer / actionPulseDur) * 0.28
          : undefined;
      studentCharacter.update({
        dt,
        speed: moveLen > 0.1 ? moveSpeed : 0,
        isMoving: isPlayingActive && moveLen > 0.12,
        isAirborne: !onGround,
        jumpPhase: !onGround ? THREE.MathUtils.clamp(0.5 - (playerVy / 3.35) * 0.5, 0, 1) : undefined,
        stumbling: false,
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
          isInteractingNow && activeNode ? activeNode.progress : followProgress,
        breachPulse: totalTime * 2.1,
        shakeIntensity: effectiveIntensity,
        trappedPose: 'none',
      });

      const walkBob = onGround ? Math.sin(bobPhase) * 0.022 : 0;
      const holdDamp = isHoldingOn ? 0.25 : 1.0;
      const layeredShake = computeLayeredCameraShake(
        totalTime,
        effectiveIntensity,
        trauma,
        effectiveMagnitude,
        holdDamp,
      );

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
      const targetFov = THREE.MathUtils.clamp(baseFov + layeredShake.fovDelta, 52, 96);
      if (Math.abs(camera.fov - targetFov) > 0.08) {
        camera.fov = dampScalarExp(camera.fov, targetFov, 7.5, dt);
        camera.updateProjectionMatrix();
      }

      const cosP = Math.cos(pitch);
      const sinP = Math.sin(pitch);
      _camDir.set(-Math.sin(yaw) * cosP, sinP, -Math.cos(yaw) * cosP).normalize();
      _right.set(Math.cos(yaw), 0, -Math.sin(yaw)).normalize();

      const gradeScale = getStudentGradeConfig(studentGradeRef.current).characterScale;
      _g1pPos.set(playerX, playerWorldY + eyeHeight * gradeScale + walkBob, playerZ);
      _g1pLook.copy(_g1pPos).addScaledVector(_camDir, 4.5);

      if (blendT > 0.01) {
        const isPortrait = camera.aspect < 0.85;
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
          gradeScale,
          _camCrouchParams,
        );
        const shoulderY = playerWorldY + _camCrouchParams.shoulderYOffset;
        const targetDist = _camCrouchParams.baseDist * camZoom;

        _shoulder.set(playerX, shoulderY, playerZ);
        _g3pPos
          .copy(_shoulder)
          .addScaledVector(_right, _camCrouchParams.sideOffset)
          .addScaledVector(_camDir, -targetDist)
          .addScaledVector(_up, _camCrouchParams.heightLift);

        let maxCamY = ROOM_HEIGHT - 0.18;
        if (area !== 'courtyard') {
          const nearLowCeiling = isPointUnderLowHazard(playerX, playerZ, [school.lowCeilingZone], 0.42);
          camLowCeilingBlend = camSnapped
            ? nearLowCeiling
              ? 1
              : 0
            : dampScalarExp(camLowCeilingBlend, nearLowCeiling ? 1 : 0, nearLowCeiling ? 9.0 : 5.5, dt);
          maxCamY = THREE.MathUtils.lerp(ROOM_HEIGHT - 0.18, 1.02, camLowCeilingBlend);
          _g3pPos.y = THREE.MathUtils.clamp(_g3pPos.y, 0.42, maxCamY);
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
          _probeOrigin.copy(_shoulder);
          camRaycaster.set(_probeOrigin, _rayDir);
          camRaycaster.near = 0.35;
          camRaycaster.far = closestHit;
          const hits = camRaycaster.intersectObjects(school.occluders, false);
          if (hits.length > 0 && hits[0].distance < closestHit) {
            closestHit = hits[0].distance;
          }
          if (closestHit < rayDist) {
            const clearance = Math.max(minSafeDist, closestHit - 0.24);
            targetPullDist = Math.min(rayDist, clearance);
            blockedLift = Math.min(0.42, (rayDist - closestHit) * 0.28);
          }
        }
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
            _g3pPos.y = area !== 'courtyard' ? Math.min(maxCamY, _g3pPos.y + blockedLift) : _g3pPos.y + blockedLift;
          }
        }

        _g3pLook
          .copy(_shoulder)
          .addScaledVector(_right, _camCrouchParams.lookRightOffset)
          .addScaledVector(_up, _camCrouchParams.lookYOffset)
          .addScaledVector(_camDir, 4.5);

        _desiredCamPos.lerpVectors(_g1pPos, _g3pPos, blendT);
        _lookTarget.lerpVectors(_g1pLook, _g3pLook, blendT);
        _desiredCamPos.y += walkBob * 0.45 * blendT;
        studentCharacter.setVisible(blendT > 0.22 && camPullDist > 0.62);
      } else {
        _desiredCamPos.copy(_g1pPos);
        _lookTarget.copy(_g1pLook);
        studentCharacter.setVisible(false);
      }

      if (camSnapped) {
        _smoothCamPos.copy(_desiredCamPos);
        _gSmoothLook.copy(_lookTarget);
        camSnapped = false;
        camLookSnapped = true;
      } else {
        const posDamp = computeTransitionFollowDampRate(
          isPerspectiveTransitioning,
          camTransition.floorTransitionActive,
        );
        _smoothCamPos.lerp(_desiredCamPos, 1 - Math.exp(-posDamp * dt));
        _gSmoothLook.lerp(_lookTarget, 1 - Math.exp(-(camLookSnapped ? 18 : 11.5) * dt));
        camLookSnapped = false;
      }

      if (blendT <= 0.005) {
        camera.position.set(
          _g1pPos.x + noise.x * holdDamp + layeredShake.offsetX,
          _g1pPos.y + noise.y * holdDamp + layeredShake.offsetY,
          _g1pPos.z + noise.z * holdDamp + layeredShake.offsetZ,
        );
        camera.rotation.order = 'YXZ';
        camera.rotation.set(
          pitch + noise.rotX * holdDamp + layeredShake.rotX,
          yaw + noise.rotY * holdDamp + layeredShake.rotY,
          noise.rotZ * holdDamp + layeredShake.rotZ,
        );
      } else {
        camera.position.set(
          _smoothCamPos.x + noise.x * holdDamp + layeredShake.offsetX,
          _smoothCamPos.y + noise.y * holdDamp + layeredShake.offsetY,
          _smoothCamPos.z + noise.z * holdDamp + layeredShake.offsetZ,
        );
        camera.lookAt(_gSmoothLook);
        camera.rotateX(noise.rotX * holdDamp + layeredShake.rotX);
        camera.rotateZ(noise.rotZ * holdDamp + layeredShake.rotZ);
      }

      // Active Objective Navigation Visuals
      const activeTarget = getSchoolActiveObjectiveTarget(
        flags,
        doorBreached,
        inShelter,
        playerX,
        playerZ,
        npcs,
        schoolObjectivePositions,
        prolog,
        activePhase,
      );
      const chevronHex = colorblindModeRef.current ? 0xf0e442 : 0x34d399;
      navVisuals.updateNavigationVisuals({
        showObjective: currentMode === 'playing' && !ended,
        totalTime,
        playerX,
        playerZ,
        activeFloor,
        activeFloorY: 0,
        targetX: activeTarget.x,
        targetZ: activeTarget.z,
        targetFloor: activeTarget.floor,
        targetFloorY: 0,
        targetKind: activeTarget.kind,
        beaconHex: colorblindModeRef.current ? 0x56b4e9 : 0x38bdf8,
        chevronHex,
        waypoints: computeSchoolPathWaypoints(playerX, playerZ, activeTarget),
        isDarkTrail: false,
        isPanicTrail: effectiveIntensity > 0.35,
        computeChevronAngle: computeFloorChevronAngle,
        activeInteractNode: activeNode
          ? { x: activeNode.x, y: activeNode.y ?? 0, z: activeNode.z, type: activeNode.type }
          : null,
        activeInteractEligible: evalCtx.eligible,
      });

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

        const activeRoomLabel = getClassroomLabelAt(playerX, playerZ);
        const activeMagDiff = getMagnitudeTaskDifficulty(targetMagnitudeRef.current);
        const objectiveSteps = getSchoolObjectiveSteps(
          flags,
          doorBreached,
          npcs,
          ended,
          prolog,
          activePhase,
          activeRunLayout.schoolTasks.uksBag.label,
          activeMagDiff,
        );
        const activeStep =
          objectiveSteps.find((s) => s.status === 'active') ??
          objectiveSteps[objectiveSteps.length - 1];
        const floorNumLabel = activeRoomLabel ?? 'Kelas 1';
        const objectiveSummary = `${floorNumLabel} · ${activeStep?.label ?? activeTarget.label}`;

        camera.updateMatrixWorld();
        _projVec.set(activeTarget.x, activeTarget.y + 0.45, activeTarget.z);
        _projVec.project(camera);
        const projWp = computeScreenProjectionCoords({
          ndcX: _projVec.x,
          ndcY: _projVec.y,
          ndcZ: _projVec.z,
          flipBehindX: true,
        });
        const targetDistMeters = Math.max(
          1,
          Math.round(Math.hypot(activeTarget.x - playerX, activeTarget.z - playerZ, activeTarget.y - 1.2)),
        );
        const waypointScreen: WaypointScreenIndicator | null =
          currentMode === 'playing' && !ended
            ? {
                x: projWp.x,
                y: projWp.y,
                visible: true,
                onScreen: projWp.onScreen,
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
            const projBub = computeScreenProjectionCoords({
              ndcX: _projVec.x,
              ndcY: _projVec.y,
              ndcZ: _projVec.z,
              clampMinX: 0.14,
              clampMaxX: 0.86,
              clampMinY: 0.18,
              clampMaxY: 0.72,
              onScreenMinX: 0.08,
              onScreenMaxX: 0.92,
              onScreenMinY: 0.12,
              onScreenMaxY: 0.78,
            });
            npcBubble = {
              npcId: activeNpcBubble.npcId,
              speaker: activeNpcBubble.speaker,
              roleLabel: activeNpcBubble.roleLabel,
              emotion: activeNpcBubble.emotion,
              text: activeNpcBubble.text,
              screenX: projBub.x,
              screenY: projBub.y,
              visible: true,
              onScreen:
                projBub.onScreen &&
                Math.hypot(playerX - speakerObj.x, playerZ - speakerObj.z) < 13.0,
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
            if (cand.hp <= 0) continue;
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
              const cp = projectWorldToMapNorm('student', playerX, playerZ, activeFloor);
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
            const projPan = computeScreenProjectionCoords({
              ndcX: _projVec.x,
              ndcY: _projVec.y,
              ndcZ: _projVec.z,
              clampMinX: 0.14,
              clampMaxX: 0.86,
              clampMinY: 0.18,
              clampMaxY: 0.72,
              onScreenMinX: 0.08,
              onScreenMaxX: 0.92,
              onScreenMinY: 0.14,
              onScreenMaxY: 0.8,
            });
            npcPanicIndicator = {
              npcId: bestNpc.id,
              speaker: bestNpc.name,
              level: Math.round(bestLevel),
              tier: getNpcPanicTier(bestLevel),
              screenX: projPan.x,
              screenY: projPan.y,
              onScreen: projPan.onScreen,
              canCalm: bestDist <= 8.5 && elapsed - lastCalmActionAt >= 1.2,
            };
          }
        }

        const isTouchNow = isMobileTouchLayout();
        const aftershockMagLabel = preset.aftershock1.toFixed(1);
        const obstacleCue: ObstacleCue = inGlass
          ? 'danger'
          : smokeEval.needsCrouch ||
              underLowObstacle ||
              (playerX > -2.3 && playerX < 0.5 && Math.abs(playerZ) < 1.75)
            ? 'crouch'
            : Math.abs(playerX - 13.8) < 1.6 && Math.abs(playerZ + 0.35) < 1.5
              ? 'jump'
              : null;

        const minimapNpcs: MinimapNpcPin[] = npcs
          .filter((n) => n.hp > 0)
          .map((n) => ({
            x: n.x,
            z: n.z,
            injured: n.status === 'injured' || n.hp < 70,
            following: n.status === 'following',
          }));

        const minimapHazards: MinimapHazardPin[] = [
          { x: activeRunVariant.schoolBarricadeX, z: -0.82, w: 1.2, d: 1.85, kind: 'block' },
          { x: -0.9, z: 0, w: 1.2, d: 3.5, kind: 'crouch' },
          {
            x: -4.0,
            z: activeRunVariant.schoolGlassSide === 'south' ? 0.85 : -0.85,
            w: 1.6,
            d: 1.75,
            kind: 'danger',
          },
          { x: 13.8, z: -0.35, w: 1.1, d: 2.2, kind: 'jump' },
        ];

        const minimap: MinimapState | null =
          currentMode === 'playing' && !ended
            ? {
                isSchool: true,
                floorLabel: floorNumLabel,
                bounds: { minX: -14.5, maxX: 23.0, minZ: -10.2, maxZ: 10.2 },
                playerX,
                playerZ,
                playerYaw: charYaw,
                targetX: activeTarget.x,
                targetZ: activeTarget.z,
                exitX: school.assemblyZone.x,
                exitZ: school.assemblyZone.z,
                npcs: minimapNpcs,
                hazards: minimapHazards,
              }
            : null;

        let dynamicHint = quake.hint;
        if (activeNode) {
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
        } else if (inDynSteamJet) {
          dynamicHint = isTouchNow
            ? 'Uap bocor! Tahan Lindungi atau tutup katup'
            : 'Uap bocor! Tahan [E] atau tutup katup';
        } else if (underLowObstacle) {
          dynamicHint = isTouchNow ? 'Halangan rendah! Ketuk Merunduk' : 'Halangan rendah! Merunduk [C]';
        } else if (inGlass) {
          dynamicHint = 'Awas kaca pecah! Lewat sisi aman';
        } else if (inShelter && !isHoldingOn && (quake.phase === 'p_wave' || quake.isShakingHazard)) {
          dynamicHint = isTouchNow ? 'Tahan tombol Bertahan!' : 'Tahan [E] bertahan!';
        } else if (inShelter && isHoldingOn) {
          dynamicHint = 'Drop, Cover, Hold On aktif';
        } else if (quake.evacuationOpen) {
          dynamicHint = objectiveSummary;
        }

        const hz = countSchoolHazards();
        const npcsSaved = npcs.filter((n) => n.status !== 'trapped' && n.hp > 0).length;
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
                isStudentSession: true,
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
          phaseLabel: quake.label,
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
          health: 100,
          focus: 100,
          focusBlur: 0,
          elapsed,
          progress: quake.totalProgress,
          inShelter,
          isCrouching,
          isHoldingOn,
          isProtectingHead,
          evacuationOpen: quake.evacuationOpen,
          playerArea: area,
          stumbling: false,
          dangerZoneLabel: activeDanger?.label ?? (inGlass ? 'Pecahan Kaca' : null),
          elevatorWarningActive: false,
          nearJammedDoor: activeNode?.type === 'door_breach',
          doorBreachProgress,
          doorBreached,
          hasExtinguisher: true,
          doorReleased: true,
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
          steamBlur: 0,
          smokeLevel: 0,
          electricFlash: 0,
          chromaticIntensity: postFx.chromaticIntensity,
          damageFlash,
          pointerLocked,
          assetSource,
          seismographSignal: noise.seismographSignal,
          distanceToAssembly: Math.round(distToAssembly),
          workSession: {
            active: false,
            elapsed: 0,
            duration: WORK_SESSION_DURATION,
            tasksCompleted: [false, false, false],
            warningTriggered: false,
          },
          zoneLesson: null,
          challengeMode: 'student',
          studentGrade: studentGradeRef.current,
          activeRoomLabel,
          timeRemaining: null,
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
        afterDrawPacer.scheduleDelay(tick, 140);
        return;
      }

      if (!contextLost) {
        renderer.render(scene, camera);
        if (isStaticSoftwareFrame) {
          softwareStaticRendered = true;
        }
      }
      if (!isSoftwareGl) {
        const workMs = performance.now() - now;
        dprCtrl.step(rawDt, dt, renderer, workMs, activeTargetFps);
      }
      if (!firstFrameRendered) {
        firstFrameRendered = true;
        scheduleAssetProgress();
      }
      if (isSoftwareGl) afterDrawPacer.schedule(tick);
      else rafId = requestAnimationFrame(tick);
    };

    tick();

    return () => {
      disposed = true;
      clearPendingQuizTimers();
      school.clearAssetTimers();
      cancelAnimationFrame(rafId);
      afterDrawPacer.clear();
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
      window.removeEventListener('sgk-calm-npc', onCalmNpcEvent);
      window.removeEventListener('pointerdown', onGestureUnlockAudio, true);
      window.removeEventListener('touchstart', onGestureUnlockAudio, true);
      window.removeEventListener('keydown', onGestureUnlockAudio, true);
      audio.dispose();
      radio.dispose();
      audioRef.current = null;
      radioRef.current = null;
      resetFnRef.current = null;
      if (quizControlRef) quizControlRef.current = null;
      matKit.dispose();
      studentCharacter.dispose();
      for (const { rig } of studentNpcRigs.values()) rig.dispose();
      for (const amb of schoolAmbientRigs) amb.rig.dispose();
      npcMarkerGeo.dispose();
      npcMarkerMatReady.dispose();
      npcMarkerMatInjured.dispose();
      navVisuals.dispose();
      plasterDust.dispose();
      ambientDust.dispose();
      schoolCracks.dispose();
      school.schoolGroup.remove(schoolCracks.group);
      collapseDust.dispose();
      scene.remove(collapseDust.points);
      schoolArcs.dispose();
      school.schoolGroup.remove(schoolArcs.group);
      for (const item of schoolDynVisuals) {
        item.vis.dispose();
        item.parentGroup.remove(item.vis.root);
      }
      debrisPool.dispose();
      disposeSceneResources(scene);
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
      aria-label="Arena Simulasi Sekolah"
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
