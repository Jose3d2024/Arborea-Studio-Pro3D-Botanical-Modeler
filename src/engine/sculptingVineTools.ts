import * as THREE from 'three';
import {
  FreehandSplinePoint,
  IvyLeafShape,
  PolygonLOD,
  ProceduralVineStyle,
  TreeParams,
  TrimmedPruneSphere,
  VineFlowerType,
} from '../types/botany';
import {
  VINE_FLOWER_TYPE_META,
  buildOrganicDeformedVineTube,
  buildSculptedVineFlower,
  buildSculptedVineLeaf,
} from './vineBotanyPrimitives';

export interface TrunkSplinePreset {
  id: string;
  label: string;
  icon: string;
  description: string;
  points: FreehandSplinePoint[];
}

/**
 * Curated Freehand Spline Presets for classic bonsai and expressive trunk silhouettes.
 */
export const FREEHAND_SPLINE_PRESETS: TrunkSplinePreset[] = [
  {
    id: 'natural_straight',
    label: 'Recto Natural',
    icon: '⬆️',
    description: 'Crecimiento vertical estándar sin deformación de spline.',
    points: [],
  },
  {
    id: 'moyogi_bonsai_s',
    label: 'Curva S Moyogi',
    icon: '〰️',
    description: 'Doble curva orgánica estilo bonsái informal vertical.',
    points: [
      { x: 0.0, y: 0.0, z: 0.0 },
      { x: -0.18, y: 0.28, z: 0.06 },
      { x: 0.22, y: 0.62, z: -0.08 },
      { x: 0.04, y: 1.0, z: 0.02 },
    ],
  },
  {
    id: 'windswept_fukinagashi',
    label: 'Azotado por Viento',
    icon: '🌬️',
    description: 'Tronco y copa inclinados dramáticamente por viento costero.',
    points: [
      { x: 0.0, y: 0.0, z: 0.0 },
      { x: 0.14, y: 0.3, z: 0.04 },
      { x: 0.38, y: 0.65, z: 0.08 },
      { x: 0.62, y: 1.0, z: 0.12 },
    ],
  },
  {
    id: 'literati_bunjin',
    label: 'Literati Escultural',
    icon: '🎋',
    description: 'Tallo esbelto con quiebre ascendente y caída dramática.',
    points: [
      { x: 0.0, y: 0.0, z: 0.0 },
      { x: 0.24, y: 0.32, z: -0.1 },
      { x: -0.26, y: 0.68, z: 0.12 },
      { x: 0.12, y: 1.0, z: 0.0 },
    ],
  },
  {
    id: 'semi_cascade_han_kengai',
    label: 'Semi-Cascada',
    icon: '🌊',
    description: 'Elevación basal seguida de arco inclinado sobre acantilado.',
    points: [
      { x: 0.0, y: 0.0, z: 0.0 },
      { x: -0.12, y: 0.35, z: 0.08 },
      { x: 0.26, y: 0.64, z: 0.14 },
      { x: 0.54, y: 0.82, z: 0.18 },
    ],
  },
];

function computeGeoBoundsAndCenter(geo: THREE.BufferGeometry): {
  center: THREE.Vector3;
  minY: number;
  maxY: number;
  radius: number;
} {
  geo.computeBoundingBox();
  const bb = geo.boundingBox || new THREE.Box3();
  const center = new THREE.Vector3();
  bb.getCenter(center);
  const size = new THREE.Vector3();
  bb.getSize(size);
  return {
    center,
    minY: bb.min.y,
    maxY: bb.max.y,
    radius: Math.max(0.05, size.length() * 0.5),
  };
}

/**
 * 1. INTERACTIVE FREEHAND TRUNK SPLINE:
 * Deforms both trunk/branch and foliage geometries along a custom 3D spline
 * drawn directly in the 3D viewport (or chosen from presets).
 */
export function applyFreehandSplineDeformation(
  trunkGeos: THREE.BufferGeometry[],
  foliageGeos: THREE.BufferGeometry[],
  pts: FreehandSplinePoint[] | undefined,
  treeHeight: number
): void {
  if (!pts || pts.length < 2) return;

  const H = Math.max(1.5, treeHeight);
  const sorted = [...pts].sort((a, b) => a.y - b.y);
  // Ensure base starts near (0,0,0) so roots stay anchored to the ground disk
  if (sorted[0].y > 0.05) {
    sorted.unshift({ x: 0, y: 0, z: 0 });
  } else {
    sorted[0] = { x: 0, y: 0, z: 0 };
  }

  const worldPts = sorted.map(
    (p) => new THREE.Vector3(p.x * H, THREE.MathUtils.clamp(p.y, 0, 1.2) * H, p.z * H)
  );
  const curve = new THREE.CatmullRomCurve3(worldPts, false, 'centripetal', 0.5);
  const upVec = new THREE.Vector3(0, 1, 0);

  const deformGeometry = (geo: THREE.BufferGeometry) => {
    const pos = geo.attributes.position;
    if (!pos) return;
    const norm = geo.attributes.normal;
    const v = new THREE.Vector3();
    const n = new THREE.Vector3();
    const q = new THREE.Quaternion();

    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const t = THREE.MathUtils.clamp(v.y / H, 0, 1);
      // Smoothly ramp spline influence while letting emergent root collar joints tilt cleanly with the base lean
      const baseRamp = THREE.MathUtils.smoothstep(t, 0.0, 0.12);
      const collarFollow = v.y > 0.005 ? Math.min(0.65, (v.y / (H * 0.08)) * 0.65) : 0;
      const influence = Math.max(baseRamp, collarFollow);
      if (influence <= 0.0001) continue;

      const spinePt = curve.getPointAt(t);
      const tangent = curve.getTangentAt(t).normalize();
      q.setFromUnitVectors(upVec, tangent);

      const localOffset = new THREE.Vector3(v.x, 0, v.z);
      localOffset.applyQuaternion(q);

      const targetX = spinePt.x + localOffset.x;
      const targetY = THREE.MathUtils.lerp(v.y, spinePt.y + localOffset.y, 0.72);
      const targetZ = spinePt.z + localOffset.z;

      pos.setXYZ(
        i,
        THREE.MathUtils.lerp(v.x, targetX, influence),
        THREE.MathUtils.lerp(v.y, targetY, influence),
        THREE.MathUtils.lerp(v.z, targetZ, influence)
      );

      if (norm) {
        n.fromBufferAttribute(norm, i);
        n.applyQuaternion(q).normalize();
        norm.setXYZ(i, n.x, n.y, n.z);
      }
    }
    pos.needsUpdate = true;
    if (norm) norm.needsUpdate = true;
  };

  trunkGeos.forEach(deformGeometry);
  foliageGeos.forEach(deformGeometry);
}

/**
 * 2. INTERACTIVE TRIM BRUSH & SOLAR SHADE PRUNING:
 * - Filters or scales down foliage clusters and outer branches that intersect the user's
 *   interactive 3D Trim Brush spheres (`trimmedPruneSpheres`).
 * - Applies Shade Pruning (`shadePruning`: 0..0.85) by culling interior/lower
 *   occluded foliage clusters that receive low simulated sunlight, opening up the inner
 *   branch structure and optimizing polygon counts.
 */
export function applyPruningAndShadeCulling(
  trunkGeos: THREE.BufferGeometry[],
  foliageGeos: THREE.BufferGeometry[],
  p: TreeParams,
  rand: () => number
): {
  prunedTrunkGeos: THREE.BufferGeometry[];
  prunedFoliageGeos: THREE.BufferGeometry[];
} {
  const trimSpheres: TrimmedPruneSphere[] = p.trimmedPruneSpheres || [];
  const shadePrune = THREE.MathUtils.clamp(p.shadePruning ?? 0, 0, 0.88);
  const brokenRatio = THREE.MathUtils.clamp(p.brokenDeadBranches ?? 0, 0, 0.75);

  if (trimSpheres.length === 0 && shadePrune <= 0.01 && brokenRatio <= 0.01) {
    return { prunedTrunkGeos: trunkGeos, prunedFoliageGeos: foliageGeos };
  }

  const crownBox = new THREE.Box3();
  const foliageBounds = foliageGeos.map((g) => {
    const info = computeGeoBoundsAndCenter(g);
    crownBox.expandByPoint(info.center);
    return { geo: g, ...info };
  });

  const crownCenter = new THREE.Vector3(0, p.height * 0.62, 0);
  if (!crownBox.isEmpty()) {
    crownBox.getCenter(crownCenter);
  }
  const crownSize = new THREE.Vector3();
  crownBox.getSize(crownSize);
  const crownRadius = Math.max(0.6, Math.max(crownSize.x, crownSize.y, crownSize.z) * 0.5);

  const elevRad = THREE.MathUtils.degToRad(p.sunElevation ?? 52);
  const azimRad = THREE.MathUtils.degToRad(p.sunAzimuth ?? 45);
  const sunDir = new THREE.Vector3(
    Math.cos(elevRad) * Math.cos(azimRad),
    Math.sin(elevRad),
    Math.cos(elevRad) * Math.sin(azimRad)
  ).normalize();

  const keptFoliage: THREE.BufferGeometry[] = [];
  for (let idx = 0; idx < foliageBounds.length; idx++) {
    const item = foliageBounds[idx];
    const c = item.center;

    let trimmedOut = false;
    for (const sp of trimSpheres) {
      const dist = Math.hypot(c.x - sp.x, c.y - sp.y, c.z - sp.z);
      if (dist <= sp.r) {
        trimmedOut = true;
        break;
      } else if (dist <= sp.r * 1.35) {
        const shrink = THREE.MathUtils.clamp((dist - sp.r) / (sp.r * 0.35), 0.35, 1.0);
        item.geo.translate(-c.x, -c.y, -c.z);
        item.geo.scale(shrink, shrink, shrink);
        item.geo.translate(c.x, c.y, c.z);
      }
    }
    if (trimmedOut) {
      item.geo.dispose();
      continue;
    }

    // Deadwood / broken branch stripping (exposes bare branches)
    if (brokenRatio > 0.01 && foliageBounds.length > 4) {
      const hash = Math.abs(Math.sin(idx * 12.9898 + p.seed * 0.1) * 43758.5453) % 1;
      const isLowerOrOuter = c.y < crownCenter.y + crownRadius * 0.25;
      if (isLowerOrOuter && hash < brokenRatio * 0.72) {
        item.geo.dispose();
        continue;
      }
    }

    // Interior & underside solar shade culling
    if (shadePrune > 0.01 && foliageBounds.length > 5) {
      const relVec = c.clone().sub(crownCenter);
      const radialDistFrac = relVec.length() / crownRadius;
      const dirFromCenter = relVec.lengthSq() > 0.0001 ? relVec.clone().normalize() : new THREE.Vector3(0, 1, 0);
      const sunDot = dirFromCenter.dot(sunDir);
      const lightExposure = THREE.MathUtils.clamp(radialDistFrac * 0.65 + (sunDot * 0.5 + 0.5) * 0.45, 0, 1.2);
      const shadeFactor = 1.0 - lightExposure;

      const hash = Math.abs(Math.sin(idx * 78.233 + p.seed * 0.07) * 43758.5453) % 1;
      if (radialDistFrac < 0.78 && shadeFactor > 1.0 - shadePrune * 0.92 && hash < shadePrune * 1.15) {
        item.geo.dispose();
        continue;
      }
    }

    keptFoliage.push(item.geo);
  }

  // Allow Trim Brush to prune outer fine twigs (keep main trunk segments intact)
  const keptTrunk: THREE.BufferGeometry[] = [];
  if (trimSpheres.length > 0 && trunkGeos.length > 3) {
    for (let i = 0; i < trunkGeos.length; i++) {
      const g = trunkGeos[i];
      const info = computeGeoBoundsAndCenter(g);
      if (info.minY < p.height * 0.32) {
        keptTrunk.push(g);
        continue;
      }
      let cutBranch = false;
      for (const sp of trimSpheres) {
        const dist = Math.hypot(info.center.x - sp.x, info.center.y - sp.y, info.center.z - sp.z);
        if (dist <= sp.r * 0.78) {
          cutBranch = true;
          break;
        }
      }
      if (cutBranch) {
        g.dispose();
      } else {
        keptTrunk.push(g);
      }
    }
  } else {
    keptTrunk.push(...trunkGeos);
  }

  void rand;
  return { prunedTrunkGeos: keptTrunk, prunedFoliageGeos: keptFoliage };
}

/**
 * 3. PROCEDURAL PHYSICS-BASED VINE & AERIAL ROOT GENERATOR:
 * Generates climbing, wrapping, and catenary-hanging lianas, gnarled banyan aerial roots,
 * 11 sculpted vine leaf species, and 8 coexisting multi-part 3D flowers.
 * Uses a 3-variant geometry template cache + safe polygon caps for responsive live editing.
 */
export function generatePhysicsVines(
  trunkGeos: THREE.BufferGeometry[],
  foliageGeos: THREE.BufferGeometry[],
  p: TreeParams,
  rand: () => number,
  lod: PolygonLOD = 'medium'
): {
  vineStemGeos: THREE.BufferGeometry[];
  vineLeafGeos: THREE.BufferGeometry[];
  vineFlowerGeos: THREE.BufferGeometry[];
} {
  const vineStemGeos: THREE.BufferGeometry[] = [];
  const vineLeafGeos: THREE.BufferGeometry[] = [];
  const vineFlowerGeos: THREE.BufferGeometry[] = [];

  if (!p.vineEnabled) {
    return { vineStemGeos, vineLeafGeos, vineFlowerGeos };
  }

  const style: ProceduralVineStyle = p.vineStyle || 'climbing_ivy';
  const vineCount = THREE.MathUtils.clamp(Math.round(p.vineCount ?? 6), 2, 18);
  const gravityDroop = THREE.MathUtils.clamp(p.vineGravityDroop ?? 0.65, 0.0, 1.5);
  const adhesion = THREE.MathUtils.clamp(p.vineTrunkAdhesion ?? 0.78, 0.1, 1.0);
  const leafDens = THREE.MathUtils.clamp(p.vineFoliageDensity ?? 0.85, 0.0, 1.5);
  const leafScaleMult = THREE.MathUtils.clamp(p.vineLeafScale ?? 1.0, 0.35, 2.2);
  const deform = THREE.MathUtils.clamp(p.vineRootDeformation ?? 0.8, 0.0, 1.5);
  const H = Math.max(1.8, p.height);
  const R = Math.max(0.12, p.radius);

  const SLICE_N = 12;
  const sliceCenters: THREE.Vector3[] = new Array(SLICE_N)
    .fill(null)
    .map((_, i) => new THREE.Vector3(0, (i / (SLICE_N - 1)) * H * 0.78, 0));
  const sliceRadii: number[] = new Array(SLICE_N)
    .fill(0)
    .map((_, i) => R * THREE.MathUtils.lerp(1.08, 0.38, i / (SLICE_N - 1)));
  const sliceCounts: number[] = new Array(SLICE_N).fill(0);

  for (const tg of trunkGeos) {
    const pos = tg.attributes.position;
    if (!pos) continue;
    const step = Math.max(1, Math.floor(pos.count / 80));
    for (let i = 0; i < pos.count; i += step) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      if (y < 0 || y > H * 0.85) continue;
      const sIdx = Math.min(SLICE_N - 1, Math.max(0, Math.floor((y / (H * 0.82)) * SLICE_N)));
      if (sliceCounts[sIdx] === 0) {
        sliceCenters[sIdx].set(x, y, z);
      } else {
        sliceCenters[sIdx].x += x;
        sliceCenters[sIdx].y += y;
        sliceCenters[sIdx].z += z;
      }
      sliceCounts[sIdx]++;
    }
  }
  for (let s = 0; s < SLICE_N; s++) {
    if (sliceCounts[s] > 0) {
      sliceCenters[s].divideScalar(sliceCounts[s]);
    } else if (s > 0) {
      sliceCenters[s].copy(sliceCenters[s - 1]);
      sliceCenters[s].y = (s / (SLICE_N - 1)) * H * 0.78;
    }
  }

  const canopyAnchors: THREE.Vector3[] = [];
  for (const fg of foliageGeos) {
    const info = computeGeoBoundsAndCenter(fg);
    if (info.center.y > H * 0.3) {
      canopyAnchors.push(info.center.clone());
    }
  }
  if (canopyAnchors.length < 4) {
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      const dist = H * 0.25;
      canopyAnchors.push(
        sliceCenters[SLICE_N - 1]
          .clone()
          .add(new THREE.Vector3(Math.cos(a) * dist, H * 0.08, Math.sin(a) * dist))
      );
    }
  }

  const stemBaseHex =
    p.vineStemColor || (style === 'strangler_banyan_web' ? '#5c4028' : '#4a3a26');
  const stemSecHex =
    p.vineStemSecondaryColor || (style === 'strangler_banyan_web' ? '#3d5a2b' : '#354f24');

  const leafBaseHex = p.vineColor || '#2d6a3e';
  const leafTipHex =
    p.vineLeafTipColor ||
    '#' + new THREE.Color(leafBaseHex).offsetHSL(0.03, 0.08, 0.16).getHexString();

  const leafShape: IvyLeafShape =
    p.vineLeafShape ||
    (style === 'strangler_banyan_web'
      ? 'monstera_fenestrated'
      : style === 'hanging_catenary_lianas'
      ? 'heart_cordate'
      : style === 'flowering_wisteria_vines'
      ? 'jasmine_compound'
      : 'english_ivy_5lobe');

  const flowerType: VineFlowerType =
    p.vineFlowerType !== undefined
      ? p.vineFlowerType
      : style === 'flowering_wisteria_vines'
      ? 'wisteria_raceme'
      : 'none';
  const flowerDens = THREE.MathUtils.clamp(p.vineFlowerDensity ?? 0.65, 0.0, 1.5);
  const flowerScaleMult = THREE.MathUtils.clamp(p.vineFlowerScale ?? 1.0, 0.35, 2.2);
  const flowerPetalHex =
    p.vineFlowerColor || VINE_FLOWER_TYPE_META[flowerType].defaultPetal;
  const flowerCenterHex =
    p.vineFlowerCenterColor || VINE_FLOWER_TYPE_META[flowerType].defaultCenter;

  const isGravityFlower =
    flowerType === 'wisteria_raceme' || flowerType === 'orchid_cascade';

  const tubularSegs = lod === 'low' ? 14 : 22;
  const radialSegs = lod === 'low' ? 5 : 7;

  // Build 3-variant template caches ONCE before the loop to eliminate per-leaf / per-flower lag
  const leafTemplates: THREE.BufferGeometry[] = [];
  if (leafShape !== 'none' && leafDens > 0.05) {
    for (let i = 0; i < 3; i++) {
      leafTemplates.push(buildSculptedVineLeaf(leafShape, leafBaseHex, leafTipHex, lod, rand));
    }
  }
  const flowerTemplates: THREE.BufferGeometry[] = [];
  if (flowerType !== 'none' && flowerDens > 0.05) {
    for (let i = 0; i < 3; i++) {
      flowerTemplates.push(
        buildSculptedVineFlower(flowerType, flowerPetalHex, flowerCenterHex, leafBaseHex, lod, rand)
      );
    }
  }

  const MAX_VINE_LEAVES = 220;
  const MAX_VINE_FLOWERS = 95;
  let totalLeavesAdded = 0;
  let totalFlowersAdded = 0;

  const leafRight = new THREE.Vector3();
  const leafUp = new THREE.Vector3();
  const leafForward = new THREE.Vector3();
  const rotMat = new THREE.Matrix4();

  const orientAndAddLeaf = (
    pos: THREE.Vector3,
    tangent: THREE.Vector3,
    outDir: THREE.Vector3,
    scale: number,
    variantIdx: number
  ) => {
    if (leafTemplates.length === 0 || totalLeavesAdded >= MAX_VINE_LEAVES) return;
    const leafGeo = leafTemplates[variantIdx % leafTemplates.length].clone();
    leafGeo.scale(scale, scale, scale);

    leafForward
      .copy(outDir)
      .multiplyScalar(0.85)
      .addScaledVector(tangent, 0.25);
    leafForward.y -= 0.22;
    if (leafForward.lengthSq() < 1e-4) leafForward.set(1, -0.2, 0);
    leafForward.normalize();

    leafUp.set(0, 1, 0).addScaledVector(outDir, 0.32).normalize();
    leafRight.crossVectors(leafUp, leafForward).normalize();
    if (leafRight.lengthSq() < 1e-4) leafRight.set(1, 0, 0);
    leafUp.crossVectors(leafForward, leafRight).normalize();

    rotMat.makeBasis(leafRight, leafUp, leafForward);
    leafGeo.applyMatrix4(rotMat);
    leafGeo.translate(pos.x, pos.y, pos.z);
    vineLeafGeos.push(leafGeo);
    totalLeavesAdded++;
  };

  const orientAndAddFlower = (
    pos: THREE.Vector3,
    outDir: THREE.Vector3,
    scale: number,
    variantIdx: number
  ) => {
    if (flowerTemplates.length === 0 || totalFlowersAdded >= MAX_VINE_FLOWERS) return;
    const fGeo = flowerTemplates[variantIdx % flowerTemplates.length].clone();
    fGeo.scale(scale, scale, scale);

    if (isGravityFlower) {
      fGeo.rotateY(rand() * Math.PI * 2);
      fGeo.rotateZ((rand() - 0.5) * 0.22);
      fGeo.rotateX((rand() - 0.5) * 0.22);
    } else {
      const aimDir = outDir
        .clone()
        .add(new THREE.Vector3(0, 0.32, 0))
        .normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), aimDir);
      fGeo.applyQuaternion(q);
    }
    fGeo.translate(pos.x, pos.y, pos.z);
    vineFlowerGeos.push(fGeo);
    totalFlowersAdded++;
  };

  for (let v = 0; v < vineCount; v++) {
    const baseAngle = (v / vineCount) * Math.PI * 2 + rand() * 0.45;
    const climbTurns = THREE.MathUtils.lerp(0.65, 2.35, adhesion) * (v % 2 === 0 ? 1 : -1);
    const climbPts: THREE.Vector3[] = [];

    const maxClimbSlice =
      style === 'strangler_banyan_web'
        ? SLICE_N - 1
        : Math.max(5, Math.min(SLICE_N - 1, Math.floor(SLICE_N * (0.65 + (v % 3) * 0.15))));

    // Smooth dense helical climb wrapping organically around the trunk (eliminates coarse angular polygons)
    const climbSteps = Math.max(28, Math.round(maxClimbSlice * 4));
    for (let k = 0; k <= climbSteps; k++) {
      const u = k / climbSteps;
      const sExact = u * maxClimbSlice;
      const s0 = Math.min(SLICE_N - 1, Math.floor(sExact));
      const s1 = Math.min(SLICE_N - 1, s0 + 1);
      const sFrac = sExact - s0;

      const center = new THREE.Vector3().lerpVectors(sliceCenters[s0], sliceCenters[s1], sFrac);
      const baseRad = THREE.MathUtils.lerp(sliceRadii[s0], sliceRadii[s1], sFrac);
      const flareOut = sExact === 0 ? 1.48 - adhesion * 0.32 : 1.02 + (1 - adhesion) * 0.44;
      const rad = baseRad * flareOut + 0.018;
      const ang = baseAngle + u * climbTurns * Math.PI * 2;

      // Subtle organic botanical undulation
      const wobble = Math.sin(u * 9.5 + v * 1.7) * 0.012 * deform;
      climbPts.push(
        new THREE.Vector3(
          center.x + Math.cos(ang) * (rad + wobble),
          k === 0 ? -0.02 : center.y,
          center.z + Math.sin(ang) * (rad + wobble)
        )
      );
    }

    const targetAnchor = canopyAnchors[v % canopyAnchors.length];
    const topTrunkPt = climbPts[climbPts.length - 1].clone();

    const mainRadBase =
      style === 'strangler_banyan_web'
        ? R * 0.21
        : style === 'hanging_catenary_lianas'
        ? R * 0.115
        : R * 0.088;
    const mainRadTip =
      style === 'strangler_banyan_web' ? R * 0.12 : mainRadBase * 0.34;

    if (style === 'hanging_catenary_lianas' || style === 'flowering_wisteria_vines') {
      const sagBridge = gravityDroop * H * 0.12;
      for (let k = 1; k <= 4; k++) {
        const t = k / 4;
        const pMid = topTrunkPt.clone().lerp(targetAnchor, t);
        pMid.y -= sagBridge * 4 * t * (1 - t);
        climbPts.push(pMid);
      }
      const dropLen = H * THREE.MathUtils.lerp(0.18, 0.52, gravityDroop * 0.65) * (0.75 + rand() * 0.45);
      const swayX = (rand() - 0.5) * 0.22;
      const swayZ = (rand() - 0.5) * 0.22;
      for (let k = 1; k <= 3; k++) {
        const df = k / 3;
        climbPts.push(
          targetAnchor
            .clone()
            .add(
              new THREE.Vector3(
                swayX * df + Math.sin(df * 4.5 + v) * 0.05 * deform,
                -dropLen * df,
                swayZ * df + Math.cos(df * 4.2 + v) * 0.05 * deform
              )
            )
        );
      }
    } else if (style === 'strangler_banyan_web') {
      const dropStart = topTrunkPt.clone().lerp(targetAnchor, 0.68);
      climbPts.push(dropStart);

      const reachesGround = v % 2 === 0 || gravityDroop > 0.25;
      const endY = reachesGround ? -0.03 : Math.max(0.25, dropStart.y * (1 - gravityDroop * 0.55));
      const rootSteps = 6;
      const propPts: THREE.Vector3[] = [dropStart.clone()];
      for (let rs = 1; rs <= rootSteps; rs++) {
        const rf = rs / rootSteps;
        const targetX = THREE.MathUtils.lerp(dropStart.x, dropStart.x * 1.12, rf);
        const targetZ = THREE.MathUtils.lerp(dropStart.z, dropStart.z * 1.12, rf);
        const gnarlAmp = R * (0.35 + deform * 0.55) * Math.sin(rf * Math.PI);
        propPts.push(
          new THREE.Vector3(
            targetX + Math.sin(rf * 7.2 + v * 1.7) * gnarlAmp,
            THREE.MathUtils.lerp(dropStart.y, endY, rf),
            targetZ + Math.cos(rf * 6.5 + v * 2.1) * gnarlAmp
          )
        );
      }

      vineStemGeos.push(
        buildOrganicDeformedVineTube(propPts, {
          rStart: mainRadTip * 1.05,
          rEnd: reachesGround ? mainRadBase * 0.85 : mainRadTip * 0.55,
          tubularSegs: 14,
          radialSegs,
          deformation: Math.max(0.55, deform * 1.18),
          colBaseHex: stemBaseHex,
          colSecondaryHex: stemSecHex,
          rand,
          flareEnd: reachesGround,
          phase: v * 3.1 + 1.4,
        })
      );

      if (lod !== 'low' || v % 2 === 0) {
        const braidPts = propPts.map((pt, idx) => {
          const rf = idx / (propPts.length - 1);
          const wrapA = rf * Math.PI * 3.5 + v;
          const wrapR = mainRadTip * (1.25 + deform * 0.35) * (1 - 0.3 * rf);
          return new THREE.Vector3(
            pt.x + Math.cos(wrapA) * wrapR,
            pt.y,
            pt.z + Math.sin(wrapA) * wrapR
          );
        });
        vineStemGeos.push(
          buildOrganicDeformedVineTube(braidPts, {
            rStart: mainRadTip * 0.48,
            rEnd: reachesGround ? mainRadTip * 0.65 : mainRadTip * 0.25,
            tubularSegs: 12,
            radialSegs: Math.max(4, radialSegs - 1),
            deformation: deform * 0.9,
            colBaseHex: stemBaseHex,
            colSecondaryHex: stemSecHex,
            rand,
            flareEnd: false,
            phase: v * 5.2,
          })
        );
      }

      if (reachesGround) {
        const anchorPt = propPts[propPts.length - 1];
        for (let cl = 0; cl < 2; cl++) {
          const cAng = baseAngle + (cl === 0 ? -0.75 : 0.75) + (rand() - 0.5) * 0.4;
          const cLen = R * (1.2 + rand() * 0.9);
          const clawPts = [
            new THREE.Vector3(anchorPt.x, 0.22 + rand() * 0.12, anchorPt.z),
            new THREE.Vector3(
              anchorPt.x + Math.cos(cAng) * cLen * 0.48,
              0.08,
              anchorPt.z + Math.sin(cAng) * cLen * 0.48
            ),
            new THREE.Vector3(
              anchorPt.x + Math.cos(cAng) * cLen,
              -0.02,
              anchorPt.z + Math.sin(cAng) * cLen
            ),
          ];
          vineStemGeos.push(
            buildOrganicDeformedVineTube(clawPts, {
              rStart: mainRadBase * 0.7,
              rEnd: mainRadBase * 0.16,
              tubularSegs: 6,
              radialSegs: Math.max(4, radialSegs - 2),
              deformation: Math.max(0.45, deform),
              colBaseHex: stemBaseHex,
              colSecondaryHex: stemSecHex,
              rand,
              phase: cl * 4.1 + v,
            })
          );
        }
      }

      const splitNode = propPts[Math.min(propPts.length - 1, 2)];
      const whiskerLen = H * (0.14 + rand() * 0.16);
      const wAng = baseAngle + 1.1 + rand();
      vineStemGeos.push(
        buildOrganicDeformedVineTube(
          [
            splitNode.clone(),
            splitNode.clone().add(new THREE.Vector3(Math.cos(wAng) * 0.12, -whiskerLen * 0.5, Math.sin(wAng) * 0.12)),
            splitNode.clone().add(new THREE.Vector3(Math.cos(wAng + 0.4) * 0.18, -whiskerLen, Math.sin(wAng + 0.4) * 0.18)),
          ],
          {
            rStart: mainRadTip * 0.45,
            rEnd: mainRadTip * 0.12,
            tubularSegs: 6,
            radialSegs: 5,
            deformation: Math.max(0.5, deform),
            colBaseHex: stemBaseHex,
            colSecondaryHex: stemSecHex,
            rand,
            phase: v * 2.7,
          }
        )
      );
    } else {
      // Natural arching bridge towards branch canopy (smooth multi-point catenary Bezier, NO rigid straight sticks)
      const lastPt = climbPts[climbPts.length - 1];
      const prevPt = climbPts[Math.max(0, climbPts.length - 3)];
      const tangentDir = lastPt.clone().sub(prevPt).normalize();
      const distToAnchor = lastPt.distanceTo(targetAnchor);
      const spanSteps = 7;
      const sagAmp = gravityDroop * H * 0.08;

      for (let st = 1; st <= spanSteps; st++) {
        const t = st / spanSteps;
        const straightLerp = lastPt.clone().lerp(targetAnchor, t);
        // Tangent continuity at trunk detachment
        const tangentLead = tangentDir.clone().multiplyScalar(distToAnchor * 0.35 * (1 - t) * t * 2.2);
        straightLerp.add(tangentLead);
        // Catenary gravity droop
        straightLerp.y -= sagAmp * 4 * t * (1 - t);
        climbPts.push(straightLerp);
      }
    }

    const smoothTubularSegs = Math.max(tubularSegs, Math.min(48, climbPts.length));

    vineStemGeos.push(
      buildOrganicDeformedVineTube(climbPts, {
        rStart: mainRadBase,
        rEnd: mainRadTip,
        tubularSegs: smoothTubularSegs,
        radialSegs,
        deformation: style === 'strangler_banyan_web' ? Math.max(0.6, deform * 1.1) : deform,
        colBaseHex: stemBaseHex,
        colSecondaryHex: stemSecHex,
        rand,
        flareEnd: false,
        phase: v * 2.3,
      })
    );

    const vCurve = new THREE.CatmullRomCurve3(climbPts);

    if (leafTemplates.length > 0 && totalLeavesAdded < MAX_VINE_LEAVES) {
      const perVineBudget = Math.max(
        1,
        Math.round((style === 'strangler_banyan_web' ? 10 : 18) * leafDens * (p.leafScale || 1))
      );
      for (let lf = 1; lf <= perVineBudget && totalLeavesAdded < MAX_VINE_LEAVES; lf++) {
        const u = lf / (perVineBudget + 1);
        const pt = vCurve.getPointAt(u);
        const tan = vCurve.getTangentAt(u).normalize();
        const sideAng = lf * 2.399963 + v;
        const radialOut = new THREE.Vector3(pt.x, 0.15, pt.z).normalize();
        const latDir = new THREE.Vector3(Math.cos(sideAng), 0.25, Math.sin(sideAng)).normalize();
        const outDir = radialOut.lerp(latDir, 0.58).normalize();
        const sc = 0.24 * (0.78 + rand() * 0.44) * (p.leafScale || 1) * leafScaleMult;
        orientAndAddLeaf(pt, tan, outDir, sc, lf + v);
      }
    }

    if (flowerTemplates.length > 0 && totalFlowersAdded < MAX_VINE_FLOWERS) {
      const perVineFlowerBudget = Math.max(
        2,
        Math.round((isGravityFlower ? 6 : 9) * flowerDens * (0.85 + (p.leafScale || 1) * 0.2))
      );
      for (let fl = 1; fl <= perVineFlowerBudget && totalFlowersAdded < MAX_VINE_FLOWERS; fl++) {
        const u =
          isGravityFlower && style !== 'climbing_ivy'
            ? 0.22 + (fl / (perVineFlowerBudget + 1)) * 0.72
            : 0.15 + (fl / (perVineFlowerBudget + 1)) * 0.8;
        const pt = vCurve.getPointAt(Math.min(0.98, u));
        const sideAng = fl * 2.399963 + v * 1.7 + 0.9;
        const outDir = new THREE.Vector3(
          pt.x * 0.7 + Math.cos(sideAng) * 0.65,
          0.25,
          pt.z * 0.7 + Math.sin(sideAng) * 0.65
        ).normalize();
        const fSc =
          (isGravityFlower ? 0.68 : 0.74) *
          (0.8 + rand() * 0.4) *
          flowerScaleMult;
        orientAndAddFlower(pt, outDir, fSc, fl + v);
      }
    }
  }

  leafTemplates.forEach((t) => t.dispose());
  flowerTemplates.forEach((t) => t.dispose());

  return { vineStemGeos, vineLeafGeos, vineFlowerGeos };
}
