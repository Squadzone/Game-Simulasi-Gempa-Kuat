import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeDebrisDustProfile,
  computeLayeredCameraShake,
} from './shakeAndDust.ts';

test('computeLayeredCameraShake returns zero at calm state and scales with magnitude and trauma', () => {
  const calm = computeLayeredCameraShake(2.5, 0, 0, 7.5, 1);
  assert.equal(calm.offsetX, 0);
  assert.equal(calm.offsetY, 0);
  assert.equal(calm.rotZ, 0);
  assert.equal(calm.fovDelta, 0);
  assert.equal(calm.peakSurge, 0);

  const mild = computeLayeredCameraShake(1.3, 0.35, 0.1, 6.0, 1);
  const strong = computeLayeredCameraShake(1.3, 0.9, 0.7, 9.0, 1);
  assert.equal(mild.peakSurge, 0);
  assert.ok(strong.peakSurge > 0.5 && strong.peakSurge <= 1);
  assert.ok(strong.fovDelta > mild.fovDelta * 2);

  // Compare peak combined displacement & roll across a 1-second wave window
  let mildPeak = 0;
  let strongPeak = 0;
  for (let i = 0; i < 25; i++) {
    const t = i * 0.04;
    const m = computeLayeredCameraShake(t, 0.35, 0.1, 6.0, 1);
    const s = computeLayeredCameraShake(t, 0.9, 0.7, 9.0, 1);
    mildPeak = Math.max(mildPeak, Math.abs(m.rotZ) + Math.abs(m.offsetX));
    strongPeak = Math.max(strongPeak, Math.abs(s.rotZ) + Math.abs(s.offsetX));
  }
  assert.ok(strongPeak > mildPeak * 2.5);

  // Hold damping keeps shake noticeably steadier when holding onto a sturdy table
  const unheld = computeLayeredCameraShake(1.3, 0.85, 0.2, 8.0, 1.0);
  const held = computeLayeredCameraShake(1.3, 0.85, 0.2, 8.0, 0.25);
  assert.ok(held.fovDelta < unheld.fovDelta);
  assert.ok(Math.abs(held.offsetX) < Math.abs(unheld.offsetX));

  // Hard bounds prevent nausea-inducing extreme camera roll/FOV
  const extreme = computeLayeredCameraShake(1.3, 1.5, 1.0, 9.5, 1.0);
  assert.ok(Math.abs(extreme.rotZ) <= 0.135);
  assert.ok(Math.abs(extreme.rotX) <= 0.095);
  assert.ok(extreme.fovDelta <= 5.2);
  assert.ok(extreme.peakSurge >= 0 && extreme.peakSurge <= 1);
});

test('computeDebrisDustProfile swells opacity, size, fall speed, turbulence, and bursts during heavy shaking', () => {
  const calm = computeDebrisDustProfile(0, 7.5);
  const peak = computeDebrisDustProfile(1.0, 9.0);
  assert.ok(peak.ambientOpacity > calm.ambientOpacity);
  assert.ok(peak.ambientSize > calm.ambientSize);
  assert.ok(peak.fallSpeed > calm.fallSpeed);
  assert.ok(peak.turbulence > calm.turbulence);
  assert.ok(peak.plumeBurstCount > calm.plumeBurstCount);
  assert.ok(peak.ambientOpacity <= 0.72);
  assert.ok(peak.ambientSize <= 0.125);
});
