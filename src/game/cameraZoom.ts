export const CAM_ZOOM_MIN = 0.65;
export const CAM_ZOOM_MAX = 2.1;

function clampZoom(v: number): number {
  return Math.max(CAM_ZOOM_MIN, Math.min(CAM_ZOOM_MAX, v));
}

/**
 * Normalizes WheelEvent deltaY across pixel (0), line (1), and page (2) deltaMode
 * and returns the next clamped camera zoom factor.
 */
export function applyWheelZoomDelta(
  currentZoom: number,
  deltaY: number,
  deltaMode: number,
  sensitivity = 0.0014,
): number {
  const normalized =
    deltaMode === 1 ? deltaY * 28 : deltaMode === 2 ? deltaY * 220 : deltaY;
  const clampedDelta = Math.max(-240, Math.min(240, normalized));
  return clampZoom(currentZoom + clampedDelta * sensitivity);
}

/**
 * Computes next camera zoom factor from two consecutive pinch distances (px).
 * Pinch out (dist > prevDist) zooms in (smaller camZoom); pinch in zooms out.
 */
export function applyPinchZoomScale(
  currentZoom: number,
  prevDistPx: number,
  nextDistPx: number,
): number {
  if (prevDistPx <= 8 || nextDistPx <= 8) return clampZoom(currentZoom);
  const scale = prevDistPx / nextDistPx;
  return clampZoom(currentZoom * scale);
}

const INTERACTIVE_BLOCK_SELECTOR =
  'button, a, [data-joy-zone], [data-scrollable], input, select, textarea, [role="dialog"], [role="alertdialog"]';

/**
 * Returns true if the touch/wheel target is on the 3D play viewport rather than an interactive control or modal.
 */
export function isPlayfieldZoomTarget(target: EventTarget | null): boolean {
  if (!target || typeof HTMLElement === 'undefined' || !(target instanceof HTMLElement)) {
    return false;
  }
  return !target.closest(INTERACTIVE_BLOCK_SELECTOR);
}

/**
 * Filters active TouchList down to touches that belong to the playfield (ignoring joystick/buttons).
 * This allows 2-finger pinch zoom even while a 3rd thumb holds the movement joystick.
 */
export function getPlayfieldPinchTouches(touches: TouchList): [Touch, Touch] | null {
  const eligible: Touch[] = [];
  for (let i = 0; i < touches.length; i++) {
    const t = touches[i];
    if (isPlayfieldZoomTarget(t.target)) {
      eligible.push(t);
    }
  }
  return eligible.length === 2 ? [eligible[0], eligible[1]] : null;
}
