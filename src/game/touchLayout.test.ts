import test from 'node:test';
import assert from 'node:assert/strict';
import { computeJoystickVector, resolveTouchControlsMetrics } from './touchLayout';

test('small portrait phones (320px, 360px, 375px) select compact-portrait with >=44px targets and zero horizontal overlap', () => {
  for (const [w, h] of [
    [320, 568],
    [360, 640],
    [360, 740],
    [375, 667],
  ] as const) {
    const m = resolveTouchControlsMetrics(w, h);
    assert.equal(m.profile, 'compact-portrait', `Expected compact-portrait for ${w}x${h}`);
    assert.equal(m.isPortraitTouch, true);
    assert.equal(m.isCompactPortrait, true);
    assert.ok(m.buttonMinHeightPx >= 44, `Button height must be >= 44px for ${w}x${h}`);

    const totalHorizontal =
      m.joystickSizePx + m.actionClusterMaxWidthPx + m.deckSidePaddingPx * 2;
    assert.ok(
      totalHorizontal <= w - 12,
      `Joystick + action cluster (${totalHorizontal}px) must leave >=12px gap on ${w}px screen`,
    );
    assert.ok(
      m.statusBottomOffsetPx >= m.deckBottomOffsetPx + m.joystickSizePx + 8,
      'Status HUD must clear joystick top cleanly without overlap',
    );
  }
});

test('standard portrait phones (390x844, 412x915) select standard-portrait with comfortable thumb sizing', () => {
  const m = resolveTouchControlsMetrics(390, 844);
  assert.equal(m.profile, 'standard-portrait');
  assert.equal(m.isPortraitTouch, true);
  assert.equal(m.isCompactPortrait, false);
  assert.ok(m.joystickSizePx >= 100);
  assert.ok(m.buttonMinHeightPx >= 46);
  assert.ok(m.joystickSizePx + m.actionClusterMaxWidthPx + m.deckSidePaddingPx * 2 <= 390 - 12);
});

test('compact landscape phone viewport selects compact-landscape cleanly', () => {
  const m = resolveTouchControlsMetrics(667, 375);
  assert.equal(m.profile, 'compact-landscape');
  assert.equal(m.isCompactLandscape, true);
  assert.equal(m.isPortraitTouch, false);
  assert.equal(m.deckBottomOffsetPx, 10);
});

test('computeJoystickVector applies radial deadzone and clamps full deflection to unit length', () => {
  const tiny = computeJoystickVector(2, 1, 32, 0.1);
  assert.equal(tiny.moveX, 0);
  assert.equal(tiny.moveY, 0);
  assert.equal(tiny.magnitude, 0);

  const fullUp = computeJoystickVector(0, -100, 32, 0.1);
  assert.equal(fullUp.knobX, 0);
  assert.equal(fullUp.knobY, -32);
  assert.ok(Math.abs(fullUp.moveX) < 1e-6);
  assert.ok(Math.abs(fullUp.moveY - 1) < 1e-6);
  assert.ok(Math.abs(fullUp.magnitude - 1) < 1e-6);

  const diag = computeJoystickVector(50, 50, 32, 0.1);
  assert.ok(Math.hypot(diag.knobX, diag.knobY) <= 32.0001);
  assert.ok(Math.abs(diag.magnitude - 1) < 1e-6);
  assert.ok(diag.moveX > 0.7);
  assert.ok(diag.moveY < -0.7);
});
