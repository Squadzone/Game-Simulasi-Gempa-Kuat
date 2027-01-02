import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CAMERA_FLOOR_BEZIER,
  CAMERA_PERSPECTIVE_BEZIER,
  createCameraTransitionState,
  evaluateBezierPreset,
  evaluateCubicBezier,
  getTsunamiShelterFloorKey,
  snapCameraTransition,
  stepCameraTransition,
} from './cameraTransition';

test('evaluateCubicBezier honors endpoints, linearity, and monotonic easing presets', () => {
  assert.equal(evaluateCubicBezier(0.42, 0, 0.18, 1, 0), 0);
  assert.equal(evaluateCubicBezier(0.42, 0, 0.18, 1, 1), 1);
  assert.ok(Math.abs(evaluateCubicBezier(0.5, 0.5, 0.5, 0.5, 0.37) - 0.37) < 1e-6);

  // Verify strict monotonicity & smooth acceleration/deceleration on both presets
  for (const preset of [CAMERA_PERSPECTIVE_BEZIER, CAMERA_FLOOR_BEZIER]) {
    let prev = -1;
    for (let i = 0; i <= 40; i++) {
      const t = i / 40;
      const v = evaluateBezierPreset(preset, t);
      assert.ok(Number.isFinite(v));
      assert.ok(v >= 0 && v <= 1, `out of range ${v} at t=${t}`);
      assert.ok(v >= prev - 1e-6, `non-monotonic at t=${t}: ${prev} -> ${v}`);
      prev = v;
    }
  }

  // Ease-in-out perspective curve should be slower than linear at very start and settle gently near end
  const pEarly = evaluateBezierPreset(CAMERA_PERSPECTIVE_BEZIER, 0.1);
  const pMid = evaluateBezierPreset(CAMERA_PERSPECTIVE_BEZIER, 0.5);
  const pLate = evaluateBezierPreset(CAMERA_PERSPECTIVE_BEZIER, 0.9);
  assert.ok(pEarly < 0.1);
  assert.ok(pMid > 0.5);
  assert.ok(pLate > 0.9);
});

test('stepCameraTransition eases 1P <-> 3P smoothly and handles mid-flight reversals without snapping', () => {
  const st = createCameraTransitionState('third', 12.8, 'floor5');
  assert.equal(st.perspectiveBlend, 1);

  // Switch to first-person
  stepCameraTransition(st, { mode: 'first', targetElevationY: 12.8, floorKey: 'floor5', dt: 0.016 });
  assert.equal(st.isPerspectiveTransitioning, true);
  assert.ok(st.perspectiveBlend > 0.95 && st.perspectiveBlend <= 1);

  // Advance roughly halfway
  for (let i = 0; i < 12; i++) {
    stepCameraTransition(st, { mode: 'first', targetElevationY: 12.8, floorKey: 'floor5', dt: 0.016 });
  }
  const midBlend = st.perspectiveBlend;
  assert.ok(midBlend > 0.1 && midBlend < 0.85, `expected mid blend, got ${midBlend}`);

  // Interrupt mid-flight back to third-person: must resume from midBlend (no jump!)
  stepCameraTransition(st, { mode: 'third', targetElevationY: 12.8, floorKey: 'floor5', dt: 0.016 });
  assert.ok(
    Math.abs(st.perspectiveBlend - midBlend) < 0.06,
    `reversal jumped from ${midBlend} to ${st.perspectiveBlend}`,
  );

  // Finish transition
  for (let i = 0; i < 40; i++) {
    stepCameraTransition(st, { mode: 'third', targetElevationY: 12.8, floorKey: 'floor5', dt: 0.02 });
  }
  assert.equal(st.perspectiveBlend, 1);
  assert.equal(st.isPerspectiveTransitioning, false);
});

test('stepCameraTransition softens simultaneous floor changes and perspective switches with cubic-bezier', () => {
  const st = createCameraTransitionState('third', 12.8, 'floor5');
  stepCameraTransition(st, {
    mode: 'first',
    targetElevationY: 9.6,
    floorKey: 'floor4',
    dt: 0.016,
  });

  assert.equal(st.floorTransitionActive, true);
  assert.equal(st.isPerspectiveTransitioning, true);
  assert.ok(st.perspectiveDurationSec > 0.48, 'combined floor + perspective transition should lengthen slightly');
  assert.ok(st.cameraElevationY < 12.8 && st.cameraElevationY > 9.6);
  assert.ok(st.floorTransitionArcY >= 0);

  let prevY = st.cameraElevationY;
  let sawArc = false;
  for (let i = 0; i < 60; i++) {
    stepCameraTransition(st, {
      mode: 'first',
      targetElevationY: 9.6,
      floorKey: 'floor4',
      dt: 0.016,
    });
    assert.ok(st.cameraElevationY <= prevY + 1e-6);
    prevY = st.cameraElevationY;
    if (st.floorTransitionArcY > 0.01) sawArc = true;
  }
  assert.equal(sawArc, true, 'expected subtle vertical lift arc during simultaneous floor + perspective switch');
  assert.equal(st.floorTransitionActive, false);
  assert.equal(st.isPerspectiveTransitioning, false);
  assert.equal(st.cameraElevationY, 9.6);
  assert.equal(st.perspectiveBlend, 0);
  assert.equal(st.floorTransitionArcY, 0);

  // Snap resets both channels immediately
  snapCameraTransition(st, 'third', 3.2, 'floor2');
  assert.equal(st.perspectiveBlend, 1);
  assert.equal(st.cameraElevationY, 3.2);
  assert.equal(st.floorTransitionActive, false);
  assert.equal(st.isPerspectiveTransitioning, false);
});

test('getTsunamiShelterFloorKey maps TES elevations cleanly across all 5 vertical levels', () => {
  assert.equal(getTsunamiShelterFloorKey(false, 12.0), 0);
  assert.equal(getTsunamiShelterFloorKey(true, 1.5), 0);
  assert.equal(getTsunamiShelterFloorKey(true, 3.1), 1);
  assert.equal(getTsunamiShelterFloorKey(true, 7.45), 2);
  assert.equal(getTsunamiShelterFloorKey(true, 12.0), 3);
  assert.equal(getTsunamiShelterFloorKey(true, 16.5), 4);
  assert.equal(getTsunamiShelterFloorKey(true, 21.0), 5);
});
