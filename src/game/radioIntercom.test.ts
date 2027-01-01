import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  computeWalkieStaticEnvelope,
  resolveFallbackManifestKey,
  resolveRadioChannelMode,
  RadioAlertSystem,
  type RadioSubtitle,
} from '../utils/radioAlert.ts';

test('resolveRadioChannelMode maps house, tsunami, and building/school messages accurately', () => {
  assert.equal(resolveRadioChannelMode('houseEvacuation'), 'home');
  assert.equal(resolveRadioChannelMode('houseGasClosed'), 'home');
  assert.equal(resolveRadioChannelMode('tsunamiReceding'), 'walkie');
  assert.equal(resolveRadioChannelMode('tsunamiNpcJoined'), 'walkie');
  assert.equal(resolveRadioChannelMode('pWave'), 'intercom');
  assert.equal(resolveRadioChannelMode('schoolAlarmPulled'), 'intercom');
  assert.equal(resolveRadioChannelMode(undefined, 'Air laut surut jauh! Lari ke bukit!'), 'walkie');
  assert.equal(
    resolveRadioChannelMode(undefined, 'Seluruh keluarga selamat di halaman terbuka dengan Tas Siaga.'),
    'home',
  );
  assert.equal(resolveRadioChannelMode(undefined, 'Guncangan mereda! Tutup gas LPG.'), 'intercom');
});

test('computeWalkieStaticEnvelope keeps home clean and scales walkie stronger than intercom', () => {
  const home = computeWalkieStaticEnvelope('home', 1.15, 'danger');
  assert.equal(home.staticEnabled, false);
  assert.equal(home.hissGain, 0);
  assert.equal(home.crackleGain, 0);
  assert.equal(home.carrierGain, 0);
  assert.equal(home.pttClickGain, 0);
  assert.equal(home.dropoutBlipCount, 0);

  const intercomInfo = computeWalkieStaticEnvelope('intercom', 0.72, 'info');
  const intercomDanger = computeWalkieStaticEnvelope('intercom', 1.15, 'danger');
  const walkieDanger = computeWalkieStaticEnvelope('walkie', 1.15, 'danger');

  assert.equal(intercomInfo.staticEnabled, true);
  assert.ok(intercomDanger.hissGain > intercomInfo.hissGain);
  assert.ok(intercomDanger.crackleGain > intercomInfo.crackleGain);
  assert.ok(intercomDanger.squelchTailSec > intercomInfo.squelchTailSec);
  assert.ok(walkieDanger.hissGain > intercomDanger.hissGain);
  assert.ok(walkieDanger.crackleGain > intercomDanger.crackleGain);
  assert.ok(walkieDanger.rogerBeepHiHz > intercomDanger.rogerBeepHiHz);
  assert.ok(walkieDanger.dropoutBlipCount >= intercomDanger.dropoutBlipCount);

  // Verify safe non-harsh upper bounds
  assert.ok(walkieDanger.hissGain <= 0.025);
  assert.ok(walkieDanger.crackleGain <= 0.04);
  assert.ok(walkieDanger.carrierGain <= 0.015);
  assert.ok(walkieDanger.lfoDepth > 0 && walkieDanger.lfoDepth <= 0.45);
});

test('RadioAlertSystem emits channel metadata on active subtitles', () => {
  const prevWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = {
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
  };
  try {
    const received: RadioSubtitle[] = [];
    const radio = new RadioAlertSystem((sub) => {
      received.push(sub);
    });
    radio.setMuted(true);
    radio.broadcast('Gelombang tsunami mendekat!', 'danger', 'danger', 4000, 'tsunamiApproaching');
    assert.ok(received.length >= 1);
    assert.equal(received[0].active, true);
    assert.equal(received[0].channel, 'walkie');
    radio.dispose();
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  }
});

test('resolveFallbackManifestKey maps dynamic collapse and alert messages to real MP3 manifest files', () => {
  const manifest = JSON.parse(fs.readFileSync('public/audio/manifest.json', 'utf8')) as Record<
    string,
    string | null
  >;
  const samples = [
    'Plafon koridor runtuh! Ambil jalur kanan.',
    'Balok atap runtuh! Ikuti jalur samping.',
    'Longsor menutup sebagian jalan! Ambil jalur barat.',
    'Air laut surut jauh! Segera naik ke bukit!',
    'Tas Siaga diambil (6/6 esensial).',
    'Regulator Gas LPG berhasil ditutup!',
    'Api kecil di kompor padam!',
    'Kotak P3K digunakan (+25 HP).',
    'Panel listrik pantai diputus.',
    'Gempa susulan! Merunduk dan lindungi kepala!',
    'Jangan gunakan lift!',
  ];
  for (const s of samples) {
    const key = resolveFallbackManifestKey(s);
    assert.ok(key, `Expected fallback MP3 key for: ${s}`);
    const mp3Path = manifest[key];
    assert.ok(mp3Path, `Manifest missing key "${key}" for: ${s}`);
    assert.ok(fs.existsSync(`public${mp3Path}`), `MP3 file missing on disk: public${mp3Path}`);
  }
});
