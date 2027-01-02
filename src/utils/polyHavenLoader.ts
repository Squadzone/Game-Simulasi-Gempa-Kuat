import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export type TextureKind =
  | 'concreteWall'
  | 'floorTile'
  | 'woodOak'
  | 'ceilingTile'
  | 'brushedMetal'
  | 'rugFabric'
  | 'asphalt'
  | 'rubble'
  | 'fabric';

export type CoastalTextureKind =
  | 'beachSand'
  | 'wetSand'
  | 'grassHill'
  | 'cliffRock'
  | 'clayRoof'
  | 'plasterWall';

export interface PBRMaterialMaps {
  map: THREE.Texture;
  roughnessMap: THREE.Texture;
  normalMap: THREE.Texture;
  aoMap: THREE.Texture;
  source: 'polyhaven' | 'procedural';
}

interface PolyHavenAssetConfig {
  assetId: string;
  repeatX: number;
  repeatY: number;
}

/**
 * Verified 1k Poly Haven PBR textures (api.polyhaven.com/files/{assetId}).
 * Procedural Canvas PBR is retained strictly as an offline/timeout safety fallback.
 */
const POLY_HAVEN_TEXTURES: Record<TextureKind, PolyHavenAssetConfig> = {
  concreteWall: { assetId: 'concrete_wall_006', repeatX: 2.5, repeatY: 1.4 },
  floorTile: { assetId: 'concrete_floor_worn_001', repeatX: 3.5, repeatY: 3.5 },
  woodOak: { assetId: 'wood_table_worn', repeatX: 1, repeatY: 1 },
  ceilingTile: { assetId: 'ceiling_interior', repeatX: 4, repeatY: 4 },
  brushedMetal: { assetId: 'metal_plate', repeatX: 2, repeatY: 2 },
  rugFabric: { assetId: 'dirty_carpet', repeatX: 2.5, repeatY: 2.5 },
  asphalt: { assetId: 'asphalt_02', repeatX: 4, repeatY: 4 },
  rubble: { assetId: 'rubble', repeatX: 2, repeatY: 2 },
  fabric: { assetId: 'rough_linen', repeatX: 2, repeatY: 2 },
};

const COASTAL_POLY_HAVEN_TEXTURES: Record<CoastalTextureKind, PolyHavenAssetConfig> = {
  beachSand: { assetId: 'aerial_beach_01', repeatX: 8, repeatY: 8 },
  wetSand: { assetId: 'damp_beach_sand_02', repeatX: 8, repeatY: 8 },
  grassHill: { assetId: 'aerial_grass_rock', repeatX: 10, repeatY: 10 },
  cliffRock: { assetId: 'cliff_side', repeatX: 4, repeatY: 4 },
  clayRoof: { assetId: 'clay_roof_tiles_02', repeatX: 3, repeatY: 2 },
  plasterWall: { assetId: 'painted_plaster_wall', repeatX: 2, repeatY: 1 },
};

const FETCH_TIMEOUT_MS = 15000;

/**
 * Deterministic PRNG (Mulberry32) so procedural textures remain crisp and consistent.
 */
function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2D(x: number, y: number, seed: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoise(x: number, y: number, seed: number, period: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);

  const x0 = ((xi % period) + period) % period;
  const x1 = (x0 + 1) % period;
  const y0 = ((yi % period) + period) % period;
  const y1 = (y0 + 1) % period;

  const aa = hash2D(x0, y0, seed);
  const ba = hash2D(x1, y0, seed);
  const ab = hash2D(x0, y1, seed);
  const bb = hash2D(x1, y1, seed);

  const xLow = aa + (ba - aa) * u;
  const xHigh = ab + (bb - ab) * u;
  return xLow + (xHigh - xLow) * v;
}

function fbm(
  u: number,
  v: number,
  basePeriod: number,
  octaves: number,
  seed: number,
): number {
  let sum = 0;
  let amp = 0.5;
  let freq = basePeriod;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise(u * freq, v * freq, seed + i * 19, freq);
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

/**
 * Generates an OpenGL tangent-space normal map canvas from a scalar height field [0..1].
 */
function buildNormalCanvas(
  height: Float32Array,
  size: number,
  strength: number,
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const data = img.data;

  const hAt = (x: number, y: number) =>
    height[((y + size) % size) * size + ((x + size) % size)];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = hAt(x - 1, y - 1);
      const t = hAt(x, y - 1);
      const tr = hAt(x + 1, y - 1);
      const l = hAt(x - 1, y);
      const r = hAt(x + 1, y);
      const bl = hAt(x - 1, y + 1);
      const b = hAt(x, y + 1);
      const br = hAt(x + 1, y + 1);

      const dX = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dY = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const nx = -dX;
      const ny = dY; // OpenGL Y+ up convention (nor_gl)
      const nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);

      const idx = (y * size + x) * 4;
      data[idx] = Math.round((nx * invLen * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((ny * invLen * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((nz * invLen * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

function finalizeTexture(
  tex: THREE.Texture,
  isColor: boolean,
  repeatX: number,
  repeatY: number,
  anisotropy: number,
): THREE.Texture {
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates high-detail procedural PBR textures (albedo, roughness, OpenGL normal, AO).
 */
export function createProceduralPBR(
  kind: TextureKind | CoastalTextureKind,
  anisotropy = 4,
): PBRMaterialMaps {
  const cfg =
    (POLY_HAVEN_TEXTURES as Record<string, PolyHavenAssetConfig>)[kind] ??
    (COASTAL_POLY_HAVEN_TEXTURES as Record<string, PolyHavenAssetConfig>)[kind];
  const size = 256;

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const albedoCtx = albedoCanvas.getContext('2d')!;
  const albedoImg = albedoCtx.createImageData(size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const roughCtx = roughCanvas.getContext('2d')!;
  const roughImg = roughCtx.createImageData(size, size);

  const aoCanvas = document.createElement('canvas');
  aoCanvas.width = size;
  aoCanvas.height = size;
  const aoCtx = aoCanvas.getContext('2d')!;
  const aoImg = aoCtx.createImageData(size, size);

  const height = new Float32Array(size * size);
  const rng = createRng(
    kind.split('').reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 17),
  );

  let normalStrength = 2.0;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const i = y * size + x;
      const idx = i * 4;

      let r = 180;
      let g = 180;
      let b = 180;
      let rough = 0.75;
      let ao = 1.0;
      let h = 0.5;

      if (kind === 'concreteWall') {
        const n1 = fbm(u, v, 4, 4, 11);
        const n2 = fbm(u, v, 12, 3, 29);
        const stain = fbm(u * 0.8, v * 1.4, 3, 3, 55);
        // Subtle architectural panel joints
        const seamX = x < 2 || x > size - 2 ? 1 : 0;
        const seamY = y < 2 || y > size - 2 ? 1 : 0;
        const seam = Math.max(seamX, seamY);
        // Formwork tie holes
        const tieDist = Math.min(
          Math.hypot(u - 0.16, v - 0.25),
          Math.hypot(u - 0.84, v - 0.25),
          Math.hypot(u - 0.16, v - 0.75),
          Math.hypot(u - 0.84, v - 0.75),
        );
        const tieHole = tieDist < 0.014 ? 1 - tieDist / 0.014 : 0;

        const base = 136 + (n1 - 0.5) * 28 + (n2 - 0.5) * 14 - stain * 14;
        r = base * 1.02 - seam * 34 - tieHole * 58;
        g = base * 0.99 - seam * 33 - tieHole * 56;
        b = base * 0.95 - seam * 30 - tieHole * 52;

        rough = 0.78 + (n2 - 0.5) * 0.18 + seam * 0.14;
        ao = 1.0 - seam * 0.35 - tieHole * 0.55 - (1 - n1) * 0.08;
        h = 0.5 + (n1 - 0.5) * 0.22 + (n2 - 0.5) * 0.16 - seam * 0.38 - tieHole * 0.45;
        normalStrength = 2.6;
      } else if (kind === 'floorTile') {
        const tiles = 2;
        const tu = (u * tiles) % 1;
        const tv = (v * tiles) % 1;
        const tileId = Math.floor(u * tiles) * 7 + Math.floor(v * tiles) * 13;
        const tileTint = (hash2D(tileId, 3, 9) - 0.5) * 12;

        const groutDist = Math.min(tu, 1 - tu, tv, 1 - tv);
        const isGrout = groutDist < 0.018;
        const bevel = Math.min(1, groutDist / 0.035);

        const n1 = fbm(u, v, 8, 4, 41);
        const speck = hash2D(x, y, 71) > 0.96 ? 18 : hash2D(x, y, 83) < 0.04 ? -16 : 0;

        if (isGrout) {
          r = 38;
          g = 40;
          b = 44;
          rough = 0.96;
          ao = 0.62;
          h = 0.24;
        } else {
          const base = 62 + tileTint * 0.75 + (n1 - 0.5) * 14 + speck * 0.6;
          r = base * 0.98;
          g = base * 1.0;
          b = base * 1.04;
          rough = 0.62 + (1 - n1) * 0.16 + (speck !== 0 ? 0.05 : 0);
          ao = 0.88 + bevel * 0.12;
          h = 0.52 + (n1 - 0.5) * 0.06 + bevel * 0.14;
        }
        normalStrength = 1.3;
      } else if (kind === 'woodOak') {
        const grain = fbm(u * 2.0, v * 0.45, 6, 4, 67);
        const ring = Math.sin((v * 18 + grain * 4.5) * Math.PI);
        const fine = fbm(u * 12, v * 2.5, 4, 3, 97);
        const plank = Math.floor(v * 4);
        const pv = (v * 4) % 1;
        const seam = pv < 0.018 || pv > 0.982 ? 1 : 0;
        const pTint = (hash2D(plank, 11, 21) - 0.5) * 16;

        const tone = 0.5 + 0.5 * ring * 0.55 + (fine - 0.5) * 0.25;
        r = 96 + tone * 46 + pTint - seam * 45;
        g = 64 + tone * 32 + pTint * 0.7 - seam * 32;
        b = 42 + tone * 20 + pTint * 0.4 - seam * 22;

        rough = 0.46 + (1 - tone) * 0.22 + seam * 0.32;
        ao = 1.0 - seam * 0.45 - (1 - tone) * 0.12;
        h = 0.5 + ring * 0.08 + (fine - 0.5) * 0.08 - seam * 0.35;
        normalStrength = 2.1;
      } else if (kind === 'ceilingTile') {
        const grid = 2;
        const gu = (u * grid) % 1;
        const gv = (v * grid) % 1;
        const dist = Math.min(gu, 1 - gu, gv, 1 - gv);
        const isRail = dist < 0.028;
        const n1 = fbm(u, v, 10, 3, 103);
        const pinhole = hash2D(x >> 1, y >> 1, 149) > 0.91 ? 1 : 0;

        if (isRail) {
          r = 165;
          g = 167;
          b = 169;
          rough = 0.42;
          ao = 0.72;
          h = 0.72;
        } else {
          const base = 188 + (n1 - 0.5) * 14 - pinhole * 28;
          r = base;
          g = base * 0.985;
          b = base * 0.955;
          rough = 0.92 + pinhole * 0.06;
          ao = 0.94 - (dist < 0.06 ? (0.06 - dist) * 4.5 : 0) - pinhole * 0.18;
          h = 0.48 + (n1 - 0.5) * 0.08 - pinhole * 0.18;
        }
        normalStrength = 2.5;
      } else if (kind === 'brushedMetal') {
        const streak = fbm(u * 1.5, v * 18, 6, 3, 131);
        const fine = valueNoise(u * 4, v * 90, 157, 90);
        const base = 66 + (streak - 0.5) * 26 + (fine - 0.5) * 14;
        r = base * 0.96;
        g = base * 0.99;
        b = base * 1.05;
        rough = 0.3 + (1 - streak) * 0.22;
        ao = 0.92 + streak * 0.08;
        h = 0.5 + (streak - 0.5) * 0.12 + (fine - 0.5) * 0.08;
        normalStrength = 1.6;
      } else if (kind === 'rugFabric') {
        const warp = Math.sin(u * Math.PI * 64);
        const weft = Math.sin(v * Math.PI * 64);
        const weave = (warp * weft) * 0.5 + 0.5;
        const n1 = fbm(u, v, 8, 3, 191);
        const border = Math.min(u, 1 - u, v, 1 - v) < 0.04 ? 1 : 0;

        const base = (border ? 48 : 66) + (weave - 0.5) * 14 + (n1 - 0.5) * 16;
        r = base * 0.96;
        g = base * 0.99;
        b = base * 1.08;
        rough = 0.92 + (1 - weave) * 0.06;
        ao = 0.8 + weave * 0.16;
        h = 0.4 + weave * 0.24 + (n1 - 0.5) * 0.12;
        normalStrength = 2.8;
      } else if (kind === 'asphalt') {
        const n1 = fbm(u, v, 12, 4, 211);
        const speck = hash2D(x, y, 227) > 0.84 ? 22 : hash2D(x, y, 239) < 0.16 ? -18 : 0;
        const base = 54 + (n1 - 0.5) * 18 + speck * 0.45;
        r = base;
        g = base * 1.02;
        b = base * 1.06;
        rough = 0.88 + (1 - n1) * 0.1;
        ao = 0.82 + n1 * 0.18;
        h = 0.5 + (n1 - 0.5) * 0.3 + speck * 0.008;
        normalStrength = 2.4;
      } else if (kind === 'rubble') {
        const n1 = fbm(u, v, 6, 4, 251);
        const chunks = fbm(u * 1.5, v * 1.5, 10, 3, 271);
        const grit = hash2D(x, y, 293) > 0.88 ? 26 : hash2D(x, y, 307) < 0.14 ? -28 : 0;
        const base = 112 + (n1 - 0.5) * 38 + (chunks - 0.5) * 26 + grit * 0.5;
        r = base * 1.04;
        g = base * 0.99;
        b = base * 0.91;
        rough = 0.9 + (1 - chunks) * 0.08;
        ao = 0.7 + chunks * 0.28;
        h = 0.5 + (chunks - 0.5) * 0.45 + (n1 - 0.5) * 0.25;
        normalStrength = 3.2;
      } else if (kind === 'fabric') {
        const warp = Math.sin(u * Math.PI * 84);
        const weft = Math.sin(v * Math.PI * 84);
        const weave = warp * 0.5 + weft * 0.5;
        const n1 = fbm(u, v, 8, 3, 313);
        const base = 165 + weave * 12 + (n1 - 0.5) * 18;
        r = base;
        g = base * 0.99;
        b = base * 0.98;
        rough = 0.86 + (1 - Math.abs(weave)) * 0.1;
        ao = 0.84 + (weave * 0.5 + 0.5) * 0.14;
        h = 0.5 + weave * 0.22 + (n1 - 0.5) * 0.12;
        normalStrength = 2.4;
      } else if (kind === 'beachSand' || kind === 'wetSand') {
        const isWet = kind === 'wetSand';
        const n1 = fbm(u, v, 6, 4, isWet ? 401 : 353);
        const ripple = Math.sin(v * Math.PI * 18 + n1 * 2.2) * 0.5 + 0.5;
        const grain = (hash2D(x, y, 367) - 0.5) * 14;
        const base = (isWet ? 128 : 204) + (ripple - 0.5) * 16 + (n1 - 0.5) * 18 + grain;
        r = base * 1.03;
        g = base * (isWet ? 0.91 : 0.94);
        b = base * (isWet ? 0.72 : 0.75);
        rough = isWet ? 0.34 + (1 - ripple) * 0.18 : 0.88 + (1 - n1) * 0.08;
        ao = 0.84 + ripple * 0.14;
        h = 0.5 + (ripple - 0.5) * 0.3 + (n1 - 0.5) * 0.18;
        normalStrength = isWet ? 1.8 : 2.2;
      } else if (kind === 'grassHill') {
        const n1 = fbm(u, v, 6, 4, 419);
        const blades = fbm(u * 2.2, v * 2.2, 12, 3, 431);
        r = 72 + n1 * 38 + (blades - 0.5) * 18;
        g = 104 + n1 * 48 + (blades - 0.5) * 24;
        b = 54 + n1 * 26;
        rough = 0.9 + (1 - blades) * 0.08;
        ao = 0.76 + blades * 0.22;
        h = 0.5 + (blades - 0.5) * 0.4 + (n1 - 0.5) * 0.2;
        normalStrength = 2.6;
      } else if (kind === 'cliffRock') {
        const n1 = fbm(u, v, 5, 4, 449);
        const strata = Math.sin(v * Math.PI * 10 + n1 * 3.1) * 0.5 + 0.5;
        const base = 98 + strata * 34 + (n1 - 0.5) * 28;
        r = base * 1.03;
        g = base * 0.98;
        b = base * 0.92;
        rough = 0.88 + (1 - strata) * 0.1;
        ao = 0.68 + strata * 0.28;
        h = 0.5 + (strata - 0.5) * 0.5 + (n1 - 0.5) * 0.25;
        normalStrength = 3.4;
      } else if (kind === 'clayRoof') {
        const rows = Math.sin(v * Math.PI * 16) * 0.5 + 0.5;
        const cols = Math.sin(u * Math.PI * 14) * 0.5 + 0.5;
        const n1 = fbm(u, v, 6, 3, 467);
        r = 148 + cols * 28 + (n1 - 0.5) * 24;
        g = 78 + rows * 18 + (n1 - 0.5) * 14;
        b = 54 + rows * 12;
        rough = 0.74 + (1 - rows) * 0.2;
        ao = 0.72 + cols * 0.24;
        h = 0.5 + (cols - 0.5) * 0.45 + (rows - 0.5) * 0.2;
        normalStrength = 3.0;
      } else if (kind === 'plasterWall') {
        const n1 = fbm(u, v, 6, 4, 487);
        const base = 216 + (n1 - 0.5) * 26;
        r = base;
        g = base * 0.98;
        b = base * 0.94;
        rough = 0.82 + (1 - n1) * 0.12;
        ao = 0.88 + n1 * 0.12;
        h = 0.5 + (n1 - 0.5) * 0.16;
        normalStrength = 1.4;
      }

      albedoImg.data[idx] = Math.max(0, Math.min(255, Math.round(r)));
      albedoImg.data[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
      albedoImg.data[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
      albedoImg.data[idx + 3] = 255;

      const rByte = Math.max(0, Math.min(255, Math.round(rough * 255)));
      roughImg.data[idx] = rByte;
      roughImg.data[idx + 1] = rByte;
      roughImg.data[idx + 2] = rByte;
      roughImg.data[idx + 3] = 255;

      const aoByte = Math.max(0, Math.min(255, Math.round(ao * 255)));
      aoImg.data[idx] = aoByte;
      aoImg.data[idx + 1] = aoByte;
      aoImg.data[idx + 2] = aoByte;
      aoImg.data[idx + 3] = 255;

      height[i] = Math.max(0, Math.min(1, h));
    }
  }

  // Subtle random plaster cracks on concreteWall
  if (kind === 'concreteWall') {
    albedoCtx.putImageData(albedoImg, 0, 0);
    albedoCtx.strokeStyle = 'rgba(42, 40, 38, 0.35)';
    albedoCtx.lineWidth = 1.1;
    for (let c = 0; c < 3; c++) {
      let cx = rng() * size;
      let cy = rng() * size;
      albedoCtx.beginPath();
      albedoCtx.moveTo(cx, cy);
      for (let s = 0; s < 10; s++) {
        cx += (rng() - 0.35) * 18;
        cy += rng() * 14;
        albedoCtx.lineTo(cx, cy);
      }
      albedoCtx.stroke();
    }
  } else {
    albedoCtx.putImageData(albedoImg, 0, 0);
  }

  roughCtx.putImageData(roughImg, 0, 0);
  aoCtx.putImageData(aoImg, 0, 0);
  const normalCanvas = buildNormalCanvas(height, size, normalStrength);

  return {
    map: finalizeTexture(
      new THREE.CanvasTexture(albedoCanvas),
      true,
      cfg.repeatX,
      cfg.repeatY,
      anisotropy,
    ),
    roughnessMap: finalizeTexture(
      new THREE.CanvasTexture(roughCanvas),
      false,
      cfg.repeatX,
      cfg.repeatY,
      anisotropy,
    ),
    normalMap: finalizeTexture(
      new THREE.CanvasTexture(normalCanvas),
      false,
      cfg.repeatX,
      cfg.repeatY,
      anisotropy,
    ),
    aoMap: finalizeTexture(
      new THREE.CanvasTexture(aoCanvas),
      false,
      cfg.repeatX,
      cfg.repeatY,
      anisotropy,
    ),
    source: 'procedural',
  };
}

async function hasLocalPolyHavenBundle(): Promise<boolean> {
  return true;
}

class PriorityTaskQueue {
  private active = 0;
  private readonly high: Array<() => void> = [];
  private readonly normal: Array<() => void> = [];

  constructor(private readonly maxConcurrent: number) {}

  run<T>(task: () => Promise<T>, priority: 'high' | 'normal' = 'normal'): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const execute = () => {
        this.active += 1;
        task()
          .then(resolve, reject)
          .finally(() => {
            this.active -= 1;
            this.pump();
          });
      };
      if (this.active < this.maxConcurrent) {
        execute();
      } else if (priority === 'high') {
        this.high.push(execute);
      } else {
        this.normal.push(execute);
      }
    });
  }

  private pump(): void {
    while (this.active < this.maxConcurrent) {
      const next = this.high.shift() ?? this.normal.shift();
      if (!next) break;
      next();
    }
  }
}

function getPolyHavenMaxConcurrent(): number {
  if (typeof window === 'undefined') return 3;
  const isSmallOrTouch =
    window.innerWidth < 768 ||
    Boolean(window.matchMedia?.('(pointer: coarse)')?.matches);
  return isSmallOrTouch ? 2 : 3;
}

const modelQueue = new PriorityTaskQueue(getPolyHavenMaxConcurrent());
const textureQueue = new PriorityTaskQueue(getPolyHavenMaxConcurrent());

async function fetchJsonWithTimeout(
  url: string,
  timeoutMs: number,
  retries = 0,
): Promise<unknown> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      return await res.json();
    } catch (err) {
      lastErr = err;
      if (attempt < retries) {
        await new Promise((r) => window.setTimeout(r, 350 * (attempt + 1)));
      }
    } finally {
      window.clearTimeout(timer);
    }
  }
  throw lastErr;
}

function loadTextureAsync(
  loader: THREE.TextureLoader,
  url: string,
  timeoutMs: number,
): Promise<THREE.Texture> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error('Texture timeout'));
      }
    }, timeoutMs);

    loader.load(
      url,
      (tex) => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          resolve(tex);
        } else {
          tex.dispose();
        }
      },
      undefined,
      (err) => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          reject(err);
        }
      },
    );
  });
}

async function loadTextureSetFromUrls(
  kind: TextureKind | CoastalTextureKind,
  anisotropy: number,
  diffuseUrl: string,
  norUrl: string,
  roughUrl: string | null,
  aoUrl: string | null,
  cfg: PolyHavenAssetConfig,
): Promise<PBRMaterialMaps> {
  const loader = new THREE.TextureLoader();
  loader.setCrossOrigin('anonymous');

  const settled = await Promise.allSettled([
    loadTextureAsync(loader, diffuseUrl, FETCH_TIMEOUT_MS),
    roughUrl
      ? loadTextureAsync(loader, roughUrl, FETCH_TIMEOUT_MS)
      : Promise.resolve(null),
    loadTextureAsync(loader, norUrl, FETCH_TIMEOUT_MS),
    aoUrl
      ? loadTextureAsync(loader, aoUrl, FETCH_TIMEOUT_MS)
      : Promise.resolve(null),
  ]);

  const firstRejected = settled.find((r): r is PromiseRejectedResult => r.status === 'rejected');
  if (firstRejected) {
    for (const r of settled) {
      if (r.status === 'fulfilled' && r.value) {
        r.value.dispose();
      }
    }
    throw firstRejected.reason;
  }

  const [diffTex, roughTex, norTex, aoTex] = settled.map(
    (r) => (r as PromiseFulfilledResult<THREE.Texture | null>).value,
  ) as [THREE.Texture, THREE.Texture | null, THREE.Texture, THREE.Texture | null];

  const fallback = !roughTex || !aoTex ? createProceduralPBR(kind, anisotropy) : null;
  if (fallback) {
    fallback.map.dispose();
    fallback.normalMap.dispose();
    if (roughTex) fallback.roughnessMap.dispose();
    if (aoTex) fallback.aoMap.dispose();
  }

  return {
    map: finalizeTexture(diffTex, true, cfg.repeatX, cfg.repeatY, anisotropy),
    roughnessMap: roughTex
      ? finalizeTexture(roughTex, false, cfg.repeatX, cfg.repeatY, anisotropy)
      : fallback!.roughnessMap,
    normalMap: finalizeTexture(norTex, false, cfg.repeatX, cfg.repeatY, anisotropy),
    aoMap: aoTex
      ? finalizeTexture(aoTex, false, cfg.repeatX, cfg.repeatY, anisotropy)
      : fallback!.aoMap,
    source: 'polyhaven',
  };
}

/**
 * Loads 1k PBR texture maps from local offline /assets/polyhaven/textures/ first,
 * falling back to Poly Haven CDN API and procedural CanvasTexture if unavailable.
 */
export async function loadPolyHavenTexture(
  kind: TextureKind,
  anisotropy = 4,
): Promise<PBRMaterialMaps> {
  const cfg = POLY_HAVEN_TEXTURES[kind];
  if (!cfg.assetId) {
    return createProceduralPBR(kind, anisotropy);
  }

  // Strictly offline local bundle (never hits external Poly Haven servers)
  return textureQueue.run(async () => {
    try {
      const base = `/assets/polyhaven/textures/${cfg.assetId}`;
      const manifest = (await fetchJsonWithTimeout(`${base}/manifest.json`, 12000, 2)) as {
        map?: string;
        roughnessMap?: string;
        normalMap?: string;
        aoMap?: string;
      };
      if (manifest.map && manifest.normalMap) {
        return await loadTextureSetFromUrls(
          kind,
          anisotropy,
          `${base}/${manifest.map}`,
          `${base}/${manifest.normalMap}`,
          manifest.roughnessMap ? `${base}/${manifest.roughnessMap}` : null,
          manifest.aoMap ? `${base}/${manifest.aoMap}` : null,
          cfg,
        );
      }
    } catch {
      // Fall back to procedural CanvasTexture if local file unavailable
    }
    return createProceduralPBR(kind, anisotropy);
  });
}

/**
 * Loads 1k coastal Poly Haven PBR textures for Tsunami mode strictly from local offline bundle.
 */
export async function loadCoastalPolyHavenTexture(
  kind: CoastalTextureKind,
  anisotropy = 4,
): Promise<PBRMaterialMaps> {
  const cfg = COASTAL_POLY_HAVEN_TEXTURES[kind];
  return textureQueue.run(async () => {
    try {
      const base = `/assets/polyhaven/textures/${cfg.assetId}`;
      const manifest = (await fetchJsonWithTimeout(`${base}/manifest.json`, 12000, 2)) as {
        map?: string;
        roughnessMap?: string;
        normalMap?: string;
        aoMap?: string;
      };
      if (manifest.map && manifest.normalMap) {
        return await loadTextureSetFromUrls(
          kind,
          anisotropy,
          `${base}/${manifest.map}`,
          `${base}/${manifest.normalMap}`,
          manifest.roughnessMap ? `${base}/${manifest.roughnessMap}` : null,
          manifest.aoMap ? `${base}/${manifest.aoMap}` : null,
          cfg,
        );
      }
    } catch {
      // Fallback to procedural CanvasTexture
    }
    return createProceduralPBR(kind, anisotropy);
  });
}

async function loadEquirectToEnv(
  url: string,
  renderer: THREE.WebGLRenderer,
  timeoutMs: number,
  isDisposed?: () => boolean,
): Promise<THREE.Texture | null> {
  const hdrLoader = new HDRLoader();
  hdrLoader.setCrossOrigin('anonymous');

  const equirect = await new Promise<THREE.DataTexture>((resolve, reject) => {
    let settled = false;
    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error('HDRI timeout'));
      }
    }, timeoutMs);

    hdrLoader.load(
      url,
      (tex) => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          resolve(tex);
        } else {
          tex.dispose();
        }
      },
      undefined,
      (err) => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          reject(err);
        }
      },
    );
  });

  if (isDisposed?.()) {
    equirect.dispose();
    return null;
  }

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envTarget = pmrem.fromEquirectangular(equirect);
  const envMap = envTarget.texture;
  equirect.dispose();
  pmrem.dispose();

  let targetDisposed = false;
  const origDispose = envMap.dispose.bind(envMap);
  envMap.dispose = () => {
    if (targetDisposed) {
      origDispose();
      return;
    }
    targetDisposed = true;
    envTarget.dispose();
  };
  return envMap;
}

/**
 * Loads a 1k equirectangular HDRI from local /assets/polyhaven/hdri/ first,
 * falling back to Poly Haven CDN API if unavailable.
 */
export async function loadPolyHavenHDRI(
  assetId: string,
  renderer: THREE.WebGLRenderer,
  timeoutMs = 35000,
  isDisposed?: () => boolean,
): Promise<THREE.Texture | null> {
  if (isDisposed?.()) return null;
  if (await hasLocalPolyHavenBundle()) {
    if (isDisposed?.()) return null;
    try {
      return await loadEquirectToEnv(`/assets/polyhaven/hdri/${assetId}_1k.hdr`, renderer, timeoutMs, isDisposed);
    } catch {
      if (isDisposed?.()) return null;
      try {
        const manifest = (await fetchJsonWithTimeout('/assets/polyhaven/hdri/manifest.json', 12000, 2)) as {
          file?: string;
        };
        if (manifest.file && !isDisposed?.()) {
          return await loadEquirectToEnv(`/assets/polyhaven/hdri/${manifest.file}`, renderer, timeoutMs, isDisposed);
        }
      } catch {
        // Keep built-in RoomEnvironment fallback without external network calls
      }
    }
  }
  return null;
}

const polyHavenModelCache = new Map<string, Promise<THREE.Group | null>>();

function markSharedCacheMesh(mesh: THREE.Mesh): void {
  if (mesh.geometry) {
    mesh.geometry.userData.__sharedCache = true;
  }
  const mat = mesh.material;
  if (Array.isArray(mat)) {
    for (const m of mat) {
      if (m) m.userData.__sharedCache = true;
    }
  } else if (mat) {
    mat.userData.__sharedCache = true;
  }
}

function prepareLoadedPolyHavenScene(scene: THREE.Group): THREE.Group {
  scene.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const mesh = child as THREE.Mesh;
      ensureUV2(mesh.geometry);
      markSharedCacheMesh(mesh);
      mesh.castShadow = false;
      mesh.receiveShadow = false;
    }
  });
  return scene;
}

async function loadGltfSceneWithManager(
  url: string,
  timeoutMs: number,
  includeMap?: Record<string, { url?: string } | string>,
  localBaseDir?: string,
  cacheMode: RequestCache = 'default',
): Promise<THREE.Group | null> {
  const manager = new THREE.LoadingManager();
  if (includeMap) {
    manager.setURLModifier((requestedUrl) => {
      const direct = includeMap[requestedUrl];
      if (typeof direct === 'string') {
        return localBaseDir ? `${localBaseDir}/${direct}` : direct;
      }
      if (direct && typeof direct === 'object' && direct.url) {
        return direct.url;
      }
      for (const [relPath, entry] of Object.entries(includeMap)) {
        if (requestedUrl.endsWith('/' + relPath)) {
          if (typeof entry === 'string') return localBaseDir ? `${localBaseDir}/${entry}` : entry;
          if (entry?.url) return entry.url;
        }
      }
      return requestedUrl;
    });
  }

  const loader = new GLTFLoader(manager);
  loader.setCrossOrigin('anonymous');
  loader.setMeshoptDecoder(MeshoptDecoder);

  if (url.toLowerCase().endsWith('.glb') && !includeMap) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { signal: controller.signal, cache: cacheMode });
      if (!res.ok) return null;
      const buffer = await res.arrayBuffer();
      const basePath = url.slice(0, url.lastIndexOf('/') + 1);
      return await new Promise<THREE.Group | null>((resolve) => {
        loader.parse(
          buffer,
          basePath,
          (gltf) => resolve(prepareLoadedPolyHavenScene(gltf.scene)),
          (err) => {
            console.warn('Local GLB parse retry/skip:', url, err);
            resolve(null);
          },
        );
      });
    } catch (err) {
      console.warn('Local GLB load retry/skip:', url, err);
      return null;
    } finally {
      window.clearTimeout(timer);
    }
  }

  return new Promise<THREE.Group | null>((resolve) => {
    let settled = false;
    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }, timeoutMs);

    loader.load(
      url,
      (gltf) => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          resolve(prepareLoadedPolyHavenScene(gltf.scene));
        }
      },
      undefined,
      (err) => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          console.warn('Local GLB load retry/skip:', url, err);
          resolve(null);
        }
      },
    );
  });
}

/**
 * Loads a compressed offline Poly Haven model (.glb or .gltf) strictly from /assets/polyhaven/models/{assetId}/.
 * Checks manifest.json first so .gltf-based models do not trigger redundant 404 requests or retry timeouts.
 */
const MODEL_MAX_ATTEMPTS = 3;

function waitModelRetry(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

export async function loadPolyHavenModel(
  assetId: string,
  timeoutMs = 20000,
  priority: 'high' | 'normal' = 'normal',
): Promise<THREE.Group | null> {
  let cached = polyHavenModelCache.get(assetId);
  if (!cached) {
    cached = modelQueue.run(async () => {
      if (MeshoptDecoder?.ready) {
        await MeshoptDecoder.ready;
      }

      const base = `/assets/polyhaven/models/${assetId}`;
      for (let attempt = 1; attempt <= MODEL_MAX_ATTEMPTS; attempt++) {
        let manifest: {
          glb?: string;
          gltf?: string;
          include?: Record<string, string>;
        } | null = null;
        try {
          manifest = (await fetchJsonWithTimeout(`${base}/manifest.json`, 15000, 2)) as {
            glb?: string;
            gltf?: string;
            include?: Record<string, string>;
          };
        } catch {
          manifest = null;
        }

        const retryCacheMode: RequestCache = attempt > 1 ? 'reload' : 'default';
        if (manifest?.glb) {
          const localGlb = await loadGltfSceneWithManager(
            `${base}/${manifest.glb}`,
            timeoutMs,
            undefined,
            undefined,
            retryCacheMode,
          );
          if (localGlb) return localGlb;
        }
        if (manifest?.gltf) {
          const localGltf = await loadGltfSceneWithManager(
            `${base}/${manifest.gltf}`,
            timeoutMs,
            manifest.include,
            base,
            retryCacheMode,
          );
          if (localGltf) return localGltf;
        }

        if (!manifest) {
          const directGlb = await loadGltfSceneWithManager(
            `${base}/${assetId}.glb`,
            timeoutMs,
            undefined,
            undefined,
            retryCacheMode,
          );
          if (directGlb) return directGlb;
        }

        if (attempt < MODEL_MAX_ATTEMPTS) {
          await waitModelRetry(attempt * 800);
        }
      }
      return null;
    }, priority);
    polyHavenModelCache.set(assetId, cached);
  }

  const base = await cached;
  if (!base) {
    polyHavenModelCache.delete(assetId);
    return null;
  }
  return base.clone(true);
}

/**
 * Scales and aligns a loaded GLTF model so its bounding box fits target dimensions
 * and rests flush on y = 0.
 */
export function fitModelToBox(
  model: THREE.Object3D,
  targetW: number,
  targetH: number,
  targetD: number,
): THREE.Group {
  const wrapper = new THREE.Group();
  const box = new THREE.Box3().setFromObject(model);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const sx = size.x > 0.001 ? targetW / size.x : 1;
  const sy = size.y > 0.001 ? targetH / size.y : 1;
  const sz = size.z > 0.001 ? targetD / size.z : 1;
  const uniform = Math.min(sx, sy, sz);

  model.scale.setScalar(uniform);
  const scaledBox = new THREE.Box3().setFromObject(model);
  const scaledCenter = new THREE.Vector3();
  scaledBox.getCenter(scaledCenter);
  model.position.set(
    -scaledCenter.x,
    -scaledBox.min.y,
    -scaledCenter.z,
  );
  wrapper.add(model);
  return wrapper;
}

export interface InstancedPartSpec {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
}

function ensureFloatAttribute(
  attr: THREE.BufferAttribute | THREE.InterleavedBufferAttribute,
): THREE.BufferAttribute {
  if (attr instanceof THREE.BufferAttribute && attr.array instanceof Float32Array) {
    return attr;
  }
  const count = attr.count;
  const itemSize = attr.itemSize;
  const floatArray = new Float32Array(count * itemSize);
  for (let i = 0; i < count; i++) {
    for (let c = 0; c < itemSize; c++) {
      floatArray[i * itemSize + c] = attr.getComponent(i, c);
    }
  }
  return new THREE.BufferAttribute(floatArray, itemSize, attr.normalized);
}

const instancedPartsCache = new Map<string, Promise<InstancedPartSpec[] | null>>();

/**
 * Extracts fitted mesh parts with local unit transforms baked into cloned geometries
 * so repeating classroom props can share a single GPU InstancedMesh per sub-part.
 */
export async function loadPolyHavenInstancedParts(
  assetId: string,
  targetW: number,
  targetH: number,
  targetD: number,
  rotY = 0,
  priority: 'high' | 'normal' = 'normal',
): Promise<InstancedPartSpec[] | null> {
  const key = `${assetId}|${targetW}|${targetH}|${targetD}|${rotY}`;
  let cached = instancedPartsCache.get(key);
  if (!cached) {
    cached = (async () => {
      const raw = await loadPolyHavenModel(assetId, 20000, priority);
      if (!raw) return null;
      raw.rotation.y = rotY;
      const fitted = fitModelToBox(raw, targetW, targetH, targetD);
      fitted.updateMatrixWorld(true);

      const parts: InstancedPartSpec[] = [];
      fitted.traverse((child) => {
        const mesh = child as THREE.Mesh;
        if (!mesh.isMesh || !mesh.geometry || !mesh.material) return;
        const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
        if (!mat) return;
        const bakedGeo = mesh.geometry.clone();
        if (bakedGeo.attributes.position && !(bakedGeo.attributes.position.array instanceof Float32Array)) {
          bakedGeo.setAttribute('position', ensureFloatAttribute(bakedGeo.attributes.position));
        }
        if (bakedGeo.attributes.normal && !(bakedGeo.attributes.normal.array instanceof Float32Array)) {
          bakedGeo.setAttribute('normal', ensureFloatAttribute(bakedGeo.attributes.normal));
        }
        bakedGeo.applyMatrix4(mesh.matrixWorld);
        ensureUV2(bakedGeo);
        bakedGeo.userData.__sharedCache = true;
        mat.userData.__sharedCache = true;
        parts.push({ geometry: bakedGeo, material: mat });
      });
      return parts.length > 0 ? parts : null;
    })();
    instancedPartsCache.set(key, cached);
  }
  const result = await cached;
  if (!result) {
    instancedPartsCache.delete(key);
  }
  return result;
}

/**
 * Helper to ensure BufferGeometry has uv2 attribute required by Three.js aoMap.
 */
export function ensureUV2(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  if (geometry.attributes.uv && !geometry.attributes.uv2) {
    geometry.setAttribute('uv2', geometry.attributes.uv);
  }
  return geometry;
}

export function disposePBRSet(set: PBRMaterialMaps): void {
  set.map.dispose();
  set.roughnessMap.dispose();
  set.normalMap.dispose();
  set.aoMap.dispose();
}

/**
 * Soft radial alpha sprite texture for PointsMaterial emitters (steam, dust, fire, sparks)
 * so particles look organic instead of hard squares.
 */
export function createSoftParticleTexture(size = 64): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.32, 'rgba(255, 255, 255, 0.78)');
  grad.addColorStop(0.7, 'rgba(255, 255, 255, 0.22)');
  grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
