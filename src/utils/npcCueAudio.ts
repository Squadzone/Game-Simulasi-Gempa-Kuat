import type { NpcEmotion } from '../game/npcDialogues';

export type NpcCueKey = 'npcCueUrgent' | 'npcCueCalm' | 'npcCueSafe';

const NPC_CUE_PATHS: Record<NpcCueKey, string> = {
  npcCueUrgent: '/audio/npcCueUrgent.mp3',
  npcCueCalm: '/audio/npcCueCalm.mp3',
  npcCueSafe: '/audio/npcCueSafe.mp3',
};

export function resolveNpcCueKey(emotion: NpcEmotion): NpcCueKey {
  if (emotion === 'panicked' || emotion === 'urgent' || emotion === 'injured') {
    return 'npcCueUrgent';
  }
  if (emotion === 'relieved') {
    return 'npcCueSafe';
  }
  return 'npcCueCalm';
}

const bufferCache = new Map<NpcCueKey, AudioBuffer>();
const pendingLoads = new Map<NpcCueKey, Promise<AudioBuffer | null>>();
let sharedCtx: AudioContext | null = null;
let lastPlayedAtMs = 0;
let globalCueMuted = false;
let playbackEpoch = 0;

export function setNpcCueAudioMuted(muted: boolean): void {
  globalCueMuted = muted;
  if (muted) {
    playbackEpoch += 1;
  }
}

export function resetNpcCueAudio(): void {
  playbackEpoch += 1;
  lastPlayedAtMs = 0;
}

export function isNpcCueAudioMuted(): boolean {
  return globalCueMuted;
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (sharedCtx && sharedCtx.state !== 'closed') return sharedCtx;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    sharedCtx = new Ctor();
    return sharedCtx;
  } catch {
    return null;
  }
}

async function loadCueBuffer(ctx: AudioContext, key: NpcCueKey): Promise<AudioBuffer | null> {
  const cached = bufferCache.get(key);
  if (cached) return cached;
  const inflight = pendingLoads.get(key);
  if (inflight) return inflight;

  const task = (async () => {
    try {
      const res = await fetch(NPC_CUE_PATHS[key]);
      if (!res.ok) return null;
      const arr = await res.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arr);
      bufferCache.set(key, decoded);
      return decoded;
    } catch {
      return null;
    } finally {
      pendingLoads.delete(key);
    }
  })();

  pendingLoads.set(key, task);
  return task;
}

export function unlockNpcCueAudio(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }
}

/**
 * Plays a warm acoustic MP3 notification cue for an NPC dialog bubble with optional stereo pan.
 * Never synthesizes robotic voice tones.
 */
export function playNpcDialogCueMp3(
  emotion: NpcEmotion,
  options?: { muted?: boolean; pan?: number; volume?: number },
): void {
  if (globalCueMuted || options?.muted || typeof window === 'undefined') return;
  const nowMs = performance.now();
  if (nowMs - lastPlayedAtMs < 420) return;
  lastPlayedAtMs = nowMs;

  const ctx = getAudioContext();
  if (!ctx) return;

  const key = resolveNpcCueKey(emotion);
  const pan = Math.max(-0.85, Math.min(0.85, options?.pan ?? 0));
  const vol = Math.max(0.05, Math.min(0.85, options?.volume ?? 0.34));
  const reqEpoch = playbackEpoch;

  const startBufferNow = (buf: AudioBuffer) => {
    if (
      globalCueMuted ||
      options?.muted ||
      reqEpoch !== playbackEpoch ||
      ctx.state !== 'running'
    ) {
      return;
    }
    try {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const gain = ctx.createGain();
      gain.gain.value = vol;
      src.connect(gain);
      if (typeof ctx.createStereoPanner === 'function') {
        const panner = ctx.createStereoPanner();
        panner.pan.value = pan;
        gain.connect(panner);
        panner.connect(ctx.destination);
      } else {
        gain.connect(ctx.destination);
      }
      src.start();
    } catch {
      // ignore playback race
    }
  };

  const playBuf = (buf: AudioBuffer) => {
    if (globalCueMuted || options?.muted || reqEpoch !== playbackEpoch || ctx.state === 'closed') {
      return;
    }
    if (ctx.state === 'running') {
      startBufferNow(buf);
      return;
    }
    if (ctx.state === 'suspended') {
      void ctx
        .resume()
        .then(() => {
          startBufferNow(buf);
        })
        .catch(() => {});
    }
  };

  const cached = bufferCache.get(key);
  if (cached) {
    playBuf(cached);
    return;
  }

  void loadCueBuffer(ctx, key).then((buf) => {
    if (buf && !globalCueMuted && !options?.muted && reqEpoch === playbackEpoch) playBuf(buf);
  });
}

export function preloadNpcDialogCueMp3s(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  (Object.keys(NPC_CUE_PATHS) as NpcCueKey[]).forEach((k) => {
    void loadCueBuffer(ctx, k);
  });
}
