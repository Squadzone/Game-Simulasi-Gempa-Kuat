import { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Keyboard,
  Play,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import {
  getEvacuationGuide,
  type EvacuationStepVisual,
} from '../game/evacuationGuides';
import type { ChallengeMode } from '../game/earthquakeEngine';

import { getTsunamiPreset } from '../game/tsunamiEngine';

interface EvacuationGuideModalProps {
  challengeMode: ChallengeMode;
  magLabel: string;
  targetMagnitude?: number;
  gradeLabel?: string;
  isTouchDevice: boolean;
  onDismiss: () => void;
}

function StepDiagram({
  visual,
  accentHex,
  safeElevationM = 20,
}: {
  visual: EvacuationStepVisual;
  accentHex: string;
  safeElevationM?: number;
}) {
  return (
    <svg
      viewBox="0 0 320 124"
      className="w-full h-[112px] sm:h-[126px] block"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="eg-bg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#132238" />
          <stop offset="100%" stopColor="#0b1524" />
        </linearGradient>
        <pattern id="eg-grid" width="24" height="24" patternUnits="userSpaceOnUse">
          <path d="M 24 0 L 0 0 0 24" fill="none" stroke="rgba(148,163,184,0.08)" strokeWidth="1" />
        </pattern>
      </defs>
      <rect width="320" height="124" rx="8" fill="url(#eg-bg)" />
      <rect width="320" height="124" rx="8" fill="url(#eg-grid)" />
      <line x1="16" y1="104" x2="304" y2="104" stroke="rgba(148,163,184,0.35)" strokeWidth="2" />

      {(visual === 'duck_cover' || visual === 'classroom_cover' || visual === 'house_cover') && (
        <g>
          {/* Falling debris hints */}
          <path d="M 96 18 L 104 28 L 94 31 Z" fill="rgba(248,113,113,0.7)" />
          <path d="M 222 14 L 232 22 L 220 28 Z" fill="rgba(251,191,36,0.7)" />
          <line x1="160" y1="16" x2="160" y2="38" stroke={accentHex} strokeWidth="2.5" strokeLinecap="round" />
          <path d="M 152 32 L 160 41 L 168 32" fill="none" stroke={accentHex} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          {/* Sturdy table */}
          <rect x="86" y="48" width="148" height="11" rx="3" fill="#475569" stroke={accentHex} strokeWidth="2" />
          <rect x="96" y="59" width="9" height="45" fill="#334155" />
          <rect x="215" y="59" width="9" height="45" fill="#334155" />
          {/* Crouched person covering head under desk */}
          <circle cx="148" cy="74" r="9" fill="#6ee7b7" />
          <path d="M 134 98 C 136 81, 160 80, 174 92 L 188 102 L 136 102 Z" fill="#10b981" />
          <path d="M 142 71 C 148 63, 158 63, 162 72" fill="none" stroke="#ecfdf5" strokeWidth="3" strokeLinecap="round" />
          <circle cx="160" cy="62" r="3" fill="#fcd34d" />
          <text x="160" y="118" textAnchor="middle" fill="#cbd5e1" fontSize="9.5" fontWeight="700" letterSpacing="0.8">
            MERUNDUK • LINDUNGI KEPALA • BERTAHAN
          </text>
        </g>
      )}

      {(visual === 'hazard_shutoff' || visual === 'house_shutoff' || visual === 'coast_breaker') && (
        <g>
          {/* Valve / LPG cylinder */}
          <rect x="58" y="46" width="44" height="58" rx="8" fill="#1e293b" stroke="#f59e0b" strokeWidth="2" />
          <rect x="70" y="36" width="20" height="10" rx="2" fill="#f59e0b" />
          <circle cx="80" cy="75" r="12" fill="none" stroke="#fbbf24" strokeWidth="2.5" />
          <line x1="72" y1="67" x2="88" y2="83" stroke="#ef4444" strokeWidth="2.5" strokeLinecap="round" />
          {/* Breaker panel */}
          <rect x="136" y="32" width="48" height="72" rx="5" fill="#1e293b" stroke="#38bdf8" strokeWidth="2" />
          <rect x="150" y="48" width="20" height="32" rx="3" fill="#0f172a" stroke="#94a3b8" strokeWidth="1.5" />
          <path d="M 162 52 L 154 65 L 160 65 L 157 76 L 167 62 L 161 62 Z" fill="#facc15" />
          {/* Fire extinguisher */}
          <rect x="218" y="44" width="38" height="60" rx="10" fill="#dc2626" stroke="#fca5a5" strokeWidth="1.8" />
          <rect x="230" y="34" width="14" height="10" rx="2" fill="#cbd5e1" />
          <path d="M 244 39 L 264 46 L 266 64" fill="none" stroke="#94a3b8" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M 266 64 L 284 56 M 266 64 L 286 66 M 266 64 L 282 75" stroke="#bae6fd" strokeWidth="2" strokeLinecap="round" opacity="0.85" />
          <text x="160" y="118" textAnchor="middle" fill="#fde68a" fontSize="9.5" fontWeight="700" letterSpacing="0.8">
            {visual === 'coast_breaker'
              ? 'PUTUS PANEL LISTRIK PANTAI BILA AMAN'
              : 'TUTUP GAS • MATIKAN MCB • PADAMKAN API'}
          </text>
        </g>
      )}

      {(visual === 'escort_survivor' || visual === 'classmates_line' || visual === 'family_yard') && (
        <g>
          {/* Guide arrow */}
          <path d="M 74 52 L 244 52" stroke="#38bdf8" strokeWidth="2.5" strokeDasharray="6 5" />
          <path d="M 236 44 L 248 52 L 236 60" fill="none" stroke="#38bdf8" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          {/* Leader */}
          <circle cx="206" cy="48" r="10" fill="#6ee7b7" />
          <rect x="195" y="60" width="22" height="28" rx="6" fill="#10b981" />
          <line x1="201" y1="88" x2="196" y2="104" stroke="#10b981" strokeWidth="5" strokeLinecap="round" />
          <line x1="211" y1="88" x2="218" y2="104" stroke="#10b981" strokeWidth="5" strokeLinecap="round" />
          {/* Escorted survivor 1 */}
          <circle cx="144" cy="54" r="9" fill="#bae6fd" />
          <rect x="134" y="65" width="20" height="25" rx="6" fill="#38bdf8" />
          <line x1="140" y1="90" x2="136" y2="104" stroke="#38bdf8" strokeWidth="4.5" strokeLinecap="round" />
          <line x1="148" y1="90" x2="152" y2="104" stroke="#38bdf8" strokeWidth="4.5" strokeLinecap="round" />
          {/* Escorted survivor 2 */}
          <circle cx="96" cy="58" r="8" fill="#fde68a" />
          <rect x="87" y="68" width="18" height="22" rx="5" fill="#f59e0b" />
          <line x1="92" y1="90" x2="89" y2="104" stroke="#f59e0b" strokeWidth="4" strokeLinecap="round" />
          <line x1="100" y1="90" x2="103" y2="104" stroke="#f59e0b" strokeWidth="4" strokeLinecap="round" />
          {/* Assembly beacon */}
          <circle cx="272" cy="72" r="14" fill="rgba(16,185,129,0.22)" stroke="#34d399" strokeWidth="2" />
          <path d="M 272 62 L 272 82 M 262 72 L 282 72" stroke="#6ee7b7" strokeWidth="2.5" strokeLinecap="round" />
          <text x="160" y="118" textAnchor="middle" fill="#bae6fd" fontSize="9.5" fontWeight="700" letterSpacing="0.8">
            {visual === 'family_yard'
              ? 'TUNTUN SELURUH KELUARGA KE HALAMAN'
              : 'DAMPINGI PENYINTAS SAMPAI TITIK AMAN'}
          </text>
        </g>
      )}

      {(visual === 'green_stairs' || visual === 'school_yard') && (
        <g>
          {/* Crossed-out elevator */}
          <rect x="44" y="26" width="54" height="78" rx="4" fill="#1e293b" stroke="#f87171" strokeWidth="2" />
          <line x1="71" y1="26" x2="71" y2="104" stroke="rgba(148,163,184,0.35)" strokeWidth="1.5" />
          <line x1="38" y1="30" x2="104" y2="100" stroke="#ef4444" strokeWidth="4" strokeLinecap="round" />
          <line x1="104" y1="30" x2="38" y2="100" stroke="#ef4444" strokeWidth="4" strokeLinecap="round" />
          {/* Green stairs / outdoor assembly */}
          <path d="M 142 36 L 166 36 L 166 56 L 190 56 L 190 76 L 214 76 L 214 96 L 238 96" fill="none" stroke="#10b981" strokeWidth="5" strokeLinejoin="round" />
          <path d="M 152 24 L 228 76" stroke="#6ee7b7" strokeWidth="2.5" strokeDasharray="5 4" />
          <path d="M 224 64 L 231 78 L 216 76" fill="none" stroke="#6ee7b7" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          {/* Safe assembly flag */}
          <line x1="264" y1="42" x2="264" y2="104" stroke="#6ee7b7" strokeWidth="3" />
          <path d="M 264 44 L 294 52 L 264 62 Z" fill="#10b981" />
          <text x="160" y="118" textAnchor="middle" fill="#6ee7b7" fontSize="9.5" fontWeight="700" letterSpacing="0.8">
            {visual === 'school_yard'
              ? 'KELUAR TERTIB KE LAPANGAN TERBUKA'
              : 'HINDARI LIFT • GUNAKAN TANGGA DARURAT'}
          </text>
        </g>
      )}

      {visual === 'avoid_glass' && (
        <g>
          {/* Broken window */}
          <rect x="64" y="24" width="66" height="62" rx="3" fill="#0f2942" stroke="#38bdf8" strokeWidth="2" />
          <path d="M 64 24 L 96 58 L 82 86 M 96 58 L 130 42 M 96 58 L 118 86" stroke="#fca5a5" strokeWidth="2" fill="none" />
          <path d="M 74 102 L 84 92 L 90 102 Z M 102 102 L 112 90 L 122 102 Z" fill="#93c5fd" opacity="0.8" />
          {/* Safe curved path around glass */}
          <path d="M 164 88 C 188 88, 194 48, 224 48 L 270 48" fill="none" stroke="#10b981" strokeWidth="3.5" strokeDasharray="6 4" />
          <path d="M 262 40 L 274 48 L 262 56" fill="none" stroke="#6ee7b7" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="164" cy="88" r="7" fill="#6ee7b7" />
          <text x="160" y="118" textAnchor="middle" fill="#fde68a" fontSize="9.5" fontWeight="700" letterSpacing="0.8">
            HINDARI PECAHAN KACA &amp; RAK ROBOH
          </text>
        </g>
      )}

      {visual === 'go_bag' && (
        <g>
          {/* Backpack */}
          <rect x="52" y="34" width="64" height="68" rx="14" fill="#b45309" stroke="#fcd34d" strokeWidth="2.2" />
          <rect x="68" y="24" width="32" height="12" rx="5" fill="none" stroke="#fcd34d" strokeWidth="3" />
          <rect x="64" y="60" width="40" height="28" rx="6" fill="#92400e" stroke="#fde68a" strokeWidth="1.4" />
          <path d="M 84 68 L 84 80 M 78 74 L 90 74" stroke="#fef3c7" strokeWidth="3" strokeLinecap="round" />
          {/* 6 essential slots */}
          {[0, 1, 2, 3, 4, 5].map((i) => {
            const col = i % 3;
            const row = Math.floor(i / 3);
            return (
              <g key={i} transform={`translate(${146 + col * 48}, ${34 + row * 36})`}>
                <rect width="38" height="28" rx="6" fill="#13332e" stroke="#10b981" strokeWidth="1.8" />
                <path d="M 11 14 L 17 20 L 28 9" fill="none" stroke="#6ee7b7" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
              </g>
            );
          })}
          <text x="160" y="118" textAnchor="middle" fill="#fcd34d" fontSize="9.5" fontWeight="700" letterSpacing="0.8">
            PILIH 6 BARANG PENTING TAS SIAGA
          </text>
        </g>
      )}

      {visual === 'sea_warning' && (
        <g>
          {/* Receding wave */}
          <path d="M 20 82 Q 65 72, 110 82 T 200 80 L 200 104 L 20 104 Z" fill="rgba(56,189,248,0.28)" stroke="#38bdf8" strokeWidth="2" />
          <path d="M 96 64 L 54 64" stroke="#fbbf24" strokeWidth="3" strokeLinecap="round" />
          <path d="M 62 56 L 50 64 L 62 72" fill="none" stroke="#fbbf24" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          {/* Rising hill / warning sign */}
          <path d="M 188 104 L 238 48 L 302 48 L 302 104 Z" fill="#14532d" opacity="0.65" />
          <polygon points="154,28 176,66 132,66" fill="#f59e0b" stroke="#fef3c7" strokeWidth="1.5" />
          <text x="154" y="61" textAnchor="middle" fill="#0f172a" fontSize="22" fontWeight="900">!</text>
          <text x="160" y="118" textAnchor="middle" fill="#bae6fd" fontSize="9.5" fontWeight="700" letterSpacing="0.8">
            AIR LAUT SURUT = SEGERA LARI KE BUKIT
          </text>
        </g>
      )}

      {visual === 'road_obstacles' && (
        <g>
          {/* Jump arc over fallen tree/barrier */}
          <rect x="74" y="84" width="44" height="20" rx="5" fill="#92400e" stroke="#fcd34d" strokeWidth="1.8" />
          <path d="M 52 84 Q 96 34, 140 84" fill="none" stroke="#6ee7b7" strokeWidth="3" strokeDasharray="5 4" />
          <path d="M 134 74 L 142 86 L 128 84" fill="none" stroke="#6ee7b7" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          {/* Crouch under wire */}
          <path d="M 184 52 Q 232 66, 276 48" fill="none" stroke="#facc15" strokeWidth="3" />
          <line x1="184" y1="22" x2="184" y2="104" stroke="#64748b" strokeWidth="5" />
          <line x1="276" y1="22" x2="276" y2="104" stroke="#64748b" strokeWidth="5" />
          <circle cx="230" cy="80" r="8" fill="#38bdf8" />
          <path d="M 218 98 C 222 88, 238 88, 244 98 Z" fill="#0284c7" />
          <text x="160" y="118" textAnchor="middle" fill="#fde68a" fontSize="9.5" fontWeight="700" letterSpacing="0.8">
            LOMPATI PUING RENDAH • MERUNDUK BAWAH KABEL
          </text>
        </g>
      )}

      {visual === 'hill_safe' && (
        <g>
          {/* Rising wave left */}
          <path d="M 16 74 Q 46 42, 74 74 L 74 104 L 16 104 Z" fill="rgba(56,189,248,0.4)" stroke="#38bdf8" strokeWidth="2" />
          {/* Hill contour */}
          <path d="M 70 104 L 194 40 L 304 40 L 304 104 Z" fill="#0f3d2e" stroke="#10b981" strokeWidth="2.2" />
          <line x1="180" y1="40" x2="180" y2="104" stroke="rgba(110,231,183,0.4)" strokeDasharray="4 4" />
          <text x="184" y="64" fill="#6ee7b7" fontSize="10" fontWeight="800">≥ {safeElevationM}m</text>
          {/* Runner climbing up */}
          <path d="M 96 90 L 172 48" stroke="#fcd34d" strokeWidth="2.5" strokeDasharray="5 4" />
          <circle cx="144" cy="54" r="7" fill="#6ee7b7" />
          {/* Safe flag */}
          <line x1="256" y1="16" x2="256" y2="40" stroke="#6ee7b7" strokeWidth="2.5" />
          <path d="M 256 17 L 284 23 L 256 30 Z" fill="#10b981" />
          <text x="160" y="118" textAnchor="middle" fill="#6ee7b7" fontSize="9.5" fontWeight="700" letterSpacing="0.8">
            CAPAI BUKIT AMAN ≥ {safeElevationM} METER
          </text>
        </g>
      )}
    </svg>
  );
}

export default function EvacuationGuideModal({
  challengeMode,
  magLabel,
  targetMagnitude,
  gradeLabel,
  isTouchDevice,
  onDismiss,
}: EvacuationGuideModalProps) {
  const safeElevationM =
    challengeMode === 'tsunami'
      ? getTsunamiPreset(targetMagnitude ?? 9.1).safeElevationM
      : undefined;
  const guide = getEvacuationGuide(challengeMode, safeElevationM);
  const [stepIdx, setStepIdx] = useState(0);

  useEffect(() => {
    setStepIdx(0);
  }, [challengeMode]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInteractive = Boolean(target?.closest?.('button, a, input, select, textarea'));
      if (e.code === 'ArrowRight') {
        if (inInteractive && target?.closest?.('input, select, textarea')) return;
        e.preventDefault();
        setStepIdx((prev) => Math.min(guide.steps.length - 1, prev + 1));
      } else if (e.code === 'ArrowLeft') {
        if (inInteractive && target?.closest?.('input, select, textarea')) return;
        e.preventDefault();
        setStepIdx((prev) => Math.max(0, prev - 1));
      } else if (e.code === 'Enter') {
        if (inInteractive) return;
        e.preventDefault();
        if (stepIdx < guide.steps.length - 1) {
          setStepIdx((prev) => prev + 1);
        } else {
          onDismiss();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [guide.steps.length, stepIdx, onDismiss]);

  const activeStep = guide.steps[stepIdx];
  const isLast = stepIdx === guide.steps.length - 1;

  return (
    <div className="fixed inset-0 z-30 bg-[#091220]/84 flex items-center justify-center p-2.5 sm:p-4 pointer-events-auto overflow-y-auto touch-pan-y overscroll-contain ui-overlay-enter">
      <div
        data-testid="mission-briefing"
        role="dialog"
        aria-modal="true"
        aria-labelledby="evac-guide-title"
        className="w-full max-w-lg max-h-[92dvh] flex flex-col k3-panel rounded-xl overflow-hidden my-auto ui-modal-enter"
      >
        {/* Header */}
        <div className="bg-[#16263c]/92 px-4 py-3 sm:px-5 sm:py-3.5 border-b border-slate-400/25 flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <div className="text-[10px] sm:text-[11px] font-semibold text-[#f59e0b] uppercase tracking-wider truncate">
              {challengeMode === 'student' && gradeLabel ? `${guide.modeBadge} · ${gradeLabel}` : guide.modeBadge} · {magLabel}
            </div>
            <h2
              id="evac-guide-title"
              className="font-display text-xl sm:text-2xl font-bold text-[#FFFFFF] leading-tight"
            >
              {guide.title}
            </h2>
          </div>
          <div className="k3-recess px-2 py-1 rounded-md text-[10px] sm:text-[11px] font-mono-num font-bold text-[#6ee7b7] shrink-0">
            {guide.routeBadge}
          </div>
        </div>

        {/* Scrollable Body */}
        <div
          data-scrollable="true"
          className="flex-1 min-h-0 p-3.5 sm:p-5 flex flex-col gap-3 overflow-y-auto touch-pan-y overscroll-contain"
        >
          {/* Interactive Step Tabs */}
          <div
            className="grid grid-cols-4 gap-1.5"
            role="tablist"
            aria-label="Langkah evakuasi darurat"
          >
            {guide.steps.map((step, i) => {
              const selected = i === stepIdx;
              const visited = i < stepIdx;
              return (
                <button
                  key={step.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  data-testid={`guide-step-tab-${step.stepNumber}`}
                  onClick={() => setStepIdx(i)}
                  className={`k3-btn rounded-lg px-1.5 py-1.5 text-left transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[#1e3552] border border-[#6ee7b7]/75 text-white'
                      : visited
                        ? 'bg-[#112928] border border-[#10b981]/45 text-[#a7f3d0]'
                        : 'bg-[#0f1b2d]/80 border border-slate-400/20 text-[#cbd5e1]'
                  }`}
                >
                  <div className="flex items-center gap-1">
                    <span
                      className="w-4 h-4 rounded-sm text-[10px] font-bold flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: selected || visited ? step.accentHex : 'rgba(148,163,184,0.22)',
                        color: selected || visited ? '#06151c' : '#e2e8f0',
                      }}
                    >
                      {step.stepNumber}
                    </span>
                    <span className="text-[9.5px] sm:text-[10.5px] font-bold truncate">
                      {step.shortLabel}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Progress Bar */}
          <div className="k3-recess h-1.5 w-full rounded-sm overflow-hidden">
            <div
              className="h-full origin-left transition-transform duration-300 ease-out"
              style={{
                background: 'linear-gradient(90deg, #10b981 0%, #6ee7b7 100%)',
                transform: `scaleX(${(stepIdx + 1) / guide.steps.length})`,
              }}
            />
          </div>

          {/* Active Visual Step Card */}
          <div
            key={activeStep.id}
            className="k3-recess rounded-xl p-3 flex flex-col gap-2.5 ui-panel-swap"
          >
            <StepDiagram
              visual={activeStep.visual}
              accentHex={activeStep.accentHex}
              safeElevationM={safeElevationM ?? 20}
            />
            <div>
              <div className="flex items-center justify-between gap-2 mb-0.5">
                <span className="text-xs sm:text-sm font-bold text-white leading-snug">
                  Langkah {activeStep.stepNumber}: {activeStep.title}
                </span>
                <span className="font-mono-num text-[10px] font-bold text-[#94a3b8] shrink-0">
                  {activeStep.stepNumber}/{guide.steps.length}
                </span>
              </div>
              <p className="text-[11.5px] sm:text-xs text-[#E2E8F0]/90 leading-relaxed">
                {activeStep.summary}
              </p>
              <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#0f1b2d] border border-slate-400/20 text-[10.5px] font-semibold text-[#6ee7b7]">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>{activeStep.keyTip}</span>
              </div>
            </div>
          </div>

          {/* Compact Control Legend */}
          <div className="text-[10.5px] sm:text-[11px] text-[#E2E8F0]/85 k3-recess rounded-lg px-3 py-2 flex items-center gap-2">
            {isTouchDevice ? (
              <Smartphone className="w-3.5 h-3.5 text-[#38bdf8] shrink-0" />
            ) : (
              <Keyboard className="w-3.5 h-3.5 text-[#38bdf8] shrink-0" />
            )}
            <span>
              {isTouchDevice
                ? 'Joystick kiri gerak · Geser kanan lihat · Cubit / +/- zoom · Ikon kanan: Lompat, Merunduk, Bertahan & Aksi'
                : 'WASD gerak · Shift lari · Space lompat · C merangkak · E bertahan · F aksi · Scroll/+/- zoom'}
            </span>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="shrink-0 bg-[#0f1b2d]/95 border-t border-slate-400/25 px-3.5 py-2.5 sm:px-5 sm:py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              data-testid="guide-prev-btn"
              disabled={stepIdx === 0}
              onClick={() => setStepIdx((prev) => Math.max(0, prev - 1))}
              className="k3-btn k3-btn-slate w-9 h-9 rounded-lg flex items-center justify-center disabled:opacity-40 cursor-pointer disabled:cursor-default"
              aria-label="Langkah sebelumnya"
              title="Langkah sebelumnya"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            {!isLast && (
              <button
                type="button"
                data-testid="guide-next-btn"
                onClick={() => setStepIdx((prev) => Math.min(guide.steps.length - 1, prev + 1))}
                className="k3-btn k3-btn-blue w-9 h-9 rounded-lg flex items-center justify-center cursor-pointer"
                aria-label="Langkah berikutnya"
                title="Langkah berikutnya"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            )}
          </div>
          <button
            type="button"
            data-testid="dismiss-briefing"
            onClick={onDismiss}
            className={`k3-btn ${isLast ? 'k3-btn-green' : 'k3-btn-amber'} h-9 px-4 font-bold text-xs sm:text-sm rounded-lg flex items-center gap-1.5 cursor-pointer shrink-0`}
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>{isLast ? 'Mulai Evakuasi' : 'Lewati & Mulai'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
