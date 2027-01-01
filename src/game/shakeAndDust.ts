export interface LayeredCameraShake {
  offsetX: number;
  offsetY: number;
  offsetZ: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  fovDelta: number;
  /** Normalized 0..1 peak-magnitude surge intensity for subtle HUD vignette/rumble sync. */
  peakSurge: number;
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
 * - Nonlinear peak-magnitude surge with intermittent tectonic jolt bursts
 * - Quadratic impact trauma jolt + transient FOV punch
 * Strictly bounded so camera motion feels intense at peak magnitude yet stays readable and comfortable.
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
      peakSurge: 0,
    };
  }

  // Peak-magnitude surge ramps aggressively once shaking intensity and magnitude approach severe peak
  const magPeak = clamp((safeMag - 5.4) / 3.7, 0, 1);
  const intPeak = clamp((safeInt - 0.5) / 0.55, 0, 1);
  const peakSurge = clamp(
    intPeak * (0.45 + magPeak * 0.55) + Math.max(0, safeTrauma - 0.5) * 0.45,
    0,
    1,
  );
  const surgeSq = peakSurge * peakSurge;

  const magMul = 0.62 + Math.min(1, safeMag / 9.1) * 0.78 + peakSurge * 0.55;
  const tSq = safeTrauma * safeTrauma;

  // Low-frequency ground sway (S-wave body motion)
  const swayX = Math.sin(safeTime * 6.4) * 0.6 + Math.cos(safeTime * 3.7) * 0.4;
  const swayY = Math.sin(safeTime * 4.9 + 1.1) * 0.65 + Math.cos(safeTime * 8.3) * 0.35;
  const swayZ = Math.sin(safeTime * 5.3 + 0.6) * 0.55;

  // High-frequency structural shudder & impact whip
  const jitterX = Math.sin(safeTime * 43.0) * 0.55 + Math.cos(safeTime * 61.0) * 0.45;
  const jitterY = Math.cos(safeTime * 49.0) * 0.55 + Math.sin(safeTime * 67.0) * 0.45;

  // Pulsed tectonic jolt envelope during severe peak S-waves
  const joltWave = 0.5 + 0.5 * Math.sin(safeTime * 7.8 + Math.cos(safeTime * 2.9) * 1.4);
  const joltEnv = joltWave * joltWave * joltWave * joltWave;
  const joltX = Math.sin(safeTime * 29.0 + 0.4) * joltEnv * surgeSq;
  const joltY = Math.cos(safeTime * 31.0 + 1.2) * joltEnv * surgeSq;
  const joltZ = Math.sin(safeTime * 23.0 + 2.1) * joltEnv * surgeSq;

  const baseAmp = safeInt * magMul * safeHold;
  const traumaAmp = tSq * (0.65 + safeHold * 0.35);
  const surgeHold = 0.3 + safeHold * 0.7;

  const offsetX = clamp(
    swayX * baseAmp * 0.052 +
      jitterX * (baseAmp * 0.028 + traumaAmp * 0.072) +
      joltX * surgeHold * 0.095,
    -0.32,
    0.32,
  );
  const offsetY = clamp(
    swayY * baseAmp * 0.042 +
      jitterY * (baseAmp * 0.024 + traumaAmp * 0.064) +
      joltY * surgeHold * 0.075,
    -0.24,
    0.24,
  );
  const offsetZ = clamp(swayZ * baseAmp * 0.032 + joltZ * surgeHold * 0.055, -0.15, 0.15);

  const rotX = clamp(
    swayY * baseAmp * 0.015 +
      jitterY * (traumaAmp * 0.044 + surgeSq * surgeHold * 0.018) +
      joltY * surgeHold * 0.024,
    -0.095,
    0.095,
  );
  const rotY = clamp(
    swayX * baseAmp * 0.011 +
      jitterX * (traumaAmp * 0.026 + surgeSq * surgeHold * 0.012) +
      joltX * surgeHold * 0.016,
    -0.068,
    0.068,
  );
  const rotZ = clamp(
    swayX * baseAmp * 0.024 +
      jitterX * (traumaAmp * 0.056 + surgeSq * surgeHold * 0.028) +
      joltX * surgeHold * 0.036,
    -0.135,
    0.135,
  );

  // Transient FOV punch intensifies sharply during heavy peak shaking & sudden jolts
  const fovDelta = clamp(baseAmp * 1.15 + tSq * 2.4 + surgeSq * surgeHold * 1.65, 0, 5.2);

  return {
    offsetX,
    offsetY,
    offsetZ,
    rotX,
    rotY,
    rotZ,
    fovDelta,
    peakSurge,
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
