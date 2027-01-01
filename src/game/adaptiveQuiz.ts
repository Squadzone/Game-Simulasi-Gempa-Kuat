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
      tag: 'Kesalahan: Perlindungan Awal',
      question: 'Apa tindakan paling aman saat guncangan gempa kuat baru saja dimulai di dalam ruangan?',
      options: [
        'Langsung berlari kencang menuju pintu keluar',
        'Merunduk, berlindung di bawah meja kokoh, dan bertahan (Drop, Cover, Hold On)',
        'Berdiri di dekat jendela kaca untuk melihat keadaan luar',
      ],
      correctIndex: 1,
      explanation: 'Mayoritas cedera terjadi akibat benda jatuh atau kaca pecah saat berlari ketika tanah masih berguncang.',
    });
  }

  if (!checklist.stayedInsideDuringPeak) {
    pool.push({
      id: 'err_stayed_inside',
      tag: 'Kesalahan: Keluar Saat Puncak',
      question: 'Mengapa tidak disarankan keluar ruangan saat guncangan masih berada pada puncaknya?',
      options: [
        'Risiko terjatuh serta tertimpa plafon, pecahan kaca, atau fasad bangunan sangat tinggi',
        'Karena udara di luar ruangan langsung beracun',
        'Karena pintu darurat hanya bisa terbuka pada malam hari',
      ],
      correctIndex: 0,
      explanation: 'Tetap berlindung di bawah meja kokoh sampai guncangan mereda, baru bergerak menuju jalur evakuasi.',
    });
  }

  if (!checklist.avoidedElevator) {
    pool.push({
      id: 'err_elevator',
      tag: 'Kesalahan: Memakai Lift',
      question: 'Mengapa lift dilarang keras digunakan selama dan sesudah gempa bumi?',
      options: [
        'Karena lift terlalu lambat dibanding tangga',
        'Risiko listrik padam, kabel macet, dan terjebak di dalam poros saat gempa susulan',
        'Karena lift hanya boleh dipakai petugas keamanan',
      ],
      correctIndex: 1,
      explanation: 'Selalu gunakan tangga darurat bertanda hijau dan hindari lift hingga struktur gedung dinyatakan aman.',
    });
  }

  if (!checklist.protectedDuringAftershock) {
    pool.push({
      id: 'err_aftershock',
      tag: 'Kesalahan: Gempa Susulan',
      question: 'Jika gempa susulan terjadi saat kamu sudah di koridor atau sedang menuruni tangga, apa langkah terbaik?',
      options: [
        'Lompat menuruni anak tangga supaya cepat sampai',
        'Segera merunduk, merapat ke dinding kokoh/kolom, dan lindungi kepala',
        'Berdiri di tengah ruangan tepat di bawah lampu gantung',
      ],
      correctIndex: 1,
      explanation: 'Gempa susulan bisa meruntuhkan plafon atau kaca yang sudah retak; lindungi kepala di sisi dinding struktural.',
    });
  }

  if (missedHazards.length > 0 || !checklist.neutralizedHazards) {
    const hasElectric = missedHazards.some((h) => h.kind === 'electric');
    const hasGasOrFire = missedHazards.some((h) => h.kind === 'gas' || h.kind === 'fire');
    if (hasElectric) {
      pool.push({
        id: 'err_electric_hazard',
        tag: 'Kesalahan: Bahaya Listrik',
        question: 'Saat melihat percikan listrik atau kabel putus di jalur evakuasi, langkah aman yang tepat adalah?',
        options: [
          'Mematikan panel MCB/listrik bila terjangkau aman dan menjauhi genangan air',
          'Menyiram percikan listrik menggunakan air',
          'Menginjak kabel sambil berlari cepat melewatinya',
        ],
        correctIndex: 0,
        explanation: 'Air menghantarkan arus listrik. Putus sumber daya melalui panel MCB atau hindari radius percikan.',
      });
    } else if (hasGasOrFire) {
      pool.push({
        id: 'err_gas_fire',
        tag: 'Kesalahan: Gas & Kebakaran',
        question: 'Apa urutan tepat ketika menemukan kompor menyala atau bau gas saat evakuasi?',
        options: [
          'Menyalakan sakelar lampu untuk memeriksa kebocoran',
          'Menutup katup gas/kompor tanpa menyalakan percikan api, lalu segera evakuasi',
          'Menunggu hingga semua rekan selesai keluar baru mematikan gas',
        ],
        correctIndex: 1,
        explanation: 'Sakelar listrik dapat memicu percikan yang menyambar gas bocor. Tutup katup dan evakuasi segera.',
      });
    } else {
      pool.push({
        id: 'err_hazards_general',
        tag: 'Kesalahan: Mitigasi Bahaya',
        question: 'Jika jalur evakuasi tertutup asap tebal, bagaimana cara melintasinya dengan lebih aman?',
        options: [
          'Berdiri tegak sambil menarik napas dalam-dalam',
          'Membungkuk atau merangkak rendah di dekat lantai sambil menutup hidung dan mulut',
          'Membuka semua pintu ruangan agar asap menyebar',
        ],
        correctIndex: 1,
        explanation: 'Udara yang lebih bersih dan sejuk berada di dekat lantai karena asap panas naik ke atas.',
      });
    }
  }

  if (stats.npcsTotal > 0 && stats.npcsSaved < stats.npcsTotal) {
    pool.push({
      id: 'err_npcs_missed',
      tag: `Evaluasi: Rekan Tersisa (${stats.npcsSaved}/${stats.npcsTotal})`,
      question: 'Ketika melihat rekan kerja atau teman yang panik atau cedera di jalur aman, apa sikap terbaik?',
      options: [
        'Meninggalkannya tanpa memberi tahu siapa pun',
        'Menenangkan dengan singkat, mengajak ke tangga darurat, atau melapor posisi ke petugas',
        'Menyuruhnya menunggu di dekat jendela kaca sampai tim datang',
      ],
      correctIndex: 1,
      explanation: 'Menjaga komunikasi tenang membantu mengurangi kepanikan massal dan memastikan setiap penghuni terdata.',
    });
  }

  if (!checklist.reachedAssemblyPoint || !stats.completed) {
    pool.push({
      id: 'err_assembly_point',
      tag: 'Evaluasi: Titik Kumpul',
      question: 'Mengapa seluruh penyintas harus berkumpul di Titik Kumpul yang terbuka setelah keluar gedung?',
      options: [
        'Agar mudah terhindar dari reruntuhan susulan dan memudahkan pendataan penghuni',
        'Karena sinyal ponsel hanya tersedia di Titik Kumpul',
        'Agar bisa segera kembali masuk mengambil barang berharga',
      ],
      correctIndex: 0,
      explanation: 'Area terbuka jauh dari bangunan, pohon tinggi, dan tiang listrik melindungi dari gempa susulan serta memudahkan absensi.',
    });
  }

  // Fallback mastery reinforcement questions if player made fewer than 3 mistakes
  const mastery: AdaptiveQuizQuestion[] = [
    {
      id: 'mastery_go_bag',
      tag: 'Penguatan: Tas Siaga',
      question: 'Barang apa yang paling prioritas disimpan dalam Tas Siaga Bencana untuk 72 jam pertama?',
      options: [
        'Air minum, senter, peluit, kotak P3K, dan salinan dokumen penting',
        'Laptop kerja, album foto berat, dan koleksi buku',
        'Peralatan dapur logam berukuran besar',
      ],
      correctIndex: 0,
      explanation: 'Tas Siaga harus ringan dan memuat kebutuhan bertahan hidup dasar, komunikasi darurat, serta identitas penting.',
    },
    {
      id: 'mastery_tsunami',
      tag: 'Penguatan: Peringatan Alami',
      question: 'Jika gempa besar di dekat pantai membuat air laut tiba-tiba surut jauh, apa tindakan wajib?',
      options: [
        'Mendekati pantai untuk mengambil ikan dan memotret',
        'Segera lari ke tempat tinggi/bukit minimal puluhan meter tanpa menunggu sirine',
        'Tetap di dalam rumah lantai dasar dekat bibir pantai',
      ],
      correctIndex: 1,
      explanation: 'Air laut surut tajam setelah gempa kuat adalah tanda bahaya tsunami yang dapat datang dalam hitungan menit.',
    },
    {
      id: 'mastery_after_quake',
      tag: 'Penguatan: Pasca-Gempa',
      question: 'Kapan penghuni boleh kembali masuk ke dalam gedung setelah gempa kuat?',
      options: [
        '5 menit setelah guncangan pertama berhenti',
        'Hanya setelah petugas resmi memeriksa dan menyatakan struktur gedung aman',
        'Segera setelah listrik gedung kembali menyala',
      ],
      correctIndex: 1,
      explanation: 'Retakan struktural tersembunyi dan gempa susulan dapat menyebabkan runtuhan mendadak meskipun listrik sudah hidup.',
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
