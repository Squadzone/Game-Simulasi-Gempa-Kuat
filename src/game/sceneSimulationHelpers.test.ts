import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceAftershockPreTremorState,
  computeScreenProjectionCoords,
  computeVisualHudPostEffects,
  resolveBuildingFloorShortLabel,
  resolveLowObstacleAxisSlide,
  resolveShelterDeskCollision,
  stepMedkitHoldAudioState,
} from './sceneSimulationHelpers';
import { getActionPoseForNodeType, getNpcVoiceProfile } from './sceneTypes';

test('resolveShelterDeskCollision blocks standing approach but slides along unblocked axis', () => {
  const shelters = [
    { id: 'desk-1', minX: 1, maxX: 3, minZ: 1, maxZ: 2, topY: 0.74, baseY: 0 },
  ];

  // Diagonal move approaching south edge while sliding X along desk edge
  const res = resolveShelterDeskCollision({
    playerX: 1.5,
    playerZ: 0.5,
    nextX: 1.9,
    nextZ: 1.1,
    shelters,
    playerRadius: 0.3,
    padRatio: 0.8,
  });
  assert.equal(res.x, 1.9);
  assert.equal(res.z, 0.5);

  // Player already inside shelter zone moves freely
  const insideRes = resolveShelterDeskCollision({
    playerX: 2.0,
    playerZ: 1.5,
    nextX: 2.1,
    nextZ: 1.6,
    shelters,
    playerRadius: 0.3,
    padRatio: 0.72,
  });
  assert.deepEqual(insideRes, { x: 2.1, z: 1.6 });
});

test('resolveLowObstacleAxisSlide allows sliding parallel to low clearance obstacle', () => {
  const zone = { id: 'low', minX: -1, maxX: 1, minZ: 4, maxZ: 7 };
  const slide = resolveLowObstacleAxisSlide({
    playerX: -0.2,
    playerZ: 3.8,
    nextX: 0.1,
    nextZ: 4.15,
    zone,
  });
  assert.deepEqual(slide, { x: 0.1, z: 3.8 });
});

test('stepMedkitHoldAudioState fires steps 0 and 1 once per hold and resets below 0.14', () => {
  const played = new Set<string>();
  const events: Array<{ step: 0 | 1; pan: number }> = [];
  const playStep = (step: 0 | 1, pan: number) => events.push({ step, pan });

  stepMedkitHoldAudioState({ progress: 0.2, nodeId: 'med-1', playedSteps: played, pan: -0.3, playStep });
  assert.equal(events.length, 0);

  stepMedkitHoldAudioState({ progress: 0.3, nodeId: 'med-1', playedSteps: played, pan: -0.3, playStep });
  stepMedkitHoldAudioState({ progress: 0.5, nodeId: 'med-1', playedSteps: played, pan: -0.3, playStep });
  stepMedkitHoldAudioState({ progress: 0.75, nodeId: 'med-1', playedSteps: played, pan: 0.2, playStep });
  stepMedkitHoldAudioState({ progress: 0.9, nodeId: 'med-1', playedSteps: played, pan: 0.2, playStep });
  assert.deepEqual(events, [
    { step: 0, pan: -0.3 },
    { step: 1, pan: 0.2 },
  ]);

  stepMedkitHoldAudioState({ progress: 0.05, nodeId: 'med-1', playedSteps: played, pan: 0, playStep });
  stepMedkitHoldAudioState({ progress: 0.35, nodeId: 'med-1', playedSteps: played, pan: 0, playStep });
  assert.equal(events.length, 3);
});

test('computeScreenProjectionCoords handles front clamping and behind-camera flip', () => {
  const front = computeScreenProjectionCoords({
    ndcX: 0,
    ndcY: 0,
    ndcZ: 0.4,
    flipBehindX: true,
  });
  assert.equal(front.inFront, true);
  assert.equal(front.onScreen, true);
  assert.ok(Math.abs(front.x - 0.5) < 1e-6);
  assert.ok(Math.abs(front.y - 0.5) < 1e-6);

  const behind = computeScreenProjectionCoords({
    ndcX: 0.8,
    ndcY: 0.5,
    ndcZ: 1.2,
    flipBehindX: true,
    behindY: 0.82,
  });
  assert.equal(behind.inFront, false);
  assert.equal(behind.onScreen, false);
  assert.ok(Math.abs(behind.x - 0.1) < 1e-6);
  assert.equal(behind.y, 0.82);
});

test('advanceAftershockPreTremorState gates onset and periodic pulses cleanly', () => {
  const cadence = (s: number) => (s <= 1.5 ? 0.35 : 0.7);
  const s1 = advanceAftershockPreTremorState({
    isPlayingActive: true,
    warningActive: true,
    warningSecondsLeft: 3.0,
    wasActive: false,
    cooldownSec: 0,
    dt: 0.016,
    computeCadenceSec: cadence,
  });
  assert.equal(s1.cueKind, 'onset');
  assert.equal(s1.wasActive, true);
  assert.equal(s1.cooldownSec, 0.7);

  const s2 = advanceAftershockPreTremorState({
    isPlayingActive: true,
    warningActive: true,
    warningSecondsLeft: 2.5,
    wasActive: s1.wasActive,
    cooldownSec: s1.cooldownSec,
    dt: 0.5,
    computeCadenceSec: cadence,
  });
  assert.equal(s2.cueKind, null);

  const s3 = advanceAftershockPreTremorState({
    isPlayingActive: true,
    warningActive: true,
    warningSecondsLeft: 1.2,
    wasActive: s2.wasActive,
    cooldownSec: s2.cooldownSec,
    dt: 0.25,
    computeCadenceSec: cadence,
  });
  assert.equal(s3.cueKind, 'pulse');
  assert.equal(s3.cooldownSec, 0.35);

  const reset = advanceAftershockPreTremorState({
    isPlayingActive: false,
    warningActive: true,
    warningSecondsLeft: 1.0,
    wasActive: true,
    cooldownSec: 0.2,
    dt: 0.016,
    computeCadenceSec: cadence,
  });
  assert.deepEqual(reset, { wasActive: false, cooldownSec: 0, cueKind: null });
});

test('computeVisualHudPostEffects & helpers stay bounded and consistent', () => {
  const fx = computeVisualHudPostEffects({
    health: 20,
    damageFlash: 0.8,
    electricFlash: 0.9,
    totalTime: 1.2,
    effectiveMagnitude: 8.5,
    effectiveIntensity: 0.95,
  });
  assert.ok(fx.vignetteOpacity > 0.5 && fx.vignetteOpacity <= 0.84);
  assert.ok(fx.chromaticIntensity > 0.8 && fx.chromaticIntensity <= 1.0);

  assert.equal(resolveBuildingFloorShortLabel('floor5'), 'Lt. 5');
  assert.equal(resolveBuildingFloorShortLabel('floor1'), 'Lt. 1');
  assert.equal(getActionPoseForNodeType('medkit'), 'use_medkit');
  assert.equal(getActionPoseForNodeType('door_breach'), 'push_door');
  assert.equal(getNpcVoiceProfile('npc-2', true).gender, 'child');
  assert.equal(getNpcVoiceProfile('npc-7', false).gender, 'female');
});
