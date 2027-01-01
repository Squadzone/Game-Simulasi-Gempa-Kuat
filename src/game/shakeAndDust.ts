export interface LayeredCameraShake {
  offsetX: number;
  offsetY: number;
  offsetZ: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  fovDelta: number;
}

export interface DebrisDustProfile {
  ambientOpacity: number;
  ambientSize: number;
  fallSpeed: number;
  turbulence: number;
  plumeBurstCount: number;
}

/**
 * Pure helper generating realistic multi-band earthquake camera shake:
 * - Slow tectonic S-wave lateral sway & vertical heave
 * - Mid/high-frequency structural jitter scaled by magnitude
 * - Quadratic impact trauma jolt + micro FOV punch
 * Strictly bounded so camera motion stays intense yet readable and comfortable.
 */
export function computeLayeredCameraShake(
  timeSec: number,
  intensity: number,
  trauma: number,
  magnitude: number,
  holdDamp = 1,
): LayeredCameraShake {
  const safeTime = Number.isFinite(timeSec) ? timeSec : 0;
  const safeInt = Math.max(0, Math.min(1.5, Number.isFinite(intensity) ? intensity : 0));
  const safeTrauma = Math.max(0, Math.min(1, Number.isFinite(trauma) ? trauma : 0));
  const safeMag = Math.max(0, Number.isFinite(magnitude) ? magnitude : 0);
  const safeHold = Math.max(0.15, Math.min(1, Number.isFinite(holdDamp) ? holdDamp : 1));

  if (safeInt < 0.005 && safeTrauma < 0.005) {
    return {
      offsetX: 0,
      offsetY: 0,
      offsetZ: 0,
      rotX: 0,
      rotY: 0,
      rotZ: 0,
      fovDelta: 0,
    };
  }

  const magMul = 0.62 + Math.min(1, safeMag / 9.1) * 0.65;
  const tSq = safeTrauma * safeTrauma;

  // Low-frequency ground sway (S-wave body motion)
  const swayX = Math.sin(safeTime * 6.4) * 0.6 + Math.cos(safeTime * 3.7) * 0.4;
  const swayY = Math.sin(safeTime * 4.9 + 1.1) * 0.65 + Math.cos(safeTime * 8.3) * 0.35;
  const swayZ = Math.sin(safeTime * 5.3 + 0.6) * 0.55;

  // High-frequency structural shudder & impact whip
  const jitterX = Math.sin(safeTime * 43.0) * 0.55 + Math.cos(safeTime * 61.0) * 0.45;
  const jitterY = Math.cos(safeTime * 49.0) * 0.55 + Math.sin(safeTime * 67.0) * 0.45;

  const baseAmp = safeInt * magMul * safeHold;
  const traumaAmp = tSq * (0.65 + safeHold * 0.35);

  const offsetX = clamp(swayX * baseAmp * 0.045 + jitterX * (baseAmp * 0.02 + traumaAmp * 0.06), -0.18, 0.18);
  const offsetY = clamp(swayY * baseAmp * 0.036 + jitterY * (baseAmp * 0.018 + traumaAmp * 0.052), -0.14, 0.14);
  const offsetZ = clamp(swayZ * baseAmp * 0.024, -0.09, 0.09);

  const rotX = clamp(swayY * baseAmp * 0.011 + jitterY * traumaAmp * 0.038, -0.065, 0.065);
  const rotY = clamp(swayX * baseAmp * 0.008 + jitterX * traumaAmp * 0.022, -0.045, 0.045);
  const rotZ = clamp(swayX * baseAmp * 0.018 + jitterX * traumaAmp * 0.048, -0.085, 0.085);

  // Subtle transient FOV punch during sharp impacts / heavy peak shaking
  const fovDelta = clamp(baseAmp * 0.85 + tSq * 2.1, 0, 3.0);

  return {
    offsetX,
    offsetY,
    offsetZ,
    rotX,
    rotY,
    rotZ,
    fovDelta,
  };
}

/**
 * Pure helper mapping earthquake intensity & magnitude to falling debris dust haze,
 * particle billowing size, fall speed, wind turbulence, and impact burst size.
 */
export function computeDebrisDustProfile(
  intensity: number,
  magnitude: number,
): DebrisDustProfile {
  const safeInt = Math.max(0, Math.min(1.5, Number.isFinite(intensity) ? intensity : 0));
  const safeMag = Math.max(0, Number.isFinite(magnitude) ? magnitude : 0);
  const magNorm = Math.min(1, safeMag / 9.1);
  const eff = safeInt * (0.65 + magNorm * 0.55);

  return {
    ambientOpacity: clamp(0.085 + eff * 0.52, 0.085, 0.72),
    ambientSize: clamp(0.056 + eff * 0.056, 0.056, 0.125),
    fallSpeed: clamp(0.1 + eff * 1.95, 0.1, 2.8),
    turbulence: clamp(0.22 + eff * 2.35, 0.22, 3.4),
    plumeBurstCount: Math.max(4, Math.min(18, Math.round(5 + eff * 10))),
  };
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}
