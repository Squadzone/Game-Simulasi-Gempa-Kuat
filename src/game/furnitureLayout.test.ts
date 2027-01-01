import assert from 'node:assert/strict';
import test from 'node:test';
import { OFFICE_FURNITURE_PLACEMENTS } from './officeFurniture';
import {
  BUILDING_DOORWAY_EXCLUSIONS,
  BUILDING_NPC_SPAWN_POOLS,
  BUILDING_TASK_SLOT_POOLS,
} from './runLayout';
import {
  EMERGENCY_BAG_ITEMS,
  HOUSE_COLLIDERS,
  HOUSE_FAMILY_NPCS,
  HOUSE_SHELTER_SPOTS,
  HOUSE_TASKS,
  HOUSE_WORLD,
} from './houseEngine';
import type { FloorId } from './earthquakeEngine';

function getFootprint(item: {
  x: number;
  z: number;
  w: number;
  d: number;
  rotY?: number;
}) {
  const rotY = item.rotY ?? 0;
  const cos = Math.abs(Math.cos(rotY));
  const sin = Math.abs(Math.sin(rotY));
  const halfX = (item.w * cos + item.d * sin) * 0.5;
  const halfZ = (item.w * sin + item.d * cos) * 0.5;
  return {
    minX: item.x - halfX + 0.03,
    maxX: item.x + halfX - 0.03,
    minZ: item.z - halfZ + 0.03,
    maxZ: item.z + halfZ - 0.03,
  };
}

function boxesOverlap(
  a: { minX: number; maxX: number; minZ: number; maxZ: number },
  b: { minX: number; maxX: number; minZ: number; maxZ: number },
): boolean {
  return a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
}

function pointInExpandedBox(
  px: number,
  pz: number,
  b: { minX: number; maxX: number; minZ: number; maxZ: number },
  margin: number,
): boolean {
  return (
    px > b.minX - margin &&
    px < b.maxX + margin &&
    pz > b.minZ - margin &&
    pz < b.maxZ + margin
  );
}

test('all solid office furniture placements stay clear of doorways, NPC spawns, and floor task slots', () => {
  const taskFloorMap: Record<keyof typeof BUILDING_TASK_SLOT_POOLS, FloorId> = {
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

  for (const item of OFFICE_FURNITURE_PLACEMENTS) {
    if (!item.solid) continue;
    const box = getFootprint(item);

    // 1. Must never block any doorway mouth exclusion
    for (const door of BUILDING_DOORWAY_EXCLUSIONS[item.floor]) {
      assert.equal(
        boxesOverlap(box, door),
        false,
        `${item.floor} ${item.assetId} at (${item.x},${item.z}) overlaps doorway ${door.id}`,
      );
    }

    // 2. Must never trap any NPC spawn point on the same floor
    for (const [npcId, pool] of Object.entries(BUILDING_NPC_SPAWN_POOLS)) {
      for (const slot of pool) {
        if (slot.floor !== item.floor) continue;
        assert.equal(
          pointInExpandedBox(slot.x, slot.z, box, 0.24),
          false,
          `${item.floor} ${item.assetId} at (${item.x},${item.z}) overlaps ${npcId} spawn (${slot.x},${slot.z})`,
        );
      }
    }

    // 3. Must never block any interactive task standing position on the same floor
    for (const [taskKey, pool] of Object.entries(BUILDING_TASK_SLOT_POOLS)) {
      const floor = taskFloorMap[taskKey as keyof typeof BUILDING_TASK_SLOT_POOLS];
      if (floor !== item.floor) continue;
      for (const slot of pool) {
        assert.equal(
          pointInExpandedBox(slot.x, slot.z, box, 0.2),
          false,
          `${item.floor} ${item.assetId} at (${item.x},${item.z}) blocks task ${taskKey} (${slot.x},${slot.z})`,
        );
      }
    }

    // 4. Floor 5 player spawn (-0.1, 0.55) and Desk 1/2 shelters must remain unobstructed
    if (item.floor === 'floor5') {
      assert.equal(
        pointInExpandedBox(-0.1, 0.55, box, 0.35),
        false,
        `floor5 ${item.assetId} overlaps player spawn`,
      );
      const desk1 = { minX: -2.4, maxX: -0.6, minZ: -1.1, maxZ: -0.1 };
      const desk2 = { minX: -2.55, maxX: -0.75, minZ: 1.62, maxZ: 2.58 };
      assert.equal(boxesOverlap(box, desk1), false, `floor5 ${item.assetId} overlaps Desk 1`);
      assert.equal(boxesOverlap(box, desk2), false, `floor5 ${item.assetId} overlaps Desk 2`);
    }
  }
});

test('house furniture colliders stay clear of player spawn, family spawns, tasks, and emergency bag pickups', () => {
  const solidFurniture = HOUSE_COLLIDERS.filter(
    (c) => c.kind === 'furniture' && !c.crouchPassable,
  );

  for (const box of solidFurniture) {
    assert.equal(
      pointInExpandedBox(HOUSE_WORLD.playerSpawn.x, HOUSE_WORLD.playerSpawn.z, box, 0.3),
      false,
      `House collider ${box.id} overlaps playerSpawn`,
    );

    for (const task of HOUSE_TASKS) {
      assert.equal(
        pointInExpandedBox(task.x, task.z, box, 0.2),
        false,
        `House collider ${box.id} blocks task ${task.id}`,
      );
    }

    for (const item of EMERGENCY_BAG_ITEMS) {
      assert.equal(
        pointInExpandedBox(item.pickupPos.x, item.pickupPos.z, box, 0.12),
        false,
        `House collider ${box.id} blocks bag item pickup ${item.id}`,
      );
    }

    for (const npc of HOUSE_FAMILY_NPCS) {
      assert.equal(
        pointInExpandedBox(npc.spawnX, npc.spawnZ, box, 0.22),
        false,
        `House collider ${box.id} overlaps family NPC ${npc.id}`,
      );
    }

    for (const spot of HOUSE_SHELTER_SPOTS) {
      assert.equal(
        pointInExpandedBox(spot.x, spot.z, box, 0.15),
        false,
        `House collider ${box.id} blocks shelter ${spot.id}`,
      );
    }
  }
});
