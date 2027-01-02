# Simulasi Gempa Kuat

Game simulasi 3D edukasi mitigasi gempa bumi dan tsunami berbasis web (`React + TypeScript + Vite + Three.js`). Pemain mempraktikkan prosedur evakuasi standar (*Drop, Cover, Hold On*), pengamanan bahaya (gas, MCB listrik, api), penyelamatan penyintas, hingga mencapai Titik Kumpul aman.

Dibuat oleh **Yanuar Harry © Tahun 2026**.

## Mode Simulasi

1. **Mode Gempa Kuat (Gedung 5 Lantai)**
   - Pilihan magnitudo: `M 6.0`, `M 7.4`, `M 8.2`, dan `M 9.1`.
   - Sub-mode tantangan: **Normal**, **Time Attack** (batas 7 menit / 420 detik), **Pemadaman** (senter darurat), **Susulan Malam**, dan **Gempa Acak**.
   - Pengamanan bahaya tiap lantai (katup gas/uap, panel listrik, APAR, jalur tangga darurat hijau, larangan lift), evakuasi 11 rekan kerja, serta **6 NPC warga evakuasi tambahan** di plaza Titik Kumpul luar.
2. **Mode Sekolah (8 Ruang Kelas · 1 Lantai)**
   - Pilihan jenjang **SD**, **SMP**, dan **SMA**.
   - Mode belajar tanpa penalti HP dengan fokus berlindung di kolong meja, menjauhi kaca, mengajak 6 teman sekelas, inspeksi struktur pasca-gempa, dan berkumpul di lapangan bersama **6 NPC guru/staf/warga sekolah tambahan**.
3. **Mode Rumah Keluarga**
   - Fase persiapan **Tas Siaga** (2 menit) dengan pilihan pencahayaan **Siang / Malam**.
   - Berlindung saat guncangan, menutup regulator gas LPG, memadamkan api kompor, mematikan MCB, dan menuntun keluarga ke halaman aman.
4. **Mode Tsunami Pesisir**
   - Pilihan magnitudo pesisir `M 7.4`, `M 8.2`, dan `M 9.1` (ETA gelombang 5 menit / 300 detik).
   - Evakuasi dari pantai menuju **Bukit Aman (elevasi ≥ 20 m)** atau shelter vertikal **Gedung TES Pesisir** (evakuasi multi-lantai hingga atap aman).
   - **26 NPC Rocketbox unik** (6 warga tugas + 20 kerumunan warga yang ikut berlari ke tempat tinggi), 5 pos prosedur SOP, serta 5 tugas mitigasi mandiri di seluruh tingkat magnitudo.

## Fitur Utama

- **Konfirmasi Opsi Pra-Mulai**: Sebelum masuk simulasi, pemain mengonfirmasi jenis latihan (Gedung), jenjang sekolah (`SD / SMP / SMA`), atau waktu (`Siang / Malam` di Rumah) agar pengaturan sesuai skenario yang diinginkan.
- **Panduan Evakuasi Interaktif**: 4 langkah visual sebelum simulasi dimulai di setiap mode, ditambah layar pemuatan otomatis tanpa tombol ekstra.
- **Kuis Mitigasi & Evaluasi Pasca-Sesi**: Kuis per lantai/pos dengan variasi soal, peta replay rute evakuasi, serta kuis adaptif yang menyesuaikan konteks mode dan kesalahan selama simulasi.
- **Target Harian, Lencana K3, & Riwayat Sesi**: 15 misi harian bergilir, 14 lencana pencapaian K3, dan rekor pribadi per mode yang tersimpan di `localStorage`.
- **Dialog, Reaksi, & Audio Warga Lebih Hidup**: Variasi dialog evakuasi berbahasa Indonesia (`crowd_warning`, `tes_shelter`, dll.) dan isyarat suara spasial MP3 sesuai jarak/arah warga, ditambah narasi radio/interkom sesuai magnitudo (`M 6.0 / M 7.4 / M 8.2 / M 9.1`).
- **Transisi Kamera Halus & HUD Anti-Tumpuk**: Perpindahan lantai menggunakan kurva *easing* `cubic-bezier`, serta penataan otomatis penanda arah (*waypoint*), kartu kepanikan NPC, dan balon dialog agar tidak saling bertumpuk di Desktop, Tablet, HP Portrait, maupun HP Landscape.
- **Responsif Multi-Perangkat & Optimalisasi WebGL**: Kontrol sentuh multitouch (analog + look-zone), zoom tombol/scroll/pinch, DPR adaptif, dan pembersihan resource GPU otomatis saat berpindah mode.

## Kontrol Bermain

### Desktop (Keyboard & Mouse)
- `W A S D` / Panah: Bergerak
- `Shift`: Lari
- `Space`: Lompat
- `C`: Merunduk / Merangkak
- `E` / `F`: Interaksi (tutup gas, matikan MCB, pakai APAR, ajak penyintas, ambil barang)
- `V`: Ganti sudut kamera (1P / 3P)
- `Scroll Mouse` atau `+` / `-` / `0`: Zoom kamera in/out/reset
- `M`: Bisu / Aktifkan suara
- `R`: Ulangi simulasi
- `Esc` / `P`: Jeda simulasi

### HP & Tablet (Sentuh)
- **Joystick kiri**: Bergerak (multitouch halus)
- **Geser layar kanan**: Putar kamera
- **Pinch 2 jari** atau tombol `-` / `+` di HUD: Zoom kamera
- **Tombol aksi kanan**: Merunduk, Lompat, dan Aksi/Interaksi kontekstual

## Tech Stack

- **UI**: React 19, TypeScript, Tailwind CSS v4, Lucide Icons
- **3D & WebGL**: Three.js (`0.188`)
- **Build & Tooling**: Vite 8, `tsx` (`node:test`)
- **CI/CD & Hosting**: GitHub Actions (`.github/workflows/ci.yml`), Static SPA siap deploy di Vercel (`vercel.json`)

## Menjalankan Secara Lokal

Prasyarat: **Node.js 22.x** (atau versi LTS terbaru) dan `npm`.

```bash
# 1. Clone repositori
git clone <url-repositori-anda>
cd <folder-proyek>

# 2. Instal dependensi
npm install

# 3. Jalankan server pengembangan (http://localhost:3000)
npm run dev
```

### Perintah Tersedia

| Perintah | Fungsi |
| --- | --- |
| `npm run dev` | Menjalankan dev server Vite pada port `3000` |
| `npm run audit` | Validasi integritas kode, aset, dan konfigurasi (`scripts/audit.mjs`) |
| `npm run lint` | Pemeriksaan tipe TypeScript (`tsc --noEmit`) |
| `npm test` | Menjalankan seluruh unit test logika game (`src/game/*.test.ts`) |
| `npm run build` | Membangun bundle produksi ke folder `dist/` |
| `npm run check` | Menjalankan `audit`, `lint`, `test`, dan `build` sekaligus sebelum rilis |
| `npm run preview` | Menjalankan preview hasil build produksi |

## GitHub Actions & Catatan Migrasi Node.js 24

Workflow CI web tersedia di [`.github/workflows/ci.yml`](./.github/workflows/ci.yml) untuk menjalankan `npm run check` otomatis pada setiap `push` dan `pull_request` dengan kompatibilitas runner **Node.js 24** (`FORCE_JAVASCRIPT_ACTIONS_TO_NODE24: 'true'`, `actions/checkout@v5`, dan `actions/setup-node@v5`).

Jika Anda menambahkan workflow build Android/Gradle di GitHub Actions:
- Node.js 20 sudah *deprecated* di GitHub Actions runners; aksi versi lama (`actions/checkout@v4`, `actions/setup-java@v4`, `gradle/actions/setup-gradle@v4`) dipaksa berjalan di Node.js 24.
- `actions/setup-java@v4` sudah *deprecated* dan tidak menerima pembaruan lagi — gunakan **`actions/setup-java@v5`** (bersama `actions/checkout@v5` dan versi terbaru `gradle/actions/setup-gradle`).

## Deploy ke Vercel

Proyek ini berjalan 100% *client-side* (Static SPA) dan sudah dilengkapi konfigurasi [`vercel.json`](./vercel.json). **Tidak ada Environment Variables yang wajib diisi.**

Disarankan menjalankan `npm run check` terlebih dahulu secara lokal untuk memastikan audit aset, tipe TypeScript, seluruh unit test, dan build produksi lulus tanpa galat.

### Opsi 1: Import dari GitHub (Disarankan)
1. Push repositori ini ke GitHub.
2. Buka [Vercel Dashboard](https://vercel.com/new) dan pilih **Add New Project**.
3. Import repositori GitHub Anda.
4. Vercel akan otomatis membaca pengaturan dari `vercel.json`:
   - **Framework Preset**: `Vite`
   - **Install Command**: `npm install --no-audit --no-fund`
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
5. Klik **Deploy**.

### Opsi 2: Deploy via Vercel CLI
```bash
npm i -g vercel
vercel --prod
```

### Catatan Konfigurasi Vercel (`vercel.json`)
- **SPA Routing**: Semua rute non-aset diarahkan ke `/index.html`, sementara folder statis (`/assets/`, `/audio/`, `/src/assets/`, `/favicon.svg`) disajikan langsung agar file 3D (`.glb`, `.hdr`) dan audio (`.mp3`, `manifest.json`) tidak tertimpa HTML.
- **Caching**: File hasil build JS/CSS memakai `immutable`, sedangkan `index.html` dan `/audio/manifest.json` memakai `must-revalidate` agar pembaruan langsung aktif setelah deploy.
- **Node.js**: `package.json` menetapkan `"engines": { "node": "22.x" }` sesuai runtime resmi Vercel.

## Struktur Proyek

```text
├── .github/
│   └── workflows/
│       └── ci.yml       # Workflow CI otomatis (Node.js 24 compatible)
├── public/
│   ├── assets/          # Aset 3D Rocketbox (.glb) dan lingkungan PolyHaven (.hdr)
│   ├── audio/           # File audio narasi MP3 & manifest.json
│   └── favicon.svg
├── scripts/
│   └── audit.mjs        # Skrip audit integritas aset & proyek pra-rilis
├── src/
│   ├── assets/          # Tekstur dan gambar latar belakang menu
│   ├── components/      # Scene 3D (GameScene, SchoolScene, HouseScene, TsunamiScene), HUD, Modal
│   ├── game/            # Engine fisika, kolisi, kerumunan ambient, kuis, progresi, builder 3D, & unit test
│   └── utils/           # Audio engine, radio alert, efek lingkungan, loader aset, helper WebGL
├── index.html
├── package.json
├── vercel.json
└── vite.config.ts
```

## Lisensi & Kredit

Dibuat oleh **Yanuar Harry © Tahun 2026**.
