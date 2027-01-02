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
import { SFX_SAMPLE_PATHS, type SfxSampleKey } from '../utils/sfxSampleLoader';
import {
  TSUNAMI_QUIZ_BANK,
  TSUNAMI_QUIZ_VARIANTS,
  TSUNAMI_VERTICAL_SHELTER,
  computeTsunamiHazardCounts,
  getTsunamiTerrainHeight,
  getTsunamiWalkableSurfaceY,
  pickTsunamiQuiz,
} from './tsunamiEngine';
import {
  isNpcCueAudioMuted,
  resolveNpcCueKey,
  setNpcCueAudioMuted,
} from '../utils/npcCueAudio';
import { buildAdaptivePostRunQuiz } from './adaptiveQuiz';
import { disposeSceneResources } from './renderPerf';
import {
  clampBuildingPostSeparationDoorBarriers,
  clampSchoolPostSeparationDoorBarriers,
} from './sceneSimulationHelpers';
import { resolveActorSeparation } from './dynamicRoutes';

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

test('all 3D scenes dispose GPU scene resources, guard zoom during quiz, and set touch-none on canvas mount', () => {
  const gameScene = fs.readFileSync('src/components/GameScene.tsx', 'utf8');
  const houseScene = fs.readFileSync('src/components/HouseScene.tsx', 'utf8');
  const tsunamiScene = fs.readFileSync('src/components/TsunamiScene.tsx', 'utf8');

  // Quiz zoom guard in GameScene (briefingPausedRef tracks briefingPaused || quizPaused), HouseScene, TsunamiScene
  assert.ok(/briefingPausedRef\s*=\s*useRef<boolean>\(briefingPaused\s*\|\|\s*quizPaused\)/.test(gameScene));
  assert.ok(/briefingPausedRef\.current/.test(gameScene));
  assert.ok(/quizOpenRef\.current/.test(houseScene));
  assert.ok(/quizOpenRef\.current/.test(tsunamiScene));

  // touch-none on all 3 WebGL mount containers
  assert.ok(/bg-\[#0a1220\]\s+touch-none/.test(gameScene));
  assert.ok(/data-testid="house-canvas"[\s\S]*?touch-none/.test(houseScene));
  assert.ok(/ref=\{mountRef\}\s+className="w-full h-full touch-none"/.test(tsunamiScene));

  // Scene geometry/material disposal on unmount in all 3 scenes
  assert.ok(/disposeSceneResources\(scene\)|mesh\.geometry\.dispose\(\)/.test(gameScene));
  assert.ok(/disposeSceneResources\(scene\)/.test(houseScene));
  assert.ok(/disposeSceneResources\(scene\)/.test(tsunamiScene));
});

test('disposeSceneResources disposes unique geometries and materials exactly once', () => {
  let geoDisposes = 0;
  let matDisposes = 0;
  const sharedGeo = { dispose: () => { geoDisposes += 1; } };
  const matA = { dispose: () => { matDisposes += 1; } };
  const matB = { dispose: () => { matDisposes += 1; } };
  const nodes = [
    { geometry: sharedGeo, material: matA },
    { geometry: sharedGeo, material: [matA, matB] },
    { geometry: null, material: null },
  ];
  const root = {
    traverse(cb: (n: any) => void) {
      nodes.forEach((n) => cb(n));
    },
  };
  const counts = disposeSceneResources(root);
  assert.deepEqual(counts, { geometries: 1, materials: 2 });
  assert.equal(geoDisposes, 1);
  assert.equal(matDisposes, 2);
});

test('NPC MP3 cue mute state toggles cleanly and adaptive quiz stays concise', () => {
  setNpcCueAudioMuted(true);
  assert.equal(isNpcCueAudioMuted(), true);
  setNpcCueAudioMuted(false);
  assert.equal(isNpcCueAudioMuted(), false);

  const missedAll = makePerfectStats({
    completed: false,
    npcsSaved: 1,
    npcsTotal: 6,
    checklist: {
      dropCoverHold: false,
      stayedInsideDuringPeak: false,
      protectedDuringAftershock: false,
      avoidedElevator: false,
      neutralizedHazards: false,
      rescuedSurvivors: false,
      reachedAssemblyPoint: false,
    },
  });
  const quiz = buildAdaptivePostRunQuiz(missedAll);
  assert.equal(quiz.length, 3);
  for (const q of quiz) {
    assert.ok(q.question.length <= 105, `Question too long: ${q.question}`);
    assert.ok(q.explanation.length <= 125, `Explanation too long: ${q.explanation}`);
    assert.ok(q.correctIndex >= 0 && q.correctIndex < q.options.length);
  }
});

test('touch action buttons and utility controls use compact icon-only markup with accessible labels', () => {
  const hud = fs.readFileSync('src/components/HUD.tsx', 'utf8');
  const actionIcons = fs.readFileSync('src/components/ActionIcons.tsx', 'utf8');

  assert.ok(/export function ProtectHeadIcon/.test(actionIcons));
  assert.ok(/export function CrouchPoseIcon/.test(actionIcons));
  assert.ok(/export function StandPoseIcon/.test(actionIcons));
  assert.ok(/export function JumpPoseIcon/.test(actionIcons));

  // Verify touch action buttons render pose icons without inline sentence text
  const holdMatch = hud.match(/data-testid="touch-hold-btn"[\s\S]*?<\/button>/);
  const crouchMatch = hud.match(/data-testid="touch-crouch-btn"[\s\S]*?<\/button>/);
  const jumpMatch = hud.match(/data-testid="touch-jump-btn"[\s\S]*?<\/button>/);
  const ctxMatch = hud.match(/data-testid="touch-contextual-action"[\s\S]*?<\/button>/);

  assert.ok(holdMatch && /<ProtectHeadIcon/.test(holdMatch[0]) && !/>Bertahan</.test(holdMatch[0]));
  assert.ok(crouchMatch && /<CrouchPoseIcon/.test(crouchMatch[0]) && /<StandPoseIcon/.test(crouchMatch[0]) && !/>Merunduk</.test(crouchMatch[0]));
  assert.ok(jumpMatch && /<JumpPoseIcon/.test(jumpMatch[0]) && !/>Lompat</.test(jumpMatch[0]));
  assert.ok(ctxMatch && /renderContextualActionIcon/.test(ctxMatch[0]) && !/<span/.test(ctxMatch[0]));

  // Verify camera-toggle & hints-button are icon-only without word labels
  assert.equal(/>Cara Bermain</.test(hud), false);
  assert.equal(/>Hints</.test(hud), false);
});

test('all acoustic MP3 SFX assets exist on disk, exceed 500 bytes, and are synced in manifest.json', () => {
  const manifest = JSON.parse(fs.readFileSync('public/audio/manifest.json', 'utf8')) as Record<
    string,
    string
  >;
  const sampleKeys = Object.keys(SFX_SAMPLE_PATHS) as SfxSampleKey[];
  assert.ok(sampleKeys.length >= 15, `Expected >= 15 acoustic SFX MP3 entries, got ${sampleKeys.length}`);
  for (const key of sampleKeys) {
    const rel = SFX_SAMPLE_PATHS[key];
    assert.equal(manifest[key], rel, `Manifest missing or mismatched for SFX key ${key}`);
    const diskPath = `public${rel}`;
    assert.ok(fs.existsSync(diskPath), `Missing SFX MP3 on disk: ${diskPath}`);
    assert.ok(fs.statSync(diskPath).size > 500, `SFX MP3 too small: ${diskPath}`);
  }
});

test('all 4 scenes and HUD enforce multitouch isolation, pointerLock release on quiz/briefing, and split NPC marker materials', () => {
  const hud = fs.readFileSync('src/components/HUD.tsx', 'utf8');
  const gameScene = fs.readFileSync('src/components/GameScene.tsx', 'utf8');
  const schoolScene = fs.readFileSync('src/components/SchoolScene.tsx', 'utf8');
  const houseScene = fs.readFileSync('src/components/HouseScene.tsx', 'utf8');
  const tsunamiScene = fs.readFileSync('src/components/TsunamiScene.tsx', 'utf8');

  // HUD virtual analog uses direct DOM ref (zero 60Hz setState) and clears lookPointersRef on reset
  assert.ok(/joyKnobRef/.test(hud));
  assert.equal(/setJoystickKnob/.test(hud), false);
  assert.ok(/resetLookInput/.test(hud));
  assert.ok(/fixed inset-0 z-10 pointer-events-auto touch-none select-none/.test(hud));

  // GameScene & SchoolScene exit pointer lock on briefing/quiz pause and separate ready/injured NPC marker materials
  assert.ok(/paused && document\.pointerLockElement/.test(gameScene));
  assert.ok(/paused && document\.pointerLockElement/.test(schoolScene));
  assert.ok(/npcMarkerMatReady\.dispose\(\)/.test(gameScene));
  assert.ok(/npcMarkerMatInjured\.dispose\(\)/.test(gameScene));
  assert.ok(/npcMarkerMatReady\.dispose\(\)/.test(schoolScene));
  assert.ok(/npcMarkerMatInjured\.dispose\(\)/.test(schoolScene));
  assert.ok(/disposeSceneResources\(scene\)/.test(schoolScene));

  // HouseScene & TsunamiScene isolate canvas pointer drag from touch look-zone and place quiz modal at z-50
  assert.ok(/e\.pointerType === 'touch'/.test(houseScene));
  assert.ok(/e\.pointerType === 'touch'/.test(tsunamiScene));
  assert.ok(/isPinchingZoom \|\|/.test(houseScene));
  assert.ok(/isPinchingZoom \|\|/.test(tsunamiScene));
  assert.ok(/data-testid="house-quiz-modal"\s+className="fixed inset-0 z-50/.test(houseScene));
  assert.ok(/className="fixed inset-0 z-50[\s\S]*?data-testid="tsunami-quiz-modal"/.test(tsunamiScene));
});

test('results modal keeps summary scrollable, tabs sticky single-row, daily strip collapsible, and footer compact on portrait screens', () => {
  const hud = fs.readFileSync('src/components/HUD.tsx', 'utf8');
  const resultsStart = hud.indexOf('data-testid="results-modal"');
  assert.ok(resultsStart > 0);
  const resultsChunk = hud.slice(resultsStart, resultsStart + 16000);

  // Summary strip and sticky single-row horizontal tab bar live inside the unified scrollable body
  const scrollIdx = resultsChunk.indexOf('data-scrollable="true"');
  const dailyIdx = resultsChunk.indexOf('data-testid="results-daily-strip"');
  const tabListIdx = resultsChunk.indexOf('role="tablist"');
  assert.ok(scrollIdx > 0 && dailyIdx > scrollIdx && tabListIdx > dailyIdx);
  assert.ok(/sticky top-0 z-10/.test(resultsChunk));
  assert.ok(/flex-nowrap items-center gap-1\.5 overflow-x-auto k3-no-scrollbar/.test(resultsChunk));
  assert.ok(/aria-expanded=\{resultsDailyOpen\}/.test(resultsChunk));

  // Mobile top-bar camera toggle is not disabled during workSession
  const mobileCamChunk = hud.slice(hud.indexOf('data-testid="camera-toggle"'), hud.indexOf('data-testid="camera-toggle"') + 250);
  assert.equal(/disabled=\{hud\.workSession\.active\}/.test(mobileCamChunk), false);
});

test('title menu enforces comfortable mobile/tablet portrait spacing, aligned widths, and >=44px touch targets', () => {
  const hud = fs.readFileSync('src/components/HUD.tsx', 'utf8');
  const titleStart = hud.indexOf('{/* TITLE SCREEN');
  const playingStart = hud.indexOf('{/* PLAYING HUD */}');
  assert.ok(titleStart > 0 && playingStart > titleStart);
  const titleChunk = hud.slice(titleStart, playingStart);

  // Unified portrait column width across main controls and history toggle (zero jagged widths on tablet portrait)
  assert.ok(titleChunk.includes('max-w-[640px] lg:max-w-[520px]'));
  assert.ok(titleChunk.includes('max-w-[640px] lg:max-w-[460px]'));
  // Top icon buttons meet 44px touch target on mobile/tablet portrait
  assert.ok(titleChunk.includes('w-11 h-11 lg:w-9 lg:h-9'));
  // Magnitude grid expands to 2x2 on mobile portrait so labels never cramp
  const magIdx = titleChunk.indexOf('aria-label="Pilih kekuatan magnitudo"');
  assert.ok(magIdx > 0 && titleChunk.slice(magIdx, magIdx + 900).includes('grid-cols-2 sm:grid-cols-4'));
  // History toggle and primary start CTA meet >=48px touch target
  assert.ok(/data-testid="toggle-title-history"[\s\S]*?min-h-\[48px\]/.test(titleChunk));
  assert.ok(/data-start="true"[\s\S]*?min-h-\[50px\]/.test(titleChunk));
});

test('splash screen contains zero buttons', () => {
  const splashSrc = fs.readFileSync('src/components/SplashScreen.tsx', 'utf8');
  assert.equal(/<button\b/i.test(splashSrc), false);
});

test('computeTsunamiHazardCounts stays consistent across initial, live, and finished totals', () => {
  for (const magnitude of [7.4, 8.2, 9.1] as const) {
    const initial = computeTsunamiHazardCounts({ magnitude });
    assert.equal(initial.hazardsCleared, 0);
    assert.equal(initial.hazardsTotal, 14);

    const mid = computeTsunamiHazardCounts({
      magnitude,
      quizCorrect: 2,
      breakerCut: true,
      protocolDone: 3,
      mitigationDone: 2,
    });
    assert.equal(mid.hazardsCleared, 8);
    assert.equal(mid.hazardsTotal, 14);

    const full = computeTsunamiHazardCounts({
      magnitude,
      quizCorrect: 3,
      breakerCut: true,
      protocolDone: 5,
      mitigationDone: 5,
    });
    assert.equal(full.hazardsCleared, 14);
    assert.equal(full.hazardsTotal, 14);
  }
});

test('getTsunamiWalkableSurfaceY preserves TES Floor 2 and Roof elevations over ground terrain', () => {
  const floor2X = -21.2;
  const floor2Z = 29.0;
  const groundFloor2 = getTsunamiTerrainHeight(floor2X, floor2Z);
  const surfaceFloor2 = getTsunamiWalkableSurfaceY(floor2X, floor2Z, TSUNAMI_VERTICAL_SHELTER.midDeckY);
  assert.ok(surfaceFloor2 >= TSUNAMI_VERTICAL_SHELTER.midDeckY - 0.01);
  assert.ok(surfaceFloor2 > groundFloor2 + 6);

  const roofX = TSUNAMI_VERTICAL_SHELTER.roofCenter.x;
  const roofZ = TSUNAMI_VERTICAL_SHELTER.roofCenter.z;
  const surfaceRoof = getTsunamiWalkableSurfaceY(roofX, roofZ, TSUNAMI_VERTICAL_SHELTER.roofDeckY);
  assert.ok(surfaceRoof >= TSUNAMI_VERTICAL_SHELTER.roofDeckY - 0.01);
});

test('resolveActorSeparation isolates actors separated vertically (> maxFloorDiff) while separating same-deck actors', () => {
  const groundOnly = [
    { x: -24, z: 27.6, y: 21.0, radius: 0.48, immovable: false }, // Player on TES roof
    { x: -24, z: 27.6, y: 2.0, radius: 0.48, immovable: true },   // Ground NPC directly beneath pilotis
  ];
  resolveActorSeparation(groundOnly, 2.5);
  assert.equal(groundOnly[0].x, -24);
  assert.equal(groundOnly[0].z, 27.6);

  const sameFloor = [
    { x: -24, z: 27.6, y: 21.0, radius: 0.48, immovable: false },
    { x: -24, z: 27.6, y: 21.0, radius: 0.48, immovable: true },
  ];
  resolveActorSeparation(sameFloor, 2.5);
  assert.ok(Math.hypot(sameFloor[0].x - sameFloor[1].x, sameFloor[0].z - sameFloor[1].z) >= 0.95);
});

test('clampBuildingPostSeparationDoorBarriers blocks locked doors and active fire partition even after actor separation', () => {
  const roomHalfD = 6.2;
  const mainExitDoorLineX = -13.5;

  // Floor 5 jammed door blocks crossing beyond roomHalfD - 0.16 when unbreached
  const lockedF5 = clampBuildingPostSeparationDoorBarriers({
    floor: 'floor5',
    prevX: 0,
    prevZ: roomHalfD - 0.25,
    nextX: 0,
    nextZ: roomHalfD + 0.35,
    doorBreached: false,
    fireExtinguished: true,
    mainDoorOpened: false,
    roomHalfD,
    mainExitDoorLineX,
  });
  assert.equal(lockedF5.z, roomHalfD - 0.16);

  // Breached Floor 5 door allows passing freely
  const openF5 = clampBuildingPostSeparationDoorBarriers({
    floor: 'floor5',
    prevX: 0,
    prevZ: roomHalfD - 0.25,
    nextX: 0,
    nextZ: roomHalfD + 0.35,
    doorBreached: true,
    fireExtinguished: true,
    mainDoorOpened: false,
    roomHalfD,
    mainExitDoorLineX,
  });
  assert.equal(openF5.z, roomHalfD + 0.35);

  // Floor 2 active fire partition prevents crossing x = -1.6 plane within |z| < 1.15
  const fireBlocked = clampBuildingPostSeparationDoorBarriers({
    floor: 'floor2',
    prevX: -1.4,
    prevZ: 0.2,
    nextX: -1.85,
    nextZ: 0.2,
    doorBreached: true,
    fireExtinguished: false,
    mainDoorOpened: false,
    roomHalfD,
    mainExitDoorLineX,
  });
  assert.equal(fireBlocked.x, -1.4);

  // Floor 1 locked main exit keeps actor east of mainExitDoorLineX + 0.25
  const lockedExit = clampBuildingPostSeparationDoorBarriers({
    floor: 'floor1',
    prevX: mainExitDoorLineX + 0.3,
    prevZ: 0,
    nextX: mainExitDoorLineX - 0.4,
    nextZ: 0,
    doorBreached: true,
    fireExtinguished: true,
    mainDoorOpened: false,
    roomHalfD,
    mainExitDoorLineX,
  });
  assert.equal(lockedExit.x, mainExitDoorLineX + 0.25);
});

test('clampSchoolPostSeparationDoorBarriers blocks locked Classroom 1 door and main exit until opened', () => {
  const mainExitDoorLineX = -15.5;

  const blockedClassroom = clampSchoolPostSeparationDoorBarriers({
    prevX: 19.0,
    prevZ: -2.1,
    nextX: 19.0,
    nextZ: -1.5,
    doorBreached: false,
    mainDoorOpened: false,
    mainExitDoorLineX,
  });
  assert.equal(blockedClassroom.z, -1.98);

  const blockedCorridor = clampSchoolPostSeparationDoorBarriers({
    prevX: 16.0,
    prevZ: -2.5,
    nextX: 15.2,
    nextZ: -2.5,
    doorBreached: false,
    mainDoorOpened: false,
    mainExitDoorLineX,
  });
  assert.equal(blockedCorridor.x, 15.7);

  const blockedExit = clampSchoolPostSeparationDoorBarriers({
    prevX: mainExitDoorLineX + 0.4,
    prevZ: 0,
    nextX: mainExitDoorLineX - 0.5,
    nextZ: 0,
    doorBreached: true,
    mainDoorOpened: false,
    mainExitDoorLineX,
  });
  assert.equal(blockedExit.x, mainExitDoorLineX + 0.25);

  const openExit = clampSchoolPostSeparationDoorBarriers({
    prevX: mainExitDoorLineX + 0.4,
    prevZ: 0,
    nextX: mainExitDoorLineX - 0.5,
    nextZ: 0,
    doorBreached: true,
    mainDoorOpened: true,
    mainExitDoorLineX,
  });
  assert.equal(openExit.x, mainExitDoorLineX - 0.5);
});

test('all 3D scenes strictly count crowd NPCs and async props without fake load safety overrides', () => {
  const gameScene = fs.readFileSync('src/components/GameScene.tsx', 'utf8');
  const schoolScene = fs.readFileSync('src/components/SchoolScene.tsx', 'utf8');
  const houseScene = fs.readFileSync('src/components/HouseScene.tsx', 'utf8');
  const tsunamiScene = fs.readFileSync('src/components/TsunamiScene.tsx', 'utf8');
  const houseWorld = fs.readFileSync('src/game/houseWorldBuilder.ts', 'utf8');
  const tsunamiWorld = fs.readFileSync('src/game/tsunamiWorldBuilder.ts', 'utf8');

  // No premature fake safety timers overriding charsLoaded/propsLoaded to 100%
  assert.equal(/houseLoadSafetyTimer/.test(houseScene), false);
  assert.equal(/tsLoadSafetyTimer/.test(tsunamiScene), false);
  assert.equal(/adultCharsSafetyTimer/.test(gameScene), false);
  assert.equal(/studentCharsSafetyTimer/.test(schoolScene), false);

  // Ambient exterior crowd NPCs are counted in character preload totals & settled callbacks
  assert.ok(/buildingAmbientRigs\.length/.test(gameScene));
  assert.ok(/BUILDING_EXTERIOR_CROWD[\s\S]*?onAdultCharSettled/.test(gameScene));
  assert.ok(/schoolAmbientRigs\.length/.test(schoolScene));
  assert.ok(/SCHOOL_COURTYARD_CROWD[\s\S]*?onStudentCharSettled/.test(schoolScene));

  // House world tracks every async GLB prop and texture via onPropQueued + trackQueuedProp
  assert.ok(/onPropQueued\?:/.test(houseWorld));
  assert.ok(/trackQueuedProp/.test(houseWorld));
  assert.ok(/onPropQueued/.test(houseScene));

  // Tsunami world counts individual single props + Megaphone + medical_box alongside batches & textures
  assert.ok(/5 \+ 5 \+ singleProps\.length \+ 2/.test(tsunamiWorld));
});

test('all 4 3D scenes, playerCharacter retries, and SplashScreen enforce 100% GLTF and texture readiness', () => {
  const gameScene = fs.readFileSync('src/components/GameScene.tsx', 'utf8');
  const schoolScene = fs.readFileSync('src/components/SchoolScene.tsx', 'utf8');
  const houseScene = fs.readFileSync('src/components/HouseScene.tsx', 'utf8');
  const tsunamiScene = fs.readFileSync('src/components/TsunamiScene.tsx', 'utf8');
  const playerChar = fs.readFileSync('src/game/playerCharacter.ts', 'utf8');
  const splashSrc = fs.readFileSync('src/components/SplashScreen.tsx', 'utf8');

  // playerCharacter must not report settled on first transient error while retries remain
  assert.match(
    playerChar,
    /if\s*\(!disposed && !isOffline && retryCount < MAX_AUTO_RETRIES\)\s*\{[\s\S]*?\}\s*else\s*\{[\s\S]*?markSettled\(\);/,
  );

  // GameScene & SchoolScene require texture warmup + fullSceneCompiled + character readiness before allLoaded
  assert.match(gameScene, /const texturesReady = isSoftwareGl \|\| texWarmup\.pendingCount\(\) === 0/);
  assert.match(gameScene, /const shadersReady = isSoftwareGl \|\| fullSceneCompiled/);
  assert.match(schoolScene, /const texturesReady = isSoftwareGl \|\| texQueue\.pendingCount\(\) === 0/);
  assert.match(schoolScene, /const shadersReady = isSoftwareGl \|\| fullSceneCompiled/);

  // HouseScene & TsunamiScene require firstFrameRendered, fontsReady, and GPU texture/shader warmup before allLoaded
  assert.match(houseScene, /firstFrameRendered\s*=\s*true/);
  assert.match(houseScene, /createTextureWarmupQueue\(\)/);
  assert.match(houseScene, /shaderCompiledAfterLoad/);
  assert.match(tsunamiScene, /firstFrameRendered\s*=\s*true/);
  assert.match(tsunamiScene, /createTextureWarmupQueue\(\)/);
  assert.match(tsunamiScene, /shaderCompiledAfterLoad/);

  // SplashScreen verifies full safety progress and smooth visual completion before fade-out
  assert.match(splashSrc, /verifySplashAssetSafety\(curLoad\)/);
  assert.match(splashSrc, /isSplashReadyToComplete\([\s\S]*?curLoad,[\s\S]*?\)/);
  assert.match(splashSrc, /data-safety-verified=/);
});

test('all 4 3D scenes keep radio active from start, unlock audio on capture gestures, and register webglcontextrestored', () => {
  const gameScene = fs.readFileSync('src/components/GameScene.tsx', 'utf8');
  const schoolScene = fs.readFileSync('src/components/SchoolScene.tsx', 'utf8');
  const houseScene = fs.readFileSync('src/components/HouseScene.tsx', 'utf8');
  const tsunamiScene = fs.readFileSync('src/components/TsunamiScene.tsx', 'utf8');

  for (const [name, src] of [
    ['GameScene', gameScene],
    ['SchoolScene', schoolScene],
    ['HouseScene', houseScene],
    ['TsunamiScene', tsunamiScene],
  ] as const) {
    assert.match(
      src,
      /radio\.setActive\(modeRef\.current === 'playing' \|\| modeRef\.current === 'paused'\)/,
      `${name} must keep radio active on mount during briefing/pause`,
    );
    assert.match(
      src,
      /addEventListener\('pointerdown',[\s\S]*?capture:\s*true/,
      `${name} must unlock audio on capture-phase pointerdown`,
    );
    assert.match(
      src,
      /addEventListener\('webglcontextrestored',/,
      `${name} must register webglcontextrestored listener`,
    );
  }
  // SchoolScene triggers schoolStart during calm phase after briefing dismiss
  assert.match(schoolScene, /radio\.triggerOnce\('sch_start',\s*RADIO_MESSAGES\.schoolStart/);
  // GameScene & SchoolScene ensure radio.setActive(true) when briefingPaused clears
  assert.match(gameScene, /radioRef\.current\?\.setActive\(true\);\s*radioRef\.current\?\.setPaused\(paused\);/);
  assert.match(schoolScene, /radioRef\.current\?\.setActive\(true\);\s*radioRef\.current\?\.setPaused\(paused\);/);
});

test('buildModeComparisonSummary aggregates all runs for unseeded modes and structuralInspection layak copy matches verdict', async () => {
  const { buildModeComparisonSummary } = await import('./progression');
  const { evaluateStructuralInspection } = await import('./structuralInspection');

  const summary = buildModeComparisonSummary(
    {},
    [
      {
        id: 'r1',
        timestamp: 2000,
        challengeMode: 'student',
        magnitude: 7.4,
        score: 92,
        rank: 'S',
        survivedTime: 110,
        npcsSaved: 6,
        npcsTotal: 6,
        completed: true,
      },
      {
        id: 'r2',
        timestamp: 1000,
        challengeMode: 'student',
        magnitude: 7.4,
        score: 75,
        rank: 'B',
        survivedTime: 140,
        npcsSaved: 4,
        npcsTotal: 6,
        completed: false,
      },
    ],
  );
  const studentRow = summary.modeRows.find((r) => r.modeId === 'student');
  assert.ok(studentRow);
  assert.equal(studentRow.runs, 2);
  assert.equal(studentRow.completions, 1);
  assert.equal(studentRow.winRatePct, 50);
  assert.equal(studentRow.bestScore, 92);
  assert.equal(studentRow.bestTime, 110);

  const safeOnly = evaluateStructuralInspection(
    { safe_wall: 'safe' },
    [
      {
        id: 'safe_wall',
        areaLabel: 'Dinding',
        title: 'Retak Rambut',
        symptom: 'Retak plester tipis',
        expectedCondition: 'safe',
        explanation: 'Aman',
        visualKind: 'hairline_plaster',
      },
    ],
  );
  assert.equal(safeOnly.verdict, 'layak');
  assert.equal(safeOnly.verdictTitle.includes('Dilarang'), false);
  assert.match(safeOnly.verdictTitle, /Layak/i);
});

