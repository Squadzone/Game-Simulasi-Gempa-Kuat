import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import {
  AUDIO_MAGNITUDE_TIERS,
  computeWalkieStaticEnvelope,
  formatPWaveMessage,
  resolveFallbackManifestKey,
  resolveMagnitudeRadioAlert,
  resolveRadioChannelMode,
  resolveRadioManifestKey,
  snapAudioMagnitudeTier,
  RadioAlertSystem,
  type MagnitudeAlertMode,
  type RadioSubtitle,
} from '../utils/radioAlert.ts';

test('resolveRadioChannelMode maps house, tsunami, and building/school messages accurately', () => {
  assert.equal(resolveRadioChannelMode('houseEvacuation'), 'home');
  assert.equal(resolveRadioChannelMode('houseGasClosed'), 'home');
  assert.equal(resolveRadioChannelMode('tsunamiReceding'), 'walkie');
  assert.equal(resolveRadioChannelMode('tsunamiNpcJoined'), 'walkie');
  assert.equal(resolveRadioChannelMode('pWave'), 'intercom');
  assert.equal(resolveRadioChannelMode('pWave_6_0'), 'intercom');
  assert.equal(resolveRadioChannelMode('schoolPWave_6_0'), 'intercom');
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

test('resolveMagnitudeRadioAlert maps all 4 modes x 4 magnitudes to distinct magnitude-matched MP3 files', () => {
  const manifest = JSON.parse(fs.readFileSync('public/audio/manifest.json', 'utf8')) as Record<
    string,
    string | null
  >;
  const modePrefixes: Record<MagnitudeAlertMode, { prefix: string; channel: 'intercom' | 'walkie' | 'home' }> = {
    building: { prefix: 'pWave', channel: 'intercom' },
    school: { prefix: 'schoolPWave', channel: 'intercom' },
    tsunami: { prefix: 'tsunamiQuake', channel: 'walkie' },
    house: { prefix: 'houseShaking', channel: 'home' },
  };

  assert.equal(snapAudioMagnitudeTier(6.0), 6.0);
  assert.equal(snapAudioMagnitudeTier(7.4), 7.4);
  assert.equal(snapAudioMagnitudeTier(8.2), 8.2);
  assert.equal(snapAudioMagnitudeTier(9.1), 9.1);

  for (const mode of Object.keys(modePrefixes) as MagnitudeAlertMode[]) {
    const { prefix, channel } = modePrefixes[mode];
    const seenHashes = new Set<string>();

    for (const tier of AUDIO_MAGNITUDE_TIERS) {
      const suffix = tier.toFixed(1).replace('.', '_');
      const expectedKey = `${prefix}_${suffix}`;
      const expectedComma = tier.toFixed(1).replace('.', ',');
      const alert = resolveMagnitudeRadioAlert(mode, tier);

      assert.equal(alert.tier, tier);
      assert.equal(alert.label, `M ${tier.toFixed(1)}`);
      assert.equal(alert.messageKey, expectedKey);
      assert.ok(
        alert.text.includes(`M ${expectedComma}`),
        `Expected alert text "${alert.text}" to announce M ${expectedComma}`,
      );
      assert.equal(resolveRadioChannelMode(alert.messageKey, alert.text), channel);
      assert.equal(resolveRadioManifestKey(alert.text), expectedKey);
      assert.equal(resolveRadioManifestKey(alert.text, alert.messageKey), expectedKey);

      const mp3Url = manifest[expectedKey];
      assert.ok(mp3Url, `Manifest missing magnitude audio key "${expectedKey}"`);
      const diskPath = `public${mp3Url}`;
      assert.ok(fs.existsSync(diskPath), `MP3 file missing on disk: ${diskPath}`);
      const bytes = fs.readFileSync(diskPath);
      assert.ok(bytes.length > 8000, `MP3 file looks empty/corrupt: ${diskPath}`);

      const hash = crypto.createHash('sha256').update(bytes).digest('hex');
      assert.ok(
        !seenHashes.has(hash),
        `Duplicate MP3 content detected for ${expectedKey} in mode ${mode}`,
      );
      seenHashes.add(hash);
    }
  }
});

test('resolveRadioManifestKey never misroutes M 6.0 or M 9.1 dynamic text to M 7.4', () => {
  assert.equal(resolveRadioManifestKey(formatPWaveMessage(6.0)), 'pWave_6_0');
  assert.equal(resolveRadioManifestKey(formatPWaveMessage(7.4)), 'pWave_7_4');
  assert.equal(resolveRadioManifestKey(formatPWaveMessage(8.2)), 'pWave_8_2');
  assert.equal(resolveRadioManifestKey(formatPWaveMessage(9.1)), 'pWave_9_1');

  assert.equal(
    resolveRadioManifestKey('Gempa M 6.0! Merunduk [C] di kolong Meja Makan / Belajar & tahan [E]!'),
    'houseShaking_6_0',
  );
  assert.equal(
    resolveRadioManifestKey('Gempa M 9.1! Ketuk Merunduk di kolong Meja Makan / Belajar & tahan Bertahan!'),
    'houseShaking_9_1',
  );
  assert.equal(
    resolveRadioManifestKey('Gempa M 6.0 di pantai! Waspada tsunami, bersiap naik ke bukit!'),
    'tsunamiQuake_6_0',
  );
  assert.equal(
    resolveRadioManifestKey('Gempa M 8.2 di pantai! Waspada tsunami, bersiap naik ke bukit!'),
    'tsunamiQuake_8_2',
  );
  assert.equal(
    resolveRadioManifestKey('Peringatan gempa M 6.0! Segera merunduk ke kolong meja kelas!'),
    'schoolPWave_6_0',
  );
  assert.equal(
    resolveRadioManifestKey('Peringatan gempa M 9.1! Segera merunduk ke kolong meja kelas!'),
    'schoolPWave_9_1',
  );
});

test('RadioAlertSystem never poisons triggerOnce while inactive and flushes deferred voice once AudioContext unlocks', async () => {
  const prevWindow = (globalThis as { window?: unknown }).window;
  const prevFetch = (globalThis as { fetch?: unknown }).fetch;

  let startedCount = 0;
  let stoppedCount = 0;
  let ctxState: 'suspended' | 'running' = 'suspended';
  const listeners = new Map<string, Set<() => void>>();

  class FakeAudioContext {
    public currentTime = 0;
    public sampleRate = 44100;
    public destination = {};
    public get state() {
      return ctxState;
    }
    public async resume() {
      if (ctxState === 'suspended') {
        // Stay suspended until explicit user gesture flips ctxState to running
        return;
      }
    }
    public async suspend() {
      ctxState = 'suspended';
    }
    public async close() {}
    public createGain() {
      return {
        gain: {
          value: 1,
          setValueAtTime() {},
          linearRampToValueAtTime() {},
          exponentialRampToValueAtTime() {},
          setTargetAtTime() {},
          cancelScheduledValues() {},
        },
        connect() {},
      };
    }
    public createBiquadFilter() {
      return {
        type: 'lowpass',
        frequency: { value: 1000, setValueAtTime() {}, exponentialRampToValueAtTime() {} },
        Q: { value: 1 },
        gain: { value: 0 },
        connect() {},
      };
    }
    public createDynamicsCompressor() {
      return {
        threshold: { value: 0 },
        knee: { value: 0 },
        ratio: { value: 1 },
        attack: { value: 0 },
        release: { value: 0 },
        connect() {},
      };
    }
    public createConvolver() {
      return { buffer: null, connect() {} };
    }
    public createOscillator() {
      return {
        type: 'sine',
        frequency: { value: 440, setValueAtTime() {}, exponentialRampToValueAtTime() {} },
        connect() {},
        start() {},
        stop() {},
        disconnect() {},
      };
    }
    public createBuffer(_ch: number, len: number) {
      const arr = new Float32Array(len);
      return {
        duration: len / 44100,
        getChannelData: () => arr,
      };
    }
    public async decodeAudioData(arr: ArrayBuffer) {
      return { duration: arr.byteLength === 32 ? 2.75 : 0.4 };
    }
    public createBufferSource() {
      return {
        buffer: null as { duration?: number } | null,
        loop: false,
        onended: null as (() => void) | null,
        connect() {},
        start() {
          if (this.buffer && (this.buffer as { duration?: number }).duration === 2.75) {
            startedCount += 1;
          }
        },
        stop() {
          if (this.buffer && (this.buffer as { duration?: number }).duration === 2.75) {
            stoppedCount += 1;
          }
        },
        disconnect() {},
      };
    }
  }

  (globalThis as { window?: unknown }).window = {
    AudioContext: FakeAudioContext,
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
    addEventListener(type: string, fn: () => void) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(fn);
    },
    removeEventListener(type: string, fn: () => void) {
      listeners.get(type)?.delete(fn);
    },
  };
  (globalThis as { fetch?: unknown }).fetch = async (url: string) => {
    if (url === '/audio/manifest.json') {
      return { ok: true, json: async () => ({ workStart: '/audio/workStart.mp3' }) };
    }
    return {
      ok: true,
      arrayBuffer: async () => new ArrayBuffer(url.includes('workStart') ? 32 : 16),
    };
  };

  try {
    const subs: RadioSubtitle[] = [];
    const radio = new RadioAlertSystem((sub) => subs.push(sub));
    // Inactive triggerOnce must NOT poison spokenIds
    radio.setActive(false);
    radio.triggerOnce('work_start', 'Cek kesiapan di terminal meja sebelum mulai.', 'info', 'chime', 7000, 'workStart');
    assert.equal(subs.some((s) => s.active), false);

    // Activating and re-calling triggerOnce succeeds and defers while AudioContext is suspended
    radio.setActive(true);
    radio.triggerOnce('work_start', 'Cek kesiapan di terminal meja sebelum mulai.', 'info', 'chime', 7000, 'workStart');
    await new Promise((r) => globalThis.setTimeout(r, 180));
    assert.equal(subs.some((s) => s.active && s.text.includes('Cek kesiapan')), true);
    assert.equal(startedCount, 0, 'Must not start voice on a suspended AudioContext');

    // Simulate user gesture unlocking AudioContext -> deferred opening voice plays immediately
    ctxState = 'running';
    for (const fn of listeners.get('pointerdown') ?? []) fn();
    assert.equal(startedCount, 1, 'Deferred opening voice must play immediately once gesture unlocks AudioContext');

    radio.dispose();
    assert.equal(stoppedCount, 1);
    assert.equal(listeners.get('pointerdown')?.size ?? 0, 0);
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
    if (prevFetch === undefined) {
      delete (globalThis as { fetch?: unknown }).fetch;
    } else {
      (globalThis as { fetch?: unknown }).fetch = prevFetch;
    }
  }
});

test('Tsunami protocol and mitigation broadcasts route to walkie channel and never misroute to housePrep', () => {
  const texts = [
    'Sirine pantai aktif! Warga pesisir mulai siaga menuju bukit.',
    'Tas Siaga darurat diamankan (+10 HP, +12 Fokus).',
    'Rambu jalur evakuasi ditegakkan dan terlihat jelas menuju bukit.',
    'Info resmi BMKG terverifikasi! Pilih jalur Bukit Aman atau Gedung TES.',
    'Pelampung & peluit darurat siap! Keselamatan mandiri meningkat.',
    'Rumah ditandai pita hijau SAR — proses penyisiran tim penyelamat makin cepat!',
    'Inspeksi Lantai 2 TES selesai! Lanjutkan naik ke Dek Atap Aman (≥ 21 m).',
  ];
  for (const text of texts) {
    const key = resolveFallbackManifestKey(text);
    assert.ok(key, `Expected manifest key for Tsunami text: ${text}`);
    assert.notEqual(key, 'housePrep', `Tsunami message must not misroute to housePrep: ${text}`);
  }
  assert.equal(
    resolveRadioChannelMode(undefined, 'Sirine pantai aktif! Warga pesisir mulai siaga menuju bukit.'),
    'walkie',
  );
  assert.equal(
    resolveRadioChannelMode(undefined, 'Info resmi BMKG terverifikasi! Pilih jalur Bukit Aman atau Gedung TES.'),
    'walkie',
  );
});


