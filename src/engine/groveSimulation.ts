import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  GroveSimulationConfig,
  TreeParams,
  TwigPhyllotaxis,
} from '../types/botany';
import { ensureStandardAttributes } from './foliageGenerator';
import { buildCustomLeafGeometry } from './customLeafBuilder';

export const DEFAULT_GROVE_SIM: GroveSimulationConfig = {
  enabled: false,
  instancedTwigsEnabled: true,
  twigLeafCount: 12,
  twigPhyllotaxis: 'alternate',
  twigScale: 1.15,
  onlyOnTips: false,
  favorBright: 0.55,
  dropWeak: 0.45,
  keepDeadShadedTwigs: true,
  bendByWeight: 0.48,
  shootUpwardLift: 0.55,
};

/**
 * 3D Canopy Light Voxel Grid (The Grove: Favor Bright + Drop Weak):
 * Accumulates foliage/branch shade into a sparse 3D spatial grid and projects
 * overhead sky occlusion downward so growing tips seek open light while shaded
 * interior branches clear out naturally.
 */
export class CanopyLightVoxelGrid {
  private readonly cellSize: number;
  private readonly shadeMap = new Map<string, number>();

  constructor(cellSize = 0.7) {
    this.cellSize = Math.max(0.35, cellSize);
  }

  private key(ix: number, iy: number, iz: number): string {
    return `${ix},${iy},${iz}`;
  }

  private coord(v: number): number {
    return Math.floor(v / this.cellSize);
  }

  /** Registers a branch or foliage cluster as casting local & downward sky shade */
  registerShade(pos: THREE.Vector3, weight = 0.32): void {
    const cx = this.coord(pos.x);
    const cy = this.coord(pos.y);
    const cz = this.coord(pos.z);

    // Local cell & immediate horizontal neighbors
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const horizAtten = dx === 0 && dz === 0 ? 1.0 : 0.42;
        // Cast shade into current cell and 3 layers below (overhead canopy occlusion)
        for (let dy = 0; dy >= -3; dy--) {
          const vertAtten = dy === 0 ? 1.0 : Math.pow(0.68, -dy);
          const k = this.key(cx + dx, cy + dy, cz + dz);
          const prev = this.shadeMap.get(k) ?? 0;
          this.shadeMap.set(k, Math.min(3.0, prev + weight * horizAtten * vertAtten));
        }
      }
    }
  }

  /** Returns normalized sunlight availability at `pos` (1.0 = full open sky, 0.0 = deep shade) */
  sampleLight(pos: THREE.Vector3): number {
    const k = this.key(this.coord(pos.x), this.coord(pos.y), this.coord(pos.z));
    const shade = this.shadeMap.get(k) ?? 0;
    return Math.exp(-shade * 0.95);
  }

  /**
   * Samples local light AND computes the 3D light gradient pointing toward the brightest
   * open sky neighbor (drives The Grove's `Favor Bright` phototropic steering).
   */
  sampleLightAndGradient(pos: THREE.Vector3): {
    light: number;
    brightDir: THREE.Vector3;
  } {
    const step = this.cellSize * 1.15;
    const centerLight = this.sampleLight(pos);

    const lxPos = this.sampleLight(new THREE.Vector3(pos.x + step, pos.y, pos.z));
    const lxNeg = this.sampleLight(new THREE.Vector3(pos.x - step, pos.y, pos.z));
    const lyPos = this.sampleLight(new THREE.Vector3(pos.x, pos.y + step, pos.z));
    const lyNeg = this.sampleLight(new THREE.Vector3(pos.x, pos.y - step, pos.z));
    const lzPos = this.sampleLight(new THREE.Vector3(pos.x, pos.y, pos.z + step));
    const lzNeg = this.sampleLight(new THREE.Vector3(pos.x, pos.y, pos.z - step));

    // Gentle outward radial sky bias so interior shoots naturally seek the outer crown envelope
    const radialOut = new THREE.Vector3(pos.x, 0, pos.z);
    if (radialOut.lengthSq() > 1e-4) radialOut.normalize().multiplyScalar(0.18);

    const brightDir = new THREE.Vector3(
      lxPos - lxNeg + radialOut.x,
      (lyPos - lyNeg) * 1.15 + 0.14,
      lzPos - lzNeg + radialOut.z
    );
    if (brightDir.lengthSq() > 1e-6) {
      brightDir.normalize();
    } else {
      brightDir.set(0, 1, 0);
    }

    return { light: centerLight, brightDir };
  }
}

/**
 * Biomechanical Canopy Weight Simulator (The Grove: Bend by Weight):
 * - Long, slender horizontal branches droop downward proportionally to cantilever load (length^2 / radius).
 * - Young terminal shoots (or distal tip steps) counter-bend upward toward the sky (negative geotropism),
 *   producing the authentic organic S-curve of real trees.
 */
export function computeBendByWeightSteering(
  dir: THREE.Vector3,
  branchLength: number,
  branchRadius: number,
  stepFrac: number,
  isTerminalShoot: boolean,
  bendByWeight: number,
  shootUpwardLift: number
): THREE.Vector3 {
  const steer = new THREE.Vector3();
  if (bendByWeight <= 0.005 && shootUpwardLift <= 0.005) return steer;

  // Horizontal lever factor: vertical leaders feel almost no bending torque; horizontal boughs feel max torque
  const horizFactor = Math.sqrt(Math.max(0, 1.0 - dir.y * dir.y));
  const slenderness = THREE.MathUtils.clamp(
    (branchLength * 0.45) / Math.max(0.025, branchRadius * 14.0),
    0.25,
    2.4
  );

  // Cantilever weight droop peaks along the mid/outer span of supporting boughs
  const droopLoad =
    bendByWeight * horizFactor * slenderness * (0.28 + stepFrac * 0.55) * (isTerminalShoot ? 0.42 : 0.72);
  steer.y -= droopLoad;

  // Young terminal shoots and distal branch tips curve back upward toward the sky
  const tipLiftZone = isTerminalShoot ? 0.55 + stepFrac * 0.45 : Math.max(0, (stepFrac - 0.58) / 0.42);
  if (tipLiftZone > 0.01 && shootUpwardLift > 0.005) {
    steer.y += shootUpwardLift * tipLiftZone * 0.48;
  }

  return steer;
}

/**
 * Builds a single ultra-lightweight curved leaf blade (4 triangles, natural arch + midrib fold)
 * for high-density Modular Instanced Twigs (~140-220 tris per full 12-leaf twig!).
 */
function createLightweightTwigLeafBlade(
  leafLen: number,
  leafWidth: number,
  cMain: THREE.Color,
  cTip: THREE.Color,
  rand: () => number
): THREE.BufferGeometry {
  const hw = leafWidth * 0.5;
  const bendZ = leafLen * (0.14 + rand() * 0.12);
  const foldZ = hw * 0.16;

  // 5-vertex diamond/ovate leaf blade = 4 triangles (base petiole -> left/mid/right -> apex tip)
  const positions = new Float32Array([
    0, 0, 0,                             // 0: petiole base
    -hw, leafLen * 0.44, bendZ * 0.45 - foldZ, // 1: left mid
    0, leafLen * 0.48, bendZ * 0.55 + foldZ,   // 2: center midrib
    hw, leafLen * 0.44, bendZ * 0.45 - foldZ,  // 3: right mid
    0, leafLen, bendZ,                   // 4: leaf apex
  ]);
  const uvs = new Float32Array([
    0.5, 0.0,
    0.0, 0.46,
    0.5, 0.48,
    1.0, 0.46,
    0.5, 1.0,
  ]);
  const indices = [
    0, 2, 1,
    0, 3, 2,
    1, 2, 4,
    2, 3, 4,
  ];

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  // Per-leaflet subtle HSL/luminance shift (±8% olive/dark/bright sprout variation, The Grove Ash style)
  const hueShift = (rand() - 0.5) * 0.055;
  const lumShift = (rand() - 0.5) * 0.16;
  const cBase = cMain.clone().offsetHSL(hueShift, (rand() - 0.5) * 0.08, lumShift * 0.65);
  const cMid = cMain.clone().lerp(cTip, 0.35 + rand() * 0.25).offsetHSL(hueShift * 0.8, 0.02, lumShift * 0.5);
  const cApex = cTip.clone().offsetHSL(hueShift * 0.5, 0.03, lumShift * 0.55);
  const cols = new Float32Array([
    cBase.r, cBase.g, cBase.b,
    cMid.r, cMid.g, cMid.b,
    cMid.r, cMid.g, cMid.b,
    cMid.r, cMid.g, cMid.b,
    cApex.r, cApex.g, cApex.b,
  ]);
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  return ensureStandardAttributes(geo);
}

/**
 * Builds an authentic The Grove Pine Bottle-Brush Twig (`buildPineNeedleBrushTwig`):
 * - ~25cm slender curved woody shoot
 * - 18 to 24 fascicle pairs of ultra-slender pine needles (narrow 3mm x 9cm needle triangles)
 *   spiraling at Golden Angle (137.5°) around the shoot and pitched 35° forward toward the tip
 * - Deep forest green base (#1e3f20) transitioning to fresh lighter new-growth tips (#4d7c3f)
 */
export function buildPineNeedleBrushTwig(
  p: TreeParams,
  pairCount: number,
  twigScale: number,
  rand: () => number
): THREE.BufferGeometry | null {
  const parts: THREE.BufferGeometry[] = [];
  const scale = Math.max(0.45, twigScale * (p.leafScale || 1.0));
  const shootLen = 0.42 * scale;
  const needleLen = 0.14 * scale * THREE.MathUtils.clamp(p.needleLength || 1.0, 0.55, 1.8);
  const needleHalfW = Math.max(0.0045, needleLen * 0.042); // Ultra-slender pine needle profile

  const cWood = new THREE.Color(p.colorTrunk || '#5c3c24').multiplyScalar(0.82);
  const cDeep = new THREE.Color(p.colorLeafMain || '#1e3f20');
  const cFresh = new THREE.Color(p.colorLeafTip || '#4d7c3f');

  // 1. Curved upturned woody pine shoot (gentle J-curve tip)
  const curvePts = [
    new THREE.Vector3(0, -0.04 * scale, 0),
    new THREE.Vector3(0, shootLen * 0.36, 0.015 * scale),
    new THREE.Vector3((rand() - 0.5) * 0.02 * scale, shootLen * 0.72, 0.03 * scale),
    new THREE.Vector3((rand() - 0.5) * 0.025 * scale, shootLen, 0.055 * scale),
  ];
  const shootCurve = new THREE.CatmullRomCurve3(curvePts);
  const stemGeo = new THREE.TubeGeometry(shootCurve, 4, 0.008 * scale, 4, false);
  const stemPos = stemGeo.attributes.position;
  const stemCols = new Float32Array(stemPos.count * 3);
  for (let i = 0; i < stemPos.count; i++) {
    stemCols[i * 3] = cWood.r;
    stemCols[i * 3 + 1] = cWood.g;
    stemCols[i * 3 + 2] = cWood.b;
  }
  stemGeo.setAttribute('color', new THREE.BufferAttribute(stemCols, 3));
  parts.push(ensureStandardAttributes(stemGeo));

  // 2. 18..24 fascicle pairs of fine needles spiraling at 137.5° and pitched 35° forward
  const pairs = Math.max(18, Math.min(24, Math.round(pairCount * 1.45)));
  const totalNeedles = pairs * 2;
  const positions = new Float32Array(totalNeedles * 3 * 3);
  const normals = new Float32Array(totalNeedles * 3 * 3);
  const uvs = new Float32Array(totalNeedles * 3 * 2);
  const colors = new Float32Array(totalNeedles * 3 * 3);

  const v0 = new THREE.Vector3();
  const v1 = new THREE.Vector3();
  const v2 = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const nrm = new THREE.Vector3();
  const mat = new THREE.Matrix4();

  let nIdx = 0;
  for (let i = 0; i < pairs; i++) {
    const t = 0.08 + (i / Math.max(1, pairs - 1)) * 0.90;
    const pt = shootCurve.getPointAt(t);
    const baseYaw = i * 2.39996323 + (rand() - 0.5) * 0.14;
    // Needles taper slightly shorter right at the young bud tip
    const lenHere = needleLen * (0.82 + Math.sin(t * Math.PI * 0.85) * 0.28) * (0.9 + rand() * 0.2);

    // Pair of needles emerging from the same fascicle sheath with slight V-spread
    for (const pairSide of [-1, 1]) {
      const yaw = baseYaw + pairSide * 0.14;
      // 35° forward pitch from shoot axis (0.61 rad) + slight natural jitter
      const pitch = 0.61 + (1 - t) * 0.18 + (rand() - 0.5) * 0.14;

      mat.makeTranslation(pt.x, pt.y, pt.z);
      mat.multiply(new THREE.Matrix4().makeRotationY(yaw));
      mat.multiply(new THREE.Matrix4().makeRotationX(pitch));
      mat.multiply(new THREE.Matrix4().makeRotationZ(pairSide * 0.16));

      v0.set(-needleHalfW, 0, 0).applyMatrix4(mat);
      v1.set(needleHalfW, 0, 0).applyMatrix4(mat);
      v2.set(0, lenHere, lenHere * 0.08).applyMatrix4(mat);

      e1.subVectors(v1, v0);
      e2.subVectors(v2, v0);
      nrm.crossVectors(e1, e2).normalize();
      if (nrm.lengthSq() < 1e-6) nrm.set(0, 1, 0);

      const pOff = nIdx * 9;
      positions[pOff] = v0.x; positions[pOff + 1] = v0.y; positions[pOff + 2] = v0.z;
      positions[pOff + 3] = v1.x; positions[pOff + 4] = v1.y; positions[pOff + 5] = v1.z;
      positions[pOff + 6] = v2.x; positions[pOff + 7] = v2.y; positions[pOff + 8] = v2.z;

      for (let k = 0; k < 3; k++) {
        normals[pOff + k * 3] = nrm.x;
        normals[pOff + k * 3 + 1] = nrm.y;
        normals[pOff + k * 3 + 2] = nrm.z;
      }

      const uvOff = nIdx * 6;
      uvs[uvOff] = 0.3; uvs[uvOff + 1] = 0.0;
      uvs[uvOff + 2] = 0.7; uvs[uvOff + 3] = 0.0;
      uvs[uvOff + 4] = 0.5; uvs[uvOff + 5] = 1.0;

      // Deep pine forest green at base -> fresh lighter green at tip + per-needle HSL jitter
      const hueJ = (rand() - 0.5) * 0.04;
      const lumJ = (rand() - 0.5) * 0.10;
      const cB = cDeep.clone().offsetHSL(hueJ, 0, lumJ * 0.5);
      const cT = cDeep.clone().lerp(cFresh, 0.45 + t * 0.50).offsetHSL(hueJ, 0.02, lumJ * 0.6);

      colors[pOff] = cB.r; colors[pOff + 1] = cB.g; colors[pOff + 2] = cB.b;
      colors[pOff + 3] = cB.r; colors[pOff + 4] = cB.g; colors[pOff + 5] = cB.b;
      colors[pOff + 6] = cT.r; colors[pOff + 7] = cT.g; colors[pOff + 8] = cT.b;
      nIdx++;
    }
  }

  const needlesGeo = new THREE.BufferGeometry();
  needlesGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  needlesGeo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  needlesGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  needlesGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  parts.push(ensureStandardAttributes(needlesGeo));

  const merged = mergeGeometries(parts, false);
  parts.forEach((g) => g.dispose());
  return merged ? ensureStandardAttributes(merged) : null;
}

/**
 * Builds a single pre-assembled Modular Twig Asset (The Grove Instanced Twigs):
 * 1 slender curved woody shoot (attached cleanly at origin 0,0,0) + 8..20 leaves/buds/flowers
 * arranged in authentic botanical phyllotaxis (alternate, opposite, whorled, pinnate_ash, or pine_brush).
 */
export function buildModularTwigAsset(
  p: TreeParams,
  leafCount: number,
  phyllotaxis: TwigPhyllotaxis,
  twigScale: number,
  rand: () => number
): THREE.BufferGeometry | null {
  if (phyllotaxis === 'pine_brush') {
    return buildPineNeedleBrushTwig(p, leafCount, twigScale, rand);
  }
  const parts: THREE.BufferGeometry[] = [];
  const scale = Math.max(0.35, twigScale * (p.leafScale || 1.0) * 0.85);
  const shootLen = 0.72 * scale;

  const cWood = new THREE.Color(p.colorTrunk || '#5c3c24');
  const cMain = new THREE.Color(p.colorLeafMain || '#3f7d32');
  const cTip = new THREE.Color(p.colorLeafTip || '#84cc16');
  const cFlower = new THREE.Color(p.colorFlower || '#f472b6');
  const isFlowering =
    p.foliageType.includes('blossom') ||
    p.foliageType.includes('flower') ||
    p.season === 'spring';

  // 1. Curved tapered woody twig shoot (4-sided lightweight tube, 3 segments = 24 tris)
  const curvePts = [
    new THREE.Vector3(0, -0.04 * scale, 0),
    new THREE.Vector3((rand() - 0.5) * 0.05 * scale, shootLen * 0.35, 0.03 * scale),
    new THREE.Vector3((rand() - 0.5) * 0.08 * scale, shootLen * 0.72, 0.06 * scale),
    new THREE.Vector3((rand() - 0.5) * 0.06 * scale, shootLen, 0.04 * scale),
  ];
  const shootCurve = new THREE.CatmullRomCurve3(curvePts);
  const stemGeo = new THREE.TubeGeometry(shootCurve, 4, 0.011 * scale, 4, false);
  const stemPos = stemGeo.attributes.position;
  const stemCols = new Float32Array(stemPos.count * 3);
  for (let i = 0; i < stemPos.count; i++) {
    const shade = 0.85 + 0.15 * THREE.MathUtils.clamp(stemPos.getY(i) / Math.max(0.1, shootLen), 0, 1);
    stemCols[i * 3] = cWood.r * shade;
    stemCols[i * 3 + 1] = cWood.g * shade;
    stemCols[i * 3 + 2] = cWood.b * shade;
  }
  stemGeo.setAttribute('color', new THREE.BufferAttribute(stemCols, 3));
  parts.push(ensureStandardAttributes(stemGeo));

  // 2. Attach 8..20 leaves/buds along the curved woody shoot (and delicate feathery lateral twiglets when leafCount >= 16!)
  const count = Math.max(6, Math.min(20, Math.round(leafCount)));
  const isFeatheryFineCrown = count >= 16 && phyllotaxis === 'alternate';
  // Smaller, finer botanical leaves when feathery dense twigs are used (authentic Silver Birch / Willow look!)
  const leafBaseLen = (isFeatheryFineCrown ? 0.14 : 0.22) * scale;
  const leafBaseWidth = leafBaseLen * THREE.MathUtils.clamp(p.leafWidthRatio || 0.68, 0.24, 1.35);
  const useCustomLeaf = Boolean(p.customLeaf);

  // Add 2 slender feathery lateral side-shootlets for rich, airy Birch-style twig clouds
  const subShoots: Array<{ curve: THREE.CatmullRomCurve3; leafCount: number }> = [];
  if (isFeatheryFineCrown) {
    for (const side of [-1, 1]) {
      const originT = side < 0 ? 0.34 : 0.52;
      const oPt = shootCurve.getPointAt(originT);
      const sideDirX = side * (0.26 + rand() * 0.12) * scale;
      const sideDirZ = (rand() - 0.5) * 0.16 * scale;
      const subCurve = new THREE.CatmullRomCurve3([
        oPt.clone(),
        oPt.clone().add(new THREE.Vector3(sideDirX * 0.55, 0.16 * scale, sideDirZ * 0.55)),
        oPt.clone().add(new THREE.Vector3(sideDirX, 0.24 * scale, sideDirZ)),
      ]);
      const subStem = new THREE.TubeGeometry(subCurve, 3, 0.0055 * scale, 3, false);
      const sPos = subStem.attributes.position;
      const sCols = new Float32Array(sPos.count * 3);
      for (let k = 0; k < sPos.count; k++) {
        sCols[k * 3] = cWood.r * 0.9;
        sCols[k * 3 + 1] = cWood.g * 0.9;
        sCols[k * 3 + 2] = cWood.b * 0.9;
      }
      subStem.setAttribute('color', new THREE.BufferAttribute(sCols, 3));
      parts.push(ensureStandardAttributes(subStem));
      subShoots.push({ curve: subCurve, leafCount: 7 });
    }
  }

  const buildOneLeaf = (sizeMult: number, isBlossom: boolean, narrowRatio = 1.0): THREE.BufferGeometry => {
    if (useCustomLeaf && p.customLeaf && !isBlossom) {
      const cg = buildCustomLeafGeometry(p.customLeaf, 0.22 * scale * sizeMult, 'low', rand);
      return ensureStandardAttributes(cg);
    }
    if (isBlossom && p.foliageType.includes('blossom')) {
      const blossomParts: THREE.BufferGeometry[] = [];
      const petalC2 = cFlower.clone().lerp(new THREE.Color('#ffffff'), 0.45);
      for (let pk = 0; pk < 3; pk++) {
        const pet = createLightweightTwigLeafBlade(
          leafBaseLen * sizeMult * 0.72,
          leafBaseWidth * sizeMult * 0.95,
          cFlower,
          petalC2,
          rand
        );
        pet.rotateY((pk / 3) * Math.PI * 2);
        pet.rotateX(0.45);
        blossomParts.push(pet);
      }
      const mergedB = mergeGeometries(blossomParts, false);
      blossomParts.forEach((g) => g.dispose());
      if (mergedB) return ensureStandardAttributes(mergedB);
    }
    const c1 = isBlossom ? cFlower : cMain;
    const c2 = isBlossom ? new THREE.Color('#fff5f7') : cTip;
    return createLightweightTwigLeafBlade(
      leafBaseLen * sizeMult * (isBlossom ? 0.62 : 1.0),
      leafBaseWidth * sizeMult * narrowRatio * (isBlossom ? 1.15 : 1.0),
      c1,
      c2,
      rand
    );
  };

  for (let i = 0; i < count; i++) {
    let tAlong: number;
    let yaw: number;
    let pitch: number;
    let roll = (rand() - 0.5) * 0.32;
    let narrowRatio = 1.0;

    if (phyllotaxis === 'pinnate_ash') {
      // Compuesta Pinnada estilo Fresno (Fraxinus — The Grove Ash):
      // Slender elongated opposite lanceolate leaflets fanning horizontally with airy sky gaps
      const pairIdx = Math.floor(i / 2);
      const pairCount = Math.max(1, Math.ceil(count / 2));
      tAlong = 0.14 + (pairIdx / pairCount) * 0.80;
      const side = i % 2 === 0 ? -1 : 1;
      yaw = side * (Math.PI * 0.44 + (rand() - 0.5) * 0.12);
      pitch = 0.92 + (rand() - 0.5) * 0.18;
      roll = side * (0.28 + (rand() - 0.5) * 0.14);
      narrowRatio = 0.44;
    } else if (phyllotaxis === 'opposite') {
      const pairIdx = Math.floor(i / 2);
      const pairCount = Math.max(1, Math.ceil(count / 2));
      tAlong = 0.14 + (pairIdx / pairCount) * 0.82;
      const side = i % 2 === 0 ? 0 : Math.PI;
      yaw = side + (pairIdx % 2) * (Math.PI * 0.5) + (rand() - 0.5) * 0.22;
      pitch = 0.58 + (1 - tAlong) * 0.35 + (rand() - 0.5) * 0.16;
    } else if (phyllotaxis === 'whorled') {
      const whorlIdx = Math.floor(i / 3);
      const whorlCount = Math.max(1, Math.ceil(count / 3));
      tAlong = 0.16 + (whorlIdx / whorlCount) * 0.80;
      yaw = ((i % 3) / 3) * Math.PI * 2 + whorlIdx * 0.7 + (rand() - 0.5) * 0.18;
      pitch = 0.62 + (1 - tAlong) * 0.32;
    } else {
      // Alternate spiral phyllotaxis (Golden Angle 137.5°)
      tAlong = 0.12 + (i / Math.max(1, count - 1)) * 0.86;
      yaw = i * 2.39996323 + (rand() - 0.5) * 0.24;
      pitch = 0.52 + (1 - tAlong) * 0.38 + (rand() - 0.5) * 0.18;
    }

    const pt = shootCurve.getPointAt(THREE.MathUtils.clamp(tAlong, 0.05, 0.99));
    // Leaves are largest in mid-shoot and smaller young buds near apex
    const sizeProfile = 0.65 + Math.sin(tAlong * Math.PI) * 0.48;
    const isBlossom = isFlowering && i % 4 === 2 && tAlong > 0.35;
    const leafGeo = buildOneLeaf(sizeProfile * (0.88 + rand() * 0.24), isBlossom, narrowRatio);

    const m = new THREE.Matrix4();
    m.makeTranslation(pt.x, pt.y, pt.z);
    m.multiply(new THREE.Matrix4().makeRotationY(yaw));
    m.multiply(new THREE.Matrix4().makeRotationX(pitch));
    m.multiply(new THREE.Matrix4().makeRotationZ(roll));
    leafGeo.applyMatrix4(m);
    parts.push(leafGeo);
  }

  // Populate feathery lateral shootlets with delicate tiny outer leaves
  for (const sub of subShoots) {
    for (let si = 0; si < sub.leafCount; si++) {
      const st = 0.18 + (si / Math.max(1, sub.leafCount - 1)) * 0.80;
      const spt = sub.curve.getPointAt(st);
      const sLeaf = buildOneLeaf((0.72 + Math.sin(st * Math.PI) * 0.35) * (0.86 + rand() * 0.28), false, 0.92);
      const sm = new THREE.Matrix4();
      sm.makeTranslation(spt.x, spt.y, spt.z);
      sm.multiply(new THREE.Matrix4().makeRotationY(si * 2.39996323 + rand() * 0.4));
      sm.multiply(new THREE.Matrix4().makeRotationX(0.45 + rand() * 0.55));
      sm.multiply(new THREE.Matrix4().makeRotationZ((rand() - 0.5) * 0.45));
      sLeaf.applyMatrix4(sm);
      parts.push(sLeaf);
    }
  }

  // Terminal apical bud leaf at exact tip of shoot
  const tipPt = shootCurve.getPointAt(1.0);
  const tipLeaf = buildOneLeaf(0.76, false, phyllotaxis === 'pinnate_ash' ? 0.44 : 1.0);
  tipLeaf.rotateX(0.18);
  tipLeaf.translate(tipPt.x, tipPt.y, tipPt.z);
  parts.push(tipLeaf);

  const merged = mergeGeometries(parts, false);
  parts.forEach((g) => g.dispose());
  return merged ? ensureStandardAttributes(merged) : null;
}

/**
 * Pre-builds 3 organic variants of the Modular Twig Asset for fast instancing across the crown.
 */
export function buildModularTwigVariants(
  p: TreeParams,
  sim: GroveSimulationConfig,
  rand: () => number
): THREE.BufferGeometry[] {
  const variants: THREE.BufferGeometry[] = [];
  for (let v = 0; v < 3; v++) {
    const twig = buildModularTwigAsset(
      p,
      sim.twigLeafCount ?? 12,
      sim.twigPhyllotaxis ?? 'alternate',
      sim.twigScale ?? 1.15,
      rand
    );
    if (twig) variants.push(twig);
  }
  return variants;
}
