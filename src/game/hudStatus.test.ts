import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getSemanticAlertPalette,
  resolveHudEmergencyStatus,
  type HudEmergencyInput,
} from './hudStatus';

function makeBaseInput(overrides: Partial<HudEmergencyInput> = {}): HudEmergencyInput {
  return {
    health: 100,
    focus: 100,
    magnitude: 0.4,
    phase: 'calm',
    timeRemaining: null,
    isStudentMode: false,
    isTsunamiMode: false,
    inShelter: false,
    isProtectingHead: false,
    dangerZoneLabel: null,
    stumbling: false,
    elevatorWarningActive: false,
    tsunamiElevationM: null,
    tsunamiSafeElevationM: null,
    ...overrides,
  };
}

test('calm baseline reports normal state without badges', () => {
  const status = resolveHudEmergencyStatus(makeBaseInput());
  assert.equal(status.criticalState, 'normal');
  assert.equal(status.seismicLevel, 'normal');
  assert.equal(status.panelLevel, 'normal');
  assert.equal(status.statusBadgeLabel, null);
  assert.equal(status.seismoBadgeLabel, null);
});

test('health critical threshold triggers at HP <= 25 and warning between 26 and 50', () => {
  const warn = resolveHudEmergencyStatus(makeBaseInput({ health: 50 }));
  assert.equal(warn.isHealthCritical, false);
  assert.equal(warn.isHealthWarning, true);
  assert.equal(warn.criticalState, 'normal');
  assert.equal(warn.panelLevel, 'warning');
  assert.equal(warn.statusBadgeLabel, 'WASPADA');

  const crit = resolveHudEmergencyStatus(makeBaseInput({ health: 25 }));
  assert.equal(crit.isHealthCritical, true);
  assert.equal(crit.isHealthWarning, false);
  assert.equal(crit.criticalState, 'hp');
  assert.equal(crit.panelLevel, 'danger');
  assert.equal(crit.statusBadgeLabel, 'KRITIS');
});

test('focus critical threshold triggers below 40 and combines with HP into both', () => {
  const focusOnly = resolveHudEmergencyStatus(makeBaseInput({ focus: 39 }));
  assert.equal(focusOnly.isFocusCritical, true);
  assert.equal(focusOnly.criticalState, 'focus');
  assert.equal(focusOnly.panelLevel, 'warning');
  assert.equal(focusOnly.statusBadgeLabel, 'PANIK');

  const both = resolveHudEmergencyStatus(makeBaseInput({ health: 20, focus: 30 }));
  assert.equal(both.criticalState, 'both');
  assert.equal(both.panelLevel, 'danger');
  assert.equal(both.statusBadgeLabel, 'KRITIS');
});

test('student mode suppresses HP and Focus critical states', () => {
  const student = resolveHudEmergencyStatus(
    makeBaseInput({ isStudentMode: true, health: 10, focus: 10 }),
  );
  assert.equal(student.isHealthCritical, false);
  assert.equal(student.isFocusCritical, false);
  assert.equal(student.criticalState, 'normal');
  assert.equal(student.panelLevel, 'normal');
  assert.equal(student.statusBadgeLabel, null);
});

test('seismic severity escalates smoothly across magnitude, p_wave, and elevator danger', () => {
  const pWave = resolveHudEmergencyStatus(makeBaseInput({ phase: 'p_wave', magnitude: 2.0 }));
  assert.equal(pWave.seismicLevel, 'warning');
  assert.equal(pWave.seismoBadgeLabel, 'SIAGA');

  const modQuake = resolveHudEmergencyStatus(makeBaseInput({ magnitude: 2.5 }));
  assert.equal(modQuake.seismicLevel, 'warning');
  assert.equal(modQuake.seismoBadgeLabel, 'SIAGA');

  const strongQuake = resolveHudEmergencyStatus(makeBaseInput({ magnitude: 5.5 }));
  assert.equal(strongQuake.seismicLevel, 'danger');
  assert.equal(strongQuake.seismoBadgeLabel, 'DARURAT');

  const elevatorDanger = resolveHudEmergencyStatus(
    makeBaseInput({ magnitude: 1.5, elevatorWarningActive: true }),
  );
  assert.equal(elevatorDanger.seismicLevel, 'danger');
  assert.equal(elevatorDanger.seismoBadgeLabel, 'BAHAYA');
});

test('tsunami mode ignores focus critical and elevates seismic danger when low elevation + urgent countdown', () => {
  const tsunamiSafe = resolveHudEmergencyStatus(
    makeBaseInput({
      isTsunamiMode: true,
      focus: 10,
      timeRemaining: 45,
      tsunamiElevationM: 12,
      tsunamiSafeElevationM: 16,
    }),
  );
  assert.equal(tsunamiSafe.isFocusCritical, false);
  assert.equal(tsunamiSafe.isCountdownUrgent, true);
  assert.equal(tsunamiSafe.seismicLevel, 'warning');

  const tsunamiUrgentLow = resolveHudEmergencyStatus(
    makeBaseInput({
      isTsunamiMode: true,
      timeRemaining: 45,
      tsunamiElevationM: 4,
      tsunamiSafeElevationM: 16,
    }),
  );
  assert.equal(tsunamiUrgentLow.seismicLevel, 'danger');
  assert.equal(tsunamiUrgentLow.seismoBadgeLabel, 'DARURAT');
});

test('active danger zone or stumbling surfaces BAHAYA badge', () => {
  const zoneDanger = resolveHudEmergencyStatus(
    makeBaseInput({ dangerZoneLabel: 'Jendela Kaca' }),
  );
  assert.equal(zoneDanger.panelLevel, 'danger');
  assert.equal(zoneDanger.statusBadgeLabel, 'BAHAYA');
});

test('getSemanticAlertPalette shifts seismograph and danger tokens to Okabe-Ito palette in colorblind mode', () => {
  const normal = getSemanticAlertPalette(false);
  const cb = getSemanticAlertPalette(true);

  assert.notEqual(cb.seismoDangerStroke, normal.seismoDangerStroke);
  assert.notEqual(cb.seismoWarnStroke, normal.seismoWarnStroke);
  assert.notEqual(cb.safeBorder, normal.safeBorder);
  assert.equal(cb.seismoNormalStroke, '#56b4e9');
  assert.equal(cb.seismoWarnStroke, '#f0e442');
  assert.equal(cb.seismoDangerStroke, '#d55e00');
  assert.equal(cb.dangerBorder, '#d55e00');
  assert.equal(cb.safeBorder, '#56b4e9');
  assert.equal(cb.splashReady, '#56b4e9');
  assert.equal(cb.vignetteRgb, '213,94,0');
});

test('aftershockWarningActive escalates seismograph level to warning with SUSULAN badge', () => {
  const warning = resolveHudEmergencyStatus(
    makeBaseInput({ magnitude: 0.4, phase: 'evac', aftershockWarningActive: true }),
  );
  assert.equal(warning.seismicLevel, 'warning');
  assert.equal(warning.seismoBadgeLabel, 'SUSULAN');

  const highMagDanger = resolveHudEmergencyStatus(
    makeBaseInput({ magnitude: 6.2, phase: 'aftershock', aftershockWarningActive: true }),
  );
  assert.equal(highMagDanger.seismicLevel, 'danger');
  assert.equal(highMagDanger.seismoBadgeLabel, 'DARURAT');
});
