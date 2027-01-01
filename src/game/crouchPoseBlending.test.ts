import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeSmoothCameraCrouchParams,
  computeUnderDeskQuakeBrace,
  createInitialPostureState,
  createSmoothCameraCrouchParams,
  createUnderDeskQuakeBrace,
  estimateCrouchedHeadClearanceY,
  sampleSegSmooth,
  stepPostureTransitionState,
} from './crouchPoseBlending';

test('sampleSegSmooth hits all 5 biomechanical knots and stays strictly monotonic with no overshoot', () => {
  const knots: [number, number][] = [
    [0.0, 0.94],
    [0.28, 0.76],
    [0.55, 0.56],
    [0.78, 0.44],
    [1.0, 0.385],
  ];
  for (const [t, expected] of knots) {
    assert.ok(
      Math.abs(sampleSegSmooth(t, 0.94, 0.76, 0.56, 0.44, 0.385) - expected) < 1e-6,
      `knot at t=${t} should match ${expected}`,
    );
  }

  let prev = sampleSegSmooth(0, 0.94, 0.76, 0.56, 0.44, 0.385);
  let maxStep = 0;
  for (let i = 1; i <= 200; i++) {
    const t = i / 200;
    const cur = sampleSegSmooth(t, 0.94, 0.76, 0.56, 0.44, 0.385);
    assert.ok(cur <= prev + 1e-9, `hip curve should be non-increasing at t=${t}`);
    assert.ok(cur >= 0.385 - 1e-9 && cur <= 0.94 + 1e-9, `no overshoot at t=${t}`);
    maxStep = Math.max(maxStep, Math.abs(cur - prev));
    prev = cur;
  }
  assert.ok(maxStep < 0.01, `curve should have bounded smooth slope (maxStep=${maxStep})`);
});

test('standing <-> crouch <-> crawl <-> cover-hold <-> protect-head transitions have zero single-frame jumps', () => {
  const state = createInitialPostureState();
  const dt = 1 / 60;

  const baseInput = {
    dt,
    wantCrouch: false,
    wantCoverHold: false,
    wantProtect: false,
    wantPush: false,
    wantTrapped: false,
    isRisingFromFloor: false,
    isMoving: false,
    smoothedSpeed: 0,
    shakeIntensity: 0.75,
    trappedHipY: 0.34,
    riseHipY: 0.94,
    actionHipY: 0.92,
    poseTrappedWeight: 0,
    posePushWeight: 0,
  };

  const phases: Array<{ label: string; frames: number; patch: Partial<typeof baseInput> }> = [
    { label: 'drop to crouch', frames: 50, patch: { wantCrouch: true } },
    { label: 'crawl under desk', frames: 45, patch: { wantCrouch: true, isMoving: true, smoothedSpeed: 1.9 } },
    { label: 'cover hold under desk', frames: 45, patch: { wantCrouch: true, wantCoverHold: true, isMoving: false, smoothedSpeed: 0 } },
    { label: 'release cover hold to crawl', frames: 35, patch: { wantCrouch: true, wantCoverHold: false, isMoving: true, smoothedSpeed: 1.8 } },
    { label: 'turtle protect while crouched', frames: 40, patch: { wantCrouch: true, wantProtect: true, isMoving: false, smoothedSpeed: 0 } },
    { label: 'stand up while protecting head (walking)', frames: 55, patch: { wantCrouch: false, wantProtect: true, isMoving: true, smoothedSpeed: 2.3 } },
    { label: 'stop moving in protective squat', frames: 40, patch: { wantCrouch: false, wantProtect: true, isMoving: false, smoothedSpeed: 0 } },
    { label: 'return to standing', frames: 55, patch: { wantCrouch: false, wantProtect: false, isMoving: false, smoothedSpeed: 0 } },
  ];

  for (const phase of phases) {
    for (let f = 0; f < phase.frames; f++) {
      const prevCrouch = state.crouchWeight;
      const prevCover = state.coverHoldWeight;
      const prevProtect = state.protectWeight;
      const prevCrawl = state.crawlGaitBlend;
      const prevHip = state.currentHipY;

      stepPostureTransitionState(state, { ...baseInput, ...phase.patch });

      assert.ok(
        Math.abs(state.crouchWeight - prevCrouch) < 0.16,
        `crouchWeight jumped in "${phase.label}" frame ${f}`,
      );
      assert.ok(
        Math.abs(state.coverHoldWeight - prevCover) < 0.18,
        `coverHoldWeight jumped in "${phase.label}" frame ${f}`,
      );
      assert.ok(
        Math.abs(state.protectWeight - prevProtect) < 0.18,
        `protectWeight jumped in "${phase.label}" frame ${f}`,
      );
      assert.ok(
        Math.abs(state.crawlGaitBlend - prevCrawl) < 0.18,
        `crawlGaitBlend jumped in "${phase.label}" frame ${f}`,
      );
      assert.ok(
        Math.abs(state.currentHipY - prevHip) < 0.085,
        `currentHipY jumped (${Math.abs(state.currentHipY - prevHip).toFixed(4)}) in "${phase.label}" frame ${f}`,
      );
    }
  }

  // Should return cleanly close to standing hip height 0.94m
  assert.ok(state.currentHipY > 0.91 && state.currentHipY <= 0.945, `final hipY=${state.currentHipY}`);
  assert.equal(state.crawlGaitBlend, 0);
});

test('under-desk quake bracing scales with intensity, stabilizes on cover-hold, and preserves 0.74m desk clearance', () => {
  const braceOpen = createUnderDeskQuakeBrace();
  const braceHold = createUnderDeskQuakeBrace();
  const braceCalm = createUnderDeskQuakeBrace();

  computeUnderDeskQuakeBrace(2.3, 0, 1, 0, 0, braceCalm);
  assert.equal(braceCalm.pelvisRoll, 0);
  assert.equal(braceCalm.hipDrop, 0);

  let peakOpenRoll = 0;
  let peakHoldRoll = 0;
  let maxHeadY = 0;

  for (let i = 0; i < 120; i++) {
    const t = i * 0.05;
    computeUnderDeskQuakeBrace(t, 0.95, 1, 0, 0, braceOpen);
    computeUnderDeskQuakeBrace(t, 0.95, 1, 1, 0, braceHold);

    peakOpenRoll = Math.max(peakOpenRoll, Math.abs(braceOpen.pelvisRoll));
    peakHoldRoll = Math.max(peakHoldRoll, Math.abs(braceHold.pelvisRoll));

    // Head tuck must stay <= 0 (never lift head upward into tabletop!)
    assert.ok(braceOpen.headPitch <= 0, 'headPitch must tuck downward during quake');
    assert.ok(braceHold.headPitch <= 0, 'headPitch must tuck downward during cover hold');

    const crawlHeadY = estimateCrouchedHeadClearanceY(0.385 - braceOpen.hipDrop, -1.56, braceOpen.headPitch);
    const holdHeadY = estimateCrouchedHeadClearanceY(0.32 - braceHold.hipDrop, -1.54, braceHold.headPitch);
    maxHeadY = Math.max(maxHeadY, crawlHeadY, holdHeadY);
  }

  assert.ok(peakOpenRoll > 0.02, 'crawling under desk during strong quake should exhibit bracing sway');
  assert.ok(
    peakHoldRoll < peakOpenRoll * 0.55,
    `gripping desk leg should stabilize roll (${peakHoldRoll.toFixed(4)} vs ${peakOpenRoll.toFixed(4)})`,
  );
  assert.ok(maxHeadY < 0.66, `peak crouched head height (${maxHeadY.toFixed(3)}m) must stay well under 0.74m desk`);
});

test('smooth 3P camera crouch framing glides continuously for both desktop and portrait', () => {
  const out = createSmoothCameraCrouchParams();
  for (const isPortrait of [false, true]) {
    computeSmoothCameraCrouchParams(0, 0, isPortrait, 1, out);
    let prevShoulder = out.shoulderYOffset;
    let prevDist = out.baseDist;
    for (let i = 1; i <= 60; i++) {
      const c = i / 60;
      const cv = Math.max(0, (c - 0.5) * 2);
      computeSmoothCameraCrouchParams(c, cv, isPortrait, 1, out);
      assert.ok(Math.abs(out.shoulderYOffset - prevShoulder) < 0.035);
      assert.ok(Math.abs(out.baseDist - prevDist) < 0.05);
      prevShoulder = out.shoulderYOffset;
      prevDist = out.baseDist;
    }
    assert.ok(out.shoulderYOffset < 0.7 && out.shoulderYOffset > 0.58);
  }
});
