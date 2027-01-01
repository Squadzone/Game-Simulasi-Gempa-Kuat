import { useEffect, useState } from 'react';
import { AlertTriangle, LogOut, ShieldAlert, X } from 'lucide-react';

export type ExitConfirmSource = 'paused' | 'result';

interface ReturnMenuConfirmModalProps {
  source: ExitConfirmSource;
  modeLabel?: string;
  onCancel: () => void;
  onConfirm: () => void;
}

const FINAL_CONFIRM_LOCK_MS = 450;

export default function ReturnMenuConfirmModal({
  source,
  modeLabel,
  onCancel,
  onConfirm,
}: ReturnMenuConfirmModalProps) {
  const [step, setStep] = useState<1 | 2>(1);
  const [finalReady, setFinalReady] = useState(false);

  // Guard against accidental rapid double-click bypassing step 2
  useEffect(() => {
    if (step !== 2) {
      setFinalReady(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setFinalReady(true);
    }, FINAL_CONFIRM_LOCK_MS);
    return () => window.clearTimeout(timer);
  }, [step]);

  // Capture Escape so underlying scenes do not unpause while canceling this modal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onCancel]);

  const isPaused = source === 'paused';
  const isStepTwo = step === 2;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#050b16]/82 backdrop-blur-[4px] flex items-center justify-center p-4 pointer-events-auto ui-overlay-enter"
      onClick={onCancel}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="exit-confirm-title"
        aria-describedby="exit-confirm-desc"
        data-testid="exit-confirm-modal"
        data-step={step}
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-sm max-h-[92dvh] overflow-y-auto k3-panel rounded-xl ui-modal-enter border ${
          isStepTwo ? 'border-rose-400/55' : 'border-amber-400/45'
        }`}
      >
        {/* Header */}
        <div
          className={`px-4 py-3.5 border-b border-slate-400/25 flex items-start justify-between gap-3 ${
            isStepTwo ? 'bg-[#33161f]/90' : 'bg-[#1f293c]/95'
          }`}
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <span
              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 border ${
                isStepTwo
                  ? 'bg-rose-500/20 text-rose-300 border-rose-400/40'
                  : 'bg-amber-500/20 text-amber-300 border-amber-400/40'
              }`}
            >
              {isStepTwo ? (
                <ShieldAlert className="w-4 h-4" />
              ) : (
                <AlertTriangle className="w-4 h-4" />
              )}
            </span>
            <div className="min-w-0">
              <div
                className={`text-[10px] font-bold uppercase tracking-wider ${
                  isStepTwo ? 'text-rose-300' : 'text-amber-300'
                }`}
              >
                {isStepTwo ? 'Konfirmasi Akhir · Langkah 2/2' : 'Konfirmasi Keluar · Langkah 1/2'}
              </div>
              <h3
                id="exit-confirm-title"
                className="font-display text-lg sm:text-xl font-bold text-white leading-tight mt-0.5"
              >
                {isStepTwo ? 'Benar-benar Yakin Keluar?' : 'Kembali ke Menu Utama?'}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Tutup konfirmasi keluar"
            className="w-7 h-7 rounded-md bg-slate-800/70 hover:bg-slate-700/80 text-slate-300 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 flex flex-col gap-3.5 text-left">
          {/* 2-Step Indicator */}
          <div className="grid grid-cols-2 gap-1.5" aria-hidden="true">
            <div className="h-1.5 rounded-sm bg-amber-400" />
            <div
              className={`h-1.5 rounded-sm transition-colors duration-200 ${
                isStepTwo ? 'bg-rose-500' : 'bg-slate-700'
              }`}
            />
          </div>

          <div className="k3-recess rounded-lg px-3.5 py-3 text-xs sm:text-[13px] text-[#E2E8F0] leading-relaxed">
            <p id="exit-confirm-desc">
              {isStepTwo
                ? isPaused
                  ? 'Tindakan ini tidak dapat dibatalkan. Skor sementara, waktu berjalan, dan progres misi saat ini akan hilang.'
                  : 'Pastikan Anda sudah meninjau hasil skor dan evaluasi. Halaman ringkasan akan ditutup dan kembali ke menu utama.'
                : isPaused
                  ? `Simulasi${modeLabel ? ` (${modeLabel})` : ''} sedang dijeda. Progres pada sesi ini akan direset jika Anda keluar ke menu utama.`
                  : 'Anda akan meninggalkan layar hasil simulasi dan kembali ke menu utama.'}
            </p>
          </div>

          {/* Actions */}
          {!isStepTwo ? (
            <div className="grid grid-cols-2 gap-2.5 pt-0.5">
              <button
                type="button"
                data-testid="exit-confirm-cancel"
                onClick={onCancel}
                className="k3-btn k3-btn-blue py-2.5 px-3 text-xs sm:text-sm font-bold rounded-xl cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                data-testid="exit-confirm-next"
                onClick={() => setStep(2)}
                className="k3-btn k3-btn-amber py-2.5 px-3 text-xs sm:text-sm font-bold rounded-xl cursor-pointer"
              >
                Lanjut Konfirmasi
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-2 pt-0.5">
              <button
                type="button"
                data-testid="exit-confirm-cancel"
                onClick={onCancel}
                className="k3-btn k3-btn-green w-full py-2.5 px-4 text-xs sm:text-sm font-bold rounded-xl cursor-pointer"
              >
                Tetap di Sini
              </button>
              <button
                type="button"
                data-testid="exit-confirm-final"
                disabled={!finalReady}
                onClick={onConfirm}
                className="k3-btn k3-btn-red w-full py-2.5 px-4 text-xs sm:text-sm font-bold rounded-xl flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-55 disabled:cursor-wait"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{finalReady ? 'Ya, Kembali ke Menu' : 'Tunggu sebentar...'}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
