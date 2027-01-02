import * as THREE from 'three';

export interface TasSiagaModelOptions {
  scale?: number;
  castShadow?: boolean;
  receiveShadow?: boolean;
  trackGeo?: <T extends THREE.BufferGeometry>(g: T) => T;
  trackMat?: <T extends THREE.Material>(m: T) => T;
  trackTex?: <T extends THREE.Texture>(t: T) => T;
}

function createEmergencyBadgeTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // High-visibility emergency red patch with bright yellow stitched border
  ctx.fillStyle = '#b91c1c';
  ctx.fillRect(0, 0, 256, 160);

  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 240, 144);

  // Inner subtle dark border for crisp separation
  ctx.strokeStyle = '#7f1d1d';
  ctx.lineWidth = 2;
  ctx.strokeRect(16, 16, 224, 128);

  // White circular safety emblem + red emergency cross on left
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(62, 80, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.fillStyle = '#dc2626';
  ctx.fillRect(54, 57, 16, 46);
  ctx.fillRect(39, 72, 46, 16);

  // Bold high-contrast Indonesian BNPB-style label
  ctx.fillStyle = '#fef08a';
  ctx.font = 'bold 28px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('TAS', 108, 60);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 27px system-ui, -apple-system, sans-serif';
  ctx.fillText('SIAGA', 108, 92);
  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 14px system-ui, -apple-system, sans-serif';
  ctx.fillText('BENCANA', 108, 120);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds a composite low-poly Indonesian BNPB-style "Tas Siaga Bencana" backpack:
 * - Large upright multi-compartment red Cordura backpack silhouette (beveled ExtrudeGeometry)
 * - High-visibility yellow reflective list/piping along the hood, front pockets, side pouches & straps
 * - Upper zippered front pocket + lower utility pouch + left & right cargo side pockets + water bottle + bottom emergency mat
 * - Bottom-center grounded at y = 0, front multi-pocket face oriented toward +Z
 */
export function createTasSiagaBackpack(options: TasSiagaModelOptions = {}): THREE.Group {
  const {
    scale = 1,
    castShadow = false,
    receiveShadow = true,
    trackGeo = <T extends THREE.BufferGeometry>(g: T) => g,
    trackMat = <T extends THREE.Material>(m: T) => m,
    trackTex = <T extends THREE.Texture>(t: T) => t,
  } = options;

  const root = new THREE.Group();
  root.name = 'tas_siaga_backpack';

  // PBR Material Palette (distinct roughness & metalness contrast)
  const corduraRedMat = trackMat(
    new THREE.MeshStandardMaterial({
      name: 'tas_siaga_red',
      color: 0xdc2626,
      roughness: 0.72,
      metalness: 0.04,
    }),
  );
  const deepCrimsonMat = trackMat(
    new THREE.MeshStandardMaterial({
      name: 'tas_siaga_crimson',
      color: 0x991b1b,
      roughness: 0.76,
      metalness: 0.04,
    }),
  );
  const yellowListMat = trackMat(
    new THREE.MeshStandardMaterial({
      name: 'tas_siaga_yellow_list',
      color: 0xfacc15,
      emissive: 0xca8a04,
      emissiveIntensity: 0.24,
      roughness: 0.34,
      metalness: 0.14,
    }),
  );
  const ballisticDarkMat = trackMat(
    new THREE.MeshStandardMaterial({
      name: 'tas_siaga_webbing',
      color: 0x1e293b,
      roughness: 0.84,
      metalness: 0.06,
    }),
  );
  const buckleMat = trackMat(
    new THREE.MeshStandardMaterial({
      name: 'tas_siaga_buckle',
      color: 0x0f172a,
      roughness: 0.36,
      metalness: 0.12,
    }),
  );
  const zipperMetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      name: 'tas_siaga_zipper',
      color: 0xcbd5e1,
      roughness: 0.24,
      metalness: 0.84,
    }),
  );
  const orangeMatRollMat = trackMat(
    new THREE.MeshStandardMaterial({
      name: 'tas_siaga_roll_mat',
      color: 0xf59e0b,
      roughness: 0.68,
      metalness: 0.04,
    }),
  );
  const bottleMat = trackMat(
    new THREE.MeshStandardMaterial({
      name: 'tas_siaga_bottle',
      color: 0x38bdf8,
      roughness: 0.18,
      metalness: 0.08,
      transparent: true,
      opacity: 0.86,
    }),
  );
  const bottleCapMat = trackMat(
    new THREE.MeshStandardMaterial({
      name: 'tas_siaga_bottle_cap',
      color: 0xf8fafc,
      roughness: 0.38,
      metalness: 0.05,
    }),
  );

  const badgeTex = createEmergencyBadgeTexture();
  if (badgeTex) trackTex(badgeTex);
  const badgePatchMat = trackMat(
    new THREE.MeshStandardMaterial({
      name: 'tas_siaga_badge_patch',
      color: 0xffffff,
      map: badgeTex ?? undefined,
      emissive: 0x7f1d1d,
      emissiveIntensity: 0.12,
      roughness: 0.48,
      metalness: 0.04,
    }),
  );

  const addPart = (
    name: string,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
    partCastShadow = castShadow,
  ) => {
    const mesh = new THREE.Mesh(trackGeo(geo), mat);
    mesh.name = name;
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    mesh.castShadow = partCastShadow;
    mesh.receiveShadow = receiveShadow;
    root.add(mesh);
    return mesh;
  };

  // 1. Reinforced Waterproof Bottom Base Shell (flush on y = 0)
  addPart(
    'tas_siaga_base_pad',
    new THREE.BoxGeometry(0.45, 0.055, 0.28),
    ballisticDarkMat,
    0,
    0.0275,
    0,
    0,
    0,
    0,
  );
  // Yellow bottom safety piping band
  addPart(
    'tas_siaga_base_yellow_list',
    new THREE.BoxGeometry(0.462, 0.018, 0.292),
    yellowListMat,
    0,
    0.064,
    0,
    0,
    0,
    0,
    false,
  );

  // 2. Main Upright Backpack Hull (beveled ExtrudeGeometry with slightly tapered dome silhouette)
  const bodyShape = new THREE.Shape();
  bodyShape.moveTo(-0.205, 0.06);
  bodyShape.lineTo(0.205, 0.06);
  bodyShape.lineTo(0.215, 0.36);
  bodyShape.quadraticCurveTo(0.205, 0.54, 0.125, 0.60);
  bodyShape.quadraticCurveTo(0, 0.645, -0.125, 0.60);
  bodyShape.quadraticCurveTo(-0.205, 0.54, -0.215, 0.36);
  bodyShape.closePath();

  const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
    depth: 0.21,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.022,
    bevelSegments: 2,
    curveSegments: 6,
  });
  bodyGeo.translate(0, 0, -0.105);
  addPart('tas_siaga_main_body', bodyGeo, corduraRedMat, 0, 0.01, -0.005);

  // Main compartment top drawstring gusset collar
  addPart(
    'tas_siaga_collar',
    new THREE.CylinderGeometry(0.145, 0.175, 0.07, 10),
    deepCrimsonMat,
    0,
    0.62,
    -0.01,
    0,
    0,
    0,
    false,
  );

  // 3. Top Storm Lid / Flap Hood with Yellow Reflective Trim & Dual Clip Straps
  const lidShape = new THREE.Shape();
  lidShape.moveTo(-0.20, 0);
  lidShape.lineTo(0.20, 0);
  lidShape.quadraticCurveTo(0.19, 0.085, 0.11, 0.11);
  lidShape.lineTo(-0.11, 0.11);
  lidShape.quadraticCurveTo(-0.19, 0.085, -0.20, 0);
  lidShape.closePath();
  const lidGeo = new THREE.ExtrudeGeometry(lidShape, {
    depth: 0.24,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.016,
    bevelSegments: 2,
    curveSegments: 5,
  });
  lidGeo.translate(0, 0, -0.10);
  addPart('tas_siaga_top_flap', lidGeo, deepCrimsonMat, 0, 0.59, 0.01, 0.12, 0, 0);

  // Yellow list trim across front lip & sides of top storm flap
  addPart(
    'tas_siaga_flap_yellow_list',
    new THREE.BoxGeometry(0.415, 0.022, 0.032),
    yellowListMat,
    0,
    0.582,
    0.155,
    0.12,
    0,
    0,
    false,
  );
  // Top flap zippered pocket track
  addPart(
    'tas_siaga_flap_zipper',
    new THREE.BoxGeometry(0.28, 0.012, 0.014),
    zipperMetalMat,
    0,
    0.655,
    0.128,
    0.25,
    0,
    0,
    false,
  );

  // Two vertical lid lock webbing straps + matte black buckles securing the storm flap
  for (const sx of [-0.11, 0.11]) {
    addPart(
      'tas_siaga_lid_strap',
      new THREE.BoxGeometry(0.034, 0.19, 0.016),
      ballisticDarkMat,
      sx,
      0.525,
      0.165,
      0.08,
      0,
      0,
      false,
    );
    addPart(
      'tas_siaga_lid_buckle',
      new THREE.BoxGeometry(0.044, 0.042, 0.024),
      buckleMat,
      sx,
      0.475,
      0.172,
      0,
      0,
      0,
      false,
    );
  }

  // 4. Upper Front Large Zippered Pocket (+Z) with Yellow List Framing & Badge
  addPart(
    'tas_siaga_front_upper_pocket',
    new THREE.BoxGeometry(0.34, 0.24, 0.078),
    deepCrimsonMat,
    0,
    0.39,
    0.155,
  );
  // Yellow list frame strips on upper pocket (top, bottom, left, right)
  addPart(
    'tas_siaga_front_yellow_top',
    new THREE.BoxGeometry(0.348, 0.022, 0.016),
    yellowListMat,
    0,
    0.502,
    0.192,
    0,
    0,
    0,
    false,
  );
  addPart(
    'tas_siaga_front_yellow_left',
    new THREE.BoxGeometry(0.02, 0.236, 0.016),
    yellowListMat,
    -0.164,
    0.39,
    0.192,
    0,
    0,
    0,
    false,
  );
  addPart(
    'tas_siaga_front_yellow_right',
    new THREE.BoxGeometry(0.02, 0.236, 0.016),
    yellowListMat,
    0.164,
    0.39,
    0.192,
    0,
    0,
    0,
    false,
  );
  // Metallic zipper track & dual pull tabs on upper pocket
  addPart(
    'tas_siaga_upper_zipper',
    new THREE.BoxGeometry(0.30, 0.014, 0.014),
    zipperMetalMat,
    0,
    0.475,
    0.194,
    0,
    0,
    0,
    false,
  );
  addPart(
    'tas_siaga_upper_zipper_pull',
    new THREE.BoxGeometry(0.02, 0.028, 0.014),
    zipperMetalMat,
    0.04,
    0.466,
    0.204,
    0,
    0,
    0,
    false,
  );

  // Authentic "TAS SIAGA BENCANA" embroidered patch with emergency cross on front pocket
  addPart(
    'tas_siaga_badge',
    new THREE.BoxGeometry(0.24, 0.145, 0.014),
    badgePatchMat,
    0,
    0.375,
    0.198,
    0,
    0,
    0,
    false,
  );

  // 5. Lower Front Utility Cargo Pocket (+Z) with Bold Yellow Safety Stripe
  addPart(
    'tas_siaga_front_lower_pocket',
    new THREE.BoxGeometry(0.36, 0.175, 0.095),
    corduraRedMat,
    0,
    0.17,
    0.165,
  );
  addPart(
    'tas_siaga_lower_yellow_list',
    new THREE.BoxGeometry(0.368, 0.036, 0.018),
    yellowListMat,
    0,
    0.145,
    0.211,
    0,
    0,
    0,
    false,
  );
  addPart(
    'tas_siaga_lower_zipper',
    new THREE.BoxGeometry(0.33, 0.014, 0.015),
    zipperMetalMat,
    0,
    0.232,
    0.212,
    0,
    0,
    0,
    false,
  );

  // 6. Left Side Multi-Pocket Pouch (-X): Bulky Gear Pouch + Yellow Vertical Trim + Mini Upper Pouch
  addPart(
    'tas_siaga_side_pouch_left_lower',
    new THREE.BoxGeometry(0.085, 0.25, 0.18),
    deepCrimsonMat,
    -0.252,
    0.22,
    0.01,
  );
  addPart(
    'tas_siaga_side_left_yellow_list',
    new THREE.BoxGeometry(0.016, 0.22, 0.026),
    yellowListMat,
    -0.292,
    0.22,
    0.045,
    0,
    0,
    0,
    false,
  );
  addPart(
    'tas_siaga_side_pouch_left_upper',
    new THREE.BoxGeometry(0.068, 0.13, 0.14),
    corduraRedMat,
    -0.244,
    0.44,
    0.0,
  );
  addPart(
    'tas_siaga_side_left_zipper',
    new THREE.BoxGeometry(0.014, 0.014, 0.14),
    zipperMetalMat,
    -0.278,
    0.48,
    0.0,
    0,
    0,
    0,
    false,
  );

  // 7. Right Side Cargo & Hydration Pocket (+X): Side Pouch + Yellow Rim + Drinking Water Bottle + Mini Pocket
  addPart(
    'tas_siaga_side_pouch_right',
    new THREE.BoxGeometry(0.085, 0.23, 0.18),
    deepCrimsonMat,
    0.252,
    0.21,
    0.01,
  );
  addPart(
    'tas_siaga_side_right_yellow_list',
    new THREE.BoxGeometry(0.016, 0.028, 0.184),
    yellowListMat,
    0.292,
    0.312,
    0.01,
    0,
    0,
    0,
    false,
  );
  addPart(
    'tas_siaga_side_right_small_pocket',
    new THREE.BoxGeometry(0.068, 0.12, 0.13),
    corduraRedMat,
    0.244,
    0.45,
    -0.02,
  );
  // Water bottle nested in right side pocket
  addPart(
    'tas_siaga_water_bottle',
    new THREE.CylinderGeometry(0.038, 0.04, 0.19, 10),
    bottleMat,
    0.268,
    0.355,
    0.045,
    0,
    0,
    -0.08,
    false,
  );
  addPart(
    'tas_siaga_water_bottle_cap',
    new THREE.CylinderGeometry(0.02, 0.022, 0.032, 8),
    bottleCapMat,
    0.276,
    0.462,
    0.045,
    0,
    0,
    -0.08,
    false,
  );

  // 8. Top Compression Mat / Emergency Poncho Roll & Compression Straps on Top/Bottom
  addPart(
    'tas_siaga_emergency_roll',
    new THREE.CylinderGeometry(0.056, 0.056, 0.34, 12),
    orangeMatRollMat,
    0,
    0.068,
    0.225,
    0,
    0,
    Math.PI / 2,
    false,
  );
  for (const cx of [-0.11, 0.11]) {
    addPart(
      'tas_siaga_roll_strap',
      new THREE.TorusGeometry(0.062, 0.011, 6, 12),
      ballisticDarkMat,
      cx,
      0.068,
      0.225,
      0,
      Math.PI / 2,
      0,
      false,
    );
  }

  // 9. Ergonomic Padded Back Panel, Curved Haul Handle & Contoured Shoulder Straps with Yellow Trim (-Z)
  addPart(
    'tas_siaga_back_pad_upper',
    new THREE.BoxGeometry(0.36, 0.22, 0.042),
    ballisticDarkMat,
    0,
    0.44,
    -0.132,
    0,
    0,
    0,
    false,
  );
  addPart(
    'tas_siaga_back_pad_lumbar',
    new THREE.BoxGeometry(0.38, 0.16, 0.048),
    ballisticDarkMat,
    0,
    0.19,
    -0.136,
    0,
    0,
    0,
    false,
  );

  // Curved top haul handle via CatmullRomCurve3 TubeGeometry
  const handleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.075, 0.65, -0.055),
    new THREE.Vector3(-0.05, 0.725, -0.07),
    new THREE.Vector3(0, 0.742, -0.075),
    new THREE.Vector3(0.05, 0.725, -0.07),
    new THREE.Vector3(0.075, 0.65, -0.055),
  ]);
  addPart(
    'tas_siaga_haul_handle',
    new THREE.TubeGeometry(handleCurve, 12, 0.016, 6, false),
    ballisticDarkMat,
    0,
    0,
    0,
    0,
    0,
    0,
    false,
  );

  // Dual ergonomic shoulder straps with bright yellow safety strips & chest sternum strap
  for (const sx of [-0.115, 0.115]) {
    addPart(
      'tas_siaga_shoulder_strap',
      new THREE.BoxGeometry(0.068, 0.44, 0.032),
      deepCrimsonMat,
      sx,
      0.38,
      -0.172,
      -0.06,
      0,
      0,
      false,
    );
    addPart(
      'tas_siaga_strap_yellow_list',
      new THREE.BoxGeometry(0.022, 0.34, 0.012),
      yellowListMat,
      sx,
      0.39,
      -0.188,
      -0.06,
      0,
      0,
      false,
    );
    addPart(
      'tas_siaga_strap_webbing',
      new THREE.BoxGeometry(0.042, 0.15, 0.022),
      ballisticDarkMat,
      sx,
      0.15,
      -0.165,
      0.14,
      0,
      0,
      false,
    );
  }
  addPart(
    'tas_siaga_chest_strap',
    new THREE.BoxGeometry(0.24, 0.028, 0.02),
    ballisticDarkMat,
    0,
    0.39,
    -0.188,
    0,
    0,
    0,
    false,
  );
  addPart(
    'tas_siaga_chest_buckle',
    new THREE.BoxGeometry(0.042, 0.036, 0.026),
    buckleMat,
    0,
    0.39,
    -0.192,
    0,
    0,
    0,
    false,
  );

  if (scale !== 1) {
    root.scale.setScalar(scale);
  }
  return root;
}
