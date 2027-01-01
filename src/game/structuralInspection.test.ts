import assert from 'node:assert/strict';
import test from 'node:test';
import {
  SCHOOL_STRUCTURAL_CHECKS,
  evaluateStructuralInspection,
  getStructuralConditionStyle,
  type StructuralCondition,
} from './structuralInspection';

test('school structural inspection checkpoints include safe, minor_repair, and unsafe conditions', () => {
  assert.equal(SCHOOL_STRUCTURAL_CHECKS.length, 5);
  const expectedSet = new Set(SCHOOL_STRUCTURAL_CHECKS.map((item) => item.expectedCondition));
  assert.equal(expectedSet.has('safe'), true);
  assert.equal(expectedSet.has('minor_repair'), true);
  assert.equal(expectedSet.has('unsafe'), true);

  for (const item of SCHOOL_STRUCTURAL_CHECKS) {
    assert.ok(item.id.length > 0);
    assert.ok(item.zoneName.length > 4);
    assert.ok(item.observation.length > 20);
    assert.ok(item.explanation.length > 20);
  }
});

test('evaluateStructuralInspection tracks partial progress and scores 100% accurate completion accurately', () => {
  const partial = evaluateStructuralInspection({
    kolom_teras: 'unsafe',
    dinding_plester: 'minor_repair',
  });
  assert.equal(partial.inspectedCount, 2);
  assert.equal(partial.totalCount, 5);
  assert.equal(partial.correctCount, 2);
  assert.equal(partial.completedAll, false);
  assert.equal(partial.verdict, 'waspada');

  const allCorrect: Record<string, StructuralCondition> = {};
  for (const item of SCHOOL_STRUCTURAL_CHECKS) {
    allCorrect[item.id] = item.expectedCondition;
  }
  const perfect = evaluateStructuralInspection(allCorrect);
  assert.equal(perfect.inspectedCount, 5);
  assert.equal(perfect.correctCount, 5);
  assert.equal(perfect.accuracyPct, 100);
  assert.equal(perfect.completedAll, true);
  assert.equal(perfect.verdict, 'terlarang');
  assert.ok(perfect.nextActionSteps.length >= 3);
});

test('evaluateStructuralInspection warns when critical structural hazards are misclassified as safe', () => {
  const wrongAnswers: Record<string, StructuralCondition> = {};
  for (const item of SCHOOL_STRUCTURAL_CHECKS) {
    wrongAnswers[item.id] = 'safe';
  }
  const evaluated = evaluateStructuralInspection(wrongAnswers);
  assert.equal(evaluated.completedAll, true);
  assert.equal(evaluated.correctCount, 1);
  assert.equal(evaluated.accuracyPct, 20);
  assert.equal(evaluated.verdict, 'terlarang');
});

test('getStructuralConditionStyle maps normal and colorblind-safe Okabe-Ito palettes distinctly', () => {
  const normalUnsafe = getStructuralConditionStyle('unsafe', false);
  const cbUnsafe = getStructuralConditionStyle('unsafe', true);
  const normalSafe = getStructuralConditionStyle('safe', false);
  const cbSafe = getStructuralConditionStyle('safe', true);

  assert.equal(normalUnsafe.borderColor, '#ef4444');
  assert.equal(cbUnsafe.borderColor, '#d55e00');
  assert.equal(normalSafe.borderColor, '#10b981');
  assert.equal(cbSafe.borderColor, '#56b4e9');
});
