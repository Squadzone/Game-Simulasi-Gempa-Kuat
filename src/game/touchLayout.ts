export type TouchViewportProfile =
  | 'compact-portrait'
  | 'standard-portrait'
  | 'compact-landscape'
  | 'tablet';

export interface TouchControlsMetrics {
  profile: TouchViewportProfile;
  isPortraitTouch: boolean;
  isCompactPortrait: boolean;
  isCompactLandscape: boolean;
  joystickSizePx: number;
  joystickInnerPx: number;
  joystickKnobPx: number;
  joystickMaxRadiusPx: number;
  actionButtonSizePx: number;
  actionClusterMaxWidthPx: number;
  buttonMinHeightPx: number;
  deckBottomOffsetPx: number;
  deckSidePaddingPx: number;
  statusBottomOffsetPx: number;
  obstacleCueBottomPx: number;
}

export interface JoystickVectorResult {
  knobX: number;
  knobY: number;
  moveX: number;
  moveY: number;
  magnitude: number;
}

/**
 * Computes ergonomic thumb-zone dimensions for virtual joystick and compact icon-only action controls.
 * Guarantees >= 44px touch targets in portrait mode and zero horizontal collision
 * down to 320px-wide small smartphones.
 */
export function resolveTouchControlsMetrics(
  viewportWidth: number,
  viewportHeight: number,
): TouchControlsMetrics {
  const w = Math.max(320, Math.round(viewportWidth || 390));
  const h = Math.max(320, Math.round(viewportHeight || 844));
  const isCompactLandscape = w > h && h <= 500;
  const isPortrait = h >= w;

  if (isCompactLandscape) {
    return {
      profile: 'compact-landscape',
      isPortraitTouch: false,
      isCompactPortrait: false,
      isCompactLandscape: true,
      joystickSizePx: 80,
      joystickInnerPx: 50,
      joystickKnobPx: 36,
      joystickMaxRadiusPx: 28,
      actionButtonSizePx: 44,
      actionClusterMaxWidthPx: 108,
      buttonMinHeightPx: 44,
      deckBottomOffsetPx: 10,
      deckSidePaddingPx: 12,
      statusBottomOffsetPx: 10,
      obstacleCueBottomPx: 92,
    };
  }

  if (isPortrait && (w <= 380 || h <= 700)) {
    const joystickSizePx = w <= 345 ? 86 : 92;
    const deckSidePaddingPx = w <= 345 ? 10 : 12;
    const deckBottomOffsetPx = 12;
    const actionButtonSizePx = w <= 345 ? 46 : 48;
    const actionClusterMaxWidthPx = actionButtonSizePx * 2 + 12;
    return {
      profile: 'compact-portrait',
      isPortraitTouch: true,
      isCompactPortrait: true,
      isCompactLandscape: false,
      joystickSizePx,
      joystickInnerPx: w <= 345 ? 56 : 60,
      joystickKnobPx: w <= 345 ? 38 : 42,
      joystickMaxRadiusPx: w <= 345 ? 30 : 32,
      actionButtonSizePx,
      actionClusterMaxWidthPx,
      buttonMinHeightPx: actionButtonSizePx,
      deckBottomOffsetPx,
      deckSidePaddingPx,
      statusBottomOffsetPx: deckBottomOffsetPx + joystickSizePx + 10,
      obstacleCueBottomPx: deckBottomOffsetPx + actionButtonSizePx * 2 + 18,
    };
  }

  if (isPortrait && w < 768) {
    const joystickSizePx = 102;
    const deckBottomOffsetPx = 14;
    const deckSidePaddingPx = 14;
    const actionButtonSizePx = 52;
    return {
      profile: 'standard-portrait',
      isPortraitTouch: true,
      isCompactPortrait: false,
      isCompactLandscape: false,
      joystickSizePx,
      joystickInnerPx: 66,
      joystickKnobPx: 46,
      joystickMaxRadiusPx: 36,
      actionButtonSizePx,
      actionClusterMaxWidthPx: actionButtonSizePx * 2 + 14,
      buttonMinHeightPx: actionButtonSizePx,
      deckBottomOffsetPx,
      deckSidePaddingPx,
      statusBottomOffsetPx: deckBottomOffsetPx + joystickSizePx + 12,
      obstacleCueBottomPx: deckBottomOffsetPx + actionButtonSizePx * 2 + 20,
    };
  }

  const joystickSizePx = 108;
  const deckBottomOffsetPx = 18;
  const actionButtonSizePx = 56;
  return {
    profile: 'tablet',
    isPortraitTouch: isPortrait,
    isCompactPortrait: false,
    isCompactLandscape: false,
    joystickSizePx,
    joystickInnerPx: 72,
    joystickKnobPx: 48,
    joystickMaxRadiusPx: 38,
    actionButtonSizePx,
    actionClusterMaxWidthPx: actionButtonSizePx * 2 + 16,
    buttonMinHeightPx: actionButtonSizePx,
    deckBottomOffsetPx,
    deckSidePaddingPx: 18,
    statusBottomOffsetPx: deckBottomOffsetPx + joystickSizePx + 14,
    obstacleCueBottomPx: deckBottomOffsetPx + actionButtonSizePx * 2 + 24,
  };
}

/**
 * Computes clamped virtual joystick knob offset and radial deadzone-rescaled movement vector.
 */
export function computeJoystickVector(
  dx: number,
  dy: number,
  maxRadius: number,
  deadzoneRatio = 0.1,
): JoystickVectorResult {
  const safeMaxR = Math.max(1, maxRadius);
  const dist = Math.hypot(dx, dy);
  let knobX = dx;
  let knobY = dy;
  if (dist > safeMaxR) {
    knobX = (dx / dist) * safeMaxR;
    knobY = (dy / dist) * safeMaxR;
  }

  const clampedDist = Math.min(dist, safeMaxR);
  const normalized = clampedDist / safeMaxR;
  const dz = Math.max(0, Math.min(0.45, deadzoneRatio));

  if (normalized <= dz || clampedDist === 0) {
    return {
      knobX,
      knobY,
      moveX: 0,
      moveY: 0,
      magnitude: 0,
    };
  }

  const scaled = Math.min(1, (normalized - dz) / (1 - dz));
  const dirX = knobX / clampedDist;
  const dirY = knobY / clampedDist;

  return {
    knobX,
    knobY,
    moveX: dirX * scaled,
    moveY: -dirY * scaled,
    magnitude: scaled,
  };
}
