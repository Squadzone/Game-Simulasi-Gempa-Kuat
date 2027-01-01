import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeSpeechTextForNaturalPacing,
  splitSpeechClauses,
} from '../utils/radioAlert.ts';
import { computeWindCreakParams } from '../utils/audioEngine.ts';
import {
  computeCameraPullDampRate,
  dampScalarExp,
} from './cascadingHazards.ts';
import {
  computeFloorPathWaypoints,
  getActiveObjectiveTarget,
  getChallengeModeConfig,
  getScenarioConfig,
  getStudentGradeConfig,
  resolveWalkablePosition3D,
  stepNpcCompanion3D,
  type AxisBox,
  type NpcCompanion,
  type PuzzleFlags,
  type RunStats,
  type WalkableZone3D,
  type WaypointPositions,
} from './earthquakeEngine.ts';
import { evaluateEarnedBadges } from './progression.ts';
import { createFreshDailyState, evaluateDailyChallengeRun, getDailyMissions } from './dailyChallenge.ts';

test('normalizeSpeechTextForNaturalPacing expands technical abbreviations cleanly', () => {
  const input = 'Peringatan Lt. 3: M 7,8 · APAR & P3K 2/3; cek MCB, UPS, LPG, NOC';
  const out = normalizeSpeechTextForNaturalPacing(input);
  assert.ok(out.includes('Lantai 3'), `Expected Lantai 3 in "${out}"`);
  assert.ok(out.includes('magnitudo 7 koma 8'), `Expected magnitudo phrase in "${out}"`);
  assert.ok(out.includes('A-PAR dan P-3-K'), `Expected expanded acronyms in "${out}"`);
  assert.ok(out.includes('2 dari 3'), `Expected fraction expansion in "${out}"`);
  assert.ok(out.includes('M-C-B') && out.includes('U-P-S') && out.includes('L-P-G') && out.includes('N-O-C'));
});

test('splitSpeechClauses breaks long Indonesian broadcasts into breathable clauses', () => {
  const text =
    'Perhatian seluruh penghuni gedung. Segera matikan panel listrik utama di koridor barat, jauhkan diri dari kaca jendela besar, dan menuju tangga darurat terdekat dengan tenang.';
  const clauses = splitSpeechClauses(text);
  assert.ok(clauses.length >= 3, `Expected >= 3 spoken clauses, got ${clauses.length}`);
  assert.ok(clauses.every((c) => c.length > 0));
});

test('dampScalarExp converges smoothly and is frame-rate independent', () => {
  const a = dampScalarExp(0, 10, 8, 0.016);
  const b = dampScalarExp(a, 10, 8, 0.016);
  const single = dampScalarExp(0, 10, 8, 0.032);
  assert.ok(Math.abs(b - single) < 1e-6, `Expected frame-rate independence: ${b} vs ${single}`);
  assert.equal(dampScalarExp(5, 10, 8, 0), 5);
});

test('computeCameraPullDampRate returns asymmetric pull-in vs gentle recovery rates', () => {
  const fastPull = computeCameraPullDampRate(3.0, 1.5, false);
  const gentlePull = computeCameraPullDampRate(2.0, 1.6, false);
  const gentleRecover = computeCameraPullDampRate(1.2, 3.0, false);
  const transition = computeCameraPullDampRate(1.2, 3.0, true);
  assert.ok(fastPull > gentlePull);
  assert.ok(fastPull > gentleRecover);
  assert.ok(transition > gentleRecover && transition < fastPull);
});

test('resolveWalkablePosition3D prevents diagonal corner penetration with 2-pass solver', () => {
  const floor: WalkableZone3D[] = [
    { id: 'room', minX: -5, maxX: 5, minZ: -5, maxZ: 5, y: 0 },
  ];
  const walls: AxisBox[] = [
    { id: 'wall-x', minX: 1.0, maxX: 1.4, minZ: -5, maxZ: 5, minY: 0, maxY: 3, floor: 'floor1' },
    { id: 'wall-z', minX: -5, maxX: 5, minZ: 1.0, maxZ: 1.4, minY: 0, maxY: 3, floor: 'floor1' },
  ];
  const radius = 0.3;
  const res = resolveWalkablePosition3D(0.5, 0, 0.5, 1.2, 1.2, radius, floor, walls);
  assert.ok(res.x <= 1.0 - radius + 0.005, `Player clipped X wall: ${res.x}`);
  assert.ok(res.z <= 1.0 - radius + 0.005, `Player clipped Z wall: ${res.z}`);
});

test('stepNpcCompanion3D slides around wall obstacle instead of stalling permanently', () => {
  const zones: WalkableZone3D[] = [
    { id: 'hall', minX: -5, maxX: 5, minZ: -5, maxZ: 5, y: 0 },
  ];
  const pillar: AxisBox[] = [
    { id: 'pillar', minX: -0.45, maxX: 0.45, minZ: -0.3, maxZ: 0.3, minY: 0, maxY: 3, floor: 'floor2' },
  ];
  const npc: NpcCompanion = {
    id: 'npc-10',
    name: 'Staf Dokumentasi',
    floor: 'floor2',
    x: 0,
    y: 0,
    z: 1.15,
    yaw: 0,
    hp: 100,
    status: 'following',
    isProtecting: false,
    followSlotIndex: 0,
  };
  let movedAny = false;
  for (let i = 0; i < 40; i++) {
    const step = stepNpcCompanion3D(npc, 0, 0, -2.0, 0, false, false, 0.05, zones, pillar, []);
    if (step.moved) movedAny = true;
  }
  assert.equal(movedAny, true, 'NPC should slide around the pillar instead of getting stuck');
  const distFromStart = Math.hypot(npc.x - 0, npc.z - 1.15);
  assert.ok(distFromStart > 0.2, `Expected NPC to progress around obstacle, moved ${distFromStart.toFixed(3)}m`);
  // Ensure NPC never ends up inside the solid pillar
  const insidePillar = npc.x > -0.45 && npc.x < 0.45 && npc.z > -0.3 && npc.z < 0.3;
  assert.equal(insidePillar, false);
});

test('scenario configs reflect expanded NPC counts across floors', () => {
  assert.equal(getScenarioConfig('campaign').npcTotal, 11);
  assert.equal(getScenarioConfig('chapter1').npcTotal, 4);
  assert.equal(getScenarioConfig('chapter2').npcTotal, 5);
  assert.equal(getScenarioConfig('chapter3').npcTotal, 2);
});

test('time attack, speed badge, and daily fast_run match expanded 11-NPC building scope', () => {
  const ta = getChallengeModeConfig('time_attack');
  assert.equal(ta.timeLimitSec, 420);
  assert.equal(ta.badge, '07:00');
  assert.equal(ta.shortDesc, 'Kejar waktu 7 menit');

  const baseStats: RunStats = {
    scenarioId: 'campaign',
    survivedTime: 350,
    peakMagnitude: 7.5,
    shelterAccuracy: 100,
    damageTaken: 0,
    hitsTaken: 0,
    finalHealth: 100,
    finalFocus: 100,
    minFocus: 100,
    completed: true,
    safetyScore: 95,
    safetyRank: 'S',
    safetyGrade: 'Sangat Aman',
    npcsSaved: 11,
    npcsTotal: 11,
    hazardsCleared: 15,
    hazardsTotal: 15,
    workTasksCompleted: 3,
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
    decisionLog: [],
  };

  const bBadges = evaluateEarnedBadges(baseStats, 'time_attack', 7.5);
  assert.ok(bBadges.includes('speed_evac'));
  assert.ok(bBadges.includes('full_team'));

  const sBadgesSlow = evaluateEarnedBadges({ ...baseStats, survivedTime: 220 }, 'student', 6.5);
  assert.ok(!sBadgesSlow.includes('speed_evac'));

  // Find a date key whose core mission slot is daily_fast_run
  let fastDate = '';
  for (let d = 1; d <= 31; d++) {
    const k = `2026-12-${String(d).padStart(2, '0')}`;
    if (getDailyMissions(k).some((m) => m.id === 'daily_fast_run')) {
      fastDate = k;
      break;
    }
  }
  assert.ok(fastDate.length > 0, 'Should locate a date key with daily_fast_run');
  const buildingFast = evaluateDailyChallengeRun(
    createFreshDailyState(fastDate),
    baseStats,
    'normal',
    7.5,
    fastDate,
  );
  assert.ok(buildingFast.newlyCompletedIds.includes('daily_fast_run'));
  const schoolTooSlow = evaluateDailyChallengeRun(
    createFreshDailyState(fastDate),
    { ...baseStats, survivedTime: 220 },
    'student',
    6.5,
    fastDate,
  );
  assert.ok(!schoolTooSlow.newlyCompletedIds.includes('daily_fast_run'));
});

test('school grades SD/SMP/SMA expose tiered speed targets for badges and daily missions', () => {
  assert.equal(getStudentGradeConfig('sd').speedTargetSec, 210);
  assert.equal(getStudentGradeConfig('smp').speedTargetSec, 180);
  assert.equal(getStudentGradeConfig('sma').speedTargetSec, 150);

  const mkSchoolStats = (studentGrade: 'sd' | 'smp' | 'sma', survivedTime: number): RunStats => ({
    scenarioId: 'campaign',
    studentGrade,
    survivedTime,
    peakMagnitude: 6.0,
    shelterAccuracy: 100,
    damageTaken: 0,
    hitsTaken: 0,
    finalHealth: 100,
    finalFocus: 100,
    minFocus: 100,
    completed: true,
    safetyScore: 100,
    safetyRank: 'S',
    safetyGrade: 'Duta Siaga Sekolah',
    npcsSaved: 6,
    npcsTotal: 6,
    hazardsCleared: 3,
    hazardsTotal: 3,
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
    decisionLog: [],
  });

  // 195s passes SD (210s) but not SMP (180s) or SMA (150s)
  assert.ok(evaluateEarnedBadges(mkSchoolStats('sd', 195), 'student', 6.0).includes('speed_evac'));
  assert.ok(!evaluateEarnedBadges(mkSchoolStats('smp', 195), 'student', 6.0).includes('speed_evac'));
  assert.ok(!evaluateEarnedBadges(mkSchoolStats('sma', 165), 'student', 6.0).includes('speed_evac'));
  assert.ok(evaluateEarnedBadges(mkSchoolStats('sma', 145), 'student', 6.0).includes('speed_evac'));
});

test('getActiveObjectiveTarget includes npc-6 through npc-11 before stairs or exit', () => {
  const allDoneFlags: PuzzleFlags = {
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
    hasExtinguisher: true,
    fireExtinguished: true,
    mcbShutOff: true,
    doorLatchF2Opened: true,
    doorReleased: true,
    hasGoBag: true,
    mainDoorOpened: true,
    wireBarrierF1: true,
  };
  const pos: WaypointPositions = {
    floor5Shelters: [{ x: 0, z: 0 }],
    floor5Door: { x: 0, z: 3 },
    floor5GasValve: { x: 1, z: 3 },
    floor5Power: { x: 2, z: 3 },
    floor5LiftLock: { x: 3, z: 3 },
    floor5Stairs: { x: -5, z: 5 },
    floor4Breaker: { x: 0, z: 0 },
    floor4Ups: { x: 1, z: 0 },
    floor4Alarm: { x: 2, z: 0 },
    floor4Stairs: { x: 5, z: 5 },
    floor3Stove: { x: 0, z: 0 },
    floor3Valve: { x: 1, z: 0 },
    floor3SpillMark: { x: 2, z: 0 },
    floor3Stairs: { x: -5, z: 5 },
    floor2Extinguisher: { x: 0, z: 0 },
    floor2Fire: { x: 1, z: 0 },
    floor2Mcb: { x: 2, z: 0 },
    floor2Latch: { x: 3, z: 0 },
    floor2Stairs: { x: 5, z: 5 },
    floor1Release: { x: 0, z: 0 },
    floor1GoBag: { x: 1, z: 0 },
    floor1Exit: { x: -5, z: 2 },
    floor1WireBarrier: { x: -6, z: 2 },
    floor1Assembly: { x: -10, z: 2 },
  };
  const cases: Array<{ id: string; floor: NpcCompanion['floor']; x: number; z: number }> = [
    { id: 'npc-7', floor: 'floor5', x: 7.2, z: -3.2 },
    { id: 'npc-8', floor: 'floor4', x: -7.5, z: 0.4 },
    { id: 'npc-9', floor: 'floor3', x: 7.8, z: -2.1 },
    { id: 'npc-6', floor: 'floor2', x: 1.5, z: 1.2 },
    { id: 'npc-10', floor: 'floor2', x: -7.9, z: -0.2 },
    { id: 'npc-11', floor: 'floor1', x: 8.1, z: 2.5 },
  ];
  for (const c of cases) {
    const npc: NpcCompanion = {
      id: c.id,
      name: c.id,
      floor: c.floor,
      x: c.x,
      y: 0,
      z: c.z,
      yaw: 0,
      hp: 100,
      status: 'trapped',
      isProtecting: false,
      followSlotIndex: 0,
    };
    const target = getActiveObjectiveTarget(c.floor, allDoneFlags, true, false, 0, 0, [npc], pos);
    assert.equal(target.kind, 'npc', `Expected ${c.id} on ${c.floor} to be targeted as npc, got ${target.kind} (${target.label})`);
    assert.equal(target.x, c.x);
    assert.equal(target.z, c.z);
  }
});

test('computeFloorPathWaypoints routes through annex doorways and corridor dividers on all 5 floors', () => {
  const routes = [
    {
      floor: 'floor5' as const,
      enterFrom: { x: -4.0, z: 5.5 },
      inside: { x: 7.4, z: -3.0 },
      exitTo: { x: -4.8, z: 5.0 },
      door: { x: 4.5, z: -3.3 },
      divider: { x: 2.05, z: 3.55 },
    },
    {
      floor: 'floor4' as const,
      enterFrom: { x: 4.0, z: 5.5 },
      inside: { x: -7.6, z: 0.4 },
      exitTo: { x: 4.8, z: 5.0 },
      door: { x: -4.62, z: 0.2 },
      divider: { x: 3.4, z: 3.8 },
    },
    {
      floor: 'floor3' as const,
      enterFrom: { x: -4.0, z: 5.5 },
      inside: { x: 7.8, z: -2.0 },
      exitTo: { x: -4.8, z: 5.0 },
      door: { x: 4.92, z: -2.3 },
      divider: { x: -2.4, z: 3.8 },
    },
    {
      floor: 'floor2' as const,
      enterFrom: { x: 2.5, z: 0.0 },
      inside: { x: -8.0, z: -0.2 },
      exitTo: { x: 2.5, z: 0.0 },
      door: { x: -5.12, z: -0.1 },
      divider: { x: -1.6, z: 0.0 },
    },
    {
      floor: 'floor1' as const,
      enterFrom: { x: 1.0, z: 1.0 },
      inside: { x: 8.2, z: 2.4 },
      exitTo: { x: -8.0, z: 2.0 },
      door: { x: 5.32, z: 2.3 },
      divider: { x: -4.5, z: 1.6 },
    },
  ];
  for (const r of routes) {
    const enter = computeFloorPathWaypoints(r.floor, r.enterFrom.x, r.enterFrom.z, {
      floor: r.floor,
      x: r.inside.x,
      z: r.inside.z,
    });
    const enterDoorIdx = enter.findIndex((p) => p.x === r.door.x && p.z === r.door.z);
    assert.ok(enterDoorIdx >= 0, `Expected ${r.floor} enter path to include annex doorway`);
    if (r.floor !== 'floor1') {
      const enterDivIdx = enter.findIndex((p) => p.x === r.divider.x && p.z === r.divider.z);
      assert.ok(enterDivIdx >= 0 && enterDivIdx < enterDoorIdx, `Expected ${r.floor} divider before annex doorway when entering`);
    }

    const exit = computeFloorPathWaypoints(r.floor, r.inside.x, r.inside.z, {
      floor: r.floor,
      x: r.exitTo.x,
      z: r.exitTo.z,
    });
    const exitDoorIdx = exit.findIndex((p) => p.x === r.door.x && p.z === r.door.z);
    const exitDivIdx = exit.findIndex((p) => p.x === r.divider.x && p.z === r.divider.z);
    assert.ok(exitDoorIdx >= 0, `Expected ${r.floor} exit path to include annex doorway`);
    assert.ok(exitDivIdx > exitDoorIdx, `Expected ${r.floor} divider after annex doorway when exiting`);
  }
});

import {
  applyPlayerCalmAction,
  computeNpcPanicStep,
  getNpcPanicLabel,
  getNpcPanicTier,
  pickMedkitReliefLine,
} from './npcDialogues.ts';

test('computeWindCreakParams stays silent at calm state and scales wind gusts and creak cadence with shaking', () => {
  const calm = computeWindCreakParams(7.5, 0, 2.0);
  assert.equal(calm.windLowGain, 0);
  assert.equal(calm.windHighGain, 0);
  assert.equal(calm.creakActive, false);
  assert.equal(calm.creakIntensity, 0);

  const mild = computeWindCreakParams(6.0, 0.35, 3.0);
  const severe = computeWindCreakParams(8.5, 0.95, 3.0);
  assert.ok(mild.windLowGain > 0 && mild.windHighGain > 0);
  assert.ok(severe.windLowGain > mild.windLowGain);
  assert.ok(severe.windHighGain > mild.windHighGain);
  assert.equal(mild.creakActive, true);
  assert.equal(severe.creakActive, true);
  assert.ok(severe.creakIntervalSec < mild.creakIntervalSec);
  assert.ok(severe.creakIntensity > mild.creakIntensity);

  // Gust modulation changes filter frequency over time
  const gustA = computeWindCreakParams(7.5, 0.8, 0.0);
  const gustB = computeWindCreakParams(7.5, 0.8, 4.2);
  assert.notEqual(gustA.windLowHz, gustB.windLowHz);
  assert.notEqual(gustA.windHighHz, gustB.windHighHz);
});

test('NPC panic helpers scale by shaking/safety, calm on reassurance, and provide P3K relief lines', () => {
  assert.equal(getNpcPanicTier(80), 'panic');
  assert.equal(getNpcPanicTier(45), 'anxious');
  assert.equal(getNpcPanicTier(18), 'calm');
  assert.equal(getNpcPanicLabel('panic'), 'Panik');
  assert.equal(getNpcPanicLabel('anxious'), 'Cemas');
  assert.equal(getNpcPanicLabel('calm'), 'Tenang');

  const calmed = applyPlayerCalmAction(78);
  assert.ok(calmed <= 30 && calmed >= 8, `Expected calmed panic level in [8, 30], got ${calmed}`);

  const spike = computeNpcPanicStep({
    current: 30,
    role: 'panicked',
    quakeIntensity: 0.9,
    aftershockActive: true,
    inSafeZone: false,
    nearHazard: true,
    playerDist: 10,
    isRescued: false,
    dt: 0.2,
  });
  assert.ok(spike > 30, 'Panic must rise during severe shaking near hazards');

  const settled = computeNpcPanicStep({
    current: 65,
    role: 'worker',
    quakeIntensity: 0,
    aftershockActive: false,
    inSafeZone: true,
    nearHazard: false,
    playerDist: 1.5,
    isRescued: true,
    dt: 0.2,
  });
  assert.ok(settled < 65, 'Panic must ease in safe zone');

  const relief0 = pickMedkitReliefLine(0);
  const relief1 = pickMedkitReliefLine(1);
  assert.ok(relief0.text.length > 8 && relief0.emotion === 'relieved');
  assert.notEqual(relief0.text, relief1.text);
});


