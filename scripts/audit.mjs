import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const SRC_DIR = path.join(ROOT, 'src');
const AUDIO_DIR = path.join(ROOT, 'public', 'audio');
const MANIFEST_PATH = path.join(AUDIO_DIR, 'manifest.json');
const SCENES = [
  'src/components/GameScene.tsx',
  'src/components/SchoolScene.tsx',
  'src/components/HouseScene.tsx',
  'src/components/TsunamiScene.tsx',
];

const errors = [];

function walkFiles(dir, exts) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkFiles(full, exts));
    } else if (exts.some((ext) => entry.name.endsWith(ext))) {
      out.push(full);
    }
  }
  return out;
}

// 1. Code hygiene scan across src/
const hygieneRules = [
  { name: 'TODO/FIXME/HACK/XXX', re: /\b(?:TODO|FIXME|HACK|XXX)\b/, scanComments: true },
  { name: '@ts-ignore/@ts-nocheck', re: /@ts-(?:ignore|nocheck)\b/, scanComments: true },
  { name: 'as any', re: /\bas\s+any\b/, scanComments: false },
  { name: 'window.alert/confirm/open', re: /\bwindow\.(?:alert|confirm|open)\s*\(/, scanComments: false },
  { name: 'console.log', re: /\bconsole\.log\s*\(/, scanComments: false },
  { name: 'speechSynthesis', re: /\bspeechSynthesis\b/, scanComments: false },
  { name: 'backdrop-blur/backdrop-filter', re: /\bbackdrop-(?:blur|filter)\b/, scanComments: false },
];

const srcFiles = walkFiles(SRC_DIR, ['.ts', '.tsx', '.js', '.jsx', '.css']);
for (const file of srcFiles) {
  const rel = path.relative(ROOT, file);
  if (/\.test\.[tj]sx?$/.test(rel)) continue;
  const rawContent = fs.readFileSync(file, 'utf8');
  const rawLines = rawContent.split(/\r?\n/);
  const strippedLines = rawContent
    .replace(/\/\*[\s\S]*?\*\//g, (match) => match.replace(/[^\n]/g, ' '))
    .split(/\r?\n/)
    .map((line) => line.replace(/\/\/.*$/, ''));

  rawLines.forEach((rawLine, idx) => {
    const codeLine = strippedLines[idx] ?? '';
    for (const rule of hygieneRules) {
      const target = rule.scanComments ? rawLine : codeLine;
      if (rule.re.test(target)) {
        errors.push(`[hygiene] ${rel}:${idx + 1} memuat ${rule.name}`);
      }
    }
  });
}

// 2. Audio MP3 & manifest.json integrity
if (!fs.existsSync(MANIFEST_PATH)) {
  errors.push('[audio] public/audio/manifest.json tidak ditemukan');
} else {
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  const diskFiles = new Set(
    fs.readdirSync(AUDIO_DIR).filter((name) => name.endsWith('.mp3')),
  );
  const referencedFiles = new Set();

  for (const [key, val] of Object.entries(manifest)) {
    if (typeof val !== 'string' || !val.endsWith('.mp3')) {
      errors.push(`[audio] manifest.${key} bukan path .mp3 valid: ${String(val)}`);
      continue;
    }
    const base = path.basename(val);
    referencedFiles.add(base);
    if (!diskFiles.has(base)) {
      errors.push(`[audio] manifest.${key} menunjuk file hilang: ${val}`);
    }
  }

  for (const file of diskFiles) {
    const stat = fs.statSync(path.join(AUDIO_DIR, file));
    if (stat.size < 500) {
      errors.push(`[audio] file terlalu kecil/rusak (${stat.size}B): public/audio/${file}`);
    }
    if (!referencedFiles.has(file)) {
      errors.push(`[audio] file tidak terdaftar di manifest.json: public/audio/${file}`);
    }
  }
}

// 3. Scene renderer & camera zoom guardrails
for (const rel of SCENES) {
  const full = path.join(ROOT, rel);
  if (!fs.existsSync(full)) {
    errors.push(`[scene] file tidak ditemukan: ${rel}`);
    continue;
  }
  const content = fs.readFileSync(full, 'utf8');
  if (!/preserveDrawingBuffer\s*:\s*false/.test(content)) {
    errors.push(`[webgl] ${rel} belum mengatur preserveDrawingBuffer: false`);
  }
  if (!content.includes('../game/cameraZoom')) {
    errors.push(`[zoom] ${rel} tidak mengimpor helper bersama cameraZoom.ts`);
  }
}

if (errors.length > 0) {
  console.error(`Audit gagal (${errors.length} temuan):`);
  for (const err of errors) {
    console.error(`- ${err}`);
  }
  process.exit(1);
}

const audioCount = fs.readdirSync(AUDIO_DIR).filter((name) => name.endsWith('.mp3')).length;
console.log(
  `Audit lulus: ${srcFiles.length} file src, ${audioCount} MP3 sinkron dengan manifest, ${SCENES.length} scene WebGL/zoom valid.`,
);
