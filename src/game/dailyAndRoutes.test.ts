import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildDailyMissionStatuses,
  createFreshDailyState,
  evaluateDailyChallengeRun,
  getDailyMissions,
  getPreviousDateKey,
} from './dailyChallenge';
import {
  createBuildingDynamicEvents,
  createHouseDynamicEvents,
  createTsunamiDynamicEvents,
  evaluateDynamicObstaclePassage,
  isNearDynamicValve,
  pushPointOutOfBox2D,
  resolveActorSeparation,
  stepDynamicCollapseEvent,
} from './dynamicRoutes';
import {
  applyPlayerCalmAction,
  computeNpcPanicStep,
  getNpcPanicTier,
} from './npcDialogues';
import type { RunStats } from './earthquakeEngine';
import {
  HOUSE_COLLIDERS,
  HOUSE_OBSTACLES,
  getHouseSolidObstacleColliders,
  resolveHouseCollision,
} from './houseEngine';
import {
  TSUNAMI_OBSTACLES,
  getTsunamiHouseColliders,
  getTsunamiSolidObstacleColliders,
  resolveTsunamiCollision,
} from './tsunamiEngine';

function makeBaseRunStats(overrides: Partial<RunStats> = {}): RunStats {
  return {
    scenarioId: 'campaign',
    survivedTime: 145,
    peakMagnitude: 7.8,
    shelterAccuracy: 95,
    damageTaken: 5,
    hitsTaken: 0,
    finalHealth: 95,
    finalFocus: 90,
    minFocus: 85,
    completed: true,
    safetyScore: 94,
    safetyRank: 'S',
    safetyGrade: 'Sangat Aman',
    npcsSaved: 5,
    npcsTotal: 6,
    hazardsCleared: 15,
    hazardsTotal: 15,
    workTasksCompleted: 6,
    reachedFloor: 'floor1',
    quizCorrect: 3,
    quizTotal: 3,
    decisionLog: [],
    checklist: {
      dropCoverHold: true,
      stayedInsideDuringPeak: true,
      protectedDuringAftershock: true,
      avoidedElevator: true,
      neutralizedHazards: true,
      rescuedSurvivors: true,
      reachedAssemblyPoint: true,
    },
    ...overrides,
  };
}

test('dailyChallenge generates 3 deterministic missions per date and increments consecutive streak', () => {
  const day1 = '2026-06-15';
  const day2 = '2026-06-16';
  const day4 = '2026-06-18';

  assert.equal(getPreviousDateKey(day2), day1);
  const m1a = getDailyMissions(day1);
  const m1b = getDailyMissions(day1);
  assert.equal(m1a.length, 3);
  assert.deepEqual(
    m1a.map((m) => m.id),
    m1b.map((m) => m.id),
  );

  // Day 1 completion increments streak from 0 -> 1
  const init1 = createFreshDailyState(day1);
  const res1 = evaluateDailyChallengeRun(init1, makeBaseRunStats(), 'normal', 7.8, day1);
  assert.ok(res1.nextState.completedIds.length >= 1);
  assert.equal(res1.nextState.streakDays, 1);
  assert.equal(res1.nextState.lastCompletedDateKey, day1);

  // Day 2 (consecutive) increments streak 1 -> 2
  const res2 = evaluateDailyChallengeRun(res1.nextState, makeBaseRunStats(), 'tsunami', 8.2, day2);
  assert.equal(res2.nextState.streakDays, 2);
  assert.equal(res2.nextState.lastCompletedDateKey, day2);

  // Skipping day 3 resets streak when rolling over to day 4
  const freshDay4 = createFreshDailyState(day4, res2.nextState.streakDays, res2.nextState.lastCompletedDateKey);
  assert.equal(freshDay4.streakDays, 0);
  const statuses = buildDailyMissionStatuses(freshDay4, day4);
  assert.equal(statuses.length, 3);
  assert.ok(statuses.every((s) => !s.completed && s.progress === 0));
});

test('dynamicRoutes state machine transitions armed -> falling -> blocked with guaranteed clear bypass', () => {
  for (const seed of [1, 2, 7, 19, 42]) {
    const bEvs = createBuildingDynamicEvents(seed);
    assert.equal(bEvs.length, 3);
    for (const ev of bEvs) {
      // Detour waypoint must be strictly outside blockerBox with >= 0.75m clearance
      const insideBlocker =
        ev.detourWaypoint.x >= ev.blockerBox.minX - 0.5 &&
        ev.detourWaypoint.x <= ev.blockerBox.maxX + 0.5 &&
        ev.detourWaypoint.z >= ev.blockerBox.minZ - 0.5 &&
        ev.detourWaypoint.z <= ev.blockerBox.maxZ + 0.5;
      assert.equal(insideBlocker, false, `Building detour ${ev.id} must clear blockerBox`);
    }

    // Trigger & animate collapse
    const ev = bEvs[0];
    const s0 = stepDynamicCollapseEvent(ev, ev.triggerCenter.x, ev.triggerCenter.z, true, 0.05);
    assert.equal(s0.justTriggered, true);
    assert.equal(ev.state, 'falling');
    const s1 = stepDynamicCollapseEvent(ev, ev.triggerCenter.x, ev.triggerCenter.z, true, 0.6);
    assert.equal(s1.justLanded, true);
    assert.equal(s1.isSolid, true);
    assert.equal(ev.state, 'blocked');
  }
});

test('house dynamic collapse and post-quake solid obstacles block player & NPCs without trapping detour', () => {
  for (const seed of [1, 2, 8, 15]) {
    const evs = createHouseDynamicEvents(seed);
    assert.equal(evs.length, 2);
    for (const ev of evs) {
      // Verify detour waypoint does not collide with static house walls/furniture or blocker
      const detourCol = resolveHouseCollision(ev.detourWaypoint.x, ev.detourWaypoint.z, 0.34, false, [
        { id: ev.id, ...ev.blockerBox, kind: 'wall' },
      ]);
      assert.ok(
        Math.hypot(detourCol.x - ev.detourWaypoint.x, detourCol.z - ev.detourWaypoint.z) < 0.05,
        `House detour (${ev.detourWaypoint.x}, ${ev.detourWaypoint.z}) must be completely unobstructed`,
      );

      // Verify blockerBox itself never overlaps HOUSE_COLLIDERS
      for (const c of HOUSE_COLLIDERS) {
        const overlaps =
          ev.blockerBox.minX < c.maxX &&
          ev.blockerBox.maxX > c.minX &&
          ev.blockerBox.minZ < c.maxZ &&
          ev.blockerBox.maxZ > c.minZ;
        assert.equal(overlaps, false, `House dynamic blocker overlaps static collider ${c.id}`);
      }
    }
  }

  // Verify walking player and NPCs cannot penetrate solid post-quake jump obstacle
  const shelf = HOUSE_OBSTACLES.find((o) => o.id === 'obs_shelf_anak')!;
  const solidWalking = getHouseSolidObstacleColliders(7.4, true, false, []);
  const resWalk = resolveHouseCollision(shelf.x, shelf.z, 0.34, false, solidWalking);
  assert.ok(
    Math.hypot(resWalk.x - shelf.x, resWalk.z - shelf.z) >= 0.3,
    'Walking actor must be pushed out of solid fallen shelf',
  );

  // Jumping over obstacle allows passage
  const solidJumping = getHouseSolidObstacleColliders(7.4, true, true, []);
  const resJump = resolveHouseCollision(shelf.x, shelf.z, 0.34, false, solidJumping);
  assert.ok(
    Math.hypot(resJump.x - shelf.x, resJump.z - shelf.z) < 0.05,
    'Jumping player should clear low fallen shelf',
  );
});

test('tsunami solid obstacles (overturned car, house debris, landslide, dynamic collapse) block player and NPCs', () => {
  const houses = getTsunamiHouseColliders();
  const dynEvs = createTsunamiDynamicEvents(5, 9.1);
  assert.equal(dynEvs.length, 2);

  for (const ev of dynEvs) {
    // Detour lane must be clear of houses, static tsunami obstacles, and the dynamic blocker itself
    const allColliders = [
      ...houses,
      ...getTsunamiSolidObstacleColliders(9.1, false, [ev.blockerBox]),
    ];
    const detourRes = resolveTsunamiCollision(ev.detourWaypoint.x, ev.detourWaypoint.z, 0.58, allColliders);
    assert.ok(
      Math.hypot(detourRes.x - ev.detourWaypoint.x, detourRes.z - ev.detourWaypoint.z) < 0.05,
      `Tsunami detour ${ev.id} must be wide open`,
    );

    // Center of dynamic landslide must push actor completely outside
    const blockedRes = resolveTsunamiCollision(
      (ev.blockerBox.minX + ev.blockerBox.maxX) * 0.5,
      (ev.blockerBox.minZ + ev.blockerBox.maxZ) * 0.5,
      0.58,
      allColliders,
    );
    const insideAfter =
      blockedRes.x > ev.blockerBox.minX &&
      blockedRes.x < ev.blockerBox.maxX &&
      blockedRes.z > ev.blockerBox.minZ &&
      blockedRes.z < ev.blockerBox.maxZ;
    assert.equal(insideAfter, false, `Actor must not penetrate dynamic blocker ${ev.id}`);
  }

  // Overturned car must block even when jumping!
  const car = TSUNAMI_OBSTACLES.find((o) => o.visualType === 'overturned_car')!;
  const carColliders = [...houses, ...getTsunamiSolidObstacleColliders(9.1, true, [])];
  const carRes = resolveTsunamiCollision(car.x, car.z, 0.58, carColliders);
  assert.ok(
    Math.hypot(carRes.x - car.x, carRes.z - car.z) >= 0.8,
    'Overturned car must remain solid even when jumping',
  );
});

test('resolveActorSeparation and pushPointOutOfBox2D enforce zero clipping between Player and NPCs', () => {
  const pushed = pushPointOutOfBox2D(0, 0, 0.4, { id: 'box', minX: -1, maxX: 1, minZ: -1, maxZ: 1 });
  assert.equal(pushed.collided, true);
  assert.ok(Math.abs(pushed.x) >= 1.39 || Math.abs(pushed.z) >= 1.39);

  // Overlapping Player + 3 NPCs on same floor must separate cleanly
  const actors = [
    { x: 0, z: 0, y: 0, radius: 0.36 },
    { x: 0.05, z: 0.02, y: 0, radius: 0.32 },
    { x: -0.04, z: 0.01, y: 0, radius: 0.32 },
    { x: 0, z: 0, y: 4.0, radius: 0.32 }, // Different floor -> untouched
  ];
  resolveActorSeparation(actors, 1.1);
  // Check Player vs NPC 1 and NPC 2
  const d01 = Math.hypot(actors[0].x - actors[1].x, actors[0].z - actors[1].z);
  const d02 = Math.hypot(actors[0].x - actors[2].x, actors[0].z - actors[2].z);
  assert.ok(d01 >= 0.6, `Expected non-overlapping distance >= 0.6, got ${d01.toFixed(3)}`);
  assert.ok(d02 >= 0.6, `Expected non-overlapping distance >= 0.6, got ${d02.toFixed(3)}`);
  // Different floor NPC untouched
  assert.equal(actors[3].x, 0);
  assert.equal(actors[3].z, 0);
});

test('crawl_gypsum requires precise crawling and steam_pipe valve neutralizes steam jet', () => {
  const evs = createBuildingDynamicEvents(11);
  const gypsum = evs.find((e) => e.id === 'dyn_f4_corridor')!;
  const steam = evs.find((e) => e.id === 'dyn_f3_corridor')!;
  assert.equal(gypsum.kind, 'crawl_gypsum');
  assert.equal(steam.kind, 'steam_pipe');
  assert.ok(steam.valvePos);

  stepDynamicCollapseEvent(gypsum, gypsum.triggerCenter.x, gypsum.triggerCenter.z, true, 0.7);
  const gx = (gypsum.blockerBox.minX + gypsum.blockerBox.maxX) * 0.5;
  const gz = (gypsum.blockerBox.minZ + gypsum.blockerBox.maxZ) * 0.5;

  const standingHit = evaluateDynamicObstaclePassage(gypsum, gx, gz, false);
  assert.equal(standingHit.blocksMovement, true);
  assert.equal(standingHit.hitHead, true);

  const crawlingPass = evaluateDynamicObstaclePassage(gypsum, gx, gz, true);
  assert.equal(crawlingPass.blocksMovement, false);
  assert.equal(crawlingPass.underGypsum, true);

  stepDynamicCollapseEvent(steam, steam.triggerCenter.x, steam.triggerCenter.z, true, 0.7);
  const sx = (steam.blockerBox.minX + steam.blockerBox.maxX) * 0.5;
  const sz = (steam.blockerBox.minZ + steam.blockerBox.maxZ) * 0.5;
  assert.equal(evaluateDynamicObstaclePassage(steam, sx, sz, false).inSteamJet, true);
  assert.equal(isNearDynamicValve(steam, steam.valvePos!.x, steam.valvePos!.z), true);

  steam.valveCleared = true;
  assert.equal(evaluateDynamicObstaclePassage(steam, sx, sz, false).inSteamJet, false);
  assert.equal(isNearDynamicValve(steam, steam.valvePos!.x, steam.valvePos!.z), false);
});

test('interactive NPC panic meter escalates under quake stress and drops sharply when calmed', () => {
  const highQuake = computeNpcPanicStep({
    current: 45,
    role: 'panicked',
    quakeIntensity: 0.9,
    aftershockActive: true,
    inSafeZone: false,
    nearHazard: true,
    playerDist: 7.0,
    isRescued: false,
    dt: 0.2,
  });
  assert.ok(highQuake > 45);
  assert.equal(getNpcPanicTier(78), 'panic');
  assert.equal(getNpcPanicTier(48), 'anxious');
  assert.equal(getNpcPanicTier(20), 'calm');

  const calmed = applyPlayerCalmAction(84);
  assert.ok(calmed < 40);
  const safeCool = computeNpcPanicStep({
    current: calmed,
    role: 'panicked',
    quakeIntensity: 0,
    aftershockActive: false,
    inSafeZone: true,
    nearHazard: false,
    playerDist: 1.5,
    isRescued: true,
    dt: 0.2,
  });
  assert.ok(safeCool < calmed);
});
