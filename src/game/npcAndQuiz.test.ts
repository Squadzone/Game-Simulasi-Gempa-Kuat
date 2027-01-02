import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getNpcEmotionLabel,
  pickHouseFamilyDialogue,
  pickNpcDialogue,
  pickTsunamiCitizenDialogue,
  shouldEmitNpcDialogue,
  type HouseFamilyDialogueTrigger,
  type HouseFamilyId,
  type TsunamiCitizenDialogueTrigger,
} from './npcDialogues.ts';
import { computeCriticalStressAudioParams } from '../utils/audioEngine.ts';
import { buildAdaptivePostRunQuiz } from './adaptiveQuiz.ts';
import type { RunStats } from './earthquakeEngine.ts';

function makeBaseStats(overrides: Partial<RunStats> = {}): RunStats {
  return {
    scenarioId: 'campaign',
    survivedTime: 260,
    peakMagnitude: 7.5,
    shelterAccuracy: 100,
    damageTaken: 0,
    hitsTaken: 0,
    finalHealth: 100,
    finalFocus: 100,
    minFocus: 100,
    completed: true,
    safetyScore: 100,
    safetyRank: 'S',
    safetyGrade: 'Sangat Aman',
    npcsSaved: 11,
    npcsTotal: 11,
    hazardsCleared: 15,
    hazardsTotal: 15,
    workTasksCompleted: 3,
    reachedFloor: 'floor1',
    checklist: {
      dropCoverHold: true,
      stayedInsideDuringPeak: true,
      protectedDuringAftershock: true,
      avoidedElevator: true,
      neutralizedHazards: true,
      rescuedSurvivors: true,
      reachedAssemblyPoint: true,
    },
    decisionLog: [],
    ...overrides,
  };
}

test('pickNpcDialogue returns role-aware Indonesian reactions and non-empty labels', () => {
  const panic = pickNpcDialogue('trapped_quake', 'panicked', 0);
  assert.equal(panic.emotion, 'panicked');
  assert.ok(panic.text.includes('panik'));

  const tech = pickNpcDialogue('electric_hazard', 'technician', 1);
  assert.equal(tech.emotion, 'helpful');
  assert.ok(tech.text.includes('MCB'));

  const senior = pickNpcDialogue('rescued', 'senior', 0);
  assert.equal(senior.emotion, 'relieved');
  assert.ok(senior.text.length > 10);

  assert.equal(getNpcEmotionLabel('panicked'), 'Panik');
  assert.equal(getNpcEmotionLabel('injured'), 'Cedera');
  assert.equal(getNpcEmotionLabel('relieved'), 'Lega');
});

test('shouldEmitNpcDialogue enforces global and per-NPC cooldowns with high-priority override', () => {
  assert.equal(shouldEmitNpcDialogue(10, 8, 0, 'normal'), false);
  assert.equal(shouldEmitNpcDialogue(10, 8, 0, 'high'), false);
  assert.equal(shouldEmitNpcDialogue(10.5, 8, 0, 'high'), true);
  assert.equal(shouldEmitNpcDialogue(10.5, 8, 0, 'normal'), false);
  assert.equal(shouldEmitNpcDialogue(20, 10, 10, 'normal'), false);
  assert.equal(shouldEmitNpcDialogue(25, 10, 10, 'normal'), true);
});

test('buildAdaptivePostRunQuiz targets actual player mistakes first', () => {
  const stats = makeBaseStats({
    completed: false,
    npcsSaved: 6,
    npcsTotal: 11,
    checklist: {
      dropCoverHold: false,
      stayedInsideDuringPeak: true,
      protectedDuringAftershock: true,
      avoidedElevator: false,
      neutralizedHazards: false,
      rescuedSurvivors: false,
      reachedAssemblyPoint: false,
    },
    hazardMap: [
      {
        id: 'hz-el',
        label: 'Panel Listrik',
        kind: 'electric',
        floorLabel: 'Lt. 4',
        normX: 40,
        normY: 40,
        cleared: false,
      },
    ],
  });
  const quiz = buildAdaptivePostRunQuiz(stats);
  assert.equal(quiz.length, 3);
  assert.equal(quiz[0].id, 'err_drop_cover');
  assert.equal(quiz[1].id, 'err_elevator');
  assert.equal(quiz[2].id, 'err_electric_hazard');
  for (const q of quiz) {
    assert.ok(q.correctIndex >= 0 && q.correctIndex < q.options.length);
    assert.ok(q.explanation.length > 10);
  }
});

test('buildAdaptivePostRunQuiz falls back to 3 mastery questions on a perfect run', () => {
  const quiz = buildAdaptivePostRunQuiz(makeBaseStats());
  assert.equal(quiz.length, 3);
  assert.ok(quiz.every((q) => q.id.startsWith('mastery_')));
});

test('pickHouseFamilyDialogue provides role-specific lines for all members and triggers', () => {
  const members: HouseFamilyId[] = ['istri', 'kakek', 'nenek', 'anak'];
  const triggers: HouseFamilyDialogueTrigger[] = [
    'shaking',
    'gas_warning',
    'joined',
    'aftershock',
    'reached_yard',
  ];
  for (const m of members) {
    for (const t of triggers) {
      const line = pickHouseFamilyDialogue(m, t);
      assert.ok(line.text.length > 10, `${m}:${t} should have Indonesian dialogue`);
      assert.ok(getNpcEmotionLabel(line.emotion).length > 0);
    }
  }
  assert.ok(pickHouseFamilyDialogue('istri', 'gas_warning').text.includes('LPG'));
  assert.ok(pickHouseFamilyDialogue('nenek', 'joined').emotion === 'injured');
});

test('pickTsunamiCitizenDialogue returns coastal warnings and cycles by seed', () => {
  const triggers: TsunamiCitizenDialogueTrigger[] = [
    'quake_alert',
    'receding_sea',
    'approaching_wave',
    'joined',
    'reached_hill',
    'breaker_warning',
    'crowd_warning',
    'tes_shelter',
  ];
  for (const t of triggers) {
    const lines = [0, 1, 2, 3].map((seed) => pickTsunamiCitizenDialogue(t, seed));
    for (const line of lines) {
      assert.ok(line.text.length > 10, `${t} line should be expressive Indonesian`);
    }
    const uniqueTexts = new Set(lines.map((l) => l.text));
    assert.ok(uniqueTexts.size >= 4, `${t} should provide at least 4 distinct lines, got ${uniqueTexts.size}`);
  }
});

test('computeCriticalStressAudioParams escalates heartbeat and tense breathing as HP drops', () => {
  const calm = computeCriticalStressAudioParams(95, 0.2);
  assert.equal(calm.heartbeatActive, false);
  assert.equal(calm.breathActive, false);
  assert.equal(calm.breathGain, 0);

  const highShake = computeCriticalStressAudioParams(90, 0.95);
  assert.equal(highShake.heartbeatActive, true);
  assert.equal(highShake.breathActive, false);

  const low = computeCriticalStressAudioParams(38, 0.1);
  const crit = computeCriticalStressAudioParams(8, 0.1);
  assert.equal(low.heartbeatActive, true);
  assert.equal(low.breathActive, true);
  assert.equal(crit.heartbeatActive, true);
  assert.equal(crit.breathActive, true);
  assert.ok(crit.heartbeatIntervalSec < low.heartbeatIntervalSec);
  assert.ok(crit.heartbeatGain > low.heartbeatGain);
  assert.ok(crit.breathIntervalSec < low.breathIntervalSec);
  assert.ok(crit.breathGain > low.breathGain);
  assert.ok(crit.breathDurationSec < low.breathDurationSec);
});
