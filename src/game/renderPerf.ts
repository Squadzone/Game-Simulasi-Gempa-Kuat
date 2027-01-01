export interface AnisotropyOptions {
  isMobile: boolean;
  isSoftwareGl: boolean;
  deviceMax: number;
}

/**
 * Caps anisotropic texture filtering to balance crisp angled PBR surfaces against GPU bandwidth.
 * Desktop drops 8x -> 4x (virtually indistinguishable at game camera angles, ~50% less sample cost).
 */
export function computeOptimalAnisotropy(opts: AnisotropyOptions): number {
  const maxAllowed = Number.isFinite(opts.deviceMax) && opts.deviceMax >= 1
    ? Math.floor(opts.deviceMax)
    : 1;
  if (opts.isSoftwareGl) return 1;
  const targetCap = opts.isMobile ? 2 : 4;
  return Math.max(1, Math.min(targetCap, maxAllowed));
}

export interface ShadowRefreshOptions {
  allowShadows: boolean;
  isPlaying: boolean;
  isMoving: boolean;
}

/**
 * Returns optimal shadow map refresh interval in seconds when `renderer.shadowMap.autoUpdate = false`.
 * Cuts redundant 1024x1024 depth passes by ~80-85% while keeping shadows responsive to movement.
 */
export function computeShadowRefreshInterval(opts: ShadowRefreshOptions): number {
  if (!opts.allowShadows) return Number.POSITIVE_INFINITY;
  if (!opts.isPlaying) return 0.9; // Slow refresh for calm title orbit / paused
  return opts.isMoving ? 0.1 : 0.4;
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
