import { ContextSfxBank } from './sfxSampleLoader';

export type AlertTone = 'info' | 'warning' | 'danger' | 'safe';
export type RadioChannelMode = 'home' | 'intercom' | 'walkie';
export type RadioMessageKey = keyof typeof RADIO_MESSAGES;

export interface RadioSubtitle {
  active: boolean;
  text: string;
  tone: AlertTone;
  channel?: RadioChannelMode;
}

export interface IntercomProfile {
  channel: RadioChannelMode;
  staticEnabled: boolean;
  hissGain: number;
  crackleGain: number;
  carrierGain: number;
  bandpassHz: number;
  bandpassQ: number;
  squelchTailSec: number;
  pttClickGain: number;
  rogerBeepHiHz: number;
  rogerBeepLoHz: number;
  rogerBeepGain: number;
  reverbSendGain: number;
  dropoutBlipCount: number;
  lfoDepth: number;
  lfoRateHz: number;
}

export const RADIO_MESSAGES = {
  workStart:
    'Cek kesiapan di terminal meja sebelum mulai.',
  workPreTremor:
    'Getaran awal terdeteksi! Bersiap berlindung!',
  prolog:
    'Kenali meja kokoh, jendela kaca, dan pintu keluar.',
  pWave:
    'Gempa kuat! Berlindung di bawah meja dan tahan!',
  pWave_6_0:
    'Peringatan gempa M 6,0! Segera merunduk ke bawah meja dan bertahan!',
  pWave_7_4:
    'Peringatan gempa M 7,4! Segera merunduk ke bawah meja dan bertahan!',
  pWave_8_2:
    'Peringatan gempa M 8,2! Segera merunduk ke bawah meja dan bertahan!',
  pWave_9_1:
    'Peringatan gempa M 9,1! Segera merunduk ke bawah meja dan bertahan!',
  sWave:
    'Guncangan memuncak! Tetap di bawah meja!',
  evacuation:
    'Guncangan mereda! Dobrak pintu, tutup gas, matikan listrik, ajak rekan ke tangga darurat.',
  gasShut:
    'Katup gas ditutup.',
  powerF5Off:
    'Panel listrik Lt. 5 dimatikan.',
  liftLockF5:
    'Alarm Lt. 5 aktif! Jauhi lift, lewat tangga darurat barat.',
  coworkerLiftWarn:
    'Jangan pakai lift! Arahkan rekan ke tangga darurat barat.',
  floor4Entry:
    'Lt. 4 Ruang Server: matikan sakelar rak, UPS, tarik alarm, dan ajak teknisi.',
  breakerOff:
    'Sakelar server dimatikan.',
  upsF4Off:
    'Baterai UPS diputus.',
  alarmF4Pulled:
    'Alarm gedung aktif.',
  floor3Entry:
    'Lt. 3 Kafetaria: matikan kompor, tutup uap, pasang rambu licin, dan ajak staf klinik.',
  stoveF3Off:
    'Kompor dapur dimatikan.',
  valveF3Closed:
    'Katup uap ditutup. Pasang rambu licin.',
  spillMarkF3:
    'Rambu lantai licin terpasang.',
  floor2Entry:
    'Lt. 2 Arsip: ambil APAR, padamkan api panel, matikan MCB, dan buka grendel pintu.',
  fireCleared:
    'Api panel padam. Matikan MCB di ruang utilitas.',
  mcbOff:
    'Listrik diputus. Buka grendel pintu darurat.',
  doorLatchF2Opened:
    'Grendel pintu darurat terbuka.',
  floor1Entry:
    'Lt. 1 Lobi: tarik tuas rilis keamanan, bawa tas siaga, keluar ke Titik Kumpul.',
  doorReleased:
    'Kunci darurat lepas! Ambil tas siaga lalu keluar lewat pintu utama.',
  goBagPicked:
    'Tas siaga dibawa.',
  wireBarrierF1:
    'Barikade kabel terpasang. Lanjut ke Titik Kumpul.',
  npcJoined:
    'Rekan bergabung.',
  aftershock:
    'Gempa susulan! Berhenti, merunduk, dan lindungi kepala!',
  elevatorDanger:
    'Jangan gunakan lift! Lewat tangga darurat!',
  assemblyReached:
    'Titik Kumpul tercapai. Tetap waspada gempa susulan.',
  schoolStart:
    'Kenali meja kelas, jendela kaca, dan pintu keluar.',
  schoolProlog:
    'Kenali meja kelas, jendela kaca, dan pintu keluar.',
  schoolPWave:
    'Gempa mulai! Segera merunduk ke kolong meja kelas.',
  schoolPWave_6_0:
    'Peringatan gempa M 6,0! Jangan panik, segera merunduk ke kolong meja kelas sekarang!',
  schoolPWave_7_4:
    'Peringatan gempa kuat M 7,4! Segera merunduk ke kolong meja kelas dan lindungi kepala!',
  schoolPWave_8_2:
    'Peringatan gempa sangat kuat M 8,2! Segera merunduk ke kolong meja kelas dan bertahan!',
  schoolPWave_9_1:
    'Peringatan gempa dahsyat M 9,1! Segera merunduk ke kolong meja kelas dan lindungi kepala!',
  schoolSWave:
    'Guncangan kuat! Tetap berlindung di bawah meja.',
  schoolEvacOpen:
    'Guncangan mereda! Buka pintu kelas, ajak teman, ikuti panah hijau ke lapangan.',
  schoolEvacuation:
    'Guncangan mereda! Buka pintu kelas, ajak teman, ikuti panah hijau ke lapangan.',
  schoolDoorOpen:
    'Pintu kelas terbuka! Ikuti panah hijau ke lapangan.',
  schoolPowerOff:
    'Sakelar listrik sekolah dimatikan.',
  schoolAlarmDone:
    'Bel evakuasi berbunyi! Menuju lapangan terbuka.',
  schoolAlarmPulled:
    'Bel evakuasi berbunyi! Menuju lapangan terbuka.',
  schoolUksPicked:
    'Tas P3K UKS dibawa.',
  schoolNpcJoined:
    'Teman sekelas dievakuasi! Sedang bergerak mandiri ke lapangan.',
  schoolGlassHint:
    'Awas pecahan kaca di koridor! Lewat sisi yang bersih.',
  schoolDetourHint:
    'Rak buku roboh di kiri! Lewat sisi kanan.',
  schoolCrawlHint:
    'Balok plafon rendah! Merunduk saat melintas.',
  schoolYardHint:
    'Menuju area hijau Titik Kumpul Lapangan.',
  schoolAftershock:
    'Gempa susulan! Berhenti, merunduk, dan lindungi kepala!',
  schoolMainExit:
    'Pintu keluar terbuka! Menuju Titik Kumpul Lapangan.',
  schoolAssemblyReached:
    'Sampai di Titik Kumpul Sekolah dengan selamat!',
  microFlicker_floor4:
    'Lampu koridor Lt. 4 mulai berkedip.',
  microFlicker_floor3:
    'Lampu area klinik Lt. 3 berkedip.',
  microFlicker_floor2:
    'Lampu ruang arsip Lt. 2 melemah.',
  tsunamiQuake_6_0:
    'Gempa M 6,0 di pantai! Bersiap evakuasi ke bukit.',
  tsunamiQuake_7_4:
    'Gempa kuat M 7,4 di pantai! Waspada tsunami, bersiap ke bukit!',
  tsunamiQuake_8_2:
    'Gempa kuat M 8,2 di pantai! Waspada tsunami, bersiap ke bukit!',
  tsunamiQuake_9_1:
    'Gempa dahsyat M 9,1 di pantai! Segera bersiap ke bukit!',
  tsunamiReceding:
    'Air laut surut jauh! Ajak 6 warga dan lari naik ke bukit!',
  tsunamiApproaching:
    'Gelombang tsunami mendekat! Terus lari naik ke bukit!',
  tsunamiInundation:
    'Tsunami menghantam pesisir! Naik ke Titik Kumpul Bukit!',
  tsunamiWaterWarn:
    'Terkena arus tsunami! Lari ke tempat lebih tinggi!',
  tsunamiObsJump:
    'Awas rintangan! Lompat atau hindari.',
  tsunamiObsCrouch:
    'Awas kabel listrik menjuntai! Merunduk atau matikan panel listrik.',
  tsunamiObsDanger:
    'Awas rintangan berbahaya! Hindari atau lompati.',
  tsunamiBreakerOff:
    'Panel listrik pantai diputus.',
  tsunamiMedkitUsed:
    'Kotak P3K digunakan (+25 HP).',
  tsunamiNpcJoined:
    'Warga bergabung! Pandu ke puncak bukit.',
  tsunamiAssemblyReached:
    'Titik Kumpul Bukit Aman tercapai!',
  houseStart:
    'Kenali meja makan kokoh di depan. Saat gempa, merunduk dan bertahan.',
  housePrep:
    'Waktu 2 menit! Masukkan 6 barang penting ke Tas Siaga dekat pintu.',
  housePrepDone:
    'Waktu persiapan habis! Gempa segera datang!',
  houseBagCarry:
    'Antar barang ke Tas Siaga dekat pintu.',
  houseBagPacked:
    'Barang masuk ke Tas Siaga.',
  houseBagRemoved:
    'Barang dikeluarkan dari Tas Siaga.',
  houseBagDropped:
    'Barang diletakkan kembali.',
  houseBagFull:
    'Tas Siaga penuh (6/6).',
  houseShaking:
    'Gempa! Merunduk di kolong meja dan lindungi kepala!',
  houseShaking_6_0:
    'Gempa M 6,0! Merunduk di kolong meja!',
  houseShaking_7_4:
    'Gempa kuat M 7,4! Berlindung di kolong meja!',
  houseShaking_8_2:
    'Gempa sangat kuat M 8,2! Berlindung di kolong meja!',
  houseShaking_9_1:
    'Gempa dahsyat M 9,1! Tetap di kolong meja!',
  houseEvacuation:
    'Guncangan mereda! Tutup gas LPG, matikan MCB, ambil Tas Siaga & ajak keluarga!',
  houseAftershock:
    'Gempa susulan! Berlindung atau segera keluar rumah!',
  houseGasClosed:
    'Regulator gas LPG ditutup.',
  houseMcbOff:
    'Panel MCB dimatikan.',
  houseBagPicked:
    'Tas Siaga diambil!',
  houseFamilyJoined:
    'Anggota keluarga bergabung!',
  houseAssemblyReached:
    'Seluruh keluarga selamat di halaman terbuka!',
  houseAparPicked:
    'APAR diambil! Semprotkan ke api kompor.',
  houseStoveFireOut:
    'Api kompor padam! Tutup gas LPG.',
  houseMedkitUsed:
    'Kotak P3K digunakan (+25 HP).',
  houseObsJump:
    'Awas rintangan! Lompat atau hindari.',
  houseObsCrouch:
    'Awas kabel listrik menjuntai! Merunduk atau matikan MCB.',
  houseObsDanger:
    'Awas pecahan kaca! Hindari area ini.',
} as const;

export type AudioMagnitudeTier = 6.0 | 7.4 | 8.2 | 9.1;
export type MagnitudeAlertMode = 'building' | 'school' | 'tsunami' | 'house';
export type MagnitudeAudioSuffix = '6_0' | '7_4' | '8_2' | '9_1';

export const AUDIO_MAGNITUDE_TIERS: readonly AudioMagnitudeTier[] = [6.0, 7.4, 8.2, 9.1];

export function snapAudioMagnitudeTier(magnitude: number): AudioMagnitudeTier {
  const safeMag = Number.isFinite(magnitude) ? magnitude : 7.4;
  let best: AudioMagnitudeTier = AUDIO_MAGNITUDE_TIERS[0];
  let bestDiff = Math.abs(safeMag - best);
  for (const tier of AUDIO_MAGNITUDE_TIERS) {
    const diff = Math.abs(safeMag - tier);
    if (diff < bestDiff) {
      best = tier;
      bestDiff = diff;
    }
  }
  return best;
}

export function formatMagnitudeAudioSuffix(magnitude: number): MagnitudeAudioSuffix {
  const tier = snapAudioMagnitudeTier(magnitude);
  if (tier === 6.0) return '6_0';
  if (tier === 7.4) return '7_4';
  if (tier === 8.2) return '8_2';
  return '9_1';
}

export interface MagnitudeRadioAlert {
  tier: AudioMagnitudeTier;
  messageKey: RadioMessageKey;
  text: string;
  label: string;
}

export function resolveMagnitudeRadioAlert(
  mode: MagnitudeAlertMode,
  magnitude: number,
): MagnitudeRadioAlert {
  const tier = snapAudioMagnitudeTier(magnitude);
  const suffix = formatMagnitudeAudioSuffix(tier);
  const label = `M ${tier.toFixed(1)}`;
  if (mode === 'building') {
    const messageKey = `pWave_${suffix}` as RadioMessageKey;
    return { tier, messageKey, text: RADIO_MESSAGES[messageKey], label };
  }
  if (mode === 'school') {
    const messageKey = `schoolPWave_${suffix}` as RadioMessageKey;
    return { tier, messageKey, text: RADIO_MESSAGES[messageKey], label };
  }
  if (mode === 'tsunami') {
    const messageKey = `tsunamiQuake_${suffix}` as RadioMessageKey;
    return { tier, messageKey, text: RADIO_MESSAGES[messageKey], label };
  }
  const messageKey = `houseShaking_${suffix}` as RadioMessageKey;
  return { tier, messageKey, text: RADIO_MESSAGES[messageKey], label };
}

export function formatPWaveMessage(magnitude: number): string {
  return resolveMagnitudeRadioAlert('building', magnitude).text;
}

/**
 * Expands shorthand abbreviations and symbols so Indonesian speech synthesis
 * pronounces them smoothly with natural breathing pauses instead of robotic bursts.
 */
export function normalizeSpeechTextForNaturalPacing(rawText: string): string {
  return rawText
    .replace(/\bLt\.\s*(\d+)/gi, 'Lantai $1')
    .replace(/\bM\s+(\d+)[,.](\d+)/g, 'magnitudo $1 koma $2')
    .replace(/\bAPAR\b/g, 'A-PAR')
    .replace(/\bMCB\b/g, 'M-C-B')
    .replace(/\bUPS\b/g, 'U-P-S')
    .replace(/\bP3K\b/g, 'P-3-K')
    .replace(/\bLPG\b/g, 'L-P-G')
    .replace(/\bNOC\b/g, 'N-O-C')
    .replace(/\s*&\s*/g, ' dan ')
    .replace(/(\d+)\s*\/\s*(\d+)/g, '$1 dari $2')
    .replace(/\s*·\s*/g, ', ')
    .replace(/\s*:\s*/g, ', ')
    .replace(/\s*;\s*/g, '. ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Splits a broadcast sentence into breathable spoken clauses so TTS inserts
 * natural inter-phrase pauses (~240-360ms) without cutting words off abruptly.
 */
export function splitSpeechClauses(rawText: string): string[] {
  const normalized = normalizeSpeechTextForNaturalPacing(rawText);
  if (!normalized) return [];
  const rawParts = normalized
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const clauses: string[] = [];
  for (const part of rawParts) {
    // Further split very long sentences on commas if >= 70 chars for natural pacing
    if (part.length >= 70 && part.includes(',')) {
      const subParts = part
        .split(/,\s+/)
        .map((s) => s.trim())
        .filter(Boolean);
      let acc = '';
      for (const sp of subParts) {
        if (!acc) {
          acc = sp;
        } else if (acc.length + sp.length < 48) {
          acc = `${acc}, ${sp}`;
        } else {
          clauses.push(acc);
          acc = sp;
        }
      }
      if (acc) clauses.push(acc);
    } else {
      clauses.push(part);
    }
  }
  return clauses.length > 0 ? clauses : [normalized];
}

/**
 * Resolves which acoustic transmission channel fits a broadcast message.
 * - 'home': Mode Rumah (warm, intimate voice without radio static)
 * - 'walkie': Mode Tsunami (outdoor handheld coastal walkie-talkie)
 * - 'intercom': Building/School PA emergency intercom with subtle hallway depth
 */
export function resolveRadioChannelMode(
  messageKey?: string,
  text = '',
): RadioChannelMode {
  if (messageKey?.startsWith('house')) return 'home';
  if (messageKey?.startsWith('tsunami')) return 'walkie';
  const lower = text.toLowerCase();
  if (
    lower.includes('tsunami') ||
    lower.includes('air laut surut') ||
    lower.includes('puncak bukit') ||
    lower.includes('bukit aman') ||
    lower.includes('gedung tes') ||
    lower.includes('dek atap tes') ||
    lower.includes('sirine pantai') ||
    lower.includes('warga pesisir') ||
    lower.includes('panel listrik pantai') ||
    lower.includes('info resmi bmkg') ||
    lower.includes('pita hijau sar') ||
    lower.includes('pelampung') ||
    lower.includes('jalur desa')
  ) {
    return 'walkie';
  }
  if (
    lower.includes('tas siaga') &&
    (lower.includes('halaman terbuka') || lower.includes('keluarga'))
  ) {
    return 'home';
  }
  return 'intercom';
}

/**
 * Extracts a magnitude-matched manifest key when broadcast text announces an
 * earthquake magnitude (e.g. "M 6,0", "M 7.4", "M 8,2", "M 9,1") so audio
 * playback always matches the announced magnitude tier across all 4 modes.
 */
export function resolveMagnitudeTextManifestKey(text: string): RadioMessageKey | undefined {
  const magMatch = text.match(/\bM\s*(\d)[,.](\d)\b/i);
  if (!magMatch) return undefined;
  const parsedMag = Number(`${magMatch[1]}.${magMatch[2]}`);
  if (!Number.isFinite(parsedMag)) return undefined;
  const lower = text.toLowerCase();
  if (!lower.includes('gempa')) return undefined;
  if (lower.includes('pantai') || lower.includes('tsunami') || lower.includes('bukit')) {
    return resolveMagnitudeRadioAlert('tsunami', parsedMag).messageKey;
  }
  if (lower.includes('meja kelas') || lower.includes('kelas')) {
    return resolveMagnitudeRadioAlert('school', parsedMag).messageKey;
  }
  if (
    lower.includes('kolong meja') ||
    lower.includes('meja makan') ||
    lower.includes('meja belajar')
  ) {
    return resolveMagnitudeRadioAlert('house', parsedMag).messageKey;
  }
  return resolveMagnitudeRadioAlert('building', parsedMag).messageKey;
}

/**
 * Pure manifest key resolver used by RadioAlertSystem.
 */
export function resolveRadioManifestKey(
  text: string,
  explicitKey?: RadioMessageKey,
): string | undefined {
  if (explicitKey) return explicitKey;
  const directKey = (Object.keys(RADIO_MESSAGES) as RadioMessageKey[]).find(
    (k) => RADIO_MESSAGES[k] === text,
  );
  if (directKey) return directKey;
  const magKey = resolveMagnitudeTextManifestKey(text);
  if (magKey) return magKey;
  return resolveFallbackManifestKey(text);
}

/**
 * Pure helper mapping dynamic Indonesian broadcast text to an existing pre-recorded
 * MP3 manifest key so radio alerts never fall back to robotic Web Speech voices.
 */
export function resolveFallbackManifestKey(text: string): string | undefined {
  const magKey = resolveMagnitudeTextManifestKey(text);
  if (magKey) return magKey;
  const lower = text.toLowerCase();
  if (lower.includes('plafon koridor runtuh')) return 'aftershock';
  if (lower.includes('balok atap runtuh')) return 'houseAftershock';
  if (lower.includes('longsor menutup')) return 'tsunamiObsDanger';
  if (lower.includes('air laut surut')) return 'tsunamiReceding';
  if (lower.includes('gelombang tsunami mendekat')) return 'tsunamiApproaching';
  if (lower.includes('tsunami menghantam')) return 'tsunamiInundation';
  if (lower.includes('arus tsunami')) return 'tsunamiWaterWarn';
  if (lower.includes('panel listrik pantai')) return 'tsunamiBreakerOff';
  if (
    lower.includes('puncak bukit') ||
    lower.includes('bukit aman') ||
    lower.includes('dek atap tes') ||
    lower.includes('dek atap aman')
  ) {
    return 'tsunamiAssemblyReached';
  }
  if (
    lower.includes('sirine pantai') ||
    lower.includes('rambu jalur evakuasi') ||
    lower.includes('info resmi bmkg') ||
    lower.includes('pelampung') ||
    lower.includes('pita hijau sar') ||
    lower.includes('saluran air bersih')
  ) {
    return 'tsunamiNpcJoined';
  }
  if (lower.includes('kabel listrik menjuntai')) {
    return lower.includes('pantai') ? 'tsunamiObsCrouch' : 'houseObsCrouch';
  }
  if (lower.includes('tsunami')) return 'tsunamiObsDanger';
  if (lower.includes('halaman terbuka')) return 'houseAssemblyReached';
  if (lower.includes('tas siaga')) {
    if (lower.includes('diamankan')) return 'goBagPicked';
    if (lower.includes('penuh')) return 'houseBagFull';
    if (lower.includes('dikeluarkan')) return 'houseBagRemoved';
    if (lower.includes('dikembalikan')) return 'houseBagDropped';
    if (lower.includes('diambil')) return 'houseBagPicked';
    if (lower.includes('membawa')) return 'houseBagCarry';
    if (lower.includes('masuk')) return 'houseBagPacked';
    if (lower.includes('habis') || lower.includes('siap')) return 'housePrepDone';
    return 'housePrep';
  }
  if (lower.includes('gas lpg') || lower.includes('regulator gas')) return 'houseGasClosed';
  if (lower.includes('api kecil di kompor')) return 'houseStoveFireOut';
  if (lower.includes('apar diambil')) return 'houseAparPicked';
  if (lower.includes('kotak p3k')) {
    return lower.includes('uks') ? 'schoolUksPicked' : 'houseMedkitUsed';
  }
  if (lower.includes('lift')) return 'elevatorDanger';
  if (lower.includes('gempa susulan')) return 'aftershock';
  if (lower.includes('pecahan kaca')) return 'schoolGlassHint';
  if (lower.includes('rak buku roboh')) return 'schoolDetourHint';
  if (lower.includes('balok plafon rendah') || lower.includes('plafon gypsum rendah')) {
    return 'schoolCrawlHint';
  }
  if (lower.includes('titik kumpul')) return 'assemblyReached';
  if (lower.includes('mcb')) return 'mcbOff';
  if (lower.includes('katup gas')) return 'gasShut';
  if (lower.includes('katup uap') || lower.includes('katup tekanan darurat')) {
    return 'valveF3Closed';
  }
  if (lower.includes('kompor dapur')) return 'stoveF3Off';
  if (lower.includes('bergabung')) return 'npcJoined';
  if (lower.includes('peringatan gempa') || lower.includes('gempa kuat')) return 'pWave';
  if (lower.includes('guncangan memuncak')) return 'sWave';
  if (lower.includes('guncangan mereda')) return 'evacuation';
  if (lower.includes('tersandung') || lower.includes('lompat')) return 'houseObsJump';
  return undefined;
}

/**
 * Pure helper computing balanced, non-harsh walkie-talkie / PA intercom static,
 * crackle, PTT click, squelch tail, and Roger beep parameters.
 */
export function computeWalkieStaticEnvelope(
  channel: RadioChannelMode,
  magnitudeSeverity = 1,
  tone: AlertTone = 'info',
): IntercomProfile {
  const sev = Math.max(0.7, Math.min(1.2, Number.isFinite(magnitudeSeverity) ? magnitudeSeverity : 1));
  const urgency = tone === 'danger' ? 1.0 : tone === 'warning' ? 0.72 : 0.45;
  const stress = Math.max(0.45, Math.min(1.35, (sev - 0.35) * 0.85 + urgency * 0.45));

  if (channel === 'home') {
    return {
      channel: 'home',
      staticEnabled: false,
      hissGain: 0,
      crackleGain: 0,
      carrierGain: 0,
      bandpassHz: 1800,
      bandpassQ: 1.0,
      squelchTailSec: 0,
      pttClickGain: 0,
      rogerBeepHiHz: 0,
      rogerBeepLoHz: 0,
      rogerBeepGain: 0,
      reverbSendGain: 0.04,
      dropoutBlipCount: 0,
      lfoDepth: 0,
      lfoRateHz: 0,
    };
  }

  if (channel === 'walkie') {
    return {
      channel: 'walkie',
      staticEnabled: true,
      hissGain: Math.min(0.022, 0.0085 + stress * 0.0095),
      crackleGain: Math.min(0.036, 0.012 + stress * 0.017),
      carrierGain: Math.min(0.012, 0.003 + (tone === 'danger' ? 0.006 : 0.002)),
      bandpassHz: 1620 + Math.round((sev - 0.7) * 260),
      bandpassQ: 2.1,
      squelchTailSec: Number((0.11 + urgency * 0.055).toFixed(3)),
      pttClickGain: Math.min(0.11, 0.068 + urgency * 0.028),
      rogerBeepHiHz: 1180,
      rogerBeepLoHz: 920,
      rogerBeepGain: 0.046,
      reverbSendGain: 0.07,
      dropoutBlipCount: tone === 'danger' ? 2 : 1,
      lfoDepth: 0.38,
      lfoRateHz: 1.9 + urgency * 1.1,
    };
  }

  return {
    channel: 'intercom',
    staticEnabled: true,
    hissGain: Math.min(0.014, 0.0045 + stress * 0.0065),
    crackleGain: Math.min(0.024, 0.007 + stress * 0.011),
    carrierGain: Math.min(0.009, 0.002 + (tone === 'danger' ? 0.0045 : 0.0012)),
    bandpassHz: 1850 + Math.round((sev - 0.7) * 220),
    bandpassQ: 1.65,
    squelchTailSec: Number((0.085 + urgency * 0.04).toFixed(3)),
    pttClickGain: Math.min(0.085, 0.048 + urgency * 0.024),
    rogerBeepHiHz: 784,
    rogerBeepLoHz: 587,
    rogerBeepGain: 0.036,
    reverbSendGain: 0.14,
    dropoutBlipCount: tone === 'danger' ? 1 : 0,
    lfoDepth: 0.24,
    lfoRateHz: 1.25 + urgency * 0.65,
  };
}

type AudioManifest = Record<string, string | null>;

interface QueuedBroadcast {
  text: string;
  tone: AlertTone;
  alarmType: 'chime' | 'danger' | 'squelch';
  minDurationMs: number;
  messageKey?: RadioMessageKey;
}

interface DeferredVoicePlayback {
  buf: AudioBuffer;
  seq: number;
  profile: IntercomProfile;
  alarmType: 'chime' | 'danger' | 'squelch';
  isCleanHome: boolean;
}

/**
 * Building emergency intercom system:
 * 1) Checks /audio/manifest.json for pre-generated offline MP3/WAV voice recordings in public/audio/.
 * 2) Unlocks Web Audio cleanly on any user gesture and defers playback if AudioContext is still suspended.
 * 3) Uses a FIFO priority queue so announcements finish cleanly before the next starts.
 */
export class RadioAlertSystem {
  private ctx: AudioContext | null = null;
  private paBus: GainNode | null = null;
  private walkieBus: GainNode | null = null;
  private homeBus: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private crackleBuffer: AudioBuffer | null = null;
  private staticSource: AudioBufferSourceNode | null = null;
  private staticGain: GainNode | null = null;
  private crackleSource: AudioBufferSourceNode | null = null;
  private crackleGain: GainNode | null = null;
  private carrierOsc: OscillatorNode | null = null;
  private carrierGain: GainNode | null = null;
  private staticLfo: OscillatorNode | null = null;
  private staticTimerIds: Array<ReturnType<typeof setTimeout>> = [];
  private activeFileSource: AudioBufferSourceNode | null = null;
  private manifest: AudioManifest | null = null;
  private manifestPromise: Promise<AudioManifest | null> | null = null;
  private audioBufferCache = new Map<string, AudioBuffer>();
  private inflightAudioLoads = new Map<string, Promise<AudioBuffer | null>>();
  private pendingDeferredPlayback: DeferredVoicePlayback | null = null;
  private gestureUnlockHandler: (() => void) | null = null;

  private queue: QueuedBroadcast[] = [];
  private activeItem: QueuedBroadcast | null = null;
  private activeSeq = 0;
  private watchdogTimer: ReturnType<typeof setTimeout> | null = null;
  private gapTimer: ReturnType<typeof setTimeout> | null = null;
  private speechTimer: ReturnType<typeof setTimeout> | null = null;
  private muted = false;
  private paused = false;
  private active = true;
  private disposed = false;
  private magnitudeSeverity = 1;
  private onSubtitle: (sub: RadioSubtitle) => void;
  private spokenIds = new Set<string>();

  constructor(onSubtitle: (sub: RadioSubtitle) => void) {
    this.onSubtitle = onSubtitle;
    void this.loadManifestOnce();
    this.attachGestureUnlockListeners();
  }

  private attachGestureUnlockListeners(): void {
    if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') {
      return;
    }
    const handler = () => {
      if (this.disposed || !this.active) return;
      if (this.ctx && this.ctx.state === 'running' && !this.pendingDeferredPlayback) {
        return;
      }
      this.unlock();
    };
    this.gestureUnlockHandler = handler;
    window.addEventListener('pointerdown', handler, { capture: true, passive: true });
    window.addEventListener('touchstart', handler, { capture: true, passive: true });
    window.addEventListener('keydown', handler, { capture: true, passive: true });
    window.addEventListener('click', handler, { capture: true, passive: true });
  }

  private detachGestureUnlockListeners(): void {
    if (!this.gestureUnlockHandler || typeof window === 'undefined' || typeof window.removeEventListener !== 'function') {
      this.gestureUnlockHandler = null;
      return;
    }
    const handler = this.gestureUnlockHandler;
    window.removeEventListener('pointerdown', handler, true);
    window.removeEventListener('touchstart', handler, true);
    window.removeEventListener('keydown', handler, true);
    window.removeEventListener('click', handler, true);
    this.gestureUnlockHandler = null;
  }

  private loadManifestOnce(): Promise<AudioManifest | null> {
    if (this.manifestPromise) return this.manifestPromise;
    if (typeof fetch !== 'function' || typeof window === 'undefined') {
      return Promise.resolve(null);
    }
    const task = (async () => {
      try {
        const res = await fetch('/audio/manifest.json', { cache: 'no-cache' });
        if (!res.ok) {
          this.manifestPromise = null;
          return null;
        }
        const data = (await res.json()) as AudioManifest;
        if (data && typeof data === 'object') {
          this.manifest = data;
          return data;
        }
      } catch {
        // Retryable on next broadcast if transient network hiccup occurs
      }
      this.manifestPromise = null;
      return null;
    })();
    this.manifestPromise = task;
    return task;
  }

  private resolveManifestKey(text: string, explicitKey?: RadioMessageKey): string | undefined {
    return resolveRadioManifestKey(text, explicitKey);
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.pendingDeferredPlayback = null;
      this.stopNarrationAndStatic();
    }
  }

  public setPaused(paused: boolean): void {
    const wasPaused = this.paused;
    this.paused = paused;
    if (paused) {
      this.pendingDeferredPlayback = null;
      this.stopNarrationAndStatic();
      this.clearPlaybackTimers();
      if (this.activeItem || this.queue.length > 0) {
        // Complete current subtitle cleanly instead of stranding an interrupted speaker
        this.activeSeq += 1;
        this.activeItem = null;
        this.queue = [];
        this.onSubtitle({ active: false, text: '', tone: 'info' });
      }
    } else if (wasPaused && this.active) {
      if (!this.muted && this.ctx && this.ctx.state === 'suspended') {
        void this.ctx
          .resume()
          .then(() => {
            this.flushDeferredPlayback();
          })
          .catch(() => {});
      }
      if (!this.activeItem && !this.gapTimer && this.queue.length > 0) {
        this.playNext();
      }
    }
  }

  public setActive(active: boolean): void {
    this.active = active;
    if (!active) {
      this.stop();
      if (this.ctx?.state === 'running') {
        void this.ctx.suspend().catch(() => {});
      }
    } else if (!this.paused && !this.muted) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx
          .resume()
          .then(() => {
            this.flushDeferredPlayback();
          })
          .catch(() => {});
      }
      if (!this.activeItem && !this.gapTimer && this.queue.length > 0) {
        this.playNext();
      }
    }
  }

  public setMagnitudeSeverity(magnitude: number): void {
    // 6.0 -> ~0.72, 7.4 -> ~0.88, 8.2 -> ~0.96, 9.1 -> 1.15
    this.magnitudeSeverity = Math.max(0.7, Math.min(1.2, 0.7 + (magnitude - 6.0) * 0.145));
  }

  public reset(): void {
    this.spokenIds.clear();
    this.stop();
  }

  public getQueueLength(): number {
    return this.queue.length;
  }

  public unlock(): void {
    if (this.disposed) return;
    if (!this.ctx && typeof window !== 'undefined') {
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          this.ctx = ctx;
          this.noiseBuffer = this.createNoiseBuffer(ctx, 2.5);
          this.crackleBuffer = this.createCrackleBuffer(ctx, 3.0);

          // Warm, natural broadcast voice chain: full vocal warmth + gentle de-esser, zero metallic/robotic ring
          const inputGain = ctx.createGain();
          inputGain.gain.value = 1.0;

          const hp = ctx.createBiquadFilter();
          hp.type = 'highpass';
          hp.frequency.value = 105;
          hp.Q.value = 0.58;

          const warmth = ctx.createBiquadFilter();
          warmth.type = 'peaking';
          warmth.frequency.value = 260;
          warmth.Q.value = 0.7;
          warmth.gain.value = 1.1;

          const presence = ctx.createBiquadFilter();
          presence.type = 'peaking';
          presence.frequency.value = 2050;
          presence.Q.value = 0.9;
          presence.gain.value = 1.15;

          const deEsser = ctx.createBiquadFilter();
          deEsser.type = 'peaking';
          deEsser.frequency.value = 5400;
          deEsser.Q.value = 1.4;
          deEsser.gain.value = -2.2;

          const lp = ctx.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.value = 8400;
          lp.Q.value = 0.65;

          const comp = ctx.createDynamicsCompressor();
          comp.threshold.value = -18;
          comp.knee.value = 24;
          comp.ratio.value = 1.75;
          comp.attack.value = 0.016;
          comp.release.value = 0.24;

          const dryGain = ctx.createGain();
          dryGain.gain.value = 0.94;

          // Subtle hallway PA reverb send for realistic building/school intercom depth
          const convolver = ctx.createConvolver();
          convolver.buffer = this.createHallwayImpulse(ctx, 0.42, 3.8);
          const reverbLp = ctx.createBiquadFilter();
          reverbLp.type = 'lowpass';
          reverbLp.frequency.value = 2800;
          const reverbWet = ctx.createGain();
          reverbWet.gain.value = 0.13;

          inputGain.connect(hp);
          hp.connect(warmth);
          warmth.connect(presence);
          presence.connect(deEsser);
          deEsser.connect(lp);
          lp.connect(comp);
          comp.connect(dryGain);
          dryGain.connect(ctx.destination);
          comp.connect(convolver);
          convolver.connect(reverbLp);
          reverbLp.connect(reverbWet);
          reverbWet.connect(ctx.destination);

          this.paBus = inputGain;

          // Natural handheld walkie-talkie bus for Mode Tsunami (preserves human vocal warmth, zero metallic/robotic ring)
          const walkieIn = ctx.createGain();
          walkieIn.gain.value = 1.0;
          const walkieHp = ctx.createBiquadFilter();
          walkieHp.type = 'highpass';
          walkieHp.frequency.value = 105;
          walkieHp.Q.value = 0.58;
          const walkieMid = ctx.createBiquadFilter();
          walkieMid.type = 'peaking';
          walkieMid.frequency.value = 1200;
          walkieMid.Q.value = 0.7;
          walkieMid.gain.value = 0.0;
          const walkieLp = ctx.createBiquadFilter();
          walkieLp.type = 'lowpass';
          walkieLp.frequency.value = 8200;
          walkieLp.Q.value = 0.7;
          walkieIn.connect(walkieHp);
          walkieHp.connect(walkieMid);
          walkieMid.connect(walkieLp);
          walkieLp.connect(comp);
          this.walkieBus = walkieIn;

          // Warm clean voice bus for Mode Rumah (direct, intimate vocal clarity)
          const homeGain = ctx.createGain();
          homeGain.gain.value = 0.98;
          homeGain.connect(ctx.destination);
          this.homeBus = homeGain;
          this.sfxBank.preload(ctx, ['sfxPaChime', 'sfxDangerAlert']);
          void this.preloadCommonAlerts();
        }
      } catch {
        // fail gracefully
      }
    }
    if (this.ctx && this.ctx.state === 'running') {
      this.flushDeferredPlayback();
    } else if (this.ctx && this.ctx.state !== 'running' && this.ctx.state !== 'closed') {
      void this.ctx
        .resume()
        .then(() => {
          if (this.ctx?.state === 'running') {
            this.flushDeferredPlayback();
          }
        })
        .catch(() => {});
    }
  }

  public triggerOnce(
    id: string,
    text: string,
    tone: AlertTone,
    alarmType: 'chime' | 'danger' | 'squelch' = 'squelch',
    durationMs = 8500,
    messageKey?: RadioMessageKey,
  ): void {
    if (!this.active) return;
    if (this.spokenIds.has(id)) return;
    this.spokenIds.add(id);
    this.broadcast(text, tone, alarmType, durationMs, messageKey);
  }

  public broadcast(
    text: string,
    tone: AlertTone,
    alarmType: 'chime' | 'danger' | 'squelch' = 'squelch',
    durationMs = 8500,
    messageKey?: RadioMessageKey,
  ): void {
    if (!this.active) return;

    // Deduplicate identical active or queued messages
    if (this.activeItem?.text === text) return;
    if (this.queue.some((q) => q.text === text)) return;

    const item: QueuedBroadcast = {
      text,
      tone,
      alarmType,
      minDurationMs: Math.max(2500, durationMs),
      messageKey,
    };

    if (tone === 'danger' && this.activeItem && this.activeItem.tone !== 'danger') {
      // Prioritize urgent safety warnings at the front of the queue without cutting off danger messages
      this.queue.unshift(item);
    } else {
      this.queue.push(item);
    }

    if (!this.activeItem && !this.gapTimer) {
      this.playNext();
    }
  }

  private estimateSpeechMs(text: string, alarmDelayMs: number): number {
    const clauses = splitSpeechClauses(text);
    const spoken = clauses.join(' ');
    // Relaxed natural Indonesian pacing (~11.5 chars/sec at 0.94 rate) + inter-clause breathing pauses
    const words = spoken.trim().split(/\s+/).filter(Boolean).length;
    const byWords = words * 510;
    const byChars = spoken.length * 94;
    const clausePauseMs = Math.max(0, clauses.length - 1) * 320;
    return alarmDelayMs + Math.max(2800, Math.max(byWords, byChars)) + clausePauseMs + 2600;
  }

  private finishActiveItem(seq: number): void {
    if (seq !== this.activeSeq) return;
    this.clearPlaybackTimers();
    if (this.pendingDeferredPlayback?.seq === seq) {
      this.pendingDeferredPlayback = null;
    }
    this.stopFileSource();

    const activeKey = this.resolveManifestKey(
      this.activeItem?.text ?? '',
      this.activeItem?.messageKey,
    );
    const channel = resolveRadioChannelMode(activeKey, this.activeItem?.text ?? '');
    const profile = computeWalkieStaticEnvelope(
      channel,
      this.magnitudeSeverity,
      this.activeItem?.tone ?? 'info',
    );

    if (
      !this.muted &&
      !this.paused &&
      this.active &&
      profile.staticEnabled &&
      this.ctx?.state === 'running'
    ) {
      this.playPttClose(profile, 0);
    }
    this.fadeOutStaticBed();

    this.activeItem = null;
    this.onSubtitle({ active: false, text: '', tone: 'info' });

    if (this.queue.length > 0 && this.active && !this.paused) {
      this.gapTimer = globalThis.setTimeout(() => {
        this.gapTimer = null;
        if (!this.activeItem && this.active && !this.paused) {
          this.playNext();
        }
      }, 480);
    }
  }

  private playNext(): void {
    if (!this.active || this.paused) return;
    const next = this.queue.shift();
    if (!next) return;

    const seq = ++this.activeSeq;
    this.activeItem = next;
    this.pendingDeferredPlayback = null;
    this.clearPlaybackTimers();
    const resolvedKey = this.resolveManifestKey(next.text, next.messageKey);
    const channel = resolveRadioChannelMode(resolvedKey, next.text);
    const profile = computeWalkieStaticEnvelope(channel, this.magnitudeSeverity, next.tone);
    const isCleanHome = channel === 'home';

    this.onSubtitle({ active: true, text: next.text, tone: next.tone, channel });

    const alarmDelayMs =
      next.alarmType === 'chime' ? 880 : next.alarmType === 'danger' ? 740 : 190;
    // Watchdog ensures subtitle & queue always advance cleanly even if an MP3 fails to decode
    const watchdogMs = Math.max(
      3400,
      Math.min(Math.max(next.minDurationMs, 6500), this.estimateSpeechMs(next.text, alarmDelayMs)),
    );

    this.watchdogTimer = globalThis.setTimeout(() => {
      this.finishActiveItem(seq);
    }, watchdogMs);

    if (this.muted) return;
    this.unlock();

    const effectiveAlarmDelayMs =
      isCleanHome && next.alarmType === 'squelch' ? 60 : alarmDelayMs;
    const startedAtMs = Date.now();
    const cuePlayedImmediately = Boolean(this.ctx && this.ctx.state === 'running');

    if (cuePlayedImmediately) {
      if (profile.staticEnabled) {
        this.playPttOpen(profile, 0);
        this.startStaticBed(Math.max(2.6, Math.min(18, watchdogMs / 1000)), profile, seq);
      }

      if (next.alarmType === 'chime') {
        this.playTwoToneChime(isCleanHome, channel);
      } else if (next.alarmType === 'danger') {
        this.playElevatorDangerAlarm(isCleanHome, channel);
      }
    }

    void this.playFromManifestOrFallback(
      resolvedKey,
      next.text,
      effectiveAlarmDelayMs,
      seq,
      profile,
      next.alarmType,
      isCleanHome,
      startedAtMs,
      cuePlayedImmediately,
    );
  }

  private async playFromManifestOrFallback(
    resolvedKey: string | undefined,
    text: string,
    alarmDelayMs: number,
    seq: number,
    profile: IntercomProfile,
    alarmType: 'chime' | 'danger' | 'squelch',
    isCleanHome: boolean,
    startedAtMs: number,
    cuePlayedImmediately: boolean,
  ): Promise<void> {
    const manifest = this.manifest ?? (await this.loadManifestOnce());
    if (!this.active || this.muted || this.paused || seq !== this.activeSeq) return;

    const isMagnitudeSpecificKey = Boolean(
      resolvedKey &&
        /^(?:pWave|schoolPWave|houseShaking|tsunamiQuake)_\d_\d$/.test(resolvedKey),
    );
    const fallbackKey = isMagnitudeSpecificKey ? undefined : resolveFallbackManifestKey(text);
    const audioUrl =
      (resolvedKey && manifest?.[resolvedKey]) ||
      (fallbackKey && manifest?.[fallbackKey]) ||
      (resolvedKey?.startsWith('pWave_') ? manifest?.pWave : null) ||
      (resolvedKey?.startsWith('schoolPWave_') ? manifest?.schoolPWave : null) ||
      (resolvedKey?.startsWith('houseShaking_') ? manifest?.houseShaking : null) ||
      (resolvedKey?.startsWith('tsunamiQuake_') ? manifest?.tsunamiApproaching : null) ||
      manifest?.[
        profile.channel === 'home'
          ? 'houseStart'
          : profile.channel === 'walkie'
            ? 'tsunamiApproaching'
            : 'evacuation'
      ] ||
      null;

    if (audioUrl) {
      const played = await this.playAudioFile(
        audioUrl,
        alarmDelayMs,
        seq,
        profile,
        alarmType,
        isCleanHome,
        startedAtMs,
        cuePlayedImmediately,
      );
      if (played) return;
    }
    // Never fall back to robotic browser SpeechSynthesis: keep subtitle + intercom cues active
  }

  private getBusForChannel(channel: RadioChannelMode): AudioNode | null {
    if (channel === 'home') return this.homeBus ?? this.paBus;
    if (channel === 'walkie') return this.walkieBus ?? this.paBus;
    return this.paBus;
  }

  private loadAudioBuffer(url: string): Promise<AudioBuffer | null> {
    const cached = this.audioBufferCache.get(url);
    if (cached) return Promise.resolve(cached);
    const inflight = this.inflightAudioLoads.get(url);
    if (inflight) return inflight;
    const ctxRef = this.ctx;
    if (!ctxRef || ctxRef.state === 'closed' || typeof fetch !== 'function') {
      return Promise.resolve(null);
    }

    const task = (async () => {
      try {
        const res = await fetch(url);
        if (!res.ok || this.disposed || this.ctx !== ctxRef || ctxRef.state === 'closed') {
          return null;
        }
        const arr = await res.arrayBuffer();
        if (this.disposed || this.ctx !== ctxRef || ctxRef.state === 'closed') {
          return null;
        }
        const decoded = await ctxRef.decodeAudioData(arr);
        if (!this.disposed && this.ctx === ctxRef) {
          this.audioBufferCache.set(url, decoded);
        }
        return decoded;
      } catch {
        return null;
      } finally {
        this.inflightAudioLoads.delete(url);
      }
    })();

    this.inflightAudioLoads.set(url, task);
    return task;
  }

  private startDecodedBuffer(
    buf: AudioBuffer,
    delaySec: number,
    seq: number,
    profile: IntercomProfile,
  ): boolean {
    if (!this.active || this.muted || this.paused || !this.ctx || seq !== this.activeSeq) {
      return false;
    }
    if (this.ctx.state !== 'running') return false;
    const bus = this.getBusForChannel(profile.channel);
    if (!bus) return false;
    this.stopFileSource();

    const safeDelaySec = Math.max(0.02, delaySec);
    const totalSec = buf.duration + safeDelaySec + 0.9;
    // Extend watchdog to match actual audio buffer duration + cushion
    if (this.watchdogTimer !== null) {
      globalThis.clearTimeout(this.watchdogTimer);
    }
    this.watchdogTimer = globalThis.setTimeout(() => {
      this.finishActiveItem(seq);
    }, totalSec * 1000);

    if (profile.staticEnabled) {
      this.startStaticBed(Math.max(1.8, buf.duration + safeDelaySec + 0.25), profile, seq);
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.connect(bus);
    src.onended = () => {
      this.finishActiveItem(seq);
    };
    src.start(this.ctx.currentTime + safeDelaySec);
    this.activeFileSource = src;
    return true;
  }

  private flushDeferredPlayback(): void {
    const pending = this.pendingDeferredPlayback;
    if (!pending) return;
    if (
      this.disposed ||
      !this.active ||
      this.muted ||
      this.paused ||
      pending.seq !== this.activeSeq ||
      !this.ctx ||
      this.ctx.state !== 'running'
    ) {
      return;
    }
    this.pendingDeferredPlayback = null;
    if (pending.profile.staticEnabled) {
      this.playPttOpen(pending.profile, 0);
    }
    if (pending.alarmType === 'chime') {
      this.playTwoToneChime(pending.isCleanHome, pending.profile.channel);
    } else if (pending.alarmType === 'danger') {
      this.playElevatorDangerAlarm(pending.isCleanHome, pending.profile.channel);
    }
    const postCueDelaySec =
      pending.alarmType === 'chime' ? 0.42 : pending.alarmType === 'danger' ? 0.36 : 0.04;
    this.startDecodedBuffer(pending.buf, postCueDelaySec, pending.seq, pending.profile);
  }

  private async ensureContextRunningBriefly(): Promise<boolean> {
    if (!this.ctx || this.ctx.state === 'closed') return false;
    if (this.ctx.state === 'running') return true;
    try {
      let timerId: ReturnType<typeof setTimeout> | null = null;
      await Promise.race([
        this.ctx.resume().catch(() => {}),
        new Promise<void>((resolve) => {
          timerId = globalThis.setTimeout(resolve, 120);
        }),
      ]);
      if (timerId !== null) globalThis.clearTimeout(timerId);
    } catch {
      // ignore
    }
    return Boolean(this.ctx && this.ctx.state === 'running');
  }

  private async playAudioFile(
    url: string,
    delayMs: number,
    seq: number,
    profile: IntercomProfile,
    alarmType: 'chime' | 'danger' | 'squelch',
    isCleanHome: boolean,
    startedAtMs: number,
    cuePlayedImmediately: boolean,
  ): Promise<boolean> {
    const targetBus = this.getBusForChannel(profile.channel);
    if (!this.active || !this.ctx || !targetBus || this.muted || this.paused || seq !== this.activeSeq) {
      return false;
    }
    try {
      const buf = await this.loadAudioBuffer(url);
      if (!buf) return false;

      if (!this.active || this.muted || this.paused || !this.ctx || seq !== this.activeSeq) {
        return false;
      }

      const isRunning = await this.ensureContextRunningBriefly();
      if (!this.active || this.muted || this.paused || !this.ctx || seq !== this.activeSeq) {
        return false;
      }

      if (!isRunning) {
        // AudioContext is still blocked by browser autoplay policy: defer until next user gesture
        this.pendingDeferredPlayback = {
          buf,
          seq,
          profile,
          alarmType,
          isCleanHome,
        };
        return true;
      }

      if (!cuePlayedImmediately) {
        if (profile.staticEnabled) {
          this.playPttOpen(profile, 0);
        }
        if (alarmType === 'chime') {
          this.playTwoToneChime(isCleanHome, profile.channel);
        } else if (alarmType === 'danger') {
          this.playElevatorDangerAlarm(isCleanHome, profile.channel);
        }
        const postCueDelaySec =
          alarmType === 'chime' ? 0.42 : alarmType === 'danger' ? 0.36 : 0.04;
        return this.startDecodedBuffer(buf, postCueDelaySec, seq, profile);
      }

      const elapsedMs = Math.max(0, Date.now() - startedAtMs);
      const remainingDelaySec = Math.max(0.04, (delayMs - elapsedMs) / 1000);
      return this.startDecodedBuffer(buf, remainingDelaySec, seq, profile);
    } catch {
      return false;
    }
  }

  private async preloadCommonAlerts(): Promise<void> {
    if (!this.ctx || this.disposed || typeof fetch !== 'function') return;
    try {
      const manifest = this.manifest ?? (await this.loadManifestOnce());
      if (!manifest || !this.ctx || this.disposed) return;
      const keysToPreload = [
        'workStart',
        'prolog',
        'schoolStart',
        'housePrep',
        'houseStart',
        'tsunamiQuake_6_0',
        'tsunamiQuake_7_4',
        'tsunamiQuake_8_2',
        'tsunamiQuake_9_1',
        'pWave_6_0',
        'pWave_7_4',
        'pWave_8_2',
        'pWave_9_1',
        'schoolPWave_7_4',
        'houseShaking_7_4',
        'tsunamiReceding',
        'tsunamiApproaching',
        'tsunamiInundation',
        'evacuation',
      ];
      for (const key of keysToPreload) {
        if (this.disposed || !this.ctx) return;
        const url = manifest[key];
        if (url && !this.audioBufferCache.has(url)) {
          await this.loadAudioBuffer(url);
        }
      }
    } catch {
      // ignore
    }
  }

  private clearPlaybackTimers(): void {
    if (this.watchdogTimer !== null) {
      globalThis.clearTimeout(this.watchdogTimer);
      this.watchdogTimer = null;
    }
    if (this.gapTimer !== null) {
      globalThis.clearTimeout(this.gapTimer);
      this.gapTimer = null;
    }
    if (this.speechTimer !== null) {
      globalThis.clearTimeout(this.speechTimer);
      this.speechTimer = null;
    }
  }

  public stop(): void {
    this.activeSeq += 1;
    this.queue = [];
    this.activeItem = null;
    this.pendingDeferredPlayback = null;
    this.clearPlaybackTimers();
    this.stopNarrationAndStatic();
    this.onSubtitle({ active: false, text: '', tone: 'info' });
  }

  public dispose(): void {
    this.disposed = true;
    this.detachGestureUnlockListeners();
    this.stop();
    this.audioBufferCache.clear();
    this.inflightAudioLoads.clear();
    this.sfxBank.clear();
    this.spokenIds.clear();
    try {
      void this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
    this.paBus = null;
    this.walkieBus = null;
    this.homeBus = null;
    this.noiseBuffer = null;
    this.crackleBuffer = null;
  }

  private stopFileSource(): void {
    if (this.activeFileSource) {
      try {
        this.activeFileSource.onended = null;
        this.activeFileSource.stop();
      } catch {
        // ignore
      }
      this.activeFileSource = null;
    }
  }

  private clearStaticTimers(): void {
    for (const tid of this.staticTimerIds) {
      globalThis.clearTimeout(tid);
    }
    this.staticTimerIds = [];
  }

  private fadeOutStaticBed(): void {
    this.clearStaticTimers();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.staticGain) {
      this.staticGain.gain.cancelScheduledValues(now);
      this.staticGain.gain.setTargetAtTime(0.0001, now, 0.08);
    }
    if (this.crackleGain) {
      this.crackleGain.gain.cancelScheduledValues(now);
      this.crackleGain.gain.setTargetAtTime(0.0001, now, 0.06);
    }
    if (this.carrierGain) {
      this.carrierGain.gain.cancelScheduledValues(now);
      this.carrierGain.gain.setTargetAtTime(0.0001, now, 0.05);
    }
  }

  private stopStaticNodes(): void {
    this.clearStaticTimers();
    const stopSafe = (node: AudioScheduledSourceNode | null) => {
      if (!node) return;
      try {
        node.stop();
      } catch {
        // ignore
      }
      try {
        node.disconnect();
      } catch {
        // ignore
      }
    };
    stopSafe(this.staticSource);
    stopSafe(this.crackleSource);
    stopSafe(this.carrierOsc);
    stopSafe(this.staticLfo);
    this.staticSource = null;
    this.crackleSource = null;
    this.carrierOsc = null;
    this.staticLfo = null;
    this.staticGain = null;
    this.crackleGain = null;
    this.carrierGain = null;
  }

  private stopNarrationAndStatic(): void {
    if (this.speechTimer !== null) {
      globalThis.clearTimeout(this.speechTimer);
      this.speechTimer = null;
    }
    this.stopFileSource();
    this.stopStaticNodes();
  }

  private sfxBank = new ContextSfxBank();

  private playAlertSfxMp3(
    key: 'sfxPaChime' | 'sfxDangerAlert',
    cleanHome: boolean,
    channel: RadioChannelMode,
    volume: number,
  ): void {
    if (!this.ctx || this.muted || this.paused) return;
    const ctxRef = this.ctx;
    const target = cleanHome
      ? (this.homeBus ?? ctxRef.destination)
      : (this.getBusForChannel(channel) ?? ctxRef.destination);
    const trigger = (buf: AudioBuffer) => {
      if (!this.ctx || this.ctx !== ctxRef || ctxRef.state === 'closed' || this.muted || this.paused) {
        return;
      }
      try {
        const src = ctxRef.createBufferSource();
        src.buffer = buf;
        const gain = ctxRef.createGain();
        gain.gain.value = volume;
        src.connect(gain);
        gain.connect(target);
        src.start();
      } catch {
        // ignore playback race
      }
    };
    const cached = this.sfxBank.get(key);
    if (cached) {
      trigger(cached);
    } else {
      void this.sfxBank.load(ctxRef, key).then((buf) => {
        if (buf) trigger(buf);
      });
    }
  }

  private playTwoToneChime(cleanHome = false, channel: RadioChannelMode = 'intercom'): void {
    this.playAlertSfxMp3('sfxPaChime', cleanHome, channel, 0.36);
  }

  private playElevatorDangerAlarm(
    cleanHome = false,
    channel: RadioChannelMode = 'intercom',
  ): void {
    const vol = Math.min(0.48, 0.32 + this.magnitudeSeverity * 0.08);
    this.playAlertSfxMp3('sfxDangerAlert', cleanHome, channel, vol);
  }

  /**
   * Mechanical PTT key-up micro-click + short opening squelch chirp + carrier lock pip.
   */
  private playPttOpen(profile: IntercomProfile, offsetSec: number): void {
    if (!this.ctx || !this.noiseBuffer || this.muted || this.paused) return;
    const target = this.getBusForChannel(profile.channel) ?? this.ctx.destination;
    const now = this.ctx.currentTime + offsetSec;

    // 1) Tactile plastic PTT button click transient
    const clickSrc = this.ctx.createBufferSource();
    clickSrc.buffer = this.noiseBuffer;
    const clickBp = this.ctx.createBiquadFilter();
    clickBp.type = 'bandpass';
    clickBp.frequency.value = 1950;
    clickBp.Q.value = 3.2;
    const clickGain = this.ctx.createGain();
    clickGain.gain.setValueAtTime(0.0001, now);
    clickGain.gain.linearRampToValueAtTime(profile.pttClickGain, now + 0.002);
    clickGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.014);
    clickSrc.connect(clickBp);
    clickBp.connect(clickGain);
    clickGain.connect(target);
    clickSrc.start(now, Math.random() * 1.2, 0.022);

    // 2) Short ascending analog squelch opening burst
    const openSrc = this.ctx.createBufferSource();
    openSrc.buffer = this.noiseBuffer;
    const openBp = this.ctx.createBiquadFilter();
    openBp.type = 'bandpass';
    openBp.frequency.setValueAtTime(1150, now + 0.012);
    openBp.frequency.exponentialRampToValueAtTime(2450, now + 0.068);
    openBp.Q.value = profile.bandpassQ;
    const openGain = this.ctx.createGain();
    openGain.gain.setValueAtTime(0.0001, now + 0.012);
    openGain.gain.linearRampToValueAtTime(profile.hissGain * 3.1, now + 0.026);
    openGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
    openSrc.connect(openBp);
    openBp.connect(openGain);
    openGain.connect(target);
    openSrc.start(now + 0.012, Math.random() * 1.1, 0.08);
    // Squelch and acoustic click transients provide authentic realism without synthetic robotic tones
  }

  /**
   * Authentic walkie-talkie Roger beep + descending squelch tail ("khsshk") + release thump.
   */
  private playPttClose(profile: IntercomProfile, offsetSec: number): void {
    if (!this.ctx || !this.noiseBuffer || this.muted || this.paused) return;
    const target = this.getBusForChannel(profile.channel) ?? this.ctx.destination;
    const now = this.ctx.currentTime + offsetSec;
    const tail = Math.max(0.06, profile.squelchTailSec);

    // Natural descending squelch noise tail and release thump provide authentic finish without synthetic beeps

    // 2) Swept descending squelch noise tail
    const tailStart = now + 0.04;
    const tailSrc = this.ctx.createBufferSource();
    tailSrc.buffer = this.noiseBuffer;
    const tailBp = this.ctx.createBiquadFilter();
    tailBp.type = 'bandpass';
    tailBp.frequency.setValueAtTime(2550, tailStart);
    tailBp.frequency.exponentialRampToValueAtTime(860, tailStart + tail);
    tailBp.Q.value = Math.max(1.4, profile.bandpassQ);
    const tailGain = this.ctx.createGain();
    tailGain.gain.setValueAtTime(0.0001, tailStart);
    tailGain.gain.linearRampToValueAtTime(profile.hissGain * 3.8, tailStart + 0.018);
    tailGain.gain.exponentialRampToValueAtTime(0.0001, tailStart + tail);
    tailSrc.connect(tailBp);
    tailBp.connect(tailGain);
    tailGain.connect(target);
    tailSrc.start(tailStart, Math.random() * 1.1, tail + 0.02);

    // 3) Subtle mechanical release thump
    const thump = this.ctx.createOscillator();
    thump.type = 'triangle';
    thump.frequency.setValueAtTime(195, tailStart + tail * 0.55);
    thump.frequency.exponentialRampToValueAtTime(82, tailStart + tail * 0.55 + 0.028);
    const thumpGain = this.ctx.createGain();
    thumpGain.gain.setValueAtTime(0.0001, tailStart + tail * 0.55);
    thumpGain.gain.linearRampToValueAtTime(profile.pttClickGain * 0.55, tailStart + tail * 0.55 + 0.004);
    thumpGain.gain.exponentialRampToValueAtTime(0.0001, tailStart + tail * 0.55 + 0.03);
    thump.connect(thumpGain);
    thumpGain.connect(target);
    thump.start(tailStart + tail * 0.55);
    thump.stop(tailStart + tail * 0.55 + 0.036);
  }

  /**
   * Brief RF static dropout/interference chirp scheduled inside active transmissions.
   */
  private playStaticInterferenceBlip(profile: IntercomProfile): void {
    if (!this.ctx || !this.noiseBuffer || this.muted || this.paused) return;
    const target = this.getBusForChannel(profile.channel) ?? this.ctx.destination;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1350 + Math.random() * 1300, now);
    bp.Q.value = 3.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(profile.crackleGain * 0.85, now + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.07 + Math.random() * 0.06);
    src.connect(bp);
    bp.connect(g);
    g.connect(target);
    src.start(now, Math.random() * 1.4, 0.16);
  }

  /**
   * Layered live walkie-talkie/intercom static bed:
   * - Bandpass RF hiss modulated by a slow LFO fading shimmer
   * - Sparse analog static crackle impulses
   * - Soft 120Hz intercom transformer/carrier hum
   * - Optional brief interference micro-blips on longer transmissions
   */
  private startStaticBed(seconds: number, profile: IntercomProfile, seq: number): void {
    if (
      !this.ctx ||
      !this.noiseBuffer ||
      !this.crackleBuffer ||
      !profile.staticEnabled ||
      this.muted ||
      this.paused
    ) {
      return;
    }
    this.stopStaticNodes();
    const target = this.getBusForChannel(profile.channel) ?? this.ctx.destination;
    const now = this.ctx.currentTime;
    const dur = Math.max(1.2, seconds);

    // Layer 1: Continuous RF hiss with LFO amplitude shimmer
    const hissSrc = this.ctx.createBufferSource();
    hissSrc.buffer = this.noiseBuffer;
    hissSrc.loop = true;

    const hissFilter = this.ctx.createBiquadFilter();
    hissFilter.type = 'bandpass';
    hissFilter.frequency.value = profile.bandpassHz;
    hissFilter.Q.value = profile.bandpassQ;

    const hissMod = this.ctx.createGain();
    hissMod.gain.value = 1.0;

    const lfo = this.ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = profile.lfoRateHz;
    const lfoDepth = this.ctx.createGain();
    lfoDepth.gain.value = Math.min(0.45, profile.lfoDepth);
    lfo.connect(lfoDepth);
    lfoDepth.connect(hissMod.gain);

    const hissGain = this.ctx.createGain();
    hissGain.gain.setValueAtTime(0.0001, now);
    hissGain.gain.linearRampToValueAtTime(profile.hissGain, now + 0.14);
    hissGain.gain.setValueAtTime(profile.hissGain, now + Math.max(0.4, dur - 0.35));
    hissGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    hissSrc.connect(hissFilter);
    hissFilter.connect(hissMod);
    hissMod.connect(hissGain);
    hissGain.connect(target);
    hissSrc.start(now);
    hissSrc.stop(now + dur + 0.08);
    lfo.start(now);
    lfo.stop(now + dur + 0.08);

    // Layer 2: Analog static crackle impulses
    const crackleSrc = this.ctx.createBufferSource();
    crackleSrc.buffer = this.crackleBuffer;
    crackleSrc.loop = true;
    const crackleBp = this.ctx.createBiquadFilter();
    crackleBp.type = 'bandpass';
    crackleBp.frequency.value = profile.bandpassHz + 520;
    crackleBp.Q.value = 1.4;
    const crackleGain = this.ctx.createGain();
    crackleGain.gain.setValueAtTime(0.0001, now);
    crackleGain.gain.linearRampToValueAtTime(profile.crackleGain, now + 0.18);
    crackleGain.gain.setValueAtTime(profile.crackleGain, now + Math.max(0.4, dur - 0.35));
    crackleGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    crackleSrc.connect(crackleBp);
    crackleBp.connect(crackleGain);
    crackleGain.connect(target);
    crackleSrc.start(now, Math.random() * 1.5);
    crackleSrc.stop(now + dur + 0.08);

    // Layer 3: Natural atmospheric hiss and sparse crackles without synthetic carrier oscillator tones

    this.staticSource = hissSrc;
    this.staticGain = hissGain;
    this.crackleSource = crackleSrc;
    this.crackleGain = crackleGain;
    this.carrierOsc = null;
    this.carrierGain = null;
    this.staticLfo = lfo;

    // Layer 4: Subtle scheduled RF interference micro-blips
    if (profile.dropoutBlipCount > 0 && dur > 2.4) {
      for (let i = 0; i < profile.dropoutBlipCount; i++) {
        const delayMs = Math.round(
          (dur * ((i + 1) / (profile.dropoutBlipCount + 1)) + (Math.random() - 0.5) * 0.45) * 1000,
        );
        if (delayMs > 450 && delayMs < dur * 1000 - 450) {
          const tid = globalThis.setTimeout(() => {
            if (seq === this.activeSeq && this.active && !this.muted && !this.paused) {
              this.playStaticInterferenceBlip(profile);
            }
          }, delayMs);
          this.staticTimerIds.push(tid);
        }
      }
    }
  }

  private createNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  /**
   * Generates a sparse analog RF crackle impulse buffer for authentic walkie-talkie pops.
   */
  private createCrackleBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let i = 0;
    while (i < length) {
      if (Math.random() < 0.0045) {
        const amp = (Math.random() * 0.75 + 0.25) * (Math.random() < 0.5 ? 1 : -1);
        const burstLen = 1 + Math.floor(Math.random() * 5);
        for (let b = 0; b < burstLen && i + b < length; b++) {
          data[i + b] = amp * (1 - b / (burstLen + 1));
        }
        i += burstLen + 4;
      } else {
        data[i] = 0;
        i += 1;
      }
    }
    return buffer;
  }

  private createHallwayImpulse(
    ctx: AudioContext,
    duration: number,
    decay: number,
  ): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * duration);
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
      }
    }
    return impulse;
  }
}
