export const IDEAL_GAME_FPS = 30;
export const IDLE_STATIC_FPS = 15;

export type DeviceTier = 'software' | 'phone' | 'tablet' | 'desktop';

export interface DeviceTierInput {
  width: number;
  height: number;
  hasCoarsePointer: boolean;
  maxTouchPoints: number;
  isSoftwareGl: boolean;
}

/**
 * Classifies the runtime device into phone, tablet, desktop, or software WebGL
 * so graphics fidelity and fill-rate stay balanced across all screen classes.
 */
export function classifyDeviceTier(input: DeviceTierInput): DeviceTier {
  if (input.isSoftwareGl) return 'software';
  const w = Math.max(1, input.width);
  const h = Math.max(1, input.height);
  const shortSide = Math.min(w, h);
  const longSide = Math.max(w, h);
  const isTouchPrimary = input.hasCoarsePointer || (input.maxTouchPoints > 0 && longSide <= 1380);
  if (shortSide < 640 || w < 768) return 'phone';
  if (isTouchPrimary && longSide <= 1380) return 'tablet';
  return 'desktop';
}

export interface RenderQualityProfile {
  tier: DeviceTier;
  initialDpr: number;
  maxDpr: number;
  minDpr: number;
  antialias: boolean;
  allowShadows: boolean;
  shadowMapSize: number;
  shadowType: 'pcf';
  anisotropy: number;
  targetFps: number;
  idleFps: number;
  indoorFar: number;
  outdoorFar: number;
}

/**
 * Returns a gently tuned cross-device quality profile: keeps PBR textures, lighting,
 * and reflections crisp while trimming excess fill-rate, AA, and shadow overhead.
 */
export function getRenderQualityProfile(
  tier: DeviceTier,
  rawDevicePixelRatio = 1,
): RenderQualityProfile {
  const dpr = Number.isFinite(rawDevicePixelRatio) && rawDevicePixelRatio > 0
    ? rawDevicePixelRatio
    : 1;

  if (tier === 'software') {
    return {
      tier,
      initialDpr: 0.85,
      maxDpr: 1.0,
      minDpr: 0.85,
      antialias: false,
      allowShadows: false,
      shadowMapSize: 512,
      shadowType: 'pcf',
      anisotropy: 1,
      targetFps: IDEAL_GAME_FPS,
      idleFps: IDLE_STATIC_FPS,
      indoorFar: 88,
      outdoorFar: 330,
    };
  }

  if (tier === 'phone') {
    const capped = Math.min(dpr, 1.05);
    return {
      tier,
      initialDpr: Math.min(dpr, 1.0),
      maxDpr: capped,
      minDpr: 0.75,
      antialias: false,
      allowShadows: false,
      shadowMapSize: 512,
      shadowType: 'pcf',
      anisotropy: 1,
      targetFps: IDEAL_GAME_FPS,
      idleFps: IDLE_STATIC_FPS,
      indoorFar: 60,
      outdoorFar: 280,
    };
  }

  if (tier === 'tablet') {
    const capped = Math.min(dpr, 1.15);
    return {
      tier,
      initialDpr: Math.min(dpr, 1.1),
      maxDpr: capped,
      minDpr: 0.8,
      antialias: false,
      allowShadows: false,
      shadowMapSize: 512,
      shadowType: 'pcf',
      anisotropy: 2,
      targetFps: IDEAL_GAME_FPS,
      idleFps: IDLE_STATIC_FPS,
      indoorFar: 74,
      outdoorFar: 310,
    };
  }

  const desktopCap = Math.min(dpr, 1.25);
  return {
    tier: 'desktop',
    initialDpr: desktopCap,
    maxDpr: desktopCap,
    minDpr: 0.9,
    antialias: true,
    allowShadows: true,
    shadowMapSize: 768,
    shadowType: 'pcf',
    anisotropy: 2,
    targetFps: IDEAL_GAME_FPS,
    idleFps: IDLE_STATIC_FPS,
    indoorFar: 88,
    outdoorFar: 330,
  };
}

export interface FrameRatePacer {
  shouldRender: (nowMs: number, targetFps?: number) => boolean;
  reset: (nowMs?: number) => void;
}

/**
 * Gates requestAnimationFrame ticks cleanly to the ideal target FPS (30 FPS active,
 * 15 FPS idle/paused) with a vsync tolerance so 60/90/120Hz displays lock without judder.
 */
export function createFrameRatePacer(defaultFps = IDEAL_GAME_FPS): FrameRatePacer {
  let lastRenderMs = Number.NEGATIVE_INFINITY;
  return {
    shouldRender: (nowMs: number, targetFps = defaultFps) => {
      if (!Number.isFinite(lastRenderMs)) {
        lastRenderMs = nowMs;
        return true;
      }
      const safeFps = Math.max(1, targetFps);
      const minIntervalMs = Math.max(1, 1000 / safeFps - 2.2);
      if (nowMs - lastRenderMs >= minIntervalMs) {
        lastRenderMs = nowMs;
        return true;
      }
      return false;
    },
    reset: (nowMs = Number.NEGATIVE_INFINITY) => {
      lastRenderMs = nowMs;
    },
  };
}

export interface AnisotropyOptions {
  isMobile: boolean;
  isSoftwareGl: boolean;
  deviceMax: number;
  deviceTier?: DeviceTier;
}

/**
 * Caps anisotropic texture filtering to balance crisp angled PBR surfaces against GPU bandwidth.
 * Gently tuned to 2x on desktop/tablet and 1x on phone/software to reduce sampler load smoothly.
 */
export function computeOptimalAnisotropy(opts: AnisotropyOptions): number {
  const maxAllowed = Number.isFinite(opts.deviceMax) && opts.deviceMax >= 1
    ? Math.floor(opts.deviceMax)
    : 1;
  if (opts.isSoftwareGl || opts.deviceTier === 'software') return 1;
  if (opts.deviceTier === 'phone') return 1;
  if (opts.deviceTier === 'tablet' || opts.deviceTier === 'desktop') {
    return Math.max(1, Math.min(2, maxAllowed));
  }
  const targetCap = opts.isMobile ? 1 : 2;
  return Math.max(1, Math.min(targetCap, maxAllowed));
}

export interface ShadowRefreshOptions {
  allowShadows: boolean;
  isPlaying: boolean;
  isMoving: boolean;
}

/**
 * Returns optimal shadow map refresh interval in seconds when `renderer.shadowMap.autoUpdate = false`.
 * Cuts redundant shadow depth passes while keeping shadows responsive to player movement.
 */
export function computeShadowRefreshInterval(opts: ShadowRefreshOptions): number {
  if (!opts.allowShadows) return Number.POSITIVE_INFINITY;
  if (!opts.isPlaying) return 1.0; // Calm title orbit / paused refresh
  return opts.isMoving ? 0.14 : 0.5;
}

export interface HudEmitOptions {
  isMobile: boolean;
  isPausedOrStatic: boolean;
  isHighIntensity?: boolean;
}

/**
 * Returns optimal React HUD snapshot emission interval in seconds.
 * Reduces avoidable full-HUD React reconciliations on CPU without feeling sluggish.
 */
export function computeHudEmitInterval(opts: HudEmitOptions): number {
  if (opts.isPausedOrStatic) return 0.35;
  if (opts.isMobile) return opts.isHighIntensity ? 0.16 : 0.2;
  return opts.isHighIntensity ? 0.1 : 0.13;
}


export interface MatrixFreezableNode {
  matrixAutoUpdate: boolean;
  updateMatrix?: () => void;
  updateMatrixWorld?: (force?: boolean) => void;
  children?: MatrixFreezableNode[];
  userData?: Record<string, unknown>;
}

/**
 * Computes static world/local matrices once and disables per-frame `matrixAutoUpdate` checks
 * for nodes that are never moved at runtime. Skips nodes flagged with `userData.dynamic === true`.
 */
export function freezeStaticMatrices(node: MatrixFreezableNode): number {
  if (node.userData?.dynamic === true) return 0;
  let frozenCount = 0;
  if (typeof node.updateMatrix === 'function') {
    node.updateMatrix();
  }
  if (typeof node.updateMatrixWorld === 'function') {
    node.updateMatrixWorld(true);
  }
  if (node.matrixAutoUpdate) {
    node.matrixAutoUpdate = false;
    frozenCount += 1;
  }
  if (Array.isArray(node.children)) {
    for (const child of node.children) {
      frozenCount += freezeStaticMatrices(child);
    }
  }
  return frozenCount;
}

export interface RenderBackendStatus {
  preferredBackend: 'webgl2';
  webGpuAvailable: boolean;
  webGpuDeferredReason: string | null;
}

/**
 * Checks runtime WebGPU availability honestly while keeping production on WebGL2 until
 * custom GLSL shaders (e.g., Tsunami ocean ShaderMaterial) are migrated to TSL.
 */
export function probeWebGpuStatus(hasNavigatorGpu: boolean): RenderBackendStatus {
  return {
    preferredBackend: 'webgl2',
    webGpuAvailable: Boolean(hasNavigatorGpu),
    webGpuDeferredReason: hasNavigatorGpu ? 'custom_glsl_shader_pending_tsl' : 'webgpu_unavailable',
  };
}

export interface DisposableLike {
  dispose: () => void;
  userData?: Record<string, unknown>;
}

export interface DisposableSceneNode {
  geometry?: DisposableLike | null;
  material?: DisposableLike | readonly (DisposableLike | null | undefined)[] | null;
  traverse: (callback: (obj: DisposableSceneNode) => void) => void;
}

function isSharedCachedResource(res: DisposableLike): boolean {
  return res.userData?.__sharedCache === true;
}

/**
 * Traverses a Three.js scene graph and disposes every unique uncached BufferGeometry and Material once,
 * preventing WebGL GPU memory leaks across mode switches and restarts while preserving shared caches.
 */
export function disposeSceneResources(root: DisposableSceneNode): {
  geometries: number;
  materials: number;
} {
  const geometries = new Set<DisposableLike>();
  const materials = new Set<DisposableLike>();
  root.traverse((obj) => {
    if (
      obj.geometry &&
      typeof obj.geometry.dispose === 'function' &&
      !isSharedCachedResource(obj.geometry) &&
      !geometries.has(obj.geometry)
    ) {
      geometries.add(obj.geometry);
      obj.geometry.dispose();
    }
    const mat = obj.material;
    if (Array.isArray(mat)) {
      for (const m of mat) {
        if (
          m &&
          typeof m.dispose === 'function' &&
          !isSharedCachedResource(m) &&
          !materials.has(m)
        ) {
          materials.add(m);
          m.dispose();
        }
      }
    } else if (
      mat &&
      typeof (mat as DisposableLike).dispose === 'function' &&
      !isSharedCachedResource(mat as DisposableLike) &&
      !materials.has(mat as DisposableLike)
    ) {
      materials.add(mat as DisposableLike);
      (mat as DisposableLike).dispose();
    }
  });
  return { geometries: geometries.size, materials: materials.size };
}
