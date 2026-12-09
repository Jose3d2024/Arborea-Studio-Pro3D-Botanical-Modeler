import * as THREE from 'three';
import { IvyLeafShape, PolygonLOD, VineFlowerType } from '../types/botany';
import { ensureStandardAttributes } from './foliageGenerator';
import { mergeSafe } from './cactusGenerator';
import { computeTwistFreeFrames } from './alienFloraGenerator';

export const VINE_LEAF_SHAPE_META: Record<IvyLeafShape, { label: string }> = {
  english_ivy_5lobe: { label: '1. Hiedra Inglesa 5 Lóbulos (Hedera helix)' },
  heart_cordate: { label: '2. Hoja Cordiforme / Corazón (Pothos / Tilo)' },
  grape_vine_lobed: { label: '3. Parra / Vid Dentada 5 Lóbulos (Vitis)' },
  morning_glory_ivy: { label: '4. Campanilla / Dondiego Trilobulada (Ipomoea)' },
  passionfruit_trilobe: { label: '5. Pasionaria Profunda 3 Lóbulos (Passiflora)' },
  jasmine_compound: { label: '6. Ramillo Compuesto 7 Folíolos (Jazmín / Glicinia)' },
  maple_palmate: { label: '7. Estrella Palmada 5 Puntas (Parra Virgen)' },
  monstera_fenestrated: { label: '8. Monstera Tropical Perforada / Hendida' },
  fern_pinna: { label: '9. Fronda Pinnada Compuesta (Helecho Trepador)' },
  lanceolate_willow: { label: '10. Hoja Lanceolada Esbelta (Madreselva)' },
  ginkgo_fan: { label: '11. Abanico Bilobulado Plisado (Ginkgo)' },
  none: { label: '12. Sin Hojas (Solo Tallos / Flores)' },
};

export const VINE_FLOWER_TYPE_META: Record<
  VineFlowerType,
  { label: string; defaultPetal: string; defaultCenter: string }
> = {
  none: {
    label: 'Sin Flores (Solo Hojas)',
    defaultPetal: '#c084fc',
    defaultCenter: '#fef08a',
  },
  wisteria_raceme: {
    label: '1. Racimo Péndulo de Glicinia (Wisteria)',
    defaultPetal: '#a855f7',
    defaultCenter: '#f5d0fe',
  },
  morning_glory_trumpet: {
    label: '2. Trompeta Estrellada (Campanilla / Ipomoea)',
    defaultPetal: '#4f46e5',
    defaultCenter: '#fef9c3',
  },
  climbing_rose_rosette: {
    label: '3. Rosa Trepadora Multicapa (Pétalos Acopados)',
    defaultPetal: '#e11d48',
    defaultCenter: '#fda4af',
  },
  passionflower_corona: {
    label: '4. Pasiflora Exótica (Corona de Filamentos)',
    defaultPetal: '#7c3aed',
    defaultCenter: '#fde047',
  },
  bougainvillea_bracts: {
    label: '5. Buganvilla (3 Brácteas Papiráceas + Centro)',
    defaultPetal: '#db2777',
    defaultCenter: '#fef08a',
  },
  jasmine_star_clusters: {
    label: '6. Jazmín Estrellado en Ramilletes',
    defaultPetal: '#f8fafc',
    defaultCenter: '#facc15',
  },
  clematis_star_bloom: {
    label: '7. Clemátide Estrellada de 6 Sépalos & Estambres',
    defaultPetal: '#9333ea',
    defaultCenter: '#fde047',
  },
  orchid_cascade: {
    label: '8. Cascada de Orquídeas con Labelo',
    defaultPetal: '#ec4899',
    defaultCenter: '#facc15',
  },
};

function wrapAngleDiff(a: number, b: number): number {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function angularLobe(theta: number, center: number, halfWidth: number, power = 1.4): number {
  const d = Math.abs(wrapAngleDiff(theta, center));
  if (d >= halfWidth) return 0;
  return Math.pow(Math.cos((d / halfWidth) * Math.PI * 0.5), power);
}

function applyVertexColorsByFn(
  geo: THREE.BufferGeometry,
  colorFn: (x: number, y: number, z: number, idx: number, nx: number, ny: number, nz: number) => THREE.Color
): THREE.BufferGeometry {
  const std = ensureStandardAttributes(geo);
  const pos = std.attributes.position;
  const norm = std.attributes.normal;
  const cols = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const c = colorFn(
      pos.getX(i),
      pos.getY(i),
      pos.getZ(i),
      i,
      norm ? norm.getX(i) : 0,
      norm ? norm.getY(i) : 1,
      norm ? norm.getZ(i) : 0
    );
    cols[i * 3] = THREE.MathUtils.clamp(c.r, 0, 1);
    cols[i * 3 + 1] = THREE.MathUtils.clamp(c.g, 0, 1);
    cols[i * 3 + 2] = THREE.MathUtils.clamp(c.b, 0, 1);
  }
  std.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  return std;
}

/**
 * Builds a subdivided, 3D cambered & cupped petal or leaflet blade from base (0,0,0) -> tip (0, ?, len).
 */
function buildSubdividedBlade(
  length: number,
  maxWidth: number,
  cupDepth: number,
  archDroop: number,
  baseHex: string | THREE.Color,
  tipHex: string | THREE.Color,
  segLen = 4,
  pointPower = 0.72,
  serrationAmp = 0.0
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segLen; i++) {
    const f = i / segLen;
    const z = f * length;
    const envelope =
      Math.sin(Math.pow(f, 0.72) * Math.PI) *
      (1.0 - f * 0.14 * (1 - pointPower));
    const teeth = serrationAmp > 0 && f > 0.1 && f < 0.92
      ? 1 + serrationAmp * ((i % 2 === 0 ? 1 : -0.65) * 0.5)
      : 1;
    const hw = Math.max(0.004, maxWidth * 0.5 * envelope * teeth);
    // Natural arch along blade + gentle downward tip curl
    const archY = Math.sin(f * Math.PI * 0.85) * length * 0.08 - f * f * archDroop;
    const edgeLift = cupDepth * (0.4 + 0.6 * Math.sin(f * Math.PI));

    // Left margin, Midrib crest, Right margin (3 verts per row)
    positions.push(-hw, archY + edgeLift, z);
    uvs.push(0, f);

    positions.push(0, archY, z);
    uvs.push(0.5, f);

    positions.push(hw, archY + edgeLift, z);
    uvs.push(1, f);
  }

  for (let i = 0; i < segLen; i++) {
    const r0 = i * 3;
    const r1 = (i + 1) * 3;
    // Left half facing +Y: (left0, mid0, mid1), (left0, mid1, left1)
    //Wait: (mid0 - left0) = +X, (mid1 - left0) = +X + Z -> (+X) x (+Z) = -Y!
    //So outward +Y winding uses (left0, left1, mid1), (left0, mid1, mid0)!
    indices.push(r0, r1, r1 + 1, r0, r1 + 1, r0 + 1);
    // Right half facing +Y: (mid0, mid1, right1), (mid0, right1, right0)
    indices.push(r0 + 1, r1 + 1, r1 + 2, r0 + 1, r1 + 2, r0 + 2);
  }

  const raw = new THREE.BufferGeometry();
  raw.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  raw.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  raw.setIndex(indices);
  raw.computeVertexNormals();

  const cBase = new THREE.Color(baseHex);
  const cMid = cBase.clone().lerp(new THREE.Color(tipHex), 0.45);
  const cTip = new THREE.Color(tipHex);
  const cDarkVein = cBase.clone().multiplyScalar(0.76);

  return applyVertexColorsByFn(raw, (x, _y, z) => {
    const f = THREE.MathUtils.clamp(z / Math.max(0.01, length), 0, 1);
    const edgeFrac = THREE.MathUtils.clamp(Math.abs(x) / Math.max(0.01, maxWidth * 0.45), 0, 1);
    const col = f < 0.5 ? cBase.clone().lerp(cMid, f * 2) : cMid.clone().lerp(cTip, (f - 0.5) * 2);
    if (edgeFrac < 0.15 && f < 0.72) {
      col.lerp(cDarkVein, 0.35 * (1 - f));
    } else if (edgeFrac > 0.65) {
      col.lerp(cTip, 0.25);
    }
    return col;
  });
}

function evalPolarLeafContour(
  shape:
    | 'english_ivy_5lobe'
    | 'heart_cordate'
    | 'grape_vine_lobed'
    | 'morning_glory_ivy'
    | 'passionfruit_trilobe'
    | 'monstera_fenestrated',
  theta: number
): number {
  if (shape === 'english_ivy_5lobe') {
    const a =
      0.16 +
      0.46 * angularLobe(theta, 0, 0.62, 1.35) +
      0.34 * (angularLobe(theta, 1.12, 0.55, 1.4) + angularLobe(theta, -1.12, 0.55, 1.4)) +
      0.21 * (angularLobe(theta, 2.22, 0.46, 1.45) + angularLobe(theta, -2.22, 0.46, 1.45));
    return Math.max(0.07, a - 0.08 * angularLobe(theta, Math.PI, 0.45, 1.5));
  }

  if (shape === 'heart_cordate') {
    const absT = Math.abs(theta);
    const heart = 0.46 - 0.12 * Math.sin(absT * 0.5) + 0.16 * angularLobe(theta, 0, 0.85, 1.2);
    const auricles = 0.12 * (angularLobe(theta, 2.15, 0.72, 1.2) + angularLobe(theta, -2.15, 0.72, 1.2));
    const notch = 0.36 * angularLobe(theta, Math.PI, 0.55, 1.2);
    return Math.max(0.06, heart + auricles - notch);
  }

  if (shape === 'grape_vine_lobed') {
    const teeth = 0.042 * Math.pow(Math.abs(Math.sin(theta * 14)), 1.3);
    const base =
      0.22 +
      0.38 * angularLobe(theta, 0, 0.54, 1.25) +
      0.32 * (angularLobe(theta, 1.02, 0.48, 1.3) + angularLobe(theta, -1.02, 0.48, 1.3)) +
      0.22 * (angularLobe(theta, 2.02, 0.45, 1.35) + angularLobe(theta, -2.02, 0.45, 1.35));
    const notch = 0.15 * angularLobe(theta, Math.PI, 0.52, 1.3);
    return Math.max(0.08, base + teeth - notch);
  }

  if (shape === 'morning_glory_ivy') {
    const hastate =
      0.22 +
      0.44 * angularLobe(theta, 0, 0.75, 1.2) +
      0.28 * (angularLobe(theta, 1.55, 0.58, 1.3) + angularLobe(theta, -1.55, 0.58, 1.3)) +
      0.16 * (angularLobe(theta, 2.38, 0.5, 1.4) + angularLobe(theta, -2.38, 0.5, 1.4));
    const notch = 0.14 * angularLobe(theta, Math.PI, 0.48, 1.3);
    return Math.max(0.07, hastate - notch);
  }

  if (shape === 'passionfruit_trilobe') {
    // Deeply divided 3-finger passionflower leaf with pronounced narrow sinuses
    const base =
      0.14 +
      0.5 * angularLobe(theta, 0, 0.48, 1.35) +
      0.4 * (angularLobe(theta, 1.18, 0.46, 1.35) + angularLobe(theta, -1.18, 0.46, 1.35)) +
      0.12 * angularLobe(theta, Math.PI, 1.1, 0.9);
    return Math.max(0.1, base);
  }

  // monstera_fenestrated: broad ovate tropical leaf carved with 3 deep narrow fenestration slits per side
  const absT = Math.abs(theta);
  let r =
    0.46 +
    0.13 * angularLobe(theta, 0, 1.2, 1.1) -
    0.26 * angularLobe(theta, Math.PI, 0.52, 1.3);
  const splitAngles = [0.58, 1.18, 1.78];
  for (const sa of splitAngles) {
    const d = Math.abs(absT - sa);
    if (d < 0.16) {
      const cut = Math.pow(Math.cos((d / 0.16) * Math.PI * 0.5), 1.2);
      r -= 0.28 * cut;
    }
  }
  return Math.max(0.13, r);
}

/**
 * Builds a genuine 3-ring polar sculpted 3D leaf blade centered around petiole anchor (0,0,0.34).
 */
function buildPolarSculptedLeaf(
  shape:
    | 'english_ivy_5lobe'
    | 'heart_cordate'
    | 'grape_vine_lobed'
    | 'morning_glory_ivy'
    | 'passionfruit_trilobe'
    | 'monstera_fenestrated'
    | 'ginkgo_fan',
  colBaseHex: string,
  colTipHex: string,
  lod: PolygonLOD,
  rand: () => number
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const cBase = new THREE.Color(colBaseHex);
  const cTip = new THREE.Color(colTipHex);
  const hueShift = (rand() - 0.5) * 0.05;
  cBase.offsetHSL(hueShift * 0.4, 0, hueShift * 0.5);
  cTip.offsetHSL(hueShift * 0.4, 0, hueShift * 0.5);
  const cVein = cBase.clone().multiplyScalar(0.72);

  if (shape === 'ginkgo_fan') {
    const segs = lod === 'low' ? 12 : 18;
    const positions: number[] = [0, 0.01, 0.14];
    const uvs: number[] = [0.5, 0];
    const indices: number[] = [];
    const maxAngle = Math.PI * 0.42;

    for (let ring = 1; ring <= 2; ring++) {
      const rFrac = ring === 1 ? 0.56 : 1.0;
      for (let j = 0; j <= segs; j++) {
        const u = j / segs;
        const theta = THREE.MathUtils.lerp(-maxAngle, maxAngle, u);
        const notch = 1 - 0.24 * Math.exp(-(theta * theta) / 0.018);
        const r = 0.82 * rFrac * notch;
        const x = r * Math.sin(theta);
        const z = 0.14 + r * Math.cos(theta);
        const pleat = Math.sin(theta * 14) * 0.022 * rFrac;
        const y = 0.01 + pleat + Math.abs(x) * 0.14 - rFrac * rFrac * 0.05;
        positions.push(x, y, z);
        uvs.push(u, rFrac);
      }
    }
    const stride = segs + 1;
    // Inner fan: theta goes negative -> positive (+X direction):
    // vec1 = mid_j - center (+Z), vec2 = mid_{j+1} - center (+X + Z) => vec1 x vec2 = +Y!
    for (let j = 0; j < segs; j++) {
      const m0 = 1 + j;
      const m1 = 1 + j + 1;
      const e0 = 1 + stride + j;
      const e1 = 1 + stride + j + 1;
      indices.push(0, m0, m1);
      indices.push(m0, e0, e1, m0, e1, m1);
    }
    const rawFan = new THREE.BufferGeometry();
    rawFan.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    rawFan.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    rawFan.setIndex(indices);
    rawFan.computeVertexNormals();
    parts.push(
      applyVertexColorsByFn(rawFan, (_x, _y, z) => {
        const t = THREE.MathUtils.clamp((z - 0.14) / 0.82, 0, 1);
        return cBase.clone().lerp(cTip, Math.pow(t, 0.85));
      })
    );

    const petiole = new THREE.CylinderGeometry(0.012, 0.018, 0.18, 4, 1);
    petiole.rotateX(Math.PI * 0.5);
    petiole.translate(0, 0.005, 0.09);
    parts.push(applyVertexColorsByFn(petiole, () => cVein));
    return mergeSafe(parts)!;
  }

  // Broad polar contoured 3D lamina anchored around zCenter = 0.34
  const zCenter = 0.34;
  const angSegs =
    shape === 'grape_vine_lobed' || shape === 'monstera_fenestrated'
      ? lod === 'low'
        ? 20
        : 28
      : lod === 'low'
      ? 14
      : 20;

  const positions: number[] = [0, 0.025, zCenter];
  const uvs: number[] = [0.5, 0.5];
  const indices: number[] = [];

  for (let ring = 1; ring <= 2; ring++) {
    const rFrac = ring === 1 ? 0.54 : 1.0;
    for (let j = 0; j < angSegs; j++) {
      const theta = (j / angSegs) * Math.PI * 2;
      const rMax = evalPolarLeafContour(shape, theta);
      const r = rMax * rFrac;
      const x = r * Math.sin(theta);
      const z = zCenter + r * Math.cos(theta);
      const cupY = Math.abs(x) * 0.18;
      const camber = Math.sin(rFrac * Math.PI * 0.75) * 0.04;
      const tipDroop = Math.max(0, z - zCenter) * Math.max(0, z - zCenter) * 0.18;
      const wave = Math.sin(theta * 5 + 0.4) * 0.018 * rFrac;
      const y = 0.025 + cupY + camber - tipDroop + wave;
      positions.push(x, y, z);
      uvs.push(0.5 + x * 0.8, 0.2 + z * 0.7);
    }
  }

  for (let j = 0; j < angSegs; j++) {
    const jNext = (j + 1) % angSegs;
    const m0 = 1 + j;
    const m1 = 1 + jNext;
    const e0 = 1 + angSegs + j;
    const e1 = 1 + angSegs + jNext;
    // Verify: m0 (theta=0 => +Z) to m1 (theta=+d => +X) -> (m0 - center) x (m1 - center) = +Z x +X = +Y!
    indices.push(0, m0, m1);
    indices.push(m0, e0, e1, m0, e1, m1);
  }

  const rawLeaf = new THREE.BufferGeometry();
  rawLeaf.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  rawLeaf.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  rawLeaf.setIndex(indices);
  rawLeaf.computeVertexNormals();

  parts.push(
    applyVertexColorsByFn(rawLeaf, (x, _y, z) => {
      const dist = Math.hypot(x, z - zCenter);
      const tDist = THREE.MathUtils.clamp(dist / 0.56, 0, 1);
      const fwd = THREE.MathUtils.clamp((z - 0.12) / 0.82, 0, 1);
      const col = cBase.clone().lerp(cTip, THREE.MathUtils.clamp(tDist * 0.55 + fwd * 0.45, 0, 1));
      if (tDist < 0.26) {
        col.lerp(cVein, 0.42 * (1 - tDist / 0.26));
      }
      return col;
    })
  );

  // Curved 3D petiole stalk + subtle raised midrib
  const petiole = new THREE.CylinderGeometry(0.012, 0.02, 0.36, 4, 1);
  petiole.rotateX(Math.PI * 0.5);
  petiole.translate(0, 0.015, 0.18);
  parts.push(applyVertexColorsByFn(petiole, () => cVein));

  const midrib = new THREE.CylinderGeometry(0.004, 0.012, 0.48, 3, 1);
  midrib.rotateX(Math.PI * 0.5);
  midrib.translate(0, 0.026, zCenter + 0.24);
  parts.push(applyVertexColorsByFn(midrib, () => cVein));

  return mergeSafe(parts)!;
}

/**
 * Generates high-detail 3D sculpted leaf geometry across 11 climbing vine & ivy species.
 * Oriented in local space with petiole attachment at (0,0,0) extending along +Z.
 */
export function buildSculptedVineLeaf(
  shapeKind: Exclude<IvyLeafShape, 'none'>,
  colBaseHex: string,
  colTipHex: string,
  lod: PolygonLOD,
  rand: () => number
): THREE.BufferGeometry {
  const cBase = new THREE.Color(colBaseHex);
  const cTip = new THREE.Color(colTipHex);
  const cStem = cBase.clone().multiplyScalar(0.7);
  const segL = lod === 'low' ? 3 : 4;

  if (shapeKind === 'lanceolate_willow') {
    const parts: THREE.BufferGeometry[] = [];
    const petiole = new THREE.CylinderGeometry(0.01, 0.016, 0.16, 4, 1);
    petiole.rotateX(Math.PI * 0.5);
    petiole.translate(0, 0.008, 0.08);
    parts.push(applyVertexColorsByFn(petiole, () => cStem));

    const blade = buildSubdividedBlade(0.95, 0.28, 0.05, 0.18, cBase, cTip, segL, 0.55);
    blade.translate(0, 0.012, 0.14);
    parts.push(blade);
    return mergeSafe(parts)!;
  }

  if (shapeKind === 'maple_palmate') {
    // 5 individually sculpted radiating palmate lobes (Virginia creeper / Ampelopsis)
    const parts: THREE.BufferGeometry[] = [];
    const petiole = new THREE.CylinderGeometry(0.012, 0.019, 0.3, 4, 1);
    petiole.rotateX(Math.PI * 0.5);
    petiole.translate(0, 0.01, 0.15);
    parts.push(applyVertexColorsByFn(petiole, () => cStem));

    const lobes = [
      { ang: 0, len: 0.68, w: 0.24 },
      { ang: 0.72, len: 0.56, w: 0.21 },
      { ang: -0.72, len: 0.56, w: 0.21 },
      { ang: 1.48, len: 0.42, w: 0.16 },
      { ang: -1.48, len: 0.42, w: 0.16 },
    ];
    for (const lb of lobes) {
      const b = buildSubdividedBlade(lb.len, lb.w, 0.04, 0.12, cBase, cTip, segL, 0.55, 0.22);
      b.rotateY(lb.ang);
      b.rotateX(-0.08);
      b.translate(0, 0.018, 0.28);
      parts.push(b);
    }
    return mergeSafe(parts)!;
  }

  if (shapeKind === 'jasmine_compound') {
    // Compound 7-leaflet pinnate climbing sprig (Jasminum / Wisteria / Clematis foliage)
    const parts: THREE.BufferGeometry[] = [];
    const rachis = new THREE.CylinderGeometry(0.008, 0.015, 0.92, 4, 1);
    rachis.rotateX(Math.PI * 0.5);
    rachis.translate(0, 0.01, 0.46);
    parts.push(applyVertexColorsByFn(rachis, () => cStem));

    // 3 paired lateral leaflets + 1 larger terminal leaflet
    const pairs = [
      { z: 0.25, len: 0.34, w: 0.15, tilt: 1.05 },
      { z: 0.5, len: 0.38, w: 0.17, tilt: 0.96 },
      { z: 0.74, len: 0.32, w: 0.14, tilt: 0.84 },
    ];
    for (const pr of pairs) {
      for (const side of [-1, 1]) {
        const leaflet = buildSubdividedBlade(pr.len, pr.w, 0.025, 0.06, cBase, cTip, 3, 0.65);
        leaflet.rotateY(side * pr.tilt);
        leaflet.rotateZ(side * 0.12);
        leaflet.translate(side * 0.015, 0.014, pr.z);
        parts.push(leaflet);
      }
    }
    const terminal = buildSubdividedBlade(0.42, 0.18, 0.03, 0.09, cBase, cTip, 3, 0.6);
    terminal.translate(0, 0.014, 0.88);
    parts.push(terminal);
    return mergeSafe(parts)!;
  }

  if (shapeKind === 'fern_pinna') {
    const parts: THREE.BufferGeometry[] = [];
    const rachis = new THREE.CylinderGeometry(0.01, 0.02, 1.04, 4, 1);
    rachis.rotateX(Math.PI * 0.5);
    rachis.translate(0, 0.008, 0.52);
    parts.push(applyVertexColorsByFn(rachis, () => cStem));

    const pairCount = lod === 'low' ? 5 : 7;
    for (let p = 0; p < pairCount; p++) {
      const f = p / (pairCount - 1);
      const zPos = 0.16 + f * 0.78;
      const len = 0.34 * (1 - f * 0.52) * (0.78 + Math.sin(f * Math.PI) * 0.3);
      for (const side of [-1, 1]) {
        const pinna = buildSubdividedBlade(len, len * 0.36, 0.02, 0.05, cBase, cTip, 3, 0.68);
        pinna.rotateY(side * 1.24);
        pinna.rotateZ(side * 0.15);
        pinna.translate(side * 0.012, 0.01, zPos);
        parts.push(pinna);
      }
    }
    return mergeSafe(parts)!;
  }

  return buildPolarSculptedLeaf(shapeKind, colBaseHex, colTipHex, lod, rand);
}

/**
 * Generates genuinely sculpted 3D multi-part flowers across 8 climbing vine blossom types.
 * Zero single triangles/cones; each type features distinct petals, calyx, corona/stamens, and colors.
 */
export function buildSculptedVineFlower(
  flowerType: Exclude<VineFlowerType, 'none'>,
  colPetalHex: string,
  colCenterHex: string,
  colCalyxHex: string,
  lod: PolygonLOD,
  rand: () => number
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const cPetal = new THREE.Color(colPetalHex);
  const cPetalDark = cPetal.clone().multiplyScalar(0.74);
  const cPetalLight = cPetal.clone().lerp(new THREE.Color('#ffffff'), 0.25);
  const cCenter = new THREE.Color(colCenterHex);
  const cCalyx = new THREE.Color(colCalyxHex);

  const hueShift = (rand() - 0.5) * 0.035;
  cPetal.offsetHSL(hueShift, 0, hueShift * 0.3);

  const addCalyx = (yOffset: number, radius: number, downward = false) => {
    const sepBase = new THREE.CylinderGeometry(radius, radius * 0.55, radius * 1.2, 5, 1);
    if (downward) sepBase.rotateX(Math.PI);
    sepBase.translate(0, yOffset, 0);
    parts.push(applyVertexColorsByFn(sepBase, () => cCalyx));
  };

  if (flowerType === 'wisteria_raceme') {
    // Graceful drooping raceme (-Y) of papilionaceous pea-blossoms tapering to closed apical buds
    const racemeLen = 0.88;
    const rachis = new THREE.CylinderGeometry(0.012, 0.004, racemeLen, 4, 1);
    rachis.translate(0, -racemeLen * 0.5, 0);
    parts.push(applyVertexColorsByFn(rachis, () => cCalyx));

    const tiers = lod === 'low' ? 7 : 10;
    for (let t = 0; t < tiers; t++) {
      const f = t / (tiers - 1);
      const y = -0.06 - f * (racemeLen - 0.14);
      const ang = t * 2.39996;
      const sc = 1.05 - f * 0.62;
      const radOut = 0.045 * sc;
      const fx = Math.cos(ang) * radOut;
      const fz = Math.sin(ang) * radOut;

      if (f > 0.78) {
        // Tight rounded lower bud
        const bud = new THREE.IcosahedronGeometry(0.038 * sc, 0);
        bud.scale(0.85, 1.35, 0.85);
        bud.translate(fx, y, fz);
        parts.push(applyVertexColorsByFn(bud, () => cPetalDark));
      } else {
        // Tiny green calyx + pedicel
        const cal = new THREE.CylinderGeometry(0.012 * sc, 0.006 * sc, 0.035 * sc, 4, 1);
        cal.rotateZ(Math.PI * 0.45);
        cal.rotateY(-ang);
        cal.translate(fx * 0.55, y, fz * 0.55);
        parts.push(applyVertexColorsByFn(cal, () => cCalyx));

        // Broad upturned banner petal + 2 lower folded keel/wing petals
        const banner = buildSubdividedBlade(
          0.11 * sc,
          0.1 * sc,
          0.025 * sc,
          0.02,
          cPetalLight,
          cPetal,
          2,
          0.8
        );
        banner.rotateX(-0.72);
        banner.rotateY(-ang + Math.PI * 0.5);
        banner.translate(fx, y + 0.01 * sc, fz);
        parts.push(banner);

        const keel = buildSubdividedBlade(
          0.095 * sc,
          0.065 * sc,
          0.032 * sc,
          0.04,
          cCenter,
          cPetalDark,
          2,
          0.7
        );
        keel.rotateX(0.48);
        keel.rotateY(-ang + Math.PI * 0.5);
        keel.translate(fx, y - 0.015 * sc, fz);
        parts.push(keel);
      }
    }
    return mergeSafe(parts)!;
  }

  if (flowerType === 'morning_glory_trumpet') {
    // 5-pointed flared funnel trumpet oriented outward along +Y
    const ped = new THREE.CylinderGeometry(0.008, 0.006, 0.14, 4, 1);
    ped.translate(0, 0.05, 0);
    parts.push(applyVertexColorsByFn(ped, () => cCalyx));
    addCalyx(0.11, 0.028);

    const rings = 5;
    const radSegs = lod === 'low' ? 10 : 15;
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const trumpetH = 0.28;

    for (let i = 0; i <= rings; i++) {
      const f = i / rings;
      const y = 0.11 + f * trumpetH;
      const baseR = 0.02 + Math.pow(f, 1.55) * 0.19;
      for (let j = 0; j <= radSegs; j++) {
        const u = j / radSegs;
        const a = u * Math.PI * 2;
        const starPleat = 1 + 0.12 * f * Math.cos(a * 5);
        const r = baseR * starPleat;
        positions.push(Math.cos(a) * r, y - (f > 0.85 ? 0.018 : 0), Math.sin(a) * r);
        uvs.push(u, f);
      }
    }
    const stride = radSegs + 1;
    for (let i = 0; i < rings; i++) {
      for (let j = 0; j < radSegs; j++) {
        const a = i * stride + j;
        const b = (i + 1) * stride + j;
        const c = (i + 1) * stride + j + 1;
        const d = i * stride + j + 1;
        indices.push(a, d, b, b, d, c);
      }
    }
    const trumpetRaw = new THREE.BufferGeometry();
    trumpetRaw.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    trumpetRaw.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    trumpetRaw.setIndex(indices);
    trumpetRaw.computeVertexNormals();
    parts.push(
      applyVertexColorsByFn(trumpetRaw, (x, y, z) => {
        const f = THREE.MathUtils.clamp((y - 0.11) / trumpetH, 0, 1);
        const ang = Math.atan2(z, x);
        const starRay = Math.pow(Math.max(0, Math.cos(ang * 5)), 2) * (1 - f * 0.4);
        return cCenter.clone().lerp(cPetal, THREE.MathUtils.clamp(f * 1.15 - starRay * 0.32, 0, 1));
      })
    );
    return mergeSafe(parts)!;
  }

  if (flowerType === 'climbing_rose_rosette') {
    // 3 layered concentric whorls of cupped rose petals
    addCalyx(0.05, 0.032);
    const whorls = [
      { count: 4, len: 0.12, w: 0.11, tilt: 0.42, rad: 0.015, y: 0.075, cA: cCenter, cB: cPetalDark },
      { count: 5, len: 0.16, w: 0.15, tilt: 0.78, tilt2: 0.05, rad: 0.028, y: 0.07, cA: cPetalDark, cB: cPetal },
      { count: lod === 'low' ? 5 : 6, len: 0.21, w: 0.19, tilt: 1.12, rad: 0.042, y: 0.062, cA: cPetal, cB: cPetalLight },
    ];
    for (let wIdx = 0; wIdx < whorls.length; wIdx++) {
      const w = whorls[wIdx];
      for (let p = 0; p < w.count; p++) {
        const ang = (p / w.count) * Math.PI * 2 + wIdx * 0.55;
        const petal = buildSubdividedBlade(
          w.len,
          w.w,
          0.035,
          0.03 * (wIdx + 1),
          w.cA,
          w.cB,
          3,
          0.95
        );
        // Upright base pointing up (+Y) then tilted outward around horizontal ring
        petal.rotateX(-Math.PI * 0.5 + w.tilt);
        petal.rotateY(ang);
        petal.translate(Math.sin(ang) * w.rad, w.y, Math.cos(ang) * w.rad);
        parts.push(petal);
      }
    }
    const core = new THREE.IcosahedronGeometry(0.034, 0);
    core.translate(0, 0.095, 0);
    parts.push(applyVertexColorsByFn(core, () => cCenter));
    return mergeSafe(parts)!;
  }

  if (flowerType === 'passionflower_corona') {
    // 10 radiating tepals + 18 corona filaments + raised central anther/stigma column
    addCalyx(0.04, 0.035);
    const tepalCount = 10;
    for (let t = 0; t < tepalCount; t++) {
      const ang = (t / tepalCount) * Math.PI * 2;
      const isSepal = t % 2 === 0;
      const tp = buildSubdividedBlade(
        0.24,
        isSepal ? 0.07 : 0.085,
        0.015,
        0.05,
        isSepal ? cPetalLight : cPetal,
        cPetalDark,
        3,
        0.72
      );
      tp.rotateY(ang);
      tp.rotateX(-0.08);
      tp.translate(0, 0.06, 0);
      parts.push(tp);
    }
    const filCount = lod === 'low' ? 14 : 20;
    for (let f = 0; f < filCount; f++) {
      const ang = (f / filCount) * Math.PI * 2;
      const fil = new THREE.CylinderGeometry(0.002, 0.005, 0.16, 3, 1);
      fil.rotateZ(-Math.PI * 0.44);
      fil.rotateY(ang);
      fil.translate(Math.cos(ang) * 0.085, 0.085, Math.sin(ang) * 0.085);
      parts.push(
        applyVertexColorsByFn(fil, (x, _y, z) =>
          Math.hypot(x, z) > 0.11 ? cPetalLight : cCenter
        )
      );
    }
    const col = new THREE.CylinderGeometry(0.012, 0.016, 0.11, 5, 1);
    col.translate(0, 0.115, 0);
    parts.push(applyVertexColorsByFn(col, () => cCalyx));
    for (let s = 0; s < 3; s++) {
      const a = (s / 3) * Math.PI * 2;
      const arm = new THREE.CylinderGeometry(0.008, 0.004, 0.075, 4, 1);
      arm.rotateZ(-0.95);
      arm.rotateY(a);
      arm.translate(Math.cos(a) * 0.03, 0.175, Math.sin(a) * 0.03);
      parts.push(applyVertexColorsByFn(arm, () => cCenter));
    }
    return mergeSafe(parts)!;
  }

  if (flowerType === 'bougainvillea_bracts') {
    // 3 vivid papery ruffled heart bracts cradling 3 cream tubular blossoms
    addCalyx(0.03, 0.02);
    for (let b = 0; b < 3; b++) {
      const ang = (b / 3) * Math.PI * 2;
      const bract = buildSubdividedBlade(0.24, 0.19, 0.032, 0.02, cPetalDark, cPetal, 3, 0.82);
      bract.rotateX(-0.62);
      bract.rotateY(ang);
      bract.translate(Math.sin(ang) * 0.02, 0.055, Math.cos(ang) * 0.02);
      parts.push(bract);

      const tube = new THREE.CylinderGeometry(0.014, 0.008, 0.1, 4, 1);
      tube.rotateZ(0.22);
      tube.rotateY(ang + 0.5);
      tube.translate(Math.cos(ang + 0.5) * 0.018, 0.11, Math.sin(ang + 0.5) * 0.018);
      parts.push(applyVertexColorsByFn(tube, () => cCenter));
    }
    return mergeSafe(parts)!;
  }

  if (flowerType === 'clematis_star_bloom') {
    // 6 wide pointed ribbed velvety tepals + 14 golden stamen crown
    addCalyx(0.04, 0.026);
    for (let p = 0; p < 6; p++) {
      const ang = (p / 6) * Math.PI * 2;
      const tepal = buildSubdividedBlade(0.28, 0.13, 0.022, 0.045, cCenter, cPetal, 3, 0.62);
      tepal.rotateY(ang);
      tepal.rotateX(-0.12);
      tepal.translate(0, 0.06, 0);
      parts.push(tepal);
    }
    const bossCount = lod === 'low' ? 8 : 12;
    for (let s = 0; s < bossCount; s++) {
      const a = (s / bossCount) * Math.PI * 2;
      const stam = new THREE.CylinderGeometry(0.004, 0.0025, 0.085, 3, 1);
      stam.rotateZ(-0.55);
      stam.rotateY(a);
      stam.translate(Math.cos(a) * 0.025, 0.095, Math.sin(a) * 0.025);
      parts.push(applyVertexColorsByFn(stam, () => cCenter));
    }
    const eye = new THREE.IcosahedronGeometry(0.028, 0);
    eye.translate(0, 0.08, 0);
    parts.push(applyVertexColorsByFn(eye, () => cCenter));
    return mergeSafe(parts)!;
  }

  if (flowerType === 'orchid_cascade') {
    // Graceful drooping spray (-Y) of 3 sculpted orchids with prominent contrasting labellum lip
    const sprayLen = 0.62;
    const stem = new THREE.CylinderGeometry(0.009, 0.005, sprayLen, 4, 1);
    stem.translate(0, -sprayLen * 0.5, 0);
    parts.push(applyVertexColorsByFn(stem, () => cCalyx));

    for (let k = 0; k < 3; k++) {
      const y = -0.1 - k * 0.21;
      const yaw = (k - 1) * 0.95;
      const sc = 1.0 - k * 0.14;
      const ox = Math.sin(yaw) * 0.045;
      const oz = Math.cos(yaw) * 0.045;

      // 3 outer sepals + 2 wider lateral butterfly petals
      const angles = [0, 2.09, -2.09, 1.05, -1.05];
      for (let i = 0; i < angles.length; i++) {
        const isWing = i >= 3;
        const pGeo = buildSubdividedBlade(
          (isWing ? 0.14 : 0.15) * sc,
          (isWing ? 0.11 : 0.062) * sc,
          0.018 * sc,
          0.02,
          cPetalLight,
          cPetal,
          2,
          isWing ? 0.85 : 0.62
        );
        pGeo.rotateZ(angles[i]);
        pGeo.rotateX(-Math.PI * 0.45);
        pGeo.rotateY(yaw);
        pGeo.translate(ox, y, oz);
        parts.push(pGeo);
      }
      // Prominent cupped 3-lobed labellum lip
      const lip = buildSubdividedBlade(0.11 * sc, 0.1 * sc, 0.04 * sc, 0.04, cCenter, cPetalDark, 2, 0.9);
      lip.rotateX(0.32);
      lip.rotateY(yaw);
      lip.translate(ox, y - 0.025 * sc, oz + 0.02 * sc);
      parts.push(lip);
    }
    return mergeSafe(parts)!;
  }

  // jasmine_star_clusters: delicate trifoliate spray of 3 tubular 5-petal star flowers
  addCalyx(0.04, 0.018);
  const buds = [
    { dx: 0, dy: 0.14, dz: 0, rotZ: 0 },
    { dx: -0.09, dy: 0.11, dz: 0.05, rotZ: 0.35 },
    { dx: 0.09, dy: 0.11, dz: -0.04, rotZ: -0.35 },
  ];
  for (const b of buds) {
    const tube = new THREE.CylinderGeometry(0.01, 0.006, 0.1, 4, 1);
    tube.rotateZ(b.rotZ * 0.5);
    tube.translate(b.dx * 0.6, b.dy - 0.05, b.dz * 0.6);
    parts.push(applyVertexColorsByFn(tube, () => cCalyx));

    for (let p = 0; p < 5; p++) {
      const ang = (p / 5) * Math.PI * 2 + b.rotZ;
      const pet = buildSubdividedBlade(0.12, 0.048, 0.012, 0.015, cCenter, cPetal, 2, 0.68);
      pet.rotateY(ang);
      pet.rotateZ(b.rotZ * 0.5);
      pet.translate(b.dx, b.dy, b.dz);
      parts.push(pet);
    }
    const eye = new THREE.IcosahedronGeometry(0.018, 0);
    eye.translate(b.dx, b.dy + 0.012, b.dz);
    parts.push(applyVertexColorsByFn(eye, () => cCenter));
  }
  return mergeSafe(parts)!;
}

export interface OrganicVineTubeOptions {
  rStart: number;
  rEnd: number;
  tubularSegs: number;
  radialSegs: number;
  deformation: number;
  colBaseHex: string;
  colSecondaryHex: string;
  secondaryBlend?: number;
  rand: () => number;
  flareEnd?: boolean;
  ribbonScaleX?: number;
  ribbonScaleY?: number;
  phase?: number;
}

/**
 * Sweeps an organically deformed, fluted, knotted, and mottled wood/moss tube
 * along a 3D spline with proper outward-facing triangle winding.
 */
export function buildOrganicDeformedVineTube(
  pts: THREE.Vector3[],
  opts: OrganicVineTubeOptions
): THREE.BufferGeometry {
  const {
    rStart,
    rEnd,
    tubularSegs,
    radialSegs,
    deformation,
    colBaseHex,
    colSecondaryHex,
    secondaryBlend = 0.35,
    rand,
    flareEnd = false,
    ribbonScaleX = 1.0,
    ribbonScaleY = 1.0,
    phase = rand() * 12,
  } = opts;

  const cleanPts: THREE.Vector3[] = [pts[0].clone()];
  for (let i = 1; i < pts.length; i++) {
    if (pts[i].distanceToSquared(cleanPts[cleanPts.length - 1]) > 1e-5) {
      cleanPts.push(pts[i].clone());
    }
  }
  if (cleanPts.length < 2) {
    cleanPts.push(pts[0].clone().add(new THREE.Vector3(0, 0.05, 0)));
  }

  // Organic 3D meander/kink perturbation on interior spline points (keeps anchors exact, capped for thick trunks)
  if (deformation > 0.02 && cleanPts.length >= 3) {
    const wobbleScale = Math.min(0.14, Math.max(rStart, 0.02) * 0.42 * deformation);
    for (let i = 1; i < cleanPts.length - 1; i++) {
      const f = i / (cleanPts.length - 1);
      const env = Math.sin(f * Math.PI);
      cleanPts[i].x += Math.sin(f * 13.5 + phase) * wobbleScale * env;
      cleanPts[i].z += Math.cos(f * 11.2 + phase * 1.3) * wobbleScale * env;
      cleanPts[i].y += Math.sin(f * 7.8 + phase * 0.7) * wobbleScale * 0.25 * env;
    }
  }

  const curve = new THREE.CatmullRomCurve3(cleanPts);
  const segs = Math.max(4, tubularSegs);
  const radSegs = Math.max(4, radialSegs);
  const frames = computeTwistFreeFrames(curve, segs);

  const cBase = new THREE.Color(colBaseHex);
  const cCrevice = cBase.clone().multiplyScalar(0.55);
  const cMoss = new THREE.Color(colSecondaryHex);
  const cHighlight = cBase.clone().lerp(new THREE.Color('#d6c2a3'), 0.28);

  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const tmpCol = new THREE.Color();

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const center = curve.getPointAt(t);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    let rNom = THREE.MathUtils.lerp(rStart, rEnd, Math.pow(t, 0.85));

    // Organic woody knots/swellings along tube (fading out near tip so apex never bulges)
    const tipFade = 1.0 - THREE.MathUtils.smoothstep(t, 0.75, 1.0);
    const burlWave = Math.pow(Math.abs(Math.sin(t * 14.0 + phase)), 4) * 0.22 * deformation * tipFade;
    rNom *= 1 + burlWave;

    // Basal soil root flare at the bottom base (t < 0.18), NEVER at the top tip!
    if (flareEnd && t < 0.18) {
      const flareF = (0.18 - t) / 0.18;
      rNom *= 1 + flareF * flareF * 0.42;
    }

    // Smoothly round and close the terminal tip (i === segs) along the curve tangent
    if (i === segs) {
      rNom *= 0.12;
    } else if (i === segs - 1) {
      rNom *= 0.65;
    } else if (i === segs - 2) {
      rNom *= 0.88;
    }

    for (let j = 0; j <= radSegs; j++) {
      const u = j / radSegs;
      const a = u * Math.PI * 2;
      // Multi-frequency longitudinal bark ribs & basal root fluting
      const twistA = a + t * (2.4 + deformation * 1.8);
      const fluteWave =
        (Math.sin(twistA * 3 + phase) * 0.15 +
          Math.cos(twistA * 5 - t * 6.0) * 0.08) *
          tipFade +
        (flareEnd && t < 0.16 ? Math.cos(a * 4 + phase) * 0.22 * ((0.16 - t) / 0.16) : 0);
      const rMod = Math.max(0.28, 1 + fluteWave * Math.max(0.2, deformation));
      const rLocal = rNom * rMod;

      const ca = Math.cos(a) * rLocal * ribbonScaleX;
      const sa = Math.sin(a) * rLocal * ribbonScaleY;
      const nx = N.x * Math.cos(a) + B.x * Math.sin(a);
      const ny = N.y * Math.cos(a) + B.y * Math.sin(a);
      const nz = N.z * Math.cos(a) + B.z * Math.sin(a);

      const vx = center.x + N.x * ca + B.x * sa;
      const vy = center.y + N.y * ca + B.y * sa;
      const vz = center.z + N.z * ca + B.z * sa;

      positions.push(vx, vy, vz);
      uvs.push(u * 2, t * 5);

      // Rich longitudinal wood grain, bark crevices & subtle secondary tone variation per vertex
      tmpCol.copy(cBase);
      if (fluteWave < -0.02) {
        tmpCol.lerp(cCrevice, THREE.MathUtils.clamp(-fluteWave * 2.8, 0, 0.72));
      } else if (fluteWave > 0.08) {
        tmpCol.lerp(cHighlight, THREE.MathUtils.clamp((fluteWave - 0.08) * 1.6, 0, 0.38));
      }
      // Fine longitudinal grain streaks aligned along spline ribs (never chunky world-space blobs)
      const grainNoise =
        Math.sin(twistA * 7.5 + t * 24.0 + phase) * 0.5 +
        Math.cos(t * 42.0 - a * 5.0 + phase * 1.7) * 0.5;
      const grainMask = THREE.MathUtils.clamp((grainNoise + 0.35) * 0.45, 0, 1);
      const ridgeBias = fluteWave > 0.0 ? 0.55 : 0.85;
      if (secondaryBlend > 0.01 && grainMask > 0.25) {
        tmpCol.lerp(
          cMoss,
          THREE.MathUtils.clamp(grainMask * ridgeBias * secondaryBlend, 0, 0.48)
        );
      }
      // Subtle ambient occlusion near soil collar
      if (vy < 0.28) {
        tmpCol.lerp(cCrevice, THREE.MathUtils.clamp((0.28 - vy) / 0.38, 0, 0.45));
      }
      void nx;
      void nz;

      colors.push(
        THREE.MathUtils.clamp(tmpCol.r, 0, 1),
        THREE.MathUtils.clamp(tmpCol.g, 0, 1),
        THREE.MathUtils.clamp(tmpCol.b, 0, 1)
      );
    }
  }

  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < radSegs; j++) {
      const a = i * (radSegs + 1) + j;
      const b = (i + 1) * (radSegs + 1) + j;
      const c = (i + 1) * (radSegs + 1) + (j + 1);
      const d = i * (radSegs + 1) + (j + 1);
      indices.push(a, d, b, b, d, c);
    }
  }

  // Close the apical tip into a smooth organic rounded botanical dome
  const tipTan = curve.getTangentAt(1.0).normalize();
  const tipApex = curve.getPointAt(1.0).clone().addScaledVector(tipTan, Math.max(0.008, rEnd * 0.25));
  const tipApexIdx = positions.length / 3;
  positions.push(tipApex.x, tipApex.y, tipApex.z);
  uvs.push(0.5, 1.0);
  colors.push(
    THREE.MathUtils.clamp(cBase.r, 0, 1),
    THREE.MathUtils.clamp(cBase.g, 0, 1),
    THREE.MathUtils.clamp(cBase.b, 0, 1)
  );
  const lastRingStart = segs * (radSegs + 1);
  for (let j = 0; j < radSegs; j++) {
    indices.push(lastRingStart + j, tipApexIdx, lastRingStart + j + 1);
  }

  // If not flared into the soil, also seal the base ring with a smooth rounded cap
  if (!flareEnd) {
    const baseTan = curve.getTangentAt(0).normalize();
    const baseApex = curve.getPointAt(0).clone().addScaledVector(baseTan, -Math.max(0.006, rStart * 0.18));
    const baseApexIdx = positions.length / 3;
    positions.push(baseApex.x, baseApex.y, baseApex.z);
    uvs.push(0.5, 0);
    colors.push(
      THREE.MathUtils.clamp(cBase.r * 0.75, 0, 1),
      THREE.MathUtils.clamp(cBase.g * 0.75, 0, 1),
      THREE.MathUtils.clamp(cBase.b * 0.75, 0, 1)
    );
    for (let j = 0; j < radSegs; j++) {
      indices.push(j + 1, baseApexIdx, j);
    }
  }

  const raw = new THREE.BufferGeometry();
  raw.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  raw.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  raw.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  raw.setIndex(indices);
  raw.computeVertexNormals();
  return ensureStandardAttributes(raw);
}
