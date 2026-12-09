import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CustomLeafDesign, PolygonLOD } from '../types/botany';
import {
  DEFAULT_CUSTOM_LEAF_DESIGN,
  sampleLeafSideWidth,
  sampleSpecialPolarMultiplier,
} from '../data/leafLibrary';

function finalizeLeafBufferGeo(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  if (geo.index) {
    geo.computeVertexNormals();
    const nonIdx = geo.toNonIndexed();
    geo.dispose();
    geo = nonIdx;
  }
  const pos = geo.attributes.position;
  if (!geo.attributes.normal) {
    geo.computeVertexNormals();
  }
  if (!geo.attributes.uv) {
    const uvs = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      uvs[i * 2] = 0.5;
      uvs[i * 2 + 1] = Math.max(0, Math.min(1, pos.getY(i)));
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  }
  if (!geo.attributes.color) {
    const cols = new Float32Array(pos.count * 3).fill(1);
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  }
  Object.keys(geo.attributes).forEach((attr) => {
    if (!['position', 'normal', 'uv', 'color'].includes(attr)) {
      geo.deleteAttribute(attr);
    }
  });
  return geo;
}

interface BladeSamplePoint {
  x: number;
  y: number;
  z: number;
  dome: number;
  fade: number;
}

function buildParametricBladeGrid(
  cols: number,
  rows: number,
  sampleUV: (u: number, v: number) => BladeSamplePoint,
  thicknessWorld: number,
  leafTint: THREE.Color
): THREE.BufferGeometry {
  const stride = cols + 1;
  const gridVerts = (rows + 1) * stride;
  const hasThickness = thicknessWorld > 0.0025;

  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  // 1. Top surface vertices (v in 0..1, u in -1..1)
  for (let r = 0; r <= rows; r++) {
    const v = r / rows;
    for (let c = 0; c <= cols; c++) {
      const u = (c / cols) * 2 - 1;
      const s = sampleUV(u, v);
      const zOff = hasThickness ? thicknessWorld * 0.5 * s.dome : 0;
      positions.push(s.x, s.y, s.z + zOff);
      uvs.push(c / cols, v);
      const edgeTint = 1 - Math.abs(u) * 0.04;
      colors.push(
        THREE.MathUtils.clamp(leafTint.r * edgeTint, 0, 1),
        THREE.MathUtils.clamp(leafTint.g * edgeTint, 0, 1),
        THREE.MathUtils.clamp(leafTint.b * edgeTint, 0, 1)
      );
    }
  }

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = r * stride + c;
      const b = a + 1;
      const c1 = (r + 1) * stride + c;
      const d = c1 + 1;
      indices.push(a, b, d);
      indices.push(a, d, c1);
    }
  }

  // 2. Closed 3D fleshy solid extrusion (bottom surface + stitched perimeter walls)
  if (hasThickness) {
    const botOffset = gridVerts;
    for (let r = 0; r <= rows; r++) {
      const v = r / rows;
      for (let c = 0; c <= cols; c++) {
        const u = (c / cols) * 2 - 1;
        const s = sampleUV(u, v);
        // Slightly keeled underside (1.15x) characteristic of succulent & thick leaves
        const zOff = -thicknessWorld * 0.58 * s.dome;
        positions.push(s.x, s.y, s.z + zOff);
        uvs.push(c / cols, v);
        const shade = 0.88;
        colors.push(
          THREE.MathUtils.clamp(leafTint.r * shade, 0, 1),
          THREE.MathUtils.clamp(leafTint.g * shade, 0, 1),
          THREE.MathUtils.clamp(leafTint.b * shade, 0, 1)
        );
      }
    }

    // Reversed winding for bottom face (-Z outward)
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const a = botOffset + r * stride + c;
        const b = a + 1;
        const c1 = botOffset + (r + 1) * stride + c;
        const d = c1 + 1;
        indices.push(a, d, b);
        indices.push(a, c1, d);
      }
    }

    // Left margin wall (c = 0, outward -X)
    for (let r = 0; r < rows; r++) {
      const t0 = r * stride;
      const t1 = (r + 1) * stride;
      const b0 = botOffset + t0;
      const b1 = botOffset + t1;
      indices.push(t0, t1, b1);
      indices.push(t0, b1, b0);
    }

    // Right margin wall (c = cols, outward +X)
    for (let r = 0; r < rows; r++) {
      const t0 = r * stride + cols;
      const t1 = (r + 1) * stride + cols;
      const b0 = botOffset + t0;
      const b1 = botOffset + t1;
      indices.push(t0, b0, b1);
      indices.push(t0, b1, t1);
    }

    // Base cap wall (r = 0, outward -Y)
    for (let c = 0; c < cols; c++) {
      const t0 = c;
      const t1 = c + 1;
      const b0 = botOffset + t0;
      const b1 = botOffset + t1;
      indices.push(t0, b0, b1);
      indices.push(t0, b1, t1);
    }

    // Tip cap wall (r = rows, outward +Y)
    for (let c = 0; c < cols; c++) {
      const t0 = rows * stride + c;
      const t1 = t0 + 1;
      const b0 = botOffset + t0;
      const b1 = botOffset + t1;
      indices.push(t0, t1, b1);
      indices.push(t0, b1, b0);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return finalizeLeafBufferGeo(geo);
}

function createStemCylinder(
  len: number,
  rBot: number,
  rTop: number,
  tint: THREE.Color
): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(rTop, rBot, len, 4, 1);
  geo.translate(0, len * 0.5, 0);
  const std = finalizeLeafBufferGeo(geo);
  const count = std.attributes.position.count;
  const cols = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    cols[i * 3] = tint.r * 0.85;
    cols[i * 3 + 1] = tint.g * 0.85;
    cols[i * 3 + 2] = tint.b * 0.85;
  }
  std.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  return std;
}

function buildSingleBladeGeo(
  design: CustomLeafDesign,
  bladeLen: number,
  rows: number,
  halfCols: number,
  leafTint: THREE.Color,
  widthMult = 1.0,
  archOverride?: number
): THREE.BufferGeometry {
  const aspect = THREE.MathUtils.clamp((design.aspectRatio || 0.62) * widthMult, 0.10, 2.2);
  const halfMaxW = bladeLen * aspect * 0.5;
  const asymShift = THREE.MathUtils.clamp(design.asymmetry || 0, -0.5, 0.5) * bladeLen * 0.25;
  const arch = THREE.MathUtils.clamp(archOverride ?? design.archBend ?? 0.28, -0.85, 1.5);
  const cup = THREE.MathUtils.clamp(design.crossCup ?? 0.2, -0.65, 1.0);
  const twistRad = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(design.twistDeg ?? 0, -65, 65));
  const waveAmp = THREE.MathUtils.clamp(design.marginWave ?? 0, 0, 1.0) * bladeLen * 0.085;
  const thicknessNorm = THREE.MathUtils.clamp(design.thickness ?? 0, 0, 1.0);
  const thicknessWorld = thicknessNorm > 0.025 ? bladeLen * (0.04 + thicknessNorm * 0.24) : 0;

  // Helper applying 3D cup, longitudinal arch, twist & margin wave uniformly to any blade point
  const deform3D = (x0: number, y0: number, u: number, v: number): BladeSamplePoint => {
    const absU = Math.abs(u);
    const fade = Math.sin(Math.min(1, Math.max(0, v)) * Math.PI);
    const foldZ = Math.abs(x0) * cup * 0.45 + (absU * absU) * halfMaxW * cup * 0.22;
    const archZ = -Math.pow(v, 1.72) * bladeLen * arch * 0.48;
    const waveZ = Math.sin(v * Math.PI * Math.max(4, design.marginFrequency || 6) * 1.4) * Math.pow(absU, 1.6) * waveAmp * fade;
    const baseZ = foldZ + archZ + waveZ;

    // Axial twist around the midrib
    const tw = twistRad * v;
    const cosT = Math.cos(tw);
    const sinT = Math.sin(tw);
    const rx = x0 * cosT - baseZ * sinT;
    const rz = x0 * sinT + baseZ * cosT;

    // Cross dome envelope (tapers cleanly to 0 along edges, base & tip)
    const crossProfile = Math.max(0.18, Math.sqrt(Math.max(0, 1 - absU * absU)));
    const longProfile = Math.max(0.22, Math.sin(v * Math.PI * 0.92 + 0.14));
    return {
      x: rx,
      y: y0,
      z: rz,
      dome: crossProfile * longProfile,
      fade,
    };
  };

  if (design.isPalmateStar) {
    const lobes = Math.max(3, Math.min(7, Math.round(design.lobeCount || 5)));
    const lobeParts: THREE.BufferGeometry[] = [];
    const subRows = Math.max(4, rows - 1);
    const subCols = Math.max(2, halfCols * 2 - 2);
    for (let l = 0; l < lobes; l++) {
      const norm = lobes === 1 ? 0 : l / (lobes - 1) - 0.5;
      const ang = norm * Math.PI * 1.32;
      const side: 'left' | 'right' = norm < 0 ? 'left' : 'right';
      const uTip = 1.0 - Math.abs(norm) * 1.85;
      const polarMult = sampleSpecialPolarMultiplier(design, Math.max(0.15, Math.min(1.0, uTip)), side);
      const lobeLen = bladeLen * (1.0 - Math.abs(norm) * 0.56) * polarMult;
      const lobeW = lobeLen * 0.26;
      const lGeo = buildParametricBladeGrid(
        subCols,
        subRows,
        (u, v) => {
          const halfW = Math.sin(Math.pow(v, 0.72) * Math.PI) * lobeW;
          const x0 = u * halfW;
          const y0 = v * lobeLen;
          return deform3D(x0, y0, u, v);
        },
        thicknessWorld,
        leafTint
      );
      lGeo.rotateZ(-ang);
      lGeo.rotateX(-Math.abs(norm) * 0.14);
      lobeParts.push(lGeo);
    }
    const merged = mergeGeometries(lobeParts, false);
    lobeParts.forEach((p) => p.dispose());
    return finalizeLeafBufferGeo(merged);
  }

  const cols = Math.max(2, halfCols * 2);

  if (design.isFanNotched) {
    return buildParametricBladeGrid(
      cols,
      rows,
      (u, v) => {
        const ang = u * 0.88;
        const side: 'left' | 'right' = u < 0 ? 'left' : 'right';
        const uSide = 1.0 - Math.abs(u);
        const polarMult = sampleSpecialPolarMultiplier(design, uSide, side);
        const notch = 1 - Math.exp(-Math.pow(u * 3.8, 2)) * 0.25;
        const r = (0.08 + 0.92 * v) * bladeLen * notch * (1 + (polarMult - 1) * v);
        const x0 = Math.sin(ang) * r * Math.max(0.75, aspect) * 0.82;
        const y0 = Math.cos(ang) * r;
        return deform3D(x0, y0, u, v);
      },
      thicknessWorld,
      leafTint
    );
  }

  if (design.isPeltateRound) {
    const rad = bladeLen * 0.46;
    return buildParametricBladeGrid(
      cols,
      rows,
      (u, v) => {
        const side: 'left' | 'right' = u < 0 ? 'left' : 'right';
        const polarMult = sampleSpecialPolarMultiplier(design, v, side);
        const halfW =
          Math.max(0.02, Math.sin(Math.max(0.03, v * 0.96 + 0.02) * Math.PI)) *
          rad *
          Math.max(0.85, aspect) *
          polarMult;
        const x0 = u * halfW + Math.sin(v * Math.PI) * asymShift * 0.5;
        const y0 = (v - 0.38) * bladeLen * 0.92;
        return deform3D(x0, y0, u, v);
      },
      thicknessWorld,
      leafTint
    );
  }

  return buildParametricBladeGrid(
    cols,
    rows,
    (u, v) => {
      const side = u < 0 ? 'left' : 'right';
      const wNorm = sampleLeafSideWidth(design, v, side);
      const midX = Math.sin(v * Math.PI) * asymShift;
      const x0 = midX + u * wNorm * halfMaxW;
      const y0 = v * bladeLen;
      return deform3D(x0, y0, u, v);
    },
    thicknessWorld,
    leafTint
  );
}

/**
 * Builds a complete 3D leaf (simple, lobed, asymmetric, fenestrated, fleshy 3D solid, or compound)
 * with petiole/rachis anchored cleanly at local origin (0, 0, 0) growing along +Y.
 */
export function buildCustomLeafGeometry(
  designInput: CustomLeafDesign | null | undefined,
  length = 0.36,
  lod: PolygonLOD = 'medium',
  rand: () => number = Math.random,
  widthMult = 1.0,
  archOverride?: number
): THREE.BufferGeometry {
  const design = designInput || DEFAULT_CUSTOM_LEAF_DESIGN;
  const rows = lod === 'low' ? 3 : lod === 'medium' ? 5 : 6;
  const halfCols = lod === 'low' ? 1 : 2;

  // Per-leaf subtle natural luminance/tint jitter around white so albedo `map` shows true colors
  const jitter = Math.max(0, Math.min(0.6, design.colorVariation ?? 0.16));
  const tint = new THREE.Color(1, 1, 1);
  if (jitter > 0.005) {
    tint.setRGB(
      THREE.MathUtils.clamp(1 + (rand() - 0.5) * jitter * 0.35, 0.72, 1.08),
      THREE.MathUtils.clamp(1 + (rand() - 0.5) * jitter * 0.28, 0.72, 1.08),
      THREE.MathUtils.clamp(1 + (rand() - 0.5) * jitter * 0.35, 0.72, 1.08)
    );
  }

  const parts: THREE.BufferGeometry[] = [];
  const petioleFrac = THREE.MathUtils.clamp(design.petioleLength ?? 0.14, 0, 0.45);
  const petioleLen = petioleFrac > 0.02 ? length * petioleFrac * 0.75 : 0;

  if (petioleLen > 0.004) {
    parts.push(
      createStemCylinder(
        petioleLen,
        Math.max(0.003, length * 0.022),
        Math.max(0.002, length * 0.015),
        tint
      )
    );
  }

  const attachRad = THREE.MathUtils.degToRad(
    THREE.MathUtils.clamp(design.attachAngleDeg ?? 28, -45, 85) - 25
  );

  if (design.isNeedleSpray) {
    const count = Math.max(6, Math.min(12, Math.round(design.lobeCount || 9)));
    const twigLen = Math.max(length * 0.36, petioleLen * 1.45);
    const twigTint = new THREE.Color(design.colorVein || '#7c4d2b');
    parts.push(
      createStemCylinder(
        twigLen,
        Math.max(0.004, length * 0.025),
        Math.max(0.003, length * 0.015),
        twigTint
      )
    );
    // Ultra-lightweight 2-triangle tapered needle spike (8x fewer triangles than grid blade)
    const needleLen = length * 0.85;
    const hw = Math.max(0.0035, needleLen * THREE.MathUtils.clamp((design.aspectRatio || 0.08) * 0.32, 0.018, 0.055));
    const archZ = -needleLen * THREE.MathUtils.clamp(design.archBend ?? 0.16, -0.4, 0.6) * 0.18;
    const baseNeedle = new THREE.BufferGeometry();
    baseNeedle.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(
        [
          -hw, 0, 0,
          hw, 0, 0,
          -hw * 0.35, needleLen * 0.48, archZ * 0.35,
          hw * 0.35, needleLen * 0.48, archZ * 0.35,
          0, needleLen, archZ,
        ],
        3
      )
    );
    baseNeedle.setAttribute(
      'uv',
      new THREE.Float32BufferAttribute([0.2, 0, 0.8, 0, 0.35, 0.5, 0.65, 0.5, 0.5, 1], 2)
    );
    baseNeedle.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4]);
    baseNeedle.computeVertexNormals();
    const baseNeedleFinal = finalizeLeafBufferGeo(baseNeedle);
    const colArr = new Float32Array(baseNeedleFinal.attributes.position.count * 3);
    for (let k = 0; k < baseNeedleFinal.attributes.position.count; k++) {
      colArr[k * 3] = tint.r;
      colArr[k * 3 + 1] = tint.g;
      colArr[k * 3 + 2] = tint.b;
    }
    baseNeedleFinal.setAttribute('color', new THREE.BufferAttribute(colArr, 3));

    const spreadRad = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(design.attachAngleDeg ?? 36, 15, 75));
    for (let i = 0; i < count; i++) {
      const t = i / Math.max(1, count - 1);
      const ng = baseNeedleFinal.clone();
      const sc = 0.82 + (1 - Math.abs(t - 0.5)) * 0.25;
      ng.scale(sc, sc, sc);
      ng.rotateX(spreadRad * (0.55 + (i % 3) * 0.25));
      ng.rotateY(i * 2.39996323);
      ng.translate(0, twigLen * (0.42 + t * 0.55), 0);
      parts.push(ng);
    }
    baseNeedleFinal.dispose();
  } else if (design.compoundMode === 'palmate_compound' || design.compoundMode === 'trifoliate') {
    const count =
      design.compoundMode === 'trifoliate'
        ? 3
        : Math.max(5, Math.min(11, Math.round(design.lobeCount || 5)));
    const leafRows = Math.max(2, Math.min(3, rows - 2));
    const leafHalfCols = 1;
    const baseLeaflet = buildSingleBladeGeo(
      design,
      length * (count >= 8 ? 0.82 : 0.72),
      leafRows,
      leafHalfCols,
      tint,
      widthMult,
      archOverride
    );
    for (let i = 0; i < count; i++) {
      const frac = count === 1 ? 0 : i / (count - 1) - 0.5;
      const sc = 1.0 - Math.abs(frac) * 0.30;
      const lg = baseLeaflet.clone();
      lg.scale(sc, sc, sc);
      lg.rotateZ(-frac * (design.compoundMode === 'trifoliate' ? 1.25 : count >= 8 ? 2.4 : 1.85));
      lg.rotateX(attachRad * 0.5 - Math.abs(frac) * 0.18);
      lg.translate(0, petioleLen, 0);
      parts.push(lg);
    }
    baseLeaflet.dispose();
  } else if (design.compoundMode === 'pinnate_compound') {
    const isPalmFrond = design.category === 'palm_fronds';
    const pairs = isPalmFrond
      ? Math.max(8, Math.min(20, Math.round(design.leafletPairs || 12)))
      : Math.max(2, Math.min(14, Math.round(design.leafletPairs || 4)));
    const rachisLen = length * 0.96;
    const rachisSegs = isPalmFrond ? (lod === 'low' ? 6 : 8) : 5;
    const segLen = rachisLen / rachisSegs;
    const effectiveArch = THREE.MathUtils.clamp(archOverride ?? design.archBend ?? 0.35, -0.4, 1.85);
    const totalRachisBend = effectiveArch * (isPalmFrond ? 1.45 : 0.65);

    const segMats: THREE.Matrix4[] = [];
    const rMat = new THREE.Matrix4();
    const rBase = isPalmFrond ? Math.max(0.006, length * 0.015) : Math.max(0.003, length * 0.018);

    for (let s = 0; s < rachisSegs; s++) {
      segMats.push(rMat.clone());
      const st = s / rachisSegs;
      const stNext = (s + 1) / rachisSegs;
      const segGeo = createStemCylinder(
        segLen * 1.03,
        Math.max(0.002, rBase * (1 - st * 0.78)),
        Math.max(0.0015, rBase * (1 - stNext * 0.78)),
        tint
      );
      segGeo.applyMatrix4(rMat);
      parts.push(segGeo);
      rMat.multiply(new THREE.Matrix4().makeTranslation(0, segLen, 0));
      rMat.multiply(
        new THREE.Matrix4().makeRotationX((totalRachisBend / rachisSegs) * (0.65 + st * 0.7))
      );
    }

    const leafRows = pairs >= 8 ? 2 : 3;
    const leafHalfCols = 1;
    const leafletScaleLen = length * (isPalmFrond ? 0.31 : pairs >= 8 ? 0.42 : 0.34);
    const baseLeaflet = buildSingleBladeGeo(
      design,
      leafletScaleLen,
      leafRows,
      leafHalfCols,
      tint,
      widthMult,
      isPalmFrond ? 0.42 : archOverride
    );
    const petioleRatio = THREE.MathUtils.clamp(petioleLen / Math.max(0.01, rachisLen), 0.08, 0.38);

    for (let p = 0; p < pairs; p++) {
      const tP = petioleRatio + ((p + 0.5) / pairs) * (0.97 - petioleRatio);
      const sFloat = Math.min(rachisSegs - 1e-4, Math.max(0, tP * rachisSegs));
      const sIdx = Math.floor(sFloat);
      const localFrac = sFloat - sIdx;
      const anchorMat = segMats[sIdx]
        .clone()
        .multiply(new THREE.Matrix4().makeTranslation(0, localFrac * segLen, 0));

      const envNorm = Math.max(0.05, Math.min(1, (tP - petioleRatio) / Math.max(0.1, 1 - petioleRatio)));
      const env =
        pairs >= 8
          ? Math.max(0.24, Math.sin(Math.pow(envNorm, 0.74) * Math.PI * 0.9 + 0.1))
          : 1.05 - (p / Math.max(1, pairs)) * 0.25;
      const zTilt = pairs >= 8 ? 1.18 - envNorm * 0.48 : 1.12;
      for (const dir of [-1, 1]) {
        const lg = baseLeaflet.clone();
        lg.scale(env, env, env);
        const lm = anchorMat.clone();
        lm.multiply(new THREE.Matrix4().makeRotationZ(dir * zTilt));
        lm.multiply(
          new THREE.Matrix4().makeRotationX(
            isPalmFrond ? 0.55 + envNorm * 0.42 : attachRad * 0.4 + dir * 0.06
          )
        );
        lg.applyMatrix4(lm);
        parts.push(lg);
      }
    }
    const term = baseLeaflet.clone();
    term.scale(0.68, 0.68, 0.68);
    term.applyMatrix4(
      segMats[rachisSegs - 1].clone().multiply(new THREE.Matrix4().makeTranslation(0, segLen * 0.88, 0))
    );
    parts.push(term);
    baseLeaflet.dispose();
  } else {
    const bladeLen = Math.max(length * 0.55, length - petioleLen * 0.5);
    const blade = buildSingleBladeGeo(design, bladeLen, rows, halfCols, tint, widthMult, archOverride);
    if (Math.abs(attachRad) > 0.01) {
      blade.rotateX(attachRad * 0.55);
    }
    if (petioleLen > 0.004) {
      blade.translate(0, petioleLen * 0.86, 0);
    }
    parts.push(blade);
  }

  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return finalizeLeafBufferGeo(merged);
}

/**
 * Builds an anchored phyllotactic twig shoot cluster of custom designed leaves
 * (compatible with sympodial, monopodial, weeping, shrub, palm, bamboo, composed_custom).
 */
export function buildCustomLeafCluster(
  designInput: CustomLeafDesign | null | undefined,
  scale: number,
  density: number,
  lod: PolygonLOD,
  rand: () => number,
  widthRatio?: number,
  bend?: number
): THREE.BufferGeometry {
  const design = designInput || DEFAULT_CUSTOM_LEAF_DESIGN;
  const parts: THREE.BufferGeometry[] = [];
  const lodScale = lod === 'low' ? 0.55 : lod === 'medium' ? 0.85 : lod === 'high' ? 1.1 : 1.35;
  const widthMult =
    widthRatio !== undefined ? THREE.MathUtils.clamp(widthRatio / 0.65, 0.35, 1.85) : 1.0;
  const effectiveBend =
    bend !== undefined
      ? THREE.MathUtils.lerp(design.archBend ?? 0.28, bend * 1.45, 0.65)
      : design.archBend;
  const isPalmFrondDesign = design.category === 'palm_fronds';
  const leafCount = isPalmFrondDesign
    ? Math.max(10, Math.min(34, Math.round((density * 4.2 + 6) * lodScale)))
    : design.isNeedleSpray
    ? Math.max(5, Math.min(8, Math.round((density * 0.9 + 2) * lodScale)))
    : Math.max(4, Math.min(9, Math.round((density * 1.1 + 2) * lodScale)));
  const golden = 2.39996323;

  const shootLen = isPalmFrondDesign ? scale * 0.14 : scale * 0.44;
  const twigTint = new THREE.Color(design.colorBase || '#1e5b2b').multiplyScalar(0.55);
  const stemCyl = createStemCylinder(
    shootLen + scale * 0.1,
    Math.max(0.011, scale * 0.022),
    Math.max(0.004, scale * 0.008),
    twigTint
  );
  stemCyl.translate(0, -scale * 0.09, 0);
  parts.push(stemCyl);

  if (isPalmFrondDesign) {
    const baseLen =
      design.compoundMode === 'palmate_compound' ? scale * 1.55 : scale * 1.95;
    const basePalmArch = THREE.MathUtils.clamp(effectiveBend ?? 0.58, 0.08, 1.5);
    const tierVariants = [
      buildCustomLeafGeometry(design, baseLen * 0.84, lod, rand, widthMult, basePalmArch * 0.62),
      buildCustomLeafGeometry(design, baseLen * 1.04, lod, rand, widthMult, basePalmArch * 1.05),
      buildCustomLeafGeometry(design, baseLen * 0.96, lod, rand, widthMult, basePalmArch * 1.32),
    ];

    for (let i = 0; i < leafCount; i++) {
      const t = i / Math.max(1, leafCount - 1); // 0 = upper young upright shoots -> 1 = lower drooping skirt
      const tierIdx = t < 0.26 ? 0 : t < 0.7 ? 1 : 2;
      const leaf = tierVariants[tierIdx].clone();
      const sc = (0.9 + rand() * 0.2) * (tierIdx === 0 ? 0.92 : tierIdx === 1 ? 1.02 : 0.96);
      leaf.scale(sc, sc, sc);

      const yaw = i * golden + (rand() - 0.5) * 0.22;
      const pitch = THREE.MathUtils.clamp(
        0.34 + Math.pow(t, 0.85) * (0.98 + THREE.MathUtils.clamp((bend ?? 0.55) * 0.35, 0, 0.35)) + (rand() - 0.5) * 0.12,
        0.22,
        1.52
      );
      const roll = (rand() - 0.5) * 0.22;
      const r = scale * 0.018 * (0.4 + t * 0.6);
      const stemY = (1 - t) * shootLen * 0.65;

      const m = new THREE.Matrix4().makeRotationY(yaw);
      m.multiply(new THREE.Matrix4().makeRotationX(pitch));
      m.multiply(new THREE.Matrix4().makeRotationZ(roll));
      m.setPosition(Math.cos(yaw) * r, stemY, Math.sin(yaw) * r);
      leaf.applyMatrix4(m);
      parts.push(leaf);
    }

    tierVariants.forEach((v) => v.dispose());
    const merged = mergeGeometries(parts, false);
    parts.forEach((p) => p.dispose());
    return finalizeLeafBufferGeo(merged);
  }

  // Build 2 subtly varied leaf variants so cloning stays blazing fast
  const baseLen = design.isNeedleSpray ? scale * 0.42 : scale * 0.34;
  const variants = [
    buildCustomLeafGeometry(design, baseLen, lod, rand, widthMult, effectiveBend),
    buildCustomLeafGeometry(design, baseLen * 0.94, lod, rand, widthMult, effectiveBend),
  ];

  const basePitch = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(design.attachAngleDeg ?? 28, -35, 85));

  for (let i = 0; i < leafCount; i++) {
    const t = i / Math.max(1, leafCount);
    const leaf = variants[i % variants.length].clone();
    const sc = 0.82 + rand() * 0.36;
    leaf.scale(sc, sc, sc);

    const yaw = i * golden + (rand() - 0.5) * 0.28;
    const pitch = THREE.MathUtils.clamp(0.32 + basePitch * 0.68 + t * 0.48 + (rand() - 0.5) * 0.2, 0.12, 1.45);
    const roll = (rand() - 0.5) * 0.42;
    const r = scale * 0.005 * (1 - t * 0.35);
    const stemY = t * shootLen * 0.84 + scale * 0.02;

    const m = new THREE.Matrix4().makeRotationY(yaw);
    m.multiply(new THREE.Matrix4().makeRotationX(pitch));
    m.multiply(new THREE.Matrix4().makeRotationZ(roll));
    m.setPosition(Math.cos(yaw) * r, stemY, Math.sin(yaw) * r);
    leaf.applyMatrix4(m);
    parts.push(leaf);
  }

  variants.forEach((v) => v.dispose());
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return finalizeLeafBufferGeo(merged);
}

// ═════════════════════════════════════════════════════════════════════════════
// PROCEDURAL LEAF TEXTURES & DEDICATED PBR SHADERS (BOUNDED 16-ENTRY LRU CACHE)
// ═════════════════════════════════════════════════════════════════════════════
export interface CustomLeafTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

const LEAF_TEX_CACHE = new Map<string, CustomLeafTextureSet>();
const MAX_LEAF_TEX_CACHE = 16;

function parseHexRgb01(hex: string, fb: [number, number, number]): [number, number, number] {
  const c = (hex || '').replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(c)) return fb;
  return [
    parseInt(c.slice(0, 2), 16) / 255,
    parseInt(c.slice(2, 4), 16) / 255,
    parseInt(c.slice(4, 6), 16) / 255,
  ];
}

function lerp3(
  a: [number, number, number],
  b: [number, number, number],
  t: number
): [number, number, number] {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function hash2D(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function smoothNoise2D(x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2D(xi, yi);
  const b = hash2D(xi + 1, yi);
  const c = hash2D(xi, yi + 1);
  const d = hash2D(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export function clearCustomLeafTextureCache(): void {
  LEAF_TEX_CACHE.forEach((set) => {
    set.map.dispose();
    set.normalMap.dispose();
    set.roughnessMap.dispose();
  });
  LEAF_TEX_CACHE.clear();
}

export function getCustomLeafTextures(
  design: CustomLeafDesign,
  maxAnisotropy = 4
): CustomLeafTextureSet {
  const cacheKey = `${design.shaderStyle}_${design.venation}_${design.colorBase}_${design.colorTip}_${design.colorVein}_${design.colorEdge}_${design.colorVariegation}_${(design.glossiness ?? 0.25).toFixed(2)}_${(design.translucency ?? 0.15).toFixed(2)}`;
  const hit = LEAF_TEX_CACHE.get(cacheKey);
  if (hit) {
    LEAF_TEX_CACHE.delete(cacheKey);
    LEAF_TEX_CACHE.set(cacheKey, hit);
    return hit;
  }

  const size = 256;
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext('2d')!;
  const aImg = aCtx.createImageData(size, size);

  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = size;
  normalCanvas.height = size;
  const nCtx = normalCanvas.getContext('2d')!;
  const nImg = nCtx.createImageData(size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);

  const cBase = parseHexRgb01(design.colorBase, [0.12, 0.36, 0.17]);
  const cTip = parseHexRgb01(design.colorTip, [0.4, 0.72, 0.25]);
  const cVein = parseHexRgb01(design.colorVein, [0.64, 0.9, 0.21]);
  const cEdge = parseHexRgb01(design.colorEdge, [0.3, 0.49, 0.06]);
  const cVar = parseHexRgb01(design.colorVariegation, [0.99, 0.95, 0.78]);

  const shader = design.shaderStyle || 'natural_matte';
  const ven = design.venation || 'pinnate';
  const baseRough = THREE.MathUtils.clamp(
    shader === 'velvet_rugose' ? 0.88 : shader === 'glossy_waxy' || shader === 'dewy_droplets' ? 0.16 : 0.62 - (design.glossiness ?? 0.25) * 0.44,
    0.06,
    0.94
  );

  for (let y = 0; y < size; y++) {
    // Canvas y=0 is top; UV v=1 is top -> invert v so base is y=size-1 and tip is y=0
    const v = 1 - y / (size - 1);
    for (let x = 0; x < size; x++) {
      const u = x / (size - 1);
      const du = (u - 0.5) * 2;
      const distMid = Math.abs(du);

      // Compute venation mask & height slope
      let veinStrength = 0;
      let normX = (u < 0.5 ? -1 : 1) * 0.08;
      let normY = 0;

      if (ven === 'parallel') {
        const wave = Math.pow(Math.abs(Math.cos(du * Math.PI * 5.0)), 14);
        veinStrength = wave * 0.75;
        normX = -Math.sin(du * Math.PI * 5.0) * 0.28;
      } else if (ven === 'radial') {
        const dx = u - 0.5;
        const dy = v - 0.5;
        const ang = Math.atan2(dy, dx);
        const rad = Math.hypot(dx, dy);
        veinStrength = Math.pow(Math.abs(Math.cos(ang * 4.5)), 16) * (1 - rad * 0.4);
        normX = Math.cos(ang) * veinStrength * 0.35;
        normY = Math.sin(ang) * veinStrength * 0.35;
      } else if (ven === 'dichotomous') {
        const ang = Math.atan2(du * 0.85, Math.max(0.08, v));
        veinStrength = Math.pow(Math.abs(Math.cos(ang * 14.0)), 16);
        normX = -Math.sin(ang * 14.0) * 0.26;
      } else if (ven === 'palmate') {
        const ang = Math.atan2(du * 0.9, Math.max(0.06, v + 0.05));
        const primary = Math.pow(Math.abs(Math.cos(ang * 4.5)), 20);
        const sec = Math.pow(Math.abs(Math.sin((v - distMid * 0.4) * Math.PI * 9.0)), 10) * 0.45;
        veinStrength = Math.min(1, primary + sec);
        normX = (u < 0.5 ? -1 : 1) * veinStrength * 0.3;
      } else {
        // Pinnate or Rugose Net
        const midrib = Math.exp(-distMid * 22);
        const secFreq = ven === 'rugose_net' ? 12 : 9;
        const secPow = ven === 'rugose_net' ? 6 : 11;
        const secVein = Math.pow(Math.abs(Math.sin((v - distMid * 0.44) * Math.PI * secFreq)), secPow) * (1 - distMid * 0.35);
        const rugoseBump = ven === 'rugose_net' ? (smoothNoise2D(u * 26, v * 26) - 0.5) * 0.35 : 0;
        veinStrength = Math.min(1, midrib + secVein * 0.85);
        normX = (u < 0.5 ? -1 : 1) * (midrib * 0.45 + secVein * 0.32) + rugoseBump;
        normY = Math.cos((v - distMid * 0.44) * Math.PI * secFreq) * (ven === 'rugose_net' ? 0.42 : 0.2) + rugoseBump;
      }

      const cell = (smoothNoise2D(u * 18, v * 18) - 0.5) * 0.1;
      let col = lerp3(cBase, cTip, THREE.MathUtils.clamp(v * 0.92 + cell, 0, 1));
      let rough = baseRough;

      // Apply shader-specific RGB + roughness rules
      if (shader === 'neon_veins') {
        col = lerp3(col, cVein, Math.min(1, veinStrength * 1.15));
      } else if (shader === 'velvet_rugose') {
        col = lerp3(col, cVein, veinStrength * 0.42);
        rough = THREE.MathUtils.clamp(0.84 + smoothNoise2D(u * 38, v * 38) * 0.12, 0.72, 0.96);
      } else if (shader === 'autumn_gradient') {
        const autoWarm = smoothNoise2D(u * 6.5, v * 6.5) * 0.32;
        col = lerp3(col, cEdge, THREE.MathUtils.clamp(Math.pow(distMid, 1.4) * 0.65 + autoWarm, 0, 0.85));
        col = lerp3(col, cVein, veinStrength * 0.35);
      } else if (shader === 'variegated_marble') {
        const marble = smoothNoise2D(u * 5.2 + 1.3, v * 5.2 + 2.7) * 0.65 + smoothNoise2D(u * 13, v * 13) * 0.35;
        const sector = marble > 0.54 ? smoothNoise2D(u * 8, v * 8) : 0;
        if (marble > 0.56 || sector > 0.58) {
          const blend = THREE.MathUtils.clamp((marble - 0.52) * 3.5, 0, 0.94);
          col = lerp3(col, cVar, blend);
        }
        col = lerp3(col, cVein, veinStrength * 0.25);
      } else if (shader === 'polka_spotted') {
        const gx = u * 5.5;
        const gy = v * 6.5;
        const ci = Math.floor(gx);
        const cj = Math.floor(gy);
        const jx = (hash2D(ci, cj) - 0.5) * 0.45 + 0.5;
        const jy = (hash2D(ci + 13, cj + 7) - 0.5) * 0.45 + 0.5;
        const dist = Math.hypot(gx - ci - jx, gy - cj - jy);
        if (dist < 0.22 && hash2D(ci + 5, cj + 19) > 0.34) {
          const mask = THREE.MathUtils.clamp(1 - dist / 0.22, 0, 1);
          col = lerp3(col, cVar, Math.pow(mask, 0.45) * 0.9);
        }
        col = lerp3(col, cVein, veinStrength * 0.28);
      } else if (shader === 'picotee_edge') {
        const rim = THREE.MathUtils.smoothstep(distMid, 0.72, 0.95) + THREE.MathUtils.smoothstep(v, 0.84, 0.98) * 0.8;
        col = lerp3(col, cEdge, Math.min(0.95, rim));
        col = lerp3(col, cVein, veinStrength * 0.32);
      } else if (shader === 'pruinose_frost') {
        const bloom = 0.2 + smoothNoise2D(u * 9, v * 9) * 0.14;
        col = lerp3(col, [0.85, 0.91, 0.94], bloom);
        const tipBlush = THREE.MathUtils.smoothstep(v, 0.74, 0.98);
        col = lerp3(col, cEdge, tipBlush * 0.75);
        rough = 0.72;
      } else if (shader === 'iridescent_tropical') {
        const shift = 0.22 + 0.2 * Math.sin((u + v) * Math.PI * 2);
        col = lerp3(col, [0.1, 0.65, 0.88], shift);
        col = lerp3(col, cVein, veinStrength * 0.35);
        rough = 0.18;
      } else if (shader === 'dewy_droplets') {
        col = lerp3(col, cVein, veinStrength * 0.34);
        const dgx = u * 4.5;
        const dgy = v * 5.5;
        const ci = Math.floor(dgx);
        const cj = Math.floor(dgy);
        const jx = (hash2D(ci + 2, cj + 9) - 0.5) * 0.4 + 0.5;
        const jy = (hash2D(ci + 8, cj + 3) - 0.5) * 0.4 + 0.5;
        const dDist = Math.hypot(dgx - ci - jx, dgy - cj - jy);
        if (dDist < 0.16 && hash2D(ci + 21, cj + 11) > 0.48) {
          rough = 0.04;
          col = lerp3(col, [0.92, 0.98, 1.0], 0.38);
          normX += (dgx - ci - jx) * 2.2;
          normY += (dgy - cj - jy) * 2.2;
        }
      } else {
        col = lerp3(col, cVein, veinStrength * 0.34);
      }

      const pIdx = (y * size + x) * 4;
      aImg.data[pIdx] = Math.round(THREE.MathUtils.clamp(col[0], 0, 1) * 255);
      aImg.data[pIdx + 1] = Math.round(THREE.MathUtils.clamp(col[1], 0, 1) * 255);
      aImg.data[pIdx + 2] = Math.round(THREE.MathUtils.clamp(col[2], 0, 1) * 255);
      aImg.data[pIdx + 3] = 255;

      nImg.data[pIdx] = Math.round(THREE.MathUtils.clamp(normX * 0.5 + 0.5, 0, 1) * 255);
      nImg.data[pIdx + 1] = Math.round(THREE.MathUtils.clamp(normY * 0.5 + 0.5, 0, 1) * 255);
      nImg.data[pIdx + 2] = 236;
      nImg.data[pIdx + 3] = 255;

      const rByte = Math.round(THREE.MathUtils.clamp(rough, 0.04, 0.98) * 255);
      rImg.data[pIdx] = rByte;
      rImg.data[pIdx + 1] = rByte;
      rImg.data[pIdx + 2] = rByte;
      rImg.data[pIdx + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  nCtx.putImageData(nImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;

  const normalMap = new THREE.CanvasTexture(normalCanvas);
  normalMap.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.anisotropy = maxAnisotropy;

  const texSet: CustomLeafTextureSet = { map, normalMap, roughnessMap };
  if (LEAF_TEX_CACHE.size >= MAX_LEAF_TEX_CACHE) {
    const oldestKey = LEAF_TEX_CACHE.keys().next().value;
    if (oldestKey) {
      const old = LEAF_TEX_CACHE.get(oldestKey);
      old?.map.dispose();
      old?.normalMap.dispose();
      old?.roughnessMap.dispose();
      LEAF_TEX_CACHE.delete(oldestKey);
    }
  }
  LEAF_TEX_CACHE.set(cacheKey, texSet);
  return texSet;
}

export function applyCustomLeafMaterialProps(
  mat: THREE.Material,
  design: CustomLeafDesign,
  reliefMult = 1.0
): void {
  const shader = design.shaderStyle || 'natural_matte';
  const gloss = THREE.MathUtils.clamp(design.glossiness ?? 0.25, 0, 1);
  const trans = THREE.MathUtils.clamp(design.translucency ?? 0.15, 0, 1);

  if (mat instanceof THREE.MeshStandardMaterial) {
    mat.roughness = THREE.MathUtils.clamp(
      shader === 'velvet_rugose'
        ? 0.88
        : shader === 'pruinose_frost'
        ? 0.72
        : 0.68 - gloss * 0.56,
      0.08,
      0.94
    );
    const baseLeafNormal = (shader === 'velvet_rugose' ? 0.9 : 0.55) * Math.max(0, reliefMult);
    mat.normalScale.set(baseLeafNormal, baseLeafNormal);
  }

  if (mat instanceof THREE.MeshPhysicalMaterial) {
    mat.clearcoat =
      shader === 'glossy_waxy' || shader === 'dewy_droplets'
        ? Math.max(0.75, gloss)
        : gloss > 0.45
        ? gloss * 0.6
        : 0;
    mat.clearcoatRoughness = shader === 'dewy_droplets' ? 0.08 : 0.16;
    mat.sheen = shader === 'velvet_rugose' || shader === 'pruinose_frost' ? 0.85 : 0.28;
    mat.sheenColor = new THREE.Color(design.colorVein || design.colorTip || '#bbf7d0');
    mat.iridescence = shader === 'iridescent_tropical' ? 0.9 : 0.0;
    mat.iridescenceIOR = 1.42;
    const effTrans =
      shader === 'backlit_translucent'
        ? Math.max(0.55, trans)
        : trans > 0.25
        ? trans * 0.65
        : 0;
    if (effTrans > 0.05 && !mat.transparent) {
      mat.transmission = THREE.MathUtils.clamp(effTrans, 0, 0.78);
      mat.thickness = THREE.MathUtils.clamp(0.25 + (design.thickness || 0) * 1.4, 0.2, 2.2);
      mat.ior = 1.38;
      mat.attenuationColor = new THREE.Color(design.colorTip || design.colorBase);
      mat.attenuationDistance = THREE.MathUtils.lerp(2.2, 0.65, effTrans);
    }
  }
}
