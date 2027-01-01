import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveWalkablePosition3D,
  stepNpcCompanion3D,
  type AxisBox,
  type NpcCompanion,
  type WalkableZone3D,
} from './earthquakeEngine';
import {
  HOUSE_COLLIDERS,
  HOUSE_FAMILY_NPCS,
  HOUSE_WORLD,
  getHouseSolidObstacleColliders,
  resolveHouseCollision,
  steerHouseNpcStep,
  stepHousePosition,
} from './houseEngine';
import {
  TSUNAMI_WORLD,
  getEvacRoadCenterX,
  getTsunamiHouseColliders,
  getTsunamiSolidObstacleColliders,
  resolveTsunamiCollision,
  steerTsunamiNpcStep,
  stepTsunamiPosition,
} from './tsunamiEngine';
import { createHouseDynamicEvents, resolveActorSeparation } from './dynamicRoutes';

function getFamilyRouteWaypointForTest(
  id: 'istri' | 'kakek' | 'nenek' | 'anak',
  stage: number,
): { x: number; z: number } {
  if (stage === 0) {
    if (id === 'istri') return { x: 2.6, z: -1.8 };
    if (id === 'nenek') return { x: -2.4, z: -3.3 };
    if (id === 'anak') return { x: -2.9, z: 2.75 };
    return { x: 1.5, z: 4.4 };
  }
  if (stage === 1) {
    if (id === 'istri') return { x: 1.8, z: 1.5 };
    if (id === 'nenek') return { x: -1.75, z: 1.2 };
    if (id === 'anak') return { x: -1.4, z: 3.85 };
    return { x: 1.0, z: 4.6 };
  }
  if (stage === 2) return { x: 0.5, z: 5.0 };
  if (stage === 3) return { x: 0.5, z: 7.0 };
  const offsets: Record<'istri' | 'kakek' | 'nenek' | 'anak', [number, number]> = {
    istri: [-1.1, 0.4],
    kakek: [1.0, 0.5],
    nenek: [0.9, -0.8],
    anak: [-0.9, -0.9],
  };
  const [ox, oz] = offsets[id];
  return {
    x: HOUSE_WORLD.assemblyCenter.x + ox,
    z: HOUSE_WORLD.assemblyCenter.z + oz,
  };
}

test('earthquakeEngine resolveWalkablePosition3D prevents thin-wall tunneling and settles cleanly in corners', () => {
  const zones: WalkableZone3D[] = [
    { id: 'room', minX: -6, maxX: 6, minZ: -6, maxZ: 6, y: 0 },
  ];
  const thinWall: AxisBox = {
    id: 'thin-part',
    minX: -0.1,
    maxX: 0.1,
    minZ: -5,
    maxZ: 5,
    floor: 'floor1',
  };
  // Simulate a huge lag-frame dash straight across a 0.2m partition wall from x=-0.8 to x=+1.2
  const res = resolveWalkablePosition3D(-0.8, 0, 0, 1.2, 0, 0.3, zones, [thinWall]);
  assert.ok(
    res.x <= -0.39,
    `Actor tunneled through thin wall! Expected x <= -0.39, got ${res.x}`,
  );

  // Corner convergence with two perpendicular walls
  const cornerWalls: AxisBox[] = [
    { id: 'wall-n', minX: -2, maxX: 2, minZ: 1.8, maxZ: 2.0, floor: 'floor1' },
    { id: 'wall-e', minX: 1.8, maxX: 2.0, minZ: -2, maxZ: 2, floor: 'floor1' },
  ];
  const corner = resolveWalkablePosition3D(1.0, 0, 1.0, 2.2, 2.2, 0.3, zones, cornerWalls);
  assert.ok(corner.x <= 1.505 && corner.z <= 1.505, `Corner clamp failed: (${corner.x}, ${corner.z})`);
});

test('earthquakeEngine stepNpcCompanion3D slides around blocking pillar and recovers safely outside solid box', () => {
  const zones: WalkableZone3D[] = [
    { id: 'hall', minX: -6, maxX: 6, minZ: -6, maxZ: 6, y: 0 },
  ];
  const pillar: AxisBox[] = [
    { id: 'pillar', minX: -0.8, maxX: 0.8, minZ: -0.6, maxZ: 0.6, floor: 'floor1' },
  ];
  const npc: NpcCompanion = {
    id: 'npc-test',
    name: 'Test NPC',
    floor: 'floor1',
    x: 0,
    y: 0,
    z: -1.4,
    yaw: 0,
    hp: 100,
    status: 'following',
    isProtecting: false,
    followSlotIndex: 0,
  };
  for (let i = 0; i < 90; i++) {
    stepNpcCompanion3D(npc, 0, 0, 3.0, Math.PI, false, false, 0.05, zones, pillar, []);
  }
  // Should slide laterally around the pillar and make meaningful progress toward z=3.0
  assert.ok(npc.z > 0.8, `NPC got pinned behind pillar at (${npc.x.toFixed(2)}, ${npc.z.toFixed(2)})`);
  const insidePillar = npc.x > -0.8 && npc.x < 0.8 && npc.z > -0.6 && npc.z < 0.6;
  assert.equal(insidePillar, false, 'NPC clipped inside pillar');

  // Verify stuck recovery never teleports inside a solid box
  const trappedNpc: NpcCompanion = {
    id: 'npc-rec',
    name: 'Recover NPC',
    floor: 'floor1',
    x: 0,
    y: 0,
    z: -1.0,
    yaw: 0,
    hp: 100,
    status: 'following',
    isProtecting: false,
    followSlotIndex: 0,
    stuckTimer: 1.4,
    trailCursor: 0,
  };
  stepNpcCompanion3D(
    trappedNpc,
    0,
    0,
    4.0,
    Math.PI,
    false,
    false,
    0.05,
    zones,
    pillar,
    [{ x: 0, y: 0, z: 0 }], // trail point sits directly inside pillar!
  );
  const insideAfterRecover =
    trappedNpc.x > -0.8 && trappedNpc.x < 0.8 && trappedNpc.z > -0.6 && trappedNpc.z < 0.6;
  assert.equal(insideAfterRecover, false, 'Recovery teleport placed NPC inside solid box');
});

test('houseEngine uses rounded circle-vs-AABB corners and prevents thin-wall tunneling', () => {
  // Check thin interior bedroom wall part_west_3 (minX=-3.32, maxX=-3.08, minZ=-2.55, maxZ=-1.25)
  const cross = stepHousePosition(-3.8, -1.9, -2.5, -1.9, 0.3, false, []);
  assert.ok(cross.x <= -3.61, `Player tunneled through 0.24m bedroom wall: x=${cross.x}`);

  // Verify circle-vs-AABB rounded corner near wall_s_left end (-0.55, 5.5) allows smooth diagonal clearance
  // Corner of wall_s_left is at (-0.55, 5.35..5.65). A circle at (-0.25, 5.20) is distance sqrt(0.3^2 + 0.15^2)=0.335
  const nearCorner = resolveHouseCollision(-0.22, 5.15, 0.34, false, []);
  assert.ok(
    Math.hypot(nearCorner.x - -0.55, nearCorner.z - 5.35) >= 0.339,
    'Circle must stay clear of doorway jamb corner',
  );
  // Square expanded AABB used to push all the way to x=-0.21 OR z=5.01; circle push keeps distance near 0.34
  assert.ok(
    nearCorner.z > 5.05,
    `Expected smooth rounded circle push instead of square corner bumper, got (${nearCorner.x}, ${nearCorner.z})`,
  );
});

test('houseEngine all 4 family NPCs navigate from spawn to assembly yard at M 9.1 with dynamic roof beam blocked', () => {
  for (const seed of [1, 2]) {
    const dynEv = createHouseDynamicEvents(seed)[0];
    const dynBoxes = [{ id: dynEv.id, ...dynEv.blockerBox }];
    const npcColliders = getHouseSolidObstacleColliders(9.1, true, false, dynBoxes);

    for (let idx = 0; idx < HOUSE_FAMILY_NPCS.length; idx++) {
      const def = HOUSE_FAMILY_NPCS[idx];
      let x = def.spawnX;
      let z = def.spawnZ;
      let stage = 0;
      let inYard = false;
      let bias: 1 | -1 = idx % 2 === 0 ? 1 : -1;

      for (let tick = 0; tick < 600 && !inYard; tick++) {
        let wp = getFamilyRouteWaypointForTest(def.id, stage);
        let usingDetour = false;
        const bb = dynEv.blockerBox;
        if (z < bb.minZ + 0.2 && wp.z > bb.maxZ - 0.2) {
          const midZ = (bb.minZ + bb.maxZ) * 0.5;
          const t = Math.max(0, Math.min(1, (midZ - z) / Math.max(0.01, wp.z - z)));
          const ix = x + (wp.x - x) * t;
          if (ix > bb.minX - 0.38 && ix < bb.maxX + 0.38) {
            wp = {
              x: dynEv.detourWaypoint.x,
              z: z < bb.minZ - 0.15 ? bb.minZ - 0.25 : dynEv.detourWaypoint.z,
            };
            usingDetour = true;
          }
        }
        const dist = Math.hypot(wp.x - x, wp.z - z);
        if (!usingDetour && dist < 0.65) {
          if (stage < 4) stage += 1;
          else inYard = true;
        } else {
          const res = steerHouseNpcStep(x, z, wp.x, wp.z, 2.65 * def.speedMul * 0.05, 0.3, npcColliders, bias);
          x = res.x;
          z = res.z;
          bias = res.steerBias;
        }
        for (const c of HOUSE_COLLIDERS) {
          assert.equal(
            x > c.minX && x < c.maxX && z > c.minZ && z < c.maxZ,
            false,
            `${def.id} (seed ${seed}) clipped inside ${c.id} at (${x.toFixed(2)}, ${z.toFixed(2)})`,
          );
        }
      }

      assert.equal(
        inYard,
        true,
        `${def.id} (seed ${seed}, blocked=${dynEv.branchSide}) got stuck at stage=${stage} (${x.toFixed(2)}, ${z.toFixed(2)})`,
      );
    }
  }
});

test('tsunamiEngine prevents thin-barrier tunneling and steers NPCs around overturned car and landslide', () => {
  const houses = getTsunamiHouseColliders();
  const solid = [...houses, ...getTsunamiSolidObstacleColliders(9.1, false, [])];

  // Thin barrier tunneling check (concrete barrier at z=96, w=4.0, d=1.0)
  const bx = getEvacRoadCenterX(96);
  const res = stepTsunamiPosition(bx, 94.0, bx, 98.5, 0.58, solid);
  assert.ok(res.z < 95.5, `Actor tunneled through concrete barrier! Got z=${res.z}`);

  // NPC starting directly behind overturned car at z=47 must steer smoothly uphill past it
  const carX = getEvacRoadCenterX(47) + 2.2;
  let nx = carX;
  let nz = 43.0;
  let bias: 1 | -1 = -1;
  for (let i = 0; i < 160; i++) {
    const nextZ = Math.min(TSUNAMI_WORLD.safeZoneCenter.z, nz + 10);
    const tx = getEvacRoadCenterX(nextZ);
    const dx = tx - nx;
    const dz = nextZ - nz;
    const d = Math.hypot(dx, dz);
    const step = steerTsunamiNpcStep(nx, nz, (dx / d) * 3.8, (dz / d) * 3.8, 0.05, 0.52, solid, bias);
    nx = step.x;
    nz = step.z;
    bias = step.steerBias;
  }
  assert.ok(nz > 55, `Tsunami NPC stalled on overturned car at (${nx.toFixed(2)}, ${nz.toFixed(2)})`);
});

test('earthquakeEngine inside-box escape never pushes actor into an adjacent solid wall', () => {
  const zones: WalkableZone3D[] = [
    { id: 'room', minX: -5, maxX: 5, minZ: -5, maxZ: 5, y: 0 },
  ];
  // Two adjacent boxes where boxA's nearest face (-X side) sits directly inside boxB
  const boxA: AxisBox = { id: 'box-a', minX: 0.0, maxX: 1.0, minZ: -0.5, maxZ: 0.5, floor: 'floor1' };
  const boxB: AxisBox = { id: 'box-b', minX: -0.8, maxX: 0.0, minZ: -0.5, maxZ: 0.5, floor: 'floor1' };
  // Actor center strictly inside boxA, closer to the shared wall (x=0.0) than the open side (+X or ±Z)
  const escaped = resolveWalkablePosition3D(0.15, 0, 0.0, 0.15, 0.0, 0.3, zones, [boxA, boxB]);
  const inA = escaped.x > boxA.minX && escaped.x < boxA.maxX && escaped.z > boxA.minZ && escaped.z < boxA.maxZ;
  const inB = escaped.x > boxB.minX && escaped.x < boxB.maxX && escaped.z > boxB.minZ && escaped.z < boxB.maxZ;
  assert.equal(inA, false, `Escaped actor still inside boxA: (${escaped.x}, ${escaped.z})`);
  assert.equal(inB, false, `Escaped actor pushed into adjacent boxB: (${escaped.x}, ${escaped.z})`);
});

test('all 3 engines back out cleanly from tight 3-wall U-pocket without clipping', () => {
  // 1a) earthquakeEngine stepNpcCompanion3D: tight U-pocket forces immediate 150deg back-out
  const eqZones: WalkableZone3D[] = [{ id: 'room', minX: -5, maxX: 5, minZ: -5, maxZ: 5, y: 0 }];
  const tightPocketEq: AxisBox[] = [
    { id: 'front', minX: -0.65, maxX: 0.65, minZ: 0.55, maxZ: 0.75, floor: 'floor1' },
    { id: 'left', minX: -0.65, maxX: -0.35, minZ: -0.9, maxZ: 0.75, floor: 'floor1' },
    { id: 'right', minX: 0.35, maxX: 0.65, minZ: -0.9, maxZ: 0.75, floor: 'floor1' },
  ];
  const eqNpc: NpcCompanion = {
    id: 'npc-u',
    name: 'U-Pocket NPC',
    floor: 'floor1',
    x: 0,
    y: 0,
    z: 0.308,
    yaw: 0,
    hp: 100,
    status: 'following',
    isProtecting: false,
    followSlotIndex: 0,
  };
  const eqTightRes = stepNpcCompanion3D(eqNpc, 0, 0, 3.0, Math.PI, false, false, 0.05, eqZones, tightPocketEq, []);
  assert.equal(eqTightRes.moved, true, 'Earthquake NPC froze inside tight U-pocket');
  assert.ok(eqNpc.z < 0.30, `Expected immediate 150deg back-out (-Z) in tight U-pocket, got (${eqNpc.x.toFixed(3)}, ${eqNpc.z.toFixed(3)})`);

  // 1b) earthquakeEngine stepNpcCompanion3D: wide U-pocket horizontal ping-pong must still trigger stuck recovery
  const widePocketEq: AxisBox[] = [
    { id: 'front', minX: -0.9, maxX: 0.9, minZ: 0.55, maxZ: 0.75, floor: 'floor1' },
    { id: 'left', minX: -0.9, maxX: -0.7, minZ: -0.9, maxZ: 0.75, floor: 'floor1' },
    { id: 'right', minX: 0.7, maxX: 0.9, minZ: -0.9, maxZ: 0.75, floor: 'floor1' },
  ];
  const eqWideNpc: NpcCompanion = {
    id: 'npc-wide-u',
    name: 'Wide U-Pocket NPC',
    floor: 'floor1',
    x: 0,
    y: 0,
    z: 0.25,
    yaw: 0,
    hp: 100,
    status: 'following',
    isProtecting: false,
    followSlotIndex: 0,
  };
  const safeTrail = [{ x: 0, y: 0, z: -1.5 }];
  let recoveredToTrail = false;
  let maxStuck = 0;
  for (let i = 0; i < 65; i++) {
    stepNpcCompanion3D(eqWideNpc, 0, 0, 3.0, Math.PI, false, false, 0.05, eqZones, widePocketEq, safeTrail);
    if ((eqWideNpc.stuckTimer ?? 0) > maxStuck) maxStuck = eqWideNpc.stuckTimer ?? 0;
    if (eqWideNpc.z < -1.0) {
      recoveredToTrail = true;
      break;
    }
  }
  assert.equal(
    recoveredToTrail,
    true,
    `Expected Earthquake NPC oscillating in wide U-pocket to recover to trail (maxStuck=${maxStuck.toFixed(2)}, pos=(${eqWideNpc.x.toFixed(3)}, ${eqWideNpc.z.toFixed(3)}))`,
  );

  // 2) houseEngine steerHouseNpcStep (in open assembly yard region; tight pocket forces immediate 150deg back-out)
  const baseZ = 8.2;
  const uPocketHouse = [
    { id: 'h-front', minX: -0.65, maxX: 0.65, minZ: baseZ + 0.55, maxZ: baseZ + 0.75, kind: 'wall' as const },
    { id: 'h-left', minX: -0.65, maxX: -0.35, minZ: baseZ - 0.9, maxZ: baseZ + 0.75, kind: 'wall' as const },
    { id: 'h-right', minX: 0.35, maxX: 0.65, minZ: baseZ - 0.9, maxZ: baseZ + 0.75, kind: 'wall' as const },
  ];
  const hStartZ = baseZ + 0.248;
  const hRes = steerHouseNpcStep(0, hStartZ, 0, baseZ + 3.0, 0.14, 0.3, uPocketHouse, 1);
  assert.ok(hRes.movedDist > 0.05, `House NPC stalled in U-pocket: moved=${hRes.movedDist.toFixed(3)}`);
  assert.ok(hRes.z < hStartZ, `Expected House NPC to back out (-Z) from ${hStartZ.toFixed(3)}, got z=${hRes.z.toFixed(3)}`);

  // 3) tsunamiEngine steerTsunamiNpcStep (tight pocket forces immediate 150deg back-out)
  const tsBaseZ = 60.0;
  const uPocketTs = [
    { id: 't-front', minX: -1.0, maxX: 1.0, minZ: tsBaseZ + 0.8, maxZ: tsBaseZ + 1.2 },
    { id: 't-left', minX: -1.0, maxX: -0.6, minZ: tsBaseZ - 1.2, maxZ: tsBaseZ + 1.2 },
    { id: 't-right', minX: 0.6, maxX: 1.0, minZ: tsBaseZ - 1.2, maxZ: tsBaseZ + 1.2 },
  ];
  const tStartZ = tsBaseZ + 0.278;
  const tRes = steerTsunamiNpcStep(0, tStartZ, 0, 3.8, 0.05, 0.52, uPocketTs, 1);
  assert.ok(tRes.movedDist > 0.05, `Tsunami NPC stalled in U-pocket: moved=${tRes.movedDist.toFixed(3)}`);
  assert.ok(tRes.z < tStartZ, `Expected Tsunami NPC to back out (-Z) from ${tStartZ.toFixed(3)}, got z=${tRes.z.toFixed(3)}`);
});

test('houseEngine and tsunamiEngine clamp high-speed diagonal corner dashes cleanly and eject from adjacent boxes', () => {
  // House diagonal corner dash
  const hWalls = [
    { id: 'hw-n', minX: -2, maxX: 2, minZ: 8.6, maxZ: 8.9, kind: 'wall' as const },
    { id: 'hw-e', minX: 1.8, maxX: 2.1, minZ: 6.5, maxZ: 8.9, kind: 'wall' as const },
  ];
  const hCorner = stepHousePosition(0.8, 7.6, 2.8, 9.6, 0.34, false, hWalls);
  assert.ok(hCorner.x <= 1.47 && hCorner.z <= 8.27, `House diagonal corner leak: (${hCorner.x}, ${hCorner.z})`);

  // Tsunami adjacent inside-box ejection + diagonal corner dash
  const tBoxes = [
    { id: 'tb-a', minX: 0.0, maxX: 1.5, minZ: 60.0, maxZ: 61.5 },
    { id: 'tb-b', minX: -1.5, maxX: 0.0, minZ: 60.0, maxZ: 61.5 },
  ];
  const tEject = resolveTsunamiCollision(0.2, 60.75, 0.58, tBoxes);
  const inTA = tEject.x > 0.0 && tEject.x < 1.5 && tEject.z > 60.0 && tEject.z < 61.5;
  const inTB = tEject.x > -1.5 && tEject.x < 0.0 && tEject.z > 60.0 && tEject.z < 61.5;
  assert.equal(inTA, false, `Tsunami actor stuck inside tb-a: (${tEject.x}, ${tEject.z})`);
  assert.equal(inTB, false, `Tsunami actor ejected into adjacent tb-b: (${tEject.x}, ${tEject.z})`);

  const tWalls = [
    { id: 'tw-n', minX: -3, maxX: 3, minZ: 62.0, maxZ: 62.4 },
    { id: 'tw-e', minX: 2.0, maxX: 2.4, minZ: 58.0, maxZ: 62.4 },
  ];
  const tCorner = stepTsunamiPosition(0.5, 60.0, 4.0, 64.0, 0.58, tWalls);
  assert.ok(tCorner.x <= 1.43 && tCorner.z <= 61.43, `Tsunami diagonal corner leak: (${tCorner.x}, ${tCorner.z})`);
});

test('resolveActorSeparation separates overlapping crowds cleanly and swept post-separation re-clamp stops thin-wall tunneling', () => {
  // 4 actors spawned at identical coordinates must separate cleanly with finite values
  const crowd = [
    { x: 0, z: 0, radius: 0.34, immovable: false },
    { x: 0, z: 0, radius: 0.3, immovable: false },
    { x: 0, z: 0, radius: 0.3, immovable: false },
    { x: 0, z: 0, radius: 0.3, immovable: false },
  ];
  resolveActorSeparation(crowd);
  for (let i = 0; i < crowd.length; i++) {
    assert.ok(Number.isFinite(crowd[i].x) && Number.isFinite(crowd[i].z), 'Non-finite separation coordinate');
  }
  const dist01Single = Math.hypot(crowd[1].x - crowd[0].x, crowd[1].z - crowd[0].z);
  assert.ok(dist01Single >= 0.5, `Expected immediate radial fan-out >= 0.5, got ${dist01Single.toFixed(3)}`);
  resolveActorSeparation(crowd);
  resolveActorSeparation(crowd);
  const dist01 = Math.hypot(crowd[1].x - crowd[0].x, crowd[1].z - crowd[0].z);
  assert.ok(dist01 >= 0.62, `Expected separated distance >= 0.62 after convergence, got ${dist01.toFixed(3)}`);

  // Simulate crowding push across House 0.24m interior wall part_west_3 (-3.32..-3.08, z:-2.55..-1.25)
  const hPreX = -3.72;
  const hPreZ = -1.9;
  const hPush = [{ x: hPreX, z: hPreZ, radius: 0.34 }, { x: -3.98, z: -1.9, radius: 0.3 }];
  resolveActorSeparation(hPush);
  // Raw point clamp could snap across thin wall if pushed deeply; swept step must hold player on west side
  const clampedH = stepHousePosition(hPreX, hPreZ, -2.85, hPreZ, 0.34, false, []);
  assert.ok(clampedH.x <= -3.65, `House post-separation swept clamp tunneled through bedroom wall: x=${clampedH.x}`);

  // Simulate crowding push across a thin Tsunami barrier at z=62.0..62.3
  const thinTs = [{ id: 'thin-bar', minX: -2, maxX: 2, minZ: 62.0, maxZ: 62.3 }];
  const clampedTs = stepTsunamiPosition(0, 61.35, 0, 63.1, 0.58, thinTs);
  assert.ok(clampedTs.z <= 61.43, `Tsunami post-separation swept clamp tunneled through barrier: z=${clampedTs.z}`);
});


