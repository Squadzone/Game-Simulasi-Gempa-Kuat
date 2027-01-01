import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {
  applyPinchZoomScale,
  applyWheelZoomDelta,
  CAM_ZOOM_MAX,
  CAM_ZOOM_MIN,
} from './cameraZoom';
import {
  createFreshDailyState,
  evaluateDailyChallengeRun,
  getDailyMissions,
} from './dailyChallenge';
import {
  getChallengeModeConfig,
  type RunStats,
} from './earthquakeEngine';
import {
  HOUSE_QUIZ_BANK,
  HOUSE_QUIZ_VARIANTS,
  pickHouseQuiz,
} from './houseEngine';
import { pickRunQuiz } from './progression';
import {
  TSUNAMI_QUIZ_BANK,
  TSUNAMI_QUIZ_VARIANTS,
  pickTsunamiQuiz,
} from './tsunamiEngine';
import { resolveNpcCueKey } from '../utils/npcCueAudio';

function makePerfectStats(overrides: Partial<RunStats> = {}): RunStats {
  return {
    scenarioId: 'campaign',
    survivedTime: 120,
    peakMagnitude: 7.8,
    shelterAccuracy: 100,
    damageTaken: 0,
    hitsTaken: 0,
    finalHealth: 100,
    finalFocus: 92,
    minFocus: 80,
    completed: true,
    safetyScore: 98,
    safetyRank: 'S',
    safetyGrade: 'Sangat Aman',
    npcsSaved: 6,
    npcsTotal: 6,
    hazardsCleared: 14,
    hazardsTotal: 15,
    workTasksCompleted: 6,
    reachedFloor: 'floor1',
    quizCorrect: 3,
    quizTotal: 3,
    decisionLog: [],
    checklist: {
      dropCoverHold: true,
      stayedInsideDuringPeak: true,
      protectedDuringAftershock: true,
      avoidedElevator: true,
      neutralizedHazards: true,
      rescuedSurvivors: true,
      reachedAssemblyPoint: true,
    },
    ...overrides,
  };
}

test('expanded quiz pools provide multiple valid variants for building, school, house, and tsunami modes', () => {
  // Building: 5 floors, each should yield >= 3 distinct questions across seeds
  const buildingFloors = ['floor5', 'floor4', 'floor3', 'floor2', 'floor1'] as const;
  for (const floorId of buildingFloors) {
    const questions = new Set<string>();
    for (let i = 0; i < 30; i++) {
      const rngVal = (i % 10) / 10;
      const q = pickRunQuiz(floorId, false, 'sd', () => rngVal);
      assert.ok(q, `Expected building quiz for ${floorId}`);
      assert.ok(q.options.length >= 3);
      assert.ok(q.correctIndex >= 0 && q.correctIndex < q.options.length);
      questions.add(q.question);
    }
    assert.ok(
      questions.size >= 3,
      `Expected >= 3 distinct questions for ${floorId}, got ${questions.size}`,
    );
  }

  // School: 3 stages (floor5, floor3, floor1), each should yield >= 3 distinct questions across rng values
  const schoolStages = ['floor5', 'floor3', 'floor1'] as const;
  for (const stageId of schoolStages) {
    const questions = new Set<string>();
    for (let i = 0; i < 30; i++) {
      const rngVal = (i % 10) / 10;
      const q = pickRunQuiz(stageId, true, 'smp', () => rngVal);
      assert.ok(q, `Expected school quiz for ${stageId}`);
      assert.ok(q.options.length >= 3);
      assert.ok(q.correctIndex >= 0 && q.correctIndex < q.options.length);
      questions.add(q.question);
    }
    assert.ok(
      questions.size >= 3,
      `Expected >= 3 distinct school questions for ${stageId}, got ${questions.size}`,
    );
  }

  // House: each base topic has >= 2 variants
  for (const base of HOUSE_QUIZ_BANK) {
    const variants = HOUSE_QUIZ_VARIANTS[base.id];
    assert.ok(variants && variants.length >= 2, `Expected >= 2 house quiz variants for ${base.id}`);
    const q0 = pickHouseQuiz(base.id, () => 0.01);
    const q1 = pickHouseQuiz(base.id, () => 0.99);
    assert.ok(q0 && q1);
    assert.notEqual(q0.question, q1.question);
    assert.ok(q0.correctIndex >= 0 && q0.correctIndex < q0.options.length);
    assert.ok(q1.correctIndex >= 0 && q1.correctIndex < q1.options.length);
  }

  // Tsunami: each checkpoint topic has >= 2 variants
  for (const base of TSUNAMI_QUIZ_BANK) {
    const variants = TSUNAMI_QUIZ_VARIANTS[base.id];
    assert.ok(variants && variants.length >= 2, `Expected >= 2 tsunami quiz variants for ${base.id}`);
    const q0 = pickTsunamiQuiz(base.id, () => 0.01);
    const q1 = pickTsunamiQuiz(base.id, () => 0.99);
    assert.ok(q0 && q1);
    assert.notEqual(q0.question, q1.question);
    assert.ok(q0.correctIndex >= 0 && q0.correctIndex < q0.options.length);
    assert.ok(q1.correctIndex >= 0 && q1.correctIndex < q1.options.length);
  }
});

test('expanded daily challenge pool rotates across all 15 missions and evaluates new metrics accurately', () => {
  const seenIds = new Set<string>();
  const dateForMetric = new Map<string, string>();
  const start = new Date(2026, 0, 1);
  for (let i = 0; i < 120; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const missions = getDailyMissions(key);
    assert.equal(missions.length, 3);
    for (const m of missions) {
      seenIds.add(m.id);
      if (!dateForMetric.has(m.metric)) dateForMetric.set(m.metric, key);
    }
  }
  assert.equal(seenIds.size, 15, `Expected all 15 daily missions reachable, got ${seenIds.size}`);

  // Verify zero_damage requires 0 damage and 100 HP
  const zeroDate = dateForMetric.get('zero_damage')!;
  const damagedRes = evaluateDailyChallengeRun(
    createFreshDailyState(zeroDate),
    makePerfectStats({ damageTaken: 10, finalHealth: 90 }),
    'normal',
    7.4,
    zeroDate,
  );
  assert.equal(damagedRes.nextState.completedIds.includes('daily_zero_damage'), false);
  const cleanRes = evaluateDailyChallengeRun(
    createFreshDailyState(zeroDate),
    makePerfectStats({ damageTaken: 0, finalHealth: 100 }),
    'normal',
    7.4,
    zeroDate,
  );
  assert.equal(cleanRes.nextState.completedIds.includes('daily_zero_damage'), true);

  // Verify dark_mode_win triggers for blackout or night_aftershock only
  const darkDate = dateForMetric.get('dark_mode_win')!;
  const normalRes = evaluateDailyChallengeRun(
    createFreshDailyState(darkDate),
    makePerfectStats(),
    'normal',
    7.4,
    darkDate,
  );
  assert.equal(normalRes.nextState.completedIds.includes('daily_dark_mode'), false);
  const blackoutRes = evaluateDailyChallengeRun(
    createFreshDailyState(darkDate),
    makePerfectStats(),
    'blackout',
    7.4,
    darkDate,
  );
  assert.equal(blackoutRes.nextState.completedIds.includes('daily_dark_mode'), true);

  // Verify house_family_all requires 4 saved family members in house mode
  const familyDate = dateForMetric.get('house_family_all')!;
  const familyRes = evaluateDailyChallengeRun(
    createFreshDailyState(familyDate),
    makePerfectStats({ npcsSaved: 4, npcsTotal: 4 }),
    'house',
    7.4,
    familyDate,
  );
  assert.equal(familyRes.nextState.completedIds.includes('daily_house_family'), true);

  // Verify tsunami_6_citizens requires 6 saved citizens in tsunami mode
  const tsuDate = dateForMetric.get('tsunami_6_citizens')!;
  const tsuRes = evaluateDailyChallengeRun(
    createFreshDailyState(tsuDate),
    makePerfectStats({ npcsSaved: 6, npcsTotal: 6 }),
    'tsunami',
    8.2,
    tsuDate,
  );
  assert.equal(tsuRes.nextState.completedIds.includes('daily_tsunami_6'), true);

  // Verify hazards_master requires >= 80% hazards cleared
  const hazDate = dateForMetric.get('hazards_master')!;
  const lowHaz = evaluateDailyChallengeRun(
    createFreshDailyState(hazDate),
    makePerfectStats({ hazardsCleared: 5, hazardsTotal: 15 }),
    'normal',
    7.4,
    hazDate,
  );
  assert.equal(lowHaz.nextState.completedIds.includes('daily_hazards_master'), false);
  const highHaz = evaluateDailyChallengeRun(
    createFreshDailyState(hazDate),
    makePerfectStats({ hazardsCleared: 12, hazardsTotal: 15 }),
    'normal',
    7.4,
    hazDate,
  );
  assert.equal(highHaz.nextState.completedIds.includes('daily_hazards_master'), true);
});

test('time_attack challenge mode keeps canonical 420-second limit', () => {
  const cfg = getChallengeModeConfig('time_attack');
  assert.equal(cfg.timeLimitSec, 420);
});

test('all MP3 entries in audio manifest exist on disk including NPC dialog cue MP3s', () => {
  const manifest = JSON.parse(fs.readFileSync('public/audio/manifest.json', 'utf8')) as Record<
    string,
    string
  >;
  const keys = Object.keys(manifest);
  assert.ok(keys.length >= 100, `Expected >= 100 manifest MP3 entries, got ${keys.length}`);
  assert.equal(manifest.npcCueUrgent, '/audio/npcCueUrgent.mp3');
  assert.equal(manifest.npcCueCalm, '/audio/npcCueCalm.mp3');
  assert.equal(manifest.npcCueSafe, '/audio/npcCueSafe.mp3');

  for (const key of keys) {
    const rel = manifest[key];
    assert.ok(rel.endsWith('.mp3'), `Manifest entry ${key} must be an .mp3`);
    const diskPath = `public${rel}`;
    assert.ok(fs.existsSync(diskPath), `Missing MP3 asset on disk: ${diskPath}`);
    assert.ok(fs.statSync(diskPath).size > 500, `MP3 asset too small/empty: ${diskPath}`);
  }

  assert.equal(resolveNpcCueKey('panicked'), 'npcCueUrgent');
  assert.equal(resolveNpcCueKey('injured'), 'npcCueUrgent');
  assert.equal(resolveNpcCueKey('relieved'), 'npcCueSafe');
  assert.equal(resolveNpcCueKey('helpful'), 'npcCueCalm');
});

test('audio engines contain zero harsh sawtooth/square oscillators and zero speechSynthesis', () => {
  const audioSrc = fs.readFileSync('src/utils/audioEngine.ts', 'utf8');
  const tsunamiSrc = fs.readFileSync('src/utils/tsunamiAudio.ts', 'utf8');
  const radioSrc = fs.readFileSync('src/utils/radioAlert.ts', 'utf8');

  assert.equal(/\.type\s*=\s*['"](sawtooth|square)['"]/.test(audioSrc), false);
  assert.equal(/\.type\s*=\s*['"](sawtooth|square)['"]/.test(tsunamiSrc), false);
  assert.equal(/speechSynthesis/.test(radioSrc), false);
});

test('camera zoom helpers normalize wheel deltaMode and scale pinch cleanly within bounds', () => {
  // Pixel mode scroll out (positive deltaY increases camera distance factor)
  const zOut = applyWheelZoomDelta(1.0, 100, 0);
  assert.ok(zOut > 1.0 && zOut <= CAM_ZOOM_MAX);
  // Line mode (Firefox/mouse wheel sends small integers like 3)
  const zLine = applyWheelZoomDelta(1.0, 3, 1);
  assert.ok(Math.abs(zLine - (1.0 + 84 * 0.0014)) < 1e-6);
  // Extreme clamping
  assert.equal(applyWheelZoomDelta(CAM_ZOOM_MIN, -500, 0), CAM_ZOOM_MIN);
  assert.equal(applyWheelZoomDelta(CAM_ZOOM_MAX, 500, 0), CAM_ZOOM_MAX);

  // Pinch spread (fingers move apart: nextDist > prevDist) zooms IN (smaller factor)
  const zPinchIn = applyPinchZoomScale(1.2, 100, 150);
  assert.ok(zPinchIn < 1.2 && zPinchIn >= CAM_ZOOM_MIN);
  // Pinch squeeze (nextDist < prevDist) zooms OUT (larger factor)
  const zPinchOut = applyPinchZoomScale(1.2, 150, 100);
  assert.ok(zPinchOut > 1.2 && zPinchOut <= CAM_ZOOM_MAX);
  // Too-close fingers ignored
  assert.equal(applyPinchZoomScale(1.2, 5, 100), 1.2);
});

test('UI overlays avoid GPU-costly backdrop-filter over the active WebGL canvas', () => {
  const css = fs.readFileSync('src/index.css', 'utf8');
  const hud = fs.readFileSync('src/components/HUD.tsx', 'utf8');
  const guide = fs.readFileSync('src/components/EvacuationGuideModal.tsx', 'utf8');
  const exitModal = fs.readFileSync('src/components/ReturnMenuConfirmModal.tsx', 'utf8');

  assert.equal(/backdrop-filter\s*:/.test(css), false);
  assert.equal(/backdrop-blur/.test(hud), false);
  assert.equal(/backdrop-blur/.test(guide), false);
  assert.equal(/backdrop-blur/.test(exitModal), false);
});

