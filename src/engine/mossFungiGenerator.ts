import * as THREE from 'three';
import { TreeParams, PolygonLOD, MossFungiArchetype } from '../types/botany';
import { ensureStandardAttributes, colorizeGeometryGradient } from './foliageGenerator';
import { computeTwistFreeFrames } from './alienFloraGenerator';
import { recomputeWeldedSmoothNormals } from './meshSmoother';

const LOD_MULT: Record<PolygonLOD, number> = {
  low: 0.55,
  medium: 0.85,
  high: 1.0,
  ultra: 1.35,
};

/**
 * Smooth 3D organic harmonic noise for sculpting natural rocks, moss pillows, and mushroom caps
 * without any rectilinear grid artifacts.
 */
function organicNoise3D(x: number, y: number, z: number, seedOff = 0): number {
  const s = seedOff * 1.73;
  const n1 =
    Math.sin(x * 1.7 + s) * Math.cos(y * 1.5 - s) * Math.sin(z * 1.6 + s * 0.5);
  const n2 =
    0.5 *
    Math.cos(x * 3.4 - z * 2.1 + s) *
    Math.sin(y * 3.1 + x * 1.8) *
    Math.cos(z * 2.9 - s);
  const n3 =
    0.25 *
    Math.sin(x * 6.3 + y * 4.7 - s) *
    Math.cos(z * 5.9 - y * 3.8);
  return n1 + n2 + n3;
}

/**
 * Evaluates the exact sculpted 3D boulder surface position for a unit sphere direction (nx, ny, nz)
 * so that moss cushions, lichens, and mushrooms sit organically right on the rock's surface.
 */
function evaluateRockSurfacePoint(
  nx: number,
  ny: number,
  nz: number,
  rx: number,
  ry: number,
  rz: number,
  roughness: number,
  seedOff: number
): THREE.Vector3 {
  let px = nx * rx;
  let py = ny * ry;
  let pz = nz * rz;

  const nLow = organicNoise3D(nx * 1.4, ny * 1.4, nz * 1.4, seedOff);
  const nMid = organicNoise3D(nx * 2.9 + 2.1, ny * 2.4, nz * 2.9 - 1.3, seedOff);
  const strata = Math.sin(ny * 7.5 + nLow * 1.8) * 0.06 * roughness;

  const disp = 1.0 + (nLow * 0.22 + nMid * 0.11 + strata) * roughness;
  px *= disp;
  pz *= disp;
  py *= 1.0 + nLow * 0.16 * roughness;

  if (py < 0) {
    py *= 0.24;
  } else {
    py = Math.pow(Math.max(0, ny), 0.78) * ry * (0.95 + nLow * 0.14 * roughness);
  }

  return new THREE.Vector3(px, py, pz);
}

/**
 * Builds a smooth, organic 3D curved stem/stalk or filament along a CatmullRomCurve3
 * with outward-facing triangles, smooth vertex normals, and closed ends.
 */
function buildCurvedStalk(
  points: THREE.Vector3[],
  rBot: number,
  rTop: number,
  tubularSegs: number,
  radialSegs: number,
  colBot: string,
  colTop: string,
  rand: () => number,
  bulgeBase = 0.25,
  pinchTip = false
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = computeTwistFreeFrames(curve, tubularSegs);
  const vCount = (tubularSegs + 1) * (radialSegs + 1);
  const positions = new Float32Array(vCount * 3);
  const uvs = new Float32Array(vCount * 2);
  const indices: number[] = [];

  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    const pt = curve.getPointAt(t);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const baseBulb = 1.0 + Math.exp(-t * 6.5) * bulgeBase;
    const tipTaper = pinchTip ? Math.cos(t * Math.PI * 0.49) : 1.0;
    const r = Math.max(
      0.0008,
      THREE.MathUtils.lerp(rBot, rTop, Math.pow(t, 0.75)) * baseBulb * tipTaper
    );

    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const theta = u * Math.PI * 2;
      const vx = pt.x + r * (Math.cos(theta) * N.x + Math.sin(theta) * B.x);
      const vy = pt.y + r * (Math.cos(theta) * N.y + Math.sin(theta) * B.y);
      const vz = pt.z + r * (Math.cos(theta) * N.z + Math.sin(theta) * B.z);

      const idx = i * (radialSegs + 1) + j;
      positions[idx * 3] = vx;
      positions[idx * 3 + 1] = vy;
      positions[idx * 3 + 2] = vz;
      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = t;
    }
  }

  for (let i = 0; i < tubularSegs; i++) {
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
  const std = ensureStandardAttributes(geo);
  colorizeGeometryGradient(std, colBot, colTop, rand, 0.04);
  return std;
}

/**
 * Generates delicate, curved hair-like bryophyte / mycelial filaments ("pelusas o filamentos")
 * instead of sharp conical spikes.
 */
function buildSoftFilamentTuft(
  origin: THREE.Vector3,
  normal: THREE.Vector3,
  spreadRadius: number,
  filamentLen: number,
  filamentCount: number,
  colBase: string,
  colTip: string,
  rand: () => number,
  archDownward = false
): THREE.BufferGeometry[] {
  const filaments: THREE.BufferGeometry[] = [];
  const up = normal.clone().normalize();
  const ref =
    Math.abs(up.y) < 0.85 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  const tangentA = new THREE.Vector3().crossVectors(up, ref).normalize();
  const tangentB = new THREE.Vector3().crossVectors(up, tangentA).normalize();

  for (let f = 0; f < filamentCount; f++) {
    const ang = (f / filamentCount) * Math.PI * 2 + (rand() - 0.5) * 0.55;
    const dist = spreadRadius * (0.15 + rand() * 0.72);
    const dirRadial = tangentA
      .clone()
      .multiplyScalar(Math.cos(ang))
      .addScaledVector(tangentB, Math.sin(ang));

    const len = filamentLen * (0.65 + rand() * 0.65);
    const p0 = origin
      .clone()
      .addScaledVector(dirRadial, dist * 0.45)
      .addScaledVector(up, -0.025);
    const p1 = p0
      .clone()
      .addScaledVector(up, len * (archDownward ? 0.32 : 0.58))
      .addScaledVector(dirRadial, len * 0.38);
    const p2 = p1
      .clone()
      .addScaledVector(up, len * (archDownward ? -0.15 : 0.35))
      .addScaledVector(dirRadial, len * 0.52);

    const rBase = Math.max(0.005, filamentLen * 0.055);
    const rTip = Math.max(0.0012, filamentLen * 0.012);

    filaments.push(
      buildCurvedStalk([p0, p1, p2], rBase, rTip, 5, 4, colBase, colTip, rand, 0.1, true)
    );
  }

  return filaments;
}

/**
 * Builds a closed, watertight Surface of Revolution from a profile curve (r, y)
 * that starts on the central axis inside the stem (r = 0.001, y = yBot),
 * sweeps outward along the underside (hymenium) to the outer cap margin,
 * and sweeps inward across the top pileus surface back to the central axis (r = 0.001, y = yTop).
 *
 * Because the profile traverses counter-clockwise around the cross-section in the (r, y) half-plane,
 * every triangle on the underside, outer margin, AND upper dome/funnel has 100% outward-facing normals
 * without ever needing a monotonic-Y clamp that would flatten funnel caps!
 */
function buildSeamlessRevolvedCap(
  profile: THREE.Vector2[],
  radialSegs: number,
  radius: number,
  height: number,
  style: 'umbrella' | 'bell' | 'funnel' | 'morel',
  colMain: string,
  colTip: string,
  rand: () => number
): THREE.BufferGeometry {
  const ringCount = profile.length;
  const vCount = ringCount * (radialSegs + 1);
  const positions = new Float32Array(vCount * 3);
  const uvs = new Float32Array(vCount * 2);
  const indices: number[] = [];

  for (let i = 0; i < ringCount; i++) {
    const v = i / Math.max(1, ringCount - 1);
    const baseR = profile[i].x;
    const baseY = profile[i].y;
    const radRatio = THREE.MathUtils.clamp(baseR / Math.max(0.001, radius), 0, 1);

    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const theta = u * Math.PI * 2;

      let rMod = baseR;
      let yMod = baseY;

      if (style === 'morel') {
        // Deep staggered honeycomb alveoli pits & raised sterile ribs (Morchella esculenta)
        if (v > 0.16 && v < 0.98 && radRatio > 0.08) {
          const hFrac = THREE.MathUtils.clamp(baseY / Math.max(0.04, height), 0, 1);
          const rowF = hFrac * 5.5;
          const rowCell = Math.floor(rowF);
          const rowWave = Math.abs(Math.sin(rowF * Math.PI));
          const colWave = Math.abs(Math.sin(theta * 5.0 + rowCell * 1.35 + Math.sin(hFrac * 9.0) * 0.35));
          const ridgeMask = Math.pow(Math.max(rowWave, colWave), 0.72);
          const pitDepth = (1.0 - ridgeMask) * Math.min(1.0, (v - 0.16) * 4.5) * (1.0 - Math.pow(v, 5));
          rMod = baseR * (1.0 + 0.06 * ridgeMask * radRatio - 0.24 * pitDepth * radRatio);
          yMod = baseY + (ridgeMask - 0.5) * height * 0.015;
        }
      } else if (style === 'funnel') {
        // Chanterelle undulating wavy golden trumpet margin
        const lobeWave =
          (Math.sin(theta * 5) * 0.08 + Math.cos(theta * 3) * 0.05) *
          Math.pow(radRatio, 1.35);
        rMod = baseR * (1 + lobeWave * 0.85);
        yMod = baseY + lobeWave * height * 0.28;
      } else {
        // Gentle organic margin undulation on umbrella & bell caps
        const wave =
          (Math.sin(theta * 5 + baseY * 2.5) * 0.045 + Math.cos(theta * 3) * 0.03) *
          Math.pow(radRatio, 1.4);
        rMod = baseR * (1 + wave);
        yMod = baseY + wave * height * 0.16;
      }

      const vx = rMod * Math.cos(theta);
      const vz = rMod * Math.sin(theta);
      const idx = i * (radialSegs + 1) + j;
      positions[idx * 3] = vx;
      positions[idx * 3 + 1] = yMod;
      positions[idx * 3 + 2] = vz;
      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = v;
    }
  }

  // Counter-clockwise outward triangle winding for profile going (0, yBot) -> (R, yRim) -> (0, yTop)
  for (let i = 0; i < ringCount - 1; i++) {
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
  const std = ensureStandardAttributes(geo);
  if (style === 'morel') {
    const posAttr = std.attributes.position;
    const cols = new Float32Array(posAttr.count * 3);
    const cPitDark = new THREE.Color(colMain).multiplyScalar(0.24);
    const cRidge = new THREE.Color(colTip);
    const tmp = new THREE.Color();
    for (let k = 0; k < posAttr.count; k++) {
      const i = Math.floor(k / (radialSegs + 1));
      const j = k % (radialSegs + 1);
      const v = i / Math.max(1, ringCount - 1);
      const u = j / radialSegs;
      const theta = u * Math.PI * 2;
      const hFrac = THREE.MathUtils.clamp(posAttr.getY(k) / Math.max(0.04, height), 0, 1);
      const rowF = hFrac * 5.5;
      const rowCell = Math.floor(rowF);
      const rowWave = Math.abs(Math.sin(rowF * Math.PI));
      const colWave = Math.abs(Math.sin(theta * 5.0 + rowCell * 1.35 + Math.sin(hFrac * 9.0) * 0.35));
      const ridgeMask = v < 0.16 ? 0.55 : Math.pow(Math.max(rowWave, colWave), 0.72);
      tmp.copy(cPitDark).lerp(cRidge, THREE.MathUtils.clamp(ridgeMask * 1.08, 0, 1));
      const jitter = (rand() - 0.5) * 0.04;
      cols[k * 3] = THREE.MathUtils.clamp(tmp.r + jitter, 0, 1);
      cols[k * 3 + 1] = THREE.MathUtils.clamp(tmp.g + jitter, 0, 1);
      cols[k * 3 + 2] = THREE.MathUtils.clamp(tmp.b + jitter * 0.7, 0, 1);
    }
    std.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  } else {
    colorizeGeometryGradient(std, colMain, colTip, rand, 0.05);
  }
  return std;
}

/**
 * Builds an anatomical, 100% unified 3D Mushroom Cap (Umbrella, Bell, Chanterelle Funnel, or Morel)
 * where the cap underside, radial/decurrent gill folds, and stem collar fuse with ZERO separation!
 */
function buildOrganicMushroomCap(
  radius: number,
  height: number,
  stemTopRadius: number,
  style: 'umbrella' | 'bell' | 'funnel' | 'morel',
  densityMult: number,
  colMain: string,
  colTip: string,
  colGill: string,
  rand: () => number
): THREE.BufferGeometry[] {
  const geos: THREE.BufferGeometry[] = [];
  const latheSegs = Math.max(10, Math.round(24 * densityMult));
  const collarR = Math.max(0.01, stemTopRadius * 0.88);

  const profile: THREE.Vector2[] = [];

  if (style === 'funnel') {
    // Chanterelle (Cantharellus cibarius):
    // Infundibuliform trumpet cap that flows seamlessly up from the stipe collar (y = -height * 0.35),
    // flares wide to a rolled wavy margin (r = radius, y = height * 0.68),
    // and dips smoothly into a concave central funnel cup at (r = 0.001, y = height * 0.24).
    profile.push(
      new THREE.Vector2(0.001, -height * 0.38),
      new THREE.Vector2(collarR * 0.92, -height * 0.34),
      new THREE.Vector2(collarR * 1.18, -height * 0.14),
      new THREE.Vector2(radius * 0.46, height * 0.14),
      new THREE.Vector2(radius * 0.78, height * 0.42),
      new THREE.Vector2(radius * 0.98, height * 0.62),
      new THREE.Vector2(radius * 1.02, height * 0.72), // outer rolled margin
      new THREE.Vector2(radius * 0.92, height * 0.78), // top rim crest
      new THREE.Vector2(radius * 0.65, height * 0.58), // dipping into funnel cup
      new THREE.Vector2(radius * 0.34, height * 0.36),
      new THREE.Vector2(0.001, height * 0.24)         // concave center floor
    );
  } else if (style === 'bell') {
    // Mycena / Enoki campanulate bell cap:
    // Sealed underside attached inside the stem at y = -height * 0.08, domed apex at y = height
    profile.push(
      new THREE.Vector2(0.001, -height * 0.10),
      new THREE.Vector2(collarR, -height * 0.08),
      new THREE.Vector2(radius * 0.55, -height * 0.04),
      new THREE.Vector2(radius * 0.96, 0.0),
      new THREE.Vector2(radius * 1.0, height * 0.12),
      new THREE.Vector2(radius * 0.86, height * 0.45),
      new THREE.Vector2(radius * 0.54, height * 0.78),
      new THREE.Vector2(radius * 0.22, height * 0.95),
      new THREE.Vector2(0.001, height * 1.0)
    );
  } else if (style === 'morel') {
    // Dense-ringed elongated ovoid honeycomb Morel (Morchella esculenta) profile
    profile.push(
      new THREE.Vector2(0.001, -height * 0.12),
      new THREE.Vector2(collarR * 1.02, -height * 0.08),
      new THREE.Vector2(radius * 0.62, 0.0),
      new THREE.Vector2(radius * 0.86, height * 0.09),
      new THREE.Vector2(radius * 0.98, height * 0.19),
      new THREE.Vector2(radius * 1.0, height * 0.29),
      new THREE.Vector2(radius * 0.96, height * 0.39),
      new THREE.Vector2(radius * 0.90, height * 0.49),
      new THREE.Vector2(radius * 0.82, height * 0.59),
      new THREE.Vector2(radius * 0.72, height * 0.69),
      new THREE.Vector2(radius * 0.60, height * 0.79),
      new THREE.Vector2(radius * 0.45, height * 0.88),
      new THREE.Vector2(radius * 0.28, height * 0.95),
      new THREE.Vector2(0.001, height * 1.0)
    );
  } else {
    // Classic Amanita / Boletus umbrella dome cap:
    // Closed hymenium underside attached to stem collar at y = -height * 0.10, rounded margin, convex dome
    profile.push(
      new THREE.Vector2(0.001, -height * 0.12),
      new THREE.Vector2(collarR, -height * 0.10),
      new THREE.Vector2(radius * 0.52, -height * 0.06),
      new THREE.Vector2(radius * 0.94, -height * 0.02),
      new THREE.Vector2(radius * 1.0, height * 0.08),
      new THREE.Vector2(radius * 0.88, height * 0.36),
      new THREE.Vector2(radius * 0.62, height * 0.68),
      new THREE.Vector2(radius * 0.30, height * 0.90),
      new THREE.Vector2(0.001, height * 1.0)
    );
  }

  const capGeo = buildSeamlessRevolvedCap(
    profile,
    latheSegs,
    radius,
    height,
    style,
    colMain,
    colTip,
    rand
  );
  geos.push(capGeo);

  // Add anatomical radial gills / decurrent folds fused directly between the stem core and cap underside
  if (style !== 'morel') {
    const gillCount = Math.max(10, Math.round(18 * densityMult));
    const gillThick = Math.max(0.006, radius * 0.026);

    for (let g = 0; g < gillCount; g++) {
      const gAng = (g / gillCount) * Math.PI * 2;

      if (style === 'funnel') {
        // Decurrent Chanterelle folds curving continuously from the upper stipe up to the flared trumpet rim
        const fPts = [
          new THREE.Vector3(collarR * 0.72, -height * 0.34, 0),
          new THREE.Vector3(radius * 0.44, height * 0.08, 0),
          new THREE.Vector3(radius * 0.92, height * 0.58, 0),
        ];
        const foldTube = buildCurvedStalk(
          fPts,
          gillThick * 1.15,
          gillThick * 0.85,
          5,
          4,
          colGill,
          colMain,
          rand,
          0.0,
          true
        );
        foldTube.rotateY(gAng);
        geos.push(foldTube);
      } else {
        // Radial gill fin embedded inside both the stem core (r = collarR * 0.55) and cap underside
        const innerR = collarR * 0.55;
        const outerR = radius * 0.92;
        const gillLen = Math.max(0.01, outerR - innerR);
        const gillH = height * 0.22;
        const gillBlade = new THREE.BoxGeometry(gillLen, gillH, gillThick, 2, 1, 1);
        // Taper outer edge so it tucks cleanly inside the curved cap margin
        const gPos = gillBlade.attributes.position;
        for (let vi = 0; vi < gPos.count; vi++) {
          const lx = gPos.getX(vi);
          const ly = gPos.getY(vi);
          const tR = THREE.MathUtils.clamp((lx + gillLen * 0.5) / Math.max(1e-5, gillLen), 0, 1); // 0 at stem, 1 at rim
          if (ly < 0) {
            // Curve bottom edge of gill gently upward toward the outer rim
            gPos.setY(vi, ly * (1.0 - Math.pow(tR, 1.8) * 0.65));
          } else {
            // Embed top edge inside the solid cap dome
            gPos.setY(vi, ly + height * 0.06 * (1.0 - tR * 0.5));
          }
        }
        gillBlade.computeVertexNormals();
        gillBlade.translate(innerR + gillLen * 0.5, -height * 0.04, 0);
        gillBlade.rotateY(gAng);
        const gStd = ensureStandardAttributes(gillBlade);
        colorizeGeometryGradient(gStd, colGill, colTip, rand, 0.03);
        geos.push(gStd);
      }
    }
  }

  return geos;
}

export function generateMossFungiGeometry(
  p: TreeParams,
  lod: PolygonLOD,
  meshDensity: number,
  rand: () => number
): {
  bodyGeometries: THREE.BufferGeometry[];
  detailGeometries: THREE.BufferGeometry[];
} {
  const bodyGeometries: THREE.BufferGeometry[] = [];
  const detailGeometries: THREE.BufferGeometry[] = [];

  const archetype: MossFungiArchetype =
    p.mossFungiArchetype || 'velvet_moss_sporophytes';
  const densityMult = THREE.MathUtils.clamp(
    LOD_MULT[lod] * (meshDensity || 1.0),
    0.2,
    2.4
  );
  const seedOff = (p.seed % 997) * 0.13;

  const rockScale = p.rockScale ?? 1.0;
  const rockRough = p.rockRoughness ?? 0.65;
  const mossCov = p.mossCoverage ?? 0.78;

  const rx = 2.25 * rockScale;
  const ry = 1.35 * rockScale;
  const rz = 1.95 * rockScale;

  const colRock = p.colorTrunk || '#3f4752';
  const colMossMain = p.colorLeafMain || '#15803d';
  const colMossTip = p.colorLeafTip || '#84cc16';
  const colFungi = p.colorFlower || '#ef4444';
  const colAccent = p.colorAccent || '#fef08a';

  const pickMushroomColors = (mIdx: number, totalCount: number) => {
    const variation = THREE.MathUtils.clamp(p.multiColorVariation ?? 0.35, 0, 1);
    if (p.multiColorEnabled) {
      const palette =
        Array.isArray(p.multiColorPalette) && p.multiColorPalette.length >= 2
          ? p.multiColorPalette.filter((h) => /^#[0-9a-f]{6}$/i.test(h))
          : [colFungi, colAccent, colMossTip, colMossMain];
      const safePal = palette.length >= 2 ? palette : ['#22d3ee', '#f59e0b', '#ec4899', '#a855f7'];
      const baseC = new THREE.Color(safePal[mIdx % safePal.length]);
      const peerC = new THREE.Color(safePal[(mIdx + 1) % safePal.length]);
      baseC.offsetHSL((rand() - 0.5) * 0.14 * variation, 0.04 * (rand() - 0.5), (rand() - 0.5) * 0.1 * variation);
      const rimC = baseC.clone().offsetHSL(0.06, 0.04, 0.14).lerp(peerC, 0.32);
      const gillC = rimC.clone().lerp(new THREE.Color('#ffffff'), 0.25);
      return {
        cap: '#' + baseC.getHexString(),
        rim: '#' + rimC.getHexString(),
        gills: '#' + gillC.getHexString(),
      };
    }
    if (variation > 0.05 && totalCount > 1) {
      const dh = (rand() - 0.5) * 0.09 * variation;
      const dl = (rand() - 0.5) * 0.06 * variation;
      const cCap = new THREE.Color(colFungi).offsetHSL(dh, 0, dl);
      const cRim = new THREE.Color(colAccent).offsetHSL(dh * 0.8, 0, dl);
      return {
        cap: '#' + cCap.getHexString(),
        rim: '#' + cRim.getHexString(),
        gills: archetype === 'chanterelle_golden_moss' ? '#' + cRim.getHexString() : '#fef3c7',
      };
    }
    return {
      cap: colFungi,
      rim: colAccent,
      gills: archetype === 'chanterelle_golden_moss' ? colAccent : '#fef3c7',
    };
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // 1. SCULPTED 3D FOREST BOULDER / ROCK OUTCROP + COMPANION STONES
  // ═══════════════════════════════════════════════════════════════════════════
  const rockSubdiv =
    densityMult < 0.38
      ? 1
      : densityMult < 0.7
      ? 2
      : densityMult < 1.15
      ? 3
      : densityMult < 1.6
      ? 4
      : 5;

  const boulderGeo = new THREE.IcosahedronGeometry(1.0, rockSubdiv);
  const bPos = boulderGeo.attributes.position;
  for (let i = 0; i < bPos.count; i++) {
    const dir = new THREE.Vector3(
      bPos.getX(i),
      bPos.getY(i),
      bPos.getZ(i)
    ).normalize();
    const surf = evaluateRockSurfacePoint(
      dir.x,
      dir.y,
      dir.z,
      rx,
      ry,
      rz,
      rockRough,
      seedOff
    );
    bPos.setXYZ(i, surf.x, surf.y, surf.z);
  }
  boulderGeo.computeVertexNormals();
  const boulderStd = ensureStandardAttributes(boulderGeo);

  const cRockDark = new THREE.Color(colRock).multiplyScalar(0.58);
  const cRockLight = new THREE.Color(colRock).lerp(
    new THREE.Color(colMossMain),
    0.18
  );
  colorizeGeometryGradient(boulderStd, cRockDark, cRockLight, rand, 0.05);
  bodyGeometries.push(boulderStd);

  // 3 smaller companion stones seated firmly into the ground around the main rock
  for (let s = 0; s < 3; s++) {
    const sAng = (s / 3) * Math.PI * 2 + 0.5 + rand() * 0.5;
    const sDist = rx * (0.76 + rand() * 0.22);
    const sR = rx * (0.22 + rand() * 0.14);
    const pebbleSub = Math.max(1, rockSubdiv - 1);
    const pebble = new THREE.IcosahedronGeometry(sR, pebbleSub);
    const pPos = pebble.attributes.position;
    for (let i = 0; i < pPos.count; i++) {
      const vx = pPos.getX(i);
      const vy = pPos.getY(i);
      const vz = pPos.getZ(i);
      const n = 1.0 + organicNoise3D(vx * 2, vy * 2, vz * 2, seedOff + s) * 0.22;
      pPos.setXYZ(i, vx * n * 1.2, Math.max(-0.06, vy * n * 0.6 + sR * 0.18), vz * n);
    }
    pebble.computeVertexNormals();
    pebble.translate(Math.cos(sAng) * sDist, 0, Math.sin(sAng) * sDist);
    const pebStd = ensureStandardAttributes(pebble);
    colorizeGeometryGradient(pebStd, cRockDark, cRockLight, rand, 0.05);
    bodyGeometries.push(pebStd);
  }

  // Helper to get a point and outward normal on the upper surface of the boulder
  const sampleRockTopPoint = (
    uAngle: number,
    radialFrac: number
  ): {
    pos: THREE.Vector3;
    normal: THREE.Vector3;
  } => {
    const clampedRad = THREE.MathUtils.clamp(radialFrac, 0.02, 0.88);
    const horizR = Math.sin(clampedRad * Math.PI * 0.46);
    const ny = Math.cos(clampedRad * Math.PI * 0.46);
    const nx = Math.cos(uAngle) * horizR;
    const nz = Math.sin(uAngle) * horizR;
    const pos = evaluateRockSurfacePoint(
      nx,
      ny,
      nz,
      rx,
      ry,
      rz,
      rockRough,
      seedOff
    );
    const normal = new THREE.Vector3(nx * 0.45, Math.max(0.35, ny), nz * 0.45).normalize();
    return { pos, normal };
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // 2. ORGANIC MOSS CUSHIONS & SOFT BRYOPHYTE FILAMENTS ("PELUSAS Y FILAMENTOS")
  //    (Replaces spiky cones with soft velvety pillows and fine curved filaments!)
  // ═══════════════════════════════════════════════════════════════════════════
  if (mossCov > 0.05) {
    const cushionCount = Math.max(
      6,
      Math.round((18 + p.leafDensity * 4) * mossCov * Math.min(1.6, densityMult))
    );
    const golden = 2.39996323;
    const cushionSubdiv = densityMult < 0.45 ? 1 : densityMult < 1.1 ? 2 : 3;

    for (let c = 0; c < cushionCount; c++) {
      const t = c / cushionCount;
      const uAng = c * golden + (rand() - 0.5) * 0.25;
      const radFrac = Math.sqrt(t) * (0.68 + mossCov * 0.22);
      const { pos, normal } = sampleRockTopPoint(uAng, radFrac);

      const pillowR =
        rx *
        (0.16 + (1 - t * 0.45) * 0.18) *
        (0.75 + p.leafScale * 0.35) *
        (0.85 + rand() * 0.3);
      const pillowH =
        pillowR *
        (archetype === 'sphagnum_bog_pillow' ? 0.36 : 0.42) *
        (0.8 + mossCov * 0.4);

      const pillow = new THREE.IcosahedronGeometry(1.0, cushionSubdiv);
      const pPos = pillow.attributes.position;
      for (let i = 0; i < pPos.count; i++) {
        const vx = pPos.getX(i);
        const vy = pPos.getY(i);
        const vz = pPos.getZ(i);
        // Soft botryoidal moss cushion without sharp protrusions
        const tuftBump =
          1.0 +
          0.14 * Math.sin(vx * 4.8 + c) * Math.cos(vz * 4.8 - c) +
          0.06 * Math.sin(vy * 7.5);
        // Deeply skirted bottom so cushion hugs curved boulder surfaces with zero gap
        const sy = vy < 0 ? vy * pillowH * 0.85 : vy * pillowH * tuftBump;
        pPos.setXYZ(i, vx * pillowR * tuftBump, sy, vz * pillowR * tuftBump);
      }
      pillow.computeVertexNormals();

      const qRot = new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        normal
      );
      const m = new THREE.Matrix4().makeRotationFromQuaternion(qRot);
      // Sink cushion slightly INTO the rock (-0.08 * pillowH) so edges never float
      m.setPosition(
        pos.x - normal.x * pillowH * 0.08,
        pos.y - normal.y * pillowH * 0.08,
        pos.z - normal.z * pillowH * 0.08
      );
      pillow.applyMatrix4(m);

      const pStd = recomputeWeldedSmoothNormals(ensureStandardAttributes(pillow));
      colorizeGeometryGradient(pStd, colMossMain, colMossTip, rand, 0.07);
      detailGeometries.push(pStd);

      // Add delicate, curved hair-like bryophyte / mycelial filaments ("pelusas o filamentos")
      // emerging softly from the moss cushion instead of sharp cones!
      const cushionTop = pos.clone().addScaledVector(normal, pillowH * 0.65);
      const filCount = Math.max(2, Math.round(4 * Math.min(1.4, densityMult)));
      const filLen = pillowH * (0.55 + rand() * 0.45);
      const filaments = buildSoftFilamentTuft(
        cushionTop,
        normal,
        pillowR * 0.72,
        filLen,
        filCount,
        colMossMain,
        colMossTip,
        rand,
        false
      );
      filaments.forEach((fg) => detailGeometries.push(fg));
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 3. ARCHETYPE-SPECIFIC MOSS SPOROPHYTES, MUSHROOMS, LICHENS & FUNGI ON ROCK
  //    (100% unified parts with zero separation and soft basal filaments)
  // ═══════════════════════════════════════════════════════════════════════════
  const colonyCount = Math.max(3, Math.round((p.branchCount || 5) * 2 + p.leafDensity));
  const golden = 2.39996323;
  const scaleMult = p.leafScale || 1.2;

  if (archetype === 'velvet_moss_sporophytes') {
    // Slender curved sporophyte stalks (setas) rising from the moss cushions with nodding spore capsules
    const stalkCount = Math.max(
      10,
      Math.round(
        (archetype === 'velvet_moss_sporophytes' ? 32 : 20) *
          Math.min(1.5, densityMult)
      )
    );
    const stalkSegs = Math.max(6, Math.round(9 * densityMult));

    for (let s = 0; s < stalkCount; s++) {
      const uAng = s * golden + (rand() - 0.5) * 0.35;
      const radFrac = Math.sqrt((s + 0.5) / stalkCount) * 0.68;
      const { pos, normal } = sampleRockTopPoint(uAng, radFrac);

      const setaH = (0.45 + rand() * 0.55) * scaleMult * 0.75;
      const leanX = Math.cos(uAng) * setaH * 0.26 + (rand() - 0.5) * 0.14;
      const leanZ = Math.sin(uAng) * setaH * 0.26 + (rand() - 0.5) * 0.14;

      // Rooted inside the rock/moss (-0.06m) so the stalk never floats
      const pts = [
        new THREE.Vector3(pos.x, pos.y - 0.06, pos.z),
        new THREE.Vector3(pos.x + leanX * 0.45, pos.y + setaH * 0.62, pos.z + leanZ * 0.45),
        new THREE.Vector3(pos.x + leanX * 0.92, pos.y + setaH, pos.z + leanZ * 0.92),
        new THREE.Vector3(
          pos.x + leanX * 1.12,
          pos.y + setaH * 0.92,
          pos.z + leanZ * 1.12
        ),
      ];

      const setaCurve = new THREE.CatmullRomCurve3(pts);
      const setaTube = buildCurvedStalk(
        pts,
        0.016 * scaleMult,
        0.01 * scaleMult,
        stalkSegs,
        5,
        colMossMain,
        colFungi,
        rand,
        0.15
      );
      bodyGeometries.push(setaTube);

      // Attach nodding Spore Capsule directly along the terminal tangent of the seta curve
      const tipPos = setaCurve.getPointAt(1.0);
      const tipTan = setaCurve.getTangentAt(1.0).normalize();
      const capR = 0.042 * scaleMult;
      const capLen = capR * 1.65;
      const capGeo = new THREE.CapsuleGeometry(
        capR,
        capLen,
        4,
        Math.max(5, Math.round(8 * densityMult))
      );
      // Shift capsule so its base socket sits at local (0, 0, 0) overlapping the stalk tip
      capGeo.translate(0, capLen * 0.35, 0);
      const qCap = new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        tipTan
      );
      const capMat = new THREE.Matrix4().makeRotationFromQuaternion(qCap);
      capMat.setPosition(tipPos);
      capGeo.applyMatrix4(capMat);

      const capStd = ensureStandardAttributes(capGeo);
      colorizeGeometryGradient(capStd, colFungi, colAccent, rand, 0.05);
      detailGeometries.push(capStd);

      // Delicate basal filaments around the foot of the sporophyte
      const baseFils = buildSoftFilamentTuft(
        pos,
        normal,
        0.08 * scaleMult,
        0.14 * scaleMult,
        3,
        colMossMain,
        colMossTip,
        rand
      );
      baseFils.forEach((bf) => detailGeometries.push(bf));
    }
  } else if (archetype === 'sphagnum_bog_pillow') {
    // Sphagnum magellanicum: dense emerald bog-moss cushions mottled with ruby-crimson
    // flat-topped 5-lobed pompom capitula heads crowning the cushion surface + fine bog sporophytes
    const capCount = Math.max(36, Math.round(64 * Math.min(1.4, densityMult)));
    for (let c = 0; c < capCount; c++) {
      const uAng = c * golden + (rand() - 0.5) * 0.25;
      const radFrac = Math.sqrt((c + 0.3) / capCount) * 0.78;
      const { pos, normal } = sampleRockTopPoint(uAng, radFrac);
      const cushionLift = (0.34 - radFrac * 0.08) * scaleMult;
      const capPos = pos.clone().addScaledVector(normal, cushionLift);

      // Variegated mosaic: ruby/crimson patches intermingled with bright emerald moss heads
      const isRuby = rand() < 0.58;
      const baseC = isRuby ? colFungi : colMossMain;
      const tipC = isRuby ? colAccent : '#65a30d';
      const headR = (0.095 + rand() * 0.045) * scaleMult;

      // Central flat-topped rounded capitulum dome
      const centerDome = new THREE.IcosahedronGeometry(headR, 1);
      centerDome.scale(1.18, 0.58, 1.18);
      centerDome.translate(capPos.x, capPos.y, capPos.z);
      const cdStd = ensureStandardAttributes(centerDome);
      colorizeGeometryGradient(cdStd, baseC, tipC, rand, 0.05);
      detailGeometries.push(cdStd);

      // 5 blunt spreading lateral branches radiating from the capitulum star
      const phase = rand() * Math.PI * 2;
      for (let k = 0; k < 5; k++) {
        const armAng = phase + (k / 5) * Math.PI * 2 + (rand() - 0.5) * 0.16;
        const armR = headR * 1.15;
        const armKnob = new THREE.IcosahedronGeometry(headR * 0.62, 1);
        armKnob.scale(1.35, 0.65, 0.85);
        armKnob.rotateY(-armAng);
        armKnob.translate(
          capPos.x + Math.cos(armAng) * armR * 0.75,
          capPos.y - headR * 0.15,
          capPos.z + Math.sin(armAng) * armR * 0.75
        );
        const akStd = ensureStandardAttributes(armKnob);
        colorizeGeometryGradient(akStd, baseC, tipC, rand, 0.04);
        detailGeometries.push(akStd);
      }
    }

    // Subtle slender bog sporophytes rising above select capitula
    const setaCount = Math.max(6, Math.round(10 * Math.min(1.4, densityMult)));
    for (let s = 0; s < setaCount; s++) {
      const uAng = s * golden + 0.5;
      const radFrac = Math.sqrt((s + 0.4) / setaCount) * 0.62;
      const { pos, normal } = sampleRockTopPoint(uAng, radFrac);
      const basePos = pos.clone().addScaledVector(normal, 0.30 * scaleMult);
      const setaH = (0.36 + rand() * 0.24) * scaleMult;
      const tipPos = new THREE.Vector3(
        basePos.x + normal.x * 0.08,
        basePos.y + setaH,
        basePos.z + normal.z * 0.08
      );
      const seta = buildCurvedStalk(
        [
          new THREE.Vector3(basePos.x, basePos.y - 0.04, basePos.z),
          new THREE.Vector3(basePos.x + normal.x * 0.05, basePos.y + setaH * 0.55, basePos.z + normal.z * 0.05),
          tipPos,
        ],
        0.011 * scaleMult,
        0.007 * scaleMult,
        4,
        5,
        colFungi,
        '#d97706',
        rand,
        0.0
      );
      detailGeometries.push(seta);
      const capGeo = new THREE.IcosahedronGeometry(0.028 * scaleMult, 1);
      capGeo.translate(tipPos.x, tipPos.y, tipPos.z);
      const capStd = ensureStandardAttributes(capGeo);
      colorizeGeometryGradient(capStd, '#d97706', '#fde047', rand, 0.03);
      detailGeometries.push(capStd);
    }
  } else if (archetype === 'star_moss_polytrichum') {
    // Polytrichum commune: upright stiff gametophyte stems with multi-whorl radiating star-rosettes of
    // rigid lanceolate needles clearly crowning the moss cushions, plus reddish-amber setae & 4-angled capsules
    const starCount = Math.max(24, Math.round(42 * Math.min(1.4, densityMult)));
    const leafColBase = colMossMain;
    const leafColTip = '#65a30d';

    for (let s = 0; s < starCount; s++) {
      const uAng = s * golden + (rand() - 0.5) * 0.28;
      const radFrac = Math.sqrt((s + 0.35) / starCount) * 0.78;
      const { pos, normal } = sampleRockTopPoint(uAng, radFrac);
      const cushionSurface = pos.clone().addScaledVector(normal, 0.14 * scaleMult);

      const isHero = s % 3 === 0;
      const stemH = (isHero ? 0.38 + rand() * 0.16 : 0.24 + rand() * 0.14) * scaleMult;
      const leanX = Math.cos(uAng) * stemH * 0.16 + (rand() - 0.5) * 0.06;
      const leanZ = Math.sin(uAng) * stemH * 0.16 + (rand() - 0.5) * 0.06;

      const axisBase = new THREE.Vector3(cushionSurface.x, cushionSurface.y - 0.06, cushionSurface.z);
      const axisMid = new THREE.Vector3(cushionSurface.x + leanX * 0.5, cushionSurface.y + stemH * 0.54, cushionSurface.z + leanZ * 0.5);
      const axisTop = new THREE.Vector3(cushionSurface.x + leanX, cushionSurface.y + stemH, cushionSurface.z + leanZ);

      const gametophyteStem = buildCurvedStalk(
        [axisBase, axisMid, axisTop],
        0.024 * scaleMult,
        0.016 * scaleMult,
        4,
        5,
        '#3f2e1d',
        leafColBase,
        rand,
        0.1
      );
      detailGeometries.push(gametophyteStem);

      // Three stacked whorls of stiff radiating star needles above the moss cushions
      const whorlTiers = [
        { center: axisMid, count: 5, radius: 0.19 * scaleMult, lift: 0.045 * scaleMult },
        { center: axisMid.clone().lerp(axisTop, 0.58), count: 6, radius: 0.23 * scaleMult, lift: 0.04 * scaleMult },
        { center: axisTop, count: 7, radius: 0.26 * scaleMult, lift: 0.03 * scaleMult },
      ];
      for (let tIdx = 0; tIdx < whorlTiers.length; tIdx++) {
        const tier = whorlTiers[tIdx];
        const phase = rand() * Math.PI * 2;
        for (let k = 0; k < tier.count; k++) {
          const nAng = phase + (k / tier.count) * Math.PI * 2 + (rand() - 0.5) * 0.15;
          const nLen = tier.radius * (0.85 + rand() * 0.3);
          const dx = Math.cos(nAng);
          const dz = Math.sin(nAng);
          const nPts = [
            new THREE.Vector3(tier.center.x, tier.center.y - 0.008 * scaleMult, tier.center.z),
            new THREE.Vector3(
              tier.center.x + dx * nLen * 0.55,
              tier.center.y + tier.lift,
              tier.center.z + dz * nLen * 0.55
            ),
            new THREE.Vector3(
              tier.center.x + dx * nLen,
              tier.center.y + tier.lift * 0.35,
              tier.center.z + dz * nLen
            ),
          ];
          const needle = buildCurvedStalk(
            nPts,
            0.023 * scaleMult,
            0.0025 * scaleMult,
            3,
            4,
            leafColBase,
            leafColTip,
            rand,
            0.0,
            true
          );
          detailGeometries.push(needle);
        }
      }

      // Sporophyte seta rising from ~half the star rosettes with 4-angled golden haircap capsule
      if (isHero) {
        const setaH = (0.42 + rand() * 0.28) * scaleMult;
        const tipPos = new THREE.Vector3(
          axisTop.x + leanX * 0.4,
          axisTop.y + setaH,
          axisTop.z + leanZ * 0.4
        );
        const seta = buildCurvedStalk(
          [
            new THREE.Vector3(axisTop.x, axisTop.y - 0.02 * scaleMult, axisTop.z),
            new THREE.Vector3(
              (axisTop.x + tipPos.x) * 0.5,
              axisTop.y + setaH * 0.58,
              (axisTop.z + tipPos.z) * 0.5
            ),
            tipPos,
          ],
          0.011 * scaleMult,
          0.007 * scaleMult,
          5,
          5,
          '#92400e',
          '#d97706',
          rand,
          0.0
        );
        detailGeometries.push(seta);

        // 4-angled Haircap Moss capsule with pointed golden calyptra
        const capLen = (0.095 + rand() * 0.03) * scaleMult;
        const capGeo = new THREE.ConeGeometry(0.032 * scaleMult, capLen, 4);
        capGeo.rotateZ(Math.PI * 0.62);
        capGeo.rotateY(uAng);
        capGeo.translate(tipPos.x, tipPos.y, tipPos.z);
        const capStd = ensureStandardAttributes(capGeo);
        colorizeGeometryGradient(capStd, colFungi, colAccent, rand, 0.04);
        detailGeometries.push(capStd);
      }

      // Keep subtle basal moss cushion anchor filaments
      const baseFils = buildSoftFilamentTuft(
        pos,
        normal,
        0.07 * scaleMult,
        0.10 * scaleMult,
        2,
        leafColBase,
        leafColTip,
        rand
      );
      baseFils.forEach((bf) => detailGeometries.push(bf));
    }
  } else if (
    archetype === 'amanita_muscaria_moss' ||
    archetype === 'biolum_mycena_colony' ||
    archetype === 'chanterelle_golden_moss' ||
    archetype === 'morel_sponge_moss'
  ) {
    // Forest Mushroom Colony growing seamlessly out of the mossy rock
    const mushCount = Math.max(4, Math.min(18, colonyCount));
    const stalkSegs = Math.max(7, Math.round(12 * densityMult));
    const stalkRadSegs = Math.max(7, Math.round(11 * densityMult));

    for (let m = 0; m < mushCount; m++) {
      const isHero = m < 2;
      const uAng = m * golden + (rand() - 0.5) * 0.35;
      const radFrac = m === 0 ? 0.12 : Math.sqrt(m / mushCount) * 0.65;
      const { pos, normal } = sampleRockTopPoint(uAng, radFrac);

      const sizeFactor = (isHero ? 1.15 : 0.48 + rand() * 0.58) * scaleMult * 0.72;
      const stemH = (0.75 + rand() * 0.52) * sizeFactor;
      const stemR =
        (archetype === 'biolum_mycena_colony' ? 0.058 : 0.135) * sizeFactor;
      const stemTopR = stemR * (archetype === 'chanterelle_golden_moss' ? 0.92 : 0.78);

      const curveOutX = Math.cos(uAng) * stemH * 0.22;
      const curveOutZ = Math.sin(uAng) * stemH * 0.22;

      // Start stem at pos.y - 0.08 (deeply rooted in rock/moss) so the base never floats!
      const sPts = [
        new THREE.Vector3(pos.x, pos.y - 0.08, pos.z),
        new THREE.Vector3(
          pos.x + curveOutX * 0.58,
          pos.y + stemH * 0.5,
          pos.z + curveOutZ * 0.58
        ),
        new THREE.Vector3(
          pos.x + curveOutX * 0.48,
          pos.y + stemH,
          pos.z + curveOutZ * 0.48
        ),
      ];

      const mCols = pickMushroomColors(m, mushCount);

      const stipeCurve = new THREE.CatmullRomCurve3(sPts);
      const stipeCol = p.multiColorEnabled
        ? mCols.rim
        : archetype === 'biolum_mycena_colony'
        ? colMossTip
        : archetype === 'chanterelle_golden_moss'
        ? mCols.cap
        : '#f5f5f4';
      const stipeBotCol =
        archetype === 'chanterelle_golden_moss' ? mCols.rim : '#d6d3d1';

      const stipe = buildCurvedStalk(
        sPts,
        stemR * 1.28,
        stemTopR,
        stalkSegs,
        stalkRadSegs,
        archetype === 'morel_sponge_moss' ? '#dfd3be' : stipeBotCol,
        archetype === 'morel_sponge_moss' ? '#f5ebd6' : stipeCol,
        rand,
        0.38
      );
      if (archetype === 'morel_sponge_moss' || archetype === 'chanterelle_golden_moss') {
        detailGeometries.push(stipe);
      } else {
        bodyGeometries.push(stipe);
      }

      // Soft basal mycelial fuzz / filaments ("pelusas o filamentos") around the base of each mushroom stem
      const myceliaCount = Math.max(4, Math.round(7 * Math.min(1.4, densityMult)));
      const mycelia = buildSoftFilamentTuft(
        pos,
        normal,
        stemR * 1.5,
        stemR * 2.1,
        myceliaCount,
        stipeCol,
        colAccent,
        rand,
        false
      );
      mycelia.forEach((mf) => detailGeometries.push(mf));

      // Align cap with the exact top point & tangent of the stipe so stem, gills, and cap are 100% fused
      const apex = stipeCurve.getPointAt(1.0);
      const topTangent = stipeCurve
        .getTangentAt(1.0)
        .lerp(new THREE.Vector3(0, 1, 0), 0.55)
        .normalize();

      const capStyle =
        archetype === 'chanterelle_golden_moss'
          ? 'funnel'
          : archetype === 'biolum_mycena_colony'
          ? 'bell'
          : archetype === 'morel_sponge_moss'
          ? 'morel'
          : 'umbrella';

      const capRadius =
        (archetype === 'morel_sponge_moss' ? 0.29 : 0.48) * sizeFactor;
      const capHeight =
        (archetype === 'morel_sponge_moss'
          ? 0.70
          : archetype === 'biolum_mycena_colony'
          ? 0.34
          : archetype === 'chanterelle_golden_moss'
          ? 0.36
          : 0.28) * sizeFactor;

      const gillColor = mCols.gills;

      const capParts = buildOrganicMushroomCap(
        capRadius,
        capHeight,
        stemTopR,
        capStyle,
        densityMult,
        mCols.cap,
        mCols.rim,
        gillColor,
        rand
      );

      const qCap = new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        topTangent
      );
      const capMat = new THREE.Matrix4().makeRotationFromQuaternion(qCap);
      capMat.setPosition(apex.x, apex.y, apex.z);

      capParts.forEach((cp) => {
        cp.applyMatrix4(capMat);
        detailGeometries.push(cp);
      });

      // Add delicate hanging veil filaments on cap rim for biolum_mycena_colony or amanita
      if (archetype === 'biolum_mycena_colony') {
        const rimFilCount = Math.max(4, Math.round(6 * densityMult));
        for (let rf = 0; rf < rimFilCount; rf++) {
          const rAng = (rf / rimFilCount) * Math.PI * 2 + rand() * 0.3;
          const rx0 = Math.cos(rAng) * capRadius * 0.92;
          const rz0 = Math.sin(rAng) * capRadius * 0.92;
          const fLen = capHeight * (0.45 + rand() * 0.35);
          const fPts = [
            new THREE.Vector3(rx0, capHeight * 0.06, rz0),
            new THREE.Vector3(rx0 * 1.04, -fLen * 0.5, rz0 * 1.04),
            new THREE.Vector3(rx0 * 0.98, -fLen, rz0 * 0.98),
          ];
          const rimFil = buildCurvedStalk(
            fPts,
            0.008 * sizeFactor,
            0.002 * sizeFactor,
            4,
            4,
            mCols.cap,
            mCols.rim,
            rand,
            0,
            true
          );
          rimFil.applyMatrix4(capMat);
          detailGeometries.push(rimFil);
        }
      }

      // Add 3D white velar spots + skirt ring for Amanita muscaria (perfectly seated on cap & stipe)
      if (archetype === 'amanita_muscaria_moss') {
        const spotCount = Math.max(6, Math.round(14 * densityMult));
        for (let sp = 0; sp < spotCount; sp++) {
          const uFrac = 0.18 + (sp / spotCount) * 0.72; // 0 = near margin, 1 = near apex
          const spYaw = sp * golden;
          // Match exact umbrella upper dome profile: r goes from radius*0.92 down to 0, y goes from height*0.12 up to height
          const spR = capRadius * Math.cos(uFrac * Math.PI * 0.48) * 0.92;
          const spY = capHeight * (0.08 + Math.sin(uFrac * Math.PI * 0.48) * 0.88);
          const wartR = capRadius * (0.055 + (1 - uFrac) * 0.025);

          const wart = new THREE.IcosahedronGeometry(wartR, 1);
          wart.scale(1.2, 0.55, 1.2);
          // Sink wart slightly into the cap surface so it never floats
          wart.translate(
            Math.cos(spYaw) * spR,
            spY - wartR * 0.22,
            Math.sin(spYaw) * spR
          );
          wart.applyMatrix4(capMat);
          const wStd = ensureStandardAttributes(wart);
          colorizeGeometryGradient(wStd, '#f5f5f4', '#ffffff', rand, 0.02);
          detailGeometries.push(wStd);
        }

        // Hanging annulus skirt ring evaluated on the exact CatmullRomCurve3 of the stipe at t = 0.70
        const skirtPos = stipeCurve.getPointAt(0.7);
        const skirtTan = stipeCurve.getTangentAt(0.7).normalize();
        const skirtProfile: THREE.Vector2[] = [
          new THREE.Vector2(stemTopR * 0.65, -stemR * 1.15),
          new THREE.Vector2(stemR * 1.68, -stemR * 1.25),
          new THREE.Vector2(stemR * 1.35, -stemR * 0.45),
          new THREE.Vector2(stemTopR * 0.92, 0.0),
          new THREE.Vector2(0.001, stemR * 0.1),
        ];
        const skirt = new THREE.LatheGeometry(
          skirtProfile,
          Math.max(8, stalkRadSegs)
        );
        const qSkirt = new THREE.Quaternion().setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          skirtTan
        );
        const skirtMat = new THREE.Matrix4().makeRotationFromQuaternion(qSkirt);
        skirtMat.setPosition(skirtPos);
        skirt.applyMatrix4(skirtMat);
        const skStd = ensureStandardAttributes(skirt);
        colorizeGeometryGradient(skStd, '#e7e5e4', '#ffffff', rand, 0.02);
        detailGeometries.push(skStd);
      }
    }
  } else if (archetype === 'golden_enoki_cluster') {
    // Dense bouquet of 14-28 slender curving Enoki mushrooms emerging from a shared basal cushion
    const bouquetClusters = 3;
    const stalkSegs = Math.max(6, Math.round(10 * densityMult));

    for (let bq = 0; bq < bouquetClusters; bq++) {
      const bqAng = (bq / bouquetClusters) * Math.PI * 2 + 0.4;
      const { pos: basePos, normal: baseNorm } = sampleRockTopPoint(
        bqAng,
        bq === 0 ? 0.15 : 0.46
      );
      const stemsInCluster = Math.max(
        5,
        Math.round((6 + p.leafDensity) * Math.min(1.4, densityMult))
      );

      // Soft basal mycelial filaments around the Enoki bouquet root
      const bouquetFils = buildSoftFilamentTuft(
        basePos,
        baseNorm,
        0.22 * scaleMult,
        0.24 * scaleMult,
        Math.max(5, Math.round(8 * densityMult)),
        '#78350f',
        colAccent,
        rand
      );
      bouquetFils.forEach((bf) => detailGeometries.push(bf));

      for (let i = 0; i < stemsInCluster; i++) {
        const sAng = (i / stemsInCluster) * Math.PI * 2 + rand() * 0.3;
        const flareOut = (0.18 + (i / stemsInCluster) * 0.46) * scaleMult;
        const h = (0.55 + (1 - (i / stemsInCluster) * 0.45) * 0.65) * scaleMult;
        const stemTopR = 0.024 * scaleMult;

        const pts = [
          new THREE.Vector3(
            basePos.x + Math.cos(sAng) * 0.04,
            basePos.y - 0.06,
            basePos.z + Math.sin(sAng) * 0.04
          ),
          new THREE.Vector3(
            basePos.x + Math.cos(sAng) * flareOut * 0.72,
            basePos.y + h * 0.55,
            basePos.z + Math.sin(sAng) * flareOut * 0.72
          ),
          new THREE.Vector3(
            basePos.x + Math.cos(sAng) * flareOut,
            basePos.y + h,
            basePos.z + Math.sin(sAng) * flareOut
          ),
        ];

        const eCols = pickMushroomColors(bq * stemsInCluster + i, bouquetClusters * stemsInCluster);
        const sCurve = new THREE.CatmullRomCurve3(pts);
        const stipe = buildCurvedStalk(
          pts,
          0.036 * scaleMult,
          stemTopR,
          stalkSegs,
          6,
          '#451a03',
          p.multiColorEnabled ? eCols.rim : colAccent,
          rand,
          0.18
        );
        bodyGeometries.push(stipe);

        const tipPos = sCurve.getPointAt(1.0);
        const tipTan = sCurve
          .getTangentAt(1.0)
          .lerp(new THREE.Vector3(0, 1, 0), 0.5)
          .normalize();

        const capParts = buildOrganicMushroomCap(
          0.14 * scaleMult * (0.8 + rand() * 0.35),
          0.095 * scaleMult,
          stemTopR,
          'bell',
          densityMult * 0.85,
          eCols.cap,
          eCols.rim,
          eCols.gills,
          rand
        );
        const qCap = new THREE.Quaternion().setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          tipTan
        );
        const capMat = new THREE.Matrix4().makeRotationFromQuaternion(qCap);
        capMat.setPosition(tipPos);

        capParts.forEach((cp) => {
          cp.applyMatrix4(capMat);
          detailGeometries.push(cp);
        });
      }
    }
  } else if (archetype === 'turkey_tail_bracket') {
    // Cascading rosettes of fan-shaped bracket / shelf fungi (Trametes versicolor) projecting outward from mossy rock
    const shelfCount = Math.max(
      10,
      Math.round((16 + p.leafDensity * 3) * Math.min(1.5, densityMult))
    );
    const fanSegs = Math.max(10, Math.round(18 * densityMult));

    for (let sh = 0; sh < shelfCount; sh++) {
      const uAng = sh * golden + (rand() - 0.5) * 0.25;
      const radFrac = 0.24 + (sh / shelfCount) * 0.62;
      const { pos, normal } = sampleRockTopPoint(uAng, radFrac);

      const fanR = (0.34 + rand() * 0.28) * scaleMult;
      const fanThick = fanR * 0.14;
      const fanGeo = new THREE.CylinderGeometry(
        fanR,
        fanR * 0.34,
        fanThick,
        fanSegs,
        2,
        false,
        -Math.PI * 0.52,
        Math.PI * 1.04
      );
      const fPos = fanGeo.attributes.position;
      for (let i = 0; i < fPos.count; i++) {
        const vx = fPos.getX(i);
        const vy = fPos.getY(i);
        const vz = fPos.getZ(i);
        const rDist = Math.hypot(vx, vz) / fanR;
        const theta = Math.atan2(vz, vx);
        const wave = Math.sin(theta * 7 + sh) * 0.035 * rDist;
        fPos.setY(i, vy + wave);
      }
      fanGeo.computeVertexNormals();
      // Local +Z is outward radial center of the fan; keep rear edge anchored inside rock while front edge projects cleanly past moss
      fanGeo.translate(0, 0, fanR * 0.42);
      const outDirX = Math.cos(uAng);
      const outDirZ = Math.sin(uAng);
      fanGeo.rotateX((rand() - 0.5) * 0.14);
      fanGeo.rotateY(Math.atan2(outDirX, outDirZ));
      fanGeo.translate(
        pos.x + normal.x * 0.14,
        pos.y + normal.y * 0.14,
        pos.z + normal.z * 0.14
      );

      const fStd = ensureStandardAttributes(fanGeo);
      colorizeGeometryGradient(fStd, colFungi, colAccent, rand, 0.08);
      detailGeometries.push(fStd);
    }
  } else if (archetype === 'pixie_cup_lichen') {
    // Cladonia pyxidata goblet/trumpet pixie-cup lichens + scarlet apothecia tips fused to the rim
    const cupCount = Math.max(
      10,
      Math.round((18 + p.leafDensity * 3) * Math.min(1.5, densityMult))
    );
    const latheSegs = Math.max(8, Math.round(14 * densityMult));

    for (let c = 0; c < cupCount; c++) {
      const uAng = c * golden + (rand() - 0.5) * 0.3;
      const radFrac = Math.sqrt((c + 0.3) / cupCount) * 0.68;
      const { pos, normal } = sampleRockTopPoint(uAng, radFrac);

      const podH = (0.26 + rand() * 0.28) * scaleMult;
      const cupR = podH * (0.44 + rand() * 0.15);

      // Closed-wall goblet profile with concave inner cup floor (zero gaps)
      const profile: THREE.Vector2[] = [
        new THREE.Vector2(0.001, -0.05),
        new THREE.Vector2(cupR * 0.36, 0.0),
        new THREE.Vector2(cupR * 0.28, podH * 0.48),
        new THREE.Vector2(cupR * 0.68, podH * 0.80),
        new THREE.Vector2(cupR * 1.0, podH * 0.96),
        new THREE.Vector2(cupR * 0.86, podH * 1.0),
        new THREE.Vector2(cupR * 0.48, podH * 0.78),
        new THREE.Vector2(0.001, podH * 0.68),
      ];
      const cLichenBase = '#' + new THREE.Color(colMossMain).lerp(new THREE.Color('#64748b'), 0.45).getHexString();
      const cLichenRim = '#' + new THREE.Color(colMossTip).lerp(new THREE.Color('#cbd5e1'), 0.52).getHexString();
      const goblet = buildSeamlessRevolvedCap(
        profile,
        latheSegs,
        cupR,
        podH,
        'funnel',
        cLichenBase,
        cLichenRim,
        rand
      );

      // Shared transformation matrix for both the goblet AND its rim apothecia so they never separate!
      const tiltMat = new THREE.Matrix4().makeTranslation(pos.x, pos.y - 0.02, pos.z);
      tiltMat.multiply(new THREE.Matrix4().makeRotationZ((rand() - 0.5) * 0.24));
      tiltMat.multiply(new THREE.Matrix4().makeRotationX((rand() - 0.5) * 0.24));

      goblet.applyMatrix4(tiltMat);
      detailGeometries.push(goblet);

      // Scarlet British-soldier apothecia tubercles fused directly onto the goblet rim
      for (let b = 0; b < 4; b++) {
        const bAng = (b / 4) * Math.PI * 2 + rand() * 0.5;
        const tipR = cupR * 0.18;
        const tip = new THREE.IcosahedronGeometry(tipR, 1);
        tip.translate(
          Math.cos(bAng) * cupR * 0.9,
          podH * 0.96 - tipR * 0.25,
          Math.sin(bAng) * cupR * 0.9
        );
        tip.applyMatrix4(tiltMat);
        const tStd = ensureStandardAttributes(tip);
        colorizeGeometryGradient(tStd, colFungi, colAccent, rand, 0.04);
        detailGeometries.push(tStd);
      }

      // Delicate lichen rhizine filaments at the base
      const rhizines = buildSoftFilamentTuft(
        pos,
        normal,
        cupR * 0.8,
        podH * 0.35,
        3,
        colMossMain,
        colMossTip,
        rand
      );
      rhizines.forEach((rh) => detailGeometries.push(rh));
    }
  } else if (archetype === 'coral_fungus_ramaria') {
    // Fleshy Dichotomous Golden Coral Fungus (Ramaria aurea) with cream base stump & blunt antler tips
    const bushCount = Math.max(4, Math.min(7, p.branchCount || 5));
    const coralScale = scaleMult * 1.38;
    for (let b = 0; b < bushCount; b++) {
      const bAng = (b / bushCount) * Math.PI * 2 + 0.3;
      const { pos, normal } = sampleRockTopPoint(bAng, b === 0 ? 0.08 : 0.46);
      const coralOrigin = pos.clone().addScaledVector(normal, 0.14 * scaleMult);
      const branches = Math.max(6, Math.round(8 * Math.min(1.4, densityMult)));

      // Stout cream-ochre fleshy basal stump rooted in moss/rock
      const baseBulb = new THREE.CylinderGeometry(
        0.14 * coralScale,
        0.11 * coralScale,
        0.24 * coralScale,
        10
      );
      baseBulb.translate(coralOrigin.x, coralOrigin.y + 0.04 * coralScale, coralOrigin.z);
      const bbStd = ensureStandardAttributes(baseBulb);
      colorizeGeometryGradient(bbStd, '#efe6d2', colFungi, rand, 0.04);
      detailGeometries.push(bbStd);

      // Basal mycelial filaments around the coral fungus base
      const baseFils = buildSoftFilamentTuft(
        coralOrigin,
        normal,
        0.16 * coralScale,
        0.16 * coralScale,
        4,
        '#efe6d2',
        colFungi,
        rand
      );
      baseFils.forEach((bf) => detailGeometries.push(bf));

      for (let br = 0; br < branches; br++) {
        const ang = (br / branches) * Math.PI * 2 + rand() * 0.35;
        const spread = (0.14 + (br % 2) * 0.10) * coralScale;
        const h = (0.34 + rand() * 0.22) * coralScale;
        const p0 = new THREE.Vector3(coralOrigin.x, coralOrigin.y + 0.04 * coralScale, coralOrigin.z);
        const p1 = new THREE.Vector3(
          coralOrigin.x + Math.cos(ang) * spread * 0.55,
          coralOrigin.y + h * 0.58,
          coralOrigin.z + Math.sin(ang) * spread * 0.55
        );
        const p2 = new THREE.Vector3(
          coralOrigin.x + Math.cos(ang) * spread,
          coralOrigin.y + h,
          coralOrigin.z + Math.sin(ang) * spread
        );
        const rArmTop = 0.044 * coralScale;
        const coralArm = buildCurvedStalk(
          [p0, p1, p2],
          0.068 * coralScale,
          rArmTop,
          6,
          6,
          '#efe6d2',
          colFungi,
          rand,
          0.16
        );
        detailGeometries.push(coralArm);

        // Level-2 & Level-3 dichotomous coral antlers with blunt rounded tips (never sharp needles)
        for (const fork of [-1, 1]) {
          const forkAng = ang + fork * 0.52;
          const forkSpread = 0.095 * coralScale;
          const forkH = 0.17 * coralScale;
          const fNode = new THREE.Vector3(
            p2.x + Math.cos(forkAng) * forkSpread,
            p2.y + forkH,
            p2.z + Math.sin(forkAng) * forkSpread
          );
          const fPts = [
            new THREE.Vector3(p2.x, p2.y - 0.015 * coralScale, p2.z),
            new THREE.Vector3(
              p2.x + Math.cos(forkAng) * forkSpread * 0.55,
              p2.y + forkH * 0.62,
              p2.z + Math.sin(forkAng) * forkSpread * 0.55
            ),
            fNode,
          ];
          const rForkTop = 0.028 * coralScale;
          const forkBranch = buildCurvedStalk(
            fPts,
            rArmTop * 0.88,
            rForkTop,
            5,
            6,
            colFungi,
            colAccent,
            rand,
            0.04
          );
          detailGeometries.push(forkBranch);

          // Terminal blunt dichotomous twin-tips + hemispherical tip caps
          for (const sub of [-1, 1]) {
            const subAng = forkAng + sub * 0.44;
            const subSpread = 0.048 * coralScale;
            const subH = (0.095 + rand() * 0.04) * coralScale;
            const tipPos = new THREE.Vector3(
              fNode.x + Math.cos(subAng) * subSpread,
              fNode.y + subH,
              fNode.z + Math.sin(subAng) * subSpread
            );
            const rTip = 0.018 * coralScale;
            const tipTine = buildCurvedStalk(
              [
                new THREE.Vector3(fNode.x, fNode.y - 0.01 * coralScale, fNode.z),
                new THREE.Vector3(
                  fNode.x + Math.cos(subAng) * subSpread * 0.52,
                  fNode.y + subH * 0.6,
                  fNode.z + Math.sin(subAng) * subSpread * 0.52
                ),
                tipPos,
              ],
              rForkTop * 0.86,
              rTip,
              4,
              5,
              colFungi,
              colAccent,
              rand,
              0.02
            );
            detailGeometries.push(tipTine);

            const capKnob = new THREE.IcosahedronGeometry(rTip * 1.05, 1);
            capKnob.translate(tipPos.x, tipPos.y, tipPos.z);
            const ckStd = ensureStandardAttributes(capKnob);
            colorizeGeometryGradient(ckStd, colFungi, colAccent, rand, 0.03);
            detailGeometries.push(ckStd);
          }
        }
      }
    }
  } else {
    // puffball_birds_nest: Pear-shaped Gem-Studded Puffballs (Lycoperdon perlatum) &
    // Fluted Bird's-Nest splash cups (Cyathus striatus) perched clearly atop forest moss cushions
    const puffCount = Math.max(
      7,
      Math.round((10 + p.leafDensity) * Math.min(1.4, densityMult))
    );
    const latheSegs = Math.max(12, Math.round(18 * densityMult));

    for (let pf = 0; pf < puffCount; pf++) {
      const uAng = pf * golden + (rand() - 0.5) * 0.28;
      const radFrac = Math.sqrt((pf + 0.3) / puffCount) * 0.68;
      const { pos, normal } = sampleRockTopPoint(uAng, radFrac);
      const fungiOrigin = pos.clone().addScaledVector(normal, (0.34 - radFrac * 0.08) * scaleMult);
      const rPuff = (0.19 + rand() * 0.11) * scaleMult;

      // Soft basal mycelial filaments anchoring the puffball or bird's-nest cup into the green moss
      const baseFils = buildSoftFilamentTuft(
        fungiOrigin,
        normal,
        rPuff * 0.9,
        rPuff * 0.55,
        3,
        colMossMain,
        colMossTip,
        rand
      );
      baseFils.forEach((bf) => detailGeometries.push(bf));

      if (pf % 2 === 0) {
        // Pyriform gem-studded Puffball (Lycoperdon perlatum) with tapered pseudo-stipe & pearl spines
        const puffH = rPuff * 2.15;
        const puffProfile: THREE.Vector2[] = [
          new THREE.Vector2(0.001, -0.05),
          new THREE.Vector2(rPuff * 0.44, 0.0),
          new THREE.Vector2(rPuff * 0.56, puffH * 0.28),
          new THREE.Vector2(rPuff * 0.92, puffH * 0.54),
          new THREE.Vector2(rPuff * 1.0, puffH * 0.72),
          new THREE.Vector2(rPuff * 0.84, puffH * 0.88),
          new THREE.Vector2(rPuff * 0.42, puffH * 0.98),
          new THREE.Vector2(0.001, puffH * 0.96),
        ];
        const puff = buildSeamlessRevolvedCap(
          puffProfile,
          latheSegs,
          rPuff,
          puffH,
          'umbrella',
          '#d6cdbe',
          colFungi,
          rand
        );
        puff.translate(fungiOrigin.x, fungiOrigin.y, fungiOrigin.z);
        detailGeometries.push(puff);

        // Conical pearl spines studded across the upper dome + small dark ostiole pore at top
        const spineCount = Math.max(8, Math.round(12 * Math.min(1.4, densityMult)));
        for (let sp = 0; sp < spineCount; sp++) {
          const spAng = sp * golden + rand() * 0.3;
          const elev = 0.25 + (sp / spineCount) * 1.05;
          const sr = Math.cos(elev) * rPuff * 0.96;
          const sy = puffH * 0.68 + Math.sin(elev) * rPuff * 0.72;
          const spOut = new THREE.Vector3(Math.cos(spAng), Math.sin(elev) * 0.8, Math.sin(spAng)).normalize();
          const pearlSpine = new THREE.ConeGeometry(rPuff * 0.11, rPuff * 0.18, 4);
          pearlSpine.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), spOut));
          pearlSpine.translate(
            fungiOrigin.x + Math.cos(spAng) * sr,
            fungiOrigin.y + sy,
            fungiOrigin.z + Math.sin(spAng) * sr
          );
          const psStd = ensureStandardAttributes(pearlSpine);
          colorizeGeometryGradient(psStd, colFungi, '#a89f91', rand, 0.03);
          detailGeometries.push(psStd);
        }
      } else {
        // Fluted Bird's-Nest splash cup (Cyathus striatus): chestnut-umber shaggy exterior, slightly tilted open
        const rCup = rPuff * 1.24;
        const cupH = rCup * 1.15;
        const cupProfile: THREE.Vector2[] = [
          new THREE.Vector2(0.001, -0.05),
          new THREE.Vector2(rCup * 0.42, 0.0),
          new THREE.Vector2(rCup * 0.74, cupH * 0.48),
          new THREE.Vector2(rCup * 1.02, cupH * 0.94),
          new THREE.Vector2(rCup * 0.88, cupH * 1.0),
          new THREE.Vector2(rCup * 0.58, cupH * 0.56),
          new THREE.Vector2(0.001, cupH * 0.48),
        ];
        const cup = buildSeamlessRevolvedCap(
          cupProfile,
          latheSegs,
          rCup,
          cupH,
          'funnel',
          '#4a2e19',
          '#9ca3af',
          rand
        );
        const tiltQ = new THREE.Quaternion().setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          new THREE.Vector3(Math.cos(uAng) * 0.34, 1.0, Math.sin(uAng) * 0.34).normalize()
        );
        const cupM = new THREE.Matrix4().makeRotationFromQuaternion(tiltQ);
        cupM.setPosition(fungiOrigin.x, fungiOrigin.y, fungiOrigin.z);
        cup.applyMatrix4(cupM);
        detailGeometries.push(cup);

        // 4 dark olive-slate lenticular peridiole "eggs" clearly resting inside the tilted cup bowl
        for (let e = 0; e < 4; e++) {
          const eAng = (e / 4) * Math.PI * 2 + 0.35;
          const egg = new THREE.IcosahedronGeometry(rCup * 0.24, 1);
          egg.scale(1.18, 0.62, 1.18);
          egg.translate(
            Math.cos(eAng) * rCup * 0.32,
            cupH * 0.64,
            Math.sin(eAng) * rCup * 0.32
          );
          egg.applyMatrix4(cupM);
          const eStd = ensureStandardAttributes(egg);
          colorizeGeometryGradient(eStd, '#1c1917', '#44403c', rand, 0.02);
          detailGeometries.push(eStd);
        }
      }
    }
  }

  return { bodyGeometries, detailGeometries };
}
