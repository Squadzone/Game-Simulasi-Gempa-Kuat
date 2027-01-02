import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialTitleOptionConfirmed,
  getTitleActiveSummary,
  getTitlePreStartMeta,
  markTitleOptionConfirmed,
  needsPreStartOptionModal,
  resolveTitleModeFamily,
} from './titleSetupGate';

test('resolveTitleModeFamily maps all challenge modes to the 4 mode families', () => {
  assert.equal(resolveTitleModeFamily('normal'), 'quake');
  assert.equal(resolveTitleModeFamily('time_attack'), 'quake');
  assert.equal(resolveTitleModeFamily('blackout'), 'quake');
  assert.equal(resolveTitleModeFamily('night_aftershock'), 'quake');
  assert.equal(resolveTitleModeFamily('random_start'), 'quake');
  assert.equal(resolveTitleModeFamily('student'), 'student');
  assert.equal(resolveTitleModeFamily('tsunami'), 'tsunami');
  assert.equal(resolveTitleModeFamily('house'), 'house');
});

test('pre-start option gate blocks immediate start until the active mode option is explicitly chosen', () => {
  let map = createInitialTitleOptionConfirmed();

  assert.equal(needsPreStartOptionModal(map, 'normal'), true);
  assert.equal(needsPreStartOptionModal(map, 'student'), true);
  assert.equal(needsPreStartOptionModal(map, 'tsunami'), true);
  assert.equal(needsPreStartOptionModal(map, 'house'), true);

  // Confirming Jenis Latihan unlocks Mode Gempa Kuat sub-modes only
  map = markTitleOptionConfirmed(map, 'quake');
  assert.equal(needsPreStartOptionModal(map, 'normal'), false);
  assert.equal(needsPreStartOptionModal(map, 'blackout'), false);
  assert.equal(needsPreStartOptionModal(map, 'student'), true);
  assert.equal(needsPreStartOptionModal(map, 'tsunami'), true);
  assert.equal(needsPreStartOptionModal(map, 'house'), true);

  // Confirming Jenjang Sekolah unlocks Mode Sekolah only
  map = markTitleOptionConfirmed(map, 'student');
  assert.equal(needsPreStartOptionModal(map, 'student'), false);
  assert.equal(needsPreStartOptionModal(map, 'house'), true);

  // Confirming Siang/Malam unlocks Mode Rumah
  map = markTitleOptionConfirmed(map, 'house');
  assert.equal(needsPreStartOptionModal(map, 'house'), false);
  assert.equal(needsPreStartOptionModal(map, 'tsunami'), true);

  // Confirming Tsunami magnitude unlocks Mode Tsunami
  map = markTitleOptionConfirmed(map, 'tsunami');
  assert.equal(needsPreStartOptionModal(map, 'tsunami'), false);
});

test('title pre-start metadata and summary strings cover all 4 modes accurately', () => {
  for (const fam of ['quake', 'student', 'tsunami', 'house'] as const) {
    const meta = getTitlePreStartMeta(fam);
    assert.ok(meta.modalTitle.length > 8);
    assert.ok(meta.modalSubtitle.length > 15);
    assert.ok(meta.pendingHint.length > 8);
  }

  // Unconfirmed shows pending hint
  assert.equal(
    getTitleActiveSummary({
      challengeMode: 'house',
      studentGrade: 'sd',
      houseLighting: 'day',
      targetMagnitude: 7.4,
      confirmed: false,
    }),
    'Pilih pencahayaan Siang / Malam dulu',
  );

  // Confirmed shows concise chosen summary
  assert.equal(
    getTitleActiveSummary({
      challengeMode: 'house',
      studentGrade: 'sd',
      houseLighting: 'night',
      targetMagnitude: 7.4,
      confirmed: true,
    }),
    'Rumah Malam · M 7.4',
  );

  assert.equal(
    getTitleActiveSummary({
      challengeMode: 'student',
      studentGrade: 'smp',
      houseLighting: 'day',
      targetMagnitude: 8.2,
      confirmed: true,
    }),
    'Sekolah SMP · M 8.2',
  );

  assert.equal(
    getTitleActiveSummary({
      challengeMode: 'blackout',
      studentGrade: 'sd',
      houseLighting: 'day',
      targetMagnitude: 9.1,
      confirmed: true,
    }),
    'Pemadaman · M 9.1',
  );

  assert.equal(
    getTitleActiveSummary({
      challengeMode: 'tsunami',
      studentGrade: 'sd',
      houseLighting: 'day',
      targetMagnitude: 8.2,
      confirmed: true,
    }),
    'Tsunami M 8.2',
  );
});
