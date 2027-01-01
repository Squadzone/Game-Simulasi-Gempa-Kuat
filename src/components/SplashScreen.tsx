import { useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import {
  evaluateSplashProgress,
  type ChallengeMode,
  type StudentGrade,
} from '../game/earthquakeEngine';
import GameIcon from './GameIcon';
import type { AssetLoadProgress } from './GameScene';
import ShowcaseAnimation from './ShowcaseAnimation';

export const SPLASH_MIN_DURATION_MS = 4000;

import { getSemanticAlertPalette } from '../game/hudStatus';

interface SplashScreenProps {
  loadProgress: AssetLoadProgress;
  challengeMode?: ChallengeMode;
  studentGrade?: StudentGrade;
  colorblindMode?: boolean;
  onComplete: () => void;
}

const FLOORS_SHORT = ['Lt.5', 'Lt.4', 'Lt.3', 'Lt.2', 'Lt.1'] as const;
const SCHOOL_SLOTS_SHORT = ['Kls 1-2', 'Kls 3-4', 'Kls 5-6', 'Kls 7-8', 'Lapangan'] as const;
const TSUNAMI_SLOTS_SHORT = ['Pantai', 'Jalan', 'Rumah', 'Lereng', 'Bukit'] as const;
const HOUSE_SLOTS_SHORT = ['Dapur', 'Tamu', 'Kamar', 'Teras', 'Halaman'] as const;

export default function SplashScreen({
  loadProgress,
  challengeMode = 'normal',
  colorblindMode = false,
  onComplete,
}: SplashScreenProps) {
  const isStudent = challengeMode === 'student';
  const isTsunami = challengeMode === 'tsunami';
  const isHouse = challengeMode === 'house';

  const mountTimeRef = useRef<number>(performance.now());
  const finishedRef = useRef(false);
  const seismoCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [elapsedMs, setElapsedMs] = useState(0);
  const [fadingOut, setFadingOut] = useState(false);

  const { readyToFinish, displayRatio, percent } = evaluateSplashProgress(
    elapsedMs,
    SPLASH_MIN_DURATION_MS,
    loadProgress.allLoaded,
    loadProgress.ratio,
  );

  const handleFastSkip = () => {
    if (!finishedRef.current && loadProgress.allLoaded && elapsedMs >= 800) {
      finishedRef.current = true;
      setFadingOut(true);
      window.setTimeout(() => {
        onComplete();
      }, 160);
    }
  };

  useEffect(() => {
    let timerId = 0;
    let disposed = false;
    let fadeTimer = 0;
    let doneTimer = 0;
    const history = new Array(84).fill(0);
    let lastDraw = 0;
    let lastUiUpdate = 0;
    const seismoCtx = seismoCanvasRef.current?.getContext('2d') ?? null;

    const frame = () => {
      if (disposed) return;
      const now = performance.now();
      const elapsed = Math.max(0, now - mountTimeRef.current);
      const isReady = elapsed >= SPLASH_MIN_DURATION_MS && loadProgress.allLoaded;
      if (isReady || now - lastUiUpdate >= 100) {
        lastUiUpdate = now;
        setElapsedMs(elapsed);
      }

      if (now - lastDraw >= 32) {
        lastDraw = now;
        const seismoCanvas = seismoCanvasRef.current;
        const t = elapsed / 1000;
        const envelope = isReady
          ? 0.08
          : t < 1.1
            ? 0.3 + Math.sin(t * 2.5) * 0.14
            : t < 2.8
              ? 0.74 + Math.sin(t * 5.2) * 0.22
              : 0.42 * Math.max(0.2, 1 - (t - 2.8) * 0.45);
        const wave =
          (Math.sin(t * 21) * 0.55 +
            Math.sin(t * 37 + 1.1) * 0.3 +
            Math.cos(t * 53) * 0.15) *
          envelope;
        history.shift();
        history.push(wave);

        const ctx = seismoCtx ?? seismoCanvas?.getContext('2d') ?? null;
        if (seismoCanvas && ctx) {
          const w = seismoCanvas.width;
          const h = seismoCanvas.height;
          const mid = h / 2;
          ctx.clearRect(0, 0, w, h);

          ctx.strokeStyle = 'rgba(148, 197, 245, 0.16)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(0, mid);
          ctx.lineTo(w, mid);
          ctx.stroke();

          const peak = !isReady && t >= 1.1 && t <= 2.9;
          const palette = getSemanticAlertPalette(colorblindMode);
          ctx.strokeStyle = isReady
            ? palette.splashReady
            : peak
              ? palette.splashPeak
              : palette.splashWarn;
          ctx.lineWidth = 2.4;
          ctx.lineJoin = 'round';
          ctx.beginPath();
          for (let i = 0; i < history.length; i++) {
            const x = (i / (history.length - 1)) * w;
            const y = mid - history[i] * (mid - 4);
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
      }

      if (!finishedRef.current && elapsed >= SPLASH_MIN_DURATION_MS && loadProgress.allLoaded) {
        finishedRef.current = true;
        doneTimer = window.setTimeout(() => {
          setFadingOut(true);
          fadeTimer = window.setTimeout(() => {
            onComplete();
          }, 420);
        }, 140);
        return;
      }

      timerId = window.setTimeout(frame, 40);
    };

    frame();
    return () => {
      disposed = true;
      window.clearTimeout(timerId);
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, [loadProgress.allLoaded, onComplete, colorblindMode]);

  const stageSlots = isHouse
    ? HOUSE_SLOTS_SHORT
    : isTsunami
      ? TSUNAMI_SLOTS_SHORT
      : isStudent
        ? SCHOOL_SLOTS_SHORT
        : FLOORS_SHORT;

  const activeFloorIndex = readyToFinish
    ? stageSlots.length
    : Math.min(stageSlots.length - 1, Math.floor(displayRatio * stageSlots.length));

  const charsCounter =
    (loadProgress.charsTotal ?? 0) > 0
      ? ` (${loadProgress.charsLoaded ?? 0}/${loadProgress.charsTotal})`
      : '';
  const envCounter =
    (loadProgress.envTotal ?? 0) > 0
      ? ` (${loadProgress.envLoaded ?? 0}/${loadProgress.envTotal})`
      : '';
  const propsCounter =
    (loadProgress.propsTotal ?? 0) > 0
      ? ` (${loadProgress.propsLoaded ?? 0}/${loadProgress.propsTotal})`
      : '';
  const statusText = readyToFinish
    ? 'Siap'
    : !loadProgress.stages.structure
      ? 'Memuat area...'
      : !loadProgress.stages.characters
        ? `Memuat karakter${charsCounter}...`
        : !loadProgress.stages.environment
          ? `Memuat pencahayaan${envCounter}...`
          : !loadProgress.stages.props
            ? `Memuat objek${propsCounter}...`
            : 'Hampir siap...';

  return (
    <div
      data-testid="splash-screen"
      aria-busy={!readyToFinish}
      aria-label="Memuat Simulasi Gempa Kuat"
      className={`fixed inset-0 z-50 flex items-center justify-center p-4 transition-opacity duration-400 ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100 pointer-events-auto'
      }`}
      style={{
        background: 'radial-gradient(circle at 50% 40%, #0f3563 0%, #07162c 58%, #040c18 100%)',
      }}
    >
      <div
        className="absolute inset-0 pointer-events-none opacity-15"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(147, 197, 253, 0.16) 1px, transparent 1px), linear-gradient(to bottom, rgba(147, 197, 253, 0.16) 1px, transparent 1px)',
          backgroundSize: '42px 42px',
        }}
        aria-hidden="true"
      />

      <div className="relative w-full max-w-lg max-h-[94dvh] overflow-y-auto k3-panel rounded-2xl p-4 sm:p-6 flex flex-col items-center text-center gap-2.5 sm:gap-3.5">
        {/* Animated Game Icon */}
        <div className="relative flex items-center justify-center w-16 h-16 shrink-0">
          <span
            className="absolute inset-0.5 rounded-3xl border border-[#F5A623]/45 k3-pulse-ring pointer-events-none"
            aria-hidden="true"
          />
          <span
            className="absolute inset-0.5 rounded-3xl border border-[#38a3ff]/40 k3-pulse-ring-delayed pointer-events-none"
            aria-hidden="true"
          />
          <GameIcon
            size={64}
            animated
            className="relative drop-shadow-[0_10px_20px_rgba(0,0,0,0.55)]"
          />
        </div>

        {/* Title */}
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-wide text-[#FFFFFF] leading-none">
            SIMULASI GEMPA KUAT
          </h1>
        </div>

        {/* Live Animated Gameplay Showcase */}
        <div className="w-full">
          <ShowcaseAnimation
            isStudent={isStudent}
            isTsunami={isTsunami}
            isHouse={isHouse}
            height={128}
          />
        </div>

        {/* Compact Live Seismograph + Floor/Class Indicator */}
        <div className="w-full k3-recess rounded-xl p-2.5 flex flex-col gap-2">
          <canvas
            ref={seismoCanvasRef}
            width={340}
            height={26}
            className="w-full h-6 block"
            aria-label="Animasi gelombang seismograf"
          />
          <div className="grid grid-cols-5 gap-1.5">
            {stageSlots.map((label, idx) => {
              const cleared = idx < activeFloorIndex;
              const current = idx === activeFloorIndex;
              return (
                <div
                  key={label}
                  className={`py-1 rounded text-[10px] font-mono-num font-bold flex items-center justify-center gap-1 transition-colors duration-200 ${
                    cleared
                      ? 'bg-[#10b981]/22 text-[#6ee7b7]'
                      : current
                        ? 'bg-[#f59e0b]/22 text-[#fbbf24]'
                        : 'bg-white/5 text-[#94a3b8]/65'
                  }`}
                >
                  {cleared && <Check className="w-2.5 h-2.5 shrink-0" />}
                  <span>{label}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Progress Bar & Status */}
        <div className="w-full flex flex-col gap-1.5">
          <div
            className="k3-recess h-2.5 w-full rounded-full overflow-hidden p-0.5"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
          >
            <div
              className="h-full rounded-full origin-left transition-transform duration-150 ease-out"
              style={{
                transform: `scaleX(${Math.max(0.03, displayRatio)})`,
                background: readyToFinish
                  ? 'linear-gradient(90deg, #10b981 0%, #34d399 100%)'
                  : 'linear-gradient(90deg, #38bdf8 0%, #f59e0b 65%, #34d399 100%)',
              }}
            />
          </div>
          <div className="flex items-center justify-between gap-2 text-[11px] text-[#cbd5e1]">
            <span className="truncate">{statusText}</span>
            <span className="font-mono-num font-bold text-[#F5A623] shrink-0">
              {percent}%
            </span>
          </div>
          {loadProgress.allLoaded && elapsedMs >= 800 && !finishedRef.current ? (
            <button
              type="button"
              onClick={handleFastSkip}
              className="mt-1 py-1.5 px-3 rounded-lg bg-[#10b981]/25 border border-[#10b981]/60 text-[#6ee7b7] text-xs font-bold tracking-wide hover:bg-[#10b981]/38 transition-colors cursor-pointer text-center"
            >
              Siap · Ketuk untuk Mulai →
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
