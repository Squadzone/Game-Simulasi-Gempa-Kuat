import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { BUILDING_EXTERIOR_CROWD, SCHOOL_COURTYARD_CROWD } from './ambientCrowd';
import { HOUSE_FAMILY_NPCS } from './houseEngine';
import { getRocketboxUrlForRole, type CharacterRole } from './playerCharacter';
import { ROCKETBOX_CHILD_URLS, ROCKETBOX_PLAYER_URL } from './rocketboxLoader';
import { ALL_TSUNAMI_NPCS } from './tsunamiEngine';

const PUBLIC_ROOT = path.resolve(process.cwd(), 'public');

function assertPublicAssetExists(url: string, label: string): void {
  assert.ok(url.startsWith('/assets/rocketbox/'), `${label}: expected /assets/rocketbox/ path, got ${url}`);
  const fullPath = path.join(PUBLIC_ROOT, url);
  assert.ok(fs.existsSync(fullPath), `${label}: missing file on disk at ${fullPath}`);
}

test('Building mode assigns 11 unique Rocketbox NPC models, none matching the player model', () => {
  assertPublicAssetExists(ROCKETBOX_PLAYER_URL, 'Building player');
  const officeRoles: CharacterRole[] = [
    'npc_worker',
    'npc_it',
    'npc_medic',
    'npc_archive',
    'npc_lobby',
    'npc_tech',
    'npc_exec',
    'npc_noc',
    'npc_patient',
    'npc_admin',
    'npc_guest',
  ];
  const seen = new Map<string, CharacterRole>();
  for (const role of officeRoles) {
    const url = getRocketboxUrlForRole(role);
    assertPublicAssetExists(url, `Building ${role}`);
    assert.notEqual(
      url,
      ROCKETBOX_PLAYER_URL,
      `Building ${role} must not duplicate player model (${ROCKETBOX_PLAYER_URL})`,
    );
    const prev = seen.get(url);
    assert.equal(prev, undefined, `Building ${role} duplicates ${prev} on ${url}`);
    seen.set(url, role);
  }
  assert.equal(seen.size, officeRoles.length);
});

test('Tsunami mode assigns 26 unique Rocketbox NPC models, none matching the player model', () => {
  assertPublicAssetExists(ROCKETBOX_PLAYER_URL, 'Tsunami player');
  const seen = new Map<string, string>();
  for (const npc of ALL_TSUNAMI_NPCS) {
    assertPublicAssetExists(npc.url, `Tsunami ${npc.id}`);
    assert.notEqual(
      npc.url,
      ROCKETBOX_PLAYER_URL,
      `Tsunami ${npc.id} (${npc.name}) must not duplicate player model (${ROCKETBOX_PLAYER_URL})`,
    );
    const prev = seen.get(npc.url);
    assert.equal(prev, undefined, `Tsunami ${npc.id} duplicates ${prev} on ${npc.url}`);
    seen.set(npc.url, npc.id);
  }
  assert.equal(seen.size, ALL_TSUNAMI_NPCS.length);
});

test('House mode assigns 4 unique Rocketbox family models, none matching the player model', () => {
  const seen = new Map<string, string>();
  for (const npc of HOUSE_FAMILY_NPCS) {
    assertPublicAssetExists(npc.modelUrl, `House ${npc.id}`);
    assert.notEqual(
      npc.modelUrl,
      ROCKETBOX_PLAYER_URL,
      `House ${npc.id} (${npc.name}) must not duplicate player model (${ROCKETBOX_PLAYER_URL})`,
    );
    const prev = seen.get(npc.modelUrl);
    assert.equal(prev, undefined, `House ${npc.id} duplicates ${prev} on ${npc.modelUrl}`);
    seen.set(npc.modelUrl, npc.id);
  }
  assert.equal(seen.size, HOUSE_FAMILY_NPCS.length);
});

test('School mode assigns 6 unique classmate models, none matching player_child', () => {
  assertPublicAssetExists(ROCKETBOX_CHILD_URLS.male, 'School player_child');
  const source = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/SchoolScene.tsx'),
    'utf8',
  );
  const blockMatch = source.match(/const studentNpcRigDefs[\s\S]*?=\s*\[([\s\S]*?)\];/);
  assert.ok(blockMatch, 'Expected studentNpcRigDefs array in SchoolScene.tsx');
  const models = [...blockMatch[1].matchAll(/model:\s*'([^']+)'/g)].map((m) => m[1]);
  assert.equal(models.length, 6, `Expected 6 school classmate models, got ${models.length}`);

  const seen = new Set<string>();
  for (const model of models) {
    const url = `/assets/rocketbox/${model}.glb`;
    assertPublicAssetExists(url, `School classmate ${model}`);
    assert.notEqual(
      url,
      ROCKETBOX_CHILD_URLS.male,
      `School classmate ${model} must not duplicate player_child (${ROCKETBOX_CHILD_URLS.male})`,
    );
    assert.ok(!seen.has(url), `Duplicate school classmate model: ${url}`);
    seen.add(url);
  }
});

test('Building and School ambient exterior crowds use unique existing Rocketbox models distinct from player', () => {
  const bldSeen = new Set<string>();
  assert.ok(BUILDING_EXTERIOR_CROWD.length >= 6);
  for (const npc of BUILDING_EXTERIOR_CROWD) {
    assertPublicAssetExists(npc.modelUrl, `Building ambient ${npc.id}`);
    assert.notEqual(npc.modelUrl, ROCKETBOX_PLAYER_URL);
    assert.ok(!bldSeen.has(npc.modelUrl), `Duplicate Building ambient model: ${npc.modelUrl}`);
    bldSeen.add(npc.modelUrl);
  }

  const schSeen = new Set<string>();
  assert.ok(SCHOOL_COURTYARD_CROWD.length >= 6);
  for (const npc of SCHOOL_COURTYARD_CROWD) {
    assertPublicAssetExists(npc.modelUrl, `School ambient ${npc.id}`);
    assert.notEqual(npc.modelUrl, ROCKETBOX_CHILD_URLS.male);
    assert.ok(!schSeen.has(npc.modelUrl), `Duplicate School ambient model: ${npc.modelUrl}`);
    schSeen.add(npc.modelUrl);
  }
});

