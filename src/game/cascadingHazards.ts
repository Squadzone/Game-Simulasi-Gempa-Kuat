import type { ChallengeMode, FloorId, PuzzleFlags, RunStats } from './earthquakeEngine';
import { HOUSE_TASKS, HOUSE_WORLD, getActiveHouseObstacles, isHouseStoveFireActive } from './houseEngine';
import {
  TSUNAMI_COASTAL_BREAKER,
  TSUNAMI_MITIGATION_TASKS,
  TSUNAMI_PROTOCOL_STATIONS,
  TSUNAMI_VERTICAL_SHELTER,
  TSUNAMI_WORLD,
  getActiveTsunamiObstacles,
  isTsunamiBreakerRequired,
} from './tsunamiEngine';

export interface CameraOccluderBox2D {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/**
 * Pure 2D slab ray-vs-AABB camera clipping helper.
 * Returns normalized fraction t in [minFraction, 1] along segment (origin -> target)
 * so third-person cameras never clip behind walls, houses, or solid dividers.
 */
export function clipCameraRayToBoxes2D(
  originX: number,
  originZ: number,
  targetX: number,
  targetZ: number,
  boxes: readonly CameraOccluderBox2D[],
  minFraction = 0.28,
  pad = 0.26,
): number {
  const dx = targetX - originX;
  const dz = targetZ - originZ;
  const segLen = Math.hypot(dx, dz);
  if (segLen < 1e-4) return 1;

  let bestT = 1;
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    const minX = b.minX - pad;
    const maxX = b.maxX + pad;
    const minZ = b.minZ - pad;
    const maxZ = b.maxZ + pad;

    // Skip box if camera origin is already inside it
    if (originX > minX && originX < maxX && originZ > minZ && originZ < maxZ) {
      continue;
    }

    let tMin = 0;
    let tMax = bestT;

    if (Math.abs(dx) < 1e-6) {
      if (originX < minX || originX > maxX) continue;
    } else {
      const invDx = 1 / dx;
      let t1 = (minX - originX) * invDx;
      let t2 = (maxX - originX) * invDx;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      tMin = Math.max(tMin, t1);
      tMax = Math.min(tMax, t2);
      if (tMin > tMax) continue;
    }

    if (Math.abs(dz) < 1e-6) {
      if (originZ < minZ || originZ > maxZ) continue;
    } else {
      const invDz = 1 / dz;
      let t1 = (minZ - originZ) * invDz;
      let t2 = (maxZ - originZ) * invDz;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      tMin = Math.max(tMin, t1);
      tMax = Math.min(tMax, t2);
      if (tMin > tMax) continue;
    }

    if (tMin >= 0 && tMin < bestT) {
      bestT = tMin;
    }
  }

  return Math.max(minFraction, Math.min(1, bestT));
}

/**
 * Exponential smoothing helper (frame-rate independent damping).
 */
export function dampScalarExp(
  current: number,
  target: number,
  lambda: number,
  dt: number,
): number {
  const safeDt = Math.max(0, Math.min(0.1, dt));
  return current + (target - current) * (1 - Math.exp(-Math.max(0, lambda) * safeDt));
}

/**
 * Computes smooth asymmetric pull-in / recovery damping rates for 3P cameras passing walls & obstacles.
 * - Pull-in reacts smoothly yet fast enough to prevent wall clipping.
 * - Recovery eases gently back out to avoid rubber-banding when passing doorways or pillars.
 */
export function computeCameraPullDampRate(
  currentDist: number,
  targetDist: number,
  isTransitioningPerspective = false,
): number {
  if (isTransitioningPerspective) return 7.5;
  const delta = Math.abs(targetDist - currentDist);
  if (targetDist < currentDist) {
    // Fast-enough pull-in to avoid wall overlap, slightly cushioned on tiny steps
    return delta > 0.65 ? 11.5 : 8.5;
  }
  // Gentle eased recovery out past an obstacle
  return delta > 1.2 ? 4.8 : 6.0;
}

export interface CascadingSmokeZone {
  id: string;
  x: number;
  z: number;
  radius: number;
  floor?: FloorId;
  maxDensity: number;
}

export interface ShortCircuitZone {
  id: string;
  x: number;
  z: number;
  radius: number;
  floor?: FloorId;
}

export interface CascadingExposure {
  smokeDensity: number; // 0..1
  inSmoke: boolean;
  nearShortCircuit: boolean;
  shockRisk: number; // 0..1
  flickerMultiplier: number; // 0.15..1.0
}

/**
 * Computes deterministic localized light flicker & exposure from active smoke plumes and sparking short circuits.
 */
export function evaluateCascadingExposure(params: {
  playerX: number;
  playerZ: number;
  isCrouching: boolean;
  timeSec: number;
  smokeZones: readonly CascadingSmokeZone[];
  shortCircuits: readonly ShortCircuitZone[];
  activeFloor?: FloorId;
}): CascadingExposure {
  const { playerX, playerZ, isCrouching, timeSec, smokeZones, shortCircuits, activeFloor } = params;

  let smokeDensity = 0;
  for (let i = 0; i < smokeZones.length; i++) {
    const s = smokeZones[i];
    if (activeFloor && s.floor && s.floor !== activeFloor) continue;
    const d = Math.hypot(playerX - s.x, playerZ - s.z);
    if (d < s.radius) {
      const falloff = 1 - d / s.radius;
      const contrib = s.maxDensity * falloff * (isCrouching ? 0.35 : 1.0);
      if (contrib > smokeDensity) smokeDensity = contrib;
    }
  }

  let shockRisk = 0;
  for (let i = 0; i < shortCircuits.length; i++) {
    const sc = shortCircuits[i];
    if (activeFloor && sc.floor && sc.floor !== activeFloor) continue;
    const d = Math.hypot(playerX - sc.x, playerZ - sc.z);
    if (d < sc.radius) {
      const falloff = 1 - d / sc.radius;
      const contrib = falloff * (isCrouching ? 0.65 : 1.0);
      if (contrib > shockRisk) shockRisk = contrib;
    }
  }

  const hasAnyShort = shortCircuits.length > 0;
  let flickerMultiplier = 1.0;
  if (hasAnyShort) {
    // High-frequency irregular electrical arc flicker
    const pulseA = Math.sin(timeSec * 29.0);
    const pulseB = Math.sin(timeSec * 53.7 + 1.3);
    const dropout = pulseA > 0.72 && pulseB > 0.2 ? 0.25 : 1.0;
    flickerMultiplier = Math.max(0.2, Math.min(1.0, dropout * (0.86 + 0.14 * pulseB)));
  }

  return {
    smokeDensity: Math.max(0, Math.min(1, smokeDensity)),
    inSmoke: smokeDensity >= 0.18,
    nearShortCircuit: shockRisk >= 0.22,
    shockRisk: Math.max(0, Math.min(1, shockRisk)),
    flickerMultiplier,
  };
}

export type HazardMapPointKind = 'gas' | 'fire' | 'electric' | 'smoke' | 'debris' | 'safe';

export interface HazardMapPoint {
  id: string;
  label: string;
  kind: HazardMapPointKind;
  floorLabel: string;
  normX: number; // 0..100 SVG horizontal coordinate
  normY: number; // 0..100 SVG vertical coordinate
  cleared: boolean;
}

/**
 * Generates normalized 2D SVG map pins for the post-run Hazard Map tab in Results Modal.
 */
export function buildBuildingHazardMap(flags: PuzzleFlags, isStudent = false): HazardMapPoint[] {
  if (isStudent) {
    return [
      { id: 'sch_power', label: 'Panel Listrik', kind: 'electric', floorLabel: 'Sekolah', normX: 74, normY: 36, cleared: flags.powerF5Off },
      { id: 'sch_uks', label: 'Tas UKS', kind: 'safe', floorLabel: 'Sekolah', normX: 50, normY: 54, cleared: flags.hasGoBag },
      { id: 'sch_alarm', label: 'Bel Evakuasi', kind: 'fire', floorLabel: 'Sekolah', normX: 34, normY: 36, cleared: flags.alarmF4Pulled },
      { id: 'sch_exit', label: 'Pintu Utama', kind: 'debris', floorLabel: 'Sekolah', normX: 20, normY: 50, cleared: flags.mainDoorOpened },
      { id: 'sch_field', label: 'Titik Kumpul', kind: 'safe', floorLabel: 'Lapangan', normX: 10, normY: 50, cleared: flags.mainDoorOpened },
    ];
  }
  return [
    { id: 'f5_gas', label: 'Katup Gas Pantry', kind: 'gas', floorLabel: 'Lt. 5', normX: 18, normY: 16, cleared: flags.gasValveClosed },
    { id: 'f5_pwr', label: 'Panel Listrik Lt. 5', kind: 'electric', floorLabel: 'Lt. 5', normX: 52, normY: 16, cleared: flags.powerF5Off },
    { id: 'f5_lift', label: 'Kunci Lift Lt. 5', kind: 'debris', floorLabel: 'Lt. 5', normX: 82, normY: 16, cleared: flags.liftLockF5 },
    { id: 'f4_brk', label: 'Breaker Server', kind: 'electric', floorLabel: 'Lt. 4', normX: 26, normY: 34, cleared: flags.breakerF4Off },
    { id: 'f4_ups', label: 'UPS Korsleting', kind: 'smoke', floorLabel: 'Lt. 4', normX: 56, normY: 34, cleared: flags.upsF4Off },
    { id: 'f4_alm', label: 'Alarm Kebakaran', kind: 'fire', floorLabel: 'Lt. 4', normX: 80, normY: 34, cleared: flags.alarmF4Pulled },
    { id: 'f3_stv', label: 'Kompor & Asap', kind: 'smoke', floorLabel: 'Lt. 3', normX: 28, normY: 52, cleared: flags.stoveF3Off },
    { id: 'f3_vlv', label: 'Pipa Uap Gas', kind: 'gas', floorLabel: 'Lt. 3', normX: 56, normY: 52, cleared: flags.valveF3Closed },
    { id: 'f3_spl', label: 'Rambu Tumpahan', kind: 'debris', floorLabel: 'Lt. 3', normX: 80, normY: 52, cleared: flags.spillMarkF3 },
    { id: 'f2_fir', label: 'Api Sekat APAR', kind: 'fire', floorLabel: 'Lt. 2', normX: 28, normY: 70, cleared: flags.fireExtinguished },
    { id: 'f2_mcb', label: 'MCB Korsleting', kind: 'electric', floorLabel: 'Lt. 2', normX: 58, normY: 70, cleared: flags.mcbShutOff },
    { id: 'f2_ltc', label: 'Kunci Pintu Lt. 2', kind: 'debris', floorLabel: 'Lt. 2', normX: 82, normY: 70, cleared: flags.doorLatchF2Opened },
    { id: 'f1_wir', label: 'Kabel Lobi', kind: 'electric', floorLabel: 'Lt. 1', normX: 28, normY: 88, cleared: flags.wireBarrierF1 },
    { id: 'f1_bag', label: 'Tas Siaga', kind: 'safe', floorLabel: 'Lt. 1', normX: 56, normY: 88, cleared: flags.hasGoBag },
    { id: 'f1_ext', label: 'Pintu Darurat', kind: 'safe', floorLabel: 'Lt. 1', normX: 82, normY: 88, cleared: flags.mainDoorOpened },
  ];
}

export function buildHouseHazardMap(params: {
  magnitude: number;
  gasClosed: boolean;
  mcbTripped: boolean;
  bagPicked: boolean;
  stoveFireOut: boolean;
  completed: boolean;
}): HazardMapPoint[] {
  const { minX, maxX, minZ, maxZ } = HOUSE_WORLD.bounds;
  const toNormX = (x: number) => Math.max(8, Math.min(92, ((x - minX) / (maxX - minX)) * 84 + 8));
  const toNormY = (z: number) => Math.max(8, Math.min(92, ((z - minZ) / (maxZ - minZ)) * 84 + 8));

  const gasTask = HOUSE_TASKS.find((t) => t.id === 'gas_valve')!;
  const mcbTask = HOUSE_TASKS.find((t) => t.id === 'mcb_panel')!;
  const bagTask = HOUSE_TASKS.find((t) => t.id === 'tas_siaga')!;

  const pts: HazardMapPoint[] = [
    { id: 'h_gas', label: 'Regulator LPG', kind: 'gas', floorLabel: 'Dapur', normX: toNormX(gasTask.x), normY: toNormY(gasTask.z), cleared: params.gasClosed },
    { id: 'h_mcb', label: 'Panel MCB Listrik', kind: 'electric', floorLabel: 'Ruang Tamu', normX: toNormX(mcbTask.x), normY: toNormY(mcbTask.z), cleared: params.mcbTripped },
    { id: 'h_bag', label: 'Tas Siaga', kind: 'safe', floorLabel: 'Pintu Depan', normX: toNormX(bagTask.x), normY: toNormY(bagTask.z), cleared: params.bagPicked },
  ];
  if (isHouseStoveFireActive(params.magnitude)) {
    pts.push({
      id: 'h_fire',
      label: 'Api & Asap Kompor',
      kind: 'smoke',
      floorLabel: 'Dapur',
      normX: toNormX(4.2),
      normY: toNormY(-5.85),
      cleared: params.stoveFireOut,
    });
  }
  for (const obs of getActiveHouseObstacles(params.magnitude)) {
    pts.push({
      id: obs.id,
      label: obs.label.replace(/\s*\([^)]+\)/g, ''),
      kind: obs.kind === 'crouch' ? 'electric' : 'debris',
      floorLabel: 'Dalam Rumah',
      normX: toNormX(obs.x),
      normY: toNormY(obs.z),
      cleared: obs.clearedByMcb ? params.mcbTripped : params.completed,
    });
  }
  pts.push({
    id: 'h_yard',
    label: 'Titik Kumpul',
    kind: 'safe',
    floorLabel: 'Halaman',
    normX: toNormX(HOUSE_WORLD.assemblyCenter.x),
    normY: toNormY(HOUSE_WORLD.assemblyCenter.z),
    cleared: params.completed,
  });
  return pts;
}

export function buildTsunamiHazardMap(params: {
  magnitude: number;
  breakerCut: boolean;
  completed: boolean;
  completedProtocolIds?: readonly string[];
  completedMitigationIds?: readonly string[];
  evacuationRoute?: 'hilltop' | 'vertical_shelter';
}): HazardMapPoint[] {
  const minX = -32;
  const maxX = 32;
  const minZ = 10;
  const maxZ = TSUNAMI_WORLD.maxZ - 8;
  const toNormX = (x: number) => Math.max(8, Math.min(92, ((x - minX) / (maxX - minX)) * 84 + 8));
  // Invert Z so hilltop (higher Z) sits at top of SVG map
  const toNormY = (z: number) => Math.max(8, Math.min(92, (1 - (z - minZ) / (maxZ - minZ)) * 84 + 8));

  const breakerReq = isTsunamiBreakerRequired(params.magnitude);
  const doneProtoSet = new Set(params.completedProtocolIds ?? []);
  const doneMitSet = new Set(params.completedMitigationIds ?? []);
  const pts: HazardMapPoint[] = [];
  if (breakerReq) {
    pts.push({
      id: 'ts_breaker',
      label: 'Panel Listrik Pantai',
      kind: 'electric',
      floorLabel: 'Pantai',
      normX: toNormX(TSUNAMI_COASTAL_BREAKER.x),
      normY: toNormY(TSUNAMI_COASTAL_BREAKER.z),
      cleared: params.breakerCut,
    });
  }
  for (const st of TSUNAMI_PROTOCOL_STATIONS) {
    if (params.magnitude < st.minMagnitude) continue;
    pts.push({
      id: st.id,
      label: st.shortLabel,
      kind: st.visualType === 'gas_valve' ? 'gas' : 'safe',
      floorLabel: st.zoneLabel,
      normX: toNormX(st.x),
      normY: toNormY(st.z),
      cleared: doneProtoSet.has(st.id),
    });
  }
  for (const mt of TSUNAMI_MITIGATION_TASKS) {
    if (params.magnitude < mt.minMagnitude) continue;
    pts.push({
      id: mt.id,
      label: mt.shortLabel,
      kind: 'safe',
      floorLabel: mt.zoneLabel,
      normX: toNormX(mt.x),
      normY: toNormY(mt.z),
      cleared: doneMitSet.has(mt.id),
    });
  }
  for (const obs of getActiveTsunamiObstacles(params.magnitude)) {
    pts.push({
      id: obs.id,
      label: obs.label.replace(/\s*\([^)]+\)/g, ''),
      kind: obs.kind === 'crouch' ? 'electric' : obs.visualType === 'damaged_house_debris' ? 'smoke' : 'debris',
      floorLabel: obs.z < 45 ? 'Pantai' : obs.z < 85 ? 'Desa' : 'Lereng',
      normX: toNormX(obs.x),
      normY: toNormY(obs.z),
      cleared: obs.clearedByBreaker ? params.breakerCut || !breakerReq : params.completed,
    });
  }
  pts.push({
    id: TSUNAMI_VERTICAL_SHELTER.id,
    label: 'Gedung TES (21 m)',
    kind: 'safe',
    floorLabel: 'Vertikal',
    normX: toNormX(TSUNAMI_VERTICAL_SHELTER.centerX),
    normY: toNormY(TSUNAMI_VERTICAL_SHELTER.centerZ),
    cleared: params.completed && params.evacuationRoute === 'vertical_shelter',
  });
  pts.push({
    id: 'ts_safe',
    label: 'Bukit Aman',
    kind: 'safe',
    floorLabel: 'Puncak',
    normX: toNormX(0),
    normY: toNormY(TSUNAMI_WORLD.hillTopStartZ + 12),
    cleared: params.completed && params.evacuationRoute !== 'vertical_shelter',
  });
  return pts;
}

export function getHazardMapSummary(points: readonly HazardMapPoint[] | undefined): {
  total: number;
  cleared: number;
  missed: number;
} {
  if (!points || points.length === 0) return { total: 0, cleared: 0, missed: 0 };
  let cleared = 0;
  for (const p of points) {
    if (p.cleared) cleared += 1;
  }
  return { total: points.length, cleared, missed: points.length - cleared };
}

export function createPreviewHazardMap(challengeMode: ChallengeMode = 'normal'): HazardMapPoint[] {
  const sampleFlags: PuzzleFlags = {
    evacuationOpen: true,
    gasValveClosed: true,
    powerF5Off: true,
    liftLockF5: true,
    breakerF4Off: true,
    upsF4Off: false,
    alarmF4Pulled: true,
    stoveF3Off: true,
    valveF3Closed: true,
    spillMarkF3: true,
    hasExtinguisher: true,
    fireExtinguished: true,
    mcbShutOff: false,
    doorLatchF2Opened: true,
    doorReleased: true,
    hasGoBag: true,
    mainDoorOpened: true,
    wireBarrierF1: true,
  };
  return buildBuildingHazardMap(sampleFlags, challengeMode === 'student');
}

export function countMissedHazardsFromStats(stats: RunStats): number {
  if (stats.hazardMap && stats.hazardMap.length > 0) {
    return stats.hazardMap.filter((p) => !p.cleared).length;
  }
  return Math.max(0, stats.hazardsTotal - stats.hazardsCleared);
}
