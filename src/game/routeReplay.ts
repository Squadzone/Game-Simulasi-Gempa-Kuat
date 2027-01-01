import { HOUSE_WORLD } from './houseEngine';
import { TSUNAMI_WORLD } from './tsunamiEngine';
import type { FloorId, RunStats } from './earthquakeEngine';

export type RouteReplayMode = 'building' | 'student' | 'house' | 'tsunami';
export type RoutePointKind =
  | 'start'
  | 'move'
  | 'shelter'
  | 'crawl'
  | 'valve'
  | 'calm'
  | 'detour'
  | 'mistake'
  | 'finish';
export type RouteMistakeKind =
  | 'damage'
  | 'exposure'
  | 'obstacle'
  | 'hazard'
  | 'aftershock';

export interface RoutePoint {
  t: number;
  normX: number; // 0..100 SVG horizontal coordinate
  normY: number; // 0..100 SVG vertical coordinate
  floor?: FloorId;
  kind?: RoutePointKind;
  label?: string;
}

export interface RouteMistake {
  id: string;
  t: number;
  normX: number;
  normY: number;
  floorLabel: string;
  kind: RouteMistakeKind;
  title: string;
  tip: string;
  severity: 'high' | 'medium';
}

export interface RouteDetourSummary {
  id: string;
  label: string;
  normX: number;
  normY: number;
  detourNormX: number;
  detourNormY: number;
  floorLabel: string;
  triggered: boolean;
  bypassedCleanly: boolean;
  kind?: 'block' | 'crawl_gypsum' | 'steam_pipe';
  valveCleared?: boolean;
}

export interface RouteReplayData {
  mode: RouteReplayMode;
  durationSec: number;
  points: RoutePoint[];
  mistakes: RouteMistake[];
  detours: RouteDetourSummary[];
}

export interface PrimaryMistakeHighlight {
  id: string;
  t: number;
  normX: number;
  normY: number;
  floorLabel: string;
  title: string;
  tip: string;
  severity: 'high' | 'medium';
  source: 'recorded' | 'checklist' | 'hazard';
}

export interface BreadcrumbDot {
  index: number;
  t: number;
  normX: number;
  normY: number;
  kind: RoutePointKind;
  label?: string;
  floor?: FloorId;
  isSpecial: boolean;
}

export interface TrailDirectionArrow {
  id: string;
  t: number;
  normX: number;
  normY: number;
  angleDeg: number;
}

export const MAX_ROUTE_POINTS = 140;
export const MAX_ROUTE_MISTAKES = 24;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

const BUILDING_FLOOR_CENTER_Y: Record<FloorId, number> = {
  floor5: 15,
  floor4: 33,
  floor3: 51,
  floor2: 69,
  floor1: 87,
};

/**
 * Projects a 3D world position onto the exact 0..100 SVG coordinate space used by
 * HUD / RouteReplayMap across all 4 simulation modes.
 */
export function projectWorldToMapNorm(
  mode: RouteReplayMode,
  x: number,
  z: number,
  floor?: FloorId,
): { normX: number; normY: number } {
  const safeX = Number.isFinite(x) ? x : 0;
  const safeZ = Number.isFinite(z) ? z : 0;

  if (mode === 'house') {
    const { minX, maxX, minZ, maxZ } = HOUSE_WORLD.bounds;
    return {
      normX: round1(clamp(((safeX - minX) / (maxX - minX)) * 84 + 8, 8, 92)),
      normY: round1(clamp(((safeZ - minZ) / (maxZ - minZ)) * 84 + 8, 8, 92)),
    };
  }

  if (mode === 'tsunami') {
    const minX = -32;
    const maxX = 32;
    const minZ = 10;
    const maxZ = TSUNAMI_WORLD.maxZ - 8;
    return {
      normX: round1(clamp(((safeX - minX) / (maxX - minX)) * 84 + 8, 8, 92)),
      // Invert Z so Bukit Aman (higher Z) stays at the top of the map
      normY: round1(clamp((1 - (safeZ - minZ) / (maxZ - minZ)) * 84 + 8, 8, 92)),
    };
  }

  if (mode === 'student') {
    // Courtyard sits on left [6..23], school classrooms/corridor sit on right [27..91]
    const normX =
      safeX < -5.4
        ? clamp(23 - ((-5.4 - safeX) / 10.5) * 16, 7, 23)
        : clamp(27 + ((safeX + 5.4) / 28.0) * 64, 27, 91);
    const normY = clamp(50 + (safeZ / 10.2) * 27, 22, 78);
    return { normX: round1(normX), normY: round1(normY) };
  }

  // Gedung 5 Lt. — stacked horizontal floor bands matching buildBuildingHazardMap
  const fl: FloorId = floor ?? 'floor5';
  const bandCenter = BUILDING_FLOOR_CENTER_Y[fl] ?? 15;
  const normX = clamp(((safeX + 11.2) / 16.9) * 82 + 9, 9, 91);
  const zOffset = clamp((safeZ - 1.0) / 14.5, -0.5, 0.5) * 9.5;
  const normY = clamp(bandCenter + zOffset, bandCenter - 5.5, bandCenter + 5.5);
  return { normX: round1(normX), normY: round1(normY) };
}

function isSpecialRouteKind(kind: RoutePointKind): boolean {
  return (
    kind === 'start' ||
    kind === 'finish' ||
    kind === 'shelter' ||
    kind === 'valve' ||
    kind === 'calm' ||
    kind === 'detour' ||
    kind === 'mistake'
  );
}

/**
 * Downsampled route breadcrumb recorder designed to stay tiny in memory & SVG DOM
 * for smooth performance on mid-range mobile devices.
 */
export function recordRoutePoint(
  points: RoutePoint[],
  next: RoutePoint,
  minDeltaNorm = 2.6,
  maxPoints = MAX_ROUTE_POINTS,
): RoutePoint[] {
  const safeKind: RoutePointKind = next.kind ?? 'move';
  const safeNext: RoutePoint = {
    t: round1(Math.max(0, next.t)),
    normX: round1(clamp(next.normX, 4, 96)),
    normY: round1(clamp(next.normY, 4, 96)),
    floor: next.floor,
    kind: safeKind,
    label: next.label,
  };

  if (points.length === 0) {
    return [safeNext];
  }

  const last = points[points.length - 1];
  const isSpecial =
    safeKind === 'start' ||
    safeKind === 'finish' ||
    safeKind === 'valve' ||
    safeKind === 'calm' ||
    safeKind === 'detour' ||
    safeKind === 'mistake' ||
    (safeKind === 'shelter' && last.kind !== 'shelter') ||
    (safeKind === 'crawl' && last.kind !== 'crawl');
  const floorChanged = safeNext.floor !== undefined && safeNext.floor !== last.floor;
  const dist = Math.hypot(safeNext.normX - last.normX, safeNext.normY - last.normY);

  if (!isSpecial && !floorChanged && dist < minDeltaNorm) {
    return points;
  }

  if (points.length >= maxPoints) {
    // Keep start point and thin older intermediate move points evenly to stay bounded
    if (safeKind === 'finish') {
      return [...points.slice(0, maxPoints - 1), safeNext];
    }
    const thinned: RoutePoint[] = [points[0]];
    for (let i = 1; i < points.length; i++) {
      const p = points[i];
      if (isSpecialRouteKind(p.kind ?? 'move') || p.kind === 'crawl' || i % 2 === 1) {
        thinned.push(p);
      }
    }
    if (thinned[thinned.length - 1] !== last) {
      thinned.push(last);
    }
    thinned.push(safeNext);
    if (thinned.length <= maxPoints) {
      return thinned;
    }
    return [thinned[0], ...thinned.slice(-(maxPoints - 1))];
  }

  return [...points, safeNext];
}

/**
 * Produces evenly spaced breadcrumb markers along the exact route while prioritizing
 * special action points (shelter, crawl, valve, calm, detour, mistake).
 */
export function buildBreadcrumbTrail(
  points: RoutePoint[],
  maxDots = 36,
  minSpacingNorm = 5.4,
): BreadcrumbDot[] {
  if (points.length <= 2) return [];
  const out: BreadcrumbDot[] = [];
  let lastX = points[0].normX;
  let lastY = points[0].normY;

  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i];
    const kind: RoutePointKind = p.kind ?? 'move';
    const special =
      kind === 'shelter' ||
      kind === 'crawl' ||
      kind === 'valve' ||
      kind === 'calm' ||
      kind === 'detour' ||
      kind === 'mistake';
    const dist = Math.hypot(p.normX - lastX, p.normY - lastY);

    if (special || dist >= minSpacingNorm) {
      out.push({
        index: i,
        t: p.t,
        normX: p.normX,
        normY: p.normY,
        kind,
        label: p.label,
        floor: p.floor,
        isSpecial: special,
      });
      lastX = p.normX;
      lastY = p.normY;
      if (out.length >= maxDots) break;
    }
  }

  return out;
}

/**
 * Generates lightweight directional chevrons placed along long path segments
 * so users can immediately read the evacuation flow direction on the summary map.
 */
export function buildTrailDirectionArrows(
  points: RoutePoint[],
  stepNorm = 17,
  maxArrows = 8,
): TrailDirectionArrow[] {
  if (points.length < 2) return [];
  const arrows: TrailDirectionArrow[] = [];
  let accum = stepNorm * 0.6;

  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const dx = b.normX - a.normX;
    const dy = b.normY - a.normY;
    const segLen = Math.hypot(dx, dy);
    if (segLen < 0.8) continue;

    // Skip abrupt cross-floor jumps on stacked building diagrams
    if (a.floor && b.floor && a.floor !== b.floor) {
      continue;
    }

    accum += segLen;
    if (accum >= stepNorm) {
      accum = 0;
      const midX = round1((a.normX + b.normX) * 0.5);
      const midY = round1((a.normY + b.normY) * 0.5);
      const angleDeg = round1((Math.atan2(dy, dx) * 180) / Math.PI);
      arrows.push({
        id: `arr_${i}`,
        t: round1((a.t + b.t) * 0.5),
        normX: midX,
        normY: midY,
        angleDeg,
      });
      if (arrows.length >= maxArrows) break;
    }
  }

  return arrows;
}

/**
 * Records a timestamped mistake marker with cooldown deduplication so repeated frame hits
 * never clutter the replay map.
 */
export function recordRouteMistake(
  mistakes: RouteMistake[],
  next: RouteMistake,
  dedupeWindowSec = 4.5,
  maxMistakes = MAX_ROUTE_MISTAKES,
): RouteMistake[] {
  if (mistakes.length >= maxMistakes) return mistakes;

  const isDuplicate = mistakes.some(
    (m) =>
      m.kind === next.kind &&
      Math.abs(m.t - next.t) < dedupeWindowSec &&
      Math.hypot(m.normX - next.normX, m.normY - next.normY) < 12,
  );
  if (isDuplicate) return mistakes;

  return [
    ...mistakes,
    {
      ...next,
      t: round1(Math.max(0, next.t)),
      normX: round1(clamp(next.normX, 6, 94)),
      normY: round1(clamp(next.normY, 6, 94)),
    },
  ];
}

/**
 * Records a mistake marker and mirrors non-duplicate hits onto the route point trail
 * so mistake breadcrumb dots pulse directly along the player's evacuation path.
 */
export function recordRouteMistakeWithTrail(
  mistakes: RouteMistake[],
  points: RoutePoint[],
  next: RouteMistake,
  floor?: FloorId,
  dedupeWindowSec = 4.5,
): { mistakes: RouteMistake[]; points: RoutePoint[] } {
  const updatedMistakes = recordRouteMistake(mistakes, next, dedupeWindowSec);
  if (updatedMistakes.length === mistakes.length) {
    return { mistakes: updatedMistakes, points };
  }
  const latest = updatedMistakes[updatedMistakes.length - 1];
  const updatedPoints = recordRoutePoint(points, {
    t: latest.t,
    normX: latest.normX,
    normY: latest.normY,
    floor,
    kind: 'mistake',
    label: latest.title,
  });
  return { mistakes: updatedMistakes, points: updatedPoints };
}

/**
 * Linearly interpolates the player's normalized map position at any playback timestamp `t`.
 */
export function sampleReplayAtTime(
  points: RoutePoint[],
  t: number,
): { normX: number; normY: number; index: number; floor?: FloorId } | null {
  if (points.length === 0) return null;
  if (points.length === 1 || t <= points[0].t) {
    return {
      normX: points[0].normX,
      normY: points[0].normY,
      index: 0,
      floor: points[0].floor,
    };
  }
  const lastIdx = points.length - 1;
  if (t >= points[lastIdx].t) {
    return {
      normX: points[lastIdx].normX,
      normY: points[lastIdx].normY,
      index: lastIdx,
      floor: points[lastIdx].floor,
    };
  }
  for (let i = 0; i < lastIdx; i++) {
    const a = points[i];
    const b = points[i + 1];
    if (t >= a.t && t <= b.t) {
      const span = b.t - a.t;
      const frac = span > 1e-4 ? (t - a.t) / span : 1;
      return {
        normX: a.normX + (b.normX - a.normX) * frac,
        normY: a.normY + (b.normY - a.normY) * frac,
        index: i,
        floor: frac < 0.5 ? a.floor : b.floor,
      };
    }
  }
  return {
    normX: points[lastIdx].normX,
    normY: points[lastIdx].normY,
    index: lastIdx,
    floor: points[lastIdx].floor,
  };
}

/**
 * Produces up to 4 prioritized, clear Indonesian coaching highlights for the results screen,
 * combining recorded route mistakes with critical missed checklist items and hazards.
 */
export function buildPrimaryMistakeHighlights(
  stats: RunStats,
  replay?: RouteReplayData | null,
): PrimaryMistakeHighlight[] {
  const out: PrimaryMistakeHighlight[] = [];
  const duration = Math.max(1, replay?.durationSec ?? stats.survivedTime ?? 1);

  if (replay && replay.mistakes.length > 0) {
    const sorted = [...replay.mistakes].sort((a, b) => {
      if (a.severity !== b.severity) return a.severity === 'high' ? -1 : 1;
      return a.t - b.t;
    });
    for (const m of sorted) {
      if (out.length >= 4) break;
      out.push({
        id: m.id,
        t: m.t,
        normX: m.normX,
        normY: m.normY,
        floorLabel: m.floorLabel,
        title: m.title,
        tip: m.tip,
        severity: m.severity,
        source: 'recorded',
      });
    }
  }

  // Supplement with critical checklist misses if fewer than 4 highlights were recorded
  const fallbackCoord = replay?.points[Math.floor(replay.points.length * 0.4)] ?? {
    normX: 50,
    normY: 50,
  };

  if (out.length < 4 && !stats.checklist.dropCoverHold) {
    out.push({
      id: 'chk_dch',
      t: round1(Math.min(duration, 12)),
      normX: fallbackCoord.normX,
      normY: fallbackCoord.normY,
      floorLabel: 'Puncak Gempa',
      title: 'Belum berlindung penuh saat gempa',
      tip: 'Merunduk di bawah meja kokoh dan lindungi kepala sampai guncangan reda.',
      severity: 'high',
      source: 'checklist',
    });
  }

  if (out.length < 4 && !stats.checklist.protectedDuringAftershock) {
    out.push({
      id: 'chk_aftershock',
      t: round1(Math.min(duration, duration * 0.7)),
      normX: fallbackCoord.normX,
      normY: fallbackCoord.normY,
      floorLabel: 'Susulan',
      title: 'Kurang siap saat gempa susulan',
      tip: 'Segera merunduk dan lindungi kepala begitu getaran susulan dimulai.',
      severity: 'medium',
      source: 'checklist',
    });
  }

  const missedHazards = (stats.hazardMap ?? []).filter((h) => !h.cleared && h.kind !== 'safe');
  for (const h of missedHazards) {
    if (out.length >= 4) break;
    out.push({
      id: `hz_${h.id}`,
      t: round1(duration * 0.5),
      normX: h.normX,
      normY: h.normY,
      floorLabel: h.floorLabel,
      title: `${h.label} terlewat`,
      tip:
        h.kind === 'gas'
          ? 'Tutup katup gas sebelum meninggalkan ruangan agar tidak memicu kebakaran.'
          : h.kind === 'electric'
            ? 'Matikan panel listrik/MCB untuk mencegah korsleting dan sengatan.'
            : h.kind === 'fire'
              ? 'Gunakan APAR atau picu alarm sebelum keluar dari area berisiko.'
              : 'Waspadai puing atau asap di jalur utama dan ikuti panah jalur alternatif.',
      severity: h.kind === 'gas' || h.kind === 'electric' ? 'high' : 'medium',
      source: 'hazard',
    });
  }

  return out;
}

export function formatReplayClock(sec: number): string {
  const s = Math.max(0, Math.floor(Number.isFinite(sec) ? sec : 0));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem.toString().padStart(2, '0')}`;
}
