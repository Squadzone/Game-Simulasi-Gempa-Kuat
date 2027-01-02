/**
 * Shared MP3 SFX sample registry & per-AudioContext decoded buffer cache.
 * Replaces synthetic/robotic oscillators with warm acoustic MP3 assets.
 */
export type SfxSampleKey =
  | 'sfxPaChime'
  | 'sfxDangerAlert'
  | 'sfxSirenOffice'
  | 'sfxSirenKlaxon'
  | 'sfxSchoolBell'
  | 'sfxCoastalSiren'
  | 'sfxAftershockWarn'
  | 'sfxAftershockPulse'
  | 'sfxMedkitStep'
  | 'sfxMedkitRelief'
  | 'sfxRescueChime'
  | 'sfxQuizErr'
  | 'sfxElevatorDing'
  | 'sfxVictory'
  | 'sfxGameOver'
  | 'npcCueUrgent';

export const SFX_SAMPLE_PATHS: Record<SfxSampleKey, string> = {
  sfxPaChime: '/audio/sfxPaChime.mp3',
  sfxDangerAlert: '/audio/sfxDangerAlert.mp3',
  sfxSirenOffice: '/audio/sfxSirenOffice.mp3',
  sfxSirenKlaxon: '/audio/sfxSirenKlaxon.mp3',
  sfxSchoolBell: '/audio/sfxSchoolBell.mp3',
  sfxCoastalSiren: '/audio/sfxCoastalSiren.mp3',
  sfxAftershockWarn: '/audio/sfxAftershockWarn.mp3',
  sfxAftershockPulse: '/audio/sfxAftershockPulse.mp3',
  sfxMedkitStep: '/audio/sfxMedkitStep.mp3',
  sfxMedkitRelief: '/audio/sfxMedkitRelief.mp3',
  sfxRescueChime: '/audio/sfxRescueChime.mp3',
  sfxQuizErr: '/audio/sfxQuizErr.mp3',
  sfxElevatorDing: '/audio/sfxElevatorDing.mp3',
  sfxVictory: '/audio/sfxVictory.mp3',
  sfxGameOver: '/audio/sfxGameOver.mp3',
  npcCueUrgent: '/audio/npcCueUrgent.mp3',
};

// Shared raw ArrayBuffer cache so multiple AudioContexts never refetch the same MP3
const rawBytesCache = new Map<SfxSampleKey, ArrayBuffer>();
const rawBytesPending = new Map<SfxSampleKey, Promise<ArrayBuffer | null>>();

function fetchRawMp3(key: SfxSampleKey): Promise<ArrayBuffer | null> {
  const cached = rawBytesCache.get(key);
  if (cached) return Promise.resolve(cached);
  const inflight = rawBytesPending.get(key);
  if (inflight) return inflight;
  if (typeof fetch !== 'function') return Promise.resolve(null);

  const task = (async () => {
    try {
      const res = await fetch(SFX_SAMPLE_PATHS[key]);
      if (!res.ok) return null;
      const arr = await res.arrayBuffer();
      rawBytesCache.set(key, arr);
      return arr;
    } catch {
      return null;
    } finally {
      rawBytesPending.delete(key);
    }
  })();

  rawBytesPending.set(key, task);
  return task;
}

export class ContextSfxBank {
  private buffers = new Map<SfxSampleKey, AudioBuffer>();
  private pending = new Map<SfxSampleKey, Promise<AudioBuffer | null>>();

  public get(key: SfxSampleKey): AudioBuffer | undefined {
    return this.buffers.get(key);
  }

  public load(ctx: AudioContext | null, key: SfxSampleKey): Promise<AudioBuffer | null> {
    if (!ctx || ctx.state === 'closed') return Promise.resolve(null);
    const cached = this.buffers.get(key);
    if (cached) return Promise.resolve(cached);
    const inflight = this.pending.get(key);
    if (inflight) return inflight;

    const ctxRef = ctx;
    const task = (async () => {
      try {
        const raw = await fetchRawMp3(key);
        if (!raw || ctxRef.state === 'closed') return null;
        // Clone ArrayBuffer because decodeAudioData detaches its input buffer
        const decoded = await ctxRef.decodeAudioData(raw.slice(0));
        this.buffers.set(key, decoded);
        return decoded;
      } catch {
        return null;
      } finally {
        this.pending.delete(key);
      }
    })();

    this.pending.set(key, task);
    return task;
  }

  public preload(ctx: AudioContext | null, keys: readonly SfxSampleKey[]): void {
    if (!ctx || typeof window === 'undefined') return;
    for (const key of keys) {
      void this.load(ctx, key);
    }
  }

  public clear(): void {
    this.buffers.clear();
    this.pending.clear();
  }
}
