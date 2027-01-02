import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildHouseResultTimeline,
  buildTsunamiResultTimeline,
  computeNonOverlappingHudOffsets,
  isSplashReadyToComplete,
  resolveInitialTargetMagnitude,
  resolveRankGradeLabel,
  resolveTimelineLocationLabel,
  shouldIgnoreSceneKeyShortcut,
  verifySplashAssetSafety,
} from './uiGuards';
import type { SafetyRank } from './earthquakeEngine';
import { RadioAlertSystem, type RadioSubtitle } from '../utils/radioAlert';
import { EarthquakeAudioEngine } from '../utils/audioEngine';
import { TsunamiAudioEngine } from '../utils/tsunamiAudio';

test('SafetyRank preserves rank B and resolves distinct Indonesian grade labels', () => {
  const ranks: SafetyRank[] = ['S', 'A', 'B', 'C'];
  const labels = ranks.map((r) => resolveRankGradeLabel(r));
  assert.deepEqual(labels, ['Sangat Aman', 'Aman & Sigap', 'Cukup Aman', 'Perlu Latihan']);
});

test('resolveInitialTargetMagnitude preserves saved magnitude in Mode Sekolah on reload', () => {
  const restored = resolveInitialTargetMagnitude({
    challengeMode: 'student',
    urlModeParam: null,
    urlGradeParam: null,
    studentGrade: 'sd',
    savedMagnitudeRaw: '8.2',
  });
  assert.equal(restored, 8.2);

  const fallback = resolveInitialTargetMagnitude({
    challengeMode: 'student',
    urlModeParam: null,
    urlGradeParam: null,
    studentGrade: 'sd',
    savedMagnitudeRaw: null,
  });
  assert.equal(fallback, 6.0);

  const tsunamiSnap = resolveInitialTargetMagnitude({
    challengeMode: 'tsunami',
    urlModeParam: null,
    urlGradeParam: null,
    studentGrade: 'smp',
    savedMagnitudeRaw: '6.0',
  });
  assert.ok(tsunamiSnap >= 7.4);
});

test('resolveTimelineLocationLabel maps each simulation mode to its proper location tag', () => {
  assert.equal(
    resolveTimelineLocationLabel({ isStudent: false, isTsunami: true, isHouse: false, floor: 'floor1' }),
    'Pesisir',
  );
  assert.equal(
    resolveTimelineLocationLabel({ isStudent: false, isTsunami: false, isHouse: true, floor: 'floor1' }),
    'Rumah',
  );
  assert.equal(
    resolveTimelineLocationLabel({ isStudent: true, isTsunami: false, isHouse: false, floor: 'floor1' }),
    'Sekolah',
  );
  assert.equal(
    resolveTimelineLocationLabel({ isStudent: false, isTsunami: false, isHouse: false, floor: 'floor5' }),
    'Lt. 5',
  );
});

test('buildTsunamiResultTimeline produces chronological non-empty events for results screen', () => {
  const events = buildTsunamiResultTimeline({
    elapsedSimSec: 120,
    magnitude: 8.2,
    completed: true,
    maxElevationM: 28,
    taskNpcsSaved: 4,
    taskNpcsTotal: 6,
    quizCorrect: 2,
    quizTotal: 3,
    breakerCut: true,
    protectedDuringQuake: false,
  });
  assert.ok(events.length >= 4);
  for (let i = 1; i < events.length; i += 1) {
    assert.ok(events[i].timeSec >= events[i - 1].timeSec);
  }
  assert.ok(events.some((e) => e.kind === 'mistake'));
  assert.ok(events.some((e) => e.kind === 'milestone'));
});

test('buildHouseResultTimeline produces chronological non-empty events for Mode Rumah results', () => {
  const events = buildHouseResultTimeline({
    elapsedSec: 95,
    peakMagnitude: 7.4,
    completed: true,
    dropCoverHeld: true,
    gasClosed: true,
    mcbTripped: false,
    bagPicked: true,
    bagEssentialCount: 4,
    familySaved: 4,
    familyTotal: 4,
    stoveFireOut: true,
    hasStoveFire: true,
  });
  assert.ok(events.length >= 4);
  for (let i = 1; i < events.length; i += 1) {
    assert.ok(events[i].timeSec >= events[i - 1].timeSec);
  }
  assert.ok(events.some((e) => e.id === 'hs_utilities' && e.kind === 'mistake'));
  assert.ok(events.some((e) => e.id === 'hs_finish' && e.kind === 'milestone'));
});

test('shouldIgnoreSceneKeyShortcut blocks scene shortcuts when overlay dialog or form input is active', () => {
  assert.equal(shouldIgnoreSceneKeyShortcut({ hasOpenDialog: true, isFormControl: false }), true);
  assert.equal(shouldIgnoreSceneKeyShortcut({ hasOpenDialog: false, isFormControl: true }), true);
  assert.equal(shouldIgnoreSceneKeyShortcut({ hasOpenDialog: false, isFormControl: false }), false);
});

test('isSplashReadyToComplete strictly blocks completion until minDuration elapsed and allLoaded is true', () => {
  assert.equal(isSplashReadyToComplete(1500, 4000, true, 1.0), false);
  assert.equal(isSplashReadyToComplete(4000, 4000, true, 1.0), true);
  assert.equal(isSplashReadyToComplete(4500, 4000, false, 0.8), false);
  assert.equal(isSplashReadyToComplete(5000, 4000, false, 0.75), false);
  assert.equal(isSplashReadyToComplete(6500, 4000, false, 0.1), false);
  assert.equal(isSplashReadyToComplete(18000, 4000, false, 0.99), false);
  assert.equal(isSplashReadyToComplete(18000, 4000, true, 1.0), true);
  assert.equal(isSplashReadyToComplete(18000, 4000, true, 0.98), false);
});

test('verifySplashAssetSafety blocks incomplete character, prop, env, stage, or ratio states', () => {
  const validProgress = {
    modeGroup: 'building' as const,
    loaded: 50,
    total: 50,
    ratio: 1,
    charsLoaded: 18,
    charsTotal: 18,
    envLoaded: 10,
    envTotal: 10,
    propsLoaded: 20,
    propsTotal: 20,
    stages: {
      structure: true,
      environment: true,
      props: true,
      characters: true,
    },
    allLoaded: true,
  };

  assert.equal(verifySplashAssetSafety(validProgress), true);
  assert.equal(isSplashReadyToComplete(4000, 4000, true, 1, validProgress), true);
  assert.equal(isSplashReadyToComplete(3900, 4000, true, 1, validProgress), false);

  assert.equal(verifySplashAssetSafety({ ...validProgress, allLoaded: false }), false);
  assert.equal(verifySplashAssetSafety({ ...validProgress, ratio: 0.99 }), false);
  assert.equal(verifySplashAssetSafety({ ...validProgress, loaded: 49 }), false);
  assert.equal(verifySplashAssetSafety({ ...validProgress, charsLoaded: 17 }), false);
  assert.equal(verifySplashAssetSafety({ ...validProgress, charsTotal: 0, charsLoaded: 0 }), false);
  assert.equal(verifySplashAssetSafety({ ...validProgress, propsLoaded: 19 }), false);
  assert.equal(verifySplashAssetSafety({ ...validProgress, envLoaded: 9 }), false);
  assert.equal(
    verifySplashAssetSafety({
      ...validProgress,
      stages: { ...validProgress.stages, structure: false },
    }),
    false,
  );
  assert.equal(
    verifySplashAssetSafety({
      ...validProgress,
      stages: { ...validProgress.stages, props: false },
    }),
    false,
  );
  assert.equal(
    isSplashReadyToComplete(10000, 4000, true, 1, {
      ...validProgress,
      charsLoaded: 17,
    }),
    false,
  );
});

test('RadioAlertSystem setPaused clears queued broadcasts cleanly on pause and drains on resume', () => {
  const subtitles: RadioSubtitle[] = [];
  const radio = new RadioAlertSystem((sub) => subtitles.push(sub));
  radio.setMuted(true);
  radio.setPaused(true);
  radio.broadcast('Pesan saat jeda', 'info', 'squelch', 3000);
  assert.equal(radio.getQueueLength(), 1);
  // Pausing again clears queued items so stale messages do not leak
  radio.setPaused(true);
  assert.equal(radio.getQueueLength(), 0);
  assert.equal(subtitles[subtitles.length - 1]?.active, false);

  // Queue while paused, then unpause -> drains immediately
  radio.broadcast('Pesan setelah lanjut', 'warning', 'squelch', 3000);
  assert.equal(radio.getQueueLength(), 1);
  radio.setPaused(false);
  assert.equal(radio.getQueueLength(), 0);
  assert.equal(subtitles[subtitles.length - 1]?.active, true);
  assert.equal(subtitles[subtitles.length - 1]?.text, 'Pesan setelah lanjut');
  radio.dispose();
});

test('EarthquakeAudioEngine and TsunamiAudioEngine handle pause, stopAll, and reset safely', () => {
  const eqAudio = new EarthquakeAudioEngine();
  eqAudio.setPaused(true);
  eqAudio.setPaused(true);
  eqAudio.stopAll(false);
  eqAudio.setPaused(false);
  eqAudio.setMuted(true);
  assert.equal(eqAudio.isMuted(), true);
  eqAudio.dispose();

  const tsAudio = new TsunamiAudioEngine();
  tsAudio.pause();
  tsAudio.reset();
  tsAudio.setMuted(true);
  tsAudio.dispose();
});

test('evaluateEarnedBadges prevents false-positive badges on failed or non-building runs', async () => {
  const { evaluateEarnedBadges } = await import('./progression');
  const baseStats = {
    scenarioId: 'campaign' as const,
    survivedTime: 180,
    peakMagnitude: 7.4,
    shelterAccuracy: 100,
    damageTaken: 0,
    hitsTaken: 0,
    finalHealth: 100,
    finalFocus: 95,
    minFocus: 80,
    completed: false,
    safetyScore: 32,
    safetyRank: 'C' as const,
    safetyGrade: 'Perlu Latihan',
    npcsSaved: 4,
    npcsTotal: 6,
    hazardsCleared: 2,
    hazardsTotal: 3,
    workTasksCompleted: 4,
    reachedFloor: 'floor1' as const,
    checklist: {
      dropCoverHold: true,
      stayedInsideDuringPeak: true,
      protectedDuringAftershock: true,
      avoidedElevator: true,
      neutralizedHazards: true,
      rescuedSurvivors: true,
      reachedAssemblyPoint: false,
    },
    decisionLog: [],
    quizCorrect: 2,
    quizTotal: 2,
    timeline: [],
    splitTimes: [],
  };

  // Failed Tsunami run with 2/2 quizzes must NOT earn quiz_master
  const failedTsunamiBadges = evaluateEarnedBadges(baseStats, 'tsunami', 7.4);
  assert.equal(failedTsunamiBadges.includes('quiz_master'), false);
  assert.equal(failedTsunamiBadges.includes('sharp_inspector'), false);

  // Completed House run must NOT earn building-only no_elevator or sharp_inspector
  const houseCompletedBadges = evaluateEarnedBadges(
    {
      ...baseStats,
      completed: true,
      safetyScore: 92,
      safetyRank: 'S',
      safetyGrade: 'Sangat Aman',
      checklist: { ...baseStats.checklist, reachedAssemblyPoint: true },
    },
    'house',
    7.4,
  );
  assert.equal(houseCompletedBadges.includes('no_elevator'), false);
  assert.equal(houseCompletedBadges.includes('sharp_inspector'), false);
  assert.equal(houseCompletedBadges.includes('quiz_master'), true);

  // Completed Normal building run earns quiz_master, no_elevator, and sharp_inspector
  const buildingCompletedBadges = evaluateEarnedBadges(
    {
      ...baseStats,
      completed: true,
      safetyScore: 92,
      safetyRank: 'S',
      safetyGrade: 'Sangat Aman',
      checklist: { ...baseStats.checklist, reachedAssemblyPoint: true },
    },
    'normal',
    7.4,
  );
  assert.equal(buildingCompletedBadges.includes('no_elevator'), true);
  assert.equal(buildingCompletedBadges.includes('sharp_inspector'), true);
  assert.equal(buildingCompletedBadges.includes('quiz_master'), true);
});

test('buildAdaptivePostRunQuiz adapts copy for tsunami, house, student, and building modes', async () => {
  const { buildAdaptivePostRunQuiz } = await import('./adaptiveQuiz');
  const failedBase = {
    scenarioId: 'campaign' as const,
    survivedTime: 140,
    peakMagnitude: 8.2,
    shelterAccuracy: 60,
    damageTaken: 60,
    hitsTaken: 3,
    finalHealth: 40,
    finalFocus: 55,
    minFocus: 40,
    completed: false,
    safetyScore: 45,
    safetyRank: 'C' as const,
    safetyGrade: 'Perlu Latihan',
    npcsSaved: 1,
    npcsTotal: 6,
    hazardsCleared: 1,
    hazardsTotal: 3,
    workTasksCompleted: 0,
    reachedFloor: 'floor1' as const,
    checklist: {
      dropCoverHold: true,
      stayedInsideDuringPeak: true,
      protectedDuringAftershock: true,
      avoidedElevator: true,
      neutralizedHazards: true,
      rescuedSurvivors: false,
      reachedAssemblyPoint: false,
    },
    decisionLog: [],
    quizCorrect: 1,
    quizTotal: 3,
    timeline: [],
    splitTimes: [],
  };

  const tsunamiQuiz = buildAdaptivePostRunQuiz({ ...failedBase, challengeMode: 'tsunami' });
  assert.equal(tsunamiQuiz.length, 3);
  assert.ok(tsunamiQuiz.some((q) => /bukit aman|pesisir|warga/i.test(q.question)));

  const houseQuiz = buildAdaptivePostRunQuiz({ ...failedBase, challengeMode: 'house' });
  assert.equal(houseQuiz.length, 3);
  assert.ok(houseQuiz.some((q) => /keluarga|rumah|halaman/i.test(q.question)));

  const studentQuiz = buildAdaptivePostRunQuiz({ ...failedBase, challengeMode: 'student' });
  assert.equal(studentQuiz.length, 3);
  assert.ok(studentQuiz.some((q) => /teman|sekolah|lapangan/i.test(q.question)));
});

test('All quiz banks and structural checks across all 4 modes have valid options and answers', async () => {
  const { FLOOR_QUIZ_BANK, STUDENT_QUIZ_BANK } = await import('./earthquakeEngine');
  const { TSUNAMI_QUIZ_BANK, TSUNAMI_QUIZ_VARIANTS } = await import('./tsunamiEngine');
  const { HOUSE_QUIZ_BANK, HOUSE_QUIZ_VARIANTS } = await import('./houseEngine');
  const { SCHOOL_STRUCTURAL_CHECKS } = await import('./structuralInspection');

  const checkQuiz = (
    label: string,
    q: { title: string; question: string; options: readonly string[]; correctIndex: number; explanation: string },
  ) => {
    assert.ok(q.title.trim().length > 0, `${label}: empty title`);
    assert.ok(q.question.trim().length > 0, `${label}: empty question`);
    assert.equal(q.options.length, 3, `${label}: expected 3 options`);
    assert.ok(
      Number.isInteger(q.correctIndex) && q.correctIndex >= 0 && q.correctIndex < q.options.length,
      `${label}: invalid correctIndex ${q.correctIndex}`,
    );
    const uniqueOpts = new Set(q.options.map((o) => o.trim().toLowerCase()));
    assert.equal(uniqueOpts.size, 3, `${label}: duplicate or empty options`);
    assert.ok(q.explanation.trim().length > 0, `${label}: empty explanation`);
  };

  for (const [floor, q] of Object.entries(FLOOR_QUIZ_BANK)) {
    checkQuiz(`FLOOR_QUIZ_BANK.${floor}`, q);
  }
  for (const [grade, stages] of Object.entries(STUDENT_QUIZ_BANK)) {
    for (const [stage, q] of Object.entries(stages)) {
      checkQuiz(`STUDENT_QUIZ_BANK.${grade}.${stage}`, q);
    }
  }
  for (const q of TSUNAMI_QUIZ_BANK) {
    checkQuiz(`TSUNAMI_QUIZ_BANK.${q.id}`, q);
  }
  for (const [id, list] of Object.entries(TSUNAMI_QUIZ_VARIANTS)) {
    list.forEach((q, idx) => checkQuiz(`TSUNAMI_QUIZ_VARIANTS.${id}[${idx}]`, q));
  }
  for (const q of HOUSE_QUIZ_BANK) {
    checkQuiz(`HOUSE_QUIZ_BANK.${q.id}`, q);
  }
  for (const [id, list] of Object.entries(HOUSE_QUIZ_VARIANTS)) {
    list.forEach((q, idx) => checkQuiz(`HOUSE_QUIZ_VARIANTS.${id}[${idx}]`, q));
  }
  assert.ok(SCHOOL_STRUCTURAL_CHECKS.length >= 4);
  for (const item of SCHOOL_STRUCTURAL_CHECKS) {
    assert.ok(item.id.trim().length > 0);
    assert.ok(item.zoneName.trim().length > 0);
    assert.ok(item.observation.trim().length > 0);
    assert.ok(item.explanation.trim().length > 0);
    assert.ok(['safe', 'minor_repair', 'unsafe'].includes(item.expectedCondition));
  }
});

test('disposeSceneResources preserves __sharedCache geometries and materials while disposing local resources once', async () => {
  const { disposeSceneResources } = await import('./renderPerf');
  let sharedGeoDisposed = 0;
  let sharedMatDisposed = 0;
  let localGeoDisposed = 0;
  let localMatDisposed = 0;
  let localArrayMatDisposed = 0;

  const sharedGeo = {
    userData: { __sharedCache: true },
    dispose: () => {
      sharedGeoDisposed += 1;
    },
  };
  const sharedMat = {
    userData: { __sharedCache: true },
    dispose: () => {
      sharedMatDisposed += 1;
    },
  };
  const localGeo = {
    dispose: () => {
      localGeoDisposed += 1;
    },
  };
  const localMat = {
    dispose: () => {
      localMatDisposed += 1;
    },
  };
  const localArrayMat = {
    dispose: () => {
      localArrayMatDisposed += 1;
    },
  };

  const nodes = [
    { geometry: sharedGeo, material: sharedMat, traverse: () => {} },
    { geometry: localGeo, material: [sharedMat, localArrayMat], traverse: () => {} },
    { geometry: localGeo, material: localMat, traverse: () => {} },
  ];

  const stats = disposeSceneResources({
    traverse: (cb) => {
      for (const node of nodes) cb(node);
    },
  });

  assert.equal(sharedGeoDisposed, 0);
  assert.equal(sharedMatDisposed, 0);
  assert.equal(localGeoDisposed, 1);
  assert.equal(localMatDisposed, 1);
  assert.equal(localArrayMatDisposed, 1);
  assert.deepEqual(stats, { geometries: 1, materials: 2 });
});

test('Deep-audit UI, cache, audio, and Tsunami hazard guards are present', async () => {
  const { readFileSync } = await import('node:fs');
  const polyHavenSrc = readFileSync('src/utils/polyHavenLoader.ts', 'utf8');
  const rocketboxSrc = readFileSync('src/game/rocketboxLoader.ts', 'utf8');
  const hudSrc = readFileSync('src/components/HUD.tsx', 'utf8');
  const guideSrc = readFileSync('src/components/EvacuationGuideModal.tsx', 'utf8');
  const houseSrc = readFileSync('src/components/HouseScene.tsx', 'utf8');
  const tsunamiEngineSrc = readFileSync('src/game/tsunamiEngine.ts', 'utf8');
  const tsunamiSrc = readFileSync('src/components/TsunamiScene.tsx', 'utf8');
  const appSrc = readFileSync('src/App.tsx', 'utf8');
  const cueAudio = await import('../utils/npcCueAudio');

  assert.match(polyHavenSrc, /__sharedCache\s*=\s*true/);
  assert.match(rocketboxSrc, /__sharedCache\s*=\s*true/);
  assert.match(hudSrc, /quizAnsweredRef\.current\s*=\s*true/);
  assert.match(hudSrc, /Benar! Hebat\./);
  assert.match(guideSrc, /target\?\.closest\?\.\('button, a, input, select, textarea'\)/);
  assert.match(houseSrc, /data-testid="house-context-lost-overlay"/);
  assert.match(tsunamiEngineSrc, /isTsunamiBreakerRequired\(params\.magnitude\)/);
  assert.match(tsunamiEngineSrc, /TSUNAMI_QUIZ_BANK\.length\s*\+\s*\(breakerRequired \? 1 : 0\)/);
  assert.match(tsunamiSrc, /computeTsunamiHazardCounts\(/);
  assert.match(appSrc, /computeTsunamiHazardCounts\(/);
  assert.equal(typeof cueAudio.resetNpcCueAudio, 'function');
  assert.doesNotThrow(() => {
    cueAudio.setNpcCueAudioMuted(true);
    cueAudio.resetNpcCueAudio();
    cueAudio.setNpcCueAudioMuted(false);
  });
});

test('3D cracks, glass shard fans, arc anchors, shared crack caches, slope pitch, and framed art remain aligned', async () => {
  const { readFileSync } = await import('node:fs');
  const floorBuildersSrc = readFileSync('src/game/floorBuilders.ts', 'utf8');
  const envFxSrc = readFileSync('src/utils/environmentalFx.ts', 'utf8');
  const schoolBuilderSrc = readFileSync('src/game/schoolBuilder.ts', 'utf8');
  const sceneBuildersSrc = readFileSync('src/game/sceneBuilders.ts', 'utf8');
  const gameSceneSrc = readFileSync('src/components/GameScene.tsx', 'utf8');
  const schoolSceneSrc = readFileSync('src/components/SchoolScene.tsx', 'utf8');
  const houseSceneSrc = readFileSync('src/components/HouseScene.tsx', 'utf8');
  const tsunamiSceneSrc = readFileSync('src/components/TsunamiScene.tsx', 'utf8');

  // Shared floor crack textures and materials must be protected from scene disposal
  assert.match(floorBuildersSrc, /tex\.userData\.__sharedCache\s*=\s*true/);
  assert.match(floorBuildersSrc, /mat\.userData\.__sharedCache\s*=\s*true/);

  // Short-circuit arcs must follow randomized panel/breaker positions after applyTaskLayout
  assert.match(envFxSrc, /setSourcePosition:\s*\(id:\s*string,\s*x:\s*number,\s*y:\s*number,\s*z:\s*number\)\s*=>\s*void/);
  assert.match(gameSceneSrc, /buildingArcs\.setSourcePosition\(\s*'f4_breaker_arc'/);
  assert.match(schoolSceneSrc, /schoolArcs\.setSourcePosition\(\s*'sch_power_arc'/);

  // School corridor glass shard fan must mirror cleanly around z=0 when schoolGlassSide === 'south'
  assert.match(
    schoolBuilderSrc,
    /if\s*\(variant\.schoolGlassSide\s*===\s*'south'\)\s*\{[\s\S]*?corridorGlassFan\.position\.set\(0,\s*0,\s*0\);[\s\S]*?corridorGlassFan\.scale\.z\s*=\s*-1;/,
  );

  // Floor 5 glass crack overlays and LineSegments must sit flush on the glass pane (f5MinZ - 0.04)
  assert.match(sceneBuildersSrc, /windowCrackMesh\.position\.set\(0,\s*0,\s*f5MinZ\s*-\s*0\.01\)/);
  assert.match(sceneBuildersSrc, /const\s+f5WinZ\s*=\s*f5MinZ\s*-\s*0\.015/);

  // Tsunami road crack pitch must align uphill (+ slopePitch), not inverted
  assert.match(tsunamiSceneSrc, /rotX:\s*-Math\.PI\s*\/\s*2\s*\+\s*slopePitch/);

  // Ensure previously floating / doorway-spanning / cutaway-wall cracks do not regress
  const gameCracksBlock = gameSceneSrc.match(/const buildingCracks = createStructuralCrackSystem\([\s\S]*?\);/)?.[0] ?? '';
  assert.ok(gameCracksBlock.length > 0, 'buildingCracks block missing');
  assert.doesNotMatch(gameCracksBlock, /z:\s*-3\.45/);
  assert.doesNotMatch(gameCracksBlock, /z:\s*3\.72/);
  assert.doesNotMatch(gameCracksBlock, /z:\s*3\.45/);

  const schoolCracksBlock = schoolSceneSrc.match(/const schoolCracks = createStructuralCrackSystem\([\s\S]*?\);/)?.[0] ?? '';
  assert.ok(schoolCracksBlock.length > 0, 'schoolCracks block missing');
  assert.doesNotMatch(schoolCracksBlock, /z:\s*-5\.45/);
  assert.doesNotMatch(schoolCracksBlock, /z:\s*1\.85/);
  assert.doesNotMatch(schoolCracksBlock, /z:\s*-1\.85/);

  const houseCracksBlock = houseSceneSrc.match(/const houseCracks = createStructuralCrackSystem\([\s\S]*?\);/)?.[0] ?? '';
  assert.ok(houseCracksBlock.length > 0, 'houseCracks block missing');
  assert.doesNotMatch(houseCracksBlock, /z:\s*-0\.4\b/);
  assert.doesNotMatch(houseCracksBlock, /z:\s*5\.32\b/);

  // Floor 5 framed artwork must not be clobbered by an undersized hanging_picture_frame_01 swap
  assert.doesNotMatch(gameSceneSrc, /swapGroupWithModel\(\s*office\.framedArtInner\s*,/);
});

test('computeNonOverlappingHudOffsets prevents waypoint, panic card, and speech bubble collisions', () => {
  // Overlapping waypoint & panic card in open center -> lifts panic above higher waypoint anchor
  const desk = computeNonOverlappingHudOffsets({
    waypoint: { x: 0.5, y: 0.48, onScreen: true, visible: true },
    panic: { x: 0.52, y: 0.54, onScreen: true, visible: true, npcId: 'ts_task_1' },
    bubble: null,
    isTouchDevice: false,
    isCompactLandscape: false,
  });
  assert.equal(desk.dockPanicBottom, false);
  assert.equal(desk.panicAnchorY, 0.48);
  assert.ok(desk.panicLiftPx >= 28, `Expected desktop lift >= 28, got ${desk.panicLiftPx}`);

  // Overlapping waypoint & panic card right under desktop top-right minimap -> docks cleanly bottom-left
  const minimapCorner = computeNonOverlappingHudOffsets({
    waypoint: { x: 0.84, y: 0.31, onScreen: true, visible: true },
    panic: { x: 0.84, y: 0.35, onScreen: true, visible: true, npcId: 'ts_task_1' },
    bubble: null,
    isTouchDevice: false,
    isCompactLandscape: false,
  });
  assert.equal(minimapCorner.dockPanicBottom, true);

  // Overlapping waypoint & panic card on compact landscape -> docks panic bottom
  const land = computeNonOverlappingHudOffsets({
    waypoint: { x: 0.5, y: 0.5, onScreen: true, visible: true },
    panic: { x: 0.52, y: 0.49, onScreen: true, visible: true, npcId: 'ts_task_1' },
    bubble: null,
    isTouchDevice: true,
    isCompactLandscape: true,
  });
  assert.equal(land.dockPanicBottom, true);

  // Same NPC showing both panic card and speech bubble -> docks panic to keep bubble clear
  const sameNpc = computeNonOverlappingHudOffsets({
    waypoint: null,
    panic: { x: 0.45, y: 0.45, onScreen: true, visible: true, npcId: 'ts_task_2' },
    bubble: { x: 0.45, y: 0.42, onScreen: true, visible: true, npcId: 'ts_task_2' },
    isTouchDevice: false,
    isCompactLandscape: false,
  });
  assert.equal(sameNpc.dockPanicBottom, true);
  assert.equal(sameNpc.dockBubbleBottom, false);

  // Well-separated elements -> stay at 0 lift without docking
  const far = computeNonOverlappingHudOffsets({
    waypoint: { x: 0.2, y: 0.3, onScreen: true, visible: true },
    panic: { x: 0.78, y: 0.65, onScreen: true, visible: true, npcId: 'ts_task_3' },
    bubble: { x: 0.5, y: 0.22, onScreen: true, visible: true, npcId: 'ts_task_4' },
    isTouchDevice: false,
    isCompactLandscape: false,
  });
  assert.equal(far.panicLiftPx, 0);
  assert.equal(far.bubbleLiftPx, 0);
  assert.equal(far.dockPanicBottom, false);
  assert.equal(far.dockBubbleBottom, false);
});

