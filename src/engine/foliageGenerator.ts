import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  FoliageType,
  SeasonMode,
  PolygonLOD,
  CustomBotanicalElement,
  CustomLeafDesign,
} from '../types/botany';
import { buildCustomElementFoliageCluster, DEFAULT_CUSTOM_ELEMENT } from './composedElementGenerator';
import { buildCustomLeafCluster } from './customLeafBuilder';

export interface FoliageGenOptions {
  foliageType: FoliageType;
  customElement?: CustomBotanicalElement;
  customLeaf?: CustomLeafDesign | null;
  scale: number;
  density: number;
  widthRatio: number;
  bend: number;
  petalOpenness?: number;
  colorMain: string;
  colorTip: string;
  colorFlower: string;
  season: SeasonMode;
  lod: PolygonLOD;
  needleLength: number;
  needleDensity: number;
  fascicleCount: number;
  needleSpreadAngle: number;
  pineConeDensity: number;
  isTravelersPalm?: boolean;
  isMountainCabbage?: boolean;
  isDatePalm?: boolean;
  isQueenPalm?: boolean;
  isCoralFanPalm?: boolean;
  rand: () => number;
}

export function safeToNonIndexed(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  if (geo.index) {
    geo.computeVertexNormals();
    const nonIdx = geo.toNonIndexed();
    geo.dispose();
    return nonIdx;
  }
  return geo;
}

export function ensureStandardAttributes(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const nonIdx = safeToNonIndexed(geo);
  const count = nonIdx.attributes.position.count;

  if (!nonIdx.attributes.normal) {
    nonIdx.computeVertexNormals();
  }
  if (!nonIdx.attributes.uv) {
    const uvs = new Float32Array(count * 2);
    const pos = nonIdx.attributes.position;
    for (let i = 0; i < count; i++) {
      uvs[i * 2] = pos.getX(i) + 0.5;
      uvs[i * 2 + 1] = Math.max(0, Math.min(1, pos.getY(i)));
    }
    nonIdx.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  }
  if (!nonIdx.attributes.color) {
    const cols = new Float32Array(count * 3).fill(1);
    nonIdx.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  }
  // Remove any extraneous attributes so mergeGeometries never fails
  Object.keys(nonIdx.attributes).forEach((attr) => {
    if (!['position', 'normal', 'uv', 'color'].includes(attr)) {
      nonIdx.deleteAttribute(attr);
    }
  });
  return nonIdx;
}

export function colorizeGeometryGradient(
  geo: THREE.BufferGeometry,
  colorBottomHex: string | THREE.Color,
  colorTopHex: string | THREE.Color,
  rand: () => number,
  jitter = 0.06
): void {
  const pos = geo.attributes.position;
  geo.computeBoundingBox();
  const minY = geo.boundingBox ? geo.boundingBox.min.y : 0;
  const maxY = geo.boundingBox ? geo.boundingBox.max.y : 1;
  const rangeY = Math.max(0.001, maxY - minY);

  const cBot = new THREE.Color(colorBottomHex);
  const cTop = new THREE.Color(colorTopHex);
  const tmp = new THREE.Color();
  const colors = new Float32Array(pos.count * 3);
  const patchShift = (rand() - 0.5) * jitter;

  for (let i = 0; i < pos.count; i++) {
    const t = THREE.MathUtils.clamp((pos.getY(i) - minY) / rangeY, 0, 1);
    tmp.copy(cBot).lerp(cTop, t);
    tmp.offsetHSL(patchShift * 0.3, 0, patchShift + (rand() - 0.5) * jitter * 0.5);
    colors[i * 3] = THREE.MathUtils.clamp(tmp.r, 0, 1);
    colors[i * 3 + 1] = THREE.MathUtils.clamp(tmp.g, 0, 1);
    colors[i * 3 + 2] = THREE.MathUtils.clamp(tmp.b, 0, 1);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

function resolveSeasonalColors(
  colorMain: string,
  colorTip: string,
  season: SeasonMode,
  isConifer: boolean,
  rand: () => number
): { c1: THREE.Color; c2: THREE.Color } {
  const c1 = new THREE.Color(colorMain);
  const c2 = new THREE.Color(colorTip);

  if (season === 'spring') {
    c1.offsetHSL(0.02, 0.08, 0.04);
    c2.offsetHSL(0.03, 0.12, 0.08);
  } else if (season === 'autumn') {
    if (isConifer) {
      c1.offsetHSL(-0.02, -0.08, -0.03);
      c2.offsetHSL(-0.03, -0.05, -0.02);
    } else {
      c1.set('#9a3412').lerp(new THREE.Color('#b91c1c'), rand() * 0.5);
      c2.set('#f59e0b').lerp(new THREE.Color('#fde047'), rand() * 0.7);
    }
  } else if (season === 'winter') {
    if (isConifer) {
      c2.lerp(new THREE.Color('#e2e8f0'), 0.65);
    } else {
      c1.set('#cbd5e1');
      c2.set('#f8fafc');
    }
  }
  return { c1, c2 };
}

/**
 * Creates a contoured 3D leaf blade with V-midrib fold, natural longitudinal arch,
 * and species-specific silhouette profile (lobed oak, palmate maple, ginkgo fan, cordate, ovate, lanceolate).
 */
function createContouredLeafBlade(
  shapeType: 'lobed' | 'palmate' | 'ovate' | 'lanceolate' | 'ginkgo' | 'heart',
  length: number,
  widthRatio: number,
  bend: number
): THREE.BufferGeometry {
  const width = length * widthRatio;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  if (shapeType === 'palmate') {
    // 5-pointed palmate Maple leaf star blade
    const lobeAngles = [-1.15, -0.58, 0, 0.58, 1.15];
    const lobeLengths = [0.55, 0.85, 1.0, 0.85, 0.55];
    // Center base hub (idx 0)
    positions.push(0, 0, 0);
    uvs.push(0.5, 0);

    for (let i = 0; i < lobeAngles.length; i++) {
      const ang = lobeAngles[i];
      const l = length * lobeLengths[i];
      const tipX = Math.sin(ang) * l;
      const tipY = Math.cos(ang) * l * 0.85 + length * 0.15;
      const tipZ = -bend * l * 0.35;

      const sinLX = Math.sin(ang - 0.24) * l * 0.48;
      const sinLY = Math.cos(ang - 0.24) * l * 0.42 + length * 0.12;
      const sinRX = Math.sin(ang + 0.24) * l * 0.48;
      const sinRY = Math.cos(ang + 0.24) * l * 0.42 + length * 0.12;

      const baseIdx = positions.length / 3;
      positions.push(
        sinLX, sinLY, Math.abs(sinLX) * 0.12,
        tipX, tipY, tipZ,
        sinRX, sinRY, Math.abs(sinRX) * 0.12
      );
      uvs.push(0.25, 0.5, 0.5, 1.0, 0.75, 0.5);
      indices.push(0, baseIdx, baseIdx + 1, 0, baseIdx + 1, baseIdx + 2);
    }
  } else if (shapeType === 'ginkgo') {
    // Fan-shaped bilobed Ginkgo leaf with central notch
    const fanSegs = 8;
    positions.push(0, 0, 0); // petiole base
    uvs.push(0.5, 0);
    for (let i = 0; i <= fanSegs; i++) {
      const t = i / fanSegs;
      const ang = (t - 0.5) * 1.65;
      const notch = 1.0 - Math.exp(-Math.pow((t - 0.5) * 8, 2)) * 0.28;
      const r = length * notch;
      const x = Math.sin(ang) * r * widthRatio * 1.25;
      const y = Math.cos(ang) * r;
      const z = Math.abs(t - 0.5) * width * 0.18 - bend * r * 0.25;
      positions.push(x, y, z);
      uvs.push(t, notch);
      if (i > 0) {
        indices.push(0, i, i + 1);
      }
    }
  } else {
    // Segmented midrib blade with species outline (lobed, ovate, lanceolate, heart)
    const rows = shapeType === 'lobed' ? 3 : 2;
    for (let r = 0; r <= rows; r++) {
      const v = r / rows;
      let halfW = 0;
      if (shapeType === 'lobed') {
        // Wavy Oak lobes
        const env = Math.sin(v * Math.PI);
        const wave = 0.72 + 0.28 * Math.sin(v * Math.PI * 5);
        halfW = (width * 0.5) * env * wave;
      } else if (shapeType === 'lanceolate') {
        halfW = (width * 0.38) * Math.sin(Math.pow(v, 0.75) * Math.PI);
      } else if (shapeType === 'heart') {
        halfW = (width * 0.58) * Math.sin(Math.pow(v, 0.55) * Math.PI);
      } else {
        // ovate
        halfW = (width * 0.5) * Math.sin(Math.pow(v, 0.8) * Math.PI);
      }

      const y = v * length;
      const archZ = -Math.pow(v, 1.7) * length * bend * 0.45;
      const foldZ = halfW * 0.22;

      // Left edge, Center midrib, Right edge
      positions.push(
        -halfW, y, archZ + foldZ,
        0, y, archZ,
        halfW, y, archZ + foldZ
      );
      uvs.push(0, v, 0.5, v, 1, v);

      if (r < rows) {
        const rowStart = r * 3;
        const nextRow = (r + 1) * 3;
        // Left half
        indices.push(rowStart, rowStart + 1, nextRow + 1);
        indices.push(rowStart, nextRow + 1, nextRow);
        // Right half
        indices.push(rowStart + 1, rowStart + 2, nextRow + 2);
        indices.push(rowStart + 1, nextRow + 2, nextRow + 1);
      }
    }
  }

  // Palmate / ginkgo: remap UVs to the exact leaf bounding box so the procedural
  // venation texture (midrib at u=0.5, base v=0 -> apex v=1) fits edge to edge.
  if (shapeType === 'palmate' || shapeType === 'ginkgo') {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (let i = 0; i < positions.length; i += 3) {
      minX = Math.min(minX, positions[i]);
      maxX = Math.max(maxX, positions[i]);
      minY = Math.min(minY, positions[i + 1]);
      maxY = Math.max(maxY, positions[i + 1]);
    }
    const spanX = Math.max(1e-6, maxX - minX);
    const spanY = Math.max(1e-6, maxY - minY);
    const cx = (minX + maxX) * 0.5;
    const halfSpan = Math.max(spanX * 0.5, 1e-6);
    for (let i = 0, j = 0; i < positions.length; i += 3, j += 2) {
      uvs[j] = 0.5 + (positions[i] - cx) / (halfSpan * 2);
      uvs[j + 1] = (positions[i + 1] - minY) / spanY;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return ensureStandardAttributes(geo);
}

let cachedProceduralLeafMaps: { map: THREE.CanvasTexture; normalMap: THREE.CanvasTexture } | null = null;

/**
 * Genera una textura procedural de hoja (nervio central, venas pinnadas y micro-poros)
 * mapeada de borde a borde [0..1] para aplicar sobre el material foliar sin costuras ni repeticiones.
 * El UV de las hojas usa u=0.5 en el nervio central y v=0 en la base -> v=1 en el ápice.
 */
export function getProceduralLeafVenationMaps(): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
} {
  if (cachedProceduralLeafMaps) return cachedProceduralLeafMaps;

  const size = 256;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = size;
  colCanvas.height = size;
  const ctx = colCanvas.getContext('2d')!;

  const normCanvas = document.createElement('canvas');
  normCanvas.width = size;
  normCanvas.height = size;
  const nCtx = normCanvas.getContext('2d')!;

  const imgCol = ctx.createImageData(size, size);
  const imgNorm = nCtx.createImageData(size, size);
  const hMap = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = 1.0 - y / (size - 1); // 0 en pecíolo (abajo) -> 1 en ápice (arriba)
    for (let x = 0; x < size; x++) {
      const u = x / (size - 1); // 0 borde izq -> 0.5 nervio central -> 1 borde der
      const distCenter = Math.abs(u - 0.5) * 2.0; // 0 en el centro -> 1 en el borde

      // 1. Nervio central (se afina hacia la punta)
      const midribWidth = 0.055 * (1.0 - v * 0.78);
      const midrib = Math.exp(-Math.pow(distCenter / Math.max(0.008, midribWidth), 2.0));

      // 2. Venas laterales arqueadas saliendo en ángulo de ~42° desde el nervio central
      const veinCoord = (v - distCenter * 0.42) * 14.0;
      const veinWave = Math.abs(Math.sin(veinCoord * Math.PI));
      const lateralVein = Math.pow(1.0 - veinWave, 6.0) * (1.0 - distCenter * 0.65) * (1.0 - v * 0.35);

      // 3. Micro-relieve celular suave
      const micro = Math.sin(u * 90.0) * Math.cos(v * 90.0) * 0.04;

      const height = Math.min(1.0, 0.48 + midrib * 0.42 + lateralVein * 0.28 + micro);
      const idx = y * size + x;
      hMap[idx] = height;

      // Color neutro luminoso (se multiplica por vertexColors verdes/otoñales de cada especie)
      // Nervios ligeramente más claros y cálidos
      const veinTint = Math.min(1.0, midrib * 0.65 + lateralVein * 0.45);
      const r = Math.round(228 + veinTint * 24);
      const g = Math.round(234 + veinTint * 20);
      const b = Math.round(212 + veinTint * 12);

      const p = idx * 4;
      imgCol.data[p] = r;
      imgCol.data[p + 1] = g;
      imgCol.data[p + 2] = b;
      imgCol.data[p + 3] = 255;
    }
  }

  // Calcular Normal Map desde hMap
  const strength = 2.4;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const l = hMap[y * size + Math.max(0, x - 1)];
      const r = hMap[y * size + Math.min(size - 1, x + 1)];
      const t = hMap[Math.max(0, y - 1) * size + x];
      const b = hMap[Math.min(size - 1, y + 1) * size + x];
      const dx = (r - l) * strength;
      const dy = (b - t) * strength;
      const inv = 1.0 / Math.hypot(dx, dy, 1.0);
      const p = (y * size + x) * 4;
      imgNorm.data[p] = Math.round(((-dx * inv) * 0.5 + 0.5) * 255);
      imgNorm.data[p + 1] = Math.round(((-dy * inv) * 0.5 + 0.5) * 255);
      imgNorm.data[p + 2] = Math.round(((1.0 * inv) * 0.5 + 0.5) * 255);
      imgNorm.data[p + 3] = 255;
    }
  }

  ctx.putImageData(imgCol, 0, 0);
  nCtx.putImageData(imgNorm, 0, 0);

  const map = new THREE.CanvasTexture(colCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.ClampToEdgeWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.needsUpdate = true;

  const normalMap = new THREE.CanvasTexture(normCanvas);
  normalMap.wrapS = THREE.ClampToEdgeWrapping;
  normalMap.wrapT = THREE.ClampToEdgeWrapping;
  normalMap.needsUpdate = true;

  cachedProceduralLeafMaps = { map, normalMap };
  return cachedProceduralLeafMaps;
}

/**
 * Ultra-lightweight 4-triangle arched scale/leaf blade for dense conifer clusters
 */
function createFastLeafDiamond(
  length: number,
  widthRatio: number,
  bend: number
): THREE.BufferGeometry {
  const hw = length * widthRatio * 0.5;
  const bendZ = -length * bend * 0.4;
  const foldZ = hw * 0.18;
  const positions = new Float32Array([
    0, 0, 0,
    -hw, length * 0.44, bendZ * 0.45 + foldZ,
    0, length * 0.48, bendZ * 0.5,
    hw, length * 0.44, bendZ * 0.45 + foldZ,
    0, length, bendZ,
  ]);
  const uvs = new Float32Array([
    0.5, 0,
    0, 0.46,
    0.5, 0.48,
    1, 0.46,
    0.5, 1,
  ]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex([0, 2, 1, 0, 3, 2, 1, 2, 4, 2, 3, 4]);
  geo.computeVertexNormals();
  return ensureStandardAttributes(geo);
}

/**
 * Single-triangle tapered needle spike (6x fewer triangles than ConeGeometry)
 */
function createLightweightNeedleSpike(halfW: number, len: number): THREE.BufferGeometry {
  const positions = new Float32Array([
    -halfW, 0, 0,
    halfW, 0, 0,
    0, len, len * 0.06,
  ]);
  const uvs = new Float32Array([0.2, 0, 0.8, 0, 0.5, 1]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex([0, 1, 2]);
  geo.computeVertexNormals();
  return ensureStandardAttributes(geo);
}

/**
 * Generates a 3D Pine Cone (Estróbilo) with layered woody scales
 */
function createPineConeMesh(scale: number, colorCone: string, rand: () => number): THREE.BufferGeometry {
  const coneH = scale * 0.15;
  const coneR = scale * 0.055;
  const geo = new THREE.ConeGeometry(coneR, coneH, 6, 3);
  geo.rotateX(Math.PI); // hang downward
  geo.translate(0, -coneH * 0.45, 0);
  const nonIdx = ensureStandardAttributes(geo);
  const cDark = new THREE.Color(colorCone || '#5c3418').multiplyScalar(0.65);
  const cLight = new THREE.Color(colorCone || '#854d0e');
  colorizeGeometryGradient(nonIdx, cDark, cLight, rand, 0.06);
  return nonIdx;
}

/**
 * Creates a botanical 3D Volumetric Conifer Bough Spray with authentic needle arrangement:
 * - needles_fascicle: Pine needle bundles (2-5 long needles per sheath) radiating 360° + apical candle tufts
 * - needles_pectinate: Wide feather-fronds with double comb rows + upper V-ranks (Silver Fir / Abeto)
 * - needles_radial: 360-degree bottlebrush spirals on main shoot + pendulous side branchlets (Spruce / Picea)
 * - needles_scale: Lush 3D billowing cushions of overlapping scale foliage (Giant Sequoia / Cypress)
 * - needles_rosette: Whorled star-rosettes on horizontal spur-shoot pads (Cedar / Larch)
 */
function createConiferShootCluster(opts: FoliageGenOptions): THREE.BufferGeometry {
  const {
    foliageType,
    scale,
    needleLength,
    needleDensity,
    fascicleCount,
    needleSpreadAngle,
    pineConeDensity,
    colorMain,
    colorTip,
    colorFlower,
    season,
    lod,
    rand,
  } = opts;

  const parts: THREE.BufferGeometry[] = [];
  const { c1, c2 } = resolveSeasonalColors(colorMain, colorTip, season, true, rand);

  const lodMult = lod === 'low' ? 0.55 : lod === 'medium' ? 0.85 : lod === 'high' ? 1.12 : 1.38;
  const shootLen = scale * 0.56;
  const spreadRad = THREE.MathUtils.degToRad(needleSpreadAngle || 42);

  // 3D volumetric sub-shoot directions: [yawZ, pitchX, rollY, lengthScale, forwardOffset]
  // Distributes branchlets to the left, right, upper, lower, and terminal apex so foliage wraps 360° around branches
  const subShoots: [number, number, number, number, number][] =
    lod === 'low'
      ? [
          [0, 0.12, 0, 1.0, 0],
          [-0.68, 0.25, -0.4, 0.82, 0.15],
          [0.68, -0.2, 0.4, 0.82, 0.15],
        ]
      : [
          [0, 0.08, 0, 1.05, 0.0], // Central leader shoot
          [-0.78, 0.18, -0.35, 0.86, 0.12], // Left lateral wing
          [0.78, 0.18, 0.35, 0.86, 0.12], // Right lateral wing
          [-0.42, -0.52, -0.8, 0.78, 0.28], // Upper-left plumed shoot
          [0.42, 0.55, 0.8, 0.78, 0.28], // Lower-right plumed shoot
        ];

  for (let sIdx = 0; sIdx < subShoots.length; sIdx++) {
    const [yawZ, pitchX, rollY, subScale, fwdOff] = subShoots[sIdx];
    const curShootLen = shootLen * subScale;
    const shootGroupParts: THREE.BufferGeometry[] = [];

    // Subtle internal woody twig core (warmer reddish-brown and clearly visible on pine shoots)
    const twigColorBase = foliageType === 'needles_fascicle' ? '#5c3820' : '#4a3525';
    const twigColorTip = foliageType === 'needles_fascicle' ? '#8c5832' : '#6b4c35';
    const twigGeo = new THREE.CylinderGeometry(
      scale * (foliageType === 'needles_fascicle' ? 0.0075 : 0.006),
      scale * (foliageType === 'needles_fascicle' ? 0.015 : 0.013),
      curShootLen * 0.90,
      4,
      1
    );
    twigGeo.translate(0, curShootLen * 0.45, 0);
    const twigNonIdx = ensureStandardAttributes(twigGeo);
    colorizeGeometryGradient(twigNonIdx, twigColorBase, twigColorTip, rand, 0.04);
    shootGroupParts.push(twigNonIdx);

    if (foliageType === 'needles_pectinate') {
      // ABETO (FIR): Dense feather-like double ranks
      const pairs = Math.max(5, Math.min(14, Math.round(needleDensity * 0.92 * lodMult)));
      for (let i = 0; i < pairs; i++) {
        const t = (i + 0.3) / pairs;
        const yPos = t * curShootLen;
        const profile = Math.sin(Math.pow(t, 0.65) * Math.PI * 0.9 + 0.12);
        const nLen = scale * 0.14 * needleLength * profile * subScale;
        const nWidth = scale * 0.016;

        for (const side of [-1, 1]) {
          const blade = new THREE.BufferGeometry();
          const verts = new Float32Array([
            0, 0, -nWidth * 0.5,
            0, 0, nWidth * 0.5,
            side * nLen * 0.6, nLen * 0.14, nWidth * 0.65,
            side * nLen * 0.6, nLen * 0.14, -nWidth * 0.65,
            side * nLen, nLen * 0.22, 0,
          ]);
          blade.setAttribute('position', new THREE.BufferAttribute(verts, 3));
          blade.setIndex([0, 1, 2, 0, 2, 3, 3, 2, 4]);
          const nonIdx = ensureStandardAttributes(blade);
          const m = new THREE.Matrix4().makeTranslation(0, yPos, 0);
          m.multiply(
            new THREE.Matrix4().makeRotationZ(
              side * (Math.PI * 0.5 - spreadRad * 0.65) + (rand() - 0.5) * 0.15
            )
          );
          m.multiply(new THREE.Matrix4().makeRotationX((i % 2 === 0 ? 0.18 : -0.14) + (rand() - 0.5) * 0.15));
          nonIdx.applyMatrix4(m);
          colorizeGeometryGradient(nonIdx, c1, c2, rand, 0.05);
          shootGroupParts.push(nonIdx);
        }
      }
    } else if (foliageType === 'needles_radial') {
      // PICEA (SPRUCE): Full 360-degree bottlebrush spiral around the shoot (1-tri slender spikes)
      const totalNeedles = Math.max(14, Math.min(28, Math.round(needleDensity * 1.9 * lodMult)));
      const golden = 2.39996323;
      for (let i = 0; i < totalNeedles; i++) {
        const t = i / totalNeedles;
        const yPos = (0.08 + t * 0.92) * curShootLen;
        const phi = i * golden;
        const nLen = scale * 0.12 * needleLength * (1.05 - t * 0.32) * subScale;
        const nonIdx = createLightweightNeedleSpike(scale * 0.008, nLen);
        const m = new THREE.Matrix4().makeTranslation(0, yPos, 0);
        m.multiply(new THREE.Matrix4().makeRotationY(phi));
        m.multiply(new THREE.Matrix4().makeRotationX(spreadRad * (0.95 - t * 0.25)));
        nonIdx.applyMatrix4(m);
        colorizeGeometryGradient(nonIdx, c1, c2, rand, 0.05);
        shootGroupParts.push(nonIdx);
      }
    } else if (foliageType === 'needles_scale') {
      // SECUOYA GIGANTE / CIPRÉS: Fine feathery 3D conifer scale-sprays (4-tri fast blades)
      const tuftCount = Math.max(6, Math.min(11, Math.round(needleDensity * 0.78 * lodMult)));
      const golden = 2.39996323;
      for (let i = 0; i < tuftCount; i++) {
        const t = (i + 0.2) / tuftCount;
        const yPos = t * curShootLen;
        const phi = i * golden + (rand() - 0.5) * 0.35;
        const fanSize = scale * 0.16 * needleLength * (1.08 - t * 0.26) * subScale;

        // Slender feathery conifer scale plume + cross-plane companion for crisp 3D volume
        const fanGeo = createFastLeafDiamond(fanSize, 0.25, 0.22);
        const m = new THREE.Matrix4().makeTranslation(
          Math.cos(phi) * scale * 0.035 * (1 - t * 0.4),
          yPos,
          Math.sin(phi) * scale * 0.035 * (1 - t * 0.4)
        );
        m.multiply(new THREE.Matrix4().makeRotationY(phi));
        m.multiply(new THREE.Matrix4().makeRotationX(0.46 + (i % 3) * 0.24 + (rand() - 0.5) * 0.16));
        m.multiply(new THREE.Matrix4().makeRotationZ((rand() - 0.5) * 0.35));
        fanGeo.applyMatrix4(m);
        colorizeGeometryGradient(fanGeo, c1, c2, rand, 0.06);
        shootGroupParts.push(fanGeo);

        const crossGeo = createFastLeafDiamond(fanSize * 0.88, 0.24, -0.18);
        const mc = m.clone();
        mc.multiply(new THREE.Matrix4().makeRotationY(Math.PI * 0.5));
        mc.multiply(new THREE.Matrix4().makeRotationX(0.28));
        crossGeo.applyMatrix4(mc);
        colorizeGeometryGradient(crossGeo, c1, c2, rand, 0.06);
        shootGroupParts.push(crossGeo);
      }
    } else if (foliageType === 'needles_rosette') {
      // CEDRO / ALERCE: Star-like rosette whorls on short shoots all around the bough
      const rosetteCount = Math.max(4, Math.min(10, Math.round(needleDensity * 0.68 * lodMult)));
      const needlesPerRosette = Math.max(5, Math.min(9, fascicleCount * 2 + 1));
      const golden = 2.39996323;
      for (let r = 0; r < rosetteCount; r++) {
        const t = (r + 0.25) / rosetteCount;
        const yPos = t * curShootLen;
        const rPhi = r * golden;
        for (let n = 0; n < needlesPerRosette; n++) {
          const nLen = scale * 0.13 * needleLength * (0.85 + rand() * 0.3) * subScale;
          const nonIdx = createLightweightNeedleSpike(scale * 0.0075, nLen);
          const m = new THREE.Matrix4().makeTranslation(
            Math.cos(rPhi) * scale * 0.04,
            yPos,
            Math.sin(rPhi) * scale * 0.04
          );
          m.multiply(new THREE.Matrix4().makeRotationY((n / needlesPerRosette) * Math.PI * 2 + rand() * 0.25));
          m.multiply(new THREE.Matrix4().makeRotationX(0.55 + rand() * 0.45));
          nonIdx.applyMatrix4(m);
          colorizeGeometryGradient(nonIdx, c1, c2, rand, 0.05);
          shootGroupParts.push(nonIdx);
        }
      }
    } else {
      // PINO (needles_fascicle): Authentic tufted pine needle bottle-brushes at shoot tips, leaving inner woody twig forks visible
      const bundleCount = Math.max(11, Math.min(18, Math.round(needleDensity * 1.25 * lodMult)));
      const perFascicle = Math.max(2, Math.min(4, fascicleCount || 3));
      const golden = 2.39996323;

      for (let b = 0; b < bundleCount; b++) {
        const u = (b + 0.15) / bundleCount;
        const t = 0.32 + u * 0.68; // Keep inner 32% of brown twig fork exposed like real pine shoots
        const yPos = t * curShootLen;
        const bundleYaw = b * golden + (rand() - 0.5) * 0.22;
        const baseTilt = spreadRad * (0.98 - u * 0.52);

        for (let f = 0; f < perFascicle; f++) {
          const nLen =
            scale *
            0.22 *
            needleLength *
            (0.76 + Math.sin(u * Math.PI * 0.85) * 0.34) *
            (0.9 + rand() * 0.22) *
            subScale;
          const nonIdx = createLightweightNeedleSpike(scale * 0.0058, nLen);

          const m = new THREE.Matrix4().makeTranslation(0, yPos, 0);
          m.multiply(new THREE.Matrix4().makeRotationY(bundleYaw + (f / perFascicle) * 0.65));
          m.multiply(
            new THREE.Matrix4().makeRotationX(
              baseTilt + (f - (perFascicle - 1) * 0.5) * 0.16 + (rand() - 0.5) * 0.12
            )
          );
          nonIdx.applyMatrix4(m);
          colorizeGeometryGradient(nonIdx, c1, c2, rand, 0.06);
          shootGroupParts.push(nonIdx);
        }
      }
    }

    const mergedShoot = mergeGeometries(shootGroupParts, false);
    shootGroupParts.forEach((g) => g.dispose());
    if (mergedShoot) {
      const mShoot = new THREE.Matrix4().makeTranslation(0, shootLen * fwdOff, 0);
      mShoot.multiply(new THREE.Matrix4().makeRotationY(rollY + (rand() - 0.5) * 0.15));
      mShoot.multiply(new THREE.Matrix4().makeRotationZ(yawZ + (rand() - 0.5) * 0.12));
      mShoot.multiply(new THREE.Matrix4().makeRotationX(pitchX + (rand() - 0.5) * 0.12));
      mergedShoot.applyMatrix4(mShoot);
      parts.push(mergedShoot);
    }
  }

  // Optional Pine Cone (Piña / Estróbilo) attached naturally to the bough
  if (pineConeDensity > 0.02 && rand() < pineConeDensity * 0.7) {
    const cone = createPineConeMesh(scale, colorFlower, rand);
    const mCone = new THREE.Matrix4().makeTranslation(
      (rand() - 0.5) * scale * 0.12,
      shootLen * 0.32,
      scale * 0.06
    );
    if (foliageType === 'needles_pectinate') {
      // Fir cones stand upright on upper branches
      mCone.multiply(new THREE.Matrix4().makeRotationX(Math.PI));
    }
    cone.applyMatrix4(mCone);
    parts.push(cone);
  }

  const finalGeo = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return finalGeo;
}

/**
 * Creates a botanical Broadleaf cluster with a woody twig and contoured 3D leaves
 */
function createBroadleafCluster(
  shapeType: 'lobed' | 'palmate' | 'ovate' | 'lanceolate' | 'ginkgo' | 'heart',
  opts: FoliageGenOptions
): THREE.BufferGeometry {
  const { scale, widthRatio, bend, colorMain, colorTip, season, lod, rand } = opts;
  const parts: THREE.BufferGeometry[] = [];
  const { c1, c2 } = resolveSeasonalColors(colorMain, colorTip, season, false, rand);

  const lodMult = lod === 'low' ? 0.50 : lod === 'medium' ? 0.88 : lod === 'high' ? 1.25 : 1.65;
  const leafCount = Math.max(8, Math.round((15 + rand() * 6) * lodMult));
  const golden = 2.39996323;

  const baseBlade = createContouredLeafBlade(
    shapeType,
    scale * 0.17,
    widthRatio || 0.65,
    bend || 0.25
  );

  // Central woody shoot twig connecting all leaves at (0,0,0) -> branch tip
  const shootLen = scale * 0.36;
  const twigGeo = new THREE.CylinderGeometry(
    Math.max(0.004, scale * 0.006),
    Math.max(0.007, scale * 0.012),
    shootLen,
    4,
    1
  );
  twigGeo.translate(0, shootLen * 0.45, 0);
  const twigNonIdx = ensureStandardAttributes(twigGeo);
  colorizeGeometryGradient(twigNonIdx, new THREE.Color(colorMain).multiplyScalar(0.55), c1, rand, 0.03);
  parts.push(twigNonIdx);

  for (let i = 0; i < leafCount; i++) {
    const t = i / leafCount;
    const leaf = baseBlade.clone();
    const sc = 0.78 + rand() * 0.42;
    leaf.scale(sc, sc, sc);

    const yaw = i * golden + (rand() - 0.5) * 0.3;
    const pitch = 0.42 + t * 0.78 + (rand() - 0.5) * 0.25;
    const roll = (rand() - 0.5) * 0.45;
    // Keep petiole attachment strictly INSIDE the central shoot twig (r <= scale * 0.008) so no leaf ever floats!
    const r = scale * 0.006 * (1 - t * 0.4);
    const stemY = t * shootLen * 0.85 + scale * 0.02;

    const m = new THREE.Matrix4().makeRotationY(yaw);
    m.multiply(new THREE.Matrix4().makeRotationX(pitch));
    m.multiply(new THREE.Matrix4().makeRotationZ(roll));
    m.setPosition(
      Math.cos(yaw) * r,
      stemY,
      Math.sin(yaw) * r
    );
    leaf.applyMatrix4(m);
    colorizeGeometryGradient(leaf, c1, c2, rand, 0.07);
    parts.push(leaf);
  }
  baseBlade.dispose();

  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged;
}

/**
 * Creates 3D 5-petal Blossoms + Leaves for Sakura, Magnolia, Jacaranda
 */
function createBlossomCluster(opts: FoliageGenOptions): THREE.BufferGeometry {
  const { scale, colorMain, colorTip, colorFlower, lod, rand } = opts;
  const openness = THREE.MathUtils.clamp(opts.petalOpenness ?? 0.68, 0, 1);
  const parts: THREE.BufferGeometry[] = [];
  const lodMult = lod === 'low' ? 0.45 : lod === 'medium' ? 0.85 : lod === 'high' ? 1.2 : 1.65;

  // Build reusable 5-petal 3D flower geometry (botanically proportioned blossoms)
  const petalBlade = createContouredLeafBlade('ovate', scale * (0.075 + openness * 0.025), 0.72, THREE.MathUtils.lerp(-0.12, 0.32, openness));
  const flowerCount = Math.max(6, Math.round(13 * lodMult));
  const golden = 2.39996323;

  const cBase = new THREE.Color(colorMain);
  const cPetalTip = new THREE.Color(colorTip);
  const cAccent = new THREE.Color(colorFlower || colorTip);
  const petalTiltX = THREE.MathUtils.lerp(0.18, 1.24, openness);

  for (let f = 0; f < flowerCount; f++) {
    const t = f / flowerCount;
    const fYaw = f * golden;
    const r = scale * (0.06 + Math.sqrt(t) * 0.24);
    const fx = Math.cos(fYaw) * r;
    const fy = (1 - t * 0.45) * scale * 0.28 + scale * 0.04;
    const fz = Math.sin(fYaw) * r;

    // Slender woody pedicel stem connecting (0,0,0) directly to (fx, fy, fz) so blossoms never float!
    const pedLen = Math.max(0.01, Math.hypot(fx, fy, fz));
    const pedGeo = new THREE.CylinderGeometry(scale * 0.005, scale * 0.009, pedLen, 3, 1);
    pedGeo.translate(0, pedLen * 0.5, 0);
    const pedDir = new THREE.Vector3(fx, fy, fz).normalize();
    const pedQ = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), pedDir);
    pedGeo.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(pedQ));
    const pedStd = ensureStandardAttributes(pedGeo);
    colorizeGeometryGradient(pedStd, '#4a3525', colorMain, rand, 0.02);
    parts.push(pedStd);

    const flowerOrient = new THREE.Matrix4().makeTranslation(fx, fy, fz);
    flowerOrient.multiply(new THREE.Matrix4().makeRotationY(rand() * Math.PI * 2));
    flowerOrient.multiply(new THREE.Matrix4().makeRotationX((rand() - 0.3) * 1.1));

    const petals = 5;
    for (let p = 0; p < petals; p++) {
      const pGeo = petalBlade.clone();
      const pm = flowerOrient.clone();
      pm.multiply(new THREE.Matrix4().makeRotationY((p / petals) * Math.PI * 2));
      pm.multiply(new THREE.Matrix4().makeRotationX(petalTiltX));
      pGeo.applyMatrix4(pm);
      colorizeGeometryGradient(pGeo, cBase, p % 2 === 0 ? cPetalTip : cAccent, rand, 0.05);
      parts.push(pGeo);
    }

    // Golden stamen heart (visible once bud starts opening)
    if (openness > 0.22) {
      const centerGeo = new THREE.OctahedronGeometry(scale * (0.013 + openness * 0.009), 0);
      const centerNonIdx = ensureStandardAttributes(centerGeo);
      centerNonIdx.applyMatrix4(flowerOrient);
      colorizeGeometryGradient(centerNonIdx, '#d97706', '#fef08a', rand, 0.02);
      parts.push(centerNonIdx);
    }
  }
  petalBlade.dispose();

  // Add subtle green/bronze young leaves beneath the blossoms
  const leafBlade = createContouredLeafBlade('ovate', scale * 0.13, 0.55, 0.25);
  const leafCount = Math.max(2, Math.round(4 * lodMult));
  for (let l = 0; l < leafCount; l++) {
    const lg = leafBlade.clone();
    const lm = new THREE.Matrix4().makeRotationY(l * 1.7 + rand());
    lm.multiply(new THREE.Matrix4().makeRotationX(1.0 + rand() * 0.4));
    lg.applyMatrix4(lm);
    colorizeGeometryGradient(lg, '#166534', '#4ade80', rand, 0.05);
    parts.push(lg);
  }
  leafBlade.dispose();

  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged;
}

/**
 * Creates Holly / Rowan leaves with clusters of glossy 3D berries
 */
function createBerryCluster(opts: FoliageGenOptions): THREE.BufferGeometry {
  const { scale, colorMain, colorTip, colorFlower, lod, rand } = opts;
  const parts: THREE.BufferGeometry[] = [];
  const leaves = createBroadleafCluster('lobed', opts);
  if (leaves) parts.push(leaves);

  const berryCount = lod === 'low' ? 4 : lod === 'medium' ? 7 : 11;
  const cBerry1 = new THREE.Color(colorFlower || '#dc2626').multiplyScalar(0.75);
  const cBerry2 = new THREE.Color(colorFlower || '#ef4444');
  const cMain = new THREE.Color(colorMain);
  const cTip = new THREE.Color(colorTip);
  void cMain;
  void cTip;

  for (let b = 0; b < berryCount; b++) {
    const berry = new THREE.IcosahedronGeometry(scale * 0.024, lod === 'ultra' ? 1 : 0);
    const nonIdx = ensureStandardAttributes(berry);
    const ang = (b / berryCount) * Math.PI * 2 + rand() * 0.5;
    // Keep berries clustered tight around the central stem (r <= scale * 0.07) so they never float!
    const r = scale * (0.025 + rand() * 0.055);
    const by = scale * (0.04 + rand() * 0.16);
    nonIdx.translate(Math.cos(ang) * r, by, Math.sin(ang) * r);
    colorizeGeometryGradient(nonIdx, cBerry1, cBerry2, rand, 0.04);
    parts.push(nonIdx);
  }

  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged;
}

/**
 * Creates Weeping Strands (Willow / Wisteria) with flexible hanging stem and alternating leaves
 */
function createWeepingStrands(opts: FoliageGenOptions): THREE.BufferGeometry {
  const { scale, colorMain, colorTip, season, lod, rand } = opts;
  const parts: THREE.BufferGeometry[] = [];
  const { c1, c2 } = resolveSeasonalColors(colorMain, colorTip, season, false, rand);

  const lodMult = lod === 'low' ? 0.5 : lod === 'medium' ? 0.85 : lod === 'high' ? 1.2 : 1.55;
  const strandCount = Math.max(3, Math.round(5 * lodMult));
  const baseLeaf = createContouredLeafBlade('lanceolate', scale * 0.13, 0.30, 0.2);

  for (let s = 0; s < strandCount; s++) {
    const strandLen = scale * (1.45 + rand() * 1.10);
    const ang = (s / strandCount) * Math.PI * 2 + rand() * 0.5;
    const rad = scale * (0.06 + rand() * 0.16);
    const bx = Math.cos(ang) * rad;
    const bz = Math.sin(ang) * rad;

    // Slender arching twiglet connecting (0,0,0) smoothly down into the weeping strand
    const bridgeLen = Math.hypot(bx, bz) + 0.02;
    const bridgeGeo = new THREE.CylinderGeometry(scale * 0.005, scale * 0.009, bridgeLen, 3, 1);
    bridgeGeo.rotateZ(Math.PI * 0.5 + 0.32);
    bridgeGeo.translate(bx * 0.5, -bridgeLen * 0.16, bz * 0.5);
    bridgeGeo.rotateY(-ang);
    const bridgeNonIdx = ensureStandardAttributes(bridgeGeo);
    colorizeGeometryGradient(bridgeNonIdx, c1, c1, rand, 0.02);
    parts.push(bridgeNonIdx);

    const dropY = -bridgeLen * 0.30;
    const stemGeo = new THREE.CylinderGeometry(scale * 0.004, scale * 0.008, strandLen, 4, 1);
    stemGeo.translate(bx, dropY - strandLen * 0.5, bz);
    const stemNonIdx = ensureStandardAttributes(stemGeo);
    colorizeGeometryGradient(stemNonIdx, c1, c2, rand, 0.03);
    parts.push(stemNonIdx);

    const leavesOnStrand = Math.max(8, Math.round(15 * lodMult));
    for (let i = 0; i < leavesOnStrand; i++) {
      const t = i / leavesOnStrand;
      const leaf = baseLeaf.clone();
      const sc = (1.0 - t * 0.35) * (0.85 + rand() * 0.3);
      leaf.scale(sc, sc, sc);

      const swayX = Math.sin(t * Math.PI * 2 + s) * scale * 0.025;
      const m = new THREE.Matrix4().makeTranslation(bx + swayX, -t * strandLen, bz + swayX * 0.5);
      m.multiply(new THREE.Matrix4().makeRotationY(i * 2.1 + rand() * 0.5));
      m.multiply(new THREE.Matrix4().makeRotationX(2.35 + (rand() - 0.5) * 0.3)); // point downward
      leaf.applyMatrix4(m);
      colorizeGeometryGradient(leaf, c1, c2, rand, 0.06);
      parts.push(leaf);
    }
  }
  baseLeaf.dispose();

  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged;
}

/**
 * Genera una corona de Cocotero / Palmera Pinnada fotorrealista estilo foto de referencia:
 * - 3 pisos de frondas formando una esfera abierta completa (ascendentes, arqueadas y colgantes).
 * - Foliolos largos y finos cayendo en cortina por gravedad desde el raquis.
 * - Transición cromática natural: verde lima en brotes -> verde bosque -> dorado tostado en hojas bajas.
 */
export function buildRealisticCoconutCrown(
  scale: number,
  colorMainHex: string,
  colorTipHex: string,
  rand: () => number,
  density = 4,
  widthRatio = 0.65,
  bend = 0.55
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const densityMult = THREE.MathUtils.clamp(density / 4, 0.35, 2.0);
  const widthMult = THREE.MathUtils.clamp(widthRatio / 0.65, 0.35, 1.85);
  const bendMult = THREE.MathUtils.clamp(bend / 0.55, 0.15, 1.85);

  const cYoung = new THREE.Color('#659b2e');                 // Brotes superiores verde fresco
  const cMid = new THREE.Color(colorMainHex || '#2f5e1e');   // Palmas medias verde intenso
  const cOldGold = new THREE.Color('#b88428');               // Palmas inferiores doradas por el sol
  const cTipTint = new THREE.Color(colorTipHex || '#84a938');
  const cRachis = new THREE.Color('#5c7026');                // Nervio central (raquis)

  const addQuad = (
    p0: THREE.Vector3,
    p1: THREE.Vector3,
    p2: THREE.Vector3,
    p3: THREE.Vector3,
    col0: THREE.Color,
    col1: THREE.Color
  ) => {
    const baseIdx = positions.length / 3;
    positions.push(
      p0.x, p0.y, p0.z,
      p1.x, p1.y, p1.z,
      p2.x, p2.y, p2.z,
      p3.x, p3.y, p3.z
    );
    uvs.push(0, 0, 1, 0, 1, 1, 0, 1);
    colors.push(
      col0.r, col0.g, col0.b,
      col0.r, col0.g, col0.b,
      col1.r, col1.g, col1.b,
      col1.r, col1.g, col1.b
    );
    indices.push(baseIdx, baseIdx + 1, baseIdx + 2, baseIdx, baseIdx + 2, baseIdx + 3);
  };

  // 3 pisos de frondas (total ~24 palmas formando esfera abierta)
  const tiers = [
    { count: 6, startPitch: 0.38, droop: 0.55, lenMult: 0.78, color: cYoung },   // Superior ascendente
    { count: 10, startPitch: 0.88, droop: 1.18, lenMult: 1.05, color: cMid },    // Medio arqueado amplio
    { count: 8, startPitch: 1.35, droop: 1.45, lenMult: 0.96, color: cOldGold }, // Inferior colgante dorado
  ];

  const goldenAngle = 2.39996323;
  let globalFrondIdx = 0;

  for (let tIdx = 0; tIdx < tiers.length; tIdx++) {
    const tier = tiers[tIdx];
    const tierCount = Math.max(2, Math.round(tier.count * densityMult));

    for (let f = 0; f < tierCount; f++) {
      const yaw = globalFrondIdx * goldenAngle + (rand() - 0.5) * 0.25;
      globalFrondIdx++;

      const frondLen = scale * 2.15 * tier.lenMult * (0.9 + rand() * 0.2);
      const pitch0 = tier.startPitch + (rand() - 0.5) * 0.14;
      const droopAmt = tier.droop * bendMult * (0.9 + rand() * 0.2);
      const rollTwist = (rand() - 0.5) * 0.38; // Ligera torsión lateral por el viento

      const dirXZ = new THREE.Vector3(Math.cos(yaw), 0, Math.sin(yaw));
      const sideXZ = new THREE.Vector3(-dirXZ.z, 0, dirXZ.x);

      // Muestrear el nervio central (raquis) en 12 tramos
      const rachisSegs = 12;
      const rachisPts: THREE.Vector3[] = [];
      const cursor = new THREE.Vector3(0, 0, 0);
      const segLen = frondLen / rachisSegs;

      for (let s = 0; s <= rachisSegs; s++) {
        rachisPts.push(cursor.clone());
        const u = s / rachisSegs;
        // Ángulo vertical: empieza subiendo/saliendo y cae progresivamente en arco parabólico
        const curPitch = pitch0 + Math.pow(u, 1.35) * droopAmt;
        const horizStep = Math.sin(curPitch) * segLen;
        const vertStep = Math.cos(curPitch) * segLen;

        cursor.addScaledVector(dirXZ, horizStep);
        cursor.y += vertStep;
      }

      // Dibujar el raquis con pecíolo basal grueso amarillo-dorado/oliva (como en la foto)
      const cPetioleGold = new THREE.Color('#c48e28');
      for (let s = 0; s < rachisSegs; s++) {
        const u = s / rachisSegs;
        const w0 = scale * 0.052 * Math.pow(1 - u * 0.88, 1.15);
        const w1 = scale * 0.052 * Math.pow(1 - ((s + 1) / rachisSegs) * 0.88, 1.15);
        const h0 = w0 * 0.55;
        const h1 = w1 * 0.55;
        const pA = rachisPts[s];
        const pB = rachisPts[s + 1];
        const segC0 = u < 0.25 ? cPetioleGold : cRachis;
        const segC1 = u < 0.20 ? cPetioleGold.clone().lerp(cRachis, 0.5) : tier.color;

        // Cara superior del pecíolo/raquis
        addQuad(
          pA.clone().addScaledVector(sideXZ, -w0),
          pA.clone().addScaledVector(sideXZ, w0),
          pB.clone().addScaledVector(sideXZ, w1),
          pB.clone().addScaledVector(sideXZ, -w1),
          segC0,
          segC1
        );
        // Quilla inferior en V para dar volumen 3D al pecíolo desde abajo
        if (s < 5) {
          addQuad(
            pA.clone().addScaledVector(sideXZ, -w0),
            pA.clone().add(new THREE.Vector3(0, -h0, 0)),
            pB.clone().add(new THREE.Vector3(0, -h1, 0)),
            pB.clone().addScaledVector(sideXZ, -w1),
            segC0.clone().multiplyScalar(0.82),
            segC1.clone().multiplyScalar(0.82)
          );
          addQuad(
            pA.clone().add(new THREE.Vector3(0, -h0, 0)),
            pA.clone().addScaledVector(sideXZ, w0),
            pB.clone().addScaledVector(sideXZ, w1),
            pB.clone().add(new THREE.Vector3(0, -h1, 0)),
            segC0.clone().multiplyScalar(0.82),
            segC1.clone().multiplyScalar(0.82)
          );
        }
      }

      // Generar foliolos largos y colgantes a ambos lados (desde u = 0.14 hasta 0.98)
      const leafletPairs = 22;
      for (let p = 0; p < leafletPairs; p++) {
        const u = 0.14 + (p / (leafletPairs - 1)) * 0.84;
        const fIdx = Math.min(rachisSegs - 1, Math.floor(u * rachisSegs));
        const localT = u * rachisSegs - fIdx;
        const rootPt = rachisPts[fIdx].clone().lerp(rachisPts[fIdx + 1], localT);
        const frondForward = new THREE.Vector3()
          .subVectors(rachisPts[fIdx + 1], rachisPts[fIdx])
          .normalize();

        // Perfil envolvente de la palma: estrecha en la base, ancha en el centro, afilada en la punta
        const env = Math.sin(Math.pow((u - 0.10) / 0.90, 0.78) * Math.PI);
        const leafletLen = frondLen * 0.29 * Math.max(0.18, env);
        const leafletW = scale * 0.034 * widthMult * (0.65 + 0.35 * env);

        for (const side of [-1, 1]) {
          // Dirección del foliolo: sale hacia afuera + adelante y CUELGA hacia abajo por gravedad
          const sideVec = sideXZ
            .clone()
            .multiplyScalar(side * (0.78 - u * 0.25))
            .addScaledVector(frondForward, 0.48 + u * 0.35);
          sideVec.y -= 0.42 + env * 0.35 + side * rollTwist * 0.25;
          sideVec.normalize();

          const midPt = rootPt
            .clone()
            .addScaledVector(sideVec, leafletLen * 0.52)
            .add(new THREE.Vector3(0, -leafletLen * 0.14, 0));

          const tipPt = rootPt
            .clone()
            .addScaledVector(sideVec, leafletLen)
            .add(new THREE.Vector3(0, -leafletLen * 0.46, 0)); // Caída en cortina de la punta

          const leafBaseCol = tier.color.clone().lerp(cMid, 0.25);
          const leafTipCol =
            tIdx === 2
              ? cOldGold.clone().lerp(new THREE.Color('#d4a438'), 0.45) // Puntas doradas tostadas
              : tier.color.clone().lerp(cTipTint, 0.35);

          // Tramo 1 del foliolo (raíz -> centro)
          addQuad(
            rootPt.clone().addScaledVector(frondForward, -leafletW * 0.5),
            rootPt.clone().addScaledVector(frondForward, leafletW * 0.5),
            midPt.clone().addScaledVector(frondForward, leafletW * 0.35),
            midPt.clone().addScaledVector(frondForward, -leafletW * 0.35),
            leafBaseCol,
            leafBaseCol.clone().lerp(leafTipCol, 0.5)
          );

          // Tramo 2 del foliolo (centro -> punta fina colgante)
          addQuad(
            midPt.clone().addScaledVector(frondForward, -leafletW * 0.35),
            midPt.clone().addScaledVector(frondForward, leafletW * 0.35),
            tipPt.clone().addScaledVector(frondForward, leafletW * 0.06),
            tipPt.clone().addScaledVector(frondForward, -leafletW * 0.06),
            leafBaseCol.clone().lerp(leafTipCol, 0.5),
            leafTipCol
          );
        }
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return ensureStandardAttributes(geo);
}

/**
 * Corona densa y plumosa de Palmera Datilera (Phoenix dactylifera / canariensis):
 * - 4 pisos (~40 frondas) en esfera abierta densa, más rígidas y arqueadas que el cocotero.
 * - Foliolos en "V" hacia afuera/arriba a lo largo del raquis (no cortina lacia vertical).
 */
function buildDatePalmCrown(
  scale: number,
  colorMainHex: string,
  colorTipHex: string,
  rand: () => number,
  density = 4,
  widthRatio = 0.65,
  bend = 0.45
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const densityMult = THREE.MathUtils.clamp(density / 4, 0.35, 2.0);
  const widthMult = THREE.MathUtils.clamp(widthRatio / 0.65, 0.35, 1.85);
  const bendMult = THREE.MathUtils.clamp(bend / 0.45, 0.15, 1.85);

  const cYoung = new THREE.Color('#6a9928');
  const cMid = new THREE.Color(colorMainHex || '#3a661b');
  const cLower = new THREE.Color('#8c7a32');
  const cTipTint = new THREE.Color(colorTipHex || '#84cc16');
  const cRachis = new THREE.Color('#6b7a2a');

  const addQuad = (
    p0: THREE.Vector3,
    p1: THREE.Vector3,
    p2: THREE.Vector3,
    p3: THREE.Vector3,
    col0: THREE.Color,
    col1: THREE.Color
  ) => {
    const baseIdx = positions.length / 3;
    positions.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z, p3.x, p3.y, p3.z);
    uvs.push(0, 0, 1, 0, 1, 1, 0, 1);
    colors.push(
      col0.r, col0.g, col0.b,
      col0.r, col0.g, col0.b,
      col1.r, col1.g, col1.b,
      col1.r, col1.g, col1.b
    );
    indices.push(baseIdx, baseIdx + 1, baseIdx + 2, baseIdx, baseIdx + 2, baseIdx + 3);
  };

  const tiers = [
    { count: 8, startPitch: 0.24, droop: 0.42, lenMult: 0.80, color: cYoung },
    { count: 12, startPitch: 0.62, droop: 0.78, lenMult: 1.02, color: cMid },
    { count: 12, startPitch: 1.02, droop: 0.98, lenMult: 1.04, color: cMid },
    { count: 8, startPitch: 1.38, droop: 1.15, lenMult: 0.92, color: cLower },
  ];

  const goldenAngle = 2.39996323;
  let globalIdx = 0;

  for (let tIdx = 0; tIdx < tiers.length; tIdx++) {
    const tier = tiers[tIdx];
    const tierCount = Math.max(2, Math.round(tier.count * densityMult));
    for (let f = 0; f < tierCount; f++) {
      const yaw = globalIdx * goldenAngle + (rand() - 0.5) * 0.18;
      globalIdx++;

      const frondLen = scale * 1.95 * tier.lenMult * (0.92 + rand() * 0.16);
      const pitch0 = tier.startPitch + (rand() - 0.5) * 0.12;
      const droopAmt = tier.droop * bendMult * (0.9 + rand() * 0.2);

      const dirXZ = new THREE.Vector3(Math.cos(yaw), 0, Math.sin(yaw));
      const sideXZ = new THREE.Vector3(-dirXZ.z, 0, dirXZ.x);

      const rachisSegs = 10;
      const rachisPts: THREE.Vector3[] = [];
      const cursor = new THREE.Vector3(0, 0, 0);
      const segLen = frondLen / rachisSegs;

      for (let s = 0; s <= rachisSegs; s++) {
        rachisPts.push(cursor.clone());
        const u = s / rachisSegs;
        const curPitch = pitch0 + Math.pow(u, 1.25) * droopAmt;
        cursor.addScaledVector(dirXZ, Math.sin(curPitch) * segLen);
        cursor.y += Math.cos(curPitch) * segLen;
      }

      for (let s = 0; s < rachisSegs; s++) {
        const u = s / rachisSegs;
        const w0 = scale * 0.036 * (1 - u * 0.85);
        const w1 = scale * 0.036 * (1 - ((s + 1) / rachisSegs) * 0.85);
        addQuad(
          rachisPts[s].clone().addScaledVector(sideXZ, -w0),
          rachisPts[s].clone().addScaledVector(sideXZ, w0),
          rachisPts[s + 1].clone().addScaledVector(sideXZ, w1),
          rachisPts[s + 1].clone().addScaledVector(sideXZ, -w1),
          cRachis,
          tier.color
        );
      }

      // Foliolos en V más rígidos y plumosos
      const leafletPairs = 24;
      for (let p = 0; p < leafletPairs; p++) {
        const u = 0.12 + (p / (leafletPairs - 1)) * 0.86;
        const fIdx = Math.min(rachisSegs - 1, Math.floor(u * rachisSegs));
        const localT = u * rachisSegs - fIdx;
        const rootPt = rachisPts[fIdx].clone().lerp(rachisPts[fIdx + 1], localT);
        const frondForward = new THREE.Vector3()
          .subVectors(rachisPts[fIdx + 1], rachisPts[fIdx])
          .normalize();

        const env = Math.sin(Math.pow((u - 0.08) / 0.92, 0.72) * Math.PI);
        const leafletLen = frondLen * 0.24 * Math.max(0.22, env);
        const leafletW = scale * 0.024 * widthMult * (0.65 + 0.35 * env);

        for (const side of [-1, 1]) {
          // En Phoenix salen en doble ángulo en "V" hacia arriba y afuera
          const vLift = p % 2 === 0 ? 0.38 : 0.14;
          const sideVec = sideXZ
            .clone()
            .multiplyScalar(side * (0.82 - u * 0.22))
            .addScaledVector(frondForward, 0.55 + u * 0.25);
          sideVec.y += vLift - u * 0.25;
          sideVec.normalize();

          const midPt = rootPt.clone().addScaledVector(sideVec, leafletLen * 0.54);
          const tipPt = rootPt
            .clone()
            .addScaledVector(sideVec, leafletLen)
            .add(new THREE.Vector3(0, -leafletLen * 0.14, 0));

          const leafTipCol = tier.color.clone().lerp(cTipTint, 0.28);
          addQuad(
            rootPt.clone().addScaledVector(frondForward, -leafletW * 0.5),
            rootPt.clone().addScaledVector(frondForward, leafletW * 0.5),
            midPt.clone().addScaledVector(frondForward, leafletW * 0.36),
            midPt.clone().addScaledVector(frondForward, -leafletW * 0.36),
            tier.color,
            tier.color.clone().lerp(leafTipCol, 0.5)
          );
          addQuad(
            midPt.clone().addScaledVector(frondForward, -leafletW * 0.36),
            midPt.clone().addScaledVector(frondForward, leafletW * 0.36),
            tipPt.clone().addScaledVector(frondForward, leafletW * 0.05),
            tipPt.clone().addScaledVector(frondForward, -leafletW * 0.05),
            tier.color.clone().lerp(leafTipCol, 0.5),
            leafTipCol
          );
        }
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return ensureStandardAttributes(geo);
}

/**
 * Corona abierta y estilizada de Palmera Reina (Syagrus romanzoffiana):
 * - 12–14 frondas largas arqueadas en estrella con foliolos largos y 3 frondas inferiores secas colgando junto al tronco.
 */
function buildQueenPalmCrown(
  scale: number,
  colorMainHex: string,
  colorTipHex: string,
  rand: () => number,
  density = 4,
  widthRatio = 0.65,
  bend = 0.5
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const densityMult = THREE.MathUtils.clamp(density / 4, 0.35, 2.0);
  const widthMult = THREE.MathUtils.clamp(widthRatio / 0.65, 0.35, 1.85);
  const bendMult = THREE.MathUtils.clamp(bend / 0.5, 0.15, 1.85);

  const cYoung = new THREE.Color('#6ca12d');
  const cMid = new THREE.Color(colorMainHex || '#3b7021');
  const cDry = new THREE.Color('#9e8356');
  const cTip = new THREE.Color(colorTipHex || '#84cc16');
  const cRachis = new THREE.Color('#6b7a2a');

  const addQuad = (
    p0: THREE.Vector3,
    p1: THREE.Vector3,
    p2: THREE.Vector3,
    p3: THREE.Vector3,
    col0: THREE.Color,
    col1: THREE.Color
  ) => {
    const baseIdx = positions.length / 3;
    positions.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z, p3.x, p3.y, p3.z);
    uvs.push(0, 0, 1, 0, 1, 1, 0, 1);
    colors.push(
      col0.r, col0.g, col0.b,
      col0.r, col0.g, col0.b,
      col1.r, col1.g, col1.b,
      col1.r, col1.g, col1.b
    );
    indices.push(baseIdx, baseIdx + 1, baseIdx + 2, baseIdx, baseIdx + 2, baseIdx + 3);
  };

  const tiers = [
    { count: 4, startPitch: 0.22, droop: 0.45, lenMult: 0.92, color: cYoung, isDry: false },
    { count: 8, startPitch: 0.72, droop: 0.95, lenMult: 1.08, color: cMid, isDry: false },
    { count: 3, startPitch: 1.92, droop: 0.95, lenMult: 0.88, color: cDry, isDry: true },
  ];

  const goldenAngle = 2.39996323;
  let globalIdx = 0;

  for (const tier of tiers) {
    const tierCount = Math.max(1, Math.round(tier.count * densityMult));
    for (let f = 0; f < tierCount; f++) {
      const yaw = globalIdx * goldenAngle + (rand() - 0.5) * 0.25;
      globalIdx++;
      const frondLen = scale * 2.2 * tier.lenMult * (0.9 + rand() * 0.2);
      const pitch0 = tier.startPitch + (rand() - 0.5) * 0.14;
      const dirXZ = new THREE.Vector3(Math.cos(yaw), 0, Math.sin(yaw));
      const sideXZ = new THREE.Vector3(-dirXZ.z, 0, dirXZ.x);

      const rachisSegs = 10;
      const rachisPts: THREE.Vector3[] = [];
      const cursor = new THREE.Vector3(0, 0, 0);
      const segLen = frondLen / rachisSegs;

      for (let s = 0; s <= rachisSegs; s++) {
        rachisPts.push(cursor.clone());
        const u = s / rachisSegs;
        const curPitch = pitch0 + Math.pow(u, 1.3) * tier.droop * bendMult;
        cursor.addScaledVector(dirXZ, Math.sin(curPitch) * segLen);
        cursor.y += Math.cos(curPitch) * segLen;
      }

      for (let s = 0; s < rachisSegs; s++) {
        const u = s / rachisSegs;
        const w0 = scale * 0.032 * (1 - u * 0.85);
        const w1 = scale * 0.032 * (1 - ((s + 1) / rachisSegs) * 0.85);
        addQuad(
          rachisPts[s].clone().addScaledVector(sideXZ, -w0),
          rachisPts[s].clone().addScaledVector(sideXZ, w0),
          rachisPts[s + 1].clone().addScaledVector(sideXZ, w1),
          rachisPts[s + 1].clone().addScaledVector(sideXZ, -w1),
          tier.isDry ? cDry : cRachis,
          tier.color
        );
      }

      const leafletPairs = 22;
      for (let p = 0; p < leafletPairs; p++) {
        const u = 0.14 + (p / (leafletPairs - 1)) * 0.84;
        const fIdx = Math.min(rachisSegs - 1, Math.floor(u * rachisSegs));
        const localT = u * rachisSegs - fIdx;
        const rootPt = rachisPts[fIdx].clone().lerp(rachisPts[fIdx + 1], localT);
        const frondForward = new THREE.Vector3()
          .subVectors(rachisPts[fIdx + 1], rachisPts[fIdx])
          .normalize();
        const env = Math.sin(Math.pow((u - 0.10) / 0.90, 0.78) * Math.PI);
        const leafletLen = frondLen * 0.25 * Math.max(0.2, env);
        const leafletW = scale * 0.024 * widthMult * (0.65 + 0.35 * env);

        for (const side of [-1, 1]) {
          const sideVec = sideXZ
            .clone()
            .multiplyScalar(side * (0.78 - u * 0.2))
            .addScaledVector(frondForward, 0.45 + u * 0.3);
          sideVec.y -= 0.35 + env * 0.3;
          sideVec.normalize();
          const midPt = rootPt.clone().addScaledVector(sideVec, leafletLen * 0.5);
          const tipPt = rootPt
            .clone()
            .addScaledVector(sideVec, leafletLen)
            .add(new THREE.Vector3(0, -leafletLen * 0.38, 0));
          const tipCol = tier.isDry ? cDry : tier.color.clone().lerp(cTip, 0.3);
          addQuad(
            rootPt.clone().addScaledVector(frondForward, -leafletW * 0.5),
            rootPt.clone().addScaledVector(frondForward, leafletW * 0.5),
            midPt.clone().addScaledVector(frondForward, leafletW * 0.35),
            midPt.clone().addScaledVector(frondForward, -leafletW * 0.35),
            tier.color,
            tipCol
          );
          addQuad(
            midPt.clone().addScaledVector(frondForward, -leafletW * 0.35),
            midPt.clone().addScaledVector(frondForward, leafletW * 0.35),
            tipPt.clone().addScaledVector(frondForward, leafletW * 0.05),
            tipPt.clone().addScaledVector(frondForward, -leafletW * 0.05),
            tipCol,
            tipCol
          );
        }
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return ensureStandardAttributes(geo);
}

/**
 * Crea una roseta densa de hojas ensiformes (espada) para Árbol Col de Montaña (Cordyline / Mountain Cabbage)
 */
function buildMountainCabbageCrown(opts: FoliageGenOptions): THREE.BufferGeometry {
  const { scale, colorMain, colorTip, season, lod, rand } = opts;
  const parts: THREE.BufferGeometry[] = [];
  const { c1, c2 } = resolveSeasonalColors(colorMain, colorTip, season, false, rand);
  const cInner = c1.clone().lerp(new THREE.Color('#8ec238'), 0.42);

  const lodMult = lod === 'low' ? 0.65 : lod === 'medium' ? 0.9 : 1.15;
  const leafCount = Math.max(26, Math.round(42 * lodMult));
  const goldenAngle = 2.39996323;

  const bladeTemplate = createContouredLeafBlade('lanceolate', scale * 1.15, 0.14, 0.38);

  for (let i = 0; i < leafCount; i++) {
    const t = i / leafCount; // 0 = hojas centrales erguidas -> 1 = hojas exteriores arqueadas
    const yaw = i * goldenAngle + (rand() - 0.5) * 0.18;
    const tilt = 0.14 + Math.pow(t, 0.85) * 1.38;
    const lScale = (0.72 + Math.sin(t * Math.PI * 0.85) * 0.38) * (0.9 + rand() * 0.2);

    const blade = bladeTemplate.clone();
    blade.scale(lScale, lScale, lScale);

    const m = new THREE.Matrix4().makeRotationY(yaw);
    m.multiply(new THREE.Matrix4().makeTranslation(0, (1 - t) * scale * 0.14, scale * 0.04));
    m.multiply(new THREE.Matrix4().makeRotationX(tilt));
    blade.applyMatrix4(m);

    const baseCol = t < 0.3 ? cInner : c1;
    colorizeGeometryGradient(blade, baseCol, c2, rand, 0.06);
    parts.push(blade);
  }

  bladeTemplate.dispose();
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return ensureStandardAttributes(merged);
}

/**
 * Creates a full Arched Pinnate Palm Crown (Coconut / Date Palm / Traveler's Palm) or Fern Crown
 * con caída gravitatoria en 3 pisos, foliolos colgantes en cortina y puntas doradas en frondas bajas.
 */
function createPinnateCrown(opts: FoliageGenOptions, isFern = false): THREE.BufferGeometry {
  const { scale, bend, colorMain, colorTip, season, lod, rand } = opts;
  const parts: THREE.BufferGeometry[] = [];
  const { c1, c2 } = resolveSeasonalColors(colorMain, colorTip, season, false, rand);
  const cFreshShoot = c1.clone().lerp(new THREE.Color('#7cb32e'), 0.45);
  const cSunGold = c2.clone().lerp(new THREE.Color('#c9922a'), 0.65);

  const lodMult = lod === 'low' ? 0.65 : lod === 'medium' ? 0.95 : lod === 'high' ? 1.25 : 1.55;
  const isTravelers = Boolean(opts.isTravelersPalm);
  const frondCount = isTravelers
    ? 12
    : Math.max(12, Math.round((isFern ? 14 : 22) * lodMult));

  // Foliolo más largo y estrecho para cocotero/datilera (caída en cortina)
  const pinnaTemplate = createContouredLeafBlade(
    'lanceolate',
    scale * (isFern ? 0.42 : isTravelers ? 1.15 : 0.72),
    isFern ? 0.34 : isTravelers ? 0.46 : 0.11,
    isTravelers ? 0.18 : 0.42
  );

  for (let f = 0; f < frondCount; f++) {
    const tier = f / frondCount; // 0 = brote central arriba -> 1 = fronda madura abajo

    // Palma del Viajero (Ravenala): abanico plano bilateral en 180°
    const yaw = isTravelers
      ? (f % 2 === 0 ? 0 : Math.PI) + (rand() - 0.5) * 0.04
      : f * 2.39996323 + (rand() - 0.5) * 0.22;

    // Ángulo de salida: vertical arriba (0.25) -> horizontal/abierto abajo (1.42)
    const pairIdx = Math.floor(f / 2);
    const maxPairs = Math.max(1, Math.ceil(frondCount / 2));
    const baseTilt = isTravelers
      ? 0.16 + (pairIdx / maxPairs) * 1.18
      : 0.26 + Math.pow(tier, 0.85) * 1.18;

    const lenTierScale = isTravelers
      ? 0.78 + Math.sin((pairIdx / maxPairs) * Math.PI) * 0.35
      : 0.72 + Math.sin(tier * Math.PI * 0.85) * 0.38;

    const frondLen = scale * (isFern ? 1.55 : 2.35) * lenTierScale * (0.9 + rand() * 0.18);
    const frondParts: THREE.BufferGeometry[] = [];

    const segs = lod === 'low' ? 6 : 9;
    const segLen = frondLen / segs;
    let rMat = new THREE.Matrix4();

    // Curvatura parabólica real: las hojas inferiores caen mucho más por su propio peso
    const totalArch = isTravelers
      ? 0.35 + (pairIdx / maxPairs) * 0.45
      : (bend || 0.55) * (0.85 + tier * 1.35);
    const archPerSeg = totalArch / segs;

    // Color según edad de la fronda (brotes lima arriba, verde intenso medio, dorado tostado abajo)
    const frondC1 =
      tier < 0.25 ? cFreshShoot : tier > 0.72 && !isFern && !isTravelers ? c1.clone().lerp(cSunGold, 0.35) : c1;
    const frondC2 =
      tier > 0.68 && !isFern && !isTravelers ? cSunGold : c2;

    for (let s = 0; s < segs; s++) {
      const st = s / segs;
      const rBot = scale * 0.032 * (1 - st * 0.82);
      const rTop = scale * 0.032 * (1 - ((s + 1) / segs) * 0.82);
      const rGeo = new THREE.CylinderGeometry(rTop, rBot, segLen * 1.03, 5, 1);
      rGeo.translate(0, segLen * 0.5, 0);
      const rNonIdx = ensureStandardAttributes(rGeo);
      rNonIdx.applyMatrix4(rMat);
      const segC1 = !isFern && !isTravelers && s < 2 ? new THREE.Color('#c88e28') : frondC1;
      const segC2 = !isFern && !isTravelers && s === 0 ? new THREE.Color('#c88e28') : frondC2;
      colorizeGeometryGradient(rNonIdx, segC1, segC2, rand, 0.03);
      frondParts.push(rNonIdx);

      // En Ravenala, la lámina nace solo en el último 65% del pecíolo largo
      const minStartPt = isTravelers ? 0.38 : 0.12;
      const pairsInSeg = isTravelers
        ? 2
        : Math.max(2, Math.round((isFern ? 4 : 3.5) * lodMult));

      for (let p = 0; p < pairsInSeg; p++) {
        const pt = st + (p / pairsInSeg) * (1 / segs);
        if (pt < minStartPt) continue;

        const envNorm = (pt - minStartPt) / (1 - minStartPt);
        const pinnaScale = Math.sin(Math.pow(envNorm, 0.72) * Math.PI) * (0.9 + rand() * 0.18);

        for (const side of [-1, 1]) {
          const pinna = pinnaTemplate.clone();
          pinna.scale(pinnaScale, pinnaScale, pinnaScale);
          const pm = rMat.clone();
          pm.multiply(new THREE.Matrix4().makeTranslation(0, (p / pairsInSeg) * segLen, 0));

          if (isTravelers) {
            // Lámina ancha tipo platanera ligeramente rasgada
            pm.multiply(new THREE.Matrix4().makeRotationY(side * (Math.PI * 0.5 - 0.12)));
            pm.multiply(new THREE.Matrix4().makeRotationX(0.22 + envNorm * 0.35));
          } else {
            // Foliolos de palmera cayendo hacia abajo en cortina por gravedad
            pm.multiply(new THREE.Matrix4().makeRotationY(side * (Math.PI * 0.5 - 0.32)));
            pm.multiply(new THREE.Matrix4().makeRotationX(1.18 + envNorm * 0.55));
            // Ligero giro hacia el suelo (roll) para efecto cortina natural
            pm.multiply(new THREE.Matrix4().makeRotationZ(side * -(0.35 + envNorm * 0.45)));
          }

          pinna.applyMatrix4(pm);
          colorizeGeometryGradient(pinna, frondC1, frondC2, rand, 0.05);
          frondParts.push(pinna);
        }
      }

      rMat.multiply(new THREE.Matrix4().makeTranslation(0, segLen, 0));
      rMat.multiply(new THREE.Matrix4().makeRotationX(archPerSeg * (0.65 + st * 0.7)));
    }

    const mergedFrond = mergeGeometries(frondParts, false);
    frondParts.forEach((fp) => fp.dispose());
    if (mergedFrond) {
      const fm = new THREE.Matrix4().makeRotationY(yaw);
      fm.multiply(new THREE.Matrix4().makeRotationX(baseTilt));
      mergedFrond.applyMatrix4(fm);
      parts.push(mergedFrond);
    }
  }

  pinnaTemplate.dispose();
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return ensureStandardAttributes(merged);
}

/**
 * Creates a Costapalmate Fan Palm Crown (Washingtonia / Sabal)
 * con pecíolo arqueado, abanico plisado en acordeón y puntas colgantes por gravedad.
 */
function createPalmateFanCrown(opts: FoliageGenOptions): THREE.BufferGeometry {
  const { scale, density, widthRatio, bend, colorMain, colorTip, season, lod, rand } = opts;
  const parts: THREE.BufferGeometry[] = [];
  const { c1, c2 } = resolveSeasonalColors(colorMain, colorTip, season, false, rand);
  const cDryEdge = c2.clone().lerp(new THREE.Color('#b59445'), 0.55);

  const lodMult = lod === 'low' ? 0.65 : lod === 'medium' ? 0.95 : 1.35;
  const densityMult = THREE.MathUtils.clamp((density || 4) / 4, 0.35, 2.0);
  const frondCount = Math.max(8, Math.round(20 * lodMult * densityMult));

  // Segmento fino en dos tramos (base rígida + punta caída)
  const segTemplate = createContouredLeafBlade(
    'lanceolate',
    scale * 0.95,
    THREE.MathUtils.clamp(0.13 * ((widthRatio || 0.65) / 0.65), 0.06, 0.28),
    0.48
  );

  for (let f = 0; f < frondCount; f++) {
    const tier = f / frondCount;
    const yaw = f * 2.39996323 + (rand() - 0.5) * 0.2;
    const tilt = 0.28 + Math.pow(tier, 0.85) * 1.15;
    const petioleLen = scale * (0.95 + tier * 0.35);
    const frondParts: THREE.BufferGeometry[] = [];

    // Pecíolo largo arqueado en 3 tramos
    let pMat = new THREE.Matrix4();
    const petSegs = 3;
    const petStep = petioleLen / petSegs;
    const petArch = ((bend || 0.45) * (0.4 + tier * 0.7)) / petSegs;

    for (let ps = 0; ps < petSegs; ps++) {
      const pst = ps / petSegs;
      const petGeo = new THREE.CylinderGeometry(
        scale * 0.016 * (1 - pst * 0.3),
        scale * 0.028 * (1 - pst * 0.3),
        petStep * 1.04,
        4,
        1
      );
      petGeo.translate(0, petStep * 0.5, 0);
      const petNonIdx = ensureStandardAttributes(petGeo);
      petNonIdx.applyMatrix4(pMat);
      colorizeGeometryGradient(petNonIdx, c1, c2, rand, 0.03);
      frondParts.push(petNonIdx);

      pMat.multiply(new THREE.Matrix4().makeTranslation(0, petStep, 0));
      pMat.multiply(new THREE.Matrix4().makeRotationX(petArch));
    }

    // Abanico plisado en acordeón (17-23 rayos) con caída en los bordes exteriores
    const rays = lod === 'low' ? 11 : 19;
    const fanTipC2 = tier > 0.7 ? cDryEdge : c2;

    for (let r = 0; r < rays; r++) {
      const rt = r / (rays - 1) - 0.5; // -0.5 .. +0.5
      const rayBlade = segTemplate.clone();
      const rScale = (1.0 - Math.abs(rt) * 0.38) * (0.92 + rand() * 0.14);
      rayBlade.scale(rScale, rScale, rScale);

      const rm = pMat.clone();
      // Apertura radial del abanico (~220°)
      rm.multiply(new THREE.Matrix4().makeRotationZ(rt * 2.55));
      // Plisado en acordeón (alterna arriba/abajo cada rayo) + caída hacia abajo en extremos
      const accordionFold = (r % 2 === 0 ? 1 : -1) * 0.09;
      rm.multiply(new THREE.Matrix4().makeRotationX(0.32 + Math.abs(rt) * 0.65 + accordionFold));

      rayBlade.applyMatrix4(rm);
      colorizeGeometryGradient(rayBlade, c1, fanTipC2, rand, 0.05);
      frondParts.push(rayBlade);
    }

    const mergedFrond = mergeGeometries(frondParts, false);
    frondParts.forEach((fp) => fp.dispose());
    if (mergedFrond) {
      const fm = new THREE.Matrix4().makeRotationY(yaw);
      fm.multiply(new THREE.Matrix4().makeRotationX(tilt));
      mergedFrond.applyMatrix4(fm);
      parts.push(mergedFrond);
    }
  }

  // Enagua de abanicos secos marrones (Washingtonia) o racimos florales coral-rosados (Pritchardia)
  if (opts.isCoralFanPalm) {
    const cCoral = new THREE.Color('#e87c72');
    const cCoralTip = new THREE.Color('#f2a599');
    for (let p = 0; p < 5; p++) {
      const pyaw = (p / 5) * Math.PI * 2 + rand() * 0.4;
      for (let b = 0; b < 5; b++) {
        const bGeo = new THREE.SphereGeometry(scale * (0.045 + rand() * 0.025), 6, 5);
        const bNonIdx = ensureStandardAttributes(bGeo);
        colorizeGeometryGradient(bNonIdx, cCoral, cCoralTip, rand, 0.08);
        const dist = scale * (0.45 + b * 0.14);
        bNonIdx.applyMatrix4(
          new THREE.Matrix4()
            .makeRotationY(pyaw + (rand() - 0.5) * 0.35)
            .multiply(new THREE.Matrix4().makeTranslation(0, -scale * (0.05 + b * 0.09), dist))
        );
        parts.push(bNonIdx);
      }
    }
  } else {
    // Abanicos secos marrones colgando bajo la copa (típicos de Washingtonia)
    const cDryFan = new THREE.Color('#9c794c');
    const cDryDark = new THREE.Color('#6b4f2d');
    for (let df = 0; df < 7; df++) {
      const yaw = (df / 7) * Math.PI * 2 + rand() * 0.35;
      const dryParts: THREE.BufferGeometry[] = [];
      for (let r = 0; r < 7; r++) {
        const rt = r / 6 - 0.5;
        const rayBlade = segTemplate.clone();
        rayBlade.scale(0.85, 0.85, 0.85);
        const rm = new THREE.Matrix4().makeRotationZ(rt * 1.9);
        rm.multiply(new THREE.Matrix4().makeRotationX(0.35 + Math.abs(rt) * 0.35));
        rayBlade.applyMatrix4(rm);
        colorizeGeometryGradient(rayBlade, cDryDark, cDryFan, rand, 0.06);
        dryParts.push(rayBlade);
      }
      const mergedDry = mergeGeometries(dryParts, false);
      dryParts.forEach((dp) => dp.dispose());
      if (mergedDry) {
        const fm = new THREE.Matrix4().makeRotationY(yaw);
        fm.multiply(new THREE.Matrix4().makeTranslation(0, -scale * 0.18, scale * 0.12));
        fm.multiply(new THREE.Matrix4().makeRotationX(2.15 + rand() * 0.25));
        mergedDry.applyMatrix4(fm);
        parts.push(mergedDry);
      }
    }
  }

  segTemplate.dispose();
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return ensureStandardAttributes(merged);
}

/**
 * Creates a true Radial Crown of Arching Banana Paddle Leaves (Musa acuminata)
 * Fixes the flat green pancake from the original code!
 */
function createBananaPaddleCrown(opts: FoliageGenOptions): THREE.BufferGeometry {
  const { scale, bend, colorMain, colorTip, season, lod, rand } = opts;
  const parts: THREE.BufferGeometry[] = [];
  const { c1, c2 } = resolveSeasonalColors(colorMain, colorTip, season, false, rand);

  const lodMult = lod === 'low' ? 0.6 : lod === 'medium' ? 0.9 : 1.25;
  const leafCount = Math.max(7, Math.round(11 * lodMult));

  // Build a multi-segment arched, V-folded paddle leaf with natural wind tears
  for (let i = 0; i < leafCount; i++) {
    const tier = i / leafCount;
    const yaw = i * 2.39996323 + (rand() - 0.5) * 0.22;
    const tilt = 0.22 + tier * 0.92;
    const totalLen = scale * (1.45 + rand() * 0.35);
    const maxW = totalLen * 0.28;

    const rows = 7;
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let r = 0; r <= rows; r++) {
      const v = r / rows;
      // Petiole for first 20%, then broad oblong paddle lamina
      const profile = v < 0.18 ? 0.08 : Math.sin(((v - 0.15) / 0.85) * Math.PI * 0.92);
      const halfW = maxW * profile;
      const y = v * totalLen;
      const archZ = -Math.pow(v, 1.85) * totalLen * (bend || 0.48) * 0.65;
      const troughZ = halfW * 0.26; // V-channel along midrib

      positions.push(
        -halfW, y, archZ + troughZ,
        0, y, archZ,
        halfW, y, archZ + troughZ
      );
      uvs.push(0, v, 0.5, v, 1, v);

      if (r < rows) {
        const rs = r * 3;
        const nr = (r + 1) * 3;
        indices.push(rs, rs + 1, nr + 1, rs, nr + 1, nr);
        indices.push(rs + 1, rs + 2, nr + 2, rs + 1, nr + 2, nr + 1);
      }
    }

    const paddleGeo = new THREE.BufferGeometry();
    paddleGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    paddleGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    paddleGeo.setIndex(indices);
    paddleGeo.computeVertexNormals();
    const nonIdx = ensureStandardAttributes(paddleGeo);

    const m = new THREE.Matrix4().makeRotationY(yaw);
    m.multiply(new THREE.Matrix4().makeRotationX(tilt));
    nonIdx.applyMatrix4(m);
    colorizeGeometryGradient(nonIdx, c1, c2, rand, 0.06);
    parts.push(nonIdx);
  }

  // Central rolled emerging leaf spike ("furling cigar leaf")
  const spikeGeo = new THREE.ConeGeometry(scale * 0.06, scale * 0.95, 5);
  spikeGeo.translate(0, scale * 0.45, 0);
  const spikeNonIdx = ensureStandardAttributes(spikeGeo);
  colorizeGeometryGradient(spikeNonIdx, c2, '#d9f99d', rand, 0.03);
  parts.push(spikeNonIdx);

  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged;
}

/**
 * Creates Bamboo Nodal Leaf Sprays
 */
function createBambooSpray(opts: FoliageGenOptions): THREE.BufferGeometry {
  return createBroadleafCluster('lanceolate', {
    ...opts,
    widthRatio: 0.24,
    bend: 0.35,
  });
}

/**
 * Creates Fleshy 3D Succulent Rosette Blade (Agave / Aloe)
 */
export function createSucculentBlade(
  length: number,
  width: number,
  colorMain: string,
  colorTip: string,
  rand: () => number
): THREE.BufferGeometry {
  // Triangular cross-section fleshy blade tapering to a sharp dark apical spine
  const geo = new THREE.ConeGeometry(width * 0.55, length, 4, 3);
  geo.scale(1.35, 1.0, 0.38);
  geo.translate(0, length * 0.5, 0);
  // Slight upward S-curve
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = y / length;
    pos.setZ(i, pos.getZ(i) - Math.sin(t * Math.PI) * length * 0.08);
  }
  geo.computeVertexNormals();
  const nonIdx = ensureStandardAttributes(geo);
  colorizeGeometryGradient(nonIdx, colorMain, colorTip, rand, 0.05);
  return nonIdx;
}

/**
 * Master dispatcher for any FoliageType
 */
export function generateFoliageCluster(opts: FoliageGenOptions): THREE.BufferGeometry | null {
  const { foliageType, scale, colorMain, colorTip, colorFlower, season, lod, rand } = opts;
  if (foliageType === 'none') return null;

  if (opts.customLeaf) {
    return buildCustomLeafCluster(
      opts.customLeaf,
      scale,
      opts.density,
      lod,
      rand,
      opts.widthRatio,
      opts.bend
    );
  }

  switch (foliageType) {
    case 'needles_fascicle':
    case 'needles_pectinate':
    case 'needles_radial':
    case 'needles_scale':
    case 'needles_rosette':
      return createConiferShootCluster(opts);

    case 'broadleaf_lobed':
      return createBroadleafCluster('lobed', opts);
    case 'broadleaf_palmate':
      return createBroadleafCluster('palmate', opts);
    case 'broadleaf_ovate':
      return createBroadleafCluster('ovate', opts);
    case 'broadleaf_lanceolate':
      return createBroadleafCluster('lanceolate', opts);
    case 'broadleaf_ginkgo':
      return createBroadleafCluster('ginkgo', opts);
    case 'broadleaf_heart':
      return createBroadleafCluster('heart', opts);

    case 'fronds_pinnate':
      if (opts.isMountainCabbage) {
        return buildMountainCabbageCrown(opts);
      }
      if (opts.isQueenPalm) {
        return buildQueenPalmCrown(
          opts.scale,
          opts.colorMain,
          opts.colorTip,
          opts.rand,
          opts.density,
          opts.widthRatio,
          opts.bend
        );
      }
      if (opts.isDatePalm) {
        return buildDatePalmCrown(
          opts.scale,
          opts.colorMain,
          opts.colorTip,
          opts.rand,
          opts.density,
          opts.widthRatio,
          opts.bend
        );
      }
      if (!opts.isTravelersPalm) {
        return ensureStandardAttributes(
          buildRealisticCoconutCrown(
            opts.scale,
            opts.colorMain,
            opts.colorTip,
            opts.rand,
            opts.density,
            opts.widthRatio,
            opts.bend
          )
        );
      }
      return createPinnateCrown(opts, false);
    case 'fronds_fern':
      return createPinnateCrown(opts, true);
    case 'fronds_palmate':
      return createPalmateFanCrown(opts);
    case 'paddle_banana':
      return createBananaPaddleCrown(opts);
    case 'bamboo_lance':
      return createBambooSpray(opts);

    case 'weeping_strands':
      return createWeepingStrands(opts);
    case 'blossom_clusters':
      return createBlossomCluster(opts);
    case 'berry_clusters':
      return createBerryCluster(opts);

    case 'succulent_rosette': {
      const blades: THREE.BufferGeometry[] = [];
      const rings = [
        { count: 5, tilt: 0.35, lenScale: 0.85, yOff: 0.02 },
        { count: 7, tilt: 0.92, lenScale: 1.0, yOff: 0.0 },
      ];
      for (let rIdx = 0; rIdx < rings.length; rIdx++) {
        const ring = rings[rIdx];
        for (let b = 0; b < ring.count; b++) {
          const blade = createSucculentBlade(
            scale * 0.85 * ring.lenScale,
            scale * 0.24,
            colorMain,
            colorTip,
            rand
          );
          const yaw = (b / ring.count) * Math.PI * 2 + rIdx * 0.45 + (rand() - 0.5) * 0.12;
          const m = new THREE.Matrix4().makeTranslation(0, ring.yOff, 0);
          m.multiply(new THREE.Matrix4().makeRotationY(yaw));
          m.multiply(new THREE.Matrix4().makeRotationX(ring.tilt + (rand() - 0.5) * 0.1));
          blade.applyMatrix4(m);
          blades.push(blade);
        }
      }
      const merged = mergeGeometries(blades, false);
      blades.forEach((g) => g.dispose());
      return merged;
    }

    case 'alien_umbrella_caps': {
      const segs = lod === 'low' ? 10 : 18;
      const capR = scale * 0.55;
      const capH = scale * 0.28;
      const stalk = new THREE.CylinderGeometry(capR * 0.14, capR * 0.22, scale * 0.18, 6, 1);
      stalk.translate(0, scale * 0.08, 0);
      const stalkNonIdx = ensureStandardAttributes(stalk);
      colorizeGeometryGradient(stalkNonIdx, colorMain, colorTip, rand, 0.04);

      const cap = new THREE.SphereGeometry(capR, segs, 8, 0, Math.PI * 2, 0, Math.PI * 0.52);
      cap.scale(1.0, capH / capR, 1.0);
      cap.translate(0, scale * 0.14, 0);
      const capNonIdx = ensureStandardAttributes(cap);
      colorizeGeometryGradient(capNonIdx, colorMain, colorTip, rand, 0.08);

      const gills = new THREE.ConeGeometry(capR * 0.94, capH * 0.35, segs, 1);
      gills.rotateX(Math.PI);
      gills.translate(0, scale * 0.12, 0);
      const gillsNonIdx = ensureStandardAttributes(gills);
      colorizeGeometryGradient(gillsNonIdx, colorFlower, colorTip, rand, 0.04);

      const merged = mergeGeometries([stalkNonIdx, capNonIdx, gillsNonIdx], false);
      stalkNonIdx.dispose();
      capNonIdx.dispose();
      gillsNonIdx.dispose();
      return merged;
    }

    case 'alien_pitcher_traps': {
      const pitcher = new THREE.CylinderGeometry(scale * 0.28, scale * 0.08, scale * 0.72, 12, 3);
      pitcher.translate(0, scale * 0.34, 0);
      const nonIdx = ensureStandardAttributes(pitcher);
      colorizeGeometryGradient(nonIdx, colorMain, colorFlower, rand, 0.08);
      return nonIdx;
    }

    case 'alien_spore_bulbs': {
      const bulb = new THREE.IcosahedronGeometry(scale * 0.42, 2);
      bulb.scale(0.9, 1.15, 0.9);
      bulb.translate(0, scale * 0.32, 0);
      const nonIdx = ensureStandardAttributes(bulb);
      colorizeGeometryGradient(nonIdx, colorMain, colorTip, rand, 0.07);
      return nonIdx;
    }

    case 'alien_tentacle_coils': {
      const torus = new THREE.TorusKnotGeometry(scale * 0.28, scale * 0.085, 24, 7, 2, 3);
      torus.translate(0, scale * 0.28, 0);
      const nonIdx = ensureStandardAttributes(torus);
      colorizeGeometryGradient(nonIdx, colorMain, colorFlower, rand, 0.08);
      return nonIdx;
    }

    case 'ai_custom_element': {
      const lodMult = lod === 'low' ? 0.6 : lod === 'medium' ? 0.85 : 1.15;
      const parts = buildCustomElementFoliageCluster(
        opts.customElement || DEFAULT_CUSTOM_ELEMENT,
        scale,
        colorMain,
        colorTip,
        colorFlower,
        lodMult,
        rand
      );
      if (parts.length === 0) return null;
      const merged = mergeGeometries(parts, false);
      parts.forEach((p) => p.dispose());
      return merged;
    }

    case 'canopy_volume':
    default: {
      const detail = lod === 'ultra' ? 2 : lod === 'high' ? 1 : 0;
      const geo = new THREE.IcosahedronGeometry(scale * 0.72, detail);
      geo.scale(1.15, 0.82, 1.15);
      const nonIdx = ensureStandardAttributes(geo);
      const { c1, c2 } = resolveSeasonalColors(colorMain, colorTip, season, false, rand);
      colorizeGeometryGradient(nonIdx, c1, c2, rand, 0.08);
      return nonIdx;
    }
  }
}
