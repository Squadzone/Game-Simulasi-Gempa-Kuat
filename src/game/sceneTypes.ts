import type {
  ActiveWaypoint,
  AftershockWarningInfo,
  ChallengeMode,
  CompassMarker,
  FloorId,
  InteractableNode,
  MinimapState,
  ObstacleCue,
  QuakePhase,
  StudentGrade,
  WorkSessionSnapshot,
  ZoneLessonToast,
} from './earthquakeEngine';
import type { NpcPanicSnapshot, NpcSpeechBubbleState } from './npcDialogues';
import type { ActionPose } from './playerCharacter';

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
  objectiveSteps: import('./earthquakeEngine').ObjectiveStep[];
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

export const EYE_STAND = 1.62;
export const EYE_CROUCH = 0.44;
export const PLAYER_RADIUS = 0.3;

export function getActionPoseForNodeType(type: InteractableNode['type']): ActionPose {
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

export function safeVibrate(pattern: number | number[]): void {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  try {
    const nav = navigator as unknown as { userActivation?: { hasBeenActive?: boolean } };
    if (nav.userActivation && nav.userActivation.hasBeenActive === false) return;
    navigator.vibrate(pattern);
  } catch {
    // Ignore Vibration API security errors in iframe/sandboxes
  }
}

const CHILD_VOICE_SEEDS: Record<string, number> = {
  'npc-1': -0.7,
  'npc-2': 0.35,
  'npc-3': -0.35,
  'npc-4': 0.6,
  'npc-5': -0.1,
  'npc-6': 0.85,
};

const ADULT_VOICE_PROFILES: Record<string, { gender: 'male' | 'female'; seed: number }> = {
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

export function getNpcVoiceProfile(
  npcId: string,
  studentMode: boolean,
): { gender: 'male' | 'female' | 'child'; voiceSeed: number } {
  if (studentMode) {
    return { gender: 'child', voiceSeed: CHILD_VOICE_SEEDS[npcId] ?? 0 };
  }
  const profile = ADULT_VOICE_PROFILES[npcId];
  return { gender: profile?.gender ?? 'male', voiceSeed: profile?.seed ?? 0 };
}
