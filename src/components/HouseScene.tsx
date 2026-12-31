import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  EMERGENCY_BAG_ITEMS,
  EMERGENCY_BAG_MAX_SLOTS,
  HOUSE_EXTINGUISHER_POS,
  HOUSE_FAMILY_NPCS,
  HOUSE_MEDKITS,
  HOUSE_OBSTACLES,
  HOUSE_PREP_DURATION_SEC,
  HOUSE_QUIZ_BANK,
  HOUSE_ROOMS,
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
  getHouseZoneLesson,
  isInsideHouseShelter,
  resolveHouseCollision,
  saveEmergencyBagSelection,
  type HouseFamilyNpcDef,
  type HouseLightingMode,
  type HousePhase,
  type HouseZoneLessonKey,
} from '../game/houseEngine';
import { HOUSE_WORLD_PROP_TOTAL, buildHouseWorld } from '../game/houseWorldBuilder';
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
import { recordSplitPoint } from '../game/progression';
import { ROCKETBOX_PLAYER_URL } from '../game/rocketboxLoader';
import { createProceduralPBR, disposePBRSet } from '../utils/polyHavenLoader';
import { RadioAlertSystem, type RadioSubtitle } from '../utils/radioAlert';
import { isMobileTouchLayout } from '../utils/deviceMode';
import type {
  AssetLoadProgress,
  HousePrepController,
  HudSnapshot,
  TouchInputState,
  WaypointScreenIndicator,
} from './GameScene';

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
  waypointStage: number; // 0 = room exit, 1 = front door, 2 = assembly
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
    if (def.id === 'anak') return { x: -2.4, z: 2.75 }; // Kamar Anak 2 door into Ruang Tamu
    return { x: 1.5, z: 4.4 }; // Kakek in Ruang Tamu clear of TV console
  }
  if (stage === 1) {
    return { x: 0.5, z: 5.0 }; // Front main doorway inside
  }
  if (stage === 2) {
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
  const onLoadProgressRef = useRef(onLoadProgress);
  onLoadProgressRef.current = onLoadProgress;
  const onFinishRunRef = useRef(onFinishRun);
  onFinishRunRef.current = onFinishRun;

  const radioRef = useRef<RadioAlertSystem | null>(null);
  const quizOpenRef = useRef(false);
  const quizStatsRef = useRef({ correct: 0, total: 0 });
  const askedQuizIdsRef = useRef<Set<string>>(new Set());
  const finishHandledRef = useRef(false);
  const [quizUi, setQuizUi] = useState<{
    activeQuiz: FloorQuizQuestion | null;
    feedback: { selectedIndex: number; isCorrect: boolean; explanation: string } | null;
  }>({ activeQuiz: null, feedback: null });

  const openHouseQuiz = useCallback((quizId: string) => {
    if (quizOpenRef.current || askedQuizIdsRef.current.has(quizId)) return;
    const found = HOUSE_QUIZ_BANK.find((q) => q.id === quizId);
    if (!found) return;
    askedQuizIdsRef.current.add(quizId);
    quizOpenRef.current = true;
    setQuizUi({ activeQuiz: found, feedback: null });
  }, []);

  const handleSelectQuizOption = useCallback((idx: number) => {
    setQuizUi((prev) => {
      if (!prev.activeQuiz || prev.feedback) return prev;
      const isCorrect = idx === prev.activeQuiz.correctIndex;
      quizStatsRef.current.total += 1;
      if (isCorrect) quizStatsRef.current.correct += 1;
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
    setQuizUi({ activeQuiz: null, feedback: null });
  }, []);

  useEffect(() => {
    if (!radioRef.current) return;
    radioRef.current.setMuted(muted);
  }, [muted]);

  useEffect(() => {
    if (!radioRef.current) return;
    const isMenuOrEnded = mode === 'title' || mode === 'victory' || mode === 'gameover';
    if (isMenuOrEnded) {
      radioRef.current.reset();
      radioRef.current.setActive(false);
    } else {
      radioRef.current.setActive(true);
      radioRef.current.setPaused(mode !== 'playing' || !isPlaying);
    }
  }, [mode, isPlaying]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let disposed = false;
    finishHandledRef.current = false;
    quizOpenRef.current = false;
    quizStatsRef.current = { correct: 0, total: 0 };
    askedQuizIdsRef.current.clear();

    const radio = new RadioAlertSystem((sub) => {
      onSubtitleRef.current(sub);
    });
    radio.setMuted(mutedRef.current);
    radio.setActive(modeRef.current === 'playing' && isPlayingRef.current);
    radio.setPaused(modeRef.current !== 'playing' || !isPlayingRef.current);
    radioRef.current = radio;

    const isMobile =
      window.innerWidth < 768 ||
      Boolean(window.matchMedia?.('(pointer: coarse)')?.matches);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isMobile,
      powerPreference: 'high-performance',
    });
    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const glRenderer = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
    const isSoftwareGl = /swiftshader|llvmpipe|software/i.test(glRenderer);

    const maxDpr = isSoftwareGl ? 1.0 : Math.min(window.devicePixelRatio || 1, 1.5);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    renderer.setSize(container.clientWidth || window.innerWidth, Math.max(1, container.clientHeight || window.innerHeight));
    renderer.shadowMap.enabled = false;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    let isContextLost = false;
    const onContextLost = (e: Event) => {
      e.preventDefault();
      isContextLost = true;
    };
    const onContextRestored = () => {
      isContextLost = false;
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
      isNightInit ? 0.48 : isSoftwareGl ? 1.15 : 0.95,
    );
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(
      isNightInit ? 0x93c5fd : 0xfff3d6,
      isNightInit ? 0.45 : 1.75,
    );
    sun.position.set(12, 22, 16);
    sun.castShadow = false;
    scene.add(sun);

    let propsLoaded = 0;
    const propsTotal = HOUSE_WORLD_PROP_TOTAL;
    let charsLoaded = 0;
    const charsTotal = 1 + HOUSE_FAMILY_NPCS.length;
    const emitLoad = () => {
      if (disposed) return;
      const total = charsTotal + propsTotal;
      const loaded = charsLoaded + propsLoaded;
      onLoadProgressRef.current({
        modeGroup: 'house',
        loaded,
        total,
        ratio: total > 0 ? Math.min(1, loaded / total) : 1,
        charsLoaded,
        charsTotal,
        stages: {
          structure: true,
          environment: true,
          props: propsLoaded >= propsTotal,
          characters: charsLoaded >= charsTotal,
        },
        allLoaded: loaded >= total,
      });
    };

    const onPropSettled = () => {
      propsLoaded += 1;
      emitLoad();
    };

    const onCharSettled = () => {
      charsLoaded += 1;
      emitLoad();
    };

    const world = buildHouseWorld({ isMobile, onPropSettled });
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
      };
    });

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
    let stoveFireOut = false;
    const usedMedkitIds = new Set<string>();
    let medkitHealedAt = 0;
    let electricFlash = 0;
    let damageFlash = 0;
    let smokeLevel = 0;
    let minFocus = 100;
    let aftershockProtected = false;
    let distanceTraveled = 0;
    let splitTimes: SplitTimePoint[] = [];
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
    let prevInteractKeyDown = false;
    let pendingInteractTap = false;

    const finishPrepPhase = () => {
      if (prepDone) return;
      prepDone = true;
      quakeStartSec = elapsedSec;
      carriedItemId = null;
      syncCarryVisual(null);
      liveBagEval = evaluateEmergencyBag(packedIds);
      saveEmergencyBagSelection(packedIds);
      radio.broadcast(
        `Waktu persiapan selesai! Tas Siaga terisi ${packedIds.length}/${EMERGENCY_BAG_MAX_SLOTS} barang (${liveBagEval.essentialCount} esensial). Bersiaplah, gempa segera datang!`,
        'danger',
        'danger',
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
            'Tas Siaga penuh (6/6)! Hapus salah satu barang di daftar tas jika ingin menukar.',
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
          radio.broadcast(
            `${def.label} dimasukkan ke Tas Siaga (${packedIds.length}/${EMERGENCY_BAG_MAX_SLOTS}).`,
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
            `Membawa ${def.label} (${def.weightKg} kg) — antar ke Tas Siaga dekat pintu!`,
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
        finishPrep: finishPrepPhase,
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

    const isZoomSurface = (target: EventTarget | null) => {
      if (!target || !(target instanceof HTMLElement)) return false;
      if (target.closest('button, [data-joy-zone], [data-scrollable], input, select, textarea')) return false;
      return target === renderer.domElement || Boolean(target.closest('[data-look-zone]'));
    };

    const onWheelZoom = (e: WheelEvent) => {
      if (modeRef.current !== 'playing') return;
      const target = e.target as HTMLElement | null;
      if (target?.closest?.('[data-scrollable], button, input, select, textarea')) return;
      e.preventDefault();
      const delta = THREE.MathUtils.clamp(e.deltaY, -240, 240);
      targetCamZoom = THREE.MathUtils.clamp(targetCamZoom + delta * 0.0014, 0.65, 2.0);
    };

    const onTouchStartPinch = (e: TouchEvent) => {
      if (modeRef.current !== 'playing') return;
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
      if (modeRef.current !== 'playing') {
        isPinchingZoom = false;
        pinchLastDist = 0;
        return;
      }
      const t0 = e.touches[0];
      const t1 = e.touches[1];
      const dist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
      if (pinchLastDist > 8 && dist > 8) {
        const scale = pinchLastDist / dist;
        targetCamZoom = THREE.MathUtils.clamp(targetCamZoom * scale, 0.65, 2.0);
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

    const clearInputs = () => {
      keys.clear();
      dragPointerId = null;
      isPinchingZoom = false;
      pinchLastDist = 0;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      radio.unlock();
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
      if (modeRef.current !== 'playing' || !isPlayingRef.current || quizOpenRef.current) return;
      keys.add(e.code);
      if (e.code === 'KeyC' && !e.repeat) {
        isCrouching = !isCrouching;
        touchInputRef.current.crouching = isCrouching;
        prevTouchCrouch = isCrouching;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keys.delete(e.code);
    };
    const onPointerDown = (e: PointerEvent) => {
      radio.unlock();
      if (dragPointerId !== null || modeRef.current !== 'playing') return;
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
      if (dragPointerId !== e.pointerId || modeRef.current !== 'playing') return;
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
    };
    const resizeObs = new ResizeObserver(onResize);
    resizeObs.observe(container);

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearInputs);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('wheel', onWheelZoom, { passive: false });
    window.addEventListener('touchstart', onTouchStartPinch, { passive: true });
    window.addEventListener('touchmove', onTouchMovePinch, { passive: false });
    window.addEventListener('touchend', onTouchEndPinch, { passive: true });
    window.addEventListener('touchcancel', onTouchEndPinch, { passive: true });

    let rafId = 0;
    let timerId = 0;
    let lastTs = performance.now();
    let hudAccum = 0;
    let visualTimeSec = 0;
    let aftershockDamageAccum = 0;

    const afterDraw = (cb: (now: number) => void) => {
      const gl2 = renderer.getContext() as WebGL2RenderingContext | null;
      if (gl2 && typeof gl2.fenceSync === 'function') {
        const sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl2.flush();
        let polls = 0;
        const poll = () => {
          if (disposed) {
            if (sync) gl2.deleteSync(sync);
            return;
          }
          polls += 1;
          const st = sync && gl2.getSyncParameter(sync, gl2.SYNC_STATUS);
          if (st === gl2.UNSIGNALED && polls < 25) {
            timerId = window.setTimeout(poll, 25);
          } else {
            if (sync) gl2.deleteSync(sync);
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

    const tick = (now: number) => {
      if (disposed) return;
      const rawDt = Math.min(0.05, Math.max(0.004, (now - lastTs) / 1000));
      lastTs = now;
      visualTimeSec += rawDt;

      const activeRun =
        modeRef.current === 'playing' &&
        isPlayingRef.current &&
        !quizOpenRef.current &&
        !finishHandledRef.current;

      const bagEval = prepDone ? liveBagEval : bagEvalRef.current;
      const isNight = lightingModeRef.current === 'night';
      const activeMag = targetMagnitudeRef.current || 6.4;

      if (activeRun) {
        elapsedSec += rawDt;

        // Sync touch crouch toggle & Ctrl crouch
        const touch = touchInputRef.current;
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
          const next = resolveHouseCollision(
            px + wx * speed * rawDt,
            pz + wz * speed * rawDt,
            0.34,
            effectiveCrouching,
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
          }
          const targetYaw = Math.atan2(-wx, -wz);
          let diff = targetYaw - pYaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          pYaw += diff * Math.min(1, rawDt * 12);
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
        stumbling = false;

        // Auto-complete prep phase when 2-minute countdown expires
        if (!prepDone && elapsedSec >= HOUSE_PREP_DURATION_SEC) {
          finishPrepPhase();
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
              ? 'Waktu persiapan 2 menit! Kumpulkan 6 barang penting dari rumah & masukkan ke Tas Siaga dekat pintu.'
              : 'Waktu persiapan 2 menit! Kumpulkan 6 barang penting dari rumah & masukkan ke Tas Siaga dekat pintu [E].',
            'info',
            'chime',
            6500,
            'housePrep',
          );
        } else if (phState.phase === 'calm' && !announcedStart) {
          announcedStart = true;
          radio.broadcast(
            isTouchNow
              ? 'Kenali meja makan kokoh di depanmu. Saat guncangan mulai, ketuk Merunduk & tahan Bertahan!'
              : 'Kenali meja makan kokoh di depanmu. Saat guncangan mulai, merunduklah [C] & tahan [E]!',
            'info',
            'chime',
            5000,
            'houseStart',
          );
        }
        if (phState.phase === 'shaking' && !announcedShaking) {
          announcedShaking = true;
          const magAudioKey =
            activeMag >= 9.0
              ? 'houseShaking_9_1'
              : activeMag >= 8.0
                ? 'houseShaking_8_2'
                : activeMag >= 7.0
                  ? 'houseShaking_7_4'
                  : 'houseShaking_6_0';
          radio.broadcast(
            isTouchNow
              ? `Gempa M ${activeMag.toFixed(1)}! Ketuk Merunduk di kolong Meja Makan / Belajar & tahan Bertahan!`
              : `Gempa M ${activeMag.toFixed(1)}! Merunduk [C] di kolong Meja Makan / Belajar & tahan [E]!`,
            'danger',
            'danger',
            6000,
            magAudioKey,
          );
        } else if (phState.phase === 'evacuation' && !announcedEvac) {
          announcedEvac = true;
          radio.broadcast(
            'Guncangan mereda! Tutup gas LPG, matikan MCB, ambil Tas Siaga & ajak keluarga!',
            'info',
            'chime',
            7000,
            'houseEvacuation',
          );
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
            taskProgress += rawDt / nearestTask.holdDurationSec;
            if (taskProgress >= 1) {
              taskProgress = 0;
              activeTaskId = null;
              if (nearestTask.id === 'gas_valve') {
                gasClosed = true;
                radio.broadcast(
                  'Regulator Gas LPG berhasil ditutup! Aman dari risiko kebakaran.',
                  'safe',
                  'chime',
                  4800,
                  'houseGasClosed',
                );
                openHouseQuiz('house_quiz_lpg');
              } else if (nearestTask.id === 'mcb_panel') {
                mcbTripped = true;
                radio.broadcast(
                  'Panel MCB dimatikan! Arus listrik rumah diputus demi keamanan.',
                  'safe',
                  'chime',
                  4800,
                  'houseMcbOff',
                );
              } else if (nearestTask.id === 'tas_siaga') {
                bagPicked = true;
                if (bagEval.hasFirstAid) {
                  health = Math.min(100, health + 20);
                }
                radio.broadcast(
                  bagEval.hasFirstAid
                    ? `Tas Siaga diambil (${bagEval.essentialCount}/6 esensial) · +20 HP P3K!`
                    : `Tas Siaga diambil (${bagEval.essentialCount}/6 esensial).`,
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
          actionPose: 'pickup_low' | 'spray_apar';
        } | null = null;

        if (obstaclesActive) {
          // Check proximity cues & damage for indoor post-quake obstacles
          for (const obs of HOUSE_OBSTACLES) {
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
                radio.broadcast(
                  'Api kecil di kompor padam! Segera tutup regulator gas LPG.',
                  'safe',
                  'chime',
                  4500,
                  'houseStoveFireOut',
                );
              }
            }
          }

          // Indoor smoke haze (mitigated by crouching, cleared outdoors or once fire/gas secured)
          const indoor = pz < 5.5;
          const targetSmoke = !indoor
            ? 0
            : (!stoveFireOut ? 0.36 : 0) + (!gasClosed ? 0.16 : 0);
          const adjustedSmoke = isCrouching ? targetSmoke * 0.45 : targetSmoke;
          smokeLevel += (adjustedSmoke - smokeLevel) * Math.min(1, rawDt * 2.2);
        } else {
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
                actionPose: 'pickup_low',
              };
              if (interactTapped) {
                usedMedkitIds.add(mk.id);
                health = Math.min(100, health + 25);
                medkitHealedAt = visualTimeSec;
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

        // Update 4 Family NPCs (recruit radius boosted by whistle/masker!)
        const recruitRadius = bagPicked && bagEval.hasWhistle ? 4.8 : 2.3;
        for (const f of familyNpcs) {
          if (!f.joined && !isPrepPhase) {
            const dPlayer = Math.hypot(px - f.x, pz - f.z);
            if (dPlayer <= recruitRadius && (phState.phase !== 'calm' || holdingInteract)) {
              f.joined = true;
              f.marker.material = markerMatJoined;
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
            const wp = getFamilyRouteWaypoint(f.def, f.waypointStage);
            const dx = wp.x - f.x;
            const dz = wp.z - f.z;
            const dist = Math.hypot(dx, dz);
            if (dist < 0.65) {
              if (f.waypointStage < 3) {
                f.waypointStage += 1;
              } else {
                f.inYard = true;
                f.marker.visible = false;
              }
            } else {
              const step = 2.65 * f.def.speedMul * rawDt;
              const nx = f.x + (dx / dist) * Math.min(dist, step);
              const nz = f.z + (dz / dist) * Math.min(dist, step);
              const col = resolveHouseCollision(nx, nz, 0.28, false);
              f.x = col.x;
              f.z = col.z;
              f.yaw = Math.atan2(-dx, -dz);
            }
          }

          f.rig.root.position.set(f.x, 0, f.z);
          f.rig.root.rotation.y = f.yaw;
          f.marker.visible = !isPrepPhase && !f.inYard;
          f.marker.rotation.y = visualTimeSec * 2.2;
          f.rig.update({
            dt: rawDt,
            speed: f.joined && !f.inYard ? 2.4 * f.def.speedMul : 0,
            isMoving: f.joined && !f.inYard,
            stumbling: false,
            isCrouching: !f.joined && phState.phase === 'shaking',
            inShelter: false,
            isHoldingOn: false,
            isProtectingHead: !f.joined && phState.phase === 'shaking',
            isPushingDoor: false,
            breachPulse: 0,
            shakeIntensity: phState.quakeIntensity,
          });
        }

        // Update player rig & world visuals
        playerRig.root.position.set(px, jumpY, pz);
        playerRig.root.rotation.y = pYaw;
        playerRig.update({
          dt: rawDt,
          speed: isMoving ? speed : 0,
          isMoving,
          isAirborne: jumpY > 0.08,
          stumbling: stumbling || (phState.quakeIntensity > 0.35 && !effectiveCrouching && !isHoldingOn),
          isCrouching: effectiveCrouching,
          inShelter,
          isHoldingOn,
          isProtectingHead,
          isPushingDoor: false,
          actionPose:
            activeTaskId === 'gas_valve'
              ? 'turn_valve'
              : activeTaskId === 'mcb_panel'
                ? 'flip_switch'
                : activeTaskId === 'tas_siaga'
                  ? 'pickup_low'
                  : undefined,
          actionProgress: taskProgress,
          breachPulse: taskProgress,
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
        const needsLight = isNight || mcbTripped;
        flashlight.intensity = needsLight
          ? bagPicked && bagEval.hasFlashlight
            ? 3.8
            : 1.75
          : 0;
        flashlight.distance = bagPicked && bagEval.hasFlashlight ? 19 : 12;
        flashlight.position.set(px, isCrouching ? 0.85 : 1.45, pz);
        flashlightTarget.position.set(
          px - Math.sin(camYaw) * 6,
          0.6,
          pz - Math.cos(camYaw) * 6,
        );

        // Sky & ambient sync (reuse Color instances — zero GC per frame)
        scene.background = isNight ? skyNightColor : skyDayColor;
        hemi.intensity = isNight ? (mcbTripped ? 0.22 : 0.42) : 0.95;
        sun.intensity = isNight ? 0.38 : 1.75;

        // Seismograph feed
        seismographValueRef.current =
          phState.quakeIntensity > 0.02
            ? sampleSeismicNoise(visualTimeSec, phState.quakeIntensity).seismographSignal
            : sampleSeismicNoise(visualTimeSec, 0.04).seismographSignal * 0.15;

        // Check completion
        if (prepDone && playerInYard && familyNpcs.filter((n) => n.inYard).length >= familyNpcs.length && !finishHandledRef.current) {
          finishHandledRef.current = true;
          radio.broadcast(
            'Hebat! Seluruh keluarga berhasil berkumpul di halaman terbuka dengan selamat!',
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
        const quakeShake = phState.quakeIntensity * 0.14;
        const shX = quakeShake > 0 ? Math.sin(visualTimeSec * 41) * quakeShake : 0;
        const shY = quakeShake > 0 ? Math.cos(visualTimeSec * 37) * quakeShake * 0.7 : 0;

        camZoom = THREE.MathUtils.damp(camZoom, targetCamZoom, 10, rawDt);
        const targetFov = THREE.MathUtils.clamp(
          (cameraModeRef.current === 'first' ? 70 : isMobile ? 64 : 58) +
            (camZoom - 1.0) * 16 -
            focusBlur * 4,
          46,
          88,
        );
        if (Math.abs(camera.fov - targetFov) > 0.1) {
          camera.fov = targetFov;
          camera.updateProjectionMatrix();
        }
        if (cameraModeRef.current === 'first') {
          world.setFrontCutaway(false);
          camera.position.set(px + shX, (isCrouching ? 0.72 : 1.54) + shY, pz);
          camera.lookAt(
            px - Math.sin(camYaw) * 4,
            (isCrouching ? 0.65 : 1.4) - Math.sin(camPitch - 0.3) * 2.2 + panicPitch * 2.5,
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
          camera.position.set(cx + shX, cy + shY, cz);
          camera.lookAt(px, 1.0, pz);
        }
        if (panicRoll !== 0) {
          camera.rotation.z += panicRoll;
        }

        // Direct DOM micro-updates (use scaleX to match HUD transform bar)
        if (healthBarRef.current) {
          healthBarRef.current.style.transform = `scaleX(${Math.max(0, Math.min(1, health / 100))})`;
        }
        if (damageVignetteRef.current) {
          const lowHpVig = health < 35 ? (35 - health) / 50 : 0;
          damageVignetteRef.current.style.opacity = `${Math.min(0.65, Math.max(phState.quakeIntensity * 0.25, lowHpVig, damageFlash * 0.45))}`;
        }

        // Emit HUD snapshot ~10Hz
        hudAccum += rawDt;
        if (hudAccum >= 0.1) {
          hudAccum = 0;
          const pendingFamily = familyNpcs.filter((n) => !n.joined);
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
          let waypointScreen: WaypointScreenIndicator | null = null;
          let wpX: number = HOUSE_WORLD.assemblyCenter.x;
          let wpZ: number = HOUSE_WORLD.assemblyCenter.z;
          let wpLabel = 'Titik Kumpul';
          let wpKind: WaypointScreenIndicator['kind'] = 'exit';
          let wpY = 1.65;
          const carriedDef = carriedItemId ? getEmergencyBagItem(carriedItemId) : undefined;
          const nearestPrepDef = nearestPrepItemId ? getEmergencyBagItem(nearestPrepItemId) : undefined;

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
          } else if (nearestTask) {
            wpX = nearestTask.x;
            wpZ = nearestTask.z;
            wpLabel = nearestTask.label;
            wpKind = 'action';
          } else if (pendingFamily.length > 0 && phState.phase !== 'shaking') {
            wpX = pendingFamily[0].x;
            wpZ = pendingFamily[0].z;
            wpLabel = pendingFamily[0].def.name;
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

          _projVec.set(wpX, wpY, wpZ).project(camera);
          const inFront = _projVec.z <= 1;
          const normX = inFront ? (_projVec.x + 1) * 0.5 : (1 - _projVec.x) * 0.5;
          const normY = inFront ? (1 - _projVec.y) * 0.5 : 0.16;
          const onScreen = inFront && normX >= 0.08 && normX <= 0.92 && normY >= 0.12 && normY <= 0.86;
          waypointScreen = {
            x: Math.max(0.08, Math.min(0.92, normX)),
            y: Math.max(0.14, Math.min(0.84, normY)),
            visible: true,
            onScreen,
            distance: Math.round(Math.hypot(wpX - px, wpZ - pz)),
            label: wpLabel,
            kind: wpKind,
            relativeAngleDeg: markers[0]?.relativeAngleDeg ?? 0,
          };

          const showBeacon = mode === 'playing' && phState.phase !== 'resolved' && !quizUi.activeQuiz;
          objBeaconMesh.visible = showBeacon;
          if (showBeacon) {
            const pulseScale = 1 + Math.sin(visualTimeSec * 4.2) * 0.12;
            objBeaconMesh.position.set(wpX, 0.034, wpZ);
            objBeaconMesh.scale.setScalar(pulseScale);
            objBeaconMat.color.setHex(
              wpKind === 'exit' ? 0x00a859 : wpKind === 'npc' ? 0x38bdf8 : 0xf5a623,
            );
            objBeaconMat.opacity = 0.56 + Math.sin(visualTimeSec * 4.2) * 0.22;
          }

          if (mode === 'playing' && phState.phase !== 'resolved' && !quizUi.activeQuiz) {
            const waypoints = computeHousePathWaypoints(px, pz, wpX, wpZ);
            const pulseSpeed = 5.2;
            const targetHex =
              wpKind === 'exit'
                ? 0x00ff88
                : wpKind === 'npc'
                  ? 0x38bdf8
                  : 0xf5a623;
            const chevY = 0.04;
            const ribbonY = 0.032;
            let placed = 0;
            let prevX = px;
            let prevZ = pz;
            const stepMeters = 1.1;
            const trailPoints: Array<{ x: number; z: number }> = [{ x: px, z: pz }];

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
                  const wave = 0.5 + 0.5 * Math.sin(visualTimeSec * pulseSpeed - placed * 0.72);
                  const coreOpacity = Math.min(1, 0.36 + wave * 0.58);
                  const haloOpacity = Math.min(0.88, 0.18 + wave * 0.34);
                  const haloScale = 1 + wave * 0.12;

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
              if (rLen < 0.2 || rLen > 4.5) continue;
              const r = trailRibbons[ribbonIdx];
              const rWave = 0.5 + 0.5 * Math.sin(visualTimeSec * pulseSpeed - i * 0.72);
              r.mesh.visible = true;
              r.mesh.position.set((a.x + b.x) * 0.5, ribbonY, (a.z + b.z) * 0.5);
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

          const minimapNpcs: MinimapNpcPin[] = familyNpcs.map((n) => ({
            x: n.x,
            z: n.z,
            injured: false,
            following: n.joined,
          }));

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
              : Number(gasClosed) + Number(mcbTripped) + Number(bagPicked) + Number(stoveFireOut),
            hazardsTotal: isPrepPhase ? EMERGENCY_BAG_MAX_SLOTS : 4,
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
            hazardsSpotted: isPrepPhase ? 0 : Number(stoveFireOut) + usedMedkitIds.size,
            hazardsSpotTotal: isPrepPhase
              ? 0
              : 1 + HOUSE_MEDKITS.filter((mk) => activeMag >= mk.minMagnitude).length,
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
                    ...HOUSE_OBSTACLES.filter((o) => !(o.clearedByMcb && mcbTripped)).map((o) => ({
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
          };
          onHudUpdateRef.current(snapshot);
        }
      }

      // Smooth live 3D cutaway showcase orbit behind main menu; keep player camera when paused/quiz open
      if (!activeRun) {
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
          camera.position.set(px, isCrouching ? 0.72 : 1.54, pz);
          camera.lookAt(
            px - Math.sin(camYaw) * 4,
            (isCrouching ? 0.65 : 1.4) - Math.sin(camPitch - 0.3) * 2.2,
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

      renderer.render(scene, camera);
      if (isSoftwareGl) afterDraw(tick);
      else rafId = requestAnimationFrame(tick);
    };

    if (isSoftwareGl) afterDraw(tick);
    else rafId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
      resizeObs.disconnect();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearInputs);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      if (housePrepControlRef) {
        housePrepControlRef.current = null;
      }
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('wheel', onWheelZoom);
      window.removeEventListener('touchstart', onTouchStartPinch);
      window.removeEventListener('touchmove', onTouchMovePinch);
      window.removeEventListener('touchend', onTouchEndPinch);
      window.removeEventListener('touchcancel', onTouchEndPinch);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      radio.dispose();
      world.dispose();
      playerRig.dispose();
      for (const n of familyNpcs) n.rig.dispose();
      markerGeo.dispose();
      markerMatPending.dispose();
      markerMatJoined.dispose();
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
      disposePBRSet(fabMaps);
      disposePBRSet(metMaps);
      envTarget?.dispose();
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
      {quizUi.activeQuiz && (
        <div
          data-testid="house-quiz-modal"
          className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#040c18]/88"
          role="dialog"
          aria-modal="true"
          aria-label={quizUi.activeQuiz.title}
        >
          <div className="k3-panel rounded-2xl max-w-md w-full p-5 text-[#FFFFFF]">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#F5A623] mb-1">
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
                    key={opt}
                    type="button"
                    disabled={answered}
                    onClick={() => handleSelectQuizOption(idx)}
                    className={`k3-btn text-left px-3.5 py-2.5 rounded-xl text-xs font-medium leading-snug cursor-pointer ${
                      answered
                        ? isRight
                          ? 'k3-btn-green'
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
                    quizUi.feedback.isCorrect ? 'text-[#73eba9]' : 'text-[#fca5a5]'
                  }`}
                >
                  {quizUi.feedback.isCorrect ? 'Tepat Sekali!' : 'Kurang Tepat — Simak Pelajarannya:'}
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
