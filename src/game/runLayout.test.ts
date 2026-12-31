import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BUILDING_DOORWAY_EXCLUSIONS,
  BUILDING_NPC_SPAWN_POOLS,
  BUILDING_TASK_SLOT_POOLS,
  SCHOOL_DOORWAY_EXCLUSIONS,
  SCHOOL_NPC_SPAWN_POOLS,
  SCHOOL_TASK_SLOT_POOLS,
  createSeededRng,
  generateRunLayout,
  isPointInRect,
} from './runLayout';
import {
  K3_BADGES,
  appendRunHistory,
  buildModeComparisonSummary,
  buildRecordKey,
  evaluateEarnedBadges,
  pickRunQuiz,
  recordRunResult,
  recordSplitPoint,
  type RunHistoryEntry,
} from './progression';
import {
  computeMagnitudeRumbleParams,
  computeEvacuationSirenParams,
  computeLightRubbleGrain,
  computeNpcPanicVocalParams,
} from '../utils/audioEngine';
import * as THREE from 'three';
import { stepDynamicScatterProp, type DynamicScatterProp } from './quakeDamageSystem';
import type { FloorId, RunStats } from './earthquakeEngine';

const BUILDING_TASK_FLOORS: Record<keyof typeof BUILDING_TASK_SLOT_POOLS, FloorId> = {
  floor5GasValve: 'floor5',
  floor5PowerPanel: 'floor5',
  floor5LiftLock: 'floor5',
  floor4Breaker: 'floor4',
  floor4Ups: 'floor4',
  floor4Alarm: 'floor4',
  floor3Stove: 'floor3',
  floor3Valve: 'floor3',
  floor3SpillMark: 'floor3',
  floor2Extinguisher: 'floor2',
  floor2Mcb: 'floor2',
  floor2Latch: 'floor2',
  floor1DoorRelease: 'floor1',
  floor1GoBag: 'floor1',
  floor1WireBarrier: 'floor1',
};

test('all curated building task slots stay strictly clear of doorway mouths', () => {
  for (const [taskKey, pool] of Object.entries(BUILDING_TASK_SLOT_POOLS)) {
    const floor = BUILDING_TASK_FLOORS[taskKey as keyof typeof BUILDING_TASK_SLOT_POOLS];
    const exclusions = BUILDING_DOORWAY_EXCLUSIONS[floor];
    for (const slot of pool) {
      for (const door of exclusions) {
        assert.equal(
          isPointInRect(slot.x, slot.z, door),
          false,
          `Building task ${taskKey} (${slot.x}, ${slot.z}) clips doorway ${door.id}`,
        );
        if (slot.anchorX !== undefined && slot.anchorZ !== undefined) {
          assert.equal(
            isPointInRect(slot.anchorX, slot.anchorZ, door),
            false,
            `Building task anchor ${taskKey} (${slot.anchorX}, ${slot.anchorZ}) clips doorway ${door.id}`,
          );
        }
      }
    }
  }
});

test('all curated building & school NPC spawns stay strictly clear of doorways', () => {
  for (const [npcId, pool] of Object.entries(BUILDING_NPC_SPAWN_POOLS)) {
    for (const slot of pool) {
      const exclusions = BUILDING_DOORWAY_EXCLUSIONS[slot.floor];
      for (const door of exclusions) {
        assert.equal(
          isPointInRect(slot.x, slot.z, door),
          false,
          `Building NPC ${npcId} (${slot.x}, ${slot.z}) clips doorway ${door.id}`,
        );
      }
    }
  }

  for (const [taskKey, pool] of Object.entries(SCHOOL_TASK_SLOT_POOLS)) {
    for (const slot of pool) {
      for (const door of SCHOOL_DOORWAY_EXCLUSIONS) {
        assert.equal(
          isPointInRect(slot.x, slot.z, door),
          false,
          `School task ${taskKey} (${slot.x}, ${slot.z}) clips doorway ${door.id}`,
        );
        if (slot.anchorX !== undefined && slot.anchorZ !== undefined) {
          assert.equal(
            isPointInRect(slot.anchorX, slot.anchorZ, door),
            false,
            `School task anchor ${taskKey} (${slot.anchorX}, ${slot.anchorZ}) clips doorway ${door.id}`,
          );
        }
      }
    }
  }

  for (const [npcId, pool] of Object.entries(SCHOOL_NPC_SPAWN_POOLS)) {
    for (const slot of pool) {
      for (const door of SCHOOL_DOORWAY_EXCLUSIONS) {
        assert.equal(
          isPointInRect(slot.x, slot.z, door),
          false,
          `School NPC ${npcId} (${slot.x}, ${slot.z}) clips doorway ${door.id}`,
        );
      }
    }
  }
});

test('generateRunLayout is deterministic per seed, varies across seeds, and avoids NPC overlaps', () => {
  const a1 = generateRunLayout(123456);
  const a2 = generateRunLayout(123456);
  assert.deepEqual(a1, a2);

  const distinctSignatures = new Set<string>();
  for (let s = 1; s <= 24; s++) {
    const layout = generateRunLayout(s * 7919);
    distinctSignatures.add(
      `${layout.buildingTasks.floor5GasValve.x}|${layout.buildingNpcs['npc-1'].x}|${layout.schoolTasks.powerPanel.x}|${layout.schoolNpcs['npc-6'].x}|${layout.microEvents.earlyFlickerFloor}`,
    );
    // Floor 2 hosts both npc-4 and npc-6: verify they never overlap
    const d2 = Math.hypot(
      layout.buildingNpcs['npc-4'].x - layout.buildingNpcs['npc-6'].x,
      layout.buildingNpcs['npc-4'].z - layout.buildingNpcs['npc-6'].z,
    );
    assert.ok(d2 >= 1.1, `Floor 2 NPCs too close: ${d2}`);

    // School UKS hosts both npc-4 and uksBag: verify clear spacing
    const dUks = Math.hypot(
      layout.schoolNpcs['npc-4'].x - layout.schoolTasks.uksBag.x,
      layout.schoolNpcs['npc-4'].z - layout.schoolTasks.uksBag.z,
    );
    assert.ok(dUks >= 1.0, `School UKS npc-4 and bag too close: ${dUks}`);
  }
  assert.ok(distinctSignatures.size >= 5, `Expected varied layouts across seeds, got ${distinctSignatures.size}`);
});

test('progression records track personal best per mode/magnitude and evaluate K3 badges', () => {
  const kBlackout = buildRecordKey('blackout', 9.1);
  assert.equal(kBlackout, 'blackout_M9.1');
  const kStudent = buildRecordKey('student', 6.0, 'smp');
  assert.equal(kStudent, 'student_smp_M6.0');

  const first = recordRunResult({}, kBlackout, 78, 220, true);
  assert.equal(first.isNewBestScore, true);
  assert.equal(first.isNewBestTime, true);
  assert.equal(first.next[kBlackout].bestScore, 78);
  assert.equal(first.next[kBlackout].bestTime, 220);

  const worse = recordRunResult(first.next, kBlackout, 70, 260, true);
  assert.equal(worse.isNewBestScore, false);
  assert.equal(worse.isNewBestTime, false);
  assert.equal(worse.next[kBlackout].bestScore, 78);
  assert.equal(worse.next[kBlackout].bestTime, 220);

  const faster = recordRunResult(worse.next, kBlackout, 95, 195, true);
  assert.equal(faster.isNewBestScore, true);
  assert.equal(faster.isNewBestTime, true);
  assert.equal(faster.next[kBlackout].bestTime, 195);

  const stats: RunStats = {
    scenarioId: 'campaign',
    survivedTime: 195,
    peakMagnitude: 9.1,
    shelterAccuracy: 95,
    damageTaken: 10,
    hitsTaken: 1,
    finalHealth: 90,
    finalFocus: 85,
    minFocus: 70,
    completed: true,
    safetyScore: 98,
    safetyRank: 'S',
    safetyGrade: 'Siaga Utama',
    npcsSaved: 6,
    npcsTotal: 6,
    hazardsCleared: 15,
    hazardsTotal: 15,
    workTasksCompleted: 3,
    reachedFloor: 'floor1',
    quizCorrect: 4,
    quizTotal: 4,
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
  };
  const earned = evaluateEarnedBadges(stats, 'blackout', 9.1);
  assert.equal(earned.length, 8);
  const tsunamiEarned = evaluateEarnedBadges(stats, 'tsunami', 9.1);
  assert.ok(tsunamiEarned.includes('tsunami_hill_safe'));
  assert.ok(tsunamiEarned.includes('tsunami_6_rescued'));
  assert.ok(tsunamiEarned.includes('tsunami_m91_survivor'));
  assert.equal(K3_BADGES.length, 14);
});

test('pickRunQuiz returns valid shuffled quiz options preserving correct answer index', () => {
  const rng = createSeededRng(4242);
  for (const floor of ['floor5', 'floor4', 'floor3', 'floor2', 'floor1'] as FloorId[]) {
    const q = pickRunQuiz(floor, false, 'sd', rng);
    assert.equal(q.options.length, 3);
    assert.ok(q.correctIndex >= 0 && q.correctIndex <= 2);
    assert.ok(q.options[q.correctIndex].length > 5);
  }
  for (const grade of ['sd', 'smp', 'sma'] as const) {
    const sq = pickRunQuiz('floor5', true, grade, rng);
    assert.equal(sq.options.length, 3);
    assert.ok(sq.correctIndex >= 0 && sq.correctIndex <= 2);
  }
});

test('computeMagnitudeRumbleParams scales monotonically with magnitude and stays silent at zero intensity', () => {
  const calm = computeMagnitudeRumbleParams(9.1, 0);
  assert.equal(calm.oscGain, 0);
  assert.equal(calm.brownGain, 0);
  assert.equal(calm.deepGain, 0);

  const m0 = computeMagnitudeRumbleParams(0, 0.7);
  const m4 = computeMagnitudeRumbleParams(4.0, 0.7);
  const m6 = computeMagnitudeRumbleParams(6.0, 0.7);
  const m9 = computeMagnitudeRumbleParams(9.1, 0.7);

  assert.ok(m4.oscGain > m0.oscGain);
  assert.ok(m6.oscGain > m4.oscGain);
  assert.ok(m9.oscGain > m6.oscGain);

  assert.ok(m6.lowpassHz > m4.lowpassHz);
  assert.ok(m9.lowpassHz > m6.lowpassHz);

  assert.ok(m6.brownGain > m4.brownGain);
  assert.ok(m9.brownGain > m6.brownGain);

  assert.ok(m9.freqA < m4.freqA, 'Higher magnitude should push fundamental sub-bass deeper');
});

test('recordSplitPoint records 10m boundaries cleanly without duplicates', () => {
  let splits = recordSplitPoint([], 0, 9.8, 18.4, 10);
  assert.equal(splits.length, 0);

  splits = recordSplitPoint(splits, 9.8, 10.2, 20.14, 10);
  assert.deepEqual(splits, [{ distanceM: 10, elapsedSec: 20.1 }]);

  // Re-entering same bucket does not duplicate
  const same = recordSplitPoint(splits, 10.2, 15.0, 30.0, 10);
  assert.equal(same.length, 1);

  // Jumping across two 10m boundaries records both
  splits = recordSplitPoint(splits, 15.0, 31.5, 62.78, 10);
  assert.deepEqual(splits, [
    { distanceM: 10, elapsedSec: 20.1 },
    { distanceM: 20, elapsedSec: 62.8 },
    { distanceM: 30, elapsedSec: 62.8 },
  ]);
});

test('recordRunResult stores bestSplits and exposes prevBestSplits on faster runs', () => {
  const key = buildRecordKey('normal', 7.5);
  const firstSplits = [
    { distanceM: 10, elapsedSec: 30 },
    { distanceM: 20, elapsedSec: 60 },
  ];
  const r1 = recordRunResult({}, key, 80, 150, true, firstSplits);
  assert.equal(r1.isNewBestTime, true);
  assert.equal(r1.prevBestSplits, null);
  assert.deepEqual(r1.next[key].bestSplits, firstSplits);

  const slowerSplits = [
    { distanceM: 10, elapsedSec: 35 },
    { distanceM: 20, elapsedSec: 70 },
  ];
  const r2 = recordRunResult(r1.next, key, 75, 180, true, slowerSplits);
  assert.equal(r2.isNewBestTime, false);
  assert.deepEqual(r2.prevBestSplits, firstSplits);
  assert.deepEqual(r2.next[key].bestSplits, firstSplits);

  const fasterSplits = [
    { distanceM: 10, elapsedSec: 24 },
    { distanceM: 20, elapsedSec: 49 },
  ];
  const faster = recordRunResult(r2.next, key, 95, 120, true, fasterSplits);
  assert.equal(faster.isNewBestTime, true);
  assert.deepEqual(faster.prevBestSplits, firstSplits);
  assert.deepEqual(faster.next[key].bestSplits, fasterSplits);
});

test('generateRunLayout with prevLayout guarantees shifted task and NPC positions in both modes', () => {
  const run1 = generateRunLayout(1001);
  const run2 = generateRunLayout(1001, run1);

  // Floor 5 corridor tasks must permute to distinct anchors & shift from run1
  const f5Pos = [
    run1.buildingTasks.floor5GasValve.x,
    run1.buildingTasks.floor5PowerPanel.x,
    run1.buildingTasks.floor5LiftLock.x,
  ];
  assert.equal(new Set(f5Pos).size, 3);
  assert.notEqual(
    run2.buildingTasks.floor5GasValve.x,
    run1.buildingTasks.floor5GasValve.x,
  );
  assert.notEqual(
    run2.buildingNpcs['npc-1'].x,
    run1.buildingNpcs['npc-1'].x,
  );

  // School NPCs must occupy 6 distinct classrooms and shift on back-to-back restart
  const r1Rooms = Object.values(run1.schoolNpcs).map((n) => n.areaLabel);
  assert.equal(new Set(r1Rooms).size, 6);
  assert.notEqual(
    run2.schoolNpcs['npc-1'].areaLabel,
    run1.schoolNpcs['npc-1'].areaLabel,
  );

  // School powerPanel and alarm never share the same corridor spot
  const schoolDist = Math.hypot(
    run1.schoolTasks.powerPanel.x - run1.schoolTasks.alarm.x,
    run1.schoolTasks.powerPanel.z - run1.schoolTasks.alarm.z,
  );
  assert.ok(schoolDist > 2.0, `School powerPanel and alarm too close: ${schoolDist}`);

  // Floor 4 breaker now has >= 3 curated slots and shifts on restart
  assert.ok(BUILDING_TASK_SLOT_POOLS.floor4Breaker.length >= 3);
  assert.notEqual(
    run2.buildingTasks.floor4Breaker.label,
    run1.buildingTasks.floor4Breaker.label,
  );
  assert.ok(
    run2.buildingTasks.floor4Breaker.x !== run1.buildingTasks.floor4Breaker.x ||
      run2.buildingTasks.floor4Breaker.z !== run1.buildingTasks.floor4Breaker.z,
  );

  // School uksBag also shifts across rooms/slots on restart
  assert.notEqual(run2.schoolTasks.uksBag.label, run1.schoolTasks.uksBag.label);
});

test('unseeded back-to-back generateRunLayout calls produce distinct seeds and positions', () => {
  const first = generateRunLayout();
  const second = generateRunLayout(undefined, first);
  assert.notEqual(second.seed, first.seed);
  assert.notEqual(second.buildingTasks.floor5GasValve.x, first.buildingTasks.floor5GasValve.x);
  assert.notEqual(second.schoolNpcs['npc-1'].areaLabel, first.schoolNpcs['npc-1'].areaLabel);
});

test('appendRunHistory caps entries and buildModeComparisonSummary compares cross-mode stats and deltas', () => {
  let history: RunHistoryEntry[] = [];
  for (let i = 1; i <= 17; i++) {
    history = appendRunHistory(
      history,
      {
        id: `run-${i}`,
        timestamp: 1000 + i,
        challengeMode: i % 2 === 0 ? 'night_aftershock' : 'normal',
        magnitude: 7.5,
        score: 70 + i,
        rank: 'A',
        survivedTime: 220 - i,
        npcsSaved: 5,
        npcsTotal: 6,
        completed: true,
      },
      15,
    );
  }
  assert.equal(history.length, 15);
  assert.equal(history[0].id, 'run-17');

  const records = {
    'normal_M7.5': { bestScore: 95, bestTime: 180, runs: 3, completions: 2 },
    'night_aftershock_M7.5': { bestScore: 86, bestTime: 204, runs: 2, completions: 2 },
  };
  const summary = buildModeComparisonSummary(records, [
    {
      id: 'r-new',
      timestamp: 2000,
      challengeMode: 'night_aftershock',
      magnitude: 7.5,
      score: 86,
      rank: 'A',
      survivedTime: 204,
      npcsSaved: 6,
      npcsTotal: 6,
      completed: true,
    },
    {
      id: 'r-older',
      timestamp: 1900,
      challengeMode: 'normal',
      magnitude: 7.5,
      score: 82,
      rank: 'C',
      survivedTime: 195,
      npcsSaved: 5,
      npcsTotal: 6,
      completed: true,
    },
  ]);

  assert.equal(summary.totalRuns, 5);
  assert.equal(summary.totalCompletions, 4);
  assert.equal(summary.overallBestScore, 95);
  assert.equal(summary.overallFastestTime, 180);
  assert.equal(summary.modeRows.length, 8);

  const nightRow = summary.modeRows.find((r) => r.modeId === 'night_aftershock');
  assert.ok(nightRow);
  assert.equal(nightRow.winRatePct, 100);
  assert.equal(nightRow.bestScore, 86);

  assert.equal(summary.recentRuns[0].isBestScore, true);
  assert.equal(summary.recentRuns[0].isBestTime, true);
  assert.equal(summary.recentRuns[1].scoreDeltaFromBest, -13);
  assert.equal(summary.recentRuns[1].timeDeltaFromBest, 15);
});

test('night_aftershock completion unlocks dark_navigator badge', () => {
  const stats: RunStats = {
    scenarioId: 'campaign',
    survivedTime: 210,
    peakMagnitude: 7.5,
    shelterAccuracy: 90,
    damageTaken: 10,
    hitsTaken: 1,
    finalHealth: 90,
    finalFocus: 80,
    minFocus: 60,
    completed: true,
    safetyScore: 88,
    safetyRank: 'A',
    safetyGrade: 'Tanggap Darurat',
    npcsSaved: 6,
    npcsTotal: 6,
    hazardsCleared: 15,
    hazardsTotal: 15,
    workTasksCompleted: 2,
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
  };
  const earned = evaluateEarnedBadges(stats, 'night_aftershock', 7.5);
  assert.ok(earned.includes('dark_navigator'));
});

test('computeEvacuationSirenParams modulates warble frequency and attenuates outdoors in courtyard', () => {
  const inactive = computeEvacuationSirenParams(false, 0);
  assert.equal(inactive.gain, 0);

  // Active indoor siren
  const t0 = computeEvacuationSirenParams(true, 0, 0.22, false);
  const tMid = computeEvacuationSirenParams(true, 0.55, 0.22, false); // Halfway through 1.1s cycle
  assert.ok(t0.gain > 0.2);
  assert.equal(Math.round(t0.frequency), 660);
  assert.equal(Math.round(tMid.frequency), 980);
  assert.equal(t0.filterCutoff, 2500);

  // Courtyard attenuation
  const yard = computeEvacuationSirenParams(true, 0.55, 0.22, true);
  assert.ok(yard.gain < tMid.gain * 0.45, 'Outdoor siren must be attenuated');
  assert.equal(yard.filterCutoff, 1150, 'Outdoor siren must filter high harsh frequencies');
});

test('computeLightRubbleGrain staggers micro-grains with realistic frequency and gain scaling', () => {
  const total = 6;
  const grain0 = computeLightRubbleGrain(0, total, 0.8);
  const grain3 = computeLightRubbleGrain(3, total, 0.8);
  const grain5 = computeLightRubbleGrain(5, total, 0.8);

  assert.ok(grain3.delaySec > grain0.delaySec);
  assert.ok(grain5.delaySec > grain3.delaySec);
  assert.ok(grain0.durationSec > 0.05);

  assert.ok(grain0.noiseBandHz >= 1400 && grain0.noiseBandHz <= 3300);
  assert.ok(grain0.tinkFreqHz >= 2200 && grain0.tinkFreqHz <= 4600);

  // Higher intensity produces stronger grain noise
  const highInt = computeLightRubbleGrain(1, total, 1.2);
  const lowInt = computeLightRubbleGrain(1, total, 0.3);
  assert.ok(highInt.noiseGain > lowInt.noiseGain);
  assert.ok(highInt.tinkGain >= lowInt.tinkGain);
});

test('computeNpcPanicVocalParams enforces pitch hierarchy and distinctive formant aspiration profiles', () => {
  const child = computeNpcPanicVocalParams('child', 'shout');
  const female = computeNpcPanicVocalParams('female', 'shout');
  const male = computeNpcPanicVocalParams('male', 'shout');

  // Realistic vocal pitch hierarchy
  assert.ok(child.basePitchHz > female.basePitchHz);
  assert.ok(female.basePitchHz > male.basePitchHz);
  assert.ok(child.peakPitchHz > female.peakPitchHz);
  assert.ok(female.peakPitchHz > male.peakPitchHz);

  // Formants F2 higher than F1
  assert.ok(male.formantF2Hz > male.formantF1Hz);
  assert.ok(female.formantF2Hz > female.formantF1Hz);
  assert.ok(child.formantF2Hz > child.formantF1Hz);

  // Phrase variations: gasp is short with high breath aspiration; call is longer distress
  const gasp = computeNpcPanicVocalParams('female', 'gasp');
  const call = computeNpcPanicVocalParams('female', 'call');
  assert.ok(gasp.durationSec < female.durationSec);
  assert.ok(gasp.aspirationNoiseGain > female.aspirationNoiseGain);
  assert.ok(call.durationSec > female.durationSec);
  assert.ok(call.vocalGain > gasp.vocalGain);
  assert.ok(female.vocalGain >= call.vocalGain);

  // 'pant' variation: short high-aspiration breath cue with minimal voiced tone
  const pant = computeNpcPanicVocalParams('male', 'pant');
  assert.ok(pant.aspirationNoiseGain > gasp.aspirationNoiseGain);
  assert.ok(pant.vocalGain < gasp.vocalGain);

  // voiceSeed differentiates individual voices without inverting gender hierarchy
  const lowChild = computeNpcPanicVocalParams('child', 'shout', -0.8);
  const highFemale = computeNpcPanicVocalParams('female', 'shout', 0.8);
  assert.ok(lowChild.basePitchHz > highFemale.basePitchHz);
  assert.notEqual(
    computeNpcPanicVocalParams('male', 'shout', -0.8).basePitchHz,
    computeNpcPanicVocalParams('male', 'shout', 0.75).basePitchHz,
  );
});

test('siren variants (klaxon_pulse, school_bell) and rubble materials (gravel, glass_dust) produce distinct acoustic profiles', () => {
  // Klaxon alternates between 820Hz and 540Hz with sub-harmonic
  const klaxonHi = computeEvacuationSirenParams(true, 0.1, 0.22, false, 'klaxon_pulse');
  const klaxonLo = computeEvacuationSirenParams(true, 0.65, 0.22, false, 'klaxon_pulse');
  assert.equal(klaxonHi.frequency, 820);
  assert.equal(klaxonLo.frequency, 540);
  assert.ok(klaxonHi.subGain > 0);

  // School bell rings on cycle < 0.72s and goes silent during gap
  const bellOn = computeEvacuationSirenParams(true, 0.25, 0.22, false, 'school_bell');
  const bellGap = computeEvacuationSirenParams(true, 0.9, 0.22, false, 'school_bell');
  assert.ok(bellOn.gain > 0.1 && bellOn.subFrequency > bellOn.frequency);
  assert.equal(bellGap.gain, 0);

  // Rubble materials occupy distinct spectral bands
  const plaster = computeLightRubbleGrain(1, 6, 0.8, 'plaster');
  const gravel = computeLightRubbleGrain(1, 6, 0.8, 'gravel');
  const glassDust = computeLightRubbleGrain(1, 6, 0.8, 'glass_dust');
  assert.ok(gravel.noiseBandHz < plaster.noiseBandHz);
  assert.ok(glassDust.noiseBandHz > plaster.noiseBandHz);
  assert.ok(glassDust.tinkFreqHz > gravel.tinkFreqHz);
});

test('recordRunResult overwrites stale zero bestTime on completed run', () => {
  const seed = {
    normal_M7_2: { bestScore: 60, bestTime: 0, runs: 1, completions: 1 },
  };
  const res = recordRunResult(seed, 'normal_M7_2', 75, 192.4, true);
  assert.equal(res.isNewBestTime, true);
  assert.equal(res.next.normal_M7_2.bestTime, 192);
});

test('stepDynamicScatterProp clamps thrown props within indoor bounce radius', () => {
  const mesh = new THREE.Object3D();
  mesh.position.set(1, 0.78, 2);
  const prop: DynamicScatterProp = {
    mesh,
    homePos: new THREE.Vector3(1, 0.78, 2),
    homeRot: new THREE.Euler(),
    velX: 18,
    velY: 2.5,
    velZ: -12,
    angVelX: 2,
    angVelZ: -2,
    mass: 0.5,
    thrown: true,
    settled: false,
    floorY: 0,
    restHalfH: 0.08,
    scatterRank: 0.5,
  };
  const maxRadius = 1.6 + prop.scatterRank * 1.4;
  for (let i = 0; i < 40; i++) {
    stepDynamicScatterProp(prop, 0.04, 0, 0, 0, 1.0, 1.5, 1.0, 1, 0);
  }
  const dist = Math.hypot(mesh.position.x - prop.homePos.x, mesh.position.z - prop.homePos.z);
  assert.ok(dist <= maxRadius + 1e-6, `Expected scatter dist ${dist} <= ${maxRadius}`);
});
