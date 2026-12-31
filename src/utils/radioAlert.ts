export type AlertTone = 'info' | 'warning' | 'danger' | 'safe';
export type RadioMessageKey = keyof typeof RADIO_MESSAGES;

export interface RadioSubtitle {
  active: boolean;
  text: string;
  tone: AlertTone;
}

export const RADIO_MESSAGES = {
  workStart:
    'Pusat Kendali K3: Sesi kerja lantai lima aktif. Selesaikan cek kesiapan di terminal meja sebelum bertugas.',
  workPreTremor:
    'Peringatan dini seismik! Terdeteksi gelombang awal gempa. Hentikan pekerjaan dan bersiap berlindung!',
  prolog:
    'Sistem Peringatan Gedung: Kenali posisi meja kokoh, area kaca berbahaya, dan pintu keluar sebelum guncangan memuncak.',
  pWave:
    'Gempa kuat segera tiba! Berlindung di bawah meja sekarang... tahan posisi!',
  sWave:
    'Guncangan memuncak! Tetap di bawah meja, jangan keluar ruangan!',
  evacuation:
    'Guncangan mereda! Dobrak pintu macet, tutup katup gas, matikan listrik, ajak rekan kerja, lalu turun lewat tangga darurat.',
  gasShut:
    'Katup gas tertutup... jalur koridor kini aman dari kebocoran.',
  powerF5Off:
    'Panel listrik lantai lima diputus... risiko korsleting berhasil dicegah.',
  liftLockF5:
    'Alarm darurat lantai lima aktif... jauhi lift dan segera turun lewat tangga darurat barat!',
  coworkerLiftWarn:
    'Jangan ikuti rekan ke arah lift! Arahkan dia ke tangga darurat hijau di ujung barat.',
  floor4Entry:
    'Lantai empat ruang server... matikan sakelar rak, putus baterai UPS, tarik alarm gedung, dan ajak teknisi IT.',
  breakerOff:
    'Sakelar server diputus... lanjut matikan baterai UPS dan tarik alarm darurat sebelum turun.',
  upsF4Off:
    'Baterai cadangan UPS diputus... tegangan tinggi di ruang server kini aman.',
  alarmF4Pulled:
    'Alarm evakuasi gedung aktif... seluruh penghuni sudah diperingatkan.',
  floor3Entry:
    'Lantai tiga kafetaria... matikan kompor dapur, tutup katup uap, pasang rambu licin, dan ajak staf klinik.',
  stoveF3Off:
    'Kompor dapur dimatikan... potensi kebakaran berhasil dihentikan.',
  valveF3Closed:
    'Katup uap ditutup... pasang rambu lantai licin agar rombongan aman lewat.',
  spillMarkF3:
    'Rambu lantai licin terpasang... lanjut ke klinik untuk ajak staf medis turun ke tangga barat.',
  floor2Entry:
    'Lantai dua arsip... ambil APAR untuk padamkan api panel, matikan MCB, dan buka grendel pintu darurat.',
  fireCleared:
    'Api panel padam... segera matikan MCB di ruang utilitas.',
  mcbOff:
    'Daya listrik diputus... genangan aman dilewati. Buka grendel pintu darurat sebelum turun.',
  doorLatchF2Opened:
    'Grendel pintu darurat terbuka... pastikan jalur tangga bebas hambatan.',
  floor1Entry:
    'Lantai dasar... tarik tuas rilis di pos keamanan, bawa tas siaga bila aman, hindari kaca lobi menuju keluar.',
  doorReleased:
    'Kunci darurat lepas... ambil tas siaga di meja resepsionis lalu dorong pintu utama!',
  goBagPicked:
    'Tas siaga dibawa... berisi air, peluit, senter, dan P3K untuk di Titik Kumpul.',
  wireBarrierF1:
    'Barikade pengaman kabel terpasang... arahkan rombongan menuju Titik Kumpul.',
  npcJoined:
    'Rekan bergabung... lindungi bersama jika gempa susulan kembali mengguncang.',
  aftershock:
    'Gempa susulan! Berhenti, merunduk, dan lindungi kepala bersama rekan!',
  elevatorDanger:
    'Jangan gunakan lift! Lewat tangga darurat!',
  assemblyReached:
    'Titik Kumpul tercapai. Semua aman... tetap waspadai gempa susulan.',
  schoolStart:
    'Mode Pelajar aktif! Kenali meja kelas yang kokoh, jendela kaca, dan pintu keluar sebelum latihan dimulai.',
  schoolProlog:
    'Mode Pelajar aktif! Kenali meja kelas yang kokoh, jendela kaca, dan pintu keluar sebelum latihan dimulai.',
  schoolPWave:
    'Gempa mulai terasa! Jangan panik, segera merunduk ke kolong meja kelas sekarang.',
  schoolSWave:
    'Guncangan kuat! Tetap berlindung di bawah meja kelas dan pegang kaki meja sampai reda.',
  schoolEvacOpen:
    'Guncangan mereda! Buka pintu kelas satu, ajak teman sekelas, dan ikuti panah hijau ke lapangan sekolah.',
  schoolEvacuation:
    'Guncangan mereda! Buka pintu kelas satu, ajak teman sekelas, dan ikuti panah hijau ke lapangan sekolah.',
  schoolDoorOpen:
    'Pintu kelas terbuka! Jalan teratur ke koridor dan ikuti panah hijau menuju lapangan sekolah.',
  schoolPowerOff:
    'Sakelar listrik sekolah sudah dimatikan... jalur koridor kini aman dari korsleting.',
  schoolAlarmDone:
    'Bel evakuasi sekolah berbunyi... seluruh siswa menuju lapangan terbuka.',
  schoolAlarmPulled:
    'Bel evakuasi sekolah berbunyi... seluruh siswa menuju lapangan terbuka.',
  schoolUksPicked:
    'Tas P3K UKS dibawa! Perlengkapan pertolongan pertama siap dipakai di Titik Kumpul.',
  schoolNpcJoined:
    'Teman sekelas ikut bergabung! Ayo jaga kekompakan menuju pintu keluar lapangan.',
  schoolGlassHint:
    'Hati-hati ada pecahan kaca jendela di koridor! Melangkahlah di sisi lantai yang bersih.',
  schoolDetourHint:
    'Ada rak buku roboh di sebelah kiri koridor! Berjalan tenang di sisi kanan yang aman.',
  schoolCrawlHint:
    'Ada balok plafon rendah! Merunduk dan lindungi kepala saat melintas bersama teman.',
  schoolYardHint:
    'Sudah di halaman sekolah! Berjalan tenang ke area hijau Titik Kumpul Lapangan.',
  schoolAftershock:
    'Ada gempa susulan! Berhenti sejenak, merunduk, dan lindungi kepala bersama teman-teman.',
  schoolMainExit:
    'Pintu keluar sekolah terbuka! Berjalan tenang menuju Titik Kumpul di lapangan sekolah.',
  schoolAssemblyReached:
    'Hebat! Kamu dan teman-teman sampai di Titik Kumpul Sekolah dengan selamat dan tenang.',
  tsunamiQuake_7_4:
    'Peringatan gempa M 7,4! Guncangan kuat terasa di pantai. Waspadai potensi tsunami dan bersiap evakuasi ke perbukitan!',
  tsunamiQuake_8_2:
    'Peringatan gempa M 8,2! Guncangan kuat terasa di pantai. Waspadai potensi tsunami dan bersiap evakuasi ke perbukitan!',
  tsunamiQuake_9_1:
    'Peringatan gempa M 9,1! Guncangan kuat terasa di pantai. Waspadai potensi tsunami dan bersiap evakuasi ke perbukitan!',
  tsunamiReceding:
    'Air laut mulai surut jauh dari pantai! Ini tanda alami tsunami! Ajak 6 warga tugas dan segera berlari naik ke perbukitan!',
  tsunamiApproaching:
    'Gelombang tsunami terlihat mendekat dari laut lepas! Jangan berhenti di jalan atau perumahan, terus naik ke bukit!',
  tsunamiInundation:
    'Tsunami menghantam dataran rendah! Pastikan seluruh rombongan berada di lereng atas atau Titik Kumpul Bukit!',
  tsunamiWaterWarn:
    'Kamu terkena arus tsunami! Segera lari ke tempat lebih tinggi!',
  tsunamiNpcJoined:
    'Warga bergabung! Terus pandu menuju Titik Kumpul di puncak bukit.',
  tsunamiAssemblyReached:
    'Hebat! Kamu berhasil mencapai Titik Kumpul Bukit Aman di atas ketinggian dua puluh meter!',
  houseStart:
    'Kenali meja makan kokoh di depanmu. Saat guncangan mulai, segera merunduk dan tahan pegangan.',
  housePrep:
    'Waktu persiapan 2 menit! Kumpulkan 6 barang penting dari rumah dan masukkan ke Tas Siaga dekat pintu.',
  housePrepDone:
    'Waktu persiapan selesai! Tas Siaga sudah siap. Bersiaplah, guncangan gempa segera datang!',
  houseBagCarry:
    'Barang sedang dibawa. Segera antar ke Tas Siaga dekat pintu depan.',
  houseBagPacked:
    'Bagus! Barang sudah masuk ke dalam Tas Siaga.',
  houseBagRemoved:
    'Barang dikeluarkan dari Tas Siaga dan dikembalikan ke tempatnya.',
  houseBagDropped:
    'Barang dikembalikan ke meja semula.',
  houseBagFull:
    'Tas Siaga penuh (6/6)! Hapus salah satu barang jika ingin menukar.',
  houseShaking:
    'Gempa terjadi! Segera merunduk di kolong meja makan atau meja belajar dan lindungi kepala!',
  houseShaking_6_0:
    'Gempa M 6,0! Segera merunduk di kolong meja dan lindungi kepala!',
  houseShaking_7_4:
    'Gempa kuat M 7,4! Segera berlindung di kolong meja yang kokoh!',
  houseShaking_8_2:
    'Gempa sangat kuat M 8,2! Berlindung di kolong meja sekarang dan pegang kakinya!',
  houseShaking_9_1:
    'Gempa dahsyat M 9,1! Tetap merunduk di kolong meja dan lindungi kepala!',
  houseEvacuation:
    'Guncangan mereda! Tutup regulator gas LPG, matikan MCB listrik, ambil Tas Siaga, dan ajak keluarga keluar!',
  houseAftershock:
    'Ada gempa susulan! Berlindung dan lindungi kepala, atau segera keluar menuju halaman terbuka!',
  houseGasClosed:
    'Regulator gas LPG ditutup! Aman dari risiko kebakaran.',
  houseMcbOff:
    'Panel MCB dimatikan! Arus listrik rumah diputus demi keamanan.',
  houseBagPicked:
    'Tas Siaga diambil! Pastikan seluruh anggota keluarga ikut keluar rumah.',
  houseFamilyJoined:
    'Anggota keluarga bergabung! Tuntun dengan tenang menuju halaman terbuka.',
  houseAssemblyReached:
    'Hebat! Seluruh keluarga berkumpul di halaman terbuka dengan selamat!',
  houseAparPicked:
    'APAR diambil! Semprotkan ke api kecil di kompor dapur.',
  houseStoveFireOut:
    'Api kompor padam! Segera tutup regulator gas LPG.',
  houseMedkitUsed:
    'Kotak P3K digunakan! Kesehatan pulih +25 HP.',
  houseObsJump:
    'Hati-hati ada rintangan di lantai! Lompat atau hindari agar tidak jatuh.',
  houseObsCrouch:
    'Awas kabel listrik menjuntai! Merunduk saat melintas atau matikan MCB.',
  houseObsDanger:
    'Awas pecahan kaca dan benda tajam! Hindari area berbahaya tersebut.',
} as const;

export function formatPWaveMessage(magnitude: number): string {
  const magText = magnitude.toFixed(1).replace('.', ',');
  return `Peringatan gempa M ${magText}! Segera merunduk ke bawah meja dan bertahan!`;
}

type AudioManifest = Record<string, string | null>;

interface QueuedBroadcast {
  text: string;
  tone: AlertTone;
  alarmType: 'chime' | 'danger' | 'squelch';
  minDurationMs: number;
  messageKey?: RadioMessageKey;
}

/**
 * Building emergency intercom system:
 * 1) Checks /audio/manifest.json for pre-generated offline MP3/WAV voice recordings in public/audio/.
 * 2) Falls back to Indonesian Web Speech API if an audio file is unavailable.
 * 3) Uses a FIFO priority queue so announcements finish cleanly before the next starts.
 */
export class RadioAlertSystem {
  private ctx: AudioContext | null = null;
  private paBus: GainNode | null = null;
  private homeBus: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private staticSource: AudioBufferSourceNode | null = null;
  private staticGain: GainNode | null = null;
  private activeFileSource: AudioBufferSourceNode | null = null;
  private manifest: AudioManifest | null = null;
  private manifestPromise: Promise<AudioManifest | null> | null = null;
  private audioBufferCache = new Map<string, AudioBuffer>();

  private queue: QueuedBroadcast[] = [];
  private activeItem: QueuedBroadcast | null = null;
  private activeSeq = 0;
  private watchdogTimer = 0;
  private gapTimer = 0;
  private speechTimer = 0;
  private muted = false;
  private paused = false;
  private active = true;
  private magnitudeSeverity = 1;
  private onSubtitle: (sub: RadioSubtitle) => void;
  private spokenIds = new Set<string>();

  constructor(onSubtitle: (sub: RadioSubtitle) => void) {
    this.onSubtitle = onSubtitle;
    void this.loadManifestOnce();
  }

  private loadManifestOnce(): Promise<AudioManifest | null> {
    if (this.manifestPromise) return this.manifestPromise;
    if (typeof fetch !== 'function' || typeof window === 'undefined') {
      this.manifestPromise = Promise.resolve(null);
      return this.manifestPromise;
    }
    this.manifestPromise = (async () => {
      try {
        const res = await fetch('/audio/manifest.json', { cache: 'no-cache' });
        if (!res.ok) return null;
        const data = (await res.json()) as AudioManifest;
        if (data && typeof data === 'object') {
          this.manifest = data;
          return data;
        }
      } catch {
        // Manifest optional; Web Speech + PA chain handles narration cleanly
      }
      return null;
    })();
    return this.manifestPromise;
  }

  private resolveManifestKey(text: string, explicitKey?: RadioMessageKey): string | undefined {
    if (explicitKey) return explicitKey;
    const directKey = (Object.keys(RADIO_MESSAGES) as RadioMessageKey[]).find(
      (k) => RADIO_MESSAGES[k] === text,
    );
    if (directKey) return directKey;
    const pWaveMatch = text.match(/^Peringatan gempa M (\d)[,.](\d)!/);
    if (pWaveMatch) {
      return `pWave_${pWaveMatch[1]}_${pWaveMatch[2]}`;
    }
    return undefined;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.stopNarrationAndStatic();
    }
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.stopNarrationAndStatic();
      if (this.activeItem) {
        // Complete current subtitle cleanly instead of stranding an interrupted speaker
        this.clearPlaybackTimers();
        this.activeSeq += 1;
        this.activeItem = null;
        this.queue = [];
        this.onSubtitle({ active: false, text: '', tone: 'info' });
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
    if (!this.active) return;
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

          // Natural building PA speaker chain: clean 140Hz-6200Hz voice clarity + gentle room air
          const inputGain = ctx.createGain();
          inputGain.gain.value = 1.05;

          const hp = ctx.createBiquadFilter();
          hp.type = 'highpass';
          hp.frequency.value = 140;
          hp.Q.value = 0.65;

          const lp = ctx.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.value = 6200;
          lp.Q.value = 0.7;

          const comp = ctx.createDynamicsCompressor();
          comp.threshold.value = -18;
          comp.knee.value = 16;
          comp.ratio.value = 2.6;
          comp.attack.value = 0.01;
          comp.release.value = 0.16;

          const reverb = ctx.createConvolver();
          reverb.buffer = this.createHallwayImpulse(ctx, 0.55, 3.6);
          const wetGain = ctx.createGain();
          wetGain.gain.value = 0.11;

          const dryGain = ctx.createGain();
          dryGain.gain.value = 0.94;

          inputGain.connect(hp);
          hp.connect(lp);
          lp.connect(comp);
          comp.connect(dryGain);
          dryGain.connect(ctx.destination);
          comp.connect(reverb);
          reverb.connect(wetGain);
          wetGain.connect(ctx.destination);

          this.paBus = inputGain;

          // Warm clean voice bus for Mode Rumah (zero radio squelch or hallway tinny filter)
          const homeGain = ctx.createGain();
          homeGain.gain.value = 0.96;
          homeGain.connect(ctx.destination);
          this.homeBus = homeGain;
        }
      } catch {
        // fail gracefully
      }
    }
    if (this.ctx && this.ctx.state !== 'running' && this.ctx.state !== 'closed') {
      void this.ctx.resume();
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
    // Indonesian speech rate ~12-13 chars/sec at 0.96 rate + breathing pauses
    const words = text.trim().split(/\s+/).length;
    const byWords = words * 460;
    const byChars = text.length * 88;
    return alarmDelayMs + Math.max(2600, Math.max(byWords, byChars)) + 2600;
  }

  private finishActiveItem(seq: number): void {
    if (seq !== this.activeSeq) return;
    this.clearPlaybackTimers();

    const activeKey = this.resolveManifestKey(
      this.activeItem?.text ?? '',
      this.activeItem?.messageKey,
    );
    const isCleanHome = Boolean(activeKey?.startsWith('house'));

    if (!this.muted && !this.paused && this.active && !isCleanHome) {
      this.playRadioSquelch(0);
    }
    if (this.staticGain && this.ctx) {
      this.staticGain.gain.setTargetAtTime(0.001, this.ctx.currentTime, 0.14);
    }

    this.activeItem = null;
    this.onSubtitle({ active: false, text: '', tone: 'info' });

    if (this.queue.length > 0 && this.active && !this.paused) {
      this.gapTimer = window.setTimeout(() => {
        this.gapTimer = 0;
        if (!this.activeItem && this.active && !this.paused) {
          this.playNext();
        }
      }, 360);
    }
  }

  private playNext(): void {
    if (!this.active || this.paused) return;
    const next = this.queue.shift();
    if (!next) return;

    const seq = ++this.activeSeq;
    this.activeItem = next;
    this.clearPlaybackTimers();
    this.onSubtitle({ active: true, text: next.text, tone: next.tone });

    const alarmDelayMs =
      next.alarmType === 'chime' ? 880 : next.alarmType === 'danger' ? 740 : 180;
    const hasSpeechApi =
      typeof window !== 'undefined' && 'speechSynthesis' in window && Boolean(window.speechSynthesis);

    // Fallback watchdog ensures queue advances even if mobile Web Speech omits onend
    const watchdogMs =
      !this.muted && hasSpeechApi
        ? Math.max(next.minDurationMs, this.estimateSpeechMs(next.text, alarmDelayMs))
        : Math.max(3200, Math.min(next.minDurationMs, next.text.length * 80 + 2200));

    this.watchdogTimer = window.setTimeout(() => {
      this.finishActiveItem(seq);
    }, watchdogMs);

    if (this.muted) return;
    this.unlock();

    const resolvedKey = this.resolveManifestKey(next.text, next.messageKey);
    const isCleanHome = Boolean(resolvedKey?.startsWith('house'));
    const effectiveAlarmDelayMs =
      isCleanHome && next.alarmType === 'squelch' ? 60 : alarmDelayMs;

    if (next.alarmType === 'chime') {
      this.playTwoToneChime(isCleanHome);
    } else if (next.alarmType === 'danger') {
      this.playElevatorDangerAlarm(isCleanHome);
    } else if (!isCleanHome) {
      this.playRadioSquelch(0);
    }

    if (!isCleanHome) {
      this.startStaticBed(watchdogMs / 1000);
    }

    void this.playFromManifestOrFallback(
      resolvedKey,
      next.text,
      effectiveAlarmDelayMs,
      seq,
      isCleanHome,
    );
  }

  private async playFromManifestOrFallback(
    resolvedKey: string | undefined,
    text: string,
    alarmDelayMs: number,
    seq: number,
    isCleanHome = false,
  ): Promise<void> {
    const manifest = this.manifest ?? (await this.loadManifestOnce());
    if (!this.active || this.muted || this.paused || seq !== this.activeSeq) return;

    const audioUrl =
      (resolvedKey && manifest?.[resolvedKey]) ||
      (resolvedKey?.startsWith('pWave_') ? manifest?.pWave : null) ||
      (resolvedKey?.startsWith('houseShaking_') ? manifest?.houseShaking : null) ||
      null;

    if (audioUrl) {
      const played = await this.playAudioFile(audioUrl, alarmDelayMs, seq, isCleanHome);
      if (played) return;
    }

    if (seq === this.activeSeq && this.active && !this.muted && !this.paused) {
      this.speakNaturalIndonesian(text, alarmDelayMs, seq);
    }
  }

  private async playAudioFile(
    url: string,
    delayMs: number,
    seq: number,
    isCleanHome = false,
  ): Promise<boolean> {
    const targetBus = isCleanHome ? (this.homeBus ?? this.paBus) : this.paBus;
    if (!this.active || !this.ctx || !targetBus || this.muted || this.paused || seq !== this.activeSeq) {
      return false;
    }
    try {
      let buf = this.audioBufferCache.get(url);
      if (!buf) {
        const res = await fetch(url);
        if (!res.ok) return false;
        const arr = await res.arrayBuffer();
        buf = await this.ctx.decodeAudioData(arr);
        this.audioBufferCache.set(url, buf);
      }

      if (!this.active || this.muted || this.paused || !this.ctx || seq !== this.activeSeq) {
        return false;
      }
      const bus = isCleanHome ? (this.homeBus ?? this.paBus) : this.paBus;
      if (!bus) return false;
      this.stopFileSource();

      // Extend watchdog to match actual audio buffer duration + cushion
      if (this.watchdogTimer) {
        window.clearTimeout(this.watchdogTimer);
      }
      this.watchdogTimer = window.setTimeout(() => {
        this.finishActiveItem(seq);
      }, buf.duration * 1000 + delayMs + 900);

      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.connect(bus);
      src.onended = () => {
        this.finishActiveItem(seq);
      };
      src.start(this.ctx.currentTime + delayMs / 1000);
      this.activeFileSource = src;
      return true;
    } catch {
      return false;
    }
  }

  private clearPlaybackTimers(): void {
    if (this.watchdogTimer) {
      window.clearTimeout(this.watchdogTimer);
      this.watchdogTimer = 0;
    }
    if (this.gapTimer) {
      window.clearTimeout(this.gapTimer);
      this.gapTimer = 0;
    }
    if (this.speechTimer) {
      window.clearTimeout(this.speechTimer);
      this.speechTimer = 0;
    }
  }

  public stop(): void {
    this.activeSeq += 1;
    this.queue = [];
    this.activeItem = null;
    this.clearPlaybackTimers();
    this.stopNarrationAndStatic();
    this.onSubtitle({ active: false, text: '', tone: 'info' });
  }

  public dispose(): void {
    this.stop();
    try {
      void this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
    this.paBus = null;
    this.homeBus = null;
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

  private stopNarrationAndStatic(): void {
    if (this.speechTimer) {
      window.clearTimeout(this.speechTimer);
      this.speechTimer = 0;
    }
    this.stopFileSource();
    try {
      if (
        typeof window !== 'undefined' &&
        'speechSynthesis' in window &&
        (window.speechSynthesis.speaking || window.speechSynthesis.pending)
      ) {
        window.speechSynthesis.cancel();
      }
    } catch {
      // ignore
    }
    if (this.staticSource) {
      try {
        this.staticSource.stop();
      } catch {
        // ignore
      }
      this.staticSource = null;
    }
    this.staticGain = null;
  }

  private playTwoToneChime(cleanHome = false): void {
    if (!this.ctx || this.muted || this.paused) return;
    const target = cleanHome
      ? (this.homeBus ?? this.ctx.destination)
      : (this.paBus ?? this.ctx.destination);
    const now = this.ctx.currentTime;
    const tones = [
      { freq: 880, start: 0, dur: 0.24 },
      { freq: 1174.66, start: 0.26, dur: 0.28 },
      { freq: 880, start: 0.56, dur: 0.2 },
    ];
    tones.forEach(({ freq, start, dur }) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = freq;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, now + start);
      gain.gain.linearRampToValueAtTime(0.24, now + start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + start + dur);

      osc.connect(gain);
      gain.connect(target);
      osc.start(now + start);
      osc.stop(now + start + dur + 0.02);
    });
  }

  private playElevatorDangerAlarm(cleanHome = false): void {
    if (!this.ctx || this.muted || this.paused) return;
    const target = cleanHome
      ? (this.homeBus ?? this.ctx.destination)
      : (this.paBus ?? this.ctx.destination);
    const now = this.ctx.currentTime;
    const pulses = this.magnitudeSeverity >= 1.0 ? 5 : this.magnitudeSeverity >= 0.85 ? 4 : 3;
    const step = this.magnitudeSeverity >= 1.0 ? 0.14 : 0.17;
    const hiFreq = Math.round(690 + this.magnitudeSeverity * 95);
    const loFreq = Math.round(490 + this.magnitudeSeverity * 40);
    for (let i = 0; i < pulses; i++) {
      const start = i * step;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(i % 2 === 0 ? hiFreq : loFreq, now + start);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, now + start);
      gain.gain.linearRampToValueAtTime(0.18 + this.magnitudeSeverity * 0.04, now + start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + start + step - 0.025);

      osc.connect(gain);
      gain.connect(target);
      osc.start(now + start);
      osc.stop(now + start + step - 0.015);
    }
  }

  private playRadioSquelch(offsetSec: number): void {
    if (!this.ctx || this.muted || this.paused) return;
    const target = this.paBus ?? this.ctx.destination;
    const now = this.ctx.currentTime + offsetSec;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1620, now);
    osc.frequency.exponentialRampToValueAtTime(920, now + 0.065);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.085, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

    osc.connect(gain);
    gain.connect(target);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  private startStaticBed(seconds: number): void {
    if (!this.ctx || !this.noiseBuffer || this.muted || this.paused) return;
    const target = this.paBus ?? this.ctx.destination;
    if (this.staticSource) {
      try {
        this.staticSource.stop();
      } catch {
        // ignore
      }
    }

    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1750;
    filter.Q.value = 1.6;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.005, now + 0.22);
    gain.gain.setValueAtTime(0.005, now + Math.max(0.5, seconds - 0.6));
    gain.gain.exponentialRampToValueAtTime(0.001, now + seconds);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(target);
    src.start(now);
    src.stop(now + seconds + 0.05);

    this.staticSource = src;
    this.staticGain = gain;
  }

  private pickBestIndonesianVoice(): SpeechSynthesisVoice | null {
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || !window.speechSynthesis) {
      return null;
    }
    try {
      const voices = window.speechSynthesis.getVoices?.() ?? [];
      if (!Array.isArray(voices) || voices.length === 0) return null;
      const idVoices = voices.filter((v) =>
        v.lang?.toLowerCase().replace('_', '-').startsWith('id'),
      );
      const pool = idVoices.length > 0 ? idVoices : voices;

      const scoreVoice = (v: SpeechSynthesisVoice): number => {
        const n = (v.name || '').toLowerCase();
        let score = (v.lang || '').toLowerCase().startsWith('id') ? 10 : 0;
        if (n.includes('gadis') || n.includes('ardi')) score += 45;
        if (n.includes('natural')) score += 35;
        if (n.includes('online')) score += 28;
        if (n.includes('google')) score += 24;
        if (n.includes('microsoft')) score += 12;
        return score;
      };

      return pool.sort((a, b) => scoreVoice(b) - scoreVoice(a))[0] ?? null;
    } catch {
      return null;
    }
  }

  private speakNaturalIndonesian(text: string, delayMs: number, seq: number): void {
    if (!this.active || typeof window === 'undefined' || !('speechSynthesis' in window) || !window.speechSynthesis) return;
    try {
      if (this.speechTimer) {
        window.clearTimeout(this.speechTimer);
        this.speechTimer = 0;
      }
      this.speechTimer = window.setTimeout(() => {
        this.speechTimer = 0;
        if (!this.active || this.muted || this.paused || seq !== this.activeSeq) return;
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = 'id-ID';
        utter.rate = 0.96;
        utter.pitch = 0.95;
        utter.volume = 0.92;

        const bestVoice = this.pickBestIndonesianVoice();
        if (bestVoice) utter.voice = bestVoice;

        utter.onend = () => {
          this.finishActiveItem(seq);
        };
        utter.onerror = () => {
          this.finishActiveItem(seq);
        };
        window.speechSynthesis.speak(utter);
      }, delayMs);
    } catch {
      // Watchdog advances subtitle cleanly if TTS throws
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
