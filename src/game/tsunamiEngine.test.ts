import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ALL_TSUNAMI_NPCS,
  TSUNAMI_COASTAL_BREAKER,
  TSUNAMI_CROWD_NPCS,
  TSUNAMI_MAGNITUDE_LIST,
  TSUNAMI_MAGNITUDE_PRESETS,
  TSUNAMI_MEDKITS,
  TSUNAMI_MITIGATION_TASKS,
  TSUNAMI_OBSTACLES,
  TSUNAMI_PROTOCOL_STATIONS,
  TSUNAMI_QUIZ_BANK,
  TSUNAMI_TASK_NPCS,
  TSUNAMI_VERTICAL_SHELTER,
  TSUNAMI_WORLD,
  buildTsunamiCompassMarkers,
  buildTsunamiObjectives,
  computeTsunamiScore,
  computeTsunamiPathWaypoints,
  evaluateTsunamiState,
  getActiveTsunamiMitigationTasks,
  getActiveTsunamiObstacles,
  getActiveTsunamiProtocolStations,
  getEvacRoadCenterX,
  getTsunamiHouseColliders,
  getTsunamiMitigationProfile,
  getTsunamiTerrainHeight,
  getTsunamiVerticalShelterColliders,
  getTsunamiWalkableSurfaceY,
  getTsunamiWaterSurfaceY,
  getTsunamiZoneLesson,
  isInsideVerticalShelterFootprint,
  isOnVerticalShelterRoof,
  isTsunamiBreakerRequired,
  resolveTsunamiCollision,
  stepTsunamiPosition,
} from './tsunamiEngine';

test('tsunami presets exclude M 6.0, enforce 5-minute (300s) ETA across M 7.4/M 8.2/M 9.1, and scale obstacle density', () => {
  assert.deepEqual(TSUNAMI_MAGNITUDE_LIST, [7.4, 8.2, 9.1]);
  const p74 = TSUNAMI_MAGNITUDE_PRESETS[7.4];
  const p82 = TSUNAMI_MAGNITUDE_PRESETS[8.2];
  const p91 = TSUNAMI_MAGNITUDE_PRESETS[9.1];

  assert.ok(p74.quakeDurationSec < p82.quakeDurationSec);
  assert.ok(p82.quakeDurationSec < p91.quakeDurationSec);
  assert.ok(p74.peakWaveHeightM < p82.peakWaveHeightM);
  assert.ok(p82.peakWaveHeightM < p91.peakWaveHeightM);
  assert.equal(p91.safeElevationM, 20);

  // Fixed 5-minute (300s) tsunami arrival ETA across all tsunamigenic magnitude tiers
  for (const mag of TSUNAMI_MAGNITUDE_LIST) {
    const preset = TSUNAMI_MAGNITUDE_PRESETS[mag];
    assert.equal(
      preset.waveArrivalSec,
      300,
      `Expected M ${mag} waveArrivalSec to equal 300s (5 min), got ${preset.waveArrivalSec}`,
    );
  }

  // Obstacles scale strictly with magnitude (4 -> 8 -> 12) while breaker is active across all tsunami tiers
  const obs74 = getActiveTsunamiObstacles(7.4);
  const obs82 = getActiveTsunamiObstacles(8.2);
  const obs91 = getActiveTsunamiObstacles(9.1);
  assert.equal(obs74.length, 4);
  assert.equal(obs82.length, 8);
  assert.equal(obs91.length, 12);
  assert.ok(obs74.length < obs82.length && obs82.length < obs91.length);
  assert.equal(isTsunamiBreakerRequired(7.4), true);
  assert.equal(isTsunamiBreakerRequired(8.2), true);
  assert.equal(isTsunamiBreakerRequired(9.1), true);
});

test('terrain height rises continuously from seafloor to >= 20m hilltop safe zone', () => {
  const sea = getTsunamiTerrainHeight(0, -100);
  const shore = getTsunamiTerrainHeight(0, 0);
  const beach = getTsunamiTerrainHeight(0, 14);
  const road = getTsunamiTerrainHeight(0, 29);
  const village = getTsunamiTerrainHeight(0, 56);
  const hillMid = getTsunamiTerrainHeight(getEvacRoadCenterX(110), 110);
  const safeTop = getTsunamiTerrainHeight(
    TSUNAMI_WORLD.safeZoneCenter.x,
    TSUNAMI_WORLD.safeZoneCenter.z,
  );

  assert.ok(sea < shore);
  assert.ok(shore < beach);
  assert.ok(beach < road);
  assert.ok(road < village);
  assert.ok(village < hillMid);
  assert.ok(hillMid < safeTop);
  assert.ok(safeTop >= 20, `expected hilltop >= 20m, got ${safeTop}`);
});

test('tsunami state transitions cover normal, quake, receding, approaching, inundation', () => {
  const p = TSUNAMI_MAGNITUDE_PRESETS[7.4];

  const sNormal = evaluateTsunamiState(2, p);
  assert.equal(sNormal.phase, 'normal_waves');
  assert.equal(sNormal.crowdEvacuating, false);

  const sQuake = evaluateTsunamiState(p.normalEndSec + 10, p);
  assert.equal(sQuake.phase, 'quake_alert');
  assert.ok(sQuake.quakeIntensity > 0.3);

  const sRecede = evaluateTsunamiState(p.normalEndSec + p.quakeDurationSec + 25, p);
  assert.equal(sRecede.phase, 'receding');
  assert.ok(sRecede.shorelineZ < -10, `expected negative receding shoreline, got ${sRecede.shorelineZ}`);
  assert.equal(sRecede.crowdEvacuating, true);
  assert.equal(sRecede.sirenActive, true);

  const sApproach = evaluateTsunamiState(p.normalEndSec + p.waveArrivalSec - 20, p);
  assert.equal(sApproach.phase, 'approaching');
  assert.ok(sApproach.waveHeightM > 2.5);

  const sInundate = evaluateTsunamiState(p.normalEndSec + p.waveArrivalSec + 40, p);
  assert.equal(sInundate.phase, 'inundation');
  assert.ok(sInundate.waveFrontZ > 25);

  // Water reaches coastal beach during inundation, hilltop stays dry
  assert.ok(getTsunamiWaterSurfaceY(0, 14, sInundate, 350) !== null);
  assert.equal(
    getTsunamiWaterSurfaceY(
      TSUNAMI_WORLD.safeZoneCenter.x,
      TSUNAMI_WORLD.safeZoneCenter.z,
      sInundate,
      350,
    ),
    null,
  );
});

test('uses all 26 unique Rocketbox NPCs split cleanly into 6 task and 20 crowd', () => {
  assert.equal(TSUNAMI_TASK_NPCS.length, 6);
  assert.equal(TSUNAMI_CROWD_NPCS.length, 20);
  assert.equal(ALL_TSUNAMI_NPCS.length, 26);
  const uniqueUrls = new Set(ALL_TSUNAMI_NPCS.map((n) => n.url));
  assert.equal(uniqueUrls.size, 26);
  assert.ok(TSUNAMI_TASK_NPCS.every((n) => n.isTaskNpc));
  assert.ok(TSUNAMI_CROWD_NPCS.every((n) => !n.isTaskNpc));
});

test('evacuation road centerline stays unobstructed by house colliders', () => {
  const colliders = getTsunamiHouseColliders();
  for (let z = 34; z <= 105; z += 4) {
    const cx = getEvacRoadCenterX(z);
    const resolved = resolveTsunamiCollision(cx, z, 0.8, colliders);
    assert.ok(Math.abs(resolved.x - cx) < 0.01, `road blocked at z=${z}`);
  }
});

test('tsunami quiz bank and scoring logic are consistent', () => {
  assert.equal(TSUNAMI_QUIZ_BANK.length, 3);
  for (const q of TSUNAMI_QUIZ_BANK) {
    assert.equal(q.options.length, 3);
    assert.ok(q.correctIndex >= 0 && q.correctIndex <= 2);
    assert.ok(q.explanation.length > 10);
  }
  const perfect = computeTsunamiScore({
    completed: true,
    magnitude: 9.1,
    healthLeft: 100,
    taskNpcsSaved: 6,
    quizCorrect: 3,
    quizTotal: 3,
    elapsedSimSec: 95,
  });
  const fail = computeTsunamiScore({
    completed: false,
    magnitude: 7.4,
    healthLeft: 0,
    taskNpcsSaved: 1,
    quizCorrect: 0,
    quizTotal: 3,
    elapsedSimSec: 320,
  });
  assert.equal(perfect.safetyRank, 'S');
  assert.ok(perfect.score > fail.score);
  assert.equal(fail.safetyRank, 'C');
});

test('tsunami houses and all 26 NPCs have zero overlaps and clean spacing', () => {
  const colliders = getTsunamiHouseColliders();
  for (let i = 0; i < colliders.length; i++) {
    for (let j = i + 1; j < colliders.length; j++) {
      const a = colliders[i];
      const b = colliders[j];
      const overlapX = a.minX < b.maxX && a.maxX > b.minX;
      const overlapZ = a.minZ < b.maxZ && a.maxZ > b.minZ;
      assert.ok(!(overlapX && overlapZ), `house colliders ${i} and ${j} overlap`);
    }
  }

  for (let i = 0; i < ALL_TSUNAMI_NPCS.length; i++) {
    const npc = ALL_TSUNAMI_NPCS[i];
    const resolved = resolveTsunamiCollision(npc.startX, npc.startZ, 0.5, colliders);
    assert.ok(
      Math.hypot(resolved.x - npc.startX, resolved.z - npc.startZ) < 0.05,
      `NPC ${npc.id} spawns inside house collider`,
    );
    for (let j = i + 1; j < ALL_TSUNAMI_NPCS.length; j++) {
      const other = ALL_TSUNAMI_NPCS[j];
      assert.ok(
        Math.hypot(npc.startX - other.startX, npc.startZ - other.startZ) >= 1.8,
        `NPC ${npc.id} and ${other.id} spawn too close`,
      );
      const sx1 = TSUNAMI_WORLD.safeZoneCenter.x + npc.safeOffsetX;
      const sz1 = TSUNAMI_WORLD.safeZoneCenter.z + npc.safeOffsetZ;
      const sx2 = TSUNAMI_WORLD.safeZoneCenter.x + other.safeOffsetX;
      const sz2 = TSUNAMI_WORLD.safeZoneCenter.z + other.safeOffsetZ;
      assert.ok(
        Math.hypot(sx1 - sx2, sz1 - sz2) >= 1.6,
        `NPC ${npc.id} and ${other.id} overlap at hilltop safe zone`,
      );
    }

    const coastalProps: Array<[number, number, string]> = [
      [6, 22.8, 'sign_1'],
      [-8.4, 36.8, 'sign_2'],
      [-5.8, 35.0, 'barrier_L'],
      [5.8, 34.8, 'barrier_R'],
      [12, 16, 'kiosk'],
      [8.8, 19.5, 'lamp_R'],
      [-8.8, 19.5, 'lamp_L'],
      [15, 19, 'palm_R'],
      ...TSUNAMI_MITIGATION_TASKS.map((m): [number, number, string] => [m.x, m.z, m.id]),
    ];
    for (const [px, pz, label] of coastalProps) {
      assert.ok(
        Math.hypot(npc.startX - px, npc.startZ - pz) >= 2.0,
        `NPC ${npc.id} spawns too close to ${label}`,
      );
    }
  }
});

test('tsunami compass aligns straight ahead toward hilltop safe zone at camYaw=0 and populates objectives', () => {
  const obj = buildTsunamiObjectives({
    phase: 'receding',
    taskSaved: 2,
    taskTotal: 6,
    elevationM: 5.5,
    safeElevationM: 20,
    distToHillM: 90,
  });
  assert.equal(obj.length, 3);
  assert.equal(obj[0].status, 'done');
  assert.equal(obj[1].status, 'active');
  assert.equal(obj[2].status, 'active');

  const nav = buildTsunamiCompassMarkers({
    playerX: 0,
    playerZ: 14,
    camYaw: 0,
    pendingTaskNpcs: [
      { id: 'n1', name: 'Pak Budi', x: 6, z: 30 },
      { id: 'n2', name: 'Bu Sari', x: -6, z: 50 },
    ],
  });
  assert.equal(nav.markers[0].id, 'ts_hill_safe');
  assert.equal(nav.markers[0].isPrimary, true);
  assert.ok(Math.abs(nav.markers[0].relativeAngleDeg) <= 3);
  assert.equal(nav.markers[1].id, 'n1');
});

test('tsunami post-quake obstacles, breaker, and medkits sit clear of houses and cover all earthquake damage visual types', () => {
  const colliders = getTsunamiHouseColliders();
  assert.equal(TSUNAMI_OBSTACLES.length, 12);
  assert.ok(TSUNAMI_OBSTACLES.some((o) => o.kind === 'jump'));
  assert.ok(TSUNAMI_OBSTACLES.some((o) => o.kind === 'crouch'));
  assert.ok(TSUNAMI_OBSTACLES.some((o) => o.kind === 'danger'));
  assert.ok(TSUNAMI_OBSTACLES.some((o) => o.visualType === 'fallen_tree'));
  assert.ok(TSUNAMI_OBSTACLES.some((o) => o.visualType === 'damaged_house_debris'));
  assert.ok(TSUNAMI_OBSTACLES.some((o) => o.visualType === 'snapped_pole_wire'));
  assert.ok(TSUNAMI_OBSTACLES.some((o) => o.visualType === 'overturned_car'));

  for (const obs of TSUNAMI_OBSTACLES) {
    const resolved = resolveTsunamiCollision(obs.x, obs.z, 0.4, colliders);
    assert.ok(
      Math.hypot(resolved.x - obs.x, resolved.z - obs.z) < 0.1,
      `obstacle ${obs.id} overlaps a house collider`,
    );
    assert.ok(obs.z > TSUNAMI_WORLD.playerStart.z + 10, `obstacle ${obs.id} too close to player start`);
    assert.ok(obs.z < TSUNAMI_WORLD.hillTopStartZ, `obstacle ${obs.id} should be below hilltop safe zone`);
    // Ensure danger obstacles never sit dead-center blocking the entire road width
    if (obs.kind === 'danger') {
      const distFromCenter = Math.abs(obs.x - getEvacRoadCenterX(obs.z));
      assert.ok(
        distFromCenter >= 1.8,
        `danger obstacle ${obs.id} should sit off-center so players can detour safely (offset=${distFromCenter.toFixed(2)})`,
      );
    }
  }

  for (const mk of TSUNAMI_MEDKITS) {
    const resolved = resolveTsunamiCollision(mk.x, mk.z, 0.5, colliders);
    assert.ok(
      Math.hypot(resolved.x - mk.x, resolved.z - mk.z) < 0.1,
      `medkit ${mk.id} overlaps a house collider`,
    );
  }
  const brkRes = resolveTsunamiCollision(TSUNAMI_COASTAL_BREAKER.x, TSUNAMI_COASTAL_BREAKER.z, 0.5, colliders);
  assert.ok(
    Math.hypot(brkRes.x - TSUNAMI_COASTAL_BREAKER.x, brkRes.z - TSUNAMI_COASTAL_BREAKER.z) < 0.1,
    'coastal breaker overlaps a house collider',
  );
});

test('getTsunamiZoneLesson provides non-empty educational content with target safe elevation', () => {
  const keys = ['pantai_rawan', 'jalan_evakuasi', 'lereng_menanjak', 'bukit_aman'] as const;
  for (const key of keys) {
    const lesson = getTsunamiZoneLesson(key, 20);
    assert.ok(lesson.title.length >= 5, `empty title for ${key}`);
    assert.ok(lesson.body.length >= 20, `empty body for ${key}`);
    assert.ok(['info', 'warning', 'safe'].includes(lesson.tone));
  }
  assert.ok(getTsunamiZoneLesson('lereng_menanjak', 20).body.includes('20'));
});

test('computeTsunamiPathWaypoints generates clean waypoints winding along evacuation road to Bukit Aman', () => {
  // 1. Nearby target: returns direct point
  const direct = computeTsunamiPathWaypoints(0, 5, 0, 5.5);
  assert.equal(direct.length, 1);
  assert.equal(direct[0].z, 5.5);

  // 2. Off-road to Bukit Aman (z: 156): blends onto road and follows winding path uphill
  const evacWaypoints = computeTsunamiPathWaypoints(10, 20, 0, 156);
  assert.ok(evacWaypoints.length >= 8, `expected >= 8 waypoints, got ${evacWaypoints.length}`);
  // First waypoint brings player closer to road centerline
  assert.ok(Math.abs(evacWaypoints[0].x - getEvacRoadCenterX(evacWaypoints[0].z)) < 0.1);
  // Last waypoint reaches Bukit Aman safe center
  const last = evacWaypoints[evacWaypoints.length - 1];
  assert.equal(last.x, 0);
  assert.equal(last.z, 156);
  // Intermediate points follow getEvacRoadCenterX
  for (let i = 1; i < evacWaypoints.length - 1; i++) {
    const wp = evacWaypoints[i];
    const expectedX = getEvacRoadCenterX(wp.z);
    assert.ok(Math.abs(wp.x - expectedX) < 0.1, `waypoint ${i} off road center`);
  }
});

test('5 tsunami SOP protocol stations are active across all magnitudes with zero world overlap', async () => {
  const { buildTsunamiHazardMap } = await import('./cascadingHazards');
  const { buildTsunamiResultTimeline } = await import('./uiGuards');

  assert.equal(TSUNAMI_PROTOCOL_STATIONS.length, 5);
  for (const mag of TSUNAMI_MAGNITUDE_LIST) {
    assert.equal(getActiveTsunamiProtocolStations(mag).length, 5);
  }

  const colliders = getTsunamiHouseColliders();
  const staticObstacles: Array<[number, number, string]> = [
    [TSUNAMI_COASTAL_BREAKER.x, TSUNAMI_COASTAL_BREAKER.z, 'coastal_breaker'],
    [6, 22.8, 'sign_1'],
    [-8.4, 36.8, 'sign_2'],
    [-5.8, 35.0, 'barrier_L'],
    [5.8, 34.8, 'barrier_R'],
    [12, 16, 'kiosk'],
    [8.8, 19.5, 'lamp_R'],
    [-8.8, 19.5, 'lamp_L'],
    [15, 19, 'palm_R'],
    ...TSUNAMI_MEDKITS.map((m): [number, number, string] => [m.x, m.z, m.id]),
    ...ALL_TSUNAMI_NPCS.map((n): [number, number, string] => [n.startX, n.startZ, n.id]),
  ];

  for (let i = 0; i < TSUNAMI_PROTOCOL_STATIONS.length; i++) {
    const st = TSUNAMI_PROTOCOL_STATIONS[i];
    const resolved = resolveTsunamiCollision(st.x, st.z, 0.5, colliders);
    assert.ok(
      Math.hypot(resolved.x - st.x, resolved.z - st.z) < 0.05,
      `protocol station ${st.id} overlaps a house collider`,
    );
    assert.ok(st.z > TSUNAMI_WORLD.playerStart.z + 10);
    assert.ok(st.z < TSUNAMI_WORLD.safeZoneCenter.z);
    for (const [ox, oz, label] of staticObstacles) {
      assert.ok(
        Math.hypot(st.x - ox, st.z - oz) >= 2.0,
        `protocol station ${st.id} too close to ${label} (${Math.hypot(st.x - ox, st.z - oz).toFixed(2)}m)`,
      );
    }
    for (const obs of TSUNAMI_OBSTACLES) {
      assert.ok(
        Math.hypot(st.x - obs.x, st.z - obs.z) >= 2.2,
        `protocol station ${st.id} too close to obstacle ${obs.id} (${Math.hypot(st.x - obs.x, st.z - obs.z).toFixed(2)}m)`,
      );
    }
    for (let j = i + 1; j < TSUNAMI_PROTOCOL_STATIONS.length; j++) {
      const other = TSUNAMI_PROTOCOL_STATIONS[j];
      assert.ok(Math.hypot(st.x - other.x, st.z - other.z) >= 10);
    }
  }

  // Objectives, compass, scoring, hazard map, and timeline integration
  const obj = buildTsunamiObjectives({
    phase: 'receding',
    taskSaved: 2,
    taskTotal: 6,
    elevationM: 6,
    safeElevationM: 20,
    distToHillM: 80,
    protocolDone: 3,
    protocolTotal: 5,
  });
  assert.equal(obj.length, 4);
  assert.equal(obj[2].id, 'ts_obj_protocol');
  assert.equal(obj[2].status, 'active');

  const nav = buildTsunamiCompassMarkers({
    playerX: 0,
    playerZ: 20,
    camYaw: 0,
    pendingTaskNpcs: [],
    pendingProtocolStations: TSUNAMI_PROTOCOL_STATIONS,
  });
  assert.equal(nav.markers[0].id, 'ts_hill_safe');
  assert.equal(nav.markers[1].id, 'ts_proto_siren');
  assert.equal(nav.markers[1].kind, 'task');

  const withProto = computeTsunamiScore({
    completed: true,
    magnitude: 8.2,
    healthLeft: 80,
    taskNpcsSaved: 4,
    quizCorrect: 2,
    quizTotal: 3,
    elapsedSimSec: 180,
    protocolDone: 5,
    protocolTotal: 5,
  });
  const withoutProto = computeTsunamiScore({
    completed: true,
    magnitude: 8.2,
    healthLeft: 80,
    taskNpcsSaved: 4,
    quizCorrect: 2,
    quizTotal: 3,
    elapsedSimSec: 180,
    protocolDone: 0,
    protocolTotal: 5,
  });
  assert.ok(withProto.score > withoutProto.score);

  const map = buildTsunamiHazardMap({
    magnitude: 7.4,
    breakerCut: true,
    completed: true,
    completedProtocolIds: ['ts_proto_siren', 'ts_proto_go_bag'],
  });
  const sirenPin = map.find((p) => p.id === 'ts_proto_siren');
  const gasPin = map.find((p) => p.id === 'ts_proto_gas_valve');
  assert.equal(sirenPin?.cleared, true);
  assert.equal(gasPin?.cleared, false);

  const timeline = buildTsunamiResultTimeline({
    elapsedSimSec: 210,
    magnitude: 9.1,
    completed: true,
    maxElevationM: 21,
    taskNpcsSaved: 6,
    taskNpcsTotal: 6,
    quizCorrect: 3,
    quizTotal: 3,
    breakerCut: true,
    protocolDone: 4,
    protocolTotal: 5,
    protectedDuringQuake: true,
  });
  assert.ok(timeline.some((e) => e.id === 'ts_protocol_sop'));
});

test('TES vertical evacuation shelter and 5 independent mitigation tasks work cleanly across M 7.4/M 8.2/M 9.1', async () => {
  const { buildTsunamiHazardMap } = await import('./cascadingHazards');
  const { buildTsunamiResultTimeline } = await import('./uiGuards');

  const s = TSUNAMI_VERTICAL_SHELTER;
  // Rooftop clears every magnitude's peak wave height AND safe elevation requirement
  for (const mag of TSUNAMI_MAGNITUDE_LIST) {
    const preset = TSUNAMI_MAGNITUDE_PRESETS[mag];
    assert.ok(s.roofDeckY >= preset.safeElevationM, `TES roof below safeElevationM for M ${mag}`);
    assert.ok(s.roofDeckY > preset.peakWaveHeightM + 4, `TES roof margin too tight for M ${mag}`);
    assert.equal(getActiveTsunamiMitigationTasks(mag).length, 5);
    assert.ok(getTsunamiMitigationProfile(mag).targetMitigations >= 3);
  }

  // Footprint clear of houses, NPCs, protocol stations, medkits, breaker, and obstacles
  const houseCols = getTsunamiHouseColliders();
  for (const hc of houseCols) {
    const overlapX = hc.maxX > s.minX - 0.5 && hc.minX < s.apronEndX + 0.5;
    const overlapZ = hc.maxZ > s.minZ - 0.5 && hc.minZ < s.maxZ + 0.5;
    assert.ok(!(overlapX && overlapZ), 'TES vertical shelter overlaps a village house collider');
  }
  for (const n of ALL_TSUNAMI_NPCS) {
    assert.ok(
      !isInsideVerticalShelterFootprint(n.startX, n.startZ, 0.4),
      `NPC ${n.id} spawns inside TES footprint`,
    );
  }
  for (const st of TSUNAMI_PROTOCOL_STATIONS) {
    assert.ok(
      !isInsideVerticalShelterFootprint(st.x, st.z, 0.4),
      `protocol station ${st.id} inside TES footprint`,
    );
  }
  for (const obs of TSUNAMI_OBSTACLES) {
    assert.ok(
      !isInsideVerticalShelterFootprint(obs.x, obs.z, 0.4),
      `obstacle ${obs.id} inside TES footprint`,
    );
  }

  // Check 5 mitigation tasks zero overlap against houses, protocol stations, obstacles, breaker, medkits
  for (const mt of TSUNAMI_MITIGATION_TASKS) {
    if (mt.elevationY === undefined) {
      const r = resolveTsunamiCollision(mt.x, mt.z, 0.5, houseCols);
      assert.ok(Math.hypot(r.x - mt.x, r.z - mt.z) < 0.05, `${mt.id} overlaps a house`);
      assert.ok(
        !isInsideVerticalShelterFootprint(mt.x, mt.z, 0.2),
        `ground mitigation ${mt.id} overlaps TES footprint`,
      );
      for (const st of TSUNAMI_PROTOCOL_STATIONS) {
        assert.ok(Math.hypot(mt.x - st.x, mt.z - st.z) >= 2.2, `${mt.id} too close to ${st.id}`);
      }
      for (const obs of TSUNAMI_OBSTACLES) {
        assert.ok(Math.hypot(mt.x - obs.x, mt.z - obs.z) >= 2.2, `${mt.id} too close to ${obs.id}`);
      }
      for (const mk of TSUNAMI_MEDKITS) {
        assert.ok(Math.hypot(mt.x - mk.x, mt.z - mk.z) >= 2.0, `${mt.id} too close to ${mk.id}`);
      }
      assert.ok(
        Math.hypot(mt.x - TSUNAMI_COASTAL_BREAKER.x, mt.z - TSUNAMI_COASTAL_BREAKER.z) >= 2.0,
        `${mt.id} too close to breaker`,
      );
    } else {
      assert.ok(
        isInsideVerticalShelterFootprint(mt.x, mt.z, -0.5),
        `elevated mitigation ${mt.id} outside TES deck`,
      );
      assert.equal(mt.elevationY, s.midDeckY);
    }
  }

  // Walk simulation from coastal road all the way up 4 switchback flights to TES rooftop deck
  const waypoints: Array<[number, number]> = [
    [-12.5, 25.8], // road
    [-17.4, 25.8], // ground east landing
    [-30.6, 25.8], // west landing 1 (south)
    [-30.6, 32.2], // west landing 1 (north)
    [-17.4, 32.2], // floor 2 east landing (north)
    [-17.4, 29.0], // floor 2 east landing (mid)
    [-21.2, 29.0], // visit Floor 2 TES checklist station!
    [-17.4, 29.0], // back to floor 2 east landing
    [-17.4, 25.8], // floor 2 east landing (south)
    [-30.6, 25.8], // west landing 2 (south)
    [-30.6, 32.2], // west landing 2 (north)
    [-17.4, 32.2], // rooftop east terrace (north)
    [-17.4, 27.6], // rooftop east terrace (center)
    [-24.0, 27.6], // main rooftop safe assembly circle!
  ];
  let cx = waypoints[0][0];
  let cz = waypoints[0][1];
  let cy = getTsunamiWalkableSurfaceY(cx, cz, 0);
  let sawFloor2ChecklistHeight = false;

  for (let i = 1; i < waypoints.length; i++) {
    const [tx, tz] = waypoints[i];
    const dist = Math.hypot(tx - cx, tz - cz);
    const steps = Math.max(1, Math.ceil(dist / 0.35));
    for (let k = 1; k <= steps; k++) {
      const nx = cx + (tx - cx) / (steps - k + 1);
      const nz = cz + (tz - cz) / (steps - k + 1);
      const cols = isInsideVerticalShelterFootprint(cx, cz, 1.4)
        ? [...houseCols, ...getTsunamiVerticalShelterColliders(cy)]
        : houseCols;
      const moved = stepTsunamiPosition(cx, cz, nx, nz, 0.52, cols);
      const prevY = cy;
      cy = getTsunamiWalkableSurfaceY(moved.x, moved.z, cy);
      assert.ok(
        Math.abs(cy - prevY) <= 0.48,
        `steep/discontinuous ramp step at (${moved.x.toFixed(2)}, ${moved.z.toFixed(2)}): ${prevY.toFixed(2)} -> ${cy.toFixed(2)}`,
      );
      cx = moved.x;
      cz = moved.z;
      if (Math.hypot(cx - -21.2, cz - 29.0) < 0.7 && Math.abs(cy - s.midDeckY) < 0.3) {
        sawFloor2ChecklistHeight = true;
      }
    }
    assert.ok(
      Math.hypot(cx - tx, cz - tz) < 0.7,
      `TES waypoint ${i} (${tx}, ${tz}) blocked; ended at (${cx.toFixed(2)}, ${cz.toFixed(2)}, y=${cy.toFixed(2)})`,
    );
  }
  assert.ok(sawFloor2ChecklistHeight, 'walk path reached Floor 2 TES checklist deck at y=12m');
  assert.ok(isOnVerticalShelterRoof(cx, cz, cy), `player should be on TES roof deck (y=${cy.toFixed(2)})`);
  assert.ok(cy >= 20.5, `TES roof height too low: ${cy}`);

  // Confirm dry & safe above M 9.1 peak inundation water level
  const peakState = evaluateTsunamiState(360, TSUNAMI_MAGNITUDE_PRESETS[9.1]);
  const waterY = getTsunamiWaterSurfaceY(cx, cz, peakState, 360);
  assert.ok(waterY === null || cy > waterY + 3.0, `TES roof not safely above M 9.1 water (${waterY} vs ${cy})`);

  // Objectives, compass, scoring, zone lesson, hazard map, timeline
  assert.equal(getTsunamiZoneLesson('evakuasi_vertikal', 20).tone, 'info');
  const obj = buildTsunamiObjectives({
    phase: 'approaching',
    taskSaved: 3,
    taskTotal: 6,
    elevationM: 21,
    safeElevationM: 20,
    distToHillM: 120,
    protocolDone: 5,
    protocolTotal: 5,
    mitigationDone: 4,
    mitigationTotal: 5,
    onVerticalRoof: true,
  });
  assert.ok(obj.some((o) => o.id === 'ts_obj_mitigation' && o.status === 'active'));
  assert.equal(obj.find((o) => o.id === 'ts_obj_hill')?.status, 'done');

  const nav = buildTsunamiCompassMarkers({
    playerX: 0,
    playerZ: 24,
    camYaw: 0,
    pendingTaskNpcs: [],
    pendingMitigationTasks: TSUNAMI_MITIGATION_TASKS,
    includeVerticalShelter: true,
  });
  assert.ok(nav.markers.some((m) => m.id === s.id && m.label === 'Gedung TES'));
  assert.ok(nav.markers.some((m) => m.id === 'ts_mit_radio_check'));

  const scoreVert = computeTsunamiScore({
    completed: true,
    magnitude: 9.1,
    healthLeft: 90,
    taskNpcsSaved: 4,
    quizCorrect: 2,
    quizTotal: 3,
    elapsedSimSec: 170,
    protocolDone: 4,
    protocolTotal: 5,
    mitigationDone: 5,
    mitigationTotal: 5,
    evacuationRoute: 'vertical_shelter',
  });
  const scoreNoMit = computeTsunamiScore({
    completed: true,
    magnitude: 9.1,
    healthLeft: 90,
    taskNpcsSaved: 4,
    quizCorrect: 2,
    quizTotal: 3,
    elapsedSimSec: 170,
    protocolDone: 4,
    protocolTotal: 5,
    mitigationDone: 0,
    mitigationTotal: 5,
    evacuationRoute: 'hilltop',
  });
  assert.ok(scoreVert.score > scoreNoMit.score);

  const map = buildTsunamiHazardMap({
    magnitude: 8.2,
    breakerCut: true,
    completed: true,
    completedMitigationIds: ['ts_mit_radio_check', 'ts_mit_tes_checklist'],
    evacuationRoute: 'vertical_shelter',
  });
  assert.equal(map.find((p) => p.id === s.id)?.cleared, true);
  assert.equal(map.find((p) => p.id === 'ts_safe')?.cleared, false);
  assert.equal(map.find((p) => p.id === 'ts_mit_radio_check')?.cleared, true);

  const tl = buildTsunamiResultTimeline({
    elapsedSimSec: 195,
    magnitude: 8.2,
    completed: true,
    maxElevationM: 21,
    taskNpcsSaved: 5,
    taskNpcsTotal: 6,
    quizCorrect: 3,
    quizTotal: 3,
    breakerCut: true,
    protocolDone: 5,
    protocolTotal: 5,
    mitigationDone: 5,
    mitigationTotal: 5,
    evacuationRoute: 'vertical_shelter',
    protectedDuringQuake: true,
  });
  assert.ok(tl.some((e) => e.id === 'ts_mitigation_self'));
});

test('TES guardrails block walking off Floor 2 balcony, Rooftop west parapet, and Ground East Landing north edge', () => {
  const s = TSUNAMI_VERTICAL_SHELTER;
  const radius = 0.58;

  // Floor 2 inspection balcony: push hard West past x=-26.2
  {
    let x = -21.2;
    let z = 29.0;
    let y: number = s.midDeckY;
    for (let i = 0; i < 40; i++) {
      const cols = getTsunamiVerticalShelterColliders(y);
      const next = stepTsunamiPosition(x, z, x - 0.35, z, radius, cols);
      x = next.x;
      z = next.z;
      y = getTsunamiWalkableSurfaceY(x, z, y);
      assert.equal(y, s.midDeckY, `player fell off Floor 2 west balcony at (${x.toFixed(2)}, ${z.toFixed(2)}) -> y=${y}`);
    }
    assert.ok(x > -26.2, `player clipped through Floor 2 west rail: x=${x.toFixed(2)}`);
  }

  // Floor 2 inspection balcony: push hard South past z=27.2
  {
    let x = -23.0;
    let z = 29.0;
    let y: number = s.midDeckY;
    for (let i = 0; i < 40; i++) {
      const cols = getTsunamiVerticalShelterColliders(y);
      const next = stepTsunamiPosition(x, z, x, z - 0.35, radius, cols);
      x = next.x;
      z = next.z;
      y = getTsunamiWalkableSurfaceY(x, z, y);
      assert.equal(y, s.midDeckY, `player fell off Floor 2 south balcony at (${x.toFixed(2)}, ${z.toFixed(2)}) -> y=${y}`);
    }
    assert.ok(z > s.southLaneMaxZ, `player clipped through Floor 2 south rail: z=${z.toFixed(2)}`);
  }

  // Rooftop safe deck: push hard West past x=-29.2
  {
    let x = -24.0;
    let z = 27.6;
    let y: number = s.roofDeckY;
    for (let i = 0; i < 40; i++) {
      const cols = getTsunamiVerticalShelterColliders(y);
      const next = stepTsunamiPosition(x, z, x - 0.35, z, radius, cols);
      x = next.x;
      z = next.z;
      y = getTsunamiWalkableSurfaceY(x, z, y);
      assert.equal(y, s.roofDeckY, `player fell off Rooftop west parapet at (${x.toFixed(2)}, ${z.toFixed(2)}) -> y=${y}`);
    }
    assert.ok(x > s.westLandingMaxX, `player clipped through Rooftop west parapet: x=${x.toFixed(2)}`);
  }

  // Ground East Landing: push hard North past z=27.2 at groundDeckY
  {
    let x = -17.4;
    let z = 25.8;
    const y = s.groundDeckY;
    for (let i = 0; i < 30; i++) {
      const cols = getTsunamiVerticalShelterColliders(y);
      const next = stepTsunamiPosition(x, z, x, z + 0.35, radius, cols);
      x = next.x;
      z = next.z;
    }
    assert.ok(z < s.southLaneMaxZ, `player walked past Ground East Landing north rail: z=${z.toFixed(2)}`);
  }
});


