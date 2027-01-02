import * as THREE from 'three';

/**
 * Generates a sharp procedural structural crack CanvasTexture (jagged dark fractures + chipped plaster rim).
 * Uses SRGBColorSpace and transparent background; meant to be paired with polygonOffset to avoid Z-fighting.
 */
export function createStructuralCrackTexture(seed = 1): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    let s = (seed * 1664525 + 1013904223) >>> 0;
    const rand = () => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 0xffffffff;
    };

    const drawBranch = (
      x0: number,
      y0: number,
      angle: number,
      length: number,
      width: number,
      depth: number,
    ) => {
      if (depth <= 0 || length < 12) return;
      const steps = 6;
      const segLen = length / steps;
      const pts: Array<[number, number]> = [[x0, y0]];
      let cx = x0;
      let cy = y0;
      let a = angle;
      for (let i = 0; i < steps; i++) {
        a += (rand() - 0.5) * 0.65;
        cx += Math.cos(a) * segLen;
        cy += Math.sin(a) * segLen;
        pts.push([cx, cy]);
        if (depth > 1 && i >= 1 && i <= steps - 2 && rand() < 0.55) {
          const branchSide = rand() < 0.5 ? -1 : 1;
          drawBranch(
            cx,
            cy,
            a + branchSide * (0.45 + rand() * 0.55),
            length * (0.42 + rand() * 0.25),
            width * 0.62,
            depth - 1,
          );
        }
      }

      // Chipped pale plaster halo
      ctx.strokeStyle = 'rgba(218, 212, 198, 0.36)';
      ctx.lineWidth = width + 3.2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.stroke();

      // Deep fracture core
      ctx.strokeStyle = 'rgba(20, 18, 16, 0.92)';
      ctx.lineWidth = Math.max(1.1, width);
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.stroke();
    };

    // Main diagonal zigzag fracture + cross splits
    const startX = 28 + rand() * 45;
    const startY = 24 + rand() * 50;
    drawBranch(startX, startY, 0.62 + (rand() - 0.5) * 0.35, 195, 3.8, 3);
    drawBranch(size - startX, 34 + rand() * 40, 2.35 + (rand() - 0.5) * 0.35, 130, 2.4, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export interface CrackPlacement {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  rotX?: number;
  rotY?: number;
  rotZ?: number;
  threshold: number; // 0..1 cumulative stress level at which crack starts appearing
}

export interface StructuralCrackSystem {
  group: THREE.Group;
  update: (stressLevel: number, dt: number) => void;
  reset: () => void;
  dispose: () => void;
}

/**
 * Progressive wall & floor structural crack system.
 * Cracks smoothly emerge and widen as cumulative seismic stress increases, with zero Z-fighting.
 */
export function createStructuralCrackSystem(
  placements: readonly CrackPlacement[],
  seed = 1,
): StructuralCrackSystem {
  const group = new THREE.Group();
  const texA = createStructuralCrackTexture(seed);
  const texB = createStructuralCrackTexture(seed + 7);
  const planeGeo = new THREE.PlaneGeometry(1, 1);

  const items: Array<{
    mesh: THREE.Mesh;
    mat: THREE.MeshBasicMaterial;
    threshold: number;
    baseW: number;
    baseH: number;
    currentReveal: number;
  }> = [];

  for (let i = 0; i < placements.length; i++) {
    const p = placements[i];
    const mat = new THREE.MeshBasicMaterial({
      map: i % 2 === 0 ? texA : texB,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const mesh = new THREE.Mesh(planeGeo, mat);
    mesh.position.set(p.x, p.y, p.z);
    mesh.rotation.set(p.rotX ?? 0, p.rotY ?? 0, p.rotZ ?? 0);
    mesh.scale.set(p.w * 0.45, p.h * 0.45, 1);
    mesh.visible = false;
    group.add(mesh);
    items.push({
      mesh,
      mat,
      threshold: p.threshold,
      baseW: p.w,
      baseH: p.h,
      currentReveal: 0,
    });
  }

  let peakStress = 0;

  return {
    group,
    update(stressLevel: number, dt: number) {
      if (stressLevel > peakStress) peakStress = stressLevel;
      const dampRate = 1 - Math.exp(-3.2 * Math.max(0.001, dt));
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const target =
          peakStress >= it.threshold
            ? Math.min(1, (peakStress - it.threshold) / Math.max(0.18, 1 - it.threshold) + 0.35)
            : 0;
        if (target <= 0.001 && it.currentReveal <= 0.001) continue;
        it.currentReveal += (target - it.currentReveal) * dampRate;
        const vis = it.currentReveal > 0.02;
        it.mesh.visible = vis;
        if (vis) {
          it.mat.opacity = Math.min(0.92, it.currentReveal * 0.92);
          const s = 0.55 + it.currentReveal * 0.45;
          it.mesh.scale.set(it.baseW * s, it.baseH * s, 1);
        }
      }
    },
    reset() {
      peakStress = 0;
      for (const it of items) {
        it.currentReveal = 0;
        it.mat.opacity = 0;
        it.mesh.visible = false;
      }
    },
    dispose() {
      planeGeo.dispose();
      texA.dispose();
      texB.dispose();
      for (const it of items) {
        it.mat.dispose();
      }
    },
  };
}

export interface DustBurstSystem {
  points: THREE.Points;
  triggerBurst: (cx: number, cy: number, cz: number, spread?: number) => void;
  updateAmbient: (
    centerX: number,
    baseY: number,
    centerZ: number,
    ceilingH: number,
    intensity: number,
    dt: number,
  ) => void;
  dispose: () => void;
}

/**
 * Unified lightweight 3D dust mote + collapse dust burst particle system (zero per-frame GC).
 */
export function createDustBurstSystem(
  count: number,
  colorHex = 0xdcd4c6,
  particleSize = 0.14,
): DustBurstSystem {
  const positions = new Float32Array(count * 3);
  const velocities = new Float32Array(count * 3);
  const lifetimes = new Float32Array(count); // >0 for burst particles, 0 for ambient

  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 12;
    positions[i * 3 + 1] = Math.random() * 3.2;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 12;
    velocities[i * 3] = (Math.random() - 0.5) * 0.35;
    velocities[i * 3 + 1] = -(0.22 + Math.random() * 0.45);
    velocities[i * 3 + 2] = (Math.random() - 0.5) * 0.35;
    lifetimes[i] = 0;
  }

  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  geo.setAttribute('position', posAttr);

  const mat = new THREE.PointsMaterial({
    color: colorHex,
    size: particleSize,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;

  let burstEnergy = 0;
  let burstCursor = 0;

  return {
    points,
    triggerBurst(cx: number, cy: number, cz: number, spread = 1.6) {
      burstEnergy = 1.0;
      const burstBatch = Math.min(count, Math.max(24, Math.floor(count * 0.45)));
      for (let k = 0; k < burstBatch; k++) {
        const idx = (burstCursor + k) % count;
        const i3 = idx * 3;
        const ang = Math.random() * Math.PI * 2;
        const r = Math.random() * spread * 0.65;
        positions[i3] = cx + Math.cos(ang) * r;
        positions[i3 + 1] = cy + Math.random() * 0.9;
        positions[i3 + 2] = cz + Math.sin(ang) * r;
        velocities[i3] = Math.cos(ang) * (0.9 + Math.random() * 1.5);
        velocities[i3 + 1] = 0.65 + Math.random() * 1.25;
        velocities[i3 + 2] = Math.sin(ang) * (0.9 + Math.random() * 1.5);
        lifetimes[idx] = 1.1 + Math.random() * 0.9;
      }
      burstCursor = (burstCursor + burstBatch) % count;
      posAttr.needsUpdate = true;
    },
    updateAmbient(
      centerX: number,
      baseY: number,
      centerZ: number,
      ceilingH: number,
      intensity: number,
      dt: number,
    ) {
      const clampedDt = Math.min(0.05, Math.max(0.001, dt));
      burstEnergy = Math.max(0, burstEnergy - clampedDt * 0.55);
      const targetOpacity = Math.min(0.68, intensity * 0.52 + burstEnergy * 0.55);
      mat.opacity += (targetOpacity - mat.opacity) * Math.min(1, clampedDt * 6);
      points.visible = mat.opacity > 0.015;
      if (!points.visible) return;

      const fallMult = 0.45 + intensity * 1.4;
      for (let i = 0; i < count; i++) {
        const i3 = i * 3;
        if (lifetimes[i] > 0) {
          lifetimes[i] -= clampedDt;
          positions[i3] += velocities[i3] * clampedDt;
          positions[i3 + 1] += velocities[i3 + 1] * clampedDt;
          positions[i3 + 2] += velocities[i3 + 2] * clampedDt;
          velocities[i3] *= 0.94;
          velocities[i3 + 1] -= 1.8 * clampedDt;
          velocities[i3 + 2] *= 0.94;
          if (positions[i3 + 1] < baseY + 0.06) {
            positions[i3 + 1] = baseY + 0.06;
            velocities[i3 + 1] = 0;
          }
          if (lifetimes[i] <= 0) {
            velocities[i3] = (Math.random() - 0.5) * 0.35;
            velocities[i3 + 1] = -(0.22 + Math.random() * 0.45);
            velocities[i3 + 2] = (Math.random() - 0.5) * 0.35;
          }
        } else {
          positions[i3] += velocities[i3] * (0.4 + intensity) * clampedDt;
          positions[i3 + 1] += velocities[i3 + 1] * fallMult * clampedDt;
          positions[i3 + 2] += velocities[i3 + 2] * (0.4 + intensity) * clampedDt;
          if (
            positions[i3 + 1] < baseY - 0.1 ||
            positions[i3 + 1] > baseY + ceilingH + 0.4 ||
            Math.abs(positions[i3] - centerX) > 10 ||
            Math.abs(positions[i3 + 2] - centerZ) > 10
          ) {
            positions[i3] = centerX + (Math.random() - 0.5) * 14;
            positions[i3 + 1] = baseY + ceilingH * (0.65 + Math.random() * 0.35);
            positions[i3 + 2] = centerZ + (Math.random() - 0.5) * 14;
          }
        }
      }
      posAttr.needsUpdate = true;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}

/**
 * Builds a composite multi-part 3D dynamic collapse barricade (fallen reinforced beam + concrete slabs + warning tape)
 * paired with a glowing green detour floor chevron sign pointing toward the safe alternate branch.
 */
export function buildDynamicCollapseMesh(
  width: number,
  depth: number,
  height: number,
  detourX: number,
  detourZ: number,
  blockerCenterX: number,
  blockerCenterZ: number,
  theme: 'concrete' | 'wood' | 'rock',
  opts?: {
    kind?: 'block' | 'crawl_gypsum' | 'steam_pipe';
    baseY?: number;
    clearanceY?: number;
    valvePos?: { x: number; z: number };
  },
): {
  root: THREE.Group;
  fallingGroup: THREE.Group;
  detourGroup: THREE.Group;
  steamGroup?: THREE.Group;
  valveWheel?: THREE.Group;
  dispose: () => void;
} {
  const kind = opts?.kind ?? 'block';
  const baseY = opts?.baseY ?? 0;
  const root = new THREE.Group();
  const fallingGroup = new THREE.Group();
  const detourGroup = new THREE.Group();
  root.add(fallingGroup);
  root.add(detourGroup);

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  let steamGroup: THREE.Group | undefined;
  let valveWheel: THREE.Group | undefined;

  if (kind === 'crawl_gypsum') {
    const clearanceY = opts?.clearanceY ?? 0.94;
    const gypsumMat = new THREE.MeshStandardMaterial({
      color: 0xd8dce0,
      roughness: 0.96,
      metalness: 0.02,
    });
    const edgeMat = new THREE.MeshStandardMaterial({
      color: 0x9ca3af,
      roughness: 0.92,
      metalness: 0.04,
    });
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughness: 0.45,
      metalness: 0.72,
    });
    const warnMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
    });
    mats.push(gypsumMat, edgeMat, frameMat, warnMat);

    // Wide sagging overhead gypsum slab resting at y = baseY + clearanceY (player crawls underneath!)
    const slabH = Math.max(0.28, Math.min(0.45, height * 0.28));
    const mainSlabGeo = new THREE.BoxGeometry(width * 0.98, slabH, depth * 0.96);
    geos.push(mainSlabGeo);
    const mainSlab = new THREE.Mesh(mainSlabGeo, gypsumMat);
    mainSlab.position.set(0, baseY + clearanceY + slabH * 0.5, 0);
    mainSlab.rotation.set(0.03, 0, -0.025);
    mainSlab.castShadow = true;
    mainSlab.receiveShadow = true;
    fallingGroup.add(mainSlab);

    // Jagged secondary gypsum sheet hanging slightly down along front/back edge
    const shardGeo = new THREE.BoxGeometry(width * 0.52, 0.16, depth * 0.62);
    geos.push(shardGeo);
    const shardA = new THREE.Mesh(shardGeo, edgeMat);
    shardA.position.set(-width * 0.18, baseY + clearanceY + 0.08, -depth * 0.12);
    shardA.rotation.set(0.06, 0.18, -0.05);
    fallingGroup.add(shardA);

    // Aluminum ceiling grid bars / hanging rods
    const barGeo = new THREE.BoxGeometry(width * 1.02, 0.04, 0.06);
    geos.push(barGeo);
    for (const zOff of [-depth * 0.34, 0, depth * 0.34]) {
      const bar = new THREE.Mesh(barGeo, frameMat);
      bar.position.set(0, baseY + clearanceY + 0.02, zOff);
      fallingGroup.add(bar);
    }

    // Amber low-clearance warning strips on both faces so player immediately reads "merangkak!"
    const stripeGeo = new THREE.BoxGeometry(0.05, 0.09, depth * 0.92);
    geos.push(stripeGeo);
    for (const xSign of [-1, 1]) {
      const stripe = new THREE.Mesh(stripeGeo, warnMat);
      stripe.position.set(xSign * (width * 0.5), baseY + clearanceY + 0.08, 0);
      fallingGroup.add(stripe);
    }
  } else if (kind === 'steam_pipe') {
    const pipeMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.42,
      metalness: 0.78,
    });
    const flangeMat = new THREE.MeshStandardMaterial({
      color: 0xb91c1c,
      roughness: 0.46,
      metalness: 0.5,
    });
    const wheelMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0x7f1d1d,
      emissiveIntensity: 0.55,
      roughness: 0.38,
      metalness: 0.42,
    });
    const steamMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    });
    mats.push(pipeMat, flangeMat, wheelMat, steamMat);

    // Overhead ruptured horizontal steam pipe
    const pipeGeo = new THREE.CylinderGeometry(0.11, 0.11, depth * 1.15, 10);
    pipeGeo.rotateX(Math.PI / 2);
    geos.push(pipeGeo);
    const pipe = new THREE.Mesh(pipeGeo, pipeMat);
    pipe.position.set(0, baseY + 1.85, 0);
    fallingGroup.add(pipe);

    const flangeGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.14, 12);
    flangeGeo.rotateX(Math.PI / 2);
    geos.push(flangeGeo);
    const flange = new THREE.Mesh(flangeGeo, flangeMat);
    flange.position.set(0, baseY + 1.85, -depth * 0.15);
    fallingGroup.add(flange);

    // Volumetric puff cluster representing hot steam jet across corridor
    steamGroup = new THREE.Group();
    const puffGeo = new THREE.SphereGeometry(0.38, 10, 8);
    geos.push(puffGeo);
    const puffCount = 6;
    for (let i = 0; i < puffCount; i++) {
      const p = new THREE.Mesh(puffGeo, steamMat);
      const frac = i / (puffCount - 1);
      p.position.set(
        (i % 2 === 0 ? -0.18 : 0.18),
        baseY + 1.72 - frac * 1.38,
        (frac - 0.5) * depth * 0.72,
      );
      p.scale.set(1.1 + frac * 0.55, 0.9 + frac * 0.4, 1.1 + frac * 0.45);
      steamGroup.add(p);
    }
    fallingGroup.add(steamGroup);

    // Emergency pressure-release valve assembly right beside the accessible lane
    if (opts?.valvePos) {
      const vx = opts.valvePos.x - blockerCenterX;
      const vz = opts.valvePos.z - blockerCenterZ;
      const postGeo = new THREE.CylinderGeometry(0.055, 0.065, 1.25, 8);
      geos.push(postGeo);
      const post = new THREE.Mesh(postGeo, pipeMat);
      post.position.set(vx, baseY + 0.625, vz);
      detourGroup.add(post);

      valveWheel = new THREE.Group();
      valveWheel.position.set(vx, baseY + 1.15, vz + 0.08);
      const rimGeo = new THREE.TorusGeometry(0.18, 0.032, 8, 16);
      geos.push(rimGeo);
      const rim = new THREE.Mesh(rimGeo, wheelMat);
      valveWheel.add(rim);
      const spokeGeo = new THREE.BoxGeometry(0.34, 0.03, 0.03);
      geos.push(spokeGeo);
      const spokeA = new THREE.Mesh(spokeGeo, wheelMat);
      const spokeB = new THREE.Mesh(spokeGeo, wheelMat);
      spokeB.rotation.z = Math.PI / 2;
      valveWheel.add(spokeA, spokeB);
      detourGroup.add(valveWheel);
    }
  } else {
    const mainColor =
      theme === 'wood' ? 0x6b4423 : theme === 'rock' ? 0x64625d : 0x7c8085;
    const subColor =
      theme === 'wood' ? 0x9c8b78 : theme === 'rock' ? 0x4d4942 : 0x5c6066;

    const mainMat = new THREE.MeshStandardMaterial({
      color: mainColor,
      roughness: 0.88,
      metalness: 0.05,
    });
    const subMat = new THREE.MeshStandardMaterial({
      color: subColor,
      roughness: 0.94,
      metalness: 0.02,
    });
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0xb45309,
      roughness: 0.5,
      metalness: 0.65,
    });
    mats.push(mainMat, subMat, steelMat);

    // Primary diagonal collapsed beam / boulder mass
    const beamGeo = new THREE.BoxGeometry(width * 0.96, height * 0.36, depth * 0.42);
    geos.push(beamGeo);
    const beam = new THREE.Mesh(beamGeo, mainMat);
    beam.position.set(0, baseY + height * 0.42, 0);
    beam.rotation.set(0.14, 0.16, -0.22);
    beam.castShadow = true;
    beam.receiveShadow = true;
    fallingGroup.add(beam);

    // Secondary cross slab / timber
    const slabGeo = new THREE.BoxGeometry(width * 0.64, height * 0.28, depth * 0.82);
    geos.push(slabGeo);
    const slab = new THREE.Mesh(slabGeo, subMat);
    slab.position.set(-width * 0.1, baseY + height * 0.22, depth * 0.06);
    slab.rotation.set(-0.18, -0.24, 0.12);
    slab.castShadow = true;
    slab.receiveShadow = true;
    fallingGroup.add(slab);

    // Jagged rubble chunks grounded around base
    const chunkGeo = new THREE.DodecahedronGeometry(Math.min(width, depth) * 0.24, 0);
    geos.push(chunkGeo);
    const chunkOffsets: Array<[number, number, number, number]> = [
      [-width * 0.28, 0.18, -depth * 0.22, 1.0],
      [width * 0.26, 0.22, depth * 0.2, 1.15],
      [width * 0.18, 0.15, -depth * 0.25, 0.85],
      [-width * 0.22, 0.16, depth * 0.26, 0.92],
    ];
    for (const [cx, cy, cz, sc] of chunkOffsets) {
      const ch = new THREE.Mesh(chunkGeo, subMat);
      ch.position.set(cx, baseY + cy, cz);
      ch.scale.set(sc * 1.1, sc * 0.78, sc);
      ch.rotation.set(cx * 2, cz * 3, 0.4);
      ch.receiveShadow = true;
      fallingGroup.add(ch);
    }

    // Exposed rebar / hazard stripes accent
    const rebarGeo = new THREE.CylinderGeometry(0.025, 0.025, width * 0.8, 6);
    geos.push(rebarGeo);
    const rebar = new THREE.Mesh(rebarGeo, steelMat);
    rebar.position.set(0.08, baseY + height * 0.62, -0.05);
    rebar.rotation.set(0.25, 0.3, Math.PI * 0.44);
    fallingGroup.add(rebar);
  }

  // Glowing detour arrow chevron on the safe alternate / crawl exit point
  const chevShape = new THREE.Shape();
  chevShape.moveTo(0, 0.48);
  chevShape.lineTo(0.42, -0.14);
  chevShape.lineTo(0.22, -0.14);
  chevShape.lineTo(0, 0.18);
  chevShape.lineTo(-0.22, -0.14);
  chevShape.lineTo(-0.42, -0.14);
  chevShape.closePath();
  const chevGeo = new THREE.ShapeGeometry(chevShape);
  chevGeo.rotateX(-Math.PI / 2);
  geos.push(chevGeo);

  const chevMat = new THREE.MeshBasicMaterial({
    color: kind === 'crawl_gypsum' ? 0xf59e0b : 0x00ff88,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  mats.push(chevMat);

  const relX = detourX - blockerCenterX;
  const relZ = detourZ - blockerCenterZ;
  const chevA = new THREE.Mesh(chevGeo, chevMat);
  chevA.position.set(relX, baseY + 0.04, relZ);
  chevA.rotation.y = Math.atan2(relX, relZ);
  detourGroup.add(chevA);

  const ringGeo = new THREE.RingGeometry(0.48, 0.62, 20);
  ringGeo.rotateX(-Math.PI / 2);
  geos.push(ringGeo);
  const ring = new THREE.Mesh(ringGeo, chevMat);
  ring.position.set(relX, baseY + 0.035, relZ);
  detourGroup.add(ring);

  fallingGroup.visible = false;
  detourGroup.visible = false;

  return {
    root,
    fallingGroup,
    detourGroup,
    steamGroup,
    valveWheel,
    dispose() {
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
    },
  };
}

/**
 * Generates a soft feathered radial smoke puff texture so rising smoke plumes look volumetric and organic.
 */
function createSoftSmokeTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(
      size * 0.5,
      size * 0.5,
      size * 0.08,
      size * 0.5,
      size * 0.5,
      size * 0.48,
    );
    grad.addColorStop(0, 'rgba(230, 228, 224, 0.92)');
    grad.addColorStop(0.45, 'rgba(130, 128, 126, 0.52)');
    grad.addColorStop(1, 'rgba(60, 60, 64, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export interface SmokePlumeSource {
  id: string;
  x: number;
  y: number;
  z: number;
  spread?: number;
  height?: number;
}

export interface SmokePlumeSystem {
  points: THREE.Points;
  update: (activeIds: ReadonlySet<string>, timeSec: number, dt: number) => void;
  dispose: () => void;
}

/**
 * Lightweight pooled rising smoke plume system (zero per-frame allocations) for cascading fire/gas hazards.
 */
export function createSmokePlumeSystem(
  sources: readonly SmokePlumeSource[],
  particlesPerSource = 28,
  colorHex = 0x52525b,
  size = 1.45,
): SmokePlumeSystem {
  const total = Math.max(1, sources.length * particlesPerSource);
  const positions = new Float32Array(total * 3);
  const ages = new Float32Array(total);
  const lifeMax = new Float32Array(total);
  const seedOffsets = new Float32Array(total);

  for (let sIdx = 0; sIdx < sources.length; sIdx++) {
    const src = sources[sIdx];
    const spread = src.spread ?? 0.65;
    const h = src.height ?? 2.8;
    for (let p = 0; p < particlesPerSource; p++) {
      const i = sIdx * particlesPerSource + p;
      const frac = p / particlesPerSource;
      ages[i] = frac * 2.8;
      lifeMax[i] = 2.4 + Math.random() * 1.1;
      seedOffsets[i] = Math.random() * Math.PI * 2;
      positions[i * 3] = src.x + (Math.random() - 0.5) * spread;
      positions[i * 3 + 1] = src.y + frac * h;
      positions[i * 3 + 2] = src.z + (Math.random() - 0.5) * spread;
    }
  }

  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  geo.setAttribute('position', posAttr);
  const tex = createSoftSmokeTexture();
  const mat = new THREE.PointsMaterial({
    color: colorHex,
    map: tex,
    size,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;

  return {
    points,
    update(activeIds: ReadonlySet<string>, timeSec: number, dt: number) {
      const clampedDt = Math.min(0.05, Math.max(0.001, dt));
      let anyVisible = false;
      for (let sIdx = 0; sIdx < sources.length; sIdx++) {
        const src = sources[sIdx];
        const isActive = activeIds.has(src.id);
        const spread = src.spread ?? 0.65;
        const h = src.height ?? 2.8;
        if (isActive) anyVisible = true;
        for (let p = 0; p < particlesPerSource; p++) {
          const i = sIdx * particlesPerSource + p;
          const i3 = i * 3;
          if (!isActive) {
            positions[i3 + 1] = -999;
            continue;
          }
          ages[i] += clampedDt;
          if (ages[i] >= lifeMax[i]) {
            ages[i] = 0;
          }
          const t = ages[i] / lifeMax[i];
          const swirl = seedOffsets[i] + timeSec * 1.1;
          positions[i3] = src.x + Math.cos(swirl) * (0.14 + t * spread * 1.35);
          positions[i3 + 1] = src.y + t * h;
          positions[i3 + 2] = src.z + Math.sin(swirl * 0.9) * (0.14 + t * spread * 1.35);
        }
      }
      points.visible = anyVisible;
      if (anyVisible) {
        posAttr.needsUpdate = true;
      }
    },
    dispose() {
      geo.dispose();
      mat.dispose();
      tex.dispose();
    },
  };
}

export interface ShortCircuitArcSource {
  id: string;
  x: number;
  y: number;
  z: number;
  radius?: number;
  colorHex?: number;
}

export interface ShortCircuitArcSystem {
  group: THREE.Group;
  update: (activeIds: ReadonlySet<string>, timeSec: number) => void;
  setSourcePosition: (id: string, x: number, y: number, z: number) => void;
  dispose: () => void;
}

/**
 * High-tension electrical short-circuit FX: jagged animated lightning bolts paired with
 * a localized cyan-blue flickering light for broken panels, MCB boxes, and snapped utility cables.
 */
export function createShortCircuitArcSystem(
  sources: readonly ShortCircuitArcSource[],
  enablePointLights = true,
): ShortCircuitArcSystem {
  const group = new THREE.Group();
  const segmentsPerArc = 5;
  const entries: Array<{
    src: ShortCircuitArcSource;
    holder: THREE.Group;
    posArr: Float32Array;
    posAttr: THREE.BufferAttribute;
    lineMat: THREE.LineBasicMaterial;
    light?: THREE.PointLight;
    coreMat: THREE.MeshBasicMaterial;
    coreMesh: THREE.Mesh;
  }> = [];

  const coreGeo = new THREE.SphereGeometry(0.11, 8, 8);
  const geos: THREE.BufferGeometry[] = [coreGeo];

  for (let sIdx = 0; sIdx < sources.length; sIdx++) {
    const src = sources[sIdx];
    const holder = new THREE.Group();
    holder.position.set(src.x, src.y, src.z);

    // Two crossing lightning arcs (6 vertices each -> 5 segments * 2 = 10 vertices per bolt pair -> 20 endpoints)
    const posArr = new Float32Array(segmentsPerArc * 2 * 3);
    const lineGeo = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(posArr, 3);
    lineGeo.setAttribute('position', posAttr);
    geos.push(lineGeo);

    const lineMat = new THREE.LineBasicMaterial({
      color: src.colorHex ?? 0x7dd3fc,
      transparent: true,
      opacity: 0.95,
    });
    const lines = new THREE.LineSegments(lineGeo, lineMat);
    holder.add(lines);

    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    holder.add(coreMesh);

    let light: THREE.PointLight | undefined;
    if (enablePointLights) {
      light = new THREE.PointLight(0x38bdf8, 0, src.radius ?? 5.5, 1.8);
      holder.add(light);
    }

    holder.visible = false;
    group.add(holder);
    entries.push({ src, holder, posArr, posAttr, lineMat, light, coreMat, coreMesh });
  }

  return {
    group,
    setSourcePosition(id: string, x: number, y: number, z: number) {
      const entry = entries.find((e) => e.src.id === id);
      if (entry) entry.holder.position.set(x, y, z);
    },
    update(activeIds: ReadonlySet<string>, timeSec: number) {
      for (let i = 0; i < entries.length; i++) {
        const e = entries[i];
        const active = activeIds.has(e.src.id);
        e.holder.visible = active;
        if (!active) {
          if (e.light) e.light.intensity = 0;
          continue;
        }
        // Burst firing pattern (crisp crackling arcs, not steady light)
        const gate = Math.sin(timeSec * 14.3 + i * 2.1) * Math.sin(timeSec * 31.7 + i);
        const sparking = gate > 0.08;
        e.coreMesh.visible = sparking;
        e.lineMat.opacity = sparking ? 0.95 : 0.12;
        if (e.light) {
          e.light.intensity = sparking ? 2.4 + Math.abs(Math.sin(timeSec * 47 + i)) * 2.1 : 0.18;
        }
        if (sparking) {
          const span = 0.52;
          let prevX = -span * 0.5;
          let prevY = 0;
          let prevZ = 0;
          for (let seg = 0; seg < segmentsPerArc; seg++) {
            const frac = (seg + 1) / segmentsPerArc;
            const nextX = -span * 0.5 + frac * span;
            const jitterAmp = seg === segmentsPerArc - 1 ? 0 : 0.24;
            const nextY =
              Math.sin(timeSec * 71 + seg * 5.7 + i * 3.1) * jitterAmp;
            const nextZ =
              Math.cos(timeSec * 63 + seg * 4.3 + i * 1.9) * jitterAmp;
            const o = seg * 6;
            e.posArr[o] = prevX;
            e.posArr[o + 1] = prevY;
            e.posArr[o + 2] = prevZ;
            e.posArr[o + 3] = nextX;
            e.posArr[o + 4] = nextY;
            e.posArr[o + 5] = nextZ;
            prevX = nextX;
            prevY = nextY;
            prevZ = nextZ;
          }
          e.posAttr.needsUpdate = true;
          e.coreMesh.scale.setScalar(0.8 + Math.abs(Math.sin(timeSec * 52 + i)) * 0.9);
        }
      }
    },
    dispose() {
      for (const g of geos) g.dispose();
      for (const e of entries) {
        e.lineMat.dispose();
        e.coreMat.dispose();
      }
    },
  };
}

