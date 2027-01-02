import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeArrivalDecelFactor,
  computeAssemblySlotOffset,
  computeCrowdLateralWeave,
  computeCrowdReactionDelay,
  computeDynamicLocomotionPlan,
  stepNpcVisualMotion,
} from './npcCrowdMotion';

test('computeAssemblySlotOffset disperses crowd NPCs into distinct non-overlapping spots within bounds', () => {
  const slots = Array.from({ length: 12 }, (_, idx) =>
    computeAssemblySlotOffset(idx, 12, 1.4, 4.8, idx * 0.7),
  );
  for (const s of slots) {
    const r = Math.hypot(s.x, s.z);
    assert.ok(r >= 1.39 && r <= 4.81, `radius ${r} outside [1.4, 4.8]`);
    assert.ok(Number.isFinite(s.faceInwardYaw));
  }
  let minPairDist = Infinity;
  for (let i = 0; i < slots.length; i++) {
    for (let j = i + 1; j < slots.length; j++) {
      minPairDist = Math.min(minPairDist, Math.hypot(slots[i].x - slots[j].x, slots[i].z - slots[j].z));
    }
  }
  assert.ok(minPairDist >= 0.6, `expected dispersed slots, got min pair dist ${minPairDist}`);
});

test('computeCrowdReactionDelay produces varied bounded reaction times and shrinks under high urgency', () => {
  const delays = Array.from({ length: 10 }, (_, idx) => computeCrowdReactionDelay(idx, idx * 1.7 + 0.5, 0));
  const uniqueRounded = new Set(delays.map((d) => Math.round(d * 100)));
  assert.ok(uniqueRounded.size >= 5, 'crowd reaction delays should be staggered, not uniform');
  for (const d of delays) {
    assert.ok(d >= 0.06 && d <= 0.88, `delay ${d} out of expected range`);
  }
  const urgentDelay = computeCrowdReactionDelay(3, 5.6, 1);
  const calmDelay = computeCrowdReactionDelay(3, 5.6, 0);
  assert.ok(urgentDelay < calmDelay, 'higher urgency should shorten crowd reaction latency');
});

test('computeCrowdLateralWeave stays bounded and varies smoothly across time', () => {
  const a = computeCrowdLateralWeave(1.3, 0, 2.0, 0.2);
  const b = computeCrowdLateralWeave(1.3, 2.4, 2.0, 0.2);
  assert.ok(Math.abs(a) <= 2.4 && Math.abs(b) <= 2.4);
  assert.ok(Math.abs(a - b) > 0.05, 'lateral weave should drift organically over time');
});

test('computeArrivalDecelFactor eases smoothly from 1 to 0 approaching assembly spot', () => {
  assert.equal(computeArrivalDecelFactor(3.5, 2.4, 0.35), 1);
  assert.equal(computeArrivalDecelFactor(0.2, 2.4, 0.35), 0);
  const mid = computeArrivalDecelFactor(1.375, 2.4, 0.35);
  assert.ok(mid > 0.45 && mid < 0.55, `midpoint ease-out expected ~0.5, got ${mid}`);
});

test('stepNpcVisualMotion damps jitter, tracks turn rate, prevents moonwalking when blocked, and snaps on large warps', () => {
  const init = stepNpcVisualMotion(undefined, {
    rawX: 0,
    rawY: 0,
    rawZ: 0,
    rawYaw: 0,
    dt: 0.016,
    moved: true,
    actualMovedDist: 0.06,
    targetSpeed: 3.6,
    panicLevel: 75,
    isEvacuating: true,
    isInjured: false,
    inSafeZone: false,
  });
  assert.equal(init.isMoving, true);
  assert.ok(init.urgency > 0.5, 'evacuating panicked NPC should have high urgency');

  // Turn sharply right while running -> damped yaw & positive/non-zero turnRate
  const turn = stepNpcVisualMotion(init.state, {
    rawX: 0.06,
    rawY: 0,
    rawZ: 0.06,
    rawYaw: 0.85,
    dt: 0.032,
    moved: true,
    actualMovedDist: 0.11,
    targetSpeed: 3.6,
    panicLevel: 78,
    isEvacuating: true,
    isInjured: false,
    inSafeZone: false,
  });
  assert.ok(turn.turnRate > 0.4 && turn.turnRate <= 4.5, `expected positive turnRate, got ${turn.turnRate}`);
  assert.ok(turn.state.x > 0 && turn.state.x < 0.06, 'position should be smoothly damped');

  // Blocked against obstacle (actualMovedDist = 0) -> speed drops instead of full moonwalking
  let cur = turn.state;
  for (let i = 0; i < 20; i++) {
    cur = stepNpcVisualMotion(cur, {
      rawX: cur.x,
      rawY: 0,
      rawZ: cur.z,
      rawYaw: cur.yaw,
      dt: 0.033,
      moved: true,
      actualMovedDist: 0,
      targetSpeed: 3.6,
      panicLevel: 70,
      isEvacuating: true,
      isInjured: false,
      inSafeZone: false,
    }).state;
  }
  assert.ok(cur.speed < 0.7, `blocked NPC animation speed should damp down to avoid sliding, got ${cur.speed}`);

  // Large floor warp (>4.2m) snaps cleanly instead of streaking across walls
  const warped = stepNpcVisualMotion(cur, {
    rawX: 12,
    rawY: 4,
    rawZ: 10,
    rawYaw: 1.2,
    dt: 0.016,
    moved: true,
    actualMovedDist: 0.05,
    targetSpeed: 3.2,
    panicLevel: 60,
    isEvacuating: true,
    isInjured: false,
    inSafeZone: false,
  });
  assert.equal(warped.state.x, 12);
  assert.equal(warped.state.y, 4);
  assert.equal(warped.state.z, 10);
});

test('computeDynamicLocomotionPlan triggers responsive urgent run even while protecting head and banks into turns', () => {
  const plan = computeDynamicLocomotionPlan({
    currentLocomotion: 'idle',
    smoothedSpeed: 3.1,
    wantTrapped: false,
    isRisingFromFloor: false,
    isHoldingOn: false,
    isPushingDoor: false,
    isCrouching: false,
    isProtectingHead: true,
    stumbling: false,
    isInjured: false,
    urgency: 0.78,
    turnRate: 2.2,
    slopeGrade: 0.14,
    nowSec: 1.5,
  });
  assert.equal(plan.locomotion, 'run', 'urgent evacuating NPC at 3.1 m/s should run even while shielding head');
  assert.equal(plan.fadeSec, 0.14, 'breaking out of idle into urgent run should use snappy fade');
  assert.ok(plan.sprintLeanX < -0.1, `expected forward sprint lean, got ${plan.sprintLeanX}`);
  assert.ok(plan.bankRoll < -0.05, `expected inward turn bank roll, got ${plan.bankRoll}`);
  assert.ok(Math.abs(plan.franticHeadYaw) > 0.02, 'expected head lead/glance while turning & scattering');

  // Injured NPC still limps even under high urgency
  const injuredPlan = computeDynamicLocomotionPlan({
    currentLocomotion: 'walk',
    smoothedSpeed: 2.1,
    wantTrapped: false,
    isRisingFromFloor: false,
    isHoldingOn: false,
    isPushingDoor: false,
    isCrouching: false,
    isProtectingHead: false,
    stumbling: false,
    isInjured: true,
    urgency: 0.85,
    turnRate: 0,
    slopeGrade: 0,
    nowSec: 2.0,
  });
  assert.equal(injuredPlan.locomotion, 'limp');
});

test('stepNpcCompanion3D disperses rescued companions across Titik Kumpul slots in courtyard and reports movedDist', async () => {
  const { stepNpcCompanion3D } = await import('./earthquakeEngine');
  const courtyardZones = [
    { id: 'courtyard', floor: 'floor1' as const, minX: -24, maxX: 0, minZ: -12, maxZ: 12, y: 0 },
  ];
  const assembly = { x: -16, z: 0, radius: 4.0 };
  const npcA = {
    id: 'npc-a',
    name: 'Rina',
    floor: 'floor1' as const,
    x: -7,
    y: 0,
    z: 0,
    yaw: 0,
    status: 'following' as const,
    hp: 100,
    followSlotIndex: 0,
    isProtecting: false,
  };
  const npcB = {
    ...npcA,
    id: 'npc-b',
    name: 'Budi',
    followSlotIndex: 3,
    z: 1.5,
  };

  let movedA = 0;
  for (let i = 0; i < 180; i++) {
    const resA = stepNpcCompanion3D(npcA, -15, 0, 0, 0, false, false, 0.05, courtyardZones, [], [], assembly);
    stepNpcCompanion3D(npcB, -15, 0, 0, 0, false, false, 0.05, courtyardZones, [], [], assembly);
    movedA += resA.movedDist;
  }

  assert.ok(movedA > 4, `expected companion to move toward assembly slot, movedDist=${movedA}`);
  assert.ok(
    Math.hypot(npcA.x - assembly.x, npcA.z - assembly.z) <= assembly.radius + 0.5,
    'npcA should settle within assembly zone',
  );
  assert.ok(
    Math.hypot(npcB.x - assembly.x, npcB.z - assembly.z) <= assembly.radius + 0.5,
    'npcB should settle within assembly zone',
  );
  assert.ok(
    Math.hypot(npcA.x - npcB.x, npcA.z - npcB.z) >= 0.8,
    'companions should fan out to distinct spots instead of stacking on each other',
  );
});

