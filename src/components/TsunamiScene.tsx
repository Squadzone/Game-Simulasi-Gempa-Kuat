import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { computeLayeredCameraShake } from '../game/shakeAndDust';
import {
  computeArrivalDecelFactor,
  computeAssemblySlotOffset,
  computeCrowdLateralWeave,
  computeCrowdReactionDelay,
  stepNpcVisualMotion,
  type NpcVisualMotionState,
} from '../game/npcCrowdMotion';
import {
  computeHudEmitInterval,
  computeShadowRefreshInterval,
  createFrameRatePacer,
} from '../game/renderPerf';
import {
  ALL_TSUNAMI_NPCS,
  TSUNAMI_COASTAL_BREAKER,
  TSUNAMI_CROWD_NPCS,
  TSUNAMI_MEDKITS,
  TSUNAMI_MITIGATION_TASKS,
  TSUNAMI_OBSTACLES,
  TSUNAMI_PROTOCOL_STATIONS,
  TSUNAMI_QUIZ_BANK,
  TSUNAMI_VERTICAL_SHELTER,
  TSUNAMI_WORLD,
  buildTsunamiCompassMarkers,
  buildTsunamiObjectives,
  computeTsunamiHazardCounts,
  computeTsunamiScore,
  computeTsunamiPathWaypoints,
  evaluateTsunamiState,
  getActiveTsunamiMitigationTasks,
  getActiveTsunamiProtocolStations,
  getEvacRoadCenterX,
  getTsunamiHouseColliders,
  getTsunamiMitigationProfile,
  getTsunamiPreset,
  getTsunamiSolidObstacleColliders,
  getTsunamiTerrainHeight,
  getTsunamiVerticalShelterColliders,
  getTsunamiWalkableSurfaceY,
  getTsunamiWaterSurfaceY,
  getTsunamiZoneLesson,
  isInsideVerticalShelterFootprint,
  isOnVerticalShelterRoof,
  isTsunamiBreakerRequired,
  pickTsunamiQuiz,
  resolveTsunamiCollision,
  steerTsunamiNpcStep,
  stepTsunamiPosition,
  type TsunamiMagnitude,
  type TsunamiNpcDef,
  type TsunamiPhase,
  type TsunamiRunResult,
  type TsunamiZoneLessonKey,
} from '../game/tsunamiEngine';
import {
  createTsunamiDynamicEvents,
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
  clipCameraRayToBoxes2D,
  computeCameraPullDampRate,
  dampScalarExp,
} from '../game/cascadingHazards';
import { buildTsunamiWorld } from '../game/tsunamiWorldBuilder';
import { buildPlayerCharacter, type ActionPose, type CharacterRig } from '../game/playerCharacter';
import type { OfficeMaterials } from '../game/sceneBuilders';
import {
  computeFloorChevronAngle,
  computeSpatialAudioPan,
  computeTerrainSlopePitch,
  dampAngleRad,
  resolveNavTargetColors,
  sampleSeismicNoise,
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
  getTsunamiShelterFloorKey,
  snapCameraTransition,
  stepCameraTransition,
} from '../game/cameraTransition';
import { recordSplitPoint, shuffleQuizOptions } from '../game/progression';
import {
  applyPlayerCalmAction,
  computeNpcPanicStep,
  getNpcPanicTier,
  pickCalmReassuranceLine,
  pickMedkitReliefLine,
  pickTsunamiCitizenDialogue,
  shouldEmitNpcDialogue,
  type NpcPanicSnapshot,
  type NpcSpeechBubbleState,
  type TsunamiCitizenDialogueTrigger,
} from '../game/npcDialogues';
import { ROCKETBOX_PLAYER_URL } from '../game/rocketboxLoader';
import { disposeSceneResources } from '../game/renderPerf';
import { playNpcDialogCueMp3, preloadNpcDialogCueMp3s, unlockNpcCueAudio } from '../utils/npcCueAudio';
import { createProceduralPBR, loadPolyHavenHDRI } from '../utils/polyHavenLoader';
import {
  createAdaptiveDprController,
  createTextureWarmupQueue,
  detectDeviceQuality,
  detectSoftwareWebGL,
} from '../utils/webglSceneHelper';
import {
  RadioAlertSystem,
  resolveMagnitudeRadioAlert,
  type RadioSubtitle,
} from '../utils/radioAlert';
import { isMobileTouchLayout } from '../utils/deviceMode';
import { TsunamiAudioEngine } from '../utils/tsunamiAudio';
import type {
  AssetLoadProgress,
  HudSnapshot,
  TouchInputState,
  WaypointScreenIndicator,
} from '../game/sceneTypes';
import {
  hasBlockingOverlayModal,
  isInteractiveFormElement,
} from '../game/uiGuards';

export interface TsunamiController {
  toggleSeaView: () => void;
  triggerInteract: () => void;
}

interface TsunamiSceneProps {
  mode: GameMode;
  restartToken: number;
  magnitude: TsunamiMagnitude;
  isPlaying: boolean;
  muted: boolean;
  cameraMode: 'third' | 'first';
  colorblindMode?: boolean;
  touchInputRef: React.MutableRefObject<TouchInputState>;
  seismographValueRef: React.MutableRefObject<number>;
  healthBarRef: React.MutableRefObject<HTMLDivElement | null>;
  damageVignetteRef: React.MutableRefObject<HTMLDivElement | null>;
  tsunamiControlRef: React.MutableRefObject<TsunamiController | null>;
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onSubtitle: (sub: RadioSubtitle) => void;
  onTogglePause: () => void;
  onToggleMute: () => void;
  onToggleCameraMode: () => void;
  onRequestRestart?: () => void;
  onLoadProgress: (progress: AssetLoadProgress) => void;
  onFinishRun: (result: TsunamiRunResult) => void;
}

interface TsunamiQuizUiState {
  activeQuiz: (FloorQuizQuestion & { quizId: string }) | null;
  quizFeedback: { selectedIndex: number; isCorrect: boolean; explanation: string } | null;
  inWater: boolean;
}

interface NpcEntity {
  def: TsunamiNpcDef;
  rig: CharacterRig;
  marker?: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  yaw: number;
  recruited: boolean;
  evacuating: boolean;
  reachedSafe: boolean;
  waypointZ: number;
  wanderSeed: number;
  lastSpeed?: number;
  movedDist?: number;
  targetSpeed?: number;
  steerBias?: 1 | -1;
  stuckTimer?: number;
  reactionDelay: number;
  reactionElapsed: number;
  assemblySlotX: number;
  assemblySlotZ: number;
  assemblyFaceYaw: number;
  visState?: NpcVisualMotionState;
}

const _projVec = new THREE.Vector3();

function mapTsunamiPhaseToHudPhase(phase: TsunamiPhase): QuakePhase {
  if (phase === 'normal_waves') return 'calm';
  if (phase === 'quake_alert') return 's_wave';
  if (phase === 'resolved') return 'resolved';
  return 'aftershock_calm_1';
}

export default function TsunamiScene({
  mode,
  restartToken,
  magnitude,
  isPlaying,
  muted,
  cameraMode,
  colorblindMode = false,
  touchInputRef,
  seismographValueRef,
  healthBarRef,
  damageVignetteRef,
  tsunamiControlRef,
  onHudUpdate,
  onSubtitle,
  onTogglePause,
  onToggleMute,
  onToggleCameraMode,
  onRequestRestart,
  onLoadProgress,
  onFinishRun,
}: TsunamiSceneProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const preset = getTsunamiPreset(magnitude);
  const presetRef = useRef(preset);
  presetRef.current = preset;

  const modeRef = useRef<GameMode>(mode);
  modeRef.current = mode;

  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;

  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  const [quizUi, setQuizUi] = useState<TsunamiQuizUiState>({
    activeQuiz: null,
    quizFeedback: null,
    inWater: false,
  });

  const audioRef = useRef<TsunamiAudioEngine | null>(null);
  const radioRef = useRef<RadioAlertSystem | null>(null);
  const quizOpenRef = useRef(false);
  const quizAnswerLockRef = useRef(false);
  const activeQuizRef = useRef<(FloorQuizQuestion & { quizId: string }) | null>(null);
  const interactTriggerRef = useRef(false);
  const crouchRef = useRef(false);
  const resetSessionRef = useRef<(() => void) | null>(null);
  const dirtySoftwareFrameRef = useRef<(() => void) | null>(null);

  const onLoadProgressRef = useRef(onLoadProgress);
  onLoadProgressRef.current = onLoadProgress;
  const onFinishRunRef = useRef(onFinishRun);
  onFinishRunRef.current = onFinishRun;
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
  const cameraModeRef = useRef(cameraMode);
  cameraModeRef.current = cameraMode;
  const colorblindModeRef = useRef(colorblindMode);
  colorblindModeRef.current = colorblindMode;

  const quizStatsRef = useRef({ correct: 0, total: 0 });
  const completedQuizIdsRef = useRef(new Set<string>());
  const finishHandledRef = useRef(false);
  const lookAtSeaRef = useRef(false);
  const camSnapYawRef = useRef<number | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const handleToggleSeaView = useCallback(() => {
    const next = !lookAtSeaRef.current;
    lookAtSeaRef.current = next;
    camSnapYawRef.current = next ? Math.PI : 0;
    dirtySoftwareFrameRef.current?.();
  }, []);

  const handleAnswerQuiz = useCallback((idx: number) => {
    const current = activeQuizRef.current;
    if (quizAnswerLockRef.current || !current) return;
    quizAnswerLockRef.current = true;
    const isCorrect = idx === current.correctIndex;
    quizStatsRef.current.total += 1;
    if (isCorrect) quizStatsRef.current.correct += 1;
    audioRef.current?.playChime(isCorrect ? 'quiz_ok' : 'quiz_err');
    setQuizUi((prev) => {
      if (!prev.activeQuiz) return prev;
      return {
        ...prev,
        quizFeedback: {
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
    radioRef.current?.setPaused(modeRef.current !== 'playing' || !isPlayingRef.current);
    setQuizUi((prev) => ({ ...prev, activeQuiz: null, quizFeedback: null }));
    dirtySoftwareFrameRef.current?.();
  }, []);

  useEffect(() => {
    tsunamiControlRef.current = {
      toggleSeaView: handleToggleSeaView,
      triggerInteract: () => {
        interactTriggerRef.current = true;
      },
    };
    return () => {
      tsunamiControlRef.current = null;
    };
  }, [tsunamiControlRef, handleToggleSeaView]);

  useEffect(() => {
    audioRef.current?.setMuted(muted);
    radioRef.current?.setMuted(muted);
  }, [muted]);

  useEffect(() => {
    const isMenuOrEnded = mode === 'title' || mode === 'victory' || mode === 'gameover';
    const isPausedOrTitle = mode !== 'playing' || !isPlaying;
    if (isPausedOrTitle && document.pointerLockElement) {
      try {
        document.exitPointerLock?.();
      } catch {
        // Ignore pointer lock exit errors in sandboxed iframes
      }
    }
    if (isPausedOrTitle) {
      audioRef.current?.pause();
    }
    if (isMenuOrEnded) {
      radioRef.current?.reset();
      radioRef.current?.setActive(false);
    } else {
      radioRef.current?.setActive(true);
      radioRef.current?.setPaused(isPausedOrTitle || quizOpenRef.current);
    }
    dirtySoftwareFrameRef.current?.();
  }, [mode, isPlaying]);

  useEffect(() => {
    resetSessionRef.current?.();
  }, [restartToken]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const { profile: qualityProfile, isMobileOrTablet: isMobile } =
      detectDeviceQuality(isSoftwareGl);
    const dprCtrl = createAdaptiveDprController(isSoftwareGl, isMobile, qualityProfile);

    const renderer = new THREE.WebGLRenderer({
      antialias: qualityProfile.antialias,
      stencil: false,
      preserveDrawingBuffer: false,
      powerPreference: 'high-performance',
    });
    const allowShadows = qualityProfile.allowShadows;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(dprCtrl.getInitialDpr());
    renderer.shadowMap.enabled = allowShadows;
    if (allowShadows) {
      renderer.shadowMap.type = THREE.PCFShadowMap;
      renderer.shadowMap.autoUpdate = false;
      renderer.shadowMap.needsUpdate = true;
    }
    renderer.setSize(
      container.clientWidth || window.innerWidth,
      container.clientHeight || window.innerHeight,
    );
    renderer.domElement.style.touchAction = 'none';
    container.appendChild(renderer.domElement);

    let disposed = false;
    let isContextLost = false;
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
    const skyClear = new THREE.Color(0x9bd0f4);
    const skyStorm = new THREE.Color(0x526475);
    const fogClear = new THREE.Color(0xbce0f5);
    const fogStorm = new THREE.Color(0x6c7c8c);
    const currentSky = skyClear.clone();
    const currentFog = fogClear.clone();
    scene.background = currentSky;
    scene.fog = new THREE.Fog(currentFog, 55, 235);

    const camera = new THREE.PerspectiveCamera(
      58,
      (container.clientWidth || window.innerWidth) /
        Math.max(1, container.clientHeight || window.innerHeight),
      0.2,
      qualityProfile.outdoorFar,
    );

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new RoomEnvironment();
    let fallbackEnvTarget: THREE.WebGLRenderTarget | null = pmrem.fromScene(envScene, 0.04);
    envScene.dispose();
    pmrem.dispose();
    let loadedHdrEnv: THREE.Texture | null = null;
    scene.environment = fallbackEnvTarget.texture;

    const hemi = new THREE.HemisphereLight(0xcbe8ff, 0x9c8b6f, 0.85);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff1d6, 1.95);
    sun.position.set(36, 54, -52);
    sun.castShadow = allowShadows;
    if (allowShadows) {
      sun.shadow.mapSize.set(qualityProfile.shadowMapSize, qualityProfile.shadowMapSize);
      sun.shadow.camera.near = 10;
      sun.shadow.camera.far = 180;
      sun.shadow.camera.left = -56;
      sun.shadow.camera.right = 56;
      sun.shadow.camera.top = 56;
      sun.shadow.camera.bottom = -56;
      sun.shadow.bias = -0.0006;
      sun.shadow.normalBias = 0.03;
    }
    scene.add(sun);

    const oceanRimLight = new THREE.DirectionalLight(0x82cfff, 0.42);
    oceanRimLight.position.set(-28, 22, 48);
    scene.add(oceanRimLight);

    const world = buildTsunamiWorld(renderer, { isMobile });
    scene.add(world.group);

    const fabMaps = createProceduralPBR('fabric', 1);
    const metMaps = createProceduralPBR('brushedMetal', 1);
    const charMats = {
      fabric: fabMaps,
      metal: metMaps,
    } as unknown as OfficeMaterials;

    const colliders = getTsunamiHouseColliders();

    let charsLoaded = 0;
    const charsTotal = 1 + ALL_TSUNAMI_NPCS.length;
    let envLoaded = 0;
    const envTotal = 1;
    let worldLoaded = 0;
    let worldTotal = 19;
    let firstFrameRendered = false;
    let fontsReady = typeof document === 'undefined' || !document.fonts?.ready;
    let sceneTexEnqueued = false;
    let shaderCompiledAfterLoad = isSoftwareGl;
    const texWarmup = createTextureWarmupQueue();
    let softwareStaticKey = '';

    const invalidateStaticFrame = () => {
      softwareStaticKey = '';
    };
    dirtySoftwareFrameRef.current = invalidateStaticFrame;

    const emitLoad = () => {
      if (disposed) return;
      if (
        worldLoaded >= worldTotal &&
        envLoaded >= envTotal &&
        charsLoaded >= charsTotal &&
        !sceneTexEnqueued &&
        !isSoftwareGl
      ) {
        sceneTexEnqueued = true;
        texWarmup.enqueueObjectTextures(scene);
        while (texWarmup.pendingCount() > 0) {
          texWarmup.flushBatch(renderer, 64);
        }
        if (!shaderCompiledAfterLoad) {
          try {
            playerRig.setVisible(true);
            renderer.compile(scene, camera);
            if (allowShadows) {
              renderer.shadowMap.needsUpdate = true;
              renderer.render(scene, camera);
            }
          } catch {
            // Safe fallback if driver rejects compile pass
          } finally {
            if (modeRef.current === 'title') {
              playerRig.setVisible(false);
            }
          }
          shaderCompiledAfterLoad = true;
        }
      }
      const texturesReady = isSoftwareGl || (sceneTexEnqueued && texWarmup.pendingCount() === 0);
      const structureReady = firstFrameRendered && shaderCompiledAfterLoad;
      const environmentReady = envLoaded >= envTotal && fontsReady;
      const propsReady = worldLoaded >= worldTotal && texturesReady;
      const charactersReady = charsLoaded >= charsTotal;
      const extraTotal = 3;
      const extraDone =
        (firstFrameRendered ? 1 : 0) +
        (fontsReady ? 1 : 0) +
        (shaderCompiledAfterLoad && texturesReady ? 1 : 0);
      const total = extraTotal + charsTotal + envTotal + worldTotal;
      const loaded = Math.min(total, extraDone + charsLoaded + envLoaded + worldLoaded);
      const stages = {
        structure: structureReady,
        environment: environmentReady,
        props: propsReady,
        characters: charactersReady,
      };
      const allLoaded =
        structureReady && environmentReady && propsReady && charactersReady;
      invalidateStaticFrame();
      onLoadProgressRef.current({
        modeGroup: 'tsunami',
        loaded,
        total,
        ratio: allLoaded ? 1 : Math.min(0.99, total > 0 ? loaded / total : 0),
        stages,
        allLoaded,
        charsLoaded,
        charsTotal,
        envLoaded,
        envTotal,
        propsLoaded: worldLoaded,
        propsTotal: worldTotal,
      });
    };

    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.finally(() => {
        fontsReady = true;
        emitLoad();
      });
    }

    const onCharSettled = () => {
      charsLoaded += 1;
      emitLoad();
    };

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

    const npcs: NpcEntity[] = [];
    const markerGeo = new THREE.OctahedronGeometry(0.32, 0);
    const markerMatReady = new THREE.MeshStandardMaterial({
      color: 0xf5a623,
      emissive: 0xd97706,
      emissiveIntensity: 0.75,
      roughness: 0.25,
    });
    const markerMatJoined = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x059669,
      emissiveIntensity: 0.65,
      roughness: 0.25,
    });

    ALL_TSUNAMI_NPCS.forEach((def, idx) => {
      const rig = buildPlayerCharacter(
        charMats,
        allowShadows && def.isTaskNpc,
        def.isTaskNpc ? 'npc_worker' : 'npc_boy',
        onCharSettled,
        false,
        def.url,
        idx * 0.43,
      );
      rig.root.scale.setScalar(def.scale);
      const y = getTsunamiTerrainHeight(def.startX, def.startZ);
      rig.root.position.set(def.startX, y, def.startZ);
      rig.root.rotation.y = def.yaw;
      scene.add(rig.root);

      let marker: THREE.Mesh | undefined;
      if (def.isTaskNpc) {
        marker = new THREE.Mesh(markerGeo, markerMatReady);
        marker.position.set(0, 2.38, 0);
        rig.root.add(marker);
      }

      const slot = computeAssemblySlotOffset(
        idx,
        ALL_TSUNAMI_NPCS.length,
        1.5,
        Math.max(4.4, TSUNAMI_WORLD.safeZoneRadius - 0.8),
        idx * 1.37 + 0.5,
      );
      const reactionDelay = computeCrowdReactionDelay(
        idx,
        idx * 1.7 + 0.5,
        def.startZ < 38 ? 0.55 : 0.15,
      );
      npcs.push({
        def,
        rig,
        marker,
        x: def.startX,
        y,
        z: def.startZ,
        yaw: def.yaw,
        recruited: false,
        evacuating: false,
        reachedSafe: false,
        waypointZ: Math.max(def.startZ, TSUNAMI_WORLD.coastalRoadStartZ + 6),
        wanderSeed: idx * 1.7 + 0.5,
        reactionDelay,
        reactionElapsed: 0,
        assemblySlotX: TSUNAMI_WORLD.safeZoneCenter.x + slot.x,
        assemblySlotZ: TSUNAMI_WORLD.safeZoneCenter.z + slot.z,
        assemblyFaceYaw: slot.faceInwardYaw,
      });
    });

    emitLoad();

    // Reusable diegetic 3D ground ring directly under the active objective target
    const objBeaconGeo = new THREE.RingGeometry(0.42, 0.58, 28);
    const objBeaconMat = new THREE.MeshBasicMaterial({
      color: 0xf5a623,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    const objBeaconMesh = new THREE.Mesh(objBeaconGeo, objBeaconMat);
    objBeaconMesh.rotation.x = -Math.PI / 2;
    objBeaconMesh.renderOrder = 4;
    objBeaconMesh.visible = false;
    scene.add(objBeaconMesh);

    // Progressive coastal road & hillside pavement cracks + earthquake dust / landslide dust bursts
    const roadCrackZ = [34, 44, 56, 68, 78, 90, 104, 118, 130];
    const tsunamiCracks = createStructuralCrackSystem(
      roadCrackZ.map((cz, i) => {
        const cx = getEvacRoadCenterX(cz) + (i % 2 === 0 ? -0.9 : 0.9);
        const cy = getTsunamiTerrainHeight(cx, cz) + 0.04;
        const hBehind = getTsunamiTerrainHeight(cx, cz - 1.2);
        const hAhead = getTsunamiTerrainHeight(cx, cz + 1.2);
        const slopePitch = computeTerrainSlopePitch(hBehind, hAhead, 2.4);
        return {
          x: cx,
          y: cy,
          z: cz,
          w: 3.6,
          h: 2.8,
          rotX: -Math.PI / 2 + slopePitch,
          rotZ: (i % 3 - 1) * 0.25,
          threshold: 0.1 + i * 0.06,
        };
      }),
      31,
    );
    scene.add(tsunamiCracks.group);

    const tsunamiDust = createDustBurstSystem(isMobile ? 54 : 110, 0xd4c8b4, 0.22);
    scene.add(tsunamiDust.points);

    // Cascading smoke plumes rising from damaged coastal houses + sparking short-circuit arcs on snapped poles
    const debrisSmokeSources = TSUNAMI_OBSTACLES.filter(
      (o) => o.visualType === 'damaged_house_debris',
    ).map((o) => ({
      id: o.id,
      x: o.x,
      y: getTsunamiTerrainHeight(o.x, o.z) + 0.6,
      z: o.z,
      spread: 1.4,
      height: 5.5,
    }));
    const tsunamiSmoke = createSmokePlumeSystem(
      debrisSmokeSources,
      isMobile ? 14 : 22,
      0x57534e,
      2.6,
    );
    scene.add(tsunamiSmoke.points);

    const poleArcSources = TSUNAMI_OBSTACLES.filter(
      (o) => o.visualType === 'snapped_pole_wire',
    ).map((o) => ({
      id: o.id,
      x: o.x,
      y: getTsunamiTerrainHeight(o.x, o.z) + 1.9,
      z: o.z,
      radius: 7.5,
    }));
    const tsunamiArcs = createShortCircuitArcSystem(poleArcSources, !isSoftwareGl);
    scene.add(tsunamiArcs.group);
    let tsCamPullDist = 7.8;
    let tsCamInit = false;
    const tsCamTransition = createCameraTransitionState(cameraModeRef.current, 0, 0);
    let tsCamBlend = tsCamTransition.perspectiveBlend;
    let tsCrouchCamBlend = 0;
    const _tsSmoothPos = new THREE.Vector3();
    const _tsSmoothLook = new THREE.Vector3();
    const _ts1pPos = new THREE.Vector3();
    const _ts1pLook = new THREE.Vector3();

    let tsunamiDynSeed = 1;
    let tsunamiDynVisuals: Array<{
      ev: DynamicRouteEvent;
      vis: ReturnType<typeof buildDynamicCollapseMesh>;
      cx: number;
      cy: number;
      cz: number;
    }> = [];
    const rebuildTsunamiDynamicEvents = (seedVal: number, mag: number) => {
      for (const old of tsunamiDynVisuals) {
        old.vis.dispose();
        scene.remove(old.vis.root);
      }
      const evs = createTsunamiDynamicEvents(seedVal, mag);
      tsunamiDynVisuals = evs.map((ev) => {
        const w = ev.blockerBox.maxX - ev.blockerBox.minX;
        const d = ev.blockerBox.maxZ - ev.blockerBox.minZ;
        const h = ev.blockerBox.maxY - ev.blockerBox.minY;
        const cx = (ev.blockerBox.minX + ev.blockerBox.maxX) * 0.5;
        const cz = (ev.blockerBox.minZ + ev.blockerBox.maxZ) * 0.5;
        const cy = getTsunamiTerrainHeight(cx, cz);
        const vis = buildDynamicCollapseMesh(
          w,
          d,
          h,
          ev.detourWaypoint.x,
          ev.detourWaypoint.z,
          cx,
          cz,
          ev.theme ?? 'rock',
        );
        vis.root.position.set(cx, cy, cz);
        scene.add(vis.root);
        return { ev, vis, cx, cy, cz };
      });
    };
    const bypassedTsunamiDetours = new Set<string>();
    rebuildTsunamiDynamicEvents(tsunamiDynSeed, presetRef.current.magnitude);
    let tsunamiQuakeStress = 0;

    // Luminous 3D Floor Direction Chevrons + Additive Halo + Connecting Floor Ribbon Trail
    const CHEVRON_COUNT = 14;
    const chevronShape = new THREE.Shape();
    chevronShape.moveTo(0, 0.32);
    chevronShape.lineTo(0.32, -0.18);
    chevronShape.lineTo(0.14, -0.18);
    chevronShape.lineTo(0, 0.07);
    chevronShape.lineTo(-0.14, -0.18);
    chevronShape.lineTo(-0.32, -0.18);
    chevronShape.closePath();
    const chevronGeo = new THREE.ShapeGeometry(chevronShape);
    chevronGeo.rotateX(Math.PI / 2);

    const chevronHaloShape = new THREE.Shape();
    chevronHaloShape.moveTo(0, 0.46);
    chevronHaloShape.lineTo(0.46, -0.28);
    chevronHaloShape.lineTo(0.18, -0.28);
    chevronHaloShape.lineTo(0, 0.02);
    chevronHaloShape.lineTo(-0.18, -0.28);
    chevronHaloShape.lineTo(-0.46, -0.28);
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
      mesh.rotation.order = 'YXZ';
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
      halo.rotation.order = 'YXZ';
      halo.renderOrder = 5;
      halo.visible = false;
      scene.add(halo);

      chevronMeshes.push({ mesh, mat, halo, haloMat });
    }

    const trailRibbonGeo = new THREE.PlaneGeometry(0.2, 1);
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
      rMesh.rotation.order = 'YXZ';
      rMesh.renderOrder = 4;
      rMesh.visible = false;
      scene.add(rMesh);
      trailRibbons.push({ mesh: rMesh, mat: rMat });
    }
    const trailPointsScratch: Array<{ x: number; y: number; z: number }> = Array.from(
      { length: CHEVRON_COUNT + 1 },
      () => ({ x: 0, y: 0, z: 0 }),
    );


    void loadPolyHavenHDRI('durban_north_beach', renderer, 18000, () => disposed)
      .then((envTex) => {
        if (!envTex) return;
        if (disposed) {
          envTex.dispose();
          return;
        }
        loadedHdrEnv = envTex;
        scene.environment = envTex;
        if (fallbackEnvTarget) {
          fallbackEnvTarget.dispose();
          fallbackEnvTarget = null;
        }
      })
      .catch(() => {})
      .finally(() => {
        envLoaded = 1;
        emitLoad();
      });

    void world.loadAsyncAssets((l, t) => {
      if (disposed) return;
      worldTotal = t;
      worldLoaded = l;
      emitLoad();
    });

    const audio = new TsunamiAudioEngine();
    audio.setMuted(mutedRef.current);
    audioRef.current = audio;

    const radio = new RadioAlertSystem((sub) => {
      onSubtitleRef.current(sub);
    });
    radio.setMuted(mutedRef.current);
    radio.setMagnitudeSeverity(presetRef.current.magnitude);
    radio.setActive(modeRef.current === 'playing' || modeRef.current === 'paused');
    radio.setPaused(modeRef.current !== 'playing' || !isPlayingRef.current);
    radioRef.current = radio;

    const unlockAudioOnGesture = () => {
      audio.unlock();
      radio.unlock();
      unlockNpcCueAudio();
    };
    window.addEventListener('pointerdown', unlockAudioOnGesture, { capture: true, passive: true });
    window.addEventListener('touchstart', unlockAudioOnGesture, { capture: true, passive: true });
    window.addEventListener('keydown', unlockAudioOnGesture, { capture: true, passive: true });

    const keys = new Set<string>();
    let camYaw = 0; // 0 = looking inland (+Z) toward road, village & hill
    let camPitch = 0.28;
    let dragPointerId: number | null = null;
    let lastPX = 0;
    let lastPY = 0;
    let prevTouchInteract = false;
    let prevTouchCrouch = false;
    let prevIsCrouching = false;
    let standUpCooldown = 0;
    const interactKeyEdgeRef = { current: false };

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

    const clearAllInputs = () => {
      keys.clear();
      dragPointerId = null;
      isPinchingZoom = false;
      pinchLastDist = 0;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      audio.unlock();
      radio.unlock();
      const activePlay =
        modeRef.current === 'playing' &&
        isPlayingRef.current &&
        !quizOpenRef.current &&
        !finishHandledRef.current;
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
      if (!activePlay) {
        return;
      }
      keys.add(e.code);
      if (e.code === 'KeyF' && !e.repeat) {
        interactTriggerRef.current = true;
      }
      if (e.code === 'KeyE' && !e.repeat) {
        interactKeyEdgeRef.current = true;
      }
      if (e.code === 'KeyC' && !e.repeat) {
        crouchRef.current = !crouchRef.current;
        touchInputRef.current.crouching = crouchRef.current;
        prevTouchCrouch = crouchRef.current;
      }
      if (e.code === 'KeyB' && !e.repeat) {
        const next = !lookAtSeaRef.current;
        lookAtSeaRef.current = next;
        camSnapYawRef.current = next ? Math.PI : 0;
      }
      if (e.code === 'KeyQ' && !e.repeat) {
        calmQuickRequested = true;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keys.delete(e.code);
    };
    const onPointerDown = (e: PointerEvent) => {
      audio.unlock();
      radio.unlock();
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
        // ignore if unsupported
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
      camPitch = Math.max(0.08, Math.min(0.68, camPitch + dy * 0.0045));
      camSnapYawRef.current = null;
      lookAtSeaRef.current = Math.cos(camYaw) < -0.25;
    };
    const onPointerUpOrCancel = (e: PointerEvent) => {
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

    const onVisibilityChange = () => {
      if (!document.hidden) return;
      clearAllInputs();
      audio.pause();
      radio.stop();
      if (modeRef.current === 'playing' && isPlayingRef.current && !quizOpenRef.current) {
        onTogglePauseRef.current();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearAllInputs);
    document.addEventListener('visibilitychange', onVisibilityChange);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUpOrCancel);
    renderer.domElement.addEventListener('pointercancel', onPointerUpOrCancel);
    renderer.domElement.addEventListener('lostpointercapture', onPointerUpOrCancel);
    window.addEventListener('wheel', onWheelZoom, { passive: false });
    window.addEventListener('touchstart', onTouchStartPinch, { passive: true });
    window.addEventListener('touchmove', onTouchMovePinch, { passive: false });
    window.addEventListener('touchend', onTouchEndPinch, { passive: true });
    window.addEventListener('touchcancel', onTouchEndPinch, { passive: true });

    const onResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = Math.max(1, container.clientHeight || window.innerHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(dprCtrl.getCurrentDpr());
      renderer.setSize(w, h);
      invalidateStaticFrame();
      if (!disposed && !isContextLost) {
        try {
          renderer.render(scene, camera);
        } catch {
          // ignore
        }
      }
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    const resizeObs =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => onResize()) : null;
    resizeObs?.observe(container);

    // Simulation state
    let px: number = TSUNAMI_WORLD.playerStart.x;
    let pz: number = TSUNAMI_WORLD.playerStart.z;
    let py = getTsunamiTerrainHeight(px, pz);
    let pYaw = Math.PI;
    let pVelX = 0;
    let pVelZ = 0;
    let health = 100;
    let focus = 100;
    let maxElevationM = py;
    let simTimeSec = 0;
    let visualTimeSec = 0;
    let lastHudEmit = -1;
    let shadowAccum = 0;
    let waterWarnTimer = 0;
    let lastPhase: TsunamiPhase = 'normal_waves';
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
    let bubbleSeed = 0;
    const emitCitizenBubble = (
      citizen: NpcEntity,
      trigger: TsunamiCitizenDialogueTrigger,
      priority: 'normal' | 'high' = 'normal',
      ttl = 4.2,
    ) => {
      const lastNpc = lastBubbleByNpc.get(citizen.def.id) ?? -99;
      if (!shouldEmitNpcDialogue(simTimeSec, lastBubbleGlobalSec, lastNpc, priority)) return;
      const line = pickTsunamiCitizenDialogue(trigger, bubbleSeed);
      bubbleSeed += 1;
      lastBubbleGlobalSec = simTimeSec;
      lastBubbleByNpc.set(citizen.def.id, simTimeSec);
      activeNpcBubble = {
        npcId: citizen.def.id,
        speaker: citizen.def.name,
        roleLabel: citizen.def.roleLabel,
        emotion: line.emotion,
        text: line.text,
        ttl,
      };
      playNpcDialogCueMp3(line.emotion, {
        muted: mutedRef.current,
        pan: computeSpatialAudioPan(px, pz, camYaw, citizen.x, citizen.z),
      });
    };
    preloadNpcDialogCueMp3s();
    const npcPanicLevels = new Map<string, number>();
    let pendingCalmNpcId: string | null = null;
    let lastCalmActionAt = -999;
    let calmQuickRequested = false;
    const onCalmNpcEvent = (e: Event) => {
      const detail = (e as CustomEvent<{ npcId?: string }>).detail;
      if (detail?.npcId) pendingCalmNpcId = detail.npcId;
    };
    window.addEventListener('sgk-calm-npc', onCalmNpcEvent);
    let lastInWaterUi = false;
    let breakerWarningEmitted = false;
    let tesBubbleEmitted = false;
    let nextCrowdBubbleAt = 14.0;
    let nextCrowdAudioAt = 16.0;
    let frameCount = 0;
    let jumpY = 0;
    let jumpVy = 0;
    let prevTouchJump = false;
    let obstacleHitCooldown = 0;
    let electricFlash = 0;
    let damageFlash = 0;
    let stumbling = false;
    let breakerCut = false;
    const usedMedkitIds = new Set<string>();
    const completedProtocolIds = new Set<string>();
    const completedMitigationIds = new Set<string>();
    let medkitHealedAt = 0;
    let actionPulseTimer = 0;
    let actionPulseDur = 1.0;
    let actionPulsePose: ActionPose = 'use_medkit';
    let activeObstacleCue: 'jump' | 'crouch' | 'danger' | null = null;
    let minFocus = 100;
    let protectedDuringQuake = false;
    let distanceTraveled = 0;
    let splitTimes: SplitTimePoint[] = [];
    let routePoints: RoutePoint[] = [];
    let routeMistakes: RouteMistake[] = [];
    let zoneLesson: ZoneLessonToast | null = null;
    let zoneLessonTimer = 0;
    const seenZoneLessons = new Set<TsunamiZoneLessonKey>();
    const triggerZoneLesson = (key: TsunamiZoneLessonKey) => {
      if (seenZoneLessons.has(key)) return;
      seenZoneLessons.add(key);
      const lesson = getTsunamiZoneLesson(key, presetRef.current.safeElevationM);
      zoneLesson = {
        title: lesson.title,
        lesson: lesson.body,
      };
      zoneLessonTimer = 5.4;
    };

    const resetSession = () => {
      finishHandledRef.current = false;
      quizOpenRef.current = false;
      quizAnswerLockRef.current = false;
      quizStatsRef.current = { correct: 0, total: 0 };
      completedQuizIdsRef.current.clear();
      lookAtSeaRef.current = false;
      camSnapYawRef.current = null;
      interactTriggerRef.current = false;
      crouchRef.current = false;
      prevTouchCrouch = false;
      prevTouchInteract = false;

      px = TSUNAMI_WORLD.playerStart.x;
      pz = TSUNAMI_WORLD.playerStart.z;
      py = getTsunamiWalkableSurfaceY(px, pz, 0);
      pYaw = Math.PI;
      pVelX = 0;
      pVelZ = 0;
      health = 100;
      focus = 100;
      minFocus = 100;
      protectedDuringQuake = false;
      distanceTraveled = 0;
      splitTimes = [];
      routePoints = [];
      routeMistakes = [];
      bypassedTsunamiDetours.clear();
      zoneLesson = null;
      zoneLessonTimer = 0;
      seenZoneLessons.clear();
      maxElevationM = py;
      simTimeSec = 0;
      lastHudEmit = -1;
      waterWarnTimer = 0;
      lastPhase = 'normal_waves';
      activeNpcBubble = null;
      lastBubbleGlobalSec = -99;
      lastBubbleByNpc.clear();
      npcPanicLevels.clear();
      pendingCalmNpcId = null;
      lastCalmActionAt = -999;
      calmQuickRequested = false;
      lastInWaterUi = false;
      breakerWarningEmitted = false;
      tesBubbleEmitted = false;
      nextCrowdBubbleAt = 14.0;
      nextCrowdAudioAt = 16.0;
      jumpY = 0;
      jumpVy = 0;
      prevTouchJump = false;
      prevIsCrouching = false;
      standUpCooldown = 0;
      interactKeyEdgeRef.current = false;
      obstacleHitCooldown = 0;
      electricFlash = 0;
      damageFlash = 0;
      stumbling = false;
      breakerCut = false;
      usedMedkitIds.clear();
      completedProtocolIds.clear();
      completedMitigationIds.clear();
      medkitHealedAt = 0;
      actionPulseTimer = 0;
      actionPulseDur = 1.0;
      actionPulsePose = 'use_medkit';
      activeObstacleCue = null;
      camYaw = 0;
      camPitch = 0.28;
      targetCamZoom = 1.0;
      camZoom = 1.0;
      tsCamInit = false;
      snapCameraTransition(
        tsCamTransition,
        cameraModeRef.current,
        py,
        getTsunamiShelterFloorKey(isInsideVerticalShelterFootprint(px, pz, 0.8), py),
      );
      tsCamBlend = tsCamTransition.perspectiveBlend;
      tsCrouchCamBlend = 0;
      tsCamPullDist = 7.8;
      playerRig.reset();
      playerRig.root.position.set(px, py, pz);
      playerRig.root.rotation.y = pYaw;
      clearAllInputs();
      touchInputRef.current.moveX = 0;
      touchInputRef.current.moveY = 0;
      touchInputRef.current.lookDeltaX = 0;
      touchInputRef.current.lookDeltaY = 0;
      touchInputRef.current.crouching = false;
      touchInputRef.current.holdAction = false;
      touchInputRef.current.breachDoor = false;
      touchInputRef.current.jumpRequested = false;
      touchInputRef.current.zoomDelta = 0;
      touchInputRef.current.zoomReset = false;

      for (const npc of npcs) {
        npc.x = npc.def.startX;
        npc.z = npc.def.startZ;
        npc.y = getTsunamiTerrainHeight(npc.x, npc.z);
        npc.yaw = npc.def.yaw;
        npc.recruited = false;
        npc.evacuating = false;
        npc.reachedSafe = false;
        npc.reactionElapsed = 0;
        npc.lastSpeed = 0;
        npc.movedDist = 0;
        npc.targetSpeed = 0;
        npc.stuckTimer = 0;
        npc.steerBias = undefined;
        npc.visState = undefined;
        npc.rig.reset();
        npc.rig.root.position.set(npc.x, npc.y, npc.z);
        npc.rig.root.rotation.y = npc.yaw;
        if (npc.marker) {
          npc.marker.material = markerMatReady;
          npc.marker.visible = npc.def.isTaskNpc;
        }
      }

      audio.reset();
      radio.reset();
      radio.setMagnitudeSeverity(presetRef.current.magnitude);
      tsunamiQuakeStress = 0;
      tsunamiCracks.reset();
      tsunamiDynSeed += 1;
      rebuildTsunamiDynamicEvents(tsunamiDynSeed, presetRef.current.magnitude);
      seismographValueRef.current = 0;
      if (healthBarRef.current) {
        healthBarRef.current.style.transform = 'scaleX(1)';
      }
      if (damageVignetteRef.current) {
        damageVignetteRef.current.style.opacity = '0';
      }
      activeQuizRef.current = null;
      setQuizUi({ activeQuiz: null, quizFeedback: null, inWater: false });
      lastPerfTime = performance.now();
      invalidateStaticFrame();
    };
    resetSessionRef.current = resetSession;

    const _camTarget = new THREE.Vector3();
    const _camDesired = new THREE.Vector3();
    const _forward = new THREE.Vector3();
    const _right = new THREE.Vector3();

    let lastPerfTime = performance.now();
    let rafId = 0;
    let timerId = 0;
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

    const afterDraw = (cb: () => void) => {
      clearPendingSync();
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext | null;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        activeSync = sync;
        activeSyncGl = gl;
        gl.flush();
        let polls = 0;
        const poll = () => {
          if (disposed) {
            clearPendingSync();
            return;
          }
          polls += 1;
          const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (st === gl.UNSIGNALED && polls < 25) {
            timerId = window.setTimeout(poll, 25);
          } else {
            if (sync) {
              try {
                gl.deleteSync(sync);
              } catch {
                // ignore
              }
            }
            if (activeSync === sync) {
              activeSync = null;
              activeSyncGl = null;
            }
            timerId = window.setTimeout(cb, 180);
          }
        };
        timerId = window.setTimeout(poll, 25);
      } else {
        timerId = window.setTimeout(cb, 180);
      }
    };

    const framePacer = createFrameRatePacer(qualityProfile.targetFps);

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const currentMode = modeRef.current;
      const isTitleView = currentMode === 'title';
      const playing =
        currentMode === 'playing' &&
        isPlayingRef.current &&
        !quizOpenRef.current &&
        !finishHandledRef.current;
      const isIdleStatic =
        currentMode === 'paused' ||
        currentMode === 'victory' ||
        currentMode === 'gameover' ||
        quizOpenRef.current ||
        finishHandledRef.current;
      const activeTargetFps = isIdleStatic ? qualityProfile.idleFps : qualityProfile.targetFps;

      if (!isSoftwareGl && firstFrameRendered && !framePacer.shouldRender(now, activeTargetFps)) {
        rafId = requestAnimationFrame(tick);
        return;
      }

      frameCount += 1;
      const rawElapsed = (now - lastPerfTime) / 1000;
      lastPerfTime = now;
      const rawDt = Math.min(0.05, Math.max(0.001, rawElapsed));
      visualTimeSec += rawDt;

      if (!playing && keys.size > 0) {
        clearAllInputs();
      }

      if (!isSoftwareGl && sceneTexEnqueued && texWarmup.pendingCount() > 0) {
        texWarmup.flushBatch(renderer, playing ? 4 : 16);
        if (texWarmup.pendingCount() === 0 && !shaderCompiledAfterLoad) {
          try {
            playerRig.setVisible(true);
            renderer.compile(scene, camera);
            if (allowShadows) {
              renderer.shadowMap.needsUpdate = true;
              renderer.render(scene, camera);
            }
          } catch {
            // Safe fallback if driver rejects compile pass
          } finally {
            if (!playing && currentMode === 'title') {
              playerRig.setVisible(false);
            }
          }
          shaderCompiledAfterLoad = true;
          emitLoad();
        }
      }

      const activePreset = presetRef.current;
      const staticKey = `${currentMode}:${playing}:${worldLoaded}:${charsLoaded}:${envLoaded}:${firstFrameRendered}:${lookAtSeaRef.current}`;
      if (!playing && isSoftwareGl && softwareStaticKey === staticKey) {
        afterDraw(tick);
        return;
      }

      // Title screen: scenic coastal orbit overlooking beach, ocean, village & green hilltop
      if (isTitleView) {
        const titleState = evaluateTsunamiState(0, activePreset);
        currentSky.copy(skyClear);
        currentFog.copy(fogClear);
        hemi.intensity = 0.88;
        sun.intensity = 1.9;
        world.ocean.update(visualTimeSec, titleState, currentFog, currentSky);
        audio.update(titleState, visualTimeSec, true);

        playerRig.setVisible(false);
        objBeaconMesh.visible = false;
        for (const c of chevronMeshes) {
          c.mesh.visible = false;
          c.halo.visible = false;
        }
        for (const r of trailRibbons) r.mesh.visible = false;
        for (let i = 0; i < npcs.length; i++) {
          const npc = npcs[i];
          npc.rig.setVisible(true);
          if (npc.marker) npc.marker.visible = false;
          npc.rig.root.position.set(
            npc.def.startX,
            getTsunamiTerrainHeight(npc.def.startX, npc.def.startZ),
            npc.def.startZ,
          );
        }

        const sway = Math.sin(visualTimeSec * 0.16);
        camera.position.set(
          15.5 + sway * 5.2,
          10.8 + Math.cos(visualTimeSec * 0.13) * 1.1,
          -5.5 + Math.cos(visualTimeSec * 0.14) * 3.0,
        );
        camera.lookAt(0, 4.6, 56);

        if (!isContextLost) {
          renderer.render(scene, camera);
          if (isSoftwareGl) softwareStaticKey = staticKey;
          if (!firstFrameRendered) {
            firstFrameRendered = true;
            emitLoad();
          }
        }
        if (isSoftwareGl) afterDraw(tick);
        else rafId = requestAnimationFrame(tick);
        return;
      }

      if (playing) {
        simTimeSec += rawDt;
        if (activeNpcBubble) {
          activeNpcBubble.ttl -= rawDt;
          if (activeNpcBubble.ttl <= 0) activeNpcBubble = null;
        }
      }

      const tsState = evaluateTsunamiState(simTimeSec, activePreset);

      // Helper to pick nearest un-safe task NPC for contextual dialogue
      const pickNearestCitizen = (requireUnrecruited: boolean) => {
        let best: NpcEntity | null = null;
        let bestDist = Infinity;
        for (const n of npcs) {
          if (!n.def.isTaskNpc || n.reachedSafe) continue;
          if (requireUnrecruited && n.recruited) continue;
          const d = Math.hypot(n.x - px, n.z - pz);
          if (d < bestDist) {
            bestDist = d;
            best = n;
          }
        }
        return best ?? npcs.find((n) => n.def.isTaskNpc) ?? npcs[0] ?? null;
      };

      // Phase transition announcements
      if (playing && tsState.phase !== lastPhase) {
        lastPhase = tsState.phase;
        if (tsState.phase === 'quake_alert') {
          const magAlert = resolveMagnitudeRadioAlert('tsunami', activePreset.magnitude);
          radio.setMagnitudeSeverity(magAlert.tier);
          radio.broadcast(
            `Gempa ${magAlert.label} di pantai! Waspada tsunami, bersiap naik ke bukit!`,
            'danger',
            'danger',
            8500,
            magAlert.messageKey,
          );
          const speaker = pickNearestCitizen(false);
          if (speaker) emitCitizenBubble(speaker, 'quake_alert', 'high');
        } else if (tsState.phase === 'receding') {
          radio.broadcast(
            'Air laut surut jauh! Ajak 6 warga dan lari naik ke bukit!',
            'danger',
            'chime',
            8500,
            'tsunamiReceding',
          );
          const speaker = pickNearestCitizen(true);
          if (speaker) emitCitizenBubble(speaker, 'receding_sea', 'high');
        } else if (tsState.phase === 'approaching') {
          radio.broadcast(
            'Gelombang tsunami mendekat! Terus lari naik ke bukit!',
            'danger',
            'danger',
            8500,
            'tsunamiApproaching',
          );
          const speaker = pickNearestCitizen(false);
          if (speaker) emitCitizenBubble(speaker, 'approaching_wave', 'high');
        } else if (tsState.phase === 'inundation') {
          radio.broadcast(
            'Tsunami menghantam pesisir! Naik ke Titik Kumpul Bukit!',
            'danger',
            'danger',
            8500,
            'tsunamiInundation',
          );
          const speaker = pickNearestCitizen(false);
          if (speaker) emitCitizenBubble(speaker, 'crowd_warning', 'high');
        }
      }

      // Lively ambient evacuating crowd callouts & subtle spatial panic audio cues
      if (
        playing &&
        (tsState.phase === 'receding' ||
          tsState.phase === 'approaching' ||
          tsState.phase === 'inundation')
      ) {
        if (simTimeSec >= nextCrowdBubbleAt && !activeNpcBubble) {
          let nearestCrowd: NpcEntity | null = null;
          let nearestCrowdDist = 20.0;
          for (const n of npcs) {
            if (n.def.isTaskNpc || n.reachedSafe) continue;
            const d = Math.hypot(n.x - px, n.z - pz);
            if (d < nearestCrowdDist) {
              nearestCrowdDist = d;
              nearestCrowd = n;
            }
          }
          if (nearestCrowd) {
            emitCitizenBubble(nearestCrowd, 'crowd_warning', 'normal', 3.8);
            nextCrowdBubbleAt = simTimeSec + (tsState.phase === 'receding' ? 12.5 : 9.5);
          } else {
            nextCrowdBubbleAt = simTimeSec + 4.0;
          }
        }

        if (simTimeSec >= nextCrowdAudioAt && !mutedRef.current) {
          let audioCrowd: NpcEntity | null = null;
          let audioDist = 15.0;
          for (const n of npcs) {
            if (n.def.isTaskNpc || n.reachedSafe || !n.evacuating) continue;
            const d = Math.hypot(n.x - px, n.z - pz);
            if (d < audioDist) {
              audioDist = d;
              audioCrowd = n;
            }
          }
          if (audioCrowd) {
            const pan = computeSpatialAudioPan(px, pz, camYaw, audioCrowd.x, audioCrowd.z);
            playNpcDialogCueMp3(tsState.phase === 'inundation' ? 'panicked' : 'urgent', {
              muted: mutedRef.current,
              pan,
            });
            nextCrowdAudioAt = simTimeSec + (tsState.phase === 'inundation' ? 6.5 : 9.0);
          } else {
            nextCrowdAudioAt = simTimeSec + 3.0;
          }
        }
      }

      currentSky.copy(skyClear).lerp(skyStorm, tsState.stormMood);
      currentFog.copy(fogClear).lerp(fogStorm, tsState.stormMood);
      hemi.intensity = 0.85 - tsState.stormMood * 0.25;
      sun.intensity = 1.85 - tsState.stormMood * 0.65;
      oceanRimLight.intensity = 0.42 - tsState.stormMood * 0.14;

      world.ocean.update(visualTimeSec, tsState, currentFog, currentSky);
      audio.update(tsState, visualTimeSec, !playing, health, activePreset.magnitude);

      // Consume shared HUD touch input deltas
      const ti = touchInputRef.current;
      if (playing && !isPinchingZoom && (ti.lookDeltaX !== 0 || ti.lookDeltaY !== 0)) {
        camYaw -= ti.lookDeltaX * 0.0055;
        camPitch = Math.max(0.08, Math.min(0.68, camPitch + ti.lookDeltaY * 0.0045));
        camSnapYawRef.current = null;
        lookAtSeaRef.current = Math.cos(camYaw) < -0.25;
      }
      ti.lookDeltaX = 0;
      ti.lookDeltaY = 0;

      if (ti.crouching !== prevTouchCrouch) {
        prevTouchCrouch = ti.crouching;
        crouchRef.current = ti.crouching;
      }
      if (ti.breachDoor && !prevTouchInteract) {
        interactTriggerRef.current = true;
      }
      prevTouchInteract = ti.breachDoor;

      let moveX = 0;
      let moveZ = 0;
      if (playing) {
        if (keys.has('KeyW') || keys.has('ArrowUp')) moveZ += 1;
        if (keys.has('KeyS') || keys.has('ArrowDown')) moveZ -= 1;
        if (keys.has('KeyA') || keys.has('ArrowLeft')) moveX -= 1;
        if (keys.has('KeyD') || keys.has('ArrowRight')) moveX += 1;
        moveX += ti.moveX;
        moveZ += ti.moveY;
      }

      const moveLen = Math.hypot(moveX, moveZ);
      const touchPushMag = Math.hypot(ti.moveX, ti.moveY);
      const isMoving = moveLen > 0.08;
      let isCrouching = crouchRef.current || keys.has('ControlLeft') || keys.has('ControlRight');
      const holdProtectPressed = playing && (keys.has('KeyE') || ti.holdAction);
      const wantsSprint =
        !isCrouching &&
        !holdProtectPressed &&
        (keys.has('ShiftLeft') || keys.has('ShiftRight') || touchPushMag > 0.88);
      const sprinting = wantsSprint && isMoving && focus > 4;

      // Focus/stamina drain while sprinting uphill, steady recovery when jogging/resting
      if (playing) {
        if (sprinting) {
          focus = Math.max(0, focus - rawDt * 12.5);
        } else {
          focus = Math.min(100, focus + rawDt * (isMoving ? 6.5 : 14));
        }
        if (focus < minFocus) minFocus = focus;
        if (tsState.phase === 'quake_alert' && (isCrouching || holdProtectPressed)) {
          protectedDuringQuake = true;
        }
        if (zoneLessonTimer > 0) {
          zoneLessonTimer = Math.max(0, zoneLessonTimer - rawDt);
          if (zoneLessonTimer <= 0) zoneLesson = null;
        }
      }

      if (playing) {
        standUpCooldown = Math.max(0, standUpCooldown - rawDt);

        // Jump physics [Space] / touch jump: stand up cleanly first if crouching (matching GameScene)
        const spaceDown = keys.has('Space');
        const jumpEdge = (spaceDown && !prevTouchJump) || ti.jumpRequested;
        if (jumpEdge) {
          if (prevIsCrouching || isCrouching) {
            crouchRef.current = false;
            ti.crouching = false;
            prevTouchCrouch = false;
            isCrouching = false;
            standUpCooldown = 0.22;
          } else if (standUpCooldown <= 0 && jumpY <= 0.01) {
            jumpVy = 5.6;
          }
        }
        prevTouchJump = spaceDown;
        if (ti.jumpRequested) ti.jumpRequested = false;
        prevIsCrouching = isCrouching;
        if (jumpY > 0 || jumpVy > 0) {
          jumpVy -= 15.8 * rawDt;
          jumpY += jumpVy * rawDt;
          if (jumpY <= 0) {
            jumpY = 0;
            jumpVy = 0;
          }
        }

        obstacleHitCooldown = Math.max(0, obstacleHitCooldown - rawDt);
        electricFlash = Math.max(0, electricFlash - rawDt * 2.5);
        damageFlash = Math.max(0, damageFlash - rawDt * 2.2);
      } else {
        if (ti.jumpRequested) ti.jumpRequested = false;
      }
      stumbling = false;

      _forward.set(Math.sin(camYaw), 0, Math.cos(camYaw));
      _right.set(-Math.cos(camYaw), 0, Math.sin(camYaw));

      let targetVx = 0;
      let targetVz = 0;
      if (isMoving) {
        const nx = moveX / Math.max(1, moveLen);
        const nz = moveZ / Math.max(1, moveLen);
        const speed = isCrouching ? 3.2 : holdProtectPressed ? 4.4 : sprinting ? 8.4 : 6.0;
        targetVx = (_forward.x * nz + _right.x * nx) * speed;
        targetVz = (_forward.z * nz + _right.z * nx) * speed;
        pYaw = dampAngleRad(pYaw, Math.atan2(-targetVx, -targetVz), 13, rawDt);
      }

      pVelX = THREE.MathUtils.damp(pVelX, targetVx, 11, rawDt);
      pVelZ = THREE.MathUtils.damp(pVelZ, targetVz, 11, rawDt);

      const obstaclesActive = tsState.phase !== 'normal_waves';
      const breakerRequired = isTsunamiBreakerRequired(activePreset.magnitude);

      // Step road cracks, ambient seismic dust & dynamic hillside/road collapses
      if (playing && tsState.quakeIntensity > 0.04) {
        tsunamiQuakeStress = Math.min(1, tsunamiQuakeStress + tsState.quakeIntensity * rawDt * 0.16);
      } else if (playing && obstaclesActive) {
        tsunamiQuakeStress = Math.max(tsunamiQuakeStress, 0.55);
      }
      tsunamiCracks.update(tsunamiQuakeStress, rawDt);
      tsunamiDust.updateAmbient(
        px,
        py,
        pz,
        4.2,
        tsState.quakeIntensity > 0.04 ? tsState.quakeIntensity * 0.9 : obstaclesActive ? 0.12 : 0,
        rawDt,
      );

      const activeDynBoxes: Array<{ minX: number; maxX: number; minZ: number; maxZ: number }> = [];
      for (const item of tsunamiDynVisuals) {
        const stepRes = stepDynamicCollapseEvent(item.ev, px, pz, playing && obstaclesActive, rawDt);
        if (stepRes.justTriggered) {
          item.vis.fallingGroup.visible = true;
          item.vis.detourGroup.visible = true;
          tsunamiDust.triggerBurst(item.cx, item.cy + 0.6, item.cz, 2.8);
          audio.playDebrisImpact(0.95);
          radio.broadcast(
            `${item.ev.hazardLabel ?? 'Longsor menutup sebagian jalan'}! Ambil ${item.ev.detourLabel}.`,
            'danger',
            'danger',
            4400,
            'tsunamiObsDanger',
          );
        }
        if (stepRes.justLanded) {
          tsunamiDust.triggerBurst(item.cx, item.cy + 0.35, item.cz, 3.4);
          audio.playDebrisImpact(0.8);
        }
        if (item.ev.state !== 'armed') {
          item.vis.fallingGroup.visible = true;
          item.vis.detourGroup.visible = true;
          item.vis.fallingGroup.position.y = (1 - item.ev.fallProgress) * 4.2;
          item.vis.detourGroup.position.y = 0.06 + Math.sin(visualTimeSec * 4.5) * 0.02;
          if (
            Math.hypot(px - item.ev.detourWaypoint.x, pz - item.ev.detourWaypoint.z) <= 2.6 &&
            !bypassedTsunamiDetours.has(item.ev.id)
          ) {
            bypassedTsunamiDetours.add(item.ev.id);
            const dp = projectWorldToMapNorm('tsunami', px, pz);
            routePoints = recordRoutePoint(routePoints, {
              t: simTimeSec,
              normX: dp.normX,
              normY: dp.normY,
              kind: 'detour',
              label: item.ev.detourLabel,
            });
          }
        }
        if (stepRes.isSolid) {
          activeDynBoxes.push(item.ev.blockerBox);
        }
      }
      if (playing && !finishHandledRef.current) {
        const tp = projectWorldToMapNorm('tsunami', px, pz);
        routePoints = recordRoutePoint(routePoints, {
          t: simTimeSec,
          normX: tp.normX,
          normY: tp.normY,
          kind: routePoints.length === 0 ? 'start' : isCrouching ? 'shelter' : 'move',
        });
      }

      const shelterColliders = isInsideVerticalShelterFootprint(px, pz, 1.4)
        ? getTsunamiVerticalShelterColliders(py)
        : [];
      const playerColliders = obstaclesActive
        ? [
            ...colliders,
            ...shelterColliders,
            ...getTsunamiSolidObstacleColliders(
              activePreset.magnitude,
              jumpY >= 0.28 || py >= TSUNAMI_VERTICAL_SHELTER.groundDeckY + 1.0,
              activeDynBoxes,
            ),
          ]
        : [...colliders, ...shelterColliders];
      const npcColliders = obstaclesActive
        ? [
            ...colliders,
            ...getTsunamiSolidObstacleColliders(activePreset.magnitude, false, activeDynBoxes),
          ]
        : colliders;

      const prevPx = px;
      const prevPz = pz;
      const resolvedP = stepTsunamiPosition(
        px,
        pz,
        px + pVelX * rawDt,
        pz + pVelZ * rawDt,
        0.58,
        playerColliders,
      );
      px = resolvedP.x;
      pz = resolvedP.z;
      const stepDist = Math.hypot(px - prevPx, pz - prevPz);
      if (playing && stepDist > 0.001 && stepDist < 5) {
        const nextDist = distanceTraveled + stepDist;
        splitTimes = recordSplitPoint(splitTimes, distanceTraveled, nextDist, simTimeSec, 20);
        distanceTraveled = nextDist;
      }
      py = getTsunamiWalkableSurfaceY(px, pz, py);
      if (py > maxElevationM) maxElevationM = py;
      if (playing) {
        if (tsState.phase === 'quake_alert' || tsState.phase === 'receding') {
          triggerZoneLesson('pantai_rawan');
        }
        if (isInsideVerticalShelterFootprint(px, pz, 0.5) && py >= TSUNAMI_VERTICAL_SHELTER.groundDeckY + 0.5) {
          triggerZoneLesson('evakuasi_vertikal');
        } else if (pz >= TSUNAMI_WORLD.coastalRoadStartZ && pz < TSUNAMI_WORLD.hillStartZ) {
          triggerZoneLesson('jalan_evakuasi');
        } else if (pz >= TSUNAMI_WORLD.hillStartZ && py < activePreset.safeElevationM) {
          triggerZoneLesson('lereng_menanjak');
        } else if (py >= activePreset.safeElevationM) {
          triggerZoneLesson('bukit_aman');
        }
      }

      const activeProtocolStations = getActiveTsunamiProtocolStations(activePreset.magnitude);
      const activeMitigationTasks = getActiveTsunamiMitigationTasks(activePreset.magnitude);
      const activeMitProfile = getTsunamiMitigationProfile(activePreset.magnitude);
      world.updateObstacles({
        timeSec: visualTimeSec,
        active: obstaclesActive,
        breakerCut: breakerCut || !breakerRequired,
        usedMedkitIds,
        completedProtocolIds,
        completedMitigationIds,
        stormMood: tsState.stormMood,
        activeMagnitude: activePreset.magnitude,
      });

      const isTouchNow = isMobileTouchLayout();
      const magDmgMul =
        activePreset.magnitude >= 9.0
          ? 1.25
          : activePreset.magnitude >= 8.0
            ? 1.1
            : 1.0;

      // Evaluate obstacles (jump/crouch/danger) & coastal breaker / medkit interactions
      activeObstacleCue =
        tsState.phase === 'quake_alert' && !isCrouching ? 'crouch' : null;
      if (playing && obstaclesActive) {
        for (const obs of TSUNAMI_OBSTACLES) {
          if (activePreset.magnitude < obs.minMagnitude) continue;
          if (obs.clearedByBreaker && (breakerCut || !breakerRequired)) continue;
          const obsGroundY = getTsunamiTerrainHeight(obs.x, obs.z);
          if (py > obsGroundY + 2.2) continue;
          const dx = Math.abs(px - obs.x);
          const dz = Math.abs(pz - obs.z);
          const inside = dx <= obs.w * 0.5 + 0.25 && dz <= obs.d * 0.5 + 0.25;
          const near = dx <= obs.w * 0.5 + 2.4 && dz <= obs.d * 0.5 + 2.4;
          if (near && !activeObstacleCue) activeObstacleCue = obs.kind;
          if (inside && obstacleHitCooldown <= 0) {
            if (obs.kind === 'jump' && jumpY < 0.35) {
              obstacleHitCooldown = 1.4;
              stumbling = true;
              damageFlash = 0.55;
              health = Math.max(10, health - Math.round(5 * magDmgMul));
              const mp = projectWorldToMapNorm('tsunami', px, pz);
              const tmResJ = recordRouteMistakeWithTrail(routeMistakes, routePoints, {
                id: `tm_${Math.round(simTimeSec * 10)}_j`,
                t: simTimeSec,
                normX: mp.normX,
                normY: mp.normY,
                floorLabel: 'Jalur Evakuasi',
                kind: 'obstacle',
                title: `Tersandung ${obs.label.replace(/\s*\([^)]+\)/g, '')}`,
                tip: 'Lompati atau memutari rintangan saat berlari ke bukit.',
                severity: 'medium',
              });
              routeMistakes = tmResJ.mistakes;
              routePoints = tmResJ.points;
              audio.playDebrisImpact(0.65);
              radio.broadcast(
                isTouchNow
                  ? `Tersandung ${obs.label.replace(/\s*\([^)]+\)/g, '')}! Ketuk tombol Lompat.`
                  : `Tersandung ${obs.label}! Tekan [Space] untuk melompat.`,
                'danger',
                'squelch',
                3000,
                'tsunamiObsJump',
              );
            } else if (obs.kind === 'crouch' && !isCrouching) {
              obstacleHitCooldown = 1.5;
              electricFlash = 0.85;
              damageFlash = 0.65;
              health = Math.max(10, health - Math.round(8 * magDmgMul));
              const mp = projectWorldToMapNorm('tsunami', px, pz);
              const tmResC = recordRouteMistakeWithTrail(routeMistakes, routePoints, {
                id: `tm_${Math.round(simTimeSec * 10)}_c`,
                t: simTimeSec,
                normX: mp.normX,
                normY: mp.normY,
                floorLabel: 'Jalur Pantai',
                kind: 'hazard',
                title: 'Terkena kabel listrik pantai',
                tip: 'Merunduk di bawah kabel atau putus panel listrik terlebih dahulu.',
                severity: 'high',
              });
              routeMistakes = tmResC.mistakes;
              routePoints = tmResC.points;
              audio.playElectricZap();
              radio.broadcast(
                isTouchNow
                  ? 'Terkena kabel listrik pantai! Ketuk Merunduk atau matikan panel listrik.'
                  : 'Terkena kabel listrik pantai! Merunduk [C] atau matikan panel listrik.',
                'danger',
                'danger',
                3400,
                'tsunamiObsCrouch',
              );
            } else if (obs.kind === 'danger' && jumpY < 0.3) {
              obstacleHitCooldown = 1.3;
              damageFlash = holdProtectPressed ? 0.25 : 0.45;
              health = Math.max(10, health - Math.round((holdProtectPressed ? 2 : 4) * magDmgMul));
              const mp = projectWorldToMapNorm('tsunami', px, pz);
              const tmResD = recordRouteMistakeWithTrail(routeMistakes, routePoints, {
                id: `tm_${Math.round(simTimeSec * 10)}_d`,
                t: simTimeSec,
                normX: mp.normX,
                normY: mp.normY,
                floorLabel: 'Jalur Evakuasi',
                kind: 'damage',
                title: `Terkena ${obs.label.replace(/\s*\([^)]+\)/g, '')}`,
                tip: 'Gunakan jalur alternatif di sisi jalan yang terbuka.',
                severity: holdProtectPressed ? 'medium' : 'high',
              });
              routeMistakes = tmResD.mistakes;
              routePoints = tmResD.points;
              radio.broadcast(
                isTouchNow
                  ? `Hati-hati ${obs.label.replace(/\s*\([^)]+\)/g, '')}! Hindari atau lompati.`
                  : `Hati-hati ${obs.label}! Hindari atau lompati [Space].`,
                'danger',
                'squelch',
                2800,
                'tsunamiObsDanger',
              );
            }
          }
        }
      }

      // Update billowing smoke on damaged houses & sparking electric arcs on live snapped utility poles
      const activeSmokeIdsTs = new Set<string>();
      const activeArcIdsTs = new Set<string>();
      if (obstaclesActive) {
        for (const s of debrisSmokeSources) {
          const def = TSUNAMI_OBSTACLES.find((o) => o.id === s.id);
          if (def && activePreset.magnitude >= def.minMagnitude) activeSmokeIdsTs.add(s.id);
        }
        if (breakerRequired && !breakerCut) {
          for (const a of poleArcSources) {
            const def = TSUNAMI_OBSTACLES.find((o) => o.id === a.id);
            if (def && activePreset.magnitude >= def.minMagnitude) activeArcIdsTs.add(a.id);
          }
        }
      }
      tsunamiSmoke.update(activeSmokeIdsTs, visualTimeSec, rawDt);
      tsunamiArcs.update(activeArcIdsTs, visualTimeSec);

      const waterYAtPlayer = getTsunamiWaterSurfaceY(px, pz, tsState, visualTimeSec);
      const inWater = waterYAtPlayer !== null && waterYAtPlayer > py + 0.45;

      playerRig.setVisible(true);
      playerRig.root.position.set(px, py + jumpY, pz);
      playerRig.root.rotation.y = pYaw;
      const pSpeed = Math.hypot(pVelX, pVelZ);
      if (actionPulseTimer > 0) {
        actionPulseTimer = Math.max(0, actionPulseTimer - rawDt);
      }
      const tsPulseActive = actionPulseTimer > 0 && !isCrouching && jumpY <= 0.08;
      const tsPulseProgress =
        tsPulseActive && actionPulseDur > 0
          ? Math.max(0, Math.min(1, 1 - actionPulseTimer / actionPulseDur))
          : undefined;
      playerRig.update({
        dt: rawDt,
        speed: pSpeed,
        isMoving: pSpeed > 0.12,
        isAirborne: jumpY > 0.08,
        jumpPhase: jumpY > 0.08 ? THREE.MathUtils.clamp(0.5 - (jumpVy / 5.6) * 0.5, 0, 1) : undefined,
        stumbling: stumbling || inWater,
        isEscorting: npcs.some((n) => n.def.isTaskNpc && n.recruited && !n.reachedSafe),
        isCrouching,
        inShelter: false,
        isHoldingOn: false,
        isProtectingHead: holdProtectPressed,
        isPushingDoor: tsPulseActive,
        actionPose: tsPulseActive ? actionPulsePose : undefined,
        actionProgress: tsPulseProgress,
        breachPulse: visualTimeSec * 2.1,
        shakeIntensity: tsState.quakeIntensity,
      });

      if (playing && inWater && tsState.phase !== 'normal_waves') {
        const depth = Math.max(0, (waterYAtPlayer ?? py) - py);
        health = Math.max(0, health - rawDt * (10 + depth * 6.5));
        waterWarnTimer += rawDt;
        if (waterWarnTimer > 2.2) {
          waterWarnTimer = 0;
          radio.broadcast(
            'Kamu terkena arus tsunami! Segera lari ke tempat lebih tinggi!',
            'danger',
            'danger',
            6000,
            'tsunamiWaterWarn',
          );
        }
      }
      if (inWater !== lastInWaterUi) {
        lastInWaterUi = inWater;
        setQuizUi((prev) => ({ ...prev, inWater }));
      }

      if (playing && !quizOpenRef.current) {
        for (const q of TSUNAMI_QUIZ_BANK) {
          if (!completedQuizIdsRef.current.has(q.id) && pz >= q.triggerZ) {
            const picked = pickTsunamiQuiz(q.id, Math.random) ?? q;
            completedQuizIdsRef.current.add(q.id);
            quizOpenRef.current = true;
            quizAnswerLockRef.current = false;
            if (document.pointerLockElement) {
              try {
                document.exitPointerLock?.();
              } catch {
                // ignore
              }
            }
            audio.pause();
            radio.setPaused(true);
            const shuffled = shuffleQuizOptions(
              {
                floor: 'floor1',
                title: picked.title,
                question: picked.question,
                options: picked.options,
                correctIndex: picked.correctIndex,
                explanation: picked.explanation,
              },
              Math.random,
            );
            const nextQuiz = { ...shuffled, quizId: q.id };
            activeQuizRef.current = nextQuiz;
            setQuizUi((prev) => ({
              ...prev,
              activeQuiz: nextQuiz,
              quizFeedback: null,
            }));
            break;
          }
        }
      }

      let nearestTask: NpcEntity | null = null;
      let nearestDist = 4.6;
      let taskSaved = 0;
      let taskRecruitedCount = 0;
      let crowdSafe = 0;

      for (let npcIdx = 0; npcIdx < npcs.length; npcIdx++) {
        const npc = npcs[npcIdx];
        npc.rig.setVisible(true);
        const safeX = TSUNAMI_WORLD.safeZoneCenter.x + npc.def.safeOffsetX;
        const safeZ = TSUNAMI_WORLD.safeZoneCenter.z + npc.def.safeOffsetZ;
        const distToSafe = Math.hypot(npc.x - safeX, npc.z - safeZ);

        if (npc.def.isTaskNpc) {
          const distP = Math.hypot(npc.x - px, npc.z - pz);
          if (!npc.recruited && Math.abs(npc.y - py) <= 3.5 && distP < nearestDist) {
            nearestDist = distP;
            nearestTask = npc;
          }
          if (npc.recruited) {
            taskRecruitedCount += 1;
            if (distToSafe < 6.0 || npc.z >= 142) {
              if (!npc.reachedSafe) {
                npc.reachedSafe = true;
                emitCitizenBubble(npc, 'reached_hill', 'normal');
              }
              taskSaved += 1;
            }
          }
        } else {
          if (tsState.crowdEvacuating && !npc.reachedSafe) {
            if (npc.reactionElapsed < npc.reactionDelay) {
              npc.reactionElapsed += rawDt;
              // Brief startled look uphill before breaking into a sprint
              const uphillYaw = Math.atan2(-(safeX - npc.x), -(safeZ - npc.z));
              npc.yaw = dampAngleRad(npc.yaw, uphillYaw, 7.5, rawDt);
            } else {
              npc.evacuating = true;
            }
          }
          if (distToSafe < 5.8) {
            npc.reachedSafe = true;
          }
          if (npc.reachedSafe) crowdSafe += 1;
        }

        let nVx = 0;
        let nVz = 0;
        if (playing) {
          if (npc.reachedSafe) {
            // Smoothly fan out to assigned Bukit Aman assembly slot and ease to a natural stop
            const slotDx = npc.assemblySlotX - npc.x;
            const slotDz = npc.assemblySlotZ - npc.z;
            const slotDist = Math.hypot(slotDx, slotDz);
            if (slotDist > 0.36) {
              const decel = computeArrivalDecelFactor(slotDist, 2.8, 0.34);
              const settleSpd = Math.min(npc.def.runSpeed * 0.72, 3.1) * Math.max(0.26, decel);
              nVx = (slotDx / slotDist) * settleSpd;
              nVz = (slotDz / slotDist) * settleSpd;
            } else {
              npc.yaw = dampAngleRad(npc.yaw, npc.assemblyFaceYaw, 4.5, rawDt);
            }
          } else if (npc.recruited || (!npc.def.isTaskNpc && npc.evacuating)) {
            const nextZ = Math.min(npc.assemblySlotZ, npc.z + 11.5);
            const weaveOffset = computeCrowdLateralWeave(
              npc.wanderSeed,
              visualTimeSec,
              2.25,
              npc.stuckTimer ? Math.min(1, npc.stuckTimer) : 0,
            );
            let targetX =
              nextZ >= TSUNAMI_WORLD.hillTopStartZ
                ? npc.assemblySlotX
                : getEvacRoadCenterX(nextZ) + weaveOffset;
            // Steer around any active dynamic road landslide via the clear opposite branch
            for (const item of tsunamiDynVisuals) {
              if (
                (item.ev.state === 'blocked' || item.ev.fallProgress >= 0.45) &&
                npc.z < item.ev.detourWaypoint.z + 2 &&
                nextZ > item.ev.detourWaypoint.z - 5
              ) {
                targetX = item.ev.detourWaypoint.x;
                break;
              }
            }
            const dx = targetX - npc.x;
            const dz = nextZ - npc.z;
            const d = Math.hypot(dx, dz);
            if (d > 0.4) {
              // Subtle individual sprint surge wave makes fleeing crowd look alive instead of uniform
              const surge = 1 + Math.sin(visualTimeSec * 0.85 + npc.wanderSeed * 1.4) * 0.08;
              const urgencyBoost = tsState.phase === 'approaching' || tsState.phase === 'inundation' ? 1.09 : 1.0;
              const runSpd = npc.def.runSpeed * surge * urgencyBoost;
              nVx = (dx / d) * runSpd;
              nVz = (dz / d) * runSpd;
            }
          } else if (tsState.phase === 'normal_waves') {
            const wAngle = visualTimeSec * 0.45 + npc.wanderSeed;
            nVx = Math.cos(wAngle) * 0.35;
            nVz = Math.sin(wAngle) * 0.25;
          }
        }

        const nSpeed = Math.hypot(nVx, nVz);
        npc.targetSpeed = nSpeed;
        if (nSpeed > 0.05) {
          const steeredN = steerTsunamiNpcStep(
            npc.x,
            npc.z,
            nVx,
            nVz,
            rawDt,
            0.52,
            npcColliders,
            npc.steerBias ?? (npcIdx % 2 === 0 ? 1 : -1),
          );
          npc.x = steeredN.x;
          npc.z = steeredN.z;
          npc.steerBias = steeredN.steerBias;
          if (steeredN.movedDist > 0.002) {
            npc.yaw = dampAngleRad(npc.yaw, Math.atan2(-steeredN.steerX, -steeredN.steerZ), 11.5, rawDt);
          }
          const expectedStep = nSpeed * rawDt;
          if (playing && steeredN.movedDist < expectedStep * 0.28) {
            npc.stuckTimer = (npc.stuckTimer ?? 0) + rawDt;
            if (npc.stuckTimer > 0.7) {
              npc.steerBias = (npc.steerBias ?? 1) === 1 ? -1 : 1;
            }
            if (npc.stuckTimer > 1.7 && !npc.reachedSafe) {
              const recZ = Math.min(npc.assemblySlotZ, npc.z + 2.5);
              const recX = getEvacRoadCenterX(recZ);
              const safeRec = resolveTsunamiCollision(recX, recZ, 0.52, npcColliders);
              npc.x = safeRec.x;
              npc.z = safeRec.z;
              npc.stuckTimer = 0;
            }
          } else {
            npc.stuckTimer = Math.max(0, (npc.stuckTimer ?? 0) - rawDt * 1.5);
          }
          npc.movedDist = steeredN.movedDist;
          npc.lastSpeed = steeredN.movedDist / Math.max(1e-3, rawDt);
        } else {
          npc.movedDist = 0;
          npc.lastSpeed = 0;
        }
      }

      // Solid body-to-body separation across Player and all NPCs at the same elevation, then swept re-clamp
      const tsActors = [
        { x: px, z: pz, y: py, radius: 0.58, immovable: false },
        ...npcs.map((n) => ({ x: n.x, z: n.z, y: n.y, radius: 0.52, immovable: false })),
      ];
      resolveActorSeparation(tsActors, 2.5);
      const clampedTsPlayer = stepTsunamiPosition(
        px,
        pz,
        tsActors[0].x,
        tsActors[0].z,
        0.58,
        playerColliders,
      );
      px = clampedTsPlayer.x;
      pz = clampedTsPlayer.z;
      py = getTsunamiWalkableSurfaceY(px, pz, py);
      if (py > maxElevationM) maxElevationM = py;

      for (let npcIdx = 0; npcIdx < npcs.length; npcIdx++) {
        const npc = npcs[npcIdx];
        const clampedTsNpc = stepTsunamiPosition(
          npc.x,
          npc.z,
          tsActors[npcIdx + 1].x,
          tsActors[npcIdx + 1].z,
          0.52,
          npcColliders,
        );
        npc.x = clampedTsNpc.x;
        npc.z = clampedTsNpc.z;
        npc.y = getTsunamiTerrainHeight(npc.x, npc.z);

        if (npc.marker) {
          npc.marker.position.y = 2.4 + Math.sin(visualTimeSec * 3.2 + npc.wanderSeed) * 0.14;
          npc.marker.rotation.y = visualTimeSec * 1.8;
          npc.marker.material = npc.recruited ? markerMatJoined : markerMatReady;
          npc.marker.visible = !npc.reachedSafe;
        }

        const farDistFromPlayer = Math.hypot(npc.x - px, npc.z - pz);
        let citizenPanicVal = npc.evacuating && !npc.reachedSafe ? 78 : 35;
        if (playing && npc.def.isTaskNpc) {
          const rLbl = npc.def.roleLabel.toLowerCase();
          const citizenRole = rLbl.includes('lansia')
            ? 'senior'
            : rLbl.includes('anak')
              ? 'panicked'
              : 'worker';
          const curP = npcPanicLevels.get(npc.def.id) ?? (citizenRole === 'panicked' ? 72 : 44);
          citizenPanicVal = computeNpcPanicStep({
            current: curP,
            role: citizenRole,
            quakeIntensity: tsState.quakeIntensity,
            aftershockActive: tsState.phase === 'approaching' || tsState.phase === 'inundation',
            inSafeZone: npc.reachedSafe,
            nearHazard: tsState.phase === 'approaching' || tsState.phase === 'inundation',
            playerDist: farDistFromPlayer,
            isRescued: npc.recruited,
            dt: rawDt,
          });
          npcPanicLevels.set(npc.def.id, citizenPanicVal);
        }

        const tsMotion = stepNpcVisualMotion(npc.visState, {
          rawX: npc.x,
          rawY: npc.y,
          rawZ: npc.z,
          rawYaw: npc.yaw,
          dt: rawDt,
          moved: (npc.movedDist ?? 0) > 0.002,
          actualMovedDist: npc.movedDist ?? 0,
          targetSpeed: npc.targetSpeed ?? 0,
          panicLevel: citizenPanicVal,
          isEvacuating: (npc.evacuating || npc.recruited) && !npc.reachedSafe,
          isInjured: false,
          inSafeZone: npc.reachedSafe,
          posLambda: 15.0,
          yawLambda: 12.0,
          warpThreshold: 5.5,
        });
        npc.visState = tsMotion.state;
        npc.rig.root.position.set(tsMotion.state.x, tsMotion.state.y, tsMotion.state.z);
        npc.rig.root.rotation.y = tsMotion.state.yaw;

        // Measure terrain incline along forward facing vector so uphill sprinters lean naturally
        const fwdX = -Math.sin(tsMotion.state.yaw);
        const fwdZ = -Math.cos(tsMotion.state.yaw);
        const aheadY = getTsunamiTerrainHeight(npc.x + fwdX * 0.85, npc.z + fwdZ * 0.85);
        const slopeGrade = THREE.MathUtils.clamp((aheadY - npc.y) / 0.85, -0.35, 0.45);

        const skipRemoteRigAnim =
          isMobile && !npc.def.isTaskNpc && farDistFromPlayer > 16 && frameCount % 2 !== npcIdx % 2;
        if (!skipRemoteRigAnim) {
          npc.rig.update({
            dt: isMobile && !npc.def.isTaskNpc && farDistFromPlayer > 16 ? rawDt * 2 : rawDt,
            speed: tsMotion.state.speed,
            isMoving: tsMotion.isMoving,
            isAirborne: false,
            stumbling: false,
            isCrouching: !npc.recruited && !npc.evacuating && tsState.quakeIntensity > 0.35,
            inShelter: false,
            isHoldingOn: false,
            isProtectingHead:
              (!npc.recruited && !npc.evacuating && tsState.quakeIntensity > 0.35) ||
              (npc.def.isTaskNpc && !npc.reachedSafe && citizenPanicVal >= 68),
            isPushingDoor: false,
            breachPulse: 0,
            shakeIntensity: tsState.quakeIntensity,
            urgency: tsMotion.urgency,
            turnRate: tsMotion.turnRate,
            slopeGrade,
          });
        }
      }

      // Interact check: NPC recruit, Coastal Breaker shut-off, or Medkit pickup
      let nearBreaker = false;
      if (breakerRequired && !breakerCut && tsState.phase !== 'normal_waves') {
        const distBreaker = Math.hypot(
          px - TSUNAMI_COASTAL_BREAKER.x,
          pz - TSUNAMI_COASTAL_BREAKER.z,
        );
        const breakerElevOk =
          Math.abs(py - getTsunamiTerrainHeight(TSUNAMI_COASTAL_BREAKER.x, TSUNAMI_COASTAL_BREAKER.z)) <= 3.5;
        nearBreaker = breakerElevOk && distBreaker <= 2.4;
        if (!breakerWarningEmitted && breakerElevOk && distBreaker <= 9.5 && playing) {
          breakerWarningEmitted = true;
          const warnSpeaker = pickNearestCitizen(false);
          if (warnSpeaker) emitCitizenBubble(warnSpeaker, 'breaker_warning', 'high');
        }
      }
      if (!tesBubbleEmitted && playing && tsState.phase !== 'normal_waves') {
        const distTesEntry = Math.hypot(
          px - TSUNAMI_VERTICAL_SHELTER.entryCenter.x,
          pz - TSUNAMI_VERTICAL_SHELTER.entryCenter.z,
        );
        if (distTesEntry <= 12.5) {
          tesBubbleEmitted = true;
          const tesSpeaker = pickNearestCitizen(false);
          if (tesSpeaker) emitCitizenBubble(tesSpeaker, 'tes_shelter', 'high', 4.6);
        }
      }
      let nearMedkit: (typeof TSUNAMI_MEDKITS)[number] | null = null;
      for (const mk of TSUNAMI_MEDKITS) {
        if (usedMedkitIds.has(mk.id)) continue;
        const medkitElevOk = Math.abs(py - getTsunamiTerrainHeight(mk.x, mk.z)) <= 3.5;
        if (medkitElevOk && Math.hypot(px - mk.x, pz - mk.z) <= 2.2) {
          nearMedkit = mk;
          break;
        }
      }
      let nearProtocol: (typeof TSUNAMI_PROTOCOL_STATIONS)[number] | null = null;
      if (tsState.phase !== 'normal_waves') {
        for (const st of activeProtocolStations) {
          if (completedProtocolIds.has(st.id)) continue;
          const protoElevOk = Math.abs(py - getTsunamiTerrainHeight(st.x, st.z)) <= 3.5;
          if (protoElevOk && Math.hypot(px - st.x, pz - st.z) <= 2.75) {
            nearProtocol = st;
            break;
          }
        }
      }
      let nearMitigation: (typeof TSUNAMI_MITIGATION_TASKS)[number] | null = null;
      if (tsState.phase !== 'normal_waves') {
        for (const mt of activeMitigationTasks) {
          if (completedMitigationIds.has(mt.id)) continue;
          const elevOk =
            mt.elevationY === undefined || Math.abs(py - mt.elevationY) <= 2.2;
          if (elevOk && Math.hypot(px - mt.x, pz - mt.z) <= 2.95) {
            nearMitigation = mt;
            break;
          }
        }
      }

      if (interactKeyEdgeRef.current && (nearBreaker || nearProtocol || nearMitigation || nearMedkit || nearestTask)) {
        interactTriggerRef.current = true;
      }
      interactKeyEdgeRef.current = false;

      if (interactTriggerRef.current) {
        if (nearBreaker) {
          breakerCut = true;
          actionPulsePose = 'flip_switch';
          actionPulseDur = 0.80;
          actionPulseTimer = 0.80;
          audio.playChime('quiz_ok');
          radio.broadcast(
            'Panel listrik pantai diputus.',
            'safe',
            'chime',
            5000,
            'tsunamiBreakerOff',
          );
        } else if (nearProtocol) {
          completedProtocolIds.add(nearProtocol.id);
          focus = Math.min(100, focus + nearProtocol.focusBonus);
          if (nearProtocol.healthBonus > 0) {
            health = Math.min(100, health + nearProtocol.healthBonus);
            medkitHealedAt = Date.now();
          }
          actionPulsePose =
            nearProtocol.visualType === 'go_bag'
              ? 'use_medkit'
              : nearProtocol.visualType === 'evac_sign'
                ? 'help_npc'
                : 'flip_switch';
          actionPulseDur = 0.85;
          actionPulseTimer = 0.85;
          if (nearProtocol.visualType === 'siren') {
            audio.playChime('quiz_ok');
            for (const cit of npcs) {
              if (!cit.def.isTaskNpc) continue;
              const prevP = npcPanicLevels.get(cit.def.id);
              if (prevP !== undefined) {
                npcPanicLevels.set(cit.def.id, applyPlayerCalmAction(prevP));
              }
            }
          } else if (nearProtocol.visualType === 'go_bag') {
            audio.playChime('medkit');
          } else {
            audio.playChime('quiz_ok');
          }
          radio.broadcast(
            nearProtocol.radioDoneMessage,
            'safe',
            'chime',
            5200,
          );
        } else if (nearMitigation) {
          completedMitigationIds.add(nearMitigation.id);
          focus = Math.min(100, focus + nearMitigation.focusBonus);
          if (nearMitigation.healthBonus > 0) {
            health = Math.min(100, health + nearMitigation.healthBonus);
            medkitHealedAt = Date.now();
          }
          actionPulsePose =
            nearMitigation.visualType === 'life_jacket'
              ? 'use_medkit'
              : nearMitigation.visualType === 'neighbor_door'
                ? 'help_npc'
                : 'flip_switch';
          actionPulseDur = 0.85;
          actionPulseTimer = 0.85;
          audio.playChime(nearMitigation.healthBonus > 0 ? 'medkit' : 'quiz_ok');
          radio.broadcast(
            nearMitigation.radioDoneMessage,
            'safe',
            'chime',
            5200,
          );
        } else if (nearMedkit) {
          usedMedkitIds.add(nearMedkit.id);
          health = Math.min(100, health + 25);
          medkitHealedAt = Date.now();
          actionPulsePose = 'use_medkit';
          actionPulseDur = 1.05;
          actionPulseTimer = 1.05;
          audio.playChime('medkit');
          let nearestRelievedCit: NpcEntity | null = null;
          let nearestRelievedDist = 12.0;
          for (const cit of npcs) {
            if (!cit.def.isTaskNpc) continue;
            const dCit = Math.hypot(px - cit.x, pz - cit.z);
            if (cit.recruited || dCit <= 12.0) {
              const prevP = npcPanicLevels.get(cit.def.id);
              if (prevP !== undefined) {
                npcPanicLevels.set(cit.def.id, applyPlayerCalmAction(prevP));
              }
            }
            if (cit.recruited && !cit.reachedSafe && dCit < nearestRelievedDist) {
              nearestRelievedDist = dCit;
              nearestRelievedCit = cit;
            }
          }
          if (nearestRelievedCit) {
            const reliefLine = pickMedkitReliefLine(bubbleSeed++);
            lastBubbleGlobalSec = simTimeSec;
            lastBubbleByNpc.set(nearestRelievedCit.def.id, simTimeSec);
            activeNpcBubble = {
              npcId: nearestRelievedCit.def.id,
              speaker: nearestRelievedCit.def.name,
              roleLabel: nearestRelievedCit.def.roleLabel,
              emotion: reliefLine.emotion,
              text: reliefLine.text,
              ttl: 3.6,
            };
            playNpcDialogCueMp3('relieved', {
              muted: mutedRef.current,
              pan: computeSpatialAudioPan(px, pz, camYaw, nearestRelievedCit.x, nearestRelievedCit.z),
            });
          }
          radio.broadcast(
            `${nearMedkit.label} digunakan (+25 HP).`,
            'safe',
            'chime',
            3600,
            'tsunamiMedkitUsed',
          );
        } else if (nearestTask) {
          nearestTask.recruited = true;
          npcPanicLevels.set(
            nearestTask.def.id,
            applyPlayerCalmAction(npcPanicLevels.get(nearestTask.def.id) ?? 68),
          );
          actionPulsePose = 'help_npc';
          actionPulseDur = 0.95;
          actionPulseTimer = 0.95;
          audio.playChime('rescue');
          emitCitizenBubble(nearestTask, 'joined', 'high');
          radio.broadcast(
            `${nearestTask.def.name} diselamatkan! Sedang lari mandiri ke titik kumpul puncak bukit.`,
            'safe',
            'squelch',
            5500,
            'tsunamiNpcJoined',
          );
        }
      }
      interactTriggerRef.current = false;

      const distToHill = Math.max(
        0,
        Math.round(
          Math.hypot(
            px - TSUNAMI_WORLD.safeZoneCenter.x,
            pz - TSUNAMI_WORLD.safeZoneCenter.z,
          ) -
            TSUNAMI_WORLD.safeZoneRadius +
            2,
        ),
      );

      if (camSnapYawRef.current !== null) {
        const diff = Math.atan2(
          Math.sin(camSnapYawRef.current - camYaw),
          Math.cos(camSnapYawRef.current - camYaw),
        );
        if (Math.abs(diff) < 0.015) {
          camYaw = camSnapYawRef.current;
          camSnapYawRef.current = null;
        } else {
          camYaw += diff * Math.min(1, rawDt * 8.5);
        }
      }

      // Colorblind-safe NPC marker tint sync
      const readyHex = colorblindModeRef.current ? 0xe69f00 : 0xf59e0b;
      const joinedHex = colorblindModeRef.current ? 0x56b4e9 : 0x22c55e;
      if (markerMatReady.color.getHex() !== readyHex) {
        markerMatReady.color.setHex(readyHex);
        markerMatReady.emissive.setHex(readyHex);
      }
      if (markerMatJoined.color.getHex() !== joinedHex) {
        markerMatJoined.color.setHex(joinedHex);
        markerMatJoined.emissive.setHex(joinedHex);
      }

      const focusBlur = focus < 40 ? THREE.MathUtils.clamp((40 - focus) / 40, 0, 1) : 0;
      const panicRoll = focusBlur > 0.02 ? Math.sin(visualTimeSec * 2.8) * 0.02 * focusBlur : 0;
      const panicPitch = focusBlur > 0.02 ? Math.cos(visualTimeSec * 2.1) * 0.012 * focusBlur : 0;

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
      const isFirstPerson = cameraModeRef.current === 'first' && !lookAtSeaRef.current;
      const inTesNow = isInsideVerticalShelterFootprint(px, pz, 0.8);
      const tesFloorKey = getTsunamiShelterFloorKey(inTesNow, py);
      stepCameraTransition(tsCamTransition, {
        mode: isFirstPerson ? 'first' : 'third',
        targetElevationY: py,
        floorKey: tesFloorKey,
        dt: rawDt,
        snap: !tsCamInit,
        slopeFollowLambda: 18,
      });
      tsCamBlend = tsCamTransition.perspectiveBlend;
      const isPerspectiveBlending = tsCamTransition.isPerspectiveTransitioning;
      const tsCamBaseY = tsCamTransition.cameraElevationY + tsCamTransition.floorTransitionArcY;
      const tsShake = computeLayeredCameraShake(
        visualTimeSec,
        tsState.quakeIntensity,
        Math.min(0.88, tsState.quakeIntensity * 0.65),
        activePreset.magnitude,
        1,
      );
      const baseFov = THREE.MathUtils.lerp(72, 64, tsCamBlend);
      const targetFov = THREE.MathUtils.clamp(
        baseFov + (camZoom - 1.0) * 12 - focusBlur * 4 + tsShake.fovDelta,
        48,
        92,
      );
      if (Math.abs(camera.fov - targetFov) > 0.08) {
        camera.fov = dampScalarExp(camera.fov, targetFov, 8.5, rawDt);
        camera.updateProjectionMatrix();
      }
      const shakeX = tsShake.offsetX * 1.4;
      const shakeY = tsShake.offsetY * 1.3;
      const shakeZ = tsShake.offsetZ * 1.2;

      // 1P camera pose
      tsCrouchCamBlend = dampScalarExp(
        tsCrouchCamBlend,
        isCrouching ? 1 : 0,
        isCrouching ? 6.8 : 5.4,
        rawDt,
      );
      const eyeY = tsCamBaseY + jumpY + THREE.MathUtils.lerp(1.62, 0.92, tsCrouchCamBlend);
      _ts1pPos.set(px, eyeY, pz);
      _ts1pLook.set(
        px + Math.sin(camYaw) * 6,
        eyeY - Math.sin(camPitch - 0.16) * 4 + panicPitch * 3,
        pz + Math.cos(camYaw) * 6,
      );
      // 3P camera pose with smart obstacle clipping + terrain boom sampling
      const rawDist = (lookAtSeaRef.current ? 9.2 : 7.8) * camZoom;
      const horizDist = Math.cos(camPitch) * rawDist;
      const rawCamX = px - Math.sin(camYaw) * horizDist;
      const rawCamZ = pz - Math.cos(camYaw) * horizDist;
      const clipFrac = clipCameraRayToBoxes2D(px, pz, rawCamX, rawCamZ, colliders, 0.34, 0.5);
      const targetDist = rawDist * clipFrac;
      const tsPullDamp = computeCameraPullDampRate(tsCamPullDist, targetDist, isPerspectiveBlending);
      tsCamPullDist = dampScalarExp(tsCamPullDist, targetDist, tsPullDamp, rawDt);
      const effHoriz = Math.cos(camPitch) * tsCamPullDist;
      const camX = px - Math.sin(camYaw) * effHoriz;
      const camZ = pz - Math.cos(camYaw) * effHoriz;
      const hMid = getTsunamiTerrainHeight((px + camX) * 0.5, (pz + camZ) * 0.5);
      const hEnd = getTsunamiTerrainHeight(camX, camZ);
      const onTes = inTesNow && py >= TSUNAMI_VERTICAL_SHELTER.groundDeckY + 0.5;
      const safeGroundY = onTes ? tsCamBaseY + 0.35 : Math.max(hMid + 1.15, hEnd + 1.35);
      const baseLookH = lookAtSeaRef.current ? 1.85 : 1.65;
      _camTarget.set(px, tsCamBaseY + THREE.MathUtils.lerp(baseLookH, 1.05, tsCrouchCamBlend), pz);
      _camDesired.set(
        camX,
        Math.max(safeGroundY, tsCamBaseY + (lookAtSeaRef.current ? 2.5 : 2.0) + Math.sin(camPitch) * tsCamPullDist),
        camZ,
      );

      _ts1pPos.lerp(_camDesired, tsCamBlend);
      _ts1pLook.lerp(_camTarget, tsCamBlend);
      if (!tsCamInit) {
        _tsSmoothPos.copy(_ts1pPos);
        _tsSmoothLook.copy(_ts1pLook);
        tsCamInit = true;
      } else {
        const followRate = computeTransitionFollowDampRate(
          isPerspectiveBlending,
          tsCamTransition.floorTransitionActive,
        );
        const k = 1 - Math.exp(-followRate * rawDt);
        _tsSmoothPos.lerp(_ts1pPos, k);
        _tsSmoothLook.lerp(_ts1pLook, k);
      }
      const shakeScale = THREE.MathUtils.lerp(0.75, 1.0, tsCamBlend);
      camera.position.set(
        _tsSmoothPos.x + shakeX * shakeScale,
        _tsSmoothPos.y + shakeY * shakeScale,
        _tsSmoothPos.z + shakeZ * shakeScale,
      );
      playerRig.setVisible(tsCamBlend > 0.22);
      camera.lookAt(_tsSmoothLook);
      if (tsShake.rotX !== 0) camera.rotateX(tsShake.rotX);
      if (tsShake.rotY !== 0) camera.rotateY(tsShake.rotY);
      const totalRoll = tsShake.rotZ + panicRoll;
      if (totalRoll !== 0) camera.rotateZ(totalRoll);

      // Update live Seismograph waveform ref & HP bar ref smoothly every frame
      seismographValueRef.current = sampleSeismicNoise(
        visualTimeSec,
        tsState.quakeIntensity,
      ).seismographSignal;
      if (healthBarRef.current) {
        healthBarRef.current.style.transform = `scaleX(${Math.max(0, health / 100)})`;
      }
      if (damageVignetteRef.current) {
        const surgeVig =
          tsShake.peakSurge * (0.2 + 0.09 * Math.abs(Math.sin(visualTimeSec * 14.5)));
        const dmgVig = inWater ? 0.45 : health < 35 ? (35 - health) / 50 : 0;
        const finalVig = Math.min(0.68, Math.max(dmgVig, surgeVig));
        damageVignetteRef.current.style.opacity = finalVig > 0.01 ? String(finalVig) : '0';
      }

      const onTesRoof = isOnVerticalShelterRoof(px, pz, py);
      if (playing && !finishHandledRef.current) {
        const atSafeHill =
          Math.hypot(
            px - TSUNAMI_WORLD.safeZoneCenter.x,
            pz - TSUNAMI_WORLD.safeZoneCenter.z,
          ) <= TSUNAMI_WORLD.safeZoneRadius && py >= activePreset.safeElevationM;
        const atVerticalRoof = onTesRoof && py >= activePreset.safeElevationM;

        if (atSafeHill || atVerticalRoof) {
          finishHandledRef.current = true;
          const evacuationRoute: 'hilltop' | 'vertical_shelter' = atVerticalRoof
            ? 'vertical_shelter'
            : 'hilltop';
          const totalTaskSaved = npcs.filter((n) => n.def.isTaskNpc && n.recruited).length;
          const scored = computeTsunamiScore({
            completed: true,
            magnitude: activePreset.magnitude,
            healthLeft: health,
            taskNpcsSaved: totalTaskSaved,
            quizCorrect: quizStatsRef.current.correct,
            quizTotal: quizStatsRef.current.total,
            elapsedSimSec: simTimeSec,
            protocolDone: completedProtocolIds.size,
            protocolTotal: activeProtocolStations.length,
            mitigationDone: completedMitigationIds.size,
            mitigationTotal: activeMitigationTasks.length,
            evacuationRoute,
          });
          audio.playChime('victory');
          radio.broadcast(
            evacuationRoute === 'vertical_shelter'
              ? `Evakuasi vertikal berhasil! Tiba di Dek Atap TES (${Math.round(py)} m).`
              : `Titik Kumpul Bukit Aman tercapai (≥ ${activePreset.safeElevationM} m)!`,
            'safe',
            'chime',
            6000,
            'tsunamiAssemblyReached',
          );
          onFinishRunRef.current({
            completed: true,
            magnitude: activePreset.magnitude,
            score: scored.score,
            safetyRank: scored.safetyRank,
            elapsedSimSec: Math.round(simTimeSec),
            maxElevationM: Math.round(maxElevationM),
            taskNpcsSaved: totalTaskSaved,
            taskNpcsTotal: 6,
            crowdNpcsSafe: crowdSafe,
            crowdNpcsTotal: TSUNAMI_CROWD_NPCS.length,
            quizCorrect: quizStatsRef.current.correct,
            quizTotal: quizStatsRef.current.total,
            healthLeft: Math.round(health),
            minFocus: Math.round(minFocus),
            finalFocus: Math.round(focus),
            breakerCut,
            medkitsUsed: usedMedkitIds.size,
            protocolDone: completedProtocolIds.size,
            protocolTotal: activeProtocolStations.length,
            completedProtocolIds: Array.from(completedProtocolIds),
            mitigationDone: completedMitigationIds.size,
            mitigationTotal: activeMitigationTasks.length,
            completedMitigationIds: Array.from(completedMitigationIds),
            evacuationRoute,
            protectedDuringQuake,
            distanceTraveled: Math.round(distanceTraveled),
            splitTimes,
            routeReplay: (() => {
              const fin = projectWorldToMapNorm('tsunami', px, pz);
              const simDur = Math.max(1, Math.round(simTimeSec));
              const finalPts = recordRoutePoint(routePoints, {
                t: simDur,
                normX: fin.normX,
                normY: fin.normY,
                kind: 'finish',
              });
              const detours: RouteDetourSummary[] = tsunamiDynVisuals.map((item) => {
                const bn = projectWorldToMapNorm('tsunami', item.cx, item.cz);
                const dn = projectWorldToMapNorm('tsunami', item.ev.detourWaypoint.x, item.ev.detourWaypoint.z);
                return {
                  id: item.ev.id,
                  label: item.ev.hazardLabel ?? item.ev.detourLabel,
                  normX: bn.normX,
                  normY: bn.normY,
                  detourNormX: dn.normX,
                  detourNormY: dn.normY,
                  floorLabel: 'Jalur Bukit',
                  triggered: item.ev.state !== 'armed',
                  bypassedCleanly: bypassedTsunamiDetours.has(item.ev.id),
                };
              });
              return {
                mode: 'tsunami',
                durationSec: simDur,
                points: finalPts,
                mistakes: routeMistakes,
                detours,
              };
            })(),
          });
        } else if (health <= 0) {
          finishHandledRef.current = true;
          const totalTaskSaved = npcs.filter((n) => n.def.isTaskNpc && n.recruited).length;
          const scored = computeTsunamiScore({
            completed: false,
            magnitude: activePreset.magnitude,
            healthLeft: 0,
            taskNpcsSaved: totalTaskSaved,
            quizCorrect: quizStatsRef.current.correct,
            quizTotal: quizStatsRef.current.total,
            elapsedSimSec: simTimeSec,
            protocolDone: completedProtocolIds.size,
            protocolTotal: activeProtocolStations.length,
            mitigationDone: completedMitigationIds.size,
            mitigationTotal: activeMitigationTasks.length,
          });
          onFinishRunRef.current({
            completed: false,
            magnitude: activePreset.magnitude,
            score: scored.score,
            safetyRank: scored.safetyRank,
            elapsedSimSec: Math.round(simTimeSec),
            maxElevationM: Math.round(maxElevationM),
            taskNpcsSaved: totalTaskSaved,
            taskNpcsTotal: 6,
            crowdNpcsSafe: crowdSafe,
            crowdNpcsTotal: TSUNAMI_CROWD_NPCS.length,
            quizCorrect: quizStatsRef.current.correct,
            quizTotal: quizStatsRef.current.total,
            healthLeft: 0,
            minFocus: Math.round(minFocus),
            finalFocus: Math.round(focus),
            breakerCut,
            medkitsUsed: usedMedkitIds.size,
            protocolDone: completedProtocolIds.size,
            protocolTotal: activeProtocolStations.length,
            completedProtocolIds: Array.from(completedProtocolIds),
            mitigationDone: completedMitigationIds.size,
            mitigationTotal: activeMitigationTasks.length,
            completedMitigationIds: Array.from(completedMitigationIds),
            protectedDuringQuake,
            distanceTraveled: Math.round(distanceTraveled),
            splitTimes,
            routeReplay: (() => {
              const fin = projectWorldToMapNorm('tsunami', px, pz);
              const simDur = Math.max(1, Math.round(simTimeSec));
              const finalPts = recordRoutePoint(routePoints, {
                t: simDur,
                normX: fin.normX,
                normY: fin.normY,
                kind: 'finish',
              });
              const detours: RouteDetourSummary[] = tsunamiDynVisuals.map((item) => {
                const bn = projectWorldToMapNorm('tsunami', item.cx, item.cz);
                const dn = projectWorldToMapNorm('tsunami', item.ev.detourWaypoint.x, item.ev.detourWaypoint.z);
                return {
                  id: item.ev.id,
                  label: item.ev.hazardLabel ?? item.ev.detourLabel,
                  normX: bn.normX,
                  normY: bn.normY,
                  detourNormX: dn.normX,
                  detourNormY: dn.normY,
                  floorLabel: 'Jalur Bukit',
                  triggered: item.ev.state !== 'armed',
                  bypassedCleanly: bypassedTsunamiDetours.has(item.ev.id),
                };
              });
              return {
                mode: 'tsunami',
                durationSec: simDur,
                points: finalPts,
                mistakes: routeMistakes,
                detours,
              };
            })(),
          });
        }
      }

      // Resolve active tsunami navigation target every frame BEFORE renderer.render()
      const pendingTaskNpcList = npcs.filter((n) => n.def.isTaskNpc && !n.recruited);
      let closestNpc: NpcEntity | null = nearestTask;
      if (!closestNpc) {
        let bestDist = 28;
        for (const n of pendingTaskNpcList) {
          const d = Math.hypot(n.x - px, n.z - pz);
          if (d < bestDist) {
            bestDist = d;
            closestNpc = n;
          }
        }
      }
      const pendingProtocolList =
        tsState.phase === 'normal_waves'
          ? []
          : activeProtocolStations.filter((st) => !completedProtocolIds.has(st.id));
      let closestProtocol: (typeof TSUNAMI_PROTOCOL_STATIONS)[number] | null = nearProtocol;
      if (!closestProtocol && pendingProtocolList.length > 0) {
        let bestProtoDist = 15;
        for (const st of pendingProtocolList) {
          const d = Math.hypot(st.x - px, st.z - pz);
          if (d < bestProtoDist) {
            bestProtoDist = d;
            closestProtocol = st;
          }
        }
      }
      const pendingMitigationList =
        tsState.phase === 'normal_waves'
          ? []
          : activeMitigationTasks.filter((mt) => !completedMitigationIds.has(mt.id));
      let closestMitigation: (typeof TSUNAMI_MITIGATION_TASKS)[number] | null = nearMitigation;
      if (!closestMitigation && pendingMitigationList.length > 0) {
        let bestMitDist = 14;
        for (const mt of pendingMitigationList) {
          if (mt.elevationY !== undefined && Math.abs(py - mt.elevationY) > 4.5) continue;
          const d = Math.hypot(mt.x - px, mt.z - pz);
          if (d < bestMitDist) {
            bestMitDist = d;
            closestMitigation = mt;
          }
        }
      }
      const distToBreaker = Math.hypot(TSUNAMI_COASTAL_BREAKER.x - px, TSUNAMI_COASTAL_BREAKER.z - pz);
      const guideToBreaker =
        breakerRequired &&
        !breakerCut &&
        (nearBreaker || (distToBreaker < 16 && tsState.phase !== 'normal_waves'));
      const guideToProtocol = Boolean(closestProtocol && !guideToBreaker);
      const guideToMitigation = Boolean(closestMitigation && !guideToBreaker && !guideToProtocol);

      const wpKind: WaypointScreenIndicator['kind'] =
        guideToBreaker || guideToProtocol || guideToMitigation
          ? 'action'
          : closestNpc
            ? 'npc'
            : 'exit';
      const wpWorldX = guideToBreaker
        ? TSUNAMI_COASTAL_BREAKER.x
        : guideToProtocol && closestProtocol
          ? closestProtocol.x
          : guideToMitigation && closestMitigation
            ? closestMitigation.x
            : closestNpc
              ? closestNpc.x
              : TSUNAMI_WORLD.safeZoneCenter.x;
      const wpWorldZ = guideToBreaker
        ? TSUNAMI_COASTAL_BREAKER.z
        : guideToProtocol && closestProtocol
          ? closestProtocol.z
          : guideToMitigation && closestMitigation
            ? closestMitigation.z
            : closestNpc
              ? closestNpc.z
              : TSUNAMI_WORLD.safeZoneCenter.z;
      const wpLabel = guideToBreaker
        ? TSUNAMI_COASTAL_BREAKER.label
        : guideToProtocol && closestProtocol
          ? closestProtocol.shortLabel
          : guideToMitigation && closestMitigation
            ? closestMitigation.shortLabel
            : closestNpc
              ? `Ajak ${closestNpc.def.name}`
              : 'Bukit Aman / TES';
      const wpTargetId = guideToBreaker
        ? TSUNAMI_COASTAL_BREAKER.id
        : guideToProtocol && closestProtocol
          ? closestProtocol.id
          : guideToMitigation && closestMitigation
            ? closestMitigation.id
            : closestNpc
              ? closestNpc.def.id
              : 'safe_hill';

      const wpTargetSurfaceY =
        guideToMitigation && closestMitigation?.elevationY !== undefined
          ? closestMitigation.elevationY
          : getTsunamiTerrainHeight(wpWorldX, wpWorldZ);

      const navColors = resolveNavTargetColors(wpKind, colorblindModeRef.current);
      const showNavGuides = playing && tsState.phase !== 'resolved';
      const showBeacon = showNavGuides && wpKind !== 'npc';
      objBeaconMesh.visible = showBeacon;
      if (showBeacon) {
        const pulseScale = 1 + Math.sin(visualTimeSec * 4.2) * 0.12;
        const bY = wpTargetSurfaceY + 0.12;
        objBeaconMesh.position.set(wpWorldX, bY, wpWorldZ);
        objBeaconMesh.scale.setScalar(pulseScale);
        objBeaconMat.color.setHex(navColors.beaconHex);
        objBeaconMat.opacity = 0.65 + Math.sin(visualTimeSec * 4.2) * 0.22;
      }

      if (showNavGuides) {
        const waypoints = computeTsunamiPathWaypoints(px, pz, wpWorldX, wpWorldZ);
        const isUrgent =
          focus < 45 ||
          tsState.quakeIntensity > 0.3 ||
          tsState.phase === 'approaching' ||
          tsState.phase === 'inundation';
        const pulseSpeed = isUrgent ? 7.2 : 5.2;
        let placed = 0;
        let prevX = px;
        let prevZ = pz;
        const stepMeters = 1.45;
        let trailCount = 1;
        trailPointsScratch[0].x = px;
        trailPointsScratch[0].y = py;
        trailPointsScratch[0].z = pz;

        for (const wp of waypoints) {
          const segDx = wp.x - prevX;
          const segDz = wp.z - prevZ;
          const segLen = Math.hypot(segDx, segDz);
          if (segLen > 0.85) {
            const dirAngle = computeFloorChevronAngle(segDx, segDz);
            const fwdX = Math.sin(dirAngle);
            const fwdZ = Math.cos(dirAngle);
            const startD = placed === 0 ? 1.15 : 0.45;
            for (let d = startD; d < segLen - 0.5 && placed < CHEVRON_COUNT; d += stepMeters) {
              const t = d / segLen;
              const cx = prevX + segDx * t;
              const cz = prevZ + segDz * t;
              const sampleHalf = 0.36;
              const sampleNavY = (sx: number, sz: number) =>
                py >= TSUNAMI_VERTICAL_SHELTER.groundDeckY + 0.5 && isInsideVerticalShelterFootprint(sx, sz, 0.2)
                  ? getTsunamiWalkableSurfaceY(sx, sz, py)
                  : getTsunamiTerrainHeight(sx, sz);
              const hCenter = sampleNavY(cx, cz);
              const hBehind = sampleNavY(cx - fwdX * sampleHalf, cz - fwdZ * sampleHalf);
              const hAhead = sampleNavY(cx + fwdX * sampleHalf, cz + fwdZ * sampleHalf);
              const pitch = computeTerrainSlopePitch(hBehind, hAhead, sampleHalf * 2);
              const cy = Math.max(hCenter, (hBehind + hAhead) * 0.5) + 0.095;

              const slot = chevronMeshes[placed];
              const wave = 0.5 + 0.5 * Math.sin(visualTimeSec * pulseSpeed - placed * 0.72);
              const coreOpacity = Math.min(0.98, 0.58 + wave * 0.38);
              const haloOpacity = Math.min(0.86, 0.24 + wave * 0.36);
              const haloScale = 1 + wave * (isUrgent ? 0.2 : 0.12);

              slot.mesh.visible = true;
              slot.mesh.position.set(cx, cy, cz);
              slot.mesh.rotation.set(pitch, dirAngle, 0);
              slot.mat.color.setHex(navColors.chevronHex);
              slot.mat.opacity = coreOpacity;

              slot.halo.visible = true;
              slot.halo.position.set(cx, cy - 0.01, cz);
              slot.halo.rotation.set(pitch, dirAngle, 0);
              slot.halo.scale.setScalar(haloScale);
              slot.haloMat.color.setHex(navColors.chevronHex);
              slot.haloMat.opacity = haloOpacity;

              const tp = trailPointsScratch[trailCount];
              tp.x = cx;
              tp.y = hCenter;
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
          const horizLen = Math.hypot(rdx, rdz);
          if (horizLen < 0.2 || horizLen > 6.5) continue;
          const rdy = b.y - a.y;
          const seg3dLen = Math.hypot(horizLen, rdy);
          const r = trailRibbons[ribbonIdx];
          const rWave = 0.5 + 0.5 * Math.sin(visualTimeSec * pulseSpeed - i * 0.72);
          r.mesh.visible = true;
          const midX = (a.x + b.x) * 0.5;
          const midZ = (a.z + b.z) * 0.5;
          const midY =
            Math.max(
              py >= TSUNAMI_VERTICAL_SHELTER.groundDeckY + 0.5 && isInsideVerticalShelterFootprint(midX, midZ, 0.2)
                ? getTsunamiWalkableSurfaceY(midX, midZ, py)
                : getTsunamiTerrainHeight(midX, midZ),
              (a.y + b.y) * 0.5,
            ) + 0.075;
          const rYaw = Math.atan2(rdx, rdz);
          const rPitch = computeTerrainSlopePitch(a.y, b.y, horizLen);
          r.mesh.position.set(midX, midY, midZ);
          r.mesh.rotation.set(rPitch, rYaw, 0);
          r.mesh.scale.set(isUrgent ? 1.25 : 1.0, 1, seg3dLen);
          r.mat.color.setHex(navColors.chevronHex);
          r.mat.opacity = Math.min(0.68, 0.3 + rWave * 0.24);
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

      if (allowShadows) {
        shadowAccum += rawDt;
        const refreshInterval = computeShadowRefreshInterval({
          allowShadows,
          isPlaying: playing,
          isMoving: pSpeed > 0.12 || jumpY > 0.05 || tsState.quakeIntensity > 0.25,
        });
        if (shadowAccum >= refreshInterval) {
          shadowAccum = 0;
          renderer.shadowMap.needsUpdate = true;
        }
      }

      if (!isContextLost) {
        renderer.render(scene, camera);
        if (isSoftwareGl && !playing) softwareStaticKey = staticKey;
        if (!firstFrameRendered) {
          firstFrameRendered = true;
          emitLoad();
        }
      }

      // Throttled unified HudSnapshot emission to ease React CPU cost
      const hudInterval = computeHudEmitInterval({
        isMobile,
        isPausedOrStatic: !playing,
        isHighIntensity: tsState.quakeIntensity > 0.35,
      });
      if (lastHudEmit < 0 || visualTimeSec - lastHudEmit >= hudInterval) {
        lastHudEmit = visualTimeSec;
        const recruitedNow = npcs.filter((n) => n.def.isTaskNpc && n.recruited).length;
        const taskSavedCount = Math.max(taskSaved, recruitedNow);
        const pendingNpcs = pendingTaskNpcList.map((n) => ({
          id: n.def.id,
          name: n.def.name,
          x: n.x,
          z: n.z,
        }));

        const { headingDeg, markers } = buildTsunamiCompassMarkers({
          playerX: px,
          playerZ: pz,
          camYaw,
          pendingTaskNpcs: pendingNpcs,
          pendingProtocolStations: pendingProtocolList,
          pendingMitigationTasks: pendingMitigationList,
          includeVerticalShelter: tsState.phase !== 'normal_waves',
        });

        const objectives = buildTsunamiObjectives({
          phase: tsState.phase,
          taskSaved: taskSavedCount,
          taskTotal: 6,
          elevationM: py,
          safeElevationM: activePreset.safeElevationM,
          distToHillM: distToHill,
          protocolDone: completedProtocolIds.size,
          protocolTotal: activeProtocolStations.length,
          mitigationDone: completedMitigationIds.size,
          mitigationTotal: activeMitigationTasks.length,
          onVerticalRoof: onTesRoof,
        });

        // Project active 3D waypoint for HUD badge (synchronized 1:1 with floor chevrons & TES elevation)
        const wpWorldY =
          wpTargetSurfaceY +
          (wpKind === 'exit' ? 4.2 : wpKind === 'npc' ? 2.5 : 1.8);
        _projVec.set(wpWorldX, wpWorldY, wpWorldZ).project(camera);
        const inFront = _projVec.z <= 1;
        const screenX = inFront ? (_projVec.x + 1) * 0.5 : (1 - _projVec.x) * 0.5;
        const screenY = inFront ? (1 - _projVec.y) * 0.5 : 0.85;
        const onScreen = inFront && screenX >= 0.08 && screenX <= 0.92 && screenY >= 0.12 && screenY <= 0.86;
        const primaryMarker = markers[0];
        const waypointScreen: WaypointScreenIndicator = {
          x: Math.max(0.08, Math.min(0.92, screenX)),
          y: Math.max(0.14, Math.min(0.84, screenY)),
          visible: true,
          onScreen,
          distance:
            wpKind === 'exit'
              ? distToHill
              : Math.round(Math.hypot(wpWorldX - px, wpWorldZ - pz)),
          label: wpLabel,
          kind: wpKind,
          relativeAngleDeg:
            markers.find((m) => m.id === wpTargetId)?.relativeAngleDeg ??
            primaryMarker?.relativeAngleDeg ??
            0,
        };

        const minimapNpcs: MinimapNpcPin[] = npcs
          .filter((n) => !n.reachedSafe)
          .map((n) => ({
            x: n.x,
            z: n.z,
            following: n.recruited || n.evacuating,
            injured: false,
          }));

        let npcBubble: NpcSpeechBubbleState | null = null;
        if (activeNpcBubble) {
          const speakerObj = npcs.find((n) => n.def.id === activeNpcBubble?.npcId);
          if (speakerObj) {
            _projVec
              .set(speakerObj.x, speakerObj.y + 1.98 * (speakerObj.def.scale || 1), speakerObj.z)
              .project(camera);
            const bInFront = _projVec.z >= -1 && _projVec.z <= 1;
            const bx = _projVec.x * 0.5 + 0.5;
            const by = -_projVec.y * 0.5 + 0.5;
            const bOnScreen =
              bInFront &&
              bx >= 0.08 &&
              bx <= 0.92 &&
              by >= 0.12 &&
              by <= 0.78 &&
              Math.hypot(px - speakerObj.x, pz - speakerObj.z) < 20.0;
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
        if (playing) {
          let bestCit: NpcEntity | null = null;
          let bestCitDist = 14.0;
          let bestCitLevel = 0;
          for (const cand of npcs) {
            if (!cand.def.isTaskNpc || cand.reachedSafe) continue;
            const lvl = npcPanicLevels.get(cand.def.id) ?? 0;
            if (lvl < 34) continue;
            const d = Math.hypot(px - cand.x, pz - cand.z);
            if (d < bestCitDist || (d < 8.5 && lvl > bestCitLevel + 18)) {
              bestCitDist = d;
              bestCitLevel = lvl;
              bestCit = cand;
            }
          }

          if (calmQuickRequested) {
            calmQuickRequested = false;
            if (!pendingCalmNpcId && bestCit && bestCitDist <= 9.0) {
              pendingCalmNpcId = bestCit.def.id;
            }
          }

          if (pendingCalmNpcId) {
            const targetCalm = npcs.find(
              (c) => c.def.id === pendingCalmNpcId && c.def.isTaskNpc && !c.reachedSafe,
            );
            pendingCalmNpcId = null;
            if (
              targetCalm &&
              simTimeSec - lastCalmActionAt >= 1.2 &&
              Math.hypot(px - targetCalm.x, pz - targetCalm.z) <= 9.0
            ) {
              lastCalmActionAt = simTimeSec;
              const reduced = applyPlayerCalmAction(npcPanicLevels.get(targetCalm.def.id) ?? 68);
              npcPanicLevels.set(targetCalm.def.id, reduced);
              for (const mate of npcs) {
                if (
                  mate.def.id !== targetCalm.def.id &&
                  mate.def.isTaskNpc &&
                  !mate.reachedSafe &&
                  Math.hypot(px - mate.x, pz - mate.z) <= 5.5
                ) {
                  npcPanicLevels.set(
                    mate.def.id,
                    Math.max(10, (npcPanicLevels.get(mate.def.id) ?? 45) - 32),
                  );
                }
              }
              const reassure = pickCalmReassuranceLine(bubbleSeed++);
              lastBubbleGlobalSec = simTimeSec;
              lastBubbleByNpc.set(targetCalm.def.id, simTimeSec);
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
              if (!isCrouching && jumpY <= 0.08) {
                actionPulsePose = 'help_npc';
                actionPulseDur = 0.65;
                actionPulseTimer = 0.65;
              }
              audio.playChime('rescue');
              focus = Math.min(100, focus + 4);
              const cp = projectWorldToMapNorm('tsunami', px, pz);
              routePoints = recordRoutePoint(routePoints, {
                t: simTimeSec,
                normX: cp.normX,
                normY: cp.normY,
                kind: 'calm',
                label: `Menenangkan ${targetCalm.def.name}`,
              });
              bestCitLevel = reduced;
            }
          }

          if (bestCit && bestCitDist <= 14.0 && bestCitLevel >= 34) {
            _projVec.set(bestCit.x, bestCit.y + 1.72, bestCit.z).project(camera);
            const pInFront = _projVec.z >= -1 && _projVec.z <= 1;
            const pxScreen = _projVec.x * 0.5 + 0.5;
            const pyScreen = -_projVec.y * 0.5 + 0.5;
            const pOnScreen =
              pInFront &&
              pxScreen >= 0.08 &&
              pxScreen <= 0.92 &&
              pyScreen >= 0.12 &&
              pyScreen <= 0.78;
            npcPanicIndicator = {
              npcId: bestCit.def.id,
              speaker: bestCit.def.name,
              level: Math.round(bestCitLevel),
              tier: getNpcPanicTier(bestCitLevel),
              screenX: THREE.MathUtils.clamp(pxScreen, 0.14, 0.86),
              screenY: THREE.MathUtils.clamp(pyScreen, 0.18, 0.72),
              onScreen: pOnScreen,
              canCalm: bestCitDist <= 6.0 && simTimeSec - lastCalmActionAt >= 1.2,
            };
          }
        }

        const tsPrompt = nearBreaker
          ? {
              id: TSUNAMI_COASTAL_BREAKER.id,
              label: isTouchNow ? TSUNAMI_COASTAL_BREAKER.label : `${TSUNAMI_COASTAL_BREAKER.label} [E]`,
              progress: 0,
              eligible: true,
              blockedMessage: null,
              actionPose: 'flip_switch' as const,
            }
          : nearProtocol
            ? {
                id: nearProtocol.id,
                label: isTouchNow ? nearProtocol.label : `${nearProtocol.label} [E]`,
                progress: 0,
                eligible: true,
                blockedMessage: null,
                actionPose:
                  nearProtocol.visualType === 'go_bag'
                    ? ('use_medkit' as const)
                    : nearProtocol.visualType === 'evac_sign'
                      ? ('help_npc' as const)
                      : ('flip_switch' as const),
              }
            : nearMitigation
              ? {
                  id: nearMitigation.id,
                  label: isTouchNow ? nearMitigation.label : `${nearMitigation.label} [E]`,
                  progress: 0,
                  eligible: true,
                  blockedMessage: null,
                  actionPose:
                    nearMitigation.visualType === 'life_jacket'
                      ? ('use_medkit' as const)
                      : nearMitigation.visualType === 'neighbor_door'
                        ? ('help_npc' as const)
                        : ('flip_switch' as const),
                }
              : nearMedkit
                ? {
                    id: nearMedkit.id,
                    label: isTouchNow ? `Pakai ${nearMedkit.label} (+25 HP)` : `Pakai ${nearMedkit.label} (+25 HP) [E]`,
                    progress: 0,
                    eligible: true,
                    blockedMessage: null,
                    actionPose: 'use_medkit' as const,
                  }
                : nearestTask
                  ? {
                      id: nearestTask.def.id,
                      label: isTouchNow ? `Ajak ${nearestTask.def.name}` : `Ajak ${nearestTask.def.name} [E]`,
                      progress: 0,
                      eligible: true,
                      blockedMessage: null,
                      actionPose: 'help_npc' as const,
                    }
                  : null;

        const snapshot: HudSnapshot = {
          phase: mapTsunamiPhaseToHudPhase(tsState.phase),
          phaseLabel: tsState.phaseLabel,
          hint:
            tsState.phase === 'normal_waves'
              ? `${activeMitProfile.title} — waspadai gempa & surut air laut`
              : nearBreaker
                ? isTouchNow
                  ? 'Ketuk tombol Aksi untuk memutus panel listrik pantai agar kabel aman!'
                  : 'Tekan [E/F] untuk memutus panel listrik pantai agar kabel aman!'
                : nearProtocol
                  ? isTouchNow
                    ? `Ketuk tombol Aksi: ${nearProtocol.description}`
                    : `Tekan [E/F]: ${nearProtocol.description}`
                  : nearMitigation
                    ? isTouchNow
                      ? `Ketuk tombol Aksi: ${nearMitigation.description}`
                      : `Tekan [E/F]: ${nearMitigation.description}`
                    : nearMedkit
                      ? isTouchNow
                        ? `Ketuk tombol Aksi untuk memakai ${nearMedkit.label} (+25 HP)`
                        : `Tekan [E/F] untuk memakai ${nearMedkit.label} (+25 HP)`
                      : nearestTask
                        ? isTouchNow
                          ? `Dekat ${nearestTask.def.name} — ketuk tombol Ajak`
                          : `Dekat ${nearestTask.def.name} — tekan [E/F]`
                        : isTouchNow
                          ? `SOP (${completedProtocolIds.size}/${activeProtocolStations.length}) · Mitigasi (${completedMitigationIds.size}/${activeMitigationTasks.length}) · ${activeMitProfile.tesSafeFloorLabel}`
                          : `SOP (${completedProtocolIds.size}/${activeProtocolStations.length}) · Mitigasi [E] (${completedMitigationIds.size}/${activeMitigationTasks.length}) · ${activeMitProfile.tesSafeFloorLabel}`,
          activeFloor: 'floor1',
          objectiveSummary: objectives.find((o) => o.status === 'active')?.label ?? 'Evakuasi Bukit Aman',
          objectiveSteps: objectives,
          waypointScreen,
          compassHeadingDeg: headingDeg,
          compassMarkers: markers,
          magnitude:
            tsState.quakeIntensity > 0.05
              ? Number(
                  (
                    activePreset.magnitude *
                    Math.min(1, 0.45 + tsState.quakeIntensity * 0.55)
                  ).toFixed(1),
                )
              : activePreset.magnitude,
          intensity: tsState.quakeIntensity,
          health: Math.round(health),
          focus: Math.round(focus),
          focusBlur,
          elapsed: simTimeSec,
          progress: Math.min(
            1,
            Math.max(0, (py - 0.5) / Math.max(1, activePreset.safeElevationM - 0.5)),
          ),
          inShelter: false,
          isCrouching,
          isHoldingOn: false,
          isProtectingHead: holdProtectPressed,
          evacuationOpen: tsState.phase !== 'normal_waves' && tsState.phase !== 'quake_alert',
          playerArea: 'courtyard',
          stumbling: stumbling || inWater,
          dangerZoneLabel: inWater ? 'Arus Tsunami' : null,
          elevatorWarningActive: false,
          nearJammedDoor: false,
          doorBreachProgress: 0,
          doorBreached: true,
          hasExtinguisher: false,
          doorReleased: true,
          npcsSaved: taskSavedCount,
          npcsTotal: 6,
          ...computeTsunamiHazardCounts({
            magnitude: activePreset.magnitude,
            quizCorrect: quizStatsRef.current.correct,
            breakerCut,
            protocolDone: completedProtocolIds.size,
            protocolTotal: activeProtocolStations.length,
            mitigationDone: completedMitigationIds.size,
            mitigationTotal: activeMitigationTasks.length,
          }),
          contextualPrompt: tsPrompt,
          medkitHealedAt,
          steamBlur: 0,
          smokeLevel: 0,
          electricFlash,
          chromaticIntensity: Math.max(
            inWater ? 0.4 : tsState.quakeIntensity * 0.28,
            electricFlash * 0.5,
          ),
          damageFlash: Math.max(inWater ? 0.4 : 0, damageFlash),
          pointerLocked: false,
          assetSource: 'polyhaven',
          seismographSignal: seismographValueRef.current,
          distanceToAssembly: distToHill,
          workSession: {
            active: false,
            elapsed: 0,
            duration: 0,
            tasksCompleted: [true, true, true],
            warningTriggered: false,
          },
          zoneLesson,
          challengeMode: 'tsunami',
          activeRoomLabel: py >= activePreset.safeElevationM ? 'Bukit Aman' : 'Pesisir → Bukit',
          timeRemaining: tsState.waveEtaSec,
          quizCorrect: quizStatsRef.current.correct,
          quizTotal: quizStatsRef.current.total,
          hazardsSpotted: Number(breakerRequired && breakerCut) + usedMedkitIds.size,
          hazardsSpotTotal: (breakerRequired ? 1 : 0) + TSUNAMI_MEDKITS.length,
          obstacleCue: activeObstacleCue,
          minimap: {
            floorLabel: 'Pantai → Bukit',
            bounds: { minX: -44, maxX: 44, minZ: -36, maxZ: 168 },
            playerX: px,
            playerZ: pz,
            playerYaw: pYaw,
            exitX: TSUNAMI_WORLD.safeZoneCenter.x,
            exitZ: TSUNAMI_WORLD.safeZoneCenter.z,
            targetX: nearestTask?.x ?? null,
            targetZ: nearestTask?.z ?? null,
            hazards:
              tsState.phase === 'normal_waves'
                ? []
                : [
                    ...TSUNAMI_OBSTACLES.filter(
                      (o) =>
                        activePreset.magnitude >= o.minMagnitude &&
                        !(o.clearedByBreaker && (breakerCut || !breakerRequired)),
                    ).map((o) => ({
                      x: o.x,
                      z: o.z,
                      w: o.w,
                      d: o.d,
                      kind: o.kind,
                    })),
                    ...TSUNAMI_MEDKITS.filter((mk) => !usedMedkitIds.has(mk.id)).map((mk) => ({
                      x: mk.x,
                      z: mk.z,
                      w: 1.0,
                      d: 1.0,
                      kind: 'task' as const,
                    })),
                    ...pendingProtocolList.map((st) => ({
                      x: st.x,
                      z: st.z,
                      w: 1.6,
                      d: 1.6,
                      kind: 'task' as const,
                    })),
                    ...pendingMitigationList.map((mt) => ({
                      x: mt.x,
                      z: mt.z,
                      w: 1.6,
                      d: 1.6,
                      kind: 'task' as const,
                    })),
                  ],
            npcs: minimapNpcs,
            isSchool: false,
            isTsunami: true,
            shorelineZ: tsState.shorelineZ,
            waveFrontZ: tsState.waveFrontZ,
          },
          tsunamiTelemetry: {
            waveEtaSec: tsState.waveEtaSec,
            elevationM: Math.max(0, Number(py.toFixed(1))),
            safeElevationM: activePreset.safeElevationM,
            crowdSafe,
            crowdTotal: TSUNAMI_CROWD_NPCS.length,
            inWater,
            lookingAtSea: lookAtSeaRef.current,
          },
          npcBubble,
          npcPanicIndicator,
        };
        onHudUpdateRef.current(snapshot);
      }

      if (!isSoftwareGl) {
        const workMs = performance.now() - now;
        dprCtrl.step(rawElapsed, rawDt, renderer, workMs, activeTargetFps);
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
      resizeObs?.disconnect();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearAllInputs);
      window.removeEventListener('sgk-calm-npc', onCalmNpcEvent);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUpOrCancel);
      renderer.domElement.removeEventListener('pointercancel', onPointerUpOrCancel);
      renderer.domElement.removeEventListener('lostpointercapture', onPointerUpOrCancel);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
      window.removeEventListener('pointerdown', unlockAudioOnGesture, true);
      window.removeEventListener('touchstart', unlockAudioOnGesture, true);
      window.removeEventListener('keydown', unlockAudioOnGesture, true);
      window.removeEventListener('wheel', onWheelZoom);
      window.removeEventListener('touchstart', onTouchStartPinch);
      window.removeEventListener('touchmove', onTouchMovePinch);
      window.removeEventListener('touchend', onTouchEndPinch);
      window.removeEventListener('touchcancel', onTouchEndPinch);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      audio.dispose();
      radio.dispose();
      audioRef.current = null;
      radioRef.current = null;
      resetSessionRef.current = null;
      playerRig.dispose();
      npcs.forEach((n) => n.rig.dispose());
      markerGeo.dispose();
      markerMatReady.dispose();
      markerMatJoined.dispose();
      fallbackEnvTarget?.dispose();
      loadedHdrEnv?.dispose();
      world.dispose();
      fabMaps.map.dispose();
      fabMaps.normalMap.dispose();
      fabMaps.roughnessMap.dispose();
      fabMaps.aoMap.dispose();
      metMaps.map.dispose();
      metMaps.normalMap.dispose();
      metMaps.roughnessMap.dispose();
      metMaps.aoMap.dispose();
      objBeaconGeo.dispose();
      objBeaconMat.dispose();
      scene.remove(objBeaconMesh);
      tsunamiCracks.dispose();
      scene.remove(tsunamiCracks.group);
      tsunamiDust.dispose();
      scene.remove(tsunamiDust.points);
      tsunamiSmoke.dispose();
      scene.remove(tsunamiSmoke.points);
      tsunamiArcs.dispose();
      scene.remove(tsunamiArcs.group);
      for (const item of tsunamiDynVisuals) {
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
      disposeSceneResources(scene);
      renderer.dispose();
      renderer.forceContextLoss?.();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [damageVignetteRef, healthBarRef, seismographValueRef, touchInputRef]);

  return (
    <div className="relative w-full h-full overflow-hidden select-none bg-[#0a1929]">
      <div ref={mountRef} className="w-full h-full touch-none" />

      {contextLost && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#071526]/95 p-6 text-center">
          <div className="k3-panel rounded-2xl p-6 max-w-sm">
            <h2 className="font-display text-2xl font-bold text-white mb-2">Tampilan Terjeda</h2>
            <p className="text-sm text-slate-300">Memulihkan tampilan simulasi...</p>
          </div>
        </div>
      )}

      {mode === 'playing' && quizUi.activeQuiz && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={quizUi.activeQuiz.title}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#060f1d]/86 p-4 pointer-events-auto ui-overlay-enter"
        >
          <div
            data-testid="tsunami-quiz-modal"
            data-scrollable="true"
            className="k3-panel rounded-xl overflow-hidden max-w-md w-full max-h-[90dvh] overflow-y-auto shadow-2xl ui-modal-enter"
          >
            <div className="bg-[#16263c] px-4 py-3 border-b border-slate-400/25 flex items-center justify-between gap-2">
              <div className="text-xs sm:text-sm font-bold text-[#fbbf24]">
                {quizUi.activeQuiz.title}
              </div>
              <span className="text-[10px] font-mono-num text-[#cbd5e1] font-semibold">
                Kuis Pesisir
              </span>
            </div>
            <div className="p-4 flex flex-col gap-3">
              <h3 className="text-xs sm:text-sm font-semibold text-white leading-snug">
                {quizUi.activeQuiz.question}
              </h3>
              <div className="flex flex-col gap-2">
                {quizUi.activeQuiz.options.map((opt, idx) => {
                  const fb = quizUi.quizFeedback;
                  const isSelected = fb?.selectedIndex === idx;
                  const isRight = idx === (quizUi.activeQuiz?.correctIndex ?? -1);
                  const styleClass = !fb
                    ? 'k3-btn k3-btn-blue text-[#FFFFFF]'
                    : isRight
                      ? 'k3-btn k3-btn-green text-[#052e23] font-bold'
                      : isSelected
                        ? 'k3-btn k3-btn-red text-[#FFFFFF]'
                        : 'k3-btn k3-btn-slate opacity-60 text-[#E2E8F0]';
                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={Boolean(fb)}
                      onClick={() => handleAnswerQuiz(idx)}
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
              {quizUi.quizFeedback && (
                <div
                  className={`rounded-lg border p-2.5 text-[11px] leading-snug ${
                    quizUi.quizFeedback.isCorrect
                      ? 'bg-[#10b981]/20 border-[#10b981]/55 text-[#d1fae5]'
                      : 'bg-[#ef4444]/20 border-[#ef4444]/55 text-[#fee2e2]'
                  }`}
                >
                  <div className="font-bold mb-0.5">
                    {quizUi.quizFeedback.isCorrect ? 'Benar!' : 'Salah.'}
                  </div>
                  <p>{quizUi.quizFeedback.explanation}</p>
                  <button
                    type="button"
                    onClick={handleCloseQuiz}
                    className="mt-2.5 w-full k3-btn k3-btn-amber rounded-xl py-2.5 text-xs sm:text-sm font-bold cursor-pointer"
                  >
                    Lanjut Evakuasi
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {mode === 'playing' && quizUi.inWater && (
        <div
          className="pointer-events-none fixed inset-0 z-10 border-4 border-[#38bdf8]/75 bg-[#0c4a6e]/25"
          aria-hidden="true"
        />
      )}
    </div>
  );
}
