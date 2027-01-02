import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_EMERGENCY_BAG_IDS,
  EMERGENCY_BAG_ITEMS,
  HOUSE_COLLIDERS,
  HOUSE_EXTINGUISHER_POS,
  HOUSE_FAMILY_NPCS,
  HOUSE_MEDKITS,
  HOUSE_OBSTACLES,
  HOUSE_PREP_DURATION_SEC,
  HOUSE_QUIZ_BANK,
  HOUSE_ROOMS,
  HOUSE_SHELTER_SPOTS,
  HOUSE_STOVE_FIRE_POS,
  HOUSE_TASKS,
  HOUSE_WORLD,
  TAS_SIAGA_MODEL_KIND,
  TAS_SIAGA_POS,
  buildHouseCompassMarkers,
  buildHouseObjectives,
  computeHouseScore,
  computeHousePathWaypoints,
  evaluateEmergencyBag,
  getActiveHouseObstacles,
  getHouseTaskHoldScale,
  getHouseZoneLesson,
  evaluateHousePhaseState,
  getEmergencyBagItem,
  getHouseRoomAt,
  isHouseStoveFireActive,
  isInsideHouseShelter,
  resolveHouseCollision,
} from './houseEngine';
import { createTasSiagaBackpack } from './tasSiagaModel';
import { cleanTouchControlText } from '../utils/deviceMode';

test('emergency bag evaluation scores default 6 essentials at 100 readiness and penalizes distractors', () => {
  const best = evaluateEmergencyBag(DEFAULT_EMERGENCY_BAG_IDS);
  assert.equal(best.essentialCount, 6);
  assert.equal(best.distractorCount, 0);
  assert.equal(best.readinessScore, 100);
  assert.equal(best.speedPenaltyFactor, 1);

  const mixed = evaluateEmergencyBag([
    'water',
    'first_aid',
    'console_game',
    'glass_decor',
  ]);
  assert.equal(mixed.essentialCount, 2);
  assert.equal(mixed.distractorCount, 2);
  assert.ok(mixed.readinessScore < 40);
  assert.ok(mixed.speedPenaltyFactor < 1);
  assert.ok(EMERGENCY_BAG_ITEMS.length >= 10);
});

test('house spawn, tasks, shelters, and all 4 family NPCs do not overlap wall/furniture colliders or each other', () => {
  const checkPointClear = (x: number, z: number, label: string, minClear = 0.28, allowCrouchUnder = false) => {
    for (const c of HOUSE_COLLIDERS) {
      if (allowCrouchUnder && c.crouchPassable) continue;
      const inside =
        x > c.minX - minClear &&
        x < c.maxX + minClear &&
        z > c.minZ - minClear &&
        z < c.maxZ + minClear;
      assert.equal(inside, false, `${label} collides with ${c.id}`);
    }
  };

  checkPointClear(HOUSE_WORLD.playerSpawn.x, HOUSE_WORLD.playerSpawn.z, 'playerSpawn', 0.32);
  checkPointClear(HOUSE_WORLD.assemblyCenter.x, HOUSE_WORLD.assemblyCenter.z, 'assemblyCenter', 0.4);

  for (const spot of HOUSE_SHELTER_SPOTS) {
    checkPointClear(spot.x, spot.z, `shelter_${spot.id}`, 0.15, true);
    assert.ok(isInsideHouseShelter(spot.x, spot.z), `shelter ${spot.id} should detect itself`);
    const crouchedPos = resolveHouseCollision(spot.x, spot.z, 0.34, true);
    assert.ok(
      Math.hypot(crouchedPos.x - spot.x, crouchedPos.z - spot.z) < 0.05,
      `crouching player should fit cleanly at ${spot.id}`,
    );
  }

  for (const task of HOUSE_TASKS) {
    checkPointClear(task.x, task.z, `task_${task.id}`, 0.18);
  }

  for (let i = 0; i < HOUSE_FAMILY_NPCS.length; i++) {
    const a = HOUSE_FAMILY_NPCS[i];
    checkPointClear(a.spawnX, a.spawnZ, `npc_${a.id}`, 0.3);
    assert.equal(getHouseRoomAt(a.spawnX, a.spawnZ).label, a.roomLabel);
    for (let j = i + 1; j < HOUSE_FAMILY_NPCS.length; j++) {
      const b = HOUSE_FAMILY_NPCS[j];
      const dist = Math.hypot(a.spawnX - b.spawnX, a.spawnZ - b.spawnZ);
      assert.ok(dist >= 1.5, `${a.id} and ${b.id} too close (${dist.toFixed(2)}m)`);
    }
  }

  // Kakek and Nenek have realistic slower escort speeds than Ibu and Anak
  const kakek = HOUSE_FAMILY_NPCS.find((n) => n.id === 'kakek')!;
  const nenek = HOUSE_FAMILY_NPCS.find((n) => n.id === 'nenek')!;
  const istri = HOUSE_FAMILY_NPCS.find((n) => n.id === 'istri')!;
  assert.ok(kakek.speedMul < istri.speedMul);
  assert.ok(nenek.speedMul < istri.speedMul);
});

test('real-world house defines 3 bedrooms, 2 bathrooms, ruang tamu, ruang keluarga, ruang makan, dapur, and clear doorways', () => {
  const labels = new Set(HOUSE_ROOMS.map((r) => r.label));
  for (const required of [
    'Kamar Utama',
    'Kamar Anak 1',
    'Kamar Anak 2',
    'Kamar Mandi 1',
    'Kamar Mandi 2',
    'Dapur',
    'Ruang Keluarga',
    'Ruang Makan',
    'Ruang Tamu',
    'Teras Depan',
    'Halaman Terbuka',
  ]) {
    assert.ok(labels.has(required), `missing room ${required}`);
  }

  // Front doorway (x=0.5, z=5.5) unobstructed from Ruang Tamu into Halaman Terbuka
  for (let z = 2.0; z <= 14.0; z += 0.5) {
    const res = resolveHouseCollision(0.5, z, 0.34);
    assert.ok(Math.abs(res.x - 0.5) < 0.05 && Math.abs(res.z - z) < 0.05, `front path blocked at z=${z}`);
  }

  // Corridor doorways into Kamar Utama (z=-3.3), KM1 en-suite (z=-5.45), Kamar Anak 1 (z=-0.45), Kamar Anak 2 (z=2.75)
  for (const doorZ of [-5.45, -3.3, -0.45, 2.75]) {
    for (let x = -4.1; x <= -2.3; x += 0.3) {
      const res = resolveHouseCollision(x, doorZ, 0.34);
      assert.ok(
        Math.abs(res.x - x) < 0.05 && Math.abs(res.z - doorZ) < 0.05,
        `west doorway blocked at x=${x}, z=${doorZ}`,
      );
    }
  }

  // Shared KM2 doorway (x=0.1, z=-4.4)
  for (let z = -5.1; z <= -3.5; z += 0.3) {
    const res = resolveHouseCollision(0.1, z, 0.34);
    assert.ok(Math.abs(res.x - 0.1) < 0.05 && Math.abs(res.z - z) < 0.05, `KM2 doorway blocked at z=${z}`);
  }
});

test('house phase progression, compass, objectives, quizzes, and S-rank scoring behave consistently', () => {
  assert.equal(evaluateHousePhaseState({ elapsedSec: 1.5, isAtAssembly: false, allFamilySafe: false }).phase, 'calm');
  assert.equal(evaluateHousePhaseState({ elapsedSec: 9.0, isAtAssembly: false, allFamilySafe: false }).phase, 'shaking');
  assert.equal(evaluateHousePhaseState({ elapsedSec: 25.0, isAtAssembly: false, allFamilySafe: false }).phase, 'evacuation');
  assert.equal(evaluateHousePhaseState({ elapsedSec: 46.0, isAtAssembly: false, allFamilySafe: false }).phase, 'aftershock');
  assert.equal(evaluateHousePhaseState({ elapsedSec: 46.0, isAtAssembly: true, allFamilySafe: true }).phase, 'resolved');

  const steps = buildHouseObjectives({
    phase: 'evacuation',
    dropCoverHeld: true,
    gasClosed: true,
    mcbTripped: false,
    bagPicked: false,
    familyJoined: 2,
    familyTotal: 4,
    familyInYard: 0,
    playerInYard: false,
  });
  assert.equal(steps.length, 4);
  assert.equal(steps[0].status, 'done');
  assert.equal(steps[1].status, 'active');

  const compass = buildHouseCompassMarkers({
    playerX: 1,
    playerZ: 2,
    camYaw: 0,
    phase: 'evacuation',
    dropCoverHeld: true,
    gasClosed: false,
    mcbTripped: false,
    bagPicked: false,
    pendingFamily: HOUSE_FAMILY_NPCS.map((n) => ({
      id: n.id,
      name: n.name,
      x: n.spawnX,
      z: n.spawnZ,
    })),
  });
  assert.ok(compass.markers.length >= 4);
  assert.equal(compass.markers.filter((m) => m.isPrimary).length, 1);

  assert.equal(HOUSE_QUIZ_BANK.length, 3);
  for (const q of HOUSE_QUIZ_BANK) {
    assert.ok(q.correctIndex >= 0 && q.correctIndex < q.options.length);
  }

  const sRank = computeHouseScore({
    completed: true,
    healthLeft: 96,
    dropCoverHeld: true,
    gasClosed: true,
    mcbTripped: true,
    bagPicked: true,
    bagEval: evaluateEmergencyBag(DEFAULT_EMERGENCY_BAG_IDS),
    familySaved: 4,
    familyTotal: 4,
    quizCorrect: 3,
    quizTotal: 3,
    elapsedSec: 95,
  });
  assert.equal(sRank.safetyRank, 'S');
  assert.ok(sRank.safetyScore >= 95);
});

test('all 10 emergency bag items and low-poly red/yellow Tas Siaga backpack have valid assets and geometry', () => {
  assert.equal(TAS_SIAGA_MODEL_KIND, 'lowpoly_tas_siaga_backpack');
  const trackedGeos: unknown[] = [];
  const trackedMats: unknown[] = [];
  const bag = createTasSiagaBackpack({
    scale: 1,
    trackGeo: (g) => {
      trackedGeos.push(g);
      return g;
    },
    trackMat: (m) => {
      trackedMats.push(m);
      return m;
    },
  });
  const meshNames = new Set<string>();
  const matColors = new Set<number>();
  bag.traverse((obj) => {
    const mesh = obj as { isMesh?: boolean; name?: string; material?: { color?: { getHex?: () => number } } };
    if (mesh.isMesh) {
      if (mesh.name) meshNames.add(mesh.name);
      const hex = mesh.material?.color?.getHex?.();
      if (typeof hex === 'number') matColors.add(hex);
    }
  });
  assert.ok(trackedGeos.length >= 20, `expected rich multi-part low-poly backpack (>=20 geos), got ${trackedGeos.length}`);
  assert.ok(trackedMats.length >= 8, `expected varied PBR materials (>=8), got ${trackedMats.length}`);
  assert.ok(matColors.has(0xdc2626), 'Tas Siaga backpack must use emergency red primary body');
  assert.ok(matColors.has(0xfacc15), 'Tas Siaga backpack must use yellow safety list stripes');
  for (const requiredPart of [
    'tas_siaga_main_body',
    'tas_siaga_top_flap',
    'tas_siaga_front_upper_pocket',
    'tas_siaga_front_lower_pocket',
    'tas_siaga_side_pouch_left_lower',
    'tas_siaga_side_pouch_right',
    'tas_siaga_shoulder_strap',
    'tas_siaga_water_bottle',
    'tas_siaga_badge',
  ]) {
    assert.ok(meshNames.has(requiredPart), `missing backpack part ${requiredPart}`);
  }

  const publicDir = path.resolve(process.cwd(), 'public');

  const checkClear = (x: number, z: number, label: string, minClear = 0.16) => {
    for (const c of HOUSE_COLLIDERS) {
      const inside =
        x > c.minX - minClear &&
        x < c.maxX + minClear &&
        z > c.minZ - minClear &&
        z < c.maxZ + minClear;
      assert.equal(inside, false, `${label} (${x}, ${z}) collides with ${c.id}`);
    }
  };

  checkClear(TAS_SIAGA_POS.x, TAS_SIAGA_POS.z, 'tas_siaga_pos', 0.25);
  assert.ok(Math.abs(TAS_SIAGA_POS.x - 0.5) >= 1.2, 'Tas Siaga should stay clear of front doorway path');

  const seenIds = new Set<string>();
  for (const item of EMERGENCY_BAG_ITEMS) {
    assert.equal(seenIds.has(item.id), false, `duplicate item id ${item.id}`);
    seenIds.add(item.id);
    assert.equal(getEmergencyBagItem(item.id)?.id, item.id);
    checkClear(item.pickupPos.x, item.pickupPos.z, `pickup_${item.id}`, 0.12);
    const glbPath = path.join(publicDir, item.modelUrl.replace(/^\//, ''));
    assert.ok(fs.existsSync(glbPath), `missing GLB for ${item.id}: ${glbPath}`);
    const stat = fs.statSync(glbPath);
    assert.ok(stat.size > 10_000, `GLB for ${item.id} looks suspiciously small (${stat.size}B)`);
    assert.ok(
      Math.hypot(item.surfacePos.x - item.pickupPos.x, item.surfacePos.z - item.pickupPos.z) <= 1.8,
      `${item.id} pickupPos is too far from surfacePos`,
    );
  }
});

test('house 2-minute prep phase, magnitude scaling, and prep HUD objectives/compass work as expected', () => {
  const prepStart = evaluateHousePhaseState({
    elapsedSec: 0,
    isAtAssembly: false,
    allFamilySafe: false,
    prepDone: false,
    quakeStartSec: HOUSE_PREP_DURATION_SEC,
    targetMagnitude: 8.2,
  });
  assert.equal(prepStart.phase, 'prep_bag');
  assert.equal(prepStart.magnitude, 0);
  assert.equal(prepStart.quakeIntensity, 0);
  assert.equal(prepStart.prepTimeRemaining, HOUSE_PREP_DURATION_SEC);

  const prepMid = evaluateHousePhaseState({
    elapsedSec: 45,
    isAtAssembly: false,
    allFamilySafe: false,
    prepDone: false,
    quakeStartSec: HOUSE_PREP_DURATION_SEC,
    targetMagnitude: 8.2,
  });
  assert.equal(prepMid.phase, 'prep_bag');
  assert.equal(prepMid.prepTimeRemaining, HOUSE_PREP_DURATION_SEC - 45);

  const afterPrep = evaluateHousePhaseState({
    elapsedSec: 50,
    isAtAssembly: false,
    allFamilySafe: false,
    prepDone: true,
    quakeStartSec: 50,
    targetMagnitude: 8.2,
  });
  assert.equal(afterPrep.phase, 'calm');
  assert.equal(afterPrep.prepTimeRemaining, null);

  // Compare M 6.0 vs M 9.1 shaking intensity & aftershock scaling
  const mildShake = evaluateHousePhaseState({
    elapsedSec: 12,
    isAtAssembly: false,
    allFamilySafe: false,
    prepDone: true,
    quakeStartSec: 0,
    targetMagnitude: 6.0,
  });
  const megaShake = evaluateHousePhaseState({
    elapsedSec: 12,
    isAtAssembly: false,
    allFamilySafe: false,
    prepDone: true,
    quakeStartSec: 0,
    targetMagnitude: 9.1,
  });
  assert.equal(mildShake.phase, 'shaking');
  assert.equal(megaShake.phase, 'shaking');
  assert.equal(mildShake.magnitude, 6.0);
  assert.equal(megaShake.magnitude, 9.1);
  assert.ok(megaShake.quakeIntensity > mildShake.quakeIntensity);

  const mildAfter = evaluateHousePhaseState({
    elapsedSec: 47,
    isAtAssembly: false,
    allFamilySafe: false,
    prepDone: true,
    quakeStartSec: 0,
    targetMagnitude: 6.0,
  });
  const megaAfter = evaluateHousePhaseState({
    elapsedSec: 54,
    isAtAssembly: false,
    allFamilySafe: false,
    prepDone: true,
    quakeStartSec: 0,
    targetMagnitude: 9.1,
  });
  assert.equal(mildAfter.phase, 'aftershock');
  assert.equal(megaAfter.phase, 'aftershock');
  assert.ok(megaAfter.magnitude > mildAfter.magnitude);

  // Objectives show prep step active with packedCount
  const prepObjs = buildHouseObjectives({
    phase: 'prep_bag',
    packedCount: 2,
    dropCoverHeld: false,
    gasClosed: false,
    mcbTripped: false,
    bagPicked: false,
    familyJoined: 0,
    familyTotal: 4,
    familyInYard: 0,
    playerInYard: false,
  });
  assert.equal(prepObjs.length, 5);
  assert.equal(prepObjs[0].id, 'house_prep_bag');
  assert.equal(prepObjs[0].status, 'active');
  assert.ok(prepObjs[0].label.includes('2/6'));

  // Compass markers while empty-handed show nearby items + Tas Siaga
  const emptyCompass = buildHouseCompassMarkers({
    playerX: 1.0,
    playerZ: 1.8,
    camYaw: 0,
    phase: 'prep_bag',
    dropCoverHeld: false,
    gasClosed: false,
    mcbTripped: false,
    bagPicked: false,
    carriedItemId: null,
    packedItemIds: [],
    pendingFamily: [],
  });
  assert.ok(emptyCompass.markers.some((m) => m.id.startsWith('item_')));
  assert.ok(emptyCompass.markers.some((m) => m.id === 'tas_siaga_drop'));

  // Compass markers while carrying an item focus solely on Tas Siaga
  const carryCompass = buildHouseCompassMarkers({
    playerX: 1.0,
    playerZ: 1.8,
    camYaw: 0,
    phase: 'prep_bag',
    dropCoverHeld: false,
    gasClosed: false,
    mcbTripped: false,
    bagPicked: false,
    carriedItemId: 'first_aid',
    packedItemIds: [],
    pendingFamily: [],
  });
  assert.equal(carryCompass.markers.length, 1);
  assert.equal(carryCompass.markers[0].id, 'tas_siaga_drop');
  assert.equal(carryCompass.markers[0].isPrimary, true);
});

test('Mode Rumah post-quake obstacles, APAR, and medkits stay clear of walls/furniture/spawn and never block prep bag', () => {
  const checkClear = (x: number, z: number, label: string, minClear = 0.14) => {
    for (const c of HOUSE_COLLIDERS) {
      const inside =
        x > c.minX - minClear &&
        x < c.maxX + minClear &&
        z > c.minZ - minClear &&
        z < c.maxZ + minClear;
      assert.equal(inside, false, `${label} (${x}, ${z}) collides with ${c.id}`);
    }
  };

  assert.ok(HOUSE_OBSTACLES.length >= 5);
  assert.ok(HOUSE_OBSTACLES.some((o) => o.kind === 'jump'));
  assert.ok(HOUSE_OBSTACLES.some((o) => o.kind === 'crouch'));
  assert.ok(HOUSE_OBSTACLES.some((o) => o.kind === 'danger'));

  for (const obs of HOUSE_OBSTACLES) {
    checkClear(obs.x, obs.z, obs.id, 0.1);
    assert.ok(
      Math.hypot(obs.x - HOUSE_WORLD.playerSpawn.x, obs.z - HOUSE_WORLD.playerSpawn.z) >= 1.4,
      `${obs.id} overlaps playerSpawn`,
    );
    assert.ok(
      Math.hypot(obs.x - TAS_SIAGA_POS.x, obs.z - TAS_SIAGA_POS.z) >= 1.0,
      `${obs.id} overlaps Tas Siaga`,
    );
  }

  checkClear(HOUSE_EXTINGUISHER_POS.x, HOUSE_EXTINGUISHER_POS.z, 'apar', 0.12);
  for (const mk of HOUSE_MEDKITS) {
    checkClear(mk.x, mk.z, mk.id, 0.15);
  }
  assert.ok(HOUSE_STOVE_FIRE_POS.z < -5.3, 'stove fire should sit on north kitchen counter');
});

test('touch control sanitizer and touch-mode house objectives contain zero desktop keyboard labels', () => {
  const keyPattern = /\[(E|F|C|B|Space|SPASI|ESC|C\+E|F\/E|E\/F|Shift)\]|\(Merangkak & E\)|\(Tahan F\)|Bertahan\/E|Aksi\/F|\(B\)/i;

  const samples = [
    '[E] Ambil & Masukkan · Gempa M 8.0',
    'Waktu persiapan 2 menit! Masukkan ke Tas Siaga dekat pintu [E].',
    'Gempa M 8.0! Merunduk [C] di kolong Meja Makan & tahan [E]!',
    'Gempa susulan! Lindungi kepala [C+E] atau segera keluar rumah!',
    'Tekan [E/F] untuk memutus panel listrik pantai agar kabel aman!',
    'Lompati [Space] / merunduk [C] rintangan & lari ke Bukit Aman',
    'Tahan [F/E] untuk Matikan MCB',
    'Berlindung di kolong meja saat guncangan [C+E]',
    'SOP 1: Drop, Cover, Hold On (Merangkak & E)',
    'SOP 2: Atasi Bahaya & Hindari Lift (Tahan F)',
    'Bukit [B]',
    'Laut [B]',
    'Ambil APAR [E]',
    'Aksi/F & Bertahan/E',
  ];

  for (const s of samples) {
    const cleaned = cleanTouchControlText(s);
    assert.equal(keyPattern.test(cleaned), false, `Expected no keyboard tags in "${cleaned}" (from "${s}")`);
    assert.ok(cleaned.length > 0);
  }

  const touchObjs = buildHouseObjectives({
    phase: 'shaking',
    packedCount: 6,
    dropCoverHeld: false,
    gasClosed: false,
    mcbTripped: false,
    bagPicked: false,
    familyJoined: 0,
    familyTotal: 4,
    familyInYard: 0,
    playerInYard: false,
    isTouchMode: true,
  });
  for (const obj of touchObjs) {
    assert.equal(keyPattern.test(obj.label), false, `Objective still had keyboard tag: ${obj.label}`);
  }
});

test('all 26 Mode Rumah natural voice MP3 files exist on disk and are registered in audio manifest', () => {
  const manifestPath = path.resolve(process.cwd(), 'public', 'audio', 'manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as Record<string, string>;
  const requiredHouseKeys = [
    'houseStart',
    'housePrep',
    'housePrepDone',
    'houseBagCarry',
    'houseBagPacked',
    'houseBagRemoved',
    'houseBagDropped',
    'houseBagFull',
    'houseShaking',
    'houseShaking_6_0',
    'houseShaking_7_4',
    'houseShaking_8_2',
    'houseShaking_9_1',
    'houseEvacuation',
    'houseAftershock',
    'houseGasClosed',
    'houseMcbOff',
    'houseBagPicked',
    'houseFamilyJoined',
    'houseAssemblyReached',
    'houseAparPicked',
    'houseStoveFireOut',
    'houseMedkitUsed',
    'houseObsJump',
    'houseObsCrouch',
    'houseObsDanger',
  ];

  for (const key of requiredHouseKeys) {
    const relUrl = manifest[key];
    assert.ok(relUrl && relUrl.startsWith('/audio/'), `Missing manifest entry for ${key}`);
    const mp3Path = path.resolve(process.cwd(), 'public', relUrl.replace(/^\//, ''));
    assert.ok(fs.existsSync(mp3Path), `Missing MP3 file for ${key} at ${mp3Path}`);
    const stat = fs.statSync(mp3Path);
    assert.ok(stat.size > 15_000, `MP3 file for ${key} is unexpectedly small (${stat.size}B)`);
  }
});

test('getHouseZoneLesson provides non-empty educational content for every house zone', () => {
  const keys = ['dapur_lpg', 'ruang_makan_shelter', 'panel_mcb', 'halaman_aman'] as const;
  for (const key of keys) {
    const lesson = getHouseZoneLesson(key);
    assert.ok(lesson.title.length >= 5, `empty title for ${key}`);
    assert.ok(lesson.body.length >= 20, `empty body for ${key}`);
    assert.ok(['info', 'warning', 'safe'].includes(lesson.tone));
  }
});

test('computeHousePathWaypoints generates clean non-clipping waypoints between rooms and yard', () => {
  // 1. Same room: returns direct target
  const same = computeHousePathWaypoints(0, 0, 1, 1);
  assert.equal(same.length, 1);
  assert.equal(same[0].x, 1);
  assert.equal(same[0].z, 1);

  // 2. From bedroom to yard: routes through bedroom door, front door, porch, and yard
  const kuToYard = computeHousePathWaypoints(-5.0, -4.5, 0.0, 14.2);
  assert.ok(kuToYard.length >= 3);
  // First waypoint steps out of Kamar Utama near doorway x ~ -2.9, z ~ -3.3
  assert.ok(kuToYard[0].x > -3.2);
  // Last waypoint is target
  const last = kuToYard[kuToYard.length - 1];
  assert.equal(last.x, 0.0);
  assert.equal(last.z, 14.2);

  // 3. From living room to Dapur: routes through dapur entrance
  const livingToDapur = computeHousePathWaypoints(0.0, 0.0, 5.45, -4.65);
  assert.ok(livingToDapur.length >= 2);
  assert.ok(livingToDapur.some((p) => p.x >= 2.0 && p.z < -2.0));
  assert.equal(livingToDapur[livingToDapur.length - 1].x, 5.45);
});

test('house obstacles, stove fire, and task hold duration scale with earthquake magnitude', () => {
  assert.ok(getActiveHouseObstacles(6.0).length < getActiveHouseObstacles(7.4).length);
  assert.ok(getActiveHouseObstacles(7.4).length < getActiveHouseObstacles(8.2).length);
  assert.ok(getActiveHouseObstacles(8.2).length < getActiveHouseObstacles(9.1).length);

  assert.equal(isHouseStoveFireActive(6.0), false);
  assert.equal(isHouseStoveFireActive(7.4), true);
  assert.equal(isHouseStoveFireActive(9.1), true);

  assert.ok(getHouseTaskHoldScale(6.0) < getHouseTaskHoldScale(7.4));
  assert.ok(getHouseTaskHoldScale(7.4) < getHouseTaskHoldScale(8.2));
  assert.ok(getHouseTaskHoldScale(8.2) < getHouseTaskHoldScale(9.1));
});

test('evaluateHousePhaseState emits aftershock early warning before aftershockStartSec while indoors and clears in yard', () => {
  // For M 8.2: shakeDurationSec=18 -> quakeEndSec=23 -> aftershockStartSec=48s, warns during [43.5, 48)
  const earlyEvac = evaluateHousePhaseState({
    elapsedSec: 30,
    isAtAssembly: false,
    allFamilySafe: false,
    prepDone: true,
    quakeStartSec: 0,
    targetMagnitude: 8.2,
  });
  assert.equal(earlyEvac.phase, 'evacuation');
  assert.equal(earlyEvac.aftershockWarningSec, null);

  const imminent = evaluateHousePhaseState({
    elapsedSec: 45.5,
    isAtAssembly: false,
    allFamilySafe: false,
    prepDone: true,
    quakeStartSec: 0,
    targetMagnitude: 8.2,
  });
  assert.equal(imminent.phase, 'evacuation');
  assert.equal(imminent.aftershockWarningSec, 2.5);
  assert.ok(typeof imminent.aftershockExpectedMag === 'number' && imminent.aftershockExpectedMag >= 5.0);

  // Suppresses warning once player safely reaches assembly yard
  const inYard = evaluateHousePhaseState({
    elapsedSec: 45.5,
    isAtAssembly: true,
    allFamilySafe: false,
    prepDone: true,
    quakeStartSec: 0,
    targetMagnitude: 8.2,
  });
  assert.equal(inYard.aftershockWarningSec, null);
  assert.equal(inYard.aftershockExpectedMag, null);

  // Clears once aftershock shaking begins
  const duringAftershock = evaluateHousePhaseState({
    elapsedSec: 50,
    isAtAssembly: false,
    allFamilySafe: false,
    prepDone: true,
    quakeStartSec: 0,
    targetMagnitude: 8.2,
  });
  assert.equal(duringAftershock.phase, 'aftershock');
  assert.equal(duringAftershock.aftershockWarningSec, null);
});




