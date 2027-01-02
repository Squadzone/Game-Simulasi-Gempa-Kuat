import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHALLENGE_MODES,
  FLOOR_ELEVATION,
  MAGNITUDE_PRESETS,
  TOTAL_QUAKE_DURATION,
  WORK_SESSION_DURATION,
  advanceInteractableHold,
  appendTimelineEvent,
  buildDecisionLog,
  calculateDamage,
  calculateShelterAccuracy,
  clampPlayerPosition,
  computeAftershockEarlyWarning,
  computeEarthquakeDamageProfile,
  computeNpcTargetSpeed,
  computeSafetyScore,
  computeSpatialAudioPan,
  computeTerrainSlopePitch,
  dampAngleRad,
  evaluateEarthquake,
  evaluateIndoorSmokeHazard,
  evaluateNightAftershockQuake,
  evaluateScenarioQuake,
  findNearestInteractable,
  resolveNavTargetColors,
  formatTimeMMSS,
  generateRunVariation,
  getActiveObjectiveTarget,
  getDangerZoneAt,
  getFloorFromY,
  getFloorObjectiveSteps,
  getMagnitudeTaskDifficulty,
  isPointUnderLowHazard,
  isPointUnderShelter,
  resolveWalkablePosition,
  resolveWalkablePosition3D,
  sampleSeismicNoise,
  stepFocus,
  stepNpcCompanion,
  stepNpcCompanion3D,
  type AxisBox,
  type InteractableNode,
  type NpcCompanion,
  type PrologChecklist,
  type PuzzleFlags,
  type ShelterZone,
  type TrailPoint,
  type WalkableZone3D,
  type WaypointPositions,
} from './earthquakeEngine';
import { EarthquakeAudioEngine } from '../utils/audioEngine';

const TEST_SHELTERS: ShelterZone[] = [
  { id: 'desk-1', minX: -2.6, maxX: -0.6, minZ: -1.6, maxZ: -0.4, topY: 0.78, baseY: 14.0 },
];

const TEST_DANGERS: AxisBox[] = [
  { id: 'window', minX: -4, maxX: 4, minZ: -4.2, maxZ: -2.6, label: 'Kaca Jendela' },
];

test('phase sequence transitions from calm -> p_wave -> s_wave (M 9.1) -> aftershocks -> resolved', () => {
  assert.equal(evaluateEarthquake(0).phase, 'calm');
  assert.equal(evaluateEarthquake(40).phase, 'calm');
  assert.equal(evaluateEarthquake(46.5).phase, 'p_wave');
  assert.equal(evaluateEarthquake(53.5).phase, 's_wave');
  assert.equal(evaluateEarthquake(71.5).phase, 'aftershock_calm_1');
  assert.equal(evaluateEarthquake(71.5).evacuationOpen, true);
  assert.equal(evaluateEarthquake(95.5).phase, 'aftershock_1');
  assert.equal(evaluateEarthquake(121.5).phase, 'aftershock_2');
  const end = evaluateEarthquake(TOTAL_QUAKE_DURATION + 5);
  assert.equal(end.phase, 'resolved');
  assert.equal(end.evacuationOpen, true);
});

test('scenario quake supports immediate evacuation in chapter2/3 and extended aftershocks in full campaign', () => {
  const ch2 = evaluateScenarioQuake(1, 'chapter2', 9.1);
  assert.equal(ch2.evacuationOpen, true);
  const ch2Quake = evaluateScenarioQuake(22, 'chapter2', 9.1);
  assert.equal(ch2Quake.isShakingHazard, true);
  assert.ok(ch2Quake.magnitude >= 6.0);

  const lateCampaign = evaluateScenarioQuake(TOTAL_QUAKE_DURATION + 26, 'campaign', 9.1);
  assert.equal(lateCampaign.isShakingHazard, true);
  assert.equal(lateCampaign.evacuationOpen, true);
});

test('s_wave reaches M 9.1 peak and aftershocks reach M 6.8 - M 7.1', () => {
  let maxMain = 0;
  let maxA1 = 0;
  let maxA2 = 0;
  for (let t = 0; t <= TOTAL_QUAKE_DURATION; t += 0.2) {
    const s = evaluateEarthquake(t);
    if (s.phase === 's_wave') maxMain = Math.max(maxMain, s.magnitude);
    if (s.phase === 'aftershock_1') maxA1 = Math.max(maxA1, s.magnitude);
    if (s.phase === 'aftershock_2') maxA2 = Math.max(maxA2, s.magnitude);
  }
  assert.ok(maxMain >= 8.7 && maxMain <= 9.1, `Expected M 9.1 peak, got ${maxMain}`);
  assert.ok(maxA1 >= 6.5 && maxA1 <= 6.8, `Expected aftershock 1 ~6.8, got ${maxA1}`);
  assert.ok(maxA2 >= 6.8 && maxA2 <= 7.1, `Expected aftershock 2 ~7.1, got ${maxA2}`);
});

test('sampleSeismicNoise is smooth, deterministic, and scales strongly at M 9.1', () => {
  assert.equal(sampleSeismicNoise(10, 0).x, 0);
  assert.deepEqual(
    sampleSeismicNoise(5.0, 0.9, 1, 0.3),
    sampleSeismicNoise(5.0, 0.9, 1, 0.3),
  );
  const weak = sampleSeismicNoise(3.2, 0.2, 1, 0);
  const strong = sampleSeismicNoise(3.2, 1.0, 1, 0);
  assert.ok(Math.abs(strong.rotZ) > Math.abs(weak.rotZ) * 2);
});

test('magnitude presets scale peak magnitude, aftershocks, and shaking intensity', () => {
  let maxMain6 = 0;
  let maxA16 = 0;
  let maxInt6 = 0;
  let maxInt9 = 0;
  for (let t = 0; t <= TOTAL_QUAKE_DURATION; t += 0.25) {
    const s6 = evaluateEarthquake(t, 6.0);
    const s9 = evaluateEarthquake(t, 9.1);
    if (s6.phase === 's_wave') {
      maxMain6 = Math.max(maxMain6, s6.magnitude);
      maxInt6 = Math.max(maxInt6, s6.intensity);
    }
    if (s6.phase === 'aftershock_1') maxA16 = Math.max(maxA16, s6.magnitude);
    if (s9.phase === 's_wave') maxInt9 = Math.max(maxInt9, s9.intensity);
  }
  assert.ok(maxMain6 >= 5.7 && maxMain6 <= 6.0, `Expected M 6.0 peak, got ${maxMain6}`);
  assert.ok(maxA16 >= 4.3 && maxA16 <= 4.6, `Expected M 4.6 aftershock, got ${maxA16}`);
  assert.ok(maxInt6 < maxInt9 * 0.65, `Expected M 6.0 intensity (${maxInt6}) << M 9.1 (${maxInt9})`);
});

test('getFloorFromY maps elevations across all 5 building stories accurately', () => {
  assert.equal(getFloorFromY(FLOOR_ELEVATION.floor5), 'floor5');
  assert.equal(getFloorFromY(FLOOR_ELEVATION.floor4), 'floor4');
  assert.equal(getFloorFromY(FLOOR_ELEVATION.floor3), 'floor3');
  assert.equal(getFloorFromY(FLOOR_ELEVATION.floor2), 'floor2');
  assert.equal(getFloorFromY(FLOOR_ELEVATION.floor1), 'floor1');
  assert.equal(getFloorFromY(12.25), 'floor5');
  assert.equal(getFloorFromY(12.24), 'floor4');
  assert.equal(getFloorFromY(1.75), 'floor2');
  assert.equal(getFloorFromY(1.74), 'floor1');
});

test('shelter protection respects floor elevation and Drop-Cover-Hold mitigation', () => {
  assert.equal(isPointUnderShelter(-1.5, -1.0, false, TEST_SHELTERS, 0.12, 14.0), false);
  assert.equal(isPointUnderShelter(-1.5, -1.0, true, TEST_SHELTERS, 0.12, 14.0), true);
  assert.equal(isPointUnderShelter(-1.5, -1.0, true, TEST_SHELTERS, 0.12, 10.5), false);

  assert.equal(calculateDamage(20, true, false, true, true, false), 0);
  assert.ok(calculateDamage(20, true, false, true, false, false) > 0);
  assert.equal(calculateDamage(20, false, false, false, false, false), 20);
  assert.equal(calculateDamage(20, false, true, false, false, false), 25);
  assert.equal(calculateDamage(20, false, false, false, false, true), 7);
});

test('danger zone detection and single-room clamping', () => {
  assert.equal(getDangerZoneAt(0, -3.5, TEST_DANGERS)?.id, 'window');
  assert.equal(getDangerZoneAt(0, 0, TEST_DANGERS), null);

  const pushed = clampPlayerPosition(2.1, 0.5, 0.35, 4.5, 4.0, [
    { id: 'cabinet', minX: 2.0, maxX: 3.0, minZ: 0.0, maxZ: 1.0 },
  ]);
  assert.ok(pushed.x <= 1.65 + 1e-6);
});

test('resolveWalkablePosition allows doorway crossing and stops at walls', () => {
  const zones: AxisBox[] = [
    { id: 'office', minX: -4.5, maxX: 4.5, minZ: -3.8, maxZ: 3.8 },
    { id: 'door', minX: 1.35, maxX: 2.75, minZ: 3.2, maxZ: 4.6 },
    { id: 'corridor', minX: -5.0, maxX: 4.8, minZ: 4.04, maxZ: 7.6 },
  ];
  const zones3d: WalkableZone3D[] = zones.map((z) => ({ ...z, y: 14.0 }));

  // Straight movement through door
  const straight = resolveWalkablePosition3D(2.05, 14.0, 3.6, 2.05, 4.4, 0.3, zones3d, []);
  assert.ok(straight.z >= 4.35, `Straight passage expected z >= 4.35, got ${straight.z}`);

  // Diagonal movement through door
  const diagonal = resolveWalkablePosition3D(1.8, 14.0, 3.5, 2.3, 4.4, 0.3, zones3d, []);
  assert.ok(diagonal.z >= 4.35 && diagonal.x >= 2.2, `Diagonal passage through door expected (2.3, 4.4), got (${diagonal.x}, ${diagonal.z})`);

  // Angled slide into door
  const slide = resolveWalkablePosition3D(1.3, 14.0, 3.7, 2.1, 4.3, 0.3, zones3d, []);
  assert.ok(slide.x > 1.3 && slide.z > 3.7, `Doorway wall slide should advance both x and z, got (${slide.x}, ${slide.z})`);

  // Wall stops non-door crossing
  assert.ok(resolveWalkablePosition(0.0, 3.6, 0.0, 4.2, 0.3, zones, []).z <= 3.8);
});

test('resolveWalkablePosition3D climbs and descends switchback stair ramps continuously without floor snapping', () => {
  const stairwellZones: WalkableZone3D[] = [
    { id: 'f5-corridor', minX: -5.2, maxX: 4.0, minZ: 3.8, maxZ: 8.2, y: 14.0 },
    {
      id: 'w-f1',
      minX: -8.2,
      maxX: -5.0,
      minZ: 4.1,
      maxZ: 5.7,
      y: 14.0,
      rampAxis: 'x',
      yStart: 12.25,
      yEnd: 14.0,
    },
    { id: 'w-mid', minX: -9.1, maxX: -8.05, minZ: 4.1, maxZ: 7.9, y: 12.25 },
    {
      id: 'w-f2',
      minX: -8.2,
      maxX: -5.0,
      minZ: 6.3,
      maxZ: 7.9,
      y: 12.25,
      rampAxis: 'x',
      yStart: 12.25,
      yEnd: 10.5,
    },
    { id: 'f4-corridor', minX: -5.2, maxX: 4.0, minZ: 3.8, maxZ: 8.2, y: 10.5 },
  ];

  let x = -4.6;
  let y = 14.0;
  let z = 4.9;
  // Walk west down flight 1 toward mid-landing
  for (let i = 0; i < 20; i++) {
    const r = resolveWalkablePosition3D(x, y, z, x - 0.2, z, 0.25, stairwellZones, []);
    x = r.x;
    y = r.y;
    z = r.z;
  }
  assert.ok(x < -8.0, `Expected player to reach west mid-landing, got x=${x}`);
  assert.ok(Math.abs(y - 12.25) < 0.08, `Expected y ~ 12.25 at mid-landing, got ${y}`);

  // Walk south along mid-landing to z = 7.1
  for (let i = 0; i < 15; i++) {
    const r = resolveWalkablePosition3D(x, y, z, x, z + 0.18, 0.25, stairwellZones, []);
    x = r.x;
    y = r.y;
    z = r.z;
  }
  assert.ok(z > 6.9, `Expected z > 6.9 on south flight entrance, got z=${z}`);

  // Walk east down flight 2 into floor 4
  for (let i = 0; i < 22; i++) {
    const r = resolveWalkablePosition3D(x, y, z, x + 0.2, z, 0.25, stairwellZones, []);
    x = r.x;
    y = r.y;
    z = r.z;
  }
  assert.ok(x > -5.0, `Expected player to exit into floor4 corridor, got x=${x}`);
  assert.ok(Math.abs(y - 10.5) < 0.08, `Expected y ~ 10.5 on floor4, got ${y}`);
  assert.equal(getFloorFromY(y), 'floor4');

  // Walk back up from floor4 to floor5 smoothly
  for (let i = 0; i < 20; i++) {
    const r = resolveWalkablePosition3D(x, y, z, x - 0.2, z, 0.25, stairwellZones, []);
    x = r.x;
    y = r.y;
    z = r.z;
  }
  assert.ok(Math.abs(y - 12.25) < 0.15, `Expected upward stair climb back to mid-landing ~12.25, got ${y}`);
});

test('contextual interactable checks prerequisites, playerY proximity, and advances hold progress', () => {
  const nodes: InteractableNode[] = [
    {
      id: 'fire-f2',
      floor: 'floor2',
      type: 'fire_panel',
      label: 'Padamkan Api',
      hint: 'Semprotkan APAR ke api panel',
      x: 2,
      y: FLOOR_ELEVATION.floor2,
      z: 2,
      radius: 1.8,
      holdDuration: 1.5,
      progress: 0,
      status: 'ready',
      requiresFlag: 'hasExtinguisher',
      missingHint: 'Ambil tabung APAR dulu',
    },
  ];
  const flags: PuzzleFlags = {
    evacuationOpen: true,
    gasValveClosed: true,
    powerF5Off: true,
    liftLockF5: true,
    breakerF4Off: true,
    upsF4Off: true,
    alarmF4Pulled: true,
    stoveF3Off: true,
    valveF3Closed: true,
    spillMarkF3: true,
    hasExtinguisher: false,
    fireExtinguished: false,
    mcbShutOff: false,
    doorLatchF2Opened: false,
    doorReleased: false,
    hasGoBag: false,
    mainDoorOpened: false,
    wireBarrierF1: false,
  };

  // Standing on floor5 directly above should not match floor2 interactable
  const wrongFloor = findNearestInteractable(nodes, 'floor5', 2.2, 2.1, flags, FLOOR_ELEVATION.floor5);
  assert.equal(wrongFloor.node, null);

  const blocked = findNearestInteractable(nodes, 'floor2', 2.2, 2.1, flags, FLOOR_ELEVATION.floor2);
  assert.equal(blocked.eligible, false);
  assert.equal(blocked.blockedMessage, 'Ambil tabung APAR dulu');

  flags.hasExtinguisher = true;
  const ready = findNearestInteractable(nodes, 'floor2', 2.2, 2.1, flags, FLOOR_ELEVATION.floor2);
  assert.equal(ready.eligible, true);
  assert.equal(ready.blockedMessage, null);

  assert.equal(advanceInteractableHold(nodes[0], true, 0.75), false);
  assert.equal(nodes[0].status, 'in_progress');
  assert.equal(advanceInteractableHold(nodes[0], true, 0.8), true);
  assert.equal(nodes[0].status, 'completed');
});

test('NPC companion follows player, navigates breadcrumb stairs across floors, and crouches on aftershock', () => {
  const zones: AxisBox[] = [{ id: 'hall', minX: -10, maxX: 10, minZ: -10, maxZ: 10 }];
  const npc: NpcCompanion = {
    id: 'npc-1',
    name: 'Rekan Kantor',
    floor: 'floor2',
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    hp: 100,
    status: 'following',
    isProtecting: false,
    followSlotIndex: 0,
  };

  const step1 = stepNpcCompanion(npc, 4, 0, 0, false, false, 0.25, zones, []);
  assert.equal(step1.moved, true);
  assert.ok(npc.x > 0);

  const startHp = npc.hp;
  const stepProtected = stepNpcCompanion(npc, 4, 0, 0, true, true, 0.5, zones, []);
  assert.equal(stepProtected.tookAftershockDamage, false);
  assert.equal(npc.status, 'crouching');
  assert.equal(npc.hp, startHp);

  const stepExposed = stepNpcCompanion(npc, 4, 0, 0, true, false, 0.5, zones, []);
  assert.equal(stepExposed.tookAftershockDamage, true);
  assert.ok(npc.hp < startHp);

  // Test 3D stair breadcrumb descent
  const stairZones: WalkableZone3D[] = [
    { id: 'top', minX: -6, maxX: 0, minZ: 4, maxZ: 6, y: 14.0 },
    {
      id: 'ramp',
      minX: -8.2,
      maxX: -5.8,
      minZ: 4.1,
      maxZ: 5.7,
      y: 14.0,
      rampAxis: 'x',
      yStart: 12.25,
      yEnd: 14.0,
    },
    { id: 'mid', minX: -9.1, maxX: -8.0, minZ: 4.1, maxZ: 7.9, y: 12.25 },
  ];
  const trail: TrailPoint[] = [
    { x: -5.2, y: 14.0, z: 4.9 },
    { x: -6.8, y: 13.1, z: 4.9 },
    { x: -8.4, y: 12.25, z: 4.9 },
  ];
  const stairNpc: NpcCompanion = {
    id: 'npc-stair',
    name: 'Rekan',
    floor: 'floor5',
    x: -4.8,
    y: 14.0,
    z: 4.9,
    yaw: 0,
    hp: 100,
    status: 'following',
    isProtecting: false,
    followSlotIndex: 0,
  };
  for (let i = 0; i < 20; i++) {
    stepNpcCompanion3D(stairNpc, -8.4, 12.25, 6.2, 0, false, false, 0.1, stairZones, [], trail);
  }
  assert.ok(stairNpc.y < 13.2, `Expected NPC to descend stairwell via breadcrumbs, got y=${stairNpc.y}`);
});

test('safety preparedness 7-item score computation grades preparedness accurately', () => {
  const perfect = computeSafetyScore({
    dropCoverHold: true,
    stayedInsideDuringPeak: true,
    protectedDuringAftershock: true,
    avoidedElevator: true,
    neutralizedHazards: true,
    rescuedSurvivors: true,
    reachedAssemblyPoint: true,
  });
  assert.equal(perfect.score, 100);
  assert.equal(perfect.grade, 'Siaga Utama');

  const partial = computeSafetyScore({
    dropCoverHold: true,
    stayedInsideDuringPeak: true,
    protectedDuringAftershock: false,
    avoidedElevator: false,
    neutralizedHazards: false,
    rescuedSurvivors: false,
    reachedAssemblyPoint: false,
  });
  assert.equal(partial.score, 32);
  assert.equal(partial.grade, 'Perlu Latihan');
});

test('shelter accuracy and time formatting', () => {
  assert.equal(calculateShelterAccuracy(0, 0), 100);
  assert.equal(calculateShelterAccuracy(15, 30), 50);
  assert.equal(formatTimeMMSS(65.4), '1:05');
});

test('getFloorObjectiveSteps and getActiveObjectiveTarget advance cleanly across all 5 floors', () => {
  const baseFlags: PuzzleFlags = {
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
  const npcs: NpcCompanion[] = [
    {
      id: 'npc-1',
      name: 'Rekan Ruang Rapat',
      floor: 'floor5',
      x: 2.85,
      y: FLOOR_ELEVATION.floor5,
      z: 9.05,
      yaw: 0,
      hp: 100,
      status: 'trapped',
      isProtecting: false,
      followSlotIndex: 0,
    },
    {
      id: 'npc-2',
      name: 'Teknisi IT',
      floor: 'floor4',
      x: -2.4,
      y: FLOOR_ELEVATION.floor4,
      z: -2.1,
      yaw: 0,
      hp: 100,
      status: 'trapped',
      isProtecting: false,
      followSlotIndex: 1,
    },
    {
      id: 'npc-3',
      name: 'Staf Medis',
      floor: 'floor3',
      x: 2.8,
      y: FLOOR_ELEVATION.floor3,
      z: -1.8,
      yaw: 0,
      hp: 100,
      status: 'trapped',
      isProtecting: false,
      followSlotIndex: 2,
    },
    {
      id: 'npc-4',
      name: 'Staf Arsip',
      floor: 'floor2',
      x: -3.55,
      y: FLOOR_ELEVATION.floor2,
      z: -2.35,
      yaw: 0,
      hp: 100,
      status: 'trapped',
      isProtecting: false,
      followSlotIndex: 3,
    },
    {
      id: 'npc-5',
      name: 'Pengunjung Lobby',
      floor: 'floor1',
      x: 2.2,
      y: FLOOR_ELEVATION.floor1,
      z: 3.1,
      yaw: 0,
      hp: 100,
      status: 'trapped',
      isProtecting: false,
      followSlotIndex: 4,
    },
  ];
  const wayPos: WaypointPositions = {
    floor5Shelters: [
      { x: -1.65, z: -0.25 },
      { x: -1.65, z: 2.1 },
    ],
    floor5Door: { x: 2.05, z: 3.55 },
    floor5GasValve: { x: -1.65, z: 7.1 },
    floor5Power: { x: 0.85, z: 7.4 },
    floor5LiftLock: { x: 4.15, z: 4.28 },
    floor5Stairs: { x: -5.3, z: 4.9 },
    floor4Breaker: { x: 2.45, z: -0.95 },
    floor4Ups: { x: 3.45, z: -3.2 },
    floor4Alarm: { x: -3.85, z: -1.5 },
    floor4Stairs: { x: 5.5, z: 4.9 },
    floor3Stove: { x: -0.5, z: -0.82 },
    floor3Valve: { x: -3.75, z: -2.65 },
    floor3SpillMark: { x: -1.95, z: 0.45 },
    floor3Stairs: { x: -5.3, z: 4.9 },
    floor2Extinguisher: { x: -4.18, z: 1.4 },
    floor2Fire: { x: -1.05, z: 0 },
    floor2Mcb: { x: -3.1, z: 5.95 },
    floor2Latch: { x: 4.15, z: 2.75 },
    floor2Stairs: { x: 5.5, z: 4.9 },
    floor1Release: { x: 2.55, z: -1.35 },
    floor1GoBag: { x: -0.1, z: 3.65 },
    floor1Exit: { x: -4.25, z: 1.6 },
    floor1WireBarrier: { x: -10.45, z: 0.55 },
    floor1Assembly: { x: -15.5, z: 2.2 },
  };

  // Floor 5 calm/shaking -> shelter target
  const f5Steps0 = getFloorObjectiveSteps('floor5', 'campaign', baseFlags, false, npcs);
  assert.equal(f5Steps0[0].status, 'active');
  assert.equal(f5Steps0[1].status, 'pending');
  const wp0 = getActiveObjectiveTarget('floor5', baseFlags, false, false, 0.9, 2.2, npcs, wayPos);
  assert.equal(wp0.kind, 'shelter');
  assert.equal(wp0.z, 2.1);
  assert.ok(Math.abs(wp0.y - (FLOOR_ELEVATION.floor5 + 0.92)) < 0.01);

  // Floor 5 evac open -> breach door
  baseFlags.evacuationOpen = true;
  const f5Steps1 = getFloorObjectiveSteps('floor5', 'campaign', baseFlags, false, npcs);
  assert.equal(f5Steps1[0].status, 'done');
  assert.equal(f5Steps1[1].status, 'active');
  assert.equal(
    getActiveObjectiveTarget('floor5', baseFlags, false, false, 0.9, 2.2, npcs, wayPos).label,
    'Dobrak Pintu Keluar',
  );

  // Floor 5 gas closed -> power panel -> lift lock -> npc1 -> West stairs to Lt. 4
  baseFlags.gasValveClosed = true;
  assert.equal(
    getActiveObjectiveTarget('floor5', baseFlags, true, false, 0, 5, npcs, wayPos).label,
    'Matikan Panel Listrik',
  );
  baseFlags.powerF5Off = true;
  assert.equal(
    getActiveObjectiveTarget('floor5', baseFlags, true, false, 0, 5, npcs, wayPos).label,
    'Aktifkan Alarm Darurat',
  );
  baseFlags.liftLockF5 = true;
  assert.equal(
    getActiveObjectiveTarget('floor5', baseFlags, true, false, 0, 5, npcs, wayPos).label,
    'Ajak Rekan Kerja',
  );
  npcs[0].status = 'following';
  assert.equal(
    getActiveObjectiveTarget('floor5', baseFlags, true, false, 0, 5, npcs, wayPos).kind,
    'exit',
  );

  // Floor 4 progression: Server Breaker -> Baterai UPS -> Alarm Gedung -> NPC2 -> East stairs to Lt. 3
  assert.equal(
    getActiveObjectiveTarget('floor4', baseFlags, true, false, 0, 0, npcs, wayPos).label,
    'Matikan Sakelar Server',
  );
  baseFlags.breakerF4Off = true;
  assert.equal(
    getActiveObjectiveTarget('floor4', baseFlags, true, false, 0, 0, npcs, wayPos).label,
    'Matikan Baterai UPS',
  );
  baseFlags.upsF4Off = true;
  assert.equal(
    getActiveObjectiveTarget('floor4', baseFlags, true, false, 0, 0, npcs, wayPos).label,
    'Tarik Alarm Darurat',
  );
  baseFlags.alarmF4Pulled = true;
  assert.equal(
    getActiveObjectiveTarget('floor4', baseFlags, true, false, 0, 0, npcs, wayPos).kind,
    'npc',
  );
  npcs[1].status = 'following';
  assert.equal(
    getActiveObjectiveTarget('floor4', baseFlags, true, false, 0, 0, npcs, wayPos).label,
    'Tangga Timur → Lt. 3',
  );

  // Floor 3 progression: Kompor Dapur -> Steam Valve -> Rambu Licin -> NPC3 -> West stairs to Lt. 2
  assert.equal(
    getActiveObjectiveTarget('floor3', baseFlags, true, false, 0, 0, npcs, wayPos).label,
    'Matikan Kompor Dapur',
  );
  baseFlags.stoveF3Off = true;
  assert.equal(
    getActiveObjectiveTarget('floor3', baseFlags, true, false, 0, 0, npcs, wayPos).label,
    'Tutup Katup Uap',
  );
  baseFlags.valveF3Closed = true;
  assert.equal(
    getActiveObjectiveTarget('floor3', baseFlags, true, false, 0, 0, npcs, wayPos).label,
    'Pasang Rambu Licin',
  );
  baseFlags.spillMarkF3 = true;
  assert.equal(
    getActiveObjectiveTarget('floor3', baseFlags, true, false, 0, 0, npcs, wayPos).kind,
    'npc',
  );
  npcs[2].status = 'following';
  assert.equal(
    getActiveObjectiveTarget('floor3', baseFlags, true, false, 0, 0, npcs, wayPos).label,
    'Tangga Barat → Lt. 2',
  );

  // Floor 2 progression: APAR -> Fire -> MCB -> Grendel Pintu -> NPC4 -> East Stairs
  assert.equal(
    getActiveObjectiveTarget('floor2', baseFlags, true, false, 5.7, 0, npcs, wayPos).label,
    'Ambil Tabung APAR',
  );
  baseFlags.hasExtinguisher = true;
  assert.equal(
    getActiveObjectiveTarget('floor2', baseFlags, true, false, 1.8, -3, npcs, wayPos).label,
    'Padamkan Api Panel',
  );
  baseFlags.fireExtinguished = true;
  baseFlags.mcbShutOff = true;
  assert.equal(
    getActiveObjectiveTarget('floor2', baseFlags, true, false, -3, 6, npcs, wayPos).label,
    'Buka Grendel Pintu',
  );
  baseFlags.doorLatchF2Opened = true;
  assert.equal(
    getActiveObjectiveTarget('floor2', baseFlags, true, false, -3, 6, npcs, wayPos).kind,
    'npc',
  );
  npcs[3].status = 'following';
  assert.equal(
    getActiveObjectiveTarget('floor2', baseFlags, true, false, -3, 6, npcs, wayPos).label,
    'Tangga Timur → Lt. 1',
  );

  // Floor 1 progression: Tuas -> Tas Siaga -> NPC5 -> Pintu Utama -> Barikade Kabel -> Titik Kumpul
  assert.equal(
    getActiveObjectiveTarget('floor1', baseFlags, true, false, 6.7, 2, npcs, wayPos).label,
    'Tarik Tuas Rilis',
  );
  baseFlags.doorReleased = true;
  assert.equal(
    getActiveObjectiveTarget('floor1', baseFlags, true, false, 3.2, -1, npcs, wayPos).label,
    'Ambil Tas Siaga',
  );
  baseFlags.hasGoBag = true;
  assert.equal(
    getActiveObjectiveTarget('floor1', baseFlags, true, false, 3.2, -1, npcs, wayPos).kind,
    'npc',
  );
  npcs[4].status = 'following';
  assert.equal(
    getActiveObjectiveTarget('floor1', baseFlags, true, false, 3.2, -1, npcs, wayPos).label,
    'Buka Pintu Utama',
  );
  baseFlags.mainDoorOpened = true;
  assert.equal(
    getActiveObjectiveTarget('floor1', baseFlags, true, false, -4.5, 2, npcs, wayPos).label,
    'Pasang Barikade Kabel',
  );
  baseFlags.wireBarrierF1 = true;
  assert.equal(
    getActiveObjectiveTarget('floor1', baseFlags, true, false, -10.4, 1, npcs, wayPos).label,
    'Titik Kumpul Aman',
  );
});

test('resolveWalkablePosition3D excludes walls from lower floors across doorway thresholds while keeping stairwell dividers solid', () => {
  const zones: WalkableZone3D[] = [
    { id: 'office', minX: -4.5, maxX: 4.5, minZ: -3.8, maxZ: 3.8, y: 14.0 },
    { id: 'door', minX: 1.35, maxX: 2.75, minZ: 3.05, maxZ: 4.79, y: 14.0 },
    { id: 'corridor', minX: -5.0, maxX: 4.8, minZ: 4.04, maxZ: 7.6, y: 14.0 },
  ];
  // Simulate Floor 4 partition wall whose maxY exactly touches Floor 5 elevation (14.0)
  const crossFloorWalls: AxisBox[] = [
    { id: 'f4-part-2', minX: -1.8, maxX: 2.6, minZ: 3.62, maxZ: 3.98, minY: 10.5, maxY: 14.0, floor: 'floor4' },
    { id: 'stair-divider', minX: -8.0, maxX: -5.0, minZ: 5.8, maxZ: 6.2, minY: 10.5, maxY: 17.35 },
  ];

  // Player on Floor 5 walking south through the doorway must NOT be blocked by f4-part-2
  let x = 2.05;
  let y = 14.0;
  let z = 3.2;
  for (let i = 0; i < 12; i++) {
    const res = resolveWalkablePosition3D(x, y, z, x, z + 0.14, 0.28, zones, crossFloorWalls);
    x = res.x;
    y = res.y;
    z = res.z;
  }
  assert.ok(z > 4.5, `Expected player on floor5 to pass freely through doorway past f4-part-2, got z=${z}`);

  // Stairwell divider (floor undefined, spans through y=14.0) must still block movement
  const dividerZones: WalkableZone3D[] = [
    { id: 'stair-test', minX: -9.0, maxX: -4.0, minZ: 4.0, maxZ: 8.0, y: 14.0 },
  ];
  let bx = -6.5;
  let by = 14.0;
  let bz = 5.2;
  for (let i = 0; i < 10; i++) {
    const res = resolveWalkablePosition3D(bx, by, bz, bx, bz + 0.14, 0.28, dividerZones, crossFloorWalls);
    bx = res.x;
    by = res.y;
    bz = res.z;
  }
  assert.ok(bz < 5.75, `Expected stairwell divider to stop player before z=5.8, got z=${bz}`);
});

test('isPointUnderLowHazard detects padded low beam, duct, table, and desk zones accurately', () => {
  const lowZones: AxisBox[] = [
    { id: 'low-beam', minX: -0.78, maxX: 0.08, minZ: 4.04, maxZ: 7.6 },
  ];
  assert.equal(isPointUnderLowHazard(-0.3, 5.5, lowZones, 0), true);
  assert.equal(isPointUnderLowHazard(-1.1, 5.5, lowZones, 0), false);
  // With 0.45m NPC approach pad, NPC begins crouching before entering underneath
  assert.equal(isPointUnderLowHazard(-1.1, 5.5, lowZones, 0.45), true);
  assert.equal(isPointUnderLowHazard(-1.4, 5.5, lowZones, 0.45), false);
});

test('NPC companions form single-file line inside narrow stairwells instead of side-by-side handrail clip', () => {
  const stairZones: WalkableZone3D[] = [
    { id: 'cor', minX: -5.2, maxX: 4.0, minZ: 4.0, maxZ: 8.0, y: 14.0 },
    {
      id: 'w-f1',
      minX: -8.35,
      maxX: -5.55,
      minZ: 4.0,
      maxZ: 5.8,
      y: 14.0,
      rampAxis: 'x',
      yStart: 12.25,
      yEnd: 14.0,
    },
    { id: 'w-mid', minX: -9.25, maxX: -7.95, minZ: 4.0, maxZ: 8.0, y: 12.25 },
  ];
  const npcEven: NpcCompanion = {
    id: 'npc-even',
    name: 'Rekan A',
    floor: 'floor5',
    x: -5.8,
    y: 14.0,
    z: 4.9,
    yaw: Math.PI / 2,
    hp: 100,
    status: 'following',
    isProtecting: false,
    followSlotIndex: 0,
  };
  const npcOdd: NpcCompanion = {
    id: 'npc-odd',
    name: 'Rekan B',
    floor: 'floor5',
    x: -5.8,
    y: 14.0,
    z: 4.9,
    yaw: Math.PI / 2,
    hp: 100,
    status: 'following',
    isProtecting: false,
    followSlotIndex: 1,
  };
  // Player ahead going West (-X) inside stair flight at z = 4.9 with yaw = +PI/2
  for (let i = 0; i < 8; i++) {
    stepNpcCompanion3D(npcEven, -7.8, 12.6, 4.9, Math.PI / 2, false, false, 0.1, stairZones, []);
    stepNpcCompanion3D(npcOdd, -7.8, 12.6, 4.9, Math.PI / 2, false, false, 0.1, stairZones, []);
  }
  assert.ok(Math.abs(npcEven.z - 4.9) < 0.08, `Expected even NPC centered on flight, got z=${npcEven.z}`);
  assert.ok(Math.abs(npcOdd.z - 4.9) < 0.08, `Expected odd NPC centered on flight, got z=${npcOdd.z}`);
});

test('corner columns and outer wall rails block character clipping while keeping doorways open', () => {
  const zones: WalkableZone3D[] = [
    { id: 'office', minX: -4.5, maxX: 4.5, minZ: -3.8, maxZ: 3.8, y: 14.0 },
    { id: 'door', minX: 1.35, maxX: 2.75, minZ: 3.05, maxZ: 4.79, y: 14.0 },
    { id: 'cor', minX: -5.0, maxX: 4.8, minZ: 4.04, maxZ: 7.6, y: 14.0 },
  ];
  const solids: AxisBox[] = [
    { id: 'f5-corner-col-e-n', minX: 4.08, maxX: 4.56, minZ: -3.86, maxZ: -3.38, minY: 14.0, maxY: 17.35, floor: 'floor5' },
    { id: 'f5-wall-sl', minX: -4.8, maxX: 1.44, minZ: 3.78, maxZ: 4.06, minY: 14.0, maxY: 17.35, floor: 'floor5' },
    { id: 'f5-wall-sr', minX: 2.66, maxX: 4.8, minZ: 3.78, maxZ: 4.06, minY: 14.0, maxY: 17.35, floor: 'floor5' },
  ];
  // Pushing NE into corner column stops outside column bounds with radius=0.3
  const colRes = resolveWalkablePosition3D(3.5, 14.0, -3.0, 4.4, -3.7, 0.3, zones, solids);
  assert.ok(colRes.x <= 3.85 || colRes.z >= -3.15, `Expected corner column to block clip, got (${colRes.x}, ${colRes.z})`);

  // Walking straight through doorway at x = 2.05 still passes freely
  let px = 2.05;
  let py = 14.0;
  let pz = 3.2;
  for (let i = 0; i < 12; i++) {
    const r = resolveWalkablePosition3D(px, py, pz, px, pz + 0.14, 0.3, zones, solids);
    px = r.x;
    py = r.y;
    pz = r.z;
  }
  assert.ok(pz > 4.5, `Expected doorway passage clear with wall rails, got z=${pz}`);
});

test('RadioAlertSystem queues announcements FIFO, deduplicates repeats, and prioritizes danger alerts without cutting active speech', async () => {
  const prevWin = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = {
    setTimeout: (fn: () => void, ms: number) => globalThis.setTimeout(fn, ms),
    clearTimeout: (id: ReturnType<typeof setTimeout>) => globalThis.clearTimeout(id),
  };
  try {
    const { RadioAlertSystem } = await import('../utils/radioAlert');
    const seen: string[] = [];
    const radio = new RadioAlertSystem((sub) => {
      if (sub.active) seen.push(sub.text);
    });
    radio.setMuted(true);

    radio.broadcast('Pesan Pertama', 'info', 'chime', 5000);
    // Duplicate of active message must be ignored
    radio.broadcast('Pesan Pertama', 'info', 'chime', 5000);
    assert.deepEqual(seen, ['Pesan Pertama']);
    assert.equal(radio.getQueueLength(), 0);

    // Queue normal message, then danger message -> danger must jump to front without cutting active
    radio.broadcast('Pesan Kedua', 'safe', 'chime', 5000);
    radio.broadcast('Pesan Kedua', 'safe', 'chime', 5000); // dedupe queued
    radio.broadcast('Bahaya Lift!', 'danger', 'danger', 5000);

    assert.equal(radio.getQueueLength(), 2);
    // Active subtitle is still Pesan Pertama (never cut off!)
    assert.deepEqual(seen, ['Pesan Pertama']);
    radio.dispose();
  } finally {
    if (prevWin === undefined) delete (globalThis as { window?: unknown }).window;
    else (globalThis as { window?: unknown }).window = prevWin;
  }
});

test('stepNpcCompanion3D stops cleanly to preserve personal space on stairs and corridors', () => {
  const zones: WalkableZone3D[] = [
    { id: 'stair-f1', minX: 5.75, maxX: 8.55, minZ: 4.26, maxZ: 5.42, y: 10.5, rampAxis: 'x', yStart: 10.5, yEnd: 8.75 },
  ];
  const npc: NpcCompanion = {
    id: 'npc-space',
    name: 'Teknisi',
    floor: 'floor4',
    x: 6.8,
    y: 9.8,
    z: 4.84,
    yaw: 0,
    hp: 100,
    status: 'following',
    isProtecting: false,
    followSlotIndex: 0,
  };
  const res = stepNpcCompanion3D(npc, 7.35, 9.5, 4.84, 0, false, false, 0.25, zones, [], [
    { x: 7.35, y: 9.5, z: 4.84 },
  ]);
  assert.equal(res.moved, false);
  assert.equal(npc.x, 6.8);
});

test('resolveWalkablePosition3D reverts to previous position when oblique wall push leaves walkable surface', () => {
  const narrowCornerZones: WalkableZone3D[] = [
    { id: 'tight-lane', minX: -1.0, maxX: 1.0, minZ: 4.26, maxZ: 5.42, y: 14.0 },
  ];
  const tightWalls: AxisBox[] = [
    { id: 'north-wall', minX: -1.5, maxX: 1.5, minZ: 3.68, maxZ: 4.14, minY: 14.0, maxY: 17.5, floor: 'floor5' },
    { id: 'center-divider', minX: -1.5, maxX: 1.5, minZ: 5.58, maxZ: 6.42, minY: 14.0, maxY: 17.5, floor: 'floor5' },
  ];
  const res = resolveWalkablePosition3D(0, 14.0, 4.84, 0.4, 3.9, 0.35, narrowCornerZones, tightWalls);
  assert.ok(res.z >= 4.26 && res.z <= 5.42, `Expected clamped inside lane, got z=${res.z}`);
});

test('stepFocus drops during panicked sprinting in shaking and recovers when holding cover or in courtyard', () => {
  const panicked = stepFocus({
    currentFocus: 80,
    dt: 0.25,
    inShelter: false,
    isHoldingOn: false,
    isProtectingHead: false,
    isShakingHazard: true,
    isAftershock: false,
    isSprinting: true,
    isDarkEmergency: true,
    inDangerZone: true,
    inCourtyard: false,
  });
  assert.ok(panicked < 78.5, `Expected clear focus drop while sprinting exposed, got ${panicked}`);

  const recovered = stepFocus({
    currentFocus: 40,
    dt: 0.25,
    inShelter: true,
    isHoldingOn: true,
    isProtectingHead: false,
    isShakingHazard: true,
    isAftershock: false,
    isSprinting: false,
    isDarkEmergency: false,
    inDangerZone: false,
    inCourtyard: false,
  });
  assert.ok(recovered > 41.5, `Expected focus recovery under shelter holding on, got ${recovered}`);
});

test('computeSafetyScore assigns Rank S, A, and C accurately based on checklist, lift, HP, and Focus', () => {
  const allPass = {
    dropCoverHold: true,
    stayedInsideDuringPeak: true,
    protectedDuringAftershock: true,
    avoidedElevator: true,
    neutralizedHazards: true,
    rescuedSurvivors: true,
    reachedAssemblyPoint: true,
  };
  const rankS = computeSafetyScore(allPass, { completed: true, finalHealth: 82, finalFocus: 74 });
  assert.equal(rankS.rank, 'S');
  assert.equal(rankS.grade, 'Siaga Utama');

  // Low HP/Focus drops Rank S down to Rank A despite full checklist
  const rankALowFocus = computeSafetyScore(allPass, { completed: true, finalHealth: 80, finalFocus: 35 });
  assert.equal(rankALowFocus.rank, 'A');
  assert.equal(rankALowFocus.grade, 'Tanggap Darurat');

  // Failed completion or low score produces Rank C
  const rankC = computeSafetyScore(
    { ...allPass, avoidedElevator: false, reachedAssemblyPoint: false },
    { completed: false, finalHealth: 0, finalFocus: 20 },
  );
  assert.equal(rankC.rank, 'C');
  assert.equal(rankC.grade, 'Perlu Latihan');
});

test('PrologChecklist 3-point orientation steps guide calm phase and transition smoothly into p_wave', () => {
  const flags: PuzzleFlags = {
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
  const wayPos: WaypointPositions = {
    floor5Shelters: [{ x: -1.65, z: -0.25 }, { x: -1.65, z: 2.1 }],
    floor5Window: { x: 0, z: -2.4 },
    floor5Door: { x: 2.05, z: 3.55 },
    floor5GasValve: { x: -1.65, z: 7.1 },
    floor5Power: { x: 0.85, z: 7.4 },
    floor5LiftLock: { x: 4.15, z: 4.28 },
    floor5Stairs: { x: -5.3, z: 4.9 },
    floor4Breaker: { x: 2.45, z: -0.95 },
    floor4Ups: { x: 3.45, z: -3.2 },
    floor4Alarm: { x: -3.85, z: -1.5 },
    floor4Stairs: { x: 5.5, z: 4.9 },
    floor3Stove: { x: -0.5, z: -0.82 },
    floor3Valve: { x: -3.75, z: -2.65 },
    floor3SpillMark: { x: -1.95, z: 0.45 },
    floor3Stairs: { x: -5.3, z: 4.9 },
    floor2Extinguisher: { x: -4.18, z: 1.4 },
    floor2Fire: { x: -1.05, z: 0 },
    floor2Mcb: { x: -3.1, z: 5.95 },
    floor2Latch: { x: 4.15, z: 2.75 },
    floor2Stairs: { x: 5.5, z: 4.9 },
    floor1Release: { x: 2.55, z: -1.35 },
    floor1GoBag: { x: -0.1, z: 3.65 },
    floor1Exit: { x: -4.25, z: 1.6 },
    floor1WireBarrier: { x: -10.45, z: 0.55 },
    floor1Assembly: { x: -15.5, z: 2.2 },
  };
  const prolog: PrologChecklist = {
    inspectedDesk: false,
    inspectedWindow: false,
    inspectedDoor: false,
  };

  const s0 = getFloorObjectiveSteps('floor5', 'campaign', flags, false, [], false, prolog, 'calm');
  assert.equal(s0[0].id, 'prolog-desk');
  assert.equal(s0[0].status, 'active');
  assert.equal(
    getActiveObjectiveTarget('floor5', flags, false, false, 0.9, 2.2, [], wayPos, prolog, 'calm').label,
    'Orientasi: Meja Kokoh',
  );

  prolog.inspectedDesk = true;
  assert.equal(
    getActiveObjectiveTarget('floor5', flags, false, false, 0.9, 2.2, [], wayPos, prolog, 'calm').label,
    'Orientasi: Jendela Kaca',
  );

  prolog.inspectedWindow = true;
  assert.equal(
    getActiveObjectiveTarget('floor5', flags, false, false, 0.9, 2.2, [], wayPos, prolog, 'calm').label,
    'Orientasi: Pintu Keluar',
  );

  // Even if player didn't inspect all 3, p_wave transitions straight to shelter objective
  const pWaveSteps = getFloorObjectiveSteps('floor5', 'campaign', flags, false, [], false, prolog, 'p_wave');
  assert.equal(pWaveSteps[0].id, 'f5-shelter');
  assert.equal(
    getActiveObjectiveTarget('floor5', flags, false, false, 0.9, 2.2, [], wayPos, prolog, 'p_wave').kind,
    'shelter',
  );
});

test('seated_work prolog steps track interactive desk tasks and duration is 60s', () => {
  assert.equal(WORK_SESSION_DURATION, 60);
  const flags: PuzzleFlags = {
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
  const prologWork: PrologChecklist = {
    inspectedDesk: false,
    inspectedWindow: false,
    inspectedDoor: false,
  };
  const workStepsInitial = getFloorObjectiveSteps(
    'floor5',
    'campaign',
    flags,
    false,
    [],
    false,
    prologWork,
    'seated_work',
  );
  assert.equal(workStepsInitial.length, 4);
  assert.equal(workStepsInitial[0].id, 'work-desk');
  assert.equal(workStepsInitial[0].status, 'active');
  assert.equal(workStepsInitial[1].status, 'pending');

  const workStepsPartial = getFloorObjectiveSteps(
    'floor5',
    'campaign',
    flags,
    false,
    [],
    false,
    { inspectedDesk: true, inspectedDoor: false, inspectedWindow: true },
    'seated_work',
  );
  assert.equal(workStepsPartial[0].status, 'done');
  assert.equal(workStepsPartial[1].status, 'active');
  assert.equal(workStepsPartial[2].status, 'done');
});

test('buildDecisionLog records consequential RPG choices and educational lessons', () => {
  const safeLog = buildDecisionLog({
    workTasksDoneCount: 3,
    dropCoverHold: true,
    stayedInsideDuringPeak: true,
    avoidedElevator: true,
    npc1Saved: true,
    hazardsCleared: 15,
    hazardsTotal: 15,
    protectedDuringAftershock: true,
    aftershockOccurred: true,
    hasGoBag: true,
    npcsSaved: 5,
    npcsTotal: 5,
    completed: true,
  });
  assert.equal(safeLog.length, 6);
  assert.ok(safeLog.every((e) => e.isSafe));
  assert.ok(safeLog.every((e) => e.lesson.length > 10));

  const riskyLog = buildDecisionLog({
    workTasksDoneCount: 0,
    dropCoverHold: false,
    stayedInsideDuringPeak: false,
    avoidedElevator: false,
    npc1Saved: false,
    hazardsCleared: 2,
    hazardsTotal: 15,
    protectedDuringAftershock: false,
    aftershockOccurred: true,
    hasGoBag: false,
    npcsSaved: 0,
    npcsTotal: 5,
    completed: false,
  });
  assert.equal(riskyLog.length, 6);
  assert.ok(riskyLog.every((e) => !e.isSafe));
  assert.ok(riskyLog.some((e) => e.choiceLabel.includes('Lift') && e.impactText.includes('-14 HP')));
});

import {
  computeFloorChevronAngle,
  computeFloorPathWaypoints,
  evaluateSplashProgress,
  getFloorLessonToast,
} from './earthquakeEngine';

test('computeFloorPathWaypoints routes floor chevron paths cleanly through doorways', () => {
  const f5Path = computeFloorPathWaypoints('floor5', 0.9, 2.2, {
    floor: 'floor5',
    x: -5.0,
    z: 4.9,
  });
  assert.equal(f5Path.length, 2);
  assert.deepEqual(f5Path[0], { x: 2.05, z: 3.55 });
  assert.deepEqual(f5Path[1], { x: -5.0, z: 4.9 });

  const f1ExitPath = computeFloorPathWaypoints('floor1', 2.0, 2.0, {
    floor: 'floor1',
    x: -14.5,
    z: 2.5,
  });
  assert.equal(f1ExitPath.length, 2);
  assert.deepEqual(f1ExitPath[0], { x: -4.5, z: 1.6 });

  const lesson4 = getFloorLessonToast('floor4');
  assert.ok(lesson4 && lesson4.lesson.toLowerCase().includes('lift'));
  assert.equal(getFloorLessonToast('floor5'), null);
});

test('computeFloorChevronAngle aligns local +Z tip exactly toward target vector', () => {
  const dirs = [
    [0, 1],
    [0, -1],
    [1, 0],
    [-1, 0],
    [0.6, -0.8],
  ];
  for (const [dx, dz] of dirs) {
    const theta = computeFloorChevronAngle(dx, dz);
    assert.ok(Math.abs(Math.sin(theta) - dx) < 1e-6);
    assert.ok(Math.abs(Math.cos(theta) - dz) < 1e-6);
  }
});

test('stepFocus steadily recovers during calm safe evacuation intervals', () => {
  const recoveredCalm = stepFocus({
    currentFocus: 50,
    dt: 0.25,
    inShelter: false,
    isHoldingOn: false,
    isProtectingHead: false,
    isShakingHazard: false,
    isAftershock: false,
    isSprinting: false,
    isDarkEmergency: true,
    inDangerZone: false,
    inCourtyard: false,
  });
  assert.ok(recoveredCalm > 50, `Expected calm recovery > 50, got ${recoveredCalm}`);
});

test('evaluateSplashProgress waits at least 4s AND full asset readiness', () => {
  const earlyLoaded = evaluateSplashProgress(2500, 4000, true, 1);
  assert.equal(earlyLoaded.readyToFinish, false);
  assert.ok(earlyLoaded.percent < 100);

  const past4sNotLoaded = evaluateSplashProgress(4500, 4000, false, 0.85);
  assert.equal(past4sNotLoaded.readyToFinish, false);
  assert.ok(past4sNotLoaded.percent < 100 && past4sNotLoaded.percent >= 85);

  const past18sFailedSafety = evaluateSplashProgress(18000, 4000, true, 1, false);
  assert.equal(past18sFailedSafety.readyToFinish, false);
  assert.ok(past18sFailedSafety.percent <= 99 && past18sFailedSafety.displayRatio < 1);

  const past18sSubRatio = evaluateSplashProgress(18000, 4000, true, 0.99, true);
  assert.equal(past18sSubRatio.readyToFinish, false);
  assert.ok(past18sSubRatio.percent <= 99);

  const done = evaluateSplashProgress(4000, 4000, true, 1, true);
  assert.equal(done.readyToFinish, true);
  assert.equal(done.percent, 100);
});

test('stepNpcCompanion3D floors rescued companion HP at 20 during prolonged aftershocks without dropping to 0', () => {
  const zones: WalkableZone3D[] = [{ id: 'hall', minX: -10, maxX: 10, minZ: -10, maxZ: 10, y: 0 }];
  const rescuedCompanion: NpcCompanion = {
    id: 'npc-rescued',
    name: 'Rekan Selamat',
    floor: 'floor1',
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    hp: 45,
    status: 'following',
    isProtecting: false,
    followSlotIndex: 0,
  };

  // Simulate 30 seconds of exposed aftershock without player cover
  for (let t = 0; t < 30; t += 0.2) {
    stepNpcCompanion3D(rescuedCompanion, 0, 0, 0, 0, true, false, 0.2, zones, []);
  }

  assert.ok(rescuedCompanion.hp >= 20, `Expected HP floored at >= 20, got ${rescuedCompanion.hp}`);
  assert.equal(rescuedCompanion.status, 'injured');
});

import {
  SCHOOL_CLASSROOM_BOUNDS,
  STUDENT_GRADES,
  STUDENT_QUIZ_BANK,
  buildStudentDecisionLog,
  computeSchoolPathWaypoints,
  computeStudentSafetyScore,
  getClassroomLabelAt,
  getSchoolActiveObjectiveTarget,
  getSchoolObjectiveSteps,
  getStudentGradeConfig,
  type SchoolObjectivePositions,
} from './earthquakeEngine';

test('getClassroomLabelAt maps all 8 classrooms, central corridor, and school assembly yard', () => {
  assert.equal(getClassroomLabelAt(19.0, -5.8), 'Kelas 1');
  assert.equal(getClassroomLabelAt(12.0, -5.8), 'Kelas 2');
  assert.equal(getClassroomLabelAt(5.0, -5.8), 'Kelas 3');
  assert.equal(getClassroomLabelAt(-2.0, -5.8), 'Kelas 4 · Lab');
  assert.equal(getClassroomLabelAt(19.0, 5.8), 'Kelas 5');
  assert.equal(getClassroomLabelAt(12.0, 5.8), 'Kelas 6 · UKS');
  assert.equal(getClassroomLabelAt(5.0, 5.8), 'Kelas 7');
  assert.equal(getClassroomLabelAt(-2.0, 5.8), 'Kelas 8');
  assert.equal(getClassroomLabelAt(5.0, 0.0), 'Koridor Sekolah');
  assert.equal(getClassroomLabelAt(-8.0, 0.0), 'Lapangan Sekolah');
});

test('computeSchoolPathWaypoints routes via corridor doors and safely bypasses partial fallen bookcase', () => {
  // From Kelas 1 (x=19.0, z=-5.8) to Kelas 3 (x=5.0, z=-5.8)
  // Must exit Kelas 1 via corridor door (19.0, -1.8), route through corridor, bypass bookcase at x=8.5 via z=0.95, enter Kelas 3 via (5.0, -1.8)
  const pathToK3 = computeSchoolPathWaypoints(19.0, -5.8, { x: 5.0, z: -5.8 });
  assert.ok(pathToK3.some((p) => p.x === 19.0 && p.z === -1.8));
  assert.ok(pathToK3.some((p) => p.x === 8.5 && p.z === 0.95));
  assert.ok(pathToK3.some((p) => p.x === 5.0 && p.z === -1.8));

  // From Kelas 3 to Kelas 6 · UKS routes back via (5.0, -1.8) -> corr-3 -> safe lane (8.5, 0.95) -> corr-2 -> Kelas 6 door (12.0, 1.8)
  const pathK3ToK6 = computeSchoolPathWaypoints(5.0, -5.8, { x: 12.0, z: 5.8 });
  assert.ok(pathK3ToK6.length >= 3);
  assert.ok(pathK3ToK6.some((p) => p.x === 8.5 && p.z === 0.95));
  assert.ok(pathK3ToK6.some((p) => p.x === 12.0 && p.z === 1.8));

  // West corridor crossing shattered glass (x in [-4.8, -3.2] north lane) routes along safe south lane z=0.95
  const glassDetour = computeSchoolPathWaypoints(-2.0, 0.0, { x: -5.5, z: 0.0 });
  assert.ok(glassDetour.some((p) => p.z === 0.95));

  // Every sampled point along all school objective legs stays clear of solid partition walls, bookcase obstacle & glass
  const wallObstacles: Array<[number, number, number, number]> = [
    // Corridor bookcase (North half of corridor at x in [7.9, 9.1], z in [-1.75, 0.15])
    [7.9, 9.1, -1.75, 0.15],
    // Shattered glass (north half of west corridor)
    [-4.8, -3.2, -1.75, 0.1],
    // Solid partition divider walls between classrooms (no connecting doors!)
    ...[1.5, 8.5, 15.5].flatMap((dx): Array<[number, number, number, number]> => [
      [dx - 0.11, dx + 0.11, -9.85, -1.75],
      [dx - 0.11, dx + 0.11, 1.75, 9.85],
    ]),
    // Corridor walls for every classroom (leaving doorways centerX +/- 0.60)
    ...SCHOOL_CLASSROOM_BOUNDS.flatMap((r): Array<[number, number, number, number]> => {
      const wz = r.row === 'north' ? -1.8 : 1.8;
      return [
        [r.minX, r.centerX - 0.60, wz - 0.12, wz + 0.12],
        [r.centerX + 0.60, r.maxX, wz - 0.12, wz + 0.12],
      ];
    }),
  ];

  const legs: Array<{ from: [number, number]; to: [number, number] }> = [
    { from: [20.8, -5.8], to: [5.0, -5.8] },   // npc1 (K1) -> npc2 (K3)
    { from: [5.0, -5.8], to: [5.0, 5.8] },     // npc2 (K3) -> npc5 (K7)
    { from: [5.0, 5.8], to: [13.4, 5.8] },     // npc5 (K7) -> UKS bag (K6)
    { from: [13.4, 5.8], to: [11.4, 5.8] },    // UKS bag -> npc4 (K6)
    { from: [11.4, 5.8], to: [-2.0, -5.8] },   // npc4 (K6) -> npc3 (K4)
    { from: [-2.0, -5.8], to: [-1.95, -1.3] }, // npc3 (K4) -> power panel
    { from: [-1.95, -1.3], to: [-4.85, -1.3] }, // power panel -> alarm (avoids glass!)
    { from: [-4.85, -1.3], to: [-5.0, 0.0] },  // alarm -> main exit
    { from: [-5.0, 0.0], to: [-10.8, 0.0] },   // main exit -> assembly
  ];

  // Verify no classmate, player spawn, or UKS bag sits inside any student desk or chair footprint
  const checkPoints: Array<{ name: string; x: number; z: number }> = [
    { name: 'player', x: 18.8, z: -5.2 },
    { name: 'npc1', x: 20.8, z: -5.8 },
    { name: 'npc2', x: 5.0, z: -5.8 },
    { name: 'npc3', x: -2.0, z: -5.8 },
    { name: 'npc4', x: 11.4, z: 5.8 },
    { name: 'uksBag', x: 13.4, z: 5.8 },
    { name: 'npc5', x: 5.0, z: 5.8 },
    { name: 'schMed1', x: -3.6, z: 1.35 },
    { name: 'schMed2', x: 16.8, z: -3.1 },
    { name: 'schMed3', x: 3.1, z: -3.0 },
    { name: 'schMed4', x: 10.3, z: 3.05 },
    { name: 'schMed5', x: -3.6, z: 3.05 },
  ];
  for (const r of SCHOOL_CLASSROOM_BOUNDS) {
    for (const dx of [r.centerX - 1.5, r.centerX, r.centerX + 1.5]) {
      for (const dz of [r.centerZ - 1.6, r.centerZ + 1.6]) {
        for (const p of checkPoints) {
          const hitsDesk =
            p.x > dx - 0.35 && p.x < dx + 0.35 && p.z > dz - 0.48 && p.z < dz + 0.48;
          assert.equal(hitsDesk, false, `${p.name} overlaps desk at (${dx}, ${dz})`);
          const hitsChair =
            p.x > dx - 0.82 && p.x < dx - 0.28 && p.z > dz - 0.28 && p.z < dz + 0.28;
          assert.equal(hitsChair, false, `${p.name} overlaps chair at (${dx - 0.55}, ${dz})`);
        }
      }
    }
  }

  for (const leg of legs) {
    const pts = [{ x: leg.from[0], z: leg.from[1] }, ...computeSchoolPathWaypoints(leg.from[0], leg.from[1], { x: leg.to[0], z: leg.to[1] })];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.1));
      for (let s = 1; s < steps; s++) {
        const px = a.x + ((b.x - a.x) * s) / steps;
        const pz = a.z + ((b.z - a.z) * s) / steps;
        for (const [x0, x1, z0, z1] of wallObstacles) {
          assert.ok(
            !(px > x0 + 0.01 && px < x1 - 0.01 && pz > z0 + 0.01 && pz < z1 - 0.01),
            `Leg (${leg.from})->(${leg.to}) crossed obstacle [${x0},${x1}]x[${z0},${z1}] at (${px.toFixed(2)}, ${pz.toFixed(2)})`,
          );
        }
      }
    }
  }
});

test('getSchoolObjectiveSteps and getSchoolActiveObjectiveTarget track calm -> shelter -> door -> classmates -> UKS -> exit', () => {
  const flags: PuzzleFlags = {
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
  const schoolPos: SchoolObjectivePositions = {
    shelters: [{ x: 19.0, z: -4.2 }],
    windowZone: { x: 19.0, z: -9.0 },
    doorBreach: { x: 19.0, z: -2.35 },
    powerPanel: { x: -1.95, z: -1.3 },
    uksBag: { x: 13.4, z: 5.8 },
    alarm: { x: -4.85, z: -1.3 },
    mainExit: { x: -5.0, z: 0.0 },
    assembly: { x: -10.8, z: 0.0 },
  };
  const classmates: NpcCompanion[] = [
    { id: 'npc-1', name: 'Dimas', floor: 'floor1', x: 20.8, y: 0, z: -5.8, yaw: 0, hp: 100, status: 'trapped', isProtecting: false, followSlotIndex: 0 },
    { id: 'npc-2', name: 'Siti', floor: 'floor1', x: 5.0, y: 0, z: -5.8, yaw: 0, hp: 100, status: 'trapped', isProtecting: false, followSlotIndex: 1 },
    { id: 'npc-3', name: 'Budi', floor: 'floor1', x: -2.0, y: 0, z: -5.8, yaw: 0, hp: 100, status: 'trapped', isProtecting: false, followSlotIndex: 2 },
    { id: 'npc-4', name: 'Ayu', floor: 'floor1', x: 11.4, y: 0, z: 5.8, yaw: 0, hp: 100, status: 'trapped', isProtecting: false, followSlotIndex: 3 },
    { id: 'npc-5', name: 'Raka', floor: 'floor1', x: 5.0, y: 0, z: 5.8, yaw: 0, hp: 100, status: 'trapped', isProtecting: false, followSlotIndex: 4 },
    { id: 'npc-6', name: 'Putri', floor: 'floor1', x: 12.0, y: 0, z: -5.8, yaw: 0, hp: 100, status: 'trapped', isProtecting: false, followSlotIndex: 5 },
  ];

  // Calm phase orientation
  const calmTarget = getSchoolActiveObjectiveTarget(
    flags,
    false,
    false,
    19.0,
    -5.0,
    classmates,
    schoolPos,
    { inspectedDesk: false, inspectedWindow: false, inspectedDoor: false },
    'calm',
  );
  assert.equal(calmTarget.kind, 'shelter');

  // Evac open -> open door -> rescue classmates (including Putri/npc-6!) -> UKS P3K -> power -> alarm -> mainExit -> assembly
  flags.evacuationOpen = true;
  assert.equal(
    getSchoolActiveObjectiveTarget(flags, false, false, 19.0, -5.0, classmates, schoolPos).label,
    'Buka Pintu Kelas 1',
  );
  assert.equal(
    getSchoolActiveObjectiveTarget(flags, true, false, 19.0, -2.5, classmates, schoolPos).label,
    'Ajak Dimas (Kelas 1)',
  );
  classmates[0].status = 'following';
  assert.equal(
    getSchoolActiveObjectiveTarget(flags, true, false, 19.0, -2.5, classmates, schoolPos).label,
    'Ajak Putri (Kelas 2)',
  );
  classmates[5].status = 'following';
  assert.equal(
    getSchoolActiveObjectiveTarget(flags, true, false, 12.0, -2.5, classmates, schoolPos).label,
    'Ajak Siti (Kelas 3)',
  );
  classmates[1].status = 'following';
  assert.equal(
    getSchoolActiveObjectiveTarget(flags, true, false, 5.0, 0.0, classmates, schoolPos).label,
    'Ajak Raka (Kelas 7)',
  );
  classmates[4].status = 'following';
  assert.equal(
    getSchoolActiveObjectiveTarget(flags, true, false, 5.0, 2.0, classmates, schoolPos).label,
    'Tas P3K (Kelas 6 · UKS)',
  );
  flags.hasGoBag = true;
  assert.equal(
    getSchoolActiveObjectiveTarget(flags, true, false, 12.0, 4.0, classmates, schoolPos).label,
    'Ajak Ayu (UKS)',
  );
  classmates[3].status = 'following';
  assert.equal(
    getSchoolActiveObjectiveTarget(flags, true, false, 12.0, 2.0, classmates, schoolPos).label,
    'Ajak Budi (Kelas 4)',
  );
  classmates[2].status = 'following';
  assert.equal(
    getSchoolActiveObjectiveTarget(flags, true, false, -2.0, 0.0, classmates, schoolPos).label,
    'Matikan Listrik Koridor',
  );
  flags.powerF5Off = true;
  assert.equal(
    getSchoolActiveObjectiveTarget(flags, true, false, -2.0, 0.0, classmates, schoolPos).label,
    'Tekan Alarm Sekolah',
  );
  flags.alarmF4Pulled = true;
  assert.equal(
    getSchoolActiveObjectiveTarget(flags, true, false, -4.0, 0.0, classmates, schoolPos).label,
    'Pintu Keluar Sekolah',
  );
  flags.mainDoorOpened = true;
  const finalStep = getSchoolActiveObjectiveTarget(flags, true, false, -5.5, 0.0, classmates, schoolPos);
  assert.equal(finalStep.label, 'Titik Kumpul Lapangan');

  const stepsDone = getSchoolObjectiveSteps(flags, true, classmates, true);
  assert.ok(stepsDone.every((s) => s.status === 'done'));
});

test('Student grades, relaxed learning score, student quizzes, and decision log work across SD/SMP/SMA', () => {
  assert.equal(STUDENT_GRADES.length, 3);
  assert.equal(getStudentGradeConfig('sd').defaultMagnitude, 6.0);
  assert.equal(getStudentGradeConfig('smp').defaultMagnitude, 6.0);
  assert.equal(getStudentGradeConfig('sma').defaultMagnitude, 6.0);
  assert.ok(getStudentGradeConfig('sd').characterScale < getStudentGradeConfig('smp').characterScale);
  assert.ok(getStudentGradeConfig('smp').characterScale < getStudentGradeConfig('sma').characterScale);

  for (const g of ['sd', 'smp', 'sma'] as const) {
    assert.ok(STUDENT_QUIZ_BANK[g].floor5.question.length > 10);
    assert.ok(STUDENT_QUIZ_BANK[g].floor3.question.length > 10);
    assert.ok(STUDENT_QUIZ_BANK[g].floor1.question.length > 10);
  }

  const relaxedResult = computeStudentSafetyScore(
    {
      dropCoverHold: true,
      stayedInsideDuringPeak: true,
      protectedDuringAftershock: true,
      avoidedElevator: true,
      neutralizedHazards: true,
      rescuedSurvivors: true,
      reachedAssemblyPoint: true,
    },
    { completed: true, npcsSaved: 6, npcsTotal: 6, quizCorrect: 3, quizTotal: 3 },
  );
  assert.equal(relaxedResult.score, 100);
  assert.equal(relaxedResult.rank, 'S');
  assert.equal(relaxedResult.grade, 'Duta Siaga Sekolah');

  const studentLog = buildStudentDecisionLog({
    workTasksDoneCount: 0,
    dropCoverHold: true,
    stayedInsideDuringPeak: true,
    avoidedElevator: true,
    npc1Saved: true,
    hazardsCleared: 3,
    hazardsTotal: 3,
    protectedDuringAftershock: true,
    aftershockOccurred: true,
    hasGoBag: true,
    npcsSaved: 5,
    npcsTotal: 5,
    completed: true,
  });
  assert.equal(studentLog.length, 4);
  assert.ok(studentLog.every((e) => e.isSafe));
});

test('MAGNITUDE_PRESETS and computeEarthquakeDamageProfile scale medkits, cracks, breaches, glass, scatter, and ceiling drops monotonically with magnitude', () => {
  assert.deepEqual(
    MAGNITUDE_PRESETS.map((p) => p.value),
    [6.0, 7.4, 8.2, 9.1],
  );
  assert.deepEqual(
    MAGNITUDE_PRESETS.map((p) => p.medkitCount),
    [3, 5, 8, 12],
  );

  // Calm phase produces zero active damage regardless of magnitude
  for (const preset of MAGNITUDE_PRESETS) {
    const calm = computeEarthquakeDamageProfile(preset.value, 'calm', 0);
    assert.equal(calm.activeWallTier, 0);
    assert.equal(calm.activeGlassTier, 0);
    assert.equal(calm.showBreachHoles, false);
    assert.equal(calm.propScatterFraction, 0);
    assert.equal(calm.ceilingDropTarget, 0);
    assert.equal(calm.dustOpacity, 0);
    assert.equal(calm.powerFlickerDepth, 0);
    assert.equal(calm.exteriorDamageScale, 0);
    assert.equal(calm.medkitCount, preset.medkitCount);
  }

  // Peak S-wave damage strictly increases with magnitude; wall breaches (jebol) only appear at M 9.1
  const s60 = computeEarthquakeDamageProfile(6.0, 's_wave', 1.0);
  const s74 = computeEarthquakeDamageProfile(7.4, 's_wave', 1.0);
  const s82 = computeEarthquakeDamageProfile(8.2, 's_wave', 1.0);
  const s91 = computeEarthquakeDamageProfile(9.1, 's_wave', 1.0);

  assert.equal(s60.activeWallTier, 1);
  assert.equal(s74.activeWallTier, 2);
  assert.equal(s82.activeWallTier, 3);
  assert.equal(s91.activeWallTier, 4);

  assert.equal(s60.showBreachHoles, false);
  assert.equal(s74.showBreachHoles, false);
  assert.equal(s82.showBreachHoles, false);
  assert.equal(s91.showBreachHoles, true);

  assert.ok(s60.activeGlassTier < s74.activeGlassTier);
  assert.ok(s74.activeGlassTier < s82.activeGlassTier);
  assert.ok(s82.activeGlassTier < s91.activeGlassTier);

  assert.ok(s60.propScatterFraction < s74.propScatterFraction);
  assert.ok(s74.propScatterFraction < s82.propScatterFraction);
  assert.ok(s82.propScatterFraction < s91.propScatterFraction);

  assert.ok(s60.ceilingDropTarget < s74.ceilingDropTarget);
  assert.ok(s74.ceilingDropTarget < s82.ceilingDropTarget);
  assert.ok(s82.ceilingDropTarget < s91.ceilingDropTarget);

  assert.ok(s60.dustOpacity < s74.dustOpacity);
  assert.ok(s74.dustOpacity < s82.dustOpacity);
  assert.ok(s82.dustOpacity < s91.dustOpacity);

  assert.ok(s60.powerFlickerDepth < s74.powerFlickerDepth);
  assert.ok(s74.powerFlickerDepth < s82.powerFlickerDepth);
  assert.ok(s82.powerFlickerDepth < s91.powerFlickerDepth);

  assert.ok(s60.exteriorDamageScale < s74.exteriorDamageScale);
  assert.ok(s74.exteriorDamageScale < s82.exteriorDamageScale);
  assert.ok(s82.exteriorDamageScale < s91.exteriorDamageScale);

  // Aftershock keeps full peak damage for M 9.1 including wall breaches & thick dust
  const after91 = computeEarthquakeDamageProfile(9.1, 'aftershock_1', 0.5);
  assert.equal(after91.showBreachHoles, true);
  assert.equal(after91.activeWallTier, 4);
  assert.equal(after91.activeGlassTier, 4);
  assert.ok(after91.dustOpacity >= 0.8);
});

test('generateRunVariation produces deterministic, doorway-safe variants and faster arc cadence at higher magnitudes', () => {
  const v0 = generateRunVariation(0, 9.1);
  const v0Again = generateRunVariation(3, 9.1);
  const v1 = generateRunVariation(1, 9.1);
  const v2 = generateRunVariation(2, 9.1);
  assert.deepEqual(v0, v0Again);
  assert.equal(v0.variantId, 0);
  assert.equal(v1.variantId, 1);
  assert.equal(v2.variantId, 2);

  // Distinct corridor placements across runs
  assert.equal(new Set([v0.schoolBarricadeX, v1.schoolBarricadeX, v2.schoolBarricadeX]).size, 3);
  assert.equal(new Set([v0.buildingRubbleZ, v1.buildingRubbleZ, v2.buildingRubbleZ]).size, 3);

  // Safe corridor window (clear of West Exit x=-5.5, low ceiling x=-1.5..-0.3, and all classroom doorways)
  const doorwayRanges: Array<[number, number]> = [
    [-2.6, -1.4],
    [4.4, 5.6],
    [11.4, 12.6],
    [18.4, 19.6],
  ];
  for (const v of [v0, v1, v2]) {
    assert.ok(v.schoolBarricadeX >= 1.5 && v.schoolBarricadeX <= 15.5);
    for (const [dMin, dMax] of doorwayRanges) {
      assert.ok(v.schoolBarricadeX + 0.6 < dMin || v.schoolBarricadeX - 0.6 > dMax);
    }
    assert.ok(v.buildingRubbleZ >= 4.8 && v.buildingRubbleZ <= 7.0);
  }

  // Higher magnitude yields faster electrical arc surge cadence
  const arc60 = generateRunVariation(0, 6.0).arcIntervalSec;
  const arc91 = generateRunVariation(0, 9.1).arcIntervalSec;
  assert.ok(arc91 < arc60);
});

test('evaluateIndoorSmokeHazard mitigates smoke exposure when crouching and turns off outdoors', () => {
  const standing = evaluateIndoorSmokeHazard({
    isIndoors: true,
    isCrouching: false,
    isProtectingHead: false,
    nearActiveFire: true,
    nearActiveSteam: false,
    quakeIntensity: 0.6,
    isAftershock: false,
    damageTier: 3,
  });
  const crouching = evaluateIndoorSmokeHazard({
    isIndoors: true,
    isCrouching: true,
    isProtectingHead: false,
    nearActiveFire: true,
    nearActiveSteam: false,
    quakeIntensity: 0.6,
    isAftershock: false,
    damageTier: 3,
  });
  const outdoors = evaluateIndoorSmokeHazard({
    isIndoors: false,
    isCrouching: false,
    isProtectingHead: false,
    nearActiveFire: true,
    nearActiveSteam: true,
    quakeIntensity: 0.9,
    isAftershock: true,
    damageTier: 4,
  });
  assert.ok(standing.isDense);
  assert.ok(standing.needsCrouch);
  assert.ok(standing.focusDrainPerSec > 0);
  assert.ok(crouching.smokeLevel < standing.smokeLevel);
  assert.equal(crouching.needsCrouch, false);
  assert.equal(crouching.focusDrainPerSec, 0);
  assert.equal(outdoors.smokeLevel, 0);
});

test('appendTimelineEvent deduplicates rapid identical mistakes and computeSpatialAudioPan aligns left/right', () => {
  let log = appendTimelineEvent([], {
    id: 'glass_hit',
    timeSec: 12.4,
    floor: 'floor5',
    kind: 'mistake',
    title: 'Injak Pecahan Kaca',
    detail: 'Masuk area pecahan kaca tanpa memutar lewat jalur aman.',
  });
  log = appendTimelineEvent(log, {
    id: 'glass_hit',
    timeSec: 14.0,
    floor: 'floor5',
    kind: 'mistake',
    title: 'Injak Pecahan Kaca',
    detail: 'Duplikat dalam 4.5 detik',
  });
  log = appendTimelineEvent(log, {
    id: 'npc_stabilize',
    timeSec: 21.8,
    floor: 'floor4',
    kind: 'rescue',
    title: 'Stabilkan Teknisi IT',
    detail: 'Menenangkan dan memeriksa kondisi sebelum turun.',
  });
  assert.equal(log.length, 2);
  assert.equal(log[0].timeSec, 12);
  assert.equal(log[1].kind, 'rescue');

  // Facing north (-Z, yaw = 0): right is +X, left is -X
  const panRight = computeSpatialAudioPan(0, 0, 0, 4, 0);
  const panLeft = computeSpatialAudioPan(0, 0, 0, -4, 0);
  assert.ok(panRight > 0.7);
  assert.ok(panLeft < -0.7);
});

import {
  buildCompassMarkers,
  computeCompassHeadingDeg,
  computeCompassMarker,
  formatCompassCardinal,
} from './earthquakeEngine';

test('compass helpers compute accurate heading degrees, cardinals, and relative target bearings', () => {
  assert.equal(computeCompassHeadingDeg(0), 0);
  assert.equal(formatCompassCardinal(0), 'U');
  assert.equal(computeCompassHeadingDeg(-Math.PI / 2), 90);
  assert.equal(formatCompassCardinal(90), 'T');
  assert.equal(computeCompassHeadingDeg(Math.PI), 180);
  assert.equal(formatCompassCardinal(180), 'S');
  assert.equal(computeCompassHeadingDeg(Math.PI / 2), 270);
  assert.equal(formatCompassCardinal(270), 'B');

  // Facing north (yaw = 0) from origin, target straight east (+X) -> bearing 90, relative +90
  const east = computeCompassMarker('t1', 'Panel', 'task', true, 0, 0, 0, 6, 0);
  assert.equal(east.bearingDeg, 90);
  assert.equal(east.relativeAngleDeg, 90);
  assert.equal(east.distanceM, 6);

  // Target straight ahead (-Z) -> relative 0
  const ahead = computeCompassMarker('t2', 'Pintu', 'exit', false, 0, 0, 0, 0, -5);
  assert.equal(ahead.bearingDeg, 0);
  assert.equal(ahead.relativeAngleDeg, 0);
  assert.equal(ahead.distanceM, 5);
});

test('buildCompassMarkers returns primary target during shaking and active-floor pins sorted by distance during calm/evac', () => {
  const activeTarget = {
    label: 'Matikan Sakelar Server',
    floor: 'floor4' as const,
    x: 2.45,
    y: FLOOR_ELEVATION.floor4 + 1.1,
    z: -0.95,
    kind: 'action' as const,
  };
  const interactables: InteractableNode[] = [
    {
      id: 'breaker-f4',
      floor: 'floor4',
      type: 'breaker_f4',
      label: 'Matikan Sakelar Server',
      hint: '',
      x: 2.45,
      y: FLOOR_ELEVATION.floor4,
      z: -0.95,
      radius: 1.5,
      holdDuration: 1,
      progress: 0,
      status: 'ready',
    },
    {
      id: 'ups-f4',
      floor: 'floor4',
      type: 'ups_f4',
      label: 'Matikan Baterai UPS',
      hint: '',
      x: 3.45,
      y: FLOOR_ELEVATION.floor4,
      z: -3.2,
      radius: 1.5,
      holdDuration: 1,
      progress: 0,
      status: 'ready',
    },
    {
      id: 'stove-f3',
      floor: 'floor3',
      type: 'stove_f3',
      label: 'Matikan Kompor',
      hint: '',
      x: -0.5,
      y: FLOOR_ELEVATION.floor3,
      z: -0.82,
      radius: 1.5,
      holdDuration: 1,
      progress: 0,
      status: 'ready',
    },
  ];
  const npcs: NpcCompanion[] = [
    {
      id: 'npc-2',
      name: 'Teknisi Server IT',
      floor: 'floor4',
      x: -2.4,
      y: FLOOR_ELEVATION.floor4,
      z: -2.1,
      yaw: 0,
      hp: 100,
      status: 'trapped',
      isProtecting: false,
      followSlotIndex: 0,
    },
  ];

  const shakingMarkers = buildCompassMarkers({
    playerX: 0,
    playerZ: 0,
    playerYaw: 0,
    activeFloor: 'floor4',
    activeTarget,
    interactables,
    npcs,
    phase: 's_wave',
    evacuationOpen: false,
    isStudentSession: false,
  });
  assert.equal(shakingMarkers.length, 1);
  assert.equal(shakingMarkers[0].isPrimary, true);

  const evacMarkers = buildCompassMarkers({
    playerX: 0,
    playerZ: 0,
    playerYaw: 0,
    activeFloor: 'floor4',
    activeTarget,
    interactables,
    npcs,
    phase: 'aftershock_calm_1',
    evacuationOpen: true,
    isStudentSession: false,
  });
  assert.ok(evacMarkers.length >= 3);
  assert.equal(evacMarkers.some((m) => m.id === 'stove-f3'), false);
  assert.ok(evacMarkers.some((m) => m.id === 'npc-pin-npc-2'));
  assert.ok(evacMarkers[1].distanceM <= evacMarkers[2].distanceM);
});

test('getSchoolActiveObjectiveTarget respects dynamic npc.roleLabel and uksBagLabel from randomized spawns', () => {
  const flags: PuzzleFlags = {
    evacuationOpen: true,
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
  const schoolPos: SchoolObjectivePositions = {
    shelters: [{ x: 19.0, z: -4.2 }],
    windowZone: { x: 19.0, z: -9.0 },
    doorBreach: { x: 19.0, z: -2.35 },
    powerPanel: { x: -1.95, z: -1.3 },
    uksBag: { x: 5.0, z: 5.8 },
    uksBagLabel: 'Kelas 7',
    alarm: { x: -4.85, z: -1.3 },
    mainExit: { x: -5.0, z: 0.0 },
    assembly: { x: -10.8, z: 0.0 },
  };
  const classmates: NpcCompanion[] = [
    { id: 'npc-1', name: 'Dimas', floor: 'floor1', x: 5.0, y: 0, z: -5.8, yaw: 0, hp: 100, status: 'trapped', isProtecting: false, followSlotIndex: 0, roleLabel: 'Kelas 3' },
    { id: 'npc-6', name: 'Putri', floor: 'floor1', x: 19.0, y: 0, z: 5.8, yaw: 0, hp: 100, status: 'following', isProtecting: false, followSlotIndex: 1, roleLabel: 'Kelas 5' },
    { id: 'npc-2', name: 'Siti', floor: 'floor1', x: 12.0, y: 0, z: -5.8, yaw: 0, hp: 100, status: 'following', isProtecting: false, followSlotIndex: 2, roleLabel: 'Kelas 2' },
    { id: 'npc-5', name: 'Raka', floor: 'floor1', x: -2.0, y: 0, z: 5.8, yaw: 0, hp: 100, status: 'following', isProtecting: false, followSlotIndex: 3, roleLabel: 'Kelas 8' },
  ];
  const t1 = getSchoolActiveObjectiveTarget(flags, true, false, 19.0, 0, classmates, schoolPos);
  assert.equal(t1.label, 'Ajak Dimas (Kelas 3)');

  classmates[0].status = 'following';
  const tBag = getSchoolActiveObjectiveTarget(flags, true, false, 19.0, 0, classmates, schoolPos);
  assert.equal(tBag.label, 'Tas P3K (Kelas 7)');
});

test('night_aftershock mode maintains emergency lighting and drives cyclic pre-tremor and aftershock surges', () => {
  const modeCfg = CHALLENGE_MODES.find((m) => m.id === 'night_aftershock');
  assert.ok(modeCfg);
  assert.equal(modeCfg.label, 'Susulan Malam');

  const calm = evaluateScenarioQuake(10, 'campaign', 7.5, 'night_aftershock');
  assert.equal(calm.phase, 'calm');
  assert.equal(calm.powerState, 'emergency');

  // Cycle 0 (68..96s): 0..13 calm evac, 13..15.5 pre-tremor, 15.5..26 aftershock peak
  const nightWindow = evaluateNightAftershockQuake(74, 7.5);
  assert.equal(nightWindow.powerState, 'emergency');
  assert.equal(nightWindow.evacuationOpen, true);
  assert.equal(nightWindow.isShakingHazard, false);

  const preTremor = evaluateNightAftershockQuake(68 + 14.2, 7.5);
  assert.equal(preTremor.powerState, 'emergency');
  assert.equal(preTremor.isShakingHazard, false);
  assert.ok(preTremor.intensity > nightWindow.intensity);

  const peak1 = evaluateNightAftershockQuake(68 + 20, 7.5);
  assert.equal(peak1.phase, 'aftershock_1');
  assert.equal(peak1.powerState, 'emergency');
  assert.equal(peak1.isShakingHazard, true);
  assert.ok(peak1.magnitude >= 4.5);

  // Cycle 1 alternates to stronger aftershock_2 wave
  const peak2 = evaluateScenarioQuake(68 + 28 + 20, 'campaign', 9.1, 'night_aftershock');
  assert.equal(peak2.phase, 'aftershock_2');
  assert.equal(peak2.powerState, 'emergency');
  assert.equal(peak2.isShakingHazard, true);
  assert.ok(peak2.magnitude >= 6.4);
});

test('dampAngleRad takes shortest arc across +/-PI and computeNpcTargetSpeed scales smoothly for courtyard catchup', () => {
  const from = Math.PI - 0.1;
  const to = -Math.PI + 0.1;
  const next = dampAngleRad(from, to, 10, 0.05);
  // Short arc from +3.04 toward +3.24 increases slightly past +3.04 rather than jumping backward through 0
  assert.ok(next > from && next <= Math.PI + 0.15, `Expected short-path wrap, got ${next}`);

  assert.equal(
    computeNpcTargetSpeed({
      moved: false,
      isInjured: false,
      aftershockActive: false,
      inCourtyard: false,
      distToTarget: 2,
    }),
    0,
  );

  const walkSpeed = computeNpcTargetSpeed({
    moved: true,
    isInjured: false,
    aftershockActive: false,
    inCourtyard: false,
    distToTarget: 1.5,
  });
  const courtyardJog = computeNpcTargetSpeed({
    moved: true,
    isInjured: false,
    aftershockActive: false,
    inCourtyard: true,
    distToTarget: 4.0,
  });
  assert.ok(courtyardJog >= 3.85 && courtyardJog > walkSpeed, `Expected smooth courtyard jog >= 3.85, got ${courtyardJog}`);

  const injuredSpeed = computeNpcTargetSpeed({
    moved: true,
    isInjured: true,
    aftershockActive: false,
    inCourtyard: false,
    distToTarget: 4.0,
  });
  assert.ok(injuredSpeed < walkSpeed);
});

test('resolveNavTargetColors maps each target kind cleanly for normal & colorblind modes', () => {
  assert.deepEqual(resolveNavTargetColors('exit', false), { chevronHex: 0x00ff88, beaconHex: 0x00a859 });
  assert.deepEqual(resolveNavTargetColors('shelter', false), { chevronHex: 0x00ff88, beaconHex: 0x00a859 });
  assert.deepEqual(resolveNavTargetColors('npc', false), { chevronHex: 0x38bdf8, beaconHex: 0x38bdf8 });
  assert.deepEqual(resolveNavTargetColors('action', false), { chevronHex: 0xf5a623, beaconHex: 0xf5a623 });

  // Colorblind mode uses Okabe-Ito distinct high-contrast hues
  assert.deepEqual(resolveNavTargetColors('exit', true), { chevronHex: 0xf0e442, beaconHex: 0xf0e442 });
  assert.deepEqual(resolveNavTargetColors('npc', true), { chevronHex: 0x56b4e9, beaconHex: 0x56b4e9 });
  assert.deepEqual(resolveNavTargetColors('action', true), { chevronHex: 0xe69f00, beaconHex: 0xe69f00 });
});

test('computeTerrainSlopePitch tilts chevrons flush with uphill/downhill slopes and clamps extremes', () => {
  assert.equal(computeTerrainSlopePitch(2.0, 2.0, 1.0), 0);
  // Uphill (+Z goes up): negative X rotation pitches local +Z tip upward
  const uphillPitch = computeTerrainSlopePitch(1.0, 1.5, 1.0);
  assert.ok(uphillPitch < -0.4 && uphillPitch > -0.5, `Expected uphill pitch ~-0.46, got ${uphillPitch}`);
  // Downhill (+Z goes down): positive X rotation pitches local +Z tip downward
  const downhillPitch = computeTerrainSlopePitch(2.0, 1.5, 1.0);
  assert.ok(downhillPitch > 0.4 && downhillPitch < 0.5, `Expected downhill pitch ~0.46, got ${downhillPitch}`);
  // Clamped safely on near-vertical cliff edges
  assert.equal(computeTerrainSlopePitch(0, 10, 0.5), -0.68);
  assert.equal(computeTerrainSlopePitch(10, 0, 0.5), 0.68);
});

test('getMagnitudeTaskDifficulty scales school and building tasks and hold durations monotonically by magnitude', () => {
  const m60 = getMagnitudeTaskDifficulty(6.0);
  const m74 = getMagnitudeTaskDifficulty(7.4);
  const m82 = getMagnitudeTaskDifficulty(8.2);
  const m91 = getMagnitudeTaskDifficulty(9.1);

  assert.ok(m60.holdDurationScale < m74.holdDurationScale);
  assert.ok(m74.holdDurationScale < m82.holdDurationScale);
  assert.ok(m82.holdDurationScale < m91.holdDurationScale);

  // M 6.0 has streamlined tasks & no jammed school door/corridor rubble
  assert.equal(m60.schoolDoorJammed, false);
  assert.equal(m60.schoolPowerTaskActive, false);
  assert.equal(m60.corridorRubbleActive, false);
  assert.equal(m60.buildingLiftLockActive, false);

  // M 7.4 activates school jammed door/power & building spill/latch/wire tasks
  assert.equal(m74.schoolDoorJammed, true);
  assert.equal(m74.schoolPowerTaskActive, true);
  assert.equal(m74.corridorRubbleActive, true);
  assert.equal(m74.buildingWireBarrierActive, true);

  // M 8.2+ activates full building safety tasks including lift lock & UPS
  assert.equal(m82.buildingLiftLockActive, true);
  assert.equal(m82.buildingUpsTaskActive, true);
  assert.equal(m91.buildingWireBarrierActive, true);
  assert.ok(m91.holdDurationScale > 1.1);
});

test('computeAftershockEarlyWarning predicts standard, chapter, night_aftershock, and late campaign waves cleanly', () => {
  // Calm & main quake have no aftershock early warning
  assert.equal(computeAftershockEarlyWarning(10, 'campaign', 9.1), null);
  assert.equal(computeAftershockEarlyWarning(53, 'campaign', 9.1), null);

  // Standard PHASE_TIMELINE: aftershock_1 at 92.5s, aftershock_2 at 118.5s
  const w1 = computeAftershockEarlyWarning(90.0, 'campaign', 9.1);
  assert.ok(w1 && w1.active);
  assert.equal(w1.secondsLeft, 2.5);
  assert.equal(w1.expectedMagnitude, 6.8);
  assert.equal(w1.source, 'timeline');
  // Clears immediately once aftershock_1 begins
  assert.equal(computeAftershockEarlyWarning(92.5, 'campaign', 9.1), null);

  const w2 = computeAftershockEarlyWarning(116.5, 'campaign', 9.1);
  assert.ok(w2 && w2.active);
  assert.equal(w2.secondsLeft, 2.0);
  assert.equal(w2.expectedMagnitude, 7.1);

  // Chapter 2/3 loop warns at [13.5, 18.0) of each 48s cycle
  assert.equal(computeAftershockEarlyWarning(10, 'chapter2', 7.4), null);
  const ch2Warn = computeAftershockEarlyWarning(15.5, 'chapter2', 7.4);
  assert.ok(ch2Warn && ch2Warn.active);
  assert.equal(ch2Warn.secondsLeft, 2.5);

  // Night aftershock starts aftershock loop at 68s, warning at [8.5, 13.0) of 28s cycles
  assert.equal(computeAftershockEarlyWarning(60, 'campaign', 7.4, 'night_aftershock'), null);
  const nightWarn = computeAftershockEarlyWarning(68 + 10.5, 'campaign', 7.4, 'night_aftershock');
  assert.ok(nightWarn && nightWarn.active);
  assert.equal(nightWarn.secondsLeft, 2.5);

  // Late extended campaign loop warns before waveMod=22
  const lateWarn = computeAftershockEarlyWarning(TOTAL_QUAKE_DURATION + 20.0, 'campaign', 9.1);
  assert.ok(lateWarn && lateWarn.active);
  assert.equal(lateWarn.secondsLeft, 2.0);
});

test('EarthquakeAudioEngine.computeCadenceSec accelerates monotonically as aftershock nears', () => {
  assert.equal(EarthquakeAudioEngine.computeCadenceSec(4.0), 1.05);
  assert.equal(EarthquakeAudioEngine.computeCadenceSec(2.0), 0.8);
  assert.equal(EarthquakeAudioEngine.computeCadenceSec(1.0), 0.55);
  assert.ok(
    EarthquakeAudioEngine.computeCadenceSec(4.0) >
      EarthquakeAudioEngine.computeCadenceSec(2.0) &&
      EarthquakeAudioEngine.computeCadenceSec(2.0) >
        EarthquakeAudioEngine.computeCadenceSec(1.0),
  );
});

test('strong earthquake scenarios (M 7.4, M 8.2, M 9.1, night_aftershock) safely handle autonomous NPC evacuation', () => {
  const courtyardZones: WalkableZone3D[] = [
    { id: 'f1-hall', floor: 'floor1', minX: -5.0, maxX: 10.0, minZ: -5.0, maxZ: 5.0, y: 0 },
    { id: 'yard', floor: 'floor1', minX: -20.0, maxX: -5.0, minZ: -10.0, maxZ: 10.0, y: 0 },
  ];
  const assembly = { x: -10.5, z: 0.0, radius: 2.5 };

  // 1) NPC in courtyard reaches assembly point autonomously even if player is still inside building
  const npcCourtyard: NpcCompanion = {
    id: 'npc-yard-auto',
    name: 'Citra',
    floor: 'floor1',
    x: -6.0,
    y: 0,
    z: 1.0,
    yaw: 0,
    hp: 85,
    status: 'following',
    isProtecting: false,
    followSlotIndex: 1,
  };

  // Player is still inside on floor 1 (playerX = 3.0, inside building)
  for (let i = 0; i < 40; i++) {
    stepNpcCompanion3D(npcCourtyard, 3.0, 0, 0, 0, false, false, 0.1, courtyardZones, [], [], assembly);
  }

  // NPC must advance toward assembly point (-10.5) autonomously without being held by playerX
  assert.ok(npcCourtyard.x < -7.0, `Expected NPC to advance autonomously to courtyard assembly, got x=${npcCourtyard.x}`);

  // 2) Ground-floor NPC navigates toward lobby exit when player is upstairs on floor 3 (playerY = 6.8)
  const npcLobby: NpcCompanion = {
    id: 'npc-lobby-auto',
    name: 'Rudi',
    floor: 'floor1',
    x: 2.0,
    y: 0,
    z: 0.0,
    yaw: 0,
    hp: 90,
    status: 'following',
    isProtecting: false,
    followSlotIndex: 2,
  };

  // Player is upstairs at playerY = 6.8
  for (let i = 0; i < 30; i++) {
    stepNpcCompanion3D(npcLobby, 0.0, 6.8, 0.0, 0, false, false, 0.1, courtyardZones, [], [], assembly);
  }

  // Ground-floor NPC should head westward toward lobby exit (x < 2.0), not attempt to ascend
  assert.ok(npcLobby.x < 1.0, `Expected ground-floor NPC to move westward toward exit, got x=${npcLobby.x}`);

  // 3) Strong aftershock (M 8.2 / M 9.1 / night_aftershock) floors HP at 20 without crash or zero HP
  const npcQuake: NpcCompanion = {
    id: 'npc-strong-quake',
    name: 'Hendra',
    floor: 'floor1',
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    hp: 40,
    status: 'following',
    isProtecting: false,
    followSlotIndex: 0,
  };

  for (let i = 0; i < 50; i++) {
    stepNpcCompanion3D(npcQuake, 0, 0, 0, 0, true, false, 0.2, courtyardZones, []);
  }

  assert.ok(npcQuake.hp >= 20, `Expected HP >= 20, got ${npcQuake.hp}`);
  assert.equal(npcQuake.status, 'injured');
});





