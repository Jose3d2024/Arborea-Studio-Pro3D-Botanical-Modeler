import * as THREE from 'three';
import { TreeParams, PolygonLOD, AquaticArchetype } from '../types/botany';
import { ensureStandardAttributes, colorizeGeometryGradient } from './foliageGenerator';
import { computeTwistFreeFrames } from './alienFloraGenerator';
import { applyCoralliteSurfaceRelief, buildReefRockBaseMesh } from './coralDetailBuilder';
import { recomputeWeldedSmoothNormals } from './meshSmoother';

const LOD_MULT: Record<PolygonLOD, number> = {
  low: 0.55,
  medium: 0.85,
  high: 1.0,
  ultra: 1.35,
};

function noise3D(x: number, y: number, z: number, seedOff = 0): number {
  const s = seedOff * 1.37;
  const n1 = Math.sin(x * 1.9 + s) * Math.cos(y * 1.6 - s) * Math.sin(z * 1.8 + s * 0.6);
  const n2 = 0.5 * Math.cos(x * 3.7 - z * 2.3 + s) * Math.sin(y * 3.3 + x * 1.5);
  return n1 + n2;
}

/**
 * Builds a smooth swept organic tube along a CatmullRomCurve3 with optional rounded dome tip.
 */
function buildAquaticTube(
  points: THREE.Vector3[],
  rBot: number,
  rTop: number,
  tubularSegs: number,
  radialSegs: number,
  colBot: string,
  colTop: string,
  rand: () => number,
  capDome: boolean | 'hollow_cup' = true,
  fluteCount = 0,
  fluteDepth = 0,
  uvTipRange: [number, number] = [0, 3]
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = computeTwistFreeFrames(curve, tubularSegs);
  const isHollowCup = capDome === 'hollow_cup';
  const totalRings = isHollowCup ? tubularSegs + 4 : capDome ? tubularSegs + 2 : tubularSegs;
  const vCount = (totalRings + 1) * (radialSegs + 1);
  const positions = new Float32Array(vCount * 3);
  const uvs = new Float32Array(vCount * 2);
  const indices: number[] = [];

  for (let i = 0; i <= totalRings; i++) {
    const isCap = i > tubularSegs;
    const t = Math.min(1, i / tubularSegs);
    const fIdx = Math.min(tubularSegs, i);
    const pt = curve.getPointAt(t);
    const T = frames.tangents[fIdx];
    const N = frames.normals[fIdx];
    const B = frames.binormals[fIdx];

    let capScale = 1.0;
    let capLift = 0.0;
    let cupUvY = THREE.MathUtils.lerp(uvTipRange[0], uvTipRange[1], isCap ? 1.0 : t);
    if (isCap && isHollowCup) {
      const step = i - tubularSegs;
      if (step === 1) {
        capScale = 1.08;
        capLift = rTop * 0.14;
      } else if (step === 2) {
        capScale = 0.78;
        capLift = rTop * 0.22;
      } else if (step === 3) {
        capScale = 0.56;
        capLift = -rTop * 0.46;
        cupUvY = Math.max(0.05, uvTipRange[0] * 0.5);
      } else {
        capScale = 0.0005;
        capLift = -rTop * 0.72;
        cupUvY = 0.02;
      }
    } else if (isCap) {
      const dt = (i - tubularSegs) / 2;
      capScale = i === totalRings ? 0.0005 : Math.max(0.002, Math.cos(dt * Math.PI * 0.5));
      capLift = Math.sin(dt * Math.PI * 0.5) * rTop * 0.75;
    }

    const rBase = THREE.MathUtils.lerp(rBot, rTop, Math.pow(t, 0.78));
    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const theta = u * Math.PI * 2;
      const flute = fluteCount > 0 ? 1.0 + Math.cos(theta * fluteCount) * fluteDepth : 1.0;
      const r = Math.max(0.0004, rBase * capScale * flute);

      const cx = Math.cos(theta) * r;
      const cz = Math.sin(theta) * r;
      const idx = i * (radialSegs + 1) + j;
      positions[idx * 3] = pt.x + cx * N.x + cz * B.x + capLift * T.x;
      positions[idx * 3 + 1] = pt.y + cx * N.y + cz * B.y + capLift * T.y;
      positions[idx * 3 + 2] = pt.z + cx * N.z + cz * B.z + capLift * T.z;
      uvs[idx * 2] = u * 2;
      uvs[idx * 2 + 1] = cupUvY;
    }
  }

  for (let i = 0; i < totalRings; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * (radialSegs + 1) + j;
      const b = (i + 1) * (radialSegs + 1) + j;
      const c = (i + 1) * (radialSegs + 1) + (j + 1);
      const d = i * (radialSegs + 1) + (j + 1);
      indices.push(a, d, b, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const nonIdx = recomputeWeldedSmoothNormals(ensureStandardAttributes(geo));
  colorizeGeometryGradient(nonIdx, colBot, colTop, rand, 0.05);
  return nonIdx;
}

function setGeometryUvYConst(geo: THREE.BufferGeometry, val: number): void {
  const uv = geo.attributes.uv;
  if (!uv) return;
  for (let i = 0; i < uv.count; i++) {
    uv.setY(i, val);
  }
  uv.needsUpdate = true;
}

function setGeometryUvYByHeight(geo: THREE.BufferGeometry, minY: number, maxY: number): void {
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  if (!pos || !uv) return;
  const range = Math.max(0.05, maxY - minY);
  for (let i = 0; i < pos.count; i++) {
    uv.setY(i, THREE.MathUtils.clamp((pos.getY(i) - minY) / range, 0, 1));
  }
  uv.needsUpdate = true;
}

/**
 * 3D cellular Voronoi corallite relief: bumps coral branch vertices outward along normals
 * into warty calcareous verrucae pustules and slightly flares axial growing tips.
 * Welds normals by 3D position before & after displacement so smooth shading never facets.
 */
function addCoralliteVerrucae(
  geo: THREE.BufferGeometry,
  displacement: number,
  freq: number,
  seedOff: number,
  tipAxialFlare = 0.0
): void {
  recomputeWeldedSmoothNormals(geo);
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const uv = geo.attributes.uv;
  if (!pos || !norm) return;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = norm.getX(i);
    const ny = norm.getY(i);
    const nz = norm.getZ(i);

    const sx = x * freq + seedOff;
    const sy = y * freq - seedOff * 0.7;
    const sz = z * freq + seedOff * 1.3;
    const ix = Math.floor(sx);
    const iy = Math.floor(sy);
    const iz = Math.floor(sz);

    // Pseudo-random jitter inside cellular 3D grid to approximate cellular Voronoi bumps fast
    const jx = ix + 0.5 + 0.36 * Math.sin(ix * 12.9898 + iy * 78.233 + iz * 37.719);
    const jy = iy + 0.5 + 0.36 * Math.cos(ix * 39.346 + iy * 11.135 + iz * 83.155);
    const jz = iz + 0.5 + 0.36 * Math.sin(ix * 73.156 + iy * 52.235 + iz * 19.731);
    const d = Math.hypot(sx - jx, sy - jy, sz - jz);
    const bump = Math.max(0, 1.0 - d * 2.15);
    const verruca = Math.pow(bump, 1.45) * displacement;
    const tipBoost = tipAxialFlare > 0 && uv && uv.getY(i) > 0.85 ? (uv.getY(i) - 0.85) * 6.5 * tipAxialFlare : 0;
    const totDisp = verruca + tipBoost;
    pos.setXYZ(i, x + nx * totDisp, y + ny * totDisp, z + nz * totDisp);
  }
  pos.needsUpdate = true;
  recomputeWeldedSmoothNormals(geo);
}

/**
 * Builds porous limestone reef rock (high-frequency fBm + craters, uv.y = -1.0)
 * plus 1–2 tubular/encrusting basal orange sponges perched on its side (uv.y = 2.5).
 */
function buildPorousReefRockBase(
  radius: number,
  height: number,
  detail: number,
  colorBase: string,
  spongeColorHex: string,
  seedOff: number,
  rand: () => number,
  isCoral = false
): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  if (isCoral) {
    parts.push(buildReefRockBaseMesh(radius * 0.82, spongeColorHex, true));
  } else {
    const geo = new THREE.IcosahedronGeometry(1.0, Math.max(2, detail));
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const n1 = noise3D(x * 2.1, y * 2.1, z * 2.1, seedOff);
      const n2 = Math.sin(x * 6.0 + z * 5.2 + seedOff) * Math.cos(y * 6.5 - x * 4.4);
      const crater = n2 > 0.55 ? -(n2 - 0.55) * 0.28 : 0;
      const disp = 1.0 + n1 * 0.22 + crater;
      let py = y * height;
      if (py < 0) py *= 0.20;
      else py = Math.pow(Math.max(0, y), 0.78) * height * (0.95 + n1 * 0.16 + crater * 0.5);
      pos.setXYZ(i, x * radius * disp, py, z * radius * disp);
    }
    const rockStd = recomputeWeldedSmoothNormals(ensureStandardAttributes(geo));
    const cDark = new THREE.Color(colorBase).multiplyScalar(0.68);
    const cTop = new THREE.Color(colorBase).lerp(new THREE.Color('#64748b'), 0.25);
    colorizeGeometryGradient(rockStd, cDark, cTop, rand, 0.06);
    parts.push(rockStd);
  }

  if (isCoral) {
    // 1–2 organic rounded/cratered encrusting reef sponge cushions nestled on rock flank
    const spongeCount = rand() > 0.45 ? 2 : 1;
    const baseSpongeAng = rand() * Math.PI * 2;
    for (let s = 0; s < spongeCount; s++) {
      const ang = baseSpongeAng + s * 0.65;
      const sx = Math.cos(ang) * radius * (0.58 + s * 0.12);
      const sz = Math.sin(ang) * radius * (0.58 + s * 0.12);
      const sR = Math.max(0.032, Math.min(0.11, radius * (0.11 - s * 0.025)));
      const sH = sR * 1.15;
      const spongeGeo = new THREE.SphereGeometry(sR, 14, 10);
      const sPos = spongeGeo.attributes.position;
      for (let vi = 0; vi < sPos.count; vi++) {
        const vx = sPos.getX(vi);
        const vy = sPos.getY(vi);
        const vz = sPos.getZ(vi);
        const rHoriz = Math.hypot(vx, vz) / Math.max(0.001, sR);
        const w = 1.0 + Math.sin(vx * 24 + vz * 19) * 0.09;
        // Sunken volcano-like osculum crater on top of the sponge mound
        const osculumDip = vy > 0 && rHoriz < 0.42 ? -sH * 0.28 * (1 - rHoriz / 0.42) : 0;
        const yScaled = (vy < 0 ? vy * 0.45 : vy * 0.95) * (sH / sR) + osculumDip;
        sPos.setXYZ(vi, vx * w, yScaled, vz * w);
      }
      spongeGeo.translate(sx, height * 0.62, sz);
      const sStd = recomputeWeldedSmoothNormals(ensureStandardAttributes(spongeGeo));
      colorizeGeometryGradient(sStd, spongeColorHex, '#fb923c', rand, 0.06);
      setGeometryUvYConst(sStd, 2.5);
      parts.push(sStd);
    }
  }

  return parts;
}

/**
 * Builds a closed, smooth double-walled thick calcareous Pectinia/Lettuce coral lamina
 * along a sweeping curved arc with multi-harmonic organic ruffled margins and rounded rim.
 */
function buildThickLettuceFoliaWall(options: {
  arcCenterAngle: number;
  arcSpan: number;
  baseRadius: number;
  wallHeight: number;
  flareOut: number;
  halfThickness: number;
  waveFreq: number;
  waveAmp: number;
  phase: number;
  baseY: number;
  uSegs: number;
  pSegs: number;
  colBase: string;
  colMid: string;
  colTip: string;
  rand: () => number;
}): THREE.BufferGeometry {
  const {
    arcCenterAngle,
    arcSpan,
    baseRadius,
    wallHeight,
    flareOut,
    halfThickness,
    waveFreq,
    waveAmp,
    phase,
    baseY,
    uSegs,
    pSegs,
    colBase,
    colMid,
    colTip,
    rand,
  } = options;

  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const cBase = new THREE.Color(colBase);
  const cMid = new THREE.Color(colMid);
  const cTip = new THREE.Color(colTip);
  const tmpCol = new THREE.Color();

  const stride = pSegs + 1;
  for (let i = 0; i <= uSegs; i++) {
    const u = i / uSegs;
    const endFade = Math.sin(u * Math.PI);
    const heightEnv = 0.25 + 0.75 * Math.pow(endFade, 0.45);
    const thickEnv = 0.18 + 0.82 * Math.pow(endFade, 0.35);
    const theta = arcCenterAngle + (u - 0.5) * arcSpan;

    // Multi-harmonic gentle organic ruffles (zero sharp spikes)
    const ruffle1 = Math.sin(u * Math.PI * waveFreq + phase) * waveAmp * endFade;
    const ruffle2 =
      Math.sin(u * Math.PI * (waveFreq * 1.9 + 0.6) + phase * 1.7) *
      waveAmp *
      0.34 *
      endFade;
    const crestWave =
      1.0 +
      (0.20 * Math.cos(u * Math.PI * waveFreq + phase * 0.8) +
        0.09 * Math.sin(u * Math.PI * (waveFreq * 1.8) + phase * 1.3)) *
        endFade;

    const dirX = Math.cos(theta);
    const dirZ = Math.sin(theta);

    for (let j = 0; j <= pSegs; j++) {
      const pFrac = j / pSegs;
      const vAngle = pFrac * Math.PI * 2;
      // vParam: 0 at root anchor -> 1 smoothly around rounded upper margin crest -> 0 at root
      const vParam = 0.5 - 0.5 * Math.cos(vAngle);
      const wallSign = Math.sin(vAngle);

      const hCur = Math.pow(vParam, 0.74) * wallHeight * heightEnv * crestWave;
      const radialFlare = Math.pow(vParam, 1.32) * flareOut * heightEnv;
      const waveRadial = (ruffle1 + ruffle2) * (0.16 + 0.84 * vParam);
      const wallThick = wallSign * halfThickness * thickEnv * (0.55 + 0.45 * (1 - vParam * 0.6));

      const r = Math.max(0.02, baseRadius + radialFlare + waveRadial + wallThick);
      positions.push(dirX * r, baseY + hCur, dirZ * r);

      const tipMask = THREE.MathUtils.clamp(vParam * 0.96 + (1 - Math.abs(wallSign)) * 0.08, 0.04, 0.99);
      uvs.push(u * 2.0, tipMask);

      if (vParam < 0.55) {
        tmpCol.copy(cBase).lerp(cMid, vParam / 0.55);
      } else {
        tmpCol.copy(cMid).lerp(cTip, (vParam - 0.55) / 0.45);
      }
      tmpCol.offsetHSL(0, 0, (rand() - 0.5) * 0.025);
      colors.push(tmpCol.r, tmpCol.g, tmpCol.b);
    }
  }

  for (let i = 0; i < uSegs; i++) {
    for (let j = 0; j < pSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  return recomputeWeldedSmoothNormals(ensureStandardAttributes(geo));
}

/**
 * Builds an undulating marine algal frond / kelp blade anchored cleanly at (0,0,0)
 * and extending along +Y with ruffled edges and central midrib wave.
 */
function buildKelpBlade(
  length: number,
  maxWidth: number,
  ruffleAmp: number,
  curveBend: number,
  rows: number,
  cols: number,
  colBot: string,
  colTop: string,
  rand: () => number,
  bifurcated = false
): THREE.BufferGeometry {
  const effRows = Math.max(16, rows * 2);
  const effCols = Math.max(6, cols * 2);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let r = 0; r <= effRows; r++) {
    const v = r / effRows;
    // Smooth organic kelp frond taper: narrow stipe neck -> broad corrugated ribbon -> graceful slender tip
    const baseTaper = THREE.MathUtils.smoothstep(v, 0.0, 0.14);
    const tipTaper = 1.0 - THREE.MathUtils.smoothstep(v, 0.58, 1.0);
    let profile = 0.06 + 0.94 * Math.pow(Math.sin(Math.pow(v, 0.58) * Math.PI * 0.96), 0.85) * (0.28 + 0.72 * baseTaper);
    if (v > 0.58) profile *= 0.05 + 0.95 * tipTaper;
    if (bifurcated && v > 0.65) {
      profile *= 0.92 - (v - 0.65) * 0.45;
    }
    const halfW = maxWidth * Math.max(0.02, profile);
    const y = v * length;
    const archZ = Math.sin(v * Math.PI * 2.4) * length * curveBend;

    for (let c = 0; c <= effCols; c++) {
      const u = c / effCols;
      const sx = (u - 0.5) * 2; // -1 to 1
      const edgeDist = Math.abs(sx);
      const ruffleZ =
        Math.sin(v * Math.PI * 5.0 + sx * 1.8) *
        ruffleAmp *
        maxWidth *
        edgeDist *
        Math.sin(v * Math.PI);
      const midRibY = (1 - edgeDist * edgeDist) * maxWidth * 0.07;
      positions.push(sx * halfW, y + midRibY, archZ + ruffleZ);
      uvs.push(u, v);
    }
  }

  const stride = effCols + 1;
  for (let r = 0; r < effRows; r++) {
    for (let c = 0; c < effCols; c++) {
      const a = r * stride + c;
      const b = (r + 1) * stride + c;
      const d = r * stride + (c + 1);
      const e = (r + 1) * stride + (c + 1);
      indices.push(a, d, b, b, d, e);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const nonIdx = recomputeWeldedSmoothNormals(ensureStandardAttributes(geo));
  colorizeGeometryGradient(nonIdx, colBot, colTop, rand, 0.06);
  return nonIdx;
}

/**
 * Generates a fleshy smooth radial coral polyp (oral disc + curved rounded tentacles)
 * nested cleanly inside a hollow calcareous calyx cup.
 */
function createStarPolyp(
  radius: number,
  colCore: string,
  colTip: string,
  rand: () => number,
  rayCount = 10
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const calyx = new THREE.SphereGeometry(radius * 0.34, 12, 8);
  calyx.scale(1.0, 0.72, 1.0);
  calyx.translate(0, radius * 0.14, 0);
  const cStd = recomputeWeldedSmoothNormals(ensureStandardAttributes(calyx));
  colorizeGeometryGradient(cStd, colCore, colTip, rand, 0.04);
  parts.push(cStd);

  for (let i = 0; i < rayCount; i++) {
    const ang = (i / rayCount) * Math.PI * 2 + (rand() - 0.5) * 0.12;
    const len = radius * (0.72 + rand() * 0.18);
    const dirX = Math.cos(ang);
    const dirZ = Math.sin(ang);
    const p0 = new THREE.Vector3(dirX * radius * 0.14, radius * 0.08, dirZ * radius * 0.14);
    const p1 = new THREE.Vector3(dirX * len * 0.55, radius * 0.42, dirZ * len * 0.55);
    const p2 = new THREE.Vector3(dirX * len, radius * 0.52 + (rand() - 0.5) * radius * 0.12, dirZ * len);
    const tentGeo = buildAquaticTube(
      [p0, p1, p2],
      radius * 0.11,
      radius * 0.04,
      6,
      8,
      colCore,
      colTip,
      rand,
      true,
      0,
      0,
      [0.72, 1.0]
    );
    parts.push(tentGeo);
  }

  const merged = new THREE.BufferGeometry();
  let totalVerts = 0;
  parts.forEach((p) => (totalVerts += p.attributes.position.count));
  const pos = new Float32Array(totalVerts * 3);
  const norm = new Float32Array(totalVerts * 3);
  const col = new Float32Array(totalVerts * 3);
  const uv = new Float32Array(totalVerts * 2);
  let off3 = 0;
  let off2 = 0;
  for (const p of parts) {
    const cnt = p.attributes.position.count;
    pos.set(p.attributes.position.array as Float32Array, off3);
    norm.set(p.attributes.normal.array as Float32Array, off3);
    col.set(p.attributes.color.array as Float32Array, off3);
    uv.set(p.attributes.uv.array as Float32Array, off2);
    off3 += cnt * 3;
    off2 += cnt * 2;
    p.dispose();
  }
  merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  merged.setAttribute('color', new THREE.BufferAttribute(col, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return merged;
}

/**
 * Generates cohesive 3D Aquatic Flora, Corals, Sea Anemones, Tube Sponges, and Seaweeds/Kelp Forests.
 * Every structure anchors cleanly to a reef rock boulder or calcareous holdfast so there are zero floating parts.
 */
export function generateAquaticGeometry(
  p: TreeParams,
  lod: PolygonLOD,
  meshDensity: number,
  rand: () => number
): { bodyGeometries: THREE.BufferGeometry[]; detailGeometries: THREE.BufferGeometry[] } {
  const bodyGeometries: THREE.BufferGeometry[] = [];
  const detailGeometries: THREE.BufferGeometry[] = [];

  const arch: AquaticArchetype = p.aquaticArchetype || 'staghorn_acropora';
  const mult = THREE.MathUtils.clamp(LOD_MULT[lod] * meshDensity, 0.25, 2.25);
  const userRadial = Math.max(8, p.radialSegments || 14);
  const rSegs = Math.max(
    10,
    Math.round(Math.max(userRadial, 12) * THREE.MathUtils.clamp(mult * 0.85, 0.72, 1.55))
  );
  const tSegs = Math.max(10, Math.round(14 * THREE.MathUtils.clamp(mult, 0.55, 1.85)));
  const sphereDet = mult < 0.45 ? 2 : mult < 1.15 ? 3 : 4;

  const h = Math.max(1.2, p.height);
  const rBase = Math.max(0.08, p.radius);
  const rockScale = p.rockScale ?? 1.0;
  const waveAmp = p.gnarl ?? 0.25;
  const leafSc = p.leafScale ?? 1.15;
  const colonyCount = Math.max(2, Math.round(p.branchCount || 5));

  const cTrunk = p.colorTrunk;
  const cMain = p.colorLeafMain;
  const cTip = p.colorLeafTip;
  const cFlower = p.colorFlower;
  const cSponge = arch === 'brain_coral_boulder' ? '#ea580c' : p.colorAccent || '#ea580c';

  const isCoralArch =
    arch === 'staghorn_acropora' ||
    arch === 'gorgonian_sea_fan' ||
    arch === 'pectinia_lettuce_coral' ||
    arch === 'table_acropora_bush' ||
    arch === 'brain_coral_boulder' ||
    arch === 'plate_montipora_whorl' ||
    arch === 'pillar_organ_pipe_coral' ||
    arch === 'sun_coral_tubastraea' ||
    arch === 'star_favia_boulder';

  const seedOff = (p.seed % 997) * 0.13;

  // Base Porous Reef Rock Anchor + Encrusting Basal Orange Sponge at y = 0..rockH
  const isBoulderCoral = arch === 'brain_coral_boulder' || arch === 'star_favia_boulder';
  const rockR = isBoulderCoral
    ? Math.max(0.48, Math.min(0.95, rBase * 1.25)) * rockScale
    : Math.max(0.32, rBase * 2.2) * rockScale;
  const rockH = isBoulderCoral ? rockR * 0.28 : rockR * 0.36;
  const reefRockParts = buildPorousReefRockBase(
    rockR,
    rockH,
    sphereDet,
    '#475569',
    cSponge,
    seedOff,
    rand,
    isCoralArch
  );
  bodyGeometries.push(...reefRockParts);

  const anchorY = rockH * 0.68;

  // ═══════════════════════════════════════════════════════════════════════════
  // 1. STAGHORN / VERRUCOSE ACROPORA BRANCHING CORAL
  // ═══════════════════════════════════════════════════════════════════════════
  if (arch === 'staghorn_acropora') {
    const maxDepth = 3;
    const verrucaFreq = 26.0 / Math.max(0.9, h * 0.65);
    const growStagBranch = (
      startPt: THREE.Vector3,
      dir: THREE.Vector3,
      len: number,
      rad: number,
      depth: number
    ) => {
      const sideSwayX = (rand() - 0.5) * len * 0.16;
      const sideSwayZ = (rand() - 0.5) * len * 0.16;
      const p1 = startPt
        .clone()
        .addScaledVector(dir, len * 0.34)
        .add(new THREE.Vector3(sideSwayX * 0.65, len * 0.04, sideSwayZ * 0.65));
      const p2 = startPt
        .clone()
        .addScaledVector(dir, len * 0.68)
        .add(new THREE.Vector3(sideSwayX * 0.9, len * 0.09, sideSwayZ * 0.9));
      const endPt = startPt.clone().addScaledVector(dir, len);
      const nextRad = rad * 0.68;
      const uvStart = depth / (maxDepth + 1);
      const uvEnd = (depth + 1) / (maxDepth + 1);

      const branchGeo = buildAquaticTube(
        [startPt, p1, p2, endPt],
        rad,
        nextRad,
        Math.max(10, Math.round(tSegs * 0.85)),
        Math.max(10, rSegs),
        depth === 0 ? cTrunk : cMain,
        depth >= 2 ? cTip : cMain,
        rand,
        true,
        0,
        0,
        [uvStart, uvEnd]
      );
      addCoralliteVerrucae(
        branchGeo,
        Math.min(0.014, Math.max(0.004, rad * 0.12)),
        verrucaFreq,
        seedOff + depth * 1.7,
        depth >= 2 ? Math.max(0.003, nextRad * 0.16) : 0
      );
      bodyGeometries.push(branchGeo);

      // Smooth rounded calcareous verrucae polyp tubercles protruding along upper coral branches
      if (depth >= 1) {
        const budCount = Math.max(3, Math.round(4 * Math.min(1.4, mult)));
        for (let b = 0; b < budCount; b++) {
          const bt = 0.20 + (b / budCount) * 0.70;
          const bPos = new THREE.Vector3().lerpVectors(startPt, endPt, bt);
          const ang = rand() * Math.PI * 2;
          const budOut = new THREE.Vector3(Math.cos(ang), 0.45, Math.sin(ang)).normalize();
          const budGeo = new THREE.SphereGeometry(nextRad * 0.34, 10, 8);
          budGeo.scale(0.85, 1.55, 0.85);
          const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), budOut);
          const budStd = ensureStandardAttributes(budGeo);
          budStd.applyQuaternion(q);
          budStd.translate(
            bPos.x + budOut.x * nextRad * 0.55,
            bPos.y + budOut.y * nextRad * 0.55,
            bPos.z + budOut.z * nextRad * 0.55
          );
          recomputeWeldedSmoothNormals(budStd);
          colorizeGeometryGradient(budStd, cMain, cFlower, rand, 0.04);
          setGeometryUvYConst(budStd, THREE.MathUtils.lerp(uvStart, uvEnd, bt));
          detailGeometries.push(budStd);
        }
      }

      if (depth >= maxDepth) {
        // Smooth flared pale growing apical axial corallite dome
        const tipCap = new THREE.SphereGeometry(nextRad * 1.15, 12, 10);
        const tipStd = recomputeWeldedSmoothNormals(ensureStandardAttributes(tipCap));
        tipStd.translate(endPt.x, endPt.y, endPt.z);
        colorizeGeometryGradient(tipStd, cTip, cFlower, rand, 0.03);
        setGeometryUvYConst(tipStd, 1.0);
        detailGeometries.push(tipStd);
        return;
      }

      const forks = depth === 0 ? 3 : 2;
      const spin = rand() * Math.PI * 2;
      for (let f = 0; f < forks; f++) {
        const fYaw = spin + (f / forks) * Math.PI * 2 + (rand() - 0.5) * 0.45;
        const spreadFactor = depth === 0 ? 0.86 : 0.76;
        const spreadDir = new THREE.Vector3(
          dir.x + Math.cos(fYaw) * spreadFactor,
          Math.max(0.24, dir.y + (depth === 0 ? 0.22 : 0.30)),
          dir.z + Math.sin(fYaw) * spreadFactor
        ).normalize();
        growStagBranch(endPt, spreadDir, len * 0.76, nextRad * 0.96, depth + 1);
      }
    };

    const mainStems = Math.min(7, Math.max(3, Math.round(colonyCount * 0.85)));
    for (let s = 0; s < mainStems; s++) {
      const ang = (s / mainStems) * Math.PI * 2 + rand() * 0.35;
      const offR = s === 0 ? 0 : rockR * (0.28 + rand() * 0.22);
      const basePt = new THREE.Vector3(Math.cos(ang) * offR, anchorY * 0.82, Math.sin(ang) * offR);
      const lean = s === 0 ? 0.24 : 0.52 + rand() * 0.16;
      const initDir = new THREE.Vector3(Math.cos(ang) * lean, 0.86, Math.sin(ang) * lean).normalize();
      growStagBranch(basePt, initDir, h * (s === 0 ? 0.36 : 0.31), rBase * 0.42, 0);
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 2. BRAIN CORAL BOULDER (High-Res 3D Gyroid Meandroid Ridges & Sulci)
  // ═══════════════════════════════════════════════════════════════════════════
  else if (arch === 'brain_coral_boulder') {
    const rawColony = p.branchCount ?? 1;
    const domeCount = rawColony <= 2 ? 1 : Math.min(3, Math.max(1, Math.round(rawColony * 0.35)));
    const segU = Math.max(72, Math.round(88 * Math.min(1.25, mult)));
    const segV = Math.max(48, Math.round(58 * Math.min(1.25, mult)));

    for (let d = 0; d < domeCount; d++) {
      const sc = d === 0 ? 1.0 : 0.48 + rand() * 0.25;
      const domeR = Math.max(0.58, Math.max(h * 0.44, rBase * 1.05)) * sc * leafSc * 0.90;
      const ang = d * 2.399 + rand() * 0.4;
      const dist = d === 0 ? 0 : domeR * 0.85;
      const ox = Math.cos(ang) * dist;
      const oz = Math.sin(ang) * dist;

      const geo = new THREE.SphereGeometry(domeR, segU, segV);
      const pos = geo.attributes.position;
      const uv = geo.attributes.uv;
      const colors = new Float32Array(pos.count * 3);
      const cGroove = new THREE.Color(p.colorAccent || '#1a2e14');
      const cWall = new THREE.Color(cTrunk);
      const cRidge = new THREE.Color(cMain);
      const cCrest = new THREE.Color(cTip);
      const tmp = new THREE.Color();

      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        const len = Math.hypot(x, y, z) || 1;
        const nx = x / len;
        const ny = y / len;
        const nz = z / len;

        // 3D domain-warped Gyroid labyrinth produces continuous, uniform-width meandering brain ridges
        const freq = 15.5;
        const warpX = noise3D(nx * 2.5, ny * 2.5, nz * 2.5, seedOff + d + 1.3) * 1.65;
        const warpY = noise3D(nx * 2.5 + 4.1, ny * 2.5 - 2.3, nz * 2.5 + 1.9, seedOff + d + 3.7) * 1.65;
        const warpZ = noise3D(nx * 2.5 - 3.4, ny * 2.5 + 5.2, nz * 2.5 - 2.8, seedOff + d + 6.1) * 1.65;
        const wx = nx * freq + warpX;
        const wy = ny * freq + warpY;
        const wz = nz * freq + warpZ;
        const gyroid =
          Math.sin(wx) * Math.cos(wy) +
          Math.sin(wy) * Math.cos(wz) +
          Math.sin(wz) * Math.cos(wx);

        // Valley floor near gyroid=0, rounded coral ridge wall along |gyroid| in [0.12..0.85],
        // and signature Diploria labyrinthiformis ambulacral central cleft along ridge crests
        const absG = Math.abs(gyroid);
        const ridgeT = THREE.MathUtils.smoothstep(absG, 0.08, 0.78);
        const crestIndent = absG > 0.86 ? (absG - 0.86) * 0.14 : 0;
        const hemiMask = THREE.MathUtils.smoothstep(ny, -0.08, 0.22);
        const radialDisp = 1.0 + hemiMask * ((ridgeT - 0.42) * 0.105 - crestIndent);

        const py = ny < 0 ? y * 0.22 : y * radialDisp * 0.82;
        pos.setXYZ(i, ox + x * radialDisp, anchorY * 0.55 + py, oz + z * radialDisp);
        if (uv) uv.setY(i, THREE.MathUtils.clamp(ridgeT * 0.92 + 0.05, 0.05, 0.97));

        if (ridgeT < 0.28) {
          tmp.copy(cGroove).lerp(cWall, ridgeT / 0.28);
        } else if (ridgeT < 0.72) {
          tmp.copy(cWall).lerp(cRidge, (ridgeT - 0.28) / 0.44);
        } else {
          tmp.copy(cRidge).lerp(cCrest, (ridgeT - 0.72) / 0.28);
        }
        if (absG > 0.88) {
          tmp.lerp(cWall, THREE.MathUtils.clamp((absG - 0.88) * 2.2, 0, 0.42));
        }
        colors[i * 3] = tmp.r;
        colors[i * 3 + 1] = tmp.g;
        colors[i * 3 + 2] = tmp.b;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      const nonIdx = recomputeWeldedSmoothNormals(ensureStandardAttributes(geo));
      bodyGeometries.push(nonIdx);
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 3. GORGONIAN SEA FAN (2.5D Undulating Plane + Anastomosing Reticulated Mesh)
  // ═══════════════════════════════════════════════════════════════════════════
  else if (arch === 'gorgonian_sea_fan') {
    const fanCount = Math.min(3, Math.max(2, Math.round(colonyCount * 0.5)));
    const waveZ = (x: number, y: number, sc: number, fIdx: number) =>
      Math.sin(x * 2.8 + y * 1.1 + fIdx * 1.4) * 0.11 * Math.max(0.85, h * sc * 0.55);

    for (let f = 0; f < fanCount; f++) {
      const fanYaw = (f === 0 ? 0.18 : -0.42 + f * 0.68) + (rand() - 0.5) * 0.18;
      const fanOffset =
        f === 0
          ? new THREE.Vector3(0, anchorY * 0.82, 0)
          : new THREE.Vector3(
              (f === 1 ? -1 : 1) * rockR * 0.26,
              anchorY * 0.78,
              (f === 1 ? 0.18 : -0.18) * rockR
            );
      const fanScale = f === 0 ? 1.0 : 0.74;

      // Encrusting holdfast collar gripping the reef rock directly under each fan
      const holdfast = new THREE.CylinderGeometry(
        rBase * 0.52 * fanScale,
        rBase * 1.15 * fanScale,
        h * 0.08 * fanScale,
        12
      );
      const hfStd = recomputeWeldedSmoothNormals(ensureStandardAttributes(holdfast));
      colorizeGeometryGradient(hfStd, cTrunk, cTrunk, rand, 0.04);
      setGeometryUvYConst(hfStd, 0.03);
      hfStd.rotateY(fanYaw);
      hfStd.translate(fanOffset.x, fanOffset.y + h * 0.03 * fanScale, fanOffset.z);
      bodyGeometries.push(hfStd);

      const nodesForBridges: Array<{ pt: THREE.Vector3; depth: number; rad: number }> = [];
      const maxFanDepth = 4;

      const growFan = (
        p0: THREE.Vector3,
        dir: THREE.Vector3,
        len: number,
        rad: number,
        depth: number
      ) => {
        const midDrift = (rand() - 0.5) * len * 0.12;
        const pMidRaw = p0
          .clone()
          .addScaledVector(dir, len * 0.5)
          .add(new THREE.Vector3(midDrift, 0, 0));
        pMidRaw.z = waveZ(pMidRaw.x, pMidRaw.y, fanScale, f);
        const p1Raw = p0.clone().addScaledVector(dir, len);
        p1Raw.z = waveZ(p1Raw.x, p1Raw.y, fanScale, f);
        const nextR = Math.max(0.0042, rad * 0.69);
        const uv0 = depth / (maxFanDepth + 1);
        const uv1 = (depth + 1) / (maxFanDepth + 1);

        const seg = buildAquaticTube(
          [p0, pMidRaw, p1Raw],
          rad,
          nextR,
          Math.max(5, Math.round(tSegs * 0.45)),
          Math.max(6, rSegs - 2),
          depth === 0 ? cTrunk : cMain,
          depth >= 3 ? cTip : cMain,
          rand,
          depth >= maxFanDepth,
          0,
          0,
          [uv0, uv1]
        );
        seg.rotateY(fanYaw);
        seg.translate(fanOffset.x, fanOffset.y, fanOffset.z);
        (depth >= 2 ? detailGeometries : bodyGeometries).push(seg);

        if (depth >= 1) {
          nodesForBridges.push({ pt: pMidRaw.clone(), depth, rad: (rad + nextR) * 0.5 });
          nodesForBridges.push({ pt: p1Raw.clone(), depth, rad: nextR * 0.9 });
        }

        if (depth >= maxFanDepth) return;
        const forks = depth === 0 ? 4 : depth === 1 ? 3 : 2;
        for (let k = 0; k < forks; k++) {
          const span = depth === 0 ? 1.85 : depth === 1 ? 0.92 : 0.62;
          const spread =
            (k / Math.max(1, forks - 1) - 0.5) * span + (rand() - 0.5) * 0.14;
          const nextDir = new THREE.Vector3(
            dir.x * Math.cos(spread) - dir.y * Math.sin(spread),
            Math.max(0.16, dir.x * Math.sin(spread) + dir.y * Math.cos(spread)),
            0
          ).normalize();
          // Outer limbs slightly shorter to form a natural curved semicircular sea-fan perimeter
          const edgeAtten = depth === 0 ? 1.0 - Math.abs(k / (forks - 1) - 0.5) * 0.35 : 0.95 + rand() * 0.14;
          growFan(p1Raw, nextDir, len * (depth === 0 ? 1.95 : 0.78) * edgeAtten, nextR * 0.92, depth + 1);
        }
      };

      // Very short flared holdfast trunk (h * 0.10) branching almost immediately into broad lacy veins
      growFan(
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, 1, 0),
        h * 0.11 * fanScale,
        rBase * 0.56 * fanScale,
        0
      );

      // Dense concentric reticulated cross-veins connecting same-tier neighboring branches
      const minBridgeDist = h * 0.025 * fanScale;
      const maxBridgeDist = h * 0.13 * fanScale;
      const bridgePairsAdded = new Set<string>();
      for (let i = 0; i < nodesForBridges.length; i++) {
        let links = 0;
        const a = nodesForBridges[i];
        const aRad = Math.hypot(a.pt.x, a.pt.y);
        for (let j = i + 1; j < nodesForBridges.length; j++) {
          if (links >= 3) break;
          const b = nodesForBridges[j];
          if (Math.abs(a.depth - b.depth) > 1) continue;
          const bRad = Math.hypot(b.pt.x, b.pt.y);
          if (Math.abs(aRad - bRad) > h * 0.11 * fanScale) continue;
          const dist = a.pt.distanceTo(b.pt);
          if (dist < minBridgeDist || dist > maxBridgeDist) continue;
          const pairKey = `${i}_${j}`;
          if (bridgePairsAdded.has(pairKey)) continue;
          bridgePairsAdded.add(pairKey);

          const midB = a.pt.clone().lerp(b.pt, 0.5);
          midB.z = waveZ(midB.x, midB.y, fanScale, f);
          midB.y += dist * 0.12;
          const brR = Math.max(0.0032, Math.min(a.rad, b.rad) * 0.58);
          const uvAvg = THREE.MathUtils.clamp(((a.depth + b.depth) * 0.5) / (maxFanDepth + 1), 0.15, 0.95);
          const brGeo = buildAquaticTube(
            [a.pt, midB, b.pt],
            brR,
            brR * 0.85,
            3,
            4,
            cMain,
            cTip,
            rand,
            false,
            0,
            0,
            [uvAvg, uvAvg]
          );
          brGeo.rotateY(fanYaw);
          brGeo.translate(fanOffset.x, fanOffset.y, fanOffset.z);
          detailGeometries.push(brGeo);
          links++;
        }
      }
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 4. TUBE SPONGE CLUSTER (Conulose Chimneys + Flared Osculum Rims)
  // ═══════════════════════════════════════════════════════════════════════════
  else if (arch === 'tube_sponge_cluster') {
    const tubes = Math.max(4, Math.min(11, colonyCount + 2));
    const spongeSegs = Math.max(14, Math.round(tSegs * 1.4));
    const spongeRadial = Math.max(12, Math.round(rSegs * 1.1));
    const cOsculumAmber = p.colorAccent || cTip;
    for (let t = 0; t < tubes; t++) {
      const ang = (t / tubes) * Math.PI * 2 + rand() * 0.35;
      const dist = t === 0 ? 0 : rockR * (0.18 + rand() * 0.40);
      const tH = h * (t === 0 ? 0.96 : 0.38 + rand() * 0.50);
      const tR = Math.max(0.085, rBase * (0.44 + rand() * 0.42)) * leafSc * 0.85;
      const lean = t === 0 ? 0.08 : 0.20 + rand() * 0.30;

      const pts = [
        new THREE.Vector3(Math.cos(ang) * dist * 0.75, anchorY * 0.72, Math.sin(ang) * dist * 0.75),
        new THREE.Vector3(
          Math.cos(ang) * (dist + tH * lean * 0.45),
          anchorY + tH * 0.52,
          Math.sin(ang) * (dist + tH * lean * 0.45)
        ),
        new THREE.Vector3(
          Math.cos(ang) * (dist + tH * lean),
          anchorY + tH,
          Math.sin(ang) * (dist + tH * lean)
        ),
      ];

      // Closed watertight hollow chimney extrusion with conulose surface & flared iris osculum lip
      const curve = new THREE.CatmullRomCurve3(pts);
      const frames = computeTwistFreeFrames(curve, spongeSegs);
      const vRings = spongeSegs + 4;
      const vCount = (vRings + 1) * (spongeRadial + 1);
      const positions = new Float32Array(vCount * 3);
      const uvs = new Float32Array(vCount * 2);
      const colors = new Float32Array(vCount * 3);
      const colBase = new THREE.Color(cTrunk);
      const colBody = new THREE.Color(cMain);
      const colTipTone = new THREE.Color(cTip);
      const colAmber = new THREE.Color(cOsculumAmber);
      const tmpC = new THREE.Color();
      const indices: number[] = [];

      for (let i = 0; i <= vRings; i++) {
        let ct = Math.min(1, i / spongeSegs);
        let rMult = 0.72 + Math.sin(ct * Math.PI * 0.82) * 0.46;
        let lift = 0;
        if (i > spongeSegs) {
          const step = i - spongeSegs;
          if (step === 1) {
            rMult = 1.18;
            lift = tR * 0.16;
          } else if (step === 2) {
            rMult = 0.64; // Osculum hollow rim crest
            lift = tR * 0.09;
          } else if (step === 3) {
            ct = 0.70; // Deep inner atrium wall
            rMult = 0.46;
            lift = -tH * 0.25;
          } else {
            ct = 0.38; // Closed bottom floor inside sponge cavity
            rMult = 0.0005;
            lift = 0;
          }
        }
        const fIdx = Math.min(spongeSegs, i);
        const pt = curve.getPointAt(ct);
        const T = frames.tangents[fIdx];
        const N = frames.normals[fIdx];
        const B = frames.binormals[fIdx];

        for (let j = 0; j <= spongeRadial; j++) {
          const u = j / spongeRadial;
          const theta = u * Math.PI * 2;
          const conulose =
            i <= spongeSegs
              ? 1 +
                Math.sin(ct * 24 + theta * 5 + t * 1.7) * 0.055 +
                Math.cos(ct * 38 - theta * 7 + t) * 0.032
              : 1 + Math.sin(theta * 4 + t) * 0.04;
          const rad = Math.max(0.0004, tR * rMult * conulose);
          const cx = Math.cos(theta) * rad;
          const cz = Math.sin(theta) * rad;
          const idx = i * (spongeRadial + 1) + j;
          positions[idx * 3] = pt.x + cx * N.x + cz * B.x + lift * T.x;
          positions[idx * 3 + 1] = pt.y + cx * N.y + cz * B.y + lift * T.y;
          positions[idx * 3 + 2] = pt.z + cx * N.z + cz * B.z + lift * T.z;
          uvs[idx * 2] = u * 2;
          uvs[idx * 2 + 1] = i >= spongeSegs + 3 ? 0.15 : ct * 3;

          if (i > spongeSegs + 2) {
            tmpC.copy(colBase).multiplyScalar(0.35);
          } else if (i > spongeSegs) {
            tmpC.copy(colTipTone).lerp(colAmber, i === spongeSegs + 2 ? 0.85 : 0.48);
          } else if (ct < 0.45) {
            tmpC.copy(colBase).lerp(colBody, ct / 0.45);
          } else if (ct < 0.85) {
            tmpC.copy(colBody).lerp(colTipTone, (ct - 0.45) / 0.40);
          } else {
            tmpC.copy(colTipTone).lerp(colAmber, (ct - 0.85) / 0.15 * 0.45);
          }
          colors[idx * 3] = tmpC.r;
          colors[idx * 3 + 1] = tmpC.g;
          colors[idx * 3 + 2] = tmpC.b;
        }
      }

      for (let i = 0; i < vRings; i++) {
        for (let j = 0; j < spongeRadial; j++) {
          const a = i * (spongeRadial + 1) + j;
          const b = (i + 1) * (spongeRadial + 1) + j;
          const c = (i + 1) * (spongeRadial + 1) + (j + 1);
          const d = i * (spongeRadial + 1) + (j + 1);
          indices.push(a, d, b, b, d, c);
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      const std = recomputeWeldedSmoothNormals(ensureStandardAttributes(geo));
      bodyGeometries.push(std);
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 5. GIANT KELP FOREST & BULL KELP WHIP (Haptera + Stipes + Pneumatocysts + Streaming Blades)
  // ═══════════════════════════════════════════════════════════════════════════
  else if (arch === 'giant_kelp_forest' || arch === 'bull_kelp_whip') {
    const isBullKelp = arch === 'bull_kelp_whip';
    const stipes = Math.max(4, Math.min(8, colonyCount + 1));
    const currentFlowAng = 0.55;

    // Root-like haptera holdfast gripping the reef rock base
    const hapteraCount = Math.max(10, stipes * 3);
    for (let hp = 0; hp < hapteraCount; hp++) {
      const hAng = (hp / hapteraCount) * Math.PI * 2 + rand() * 0.25;
      const hReach = rockR * (0.48 + rand() * 0.34);
      const hPts = [
        new THREE.Vector3(Math.cos(hAng) * rockR * 0.08, anchorY * 0.95, Math.sin(hAng) * rockR * 0.08),
        new THREE.Vector3(Math.cos(hAng) * hReach * 0.55, anchorY * 0.76, Math.sin(hAng) * hReach * 0.55),
        new THREE.Vector3(Math.cos(hAng) * hReach, anchorY * 0.32, Math.sin(hAng) * hReach),
      ];
      const hapGeo = buildAquaticTube(
        hPts,
        Math.max(0.022, rBase * 0.14),
        Math.max(0.008, rBase * 0.045),
        4,
        6,
        cTrunk,
        cTrunk,
        rand,
        true
      );
      bodyGeometries.push(hapGeo);
    }

    for (let s = 0; s < stipes; s++) {
      const ang = (s / stipes) * Math.PI * 2 + rand() * 0.4;
      const dist = rockR * (0.08 + rand() * 0.28);
      const sx = Math.cos(ang) * dist;
      const sz = Math.sin(ang) * dist;
      const stipeH = h * (0.76 + rand() * 0.26);
      const driftBias = Math.cos(currentFlowAng) * h * 0.16;
      const driftBiasZ = Math.sin(currentFlowAng) * h * 0.16;
      const swayX = Math.cos(ang + 0.4) * h * (0.09 + waveAmp * 0.25) + driftBias;
      const swayZ = Math.sin(ang + 0.4) * h * (0.09 + waveAmp * 0.25) + driftBiasZ;

      const pts = [
        new THREE.Vector3(sx, anchorY * 0.72, sz),
        new THREE.Vector3(sx + swayX * 0.32, anchorY + stipeH * 0.34, sz + swayZ * 0.18),
        new THREE.Vector3(sx + swayX * 0.55, anchorY + stipeH * 0.68, sz + swayZ * 0.65),
        new THREE.Vector3(sx + swayX * 0.95, anchorY + stipeH, sz + swayZ * 0.95),
      ];

      const curve = new THREE.CatmullRomCurve3(pts);
      const stipeR = Math.max(0.024, rBase * 0.14);
      const topR = isBullKelp ? stipeR * 2.4 : stipeR * 0.55;
      const stipeGeo = buildAquaticTube(
        pts,
        stipeR * 1.3,
        topR,
        Math.max(10, tSegs + 3),
        Math.max(6, rSegs - 2),
        cTrunk,
        cMain,
        rand,
        !isBullKelp
      );
      bodyGeometries.push(stipeGeo);

      if (isBullKelp) {
        // Prominent smooth spherical-pyriform pneumatocyst float at apex + trailing ribbons in current
        const apex = pts[3];
        const bulbR = stipeR * 6.0 * leafSc;
        const bulb = new THREE.SphereGeometry(bulbR, Math.max(16, rSegs), 12);
        bulb.scale(1.0, 1.24, 1.0);
        const bulbStd = recomputeWeldedSmoothNormals(ensureStandardAttributes(bulb));
        bulbStd.translate(apex.x, apex.y + bulbR * 0.25, apex.z);
        colorizeGeometryGradient(bulbStd, cMain, cFlower, rand, 0.04);
        bodyGeometries.push(bulbStd);

        const ribbonCount = Math.max(9, Math.round(11 * Math.min(1.4, mult)));
        for (let r = 0; r < ribbonCount; r++) {
          const rAng = currentFlowAng + ((r / ribbonCount) - 0.5) * 1.65 + (rand() - 0.5) * 0.22;
          const bLen = h * (0.30 + rand() * 0.16) * leafSc;
          const blade = buildKelpBlade(
            bLen,
            bLen * 0.056,
            0.26,
            0.085,
            11,
            2,
            cMain,
            cTip,
            rand
          );
          const m = new THREE.Matrix4().makeTranslation(
            apex.x + Math.cos(rAng) * bulbR * 0.45,
            apex.y + bulbR * 1.38,
            apex.z + Math.sin(rAng) * bulbR * 0.45
          );
          m.multiply(new THREE.Matrix4().makeRotationY(rAng));
          m.multiply(new THREE.Matrix4().makeRotationX(1.68 + rand() * 0.32));
          blade.applyMatrix4(m);
          detailGeometries.push(blade);
        }
      } else {
        // Giant Kelp: Visible pear pneumatocysts + slender corrugated blades streaming in current
        const bladeNodes = Math.max(9, Math.round(12 * Math.min(1.4, mult)));
        for (let n = 1; n <= bladeNodes; n++) {
          const nt = 0.14 + (n / bladeNodes) * 0.82;
          const pos = curve.getPointAt(Math.min(1, nt));
          const bYaw = currentFlowAng + Math.sin(n * 2.3999 + ang) * 1.45;

          // Distinct gas-filled pneumatocyst pear bladder at each node
          const floatR = stipeR * 2.0 * leafSc;
          const bladder = new THREE.SphereGeometry(floatR, 10, 8);
          bladder.scale(0.82, 1.42, 0.82);
          bladder.applyQuaternion(
            new THREE.Quaternion().setFromUnitVectors(
              new THREE.Vector3(0, 1, 0),
              new THREE.Vector3(Math.cos(bYaw) * 0.55, 0.84, Math.sin(bYaw) * 0.55).normalize()
            )
          );
          const blStd = recomputeWeldedSmoothNormals(ensureStandardAttributes(bladder));
          blStd.translate(pos.x + Math.cos(bYaw) * floatR * 1.15, pos.y + floatR * 0.25, pos.z + Math.sin(bYaw) * floatR * 1.15);
          colorizeGeometryGradient(blStd, cMain, cFlower, rand, 0.04);
          bodyGeometries.push(blStd);

          // Slender corrugated kelp blade streaming gracefully out & downward in water
          const bLen = h * (0.22 + (1 - nt * 0.35) * 0.10) * leafSc;
          const blade = buildKelpBlade(
            bLen,
            bLen * 0.088,
            0.34,
            0.09,
            10,
            3,
            cMain,
            cTip,
            rand
          );
          const m = new THREE.Matrix4().makeTranslation(
            pos.x + Math.cos(bYaw) * floatR * 1.45,
            pos.y + floatR * 0.45,
            pos.z + Math.sin(bYaw) * floatR * 1.45
          );
          m.multiply(new THREE.Matrix4().makeRotationY(bYaw));
          m.multiply(new THREE.Matrix4().makeRotationX(1.62 + (rand() - 0.5) * 0.26));
          blade.applyMatrix4(m);
          detailGeometries.push(blade);
        }
      }
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 6. SEA ANEMONE TENTACLE CROWN (Muscular Pedal Column + Swollen Bubble-Tip Rings)
  // ═══════════════════════════════════════════════════════════════════════════
  else if (arch === 'sea_anemone_tentacles') {
    const anemones = Math.min(3, Math.max(1, Math.round(colonyCount * 0.28)));
    for (let a = 0; a < anemones; a++) {
      const sc = a === 0 ? 1.08 : 0.56 + rand() * 0.22;
      const ang = (a / Math.max(1, anemones)) * Math.PI * 2 + 0.4;
      const dist = a === 0 ? 0 : rockR * 0.48;
      const cx = Math.cos(ang) * dist;
      const cz = Math.sin(ang) * dist;
      const colH = h * 0.28 * sc;
      const colR = Math.max(0.24, rBase * 0.96) * sc * leafSc;

      const pedalPts = [
        new THREE.Vector3(cx, anchorY * 0.72, cz),
        new THREE.Vector3(cx, anchorY + colH * 0.48, cz),
        new THREE.Vector3(cx, anchorY + colH, cz),
      ];
      const pedal = buildAquaticTube(pedalPts, colR * 1.12, colR * 1.05, 6, Math.max(12, rSegs), cTrunk, cMain, rand, true, 12, 0.05);
      bodyGeometries.push(pedal);

      // Fleshy flared oral disc + 3 concentric rings of sinuous bubble-tip tentacles
      const oralDisc = new THREE.SphereGeometry(colR * 1.02, 16, 10);
      oralDisc.scale(1.0, 0.26, 1.0);
      oralDisc.translate(cx, anchorY + colH * 0.96, cz);
      const odStd = recomputeWeldedSmoothNormals(ensureStandardAttributes(oralDisc));
      colorizeGeometryGradient(odStd, cTrunk, cMain, rand, 0.04);
      setGeometryUvYConst(odStd, 0.45);
      bodyGeometries.push(odStd);

      const rings = 3;
      const colTipBio = p.colorLeafTip || cTip;
      for (let ring = 0; ring < rings; ring++) {
        const tentCount = Math.max(10, Math.round((ring === 0 ? 22 : ring === 1 ? 16 : 10) * Math.min(1.35, mult)));
        for (let t = 0; t < tentCount; t++) {
          const tAng = (t / tentCount) * Math.PI * 2 + ring * 0.32 + (rand() - 0.5) * 0.14;
          const rStart = colR * (0.86 - ring * 0.24);
          const tLen = colH * (1.55 - ring * 0.16) * (0.86 + rand() * 0.28) * leafSc;
          const splay = ring === 0 ? 1.18 : ring === 1 ? 0.78 : 0.42;
          const archLift = ring === 0 ? 0.48 : ring === 1 ? 0.78 : 0.96;
          const p0 = new THREE.Vector3(cx + Math.cos(tAng) * rStart, anchorY + colH * 0.94, cz + Math.sin(tAng) * rStart);
          const p1 = new THREE.Vector3(
            cx + Math.cos(tAng + 0.12) * (rStart + tLen * splay * 0.48),
            anchorY + colH + tLen * archLift * 0.68,
            cz + Math.sin(tAng + 0.12) * (rStart + tLen * splay * 0.48)
          );
          const p2 = new THREE.Vector3(
            cx + Math.cos(tAng + (rand() - 0.5) * 0.28) * (rStart + tLen * splay),
            anchorY + colH + tLen * (archLift * 0.85 + rand() * 0.18),
            cz + Math.sin(tAng + (rand() - 0.5) * 0.28) * (rStart + tLen * splay)
          );
          const tentGeo = buildAquaticTube(
            [p0, p1, p2],
            colR * 0.145,
            colR * 0.085,
            8,
            8,
            cMain,
            cFlower,
            rand,
            false,
            0,
            0,
            [0.35, 0.82]
          );
          detailGeometries.push(tentGeo);

          // Swollen translucent bioluminescent bubble-tip bulb (Entacmaea quadricolor)
          const tipBulb = new THREE.SphereGeometry(colR * 0.125, 10, 8);
          tipBulb.scale(1.0, 1.32, 1.0);
          const tentDir = p2.clone().sub(p1).normalize();
          tipBulb.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), tentDir));
          const tipStd = recomputeWeldedSmoothNormals(ensureStandardAttributes(tipBulb));
          tipStd.translate(p2.x, p2.y, p2.z);
          colorizeGeometryGradient(tipStd, cFlower, colTipBio, rand, 0.03);
          setGeometryUvYConst(tipStd, 0.98);
          detailGeometries.push(tipStd);
        }
      }
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 7. PLATE / SHELF MONTIPORA CORAL (Spiral Calcareous Tiers)
  // ═══════════════════════════════════════════════════════════════════════════
  else if (arch === 'plate_montipora_whorl') {
    const centralPillar = buildAquaticTube(
      [
        new THREE.Vector3(0, anchorY * 0.68, 0),
        new THREE.Vector3(0, anchorY + h * 0.44, 0),
      ],
      rBase * 0.68,
      rBase * 0.34,
      5,
      rSegs,
      cTrunk,
      cMain,
      rand,
      true,
      0,
      0,
      [0, 0.55]
    );
    bodyGeometries.push(centralPillar);

    const tierCount = Math.max(6, Math.round(colonyCount * 1.6));
    for (let t = 0; t < tierCount; t++) {
      const frac = t / Math.max(1, tierCount - 1);
      const ang = t * 2.39996 + rand() * 0.2;
      const py = anchorY + h * (0.08 + frac * 0.44);
      const plateR = h * (0.50 - frac * 0.26) * leafSc;
      const radSegs = Math.max(44, Math.round(52 * Math.min(1.4, mult)));

      const plate = new THREE.CylinderGeometry(plateR, plateR * 0.24, plateR * 0.10, radSegs, 10);
      const pos = plate.attributes.position;
      const pUv = plate.attributes.uv;
      for (let i = 0; i < pos.count; i++) {
        const px = pos.getX(i);
        const pyLocal = pos.getY(i);
        const pz = pos.getZ(i);
        const rRatio = THREE.MathUtils.clamp(Math.hypot(px, pz) / Math.max(0.01, plateR), 0, 1);
        const theta = Math.atan2(pz, px);
        const ruffle =
          (Math.sin(theta * 6 + t * 1.4) * 0.085 + Math.cos(theta * 11 - t * 0.9) * 0.03) *
          plateR *
          Math.pow(rRatio, 1.45);
        const cupLift = Math.pow(rRatio, 1.45) * plateR * 0.28;
        // Soften outer lip bevel cleanly
        const rimTaper = rRatio > 0.85 ? 1.0 - (rRatio - 0.85) * 2.5 : 1.0;
        pos.setY(i, pyLocal * Math.max(0.35, rimTaper) + cupLift + ruffle);
        if (pUv) pUv.setY(i, rRatio);
      }
      const plateStd = recomputeWeldedSmoothNormals(ensureStandardAttributes(plate));
      const m = new THREE.Matrix4().makeTranslation(
        Math.cos(ang) * rBase * (0.34 - frac * 0.14),
        py,
        Math.sin(ang) * rBase * (0.34 - frac * 0.14)
      );
      m.multiply(new THREE.Matrix4().makeRotationY(ang));
      m.multiply(new THREE.Matrix4().makeRotationZ(-0.14));
      plateStd.applyMatrix4(m);
      colorizeGeometryGradient(plateStd, cMain, cTip, rand, 0.06);
      bodyGeometries.push(plateStd);
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 8. ORGAN PIPE CORAL WITH 8-RAY STAR POLYPS (Tubipora musica)
  // ═══════════════════════════════════════════════════════════════════════════
  else if (arch === 'pillar_organ_pipe_coral') {
    const pipeCount = Math.max(20, Math.round(colonyCount * 4.0 * Math.min(1.3, mult)));
    const maxPipeR = rockR * 0.66;

    // Interconnecting horizontal calcareous red stolon platforms tucked snugly between pipes
    for (const pFrac of [0.30, 0.58]) {
      const platR = maxPipeR * (0.64 + pFrac * 0.16);
      const platY = anchorY + h * pFrac * 0.44;
      const plat = new THREE.CylinderGeometry(platR, platR * 0.94, h * 0.028, Math.max(20, rSegs));
      const pPos = plat.attributes.position;
      for (let k = 0; k < pPos.count; k++) {
        const vx = pPos.getX(k);
        const vz = pPos.getZ(k);
        const r = Math.hypot(vx, vz) / Math.max(0.01, platR);
        const a = Math.atan2(vz, vx);
        const edge = 1 + Math.sin(a * 7 + pFrac * 4) * 0.05 * r;
        pPos.setX(k, vx * edge);
        pPos.setZ(k, vz * edge);
      }
      const platStd = recomputeWeldedSmoothNormals(ensureStandardAttributes(plat));
      platStd.translate(0, platY, 0);
      colorizeGeometryGradient(platStd, cTrunk, cMain, rand, 0.04);
      setGeometryUvYConst(platStd, 0.4);
      bodyGeometries.push(platStd);
    }

    for (let i = 0; i < pipeCount; i++) {
      const t = i / pipeCount;
      const ang = i * 2.39996;
      const radNorm = Math.sqrt(t);
      const r = maxPipeR * radNorm;
      const px = Math.cos(ang) * r;
      const pz = Math.sin(ang) * r;
      // Rounded dome colony silhouette (tallest pipes at crown, shorter outer perimeter pipes)
      const domeProfile = Math.sqrt(Math.max(0.15, 1 - radNorm * radNorm * 0.72));
      const pH = h * (0.28 + domeProfile * 0.52 + rand() * 0.08);
      const pipeR = Math.max(0.034, rBase * (0.115 + (1 - radNorm) * 0.03));

      const tube = buildAquaticTube(
        [
          new THREE.Vector3(px * 0.65, anchorY * 0.78, pz * 0.65),
          new THREE.Vector3(px * 0.95, anchorY + pH * 0.52, pz * 0.95),
          new THREE.Vector3(px * 1.12, anchorY + pH, pz * 1.12),
        ],
        pipeR * 0.92,
        pipeR * 1.08,
        Math.max(7, Math.round(tSegs * 0.6)),
        Math.max(10, rSegs),
        cTrunk,
        cMain,
        rand,
        'hollow_cup',
        0,
        0,
        [0, 0.68]
      );
      bodyGeometries.push(tube);

      const polyp = createStarPolyp(pipeR * 2.95 * leafSc, cTip, cFlower, rand, 8);
      const outTilt = new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(px * 0.28, 1.0, pz * 0.28).normalize()
      );
      polyp.applyQuaternion(outTilt);
      polyp.translate(px * 1.12, anchorY + pH - pipeR * 0.12, pz * 1.12);
      setGeometryUvYConst(polyp, 0.96);
      detailGeometries.push(polyp);
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 9. RED SEAWEED DULSE (Palmaria palmata: Palmate & Dichotomous Lobed Fronds)
  // ═══════════════════════════════════════════════════════════════════════════
  else if (arch === 'red_seaweed_dulse') {
    const frondClusters = Math.max(8, Math.round(colonyCount * 2.2 * Math.min(1.4, mult)));
    const stipeCol = cTrunk;
    const baseCol = cMain;
    const tipCol = cTip;

    for (let f = 0; f < frondClusters; f++) {
      const t = f / frondClusters;
      const ang = f * 2.39996 + rand() * 0.25;
      const dist = rockR * 0.42 * Math.sqrt(t);
      const fx = Math.cos(ang) * dist;
      const fz = Math.sin(ang) * dist;
      const tiltOut = 0.24 + Math.sqrt(t) * 0.62;
      const stipeLen = h * (0.14 + rand() * 0.08);
      const branchDir = new THREE.Vector3(Math.cos(ang) * Math.sin(tiltOut), Math.cos(tiltOut), Math.sin(ang) * Math.sin(tiltOut)).normalize();
      const splitPt = new THREE.Vector3(fx, anchorY * 0.78, fz).addScaledVector(branchDir, stipeLen);

      const stipeGeo = buildAquaticTube(
        [new THREE.Vector3(fx * 0.8, anchorY * 0.72, fz * 0.8), splitPt],
        Math.max(0.016, rBase * 0.07),
        Math.max(0.012, rBase * 0.05),
        4,
        6,
        stipeCol,
        baseCol,
        rand,
        false
      );
      bodyGeometries.push(stipeGeo);

      // 2-3 outward-fanning palmate rounded crimson blades springing cleanly from stipe apex
      const lobeCount = f % 2 === 0 ? 3 : 2;
      for (let l = 0; l < lobeCount; l++) {
        const lobeSpread = (l - (lobeCount - 1) * 0.5) * 0.42 + (rand() - 0.5) * 0.12;
        const lobeAng = ang + lobeSpread;
        const fLen = h * (0.44 + (1 - Math.abs(lobeSpread) * 0.35) * 0.22) * leafSc * 0.72;
        const maxW = fLen * (0.18 + rand() * 0.04);

        // Dedicated blunt-lobed palmate dulse blade (rounded margin instead of needle point)
        const rows = 14;
        const cols = 6;
        const posArr: number[] = [];
        const uvArr: number[] = [];
        const idxArr: number[] = [];
        for (let r = 0; r <= rows; r++) {
          const v = r / rows;
          // Wedge fan silhouette: narrow stipe neck -> broad rounded palmate fan crest -> soft rounded lobe tip
          const widthEnv =
            v < 0.14
              ? 0.08 + 0.42 * (v / 0.14)
              : v < 0.78
              ? 0.50 + 0.50 * Math.sin(((v - 0.14) / 0.64) * Math.PI * 0.5)
              : Math.sqrt(Math.max(0.02, 1 - Math.pow((v - 0.78) / 0.22, 2.0)));
          const halfW = maxW * widthEnv;
          const y = v * fLen;
          const archZ = Math.sin(v * Math.PI * 1.65) * fLen * 0.065;
          for (let c = 0; c <= cols; c++) {
            const u = c / cols;
            const sx = (u - 0.5) * 2;
            const edgeDist = Math.abs(sx);
            const ruffle = Math.sin(v * Math.PI * 5.0 + sx * 1.9 + l) * 0.22 * maxW * edgeDist * Math.sin(v * Math.PI);
            posArr.push(sx * halfW, y, archZ + ruffle);
            uvArr.push(u, v);
          }
        }
        const stride = cols + 1;
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const a = r * stride + c;
            const b = (r + 1) * stride + c;
            const d = r * stride + (c + 1);
            const e = (r + 1) * stride + (c + 1);
            idxArr.push(a, d, b, b, d, e);
          }
        }
        const bGeo = new THREE.BufferGeometry();
        bGeo.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
        bGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvArr, 2));
        bGeo.setIndex(idxArr);
        bGeo.computeVertexNormals();
        const blade = recomputeWeldedSmoothNormals(ensureStandardAttributes(bGeo));
        colorizeGeometryGradient(blade, baseCol, tipCol, rand, 0.05);

        const lobeM = new THREE.Matrix4().makeTranslation(splitPt.x, splitPt.y, splitPt.z);
        // Align local +Z outward along radial vector (cos(lobeAng), 0, sin(lobeAng))
        lobeM.multiply(new THREE.Matrix4().makeRotationY(Math.PI * 0.5 - lobeAng));
        lobeM.multiply(new THREE.Matrix4().makeRotationX(tiltOut + 0.18 + rand() * 0.16));
        blade.applyMatrix4(lobeM);
        detailGeometries.push(blade);
      }
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 9B. SARGASSUM / BLADDER WRACK (Branching Stems + Spherical Vesicles + Serrated Blades)
  // ═══════════════════════════════════════════════════════════════════════════
  else if (arch === 'bladder_wrack_sargassum') {
    const stemCount = Math.max(5, Math.round(colonyCount * 1.4 * Math.min(1.4, mult)));
    const flowBias = 0.35;

    for (let s = 0; s < stemCount; s++) {
      const ang = (s / stemCount) * Math.PI * 2 + (rand() - 0.5) * 0.35;
      const dist = rockR * (0.10 + (s % 2) * 0.26);
      const sx = Math.cos(ang) * dist;
      const sz = Math.sin(ang) * dist;
      const stemH = h * (0.68 + rand() * 0.28);
      const spreadR = stemH * (0.28 + rand() * 0.16);
      const p0 = new THREE.Vector3(sx, anchorY * 0.72, sz);
      const p1 = new THREE.Vector3(
        sx + Math.cos(ang) * spreadR * 0.45 + Math.cos(flowBias) * stemH * 0.08,
        anchorY + stemH * 0.48,
        sz + Math.sin(ang) * spreadR * 0.45 + Math.sin(flowBias) * stemH * 0.08
      );
      const p2 = new THREE.Vector3(
        sx + Math.cos(ang) * spreadR + Math.cos(flowBias) * stemH * 0.18,
        anchorY + stemH,
        sz + Math.sin(ang) * spreadR + Math.sin(flowBias) * stemH * 0.18
      );
      const stemCurve = new THREE.CatmullRomCurve3([p0, p1, p2]);
      const stipeGeo = buildAquaticTube(
        [p0, p1, p2],
        Math.max(0.018, rBase * 0.075),
        Math.max(0.008, rBase * 0.032),
        8,
        6,
        cTrunk,
        cMain,
        rand,
        true
      );
      bodyGeometries.push(stipeGeo);

      // Branching lateral blades + spherical golden gas vesicles along each Sargassum stem
      const nodeCount = Math.max(7, Math.round(10 * Math.min(1.3, mult)));
      for (let n = 1; n <= nodeCount; n++) {
        const nt = 0.16 + (n / nodeCount) * 0.80;
        const pos = stemCurve.getPointAt(Math.min(1, nt));
        const bAng = ang + (n % 2 === 0 ? 1 : -1) * (0.45 + rand() * 0.45);
        const bLen = h * (0.20 + (1 - nt * 0.45) * 0.12) * leafSc;
        const blade = buildKelpBlade(
          bLen,
          bLen * 0.095,
          0.26,
          0.075,
          7,
          2,
          cMain,
          cTip,
          rand,
          false
        );
        const m = new THREE.Matrix4().makeTranslation(pos.x, pos.y, pos.z);
        m.multiply(new THREE.Matrix4().makeRotationY(Math.PI * 0.5 - bAng));
        m.multiply(new THREE.Matrix4().makeRotationX(0.95 + rand() * 0.35));
        blade.applyMatrix4(m);
        detailGeometries.push(blade);

        // Stalked spherical golden gas vesicle (air bladder) beside blade node
        const vesR = Math.max(0.028, rBase * (0.14 + rand() * 0.05));
        const vesPos = new THREE.Vector3(
          pos.x + Math.cos(bAng + 0.3) * vesR * 1.6,
          pos.y + vesR * 0.9,
          pos.z + Math.sin(bAng + 0.3) * vesR * 1.6
        );
        const ves = new THREE.SphereGeometry(vesR, 10, 8);
        const vesStd = recomputeWeldedSmoothNormals(ensureStandardAttributes(ves));
        vesStd.translate(vesPos.x, vesPos.y, vesPos.z);
        colorizeGeometryGradient(vesStd, cTip, cFlower, rand, 0.03);
        bodyGeometries.push(vesStd);
      }
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 9C. POSIDONIA SEAGRASS MEADOW (Rhizome Matte + Fascicle Tufted Ribbon Blades)
  // ═══════════════════════════════════════════════════════════════════════════
  else if (arch === 'seagrass_posidonia_meadow') {
    const tuftCount = Math.max(7, Math.round(colonyCount * 1.8 * Math.min(1.3, mult)));
    const flowYaw = 0.48;
    const matteCol = p.colorTrunk || '#14532d';

    for (let tf = 0; tf < tuftCount; tf++) {
      const t = tf / tuftCount;
      const ang = tf * 2.39996 + rand() * 0.3;
      const dist = rockR * 0.68 * Math.sqrt(t);
      const fx = Math.cos(ang) * dist;
      const fz = Math.sin(ang) * dist;

      // Woody fibrous rhizome shoot sheath anchoring each seagrass fascicle into the matte
      const sheathH = h * (0.10 + rand() * 0.05);
      const sheathGeo = buildAquaticTube(
        [
          new THREE.Vector3(fx, anchorY * 0.65, fz),
          new THREE.Vector3(fx, anchorY * 0.72 + sheathH, fz),
        ],
        Math.max(0.028, rBase * 0.11),
        Math.max(0.020, rBase * 0.08),
        4,
        6,
        '#4b3a22',
        matteCol,
        rand,
        false
      );
      bodyGeometries.push(sheathGeo);

      // Fascicle of 6 linear ribbon blades per shoot fanning outward & swaying gracefully in current
      const bladesPerTuft = 6;
      for (let b = 0; b < bladesPerTuft; b++) {
        const bYaw = flowYaw + (b / bladesPerTuft - 0.5) * 1.35 + (rand() - 0.5) * 0.25;
        const bLen = h * (0.48 + (b % 2) * 0.14 + rand() * 0.16) * leafSc * 0.80;
        const halfW = Math.max(0.022, bLen * 0.024);

        // Linear-strap Posidonia ribbon with rounded blunt apex (zero needle tips!)
        const rows = 14;
        const posArr: number[] = [];
        const uvArr: number[] = [];
        const idxArr: number[] = [];
        for (let r = 0; r <= rows; r++) {
          const v = r / rows;
          const tipRound = v > 0.86 ? Math.sqrt(Math.max(0.04, 1 - Math.pow((v - 0.86) / 0.14, 2.0))) : 1.0;
          const wCur = halfW * tipRound;
          const y = v * bLen;
          // Smooth current bend gently forward along local +Z (archZ >= 0) without folding backward
          const archZ = Math.pow(v, 1.65) * bLen * (0.24 + (b % 3) * 0.08) + Math.sin(v * Math.PI * 2.0 + b) * bLen * 0.022;
          const yDrop = y - Math.pow(v, 2.1) * bLen * 0.16;
          for (let c = 0; c <= 2; c++) {
            const u = c / 2;
            const sx = (u - 0.5) * 2;
            posArr.push(sx * wCur, yDrop, archZ);
            uvArr.push(u, v);
          }
        }
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < 2; c++) {
            const a = r * 3 + c;
            const bIdx = (r + 1) * 3 + c;
            const d = r * 3 + (c + 1);
            const e = (r + 1) * 3 + (c + 1);
            idxArr.push(a, d, bIdx, bIdx, d, e);
          }
        }
        const bGeo = new THREE.BufferGeometry();
        bGeo.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
        bGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvArr, 2));
        bGeo.setIndex(idxArr);
        bGeo.computeVertexNormals();
        const blade = recomputeWeldedSmoothNormals(ensureStandardAttributes(bGeo));
        colorizeGeometryGradient(blade, cMain, cTip, rand, 0.05);

        const m = new THREE.Matrix4().makeTranslation(fx, anchorY * 0.72 + sheathH * 0.8, fz);
        m.multiply(new THREE.Matrix4().makeRotationY(Math.PI * 0.5 - bYaw));
        m.multiply(new THREE.Matrix4().makeRotationX(0.14 + rand() * 0.22));
        blade.applyMatrix4(m);
        detailGeometries.push(blade);
      }
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 10. SUN CORAL TUBASTRAEA (Tubular Orange-Scarlet Calyces + Lush Golden Polyps)
  // ═══════════════════════════════════════════════════════════════════════════
  else if (arch === 'sun_coral_tubastraea') {
    const cupCount = Math.max(10, Math.round((11 + colonyCount) * Math.min(1.3, mult)));
    const goldenAngle = 2.39996323;
    for (let i = 0; i < cupCount; i++) {
      const t = i / cupCount;
      const yaw = i * goldenAngle + (rand() - 0.5) * 0.32;
      const spread = 0.14 + Math.sqrt(t) * 0.88;
      const len = h * (0.24 + (1 - t * 0.55) * 0.30);
      const rCup = rBase * (0.20 + (1 - t * 0.35) * 0.12);

      const dir = new THREE.Vector3(Math.cos(yaw) * spread, 0.94 - spread * 0.38, Math.sin(yaw) * spread).normalize();
      const basePt = new THREE.Vector3(Math.cos(yaw) * rockR * 0.26, anchorY * 0.82, Math.sin(yaw) * rockR * 0.26);
      const midPt = basePt.clone().addScaledVector(dir, len * 0.52).add(new THREE.Vector3(0, len * 0.06, 0));
      const endPt = basePt.clone().addScaledVector(dir, len);

      const stalkGeo = buildAquaticTube(
        [basePt, midPt, endPt],
        rCup * 0.72,
        rCup * 1.04,
        Math.max(8, Math.round(tSegs * 0.7)),
        Math.max(12, rSegs),
        cTrunk,
        cMain,
        rand,
        'hollow_cup',
        8,
        0.045,
        [0, 0.68]
      );
      bodyGeometries.push(stalkGeo);

      const starCup = createStarPolyp(
        rCup * 1.62 * leafSc,
        cMain,
        cTip,
        rand,
        16
      );
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      starCup.applyQuaternion(q);
      const cupAnchor = endPt.clone().addScaledVector(dir, -rCup * 0.16);
      starCup.translate(cupAnchor.x, cupAnchor.y, cupAnchor.z);
      setGeometryUvYConst(starCup, 0.96);
      detailGeometries.push(starCup);
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 11. STAR FAVIA / Dipsastraea speciosa (High-Res Sculpted Plocoid Corallites)
  // ═══════════════════════════════════════════════════════════════════════════
  else if (arch === 'star_favia_boulder') {
    const domeR = Math.max(0.68, rBase * 1.95) * leafSc;
    const domeH = Math.min(domeR * 0.84, Math.max(0.52, h * 0.42));
    const segU = Math.max(76, Math.round(88 * Math.min(1.35, mult)));
    const segV = Math.max(48, Math.round(56 * Math.min(1.35, mult)));
    const domeGeo = new THREE.SphereGeometry(domeR, segU, segV);
    const dPos = domeGeo.attributes.position;

    // Distribute golden-angle plocoid corallite centers cleanly over upper dome
    const pitCount = 42;
    const goldenAngle = 2.39996323;
    const pitDirs: THREE.Vector3[] = [];
    for (let c = 0; c < pitCount; c++) {
      const ct = (c + 0.45) / pitCount;
      const phi = Math.acos(1 - ct * 0.90);
      const theta = c * goldenAngle;
      pitDirs.push(
        new THREE.Vector3(
          Math.sin(phi) * Math.cos(theta),
          Math.cos(phi),
          Math.sin(phi) * Math.sin(theta)
        ).normalize()
      );
    }

    const cBaseCol = new THREE.Color(cTrunk);
    const cWallCol = new THREE.Color(cMain);
    const cRimCol = new THREE.Color(cTip);
    const cMouthCol = new THREE.Color(cFlower);
    const tmpCol = new THREE.Color();
    const colors = new Float32Array(dPos.count * 3);
    const dirVec = new THREE.Vector3();

    for (let i = 0; i < dPos.count; i++) {
      const x = dPos.getX(i);
      const y = dPos.getY(i);
      const z = dPos.getZ(i);
      const len = Math.hypot(x, y, z) || 1;
      dirVec.set(x / len, y / len, z / len);

      if (dirVec.y < -0.05) {
        dPos.setXYZ(i, x * 1.02, y * 0.20, z * 1.02);
        colors[i * 3] = cBaseCol.r;
        colors[i * 3 + 1] = cBaseCol.g;
        colors[i * 3 + 2] = cBaseCol.b;
        continue;
      }

      // Voronoi angular distances on unit sphere -> smooth plocoid corallite cup + raised rim ring
      let d1 = 99;
      let d2 = 99;
      for (let c = 0; c < pitDirs.length; c++) {
        const angDist = Math.acos(THREE.MathUtils.clamp(dirVec.dot(pitDirs[c]), -1, 1));
        if (angDist < d1) {
          d2 = d1;
          d1 = angDist;
        } else if (angDist < d2) {
          d2 = angDist;
        }
      }

      const cellRadius = 0.24;
      const pitDepth = Math.max(0, 1.0 - THREE.MathUtils.smoothstep(d1, 0.01, cellRadius * 0.54));
      const rimRing = Math.exp(-Math.pow((d1 - cellRadius * 0.68) / 0.055, 2.0));
      const wallFactor = 1.0 - THREE.MathUtils.smoothstep(d2 - d1, 0.0, 0.09);
      const hemiMask = THREE.MathUtils.smoothstep(dirVec.y, -0.02, 0.20);
      const macroNoise = noise3D(dirVec.x * 2.0, dirVec.y * 2.0, dirVec.z * 2.0, seedOff) * 0.025;

      const radialScale = 1.0 + hemiMask * (rimRing * 0.055 + wallFactor * 0.02 - pitDepth * 0.085) + macroNoise;
      const py = (y / domeR) * domeH * radialScale;
      dPos.setXYZ(i, x * radialScale, py, z * radialScale);

      tmpCol.copy(cBaseCol).lerp(cWallCol, THREE.MathUtils.clamp(rimRing * 0.72 + wallFactor * 0.35 + 0.15, 0, 1));
      if (rimRing > 0.45) {
        tmpCol.lerp(cRimCol, THREE.MathUtils.clamp((rimRing - 0.45) * 1.15, 0, 0.75));
      }
      if (pitDepth > 0.12) {
        tmpCol.lerp(cMouthCol, THREE.MathUtils.clamp((pitDepth - 0.12) * 1.18, 0, 1));
      }
      colors[i * 3] = tmpCol.r;
      colors[i * 3 + 1] = tmpCol.g;
      colors[i * 3 + 2] = tmpCol.b;
    }

    domeGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const domeStd = recomputeWeldedSmoothNormals(ensureStandardAttributes(domeGeo));
    domeStd.translate(0, anchorY * 0.72, 0);
    setGeometryUvYByHeight(domeStd, anchorY * 0.65, anchorY * 0.72 + domeH);
    bodyGeometries.push(domeStd);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 12. TABLE ACROPORA (Acropora hyacinthus: Pedicel + Flat Horizontal Lattice Table + Branchlets)
  // ═══════════════════════════════════════════════════════════════════════════
  else if (arch === 'table_acropora_bush') {
    const pedicelH = h * 0.24;
    const pedicel = buildAquaticTube(
      [
        new THREE.Vector3(0, anchorY * 0.72, 0),
        new THREE.Vector3(0, anchorY + pedicelH, 0),
      ],
      rBase * 0.55,
      rBase * 0.72,
      4,
      rSegs,
      cTrunk,
      cTrunk,
      rand,
      true,
      0,
      0,
      [0, 0.2]
    );
    bodyGeometries.push(pedicel);

    const goldenAngle = 2.39996323;
    const bushFreq = 30.0 / Math.max(0.85, h * 0.65);
    const mainR = Math.max(0.95, rBase * 3.8) * leafSc;
    const shelves = [
      { cx: 0, cz: 0, y: anchorY + pedicelH * 0.92, tableR: mainR, rays: Math.max(16, Math.round(22 * Math.min(1.4, mult))), branchlets: Math.max(80, Math.round(120 * Math.min(1.4, mult))) },
      { cx: mainR * 0.55, cz: mainR * 0.34, y: anchorY + pedicelH * 0.45, tableR: mainR * 0.52, rays: Math.max(10, Math.round(12 * Math.min(1.3, mult))), branchlets: Math.max(32, Math.round(48 * Math.min(1.3, mult))) },
    ];

    for (let sh = 0; sh < shelves.length; sh++) {
      const shelf = shelves[sh];
      const hub = new THREE.Vector3(shelf.cx, shelf.y, shelf.cz);

      // Flat horizontal radial table struts curving organically into a scalloped rim
      for (let r = 0; r < shelf.rays; r++) {
        const yaw = (r / shelf.rays) * Math.PI * 2 + (rand() - 0.5) * 0.16 + sh * 0.4;
        const dx = Math.cos(yaw);
        const dz = Math.sin(yaw);
        const perpX = -dz;
        const perpZ = dx;
        const sway = (rand() - 0.5) * shelf.tableR * 0.10;
        const limbR = shelf.tableR * (0.86 + Math.sin(yaw * 5 + sh) * 0.08 + rand() * 0.12);
        const pMid = new THREE.Vector3(
          hub.x + dx * limbR * 0.52 + perpX * sway,
          hub.y + h * 0.04,
          hub.z + dz * limbR * 0.52 + perpZ * sway
        );
        const pEnd = new THREE.Vector3(
          hub.x + dx * limbR,
          hub.y + h * (0.065 + rand() * 0.03),
          hub.z + dz * limbR
        );
        const strut = buildAquaticTube(
          [hub, pMid, pEnd],
          rBase * (sh === 0 ? 0.16 : 0.12),
          rBase * 0.055,
          6,
          Math.max(7, Math.round(rSegs * 0.7)),
          cTrunk,
          cMain,
          rand,
          true,
          0,
          0,
          [0.15, 0.72]
        );
        bodyGeometries.push(strut);

        // Soft curved horizontal outer table lobe tip
        const tipUp = pEnd.clone().add(new THREE.Vector3(dx * rBase * 0.18, h * 0.045, dz * rBase * 0.18));
        const rimFinger = buildAquaticTube(
          [pEnd, tipUp],
          rBase * 0.065,
          rBase * 0.032,
          4,
          6,
          cMain,
          cTip,
          rand,
          true,
          0,
          0,
          [0.65, 1.0]
        );
        detailGeometries.push(rimFinger);
      }

      // Organic wavy concentric anastomosing lattice rings weaving the horizontal plate
      for (const ringFrac of [0.24, 0.44, 0.64, 0.82, 0.96]) {
        const ringR = shelf.tableR * ringFrac;
        const ringY = hub.y + h * (0.025 + ringFrac * 0.042);
        const ringSegs = Math.max(18, shelf.rays * 2);
        const ringPts: THREE.Vector3[] = [];
        for (let k = 0; k <= ringSegs; k++) {
          const a = (k / ringSegs) * Math.PI * 2;
          const wobble = 1 + Math.sin(a * 5 + sh) * 0.055 + Math.cos(a * 9 - ringFrac * 6) * 0.03;
          ringPts.push(new THREE.Vector3(hub.x + Math.cos(a) * ringR * wobble, ringY + Math.sin(a * 7) * 0.008, hub.z + Math.sin(a) * ringR * wobble));
        }
        const ringCol = ringFrac > 0.85 ? cTip : cMain;
        const latticeRing = buildAquaticTube(
          ringPts,
          rBase * (0.095 - ringFrac * 0.038),
          rBase * (0.095 - ringFrac * 0.038),
          ringSegs,
          6,
          cMain,
          ringCol,
          rand,
          false,
          0,
          0,
          [0.32 + ringFrac * 0.3, 0.42 + ringFrac * 0.4]
        );
        bodyGeometries.push(latticeRing);
      }

      // Dense, slightly curving organic upward branchlets with irregular heights & rose-pink corallite tips
      for (let i = 0; i < shelf.branchlets; i++) {
        const t = (i + 0.5) / shelf.branchlets;
        const yaw = i * goldenAngle + (rand() - 0.5) * 0.28;
        const radialT = Math.sqrt(t);
        const rOff = shelf.tableR * (0.08 + radialT * 0.86);
        const wobble = 1 + Math.sin(yaw * 5 + sh) * 0.045;
        const baseY = hub.y + h * (0.025 + radialT * 0.042);

        const wx = hub.x + Math.cos(yaw) * rOff * wobble;
        const wz = hub.z + Math.sin(yaw) * rOff * wobble;
        // Skip secondary shelf branchlets that would poke underneath the overlapping upper shelf
        if (sh === 1 && Math.hypot(wx, wz) < mainR * 0.92) continue;

        const startPt = new THREE.Vector3(wx, baseY, wz);
        const outLean = 0.08 + radialT * 0.24 + (rand() - 0.5) * 0.12;
        const swayYaw = yaw + (rand() - 0.5) * 0.9;
        const dir = new THREE.Vector3(Math.cos(swayYaw) * outLean, 1.0, Math.sin(swayYaw) * outLean).normalize();
        const bLen = h * (0.08 + (1 - radialT * 0.35) * 0.09 + rand() * 0.075);
        const rad = Math.max(0.013, rBase * (0.092 - radialT * 0.024));
        const midPt = startPt
          .clone()
          .addScaledVector(dir, bLen * 0.52)
          .add(new THREE.Vector3((rand() - 0.5) * 0.025, 0, (rand() - 0.5) * 0.025));
        const endPt = startPt.clone().addScaledVector(dir, bLen);

        const isEdgePink = radialT > 0.62;
        const twigGeo = buildAquaticTube(
          [startPt, midPt, endPt],
          rad,
          rad * 0.52,
          Math.max(4, Math.round(tSegs * 0.4)),
          Math.max(6, Math.round(rSegs * 0.65)),
          isEdgePink ? cMain : cTrunk,
          cTip,
          rand,
          true,
          0,
          0,
          [isEdgePink ? 0.52 : 0.32, 1.0]
        );
        const relievedTwig = applyCoralliteSurfaceRelief(twigGeo, {
          verrucaAmplitude: Math.min(0.0045, rad * 0.1),
          verrucaFrequency: bushFreq * 1.15,
          colorBase: isEdgePink ? cMain : cTrunk,
          colorMid: cMain,
          colorTip: cTip,
        });
        detailGeometries.push(relievedTwig);

        // Occasional organic short side-bud fork on inner branchlets
        if (i % 3 === 0) {
          const budDir = dir
            .clone()
            .add(new THREE.Vector3(Math.cos(yaw + 1.1) * 0.55, 0.45, Math.sin(yaw + 1.1) * 0.55))
            .normalize();
          const budEnd = midPt.clone().addScaledVector(budDir, bLen * 0.52);
          const budGeo = buildAquaticTube(
            [midPt, budEnd],
            rad * 0.68,
            rad * 0.42,
            4,
            6,
            cMain,
            cTip,
            rand,
            true,
            0,
            0,
            [0.65, 1.0]
          );
          recomputeWeldedSmoothNormals(budGeo);
          detailGeometries.push(budGeo);
        }
      }
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 13. PECTINIA / LETTUCE CORAL (Thick Double-Walled Smooth Calcareous Folia)
  // ═══════════════════════════════════════════════════════════════════════════
  else if (arch === 'pectinia_lettuce_coral') {
    const foldCount = Math.max(12, Math.round((12 + colonyCount * 1.1) * Math.min(1.25, mult)));
    const goldenAngle = 2.39996323;
    const uSegs = Math.max(40, Math.round(44 * Math.min(1.45, mult)));
    const pSegs = Math.max(12, Math.round(14 * Math.min(1.3, mult)));
    const baseThick = Math.max(0.018, rBase * 0.048);

    // Central cup chalice core anchored into the calcareous reef rock
    const coreH = h * 0.34;
    const coreR = Math.max(0.16, rBase * 0.56) * leafSc;
    const coreWall = buildThickLettuceFoliaWall({
      arcCenterAngle: rand() * Math.PI * 2,
      arcSpan: Math.PI * 1.65,
      baseRadius: coreR * 0.30,
      wallHeight: coreH,
      flareOut: coreR * 0.48,
      halfThickness: baseThick * 1.15,
      waveFreq: 4.5,
      waveAmp: coreR * 0.20,
      phase: seedOff,
      baseY: anchorY * 0.68,
      uSegs: Math.max(44, uSegs),
      pSegs,
      colBase: cTrunk,
      colMid: cMain,
      colTip: cTip,
      rand,
    });
    bodyGeometries.push(coreWall);

    // Nested radial & spiraling deeply-ruffled calcareous coral plates
    for (let f = 0; f < foldCount; f++) {
      const t = f / Math.max(1, foldCount - 1);
      const ringTier = f < Math.ceil(foldCount * 0.42) ? 0 : 1;
      const yaw = f * goldenAngle + (rand() - 0.5) * 0.35;
      const wScale = (0.76 + (1 - t * 0.25) * 0.42) * leafSc;
      const wallH = h * (0.34 + (1 - ringTier * 0.20) * 0.16) * (0.85 + rand() * 0.25);
      const baseR = Math.max(0.10, rBase * (ringTier === 0 ? 0.34 : 0.72)) * leafSc;
      const flareOut = Math.max(0.20, rBase * (ringTier === 0 ? 0.64 : 0.96)) * wScale;
      const arcSpan = THREE.MathUtils.lerp(Math.PI * 0.72, Math.PI * 1.12, rand());

      const wall = buildThickLettuceFoliaWall({
        arcCenterAngle: yaw,
        arcSpan,
        baseRadius: baseR,
        wallHeight: wallH,
        flareOut,
        halfThickness: baseThick * (ringTier === 0 ? 1.0 : 0.85),
        waveFreq: ringTier === 0 ? 4.2 : 5.4,
        waveAmp: flareOut * 0.28,
        phase: seedOff + f * 1.37,
        baseY: anchorY * (ringTier === 0 ? 0.66 : 0.58),
        uSegs,
        pSegs,
        colBase: cTrunk,
        colMid: cMain,
        colTip: cTip,
        rand,
      });
      bodyGeometries.push(wall);
    }
  }

  return { bodyGeometries, detailGeometries };
}
