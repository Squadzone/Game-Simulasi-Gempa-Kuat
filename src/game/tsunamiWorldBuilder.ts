import * as THREE from 'three';
import {
  TSUNAMI_COASTAL_BREAKER,
  TSUNAMI_HOUSES,
  TSUNAMI_MEDKITS,
  TSUNAMI_MITIGATION_TASKS,
  TSUNAMI_OBSTACLES,
  TSUNAMI_PROTOCOL_STATIONS,
  TSUNAMI_VERTICAL_SHELTER,
  TSUNAMI_WORLD,
  getEvacRoadCenterX,
  getTsunamiTerrainHeight,
  smoothstep,
  type TsunamiRuntimeState,
} from './tsunamiEngine';
import {
  loadCoastalPolyHavenTexture,
  loadPolyHavenInstancedParts,
  loadPolyHavenModel,
  loadPolyHavenTexture,
  type PBRMaterialMaps,
} from '../utils/polyHavenLoader';
import shelterTentCanvasUrl from '../assets/images/shelter_tent_canvas_1798781852767.jpg';
import mcbBreakerPanelUrl from '../assets/images/mcb_breaker_panel_1798781846233.jpg';

export interface TsunamiOceanHandle {
  mesh: THREE.Mesh;
  sprayPoints: THREE.Points;
  material: THREE.ShaderMaterial;
  update: (timeSec: number, state: TsunamiRuntimeState, fogColor: THREE.Color, skyColor: THREE.Color) => void;
  dispose: () => void;
}

export interface TsunamiWorldOptions {
  isMobile?: boolean;
}

export interface TsunamiWorldHandle {
  group: THREE.Group;
  ocean: TsunamiOceanHandle;
  updateProgress?: (loaded: number, total: number) => void;
  updateObstacles: (params: {
    timeSec: number;
    active: boolean;
    breakerCut: boolean;
    usedMedkitIds: ReadonlySet<string>;
    completedProtocolIds?: ReadonlySet<string>;
    completedMitigationIds?: ReadonlySet<string>;
    stormMood?: number;
    activeMagnitude?: number;
  }) => void;
  loadAsyncAssets: (onProgress?: (loaded: number, total: number) => void) => Promise<void>;
  dispose: () => void;
}

function makeSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createSignTexture(title: string, subtitle: string, bg: string, fg: string, arrow?: 'up'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 220;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = fg;
  ctx.lineWidth = 10;
  ctx.strokeRect(12, 12, canvas.width - 24, canvas.height - 24);

  if (arrow === 'up') {
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(68, 56);
    ctx.lineTo(106, 118);
    ctx.lineTo(82, 118);
    ctx.lineTo(82, 166);
    ctx.lineTo(54, 166);
    ctx.lineTo(54, 118);
    ctx.lineTo(30, 118);
    ctx.closePath();
    ctx.fill();
  }

  ctx.fillStyle = fg;
  ctx.textAlign = arrow ? 'left' : 'center';
  ctx.textBaseline = 'middle';
  const textX = arrow ? 128 : 256;
  const maxW = arrow ? 350 : 444;
  ctx.font = 'bold 36px "Barlow Condensed", sans-serif';
  ctx.fillText(title, textX, 82, maxW);
  ctx.font = '600 24px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(subtitle, textX, 146, maxW);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createSprayTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  grad.addColorStop(0, 'rgba(244, 251, 255, 0.92)');
  grad.addColorStop(0.5, 'rgba(215, 236, 248, 0.45)');
  grad.addColorStop(1, 'rgba(180, 220, 240, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Real-time GLSL ocean + receding drawback + approaching/breaking tsunami wave shader.
 */
function createTsunamiOcean(isMobile = false): TsunamiOceanHandle {
  const geom = new THREE.PlaneGeometry(240, 325, isMobile ? 64 : 92, isMobile ? 96 : 132);
  geom.rotateX(-Math.PI / 2);
  // Center spans z = -182 .. +143
  geom.translate(0, 0, -19.5);

  const uniforms = {
    uTime: { value: 0 },
    uShoreZ: { value: 0 },
    uDrawback: { value: 0 },
    uWaveFrontZ: { value: -190 },
    uWaveHeight: { value: 0.45 },
    uInundation: { value: 0 },
    uBaseLevel: { value: 0.35 },
    uDeepColor: { value: new THREE.Color(0x0a3b5e) },
    uShallowColor: { value: new THREE.Color(0x1f8fa8) },
    uTurbidColor: { value: new THREE.Color(0x284e57) },
    uFoamColor: { value: new THREE.Color(0xeaf5fb) },
    uSkyColor: { value: new THREE.Color(0xaad5f2) },
    uFogColor: { value: new THREE.Color(0xbcd8ea) },
    uSunDir: { value: new THREE.Vector3(0.45, 0.72, -0.52).normalize() },
    uFogNear: { value: 55 },
    uFogFar: { value: 235 },
  };

  const vertexShader = /* glsl */ `
    uniform float uTime;
    uniform float uShoreZ;
    uniform float uDrawback;
    uniform float uWaveFrontZ;
    uniform float uWaveHeight;
    uniform float uInundation;
    uniform float uBaseLevel;

    varying vec3 vWorldPos;
    varying float vFoam;
    varying float vCrest;
    varying float vDepthMask;

    void main() {
      vec3 pos = position;

      // Multi-directional Gerstner-inspired swell
      float w1 = sin(pos.z * 0.19 - uTime * 1.65 + pos.x * 0.04);
      float w2 = sin(pos.z * 0.37 - uTime * 2.35 - pos.x * 0.09);
      float w3 = cos(pos.x * 0.24 + pos.z * 0.13 - uTime * 1.3);
      float swell = (w1 * 0.24 + w2 * 0.12 + w3 * 0.09) * (1.0 - 0.35 * uDrawback);

      // Drawback lowers sea level gently along shoreline and exposes sandy seabed
      float baseSea = uBaseLevel - uDrawback * 1.85;

      // Approaching & inundating tsunami crest wave profile
      float distFromFront = pos.z - uWaveFrontZ;
      float behindMask = smoothstep(5.0, -4.0, distFromFront);
      float frontDistAbs = max(0.0, -distFromFront);
      float crestGaussian = exp(-pow(distFromFront / 13.5, 2.0));
      // Steep forward wall curling slightly inward (+Z)
      float steepFace = smoothstep(9.0, -2.5, distFromFront) * smoothstep(-32.0, -4.0, distFromFront);

      float tsunamiRise = 0.0;
      float tsunamiFoam = 0.0;
      if (uWaveHeight > 0.75) {
        float boreHeight = mix(uWaveHeight * 0.42, uWaveHeight * 0.72, uInundation);
        tsunamiRise = (behindMask * boreHeight) + crestGaussian * (uWaveHeight * 0.56);
        tsunamiFoam = clamp(steepFace * 0.95 + crestGaussian * 0.72, 0.0, 1.0);
        // Subtle curling push at very top of wave front
        pos.z += steepFace * uWaveHeight * 0.24;
      }

      // Compute final surface height
      float h = baseSea + swell + tsunamiRise;

      // Taper wave edges softly far up the hill / far past shore during calm
      float calmShoreFade = smoothstep(uShoreZ + 12.0, uShoreZ - 6.0, pos.z);
      float floodFade = smoothstep(uWaveFrontZ + 10.0, uWaveFrontZ - 1.5, pos.z);
      float activeMask = max(calmShoreFade, floodFade * step(0.8, uWaveHeight));

      pos.y = mix(-8.8, h, activeMask);

      // Shore foam & wave crest foam
      float shoreBand = 1.0 - smoothstep(0.0, 5.2, abs(pos.z - uShoreZ));
      float waveBreakFoam = smoothstep(0.28, 0.44, w1 * 0.24 + w2 * 0.14);
      vFoam = clamp(shoreBand * 0.92 + tsunamiFoam + waveBreakFoam * 0.28, 0.0, 1.0);
      vCrest = crestGaussian * smoothstep(1.0, 6.0, uWaveHeight);
      vDepthMask = smoothstep(-95.0, uShoreZ, pos.z);

      vec4 world = modelMatrix * vec4(pos, 1.0);
      vWorldPos = world.xyz;
      gl_Position = projectionMatrix * viewMatrix * world;
    }
  `;

  const fragmentShader = /* glsl */ `
    uniform float uTime;
    uniform float uInundation;
    uniform vec3 uDeepColor;
    uniform vec3 uShallowColor;
    uniform vec3 uTurbidColor;
    uniform vec3 uFoamColor;
    uniform vec3 uSkyColor;
    uniform vec3 uFogColor;
    uniform vec3 uSunDir;
    uniform float uFogNear;
    uniform float uFogFar;

    varying vec3 vWorldPos;
    varying float vFoam;
    varying float vCrest;
    varying float vDepthMask;

    void main() {
      // Dynamic screen-space-like surface normal from analytic ripple derivatives
      vec2 p = vWorldPos.xz;
      float nx = cos(p.x * 0.42 + uTime * 1.4) * 0.14 + sin(p.y * 0.55 - uTime * 2.1) * 0.11;
      float nz = cos(p.y * 0.36 - uTime * 2.4) * 0.18 + cos(p.x * 0.28 + p.y * 0.19 - uTime * 1.2) * 0.1;
      vec3 N = normalize(vec3(-nx, 1.0, -nz));
      vec3 V = normalize(cameraPosition - vWorldPos);

      float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.4);
      vec3 H = normalize(uSunDir + V);
      float spec = pow(max(dot(N, H), 0.0), 64.0) * 0.85;

      // Water color blends deep blue -> turquoise shallow -> murky brown-teal tsunami surge
      vec3 baseWater = mix(uDeepColor, uShallowColor, clamp(vDepthMask, 0.0, 1.0));
      baseWater = mix(baseWater, uTurbidColor, clamp(uInundation * 0.78 + vCrest * 0.45, 0.0, 0.88));
      baseWater = mix(baseWater, uSkyColor * 0.92, fresnel * 0.48);

      // Animated lacy foam noise pattern
      float f1 = sin(p.x * 0.95 + uTime * 2.2) * cos(p.y * 1.15 - uTime * 1.8);
      float f2 = sin(p.x * 2.1 - p.y * 1.6 + uTime * 3.1);
      float foamNoise = smoothstep(-0.15, 0.65, f1 * 0.55 + f2 * 0.45 + vFoam * 0.85);
      float foamMix = clamp(vFoam * foamNoise * 1.15 + vCrest * 0.58, 0.0, 0.95);

      vec3 col = mix(baseWater, uFoamColor, foamMix);
      col += vec3(1.0, 0.97, 0.9) * spec * (1.0 - foamMix * 0.6);

      // Hide vertices sunken deep under beach/hill terrain
      float alpha = smoothstep(-8.2, -3.5, vWorldPos.y);
      if (alpha < 0.04) discard;
      alpha = clamp(alpha * mix(0.84, 0.97, foamMix + uInundation * 0.3), 0.0, 0.97);

      // Distance fog match
      float camDist = distance(cameraPosition, vWorldPos);
      float fogFactor = smoothstep(uFogNear, uFogFar, camDist);
      col = mix(col, uFogColor, fogFactor);

      gl_FragColor = vec4(col, alpha);
    }
  `;

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: true,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.Mesh(geom, material);
  mesh.renderOrder = 2;

  // Dynamic crest spray particles riding the tsunami wall
  const sprayCount = isMobile ? 100 : 180;
  const sprayPositions = new Float32Array(sprayCount * 3);
  const spraySeeds = new Float32Array(sprayCount);
  const rng = makeSeededRng(707);
  for (let i = 0; i < sprayCount; i++) {
    sprayPositions[i * 3] = (rng() - 0.5) * 92;
    sprayPositions[i * 3 + 1] = -20;
    sprayPositions[i * 3 + 2] = -180;
    spraySeeds[i] = rng();
  }
  const sprayGeo = new THREE.BufferGeometry();
  sprayGeo.setAttribute('position', new THREE.BufferAttribute(sprayPositions, 3));
  const sprayTex = createSprayTexture();
  const sprayMat = new THREE.PointsMaterial({
    map: sprayTex,
    size: 4.2,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    color: 0xeff7fc,
  });
  const sprayPoints = new THREE.Points(sprayGeo, sprayMat);
  sprayPoints.frustumCulled = false;

  const update = (
    timeSec: number,
    state: TsunamiRuntimeState,
    fogColor: THREE.Color,
    skyColor: THREE.Color,
  ) => {
    uniforms.uTime.value = timeSec;
    uniforms.uShoreZ.value = state.shorelineZ;
    uniforms.uDrawback.value = state.drawbackRatio;
    uniforms.uWaveFrontZ.value = state.waveFrontZ;
    uniforms.uWaveHeight.value = state.waveHeightM;
    uniforms.uInundation.value =
      state.phase === 'inundation' ? 1.0 : state.phase === 'approaching' ? 0.45 : state.phase === 'resolved' ? 0.65 : 0.0;
    uniforms.uBaseLevel.value = 0.38 - state.subsidenceM * 0.25;
    uniforms.uFogColor.value.copy(fogColor);
    uniforms.uSkyColor.value.copy(skyColor);

    const activeSpray =
      state.phase === 'approaching' || state.phase === 'inundation';
    sprayPoints.visible = activeSpray;
    if (activeSpray) {
      const attr = sprayGeo.getAttribute('position') as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      for (let i = 0; i < sprayCount; i++) {
        const s = spraySeeds[i];
        const lift = ((timeSec * (1.2 + s * 1.4) + s * 4.0) % 1.0);
        arr[i * 3 + 1] = state.waveHeightM * (0.42 + lift * 0.78);
        arr[i * 3 + 2] = state.waveFrontZ + (s - 0.5) * 8.0 + lift * 2.2;
      }
      attr.needsUpdate = true;
      sprayMat.size = 3.2 + state.waveHeightM * 0.28;
    }
  };

  const dispose = () => {
    geom.dispose();
    material.dispose();
    sprayGeo.dispose();
    sprayMat.dispose();
    sprayTex.dispose();
  };

  return { mesh, sprayPoints, material, update, dispose };
}

/**
 * Builds composite procedural coconut palm (5–8 parts) so tropical Indonesian beaches
 * complement Poly Haven island trees and rocky cliffs.
 */
function buildCoconutPalm(rng: () => number, scale = 1, allowShadows = true): THREE.Group {
  const g = new THREE.Group();
  const leanX = (rng() - 0.5) * 1.4;
  const leanZ = -0.6 - rng() * 0.8;
  const height = (6.8 + rng() * 2.8) * scale;

  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(leanX * 0.35, height * 0.38, leanZ * 0.25),
    new THREE.Vector3(leanX * 0.85, height * 0.72, leanZ * 0.7),
    new THREE.Vector3(leanX, height, leanZ),
  ]);

  const trunkGeo = new THREE.TubeGeometry(curve, 9, 0.22 * scale, 7, false);
  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0x7a5f46,
    roughness: 0.92,
    metalness: 0.02,
  });
  const trunk = new THREE.Mesh(trunkGeo, trunkMat);
  trunk.castShadow = allowShadows;
  trunk.receiveShadow = allowShadows;
  g.add(trunk);

  const top = new THREE.Vector3(leanX, height, leanZ);
  const frondMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color().setHSL(0.27 + (rng() - 0.5) * 0.04, 0.52, 0.29 + rng() * 0.05),
    roughness: 0.62,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });

  // Build gracefully curved drooping palm frond by bending ShapeGeometry vertices downward
  const frondShape = new THREE.Shape();
  frondShape.moveTo(0, 0);
  frondShape.quadraticCurveTo(0.46 * scale, 1.3 * scale, 0.24 * scale, 2.55 * scale);
  frondShape.quadraticCurveTo(0.08 * scale, 3.15 * scale, 0, 3.55 * scale);
  frondShape.quadraticCurveTo(-0.08 * scale, 3.15 * scale, -0.24 * scale, 2.55 * scale);
  frondShape.quadraticCurveTo(-0.46 * scale, 1.3 * scale, 0, 0);
  const frondGeo = new THREE.ShapeGeometry(frondShape, 9);
  frondGeo.rotateX(Math.PI * 0.5); // Lay flat along +Z
  const fp = frondGeo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < fp.count; i++) {
    const zVal = fp.getZ(i);
    const t = Math.max(0, Math.min(1, zVal / (3.55 * scale)));
    const xVal = fp.getX(i);
    // Natural upward arch near crown followed by tropical droop + slight V-fold
    const archY = Math.sin(t * Math.PI * 0.85) * 0.72 * scale - t * t * 1.48 * scale;
    const vFold = -Math.abs(xVal) * 0.22;
    fp.setY(i, archY + vFold);
  }
  frondGeo.computeVertexNormals();

  const crownPivot = new THREE.Group();
  crownPivot.name = 'palmCrown';
  crownPivot.position.copy(top);
  const frondCount = allowShadows ? 10 : 8;
  for (let i = 0; i < frondCount; i++) {
    const f = new THREE.Mesh(frondGeo, frondMat);
    const tier = i % 2 === 0 ? 0.14 : -0.14;
    f.rotation.y = (i / frondCount) * Math.PI * 2 + rng() * 0.22;
    f.rotation.x = tier + (rng() - 0.5) * 0.12;
    f.castShadow = allowShadows;
    crownPivot.add(f);
  }

  // Coconut cluster
  const cocoGeo = new THREE.SphereGeometry(0.18 * scale, 7, 6);
  const cocoMat = new THREE.MeshStandardMaterial({ color: 0x4f3822, roughness: 0.78 });
  for (let i = 0; i < 3; i++) {
    const c = new THREE.Mesh(cocoGeo, cocoMat);
    const a = (i / 3) * Math.PI * 2;
    c.position.set(Math.cos(a) * 0.24 * scale, -0.22 * scale, Math.sin(a) * 0.24 * scale);
    crownPivot.add(c);
  }
  g.add(crownPivot);
  return g;
}

/**
 * Builds composite Indonesian coastal house (7–9 parts) using local Poly Haven PBR textures.
 */
function buildModularHouse(
  spec: (typeof TSUNAMI_HOUSES)[number],
  wallMaps: PBRMaterialMaps | null,
  roofMaps: PBRMaterialMaps | null,
  woodMaps: PBRMaterialMaps | null,
  allowShadows = true,
): THREE.Group {
  const g = new THREE.Group();
  const baseY = getTsunamiTerrainHeight(spec.x, spec.z);
  g.position.set(spec.x, baseY, spec.z);
  g.rotation.y = spec.rotY;

  // 1. Raised concrete plinth foundation (extends deep into slope so never floats)
  const plinthMat = new THREE.MeshStandardMaterial({ color: 0x6f7378, roughness: 0.92, metalness: 0.04 });
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(spec.w + 0.5, 2.6, spec.d + 0.5), plinthMat);
  plinth.position.y = -0.8;
  plinth.receiveShadow = allowShadows;
  plinth.castShadow = allowShadows;
  g.add(plinth);

  // 2. Main plaster walls
  const wallMat = new THREE.MeshStandardMaterial({
    color: spec.wallTint,
    map: wallMaps?.map ?? null,
    normalMap: wallMaps?.normalMap ?? null,
    roughnessMap: wallMaps?.roughnessMap ?? null,
    roughness: 0.86,
    metalness: 0.02,
  });
  const body = new THREE.Mesh(new THREE.BoxGeometry(spec.w, spec.h, spec.d), wallMat);
  body.position.y = 0.5 + spec.h * 0.5;
  body.castShadow = allowShadows;
  body.receiveShadow = allowShadows;
  g.add(body);

  // 3. Overhanging pitched clay-tile roof (4-sided pyramid / hip roof)
  const roofMat = new THREE.MeshStandardMaterial({
    color: spec.roofTint,
    map: roofMaps?.map ?? null,
    normalMap: roofMaps?.normalMap ?? null,
    roughnessMap: roofMaps?.roughnessMap ?? null,
    roughness: 0.68,
    metalness: 0.06,
  });
  const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(spec.w, spec.d) * 0.8, 2.15, 4), roofMat);
  roof.rotation.y = Math.PI * 0.25;
  roof.scale.set(spec.w / Math.max(spec.w, spec.d) * 1.12, 1, spec.d / Math.max(spec.w, spec.d) * 1.12);
  roof.position.y = 0.5 + spec.h + 1.02;
  roof.castShadow = allowShadows;
  roof.receiveShadow = allowShadows;
  g.add(roof);

  // 4. Timber door + trim facing coastal road (-Z or +Z toward street)
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x6b472d,
    map: woodMaps?.map ?? null,
    normalMap: woodMaps?.normalMap ?? null,
    roughness: 0.74,
    metalness: 0.04,
  });
  const faceSign = spec.x < 0 ? 1 : -1;
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.05, 1.05), woodMat);
  door.position.set(faceSign * (spec.w * 0.5 + 0.03), 1.52, 0);
  g.add(door);

  // 5. Recessed reflective glass windows
  const winMat = new THREE.MeshStandardMaterial({
    color: 0x264154,
    roughness: 0.18,
    metalness: 0.45,
    emissive: 0x3b2c12,
    emissiveIntensity: 0.22,
  });
  for (const wz of [-spec.d * 0.28, spec.d * 0.28]) {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.18, 1.12), woodMat);
    frame.position.set(faceSign * (spec.w * 0.5 + 0.02), 2.35, wz);
    g.add(frame);
    const pane = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.96, 0.88), winMat);
    pane.position.set(faceSign * (spec.w * 0.5 + 0.03), 2.35, wz);
    g.add(pane);
  }

  // 6. Optional timber porch awning + support pillars
  if (spec.hasPorch) {
    const awning = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.16, spec.d * 0.78), roofMat);
    awning.position.set(faceSign * (spec.w * 0.5 + 0.78), 3.05, 0);
    awning.rotation.z = faceSign * -0.18;
    awning.castShadow = allowShadows;
    g.add(awning);
    for (const pz of [-spec.d * 0.32, spec.d * 0.32]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.55, 0.18), woodMat);
      post.position.set(faceSign * (spec.w * 0.5 + 1.4), 1.75, pz);
      g.add(post);
    }
  }

  return g;
}

function buildEvacSignpost(x: number, z: number, label: string, sub: string): THREE.Group {
  const g = new THREE.Group();
  const y = getTsunamiTerrainHeight(x, z);
  g.position.set(x, y, z);

  const poleMat = new THREE.MeshStandardMaterial({ color: 0xbac4ce, roughness: 0.35, metalness: 0.72 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.095, 3.15, 8), poleMat);
  // Offset pole cleanly behind the sign board (+Z side) so it never covers the front text facing -Z
  pole.position.set(0, 1.575, 0.13);
  pole.castShadow = true;
  g.add(pole);

  const boardTex = createSignTexture(label, sub, '#057a47', '#ffffff', 'up');
  const boardFaceMat = new THREE.MeshStandardMaterial({
    map: boardTex,
    roughness: 0.42,
    metalness: 0.08,
    emissive: 0x054a2a,
    emissiveIntensity: 0.25,
  });
  const boardEdgeMat = new THREE.MeshStandardMaterial({
    color: 0x045732,
    roughness: 0.55,
    metalness: 0.18,
  });
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(2.85, 1.22, 0.1),
    [boardEdgeMat, boardEdgeMat, boardEdgeMat, boardEdgeMat, boardFaceMat, boardFaceMat],
  );
  board.position.set(0, 3.15, 0);
  board.castShadow = true;
  g.add(board);

  return g;
}

function buildHilltopSafeZone(allowShadows: boolean): THREE.Group {
  const g = new THREE.Group();
  const cx = TSUNAMI_WORLD.safeZoneCenter.x;
  const cz = TSUNAMI_WORLD.safeZoneCenter.z;
  const cy = getTsunamiTerrainHeight(cx, cz);
  g.position.set(cx, cy, cz);

  // Paved safe plaza disk
  const plazaMat = new THREE.MeshStandardMaterial({
    color: 0x2c3e48,
    roughness: 0.88,
    metalness: 0.06,
  });
  const plaza = new THREE.Mesh(new THREE.CylinderGeometry(TSUNAMI_WORLD.safeZoneRadius, TSUNAMI_WORLD.safeZoneRadius + 0.8, 0.55, 32), plazaMat);
  plaza.position.y = 0.02;
  plaza.receiveShadow = allowShadows;
  g.add(plaza);

  // Bright green painted evacuation ring
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    roughness: 0.52,
    emissive: 0x047857,
    emissiveIntensity: 0.42,
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(TSUNAMI_WORLD.safeZoneRadius - 1.15, TSUNAMI_WORLD.safeZoneRadius - 0.15, 36), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.32;
  g.add(ring);

  // Entry gateway archway with main sign
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xd0d7de, roughness: 0.32, metalness: 0.78 });
  for (const px of [-4.1, 4.1]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 4.05, 10), steelMat);
    col.position.set(px, 2.025, -TSUNAMI_WORLD.safeZoneRadius + 1.48);
    col.castShadow = allowShadows;
    g.add(col);
  }
  const archTex = createSignTexture('TITIK KUMPUL TSUNAMI', 'ZONA AMAN · ≥ 20m dpl', '#047857', '#ffffff');
  const archEdgeMat = new THREE.MeshStandardMaterial({ color: 0x065f46, roughness: 0.45, metalness: 0.22 });
  const archFaceMat = new THREE.MeshStandardMaterial({ map: archTex, roughness: 0.4, emissive: 0x065f46, emissiveIntensity: 0.32 });
  const archBoard = new THREE.Mesh(
    new THREE.BoxGeometry(9.4, 2.25, 0.28),
    [archEdgeMat, archEdgeMat, archEdgeMat, archEdgeMat, archFaceMat, archFaceMat],
  );
  archBoard.position.set(0, 4.9, -TSUNAMI_WORLD.safeZoneRadius + 1.2);
  archBoard.castShadow = allowShadows;
  g.add(archBoard);

  // Emergency disaster relief shelter tent (Nano Banana ripstop navy canvas + valance + interior lantern)
  const tentCanvasTex = new THREE.TextureLoader().load(shelterTentCanvasUrl);
  tentCanvasTex.colorSpace = THREE.SRGBColorSpace;
  tentCanvasTex.wrapS = THREE.RepeatWrapping;
  tentCanvasTex.wrapT = THREE.RepeatWrapping;
  tentCanvasTex.repeat.set(3, 3);
  const tentMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: tentCanvasTex,
    roughness: 0.74,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });
  const tentTrimMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.52,
    metalness: 0.08,
  });
  const tentRoof = new THREE.Mesh(new THREE.ConeGeometry(4.45, 2.15, 4), tentMat);
  tentRoof.rotation.y = Math.PI * 0.25;
  tentRoof.position.set(0, 3.35, 4.2);
  tentRoof.castShadow = true;
  g.add(tentRoof);
  // High-visibility emergency rescue orange valance border around tent eaves
  const tentValance = new THREE.Mesh(new THREE.CylinderGeometry(3.15, 3.15, 0.24, 4, 1, true), tentTrimMat);
  tentValance.rotation.y = Math.PI * 0.25;
  tentValance.position.set(0, 2.28, 4.2);
  g.add(tentValance);
  // Hanging warm relief lantern under tent peak
  const lanternBulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 10, 10),
    new THREE.MeshStandardMaterial({
      color: 0xfffbeb,
      emissive: 0xfbbf24,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    }),
  );
  lanternBulb.position.set(0, 2.75, 4.2);
  g.add(lanternBulb);
  for (const [lx, lz] of [[-2.6, 1.6], [2.6, 1.6], [-2.6, 6.8], [2.6, 6.8]]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.6, 6), steelMat);
    p.position.set(lx, 1.45, lz);
    g.add(p);
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.14, 8), plazaMat);
    foot.position.set(lx, 0.22, lz);
    g.add(foot);
  }

  return g;
}

function disposeObjectResources(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const m = obj as THREE.Mesh;
      m.geometry?.dispose?.();
      if (Array.isArray(m.material)) {
        m.material.forEach((mat) => {
          (mat as THREE.MeshStandardMaterial).map?.dispose?.();
          mat.dispose?.();
        });
      } else {
        (m.material as THREE.MeshStandardMaterial)?.map?.dispose?.();
        m.material?.dispose?.();
      }
    }
  });
}

export function buildTsunamiWorld(
  renderer: THREE.WebGLRenderer,
  options: TsunamiWorldOptions = {},
): TsunamiWorldHandle {
  const isMobile = Boolean(options.isMobile);
  const allowShadows = false;
  const group = new THREE.Group();
  const maxAniso = isMobile ? Math.min(2, renderer.capabilities.getMaxAnisotropy()) : Math.min(4, renderer.capabilities.getMaxAnisotropy());
  let isDisposed = false;
  const ownGeos: THREE.BufferGeometry[] = [];
  const ownMats: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    ownGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    ownMats.push(m);
    return m;
  };

  // 1. Heightfield terrain mesh (x: -88..88, z: -180..180)
  const terrainGeo = new THREE.PlaneGeometry(176, 360, isMobile ? 56 : 76, isMobile ? 108 : 150);
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.getAttribute('position') as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);
  const cTmp = new THREE.Color();
  const cWetSand = new THREE.Color(0x7c684b);
  const cDrySand = new THREE.Color(0xcfb586);
  const cGrass = new THREE.Color(0x477738);
  const cCliff = new THREE.Color(0x69645e);
  const cRoad = new THREE.Color(0x363d46);

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const y = getTsunamiTerrainHeight(x, z);
    posAttr.setY(i, y);

    const roadX = getEvacRoadCenterX(z);
    const onCrossRoad = z >= TSUNAMI_WORLD.coastalRoadStartZ && z <= TSUNAMI_WORLD.coastalRoadEndZ && Math.abs(x) <= 46;
    const onClimbRoad = z >= TSUNAMI_WORLD.coastalRoadStartZ && z <= TSUNAMI_WORLD.hillTopStartZ + 8 && Math.abs(x - roadX) <= 3.8;
    const subtleVar = Math.sin(x * 0.23 + z * 0.17) * 0.055 + Math.cos(x * 0.41 - z * 0.31) * 0.035;

    if (onCrossRoad || onClimbRoad) {
      cTmp.copy(cRoad).offsetHSL(0, 0, subtleVar * 0.25);
    } else if (z < 4.5) {
      cTmp.copy(cWetSand).offsetHSL(0, 0, subtleVar * 0.55);
    } else if (z < TSUNAMI_WORLD.beachEndZ + 4) {
      cTmp.lerpColors(cWetSand, cDrySand, smoothstep(4.5, 16, z)).offsetHSL(0, 0, subtleVar * 0.65);
    } else if (Math.abs(x) > 37 && z > 8) {
      cTmp.lerpColors(cGrass, cCliff, smoothstep(37, 56, Math.abs(x))).offsetHSL(0, 0, subtleVar * 0.5);
    } else {
      cTmp.lerpColors(cDrySand, cGrass, smoothstep(26, 48, z)).offsetHSL(0, 0, subtleVar * 0.55);
    }
    colors[i * 3] = cTmp.r;
    colors[i * 3 + 1] = cTmp.g;
    colors[i * 3 + 2] = cTmp.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.9,
    metalness: 0.02,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = allowShadows;
  terrainMesh.updateMatrix();
  terrainMesh.matrixAutoUpdate = false;
  group.add(terrainMesh);

  // Subtle asphalt road center dashes up the hill
  const dashMat = new THREE.MeshStandardMaterial({
    color: 0xe6e1c8,
    roughness: 0.72,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const dashGeo = new THREE.BoxGeometry(0.28, 0.05, 2.2);
  const dashInst = new THREE.InstancedMesh(dashGeo, dashMat, 60);
  const dummy = new THREE.Object3D();
  let dIdx = 0;
  for (let x = -38; x <= 38; x += 6) {
    if (dIdx >= 60) break;
    const z = (TSUNAMI_WORLD.coastalRoadStartZ + TSUNAMI_WORLD.coastalRoadEndZ) * 0.5;
    dummy.position.set(x, getTsunamiTerrainHeight(x, z) + 0.04, z);
    dummy.rotation.set(0, Math.PI * 0.5, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    dashInst.setMatrixAt(dIdx++, dummy.matrix);
  }
  for (let z = TSUNAMI_WORLD.coastalRoadEndZ + 2; z <= TSUNAMI_WORLD.hillTopStartZ; z += 5.2) {
    if (dIdx >= 60) break;
    const rx = getEvacRoadCenterX(z);
    const rxNext = getEvacRoadCenterX(z + 2);
    const y = getTsunamiTerrainHeight(rx, z);
    const yNext = getTsunamiTerrainHeight(rxNext, z + 2);
    dummy.position.set(rx, y + 0.05, z);
    dummy.rotation.set(Math.atan2(y - yNext, 2), Math.atan2(rxNext - rx, 2), 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    dashInst.setMatrixAt(dIdx++, dummy.matrix);
  }
  dashInst.count = dIdx;
  dashInst.computeBoundingSphere();
  dashInst.updateMatrix();
  dashInst.matrixAutoUpdate = false;
  group.add(dashInst);

  // 2. Real-time GLSL Ocean & Tsunami wave mesh + crest spray
  const ocean = createTsunamiOcean(isMobile);
  group.add(ocean.mesh);
  group.add(ocean.sprayPoints);

  // 3. Coastal village houses (placeholder group upgraded with Poly Haven textures async)
  const houseContainer = new THREE.Group();
  const houseEntries: Array<{
    group: THREE.Group;
    baseRotY: number;
    baseY: number;
    damageTier: 1 | 2 | 3;
    leanDir: number;
  }> = [];
  const buildHouses = (
    wallMaps: PBRMaterialMaps | null,
    roofMaps: PBRMaterialMaps | null,
    woodMaps: PBRMaterialMaps | null,
  ) => {
    while (houseContainer.children.length > 0) {
      const oldHouse = houseContainer.children[0];
      houseContainer.remove(oldHouse);
      disposeObjectResources(oldHouse);
    }
    houseEntries.length = 0;
    TSUNAMI_HOUSES.forEach((spec, idx) => {
      const hg = buildModularHouse(spec, wallMaps, roofMaps, woodMaps, allowShadows);
      houseContainer.add(hg);
      houseEntries.push({
        group: hg,
        baseRotY: spec.rotY,
        baseY: hg.position.y,
        damageTier: idx % 3 === 0 ? 1 : idx % 3 === 1 ? 2 : 3,
        leanDir: idx % 2 === 0 ? 1 : -1,
      });
    });
  };
  buildHouses(null, null, null);
  group.add(houseContainer);

  // 4. Evacuation signposts along entire beach -> road -> village -> hill route (on road shoulders)
  const signPositions: Array<[number, number, string, string]> = [
    [6, 22.8, 'EVAKUASI TSUNAMI', 'Lari ke Bukit ↑'],
    [-8.4, 36.8, 'JALUR EVAKUASI', 'Menuju Perbukitan'],
    [getEvacRoadCenterX(62) + 5.4, 62, 'TERUS NAIK BUKIT', 'Jauhi Pantai & Sungai'],
    [getEvacRoadCenterX(96) + 5.6, 96, 'ZONA AMAN ≥ 20m', 'Titik Kumpul di Atas'],
    [getEvacRoadCenterX(126) - 5.6, 126, 'TITIK KUMPUL 30m', 'Tetap Tenang & Tertib'],
  ];
  const signpostGroup = new THREE.Group();
  for (const [sx, sz, title, sub] of signPositions) {
    signpostGroup.add(buildEvacSignpost(sx, sz, title, sub));
  }
  group.add(signpostGroup);

  // 5. Hilltop Safe Zone Plaza
  const hilltopSafeZone = buildHilltopSafeZone(allowShadows);
  group.add(hilltopSafeZone);

  // 6. Tropical Coconut Palms lining beach & village edges (clear of asphalt road & houses)
  const rng = makeSeededRng(2026);
  const palmGroup = new THREE.Group();
  const palmSpots: Array<[number, number, number]> = [
    [-22, 8, 1.05], [-16, 16, 0.96], [-28, 18, 1.1], [21, 9, 1.04], [27, 15, 0.98], [15, 19, 0.92],
    [-35, 21.5, 1.0], [35, 21.5, 1.08], [-11, 37, 0.88], [11, 37, 0.94], [-25, 51, 1.05], [26, 52, 1.02],
    [-24, 68, 0.98], [31, 70, 1.04], [-14, 82, 0.92], [14, 84, 0.96],
  ];
  const activePalmSpots = isMobile ? palmSpots.filter((_, i) => i % 3 !== 2) : palmSpots;
  const palmCrowns: THREE.Object3D[] = [];
  for (const [px, pz, sc] of activePalmSpots) {
    const palm = buildCoconutPalm(rng, sc, allowShadows);
    palm.position.set(px, getTsunamiTerrainHeight(px, pz) - 0.1, pz);
    palmGroup.add(palm);
    const crown = palm.getObjectByName('palmCrown');
    if (crown) palmCrowns.push(crown);
  }
  group.add(palmGroup);

  // 7. Post-quake coastal obstacles (fallen trees, damaged house rubble, snapped utility poles, overturned cars, barriers, landslides)
  const obstacleRoot = new THREE.Group();
  obstacleRoot.visible = false;
  const obstacleGroups = new Map<string, THREE.Group>();
  const wireSparkMeshes: THREE.Mesh[] = [];
  const hazardLightMats: THREE.MeshStandardMaterial[] = [];

  const obsLogMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x6b4a2f, roughness: 0.9 }));
  const obsRootSoilMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4b3621, roughness: 0.96 }));
  const obsFrondMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x2f7d32, roughness: 0.78, side: THREE.DoubleSide }),
  );
  const obsStripeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xb45309,
      emissiveIntensity: 0.35,
      roughness: 0.55,
    }),
  );
  const obsConcreteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.85 }));
  const obsPlasterMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe6ded0, roughness: 0.9 }));
  const obsBrickMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x9a3d2a, roughness: 0.88 }));
  const obsTileMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xb85233, roughness: 0.82 }));
  const obsTimberMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x7a5130, roughness: 0.88 }));
  const obsDangerMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x6c5848, roughness: 0.93 }));
  const obsRockMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x757b82, roughness: 0.9 }));
  const obsCableMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.4 }));
  const obsPoleMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.72, metalness: 0.22 }));
  const obsInsulatorMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.3, metalness: 0.1 }));
  const obsSparkMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xe0f2fe, emissive: 0x38bdf8, emissiveIntensity: 2.2 }),
  );
  const obsCarBodyBlueMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1d4e89, roughness: 0.34, metalness: 0.62 }),
  );
  const obsCarBodyRedMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x9f2c2c, roughness: 0.36, metalness: 0.58 }),
  );
  const obsCarGlassMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.2, metalness: 0.75 }),
  );
  const obsCarUnderMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x262b33, roughness: 0.82, metalness: 0.4 }),
  );
  const obsTireMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x17191d, roughness: 0.92 }));
  const obsRimMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.32, metalness: 0.72 }));
  const dangerRingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xb91c1c,
      emissiveIntensity: 0.4,
      transparent: true,
      opacity: 0.5,
      side: THREE.DoubleSide,
    }),
  );

  let carColorIdx = 0;
  for (const obs of TSUNAMI_OBSTACLES) {
    const og = new THREE.Group();
    const gy = getTsunamiTerrainHeight(obs.x, obs.z);
    og.position.set(obs.x, gy, obs.z);
    if (obs.rotY) og.rotation.y = obs.rotY;

    if (obs.visualType === 'concrete_barrier') {
      const base = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(obs.w, 0.42, 0.68)), obsConcreteMat);
      base.position.y = 0.21;
      const upper = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(obs.w * 0.96, 0.34, 0.4)), obsConcreteMat);
      upper.position.y = 0.56;
      const stripe = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(obs.w * 0.98, 0.13, 0.44)), obsStripeMat);
      stripe.position.y = 0.62;
      const chunkL = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(0.24, 0)), obsConcreteMat);
      chunkL.position.set(-obs.w * 0.45, 0.18, 0.48);
      const chunkR = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(0.2, 0)), obsConcreteMat);
      chunkR.position.set(obs.w * 0.32, 0.15, -0.45);
      og.add(base, upper, stripe, chunkL, chunkR);
    } else if (obs.visualType === 'fallen_tree') {
      // Uprooted tropical coconut palm sprawling across the road (jumpable [Space])
      const trunk = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.22, 0.35, obs.w, 9)), obsLogMat);
      trunk.rotation.z = Math.PI * 0.5;
      trunk.position.y = 0.29;
      og.add(trunk);

      // Exposed root ball on left roadside
      const rootBall = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(0.56, 0)), obsRootSoilMat);
      rootBall.position.set(-obs.w * 0.48, 0.42, 0);
      rootBall.scale.set(0.85, 1.0, 1.15);
      og.add(rootBall);

      // Splayed green palm fronds on right crown end
      const frondGeo = trackGeo(new THREE.BoxGeometry(1.55, 0.05, 0.42));
      for (let f = 0; f < 5; f++) {
        const frond = new THREE.Mesh(frondGeo, obsFrondMat);
        const angle = -0.75 + f * 0.38;
        frond.position.set(obs.w * 0.46 + Math.cos(angle) * 0.55, 0.36 + (f % 2) * 0.14, Math.sin(angle) * 0.65);
        frond.rotation.set(0.18 * (f - 2), angle, -0.18);
        og.add(frond);
      }

      // Subtle high-visibility jump stripe along upper trunk edge
      const stripe = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(obs.w * 0.72, 0.05, 0.34)), obsStripeMat);
      stripe.position.set(-0.15, 0.56, 0);
      og.add(stripe);
    } else if (obs.visualType === 'snapped_pole_wire') {
      // Snapped concrete utility pole leaning dangerously across the road with sparking sagging cable (crouch [C])
      const stumpL = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.17, 1.25, 8)), obsPoleMat);
      stumpL.position.set(-obs.w * 0.52, 0.62, 0);
      const snappedTopL = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.1, 0.14, 3.6, 8)), obsPoleMat);
      snappedTopL.position.set(-obs.w * 0.44, 2.55, 0.05);
      snappedTopL.rotation.z = -0.34;
      const crossArmL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.15, 0.1, 0.12)), obsCableMat);
      crossArmL.position.set(-obs.w * 0.36, 3.6, 0.05);
      crossArmL.rotation.z = -0.34;
      const insL = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.06, 0.07, 0.16, 6)), obsInsulatorMat);
      insL.position.set(-obs.w * 0.32, 3.72, 0.05);

      const pR = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.11, 0.15, 4.3, 8)), obsPoleMat);
      pR.position.set(obs.w * 0.52, 2.05, 0);
      pR.rotation.z = 0.22;
      const crossArmR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.1, 0.1, 0.12)), obsCableMat);
      crossArmR.position.set(obs.w * 0.46, 3.65, 0);
      crossArmR.rotation.z = 0.22;

      const wireCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-obs.w * 0.38, 3.25, 0.04),
        new THREE.Vector3(-obs.w * 0.18, 1.56, 0.06),
        new THREE.Vector3(0, 1.42, 0),
        new THREE.Vector3(obs.w * 0.18, 1.56, -0.05),
        new THREE.Vector3(obs.w * 0.44, 3.3, 0),
      ]);
      const wireMesh = new THREE.Mesh(trackGeo(new THREE.TubeGeometry(wireCurve, 12, 0.045, 6, false)), obsCableMat);
      const wireCurve2 = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-obs.w * 0.38, 3.45, -0.18),
        new THREE.Vector3(0, 1.58, -0.12),
        new THREE.Vector3(obs.w * 0.44, 3.48, -0.16),
      ]);
      const wireMesh2 = new THREE.Mesh(trackGeo(new THREE.TubeGeometry(wireCurve2, 10, 0.032, 6, false)), obsCableMat);

      const spark = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.18, 0)), obsSparkMat);
      spark.position.set(0, 1.42, 0);
      const spark2 = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.13, 0)), obsSparkMat);
      spark2.position.set(-obs.w * 0.18, 1.58, 0.05);
      og.add(stumpL, snappedTopL, crossArmL, insL, pR, crossArmR, wireMesh, wireMesh2, spark, spark2);
      wireSparkMeshes.push(spark, spark2);
    } else if (obs.visualType === 'overturned_car') {
      // Flipped / rolled-over passenger car on the evacuation road with blinking amber hazard lights
      const ring = new THREE.Mesh(trackGeo(new THREE.RingGeometry(1.45, 1.68, 22)), dangerRingMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.06;
      og.add(ring);

      const carBodyMat = carColorIdx++ % 2 === 0 ? obsCarBodyBlueMat : obsCarBodyRedMat;
      const carPivot = new THREE.Group();
      carPivot.position.set(0, 0.68, 0);
      // Roll upside-down + slight realistic tilt so wheels point skyward
      carPivot.rotation.set(0.06, 0, Math.PI * 0.92);

      const chassis = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.74, 0.62, 3.35)), carBodyMat);
      chassis.position.y = 0.12;
      const cabin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.52, 0.56, 1.72)), carBodyMat);
      cabin.position.set(0, 0.62, -0.1);
      const windshield = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.56, 0.44, 1.5)), obsCarGlassMat);
      windshield.position.set(0, 0.6, -0.1);
      const underbelly = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.54, 0.14, 3.1)), obsCarUnderMat);
      underbelly.position.y = -0.22;

      const wheelGeo = trackGeo(new THREE.CylinderGeometry(0.32, 0.32, 0.24, 12));
      const rimGeo = trackGeo(new THREE.CylinderGeometry(0.17, 0.17, 0.26, 8));
      const wheelPositions: Array<[number, number]> = [
        [-0.86, 1.05],
        [0.86, 1.05],
        [-0.86, -1.05],
        [0.86, -1.05],
      ];
      for (const [wx, wz] of wheelPositions) {
        const tire = new THREE.Mesh(wheelGeo, obsTireMat);
        tire.rotation.z = Math.PI * 0.5;
        tire.position.set(wx, -0.22, wz);
        const rim = new THREE.Mesh(rimGeo, obsRimMat);
        rim.rotation.z = Math.PI * 0.5;
        rim.position.set(wx, -0.22, wz);
        carPivot.add(tire, rim);
      }

      const hazardMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xf59e0b,
          emissive: 0xf59e0b,
          emissiveIntensity: 1.8,
          roughness: 0.3,
        }),
      );
      hazardLightMats.push(hazardMat);
      const lampGeo = trackGeo(new THREE.BoxGeometry(0.34, 0.16, 0.08));
      for (const lx of [-0.62, 0.62]) {
        for (const lz of [-1.69, 1.69]) {
          const lamp = new THREE.Mesh(lampGeo, hazardMat);
          lamp.position.set(lx, 0.16, lz);
          carPivot.add(lamp);
        }
      }

      carPivot.add(chassis, cabin, windshield, underbelly);
      og.add(carPivot);
    } else if (obs.visualType === 'damaged_house_debris') {
      // Collapsed brick/plaster wall slabs, shattered clay roof tiles, and broken timber rafters
      const ring = new THREE.Mesh(trackGeo(new THREE.RingGeometry(obs.w * 0.42, obs.w * 0.52, 20)), dangerRingMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.06;
      og.add(ring);

      const wallSlab1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.45, 0.92, 0.22)), obsPlasterMat);
      wallSlab1.position.set(-0.35, 0.38, -0.18);
      wallSlab1.rotation.set(0.45, 0.28, -0.52);

      const brickSlab = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.18, 0.68, 0.24)), obsBrickMat);
      brickSlab.position.set(0.48, 0.28, 0.3);
      brickSlab.rotation.set(-0.55, -0.4, 0.35);

      const roofPiece = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.65, 0.14, 1.15)), obsTileMat);
      roofPiece.position.set(0.05, 0.58, 0.04);
      roofPiece.rotation.set(0.28, -0.2, 0.42);

      const beam1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.15, 0.14, 0.16)), obsTimberMat);
      beam1.position.set(0.1, 0.42, -0.42);
      beam1.rotation.set(0.12, 0.55, -0.22);

      const beam2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.85, 0.13, 0.14)), obsTimberMat);
      beam2.position.set(-0.22, 0.26, 0.52);
      beam2.rotation.set(-0.18, -0.42, 0.16);

      og.add(wallSlab1, brickSlab, roofPiece, beam1, beam2);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.4;
        const r = 0.62 + (i % 2) * 0.38;
        const chunk = new THREE.Mesh(
          trackGeo(new THREE.DodecahedronGeometry(0.18 + (i % 3) * 0.07, 0)),
          i % 2 === 0 ? obsBrickMat : obsTileMat,
        );
        chunk.position.set(Math.cos(a) * r, 0.16, Math.sin(a) * r * 0.85);
        og.add(chunk);
      }
    } else {
      // Hillside landslide (mud mounds + jagged rocks + broken branches)
      const ring = new THREE.Mesh(trackGeo(new THREE.RingGeometry(obs.w * 0.38, obs.w * 0.48, 20)), dangerRingMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.06;
      og.add(ring);

      const mound = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(1.12, 10, 7)), obsDangerMat);
      mound.scale.set(1.15, 0.42, 0.95);
      mound.position.y = 0.12;
      og.add(mound);

      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        const r = 0.32 + (i % 3) * 0.32;
        const rock = new THREE.Mesh(
          trackGeo(new THREE.DodecahedronGeometry(0.28 + (i % 3) * 0.13, 0)),
          i % 2 === 0 ? obsRockMat : obsDangerMat,
        );
        rock.position.set(Math.cos(a) * r, 0.24 + (i % 2) * 0.16, Math.sin(a) * r * 0.82);
        og.add(rock);
      }
    }
    obstacleGroups.set(obs.id, og);
    obstacleRoot.add(og);
  }
  group.add(obstacleRoot);

  // 8. Composite Coastal PLN Power Breaker Cabinet (turns off live sagging wires!)
  const breakerGroup = new THREE.Group();
  breakerGroup.position.set(
    TSUNAMI_COASTAL_BREAKER.x,
    getTsunamiTerrainHeight(TSUNAMI_COASTAL_BREAKER.x, TSUNAMI_COASTAL_BREAKER.z),
    TSUNAMI_COASTAL_BREAKER.z,
  );
  const breakerPlinth = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.84, 0.34, 0.56)), obsConcreteMat);
  breakerPlinth.position.y = 0.12;
  const breakerPostL = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.055, 0.06, 1.42, 8)), obsPoleMat);
  breakerPostL.position.set(-0.24, 0.78, 0);
  const breakerPostR = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.055, 0.06, 1.42, 8)), obsPoleMat);
  breakerPostR.position.set(0.24, 0.78, 0);

  const coastalMcbTex = new THREE.TextureLoader().load(mcbBreakerPanelUrl);
  coastalMcbTex.colorSpace = THREE.SRGBColorSpace;
  coastalMcbTex.anisotropy = maxAniso;
  const coastalMcbFaceMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: coastalMcbTex,
      roughness: 0.36,
      metalness: 0.45,
    }),
  );
  const breakerBox = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.68, 0.78, 0.36)),
    [obsPoleMat, obsPoleMat, obsPoleMat, obsPoleMat, coastalMcbFaceMat, coastalMcbFaceMat],
  );
  breakerBox.position.y = 1.52;
  const breakerHood = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.76, 0.08, 0.46)), obsPoleMat);
  breakerHood.position.set(0, 1.94, 0);
  breakerHood.rotation.x = 0.08;
  const breakerLever = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.08, 0.12)), obsStripeMat);
  breakerLever.position.set(-0.14, 1.44, -0.22);
  const breakerLedMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 1.6 }),
  );
  const breakerLed = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.072, 10, 10)), breakerLedMat);
  breakerLed.position.set(0.18, 1.72, -0.21);
  breakerGroup.add(breakerPlinth, breakerPostL, breakerPostR, breakerBox, breakerHood, breakerLever, breakerLed);
  group.add(breakerGroup);

  // 9. Emergency Medkit Stations along beach -> village -> hill
  const medkitGroups = new Map<string, THREE.Group>();
  const medkitRingGeo = trackGeo(new THREE.RingGeometry(0.32, 0.48, 20));
  const medkitRingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x16a34a,
      emissiveIntensity: 0.75,
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
    }),
  );
  const medkitFallbackGeo = trackGeo(new THREE.BoxGeometry(0.42, 0.24, 0.32));
  const medkitFallbackMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.38 }));
  const medkitFallbacks = new Map<string, THREE.Mesh>();
  for (const mk of TSUNAMI_MEDKITS) {
    const mg = new THREE.Group();
    mg.position.set(mk.x, getTsunamiTerrainHeight(mk.x, mk.z), mk.z);
    const ring = new THREE.Mesh(medkitRingGeo, medkitRingMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.08;
    const box = new THREE.Mesh(medkitFallbackGeo, medkitFallbackMat);
    box.position.y = 0.14;
    mg.add(ring, box);
    medkitFallbacks.set(mk.id, box);
    medkitGroups.set(mk.id, mg);
    group.add(mg);
  }

  // 10. 5 Authentic Coastal Tsunami SOP Stations (active across M 7.4 / M 8.2 / M 9.1)
  interface ProtocolStationVisual {
    id: string;
    visualType: (typeof TSUNAMI_PROTOCOL_STATIONS)[number]['visualType'];
    group: THREE.Group;
    ringMat: THREE.MeshStandardMaterial;
    ringMesh: THREE.Mesh;
    ledMat: THREE.MeshStandardMaterial;
    partPivot?: THREE.Object3D;
    signPivot?: THREE.Group;
  }
  const protocolVisuals: ProtocolStationVisual[] = [];
  const protoRingGeo = trackGeo(new THREE.RingGeometry(0.62, 0.86, 24));
  const protoSignTex = createSignTexture('JALUR EVAKUASI', 'NAIK KE BUKIT', '#047857', '#ecfdf5', 'up');
  const protoSignMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: protoSignTex,
      roughness: 0.4,
      emissive: 0x064e3b,
      emissiveIntensity: 0.45,
    }),
  );
  const protoBagMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.62, metalness: 0.08 }),
  );
  const protoBagTrimMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.45, metalness: 0.1 }),
  );
  const protoGasMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.36, metalness: 0.45 }),
  );
  const protoValveMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35, metalness: 0.6 }),
  );
  const protoRadioMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.38, metalness: 0.55 }),
  );
  const protoCrateMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.82, metalness: 0.05 }),
  );

  for (const st of TSUNAMI_PROTOCOL_STATIONS) {
    const sg = new THREE.Group();
    sg.position.set(st.x, getTsunamiTerrainHeight(st.x, st.z), st.z);

    const ringMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.85,
        transparent: true,
        opacity: 0.8,
        side: THREE.DoubleSide,
      }),
    );
    const ringMesh = new THREE.Mesh(protoRingGeo, ringMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.y = 0.09;
    sg.add(ringMesh);

    const ledMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.5,
      }),
    );

    let partPivot: THREE.Object3D | undefined;
    let signPivot: THREE.Group | undefined;

    if (st.visualType === 'siren') {
      const plinth = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.7, 0.3, 0.7)), obsConcreteMat);
      plinth.position.y = 0.14;
      const pole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.11, 3.2, 10)), obsPoleMat);
      pole.position.y = 1.7;
      const box = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.56, 0.32)), obsPoleMat);
      box.position.set(0, 1.38, -0.14);
      const hornPivot = new THREE.Group();
      hornPivot.position.y = 3.25;
      for (let h = 0; h < 2; h++) {
        const horn = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.24, 0.44, 12, 1, true)), protoBagTrimMat);
        horn.rotation.z = h === 0 ? Math.PI / 2 : -Math.PI / 2;
        horn.position.x = h === 0 ? 0.24 : -0.24;
        hornPivot.add(horn);
      }
      const strobe = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.14, 12, 10)), ledMat);
      strobe.position.y = 3.55;
      sg.add(plinth, pole, box, hornPivot, strobe);
      partPivot = hornPivot;
    } else if (st.visualType === 'go_bag') {
      const crate = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.95, 0.42, 0.72)), protoCrateMat);
      crate.position.y = 0.21;
      const bagGroup = new THREE.Group();
      bagGroup.position.y = 0.42;
      const body = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.56, 0.66, 0.36)), protoBagMat);
      body.position.y = 0.34;
      const pocket = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.4, 0.28, 0.12)), protoBagTrimMat);
      pocket.position.set(0, 0.24, -0.22);
      const strapL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 0.52, 0.08)), protoRadioMat);
      strapL.position.set(-0.16, 0.36, 0.2);
      const strapR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 0.52, 0.08)), protoRadioMat);
      strapR.position.set(0.16, 0.36, 0.2);
      const badge = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.09, 10, 10)), ledMat);
      badge.position.set(0, 0.84, 0);
      bagGroup.add(body, pocket, strapL, strapR, badge);
      sg.add(crate, bagGroup);
      partPivot = bagGroup;
    } else if (st.visualType === 'gas_valve') {
      const slab = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.0, 0.24, 0.8)), obsConcreteMat);
      slab.position.y = 0.11;
      const tank = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.28, 0.28, 0.92, 14)), protoGasMat);
      tank.position.set(-0.12, 0.66, 0);
      const collar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.22, 0.18, 12)), protoGasMat);
      collar.position.set(-0.12, 1.18, 0);
      const pipe = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.055, 0.055, 0.72, 10)), obsPoleMat);
      pipe.rotation.z = Math.PI / 2;
      pipe.position.set(0.16, 1.12, 0);
      const wheel = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.16, 0.036, 8, 16)), protoValveMat);
      wheel.position.set(0.32, 1.32, 0);
      wheel.rotation.x = Math.PI / 2;
      const led = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.085, 10, 10)), ledMat);
      led.position.set(-0.12, 1.46, 0);
      sg.add(slab, tank, collar, pipe, wheel, led);
      partPivot = wheel;
    } else if (st.visualType === 'evac_sign') {
      const base = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.8, 0.24, 0.65)), obsConcreteMat);
      base.position.y = 0.11;
      const sp = new THREE.Group();
      sp.position.y = 0.2;
      const post = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.065, 0.075, 2.55, 8)), obsPoleMat);
      post.position.y = 1.28;
      const board = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(1.5, 0.68, 0.1)),
        [obsPoleMat, obsPoleMat, obsPoleMat, obsPoleMat, protoSignMat, protoSignMat],
      );
      board.position.y = 2.42;
      const lamp = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.1, 10, 10)), ledMat);
      lamp.position.y = 2.88;
      sp.add(post, board, lamp);
      sp.rotation.z = -0.44;
      sg.add(base, sp);
      signPivot = sp;
    } else {
      const deskTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.45, 0.12, 0.72)), protoCrateMat);
      deskTop.position.y = 0.92;
      const legL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.1, 0.92, 0.62)), obsPoleMat);
      legL.position.set(-0.62, 0.46, 0);
      const legR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.1, 0.92, 0.62)), obsPoleMat);
      legR.position.set(0.62, 0.46, 0);
      const radioBox = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.48, 0.26, 0.28)), protoRadioMat);
      radioBox.position.set(-0.22, 1.11, 0);
      const antenna = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.02, 0.032, 1.5, 8)), obsPoleMat);
      antenna.position.set(-0.38, 1.9, 0);
      const clipboard = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 0.04, 0.4)), protoBagTrimMat);
      clipboard.position.set(0.34, 1.0, 0.05);
      const beacon = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.12, 12, 10)), ledMat);
      beacon.position.set(-0.38, 2.7, 0);
      sg.add(deskTop, legL, legR, radioBox, antenna, clipboard, beacon);
      partPivot = beacon;
    }

    group.add(sg);
    protocolVisuals.push({
      id: st.id,
      visualType: st.visualType,
      group: sg,
      ringMat,
      ringMesh,
      ledMat,
      partPivot,
      signPivot,
    });
  }

  // 11. Authentic Indonesian Vertical Evacuation Shelter (TES — Tempat Evakuasi Sementara)
  const tesGroup = new THREE.Group();
  const tes = TSUNAMI_VERTICAL_SHELTER;
  const tesConcreteMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xc8d0d6, roughness: 0.84, metalness: 0.04 }),
  );
  const tesSlabTopMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x9aa6b0, roughness: 0.78, metalness: 0.08 }),
  );
  const tesRailMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xe69f00, roughness: 0.45, metalness: 0.42 }),
  );
  const tesDarkSteelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x26323d, roughness: 0.42, metalness: 0.58 }),
  );
  const tesSafeDeckMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.68, metalness: 0.06 }),
  );
  const tesBeaconMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x16a34a,
      emissiveIntensity: 1.8,
    }),
  );
  const tesSignTexMain = createSignTexture(
    'GEDUNG TES PESISIR',
    'EVAKUASI VERTIKAL ≥ 21 m',
    '#0f766e',
    '#f0fdfa',
    'up',
  );
  const tesSignTexMainMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tesSignTexMain,
      roughness: 0.38,
      emissive: 0x115e59,
      emissiveIntensity: 0.45,
    }),
  );
  const tesSignTexEntry = createSignTexture(
    'MASUK TES',
    'NAIK KE DEK ATAP AMAN',
    '#b45309',
    '#fefce8',
  );
  const tesSignTexEntryMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tesSignTexEntry,
      roughness: 0.38,
      emissive: 0x78350f,
      emissiveIntensity: 0.42,
    }),
  );
  const tesScaleCanvas = document.createElement('canvas');
  tesScaleCanvas.width = 128;
  tesScaleCanvas.height = 512;
  const sCtx = tesScaleCanvas.getContext('2d')!;
  sCtx.fillStyle = '#0f172a';
  sCtx.fillRect(0, 0, 128, 512);
  const marks = [
    { y: 460, label: '3m', color: '#22c55e' },
    { y: 365, label: '7m', color: '#eab308' },
    { y: 260, label: '12m', color: '#f97316' },
    { y: 155, label: '16m', color: '#ef4444' },
    { y: 58, label: '21m', color: '#10b981' },
  ];
  for (const m of marks) {
    sCtx.fillStyle = m.color;
    sCtx.fillRect(10, m.y - 6, 108, 12);
    sCtx.fillStyle = '#ffffff';
    sCtx.font = 'bold 28px "Barlow Condensed", sans-serif';
    sCtx.textAlign = 'center';
    sCtx.fillText(m.label, 64, m.y - 16);
  }
  const tesScaleTex = new THREE.CanvasTexture(tesScaleCanvas);
  tesScaleTex.colorSpace = THREE.SRGBColorSpace;
  const tesScaleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tesScaleTex,
      roughness: 0.42,
      emissive: 0x0f172a,
      emissiveIntensity: 0.25,
    }),
  );

  // Structural pilotis columns (deep anchored below ground into terrain)
  const colXs = [tes.minX + 0.35, tes.westLandingMaxX, -24.0, tes.eastLandingMinX, tes.maxX - 0.35];
  const colZs = [tes.minZ + 0.35, tes.southLaneMaxZ, tes.northLaneMinZ, tes.maxZ - 0.35];
  const colGeo = trackGeo(new THREE.BoxGeometry(0.56, tes.roofDeckY + 1.0, 0.56));
  for (const cx of colXs) {
    for (const cz of colZs) {
      // Keep interior atrium mostly open except outer ring + transition corners
      const isOuter = cx === colXs[0] || cx === colXs[4] || cz === colZs[0] || cz === colZs[3];
      if (!isOuter && cx === -24.0) continue;
      const topY = cz === tes.maxZ - 0.35 && cx > tes.westLandingMaxX && cx < tes.eastLandingMinX ? tes.roofDeckY : tes.roofDeckY;
      const col = new THREE.Mesh(colGeo, tesConcreteMat);
      col.position.set(cx, topY * 0.5 - 0.5, cz);
      tesGroup.add(col);
    }
  }

  // Painted wave-height gauge mounted on front-east pillar visible from coastal road
  const gaugeBoard = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.95, 18.0, 0.14)),
    [tesDarkSteelMat, tesDarkSteelMat, tesDarkSteelMat, tesDarkSteelMat, tesScaleMat, tesScaleMat],
  );
  gaugeBoard.position.set(tes.maxX - 0.35, 11.9, tes.minZ - 0.1);
  tesGroup.add(gaugeBoard);

  // Helper to place exact sloped concrete ramp flight + curbs + outer handrail
  const addTesRamp = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    zMin: number,
    zMax: number,
    railSouth: boolean,
    railNorth: boolean,
  ) => {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const horizLen = Math.abs(dx);
    const segLen = Math.hypot(horizLen, dy);
    const width = zMax - zMin;
    const midX = (x0 + x1) * 0.5;
    const midY = (y0 + y1) * 0.5;
    const midZ = (zMin + zMax) * 0.5;
    // Use atan2(dy, Math.abs(dx)) with sign based on direction along X
    const rotZ = dx >= 0 ? Math.atan2(dy, horizLen) : -Math.atan2(dy, horizLen);
    const rg = new THREE.Group();
    rg.position.set(midX, midY - 0.16, midZ);
    rg.rotation.z = rotZ;
    const deck = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(segLen, 0.32, width)), tesSlabTopMat);
    rg.add(deck);
    const railH = 0.96;
    if (railSouth) {
      const r = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(segLen, 0.12, 0.12)), tesRailMat);
      r.position.set(0, railH, -width * 0.5 + 0.08);
      const curb = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(segLen, 0.28, 0.16)), tesConcreteMat);
      curb.position.set(0, 0.22, -width * 0.5 + 0.08);
      rg.add(r, curb);
    }
    if (railNorth) {
      const r = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(segLen, 0.12, 0.12)), tesRailMat);
      r.position.set(0, railH, width * 0.5 - 0.08);
      const curb = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(segLen, 0.28, 0.16)), tesConcreteMat);
      curb.position.set(0, 0.22, width * 0.5 - 0.08);
      rg.add(r, curb);
    }
    tesGroup.add(rg);
  };

  // Helper to place exact horizontal landing/deck slab + safety rails
  const addTesDeck = (
    xMin: number,
    xMax: number,
    zMin: number,
    zMax: number,
    topY: number,
    mat: THREE.Material,
    rails: { n?: boolean; s?: boolean; e?: boolean; w?: boolean },
  ) => {
    const w = xMax - xMin;
    const d = zMax - zMin;
    const cx = (xMin + xMax) * 0.5;
    const cz = (zMin + zMax) * 0.5;
    const slab = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, 0.34, d)), mat);
    slab.position.set(cx, topY - 0.17, cz);
    tesGroup.add(slab);
    const railH = 1.05;
    if (rails.s) {
      const r = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, 0.12, 0.14)), tesRailMat);
      r.position.set(cx, topY + railH, zMin + 0.08);
      const b = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, 0.34, 0.18)), tesConcreteMat);
      b.position.set(cx, topY + 0.17, zMin + 0.08);
      tesGroup.add(r, b);
    }
    if (rails.n) {
      const r = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, 0.12, 0.14)), tesRailMat);
      r.position.set(cx, topY + railH, zMax - 0.08);
      const b = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, 0.34, 0.18)), tesConcreteMat);
      b.position.set(cx, topY + 0.17, zMax - 0.08);
      tesGroup.add(r, b);
    }
    if (rails.w) {
      const r = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.12, d)), tesRailMat);
      r.position.set(xMin + 0.08, topY + railH, cz);
      const b = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 0.34, d)), tesConcreteMat);
      b.position.set(xMin + 0.08, topY + 0.17, cz);
      tesGroup.add(r, b);
    }
    if (rails.e) {
      const r = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.12, d)), tesRailMat);
      r.position.set(xMax - 0.08, topY + railH, cz);
      const b = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 0.34, d)), tesConcreteMat);
      b.position.set(xMax - 0.08, topY + 0.17, cz);
      tesGroup.add(r, b);
    }
  };

  // Ground entry apron sloping smoothly from coastal road into East Ground Landing
  const apronStartH = getTsunamiTerrainHeight(tes.apronEndX, (tes.minZ + tes.southLaneMaxZ) * 0.5);
  addTesRamp(tes.apronEndX, apronStartH, tes.maxX, tes.groundDeckY, tes.minZ, tes.southLaneMaxZ, true, true);
  // East Ground Landing (y = 2.95)
  addTesDeck(tes.eastLandingMinX, tes.maxX, tes.minZ, tes.southLaneMaxZ, tes.groundDeckY, tesSlabTopMat, { s: true, n: true });
  // Flight 1 (South, East -> West)
  addTesRamp(tes.eastLandingMinX, tes.groundDeckY, tes.westLandingMaxX, tes.flight1TopY, tes.minZ, tes.southLaneMaxZ, true, true);
  // West Landing 1 (y = 7.45)
  addTesDeck(tes.minX, tes.westLandingMaxX, tes.minZ, tes.maxZ, tes.flight1TopY, tesSlabTopMat, { w: true, s: true, n: true });
  // Flight 2 (North, West -> East)
  addTesRamp(tes.westLandingMaxX, tes.flight1TopY, tes.eastLandingMinX, tes.midDeckY, tes.northLaneMinZ, tes.maxZ, true, true);
  // Floor 2 Transit Deck (East landing + central balcony bridge)
  addTesDeck(tes.eastLandingMinX, tes.maxX, tes.minZ, tes.maxZ, tes.midDeckY, tesConcreteMat, { e: true, s: true, n: true });
  addTesDeck(-26.2, tes.eastLandingMinX, tes.southLaneMaxZ, tes.northLaneMinZ, tes.midDeckY, tesConcreteMat, { s: true, w: true });
  // Flight 3 (South, East -> West)
  addTesRamp(tes.eastLandingMinX, tes.midDeckY, tes.westLandingMaxX, tes.upperTurnY, tes.minZ, tes.southLaneMaxZ, true, true);
  // West Landing 2 (y = 16.5)
  addTesDeck(tes.minX, tes.westLandingMaxX, tes.minZ, tes.maxZ, tes.upperTurnY, tesSlabTopMat, { w: true, s: true, n: true });
  // Flight 4 (North, West -> East, open to sky)
  addTesRamp(tes.westLandingMaxX, tes.upperTurnY, tes.eastLandingMinX, tes.roofDeckY, tes.northLaneMinZ, tes.maxZ, true, true);
  // Rooftop Safe Deck (y = 21.0 — East terrace + Main South/Central deck, clear of Flight 4 opening)
  addTesDeck(tes.eastLandingMinX, tes.maxX, tes.minZ, tes.maxZ, tes.roofDeckY, tesSafeDeckMat, { e: true, s: true, n: true });
  addTesDeck(tes.westLandingMaxX, tes.eastLandingMinX, tes.minZ, tes.northLaneMinZ, tes.roofDeckY, tesSafeDeckMat, { w: true, s: true, n: true });

  // Rooftop Safe Assembly Circle, Canopy, Water Tank, and Blinking Rescue Beacon
  const roofRing = new THREE.Mesh(
    trackGeo(new THREE.RingGeometry(1.9, 2.35, 32)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xfacc15,
        emissiveIntensity: 0.6,
        side: THREE.DoubleSide,
      }),
    ),
  );
  roofRing.rotation.x = -Math.PI / 2;
  roofRing.position.set(-24.0, tes.roofDeckY + 0.04, 27.6);
  tesGroup.add(roofRing);

  // Protective shade canopy on rooftop rear-east corner
  const canopyRoof = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(4.2, 0.18, 4.6)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.55 })),
  );
  canopyRoof.position.set(-18.6, tes.roofDeckY + 2.8, 27.6);
  tesGroup.add(canopyRoof);
  for (const [px, pz] of [[-20.5, 25.5], [-16.7, 25.5], [-20.5, 29.7], [-16.7, 29.7]]) {
    const p = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.08, 2.8, 8)), tesDarkSteelMat);
    p.position.set(px, tes.roofDeckY + 1.4, pz);
    tesGroup.add(p);
  }
  // Emergency blue water tank on west corner of rooftop deck
  const waterTank = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.68, 0.68, 1.55, 16)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.42 })),
  );
  waterTank.position.set(-28.0, tes.roofDeckY + 0.8, 29.5);
  tesGroup.add(waterTank);
  // Rooftop mast + green vertical beacon sphere
  const mast = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.07, 0.1, 4.4, 8)), tesDarkSteelMat);
  mast.position.set(-24.0, tes.roofDeckY + 2.2, 24.9);
  const tesBeaconSphere = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.32, 14, 12)), tesBeaconMat);
  tesBeaconSphere.position.set(-24.0, tes.roofDeckY + 4.5, 24.9);
  tesGroup.add(mast, tesBeaconSphere);

  // Main elevated facade banner facing ocean/beach AND entry arch sign facing coastal road
  const mainBanner = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(9.6, 2.2, 0.24)),
    [tesDarkSteelMat, tesDarkSteelMat, tesDarkSteelMat, tesDarkSteelMat, tesSignTexMainMat, tesSignTexMainMat],
  );
  mainBanner.position.set(tes.centerX, tes.roofDeckY + 1.25, tes.minZ - 0.14);
  tesGroup.add(mainBanner);
  const entryArch = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.24, 1.35, 3.0)),
    [tesSignTexEntryMat, tesSignTexEntryMat, tesDarkSteelMat, tesDarkSteelMat, tesDarkSteelMat, tesDarkSteelMat],
  );
  entryArch.position.set(tes.maxX + 0.05, tes.groundDeckY + 3.25, (tes.minZ + tes.southLaneMaxZ) * 0.5);
  tesGroup.add(entryArch);
  const entryPostL = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.09, 3.4, 8)), tesDarkSteelMat);
  entryPostL.position.set(tes.maxX + 0.05, tes.groundDeckY + 1.7, tes.minZ + 0.2);
  const entryPostR = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.09, 3.4, 8)), tesDarkSteelMat);
  entryPostR.position.set(tes.maxX + 0.05, tes.groundDeckY + 1.7, tes.southLaneMaxZ - 0.2);
  tesGroup.add(entryPostL, entryPostR);
  group.add(tesGroup);

  // 12. 5 Varied Independent Self-Mitigation Stations (active at M 7.4 / M 8.2 / M 9.1)
  interface MitigationStationVisual {
    id: string;
    visualType: (typeof TSUNAMI_MITIGATION_TASKS)[number]['visualType'];
    group: THREE.Group;
    ringMat: THREE.MeshStandardMaterial;
    ringMesh: THREE.Mesh;
    ledMat: THREE.MeshStandardMaterial;
    actionPart?: THREE.Object3D;
  }
  const mitigationVisuals: MitigationStationVisual[] = [];
  const mitRingGeo = trackGeo(new THREE.RingGeometry(0.62, 0.9, 24));
  const mitVestMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.52 }));
  const mitBlueMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.42, metalness: 0.35 }));
  const mitGreenRibbonMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 0.35, roughness: 0.5 }));
  const mitGrateMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65, metalness: 0.55 }));

  for (const mt of TSUNAMI_MITIGATION_TASKS) {
    const mg = new THREE.Group();
    const my = mt.elevationY !== undefined ? mt.elevationY : getTsunamiTerrainHeight(mt.x, mt.z);
    mg.position.set(mt.x, my, mt.z);

    const ringMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.9,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
      }),
    );
    const ringMesh = new THREE.Mesh(mitRingGeo, ringMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.y = 0.08;
    mg.add(ringMesh);

    const ledMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x38bdf8,
        emissiveIntensity: 1.5,
      }),
    );

    let actionPart: THREE.Object3D | undefined;
    if (mt.visualType === 'radio_check') {
      const stand = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.055, 0.075, 1.15, 8)), obsPoleMat);
      stand.position.y = 0.58;
      const body = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.58, 0.36, 0.3)), mitBlueMat);
      body.position.y = 1.24;
      const whip = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.015, 0.025, 0.85, 6)), obsPoleMat);
      whip.position.set(0.2, 1.82, 0);
      const led = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.095, 10, 10)), ledMat);
      led.position.set(-0.18, 1.5, 0);
      mg.add(stand, body, whip, led);
      actionPart = whip;
    } else if (mt.visualType === 'life_jacket') {
      const chest = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.95, 0.45, 0.65)), protoCrateMat);
      chest.position.y = 0.22;
      const floatGroup = new THREE.Group();
      floatGroup.position.y = 0.5;
      const buoy = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.32, 0.09, 10, 18)), mitVestMat);
      buoy.rotation.x = Math.PI / 2;
      buoy.position.y = 0.14;
      const stripe = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.4, 0.42, 0.16)), mitVestMat);
      stripe.position.y = 0.36;
      const led = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.085, 10, 10)), ledMat);
      led.position.y = 0.72;
      floatGroup.add(buoy, stripe, led);
      mg.add(chest, floatGroup);
      actionPart = floatGroup;
    } else if (mt.visualType === 'neighbor_door') {
      const post = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 2.05, 0.14)), protoCrateMat);
      post.position.y = 1.02;
      const flag = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.82, 0.42, 0.06)), mitGreenRibbonMat);
      flag.position.set(0.46, 0.95, 0);
      const led = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.095, 10, 10)), ledMat);
      led.position.y = 2.18;
      mg.add(post, flag, led);
      actionPart = flag;
    } else if (mt.visualType === 'sewer_drain') {
      const grate = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.5, 0.09, 1.0)), mitGrateMat);
      grate.position.y = 0.05;
      const debris = new THREE.Group();
      const plank1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.15, 0.14, 0.24)), protoCrateMat);
      plank1.position.set(0, 0.16, 0.1);
      plank1.rotation.y = 0.25;
      const plank2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.82, 0.16, 0.22)), obsConcreteMat);
      plank2.position.set(-0.1, 0.24, -0.15);
      plank2.rotation.y = -0.4;
      debris.add(plank1, plank2);
      const cone = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.18, 0.56, 10)), mitVestMat);
      cone.position.set(0.82, 0.28, 0);
      const led = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.095, 10, 10)), ledMat);
      led.position.set(0.82, 0.72, 0);
      mg.add(grate, debris, cone, led);
      actionPart = debris;
    } else {
      // Floor 2 TES inspection lectern + vertical evacuation checklist beacon
      const lectern = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.1, 1.05, 0.65)), tesDarkSteelMat);
      lectern.position.y = 0.52;
      const panel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.95, 0.08, 0.55)), mitVestMat);
      panel.position.set(0, 1.08, 0);
      panel.rotation.x = 0.35;
      const beaconPole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.04, 0.05, 1.5, 8)), tesDarkSteelMat);
      beaconPole.position.set(0, 1.65, -0.2);
      const beacon = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.16, 12, 10)), ledMat);
      beacon.position.set(0, 2.48, -0.2);
      mg.add(lectern, panel, beaconPole, beacon);
      actionPart = beacon;
    }

    group.add(mg);
    mitigationVisuals.push({
      id: mt.id,
      visualType: mt.visualType,
      group: mg,
      ringMat,
      ringMesh,
      ledMat,
      actionPart,
    });
  }

  const updateObstacles: TsunamiWorldHandle['updateObstacles'] = ({
    timeSec,
    active,
    breakerCut,
    usedMedkitIds,
    completedProtocolIds,
    completedMitigationIds,
    stormMood = 0,
    activeMagnitude = 9.1,
  }) => {
    obstacleRoot.visible = active;
    if (active) {
      for (const obs of TSUNAMI_OBSTACLES) {
        const og = obstacleGroups.get(obs.id);
        if (!og) continue;
        const enabledByMag = activeMagnitude >= obs.minMagnitude;
        og.visible = enabledByMag && (!obs.clearedByBreaker || !breakerCut);
      }
      const sparkOn = !breakerCut && Math.sin(timeSec * 21) > 0.32;
      for (const sp of wireSparkMeshes) {
        sp.visible = sparkOn;
        if (sparkOn) sp.scale.setScalar(0.8 + Math.abs(Math.sin(timeSec * 33)) * 0.9);
      }
      // Blinking amber hazard lights on overturned cars
      const hazardOn = Math.sin(timeSec * 7.5) > 0;
      const hazardIntensity = hazardOn ? 2.1 : 0.12;
      for (let i = 0; i < hazardLightMats.length; i++) {
        hazardLightMats[i].emissiveIntensity = hazardIntensity;
      }
    }

    // Subtle structural damage lean on village houses scaled by earthquake magnitude (M 7.4 -> M 8.2 -> M 9.1)
    const maxDamageTier = !active ? 0 : activeMagnitude >= 9.0 ? 3 : activeMagnitude >= 8.0 ? 2 : 1;
    for (let i = 0; i < houseEntries.length; i++) {
      const h = houseEntries[i];
      if (maxDamageTier >= h.damageTier) {
        const severity = activeMagnitude >= 9.0 ? 0.085 : activeMagnitude >= 8.0 ? 0.055 : 0.025;
        h.group.rotation.z = h.leanDir * severity;
        h.group.rotation.x = (h.damageTier === 2 ? -1 : 1) * severity * 0.45;
        h.group.position.y = h.baseY - severity * 1.1;
      } else {
        h.group.rotation.z = 0;
        h.group.rotation.x = 0;
        h.group.position.y = h.baseY;
      }
    }

    breakerLedMat.color.setHex(breakerCut ? 0x22c55e : 0xef4444);
    breakerLedMat.emissive.setHex(breakerCut ? 0x22c55e : 0xef4444);
    breakerLever.rotation.x = breakerCut ? 0.65 : -0.45;
    for (const mk of TSUNAMI_MEDKITS) {
      const mg = medkitGroups.get(mk.id);
      if (mg) mg.visible = !usedMedkitIds.has(mk.id);
    }
    for (let i = 0; i < protocolVisuals.length; i++) {
      const pv = protocolVisuals[i];
      const done = Boolean(completedProtocolIds?.has(pv.id));
      const pulse = 0.5 + 0.5 * Math.sin(timeSec * 4.4 + i * 0.9);
      const colorHex = done ? 0x10b981 : 0xf59e0b;
      pv.ringMat.color.setHex(colorHex);
      pv.ringMat.emissive.setHex(colorHex);
      pv.ringMat.opacity = done ? 0.34 : 0.52 + pulse * 0.38;
      pv.ringMesh.scale.setScalar(done ? 0.95 : 0.96 + pulse * 0.14);
      pv.ledMat.color.setHex(colorHex);
      pv.ledMat.emissive.setHex(colorHex);
      pv.ledMat.emissiveIntensity = done ? 1.05 : 1.0 + pulse * 1.4;
      if (pv.visualType === 'siren' && pv.partPivot) {
        pv.partPivot.rotation.y = done ? timeSec * 2.8 : 0;
      } else if (pv.visualType === 'go_bag' && pv.partPivot) {
        pv.partPivot.visible = !done;
        if (!done) {
          pv.partPivot.position.y = 0.42 + Math.sin(timeSec * 2.6 + i) * 0.04;
        }
      } else if (pv.visualType === 'gas_valve' && pv.partPivot) {
        pv.partPivot.rotation.y = done ? Math.PI * 1.5 : 0;
      } else if (pv.visualType === 'evac_sign' && pv.signPivot) {
        const targetZ = done ? 0 : -0.44;
        pv.signPivot.rotation.z += (targetZ - pv.signPivot.rotation.z) * 0.16;
      }
    }
    // Pulse TES rooftop rescue beacon
    tesBeaconMat.emissiveIntensity = 1.1 + (0.5 + 0.5 * Math.sin(timeSec * 3.8)) * 1.4;
    // Animate 5 independent mitigation station props
    for (let i = 0; i < mitigationVisuals.length; i++) {
      const mv = mitigationVisuals[i];
      const done = Boolean(completedMitigationIds?.has(mv.id));
      const pulse = 0.5 + 0.5 * Math.sin(timeSec * 4.8 + i * 1.15);
      const colorHex = done ? 0x10b981 : 0x38bdf8;
      mv.ringMat.color.setHex(colorHex);
      mv.ringMat.emissive.setHex(colorHex);
      mv.ringMat.opacity = done ? 0.3 : 0.54 + pulse * 0.38;
      mv.ringMesh.scale.setScalar(done ? 0.94 : 0.96 + pulse * 0.14);
      mv.ledMat.color.setHex(colorHex);
      mv.ledMat.emissive.setHex(colorHex);
      mv.ledMat.emissiveIntensity = done ? 1.0 : 1.0 + pulse * 1.4;
      if (mv.visualType === 'life_jacket' && mv.actionPart) {
        mv.actionPart.visible = !done;
        if (!done) mv.actionPart.position.y = 0.5 + Math.sin(timeSec * 2.8 + i) * 0.05;
      } else if (mv.visualType === 'neighbor_door' && mv.actionPart) {
        const targetY = done ? 1.72 : 0.85;
        mv.actionPart.position.y += (targetY - mv.actionPart.position.y) * 0.16;
      } else if (mv.visualType === 'sewer_drain' && mv.actionPart) {
        mv.actionPart.visible = !done;
      } else if (mv.visualType === 'radio_check' && mv.actionPart) {
        mv.actionPart.rotation.z = done ? 0 : Math.sin(timeSec * 4.2) * 0.08;
      }
    }
    // Natural coastal breeze & storm-wind sway on cached coconut palm crowns (zero scene traversal per frame)
    const windAmp = 0.032 + stormMood * 0.055;
    const windFreq = 1.45 + stormMood * 1.15;
    for (let i = 0; i < palmCrowns.length; i++) {
      const crown = palmCrowns[i];
      crown.rotation.z = Math.sin(timeSec * windFreq + i * 0.93) * windAmp;
      crown.rotation.x = Math.cos(timeSec * (windFreq * 0.82) + i * 1.37) * (windAmp * 0.65);
    }
  };

  // Track procedural group resources so dispose() never touches cached Poly Haven assets
  const localGroupsToDispose: THREE.Object3D[] = [
    palmGroup,
    signpostGroup,
    hilltopSafeZone,
    obstacleRoot,
    breakerGroup,
    tesGroup,
    ...medkitGroups.values(),
  ];
  const createdInstancedMeshes: THREE.InstancedMesh[] = [];
  const createdPropClones: THREE.Object3D[] = [];
  const loadedTextures: PBRMaterialMaps[] = [];

  // Async loader for local optimized Poly Haven PBR textures & Meshopt GLB models
  const loadAsyncAssets = async (onProgress?: (loaded: number, total: number) => void) => {
    const total = 11;
    let done = 0;
    const tick = () => {
      if (isDisposed) return;
      done += 1;
      onProgress?.(done, total);
    };

    const [sandMaps, grassMaps, wallMaps, roofMaps, woodMaps] = await Promise.all([
      loadCoastalPolyHavenTexture('beachSand', maxAniso).finally(tick),
      loadCoastalPolyHavenTexture('grassHill', maxAniso).finally(tick),
      loadCoastalPolyHavenTexture('plasterWall', maxAniso).finally(tick),
      loadCoastalPolyHavenTexture('clayRoof', maxAniso).finally(tick),
      loadPolyHavenTexture('woodOak', maxAniso).finally(tick),
    ]);
    if (isDisposed) {
      [sandMaps, grassMaps, wallMaps, roofMaps, woodMaps].forEach((t) => {
        t.map.dispose();
        t.normalMap.dispose();
        t.roughnessMap.dispose();
        t.aoMap.dispose();
      });
      return;
    }
    loadedTextures.push(sandMaps, grassMaps, wallMaps, roofMaps, woodMaps);

    // Apply higher-density repeating Poly Haven sand normal & roughness detail across terrain
    sandMaps.normalMap.repeat.set(22, 44);
    sandMaps.normalMap.needsUpdate = true;
    grassMaps.roughnessMap.repeat.set(22, 44);
    grassMaps.roughnessMap.needsUpdate = true;
    terrainMat.normalMap = sandMaps.normalMap;
    terrainMat.normalScale = new THREE.Vector2(1.35, 1.35);
    terrainMat.roughnessMap = grassMaps.roughnessMap;
    terrainMat.needsUpdate = true;

    // Upgrade modular houses with loaded Poly Haven PBR textures
    buildHouses(wallMaps, roofMaps, woodMaps);

    // Instanced Poly Haven coastal rocks, cliffs, trees & props (optimized 1K Meshopt GLBs)
    // Trim heavy Poly Haven instance counts and disable shadow casting on high-poly nature meshes
    // so both mobile & desktop render at steady 60 FPS without lag.
    const placeModelBatch = async (
      assetId: string,
      maxSize: number,
      spots: Array<[number, number, number, number]>,
      sink = 0.08,
      castBatchShadow = false,
    ) => {
      try {
        const parts = await loadPolyHavenInstancedParts(assetId, maxSize, maxSize, maxSize, 0, 'normal');
        if (isDisposed || !parts || parts.length === 0) return;
        for (const part of parts) {
          const inst = new THREE.InstancedMesh(part.geometry, part.material, spots.length);
          inst.castShadow = allowShadows && castBatchShadow;
          inst.receiveShadow = allowShadows;
          const mDummy = new THREE.Object3D();
          for (let i = 0; i < spots.length; i++) {
            const [x, z, rotY, sc] = spots[i];
            const y = getTsunamiTerrainHeight(x, z) - sink;
            mDummy.position.set(x, y, z);
            mDummy.rotation.set(0, rotY, 0);
            mDummy.scale.setScalar(sc);
            mDummy.updateMatrix();
            inst.setMatrixAt(i, mDummy.matrix);
          }
          inst.instanceMatrix.needsUpdate = true;
          inst.computeBoundingSphere();
          createdInstancedMeshes.push(inst);
          group.add(inst);
        }
      } catch {
        // Optional prop fallback keeps simulation stable
      }
    };

    const isSpotClearOfStructures = (
      x: number,
      z: number,
      housePad: number,
      safePad: number,
      peers: Array<[number, number, number, number]>,
      minPeerDist: number,
    ): boolean => {
      if (z >= TSUNAMI_WORLD.coastalRoadStartZ - 1.2 && z <= TSUNAMI_WORLD.coastalRoadEndZ + 1.2) {
        return false;
      }
      const roadX = getEvacRoadCenterX(z);
      if (z > TSUNAMI_WORLD.coastalRoadEndZ && Math.abs(x - roadX) < 5.0) {
        return false;
      }
      if (Math.hypot(x - TSUNAMI_WORLD.safeZoneCenter.x, z - TSUNAMI_WORLD.safeZoneCenter.z) < TSUNAMI_WORLD.safeZoneRadius + safePad) {
        return false;
      }
      for (const h of TSUNAMI_HOUSES) {
        const porchL = h.hasPorch && h.x > 0 ? 1.5 : 0;
        const porchR = h.hasPorch && h.x < 0 ? 1.5 : 0;
        if (
          x >= h.x - h.w * 0.55 - porchL - housePad &&
          x <= h.x + h.w * 0.55 + porchR + housePad &&
          z >= h.z - h.d * 0.55 - housePad &&
          z <= h.z + h.d * 0.55 + housePad
        ) {
          return false;
        }
      }
      for (const [px, pz] of peers) {
        if (Math.hypot(x - px, z - pz) < minPeerDist) return false;
      }
      return true;
    };

    const rockSpots: Array<[number, number, number, number]> = isMobile
      ? [[-31, -8, 0.4, 1.4], [24, -12, 2.2, 1.35], [-38, 6, 1.1, 1.2], [38, 12, 2.8, 1.1], [36, 102, 1.9, 1.25]]
      : [
          [-31, -8, 0.4, 1.4], [-22, -16, 1.8, 1.15], [24, -12, 2.2, 1.35], [33, -6, 0.9, 1.5],
          [-38, 6, 1.1, 1.2], [38, 12, 2.8, 1.1], [36, 102, 1.9, 1.25],
        ];
    const treeTarget = isMobile ? 10 : 14;
    const treeSpots: Array<[number, number, number, number]> = [];
    const rng2 = makeSeededRng(404);
    for (let i = 0; i < 60 && treeSpots.length < treeTarget; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const z = 78 + rng2() * 82;
      const roadX = getEvacRoadCenterX(z);
      const x = roadX + side * (11.5 + rng2() * 24);
      if (!isSpotClearOfStructures(x, z, 3.2, 3.5, treeSpots, 6.2)) continue;
      treeSpots.push([x, z, rng2() * Math.PI * 2, 0.85 + rng2() * 0.42]);
    }
    const fernTarget = isMobile ? 14 : 22;
    const fernSpots: Array<[number, number, number, number]> = [];
    for (let i = 0; i < 90 && fernSpots.length < fernTarget; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const z = 36 + rng2() * 116;
      const roadX = getEvacRoadCenterX(z);
      const x = roadX + side * (6.2 + rng2() * 26);
      if (!isSpotClearOfStructures(x, z, 1.4, 2.0, fernSpots, 2.6)) continue;
      fernSpots.push([x, z, rng2() * Math.PI * 2, 0.8 + rng2() * 0.45]);
    }
    const lampSpots: Array<[number, number, number, number]> = [
      [-34.5, 22.8, 0, 1], [-6.5, 22.8, 0, 1], [10.5, 22.8, 0, 1], [24, 22.8, 0, 1],
      [-12, 35.2, Math.PI, 1], [12, 35.2, Math.PI, 1],
    ];
    const cliffSpots: Array<[number, number, number, number]> = [
      [-45, 22, 0.4, 2.6], [46, 20, -0.5, 2.8], [-48, 72, 0.2, 3.0], [48, 76, -0.3, 3.1],
    ];

    await Promise.all([
      placeModelBatch('coast_rocks_01', 4.4, rockSpots, 0.45, false).finally(tick),
      placeModelBatch('island_tree_01', 6.2, treeSpots, 0.22, false).finally(tick),
      placeModelBatch('fern_02', 1.4, fernSpots, 0.06, false).finally(tick),
      placeModelBatch('street_lamp_01', 4.8, lampSpots, 0.05, true).finally(tick),
      placeModelBatch('coastal_cliff_01', 9.0, cliffSpots, 1.5, false).finally(tick),
    ]);

    if (isDisposed) return;

    // Single hero props along beach boardwalk & road shoulders (never blocking roads)
    let crateTopY = getTsunamiTerrainHeight(12, 16) + 0.65;
    const singleProps: Array<[string, number, number, number, number, boolean?]> = [
      ['painted_wooden_bench', -8.8, 19.5, 0.0, 1.65],
      ['painted_wooden_bench', 8.8, 19.5, 0.0, 1.65],
      ['wooden_crate_01', 12, 16, 0.4, 0.95],
      ['dead_tree_trunk', -19, 4.5, 0.9, 3.4],
      ['concrete_road_barrier', -5.8, 35.0, 0.15, 2.2],
      ['fire_hydrant', 5.8, 34.8, 0, 1.0],
      ['boulder_01', 18, 6.2, 0.7, 2.2],
    ];
    await Promise.all(
      singleProps.map(async ([id, x, z, rotY, sz]) => {
        try {
          const obj = await loadPolyHavenModel(id, 40000, 'normal');
          if (isDisposed || !obj) return;
          const clone = obj.clone(true);
          const box = new THREE.Box3().setFromObject(clone);
          const size = new THREE.Vector3();
          box.getSize(size);
          const maxDim = Math.max(size.x, size.y, size.z, 0.01);
          const sc = sz / maxDim;
          clone.scale.setScalar(sc);
          const scaledBox = new THREE.Box3().setFromObject(clone);
          const y = getTsunamiTerrainHeight(x, z) - scaledBox.min.y - 0.04;
          clone.position.set(x, y, z);
          clone.rotation.y = rotY;
          if (id === 'wooden_crate_01') {
            crateTopY = y + scaledBox.max.y - 0.02;
          }
          createdPropClones.push(clone);
          group.add(clone);
        } catch {
          // ignore optional prop
        }
      }),
    );

    try {
      const megaObj = await loadPolyHavenModel('Megaphone_01', 40000, 'normal');
      if (!isDisposed && megaObj) {
        const clone = megaObj.clone(true);
        const box = new THREE.Box3().setFromObject(clone);
        const size = new THREE.Vector3();
        box.getSize(size);
        const maxDim = Math.max(size.x, size.y, size.z, 0.01);
        clone.scale.setScalar(0.42 / maxDim);
        const scaledBox = new THREE.Box3().setFromObject(clone);
        clone.position.set(12.0, crateTopY - scaledBox.min.y, 16.0);
        clone.rotation.y = 2.5;
        createdPropClones.push(clone);
        group.add(clone);
      }
    } catch {
      // ignore optional prop
    }

    // Upgrade medkit boxes with cached local Poly Haven medical_box.glb
    try {
      const medObj = await loadPolyHavenModel('medical_box', 40000, 'normal');
      if (!isDisposed && medObj) {
        for (const mk of TSUNAMI_MEDKITS) {
          const mg = medkitGroups.get(mk.id);
          if (!mg) continue;
          const clone = medObj.clone(true);
          const box = new THREE.Box3().setFromObject(clone);
          const size = new THREE.Vector3();
          box.getSize(size);
          const maxDim = Math.max(size.x, size.y, size.z, 0.01);
          clone.scale.setScalar(0.5 / maxDim);
          const sb = new THREE.Box3().setFromObject(clone);
          clone.position.y = -sb.min.y + 0.04;
          const fb = medkitFallbacks.get(mk.id);
          if (fb) fb.visible = false;
          mg.add(clone);
        }
      }
    } catch {
      // ignore optional prop
    }
    tick();
  };

  const dispose = () => {
    isDisposed = true;
    ocean.dispose();
    terrainGeo.dispose();
    terrainMat.dispose();
    dashGeo.dispose();
    dashMat.dispose();
    coastalMcbTex.dispose();
    protoSignTex.dispose();
    tesSignTexMain.dispose();
    tesSignTexEntry.dispose();
    tesScaleTex.dispose();
    for (const g of ownGeos) g.dispose();
    for (const m of ownMats) m.dispose();
    for (const inst of createdInstancedMeshes) {
      group.remove(inst);
      // Only release InstancedMesh instanceMatrix GPU buffer; never dispose shared cached Poly Haven geometry/material!
      inst.dispose();
    }
    for (const cl of createdPropClones) {
      group.remove(cl);
      // Cloned Poly Haven props share cached geometries & materials; detaching from scene avoids corrupting reuse!
    }
    for (const t of loadedTextures) {
      t.map.dispose();
      t.normalMap.dispose();
      t.roughnessMap.dispose();
      t.aoMap.dispose();
    }
    // Only dispose procedurally created houses/palms (never cached Poly Haven geometries/materials!)
    while (houseContainer.children.length > 0) {
      const oldHouse = houseContainer.children[0];
      houseContainer.remove(oldHouse);
      disposeObjectResources(oldHouse);
    }
    for (const g of localGroupsToDispose) {
      group.remove(g);
      disposeObjectResources(g);
    }
  };

  return { group, ocean, updateObstacles, loadAsyncAssets, dispose };
}
