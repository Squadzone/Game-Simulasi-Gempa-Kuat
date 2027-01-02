import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  computeHudEmitInterval,
  computeShadowRefreshInterval,
  createFrameRatePacer,
} from '../game/renderPerf';
import {
  hasBlockingOverlayModal,
  isInteractiveFormElement,
} from '../game/uiGuards';
import { resolveHouseFootstepSurface } from '../game/footstepSurface';
import { computeLayeredCameraShake } from '../game/shakeAndDust';
import {
  computeArrivalDecelFactor,
  stepNpcVisualMotion,
  type NpcVisualMotionState,
} from '../game/npcCrowdMotion';
import {
  projectWorldToMapNorm,
  recordRouteMistakeWithTrail,
  recordRoutePoint,
  type RouteDetourSummary,
  type RouteMistake,
  type RoutePoint,
} from '../game/routeReplay';
import {
  EMERGENCY_BAG_ITEMS,
  EMERGENCY_BAG_MAX_SLOTS,
  HOUSE_COLLIDERS,
  HOUSE_EXTINGUISHER_POS,
  HOUSE_FAMILY_NPCS,
  HOUSE_MEDKITS,
  HOUSE_OBSTACLES,
  HOUSE_PREP_DURATION_SEC,
  HOUSE_ROOMS,
  HOUSE_SHELTER_SPOTS,
  HOUSE_STOVE_FIRE_POS,
  HOUSE_TASKS,
  HOUSE_WORLD,
  TAS_SIAGA_POS,
  buildHouseCompassMarkers,
  buildHouseObjectives,
  computeHouseScore,
  computeHousePathWaypoints,
  evaluateEmergencyBag,
  evaluateHousePhaseState,
  getEmergencyBagItem,
  getHouseRoomAt,
  getHouseSolidObstacleColliders,
  getHouseTaskHoldScale,
  getHouseZoneLesson,
  isHouseStoveFireActive,
  isInsideHouseShelter,
  pickHouseQuiz,
  resolveHouseCollision,
  saveEmergencyBagSelection,
  steerHouseNpcStep,
  stepHousePosition,
  type HouseFamilyNpcDef,
  type HouseLightingMode,
  type HousePhase,
  type HouseZoneLessonKey,
} from '../game/houseEngine';
import {
  createHouseDynamicEvents,
  resolveActorSeparation,
  stepDynamicCollapseEvent,
} from '../game/dynamicRoutes';
import {
  buildDynamicCollapseMesh,
  createDustBurstSystem,
  createShortCircuitArcSystem,
  createSmokePlumeSystem,
  createStructuralCrackSystem,
} from '../utils/environmentalFx';
import {
  clipCameraRayToBoxes2D,
  computeCameraPullDampRate,
  dampScalarExp,
  evaluateCascadingExposure,
} from '../game/cascadingHazards';
import { buildHouseWorld } from '../game/houseWorldBuilder';
import { buildPlayerCharacter, type ActionPose, type CharacterRig } from '../game/playerCharacter';
import type { OfficeMaterials } from '../game/sceneBuilders';
import {
  computeFloorChevronAngle,
  computeSpatialAudioPan,
  dampAngleRad,
  resolveNavTargetColors,
  sampleSeismicNoise,
  type AftershockWarningInfo,
  type FloorQuizQuestion,
  type GameMode,
  type MinimapNpcPin,
  type QuakePhase,
  type SplitTimePoint,
  type ZoneLessonToast,
} from '../game/earthquakeEngine';
import {
  applyPinchZoomScale,
  applyWheelZoomDelta,
  getPlayfieldPinchTouches,
  isPlayfieldZoomTarget,
} from '../game/cameraZoom';
import {
  computeTransitionFollowDampRate,
  createCameraTransitionState,
  stepCameraTransition,
} from '../game/cameraTransition';
import { recordSplitPoint, shuffleQuizOptions } from '../game/progression';
import {
  applyPlayerCalmAction,
  computeNpcPanicStep,
  getNpcPanicTier,
  pickCalmReassuranceLine,
  pickHouseFamilyDialogue,
  pickMedkitReliefLine,
  shouldEmitNpcDialogue,
  type HouseFamilyDialogueTrigger,
  type NpcPanicSnapshot,
  type NpcSpeechBubbleState,
} from '../game/npcDialogues';
import { ROCKETBOX_PLAYER_URL } from '../game/rocketboxLoader';
import { disposeSceneResources } from '../game/renderPerf';
import { EarthquakeAudioEngine } from '../utils/audioEngine';
import { playNpcDialogCueMp3, preloadNpcDialogCueMp3s, unlockNpcCueAudio } from '../utils/npcCueAudio';
import { createProceduralPBR, disposePBRSet } from '../utils/polyHavenLoader';
import {
  createAdaptiveDprController,
  createTextureWarmupQueue,
  detectDeviceQuality,
  detectSoftwareWebGL,
} from '../utils/webglSceneHelper';
import {
  RadioAlertSystem,
  resolveMagnitudeRadioAlert,
  snapAudioMagnitudeTier,
  type RadioSubtitle,
} from '../utils/radioAlert';
import { isMobileTouchLayout } from '../utils/deviceMode';
import type {
  AssetLoadProgress,
  HousePrepController,
  HudSnapshot,
  TouchInputState,
  WaypointScreenIndicator,
} from '../game/sceneTypes';

export interface HouseRunResult {
  completed: boolean;
  elapsedSec: number;
  peakMagnitude: number;
  healthLeft: number;
  dropCoverHeld: boolean;
  gasClosed: boolean;
  mcbTripped: boolean;
  bagPicked: boolean;
  bagItemIds: string[];
  bagEssentialCount: number;
  bagReadinessScore: number;
  familySaved: number;
  familyTotal: number;
  quizCorrect: number;
  quizTotal: number;
  safetyScore: number;
  safetyRank: 'S' | 'A' | 'B' | 'C';
  safetyGrade: string;
  minFocus?: number;
  finalFocus?: number;
  aftershockProtected?: boolean;
  stoveFireOut?: boolean;
  medkitsUsed?: number;
  distanceTraveled?: number;
  splitTimes?: Array<{ distanceM: number; elapsedSec: number }>;
  routeReplay?: import('../game/routeReplay').RouteReplayData;
}

interface HouseSceneProps {
  mode: GameMode;
  restartToken: number;
  isPlaying: boolean;
  muted: boolean;
  cameraMode: 'third' | 'first';
  colorblindMode?: boolean;
  targetMagnitude: number;
  lightingMode: HouseLightingMode;
  bagItemIds: readonly string[];
  housePrepControlRef?: React.MutableRefObject<HousePrepController | null>;
  touchInputRef: React.MutableRefObject<TouchInputState>;
  seismographValueRef: React.MutableRefObject<number>;
  healthBarRef: React.MutableRefObject<HTMLDivElement | null>;
  damageVignetteRef: React.MutableRefObject<HTMLDivElement | null>;
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onSubtitle: (sub: RadioSubtitle) => void;
  onTogglePause: () => void;
  onToggleMute: () => void;
  onToggleCameraMode: () => void;
  onRequestRestart?: () => void;
  onLoadProgress: (progress: AssetLoadProgress) => void;
  onFinishRun: (result: HouseRunResult) => void;
}

interface FamilyNpcEntity {
  def: HouseFamilyNpcDef;
  rig: CharacterRig;
  marker: THREE.Mesh;
  x: number;
  z: number;
  yaw: number;
  joined: boolean;
  inYard: boolean;
  waypointStage: number; // 0 = room exit, 1 = central hall lane, 2 = front door, 3 = terrace, 4 = assembly
  steerBias?: 1 | -1;
  stuckTimer?: number;
  visState?: NpcVisualMotionState;
  movedDist?: number;
  targetSpeed?: number;
  assemblyFaceYaw: number;
}

const _projVec = new THREE.Vector3();

function mapHousePhaseToHudPhase(phase: HousePhase): QuakePhase {
  if (phase === 'prep_bag' || phase === 'calm') return 'calm';
  if (phase === 'shaking') return 's_wave';
  if (phase === 'aftershock') return 'aftershock_1';
  if (phase === 'resolved') return 'resolved';
  return 'aftershock_calm_1';
}

function getFamilyRouteWaypoint(
  def: HouseFamilyNpcDef,
  stage: number,
): { x: number; z: number } {
  if (stage === 0) {
    if (def.id === 'istri') return { x: 2.6, z: -1.8 }; // Clear west corridor out of Dapur
    if (def.id === 'nenek') return { x: -2.4, z: -3.3 }; // Kamar Utama door into Ruang Keluarga
    if (def.id === 'anak') return { x: -2.9, z: 2.75 }; // Kamar Anak 2 door threshold clear of fallen shelf
    return { x: 1.5, z: 4.4 }; // Kakek in Ruang Tamu clear of TV console
  }
  if (stage === 1) {
    // Intermediate hall lane avoids tv_keluarga (nenek), obs_shelf_anak (anak), and dining_table (istri)
    if (def.id === 'istri') return { x: 1.8, z: 1.5 };
    if (def.id === 'nenek') return { x: -1.75, z: 1.2 };
    if (def.id === 'anak') return { x: -1.4, z: 3.85 };
    return { x: 1.0, z: 4.6 };
  }
  if (stage === 2) {
    return { x: 0.5, z: 5.0 }; // Front main doorway inside
  }
  if (stage === 3) {
    return { x: 0.5, z: 7.0 }; // Front terrace outside
  }
  const offsets: Record<HouseFamilyNpcDef['id'], [number, number]> = {
    istri: [-1.1, 0.4],
    kakek: [1.0, 0.5],
    nenek: [0.9, -0.8],
    anak: [-0.9, -0.9],
  };
  const [ox, oz] = offsets[def.id];
  return {
    x: HOUSE_WORLD.assemblyCenter.x + ox,
    z: HOUSE_WORLD.assemblyCenter.z + oz,
  };
}

export default function HouseScene({
  mode,
  restartToken,
  isPlaying,
  muted,
  cameraMode,
  colorblindMode = false,
  targetMagnitude,
  lightingMode,
  bagItemIds,
  housePrepControlRef,
  touchInputRef,
  seismographValueRef,
  healthBarRef,
  damageVignetteRef,
  onHudUpdate,
  onSubtitle,
  onTogglePause,
  onToggleMute,
  onToggleCameraMode,
  onRequestRestart,
  onLoadProgress,
  onFinishRun,
}: HouseSceneProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const cameraModeRef = useRef(cameraMode);
  cameraModeRef.current = cameraMode;
  const colorblindModeRef = useRef(colorblindMode);
  colorblindModeRef.current = colorblindMode;
  const targetMagnitudeRef = useRef(targetMagnitude);
  targetMagnitudeRef.current = targetMagnitude;
  const lightingModeRef = useRef(lightingMode);
  lightingModeRef.current = lightingMode;
  const bagEvalRef = useRef(evaluateEmergencyBag(bagItemIds));
  bagEvalRef.current = evaluateEmergencyBag(bagItemIds);

  const onHudUpdateRef = useRef(onHudUpdate);
  onHudUpdateRef.current = onHudUpdate;
  const onSubtitleRef = useRef(onSubtitle);
  onSubtitleRef.current = onSubtitle;
  const onTogglePauseRef = useRef(onTogglePause);
  onTogglePauseRef.current = onTogglePause;
  const onToggleMuteRef = useRef(onToggleMute);
  onToggleMuteRef.current = onToggleMute;
  const onToggleCameraModeRef = useRef(onToggleCameraMode);
  onToggleCameraModeRef.current = onToggleCameraMode;
  const onRequestRestartRef = useRef(onRequestRestart);
  onRequestRestartRef.current = onRequestRestart;
  const onLoadProgressRef = useRef(onLoadProgress);
  onLoadProgressRef.current = onLoadProgress;
  const onFinishRunRef = useRef(onFinishRun);
  onFinishRunRef.current = onFinishRun;

  const radioRef = useRef<RadioAlertSystem | null>(null);
  const audioRef = useRef<EarthquakeAudioEngine | null>(null);
  const quizOpenRef = useRef(false);
  const quizAnswerLockRef = useRef(false);
  const activeQuizRef = useRef<FloorQuizQuestion | null>(null);
  const quizStatsRef = useRef({ correct: 0, total: 0 });
  const askedQuizIdsRef = useRef<Set<string>>(new Set());
  const finishHandledRef = useRef(false);
  const [contextLost, setContextLost] = useState(false);
  const [quizUi, setQuizUi] = useState<{
    activeQuiz: FloorQuizQuestion | null;
    feedback: { selectedIndex: number; isCorrect: boolean; explanation: string } | null;
  }>({ activeQuiz: null, feedback: null });

  const openHouseQuiz = useCallback((quizId: string) => {
    if (
      modeRef.current !== 'playing' ||
      quizOpenRef.current ||
      askedQuizIdsRef.current.has(quizId)
    ) {
      return;
    }
    const found = pickHouseQuiz(quizId, Math.random);
    if (!found) return;
    askedQuizIdsRef.current.add(quizId);
    quizOpenRef.current = true;
    quizAnswerLockRef.current = false;
    if (document.pointerLockElement) {
      try {
        document.exitPointerLock?.();
      } catch {
        // ignore
      }
    }
    audioRef.current?.setPaused(true);
    radioRef.current?.setPaused(true);
    const shuffled = shuffleQuizOptions(found, Math.random);
    activeQuizRef.current = shuffled;
    setQuizUi({ activeQuiz: shuffled, feedback: null });
  }, []);

  const handleSelectQuizOption = useCallback((idx: number) => {
    const current = activeQuizRef.current;
    if (quizAnswerLockRef.current || !current) return;
    quizAnswerLockRef.current = true;
    const isCorrect = idx === current.correctIndex;
    quizStatsRef.current.total += 1;
    if (isCorrect) {
      quizStatsRef.current.correct += 1;
      audioRef.current?.playNpcRescueChime();
    } else {
      audioRef.current?.playConcreteCrack(0.55, 0);
    }
    setQuizUi((prev) => {
      if (!prev.activeQuiz || prev.feedback) return prev;
      return {
        ...prev,
        feedback: {
          selectedIndex: idx,
          isCorrect,
          explanation: prev.activeQuiz.explanation,
        },
      };
    });
  }, []);

  const handleCloseQuiz = useCallback(() => {
    quizOpenRef.current = false;
    quizAnswerLockRef.current = false;
    activeQuizRef.current = null;
    const paused = modeRef.current !== 'playing' || !isPlayingRef.current;
    audioRef.current?.setPaused(paused);
    radioRef.current?.setPaused(paused);
    setQuizUi({ activeQuiz: null, feedback: null });
  }, []);

  useEffect(() => {
    radioRef.current?.setMuted(muted);
    audioRef.current?.setMuted(muted);
  }, [muted]);

  useEffect(() => {
    radioRef.current?.setMagnitudeSeverity(snapAudioMagnitudeTier(targetMagnitude));
  }, [targetMagnitude]);

  useEffect(() => {
    const isMenuOrEnded = mode === 'title' || mode === 'victory' || mode === 'gameover';
    const isPausedOrBlocked = mode !== 'playing' || !isPlaying;
    if (isPausedOrBlocked && document.pointerLockElement) {
      try {
        document.exitPointerLock?.();
      } catch {
        // Ignore pointer lock exit errors in sandboxed iframes
      }
    }
    if (radioRef.current) {
      if (isMenuOrEnded) {
        radioRef.current.reset();
        radioRef.current.setActive(false);
      } else {
        radioRef.current.setActive(true);
        radioRef.current.setPaused(isPausedOrBlocked || quizOpenRef.current);
      }
    }
    if (audioRef.current) {
      if (isMenuOrEnded) {
        audioRef.current.stopAll(false);
      } else {
        audioRef.current.setPaused(isPausedOrBlocked || quizOpenRef.current);
      }
    }
  }, [mode, isPlaying]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let disposed = false;
    finishHandledRef.current = false;
    quizOpenRef.current = false;
    quizAnswerLockRef.current = false;
    activeQuizRef.current = null;
    quizStatsRef.current = { correct: 0, total: 0 };
    askedQuizIdsRef.current.clear();
    setQuizUi({ activeQuiz: null, feedback: null });

    const radio = new RadioAlertSystem((sub) => {
      onSubtitleRef.current(sub);
    });
    radio.setMuted(mutedRef.current);
    radio.setMagnitudeSeverity(snapAudioMagnitudeTier(targetMagnitudeRef.current));
    radio.setActive(modeRef.current === 'playing' || modeRef.current === 'paused');
    radio.setPaused(modeRef.current !== 'playing' || !isPlayingRef.current);
    radioRef.current = radio;

    const audio = new EarthquakeAudioEngine();
    audio.setMuted(mutedRef.current);
    audio.setPaused(modeRef.current !== 'playing' || !isPlayingRef.current);
    audioRef.current = audio;

    const onGestureUnlockAudio = () => {
      audio.init();
      radio.unlock();
      unlockNpcCueAudio();
    };
    window.addEventListener('pointerdown', onGestureUnlockAudio, { capture: true, passive: true });
    window.addEventListener('touchstart', onGestureUnlockAudio, { capture: true, passive: true });
    window.addEventListener('keydown', onGestureUnlockAudio, { capture: true, passive: true });

    const isSoftwareGl = detectSoftwareWebGL();
    const { profile: qualityProfile, isMobileOrTablet: isMobile } =
      detectDeviceQuality(isSoftwareGl);

    const renderer = new THREE.WebGLRenderer({
      antialias: qualityProfile.antialias,
      powerPreference: 'high-performance',
      stencil: false,
      preserveDrawingBuffer: false,
    });
    const dprCtrl = createAdaptiveDprController(isSoftwareGl, isMobile, qualityProfile);
    let frameCount = 0;
    const allowShadows = qualityProfile.allowShadows;
    renderer.setPixelRatio(dprCtrl.getInitialDpr());
    renderer.setSize(container.clientWidth || window.innerWidth, Math.max(1, container.clientHeight || window.innerHeight));
    renderer.shadowMap.enabled = allowShadows;
    if (allowShadows) {
      renderer.shadowMap.type = THREE.PCFShadowMap;
      renderer.shadowMap.autoUpdate = false;
      renderer.shadowMap.needsUpdate = true;
    }
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    let isContextLost = false;
    setContextLost(false);
    const onContextLost = (e: Event) => {
      e.preventDefault();
      isContextLost = true;
      setContextLost(true);
    };
    const onContextRestored = () => {
      isContextLost = false;
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    const isNightInit = lightingModeRef.current === 'night';
    const skyDayColor = new THREE.Color(0xbfd9f2);
    const skyNightColor = new THREE.Color(0x0b172a);
    scene.background = isNightInit ? skyNightColor : skyDayColor;
    scene.fog = new THREE.Fog(isNightInit ? 0x0b172a : 0xc7dff5, 22, 62);

    const camera = new THREE.PerspectiveCamera(
      isMobile ? 64 : 58,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.1,
      120,
    );

    let envTarget: THREE.WebGLRenderTarget | null = null;
    if (!isSoftwareGl) {
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envScene = new RoomEnvironment();
      envTarget = pmrem.fromScene(envScene, 0.04);
      envScene.dispose();
      pmrem.dispose();
      scene.environment = envTarget.texture;
    }

    const hemi = new THREE.HemisphereLight(
      isNightInit ? 0x3b5984 : 0xfff8ed,
      isNightInit ? 0x1e293b : 0x867d6a,
      isNightInit ? 0.48 : isSoftwareGl ? 1.15 : 0.92,
    );
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(
      isNightInit ? 0x93c5fd : 0xfff3d6,
      isNightInit ? 0.45 : 1.75,
    );
    sun.position.set(12, 22, 16);
    sun.castShadow = allowShadows;
    if (allowShadows) {
      sun.shadow.mapSize.set(qualityProfile.shadowMapSize, qualityProfile.shadowMapSize);
      sun.shadow.camera.near = 2;
      sun.shadow.camera.far = 52;
      sun.shadow.camera.left = -16;
      sun.shadow.camera.right = 16;
      sun.shadow.camera.top = 16;
      sun.shadow.camera.bottom = -16;
      sun.shadow.bias = -0.0005;
      sun.shadow.normalBias = 0.02;
    }
    scene.add(sun);

    const fillRimLight = new THREE.DirectionalLight(
      isNightInit ? 0x60a5fa : 0x9cc8f5,
      isNightInit ? 0.22 : 0.36,
    );
    fillRimLight.position.set(-11, 14, -12);
    scene.add(fillRimLight);

    let propsLoaded = 0;
    let propsTotal = 0;
    let charsLoaded = 0;
    const charsTotal = 1 + HOUSE_FAMILY_NPCS.length;
    let initFinished = false;
    let firstFrameRendered = false;
    let fontsReady = typeof document === 'undefined' || !document.fonts?.ready;
    let sceneTexEnqueued = false;
    let shaderCompiledAfterLoad = isSoftwareGl;
    const texWarmup = createTextureWarmupQueue();

    const emitLoad = () => {
      if (disposed) return;
      if (
        initFinished &&
        propsLoaded >= propsTotal &&
        charsLoaded >= charsTotal &&
        !sceneTexEnqueued &&
        !isSoftwareGl
      ) {
        sceneTexEnqueued = true;
        texWarmup.enqueueObjectTextures(scene);
        texWarmup.flushBatch(renderer, 16);
        if (texWarmup.pendingCount() === 0 && !shaderCompiledAfterLoad) {
          try {
            renderer.compile(scene, camera);
          } catch {
            // Safe fallback if driver rejects compile pass
          }
          shaderCompiledAfterLoad = true;
        }
      }
      const texturesReady = isSoftwareGl || (sceneTexEnqueued && texWarmup.pendingCount() === 0);
      const structureReady = initFinished && firstFrameRendered && shaderCompiledAfterLoad;
      const environmentReady = initFinished && fontsReady && texturesReady;
      const propsReady = initFinished && propsLoaded >= propsTotal && texturesReady;
      const charactersReady = initFinished && charsLoaded >= charsTotal;
      const extraTotal = 3;
      const extraDone =
        (firstFrameRendered ? 1 : 0) +
        (fontsReady ? 1 : 0) +
        (shaderCompiledAfterLoad && texturesReady ? 1 : 0);
      const total = Math.max(1, extraTotal + charsTotal + propsTotal);
      const loaded = Math.min(total, extraDone + charsLoaded + propsLoaded);
      const allLoaded =
        structureReady && environmentReady && propsReady && charactersReady;
      onLoadProgressRef.current({
        modeGroup: 'house',
        loaded,
        total,
        ratio: allLoaded ? 1 : Math.min(0.99, loaded / total),
        charsLoaded,
        charsTotal,
        propsLoaded,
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

    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.finally(() => {
        fontsReady = true;
        emitLoad();
      });
    }

    const onPropQueued = () => {
      propsTotal += 1;
    };

    const onPropSettled = () => {
      propsLoaded += 1;
      emitLoad();
    };

    const onCharSettled = () => {
      charsLoaded += 1;
      emitLoad();
    };

    const world = buildHouseWorld({ isMobile, onPropQueued, onPropSettled });
    world.applyLighting(lightingModeRef.current, false);
    scene.add(world.group);

    // Player flashlight (illuminates interior clearly at night or when MCB is turned off)
    const flashlight = new THREE.SpotLight(0xfffbeb, 0, 14, Math.PI / 5.2, 0.48, 1.3);
    const flashlightTarget = new THREE.Object3D();
    scene.add(flashlight);
    scene.add(flashlightTarget);
    flashlight.target = flashlightTarget;

    const fabMaps = createProceduralPBR('fabric', 1);
    const metMaps = createProceduralPBR('brushedMetal', 1);
    const charMats = {
      fabric: fabMaps,
      metal: metMaps,
    } as unknown as OfficeMaterials;

    const playerRig = buildPlayerCharacter(
      charMats,
      allowShadows,
      'player',
      onCharSettled,
      false,
      ROCKETBOX_PLAYER_URL,
      0,
    );
    scene.add(playerRig.root);

    // Hand-carry holder mounted slightly in front of player chest
    const carryHolder = new THREE.Group();
    carryHolder.position.set(0, 1.02, -0.46);
    playerRig.root.add(carryHolder);
    let shownCarryId: string | null = null;
    const syncCarryVisual = (itemId: string | null) => {
      if (shownCarryId === itemId) return;
      shownCarryId = itemId;
      while (carryHolder.children.length > 0) {
        carryHolder.remove(carryHolder.children[0]);
      }
      if (!itemId) return;
      const handle = world.itemHandles.get(itemId);
      if (handle?.handMesh) {
        carryHolder.add(handle.handMesh);
      }
    };

    const markerGeo = new THREE.OctahedronGeometry(0.22, 0);
    const markerMatPending = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.75,
      roughness: 0.25,
    });
    const markerMatJoined = new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x16a34a,
      emissiveIntensity: 0.6,
      roughness: 0.25,
    });

    const familyNpcs: FamilyNpcEntity[] = HOUSE_FAMILY_NPCS.map((def, idx) => {
      const rig = buildPlayerCharacter(
        charMats,
        allowShadows,
        def.id === 'anak' ? 'npc_boy' : 'npc_worker',
        onCharSettled,
        false,
        def.modelUrl,
        idx * 0.6,
      );
      if (def.id === 'anak') {
        rig.root.scale.setScalar(0.84);
      } else if (def.id === 'nenek') {
        rig.root.scale.setScalar(0.94);
      }
      rig.root.position.set(def.spawnX, 0, def.spawnZ);
      scene.add(rig.root);

      const marker = new THREE.Mesh(markerGeo, markerMatPending);
      marker.position.set(0, def.id === 'anak' ? 1.85 : 2.15, 0);
      rig.root.add(marker);

      const yardSpot = getFamilyRouteWaypoint(def, 4);
      const faceCenterYaw = Math.atan2(
        -(HOUSE_WORLD.assemblyCenter.x - yardSpot.x),
        -(HOUSE_WORLD.assemblyCenter.z - yardSpot.z),
      );
      return {
        def,
        rig,
        marker,
        x: def.spawnX,
        z: def.spawnZ,
        yaw: Math.PI,
        joined: false,
        inYard: false,
        waypointStage: 0,
        assemblyFaceYaw: faceCenterYaw,
      };
    });

    initFinished = true;
    emitLoad();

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

    // Progressive structural wall & floor cracks + plaster dust / collapse dust bursts
    const houseCracks = createStructuralCrackSystem(
      [
        { x: -3.05, y: 1.55, z: 1.15, w: 1.4, h: 1.5, rotY: Math.PI / 2, threshold: 0.14 },
        { x: -3.05, y: 1.45, z: 4.4, w: 1.6, h: 1.5, rotY: Math.PI / 2, threshold: 0.28 },
        { x: 0.0, y: 1.65, z: -6.32, w: 1.6, h: 1.5, rotY: 0, threshold: 0.2 },
        { x: 4.2, y: 1.95, z: -6.32, w: 1.8, h: 1.1, rotY: 0, threshold: 0.36 },
        { x: 6.82, y: 1.5, z: 2.1, w: 1.9, h: 1.6, rotY: -Math.PI / 2, threshold: 0.26 },
        { x: -6.82, y: 1.5, z: 2.6, w: 1.8, h: 1.4, rotY: Math.PI / 2, threshold: 0.42 },
        { x: 0.5, y: 0.025, z: 2.3, w: 2.4, h: 2.1, rotX: -Math.PI / 2, threshold: 0.22 },
        { x: 3.1, y: 0.025, z: -1.8, w: 2.1, h: 1.9, rotX: -Math.PI / 2, threshold: 0.48 },
      ],
      restartToken + 17,
    );
    scene.add(houseCracks.group);

    const houseDust = createDustBurstSystem(isMobile ? 48 : 92, 0xd8cfc2, 0.13);
    scene.add(houseDust.points);

    // Cascading smoke plume (kitchen stove/gas leak) & MCB short-circuit electric arc
    const houseSmoke = createSmokePlumeSystem(
      [
        { id: 'kitchen_smoke', x: HOUSE_STOVE_FIRE_POS.x, y: 1.05, z: HOUSE_STOVE_FIRE_POS.z + 0.3, spread: 0.72, height: 2.35 },
      ],
      isMobile ? 16 : 26,
      0x4b5563,
      1.35,
    );
    scene.add(houseSmoke.points);

    const houseArcs = createShortCircuitArcSystem(
      [
        { id: 'house_mcb_arc', x: -2.65, y: 1.48, z: 4.45, radius: 5.2 },
        { id: 'house_wire_arc', x: 0.5, y: 1.65, z: 4.85, radius: 4.2 },
      ],
      !isSoftwareGl,
    );
    scene.add(houseArcs.group);

    const houseCamWalls = HOUSE_COLLIDERS.filter((c) => c.kind === 'wall');
    let houseCamPullDist = 5.4;
    let houseCamInit = false;
    const houseCamTransition = createCameraTransitionState(cameraModeRef.current, 0, 'house');
    let houseCamBlend = houseCamTransition.perspectiveBlend;
    let houseCrouchCamBlend = 0;
    const _houseSmoothCam = new THREE.Vector3();
    const _houseSmoothLook = new THREE.Vector3();
    const _house1pPos = new THREE.Vector3();
    const _house1pLook = new THREE.Vector3();
    const _house3pPos = new THREE.Vector3();
    const _house3pLook = new THREE.Vector3();
    let houseArcZapCooldown = 0;

    // Dynamic roof-beam collapse barricade with clear opposite bypass branch
    const houseDynamicEvents = createHouseDynamicEvents(restartToken + 7);
    const houseDynVisuals = houseDynamicEvents.map((ev) => {
      const w = ev.blockerBox.maxX - ev.blockerBox.minX;
      const d = ev.blockerBox.maxZ - ev.blockerBox.minZ;
      const h = ev.blockerBox.maxY - ev.blockerBox.minY;
      const cx = (ev.blockerBox.minX + ev.blockerBox.maxX) * 0.5;
      const cz = (ev.blockerBox.minZ + ev.blockerBox.maxZ) * 0.5;
      const vis = buildDynamicCollapseMesh(
        w,
        d,
        h,
        ev.detourWaypoint.x,
        ev.detourWaypoint.z,
        cx,
        cz,
        ev.theme ?? 'wood',
      );
      vis.root.position.set(cx, 0, cz);
      scene.add(vis.root);
      return { ev, vis, cx, cz };
    });
    const bypassedHouseDetours = new Set<string>();
    let houseQuakeStress = 0;
    let obstaclesWereActive = false;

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


    // Runtime simulation state
    let px: number = HOUSE_WORLD.playerSpawn.x;
    let pz: number = HOUSE_WORLD.playerSpawn.z;
    let pYaw = 0; // 0 = facing -Z (north / dining table / kitchen)
    let camYaw = 0;
    let camPitch = 0.42;
    let elapsedSec = 0;
    let prepDone = false;
    let quakeStartSec = HOUSE_PREP_DURATION_SEC;
    let packedIds: string[] = [];
    const packedIdSet = new Set<string>();
    let carriedItemId: string | null = null;
    let nearestPrepItemId: string | null = null;
    let nearBagDrop = false;
    let liveBagEval = evaluateEmergencyBag([]);
    let health = 100;
    let focus = 100;
    let isCrouching = false;
    let dropCoverHeld = false;
    let shelterHoldSec = 0;
    let gasClosed = false;
    let mcbTripped = false;
    let bagPicked = false;
    let hasExtinguisher = false;
    let stoveFireOut = !isHouseStoveFireActive(targetMagnitudeRef.current || 6.4);
    const usedMedkitIds = new Set<string>();
    let medkitHealedAt = 0;
    let actionPulseTimer = 0;
    let actionPulseDur = 1.0;
    let actionPulsePose: ActionPose = 'use_medkit';
    let electricFlash = 0;
    let damageFlash = 0;
    let houseTrauma = 0;
    let smokeLevel = 0;
    let minFocus = 100;
    let aftershockProtected = false;
    let distanceTraveled = 0;
    let splitTimes: SplitTimePoint[] = [];
    let routePoints: RoutePoint[] = [];
    let routeMistakes: RouteMistake[] = [];
    let zoneLesson: ZoneLessonToast | null = null;
    let zoneLessonTimer = 0;
    const seenZoneLessons = new Set<HouseZoneLessonKey>();
    const triggerZoneLesson = (key: HouseZoneLessonKey) => {
      if (seenZoneLessons.has(key)) return;
      seenZoneLessons.add(key);
      const lesson = getHouseZoneLesson(key);
      zoneLesson = {
        title: lesson.title,
        lesson: lesson.body,
      };
      zoneLessonTimer = 5.4;
    };
    let stumbling = false;
    let obstacleHitCooldown = 0;
    let jumpY = 0;
    let jumpVy = 0;
    let prevJumpKeyDown = false;
    let prevTouchJump = false;
    let prevIsCrouching = false;
    let standUpCooldown = 0;
    let activeObstacleCue: 'jump' | 'crouch' | 'danger' | null = null;
    let taskProgress = 0;
    let activeTaskId: string | null = null;
    let announcedPrep = false;
    let announcedStart = false;
    let announcedShaking = false;
    let announcedEvac = false;
    let announcedAftershock = false;
    let houseWarnWasActive = false;
    let houseWarnAudioCooldown = 0;
    let activeNpcBubble: {
      npcId: string;
      speaker: string;
      roleLabel?: string;
      emotion: NpcSpeechBubbleState['emotion'];
      text: string;
      ttl: number;
    } | null = null;
    let lastBubbleGlobalSec = -99;
    const lastBubbleByNpc = new Map<string, number>();
    const emitFamilyBubble = (
      member: FamilyNpcEntity,
      trigger: HouseFamilyDialogueTrigger,
      priority: 'normal' | 'high' = 'normal',
      ttl = 4.2,
    ) => {
      const lastNpc = lastBubbleByNpc.get(member.def.id) ?? -99;
      if (!shouldEmitNpcDialogue(elapsedSec, lastBubbleGlobalSec, lastNpc, priority)) return;
      const line = pickHouseFamilyDialogue(member.def.id, trigger);
      lastBubbleGlobalSec = elapsedSec;
      lastBubbleByNpc.set(member.def.id, elapsedSec);
      activeNpcBubble = {
        npcId: member.def.id,
        speaker: member.def.name,
        roleLabel: member.def.roleLabel,
        emotion: line.emotion,
        text: line.text,
        ttl,
      };
      playNpcDialogCueMp3(line.emotion, {
        muted: mutedRef.current,
        pan: computeSpatialAudioPan(px, pz, camYaw, member.x, member.z),
      });
    };
    preloadNpcDialogCueMp3s();
    const npcPanicLevels = new Map<string, number>();
    let pendingCalmNpcId: string | null = null;
    let lastCalmActionAt = -999;
    let calmQuickRequested = false;
    let npcCalmSeed = 0;
    const onCalmNpcEvent = (e: Event) => {
      const detail = (e as CustomEvent<{ npcId?: string }>).detail;
      if (detail?.npcId) pendingCalmNpcId = detail.npcId;
    };
    window.addEventListener('sgk-calm-npc', onCalmNpcEvent);
    let prevInteractKeyDown = false;
    let pendingInteractTap = false;

    const finishPrepPhase = (timedOut = false) => {
      if (prepDone) return;
      prepDone = true;
      quakeStartSec = elapsedSec;
      stoveFireOut = !isHouseStoveFireActive(targetMagnitudeRef.current || 6.4);
      carriedItemId = null;
      syncCarryVisual(null);
      liveBagEval = evaluateEmergencyBag(packedIds);
      saveEmergencyBagSelection(packedIds);
      radio.broadcast(
        timedOut
          ? `Waktu habis! Tas Siaga terisi ${packedIds.length}/${EMERGENCY_BAG_MAX_SLOTS}. Gempa segera datang!`
          : `Tas Siaga siap (${packedIds.length}/${EMERGENCY_BAG_MAX_SLOTS}). Gempa segera datang!`,
        timedOut ? 'danger' : 'warning',
        timedOut ? 'danger' : 'chime',
        5500,
        'housePrepDone',
      );
    };

    const removePackedItem = (id: string) => {
      if (prepDone) return;
      const idx = packedIds.indexOf(id);
      if (idx === -1) return;
      packedIds.splice(idx, 1);
      packedIdSet.delete(id);
      liveBagEval = evaluateEmergencyBag(packedIds);
      const def = getEmergencyBagItem(id);
      if (def) {
        radio.broadcast(
          `${def.label} dikeluarkan dari Tas Siaga dan kembali ke ${def.surfaceLabel}.`,
          'info',
          'squelch',
          3200,
          'houseBagRemoved',
        );
      }
    };

    const dropCarriedItem = () => {
      if (!carriedItemId) return;
      const def = getEmergencyBagItem(carriedItemId);
      carriedItemId = null;
      syncCarryVisual(null);
      if (def) {
        radio.broadcast(
          `${def.label} dikembalikan ke ${def.surfaceLabel}.`,
          'info',
          'squelch',
          2800,
          'houseBagDropped',
        );
      }
    };

    const findNearestPrepItem = (): { id: string; dist: number } | null => {
      let bestId: string | null = null;
      let bestDist = 2.05;
      for (const item of EMERGENCY_BAG_ITEMS) {
        if (packedIdSet.has(item.id) || carriedItemId === item.id) continue;
        const dPickup = Math.hypot(px - item.pickupPos.x, pz - item.pickupPos.z);
        const dSurface = Math.hypot(px - item.surfacePos.x, pz - item.surfacePos.z);
        const d = Math.min(dPickup, dSurface);
        if (d < bestDist) {
          bestDist = d;
          bestId = item.id;
        }
      }
      return bestId ? { id: bestId, dist: bestDist } : null;
    };

    const handlePrepInteract = () => {
      if (prepDone) return;
      const distBag = Math.hypot(px - TAS_SIAGA_POS.x, pz - TAS_SIAGA_POS.z);
      // Prioritize depositing into Tas Siaga whenever carrying an item close to the suitcase
      if (carriedItemId && distBag <= 2.25) {
        if (packedIds.length >= EMERGENCY_BAG_MAX_SLOTS) {
          radio.broadcast(
            'Tas Siaga penuh (6/6).',
            'danger',
            'squelch',
            4000,
            'houseBagFull',
          );
          return;
        }
        const def = getEmergencyBagItem(carriedItemId);
        packedIds.push(carriedItemId);
        packedIdSet.add(carriedItemId);
        carriedItemId = null;
        syncCarryVisual(null);
        liveBagEval = evaluateEmergencyBag(packedIds);
        if (def) {
          audio.playNpcRescueChime();
          radio.broadcast(
            `${def.label} masuk Tas Siaga (${packedIds.length}/${EMERGENCY_BAG_MAX_SLOTS}).`,
            'safe',
            'chime',
            3200,
            'houseBagPacked',
          );
        }
        return;
      }

      const nearest = findNearestPrepItem();
      if (nearest) {
        const def = getEmergencyBagItem(nearest.id);
        carriedItemId = nearest.id;
        syncCarryVisual(nearest.id);
        if (def) {
          radio.broadcast(
            `Membawa ${def.label} — antar ke Tas Siaga dekat pintu.`,
            'info',
            'squelch',
            3800,
            'houseBagCarry',
          );
        }
      }
    };

    if (housePrepControlRef) {
      housePrepControlRef.current = {
        finishPrep: () => finishPrepPhase(false),
        dropCarriedItem,
        removePackedItem,
        interactPrep: () => {
          pendingInteractTap = true;
        },
      };
    }

    const keys = new Set<string>();
    let dragPointerId: number | null = null;
    let lastPX = 0;
    let lastPY = 0;
    let prevTouchCrouch = false;

    let targetCamZoom = 1.0;
    let camZoom = 1.0;
    let isPinchingZoom = false;
    let pinchLastDist = 0;

    const onWheelZoom = (e: WheelEvent) => {
      if (modeRef.current !== 'playing' || !isPlayingRef.current || quizOpenRef.current) return;
      if (!isPlayfieldZoomTarget(e.target)) return;
      e.preventDefault();
      targetCamZoom = applyWheelZoomDelta(targetCamZoom, e.deltaY, e.deltaMode);
    };

    const onTouchStartPinch = (e: TouchEvent) => {
      if (modeRef.current !== 'playing' || !isPlayingRef.current || quizOpenRef.current) return;
      const pair = getPlayfieldPinchTouches(e.touches);
      if (pair) {
        const [t0, t1] = pair;
        dragPointerId = null;
        isPinchingZoom = true;
        pinchLastDist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
      }
    };

    const onTouchMovePinch = (e: TouchEvent) => {
      if (!isPinchingZoom) return;
      if (modeRef.current !== 'playing' || !isPlayingRef.current || quizOpenRef.current) {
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

    const clearInputs = () => {
      keys.clear();
      dragPointerId = null;
      isPinchingZoom = false;
      pinchLastDist = 0;
    };

    const onVisibilityChange = () => {
      if (!document.hidden) return;
      clearInputs();
      audio.stopAll(true);
      radio.stop();
      if (modeRef.current === 'playing' && isPlayingRef.current && !quizOpenRef.current) {
        onTogglePauseRef.current();
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      radio.unlock();
      audio.init();
      const activePlay =
        modeRef.current === 'playing' && isPlayingRef.current && !quizOpenRef.current;
      if (
        activePlay &&
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)
      ) {
        e.preventDefault();
      }
      if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) {
        if (hasBlockingOverlayModal() || isInteractiveFormElement(e.target)) {
          return;
        }
        if (
          ((modeRef.current === 'playing' && isPlayingRef.current) ||
            modeRef.current === 'paused') &&
          !quizOpenRef.current
        ) {
          e.preventDefault();
          onTogglePauseRef.current();
        }
        return;
      }
      if (e.code === 'KeyR' && !e.repeat) {
        if (
          !hasBlockingOverlayModal() &&
          !isInteractiveFormElement(e.target) &&
          modeRef.current !== 'title' &&
          (isPlayingRef.current || modeRef.current === 'paused') &&
          !quizOpenRef.current
        ) {
          onRequestRestartRef.current?.();
        }
        return;
      }
      if (e.code === 'KeyM' && !e.repeat && !isInteractiveFormElement(e.target)) {
        onToggleMuteRef.current();
        return;
      }
      if (e.code === 'KeyV' && !e.repeat && activePlay) {
        onToggleCameraModeRef.current();
        return;
      }
      if (activePlay && (e.code === 'Equal' || e.code === 'NumpadAdd')) {
        e.preventDefault();
        targetCamZoom = THREE.MathUtils.clamp(targetCamZoom - 0.16, 0.65, 2.1);
        return;
      }
      if (activePlay && (e.code === 'Minus' || e.code === 'NumpadSubtract')) {
        e.preventDefault();
        targetCamZoom = THREE.MathUtils.clamp(targetCamZoom + 0.16, 0.65, 2.1);
        return;
      }
      if (activePlay && (e.code === 'Digit0' || e.code === 'Numpad0') && !e.repeat) {
        e.preventDefault();
        targetCamZoom = 1.0;
        return;
      }
      if (!activePlay) return;
      keys.add(e.code);
      if (e.code === 'KeyC' && !e.repeat) {
        isCrouching = !isCrouching;
        touchInputRef.current.crouching = isCrouching;
        prevTouchCrouch = isCrouching;
      }
      if (e.code === 'KeyQ' && !e.repeat) {
        calmQuickRequested = true;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keys.delete(e.code);
    };
    const onPointerDown = (e: PointerEvent) => {
      radio.unlock();
      audio.init();
      // Touch camera drag is handled exclusively by HUD data-look-zone to prevent double rotation & pinch conflict
      if (e.pointerType === 'touch') return;
      if (
        dragPointerId !== null ||
        modeRef.current !== 'playing' ||
        !isPlayingRef.current ||
        quizOpenRef.current
      ) {
        return;
      }
      dragPointerId = e.pointerId;
      lastPX = e.clientX;
      lastPY = e.clientY;
      try {
        renderer.domElement.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    };
    const onPointerMove = (e: PointerEvent) => {
      if (
        isPinchingZoom ||
        dragPointerId !== e.pointerId ||
        modeRef.current !== 'playing' ||
        !isPlayingRef.current ||
        quizOpenRef.current
      ) {
        return;
      }
      const dx = e.clientX - lastPX;
      const dy = e.clientY - lastPY;
      lastPX = e.clientX;
      lastPY = e.clientY;
      camYaw -= dx * 0.0055;
      camPitch = Math.max(0.14, Math.min(0.82, camPitch + dy * 0.0045));
    };
    const onPointerUp = (e: PointerEvent) => {
      if (dragPointerId !== e.pointerId) return;
      dragPointerId = null;
      try {
        if (renderer.domElement.hasPointerCapture(e.pointerId)) {
          renderer.domElement.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }
    };
    const onResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = Math.max(1, container.clientHeight || window.innerHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      if (!disposed && !isContextLost) {
        try {
          renderer.render(scene, camera);
        } catch {
          // ignore
        }
      }
    };
    const resizeObs = new ResizeObserver(onResize);
    resizeObs.observe(container);

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearInputs);
    window.addEventListener('orientationchange', onResize);
    document.addEventListener('visibilitychange', onVisibilityChange);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointercancel', onPointerUp);
    renderer.domElement.addEventListener('lostpointercapture', onPointerUp);
    window.addEventListener('wheel', onWheelZoom, { passive: false });
    window.addEventListener('touchstart', onTouchStartPinch, { passive: true });
    window.addEventListener('touchmove', onTouchMovePinch, { passive: false });
    window.addEventListener('touchend', onTouchEndPinch, { passive: true });
    window.addEventListener('touchcancel', onTouchEndPinch, { passive: true });

    let rafId = 0;
    let timerId = 0;
    let lastTs = performance.now();
    let hudAccum = 0;
    let shadowAccum = 0;
    let prevShadowNight = lightingModeRef.current === 'night';
    let prevShadowX = px;
    let prevShadowZ = pz;
    let stepAccum = 0;
    let crackAccum = 0;
    let visualTimeSec = 0;
    let aftershockDamageAccum = 0;

    let activeSync: WebGLSync | null = null;
    let activeSyncGl: WebGL2RenderingContext | null = null;

    const clearPendingSync = () => {
      window.clearTimeout(timerId);
      timerId = 0;
      if (activeSync && activeSyncGl) {
        try {
          activeSyncGl.deleteSync(activeSync);
        } catch {
          // ignore context-lost sync deletion errors
        }
      }
      activeSync = null;
      activeSyncGl = null;
    };

    const afterDraw = (cb: (now: number) => void) => {
      clearPendingSync();
      if (disposed) return;
      const gl2 = renderer.getContext() as WebGL2RenderingContext | null;
      if (gl2 && typeof gl2.fenceSync === 'function') {
        const sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
        activeSync = sync;
        activeSyncGl = gl2;
        gl2.flush();
        let polls = 0;
        const poll = () => {
          if (disposed) {
            clearPendingSync();
            return;
          }
          polls += 1;
          const st = sync && gl2.getSyncParameter(sync, gl2.SYNC_STATUS);
          if (st === gl2.UNSIGNALED && polls < 25) {
            timerId = window.setTimeout(poll, 25);
          } else {
            if (sync) {
              try {
                gl2.deleteSync(sync);
              } catch {
                // ignore
              }
            }
            if (activeSync === sync) {
              activeSync = null;
              activeSyncGl = null;
            }
            timerId = window.setTimeout(() => {
              if (!disposed) cb(performance.now());
            }, 320);
          }
        };
        timerId = window.setTimeout(poll, 25);
      } else {
        timerId = window.setTimeout(() => {
          if (!disposed) cb(performance.now());
        }, 320);
      }
    };

    const framePacer = createFrameRatePacer(qualityProfile.targetFps);

    const tick = (now: number) => {
      if (disposed) return;
      const activeRun =
        modeRef.current === 'playing' &&
        isPlayingRef.current &&
        !quizOpenRef.current &&
        !finishHandledRef.current;
      const isIdleStatic =
        modeRef.current === 'paused' ||
        modeRef.current === 'victory' ||
        modeRef.current === 'gameover' ||
        finishHandledRef.current ||
        quizOpenRef.current;
      const activeTargetFps = isIdleStatic ? qualityProfile.idleFps : qualityProfile.targetFps;

      if (!isSoftwareGl && firstFrameRendered && !framePacer.shouldRender(now, activeTargetFps)) {
        rafId = requestAnimationFrame(tick);
        return;
      }

      const frameStartMs = performance.now();
      const elapsedFrameMs = Math.max(4, now - lastTs);
      const rawDt = Math.min(0.05, Math.max(0.004, elapsedFrameMs / 1000));
      lastTs = now;
      visualTimeSec += rawDt;
      frameCount += 1;

      if (!isSoftwareGl && sceneTexEnqueued && texWarmup.pendingCount() > 0) {
        texWarmup.flushBatch(renderer, activeRun ? 4 : 16);
        if (texWarmup.pendingCount() === 0 && !shaderCompiledAfterLoad) {
          try {
            renderer.compile(scene, camera);
          } catch {
            // Safe fallback if driver rejects compile pass
          }
          shaderCompiledAfterLoad = true;
          emitLoad();
        }
      }

      const bagEval = prepDone ? liveBagEval : bagEvalRef.current;
      const isNight = lightingModeRef.current === 'night';
      const activeMag = snapAudioMagnitudeTier(targetMagnitudeRef.current);

      const touchFrame = touchInputRef.current;
      if (!activeRun) {
        touchFrame.lookDeltaX = 0;
        touchFrame.lookDeltaY = 0;
      }
      if (activeRun) {
        elapsedSec += rawDt;

        // Sync touch crouch toggle & Ctrl crouch
        const touch = touchFrame;
        if (touch.crouching !== prevTouchCrouch) {
          isCrouching = touch.crouching;
          prevTouchCrouch = touch.crouching;
        }
        const ctrlHeld = keys.has('ControlLeft') || keys.has('ControlRight');
        const effectiveCrouching = isCrouching || ctrlHeld;
        const holdKeyPressed = keys.has('KeyE') || touch.holdAction;

        // Apply look deltas from touch look-zone
        if (Math.abs(touch.lookDeltaX) > 0.001 || Math.abs(touch.lookDeltaY) > 0.001) {
          if (!isPinchingZoom) {
            camYaw -= touch.lookDeltaX * 0.0055;
            camPitch = Math.max(0.14, Math.min(0.82, camPitch + touch.lookDeltaY * 0.0045));
          }
          touch.lookDeltaX = 0;
          touch.lookDeltaY = 0;
        }

        // Movement input
        let moveX = touch.moveX;
        let moveZ = -touch.moveY;
        if (keys.has('KeyA') || keys.has('ArrowLeft')) moveX -= 1;
        if (keys.has('KeyD') || keys.has('ArrowRight')) moveX += 1;
        if (keys.has('KeyW') || keys.has('ArrowUp')) moveZ -= 1;
        if (keys.has('KeyS') || keys.has('ArrowDown')) moveZ += 1;
        const moveMag = Math.hypot(moveX, moveZ);
        if (moveMag > 1) {
          moveX /= moveMag;
          moveZ /= moveMag;
        }

        const touchPushMag = Math.hypot(touch.moveX, touch.moveY);
        const isMoving = moveMag > 0.08;
        const sprinting =
          !effectiveCrouching &&
          !holdKeyPressed &&
          (keys.has('ShiftLeft') || keys.has('ShiftRight') || touchPushMag > 0.88);
        const baseSpeed = effectiveCrouching
          ? 2.15
          : holdKeyPressed
            ? 2.55
            : sprinting
              ? 4.35
              : 3.25;
        const speed = baseSpeed * (prepDone ? liveBagEval.speedPenaltyFactor : 1.0);

        if (isMoving) {
          const sinY = Math.sin(camYaw);
          const cosY = Math.cos(camYaw);
          // Forward is (-sinY, -cosY), right is (cosY, -sinY)
          const wx = moveX * cosY + moveZ * sinY;
          const wz = -moveX * sinY + moveZ * cosY;
          const prevPx = px;
          const prevPz = pz;
          const activeDynBoxesNow = houseDynamicEvents
            .filter((ev) => ev.state === 'blocked' || ev.fallProgress >= 0.45)
            .map((ev) => ({ id: ev.id, ...ev.blockerBox }));
          const playerExtraColliders = getHouseSolidObstacleColliders(
            activeMag,
            obstaclesWereActive,
            jumpY >= 0.26,
            activeDynBoxesNow,
          );
          const next = stepHousePosition(
            px,
            pz,
            px + wx * speed * rawDt,
            pz + wz * speed * rawDt,
            0.34,
            effectiveCrouching,
            playerExtraColliders,
          );
          px = next.x;
          pz = next.z;
          const stepDist = Math.hypot(px - prevPx, pz - prevPz);
          if (stepDist > 0.001 && stepDist < 3) {
            const nextDist = distanceTraveled + stepDist;
            splitTimes = recordSplitPoint(
              splitTimes,
              distanceTraveled,
              nextDist,
              Math.max(0, elapsedSec - (prepDone ? quakeStartSec : 0)),
              10,
            );
            distanceTraveled = nextDist;
            if (jumpY <= 0.02) {
              stepAccum += stepDist;
              const stride = effectiveCrouching ? 0.92 : sprinting ? 1.55 : 1.25;
              if (stepAccum >= stride) {
                stepAccum = 0;
                const houseSurface = resolveHouseFootstepSurface(px, pz);
                audio.playFootstep(effectiveCrouching, houseSurface, sprinting);
              }
            }
          }
          pYaw = dampAngleRad(pYaw, Math.atan2(-wx, -wz), 13, rawDt);
        }

        const playerInYard =
          Math.hypot(px - HOUSE_WORLD.assemblyCenter.x, pz - HOUSE_WORLD.assemblyCenter.z) <=
          HOUSE_WORLD.assemblyRadius + 0.5;
        const familyInYard = familyNpcs.filter((n) => n.inYard).length;
        const allFamilySafe = familyInYard >= familyNpcs.length;

        standUpCooldown = Math.max(0, standUpCooldown - rawDt);

        // Jump physics [Space] / touch jump: stand up cleanly first if crouching (matching GameScene)
        const spaceDown = keys.has('Space');
        const jumpEdge = (spaceDown && !prevJumpKeyDown) || (touch.jumpRequested && !prevTouchJump);
        if (jumpEdge) {
          if (prevIsCrouching || isCrouching) {
            isCrouching = false;
            touch.crouching = false;
            prevTouchCrouch = false;
            standUpCooldown = 0.22;
          } else if (!ctrlHeld && standUpCooldown <= 0 && jumpY <= 0.01) {
            jumpVy = 5.2;
          }
        }
        prevJumpKeyDown = spaceDown;
        prevTouchJump = touch.jumpRequested;
        if (touch.jumpRequested) touch.jumpRequested = false;
        prevIsCrouching = effectiveCrouching;
        if (jumpY > 0 || jumpVy > 0) {
          jumpVy -= 15.5 * rawDt;
          jumpY += jumpVy * rawDt;
          if (jumpY <= 0) {
            jumpY = 0;
            jumpVy = 0;
          }
        }
        obstacleHitCooldown = Math.max(0, obstacleHitCooldown - rawDt);
        electricFlash = Math.max(0, electricFlash - rawDt * 2.5);
        damageFlash = Math.max(0, damageFlash - rawDt * 2.2);
        if (activeNpcBubble) {
          activeNpcBubble.ttl -= rawDt;
          if (activeNpcBubble.ttl <= 0) activeNpcBubble = null;
        }
        stumbling = false;

        // Auto-complete prep phase when 2-minute countdown expires
        if (!prepDone && elapsedSec >= HOUSE_PREP_DURATION_SEC) {
          finishPrepPhase(true);
        }

        const phState = evaluateHousePhaseState({
          elapsedSec,
          isAtAssembly: playerInYard,
          allFamilySafe,
          prepDone,
          quakeStartSec,
          targetMagnitude: activeMag,
        });
        const isPrepPhase = phState.phase === 'prep_bag';

        // Edge-triggered E/F/touch interact during prep phase
        const rawInteractDown = keys.has('KeyF') || keys.has('KeyE') || touch.breachDoor;
        const interactTapped = (rawInteractDown && !prevInteractKeyDown) || pendingInteractTap;
        prevInteractKeyDown = rawInteractDown;
        pendingInteractTap = false;

        const isTouchNow = isMobileTouchLayout();

        // Phase announcements
        if (isPrepPhase && !announcedPrep) {
          announcedPrep = true;
          radio.broadcast(
            isTouchNow
              ? 'Waktu 2 menit! Masukkan 6 barang penting ke Tas Siaga dekat pintu.'
              : 'Waktu 2 menit! Masukkan 6 barang penting ke Tas Siaga dekat pintu [E].',
            'info',
            'chime',
            6500,
            'housePrep',
          );
        } else if (phState.phase === 'calm' && !announcedStart) {
          announcedStart = true;
          radio.broadcast(
            isTouchNow
              ? 'Kenali meja makan kokoh. Saat gempa, ketuk Merunduk & tahan Bertahan.'
              : 'Kenali meja makan kokoh. Saat gempa, merunduk [C] & tahan [E].',
            'info',
            'chime',
            5000,
            'houseStart',
          );
        }
        if (phState.phase === 'shaking' && !announcedShaking) {
          announcedShaking = true;
          const magAlert = resolveMagnitudeRadioAlert('house', activeMag);
          radio.setMagnitudeSeverity(magAlert.tier);
          radio.broadcast(
            isTouchNow
              ? `Gempa ${magAlert.label}! Ketuk Merunduk di kolong Meja Makan / Belajar & tahan Bertahan!`
              : `Gempa ${magAlert.label}! Merunduk [C] di kolong Meja Makan / Belajar & tahan [E]!`,
            'danger',
            'danger',
            6000,
            magAlert.messageKey,
          );
          const scaredMember =
            familyNpcs.find((f) => f.def.id === 'anak') ??
            familyNpcs.find((f) => f.def.id === 'nenek') ??
            familyNpcs[0];
          if (scaredMember) emitFamilyBubble(scaredMember, 'shaking', 'high');
        } else if (phState.phase === 'evacuation' && !announcedEvac) {
          announcedEvac = true;
          radio.broadcast(
            'Guncangan mereda! Tutup gas LPG, matikan MCB, ambil Tas Siaga & ajak keluarga!',
            'info',
            'chime',
            7000,
            'houseEvacuation',
          );
          if (!gasClosed) {
            const istri = familyNpcs.find((f) => f.def.id === 'istri') ?? familyNpcs[0];
            if (istri) emitFamilyBubble(istri, 'gas_warning', 'normal');
          }
        } else if (phState.phase === 'aftershock' && !announcedAftershock) {
          announcedAftershock = true;
          radio.broadcast(
            isTouchNow
              ? 'Gempa susulan! Ketuk Merunduk & tahan Bertahan atau segera keluar rumah!'
              : 'Gempa susulan! Lindungi kepala [C+E] atau segera keluar rumah!',
            'danger',
            'danger',
            5500,
            'houseAftershock',
          );
          const elderOrClosest =
            familyNpcs.find((f) => !f.inYard && (f.def.id === 'nenek' || f.def.id === 'kakek')) ??
            familyNpcs.find((f) => !f.inYard) ??
            familyNpcs[0];
          if (elderOrClosest) emitFamilyBubble(elderOrClosest, 'aftershock', 'high');
        }

        const houseAftershockWarning: AftershockWarningInfo | null =
          !isPrepPhase &&
          !playerInYard &&
          phState.aftershockWarningSec !== null &&
          phState.aftershockExpectedMag !== null
            ? {
                active: true,
                secondsLeft: phState.aftershockWarningSec,
                progress: THREE.MathUtils.clamp(1 - phState.aftershockWarningSec / 4.5, 0, 1),
                expectedMagnitude: phState.aftershockExpectedMag,
                source: 'house',
              }
            : null;
        if (houseAftershockWarning) {
          if (!houseWarnWasActive) {
            houseWarnWasActive = true;
            audio.playAftershockEarlyWarning('onset', 0.45);
            houseWarnAudioCooldown = EarthquakeAudioEngine.computeCadenceSec(
              houseAftershockWarning.secondsLeft,
            );
          } else {
            houseWarnAudioCooldown -= rawDt;
            if (houseWarnAudioCooldown <= 0) {
              audio.playAftershockEarlyWarning('pulse', houseAftershockWarning.progress);
              houseWarnAudioCooldown = EarthquakeAudioEngine.computeCadenceSec(
                houseAftershockWarning.secondsLeft,
              );
            }
          }
        } else {
          houseWarnWasActive = false;
          houseWarnAudioCooldown = 0;
        }

        // Prep-phase item pick-up & bag drop-off
        let nearestItemObj: { id: string; dist: number } | null = null;
        nearBagDrop = false;
        if (isPrepPhase) {
          const distBag = Math.hypot(px - TAS_SIAGA_POS.x, pz - TAS_SIAGA_POS.z);
          nearBagDrop = distBag <= 2.25;
          nearestItemObj = findNearestPrepItem();
          nearestPrepItemId = nearestItemObj?.id ?? null;
          if (interactTapped) {
            handlePrepInteract();
            // Refresh immediately after interact
            nearestItemObj = findNearestPrepItem();
            nearestPrepItemId = nearestItemObj?.id ?? null;
          }
          // Keep hand-carry clone visible if GLB finished loading after pickup
          if (carriedItemId && carryHolder.children.length === 0) {
            const loadedHandle = world.itemHandles.get(carriedItemId);
            if (loadedHandle?.handMesh) {
              carryHolder.add(loadedHandle.handMesh);
            }
          }
        } else {
          nearestPrepItemId = null;
          if (shownCarryId !== null) {
            syncCarryVisual(null);
          }
        }

        // Shelter / Drop-Cover-Hold detection (matching GameScene)
        const shelterSpot = isInsideHouseShelter(px, pz);
        const inShelter = Boolean(shelterSpot) && effectiveCrouching;
        const isHoldingOn = inShelter && holdKeyPressed;
        const isProtectingHead = holdKeyPressed && !inShelter && pz < 8.0;
        if (zoneLessonTimer > 0) {
          zoneLessonTimer = Math.max(0, zoneLessonTimer - rawDt);
          if (zoneLessonTimer <= 0) zoneLesson = null;
        }
        if (shelterSpot) {
          triggerZoneLesson('ruang_makan_shelter');
        }
        if (!isPrepPhase && Math.hypot(px - HOUSE_TASKS[0].x, pz - HOUSE_TASKS[0].z) <= 2.6) {
          triggerZoneLesson('dapur_lpg');
        }
        if (!isPrepPhase && Math.hypot(px - HOUSE_TASKS[1].x, pz - HOUSE_TASKS[1].z) <= 2.6) {
          triggerZoneLesson('panel_mcb');
        }
        if (pz >= 8.0) {
          triggerZoneLesson('halaman_aman');
        }

        if (phState.phase === 'shaking' || phState.phase === 'aftershock') {
          if (isHoldingOn) {
            shelterHoldSec += rawDt;
            if (shelterHoldSec >= 1.2) {
              dropCoverHeld = true;
              if (phState.phase === 'aftershock') aftershockProtected = true;
            }
            focus = Math.min(100, focus + rawDt * 9);
          } else if (pz < 5.6) {
            if (phState.phase === 'aftershock' && (inShelter || isProtectingHead)) {
              aftershockProtected = true;
            }
            // Focus drains under intense shaking when exposed indoors
            const drainScale = activeMag >= 9.0 ? 8.5 : activeMag >= 8.0 ? 6.5 : 4.5;
            const drainRate = isProtectingHead ? drainScale * 0.45 : drainScale;
            focus = Math.max(8, focus - rawDt * drainRate);
            // Exposure damage scales with chosen magnitude, halved while shielding head
            const rawMagDmg = activeMag >= 9.0 ? 9 : activeMag >= 8.0 ? 7 : activeMag >= 7.0 ? 6 : 4;
            const magDmg = isProtectingHead ? Math.max(2, Math.round(rawMagDmg * 0.5)) : rawMagDmg;
            aftershockDamageAccum += rawDt;
            if (aftershockDamageAccum >= 1.6) {
              aftershockDamageAccum = 0;
              health = Math.max(25, health - magDmg);
            }
          } else {
            focus = Math.min(100, focus + rawDt * 12);
          }
        } else {
          // Recover focus calmly outside shaking (slower when thick indoor smoke lingers)
          const smokePenalty = smokeLevel * 5;
          focus = Math.min(100, Math.max(8, focus + rawDt * (9 - smokePenalty)));
        }
        if (focus < minFocus) minFocus = focus;

        // Post-prep mitigation tasks (LPG, MCB, Grab packed Tas Siaga)
        const holdingInteract = rawInteractDown;
        let nearestTask: (typeof HOUSE_TASKS)[number] | null = null;
        if (!isPrepPhase) {
          let nearestTaskDist = 1.95;
          for (const t of HOUSE_TASKS) {
            const alreadyDone =
              (t.id === 'gas_valve' && gasClosed) ||
              (t.id === 'mcb_panel' && mcbTripped) ||
              (t.id === 'tas_siaga' && bagPicked);
            if (alreadyDone) continue;
            const d = Math.hypot(px - t.x, pz - t.z);
            if (d < nearestTaskDist) {
              nearestTaskDist = d;
              nearestTask = t;
            }
          }

          if (nearestTask && holdingInteract) {
            if (activeTaskId !== nearestTask.id) {
              activeTaskId = nearestTask.id;
              taskProgress = 0;
            }
            const holdScale = getHouseTaskHoldScale(activeMag);
            taskProgress += rawDt / (nearestTask.holdDurationSec * holdScale);
            if (taskProgress >= 1) {
              taskProgress = 0;
              activeTaskId = null;
              if (nearestTask.id === 'gas_valve') {
                gasClosed = true;
                audio.playValveTurn();
                radio.broadcast(
                  'Regulator LPG ditutup.',
                  'safe',
                  'chime',
                  4800,
                  'houseGasClosed',
                );
                openHouseQuiz('house_quiz_lpg');
              } else if (nearestTask.id === 'mcb_panel') {
                mcbTripped = true;
                audio.playBreakerClunk();
                radio.broadcast(
                  'Panel MCB dimatikan. Arus listrik terputus.',
                  'safe',
                  'chime',
                  4800,
                  'houseMcbOff',
                );
              } else if (nearestTask.id === 'tas_siaga') {
                bagPicked = true;
                audio.playNpcRescueChime();
                if (bagEval.hasFirstAid) {
                  health = Math.min(100, health + 20);
                }
                radio.broadcast(
                  bagEval.hasFirstAid
                    ? `Tas Siaga diambil (${bagEval.essentialCount}/6 barang penting) · +20 HP P3K!`
                    : `Tas Siaga diambil (${bagEval.essentialCount}/6 barang penting).`,
                  'safe',
                  'chime',
                  5000,
                  'houseBagPicked',
                );
                openHouseQuiz('house_quiz_tas');
              }
            }
          } else if (!holdingInteract) {
            taskProgress = Math.max(0, taskProgress - rawDt * 2.2);
            if (taskProgress === 0) activeTaskId = null;
          }
        } else {
          taskProgress = 0;
          activeTaskId = null;
        }

        // Post-quake obstacles, Stove Fire/APAR, Smoke & Medkits
        const obstaclesActive =
          !isPrepPhase &&
          (phState.phase === 'shaking' ||
            phState.phase === 'evacuation' ||
            phState.phase === 'aftershock');
        activeObstacleCue =
          phState.phase === 'shaking' && !isCrouching ? 'crouch' : null;
        let nearExtraPrompt: {
          id: string;
          label: string;
          progress: number;
          eligible: boolean;
          blockedMessage: string | null;
          actionPose: 'pickup_low' | 'spray_apar' | 'use_medkit';
        } | null = null;

        if (obstaclesActive) {
          // Check proximity cues & damage for indoor post-quake obstacles (scaled by magnitude)
          for (const obs of HOUSE_OBSTACLES) {
            if (activeMag < obs.minMagnitude) continue;
            if (obs.clearedByMcb && mcbTripped) continue;
            const dx = Math.abs(px - obs.x);
            const dz = Math.abs(pz - obs.z);
            const inside = dx <= obs.w * 0.5 + 0.25 && dz <= obs.d * 0.5 + 0.25;
            const near = dx <= obs.w * 0.5 + 1.35 && dz <= obs.d * 0.5 + 1.35;
            if (near && !activeObstacleCue) activeObstacleCue = obs.kind;
            if (inside && obstacleHitCooldown <= 0) {
              if (obs.kind === 'jump' && jumpY < 0.28) {
                obstacleHitCooldown = 1.4;
                stumbling = true;
                damageFlash = 0.55;
                health = Math.max(15, health - 4);
                const mp = projectWorldToMapNorm('house', px, pz);
                const hmResJ = recordRouteMistakeWithTrail(routeMistakes, routePoints, {
                  id: `hm_${Math.round(elapsedSec * 10)}_j`,
                  t: Math.max(0, elapsedSec - quakeStartSec),
                  normX: mp.normX,
                  normY: mp.normY,
                  floorLabel: 'Dalam Rumah',
                  kind: 'obstacle',
                  title: `Tersandung ${obs.label.replace(/\s*\([^)]+\)/g, '')}`,
                  tip: 'Lompati atau hindari rintangan rendah saat evakuasi.',
                  severity: 'medium',
                });
                routeMistakes = hmResJ.mistakes;
                routePoints = hmResJ.points;
                audio.playDebrisImpact(0.65);
                radio.broadcast(
                  isTouchNow
                    ? `Hati-hati ${obs.label.replace(/\s*\([^)]+\)/g, '')}! Ketuk tombol Lompat untuk melewati.`
                    : `Hati-hati ${obs.label}! Tekan [Space] untuk melompat.`,
                  'danger',
                  'squelch',
                  3200,
                  'houseObsJump',
                );
              } else if (obs.kind === 'crouch' && !effectiveCrouching) {
                obstacleHitCooldown = 1.5;
                electricFlash = 0.85;
                damageFlash = 0.65;
                health = Math.max(15, health - 7);
                const mp = projectWorldToMapNorm('house', px, pz);
                const hmResC = recordRouteMistakeWithTrail(routeMistakes, routePoints, {
                  id: `hm_${Math.round(elapsedSec * 10)}_c`,
                  t: Math.max(0, elapsedSec - quakeStartSec),
                  normX: mp.normX,
                  normY: mp.normY,
                  floorLabel: 'Dalam Rumah',
                  kind: 'hazard',
                  title: 'Terkena kabel listrik menjuntai',
                  tip: 'Merunduk di bawah kabel atau matikan panel MCB terlebih dahulu.',
                  severity: 'high',
                });
                routeMistakes = hmResC.mistakes;
                routePoints = hmResC.points;
                audio.playElectricZap(0);
                radio.broadcast(
                  isTouchNow
                    ? 'Terkena kabel listrik menjuntai! Ketuk Merunduk atau matikan MCB.'
                    : 'Terkena kabel listrik menjuntai! Merunduk [C] atau matikan MCB.',
                  'danger',
                  'danger',
                  3400,
                  'houseObsCrouch',
                );
              } else if (obs.kind === 'danger' && jumpY < 0.22) {
                obstacleHitCooldown = 1.35;
                damageFlash = isProtectingHead ? 0.24 : 0.45;
                health = Math.max(15, health - (isProtectingHead ? 2 : 3));
                const mp = projectWorldToMapNorm('house', px, pz);
                const hmResD = recordRouteMistakeWithTrail(routeMistakes, routePoints, {
                  id: `hm_${Math.round(elapsedSec * 10)}_d`,
                  t: Math.max(0, elapsedSec - quakeStartSec),
                  normX: mp.normX,
                  normY: mp.normY,
                  floorLabel: 'Dalam Rumah',
                  kind: 'damage',
                  title: `Terkena ${obs.label.replace(/\s*\([^)]+\)/g, '')}`,
                  tip: 'Ambil sisi aman atau lindungi kepala saat melewati reruntuhan.',
                  severity: isProtectingHead ? 'medium' : 'high',
                });
                routeMistakes = hmResD.mistakes;
                routePoints = hmResD.points;
                audio.playGlassCrunch();
                radio.broadcast(
                  isTouchNow
                    ? `Awas ${obs.label.replace(/\s*\([^)]+\)/g, '')}! Hindari atau lompati rintangan.`
                    : `Awas ${obs.label}! Hindari atau lompati [Space].`,
                  'danger',
                  'squelch',
                  2800,
                  'houseObsDanger',
                );
              }
            }
          }

          // APAR pickup & kitchen stove fire extinguishing
          if (!hasExtinguisher && !stoveFireOut) {
            const dApar = Math.hypot(px - HOUSE_EXTINGUISHER_POS.x, pz - HOUSE_EXTINGUISHER_POS.z);
            if (dApar <= 1.85) {
              nearExtraPrompt = {
                id: 'house_apar',
                label: isTouchNow ? 'Ambil APAR' : 'Ambil APAR [E]',
                progress: 0,
                eligible: true,
                blockedMessage: null,
                actionPose: 'pickup_low',
              };
              if (interactTapped) {
                hasExtinguisher = true;
                audio.playNpcRescueChime();
                radio.broadcast(
                  isTouchNow
                    ? 'APAR diambil! Semprotkan ke api kecil di kompor dapur lewat tombol Aksi.'
                    : 'APAR diambil! Semprotkan ke api kecil di kompor dapur [E].',
                  'info',
                  'chime',
                  4200,
                  'houseAparPicked',
                );
              }
            }
          } else if (hasExtinguisher && !stoveFireOut) {
            const dFire = Math.hypot(px - HOUSE_STOVE_FIRE_POS.x, pz - HOUSE_STOVE_FIRE_POS.z);
            if (dFire <= 2.35) {
              nearExtraPrompt = {
                id: 'house_fire',
                label: isTouchNow ? 'Padamkan Api Kompor' : 'Padamkan Api Kompor [E]',
                progress: 0,
                eligible: true,
                blockedMessage: null,
                actionPose: 'spray_apar',
              };
              if (interactTapped) {
                stoveFireOut = true;
                audio.playExtinguisherSpray();
                radio.broadcast(
                  'Api kompor padam. Segera tutup regulator LPG.',
                  'safe',
                  'chime',
                  4500,
                  'houseStoveFireOut',
                );
              }
            }
          }

          // Cascading smoke haze (kitchen fire/gas leak) + short-circuit sparks near live MCB
          const indoor = pz < 5.5;
          const activeSmokeIds = new Set<string>();
          if (!stoveFireOut || !gasClosed) activeSmokeIds.add('kitchen_smoke');
          houseSmoke.update(activeSmokeIds, visualTimeSec, rawDt);

          const activeArcIds = new Set<string>();
          if (!mcbTripped && activeMag >= 7.4) {
            activeArcIds.add('house_mcb_arc');
            if (activeMag >= 8.2) activeArcIds.add('house_wire_arc');
          }
          houseArcs.update(activeArcIds, visualTimeSec);

          const cascExp = evaluateCascadingExposure({
            playerX: px,
            playerZ: pz,
            isCrouching: effectiveCrouching,
            timeSec: visualTimeSec,
            smokeZones: activeSmokeIds.size
              ? [{ id: 'kitchen_smoke', x: HOUSE_STOVE_FIRE_POS.x, z: HOUSE_STOVE_FIRE_POS.z + 0.5, radius: 6.2, maxDensity: !stoveFireOut ? 0.58 : 0.28 }]
              : [],
            shortCircuits: activeArcIds.size
              ? [{ id: 'house_mcb_arc', x: -2.65, z: 4.45, radius: 2.3 }]
              : [],
          });

          // Occasional spatial zap crackle when near live sparking MCB panel
          houseArcZapCooldown = Math.max(0, houseArcZapCooldown - rawDt);
          if (cascExp.nearShortCircuit && !mcbTripped && houseArcZapCooldown <= 0) {
            houseArcZapCooldown = 2.6 + Math.random() * 1.4;
            audio.playElectricZap(0);
          }

          const baseIndoorSmoke = !indoor
            ? 0
            : (!stoveFireOut ? 0.36 : 0) + (!gasClosed ? 0.16 : 0);
          const targetSmoke = Math.max(baseIndoorSmoke, indoor ? cascExp.smokeDensity : 0);
          const adjustedSmoke = effectiveCrouching ? targetSmoke * 0.42 : targetSmoke;
          smokeLevel += (adjustedSmoke - smokeLevel) * Math.min(1, rawDt * 2.6);
        } else {
          houseSmoke.update(new Set(), visualTimeSec, rawDt);
          houseArcs.update(new Set(), visualTimeSec);
          smokeLevel = Math.max(0, smokeLevel - rawDt * 2.0);
        }

        // Medkit pickups (post-prep)
        if (!isPrepPhase) {
          for (const mk of HOUSE_MEDKITS) {
            if (usedMedkitIds.has(mk.id) || activeMag < mk.minMagnitude) continue;
            const dMed = Math.hypot(px - mk.x, pz - mk.z);
            if (dMed <= 1.75 && !nearExtraPrompt && !nearestTask) {
              nearExtraPrompt = {
                id: mk.id,
                label: isTouchNow ? `Pakai ${mk.label} (+25 HP)` : `Pakai ${mk.label} (+25 HP) [E]`,
                progress: 0,
                eligible: true,
                blockedMessage: null,
                actionPose: 'use_medkit',
              };
              if (interactTapped) {
                usedMedkitIds.add(mk.id);
                health = Math.min(100, health + 25);
                medkitHealedAt = Date.now();
                actionPulsePose = 'use_medkit';
                actionPulseDur = 1.05;
                actionPulseTimer = 1.05;
                let nearestRelievedFam: FamilyNpcEntity | null = null;
                let nearestRelievedDist = 10.5;
                for (const fam of familyNpcs) {
                  const dFam = Math.hypot(px - fam.x, pz - fam.z);
                  if (fam.joined || dFam <= 10.5) {
                    const prevP = npcPanicLevels.get(fam.def.id);
                    if (prevP !== undefined) {
                      npcPanicLevels.set(fam.def.id, applyPlayerCalmAction(prevP));
                    }
                  }
                  if (fam.joined && !fam.inYard && dFam < nearestRelievedDist) {
                    nearestRelievedDist = dFam;
                    nearestRelievedFam = fam;
                  }
                }
                const medPan = nearestRelievedFam
                  ? computeSpatialAudioPan(px, pz, camYaw, nearestRelievedFam.x, nearestRelievedFam.z)
                  : 0;
                audio.playMedkitReliefChime(medPan);
                if (nearestRelievedFam) {
                  const reliefLine = pickMedkitReliefLine(npcCalmSeed++);
                  lastBubbleGlobalSec = elapsedSec;
                  lastBubbleByNpc.set(nearestRelievedFam.def.id, elapsedSec);
                  activeNpcBubble = {
                    npcId: nearestRelievedFam.def.id,
                    speaker: nearestRelievedFam.def.name,
                    roleLabel: nearestRelievedFam.def.roleLabel,
                    emotion: reliefLine.emotion,
                    text: reliefLine.text,
                    ttl: 3.6,
                  };
                  playNpcDialogCueMp3('relieved', {
                    muted: mutedRef.current,
                    pan: medPan,
                  });
                }
                radio.broadcast(
                  `${mk.label} digunakan! Kesehatan pulih +25 HP.`,
                  'safe',
                  'chime',
                  3200,
                  'houseMedkitUsed',
                );
              }
            }
          }
        }

        obstaclesWereActive = obstaclesActive;

        // Step progressive structural cracks, dust motes, and dynamic ceiling-beam collapse
        if (phState.quakeIntensity > 0.05) {
          houseQuakeStress = Math.min(1, houseQuakeStress + phState.quakeIntensity * rawDt * 0.14);
        }
        houseCracks.update(houseQuakeStress, rawDt);
        houseDust.updateAmbient(
          px,
          0,
          pz,
          3.1,
          phState.quakeIntensity > 0.05 ? phState.quakeIntensity : obstaclesActive ? 0.14 : 0,
          rawDt,
        );

        const housePhaseReadyForCollapse =
          phState.phase === 'evacuation' || phState.phase === 'aftershock';
        const activeDynBoxesFrame: Array<{
          id: string;
          minX: number;
          maxX: number;
          minZ: number;
          maxZ: number;
        }> = [];
        for (const item of houseDynVisuals) {
          const stepRes = stepDynamicCollapseEvent(
            item.ev,
            px,
            pz,
            housePhaseReadyForCollapse,
            rawDt,
          );
          if (stepRes.justTriggered) {
            item.vis.fallingGroup.visible = true;
            item.vis.detourGroup.visible = true;
            audio.playDebrisImpact(0.9);
            houseDust.triggerBurst(item.cx, 0.4, item.cz, 1.9);
            radio.broadcast(
              `${item.ev.hazardLabel ?? 'Balok atap runtuh'}! Ikuti ${item.ev.detourLabel}.`,
              'danger',
              'danger',
              4200,
              'houseAftershock',
            );
          }
          if (stepRes.justLanded) {
            houseDust.triggerBurst(item.cx, 0.25, item.cz, 2.3);
            audio.playDebrisImpact(0.85);
          }
          if (item.ev.state !== 'armed') {
            item.vis.fallingGroup.visible = true;
            item.vis.detourGroup.visible = true;
            item.vis.fallingGroup.position.y = (1 - item.ev.fallProgress) * 2.55;
            item.vis.detourGroup.position.y = 0.02 + Math.sin(visualTimeSec * 4.5) * 0.015;
            if (
              Math.hypot(px - item.ev.detourWaypoint.x, pz - item.ev.detourWaypoint.z) <= 1.25 &&
              !bypassedHouseDetours.has(item.ev.id)
            ) {
              bypassedHouseDetours.add(item.ev.id);
              const dp = projectWorldToMapNorm('house', px, pz);
              routePoints = recordRoutePoint(routePoints, {
                t: Math.max(0, elapsedSec - quakeStartSec),
                normX: dp.normX,
                normY: dp.normY,
                kind: 'detour',
                label: item.ev.detourLabel,
              });
            }
          }
          if (stepRes.isSolid) {
            activeDynBoxesFrame.push({ id: item.ev.id, ...item.ev.blockerBox });
          }
        }
        // Record downsampled route breadcrumbs for post-run replay
        if (!isPrepPhase && !finishHandledRef.current) {
          const rp = projectWorldToMapNorm('house', px, pz);
          routePoints = recordRoutePoint(routePoints, {
            t: Math.max(0, elapsedSec - quakeStartSec),
            normX: rp.normX,
            normY: rp.normY,
            kind: routePoints.length === 0 ? 'start' : isHoldingOn ? 'shelter' : 'move',
          });
        }

        const npcSolidColliders = getHouseSolidObstacleColliders(
          activeMag,
          obstaclesActive,
          false,
          activeDynBoxesFrame,
        );
        const playerSolidCollidersFrame = getHouseSolidObstacleColliders(
          activeMag,
          obstaclesActive,
          jumpY >= 0.26,
          activeDynBoxesFrame,
        );
        // Ensure player is never trapped inside a newly fallen beam
        const playerReclampInit = resolveHouseCollision(
          px,
          pz,
          0.34,
          effectiveCrouching,
          playerSolidCollidersFrame,
        );
        px = playerReclampInit.x;
        pz = playerReclampInit.z;

        // Update 4 Family NPCs (recruit radius boosted by whistle!)
        const recruitRadius = bagPicked && bagEval.hasWhistle ? 4.8 : 2.3;
        for (let famIdx = 0; famIdx < familyNpcs.length; famIdx++) {
          const f = familyNpcs[famIdx];
          if (!f.joined && !isPrepPhase) {
            const dPlayer = Math.hypot(px - f.x, pz - f.z);
            if (dPlayer <= recruitRadius && (phState.phase !== 'calm' || holdingInteract)) {
              f.joined = true;
              f.marker.material = markerMatJoined;
              npcPanicLevels.set(
                f.def.id,
                applyPlayerCalmAction(npcPanicLevels.get(f.def.id) ?? 68),
              );
              actionPulsePose = 'help_npc';
              actionPulseDur = 0.95;
              actionPulseTimer = 0.95;
              audio.playNpcRescueChime();
              emitFamilyBubble(f, 'joined', 'high');
              radio.broadcast(
                `${f.def.name} bergabung! Tuntun menuju Halaman Terbuka.`,
                'safe',
                'squelch',
                4200,
                'houseFamilyJoined',
              );
              if (f.def.id === 'kakek' || f.def.id === 'nenek') {
                openHouseQuiz('house_quiz_elderly');
              }
            }
          } else if (f.joined && !f.inYard) {
            let wp = getFamilyRouteWaypoint(f.def, f.waypointStage);
            let usingDetour = false;
            // Steer cleanly around fallen roof beam only when the NPC's route segment actually crosses it
            const liveDyn = houseDynamicEvents[0];
            if (liveDyn && (liveDyn.state === 'blocked' || liveDyn.fallProgress >= 0.45)) {
              const bb = liveDyn.blockerBox;
              if (f.z < bb.minZ + 0.2 && wp.z > bb.maxZ - 0.2) {
                const midZ = (bb.minZ + bb.maxZ) * 0.5;
                const t = Math.max(0, Math.min(1, (midZ - f.z) / Math.max(0.01, wp.z - f.z)));
                const ix = f.x + (wp.x - f.x) * t;
                if (ix > bb.minX - 0.38 && ix < bb.maxX + 0.38) {
                  wp = {
                    x: liveDyn.detourWaypoint.x,
                    z: f.z < bb.minZ - 0.15 ? bb.minZ - 0.25 : liveDyn.detourWaypoint.z,
                  };
                  usingDetour = true;
                }
              }
            }
            const dx = wp.x - f.x;
            const dz = wp.z - f.z;
            const dist = Math.hypot(dx, dz);
            const advanceThreshold = f.waypointStage < 4 ? 0.85 : 0.42;
            if (!usingDetour && dist < advanceThreshold) {
              if (f.waypointStage < 4) {
                f.waypointStage += 1;
              } else {
                f.inYard = true;
                f.yaw = f.assemblyFaceYaw;
                f.movedDist = 0;
                f.targetSpeed = 0;
                f.marker.visible = false;
                emitFamilyBubble(f, 'reached_yard', 'normal');
              }
            } else if (dist > 0.05) {
              const decel = f.waypointStage === 4 ? computeArrivalDecelFactor(dist, 2.0, 0.36) : 1;
              const desiredSpd = 2.95 * f.def.speedMul * Math.max(0.32, decel);
              const step = desiredSpd * rawDt;
              const steered = steerHouseNpcStep(
                f.x,
                f.z,
                wp.x,
                wp.z,
                step,
                0.3,
                npcSolidColliders,
                f.steerBias ?? (famIdx % 2 === 0 ? 1 : -1),
              );
              f.x = steered.x;
              f.z = steered.z;
              f.steerBias = steered.steerBias;
              f.movedDist = steered.movedDist;
              f.targetSpeed = desiredSpd;
              if (steered.movedDist > 0.002) {
                f.yaw = dampAngleRad(f.yaw, Math.atan2(-steered.steerX, -steered.steerZ), 11, rawDt);
              }
              if (steered.movedDist < step * 0.25) {
                f.stuckTimer = (f.stuckTimer ?? 0) + rawDt;
                if (f.stuckTimer > 0.65) {
                  f.steerBias = (f.steerBias ?? 1) === 1 ? -1 : 1;
                }
                if (f.stuckTimer > 1.8 && !usingDetour && f.waypointStage < 3) {
                  f.waypointStage += 1;
                  f.stuckTimer = 0;
                }
              } else {
                f.stuckTimer = Math.max(0, (f.stuckTimer ?? 0) - rawDt * 1.5);
              }
            }
          } else {
            f.movedDist = 0;
            f.targetSpeed = 0;
            if (f.inYard) {
              f.yaw = dampAngleRad(f.yaw, f.assemblyFaceYaw, 4.5, rawDt);
            }
          }
        }

        // Solid body-to-body separation between Player and all 4 Family NPCs, then swept re-clamp against thin 0.24m walls
        const houseActors = [
          { x: px, z: pz, radius: 0.34, immovable: false },
          ...familyNpcs.map((f) => ({ x: f.x, z: f.z, radius: 0.3, immovable: false })),
        ];
        resolveActorSeparation(houseActors);
        const clampedPlayerPostSep = stepHousePosition(
          px,
          pz,
          houseActors[0].x,
          houseActors[0].z,
          0.34,
          effectiveCrouching,
          playerSolidCollidersFrame,
        );
        px = clampedPlayerPostSep.x;
        pz = clampedPlayerPostSep.z;

        for (let famIdx = 0; famIdx < familyNpcs.length; famIdx++) {
          const f = familyNpcs[famIdx];
          const clampedNpc = stepHousePosition(
            f.x,
            f.z,
            houseActors[famIdx + 1].x,
            houseActors[famIdx + 1].z,
            0.3,
            false,
            npcSolidColliders,
          );
          f.x = clampedNpc.x;
          f.z = clampedNpc.z;
          f.marker.visible = !isPrepPhase && !f.inYard;
          f.marker.rotation.y = visualTimeSec * 2.2;
          const famDist = Math.hypot(f.x - px, f.z - pz);
          let famPanicVal = npcPanicLevels.get(f.def.id) ?? 42;
          if (!isPrepPhase) {
            const famRole =
              f.def.id === 'anak'
                ? 'panicked'
                : f.def.id === 'kakek' || f.def.id === 'nenek'
                  ? 'senior'
                  : 'support';
            const curFamPanic = npcPanicLevels.get(f.def.id) ?? (famRole === 'panicked' ? 72 : 42);
            famPanicVal = computeNpcPanicStep({
              current: curFamPanic,
              role: famRole,
              quakeIntensity: phState.quakeIntensity,
              aftershockActive: phState.phase === 'aftershock',
              inSafeZone: f.inYard,
              nearHazard: !gasClosed || (!stoveFireOut && obstaclesActive),
              playerDist: famDist,
              isRescued: f.joined,
              dt: rawDt,
            });
            npcPanicLevels.set(f.def.id, famPanicVal);
          }
          const famMotion = stepNpcVisualMotion(f.visState, {
            rawX: f.x,
            rawY: 0,
            rawZ: f.z,
            rawYaw: f.yaw,
            dt: rawDt,
            moved: f.joined && !f.inYard && (f.movedDist ?? 0) > 0.002,
            actualMovedDist: f.movedDist ?? 0,
            targetSpeed: f.targetSpeed ?? 0,
            panicLevel: famPanicVal,
            isEvacuating: f.joined && !f.inYard,
            isInjured: false,
            inSafeZone: f.inYard,
            posLambda: 14.5,
            yawLambda: 11.5,
          });
          f.visState = famMotion.state;
          f.rig.root.position.set(famMotion.state.x, 0, famMotion.state.z);
          f.rig.root.rotation.y = famMotion.state.yaw;

          const skipFarIdleFam = isMobile && !f.joined && famDist > 6.5 && frameCount % 2 !== famIdx % 2;
          if (!skipFarIdleFam) {
            f.rig.update({
              dt: isMobile && !f.joined && famDist > 6.5 ? rawDt * 2 : rawDt,
              speed: famMotion.state.speed,
              isMoving: famMotion.isMoving,
              stumbling: false,
              isCrouching: !f.joined && phState.phase === 'shaking',
              inShelter: false,
              isHoldingOn: false,
              isProtectingHead:
                (!f.joined && phState.phase === 'shaking') ||
                (!f.inYard && famPanicVal >= 68),
              isPushingDoor: false,
              breachPulse: 0,
              shakeIntensity: phState.quakeIntensity,
              urgency: famMotion.urgency,
              turnRate: famMotion.turnRate,
            });
          }
        }

        // Update player rig & world visuals
        playerRig.root.position.set(px, jumpY, pz);
        playerRig.root.rotation.y = pYaw;
        if (activeTaskId) {
          actionPulseTimer = 0;
        } else if (actionPulseTimer > 0) {
          actionPulseTimer = Math.max(0, actionPulseTimer - rawDt);
        }
        const houseActionActive =
          Boolean(activeTaskId) ||
          (actionPulseTimer > 0 && !effectiveCrouching && !isHoldingOn && jumpY <= 0.08);
        const housePulseProgress =
          !activeTaskId && actionPulseTimer > 0 && actionPulseDur > 0
            ? Math.max(0, Math.min(1, 1 - actionPulseTimer / actionPulseDur))
            : undefined;
        playerRig.update({
          dt: rawDt,
          speed: isMoving ? speed : 0,
          isMoving,
          isAirborne: jumpY > 0.08,
          jumpPhase: jumpY > 0.08 ? THREE.MathUtils.clamp(0.5 - (jumpVy / 5.2) * 0.5, 0, 1) : undefined,
          stumbling: stumbling || (phState.quakeIntensity > 0.35 && !effectiveCrouching && !isHoldingOn),
          isEscorting: familyNpcs.some((f) => f.joined && !f.inYard),
          isCrouching: effectiveCrouching,
          inShelter,
          isHoldingOn,
          isProtectingHead,
          isPushingDoor: houseActionActive,
          actionPose:
            activeTaskId === 'gas_valve'
              ? 'turn_valve'
              : activeTaskId === 'mcb_panel'
                ? 'flip_switch'
                : activeTaskId === 'tas_siaga'
                  ? 'pickup_low'
                  : actionPulseTimer > 0
                    ? actionPulsePose
                    : undefined,
          actionProgress: activeTaskId ? taskProgress : housePulseProgress,
          breachPulse: activeTaskId ? taskProgress : visualTimeSec * 2.1,
          shakeIntensity: phState.quakeIntensity,
        });

        world.updateVisuals({
          timeSec: visualTimeSec,
          quakeIntensity: phState.quakeIntensity,
          gasClosed,
          mcbTripped,
          bagPicked,
          lighting: lightingModeRef.current,
          isPrepPhase,
          obstaclesActive,
          stoveFireOut,
          hasExtinguisher,
          usedMedkitIds,
          activeMagnitude: activeMag,
          packedItemIds: packedIdSet,
          carriedItemId,
          nearestItemId: nearestPrepItemId,
          nearBagDrop,
        });

        // Flashlight beam
        houseCrouchCamBlend = dampScalarExp(
          houseCrouchCamBlend,
          effectiveCrouching ? 1 : 0,
          effectiveCrouching ? 6.8 : 5.4,
          rawDt,
        );
        const needsLight = isNight || mcbTripped;
        flashlight.intensity = needsLight
          ? bagPicked && bagEval.hasFlashlight
            ? 3.8
            : 1.75
          : 0;
        flashlight.distance = bagPicked && bagEval.hasFlashlight ? 19 : 12;
        flashlight.position.set(px, THREE.MathUtils.lerp(1.45, 0.85, houseCrouchCamBlend), pz);
        flashlightTarget.position.set(
          px - Math.sin(camYaw) * 6,
          0.6,
          pz - Math.cos(camYaw) * 6,
        );

        // Sky & ambient sync (reuse Color instances — zero GC per frame)
        scene.background = isNight ? skyNightColor : skyDayColor;
        hemi.intensity = isNight ? (mcbTripped ? 0.22 : 0.42) : 0.92;
        sun.intensity = isNight ? 0.38 : 1.75;
        fillRimLight.intensity = isNight ? (mcbTripped ? 0.14 : 0.22) : 0.36;

        // Seismograph feed
        const houseWarnTremor = houseAftershockWarning
          ? 0.08 + 0.08 * houseAftershockWarning.progress
          : 0;
        seismographValueRef.current =
          phState.quakeIntensity > 0.02
            ? sampleSeismicNoise(visualTimeSec, phState.quakeIntensity).seismographSignal
            : houseAftershockWarning
              ? sampleSeismicNoise(visualTimeSec, houseWarnTremor).seismographSignal
              : sampleSeismicNoise(visualTimeSec, 0.04).seismographSignal * 0.15;

        // Earthquake audio rumble & ambient structural cracks (parity with Mode Gempa Kuat)
        const housePowerState: 'on' | 'flicker' | 'emergency' = mcbTripped
          ? 'emergency'
          : phState.quakeIntensity > 0.35
            ? 'flicker'
            : 'on';
        const houseAudioIntensity = isPrepPhase
          ? 0
          : Math.max(phState.quakeIntensity, houseWarnTremor * 0.65);
        audio.update(
          rawDt,
          houseAudioIntensity,
          housePowerState,
          health,
          !isPrepPhase,
          isPrepPhase ? 0 : phState.magnitude,
          'house',
        );
        if (!isPrepPhase && phState.quakeIntensity > 0.3) {
          crackAccum += rawDt;
          if (crackAccum >= 3.2) {
            crackAccum = 0;
            audio.playConcreteCrack(
              Math.min(1.2, 0.5 + phState.quakeIntensity * 0.7),
              (Math.random() - 0.5) * 1.1,
            );
          }
        } else {
          crackAccum = 0;
        }

        // Check completion
        if (prepDone && playerInYard && familyNpcs.filter((n) => n.inYard).length >= familyNpcs.length && !finishHandledRef.current) {
          finishHandledRef.current = true;
          audio.playOutcomeSting(true);
          radio.broadcast(
            'Seluruh keluarga selamat di halaman terbuka!',
            'safe',
            'chime',
            5500,
            'houseAssemblyReached',
          );
          const scored = computeHouseScore({
            completed: true,
            healthLeft: Math.round(health),
            dropCoverHeld,
            gasClosed,
            mcbTripped,
            bagPicked,
            bagEval: liveBagEval,
            familySaved: familyNpcs.length,
            familyTotal: familyNpcs.length,
            quizCorrect: quizStatsRef.current.correct,
            quizTotal: quizStatsRef.current.total,
            elapsedSec: Math.max(0, elapsedSec - quakeStartSec),
          });
          onFinishRunRef.current({
            completed: true,
            elapsedSec: Math.round(Math.max(0, elapsedSec - quakeStartSec)),
            peakMagnitude: activeMag,
            healthLeft: Math.round(health),
            dropCoverHeld,
            gasClosed,
            mcbTripped,
            bagPicked,
            bagItemIds: [...packedIds],
            bagEssentialCount: liveBagEval.essentialCount,
            bagReadinessScore: liveBagEval.readinessScore,
            familySaved: familyNpcs.length,
            familyTotal: familyNpcs.length,
            quizCorrect: quizStatsRef.current.correct,
            quizTotal: quizStatsRef.current.total,
            minFocus: Math.round(minFocus),
            finalFocus: Math.round(focus),
            aftershockProtected,
            stoveFireOut,
            medkitsUsed: usedMedkitIds.size,
            distanceTraveled: Math.round(distanceTraveled),
            splitTimes,
            routeReplay: (() => {
              const fin = projectWorldToMapNorm('house', px, pz);
              const simDur = Math.max(1, Math.round(Math.max(0, elapsedSec - quakeStartSec)));
              const finalPts = recordRoutePoint(routePoints, {
                t: simDur,
                normX: fin.normX,
                normY: fin.normY,
                kind: 'finish',
              });
              const detours: RouteDetourSummary[] = houseDynVisuals.map((item) => {
                const bn = projectWorldToMapNorm('house', item.cx, item.cz);
                const dn = projectWorldToMapNorm('house', item.ev.detourWaypoint.x, item.ev.detourWaypoint.z);
                return {
                  id: item.ev.id,
                  label: item.ev.hazardLabel ?? item.ev.detourLabel,
                  normX: bn.normX,
                  normY: bn.normY,
                  detourNormX: dn.normX,
                  detourNormY: dn.normY,
                  floorLabel: 'Dalam Rumah',
                  triggered: item.ev.state !== 'armed',
                  bypassedCleanly: bypassedHouseDetours.has(item.ev.id),
                };
              });
              return {
                mode: 'house',
                durationSec: simDur,
                points: finalPts,
                mistakes: routeMistakes,
                detours,
              };
            })(),
            ...scored,
          });
        }

        // Colorblind-safe NPC marker tint sync
        const pendingHex = colorblindModeRef.current ? 0xe69f00 : 0xf59e0b;
        const joinedHex = colorblindModeRef.current ? 0x56b4e9 : 0x22c55e;
        if (markerMatPending.color.getHex() !== pendingHex) {
          markerMatPending.color.setHex(pendingHex);
          markerMatPending.emissive.setHex(pendingHex);
        }
        if (markerMatJoined.color.getHex() !== joinedHex) {
          markerMatJoined.color.setHex(joinedHex);
          markerMatJoined.emissive.setHex(joinedHex);
        }

        const focusBlur = focus < 40 ? THREE.MathUtils.clamp((40 - focus) / 40, 0, 1) : 0;
        const panicRoll = focusBlur > 0.02 ? Math.sin(visualTimeSec * 2.8) * 0.018 * focusBlur : 0;
        const panicPitch = focusBlur > 0.02 ? Math.cos(visualTimeSec * 2.1) * 0.01 * focusBlur : 0;

        // Camera update (third-person elevated cutaway or first-person indoor)
        houseTrauma = Math.max(
          damageFlash * 0.75,
          houseTrauma - rawDt * 1.45,
        );
        const houseHoldDamp = isHoldingOn ? 0.28 : 1.0;
        const houseShake = computeLayeredCameraShake(
          visualTimeSec,
          phState.quakeIntensity,
          houseTrauma,
          phState.magnitude || targetMagnitudeRef.current || 6.4,
          houseHoldDamp,
        );
        const shX = houseShake.offsetX * 1.25;
        const shY = houseShake.offsetY * 1.15;
        const shZ = houseShake.offsetZ * 1.15;

        if (touchInputRef.current.zoomReset) {
          targetCamZoom = 1.0;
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
        camZoom = THREE.MathUtils.damp(camZoom, targetCamZoom, 10, rawDt);
        const wantThird = cameraModeRef.current !== 'first';
        stepCameraTransition(houseCamTransition, {
          mode: wantThird ? 'third' : 'first',
          targetElevationY: 0,
          floorKey: 'house',
          dt: rawDt,
          snap: !houseCamInit,
        });
        houseCamBlend = houseCamTransition.perspectiveBlend;
        const targetFov = THREE.MathUtils.clamp(
          THREE.MathUtils.lerp(70, isMobile ? 64 : 58, houseCamBlend) +
            (camZoom - 1.0) * 16 -
            focusBlur * 4 +
            houseShake.fovDelta,
          46,
          92,
        );
        if (Math.abs(camera.fov - targetFov) > 0.08) {
          camera.fov = dampScalarExp(camera.fov, targetFov, 8.5, rawDt);
          camera.updateProjectionMatrix();
        }
        const isPerspectiveBlending = houseCamTransition.isPerspectiveTransitioning;
        // 1P camera pose
        const eyeY1p = THREE.MathUtils.lerp(1.54, 0.72, houseCrouchCamBlend);
        _house1pPos.set(px, eyeY1p, pz);
        _house1pLook.set(
          px - Math.sin(camYaw) * 4,
          THREE.MathUtils.lerp(1.4, 0.65, houseCrouchCamBlend) -
            Math.sin(camPitch - 0.3) * 2.2 +
            panicPitch * 2.5,
          pz - Math.cos(camYaw) * 4,
        );
        // 3P camera pose with smart wall clipping & asymmetric damping
        const dist = 5.4 * camZoom;
        const rawCx = px + Math.sin(camYaw) * Math.cos(camPitch) * dist;
        const rawCz = pz + Math.cos(camYaw) * Math.cos(camPitch) * dist;
        const clipFrac = clipCameraRayToBoxes2D(
          px,
          pz,
          rawCx,
          rawCz,
          houseCamWalls,
          0.34,
          0.28,
        );
        const targetPull = dist * clipFrac;
        const pullDamp = computeCameraPullDampRate(houseCamPullDist, targetPull, isPerspectiveBlending);
        houseCamPullDist = dampScalarExp(houseCamPullDist, targetPull, pullDamp, rawDt);
        const cx = px + Math.sin(camYaw) * Math.cos(camPitch) * houseCamPullDist;
        const cy = Math.max(2.15, Math.sin(camPitch) * houseCamPullDist + 1.85);
        const cz = pz + Math.cos(camYaw) * Math.cos(camPitch) * houseCamPullDist;
        _house3pPos.set(cx, cy, cz);
        _house3pLook.set(px, THREE.MathUtils.lerp(1.0, 0.62, houseCrouchCamBlend), pz);

        const desiredPos = _house1pPos.lerp(_house3pPos, houseCamBlend);
        const desiredLook = _house1pLook.lerp(_house3pLook, houseCamBlend);
        if (!houseCamInit) {
          _houseSmoothCam.copy(desiredPos);
          _houseSmoothLook.copy(desiredLook);
          houseCamInit = true;
        } else {
          const camFollow = computeTransitionFollowDampRate(isPerspectiveBlending, false);
          const k = 1 - Math.exp(-camFollow * rawDt);
          _houseSmoothCam.lerp(desiredPos, k);
          _houseSmoothLook.lerp(desiredLook, k);
        }
        world.setFrontCutaway(houseCamBlend > 0.2 && pz < 5.45 && _houseSmoothCam.z > 5.05);
        playerRig.setVisible(houseCamBlend > 0.22);
        camera.position.set(
          _houseSmoothCam.x + shX,
          _houseSmoothCam.y + shY,
          _houseSmoothCam.z + shZ,
        );
        camera.lookAt(_houseSmoothLook);
        if (houseShake.rotX !== 0) camera.rotateX(houseShake.rotX);
        if (houseShake.rotY !== 0) camera.rotateY(houseShake.rotY);
        const totalRoll = houseShake.rotZ + panicRoll;
        if (totalRoll !== 0) camera.rotateZ(totalRoll);

        // Direct DOM micro-updates (use scaleX to match HUD transform bar)
        if (healthBarRef.current) {
          healthBarRef.current.style.transform = `scaleX(${Math.max(0, Math.min(1, health / 100))})`;
        }
        if (damageVignetteRef.current) {
          const lowHpVig = health < 35 ? (35 - health) / 50 : 0;
          const surgeVig =
            houseShake.peakSurge * (0.22 + 0.1 * Math.abs(Math.sin(visualTimeSec * 15.0)));
          damageVignetteRef.current.style.opacity = `${Math.min(0.75, Math.max(phState.quakeIntensity * 0.28, surgeVig, lowHpVig, damageFlash * 0.45))}`;
        }

        // Resolve active navigation target every frame (unified across 3D chevrons, beacon, and HUD waypoint)
        const pendingFamily = familyNpcs.filter((n) => !n.joined);
        const carriedDef = carriedItemId ? getEmergencyBagItem(carriedItemId) : undefined;
        const nearestPrepDef = nearestPrepItemId ? getEmergencyBagItem(nearestPrepItemId) : undefined;

        let wpX: number = HOUSE_WORLD.assemblyCenter.x;
        let wpZ: number = HOUSE_WORLD.assemblyCenter.z;
        let wpLabel = 'Titik Kumpul';
        let wpKind: WaypointScreenIndicator['kind'] = 'exit';
        let wpY = 1.65;

        if (isPrepPhase) {
          if (carriedDef) {
            wpX = TAS_SIAGA_POS.x;
            wpZ = TAS_SIAGA_POS.z;
            wpY = 1.1;
            wpLabel = nearBagDrop
              ? isTouchNow
                ? 'Masukkan ke Tas'
                : 'Masukkan ke Tas [E]'
              : 'Tas Siaga';
            wpKind = 'action';
          } else if (nearestPrepDef) {
            wpX = nearestPrepDef.surfacePos.x;
            wpZ = nearestPrepDef.surfacePos.z;
            wpY = nearestPrepDef.surfacePos.y + 0.55;
            wpLabel = `Ambil ${nearestPrepDef.label}`;
            wpKind = 'action';
          } else if (packedIds.length >= EMERGENCY_BAG_MAX_SLOTS) {
            wpX = TAS_SIAGA_POS.x;
            wpZ = TAS_SIAGA_POS.z;
            wpY = 1.1;
            wpLabel = 'Tas Penuh · Mulai Gempa';
            wpKind = 'exit';
          } else {
            const nextAvail = EMERGENCY_BAG_ITEMS.find((it) => !packedIdSet.has(it.id));
            if (nextAvail) {
              wpX = nextAvail.surfacePos.x;
              wpZ = nextAvail.surfacePos.z;
              wpY = nextAvail.surfacePos.y + 0.55;
              wpLabel = nextAvail.label;
              wpKind = 'action';
            }
          }
        } else if (
          (phState.phase === 'shaking' || phState.phase === 'aftershock') &&
          !playerInYard &&
          pz < 5.6
        ) {
          // Guide straight to the nearest sturdy shelter spot during active shaking indoors
          let bestSpot = HOUSE_SHELTER_SPOTS[0];
          let bestDist = Infinity;
          for (const spot of HOUSE_SHELTER_SPOTS) {
            const d = Math.hypot(spot.x - px, spot.z - pz);
            if (d < bestDist) {
              bestDist = d;
              bestSpot = spot;
            }
          }
          wpX = bestSpot.x;
          wpZ = bestSpot.z;
          wpY = 1.15;
          wpLabel = `Berlindung: ${bestSpot.label}`;
          wpKind = 'shelter';
        } else if (obstaclesActive && !stoveFireOut && hasExtinguisher) {
          wpX = HOUSE_STOVE_FIRE_POS.x;
          wpZ = HOUSE_STOVE_FIRE_POS.z;
          wpY = 1.25;
          wpLabel = 'Padamkan Api Kompor';
          wpKind = 'action';
        } else if (nearestTask) {
          wpX = nearestTask.x;
          wpZ = nearestTask.z;
          wpLabel = nearestTask.label;
          wpKind = 'action';
        } else if (obstaclesActive && !stoveFireOut && !hasExtinguisher) {
          wpX = HOUSE_EXTINGUISHER_POS.x;
          wpZ = HOUSE_EXTINGUISHER_POS.z;
          wpY = 0.95;
          wpLabel = 'Ambil APAR';
          wpKind = 'action';
        } else if (pendingFamily.length > 0 && phState.phase !== 'shaking') {
          let closestFam = pendingFamily[0];
          let closestDist = Math.hypot(closestFam.x - px, closestFam.z - pz);
          for (let i = 1; i < pendingFamily.length; i++) {
            const d = Math.hypot(pendingFamily[i].x - px, pendingFamily[i].z - pz);
            if (d < closestDist) {
              closestDist = d;
              closestFam = pendingFamily[i];
            }
          }
          wpX = closestFam.x;
          wpZ = closestFam.z;
          wpLabel = closestFam.def.name;
          wpKind = 'npc';
        } else if (!gasClosed) {
          wpX = HOUSE_TASKS[0].x;
          wpZ = HOUSE_TASKS[0].z;
          wpLabel = 'Katup Gas LPG';
          wpKind = 'action';
        } else if (!mcbTripped) {
          wpX = HOUSE_TASKS[1].x;
          wpZ = HOUSE_TASKS[1].z;
          wpLabel = 'MCB Listrik';
          wpKind = 'action';
        } else if (!bagPicked) {
          wpX = HOUSE_TASKS[2].x;
          wpZ = HOUSE_TASKS[2].z;
          wpLabel = 'Tas Siaga';
          wpKind = 'action';
        }

        // Per-frame 3D target beacon ring + luminous floor chevrons + ribbon trail (target-colored & colorblind-safe)
        const navColors = resolveNavTargetColors(wpKind, colorblindModeRef.current);
        const showNavGuides = phState.phase !== 'resolved';
        const showBeacon = showNavGuides && wpKind !== 'npc';
        objBeaconMesh.visible = showBeacon;
        if (showBeacon) {
          const pulseScale = 1 + Math.sin(visualTimeSec * 4.2) * 0.12;
          objBeaconMesh.position.set(wpX, 0.036, wpZ);
          objBeaconMesh.scale.setScalar(pulseScale);
          objBeaconMat.color.setHex(navColors.beaconHex);
          objBeaconMat.opacity = 0.62 + Math.sin(visualTimeSec * 4.2) * 0.22;
        }

        if (showNavGuides) {
          const waypoints = computeHousePathWaypoints(px, pz, wpX, wpZ);
          const isDarkTrail = isNight || mcbTripped;
          const isPanicTrail = focus < 45 || phState.quakeIntensity > 0.35;
          const glowBoost = isDarkTrail ? 1.45 : isPanicTrail ? 1.25 : 1.0;
          const pulseSpeed = isDarkTrail || isPanicTrail ? 7.2 : 5.2;
          const chevY = 0.045;
          const ribbonY = 0.036;
          let placed = 0;
          let prevX = px;
          let prevZ = pz;
          const stepMeters = 1.05;
          let trailCount = 1;
          trailPointsScratch[0].x = px;
          trailPointsScratch[0].z = pz;

          for (const wp of waypoints) {
            const segDx = wp.x - prevX;
            const segDz = wp.z - prevZ;
            const segLen = Math.hypot(segDx, segDz);
            if (segLen > 0.75) {
              const dirAngle = computeFloorChevronAngle(segDx, segDz);
              const startD = placed === 0 ? 0.85 : 0.35;
              for (let d = startD; d < segLen - 0.4 && placed < CHEVRON_COUNT; d += stepMeters) {
                const t = d / segLen;
                const cx = prevX + segDx * t;
                const cz = prevZ + segDz * t;
                const slot = chevronMeshes[placed];
                const wave = 0.5 + 0.5 * Math.sin(visualTimeSec * pulseSpeed - placed * 0.72);
                const coreOpacity = Math.min(0.98, (0.56 + wave * 0.4) * (glowBoost > 1 ? 1.12 : 1));
                const haloOpacity = Math.min(0.85, (0.2 + wave * 0.34) * glowBoost);
                const haloScale = 1 + wave * (isDarkTrail || isPanicTrail ? 0.22 : 0.12);

                slot.mesh.visible = true;
                slot.mesh.position.set(cx, chevY, cz);
                slot.mesh.rotation.y = dirAngle;
                slot.mat.color.setHex(navColors.chevronHex);
                slot.mat.opacity = coreOpacity;

                slot.halo.visible = true;
                slot.halo.position.set(cx, chevY - 0.004, cz);
                slot.halo.rotation.y = dirAngle;
                slot.halo.scale.setScalar(haloScale);
                slot.haloMat.color.setHex(navColors.chevronHex);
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
            const rWave = 0.5 + 0.5 * Math.sin(visualTimeSec * pulseSpeed - i * 0.72);
            r.mesh.visible = true;
            r.mesh.position.set((a.x + b.x) * 0.5, ribbonY, (a.z + b.z) * 0.5);
            r.mesh.rotation.y = Math.atan2(rdx, rdz);
            r.mesh.scale.set(isDarkTrail || isPanicTrail ? 1.35 : 1.0, 1, rLen);
            r.mat.color.setHex(navColors.chevronHex);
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

        // Emit HUD snapshot at paced interval to reduce React re-render overhead
        hudAccum += rawDt;
        const hudInterval = computeHudEmitInterval({
          isMobile,
          isPausedOrStatic: modeRef.current !== 'playing' || quizOpenRef.current,
          isHighIntensity: phState.quakeIntensity > 0.35,
        });
        if (hudAccum >= hudInterval) {
          hudAccum = 0;
          const familyJoinedCount = familyNpcs.filter((n) => n.joined).length;
          const room = getHouseRoomAt(px, pz);
          const objectives = buildHouseObjectives({
            phase: phState.phase,
            packedCount: packedIds.length,
            dropCoverHeld,
            gasClosed,
            mcbTripped,
            bagPicked,
            familyJoined: familyJoinedCount,
            familyTotal: familyNpcs.length,
            familyInYard,
            playerInYard,
            isTouchMode: isTouchNow,
          });
          const { headingDeg, markers } = buildHouseCompassMarkers({
            playerX: px,
            playerZ: pz,
            camYaw,
            phase: phState.phase,
            dropCoverHeld,
            gasClosed,
            mcbTripped,
            bagPicked,
            carriedItemId,
            packedItemIds: packedIds,
            pendingFamily: pendingFamily.map((n) => ({
              id: n.def.id,
              name: n.def.name,
              x: n.x,
              z: n.z,
            })),
          });

          // 3D Waypoint projection
          _projVec.set(wpX, wpY, wpZ).project(camera);
          const inFront = _projVec.z <= 1;
          const normX = inFront ? (_projVec.x + 1) * 0.5 : (1 - _projVec.x) * 0.5;
          const normY = inFront ? (1 - _projVec.y) * 0.5 : 0.16;
          const onScreen = inFront && normX >= 0.08 && normX <= 0.92 && normY >= 0.12 && normY <= 0.86;
          const waypointScreen: WaypointScreenIndicator = {
            x: Math.max(0.08, Math.min(0.92, normX)),
            y: Math.max(0.14, Math.min(0.84, normY)),
            visible: true,
            onScreen,
            distance: Math.round(Math.hypot(wpX - px, wpZ - pz)),
            label: wpLabel,
            kind: wpKind,
            relativeAngleDeg: markers[0]?.relativeAngleDeg ?? 0,
          };

          const minimapNpcs: MinimapNpcPin[] = familyNpcs.map((n) => ({
            x: n.x,
            z: n.z,
            injured: false,
            following: n.joined,
          }));

          let npcBubble: NpcSpeechBubbleState | null = null;
          if (activeNpcBubble) {
            const speakerObj = familyNpcs.find((n) => n.def.id === activeNpcBubble?.npcId);
            if (speakerObj) {
              const bubbleY =
                speakerObj.def.id === 'anak'
                  ? 1.66
                  : speakerObj.def.id === 'kakek' || speakerObj.def.id === 'nenek'
                    ? 1.84
                    : 1.96;
              _projVec.set(speakerObj.x, bubbleY, speakerObj.z).project(camera);
              const bInFront = _projVec.z >= -1 && _projVec.z <= 1;
              const bx = _projVec.x * 0.5 + 0.5;
              const by = -_projVec.y * 0.5 + 0.5;
              const bOnScreen =
                bInFront &&
                bx >= 0.08 &&
                bx <= 0.92 &&
                by >= 0.12 &&
                by <= 0.78 &&
                Math.hypot(px - speakerObj.x, pz - speakerObj.z) < 14.0;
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
          if (!isPrepPhase && phState.phase !== 'resolved') {
            let bestFam: FamilyNpcEntity | null = null;
            let bestFamDist = 11.5;
            let bestFamLevel = 0;
            for (const cand of familyNpcs) {
              if (cand.inYard) continue;
              const lvl = npcPanicLevels.get(cand.def.id) ?? 0;
              if (lvl < 34) continue;
              const d = Math.hypot(px - cand.x, pz - cand.z);
              if (d < bestFamDist || (d < 8.0 && lvl > bestFamLevel + 18)) {
                bestFamDist = d;
                bestFamLevel = lvl;
                bestFam = cand;
              }
            }

            if (calmQuickRequested) {
              calmQuickRequested = false;
              if (!pendingCalmNpcId && bestFam && bestFamDist <= 8.5) {
                pendingCalmNpcId = bestFam.def.id;
              }
            }

            if (pendingCalmNpcId) {
              const targetCalm = familyNpcs.find((f) => f.def.id === pendingCalmNpcId && !f.inYard);
              pendingCalmNpcId = null;
              if (
                targetCalm &&
                elapsedSec - lastCalmActionAt >= 1.2 &&
                Math.hypot(px - targetCalm.x, pz - targetCalm.z) <= 8.5
              ) {
                lastCalmActionAt = elapsedSec;
                const reduced = applyPlayerCalmAction(npcPanicLevels.get(targetCalm.def.id) ?? 65);
                npcPanicLevels.set(targetCalm.def.id, reduced);
                for (const mate of familyNpcs) {
                  if (
                    mate.def.id !== targetCalm.def.id &&
                    !mate.inYard &&
                    Math.hypot(px - mate.x, pz - mate.z) <= 5.5
                  ) {
                    npcPanicLevels.set(
                      mate.def.id,
                      Math.max(10, (npcPanicLevels.get(mate.def.id) ?? 42) - 32),
                    );
                  }
                }
                const reassure = pickCalmReassuranceLine(npcCalmSeed++);
                lastBubbleGlobalSec = elapsedSec;
                lastBubbleByNpc.set(targetCalm.def.id, elapsedSec);
                activeNpcBubble = {
                  npcId: targetCalm.def.id,
                  speaker: targetCalm.def.name,
                  roleLabel: targetCalm.def.roleLabel,
                  emotion: reassure.emotion,
                  text: reassure.text,
                  ttl: 3.4,
                };
                playNpcDialogCueMp3('relieved', {
                  muted: mutedRef.current,
                  pan: computeSpatialAudioPan(px, pz, camYaw, targetCalm.x, targetCalm.z),
                });
                if (!activeTaskId && !effectiveCrouching && !isHoldingOn && jumpY <= 0.08) {
                  actionPulsePose = 'help_npc';
                  actionPulseDur = 0.65;
                  actionPulseTimer = 0.65;
                }
                audio.playNpcRescueChime();
                focus = Math.min(100, focus + 4);
                const cp = projectWorldToMapNorm('house', px, pz);
                routePoints = recordRoutePoint(routePoints, {
                  t: Math.max(0, elapsedSec - quakeStartSec),
                  normX: cp.normX,
                  normY: cp.normY,
                  kind: 'calm',
                  label: `Menenangkan ${targetCalm.def.name}`,
                });
                bestFamLevel = reduced;
              }
            }

            if (bestFam && bestFamLevel >= 34) {
              _projVec.set(bestFam.x, 1.72, bestFam.z).project(camera);
              const pInFront = _projVec.z >= -1 && _projVec.z <= 1;
              const pxScreen = _projVec.x * 0.5 + 0.5;
              const pyScreen = -_projVec.y * 0.5 + 0.5;
              const pOnScreen =
                pInFront && pxScreen >= 0.08 && pxScreen <= 0.92 && pyScreen >= 0.14 && pyScreen <= 0.80;
              npcPanicIndicator = {
                npcId: bestFam.def.id,
                speaker: bestFam.def.name,
                level: Math.round(bestFamLevel),
                tier: getNpcPanicTier(bestFamLevel),
                screenX: THREE.MathUtils.clamp(pxScreen, 0.14, 0.86),
                screenY: THREE.MathUtils.clamp(pyScreen, 0.18, 0.72),
                onScreen: pOnScreen,
                canCalm: bestFamDist <= 8.5 && elapsedSec - lastCalmActionAt >= 1.2,
              };
            }
          } else {
            calmQuickRequested = false;
            pendingCalmNpcId = null;
          }

          const prepPrompt = isPrepPhase
            ? carriedDef && nearBagDrop
              ? {
                  id: 'tas_siaga_drop',
                  label: isTouchNow
                    ? `Masukkan ${carriedDef.label} ke Tas`
                    : `Masukkan ${carriedDef.label} ke Tas [E]`,
                  progress: 0,
                  eligible: packedIds.length < EMERGENCY_BAG_MAX_SLOTS,
                  blockedMessage: packedIds.length >= EMERGENCY_BAG_MAX_SLOTS ? 'Tas penuh (6/6)!' : null,
                  actionPose: 'pickup_low' as const,
                }
              : nearestPrepDef && !carriedDef
                ? {
                    id: `item_${nearestPrepDef.id}`,
                    label: isTouchNow
                      ? `Ambil ${nearestPrepDef.label}`
                      : `Ambil ${nearestPrepDef.label} [E]`,
                    progress: 0,
                    eligible: true,
                    blockedMessage: null,
                    actionPose: 'pickup_low' as const,
                  }
                : null
            : nearestTask
              ? {
                  id: nearestTask.id,
                  label: nearestTask.label,
                  progress: taskProgress,
                  eligible: true,
                  blockedMessage: null,
                  actionPose:
                    nearestTask.id === 'gas_valve'
                      ? ('turn_valve' as const)
                      : nearestTask.id === 'mcb_panel'
                        ? ('flip_switch' as const)
                        : ('pickup_low' as const),
                }
              : null;

          const snapshot: HudSnapshot = {
            phase: mapHousePhaseToHudPhase(phState.phase),
            phaseLabel: phState.phaseLabel,
            hint: isPrepPhase
              ? carriedDef
                ? nearBagDrop
                  ? isTouchNow
                    ? `Ketuk tombol Aksi untuk memasukkan ${carriedDef.label} ke Tas Siaga`
                    : `Tekan [E] untuk memasukkan ${carriedDef.label} ke Tas Siaga`
                  : isTouchNow
                    ? `Bawa ${carriedDef.label} ke Tas Siaga dekat pintu`
                    : `Bawa ${carriedDef.label} ke Tas Siaga dekat pintu [E]`
                : nearestPrepDef
                  ? isTouchNow
                    ? `Ketuk tombol Aksi untuk mengambil ${nearestPrepDef.label} (${nearestPrepDef.weightKg} kg)`
                    : `Tekan [E] untuk mengambil ${nearestPrepDef.label} (${nearestPrepDef.weightKg} kg)`
                  : 'Cari 6 barang penting di rumah & masukkan ke Tas Siaga sebelum waktu habis!'
              : nearestTask
                ? isTouchNow
                  ? `Tahan tombol Aksi untuk ${nearestTask.label}`
                  : `Tahan [F/E] untuk ${nearestTask.label}`
                : phState.phase === 'shaking'
                  ? isTouchNow
                    ? 'Ketuk Merunduk di bawah Meja Makan & tahan Bertahan'
                    : 'Merunduk [C] di bawah Meja Makan & tahan [E]'
                  : 'Tutup gas, matikan MCB, ambil Tas Siaga & tuntun keluarga ke Halaman!',
            activeFloor: 'floor1',
            objectiveSummary: objectives.find((o) => o.status === 'active')?.label ?? 'Evakuasi Keluarga',
            objectiveSteps: objectives,
            waypointScreen,
            compassHeadingDeg: headingDeg,
            compassMarkers: markers,
            magnitude: isPrepPhase ? 0 : phState.magnitude,
            intensity: phState.quakeIntensity,
            health: Math.round(health),
            focus: Math.round(focus),
            focusBlur,
            elapsed: elapsedSec,
            progress: isPrepPhase
              ? packedIds.length / EMERGENCY_BAG_MAX_SLOTS
              : (Number(gasClosed) + Number(mcbTripped) + Number(bagPicked) + familyInYard) / 7,
            inShelter,
            isCrouching: effectiveCrouching,
            isHoldingOn,
            isProtectingHead,
            evacuationOpen: phState.phase !== 'prep_bag' && phState.phase !== 'calm' && phState.phase !== 'shaking',
            playerArea: pz >= 8.0 ? 'courtyard' : 'office',
            stumbling: false,
            dangerZoneLabel: !gasClosed && phState.phase === 'evacuation' ? 'Kebocoran Gas LPG' : null,
            elevatorWarningActive: false,
            nearJammedDoor: false,
            doorBreachProgress: 0,
            doorBreached: true,
            doorReleased: true,
            npcsSaved: familyJoinedCount,
            npcsTotal: familyNpcs.length,
            hazardsCleared: isPrepPhase
              ? packedIds.length
              : Number(gasClosed) +
                Number(mcbTripped) +
                Number(bagPicked) +
                (isHouseStoveFireActive(activeMag) && stoveFireOut ? 1 : 0),
            hazardsTotal: isPrepPhase
              ? EMERGENCY_BAG_MAX_SLOTS
              : isHouseStoveFireActive(activeMag)
                ? 4
                : 3,
            contextualPrompt: prepPrompt ?? nearExtraPrompt,
            medkitHealedAt,
            steamBlur: 0,
            smokeLevel,
            electricFlash,
            chromaticIntensity: Math.max(phState.quakeIntensity * 0.2, electricFlash * 0.45),
            damageFlash,
            hasExtinguisher,
            pointerLocked: false,
            assetSource: 'polyhaven',
            seismographSignal: seismographValueRef.current,
            distanceToAssembly: Math.round(
              Math.hypot(HOUSE_WORLD.assemblyCenter.x - px, HOUSE_WORLD.assemblyCenter.z - pz),
            ),
            workSession: {
              active: false,
              elapsed: 0,
              duration: 0,
              tasksCompleted: [true, true, true],
              warningTriggered: false,
            },
            zoneLesson,
            challengeMode: 'house',
            activeRoomLabel: room.label,
            timeRemaining: isPrepPhase ? Math.ceil(phState.prepTimeRemaining ?? 0) : null,
            quizCorrect: quizStatsRef.current.correct,
            quizTotal: quizStatsRef.current.total,
            hazardsSpotted: isPrepPhase
              ? 0
              : (isHouseStoveFireActive(activeMag) && stoveFireOut ? 1 : 0) + usedMedkitIds.size,
            hazardsSpotTotal: isPrepPhase
              ? 0
              : (isHouseStoveFireActive(activeMag) ? 1 : 0) +
                HOUSE_MEDKITS.filter((mk) => activeMag >= mk.minMagnitude).length,
            obstacleCue: activeObstacleCue,
            minimap: {
              isSchool: false,
              isHouse: true,
              houseRooms: HOUSE_ROOMS.map((r) => ({
                x: r.x,
                z: r.z,
                w: r.w,
                d: r.d,
                label: r.label,
              })),
              floorLabel: 'Denah Rumah 1 Lt.',
              bounds: { minX: -10, maxX: 10, minZ: -6.8, maxZ: 18.0 },
              playerX: px,
              playerZ: pz,
              playerYaw: pYaw,
              exitX: isPrepPhase ? TAS_SIAGA_POS.x : HOUSE_WORLD.assemblyCenter.x,
              exitZ: isPrepPhase ? TAS_SIAGA_POS.z : HOUSE_WORLD.assemblyCenter.z,
              targetX: wpX,
              targetZ: wpZ,
              hazards: isPrepPhase
                ? EMERGENCY_BAG_ITEMS.filter((it) => !packedIdSet.has(it.id) && carriedItemId !== it.id).map((it) => ({
                    x: it.surfacePos.x,
                    z: it.surfacePos.z,
                    w: 0.45,
                    d: 0.45,
                    kind: 'task' as const,
                  }))
                : [
                    ...HOUSE_OBSTACLES.filter(
                      (o) => activeMag >= o.minMagnitude && !(o.clearedByMcb && mcbTripped),
                    ).map((o) => ({
                      x: o.x,
                      z: o.z,
                      w: o.w,
                      d: o.d,
                      kind: o.kind,
                    })),
                    ...(!gasClosed
                      ? [{ x: 5.45, z: -5.12, w: 0.9, d: 0.9, kind: 'danger' as const }]
                      : []),
                  ],
              npcs: minimapNpcs,
            },
            houseTelemetry: {
              gasValveClosed: gasClosed,
              breakerTripped: mcbTripped,
              emergencyBagPicked: bagPicked,
              bagEssCount: liveBagEval.essentialCount,
              bagTotalCount: packedIds.length,
              bagLightingBonus: liveBagEval.hasFlashlight,
            },
            houseBagPrep: {
              active: isPrepPhase,
              timeRemainingSec: Math.ceil(phState.prepTimeRemaining ?? 0),
              maxSlots: EMERGENCY_BAG_MAX_SLOTS,
              packedIds: [...packedIds],
              carriedItemId,
              nearestItemId: nearestPrepItemId,
              nearBagDrop,
              readinessScore: liveBagEval.readinessScore,
              essentialCount: liveBagEval.essentialCount,
              totalWeightKg: liveBagEval.totalWeightKg,
            },
            npcBubble,
            npcPanicIndicator,
            aftershockWarning: houseAftershockWarning,
          };
          onHudUpdateRef.current(snapshot);
        }
      }

      // Smooth live 3D cutaway showcase orbit behind main menu; keep player camera when paused/quiz open
      if (!activeRun) {
        audio.update(rawDt, 0, 'on', health, false, 0);
        objBeaconMesh.visible = false;
        for (const c of chevronMeshes) {
          c.mesh.visible = false;
          c.halo.visible = false;
        }
        for (const r of trailRibbons) r.mesh.visible = false;

        if (modeRef.current === 'title') {
          playerRig.setVisible(true);
          const orbitAngle = visualTimeSec * 0.14;
          const dist = 16.5;
          camera.position.set(
            Math.sin(orbitAngle) * dist,
            10.2 + Math.sin(visualTimeSec * 0.25) * 0.45,
            3.2 + Math.cos(orbitAngle) * dist * 0.85,
          );
          camera.lookAt(0, 0.9, 1.8);
          scene.background = isNight ? skyNightColor : skyDayColor;
          hemi.intensity = isNight ? 0.45 : 0.95;
          sun.intensity = isNight ? 0.42 : 1.75;
          world.applyLighting(lightingModeRef.current, false);
        } else if (cameraModeRef.current === 'first') {
          world.setFrontCutaway(false);
          camera.position.set(px, THREE.MathUtils.lerp(1.54, 0.72, houseCrouchCamBlend), pz);
          camera.lookAt(
            px - Math.sin(camYaw) * 4,
            THREE.MathUtils.lerp(1.4, 0.65, houseCrouchCamBlend) - Math.sin(camPitch - 0.3) * 2.2,
            pz - Math.cos(camYaw) * 4,
          );
          playerRig.setVisible(false);
        } else {
          playerRig.setVisible(true);
          const dist = 5.4 * camZoom;
          const cx = px + Math.sin(camYaw) * Math.cos(camPitch) * dist;
          const cy = Math.max(2.35, Math.sin(camPitch) * dist + 1.9);
          const cz = pz + Math.cos(camYaw) * Math.cos(camPitch) * dist;
          world.setFrontCutaway(pz < 5.45 && cz > 5.05);
          camera.position.set(cx, cy, cz);
          camera.lookAt(px, 1.0, pz);
        }
      }

      if (allowShadows) {
        shadowAccum += rawDt;
        const lightChanged = isNight !== prevShadowNight;
        if (lightChanged) prevShadowNight = isNight;
        const movedThisFrame = Math.hypot(px - prevShadowX, pz - prevShadowZ) > 0.015;
        prevShadowX = px;
        prevShadowZ = pz;
        const refreshInterval = computeShadowRefreshInterval({
          allowShadows,
          isPlaying: activeRun,
          isMoving: movedThisFrame || jumpY > 0.05,
        });
        if (lightChanged || shadowAccum >= refreshInterval) {
          shadowAccum = 0;
          renderer.shadowMap.needsUpdate = true;
        }
      }

      if (!isContextLost) {
        renderer.render(scene, camera);
        if (!firstFrameRendered) {
          firstFrameRendered = true;
          emitLoad();
        }
      }
      if (!isSoftwareGl && !isContextLost) {
        const workMs = performance.now() - frameStartMs;
        dprCtrl.step(elapsedFrameMs / 1000, rawDt, renderer, workMs, activeTargetFps);
      }
      if (isSoftwareGl) afterDraw(tick);
      else rafId = requestAnimationFrame(tick);
    };

    if (isSoftwareGl) afterDraw(tick);
    else rafId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      clearPendingSync();
      resizeObs.disconnect();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearInputs);
      window.removeEventListener('orientationchange', onResize);
      window.removeEventListener('sgk-calm-npc', onCalmNpcEvent);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      if (housePrepControlRef) {
        housePrepControlRef.current = null;
      }
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointercancel', onPointerUp);
      renderer.domElement.removeEventListener('lostpointercapture', onPointerUp);
      window.removeEventListener('wheel', onWheelZoom);
      window.removeEventListener('touchstart', onTouchStartPinch);
      window.removeEventListener('touchmove', onTouchMovePinch);
      window.removeEventListener('touchend', onTouchEndPinch);
      window.removeEventListener('touchcancel', onTouchEndPinch);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      window.removeEventListener('pointerdown', onGestureUnlockAudio, true);
      window.removeEventListener('touchstart', onGestureUnlockAudio, true);
      window.removeEventListener('keydown', onGestureUnlockAudio, true);
      radio.dispose();
      audio.dispose();
      audioRef.current = null;
      radioRef.current = null;
      world.dispose();
      playerRig.dispose();
      for (const n of familyNpcs) n.rig.dispose();
      markerGeo.dispose();
      markerMatPending.dispose();
      markerMatJoined.dispose();
      objBeaconGeo.dispose();
      objBeaconMat.dispose();
      scene.remove(objBeaconMesh);
      houseCracks.dispose();
      scene.remove(houseCracks.group);
      houseDust.dispose();
      scene.remove(houseDust.points);
      houseSmoke.dispose();
      scene.remove(houseSmoke.points);
      houseArcs.dispose();
      scene.remove(houseArcs.group);
      for (const item of houseDynVisuals) {
        item.vis.dispose();
        scene.remove(item.vis.root);
      }
      chevronGeo.dispose();
      chevronHaloGeo.dispose();
      trailRibbonGeo.dispose();
      for (const c of chevronMeshes) {
        scene.remove(c.mesh);
        scene.remove(c.halo);
        c.mat.dispose();
        c.haloMat.dispose();
      }
      for (const r of trailRibbons) {
        scene.remove(r.mesh);
        r.mat.dispose();
      }
      disposePBRSet(fabMaps);
      disposePBRSet(metMaps);
      envTarget?.dispose();
      disposeSceneResources(scene);
      renderer.dispose();
      renderer.forceContextLoss?.();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [restartToken]);

  return (
    <div className="relative w-full h-full">
      <div
        ref={mountRef}
        data-testid="house-canvas"
        className="w-full h-full touch-none"
      />
      {contextLost && (
        <div
          data-testid="house-context-lost-overlay"
          className="absolute inset-0 z-40 flex items-center justify-center bg-[#071526]/95 p-6 text-center"
        >
          <div className="k3-panel rounded-2xl p-6 max-w-sm">
            <h2 className="font-display text-2xl font-bold text-white mb-2">Tampilan Terjeda</h2>
            <p className="text-sm text-slate-300">Memulihkan tampilan simulasi...</p>
          </div>
        </div>
      )}
      {mode === 'playing' && quizUi.activeQuiz && (
        <div
          data-testid="house-quiz-modal"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#060f1d]/86 ui-overlay-enter"
          role="dialog"
          aria-modal="true"
          aria-label={quizUi.activeQuiz.title}
        >
          <div
            data-scrollable="true"
            className="k3-panel rounded-2xl max-w-md w-full max-h-[90dvh] overflow-y-auto p-5 text-[#FFFFFF] ui-modal-enter"
          >
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#fbbf24] mb-1">
              {quizUi.activeQuiz.title}
            </div>
            <p className="text-sm font-semibold leading-snug mb-3.5">
              {quizUi.activeQuiz.question}
            </p>
            <div className="flex flex-col gap-2">
              {quizUi.activeQuiz.options.map((opt, idx) => {
                const answered = quizUi.feedback !== null;
                const isSelected = quizUi.feedback?.selectedIndex === idx;
                const isRight = idx === quizUi.activeQuiz!.correctIndex;
                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={answered}
                    onClick={() => handleSelectQuizOption(idx)}
                    className={`k3-btn text-left px-3.5 py-2.5 rounded-xl text-xs font-medium leading-snug cursor-pointer ${
                      answered
                        ? isRight
                          ? 'k3-btn-green text-[#052e23] font-bold'
                          : isSelected
                            ? 'k3-btn-red'
                            : 'k3-btn-slate opacity-65'
                        : 'k3-btn-blue'
                    }`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
            {quizUi.feedback && (
              <div className="mt-3.5 p-3 rounded-xl k3-recess text-xs leading-relaxed">
                <div
                  className={`font-bold mb-1 ${
                    quizUi.feedback.isCorrect ? 'text-[#6ee7b7]' : 'text-[#fca5a5]'
                  }`}
                >
                  {quizUi.feedback.isCorrect ? 'Benar!' : 'Salah.'}
                </div>
                <p className="text-[#E2E8F0]">{quizUi.feedback.explanation}</p>
                <button
                  type="button"
                  onClick={handleCloseQuiz}
                  className="k3-btn k3-btn-amber mt-3 w-full py-2 rounded-lg text-xs font-bold cursor-pointer"
                >
                  Lanjutkan Evakuasi
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
