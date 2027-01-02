import { useEffect, useRef, useState } from 'react';
import { Check, ShieldCheck } from 'lucide-react';
import {
  evaluateSplashProgress,
  type ChallengeMode,
  type StudentGrade,
} from '../game/earthquakeEngine';
import GameIcon from './GameIcon';
import type { AssetLoadProgress } from '../game/sceneTypes';
import ShowcaseAnimation from './ShowcaseAnimation';
import { getSemanticAlertPalette } from '../game/hudStatus';
import { isSplashReadyToComplete, verifySplashAssetSafety } from '../game/uiGuards';

export const SPLASH_MIN_DURATION_MS = 4000;
const SPLASH_READY_SETTLE_MS = 240;
const SPLASH_FADEOUT_MS = 520;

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
  const smoothRatioRef = useRef<number>(0);

  const [smoothRatio, setSmoothRatio] = useState(0);
  const [visualReady, setVisualReady] = useState(false);
  const [fadingOut, setFadingOut] = useState(false);

  const safetyVerified = verifySplashAssetSafety(loadProgress);
  const displayPercent = visualReady
    ? 100
    : Math.min(99, Math.max(0, Math.round(smoothRatio * 100)));
  const displayRatio = visualReady ? 1 : Math.min(0.99, smoothRatio);

  const loadProgressRef = useRef(loadProgress);
  const colorblindModeRef = useRef(colorblindMode);
  const onCompleteRef = useRef(onComplete);
  loadProgressRef.current = loadProgress;
  colorblindModeRef.current = colorblindMode;
  onCompleteRef.current = onComplete;

  useEffect(() => {
    let rafId = 0;
    let disposed = false;
    let fadeTimer = 0;
    let doneTimer = 0;
    const history = new Array(84).fill(0);
    let lastDraw = 0;
    let lastTick = performance.now();
    let lastCommitTime = 0;
    let lastCommittedRatio = -1;
    let lastCommittedPercent = -1;
    const seismoCtx = seismoCanvasRef.current?.getContext('2d') ?? null;

    const frame = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.004, (now - lastTick) / 1000));
      lastTick = now;
      const elapsed = Math.max(0, now - mountTimeRef.current);
      const curLoad = loadProgressRef.current;
      const verified = verifySplashAssetSafety(curLoad);
      const isReady = isSplashReadyToComplete(
        elapsed,
        SPLASH_MIN_DURATION_MS,
        curLoad.allLoaded,
        curLoad.ratio,
        curLoad,
      );
      const targetEval = evaluateSplashProgress(
        elapsed,
        SPLASH_MIN_DURATION_MS,
        curLoad.allLoaded,
        curLoad.ratio,
        verified,
      );

      const targetRatio = isReady ? 1 : Math.min(0.99, targetEval.displayRatio);
      const damp = 1 - Math.exp(-(isReady ? 14 : 7.5) * dt);
      const interpolated =
        smoothRatioRef.current + (targetRatio - smoothRatioRef.current) * damp;
      const nextSmooth = isReady && interpolated >= 0.996
        ? 1
        : Math.max(smoothRatioRef.current, Math.min(targetRatio, interpolated));
      smoothRatioRef.current = isReady ? nextSmooth : Math.min(0.99, nextSmooth);

      const visualComplete = isReady && smoothRatioRef.current >= 0.998;
      const nextPct = visualComplete
        ? 100
        : Math.min(99, Math.round(smoothRatioRef.current * 100));

      if (
        visualComplete ||
        nextPct !== lastCommittedPercent ||
        Math.abs(smoothRatioRef.current - lastCommittedRatio) >= 0.004 ||
        now - lastCommitTime >= 60
      ) {
        lastCommitTime = now;
        lastCommittedRatio = smoothRatioRef.current;
        lastCommittedPercent = nextPct;
        setSmoothRatio(smoothRatioRef.current);
        if (visualComplete) {
          setVisualReady(true);
        }
      }

      if (now - lastDraw >= 32) {
        lastDraw = now;
        const seismoCanvas = seismoCanvasRef.current;
        const t = elapsed / 1000;
        const envelope = visualComplete
          ? 0.07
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

          const peak = !visualComplete && t >= 1.1 && t <= 2.9;
          const palette = getSemanticAlertPalette(colorblindModeRef.current);
          ctx.strokeStyle = visualComplete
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

      if (!finishedRef.current && visualComplete) {
        finishedRef.current = true;
        doneTimer = window.setTimeout(() => {
          if (disposed) return;
          setFadingOut(true);
          fadeTimer = window.setTimeout(() => {
            if (disposed) return;
            onCompleteRef.current();
          }, SPLASH_FADEOUT_MS);
        }, SPLASH_READY_SETTLE_MS);
        return;
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, []);

  const stageSlots = isHouse
    ? HOUSE_SLOTS_SHORT
    : isTsunami
      ? TSUNAMI_SLOTS_SHORT
      : isStudent
        ? SCHOOL_SLOTS_SHORT
        : FLOORS_SHORT;

  const activeFloorIndex = visualReady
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
  const statusText = visualReady
    ? 'Semua aset 3D siap'
    : !loadProgress.stages.structure
      ? 'Memuat struktur & shader 3D...'
      : !loadProgress.stages.characters
        ? `Memuat model karakter${charsCounter}...`
        : !loadProgress.stages.environment
          ? `Memuat pencahayaan & tekstur${envCounter}...`
          : !loadProgress.stages.props
            ? `Memuat properti gedung${propsCounter}...`
            : safetyVerified
              ? 'Menyiapkan simulasi...'
              : 'Memverifikasi kelengkapan aset 3D...';

  return (
    <div
      data-testid="splash-screen"
      data-all-loaded={loadProgress.allLoaded ? 'true' : 'false'}
      data-safety-verified={safetyVerified ? 'true' : 'false'}
      data-loaded-ratio={loadProgress.ratio.toFixed(2)}
      data-display-percent={String(displayPercent)}
      data-fading-out={fadingOut ? 'true' : 'false'}
      data-chars-progress={`${loadProgress.charsLoaded ?? 0}/${loadProgress.charsTotal ?? 0}`}
      data-props-progress={`${loadProgress.propsLoaded ?? 0}/${loadProgress.propsTotal ?? 0}`}
      aria-busy={!visualReady}
      aria-label="Memuat Simulasi Gempa Kuat"
      className={`fixed inset-0 z-50 flex items-center justify-center p-4 transition-all duration-500 ease-out ${
        fadingOut
          ? 'opacity-0 scale-[0.985] pointer-events-none'
          : 'opacity-100 scale-100 pointer-events-auto'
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
            className="k3-recess h-3 w-full rounded-full overflow-hidden p-0.5"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={displayPercent}
            aria-valuetext={`${displayPercent}% - ${statusText}`}
          >
            <div
              className={`h-full rounded-full origin-left transition-[background,box-shadow] duration-300 ${
                visualReady ? 'shadow-[0_0_12px_rgba(52,211,153,0.45)]' : ''
              }`}
              style={{
                transform: `scaleX(${Math.max(0.02, displayRatio)})`,
                background: visualReady
                  ? 'linear-gradient(90deg, #10b981 0%, #34d399 100%)'
                  : 'linear-gradient(90deg, #38bdf8 0%, #f59e0b 65%, #34d399 100%)',
              }}
            />
          </div>
          <div className="flex items-center justify-between gap-2 text-[11px] text-[#cbd5e1]">
            <span className="flex items-center gap-1.5 truncate">
              {visualReady && (
                <ShieldCheck className="w-3.5 h-3.5 text-[#34d399] shrink-0" aria-hidden="true" />
              )}
              <span className="truncate">{statusText}</span>
            </span>
            <span
              className={`font-mono-num font-bold tabular-nums shrink-0 transition-colors duration-300 ${
                visualReady ? 'text-[#34d399]' : 'text-[#F5A623]'
              }`}
            >
              {displayPercent}%
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
