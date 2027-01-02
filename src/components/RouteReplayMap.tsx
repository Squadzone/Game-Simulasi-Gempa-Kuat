import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  MapPin,
  Pause,
  Play,
  RotateCcw,
  Route,
  ShieldAlert,
} from 'lucide-react';
import type { RunStats } from '../game/earthquakeEngine';
import type { HazardMapPoint } from '../game/cascadingHazards';
import {
  buildBreadcrumbTrail,
  buildPrimaryMistakeHighlights,
  buildTrailDirectionArrows,
  formatReplayClock,
  sampleReplayAtTime,
  type BreadcrumbDot,
  type PrimaryMistakeHighlight,
  type RouteReplayData,
} from '../game/routeReplay';

interface RouteReplayMapProps {
  stats: RunStats;
  hazardPoints: HazardMapPoint[];
  hazardSummary: { total: number; cleared: number; missed: number };
  selectedHazardId: string | null;
  onSelectHazardId: (id: string) => void;
  colorblindMode: boolean;
  isTsunami: boolean;
  isHouse: boolean;
  isStudent: boolean;
}

function buildPolyline(pts: Array<{ normX: number; normY: number }>): string {
  return pts.map((p) => `${p.normX.toFixed(1)},${p.normY.toFixed(1)}`).join(' ');
}

export function RouteReplayMap({
  stats,
  hazardPoints,
  hazardSummary,
  selectedHazardId,
  onSelectHazardId,
  colorblindMode,
  isTsunami,
  isHouse,
  isStudent,
}: RouteReplayMapProps) {
  const replay: RouteReplayData | undefined = stats.routeReplay;
  const routePoints = replay?.points ?? [];
  const detours = replay?.detours ?? [];
  const hasRoute = routePoints.length >= 2;
  const durationSec = Math.max(
    1,
    replay?.durationSec ??
      (routePoints.length > 0 ? routePoints[routePoints.length - 1].t : stats.survivedTime || 1),
  );

  const [viewMode, setViewMode] = useState<'replay' | 'hazards'>(hasRoute ? 'replay' : 'hazards');
  const [playTime, setPlayTime] = useState<number>(durationSec);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [selectedMistakeId, setSelectedMistakeId] = useState<string | null>(null);
  const [selectedBreadcrumb, setSelectedBreadcrumb] = useState<BreadcrumbDot | null>(null);
  const lastFrameRef = useRef<number | null>(null);
  const playTimeRef = useRef<number>(durationSec);

  const highlights = useMemo<PrimaryMistakeHighlight[]>(
    () => buildPrimaryMistakeHighlights(stats, replay),
    [stats, replay],
  );

  const activeMistake = useMemo(
    () => highlights.find((m) => m.id === selectedMistakeId) ?? highlights[0] ?? null,
    [highlights, selectedMistakeId],
  );

  useEffect(() => {
    setViewMode(hasRoute ? 'replay' : 'hazards');
    setSelectedMistakeId(null);
    setSelectedBreadcrumb(null);
    playTimeRef.current = durationSec;
    setPlayTime(durationSec);
    setIsPlaying(false);
    lastFrameRef.current = null;
  }, [durationSec, replay, hasRoute]);

  useEffect(() => {
    playTimeRef.current = playTime;
  }, [playTime]);

  // Lightweight playback loop — runs only while user presses Putar
  useEffect(() => {
    if (!isPlaying || !hasRoute) return;
    const speed = Math.max(4, durationSec / 7.5); // ~7.5s full replay regardless of run length
    let rafId = 0;

    const tick = (now: number) => {
      if (lastFrameRef.current === null) {
        lastFrameRef.current = now;
      }
      const dtSec = Math.min(0.1, (now - lastFrameRef.current) / 1000);
      lastFrameRef.current = now;

      const next = playTimeRef.current + dtSec * speed;
      if (next >= durationSec) {
        playTimeRef.current = durationSec;
        setPlayTime(durationSec);
        setIsPlaying(false);
        lastFrameRef.current = null;
        return;
      }
      playTimeRef.current = next;
      setPlayTime(next);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      lastFrameRef.current = null;
    };
  }, [isPlaying, hasRoute, durationSec]);

  const currentSample = useMemo(
    () => (hasRoute ? sampleReplayAtTime(routePoints, playTime) : null),
    [hasRoute, routePoints, playTime],
  );

  const traveledPoints = useMemo(() => {
    if (!hasRoute || !currentSample) return [];
    const passed = routePoints.slice(0, currentSample.index + 1);
    return [...passed, { normX: currentSample.normX, normY: currentSample.normY }];
  }, [hasRoute, routePoints, currentSample]);

  const breadcrumbs = useMemo(
    () => (hasRoute ? buildBreadcrumbTrail(routePoints, 34, 5.2) : []),
    [hasRoute, routePoints],
  );

  const flowArrows = useMemo(
    () => (hasRoute ? buildTrailDirectionArrows(routePoints, 16, 8) : []),
    [hasRoute, routePoints],
  );

  const okColor = colorblindMode ? '#56b4e9' : '#22c55e';
  const okFill = colorblindMode ? '#0b3b5c' : '#052e16';
  const missColor = colorblindMode ? '#d55e00' : '#ef4444';
  const missFill = colorblindMode ? '#431407' : '#450a0a';
  const routeColor = colorblindMode ? '#56b4e9' : '#2dd4bf';
  const detourColor = colorblindMode ? '#f0e442' : '#fb923c';
  const shelterDotColor = colorblindMode ? '#f0e442' : '#a78bfa';
  const valveDotColor = colorblindMode ? '#009e73' : '#38bdf8';
  const calmDotColor = colorblindMode ? '#cc79a7' : '#34d399';

  const missedPoints = hazardPoints.filter((p) => !p.cleared);
  const activeHazard =
    hazardPoints.find((p) => p.id === selectedHazardId) ??
    missedPoints[0] ??
    hazardPoints[0] ??
    null;

  const kindLabel = (k: HazardMapPoint['kind']) =>
    k === 'gas'
      ? 'Gas'
      : k === 'fire'
        ? 'Api'
        : k === 'electric'
          ? 'Listrik'
          : k === 'smoke'
            ? 'Asap'
            : k === 'debris'
              ? 'Rintangan'
              : 'Aman';

  const triggeredDetours = detours.filter((d) => d.triggered);
  const bypassedDetours = detours.filter((d) => d.bypassedCleanly);

  const handleTogglePlay = () => {
    if (!hasRoute) return;
    if (isPlaying) {
      setIsPlaying(false);
    } else {
      if (playTime >= durationSec - 0.1) {
        setPlayTime(0);
      }
      lastFrameRef.current = null;
      setIsPlaying(true);
    }
  };

  const handleJumpToMistake = (m: PrimaryMistakeHighlight) => {
    setSelectedMistakeId(m.id);
    setSelectedBreadcrumb(null);
    setViewMode('replay');
    setIsPlaying(false);
    setPlayTime(Math.max(0, Math.min(durationSec, m.t)));
  };

  const handleJumpToBreadcrumb = (dot: BreadcrumbDot) => {
    setSelectedBreadcrumb(dot);
    setViewMode('replay');
    setIsPlaying(false);
    setPlayTime(Math.max(0, Math.min(durationSec, dot.t)));
  };

  const breadcrumbKindLabel = (dot: BreadcrumbDot) => {
    if (dot.label) return dot.label;
    switch (dot.kind) {
      case 'shelter':
        return 'Berlindung di tempat aman';
      case 'crawl':
        return 'Merangkak melewati celah rendah';
      case 'valve':
        return 'Menutup katup darurat';
      case 'calm':
        return 'Menenangkan penyintas panik';
      case 'detour':
        return 'Mengambil jalur alternatif';
      case 'mistake':
        return 'Hambatan / kesalahan tercatat';
      default:
        return 'Langkah evakuasi';
    }
  };

  return (
    <div data-testid="hazard-map-section" className="flex flex-col gap-2.5">
      {/* Header & mode switch */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-testid="replay-subtab-route"
            onClick={() => setViewMode('replay')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
              viewMode === 'replay'
                ? 'bg-[#0ea5e9]/25 border-[#38bdf8]/70 text-[#e0f2fe]'
                : 'bg-[#0f1b2d]/80 border-white/15 text-[#cbd5e1]'
            }`}
          >
            <Route className="w-3.5 h-3.5" />
            Replay Rute
          </button>
          <button
            type="button"
            data-testid="replay-subtab-hazards"
            onClick={() => setViewMode('hazards')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
              viewMode === 'hazards'
                ? 'bg-[#f59e0b]/25 border-[#f59e0b]/70 text-[#fef08a]'
                : 'bg-[#0f1b2d]/80 border-white/15 text-[#cbd5e1]'
            }`}
          >
            <MapPin className="w-3.5 h-3.5" />
            Bahaya ({hazardSummary.missed > 0 ? `${hazardSummary.missed} Lewat` : 'Aman'})
          </button>
        </div>

        <div className="flex items-center gap-1.5 text-[10.5px] font-semibold">
          <span
            className="px-2 py-0.5 rounded border"
            style={{
              borderColor: `${okColor}77`,
              backgroundColor: `${okColor}1f`,
              color: colorblindMode ? '#e0f2fe' : '#86efac',
            }}
          >
            {stats.distanceTraveled ? `${Math.round(stats.distanceTraveled)} m` : `${formatReplayClock(durationSec)}`}
          </span>
          {triggeredDetours.length > 0 && (
            <span className="px-2 py-0.5 rounded border border-amber-400/50 bg-amber-500/15 text-amber-200">
              Jalur Alternatif: {bypassedDetours.length}/{triggeredDetours.length}
            </span>
          )}
        </div>
      </div>

      {/* Main grid: SVG Map + Right Analysis/Detail Card */}
      <div className="grid grid-cols-1 md:grid-cols-[1.15fr_1fr] gap-2.5 items-start">
        <div className="rounded-xl border border-white/15 bg-[#041428]/92 p-2 flex flex-col gap-2">
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="xMidYMid meet"
            className="w-full h-44 sm:h-48 select-none"
            role="img"
            aria-label={viewMode === 'replay' ? 'Peta replay rute evakuasi' : 'Peta titik bahaya'}
          >
            {/* Mode-specific architectural backdrop */}
            {isTsunami ? (
              <>
                <rect x="2" y="2" width="96" height="24" rx="3" fill="#064e3b" fillOpacity="0.45" stroke="#10b981" strokeOpacity="0.4" strokeWidth="0.6" />
                <text x="50" y="9" textAnchor="middle" fill="#6ee7b7" fontSize="3.4" fontWeight="700">BUKIT AMAN</text>
                <rect x="2" y="28" width="96" height="36" rx="3" fill="#1e293b" fillOpacity="0.55" stroke="#64748b" strokeOpacity="0.35" strokeWidth="0.6" />
                <text x="50" y="34" textAnchor="middle" fill="#cbd5e1" fontSize="3.2" fontWeight="600">ZONA DESA</text>
                <rect x="2" y="66" width="96" height="32" rx="3" fill="#0c4a6e" fillOpacity="0.55" stroke="#38bdf8" strokeOpacity="0.4" strokeWidth="0.6" />
                <text x="50" y="94" textAnchor="middle" fill="#7dd3fc" fontSize="3.2" fontWeight="600">PESISIR PANTAI</text>
                <path d="M50 90 L50 14" stroke="#f59e0b" strokeOpacity="0.3" strokeWidth="2" strokeDasharray="3 2.2" />
              </>
            ) : isHouse ? (
              <>
                <rect x="6" y="8" width="88" height="62" rx="3" fill="#1e293b" fillOpacity="0.6" stroke="#94a3b8" strokeOpacity="0.45" strokeWidth="0.8" />
                <rect x="6" y="72" width="88" height="22" rx="3" fill="#064e3b" fillOpacity="0.45" stroke="#10b981" strokeOpacity="0.45" strokeWidth="0.7" />
                <line x1="50" y1="8" x2="50" y2="70" stroke="#94a3b8" strokeOpacity="0.3" strokeWidth="0.5" />
                <line x1="6" y1="40" x2="94" y2="40" stroke="#94a3b8" strokeOpacity="0.3" strokeWidth="0.5" />
                <text x="28" y="14" textAnchor="middle" fill="#cbd5e1" fontSize="3">R. KELUARGA</text>
                <text x="72" y="14" textAnchor="middle" fill="#cbd5e1" fontSize="3">DAPUR &amp; LPG</text>
                <text x="50" y="91" textAnchor="middle" fill="#6ee7b7" fontSize="3.2" fontWeight="700">HALAMAN AMAN</text>
              </>
            ) : isStudent ? (
              <>
                <rect x="26" y="20" width="66" height="60" rx="3" fill="#1e293b" fillOpacity="0.6" stroke="#94a3b8" strokeOpacity="0.45" strokeWidth="0.8" />
                <rect x="4" y="20" width="20" height="60" rx="3" fill="#064e3b" fillOpacity="0.48" stroke="#10b981" strokeOpacity="0.45" strokeWidth="0.7" />
                <text x="59" y="27" textAnchor="middle" fill="#cbd5e1" fontSize="3.2" fontWeight="600">KORIDOR &amp; KELAS</text>
                <text x="14" y="84" textAnchor="middle" fill="#6ee7b7" fontSize="2.8" fontWeight="700">LAPANGAN</text>
              </>
            ) : (
              [
                { label: 'LT. 5', y: 7 },
                { label: 'LT. 4', y: 25 },
                { label: 'LT. 3', y: 43 },
                { label: 'LT. 2', y: 61 },
                { label: 'LT. 1', y: 79 },
              ].map((band) => (
                <g key={band.label}>
                  <rect
                    x="4"
                    y={band.y}
                    width="92"
                    height="16"
                    rx="2"
                    fill={band.label === 'LT. 1' ? '#064e3b' : '#1e293b'}
                    fillOpacity="0.5"
                    stroke="#94a3b8"
                    strokeOpacity="0.32"
                    strokeWidth="0.5"
                  />
                  <text
                    x="7.5"
                    y={band.y + 5.2}
                    fill="#cbd5e1"
                    fontSize="3"
                    fontWeight="700"
                    fillOpacity="0.85"
                  >
                    {band.label}
                  </text>
                </g>
              ))
            )}

            {/* Dynamic obstacles & safe alternate detour arrows */}
            {viewMode === 'replay' &&
              triggeredDetours.map((d, idx) => {
                const isGypsum = d.kind === 'crawl_gypsum';
                const isSteam = d.kind === 'steam_pipe';
                const isResolved = Boolean((isSteam && d.valveCleared) || d.bypassedCleanly);
                const obstacleStroke = isSteam && d.valveCleared ? valveDotColor : detourColor;
                const pulseClass = isResolved ? 'k3-map-pulse-obstacle-calm' : 'k3-map-pulse-obstacle';
                const pulseDelay = `${(idx % 4) * 0.45}s`;
                return (
                  <g key={d.id}>
                    <title>{`${d.label} (${d.floorLabel})${isResolved ? ' — Terlewati aman' : ' — Perlu kewaspadaan'}`}</title>
                    <line
                      x1={d.normX}
                      y1={d.normY}
                      x2={d.detourNormX}
                      y2={d.detourNormY}
                      stroke={okColor}
                      strokeWidth="1.2"
                      strokeDasharray="1.8 1.4"
                      strokeOpacity="0.85"
                    />
                    {isGypsum ? (
                      <g>
                        <rect
                          x={d.normX - 3.9}
                          y={d.normY - 2.6}
                          width="7.8"
                          height="5.2"
                          rx="1.4"
                          fill={obstacleStroke}
                          fillOpacity={isResolved ? 0.14 : 0.24}
                          className="k3-map-halo-obstacle"
                          style={{ animationDelay: pulseDelay }}
                        />
                        <rect
                          x={d.normX - 3.4}
                          y={d.normY - 2.3}
                          width="6.8"
                          height="4.6"
                          rx="1.2"
                          fill="none"
                          stroke={obstacleStroke}
                          strokeWidth="0.9"
                          strokeOpacity={isResolved ? 0.6 : 0.92}
                          className={pulseClass}
                          style={{ animationDelay: pulseDelay }}
                        />
                        <rect
                          x={d.normX - 3.1}
                          y={d.normY - 2.0}
                          width="6.2"
                          height="4.0"
                          rx="0.8"
                          fill="#334155"
                          stroke={detourColor}
                          strokeWidth="0.9"
                          strokeDasharray="1.4 0.8"
                        />
                        <text
                          x={d.normX}
                          y={d.normY + 1.0}
                          textAnchor="middle"
                          fill={detourColor}
                          fontSize="2.7"
                          fontWeight="900"
                        >
                          R
                        </text>
                      </g>
                    ) : isSteam ? (
                      <g>
                        <polygon
                          points={`${d.normX},${d.normY - 3.8} ${d.normX + 3.8},${d.normY} ${d.normX},${d.normY + 3.8} ${d.normX - 3.8},${d.normY}`}
                          fill={obstacleStroke}
                          fillOpacity={d.valveCleared ? 0.14 : 0.24}
                          className="k3-map-halo-obstacle"
                          style={{ animationDelay: pulseDelay }}
                        />
                        <polygon
                          points={`${d.normX},${d.normY - 3.3} ${d.normX + 3.3},${d.normY} ${d.normX},${d.normY + 3.3} ${d.normX - 3.3},${d.normY}`}
                          fill="none"
                          stroke={obstacleStroke}
                          strokeWidth="0.9"
                          strokeOpacity={d.valveCleared ? 0.58 : 0.92}
                          className={pulseClass}
                          style={{ animationDelay: pulseDelay }}
                        />
                        <polygon
                          points={`${d.normX},${d.normY - 2.8} ${d.normX + 2.8},${d.normY} ${d.normX},${d.normY + 2.8} ${d.normX - 2.8},${d.normY}`}
                          fill={d.valveCleared ? okFill : '#0c4a6e'}
                          stroke={d.valveCleared ? valveDotColor : detourColor}
                          strokeWidth="0.9"
                        />
                        <text
                          x={d.normX}
                          y={d.normY + 1.0}
                          textAnchor="middle"
                          fill="#ffffff"
                          fontSize="2.6"
                          fontWeight="900"
                        >
                          K
                        </text>
                      </g>
                    ) : (
                      <g>
                        <rect
                          x={d.normX - 3.4}
                          y={d.normY - 2.7}
                          width="6.8"
                          height="5.4"
                          rx="1.4"
                          fill={obstacleStroke}
                          fillOpacity={isResolved ? 0.14 : 0.24}
                          className="k3-map-halo-obstacle"
                          style={{ animationDelay: pulseDelay }}
                        />
                        <rect
                          x={d.normX - 2.9}
                          y={d.normY - 2.4}
                          width="5.8"
                          height="4.8"
                          rx="1.2"
                          fill="none"
                          stroke={obstacleStroke}
                          strokeWidth="0.9"
                          strokeOpacity={isResolved ? 0.6 : 0.92}
                          className={pulseClass}
                          style={{ animationDelay: pulseDelay }}
                        />
                        <rect
                          x={d.normX - 2.6}
                          y={d.normY - 2.1}
                          width="5.2"
                          height="4.2"
                          rx="0.9"
                          fill="#7c2d12"
                          stroke={detourColor}
                          strokeWidth="0.8"
                        />
                      </g>
                    )}
                    <circle
                      cx={d.detourNormX}
                      cy={d.detourNormY}
                      r="1.9"
                      fill={okFill}
                      stroke={okColor}
                      strokeWidth="0.7"
                    />
                  </g>
                );
              })}

            {/* Replay polyline, direction arrows & breadcrumb trail */}
            {viewMode === 'replay' && hasRoute && (
              <>
                <polyline
                  points={buildPolyline(routePoints)}
                  fill="none"
                  stroke={routeColor}
                  strokeOpacity="0.26"
                  strokeWidth="1.45"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeDasharray="2.0 1.8"
                />
                {traveledPoints.length >= 2 && (
                  <polyline
                    points={buildPolyline(traveledPoints)}
                    fill="none"
                    stroke={routeColor}
                    strokeWidth="2.0"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}

                {/* Directional flow arrowheads */}
                {flowArrows.map((arr) => {
                  const passed = arr.t <= playTime + 0.1;
                  return (
                    <g
                      key={arr.id}
                      transform={`translate(${arr.normX}, ${arr.normY}) rotate(${arr.angleDeg})`}
                      opacity={passed ? 0.95 : 0.35}
                    >
                      <path
                        d="M -1.5 -1.3 L 1.6 0 L -1.5 1.3"
                        fill="none"
                        stroke={routeColor}
                        strokeWidth="0.85"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </g>
                  );
                })}

                {/* Breadcrumb trail dots along exact route */}
                {breadcrumbs.map((dot) => {
                  const passed = dot.t <= playTime + 0.05;
                  const isSel = selectedBreadcrumb?.index === dot.index;
                  const dotFill =
                    dot.kind === 'shelter' || dot.kind === 'crawl'
                      ? shelterDotColor
                      : dot.kind === 'valve'
                        ? valveDotColor
                        : dot.kind === 'calm'
                          ? calmDotColor
                          : dot.kind === 'detour'
                            ? okColor
                            : dot.kind === 'mistake'
                              ? missColor
                              : routeColor;
                  const r = dot.isSpecial ? 1.85 : 1.05;
                  return (
                    <g
                      key={`bc_${dot.index}`}
                      role="button"
                      tabIndex={0}
                      data-testid={`breadcrumb-dot-${dot.index}`}
                      aria-label={`${breadcrumbKindLabel(dot)} (${formatReplayClock(dot.t)})`}
                      onClick={() => handleJumpToBreadcrumb(dot)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleJumpToBreadcrumb(dot);
                        }
                      }}
                      className="cursor-pointer focus:outline-none"
                    >
                      <title>{`${breadcrumbKindLabel(dot)} · ${formatReplayClock(dot.t)}`}</title>
                      {dot.kind === 'mistake' && passed && (
                        <>
                          <circle
                            cx={dot.normX}
                            cy={dot.normY}
                            r={r + 1.0}
                            fill={missColor}
                            fillOpacity="0.22"
                            className="k3-map-halo-mistake"
                            style={{ animationDelay: `${(dot.index % 5) * 0.25}s` }}
                          />
                          <circle
                            cx={dot.normX}
                            cy={dot.normY}
                            r={r + 1.25}
                            fill="none"
                            stroke={missColor}
                            strokeWidth="0.65"
                            className="k3-map-pulse-mistake-soft"
                            style={{ animationDelay: `${(dot.index % 5) * 0.25}s` }}
                          />
                        </>
                      )}
                      {dot.kind === 'detour' && passed && (
                        <circle
                          cx={dot.normX}
                          cy={dot.normY}
                          r={r + 1.15}
                          fill="none"
                          stroke={detourColor}
                          strokeWidth="0.6"
                          className="k3-map-pulse-obstacle-calm"
                          style={{ animationDelay: `${(dot.index % 5) * 0.28}s` }}
                        />
                      )}
                      {isSel && (
                        <circle
                          cx={dot.normX}
                          cy={dot.normY}
                          r={r + 1.6}
                          fill="none"
                          stroke="#fde047"
                          strokeWidth="0.7"
                        />
                      )}
                      <circle
                        cx={dot.normX}
                        cy={dot.normY}
                        r={r}
                        fill={dotFill}
                        fillOpacity={passed ? (dot.isSpecial ? 0.95 : 0.78) : 0.25}
                        stroke={dot.isSpecial ? '#0f172a' : 'none'}
                        strokeWidth={dot.isSpecial ? '0.45' : undefined}
                      />
                      <circle
                        cx={dot.normX}
                        cy={dot.normY}
                        r={Math.max(3.2, r + 1.6)}
                        fill="transparent"
                      />
                    </g>
                  );
                })}

                {/* Start & Finish nodes */}
                <g>
                  <circle
                    cx={routePoints[0].normX}
                    cy={routePoints[0].normY}
                    r="3.2"
                    fill="#065f46"
                    stroke="#34d399"
                    strokeWidth="0.9"
                  />
                  <text
                    x={routePoints[0].normX}
                    y={routePoints[0].normY + 1.1}
                    textAnchor="middle"
                    fill="#ffffff"
                    fontSize="3"
                    fontWeight="800"
                  >
                    S
                  </text>
                </g>
                <g>
                  <circle
                    cx={routePoints[routePoints.length - 1].normX}
                    cy={routePoints[routePoints.length - 1].normY}
                    r="3.2"
                    fill={stats.completed ? '#0369a1' : '#7f1d1d'}
                    stroke={stats.completed ? '#38bdf8' : '#f87171'}
                    strokeWidth="0.9"
                  />
                  <text
                    x={routePoints[routePoints.length - 1].normX}
                    y={routePoints[routePoints.length - 1].normY + 1.1}
                    textAnchor="middle"
                    fill="#ffffff"
                    fontSize="3"
                    fontWeight="800"
                  >
                    F
                  </text>
                </g>

                {/* Mistake pins overlaid on route */}
                {highlights.map((m, idx) => {
                  const isSel = activeMistake?.id === m.id;
                  const passed = m.t <= playTime + 0.15;
                  const pinCol = m.severity === 'high' ? missColor : detourColor;
                  const pulseDelay = `${(idx % 4) * 0.38}s`;
                  return (
                    <g
                      key={m.id}
                      role="button"
                      tabIndex={0}
                      data-testid={`mistake-pin-${m.id}`}
                      aria-label={`${m.title} (${m.floorLabel}, ${formatReplayClock(m.t)})`}
                      opacity={passed || isSel ? 1 : 0.42}
                      onClick={() => handleJumpToMistake(m)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleJumpToMistake(m);
                        }
                      }}
                      className="cursor-pointer focus:outline-none"
                    >
                      <title>{`${m.title} (${m.floorLabel} · ${formatReplayClock(m.t)})`}</title>
                      {(passed || isSel) && (
                        <>
                          <circle
                            cx={m.normX}
                            cy={m.normY}
                            r="3.8"
                            fill={pinCol}
                            fillOpacity="0.24"
                            className="k3-map-halo-mistake"
                            style={{ animationDelay: pulseDelay }}
                          />
                          <circle
                            cx={m.normX}
                            cy={m.normY}
                            r="4.0"
                            fill="none"
                            stroke={pinCol}
                            strokeWidth="0.9"
                            className="k3-map-pulse-mistake"
                            style={{ animationDelay: pulseDelay }}
                          />
                        </>
                      )}
                      {isSel && (
                        <>
                          <circle
                            cx={m.normX}
                            cy={m.normY}
                            r="4.7"
                            fill="none"
                            stroke="#fde047"
                            strokeWidth="0.75"
                            className="k3-map-pulse-mistake"
                            style={{ animationDelay: '1.05s' }}
                          />
                          <circle
                            cx={m.normX}
                            cy={m.normY}
                            r="5.6"
                            fill="none"
                            stroke="#fde047"
                            strokeWidth="0.9"
                            strokeDasharray="1.8 1.2"
                          />
                        </>
                      )}
                      <circle
                        cx={m.normX}
                        cy={m.normY}
                        r="3.1"
                        fill={missFill}
                        stroke={pinCol}
                        strokeWidth="1"
                      />
                      <text
                        x={m.normX}
                        y={m.normY + 1.2}
                        textAnchor="middle"
                        fill="#ffffff"
                        fontSize="3.4"
                        fontWeight="900"
                      >
                        !
                      </text>
                    </g>
                  );
                })}

                {/* Active moving player indicator */}
                {currentSample && (
                  <g>
                    <circle
                      cx={currentSample.normX}
                      cy={currentSample.normY}
                      r="4.2"
                      fill="#38bdf8"
                      fillOpacity="0.28"
                    />
                    <circle
                      cx={currentSample.normX}
                      cy={currentSample.normY}
                      r="2.4"
                      fill="#f8fafc"
                      stroke="#0ea5e9"
                      strokeWidth="1.1"
                    />
                  </g>
                )}
              </>
            )}

            {/* Existing hazard pins view */}
            {viewMode === 'hazards' &&
              hazardPoints.map((pt, idx) => {
                const isSelected = activeHazard?.id === pt.id;
                const stroke = pt.cleared ? okColor : missColor;
                const fill = pt.cleared ? okFill : missFill;
                return (
                  <g
                    key={pt.id}
                    role="button"
                    tabIndex={0}
                    data-testid={`hazard-pin-${pt.id}`}
                    aria-label={`${pt.label} (${pt.floorLabel}, ${pt.cleared ? 'Aman' : 'Terlewat'})`}
                    onClick={() => onSelectHazardId(pt.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectHazardId(pt.id);
                      }
                    }}
                    className="cursor-pointer focus:outline-none"
                  >
                    <title>{`${pt.label} (${pt.floorLabel}) — ${pt.cleared ? 'Aman' : 'Terlewat'}`}</title>
                    {!pt.cleared && (
                      <>
                        <circle
                          cx={pt.normX}
                          cy={pt.normY}
                          r="3.9"
                          fill={missColor}
                          fillOpacity="0.24"
                          className="k3-map-halo-mistake"
                          style={{ animationDelay: `${(idx % 4) * 0.38}s` }}
                        />
                        <circle
                          cx={pt.normX}
                          cy={pt.normY}
                          r="4.2"
                          fill="none"
                          stroke={missColor}
                          strokeWidth="0.9"
                          className="k3-map-pulse-mistake"
                          style={{ animationDelay: `${(idx % 4) * 0.38}s` }}
                        />
                      </>
                    )}
                    {isSelected && (
                      <circle
                        cx={pt.normX}
                        cy={pt.normY}
                        r="5.6"
                        fill="none"
                        stroke="#fde047"
                        strokeWidth="1"
                        strokeDasharray="1.8 1.2"
                      />
                    )}
                    <circle
                      cx={pt.normX}
                      cy={pt.normY}
                      r="3.4"
                      fill={fill}
                      stroke={stroke}
                      strokeWidth="1.1"
                    />
                    <text
                      x={pt.normX}
                      y={pt.normY + 1.25}
                      textAnchor="middle"
                      fill="#ffffff"
                      fontSize="3.4"
                      fontWeight="800"
                    >
                      {pt.cleared ? '✓' : '!'}
                    </text>
                  </g>
                );
              })}
          </svg>

          {/* Playback scrubber bar */}
          {viewMode === 'replay' && hasRoute ? (
            <div className="flex items-center gap-2 px-1 pt-0.5">
              <button
                type="button"
                data-testid="replay-play-btn"
                onClick={handleTogglePlay}
                aria-label={isPlaying ? 'Jeda replay' : 'Putar replay'}
                className="w-7 h-7 rounded-lg bg-[#0ea5e9]/25 hover:bg-[#0ea5e9]/40 border border-[#38bdf8]/60 flex items-center justify-center text-[#e0f2fe] shrink-0 cursor-pointer"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
              </button>
              <button
                type="button"
                aria-label="Ulang dari awal"
                onClick={() => {
                  setIsPlaying(false);
                  setPlayTime(0);
                }}
                className="w-7 h-7 rounded-lg bg-[#0f1b2d] hover:bg-[#1e293b] border border-white/15 flex items-center justify-center text-[#cbd5e1] shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <input
                type="range"
                min={0}
                max={durationSec}
                step={0.1}
                value={playTime}
                aria-label="Geser waktu replay rute"
                onChange={(e) => {
                  setIsPlaying(false);
                  setPlayTime(Number(e.target.value));
                }}
                className="flex-1 accent-[#38bdf8] h-1.5 cursor-pointer"
              />
              <span className="font-mono-num text-[10.5px] text-[#e2e8f0] min-w-[58px] text-right">
                {formatReplayClock(playTime)}/{formatReplayClock(durationSec)}
              </span>
            </div>
          ) : viewMode === 'replay' ? (
            <div className="text-center text-[10.5px] text-[#cbd5e1]/80 py-1">
              Jejak rute belum tercatat pada sesi singkat ini.
            </div>
          ) : (
            <div className="flex items-center justify-center gap-3 text-[10px] text-[#cbd5e1]/85">
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full inline-block" style={{ backgroundColor: okColor }} />
                Aman ({hazardSummary.cleared})
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="relative inline-flex items-center justify-center w-3 h-3">
                  <span
                    className="absolute inset-0 rounded-full border k3-map-pulse-mistake"
                    style={{ borderColor: missColor }}
                  />
                  <span className="w-2.5 h-2.5 rounded-full inline-block relative" style={{ backgroundColor: missColor }} />
                </span>
                Terlewat ({hazardSummary.missed})
              </span>
            </div>
          )}
          {viewMode === 'replay' && selectedBreadcrumb && (
            <div
              data-testid="breadcrumb-active-info"
              className="rounded-lg border border-sky-400/35 bg-[#0b1f36] px-2.5 py-1 flex items-center justify-between gap-2 text-[10.5px] text-[#e0f2fe]"
            >
              <span className="truncate font-semibold">
                {breadcrumbKindLabel(selectedBreadcrumb)}
              </span>
              <span className="font-mono-num text-sky-300 shrink-0">
                {formatReplayClock(selectedBreadcrumb.t)}
              </span>
            </div>
          )}
        </div>

        {/* Right column: Mistake Highlights or Hazard Detail */}
        {viewMode === 'replay' ? (
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#fef08a]">
              <ShieldAlert className="w-3.5 h-3.5 text-[#f59e0b]" />
              Sorotan Kesalahan Utama ({highlights.length})
            </div>

            {highlights.length === 0 ? (
              <div className="rounded-lg border border-emerald-400/35 bg-emerald-500/12 p-3 flex items-start gap-2 text-xs text-emerald-100">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold">Rute bersih tanpa kesalahan utama.</div>
                  <div className="text-[11px] text-emerald-200/85 mt-0.5">
                    Pertahankan prosedur merunduk, lindungi kepala, dan ikuti jalur alternatif saat evakuasi.
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-1.5 max-h-52 overflow-y-auto pr-0.5">
                {highlights.map((m) => {
                  const isActive = activeMistake?.id === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => handleJumpToMistake(m)}
                      className={`text-left rounded-lg border p-2 transition-colors cursor-pointer ${
                        isActive
                          ? m.severity === 'high'
                            ? 'bg-red-500/20 border-red-400/70'
                            : 'bg-amber-500/20 border-amber-400/70'
                          : 'bg-[#0f1b2d]/75 border-white/15 hover:border-white/30'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-white leading-tight">
                          <AlertTriangle
                            className={`w-3.5 h-3.5 shrink-0 ${
                              m.severity === 'high' ? 'text-red-400' : 'text-amber-300'
                            }`}
                          />
                          {m.title}
                        </span>
                        <span className="font-mono-num text-[10px] text-sky-300 shrink-0">
                          {formatReplayClock(m.t)}
                        </span>
                      </div>
                      <div className="text-[10.5px] text-[#cbd5e1] mt-1 leading-snug">
                        <span className="font-semibold text-amber-200/90">{m.floorLabel}:</span> {m.tip}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {hasRoute && (
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10px] text-[#cbd5e1]/85 pt-0.5">
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-0.5 rounded inline-block" style={{ backgroundColor: routeColor }} />
                  Jalur
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full inline-block" style={{ backgroundColor: routeColor }} />
                  Jejak ({breadcrumbs.length})
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full inline-block" style={{ backgroundColor: shelterDotColor }} />
                  Merunduk
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full inline-block" style={{ backgroundColor: valveDotColor }} />
                  Katup
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full inline-block" style={{ backgroundColor: calmDotColor }} />
                  Tenangkan
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="relative inline-flex items-center justify-center w-3 h-2.5">
                    <span
                      className="absolute inset-0 rounded-sm border k3-map-pulse-obstacle"
                      style={{ borderColor: detourColor }}
                    />
                    <span
                      className="w-2.5 h-2 rounded-sm inline-block border relative"
                      style={{ borderColor: detourColor, backgroundColor: '#7c2d12' }}
                    />
                  </span>
                  Rintangan
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="relative inline-flex items-center justify-center w-3 h-3">
                    <span
                      className="absolute inset-0 rounded-full border k3-map-pulse-mistake"
                      style={{ borderColor: missColor }}
                    />
                    <span
                      className="w-2.5 h-2.5 rounded-full inline-block border relative"
                      style={{ borderColor: missColor, backgroundColor: missFill }}
                    />
                  </span>
                  Kesalahan
                </span>
              </div>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-1.5">
            {activeHazard && (
              <div
                className="rounded-lg border p-2.5 text-xs"
                style={{
                  borderColor: activeHazard.cleared ? `${okColor}66` : `${missColor}66`,
                  backgroundColor: activeHazard.cleared ? `${okColor}18` : `${missColor}18`,
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-white">{activeHazard.label}</span>
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-black/30 text-[#e2e8f0]">
                    {activeHazard.floorLabel}
                  </span>
                </div>
                <div className="text-[11px] text-[#e2e8f0]/90 mt-1">
                  Jenis: {kindLabel(activeHazard.kind)} · Status:{' '}
                  <strong className={activeHazard.cleared ? 'text-emerald-300' : 'text-red-300'}>
                    {activeHazard.cleared ? 'Diamankan' : 'Terlewat'}
                  </strong>
                </div>
              </div>
            )}
            <div className="flex flex-col gap-1 max-h-40 overflow-y-auto pr-0.5">
              {hazardPoints.map((pt) => {
                const isSel = activeHazard?.id === pt.id;
                return (
                  <button
                    key={pt.id}
                    type="button"
                    onClick={() => onSelectHazardId(pt.id)}
                    className={`w-full text-left rounded-md px-2 py-1.5 text-[11px] flex items-center justify-between gap-2 border cursor-pointer ${
                      isSel
                        ? 'bg-sky-500/20 border-sky-400/60 text-white'
                        : 'bg-[#0f1b2d]/70 border-white/10 text-[#cbd5e1]'
                    }`}
                  >
                    <span className="truncate">{pt.label}</span>
                    <span
                      className={`shrink-0 font-semibold ${
                        pt.cleared ? 'text-emerald-300' : 'text-red-300'
                      }`}
                    >
                      {pt.cleared ? 'Aman' : 'Lewat'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
