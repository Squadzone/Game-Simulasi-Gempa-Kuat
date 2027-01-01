import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { FLOOR_ELEVATION, type WalkableZone3D } from './earthquakeEngine';
import {
  BUILDING_CARPET_ZONES,
  FOOTSTEP_SAMPLE_PATHS,
  HOUSE_CARPET_ZONES,
  getFootstepAudioProfile,
  isOnEmergencyStairs,
  resolveBuildingFootstepSurface,
  resolveHouseFootstepSurface,
  type FootstepSampleKey,
} from './footstepSurface';

const SAMPLE_STAIR_ZONES: WalkableZone3D[] = [
  { id: 'stair-w-5-4-top', minX: -5.95, maxX: -4.45, minZ: 4.26, maxZ: 5.42, y: FLOOR_ELEVATION.floor5 },
  {
    id: 'stair-w-5-4-f1',
    minX: -8.35,
    maxX: -5.55,
    minZ: 4.26,
    maxZ: 5.42,
    y: FLOOR_ELEVATION.floor5,
    rampAxis: 'x',
    yStart: (FLOOR_ELEVATION.floor5 + FLOOR_ELEVATION.floor4) * 0.5,
    yEnd: FLOOR_ELEVATION.floor5,
  },
  {
    id: 'stair-w-5-4-mid',
    minX: -8.98,
    maxX: -7.95,
    minZ: 4.26,
    maxZ: 7.74,
    y: (FLOOR_ELEVATION.floor5 + FLOOR_ELEVATION.floor4) * 0.5,
  },
  { id: 'f5-anx-room', minX: 4.65, maxX: 9.45, minZ: -6.25, maxZ: 2.65, y: FLOOR_ELEVATION.floor5 },
];

test('building footstep surface distinguishes carpet rugs, ceramic floors, and emergency stairs accurately', () => {
  // Floor 5 office woven area rug
  assert.equal(
    resolveBuildingFootstepSurface('floor5', -1.35, FLOOR_ELEVATION.floor5, 0.75, SAMPLE_STAIR_ZONES, false),
    'carpet',
  );
  // Floor 5 east co-working rug
  assert.equal(
    resolveBuildingFootstepSurface('floor5', 2.05, FLOOR_ELEVATION.floor5, -1.42, SAMPLE_STAIR_ZONES, false),
    'carpet',
  );
  // Floor 5 meeting alcove carpeted room
  assert.equal(
    resolveBuildingFootstepSurface('floor5', 3.35, FLOOR_ELEVATION.floor5, 9.05, SAMPLE_STAIR_ZONES, false),
    'carpet',
  );
  // Floor 1 lobby north & south waiting rugs
  assert.equal(
    resolveBuildingFootstepSurface('floor1', -1.85, FLOOR_ELEVATION.floor1, -3.7, SAMPLE_STAIR_ZONES, false),
    'carpet',
  );
  assert.equal(
    resolveBuildingFootstepSurface('floor1', -2.1, FLOOR_ELEVATION.floor1, 6.85, SAMPLE_STAIR_ZONES, false),
    'carpet',
  );
  // Building open corridor ceramic tile (just outside west stair door)
  assert.equal(
    resolveBuildingFootstepSurface('floor5', -4.65, FLOOR_ELEVATION.floor5, 4.8, SAMPLE_STAIR_ZONES, false),
    'ceramic',
  );
  // Building floor 5 east annex room ceramic tile (must NOT be misclassified as stairs)
  assert.equal(
    resolveBuildingFootstepSurface('floor5', 7.1, FLOOR_ELEVATION.floor5, -1.0, SAMPLE_STAIR_ZONES, false),
    'ceramic',
  );
  // Inside emergency stairwell top landing shaft (x <= -5.0)
  assert.equal(
    resolveBuildingFootstepSurface('floor5', -5.45, FLOOR_ELEVATION.floor5, 4.8, SAMPLE_STAIR_ZONES, false),
    'stairs',
  );
  // Mid-way down sloped emergency stair flight
  const midFlightY = (FLOOR_ELEVATION.floor5 + FLOOR_ELEVATION.floor4) * 0.5 + 0.9;
  assert.equal(
    resolveBuildingFootstepSurface('floor5', -7.0, midFlightY, 4.8, SAMPLE_STAIR_ZONES, false),
    'stairs',
  );
  // Mid-landing between floor 5 and floor 4
  assert.equal(
    isOnEmergencyStairs(-8.4, (FLOOR_ELEVATION.floor5 + FLOOR_ELEVATION.floor4) * 0.5, 6.0, SAMPLE_STAIR_ZONES),
    true,
  );
  // School mode returns ceramic cleanly without matching building floor 5 rugs
  assert.equal(
    resolveBuildingFootstepSurface('floor5', -1.35, 0, 0.75, SAMPLE_STAIR_ZONES, true),
    'ceramic',
  );
});

test('house footstep surface distinguishes bedroom/living rugs from ceramic hallway & kitchen tiles', () => {
  // Family room rug, guest room rug, master bedroom rug, welcome mat -> carpet
  assert.equal(resolveHouseFootstepSurface(-0.35, -0.75), 'carpet');
  assert.equal(resolveHouseFootstepSurface(4.55, 3.45), 'carpet');
  assert.equal(resolveHouseFootstepSurface(-4.35, -5.2), 'carpet');
  assert.equal(resolveHouseFootstepSurface(0.5, 4.92), 'carpet');

  // Kitchen / hallway / front terrace tiles -> ceramic
  assert.equal(resolveHouseFootstepSurface(4.2, -4.5), 'ceramic');
  assert.equal(resolveHouseFootstepSurface(0.5, 6.5), 'ceramic');
  assert.equal(resolveHouseFootstepSurface(-2.5, 1.5), 'ceramic');

  assert.ok(BUILDING_CARPET_ZONES.length >= 5);
  assert.ok(HOUSE_CARPET_ZONES.length >= 6);
});

test('footstep audio profiles maintain realistic loudness, reverb, and MP3 asset presence', () => {
  const ceramicWalk = getFootstepAudioProfile('ceramic', false, false);
  const carpetWalk = getFootstepAudioProfile('carpet', false, false);
  const stairsWalk = getFootstepAudioProfile('stairs', false, false);
  const ceramicCrouch = getFootstepAudioProfile('ceramic', true, false);
  const stairsSprint = getFootstepAudioProfile('stairs', false, true);

  assert.ok(stairsWalk.gain > ceramicWalk.gain && ceramicWalk.gain > carpetWalk.gain);
  assert.ok(stairsWalk.reverbSend > ceramicWalk.reverbSend && ceramicWalk.reverbSend > carpetWalk.reverbSend);
  assert.ok(ceramicCrouch.gain < ceramicWalk.gain);
  assert.ok(stairsSprint.gain > stairsWalk.gain);
  assert.ok(stairsSprint.maxRate > stairsWalk.maxRate);
  assert.ok(carpetWalk.lowpassHz < stairsWalk.lowpassHz && stairsWalk.lowpassHz < ceramicWalk.lowpassHz);
  assert.ok(carpetWalk.attackFadeSec > ceramicWalk.attackFadeSec);
  assert.ok(stairsWalk.wetPreDelaySec > ceramicWalk.wetPreDelaySec && ceramicWalk.wetPreDelaySec > carpetWalk.wetPreDelaySec);
  assert.equal(ceramicWalk.eqType, 'highshelf');
  assert.equal(carpetWalk.eqType, 'peaking');
  assert.equal(stairsWalk.eqType, 'peaking');

  // Verify every MP3 key exists in manifest.json and on disk with valid size
  const manifest = JSON.parse(fs.readFileSync('public/audio/manifest.json', 'utf8')) as Record<string, string>;
  for (const key of Object.keys(FOOTSTEP_SAMPLE_PATHS) as FootstepSampleKey[]) {
    assert.equal(manifest[key], FOOTSTEP_SAMPLE_PATHS[key], `Missing manifest entry for ${key}`);
    const diskPath = `public${FOOTSTEP_SAMPLE_PATHS[key]}`;
    assert.ok(fs.existsSync(diskPath), `Missing MP3 file on disk: ${diskPath}`);
    assert.ok(fs.statSync(diskPath).size > 2000, `MP3 file unexpectedly tiny: ${diskPath}`);
  }
});
