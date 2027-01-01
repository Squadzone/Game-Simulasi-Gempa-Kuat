import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { computeActionPose, computeJumpArcPose, type ActionPose } from './actionPoses';

const ALL_POSES: ActionPose[] = [
  'push_door',
  'turn_valve',
  'flip_switch',
  'pull_lever',
  'turn_knob',
  'spray_apar',
  'help_npc',
  'use_medkit',
  'pickup_low',
];

function isFiniteEuler(v: { x: number; y: number; z: number }): boolean {
  return Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z);
}

describe('computeActionPose', () => {
  it('produces finite, anatomically bounded poses across all 9 actions and phases', () => {
    for (const pose of ALL_POSES) {
      for (const p of [0, 0.25, 0.5, 0.75, 1]) {
        const out = computeActionPose({ pose, breachPulse: p * 2.5, progress: p });
        assert.ok(Number.isFinite(out.hipY) && out.hipY > 0.3 && out.hipY < 1.1, `${pose} hipY=${out.hipY}`);
        assert.ok(Number.isFinite(out.pelvisPitch) && out.pelvisPitch >= -0.6 && out.pelvisPitch <= 0.2, `${pose} pelvisPitch`);
        assert.ok(isFiniteEuler(out.spine) && isFiniteEuler(out.chest));
        assert.ok(isFiniteEuler(out.neck) && isFiniteEuler(out.head));
        assert.ok(isFiniteEuler(out.leftShoulder) && isFiniteEuler(out.rightShoulder));
        assert.ok(isFiniteEuler(out.leftHip) && isFiniteEuler(out.rightHip));
        // Elbows bend strictly forward/upward (>= 0.10, never hyperextended straight or inverted)
        assert.ok(out.leftElbow >= 0.1 && out.leftElbow <= 2.3, `${pose} leftElbow=${out.leftElbow}`);
        assert.ok(out.rightElbow >= 0.1 && out.rightElbow <= 2.3, `${pose} rightElbow=${out.rightElbow}`);
        // Knees bend strictly backward (<= 0)
        assert.ok(out.leftKnee <= 0 && out.leftKnee >= -2.2, `${pose} leftKnee=${out.leftKnee}`);
        assert.ok(out.rightKnee <= 0 && out.rightKnee >= -2.2, `${pose} rightKnee=${out.rightKnee}`);
      }
    }
  });

  it('keeps spine neutral on push_door and pickup_low instead of rounding heavily', () => {
    const pushPeak = computeActionPose({ pose: 'push_door', breachPulse: 0.59 });
    assert.ok(pushPeak.spine.x > -0.2, `push_door spine rounded too much: ${pushPeak.spine.x}`);
    assert.ok(pushPeak.pelvisPitch < -0.18, 'push_door should lean forward from hips');
    assert.ok(pushPeak.leftElbow >= 0.24 && pushPeak.rightElbow >= 0.24, 'elbows should remain softly bent');
    const worldArmPitch =
      pushPeak.pelvisPitch + pushPeak.spine.x + pushPeak.chest.x + pushPeak.leftShoulder.x;
    assert.ok(
      worldArmPitch >= 1.38 && worldArmPitch <= 1.72,
      `push_door arms must push horizontally at chest height, got ${worldArmPitch.toFixed(2)} rad`,
    );

    const pickLow = computeActionPose({ pose: 'pickup_low', breachPulse: 0, progress: 0 });
    const pickHigh = computeActionPose({ pose: 'pickup_low', breachPulse: 0, progress: 1 });
    assert.ok(pickLow.spine.x > -0.2, 'pickup_low should keep flat neutral spine');
    assert.ok(pickLow.pelvisPitch < pickHigh.pelvisPitch, 'pickup_low hinges deeper at bottom');
    assert.ok(pickLow.hipY < pickHigh.hipY, 'pickup_low rises via legs');
    // Neck negative = looking DOWN toward floor object
    assert.ok(pickLow.neck.x < 0 && pickLow.head.x < 0, 'pickup_low must look down at floor object');
  });

  it('uses horizontal Z sweep with zero axial Ry twist on forward-aiming poses', () => {
    const valve = computeActionPose({ pose: 'turn_valve', breachPulse: 0.15 });
    assert.equal(valve.leftShoulder.y, 0);
    assert.equal(valve.rightShoulder.y, 0);

    const sprayL = computeActionPose({ pose: 'spray_apar', breachPulse: -0.26 });
    const sprayR = computeActionPose({ pose: 'spray_apar', breachPulse: 0.26 });
    assert.equal(sprayL.leftShoulder.y, 0);
    assert.equal(sprayR.leftShoulder.y, 0);
    assert.ok(Math.abs(sprayR.leftShoulder.z - sprayL.leftShoulder.z) > 0.25, 'spray_apar nozzle sweeps horizontally');
    assert.ok(Math.abs(sprayR.chest.y - sprayL.chest.y) > 0.15, 'spray_apar core drives sweep');
    // Head counter-rotates to track base of fire
    assert.ok(Math.sign(sprayR.neck.y - sprayL.neck.y) !== Math.sign(sprayR.chest.y - sprayL.chest.y));
  });

  it('uses arc-flash angled stance and crisp downward snap for flip_switch and pull_lever', () => {
    const swReach = computeActionPose({ pose: 'flip_switch', breachPulse: 0, progress: 0.4 });
    const swSnap = computeActionPose({ pose: 'flip_switch', breachPulse: 0, progress: 0.85 });
    assert.ok(Math.abs(swReach.pelvisYaw) >= 0.2, 'flip_switch should angle off-center');
    assert.ok(swSnap.rightShoulder.x < swReach.rightShoulder.x - 0.3, 'flip_switch snaps decisively downward');

    const lvTop = computeActionPose({ pose: 'pull_lever', breachPulse: 0, progress: 0.3 });
    const lvBot = computeActionPose({ pose: 'pull_lever', breachPulse: 0, progress: 0.9 });
    assert.ok(lvBot.rightShoulder.x < lvTop.rightShoulder.x - 0.7, 'pull_lever pulls decisively downward');
    assert.ok(lvBot.rightElbow > lvTop.rightElbow + 0.8, 'pull_lever bends elbow back beside ribs');
    assert.ok(lvBot.hipY < lvTop.hipY, 'pull_lever drops hips with bodyweight');
  });

  it('looks down accurately on turn_knob and help_npc without awkward arm waving', () => {
    const knob = computeActionPose({ pose: 'turn_knob', breachPulse: 0, progress: 0.6 });
    assert.ok(knob.neck.x < 0 && knob.head.x < 0, 'turn_knob must look down at stove knob');

    const helpA = computeActionPose({ pose: 'help_npc', breachPulse: 0.1 });
    const helpB = computeActionPose({ pose: 'help_npc', breachPulse: 0.5 });
    assert.ok(helpA.neck.x < 0 && helpA.head.x < 0, 'help_npc must look down at injured survivor');
    assert.ok(Math.abs(helpA.rightShoulder.z - helpB.rightShoulder.z) < 0.05, 'help_npc hand must not wave wildly');
    assert.ok(helpA.hipY <= 0.56, 'help_npc should crouch/half-kneel low beside survivor');
  });

  it('phases use_medkit and help_npc smoothly from lower -> steady action -> rise', () => {
    const medStart = computeActionPose({ pose: 'use_medkit', breachPulse: 0, progress: 0 });
    const medMidA = computeActionPose({ pose: 'use_medkit', breachPulse: 0.3, progress: 0.34 });
    const medMidB = computeActionPose({ pose: 'use_medkit', breachPulse: 0.5, progress: 0.48 });
    const medEnd = computeActionPose({ pose: 'use_medkit', breachPulse: 0, progress: 1 });
    assert.ok(medMidA.hipY < medStart.hipY - 0.2, 'use_medkit lowers smoothly to kneel');
    assert.ok(medMidA.hipY < medEnd.hipY - 0.2, 'use_medkit rises smoothly after sealing bandage');
    assert.ok(Math.abs(medMidB.rightElbow - medMidA.rightElbow) > 0.1, 'use_medkit executes responsive bandage wrap motion');
    assert.ok(medMidA.neck.x < 0 && medMidA.head.x < 0, 'use_medkit looks down at kit/wound');
    assert.equal(medMidA.leftShoulder.y, 0);
    assert.equal(medMidA.rightShoulder.y, 0);

    const helpStart = computeActionPose({ pose: 'help_npc', breachPulse: 0, progress: 0 });
    const helpMid = computeActionPose({ pose: 'help_npc', breachPulse: 0, progress: 0.5 });
    const helpCalm = computeActionPose({ pose: 'help_npc', breachPulse: 0.4, progress: 0.58 });
    const helpEnd = computeActionPose({ pose: 'help_npc', breachPulse: 0, progress: 1 });
    assert.ok(helpMid.hipY < helpStart.hipY - 0.2, 'help_npc lowers beside survivor');
    assert.ok(helpMid.hipY < helpEnd.hipY - 0.2, 'help_npc lifts smoothly when assisting survivor up');
    assert.ok(
      Math.abs(helpCalm.rightShoulder.x - helpMid.rightShoulder.x) > 0.015,
      'help_npc delivers gentle reassurance shoulder pat',
    );

    // 3-stage use_medkit: latch open -> dual wrap -> firm seal press -> rise
    const medOpen = computeActionPose({ pose: 'use_medkit', breachPulse: 0.1, progress: 0.12 });
    const medSeal = computeActionPose({ pose: 'use_medkit', breachPulse: 0.4, progress: 0.74 });
    assert.ok(medSeal.hipY < medEnd.hipY - 0.15, 'use_medkit remains grounded during seal press');
    assert.ok(
      medOpen.leftElbow !== medSeal.leftElbow || medOpen.rightElbow !== medSeal.rightElbow,
      'use_medkit distinguishes latch open vs wrap seal press',
    );
  });
});

describe('computeJumpArcPose', () => {
  it('stays finite and within anatomical joint limits across full jump arc and landing recovery', () => {
    for (const jumpPhase of [0, 0.25, 0.5, 0.75, 1]) {
      for (const landingRecovery of [0, 0.5, 1]) {
        const out = computeJumpArcPose({ jumpPhase, landingRecovery });
        assert.ok(Number.isFinite(out.spinePitch) && Number.isFinite(out.chestPitch));
        assert.ok(Number.isFinite(out.neckPitch) && Number.isFinite(out.headPitch));
        assert.ok(isFiniteEuler(out.leftShoulder) && isFiniteEuler(out.rightShoulder));
        assert.ok(out.leftElbow >= 0.1 && out.leftElbow <= 2.3);
        assert.ok(out.rightElbow >= 0.1 && out.rightElbow <= 2.3);
        assert.ok(out.leftKneeX <= 0 && out.leftKneeX >= -2.2);
        assert.ok(out.rightKneeX <= 0 && out.rightKneeX >= -2.2);
        assert.ok(out.landingKneeX <= 0 && out.landingKneeX >= -2.2);
        assert.ok(Number.isFinite(out.landingWeight) && out.landingWeight >= 0);
        assert.ok(Number.isFinite(out.landingHipDrop) && out.landingHipDrop >= 0);
      }
    }
  });

  it('tucks knees higher at apex hurdle than at takeoff or landing brace', () => {
    const takeoff = computeJumpArcPose({ jumpPhase: 0, landingRecovery: 0 });
    const apex = computeJumpArcPose({ jumpPhase: 0.5, landingRecovery: 0 });
    const landBrace = computeJumpArcPose({ jumpPhase: 1, landingRecovery: 0 });

    assert.ok(apex.leftKneeX < takeoff.leftKneeX, 'apex left knee must tuck tighter than takeoff');
    assert.ok(apex.leftKneeX < landBrace.leftKneeX, 'apex left knee must tuck tighter than landing brace');
    assert.ok(apex.rightKneeX < takeoff.rightKneeX, 'apex right knee must tuck tighter than takeoff');
    assert.ok(apex.rightKneeX < landBrace.rightKneeX, 'apex right knee must tuck tighter than landing brace');
    // Toes pointed on takeoff transitioning to dorsiflexed brace on landing
    assert.ok(takeoff.leftAnkle < 0 && landBrace.leftAnkle > 0);
  });

  it('applies cushioned landing squat only during mid recovery and returns to zero at edges', () => {
    const idle = computeJumpArcPose({ jumpPhase: 0, landingRecovery: 0 });
    const peak = computeJumpArcPose({ jumpPhase: 0, landingRecovery: 0.5 });
    const done = computeJumpArcPose({ jumpPhase: 0, landingRecovery: 1 });

    assert.equal(idle.landingWeight, 0);
    assert.equal(idle.landingHipDrop, 0);
    assert.ok(peak.landingWeight > 0.5 && peak.landingHipDrop > 0.08);
    assert.ok(done.landingWeight < 0.001 && done.landingHipDrop < 0.001);
  });
});

