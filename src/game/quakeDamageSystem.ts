import * as THREE from 'three';

/**
 * Deterministic PRNG so procedural crack patterns, debris fans, and rubble clusters
 * look organic and stay identical across reloads without runtime randomness spikes.
 */
function seededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type WallCrackKind = 'hairline' | 'diagonal' | 'x_crack' | 'breach';

/**
 * Generates transparent CanvasTexture overlays matching FEMA/MMI structural damage progression:
 * - hairline (MMI VI): fine branching plaster crack
 * - diagonal (MMI VII): bold shear tension crack from corner to corner
 * - x_crack (MMI VIII): double-diagonal cyclic X-crack with chipped plaster halo
 * - breach (MMI IX): blown-out masonry cavity with dark interior void & exposed steel rebar
 */
export function createWallCrackTexture(kind: WallCrackKind, seed = 17): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rng = seededRng(seed + kind.length * 97);

  ctx.clearRect(0, 0, size, size);

  const drawJaggedLine = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    steps: number,
    jitter: number,
    width: number,
    color: string,
    halo = false,
  ) => {
    const pts: Array<[number, number]> = [[x0, y0]];
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const off = (rng() - 0.5) * jitter;
      pts.push([x0 + dx * t + nx * off, y0 + dy * t + ny * off]);
    }
    pts.push([x1, y1]);

    if (halo) {
      ctx.strokeStyle = 'rgba(214, 206, 194, 0.42)';
      ctx.lineWidth = width * 3.1;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.stroke();
    }

    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.stroke();

    // Small branching sub-cracks
    if (width >= 3.5) {
      for (let i = 2; i < pts.length - 1; i += 3) {
        if (rng() > 0.45) {
          const [bx, by] = pts[i];
          const ang = Math.atan2(dy, dx) + (rng() > 0.5 ? 0.65 : -0.65) + (rng() - 0.5) * 0.4;
          const bLen = 22 + rng() * 54;
          ctx.strokeStyle = 'rgba(28, 25, 23, 0.72)';
          ctx.lineWidth = Math.max(1.4, width * 0.35);
          ctx.beginPath();
          ctx.moveTo(bx, by);
          ctx.lineTo(bx + Math.cos(ang) * bLen * 0.55, by + Math.sin(ang) * bLen * 0.55);
          ctx.lineTo(
            bx + Math.cos(ang + (rng() - 0.5) * 0.5) * bLen,
            by + Math.sin(ang + (rng() - 0.5) * 0.5) * bLen,
          );
          ctx.stroke();
        }
      }
    }
  };

  if (kind === 'hairline') {
    drawJaggedLine(90, 60, 410, 430, 14, 28, 3.0, 'rgba(38, 34, 30, 0.65)', true);
    drawJaggedLine(210, 210, 320, 120, 8, 18, 1.8, 'rgba(38, 34, 30, 0.52)', false);
  } else if (kind === 'diagonal') {
    drawJaggedLine(44, 48, 468, 462, 18, 36, 8.5, 'rgba(24, 20, 18, 0.88)', true);
    drawJaggedLine(132, 144, 260, 34, 9, 20, 3.5, 'rgba(32, 28, 24, 0.72)', false);
    drawJaggedLine(275, 268, 430, 215, 9, 22, 3.8, 'rgba(32, 28, 24, 0.72)', false);
  } else if (kind === 'x_crack') {
    // Spalled center plaster pocket
    ctx.fillStyle = 'rgba(130, 122, 114, 0.58)';
    ctx.beginPath();
    ctx.ellipse(256, 256, 62, 46, 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(54, 46, 40, 0.72)';
    ctx.beginPath();
    ctx.ellipse(256, 256, 36, 26, -0.18, 0, Math.PI * 2);
    ctx.fill();

    // Double-diagonal X-cracks
    drawJaggedLine(24, 34, 488, 478, 20, 40, 12.5, 'rgba(20, 16, 14, 0.94)', true);
    drawJaggedLine(484, 38, 28, 474, 20, 40, 11.5, 'rgba(20, 16, 14, 0.92)', true);
    // Flaked plaster chunks along X center
    for (let i = 0; i < 14; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(92, 82, 74, 0.7)' : 'rgba(218, 210, 198, 0.55)';
      ctx.beginPath();
      const px = 256 + (rng() - 0.5) * 190;
      const py = 256 + (rng() - 0.5) * 190;
      const r = 6 + rng() * 14;
      ctx.moveTo(px - r, py);
      ctx.lineTo(px + rng() * r, py - r * 0.8);
      ctx.lineTo(px + r, py + rng() * r * 0.6);
      ctx.lineTo(px - rng() * r * 0.4, py + r);
      ctx.closePath();
      ctx.fill();
    }
  } else {
    // BREACH / TEMBOK JEBOL (MMI IX)
    // Outer spalled plaster & cracked masonry rim
    const poly = (rx: number, ry: number, count: number, color: string) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        const jitter = 0.74 + rng() * 0.46;
        const px = 256 + Math.cos(a) * rx * jitter;
        const py = 256 + Math.sin(a) * ry * jitter;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    };
    poly(196, 166, 20, 'rgba(182, 174, 162, 0.86)');
    poly(168, 138, 18, 'rgba(116, 108, 98, 0.94)');
    poly(142, 114, 18, 'rgba(72, 62, 54, 0.96)');
    poly(112, 86, 16, 'rgba(16, 13, 12, 0.99)');

    // Exposed brick edge hints inside the blasted rim
    ctx.fillStyle = 'rgba(148, 72, 52, 0.72)';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + 0.1;
      const bx = 256 + Math.cos(a) * 126;
      const by = 256 + Math.sin(a) * 98;
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(a * 0.2);
      ctx.fillRect(-16, -7, 32, 14);
      ctx.restore();
    }

    // Exposed bent steel rebar bars crossing the dark cavity
    ctx.strokeStyle = '#5c4b40';
    ctx.lineWidth = 7;
    for (const ry of [214, 256, 298]) {
      ctx.beginPath();
      ctx.moveTo(118, ry + (rng() - 0.5) * 10);
      ctx.quadraticCurveTo(256, ry + (rng() - 0.5) * 26, 394, ry + (rng() - 0.5) * 10);
      ctx.stroke();
    }
    ctx.strokeStyle = '#473c35';
    ctx.lineWidth = 6;
    for (const rx of [205, 256, 307]) {
      ctx.beginPath();
      ctx.moveTo(rx + (rng() - 0.5) * 8, 148);
      ctx.quadraticCurveTo(rx + (rng() - 0.5) * 22, 256, rx + (rng() - 0.5) * 8, 364);
      ctx.stroke();
    }

    // Heavy radiating X-cracks shooting outward from the hole
    drawJaggedLine(18, 22, 190, 200, 12, 28, 11, 'rgba(18, 14, 12, 0.92)', true);
    drawJaggedLine(494, 24, 325, 196, 12, 28, 10, 'rgba(18, 14, 12, 0.92)', true);
    drawJaggedLine(26, 490, 186, 315, 12, 28, 11, 'rgba(18, 14, 12, 0.92)', true);
    drawJaggedLine(488, 488, 330, 318, 12, 28, 10, 'rgba(18, 14, 12, 0.92)', true);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates realistic spiderweb glass crack & shatter overlay texture.
 * severity 1 = corner hairline fracture; 2 = medium diagonal spiderweb;
 * 3 = dense heavy shatter + missing triangular panes; 4 = blown-out window edge shards.
 */
export function createGlassCrackTexture(severity: 1 | 2 | 3 | 4, seed = 41): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rng = seededRng(seed + severity * 131);

  ctx.clearRect(0, 0, size, size);

  const origins: Array<[number, number]> =
    severity === 1
      ? [[120, 390]]
      : severity === 2
        ? [
            [115, 385],
            [380, 150],
          ]
        : severity === 3
          ? [
              [110, 370],
              [265, 225],
              [420, 130],
            ]
          : [
              [90, 340],
              [245, 240],
              [405, 140],
              [310, 410],
            ];

  if (severity >= 3) {
    // Frosty crazed edge sheen indicating lost structural integrity
    const edgeGrad = ctx.createRadialGradient(256, 256, 90, 256, 256, 360);
    edgeGrad.addColorStop(0, 'rgba(210, 238, 252, 0.08)');
    edgeGrad.addColorStop(1, 'rgba(205, 234, 250, 0.36)');
    ctx.fillStyle = edgeGrad;
    ctx.fillRect(0, 0, size, size);
  }

  for (const [ox, oy] of origins) {
    const rays = severity === 1 ? 6 : severity === 2 ? 10 : severity === 3 ? 14 : 18;
    const maxLen = severity === 1 ? 155 : severity === 2 ? 235 : 310;

    // Dark punched-out center hole on heavy shatter
    if (severity >= 3) {
      ctx.fillStyle = 'rgba(10, 18, 30, 0.58)';
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const r = (severity === 4 ? 38 : 22) * (0.65 + rng() * 0.55);
        const px = ox + Math.cos(a) * r;
        const py = oy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    }

    const rayAngles: number[] = [];
    for (let r = 0; r < rays; r++) {
      const a = (r / rays) * Math.PI * 2 + (rng() - 0.5) * 0.28;
      rayAngles.push(a);
      const len = maxLen * (0.48 + rng() * 0.62);
      const mx = ox + Math.cos(a) * (len * 0.48);
      const my = oy + Math.sin(a) * (len * 0.48);
      const ex = ox + Math.cos(a + (rng() - 0.5) * 0.24) * len;
      const ey = oy + Math.sin(a + (rng() - 0.5) * 0.24) * len;

      ctx.strokeStyle = 'rgba(235, 248, 255, 0.92)';
      ctx.lineWidth = severity >= 3 ? 3.2 : 2.1;
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.lineTo(mx, my);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(30, 56, 78, 0.55)';
      ctx.lineWidth = 1.0;
      ctx.stroke();
    }

    // Concentric spiderweb stress rings linking adjacent radial cracks
    const ringCount = severity === 1 ? 2 : severity === 2 ? 3 : 5;
    ctx.strokeStyle = 'rgba(224, 244, 255, 0.78)';
    ctx.lineWidth = severity >= 3 ? 2.0 : 1.4;
    for (let ring = 1; ring <= ringCount; ring++) {
      const baseR = ring * (severity === 1 ? 34 : 36);
      ctx.beginPath();
      for (let i = 0; i < rayAngles.length; i++) {
        const a = rayAngles[i];
        const rad = baseR + (rng() - 0.5) * 14;
        const px = ox + Math.cos(a) * rad;
        const py = oy + Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates an acoustic T-bar suspended ceiling grid texture for collapsed ceiling obstacles.
 */
export function createCeilingGridTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#e5e7eb';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle acoustic speckle
  const rng = seededRng(707);
  for (let i = 0; i < 650; i++) {
    ctx.fillStyle = rng() > 0.5 ? 'rgba(100,116,139,0.22)' : 'rgba(71,85,105,0.16)';
    ctx.fillRect(rng() * 512, rng() * 512, 3, 2);
  }

  // Aluminum T-bar runners
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 10;
  for (const p of [0, 128, 256, 384, 512]) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(512, p);
    ctx.stroke();
  }
  // Missing/dislodged ceiling tile hole showing dark plenum void
  ctx.fillStyle = '#1f2937';
  ctx.fillRect(133, 261, 118, 118);
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 4;
  ctx.strokeRect(133, 261, 118, 118);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds irregular triangular jagged glass shards fanned outward on the floor from a window edge.
 */
export function buildRealisticGlassShardFan(
  centerX: number,
  centerZ: number,
  spanX: number,
  spreadZ: number,
  count: number,
  seed = 101,
): THREE.Group {
  const g = new THREE.Group();
  const rng = seededRng(seed);
  const shardMat = new THREE.MeshStandardMaterial({
    color: 0xcbeeff,
    emissive: 0x3b6078,
    emissiveIntensity: 0.22,
    roughness: 0.08,
    metalness: 0.45,
    transparent: true,
    opacity: 0.82,
    side: THREE.DoubleSide,
  });

  // 3-sided jagged blade geometry via BufferGeometry
  const geo = new THREE.BufferGeometry();
  const verts = new Float32Array([
    -0.08, 0, -0.04,
    0.11, 0, 0.02,
    -0.02, 0, 0.13,
  ]);
  geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  geo.computeVertexNormals();

  const inst = new THREE.InstancedMesh(geo, shardMat, count);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    // Dense near window base, tapering outward
    const u = rng();
    const fanDist = u * u * spreadZ;
    const x = centerX + (rng() - 0.5) * spanX;
    const z = centerZ + fanDist;
    const s = 0.55 + rng() * 1.45;
    dummy.position.set(x, 0.014 + rng() * 0.006, z);
    dummy.rotation.set((rng() - 0.5) * 0.08, rng() * Math.PI * 2, (rng() - 0.5) * 0.08);
    dummy.scale.set(s * (0.65 + rng() * 0.8), 1, s * (0.65 + rng() * 1.0));
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
  }
  inst.instanceMatrix.needsUpdate = true;
  inst.matrixAutoUpdate = false;
  inst.updateMatrix();
  g.add(inst);
  return g;
}

/**
 * Builds an authentic fallen/toppled multi-part wooden bookshelf with individual shelves,
 * side frame uprights, spilled books, binders, and scattered paper sheets (FEMA E-74 style).
 * Leaves the designated side lane clear for safe detour.
 */
export function buildRealisticCollapsedShelf(
  length: number,
  depth: number,
  thickness: number,
  woodMat: THREE.Material,
  seed = 211,
): THREE.Group {
  const g = new THREE.Group();
  const rng = seededRng(seed);

  // Fallen bookcase resting tilted on its side on floor y = 0
  const shelfFrame = new THREE.Group();
  shelfFrame.position.set(0, thickness * 0.52, 0);
  shelfFrame.rotation.set(0.08, 0.14, 0.11);

  const sideMat = woodMat;
  const backMat = new THREE.MeshStandardMaterial({ color: 0x4b3322, roughness: 0.86 });

  // Bottom (was back panel)
  const backPanel = new THREE.Mesh(new THREE.BoxGeometry(depth, 0.04, length), backMat);
  backPanel.position.set(0, -thickness * 0.42, 0);
  shelfFrame.add(backPanel);

  // Left & Right uprights (lying horizontally)
  for (const sx of [-depth * 0.46, depth * 0.46]) {
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.05, thickness, length), sideMat);
    side.position.set(sx, 0, 0);
    shelfFrame.add(side);
  }

  // 4 interior shelf divider boards
  const shelfCount = 4;
  for (let i = 0; i <= shelfCount; i++) {
    const lz = -length * 0.48 + (i / shelfCount) * length * 0.96;
    const plank = new THREE.Mesh(new THREE.BoxGeometry(depth * 0.92, thickness * 0.9, 0.042), sideMat);
    plank.position.set(0, 0, lz);
    shelfFrame.add(plank);
  }
  g.add(shelfFrame);

  // Spilled colorful hardcover books & folders scattered outward from open shelves
  const bookColors = [0x1d4ed8, 0xb91c1c, 0x047857, 0xd97706, 0x6d28d9, 0x334155, 0xf8fafc];
  const bookGeo = new THREE.BoxGeometry(0.18, 0.045, 0.24);
  for (let i = 0; i < 20; i++) {
    const bm = new THREE.MeshStandardMaterial({
      color: bookColors[i % bookColors.length],
      roughness: 0.78,
    });
    const book = new THREE.Mesh(bookGeo, bm);
    book.position.set(
      (rng() - 0.35) * (depth + 1.05),
      0.025 + (i % 3) * 0.022,
      (rng() - 0.5) * (length + 0.6),
    );
    book.rotation.set(
      (rng() - 0.5) * 0.16,
      rng() * Math.PI * 2,
      (rng() - 0.5) * 0.18,
    );
    book.scale.set(0.85 + rng() * 0.35, 0.8 + rng() * 0.6, 0.85 + rng() * 0.35);
    g.add(book);
  }

  // Scattered loose white paper sheets
  const paperMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.92,
    side: THREE.DoubleSide,
  });
  const paperGeo = new THREE.PlaneGeometry(0.21, 0.29);
  for (let i = 0; i < 12; i++) {
    const sheet = new THREE.Mesh(paperGeo, paperMat);
    sheet.rotation.x = -Math.PI / 2 + (rng() - 0.5) * 0.06;
    sheet.rotation.z = rng() * Math.PI * 2;
    sheet.position.set(
      (rng() - 0.3) * (depth + 1.4),
      0.012 + i * 0.001,
      (rng() - 0.5) * (length + 0.8),
    );
    g.add(sheet);
  }

  return g;
}

/**
 * Builds an authentic collapsed suspended acoustic T-bar ceiling section anchored upward
 * by galvanized steel suspension cables so it never floats in mid-air (FEMA E-74 style).
 * Underside sits ~1.18-1.26m above floor, clearly requiring crouch [C] underneath.
 */
export function buildRealisticSaggingCeilingGrid(
  spanZ: number,
  widthX: number,
  ceilingHeight: number,
  hangY: number,
): THREE.Group {
  const g = new THREE.Group();
  const gridTex = createCeilingGridTexture();
  const gridMat = new THREE.MeshStandardMaterial({
    map: gridTex,
    roughness: 0.85,
    metalness: 0.12,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.38,
    metalness: 0.78,
  });
  const wireMat = new THREE.MeshBasicMaterial({ color: 0x475569 });
  const lampHousingMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    emissive: 0xfff1c9,
    emissiveIntensity: 0.35,
    roughness: 0.35,
  });

  // Main sagging grid panel tilted slightly along X
  const panelGroup = new THREE.Group();
  panelGroup.position.set(0, hangY, 0);
  panelGroup.rotation.z = -0.14;
  panelGroup.rotation.x = 0.05;

  const panel = new THREE.Mesh(new THREE.BoxGeometry(widthX, 0.06, spanZ), gridMat);
  panelGroup.add(panel);

  // Exposed aluminum perimeter T-bar rail rim
  for (const sx of [-widthX * 0.5, widthX * 0.5]) {
    const rim = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.11, spanZ + 0.06), metalMat);
    rim.position.set(sx, 0, 0);
    panelGroup.add(rim);
  }
  for (const sz of [-spanZ * 0.5, spanZ * 0.5]) {
    const rim = new THREE.Mesh(new THREE.BoxGeometry(widthX + 0.06, 0.11, 0.05), metalMat);
    rim.position.set(0, 0, sz);
    panelGroup.add(rim);
  }

  // Hanging crooked fluorescent lamp fixture attached under the buckled T-bar grid
  const lampBar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 1.3), lampHousingMat);
  lampBar.position.set(0.18, -0.09, -0.45);
  lampBar.rotation.x = 0.16;
  panelGroup.add(lampBar);
  g.add(panelGroup);

  // 4 steel suspension cables going straight up to the true ceiling slab (no floating geometry!)
  const wireLen = Math.max(0.4, ceilingHeight - hangY);
  const corners: Array<[number, number]> = [
    [-widthX * 0.44, -spanZ * 0.42],
    [widthX * 0.44, -spanZ * 0.42],
    [-widthX * 0.44, spanZ * 0.42],
    [widthX * 0.44, spanZ * 0.42],
  ];
  for (const [cx, cz] of corners) {
    const yOff = cx * Math.sin(-0.14);
    const localTop = ceilingHeight;
    const localBot = hangY + yOff;
    const h = Math.max(0.2, localTop - localBot);
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, h, 6), wireMat);
    cable.position.set(cx, localBot + h * 0.5, cz);
    g.add(cable);
  }
  // Extra diagonal bent plenum conduit pipe
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, wireLen * 0.95, 8), metalMat);
  pipe.position.set(-0.22, hangY + wireLen * 0.45, 0.85);
  pipe.rotation.z = 0.24;
  pipe.rotation.x = -0.18;
  g.add(pipe);

  return g;
}

/**
 * Builds a low-profile jumpable/steppable fallen plaster & brick rubble mound (maxH <= 0.38m)
 * anchored flush on floor y = 0.
 */
export function buildRealisticLowRubbleMound(
  width: number,
  depth: number,
  rubbleMat: THREE.Material,
  seed = 313,
): THREE.Group {
  const g = new THREE.Group();
  const rng = seededRng(seed);
  const chunkGeo = new THREE.DodecahedronGeometry(0.16, 0);
  const brickMat = new THREE.MeshStandardMaterial({ color: 0x8b4c39, roughness: 0.92 });

  for (let i = 0; i < 16; i++) {
    const mat = i % 3 === 0 ? brickMat : rubbleMat;
    const mesh = new THREE.Mesh(chunkGeo, mat);
    const isCenter = i < 6;
    const hScale = isCenter ? 0.85 + rng() * 0.75 : 0.35 + rng() * 0.45;
    mesh.scale.set(
      (0.75 + rng() * 0.95) * (isCenter ? 1.1 : 0.85),
      Math.min(0.95, hScale * 0.58),
      0.75 + rng() * 0.95,
    );
    mesh.position.set(
      (rng() - 0.5) * width * (isCenter ? 0.55 : 1.0),
      0.06 + (isCenter ? 0.07 : 0.01),
      (rng() - 0.5) * depth * (isCenter ? 0.55 : 1.0),
    );
    mesh.rotation.set(rng() * Math.PI, rng() * Math.PI, rng() * Math.PI);
    g.add(mesh);
  }
  return g;
}

export interface DamageOverlayEntry {
  mesh: THREE.Object3D;
  minTier: 1 | 2 | 3 | 4;
}

export interface BuildingDamageLayer {
  root: THREE.Group;
  wallOverlays: DamageOverlayEntry[];
  glassOverlays: DamageOverlayEntry[];
  breachRubble: DamageOverlayEntry[];
  applyProfile: (activeWallTier: number, activeGlassTier: number, showBreach: boolean) => void;
  reset: () => void;
}

/**
 * Helper to create and track tiered wall crack, X-crack, masonry breach, floor rubble,
 * and glass shatter overlays. Zero shader recompiles: toggles `.visible` only.
 */
export function createDamageLayer(): BuildingDamageLayer {
  const root = new THREE.Group();
  const wallOverlays: DamageOverlayEntry[] = [];
  const glassOverlays: DamageOverlayEntry[] = [];
  const breachRubble: DamageOverlayEntry[] = [];

  const applyProfile = (activeWallTier: number, activeGlassTier: number, showBreach: boolean) => {
    for (const w of wallOverlays) {
      if (w.minTier === 4) {
        w.mesh.visible = showBreach && activeWallTier >= 4;
      } else {
        w.mesh.visible = activeWallTier >= w.minTier;
      }
    }
    for (const gl of glassOverlays) {
      gl.mesh.visible = activeGlassTier >= gl.minTier;
    }
    for (const rb of breachRubble) {
      rb.mesh.visible = showBreach && activeWallTier >= rb.minTier;
    }
  };

  const reset = () => applyProfile(0, 0, false);

  return { root, wallOverlays, glassOverlays, breachRubble, applyProfile, reset };
}

export interface DynamicScatterProp {
  mesh: THREE.Object3D;
  homePos: THREE.Vector3;
  homeRot: THREE.Euler;
  velX: number;
  velY: number;
  velZ: number;
  angVelX: number;
  angVelZ: number;
  mass: number;
  thrown: boolean;
  settled: boolean;
  floorY: number;
  restHalfH: number;
  scatterRank: number; // 0..1 threshold compared against damageProfile.propScatterFraction
}

/**
 * Updates a scatterable prop in real time during seismic shaking.
 * - Below scatter threshold: rocks & vibrates subtly on desk/shelf.
 * - Above scatter threshold & sufficient quake intensity: slides, tumbles off desk/surface,
 *   falls under gravity to floorY, bounces lightly, and settles scattered on the floor.
 */
export function stepDynamicScatterProp(
  prop: DynamicScatterProp,
  dt: number,
  noiseX: number,
  noiseZ: number,
  noiseRotZ: number,
  quakeIntensity: number,
  scatterForceScale: number,
  propScatterFraction: number,
  seedDirX: number,
  seedDirZ: number,
): void {
  if (prop.settled) return;

  const canThrow = prop.scatterRank <= propScatterFraction && quakeIntensity >= 0.34;
  if (!prop.thrown) {
    if (quakeIntensity <= 0.14) return;
    // Slight jitter/rock on surface
    const slide = Math.max(0, quakeIntensity - 0.12) * (0.35 / prop.mass) * scatterForceScale;
    prop.velX += (noiseX * 16 * slide - prop.velX * 3.8) * dt;
    prop.velZ += (noiseZ * 16 * slide - prop.velZ * 3.8) * dt;
    const maxWiggle = canThrow ? 0.34 : 0.16;
    prop.mesh.position.x = THREE.MathUtils.clamp(
      prop.mesh.position.x + prop.velX * dt,
      prop.homePos.x - maxWiggle,
      prop.homePos.x + maxWiggle,
    );
    prop.mesh.position.z = THREE.MathUtils.clamp(
      prop.mesh.position.z + prop.velZ * dt,
      prop.homePos.z - maxWiggle,
      prop.homePos.z + maxWiggle,
    );
    prop.mesh.rotation.z = prop.homeRot.z + noiseRotZ * (2.2 / Math.max(0.45, prop.mass)) * scatterForceScale;
    prop.mesh.rotation.x = prop.homeRot.x + noiseX * (1.8 / Math.max(0.45, prop.mass)) * scatterForceScale;

    // Launch off desk/shelf once vibration exceeds mass threshold
    if (canThrow && quakeIntensity * scatterForceScale > 0.32 + prop.mass * 0.18) {
      prop.thrown = true;
      const launchSpd = (0.75 + prop.scatterRank * 0.95) * scatterForceScale / Math.max(0.55, prop.mass * 0.65);
      prop.velX = seedDirX * launchSpd;
      prop.velZ = seedDirZ * launchSpd;
      prop.velY = 0.65 + (0.35 * scatterForceScale);
      prop.angVelX = (seedDirZ >= 0 ? 1 : -1) * (3.2 + scatterForceScale * 1.8);
      prop.angVelZ = (seedDirX >= 0 ? -1 : 1) * (3.8 + scatterForceScale * 2.1);
    }
    return;
  }

  // Airborne / bouncing / tumbling scatter physics
  prop.velY -= 9.8 * dt;
  prop.mesh.position.x += prop.velX * dt;
  prop.mesh.position.y += prop.velY * dt;
  prop.mesh.position.z += prop.velZ * dt;
  // Keep thrown props inside a realistic indoor bounce radius so they never clip through walls
  const maxScatterRadius = 1.6 + prop.scatterRank * 1.4;
  const offX = prop.mesh.position.x - prop.homePos.x;
  const offZ = prop.mesh.position.z - prop.homePos.z;
  const offDist = Math.hypot(offX, offZ);
  if (offDist > maxScatterRadius) {
    const scale = maxScatterRadius / offDist;
    prop.mesh.position.x = prop.homePos.x + offX * scale;
    prop.mesh.position.z = prop.homePos.z + offZ * scale;
    const nx = offX / offDist;
    const nz = offZ / offDist;
    const vn = prop.velX * nx + prop.velZ * nz;
    if (vn > 0) {
      prop.velX = (prop.velX - 1.35 * vn * nx) * 0.6;
      prop.velZ = (prop.velZ - 1.35 * vn * nz) * 0.6;
    }
  }
  prop.mesh.rotation.x += prop.angVelX * dt;
  prop.mesh.rotation.z += prop.angVelZ * dt;

  const restY = prop.floorY + prop.restHalfH;
  if (prop.mesh.position.y <= restY) {
    prop.mesh.position.y = restY;
    if (Math.abs(prop.velY) > 0.85) {
      prop.velY = -prop.velY * 0.28;
      prop.velX *= 0.56;
      prop.velZ *= 0.56;
      prop.angVelX *= 0.48;
      prop.angVelZ *= 0.48;
    } else {
      prop.velY = 0;
      prop.velX *= 0.72;
      prop.velZ *= 0.72;
      prop.angVelX *= 0.55;
      prop.angVelZ *= 0.55;
      if (Math.hypot(prop.velX, prop.velZ) < 0.04 && Math.hypot(prop.angVelX, prop.angVelZ) < 0.12) {
        prop.settled = true;
      }
    }
  }
}
