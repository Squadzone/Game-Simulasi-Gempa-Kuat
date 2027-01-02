import type { RunStats } from './earthquakeEngine';

export interface AdaptiveQuizQuestion {
  id: string;
  tag: string;
  question: string;
  options: readonly string[];
  correctIndex: number;
  explanation: string;
}

/**
 * Generates up to 3 concise post-run evaluation questions targeted directly at
 * the mistakes recorded in RunStats (falling back to mastery reinforcement when
 * the player completed every safety step cleanly).
 */
export function buildAdaptivePostRunQuiz(stats: RunStats): AdaptiveQuizQuestion[] {
  const pool: AdaptiveQuizQuestion[] = [];
  const checklist = stats.checklist;
  const missedHazards = (stats.hazardMap ?? []).filter((h) => !h.cleared);

  if (!checklist.dropCoverHold) {
    pool.push({
      id: 'err_drop_cover',
      tag: 'Perlindungan Awal',
      question: 'Apa tindakan paling aman saat gempa kuat mulai di dalam ruangan?',
      options: [
        'Langsung lari ke pintu keluar',
        'Merunduk, berlindung di bawah meja kokoh, dan bertahan',
        'Berdiri dekat jendela kaca untuk melihat keluar',
      ],
      correctIndex: 1,
      explanation: 'Banyak cedera terjadi akibat benda jatuh atau kaca pecah saat berlari di tengah guncangan.',
    });
  }

  if (!checklist.stayedInsideDuringPeak) {
    pool.push({
      id: 'err_stayed_inside',
      tag: 'Keluar Saat Puncak',
      question: 'Mengapa tidak boleh keluar ruangan saat guncangan sedang memuncak?',
      options: [
        'Risiko jatuh dan tertimpa plafon atau pecahan kaca sangat tinggi',
        'Udara luar langsung beracun saat gempa',
        'Pintu darurat hanya terbuka di malam hari',
      ],
      correctIndex: 0,
      explanation: 'Tetap di bawah meja kokoh sampai guncangan reda, baru bergerak ke jalur evakuasi.',
    });
  }

  if (!checklist.avoidedElevator) {
    pool.push({
      id: 'err_elevator',
      tag: 'Bahaya Lift',
      question: 'Mengapa lift dilarang dipakai saat dan sesudah gempa?',
      options: [
        'Lift terlalu lambat dibanding tangga',
        'Listrik bisa padam dan membuat penumpang terjebak saat susulan',
        'Lift hanya boleh dipakai petugas keamanan',
      ],
      correctIndex: 1,
      explanation: 'Gunakan tangga darurat hijau sampai gedung dinyatakan aman oleh petugas.',
    });
  }

  if (!checklist.protectedDuringAftershock) {
    pool.push({
      id: 'err_aftershock',
      tag: 'Gempa Susulan',
      question: 'Apa langkah aman saat gempa susulan terjadi di koridor atau tangga?',
      options: [
        'Lompat menuruni anak tangga supaya cepat',
        'Merunduk dekat dinding kokoh dan lindungi kepala',
        'Berdiri di tengah ruangan di bawah lampu gantung',
      ],
      correctIndex: 1,
      explanation: 'Susulan bisa menjatuhkan plafon atau kaca retak. Merapat ke dinding kokoh dan lindungi kepala.',
    });
  }

  if (missedHazards.length > 0 || !checklist.neutralizedHazards) {
    const hasElectric = missedHazards.some((h) => h.kind === 'electric');
    const hasGasOrFire = missedHazards.some((h) => h.kind === 'gas' || h.kind === 'fire');
    if (hasElectric) {
      pool.push({
        id: 'err_electric_hazard',
        tag: 'Bahaya Listrik',
        question: 'Apa langkah tepat saat melihat percikan listrik atau kabel putus?',
        options: [
          'Matikan panel MCB bila aman dijangkau dan jauhi genangan air',
          'Siram percikan listrik dengan air',
          'Injak kabel sambil berlari cepat',
        ],
        correctIndex: 0,
        explanation: 'Air menghantarkan listrik. Putus daya di panel MCB atau hindari area percikan.',
      });
    } else if (hasGasOrFire) {
      pool.push({
        id: 'err_gas_fire',
        tag: 'Gas & Api',
        question: 'Apa tindakan tepat saat mencium bau gas atau melihat kompor menyala?',
        options: [
          'Nyalakan sakelar lampu untuk memeriksa',
          'Tutup katup gas tanpa memicu percikan api, lalu evakuasi',
          'Tunggu semua orang keluar dulu baru tutup gas',
        ],
        correctIndex: 1,
        explanation: 'Sakelar listrik bisa memicu percikan api. Tutup katup gas segera lalu keluar.',
      });
    } else {
      pool.push({
        id: 'err_hazards_general',
        tag: 'Jalur Berasap',
        question: 'Bagaimana cara aman melintasi koridor yang dipenuhi asap tebal?',
        options: [
          'Berdiri tegak sambil menarik napas dalam',
          'Membungkuk atau merangkak rendah sambil menutup hidung dan mulut',
          'Buka semua pintu agar asap menyebar',
        ],
        correctIndex: 1,
        explanation: 'Asap panas naik ke atas, sehingga udara lebih bersih berada dekat lantai.',
      });
    }
  }

  if (stats.npcsTotal > 0 && stats.npcsSaved < stats.npcsTotal) {
    const mode = stats.challengeMode;
    const isTsunami = mode === 'tsunami';
    const isHouse = mode === 'house';
    const isStudent = mode === 'student';
    pool.push({
      id: 'err_npcs_missed',
      tag: isTsunami
        ? `Warga Tersisa (${stats.npcsSaved}/${stats.npcsTotal})`
        : isHouse
          ? `Keluarga Tersisa (${stats.npcsSaved}/${stats.npcsTotal})`
          : isStudent
            ? `Teman Tersisa (${stats.npcsSaved}/${stats.npcsTotal})`
            : `Rekan Tersisa (${stats.npcsSaved}/${stats.npcsTotal})`,
      question: isTsunami
        ? 'Apa sikap tepat saat melihat warga pesisir panik di jalur menuju bukit?'
        : isHouse
          ? 'Apa sikap tepat saat anggota keluarga masih panik atau tertinggal di dalam rumah?'
          : isStudent
            ? 'Apa sikap tepat saat melihat teman sekelas panik di jalur koridor?'
            : 'Apa sikap tepat saat melihat rekan panik atau cedera di jalur aman?',
      options: isTsunami
        ? [
            'Tinggalkan tanpa memberi peringatan',
            'Ajak singkat ikut naik ke Bukit Aman melalui jalur hijau',
            'Minta menunggu di pinggir pantai sampai sirene mati',
          ]
        : isHouse
          ? [
              'Keluar sendiri tanpa mengecek kamar lain',
              'Dampingi perlahan menuju halaman terbuka bebas kaca dan kabel',
              'Minta menunggu di dekat lemari besar',
            ]
          : isStudent
            ? [
                'Tinggalkan tanpa melapor ke guru',
                'Tenangkan singkat, ajak menuju lapangan Titik Kumpul, atau lapor ke guru',
                'Minta menunggu di dekat jendela kaca kelas',
              ]
            : [
                'Tinggalkan tanpa melapor ke siapa pun',
                'Tenangkan singkat, ajak ke tangga darurat, atau lapor posisinya',
                'Suruh menunggu di dekat jendela kaca',
              ],
      correctIndex: 1,
      explanation: 'Komunikasi tenang mencegah kepanikan dan memastikan semua orang terdata selamat.',
    });
  }

  if (!checklist.reachedAssemblyPoint || !stats.completed) {
    const isTsunami = stats.challengeMode === 'tsunami';
    const isHouse = stats.challengeMode === 'house';
    pool.push({
      id: 'err_assembly_point',
      tag: isTsunami ? 'Bukit Aman' : 'Titik Kumpul',
      question: isTsunami
        ? 'Mengapa warga harus segera berkumpul di Bukit Aman setelah gempa kuat di pesisir?'
        : isHouse
          ? 'Mengapa keluarga harus berkumpul di halaman terbuka setelah keluar rumah?'
          : 'Mengapa harus berkumpul di Titik Kumpul terbuka setelah keluar gedung?',
      options: isTsunami
        ? [
            'Elevasi tinggi melindungi dari terjangan gelombang tsunami dan susulan',
            'Karena sinyal ponsel hanya aktif di puncak bukit',
            'Agar bisa segera kembali ke pantai 2 menit kemudian',
          ]
        : [
            'Aman dari reruntuhan susulan dan mudah didata',
            'Sinyal ponsel hanya ada di Titik Kumpul',
            'Agar cepat kembali masuk mengambil barang',
          ],
      correctIndex: 0,
      explanation: isTsunami
        ? 'Dataran tinggi minimal 20 meter aman dari rendaman gelombang tsunami hingga peringatan resmi dicabut.'
        : 'Area terbuka jauh dari bangunan, pohon, dan tiang listrik melindungi dari susulan.',
    });
  }

  // Fallback mastery reinforcement questions if player made fewer than 3 mistakes
  const mastery: AdaptiveQuizQuestion[] = [
    {
      id: 'mastery_go_bag',
      tag: 'Tas Siaga',
      question: 'Barang apa yang wajib diprioritaskan dalam Tas Siaga Bencana?',
      options: [
        'Air minum, senter, peluit, kotak P3K, dan salinan dokumen penting',
        'Laptop kerja, album foto berat, dan koleksi buku',
        'Peralatan dapur logam berukuran besar',
      ],
      correctIndex: 0,
      explanation: 'Tas Siaga harus ringan dan berisi kebutuhan dasar, komunikasi darurat, serta dokumen penting.',
    },
    {
      id: 'mastery_tsunami',
      tag: 'Tanda Tsunami',
      question: 'Jika gempa besar di pantai membuat air laut surut jauh, apa tindakan wajib?',
      options: [
        'Mendekati pantai untuk mengambil ikan dan memotret',
        'Segera lari ke bukit atau tempat tinggi tanpa menunggu sirine',
        'Tetap di rumah lantai dasar dekat bibir pantai',
      ],
      correctIndex: 1,
      explanation: 'Air laut surut tajam setelah gempa kuat adalah tanda tsunami akan segera datang.',
    },
    {
      id: 'mastery_after_quake',
      tag: 'Pasca-Gempa',
      question: 'Kapan penghuni boleh kembali masuk ke dalam gedung setelah gempa kuat?',
      options: [
        '5 menit setelah guncangan pertama berhenti',
        'Setelah petugas memeriksa dan menyatakan struktur gedung aman',
        'Segera setelah listrik gedung menyala lagi',
      ],
      correctIndex: 1,
      explanation: 'Retakan tersembunyi dan gempa susulan tetap bisa meruntuhkan gedung meski listrik menyala.',
    },
  ];

  for (const q of mastery) {
    if (pool.length >= 3) break;
    if (!pool.some((p) => p.id === q.id)) {
      pool.push(q);
    }
  }

  return pool.slice(0, 3);
}
