import {
  getChallengeModeConfig,
  getStudentGradeConfig,
  type ChallengeMode,
  type StudentGrade,
} from './earthquakeEngine';
import type { HouseLightingMode } from './houseEngine';
import { getTsunamiPreset } from './tsunamiEngine';

export type TitleModeFamily = 'quake' | 'student' | 'tsunami' | 'house';

export type TitleOptionConfirmedMap = Record<TitleModeFamily, boolean>;

export interface TitlePreStartMeta {
  family: TitleModeFamily;
  modalTitle: string;
  modalSubtitle: string;
  optionName: string;
  pendingHint: string;
}

export function createInitialTitleOptionConfirmed(): TitleOptionConfirmedMap {
  return {
    quake: false,
    student: false,
    tsunami: false,
    house: false,
  };
}

export function resolveTitleModeFamily(challengeMode: ChallengeMode): TitleModeFamily {
  if (challengeMode === 'student') return 'student';
  if (challengeMode === 'tsunami') return 'tsunami';
  if (challengeMode === 'house') return 'house';
  return 'quake';
}

export function markTitleOptionConfirmed(
  map: TitleOptionConfirmedMap,
  family: TitleModeFamily,
): TitleOptionConfirmedMap {
  if (map[family]) return map;
  return { ...map, [family]: true };
}

export function needsPreStartOptionModal(
  map: TitleOptionConfirmedMap,
  challengeMode: ChallengeMode,
): boolean {
  const family = resolveTitleModeFamily(challengeMode);
  return !map[family];
}

export function getTitlePreStartMeta(family: TitleModeFamily): TitlePreStartMeta {
  switch (family) {
    case 'student':
      return {
        family: 'student',
        modalTitle: 'Pilih Jenjang Sekolah Dulu',
        modalSubtitle: 'Tentukan jenjang pelajar (SD, SMP, atau SMA) dan magnitudo sebelum simulasi dimulai.',
        optionName: 'Jenjang Sekolah',
        pendingHint: 'Pilih jenjang SD / SMP / SMA dulu',
      };
    case 'tsunami':
      return {
        family: 'tsunami',
        modalTitle: 'Pilih Skala Tsunami Dulu',
        modalSubtitle: 'Tentukan kekuatan gempa & jumlah rintangan jalur pantai ke bukit sebelum mulai.',
        optionName: 'Skala Tsunami',
        pendingHint: 'Pilih skala magnitudo tsunami dulu',
      };
    case 'house':
      return {
        family: 'house',
        modalTitle: 'Pilih Waktu Siang atau Malam',
        modalSubtitle: 'Tentukan kondisi pencahayaan rumah dan magnitudo sebelum menyiapkan tas siaga.',
        optionName: 'Waktu Pencahayaan',
        pendingHint: 'Pilih pencahayaan Siang / Malam dulu',
      };
    case 'quake':
    default:
      return {
        family: 'quake',
        modalTitle: 'Pilih Jenis Latihan Dulu',
        modalSubtitle: 'Tentukan jenis latihan gedung 5 lantai dan kekuatan magnitudo sebelum mulai.',
        optionName: 'Jenis Latihan',
        pendingHint: 'Pilih jenis latihan gedung dulu',
      };
  }
}

export function getTitleActiveSummary(params: {
  challengeMode: ChallengeMode;
  studentGrade: StudentGrade;
  houseLighting: HouseLightingMode;
  targetMagnitude: number;
  confirmed: boolean;
}): string {
  const family = resolveTitleModeFamily(params.challengeMode);
  if (!params.confirmed) {
    return getTitlePreStartMeta(family).pendingHint;
  }
  const magText = `M ${params.targetMagnitude.toFixed(1)}`;
  if (family === 'student') {
    const grade = getStudentGradeConfig(params.studentGrade);
    return `Sekolah ${grade.shortLabel} · ${magText}`;
  }
  if (family === 'tsunami') {
    const preset = getTsunamiPreset(params.targetMagnitude);
    return `Tsunami ${preset.label}`;
  }
  if (family === 'house') {
    const lightText = params.houseLighting === 'night' ? 'Malam' : 'Siang';
    return `Rumah ${lightText} · ${magText}`;
  }
  const cfg = getChallengeModeConfig(params.challengeMode);
  return `${cfg.label} · ${magText}`;
}
