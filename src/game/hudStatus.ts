export type HudCriticalState = 'normal' | 'hp' | 'focus' | 'both';
export type HudEmergencyLevel = 'normal' | 'warning' | 'danger';

export interface HudEmergencyInput {
  health: number;
  focus: number;
  magnitude: number;
  phase: 'calm' | 'p_wave' | 's_wave' | 'aftershock' | 'evac' | string;
  timeRemaining: number | null;
  isStudentMode: boolean;
  isTsunamiMode: boolean;
  inShelter: boolean;
  isProtectingHead: boolean;
  dangerZoneLabel: string | null;
  stumbling: boolean;
  elevatorWarningActive: boolean;
  aftershockWarningActive?: boolean;
  tsunamiElevationM?: number | null;
  tsunamiSafeElevationM?: number | null;
}

export interface HudEmergencyStatus {
  isHealthCritical: boolean;
  isHealthWarning: boolean;
  isFocusCritical: boolean;
  isFocusWarning: boolean;
  isCountdownUrgent: boolean;
  criticalState: HudCriticalState;
  seismicLevel: HudEmergencyLevel;
  panelLevel: HudEmergencyLevel;
  statusBadgeLabel: string | null;
  seismoBadgeLabel: string | null;
}

/**
 * Pure emergency status classifier for HUD panels & indicators.
 * Keeps severity thresholds, accessibility text badges, and transition states
 * deterministic across Desktop, Tablet, and Mobile HUD layouts.
 */
export function resolveHudEmergencyStatus(input: HudEmergencyInput): HudEmergencyStatus {
  const isHealthCritical = !input.isStudentMode && input.health <= 25;
  const isHealthWarning = !input.isStudentMode && input.health > 25 && input.health <= 50;
  const isFocusCritical = !input.isStudentMode && !input.isTsunamiMode && input.focus < 40;
  const isFocusWarning =
    !input.isStudentMode && !input.isTsunamiMode && input.focus >= 40 && input.focus < 60;
  const isCountdownUrgent = input.timeRemaining !== null && input.timeRemaining <= 60;

  const criticalState: HudCriticalState =
    isHealthCritical && isFocusCritical
      ? 'both'
      : isHealthCritical
        ? 'hp'
        : isFocusCritical
          ? 'focus'
          : 'normal';

  const isTsunamiElevationRisk =
    input.isTsunamiMode &&
    typeof input.tsunamiElevationM === 'number' &&
    typeof input.tsunamiSafeElevationM === 'number' &&
    input.tsunamiSafeElevationM > 0 &&
    input.tsunamiElevationM < input.tsunamiSafeElevationM * 0.5 &&
    isCountdownUrgent;

  const seismicLevel: HudEmergencyLevel =
    input.magnitude >= 5.5 || input.elevatorWarningActive || isTsunamiElevationRisk
      ? 'danger'
      : input.magnitude >= 2.5 ||
          input.phase === 'p_wave' ||
          Boolean(input.aftershockWarningActive) ||
          isCountdownUrgent
        ? 'warning'
        : 'normal';

  const hasActiveDanger = Boolean(input.dangerZoneLabel) || input.stumbling;

  const panelLevel: HudEmergencyLevel =
    isHealthCritical || hasActiveDanger
      ? 'danger'
      : isFocusCritical || isHealthWarning || isFocusWarning
        ? 'warning'
        : 'normal';

  const statusBadgeLabel: string | null = isHealthCritical
    ? 'KRITIS'
    : input.dangerZoneLabel || input.stumbling
      ? 'BAHAYA'
      : isFocusCritical
        ? 'PANIK'
        : isHealthWarning
          ? 'WASPADA'
          : null;

  const seismoBadgeLabel: string | null =
    seismicLevel === 'danger'
      ? input.elevatorWarningActive
        ? 'BAHAYA'
        : 'DARURAT'
      : input.aftershockWarningActive
        ? 'SUSULAN'
        : seismicLevel === 'warning'
          ? 'SIAGA'
          : null;

  return {
    isHealthCritical,
    isHealthWarning,
    isFocusCritical,
    isFocusWarning,
    isCountdownUrgent,
    criticalState,
    seismicLevel,
    panelLevel,
    statusBadgeLabel,
    seismoBadgeLabel,
  };
}

export interface SemanticAlertPalette {
  seismoNormalStroke: string;
  seismoNormalGlow: string;
  seismoNormalCore: string;
  seismoWarnStroke: string;
  seismoWarnGlow: string;
  seismoWarnCore: string;
  seismoDangerStroke: string;
  seismoDangerGlow: string;
  seismoDangerCore: string;
  dangerBorder: string;
  dangerBannerBg: string;
  warnBorder: string;
  safeBorder: string;
  vignetteRgb: string;
  splashReady: string;
  splashPeak: string;
  splashWarn: string;
}

/**
 * Shared Okabe-Ito colorblind-safe vs standard semantic alert palette.
 * In colorblind mode, danger/warning/safe shift to vermilion (#d55e00),
 * yellow (#f0e442), and sky blue (#56b4e9) to eliminate red-green confusion.
 */
export function getSemanticAlertPalette(colorblindMode: boolean): SemanticAlertPalette {
  if (colorblindMode) {
    return {
      seismoNormalStroke: '#56b4e9',
      seismoNormalGlow: 'rgba(86, 180, 233, 0.8)',
      seismoNormalCore: '#e0f2fe',
      seismoWarnStroke: '#f0e442',
      seismoWarnGlow: 'rgba(240, 228, 66, 0.9)',
      seismoWarnCore: '#fefce8',
      seismoDangerStroke: '#d55e00',
      seismoDangerGlow: 'rgba(213, 94, 0, 0.95)',
      seismoDangerCore: '#ffedd5',
      dangerBorder: '#d55e00',
      dangerBannerBg: 'rgba(213, 94, 0, 0.95)',
      warnBorder: '#f0e442',
      safeBorder: '#56b4e9',
      vignetteRgb: '213,94,0',
      splashReady: '#56b4e9',
      splashPeak: '#d55e00',
      splashWarn: '#f0e442',
    };
  }
  return {
    seismoNormalStroke: '#38a3ff',
    seismoNormalGlow: 'rgba(0, 114, 206, 0.7)',
    seismoNormalCore: '#9ad0ff',
    seismoWarnStroke: '#F5A623',
    seismoWarnGlow: 'rgba(245, 166, 35, 0.85)',
    seismoWarnCore: '#ffe5ad',
    seismoDangerStroke: '#ff4b40',
    seismoDangerGlow: 'rgba(217, 45, 32, 0.95)',
    seismoDangerCore: '#ffdad6',
    dangerBorder: '#ef4444',
    dangerBannerBg: 'rgba(217, 45, 32, 0.95)',
    warnBorder: '#f59e0b',
    safeBorder: '#10b981',
    vignetteRgb: '217,45,32',
    splashReady: '#22d37b',
    splashPeak: '#ff5a36',
    splashWarn: '#F5A623',
  };
}

export type HudResponsiveTier =
  | 'compact-phone'
  | 'phone'
  | 'compact-landscape'
  | 'tablet'
  | 'desktop';

export interface HudResponsiveLayout {
  tier: HudResponsiveTier;
  isTabletTouch: boolean;
  isCompactLandscape: boolean;
  showSeismoBadgeOnTouch: boolean;
  showStatusBadgeOnTouch: boolean;
  utilityBtnSizeClass: string;
}

/**
 * Pure responsive HUD classifier across compact phones (320-375px), standard phones (380-679px),
 * compact landscape phones (height <= 500px), touch tablets (>= 680px), and desktop viewports.
 */
export function resolveHudResponsiveLayout(params: {
  width: number;
  height: number;
  isTouchDevice: boolean;
}): HudResponsiveLayout {
  const w = Math.max(320, Math.round(params.width || 1280));
  const h = Math.max(320, Math.round(params.height || 800));
  const isCompactLandscape = params.isTouchDevice && w > h && h <= 500;
  const isTabletTouch = params.isTouchDevice && !isCompactLandscape && w >= 680;

  let tier: HudResponsiveTier = 'desktop';
  if (params.isTouchDevice) {
    if (isCompactLandscape) tier = 'compact-landscape';
    else if (isTabletTouch) tier = 'tablet';
    else if (w <= 380 || h <= 700) tier = 'compact-phone';
    else tier = 'phone';
  }

  return {
    tier,
    isTabletTouch,
    isCompactLandscape,
    showSeismoBadgeOnTouch: isTabletTouch || (w >= 360 && !isCompactLandscape),
    showStatusBadgeOnTouch: isTabletTouch || (w >= 380 && !isCompactLandscape),
    utilityBtnSizeClass: isTabletTouch ? 'w-8 h-8' : 'w-6 h-6 sm:w-7 sm:h-7',
  };
}


