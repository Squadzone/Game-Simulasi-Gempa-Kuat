import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBuildingHazardMap,
  buildHouseHazardMap,
  buildTsunamiHazardMap,
  clipCameraRayToBoxes2D,
  countMissedHazardsFromStats,
  createPreviewHazardMap,
  evaluateCascadingExposure,
  getHazardMapSummary,
} from './cascadingHazards.ts';
import type { PuzzleFlags, RunStats } from './earthquakeEngine.ts';

const ALL_CLEARED_FLAGS: PuzzleFlags = {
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

test('clipCameraRayToBoxes2D returns 1 when unobstructed', () => {
  const t = clipCameraRayToBoxes2D(0, 0, 0, 5, [
    { minX: 10, maxX: 12, minZ: 1, maxZ: 4 },
  ]);
  assert.equal(t, 1);
});

test('clipCameraRayToBoxes2D pulls camera in front of wall occluder', () => {
  const t = clipCameraRayToBoxes2D(
    0,
    0,
    0,
    6,
    [{ minX: -2, maxX: 2, minZ: 3, maxZ: 3.4 }],
    0.25,
    0.2,
  );
  // Wall minZ padded = 2.8, ray length = 6 -> t ≈ 2.8/6 = 0.4667
  assert.ok(t > 0.4 && t < 0.52, `Expected fraction near 0.47, got ${t}`);
});

test('clipCameraRayToBoxes2D respects minFraction and skips box containing origin', () => {
  const inside = clipCameraRayToBoxes2D(
    0,
    0,
    0,
    5,
    [{ minX: -2, maxX: 2, minZ: -2, maxZ: 2 }],
    0.28,
    0.1,
  );
  assert.equal(inside, 1);

  const clamped = clipCameraRayToBoxes2D(
    0,
    0,
    0,
    4,
    [{ minX: -1, maxX: 1, minZ: 0.4, maxZ: 0.8 }],
    0.3,
    0.25,
  );
  assert.equal(clamped, 0.3);
});

test('evaluateCascadingExposure reduces smoke density when crouching', () => {
  const smokeZones = [{ id: 'stove', x: 0, z: 0, radius: 5, floor: 'floor3' as const, maxDensity: 1 }];
  const standing = evaluateCascadingExposure({
    playerX: 1,
    playerZ: 0,
    isCrouching: false,
    timeSec: 1.0,
    smokeZones,
    shortCircuits: [],
    activeFloor: 'floor3',
  });
  const crouching = evaluateCascadingExposure({
    playerX: 1,
    playerZ: 0,
    isCrouching: true,
    timeSec: 1.0,
    smokeZones,
    shortCircuits: [],
    activeFloor: 'floor3',
  });
  assert.ok(standing.smokeDensity > crouching.smokeDensity);
  assert.equal(standing.inSmoke, true);
  assert.equal(standing.flickerMultiplier, 1);
});

test('evaluateCascadingExposure filters by activeFloor and triggers short-circuit flicker', () => {
  const shortCircuits = [{ id: 'mcb', x: 0, z: 0, radius: 4, floor: 'floor2' as const }];
  const wrongFloor = evaluateCascadingExposure({
    playerX: 0,
    playerZ: 0,
    isCrouching: false,
    timeSec: 2.0,
    smokeZones: [],
    shortCircuits,
    activeFloor: 'floor4',
  });
  assert.equal(wrongFloor.nearShortCircuit, false);
  assert.equal(wrongFloor.shockRisk, 0);

  let sawFlickerDrop = false;
  for (let i = 0; i < 60; i++) {
    const sample = evaluateCascadingExposure({
      playerX: 0.5,
      playerZ: 0,
      isCrouching: false,
      timeSec: i * 0.05,
      smokeZones: [],
      shortCircuits,
      activeFloor: 'floor2',
    });
    assert.equal(sample.nearShortCircuit, true);
    if (sample.flickerMultiplier < 0.7) sawFlickerDrop = true;
  }
  assert.equal(sawFlickerDrop, true);
});

test('hazard map builders produce normalized pins and accurate summaries', () => {
  const buildingAll = buildBuildingHazardMap(ALL_CLEARED_FLAGS, false);
  assert.equal(buildingAll.length, 15);
  assert.equal(getHazardMapSummary(buildingAll).missed, 0);

  const student = buildBuildingHazardMap({ ...ALL_CLEARED_FLAGS, powerF5Off: false }, true);
  assert.equal(student.length, 5);
  assert.equal(getHazardMapSummary(student).missed, 1);

  const house = buildHouseHazardMap({
    magnitude: 8.2,
    gasClosed: true,
    mcbTripped: false,
    bagPicked: true,
    stoveFireOut: false,
    completed: true,
  });
  assert.ok(house.length >= 5);
  assert.ok(house.every((p) => p.normX >= 0 && p.normX <= 100 && p.normY >= 0 && p.normY <= 100));
  assert.ok(getHazardMapSummary(house).missed >= 2);

  const tsunami = buildTsunamiHazardMap({
    magnitude: 9.0,
    breakerCut: false,
    completed: true,
  });
  assert.ok(tsunami.length >= 3);
  assert.ok(tsunami.some((p) => p.id === 'ts_breaker' && !p.cleared));

  const preview = createPreviewHazardMap('normal');
  assert.equal(getHazardMapSummary(preview).missed, 2);
});

test('countMissedHazardsFromStats prefers hazardMap when present', () => {
  const mockStats: RunStats = {
    scenarioId: 'campaign',
    survivedTime: 100,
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
    npcsSaved: 6,
    npcsTotal: 6,
    hazardsCleared: 15,
    hazardsTotal: 15,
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
    hazardMap: createPreviewHazardMap('normal'),
  };
  assert.equal(countMissedHazardsFromStats(mockStats), 2);
  assert.equal(countMissedHazardsFromStats({ ...mockStats, hazardMap: undefined }), 0);
});
