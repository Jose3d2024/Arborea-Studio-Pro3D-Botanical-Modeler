import * as THREE from 'three';
import {
  TreeParams,
  PolygonLOD,
  CustomBotanicalElement,
  PhotoSculptBlueprint,
  SurfaceElementType,
  HangingElementType,
  IvyLeafShape,
} from '../types/botany';
import {
  ensureStandardAttributes,
  colorizeGeometryGradient,
} from './foliageGenerator';
import { computeTwistFreeFrames } from './alienFloraGenerator';
import {
  buildSculptedVineLeaf,
  buildSculptedVineFlower,
} from './vineBotanyPrimitives';
import { recomputeWeldedSmoothNormals } from './meshSmoother';
import { buildCustomLeafGeometry, buildCustomLeafCluster } from './customLeafBuilder';

const LOD_MULT: Record<PolygonLOD, number> = {
  low: 0.55,
  medium: 0.85,
  high: 1.0,
  ultra: 1.35,
};

export const DEFAULT_CUSTOM_ELEMENT: CustomBotanicalElement = {
  id: 'spiral_volute_liana',
  name: 'Liana en Espiral & Volutas Foliares',
  scientificName: 'Spiraea voluta botanica',
  description:
    'Tronco leñoso trenzado que se divide en brazos enrollados en espiral con hojas brotando a lo largo del tallo y zarcillos rizados.',
  createdAt: 1731700000000,
  stemStructure: 'spiral_volute_vine',
  canopyElement: 'stem_hugging_leaves',
  surfaceElement: 'braided_vines',
  hangingElement: 'curling_tendrils',
  spiralTurns: 1.45,
  spiralArms: 2,
  thornDensity: 0.0,
  thornLength: 0.8,
  filamentCount: 10,
  filamentLength: 1.0,
  padLayers: 5,
  lobeCount: 3,
  cupDepth: 0.35,
};

function resolveStemColor(hex: string, isHerbaceous: boolean, isMossyWoodTrunk = false): string {
  const c = new THREE.Color(hex || (isHerbaceous ? '#2f6e24' : '#583e2a'));
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  if (isHerbaceous && !isMossyWoodTrunk) {
    // If the stem is herbaceous (e.g. flower stalk, allium, dandelion, bell stem) and color is washed-out beige/grey,
    // restore a rich botanical chlorophyll green unless the user explicitly picked a vivid purple/crimson stalk
    if (hsl.s < 0.22 || (hsl.h > 0.06 && hsl.h < 0.19 && hsl.l > 0.55)) {
      c.setHSL(0.29, 0.54, 0.30);
    } else if (hsl.h >= 0.19 && hsl.h <= 0.44) {
      c.setHSL(hsl.h, Math.max(0.45, hsl.s), THREE.MathUtils.clamp(hsl.l, 0.22, 0.42));
    }
    return '#' + c.getHexString();
  }
  // If this is a woody/mossy trunk, ensure the trunk wood itself is rich weathered brown bark (never green or washed-out white)
  if (isMossyWoodTrunk) {
    if (hsl.h >= 0.16 && hsl.h <= 0.46) {
      c.setHSL(0.075, 0.38, 0.25); // Rich weathered deadwood brown
    } else if (hsl.s < 0.18 || hsl.l > 0.46 || hsl.l < 0.12) {
      c.setHSL(0.075, 0.36, THREE.MathUtils.clamp(hsl.l, 0.20, 0.30));
    }
    return '#' + c.getHexString();
  }
  // Preserve true dark ebony/charcoal bark (l < 0.24) and pale birch bark (l > 0.72)!
  // Only warm up mid-tone washed-out greys (0.24 <= l <= 0.65) into natural wood brown.
  if (hsl.s < 0.12 && hsl.l >= 0.24 && hsl.l <= 0.65) {
    c.setHSL(0.07, 0.32, THREE.MathUtils.clamp(hsl.l * 0.65, 0.16, 0.32));
  }
  return '#' + c.getHexString();
}

function resolveMossPalette(
  colMainHex: string,
  colTipHex: string
): { deepMoss: string; midMoss: string; tipMoss: string } {
  const cMain = new THREE.Color(colMainHex || '#4a7c1d');
  const cTip = new THREE.Color(colTipHex || '#7cb524');
  const hslMain = { h: 0, s: 0, l: 0 };
  const hslTip = { h: 0, s: 0, l: 0 };
  cMain.getHSL(hslMain);
  cTip.getHSL(hslTip);

  // Prevent white background halo or beige wood pixels from turning moss into pale whitish-mint!
  const mainHue =
    hslMain.h >= 0.17 && hslMain.h <= 0.42 ? hslMain.h : 0.26;
  const mainSat = THREE.MathUtils.clamp(Math.max(0.54, hslMain.s), 0.54, 0.78);
  const mainLum = THREE.MathUtils.clamp(
    hslMain.l > 0.36 ? 0.18 : hslMain.l < 0.10 ? 0.13 : hslMain.l,
    0.12,
    0.21
  );

  const tipHue =
    hslTip.h >= 0.16 && hslTip.h <= 0.40 ? hslTip.h : 0.24;
  const tipSat = THREE.MathUtils.clamp(hslTip.s, 0.42, 0.68);
  const tipLum = THREE.MathUtils.clamp(
    hslTip.l > 0.38 ? 0.23 : hslTip.l < 0.16 ? 0.19 : hslTip.l,
    0.18,
    0.26
  );

  const cDeep = new THREE.Color().setHSL(mainHue + 0.02, mainSat * 0.92, mainLum * 0.58);
  const cMid = new THREE.Color().setHSL(mainHue, mainSat, mainLum);
  const cBright = new THREE.Color().setHSL(tipHue, tipSat, tipLum);

  return {
    deepMoss: '#' + cDeep.getHexString(),
    midMoss: '#' + cMid.getHexString(),
    tipMoss: '#' + cBright.getHexString(),
  };
}

function colorizeGeometryByHeight(
  geo: THREE.BufferGeometry,
  colorBottomHex: string | THREE.Color,
  colorTopHex: string | THREE.Color,
  minY?: number,
  maxY?: number
): void {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  if (!pos) return;
  let y0 = minY;
  let y1 = maxY;
  if (y0 === undefined || y1 === undefined) {
    geo.computeBoundingBox();
    y0 = geo.boundingBox ? geo.boundingBox.min.y : 0;
    y1 = geo.boundingBox ? geo.boundingBox.max.y : 1;
  }
  const rangeY = Math.max(0.0001, y1 - y0);
  const cBot = new THREE.Color(colorBottomHex);
  const cTop = new THREE.Color(colorTopHex);
  const tmp = new THREE.Color();
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const t = THREE.MathUtils.clamp((pos.getY(i) - y0) / rangeY, 0, 1);
    tmp.copy(cBot).lerp(cTop, t);
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}



/**
 * Builds a smooth, closed 3D tube along a CatmullRomCurve3 with longitudinal ribs/fluting,
 * twist-free parallel transport frames, and outward-facing normals.
 */
// Global organic branch/trunk modifiers populated per generateComposedBotanicalGeometry call
// so all 27+ modular stem structures inherit chaotic elbows, asymmetry, tertiary twigs & fluting.
let activeGlobalBranchChaos = 0;
let activeGlobalBranchAsymmetry = 0;
let activeGlobalTrunkFluting = 0;

function warpPointsWithOrganicChaos(
  points: THREE.Vector3[],
  chaos: number,
  asymmetry: number,
  rand: () => number
): THREE.Vector3[] {
  if (points.length < 2 || chaos <= 0.01) return points;
  const baseCurve = new THREE.CatmullRomCurve3(points);
  const start = points[0];
  const end = points[points.length - 1];
  const span = start.distanceTo(end);
  if (span < 0.05) return points;

  const baseDir = end.clone().sub(start).normalize();
  const upRef = Math.abs(baseDir.y) > 0.92 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const sideA = new THREE.Vector3().crossVectors(baseDir, upRef).normalize();
  const sideB = new THREE.Vector3().crossVectors(baseDir, sideA).normalize();

  const segs = Math.max(points.length, 6);
  const out: THREE.Vector3[] = [];
  let wanderA = 0;
  let wanderB = 0;
  const twistDir = rand() > 0.5 ? 1 : -1;
  const twistPhase = rand() * Math.PI * 2;
  const kinkT = 0.30 + rand() * 0.40;
  const kinkDir = rand() > 0.5 ? 1 : -1;
  const asymAmp = 1.0 + asymmetry * 0.65;
  const chaosAmp = chaos * 0.17 * asymAmp;

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const pt = baseCurve.getPoint(t);
    if (i === 0) {
      out.push(pt);
      continue;
    }
    const env = Math.sin(t * Math.PI) * 0.85 + t * 0.35;
    wanderA = wanderA * 0.52 + (rand() - 0.5) * 2.0;
    wanderB = wanderB * 0.52 + (rand() - 0.5) * 2.0;
    const helix = twistPhase + twistDir * t * Math.PI * (1.8 + chaos * 1.6);
    const elbow = Math.exp(-Math.pow((t - kinkT) / 0.16, 2)) * kinkDir * 0.72;
    const gravSag = (-Math.sin(t * Math.PI) * 0.22 + Math.pow(t, 2.2) * 0.14) * chaos;

    pt.addScaledVector(sideA, (Math.cos(helix) * 0.42 + wanderA * 0.52 + elbow) * chaosAmp * span * env);
    pt.addScaledVector(sideB, (Math.sin(helix) * 0.36 + wanderB * 0.48 + gravSag) * chaosAmp * span * env);
    out.push(pt);
  }
  return out;
}

function buildSmoothCurveTube(
  points: THREE.Vector3[],
  rStart: number,
  rEnd: number,
  tubularSegs: number,
  radialSegs: number,
  colBot: string,
  colTop: string,
  rand: () => number,
  fluteCount = 6,
  fluteDepth = 0.08,
  pinchTip = false,
  uvVOffset = 0,
  uvVScale = 1,
  collarFlare = 0,
  scaleY = 1.0
): THREE.BufferGeometry {
  const effectivePts =
    activeGlobalBranchChaos > 0.01 && points.length < 7
      ? warpPointsWithOrganicChaos(points, activeGlobalBranchChaos, activeGlobalBranchAsymmetry, rand)
      : points;
  const effTubularSegs =
    activeGlobalBranchChaos > 0.01 ? Math.max(tubularSegs, Math.round(tubularSegs * (1 + activeGlobalBranchChaos * 0.5))) : tubularSegs;
  const effFluteCount = activeGlobalTrunkFluting > 0.01 ? Math.max(fluteCount, 7) : fluteCount;
  const effFluteDepth = fluteDepth + activeGlobalTrunkFluting * 0.18;

  const curve = new THREE.CatmullRomCurve3(effectivePts);
  const frames = computeTwistFreeFrames(curve, effTubularSegs);
  const vCount = (effTubularSegs + 1) * (radialSegs + 1);
  const positions = new Float32Array(vCount * 3);
  const uvs = new Float32Array(vCount * 2);
  const indices: number[] = [];

  for (let i = 0; i <= effTubularSegs; i++) {
    const t = i / effTubularSegs;
    const pt = curve.getPointAt(t);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    let tipPinch = 1.0;
    if (pinchTip) {
      if (i === effTubularSegs) {
        tipPinch = 0.45;
      } else if (i === effTubularSegs - 1) {
        tipPinch = 0.82;
      }
    }
    const flareBoost = collarFlare > 0 ? Math.exp(-t * 6.5) * collarFlare : 0;
    const baseR = THREE.MathUtils.lerp(rStart, rEnd, Math.pow(t, 0.78)) * (1 + flareBoost) * tipPinch;

    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const theta = u * Math.PI * 2 + t * (1.6 + activeGlobalTrunkFluting * 1.4);
      const swell =
        activeGlobalTrunkFluting > 0.01
          ? Math.sin(t * 9.0 + theta * 2.0) * 0.055 * activeGlobalTrunkFluting * Math.sin(t * Math.PI)
          : 0;
      const flute =
        effFluteCount > 0 ? 1.0 + Math.cos(theta * effFluteCount) * effFluteDepth * (1 - t * 0.45) + swell : 1.0 + swell;
      const r = Math.max(0.001, baseR * flute);

      const vx = pt.x + r * (Math.cos(theta) * N.x + Math.sin(theta) * B.x);
      const vy = pt.y + r * (Math.cos(theta) * N.y + Math.sin(theta) * B.y) * scaleY;
      const vz = pt.z + r * (Math.cos(theta) * N.z + Math.sin(theta) * B.z);

      const idx = i * (radialSegs + 1) + j;
      positions[idx * 3] = vx;
      positions[idx * 3 + 1] = vy;
      positions[idx * 3 + 2] = vz;
      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = uvVOffset + t * uvVScale;
    }
  }

  for (let i = 0; i < effTubularSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * (radialSegs + 1) + j;
      const b = (i + 1) * (radialSegs + 1) + j;
      const c = (i + 1) * (radialSegs + 1) + (j + 1);
      const d = i * (radialSegs + 1) + (j + 1);
      indices.push(a, d, b, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  // Weld normals across u=0 / u=1 UV seam to eliminate longitudinal shading creases
  const normAttr = geo.attributes.normal as THREE.BufferAttribute | undefined;
  if (normAttr) {
    for (let i = 0; i <= effTubularSegs; i++) {
      const idx0 = i * (radialSegs + 1);
      const idx1 = idx0 + radialSegs;
      const nx = normAttr.getX(idx0) + normAttr.getX(idx1);
      const ny = normAttr.getY(idx0) + normAttr.getY(idx1);
      const nz = normAttr.getZ(idx0) + normAttr.getZ(idx1);
      const len = Math.hypot(nx, ny, nz) || 1;
      normAttr.setXYZ(idx0, nx / len, ny / len, nz / len);
      normAttr.setXYZ(idx1, nx / len, ny / len, nz / len);
    }
    normAttr.needsUpdate = true;
  }
  const std = ensureStandardAttributes(geo);
  colorizeGeometryGradient(std, colBot, colTop, rand, 0.04);
  return std;
}

/**
 * Builds a thick, 3D sculpted fleshy succulent / claw blade with a concave inner channel,
 * keeled dorsal back, sharp pointed apex, and marginal teeth/spines along both edges.
 */
function buildSculptedFleshyClawBlade(
  curvePts: THREE.Vector3[],
  radialOutDir: THREE.Vector3,
  maxHalfWidth: number,
  maxThickness: number,
  tubularSegs: number,
  colBase: string,
  colMid: string,
  colTip: string,
  colSpine: string,
  thornDensity: number,
  thornLengthMult: number,
  rand: () => number
): THREE.BufferGeometry[] {
  const outGeos: THREE.BufferGeometry[] = [];
  const curve = new THREE.CatmullRomCurve3(curvePts);

  const ringCols = 7;
  const vCount = (tubularSegs + 1) * (ringCols + 1);
  const positions = new Float32Array(vCount * 3);
  const colors = new Float32Array(vCount * 3);
  const uvs = new Float32Array(vCount * 2);
  const indices: number[] = [];

  const cBase = new THREE.Color(colBase);
  const cMid = new THREE.Color(colMid);
  const cTip = new THREE.Color(colTip);
  const tmpCol = new THREE.Color();

  const upVec = new THREE.Vector3(0, 1, 0);
  const sideVec = new THREE.Vector3().crossVectors(upVec, radialOutDir).normalize();
  if (sideVec.lengthSq() < 0.001) sideVec.set(1, 0, 0);

  const leftMarginPts: { pos: THREE.Vector3; dir: THREE.Vector3; scale: number }[] = [];
  const rightMarginPts: { pos: THREE.Vector3; dir: THREE.Vector3; scale: number }[] = [];
  const dorsalKeelPts: { pos: THREE.Vector3; dir: THREE.Vector3; scale: number }[] = [];

  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    const pt = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t).normalize();

    const outwardNormal = new THREE.Vector3()
      .crossVectors(tangent, sideVec)
      .normalize();
    if (outwardNormal.dot(radialOutDir) < -0.2 && t < 0.5) {
      outwardNormal.negate();
    }

    const widthProfile =
      t === 1.0
        ? 0.002
        : Math.sin(Math.pow(1.0 - t, 0.68) * Math.PI * 0.82 + 0.18) *
          (1.0 - Math.pow(t, 2.2) * 0.35);
    const thickProfile =
      t === 1.0 ? 0.002 : Math.pow(1.0 - t, 0.75) * (0.85 + 0.25 * Math.sin(t * Math.PI));

    const hw = Math.max(0.002, maxHalfWidth * widthProfile);
    const th = Math.max(0.002, maxThickness * thickProfile);
    const cupChannel = hw * 0.22 * (1.0 - t * 0.5);

    const sectionOffsets: [number, number][] = [
      [-hw, -cupChannel * 0.6],
      [-hw * 0.42, -cupChannel * 0.1],
      [hw * 0.42, -cupChannel * 0.1],
      [hw, -cupChannel * 0.6],
      [hw * 0.55, th * 0.58],
      [0, th],
      [-hw * 0.55, th * 0.58],
      [-hw, -cupChannel * 0.6],
    ];

    if (i >= 2 && i < tubularSegs - 1 && thornDensity > 0.05) {
      const pLeft = pt
        .clone()
        .addScaledVector(sideVec, -hw)
        .addScaledVector(outwardNormal, -cupChannel * 0.5);
      const pRight = pt
        .clone()
        .addScaledVector(sideVec, hw)
        .addScaledVector(outwardNormal, -cupChannel * 0.5);
      const pKeel = pt.clone().addScaledVector(outwardNormal, th);

      const dirL = sideVec
        .clone()
        .multiplyScalar(-0.75)
        .addScaledVector(outwardNormal, 0.35)
        .addScaledVector(tangent, 0.45)
        .normalize();
      const dirR = sideVec
        .clone()
        .multiplyScalar(0.75)
        .addScaledVector(outwardNormal, 0.35)
        .addScaledVector(tangent, 0.45)
        .normalize();
      const dirK = outwardNormal
        .clone()
        .multiplyScalar(0.85)
        .addScaledVector(tangent, 0.4)
        .normalize();

      const spScale = (1.0 - t * 0.45) * maxHalfWidth * 0.48 * thornLengthMult;
      leftMarginPts.push({ pos: pLeft, dir: dirL, scale: spScale });
      rightMarginPts.push({ pos: pRight, dir: dirR, scale: spScale });
      if (i % 2 === 0) {
        dorsalKeelPts.push({ pos: pKeel, dir: dirK, scale: spScale * 0.9 });
      }
    }

    for (let j = 0; j <= ringCols; j++) {
      const [sx, sy] = sectionOffsets[j];
      const vx = pt.x + sideVec.x * sx + outwardNormal.x * sy;
      const vy = pt.y + sideVec.y * sx + outwardNormal.y * sy;
      const vz = pt.z + sideVec.z * sx + outwardNormal.z * sy;

      const idx = i * (ringCols + 1) + j;
      positions[idx * 3] = vx;
      positions[idx * 3 + 1] = vy;
      positions[idx * 3 + 2] = vz;
      uvs[idx * 2] = j / ringCols;
      uvs[idx * 2 + 1] = t;

      if (t < 0.28) {
        tmpCol.copy(cBase).lerp(cMid, t / 0.28);
      } else {
        tmpCol.copy(cMid).lerp(cTip, (t - 0.28) / 0.72);
      }
      if (j === 0 || j === 3 || j === 7) {
        tmpCol.lerp(cTip, 0.25);
      }
      const jitter = (rand() - 0.5) * 0.04;
      colors[idx * 3] = THREE.MathUtils.clamp(tmpCol.r + jitter, 0, 1);
      colors[idx * 3 + 1] = THREE.MathUtils.clamp(tmpCol.g + jitter, 0, 1);
      colors[idx * 3 + 2] = THREE.MathUtils.clamp(tmpCol.b + jitter, 0, 1);
    }
  }

  for (let i = 0; i < tubularSegs; i++) {
    for (let j = 0; j < ringCols; j++) {
      const a = i * (ringCols + 1) + j;
      const b = (i + 1) * (ringCols + 1) + j;
      const c = (i + 1) * (ringCols + 1) + (j + 1);
      const d = i * (ringCols + 1) + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const bladeGeo = new THREE.BufferGeometry();
  bladeGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  bladeGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  bladeGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  bladeGeo.setIndex(indices);
  bladeGeo.computeVertexNormals();
  outGeos.push(ensureStandardAttributes(bladeGeo));

  if (thornDensity > 0.05) {
    const allSpineNodes = [...leftMarginPts, ...rightMarginPts, ...dorsalKeelPts];
    for (let s = 0; s < allSpineNodes.length; s++) {
      const node = allSpineNodes[s];
      const spLen = Math.max(0.035, node.scale * (0.85 + rand() * 0.35));
      const spR = Math.max(0.008, spLen * 0.22);

      const cone = new THREE.ConeGeometry(spR, spLen, 4, 1);
      cone.translate(0, spLen * 0.45, 0);
      const q = new THREE.Quaternion().setFromUnitVectors(upVec, node.dir);
      const m = new THREE.Matrix4().makeRotationFromQuaternion(q);
      m.setPosition(node.pos);
      cone.applyMatrix4(m);
      const cStd = ensureStandardAttributes(cone);
      colorizeGeometryGradient(cStd, colTip, colSpine, rand, 0.04);
      outGeos.push(cStd);
    }
  }

  return outGeos;
}

/**
 * Builds a single contoured 3D leaf blade with custom lobe modulation, midrib fold,
 * and an embedded basal petiole collar so it never floats or attaches by a zero-width vertex.
 */
function buildCustomContouredLeaf(
  len: number,
  widthRatio: number,
  lobeCount: number,
  bend: number,
  colMain: string,
  colTip: string,
  rand: () => number
): THREE.BufferGeometry {
  const rows = 7;
  const maxW = len * THREE.MathUtils.clamp(widthRatio, 0.25, 1.1);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let r = 0; r <= rows; r++) {
    const v = r / rows;
    const env =
      r === 0
        ? 0.16
        : r === rows
        ? 0.01
        : Math.max(0.14, Math.sin(Math.pow(v, 0.68) * Math.PI));
    const lobeWave =
      lobeCount > 1 && r > 0 && r < rows
        ? 0.78 + 0.22 * Math.sin(v * Math.PI * lobeCount)
        : 1.0;
    const halfW = maxW * 0.5 * env * lobeWave;
    // Start slightly below 0 (-0.08 * len) so the petiole base embeds deeply into the branch/cushion
    const y = (v - 0.08) * len;
    const archZ = -Math.pow(v, 1.65) * len * bend * 0.45;
    const foldZ = halfW * 0.24;

    positions.push(
      -halfW, y, archZ + foldZ,
      0, y, archZ - halfW * 0.08,
      halfW, y, archZ + foldZ
    );
    uvs.push(0, v, 0.5, v, 1, v);

    if (r < rows) {
      const rs = r * 3;
      const nr = (r + 1) * 3;
      indices.push(rs, rs + 1, nr + 1, rs, nr + 1, nr);
      indices.push(rs + 1, rs + 2, nr + 2, rs + 1, nr + 2, nr + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const std = ensureStandardAttributes(geo);
  colorizeGeometryGradient(std, colMain, colTip, rand, 0.06);
  return std;
}

/**
 * Builds a 3D double-curved cupped lotus/rose petal that swells outward at the belly
 * and cups inward toward the top (unlike flat triangles!), with optional dorsal bristles.
 */
function buildSculptedCuppedPetal(
  height: number,
  maxWidth: number,
  bellySpread: number,
  tipInwardCup: number,
  colBase: string,
  colMid: string,
  colTip: string,
  rand: () => number
): THREE.BufferGeometry {
  const rows = 9;
  const cols = 4;
  const positions: number[] = [];
  const colors: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const cBase = new THREE.Color(colBase);
  const cMid = new THREE.Color(colMid);
  const cTip = new THREE.Color(colTip);
  const tmpCol = new THREE.Color();

  for (let r = 0; r <= rows; r++) {
    const v = r / rows;
    // Spoon-shaped width envelope: wide in the middle-upper part, pointed tip at v=1
    const wEnv =
      v === 1.0
        ? 0.005
        : Math.max(0.18, Math.sin(Math.pow(v, 0.65) * Math.PI) * (1.0 - Math.pow(v, 3.0) * 0.25));
    const halfW = maxWidth * 0.5 * wEnv;

    // Radial profile z(v): swells outward to bellySpread at v=0.45, then curves inward by tipInwardCup at v=1.0
    const bellyCurve = Math.sin(v * Math.PI) * bellySpread;
    const tipCurve = Math.pow(v, 1.35) * tipInwardCup;
    const centerZ = bellyCurve + tipCurve;
    const centerY = v * height * (1.0 - Math.max(0, -tipInwardCup / height) * 0.15);

    for (let c = 0; c <= cols; c++) {
      const u = c / cols;
      const s = (u - 0.5) * 2; // -1 .. +1
      const x = s * halfW;
      // Transverse cupping so the petal wraps around the bud circumference
      const cupZ = -Math.pow(s, 2) * halfW * 0.45;
      const z = centerZ + cupZ;

      positions.push(x, centerY, z);
      uvs.push(u, v);

      if (v < 0.35) {
        tmpCol.copy(cBase).lerp(cMid, v / 0.35);
      } else {
        tmpCol.copy(cMid).lerp(cTip, (v - 0.35) / 0.65);
      }
      // Subtle vein highlight along midrib and rim
      if (Math.abs(s) > 0.75) tmpCol.lerp(cTip, 0.25);
      const jit = (rand() - 0.5) * 0.03;
      colors.push(
        THREE.MathUtils.clamp(tmpCol.r + jit, 0, 1),
        THREE.MathUtils.clamp(tmpCol.g + jit, 0, 1),
        THREE.MathUtils.clamp(tmpCol.b + jit, 0, 1)
      );
    }
  }

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = r * (cols + 1) + c;
      const b = (r + 1) * (cols + 1) + c;
      const d = (r + 1) * (cols + 1) + (c + 1);
      const e = r * (cols + 1) + (c + 1);
      indices.push(a, e, b, b, e, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return ensureStandardAttributes(geo);
}

/**
 * Builds a complete, watertight 3D Lotus / Crimson Bud / Flower Corolla ("Capullo Carmesí Trenzado")
 * with:
 *  - A welded woody/fleshy receptacle cup at (0,0,0) that seats directly onto the stem tip (ZERO gap!)
 *  - Spiny outer calyx bracts/sepals hugging the base of the bud
 *  - 3 concentric whorls of 3D cupped petals that curve around an inner glowing core
 */
function buildSculptedFlowerCorollaOrBud(
  el: CustomBotanicalElement,
  scale: number,
  colStem: string,
  colMain: string,
  colTip: string,
  colFlower: string,
  densityMult: number,
  rand: () => number
): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const cupDepth = THREE.MathUtils.clamp(el.cupDepth ?? 0.45, 0.05, 0.95);
  const openness = THREE.MathUtils.clamp(el.petalOpenness ?? (1.0 - cupDepth * 0.65), 0, 1);
  const budH = scale * 1.15;
  const budMaxR = scale * 0.62;

  // Choose vivid crimson/floral colors for the petals
  const cMainObj = new THREE.Color(colMain);
  const cFlowObj = new THREE.Color(colFlower);
  const hslM = { h: 0, s: 0, l: 0 };
  const hslF = { h: 0, s: 0, l: 0 };
  cMainObj.getHSL(hslM);
  cFlowObj.getHSL(hslF);
  const vividPetalMid = hslF.s >= hslM.s - 0.05 ? colFlower : colMain;
  const vividPetalTip = colTip;
  const darkPetalBase =
    '#' +
    new THREE.Color(vividPetalMid)
      .multiplyScalar(0.35)
      .lerp(new THREE.Color(colStem), 0.35)
      .getHexString();

  // 1. Welded Receptacle Base Cup (sits at y = -budH * 0.14 .. +budH * 0.22 so the stem tip penetrates deep inside it!)
  const recep = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.001, -budH * 0.14),
      new THREE.Vector2(budMaxR * 0.28, -budH * 0.06),
      new THREE.Vector2(budMaxR * 0.5, budH * 0.08),
      new THREE.Vector2(budMaxR * 0.44, budH * 0.18),
      new THREE.Vector2(0.001, budH * 0.22),
    ],
    Math.max(8, Math.round(12 * densityMult))
  );
  const recepStd = ensureStandardAttributes(recep);
  colorizeGeometryGradient(recepStd, colStem, darkPetalBase, rand, 0.04);
  parts.push(recepStd);

  // 2. Inner Glowing Ovule / Core Bulb nestled inside the petals
  const coreBulb = new THREE.IcosahedronGeometry(budMaxR * 0.36, 2);
  coreBulb.scale(0.82 + openness * 0.25, 1.35 - openness * 0.55, 0.82 + openness * 0.25);
  coreBulb.translate(0, budH * (0.42 - openness * 0.16), 0);
  const coreStd = ensureStandardAttributes(coreBulb);
  colorizeGeometryGradient(coreStd, vividPetalMid, vividPetalTip, rand, 0.05);
  parts.push(coreStd);

  // 3. Three Concentric Whorls of 3D Cupped Petals (Inner, Middle, Outer) + Basal Sepals
  const baseCount = Math.max(6, Math.min(12, el.lobeCount || 8));
  const bellyScale = THREE.MathUtils.lerp(1.05, 0.52, openness);
  const whorls = [
    // Whorl 0: Innermost tightly-cupped petals enclosing the core (hinge open with openness)
    {
      count: baseCount,
      radiusOffset: budMaxR * THREE.MathUtils.lerp(0.13, 0.21, openness),
      yOffset: budH * THREE.MathUtils.lerp(0.08, 0.06, openness),
      pHeight: budH * 0.88,
      pWidth: budMaxR * 0.58,
      belly: budMaxR * 0.38 * bellyScale,
      tipCup: THREE.MathUtils.lerp(-budMaxR * (0.30 + cupDepth * 0.22), budMaxR * 0.16, openness),
      tiltRad: THREE.MathUtils.lerp(0.02, 0.62, openness),
      phase: 0,
      cBase: darkPetalBase,
      cMid: vividPetalMid,
      cTop: vividPetalTip,
    },
    // Whorl 1: Middle lush overlapping petals
    {
      count: baseCount + 2,
      radiusOffset: budMaxR * THREE.MathUtils.lerp(0.20, 0.30, openness),
      yOffset: budH * 0.04,
      pHeight: budH * 0.92,
      pWidth: budMaxR * 0.66,
      belly: budMaxR * 0.46 * bellyScale,
      tipCup: THREE.MathUtils.lerp(-budMaxR * (0.14 + cupDepth * 0.16), budMaxR * 0.26, openness),
      tiltRad: THREE.MathUtils.lerp(0.08, 1.02, openness),
      phase: Math.PI / baseCount,
      cBase: darkPetalBase,
      cMid: vividPetalMid,
      cTop: vividPetalTip,
    },
    // Whorl 2: Outer protective bracts/petals with darker base
    {
      count: baseCount + 2,
      radiusOffset: budMaxR * THREE.MathUtils.lerp(0.25, 0.34, openness),
      yOffset: 0.0,
      pHeight: budH * 0.78,
      pWidth: budMaxR * 0.54,
      belly: budMaxR * 0.48 * bellyScale,
      tipCup: THREE.MathUtils.lerp(-budMaxR * 0.04 * cupDepth, budMaxR * 0.32, openness),
      tiltRad: THREE.MathUtils.lerp(0.14, 1.32, openness),
      phase: 0.35,
      cBase: colStem,
      cMid: darkPetalBase,
      cTop: vividPetalMid,
    },
  ];

  for (const w of whorls) {
    for (let i = 0; i < w.count; i++) {
      const ang = (i / w.count) * Math.PI * 2 + w.phase + (rand() - 0.5) * 0.08;
      const petal = buildSculptedCuppedPetal(
        w.pHeight * (0.94 + rand() * 0.1),
        w.pWidth * (0.94 + rand() * 0.12),
        w.belly,
        w.tipCup,
        w.cBase,
        w.cMid,
        w.cTop,
        rand
      );
      petal.rotateX(w.tiltRad);
      petal.translate(0, w.yOffset, w.radiusOffset);
      petal.rotateY(ang);
      parts.push(petal);
    }
  }

  // 4. Outer Calyx Spines / Bristles embedded into the lower bud & receptacle
  const spineCount = Math.max(8, Math.round(14 * (0.5 + (el.thornDensity ?? 0.4))));
  for (let s = 0; s < spineCount; s++) {
    const ang = s * 2.39996323;
    const hFrac = (s / spineCount) * 0.5;
    // Start inside the bud surface so calyx spines never float!
    const rAtH = budMaxR * (0.24 + Math.sin(hFrac * Math.PI) * 0.32);
    const yAtH = budH * (0.04 + hFrac * THREE.MathUtils.lerp(0.58, 0.22, openness));
    const spLen = budMaxR * (0.28 + rand() * 0.22);

    const cone = new THREE.ConeGeometry(spLen * 0.16, spLen, 4, 1);
    cone.translate(0, spLen * 0.35, 0);
    const dir = new THREE.Vector3(
      Math.sin(ang) * THREE.MathUtils.lerp(0.75, 0.96, openness),
      THREE.MathUtils.lerp(0.65, 0.18, openness),
      Math.cos(ang) * THREE.MathUtils.lerp(0.75, 0.96, openness)
    ).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    const m = new THREE.Matrix4().makeRotationFromQuaternion(q);
    m.setPosition(Math.sin(ang) * rAtH, yAtH, Math.cos(ang) * rAtH);
    cone.applyMatrix4(m);
    const cStd = ensureStandardAttributes(cone);
    colorizeGeometryGradient(cStd, darkPetalBase, vividPetalTip, rand, 0.04);
    parts.push(cStd);
  }

  // 5. If petalOpenness > 0.20, add central 3D Stamen Filaments & Anthers!
  if (openness > 0.2) {
    const stamenCount = Math.max(6, Math.min(16, baseCount));
    for (let st = 0; st < stamenCount; st++) {
      const sAng = (st / stamenCount) * Math.PI * 2 + 0.2;
      const sSpread = budMaxR * (0.16 + openness * 0.34);
      const sH = budH * (0.48 + openness * 0.18 + (st % 2) * 0.12);
      const sPts = [
        new THREE.Vector3(0, budH * 0.12, 0),
        new THREE.Vector3(Math.cos(sAng) * sSpread * 0.6, budH * 0.42, Math.sin(sAng) * sSpread * 0.6),
        new THREE.Vector3(Math.cos(sAng) * sSpread, sH, Math.sin(sAng) * sSpread),
      ];
      parts.push(
        buildSmoothCurveTube(
          sPts,
          budMaxR * 0.032,
          budMaxR * 0.016,
          6,
          4,
          vividPetalMid,
          vividPetalTip,
          rand,
          0,
          0,
          false
        )
      );
      const tipPos = new THREE.Vector3(Math.cos(sAng) * sSpread, sH, Math.sin(sAng) * sSpread);
      const prevPos = new THREE.Vector3(Math.cos(sAng) * sSpread * 0.6, budH * 0.42, Math.sin(sAng) * sSpread * 0.6);
      const tipTan = tipPos.clone().sub(prevPos).normalize();
      const anther = new THREE.SphereGeometry(budMaxR * 0.046, 8, 8);
      anther.scale(0.8, 1.4, 0.8);
      const qA = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), tipTan);
      anther.applyQuaternion(qA);
      anther.translate(tipPos.x, tipPos.y, tipPos.z);
      const antherStd = ensureStandardAttributes(anther);
      colorizeGeometryGradient(antherStd, vividPetalTip, '#fef08a', rand, 0.03);
      parts.push(antherStd);
    }
  }

  return parts;
}

/**
 * Builds a complete, watertight 3D Sculpted Umbrella / Mushroom / Bioluminescent Spore Dome Cap
 * ("custom_fungi_cap") with:
 *  - A welded sub-cap collar/annulus ring at (0,0,0) that seats directly onto the stalk tip
 *  - A 3D sculpted hemispherical / bell / umbrella dome with ribbed margin
 *  - Radial 3D gill lamellae underneath the dome
 *  - 3D raised contrasting spots/warts across the upper dome surface (like spotted orange/red caps)
 *  - Delicate hanging glowing spore filaments emerging from inside the underside of the cap
 */
function buildSculptedUmbrellaFungiCap(
  el: CustomBotanicalElement,
  scale: number,
  colStalk: string,
  colCapMain: string,
  colCapTip: string,
  colGillOrFilament: string,
  colAccentSpot: string,
  densityMult: number,
  includeHangingFilaments: boolean,
  rand: () => number
): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const capR = Math.max(0.18, scale * 0.78);
  const domeRatio = THREE.MathUtils.clamp(el.capDomeHeight ?? 0.58, 0.25, 1.05);
  const capH = capR * domeRatio;
  const radSegs = Math.max(14, Math.round(24 * Math.min(1.4, densityMult)));
  const ringSegs = Math.max(8, Math.round(12 * Math.min(1.3, densityMult)));

  // 1. Welded Sub-Cap Collar / Annulus Ring at (0,0,0) so the stalk tip is 100% fused into the cap
  const collar = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.001, -capH * 0.22),
      new THREE.Vector2(capR * 0.18, -capH * 0.14),
      new THREE.Vector2(capR * 0.28, -capH * 0.05),
      new THREE.Vector2(capR * 0.16, capH * 0.04),
      new THREE.Vector2(capR * 0.32, capH * 0.12),
      new THREE.Vector2(0.001, capH * 0.16),
    ],
    Math.max(8, Math.round(12 * densityMult))
  );
  const collarStd = ensureStandardAttributes(collar);
  colorizeGeometryGradient(collarStd, colStalk, colCapMain, rand, 0.04);
  parts.push(collarStd);

  // 2. Sculpted 3D Umbrella / Hemispherical Dome Cap
  const vCount = (ringSegs + 1) * (radSegs + 1);
  const positions = new Float32Array(vCount * 3);
  const colors = new Float32Array(vCount * 3);
  const uvs = new Float32Array(vCount * 2);
  const indices: number[] = [];

  const cApex = new THREE.Color(colCapMain);
  const cMid = new THREE.Color(colCapTip);
  const cRim = new THREE.Color(colGillOrFilament).lerp(cMid, 0.58);
  const tmpCol = new THREE.Color();
  const ribCount = Math.max(10, Math.round((el.lobeCount || 12) * 1.5));

  for (let r = 0; r <= ringSegs; r++) {
    const v = r / ringSegs; // 0 = top apex, 1 = outer rim
    const phi = v * Math.PI * 0.54;
    const baseR = Math.sin(phi) * capR;
    // Slight bell/umbrella inflection near the rim
    const baseY = Math.cos(phi) * capH;

    for (let j = 0; j <= radSegs; j++) {
      const u = j / radSegs;
      const theta = u * Math.PI * 2;
      const ribWave = 1.0 + Math.cos(theta * ribCount) * 0.035 * Math.pow(v, 1.4);
      const scallopY = Math.sin(theta * ribCount) * capH * 0.025 * Math.pow(v, 2.0);

      const vx = Math.cos(theta) * baseR * ribWave;
      const vz = Math.sin(theta) * baseR * ribWave;
      const vy = baseY + scallopY;

      const idx = r * (radSegs + 1) + j;
      positions[idx * 3] = vx;
      positions[idx * 3 + 1] = vy;
      positions[idx * 3 + 2] = vz;
      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = 1 - v;

      if (v < 0.55) {
        tmpCol.copy(cApex).lerp(cMid, v / 0.55);
      } else {
        tmpCol.copy(cMid).lerp(cRim, (v - 0.55) / 0.45);
      }
      // Subtle translucent radial gill striation glow toward outer cap margin
      const striationMix = (0.5 + 0.5 * Math.cos(theta * ribCount)) * Math.pow(v, 1.5) * 0.22;
      tmpCol.lerp(cRim, striationMix);
      const jit = (rand() - 0.5) * 0.04;
      colors[idx * 3] = THREE.MathUtils.clamp(tmpCol.r + jit, 0, 1);
      colors[idx * 3 + 1] = THREE.MathUtils.clamp(tmpCol.g + jit, 0, 1);
      colors[idx * 3 + 2] = THREE.MathUtils.clamp(tmpCol.b + jit, 0, 1);
    }
  }

  for (let r = 0; r < ringSegs; r++) {
    for (let j = 0; j < radSegs; j++) {
      const a = r * (radSegs + 1) + j;
      const b = (r + 1) * (radSegs + 1) + j;
      const c = (r + 1) * (radSegs + 1) + (j + 1);
      const d = r * (radSegs + 1) + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const domeGeo = new THREE.BufferGeometry();
  domeGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  domeGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  domeGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  domeGeo.setIndex(indices);
  domeGeo.computeVertexNormals();
  parts.push(ensureStandardAttributes(domeGeo));

  // 3. Radial 3D Underside Gill Lamellae (welded from central collar out to the cap rim)
  const gillCount = Math.max(14, Math.min(32, Math.round((el.gillCount || 22) * Math.min(1.2, densityMult))));
  const cGillInner = new THREE.Color(colStalk).lerp(new THREE.Color(colGillOrFilament), 0.55);
  const cGillOuter = new THREE.Color(colCapTip);

  for (let g = 0; g < gillCount; g++) {
    const gAng = (g / gillCount) * Math.PI * 2;
    const cosA = Math.cos(gAng);
    const sinA = Math.sin(gAng);
    const rIn = capR * 0.14;
    const rOut = capR * 0.94;
    const rMid = (rIn + rOut) * 0.5;

    const yTopIn = capH * 0.18;
    const yTopMid = capH * 0.52;
    const yTopOut = -capH * 0.04;
    const yBotIn = -capH * 0.04;
    const yBotMid = capH * 0.06;

    const gVerts = new Float32Array([
      cosA * rIn, yBotIn, sinA * rIn,
      cosA * rIn, yTopIn, sinA * rIn,
      cosA * rMid, yTopMid, sinA * rMid,
      cosA * rMid, yBotMid, sinA * rMid,
      cosA * rOut, yTopOut, sinA * rOut,
    ]);
    const gGeo = new THREE.BufferGeometry();
    gGeo.setAttribute('position', new THREE.BufferAttribute(gVerts, 3));
    gGeo.setIndex([0, 1, 2, 0, 2, 3, 3, 2, 4, 0, 2, 1, 0, 3, 2, 3, 4, 2]);
    gGeo.computeVertexNormals();
    const gStd = ensureStandardAttributes(gGeo);
    colorizeGeometryGradient(gStd, cGillInner, cGillOuter, rand, 0.03);
    parts.push(gStd);
  }

  // 4. 3D Raised Contrasting Spots / Warts on the Dome Top (like the dark spots on glowing orange domes!)
  const spotDensity = el.capSpotDensity ?? 0.65;
  if (spotDensity > 0.08) {
    const spotCount = Math.max(8, Math.min(26, Math.round(18 * spotDensity * Math.min(1.3, densityMult))));
    const golden = 2.39996323;
    for (let s = 0; s < spotCount; s++) {
      const u = (s + 0.4) / spotCount;
      const phi = Math.sqrt(u) * Math.PI * 0.46;
      const theta = s * golden + (rand() - 0.5) * 0.2;
      const sr = Math.sin(phi) * capR * 0.99;
      const sy = Math.cos(phi) * capH * 0.99;
      const sx = Math.cos(theta) * sr;
      const sz = Math.sin(theta) * sr;

      const wartSize = capR * (0.065 + (1 - u * 0.4) * 0.055) * (0.8 + rand() * 0.4);
      const wart = new THREE.IcosahedronGeometry(wartSize, 1);
      wart.scale(1.15, 0.42, 1.15);

      const surfNormal = new THREE.Vector3(
        Math.cos(theta) * Math.sin(phi),
        Math.cos(phi),
        Math.sin(theta) * Math.sin(phi)
      ).normalize();
      const qWart = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), surfNormal);
      const mWart = new THREE.Matrix4().makeRotationFromQuaternion(qWart);
      mWart.setPosition(sx, sy, sz);
      wart.applyMatrix4(mWart);

      const wartStd = ensureStandardAttributes(wart);
      colorizeGeometryGradient(wartStd, colStalk, colAccentSpot, rand, 0.04);
      parts.push(wartStd);
    }
  }

  // 5. Delicate Glowing Spore Filaments / Tentacles hanging directly from inside the underside of the cap!
  if (includeHangingFilaments && el.hangingElement !== 'none') {
    const strandCount = Math.max(5, Math.min(14, Math.round((el.filamentCount || 10) * 0.55)));
    const filLenMult = THREE.MathUtils.clamp(el.filamentLength ?? 1.0, 0.4, 2.2);
    for (let f = 0; f < strandCount; f++) {
      const fAng = (f / strandCount) * Math.PI * 2 + (rand() - 0.5) * 0.25;
      const fRad = capR * (0.32 + (f % 3) * 0.18);
      // Start INSIDE the underside of the dome so it is 100% physically fused to the cap!
      const startY = Math.cos((fRad / capR) * Math.PI * 0.5) * capH * 0.55;
      const sx = Math.cos(fAng) * fRad;
      const sz = Math.sin(fAng) * fRad;
      const dropH = capR * (0.85 + rand() * 0.95) * filLenMult;
      const sway = (rand() - 0.5) * capR * 0.14;
      const outCurl = capR * (0.06 + (f % 2) * 0.05);

      const fPts = [
        new THREE.Vector3(sx, startY, sz),
        new THREE.Vector3(sx + Math.cos(fAng) * outCurl + sway * 0.5, startY - dropH * 0.34, sz + Math.sin(fAng) * outCurl - sway * 0.4),
        new THREE.Vector3(sx + sway * 0.8 - Math.cos(fAng) * outCurl * 0.4, startY - dropH * 0.72, sz + sway * 0.5 - Math.sin(fAng) * outCurl * 0.4),
        new THREE.Vector3(sx + Math.cos(fAng) * outCurl * 0.5 + sway, startY - dropH, sz + Math.sin(fAng) * outCurl * 0.5 + sway * 0.5),
      ];
      parts.push(
        buildSmoothCurveTube(
          fPts,
          capR * 0.022,
          capR * 0.006,
          9,
          4,
          colGillOrFilament,
          colAccentSpot || colCapTip,
          rand,
          0,
          0,
          true
        )
      );

      // Luminous spore droplet at the tip of the hanging filament
      const drop = new THREE.IcosahedronGeometry(capR * 0.032, 0);
      drop.scale(0.85, 1.45, 0.85);
      drop.translate(sx + sway, startY - dropH, sz + sway * 0.5);
      const dropStd = ensureStandardAttributes(drop);
      colorizeGeometryGradient(dropStd, colGillOrFilament, colCapTip, rand, 0.03);
      parts.push(dropStd);
    }
  }

  return parts;
}

/**
 * Builds a solid, organically sculpted multi-lobed 3D foliage pillow/cushion
 * that welds onto a bonsai branch tip and holds the outer leaves so there are ZERO floating triangles.
 */
function buildSculptedCloudCushionCore(
  radiusX: number,
  heightY: number,
  radiusZ: number,
  colBottom: string,
  colMid: string,
  colTop: string,
  detailLevel: number,
  rand: () => number
): THREE.BufferGeometry {
  // Use indexed SphereGeometry (NOT non-indexed IcosahedronGeometry) so computeVertexNormals() produces smooth organic shading!
  const wSegs = detailLevel >= 1.1 ? 26 : 18;
  const hSegs = detailLevel >= 1.1 ? 18 : 12;
  const geo = new THREE.SphereGeometry(1.0, wSegs, hSegs);
  const pos = geo.attributes.position;
  const seedPhase = rand() * Math.PI * 2;

  // Guarantee fluffy proportional height so bonsai cloud cushions never flatten into thin pancakes
  const effHeightY = Math.max(Math.max(radiusX, radiusZ) * 0.44, heightY);

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const theta = Math.atan2(z, x);
    // Multi-lobed cloud silhouette
    const lobeMod =
      1.0 +
      0.16 * Math.sin(theta * 5 + seedPhase) +
      0.1 * Math.cos(theta * 3 - seedPhase * 0.7) +
      0.08 * Math.sin(y * 4.5 + theta * 2);

    // Gently sculpted bonsai cushion underside + full lush domed crown top
    const verticalScale = y < 0 ? effHeightY * 0.62 : effHeightY * 1.05;
    x *= radiusX * lobeMod;
    z *= radiusZ * lobeMod;
    y = y * verticalScale + effHeightY * 0.16;

    pos.setXYZ(i, x, y, z);
  }

  geo.computeVertexNormals();
  const std = ensureStandardAttributes(geo);

  // Rich 3-stop vertical gradient (dark crimson underside -> mid -> bright scarlet top)
  const pAttr = std.attributes.position;
  std.computeBoundingBox();
  const minY = std.boundingBox ? std.boundingBox.min.y : -heightY;
  const maxY = std.boundingBox ? std.boundingBox.max.y : heightY;
  const spanY = Math.max(0.01, maxY - minY);

  const cBot = new THREE.Color(colBottom);
  const cMid = new THREE.Color(colMid);
  const cTop = new THREE.Color(colTop);
  const tmp = new THREE.Color();
  const colors = new Float32Array(pAttr.count * 3);

  for (let i = 0; i < pAttr.count; i++) {
    const t = THREE.MathUtils.clamp((pAttr.getY(i) - minY) / spanY, 0, 1);
    if (t < 0.45) {
      tmp.copy(cBot).lerp(cMid, t / 0.45);
    } else {
      tmp.copy(cMid).lerp(cTop, (t - 0.45) / 0.55);
    }
    const jit = (rand() - 0.5) * 0.04;
    colors[i * 3] = THREE.MathUtils.clamp(tmp.r + jit, 0, 1);
    colors[i * 3 + 1] = THREE.MathUtils.clamp(tmp.g + jit, 0, 1);
    colors[i * 3 + 2] = THREE.MathUtils.clamp(tmp.b + jit, 0, 1);
  }
  std.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return std;
}

/**
 * Computes an iridescent multi-hue color shift so each bubble/floret/tip in an umbel or crown
 * reflects a rich spectrum (coral-orange, magenta-pink, cyan-blue, gold, violet) instead of flat beige.
 */
function computeIridescentSpectrumColor(
  baseColorHex: string,
  secondaryColorHex: string,
  accentColorHex: string,
  rayIndex: number,
  totalRays: number,
  iridescentShift: number,
  dir: THREE.Vector3
): { colCore: string; colOuter: string; colHighlight: string } {
  const shiftAmt = THREE.MathUtils.clamp(iridescentShift, 0, 1);
  const cBase = new THREE.Color(baseColorHex || '#f97316');
  const cSec = new THREE.Color(secondaryColorHex || '#ec4899');
  const cAcc = new THREE.Color(accentColorHex || '#38bdf8');

  const hslB = { h: 0, s: 0, l: 0 };
  cBase.getHSL(hslB);
  // If input color was accidentally washed out (low saturation), boost it into vibrant coral-amber
  if (hslB.s < 0.35) {
    cBase.setHSL(0.06, 0.86, 0.58);
  }

  const palette = [
    cBase,
    cSec,
    cAcc,
    new THREE.Color('#fb923c'), // Warm Coral Orange
    new THREE.Color('#f472b6'), // Iridescent Rose Pink
    new THREE.Color('#38bdf8'), // Prismatic Cyan Blue
    new THREE.Color('#c084fc'), // Violet Opal
    new THREE.Color('#facc15'), // Golden Amber
  ];

  const spatialPhase =
    (dir.x * 0.65 + dir.y * 0.55 - dir.z * 0.45 + 1.5) * 1.4 +
    (rayIndex / Math.max(1, totalRays)) * 2.5;
  const idxA = Math.abs(Math.floor(spatialPhase * 2.3)) % palette.length;
  const idxB = (idxA + 2) % palette.length;
  const frac = (spatialPhase * 2.3) - Math.floor(spatialPhase * 2.3);

  const specA = cBase.clone().lerp(palette[idxA], shiftAmt * 0.85);
  const specB = cSec.clone().lerp(palette[idxB], shiftAmt * 0.9);
  const colCore = '#' + specA.clone().lerp(specB, frac * 0.5).getHexString();
  const colOuter = '#' + specB.clone().lerp(new THREE.Color('#e0f2fe'), 0.28 * shiftAmt).getHexString();
  const colHighlight =
    '#' +
    specA
      .clone()
      .lerp(new THREE.Color('#ffffff'), 0.52)
      .getHexString();

  return { colCore, colOuter, colHighlight };
}

/**
 * Builds a single AI-Synthesized Micro-Part at the tip of a ray, pedicel, or branchlet:
 * - 'iridescent_bubble': Translucent glassy bubble sphere + inner nucleus + 2-3 satellite micro-bubbles
 * - 'dewy_droplet': Elongated tear/nectar drop with bright specular crown
 * - 'micro_floret_star': 5-6 pointed star floret with central stamen dot
 * - 'cupped_bell_calyx': Hanging miniature bell/cup flower with protruding clapper
 * - 'faceted_crystal_gem': Double-terminated hexagonal crystal prism
 * - 'spotted_spore_dome': Miniature umbrella dome cap
 * - 'lanceolate_blade': Pointed bract/leaf tip
 */
function buildSynthesizedTipPrimitive(
  primitiveType: string,
  tipRadius: number,
  pos: THREE.Vector3,
  dir: THREE.Vector3,
  colCore: string,
  colOuter: string,
  colHighlight: string,
  densityMult: number,
  rand: () => number,
  openness = 0.72
): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const upVec = new THREE.Vector3(0, 1, 0);
  const qAlign = new THREE.Quaternion().setFromUnitVectors(upVec, dir.clone().normalize());
  const matAlign = new THREE.Matrix4().makeRotationFromQuaternion(qAlign);
  matAlign.setPosition(pos.x, pos.y, pos.z);

  if (primitiveType === 'iridescent_bubble' || primitiveType === 'dewy_droplet') {
    const isDroplet = primitiveType === 'dewy_droplet';
    const detail = densityMult >= 0.95 ? 2 : 1;
    // 1. Main Glassy Bubble / Dewy Sphere welded onto the ray tip
    const mainSphere = new THREE.IcosahedronGeometry(tipRadius, detail);
    if (isDroplet) {
      mainSphere.scale(0.84, 1.32, 0.84);
      mainSphere.translate(0, tipRadius * 0.35, 0);
    } else {
      mainSphere.translate(0, tipRadius * 0.55, 0);
    }
    mainSphere.applyMatrix4(matAlign);
    const mainStd = ensureStandardAttributes(mainSphere);
    colorizeGeometryGradient(mainStd, colCore, colOuter, rand, 0.05);
    parts.push(mainStd);

    // 2. Inner Luminous Nucleus / Refracting Core inside the bubble
    const innerCore = new THREE.IcosahedronGeometry(tipRadius * 0.48, 0);
    innerCore.translate(0, tipRadius * (isDroplet ? 0.25 : 0.45), 0);
    innerCore.applyMatrix4(matAlign);
    const coreStd = ensureStandardAttributes(innerCore);
    colorizeGeometryGradient(coreStd, colHighlight, colCore, rand, 0.02);
    parts.push(coreStd);

    // 3. Satellite Micro-Bubbles / Dew Pearls clustered directly on the main bubble surface (welded!)
    const satCount = isDroplet ? 1 : 2 + (rand() > 0.45 ? 1 : 0);
    for (let s = 0; s < satCount; s++) {
      const satAng = s * 2.39996 + rand() * 0.8;
      const satElev = 0.25 + rand() * 0.95;
      const satR = tipRadius * (0.28 + rand() * 0.22);
      const dist = tipRadius * 0.86; // Welded into the outer shell of the main bubble
      const localOffset = new THREE.Vector3(
        Math.cos(satAng) * Math.sin(satElev) * dist,
        tipRadius * 0.55 + Math.cos(satElev) * dist,
        Math.sin(satAng) * Math.sin(satElev) * dist
      );
      const satGeo = new THREE.IcosahedronGeometry(satR, detail > 1 ? 1 : 0);
      satGeo.translate(localOffset.x, localOffset.y, localOffset.z);
      satGeo.applyMatrix4(matAlign);
      const satStd = ensureStandardAttributes(satGeo);
      colorizeGeometryGradient(satStd, colOuter, colHighlight, rand, 0.04);
      parts.push(satStd);
    }
    return parts;
  }

  if (primitiveType === 'micro_floret_star') {
    const petalCount = 5;
    const op = THREE.MathUtils.clamp(openness, 0, 1);
    const centerDisk = new THREE.IcosahedronGeometry(tipRadius * 0.42, 1);
    centerDisk.scale(1.0, 0.55, 1.0);
    centerDisk.applyMatrix4(matAlign);
    const diskStd = ensureStandardAttributes(centerDisk);
    colorizeGeometryGradient(diskStd, colCore, colHighlight, rand, 0.03);
    parts.push(diskStd);

    for (let p = 0; p < petalCount; p++) {
      const pAng = (p / petalCount) * Math.PI * 2;
      const petal = buildCustomContouredLeaf(
        tipRadius * 1.45,
        0.52,
        1,
        THREE.MathUtils.lerp(-0.18, 0.42, op),
        colCore,
        colOuter,
        rand
      );
      const mLocal = new THREE.Matrix4()
        .makeRotationY(pAng)
        .multiply(new THREE.Matrix4().makeRotationX(THREE.MathUtils.lerp(0.18, 1.28, op)));
      petal.applyMatrix4(mLocal);
      petal.applyMatrix4(matAlign);
      parts.push(petal);
    }
    return parts;
  }

  if (primitiveType === 'cupped_bell_calyx') {
    const op = THREE.MathUtils.clamp(openness, 0, 1);
    const bellH = tipRadius * 2.1;
    const bellR = tipRadius * 1.15;
    const mouthFlare = THREE.MathUtils.lerp(0.45, 1.32, op);
    const waistFlare = THREE.MathUtils.lerp(0.55, 0.95, op);
    const bellLathe = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.001, 0),
        new THREE.Vector2(bellR * 0.35, bellH * 0.18),
        new THREE.Vector2(bellR * 0.72 * waistFlare, bellH * 0.55),
        new THREE.Vector2(bellR * 0.68 * waistFlare, bellH * 0.82),
        new THREE.Vector2(bellR * mouthFlare, bellH * 1.0),
      ],
      8
    );
    bellLathe.applyMatrix4(matAlign);
    const bellStd = ensureStandardAttributes(bellLathe);
    colorizeGeometryGradient(bellStd, colCore, colOuter, rand, 0.04);
    parts.push(bellStd);

    // Glowing clapper stamen inside the bell
    const clapper = new THREE.IcosahedronGeometry(tipRadius * 0.36, 0);
    clapper.scale(0.8, 1.6, 0.8);
    clapper.translate(0, bellH * 0.95, 0);
    clapper.applyMatrix4(matAlign);
    const clapStd = ensureStandardAttributes(clapper);
    colorizeGeometryGradient(clapStd, colHighlight, colOuter, rand, 0.03);
    parts.push(clapStd);
    return parts;
  }

  if (primitiveType === 'faceted_crystal_gem') {
    const gemH = tipRadius * 2.4;
    const gemR = tipRadius * 0.75;
    const gem = new THREE.ConeGeometry(gemR, gemH, 6, 1);
    gem.translate(0, gemH * 0.42, 0);
    gem.applyMatrix4(matAlign);
    const gemStd = ensureStandardAttributes(gem);
    colorizeGeometryGradient(gemStd, colCore, colHighlight, rand, 0.03);
    parts.push(gemStd);
    return parts;
  }

  if (primitiveType === 'scifi_plasma_orb') {
    const detail = densityMult >= 0.9 ? 2 : 1;
    const orb = new THREE.IcosahedronGeometry(tipRadius * 1.05, detail);
    orb.translate(0, tipRadius * 0.65, 0);
    orb.applyMatrix4(matAlign);
    const orbStd = ensureStandardAttributes(orb);
    colorizeGeometryGradient(orbStd, colCore, colHighlight, rand, 0.04);
    parts.push(orbStd);

    // Two intersecting orbital energy rings around the plasma orb
    for (let r = 0; r < 2; r++) {
      const ring = new THREE.TorusGeometry(tipRadius * 1.38, tipRadius * 0.09, 6, 16);
      ring.rotateX(r === 0 ? 0.65 : -0.65);
      ring.rotateZ(r === 0 ? 0.4 : -0.4);
      ring.translate(0, tipRadius * 0.65, 0);
      ring.applyMatrix4(matAlign);
      const ringStd = ensureStandardAttributes(ring);
      colorizeGeometryGradient(ringStd, colOuter, colHighlight, rand, 0.02);
      parts.push(ringStd);
    }
    return parts;
  }

  if (primitiveType === 'spiked_seed_burr') {
    const burrCore = new THREE.IcosahedronGeometry(tipRadius * 0.85, 1);
    burrCore.translate(0, tipRadius * 0.6, 0);
    burrCore.applyMatrix4(matAlign);
    const burrStd = ensureStandardAttributes(burrCore);
    colorizeGeometryGradient(burrStd, colCore, colOuter, rand, 0.04);
    parts.push(burrStd);

    const spikeCount = 12;
    const golden = 2.39996323;
    for (let s = 0; s < spikeCount; s++) {
      const v = (s + 0.5) / spikeCount;
      const phi = Math.acos(1 - 2 * v);
      const theta = s * golden;
      const sx = Math.sin(phi) * Math.cos(theta);
      const sy = Math.cos(phi);
      const sz = Math.sin(phi) * Math.sin(theta);
      const spCone = new THREE.ConeGeometry(tipRadius * 0.16, tipRadius * 0.95, 4, 1);
      spCone.translate(0, tipRadius * 0.45, 0);
      const qSp = new THREE.Quaternion().setFromUnitVectors(
        upVec,
        new THREE.Vector3(sx, sy, sz).normalize()
      );
      const mSp = new THREE.Matrix4().makeRotationFromQuaternion(qSp);
      mSp.setPosition(sx * tipRadius * 0.65, tipRadius * 0.6 + sy * tipRadius * 0.65, sz * tipRadius * 0.65);
      spCone.applyMatrix4(mSp);
      spCone.applyMatrix4(matAlign);
      const spStd = ensureStandardAttributes(spCone);
      colorizeGeometryGradient(spStd, colOuter, colHighlight, rand, 0.03);
      parts.push(spStd);
    }
    return parts;
  }

  if (primitiveType === 'winged_helicoid_seed') {
    const nut = new THREE.IcosahedronGeometry(tipRadius * 0.58, 1);
    nut.scale(0.85, 1.25, 0.7);
    nut.translate(0, tipRadius * 0.35, 0);
    nut.applyMatrix4(matAlign);
    const nutStd = ensureStandardAttributes(nut);
    colorizeGeometryGradient(nutStd, colCore, colOuter, rand, 0.04);
    parts.push(nutStd);

    for (const side of [-1, 1]) {
      const wing = buildCustomContouredLeaf(
        tipRadius * 2.3,
        0.48,
        1,
        0.22,
        colOuter,
        colHighlight,
        rand
      );
      const mW = new THREE.Matrix4()
        .makeTranslation(0, tipRadius * 0.35, 0)
        .multiply(new THREE.Matrix4().makeRotationZ(side * 0.68))
        .multiply(new THREE.Matrix4().makeRotationY(side * 0.25));
      wing.applyMatrix4(mW);
      wing.applyMatrix4(matAlign);
      parts.push(wing);
    }
    return parts;
  }

  if (primitiveType === 'crowned_pomegranate_pod') {
    const pod = new THREE.IcosahedronGeometry(tipRadius * 0.95, 2);
    pod.scale(1.0, 1.12, 1.0);
    pod.translate(0, tipRadius * 0.75, 0);
    pod.applyMatrix4(matAlign);
    const podStd = ensureStandardAttributes(pod);
    colorizeGeometryGradient(podStd, colCore, colOuter, rand, 0.04);
    parts.push(podStd);

    const teeth = 6;
    for (let t = 0; t < teeth; t++) {
      const tAng = (t / teeth) * Math.PI * 2;
      const tooth = new THREE.ConeGeometry(tipRadius * 0.2, tipRadius * 0.65, 4, 1);
      const mT = new THREE.Matrix4()
        .makeTranslation(
          Math.cos(tAng) * tipRadius * 0.38,
          tipRadius * 1.75,
          Math.sin(tAng) * tipRadius * 0.38
        )
        .multiply(new THREE.Matrix4().makeRotationY(-tAng))
        .multiply(new THREE.Matrix4().makeRotationZ(-0.32));
      tooth.applyMatrix4(mT);
      tooth.applyMatrix4(matAlign);
      const tStd = ensureStandardAttributes(tooth);
      colorizeGeometryGradient(tStd, colOuter, colHighlight, rand, 0.03);
      parts.push(tStd);
    }
    return parts;
  }

  if (primitiveType === 'recurved_thorn_claw') {
    const clawPts = [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, tipRadius * 1.1, tipRadius * 0.25),
      new THREE.Vector3(0, tipRadius * 1.85, tipRadius * 0.95),
      new THREE.Vector3(0, tipRadius * 1.55, tipRadius * 1.45),
    ];
    const claw = buildSmoothCurveTube(
      clawPts,
      tipRadius * 0.42,
      0.003,
      6,
      5,
      colCore,
      colHighlight,
      rand,
      4,
      0.1,
      true
    );
    claw.applyMatrix4(matAlign);
    parts.push(claw);
    return parts;
  }

  if (primitiveType === 'feathery_pappus_plume') {
    const achene = new THREE.ConeGeometry(tipRadius * 0.24, tipRadius * 0.7, 5, 1);
    achene.translate(0, tipRadius * 0.25, 0);
    achene.applyMatrix4(matAlign);
    const acStd = ensureStandardAttributes(achene);
    colorizeGeometryGradient(acStd, colCore, colOuter, rand, 0.03);
    parts.push(acStd);

    const plumes = 9;
    for (let p = 0; p < plumes; p++) {
      const pAng = (p / plumes) * Math.PI * 2;
      const pEnd = new THREE.Vector3(
        Math.cos(pAng) * tipRadius * 1.25,
        tipRadius * 1.85,
        Math.sin(pAng) * tipRadius * 1.25
      );
      const plumeTube = buildSmoothCurveTube(
        [
          new THREE.Vector3(0, tipRadius * 0.45, 0),
          pEnd.clone().multiplyScalar(0.55),
          pEnd,
        ],
        tipRadius * 0.06,
        0.002,
        4,
        4,
        colOuter,
        colHighlight,
        rand,
        0,
        0,
        true
      );
      plumeTube.applyMatrix4(matAlign);
      parts.push(plumeTube);
    }
    return parts;
  }

  if (primitiveType === 'sucker_tentacle_cup') {
    const cup = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.001, 0),
        new THREE.Vector2(tipRadius * 0.55, tipRadius * 0.25),
        new THREE.Vector2(tipRadius * 0.95, tipRadius * 0.65),
        new THREE.Vector2(tipRadius * 0.72, tipRadius * 0.85),
        new THREE.Vector2(tipRadius * 0.25, tipRadius * 0.35),
        new THREE.Vector2(0.001, tipRadius * 0.32),
      ],
      10
    );
    cup.applyMatrix4(matAlign);
    const cupStd = ensureStandardAttributes(cup);
    colorizeGeometryGradient(cupStd, colCore, colHighlight, rand, 0.04);
    parts.push(cupStd);
    return parts;
  }

  if (primitiveType === 'granulated_berry_cluster') {
    const core = new THREE.IcosahedronGeometry(tipRadius * 0.62, 1);
    core.translate(0, tipRadius * 0.65, 0);
    core.applyMatrix4(matAlign);
    const coreStd = ensureStandardAttributes(core);
    colorizeGeometryGradient(coreStd, colCore, colOuter, rand, 0.04);
    parts.push(coreStd);

    const drupeCount = tipRadius < 0.085 ? 6 : Math.max(7, Math.round(9 * Math.min(1.2, densityMult)));
    const drupeDetail = tipRadius < 0.085 ? 0 : 1;
    const golden = 2.39996323;
    for (let d = 0; d < drupeCount; d++) {
      const u = (d + 0.5) / drupeCount;
      const phi = Math.acos(1 - 1.65 * u);
      const theta = d * golden;
      const dist = tipRadius * 0.68;
      const drupeR = tipRadius * (0.28 + (1 - u * 0.35) * 0.08);
      const drupe = new THREE.IcosahedronGeometry(drupeR, drupeDetail);
      drupe.translate(
        Math.cos(theta) * Math.sin(phi) * dist,
        tipRadius * 0.65 + Math.cos(phi) * dist,
        Math.sin(theta) * Math.sin(phi) * dist
      );
      drupe.applyMatrix4(matAlign);
      const dStd = ensureStandardAttributes(drupe);
      colorizeGeometryGradient(dStd, colOuter, colHighlight, rand, 0.05);
      parts.push(dStd);
    }
    return parts;
  }

  if (primitiveType === 'fuzzy_pom_floret_tuft') {
    const core = new THREE.IcosahedronGeometry(tipRadius * 0.52, 1);
    core.translate(0, tipRadius * 0.55, 0);
    core.applyMatrix4(matAlign);
    const coreStd = ensureStandardAttributes(core);
    colorizeGeometryGradient(coreStd, colCore, colOuter, rand, 0.03);
    parts.push(coreStd);

    const bristleCount = Math.max(14, Math.round(22 * Math.min(1.25, densityMult)));
    const golden = 2.39996323;
    for (let b = 0; b < bristleCount; b++) {
      const u = (b + 0.5) / bristleCount;
      const phi = Math.acos(1 - 1.55 * u);
      const theta = b * golden;
      const dirB = new THREE.Vector3(
        Math.cos(theta) * Math.sin(phi),
        Math.cos(phi),
        Math.sin(theta) * Math.sin(phi)
      ).normalize();
      const bLen = tipRadius * (0.85 + rand() * 0.45);
      const cone = new THREE.ConeGeometry(tipRadius * 0.075, bLen, 4, 1);
      cone.translate(0, bLen * 0.5, 0);
      const qB = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dirB);
      const mB = new THREE.Matrix4().makeRotationFromQuaternion(qB);
      mB.setPosition(0, tipRadius * 0.55, 0);
      cone.applyMatrix4(mB);
      cone.applyMatrix4(matAlign);
      const bStd = ensureStandardAttributes(cone);
      colorizeGeometryGradient(bStd, colOuter, colHighlight, rand, 0.04);
      parts.push(bStd);
    }
    return parts;
  }

  if (primitiveType === 'none') {
    return parts;
  }

  if (primitiveType === 'spotted_spore_dome') {
    const capR = tipRadius * 1.15;
    const capH = tipRadius * 0.85;
    const domeProfile: THREE.Vector2[] = [
      new THREE.Vector2(0.001, -capH * 0.08),
      new THREE.Vector2(capR * 0.52, -capH * 0.05),
      new THREE.Vector2(capR * 0.98, 0),
      new THREE.Vector2(capR * 1.0, capH * 0.25),
      new THREE.Vector2(capR * 0.72, capH * 0.72),
      new THREE.Vector2(capR * 0.34, capH * 0.94),
      new THREE.Vector2(0.001, capH),
    ];
    const capLathe = new THREE.LatheGeometry(domeProfile, 14);
    capLathe.applyMatrix4(matAlign);
    const capStd = ensureStandardAttributes(capLathe);
    colorizeGeometryGradient(capStd, colCore, colOuter, rand, 0.04);
    parts.push(capStd);

    const goldenSpot = 2.39996323;
    for (let sp = 0; sp < 7; sp++) {
      const spFrac = 0.22 + (sp / 7) * 0.65;
      const spAng = sp * goldenSpot;
      const spR = capR * Math.cos(spFrac * Math.PI * 0.46) * 0.88;
      const spY = capH * (0.14 + Math.sin(spFrac * Math.PI * 0.46) * 0.82);
      const wart = new THREE.IcosahedronGeometry(capR * 0.13, 1);
      wart.scale(1.15, 0.55, 1.15);
      wart.translate(Math.cos(spAng) * spR, spY, Math.sin(spAng) * spR);
      wart.applyMatrix4(matAlign);
      const wStd = ensureStandardAttributes(wart);
      colorizeGeometryGradient(wStd, '#f8fafc', colHighlight, rand, 0.02);
      parts.push(wStd);
    }
    return parts;
  }

  if (primitiveType === 'bryophyte_moss_pad') {
    const padR = tipRadius * 1.18;
    const pad = new THREE.IcosahedronGeometry(padR, 2);
    pad.scale(1.12, 0.58, 1.12);
    pad.translate(0, padR * 0.25, 0);
    pad.applyMatrix4(matAlign);
    const padStd = ensureStandardAttributes(pad);
    colorizeGeometryGradient(padStd, '#14532d', '#84cc16', rand, 0.06);
    parts.push(padStd);

    for (let f = 0; f < 6; f++) {
      const fAng = (f / 6) * Math.PI * 2 + 0.3;
      const fDist = padR * (0.25 + (f % 2) * 0.32);
      const fH = padR * (0.65 + (f % 3) * 0.22);
      const stalk = buildSmoothCurveTube(
        [
          new THREE.Vector3(Math.cos(fAng) * fDist, padR * 0.22, Math.sin(fAng) * fDist),
          new THREE.Vector3(Math.cos(fAng) * (fDist + padR * 0.14), fH * 0.72, Math.sin(fAng) * (fDist + padR * 0.14)),
          new THREE.Vector3(Math.cos(fAng) * (fDist + padR * 0.24), fH, Math.sin(fAng) * (fDist + padR * 0.24)),
        ],
        padR * 0.045,
        padR * 0.015,
        5,
        4,
        '#4d7c0f',
        '#bef264',
        rand,
        0,
        0,
        true
      );
      stalk.applyMatrix4(matAlign);
      parts.push(stalk);
    }
    return parts;
  }

  // Fallback: lanceolate blade or miniature dome
  const blade = buildCustomContouredLeaf(
    tipRadius * 1.8,
    0.48,
    1,
    0.25,
    colCore,
    colOuter,
    rand
  );
  blade.applyMatrix4(matAlign);
  parts.push(blade);
  return parts;
}

/**
 * Builds a complete, 100% welded 3D Spherical Bubble / Dandelion / Allium Umbel Head
 * ("spherical_bubble_umbel" / "Flor de Burbujas Iridiscentes")
 * Directly matching `image_290829a3.png`:
 *  1. Welded green/organic receptacle collar & pointed green involucre bracts at (0,0,0)
 *  2. Central glowing core receptacle sphere
 *  3. Dozens of 3D Fibonacci-distributed radiating filaments/pedicels (outer + inner layers)
 *  4. Translucent multi-hue iridescent bubbles & micro-droplets welded at every filament tip and along the rays
 */
function buildSculptedSphericalBubbleUmbel(
  el: CustomBotanicalElement,
  scale: number,
  colStem: string,
  colMain: string,
  colTip: string,
  colFlower: string,
  colAccent: string,
  densityMult: number,
  rand: () => number
): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const tipPrimitive = el.synthesizedTipPrimitive || 'iridescent_bubble';
  const isBerry = tipPrimitive === 'granulated_berry_cluster' && (el.umbelRayCount ?? 68) <= 18;
  const umbelR = Math.max(0.36, scale * (isBerry ? 0.72 : 1.18));
  const sphereRatio = THREE.MathUtils.clamp(el.umbelSphereRatio ?? 0.88, 0.35, 1.0);
  const rayCount = isBerry
    ? Math.max(7, Math.min(16, Math.round((el.umbelRayCount || 9) * Math.min(1.15, Math.max(0.75, densityMult)))))
    : Math.max(
        24,
        Math.min(
          110,
          Math.round((el.umbelRayCount || 68) * Math.min(1.3, Math.max(0.65, densityMult)))
        )
      );
  const tipScaleMult = THREE.MathUtils.clamp(el.tipBubbleScale ?? 1.05, 0.35, 2.2);
  const iridShift = THREE.MathUtils.clamp(el.iridescentShift ?? 0.85, 0.0, 1.0);
  const golden = 2.39996323;

  // 1. Welded Green Receptacle Collar at (0,0,0) so the curved stalk fuses seamlessly into the umbel core
  const coreR = umbelR * 0.19;
  const collar = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.001, -coreR * 1.15),
      new THREE.Vector2(coreR * 0.55, -coreR * 0.55),
      new THREE.Vector2(coreR * 0.95, 0.0),
      new THREE.Vector2(coreR * 1.05, coreR * 0.55),
      new THREE.Vector2(0.001, coreR * 0.95),
    ],
    Math.max(8, Math.round(12 * densityMult))
  );
  const collarStd = ensureStandardAttributes(collar);
  colorizeGeometryGradient(collarStd, colStem, colMain, rand, 0.04);
  parts.push(collarStd);

  // 2. Pointed Involucre Calyx Bracts underneath the umbel collar (just like Allium / Dandelion sepals!)
  const bractCount = 7;
  for (let b = 0; b < bractCount; b++) {
    const bAng = (b / bractCount) * Math.PI * 2 + 0.15;
    const bract = buildCustomContouredLeaf(
      umbelR * 0.36,
      0.38,
      1,
      0.42,
      colStem,
      colMain,
      rand
    );
    const mBract = new THREE.Matrix4()
      .makeTranslation(Math.cos(bAng) * coreR * 0.45, -coreR * 0.25, Math.sin(bAng) * coreR * 0.45)
      .multiply(new THREE.Matrix4().makeRotationY(bAng))
      .multiply(new THREE.Matrix4().makeRotationX(1.22));
    bract.applyMatrix4(mBract);
    parts.push(bract);
  }

  // 3. Outer & Inner 3D Fibonacci Radiating Pedicel Rays + Tip Bubbles
  for (let i = 0; i < rayCount; i++) {
    // Fibonacci distribution spanning from top pole (y = +1) down to lower hemisphere based on sphereRatio
    const v = (i + 0.5) / rayCount;
    const minCosPhi = 1.0 - sphereRatio * 1.78; // at sphereRatio=0.88 -> minCosPhi = -0.56 (full 3D globe!)
    const cosPhi = 1.0 - v * (1.0 - minCosPhi);
    const sinPhi = Math.sqrt(Math.max(0.001, 1.0 - cosPhi * cosPhi));
    const theta = i * golden + (rand() - 0.5) * 0.08;

    const dir = new THREE.Vector3(
      Math.cos(theta) * sinPhi,
      cosPhi,
      Math.sin(theta) * sinPhi
    ).normalize();

    // Alternate slightly between outer full-length rays and inner 76%-length rays for lush 3D volume
    const isInnerLayer = i % 3 === 2;
    const rayLen =
      umbelR *
      (isInnerLayer ? 0.72 + rand() * 0.12 : 0.92 + rand() * 0.14);

    // Slight graceful gravity/tendril arch on lateral rays
    const midDir = dir
      .clone()
      .add(new THREE.Vector3(0, (isBerry ? 0.32 : 0.12) * (1.0 - Math.abs(cosPhi)), 0))
      .normalize();

    const p0 = dir.clone().multiplyScalar(coreR * 0.45);
    const p1 = midDir.clone().multiplyScalar(rayLen * 0.54);
    const p2 = dir.clone().multiplyScalar(rayLen);

    const iridCol = computeIridescentSpectrumColor(
      colMain,
      colFlower,
      colAccent,
      i,
      rayCount,
      iridShift,
      dir
    );
    const colCore = isBerry ? colMain : iridCol.colCore;
    const colOuter = isBerry ? colFlower : iridCol.colOuter;
    const colHighlight = isBerry ? colAccent : iridCol.colHighlight;

    // Delicate pedicel/tendril connecting receptacle core to tip
    const rayTube = buildSmoothCurveTube(
      [p0, p1, p2],
      umbelR * (isBerry ? 0.022 : 0.016),
      umbelR * (isBerry ? 0.011 : 0.007),
      6,
      4,
      colStem,
      colCore,
      rand,
      0,
      0,
      false
    );
    parts.push(rayTube);

    // Tip bubble / sporangium welded at p2
    const bubbleR =
      umbelR *
      (isBerry ? (isInnerLayer ? 0.115 : 0.145) : (isInnerLayer ? 0.072 : 0.095)) *
      tipScaleMult *
      (0.86 + rand() * 0.28);

    const tipParts = buildSynthesizedTipPrimitive(
      tipPrimitive,
      bubbleR,
      p2,
      dir,
      colCore,
      colOuter,
      colHighlight,
      densityMult,
      rand,
      el.petalOpenness ?? 0.72
    );
    for (const tp of tipParts) {
      parts.push(tp);
    }

    // Add tiny dewy micro-droplets midway along 40% of the outer iridescent rays
    if (!isBerry && !isInnerLayer && i % 2 === 0) {
      const dewR = bubbleR * 0.34;
      const dewGeo = new THREE.IcosahedronGeometry(dewR, 0);
      dewGeo.translate(p1.x, p1.y, p1.z);
      const dewStd = ensureStandardAttributes(dewGeo);
      colorizeGeometryGradient(dewStd, colOuter, colHighlight, rand, 0.03);
      parts.push(dewStd);
    }
  }

  return parts;
}

/**
 * Builds a 3D Radiating Composite / Starburst / Protea / Sunflower Head
 * ("radiating_floret_head" / "layered_petal_starburst")
 */
function buildSculptedRadiatingFloretHead(
  el: CustomBotanicalElement,
  scale: number,
  colStem: string,
  colMain: string,
  colTip: string,
  colFlower: string,
  colAccent: string,
  densityMult: number,
  rand: () => number
): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const headR = Math.max(0.42, scale * 1.08);
  const iridShift = THREE.MathUtils.clamp(el.iridescentShift ?? 0.45, 0, 1);
  const golden = 2.39996323;

  // 1. Welded Green Involucre Cup at (0,0,0)
  const recep = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.001, -headR * 0.22),
      new THREE.Vector2(headR * 0.26, -headR * 0.08),
      new THREE.Vector2(headR * 0.56, headR * 0.06),
      new THREE.Vector2(headR * 0.48, headR * 0.16),
      new THREE.Vector2(0.001, headR * 0.18),
    ],
    12
  );
  const recepStd = ensureStandardAttributes(recep);
  colorizeGeometryGradient(recepStd, colStem, colMain, rand, 0.04);
  parts.push(recepStd);

  // 2. Central Domed Fibonacci Floret Disc
  const discCount = Math.max(18, Math.round(32 * Math.min(1.2, densityMult)));
  for (let d = 0; d < discCount; d++) {
    const u = (d + 0.5) / discCount;
    const r = Math.sqrt(u) * headR * 0.42;
    const ang = d * golden;
    const y = headR * 0.12 + Math.cos(u * Math.PI * 0.5) * headR * 0.18;
    const pos = new THREE.Vector3(Math.cos(ang) * r, y, Math.sin(ang) * r);
    const dir = new THREE.Vector3(Math.cos(ang) * 0.35, 1.0, Math.sin(ang) * 0.35).normalize();

    const { colCore, colOuter, colHighlight } = computeIridescentSpectrumColor(
      colFlower,
      colTip,
      colAccent,
      d,
      discCount,
      iridShift,
      dir
    );
    const tipParts = buildSynthesizedTipPrimitive(
      el.synthesizedTipPrimitive || 'iridescent_bubble',
      headR * 0.065 * (el.tipBubbleScale ?? 1.0),
      pos,
      dir,
      colCore,
      colOuter,
      colHighlight,
      densityMult,
      rand,
      el.petalOpenness ?? 0.72
    );
    parts.push(...tipParts);
  }

  // 3. Two Concentric Rings of Radiating Starburst Ray Petals
  const openness = THREE.MathUtils.clamp(el.petalOpenness ?? 0.75, 0, 1);
  const rayPetals = Math.max(14, Math.min(36, Math.round((el.umbelRayCount || 24) * 0.5)));
  for (let ring = 0; ring < 2; ring++) {
    const count = rayPetals + ring * 4;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + ring * 0.14;
      const pLen = headR * (ring === 0 ? 0.82 : 0.98);
      const tilt =
        ring === 0
          ? THREE.MathUtils.lerp(0.12, 1.15, openness)
          : THREE.MathUtils.lerp(0.24, 1.40, openness);
      const ringRad = headR * (0.14 + openness * 0.18);
      const petal = buildCustomContouredLeaf(
        pLen,
        0.34,
        1,
        THREE.MathUtils.lerp(-0.18, 0.34, openness),
        ring === 0 ? colFlower : colMain,
        ring === 0 ? colAccent : colTip,
        rand
      );
      const m = new THREE.Matrix4()
        .makeTranslation(Math.cos(ang) * ringRad, headR * 0.08, Math.sin(ang) * ringRad)
        .multiply(new THREE.Matrix4().makeRotationY(ang))
        .multiply(new THREE.Matrix4().makeRotationX(tilt));
      petal.applyMatrix4(m);
      parts.push(petal);
    }
  }

  return parts;
}

/**
 * Builds a 3D Hanging Bell / Lantern Raceme Cluster ("hanging_bell_cluster")
 */
function buildSculptedHangingBellCluster(
  el: CustomBotanicalElement,
  scale: number,
  colStem: string,
  colMain: string,
  colTip: string,
  colFlower: string,
  colAccent: string,
  densityMult: number,
  rand: () => number
): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const clusterR = Math.max(0.4, scale * 0.95);
  const openness = THREE.MathUtils.clamp(el.petalOpenness ?? 0.68, 0, 1);
  const golden = 2.39996323;

  const isWisteriaRaceme = /wisteria|racim|cascad|glicinia/i.test(
    `${el.name || ''} ${el.scientificName || ''} ${el.description || ''}`
  );

  if (isWisteriaRaceme) {
    // 1. Lush arched pinnate emerald Wisteria foliage pads fanning horizontally/outward over the limb tip
    const leafCount = Math.max(10, Math.round(14 * Math.min(1.2, densityMult)));
    for (let l = 0; l < leafCount; l++) {
      const ang = l * golden + (rand() - 0.5) * 0.22;
      const lLen = clusterR * (0.44 + (l % 3) * 0.14);
      const blade = buildCustomContouredLeaf(lLen, 0.42, 3, 0.58, '#14532d', '#16a34a', rand);
      const bm = new THREE.Matrix4()
        .makeRotationY(ang)
        .multiply(new THREE.Matrix4().makeTranslation(0, clusterR * 0.02, clusterR * 0.04))
        .multiply(new THREE.Matrix4().makeRotationX(1.44 + (l % 2) * 0.20));
      blade.applyMatrix4(bm);
      parts.push(blade);
    }

    // 2. Cascading multi-floret Wisteria racemes draping smoothly from underneath the foliage pad
    const racemeCount = Math.max(5, Math.min(7, Math.round((el.spiralArms || 5) * Math.min(1.15, densityMult))));
    const filLenMult = THREE.MathUtils.clamp(el.filamentLength ?? 1.15, 0.6, 1.8);
    for (let r = 0; r < racemeCount; r++) {
      const yaw = (r / racemeCount) * Math.PI * 2 + 0.35;
      const offsetR = clusterR * (0.18 + (r % 2) * 0.24);
      const ox = Math.cos(yaw) * offsetR;
      const oz = Math.sin(yaw) * offsetR;
      const dropLen = clusterR * (0.82 + (1 - (r % 3) * 0.20) * 0.38) * filLenMult;
      const swayX = Math.cos(yaw + 0.6) * clusterR * 0.07;
      const swayZ = Math.sin(yaw + 0.6) * clusterR * 0.07;

      const racemePts = [
        new THREE.Vector3(0, -clusterR * 0.02, 0),
        new THREE.Vector3(ox * 0.78, -clusterR * 0.06, oz * 0.78),
        new THREE.Vector3(ox + swayX * 0.5, -dropLen * 0.48, oz + swayZ * 0.5),
        new THREE.Vector3(ox + swayX, -dropLen, oz + swayZ),
      ];
      parts.push(
        buildSmoothCurveTube(racemePts, clusterR * 0.018, clusterR * 0.006, 10, 4, colStem, '#fbcfe8', rand, 0, 0, true)
      );

      // 11 tiered cherry-pink pea/bell florets densely shingled downward along each hanging raceme
      const rCurve = new THREE.CatmullRomCurve3(racemePts);
      const floretsPerRaceme = 11;
      for (let f = 0; f < floretsPerRaceme; f++) {
        const ft = THREE.MathUtils.lerp(0.24, 0.96, f / (floretsPerRaceme - 1));
        const fPos = rCurve.getPointAt(ft);
        const fAng = f * golden + yaw;
        const gradFrac = f / (floretsPerRaceme - 1);
        const flScale = clusterR * THREE.MathUtils.lerp(0.105, 0.044, Math.pow(gradFrac, 0.85));
        const flColCore = gradFrac < 0.32 ? '#fdf2f8' : colFlower;
        const flColOuter = gradFrac < 0.25 ? colTip : colAccent || '#ec4899';
        const floretParts = buildSynthesizedTipPrimitive(
          'cupped_bell_calyx',
          flScale,
          new THREE.Vector3(
            fPos.x + Math.cos(fAng) * flScale * 0.38,
            fPos.y,
            fPos.z + Math.sin(fAng) * flScale * 0.38
          ),
          new THREE.Vector3(Math.cos(fAng) * 0.42, -0.90, Math.sin(fAng) * 0.42).normalize(),
          flColCore,
          flColOuter,
          '#ffffff',
          densityMult,
          rand,
          openness
        );
        parts.push(...floretParts);
      }
    }
    return parts;
  }

  const bellCount = Math.max(5, Math.min(18, Math.round((el.umbelRayCount || 12) * 0.28)));

  // Welded node hub at (0,0,0)
  const hub = new THREE.IcosahedronGeometry(clusterR * 0.14, 1);
  const hubStd = ensureStandardAttributes(hub);
  colorizeGeometryGradient(hubStd, colStem, colMain, rand, 0.03);
  parts.push(hubStd);

  for (let b = 0; b < bellCount; b++) {
    const yaw = b * golden;
    const rank = b / bellCount;
    const reach = clusterR * (0.22 + openness * 0.22 + rank * (0.35 + openness * 0.35));
    const drop = clusterR * (0.28 + rank * 0.52);

    const p0 = new THREE.Vector3(0, 0, 0);
    const p1 = new THREE.Vector3(Math.cos(yaw) * reach * 0.65, clusterR * 0.18, Math.sin(yaw) * reach * 0.65);
    const p2 = new THREE.Vector3(Math.cos(yaw) * reach, -drop, Math.sin(yaw) * reach);

    parts.push(
      buildSmoothCurveTube([p0, p1, p2], clusterR * 0.025, clusterR * 0.012, 6, 4, colStem, colMain, rand, 0, 0, false)
    );

    const bellParts = buildSynthesizedTipPrimitive(
      'cupped_bell_calyx',
      clusterR * (0.18 - rank * 0.04) * (el.tipBubbleScale ?? 1.0),
      p2,
      new THREE.Vector3(Math.cos(yaw) * (0.08 + openness * 0.18), -1.0, Math.sin(yaw) * (0.08 + openness * 0.18)).normalize(),
      colMain,
      colFlower,
      colAccent || colTip,
      densityMult,
      rand,
      openness
    );
    parts.push(...bellParts);
  }

  return parts;
}

/**
 * Builds a 3D Faceted Crystal Prism / Mineral-Botanical Crown ("crystal_prism_crown")
 */
function buildSculptedCrystalPrismCrown(
  el: CustomBotanicalElement,
  scale: number,
  colStem: string,
  colMain: string,
  colTip: string,
  colFlower: string,
  colAccent: string,
  densityMult: number,
  rand: () => number
): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const crownR = Math.max(0.4, scale * 0.95);
  const spireCount = Math.max(9, Math.min(32, Math.round((el.umbelRayCount || 18) * 0.45)));
  const golden = 2.39996323;
  const iridShift = THREE.MathUtils.clamp(el.iridescentShift ?? 0.75, 0, 1);

  const baseMatrix = new THREE.IcosahedronGeometry(crownR * 0.24, 1);
  const baseStd = ensureStandardAttributes(baseMatrix);
  colorizeGeometryGradient(baseStd, colStem, colMain, rand, 0.04);
  parts.push(baseStd);

  for (let s = 0; s < spireCount; s++) {
    const u = s / spireCount;
    const theta = s * golden;
    const phi = Math.sqrt(u) * Math.PI * 0.48;
    const dir = new THREE.Vector3(
      Math.cos(theta) * Math.sin(phi),
      Math.cos(phi),
      Math.sin(theta) * Math.sin(phi)
    ).normalize();

    const spireLen = crownR * (1.05 - u * 0.45) * (0.85 + rand() * 0.25);
    const spireR = spireLen * (0.16 + (1 - u) * 0.06);

    const { colCore, colOuter, colHighlight } = computeIridescentSpectrumColor(
      colMain,
      colFlower,
      colAccent || colTip,
      s,
      spireCount,
      iridShift,
      dir
    );

    const cyl = new THREE.CylinderGeometry(spireR * 0.85, spireR * 0.45, spireLen * 0.72, 6, 1);
    cyl.translate(0, spireLen * 0.36, 0);
    const tip = new THREE.ConeGeometry(spireR * 0.85, spireLen * 0.34, 6, 1);
    tip.translate(0, spireLen * 0.89, 0);

    const upVec = new THREE.Vector3(0, 1, 0);
    const q = new THREE.Quaternion().setFromUnitVectors(upVec, dir);
    const m = new THREE.Matrix4().makeRotationFromQuaternion(q);

    cyl.applyMatrix4(m);
    tip.applyMatrix4(m);

    const cylStd = ensureStandardAttributes(cyl);
    colorizeGeometryGradient(cylStd, colCore, colOuter, rand, 0.03);
    const tipStd = ensureStandardAttributes(tip);
    colorizeGeometryGradient(tipStd, colOuter, colHighlight, rand, 0.03);

    parts.push(cylStd, tipStd);
  }

  return parts;
}

/**
 * Builds a Custom 3D Revolved Lathe Chalice / Pitcher / Pod ("procedural_lathe_head")
 * directly from the AI's 6-point `latheProfileRadii` array!
 */
function buildSculptedProceduralLatheHead(
  el: CustomBotanicalElement,
  scale: number,
  colStem: string,
  colMain: string,
  colTip: string,
  colFlower: string,
  colAccent: string,
  densityMult: number,
  rand: () => number
): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const cupH = Math.max(0.45, scale * 1.12);
  const cupMaxR = Math.max(0.32, scale * 0.78);
  const rawRadii =
    Array.isArray(el.latheProfileRadii) && el.latheProfileRadii.length >= 4
      ? el.latheProfileRadii
      : [0.22, 0.34, 0.52, 0.78, 1.0, 1.12];

  const openness = THREE.MathUtils.clamp(el.petalOpenness ?? 0.65, 0, 1);

  // Enforce a smooth concave flared chalice profile (prevent non-monotonic waist kinks from VLM bottle confusion)
  const monoControlPts: THREE.Vector2[] = [];
  let prevRNorm = 0.20;
  for (let i = 0; i < rawRadii.length; i++) {
    const t = i / (rawRadii.length - 1);
    const lipMult = Math.max(0.28, 1.0 + Math.pow(t, 1.25) * (openness - 0.65) * 0.75);
    const trumpetCurve = THREE.MathUtils.lerp(0.22, 1.08, Math.pow(t, 1.35));
    const aiVal = THREE.MathUtils.clamp(Number(rawRadii[i]) || trumpetCurve, 0.16, 1.32);
    const blended = THREE.MathUtils.lerp(trumpetCurve, aiVal, 0.28) * lipMult;
    const clampedR = Math.max(prevRNorm * (i === 0 ? 0.9 : 1.02), Math.min(1.36, blended));
    prevRNorm = clampedR;
    monoControlPts.push(new THREE.Vector2(cupMaxR * clampedR, t * cupH));
  }

  const chaliceSpline = new THREE.SplineCurve(monoControlPts);
  const smoothSteps = 14;
  const profilePts: THREE.Vector2[] = [new THREE.Vector2(0.001, -cupH * 0.14)];
  for (let s = 0; s <= smoothSteps; s++) {
    const pt = chaliceSpline.getPoint(s / smoothSteps);
    profilePts.push(new THREE.Vector2(Math.max(0.04, pt.x), pt.y));
  }
  // Inner lip return & deep concave bowl
  const topR = profilePts[profilePts.length - 1].x;
  profilePts.push(new THREE.Vector2(topR * 0.90, cupH * 0.94));
  profilePts.push(new THREE.Vector2(topR * 0.42, cupH * 0.54));
  profilePts.push(new THREE.Vector2(0.001, cupH * 0.42));

  const latheSegs = Math.max(36, Math.round(48 * Math.min(1.3, densityMult)));
  const lathe = new THREE.LatheGeometry(profilePts, latheSegs);
  const lPos = lathe.attributes.position as THREE.BufferAttribute;
  const lColors = new Float32Array(lPos.count * 3);
  const cNeckRidge = new THREE.Color(colStem).lerp(new THREE.Color('#ebe5d9'), 0.76);
  const cNeckGroove = new THREE.Color('#4a4039');
  const cMidCrimson = new THREE.Color(colMain);
  const cVividLip = new THREE.Color(colMain).lerp(new THREE.Color(colFlower), 0.45);
  const cGrooveRed = new THREE.Color(colFlower).multiplyScalar(0.55);
  const cTmp = new THREE.Color();
  const cDarkTmp = new THREE.Color();
  const fluteFreq = 28;

  for (let i = 0; i < lPos.count; i++) {
    const vx = lPos.getX(i);
    const vy = lPos.getY(i);
    const vz = lPos.getZ(i);
    const ang = Math.atan2(vz, vx);
    const u = THREE.MathUtils.clamp(vy / Math.max(0.05, cupH), 0, 1);
    const ribWave = Math.sin(ang * fluteFreq);
    const flute = 1 + ribWave * 0.082 * (0.28 + u * 0.72);
    lPos.setXYZ(i, vx * flute, vy, vz * flute);

    // Pale silver-ivory fluted base transitioning crisply into deep crimson trumpet lip
    if (u < 0.42) {
      cTmp.copy(cNeckRidge).lerp(cMidCrimson, Math.pow(u / 0.42, 1.35));
    } else {
      cTmp.copy(cMidCrimson).lerp(cVividLip, Math.pow((u - 0.42) / 0.58, 0.8));
    }
    const grooveMask = Math.max(0, -ribWave);
    cDarkTmp.copy(cNeckGroove).lerp(cGrooveRed, Math.min(1, u * 1.4));
    cTmp.lerp(cDarkTmp, grooveMask * (u < 0.55 ? 0.58 : 0.34));

    const radCur = Math.hypot(vx, vz);
    const isInnerFloor = u > 0.38 && u < 0.80 && radCur < topR * 0.66;
    if (isInnerFloor) {
      cTmp.lerp(cVividLip, 0.78);
    }
    lColors[i * 3] = cTmp.r;
    lColors[i * 3 + 1] = cTmp.g;
    lColors[i * 3 + 2] = cTmp.b;
  }
  lathe.setAttribute('color', new THREE.BufferAttribute(lColors, 3));
  lathe.computeVertexNormals();
  const latheStd = ensureStandardAttributes(lathe);
  parts.push(latheStd);

  // Outer sculpted cupped crimson petals around 360 deg of the flared chalice rim
  const rimPetalCount = Math.max(14, Math.min(20, Math.round(16 * Math.min(1.25, densityMult))));
  const rimGolden = 2.39996323;
  for (let p = 0; p < rimPetalCount; p++) {
    const yaw = (p / rimPetalCount) * Math.PI * 2 + (rand() - 0.5) * 0.03;
    const pLen = Math.max(cupH * 0.25, topR * (0.30 + openness * 0.12));
    const pWidth = pLen * 0.82;
    const petal = buildSculptedCuppedPetal(
      pLen,
      pWidth,
      pLen * 0.32,
      -pLen * 0.10,
      colFlower,
      colMain,
      colMain,
      rand
    );
    const lipRad = topR * 0.91;
    const tilt = THREE.MathUtils.lerp(0.55, 1.02, openness);
    const m = new THREE.Matrix4()
      .makeTranslation(Math.cos(yaw) * lipRad, cupH * 0.88, Math.sin(yaw) * lipRad)
      .multiply(new THREE.Matrix4().makeRotationY(Math.PI * 0.5 - yaw))
      .multiply(new THREE.Matrix4().makeRotationX(tilt));
    petal.applyMatrix4(m);
    parts.push(petal);
  }

  // Outer curved golden-yellow filament fountain rays flaring upward & gracefully outward
  const goldenCount = Math.max(36, Math.min(52, Math.round(44 * Math.min(1.2, densityMult))));
  const allowSmallTipDroplet =
    el.synthesizedTipPrimitive &&
    el.synthesizedTipPrimitive !== 'none' &&
    el.synthesizedTipPrimitive !== 'lanceolate_blade' &&
    el.synthesizedTipPrimitive !== 'micro_floret_star';
  for (let s = 0; s < goldenCount; s++) {
    const ang = (s / goldenCount) * Math.PI * 2 + (s % 2) * 0.065;
    const rayLen = Math.max(cupH * 0.34, topR * (0.40 + openness * 0.12)) * (0.86 + (s % 3) * 0.09);
    const rayWidth = rayLen * 0.115;
    const goldenBlade = buildSculptedCuppedPetal(
      rayLen,
      rayWidth,
      rayLen * 0.18,
      rayLen * 0.10,
      colMain,
      colTip,
      colTip,
      rand
    );
    const ringRad = topR * (s % 2 === 0 ? 0.78 : 0.70);
    const rayTilt = THREE.MathUtils.lerp(0.32, 0.56, openness) + (s % 2 === 0 ? 0.08 : -0.06);
    const mRay = new THREE.Matrix4()
      .makeTranslation(Math.cos(ang) * ringRad, cupH * 0.83, Math.sin(ang) * ringRad)
      .multiply(new THREE.Matrix4().makeRotationY(Math.PI * 0.5 - ang))
      .multiply(new THREE.Matrix4().makeRotationX(rayTilt));
    goldenBlade.applyMatrix4(mRay);
    parts.push(goldenBlade);

    if (allowSmallTipDroplet && s % 3 === 0) {
      const tipRadius = ringRad + Math.sin(rayTilt) * rayLen * 0.92;
      const tipY = cupH * 0.83 + Math.cos(rayTilt) * rayLen * 0.90;
      const tipParts = buildSynthesizedTipPrimitive(
        el.synthesizedTipPrimitive!,
        cupMaxR * 0.022 * (el.tipBubbleScale ?? 1.0),
        new THREE.Vector3(Math.cos(ang) * tipRadius, tipY, Math.sin(ang) * tipRadius),
        new THREE.Vector3(Math.cos(ang) * 0.35, 1.0, Math.sin(ang) * 0.35).normalize(),
        colTip,
        colAccent,
        colTip,
        densityMult,
        rand,
        openness
      );
      parts.push(...tipParts);
    }
  }

  // Dense inner crimson ring of pointed upright crown bracts + warm burgundy heart dome
  const innerCount = Math.max(20, Math.min(30, Math.round(24 * Math.min(1.2, densityMult))));
  for (let i = 0; i < innerCount; i++) {
    const ang = i * rimGolden;
    const ringFrac = 0.24 + (i / Math.max(1, innerCount - 1)) * 0.36;
    const innerR = topR * ringFrac;
    const bractLen = Math.max(cupH * 0.25, topR * 0.33) * (1.02 - ringFrac * 0.28);
    const bract = buildSculptedCuppedPetal(
      bractLen,
      bractLen * 0.22,
      bractLen * 0.12,
      -bractLen * 0.10,
      colFlower,
      colMain,
      colMain,
      rand
    );
    const mIn = new THREE.Matrix4()
      .makeTranslation(Math.cos(ang) * innerR, cupH * 0.66, Math.sin(ang) * innerR)
      .multiply(new THREE.Matrix4().makeRotationY(Math.PI * 0.5 - ang))
      .multiply(new THREE.Matrix4().makeRotationX(0.08 + ringFrac * 0.26));
    bract.applyMatrix4(mIn);
    parts.push(bract);
  }

  const coreDome = new THREE.SphereGeometry(topR * 0.25, 14, 10);
  coreDome.scale(1.0, 0.48, 1.0);
  coreDome.translate(0, cupH * 0.64, 0);
  const coreStd = ensureStandardAttributes(coreDome);
  colorizeGeometryGradient(coreStd, colFlower, colTip, rand, 0.05);
  parts.push(coreStd);

  return parts;
}

/**
 * Builds a single 3D Double-Surfaced Spline-Contoured Leaf / Petal / Bract blade
 * directly from the AI's `petalContourProfile` width control array plus 3D cupping,
 * helical twist, marginal waves, and midrib keel thickness.
 */
function buildCustomSplineContourBlade(
  contourRadii: number[],
  bladeLen: number,
  maxHalfWidth: number,
  cupping: number,
  twistRad: number,
  marginWave: number,
  longArch: number,
  colBase: string,
  colTip: string,
  colAccent: string,
  segsU: number,
  segsV: number
): THREE.BufferGeometry {
  const safePts =
    Array.isArray(contourRadii) && contourRadii.length >= 4
      ? contourRadii
      : [0.12, 0.58, 0.96, 0.78, 0.92, 0.44, 0.08];

  const spline2D = new THREE.SplineCurve(
    safePts.map((w, idx) => {
      const t = idx / (safePts.length - 1);
      const clampedW = THREE.MathUtils.clamp(Number(w) || 0.4, 0.02, 1.45);
      return new THREE.Vector2(t, clampedW);
    })
  );

  const cols = segsV + 1;
  const rows = segsU + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const cBase = new THREE.Color(colBase);
  const cTip = new THREE.Color(colTip);
  const cAcc = new THREE.Color(colAccent);
  const tmpCol = new THREE.Color();

  // Upper surface (layer 0) & Lower cambered surface (layer 1) so the blade has physical 3D thickness
  for (let side = 0; side < 2; side++) {
    const signSide = side === 0 ? 1 : -1;
    for (let r = 0; r < rows; r++) {
      const u = r / segsU;
      const profileW = THREE.MathUtils.clamp(spline2D.getPointAt(u).y, 0.015, 1.45);
      const yBase = u * bladeLen;
      const zArch = Math.sin(u * Math.PI * 0.85) * longArch * bladeLen * 0.28 - u * u * longArch * bladeLen * 0.16;
      const halfW = maxHalfWidth * profileW;
      const twistHere = u * twistRad;
      const cosT = Math.cos(twistHere);
      const sinT = Math.sin(twistHere);

      for (let c = 0; c < cols; c++) {
        const vNorm = (c / segsV) * 2 - 1; // -1 to +1
        const absV = Math.abs(vNorm);
        const edgeFade = Math.max(0, 1 - absV * absV);

        const xLocal = vNorm * halfW;
        // Transverse cupping + marginal wave
        const cupZ = cupping * (absV * absV) * maxHalfWidth * 0.55 * Math.sin(u * Math.PI * 0.92 + 0.15);
        const waveZ =
          marginWave *
          Math.sin(u * Math.PI * 5.0 + vNorm * 2.2) *
          Math.pow(absV, 1.35) *
          maxHalfWidth *
          0.45;
        // Midrib keel ridge + thickness taper to sharp edge
        const keelHalfThick =
          maxHalfWidth * (0.045 * (1 - u * 0.6) * edgeFade + 0.018 * (1 - absV));
        const zLocal = zArch + cupZ + waveZ + signSide * keelHalfThick;

        // Apply axial helical twist around Y
        const rx = xLocal * cosT - zLocal * sinT;
        const rz = xLocal * sinT + zLocal * cosT;

        positions.push(rx, yBase, rz);
        uvs.push(c / segsV, u);

        // Rich gradient: base -> main/tip -> accented margins & apex
        tmpCol.copy(cBase).lerp(cTip, Math.pow(u, 0.85));
        if (absV > 0.55 || u > 0.78) {
          tmpCol.lerp(cAcc, Math.min(0.65, (absV - 0.55) * 0.9 + Math.max(0, u - 0.78) * 1.4));
        }
        if (side === 1) {
          tmpCol.multiplyScalar(0.84);
        }
        colors.push(tmpCol.r, tmpCol.g, tmpCol.b);
      }
    }
  }

  const sideVertCount = rows * cols;
  for (let r = 0; r < segsU; r++) {
    for (let c = 0; c < segsV; c++) {
      const a0 = r * cols + c;
      const b0 = a0 + 1;
      const d0 = (r + 1) * cols + c;
      const c0 = d0 + 1;
      indices.push(a0, d0, b0, b0, d0, c0);

      const a1 = sideVertCount + a0;
      const b1 = sideVertCount + b0;
      const d1 = sideVertCount + d0;
      const c1 = sideVertCount + c0;
      indices.push(a1, b1, d1, b1, c1, d1);
    }
  }

  // Stitch left & right perimeter seams
  for (let r = 0; r < segsU; r++) {
    const uL0 = r * cols;
    const uL1 = (r + 1) * cols;
    const lL0 = sideVertCount + uL0;
    const lL1 = sideVertCount + uL1;
    indices.push(uL0, lL0, uL1, lL0, lL1, uL1);

    const uR0 = r * cols + segsV;
    const uR1 = (r + 1) * cols + segsV;
    const lR0 = sideVertCount + uR0;
    const lR1 = sideVertCount + uR1;
    indices.push(uR0, uR1, lR0, lR0, uR1, lR1);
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
 * Builds a complete Multi-Whorl Corona / Rosette of 3D Spline-Contoured Blades or Petals
 * ("custom_spline_leaf_crown" / "spline_petal_corona").
 */
function buildSculptedSplineLeafCrown(
  el: CustomBotanicalElement,
  scale: number,
  colStem: string,
  colMain: string,
  colTip: string,
  colFlower: string,
  colAccent: string,
  densityMult: number,
  rand: () => number
): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const contour =
    Array.isArray(el.petalContourProfile) && el.petalContourProfile.length >= 4
      ? el.petalContourProfile
      : [0.14, 0.62, 0.98, 0.72, 0.94, 0.42, 0.08];
  const cupping = THREE.MathUtils.clamp(el.petalCupping ?? 0.38, -0.65, 0.95);
  const twistRad = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(el.petalTwistDeg ?? 14, 0, 95));
  const marginWave = THREE.MathUtils.clamp(el.petalMarginWave ?? 0.16, 0, 0.5);
  const openness = THREE.MathUtils.clamp(el.petalOpenness ?? 0.52, 0, 1.0);
  const whorls = Math.max(1, Math.min(4, Math.round(el.padLayers ? el.padLayers * 0.45 : 2)));
  const petalsPerWhorl = Math.max(4, Math.min(12, el.lobeCount || 6));

  // Welded central receptacle / calyx base
  const recepR = Math.max(0.06, scale * 0.16);
  const recep = new THREE.SphereGeometry(recepR, 10, 8);
  recep.scale(1.0, 0.68, 1.0);
  colorizeGeometryByHeight(recep, colStem, colMain, -recepR, recepR);
  parts.push(ensureStandardAttributes(recep));

  const segsU = Math.max(7, Math.round(11 * Math.min(1.3, densityMult)));
  const segsV = Math.max(5, Math.round(7 * Math.min(1.3, densityMult)));

  for (let w = 0; w < whorls; w++) {
    const wFrac = whorls === 1 ? 0.5 : w / (whorls - 1);
    const countHere = Math.max(4, petalsPerWhorl - w);
    const bladeLen = scale * (0.95 - wFrac * 0.25);
    const maxHalfW = bladeLen * (0.28 + (1 - wFrac) * 0.08);
    const tiltAngle = THREE.MathUtils.lerp(
      0.08 + openness * 1.16,
      0.02 + openness * 0.62,
      wFrac
    );

    for (let i = 0; i < countHere; i++) {
      const yaw = (i / countHere) * Math.PI * 2 + w * 0.52 + (rand() - 0.5) * 0.12;
      const blade = buildCustomSplineContourBlade(
        contour,
        bladeLen * (0.92 + rand() * 0.16),
        maxHalfW,
        cupping * (1 - openness * 0.45),
        twistRad * (i % 2 === 0 ? 1 : -1),
        marginWave,
        THREE.MathUtils.lerp(-0.18, 0.68, openness),
        w === 0 ? colMain : colFlower,
        colTip,
        colAccent,
        segsU,
        segsV
      );
      const m = new THREE.Matrix4()
        .makeRotationY(yaw)
        .multiply(new THREE.Matrix4().makeRotationX(tiltAngle))
        .multiply(new THREE.Matrix4().makeTranslation(0, recepR * 0.25, recepR * 0.45));
      blade.applyMatrix4(m);
      parts.push(blade);
    }
  }

  // Optional central synthesized tip primitive / anther spire
  if (el.synthesizedTipPrimitive && el.synthesizedTipPrimitive !== 'none') {
    const tipParts = buildSynthesizedTipPrimitive(
      el.synthesizedTipPrimitive,
      recepR * 0.65 * (el.tipBubbleScale ?? 1.0),
      new THREE.Vector3(0, recepR * 1.15, 0),
      new THREE.Vector3(0, 1, 0),
      colFlower,
      colTip,
      colAccent,
      densityMult,
      rand,
      openness
    );
    parts.push(...tipParts);
  }

  return parts;
}

/**
 * Builds AI-Synthesized Basal Foliage welded around the stem base at y = 0:
 * - 'long_grass_blades': Long arching V-channeled green grass/allium blades + stem-clasping leaves (matches image_290829a3.png!)
 * - 'broad_rosette_leaves': Broad contoured rosette leaves around the base
 * - 'spiny_succulent_claws': Thick succulent basal claws
 * - 'fern_fiddleheads': Coiled basal fern fronds
 * - 'baby_umbel_sprouts': Miniature secondary stalks with baby bubble/dome buds at the base
 */
function buildSynthesizedBasalFoliage(
  el: CustomBotanicalElement,
  H: number,
  R: number,
  mainStemCurve: THREE.CatmullRomCurve3 | null,
  colStem: string,
  colStemDark: string,
  colMain: string,
  colTip: string,
  colFlower: string,
  colAccent: string,
  densityMult: number,
  rand: () => number
): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const isMarineCanopy =
    el.canopyElement === 'coral_clavaria_fingers' ||
    el.canopyElement === 'crater_tentacle_anemone' ||
    el.canopyElement === 'perforated_blossom_urn';
  const basalType =
    el.synthesizedBasalFoliage ||
    (!isMarineCanopy &&
    (el.stemStructure === 'herbaceous_curved_stalk' || el.canopyElement === 'spherical_bubble_umbel')
      ? 'long_grass_blades'
      : 'none');

  if (basalType === 'none' || el.canopyElement === 'king_protea_crown') return parts;

  // Resolve a rich chlorophyll green (or succulent glaucous hue for Agave/Aloe) for basal foliage blades
  const useMainSucculentHue =
    basalType === 'spiny_succulent_claws' && Boolean(colMain && colMain !== '#000000');
  const colBladeBase = useMainSucculentHue
    ? '#' + new THREE.Color(colMain).multiplyScalar(0.72).getHexString()
    : resolveStemColor(colStemDark, true);
  const colBladeMid = useMainSucculentHue ? colMain : resolveStemColor(colStem, true);
  const colBladeTip = useMainSucculentHue
    ? colTip || '#' + new THREE.Color(colMain).lerp(new THREE.Color('#a3b899'), 0.35).getHexString()
    : '#' + new THREE.Color(colBladeMid).lerp(new THREE.Color('#84cc16'), 0.42).getHexString();

  const bladeCount = Math.max(
    8,
    Math.min(
      30,
      Math.round((el.basalLeafCount || 16) * Math.min(1.3, Math.max(0.7, densityMult)))
    )
  );
  const lenMult = THREE.MathUtils.clamp(el.basalLeafLength ?? 1.0, 0.35, 2.0);
  const golden = 2.39996323;

  if (basalType === 'long_grass_blades' || basalType === 'spiny_succulent_claws') {
    const isSpiny = basalType === 'spiny_succulent_claws';
    for (let b = 0; b < bladeCount; b++) {
      const u = b / Math.max(1, bladeCount - 1);
      const yaw = b * golden + (rand() - 0.5) * 0.18;
      const radDir = new THREE.Vector3(Math.cos(yaw), 0, Math.sin(yaw));

      const bladeH = isSpiny
        ? H * (0.14 + (1.0 - u * 0.55) * 0.16) * lenMult * (0.9 + rand() * 0.2)
        : H * (0.22 + (1.0 - u * 0.55) * 0.26) * lenMult * (0.88 + rand() * 0.22);
      const spread = isSpiny
        ? H * (0.16 + u * 0.22) * lenMult * (0.9 + rand() * 0.2)
        : H * (0.11 + u * 0.24) * lenMult * (0.88 + rand() * 0.22);
      const baseDist = R * (0.18 + u * 0.55);

      const bPts = [
        new THREE.Vector3(radDir.x * baseDist, -0.03, radDir.z * baseDist),
        new THREE.Vector3(radDir.x * (baseDist + spread * 0.35), bladeH * 0.42, radDir.z * (baseDist + spread * 0.35)),
        new THREE.Vector3(radDir.x * (baseDist + spread * 0.76), bladeH * 0.82, radDir.z * (baseDist + spread * 0.76)),
        new THREE.Vector3(radDir.x * (baseDist + spread * 1.08), bladeH * (0.94 - u * 0.14), radDir.z * (baseDist + spread * 1.08)),
      ];

      const halfW = isSpiny
        ? Math.max(R * 0.68, H * 0.042) * (1.0 - u * 0.28)
        : R * 0.21 * (1.0 - u * 0.25);
      const thick = halfW * (isSpiny ? 0.38 : 0.28);

      const bladeGeos = buildSculptedFleshyClawBlade(
        bPts,
        radDir,
        halfW,
        thick,
        8,
        colBladeBase,
        colBladeMid,
        colBladeTip,
        colBladeTip,
        isSpiny ? 0.65 : 0.0,
        0.8,
        rand
      );
      parts.push(...bladeGeos);
    }

    // Also add 3 stem-clasping cauline leaves rising directly off the lower 30% of the curved stalk (just like image_290829a3.png!)
    if (mainStemCurve && !isSpiny) {
      for (let c = 0; c < 3; c++) {
        const tStem = 0.12 + c * 0.09;
        const pt = mainStemCurve.getPointAt(tStem);
        const yaw = c * 2.15 + 0.4;
        const radDir = new THREE.Vector3(Math.cos(yaw), 0, Math.sin(yaw));
        const cLen = H * (0.24 - c * 0.04) * lenMult;
        const cSpread = cLen * 0.62;
        const cPts = [
          pt.clone(),
          new THREE.Vector3(pt.x + radDir.x * cSpread * 0.38, pt.y + cLen * 0.45, pt.z + radDir.z * cSpread * 0.38),
          new THREE.Vector3(pt.x + radDir.x * cSpread * 0.82, pt.y + cLen * 0.85, pt.z + radDir.z * cSpread * 0.82),
          new THREE.Vector3(pt.x + radDir.x * cSpread * 1.05, pt.y + cLen * 0.92, pt.z + radDir.z * cSpread * 1.05),
        ];
        const cGeos = buildSculptedFleshyClawBlade(
          cPts,
          radDir,
          R * 0.19,
          R * 0.05,
          7,
          colBladeBase,
          colBladeMid,
          colBladeTip,
          colBladeTip,
          0,
          0.5,
          rand
        );
        parts.push(...cGeos);
      }
    }
    return parts;
  }

  if (basalType === 'broad_rosette_leaves' || basalType === 'fern_fiddleheads') {
    for (let b = 0; b < bladeCount; b++) {
      const yaw = b * golden;
      const u = b / bladeCount;
      const lLen = H * (0.24 + (1 - u) * 0.16) * lenMult;
      const leaf = buildCustomContouredLeaf(
        lLen,
        basalType === 'fern_fiddleheads' ? 0.38 : 0.68,
        basalType === 'fern_fiddleheads' ? 5 : 3,
        0.42,
        colBladeBase,
        colBladeTip,
        rand
      );
      const m = new THREE.Matrix4()
        .makeTranslation(Math.cos(yaw) * R * 0.25, R * 0.15, Math.sin(yaw) * R * 0.25)
        .multiply(new THREE.Matrix4().makeRotationY(yaw))
        .multiply(new THREE.Matrix4().makeRotationX(0.65 + u * 0.45));
      leaf.applyMatrix4(m);
      parts.push(leaf);
    }
    return parts;
  }

  if (basalType === 'baby_umbel_sprouts') {
    const sproutCount = Math.max(3, Math.min(8, Math.round(bladeCount * 0.35)));
    for (let s = 0; s < sproutCount; s++) {
      const yaw = s * golden + 0.3;
      const sH = H * (0.18 + (s % 3) * 0.07) * lenMult;
      const dist = R * (0.65 + s * 0.22);
      const p0 = new THREE.Vector3(Math.cos(yaw) * dist * 0.5, -0.03, Math.sin(yaw) * dist * 0.5);
      const p1 = new THREE.Vector3(Math.cos(yaw) * dist * 0.85, sH * 0.55, Math.sin(yaw) * dist * 0.85);
      const p2 = new THREE.Vector3(Math.cos(yaw) * dist, sH, Math.sin(yaw) * dist);
      parts.push(
        buildSmoothCurveTube([p0, p1, p2], R * 0.14, R * 0.07, 6, 5, colBladeBase, colBladeMid, rand, 4, 0.08, false)
      );
      const tipParts = buildSynthesizedTipPrimitive(
        el.synthesizedTipPrimitive || 'iridescent_bubble',
        R * 0.26,
        p2,
        new THREE.Vector3(0, 1, 0),
        colMain,
        colFlower,
        colAccent,
        densityMult,
        rand,
        el.petalOpenness ?? 0.72
      );
      parts.push(...tipParts);
    }
  }

  return parts;
}

/**
 * Builds a lush, organic 3D Bryophyte Moss Mantle ("Manto de Musgo Briófito y Pelusa")
 * clinging directly to the dorsal ridges, bends, and helical bark crevices of a twisted woody trunk
 * and its weathered branch stubs (matches `download_85c90a64.png` — zero giant flat leaves!).
 */
function buildSculptedBarkMossMantle(
  stemCurves: { curve: THREE.CatmullRomCurve3; rStart: number; rEnd: number }[],
  colMainHex: string,
  colTipHex: string,
  leafScale: number,
  densityMult: number,
  coverageMult: number,
  rand: () => number
): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const { deepMoss, midMoss, tipMoss } = resolveMossPalette(colMainHex, colTipHex);
  const golden = 2.39996323;
  const scaleFactor = THREE.MathUtils.clamp(leafScale * 0.85, 0.55, 1.55);

  stemCurves.forEach(({ curve, rStart, rEnd }, curveIdx) => {
    const isPrimaryTrunk = curveIdx === 0;
    const bandCount = isPrimaryTrunk
      ? Math.max(18, Math.round(28 * Math.min(1.4, densityMult) * coverageMult))
      : Math.max(5, Math.round(8 * Math.min(1.3, densityMult) * coverageMult));
    const frames = computeTwistFreeFrames(curve, bandCount);

    for (let i = 1; i < bandCount; i++) {
      const t = i / bandCount;
      // Leave the very tip of broken deadwood stubs bare weathered wood, just like download_85c90a64.png!
      if (!isPrimaryTrunk && t > 0.72) continue;
      if (isPrimaryTrunk && t > 0.94) continue;

      const pt = curve.getPointAt(t);
      const T = frames.tangents[i];
      const N = frames.normals[i];
      const B = frames.binormals[i];
      const rHere = THREE.MathUtils.lerp(rStart, rEnd, Math.pow(t, 0.78));

      // Helical-dorsal strip angle so moss hugs the upper ridges and winds along the S-curve bark furrows
      // while leaving 50-60% of the furrowed brown wood exposed on the sides/underside!
      const helicalCenterAng =
        Math.sin(t * Math.PI * 2.6 + curveIdx * 1.1) * 1.1 + 0.35;
      const cushionsHere = isPrimaryTrunk ? 3 : 2;

      for (let c = 0; c < cushionsHere; c++) {
        const angOffset =
          ((c - (cushionsHere - 1) * 0.5) / Math.max(1, cushionsHere)) * 1.45 +
          (rand() - 0.5) * 0.25;
        const theta = helicalCenterAng + angOffset;

        const radDir = new THREE.Vector3(
          Math.cos(theta) * N.x + Math.sin(theta) * B.x,
          Math.cos(theta) * N.y + Math.sin(theta) * B.y,
          Math.cos(theta) * N.z + Math.sin(theta) * B.z
        ).normalize();

        // Bias slightly toward the upper (+Y) dorsal ridge of the bend
        const mossNormal = radDir
          .clone()
          .add(new THREE.Vector3(0, 0.28, 0))
          .normalize();

        // Embed cushion base at rHere * 0.84 so it is 100% fused into the bark ridges
        const cushionPos = pt.clone().addScaledVector(radDir, rHere * 0.84);
        const cRx = Math.max(0.025, rHere * (0.34 + rand() * 0.16) * scaleFactor);
        const cRy = Math.max(0.018, rHere * (0.18 + rand() * 0.09) * scaleFactor);
        const cRz = Math.max(0.028, rHere * (0.42 + rand() * 0.18) * scaleFactor);

        const pillow = buildSculptedCloudCushionCore(
          cRx,
          cRy,
          cRz,
          deepMoss,
          midMoss,
          tipMoss,
          Math.min(1.1, densityMult),
          rand
        );

        const qAlign = new THREE.Quaternion().setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          mossNormal
        );
        const mPillow = new THREE.Matrix4().makeRotationFromQuaternion(qAlign);
        mPillow.setPosition(cushionPos.x, cushionPos.y, cushionPos.z);
        pillow.applyMatrix4(mPillow);
        parts.push(pillow);

        // Sprout dense 3D bryophyte gametophyte micro-tufts / fuzzy moss filaments across each cushion
        const tuftCount = Math.max(
          4,
          Math.round((isPrimaryTrunk ? 7 : 4) * Math.min(1.3, densityMult))
        );
        for (let f = 0; f < tuftCount; f++) {
          const fAng = (f + i * 3) * golden + (rand() - 0.5) * 0.35;
          const jitterAlong = (rand() - 0.5) * cRz * 1.15;
          const jitterSide = (rand() - 0.5) * cRx * 1.15;

          const tangentOrtho = new THREE.Vector3()
            .crossVectors(mossNormal, T)
            .normalize();

          const basePt = cushionPos
            .clone()
            .addScaledVector(T, jitterAlong)
            .addScaledVector(tangentOrtho, jitterSide)
            .addScaledVector(mossNormal, cRy * 0.35);

          const isFringeBeard = f === 0 && rand() > 0.35;
          const shootLen = Math.max(
            0.03,
            rHere * (isFringeBeard ? 0.42 + rand() * 0.25 : 0.22 + rand() * 0.22) * scaleFactor
          );

          const shootDir = isFringeBeard
            ? radDir
                .clone()
                .multiplyScalar(0.55)
                .add(new THREE.Vector3(0, -0.75, 0))
                .normalize()
            : mossNormal
                .clone()
                .addScaledVector(T, Math.cos(fAng) * 0.38)
                .addScaledVector(tangentOrtho, Math.sin(fAng) * 0.38)
                .normalize();

          const curlDir = shootDir
            .clone()
            .add(
              new THREE.Vector3(
                (rand() - 0.5) * 0.45,
                isFringeBeard ? -0.35 : 0.28,
                (rand() - 0.5) * 0.45
              )
            )
            .normalize();

          const p0 = basePt.clone().addScaledVector(mossNormal, -cRy * 0.25);
          const p1 = basePt.clone().addScaledVector(shootDir, shootLen * 0.55);
          const p2 = p1.clone().addScaledVector(curlDir, shootLen * 0.52);

          parts.push(
            buildSmoothCurveTube(
              [p0, p1, p2],
              Math.max(0.007, rHere * 0.068),
              Math.max(0.0018, rHere * 0.012),
              4,
              4,
              f % 3 === 0 ? deepMoss : midMoss,
              tipMoss,
              rand,
              0,
              0,
              true
            )
          );
        }
      }
    }
  });

  return parts;
}

/**
 * 13. SCI-FI BIOLUMINESCENT PLASMA GLOBES WITH ORBITAL RINGS ("scifi_biolum_plasma_globes")
 */
function buildSciFiPlasmaGlobeCluster(
  el: CustomBotanicalElement,
  scale: number,
  colStem: string,
  colMain: string,
  colTip: string,
  colFlower: string,
  colAccent: string,
  densityMult: number,
  rand: () => number
): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const isPrimary = scale >= 0.72;
  const globeR = Math.max(0.24, scale * (isPrimary ? 0.64 : 0.62));
  const detail = densityMult >= 0.95 ? 2 : 1;

  // 1. Welded Biomechanical / Botanical Calyx Socket at (0,0,0)
  const calyx = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.001, -globeR * 0.28),
      new THREE.Vector2(globeR * 0.28, -globeR * 0.08),
      new THREE.Vector2(globeR * 0.48, globeR * 0.14),
      new THREE.Vector2(globeR * 0.36, globeR * 0.26),
      new THREE.Vector2(0.001, globeR * 0.28),
    ],
    10
  );
  const calStd = ensureStandardAttributes(calyx);
  colorizeGeometryGradient(calStd, colStem, colMain, rand, 0.04);
  parts.push(calStd);

  // 2. Main Translucent Plasma Globe Sphere
  const centerY = globeR * 0.86;
  const outerGlobe = new THREE.IcosahedronGeometry(globeR, detail + 1);
  outerGlobe.translate(0, centerY, 0);
  const outerStd = ensureStandardAttributes(outerGlobe);
  colorizeGeometryGradient(outerStd, colMain, colTip, rand, 0.05);
  parts.push(outerStd);

  // 3. Inner Glowing Energy Core
  const innerCore = new THREE.IcosahedronGeometry(globeR * 0.50, detail);
  innerCore.translate(0, centerY, 0);
  const coreStd = ensureStandardAttributes(innerCore);
  colorizeGeometryGradient(coreStd, colFlower, colAccent, rand, 0.03);
  parts.push(coreStd);

  // 4. Orbital Energy Rings cradling the globe (hero rings on primary globe, single ring on satellite tip orbs)
  const ringCount = isPrimary ? Math.max(2, Math.min(3, Math.round((el.lobeCount || 3) * 0.5))) : 1;
  for (let r = 0; r < ringCount; r++) {
    const ring = new THREE.TorusGeometry(
      globeR * (isPrimary ? 1.16 + r * 0.08 : 1.18),
      globeR * 0.042,
      6,
      Math.max(16, Math.round(24 * densityMult))
    );
    ring.rotateX(0.55 + r * 0.78);
    ring.rotateY((r / Math.max(1, ringCount)) * Math.PI);
    ring.translate(0, centerY, 0);
    const rStd = ensureStandardAttributes(ring);
    colorizeGeometryGradient(rStd, colStem, colAccent, rand, 0.03);
    parts.push(rStd);
  }

  // 5. Satellite Tethered Plasma Micro-Orbs (only around primary central globe to keep cradle tips crisp)
  const satCount = isPrimary ? Math.max(3, Math.min(5, el.spiralArms ? el.spiralArms : 4)) : 0;
  for (let s = 0; s < satCount; s++) {
    const sAng = (s / satCount) * Math.PI * 2 + 0.35;
    const sDist = globeR * (1.42 + (s % 2) * 0.2);
    const sY = centerY + (s % 2 === 0 ? 1 : -1) * globeR * 0.32;
    const p0 = new THREE.Vector3(Math.cos(sAng) * globeR * 0.35, globeR * 0.22, Math.sin(sAng) * globeR * 0.35);
    const p1 = new THREE.Vector3(Math.cos(sAng) * sDist * 0.72, (globeR * 0.22 + sY) * 0.5, Math.sin(sAng) * sDist * 0.72);
    const p2 = new THREE.Vector3(Math.cos(sAng) * sDist, sY, Math.sin(sAng) * sDist);

    parts.push(
      buildSmoothCurveTube([p0, p1, p2], globeR * 0.04, globeR * 0.018, 6, 4, colStem, colTip, rand, 0, 0, false)
    );
    const satOrb = new THREE.IcosahedronGeometry(globeR * 0.24, detail);
    satOrb.translate(p2.x, p2.y, p2.z);
    const satStd = ensureStandardAttributes(satOrb);
    colorizeGeometryGradient(satStd, colFlower, colAccent, rand, 0.04);
    parts.push(satStd);
  }

  return parts;
}

/**
 * 14. SCI-FI VORONOI OVA BALLOONS / FLOATING GAS BLADDERS ("scifi_voronoi_ova_balloons")
 */
function buildSciFiVoronoiOvaBalloons(
  el: CustomBotanicalElement,
  scale: number,
  colStem: string,
  colMain: string,
  colTip: string,
  colFlower: string,
  colAccent: string,
  densityMult: number,
  rand: () => number
): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const balloonCount = Math.max(3, Math.min(7, Math.round((el.padLayers || 5) * 0.85)));
  const golden = 2.39996323;

  // Basal vascular hub welded at (0,0,0)
  const hub = buildSculptedCloudCushionCore(
    scale * 0.28,
    scale * 0.18,
    scale * 0.28,
    colStem,
    colMain,
    colTip,
    densityMult,
    rand
  );
  parts.push(hub);

  for (let b = 0; b < balloonCount; b++) {
    const isCenter = b === 0;
    const yaw = b * golden;
    const spread = isCenter ? 0 : scale * (0.45 + (b / balloonCount) * 0.38);
    const liftY = scale * (isCenter ? 0.95 : 0.65 + (1 - b / balloonCount) * 0.35);
    const bRadius = scale * (isCenter ? 0.48 : 0.34 + (1 - b / balloonCount) * 0.1);

    const p0 = new THREE.Vector3(0, 0, 0);
    const p1 = new THREE.Vector3(Math.cos(yaw) * spread * 0.6, liftY * 0.45, Math.sin(yaw) * spread * 0.6);
    const p2 = new THREE.Vector3(Math.cos(yaw) * spread, liftY, Math.sin(yaw) * spread);

    // Tether cord
    parts.push(
      buildSmoothCurveTube([p0, p1, p2], bRadius * 0.16, bRadius * 0.09, 8, 5, colStem, colMain, rand, 4, 0.1, false)
    );

    // Egg/balloon bladder
    const bladder = new THREE.IcosahedronGeometry(bRadius, densityMult >= 0.9 ? 3 : 2);
    const posAttr = bladder.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      let x = posAttr.getX(i);
      let y = posAttr.getY(i);
      let z = posAttr.getZ(i);
      const ang = Math.atan2(z, x);
      // 8 raised meridian vascular ribs along the balloon
      const rib = 1.0 + 0.06 * Math.pow(Math.abs(Math.cos(ang * 4)), 1.5);
      // Teardrop / balloon elongation
      const yScale = y > 0 ? 1.28 : 1.05;
      posAttr.setXYZ(i, x * rib, y * yScale + bRadius * 0.85, z * rib);
    }
    bladder.computeVertexNormals();
    bladder.translate(p2.x, p2.y, p2.z);
    const bStd = ensureStandardAttributes(bladder);
    colorizeGeometryGradient(bStd, colMain, b % 2 === 0 ? colTip : colFlower, rand, 0.05);
    parts.push(bStd);

    // Apical gas-vent sphincter ring at top of each balloon
    const vent = new THREE.TorusGeometry(bRadius * 0.24, bRadius * 0.06, 6, 12);
    vent.rotateX(Math.PI * 0.5);
    vent.translate(p2.x, p2.y + bRadius * 2.1, p2.z);
    const vStd = ensureStandardAttributes(vent);
    colorizeGeometryGradient(vStd, colFlower, colAccent, rand, 0.03);
    parts.push(vStd);
  }

  return parts;
}

/**
 * 15. FENESTRATED TROPICAL MONSTERA LEAVES ("fenestrated_monstera_leaves")
 */
function buildFenestratedMonsteraCluster(
  el: CustomBotanicalElement,
  scale: number,
  colStem: string,
  colMain: string,
  colTip: string,
  colFlower: string,
  densityMult: number,
  rand: () => number
): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const leafCount = Math.max(6, Math.min(11, Math.round(8 * Math.min(1.3, densityMult))));
  const golden = 2.39996323;

  // Compact woody petiole collar (no chunky mint cushion disc under tropical foliage)
  const collar = new THREE.CylinderGeometry(scale * 0.055, scale * 0.09, scale * 0.14, 7);
  collar.translate(0, scale * 0.04, 0);
  const collarStd = ensureStandardAttributes(collar);
  colorizeGeometryGradient(collarStd, colStem, colMain, rand, 0.04);
  parts.push(collarStd);

  for (let l = 0; l < leafCount; l++) {
    const yaw = l * golden + (rand() - 0.5) * 0.22;
    const uRing = l / Math.max(1, leafCount - 1);
    // Outward-arching umbrella crown: upper tier ~44 deg, outer tier ~82 deg
    const tilt = 0.76 + uRing * 0.66;
    const leafLen = scale * (0.92 + (1 - uRing) * 0.28);
    const petioleLen = leafLen * 0.26;

    // Sturdy petiole + arched midrib rachis
    const rachisPts = [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, petioleLen, -petioleLen * 0.12),
      new THREE.Vector3(0, petioleLen + leafLen * 0.84, -leafLen * 0.42),
    ];
    const rachis = buildSmoothCurveTube(
      rachisPts,
      leafLen * 0.036,
      leafLen * 0.01,
      7,
      5,
      colStem,
      colTip,
      rand,
      0,
      0,
      true
    );

    // 4 broad paired lateral fenestrated lobes + lush terminal lamina apex
    const lobePairs = 4;
    const leafSubGeos: THREE.BufferGeometry[] = [rachis];
    for (let p = 0; p < lobePairs; p++) {
      const v = (p + 0.48) / lobePairs;
      const yPos = petioleLen + v * leafLen * 0.78;
      const zPos = -petioleLen * 0.12 - Math.pow(v, 1.35) * leafLen * 0.28;
      const env = Math.sin(Math.pow(v, 0.62) * Math.PI);
      const lobeLen = leafLen * (0.48 * env + 0.14);

      for (const side of [-1, 1]) {
        const lobe = buildCustomContouredLeaf(
          lobeLen,
          0.58,
          1,
          0.26,
          colMain,
          p % 2 === 0 ? colTip : colFlower,
          rand
        );
        const mLobe = new THREE.Matrix4()
          .makeTranslation(0, yPos, zPos)
          .multiply(new THREE.Matrix4().makeRotationZ(side * (1.18 - v * 0.28)))
          .multiply(new THREE.Matrix4().makeRotationX(-0.18));
        lobe.applyMatrix4(mLobe);
        leafSubGeos.push(lobe);
      }
    }

    const apexBlade = buildCustomContouredLeaf(
      leafLen * 0.34,
      0.72,
      1,
      0.24,
      colMain,
      colTip,
      rand
    );
    const mApex = new THREE.Matrix4()
      .makeTranslation(0, petioleLen + leafLen * 0.78, -leafLen * 0.38)
      .multiply(new THREE.Matrix4().makeRotationX(-0.34));
    apexBlade.applyMatrix4(mApex);
    leafSubGeos.push(apexBlade);

    const mOrient = new THREE.Matrix4()
      .makeRotationY(yaw)
      .multiply(new THREE.Matrix4().makeRotationX(tilt));
    for (const sg of leafSubGeos) {
      sg.applyMatrix4(mOrient);
      parts.push(sg);
    }
  }

  return parts;
}

/**
 * 16. PALMATE 5-7 POINTED STAR LEAVES ("palmate_maple_star_leaves")
 */
function buildPalmateMapleStarCluster(
  el: CustomBotanicalElement,
  scale: number,
  colStem: string,
  colMain: string,
  colTip: string,
  colFlower: string,
  densityMult: number,
  rand: () => number
): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const fingerCount = Math.max(5, Math.min(7, (el.lobeCount || 5) | 1));
  const golden = 2.39996323;

  // True Japanese Maple (Acer palmatum) layered horizontal spray:
  // Zero solid blob core! Builds 6 spreading fine woody twigs carrying ~24 horizontal palmate star leaves.
  const twigCount = 6;
  const leavesPerTwig = Math.max(3, Math.round(4 * Math.min(1.25, densityMult)));
  const sprayR = scale * 1.18;

  for (let tw = 0; tw < twigCount; tw++) {
    const twAng = (tw / twigCount) * Math.PI * 2 + (rand() - 0.5) * 0.32;
    const twLen = sprayR * (0.58 + (tw % 2) * 0.34);
    const twRise = scale * (0.08 + (tw % 3) * 0.14);
    const tMid = new THREE.Vector3(
      Math.cos(twAng) * twLen * 0.52,
      twRise * 0.65,
      Math.sin(twAng) * twLen * 0.52
    );
    const tEnd = new THREE.Vector3(
      Math.cos(twAng) * twLen,
      twRise,
      Math.sin(twAng) * twLen
    );
    const twigCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), tMid, tEnd]);

    parts.push(
      buildSmoothCurveTube(
        [new THREE.Vector3(0, -scale * 0.04, 0), tMid, tEnd],
        scale * 0.032,
        scale * 0.011,
        5,
        4,
        colStem,
        colStem,
        rand,
        0,
        0,
        true
      )
    );

    for (let l = 0; l < leavesPerTwig; l++) {
      const kt = 0.32 + (l / Math.max(1, leavesPerTwig - 1)) * 0.68;
      const anchor = twigCurve.getPointAt(kt);
      const yaw = twAng + (l % 2 === 0 ? -0.68 : 0.68) + (rand() - 0.5) * 0.35 + l * 0.25;
      // Horizontal / slightly cascading maple leaf posture (NOT pointing straight up like flames!)
      const tilt = 1.15 + (rand() - 0.5) * 0.32 + kt * 0.24;
      const palmLeafLen = scale * (0.32 + (1 - kt * 0.3) * 0.16);
      const leafTipCol = (tw + l) % 3 === 0 ? colFlower : (tw + l) % 3 === 1 ? colTip : colMain;

      const mOrient = new THREE.Matrix4()
        .makeTranslation(anchor.x, anchor.y, anchor.z)
        .multiply(new THREE.Matrix4().makeRotationY(yaw))
        .multiply(new THREE.Matrix4().makeRotationX(tilt));

      // Radiating palmate maple star fingers
      for (let f = 0; f < fingerCount; f++) {
        const fNorm = (f / (fingerCount - 1)) * 2 - 1;
        const spreadAng = fNorm * 1.22;
        const fingerScale = 1.0 - Math.abs(fNorm) * 0.42;
        const finger = buildCustomContouredLeaf(
          palmLeafLen * fingerScale,
          0.34,
          3,
          0.18,
          colMain,
          leafTipCol,
          rand
        );
        const mF = new THREE.Matrix4()
          .makeRotationZ(spreadAng)
          .multiply(new THREE.Matrix4().makeTranslation(0, palmLeafLen * 0.06, 0));
        finger.applyMatrix4(mF);
        finger.applyMatrix4(mOrient);
        parts.push(finger);
      }
    }
  }

  // Crown apex rosette of 3 horizontal palmate leaves
  for (let a = 0; a < 3; a++) {
    const yaw = a * golden;
    const mOrient = new THREE.Matrix4()
      .makeTranslation(0, scale * 0.22, 0)
      .multiply(new THREE.Matrix4().makeRotationY(yaw))
      .multiply(new THREE.Matrix4().makeRotationX(1.18));
    const palmLeafLen = scale * 0.34;
    for (let f = 0; f < fingerCount; f++) {
      const fNorm = (f / (fingerCount - 1)) * 2 - 1;
      const finger = buildCustomContouredLeaf(
        palmLeafLen * (1.0 - Math.abs(fNorm) * 0.42),
        0.34,
        3,
        0.18,
        colMain,
        a % 2 === 0 ? colTip : colFlower,
        rand
      );
      finger.applyMatrix4(new THREE.Matrix4().makeRotationZ(fNorm * 1.22));
      finger.applyMatrix4(mOrient);
      parts.push(finger);
    }
  }

  return parts;
}

/**
 * 17. ARCHED PINNATE FERN & PALM FRONDS ("pinnate_fern_palm_fronds")
 */
function buildPinnateFernPalmFronds(
  el: CustomBotanicalElement,
  scale: number,
  colStem: string,
  colMain: string,
  colTip: string,
  colFlower: string,
  densityMult: number,
  rand: () => number
): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const isDoumFanPalm = (el.cupDepth ?? 0.4) >= 0.58 || (el.lobeCount ?? 4) >= 8;

  if (isDoumFanPalm) {
    // Radiating stiff green Doum / Sabalites fan-palm fronds + compact drooping marcescent skirt
    const dryColBase = '#6b5436';
    const dryColTip = '#a88c5e';
    const deadSkirtCount = 8;
    for (let d = 0; d < deadSkirtCount; d++) {
      const yaw = (d / deadSkirtCount) * Math.PI * 2 + (rand() - 0.5) * 0.22;
      const dLen = scale * (0.42 + rand() * 0.14);
      const blade = buildCustomContouredLeaf(dLen, 0.24, 1, 0.35, dryColBase, dryColTip, rand);
      const m = new THREE.Matrix4()
        .makeRotationY(yaw)
        .multiply(new THREE.Matrix4().makeTranslation(0, -scale * 0.04, scale * 0.08))
        .multiply(new THREE.Matrix4().makeRotationX(2.48 + rand() * 0.24));
      blade.applyMatrix4(m);
      parts.push(blade);
    }

    const fanHeadCount = Math.max(10, Math.min(16, Math.round(12 * Math.min(1.25, densityMult))));
    const goldenFan = 2.39996323;
    for (let f = 0; f < fanHeadCount; f++) {
      const u = f / Math.max(1, fanHeadCount - 1);
      const yaw = f * goldenFan + (rand() - 0.5) * 0.16;
      const fanTilt = THREE.MathUtils.lerp(0.32, 1.38, u);
      const fLen = scale * (0.94 + (1 - Math.abs(u - 0.5)) * 0.24);
      const petioleDir = new THREE.Vector3(
        Math.cos(yaw) * Math.sin(fanTilt),
        Math.cos(fanTilt),
        Math.sin(yaw) * Math.sin(fanTilt)
      ).normalize();
      const fanTip = petioleDir.clone().multiplyScalar(fLen * 0.52);
      parts.push(
        buildSmoothCurveTube(
          [new THREE.Vector3(0, 0, 0), fanTip],
          fLen * 0.024,
          fLen * 0.012,
          4,
          4,
          colStem,
          colMain,
          rand,
          0,
          0,
          true
        )
      );

      // True wide costapalmate fan: 9 radiating slender rays fanned across [-1.05..+1.05] rad in the blade plane
      const rightAxis = new THREE.Vector3(-Math.sin(yaw), 0, Math.cos(yaw)).normalize();
      const bladeUp = new THREE.Vector3().crossVectors(rightAxis, petioleDir).normalize();
      const segments = 9;
      for (let s = 0; s < segments; s++) {
        const sNorm = (s / (segments - 1)) * 2 - 1; // -1..+1
        const spreadAngle = sNorm * 1.05;
        const rayLen = fLen * 0.62 * (1 - Math.abs(sNorm) * 0.22);
        const rayHalfW = rayLen * 0.09;

        const rayDir = petioleDir
          .clone()
          .multiplyScalar(Math.cos(spreadAngle))
          .addScaledVector(rightAxis, Math.sin(spreadAngle))
          .addScaledVector(bladeUp, -Math.abs(sNorm) * 0.14 - 0.12)
          .normalize();

        // Slender pleated diamond ray
        const rMid = rayDir.clone().multiplyScalar(rayLen * 0.48).addScaledVector(bladeUp, rayLen * 0.04);
        const rEnd = rayDir.clone().multiplyScalar(rayLen).addScaledVector(bladeUp, -rayLen * 0.08);
        const rSide = new THREE.Vector3().crossVectors(rayDir, bladeUp).normalize().multiplyScalar(rayHalfW);
        const rPos = new Float32Array([
          0, 0, 0,
          rMid.x - rSide.x, rMid.y - rSide.y, rMid.z - rSide.z,
          rMid.x + rSide.x, rMid.y + rSide.y, rMid.z + rSide.z,
          rEnd.x, rEnd.y, rEnd.z,
        ]);
        const rGeo = new THREE.BufferGeometry();
        rGeo.setAttribute('position', new THREE.BufferAttribute(rPos, 3));
        rGeo.setIndex([0, 1, 2, 1, 3, 2]);
        rGeo.computeVertexNormals();
        const rStd = ensureStandardAttributes(rGeo);
        colorizeGeometryGradient(rStd, colMain, colTip, rand, 0.04);
        rStd.translate(fanTip.x, fanTip.y, fanTip.z);
        parts.push(rStd);
      }
    }
    return parts;
  }

  const frondCount = Math.max(5, Math.min(10, Math.round(7 * Math.min(1.3, densityMult))));
  const golden = 2.39996323;

  // Compact dark woody petiole hub instead of a pale cushion blob
  const collarHub = new THREE.CylinderGeometry(scale * 0.075, scale * 0.11, scale * 0.14, 8);
  collarHub.translate(0, scale * 0.04, 0);
  const collarStd = ensureStandardAttributes(collarHub);
  colorizeGeometryGradient(collarStd, colStem, colMain, rand, 0.04);
  parts.push(collarStd);

  for (let f = 0; f < frondCount; f++) {
    const yaw = (f / frondCount) * Math.PI * 2 + (rand() - 0.5) * 0.18;
    const frondLen = scale * (1.05 + (f % 2) * 0.22);
    const rPts = [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(Math.cos(yaw) * frondLen * 0.38, frondLen * 0.42, Math.sin(yaw) * frondLen * 0.38),
      new THREE.Vector3(Math.cos(yaw) * frondLen * 0.78, frondLen * 0.34, Math.sin(yaw) * frondLen * 0.78),
      new THREE.Vector3(Math.cos(yaw) * frondLen * 1.05, frondLen * 0.05, Math.sin(yaw) * frondLen * 1.05),
    ];
    parts.push(
      buildSmoothCurveTube(rPts, frondLen * 0.032, frondLen * 0.006, 10, 5, colStem, colMain, rand, 0, 0, true)
    );

    const rCurve = new THREE.CatmullRomCurve3(rPts);
    const pinnaePairs = Math.max(7, Math.round(11 * Math.min(1.25, densityMult)));
    const sideVec = new THREE.Vector3(-Math.sin(yaw), 0, Math.cos(yaw));

    for (let p = 1; p <= pinnaePairs; p++) {
      const t = p / (pinnaePairs + 1);
      const pt = rCurve.getPointAt(t);
      const tang = rCurve.getTangentAt(t).normalize();
      const env = Math.sin(Math.pow(t, 0.65) * Math.PI);
      const pinnaLen = frondLen * 0.28 * env;

      for (const side of [-1, 1]) {
        const pinnaDir = sideVec
          .clone()
          .multiplyScalar(side * 0.85)
          .addScaledVector(tang, 0.42)
          .add(new THREE.Vector3(0, 0.18, 0))
          .normalize();
        const pinna = buildCustomContouredLeaf(
          pinnaLen,
          0.32,
          1,
          0.25,
          colMain,
          t > 0.6 ? colTip : colFlower,
          rand
        );
        const qP = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), pinnaDir);
        const mP = new THREE.Matrix4().makeRotationFromQuaternion(qP);
        mP.setPosition(pt.x, pt.y, pt.z);
        pinna.applyMatrix4(mP);
        parts.push(pinna);
      }
    }
  }

  return parts;
}

/**
 * 18. SUCCULENT FLESHY ROSETTES WITH SPINES ("succulent_fleshy_rosettes")
 */
function buildSucculentFleshyRosetteCluster(
  el: CustomBotanicalElement,
  scale: number,
  colStem: string,
  colMain: string,
  colTip: string,
  colFlower: string,
  densityMult: number,
  rand: () => number
): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const bladeCount = Math.max(20, Math.min(34, Math.round(28 * Math.min(1.25, densityMult))));
  const openness = THREE.MathUtils.clamp(el.petalOpenness ?? 0.62, 0, 1);
  const golden = 2.39996323;
  const colBase = '#' + new THREE.Color(colMain).multiplyScalar(0.55).getHexString();

  for (let b = 0; b < bladeCount; b++) {
    const u = b / Math.max(1, bladeCount - 1);
    const yaw = b * golden;
    const radDir = new THREE.Vector3(Math.cos(yaw), 0, Math.sin(yaw));
    // Cupped multi-layered Fibonacci Echeveria rosette tapering naturally down toward soil
    const topY = scale * Math.max(0.10, 0.62 - openness * 0.14 - u * 0.42);
    const spread = scale * (0.08 + Math.sqrt(u) * (0.44 + openness * 0.30));

    const bPts = [
      new THREE.Vector3(radDir.x * scale * 0.04, 0.0, radDir.z * scale * 0.04),
      new THREE.Vector3(radDir.x * spread * 0.48, topY * 0.46, radDir.z * spread * 0.48),
      new THREE.Vector3(radDir.x * spread * 0.88, topY * 0.84, radDir.z * spread * 0.88),
      new THREE.Vector3(radDir.x * spread, topY * 1.04, radDir.z * spread),
    ];
    const bladeGeos = buildSculptedFleshyClawBlade(
      bPts,
      radDir,
      scale * (0.24 + (1 - u * 0.25) * 0.10),
      scale * 0.12,
      8,
      colBase,
      colMain,
      colTip,
      colFlower,
      THREE.MathUtils.clamp(el.thornDensity ?? 0.0, 0, 1),
      el.thornLength || 0.7,
      rand
    );
    parts.push(...bladeGeos);
  }

  return parts;
}

/**
 * 19. CONIFER NEEDLE BRUSHES & PINE CONES ("conifer_needle_brushes")
 */
function buildConiferNeedleBrushCluster(
  el: CustomBotanicalElement,
  scale: number,
  colStem: string,
  colMain: string,
  colTip: string,
  colFlower: string,
  densityMult: number,
  rand: () => number
): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const golden = 2.39996323;

  // 5 spreading conifer/juniper bonsai shoots fanning horizontally & upward (not just 1 vertical stick!)
  const shootCount = 5;
  const needlesPerShoot = Math.max(18, Math.round(24 * Math.min(1.3, densityMult)));
  const shootLen = scale * 0.88;

  for (let sh = 0; sh < shootCount; sh++) {
    const shAng = sh === 0 ? 0 : ((sh - 1) / (shootCount - 1)) * Math.PI * 2 + (rand() - 0.5) * 0.35;
    const isCenter = sh === 0;
    const shSpread = isCenter ? 0.08 : 0.72 + (sh % 2) * 0.22;
    const shRise = isCenter ? 0.62 : 0.24 + (sh % 2) * 0.14;
    const sEnd = new THREE.Vector3(
      Math.cos(shAng) * shootLen * shSpread,
      shootLen * shRise,
      Math.sin(shAng) * shootLen * shSpread
    );
    const sMid = sEnd.clone().multiplyScalar(0.5);
    sMid.y += shootLen * 0.06;
    const sCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), sMid, sEnd]);

    parts.push(
      buildSmoothCurveTube(
        [new THREE.Vector3(0, -shootLen * 0.05, 0), sMid, sEnd],
        scale * 0.045,
        scale * 0.016,
        5,
        5,
        colStem,
        colStem,
        rand,
        3,
        0.08,
        true
      )
    );

    // Dense radial 3D conifer/juniper needle fascicles along each fanning shoot
    for (let n = 0; n < needlesPerShoot; n++) {
      const t = 0.18 + (n / needlesPerShoot) * 0.82;
      const pt = sCurve.getPointAt(t);
      const ang = n * golden + sh * 1.1;
      const nLen = scale * (0.28 + (1 - t * 0.3) * 0.24);
      const nDir = new THREE.Vector3(
        Math.cos(ang) * 0.82,
        0.52 + (1 - t) * 0.25,
        Math.sin(ang) * 0.82
      ).normalize();

      const needle = new THREE.ConeGeometry(scale * 0.028, nLen, 4, 1);
      needle.translate(0, nLen * 0.48, 0);
      const qN = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), nDir);
      const mN = new THREE.Matrix4().makeRotationFromQuaternion(qN);
      mN.setPosition(pt.x, pt.y, pt.z);
      needle.applyMatrix4(mN);
      const nStd = ensureStandardAttributes(needle);
      colorizeGeometryGradient(nStd, colMain, n % 3 === 0 ? colTip : colMain, rand, 0.05);
      parts.push(nStd);
    }
  }

  // 2 Sculpted Woody Pine Cones hanging near the base of the brush
  for (let c = 0; c < 2; c++) {
    const cAng = c * Math.PI + 0.5;
    const coneH = scale * 0.34;
    const coneR = scale * 0.14;
    const pCone = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.001, 0),
        new THREE.Vector2(coneR * 0.85, coneH * 0.25),
        new THREE.Vector2(coneR, coneH * 0.55),
        new THREE.Vector2(coneR * 0.65, coneH * 0.85),
        new THREE.Vector2(0.001, coneH),
      ],
      7
    );
    pCone.rotateX(2.4);
    pCone.rotateY(cAng);
    pCone.translate(Math.cos(cAng) * scale * 0.08, shootLen * 0.28, Math.sin(cAng) * scale * 0.08);
    const pcStd = ensureStandardAttributes(pCone);
    colorizeGeometryGradient(pcStd, colStem, colFlower, rand, 0.05);
    parts.push(pcStd);
  }

  return parts;
}

/**
 * 20. IMPERIAL LOTUS / MAGNOLIA COROLLA CROWN WITH SEED TORUS ("lotus_magnolia_corolla_crown")
 */
function buildLotusMagnoliaCorollaCrown(
  el: CustomBotanicalElement,
  scale: number,
  colStem: string,
  colMain: string,
  colTip: string,
  colFlower: string,
  colAccent: string,
  densityMult: number,
  rand: () => number
): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const openness = THREE.MathUtils.clamp(el.petalOpenness ?? 0.72, 0, 1);
  const rad = Math.max(0.36, scale * 0.92);

  // 1. Sculpted woody calyx receptacle socket
  const calyx = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.001, -rad * 0.14),
      new THREE.Vector2(rad * 0.22, 0),
      new THREE.Vector2(rad * 0.36, rad * 0.14),
      new THREE.Vector2(0.001, rad * 0.18),
    ],
    10
  );
  const calStd = ensureStandardAttributes(calyx);
  colorizeGeometryGradient(calStd, colStem, colMain, rand, 0.04);
  parts.push(calStd);

  // 2. Three concentric cupped tiers of wide obovate Lotus petals (rich carmine-magenta to rose-pink rims)
  const petalBaseCount = Math.max(7, Math.min(12, el.lobeCount || 8));
  const tiers = [
    { count: petalBaseCount, len: rad * 0.98, width: rad * 0.56, tilt: THREE.MathUtils.lerp(0.68, 1.24, openness), y: rad * 0.08, c0: colMain, c1: colTip },
    { count: petalBaseCount + 2, len: rad * 0.86, width: rad * 0.48, tilt: THREE.MathUtils.lerp(0.45, 0.94, openness), y: rad * 0.12, c0: colAccent, c1: colMain },
    { count: petalBaseCount, len: rad * 0.68, width: rad * 0.38, tilt: THREE.MathUtils.lerp(0.24, 0.58, openness), y: rad * 0.16, c0: colMain, c1: colTip },
  ];
  tiers.forEach((tier, tIdx) => {
    for (let p = 0; p < tier.count; p++) {
      const yaw = (p / tier.count) * Math.PI * 2 + tIdx * 0.28 + (rand() - 0.5) * 0.06;
      const petal = buildSculptedCuppedPetal(
        tier.len,
        tier.width,
        tier.len * 0.22,
        tier.len * 0.14,
        tier.c0,
        tier.c1,
        tier.c1,
        rand
      );
      const m = new THREE.Matrix4()
        .makeTranslation(Math.cos(yaw) * rad * 0.18, tier.y, Math.sin(yaw) * rad * 0.18)
        .multiply(new THREE.Matrix4().makeRotationY(Math.PI * 0.5 - yaw))
        .multiply(new THREE.Matrix4().makeRotationX(tier.tilt));
      petal.applyMatrix4(m);
      parts.push(petal);
    }
  });

  // 3. Ring of delicate golden lotus stamens surrounding the central seed receptacle
  const stamenCount = Math.max(18, Math.min(32, Math.round(24 * densityMult)));
  for (let st = 0; st < stamenCount; st++) {
    const ang = (st / stamenCount) * Math.PI * 2;
    const sH = rad * 0.34;
    const fCurve = [
      new THREE.Vector3(Math.cos(ang) * rad * 0.24, rad * 0.16, Math.sin(ang) * rad * 0.24),
      new THREE.Vector3(Math.cos(ang) * rad * 0.34, rad * 0.16 + sH * 0.72, Math.sin(ang) * rad * 0.34),
      new THREE.Vector3(Math.cos(ang) * rad * 0.36, rad * 0.16 + sH, Math.sin(ang) * rad * 0.36),
    ];
    parts.push(
      buildSmoothCurveTube(fCurve, rad * 0.012, rad * 0.008, 4, 4, colFlower, '#fef08a', rand, 0, 0, false)
    );
  }

  // 4. Prominent Sacred Lotus flat-topped obconical golden seed-pod receptacle torus + 12 embedded seeds
  const podScale = THREE.MathUtils.lerp(0.65, 1.0, openness);
  const podH = rad * 0.52 * podScale;
  const podTopR = rad * 0.34 * podScale;
  const seedTorus = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.001, rad * 0.10),
      new THREE.Vector2(podTopR * 0.38, rad * 0.10 + podH * 0.35),
      new THREE.Vector2(podTopR * 0.94, rad * 0.10 + podH * 0.88),
      new THREE.Vector2(podTopR, rad * 0.10 + podH * 0.98),
      new THREE.Vector2(0.001, rad * 0.10 + podH),
    ],
    14
  );
  const stStd = ensureStandardAttributes(seedTorus);
  colorizeGeometryGradient(stStd, '#854d0e', colFlower || '#eab308', rand, 0.04);
  parts.push(stStd);

  const golden = 2.39996323;
  for (let s = 0; s < 12; s++) {
    const r = s === 0 ? 0 : Math.sqrt(s / 12) * podTopR * 0.76;
    const ang = s * golden;
    const seed = new THREE.IcosahedronGeometry(podTopR * 0.145, 1);
    seed.scale(0.88, 1.38, 0.88);
    seed.translate(Math.cos(ang) * r, rad * 0.10 + podH * 1.02, Math.sin(ang) * r);
    const sStd = ensureStandardAttributes(seed);
    colorizeGeometryGradient(sStd, '#713f12', '#fef08a', rand, 0.03);
    parts.push(sStd);
  }

  return parts;
}

/**
 * 21. PASSIONFLOWER RADIAL FILAMENT CORONA ("passionflower_filament_corona")
 */
function buildPassionflowerFilamentCorona(
  el: CustomBotanicalElement,
  scale: number,
  colStem: string,
  colMain: string,
  colTip: string,
  colFlower: string,
  colAccent: string,
  densityMult: number,
  rand: () => number
): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const rad = Math.max(0.35, scale * 0.85);

  // 1. Welded Calyx Cup
  const calyx = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.001, -rad * 0.18),
      new THREE.Vector2(rad * 0.25, 0),
      new THREE.Vector2(rad * 0.38, rad * 0.14),
      new THREE.Vector2(0.001, rad * 0.18),
    ],
    10
  );
  const calStd = ensureStandardAttributes(calyx);
  colorizeGeometryGradient(calStd, colStem, colMain, rand, 0.03);
  parts.push(calStd);

  // 2. Perianth Sepals & Petals (open from closed bud at 0 to reflexed starburst at 1)
  const openness = THREE.MathUtils.clamp(el.petalOpenness ?? 0.78, 0, 1);
  const petalCount = Math.max(6, Math.min(14, el.lobeCount ? Math.round(el.lobeCount * 1.25) : 10));
  const petalTiltBase = THREE.MathUtils.lerp(0.12, 1.32, openness);
  const petalTipCup = THREE.MathUtils.lerp(-rad * 0.24, rad * 0.14, openness);
  for (let p = 0; p < petalCount; p++) {
    const pAng = (p / petalCount) * Math.PI * 2;
    const petal = buildSculptedCuppedPetal(
      rad * 0.95,
      rad * 0.36,
      rad * 0.18 * THREE.MathUtils.lerp(1.1, 0.65, openness),
      petalTipCup,
      colMain,
      p % 2 === 0 ? colTip : colFlower,
      colTip,
      rand
    );
    const mP = new THREE.Matrix4()
      .makeTranslation(0, rad * 0.1, 0)
      .multiply(new THREE.Matrix4().makeRotationY(pAng))
      .multiply(new THREE.Matrix4().makeRotationX(petalTiltBase + (p % 2) * 0.1 * openness));
    petal.applyMatrix4(mP);
    parts.push(petal);
  }

  // 3. Radial Halo Corona of Wavy Filaments
  const coronaRays = Math.max(20, Math.round(32 * Math.min(1.3, densityMult)));
  for (let c = 0; c < coronaRays; c++) {
    const cAng = (c / coronaRays) * Math.PI * 2;
    const rLen = rad * (0.68 + (c % 2) * 0.16);
    const horizSpread = THREE.MathUtils.lerp(0.24, 1.04, openness);
    const midY = rad * THREE.MathUtils.lerp(0.55, 0.25, openness);
    const tipY = rad * THREE.MathUtils.lerp(0.76, 0.16, openness);
    const pts = [
      new THREE.Vector3(Math.cos(cAng) * rad * 0.12, rad * 0.15, Math.sin(cAng) * rad * 0.12),
      new THREE.Vector3(Math.cos(cAng) * rLen * 0.55 * horizSpread, midY, Math.sin(cAng) * rLen * 0.55 * horizSpread),
      new THREE.Vector3(Math.cos(cAng) * rLen * horizSpread, tipY, Math.sin(cAng) * rLen * horizSpread),
    ];
    parts.push(
      buildSmoothCurveTube(pts, rad * 0.022, rad * 0.008, 6, 4, colFlower, colAccent, rand, 0, 0, true)
    );
  }

  // 4. Central Elevated Androgynophore Column + Ovary Globe + 3 Stigmas
  const colH = rad * 0.58;
  parts.push(
    buildSmoothCurveTube(
      [new THREE.Vector3(0, rad * 0.1, 0), new THREE.Vector3(0, colH, 0)],
      rad * 0.065,
      rad * 0.045,
      5,
      6,
      colStem,
      colAccent,
      rand,
      0,
      0,
      false
    )
  );
  const ovary = new THREE.IcosahedronGeometry(rad * 0.15, 1);
  ovary.scale(0.9, 1.25, 0.9);
  ovary.translate(0, colH, 0);
  const ovStd = ensureStandardAttributes(ovary);
  colorizeGeometryGradient(ovStd, colMain, colAccent, rand, 0.03);
  parts.push(ovStd);

  for (let s = 0; s < 3; s++) {
    const sAng = (s / 3) * Math.PI * 2;
    const stPts = [
      new THREE.Vector3(0, colH + rad * 0.1, 0),
      new THREE.Vector3(Math.cos(sAng) * rad * 0.28, colH + rad * 0.24, Math.sin(sAng) * rad * 0.28),
    ];
    parts.push(
      buildSmoothCurveTube(stPts, rad * 0.028, rad * 0.055, 5, 5, colFlower, colAccent, rand, 0, 0, false)
    );
  }

  return parts;
}

/**
 * 22. HELICONIA / BIRD OF PARADISE KEEL BRACT CANDELABRA ("heliconia_bract_candelabra")
 * True pendulous cascading Heliconia rostrata: arching top peduncle + descending distichous
 * zigzag rachis + 7-9 boat-shaped (cymbiform) scarlet keel bracts with golden-yellow tips & lip margins.
 */
function buildHeliconiaBractCandelabra(
  el: CustomBotanicalElement,
  scale: number,
  colStem: string,
  colMain: string,
  colTip: string,
  colFlower: string,
  colAccent: string,
  densityMult: number,
  rand: () => number
): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const bractCount = Math.max(6, Math.min(10, Math.round((el.padLayers || 7) * 1.15)));
  const totalDrop = scale * 1.38;
  const openness = THREE.MathUtils.clamp(el.petalOpenness ?? 0.68, 0.15, 1);

  // 1. Arching Peduncle Hook at the top of the herbaceous stem + Pendulous Zigzag Rachis
  const rachisPts: THREE.Vector3[] = [
    new THREE.Vector3(0, -scale * 0.08, 0),
    new THREE.Vector3(scale * 0.06, scale * 0.18, 0),
    new THREE.Vector3(scale * 0.18, scale * 0.22, 0),
  ];
  const bractNodes: { pos: THREE.Vector3; side: number; u: number }[] = [];

  for (let b = 0; b < bractCount; b++) {
    const u = b / Math.max(1, bractCount - 1);
    const side = b % 2 === 0 ? 1 : -1;
    const zigAmp = scale * THREE.MathUtils.lerp(0.13, 0.06, u);
    const yPos = scale * 0.14 - u * totalDrop;
    const nodePos = new THREE.Vector3(scale * 0.18 + side * zigAmp, yPos, (b % 2 === 0 ? 1 : -1) * scale * 0.015);
    rachisPts.push(nodePos);
    bractNodes.push({ pos: nodePos, side, u });
  }

  parts.push(
    buildSmoothCurveTube(
      rachisPts,
      scale * 0.058,
      scale * 0.024,
      bractCount * 4,
      7,
      colMain,
      colTip,
      rand,
      2,
      0.04,
      true
    )
  );

  // Helper: Boat-shaped (cymbiform) folded keel bract with scarlet base/body and golden-yellow margin/beak
  const buildCymbiformBoatBract = (
    bractLen: number,
    keelDepth: number,
    wallWidth: number
  ): THREE.BufferGeometry => {
    const segL = 10;
    const profPts = 5; // 0: left lip, 1: left wall, 2: bottom keel ridge, 3: right wall, 4: right lip
    const positions: number[] = [];
    const colors: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    const cScarlet = new THREE.Color(colMain || '#dc2626');
    const cCrimsonBase = cScarlet.clone().multiplyScalar(0.75);
    const cGoldTip = new THREE.Color(colTip || '#facc15');
    const cLimeEdge = new THREE.Color(colAccent || '#84cc16');

    for (let i = 0; i <= segL; i++) {
      const t = i / segL; // 0 = rachis attachment, 1 = pointed beak tip
      // Boat envelope: swells at t=0.28, tapers to a sharp beak at t=1.0
      const env = Math.sin(Math.pow(t, 0.62) * Math.PI);
      const localX = t * bractLen;
      // Slight upward curve toward the beak tip
      const archY = Math.sin(t * Math.PI) * keelDepth * 0.25 + t * t * keelDepth * 0.35;
      const d = keelDepth * env;
      const w = wallWidth * env;

      const crossProfile: [number, number, number][] = [
        [localX, archY + d * 0.48, -w], // 0: left upper lip
        [localX, archY + d * 0.05, -w * 0.72], // 1: left flank
        [localX, archY - d * 0.58, 0], // 2: sharp lower V-keel
        [localX, archY + d * 0.05, w * 0.72], // 3: right flank
        [localX, archY + d * 0.48, w], // 4: right upper lip
      ];

      for (let p = 0; p < profPts; p++) {
        const [px, py, pz] = crossProfile[p];
        positions.push(px, py, pz);
        uvs.push(t, p / (profPts - 1));

        // Color distribution: deep scarlet at base/keel, golden-yellow along upper lips and distal beak (t > 0.72)
        const isLip = p === 0 || p === profPts - 1;
        let vCol = cCrimsonBase.clone().lerp(cScarlet, Math.min(1, t * 1.4));
        const goldMix = THREE.MathUtils.smoothstep(t, 0.64, 0.92);
        if (isLip) {
          vCol.lerp(cGoldTip, 0.75);
          if (t > 0.7) vCol.lerp(cLimeEdge, 0.35);
        } else if (goldMix > 0) {
          vCol.lerp(cGoldTip, goldMix * 0.92);
          if (t > 0.85) vCol.lerp(cLimeEdge, (t - 0.85) * 2.2);
        }
        colors.push(vCol.r, vCol.g, vCol.b);
      }
    }

    for (let i = 0; i < segL; i++) {
      for (let p = 0; p < profPts - 1; p++) {
        const a = i * profPts + p;
        const b = (i + 1) * profPts + p;
        const c = (i + 1) * profPts + (p + 1);
        const d = i * profPts + (p + 1);
        indices.push(a, b, d, b, c, d);
        // Backface so the inside of the boat trough is also solid
        indices.push(a, d, b, b, d, c);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    const nonIdx = geo.toNonIndexed();
    geo.dispose();
    nonIdx.computeVertexNormals();
    return ensureStandardAttributes(nonIdx);
  };

  // 2. Place alternating left/right boat bracts & emerging tubular florets along the hanging rachis
  for (let b = 0; b < bractNodes.length; b++) {
    const { pos, side, u } = bractNodes[b];
    // Upper bracts are longer, lower terminal bracts taper down
    const bLen = scale * THREE.MathUtils.lerp(0.68, 0.34, u) * (0.85 + openness * 0.25);
    const keelD = bLen * 0.26;
    const wallW = bLen * 0.14;

    const bractGeo = buildCymbiformBoatBract(bLen, keelD, wallW);
    // Point outward to left (-X) or right (+X) and angle slightly downward like Lobster-Claw Heliconia
    const downTilt = THREE.MathUtils.lerp(-0.18, -0.46, openness) - u * 0.15;
    if (side < 0) {
      bractGeo.scale(-1, 1, 1);
      // Flip normals after negative X scale
      const posAttr = bractGeo.attributes.position;
      for (let i = 0; i < posAttr.count; i += 3) {
        const x1 = posAttr.getX(i + 1), y1 = posAttr.getY(i + 1), z1 = posAttr.getZ(i + 1);
        const x2 = posAttr.getX(i + 2), y2 = posAttr.getY(i + 2), z2 = posAttr.getZ(i + 2);
        posAttr.setXYZ(i + 1, x2, y2, z2);
        posAttr.setXYZ(i + 2, x1, y1, z1);
      }
      bractGeo.computeVertexNormals();
    }
    bractGeo.rotateZ(side * downTilt);
    bractGeo.rotateY(side * ((b % 3) - 1) * 0.08);
    bractGeo.translate(pos.x, pos.y, pos.z);
    parts.push(bractGeo);

    // 2 Tubular Yellow/Green Nectar Florets peeking out of the upper boat trough
    for (let f = 0; f < 2; f++) {
      const fDist = bLen * (0.32 + f * 0.22);
      const fH = bLen * (0.24 - f * 0.04);
      const fPts = [
        new THREE.Vector3(pos.x + side * fDist * 0.75, pos.y + fDist * Math.sin(downTilt) * 0.5, pos.z),
        new THREE.Vector3(
          pos.x + side * (fDist + fH * 0.45),
          pos.y + fDist * Math.sin(downTilt) * 0.5 + fH * 0.75,
          pos.z + (f === 0 ? 1 : -1) * wallW * 0.25
        ),
      ];
      parts.push(
        buildSmoothCurveTube(fPts, wallW * 0.24, wallW * 0.08, 5, 5, colTip, colAccent, rand, 0, 0, true)
      );
    }
  }

  return parts;
}

/**
 * 23. DEHISCENT SEED PODS, CONES & GLOWING SEEDS ("dehiscent_seed_pods_coronas")
 */
function buildDehiscentSeedPodsAndCoronas(
  el: CustomBotanicalElement,
  scale: number,
  colStem: string,
  colMain: string,
  colTip: string,
  colFlower: string,
  colAccent: string,
  densityMult: number,
  rand: () => number
): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const podCount = Math.max(3, Math.min(6, Math.round((el.padLayers || 4) * 0.9)));
  const golden = 2.39996323;

  const hub = buildSculptedCloudCushionCore(
    scale * 0.22,
    scale * 0.15,
    scale * 0.22,
    colStem,
    colMain,
    colTip,
    densityMult,
    rand
  );
  parts.push(hub);

  for (let p = 0; p < podCount; p++) {
    const pYaw = p * golden;
    const pTilt = 0.25 + (p / podCount) * 0.55;
    const podScale = scale * (0.52 + (1 - p / podCount) * 0.18);

    const mPod = new THREE.Matrix4()
      .makeRotationY(pYaw)
      .multiply(new THREE.Matrix4().makeRotationX(pTilt))
      .multiply(new THREE.Matrix4().makeTranslation(0, scale * 0.12, 0));

    // 4 Split Dehiscent Woody Husk Valves curling open with petalOpenness
    const openness = THREE.MathUtils.clamp(el.petalOpenness ?? 0.65, 0, 1);
    const valves = 4;
    for (let v = 0; v < valves; v++) {
      const vAng = (v / valves) * Math.PI * 2;
      const husk = buildSculptedCuppedPetal(
        podScale,
        podScale * 0.48,
        podScale * 0.28,
        THREE.MathUtils.lerp(-podScale * 0.14, podScale * 0.24, openness),
        colStem,
        colMain,
        colTip,
        rand
      );
      husk.rotateX(THREE.MathUtils.lerp(0.06, 0.92, openness));
      husk.rotateY(vAng);
      husk.applyMatrix4(mPod);
      parts.push(husk);
    }

    // Cluster of 6 Glossy Seeds exposed inside the split capsule
    for (let s = 0; s < 6; s++) {
      const sAng = s * golden;
      const sR = podScale * (s === 0 ? 0 : 0.18);
      const sY = podScale * (0.35 + (s % 3) * 0.16);
      const seed = new THREE.IcosahedronGeometry(podScale * 0.15, 1);
      seed.scale(0.88, 1.25, 0.88);
      seed.translate(Math.cos(sAng) * sR, sY, Math.sin(sAng) * sR);
      seed.applyMatrix4(mPod);
      const sStd = ensureStandardAttributes(seed);
      colorizeGeometryGradient(sStd, colFlower, colAccent, rand, 0.03);
      parts.push(sStd);
    }
  }

  return parts;
}

/**
 * 24. CARNIVOROUS NEPENTHES PITCHER TRAPS WITH PERISTOME & OPERCULUM ("carnivorous_nepenthes_pitchers")
 */
function buildCarnivorousNepenthesPitchers(
  el: CustomBotanicalElement,
  scale: number,
  colStem: string,
  colMain: string,
  colTip: string,
  colFlower: string,
  colAccent: string,
  densityMult: number,
  rand: () => number
): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const pitcherCount = Math.max(2, Math.min(5, Math.round((el.spiralArms || 3))));
  const golden = 2.39996323;

  const baseCushion = buildSculptedCloudCushionCore(
    scale * 0.22,
    scale * 0.14,
    scale * 0.22,
    colStem,
    colMain,
    colTip,
    densityMult,
    rand
  );
  parts.push(baseCushion);

  for (let p = 0; p < pitcherCount; p++) {
    const yaw = p * golden;
    const pH = scale * (0.78 + (p === 0 ? 0.18 : 0));
    const pR = pH * 0.34;
    const offsetX = p === 0 ? 0 : Math.cos(yaw) * scale * 0.42;
    const offsetZ = p === 0 ? 0 : Math.sin(yaw) * scale * 0.42;
    const offsetY = p === 0 ? 0 : -scale * 0.12;

    // Curved tendril connecting base to bottom of pitcher
    if (p > 0) {
      parts.push(
        buildSmoothCurveTube(
          [
            new THREE.Vector3(0, 0, 0),
            new THREE.Vector3(offsetX * 0.6, offsetY - pH * 0.18, offsetZ * 0.6),
            new THREE.Vector3(offsetX, offsetY, offsetZ),
          ],
          pR * 0.14,
          pR * 0.12,
          8,
          5,
          colStem,
          colMain,
          rand,
          0,
          0,
          false
        )
      );
    }

    // Sculpted Pitcher Body (swollen digestive belly -> narrow waist -> flared mouth)
    const bodyLathe = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.001, 0),
        new THREE.Vector2(pR * 0.65, pH * 0.12),
        new THREE.Vector2(pR * 1.05, pH * 0.36),
        new THREE.Vector2(pR * 0.76, pH * 0.68),
        new THREE.Vector2(pR * 0.92, pH * 0.94),
        new THREE.Vector2(pR * 0.78, pH * 0.96),
        new THREE.Vector2(pR * 0.55, pH * 0.25),
        new THREE.Vector2(0.001, pH * 0.22),
      ],
      Math.max(10, Math.round(14 * densityMult))
    );
    bodyLathe.translate(offsetX, offsetY, offsetZ);
    const bStd = ensureStandardAttributes(bodyLathe);
    colorizeGeometryGradient(bStd, colMain, colTip, rand, 0.05);
    parts.push(bStd);

    // Ribbed Peristome Collar Torus around the pitcher mouth
    const peristome = new THREE.TorusGeometry(pR * 0.88, pR * 0.15, 8, 18);
    peristome.rotateX(Math.PI * 0.5 - 0.18);
    peristome.translate(offsetX, offsetY + pH * 0.95, offsetZ);
    const perStd = ensureStandardAttributes(peristome);
    colorizeGeometryGradient(perStd, colFlower, colAccent, rand, 0.04);
    parts.push(perStd);

    // Overhanging Operculum Lid above the mouth
    const lid = buildSculptedCuppedPetal(
      pR * 1.45,
      pR * 1.25,
      pR * 0.35,
      -pR * 0.45,
      colFlower,
      colTip,
      colAccent,
      rand
    );
    const mLid = new THREE.Matrix4()
      .makeTranslation(offsetX, offsetY + pH * 0.96, offsetZ - pR * 0.78)
      .multiply(new THREE.Matrix4().makeRotationX(0.95));
    lid.applyMatrix4(mLid);
    parts.push(lid);
  }

  return parts;
}

/**
 * 25. CONICAL FLORAL SPIKE / DENSE BRACT RACEME ("conical_floral_spike")
 */
function buildConicalFloralSpike(
  el: CustomBotanicalElement,
  scale: number,
  colStem: string,
  colMain: string,
  colTip: string,
  colFlower: string,
  colAccent: string,
  densityMult: number,
  rand: () => number
): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const openness = THREE.MathUtils.clamp(el.petalOpenness ?? 0.58, 0, 1);
  const golden = 2.39996323;

  // Blooming Agave panicle umbel cluster (golden-yellow flat-domed blossom pom-poms at the end of candelabra arms)
  // Guard against caudex/pineapple-spike species that happen to also have basal spiny claws!
  if (
    el.synthesizedBasalFoliage === 'spiny_succulent_claws' &&
    el.stemStructure !== 'scaled_armored_caudex'
  ) {
    const corymbR = scale * 0.92;
    const corymbH = scale * 0.58;
    const pedicelColor = colStem || '#4f6234';
    const floretCount = Math.max(24, Math.min(42, Math.round(30 * Math.min(1.2, densityMult))));
    parts.push(
      buildSmoothCurveTube(
        [new THREE.Vector3(0, -corymbH * 0.12, 0), new THREE.Vector3(0, corymbH * 0.55, 0)],
        corymbR * 0.14,
        corymbR * 0.08,
        6,
        6,
        pedicelColor,
        colFlower,
        rand,
        0,
        0,
        true
      )
    );
    for (let i = 0; i < floretCount; i++) {
      const u = i / Math.max(1, floretCount - 1);
      const rad = Math.sqrt(u) * corymbR * 0.86;
      const yaw = i * golden;
      const domeY = corymbH * (0.48 + (1 - u) * 0.42);
      const flLen = corymbR * (0.28 + (1 - u * 0.4) * 0.14);
      const floret = buildSculptedCuppedPetal(
        flLen,
        flLen * 0.64,
        flLen * 0.22,
        flLen * 0.12,
        colFlower,
        colAccent,
        i % 2 === 0 ? colAccent : colFlower,
        rand
      );
      const tilt = THREE.MathUtils.lerp(0.18, 0.72, u) + (openness - 0.5) * 0.2;
      const m = new THREE.Matrix4()
        .makeTranslation(Math.cos(yaw) * rad, domeY, Math.sin(yaw) * rad)
        .multiply(new THREE.Matrix4().makeRotationY(yaw))
        .multiply(new THREE.Matrix4().makeRotationX(tilt));
      floret.applyMatrix4(m);
      parts.push(floret);
    }
    return parts;
  }

  // True Red Hot Poker (Kniphofia uvaria) torch raceme when borne on herbaceous multi-stalk scapes:
  // tapering cylindrical-ovoid flame silhouette (no flat lower shelf!), canary-yellow lower drooping
  // tubular florets blending smoothly upward into tangerine-amber and blazing scarlet apical buds.
  if (el.stemStructure === 'multi_stalk_umbel_colony') {
    const kSpikeH = scale * 1.56;
    const kMaxR = scale * 0.34;
    const kStemDark = '#' + new THREE.Color(colStem || '#366323').multiplyScalar(0.75).getHexString();
    parts.push(
      buildSmoothCurveTube(
        [new THREE.Vector3(0, -kSpikeH * 0.08, 0), new THREE.Vector3(0, kSpikeH * 0.94, 0)],
        kMaxR * 0.24,
        kMaxR * 0.05,
        12,
        7,
        kStemDark,
        '#f97316',
        rand,
        0,
        0,
        true
      )
    );

    const kTotal = Math.max(76, Math.min(116, Math.round(92 * Math.min(1.2, densityMult))));
    const cCanary = new THREE.Color('#fef08a');
    const cGold = new THREE.Color('#facc15');
    const cAmber = new THREE.Color('#f97316');
    const cScarlet = new THREE.Color('#dc2626');
    const cTipDeep = new THREE.Color('#b91c1c');
    const tmpA = new THREE.Color();
    const tmpB = new THREE.Color();

    for (let i = 0; i < kTotal; i++) {
      const t = i / Math.max(1, kTotal - 1);
      const y = t * kSpikeH * 0.96;
      const yaw = i * golden;
      // Smooth spindle-ovoid radial profile tapering cleanly at BOTH the base (no flat bottom!) and flame apex
      const radialEnv =
        t < 0.28
          ? THREE.MathUtils.lerp(0.42, 1.0, Math.sin((t / 0.28) * Math.PI * 0.5))
          : Math.pow(1.0 - (t - 0.28) / 0.72, 0.72);
      const floretLen = kMaxR * (0.48 + radialEnv * 0.74);
      const floretW = floretLen * (t < 0.42 ? 0.36 : 0.31);

      // Drooping softly downward/outward at base (mature yellow flowers), arching upward to scarlet crown buds
      const tilt = THREE.MathUtils.lerp(2.08, 0.22, Math.pow(t, 1.08)) + (openness - 0.5) * 0.14;

      if (t < 0.34) {
        const u = t / 0.34;
        tmpA.copy(cCanary).lerp(cGold, u * 0.8);
        tmpB.copy(cGold).lerp(cAmber, u * 0.45);
      } else if (t < 0.66) {
        const u = (t - 0.34) / 0.32;
        tmpA.copy(cGold).lerp(cAmber, u);
        tmpB.copy(cAmber).lerp(cScarlet, u * 0.65);
      } else {
        const u = (t - 0.66) / 0.34;
        tmpA.copy(cAmber).lerp(cScarlet, 0.55 + u * 0.45);
        tmpB.copy(cScarlet).lerp(cTipDeep, u * 0.65);
      }

      const fl = buildSculptedCuppedPetal(
        floretLen,
        floretW,
        floretLen * 0.20,
        floretLen * 0.14,
        '#' + tmpA.getHexString(),
        '#' + tmpB.getHexString(),
        '#' + tmpB.getHexString(),
        rand
      );
      const radOff = kMaxR * (0.04 + radialEnv * 0.14);
      const m = new THREE.Matrix4()
        .makeTranslation(Math.cos(yaw) * radOff, y, Math.sin(yaw) * radOff)
        .multiply(new THREE.Matrix4().makeRotationY(yaw))
        .multiply(new THREE.Matrix4().makeRotationX(tilt));
      fl.applyMatrix4(m);
      parts.push(fl);
    }
    return parts;
  }

  const layers = Math.max(8, Math.min(16, Math.round((el.padLayers || 10) * 1.25)));
  const spikeH = scale * 1.52;
  const maxR = scale * 0.46;

  // Radiating crown collar of stiff spiky rosette leaves when mounted on an armored caudex (pineapple / cycad crown)
  if (el.stemStructure === 'scaled_armored_caudex') {
    const crownLeafCount = Math.max(14, Math.min(20, (el.lobeCount || 7) * 2 + 2));
    for (let cl = 0; cl < crownLeafCount; cl++) {
      const cAng = cl * golden + (rand() - 0.5) * 0.08;
      const tier = cl % 2;
      const cLen = maxR * (tier === 0 ? 2.65 : 1.95);
      const cLeaf = buildCustomContouredLeaf(
        cLen,
        0.24,
        1,
        0.36,
        colMain,
        colTip,
        rand
      );
      const cTilt = tier === 0 ? 1.24 : 0.88;
      const mC = new THREE.Matrix4()
        .makeTranslation(Math.cos(cAng) * maxR * 0.16, -spikeH * 0.01, Math.sin(cAng) * maxR * 0.16)
        .multiply(new THREE.Matrix4().makeRotationY(Math.PI * 0.5 - cAng))
        .multiply(new THREE.Matrix4().makeRotationX(cTilt));
      cLeaf.applyMatrix4(mC);
      parts.push(cLeaf);
    }
  }

  // Solid central floral rachis core so zero gaps show through between overlapping scales
  parts.push(
    buildSmoothCurveTube(
      [new THREE.Vector3(0, -spikeH * 0.08, 0), new THREE.Vector3(0, spikeH * 0.96, 0)],
      maxR * 0.34,
      maxR * 0.06,
      12,
      8,
      colStem,
      colFlower,
      rand,
      4,
      0.06,
      true
    )
  );

  // Dense two-zone Kniphofia / Torch-Lily architecture:
  // Lower 46%: tightly shingled cream/gold broader scales drooping slightly outward/downward like a pineapple bulb
  // Upper 54%: tightly packed fiery orange/crimson tubular florets pointing upward into a blazing conical spire!
  const totalFlorets = Math.max(52, Math.round(layers * 6.5 * Math.min(1.25, densityMult)));
  for (let i = 0; i < totalFlorets; i++) {
    const t = i / Math.max(1, totalFlorets - 1);
    const y = t * spikeH * 0.96;
    const yaw = i * golden;
    const isLowerScaleZone = t < 0.46;

    if (isLowerScaleZone) {
      // Broad overlapping cream/pale-gold imbricated scales forming a plump rounded lower bulb
      const zoneT = t / 0.46;
      const bulbEnv = Math.sin(zoneT * Math.PI * 0.85 + 0.25);
      const bLen = maxR * (0.42 + bulbEnv * 0.48);
      const bWidth = bLen * 0.78;
      // Slightly downward-outward shingled pitch
      const tilt = THREE.MathUtils.lerp(1.35, 1.85, 1 - zoneT) + (openness - 0.5) * 0.25;
      const bract = buildSculptedCuppedPetal(
        bLen,
        bWidth,
        bLen * 0.28,
        -bLen * 0.14,
        colTip,
        colMain,
        colTip,
        rand
      );
      const radOffset = maxR * (0.14 + bulbEnv * 0.16);
      const m = new THREE.Matrix4()
        .makeTranslation(Math.cos(yaw) * radOffset, y, Math.sin(yaw) * radOffset)
        .multiply(new THREE.Matrix4().makeRotationY(yaw))
        .multiply(new THREE.Matrix4().makeRotationX(tilt));
      bract.applyMatrix4(m);
      parts.push(bract);
    } else {
      // Narrower fiery orange/scarlet tubular florets flaring outward-upward and tapering to a sharp flame tip
      const zoneT = (t - 0.46) / 0.54;
      const coneEnv = Math.pow(1 - zoneT, 0.72);
      const fLen = maxR * (0.28 + coneEnv * 0.78);
      const fWidth = fLen * 0.36;
      const tilt = THREE.MathUtils.lerp(0.95, 0.16, zoneT) + (openness - 0.5) * 0.18;
      const floret = buildSculptedCuppedPetal(
        fLen,
        fWidth,
        fLen * 0.22,
        fLen * 0.12,
        colFlower,
        colAccent,
        zoneT > 0.6 ? colAccent : colFlower,
        rand
      );
      const radOffset = maxR * (0.04 + coneEnv * 0.18);
      const m = new THREE.Matrix4()
        .makeTranslation(Math.cos(yaw) * radOffset, y, Math.sin(yaw) * radOffset)
        .multiply(new THREE.Matrix4().makeRotationY(yaw))
        .multiply(new THREE.Matrix4().makeRotationX(tilt));
      floret.applyMatrix4(m);
      parts.push(floret);
    }
  }
  return parts;
}

/**
 * 26. TERRACED PAGODA STACKED FUNGI / BRACT CAPS ("terraced_pagoda_caps")
 */
function buildTerracedPagodaCaps(
  el: CustomBotanicalElement,
  scale: number,
  colStem: string,
  colMain: string,
  colTip: string,
  colFlower: string,
  colAccent: string,
  densityMult: number,
  rand: () => number
): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const tiers = Math.max(4, Math.min(9, Math.round(el.padLayers || 6)));
  const totalH = scale * 1.45;
  const baseR = scale * 0.78;

  parts.push(
    buildSmoothCurveTube(
      [new THREE.Vector3(0, -totalH * 0.08, 0), new THREE.Vector3(0, totalH * 0.96, 0)],
      baseR * 0.24,
      baseR * 0.1,
      10,
      7,
      colStem,
      colMain,
      rand,
      5,
      0.1,
      false
    )
  );

  for (let i = 0; i < tiers; i++) {
    const t = i / Math.max(1, tiers - 1);
    const tierR = baseR * (1.0 - t * 0.62) * (0.94 + rand() * 0.10);
    const tierY = t * totalH * 0.88 + scale * 0.14;
    const domeH = tierR * (0.34 + (el.capDomeHeight ?? 0.45) * 0.35);
    const dx = (rand() - 0.5) * baseR * 0.06;
    const dz = (rand() - 0.5) * baseR * 0.06;
    const radialCount = Math.max(20, Math.round(28 * densityMult));

    const disc = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.001, -domeH * 0.2),
        new THREE.Vector2(tierR * 0.42, -domeH * 0.1),
        new THREE.Vector2(tierR * 0.96, 0),
        new THREE.Vector2(tierR, domeH * 0.22),
        new THREE.Vector2(tierR * 0.65, domeH * 0.72),
        new THREE.Vector2(0.001, domeH),
      ],
      radialCount
    );
    const pos = disc.attributes.position as THREE.BufferAttribute;
    for (let v = 0; v < pos.count; v++) {
      const vx = pos.getX(v);
      const vz = pos.getZ(v);
      const rNorm = Math.hypot(vx, vz) / Math.max(0.001, tierR);
      if (rNorm > 0.45) {
        const ang = Math.atan2(vz, vx);
        pos.setY(v, pos.getY(v) + Math.sin(ang * 7 + i) * domeH * 0.09 * rNorm);
      }
    }
    disc.computeVertexNormals();
    disc.translate(dx, tierY, dz);
    const dStd = ensureStandardAttributes(disc);
    colorizeGeometryGradient(dStd, colMain, colTip, rand, 0.04);
    parts.push(dStd);

    // Glowing phosphor rim torus matching the exact cap skirt wave & offset
    const rimRing = new THREE.TorusGeometry(tierR * 0.84, tierR * 0.036, 6, radialCount);
    rimRing.rotateX(Math.PI * 0.5);
    const rPos = rimRing.attributes.position as THREE.BufferAttribute;
    for (let v = 0; v < rPos.count; v++) {
      const rx = rPos.getX(v);
      const rz = rPos.getZ(v);
      const ang = Math.atan2(rz, rx);
      rPos.setY(v, rPos.getY(v) + Math.sin(ang * 7 + i) * domeH * 0.085);
    }
    rimRing.computeVertexNormals();
    rimRing.translate(dx, tierY - domeH * 0.02, dz);
    const rStd = ensureStandardAttributes(rimRing);
    colorizeGeometryGradient(rStd, colFlower, colAccent, rand, 0.03);
    parts.push(rStd);
  }
  return parts;
}

/**
 * 27. CURLED WITCH-HAT MUSHROOM CAP WITH 3D WARTS ("curled_witchhat_mushroom_cap")
 */
function buildCurledWitchhatMushroomCap(
  el: CustomBotanicalElement,
  scale: number,
  colStem: string,
  colMain: string,
  colTip: string,
  colFlower: string,
  colAccent: string,
  densityMult: number,
  rand: () => number
): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const capR = scale * 0.72;
  const coneH = scale * (1.15 + (el.capDomeHeight ?? 0.65) * 0.55);

  // Bell base flared skirt + curled spiral horn tip
  const spinePts: THREE.Vector3[] = [];
  const steps = 18;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const curl = Math.pow(Math.max(0, t - 0.42) / 0.58, 1.8) * Math.PI * 1.45;
    const x = Math.sin(curl) * capR * 0.48 * Math.pow(t, 1.5);
    const y = Math.pow(t, 0.78) * coneH - Math.max(0, Math.cos(curl) < 0 ? Math.abs(Math.cos(curl)) * capR * 0.22 : 0);
    const z = (1 - Math.cos(curl)) * capR * 0.24 * t;
    spinePts.push(new THREE.Vector3(x, y, z));
  }
  const curve = new THREE.CatmullRomCurve3(spinePts);
  const segs = Math.max(24, Math.round(32 * densityMult));
  const radSegs = Math.max(24, Math.round(32 * densityMult));
  const frames = computeTwistFreeFrames(curve, segs);

  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const colLow = new THREE.Color(colMain);
  const colMid = new THREE.Color(colFlower);
  const colTop = new THREE.Color(colTip);
  const tempC = new THREE.Color();

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const pt = curve.getPointAt(t);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    // Flared bell rim near t=0..0.18 tapering smoothly to curled whip apex
    const radius =
      t < 0.08
        ? capR * THREE.MathUtils.lerp(0.88, 1.0, t / 0.08)
        : capR * Math.pow(1 - (t - 0.08) / 0.92, 1.45);
    tempC.copy(t < 0.5 ? colLow : colMid).lerp(t < 0.5 ? colMid : colTop, (t % 0.5) * 2.0);
    for (let j = 0; j <= radSegs; j++) {
      const th = (j / radSegs) * Math.PI * 2;
      const flute = t < 0.35 ? 1 + Math.sin(th * 9) * 0.09 * (1 - t / 0.35) : 1;
      const rx = radius * flute;
      positions.push(
        pt.x + (Math.cos(th) * N.x + Math.sin(th) * B.x) * rx,
        pt.y + (Math.cos(th) * N.y + Math.sin(th) * B.y) * rx,
        pt.z + (Math.cos(th) * N.z + Math.sin(th) * B.z) * rx
      );
      colors.push(tempC.r, tempC.g, tempC.b);
    }
  }
  const stride = radSegs + 1;
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < radSegs; j++) {
      const a = i * stride + j;
      const b = a + stride;
      indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const capGeo = new THREE.BufferGeometry();
  capGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  capGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  capGeo.setIndex(indices);
  capGeo.computeVertexNormals();
  parts.push(ensureStandardAttributes(capGeo));

  // Sub-cap stem collar at (0,0,0)
  const collar = new THREE.CylinderGeometry(capR * 0.24, capR * 0.16, capR * 0.24, 10);
  collar.translate(0, capR * 0.04, 0);
  const colStd = ensureStandardAttributes(collar);
  colorizeGeometryGradient(colStd, colStem, colMain, rand, 0.03);
  parts.push(colStd);

  // Raised 3D contrasting warts/spots across the bell & lower horn
  const spotCount = Math.max(8, Math.round(18 * (el.capSpotDensity ?? 0.72)));
  const golden = 2.39996323;
  for (let s = 0; s < spotCount; s++) {
    const t = 0.08 + (s / spotCount) * 0.56;
    const pt = curve.getPointAt(t);
    const frameIdx = Math.min(segs, Math.round(t * segs));
    const N = frames.normals[frameIdx];
    const B = frames.binormals[frameIdx];
    const rAtT = capR * Math.pow(1 - (t - 0.08) / 0.92, 1.45);
    const ang = s * golden;
    const out = new THREE.Vector3(
      Math.cos(ang) * N.x + Math.sin(ang) * B.x,
      Math.cos(ang) * N.y + Math.sin(ang) * B.y,
      Math.cos(ang) * N.z + Math.sin(ang) * B.z
    ).normalize();
    const wartR = capR * (0.055 + rand() * 0.045);
    const wart = new THREE.IcosahedronGeometry(wartR, 1);
    wart.scale(1.0, 0.55, 1.0);
    const qWart = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), out);
    const mWart = new THREE.Matrix4().makeRotationFromQuaternion(qWart);
    mWart.setPosition(
      pt.x + out.x * rAtT * 0.94,
      pt.y + out.y * rAtT * 0.94,
      pt.z + out.z * rAtT * 0.94
    );
    wart.applyMatrix4(mWart);
    const wStd = ensureStandardAttributes(wart);
    colorizeGeometryGradient(wStd, colAccent, colTip, rand, 0.03);
    parts.push(wStd);
  }
  return parts;
}

/**
 * 28. SPOTTED ORCHID / LABELLUM COROLLA WITH CURLING TENDRILS ("spotted_orchid_labellum_corolla")
 * Fully cohesive anatomical Phalaenopsis / Cattleya orchid:
 *  - Calyx receptacle cup that wraps cleanly over the pedicel tip.
 *  - Dorsal sepal (top center) + 2 lower lateral sepals + 2 broad lateral wing petals (butterfly wings).
 *  - Cupped labellum pouch (lower lip) with lateral throat lobes flanking the central column.
 *  - Central gynostemium column arising directly from the receptacle base (0,0,0) with anther cap & callus crest.
 *  - Curling labellum tendrils (cirrhi) originating seamlessly from the apex of the lip midlobe (0 mid-air floating!).
 */
function buildSpottedOrchidLabellumCorolla(
  el: CustomBotanicalElement,
  scale: number,
  colStem: string,
  colMain: string,
  colTip: string,
  colFlower: string,
  colAccent: string,
  densityMult: number,
  rand: () => number
): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const openness = THREE.MathUtils.clamp(el.petalOpenness ?? 0.88, 0.65, 1.0);
  // Hero single-bloom orchids span up to ~1.35m; multi-bloom raceme florets stay compact (~18-38cm)
  const rad = THREE.MathUtils.clamp(
    scale * 0.95,
    0.14,
    el.stemStructure === 'swollen_ovary_calyx_stem' || scale > 0.45 ? 1.35 : 0.38
  );

  // 1. Welded Calyx Receptacle Cup & Hub at (0,0,0) wrapping the incoming pedicel tip
  const recep = new THREE.CylinderGeometry(rad * 0.12, rad * 0.06, rad * 0.18, 10, 1);
  recep.translate(0, -rad * 0.08, -rad * 0.04);
  const rStd = ensureStandardAttributes(recep);
  colorizeGeometryGradient(rStd, colStem, colMain, rand, 0.04);
  parts.push(rStd);

  const hub = new THREE.SphereGeometry(rad * 0.11, 10, 8);
  hub.scale(1.0, 0.75, 1.0);
  const hubStd = ensureStandardAttributes(hub);
  colorizeGeometryGradient(hubStd, colStem, colMain, rand, 0.03);
  parts.push(hubStd);

  // Helper: Generates an organic rounded orchid tepal (smooth obovate blade with soft rounded apex and gentle cupping)
  const buildOrchidTepal = (
    pLen: number,
    pWidth: number,
    isWing: boolean,
    c0: string,
    c1: string,
    c2: string
  ): THREE.BufferGeometry => {
    const rows = 12;
    const cols = 8;
    const positions: number[] = [];
    const colors: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const colorBase = new THREE.Color(c0);
    const colorMid = new THREE.Color(c1);
    const colorTip = new THREE.Color(c2);
    const tmpC = new THREE.Color();

    for (let r = 0; r <= rows; r++) {
      const v = r / rows;
      // Orchid profile: narrow base at v=0, wide rounded belly, soft rounded apex converging cleanly to 0 (never a sharp needle/horn!)
      const wProfile =
        v === 0
          ? 0.12
          : isWing
          ? Math.sin(Math.pow(v, 0.52) * Math.PI) * (1.12 + 0.18 * Math.sin(v * Math.PI)) * (1.0 - Math.pow(v, 3.8))
          : Math.sin(Math.pow(v, 0.65) * Math.PI) * (1.0 - Math.pow(v, 3.2));
      const halfW = pWidth * 0.5 * Math.max(0.01, wProfile);
      const y = v * pLen;
      // Gentle 3D cupping forward into +Z
      const bellyZ = Math.sin(v * Math.PI) * (isWing ? pLen * 0.14 : pLen * 0.10);
      const tipZ = isWing ? -Math.pow(v, 2.0) * pLen * 0.04 : Math.pow(v, 1.6) * pLen * 0.05;
      const centerZ = bellyZ + tipZ;

      for (let c = 0; c <= cols; c++) {
        const u = c / cols;
        const s = (u - 0.5) * 2; // -1 .. +1
        // Wavy delicate petal ruffle along lateral margins
        const ruffle = Math.abs(s) > 0.4 ? Math.sin(v * 10 + s * 3) * halfW * 0.06 : 0;
        const x = s * halfW + ruffle;
        const transverseCup = -Math.pow(s, 2) * halfW * (isWing ? 0.32 : 0.22);
        positions.push(x, y, centerZ + transverseCup);
        uvs.push(u, v);

        if (v < 0.38) {
          tmpC.copy(colorBase).lerp(colorMid, v / 0.38);
        } else {
          tmpC.copy(colorMid).lerp(colorTip, (v - 0.38) / 0.62);
        }
        if (Math.abs(s) > 0.65) tmpC.lerp(colorTip, 0.25);
        const jit = (rand() - 0.5) * 0.015;
        colors.push(
          THREE.MathUtils.clamp(tmpC.r + jit, 0, 1),
          THREE.MathUtils.clamp(tmpC.g + jit, 0, 1),
          THREE.MathUtils.clamp(tmpC.b + jit, 0, 1)
        );
      }
    }

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const a = r * (cols + 1) + c;
        const b = a + 1;
        const d = (r + 1) * (cols + 1) + c;
        const e = d + 1;
        indices.push(a, b, d, b, e, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return ensureStandardAttributes(geo);
  };

  // 2. Dorsal Sepal (top 12 o'clock)
  const dorsal = buildOrchidTepal(rad * 1.05, rad * 0.48, false, colMain, colTip, colTip);
  dorsal.applyMatrix4(new THREE.Matrix4().makeRotationX(-0.14 * openness));
  parts.push(dorsal);

  // 3. Two Lower Lateral Sepals (at 4:30 and 7:30 o'clock)
  for (const side of [-1, 1]) {
    const latSep = buildOrchidTepal(rad * 0.98, rad * 0.44, false, colMain, colTip, colTip);
    const m = new THREE.Matrix4()
      .makeRotationZ(side * 2.24)
      .multiply(new THREE.Matrix4().makeRotationX(0.12 * openness));
    latSep.applyMatrix4(m);
    parts.push(latSep);
  }

  // 4. Two Lateral Wing Petals (prominent butterfly wings in sapphire/cobalt, reserving golden amber for labellum)
  for (const side of [-1, 1]) {
    const wing = buildOrchidTepal(rad * 1.12, rad * 0.72, true, colMain, colTip, colTip);
    const m = new THREE.Matrix4()
      .makeRotationZ(side * 1.16)
      .multiply(new THREE.Matrix4().makeRotationX(0.14 * openness));
    wing.applyMatrix4(m);
    parts.push(wing);
  }

  // 5. Orchid Labellum (Lower Lip at 6 o'clock)
  const lipLen = rad * 0.82;
  const lipWidth = rad * 0.54;
  const lipMidlobe = buildOrchidTepal(lipLen, lipWidth, false, colFlower, colAccent, colTip);
  const lipRotX = 1.35 * openness;
  const mLab = new THREE.Matrix4()
    .makeRotationZ(Math.PI)
    .multiply(new THREE.Matrix4().makeRotationX(lipRotX));
  lipMidlobe.applyMatrix4(mLab);
  parts.push(lipMidlobe);

  // Two erect lateral throat lobes flanking the column
  for (const side of [-1, 1]) {
    const sideLobe = buildOrchidTepal(rad * 0.36, rad * 0.22, false, colAccent, colFlower, colTip);
    const mSide = new THREE.Matrix4()
      .makeTranslation(side * rad * 0.065, rad * 0.02, -rad * 0.05)
      .multiply(new THREE.Matrix4().makeRotationZ(side * 0.45))
      .multiply(new THREE.Matrix4().makeRotationX(-0.35));
    sideLobe.applyMatrix4(mSide);
    parts.push(sideLobe);
  }

  // 6. Central Gynostemium Column arising directly from (0,0,0) inside the receptacle
  const colP0 = new THREE.Vector3(0, 0, 0);
  const colP1 = new THREE.Vector3(0, rad * 0.12, -rad * 0.06);
  const colP2 = new THREE.Vector3(0, rad * 0.20, -rad * 0.14);
  const colP3 = new THREE.Vector3(0, rad * 0.24, -rad * 0.20);
  parts.push(
    buildSmoothCurveTube(
      [colP0, colP1, colP2, colP3],
      rad * 0.065,
      rad * 0.038,
      8,
      7,
      colStem,
      '#fef08a',
      rand,
      0,
      0,
      true
    )
  );

  // Golden Anther Cap attached directly onto column apex (colP3)
  const antherCap = new THREE.SphereGeometry(rad * 0.046, 10, 8);
  antherCap.scale(1.0, 0.72, 1.15);
  antherCap.translate(colP3.x, colP3.y + rad * 0.008, colP3.z - rad * 0.008);
  const acStd = ensureStandardAttributes(antherCap);
  colorizeGeometryGradient(acStd, colAccent || '#f59e0b', '#fde047', rand, 0.02);
  parts.push(acStd);

  // Golden Callus Crest nodules nestled firmly on the lip base flanking the column
  for (const side of [-1, 1]) {
    const nodule = new THREE.SphereGeometry(rad * 0.032, 8, 8);
    nodule.scale(1.1, 0.8, 1.0);
    nodule.translate(side * rad * 0.032, -rad * 0.04, -rad * 0.065);
    const nStd = ensureStandardAttributes(nodule);
    colorizeGeometryGradient(nStd, '#f59e0b', '#fde047', rand, 0.02);
    parts.push(nStd);
  }

  // 7. Delicate Curling Labellum Whiskers (Cirrhi) emerging seamlessly from the exact transformed lip apex (0 mid-air floating!)
  const lipTip = new THREE.Vector3(0, lipLen, Math.pow(1, 1.6) * lipLen * 0.05).applyMatrix4(mLab);
  for (const side of [-1, 1]) {
    const pts: THREE.Vector3[] = [
      lipTip.clone(),
      lipTip.clone().add(new THREE.Vector3(side * rad * 0.08, -rad * 0.04, -rad * 0.06)),
      lipTip.clone().add(new THREE.Vector3(side * rad * 0.18, -rad * 0.02, -rad * 0.12)),
      lipTip.clone().add(new THREE.Vector3(side * rad * 0.24, rad * 0.04, -rad * 0.10)),
      lipTip.clone().add(new THREE.Vector3(side * rad * 0.18, rad * 0.08, -rad * 0.04)),
    ];
    parts.push(
      buildSmoothCurveTube(
        pts,
        rad * 0.016,
        rad * 0.004,
        8,
        Math.max(4, Math.round(5 * densityMult)),
        colAccent,
        colFlower,
        rand,
        0,
        0,
        true
      )
    );
  }

  return parts;
}

/**
 * 29. GIANT ARUM PLEATED SPATHE & SPADIX ("giant_arum_spathe_spadix")
 */
function buildGiantArumSpatheSpadix(
  el: CustomBotanicalElement,
  scale: number,
  colStem: string,
  colMain: string,
  colTip: string,
  colFlower: string,
  colAccent: string,
  densityMult: number,
  rand: () => number
): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const openness = THREE.MathUtils.clamp(el.petalOpenness ?? 0.72, 0, 1);
  const spatheH = scale * 1.15;
  const spatheR = scale * THREE.MathUtils.lerp(0.32, 0.92, openness);

  const radialSegs = Math.max(48, Math.round(72 * densityMult));
  // Smooth multi-point fluted bell spathe wall with rolled pleated lip & deep concave throat
  const profile: THREE.Vector2[] = [
    new THREE.Vector2(0.001, -spatheH * 0.06),
    new THREE.Vector2(spatheR * 0.22, spatheH * 0.06),
    new THREE.Vector2(spatheR * 0.28, spatheH * 0.24),
    new THREE.Vector2(spatheR * 0.40, spatheH * 0.44),
    new THREE.Vector2(spatheR * 0.64, spatheH * 0.66),
    new THREE.Vector2(spatheR * 0.88, spatheH * 0.84),
    new THREE.Vector2(spatheR * 1.0, spatheH * 0.96),
    new THREE.Vector2(spatheR * 0.94, spatheH * 0.98),
    new THREE.Vector2(spatheR * 0.78, spatheH * 0.84),
    new THREE.Vector2(spatheR * 0.42, spatheH * 0.52),
    new THREE.Vector2(spatheR * 0.20, spatheH * 0.26),
    new THREE.Vector2(0.001, spatheH * 0.18),
  ];
  const spathe = new THREE.LatheGeometry(profile, radialSegs);
  const pos = spathe.attributes.position as THREE.BufferAttribute;
  const waveCount = Math.max(8, Math.min(18, (el.lobeCount || 9) * 2));
  for (let v = 0; v < pos.count; v++) {
    const vx = pos.getX(v);
    const vy = pos.getY(v);
    const vz = pos.getZ(v);
    const hFrac = THREE.MathUtils.clamp(vy / spatheH, 0, 1);
    const ang = Math.atan2(vz, vx);
    const pleat = Math.sin(ang * waveCount) * Math.pow(hFrac, 1.35) * spatheR * 0.16;
    const r = Math.hypot(vx, vz);
    if (r > 0.005) {
      const scaleR = (r + pleat) / r;
      pos.setX(v, vx * scaleR);
      pos.setZ(v, vz * scaleR);
      pos.setY(v, vy + Math.cos(ang * waveCount) * Math.pow(hFrac, 1.4) * spatheH * 0.075);
    }
  }
  spathe.computeVertexNormals();
  const spStd = ensureStandardAttributes(spathe);
  colorizeGeometryGradient(spStd, colMain, colTip, rand, 0.05);
  parts.push(spStd);

  // Towering Central Conical Spadix Spire rising through the spathe mouth
  const spadixH = spatheH * 1.56;
  const spadixR = scale * 0.175;
  const spadix = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.001, spatheH * 0.10),
      new THREE.Vector2(spadixR * 0.86, spatheH * 0.42),
      new THREE.Vector2(spadixR * 1.0, spatheH * 0.86),
      new THREE.Vector2(spadixR * 0.62, spadixH * 0.82),
      new THREE.Vector2(0.001, spadixH),
    ],
    18
  );
  const sxStd = ensureStandardAttributes(spadix);
  colorizeGeometryGradient(sxStd, colFlower, colAccent, rand, 0.04);
  parts.push(sxStd);

  return parts;
}

/**
 * 30. TOOTHED CARNIVOROUS JAW TRAP WITH MARGINAL CILIA ("toothed_venus_jaw_trap")
 */
function buildToothedVenusJawTrap(
  el: CustomBotanicalElement,
  scale: number,
  colStem: string,
  colMain: string,
  colTip: string,
  colFlower: string,
  colAccent: string,
  densityMult: number,
  rand: () => number
): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const openness = THREE.MathUtils.clamp(el.petalOpenness ?? 0.65, 0, 1);
  const trapR = scale * 0.72;
  const jawAngle = THREE.MathUtils.lerp(0.14, 1.05, openness);

  // Tapered smooth calyx hinge socket at (0,0,0) instead of a faceted potato chunk
  const baseCup = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.001, -trapR * 0.14),
      new THREE.Vector2(trapR * 0.18, -trapR * 0.04),
      new THREE.Vector2(trapR * 0.28, trapR * 0.08),
      new THREE.Vector2(0.001, trapR * 0.14),
    ],
    14
  );
  const bcStd = ensureStandardAttributes(baseCup);
  colorizeGeometryGradient(bcStd, colStem, colMain, rand, 0.04);
  parts.push(bcStd);

  // Two hinged concave trap lobes: deep mossy outer margin + rich crimson digestive throat + sleek marginal cilia
  const lobeH = trapR * 1.35;
  const lobeMaxW = trapR * 1.05;
  const lobeBelly = trapR * 0.34;
  const lobeTipCup = -trapR * 0.25;

  for (const side of [-1, 1]) {
    const lobe = buildSculptedCuppedPetal(
      lobeH,
      lobeMaxW,
      lobeBelly,
      lobeTipCup,
      colStem,
      colFlower,
      colMain,
      rand
    );
    const lobeParts: THREE.BufferGeometry[] = [lobe];
    const teethPerMargin = Math.max(6, Math.round(7 * Math.min(1.2, densityMult)));

    // Place marginal cilia teeth along both left (s = -0.92) and right (s = +0.92) curved rims of the lobe
    for (const marginSign of [-0.92, 0.92]) {
      for (let t = 0; t < teethPerMargin; t++) {
        const v = 0.22 + ((t + 0.5) / teethPerMargin) * 0.70;
        // Exact same parametric rim formula as buildSculptedCuppedPetal so teeth are 100% fused to the blade!
        const wEnv = Math.max(
          0.18,
          Math.sin(Math.pow(v, 0.65) * Math.PI) * (1.0 - Math.pow(v, 3.0) * 0.25)
        );
        const halfW = lobeMaxW * 0.5 * wEnv;
        const centerZ = Math.sin(v * Math.PI) * lobeBelly + Math.pow(v, 1.35) * lobeTipCup;
        const centerY = v * lobeH * (1.0 - Math.max(0, -lobeTipCup / lobeH) * 0.15);
        const xEdge = marginSign * halfW;
        const zEdge = centerZ - Math.pow(marginSign, 2) * halfW * 0.45;

        const toothLen = trapR * (0.24 + Math.sin(v * Math.PI) * 0.14);
        const tooth = new THREE.ConeGeometry(toothLen * 0.085, toothLen, 6, 1);
        // Sink base slightly (-toothLen * 0.12) inside the blade margin so there is zero gap
        tooth.translate(0, toothLen * 0.38, 0);
        tooth.rotateX(-0.78);
        tooth.rotateZ(-marginSign * 0.48);
        tooth.translate(xEdge, centerY, zEdge);
        const tStd = ensureStandardAttributes(tooth);
        colorizeGeometryGradient(tStd, colTip, colAccent, rand, 0.02);
        lobeParts.push(tStd);
      }
    }
    const hingeMat = new THREE.Matrix4()
      .makeRotationY(side === 1 ? 0 : Math.PI)
      .multiply(new THREE.Matrix4().makeRotationX(jawAngle));
    lobeParts.forEach((g) => {
      g.applyMatrix4(hingeMat);
      parts.push(g);
    });
  }
  return parts;
}

/**
 * 31. CRATER TENTACLE ANEMONE CROWN ("crater_tentacle_anemone")
 */
function buildCraterTentacleAnemone(
  el: CustomBotanicalElement,
  scale: number,
  colStem: string,
  colMain: string,
  colTip: string,
  colFlower: string,
  colAccent: string,
  densityMult: number,
  rand: () => number
): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const openness = THREE.MathUtils.clamp(el.petalOpenness ?? 0.78, 0, 1);
  const crownR = scale * 0.88;

  // Concave fluted actinian oral calyx (smooth 28 segments flowing from armored caudex collar)
  const disc = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.001, -crownR * 0.16),
      new THREE.Vector2(crownR * 0.34, -crownR * 0.02),
      new THREE.Vector2(crownR * 0.50, crownR * 0.22),
      new THREE.Vector2(crownR * 0.40, crownR * 0.26),
      new THREE.Vector2(crownR * 0.15, crownR * 0.08),
      new THREE.Vector2(0.001, crownR * 0.04),
    ],
    28
  );
  const dPos = disc.attributes.position as THREE.BufferAttribute;
  for (let v = 0; v < dPos.count; v++) {
    const vx = dPos.getX(v);
    const vy = dPos.getY(v);
    const vz = dPos.getZ(v);
    const rad = Math.hypot(vx, vz);
    if (rad > crownR * 0.15 && vy > -crownR * 0.12) {
      const ang = Math.atan2(vz, vx);
      const flute = 1.0 + Math.sin(ang * 14) * 0.045;
      dPos.setX(v, vx * flute);
      dPos.setZ(v, vz * flute);
    }
  }
  disc.computeVertexNormals();
  const discStd = ensureStandardAttributes(disc);
  colorizeGeometryGradient(discStd, colStem, colFlower, rand, 0.04);
  parts.push(discStd);

  const tentCount = Math.max(24, Math.min(44, Math.round(34 * densityMult)));
  const golden = 2.39996323;
  for (let i = 0; i < tentCount; i++) {
    const isInner = i % 3 === 0;
    const isMid = i % 3 === 1;
    const ringTotal = tentCount;
    const yaw = (i / ringTotal) * Math.PI * 2 + (rand() - 0.5) * 0.14;
    const tLen = crownR * (isInner ? 0.78 : isMid ? 1.02 : 1.24);
    const spread = THREE.MathUtils.lerp(0.32, 1.15, openness);
    const baseR = crownR * (isInner ? 0.22 : isMid ? 0.34 : 0.45);
    const curl = Math.sin(i * golden) * 0.32;
    const midLift = isInner ? 0.58 : 0.46 - openness * 0.08;
    const tipLift = isInner
      ? THREE.MathUtils.lerp(0.98, 0.54, openness)
      : THREE.MathUtils.lerp(0.88, 0.30, openness);
    const pts = [
      new THREE.Vector3(Math.cos(yaw) * baseR, crownR * 0.19, Math.sin(yaw) * baseR),
      new THREE.Vector3(
        Math.cos(yaw + curl) * (baseR + tLen * 0.46 * spread),
        crownR * midLift,
        Math.sin(yaw + curl) * (baseR + tLen * 0.46 * spread)
      ),
      new THREE.Vector3(
        Math.cos(yaw - curl * 0.85) * (baseR + tLen * 0.96 * spread),
        crownR * tipLift,
        Math.sin(yaw - curl * 0.85) * (baseR + tLen * 0.96 * spread)
      ),
    ];
    parts.push(
      buildSmoothCurveTube(
        pts,
        crownR * (isInner ? 0.062 : 0.078),
        crownR * 0.016,
        12,
        8,
        isInner ? colFlower : colFlower,
        isInner ? colAccent : colTip,
        rand,
        0,
        0,
        true
      )
    );
  }
  return parts;
}

/**
 * 32. BRANCHING CORAL CLAVARIA FINGERS ("coral_clavaria_fingers")
 */
function buildCoralClavariaFingers(
  el: CustomBotanicalElement,
  scale: number,
  colStem: string,
  colMain: string,
  colTip: string,
  colFlower: string,
  colAccent: string,
  densityMult: number,
  rand: () => number
): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const isColumnColonyTip =
    el.stemStructure === 'multi_stalk_umbel_colony' &&
    el.surfaceElement === 'fleshy_tubercles_warts';
  const golden = 2.39996323;

  if (isColumnColonyTip) {
    // Tapered tuberculate dome & apical knobby polyps capping each coral spire smoothly (no flower on tip)
    const capR = scale * 0.19;
    const crownCap = new THREE.SphereGeometry(capR, 12, 10);
    crownCap.scale(0.88, 1.45, 0.88);
    crownCap.translate(0, capR * 0.55, 0);
    const capStd = ensureStandardAttributes(crownCap);
    colorizeGeometryGradient(capStd, colMain, colTip, rand, 0.04);
    parts.push(capStd);

    const knobCount = 16;
    for (let k = 0; k < knobCount; k++) {
      const t = k / Math.max(1, knobCount - 1);
      const ang = k * golden;
      const rRing = capR * (0.85 * (1.0 - t * 0.62));
      const yKnob = capR * (0.12 + t * 1.45);
      const knobR = capR * (0.38 - t * 0.12);
      const knob = new THREE.IcosahedronGeometry(knobR, 1);
      knob.translate(Math.cos(ang) * rRing, yKnob, Math.sin(ang) * rRing);
      const kStd = ensureStandardAttributes(knob);
      colorizeGeometryGradient(kStd, colMain, colTip, rand, 0.04);
      parts.push(kStd);
    }
    return parts;
  }

  const fingers = Math.max(10, Math.min(18, Math.round(14 * densityMult)));
  const h = scale * 1.18;

  // Tapered organic mushroom base fusing seamlessly from soil up into the coral crown (no flat round cushion)
  const baseStipe = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.001, -scale * 0.08),
      new THREE.Vector2(scale * 0.16, -scale * 0.02),
      new THREE.Vector2(scale * 0.24, scale * 0.14),
      new THREE.Vector2(scale * 0.20, scale * 0.24),
      new THREE.Vector2(0.001, scale * 0.26),
    ],
    14
  );
  const bpStd = ensureStandardAttributes(baseStipe);
  colorizeGeometryGradient(bpStd, colStem, colMain, rand, 0.04);
  parts.push(bpStd);

  for (let f = 0; f < fingers; f++) {
    const u = (f + 0.5) / fingers;
    const yaw = f * golden + (rand() - 0.5) * 0.18;
    const spread = scale * (0.14 + Math.sqrt(u) * 0.52);
    const fH = h * (0.56 + (1 - u) * 0.42 + rand() * 0.16);
    const sBend = (f % 2 === 0 ? 1 : -1) * 0.24;
    const pBase = new THREE.Vector3(Math.cos(yaw) * scale * 0.08, scale * 0.10, Math.sin(yaw) * scale * 0.08);
    const pMid = new THREE.Vector3(
      Math.cos(yaw + sBend) * spread * 0.52,
      fH * 0.48,
      Math.sin(yaw + sBend) * spread * 0.52
    );
    const pTop = new THREE.Vector3(Math.cos(yaw - sBend * 0.4) * spread, fH, Math.sin(yaw - sBend * 0.4) * spread);
    const tipR = scale * 0.042;
    parts.push(
      buildSmoothCurveTube(
        [pBase, pMid, pTop],
        scale * 0.092,
        tipR,
        10,
        7,
        colMain,
        f % 2 === 0 ? colTip : colFlower,
        rand,
        0,
        0,
        false
      )
    );
    const capDome = new THREE.SphereGeometry(tipR * 1.06, 8, 6);
    capDome.translate(pTop.x, pTop.y, pTop.z);
    const cDomeStd = ensureStandardAttributes(capDome);
    colorizeGeometryGradient(cDomeStd, f % 2 === 0 ? colTip : colFlower, colAccent, rand, 0.02);
    parts.push(cDomeStd);

    // Forked sinuous dichotomous coral branches & blunt rounded tips
    const forks = f % 2 === 0 ? 2 : 1;
    for (let k = 0; k < forks; k++) {
      const subDir = yaw + (k === 0 ? 0.58 : -0.58) + (rand() - 0.5) * 0.25;
      const forkReach = scale * (0.16 + rand() * 0.12);
      const pSubMid = new THREE.Vector3(
        pMid.x + Math.cos(subDir) * forkReach * 0.55,
        THREE.MathUtils.lerp(pMid.y, fH * 0.85, 0.55),
        pMid.z + Math.sin(subDir) * forkReach * 0.55
      );
      const pSub = new THREE.Vector3(
        pMid.x + Math.cos(subDir) * forkReach,
        fH * (0.80 + k * 0.12),
        pMid.z + Math.sin(subDir) * forkReach
      );
      const subTipR = scale * 0.034;
      parts.push(
        buildSmoothCurveTube(
          [pMid, pSubMid, pSub],
          scale * 0.060,
          subTipR,
          8,
          6,
          colFlower,
          colAccent,
          rand,
          0,
          0,
          false
        )
      );
      const subCap = new THREE.SphereGeometry(subTipR * 1.06, 7, 5);
      subCap.translate(pSub.x, pSub.y, pSub.z);
      const subCapStd = ensureStandardAttributes(subCap);
      colorizeGeometryGradient(subCapStd, colTip, colAccent, rand, 0.02);
      parts.push(subCapStd);
    }
  }
  return parts;
}

/**
 * 33. SPINY FENESTRATED PODS WITH OCULAR PORES ("spiny_fenestrated_pods")
 */
function buildSpinyFenestratedPods(
  el: CustomBotanicalElement,
  scale: number,
  colStem: string,
  colMain: string,
  colTip: string,
  colFlower: string,
  colAccent: string,
  densityMult: number,
  rand: () => number
): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const podCount = Math.max(2, Math.min(5, Math.round((el.padLayers || 3) * 0.65)));
  const golden = 2.39996323;

  for (let p = 0; p < podCount; p++) {
    const yaw = p * golden;
    const isMain = p === 0;
    const podH = scale * (isMain ? 1.15 : 0.78);
    const podR = podH * 0.44;
    const offX = isMain ? 0 : Math.cos(yaw) * scale * 0.36;
    const offZ = isMain ? 0 : Math.sin(yaw) * scale * 0.36;
    const offY = isMain ? scale * 0.12 : scale * (0.08 + p * 0.08);

    const pod = new THREE.IcosahedronGeometry(podR, 2);
    pod.scale(0.85, 1.38, 0.85);
    pod.translate(offX, offY + podH * 0.48, offZ);
    const pStd = ensureStandardAttributes(pod);
    colorizeGeometryGradient(pStd, colStem, colMain, rand, 0.06);
    parts.push(pStd);

    // Glowing fenestrated ocular rim on outer side
    const eye = new THREE.TorusGeometry(podR * 0.32, podR * 0.08, 6, 12);
    eye.rotateY(yaw);
    eye.translate(
      offX + Math.cos(yaw) * podR * 0.74,
      offY + podH * 0.56,
      offZ + Math.sin(yaw) * podR * 0.74
    );
    const eStd = ensureStandardAttributes(eye);
    colorizeGeometryGradient(eStd, colFlower, colAccent, rand, 0.03);
    parts.push(eStd);

    // Fine radiating defensive needles protruding from pod upper half
    const spineCount = Math.max(8, Math.round(14 * (0.5 + (el.thornDensity ?? 0.6)) * Math.min(1.2, densityMult)));
    for (let s = 0; s < spineCount; s++) {
      const sYaw = s * golden + p;
      const elev = 0.25 + (s / spineCount) * 1.05;
      const dir = new THREE.Vector3(
        Math.cos(sYaw) * Math.cos(elev),
        Math.sin(elev),
        Math.sin(sYaw) * Math.cos(elev)
      ).normalize();
      const sLen = podR * (0.65 + (el.thornLength || 0.9) * 0.55);
      const sp = new THREE.ConeGeometry(podR * 0.045, sLen, 4, 1);
      sp.translate(0, sLen * 0.5, 0);
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      const m = new THREE.Matrix4().makeRotationFromQuaternion(q);
      m.setPosition(
        offX + dir.x * podR * 0.68,
        offY + podH * 0.48 + dir.y * podR * 0.92,
        offZ + dir.z * podR * 0.68
      );
      sp.applyMatrix4(m);
      const spStd = ensureStandardAttributes(sp);
      colorizeGeometryGradient(spStd, colTip, colAccent, rand, 0.03);
      parts.push(spStd);
    }
  }
  return parts;
}

/**
 * 34. PERFORATED RIBBED BLOSSOM URN / JELLY DOME ("perforated_blossom_urn")
 */
function buildPerforatedBlossomUrn(
  el: CustomBotanicalElement,
  scale: number,
  colStem: string,
  colMain: string,
  colTip: string,
  colFlower: string,
  colAccent: string,
  densityMult: number,
  rand: () => number
): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const openness = THREE.MathUtils.clamp(el.petalOpenness ?? 0.48, 0, 1);
  const isSiphonCrater = el.stemStructure === 'segmented_siphon_tubes';
  const urnH = scale * (isSiphonCrater ? 0.92 : 1.15);
  const urnR = scale * (isSiphonCrater ? 0.50 : 0.58);
  const mouthR = urnR * THREE.MathUtils.lerp(0.28, isSiphonCrater ? 1.08 : 0.88, openness);

  const lathe = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.001, -urnH * 0.08),
      new THREE.Vector2(urnR * (isSiphonCrater ? 0.62 : 0.45), urnH * 0.06),
      new THREE.Vector2(urnR * 1.0, urnH * 0.40),
      new THREE.Vector2(urnR * (isSiphonCrater ? 0.94 : 0.78), urnH * 0.76),
      new THREE.Vector2(mouthR, urnH * 0.98),
      new THREE.Vector2(mouthR * 0.78, urnH * 0.90),
      new THREE.Vector2(0.001, urnH * 0.30),
    ],
    Math.max(18, Math.round(28 * densityMult))
  );
  const lStd = ensureStandardAttributes(lathe);
  colorizeGeometryGradient(
    lStd,
    isSiphonCrater ? colMain : colStem,
    isSiphonCrater ? colFlower : colMain,
    rand,
    0.05
  );
  parts.push(lStd);

  // Exterior structural ribs + fenestration pore rings around belly
  const ribs = Math.max(5, Math.min(10, el.lobeCount || 6));
  for (let r = 0; r < ribs; r++) {
    const yaw = (r / ribs) * Math.PI * 2;
    const pts = [
      new THREE.Vector3(Math.cos(yaw) * urnR * 0.44, urnH * 0.05, Math.sin(yaw) * urnR * 0.44),
      new THREE.Vector3(Math.cos(yaw) * urnR * 1.02, urnH * 0.38, Math.sin(yaw) * urnR * 1.02),
      new THREE.Vector3(Math.cos(yaw) * mouthR * 1.02, urnH * 0.98, Math.sin(yaw) * mouthR * 1.02),
    ];
    parts.push(
      buildSmoothCurveTube(pts, urnR * 0.08, urnR * 0.04, 10, 5, colMain, colTip, rand, 0, 0, false)
    );

    const poreYaw = yaw + Math.PI / ribs;
    const pore = new THREE.TorusGeometry(urnR * 0.125, urnR * 0.036, 7, 16);
    pore.rotateY(Math.PI * 0.5 - poreYaw);
    pore.translate(Math.cos(poreYaw) * urnR * 0.96, urnH * 0.42, Math.sin(poreYaw) * urnR * 0.96);
    const poreStd = ensureStandardAttributes(pore);
    colorizeGeometryGradient(poreStd, colFlower, colAccent, rand, 0.04);
    parts.push(poreStd);

    // Dark-glowing inner fenestration lumen inside the ring
    const lumen = new THREE.SphereGeometry(urnR * 0.115, 10, 8);
    lumen.scale(0.32, 1.0, 1.0);
    lumen.rotateY(-poreYaw);
    lumen.translate(Math.cos(poreYaw) * urnR * 0.95, urnH * 0.42, Math.sin(poreYaw) * urnR * 0.95);
    const lumenStd = ensureStandardAttributes(lumen);
    colorizeGeometryGradient(lumenStd, '#0c4a6e', colFlower, rand, 0.03);
    parts.push(lumenStd);
  }

  // Luminous slender stamen filaments rising out of the urn mouth
  const filCount = 5;
  for (let f = 0; f < filCount; f++) {
    const ang = (f / filCount) * Math.PI * 2;
    const sp = mouthR * 0.65;
    const pTop = new THREE.Vector3(Math.cos(ang) * sp, urnH * 1.48, Math.sin(ang) * sp);
    parts.push(
      buildSmoothCurveTube(
        [new THREE.Vector3(0, urnH * 0.65, 0), new THREE.Vector3(Math.cos(ang) * sp * 0.4, urnH * 1.12, Math.sin(ang) * sp * 0.4), pTop],
        urnR * 0.03,
        urnR * 0.015,
        8,
        4,
        colFlower,
        colAccent,
        rand,
        0,
        0,
        true
      )
    );
    const orb = new THREE.IcosahedronGeometry(urnR * 0.095, 1);
    orb.translate(pTop.x, pTop.y, pTop.z);
    const oStd = ensureStandardAttributes(orb);
    colorizeGeometryGradient(oStd, colFlower, colAccent, rand, 0.03);
    parts.push(oStd);
  }
  return parts;
}

/**
 * 42. WHORLED CALAMITES & HORSETAIL PLUMES ("whorled_calamites_plumes")
 * Builds stacked verticillate needle rings along a tapering axis crowned by a fertile strobilus.
 */
function buildWhorledCalamitesPlumes(
  el: CustomBotanicalElement,
  scale: number,
  colStem: string,
  colMain: string,
  colTip: string,
  colFlower: string,
  colAccent: string,
  densityMult: number,
  rand: () => number
): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const tiers = Math.max(3, Math.min(6, el.padLayers || 4));
  const axisH = scale * (0.95 + tiers * 0.14);

  // Slim segmented vertical shoot core
  const axisPts = [
    new THREE.Vector3(0, -scale * 0.06, 0),
    new THREE.Vector3(0, axisH * 0.5, 0),
    new THREE.Vector3(0, axisH, 0),
  ];
  parts.push(
    buildSmoothCurveTube(
      axisPts,
      scale * 0.055,
      scale * 0.022,
      8,
      5,
      colStem,
      colMain,
      rand,
      0,
      0,
      true
    )
  );

  // Stacked radial whorls narrowing toward the apex (Asterophyllites / Calamites Annularia silhouette)
  const isCalamitesAnnularia = /calamites/i.test(`${el.name || ''} ${el.scientificName || ''}`);
  const leavesPerWhorl = Math.max(
    8,
    Math.round((isCalamitesAnnularia ? 13 : 10 + (el.lobeCount || 2) * 2) * Math.min(1.15, densityMult))
  );
  const bladeWidth = isCalamitesAnnularia
    ? 0.085
    : Math.max(0.11, Math.min(0.24, 0.12 + (el.cupDepth ?? 0.25) * 0.12));
  for (let tier = 0; tier < tiers; tier++) {
    const u = tiers === 1 ? 0.5 : tier / (tiers - 1);
    const ty = axisH * THREE.MathUtils.lerp(0.12, 0.88, u);
    const ringRadius = isCalamitesAnnularia
      ? scale * THREE.MathUtils.lerp(0.74, 0.30, Math.pow(u, 0.82))
      : scale * THREE.MathUtils.lerp(1.05, 0.36, Math.pow(u, 0.85));
    const upTilt = isCalamitesAnnularia
      ? THREE.MathUtils.lerp(1.52, 0.86, u)
      : THREE.MathUtils.lerp(1.18, 0.52, u);

    const colRingBase = tier === 0 ? colStem : colMain;
    const colRingTip = tier >= tiers - 2 ? colTip : colMain;

    for (let i = 0; i < leavesPerWhorl; i++) {
      const ang = (i / leavesPerWhorl) * Math.PI * 2 + tier * 0.48 + (rand() - 0.5) * 0.08;
      const bladeLen = ringRadius * (0.86 + rand() * 0.22);
      if (isCalamitesAnnularia) {
        const horiz = Math.sin(upTilt) * bladeLen;
        const rise = Math.cos(upTilt) * bladeLen;
        const p0 = new THREE.Vector3(Math.cos(ang) * scale * 0.02, ty, Math.sin(ang) * scale * 0.02);
        const p1 = new THREE.Vector3(Math.cos(ang) * horiz * 0.55, ty + rise * 0.65, Math.sin(ang) * horiz * 0.55);
        const p2 = new THREE.Vector3(Math.cos(ang) * horiz, ty + rise * 0.85, Math.sin(ang) * horiz);
        parts.push(
          buildSmoothCurveTube([p0, p1, p2], scale * 0.022, scale * 0.004, 4, 4, colRingBase, colRingTip, rand, 0, 0, true)
        );
      } else {
        const needle = buildCustomContouredLeaf(bladeLen, bladeWidth, 1, 0.24, colRingBase, colRingTip, rand);
        const m = new THREE.Matrix4()
          .makeRotationY(ang)
          .multiply(new THREE.Matrix4().makeTranslation(0, ty, scale * 0.03))
          .multiply(new THREE.Matrix4().makeRotationX(upTilt));
        needle.applyMatrix4(m);
        parts.push(needle);
      }
    }
  }

  // Apical oval-conical strobilus spore cone (Calamostachys)
  if ((el.cupDepth ?? 0.3) > 0.18) {
    const coneH = scale * 0.42;
    const coneR = scale * 0.11;
    const cone = new THREE.CylinderGeometry(coneR * 0.42, coneR, coneH, 8, 2);
    cone.translate(0, axisH + coneH * 0.42, 0);
    const cStd = ensureStandardAttributes(cone);
    colorizeGeometryGradient(cStd, colAccent, colFlower, rand, 0.04);
    parts.push(cStd);
  }

  return parts;
}

/**
 * 43. PREHISTORIC STRAP / CYCAD / SIGILLARIA / BENNETTITALES CROWN ("prehistoric_strap_cycad_crown")
 * Handles:
 *  - Mode A (leafSerration >= 0.72 & petalOpenness < 0.45): Stiff Sigillaria microphyll pom-pom tuft
 *  - Mode B (petalOpenness >= 0.55 & lobeCount >= 4): Williamsonia / Bennettitales flower-cone + frond collar
 *  - Mode C (default): Giant paddle/strap Cordaites & Bjuvia blades or Alethopteris / Dicroidium compound fronds
 */
function buildPrehistoricStrapCycadCrown(
  el: CustomBotanicalElement,
  scale: number,
  colStem: string,
  colMain: string,
  colTip: string,
  colFlower: string,
  colAccent: string,
  densityMult: number,
  rand: () => number
): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const golden = 2.39996323;
  const openness = THREE.MathUtils.clamp(el.petalOpenness ?? 0.55, 0, 1);
  const serration = THREE.MathUtils.clamp(el.leafSerration ?? 0.25, 0, 1);

  // Mode A: Dense stiff spherical/hemispherical quill pom-pom crown (Lepidodendron / Sigillaria / Pleuromeia)
  if (serration >= 0.72 && openness < 0.45) {
    const hub = new THREE.IcosahedronGeometry(scale * 0.14, 1);
    const hubStd = ensureStandardAttributes(hub);
    colorizeGeometryGradient(hubStd, colStem, colMain, rand, 0.04);
    parts.push(hubStd);

    const quillCount = Math.max(24, Math.round(36 * Math.min(1.2, densityMult)));
    for (let q = 0; q < quillCount; q++) {
      const frac = q / quillCount;
      const yaw = q * golden;
      const tilt = THREE.MathUtils.lerp(0.16, 1.72, frac);
      const qLen = scale * (0.78 + (1 - Math.abs(frac - 0.5)) * 0.34);
      const quill = buildCustomContouredLeaf(qLen, 0.14, 1, -0.14, colMain, colTip, rand);
      const m = new THREE.Matrix4()
        .makeRotationY(yaw)
        .multiply(new THREE.Matrix4().makeTranslation(0, scale * 0.04, scale * 0.09))
        .multiply(new THREE.Matrix4().makeRotationX(tilt));
      quill.applyMatrix4(m);
      parts.push(quill);
    }

    // Golden-cream upright floral panicle stars crowning Drago rosettes when requested, else basal cones
    if (el.synthesizedTipPrimitive === 'micro_floret_star') {
      for (let s = 0; s < 4; s++) {
        const sAng = (s / 4) * Math.PI * 2 + rand() * 0.4;
        const stH = scale * (0.48 + rand() * 0.14);
        const stalk = buildSmoothCurveTube(
          [
            new THREE.Vector3(Math.cos(sAng) * scale * 0.12, scale * 0.35, Math.sin(sAng) * scale * 0.12),
            new THREE.Vector3(Math.cos(sAng) * scale * 0.24, scale * 0.35 + stH, Math.sin(sAng) * scale * 0.24),
          ],
          scale * 0.025,
          scale * 0.012,
          4,
          4,
          colMain,
          colFlower,
          rand,
          0,
          0,
          true
        );
        parts.push(stalk);
        const floretParts = buildSynthesizedTipPrimitive(
          'micro_floret_star',
          scale * 0.16,
          new THREE.Vector3(Math.cos(sAng) * scale * 0.24, scale * 0.35 + stH, Math.sin(sAng) * scale * 0.24),
          new THREE.Vector3(Math.cos(sAng) * 0.22, 1.0, Math.sin(sAng) * 0.22).normalize(),
          colFlower,
          colAccent,
          colFlower,
          densityMult,
          rand,
          openness
        );
        parts.push(...floretParts);
      }
    } else if (el.id !== 'part_joshua_tree_yucca_crown') {
      for (let s = 0; s < 3; s++) {
        const sAng = (s / 3) * Math.PI * 2 + 0.4;
        const coneR = scale * 0.064;
        const coneLen = scale * 0.42;
        const c = new THREE.CylinderGeometry(coneR * 0.42, coneR, coneLen, 7, 1);
        c.translate(0, -coneLen * 0.52, 0);
        c.rotateZ(0.24);
        c.rotateY(sAng);
        const cStd = ensureStandardAttributes(c);
        colorizeGeometryGradient(cStd, colFlower, colAccent, rand, 0.04);
        parts.push(cStd);
      }
    }
    return parts;
  }

  // Mode B: Williamsonia / Cycadeoidea Bennettitales reproductive cone-flower + cycad collar
  const isBennettitaleanCone = openness >= 0.55 && (el.lobeCount || 1) >= 4;
  if (isBennettitaleanCone) {
    const recep = new THREE.IcosahedronGeometry(scale * 0.28, 2);
    recep.scale(0.82, 1.38, 0.82);
    recep.translate(0, scale * 0.28, 0);
    const rStd = ensureStandardAttributes(recep);
    colorizeGeometryGradient(rStd, colFlower, colAccent, rand, 0.05);
    parts.push(rStd);

    const bractRings = [
      { n: 9, len: scale * 0.62, tilt: THREE.MathUtils.lerp(0.28, 0.62, openness), y: 0.14, c0: colAccent, c1: colFlower },
      { n: 12, len: scale * 0.78, tilt: THREE.MathUtils.lerp(0.45, 0.92, openness), y: 0.06, c0: colFlower, c1: colTip },
    ];
    bractRings.forEach((rg, rIdx) => {
      for (let b = 0; b < rg.n; b++) {
        const ang = (b / rg.n) * Math.PI * 2 + rIdx * 0.34;
        const bract = buildCustomContouredLeaf(rg.len, 0.34, 1, 0.45, rg.c0, rg.c1, rand);
        const bm = new THREE.Matrix4()
          .makeRotationY(ang)
          .multiply(new THREE.Matrix4().makeTranslation(0, rg.y * scale, scale * 0.16))
          .multiply(new THREE.Matrix4().makeRotationX(rg.tilt));
        bract.applyMatrix4(bm);
        parts.push(bract);
      }
    });
  } else {
    // Compact woody leaf-base crown bud tucked inside frond bases
    const bud = new THREE.IcosahedronGeometry(scale * 0.10, 1);
    bud.scale(1.0, 0.75, 1.0);
    bud.translate(0, scale * 0.04, 0);
    const budStd = ensureStandardAttributes(bud);
    colorizeGeometryGradient(budStd, colStem, colStem, rand, 0.04);
    parts.push(budStd);
  }

  // Broad Prehistoric Strap / Cycad / Seed-Fern Collar Fronds
  const tiers = Math.max(1, Math.min(3, el.padLayers || 2));
  const rawLeavesTotal = Math.max(
    8,
    Math.round((8 + (el.lobeCount || 2) * 2.5) * Math.min(1.15, densityMult))
  );
  const leavesTotal =
    el.id === 'el_dicroidium_shrub' ||
    el.id === 'el_williamsonia_bennettitalean' ||
    el.id === 'el_cycadeoidea_barrel' ||
    el.id === 'el_tempskya_cretaceous'
      ? el.id === 'el_tempskya_cretaceous'
        ? Math.min(7, rawLeavesTotal)
        : Math.min(12, rawLeavesTotal)
      : rawLeavesTotal;
  const isBroadPaddle = (el.cupDepth ?? 0.5) >= 0.62;
  const isCompoundSeedFern =
    (!isBroadPaddle && (el.lobeCount || 1) >= 3 && !isBennettitaleanCone) ||
    el.id === 'el_williamsonia_bennettitalean' ||
    el.id === 'el_cycadeoidea_barrel';
  const isGlossopterisTongue = !isBennettitaleanCone && !isCompoundSeedFern && el.id === 'el_glossopteris_gondwana';
  const isBjuviaCrown = !isBennettitaleanCone && !isCompoundSeedFern && el.id === 'el_bjuvia_triassic_cycad';
  const isNarrowStrapRibbon =
    !isBennettitaleanCone && !isCompoundSeedFern && !isBroadPaddle && !isGlossopterisTongue && !isBjuviaCrown;

  if (isBjuviaCrown) {
    // Central Triassic cycad strobilus (cone) emerging visibly from the crown center
    const coneH = scale * 0.68;
    const coneR = scale * 0.17;
    const cone = new THREE.CylinderGeometry(coneR * 0.42, coneR, coneH, 10, 4);
    cone.translate(0, coneH * 0.52 + scale * 0.06, 0);
    const coneStd = ensureStandardAttributes(cone);
    colorizeGeometryGradient(coneStd, colStem, colFlower, rand, 0.05);
    parts.push(coneStd);

    // Lush radiating crown of broad entire Taeniopteris-like Bjuvia paddle leaves arching OUTWARD
    const bjuviaCount = Math.max(16, Math.round(20 * Math.min(1.2, densityMult)));
    for (let i = 0; i < bjuviaCount; i++) {
      const tierFrac = (i % tiers) / Math.max(1, tiers - 1 || 1);
      const u = i / bjuviaCount;
      const yaw = i * golden + (rand() - 0.5) * 0.14;
      // Wide open cycad crown: inner tier ~40°, outer tiers sweeping outward ~88° with outward arch
      const baseTilt = THREE.MathUtils.lerp(0.68, 1.54, tierFrac * 0.65 + u * 0.35);
      const frondLen = scale * (1.34 + (1 - tierFrac) * 0.28);
      const leaf = buildCustomContouredLeaf(frondLen, 0.34, 1, -0.22, colMain, colTip, rand);
      const m = new THREE.Matrix4()
        .makeRotationY(yaw)
        .multiply(new THREE.Matrix4().makeTranslation(0, scale * (0.04 + (1 - tierFrac) * 0.08), scale * 0.14))
        .multiply(new THREE.Matrix4().makeRotationX(baseTilt));
      leaf.applyMatrix4(m);
      parts.push(leaf);
    }
    return parts;
  }

  if (isGlossopterisTongue) {
    // Permian Glossopteris deciduous tongue-shaped (lingulate/oblanceolate) leaves with prominent midrib
    const tongueCount = Math.max(18, Math.round(22 * Math.min(1.2, densityMult)));
    const segs = 7;
    for (let i = 0; i < tongueCount; i++) {
      const tierFrac = (i % tiers) / Math.max(1, tiers - 1 || 1);
      const u = i / tongueCount;
      const yaw = i * golden + (rand() - 0.5) * 0.16;
      const baseTilt = THREE.MathUtils.lerp(0.32, 1.34, tierFrac * 0.65 + u * 0.35);
      const frondLen = scale * (1.12 + (1 - tierFrac) * 0.28);
      const maxHalfW = frondLen * (0.135 + (rand() - 0.5) * 0.015);

      const pos: number[] = [];
      const idx: number[] = [];
      const uvs: number[] = [];
      for (let s = 0; s <= segs; s++) {
        const t = s / segs;
        // Tongue/spathulate profile: narrow petiole base, widest around t=0.58, smooth rounded-lanceolate apex
        const wProfile = Math.sin(Math.pow(t, 0.82) * Math.PI * 0.985);
        const halfW = maxHalfW * (0.12 * (1 - t) + 0.88 * wProfile);
        const y = t * frondLen;
        const archZ = Math.pow(t, 1.8) * frondLen * (0.24 + tierFrac * 0.16);
        const keelZ = -halfW * 0.22;
        pos.push(-halfW, y, archZ);
        pos.push(0, y, archZ + keelZ);
        pos.push(halfW, y, archZ);
        uvs.push(0, t, 0.5, t, 1, t);
      }
      for (let s = 0; s < segs; s++) {
        const r0 = s * 3;
        const r1 = (s + 1) * 3;
        idx.push(r0, r0 + 1, r1, r0 + 1, r1 + 1, r1);
        idx.push(r0 + 1, r0 + 2, r1 + 1, r0 + 2, r1 + 2, r1 + 1);
      }
      const leafGeo = new THREE.BufferGeometry();
      leafGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      leafGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      leafGeo.setIndex(idx);
      leafGeo.computeVertexNormals();
      const leafStd = ensureStandardAttributes(leafGeo);
      colorizeGeometryGradient(leafStd, colMain, colTip, rand, 0.05);

      const m = new THREE.Matrix4()
        .makeRotationY(yaw)
        .multiply(new THREE.Matrix4().makeTranslation(0, scale * (0.03 + (1 - tierFrac) * 0.09), scale * 0.05))
        .multiply(new THREE.Matrix4().makeRotationX(baseTilt));
      leafStd.applyMatrix4(m);
      parts.push(leafStd);
    }

    // Glossopterid ovuliferous stalks borne near leaf bases
    for (let f = 0; f < 3; f++) {
      const fYaw = (f / 3) * Math.PI * 2 + 0.4;
      const stalk = buildSmoothCurveTube(
        [
          new THREE.Vector3(0, scale * 0.06, scale * 0.06),
          new THREE.Vector3(0, scale * 0.34, scale * 0.22),
        ],
        scale * 0.024,
        scale * 0.012,
        4,
        4,
        colStem,
        colFlower,
        rand,
        0,
        0,
        true
      );
      const ovule = new THREE.SphereGeometry(scale * 0.055, 6, 5);
      ovule.scale(0.85, 1.35, 0.85);
      ovule.translate(0, scale * 0.36, scale * 0.23);
      const ovStd = ensureStandardAttributes(ovule);
      colorizeGeometryGradient(ovStd, colFlower, colAccent, rand, 0.04);
      stalk.rotateY(fYaw);
      ovStd.rotateY(fYaw);
      parts.push(stalk, ovStd);
    }
    return parts;
  }

  if (isNarrowStrapRibbon) {
    // True slender Cordaites strap leaves (linear-oblanceolate ribbon, gentle midrib V-keel, graceful arch)
    const strapCount = Math.max(18, Math.round(24 * Math.min(1.2, densityMult)));
    const strapSegs = 7;
    for (let i = 0; i < strapCount; i++) {
      const tierFrac = (i % tiers) / Math.max(1, tiers - 1 || 1);
      const u = i / strapCount;
      const yaw = i * golden + (rand() - 0.5) * 0.14;
      const baseTilt = THREE.MathUtils.lerp(0.22, 1.24, tierFrac * 0.65 + u * 0.35);
      const frondLen = scale * (1.24 + (1 - tierFrac) * 0.34);
      const maxHalfW = frondLen * (el.id === 'part_aloidendron_tree_rosette' ? 0.088 : 0.064 + (rand() - 0.5) * 0.01);

      // 3-vertex-wide cross section (left, midrib keel, right) for subtle 3D V-fold + clean shading
      const pos: number[] = [];
      const idx: number[] = [];
      const uvs: number[] = [];
      for (let s = 0; s <= strapSegs; s++) {
        const t = s / strapSegs;
        // Strap-shaped profile: stays ribbon-wide through mid-blade (t=0.3..0.78), tapers cleanly at tip
        const tipTaper = t > 0.76 ? Math.cos(((t - 0.76) / 0.24) * Math.PI * 0.46) : 1.0;
        const baseTaper = 0.32 + 0.68 * Math.min(1.0, t / 0.28);
        const halfW = maxHalfW * baseTaper * tipTaper;
        const y = t * frondLen;
        const archZ =
        el.id === 'part_aloidendron_tree_rosette'
          ? Math.pow(t, 1.65) * frondLen * (0.36 + tierFrac * 0.24)
          : Math.pow(t, 1.85) * frondLen * (0.20 + tierFrac * 0.18);
        const keelZ = -halfW * 0.22;
        pos.push(-halfW, y, archZ);
        pos.push(0, y, archZ + keelZ);
        pos.push(halfW, y, archZ);
        uvs.push(0, t, 0.5, t, 1, t);
      }
      for (let s = 0; s < strapSegs; s++) {
        const r0 = s * 3;
        const r1 = (s + 1) * 3;
        idx.push(r0, r0 + 1, r1, r0 + 1, r1 + 1, r1);
        idx.push(r0 + 1, r0 + 2, r1 + 1, r0 + 2, r1 + 2, r1 + 1);
      }
      const strapGeo = new THREE.BufferGeometry();
      strapGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      strapGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      strapGeo.setIndex(idx);
      strapGeo.computeVertexNormals();
      const strapStd = ensureStandardAttributes(strapGeo);
      colorizeGeometryGradient(strapStd, colMain, colTip, rand, 0.04);

      const m = new THREE.Matrix4()
        .makeRotationY(yaw)
        .multiply(new THREE.Matrix4().makeTranslation(0, scale * (0.03 + (1 - tierFrac) * 0.1), scale * 0.04))
        .multiply(new THREE.Matrix4().makeRotationX(baseTilt));
      strapStd.applyMatrix4(m);
      parts.push(strapStd);
    }

    // Cordaianthus fertile catkin spikes or upright Aloidendron salmon-orange racemes
    if (el.id === 'part_aloidendron_tree_rosette') {
      for (let c = 0; c < 2; c++) {
        const cYaw = c * Math.PI * 0.9 + 0.3;
        const stalkH = scale * (0.85 + c * 0.14);
        const stalk = buildSmoothCurveTube(
          [
            new THREE.Vector3(Math.cos(cYaw) * scale * 0.06, scale * 0.1, Math.sin(cYaw) * scale * 0.06),
            new THREE.Vector3(Math.cos(cYaw) * scale * 0.14, stalkH, Math.sin(cYaw) * scale * 0.14),
          ],
          scale * 0.028,
          scale * 0.018,
          5,
          5,
          colMain,
          colFlower,
          rand,
          0,
          0,
          true
        );
        const raceme = new THREE.CylinderGeometry(scale * 0.04, scale * 0.075, scale * 0.42, 7, 2);
        raceme.translate(Math.cos(cYaw) * scale * 0.14, stalkH + scale * 0.16, Math.sin(cYaw) * scale * 0.14);
        const rStd = ensureStandardAttributes(raceme);
        colorizeGeometryGradient(rStd, colFlower, colAccent, rand, 0.04);
        parts.push(stalk, rStd);
      }
    } else {
      for (let c = 0; c < 3; c++) {
      const cYaw = (c / 3) * Math.PI * 2 + 0.55;
      const cLen = scale * (0.68 + rand() * 0.14);
      const spike = buildSmoothCurveTube(
        [
          new THREE.Vector3(0, scale * 0.08, scale * 0.06),
          new THREE.Vector3(0, scale * 0.08 + cLen * 0.55, scale * 0.24),
          new THREE.Vector3(0, scale * 0.08 + cLen, scale * 0.42),
        ],
        scale * 0.036,
        scale * 0.016,
        6,
        5,
        colStem,
        colFlower,
        rand,
        0,
        0,
        true
      );
        spike.rotateY(cYaw);
        parts.push(spike);
      }
    }

    return parts;
  }

  for (let i = 0; i < leavesTotal; i++) {
    const tierFrac = (i % tiers) / Math.max(1, tiers - 1 || 1);
    const u = i / leavesTotal;
    const yaw = i * golden + (rand() - 0.5) * 0.16;
      const baseTilt = isBennettitaleanCone
        ? THREE.MathUtils.lerp(0.88, 1.48, u)
        : THREE.MathUtils.lerp(0.32, 1.32, tierFrac * 0.65 + u * 0.35);
      const frondLen = scale * (isBennettitaleanCone ? 1.15 : 1.35 + (1 - tierFrac) * 0.25);

    if (isCompoundSeedFern) {
      if (el.id === 'el_dicroidium_shrub') {
        // Dicroidium diagnostic Y-bifurcated frond: short petiole splitting into two spreading pinnate arms
        const forkZ = frondLen * 0.24;
        const forkY = frondLen * 0.06;
        const petiole = buildSmoothCurveTube(
          [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, forkY, forkZ)],
          scale * 0.036,
          scale * 0.024,
          4,
          4,
          colStem,
          colMain,
          rand,
          0,
          0,
          true
        );
        const frondParts: THREE.BufferGeometry[] = [petiole];
        for (const armSign of [-1, 1]) {
          const armYaw = armSign * 0.42;
          const armLen = frondLen * 0.82;
          const armPts: THREE.Vector3[] = [];
          const rSegs = 5;
          for (let s = 0; s <= rSegs; s++) {
            const st = s / rSegs;
            const d = st * armLen;
            const ay = forkY + Math.sin(st * Math.PI * 0.72) * armLen * 0.18 - st * st * armLen * 0.10;
            armPts.push(new THREE.Vector3(Math.sin(armYaw) * d, ay, forkZ + Math.cos(armYaw) * d));
          }
          const aCurve = new THREE.CatmullRomCurve3(armPts);
          frondParts.push(
            buildSmoothCurveTube(armPts, scale * 0.024, scale * 0.008, 6, 4, colStem, colMain, rand, 0, 0, true)
          );
          const armPinPairs = 5;
          for (let pp = 1; pp <= armPinPairs; pp++) {
            const pt = pp / (armPinPairs + 0.5);
            const anchor = aCurve.getPointAt(pt);
            const env = Math.sin(pt * Math.PI * 0.92);
            const pinLen = armLen * (0.16 + env * 0.18);
            for (const side of [-1, 1]) {
              const pinna = buildCustomContouredLeaf(pinLen, 0.26, 1, 0.20, colMain, colTip, rand);
              pinna.rotateX(Math.PI * 0.52);
              pinna.rotateY(armYaw + side * 1.15);
              pinna.translate(anchor.x, anchor.y, anchor.z);
              frondParts.push(pinna);
            }
          }
        }
        const rm = new THREE.Matrix4()
          .makeRotationY(yaw)
          .multiply(new THREE.Matrix4().makeTranslation(0, scale * (0.04 + (1 - tierFrac) * 0.08), scale * 0.06))
          .multiply(new THREE.Matrix4().makeRotationX(-(Math.PI * 0.22 - baseTilt * 0.48)));
        frondParts.forEach((fp) => {
          fp.applyMatrix4(rm);
          parts.push(fp);
        });
      } else {
        // Arched central rachis with paired opposite pinnules (Alethopteris / Dicksonia)
        const rachisPts: THREE.Vector3[] = [];
      const rSegs = 6;
      for (let s = 0; s <= rSegs; s++) {
        const st = s / rSegs;
        const fwd = st * frondLen;
        const arcY = Math.sin(st * Math.PI * 0.72) * frondLen * 0.24 - st * st * frondLen * 0.14;
        rachisPts.push(new THREE.Vector3(0, arcY, fwd));
      }
      const rCurve = new THREE.CatmullRomCurve3(rachisPts);
      const rTube = buildSmoothCurveTube(
        rachisPts,
        scale * 0.042,
        scale * 0.012,
        7,
        4,
        colStem,
        colMain,
        rand,
        0,
        0,
        true
      );
      const pinPairs = 9;
      const frondParts: THREE.BufferGeometry[] = [rTube];
      for (let pp = 1; pp <= pinPairs; pp++) {
        const pt = pp / (pinPairs + 0.6);
        const anchor = rCurve.getPointAt(pt);
        const env = Math.sin(pt * Math.PI * 0.92);
        const pinLen = frondLen * (0.18 + env * 0.23);
        for (const side of [-1, 1]) {
          const pinna = buildCustomContouredLeaf(pinLen, 0.25, 1, 0.22, colMain, colTip, rand);
          pinna.rotateX(Math.PI * 0.52);
          pinna.rotateY(side * 1.18);
          pinna.translate(anchor.x, anchor.y, anchor.z);
          frondParts.push(pinna);
        }
      }
        const tiltX =
          el.id === 'el_williamsonia_bennettitalean' || el.id === 'el_cycadeoidea_barrel'
            ? -(Math.PI * 0.14 - baseTilt * 0.42)
            : -(Math.PI * 0.24 - baseTilt * 0.48);
        const rm = new THREE.Matrix4()
          .makeRotationY(yaw)
          .multiply(new THREE.Matrix4().makeTranslation(0, scale * (0.04 + (1 - tierFrac) * 0.08), scale * 0.08))
          .multiply(new THREE.Matrix4().makeRotationX(tiltX));
        frondParts.forEach((fp) => {
          fp.applyMatrix4(rm);
          parts.push(fp);
        });
      }
    } else {
      const widthRatio = isBroadPaddle ? 0.38 + ((el.cupDepth ?? 0.65) - 0.5) * 0.22 : 0.26;
      const leafBend = isBroadPaddle ? 0.52 : 0.44;
      const leaf = buildCustomContouredLeaf(
        frondLen,
        widthRatio,
        1,
        leafBend,
        colMain,
        colTip,
        rand
      );
      const m = new THREE.Matrix4()
        .makeRotationY(yaw)
        .multiply(new THREE.Matrix4().makeTranslation(0, scale * (0.04 + (1 - tierFrac) * 0.1), scale * 0.12))
        .multiply(new THREE.Matrix4().makeRotationX(baseTilt));
      leaf.applyMatrix4(m);
      parts.push(leaf);
    }
  }

  // Hanging Trigonocarpus ovoid seeds beneath Alethopteris seed-fern crown
  if (el.id === 'el_alethopteris_seed_fern') {
    for (let sd = 0; sd < 4; sd++) {
      const sYaw = (sd / 4) * Math.PI * 2 + 0.45;
      const sx = Math.cos(sYaw) * scale * 0.26;
      const sz = Math.sin(sYaw) * scale * 0.26;
      const pedicel = buildSmoothCurveTube(
        [new THREE.Vector3(sx * 0.55, scale * 0.02, sz * 0.55), new THREE.Vector3(sx, -scale * 0.14, sz)],
        scale * 0.016,
        scale * 0.01,
        4,
        4,
        colStem,
        colFlower,
        rand,
        0,
        0,
        true
      );
      const seed = new THREE.SphereGeometry(scale * 0.072, 8, 6);
      seed.scale(0.82, 1.38, 0.82);
      seed.translate(sx, -scale * 0.21, sz);
      const seedStd = ensureStandardAttributes(seed);
      colorizeGeometryGradient(seedStd, colFlower, colAccent, rand, 0.04);
      parts.push(pedicel, seedStd);
    }
  }

  return parts;
}

/**
 * Generates a single standalone cluster of a CustomBotanicalElement so it can ALSO be used
 * as a FoliageType ('ai_custom_element') on any standard tree in the studio
 */
export function buildCustomElementFoliageCluster(
  el: CustomBotanicalElement,
  scale: number,
  colorMain: string,
  colorTip: string,
  colorFlower: string,
  densityMult: number,
  rand: () => number
): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const leafCount = Math.max(8, Math.round(12 * densityMult));
  const golden = 2.39996323;

  if (el.canopyElement === 'conical_floral_spike') {
    return buildConicalFloralSpike(el, scale, '#3f6212', colorMain, colorTip, colorFlower, '#facc15', densityMult, rand);
  }
  if (el.canopyElement === 'terraced_pagoda_caps') {
    return buildTerracedPagodaCaps(el, scale, '#312e81', colorMain, colorTip, colorFlower, '#fbbf24', densityMult, rand);
  }
  if (el.canopyElement === 'curled_witchhat_mushroom_cap') {
    return buildCurledWitchhatMushroomCap(el, scale, '#3b2618', colorMain, colorTip, colorFlower, '#f8fafc', densityMult, rand);
  }
  if (el.canopyElement === 'spotted_orchid_labellum_corolla') {
    return buildSpottedOrchidLabellumCorolla(el, scale, '#2f6e24', colorMain, colorTip, colorFlower, '#f59e0b', densityMult, rand);
  }
  if (el.canopyElement === 'giant_arum_spathe_spadix') {
    return buildGiantArumSpatheSpadix(el, scale, '#3f6212', colorMain, colorTip, colorFlower, '#fde68a', densityMult, rand);
  }
  if (el.canopyElement === 'toothed_venus_jaw_trap') {
    return buildToothedVenusJawTrap(el, scale, '#3f6212', colorMain, colorTip, colorFlower, '#ef4444', densityMult, rand);
  }
  if (el.canopyElement === 'crater_tentacle_anemone') {
    const innerTint =
      colorTip && colorTip.toLowerCase() !== colorMain.toLowerCase() ? colorTip : colorFlower;
    return buildCraterTentacleAnemone(el, scale, colorMain, colorMain, colorTip, colorFlower, innerTint, densityMult, rand);
  }
  if (el.canopyElement === 'coral_clavaria_fingers') {
    return buildCoralClavariaFingers(el, scale, colorMain, colorMain, colorTip, colorFlower, colorTip, densityMult, rand);
  }
  if (el.canopyElement === 'spiny_fenestrated_pods') {
    return buildSpinyFenestratedPods(el, scale, '#1e3a8a', colorMain, colorTip, colorFlower, '#f87171', densityMult, rand);
  }
  if (el.canopyElement === 'perforated_blossom_urn') {
    return buildPerforatedBlossomUrn(el, scale, '#3f6212', colorMain, colorTip, colorFlower, '#38bdf8', densityMult, rand);
  }
  if (el.canopyElement === 'caladium_heart_leaf_cluster') {
    const parts: THREE.BufferGeometry[] = [];
    const count = Math.max(8, Math.min(16, Math.round((el.lobeCount || 11) * densityMult)));
    const openness = THREE.MathUtils.clamp(el.petalOpenness ?? 0.76, 0, 1);
    const petioleBaseCol = el.stemStructure === 'rosette_cluster' ? '#14532d' : '#1f2937';
    const cHeart = new THREE.Color(colorMain);
    const cEdge = new THREE.Color(colorTip);
    const cVein = new THREE.Color(colorFlower);
    const tmpCol = new THREE.Color();

    for (let i = 0; i < count; i++) {
      // 3 height tiers: lower outward spreading leaves, mid-tier broad leaves, upper young heart leaves
      const tier = i < Math.ceil(count * 0.40) ? 0 : i < Math.ceil(count * 0.78) ? 1 : 2;
      const uRing = i / Math.max(1, count);
      const ang = i * golden + (rand() - 0.5) * 0.16;
      const dirX = Math.sin(ang);
      const dirZ = Math.cos(ang);

      // Long erect/arching Caladium petioles radiating from the central tuber at (0, -0.05, 0)
      const petH = scale * (tier === 0 ? 0.58 : tier === 1 ? 0.86 : 1.06) * (0.94 + rand() * 0.12);
      const petSpread = scale * (tier === 0 ? 0.54 : tier === 1 ? 0.38 : 0.22) * THREE.MathUtils.lerp(0.65, 1.12, openness);
      const petTip = new THREE.Vector3(dirX * petSpread, petH, dirZ * petSpread);
      const petPts = [
        new THREE.Vector3(dirX * scale * 0.04, -scale * 0.04, dirZ * scale * 0.04),
        new THREE.Vector3(dirX * petSpread * 0.42, petH * 0.56, dirZ * petSpread * 0.42),
        petTip,
      ];
      parts.push(
        buildSmoothCurveTube(
          petPts,
          scale * 0.032,
          scale * 0.015,
          8,
          6,
          petioleBaseCol,
          colorMain,
          rand,
          0,
          0,
          false
        )
      );

      // Broad cordate-sagittate heart leaf blade anchored neatly at petTip
      const leafLen = scale * (tier === 0 ? 0.72 : tier === 1 ? 0.68 : 0.58) * (0.92 + rand() * 0.14);
      const leafW = leafLen * 0.86;
      const segU = 12;
      const segV = 14;
      const positions: number[] = [];
      const uvs: number[] = [];
      const colors: number[] = [];
      const indices: number[] = [];
      for (let v = 0; v <= segV; v++) {
        const vt = v / segV;
        // Distinct posterior sagittate auricle lobes at base (vt < 0.28) tapering to acuminate drip-tip (vt = 1)
        const lobeProfile =
          vt < 0.28
            ? Math.sin((vt / 0.28) * Math.PI * 0.52) * 0.98
            : Math.pow(1 - (vt - 0.28) / 0.72, 0.74) * (0.98 + 0.10 * Math.sin(vt * Math.PI));
        const halfW = leafW * 0.5 * lobeProfile;
        const archY = Math.sin(vt * Math.PI * 0.88) * leafLen * 0.11 - Math.pow(vt, 2.2) * leafLen * 0.12;
        for (let u = 0; u <= segU; u++) {
          const ut = u / segU;
          const sx = (ut - 0.5) * 2; // -1..1
          const x = sx * halfW;
          // Deep basal sinus notch where petiole inserts peltate-style behind the lobes
          const baseSinus = vt < 0.24 ? (1 - Math.abs(sx)) * leafLen * 0.20 * (1 - vt / 0.24) : 0;
          const z = (vt - 0.26) * leafLen - baseSinus * 0.45;
          const cupY =
            archY +
            Math.abs(sx) * leafW * 0.05 +
            Math.sin(Math.abs(sx) * Math.PI * 3.0) * 0.010 * leafLen;
          positions.push(x, cupY, z);
          uvs.push(ut, vt);

          // Crisp center heart vs outer border contrast (avoid muddy red+green salmon midpoint)
          const radialDist = Math.hypot(sx * 0.94, (vt - 0.34) * 1.32);
          const marginBlend = THREE.MathUtils.smoothstep(radialDist, 0.58, 0.80);
          tmpCol.copy(cHeart).lerp(cEdge, marginBlend);
          if (marginBlend < 0.45 && Math.abs(sx) < 0.12 && vt > 0.14 && vt < 0.78) {
            tmpCol.lerp(cVein, 0.46);
          }
          colors.push(tmpCol.r, tmpCol.g, tmpCol.b);
        }
      }
      for (let v = 0; v < segV; v++) {
        for (let u = 0; u < segU; u++) {
          const a = v * (segU + 1) + u;
          const b = a + 1;
          const c = (v + 1) * (segU + 1) + u;
          const d = c + 1;
          indices.push(a, c, b, b, c, d);
        }
      }
      const blade = new THREE.BufferGeometry();
      blade.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      blade.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      blade.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      blade.setIndex(indices);
      blade.computeVertexNormals();
      // Gentle arched dome pitch keeping tips cleanly suspended above the island turf
      const tilt =
        (tier === 0 ? 0.42 : tier === 1 ? 0.28 : 0.16) +
        (openness - 0.5) * 0.18 +
        (uRing % 0.2) * 0.10;
      const m = new THREE.Matrix4()
        .makeTranslation(petTip.x, petTip.y, petTip.z)
        .multiply(new THREE.Matrix4().makeRotationY(ang))
        .multiply(new THREE.Matrix4().makeRotationX(tilt));
      blade.applyMatrix4(m);
      parts.push(ensureStandardAttributes(blade));
    }

    // 3 Slender Scarlet Calla / Aroid Spathes on upright peduncles rising from center
    for (let s = 0; s < 3; s++) {
      const sAng = (s / 3) * Math.PI * 2 + 0.55;
      const spR = scale * 0.14;
      const spH = scale * (0.68 + s * 0.10);
      const spTip = new THREE.Vector3(Math.sin(sAng) * spR, spH, Math.cos(sAng) * spR);
      parts.push(
        buildSmoothCurveTube(
          [
            new THREE.Vector3(0, -scale * 0.04, 0),
            new THREE.Vector3(Math.sin(sAng) * spR * 0.5, spH * 0.52, Math.cos(sAng) * spR * 0.5),
            spTip,
          ],
          scale * 0.024,
          scale * 0.015,
          6,
          5,
          petioleBaseCol,
          colorFlower,
          rand,
          0,
          0,
          false
        )
      );
      const spathe = buildCustomContouredLeaf(scale * 0.44, 0.48, 1, 0.72, colorFlower, colorFlower, rand);
      const sm = new THREE.Matrix4()
        .makeTranslation(spTip.x, spTip.y, spTip.z)
        .multiply(new THREE.Matrix4().makeRotationY(sAng))
        .multiply(new THREE.Matrix4().makeRotationX(0.24));
      spathe.applyMatrix4(sm);
      parts.push(spathe);
    }
    return parts;
  }
  if (el.canopyElement === 'king_protea_crown') {
    const parts: THREE.BufferGeometry[] = [];
    const openness = THREE.MathUtils.clamp(el.petalOpenness ?? 0.58, 0, 1);
    const domeR = scale * 0.66;

    // 1. Sculpted goblet receptacle calyx transitioning cleanly from the woody stem apex into the bract bowl
    const cupProf = [
      new THREE.Vector2(0.001, -scale * 0.14),
      new THREE.Vector2(domeR * 0.18, -scale * 0.12),
      new THREE.Vector2(domeR * 0.52, -scale * 0.02),
      new THREE.Vector2(domeR * 0.86, scale * 0.10),
      new THREE.Vector2(domeR * 0.72, scale * 0.16),
      new THREE.Vector2(0.001, scale * 0.10),
    ];
    const cupLathe = recomputeWeldedSmoothNormals(ensureStandardAttributes(new THREE.LatheGeometry(cupProf, 18)));
    colorizeGeometryGradient(cupLathe, '#3f6212', colorTip, rand, 0.05);
    parts.push(cupLathe);

    // 2. Velvety central domed floret pincushion inside the goblet + fine radiating floral styles
    const pincushionProf = [
      new THREE.Vector2(0.001, scale * 0.08),
      new THREE.Vector2(domeR * 0.72, scale * 0.14),
      new THREE.Vector2(domeR * 0.78, scale * 0.34),
      new THREE.Vector2(domeR * 0.58, scale * 0.56),
      new THREE.Vector2(domeR * 0.28, scale * 0.68),
      new THREE.Vector2(0.001, scale * 0.72),
    ];
    const cushionStd = recomputeWeldedSmoothNormals(ensureStandardAttributes(new THREE.LatheGeometry(pincushionProf, 20)));
    colorizeGeometryGradient(cushionStd, '#a78bfa', '#f5f3ff', rand, 0.06);
    parts.push(cushionStd);

    const styleCount = Math.max(42, Math.round(58 * Math.min(1.15, densityMult)));
    for (let st = 0; st < styleCount; st++) {
      const u = st / Math.max(1, styleCount - 1);
      const rFrac = Math.sqrt(u) * 0.70;
      const yaw = st * golden;
      const sx = Math.cos(yaw) * domeR * rFrac;
      const sz = Math.sin(yaw) * domeR * rFrac;
      const baseY = scale * (0.68 - rFrac * rFrac * 0.42);
      const styleH = scale * (0.24 + (1 - rFrac) * 0.16);
      const flare = domeR * rFrac * 0.22;
      parts.push(
        buildSmoothCurveTube(
          [
            new THREE.Vector3(sx, baseY - scale * 0.04, sz),
            new THREE.Vector3(sx + Math.cos(yaw) * flare * 0.5, baseY + styleH * 0.55, sz + Math.sin(yaw) * flare * 0.5),
            new THREE.Vector3(sx + Math.cos(yaw) * flare, baseY + styleH, sz + Math.sin(yaw) * flare),
          ],
          scale * 0.022,
          scale * 0.007,
          5,
          4,
          colorFlower,
          '#ffffff',
          rand,
          0,
          0,
          true
        )
      );
    }

    // 3. 4 overlapping shingled whorls of broad spoon-tipped rigid Protea involucral bracts
    const rings = [
      { n: 10, len: scale * 0.88, wid: 0.46, tiltBase: 0.42, radF: 0.66, yOff: 0.08, c0: '#fdf2f8', c1: '#fda4af', c2: colorTip },
      { n: 14, len: scale * 1.06, wid: 0.48, tiltBase: 0.68, radF: 0.72, yOff: 0.04, c0: colorMain, c1: '#fb7185', c2: colorTip },
      { n: 16, len: scale * 1.02, wid: 0.52, tiltBase: 0.96, radF: 0.74, yOff: -0.02, c0: colorMain, c1: '#f43f5e', c2: colorTip },
      { n: 12, len: scale * 0.78, wid: 0.56, tiltBase: 1.24, radF: 0.68, yOff: -0.08, c0: '#6b1d45', c1: colorTip, c2: '#3f6212' },
    ];
    rings.forEach((rg, rIdx) => {
      const cnt = Math.max(7, Math.round(rg.n * Math.min(1.15, densityMult + 0.1)));
      for (let i = 0; i < cnt; i++) {
        const ang = (i / cnt) * Math.PI * 2 + rIdx * 0.29;
        const bract = buildSculptedCuppedPetal(
          rg.len,
          rg.len * rg.wid,
          rg.len * 0.18,
          -rg.len * 0.14,
          rg.c0,
          rg.c1,
          rg.c2,
          rand
        );
        const tilt = THREE.MathUtils.lerp(0.18 + rIdx * 0.12, rg.tiltBase + 0.22, openness);
        const m = new THREE.Matrix4()
          .makeRotationY(ang)
          .multiply(new THREE.Matrix4().makeTranslation(0, rg.yOff * scale, domeR * rg.radF))
          .multiply(new THREE.Matrix4().makeRotationX(tilt));
        bract.applyMatrix4(m);
        parts.push(bract);
      }
    });
    return parts;
  }
  if (el.canopyElement === 'curled_horn_rosette') {
    const parts: THREE.BufferGeometry[] = [];
    const openness = THREE.MathUtils.clamp(el.petalOpenness ?? 0.68, 0, 1);
    const leafLayers = [
      { count: 6, rOff: 0.10, len: scale * 0.68, tilt: THREE.MathUtils.lerp(0.20, 0.46, openness), y: 0.16 },
      { count: 9, rOff: 0.22, len: scale * 0.92, tilt: THREE.MathUtils.lerp(0.48, 0.86, openness), y: 0.08 },
      { count: 12, rOff: 0.30, len: scale * 1.08, tilt: THREE.MathUtils.lerp(0.78, 1.24, openness), y: 0.01 },
    ];
    leafLayers.forEach((layer, lIdx) => {
      for (let i = 0; i < layer.count; i++) {
        const ang = (i / layer.count) * Math.PI * 2 + lIdx * 0.42;
        // Thick fleshy succulent agave blade
        const blade = buildCustomContouredLeaf(layer.len, 0.44, 1, 0.38, colorMain, colorTip, rand);
        const bm = new THREE.Matrix4()
          .makeRotationY(ang)
          .multiply(new THREE.Matrix4().makeTranslation(0, layer.y * scale, layer.rOff * scale))
          .multiply(new THREE.Matrix4().makeRotationX(layer.tilt));
        blade.applyMatrix4(bm);
        parts.push(blade);

        // Signature spiraling curled obsidian/crimson whip-horn anchored cleanly inside every blade apex
        const vAnchor = 0.92;
        const tipWorld = new THREE.Vector3(
          0,
          (vAnchor - 0.08) * layer.len,
          -Math.pow(vAnchor, 1.65) * layer.len * 0.38 * 0.45
        ).applyMatrix4(bm);
        const curlPts: THREE.Vector3[] = [];
        const dirX = Math.sin(ang);
        const dirZ = Math.cos(ang);
        for (let k = 0; k <= 14; k++) {
          const kt = k / 14;
          const spiralAng = kt * Math.PI * 1.45;
          const curlR = scale * 0.095 * (1 - kt * 0.55);
          const fwd = Math.sin(spiralAng) * curlR + kt * scale * 0.12;
          const up = (1 - Math.cos(spiralAng)) * curlR * 0.65 + kt * scale * 0.22;
          curlPts.push(new THREE.Vector3(tipWorld.x + dirX * fwd, tipWorld.y + up, tipWorld.z + dirZ * fwd));
        }
        parts.push(
          buildSmoothCurveTube(curlPts, scale * 0.036, scale * 0.005, 14, 6, '#3f0f12', '#09090b', rand, 0, 0, true)
        );
      }
    });
    return parts;
  }
  if (el.canopyElement === 'spiny_crater_dragon_orb') {
    const parts: THREE.BufferGeometry[] = [];
    const openness = THREE.MathUtils.clamp(el.petalOpenness ?? 0.74, 0, 1);
    const orbR = scale * 0.96;
    const mouthR = orbR * THREE.MathUtils.lerp(0.46, 0.80, openness);
    const segR = densityMult >= 0.85 ? 36 : 24;
    const ribCount = Math.max(8, Math.min(12, Math.round(el.lobeCount || 10)));

    // 1. Exterior ribbed jade-emerald cactus globe with smooth curved 11-point barrel-cactus ribs
    const outerProf: THREE.Vector2[] = [
      new THREE.Vector2(0.001, -orbR * 0.14),
      new THREE.Vector2(orbR * 0.52, -orbR * 0.08),
      new THREE.Vector2(orbR * 0.78, orbR * 0.08),
      new THREE.Vector2(orbR * 0.94, orbR * 0.28),
      new THREE.Vector2(orbR * 1.02, orbR * 0.50),
      new THREE.Vector2(orbR * 1.04, orbR * 0.72),
      new THREE.Vector2(orbR * 0.99, orbR * 0.92),
      new THREE.Vector2(orbR * 0.91, orbR * 1.09),
      new THREE.Vector2(mouthR * 1.05, orbR * 1.22),
      new THREE.Vector2(mouthR * 0.96, orbR * 1.28),
      new THREE.Vector2(mouthR * 0.88, orbR * 1.26),
    ];
    const outerLathe = new THREE.LatheGeometry(outerProf, densityMult >= 0.85 ? 44 : 28);
    const oPos = outerLathe.attributes.position;
    for (let i = 0; i < oPos.count; i++) {
      const x = oPos.getX(i);
      const y = oPos.getY(i);
      const z = oPos.getZ(i);
      const r = Math.hypot(x, z);
      if (r > 0.005) {
        const ang = Math.atan2(z, x);
        const hFrac = THREE.MathUtils.clamp(y / (orbR * 1.28), 0, 1);
        const ribBoost = 1.0 + 0.11 * Math.cos(ang * ribCount) * Math.sin(hFrac * Math.PI * 0.92);
        oPos.setX(i, x * ribBoost);
        oPos.setZ(i, z * ribBoost);
      }
    }
    const outerStd = recomputeWeldedSmoothNormals(ensureStandardAttributes(outerLathe));
    colorizeGeometryGradient(outerStd, colorMain, colorTip, rand, 0.05);
    parts.push(outerStd);

    // 2. Deep velvety crimson funnel crater cavity inside the upper chalice rim
    const innerProf: THREE.Vector2[] = [
      new THREE.Vector2(0.001, orbR * 0.58),
      new THREE.Vector2(mouthR * 0.36, orbR * 0.72),
      new THREE.Vector2(mouthR * 0.68, orbR * 0.98),
      new THREE.Vector2(mouthR * 0.94, orbR * 1.27),
      new THREE.Vector2(mouthR * 1.02, orbR * 1.23),
    ];
    const innerLathe = new THREE.LatheGeometry(innerProf, segR);
    const iPos = innerLathe.attributes.position;
    for (let i = 0; i < iPos.count; i++) {
      const x = iPos.getX(i);
      const y = iPos.getY(i);
      const z = iPos.getZ(i);
      const r = Math.hypot(x, z);
      if (r > 0.005 && y > orbR * 1.05) {
        const ang = Math.atan2(z, x);
        const rimWave = 1.0 + 0.06 * Math.cos(ang * ribCount);
        iPos.setX(i, x * rimWave);
        iPos.setZ(i, z * rimWave);
      }
    }
    const innerStd = recomputeWeldedSmoothNormals(ensureStandardAttributes(innerLathe));
    colorizeGeometryGradient(innerStd, '#7f1d1d', colorFlower, rand, 0.04);
    parts.push(innerStd);

    // 3. Clustered cactus areole spine bursts mounted squarely along every rib crest + crater crown rim
    const tiers = [
      { y: orbR * 0.50, rBase: orbR * 0.99, elev: 0.25, lenScale: 0.22 },
      { y: orbR * 0.88, rBase: orbR * 1.03, elev: 0.52, lenScale: 0.27 },
      { y: orbR * 1.23, rBase: mouthR * 1.02, elev: 0.96, lenScale: 0.34 },
    ];
    for (let rIdx = 0; rIdx < ribCount; rIdx++) {
      const ang = (rIdx / ribCount) * Math.PI * 2;
      const cosA = Math.cos(ang);
      const sinA = Math.sin(ang);
      for (let tIdx = 0; tIdx < tiers.length; tIdx++) {
        const tr = tiers[tIdx];
        const crestR = tr.rBase * 1.07;
        const ax = cosA * crestR;
        const az = sinA * crestR;
        // 3 diverging sharp curved cactus spines from each felt areole pad
        for (let sp = -1; sp <= 1; sp++) {
          const spYaw = ang + sp * 0.34;
          const spLen = scale * tr.lenScale * (sp === 0 ? 1.18 : 0.84);
          const dirX = Math.cos(spYaw) * Math.cos(tr.elev);
          const dirY = Math.sin(tr.elev) + (sp === 0 ? 0.14 : 0.04);
          const dirZ = Math.sin(spYaw) * Math.cos(tr.elev);
          const p0 = new THREE.Vector3(ax * 0.97, tr.y, az * 0.97);
          const p1 = new THREE.Vector3(ax + dirX * spLen * 0.52, tr.y + dirY * spLen * 0.55, az + dirZ * spLen * 0.52);
          const p2 = new THREE.Vector3(ax + dirX * spLen, tr.y + (dirY + 0.18) * spLen, az + dirZ * spLen);
          parts.push(
            buildSmoothCurveTube(
              [p0, p1, p2],
              scale * 0.024,
              scale * 0.004,
              5,
              4,
              '#991b1b',
              '#fef2f2',
              rand,
              0,
              0,
              true
            )
          );
        }
      }
    }

    // 4. Erupting golden-tipped crimson stamen crown rising visibly above the crater mouth
    const stamenCount = Math.max(18, Math.round(24 * densityMult));
    for (let f = 0; f < stamenCount; f++) {
      const fang = f * 2.39996 + rand() * 0.15;
      const frac = f / Math.max(1, stamenCount - 1);
      const fr = mouthR * (0.12 + Math.sqrt(frac) * 0.48);
      const tipR = fr * (1.28 + frac * 0.32);
      const fPts = [
        new THREE.Vector3(Math.cos(fang) * fr * 0.65, orbR * 0.76, Math.sin(fang) * fr * 0.65),
        new THREE.Vector3(Math.cos(fang) * fr * 0.95, orbR * 1.18, Math.sin(fang) * fr * 0.95),
        new THREE.Vector3(Math.cos(fang) * tipR, orbR * (1.54 - frac * 0.14), Math.sin(fang) * tipR),
      ];
      parts.push(
        buildSmoothCurveTube(fPts, scale * 0.022, scale * 0.009, 6, 4, colorFlower, '#fde047', rand, 0, 0, true)
      );
    }
    return parts;
  }
  if (el.canopyElement === 'lacy_veil_spiked_mushroom') {
    const parts: THREE.BufferGeometry[] = [];
    const hasLaceVeil = /lace|veil|velo|encaje|phallus/i.test(
      `${el.name || ''} ${el.scientificName || ''} ${el.description || ''}`
    );
    const capR = scale * (hasLaceVeil ? 1.18 : 1.24);
    const capH = scale * (hasLaceVeil ? 0.78 : 0.74);
    const segR = densityMult >= 0.85 ? (hasLaceVeil ? 32 : 42) : 20;
    const fluteCount = hasLaceVeil ? 7.0 : Math.max(9.0, Math.round(el.lobeCount || 9) * 1.5);

    // 1. Undulating fluted golden/volcanic mushroom bell cap (smoothly welded normals!)
    const capProfile: THREE.Vector2[] = [
      new THREE.Vector2(0.001, capH),
      new THREE.Vector2(capR * 0.32, capH * 0.94),
      new THREE.Vector2(capR * 0.66, capH * 0.60),
      new THREE.Vector2(capR * 0.98, capH * 0.16),
      new THREE.Vector2(capR * 0.88, capH * 0.02),
      new THREE.Vector2(capR * 0.24, capH * 0.18),
    ];
    const capGeo = new THREE.LatheGeometry(capProfile, segR);
    const posAttr = capGeo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const y = posAttr.getY(i);
      const z = posAttr.getZ(i);
      const rad = Math.hypot(x, z);
      const ang = Math.atan2(z, x);
      const frac = Math.min(1, rad / capR);
      if (!hasLaceVeil && rad > capR * 0.26) {
        // Deep volcanic radial flutes + sharply serrated downward-toothed rim edge
        const radialScale = 1.0 + 0.055 * Math.cos(ang * fluteCount) * Math.pow(frac, 1.3);
        const toothWave = Math.sin(ang * fluteCount) * capH * 0.14 * Math.pow(frac, 2.0);
        posAttr.setX(i, x * radialScale);
        posAttr.setZ(i, z * radialScale);
        posAttr.setY(i, y + toothWave);
      } else if (rad > capR * 0.42) {
        const wave = Math.sin(ang * fluteCount) * capH * 0.12 * ((rad - capR * 0.42) / (capR * 0.58));
        posAttr.setY(i, y + wave);
      }
    }
    const capStd = recomputeWeldedSmoothNormals(ensureStandardAttributes(capGeo));
    if (hasLaceVeil) {
      colorizeGeometryGradient(capStd, colorMain, colorTip, rand, 0.05);
    } else {
      // Charcoal-obsidian upper dome transitioning sharply to molten gold ONLY along the serrated lower rim
      const cPos = capStd.attributes.position;
      const cArr = new Float32Array(cPos.count * 3);
      const cObsidian = new THREE.Color(colorMain);
      const cBasalt = new THREE.Color(colorMain).lerp(new THREE.Color('#27272a'), 0.45);
      const cGold = new THREE.Color(colorTip);
      const cEmber = new THREE.Color(colorFlower);
      const tmp = new THREE.Color();
      for (let i = 0; i < cPos.count; i++) {
        const radFrac = Math.min(1, Math.hypot(cPos.getX(i), cPos.getZ(i)) / capR);
        const yFrac = THREE.MathUtils.clamp(cPos.getY(i) / capH, 0, 1);
        if (radFrac < 0.72) {
          tmp.copy(cObsidian).lerp(cBasalt, (1 - yFrac) * 0.55);
        } else {
          const edgeT = (radFrac - 0.72) / 0.28;
          tmp.copy(cBasalt).lerp(cGold, Math.pow(edgeT, 1.2)).lerp(cEmber, Math.pow(edgeT, 2.0) * 0.55);
        }
        cArr[i * 3] = tmp.r;
        cArr[i * 3 + 1] = tmp.g;
        cArr[i * 3 + 2] = tmp.b;
      }
      capStd.setAttribute('color', new THREE.BufferAttribute(cArr, 3));
    }
    parts.push(capStd);

    // 2. Crisp surface-normal aligned conical cream/gold spikes studded on the upper cap dome
    const wartCount = Math.max(26, Math.round((hasLaceVeil ? 34 : 38) * densityMult));
    for (let w = 0; w < wartCount; w++) {
      const ang = w * 2.39996;
      const frac = 0.14 + (w / Math.max(1, wartCount - 1)) * 0.74;
      const wr = capR * frac;
      const waveY =
        !hasLaceVeil && wr > capR * 0.26
          ? Math.sin(ang * fluteCount) * capH * 0.14 * Math.pow(frac, 2.0)
          : wr > capR * 0.42
          ? Math.sin(ang * fluteCount) * capH * 0.12 * ((wr - capR * 0.42) / (capR * 0.58))
          : 0;
      const wy = capH * (1 - Math.pow(frac, 1.38)) * 0.90 + waveY + 0.05 * capH;
      const dYdR = -(1.38 * Math.pow(frac, 0.38) * 0.90 * capH) / capR;
      const norm = new THREE.Vector3(Math.cos(ang) * -dYdR, 1, Math.sin(ang) * -dYdR).normalize();
      const qAlign = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), norm);
      const spikeH = scale * (hasLaceVeil ? 0.20 : 0.26) + scale * (1 - frac * 0.45) * 0.10;
      const spike = new THREE.ConeGeometry(scale * (hasLaceVeil ? 0.050 : 0.056), spikeH, 6, 1);
      spike.translate(0, spikeH * 0.38, 0);
      const sm = new THREE.Matrix4().makeRotationFromQuaternion(qAlign);
      sm.setPosition(Math.cos(ang) * wr, wy, Math.sin(ang) * wr);
      spike.applyMatrix4(sm);
      const sStd = ensureStandardAttributes(spike);
      colorizeGeometryGradient(sStd, colorTip, colorFlower, rand, 0.03);
      parts.push(sStd);
    }

    if (hasLaceVeil) {
      // 3A. True Phallus indusiatus 3D Lattice Net Indusium (graceful flared bell crinoline lace skirt!)
      const veilStrands = Math.max(20, Math.round(24 * densityMult));
      const veilDrop = scale * 1.56;
      const rTop = capR * 0.40;
      const rBot = capR * 1.08;
      const vSteps = 14;
      const tubeR = scale * 0.011;
      const twistTotal = 0.84;
      const laceColA = colorTip;
      const laceColB = colorFlower;

      const veilRadiusAt = (kt: number) =>
        THREE.MathUtils.lerp(rTop, rBot, Math.pow(kt, 0.78) * (1.0 - 0.06 * Math.sin(kt * Math.PI)));

      for (let dir = -1; dir <= 1; dir += 2) {
        for (let s = 0; s < veilStrands; s++) {
          const baseAng = (s / veilStrands) * Math.PI * 2;
          const pts: THREE.Vector3[] = [];
          for (let k = 0; k <= vSteps; k++) {
            const kt = k / vSteps;
            const r = veilRadiusAt(kt);
            const ang = baseAng + dir * kt * twistTotal;
            const scallopY = Math.sin(ang * 10.0) * scale * 0.04 * kt;
            const y = capH * 0.14 - kt * veilDrop + scallopY;
            pts.push(new THREE.Vector3(Math.cos(ang) * r, y, Math.sin(ang) * r));
          }
          parts.push(
            buildSmoothCurveTube(pts, tubeR, tubeR * 0.82, 14, 4, laceColA, laceColB, rand, 0, 0, true)
          );
        }
      }
      const hoopFracs = [0.18, 0.40, 0.62, 0.82, 1.0];
      for (const hFrac of hoopFracs) {
        const hR = veilRadiusAt(hFrac);
        const hoopSegs = 40;
        const hPts: THREE.Vector3[] = [];
        for (let k = 0; k <= hoopSegs; k++) {
          const ang = (k / hoopSegs) * Math.PI * 2;
          const scallopY = Math.sin(ang * 10.0) * scale * 0.04 * hFrac;
          const y = capH * 0.14 - hFrac * veilDrop + scallopY;
          hPts.push(new THREE.Vector3(Math.cos(ang) * hR, y, Math.sin(ang) * hR));
        }
        parts.push(
          buildSmoothCurveTube(hPts, tubeR * 0.88, tubeR * 0.88, hoopSegs, 4, laceColA, laceColB, rand, 0, 0, false)
        );
      }
    } else {
      // 3B. Glowing underside ember gills beneath the volcanic obsidian cap
      const gCount = 18;
      for (let g = 0; g < gCount; g++) {
        const gAng = (g / gCount) * Math.PI * 2;
        const gPts = [
          new THREE.Vector3(Math.cos(gAng) * capR * 0.14, -capH * 0.02, Math.sin(gAng) * capR * 0.14),
          new THREE.Vector3(Math.cos(gAng) * capR * 0.56, capH * 0.24, Math.sin(gAng) * capR * 0.56),
          new THREE.Vector3(Math.cos(gAng) * capR * 0.88, capH * 0.06, Math.sin(gAng) * capR * 0.88),
        ];
        parts.push(
          buildSmoothCurveTube(gPts, scale * 0.022, scale * 0.012, 6, 4, colorMain, colorTip, rand, 0, 0, true)
        );
      }
    }
    return parts;
  }

  // Only intercept for moss_velvet_mantle (NEVER hijack explicit canopies like conifer_needle_brushes because of a tip primitive!)
  if (el.canopyElement === 'moss_velvet_mantle') {
    const { deepMoss, midMoss, tipMoss } = resolveMossPalette(colorMain, colorTip);
    const dummyCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -scale * 0.25, 0),
      new THREE.Vector3(scale * 0.08, 0, 0),
      new THREE.Vector3(-scale * 0.06, scale * 0.25, 0),
    ]);
    const core = buildSculptedCloudCushionCore(
      scale * 0.36,
      scale * 0.22,
      scale * 0.36,
      deepMoss,
      midMoss,
      tipMoss,
      densityMult,
      rand
    );
    return [
      core,
      ...buildSculptedBarkMossMantle(
        [{ curve: dummyCurve, rStart: scale * 0.28, rEnd: scale * 0.2 }],
        colorMain,
        colorTip,
        1.0,
        densityMult,
        0.75,
        rand
      ),
    ];
  }

  if (el.canopyElement === 'scifi_biolum_plasma_globes') {
    return buildSciFiPlasmaGlobeCluster(
      el,
      scale,
      '#1e1b4b',
      colorMain,
      colorTip,
      colorFlower,
      '#00f5d4',
      densityMult,
      rand
    );
  }

  if (el.canopyElement === 'scifi_voronoi_ova_balloons') {
    return buildSciFiVoronoiOvaBalloons(
      el,
      scale,
      '#1e1b4b',
      colorMain,
      colorTip,
      colorFlower,
      '#38bdf8',
      densityMult,
      rand
    );
  }

  if (el.canopyElement === 'fenestrated_monstera_leaves') {
    return buildFenestratedMonsteraCluster(
      el,
      scale,
      '#2f5e24',
      colorMain,
      colorTip,
      colorFlower,
      densityMult,
      rand
    );
  }

  if (el.canopyElement === 'palmate_maple_star_leaves') {
    return buildPalmateMapleStarCluster(
      el,
      scale,
      '#4a3525',
      colorMain,
      colorTip,
      colorFlower,
      densityMult,
      rand
    );
  }

  if (el.canopyElement === 'pinnate_fern_palm_fronds') {
    return buildPinnateFernPalmFronds(
      el,
      scale,
      '#2f5e24',
      colorMain,
      colorTip,
      colorFlower,
      densityMult,
      rand
    );
  }

  if (el.canopyElement === 'whorled_calamites_plumes') {
    return buildWhorledCalamitesPlumes(
      el,
      scale,
      '#2f5e24',
      colorMain,
      colorTip,
      colorFlower,
      '#d97706',
      densityMult,
      rand
    );
  }

  if (el.canopyElement === 'prehistoric_strap_cycad_crown') {
    return buildPrehistoricStrapCycadCrown(
      el,
      scale,
      '#4a3525',
      colorMain,
      colorTip,
      colorFlower,
      '#f59e0b',
      densityMult,
      rand
    );
  }

  if (el.canopyElement === 'succulent_fleshy_rosettes') {
    return buildSucculentFleshyRosetteCluster(
      el,
      scale,
      '#3f6212',
      colorMain,
      colorTip,
      colorFlower,
      densityMult,
      rand
    );
  }

  if (el.canopyElement === 'conifer_needle_brushes') {
    return buildConiferNeedleBrushCluster(
      el,
      scale,
      '#583e2a',
      colorMain,
      colorTip,
      colorFlower,
      densityMult,
      rand
    );
  }

  if (el.canopyElement === 'lotus_magnolia_corolla_crown') {
    return buildLotusMagnoliaCorollaCrown(
      el,
      scale,
      '#3f6212',
      colorMain,
      colorTip,
      colorFlower,
      '#facc15',
      densityMult,
      rand
    );
  }

  if (el.canopyElement === 'passionflower_filament_corona') {
    return buildPassionflowerFilamentCorona(
      el,
      scale,
      '#2f5e24',
      colorMain,
      colorTip,
      colorFlower,
      '#38bdf8',
      densityMult,
      rand
    );
  }

  if (el.canopyElement === 'heliconia_bract_candelabra') {
    return buildHeliconiaBractCandelabra(
      el,
      scale,
      '#3f6212',
      colorMain,
      colorTip,
      colorFlower,
      '#facc15',
      densityMult,
      rand
    );
  }

  if (el.canopyElement === 'dehiscent_seed_pods_coronas') {
    return buildDehiscentSeedPodsAndCoronas(
      el,
      scale,
      '#583e2a',
      colorMain,
      colorTip,
      colorFlower,
      '#facc15',
      densityMult,
      rand
    );
  }

  if (el.canopyElement === 'carnivorous_nepenthes_pitchers') {
    return buildCarnivorousNepenthesPitchers(
      el,
      scale,
      '#3f6212',
      colorMain,
      colorTip,
      colorFlower,
      '#ef4444',
      densityMult,
      rand
    );
  }

  if (
    el.canopyElement === 'spherical_bubble_umbel' ||
    el.synthesizedHeadTopology === 'spherical_umbel_rays'
  ) {
    return buildSculptedSphericalBubbleUmbel(
      el,
      scale,
      '#2f6e24',
      colorMain,
      colorTip,
      colorFlower,
      '#38bdf8',
      densityMult,
      rand
    );
  }

  if (
    el.canopyElement === 'radiating_floret_head' ||
    el.synthesizedHeadTopology === 'layered_petal_starburst'
  ) {
    return buildSculptedRadiatingFloretHead(
      el,
      scale,
      '#2f6e24',
      colorMain,
      colorTip,
      colorFlower,
      '#facc15',
      densityMult,
      rand
    );
  }

  if (
    el.canopyElement === 'hanging_bell_cluster' ||
    el.synthesizedHeadTopology === 'hanging_bell_raceme'
  ) {
    return buildSculptedHangingBellCluster(
      el,
      scale,
      '#2f6e24',
      colorMain,
      colorTip,
      colorFlower,
      '#fef08a',
      densityMult,
      rand
    );
  }

  if (
    el.canopyElement === 'crystal_prism_crown' ||
    el.synthesizedHeadTopology === 'crystal_spire_cluster'
  ) {
    return buildSculptedCrystalPrismCrown(
      el,
      scale,
      '#2f6e24',
      colorMain,
      colorTip,
      colorFlower,
      '#38bdf8',
      densityMult,
      rand
    );
  }

  const isGenericCanopyForSynth =
    !el.canopyElement ||
    el.canopyElement === 'procedural_lathe_head' ||
    el.canopyElement === 'custom_spline_leaf_crown' ||
    el.canopyElement === 'custom_flower_corolla' ||
    el.canopyElement === 'custom_leaf_lamina';

  if (
    el.canopyElement === 'procedural_lathe_head' ||
    (isGenericCanopyForSynth && el.synthesizedHeadTopology === 'revolved_lathe_chalice')
  ) {
    return buildSculptedProceduralLatheHead(
      el,
      scale,
      '#2f6e24',
      colorMain,
      colorTip,
      colorFlower,
      '#fde68a',
      densityMult,
      rand
    );
  }

  if (
    el.canopyElement === 'custom_spline_leaf_crown' ||
    el.synthesizedHeadTopology === 'spline_petal_corona'
  ) {
    return buildSculptedSplineLeafCrown(
      el,
      scale,
      '#2f6e24',
      colorMain,
      colorTip,
      colorFlower,
      '#fde68a',
      densityMult,
      rand
    );
  }

  if (el.canopyElement === 'custom_flower_corolla') {
    return buildSculptedFlowerCorollaOrBud(
      el,
      scale,
      '#4a3525',
      colorMain,
      colorTip,
      colorFlower,
      densityMult,
      rand
    );
  }

  if (el.canopyElement === 'custom_fungi_cap') {
    return buildSculptedUmbrellaFungiCap(
      el,
      scale,
      '#3b2618',
      colorMain,
      colorTip,
      colorFlower,
      '#451a03',
      densityMult,
      true,
      rand
    );
  }

  // Central welded foliage/node core at (0,0,0) so every leaf/spur in the cluster is physically fused to the branch tip!
  const colDark = '#' + new THREE.Color(colorMain).multiplyScalar(0.48).getHexString();
  const coreCushion = buildSculptedCloudCushionCore(
    scale * 0.34,
    scale * 0.22,
    scale * 0.34,
    colDark,
    colorMain,
    colorTip,
    densityMult,
    rand
  );
  parts.push(coreCushion);

  if (el.canopyElement === 'thorn_spur_clusters') {
    const spurCount = Math.max(7, Math.round(10 * densityMult));
    for (let b = 0; b < spurCount; b++) {
      const yaw = b * golden;
      const tilt = 0.22 + (b / spurCount) * 0.85;
      const spurLen = scale * (0.48 + rand() * 0.24);
      const blade = buildCustomContouredLeaf(
        spurLen,
        0.34,
        1,
        -0.25,
        colorMain,
        colorTip,
        rand
      );
      const m = new THREE.Matrix4()
        .makeRotationY(yaw)
        .multiply(new THREE.Matrix4().makeRotationX(tilt));
      blade.applyMatrix4(m);
      parts.push(blade);
    }
  } else {
    for (let i = 0; i < leafCount; i++) {
      const yaw = i * golden + (rand() - 0.5) * 0.22;
      const tilt = 0.25 + (i / leafCount) * 0.92;
      const leaf = buildCustomContouredLeaf(
        scale * (0.46 + rand() * 0.22),
        0.65,
        el.lobeCount || 3,
        0.28,
        colorMain,
        colorTip,
        rand
      );
      const m = new THREE.Matrix4()
        .makeRotationY(yaw)
        .multiply(new THREE.Matrix4().makeRotationX(tilt));
      leaf.applyMatrix4(m);
      parts.push(leaf);
    }
  }

  return parts;
}

interface ResolvedInstanceColors {
  main: string;
  tip: string;
  flower: string;
  accent: string;
  stalkTip: string;
}

/**
 * Computes per-instance polychrome hues & multi-tone internal gradients for mushrooms,
 * flowers, umbels, or canopy nodes when `multiColorEnabled` or tonal variation is active.
 */
function resolveInstanceColors(
  p: TreeParams,
  idx: number,
  total: number,
  colTrunk: string,
  baseMain: string,
  baseTip: string,
  baseFlower: string,
  baseAccent: string,
  rand: () => number
): ResolvedInstanceColors {
  const variation = THREE.MathUtils.clamp(p.multiColorVariation ?? 0.35, 0, 1);

  if (p.multiColorEnabled) {
    const rawPalette =
      Array.isArray(p.multiColorPalette) && p.multiColorPalette.length >= 2
        ? p.multiColorPalette.filter((h) => /^#[0-9a-f]{6}$/i.test(h))
        : [];
    const autoBase = [baseMain, baseTip, baseFlower, baseAccent].filter((h) =>
      /^#[0-9a-f]{6}$/i.test(h)
    );
    const palette = rawPalette.length >= 2 ? [...rawPalette] : autoBase.length >= 2 ? [...autoBase] : ['#22d3ee', '#f59e0b', '#ec4899', '#a855f7'];
    if (palette.length < 3) {
      const alt = new THREE.Color(palette[0]).offsetHSL(0.32, 0.1, 0.08);
      palette.push('#' + alt.getHexString());
    }

    const baseCol = new THREE.Color(palette[idx % palette.length]);
    const nextCol = new THREE.Color(palette[(idx + 1) % palette.length]);
    const accentPeer = new THREE.Color(palette[(idx + 2) % palette.length]);

    const jHue = (rand() - 0.5) * 0.14 * variation;
    const jLit = (rand() - 0.5) * 0.12 * variation;
    baseCol.offsetHSL(jHue, 0.04 * (rand() - 0.5), jLit);

    const mainCol = baseCol.clone().multiplyScalar(0.92);
    const tipCol = baseCol
      .clone()
      .offsetHSL(0.06, 0.04, 0.15)
      .lerp(nextCol, 0.35);
    const flowerCol = tipCol
      .clone()
      .lerp(accentPeer, 0.28)
      .lerp(new THREE.Color('#ffffff'), 0.16);
    const accentCol = tipCol
      .clone()
      .offsetHSL(0.08, 0.08, 0.12)
      .lerp(accentPeer, 0.4);
    const stalkTipCol = new THREE.Color(colTrunk).lerp(mainCol, 0.45);

    return {
      main: '#' + mainCol.getHexString(),
      tip: '#' + tipCol.getHexString(),
      flower: '#' + flowerCol.getHexString(),
      accent: '#' + accentCol.getHexString(),
      stalkTip: '#' + stalkTipCol.getHexString(),
    };
  }

  if (variation > 0.05 && total > 1) {
    const hDelta = (rand() - 0.5) * 0.09 * variation;
    const lDelta = (rand() - 0.5) * 0.06 * variation;
    const shiftHex = (hex: string, hScale = 1.0) => {
      const c = new THREE.Color(hex);
      c.offsetHSL(hDelta * hScale, 0, lDelta);
      return '#' + c.getHexString();
    };
    const m = shiftHex(baseMain);
    return {
      main: m,
      tip: shiftHex(baseTip, 0.85),
      flower: shiftHex(baseFlower, 0.7),
      accent: shiftHex(baseAccent, 0.8),
      stalkTip: '#' + new THREE.Color(colTrunk).lerp(new THREE.Color(m), 0.16).getHexString(),
    };
  }

  return {
    main: baseMain,
    tip: baseTip,
    flower: baseFlower,
    accent: baseAccent,
    stalkTip: colTrunk,
  };
}

/**
 * Master 4-Layer Combinatorial & Generative Part Synthesis Model Generator:
 * Guarantees 100% physical welding between roots, herbaceous/woody stems, basal grass/rosette blades,
 * spherical bubble umbels, radiating floret heads, hanging bell clusters, crystal crowns,
 * flower buds, umbrella/fungi colonies, claw rosettes, bonsai cloud pads, and hanging tendrils/filaments.
 */
export function generateComposedBotanicalGeometry(
  p: TreeParams,
  lod: PolygonLOD,
  meshDensity: number,
  rand: () => number
): {
  bodyGeometries: THREE.BufferGeometry[];
  detailGeometries: THREE.BufferGeometry[];
  skeletonCurves: { curve: THREE.CatmullRomCurve3; rStart: number; rEnd: number }[];
  canopyNodes: {
    pos: THREE.Vector3;
    radius: number;
    stemRadius: number;
    dir: THREE.Vector3;
    isPrimaryApex?: boolean;
  }[];
} {
  const bodyGeometries: THREE.BufferGeometry[] = [];
  const detailGeometries: THREE.BufferGeometry[] = [];

  activeGlobalBranchChaos = THREE.MathUtils.clamp(p.branchChaos ?? 0, 0, 1);
  activeGlobalBranchAsymmetry = THREE.MathUtils.clamp(p.branchAsymmetry ?? 0, 0, 1);
  activeGlobalTrunkFluting = THREE.MathUtils.clamp(p.trunkFlutingDepth ?? 0, 0, 1);

  const el: CustomBotanicalElement = p.customElement || DEFAULT_CUSTOM_ELEMENT;
  const densityMult = THREE.MathUtils.clamp(
    LOD_MULT[lod] * (meshDensity || 1.0),
    0.25,
    2.2
  );

  const H = Math.max(1.6, p.height || 5.0);
  const R = Math.max(0.12, p.radius || 0.34);
  const leafScale = THREE.MathUtils.clamp(p.leafScale || 1.15, 0.4, 2.4);
  const gnarl = THREE.MathUtils.clamp(el.trunkBentS ?? p.gnarl ?? 0.45, 0.05, 0.95);

  const allowsCustomSynthTopology =
    !el.canopyElement ||
    el.canopyElement === 'procedural_lathe_head' ||
    el.canopyElement === 'custom_spline_leaf_crown' ||
    el.canopyElement === 'custom_flower_corolla' ||
    el.canopyElement === 'custom_leaf_lamina';

  const isSynthesizedFloralOrUmbelHead =
    el.canopyElement === 'spherical_bubble_umbel' ||
    el.canopyElement === 'radiating_floret_head' ||
    el.canopyElement === 'hanging_bell_cluster' ||
    el.canopyElement === 'crystal_prism_crown' ||
    el.canopyElement === 'procedural_lathe_head' ||
    (allowsCustomSynthTopology &&
      el.synthesizedHeadTopology !== undefined &&
      el.synthesizedHeadTopology !== 'none');

  const elText = `${el.name || ''} ${el.scientificName || ''} ${el.description || ''} ${el.aiNewPartsReport || ''}`.toLowerCase();
  // Only treat as pure moss-mantle deadwood when canopyElement IS 'moss_velvet_mantle'
  // (NEVER hijack explicit foliage canopies like conifer_needle_brushes, cloud_bonsai_pads, etc. just because tip is bryophyte_moss_pad!)
  const isMossyDeadwoodTrunk =
    el.canopyElement === 'moss_velvet_mantle' ||
    (el.stemStructure === 'serpentine_mossy_deadwood' &&
      (!el.canopyElement || el.canopyElement === 'custom_leaf_lamina'));

  const isHerbaceousStalk =
    !isMossyDeadwoodTrunk &&
    el.stemStructure !== 'multi_stalk_umbel_colony' &&
    el.canopyElement !== 'coral_clavaria_fingers' &&
    el.canopyElement !== 'crater_tentacle_anemone' &&
    el.canopyElement !== 'lacy_veil_spiked_mushroom' &&
    (el.stemStructure === 'herbaceous_curved_stalk' ||
      el.stemStructure === 'swollen_ovary_calyx_stem' ||
      (isSynthesizedFloralOrUmbelHead &&
        el.stemStructure !== 'scaled_armored_caudex' &&
        el.stemStructure !== 'braided_helix_trunks' &&
        el.stemStructure !== 'gnarled_bonsai' &&
        el.stemStructure !== 'baobab_pachycaul_bottle' &&
        el.stemStructure !== 'sympodial_tree' &&
        el.stemStructure !== 'ebony_fluted_bonsai_arch'));

  const colTrunk = resolveStemColor(
    p.colorTrunk || (isHerbaceousStalk ? '#2f6e24' : '#583e2a'),
    isHerbaceousStalk,
    isMossyDeadwoodTrunk
  );
  const colTrunkDark =
    '#' + new THREE.Color(colTrunk).multiplyScalar(0.62).getHexString();

  const mossPalette = isMossyDeadwoodTrunk
    ? resolveMossPalette(p.colorLeafMain, p.colorLeafTip)
    : null;

  const colLeafMain = mossPalette ? mossPalette.midMoss : p.colorLeafMain || '#f97316';
  const colLeafDark = mossPalette
    ? mossPalette.deepMoss
    : '#' + new THREE.Color(colLeafMain).multiplyScalar(0.48).getHexString();
  const colLeafTip = mossPalette ? mossPalette.tipMoss : p.colorLeafTip || '#f472b6';
  const colFlower = mossPalette ? mossPalette.midMoss : p.colorFlower || colLeafTip;
  const colAccent = mossPalette ? mossPalette.tipMoss : p.colorAccent || '#38bdf8';

  const radialSegs = Math.max(6, Math.round(10 * densityMult));
  const mainStemCurves: { curve: THREE.CatmullRomCurve3; rStart: number; rEnd: number }[] = [];
  const canopyAttachmentNodes: {
    pos: THREE.Vector3;
    radius: number;
    stemRadius: number;
    dir: THREE.Vector3;
    isPrimaryApex?: boolean;
    instanceColor?: ResolvedInstanceColors;
  }[] = [];

  const isClawOrCrownRosette =
    el.stemStructure === 'thorny_horn_crown' ||
    (el.stemStructure === 'rosette_cluster' &&
      el.canopyElement !== 'coral_clavaria_fingers' &&
      el.canopyElement !== 'caladium_heart_leaf_cluster' &&
      el.canopyElement !== 'succulent_fleshy_rosettes' &&
      el.canopyElement !== 'curled_horn_rosette');
  const isFloralBudCanopy =
    el.canopyElement === 'custom_flower_corolla' ||
    el.canopyElement === 'spotted_orchid_labellum_corolla' ||
    el.canopyElement === 'giant_arum_spathe_spadix' ||
    el.canopyElement === 'toothed_venus_jaw_trap' ||
    el.canopyElement === 'crater_tentacle_anemone' ||
    el.canopyElement === 'conical_floral_spike' ||
    el.canopyElement === 'perforated_blossom_urn' ||
    el.canopyElement === 'caladium_heart_leaf_cluster' ||
    el.canopyElement === 'king_protea_crown' ||
    el.canopyElement === 'curled_horn_rosette' ||
    el.canopyElement === 'spiny_crater_dragon_orb' ||
    el.canopyElement === 'lacy_veil_spiked_mushroom' ||
    isSynthesizedFloralOrUmbelHead;
  const isMultiStalkColony = el.stemStructure === 'multi_stalk_umbel_colony';

  // ═══════════════════════════════════════════════════════════════════════════
  // DIRECT IMAGE-TO-3D RECONSTRUCTION ENGINE ('photo_sculpted_reconstruction')
  // Builds an exact 3D sculpted volume + curved stem + radial petals directly
  // from the photo's 16-slice silhouette and 16x16 foreground pixel color map!
  // ═══════════════════════════════════════════════════════════════════════════
  if (
    el.canopyElement === 'photo_sculpted_reconstruction' &&
    el.photoSculptData &&
    Array.isArray(el.photoSculptData.slices) &&
    el.photoSculptData.slices.length >= 6
  ) {
    const bp = el.photoSculptData;
    const totalH = Math.max(1.8, H);
    const totalW = totalH / Math.max(0.48, Math.min(2.4, bp.aspectRatio || 1.0));
    const openness = THREE.MathUtils.clamp(el.petalOpenness ?? 0.68, 0, 1);
    const scaleMult = THREE.MathUtils.clamp(leafScale || 1.0, 0.45, 2.2);

    const gridW = Math.max(2, bp.colorGridW || 16);
    const gridH = Math.max(2, bp.colorGridH || 16);
    const tmpC00 = new THREE.Color();
    const tmpC10 = new THREE.Color();
    const tmpC01 = new THREE.Color();
    const tmpC11 = new THREE.Color();
    const tmpC0 = new THREE.Color();
    const tmpC1 = new THREE.Color();

    const samplePhotoColor = (uNorm: number, vNorm: number): THREE.Color => {
      const u = THREE.MathUtils.clamp(uNorm, 0, 1) * (gridW - 1);
      const v = THREE.MathUtils.clamp(vNorm, 0, 1) * (gridH - 1);
      const x0 = Math.floor(u);
      const y0 = Math.floor(v);
      const x1 = Math.min(gridW - 1, x0 + 1);
      const y1 = Math.min(gridH - 1, y0 + 1);
      const fx = u - x0;
      const fy = v - y0;
      const getHex = (gx: number, gy: number) =>
        bp.colorGridHex[gy * gridW + gx] || colLeafMain;
      tmpC00.set(getHex(x0, y0));
      tmpC10.set(getHex(x1, y0));
      tmpC01.set(getHex(x0, y1));
      tmpC11.set(getHex(x1, y1));
      tmpC0.copy(tmpC00).lerp(tmpC10, fx);
      tmpC1.copy(tmpC01).lerp(tmpC11, fx);
      return tmpC0.clone().lerp(tmpC1, fy);
    };

    const sampleSlice = (yNorm: number) => {
      const sl = bp.slices;
      const fIdx = THREE.MathUtils.clamp(yNorm, 0, 1) * (sl.length - 1);
      const i0 = Math.floor(fIdx);
      const i1 = Math.min(sl.length - 1, i0 + 1);
      const t = fIdx - i0;
      return {
        cx: THREE.MathUtils.lerp(sl[i0].cx, sl[i1].cx, t),
        hw: THREE.MathUtils.lerp(sl[i0].hw, sl[i1].hw, t),
        color: t < 0.5 ? sl[i0].color : sl[i1].color,
      };
    };

    // 1. Exact Curved Stem / Trunk following lower photo centerline
    const stemTop = THREE.MathUtils.clamp(bp.stemTopFrac ?? 0.28, 0.14, 0.62);
    const stemPts: THREE.Vector3[] = [];
    for (let k = 0; k <= 6; k++) {
      const yN = (k / 6) * (stemTop * 1.06);
      const sl = sampleSlice(yN);
      stemPts.push(new THREE.Vector3(sl.cx * totalW * 0.85, yN * totalH, Math.sin(k * 0.7) * totalW * 0.02));
    }
    const baseSl = sampleSlice(0.05);
    const neckSl = sampleSlice(stemTop);
    const rBase = Math.max(0.08, Math.min(totalW * 0.28, baseSl.hw * totalW * 0.45));
    const rNeck = Math.max(0.05, Math.min(totalW * 0.22, neckSl.hw * totalW * 0.38));
    bodyGeometries.push(
      buildSmoothCurveTube(
        stemPts,
        rBase,
        rNeck,
        14,
        Math.max(8, radialSegs),
        baseSl.color || colTrunk,
        neckSl.color || colTrunk,
        rand,
        4,
        0.1,
        false
      )
    );

    if (p.showRoots !== false) {
      const rootCount = 6;
      for (let r = 0; r < rootCount; r++) {
        const ang = (r / rootCount) * Math.PI * 2 + (rand() - 0.5) * 0.25;
        const rLen = Math.max(0.32, rBase * 2.1);
        const rPts = [
          new THREE.Vector3(stemPts[0].x, totalH * 0.06, stemPts[0].z),
          new THREE.Vector3(stemPts[0].x + Math.cos(ang) * rLen * 0.55, totalH * 0.02, stemPts[0].z + Math.sin(ang) * rLen * 0.55),
          new THREE.Vector3(stemPts[0].x + Math.cos(ang) * rLen, -0.02, stemPts[0].z + Math.sin(ang) * rLen),
        ];
        bodyGeometries.push(
          buildSmoothCurveTube(rPts, rBase * 0.42, rBase * 0.08, 6, 5, baseSl.color || colTrunk, colTrunkDark, rand, 0, 0, true)
        );
      }
    }

    // 2. Sculpted 3D Asymmetric Crown OR Multi-Interval Separate Branches/Arms
    const vSteps = Math.max(18, Math.round(26 * densityMult));
    const uSteps = Math.max(20, Math.round(30 * densityMult));
    const lobeCount = Math.max(5, Math.min(14, el.lobeCount || bp.lobeCount || 7));
    const lobeDepth = bp.isRadialLobes ? 0.14 + Math.min(0.18, bp.edgeSpikiness * 0.35) : 0.05;
    const crownStartY = Math.max(0.05, stemTop * 0.82);

    const hasRealMultiIntervals =
      Boolean(bp.hasMultiBranchGaps) &&
      bp.slices.some((s) => Array.isArray(s.intervals) && s.intervals.length >= 2);

    if (hasRealMultiIntervals) {
      // MULTI-INTERVAL BRANCH TRACKER:
      // Connects separated horizontal intervals vertically across the 16 slices so
      // multi-arm cacti, bifurcated trunks, and open branches stay separated in 3D!
      interface BranchNode {
        yNorm: number;
        cx: number;
        hw: number;
        color: string;
      }
      interface BranchChain {
        nodes: BranchNode[];
        zOffset: number;
        closed: boolean;
      }
      const chains: BranchChain[] = [];

      for (let si = 0; si < bp.slices.length; si++) {
        const sl = bp.slices[si];
        const ivs =
          Array.isArray(sl.intervals) && sl.intervals.length > 0
            ? sl.intervals
            : [{ start: sl.cx - sl.hw, end: sl.cx + sl.hw, cx: sl.cx, hw: sl.hw, color: sl.color }];
        const activeChains = chains.filter((c) => !c.closed);
        const usedChains = new Set<BranchChain>();

        for (const iv of ivs) {
          let bestChain: BranchChain | null = null;
          let bestDist = 0.24;
          for (const ch of activeChains) {
            if (usedChains.has(ch)) continue;
            const last = ch.nodes[ch.nodes.length - 1];
            const dist = Math.abs(last.cx - iv.cx);
            if (dist < bestDist) {
              bestDist = dist;
              bestChain = ch;
            }
          }
          if (bestChain) {
            bestChain.nodes.push({ yNorm: sl.y, cx: iv.cx, hw: iv.hw, color: iv.color });
            usedChains.add(bestChain);
          } else {
            // New emerging branch/arm: anchor its base to the nearest existing lower branch so it never floats!
            const newNodes: BranchNode[] = [];
            if (chains.length > 0 && si > 0) {
              let parentNode: BranchNode | null = null;
              let minP = Infinity;
              for (const ch of chains) {
                for (const nd of ch.nodes) {
                  if (nd.yNorm <= sl.y && sl.y - nd.yNorm <= 0.22) {
                    const d = Math.abs(nd.cx - iv.cx) + (sl.y - nd.yNorm);
                    if (d < minP) {
                      minP = d;
                      parentNode = nd;
                    }
                  }
                }
              }
              if (parentNode) {
                newNodes.push({
                  yNorm: Math.max(0.04, parentNode.yNorm),
                  cx: parentNode.cx,
                  hw: Math.min(parentNode.hw * 0.72, iv.hw * 0.95),
                  color: parentNode.color,
                });
              }
            }
            newNodes.push({ yNorm: sl.y, cx: iv.cx, hw: iv.hw, color: iv.color });
            const zSign = chains.length % 2 === 0 ? 1 : -1;
            const zMag = chains.length === 0 ? 0 : Math.min(0.18, 0.05 + chains.length * 0.03) * totalW;
            chains.push({ nodes: newNodes, zOffset: zSign * zMag, closed: false });
          }
        }
        for (const ch of activeChains) {
          if (!usedChains.has(ch)) ch.closed = true;
        }
      }

      const armRadialSegs = Math.max(8, Math.round(12 * densityMult));
      for (const ch of chains) {
        if (ch.nodes.length < 2) continue;
        const pts = ch.nodes.map(
          (nd, idx) =>
            new THREE.Vector3(
              nd.cx * totalW * 0.9,
              nd.yNorm * totalH,
              ch.zOffset * (idx / Math.max(1, ch.nodes.length - 1))
            )
        );
        const avgHw = ch.nodes.reduce((acc, n) => acc + n.hw, 0) / ch.nodes.length;
        const rStart = Math.max(0.055, ch.nodes[0].hw * totalW * 0.86);
        const rEnd = Math.max(0.035, ch.nodes[ch.nodes.length - 1].hw * totalW * 0.65);
        const armGeo = buildSmoothCurveTube(
          pts,
          rStart,
          rEnd,
          Math.max(8, ch.nodes.length * 2),
          armRadialSegs,
          ch.nodes[0].color || colLeafMain,
          ch.nodes[ch.nodes.length - 1].color || colLeafTip,
          rand,
          bp.isRadialLobes ? Math.min(10, lobeCount) : 5,
          bp.isRadialLobes ? 0.12 : 0.06,
          false
        );
        // Project exact 16x16 photo colors onto every vertex of this branch column
        const posAttr = armGeo.getAttribute('position');
        const colAttr = armGeo.getAttribute('color');
        if (posAttr && colAttr) {
          for (let vi = 0; vi < posAttr.count; vi++) {
            const vx = posAttr.getX(vi);
            const vy = posAttr.getY(vi);
            const uPhoto = THREE.MathUtils.clamp(0.5 + vx / Math.max(0.4, totalW * 1.05), 0, 1);
            const vPhoto = THREE.MathUtils.clamp(vy / totalH, 0, 1);
            const pc = samplePhotoColor(uPhoto, vPhoto);
            colAttr.setXYZ(vi, pc.r, pc.g, pc.b);
          }
          colAttr.needsUpdate = true;
        }
        // Thick main columns go to bodyGeometries; slimmer upper branches to detailGeometries
        if (avgHw > 0.14 && ch.nodes[0].yNorm < stemTop + 0.12) {
          bodyGeometries.push(ensureStandardAttributes(armGeo));
        } else {
          detailGeometries.push(ensureStandardAttributes(armGeo));
        }
      }
    } else {
      const posArr: number[] = [];
      const colArr: number[] = [];
      const uvArr: number[] = [];
      const idxArr: number[] = [];

      for (let iv = 0; iv <= vSteps; iv++) {
        const vt = iv / vSteps;
        const yNorm = THREE.MathUtils.lerp(crownStartY, 1.0, vt);
        const sl = sampleSlice(yNorm);
        // Taper cleanly closed at the very bottom & top caps
        const capTaper =
          iv === 0 ? 0.12 : iv === vSteps ? 0.04 : Math.sin(Math.min(1, vt * 7) * Math.PI * 0.5);
        const openFactor = THREE.MathUtils.lerp(0.62, 1.18, openness);
        const baseRad = Math.max(
          0.02,
          sl.hw * totalW * 0.92 * capTaper * openFactor * (0.75 + scaleMult * 0.25)
        );
        const yWorld = yNorm * totalH;
        const cxWorld = sl.cx * totalW * 0.85;

        for (let iu = 0; iu <= uSteps; iu++) {
          const ut = iu / uSteps;
          const theta = ut * Math.PI * 2;
          const flute = 1.0 + lobeDepth * Math.cos(theta * lobeCount + vt * 1.4);
          const rad = baseRad * flute;
          const px = cxWorld + Math.cos(theta) * rad;
          const pz = Math.sin(theta) * rad * 0.92;
          posArr.push(px, yWorld, pz);
          uvArr.push(ut, vt);

          // Map 3D surface point directly back to the uploaded photo's 16x16 color map!
          const photoU = THREE.MathUtils.clamp(0.5 + 0.47 * Math.cos(theta), 0, 1);
          const c = samplePhotoColor(photoU, yNorm);
          colArr.push(c.r, c.g, c.b);
        }
      }

      const rowStride = uSteps + 1;
      for (let iv = 0; iv < vSteps; iv++) {
        for (let iu = 0; iu < uSteps; iu++) {
          const a = iv * rowStride + iu;
          const b = a + 1;
          const c = (iv + 1) * rowStride + iu;
          const d = c + 1;
          idxArr.push(a, c, b, b, c, d);
        }
      }

      const crownGeo = new THREE.BufferGeometry();
      crownGeo.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
      crownGeo.setAttribute('color', new THREE.Float32BufferAttribute(colArr, 3));
      crownGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvArr, 2));
      crownGeo.setIndex(idxArr);
      crownGeo.computeVertexNormals();
      detailGeometries.push(ensureStandardAttributes(crownGeo));
    }

    // 3. Sculpted 3D Radiating Petals / Leaves / Fronds painted with Exact Photo Colors
    if (bp.isRadialLobes) {
      const tiers = 2;
      for (let tier = 0; tier < tiers; tier++) {
        const tierYNorm = THREE.MathUtils.lerp(crownStartY + 0.16, 0.78, tier * 0.65 + 0.2);
        const sl = sampleSlice(tierYNorm);
        const petalCnt = Math.max(5, Math.min(12, lobeCount + (tier === 0 ? 2 : -1)));
        const petalLen = Math.max(0.38, sl.hw * totalW * (tier === 0 ? 1.05 : 0.78) * scaleMult);
        for (let pIdx = 0; pIdx < petalCnt; pIdx++) {
          const ang = (pIdx / petalCnt) * Math.PI * 2 + tier * 0.35;
          const pColBase = samplePhotoColor(0.5, tierYNorm);
          const pColTip = samplePhotoColor(0.5 + 0.45 * Math.cos(ang), Math.min(1, tierYNorm + 0.14));
          const petal = buildCustomContouredLeaf(
            petalLen,
            0.44,
            1,
            THREE.MathUtils.lerp(0.12, 0.55, openness),
            '#' + pColBase.getHexString(),
            '#' + pColTip.getHexString(),
            rand
          );
          const tilt = THREE.MathUtils.lerp(0.24, 1.15, openness) + (tier === 0 ? 0.14 : -0.18);
          const pm = new THREE.Matrix4()
            .makeTranslation(sl.cx * totalW * 0.85, tierYNorm * totalH, 0)
            .multiply(new THREE.Matrix4().makeRotationY(ang))
            .multiply(new THREE.Matrix4().makeTranslation(0, 0, sl.hw * totalW * 0.38))
            .multiply(new THREE.Matrix4().makeRotationX(tilt));
          petal.applyMatrix4(pm);
          detailGeometries.push(petal);
        }
      }
    }

    return {
      bodyGeometries,
      detailGeometries,
      skeletonCurves: [],
      canopyNodes: canopyAttachmentNodes,
    };
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // LAYER 1: PRIMARY STEM / CROWN STRUCTURE ("stemStructure")
  // (Root collar runs right after Layer 1 so roots weld directly into the trunk curve & lean!)
  // ═══════════════════════════════════════════════════════════════════════════
  if (el.stemStructure === 'herbaceous_curved_stalk') {
    // ─────────────────────────────────────────────────────────────────────────
    // HERBACEOUS FLUTED CURVED FLOWER STALK ("Tallo Herbáceo Curvo con Hojas Basales")
    // Slender, graceful S-arched chlorophyll-green floral peduncle (never a thick brown tree log!)
    // ─────────────────────────────────────────────────────────────────────────
    const isOrchidOrRaceme =
      el.canopyElement === 'spotted_orchid_labellum_corolla' ||
      el.canopyElement === 'hanging_bell_cluster' ||
      el.canopyElement === 'heliconia_bract_candelabra';
    const isSingleHeadFlower =
      el.canopyElement === 'spherical_bubble_umbel' ||
      el.canopyElement === 'lotus_magnolia_corolla_crown' ||
      el.canopyElement === 'passionflower_filament_corona' ||
      el.canopyElement === 'giant_arum_spathe_spadix' ||
      el.canopyElement === 'toothed_venus_jaw_trap' ||
      el.canopyElement === 'lacy_veil_spiked_mushroom' ||
      el.canopyElement === 'custom_fungi_cap';
    const stalkCount =
      isOrchidOrRaceme || isSingleHeadFlower
        ? 1
        : Math.max(1, Math.min(5, Math.round(el.stemCount || 1)));
    const golden = 2.39996323;

    const isMarineStalk =
      el.canopyElement === 'coral_clavaria_fingers' ||
      el.canopyElement === 'crater_tentacle_anemone' ||
      el.canopyElement === 'perforated_blossom_urn';
    const isKingProtea = el.canopyElement === 'king_protea_crown';
    const isLaceVeilMushroom = el.canopyElement === 'lacy_veil_spiked_mushroom';

    // Ensure herbaceous flower stems are chlorophyll green rather than dark woody brown (keep marine, Protea & fungal stipes authentic!)
    const herbColTop = isMarineStalk || isLaceVeilMushroom
      ? colTrunk
      : isKingProtea
      ? '#4d7c2b'
      : '#' + new THREE.Color(colTrunk).lerp(new THREE.Color('#3a7d2c'), 0.62).getHexString();
    const herbColDark = isKingProtea
      ? '#3f5222'
      : isLaceVeilMushroom
      ? '#' + new THREE.Color(colTrunk).multiplyScalar(0.68).getHexString()
      : '#' + new THREE.Color(herbColTop).multiplyScalar(0.64).getHexString();

    const isAgaveBloomMast =
      el.canopyElement === 'conical_floral_spike' &&
      el.synthesizedBasalFoliage === 'spiny_succulent_claws';
    const isGiantArum = el.canopyElement === 'giant_arum_spathe_spadix';
    const isJellyUrn = el.canopyElement === 'perforated_blossom_urn';
    const isVenusJawTrap = el.canopyElement === 'toothed_venus_jaw_trap';

    // Ruptured basal cup-like fungal Volva anchored cleanly on the forest floor for Phallus veil mushrooms (or rugged obsidian foot for volcanic cap)
    if (isLaceVeilMushroom) {
      const hasVolvaVeil = /lace|veil|velo|encaje|phallus/i.test(
        `${el.name || ''} ${el.scientificName || ''} ${el.description || ''}`
      );
      if (hasVolvaVeil) {
        const volvaR = Math.max(0.18, R * 1.55);
        const volvaH = Math.max(0.24, H * 0.13);
        const volvaProf = [
          new THREE.Vector2(0.001, -0.04),
          new THREE.Vector2(volvaR * 0.88, -0.02),
          new THREE.Vector2(volvaR * 1.08, volvaH * 0.45),
          new THREE.Vector2(volvaR * 0.94, volvaH),
          new THREE.Vector2(volvaR * 0.56, volvaH * 0.58),
        ];
        const volvaStd = recomputeWeldedSmoothNormals(ensureStandardAttributes(new THREE.LatheGeometry(volvaProf, 18)));
        colorizeGeometryGradient(volvaStd, herbColDark, '#fef3c7', rand, 0.05);
        bodyGeometries.push(volvaStd);
      } else {
        const baseR = Math.max(0.18, R * 1.35);
        const baseH = Math.max(0.16, H * 0.08);
        const baseProf = [
          new THREE.Vector2(0.001, -0.05),
          new THREE.Vector2(baseR * 1.08, -0.02),
          new THREE.Vector2(baseR * 0.78, baseH * 0.55),
          new THREE.Vector2(R * 0.42, baseH),
        ];
        const baseStd = recomputeWeldedSmoothNormals(ensureStandardAttributes(new THREE.LatheGeometry(baseProf, 18)));
        colorizeGeometryGradient(baseStd, '#09090b', herbColTop, rand, 0.04);
        bodyGeometries.push(baseStd);
      }
    }

    for (let s = 0; s < stalkCount; s++) {
      const isPrimary = s === 0;
      const rank = s / Math.max(1, stalkCount);
      const yaw = isKingProtea
        ? s === 0
          ? 0.25
          : s === 1
          ? -1.65
          : 1.45
        : s * golden + 0.25;
      const stalkH = isAgaveBloomMast
        ? H * 0.90
        : isKingProtea
        ? H * (isPrimary ? 0.74 : 0.48 - (s - 1) * 0.08)
        : isGiantArum
        ? H * 0.22
        : isVenusJawTrap
        ? H * 0.30
        : isJellyUrn
        ? H * (isPrimary ? 0.36 : 0.26)
        : isMarineStalk
        ? H * (isPrimary ? 0.48 : 0.34 - rank * 0.08)
        : H * (isPrimary ? 0.68 : 0.48 - rank * 0.12);
      const baseOffset = isKingProtea
        ? isPrimary
          ? 0
          : R * 0.42
        : isPrimary
        ? 0
        : R * (0.28 + rank * 0.32);
      const archCurve = isAgaveBloomMast
        ? H * 0.032 * (0.45 + gnarl * 0.5)
        : isKingProtea
        ? H * (isPrimary ? 0.06 : 0.36)
        : isGiantArum || isVenusJawTrap
        ? H * 0.055 * (0.4 + gnarl * 0.4)
        : H * (isPrimary ? 0.15 : 0.18) * (0.55 + gnarl * 0.65);

      const stalkPts: THREE.Vector3[] = [];
      const steps = 22;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const sWave = isKingProtea && !isPrimary
          ? Math.pow(t, 0.85) * archCurve
          : Math.sin(t * Math.PI * 1.18) * archCurve * (1.0 - t * 0.28);
        const sx = Math.cos(yaw) * (baseOffset + sWave);
        const sy = t * stalkH;
        const sz = Math.sin(yaw) * (isKingProtea && !isPrimary ? baseOffset + sWave : baseOffset) +
          (isKingProtea && !isPrimary ? 0 : Math.sin(t * Math.PI) * archCurve * 0.32);
        stalkPts.push(new THREE.Vector3(sx, Math.max(-0.04, sy), sz));
      }

      // Slender floral peduncle radius (or sturdy Agave/marine/Arum/JawTrap/Protea column when applicable)
      const sRStart = isAgaveBloomMast
        ? Math.max(0.055, Math.min(0.11, R * 0.62))
        : isGiantArum
        ? Math.max(0.14, R * 0.72)
        : isVenusJawTrap
        ? Math.max(0.09, R * 0.56)
        : isJellyUrn
        ? Math.max(0.07, R * 0.44)
        : isMarineStalk
        ? Math.max(0.095, R * 0.68)
        : isKingProtea
        ? Math.max(0.055, R * (isPrimary ? 0.36 : 0.28))
        : Math.min(0.082, R * (isPrimary ? 0.28 : 0.2));
      const sREnd = isAgaveBloomMast
        ? Math.max(0.028, sRStart * 0.42)
        : isGiantArum || isVenusJawTrap
        ? Math.max(0.075, sRStart * 0.74)
        : isJellyUrn
        ? Math.max(0.055, sRStart * 0.68)
        : isKingProtea
        ? Math.max(0.036, sRStart * 0.66)
        : Math.max(0.022, sRStart * 0.56);
      bodyGeometries.push(
        buildSmoothCurveTube(
          stalkPts,
          sRStart,
          sREnd,
          Math.max(16, Math.round(24 * densityMult)),
          radialSegs + 2,
          herbColDark,
          herbColTop,
          rand,
          8,
          0.08,
          false
        )
      );

      const sCurve = new THREE.CatmullRomCurve3(stalkPts);
      mainStemCurves.push({ curve: sCurve, rStart: sRStart, rEnd: sREnd });

      const apexNodeRadius = isAgaveBloomMast
        ? Math.max(0.24, H * 0.085 * leafScale)
        : isKingProtea
        ? H * (isPrimary ? 0.22 : 0.16) * leafScale
        : isLaceVeilMushroom
        ? H * 0.23 * leafScale
        : isGiantArum || isJellyUrn || isVenusJawTrap
        ? H * (isPrimary ? 0.35 : 0.24) * leafScale
        : isOrchidOrRaceme || isFloralBudCanopy
        ? Math.min(0.32, Math.max(0.16, H * 0.08 * leafScale))
        : H * (isPrimary ? 0.38 : 0.24) * leafScale;

      canopyAttachmentNodes.push({
        pos: sCurve.getPointAt(0.98),
        radius: apexNodeRadius,
        stemRadius: sREnd,
        dir: sCurve.getTangentAt(0.98).normalize(),
        isPrimaryApex: isPrimary,
      });

      // Spiraled leathery broad elliptic cauline leaves up each King Protea woody stem right beneath the goblet bloom!
      if (isKingProtea) {
        const stemLeafCount = isPrimary ? 12 : 9;
        for (let lf = 0; lf < stemLeafCount; lf++) {
          const frac = lf / Math.max(1, stemLeafCount - 1);
          const lt = THREE.MathUtils.lerp(0.08, 0.88, frac);
          const origin = sCurve.getPointAt(lt);
          const lYaw = yaw + lf * golden + 0.4;
          const lLen = H * (0.20 - frac * 0.03) * leafScale;
          const lGeo = buildSculptedCuppedPetal(
            lLen,
            lLen * 0.74,
            lLen * 0.10,
            -lLen * 0.04,
            '#2f6b2f',
            '#3d8c40',
            '#84cc16',
            rand
          );
          const lTilt = THREE.MathUtils.lerp(1.18, 0.72, frac);
          const lm = new THREE.Matrix4()
            .makeTranslation(origin.x, origin.y, origin.z)
            .multiply(new THREE.Matrix4().makeRotationY(lYaw))
            .multiply(new THREE.Matrix4().makeRotationX(lTilt));
          lGeo.applyMatrix4(lm);
          bodyGeometries.push(lGeo);
        }
      }

      // Blooming Agave americana candelabra panicle arms along upper half of the flower mast
      if (isAgaveBloomMast && isPrimary) {
        const armCount = 10;
        for (let a = 0; a < armCount; a++) {
          const frac = a / (armCount - 1);
          const lt = THREE.MathUtils.lerp(0.46, 0.92, frac);
          const origin = sCurve.getPointAt(lt);
          const armYaw = a * golden + 0.35;
          const armLen = H * (0.155 - frac * 0.075) * (0.9 + rand() * 0.2);
          const armLift = armLen * (0.48 + frac * 0.22);
          const dx = Math.cos(armYaw);
          const dz = Math.sin(armYaw);
          const mid = origin.clone().add(new THREE.Vector3(dx * armLen * 0.52, armLift * 0.36, dz * armLen * 0.52));
          const tip = origin.clone().add(new THREE.Vector3(dx * armLen, armLift, dz * armLen));
          const armR0 = THREE.MathUtils.lerp(sRStart * 0.55, sREnd * 0.72, frac);
          bodyGeometries.push(
            buildSmoothCurveTube(
              [origin, mid, tip],
              armR0,
              armR0 * 0.45,
              7,
              6,
              herbColDark,
              herbColTop,
              rand,
              0,
              0,
              false
            )
          );
          canopyAttachmentNodes.push({
            pos: tip,
            radius: Math.max(0.22, H * (0.105 - frac * 0.032) * leafScale),
            stemRadius: armR0 * 0.45,
            dir: tip.clone().sub(mid).normalize(),
            isPrimaryApex: false,
          });
        }
      }

      // For orchids, branch 2 delicate lateral floral pedicels off the upper arch so multiple blooms share one graceful stem
      if (isPrimary && el.canopyElement === 'spotted_orchid_labellum_corolla') {
        const lateralTs = [0.66, 0.82];
        lateralTs.forEach((lt, lIdx) => {
          const origin = sCurve.getPointAt(lt);
          const localStemR = THREE.MathUtils.lerp(sRStart, sREnd, lt);
          const side = lIdx % 2 === 0 ? 1 : -1;
          const pedLen = Math.max(localStemR * 1.75, Math.min(0.38, Math.max(0.18, H * 0.14)));
          const mid = origin
            .clone()
            .add(new THREE.Vector3(side * pedLen * 0.56, pedLen * 0.16, pedLen * 0.34));
          const tip = origin
            .clone()
            .add(new THREE.Vector3(side * pedLen * 0.96, pedLen * 0.24, pedLen * 0.62));
          bodyGeometries.push(
            buildSmoothCurveTube(
              [origin, mid, tip],
              Math.max(sREnd * 0.72, localStemR * 0.42),
              sREnd * 0.48,
              7,
              6,
              herbColDark,
              herbColTop,
              rand,
              0,
              0,
              false
            )
          );
          canopyAttachmentNodes.push({
            pos: tip,
            radius: Math.min(0.24, Math.max(0.13, H * 0.068 * leafScale)),
            stemRadius: sREnd * 0.48,
            dir: tip.clone().sub(mid).normalize(),
            isPrimaryApex: false,
          });
        });
      }
    }
  } else if (el.stemStructure === 'thorny_horn_crown' && el.canopyElement === 'thorn_spur_clusters') {
    // ─────────────────────────────────────────────────────────────────────────
    // SPINY BONY HORN CROWN WITH VIOLET TRANSLUCENT SPORE-BULB RACEMES
    // ─────────────────────────────────────────────────────────────────────────
    const caudexH = H * 0.24;
    const caudexPts = [
      new THREE.Vector3(0, -0.05, 0),
      new THREE.Vector3((rand() - 0.5) * R * 0.1, caudexH * 0.48, (rand() - 0.5) * R * 0.1),
      new THREE.Vector3(0, caudexH, 0),
    ];
    bodyGeometries.push(
      buildSmoothCurveTube(
        caudexPts,
        R * 1.45,
        R * 1.15,
        Math.max(8, Math.round(12 * densityMult)),
        radialSegs + 2,
        colTrunkDark,
        colTrunk,
        rand,
        8,
        0.16,
        false
      )
    );

    const hornCount = Math.max(10, Math.min(18, Math.round((10 + (el.spiralArms || 3) * 2) * Math.min(1.3, densityMult))));
    const golden = 2.39996323;
    const spineIvory = '#' + new THREE.Color(colTrunk).lerp(new THREE.Color('#fff7ed'), 0.45).getHexString();

    for (let hIdx = 0; hIdx < hornCount; hIdx++) {
      const u = hIdx / Math.max(1, hornCount - 1);
      const yaw = hIdx * golden + (rand() - 0.5) * 0.18;
      const dx = Math.cos(yaw);
      const dz = Math.sin(yaw);

      // Sweeping curved bony horns fanning cleanly outward before hooking upward
      const hornH = H * (0.95 - u * 0.34) * (0.92 + rand() * 0.16);
      const spreadMid = H * (0.24 + u * 0.30);
      const spreadTip = spreadMid * (1.18 + u * 0.14);
      const baseR = R * (0.35 + u * 0.48);
      const baseY = caudexH * (0.94 - u * 0.26);

      const hPts = [
        new THREE.Vector3(dx * baseR, baseY, dz * baseR),
        new THREE.Vector3(dx * spreadMid * 0.65, baseY + (hornH - baseY) * 0.28, dz * spreadMid * 0.65),
        new THREE.Vector3(dx * spreadMid * 1.05, baseY + (hornH - baseY) * 0.66, dz * spreadMid * 1.05),
        new THREE.Vector3(dx * spreadTip, hornH, dz * spreadTip),
      ];
      const hornRStart = R * (0.46 - u * 0.16);
      const hornREnd = Math.max(0.014, hornRStart * 0.08);
      bodyGeometries.push(
        buildSmoothCurveTube(
          hPts,
          hornRStart,
          hornREnd,
          Math.max(14, Math.round(20 * densityMult)),
          Math.max(8, radialSegs),
          colTrunkDark,
          spineIvory,
          rand,
          8,
          0.16,
          true
        )
      );

      const hCurve = new THREE.CatmullRomCurve3(hPts);
      mainStemCurves.push({ curve: hCurve, rStart: hornRStart, rEnd: hornREnd });

      // Arm each curved bony horn with fierce sharp thorny spines along both sides & dorsal ridge
      const spinePairs = Math.max(7, Math.round(10 * (el.thornDensity || 1.2) * Math.min(1.25, densityMult)));
      const hornFrames = computeTwistFreeFrames(hCurve, spinePairs);
      for (let sp = 1; sp < spinePairs; sp++) {
        const st = 0.14 + (sp / spinePairs) * 0.78;
        const sPt = hCurve.getPointAt(st);
        const rLocal = THREE.MathUtils.lerp(hornRStart, hornREnd, Math.pow(st, 0.78));
        const N = hornFrames.normals[sp];
        const B = hornFrames.binormals[sp];

        for (const sSide of [-1, 1]) {
          const sAng = (sp * 0.8 + sSide * 1.25);
          const sDir = new THREE.Vector3(
            Math.cos(sAng) * N.x + Math.sin(sAng) * B.x,
            Math.cos(sAng) * N.y + Math.sin(sAng) * B.y + 0.35,
            Math.cos(sAng) * N.z + Math.sin(sAng) * B.z
          ).normalize();
          const spLen = Math.max(0.09, rLocal * 2.1 * (el.thornLength || 1.15));
          const spCone = new THREE.ConeGeometry(Math.max(0.014, rLocal * 0.28), spLen, 5);
          spCone.translate(0, spLen * 0.42, 0);
          const spStd = ensureStandardAttributes(spCone);
          spStd.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), sDir));
          spStd.translate(
            sPt.x + sDir.x * rLocal * 0.65,
            sPt.y + sDir.y * rLocal * 0.65,
            sPt.z + sDir.z * rLocal * 0.65
          );
          colorizeGeometryGradient(spStd, colTrunk, spineIvory, rand, 0.03);
          detailGeometries.push(spStd);
        }
      }

      // Violet translucent spore-bulb raceme clusters nestled between thorns at horn crooks
      const clusterStops = hIdx % 2 === 0 ? [0.28, 0.56] : [0.40, 0.70];
      for (const ct of clusterStops) {
        const cPt = hCurve.getPointAt(ct);
        const rLocal = THREE.MathUtils.lerp(hornRStart, hornREnd, Math.pow(ct, 0.78));
        const inOffset = new THREE.Vector3(-dx * rLocal * 0.85, rLocal * 0.75, -dz * rLocal * 0.85);
        const clusterOrigin = cPt.clone().add(inOffset);
        const bulbsInRaceme = 6;
        for (let b = 0; b < bulbsInRaceme; b++) {
          const bAng = b * golden + rand() * 0.4;
          const bRad = (0.055 + (1 - b / bulbsInRaceme) * 0.045) * leafScale;
          const bOff = rLocal * (0.45 + (b / bulbsInRaceme) * 0.85);
          const bulb = new THREE.IcosahedronGeometry(bRad, 2);
          bulb.scale(0.95, 1.18, 0.95);
          bulb.translate(
            clusterOrigin.x + Math.cos(bAng) * bOff,
            clusterOrigin.y + (b / bulbsInRaceme) * bRad * 1.4,
            clusterOrigin.z + Math.sin(bAng) * bOff
          );
          const bStd = recomputeWeldedSmoothNormals(ensureStandardAttributes(bulb));
          colorizeGeometryGradient(bStd, colLeafMain, b < 2 ? colAccent : colLeafTip, rand, 0.05);
          detailGeometries.push(bStd);
        }
      }
    }
  } else if (
    el.stemStructure === 'rosette_cluster' &&
    (el.canopyElement === 'caladium_heart_leaf_cluster' ||
      el.canopyElement === 'succulent_fleshy_rosettes' ||
      el.canopyElement === 'curled_horn_rosette')
  ) {
    // ─────────────────────────────────────────────────────────────────────────
    // ACAULESCENT BASAL COLLAR FOR OPEN ROSETTES / CALADIUMS / SUCCULENTS / AGAVES
    // ─────────────────────────────────────────────────────────────────────────
    const isCompactRosette =
      el.canopyElement === 'succulent_fleshy_rosettes' ||
      el.canopyElement === 'curled_horn_rosette';
    const cormH = isCompactRosette ? 0.04 : H * 0.08;
    const cormPts = [
      new THREE.Vector3(0, -0.05, 0),
      new THREE.Vector3(0, cormH * 0.5, 0),
      new THREE.Vector3(0, cormH, 0),
    ];
    bodyGeometries.push(
      buildSmoothCurveTube(
        cormPts,
        R * 1.15,
        R * 0.85,
        6,
        radialSegs,
        colTrunkDark,
        colTrunk,
        rand,
        4,
        0.08,
        false
      )
    );
    const sCurve = new THREE.CatmullRomCurve3(cormPts);
    mainStemCurves.push({ curve: sCurve, rStart: R * 1.15, rEnd: R * 0.85 });
    canopyAttachmentNodes.push({
      pos: new THREE.Vector3(0, cormH * 0.85, 0),
      radius: H * 0.54 * leafScale,
      stemRadius: R * 0.85,
      dir: new THREE.Vector3(0, 1, 0),
      isPrimaryApex: true,
    });
  } else if (el.stemStructure === 'rosette_cluster' && el.canopyElement === 'coral_clavaria_fingers') {
    // ─────────────────────────────────────────────────────────────────────────
    // FLESHY RAMARIA / CLAVARIA CORAL FUNGUS BASAL STIPE (no flat grass rosette blades!)
    // ─────────────────────────────────────────────────────────────────────────
    const stipeH = H * 0.16;
    const stipePts = [
      new THREE.Vector3(0, -0.04, 0),
      new THREE.Vector3(0, stipeH * 0.5, 0),
      new THREE.Vector3(0, stipeH, 0),
    ];
    bodyGeometries.push(
      buildSmoothCurveTube(
        stipePts,
        R * 1.45,
        R * 1.15,
        8,
        radialSegs + 2,
        colTrunkDark,
        colTrunk,
        rand,
        6,
        0.12,
        false
      )
    );
    const sCurve = new THREE.CatmullRomCurve3(stipePts);
    mainStemCurves.push({ curve: sCurve, rStart: R * 1.45, rEnd: R * 1.15 });
    canopyAttachmentNodes.push({
      pos: new THREE.Vector3(0, stipeH * 0.92, 0),
      radius: H * 0.62 * leafScale,
      stemRadius: R * 1.15,
      dir: new THREE.Vector3(0, 1, 0),
      isPrimaryApex: true,
    });
  } else if (isClawOrCrownRosette) {
    // ─────────────────────────────────────────────────────────────────────────
    // SCULPTED FLESHY CLAW / SUCCULENT / THORNY CROWN ROSETTE
    // ("Aloe Feroz Escarlata" & "Corona de Espinas")
    // ─────────────────────────────────────────────────────────────────────────
    const caudexH = H * 0.22;
    const caudexPts = [
      new THREE.Vector3(0, -0.05, 0),
      new THREE.Vector3((rand() - 0.5) * R * 0.12, caudexH * 0.45, (rand() - 0.5) * R * 0.12),
      new THREE.Vector3(0, caudexH, 0),
    ];
    bodyGeometries.push(
      buildSmoothCurveTube(
        caudexPts,
        R * 1.35,
        R * 1.05,
        Math.max(8, Math.round(12 * densityMult)),
        radialSegs + 2,
        colTrunkDark,
        colTrunk,
        rand,
        8,
        0.16,
        false
      )
    );

    const totalBlades = Math.max(
      26,
      Math.min(
        48,
        Math.round((28 + (el.spiralArms || 6) * 2) * Math.min(1.25, Math.max(0.75, densityMult)))
      )
    );
    const golden = 2.39996323;
    const bladeSteps = Math.max(10, Math.round(14 * Math.min(1.3, densityMult)));
    const effectiveThornDensity =
      el.surfaceElement === 'curved_thorns_spines'
        ? Math.max(0.65, el.thornDensity || 0.85)
        : el.thornDensity ?? 0.45;

    const cMainTest = new THREE.Color(colLeafMain);
    const cFlowTest = new THREE.Color(colFlower);
    const hslM = { h: 0, s: 0, l: 0 };
    const hslF = { h: 0, s: 0, l: 0 };
    cMainTest.getHSL(hslM);
    cFlowTest.getHSL(hslF);
    const bladeMidColor = hslF.s > hslM.s + 0.15 ? colFlower : colLeafMain;
    const bladeBaseColor =
      '#' +
      new THREE.Color(bladeMidColor)
        .multiplyScalar(0.38)
        .lerp(new THREE.Color(colTrunk), 0.25)
        .getHexString();
    const bladeTipColor = colLeafTip;
    const spineColor =
      '#' + new THREE.Color(bladeTipColor).lerp(new THREE.Color('#fff7ed'), 0.55).getHexString();

    for (let b = 0; b < totalBlades; b++) {
      const u = b / Math.max(1, totalBlades - 1);
      const yaw = b * golden + (rand() - 0.5) * 0.14;
      const radDir = new THREE.Vector3(Math.cos(yaw), 0, Math.sin(yaw));

      const bladeTopY = H * (0.96 - u * 0.28) * (0.92 + rand() * 0.14);
      const bellySpread = H * (0.14 + u * 0.36) * (0.92 + rand() * 0.14);
      const tipSpread = bellySpread * (0.42 + u * 0.26);

      const baseR = R * (0.22 + u * 0.62);
      const baseY = caudexH * (0.95 - u * 0.35);

      const bPts = [
        new THREE.Vector3(radDir.x * baseR, baseY, radDir.z * baseR),
        new THREE.Vector3(
          radDir.x * bellySpread * 0.72,
          baseY + (bladeTopY - baseY) * 0.26,
          radDir.z * bellySpread * 0.72
        ),
        new THREE.Vector3(
          radDir.x * bellySpread * 1.04,
          baseY + (bladeTopY - baseY) * 0.62,
          radDir.z * bellySpread * 1.04
        ),
        new THREE.Vector3(radDir.x * tipSpread, bladeTopY, radDir.z * tipSpread),
      ];

      const bladeHalfW = R * (0.28 + (1.0 - u * 0.35) * 0.22) * leafScale;
      const bladeThick = bladeHalfW * 0.58;

      const bladeGeos = buildSculptedFleshyClawBlade(
        bPts,
        radDir,
        bladeHalfW,
        bladeThick,
        bladeSteps,
        bladeBaseColor,
        bladeMidColor,
        bladeTipColor,
        spineColor,
        effectiveThornDensity,
        el.thornLength || 1.0,
        rand
      );
      for (const bg of bladeGeos) {
        detailGeometries.push(bg);
      }

      if (b < 5) {
        const bCurve = new THREE.CatmullRomCurve3(bPts);
        mainStemCurves.push({ curve: bCurve, rStart: bladeHalfW * 0.65, rEnd: bladeHalfW * 0.15 });
        canopyAttachmentNodes.push({
          pos: bPts[bPts.length - 1].clone(),
          radius: H * 0.17 * leafScale,
          stemRadius: bladeHalfW * 0.2,
          dir: bCurve.getTangentAt(1.0).normalize(),
          isPrimaryApex: b === 0,
        });
      }
    }
    if (mainStemCurves.length === 0) {
      mainStemCurves.push({ curve: new THREE.CatmullRomCurve3(caudexPts), rStart: R * 1.2, rEnd: R * 0.9 });
    }
    if (canopyAttachmentNodes.length === 0) {
      canopyAttachmentNodes.push({
        pos: new THREE.Vector3(0, caudexH * 1.05, 0),
        radius: H * 0.24 * leafScale,
        stemRadius: R * 0.8,
        dir: new THREE.Vector3(0, 1, 0),
        isPrimaryApex: true,
      });
    }
  } else if (isMultiStalkColony) {
    // ─────────────────────────────────────────────────────────────────────────
    // MULTI-STALK UMBRELLA / BIOLUMINESCENT MUSHROOM / SPORE DOME COLONY
    // ─────────────────────────────────────────────────────────────────────────
    const isKniphofiaTorch = el.canopyElement === 'conical_floral_spike';
    const isMycenaCluster = el.canopyElement === 'custom_fungi_cap';
    const primaryStalkCount = isMycenaCluster
      ? Math.max(2, Math.min(6, Math.round(el.stemCount || 2)))
      : Math.max(
          4,
          Math.min(12, Math.round(el.stemCount || el.spiralArms || 7))
        );
    const babyStalkCount = isKniphofiaTorch
      ? 0
      : isMycenaCluster
      ? 2
      : Math.max(3, Math.round(primaryStalkCount * 0.5));
    const totalStalks = primaryStalkCount + babyStalkCount;
    const golden = 2.39996323;

    if (!isKniphofiaTorch) {
      const basalMound = buildSculptedCloudCushionCore(
        R * (isMycenaCluster ? 1.45 : 2.2),
        R * (isMycenaCluster ? 0.36 : 0.75),
        R * (isMycenaCluster ? 1.45 : 2.2),
        colTrunkDark,
        colTrunk,
        colLeafDark,
        densityMult,
        rand
      );
      bodyGeometries.push(basalMound);
    }

    for (let s = 0; s < totalStalks; s++) {
      const isBaby = s >= primaryStalkCount;
      const rank = isBaby
        ? (s - primaryStalkCount) / Math.max(1, babyStalkCount)
        : s / Math.max(1, primaryStalkCount);
      const yaw = isMycenaCluster
        ? s === 0
          ? -0.45
          : s === 1
          ? 2.25
          : s * 2.1 + 0.65
        : s * golden + (rand() - 0.5) * 0.22;

      const stalkH = isBaby
        ? H * (isMycenaCluster ? 0.30 - rank * 0.08 : 0.18 + (1 - rank) * 0.15) * (0.9 + rand() * 0.2)
        : isKniphofiaTorch
        ? H * (0.98 - rank * 0.28) * (0.94 + rand() * 0.10)
        : isMycenaCluster
        ? H * (s === 0 ? 0.96 : 0.72 - rank * 0.12)
        : H * (1.02 - rank * 0.46) * (0.92 + rand() * 0.14);

      const baseDist = isBaby
        ? R * (isMycenaCluster ? 0.55 + rank * 0.35 : 0.95 + rank * 1.05)
        : s === 0
        ? R * 0.08
        : R * (isMycenaCluster ? 0.32 + rank * 0.35 : 0.28 + rank * 0.85);
      const topSpread = isBaby
        ? baseDist + H * (isMycenaCluster ? 0.22 + rank * 0.06 : 0.06 + rand() * 0.06)
        : isMycenaCluster
        ? baseDist + H * (s === 0 ? 0.14 : 0.32 + rank * 0.10)
        : s === 0
        ? H * 0.05
        : baseDist + H * (0.14 + rank * 0.22);

      const stalkRStart = isBaby
        ? R * (0.18 + (1 - rank) * 0.08)
        : R * (0.34 - rank * 0.11);
      const stalkREnd = stalkRStart * 0.52;

      const sWave = (rand() - 0.5) * H * 0.08 * (0.5 + gnarl);
      const perpX = -Math.sin(yaw);
      const perpZ = Math.cos(yaw);

      const sPts = [
        new THREE.Vector3(Math.cos(yaw) * baseDist * 0.6, -0.04, Math.sin(yaw) * baseDist * 0.6),
        new THREE.Vector3(
          Math.cos(yaw) * (baseDist + (topSpread - baseDist) * 0.35) + perpX * sWave,
          stalkH * 0.36,
          Math.sin(yaw) * (baseDist + (topSpread - baseDist) * 0.35) + perpZ * sWave
        ),
        new THREE.Vector3(
          Math.cos(yaw) * (baseDist + (topSpread - baseDist) * 0.78) - perpX * sWave * 0.6,
          stalkH * 0.72,
          Math.sin(yaw) * (baseDist + (topSpread - baseDist) * 0.78) - perpZ * sWave * 0.6
        ),
        new THREE.Vector3(
          Math.cos(yaw) * topSpread,
          stalkH,
          Math.sin(yaw) * topSpread
        ),
      ];

      const stalkInstColor = resolveInstanceColors(
        p,
        s,
        totalStalks,
        colTrunk,
        colLeafMain,
        colLeafTip,
        colFlower,
        colAccent,
        rand
      );

      bodyGeometries.push(
        buildSmoothCurveTube(
          sPts,
          stalkRStart,
          stalkREnd,
          Math.max(10, Math.round(16 * densityMult)),
          Math.max(6, radialSegs),
          colTrunkDark,
          p.multiColorEnabled ? stalkInstColor.stalkTip : colTrunk,
          rand,
          6,
          0.1,
          false
        )
      );

      const sCurve = new THREE.CatmullRomCurve3(sPts);
      mainStemCurves.push({ curve: sCurve, rStart: stalkRStart, rEnd: stalkREnd });

      const capRadiusScale = isBaby
        ? H * (0.12 + (1 - rank) * 0.06) * leafScale
        : isKniphofiaTorch
        ? H * (0.21 - rank * 0.03) * leafScale
        : H * (0.28 - rank * 0.09) * leafScale;

      canopyAttachmentNodes.push({
        pos: sCurve.getPointAt(1.0),
        radius: capRadiusScale,
        stemRadius: stalkREnd,
        dir: sCurve.getTangentAt(1.0).normalize(),
        isPrimaryApex: s === 0,
        instanceColor: stalkInstColor,
      });
    }

    const basalTufts = isKniphofiaTorch ? 0 : 8;
    for (let bt = 0; bt < basalTufts; bt++) {
      const bAng = (bt / basalTufts) * Math.PI * 2 + rand() * 0.3;
      const bDist = R * (0.8 + rand() * 1.1);
      const leaf = buildCustomContouredLeaf(
        R * (0.95 + rand() * 0.55),
        0.48,
        3,
        0.38,
        colTrunkDark,
        colLeafMain,
        rand
      );
      const m = new THREE.Matrix4()
        .makeTranslation(Math.cos(bAng) * bDist, R * 0.18, Math.sin(bAng) * bDist)
        .multiply(new THREE.Matrix4().makeRotationY(bAng))
        .multiply(new THREE.Matrix4().makeRotationX(0.75 + rand() * 0.35));
      leaf.applyMatrix4(m);
      detailGeometries.push(leaf);
    }
  } else if (el.stemStructure === 'spiral_volute_vine') {
    const armCount = Math.max(2, Math.min(4, Math.round(el.spiralArms || 2)));
    const turns = THREE.MathUtils.clamp(el.spiralTurns || 1.45, 0.85, 2.2);
    const tubeSegs = Math.max(28, Math.round(46 * densityMult));

    for (let a = 0; a < armCount; a++) {
      const isPrimary = a === 0;
      const side = a % 2 === 0 ? -1 : 1;
      const yawOffset = a < 2 ? 0 : ((a - 1) / armCount) * Math.PI * 0.75;
      const armH = H * (isPrimary ? 1.0 : a === 1 ? 0.84 : 0.62 + rand() * 0.18);
      const armRStart = R * (isPrimary ? 1.12 : a === 1 ? 0.88 : 0.55);
      const armREnd = isFloralBudCanopy ? armRStart * 0.28 : armRStart * 0.08;

      const pts: THREE.Vector3[] = [];
      const totalSteps = 36;
      const spiralCenterX = side * H * (isPrimary ? 0.21 : 0.26);
      const spiralCenterY = armH * (isPrimary ? 0.72 : 0.65);
      const maxSpiralR = H * (isPrimary ? 0.33 : 0.25);

      for (let i = 0; i <= totalSteps; i++) {
        const t = i / totalSteps;
        const st = THREE.MathUtils.clamp(t / 0.42, 0, 1);
        const sCurveX =
          Math.sin(st * Math.PI * 1.05) * H * 0.13 * (isPrimary ? 1 : 0.7) +
          side * Math.pow(st, 1.65) * H * 0.12;
        const sCurveY = st * (spiralCenterY - maxSpiralR * 0.55);
        const sCurveZ = Math.sin(st * Math.PI) * R * 0.48 * side;

        const ct = THREE.MathUtils.clamp((t - 0.30) / 0.70, 0, 1);
        const theta = ct * turns * Math.PI * 2;
        const curR = maxSpiralR * Math.pow(1.0 - ct * 0.84, 0.92);
        const startAng = isPrimary ? -Math.PI * 0.42 : -Math.PI * 0.62;
        const ang = startAng + side * theta;

        const spX = spiralCenterX + Math.cos(ang) * curR;
        const spY = spiralCenterY + Math.sin(ang) * curR;
        const spZ =
          Math.sin(ct * Math.PI * 2) * R * 0.35 +
          Math.sin(yawOffset) * curR * 0.35;

        const blend = THREE.MathUtils.smoothstep(t, 0.24, 0.46);
        const x = THREE.MathUtils.lerp(sCurveX, spX, blend);
        const y = THREE.MathUtils.lerp(Math.max(-0.04, sCurveY), spY, blend);
        const z = THREE.MathUtils.lerp(sCurveZ, spZ, blend);
        pts.push(new THREE.Vector3(x, Math.max(-0.04, y), z));
      }

      const stemGeo = buildSmoothCurveTube(
        pts,
        armRStart,
        armREnd,
        tubeSegs,
        radialSegs + 2,
        colTrunkDark,
        colTrunk,
        rand,
        8,
        0.16,
        !isFloralBudCanopy
      );
      bodyGeometries.push(stemGeo);

      const curve = new THREE.CatmullRomCurve3(pts);
      mainStemCurves.push({ curve, rStart: armRStart, rEnd: armREnd });

      if (isFloralBudCanopy) {
        canopyAttachmentNodes.push({
          pos: curve.getPointAt(1.0),
          radius: H * (isPrimary ? 0.34 : 0.24) * leafScale,
          stemRadius: armREnd,
          dir: curve.getTangentAt(1.0).normalize(),
          isPrimaryApex: isPrimary,
        });
      } else {
        for (let k = 2; k <= 12; k++) {
          const kt = k / 13;
          canopyAttachmentNodes.push({
            pos: curve.getPointAt(kt),
            radius: THREE.MathUtils.lerp(armRStart, armREnd, kt) * 2.2,
            stemRadius: THREE.MathUtils.lerp(armRStart, armREnd, kt),
            dir: curve.getTangentAt(kt).normalize(),
          });
        }
      }
    }
  } else if (
    el.stemStructure === 'gnarled_bonsai' ||
    el.stemStructure === 'serpentine_mossy_deadwood'
  ) {
    if (isMossyDeadwoodTrunk || el.stemStructure === 'serpentine_mossy_deadwood') {
      // ───────────────────────────────────────────────────────────────────────
      // SERPENTINE DOUBLE-S WEATHERED DEADWOOD TRUNK WITH SHORT WOODY STUBS
      // Matches `download_85c90a64.png` ("Tronco Retorcido con Musgo"):
      // Sweeps right near base -> strongly left at mid-height -> right/upward to forked apex,
      // with deep twisted wood grain fibers and broken woody stubs ("muñones apicales").
      // ───────────────────────────────────────────────────────────────────────
      const trunkSteps = 34;
      const trunkPts: THREE.Vector3[] = [];
      const sAmp = 0.78 + gnarl * 0.42;

      for (let i = 0; i <= trunkSteps; i++) {
        const t = i / trunkSteps;
        const env = Math.pow(Math.sin(t * Math.PI * 0.92), 0.72);
        // Double-S serpentine wave: +X at t~0.22, -X at t~0.56, +X at t~0.92
        const sCurveX =
          (Math.sin(t * Math.PI * 2.35 + 0.15) * 0.22 -
            Math.sin(t * Math.PI * 1.15) * 0.08 +
            Math.pow(t, 2.2) * 0.16) *
          H *
          sAmp *
          (0.35 + 0.65 * env);
        const sy = t * H * 0.95;
        const sz = Math.sin(t * Math.PI * 1.85) * H * 0.07 * sAmp;
        trunkPts.push(new THREE.Vector3(sCurveX, Math.max(-0.04, sy), sz));
      }

      const trunkRStart = R * 1.38;
      const trunkREnd = R * 0.14;
      const trunkGeo = buildSmoothCurveTube(
        trunkPts,
        trunkRStart,
        trunkREnd,
        Math.max(26, Math.round(38 * densityMult)),
        radialSegs + 4,
        colTrunkDark,
        colTrunk,
        rand,
        12,
        0.24,
        true
      );
      bodyGeometries.push(trunkGeo);

      const trunkCurve = new THREE.CatmullRomCurve3(trunkPts);
      mainStemCurves.push({ curve: trunkCurve, rStart: trunkRStart, rEnd: trunkREnd });

      // Helical deadwood grain ribs fused into the trunk contour so wood fibers twist along the S-curve
      const grainFrames = computeTwistFreeFrames(trunkCurve, trunkSteps);
      const grainRibs = 4;
      for (let g = 0; g < grainRibs; g++) {
        const gPts: THREE.Vector3[] = [];
        const phase = (g / grainRibs) * Math.PI * 2;
        for (let i = 0; i <= trunkSteps; i++) {
          const t = i / trunkSteps;
          const pt = trunkCurve.getPointAt(t);
          const N = grainFrames.normals[i];
          const B = grainFrames.binormals[i];
          const rHere = THREE.MathUtils.lerp(trunkRStart, trunkREnd, Math.pow(t, 0.78));
          const ang = phase + t * Math.PI * 3.1;
          const offsetR = rHere * 0.56;
          gPts.push(
            new THREE.Vector3(
              pt.x + offsetR * (Math.cos(ang) * N.x + Math.sin(ang) * B.x),
              Math.max(-0.03, pt.y + offsetR * (Math.cos(ang) * N.y + Math.sin(ang) * B.y)),
              pt.z + offsetR * (Math.cos(ang) * N.z + Math.sin(ang) * B.z)
            )
          );
        }
        bodyGeometries.push(
          buildSmoothCurveTube(
            gPts,
            trunkRStart * 0.36,
            trunkREnd * 0.34,
            Math.max(18, Math.round(28 * densityMult)),
            6,
            colTrunkDark,
            colTrunk,
            rand,
            4,
            0.16,
            false
          )
        );
      }

      // 5 Weathered Woody Branch Stubs ("Muñones Leñosos Secos") at the bends & forked apex
      const stubConfigs = [
        // 1. Lower-mid inner right snag
        { bt: 0.39, dx: 0.08, dy: 0.14, dz: -0.05, rMult: 0.46, tipMult: 0.22 },
        // 2. Prominent vertical/upward broken limb on the outer left bend (matches left fork in download_85c90a64.png)
        { bt: 0.67, dx: -0.07, dy: 0.23, dz: 0.03, rMult: 0.58, tipMult: 0.24 },
        // 3. Sweeping upper-right woody fork (matches right branch in download_85c90a64.png)
        { bt: 0.76, dx: 0.22, dy: 0.15, dz: 0.02, rMult: 0.54, tipMult: 0.20 },
        // 4. Short gnarled knot on upper-left ridge
        { bt: 0.87, dx: -0.07, dy: 0.06, dz: 0.02, rMult: 0.42, tipMult: 0.28 },
        // 5. Secondary cleft snag at top apex
        { bt: 0.94, dx: -0.04, dy: 0.08, dz: -0.03, rMult: 0.52, tipMult: 0.32 },
      ];

      for (const sc of stubConfigs) {
        const origin = trunkCurve.getPointAt(sc.bt);
        const rHere = THREE.MathUtils.lerp(trunkRStart, trunkREnd, Math.pow(sc.bt, 0.78));
        const sPts = [
          origin.clone(),
          new THREE.Vector3(
            origin.x + H * sc.dx * 0.48,
            origin.y + H * sc.dy * 0.45,
            origin.z + H * sc.dz * 0.48
          ),
          new THREE.Vector3(
            origin.x + H * sc.dx * 0.82,
            origin.y + H * sc.dy * 0.78,
            origin.z + H * sc.dz * 0.82
          ),
          new THREE.Vector3(
            origin.x + H * sc.dx,
            origin.y + H * sc.dy,
            origin.z + H * sc.dz
          ),
        ];
        const stubRStart = rHere * sc.rMult;
        const stubREnd = stubRStart * sc.tipMult;
        bodyGeometries.push(
          buildSmoothCurveTube(
            sPts,
            stubRStart,
            stubREnd,
            Math.max(8, Math.round(12 * densityMult)),
            radialSegs,
            colTrunkDark,
            colTrunk,
            rand,
            8,
            0.22,
            false
          )
        );
        const sCurve = new THREE.CatmullRomCurve3(sPts);
        mainStemCurves.push({ curve: sCurve, rStart: stubRStart, rEnd: stubREnd });
        if (!isMossyDeadwoodTrunk) {
          canopyAttachmentNodes.push({
            pos: sCurve.getPointAt(1.0),
            radius: H * 0.22 * leafScale,
            stemRadius: stubREnd,
            dir: sCurve.getTangentAt(1.0).normalize(),
          });
        }
      }
      if (!isMossyDeadwoodTrunk) {
        canopyAttachmentNodes.push({
          pos: trunkCurve.getPointAt(1.0),
          radius: H * 0.32 * leafScale,
          stemRadius: trunkREnd,
          dir: trunkCurve.getTangentAt(1.0).normalize(),
          isPrimaryApex: true,
        });
      }
    } else {
      const trunkSteps = 26;
      const trunkPts: THREE.Vector3[] = [];
      const topHeightFrac = isFloralBudCanopy ? 0.68 : 0.82;

      for (let i = 0; i <= trunkSteps; i++) {
        const t = i / trunkSteps;
        const baseLock = Math.pow(t, 0.78);
        const sx =
          baseLock *
          (Math.sin(t * Math.PI * 1.35) * H * 0.24 * (0.65 + gnarl * 0.65) -
            Math.pow(t, 2.0) * H * 0.08);
        const sy = t * H * topHeightFrac;
        const sz = baseLock * Math.sin(t * Math.PI * 1.15) * H * 0.09 * gnarl;
        trunkPts.push(new THREE.Vector3(sx, Math.max(-0.04, sy), sz));
      }

      const trunkRStart = R * 1.45;
      const trunkREnd = R * (isFloralBudCanopy ? 0.38 : 0.24);
      const trunkGeo = buildSmoothCurveTube(
        trunkPts,
        trunkRStart,
        trunkREnd,
        Math.max(20, Math.round(30 * densityMult)),
        radialSegs + 2,
        colTrunkDark,
        colTrunk,
        rand,
        8,
        0.18,
        false
      );
      bodyGeometries.push(trunkGeo);

      const trunkCurve = new THREE.CatmullRomCurve3(trunkPts);
      mainStemCurves.push({ curve: trunkCurve, rStart: trunkRStart, rEnd: trunkREnd });

      const topApex = trunkCurve.getPointAt(1.0);
      const topTangent = trunkCurve.getTangentAt(1.0).normalize();
      canopyAttachmentNodes.push({
        pos: topApex.clone(),
        radius: H * (isFloralBudCanopy ? 0.42 : 0.36) * leafScale,
        stemRadius: trunkREnd,
        dir: topTangent,
        isPrimaryApex: true,
      });

      const branchTiers = isFloralBudCanopy
        ? Math.min(2, Math.max(0, (el.spiralArms || 2) - 1))
        : Math.max(5, Math.min(10, Math.round(el.padLayers || 7)));
      const spreadMult = THREE.MathUtils.clamp(el.branchSpread ?? 1.0, 0.5, 1.5);

      for (let b = 0; b < branchTiers; b++) {
        const bt = isFloralBudCanopy
          ? 0.38 + b * 0.24
          : 0.32 + (b / Math.max(1, branchTiers - 1)) * 0.56;
        const origin = trunkCurve.getPointAt(bt);
        const rHere = THREE.MathUtils.lerp(trunkRStart, trunkREnd, bt);
        const bYaw = b * 2.35 + (b % 2 === 0 ? 0.2 : -0.2);
        const bLen =
          H *
          (isFloralBudCanopy ? 0.26 : (0.48 - bt * 0.15) * spreadMult) *
          (0.85 + rand() * 0.22);

        const bPts = [
          origin.clone(),
          new THREE.Vector3(
            origin.x + Math.cos(bYaw) * bLen * 0.45,
            origin.y + bLen * (isFloralBudCanopy ? 0.25 : 0.14),
            origin.z + Math.sin(bYaw) * bLen * 0.45
          ),
          new THREE.Vector3(
            origin.x + Math.cos(bYaw + 0.18) * bLen * 0.78,
            origin.y + bLen * (isFloralBudCanopy ? 0.45 : 0.11),
            origin.z + Math.sin(bYaw + 0.18) * bLen * 0.78
          ),
          new THREE.Vector3(
            origin.x + Math.cos(bYaw + 0.28) * bLen,
            origin.y + bLen * (isFloralBudCanopy ? 0.68 : 0.16),
            origin.z + Math.sin(bYaw + 0.28) * bLen
          ),
        ];

        const brRStart = rHere * 0.62;
        const brREnd = brRStart * (isFloralBudCanopy ? 0.36 : 0.24);
        bodyGeometries.push(
          buildSmoothCurveTube(
            bPts,
            brRStart,
            brREnd,
            Math.max(8, Math.round(14 * densityMult)),
            radialSegs,
            colTrunkDark,
            colTrunk,
            rand,
            6,
            0.14,
            false
          )
        );

        const brCurve = new THREE.CatmullRomCurve3(bPts);
        mainStemCurves.push({ curve: brCurve, rStart: brRStart, rEnd: brREnd });

        canopyAttachmentNodes.push({
          pos: brCurve.getPointAt(1.0),
          radius: (isFloralBudCanopy ? H * 0.24 : bLen * 0.56) * leafScale,
          stemRadius: brREnd,
          dir: brCurve.getTangentAt(1.0).normalize(),
        });

        if (el.canopyElement === 'cloud_bonsai_pads') {
          canopyAttachmentNodes.push({
            pos: brCurve.getPointAt(0.62),
            radius: bLen * 0.42 * leafScale,
            stemRadius: THREE.MathUtils.lerp(brRStart, brREnd, 0.62),
            dir: new THREE.Vector3(0, 1, 0),
          });
        }
      }
    }
  } else if (el.stemStructure === 'strangler_root_cage') {
    // ───────────────────────────────────────────────────────────────────────
    // 10. JAULA DE RAÍCES ESTRANGULADORAS (BANYAN / FICUS)
    // Interwoven lattice of aerial strangler roots fusing into an upper crown
    // ───────────────────────────────────────────────────────────────────────
    const cageStrands = Math.max(6, Math.min(12, (el.spiralArms || 6) + 2));
    const cageH = H * 0.64;
    const crownCenter = new THREE.Vector3(0, cageH, 0);

    for (let s = 0; s < cageStrands; s++) {
      const baseAng = (s / cageStrands) * Math.PI * 2;
      const twistDir = s % 2 === 0 ? 1 : -1;
      const pts: THREE.Vector3[] = [];
      const steps = 22;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const ang = baseAng + twistDir * t * Math.PI * 1.15 + Math.sin(t * Math.PI * 2) * 0.25;
        const rad =
          R *
          (2.4 * (1 - t * 0.62) + Math.sin(t * Math.PI) * 0.85) *
          (0.85 + 0.25 * Math.sin(s * 1.7 + t * 4));
        pts.push(
          new THREE.Vector3(
            Math.cos(ang) * rad,
            Math.max(-0.04, t * cageH),
            Math.sin(ang) * rad
          )
        );
      }
      const sRStart = R * 0.48;
      const sREnd = R * 0.34;
      bodyGeometries.push(
        buildSmoothCurveTube(
          pts,
          sRStart,
          sREnd,
          Math.max(16, Math.round(24 * densityMult)),
          radialSegs,
          colTrunkDark,
          colTrunk,
          rand,
          6,
          0.16,
          false
        )
      );
      const sCurve = new THREE.CatmullRomCurve3(pts);
      mainStemCurves.push({ curve: sCurve, rStart: sRStart, rEnd: sREnd });
    }

    // Horizontal anastomosing root bridges welding adjacent strands
    const bridgeCount = Math.max(5, Math.round(8 * densityMult));
    for (let br = 0; br < bridgeCount; br++) {
      const cA = mainStemCurves[br % mainStemCurves.length];
      const cB = mainStemCurves[(br + 1) % mainStemCurves.length];
      const tA = 0.22 + ((br * 0.19) % 0.62);
      const tB = THREE.MathUtils.clamp(tA + (rand() - 0.5) * 0.14, 0.18, 0.88);
      const pA = cA.curve.getPointAt(tA);
      const pB = cB.curve.getPointAt(tB);
      const mid = pA.clone().lerp(pB, 0.5);
      mid.y -= H * 0.03;
      bodyGeometries.push(
        buildSmoothCurveTube(
          [pA, mid, pB],
          R * 0.24,
          R * 0.22,
          8,
          6,
          colTrunkDark,
          colTrunk,
          rand,
          4,
          0.1,
          false
        )
      );
    }

    // Upper spreading boughs emerging from the fused root collar
    const boughCount = Math.max(4, Math.min(8, el.padLayers || 6));
    const spreadMult = THREE.MathUtils.clamp(el.branchSpread ?? 1.05, 0.5, 1.5);
    for (let b = 0; b < boughCount; b++) {
      const yaw = (b / boughCount) * Math.PI * 2 + (rand() - 0.5) * 0.2;
      const bLen = H * (0.34 + (b % 2) * 0.1) * spreadMult;
      const bPts = [
        crownCenter.clone(),
        new THREE.Vector3(
          Math.cos(yaw) * bLen * 0.52,
          cageH + H * 0.18,
          Math.sin(yaw) * bLen * 0.52
        ),
        new THREE.Vector3(
          Math.cos(yaw + 0.16) * bLen,
          cageH + H * (0.28 + (b % 2) * 0.07),
          Math.sin(yaw + 0.16) * bLen
        ),
      ];
      const bR0 = R * 0.46;
      const bR1 = R * 0.18;
      bodyGeometries.push(
        buildSmoothCurveTube(
          bPts,
          bR0,
          bR1,
          12,
          radialSegs,
          colTrunkDark,
          colTrunk,
          rand,
          6,
          0.14,
          false
        )
      );
      const bCurve = new THREE.CatmullRomCurve3(bPts);
      mainStemCurves.push({ curve: bCurve, rStart: bR0, rEnd: bR1 });
      canopyAttachmentNodes.push({
        pos: bCurve.getPointAt(1.0),
        radius: H * 0.28 * leafScale,
        stemRadius: bR1,
        dir: bCurve.getTangentAt(1.0).normalize(),
        isPrimaryApex: b === 0,
      });
    }
  } else if (el.stemStructure === 'baobab_pachycaul_bottle') {
    // ───────────────────────────────────────────────────────────────────────
    // 11. TRONCO PAQUICAULE / BAOBAB BOTELLA
    // Massive swollen water-storing bottle trunk with compact root-like crown arms
    // ───────────────────────────────────────────────────────────────────────
    const isSteppedChaliceTrunk =
      el.canopyElement === 'procedural_lathe_head' ||
      el.synthesizedHeadTopology === 'revolved_lathe_chalice';
    const bottleR = isSteppedChaliceTrunk ? Math.min(R * 1.18, H * 0.135) : Math.min(R, H * 0.13);
    const bottleH = isSteppedChaliceTrunk ? H * 0.72 : H * 0.68;
    const bottleColTop =
      '#' +
      new THREE.Color(colTrunk)
        .lerp(new THREE.Color('#ffffff'), isSteppedChaliceTrunk ? 0.56 : 0.44)
        .getHexString();
    const bottleColBot =
      '#' +
      new THREE.Color(colTrunkDark)
        .lerp(new THREE.Color('#ffffff'), isSteppedChaliceTrunk ? 0.44 : 0.30)
        .getHexString();
    const lathePts: THREE.Vector2[] = [];
    const profileSteps = 32;
    for (let i = 0; i <= profileSteps; i++) {
      const t = i / profileSteps;
      const belly = isSteppedChaliceTrunk
        ? Math.sin(Math.pow(t, 0.45) * Math.PI) * 1.25 * Math.pow(1 - t, 0.72)
        : Math.sin(Math.pow(t, 0.65) * Math.PI) * 1.05;
      const baseFlare = Math.pow(1 - t, 3.0) * 0.42;
      const neckTaper = isSteppedChaliceTrunk
        ? THREE.MathUtils.lerp(1.0, 0.44, Math.pow(t, 1.15))
        : THREE.MathUtils.lerp(1.0, 0.48, Math.pow(t, 1.7));
      const rad = bottleR * (1.16 + belly + baseFlare) * neckTaper;
      lathePts.push(new THREE.Vector2(Math.max(0.04, rad), -0.04 + t * bottleH));
    }
    const bottleGeo = new THREE.LatheGeometry(
      lathePts,
      Math.max(36, Math.round(48 * densityMult))
    );
    const bPos = bottleGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < bPos.count; i++) {
      const vx = bPos.getX(i);
      const vy = bPos.getY(i);
      const vz = bPos.getZ(i);
      const ang = Math.atan2(vz, vx);
      const u = THREE.MathUtils.clamp(vy / bottleH, 0, 1);
      const flute =
        1 +
        Math.sin(ang * 10 + u * 1.4) * 0.028 * (1 - u * 0.35) +
        Math.cos(ang * 4) * 0.024;
      bPos.setXYZ(i, vx * flute, vy, vz * flute);
    }
    bottleGeo.computeVertexNormals();
    colorizeGeometryByHeight(bottleGeo, bottleColBot, bottleColTop, -0.04, bottleH);
    bodyGeometries.push(bottleGeo);

    const spineCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.04, 0),
      new THREE.Vector3(0, bottleH * 0.5, 0),
      new THREE.Vector3(0, bottleH, 0),
    ]);
    mainStemCurves.push({ curve: spineCurve, rStart: bottleR * 1.75, rEnd: bottleR * 0.85 });

    const armCount = isSteppedChaliceTrunk ? 3 : Math.max(5, Math.min(9, el.padLayers || 6));
    const spreadMult = THREE.MathUtils.clamp(el.branchSpread ?? 0.95, 0.5, 1.4);
    const armTipCol = isSteppedChaliceTrunk
      ? '#' + new THREE.Color(bottleColTop).lerp(new THREE.Color('#ebe5d9'), 0.62).getHexString()
      : bottleColTop;
    for (let a = 0; a < armCount; a++) {
      const yaw = isSteppedChaliceTrunk
        ? a === 0
          ? 0.25
          : a === 1
          ? 2.65
          : -1.15
        : (a / armCount) * Math.PI * 2 + (rand() - 0.5) * 0.25;
      const startY = isSteppedChaliceTrunk
        ? bottleH * (a === 0 ? 0.94 : a === 1 ? 0.62 : 0.42)
        : bottleH * 0.94;
      const armLen = isSteppedChaliceTrunk
        ? H * (a === 0 ? 0.05 : a === 1 ? 0.14 : 0.15) * spreadMult
        : H * (0.26 + (a % 2) * 0.08) * spreadMult;
      const startR = isSteppedChaliceTrunk ? bottleR * (a === 0 ? 0.45 : 0.85) : bottleR * 0.65;
      const endY = isSteppedChaliceTrunk
        ? startY + H * (a === 0 ? 0.14 : a === 1 ? 0.11 : 0.09)
        : bottleH + H * 0.26;
      const aPts = [
        new THREE.Vector3(Math.cos(yaw) * startR * 0.35, startY, Math.sin(yaw) * startR * 0.35),
        new THREE.Vector3(
          Math.cos(yaw) * (startR * 0.7 + armLen * 0.55),
          (startY + endY) * 0.5 + H * 0.02,
          Math.sin(yaw) * (startR * 0.7 + armLen * 0.55)
        ),
        new THREE.Vector3(
          Math.cos(yaw + 0.08) * (startR * 0.7 + armLen),
          endY,
          Math.sin(yaw + 0.08) * (startR * 0.7 + armLen)
        ),
      ];
      const aR0 = isSteppedChaliceTrunk ? bottleR * (a === 0 ? 0.52 : 0.42) : bottleR * 0.58;
      const aR1 = isSteppedChaliceTrunk ? bottleR * (a === 0 ? 0.30 : 0.24) : bottleR * 0.16;
      bodyGeometries.push(
        buildSmoothCurveTube(
          aPts,
          aR0,
          aR1,
          10,
          radialSegs,
          bottleColBot,
          armTipCol,
          rand,
          8,
          isSteppedChaliceTrunk ? 0.08 : 0.18,
          false
        )
      );
      const aCurve = new THREE.CatmullRomCurve3(aPts);
      mainStemCurves.push({ curve: aCurve, rStart: aR0, rEnd: aR1 });
      canopyAttachmentNodes.push({
        pos: aCurve.getPointAt(1.0),
        radius: (isSteppedChaliceTrunk ? H * (a === 0 ? 0.24 : 0.19) : H * 0.26) * leafScale,
        stemRadius: aR1,
        dir: aCurve.getTangentAt(1.0).normalize(),
        isPrimaryApex: a === 0,
      });
    }
  } else if (el.stemStructure === 'mangrove_stilt_arch') {
    // ───────────────────────────────────────────────────────────────────────
    // 12. RAÍCES ZANCO ARQUEADAS (MANGLAR / PANDANUS)
    // Elevated trunk perched on dramatic parabolic stilt root arches
    // ───────────────────────────────────────────────────────────────────────
    const stiltH = H * 0.42;
    const forkH = H * 0.68;
    const trunkPts = [
      new THREE.Vector3(0, stiltH * 0.55, 0),
      new THREE.Vector3(Math.sin(0.5) * H * 0.05 * gnarl, (stiltH + forkH) * 0.5, 0),
      new THREE.Vector3(0, forkH, 0),
    ];
    const trunkR0 = R * 1.15;
    const trunkR1 = R * 0.65;
    bodyGeometries.push(
      buildSmoothCurveTube(
        trunkPts,
        trunkR0,
        trunkR1,
        14,
        radialSegs + 2,
        colTrunkDark,
        colTrunk,
        rand,
        6,
        0.14,
        false
      )
    );
    const trunkCurve = new THREE.CatmullRomCurve3(trunkPts);
    mainStemCurves.push({ curve: trunkCurve, rStart: trunkR0, rEnd: trunkR1 });

    // Parabolic stilt root arches radiating from the elevated stem down into the substrate
    const stiltCount = Math.max(7, Math.min(14, (el.spiralArms || 6) * 2));
    for (let s = 0; s < stiltCount; s++) {
      const tier = s % 2;
      const attachY = stiltH * (0.65 + tier * 0.32);
      const yaw = (s / stiltCount) * Math.PI * 2 + tier * 0.22;
      const spanR = H * (0.28 + tier * 0.14) * (0.88 + rand() * 0.24);
      const sPts = [
        new THREE.Vector3(0, attachY, 0),
        new THREE.Vector3(
          Math.cos(yaw) * spanR * 0.58,
          attachY * 0.86,
          Math.sin(yaw) * spanR * 0.58
        ),
        new THREE.Vector3(
          Math.cos(yaw) * spanR * 0.92,
          attachY * 0.38,
          Math.sin(yaw) * spanR * 0.92
        ),
        new THREE.Vector3(Math.cos(yaw) * spanR, -0.05, Math.sin(yaw) * spanR),
      ];
      const sr0 = R * (0.36 + tier * 0.08);
      const sr1 = R * 0.22;
      bodyGeometries.push(
        buildSmoothCurveTube(
          sPts,
          sr0,
          sr1,
          12,
          radialSegs - 1,
          colTrunkDark,
          colTrunk,
          rand,
          4,
          0.1,
          false
        )
      );
      mainStemCurves.push({
        curve: new THREE.CatmullRomCurve3(sPts),
        rStart: sr0,
        rEnd: sr1,
      });
    }

    // Upper crown branches
    const bCount = Math.max(4, Math.min(7, el.padLayers || 5));
    for (let b = 0; b < bCount; b++) {
      const yaw = (b / bCount) * Math.PI * 2;
      const bSpan = H * 0.32 * THREE.MathUtils.clamp(el.branchSpread ?? 0.95, 0.5, 1.4);
      const bPts = [
        new THREE.Vector3(0, forkH, 0),
        new THREE.Vector3(Math.cos(yaw) * bSpan * 0.55, forkH + H * 0.18, Math.sin(yaw) * bSpan * 0.55),
        new THREE.Vector3(Math.cos(yaw) * bSpan, forkH + H * 0.28, Math.sin(yaw) * bSpan),
      ];
      const br0 = trunkR1 * 0.65;
      const br1 = br0 * 0.34;
      bodyGeometries.push(
        buildSmoothCurveTube(bPts, br0, br1, 10, radialSegs, colTrunkDark, colTrunk, rand, 4, 0.1, false)
      );
      const bCurve = new THREE.CatmullRomCurve3(bPts);
      mainStemCurves.push({ curve: bCurve, rStart: br0, rEnd: br1 });
      canopyAttachmentNodes.push({
        pos: bCurve.getPointAt(1.0),
        radius: H * 0.26 * leafScale,
        stemRadius: br1,
        dir: bCurve.getTangentAt(1.0).normalize(),
        isPrimaryApex: b === 0,
      });
    }
  } else if (el.stemStructure === 'dichotomous_dragon_tree') {
    // ───────────────────────────────────────────────────────────────────────
    // 13. BIFURCACIÓN DICOTÓMICA (DRAGO / DRACAENA / SOCOTRA)
    // Symmetrical Y-forking umbrella architecture crowned by dense terminal rosettes
    // ───────────────────────────────────────────────────────────────────────
    const stemH = H * 0.46;
    const trunkPts = [
      new THREE.Vector3(0, -0.04, 0),
      new THREE.Vector3(0, stemH * 0.5, 0),
      new THREE.Vector3(0, stemH, 0),
    ];
    const tR0 = R * 1.42;
    const tR1 = R * 0.92;
    bodyGeometries.push(
      buildSmoothCurveTube(
        trunkPts,
        tR0,
        tR1,
        14,
        radialSegs + 2,
        colTrunkDark,
        colTrunk,
        rand,
        8,
        0.12,
        false
      )
    );
    mainStemCurves.push({
      curve: new THREE.CatmullRomCurve3(trunkPts),
      rStart: tR0,
      rEnd: tR1,
    });

    const primaryForks = Math.max(2, Math.min(5, el.spiralArms || 4));
    const spreadMult = THREE.MathUtils.clamp(el.branchSpread ?? 1.0, 0.5, 1.45);
    const hasThirdTier = (el.padLayers || 4) >= 5;
    const tier1Len = H * (hasThirdTier ? 0.20 : 0.24) * spreadMult;
    const tier2Len = H * (hasThirdTier ? 0.16 : 0.22) * spreadMult;
    const tier3Len = H * 0.13 * spreadMult;

    for (let f1 = 0; f1 < primaryForks; f1++) {
      const yaw1 = (f1 / primaryForks) * Math.PI * 2 + (primaryForks === 2 ? 0.4 : 0);
      const p1End = new THREE.Vector3(
        Math.cos(yaw1) * tier1Len,
        stemH + H * (hasThirdTier ? 0.18 : 0.22),
        Math.sin(yaw1) * tier1Len
      );
      const p1Mid = new THREE.Vector3(
        Math.cos(yaw1) * tier1Len * 0.48,
        stemH + H * 0.09,
        Math.sin(yaw1) * tier1Len * 0.48
      );
      const r1Start = tR1 * 0.65;
      const r1End = r1Start * 0.74;
      bodyGeometries.push(
        buildSmoothCurveTube(
          [new THREE.Vector3(0, stemH, 0), p1Mid, p1End],
          r1Start,
          r1End,
          8,
          radialSegs,
          colTrunkDark,
          colTrunk,
          rand,
          4,
          0.08,
          false
        )
      );
      mainStemCurves.push({
        curve: new THREE.CatmullRomCurve3([new THREE.Vector3(0, stemH, 0), p1Mid, p1End]),
        rStart: r1Start,
        rEnd: r1End,
      });

      // Dichotomous Y-split into 2 secondary branches
      for (const side of [-1, 1]) {
        const yaw2 = yaw1 + side * 0.54;
        const p2End = new THREE.Vector3(
          p1End.x + Math.cos(yaw2) * tier2Len,
          p1End.y + H * (hasThirdTier ? 0.14 : 0.20 + (f1 % 2) * 0.05),
          p1End.z + Math.sin(yaw2) * tier2Len
        );
        const p2Mid = p1End.clone().lerp(p2End, 0.5);
        p2Mid.y -= H * 0.018;
        const r2Start = r1End * 0.76;
        const r2End = r2Start * 0.68;
        bodyGeometries.push(
          buildSmoothCurveTube(
            [p1End.clone(), p2Mid, p2End],
            r2Start,
            r2End,
            8,
            radialSegs - 1,
            colTrunkDark,
            colTrunk,
            rand,
            0,
            0,
            false
          )
        );
        const c2 = new THREE.CatmullRomCurve3([p1End.clone(), p2Mid, p2End]);
        mainStemCurves.push({ curve: c2, rStart: r2Start, rEnd: r2End });

        if (hasThirdTier) {
          for (const side3 of [-1, 1]) {
            const yaw3 = yaw2 + side3 * 0.44;
            const p3End = new THREE.Vector3(
              p2End.x + Math.cos(yaw3) * tier3Len,
              p2End.y + H * (0.12 + (side3 > 0 ? 0.02 : -0.01)),
              p2End.z + Math.sin(yaw3) * tier3Len
            );
            const p3Mid = p2End.clone().lerp(p3End, 0.5);
            const r3Start = r2End * 0.78;
            const r3End = r3Start * 0.68;
            bodyGeometries.push(
              buildSmoothCurveTube(
                [p2End.clone(), p3Mid, p3End],
                r3Start,
                r3End,
                6,
                Math.max(5, radialSegs - 2),
                colTrunkDark,
                colTrunk,
                rand,
                0,
                0,
                false
              )
            );
            canopyAttachmentNodes.push({
              pos: p3End.clone(),
              radius: H * 0.20 * leafScale,
              stemRadius: r3End,
              dir: new THREE.Vector3(Math.cos(yaw3) * 0.26, 0.96, Math.sin(yaw3) * 0.26).normalize(),
              isPrimaryApex: f1 === 0 && side === 1 && side3 === 1,
            });
          }
        } else {
          canopyAttachmentNodes.push({
            pos: p2End.clone(),
            radius: H * 0.24 * leafScale,
            stemRadius: r2End,
            dir: new THREE.Vector3(Math.cos(yaw2) * 0.22, 0.96, Math.sin(yaw2) * 0.22).normalize(),
            isPrimaryApex: f1 === 0 && side === 1,
          });
        }
      }
    }
  } else if (el.stemStructure === 'braided_helix_trunks') {
    // ───────────────────────────────────────────────────────────────────────
    // 14. TRONCOS TRENZADOS EN DOBLE / TRIPLE HÉLICE (FICUS / PACHIRA)
    // Tightly braided helical trunks opening into a symmetrical high crown
    // ───────────────────────────────────────────────────────────────────────
    const strandCount = Math.max(3, Math.min(5, el.spiralArms || 3));
    const braidH = H * 0.74;
    const braidR = R * 0.85;
    const turns = 1.8 + gnarl * 1.1;

    for (let s = 0; s < strandCount; s++) {
      const phase = (s / strandCount) * Math.PI * 2;
      const pts: THREE.Vector3[] = [];
      const steps = 28;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const ang = phase + t * Math.PI * 2 * turns;
        const env = Math.sin(t * Math.PI * 0.85);
        const rOff = braidR * (0.45 + 0.55 * env);
        pts.push(
          new THREE.Vector3(
            Math.cos(ang) * rOff,
            Math.max(-0.04, t * braidH),
            Math.sin(ang) * rOff
          )
        );
      }
      // Flare outward at top of the braid cleanly so multiple lotus/magnolia crowns don't collide
      const topYaw = phase + turns * Math.PI * 2;
      const flareDist = H * 0.34 * THREE.MathUtils.clamp(el.branchSpread ?? 0.95, 0.5, 1.4);
      pts.push(
        new THREE.Vector3(
          Math.cos(topYaw) * flareDist,
          braidH + H * 0.16,
          Math.sin(topYaw) * flareDist
        )
      );

      const sR0 = R * 0.58;
      const sR1 = R * 0.22;
      bodyGeometries.push(
        buildSmoothCurveTube(
          pts,
          sR0,
          sR1,
          Math.max(20, Math.round(28 * densityMult)),
          radialSegs,
          colTrunkDark,
          colTrunk,
          rand,
          4,
          0.12,
          false
        )
      );
      const sCurve = new THREE.CatmullRomCurve3(pts);
      mainStemCurves.push({ curve: sCurve, rStart: sR0, rEnd: sR1 });
      canopyAttachmentNodes.push({
        pos: sCurve.getPointAt(1.0),
        radius: H * 0.20 * leafScale,
        stemRadius: sR1,
        dir: sCurve.getTangentAt(1.0).normalize(),
        isPrimaryApex: s === 0,
      });
    }
  } else if (el.stemStructure === 'segmented_bamboo_equisetum') {
    // ───────────────────────────────────────────────────────────────────────
    // 15. CAÑAS SEGMENTADAS CON NUDOS (BAMBÚ / EQUISETUM)
    // Clump of gracefully arching segmented culms with prominent nodal rings
    // ───────────────────────────────────────────────────────────────────────
    const culmCount = Math.max(3, Math.min(9, el.spiralArms || 5));
    const spreadMult = THREE.MathUtils.clamp(el.branchSpread ?? 0.85, 0.4, 1.4);

    for (let c = 0; c < culmCount; c++) {
      const yaw = (c / culmCount) * Math.PI * 2 + (rand() - 0.5) * 0.2;
      const culmH = H * (c === 0 ? 0.96 : 0.72 + (c % 3) * 0.1);
      const baseDist = c === 0 ? 0 : R * (0.85 + (c % 2) * 0.45);
      const archSpan = culmH * (0.14 + (c === 0 ? 0.05 : 0.16)) * spreadMult;
      const culmSteps = 24;
      const culmPts: THREE.Vector3[] = [];

      for (let i = 0; i <= culmSteps; i++) {
        const t = i / culmSteps;
        const arch = Math.pow(t, 1.75) * archSpan;
        culmPts.push(
          new THREE.Vector3(
            Math.cos(yaw) * (baseDist + arch),
            Math.max(-0.04, t * culmH),
            Math.sin(yaw) * (baseDist + arch)
          )
        );
      }

      const cR0 = R * (c === 0 ? 0.46 : 0.36);
      const cR1 = cR0 * 0.32;
      bodyGeometries.push(
        buildSmoothCurveTube(
          culmPts,
          cR0,
          cR1,
          Math.max(16, Math.round(24 * densityMult)),
          radialSegs,
          colTrunkDark,
          colTrunk,
          rand,
          0,
          0,
          false
        )
      );
      const cCurve = new THREE.CatmullRomCurve3(culmPts);
      mainStemCurves.push({ curve: cCurve, rStart: cR0, rEnd: cR1 });

      // Nodal rings + whorled nodal side twigs
      const nodeCount = 7;
      for (let n = 1; n <= nodeCount; n++) {
        const nt = n / (nodeCount + 0.5);
        const nPos = cCurve.getPointAt(nt);
        const nTan = cCurve.getTangentAt(nt).normalize();
        const rHere = THREE.MathUtils.lerp(cR0, cR1, Math.pow(nt, 0.78));

        const ringGeo = new THREE.TorusGeometry(rHere * 1.12, rHere * 0.22, 6, 12);
        ringGeo.rotateX(Math.PI * 0.5);
        const qAlign = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), nTan);
        const mRing = new THREE.Matrix4().makeRotationFromQuaternion(qAlign);
        mRing.setPosition(nPos.x, nPos.y, nPos.z);
        ringGeo.applyMatrix4(mRing);
        colorizeGeometryByHeight(ringGeo, colTrunkDark, colAccent, -0.05, rHere * 0.25);
        bodyGeometries.push(ringGeo);

        if (n >= 4) {
          canopyAttachmentNodes.push({
            pos: nPos.clone(),
            radius: H * 0.16 * leafScale,
            stemRadius: rHere,
            dir: new THREE.Vector3(Math.cos(yaw + n * 1.9) * 0.65, 0.75, Math.sin(yaw + n * 1.9) * 0.65).normalize(),
          });
        }
      }

      canopyAttachmentNodes.push({
        pos: cCurve.getPointAt(1.0),
        radius: H * 0.22 * leafScale,
        stemRadius: cR1,
        dir: cCurve.getTangentAt(1.0).normalize(),
        isPrimaryApex: c === 0,
      });
    }
  } else if (el.stemStructure === 'hollow_ancient_snag') {
    // ───────────────────────────────────────────────────────────────────────
    // 16. TRONCO ANCESTRAL HUECO / TOCÓN PARTIDO
    // Split hollow cathedral trunk shell formed by fused buttress ribs and jagged snags
    // ───────────────────────────────────────────────────────────────────────
    const ribCount = 7;
    const snagH = H * 0.76;
    for (let r = 0; r < ribCount; r++) {
      // Leave a natural hollow cathedral opening on the front (+Z)
      const ang = ((r + 0.6) / (ribCount + 0.8)) * Math.PI * 1.72 + 0.45;
      const ribH = snagH * (0.72 + (r % 3) * 0.14);
      const pts: THREE.Vector3[] = [];
      const steps = 18;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const flare = Math.pow(1 - t, 2.2) * R * 1.35;
        const twist = t * 0.35 * gnarl;
        const rad = R * (1.05 - t * 0.25) + flare;
        pts.push(
          new THREE.Vector3(
            Math.cos(ang + twist) * rad,
            Math.max(-0.04, t * ribH),
            Math.sin(ang + twist) * rad
          )
        );
      }
      const rR0 = R * 0.56;
      const rR1 = R * 0.18;
      bodyGeometries.push(
        buildSmoothCurveTube(
          pts,
          rR0,
          rR1,
          14,
          radialSegs,
          colTrunkDark,
          colTrunk,
          rand,
          8,
          0.22,
          false
        )
      );
      const rCurve = new THREE.CatmullRomCurve3(pts);
      mainStemCurves.push({ curve: rCurve, rStart: rR0, rEnd: rR1 });

      if (r % 2 === 0) {
        const limbOrigin = rCurve.getPointAt(0.75);
        const limbLen = H * (0.22 + (r % 3) * 0.06);
        const lPts = [
          limbOrigin.clone(),
          new THREE.Vector3(
            limbOrigin.x + Math.cos(ang) * limbLen * 0.55,
            limbOrigin.y + limbLen * 0.35,
            limbOrigin.z + Math.sin(ang) * limbLen * 0.55
          ),
          new THREE.Vector3(
            limbOrigin.x + Math.cos(ang + 0.2) * limbLen,
            limbOrigin.y + limbLen * 0.55,
            limbOrigin.z + Math.sin(ang + 0.2) * limbLen
          ),
        ];
        bodyGeometries.push(
          buildSmoothCurveTube(
            lPts,
            rR0 * 0.52,
            rR1 * 0.45,
            8,
            radialSegs - 1,
            colTrunkDark,
            colTrunk,
            rand,
            6,
            0.18,
            false
          )
        );
        const lCurve = new THREE.CatmullRomCurve3(lPts);
        mainStemCurves.push({ curve: lCurve, rStart: rR0 * 0.52, rEnd: rR1 * 0.45 });
        canopyAttachmentNodes.push({
          pos: lCurve.getPointAt(1.0),
          radius: H * 0.25 * leafScale,
          stemRadius: rR1 * 0.45,
          dir: lCurve.getTangentAt(1.0).normalize(),
          isPrimaryApex: r === 0,
        });
      }
    }
  } else if (el.stemStructure === 'creeping_rhizome_runners') {
    // ───────────────────────────────────────────────────────────────────────
    // 17. RIZOMA RASTRERO CON ESTOLONES Y BROTES VERTICALES
    // Thick horizontal creeping rhizome runners sending up vertical shoots
    // ───────────────────────────────────────────────────────────────────────
    const runnerCount = Math.max(3, Math.min(6, el.spiralArms || 4));
    const spanR = H * 0.48 * THREE.MathUtils.clamp(el.branchSpread ?? 1.0, 0.5, 1.45);

    for (let r = 0; r < runnerCount; r++) {
      const yaw = (r / runnerCount) * Math.PI * 2 + 0.2;
      const rPts: THREE.Vector3[] = [];
      const steps = 16;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const wig = Math.sin(t * Math.PI * 2.5 + r) * 0.22;
        const dist = t * spanR;
        const archY = Math.sin(t * Math.PI * 3) * R * 0.42 + R * 0.25;
        rPts.push(
          new THREE.Vector3(
            Math.cos(yaw + wig) * dist,
            Math.max(-0.02, archY),
            Math.sin(yaw + wig) * dist
          )
        );
      }
      const r0 = R * 0.72;
      const r1 = R * 0.34;
      bodyGeometries.push(
        buildSmoothCurveTube(
          rPts,
          r0,
          r1,
          14,
          radialSegs,
          colTrunkDark,
          colTrunk,
          rand,
          6,
          0.16,
          false
        )
      );
      const rCurve = new THREE.CatmullRomCurve3(rPts);
      mainStemCurves.push({ curve: rCurve, rStart: r0, rEnd: r1 });

      // Vertical ascending shoots rising from nodes along each creeping rhizome
      const shootNodes = [0.22, 0.58, 0.92];
      shootNodes.forEach((st, sIdx) => {
        if (r > 0 && sIdx === 0) return;
        const origin = rCurve.getPointAt(st);
        const shootH = H * (0.72 - st * 0.24) * (0.88 + rand() * 0.2);
        const sPts = [
          origin.clone(),
          new THREE.Vector3(
            origin.x + Math.cos(yaw) * shootH * 0.08,
            origin.y + shootH * 0.52,
            origin.z + Math.sin(yaw) * shootH * 0.08
          ),
          new THREE.Vector3(
            origin.x + Math.cos(yaw + 0.2) * shootH * 0.14,
            origin.y + shootH,
            origin.z + Math.sin(yaw + 0.2) * shootH * 0.14
          ),
        ];
        const sr0 = THREE.MathUtils.lerp(r0, r1, st) * 0.72;
        const sr1 = sr0 * 0.38;
        bodyGeometries.push(
          buildSmoothCurveTube(sPts, sr0, sr1, 10, radialSegs - 1, colTrunkDark, colTrunk, rand, 4, 0.1, false)
        );
        const sCurve = new THREE.CatmullRomCurve3(sPts);
        mainStemCurves.push({ curve: sCurve, rStart: sr0, rEnd: sr1 });
        canopyAttachmentNodes.push({
          pos: sCurve.getPointAt(1.0),
          radius: H * (sIdx === 0 ? 0.32 : 0.24) * leafScale,
          stemRadius: sr1,
          dir: sCurve.getTangentAt(1.0).normalize(),
          isPrimaryApex: r === 0 && sIdx === 0,
        });
      });
    }
  } else if (el.stemStructure === 'scifi_tendril_cradle') {
    // ───────────────────────────────────────────────────────────────────────
    // 18. CÁLIZ DE TENTÁCULOS / SOPORTE DE GLOBOS SCI-FI
    // Alien pedestal trunk splitting into curving biomechanical cradle ribs
    // that cup a central plasma globe and hold satellite orbs at each rib tip
    // ───────────────────────────────────────────────────────────────────────
    const pedH = H * 0.44;
    const leanX = H * 0.05 * gnarl;
    const pedPts = [
      new THREE.Vector3(0, -0.04, 0),
      new THREE.Vector3(leanX, pedH * 0.5, -leanX * 0.4),
      new THREE.Vector3(0, pedH, 0),
    ];
    const pR0 = R * 1.42;
    const pR1 = R * 0.86;
    bodyGeometries.push(
      buildSmoothCurveTube(
        pedPts,
        pR0,
        pR1,
        14,
        radialSegs + 2,
        colTrunkDark,
        colTrunk,
        rand,
        8,
        0.18,
        false
      )
    );
    mainStemCurves.push({
      curve: new THREE.CatmullRomCurve3(pedPts),
      rStart: pR0,
      rEnd: pR1,
    });

    // Central suspended plasma core nested INSIDE the open chalice
    canopyAttachmentNodes.push({
      pos: new THREE.Vector3(0, pedH + H * 0.20, 0),
      radius: H * 0.145 * leafScale,
      stemRadius: pR1 * 0.55,
      dir: new THREE.Vector3(0, 1, 0),
      isPrimaryApex: true,
    });

    const cradleCount = Math.max(5, Math.min(10, el.spiralArms || 6));
    const spreadMult = THREE.MathUtils.clamp(el.branchSpread ?? 1.0, 0.5, 1.45);
    const cupR = H * 0.36 * spreadMult;
    const cupH = H * 0.42;

    for (let c = 0; c < cradleCount; c++) {
      const yaw = (c / cradleCount) * Math.PI * 2;
      const pts: THREE.Vector3[] = [];
      const steps = 18;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        // Open outward chalice silhouette: bow smoothly outward toward a flared rim (never pinching ribs together at apex)
        const bow = Math.sin(t * Math.PI * 0.64) * cupR * (0.95 + t * 0.14);
        const twist = yaw + t * 0.34 * gnarl;
        pts.push(
          new THREE.Vector3(
            Math.cos(twist) * bow,
            pedH + Math.pow(t, 0.90) * cupH,
            Math.sin(twist) * bow
          )
        );
      }
      const cR0 = pR1 * 0.52;
      const cR1 = cR0 * 0.24;
      bodyGeometries.push(
        buildSmoothCurveTube(
          pts,
          cR0,
          cR1,
          14,
          radialSegs,
          colTrunkDark,
          colAccent,
          rand,
          6,
          0.14,
          false
        )
      );
      const cCurve = new THREE.CatmullRomCurve3(pts);
      mainStemCurves.push({ curve: cCurve, rStart: cR0, rEnd: cR1 });
      canopyAttachmentNodes.push({
        pos: cCurve.getPointAt(1.0),
        radius: H * 0.068 * leafScale,
        stemRadius: cR1,
        dir: cCurve.getTangentAt(1.0).normalize(),
      });
    }
  } else if (el.stemStructure === 'scaled_armored_caudex') {
    // ───────────────────────────────────────────────────────────────────────
    // 19. ESTÍPITE / CAUDEX ESCAMOSO ACORAZADO
    // Stately sweeping armored caudex with overlapping diamond plate scales
    // ───────────────────────────────────────────────────────────────────────
    const lean = H * 0.24 * THREE.MathUtils.clamp(el.trunkBentS ?? 0.45, 0, 1);
    const pts = [
      new THREE.Vector3(0, -0.04, 0),
      new THREE.Vector3(lean * 0.45, H * 0.35, lean * 0.18),
      new THREE.Vector3(lean * 0.85, H * 0.72, -lean * 0.12),
      new THREE.Vector3(lean * 0.68, H * 0.98, 0),
    ];
    const cR0 = R * 1.15;
    const cR1 = R * 0.42;
    bodyGeometries.push(
      buildSmoothCurveTube(pts, cR0, cR1, 18, radialSegs, colTrunkDark, colTrunk, rand, 6, 0.14, false)
    );
    const curve = new THREE.CatmullRomCurve3(pts);
    mainStemCurves.push({ curve, rStart: cR0, rEnd: cR1 });
    // Dense tightly shingled overlapping diamond armor plates along caudex
    const rings = Math.max(12, Math.round(18 * Math.min(1.25, densityMult)));
    const frames = computeTwistFreeFrames(curve, rings);
    for (let i = 1; i < rings; i++) {
      const t = i / rings;
      const pt = curve.getPointAt(t);
      const T = frames.tangents[i];
      const N = frames.normals[i];
      const B = frames.binormals[i];
      const rHere = THREE.MathUtils.lerp(cR0, cR1, Math.pow(t, 0.75));
      for (let s = 0; s < 8; s++) {
        const ang = (s / 8) * Math.PI * 2 + (i % 2) * (Math.PI / 8);
        const out = new THREE.Vector3(
          Math.cos(ang) * N.x + Math.sin(ang) * B.x,
          Math.cos(ang) * N.y + Math.sin(ang) * B.y,
          Math.cos(ang) * N.z + Math.sin(ang) * B.z
        ).normalize();
        const dirS = out.clone().multiplyScalar(0.38).addScaledVector(T, 0.92).normalize();
        const scaleLeaf = buildCustomContouredLeaf(Math.max(0.08, rHere * 0.95), 0.88, 1, 0.25, colTrunkDark, colLeafMain, rand);
        const m = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dirS));
        m.setPosition(pt.x + out.x * rHere * 0.84, pt.y + out.y * rHere * 0.84, pt.z + out.z * rHere * 0.84);
        scaleLeaf.applyMatrix4(m);
        bodyGeometries.push(scaleLeaf);

        // Embedded lateral bisexual cones nestled in the leaf-base armor (Cycadeoidea dacotica)
        if (el.id === 'el_cycadeoidea_barrel' && i >= 3 && i <= rings - 2 && i % 2 === 1 && s % 3 === 0) {
          const coneR = Math.max(0.055, rHere * 0.22);
          const cone = new THREE.SphereGeometry(coneR, 7, 5);
          cone.scale(0.95, 1.35, 0.95);
          const qCone = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), out);
          cone.applyQuaternion(qCone);
          cone.translate(pt.x + out.x * rHere * 0.96, pt.y + out.y * rHere * 0.96, pt.z + out.z * rHere * 0.96);
          const cStd = ensureStandardAttributes(cone);
          colorizeGeometryGradient(cStd, colFlower, colAccent, rand, 0.04);
          detailGeometries.push(cStd);
        }
      }
    }
    canopyAttachmentNodes.push({
      pos: curve.getPointAt(1.0),
      radius: H * 0.34 * leafScale,
      stemRadius: cR1,
      dir: new THREE.Vector3(0, 1, 0),
      isPrimaryApex: true,
    });
  } else if (el.stemStructure === 'segmented_siphon_tubes') {
    // ───────────────────────────────────────────────────────────────────────
    // 20. SIFONES / CHIMENEAS TUBULARES SEGMENTADAS
    // Curved ringed tubular siphons with fluted collar rims
    // ───────────────────────────────────────────────────────────────────────
    const siphonCount = Math.max(2, Math.min(5, el.stemCount ?? el.spiralArms ?? 3));
    for (let s = 0; s < siphonCount; s++) {
      const yaw = (s / siphonCount) * Math.PI * 2 + 0.55;
      const isMain = s === 0;
      const sH = H * (isMain ? 0.90 : 0.58 + (s % 2) * 0.16);
      const off = isMain ? R * 0.45 : R * 1.85;
      const bow = H * 0.22 * (el.trunkBentS ?? 0.45);
      const pts = [
        new THREE.Vector3(Math.cos(yaw) * off * 0.45, -0.04, Math.sin(yaw) * off * 0.45),
        new THREE.Vector3(Math.cos(yaw) * (off + bow), sH * 0.45, Math.sin(yaw) * (off + bow)),
        new THREE.Vector3(Math.cos(yaw) * (off + bow * 0.55), sH, Math.sin(yaw) * (off + bow * 0.55)),
      ];
      const sR0 = R * (isMain ? 0.88 : 0.62);
      const sR1 = sR0 * 0.80;
      bodyGeometries.push(
        buildSmoothCurveTube(pts, sR0, sR1, 16, radialSegs, colTrunkDark, colTrunk, rand, 0, 0, false)
      );
      const sCurve = new THREE.CatmullRomCurve3(pts);
      mainStemCurves.push({ curve: sCurve, rStart: sR0, rEnd: sR1 });
      // Segmented annular rings along each siphon tube
      for (let k = 1; k <= 6; k++) {
        const pt = sCurve.getPointAt(k / 7);
        const tan = sCurve.getTangentAt(k / 7).normalize();
        const rHere = THREE.MathUtils.lerp(sR0, sR1, k / 7);
        const ring = new THREE.TorusGeometry(rHere * 1.02, rHere * 0.1, 6, 12);
        ring.rotateX(Math.PI * 0.5);
        ring.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), tan)));
        ring.translate(pt.x, pt.y, pt.z);
        const rStd = ensureStandardAttributes(ring);
        colorizeGeometryGradient(rStd, colTrunk, colAccent, rand, 0.03);
        bodyGeometries.push(rStd);
      }
      canopyAttachmentNodes.push({
        pos: sCurve.getPointAt(1.0),
        radius: H * (isMain ? 0.36 : 0.25) * leafScale,
        stemRadius: sR1,
        dir: sCurve.getTangentAt(1.0).normalize(),
        isPrimaryApex: isMain,
      });
    }
  } else if (el.stemStructure === 'swollen_ovary_calyx_stem') {
    // ───────────────────────────────────────────────────────────────────────
    // 21. TALLO CON BULBO OVÁRICO PANZUDO O PEDESTAL DE CRÁTER XENOBOTÁNICO
    // ───────────────────────────────────────────────────────────────────────
    const isCraterOrb = el.canopyElement === 'spiny_crater_dragon_orb';
    if (isCraterOrb) {
      // Solid grounded emerald-moss cactus collar nesting the globe seamlessly into the island soil (zero floating gap!)
      const colProf = [
        new THREE.Vector2(0.001, -0.10),
        new THREE.Vector2(R * 1.95, -0.06),
        new THREE.Vector2(R * 1.72, 0.06),
        new THREE.Vector2(R * 1.25, 0.16),
        new THREE.Vector2(0.001, 0.18),
      ];
      const colGeo = recomputeWeldedSmoothNormals(ensureStandardAttributes(new THREE.LatheGeometry(colProf, 24)));
      colorizeGeometryGradient(colGeo, colTrunkDark, colTrunk, rand, 0.04);
      bodyGeometries.push(colGeo);

      const pts = [new THREE.Vector3(0, -0.05, 0), new THREE.Vector3(0, 0.14, 0)];
      mainStemCurves.push({ curve: new THREE.CatmullRomCurve3(pts), rStart: R * 1.5, rEnd: R * 1.2 });
      canopyAttachmentNodes.push({
        pos: new THREE.Vector3(0, 0.12, 0),
        radius: H * 0.44 * leafScale,
        stemRadius: R * 1.2,
        dir: new THREE.Vector3(0, 0.85, 0.52).normalize(),
        isPrimaryApex: true,
      });
    } else {
      const stemH = H * 0.56;
      const pts = [
        new THREE.Vector3(0, -0.04, 0),
        new THREE.Vector3(R * 0.35, stemH * 0.45, R * 0.18),
        new THREE.Vector3(0, stemH, 0),
      ];
      const curve = new THREE.CatmullRomCurve3(pts);
      const sR0 = R * 0.52;
      const sR1 = R * 0.38;
      bodyGeometries.push(
        buildSmoothCurveTube(pts, sR0, sR1, 14, radialSegs, colTrunkDark, colTrunk, rand, 5, 0.12, false)
      );
      mainStemCurves.push({ curve, rStart: sR0, rEnd: sR1 });

      // Subtle slender calyx ovary swelling tucked near upper pedicel in botanical green
      const ovaryPos = curve.getPointAt(0.76);
      const ovR = R * 0.92;
      const ovary = new THREE.IcosahedronGeometry(ovR, 2);
      ovary.scale(0.86, 1.32, 0.86);
      ovary.translate(ovaryPos.x, ovaryPos.y, ovaryPos.z);
      const ovStd = ensureStandardAttributes(ovary);
      colorizeGeometryGradient(ovStd, colTrunkDark, colTrunk, rand, 0.04);
      bodyGeometries.push(ovStd);

      // Graceful arching lateral golden tendril whorls beneath the flower
      for (let f = 0; f < 6; f++) {
        const ang = (f / 6) * Math.PI * 2 + 0.3;
        const p0 = ovaryPos.clone();
        const pMid = new THREE.Vector3(
          ovaryPos.x + Math.cos(ang) * ovR * 1.15,
          ovaryPos.y + ovR * 0.25,
          ovaryPos.z + Math.sin(ang) * ovR * 1.15
        );
        const p1 = new THREE.Vector3(
          ovaryPos.x + Math.cos(ang + 0.35) * ovR * 1.65,
          ovaryPos.y - ovR * 0.42,
          ovaryPos.z + Math.sin(ang + 0.35) * ovR * 1.65
        );
        bodyGeometries.push(
          buildSmoothCurveTube([p0, pMid, p1], R * 0.05, R * 0.015, 7, 4, colTrunk, colFlower, rand, 0, 0, true)
        );
      }

      canopyAttachmentNodes.push({
        pos: curve.getPointAt(1.0),
        radius: H * 0.42 * leafScale,
        stemRadius: sR1,
        dir: new THREE.Vector3(0, 1, 0),
        isPrimaryApex: true,
      });
    }
  } else if (el.stemStructure === 'ebony_fluted_bonsai_arch') {
    // ───────────────────────────────────────────────────────────────────────
    // 22. ARCO BONSÁI ACANALADO DE ÉBANO (Sculptural twisted fluted S-arch trunk + tiered limbs)
    // ───────────────────────────────────────────────────────────────────────
    const spreadMult = THREE.MathUtils.clamp(el.branchSpread ?? 0.78, 0.45, 1.35);

    const archPts = [
      new THREE.Vector3(-H * 0.11 * spreadMult, -0.04, 0),
      new THREE.Vector3(-H * 0.28 * spreadMult, H * 0.24, H * 0.06 * spreadMult),
      new THREE.Vector3(-H * 0.10 * spreadMult, H * 0.52, -H * 0.05 * spreadMult),
      new THREE.Vector3(H * 0.20 * spreadMult, H * 0.72, H * 0.05 * spreadMult),
      new THREE.Vector3(H * 0.07 * spreadMult, H * 0.92, -H * 0.02),
    ];
    const mainArchCurve = new THREE.CatmullRomCurve3(archPts);
    bodyGeometries.push(
      buildSmoothCurveTube(archPts, R * 1.55, R * 0.38, 24, 12, colTrunkDark, colTrunk, rand, 8, 0.26, false)
    );
    mainStemCurves.push({ curve: mainArchCurve, rStart: R * 1.55, rEnd: R * 0.38 });

    // 5 nervios musculares helicoidales bien marcados siguiendo las normales del arco
    const fluteFrames = computeTwistFreeFrames(mainArchCurve, 20);
    const ridgeHighlight =
      '#' + new THREE.Color(colTrunk).lerp(new THREE.Color('#6b5b4e'), 0.28).getHexString();

    for (let strand = 0; strand < 5; strand++) {
      const phase = (strand / 5) * Math.PI * 2;
      const strandPts: THREE.Vector3[] = [];
      const steps = 20;
      for (let k = 0; k <= steps; k++) {
        const kt = k / steps;
        const cPos = mainArchCurve.getPointAt(kt);
        const N = fluteFrames.normals[k];
        const B = fluteFrames.binormals[k];
        const radAt = THREE.MathUtils.lerp(R * 1.38, R * 0.30, kt);
        const ang = phase + kt * Math.PI * 4.2;
        const offsetR = radAt * 0.90;
        strandPts.push(
          new THREE.Vector3(
            cPos.x + offsetR * (Math.cos(ang) * N.x + Math.sin(ang) * B.x),
            Math.max(-0.04, cPos.y + offsetR * (Math.cos(ang) * N.y + Math.sin(ang) * B.y)),
            cPos.z + offsetR * (Math.cos(ang) * N.z + Math.sin(ang) * B.z)
          )
        );
      }
      bodyGeometries.push(
        buildSmoothCurveTube(
          strandPts,
          R * 0.44,
          R * 0.12,
          20,
          6,
          colTrunkDark,
          ridgeHighlight,
          rand,
          4,
          0.16,
          false
        )
      );
    }

    // 5 dramatic curved bonsai limbs with secondary twigs & generous foliage pad nodes
    const limbSpecs = [
      { t: 0.38, dx: -0.38, dy: 0.24, dz: 0.16, rF: 0.52, padF: 0.36 },
      { t: 0.56, dx: 0.38, dy: 0.22, dz: -0.18, rF: 0.46, padF: 0.38 },
      { t: 0.72, dx: -0.28, dy: 0.22, dz: -0.22, rF: 0.40, padF: 0.35 },
      { t: 0.84, dx: 0.26, dy: 0.18, dz: 0.20, rF: 0.34, padF: 0.34 },
      { t: 0.92, dx: -0.16, dy: 0.14, dz: 0.14, rF: 0.28, padF: 0.32 },
    ];
    limbSpecs.forEach((ls) => {
      const origin = mainArchCurve.getPointAt(ls.t);
      const dxScaled = ls.dx * H * spreadMult;
      const dzScaled = ls.dz * H * spreadMult;
      const mid = origin.clone().add(new THREE.Vector3(dxScaled * 0.52, ls.dy * H * 0.32, dzScaled * 0.52));
      const end = origin.clone().add(new THREE.Vector3(dxScaled, ls.dy * H, dzScaled));
      const lCurve = new THREE.CatmullRomCurve3([origin, mid, end]);
      bodyGeometries.push(
        buildSmoothCurveTube([origin, mid, end], R * ls.rF, R * 0.15, 14, 8, colTrunkDark, colTrunk, rand, 5, 0.18, false)
      );
      mainStemCurves.push({ curve: lCurve, rStart: R * ls.rF, rEnd: R * 0.15 });
      canopyAttachmentNodes.push({
        pos: end,
        radius: H * ls.padF * leafScale,
        stemRadius: R * 0.15,
        dir: new THREE.Vector3(ls.dx * 0.3, 0.95, ls.dz * 0.3).normalize(),
      });
    });
    canopyAttachmentNodes.push({
      pos: mainArchCurve.getPointAt(1.0),
      radius: H * 0.44 * leafScale,
      stemRadius: R * 0.36,
      dir: new THREE.Vector3(0, 1, 0),
      isPrimaryApex: true,
    });
  } else if (el.stemStructure === 'caudex_rosette_branch_tree') {
    // ───────────────────────────────────────────────────────────────────────
    // 23. ÁRBOL CAUDEX SUCULENTO CON BRAZOS DE ROSETAS (Adenium / Aeonium arboreum)
    // ───────────────────────────────────────────────────────────────────────
    const isSlenderAloidendron = (el.cupDepth ?? 0.5) <= 0.44;
    const trunkH = isSlenderAloidendron ? H * 0.56 : H * 0.76;
    const tPts = [
      new THREE.Vector3(0, -0.05, 0),
      new THREE.Vector3(R * 0.28, trunkH * 0.34, -R * 0.14),
      new THREE.Vector3(-R * 0.20, trunkH * 0.68, R * 0.14),
      new THREE.Vector3(0, trunkH, 0),
    ];
    const tCurve = new THREE.CatmullRomCurve3(tPts);
    const trunkRBot = isSlenderAloidendron ? R * 1.45 : R * 2.15;
    const trunkRTop = isSlenderAloidendron ? R * 0.68 : R * 0.36;
    bodyGeometries.push(
      buildSmoothCurveTube(tPts, trunkRBot, trunkRTop, 22, 12, colTrunkDark, colTrunk, rand, 4, 0.14, false)
    );
    mainStemCurves.push({ curve: tCurve, rStart: trunkRBot, rEnd: trunkRTop });

    const armCount = Math.max(4, Math.min(9, el.stemCount || 6));
    for (let i = 0; i < armCount; i++) {
      const u = i / Math.max(1, armCount - 1);
      const ang = i * 2.399963 + 0.35; // espiral áurea alrededor del caudex
      const tPos = isSlenderAloidendron
        ? THREE.MathUtils.lerp(0.62, 0.96, u)
        : THREE.MathUtils.lerp(0.36, 0.82, u);
      const start = tCurve.getPointAt(tPos);
      const armLen = isSlenderAloidendron
        ? H * THREE.MathUtils.lerp(0.34, 0.24, u)
        : H * THREE.MathUtils.lerp(0.35, 0.20, u);
      const mid = start.clone().add(
        new THREE.Vector3(
          Math.cos(ang) * armLen * (isSlenderAloidendron ? 0.52 : 0.66),
          armLen * (isSlenderAloidendron ? 0.58 : 0.26),
          Math.sin(ang) * armLen * (isSlenderAloidendron ? 0.52 : 0.66)
        )
      );
      const end = start.clone().add(
        new THREE.Vector3(
          Math.cos(ang) * armLen * (isSlenderAloidendron ? 0.92 : 1.18),
          armLen * (isSlenderAloidendron ? 1.05 : 0.68),
          Math.sin(ang) * armLen * (isSlenderAloidendron ? 0.92 : 1.18)
        )
      );
      const aCurve = new THREE.CatmullRomCurve3([start, mid, end]);
      const rStartArm = R * THREE.MathUtils.lerp(isSlenderAloidendron ? 0.58 : 0.52, 0.30, u);
      const rEndArm = R * THREE.MathUtils.lerp(isSlenderAloidendron ? 0.34 : 0.22, 0.14, u);
      bodyGeometries.push(
        buildSmoothCurveTube([start, mid, end], rStartArm, rEndArm, 12, 8, colTrunkDark, colTrunk, rand, 3, 0.08, false)
      );
      mainStemCurves.push({ curve: aCurve, rStart: rStartArm, rEnd: rEndArm });
      canopyAttachmentNodes.push({
        pos: aCurve.getPointAt(isSlenderAloidendron ? 0.96 : 0.96),
        radius: H * THREE.MathUtils.lerp(isSlenderAloidendron ? 0.22 : 0.18, isSlenderAloidendron ? 0.18 : 0.14, u) * leafScale,
        stemRadius: rEndArm,
        dir: isSlenderAloidendron
          ? new THREE.Vector3(Math.cos(ang) * 0.28, 0.96, Math.sin(ang) * 0.28).normalize()
          : new THREE.Vector3(Math.cos(ang) * 0.42, 0.90, Math.sin(ang) * 0.42).normalize(),
      });
    }
    if (!isSlenderAloidendron) {
      canopyAttachmentNodes.push({
        pos: tCurve.getPointAt(0.99).clone(),
        radius: H * 0.20 * leafScale,
        stemRadius: trunkRTop,
        dir: new THREE.Vector3(0, 1, 0),
        isPrimaryApex: true,
      });
    }
  } else if (el.stemStructure === 'lepidodendron_scale_pillar') {
    // ───────────────────────────────────────────────────────────────────────
    // 24. PILAR ESCAMOSO CARBONÍFERO & RIZOMAS STIGMARIA (Lepidodendron / Sigillaria)
    // Columnar diamond-scarred trunk splitting dichotomously at crown + Stigmaria arms
    // ───────────────────────────────────────────────────────────────────────
    const isSigillariaTwinFork = (el.stemCount || 3) <= 2;
    const splitFrac = isSigillariaTwinFork ? 0.68 : 0.54;
    const forkH = H * splitFrac;
    const trunkPts = [
      new THREE.Vector3(0, -0.04, 0),
      new THREE.Vector3(Math.sin(0.9) * R * 0.45 * gnarl, forkH * 0.48, Math.cos(0.9) * R * 0.25 * gnarl),
      new THREE.Vector3(Math.sin(1.7) * R * 0.32 * gnarl, forkH, 0),
    ];
    const tCurve = new THREE.CatmullRomCurve3(trunkPts);
    const tR0 = R * 1.38;
    const tR1 = R * (isSigillariaTwinFork ? 0.86 : 0.72);
    bodyGeometries.push(
      buildSmoothCurveTube(
        trunkPts,
        tR0,
        tR1,
        Math.max(14, Math.round(22 * densityMult)),
        radialSegs + 2,
        colTrunkDark,
        colTrunk,
        rand,
        isSigillariaTwinFork ? 10 : 6,
        isSigillariaTwinFork ? 0.14 : 0.08,
        false
      )
    );
    mainStemCurves.push({ curve: tCurve, rStart: tR0, rEnd: tR1 });

    const forkBasePt = tCurve.getPointAt(1.0);

    // Continuous welded branch crotch collar at the trunk fork apex
    const forkHub = new THREE.SphereGeometry(tR1 * 1.05, radialSegs + 2, 8);
    forkHub.scale(1.0, 0.72, 1.0);
    forkHub.translate(forkBasePt.x, forkBasePt.y, forkBasePt.z);
    const fhStd = ensureStandardAttributes(forkHub);
    colorizeGeometryGradient(fhStd, colTrunkDark, colTrunk, rand, 0.03);
    bodyGeometries.push(fhStd);

    // Stigmaria horizontal dichotomous swamp rhizomes anchored into collar
    if (p.showRoots !== false) {
      for (let st = 0; st < 4; st++) {
        const sAng = (st / 4) * Math.PI * 2 + 0.38;
        const armLen = H * (0.16 + (p.rootLength || 0.9) * 0.14);
        const aOrigin = new THREE.Vector3(Math.cos(sAng) * tR0 * 0.55, 0.08, Math.sin(sAng) * tR0 * 0.55);
        const aMid = new THREE.Vector3(Math.cos(sAng) * armLen * 0.52, 0.02, Math.sin(sAng) * armLen * 0.52);
        const forkBase = aMid.clone();
        bodyGeometries.push(
          buildSmoothCurveTube([aOrigin, forkBase], tR0 * 0.52, tR0 * 0.34, 6, 6, colTrunkDark, colTrunk, rand, 4, 0.08, false)
        );
        for (const fSign of [-1, 1]) {
          const fAng = sAng + fSign * 0.42;
          const fEnd = new THREE.Vector3(
            forkBase.x + Math.cos(fAng) * armLen * 0.58,
            -0.05,
            forkBase.z + Math.sin(fAng) * armLen * 0.58
          );
          const fCtrl = forkBase.clone().lerp(fEnd, 0.5);
          fCtrl.y += 0.02;
          bodyGeometries.push(
            buildSmoothCurveTube([forkBase, fCtrl, fEnd], tR0 * 0.34, tR0 * 0.11, 7, 5, colTrunkDark, colTrunk, rand, 3, 0.06, false)
          );
        }
      }
    }

    if (isSigillariaTwinFork) {
      // Sigillaria: stout visible Y-fork topped by distinct separated microphyll pom-pom tufts
      const arms = Math.max(2, Math.min(3, el.stemCount || 2));
      for (let a = 0; a < arms; a++) {
        const yaw = (a / arms) * Math.PI * 2 + 0.35;
        const spread = H * 0.20 * (el.branchSpread ?? 0.95);
        const endPt = new THREE.Vector3(
          forkBasePt.x + Math.cos(yaw) * spread,
          H * 0.95,
          forkBasePt.z + Math.sin(yaw) * spread
        );
        const bDir = endPt.clone().sub(forkBasePt).normalize();
        const startPt = forkBasePt.clone().addScaledVector(bDir, -tR1 * 0.22);
        const midPt = startPt.clone().lerp(endPt, 0.48);
        midPt.x *= 0.82;
        midPt.z *= 0.82;
        const aCurve = new THREE.CatmullRomCurve3([startPt, midPt, endPt]);
        bodyGeometries.push(
          buildSmoothCurveTube([startPt, midPt, endPt], tR1 * 0.78, tR1 * 0.52, 8, radialSegs, colTrunkDark, colTrunk, rand, 8, 0.12, false)
        );
        mainStemCurves.push({ curve: aCurve, rStart: tR1 * 0.78, rEnd: tR1 * 0.52 });
        canopyAttachmentNodes.push({
          pos: endPt,
          radius: H * 0.18 * leafScale,
          stemRadius: tR1 * 0.52,
          dir: new THREE.Vector3(Math.cos(yaw) * 0.28, 0.96, Math.sin(yaw) * 0.28).normalize(),
          isPrimaryApex: a === 0,
        });
      }
    } else {
      // Lepidodendron: dichotomous multi-tier chandelier arms + terminal secondary Y-forks
      const primaryArms = Math.max(3, Math.min(4, el.stemCount || 3));
      const spreadMult = THREE.MathUtils.clamp(el.branchSpread ?? 0.95, 0.5, 1.4);
      for (let b = 0; b < primaryArms; b++) {
        const pYaw = (b / primaryArms) * Math.PI * 2 + 0.45;
        const pSpan = H * 0.19 * spreadMult;
        const pEnd = new THREE.Vector3(
          forkBasePt.x + Math.cos(pYaw) * pSpan,
          forkH + H * 0.16,
          forkBasePt.z + Math.sin(pYaw) * pSpan
        );
        const pDir = pEnd.clone().sub(forkBasePt).normalize();
        const pStart = forkBasePt.clone().addScaledVector(pDir, -tR1 * 0.24);
        const pMid = pStart.clone().lerp(pEnd, 0.5);
        pMid.y -= H * 0.015;
        const bR0 = tR1 * 0.72;
        const bR1 = bR0 * 0.76;
        bodyGeometries.push(
          buildSmoothCurveTube([pStart, pMid, pEnd], bR0, bR1, 10, radialSegs, colTrunkDark, colTrunk, rand, 4, 0.08, false)
        );
        mainStemCurves.push({ curve: new THREE.CatmullRomCurve3([pStart, pMid, pEnd]), rStart: bR0, rEnd: bR1 });

        // Secondary crotch collar at the branch bifurcation
        const secHub = new THREE.SphereGeometry(bR1 * 1.08, 10, 8);
        secHub.scale(1.0, 0.76, 1.0);
        secHub.translate(pEnd.x, pEnd.y, pEnd.z);
        const shStd = ensureStandardAttributes(secHub);
        colorizeGeometryGradient(shStd, colTrunkDark, colTrunk, rand, 0.03);
        bodyGeometries.push(shStd);

        for (const fSign of [-1, 1]) {
          const sYaw = pYaw + fSign * 0.54;
          const sSpan = H * 0.13 * spreadMult;
          const sEnd = new THREE.Vector3(
            pEnd.x + Math.cos(sYaw) * sSpan,
            forkH + H * 0.29 + (b === 0 && fSign > 0 ? H * 0.03 : 0),
            pEnd.z + Math.sin(sYaw) * sSpan
          );
          const sDir = sEnd.clone().sub(pEnd).normalize();
          const sStart = pEnd.clone().addScaledVector(sDir, -bR1 * 0.24);
          const sMid = sStart.clone().lerp(sEnd, 0.5);
          const sCurve = new THREE.CatmullRomCurve3([sStart, sMid, sEnd]);
          const sR0 = bR1 * 0.82;
          const sREnd = sR0 * 0.64;
          bodyGeometries.push(
            buildSmoothCurveTube([sStart, sMid, sEnd], sR0, sREnd, 8, Math.max(6, radialSegs - 1), colTrunkDark, colTrunk, rand, 3, 0.06, false)
          );
          mainStemCurves.push({ curve: sCurve, rStart: sR0, rEnd: sREnd });

          // Tertiary dichotomous Lepidodendron twiglet fork creating the signature multi-tier Y-chandelier canopy!
          for (const tSign of [-1, 1]) {
            const tYaw = sYaw + tSign * 0.48;
            const tSpan = H * 0.085 * spreadMult;
            const tEnd = new THREE.Vector3(
              sEnd.x + Math.cos(tYaw) * tSpan,
              H * (0.94 + (b % 2) * 0.03 + (tSign > 0 ? 0.02 : 0)),
              sEnd.z + Math.sin(tYaw) * tSpan
            );
            const tDir = tEnd.clone().sub(sEnd).normalize();
            const tStart = sEnd.clone().addScaledVector(tDir, -sREnd * 0.22);
            const tMid = tStart.clone().lerp(tEnd, 0.5);
            const tTwCurve = new THREE.CatmullRomCurve3([tStart, tMid, tEnd]);
            const tR0 = sREnd * 0.86;
            const tREnd = tR0 * 0.58;
            bodyGeometries.push(
              buildSmoothCurveTube([tStart, tMid, tEnd], tR0, tREnd, 7, 6, colTrunkDark, colTrunk, rand, 2, 0.05, false)
            );
            mainStemCurves.push({ curve: tTwCurve, rStart: tR0, rEnd: tREnd });
            canopyAttachmentNodes.push({
              pos: tEnd,
              radius: H * 0.135 * leafScale,
              stemRadius: tREnd,
              dir: tTwCurve.getTangentAt(1.0).normalize(),
              isPrimaryApex: b === 0 && fSign === 1 && tSign === 1,
            });
          }
        }
      }
    }
  } else if (el.stemStructure === 'prehistoric_monolith_spire') {
    // ───────────────────────────────────────────────────────────────────────
    // 25. MONOLITO FÚNGICO / EJES DICOTÓMICOS SIN HOJAS (Prototaxites / Cooksonia)
    // stemCount <= 2: Giant tapering fluted Devonian Prototaxites spire + basal pioners
    // stemCount >= 4: Multi-stemmed leafless Y-forking vascular cluster (Cooksonia)
    // ───────────────────────────────────────────────────────────────────────
    const isClusterPioneer = (el.stemCount || 1) >= 4;
    if (!isClusterPioneer) {
      const steps = 22;
      const monoPts: THREE.Vector3[] = [];
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const leanX = Math.sin(t * 2.2) * R * 0.35 * gnarl;
        const leanZ = Math.cos(t * 1.6) * R * 0.18 * gnarl;
        monoPts.push(new THREE.Vector3(leanX, -0.04 + t * (H * 0.94), leanZ));
      }
      const mCurve = new THREE.CatmullRomCurve3(monoPts);
      const r0 = R * 2.15;
      const r1 = R * 0.58;
      bodyGeometries.push(
        buildSmoothCurveTube(
          monoPts,
          r0,
          r1,
          Math.max(16, Math.round(24 * densityMult)),
          radialSegs + 4,
          colTrunkDark,
          colTrunk,
          rand,
          8,
          0.14,
          false
        )
      );
      mainStemCurves.push({ curve: mCurve, rStart: r0, rEnd: r1 });

      // Rounded eroded blunt dome apex (Prototaxites log)
      const apexPt = mCurve.getPointAt(1.0);
      const dome = new THREE.SphereGeometry(r1 * 1.02, radialSegs + 2, 10);
      dome.scale(1.0, 1.45, 1.0);
      dome.translate(apexPt.x, apexPt.y, apexPt.z);
      const dStd = ensureStandardAttributes(dome);
      colorizeGeometryGradient(dStd, colTrunk, colLeafTip, rand, 0.05);
      bodyGeometries.push(dStd);

      // Subtle basal Cooksonia-like leafless shoots sprouting around the monolith plinth
      for (let sh = 0; sh < 5; sh++) {
        const ang = (sh / 5) * Math.PI * 2 + 0.5;
        const sR = r0 * (1.2 + rand() * 0.7);
        const sH = H * (0.14 + rand() * 0.1);
        const sOrigin = new THREE.Vector3(Math.cos(ang) * sR * 0.75, 0.0, Math.sin(ang) * sR * 0.75);
        const sFork = new THREE.Vector3(Math.cos(ang) * sR, sH * 0.58, Math.sin(ang) * sR);
        bodyGeometries.push(
          buildSmoothCurveTube([sOrigin, sFork], R * 0.14, R * 0.09, 5, 5, colLeafMain, colLeafTip, rand, 0, 0, false)
        );
        for (const fSign of [-1, 1]) {
          const fAng = ang + fSign * 0.45;
          const fTip = new THREE.Vector3(sFork.x + Math.cos(fAng) * sH * 0.36, sH, sFork.z + Math.sin(fAng) * sH * 0.36);
          const fDir = fTip.clone().sub(sFork).normalize();
          const fStart = sFork.clone().addScaledVector(fDir, -R * 0.02);
          bodyGeometries.push(
            buildSmoothCurveTube([fStart, fTip], R * 0.09, R * 0.055, 5, 5, colLeafMain, colLeafTip, rand, 0, 0, false)
          );
          const sporang = new THREE.IcosahedronGeometry(R * 0.14, 1);
          sporang.scale(1.1, 0.75, 1.1);
          sporang.translate(fTip.x, fTip.y, fTip.z);
          const spStd = ensureStandardAttributes(sporang);
          colorizeGeometryGradient(spStd, colAccent, colFlower, rand, 0.04);
          detailGeometries.push(spStd);
        }
      }
      canopyAttachmentNodes.push({
        pos: apexPt.clone().add(new THREE.Vector3(0, r1 * 0.4, 0)),
        radius: Math.max(0.28, r1 * 1.15),
        stemRadius: r1,
        dir: new THREE.Vector3(0, 1, 0),
        isPrimaryApex: true,
      });
    } else {
      // Leafless Silurian / Early Devonian Dichotomous Clump (Cooksonia / Rhynia)
      const shootCount = Math.max(6, Math.min(12, el.stemCount || 9));
      const spread = THREE.MathUtils.clamp(el.branchSpread ?? 1.0, 0.4, 1.5);
      const stemGreenDark = colLeafMain;
      const stemGreenMid =
        '#' + new THREE.Color(colLeafMain).lerp(new THREE.Color(colLeafTip), 0.45).getHexString();
      const stemGreenTip = colLeafTip;

      // Sinuous creeping horizontal basal rhizome network hugging the soil
      for (let rz = 0; rz < 5; rz++) {
        const rzAng = (rz / 5) * Math.PI * 2 + 0.25;
        const rzLen = R * (3.6 + (rz % 2) * 1.2) * spread;
        const r0 = new THREE.Vector3(Math.cos(rzAng + Math.PI) * rzLen * 0.22, 0.014, Math.sin(rzAng + Math.PI) * rzLen * 0.22);
        const r1 = new THREE.Vector3(Math.cos(rzAng + 0.22) * rzLen * 0.48, 0.024, Math.sin(rzAng + 0.22) * rzLen * 0.48);
        const r2 = new THREE.Vector3(Math.cos(rzAng - 0.14) * rzLen * 0.85, 0.016, Math.sin(rzAng - 0.14) * rzLen * 0.85);
        const r3 = new THREE.Vector3(Math.cos(rzAng) * rzLen, 0.008, Math.sin(rzAng) * rzLen);
        bodyGeometries.push(
          buildSmoothCurveTube([r0, r1, r2, r3], R * 0.24, R * 0.12, 8, 5, stemGreenDark, stemGreenMid, rand, 0, 0, false)
        );
      }

      for (let i = 0; i < shootCount; i++) {
        const yaw = i * 2.399963 + (rand() - 0.5) * 0.28;
        const frac = i / Math.max(1, shootCount - 1);
        const sH = H * THREE.MathUtils.lerp(0.64, 1.0, 1 - frac * 0.42);
        const rBaseOff = R * (0.95 + frac * 3.1) * spread;
        const s0 = new THREE.Vector3(Math.cos(yaw) * rBaseOff * 0.72, 0.01, Math.sin(yaw) * rBaseOff * 0.72);
        const sCtrl = new THREE.Vector3(
          Math.cos(yaw + 0.15) * rBaseOff * 0.92,
          sH * 0.21,
          Math.sin(yaw + 0.15) * rBaseOff * 0.92
        );
        const sFork1 = new THREE.Vector3(Math.cos(yaw) * rBaseOff * 1.15, sH * 0.44, Math.sin(yaw) * rBaseOff * 1.15);
        const sCurve = new THREE.CatmullRomCurve3([s0, sCtrl, sFork1]);
        const rStem = R * 0.30;
        bodyGeometries.push(
          buildSmoothCurveTube([s0, sCtrl, sFork1], rStem, rStem * 0.74, 6, 5, stemGreenDark, stemGreenMid, rand, 0, 0, false)
        );
        if (i < 3) {
          mainStemCurves.push({ curve: sCurve, rStart: rStem, rEnd: rStem * 0.74 });
        }

        // Smooth crotch collar at Fork 1 to prevent any joint step-down
        const hub1 = new THREE.SphereGeometry(rStem * 0.76, 6, 5);
        hub1.translate(sFork1.x, sFork1.y, sFork1.z);
        const hub1Std = ensureStandardAttributes(hub1);
        colorizeGeometryGradient(hub1Std, stemGreenMid, stemGreenMid, rand, 0.02);
        bodyGeometries.push(hub1Std);

        // First Y-fork -> Secondary Y-fork
        for (const f1 of [-1, 1]) {
          const y1 = yaw + f1 * 0.46;
          const sFork2 = new THREE.Vector3(
            sFork1.x + Math.cos(y1) * sH * 0.19 * spread,
            sH * 0.73,
            sFork1.z + Math.sin(y1) * sH * 0.19 * spread
          );
          const f1Dir = sFork2.clone().sub(sFork1).normalize();
          const f1Start = sFork1.clone().addScaledVector(f1Dir, -rStem * 0.14);
          bodyGeometries.push(
            buildSmoothCurveTube([f1Start, sFork2], rStem * 0.74, rStem * 0.50, 5, 5, stemGreenMid, stemGreenTip, rand, 0, 0, false)
          );

          const hub2 = new THREE.SphereGeometry(rStem * 0.52, 6, 4);
          hub2.translate(sFork2.x, sFork2.y, sFork2.z);
          const hub2Std = ensureStandardAttributes(hub2);
          colorizeGeometryGradient(hub2Std, stemGreenTip, stemGreenTip, rand, 0.02);
          bodyGeometries.push(hub2Std);

          for (const f2 of [-1, 1]) {
            const y2 = y1 + f2 * 0.36;
            const tipPos = new THREE.Vector3(
              sFork2.x + Math.cos(y2) * sH * 0.15 * spread,
              sH * (0.93 + rand() * 0.08),
              sFork2.z + Math.sin(y2) * sH * 0.15 * spread
            );
            const f2Dir = tipPos.clone().sub(sFork2).normalize();
            const f2Start = sFork2.clone().addScaledVector(f2Dir, -rStem * 0.10);
            const tipCtrl = f2Start.clone().lerp(tipPos, 0.5);
            tipCtrl.x += Math.cos(y2) * sH * 0.025;
            const tCurve2 = new THREE.CatmullRomCurve3([f2Start, tipCtrl, tipPos]);
            bodyGeometries.push(
              buildSmoothCurveTube([f2Start, tipCtrl, tipPos], rStem * 0.50, rStem * 0.30, 5, 5, stemGreenMid, stemGreenTip, rand, 0, 0, false)
            );

            // Terminal Cooksonia trumpet-cupped sporangium (single crisp sporangium per fork!)
            const tipDir = tCurve2.getTangentAt(1.0).normalize();
            const qTip = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), tipDir);
            const spR = Math.max(rStem * 0.95, H * 0.032 * leafScale);
            const spH = spR * 1.15;

            const cup = new THREE.CylinderGeometry(spR * 1.12, spR * 0.34, spH, 8, 1, false);
            cup.translate(0, spH * 0.45, 0);
            cup.applyQuaternion(qTip);
            cup.translate(tipPos.x, tipPos.y, tipPos.z);
            const cupStd = ensureStandardAttributes(cup);
            colorizeGeometryGradient(cupStd, colFlower, colAccent, rand, 0.04);
            detailGeometries.push(cupStd);

            const sporeCap = new THREE.SphereGeometry(spR * 0.96, 8, 5);
            sporeCap.scale(1.08, 0.48, 0.92);
            sporeCap.translate(0, spH * 0.94, 0);
            sporeCap.applyQuaternion(qTip);
            sporeCap.translate(tipPos.x, tipPos.y, tipPos.z);
            const capStd = ensureStandardAttributes(sporeCap);
            colorizeGeometryGradient(capStd, colAccent, colFlower, rand, 0.03);
            detailGeometries.push(capStd);
          }
        }
      }
    }
  } else if (el.stemStructure === 'colossal_tule_buttress_mega_trunk') {
    // ───────────────────────────────────────────────────────────────────────
    // 26. MEGA-TRONCO COLOSAL ACANALADO (ÁRBOL DEL TULE / AHUEHUETE GIGANTE)
    // Smooth rounded cathedral-fluted trunk + ground-hugging buttress roots + 3-tier vaulted cypress dome
    // ───────────────────────────────────────────────────────────────────────
    const spreadMult = THREE.MathUtils.clamp(el.branchSpread ?? 1.16, 0.55, 1.55);
    const megaR = Math.max(R * 1.24, H * 0.115);
    const coreH = H * 0.50;
    const rings = 36;
    const radSeg = Math.max(60, radialSegs * 5);
    const fluteCount = Math.max(8, Math.min(13, Math.round(el.lobeCount || 11)));

    // 1. Smoothly fluted multi-stem core with organic root-flare base and soft crown shoulder
    const cPos: number[] = [];
    const cUv: number[] = [];
    const cCol: number[] = [];
    const cIdx: number[] = [];
    const cBase = new THREE.Color(colTrunk).lerp(new THREE.Color('#d6c8b4'), 0.38);
    const cGroove = cBase.clone().multiplyScalar(0.82);
    const cWarm = new THREE.Color(colAccent).lerp(cBase, 0.62);
    const colRidgeDark = '#' + cBase.clone().multiplyScalar(0.84).getHexString();
    const colRidgeTop = '#' + cBase.getHexString();
    const tmpCol = new THREE.Color();

    for (let r = 0; r <= rings; r++) {
      const t = r / rings;
      const y = THREE.MathUtils.lerp(-0.1, coreH, t);
      const flare = Math.pow(1 - t, 2.7) * 0.54;
      const shoulderPinch = t > 0.62 ? 1.0 - Math.pow((t - 0.62) / 0.38, 1.45) * 0.58 : 1.0;
      const waistProfile = (1.0 - Math.sin(t * Math.PI) * 0.1 + Math.pow(t, 1.9) * 0.08) * shoulderPinch;
      const spineX = Math.sin(t * Math.PI * 1.05) * megaR * 0.06 * gnarl * shoulderPinch;
      const spineZ = Math.cos(t * Math.PI * 0.9) * megaR * 0.05 * gnarl * shoulderPinch;

      for (let j = 0; j <= radSeg; j++) {
        const u = j / radSeg;
        const theta = u * Math.PI * 2;

        // C1-continuous deep organic buttress lobes with gnarled bark swells (like real Árbol del Tule)
        const lobePhase = theta * fluteCount + t * (0.85 + Math.sin(theta * 2.0) * 0.25) * (0.55 + gnarl);
        const majorFlute = Math.pow(0.5 + 0.5 * Math.cos(lobePhase), 1.55) * (0.36 + 0.16 * (1 - t));
        const subRib = (0.5 + 0.5 * Math.sin(theta * fluteCount * 2.0 - t * 2.1 + Math.cos(theta * 3.0) * 0.6)) * 0.085 * (1 - t * 0.35);
        const macroAsym = Math.sin(theta * 3 + 0.9) * 0.13 + Math.cos(theta * 2 - 0.45) * 0.09;
        const barkSwell =
          (Math.sin(t * 9.0 + theta * 3.0) * 0.048 + Math.cos(t * 14.0 - theta * 5.0) * 0.025) *
          Math.sin(t * Math.PI);
        const rHere = megaR * (waistProfile + flare) * (0.78 + majorFlute + subRib + macroAsym + barkSwell);

        cPos.push(spineX + Math.cos(theta) * rHere, y, spineZ + Math.sin(theta) * rHere);
        cUv.push(u * 4.0, t * 3.6);

        const crestFactor = THREE.MathUtils.clamp((majorFlute - 0.04) * 2.4 + subRib * 2.2, 0, 1);
        const shoulderBrighten = THREE.MathUtils.smoothstep(t, 0.58, 0.95) * 0.35;
        tmpCol.copy(cGroove).lerp(cBase, Math.min(1, 0.34 + crestFactor * 0.66 + shoulderBrighten));
        if (crestFactor > 0.55) tmpCol.lerp(cWarm, (crestFactor - 0.55) * 0.45);
        cCol.push(tmpCol.r, tmpCol.g, tmpCol.b);
      }
    }

    const rowStride = radSeg + 1;
    for (let r = 0; r < rings; r++) {
      for (let j = 0; j < radSeg; j++) {
        const a = r * rowStride + j;
        const b = a + 1;
        const c = (r + 1) * rowStride + j;
        const d = c + 1;
        cIdx.push(a, c, b, b, c, d);
      }
    }
    const apexIdx = cPos.length / 3;
    cPos.push(0, coreH * 0.98, 0);
    cUv.push(0.5, 1.0);
    cCol.push(cBase.r, cBase.g, cBase.b);
    const topRingStart = rings * rowStride;
    for (let j = 0; j < radSeg; j++) {
      cIdx.push(topRingStart + j, apexIdx, topRingStart + j + 1);
    }

    const coreGeo = new THREE.BufferGeometry();
    coreGeo.setAttribute('position', new THREE.Float32BufferAttribute(cPos, 3));
    coreGeo.setAttribute('uv', new THREE.Float32BufferAttribute(cUv, 2));
    coreGeo.setAttribute('color', new THREE.Float32BufferAttribute(cCol, 3));
    coreGeo.setIndex(cIdx);
    const coreStd = recomputeWeldedSmoothNormals(ensureStandardAttributes(coreGeo));
    bodyGeometries.push(coreStd);

    const coreCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.05, 0),
      new THREE.Vector3(megaR * 0.04 * gnarl, coreH * 0.5, megaR * 0.03 * gnarl),
      new THREE.Vector3(megaR * 0.06 * gnarl, coreH, 0),
    ]);
    mainStemCurves.push({ curve: coreCurve, rStart: megaR * 1.1, rEnd: megaR * 0.62 });

    // 2. Ground-hugging buttress roots flowing organically upward into trunk crevices
    const colCount = Math.max(8, Math.min(12, Math.round((el.spiralArms || 10) * densityMult)));
    for (let c = 0; c < colCount; c++) {
      const ang = (c / colCount) * Math.PI * 2 + (rand() - 0.5) * 0.18;
      const colH = coreH * (0.64 + (c % 3) * 0.09);
      const footSpread = megaR * (1.28 + (c % 2) * 0.18);
      const twist = (c % 2 === 0 ? 1 : -1) * (0.14 + gnarl * 0.18);
      const pts: THREE.Vector3[] = [];
      const steps = 12;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        // Spread horizontally at ground contact, then tuck seamlessly into trunk core
        const rad = THREE.MathUtils.lerp(footSpread, megaR * 0.42, Math.pow(t, 0.56));
        const yPos =
          t < 0.18
            ? THREE.MathUtils.lerp(-0.35, colH * 0.06, t / 0.18)
            : THREE.MathUtils.lerp(colH * 0.06, colH, (t - 0.18) / 0.82);
        const aNow = ang + twist * t + Math.sin(t * Math.PI * 2.0 + c) * 0.04;
        pts.push(new THREE.Vector3(Math.cos(aNow) * rad, yPos, Math.sin(aNow) * rad));
      }
      const cR0 = megaR * (0.28 + (c % 3) * 0.045);
      const cR1 = megaR * 0.11;
      bodyGeometries.push(
        buildSmoothCurveTube(
          pts,
          cR0,
          cR1,
          Math.max(12, Math.round(14 * densityMult)),
          Math.max(10, radialSegs + 2),
          colRidgeDark,
          colRidgeTop,
          rand,
          6,
          0.16,
          false
        )
      );
    }

    // Helper: build a chaotic, twisted, gnarled multi-point spline between start and end
    // with organic elbows, helical sway, gravity sag, and upturned phototropic tips.
    const buildGnarledPath = (
      pStart: THREE.Vector3,
      pMidGuide: THREE.Vector3,
      pEnd: THREE.Vector3,
      segCount: number,
      chaosAmp: number,
      twistPhase: number,
      droopBias = 0.0
    ): THREE.Vector3[] => {
      const guide = new THREE.CatmullRomCurve3([pStart, pMidGuide, pEnd]);
      const span = pStart.distanceTo(pEnd);
      const baseDir = pEnd.clone().sub(pStart).normalize();
      const upRef = Math.abs(baseDir.y) > 0.92 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
      const sideA = new THREE.Vector3().crossVectors(baseDir, upRef).normalize();
      const sideB = new THREE.Vector3().crossVectors(baseDir, sideA).normalize();

      const pts: THREE.Vector3[] = [];
      let wanderA = 0;
      let wanderB = 0;
      const twistDir = rand() > 0.5 ? 1 : -1;
      const kinkT = 0.35 + rand() * 0.32;
      const kinkDir = rand() > 0.5 ? 1 : -1;

      for (let i = 0; i <= segCount; i++) {
        const t = i / segCount;
        const basePt = guide.getPoint(t);
        if (i === 0) {
          pts.push(basePt);
          continue;
        }
        // Envelope: zero at collar, strongest along mid-limb, tapered slightly at tip
        const env = Math.sin(t * Math.PI) * 0.85 + t * 0.35;
        // Accumulated random walk creates genuine irregular crooks instead of smooth sine tubes
        wanderA = wanderA * 0.55 + (rand() - 0.5) * 2.0;
        wanderB = wanderB * 0.55 + (rand() - 0.5) * 2.0;
        // Helical corkscrew twist + sudden natural elbow kink
        const helixAngle = twistPhase + twistDir * t * Math.PI * (1.8 + gnarl * 1.4);
        const elbowBump = Math.exp(-Math.pow((t - kinkT) / 0.16, 2)) * kinkDir * 0.65;
        // Heavy bough gravity sag in the middle, lifting toward sun at the tip
        const gravSag = -Math.sin(t * Math.PI) * droopBias + Math.pow(t, 2.2) * droopBias * 0.55;

        const offA = (Math.cos(helixAngle) * 0.45 + wanderA * 0.55 + elbowBump) * chaosAmp * span * env;
        const offB = (Math.sin(helixAngle) * 0.38 + wanderB * 0.48 + gravSag) * chaosAmp * span * env;

        basePt.addScaledVector(sideA, offA);
        basePt.addScaledVector(sideB, offB);
        pts.push(basePt);
      }
      return pts;
    };

    // Helper for multi-tier chaotic gnarled Ahuehuete boughs + crooked forked sub-branches + tertiary twigs
    const growTuleBough = (
      bOrigin: THREE.Vector3,
      bMid: THREE.Vector3,
      bEnd: THREE.Vector3,
      bYaw: number,
      bSpread: number,
      bR0: number,
      bR1: number,
      forkLiftMult: number,
      padRadiusMult: number,
      isApexTier: boolean,
      bSeedIdx: number
    ) => {
      // Root-collar tangent entry: embed deeply inside the fluted core and sweep upward out of the trunk shoulder
      const bRoot = new THREE.Vector3(
        bOrigin.x * 0.35,
        Math.max(coreH * 0.28, bOrigin.y - megaR * 0.62),
        bOrigin.z * 0.35
      );
      const bCollar = bOrigin.clone().lerp(bMid, 0.20);
      bCollar.y = Math.max(bOrigin.y + megaR * 0.10, bCollar.y);

      const chaosLevel = 0.13 + gnarl * 0.14;
      const gnarledCorePts = buildGnarledPath(
        bCollar,
        bMid,
        bEnd,
        6,
        chaosLevel,
        bSeedIdx * 1.9 + rand() * Math.PI,
        isApexTier ? 0.08 : 0.24
      );
      const bPts = [bRoot, ...gnarledCorePts];

      bodyGeometries.push(
        buildSmoothCurveTube(
          bPts,
          bR0,
          bR1,
          Math.max(20, Math.round(24 * densityMult)),
          Math.max(10, radialSegs + 2),
          colRidgeDark,
          colRidgeTop,
          rand,
          8,
          0.22,
          false,
          0.65,
          2.6,
          0.55
        )
      );
      const bCurve = new THREE.CatmullRomCurve3(bPts);
      mainStemCurves.push({ curve: bCurve, rStart: bR0, rEnd: bR1 });

      // Mid-bough lush interior canopy pocket (fills middle volume of the cypress dome)
      const innerNodePos = bCurve.getPointAt(0.62);
      canopyAttachmentNodes.push({
        pos: innerNodePos,
        radius: H * 0.18 * padRadiusMult * leafScale,
        stemRadius: THREE.MathUtils.lerp(bR0, bR1, 0.62),
        dir: bCurve.getTangentAt(0.62).normalize(),
      });

      // Asymmetric chaotic secondary limbs (2-3 per primary bough, staggered along the twisted bough)
      const secCount = isApexTier ? 2 : (rand() > 0.35 ? 3 : 2);
      for (let s = 0; s < secCount; s++) {
        const side = s % 2 === 0 ? -1 : 1;
        const subT = THREE.MathUtils.clamp(0.38 + s * 0.19 + (rand() - 0.5) * 0.08, 0.32, 0.84);
        const subOrigin = bCurve.getPointAt(subT);
        const subYaw = bYaw + side * (0.42 + rand() * 0.52) + (rand() - 0.5) * 0.28;
        const subLen = bSpread * (0.36 + rand() * 0.24);
        const liftRand = (0.04 + rand() * 0.14) * forkLiftMult - (s === 0 && !isApexTier ? 0.04 : 0);
        const subTip = new THREE.Vector3(
          subOrigin.x + Math.cos(subYaw) * subLen,
          subOrigin.y + H * liftRand,
          subOrigin.z + Math.sin(subYaw) * subLen
        );
        const subMid = subOrigin.clone().lerp(subTip, 0.45 + rand() * 0.18);
        subMid.y += H * (0.02 + (rand() - 0.35) * 0.09) * forkLiftMult;
        subMid.x += (rand() - 0.5) * subLen * 0.32;
        subMid.z += (rand() - 0.5) * subLen * 0.32;

        const subPts = buildGnarledPath(
          subOrigin,
          subMid,
          subTip,
          4,
          0.16 + gnarl * 0.15,
          bSeedIdx * 3.1 + s * 2.3,
          0.18
        );
        const subR0 = THREE.MathUtils.lerp(bR0, bR1, subT) * (0.72 + rand() * 0.16);
        const subR1 = subR0 * 0.28;
        bodyGeometries.push(
          buildSmoothCurveTube(
            subPts,
            subR0,
            subR1,
            Math.max(12, Math.round(14 * densityMult)),
            Math.max(6, radialSegs),
            colRidgeDark,
            colRidgeTop,
            rand,
            5,
            0.18,
            false,
            0.9,
            1.8,
            0.40
          )
        );

        const subCurve = new THREE.CatmullRomCurve3(subPts);

        // Tertiary gnarled crooked fork off each secondary limb for authentic tangled silhouette
        const tertT = 0.45 + rand() * 0.28;
        const tertOrigin = subCurve.getPointAt(tertT);
        const tertYaw = subYaw - side * (0.45 + rand() * 0.55);
        const tertLen = subLen * (0.42 + rand() * 0.25);
        const tertTip = new THREE.Vector3(
          tertOrigin.x + Math.cos(tertYaw) * tertLen,
          tertOrigin.y + H * (0.04 + rand() * 0.09) * forkLiftMult,
          tertOrigin.z + Math.sin(tertYaw) * tertLen
        );
        const tertMid = tertOrigin.clone().lerp(tertTip, 0.5);
        tertMid.y += (rand() - 0.4) * tertLen * 0.28;
        const tertPts = buildGnarledPath(
          tertOrigin,
          tertMid,
          tertTip,
          3,
          0.18 + gnarl * 0.14,
          s * 4.7 + rand() * 3.0,
          0.12
        );
        const tertR0 = THREE.MathUtils.lerp(subR0, subR1, tertT) * 0.78;
        const tertR1 = Math.max(0.015, tertR0 * 0.30);
        bodyGeometries.push(
          buildSmoothCurveTube(
            tertPts,
            tertR0,
            tertR1,
            8,
            Math.max(5, radialSegs - 1),
            colRidgeDark,
            colRidgeTop,
            rand,
            4,
            0.14,
            true,
            1.1,
            1.4,
            0.30
          )
        );

        canopyAttachmentNodes.push({
          pos: tertTip.clone(),
          radius: H * 0.15 * padRadiusMult * leafScale,
          stemRadius: tertR1,
          dir: tertTip.clone().sub(tertMid).normalize(),
          isPrimaryApex: false,
        });

        canopyAttachmentNodes.push({
          pos: subTip.clone(),
          radius: H * 0.2 * padRadiusMult * leafScale,
          stemRadius: subR1,
          dir: subCurve.getTangentAt(1.0).normalize(),
          isPrimaryApex: isApexTier && s === 1,
        });
      }

      canopyAttachmentNodes.push({
        pos: bEnd.clone(),
        radius: H * 0.22 * padRadiusMult * leafScale,
        stemRadius: bR1,
        dir: bCurve.getTangentAt(1.0).normalize(),
        isPrimaryApex: isApexTier && bSeedIdx === 0,
      });
    };

    // 3A. Tier 1 — 3 Tall Central Cathedral Leaders forming a rounded Ahuehuete dome apex
    const apexCount = 3;
    for (let a = 0; a < apexCount; a++) {
      const aYaw = (a / apexCount) * Math.PI * 2 + 0.4 + (rand() - 0.5) * 0.35;
      const startOffR = megaR * (0.14 + rand() * 0.1);
      const startH = coreH * (0.76 + (a % 2) * 0.08);
      const bOrigin = new THREE.Vector3(Math.cos(aYaw) * startOffR, startH, Math.sin(aYaw) * startOffR);
      const bSpread = H * (0.14 + rand() * 0.06) * spreadMult;
      const targetH = H * (0.94 + (a === 0 ? 0.08 : 0.03));
      const bMid = new THREE.Vector3(
        bOrigin.x + Math.cos(aYaw + 0.25 * gnarl) * bSpread * 0.48,
        THREE.MathUtils.lerp(startH, targetH, 0.58),
        bOrigin.z + Math.sin(aYaw + 0.25 * gnarl) * bSpread * 0.48
      );
      const bEnd = new THREE.Vector3(
        bOrigin.x + Math.cos(aYaw) * bSpread,
        targetH,
        bOrigin.z + Math.sin(aYaw) * bSpread
      );
      growTuleBough(bOrigin, bMid, bEnd, aYaw, bSpread * 1.15, megaR * 0.22, megaR * 0.09, 1.15, 1.05, true, a);
    }

    // 3B. Tier 2 — 5 Ascending Mid-Crown Primary Boughs filling upper shoulders
    const midBoughCount = 5;
    for (let b = 0; b < midBoughCount; b++) {
      const bYaw = (b / midBoughCount) * Math.PI * 2 + 0.15 + (rand() - 0.5) * 0.22;
      const startH = coreH * THREE.MathUtils.lerp(0.68, 0.84, (b % 3) / 2);
      const startOffR = megaR * 0.36;
      const bOrigin = new THREE.Vector3(Math.cos(bYaw) * startOffR, startH, Math.sin(bYaw) * startOffR);
      const bSpread = H * (0.28 + (b % 2) * 0.06) * spreadMult;
      const targetH = H * (0.78 + (b % 3) * 0.05);
      const midYaw = bYaw + Math.sin(b * 1.9) * 0.18 * gnarl;
      const bMid = new THREE.Vector3(
        bOrigin.x + Math.cos(midYaw) * bSpread * 0.52,
        THREE.MathUtils.lerp(startH, targetH, 0.62),
        bOrigin.z + Math.sin(midYaw) * bSpread * 0.52
      );
      const bEnd = new THREE.Vector3(
        bOrigin.x + Math.cos(bYaw + (rand() - 0.5) * 0.2) * bSpread,
        targetH,
        bOrigin.z + Math.sin(bYaw + (rand() - 0.5) * 0.2) * bSpread
      );
      growTuleBough(bOrigin, bMid, bEnd, bYaw, bSpread, megaR * 0.24, megaR * 0.095, 0.95, 1.0, false, b);
    }

    // 3C. Tier 3 — 5 Wide Lower Sanctuary Limbs framing the broad ancient silhouette
    const lowBoughCount = 5;
    for (let b = 0; b < lowBoughCount; b++) {
      const bYaw = ((b + 0.5) / lowBoughCount) * Math.PI * 2 + (rand() - 0.5) * 0.22;
      const startH = coreH * THREE.MathUtils.lerp(0.56, 0.72, (b % 2));
      const startOffR = megaR * 0.44;
      const bOrigin = new THREE.Vector3(Math.cos(bYaw) * startOffR, startH, Math.sin(bYaw) * startOffR);
      const bSpread = H * (0.39 + (b % 2) * 0.07) * spreadMult;
      const targetH = H * (0.58 + (b % 3) * 0.055);
      const bMid = new THREE.Vector3(
        bOrigin.x + Math.cos(bYaw) * bSpread * 0.54,
        THREE.MathUtils.lerp(startH, targetH, 0.72) + H * 0.04,
        bOrigin.z + Math.sin(bYaw) * bSpread * 0.54
      );
      const bEnd = new THREE.Vector3(
        bOrigin.x + Math.cos(bYaw + (rand() - 0.5) * 0.24) * bSpread,
        targetH,
        bOrigin.z + Math.sin(bYaw + (rand() - 0.5) * 0.24) * bSpread
      );
      growTuleBough(bOrigin, bMid, bEnd, bYaw, bSpread * 0.88, megaR * 0.25, megaR * 0.095, 0.65, 0.95, false, b);
    }

    // 3D. Corona central de cierre — Tapa el hueco superior sin engordar conteo
    canopyAttachmentNodes.push({
      pos: new THREE.Vector3(0, H * 0.78, 0),
      radius: H * 0.30 * leafScale,
      stemRadius: megaR * 0.06,
      dir: new THREE.Vector3(0, 1, 0),
      isPrimaryApex: true,
    });
    for (let k = 0; k < 3; k++) {
      const ang = (k / 3) * Math.PI * 2 + 0.35;
      canopyAttachmentNodes.push({
        pos: new THREE.Vector3(Math.cos(ang) * H * 0.05, H * 0.72, Math.sin(ang) * H * 0.05),
        radius: H * 0.24 * leafScale,
        stemRadius: megaR * 0.05,
        dir: new THREE.Vector3(0, 1, 0),
        isPrimaryApex: false,
      });
    }
  } else if (el.stemStructure === 'monumental_ficus_macrophylla') {
    // ───────────────────────────────────────────────────────────────────────
    // 27. FICUS MONUMENTAL CENTENARIO (Ficus macrophylla / Moreton Bay Fig)
    // Solid fluted core + fused columns + seamless diagonal buttress roots + unified bark shader continuity
    // ───────────────────────────────────────────────────────────────────────
    const spreadMult = THREE.MathUtils.clamp(el.branchSpread ?? 1.32, 0.7, 1.65);
    const megaR = Math.max(R * 1.32, H * 0.14);
    const coreH = H * 0.36;
    const cBark = new THREE.Color(colTrunk).lerp(new THREE.Color('#8e8276'), 0.20);
    const cDarkGroove = cBark.clone().multiplyScalar(0.56);
    const cSubtleOchre = cBark.clone().lerp(new THREE.Color(colAccent || '#a67c5b'), 0.32);
    const colBarkHex = '#' + cBark.getHexString();
    const colDarkHex = '#' + cDarkGroove.getHexString();
    const colRootTipHex = '#' + cSubtleOchre.getHexString();

    // 1A. Solid Fluted Central Trunk Core (guarantees zero hollow gaps & seamless limb/root embedding)
    const coreRings = 28;
    const coreRadSeg = 48;
    const fcPos: number[] = [];
    const fcUv: number[] = [];
    const fcCol: number[] = [];
    const fcIdx: number[] = [];
    const fcTmp = new THREE.Color();
    for (let r = 0; r <= coreRings; r++) {
      const t = r / coreRings;
      const y = THREE.MathUtils.lerp(-0.1, coreH * 0.96, t);
      const flare = Math.pow(1 - t, 2.5) * 0.42;
      const shoulderTaper = t > 0.65 ? 1.0 - Math.pow((t - 0.65) / 0.35, 1.4) * 0.56 : 1.0;
      for (let j = 0; j <= coreRadSeg; j++) {
        const u = j / coreRadSeg;
        const theta = u * Math.PI * 2;
        const flute = Math.pow(0.5 + 0.5 * Math.cos(theta * 7 + t * 0.5), 1.3) * 0.24;
        const rHere = megaR * (0.76 * shoulderTaper + flare) * (0.88 + flute);
        fcPos.push(Math.cos(theta) * rHere, y, Math.sin(theta) * rHere);
        fcUv.push(u * 3.5, t * 2.8);
        fcTmp.copy(cDarkGroove).lerp(cBark, Math.min(1, 0.42 + flute * 2.1 + t * 0.22));
        fcCol.push(fcTmp.r, fcTmp.g, fcTmp.b);
      }
    }
    const fcStride = coreRadSeg + 1;
    for (let r = 0; r < coreRings; r++) {
      for (let j = 0; j < coreRadSeg; j++) {
        const a = r * fcStride + j;
        const b = a + 1;
        const c = (r + 1) * fcStride + j;
        const d = c + 1;
        fcIdx.push(a, c, b, b, c, d);
      }
    }
    const fcApex = fcPos.length / 3;
    fcPos.push(0, coreH * 0.94, 0);
    fcUv.push(0.5, 1.0);
    fcCol.push(cBark.r, cBark.g, cBark.b);
    const fcTopStart = coreRings * fcStride;
    for (let j = 0; j < coreRadSeg; j++) {
      fcIdx.push(fcTopStart + j, fcApex, fcTopStart + j + 1);
    }
    const ficusCoreGeo = new THREE.BufferGeometry();
    ficusCoreGeo.setAttribute('position', new THREE.Float32BufferAttribute(fcPos, 3));
    ficusCoreGeo.setAttribute('uv', new THREE.Float32BufferAttribute(fcUv, 2));
    ficusCoreGeo.setAttribute('color', new THREE.Float32BufferAttribute(fcCol, 3));
    ficusCoreGeo.setIndex(fcIdx);
    bodyGeometries.push(recomputeWeldedSmoothNormals(ensureStandardAttributes(ficusCoreGeo)));

    // 1B. 6 Fused Multi-Column Buttress Trunks embedded inside the core
    const colCount = 6;
    for (let c = 0; c < colCount; c++) {
      const ang = (c / colCount) * Math.PI * 2 + 0.2;
      const colOff = megaR * (0.20 + (c % 2) * 0.10);
      const colTopH = coreH * (0.82 + (c % 3) * 0.06);
      const twist = (c % 2 === 0 ? 1 : -1) * 0.30;
      const cPts = [
        new THREE.Vector3(Math.cos(ang) * colOff * 1.15, -0.1, Math.sin(ang) * colOff * 1.15),
        new THREE.Vector3(Math.cos(ang + twist * 0.4) * colOff * 0.85, colTopH * 0.45, Math.sin(ang + twist * 0.4) * colOff * 0.85),
        new THREE.Vector3(Math.cos(ang + twist) * colOff * 0.25, colTopH, Math.sin(ang + twist) * colOff * 0.25),
      ];
      bodyGeometries.push(
        buildSmoothCurveTube(
          cPts,
          megaR * (0.52 + (c % 2) * 0.06),
          megaR * 0.20,
          14,
          Math.max(10, radialSegs),
          colDarkHex,
          colBarkHex,
          rand,
          5,
          0.12,
          true,
          0,
          2.6,
          0.22
        )
      );
      if (c === 0) {
        mainStemCurves.push({ curve: new THREE.CatmullRomCurve3(cPts), rStart: megaR * 0.9, rEnd: megaR * 0.45 });
      }
    }

    // 2. High-origin Diagonal Tabular Buttress Roots embedded cleanly into the trunk heart (zero open top mouths!)
    const mainRootCount = 16;
    for (let r = 0; r < mainRootCount; r++) {
      const ang = (r / mainRootCount) * Math.PI * 2 + (rand() - 0.5) * 0.22;
      const startH = coreH * THREE.MathUtils.lerp(0.38, 0.78, (r % 4) / 3);
      const emergeR = megaR * (0.58 + (r % 2) * 0.12);
      const touchR = megaR * (1.28 + (r % 3) * 0.24);
      const snakeReach = megaR * (2.35 + (r % 3) * 0.48 + rand() * 0.35);
      const perp = ang + Math.PI * 0.5;
      const w1 = (r % 2 === 0 ? 1 : -1) * megaR * (0.28 + rand() * 0.18);
      const w2 = -w1 * 0.85;

      const rPts = [
        new THREE.Vector3(0, startH + megaR * 0.28, 0),
        new THREE.Vector3(Math.cos(ang) * emergeR, startH * 0.78, Math.sin(ang) * emergeR),
        new THREE.Vector3(Math.cos(ang) * touchR + Math.cos(perp) * w1 * 0.4, 0.15, Math.sin(ang) * touchR + Math.sin(perp) * w1 * 0.4),
        new THREE.Vector3(Math.cos(ang) * (touchR + (snakeReach - touchR) * 0.48) + Math.cos(perp) * w1, 0.05, Math.sin(ang) * (touchR + (snakeReach - touchR) * 0.48) + Math.sin(perp) * w1),
        new THREE.Vector3(Math.cos(ang) * snakeReach + Math.cos(perp) * w2, -0.06, Math.sin(ang) * snakeReach + Math.sin(perp) * w2),
      ];
      const r0 = megaR * (0.22 + (r % 3) * 0.045);
      const r1 = megaR * 0.04;
      bodyGeometries.push(
        buildSmoothCurveTube(
          rPts,
          r0,
          r1,
          18,
          Math.max(8, radialSegs - 1),
          colBarkHex,
          colRootTipHex,
          rand,
          4,
          0.11,
          true,
          0,
          2.6,
          0.0
        )
      );

      // Secondary branching surface rootlet tentacles splitting off exposed buttress roots
      if (r % 2 === 0) {
        const forkAng = ang + (r % 4 === 0 ? 0.38 : -0.38);
        const fBase = rPts[2].clone();
        const fMid = new THREE.Vector3(
          fBase.x + Math.cos(forkAng) * megaR * 0.72,
          0.03,
          fBase.z + Math.sin(forkAng) * megaR * 0.72
        );
        const fEnd = new THREE.Vector3(
          fMid.x + Math.cos(forkAng + 0.2) * megaR * 0.78,
          -0.06,
          fMid.z + Math.sin(forkAng + 0.2) * megaR * 0.78
        );
        bodyGeometries.push(
          buildSmoothCurveTube([fBase, fMid, fEnd], r0 * 0.46, megaR * 0.024, 8, 6, colRootTipHex, colDarkHex, rand, 3, 0.08, true, 0, 2.0, 0.22)
        );
      }
    }

    // 3. Helper for heavy, tortuous horizontal primary limbs + dense wide dome canopy
    const growFicusLimb = (
      origin: THREE.Vector3,
      mid1: THREE.Vector3,
      mid2: THREE.Vector3,
      end: THREE.Vector3,
      yaw: number,
      span: number,
      r0: number,
      r1: number,
      isApex: boolean,
      idx: number
    ) => {
      const rootAnchor = new THREE.Vector3(0, Math.max(coreH * 0.25, origin.y - megaR * 0.55), 0);
      const pts = [rootAnchor, origin, mid1, mid2, end];
      bodyGeometries.push(
        buildSmoothCurveTube(
          pts,
          r0,
          r1,
          Math.max(16, Math.round(18 * densityMult)),
          Math.max(9, radialSegs + 1),
          colDarkHex,
          colBarkHex,
          rand,
          6,
          0.14,
          false,
          0.4,
          2.6,
          0.65
        )
      );
      const lCurve = new THREE.CatmullRomCurve3(pts);
      mainStemCurves.push({ curve: lCurve, rStart: r0, rEnd: r1 });

      // Interior canopy pockets along horizontal limbs
      for (const frac of [0.55, 0.78]) {
        canopyAttachmentNodes.push({
          pos: lCurve.getPointAt(frac),
          radius: H * 0.21 * leafScale,
          stemRadius: THREE.MathUtils.lerp(r0, r1, frac),
          dir: new THREE.Vector3(0, 1, 0),
        });
      }

      // 2 heavy tortuous secondary forks spreading wide
      for (const side of [-1, 1]) {
        const subOrigin = lCurve.getPointAt(side < 0 ? 0.54 : 0.72);
        const subYaw = yaw + side * (0.48 + rand() * 0.16);
        const subLen = span * (0.46 + (side > 0 ? 0.08 : 0));
        const subMid = new THREE.Vector3(
          subOrigin.x + Math.cos(subYaw) * subLen * 0.52,
          subOrigin.y + H * (0.09 + rand() * 0.05),
          subOrigin.z + Math.sin(subYaw) * subLen * 0.52
        );
        const subTip = new THREE.Vector3(
          subOrigin.x + Math.cos(subYaw + side * 0.14) * subLen,
          subOrigin.y + H * (0.14 + rand() * 0.07),
          subOrigin.z + Math.sin(subYaw + side * 0.14) * subLen
        );
        bodyGeometries.push(
          buildSmoothCurveTube(
            [subOrigin, subMid, subTip],
            r1 * 0.92,
            r1 * 0.30,
            10,
            Math.max(6, radialSegs - 1),
            colDarkHex,
            colBarkHex,
            rand,
            4,
            0.10,
            false,
            0.8,
            2.2,
            0.42
          )
        );
        canopyAttachmentNodes.push({
          pos: subTip,
          radius: H * 0.24 * leafScale,
          stemRadius: r1 * 0.30,
          dir: subTip.clone().sub(subMid).normalize(),
          isPrimaryApex: isApex && side === 1,
        });
      }

      canopyAttachmentNodes.push({
        pos: end.clone(),
        radius: H * 0.25 * leafScale,
        stemRadius: r1,
        dir: lCurve.getTangentAt(1.0).normalize(),
        isPrimaryApex: isApex && idx === 0,
      });
    };

    // 3A. 7 Massive Near-Horizontal Tortuous Primary Limbs (signature low wide Ficus macrophylla sprawl!)
    const lowLimbs = 7;
    for (let b = 0; b < lowLimbs; b++) {
      const yaw = (b / lowLimbs) * Math.PI * 2 + (rand() - 0.5) * 0.2;
      const startH = coreH * THREE.MathUtils.lerp(0.72, 0.96, (b % 3) / 2);
      const origin = new THREE.Vector3(Math.cos(yaw) * megaR * 0.62, startH, Math.sin(yaw) * megaR * 0.62);
      const span = H * (0.56 + (b % 2) * 0.10) * spreadMult;
      const endH = H * (0.46 + (b % 3) * 0.06);
      const bendSign = b % 2 === 0 ? 1 : -1;
      const mid1 = new THREE.Vector3(
        origin.x + Math.cos(yaw + bendSign * 0.14) * span * 0.36,
        THREE.MathUtils.lerp(startH, endH, 0.48) - H * 0.02,
        origin.z + Math.sin(yaw + bendSign * 0.14) * span * 0.36
      );
      const mid2 = new THREE.Vector3(
        origin.x + Math.cos(yaw - bendSign * 0.08) * span * 0.72,
        THREE.MathUtils.lerp(startH, endH, 0.85) + H * 0.02,
        origin.z + Math.sin(yaw - bendSign * 0.08) * span * 0.72
      );
      const end = new THREE.Vector3(
        origin.x + Math.cos(yaw) * span,
        endH,
        origin.z + Math.sin(yaw) * span
      );
      growFicusLimb(origin, mid1, mid2, end, yaw, span, megaR * 0.31, megaR * 0.11, false, b);
    }

    // 3B. 4 Vaulted Upper Crown Leaders completing the dense dome silhouette
    const topLimbs = 4;
    for (let a = 0; a < topLimbs; a++) {
      const yaw = (a / topLimbs) * Math.PI * 2 + 0.38;
      const startH = coreH * 0.94;
      const origin = new THREE.Vector3(Math.cos(yaw) * megaR * 0.28, startH, Math.sin(yaw) * megaR * 0.28);
      const span = H * (0.28 + (a % 2) * 0.07) * spreadMult;
      const endH = H * (0.82 + (a % 2) * 0.06);
      const mid1 = new THREE.Vector3(
        origin.x + Math.cos(yaw + 0.15) * span * 0.38,
        THREE.MathUtils.lerp(startH, endH, 0.45),
        origin.z + Math.sin(yaw + 0.15) * span * 0.38
      );
      const mid2 = new THREE.Vector3(
        origin.x + Math.cos(yaw - 0.1) * span * 0.72,
        THREE.MathUtils.lerp(startH, endH, 0.80),
        origin.z + Math.sin(yaw - 0.1) * span * 0.72
      );
      const end = new THREE.Vector3(
        origin.x + Math.cos(yaw) * span,
        endH,
        origin.z + Math.sin(yaw) * span
      );
      growFicusLimb(origin, mid1, mid2, end, yaw, span, megaR * 0.24, megaR * 0.09, true, a);
    }
  } else {
    const isWeeping = el.stemStructure === 'weeping_willow' || (el.branchDroop ?? 0) > 0.25;
    const droop = THREE.MathUtils.clamp(el.branchDroop ?? (isWeeping ? 0.48 : -0.12), -0.5, 0.85);
    const spreadMult = THREE.MathUtils.clamp(el.branchSpread ?? 0.85, 0.4, 1.4);

    const forkH = H * (isFloralBudCanopy ? 0.65 : 0.46);
    const trunkPts = [
      new THREE.Vector3(0, -0.04, 0),
      new THREE.Vector3(Math.sin(0.6) * H * 0.06 * gnarl, forkH * 0.48, Math.cos(0.6) * H * 0.04 * gnarl),
      new THREE.Vector3(Math.sin(1.2) * H * 0.08 * gnarl, forkH, 0),
    ];
    const trunkRStart = R * 1.35;
    const trunkREnd = R * 0.68;
    bodyGeometries.push(
      buildSmoothCurveTube(
        trunkPts,
        trunkRStart,
        trunkREnd,
        Math.max(12, Math.round(18 * densityMult)),
        radialSegs + 2,
        colTrunkDark,
        colTrunk,
        rand,
        8,
        0.16,
        false
      )
    );
    const trunkCurve = new THREE.CatmullRomCurve3(trunkPts);
    mainStemCurves.push({ curve: trunkCurve, rStart: trunkRStart, rEnd: trunkREnd });
    const forkOrigin = trunkCurve.getPointAt(1.0);

    const boughCount = isFloralBudCanopy
      ? Math.min(3, Math.max(1, el.spiralArms || 1))
      : Math.max(4, Math.min(8, Math.round(el.padLayers || el.spiralArms || 5)));

    for (let b = 0; b < boughCount; b++) {
      const bYaw = (b / boughCount) * Math.PI * 2 + (rand() - 0.5) * 0.25;
      const bSpread = H * (0.28 + (b % 2) * 0.12) * spreadMult;
      const bTopY = forkH + H * (isWeeping ? 0.34 : 0.44) * (0.88 + rand() * 0.18);
      const bTipY = isWeeping ? bTopY - H * 0.18 * droop : bTopY;

      const boughPts = [
        forkOrigin.clone(),
        new THREE.Vector3(
          forkOrigin.x + Math.cos(bYaw) * bSpread * 0.52,
          forkOrigin.y + (bTopY - forkOrigin.y) * 0.65,
          forkOrigin.z + Math.sin(bYaw) * bSpread * 0.52
        ),
        new THREE.Vector3(
          forkOrigin.x + Math.cos(bYaw + 0.15) * bSpread,
          bTipY,
          forkOrigin.z + Math.sin(bYaw + 0.15) * bSpread
        ),
      ];
      const bRStart = trunkREnd * 0.68;
      const bREnd = bRStart * (isFloralBudCanopy ? 0.42 : 0.28);
      bodyGeometries.push(
        buildSmoothCurveTube(
          boughPts,
          bRStart,
          bREnd,
          Math.max(10, Math.round(14 * densityMult)),
          radialSegs,
          colTrunkDark,
          colTrunk,
          rand,
          6,
          0.12,
          false
        )
      );
      const bCurve = new THREE.CatmullRomCurve3(boughPts);
      mainStemCurves.push({ curve: bCurve, rStart: bRStart, rEnd: bREnd });

      canopyAttachmentNodes.push({
        pos: bCurve.getPointAt(1.0),
        radius: H * (isFloralBudCanopy ? 0.34 : 0.26) * leafScale,
        stemRadius: bREnd,
        dir: bCurve.getTangentAt(1.0).normalize(),
        isPrimaryApex: b === 0,
      });

      if (!isFloralBudCanopy) {
        for (const side of [-1, 1]) {
          const subOrigin = bCurve.getPointAt(0.58);
          const subYaw = bYaw + side * (0.58 + rand() * 0.22);
          const subLen = bSpread * 0.55;
          const subTipY = subOrigin.y + (isWeeping ? -subLen * 0.45 : subLen * 0.38);
          const subPts = [
            subOrigin.clone(),
            new THREE.Vector3(
              subOrigin.x + Math.cos(subYaw) * subLen * 0.55,
              subOrigin.y + subLen * 0.18,
              subOrigin.z + Math.sin(subYaw) * subLen * 0.55
            ),
            new THREE.Vector3(
              subOrigin.x + Math.cos(subYaw) * subLen,
              subTipY,
              subOrigin.z + Math.sin(subYaw) * subLen
            ),
          ];
          const sRStart = bRStart * 0.52;
          const sREnd = sRStart * 0.32;
          bodyGeometries.push(
            buildSmoothCurveTube(
              subPts,
              sRStart,
              sREnd,
              6,
              Math.max(5, radialSegs - 2),
              colTrunkDark,
              colTrunk,
              rand,
              4,
              0.08,
              false
            )
          );
          const sCurve = new THREE.CatmullRomCurve3(subPts);
          mainStemCurves.push({ curve: sCurve, rStart: sRStart, rEnd: sREnd });
          canopyAttachmentNodes.push({
            pos: sCurve.getPointAt(1.0),
            radius: H * 0.21 * leafScale,
            stemRadius: sREnd,
            dir: sCurve.getTangentAt(1.0).normalize(),
          });
        }
      }
    }
  }



  // ═══════════════════════════════════════════════════════════════════════════
  // LAYER 0 (POST-STEM WELDED): TRUNK-ATTACHED & LEAN-DEFORMED ROOT COLLAR
  // Only builds woody surface buttress roots on actual woody trees/bonsai/caudex
  // (never on herbaceous flower stalks, mushroom colonies, succulent rosettes, or coral tubes!)
  // ═══════════════════════════════════════════════════════════════════════════
  const stemSupportsWoodyButtressRoots =
    !isHerbaceousStalk &&
    !isMultiStalkColony &&
    !isClawOrCrownRosette &&
    el.stemStructure !== 'segmented_siphon_tubes' &&
    el.stemStructure !== 'creeping_rhizome_runners' &&
    el.stemStructure !== 'prehistoric_monolith_spire' &&
    el.stemStructure !== 'scifi_tendril_cradle';

  if (p.showRoots !== false && stemSupportsWoodyButtressRoots) {
    const totalRootBudget = Math.max(
      6,
      Math.round(
        (isClawOrCrownRosette ? 12 : p.rootCount || 8) * Math.min(1.4, densityMult)
      )
    );
    const groundThreshold = Math.max(0.35, H * 0.12);
    const candidateStems = mainStemCurves.filter(
      (s) => s.curve.getPointAt(0).y <= groundThreshold
    );
    const baseStems =
      candidateStems.length > 0
        ? candidateStems.slice(0, 3)
        : mainStemCurves.length > 0
        ? [mainStemCurves[0]]
        : [
            {
              curve: new THREE.CatmullRomCurve3([
                new THREE.Vector3(0, -0.04, 0),
                new THREE.Vector3(0, Math.max(0.8, H * 0.35), 0),
              ]),
              rStart: R,
              rEnd: R * 0.65,
            },
          ];

    baseStems.forEach((stemEntry, stemIdx) => {
      const nRoots =
        stemIdx === 0
          ? Math.max(5, Math.round(totalRootBudget * (baseStems.length === 1 ? 1.0 : 0.65)))
          : Math.max(3, Math.round((totalRootBudget * 0.35) / Math.max(1, baseStems.length - 1)));

      const basePt = stemEntry.curve.getPointAt(0);
      const baseTan = stemEntry.curve.getTangentAt(0.04).normalize();
      const trunkBaseR = Math.max(R * 0.92, stemEntry.rStart * 0.9);
      const leanXZ = new THREE.Vector3(baseTan.x, 0, baseTan.z);
      const leanMag = leanXZ.length();
      const leanDirX = leanMag > 0.04 ? leanXZ.x / leanMag : 0;
      const leanDirZ = leanMag > 0.04 ? leanXZ.z / leanMag : 0;
      const leanIntensity = Math.min(1.0, leanMag * 1.45);
      const stemScale = stemIdx === 0 ? 1.0 : 0.62;

      for (let r = 0; r < nRoots; r++) {
        const rAng = (r / nRoots) * Math.PI * 2 + (rand() - 0.5) * 0.28 + stemIdx * 0.45;
        const cosA = Math.cos(rAng);
        const sinA = Math.sin(rAng);
        const dotLean = leanMag > 0.04 ? cosA * leanDirX + sinA * leanDirZ : 0;

        // Tension side (dotLean < 0): climbs higher up the tilted trunk curve to brace against lean.
        // Compression side (dotLean > 0): tucks tightly lower under the arch with lateral S-curl.
        const tensionBoost = Math.max(0, -dotLean) * leanIntensity;
        const compressBoost = Math.max(0, dotLean) * leanIntensity;
        const tWeld = THREE.MathUtils.clamp(
          0.038 + (p.rootArch || 0.35) * 0.036 + tensionBoost * 0.068 - compressBoost * 0.015,
          0.02,
          0.16
        );

        const weldCenter = stemEntry.curve.getPointAt(tWeld);
        const weldTan = stemEntry.curve.getTangentAt(tWeld).normalize();

        const lenMult = 1.0 + tensionBoost * 0.44 - compressBoost * 0.12;
        const thickMult = 1.0 + tensionBoost * 0.28 + compressBoost * 0.14;
        const safeRootBase = stemEntry.rStart > 0 ? Math.min(R, stemEntry.rStart * 0.68) : R;
        const rLen =
          safeRootBase * (1.9 + (p.rootLength || 1.0) * (0.95 + rand() * 0.55)) * lenMult * stemScale;
        const rStartRad = trunkBaseR * (0.44 + rand() * 0.16) * thickMult;
        const wiggle = (rand() - 0.5) * 0.45 + dotLean * 0.22;

        // Point 0: buried right inside the curved trunk center so the joint is 100% continuous
        const p0 = new THREE.Vector3(
          weldCenter.x + cosA * trunkBaseR * 0.16,
          Math.max(0.03, weldCenter.y),
          weldCenter.z + sinA * trunkBaseR * 0.16
        );
        // Point 1: emergent root collar flare following trunk flare angle smoothly outward
        const collarOut = trunkBaseR * (0.72 + tensionBoost * 0.32);
        const flareDown = Math.max(
          0.04,
          p0.y * (0.64 + tensionBoost * 0.12) - weldTan.y * collarOut * 0.18
        );
        const p1 = new THREE.Vector3(
          weldCenter.x + cosA * collarOut,
          flareDown,
          weldCenter.z + sinA * collarOut
        );
        // Point 2: gnarled shoulder arching slightly before touching down
        const p2 = new THREE.Vector3(
          basePt.x + Math.cos(rAng + wiggle * 0.35) * rLen * 0.46,
          Math.max(0.035, p1.y * 0.46 + (p.rootArch || 0.35) * R * (0.28 + tensionBoost * 0.28)),
          basePt.z + Math.sin(rAng + wiggle * 0.35) * rLen * 0.46
        );
        // Point 3: surface crawl across the soil mound
        const p3 = new THREE.Vector3(
          basePt.x + Math.cos(rAng + wiggle * 0.85) * rLen * 0.80,
          0.025 + rand() * 0.025,
          basePt.z + Math.sin(rAng + wiggle * 0.85) * rLen * 0.80
        );
        // Point 4: plunging tip anchored beneath ground disk
        const p4 = new THREE.Vector3(
          basePt.x + Math.cos(rAng + wiggle * 1.15) * rLen,
          -0.06,
          basePt.z + Math.sin(rAng + wiggle * 1.15) * rLen
        );

        const rootCurvePts = [p0, p1, p2, p3, p4];
        bodyGeometries.push(
          buildSmoothCurveTube(
            rootCurvePts,
            rStartRad,
            rStartRad * 0.08,
            Math.max(7, Math.round(10 * densityMult)),
            Math.max(5, radialSegs - 2),
            colTrunkDark,
            colTrunk,
            rand,
            5,
            0.16,
            true
          )
        );

        // Secondary forked rootlet on primary roots for authentic gnarled nebari silhouette
        if (r % 2 === 0 && densityMult >= 0.7 && stemIdx === 0) {
          const forkSide = r % 4 === 0 ? 1 : -1;
          const forkAng = rAng + wiggle * 0.45 + forkSide * (0.42 + rand() * 0.24);
          const fStart = p2.clone().lerp(p3, 0.38);
          const fMid = new THREE.Vector3(
            basePt.x + Math.cos(forkAng) * rLen * 0.76,
            0.03,
            basePt.z + Math.sin(forkAng) * rLen * 0.76
          );
          const fTip = new THREE.Vector3(
            basePt.x + Math.cos(forkAng + forkSide * 0.22) * rLen * 0.96,
            -0.055,
            basePt.z + Math.sin(forkAng + forkSide * 0.22) * rLen * 0.96
          );
          bodyGeometries.push(
            buildSmoothCurveTube(
              [fStart, fMid, fTip],
              rStartRad * 0.36,
              rStartRad * 0.06,
              5,
              Math.max(4, radialSegs - 3),
              colTrunkDark,
              colTrunk,
              rand,
              3,
              0.10,
              true
            )
          );
        }
      }
    });
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // LAYER 1B: AI-SYNTHESIZED BASAL FOLIAGE ("synthesizedBasalFoliage")
  // (e.g., Long arching green grass/allium blades around the base of a flower stalk)
  // ═══════════════════════════════════════════════════════════════════════════
  {
    const basalParts = buildSynthesizedBasalFoliage(
      el,
      H,
      R,
      mainStemCurves.length > 0 ? mainStemCurves[0].curve : null,
      colTrunk,
      colTrunkDark,
      colLeafMain,
      colLeafTip,
      colFlower,
      colAccent,
      densityMult,
      rand
    );
    for (const bp of basalParts) {
      // Put green basal grass blades into bodyGeometries so they use the organic stem/chlorophyll shader
      // without being tinted by floral iridescence!
      if (
        el.synthesizedBasalFoliage === 'long_grass_blades' ||
        el.stemStructure === 'herbaceous_curved_stalk' ||
        el.canopyElement === 'spherical_bubble_umbel'
      ) {
        bodyGeometries.push(bp);
      } else {
        detailGeometries.push(bp);
      }
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // LAYER 2: SURFACE ELEMENT ALONG STEMS
  // ═══════════════════════════════════════════════════════════════════════════
  if (!isClawOrCrownRosette) {
    applySurfaceElementGeometries(
      el.surfaceElement,
      mainStemCurves,
      bodyGeometries,
      detailGeometries,
      colTrunk,
      colTrunkDark,
      colLeafMain,
      colLeafTip,
      colFlower,
      colAccent,
      leafScale,
      densityMult,
      el.thornDensity ?? 0,
      el.thornLength ?? 1.0,
      rand
    );
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // LAYER 3: CANOPY / FOLIAGE / SYNTHESIZED UMBEL / FLORET / BELL / BUD / CAP / MOSS MANTLE
  // ═══════════════════════════════════════════════════════════════════════════
  const golden = 2.39996323;
  const padSubBranchCurves: { curve: THREE.CatmullRomCurve3; rStart: number; rEnd: number }[] = [];

  if (isMossyDeadwoodTrunk) {
    // 3D Bryophyte Moss Mantle & Gametophyte Filaments hugging the dorsal ridges & crevices of the twisted trunk!
    const mossParts = buildSculptedBarkMossMantle(
      mainStemCurves,
      colLeafMain,
      colLeafTip,
      leafScale,
      densityMult,
      1.05,
      rand
    );
    for (const mp of mossParts) {
      detailGeometries.push(mp);
    }
  } else if (
    el.canopyElement === 'spherical_bubble_umbel' ||
    el.synthesizedHeadTopology === 'spherical_umbel_rays'
  ) {
    // 3D Spherical Bubble / Dandelion / Allium Umbel welded onto each stalk apex!
    canopyAttachmentNodes.forEach((node, nodeIdx) => {
      const inst =
        node.instanceColor ??
        resolveInstanceColors(
          p,
          nodeIdx,
          canopyAttachmentNodes.length,
          colTrunk,
          colLeafMain,
          colLeafTip,
          colFlower,
          colAccent,
          rand
        );
      const umbelScale = Math.max(0.45, node.radius * (node.isPrimaryApex ? 1.15 : 0.8));
      const umbelParts = buildSculptedSphericalBubbleUmbel(
        el,
        umbelScale,
        colTrunk,
        inst.main,
        inst.tip,
        inst.flower,
        inst.accent,
        densityMult,
        rand
      );
      const upDir = new THREE.Vector3(0, 1, 0);
      const aimDir = node.dir.clone().lerp(upDir, 0.72).normalize();
      const qAlign = new THREE.Quaternion().setFromUnitVectors(upDir, aimDir);
      const mat = new THREE.Matrix4().makeRotationFromQuaternion(qAlign);
      mat.setPosition(node.pos.x, node.pos.y, node.pos.z);

      umbelParts.forEach((up) => {
        up.applyMatrix4(mat);
        detailGeometries.push(up);
      });
    });
  } else if (
    el.canopyElement === 'radiating_floret_head' ||
    el.synthesizedHeadTopology === 'layered_petal_starburst'
  ) {
    canopyAttachmentNodes.forEach((node, nodeIdx) => {
      const inst =
        node.instanceColor ??
        resolveInstanceColors(
          p,
          nodeIdx,
          canopyAttachmentNodes.length,
          colTrunk,
          colLeafMain,
          colLeafTip,
          colFlower,
          colAccent,
          rand
        );
      const headScale = Math.max(0.42, node.radius * (node.isPrimaryApex ? 1.12 : 0.78));
      const headParts = buildSculptedRadiatingFloretHead(
        el,
        headScale,
        colTrunk,
        inst.main,
        inst.tip,
        inst.flower,
        inst.accent,
        densityMult,
        rand
      );
      const upDir = new THREE.Vector3(0, 1, 0);
      const aimDir = node.dir.clone().lerp(upDir, 0.65).normalize();
      const qAlign = new THREE.Quaternion().setFromUnitVectors(upDir, aimDir);
      const mat = new THREE.Matrix4().makeRotationFromQuaternion(qAlign);
      mat.setPosition(node.pos.x, node.pos.y, node.pos.z);

      headParts.forEach((hp) => {
        hp.applyMatrix4(mat);
        detailGeometries.push(hp);
      });
    });
  } else if (
    el.canopyElement === 'hanging_bell_cluster' ||
    el.synthesizedHeadTopology === 'hanging_bell_raceme'
  ) {
    canopyAttachmentNodes.forEach((node, nodeIdx) => {
      const inst =
        node.instanceColor ??
        resolveInstanceColors(
          p,
          nodeIdx,
          canopyAttachmentNodes.length,
          colTrunk,
          colLeafMain,
          colLeafTip,
          colFlower,
          colAccent,
          rand
        );
      const bellScale = Math.max(0.4, node.radius * (node.isPrimaryApex ? 1.1 : 0.78));
      const bellParts = buildSculptedHangingBellCluster(
        el,
        bellScale,
        colTrunk,
        inst.main,
        inst.tip,
        inst.flower,
        inst.accent,
        densityMult,
        rand
      );
      const mat = new THREE.Matrix4().makeTranslation(node.pos.x, node.pos.y, node.pos.z);
      bellParts.forEach((bp) => {
        bp.applyMatrix4(mat);
        detailGeometries.push(bp);
      });
    });
  } else if (
    el.canopyElement === 'crystal_prism_crown' ||
    el.synthesizedHeadTopology === 'crystal_spire_cluster'
  ) {
    canopyAttachmentNodes.forEach((node, nodeIdx) => {
      const inst =
        node.instanceColor ??
        resolveInstanceColors(
          p,
          nodeIdx,
          canopyAttachmentNodes.length,
          colTrunk,
          colLeafMain,
          colLeafTip,
          colFlower,
          colAccent,
          rand
        );
      const crownScale = Math.max(0.4, node.radius * (node.isPrimaryApex ? 1.12 : 0.8));
      const crownParts = buildSculptedCrystalPrismCrown(
        el,
        crownScale,
        colTrunk,
        inst.main,
        inst.tip,
        inst.flower,
        inst.accent,
        densityMult,
        rand
      );
      const upDir = new THREE.Vector3(0, 1, 0);
      const aimDir = node.dir.clone().lerp(upDir, 0.65).normalize();
      const qAlign = new THREE.Quaternion().setFromUnitVectors(upDir, aimDir);
      const mat = new THREE.Matrix4().makeRotationFromQuaternion(qAlign);
      mat.setPosition(node.pos.x, node.pos.y, node.pos.z);

      crownParts.forEach((cp) => {
        cp.applyMatrix4(mat);
        detailGeometries.push(cp);
      });
    });
  } else if (
    el.canopyElement === 'procedural_lathe_head' ||
    (allowsCustomSynthTopology && el.synthesizedHeadTopology === 'revolved_lathe_chalice')
  ) {
    canopyAttachmentNodes.forEach((node) => {
      const latheScale = Math.max(0.42, node.radius * (node.isPrimaryApex ? 0.96 : 0.78));
      const latheParts = buildSculptedProceduralLatheHead(
        el,
        latheScale,
        colTrunk,
        colLeafMain,
        colLeafTip,
        colFlower,
        colAccent,
        densityMult,
        rand
      );
      const upDir = new THREE.Vector3(0, 1, 0);
      const aimDir = node.dir.clone().lerp(upDir, 0.65).normalize();
      const qAlign = new THREE.Quaternion().setFromUnitVectors(upDir, aimDir);
      const mat = new THREE.Matrix4().makeRotationFromQuaternion(qAlign);
      mat.setPosition(node.pos.x, node.pos.y, node.pos.z);

      latheParts.forEach((lp) => {
        lp.applyMatrix4(mat);
        detailGeometries.push(lp);
      });
    });
  } else if (
    el.canopyElement === 'custom_spline_leaf_crown' ||
    (allowsCustomSynthTopology && el.synthesizedHeadTopology === 'spline_petal_corona')
  ) {
    canopyAttachmentNodes.forEach((node, nodeIdx) => {
      const inst =
        node.instanceColor ??
        resolveInstanceColors(
          p,
          nodeIdx,
          canopyAttachmentNodes.length,
          colTrunk,
          colLeafMain,
          colLeafTip,
          colFlower,
          colAccent,
          rand
        );
      const splineScale = Math.max(0.42, node.radius * (node.isPrimaryApex ? 1.16 : 0.82));
      const splineParts = buildSculptedSplineLeafCrown(
        el,
        splineScale,
        colTrunk,
        inst.main,
        inst.tip,
        inst.flower,
        inst.accent,
        densityMult,
        rand
      );
      const upDir = new THREE.Vector3(0, 1, 0);
      const aimDir = node.dir.clone().lerp(upDir, 0.58).normalize();
      const qAlign = new THREE.Quaternion().setFromUnitVectors(upDir, aimDir);
      const mat = new THREE.Matrix4().makeRotationFromQuaternion(qAlign);
      mat.setPosition(node.pos.x, node.pos.y, node.pos.z);

      splineParts.forEach((sp) => {
        sp.applyMatrix4(mat);
        detailGeometries.push(sp);
      });
    });
  } else if (el.canopyElement === 'custom_fungi_cap') {
    canopyAttachmentNodes.forEach((node, nodeIdx) => {
      const inst =
        node.instanceColor ??
        resolveInstanceColors(
          p,
          nodeIdx,
          canopyAttachmentNodes.length,
          colTrunk,
          colLeafMain,
          colLeafTip,
          colFlower,
          colAccent,
          rand
        );
      const capScale = Math.max(0.28, node.radius * 1.15);
      const capParts = buildSculptedUmbrellaFungiCap(
        el,
        capScale,
        p.multiColorEnabled ? inst.stalkTip : colTrunkDark,
        inst.main,
        inst.tip,
        inst.flower,
        inst.accent,
        densityMult,
        true,
        rand
      );

      const upDir = new THREE.Vector3(0, 1, 0);
      const aimDir = node.dir.clone().lerp(upDir, 0.72).normalize();
      const qAlign = new THREE.Quaternion().setFromUnitVectors(upDir, aimDir);
      const mat = new THREE.Matrix4().makeRotationFromQuaternion(qAlign);
      mat.setPosition(node.pos.x, node.pos.y, node.pos.z);

      capParts.forEach((cp) => {
        cp.applyMatrix4(mat);
        detailGeometries.push(cp);
      });
    });
  } else if (el.canopyElement === 'stem_hugging_leaves') {
    mainStemCurves.forEach(({ curve, rStart, rEnd }) => {
      const leafNodes = Math.max(
        14,
        Math.round((22 + (p.leafDensity || 5) * 4) * Math.min(1.4, densityMult))
      );
      const frames = computeTwistFreeFrames(curve, leafNodes);

      for (let i = 1; i <= leafNodes; i++) {
        const t = i / (leafNodes + 1);
        // Keep the lower woody trunk rope-like and bare so braided liana bark & roots show clearly
        if (t < 0.28) continue;
        const pt = curve.getPointAt(t);
        const T = frames.tangents[i];
        const N = frames.normals[i];
        const B = frames.binormals[i];
        const rHere = THREE.MathUtils.lerp(rStart, rEnd, Math.pow(t, 0.78));

        const leavesHere = t < 0.45 ? 2 : 3;
        for (let l = 0; l < leavesHere; l++) {
          const ang = i * golden + l * ((Math.PI * 2) / leavesHere);
          const radialOut = new THREE.Vector3(
            Math.cos(ang) * N.x + Math.sin(ang) * B.x,
            Math.cos(ang) * N.y + Math.sin(ang) * B.y,
            Math.cos(ang) * N.z + Math.sin(ang) * B.z
          ).normalize();

          const leafDir = radialOut
            .clone()
            .multiplyScalar(0.68)
            .addScaledVector(T, 0.52)
            .normalize();

          const lSize =
            (0.20 + (1 - t * 0.42) * 0.16) *
            leafScale *
            (0.85 + rand() * 0.3);
          const leafGeo = buildCustomContouredLeaf(
            lSize,
            p.leafWidthRatio || 0.62,
            el.lobeCount || 1,
            p.leafBend || 0.38,
            colLeafMain,
            colLeafTip,
            rand
          );

          const qRot = new THREE.Quaternion().setFromUnitVectors(
            new THREE.Vector3(0, 1, 0),
            leafDir
          );
          const m = new THREE.Matrix4().makeRotationFromQuaternion(qRot);
          m.setPosition(
            pt.x + radialOut.x * rHere * 0.42,
            pt.y + radialOut.y * rHere * 0.42,
            pt.z + radialOut.z * rHere * 0.42
          );
          leafGeo.applyMatrix4(m);
          detailGeometries.push(leafGeo);
        }
      }

      if (el.synthesizedTipPrimitive === 'micro_floret_star') {
        const tipPt = curve.getPointAt(1.0);
        const tipDir = curve.getTangentAt(1.0).normalize();
        const spikeParts = buildConicalFloralSpike(
          el,
          Math.max(0.26, H * 0.085 * leafScale),
          colTrunk,
          colFlower,
          colAccent,
          colFlower,
          colAccent,
          densityMult,
          rand
        );
        const qTip = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), tipDir);
        const mTip = new THREE.Matrix4().makeRotationFromQuaternion(qTip);
        mTip.setPosition(tipPt.x, tipPt.y, tipPt.z);
        spikeParts.forEach((sp) => {
          sp.applyMatrix4(mTip);
          detailGeometries.push(sp);
        });
      }
    });
  } else if (el.canopyElement === 'cloud_bonsai_pads') {
    // True individual bonsai foliage honoring species leaf morphology (`p.foliageType`):
    // builds bifurcating fine woody twigs fanning out from every branch tip and covers
    // every primary tip, forked secondary tip, and mid-twig node with zero naked twigs.
    const folType = p.foliageType || 'ai_custom_element';
    const isNeedlesBonsai =
      folType === 'needles_fascicle' ||
      folType === 'needles_pectinate' ||
      folType === 'needles_radial' ||
      folType === 'needles_scale' ||
      folType === 'needles_rosette';
    const isWeepingBonsai = folType === 'weeping_strands';
    const isBlossomBonsai = folType === 'blossom_clusters';

    let targetVineShape: Exclude<IvyLeafShape, 'none'> = 'jasmine_compound';
    if (folType === 'broadleaf_palmate' || (folType === 'ai_custom_element' && (el.lobeCount || 3) >= 5)) {
      targetVineShape = 'maple_palmate';
    } else if (
      folType === 'weeping_strands' ||
      folType === 'broadleaf_lanceolate' ||
      folType === 'bamboo_lance'
    ) {
      targetVineShape = 'lanceolate_willow';
    } else if (
      folType === 'fronds_fern' ||
      folType === 'fronds_pinnate' ||
      folType === 'fronds_palmate'
    ) {
      targetVineShape = 'fern_pinna';
    } else if (folType === 'broadleaf_heart') {
      targetVineShape = 'heart_cordate';
    } else if (folType === 'broadleaf_ginkgo') {
      targetVineShape = 'ginkgo_fan';
    } else if (folType === 'broadleaf_lobed') {
      targetVineShape = 'english_ivy_5lobe';
    } else {
      targetVineShape = 'jasmine_compound';
    }

    const customLeafDesign = p.customLeaf || null;
    const templateVariants = 3;
    const leafTemplates: THREE.BufferGeometry[] = [];
    const needleTemplates: THREE.BufferGeometry[][] = [];

    const templateLod: PolygonLOD = lod === 'ultra' ? 'medium' : 'low';
    for (let v = 0; v < templateVariants; v++) {
      const bCol = v === 0 ? colLeafDark : colLeafMain;
      const tCol = v === 2 ? colAccent : colLeafTip;
      if (customLeafDesign) {
        leafTemplates.push(
          buildCustomLeafCluster(
            customLeafDesign,
            2.2,
            6,
            templateLod,
            rand,
            1.2
          )
        );
      } else {
        leafTemplates.push(buildSculptedVineLeaf(targetVineShape, bCol, tCol, templateLod, rand));
      }
    }

    const blossomTemplates: THREE.BufferGeometry[] = [];
    if (isBlossomBonsai) {
      const fLod: PolygonLOD = lod === 'ultra' ? 'medium' : 'low';
      for (let v = 0; v < 2; v++) {
        blossomTemplates.push(
          buildSculptedVineFlower(
            v === 0 ? 'jasmine_star_clusters' : 'climbing_rose_rosette',
            v === 0 ? colFlower : colLeafTip,
            colAccent,
            colLeafDark,
            fLod,
            rand
          )
        );
      }
    }

    const basisMat = new THREE.Matrix4();
    const xAxis = new THREE.Vector3();
    const yAxis = new THREE.Vector3();
    const zAxis = new THREE.Vector3();
    const worldUp = new THREE.Vector3(0, 1, 0);
    const altUp = new THREE.Vector3(1, 0, 0);

    const placeAlignedPlusZGeo = (
      srcGeo: THREE.BufferGeometry,
      origin: THREE.Vector3,
      aimDir: THREE.Vector3,
      uniformScale: number,
      rollRad: number
    ) => {
      zAxis.copy(aimDir).normalize();
      const upRef = Math.abs(zAxis.y) > 0.94 ? altUp : worldUp;
      xAxis.crossVectors(upRef, zAxis).normalize();
      yAxis.crossVectors(zAxis, xAxis).normalize();
      if (Math.abs(rollRad) > 0.001) {
        const cR = Math.cos(rollRad);
        const sR = Math.sin(rollRad);
        const rx = xAxis.clone().multiplyScalar(cR).addScaledVector(yAxis, sR);
        const ry = yAxis.clone().multiplyScalar(cR).addScaledVector(xAxis, -sR);
        xAxis.copy(rx);
        yAxis.copy(ry);
      }
      xAxis.multiplyScalar(uniformScale);
      yAxis.multiplyScalar(uniformScale);
      zAxis.multiplyScalar(uniformScale);
      basisMat.makeBasis(xAxis, yAxis, zAxis);
      basisMat.setPosition(origin.x, origin.y, origin.z);
      const clone = srcGeo.clone();
      clone.applyMatrix4(basisMat);
      detailGeometries.push(clone);
    };

    canopyAttachmentNodes.forEach((node) => {
      const isTuleCanopy = el.stemStructure === 'colossal_tule_buttress_mega_trunk';
      const padR = Math.max(0.58, node.radius * (isTuleCanopy ? 0.96 : 1.04));
      const padH = padR * (isTuleCanopy ? 0.68 : 0.44);
      const primaryTwigs = isTuleCanopy ? 6 : 7;
      // Ensure 6-9 leaves per cluster with weeping bamboo soft drop physics
      // Scale proportional to node.radius * 1.85 (multiply current scale by ~4.5 for visible effect)

      interface LeafSprayAnchor {
        pos: THREE.Vector3;
        dir: THREE.Vector3;
        scale: number;
        isTip: boolean;
      }
      const sprayAnchors: LeafSprayAnchor[] = [
        {
          pos: node.pos.clone().add(new THREE.Vector3(0, padH * 0.24, 0)),
          dir: new THREE.Vector3(0, 1, 0),
          scale: padR * 0.34,
          isTip: true,
        },
      ];

      for (let sb = 0; sb < primaryTwigs; sb++) {
        const sbAng = (sb / primaryTwigs) * Math.PI * 2 + (rand() - 0.5) * 0.28;
        const sbDist = padR * (0.48 + (sb % 2) * 0.24);
        const sbEndPos = new THREE.Vector3(
          node.pos.x + Math.cos(sbAng) * sbDist,
          node.pos.y + padH * (isWeepingBonsai ? -0.08 : 0.14 + (sb % 3) * 0.14),
          node.pos.z + Math.sin(sbAng) * sbDist
        );
        const sbMidPos = new THREE.Vector3(
          node.pos.x + Math.cos(sbAng) * sbDist * 0.52,
          node.pos.y + padH * 0.05,
          node.pos.z + Math.sin(sbAng) * sbDist * 0.52
        );

        const twigRStart = Math.max(0.018, node.stemRadius * 0.68);
        const twigREnd = Math.max(0.008, twigRStart * 0.38);
        const twigPts = [node.pos.clone(), sbMidPos, sbEndPos];
        bodyGeometries.push(
          buildSmoothCurveTube(
            twigPts,
            twigRStart,
            twigREnd,
            6,
            Math.max(5, radialSegs - 2),
            colTrunkDark,
            colTrunk,
            rand,
            4,
            0.08,
            false
          )
        );
        padSubBranchCurves.push({
          curve: new THREE.CatmullRomCurve3(twigPts),
          rStart: twigRStart,
          rEnd: twigREnd,
        });

        sprayAnchors.push({
          pos: sbEndPos.clone(),
          dir: new THREE.Vector3(Math.cos(sbAng) * 0.4, 0.9, Math.sin(sbAng) * 0.4).normalize(),
          scale: padR * 0.31,
          isTip: true,
        });
        // Intermediate collar spray along primary twig so branches never look bare halfway out
        sprayAnchors.push({
          pos: sbMidPos.clone().lerp(sbEndPos, 0.55),
          dir: new THREE.Vector3(Math.cos(sbAng) * 0.5, 0.85, Math.sin(sbAng) * 0.5).normalize(),
          scale: padR * 0.24,
          isTip: false,
        });

        // 2 fine secondary forked twigs per primary twig + tip & mid anchors so every small twig bears leaves
        for (let fork = 0; fork < 2; fork++) {
          const fAng = sbAng + (fork === 0 ? -0.58 : 0.58) + (rand() - 0.5) * 0.18;
          const fLen = padR * (0.28 + rand() * 0.16);
          const fOrigin = sbMidPos.clone().lerp(sbEndPos, 0.45 + fork * 0.3);
          const fTip = new THREE.Vector3(
            fOrigin.x + Math.cos(fAng) * fLen,
            fOrigin.y + padH * (isWeepingBonsai ? -0.14 - rand() * 0.12 : 0.16 + rand() * 0.2),
            fOrigin.z + Math.sin(fAng) * fLen
          );
          const fMid = fOrigin.clone().lerp(fTip, 0.52);
          fMid.y += padH * (isWeepingBonsai ? -0.02 : 0.06);
          bodyGeometries.push(
            buildSmoothCurveTube(
              [fOrigin, fMid, fTip],
              twigREnd * 1.15,
              twigREnd * 0.45,
              4,
              4,
              colTrunkDark,
              colTrunk,
              rand,
              0,
              0,
              true
            )
          );
          sprayAnchors.push({
            pos: fTip,
            dir: new THREE.Vector3(Math.cos(fAng) * 0.45, 0.88, Math.sin(fAng) * 0.45).normalize(),
            scale: padR * (0.26 + rand() * 0.08),
            isTip: true,
          });
          sprayAnchors.push({
            pos: fMid,
            dir: new THREE.Vector3(Math.cos(fAng) * 0.55, 0.82, Math.sin(fAng) * 0.55).normalize(),
            scale: padR * 0.21,
            isTip: false,
          });
        }
      }

      const isCompoundShape =
        targetVineShape === 'jasmine_compound' || targetVineShape === 'fern_pinna';
      const leavesPerTip = isCompoundShape
        ? Math.max(4, Math.round(5 * Math.min(1.25, densityMult)))
        : Math.max(6, Math.round(9 * Math.min(1.25, densityMult)));
      // Ensure 6-9 leaves per cluster for taxodium_distichum weeping bamboo soft drop
      const leavesPerMid = isCompoundShape ? 3 : Math.max(6, Math.round(9 * Math.min(1.25, densityMult)));
      const sizeBaseScale = isNeedlesBonsai
        ? isTuleCanopy
          ? 0.84
          : 0.56
        : targetVineShape === 'maple_palmate'
        ? 0.54
        : targetVineShape === 'lanceolate_willow'
        ? 0.48
        : 0.46;

      sprayAnchors.forEach((anchor, aIdx) => {
        const countHere = anchor.isTip ? leavesPerTip : leavesPerMid;
        for (let l = 0; l < countHere; l++) {
          const ringT = l / Math.max(1, countHere);
          const lAng = l * golden + aIdx * 1.37;
          // Start at radial offset 0 on index 0 so a terminal sprig attaches directly at the twig tip
          const spreadR = l === 0 ? 0.0 : anchor.scale * (0.04 + Math.sqrt(ringT) * 0.52);
          // Apply weeping bamboo soft drop physics to ALL canopy attachment nodes
      const verticalSign = isWeepingBonsai ? -0.45 : isTuleCanopy ? 1.55 : 0.85;
          const liftY =
            anchor.scale *
            (verticalSign * (0.02 + (1.0 - ringT * 0.65) * 0.18) + (rand() - 0.5) * 0.06);

          const lx = anchor.pos.x + Math.cos(lAng) * spreadR;
          const lz = anchor.pos.z + Math.sin(lAng) * spreadR;
          const ly = anchor.pos.y + liftY;

          const outDir = new THREE.Vector3(
            Math.cos(lAng) * (0.58 + ringT * 0.36),
            isWeepingBonsai ? -0.35 - ringT * 0.48 : 0.32 - ringT * 0.22 + (rand() - 0.5) * 0.18,
            Math.sin(lAng) * (0.58 + ringT * 0.36)
          ).normalize();

          // Scale clusters proportionally to node.radius * 1.85 (or multiply current scale by ~4.5 for visible effect)
          const sprScale = anchor.scale * sizeBaseScale * (0.86 + rand() * 0.28) * 4.5;
          const rollRad = (rand() - 0.5) * 0.45;
          const tmplIdx = (l + aIdx) % templateVariants;

          if (isNeedlesBonsai) {
            (needleTemplates[tmplIdx] || []).forEach((nPart) => {
              placeAlignedPlusZGeo(
                nPart,
                new THREE.Vector3(lx, ly, lz),
                outDir,
                sprScale,
                rollRad
              );
            });
          } else {
            placeAlignedPlusZGeo(
              leafTemplates[tmplIdx] || leafTemplates[0],
              new THREE.Vector3(lx, ly, lz),
              outDir,
              sprScale,
              rollRad
            );
          }

          if (isBlossomBonsai && blossomTemplates.length > 0 && l % 4 === 1) {
            const fClone = blossomTemplates[(l + aIdx) % blossomTemplates.length].clone();
            const fScale = sprScale * 1.45;
            const fMat = new THREE.Matrix4().makeRotationY(lAng);
            fMat.scale(new THREE.Vector3(fScale, fScale, fScale));
            fMat.setPosition(lx, ly + anchor.scale * 0.06, lz);
            fClone.applyMatrix4(fMat);
            detailGeometries.push(fClone);
          }
        }

        // Extra weeping pendant foliage curtains for Weeping Willow bonsai pads
        if (isWeepingBonsai && anchor.isTip && !isNeedlesBonsai) {
          for (let wDrop = 1; wDrop <= 3; wDrop++) {
            const dropY = anchor.pos.y - wDrop * anchor.scale * 0.34;
            const dropPos = new THREE.Vector3(
              anchor.pos.x + Math.cos(aIdx * 1.7 + wDrop * 0.4) * anchor.scale * 0.14,
              dropY,
              anchor.pos.z + Math.sin(aIdx * 1.7 + wDrop * 0.4) * anchor.scale * 0.14
            );
            const downDir = new THREE.Vector3(
              Math.cos(aIdx + wDrop) * 0.22,
              -0.96,
              Math.sin(aIdx + wDrop) * 0.22
            ).normalize();
            placeAlignedPlusZGeo(
              leafTemplates[(aIdx + wDrop) % templateVariants],
              dropPos,
              downDir,
              anchor.scale * 0.42,
              (rand() - 0.5) * 0.35
            );
          }
        }
      });
    });
  } else if (el.canopyElement === 'spotted_orchid_labellum_corolla') {
    canopyAttachmentNodes.forEach((node, nodeIdx) => {
      const inst =
        node.instanceColor ??
        resolveInstanceColors(
          p,
          nodeIdx,
          canopyAttachmentNodes.length,
          colTrunk,
          colLeafMain,
          colLeafTip,
          colFlower,
          colAccent,
          rand
        );
      const isHeroSingleOrchid =
        canopyAttachmentNodes.length <= 2 || el.stemStructure === 'swollen_ovary_calyx_stem';
      const orchidScale = isHeroSingleOrchid
        ? Math.min(1.15, Math.max(0.45, node.radius * (node.isPrimaryApex ? 0.68 : 0.55)))
        : Math.min(0.38, Math.max(0.18, node.radius * (node.isPrimaryApex ? 1.0 : 0.78)));
      const orchidParts = buildSpottedOrchidLabellumCorolla(
        el,
        orchidScale,
        colTrunk,
        inst.main,
        inst.tip,
        inst.flower,
        inst.accent,
        densityMult,
        rand
      );

      // Seat the orchid's back calyx receptacle (-Z) cleanly onto node.pos, facing outward/forward (+Z)
      // so the stem/pedicel never pokes through the petals and the dorsal sepal stays upright.
      const stemTan = node.dir.clone().normalize();
      const faceDir = node.isPrimaryApex
        ? stemTan.clone().lerp(new THREE.Vector3(0.08, 0.25, 0.96).normalize(), 0.65).normalize()
        : new THREE.Vector3(stemTan.x, Math.max(-0.22, stemTan.y * 0.45), stemTan.z).normalize();
      const worldUp = new THREE.Vector3(0, 1, 0);
      const right = new THREE.Vector3().crossVectors(worldUp, faceDir);
      if (right.lengthSq() < 1e-4) {
        right.set(1, 0, 0);
      } else {
        right.normalize();
      }
      const orthoUp = new THREE.Vector3().crossVectors(faceDir, right).normalize();
      const mat = new THREE.Matrix4().makeBasis(right, orthoUp, faceDir);
      const recepOffset = orchidScale * 0.11;
      mat.setPosition(
        node.pos.x + faceDir.x * recepOffset,
        node.pos.y + faceDir.y * recepOffset,
        node.pos.z + faceDir.z * recepOffset
      );

      orchidParts.forEach((op) => {
        op.applyMatrix4(mat);
        detailGeometries.push(op);
      });
    });
  } else if (el.canopyElement === 'custom_flower_corolla') {
    canopyAttachmentNodes.forEach((node, nodeIdx) => {
      const inst =
        node.instanceColor ??
        resolveInstanceColors(
          p,
          nodeIdx,
          canopyAttachmentNodes.length,
          colTrunk,
          colLeafMain,
          colLeafTip,
          colFlower,
          colAccent,
          rand
        );
      const budScale = Math.min(0.48, Math.max(0.18, node.radius * (node.isPrimaryApex ? 1.05 : 0.78)));
      const budParts = buildSculptedFlowerCorollaOrBud(
        el,
        budScale,
        colTrunk,
        inst.main,
        inst.tip,
        inst.flower,
        densityMult,
        rand
      );

      const stemTan = node.dir.clone().normalize();
      const upDir = new THREE.Vector3(0, 1, 0);
      const qAlign = new THREE.Quaternion().setFromUnitVectors(upDir, stemTan);
      const mat = new THREE.Matrix4().makeRotationFromQuaternion(qAlign);
      mat.setPosition(node.pos.x, node.pos.y, node.pos.z);

      budParts.forEach((bp) => {
        bp.applyMatrix4(mat);
        detailGeometries.push(bp);
      });
    });
  } else if (
    el.canopyElement === 'whorled_calamites_plumes' &&
    el.stemStructure === 'segmented_bamboo_equisetum'
  ) {
    // Tiered internodal whorls perpendicularly along every jointed Calamites/Asterophyllites culm + apical plumes
    mainStemCurves.forEach(({ curve, rStart, rEnd }, culmIdx) => {
      const tiers = Math.max(4, Math.min(7, el.padLayers || 5));
      const bladesPerWhorl = Math.max(
        10,
        Math.round((12 + (el.lobeCount || 2) * 2) * Math.min(1.15, densityMult))
      );
      const isNarrowConical = (el.cupDepth ?? 0.35) >= 0.45;
      const bladeW = Math.max(0.12, Math.min(0.22, p.leafWidthRatio ? p.leafWidthRatio * 0.42 : 0.14));

      for (let tIdx = 0; tIdx < tiers; tIdx++) {
        const u = tIdx / Math.max(1, tiers - 1);
        const ct = THREE.MathUtils.lerp(0.24, 0.94, u);
        const pt = curve.getPointAt(ct);
        const T = curve.getTangentAt(ct).normalize();
        const upAxis = new THREE.Vector3(0, 1, 0);
        const qStem = new THREE.Quaternion().setFromUnitVectors(upAxis, T);
        const rHere = THREE.MathUtils.lerp(rStart, rEnd, ct);
        const whorlSpan = H * THREE.MathUtils.lerp(isNarrowConical ? 0.24 : 0.20, 0.09, Math.pow(u, 0.9)) * leafScale;
        const tiltRad = THREE.MathUtils.lerp(1.22, 0.56, u);

        const inst = resolveInstanceColors(
          p,
          culmIdx + tIdx,
          tiers + mainStemCurves.length,
          colTrunk,
          colLeafMain,
          colLeafTip,
          colFlower,
          colAccent,
          rand
        );

        for (let b = 0; b < bladesPerWhorl; b++) {
          const ang = (b / bladesPerWhorl) * Math.PI * 2 + tIdx * 0.44 + culmIdx * 0.7;
          const bLen = whorlSpan * (0.88 + rand() * 0.22);
          if (isNarrowConical) {
            // Asterophyllites equisetiformis: delicate narrow upward-arching needle whorls encircling every node
            const outR = Math.sin(tiltRad) * bLen;
            const upY = Math.cos(tiltRad) * bLen;
            const p0 = new THREE.Vector3(0, 0, rHere * 0.85);
            const p1 = new THREE.Vector3(0, upY * 0.48, rHere * 0.85 + outR * 0.58);
            const p2 = new THREE.Vector3(0, upY * 1.15, rHere * 0.85 + outR * 0.92);
            const needleTube = buildSmoothCurveTube(
              [p0, p1, p2],
              Math.max(0.012, rHere * 0.22),
              0.004,
              5,
              4,
              inst.main,
              inst.tip,
              rand,
              0,
              0,
              true
            );
            const mLocal = new THREE.Matrix4().makeRotationY(ang);
            const mWorld = new THREE.Matrix4()
              .makeTranslation(pt.x, pt.y, pt.z)
              .multiply(new THREE.Matrix4().makeRotationFromQuaternion(qStem))
              .multiply(mLocal);
            needleTube.applyMatrix4(mWorld);
            detailGeometries.push(needleTube);
          } else {
            const needle = buildCustomContouredLeaf(bLen, bladeW, 1, 0.22, inst.main, inst.tip, rand);
            const mLocal = new THREE.Matrix4()
              .makeRotationY(ang)
              .multiply(new THREE.Matrix4().makeTranslation(0, 0, rHere * 0.9))
              .multiply(new THREE.Matrix4().makeRotationX(tiltRad));
            const mWorld = new THREE.Matrix4()
              .makeTranslation(pt.x, pt.y, pt.z)
              .multiply(new THREE.Matrix4().makeRotationFromQuaternion(qStem))
              .multiply(mLocal);
            needle.applyMatrix4(mWorld);
            detailGeometries.push(needle);
          }
        }
      }

      // Apical fertile strobilus cone crowning each Calamites culm
      const apexPt = curve.getPointAt(1.0);
      const apexTan = curve.getTangentAt(1.0).normalize();
      const coneH = H * 0.085 * leafScale;
      const cone = new THREE.CylinderGeometry(rEnd * 0.45, rEnd * 1.15, coneH, 7, 2);
      cone.translate(0, coneH * 0.45, 0);
      const qApex = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), apexTan);
      const mApex = new THREE.Matrix4()
        .makeTranslation(apexPt.x, apexPt.y, apexPt.z)
        .multiply(new THREE.Matrix4().makeRotationFromQuaternion(qApex));
      cone.applyMatrix4(mApex);
      const cStd = ensureStandardAttributes(cone);
      colorizeGeometryGradient(cStd, colAccent, colFlower, rand, 0.04);
      detailGeometries.push(cStd);
    });
  } else if (!isClawOrCrownRosette || el.canopyElement !== 'thorn_spur_clusters') {
    canopyAttachmentNodes.forEach((node, nodeIdx) => {
      const inst =
        node.instanceColor ??
        resolveInstanceColors(
          p,
          nodeIdx,
          canopyAttachmentNodes.length,
          colTrunk,
          colLeafMain,
          colLeafTip,
          colFlower,
          colAccent,
          rand
        );
      const clusterParts = buildCustomElementFoliageCluster(
        el,
        Math.max(0.35, node.radius),
        inst.main,
        inst.tip,
        inst.flower,
        densityMult,
        rand
      );
      const upDir = new THREE.Vector3(0, 1, 0);
      const aimDir = node.dir.clone().lerp(upDir, 0.62).normalize();
      const qAlign = new THREE.Quaternion().setFromUnitVectors(upDir, aimDir);
      const mat = new THREE.Matrix4().makeRotationFromQuaternion(qAlign);
      mat.setPosition(node.pos.x, node.pos.y, node.pos.z);

      clusterParts.forEach((cp) => {
        cp.applyMatrix4(mat);
        detailGeometries.push(cp);
      });
    });
  }


  // ═══════════════════════════════════════════════════════════════════════════
  // LAYER 4: HANGING / TENDRIL / FILAMENT ELEMENT ("hangingElement")
  // (Skip extra stem filaments if buildSculptedUmbrellaFungiCap already placed under-cap filaments)
  // ═══════════════════════════════════════════════════════════════════════════
  const filCount = Math.max(0, Math.round((el.filamentCount ?? 10) * Math.min(1.4, densityMult)));
  const filLenMult = THREE.MathUtils.clamp(el.filamentLength ?? 1.0, 0.3, 2.2);

  const branchSources =
    padSubBranchCurves.length > 0
      ? [...padSubBranchCurves, ...mainStemCurves.slice(1)]
      : mainStemCurves;

  const effectiveHanging =
    el.canopyElement === 'custom_fungi_cap' && el.hangingElement === 'weeping_filaments'
      ? 'none'
      : el.hangingElement;

  applyHangingElementGeometries(
    effectiveHanging,
    filCount,
    filLenMult,
    branchSources,
    H,
    R,
    leafScale,
    colTrunk,
    colTrunkDark,
    colLeafMain,
    colLeafTip,
    colFlower,
    colAccent,
    bodyGeometries,
    detailGeometries,
    rand
  );

  // ═══════════════════════════════════════════════════════════════════════════
  // HYBRID VLM + PHOTO BOUNDING ENVELOPE & COLOR-MAP PROJECTION
  // Only morphs tree/bonsai crowns; preserves 3D proportions & crisp colors of
  // dedicated flowers, orchids, mushrooms, and rosettes so they are never crushed or muddied!
  // ═══════════════════════════════════════════════════════════════════════════
  const isSculptedFloralFungalOrRosette =
    isFloralBudCanopy ||
    el.canopyElement === 'custom_fungi_cap' ||
    el.canopyElement === 'lacy_veil_spiked_mushroom' ||
    el.canopyElement === 'terraced_pagoda_caps' ||
    el.canopyElement === 'curled_witchhat_mushroom_cap' ||
    el.canopyElement === 'succulent_fleshy_rosettes' ||
    el.canopyElement === 'heliconia_bract_candelabra' ||
    el.canopyElement === 'custom_spline_leaf_crown' ||
    el.canopyElement === 'procedural_lathe_head';

  const hasStylizedOrPatternShader =
    Boolean(p.tonalMode) && p.tonalMode !== 'natural_botanical';

  if (
    el.photoSculptData &&
    (el.photoSculptData.photoEnvelopeStrength ?? 0) > 0.05 &&
    el.canopyElement !== 'photo_sculpted_reconstruction' &&
    !isSculptedFloralFungalOrRosette &&
    Array.isArray(el.photoSculptData.slices) &&
    el.photoSculptData.slices.length >= 6
  ) {
    applyPhotoEnvelopeToGeometries(
      bodyGeometries,
      detailGeometries,
      el.photoSculptData,
      colLeafMain,
      Boolean(p.multiColorEnabled),
      hasStylizedOrPatternShader
    );
  }



  // Global extra gnarled tertiary twigs for any modular tree when tertiaryTwigs > 0
  const globalTertiary = THREE.MathUtils.clamp(p.tertiaryTwigs ?? 0, 0, 1);
  if (
    globalTertiary > 0.05 &&
    el.stemStructure !== 'colossal_tule_buttress_mega_trunk' &&
    mainStemCurves.length > 0
  ) {
    const twigsPerStem = Math.max(1, Math.round(globalTertiary * 3));
    const maxStems = Math.min(mainStemCurves.length, 16);
    for (let sIdx = 0; sIdx < maxStems; sIdx++) {
      const sc = mainStemCurves[sIdx];
      for (let tw = 0; tw < twigsPerStem; tw++) {
        const tAttach = THREE.MathUtils.clamp(0.45 + (tw / Math.max(1, twigsPerStem)) * 0.42 + (rand() - 0.5) * 0.14, 0.35, 0.92);
        const origin = sc.curve.getPointAt(tAttach);
        const tangent = sc.curve.getTangentAt(tAttach).normalize();
        const yaw = Math.atan2(tangent.z, tangent.x) + (tw % 2 === 0 ? 1 : -1) * (0.55 + rand() * 0.65 * (1 + activeGlobalBranchAsymmetry * 0.5));
        const twigLen = Math.max(0.35, H * (0.09 + rand() * 0.08) * (0.65 + globalTertiary * 0.55));
        const tip = new THREE.Vector3(
          origin.x + Math.cos(yaw) * twigLen,
          origin.y + twigLen * (0.25 + (rand() - 0.3) * 0.45),
          origin.z + Math.sin(yaw) * twigLen
        );
        const mid = origin.clone().lerp(tip, 0.5);
        mid.y += (rand() - 0.35) * twigLen * 0.32;
        const r0 = Math.max(0.018, THREE.MathUtils.lerp(sc.rStart, sc.rEnd, tAttach) * 0.48);
        const r1 = Math.max(0.008, r0 * 0.28);
        bodyGeometries.push(
          buildSmoothCurveTube(
            [origin, mid, tip],
            r0,
            r1,
            8,
            Math.max(5, radialSegs - 2),
            colTrunk,
            colAccent || colTrunk,
            rand,
            4,
            0.14,
            true
          )
        );
      }
    }
  }

  activeGlobalBranchChaos = 0;
  activeGlobalBranchAsymmetry = 0;
  activeGlobalTrunkFluting = 0;

  return {
    bodyGeometries,
    detailGeometries,
    skeletonCurves: mainStemCurves,
    canopyNodes: canopyAttachmentNodes,
  };
}

/**
 * Hybrid Bounding Envelope & Color-Map Projector:
 * Gently molds generated botanical 3D geometries to match the uploaded photo's
 * 16-slice silhouette (including multi-interval branch columns) and blends the
 * photo's real 16×16 foreground pixel colors onto vertices while preserving 3D shading.
 */
function applyPhotoEnvelopeToGeometries(
  bodyGeometries: THREE.BufferGeometry[],
  detailGeometries: THREE.BufferGeometry[],
  bp: PhotoSculptBlueprint,
  fallbackHex: string,
  preserveMultiColor = false,
  hasStylizedOrPatternShader = false
): void {
  const strength = THREE.MathUtils.clamp(bp.photoEnvelopeStrength ?? 0.72, 0.05, 1.0);
  const allGeos = [...bodyGeometries, ...detailGeometries];
  if (allGeos.length === 0) return;

  let minY = Infinity;
  let maxY = -Infinity;
  let maxAbsR = 0.25;

  for (const geo of allGeos) {
    const pos = geo.getAttribute('position');
    if (!pos) continue;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      const r = Math.hypot(x, z);
      if (r > maxAbsR) maxAbsR = r;
    }
  }
  if (!Number.isFinite(minY) || !Number.isFinite(maxY) || maxY - minY < 0.15) return;

  const spanY = maxY - minY;
  const targetW = spanY / Math.max(0.45, Math.min(2.4, bp.aspectRatio || 1.0));
  const gridW = Math.max(2, bp.colorGridW || 16);
  const gridH = Math.max(2, bp.colorGridH || 16);

  const c00 = new THREE.Color();
  const c10 = new THREE.Color();
  const c01 = new THREE.Color();
  const c11 = new THREE.Color();
  const cTop = new THREE.Color();
  const cBot = new THREE.Color();
  const cSample = new THREE.Color();
  const cVert = new THREE.Color();

  const sampleGridColor = (uNorm: number, vNorm: number): THREE.Color => {
    const u = THREE.MathUtils.clamp(uNorm, 0, 1) * (gridW - 1);
    const v = THREE.MathUtils.clamp(vNorm, 0, 1) * (gridH - 1);
    const x0 = Math.floor(u);
    const y0 = Math.floor(v);
    const x1 = Math.min(gridW - 1, x0 + 1);
    const y1 = Math.min(gridH - 1, y0 + 1);
    const fx = u - x0;
    const fy = v - y0;
    const hexAt = (gx: number, gy: number) => bp.colorGridHex[gy * gridW + gx] || fallbackHex;
    c00.set(hexAt(x0, y0));
    c10.set(hexAt(x1, y0));
    c01.set(hexAt(x0, y1));
    c11.set(hexAt(x1, y1));
    cBot.copy(c00).lerp(c10, fx);
    cTop.copy(c01).lerp(c11, fx);
    return cSample.copy(cBot).lerp(cTop, fy);
  };

  const slices = bp.slices;
  const sampleSliceAt = (yNorm: number) => {
    const fIdx = THREE.MathUtils.clamp(yNorm, 0, 1) * (slices.length - 1);
    const i0 = Math.floor(fIdx);
    const i1 = Math.min(slices.length - 1, i0 + 1);
    const t = fIdx - i0;
    return {
      cx: THREE.MathUtils.lerp(slices[i0].cx, slices[i1].cx, t),
      hw: THREE.MathUtils.lerp(slices[i0].hw, slices[i1].hw, t),
      intervals: t < 0.5 ? slices[i0].intervals : slices[i1].intervals,
    };
  };

  const morphGeometries = (
    geos: THREE.BufferGeometry[],
    envelopeWeight: number,
    colorBlendWeight: number
  ) => {
    for (const geo of geos) {
      const pos = geo.getAttribute('position');
      if (!pos) continue;
      const col = geo.getAttribute('color');

      for (let i = 0; i < pos.count; i++) {
        let x = pos.getX(i);
        const y = pos.getY(i);
        let z = pos.getZ(i);
        const yNorm = THREE.MathUtils.clamp((y - minY) / spanY, 0, 1);
        const rootSafe = THREE.MathUtils.smoothstep(yNorm, 0.14, 0.34);
        const effEnv = envelopeWeight * rootSafe;
        const sl = sampleSliceAt(yNorm);

        // 1. Gently conform radial spread & horizontal centerline to the photo's silhouette
        const targetCx = sl.cx * targetW * 0.55;
        const targetMaxR = Math.max(0.12, sl.hw * targetW * 1.08);
        const rNow = Math.hypot(x, z);

        if (rNow > targetMaxR && effEnv > 0) {
          const clampedR = THREE.MathUtils.lerp(rNow, targetMaxR, effEnv * strength);
          const ratio = clampedR / Math.max(1e-4, rNow);
          x *= ratio;
          z *= ratio;
        }

        // Shift gently toward the photo's centerline lean (only above root collar)
        const leanFactor = Math.min(1, yNorm * 2.2) * effEnv * strength * 0.42;
        x += targetCx * leanFactor;

        // If the photo has separated multi-branch intervals at this height, subtly pull
        // foliage/branches toward their nearest detected column center
        if (
          bp.hasMultiBranchGaps &&
          sl.intervals &&
          sl.intervals.length >= 2 &&
          effEnv > 0.14
        ) {
          let nearestCx = sl.intervals[0].cx * targetW * 0.72;
          let bestDist = Math.abs(x - nearestCx);
          for (let k = 1; k < sl.intervals.length; k++) {
            const candCx = sl.intervals[k].cx * targetW * 0.72;
            const d = Math.abs(x - candCx);
            if (d < bestDist) {
              bestDist = d;
              nearestCx = candCx;
            }
          }
          x = THREE.MathUtils.lerp(x, nearestCx, 0.16 * effEnv * strength);
        }

        pos.setXYZ(i, x, y, z);

        // 2. Project exact 16×16 photo pixel color smoothly onto vertex colors (with gray-halo saturation guard)
        if (col && colorBlendWeight > 0) {
          const photoU = THREE.MathUtils.clamp(0.5 + (x / Math.max(0.35, maxAbsR * 1.15)) * 0.46, 0, 1);
          const pc = sampleGridColor(photoU, yNorm);
          const maxC = Math.max(pc.r, pc.g, pc.b);
          const minC = Math.min(pc.r, pc.g, pc.b);
          const sat = maxC > 0.001 ? (maxC - minC) / maxC : 0;
          // Reduce weight if sampled photo pixel is desaturated/grayish due to background edge bleed
          const satGuard = sat < 0.14 ? 0.25 : 1.0;

          cVert.setRGB(col.getX(i), col.getY(i), col.getZ(i));
          cVert.lerp(pc, colorBlendWeight * strength * satGuard);
          col.setXYZ(i, cVert.r, cVert.g, cVert.b);
        }
      }

      pos.needsUpdate = true;
      if (col) col.needsUpdate = true;
      // Do NOT call geo.computeVertexNormals() here: geometries are non-indexed after ensureStandardAttributes(),
      // so recomputing normals would overwrite smooth normals with flat low-poly faceted triangles!
    }
  };

  // Both detail geometries AND body twigs/branches share the identical spatial warp (envelopeWeight = 0.24)
  // so small outer twigs stay perfectly attached inside their leaf clusters while roots remain undisturbed.
  // Lower photo tint weight when shader already drives patterns/translucency/multicolor so contrast stays crisp.
  const detailColorWeight =
    preserveMultiColor || hasStylizedOrPatternShader ? 0.12 : 0.38;

  morphGeometries(detailGeometries, 0.24, detailColorWeight);
  morphGeometries(bodyGeometries, 0.24, 0.0);
}

/**
 * Distinctive signature color palettes and scales for each tip primitive,
 * ensuring Part Picker miniatures render isolated, high-contrast, macro 3D views.
 */
export const TIP_SIGNATURE_PALETTES: Record<
  string,
  {
    stem: string;
    core: string;
    outer: string;
    highlight: string;
    radius: number;
    openness?: number;
  }
> = {
  iridescent_bubble: {
    stem: '#0f766e',
    core: '#38bdf8',
    outer: '#c084fc',
    highlight: '#ffffff',
    radius: 0.95,
  },
  dewy_droplet: {
    stem: '#15803d',
    core: '#fbbf24',
    outer: '#f59e0b',
    highlight: '#ffffff',
    radius: 0.95,
  },
  micro_floret_star: {
    stem: '#166534',
    core: '#facc15',
    outer: '#f43f5e',
    highlight: '#ffe4e6',
    radius: 0.9,
    openness: 0.95,
  },
  cupped_bell_calyx: {
    stem: '#1e3a5f',
    core: '#06b6d4',
    outer: '#38bdf8',
    highlight: '#f43f5e',
    radius: 0.85,
    openness: 0.85,
  },
  faceted_crystal_gem: {
    stem: '#312e81',
    core: '#a855f7',
    outer: '#06b6d4',
    highlight: '#ffffff',
    radius: 0.85,
  },
  spotted_spore_dome: {
    stem: '#e2e8f0',
    core: '#dc2626',
    outer: '#ef4444',
    highlight: '#fef9c3',
    radius: 0.9,
  },
  lanceolate_blade: {
    stem: '#14532d',
    core: '#059669',
    outer: '#84cc16',
    highlight: '#6ee7b7',
    radius: 0.95,
  },
  bryophyte_moss_pad: {
    stem: '#78350f',
    core: '#4d7c0f',
    outer: '#84cc16',
    highlight: '#bef264',
    radius: 0.95,
  },
  scifi_plasma_orb: {
    stem: '#0f172a',
    core: '#00f0ff',
    outer: '#8b5cf6',
    highlight: '#ffffff',
    radius: 0.9,
  },
  spiked_seed_burr: {
    stem: '#78350f',
    core: '#92400e',
    outer: '#d97706',
    highlight: '#fde047',
    radius: 0.85,
  },
  winged_helicoid_seed: {
    stem: '#713f12',
    core: '#92400e',
    outer: '#10b981',
    highlight: '#a3e635',
    radius: 0.9,
  },
  crowned_pomegranate_pod: {
    stem: '#78350f',
    core: '#991b1b',
    outer: '#e11d48',
    highlight: '#f59e0b',
    radius: 0.9,
  },
  recurved_thorn_claw: {
    stem: '#334155',
    core: '#1e293b',
    outer: '#b91c1c',
    highlight: '#fca5a5',
    radius: 0.9,
  },
  feathery_pappus_plume: {
    stem: '#475569',
    core: '#334155',
    outer: '#f8fafc',
    highlight: '#ffffff',
    radius: 0.9,
  },
  sucker_tentacle_cup: {
    stem: '#881337',
    core: '#f472b6',
    outer: '#fb7185',
    highlight: '#fda4af',
    radius: 0.88,
  },
  granulated_berry_cluster: {
    stem: '#14532d',
    core: '#581c87',
    outer: '#c026d3',
    highlight: '#f472b6',
    radius: 0.88,
  },
  fuzzy_pom_floret_tuft: {
    stem: '#15803d',
    core: '#d97706',
    outer: '#facc15',
    highlight: '#fef08a',
    radius: 0.88,
  },
};

/**
 * Builds an isolated macro 3D Group for a single SynthesizedTipPrimitive atop a short pedicel,
 * so Part Picker thumbnails clearly depict the exact 3D shape of each tip primitive.
 */
export function buildIsolatedTipPreviewGroup(
  primitiveType: string,
  colors: {
    trunk?: string;
    main?: string;
    tip?: string;
    flower?: string;
    accent?: string;
  } = {}
): THREE.Group {
  let s = 4242;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const sig = TIP_SIGNATURE_PALETTES[primitiveType] || {
    stem: colors.trunk || '#3f6212',
    core: colors.tip || '#86efac',
    outer: colors.flower || '#f472b6',
    highlight: colors.accent || '#38bdf8',
    radius: 0.88,
    openness: 0.85,
  };

  const group = new THREE.Group();
  // Small, subtle pedicel base receptacle at the bottom
  const pedicelPts = [
    new THREE.Vector3(0, -0.28, 0),
    new THREE.Vector3(0.012, -0.14, 0.008),
    new THREE.Vector3(0, 0, 0),
  ];
  const stemGeo = buildSmoothCurveTube(
    pedicelPts,
    0.055,
    0.035,
    8,
    6,
    sig.stem,
    sig.core,
    rand,
    3,
    0.04,
    false
  );
  const stemMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.45,
    metalness: 0.05,
  });
  group.add(new THREE.Mesh(stemGeo, stemMat));

  // The tip primitive sits squarely at (0, 0, 0) pointing UP (0, 1, 0)
  const tipParts = buildSynthesizedTipPrimitive(
    primitiveType,
    sig.radius,
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 1, 0),
    sig.core,
    sig.outer,
    sig.highlight,
    1.15,
    rand,
    sig.openness ?? 0.85
  );

  if (tipParts.length > 0) {
    const tipMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.28,
      metalness: 0.12,
      side: THREE.DoubleSide,
    });
    tipParts.forEach((geo) => {
      group.add(new THREE.Mesh(geo, tipMat));
    });
  }

  return group;
}

function applySurfaceElementGeometries(
  surfaceType: SurfaceElementType,
  mainStemCurves: { curve: THREE.CatmullRomCurve3; rStart: number; rEnd: number }[],
  bodyGeometries: THREE.BufferGeometry[],
  detailGeometries: THREE.BufferGeometry[],
  colTrunk: string,
  colTrunkDark: string,
  colLeafMain: string,
  colLeafTip: string,
  colFlower: string,
  colAccent: string,
  leafScale: number,
  densityMult: number,
  thornDensity: number,
  thornLength: number,
  rand: () => number
): void {
  if (surfaceType === 'braided_vines') {
    mainStemCurves.slice(0, 4).forEach(({ curve, rStart, rEnd }, idx) => {
      const strands = idx === 0 ? 5 : 3;
      const steps = 34;
      const frames = computeTwistFreeFrames(curve, steps);

      for (let st = 0; st < strands; st++) {
        const vPts: THREE.Vector3[] = [];
        const phase = (st / strands) * Math.PI * 2;
        for (let i = 0; i <= steps; i++) {
          const t = i / steps;
          const pt = curve.getPointAt(t);
          const N = frames.normals[i];
          const B = frames.binormals[i];
          const rStem = THREE.MathUtils.lerp(rStart, rEnd, Math.pow(t, 0.78));
          const ang = phase + t * Math.PI * 5.5;
          const endTaper = Math.sin(t * Math.PI);
          const offsetR = rStem * 0.55 * endTaper;

          vPts.push(
            new THREE.Vector3(
              pt.x + offsetR * (Math.cos(ang) * N.x + Math.sin(ang) * B.x),
              Math.max(-0.03, pt.y + offsetR * (Math.cos(ang) * N.y + Math.sin(ang) * B.y)),
              pt.z + offsetR * (Math.cos(ang) * N.z + Math.sin(ang) * B.z)
            )
          );
        }
        bodyGeometries.push(
          buildSmoothCurveTube(
            vPts,
            rStart * 0.28,
            rEnd * 0.26,
            Math.max(16, Math.round(24 * densityMult)),
            5,
            colTrunkDark,
            colLeafMain,
            rand,
            0,
            0,
            true
          )
        );
      }
    });
  } else if (surfaceType === 'curved_thorns_spines') {
    const thornMult = Math.max(0.4, thornDensity || 1.0);
    const thornScale = Math.max(0.4, thornLength || 1.0);

    mainStemCurves.forEach(({ curve, rStart, rEnd }) => {
      const thornCount = Math.max(
        6,
        Math.round(14 * thornMult * Math.min(1.3, densityMult))
      );
      const frames = computeTwistFreeFrames(curve, thornCount);

      for (let i = 1; i < thornCount; i++) {
        const t = i / thornCount;
        const pt = curve.getPointAt(t);
        const T = frames.tangents[i];
        const N = frames.normals[i];
        const B = frames.binormals[i];
        const rHere = THREE.MathUtils.lerp(rStart, rEnd, Math.pow(t, 0.78));

        for (let k = 0; k < 2; k++) {
          const theta = i * 2.39996 + k * Math.PI;
          const outDir = new THREE.Vector3(
            Math.cos(theta) * N.x + Math.sin(theta) * B.x,
            Math.cos(theta) * N.y + Math.sin(theta) * B.y,
            Math.cos(theta) * N.z + Math.sin(theta) * B.z
          ).normalize();

          const tLen = Math.max(0.06, rHere * 2.2 * thornScale * (1.1 - t * 0.35));
          const tBaseR = Math.max(0.014, rHere * 0.38);

          const p0 = pt.clone();
          const p1 = pt
            .clone()
            .addScaledVector(outDir, rHere + tLen * 0.55)
            .addScaledVector(T, tLen * 0.2);
          const p2 = p1
            .clone()
            .addScaledVector(outDir, tLen * 0.45)
            .addScaledVector(T, tLen * 0.38);

          detailGeometries.push(
            buildSmoothCurveTube(
              [p0, p1, p2],
              tBaseR,
              0.002,
              5,
              4,
              colLeafMain,
              colLeafTip,
              rand,
              0,
              0,
              true
            )
          );
        }
      }
    });
  } else if (surfaceType === 'moss_lichen_bark') {
    const barkMossParts = buildSculptedBarkMossMantle(
      mainStemCurves.slice(0, 4),
      colLeafMain,
      colLeafTip,
      leafScale * 0.78,
      densityMult,
      0.55,
      rand
    );
    for (const mp of barkMossParts) {
      detailGeometries.push(mp);
    }
  } else if (surfaceType === 'strangler_root_web') {
    mainStemCurves.slice(0, 6).forEach(({ curve, rStart, rEnd }, idx) => {
      const pairs = idx === 0 ? 3 : 2;
      const steps = 28;
      const frames = computeTwistFreeFrames(curve, steps);

      for (let pIdx = 0; pIdx < pairs; pIdx++) {
        for (const dirSign of [-1, 1]) {
          const rPts: THREE.Vector3[] = [];
          const phase = (pIdx / pairs) * Math.PI * 2 + (dirSign < 0 ? 0.5 : 0);
          for (let i = 0; i <= steps; i++) {
            const t = i / steps;
            const pt = curve.getPointAt(t);
            const N = frames.normals[i];
            const B = frames.binormals[i];
            const rStem = THREE.MathUtils.lerp(rStart, rEnd, Math.pow(t, 0.78));
            const ang = phase + dirSign * t * Math.PI * 3.8;
            const flare = t < 0.22 && idx === 0 ? (1 - t / 0.22) * rStart * 0.75 : 0;
            const offsetR = rStem * 0.82 + flare;
            rPts.push(
              new THREE.Vector3(
                pt.x + offsetR * (Math.cos(ang) * N.x + Math.sin(ang) * B.x),
                Math.max(-0.04, pt.y + offsetR * (Math.cos(ang) * N.y + Math.sin(ang) * B.y)),
                pt.z + offsetR * (Math.cos(ang) * N.z + Math.sin(ang) * B.z)
              )
            );
          }
          bodyGeometries.push(
            buildSmoothCurveTube(
              rPts,
              rStart * 0.22,
              rEnd * 0.18,
              Math.max(14, Math.round(20 * densityMult)),
              5,
              colTrunkDark,
              colAccent,
              rand,
              3,
              0.12,
              true
            )
          );
        }
      }
    });
  } else if (surfaceType === 'rose_hooked_prickles') {
    const thornMult = Math.max(0.5, thornDensity || 1.1);
    const thornScale = Math.max(0.5, thornLength || 1.0);
    mainStemCurves.forEach(({ curve, rStart, rEnd }) => {
      const prickleCount = Math.max(8, Math.round(16 * thornMult * Math.min(1.3, densityMult)));
      const frames = computeTwistFreeFrames(curve, prickleCount);
      for (let i = 1; i < prickleCount; i++) {
        const t = i / prickleCount;
        const pt = curve.getPointAt(t);
        const T = frames.tangents[i];
        const N = frames.normals[i];
        const B = frames.binormals[i];
        const rHere = THREE.MathUtils.lerp(rStart, rEnd, Math.pow(t, 0.78));
        const theta = i * 2.39996;
        const outDir = new THREE.Vector3(
          Math.cos(theta) * N.x + Math.sin(theta) * B.x,
          Math.cos(theta) * N.y + Math.sin(theta) * B.y,
          Math.cos(theta) * N.z + Math.sin(theta) * B.z
        ).normalize();
        const pLen = Math.max(0.07, rHere * 2.4 * thornScale);
        const p0 = pt.clone().addScaledVector(outDir, rHere * 0.45);
        const p1 = pt
          .clone()
          .addScaledVector(outDir, rHere + pLen * 0.62)
          .addScaledVector(T, pLen * 0.08);
        const p2 = p1
          .clone()
          .addScaledVector(outDir, pLen * 0.35)
          .addScaledVector(T, -pLen * 0.42);
        const prickle = buildSmoothCurveTube(
          [p0, p1, p2],
          Math.max(0.02, rHere * 0.48),
          0.002,
          6,
          4,
          colTrunkDark,
          colFlower,
          rand,
          0,
          0,
          true
        );
        detailGeometries.push(prickle);
      }
    });
  } else if (surfaceType === 'cactus_areole_spine_bursts') {
    const thornMult = Math.max(0.5, thornDensity || 1.1);
    const thornScale = Math.max(0.5, thornLength || 1.15);
    mainStemCurves.slice(0, 6).forEach(({ curve, rStart, rEnd }) => {
      const areoleSteps = Math.max(6, Math.round(11 * thornMult * Math.min(1.25, densityMult)));
      const frames = computeTwistFreeFrames(curve, areoleSteps);
      for (let i = 1; i < areoleSteps; i++) {
        const t = i / areoleSteps;
        const pt = curve.getPointAt(t);
        const T = frames.tangents[i];
        const N = frames.normals[i];
        const B = frames.binormals[i];
        const rHere = THREE.MathUtils.lerp(rStart, rEnd, Math.pow(t, 0.78));
        for (let row = 0; row < 3; row++) {
          const theta = i * 1.15 + (row / 3) * Math.PI * 2;
          const outDir = new THREE.Vector3(
            Math.cos(theta) * N.x + Math.sin(theta) * B.x,
            Math.cos(theta) * N.y + Math.sin(theta) * B.y,
            Math.cos(theta) * N.z + Math.sin(theta) * B.z
          ).normalize();
          const sideDir = new THREE.Vector3().crossVectors(outDir, T).normalize();
          const areolePos = pt.clone().addScaledVector(outDir, rHere * 0.88);
          const spineVectors = [
            outDir.clone(),
            outDir.clone().addScaledVector(T, 0.45).normalize(),
            outDir.clone().addScaledVector(T, -0.45).normalize(),
            outDir.clone().addScaledVector(sideDir, 0.45).normalize(),
            outDir.clone().addScaledVector(sideDir, -0.45).normalize(),
          ];
          spineVectors.forEach((sVec, sIdx) => {
            const sLen =
              Math.max(0.08, rHere * (sIdx === 0 ? 2.8 : 1.85) * thornScale) *
              (1.05 - t * 0.25);
            const tipPos = areolePos.clone().addScaledVector(sVec, sLen);
            const midPos = areolePos.clone().lerp(tipPos, 0.5);
            detailGeometries.push(
              buildSmoothCurveTube(
                [areolePos.clone().addScaledVector(outDir, -rHere * 0.2), midPos, tipPos],
                Math.max(0.008, rHere * (sIdx === 0 ? 0.18 : 0.12)),
                0.0015,
                3,
                4,
                colAccent,
                colLeafTip,
                rand,
                0,
                0,
                true
              )
            );
          });
        }
      }
    });
  } else if (surfaceType === 'armored_dragon_scales') {
    mainStemCurves.slice(0, 5).forEach(({ curve, rStart, rEnd }) => {
      const rings = Math.max(8, Math.round(14 * Math.min(1.3, densityMult)));
      const frames = computeTwistFreeFrames(curve, rings);
      for (let i = 1; i < rings; i++) {
        const t = i / rings;
        const pt = curve.getPointAt(t);
        const T = frames.tangents[i];
        const N = frames.normals[i];
        const B = frames.binormals[i];
        const rHere = THREE.MathUtils.lerp(rStart, rEnd, Math.pow(t, 0.78));
        const scalesInRing = 5;
        for (let s = 0; s < scalesInRing; s++) {
          const theta = (s / scalesInRing) * Math.PI * 2 + (i % 2) * (Math.PI / scalesInRing);
          const outDir = new THREE.Vector3(
            Math.cos(theta) * N.x + Math.sin(theta) * B.x,
            Math.cos(theta) * N.y + Math.sin(theta) * B.y,
            Math.cos(theta) * N.z + Math.sin(theta) * B.z
          ).normalize();
          const scaleDir = outDir.clone().multiplyScalar(0.58).addScaledVector(T, 0.65).normalize();
          const scLen = Math.max(0.08, rHere * 1.45);
          const scGeo = buildCustomContouredLeaf(
            scLen,
            0.78,
            1,
            0.22,
            colTrunkDark,
            colAccent,
            rand
          );
          const qRot = new THREE.Quaternion().setFromUnitVectors(
            new THREE.Vector3(0, 1, 0),
            scaleDir
          );
          const m = new THREE.Matrix4().makeRotationFromQuaternion(qRot);
          m.setPosition(
            pt.x + outDir.x * rHere * 0.72,
            pt.y + outDir.y * rHere * 0.72,
            pt.z + outDir.z * rHere * 0.72
          );
          scGeo.applyMatrix4(m);
          detailGeometries.push(scGeo);
        }
      }
    });
  } else if (surfaceType === 'shelf_fungi_conks') {
    mainStemCurves.slice(0, 4).forEach(({ curve, rStart, rEnd }, cIdx) => {
      const conkCount = cIdx === 0 ? 9 : 4;
      const frames = computeTwistFreeFrames(curve, conkCount + 2);
      for (let i = 1; i <= conkCount; i++) {
        const t = 0.14 + (i / (conkCount + 1)) * 0.72;
        const pt = curve.getPointAt(t);
        const N = frames.normals[i];
        const B = frames.binormals[i];
        const rHere = THREE.MathUtils.lerp(rStart, rEnd, Math.pow(t, 0.78));
        const theta = i * 2.39996 + cIdx * 1.1;
        const outDir = new THREE.Vector3(
          Math.cos(theta) * N.x + Math.sin(theta) * B.x,
          0,
          Math.cos(theta) * N.z + Math.sin(theta) * B.z
        ).normalize();
        const conkR = Math.max(0.09, rHere * (1.25 + (i % 3) * 0.35) * leafScale);
        const conkGeo = new THREE.CylinderGeometry(
          conkR,
          conkR * 0.65,
          conkR * 0.28,
          14,
          2,
          false,
          -Math.PI * 0.62,
          Math.PI * 1.24
        );
        const cPos = conkGeo.attributes.position as THREE.BufferAttribute;
        for (let v = 0; v < cPos.count; v++) {
          const vx = cPos.getX(v);
          const vy = cPos.getY(v);
          const vz = cPos.getZ(v);
          const rDist = Math.sqrt(vx * vx + vz * vz) / Math.max(0.001, conkR);
          const ringWave = Math.sin(rDist * Math.PI * 4) * conkR * 0.04;
          cPos.setY(v, vy + ringWave);
        }
        conkGeo.computeVertexNormals();
        colorizeGeometryByHeight(conkGeo, colLeafMain, colLeafTip, -conkR * 0.15, conkR * 0.2);
        const yaw = Math.atan2(outDir.x, outDir.z);
        conkGeo.rotateY(yaw);
        conkGeo.translate(
          pt.x + outDir.x * rHere * 0.65,
          pt.y,
          pt.z + outDir.z * rHere * 0.65
        );
        detailGeometries.push(conkGeo);
      }
    });
  } else if (surfaceType === 'biolum_nodule_pustules') {
    mainStemCurves.slice(0, 6).forEach(({ curve, rStart, rEnd }) => {
      const noduleSteps = Math.max(7, Math.round(12 * Math.min(1.3, densityMult)));
      const frames = computeTwistFreeFrames(curve, noduleSteps);
      for (let i = 1; i < noduleSteps; i++) {
        const t = i / noduleSteps;
        const pt = curve.getPointAt(t);
        const N = frames.normals[i];
        const B = frames.binormals[i];
        const rHere = THREE.MathUtils.lerp(rStart, rEnd, Math.pow(t, 0.78));
        for (let k = 0; k < 2; k++) {
          const theta = i * 2.39996 + k * Math.PI * 0.95;
          const outDir = new THREE.Vector3(
            Math.cos(theta) * N.x + Math.sin(theta) * B.x,
            Math.cos(theta) * N.y + Math.sin(theta) * B.y,
            Math.cos(theta) * N.z + Math.sin(theta) * B.z
          ).normalize();
          const nodR = Math.max(0.024, rHere * (0.18 + (i % 3) * 0.06));
          const nodGeo = new THREE.IcosahedronGeometry(nodR, 1);
          colorizeGeometryByHeight(nodGeo, colFlower, colAccent, -nodR, nodR);
          nodGeo.translate(
            pt.x + outDir.x * (rHere * 0.88),
            pt.y + outDir.y * (rHere * 0.88),
            pt.z + outDir.z * (rHere * 0.88)
          );
          detailGeometries.push(nodGeo);
        }
      }
    });
  } else if (surfaceType === 'rhomboid_pinecone_scales') {
    mainStemCurves.slice(0, 4).forEach(({ curve, rStart, rEnd }) => {
      const rings = Math.max(14, Math.round(22 * Math.min(1.25, densityMult)));
      const frames = computeTwistFreeFrames(curve, rings);
      for (let i = 1; i < rings; i++) {
        const t = i / rings;
        const pt = curve.getPointAt(t);
        const T = frames.tangents[i];
        const N = frames.normals[i];
        const B = frames.binormals[i];
        const rHere = THREE.MathUtils.lerp(rStart, rEnd, Math.pow(t, 0.75));
        for (let s = 0; s < 8; s++) {
          const theta = (s / 8) * Math.PI * 2 + (i % 2) * (Math.PI / 8);
          const outDir = new THREE.Vector3(
            Math.cos(theta) * N.x + Math.sin(theta) * B.x,
            Math.cos(theta) * N.y + Math.sin(theta) * B.y,
            Math.cos(theta) * N.z + Math.sin(theta) * B.z
          )
            .addScaledVector(T, 0.35)
            .normalize();
          const scGeo = new THREE.IcosahedronGeometry(Math.max(0.045, rHere * 0.44), 0);
          scGeo.scale(1.05, 1.15, 0.42);
          scGeo.applyMatrix4(
            new THREE.Matrix4().makeRotationFromQuaternion(
              new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), outDir)
            )
          );
          scGeo.translate(
            pt.x + outDir.x * rHere * 0.80,
            pt.y + outDir.y * rHere * 0.80,
            pt.z + outDir.z * rHere * 0.80
          );
          const sStd = ensureStandardAttributes(scGeo);
          colorizeGeometryGradient(sStd, colTrunkDark, colTrunk, rand, 0.04);
          bodyGeometries.push(sStd);
        }
      }
    });
  } else if (surfaceType === 'fleshy_tubercles_warts') {
    mainStemCurves.slice(0, 10).forEach(({ curve, rStart, rEnd }, curveIdx) => {
      const pMid = curve.getPointAt(0.5);
      const isStraightLatheAxis =
        curveIdx === 0 &&
        mainStemCurves.length > 1 &&
        rStart > rEnd * 1.65 &&
        Math.hypot(pMid.x, pMid.z) < 0.04;
      if (isStraightLatheAxis) return;
      const steps = Math.max(12, Math.round(18 * Math.min(1.25, densityMult)));
      const frames = computeTwistFreeFrames(curve, steps);
      const wartsPerRing = 5;
      for (let i = 1; i <= steps; i++) {
        const t = i / (steps + 0.5);
        const pt = curve.getPointAt(t);
        const T = frames.tangents[Math.min(i, frames.tangents.length - 1)];
        const N = frames.normals[Math.min(i, frames.normals.length - 1)];
        const B = frames.binormals[Math.min(i, frames.binormals.length - 1)];
        const rHere = THREE.MathUtils.lerp(rStart, rEnd, Math.pow(t, 0.85));
        for (let k = 0; k < wartsPerRing; k++) {
          const theta = i * 0.65 + (k / wartsPerRing) * Math.PI * 2 + rand() * 0.25;
          const outDir = new THREE.Vector3(
            Math.cos(theta) * N.x + Math.sin(theta) * B.x,
            Math.cos(theta) * N.y + Math.sin(theta) * B.y,
            Math.cos(theta) * N.z + Math.sin(theta) * B.z
          ).normalize();
          const isPolypCrater = k === 0 && i % 3 === 1 && rHere >= 0.12 && colFlower.toLowerCase() !== colTrunk.toLowerCase();
          const wartR = Math.min(0.09, Math.max(0.018, rHere * (0.24 + rand() * 0.10)));
          if (isPolypCrater) {
            // Sculpted radial fluted coral polyp crater protruding cleanly from the column surface
            const rimR = wartR * 1.18;
            const qOrient = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), outDir);
            const mPolyp = new THREE.Matrix4().makeRotationFromQuaternion(qOrient);
            mPolyp.setPosition(
              pt.x + outDir.x * rHere * 0.96,
              pt.y + outDir.y * rHere * 0.96,
              pt.z + outDir.z * rHere * 0.96
            );

            const cup = new THREE.TorusGeometry(rimR * 0.65, rimR * 0.34, 6, 12);
            cup.applyMatrix4(mPolyp);
            const cStd = ensureStandardAttributes(cup);
            colorizeGeometryGradient(cStd, colLeafMain, colFlower, rand, 0.04);
            detailGeometries.push(cStd);

            const innerCore = new THREE.SphereGeometry(rimR * 0.56, 10, 6);
            innerCore.scale(1.0, 1.0, 0.35);
            innerCore.applyMatrix4(mPolyp);
            const icStd = ensureStandardAttributes(innerCore);
            colorizeGeometryGradient(icStd, colAccent, colFlower, rand, 0.03);
            detailGeometries.push(icStd);
          } else {
            const wartGeo = new THREE.IcosahedronGeometry(wartR, 1);
            wartGeo.scale(1.0, 0.78, 1.0);
            const wobbleDir = outDir.clone().addScaledVector(T, (rand() - 0.5) * 0.15).normalize();
            wartGeo.translate(
              pt.x + wobbleDir.x * rHere * 0.94,
              pt.y + wobbleDir.y * rHere * 0.94,
              pt.z + wobbleDir.z * rHere * 0.94
            );
            const wStd = ensureStandardAttributes(wartGeo);
            colorizeGeometryGradient(wStd, colLeafMain, colLeafTip, rand, 0.05);
            detailGeometries.push(wStd);
          }
        }
      }
    });
  }
}

function applyHangingElementGeometries(
  hangingType: HangingElementType,
  filCount: number,
  filLenMult: number,
  branchSources: { curve: THREE.CatmullRomCurve3; rStart: number; rEnd: number }[],
  H: number,
  R: number,
  leafScale: number,
  colTrunk: string,
  colTrunkDark: string,
  colLeafMain: string,
  colLeafTip: string,
  colFlower: string,
  colAccent: string,
  bodyGeometries: THREE.BufferGeometry[],
  detailGeometries: THREE.BufferGeometry[],
  rand: () => number
): void {
  const golden = 2.39996323;
  if (hangingType === 'weeping_filaments' && filCount > 0 && branchSources.length > 0) {
    const totalStrands = Math.max(8, Math.min(28, filCount * 2));
    for (let f = 0; f < totalStrands; f++) {
      const src = branchSources[f % branchSources.length];
      const kt = 0.22 + ((f * 0.37) % 0.72);
      const origin = src.curve.getPointAt(kt);
      const rawDropLen = H * (0.18 + rand() * 0.22) * filLenMult;
      const dropLen = Math.min(rawDropLen, Math.max(0.18, origin.y - 0.18));
      const swayAng = f * golden + rand() * 0.5;
      const swayR = dropLen * (0.08 + rand() * 0.08);

      const fPts = [
        origin.clone(),
        new THREE.Vector3(
          origin.x + Math.cos(swayAng) * swayR * 0.4,
          origin.y - dropLen * 0.33,
          origin.z + Math.sin(swayAng) * swayR * 0.4
        ),
        new THREE.Vector3(
          origin.x + Math.cos(swayAng + 0.8) * swayR,
          origin.y - dropLen * 0.68,
          origin.z + Math.sin(swayAng + 0.8) * swayR
        ),
        new THREE.Vector3(
          origin.x + Math.cos(swayAng + 1.4) * swayR * 0.7,
          origin.y - dropLen,
          origin.z + Math.sin(swayAng + 1.4) * swayR * 0.7
        ),
      ];
      detailGeometries.push(
        buildSmoothCurveTube(
          fPts,
          0.014 * leafScale,
          0.003 * leafScale,
          8,
          4,
          colTrunk,
          colFlower,
          rand,
          0,
          0,
          true
        )
      );
    }
  } else if (hangingType === 'curling_tendrils' && filCount > 0 && branchSources.length > 0) {
    const totalTendrils = Math.max(6, Math.min(20, Math.round(filCount * 1.2)));
    for (let tc = 0; tc < totalTendrils; tc++) {
      const src = branchSources[tc % branchSources.length];
      const kt = 0.24 + ((tc * 0.41) % 0.68);
      const origin = src.curve.getPointAt(kt);
      const side = tc % 2 === 0 ? 1 : -1;
      const yaw = tc * golden;
      const tLen = H * (0.14 + rand() * 0.14) * filLenMult;
      const tPts: THREE.Vector3[] = [];
      const steps = 16;

      for (let s = 0; s <= steps; s++) {
        const u = s / steps;
        const coilAng = u * Math.PI * 3.6 * side;
        const coilR = tLen * 0.18 * u * (1 - u * 0.45);
        tPts.push(
          new THREE.Vector3(
            origin.x + Math.cos(yaw) * u * tLen * 0.38 + Math.cos(coilAng) * coilR,
            origin.y - u * tLen * 0.72 + Math.sin(coilAng) * coilR * 0.45,
            origin.z + Math.sin(yaw) * u * tLen * 0.38 + Math.sin(coilAng) * coilR * 0.45
          )
        );
      }
      detailGeometries.push(
        buildSmoothCurveTube(
          tPts,
          0.015 * leafScale,
          0.003 * leafScale,
          12,
          4,
          colTrunk,
          colLeafTip,
          rand,
          0,
          0,
          true
        )
      );
    }
  } else if (hangingType === 'mycelial_fuzz' && filCount > 0) {
    for (let f = 0; f < filCount * 2; f++) {
      const ang = (f / (filCount * 2)) * Math.PI * 2 + rand() * 0.3;
      const startDist = R * 0.2;
      const fLen = R * (1.1 + rand() * 1.1) * filLenMult;
      const p0 = new THREE.Vector3(Math.cos(ang) * startDist, R * 0.18, Math.sin(ang) * startDist);
      const p1 = new THREE.Vector3(
        Math.cos(ang) * (startDist + fLen * 0.5),
        R * 0.22 + fLen * 0.25,
        Math.sin(ang) * (startDist + fLen * 0.5)
      );
      const p2 = new THREE.Vector3(
        Math.cos(ang + 0.2) * (startDist + fLen),
        0.02,
        Math.sin(ang + 0.2) * (startDist + fLen)
      );
      detailGeometries.push(
        buildSmoothCurveTube(
          [p0, p1, p2],
          0.013 * leafScale,
          0.002,
          6,
          4,
          colTrunk,
          colAccent,
          rand,
          0,
          0,
          true
        )
      );
    }
  } else if (hangingType === 'hanging_pods_berries' && filCount > 0 && branchSources.length > 0) {
    const podCount = Math.max(6, Math.min(16, filCount));
    const upperOnly = branchSources.length <= 5;
    for (let pIdx = 0; pIdx < podCount; pIdx++) {
      const src = branchSources[pIdx % branchSources.length];
      // When attached directly to main braided/trunk curves, place pods on the upper crown flare (>= 0.76) so they never pierce the lower trunk
      const kt = upperOnly
        ? 0.76 + ((pIdx * 0.19) % 0.22)
        : 0.28 + ((pIdx * 0.37) % 0.64);
      const origin = src.curve.getPointAt(kt);
      const outBias = Math.max(0.08, H * 0.03) * (pIdx % 2 === 0 ? 1 : -1);
      const ang = pIdx * golden;
      const anchorPt = new THREE.Vector3(
        origin.x + Math.cos(ang) * outBias,
        origin.y,
        origin.z + Math.sin(ang) * outBias
      );
      const stalkLen = H * (0.08 + (pIdx % 3) * 0.035) * filLenMult;
      const tipPos = new THREE.Vector3(anchorPt.x, Math.max(0.45, anchorPt.y - stalkLen), anchorPt.z);
      detailGeometries.push(
        buildSmoothCurveTube(
          [origin.clone(), anchorPt.lerp(tipPos, 0.5), tipPos.clone()],
          0.013 * leafScale,
          0.007 * leafScale,
          5,
          4,
          colTrunkDark,
          colTrunk,
          rand,
          0,
          0,
          true
        )
      );
      const podR = Math.max(0.065, H * 0.028 * leafScale);
      const podGeo = new THREE.SphereGeometry(podR, 10, 10);
      podGeo.scale(0.92, 1.24, 0.92);
      colorizeGeometryByHeight(podGeo, colLeafTip, colAccent, -podR * 1.2, podR * 1.2);
      podGeo.translate(tipPos.x, tipPos.y - podR * 1.05, tipPos.z);
      detailGeometries.push(podGeo);
    }
  } else if (hangingType === 'aerial_root_curtains' && filCount > 0 && branchSources.length > 0) {
    const outerBoughs =
      branchSources.length >= 6
        ? branchSources.slice(Math.floor(branchSources.length * 0.48))
        : branchSources;
    const rootCount = Math.max(8, Math.min(20, Math.round(filCount * 1.25)));
    for (let rIdx = 0; rIdx < rootCount; rIdx++) {
      const src = outerBoughs[rIdx % outerBoughs.length];
      const kt = 0.28 + ((rIdx * 0.37) % 0.66);
      const origin = src.curve.getPointAt(kt);
      const reachGround = rIdx % 2 === 0;
      const targetY = reachGround ? -0.04 : Math.max(0.15, origin.y - H * 0.42 * filLenMult);
      const swayAng = rIdx * golden;
      const swayR = H * 0.04;
      const rPts = [
        origin.clone(),
        new THREE.Vector3(
          origin.x + Math.cos(swayAng) * swayR,
          origin.y - (origin.y - targetY) * 0.36,
          origin.z + Math.sin(swayAng) * swayR
        ),
        new THREE.Vector3(
          origin.x - Math.cos(swayAng) * swayR * 0.5,
          origin.y - (origin.y - targetY) * 0.72,
          origin.z - Math.sin(swayAng) * swayR * 0.5
        ),
        new THREE.Vector3(origin.x, targetY, origin.z),
      ];
      bodyGeometries.push(
        buildSmoothCurveTube(
          rPts,
          0.026 * leafScale,
          reachGround ? 0.032 * leafScale : 0.008 * leafScale,
          10,
          5,
          colTrunkDark,
          colTrunk,
          rand,
          3,
          0.1,
          !reachGround
        )
      );
    }
  } else if (hangingType === 'winged_samara_seeds' && filCount > 0 && branchSources.length > 0) {
    const clusterCount = Math.max(6, Math.min(18, filCount));
    for (let cIdx = 0; cIdx < clusterCount; cIdx++) {
      const src = branchSources[cIdx % branchSources.length];
      const kt = 0.24 + ((cIdx * 0.41) % 0.68);
      const origin = src.curve.getPointAt(kt);
      const dropLen = H * 0.08 * filLenMult;
      const tipPos = new THREE.Vector3(origin.x, origin.y - dropLen, origin.z);
      detailGeometries.push(
        buildSmoothCurveTube(
          [origin.clone(), origin.clone().lerp(tipPos, 0.5), tipPos.clone()],
          0.012 * leafScale,
          0.006 * leafScale,
          4,
          4,
          colTrunkDark,
          colLeafMain,
          rand,
          0,
          0,
          true
        )
      );
      const wingLen = Math.max(0.11, H * 0.065 * leafScale);
      const yaw = cIdx * golden;
      for (const side of [-1, 1]) {
        const wingDir = new THREE.Vector3(
          Math.cos(yaw) * side * 0.72,
          -0.68,
          Math.sin(yaw) * side * 0.72
        ).normalize();
        const wingGeo = buildCustomContouredLeaf(
          wingLen,
          0.42,
          1,
          0.18,
          colLeafMain,
          colAccent,
          rand
        );
        const qRot = new THREE.Quaternion().setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          wingDir
        );
        const m = new THREE.Matrix4().makeRotationFromQuaternion(qRot);
        m.setPosition(tipPos.x, tipPos.y, tipPos.z);
        wingGeo.applyMatrix4(m);
        detailGeometries.push(wingGeo);
      }
    }
  } else if (
    hangingType === 'tethered_scifi_lantern_globes' &&
    filCount > 0 &&
    branchSources.length > 0
  ) {
    const armSources = branchSources.length > 1 ? branchSources.slice(1) : branchSources;
    const lanternCount = Math.min(armSources.length, Math.max(4, Math.min(10, filCount)));
    for (let lIdx = 0; lIdx < lanternCount; lIdx++) {
      const src = armSources[lIdx % armSources.length];
      const kt = 0.58 + (lIdx % 2) * 0.14;
      const origin = src.curve.getPointAt(kt);
      const cordLen = H * (0.14 + (lIdx % 3) * 0.05) * filLenMult;
      const orbPos = new THREE.Vector3(origin.x, Math.max(0.55, origin.y - cordLen), origin.z);

      detailGeometries.push(
        buildSmoothCurveTube(
          [origin.clone(), origin.clone().lerp(orbPos, 0.5), orbPos.clone()],
          0.016 * leafScale,
          0.01 * leafScale,
          6,
          5,
          colTrunkDark,
          colAccent,
          rand,
          0,
          0,
          false
        )
      );

      const orbR = Math.max(0.09, H * 0.048 * leafScale);
      const capGeo = new THREE.ConeGeometry(orbR * 0.85, orbR * 0.55, 8);
      colorizeGeometryByHeight(capGeo, colTrunkDark, colLeafMain, -orbR * 0.3, orbR * 0.3);
      capGeo.translate(orbPos.x, orbPos.y, orbPos.z);
      detailGeometries.push(capGeo);

      const orbGeo = new THREE.IcosahedronGeometry(orbR, 2);
      colorizeGeometryByHeight(orbGeo, colFlower, colAccent, -orbR, orbR);
      orbGeo.translate(orbPos.x, orbPos.y - orbR * 0.85, orbPos.z);
      detailGeometries.push(orbGeo);
    }
  } else if (
    hangingType === 'spanish_moss_epiphyte_drapes' &&
    filCount > 0 &&
    branchSources.length > 0
  ) {
    const drapeCount = Math.max(8, Math.min(24, Math.round(filCount * 1.4)));
    for (let dIdx = 0; dIdx < drapeCount; dIdx++) {
      const src = branchSources[dIdx % branchSources.length];
      const kt = 0.2 + ((dIdx * 0.33) % 0.72);
      const origin = src.curve.getPointAt(kt);
      const drapeLen = H * (0.18 + (dIdx % 3) * 0.07) * filLenMult;
      for (let sub = 0; sub < 3; sub++) {
        const subAng = dIdx * golden + sub * 2.1;
        const zigR = drapeLen * 0.09;
        const dPts: THREE.Vector3[] = [];
        const steps = 10;
        for (let s = 0; s <= steps; s++) {
          const u = s / steps;
          const wave = Math.sin(u * Math.PI * 4 + sub) * zigR * u;
          dPts.push(
            new THREE.Vector3(
              origin.x + Math.cos(subAng) * wave,
              origin.y - u * drapeLen * (0.75 + sub * 0.12),
              origin.z + Math.sin(subAng) * wave
            )
          );
        }
        detailGeometries.push(
          buildSmoothCurveTube(
            dPts,
            0.022 * leafScale,
            0.005 * leafScale,
            10,
            4,
            colLeafMain,
            colLeafTip,
            rand,
            4,
            0.22,
            true
          )
        );
      }
    }
  } else if (
    hangingType === 'thorny_barbed_whips' &&
    filCount > 0 &&
    branchSources.length > 0
  ) {
    const whipCount = Math.max(6, Math.min(16, filCount));
    for (let wIdx = 0; wIdx < whipCount; wIdx++) {
      const src = branchSources[wIdx % branchSources.length];
      const kt = 0.22 + ((wIdx * 0.41) % 0.68);
      const origin = src.curve.getPointAt(kt);
      const whipLen = H * (0.22 + (wIdx % 2) * 0.08) * filLenMult;
      const yaw = wIdx * golden;
      const wPts = [
        origin.clone(),
        new THREE.Vector3(
          origin.x + Math.cos(yaw) * whipLen * 0.25,
          origin.y - whipLen * 0.45,
          origin.z + Math.sin(yaw) * whipLen * 0.25
        ),
        new THREE.Vector3(
          origin.x + Math.cos(yaw + 0.5) * whipLen * 0.42,
          origin.y - whipLen * 0.85,
          origin.z + Math.sin(yaw + 0.5) * whipLen * 0.42
        ),
        new THREE.Vector3(
          origin.x + Math.cos(yaw + 0.9) * whipLen * 0.35,
          origin.y - whipLen,
          origin.z + Math.sin(yaw + 0.9) * whipLen * 0.35
        ),
      ];
      const wCurve = new THREE.CatmullRomCurve3(wPts);
      detailGeometries.push(
        buildSmoothCurveTube(
          wPts,
          0.018 * leafScale,
          0.004 * leafScale,
          10,
          4,
          colTrunkDark,
          colLeafMain,
          rand,
          0,
          0,
          true
        )
      );
      for (let b = 1; b <= 5; b++) {
        const bt = b / 6;
        const bOrigin = wCurve.getPointAt(bt);
        const barbAng = yaw + b * 2.2;
        const barbLen = 0.065 * leafScale;
        const bTip = new THREE.Vector3(
          bOrigin.x + Math.cos(barbAng) * barbLen,
          bOrigin.y + barbLen * 0.55,
          bOrigin.z + Math.sin(barbAng) * barbLen
        );
        detailGeometries.push(
          buildSmoothCurveTube(
            [bOrigin.clone(), bOrigin.clone().lerp(bTip, 0.5), bTip],
            0.01 * leafScale,
            0.0015,
            3,
            3,
            colTrunkDark,
            colAccent,
            rand,
            0,
            0,
            true
          )
        );
      }
    }
  }
}

export function buildIsolatedSurfacePreviewGroup(
  surfaceType: SurfaceElementType,
  colors: {
    trunk?: string;
    main?: string;
    tip?: string;
    flower?: string;
    accent?: string;
  } = {}
): THREE.Group {
  let s = 7171;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  const palettes: Record<
    SurfaceElementType,
    { trunk: string; dark: string; main: string; tip: string; flower: string; accent: string }
  > = {
    braided_vines: { trunk: '#5c4028', dark: '#362212', main: '#65a30d', tip: '#bef264', flower: '#4ade80', accent: '#84cc16' },
    curved_thorns_spines: { trunk: '#4a3525', dark: '#2b1d12', main: '#84cc16', tip: '#fef08a', flower: '#65a30d', accent: '#fde047' },
    moss_lichen_bark: { trunk: '#422f20', dark: '#24170e', main: '#4d7c0f', tip: '#bef264', flower: '#65a30d', accent: '#a3e635' },
    smooth_striated: { trunk: '#4d8b31', dark: '#1e4612', main: '#84cc16', tip: '#bef264', flower: '#4ade80', accent: '#86efac' },
    strangler_root_web: { trunk: '#3b2416', dark: '#24150c', main: '#d97706', tip: '#fbbf24', flower: '#f59e0b', accent: '#fbbf24' },
    rose_hooked_prickles: { trunk: '#15803d', dark: '#14532d', main: '#dc2626', tip: '#fda4af', flower: '#ef4444', accent: '#f43f5e' },
    cactus_areole_spine_bursts: { trunk: '#15803d', dark: '#052e16', main: '#eab308', tip: '#fef9c3', flower: '#facc15', accent: '#fde047' },
    armored_dragon_scales: { trunk: '#27272a', dark: '#18181b', main: '#0284c7', tip: '#7dd3fc', flower: '#0ea5e9', accent: '#38bdf8' },
    shelf_fungi_conks: { trunk: '#3b2618', dark: '#1f1209', main: '#d97706', tip: '#fef3c7', flower: '#f59e0b', accent: '#fde68a' },
    biolum_nodule_pustules: { trunk: '#1e1b4b', dark: '#0f172a', main: '#06b6d4', tip: '#c084fc', flower: '#22d3ee', accent: '#f472b6' },
    rhomboid_pinecone_scales: { trunk: '#451a03', dark: '#270e02', main: '#d97706', tip: '#fbbf24', flower: '#f59e0b', accent: '#fcd34d' },
    fleshy_tubercles_warts: { trunk: '#c49a76', dark: '#3e2716', main: '#c49a76', tip: '#e6ccb2', flower: '#ddb892', accent: '#ede0d4' },
  };
  const pal = palettes[surfaceType] || {
    trunk: colors.trunk || '#6b4c35',
    dark: '#3b2818',
    main: colors.main || '#22c55e',
    tip: colors.tip || '#86efac',
    flower: colors.flower || '#f472b6',
    accent: colors.accent || '#38bdf8',
  };

  const stemPts = [
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.06, 0.72, 0.04),
    new THREE.Vector3(-0.04, 1.44, -0.03),
    new THREE.Vector3(0.02, 2.15, 0.02),
  ];
  const stemCurve = new THREE.CatmullRomCurve3(stemPts);
  const rStart = 0.36;
  const rEnd = 0.28;
  const isFluted = surfaceType === 'smooth_striated' || surfaceType === 'cactus_areole_spine_bursts';
  const baseBodyCol = surfaceType === 'fleshy_tubercles_warts' ? '#4a3222' : pal.trunk;
  const stemTube = buildSmoothCurveTube(
    stemPts,
    rStart,
    rEnd,
    18,
    12,
    pal.dark,
    baseBodyCol,
    rand,
    isFluted ? 10 : 5,
    isFluted ? 0.24 : 0.08,
    true
  );

  const bodyGeometries: THREE.BufferGeometry[] = [stemTube];
  const detailGeometries: THREE.BufferGeometry[] = [];

  applySurfaceElementGeometries(
    surfaceType,
    [{ curve: stemCurve, rStart, rEnd }],
    bodyGeometries,
    detailGeometries,
    pal.trunk,
    pal.dark,
    pal.main,
    pal.tip,
    pal.flower,
    pal.accent,
    1.15,
    1.15,
    0.95,
    1.25,
    rand
  );

  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: surfaceType === 'smooth_striated' ? 0.42 : 0.72,
    metalness: 0.05,
  });
  bodyGeometries.forEach((g) => group.add(new THREE.Mesh(g, bodyMat)));

  if (detailGeometries.length > 0) {
    const detMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.36,
      metalness: 0.08,
      side: THREE.DoubleSide,
    });
    detailGeometries.forEach((g) => group.add(new THREE.Mesh(g, detMat)));
  }

  return group;
}

export function buildIsolatedHangingPreviewGroup(
  hangingType: HangingElementType,
  colors: {
    trunk?: string;
    main?: string;
    tip?: string;
    flower?: string;
    accent?: string;
  } = {}
): THREE.Group {
  let s = 8282;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  const colT = colors.trunk || '#6b4c35';
  const colDark = '#382518';
  const colM = colors.main || '#22c55e';
  const colTip = colors.tip || '#86efac';
  const colF = colors.flower || '#f472b6';
  const colA = colors.accent || '#38bdf8';

  const bodyGeometries: THREE.BufferGeometry[] = [];
  const detailGeometries: THREE.BufferGeometry[] = [];

  const isBasalMycelium = hangingType === 'mycelial_fuzz';
  const branchPts = isBasalMycelium
    ? [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.05, 0.45, 0), new THREE.Vector3(-0.02, 0.9, 0)]
    : [
        new THREE.Vector3(-1.05, 1.65, 0.04),
        new THREE.Vector3(-0.35, 1.85, -0.02),
        new THREE.Vector3(0.35, 1.88, 0.03),
        new THREE.Vector3(1.05, 1.68, -0.02),
      ];
  const branchCurve = new THREE.CatmullRomCurve3(branchPts);
  bodyGeometries.push(
    buildSmoothCurveTube(
      branchPts,
      isBasalMycelium ? 0.24 : 0.12,
      isBasalMycelium ? 0.16 : 0.06,
      14,
      8,
      colDark,
      colT,
      rand,
      4,
      0.08,
      true
    )
  );

  applyHangingElementGeometries(
    hangingType,
    10,
    1.25,
    [{ curve: branchCurve, rStart: 0.12, rEnd: 0.06 }],
    2.6,
    0.26,
    1.2,
    colT,
    colDark,
    colM,
    colTip,
    colF,
    colA,
    bodyGeometries,
    detailGeometries,
    rand
  );

  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.68,
    metalness: 0.05,
  });
  bodyGeometries.forEach((g) => group.add(new THREE.Mesh(g, bodyMat)));

  if (detailGeometries.length > 0) {
    const detMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.34,
      metalness: 0.1,
      side: THREE.DoubleSide,
    });
    detailGeometries.forEach((g) => group.add(new THREE.Mesh(g, detMat)));
  }

  return group;
}
