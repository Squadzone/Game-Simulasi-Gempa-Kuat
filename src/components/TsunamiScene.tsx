import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ALL_TSUNAMI_NPCS,
  TSUNAMI_COASTAL_BREAKER,
  TSUNAMI_MEDKITS,
  TSUNAMI_OBSTACLES,
  TSUNAMI_QUIZ_BANK,
  TSUNAMI_WORLD,
  buildTsunamiCompassMarkers,
  buildTsunamiObjectives,
  computeTsunamiScore,
  computeTsunamiPathWaypoints,
  evaluateTsunamiState,
  getEvacRoadCenterX,
  getTsunamiHouseColliders,
  getTsunamiPreset,
  getTsunamiTerrainHeight,
  getTsunamiWaterSurfaceY,
  getTsunamiZoneLesson,
  resolveTsunamiCollision,
  type TsunamiMagnitude,
  type TsunamiNpcDef,
  type TsunamiPhase,
  type TsunamiRunResult,
  type TsunamiZoneLessonKey,
} from '../game/tsunamiEngine';
import { buildTsunamiWorld } from '../game/tsunamiWorldBuilder';
import { buildPlayerCharacter, type CharacterRig } from '../game/playerCharacter';
import type { OfficeMaterials } from '../game/sceneBuilders';
import {
  computeFloorChevronAngle,
  sampleSeismicNoise,
  type FloorQuizQuestion,
  type GameMode,
  type MinimapNpcPin,
  type QuakePhase,
  type SplitTimePoint,
  type ZoneLessonToast,
} from '../game/earthquakeEngine';
import { recordSplitPoint, shuffleQuizOptions } from '../game/progression';
import { ROCKETBOX_PLAYER_URL } from '../game/rocketboxLoader';
import { createProceduralPBR, loadPolyHavenHDRI } from '../utils/polyHavenLoader';
import { RadioAlertSystem, type RadioSubtitle } from '../utils/radioAlert';
import { isMobileTouchLayout } from '../utils/deviceMode';
import { TsunamiAudioEngine } from '../utils/tsunamiAudio';
import type {
  AssetLoadProgress,
  HudSnapshot,
  TouchInputState,
  WaypointScreenIndicator,
} from './GameScene';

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
    if (quizAnswerLockRef.current) return;
    setQuizUi((prev) => {
      if (!prev.activeQuiz) return prev;
      quizAnswerLockRef.current = true;
      const isCorrect = idx === prev.activeQuiz.correctIndex;
      quizStatsRef.current.total += 1;
      if (isCorrect) quizStatsRef.current.correct += 1;
      audioRef.current?.playChime(isCorrect ? 'quiz_ok' : 'quiz_err');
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
    if (isMenuOrEnded) {
      radioRef.current?.reset();
      radioRef.current?.setActive(false);
    } else {
      radioRef.current?.setActive(true);
      radioRef.current?.setPaused(isPausedOrTitle);
    }
    dirtySoftwareFrameRef.current?.();
  }, [mode, isPlaying]);

  useEffect(() => {
    resetSessionRef.current?.();
  }, [restartToken]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const isMobile =
      window.innerWidth < 768 ||
      Boolean(window.matchMedia?.('(pointer: coarse)')?.matches);
    const baseMaxDpr = isSoftwareGl
      ? 1
      : isMobile
        ? Math.min(window.devicePixelRatio || 1, 1.5)
        : Math.min(window.devicePixelRatio || 1, 1.5);
    const minAdaptiveDpr = isSoftwareGl ? 1 : 1.0;
    let currentDpr = baseMaxDpr;
    let ewmaFrameMs = 16.6;
    let dprAdjustCooldown = 3.5;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl && !isMobile,
      stencil: false,
      preserveDrawingBuffer: false,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(currentDpr);
    renderer.shadowMap.enabled = false;
    renderer.setSize(
      container.clientWidth || window.innerWidth,
      container.clientHeight || window.innerHeight,
    );
    renderer.domElement.style.touchAction = 'none';
    container.appendChild(renderer.domElement);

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
      360,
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
    sun.castShadow = false;
    scene.add(sun);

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
    const worldTotal = 11;
    let shaderCompiledAfterLoad = false;
    let softwareStaticKey = '';

    const invalidateStaticFrame = () => {
      softwareStaticKey = '';
    };
    dirtySoftwareFrameRef.current = invalidateStaticFrame;

    const emitLoad = () => {
      const total = charsTotal + envTotal + worldTotal;
      const loaded = Math.min(total, charsLoaded + envLoaded + worldLoaded);
      const stages = {
        structure: true,
        environment: envLoaded >= envTotal,
        props: worldLoaded >= worldTotal,
        characters: charsLoaded >= charsTotal,
      };
      if (loaded >= total && !shaderCompiledAfterLoad && !isSoftwareGl && !disposed) {
        shaderCompiledAfterLoad = true;
        try {
          renderer.compile(scene, camera);
        } catch {
          // ignore
        }
      }
      invalidateStaticFrame();
      onLoadProgressRef.current({
        modeGroup: 'tsunami',
        loaded,
        total,
        ratio: total > 0 ? loaded / total : 1,
        stages,
        allLoaded: loaded >= total,
        charsLoaded,
        charsTotal,
        envLoaded,
        envTotal,
        propsLoaded: worldLoaded,
        propsTotal: worldTotal,
      });
    };

    const onCharSettled = () => {
      charsLoaded += 1;
      emitLoad();
    };

    const allowShadows = !isSoftwareGl && !isMobile;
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
    objBeaconMesh.visible = false;
    scene.add(objBeaconMesh);

    // Luminous 3D Floor Direction Chevrons + Additive Halo + Connecting Floor Ribbon Trail
    const CHEVRON_COUNT = 14;
    const chevronShape = new THREE.Shape();
    chevronShape.moveTo(0, 0.28);
    chevronShape.lineTo(0.28, -0.16);
    chevronShape.lineTo(0.12, -0.16);
    chevronShape.lineTo(0, 0.06);
    chevronShape.lineTo(-0.12, -0.16);
    chevronShape.lineTo(-0.28, -0.16);
    chevronShape.closePath();
    const chevronGeo = new THREE.ShapeGeometry(chevronShape);
    chevronGeo.rotateX(Math.PI / 2);

    const chevronHaloShape = new THREE.Shape();
    chevronHaloShape.moveTo(0, 0.42);
    chevronHaloShape.lineTo(0.42, -0.25);
    chevronHaloShape.lineTo(0.16, -0.25);
    chevronHaloShape.lineTo(0, 0.02);
    chevronHaloShape.lineTo(-0.16, -0.25);
    chevronHaloShape.lineTo(-0.42, -0.25);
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
        blending: THREE.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const mesh = new THREE.Mesh(chevronGeo, mat);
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
      halo.visible = false;
      scene.add(halo);

      chevronMeshes.push({ mesh, mat, halo, haloMat });
    }

    const trailRibbonGeo = new THREE.PlaneGeometry(0.18, 1);
    trailRibbonGeo.rotateX(-Math.PI / 2);
    const trailRibbons: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial }> = [];
    for (let i = 0; i < CHEVRON_COUNT + 1; i++) {
      const rMat = new THREE.MeshBasicMaterial({
        color: 0x00ff88,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const rMesh = new THREE.Mesh(trailRibbonGeo, rMat);
      rMesh.visible = false;
      scene.add(rMesh);
      trailRibbons.push({ mesh: rMesh, mat: rMat });
    }


    void loadPolyHavenHDRI('durban_north_beach', renderer, 18000)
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
      worldLoaded = l;
      if (t !== worldTotal) worldLoaded = Math.round((l / Math.max(1, t)) * worldTotal);
      emitLoad();
    });

    const audio = new TsunamiAudioEngine();
    audio.setMuted(mutedRef.current);
    audioRef.current = audio;

    const radio = new RadioAlertSystem((sub) => {
      onSubtitleRef.current(sub);
    });
    radio.setMuted(mutedRef.current);
    radio.setActive(modeRef.current === 'playing' && isPlayingRef.current);
    radio.setPaused(modeRef.current !== 'playing' || !isPlayingRef.current);
    radioRef.current = radio;

    const unlockOnce = () => {
      audio.unlock();
      radio.unlock();
    };
    window.addEventListener('pointerdown', unlockOnce, { once: true });
    window.addEventListener('keydown', unlockOnce, { once: true });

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

    const isZoomSurface = (target: EventTarget | null) => {
      if (!target || !(target instanceof HTMLElement)) return false;
      if (target.closest('button, [data-joy-zone], [data-scrollable], input, select, textarea')) return false;
      return target === renderer.domElement || Boolean(target.closest('[data-look-zone]'));
    };

    const onWheelZoom = (e: WheelEvent) => {
      if (modeRef.current !== 'playing' || !isPlayingRef.current || quizOpenRef.current) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest?.('[data-scrollable], button, input, select, textarea')) return;
      e.preventDefault();
      const delta = THREE.MathUtils.clamp(e.deltaY, -240, 240);
      targetCamZoom = THREE.MathUtils.clamp(targetCamZoom + delta * 0.0014, 0.65, 2.1);
    };

    const onTouchStartPinch = (e: TouchEvent) => {
      if (modeRef.current !== 'playing' || !isPlayingRef.current || quizOpenRef.current) return;
      if (e.touches.length === 2) {
        const t0 = e.touches[0];
        const t1 = e.touches[1];
        if (isZoomSurface(t0.target) && isZoomSurface(t1.target)) {
          isPinchingZoom = true;
          pinchLastDist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
        }
      }
    };

    const onTouchMovePinch = (e: TouchEvent) => {
      if (!isPinchingZoom || e.touches.length !== 2) return;
      if (modeRef.current !== 'playing' || !isPlayingRef.current || quizOpenRef.current) {
        isPinchingZoom = false;
        pinchLastDist = 0;
        return;
      }
      const t0 = e.touches[0];
      const t1 = e.touches[1];
      const dist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
      if (pinchLastDist > 8 && dist > 8) {
        const scale = pinchLastDist / dist;
        targetCamZoom = THREE.MathUtils.clamp(targetCamZoom * scale, 0.65, 2.1);
        e.preventDefault();
      }
      pinchLastDist = dist;
    };

    const onTouchEndPinch = (e: TouchEvent) => {
      if (e.touches.length < 2) {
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
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if ((modeRef.current === 'playing' || modeRef.current === 'paused') && !quizOpenRef.current) {
          e.preventDefault();
          onTogglePauseRef.current();
        }
        return;
      }
      if (e.code === 'KeyM') {
        onToggleMuteRef.current();
        return;
      }
      if (e.code === 'KeyV') {
        onToggleCameraModeRef.current();
        return;
      }
      if (
        modeRef.current !== 'playing' ||
        !isPlayingRef.current ||
        quizOpenRef.current ||
        finishHandledRef.current
      ) {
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
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keys.delete(e.code);
    };
    const onPointerDown = (e: PointerEvent) => {
      if (dragPointerId !== null || modeRef.current !== 'playing') return;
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
      if (dragPointerId !== e.pointerId || modeRef.current !== 'playing') return;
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
      if (document.hidden) clearAllInputs();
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
      renderer.setPixelRatio(currentDpr);
      renderer.setSize(w, h);
      invalidateStaticFrame();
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
    let waterWarnTimer = 0;
    let lastPhase: TsunamiPhase = 'normal_waves';
    let lastInWaterUi = false;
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
    let medkitHealedAt = 0;
    let activeObstacleCue: 'jump' | 'crouch' | 'danger' | null = null;
    let minFocus = 100;
    let protectedDuringQuake = false;
    let distanceTraveled = 0;
    let splitTimes: SplitTimePoint[] = [];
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
      py = getTsunamiTerrainHeight(px, pz);
      pYaw = Math.PI;
      pVelX = 0;
      pVelZ = 0;
      health = 100;
      focus = 100;
      minFocus = 100;
      protectedDuringQuake = false;
      distanceTraveled = 0;
      splitTimes = [];
      zoneLesson = null;
      zoneLessonTimer = 0;
      seenZoneLessons.clear();
      maxElevationM = py;
      simTimeSec = 0;
      lastHudEmit = -1;
      waterWarnTimer = 0;
      lastPhase = 'normal_waves';
      lastInWaterUi = false;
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
      medkitHealedAt = 0;
      activeObstacleCue = null;
      camYaw = 0;
      camPitch = 0.28;

      for (const npc of npcs) {
        npc.x = npc.def.startX;
        npc.z = npc.def.startZ;
        npc.y = getTsunamiTerrainHeight(npc.x, npc.z);
        npc.yaw = npc.def.yaw;
        npc.recruited = false;
        npc.evacuating = false;
        npc.reachedSafe = false;
        npc.rig.root.position.set(npc.x, npc.y, npc.z);
        npc.rig.root.rotation.y = npc.yaw;
        if (npc.marker) {
          npc.marker.material = markerMatReady;
        }
      }

      radio.reset();
      seismographValueRef.current = 0;
      if (healthBarRef.current) {
        healthBarRef.current.style.transform = 'scaleX(1)';
      }
      if (damageVignetteRef.current) {
        damageVignetteRef.current.style.opacity = '0';
      }
      setQuizUi({ activeQuiz: null, quizFeedback: null, inWater: false });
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
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext | null;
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
          const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (st === gl.UNSIGNALED && polls < 25) {
            timerId = window.setTimeout(poll, 25);
          } else {
            if (sync) gl.deleteSync(sync);
            timerId = window.setTimeout(cb, 180);
          }
        };
        timerId = window.setTimeout(poll, 25);
      } else {
        timerId = window.setTimeout(cb, 180);
      }
    };

    const tick = () => {
      if (disposed) return;
      frameCount += 1;
      const now = performance.now();
      const rawElapsed = (now - lastPerfTime) / 1000;
      lastPerfTime = now;
      const rawDt = Math.min(0.05, Math.max(0.001, rawElapsed));
      visualTimeSec += rawDt;

      if (!isSoftwareGl && rawElapsed > 0.001 && rawElapsed < 0.12) {
        ewmaFrameMs = ewmaFrameMs * 0.94 + rawElapsed * 1000 * 0.06;
        dprAdjustCooldown -= rawDt;
        if (dprAdjustCooldown <= 0) {
          if (ewmaFrameMs > 28 && currentDpr > minAdaptiveDpr) {
            currentDpr = Math.max(minAdaptiveDpr, Number((currentDpr - 0.1).toFixed(2)));
            renderer.setPixelRatio(currentDpr);
            dprAdjustCooldown = 4.0;
          } else if (ewmaFrameMs < 18 && currentDpr < baseMaxDpr) {
            currentDpr = Math.min(baseMaxDpr, Number((currentDpr + 0.08).toFixed(2)));
            renderer.setPixelRatio(currentDpr);
            dprAdjustCooldown = 6.0;
          }
        }
      }

      const currentMode = modeRef.current;
      const isTitleView = currentMode === 'title';
      const playing =
        currentMode === 'playing' &&
        isPlayingRef.current &&
        !quizOpenRef.current &&
        !finishHandledRef.current;

      if (!playing && keys.size > 0) {
        clearAllInputs();
      }

      const activePreset = presetRef.current;
      const staticKey = `${currentMode}:${playing}:${worldLoaded}:${charsLoaded}:${envLoaded}:${lookAtSeaRef.current}`;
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
        }
        if (isSoftwareGl) afterDraw(tick);
        else rafId = requestAnimationFrame(tick);
        return;
      }

      if (playing) {
        simTimeSec += rawDt;
      }

      const tsState = evaluateTsunamiState(simTimeSec, activePreset);

      // Phase transition announcements
      if (playing && tsState.phase !== lastPhase) {
        lastPhase = tsState.phase;
        if (tsState.phase === 'quake_alert') {
          const magKey =
            activePreset.magnitude >= 9.0
              ? 'tsunamiQuake_9_1'
              : activePreset.magnitude >= 8.0
                ? 'tsunamiQuake_8_2'
                : 'tsunamiQuake_7_4';
          radio.broadcast(
            `Peringatan gempa ${activePreset.label}! Guncangan kuat terasa di pantai. Waspadai potensi tsunami dan bersiap evakuasi ke perbukitan!`,
            'danger',
            'danger',
            8500,
            magKey,
          );
        } else if (tsState.phase === 'receding') {
          radio.broadcast(
            'Air laut mulai surut jauh dari pantai! Ini tanda alami tsunami! Ajak 6 warga tugas dan segera berlari naik ke perbukitan!',
            'danger',
            'chime',
            8500,
            'tsunamiReceding',
          );
        } else if (tsState.phase === 'approaching') {
          radio.broadcast(
            'Gelombang tsunami terlihat mendekat dari laut lepas! Jangan berhenti di jalan atau perumahan, terus naik ke bukit!',
            'danger',
            'danger',
            8500,
            'tsunamiApproaching',
          );
        } else if (tsState.phase === 'inundation') {
          radio.broadcast(
            'Tsunami menghantam dataran rendah! Pastikan seluruh rombongan berada di lereng atas atau Titik Kumpul Bukit!',
            'danger',
            'danger',
            8500,
            'tsunamiInundation',
          );
        }
      }

      currentSky.copy(skyClear).lerp(skyStorm, tsState.stormMood);
      currentFog.copy(fogClear).lerp(fogStorm, tsState.stormMood);
      hemi.intensity = 0.85 - tsState.stormMood * 0.25;
      sun.intensity = 1.85 - tsState.stormMood * 0.65;

      world.ocean.update(visualTimeSec, tsState, currentFog, currentSky);
      audio.update(tsState, visualTimeSec, !playing);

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

      standUpCooldown = Math.max(0, standUpCooldown - rawDt);

      // Jump physics [Space] / touch jump: stand up cleanly first if crouching (matching GameScene)
      const spaceDown = playing && keys.has('Space');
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
        pYaw = Math.atan2(-targetVx, -targetVz);
      }

      pVelX = THREE.MathUtils.damp(pVelX, targetVx, 11, rawDt);
      pVelZ = THREE.MathUtils.damp(pVelZ, targetVz, 11, rawDt);

      const prevPx = px;
      const prevPz = pz;
      const resolvedP = resolveTsunamiCollision(
        px + pVelX * rawDt,
        pz + pVelZ * rawDt,
        0.58,
        colliders,
      );
      px = resolvedP.x;
      pz = resolvedP.z;
      const stepDist = Math.hypot(px - prevPx, pz - prevPz);
      if (playing && stepDist > 0.001 && stepDist < 5) {
        const nextDist = distanceTraveled + stepDist;
        splitTimes = recordSplitPoint(splitTimes, distanceTraveled, nextDist, simTimeSec, 20);
        distanceTraveled = nextDist;
      }
      py = getTsunamiTerrainHeight(px, pz);
      if (py > maxElevationM) maxElevationM = py;
      if (playing) {
        if (tsState.phase === 'quake_alert' || tsState.phase === 'receding') {
          triggerZoneLesson('pantai_rawan');
        }
        if (pz >= TSUNAMI_WORLD.coastalRoadStartZ && pz < TSUNAMI_WORLD.hillStartZ) {
          triggerZoneLesson('jalan_evakuasi');
        } else if (pz >= TSUNAMI_WORLD.hillStartZ && py < activePreset.safeElevationM) {
          triggerZoneLesson('lereng_menanjak');
        } else if (py >= activePreset.safeElevationM) {
          triggerZoneLesson('bukit_aman');
        }
      }

      const obstaclesActive = tsState.phase !== 'normal_waves';
      world.updateObstacles({
        timeSec: visualTimeSec,
        active: obstaclesActive,
        breakerCut,
        usedMedkitIds,
      });

      const isTouchNow = isMobileTouchLayout();

      // Evaluate obstacles (jump/crouch/danger) & coastal breaker / medkit interactions
      activeObstacleCue =
        tsState.phase === 'quake_alert' && !isCrouching ? 'crouch' : null;
      if (playing && obstaclesActive) {
        for (const obs of TSUNAMI_OBSTACLES) {
          if (obs.clearedByBreaker && breakerCut) continue;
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
              health = Math.max(10, health - 5);
              audio.playChime('quiz_err');
              radio.broadcast(
                isTouchNow
                  ? `Tersandung ${obs.label.replace(/\s*\([^)]+\)/g, '')}! Ketuk tombol Lompat.`
                  : `Tersandung ${obs.label}! Tekan [Space] untuk melompat.`,
                'danger',
                'squelch',
                3000,
              );
            } else if (obs.kind === 'crouch' && !isCrouching) {
              obstacleHitCooldown = 1.5;
              electricFlash = 0.85;
              damageFlash = 0.65;
              health = Math.max(10, health - 8);
              audio.playChime('quiz_err');
              radio.broadcast(
                isTouchNow
                  ? 'Terkena kabel listrik pantai! Ketuk Merunduk atau matikan panel listrik.'
                  : 'Terkena kabel listrik pantai! Merunduk [C] atau matikan panel listrik.',
                'danger',
                'danger',
                3400,
              );
            } else if (obs.kind === 'danger' && jumpY < 0.3) {
              obstacleHitCooldown = 1.3;
              damageFlash = holdProtectPressed ? 0.25 : 0.45;
              health = Math.max(10, health - (holdProtectPressed ? 2 : 4));
              radio.broadcast(
                isTouchNow
                  ? `Hati-hati ${obs.label.replace(/\s*\([^)]+\)/g, '')}! Hindari atau lompati.`
                  : `Hati-hati ${obs.label}! Hindari atau lompati [Space].`,
                'danger',
                'squelch',
                2800,
              );
            }
          }
        }
      }

      const waterYAtPlayer = getTsunamiWaterSurfaceY(px, pz, tsState, visualTimeSec);
      const inWater = waterYAtPlayer !== null && waterYAtPlayer > py + 0.45;

      playerRig.setVisible(true);
      playerRig.root.position.set(px, py + jumpY, pz);
      playerRig.root.rotation.y = pYaw;
      const pSpeed = Math.hypot(pVelX, pVelZ);
      playerRig.update({
        dt: rawDt,
        speed: pSpeed,
        isMoving: pSpeed > 0.12,
        isAirborne: jumpY > 0.08,
        stumbling: stumbling || inWater,
        isCrouching,
        inShelter: false,
        isHoldingOn: false,
        isProtectingHead: holdProtectPressed,
        isPushingDoor: false,
        breachPulse: 0,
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
            completedQuizIdsRef.current.add(q.id);
            quizOpenRef.current = true;
            quizAnswerLockRef.current = false;
            const shuffled = shuffleQuizOptions(
              {
                floor: 'floor1',
                title: q.title,
                question: q.question,
                options: q.options,
                correctIndex: q.correctIndex,
                explanation: q.explanation,
              },
              Math.random,
            );
            setQuizUi((prev) => ({
              ...prev,
              activeQuiz: { ...shuffled, quizId: q.id },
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
          if (!npc.recruited && distP < nearestDist) {
            nearestDist = distP;
            nearestTask = npc;
          }
          if (npc.recruited) {
            taskRecruitedCount += 1;
            const distPlayerSafe = Math.hypot(
              px - TSUNAMI_WORLD.safeZoneCenter.x,
              pz - TSUNAMI_WORLD.safeZoneCenter.z,
            );
            if (distToSafe < 6.0 || (distPlayerSafe <= TSUNAMI_WORLD.safeZoneRadius && npc.z >= 142)) {
              npc.reachedSafe = true;
              taskSaved += 1;
            }
          }
        } else {
          if (tsState.crowdEvacuating && !npc.reachedSafe) {
            npc.evacuating = true;
          }
          if (distToSafe < 5.5) {
            npc.reachedSafe = true;
          }
          if (npc.reachedSafe) crowdSafe += 1;
        }

        let nVx = 0;
        let nVz = 0;
        if (playing) {
          if (npc.def.isTaskNpc && npc.recruited && !npc.reachedSafe) {
            const slotAngle = taskRecruitedCount * 0.9 - 1.2;
            const tx = px + Math.sin(slotAngle) * 2.1;
            const tz = pz - Math.cos(slotAngle) * 2.3;
            const dx = tx - npc.x;
            const dz = tz - npc.z;
            const d = Math.hypot(dx, dz);
            if (d > 1.8) {
              const spd = Math.min(npc.def.runSpeed + 1.2, 4.2 + d * 0.45);
              nVx = (dx / d) * spd;
              nVz = (dz / d) * spd;
            }
          } else if (!npc.def.isTaskNpc && npc.evacuating && !npc.reachedSafe) {
            const nextZ = Math.min(safeZ, npc.z + 10);
            const targetX =
              nextZ >= TSUNAMI_WORLD.hillTopStartZ
                ? safeX
                : getEvacRoadCenterX(nextZ) + Math.sin(npc.wanderSeed) * 2.1;
            const dx = targetX - npc.x;
            const dz = nextZ - npc.z;
            const d = Math.hypot(dx, dz);
            if (d > 0.4) {
              nVx = (dx / d) * npc.def.runSpeed;
              nVz = (dz / d) * npc.def.runSpeed;
            }
          } else if (!npc.reachedSafe && tsState.phase === 'normal_waves') {
            const wAngle = visualTimeSec * 0.45 + npc.wanderSeed;
            nVx = Math.cos(wAngle) * 0.35;
            nVz = Math.sin(wAngle) * 0.25;
          }
        }

        const nSpeed = Math.hypot(nVx, nVz);
        if (nSpeed > 0.05) {
          const resN = resolveTsunamiCollision(
            npc.x + nVx * rawDt,
            npc.z + nVz * rawDt,
            0.5,
            colliders,
          );
          npc.x = resN.x;
          npc.z = resN.z;
          npc.yaw = Math.atan2(-nVx, -nVz);
        }
        npc.y = getTsunamiTerrainHeight(npc.x, npc.z);
        npc.rig.root.position.set(npc.x, npc.y, npc.z);
        npc.rig.root.rotation.y = npc.yaw;

        if (npc.marker) {
          npc.marker.position.y = 2.4 + Math.sin(visualTimeSec * 3.2 + npc.wanderSeed) * 0.14;
          npc.marker.rotation.y = visualTimeSec * 1.8;
          npc.marker.material = npc.recruited ? markerMatJoined : markerMatReady;
          npc.marker.visible = !npc.reachedSafe;
        }

        const farDistFromPlayer = Math.hypot(npc.x - px, npc.z - pz);
        const skipRemoteRigAnim =
          isMobile && !npc.def.isTaskNpc && farDistFromPlayer > 16 && frameCount % 2 !== npcIdx % 2;
        if (!skipRemoteRigAnim) {
          npc.rig.update({
            dt: isMobile && !npc.def.isTaskNpc && farDistFromPlayer > 16 ? rawDt * 2 : rawDt,
            speed: nSpeed,
            isMoving: nSpeed > 0.12,
            isAirborne: false,
            stumbling: false,
            isCrouching: !npc.recruited && !npc.evacuating && tsState.quakeIntensity > 0.35,
            inShelter: false,
            isHoldingOn: false,
            isProtectingHead: !npc.recruited && !npc.evacuating && tsState.quakeIntensity > 0.35,
            isPushingDoor: false,
            breachPulse: 0,
            shakeIntensity: tsState.quakeIntensity,
          });
        }
      }

      // Interact check: NPC recruit, Coastal Breaker shut-off, or Medkit pickup
      let nearBreaker = false;
      if (!breakerCut && tsState.phase !== 'normal_waves') {
        nearBreaker =
          Math.hypot(px - TSUNAMI_COASTAL_BREAKER.x, pz - TSUNAMI_COASTAL_BREAKER.z) <= 2.4;
      }
      let nearMedkit: (typeof TSUNAMI_MEDKITS)[number] | null = null;
      for (const mk of TSUNAMI_MEDKITS) {
        if (usedMedkitIds.has(mk.id)) continue;
        if (Math.hypot(px - mk.x, pz - mk.z) <= 2.2) {
          nearMedkit = mk;
          break;
        }
      }

      if (interactKeyEdgeRef.current && (nearBreaker || nearMedkit || nearestTask)) {
        interactTriggerRef.current = true;
      }
      interactKeyEdgeRef.current = false;

      if (interactTriggerRef.current) {
        if (nearBreaker) {
          breakerCut = true;
          audio.playChime('quiz_ok');
          radio.broadcast(
            'Panel listrik pantai diputus! Kabel menjuntai di jalur evakuasi kini aman.',
            'safe',
            'chime',
            5000,
          );
        } else if (nearMedkit) {
          usedMedkitIds.add(nearMedkit.id);
          health = Math.min(100, health + 25);
          medkitHealedAt = visualTimeSec;
          audio.playChime('rescue');
          radio.broadcast(
            `${nearMedkit.label} digunakan! Kesehatan pulih +25 HP.`,
            'safe',
            'chime',
            3600,
          );
        } else if (nearestTask) {
          nearestTask.recruited = true;
          audio.playChime('rescue');
          radio.broadcast(
            `${nearestTask.def.name} bergabung! Terus pandu menuju Titik Kumpul di puncak bukit.`,
            'safe',
            'squelch',
            6000,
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

      camZoom = THREE.MathUtils.damp(camZoom, targetCamZoom, 10, rawDt);
      const isFirstPerson = cameraModeRef.current === 'first' && !lookAtSeaRef.current;
      const baseFov = isFirstPerson ? 72 : 64;
      const targetFov = THREE.MathUtils.clamp(
        baseFov + (camZoom - 1.0) * 12 - focusBlur * 4,
        48,
        88,
      );
      if (Math.abs(camera.fov - targetFov) > 0.1) {
        camera.fov = targetFov;
        camera.updateProjectionMatrix();
      }
      const shakeAmt = tsState.quakeIntensity * 0.24;
      const shakeX =
        shakeAmt > 0.01
          ? (Math.sin(visualTimeSec * 39) + Math.cos(visualTimeSec * 53)) * shakeAmt
          : 0;
      const shakeY = shakeAmt > 0.01 ? Math.sin(visualTimeSec * 47) * shakeAmt * 0.65 : 0;

      if (isFirstPerson) {
        playerRig.setVisible(false);
        const eyeY = py + jumpY + (isCrouching ? 0.92 : 1.62);
        camera.position.set(px + shakeX * 0.65, eyeY + shakeY * 0.65, pz);
        _camTarget.set(
          px + Math.sin(camYaw) * 6,
          eyeY - Math.sin(camPitch - 0.16) * 4 + panicPitch * 3,
          pz + Math.cos(camYaw) * 6,
        );
        camera.lookAt(_camTarget);
      } else {
        playerRig.setVisible(true);
        const camDist = (lookAtSeaRef.current ? 9.2 : 7.8) * camZoom;
        _camTarget.set(px, py + (lookAtSeaRef.current ? 1.85 : 1.65), pz);
        _camDesired.set(
          px - Math.sin(camYaw) * Math.cos(camPitch) * camDist + shakeX,
          Math.max(
            getTsunamiTerrainHeight(
              px - Math.sin(camYaw) * camDist,
              pz - Math.cos(camYaw) * camDist,
            ) + 1.3,
            py + (lookAtSeaRef.current ? 2.5 : 2.0) + Math.sin(camPitch) * camDist,
          ) + shakeY,
          pz - Math.cos(camYaw) * Math.cos(camPitch) * camDist,
        );
        camera.position.lerp(_camDesired, 1 - Math.exp(-9 * rawDt));
        camera.lookAt(_camTarget);
      }
      if (panicRoll !== 0) {
        camera.rotation.z += panicRoll;
      }

      // Update live Seismograph waveform ref & HP bar ref smoothly every frame
      seismographValueRef.current = sampleSeismicNoise(
        visualTimeSec,
        tsState.quakeIntensity,
      ).seismographSignal;
      if (healthBarRef.current) {
        healthBarRef.current.style.transform = `scaleX(${Math.max(0, health / 100)})`;
      }
      if (damageVignetteRef.current) {
        damageVignetteRef.current.style.opacity =
          inWater || health < 35 ? String(Math.min(0.65, inWater ? 0.45 : (35 - health) / 50)) : '0';
      }

      if (playing && !finishHandledRef.current) {
        const atSafeHill =
          Math.hypot(
            px - TSUNAMI_WORLD.safeZoneCenter.x,
            pz - TSUNAMI_WORLD.safeZoneCenter.z,
          ) <= TSUNAMI_WORLD.safeZoneRadius && py >= activePreset.safeElevationM;

        if (atSafeHill) {
          finishHandledRef.current = true;
          const totalTaskSaved = npcs.filter((n) => n.def.isTaskNpc && n.recruited).length;
          const scored = computeTsunamiScore({
            completed: true,
            magnitude: activePreset.magnitude,
            healthLeft: health,
            taskNpcsSaved: totalTaskSaved,
            quizCorrect: quizStatsRef.current.correct,
            quizTotal: quizStatsRef.current.total,
            elapsedSimSec: simTimeSec,
          });
          audio.playChime('victory');
          radio.broadcast(
            'Hebat! Kamu berhasil mencapai Titik Kumpul Bukit Aman di atas ketinggian 20 meter!',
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
            crowdNpcsTotal: 9,
            quizCorrect: quizStatsRef.current.correct,
            quizTotal: quizStatsRef.current.total,
            healthLeft: Math.round(health),
            minFocus: Math.round(minFocus),
            finalFocus: Math.round(focus),
            breakerCut,
            medkitsUsed: usedMedkitIds.size,
            protectedDuringQuake,
            distanceTraveled: Math.round(distanceTraveled),
            splitTimes,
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
            crowdNpcsTotal: 9,
            quizCorrect: quizStatsRef.current.correct,
            quizTotal: quizStatsRef.current.total,
            healthLeft: 0,
            minFocus: Math.round(minFocus),
            finalFocus: Math.round(focus),
            breakerCut,
            medkitsUsed: usedMedkitIds.size,
            protectedDuringQuake,
            distanceTraveled: Math.round(distanceTraveled),
            splitTimes,
          });
        }
      }

      if (!isContextLost) {
        renderer.render(scene, camera);
        if (isSoftwareGl && !playing) softwareStaticKey = staticKey;
      }

      // Throttled unified HudSnapshot emission (~8 Hz + initial immediate frame)
      if (lastHudEmit < 0 || visualTimeSec - lastHudEmit > 0.12) {
        lastHudEmit = visualTimeSec;
        const recruitedNow = npcs.filter((n) => n.def.isTaskNpc && n.recruited).length;
        const taskSavedCount = Math.max(taskSaved, recruitedNow);
        const pendingNpcs = npcs
          .filter((n) => n.def.isTaskNpc && !n.recruited)
          .map((n) => ({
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
        });

        const objectives = buildTsunamiObjectives({
          phase: tsState.phase,
          taskSaved: taskSavedCount,
          taskTotal: 6,
          elevationM: py,
          safeElevationM: activePreset.safeElevationM,
          distToHillM: distToHill,
        });

        // Project 3D waypoint toward nearest unrecruited task NPC (<28m) or Bukit Aman
        const wpSource =
          nearestTask ??
          pendingNpcs
            .map((n) => ({ ...n, d: Math.hypot(n.x - px, n.z - pz) }))
            .sort((a, b) => a.d - b.d)
            .find((n) => n.d < 28);
        const wpWorldX = wpSource ? wpSource.x : TSUNAMI_WORLD.safeZoneCenter.x;
        const wpWorldZ = wpSource ? wpSource.z : TSUNAMI_WORLD.safeZoneCenter.z;
        const wpWorldY = getTsunamiTerrainHeight(wpWorldX, wpWorldZ) + (wpSource ? 2.5 : 4.2);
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
          distance: wpSource
            ? Math.round(Math.hypot(wpSource.x - px, wpSource.z - pz))
            : distToHill,
          label: wpSource
            ? `Ajak ${'def' in wpSource ? wpSource.def.name : wpSource.name}`
            : 'Bukit Aman',
          kind: wpSource ? 'npc' : 'exit',
          relativeAngleDeg: wpSource
            ? markers.find((m) => m.id === ('def' in wpSource ? wpSource.def.id : wpSource.id))?.relativeAngleDeg ?? 0
            : primaryMarker?.relativeAngleDeg ?? 0,
        };

        const showBeacon = mode === 'playing' && tsState.phase !== 'resolved';
        objBeaconMesh.visible = showBeacon;
        if (showBeacon) {
          const pulseScale = 1 + Math.sin(visualTimeSec * 4.2) * 0.12;
          const bY = getTsunamiTerrainHeight(wpWorldX, wpWorldZ) + 0.05;
          objBeaconMesh.position.set(wpWorldX, bY, wpWorldZ);
          objBeaconMesh.scale.setScalar(pulseScale);
          objBeaconMat.color.setHex(
            waypointScreen.kind === 'exit' ? 0x00ff88 : waypointScreen.kind === 'npc' ? 0x38bdf8 : 0xf5a623,
          );
          objBeaconMat.opacity = 0.56 + Math.sin(visualTimeSec * 4.2) * 0.22;
        }

        if (mode === 'playing' && tsState.phase !== 'resolved') {
          const waypoints = computeTsunamiPathWaypoints(px, pz, wpWorldX, wpWorldZ);
          const pulseSpeed = 5.2;
          const targetHex =
            waypointScreen.kind === 'exit'
              ? 0x00ff88
              : waypointScreen.kind === 'npc'
                ? 0x38bdf8
                : 0xf5a623;
          let placed = 0;
          let prevX = px;
          let prevZ = pz;
          const stepMeters = 1.4;
          const trailPoints: Array<{ x: number; z: number }> = [{ x: px, z: pz }];

          for (const wp of waypoints) {
            const segDx = wp.x - prevX;
            const segDz = wp.z - prevZ;
            const segLen = Math.hypot(segDx, segDz);
            if (segLen > 0.85) {
              const dirAngle = computeFloorChevronAngle(segDx, segDz);
              const startD = placed === 0 ? 1.1 : 0.4;
              for (let d = startD; d < segLen - 0.5 && placed < CHEVRON_COUNT; d += stepMeters) {
                const t = d / segLen;
                const cx = prevX + segDx * t;
                const cz = prevZ + segDz * t;
                const cy = getTsunamiTerrainHeight(cx, cz) + 0.05;
                const slot = chevronMeshes[placed];
                const wave = 0.5 + 0.5 * Math.sin(visualTimeSec * pulseSpeed - placed * 0.72);
                const coreOpacity = Math.min(1, 0.36 + wave * 0.58);
                const haloOpacity = Math.min(0.88, 0.18 + wave * 0.34);
                const haloScale = 1 + wave * 0.12;

                slot.mesh.visible = true;
                slot.mesh.position.set(cx, cy, cz);
                slot.mesh.rotation.y = dirAngle;
                slot.mat.color.setHex(targetHex);
                slot.mat.opacity = coreOpacity;

                slot.halo.visible = true;
                slot.halo.position.set(cx, cy - 0.004, cz);
                slot.halo.rotation.y = dirAngle;
                slot.halo.scale.setScalar(haloScale);
                slot.haloMat.color.setHex(targetHex);
                slot.haloMat.opacity = haloOpacity;

                trailPoints.push({ x: cx, z: cz });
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
          for (let i = 0; i < trailPoints.length - 1 && ribbonIdx < trailRibbons.length; i++) {
            const a = trailPoints[i];
            const b = trailPoints[i + 1];
            const rdx = b.x - a.x;
            const rdz = b.z - a.z;
            const rLen = Math.hypot(rdx, rdz);
            if (rLen < 0.2 || rLen > 6.0) continue;
            const r = trailRibbons[ribbonIdx];
            const rWave = 0.5 + 0.5 * Math.sin(visualTimeSec * pulseSpeed - i * 0.72);
            r.mesh.visible = true;
            const midX = (a.x + b.x) * 0.5;
            const midZ = (a.z + b.z) * 0.5;
            const midY = getTsunamiTerrainHeight(midX, midZ) + 0.042;
            r.mesh.position.set(midX, midY, midZ);
            r.mesh.rotation.y = Math.atan2(rdx, rdz);
            r.mesh.scale.set(1, 1, rLen);
            r.mat.color.setHex(targetHex);
            r.mat.opacity = Math.min(0.62, 0.14 + rWave * 0.2);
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

        const minimapNpcs: MinimapNpcPin[] = npcs
          .filter((n) => !n.reachedSafe)
          .map((n) => ({
            x: n.x,
            z: n.z,
            following: n.recruited || n.evacuating,
            injured: false,
          }));

        const tsPrompt = nearBreaker
          ? {
              id: TSUNAMI_COASTAL_BREAKER.id,
              label: isTouchNow ? TSUNAMI_COASTAL_BREAKER.label : `${TSUNAMI_COASTAL_BREAKER.label} [E]`,
              progress: 0,
              eligible: true,
              blockedMessage: null,
              actionPose: 'flip_switch' as const,
            }
          : nearMedkit
            ? {
                id: nearMedkit.id,
                label: isTouchNow ? `Pakai ${nearMedkit.label} (+25 HP)` : `Pakai ${nearMedkit.label} (+25 HP) [E]`,
                progress: 0,
                eligible: true,
                blockedMessage: null,
                actionPose: 'pickup_low' as const,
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
              ? 'Waspadai getaran gempa & surut air laut — ajak 6 warga tugas'
              : nearBreaker
                ? isTouchNow
                  ? 'Ketuk tombol Aksi untuk memutus panel listrik pantai agar kabel aman!'
                  : 'Tekan [E/F] untuk memutus panel listrik pantai agar kabel aman!'
                : nearMedkit
                  ? isTouchNow
                    ? `Ketuk tombol Aksi untuk memakai ${nearMedkit.label} (+25 HP)`
                    : `Tekan [E/F] untuk memakai ${nearMedkit.label} (+25 HP)`
                  : nearestTask
                    ? isTouchNow
                      ? `Dekat ${nearestTask.def.name} — ketuk tombol Ajak`
                      : `Dekat ${nearestTask.def.name} — tekan [E/F]`
                    : isTouchNow
                      ? 'Lompati / merunduk melewati rintangan & lari ke Bukit Aman (≥ 20m)'
                      : 'Lompati [Space] / merunduk [C] rintangan & lari ke Bukit Aman (≥ 20m)',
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
          hazardsCleared: quizStatsRef.current.correct + Number(breakerCut),
          hazardsTotal: 4,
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
          hazardsSpotted: Number(breakerCut) + usedMedkitIds.size,
          hazardsSpotTotal: 1 + TSUNAMI_MEDKITS.length,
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
                    ...TSUNAMI_OBSTACLES.filter((o) => !(o.clearedByBreaker && breakerCut)).map((o) => ({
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
            crowdTotal: 9,
            inWater,
            lookingAtSea: lookAtSeaRef.current,
          },
        };
        onHudUpdateRef.current(snapshot);
      }

      if (isSoftwareGl) afterDraw(tick);
      else rafId = requestAnimationFrame(tick);
    };

    if (isSoftwareGl) afterDraw(tick);
    else rafId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
      resizeObs?.disconnect();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearAllInputs);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUpOrCancel);
      renderer.domElement.removeEventListener('pointercancel', onPointerUpOrCancel);
      renderer.domElement.removeEventListener('lostpointercapture', onPointerUpOrCancel);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
      window.removeEventListener('wheel', onWheelZoom);
      window.removeEventListener('touchstart', onTouchStartPinch);
      window.removeEventListener('touchmove', onTouchMovePinch);
      window.removeEventListener('touchend', onTouchEndPinch);
      window.removeEventListener('touchcancel', onTouchEndPinch);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      audio.dispose();
      radio.dispose();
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
      renderer.dispose();
      renderer.forceContextLoss?.();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [damageVignetteRef, healthBarRef, seismographValueRef, touchInputRef]);

  return (
    <div className="relative w-full h-full overflow-hidden select-none bg-[#0a1929]">
      <div ref={mountRef} className="w-full h-full" />

      {contextLost && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#071526]/95 p-6 text-center">
          <div className="k3-panel rounded-2xl p-6 max-w-sm">
            <h2 className="font-display text-2xl font-bold text-white mb-2">Tampilan Terjeda</h2>
            <p className="text-sm text-slate-300">Memulihkan tampilan simulasi...</p>
          </div>
        </div>
      )}

      {mode === 'playing' && quizUi.activeQuiz && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#001428]/78 p-4 pointer-events-auto">
          <div
            data-testid="tsunami-quiz-modal"
            className="k3-panel rounded-xl overflow-hidden max-w-md w-full shadow-2xl"
          >
            <div className="bg-[#003A70] px-4 py-3 border-b border-[#0072CE]/45 flex items-center justify-between gap-2">
              <div className="text-xs sm:text-sm font-bold text-[#F5A623]">
                {quizUi.activeQuiz.title}
              </div>
              <span className="text-[10px] font-mono-num text-[#93c5fd] font-semibold">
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
                  const isRight = idx === quizUi.activeQuiz!.correctIndex;
                  const styleClass = !fb
                    ? 'k3-btn k3-btn-blue text-[#FFFFFF]'
                    : isRight
                      ? 'k3-btn k3-btn-green text-[#052013] font-bold'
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
                      ? 'bg-[#009B4D]/20 border-[#009B4D]/55 text-[#d1fae5]'
                      : 'bg-[#D92D20]/20 border-[#D92D20]/55 text-[#fee2e2]'
                  }`}
                >
                  <div className="font-bold mb-0.5">
                    {quizUi.quizFeedback.isCorrect ? 'Benar!' : 'Salah — pelajari prosedur ini:'}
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
