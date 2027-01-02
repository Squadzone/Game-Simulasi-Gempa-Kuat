export type StructuralCondition = 'safe' | 'minor_repair' | 'unsafe';

export type StructuralVerdict = 'layak' | 'waspada' | 'terlarang';

export interface StructuralCheckItem {
  id: string;
  zoneName: string;
  elementTag: string;
  observation: string;
  expectedCondition: StructuralCondition;
  explanation: string;
}

export interface StructuralInspectionSummary {
  inspectedCount: number;
  totalCount: number;
  correctCount: number;
  accuracyPct: number;
  completedAll: boolean;
  verdict: StructuralVerdict;
  verdictTitle: string;
  verdictSummary: string;
  nextActionSteps: readonly string[];
}

export interface StructuralConditionStyle {
  label: string;
  shortLabel: string;
  borderColor: string;
  bgColor: string;
  textColor: string;
}

export const SCHOOL_STRUCTURAL_CHECKS: readonly StructuralCheckItem[] = [
  {
    id: 'kolom_teras',
    zoneName: 'Kolom Beton Teras Sekolah',
    elementTag: 'Struktur Utama',
    observation:
      'Muncul retak miring menyilang (pola huruf X) selebar lebih dari 5 mm dan beton terkelupas hingga besi tulangan terlihat.',
    expectedCondition: 'unsafe',
    explanation:
      'Retak diagonal pada kolom beton adalah tanda kerusakan penopang utama gedung. Area harus dipasangi garis larangan masuk dan dilaporkan ke guru atau BPBD.',
  },
  {
    id: 'dinding_plester',
    zoneName: 'Dinding Sekat Ruang Kelas',
    elementTag: 'Dinding Non-Struktur',
    observation:
      'Hanya tampak retak rambut tipis pada cat plesteran, permukaan dinding tetap tegak, dan bata tidak retak tembus.',
    expectedCondition: 'minor_repair',
    explanation:
      'Retak halus di lapisan plester tidak melemahkan struktur utama bangunan. Cukup tandai bagian cat yang retak untuk perbaikan ringan dan bersihkan serbuknya.',
  },
  {
    id: 'plafon_lampu',
    zoneName: 'Plafon Gypsum & Lampu Kelas',
    elementTag: 'Elemen Atas',
    observation:
      'Satu lembar plafon melengkung turun sekitar 15 cm dan pengait lampu gantung miring tepat di atas meja belajar.',
    expectedCondition: 'unsafe',
    explanation:
      'Plafon kendur dan lampu gantung rawan jatuh mendadak saat gempa susulan. Siswa dilarang duduk di bawahnya sebelum dilepas atau diperbaiki petugas.',
  },
  {
    id: 'pintu_selasar',
    zoneName: 'Kusen Pintu & Selasar Keluar',
    elementTag: 'Jalur Evakuasi',
    observation:
      'Daun pintu terbuka penuh tanpa macet, lantai selasar tetap rata, dan tidak ada pecahan kaca menghalangi lintasan.',
    expectedCondition: 'safe',
    explanation:
      'Pintu yang lancar dibuka menandakan rangka ruang tidak mengalami pergeseran berat. Jalur ini aman dilalui petugas untuk pemeriksaan lanjutan.',
  },
  {
    id: 'panel_listrik',
    zoneName: 'Panel Listrik & Stopkontak',
    elementTag: 'Utilitas Listrik',
    observation:
      'Sakelar utama sudah diputus, tidak ada bau kabel terbakar atau percikan api, namun pintu kotak panel masih terbuka.',
    expectedCondition: 'minor_repair',
    explanation:
      'Aliran listrik sudah diputus sehingga aman sementara, tetapi teknisi atau guru wajib memeriksa sambungan dan menutup panel sebelum listrik dinyalakan kembali.',
  },
];

export function getStructuralConditionStyle(
  condition: StructuralCondition,
  colorblindMode = false,
): StructuralConditionStyle {
  if (condition === 'safe') {
    return colorblindMode
      ? {
          label: 'Aman Dipakai',
          shortLabel: 'Aman',
          borderColor: '#56b4e9',
          bgColor: 'rgba(86, 180, 233, 0.18)',
          textColor: '#bae6fd',
        }
      : {
          label: 'Aman Dipakai',
          shortLabel: 'Aman',
          borderColor: '#10b981',
          bgColor: 'rgba(16, 185, 129, 0.18)',
          textColor: '#6ee7b7',
        };
  }

  if (condition === 'minor_repair') {
    return colorblindMode
      ? {
          label: 'Perlu Perbaikan Ringan',
          shortLabel: 'Perbaikan Ringan',
          borderColor: '#f0e442',
          bgColor: 'rgba(240, 228, 66, 0.18)',
          textColor: '#fef08a',
        }
      : {
          label: 'Perlu Perbaikan Ringan',
          shortLabel: 'Perbaikan Ringan',
          borderColor: '#f59e0b',
          bgColor: 'rgba(245, 158, 11, 0.18)',
          textColor: '#fde68a',
        };
  }

  return colorblindMode
    ? {
        label: 'Bahaya — Jangan Masuk',
        shortLabel: 'Bahaya',
        borderColor: '#d55e00',
        bgColor: 'rgba(213, 94, 0, 0.22)',
        textColor: '#fed7aa',
      }
    : {
        label: 'Bahaya — Jangan Masuk',
        shortLabel: 'Bahaya',
        borderColor: '#ef4444',
        bgColor: 'rgba(239, 68, 68, 0.2)',
        textColor: '#fecaca',
      };
}

export function evaluateStructuralInspection(
  answers: Record<string, StructuralCondition | undefined>,
  checks: readonly StructuralCheckItem[] = SCHOOL_STRUCTURAL_CHECKS,
): StructuralInspectionSummary {
  const totalCount = checks.length;
  let inspectedCount = 0;
  let correctCount = 0;

  for (let i = 0; i < totalCount; i++) {
    const item = checks[i];
    const picked = answers[item.id];
    if (picked) {
      inspectedCount += 1;
      if (picked === item.expectedCondition) {
        correctCount += 1;
      }
    }
  }

  const completedAll = totalCount > 0 && inspectedCount === totalCount;
  const accuracyPct = totalCount > 0 ? Math.round((correctCount / totalCount) * 100) : 0;

  const hasUnsafeFinding = checks.some(
    (c) =>
      c.expectedCondition === 'unsafe' &&
      (answers[c.id] === 'unsafe' || !completedAll),
  );

  let verdict: StructuralVerdict = 'waspada';
  let verdictTitle = 'Tunggu Pemeriksaan Guru & Petugas';
  let verdictSummary =
    'Selesaikan kelima titik pemeriksaan struktur sekolah untuk memastikan siswa tidak kembali ke ruangan yang berbahaya.';

  if (completedAll) {
    if (accuracyPct === 100) {
      verdict = hasUnsafeFinding ? 'terlarang' : 'layak';
      verdictTitle = hasUnsafeFinding
        ? 'Gedung Dilarang Dimasuki — Pasang Garis Aman'
        : 'Struktur Terverifikasi Layak — Tetap Pantau Berkala';
      verdictSummary = hasUnsafeFinding
        ? 'Seluruh 5 titik berhasil dinilai tepat! Karena ada retak miring di kolom teras dan plafon kendur, siswa tetap di lapangan terbuka sampai tim teknis menyatakan aman.'
        : 'Seluruh titik berhasil dinilai tepat dan tidak ditemukan kerusakan struktural berbahaya. Tetap ikuti arahan guru dan petugas sebelum masuk kembali.';
    } else if (accuracyPct >= 60) {
      verdict = 'waspada';
      verdictTitle = 'Waspada — Tetap di Titik Kumpul Sekolah';
      verdictSummary =
        'Sebagian titik sudah dinilai benar, tetapi masih ada bagian berisiko yang terlewat. Jangan kembali mengambil tas sebelum guru dan teknisi memeriksa ulang bangunan.';
    } else {
      verdict = 'terlarang';
      verdictTitle = 'Perlu Ulang Penilaian Struktur — Jangan Masuk Kelas';
      verdictSummary =
        'Beberapa kerusakan serius berisiko dianggap aman. Pelajari kembali perbedaan retak rambut plester dan retak miring kolom agar tidak salah menilai gedung.';
    }
  }

  const nextActionSteps = [
    'Tetap berkumpul di halaman sekolah dan jangan kembali mengambil tas ke dalam kelas.',
    'Laporkan titik retak kolom atau plafon kendur kepada guru piket dan petugas BPBD.',
    'Biarkan aliran listrik tetap mati hingga kotak panel diperiksa oleh teknisi sekolah.',
  ];

  return {
    inspectedCount,
    totalCount,
    correctCount,
    accuracyPct,
    completedAll,
    verdict,
    verdictTitle,
    verdictSummary,
    nextActionSteps,
  };
}
