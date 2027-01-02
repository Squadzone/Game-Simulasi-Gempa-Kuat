import { useEffect } from 'react';
import {
  Activity,
  AlertTriangle,
  Award,
  BookOpen,
  Building2,
  Check,
  Clock,
  Compass,
  Flashlight,
  GraduationCap,
  Home,
  Moon,
  Mountain,
  Play,
  Shield,
  Shuffle,
  Sun,
  Timer,
  Waves,
  X,
} from 'lucide-react';
import {
  CHALLENGE_MODES,
  MAGNITUDE_PRESETS,
  STUDENT_GRADES,
  formatTimeMMSS,
  type ChallengeMode,
  type StudentGrade,
} from '../game/earthquakeEngine';
import type { HouseLightingMode } from '../game/houseEngine';
import {
  TSUNAMI_MAGNITUDE_LIST,
  TSUNAMI_MAGNITUDE_PRESETS,
  getActiveTsunamiObstacles,
  getTsunamiPreset,
} from '../game/tsunamiEngine';
import {
  getTitlePreStartMeta,
  resolveTitleModeFamily,
  type TitleModeFamily,
} from '../game/titleSetupGate';

export interface PreStartOptionModalProps {
  challengeMode: ChallengeMode;
  studentGrade: StudentGrade;
  houseLighting: HouseLightingMode;
  targetMagnitude: number;
  confirmed: boolean;
  onConfirmOption: (family: TitleModeFamily) => void;
  onSelectChallengeMode: (mode: ChallengeMode) => void;
  onSelectStudentGrade: (grade: StudentGrade) => void;
  onSelectHouseLighting?: (lighting: HouseLightingMode) => void;
  onSelectMagnitude: (magnitude: number) => void;
  onClose: () => void;
  onConfirmStart: () => void;
}

export function PreStartOptionModal({
  challengeMode,
  studentGrade,
  houseLighting,
  targetMagnitude,
  confirmed,
  onConfirmOption,
  onSelectChallengeMode,
  onSelectStudentGrade,
  onSelectHouseLighting,
  onSelectMagnitude,
  onClose,
  onConfirmStart,
}: PreStartOptionModalProps) {
  const family = resolveTitleModeFamily(challengeMode);
  const meta = getTitlePreStartMeta(family);
  const quakeModes = CHALLENGE_MODES.filter(
    (item) => item.id !== 'student' && item.id !== 'tsunami' && item.id !== 'house',
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onClose]);

  const HeaderIcon =
    family === 'student'
      ? GraduationCap
      : family === 'tsunami'
        ? Waves
        : family === 'house'
          ? Home
          : Building2;

  return (
    <div
      className="fixed inset-0 z-40 bg-[#07101e]/86 flex items-center justify-center p-3 sm:p-5 pointer-events-auto ui-overlay-enter"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        data-testid="prestart-option-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="prestart-modal-title"
        className="w-full max-w-md sm:max-w-lg k3-panel rounded-2xl overflow-hidden max-h-[92dvh] flex flex-col ui-modal-enter shadow-2xl"
      >
        {/* Header */}
        <div className="bg-[#16263c]/95 px-4 py-3 border-b border-slate-400/25 flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-start gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-[#f59e0b]/18 border border-[#f59e0b]/40 text-[#fbbf24] flex items-center justify-center shrink-0 mt-0.5">
              <HeaderIcon className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h2
                id="prestart-modal-title"
                className="font-display text-lg sm:text-xl font-bold text-[#FFFFFF] leading-tight"
              >
                {meta.modalTitle}
              </h2>
              <p className="text-[11.5px] sm:text-xs text-[#cbd5e1] leading-snug mt-0.5">
                {meta.modalSubtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pilihan opsi"
            className="k3-btn k3-btn-slate w-9 h-9 rounded-lg flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div
          data-scrollable="true"
          className="flex-1 min-h-0 overflow-y-auto touch-pan-y overscroll-contain p-3.5 sm:p-4 flex flex-col gap-3.5"
        >
          {/* Required Option Section */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#cbd5e1]">
                1. {meta.optionName}
              </span>
              <span
                data-testid="prestart-status-badge"
                className={`inline-flex items-center gap-1 text-[10.5px] font-bold px-2 py-0.5 rounded-md border ${
                  confirmed
                    ? 'bg-[#10b981]/18 border-[#10b981]/50 text-[#6ee7b7]'
                    : 'bg-[#f59e0b]/18 border-[#f59e0b]/50 text-[#fde68a]'
                }`}
              >
                {confirmed ? (
                  <>
                    <Check className="w-3 h-3" />
                    Sudah Dipilih
                  </>
                ) : (
                  'Ketuk untuk memilih'
                )}
              </span>
            </div>

            {family === 'quake' && (
              <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Pilih jenis latihan gedung">
                {quakeModes.map((item, idx) => {
                  const isCurrent = challengeMode === item.id;
                  const isConfirmedSelected = confirmed && isCurrent;
                  const SubIcon =
                    item.id === 'time_attack'
                      ? Timer
                      : item.id === 'blackout'
                        ? Flashlight
                        : item.id === 'night_aftershock'
                          ? Moon
                          : item.id === 'random_start'
                            ? Shuffle
                            : Shield;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="radio"
                      aria-checked={isConfirmedSelected}
                      data-testid={`prestart-opt-${item.id}`}
                      onClick={() => {
                        onSelectChallengeMode(item.id);
                        onConfirmOption('quake');
                      }}
                      className={`k3-btn min-h-[62px] px-3 py-2.5 rounded-xl text-left flex flex-col justify-center gap-0.5 cursor-pointer ${
                        idx === 0 ? 'col-span-2' : ''
                      } ${
                        isConfirmedSelected
                          ? 'k3-btn-green font-bold'
                          : isCurrent && !confirmed
                            ? 'k3-btn-blue ring-1 ring-dashed ring-[#fbbf24]/60'
                            : 'k3-btn-slate'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 w-full">
                        <span className="text-xs sm:text-[13px] font-bold leading-tight inline-flex items-center gap-1.5">
                          <SubIcon
                            className={`w-4 h-4 shrink-0 ${
                              isConfirmedSelected ? 'text-[#052e23]' : 'text-[#fbbf24]'
                            }`}
                          />
                          {item.label}
                        </span>
                        {isConfirmedSelected ? (
                          <Check className="w-4 h-4 shrink-0 text-[#052e23]" />
                        ) : isCurrent && !confirmed ? (
                          <span className="text-[9.5px] font-mono-num uppercase text-[#fde68a]">
                            Standar
                          </span>
                        ) : null}
                      </div>
                      <div
                        className={`text-[11px] leading-snug ${
                          isConfirmedSelected ? 'text-[#052e23]/85 font-semibold' : 'text-[#cbd5e1]/85'
                        }`}
                      >
                        {item.shortDesc}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {family === 'student' && (
              <div className="flex flex-col gap-2" role="radiogroup" aria-label="Pilih jenjang sekolah">
                {STUDENT_GRADES.map((g) => {
                  const isCurrent = studentGrade === g.id;
                  const isConfirmedSelected = confirmed && isCurrent;
                  const GradeIcon = g.id === 'sd' ? BookOpen : g.id === 'smp' ? Compass : Award;
                  return (
                    <button
                      key={g.id}
                      type="button"
                      role="radio"
                      aria-checked={isConfirmedSelected}
                      data-testid={`prestart-opt-${g.id}`}
                      onClick={() => {
                        onSelectStudentGrade(g.id);
                        onConfirmOption('student');
                      }}
                      className={`k3-btn min-h-[64px] px-3.5 py-2.5 rounded-xl text-left flex items-center justify-between gap-3 cursor-pointer ${
                        isConfirmedSelected
                          ? 'k3-btn-amber font-bold'
                          : isCurrent && !confirmed
                            ? 'k3-btn-blue ring-1 ring-dashed ring-[#fbbf24]/60'
                            : 'k3-btn-slate'
                      }`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span
                          className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                            isConfirmedSelected
                              ? 'bg-[#0f172a]/15 text-[#0f172a]'
                              : 'bg-[#10b981]/15 text-[#6ee7b7]'
                          }`}
                        >
                          <GradeIcon className="w-4.5 h-4.5" />
                        </span>
                        <div className="min-w-0">
                          <div className="text-sm font-extrabold leading-tight">
                            {g.label}
                          </div>
                          <div
                            className={`text-[11px] leading-snug mt-0.5 ${
                              isConfirmedSelected ? 'text-[#0f172a]/85 font-semibold' : 'text-[#cbd5e1]/85'
                            }`}
                          >
                            {g.description}
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        {isConfirmedSelected && <Check className="w-4 h-4 text-[#0f172a]" />}
                        <span
                          className={`text-[10.5px] font-mono-num inline-flex items-center gap-1 ${
                            isConfirmedSelected ? 'text-[#0f172a]/80 font-bold' : 'text-[#6ee7b7]'
                          }`}
                        >
                          <Clock className="w-3 h-3" />
                          {formatTimeMMSS(g.speedTargetSec)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {family === 'tsunami' && (
              <div className="flex flex-col gap-2" role="radiogroup" aria-label="Pilih magnitudo tsunami">
                {TSUNAMI_MAGNITUDE_LIST.map((m) => {
                  const p = TSUNAMI_MAGNITUDE_PRESETS[m];
                  const isCurrent = Math.abs(getTsunamiPreset(targetMagnitude).magnitude - m) < 0.25;
                  const isConfirmedSelected = confirmed && isCurrent;
                  const etaMin = p.waveArrivalSec / 60;
                  const etaLabel = Number.isInteger(etaMin)
                    ? `${etaMin} menit`
                    : `${etaMin.toFixed(1).replace('.', ',')} menit`;
                  const obsCount = getActiveTsunamiObstacles(m).length;
                  return (
                    <button
                      key={m}
                      type="button"
                      role="radio"
                      aria-checked={isConfirmedSelected}
                      data-testid={`prestart-opt-${String(m).replace('.', '_')}`}
                      onClick={() => {
                        onSelectMagnitude(m);
                        onConfirmOption('tsunami');
                      }}
                      className={`k3-btn min-h-[64px] px-3.5 py-2.5 rounded-xl text-left flex items-center justify-between gap-3 cursor-pointer ${
                        isConfirmedSelected
                          ? 'k3-btn-amber font-bold'
                          : isCurrent && !confirmed
                            ? 'k3-btn-blue ring-1 ring-dashed ring-[#fbbf24]/60'
                            : 'k3-btn-slate'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Activity
                          className={`w-5 h-5 shrink-0 ${
                            isConfirmedSelected ? 'text-[#0f172a]' : 'text-[#fbbf24]'
                          }`}
                        />
                        <div className="min-w-0">
                          <div className="font-mono-num text-sm font-extrabold leading-tight">
                            {p.label} · Gelombang {etaLabel}
                          </div>
                          <div
                            className={`text-[11px] leading-snug mt-0.5 flex flex-wrap items-center gap-x-2.5 ${
                              isConfirmedSelected ? 'text-[#0f172a]/85 font-semibold' : 'text-[#cbd5e1]/85'
                            }`}
                          >
                            <span className="inline-flex items-center gap-1">
                              <AlertTriangle className="w-3 h-3" />
                              {obsCount} Rintangan
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Mountain className="w-3 h-3" />
                              Bukit ≥ {p.safeElevationM} m
                            </span>
                          </div>
                        </div>
                      </div>
                      {isConfirmedSelected && <Check className="w-4 h-4 shrink-0 text-[#0f172a]" />}
                    </button>
                  );
                })}
              </div>
            )}

            {family === 'house' && (
              <div className="grid grid-cols-2 gap-2.5" role="radiogroup" aria-label="Pilih waktu pencahayaan rumah">
                {(
                  [
                    {
                      id: 'day' as const,
                      label: 'Siang Hari',
                      desc: 'Cahaya alami terang, mudah memantau ruangan.',
                      Icon: Sun,
                    },
                    {
                      id: 'night' as const,
                      label: 'Malam Hari',
                      desc: 'Suasana gelap, siap pakai senter saat listrik padam.',
                      Icon: Moon,
                    },
                  ] as const
                ).map(({ id, label, desc, Icon }) => {
                  const isCurrent = houseLighting === id;
                  const isConfirmedSelected = confirmed && isCurrent;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="radio"
                      aria-checked={isConfirmedSelected}
                      data-testid={`prestart-opt-${id}`}
                      onClick={() => {
                        onSelectHouseLighting?.(id);
                        onConfirmOption('house');
                      }}
                      className={`k3-btn min-h-[104px] px-3 py-3 rounded-xl text-center flex flex-col items-center justify-center gap-1.5 cursor-pointer ${
                        isConfirmedSelected
                          ? 'k3-btn-amber font-bold'
                          : isCurrent && !confirmed
                            ? 'k3-btn-blue ring-1 ring-dashed ring-[#fbbf24]/60'
                            : 'k3-btn-slate'
                      }`}
                    >
                      <span
                        className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                          isConfirmedSelected
                            ? 'bg-[#0f172a]/15 text-[#0f172a]'
                            : id === 'day'
                              ? 'bg-[#f59e0b]/18 text-[#fbbf24]'
                              : 'bg-[#818cf8]/18 text-[#c7d2fe]'
                        }`}
                      >
                        <Icon className="w-5 h-5" />
                      </span>
                      <div className="text-sm font-extrabold leading-tight inline-flex items-center gap-1">
                        {label}
                        {isConfirmedSelected && <Check className="w-4 h-4" />}
                      </div>
                      <div
                        className={`text-[11px] leading-snug ${
                          isConfirmedSelected ? 'text-[#0f172a]/85 font-semibold' : 'text-[#cbd5e1]/85'
                        }`}
                      >
                        {desc}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Quick Magnitude Check (for non-Tsunami modes) */}
          {family !== 'tsunami' && (
            <div className="pt-2 border-t border-slate-400/20">
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#cbd5e1]">
                  2. Kekuatan Gempa (Opsional Ubah)
                </span>
                <span className="font-mono-num text-[11px] font-bold text-[#fbbf24]">
                  M {targetMagnitude.toFixed(1)}
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1.5" role="radiogroup" aria-label="Pilih magnitudo cepat">
                {MAGNITUDE_PRESETS.map((preset) => {
                  const active = Math.abs(targetMagnitude - preset.value) < 0.05;
                  return (
                    <button
                      key={preset.value}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => onSelectMagnitude(preset.value)}
                      className={`k3-btn min-h-[48px] px-1.5 py-1.5 rounded-lg text-center flex flex-col items-center justify-center cursor-pointer ${
                        active ? 'k3-btn-amber font-bold' : 'k3-btn-blue'
                      }`}
                    >
                      <span className="font-mono-num text-xs font-extrabold leading-tight">
                        {preset.label}
                      </span>
                      <span
                        className={`text-[10px] leading-tight mt-0.5 ${
                          active ? 'text-[#0f172a]/80 font-semibold' : 'text-[#94a3b8]'
                        }`}
                      >
                        {preset.difficulty}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Sticky Footer */}
        <div className="shrink-0 border-t border-slate-400/25 bg-[#0f1b2d] px-3.5 py-3 flex items-center gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="k3-btn k3-btn-slate min-h-[48px] px-4 rounded-xl text-xs sm:text-sm font-semibold cursor-pointer shrink-0"
          >
            Kembali
          </button>
          <button
            type="button"
            data-testid="prestart-confirm-start"
            disabled={!confirmed}
            onClick={onConfirmStart}
            className={`k3-btn flex-1 min-h-[48px] px-4 rounded-xl text-sm font-bold flex items-center justify-center gap-2 ${
              confirmed
                ? 'k3-btn-green cursor-pointer'
                : 'k3-btn-slate opacity-60 cursor-not-allowed'
            }`}
          >
            {confirmed && <Play className="w-4 h-4 fill-current shrink-0" />}
            <span>{confirmed ? 'Mulai Simulasi' : `Pilih ${meta.optionName} Dulu`}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
