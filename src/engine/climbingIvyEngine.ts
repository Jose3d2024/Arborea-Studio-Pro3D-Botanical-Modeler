import * as THREE from 'three';
import {
  ClimbingIvyConfig,
  IvyLeafShape,
  IvyOrnamentType,
  IvySeedPoint,
  IvyStemShape,
  PolygonLOD,
  TreeParams,
  VineFlowerType,
} from '../types/botany';
import { ensureStandardAttributes, colorizeGeometryGradient } from './foliageGenerator';
import { mergeSafe } from './cactusGenerator';
import {
  VINE_LEAF_SHAPE_META,
  buildOrganicDeformedVineTube,
  buildSculptedVineFlower,
  buildSculptedVineLeaf,
} from './vineBotanyPrimitives';

export const DEFAULT_IVY_CONFIG: ClimbingIvyConfig = {
  enabled: false,
  presetId: 'classic_english_ivy',
  seedPoints: [],
  seedCount: 5,
  climbCanopy: true,
  maxIterations: 140,
  ivySize: 0.16,
  primaryWeight: 0.75,
  randomWeight: 0.35,
  gravityWeight: 0.22,
  adhesionWeight: 1.65,
  maxAdhesionDist: 0.95,
  branchingProbability: 0.22,
  maxFloatLength: 1.2,
  stemShape: 'smooth_cylindrical',
  stemRadius: 0.024,
  leafShape: 'english_ivy_5lobe',
  leafProbability: 0.88,
  leafSize: 0.18,
  ornamentType: 'none',
  ornamentDensity: 0.0,
  ornamentSize: 0.85,
  tonalMode: 'natural_botanical',
  barkType: 'mossy_deadwood',
  colorStem: '#3b4a2b',
  colorLeafBase: '#1b5e20',
  colorLeafTip: '#66bb6a',
  colorOrnament: '#1e293b',
  glowIntensity: 0.0,
  glossiness: 0.25,
  iridescence: 0.0,
};

export const IVY_STEM_SHAPE_META: Record<IvyStemShape, { label: string; desc: string }> = {
  smooth_cylindrical: {
    label: 'Liana Cilíndrica Lisa',
    desc: 'Tallo trepador clásico cónico adherido al contorno de corteza',
  },
  twisted_braided: {
    label: 'Doble Cordón Trenzado',
    desc: 'Dos hebras helicoidales entrelazadas alrededor del eje trepador',
  },
  thorny_tendril: {
    label: 'Tallo Espinoso & Zarcillos',
    desc: 'Sarmiento con aguijones ganchudos y zarcillos rizados en espiral',
  },
  ribbon_strap: {
    label: 'Cinta / Raíz Aplanada',
    desc: 'Banda laminar ancha tipo hiedra estranguladora pegada a la malla',
  },
};

export const IVY_LEAF_SHAPE_META: Record<IvyLeafShape, { label: string }> =
  VINE_LEAF_SHAPE_META;

export const IVY_ORNAMENT_META: Record<IvyOrnamentType, { label: string }> = {
  none: { label: '1. Sin Flores ni Semillas' },
  umbel_berries: { label: '2. Umbelas de Bayas / Frutillos' },
  blossom_clusters: { label: '3. Flores Estrelladas (Jazmín)' },
  hanging_wisteria: { label: '4. Racimos Péndulos (Estilo Glicinia)' },
  morning_glory_trumpet: { label: '5. Trompetas de Campanilla (Ipomoea)' },
  climbing_rose_rosette: { label: '6. Rosas Trepadoras Multicapa' },
  passionflower_corona: { label: '7. Pasifloras (Corona de Filamentos)' },
  bougainvillea_bracts: { label: '8. Buganvillas (Brácteas Papiráceas)' },
  orchid_cascade: { label: '9. Cascada de Orquídeas con Labelo' },
  spore_lanterns: { label: '10. Farolillos / Cápsulas Luminosas Péndulas' },
  winged_samaras: { label: '11. Semillas Aladas en Hélice (Sámaras)' },
  seed_pods: { label: '12. Vainas & Cápsulas de Semillas' },
  thorn_rosettes: { label: '13. Rosetas Espinosas / Estrellas Brácteas' },
};

export const IVY_STYLE_PRESETS: Array<{
  id: string;
  label: string;
  badge: string;
  config: Partial<ClimbingIvyConfig>;
}> = [
  {
    id: 'classic_english_ivy',
    label: 'Hiedra Inglesa Clásica',
    badge: 'Hedera',
    config: {
      enabled: true,
      presetId: 'classic_english_ivy',
      stemShape: 'smooth_cylindrical',
      leafShape: 'english_ivy_5lobe',
      leafProbability: 0.88,
      leafSize: 0.18,
      ornamentType: 'none',
      ornamentDensity: 0.0,
      tonalMode: 'natural_botanical',
      barkType: 'mossy_deadwood',
      colorStem: '#3b4a2b',
      colorLeafBase: '#1b5e20',
      colorLeafTip: '#66bb6a',
      colorOrnament: '#1e293b',
      gravityWeight: 0.22,
      adhesionWeight: 1.65,
      glowIntensity: 0.0,
      glossiness: 0.28,
      iridescence: 0.0,
    },
  },
  {
    id: 'flowering_wisteria_cascade',
    label: 'Glicinia en Cascada Floral',
    badge: 'Floral',
    config: {
      enabled: true,
      presetId: 'flowering_wisteria_cascade',
      stemShape: 'twisted_braided',
      leafShape: 'heart_cordate',
      leafProbability: 0.55,
      leafSize: 0.17,
      ornamentType: 'hanging_wisteria',
      ornamentDensity: 0.58,
      ornamentSize: 1.25,
      tonalMode: 'tri_tone_xenogradient',
      barkType: 'gnarled_olive_burl',
      colorStem: '#5b4231',
      colorLeafBase: '#2e7d32',
      colorLeafTip: '#a3e635',
      colorOrnament: '#c084fc',
      gravityWeight: 0.85,
      adhesionWeight: 1.0,
      glowIntensity: 0.05,
      glossiness: 0.22,
      iridescence: 0.1,
    },
  },
  {
    id: 'biolum_alien_tendrils',
    label: 'Zarcillos Bioluminiscentes',
    badge: 'Sci-Fi',
    config: {
      enabled: true,
      presetId: 'biolum_alien_tendrils',
      stemShape: 'thorny_tendril',
      leafShape: 'lanceolate_willow',
      leafProbability: 0.45,
      leafSize: 0.2,
      ornamentType: 'spore_lanterns',
      ornamentDensity: 0.52,
      ornamentSize: 1.15,
      tonalMode: 'bioluminescent_abyss',
      barkType: 'scifi_biolum_veins',
      colorStem: '#1e1b4b',
      colorLeafBase: '#0e7490',
      colorLeafTip: '#22d3ee',
      colorOrnament: '#f472b6',
      gravityWeight: 0.42,
      adhesionWeight: 1.45,
      glowIntensity: 1.25,
      glossiness: 0.55,
      iridescence: 0.4,
    },
  },
  {
    id: 'autumn_virginia_creeper',
    label: 'Parra Virgen Otoñal',
    badge: 'Otoño',
    config: {
      enabled: true,
      presetId: 'autumn_virginia_creeper',
      stemShape: 'smooth_cylindrical',
      leafShape: 'maple_palmate',
      leafProbability: 0.78,
      leafSize: 0.21,
      ornamentType: 'none',
      ornamentDensity: 0.0,
      tonalMode: 'tri_tone_xenogradient',
      barkType: 'fissured',
      colorStem: '#5c3424',
      colorLeafBase: '#991b1b',
      colorLeafTip: '#f97316',
      colorOrnament: '#1e3a8a',
      gravityWeight: 0.55,
      adhesionWeight: 1.3,
      glowIntensity: 0.0,
      glossiness: 0.35,
      iridescence: 0.0,
    },
  },
  {
    id: 'tropical_monstera_epiphyte',
    label: 'Epífita Monstera & Flores',
    badge: 'Jungla',
    config: {
      enabled: true,
      presetId: 'tropical_monstera_epiphyte',
      stemShape: 'ribbon_strap',
      stemRadius: 0.032,
      leafShape: 'monstera_fenestrated',
      leafProbability: 0.58,
      leafSize: 0.28,
      ornamentType: 'blossom_clusters',
      ornamentDensity: 0.38,
      ornamentSize: 1.1,
      tonalMode: 'natural_botanical',
      barkType: 'strangler_vine_lattice',
      colorStem: '#4d6b38',
      colorLeafBase: '#14532d',
      colorLeafTip: '#4ade80',
      colorOrnament: '#fb7185',
      gravityWeight: 0.38,
      adhesionWeight: 1.5,
      glowIntensity: 0.0,
      glossiness: 0.45,
      iridescence: 0.0,
    },
  },
  {
    id: 'golden_ginkgo_samaras',
    label: 'Ginkgo Dorado & Sámaras',
    badge: 'Oro',
    config: {
      enabled: true,
      presetId: 'golden_ginkgo_samaras',
      stemShape: 'twisted_braided',
      leafShape: 'ginkgo_fan',
      leafProbability: 0.7,
      leafSize: 0.2,
      ornamentType: 'winged_samaras',
      ornamentDensity: 0.44,
      ornamentSize: 1.15,
      tonalMode: 'iridescent_chitin',
      barkType: 'birch_paper',
      colorStem: '#715b3a',
      colorLeafBase: '#ca8a04',
      colorLeafTip: '#fef08a',
      colorOrnament: '#f59e0b',
      gravityWeight: 0.52,
      adhesionWeight: 1.25,
      glowIntensity: 0.1,
      glossiness: 0.5,
      iridescence: 0.65,
    },
  },
];

interface SurfaceSample {
  point: THREE.Vector3;
  normal: THREE.Vector3;
}

interface ColliderGrid {
  cellSize: number;
  cells: Map<string, SurfaceSample[]>;
  samples: SurfaceSample[];
  bbox: THREE.Box3;
  center: THREE.Vector3;
  findNearest: (pos: THREE.Vector3, maxDist: number) => {
    sample: SurfaceSample | null;
    dist: number;
  };
}

interface IvyNode {
  pos: THREE.Vector3;
  primaryDir: THREE.Vector3;
  normal: THREE.Vector3;
  floatingLength: number;
  climbing: boolean;
  distFromRoot: number;
  age: number;
}

interface IvyRoot {
  nodes: IvyNode[];
  alive: boolean;
  parents: number;
}

function hashCellKey(ix: number, iy: number, iz: number): string {
  return `${ix},${iy},${iz}`;
}

function buildSurfaceColliderGrid(
  trunkGeos: THREE.BufferGeometry[],
  foliageGeos: THREE.BufferGeometry[],
  climbCanopy: boolean,
  maxAdhesionDist: number
): ColliderGrid | null {
  const samples: SurfaceSample[] = [];
  const bbox = new THREE.Box3();
  const maxSamplesTotal = 1800;
  const trunkBudget = climbCanopy ? Math.round(maxSamplesTotal * 0.72) : maxSamplesTotal;
  const foliageBudget = climbCanopy ? maxSamplesTotal - trunkBudget : 0;

  const sampleList = (geos: THREE.BufferGeometry[], budget: number) => {
    if (geos.length === 0 || budget <= 0) return;
    let totalVerts = 0;
    for (const g of geos) {
      totalVerts += g.attributes.position?.count ?? 0;
    }
    if (totalVerts <= 0) return;
    const stride = Math.max(1, Math.floor(totalVerts / budget));
    const tmpP = new THREE.Vector3();
    const tmpN = new THREE.Vector3();

    for (const geo of geos) {
      const posAttr = geo.attributes.position;
      if (!posAttr || posAttr.count < 3) continue;
      const normAttr = geo.attributes.normal;
      for (let i = 0; i < posAttr.count; i += stride) {
        tmpP.set(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i));
        if (!Number.isFinite(tmpP.x) || !Number.isFinite(tmpP.y) || !Number.isFinite(tmpP.z)) {
          continue;
        }
        bbox.expandByPoint(tmpP);
        if (normAttr) {
          tmpN.set(normAttr.getX(i), normAttr.getY(i), normAttr.getZ(i));
          if (tmpN.lengthSq() > 1e-6) {
            tmpN.normalize();
          } else {
            tmpN.set(tmpP.x, 0.25, tmpP.z).normalize();
          }
        } else {
          tmpN.set(tmpP.x, 0.25, tmpP.z).normalize();
        }
        samples.push({
          point: tmpP.clone(),
          normal: tmpN.clone(),
        });
      }
    }
  };

  sampleList(trunkGeos, trunkBudget);
  sampleList(foliageGeos, foliageBudget);

  if (samples.length === 0) return null;

  const cellSize = Math.max(0.28, maxAdhesionDist * 0.65);
  const cells = new Map<string, SurfaceSample[]>();

  for (const s of samples) {
    const ix = Math.floor(s.point.x / cellSize);
    const iy = Math.floor(s.point.y / cellSize);
    const iz = Math.floor(s.point.z / cellSize);
    const key = hashCellKey(ix, iy, iz);
    let bucket = cells.get(key);
    if (!bucket) {
      bucket = [];
      cells.set(key, bucket);
    }
    bucket.push(s);
  }

  const center = new THREE.Vector3();
  bbox.getCenter(center);

  const findNearest = (pos: THREE.Vector3, maxDist: number) => {
    const cellRange = Math.min(3, Math.max(1, Math.ceil(maxDist / cellSize)));
    const cx = Math.floor(pos.x / cellSize);
    const cy = Math.floor(pos.y / cellSize);
    const cz = Math.floor(pos.z / cellSize);
    let best: SurfaceSample | null = null;
    let bestDistSq = maxDist * maxDist;

    for (let dx = -cellRange; dx <= cellRange; dx++) {
      for (let dy = -cellRange; dy <= cellRange; dy++) {
        for (let dz = -cellRange; dz <= cellRange; dz++) {
          const bucket = cells.get(hashCellKey(cx + dx, cy + dy, cz + dz));
          if (!bucket) continue;
          for (let i = 0; i < bucket.length; i++) {
            const s = bucket[i];
            const dSq = s.point.distanceToSquared(pos);
            if (dSq < bestDistSq) {
              bestDistSq = dSq;
              best = s;
            }
          }
        }
      }
    }

    if (best) {
      return { sample: best, dist: Math.sqrt(bestDistSq) };
    }
    return { sample: null, dist: Infinity };
  };

  return { cellSize, cells, samples, bbox, center, findNearest };
}

function projectOntoTangentPlane(vec: THREE.Vector3, normal: THREE.Vector3): THREE.Vector3 {
  const d = vec.dot(normal);
  return vec.clone().addScaledVector(normal, -d);
}

function simulateIvyGrowth(
  grid: ColliderGrid,
  cfg: ClimbingIvyConfig,
  rand: () => number
): IvyRoot[] {
  const roots: IvyRoot[] = [];
  const minY = grid.bbox.min.y;
  const maxY = grid.bbox.max.y;
  const heightSpan = Math.max(0.8, maxY - minY);
  const surfaceClearance = cfg.stemRadius * 1.15 + 0.014;

  const createRootAt = (seedPos: THREE.Vector3, seedNormal: THREE.Vector3, parents = 0) => {
    const nrm = seedNormal.clone().normalize();
    const rawUp = new THREE.Vector3(
      (rand() - 0.5) * 0.35,
      1.0,
      (rand() - 0.5) * 0.35
    );
    const tangentUp = projectOntoTangentPlane(rawUp, nrm);
    if (tangentUp.lengthSq() < 1e-4) {
      tangentUp.set(0, 1, 0);
    } else {
      tangentUp.normalize();
    }
    const startPos = seedPos.clone().addScaledVector(nrm, surfaceClearance);
    roots.push({
      alive: true,
      parents,
      nodes: [
        {
          pos: startPos,
          primaryDir: tangentUp,
          normal: nrm,
          floatingLength: 0,
          climbing: true,
          distFromRoot: 0,
          age: 0,
        },
      ],
    });
  };

  if (cfg.seedPoints && cfg.seedPoints.length > 0) {
    for (const sp of cfg.seedPoints) {
      const pVec = new THREE.Vector3(sp.x, sp.y, sp.z);
      const nearest = grid.findNearest(pVec, Math.max(0.8, cfg.maxAdhesionDist * 1.6));
      if (sp.nx !== undefined && sp.ny !== undefined && sp.nz !== undefined) {
        createRootAt(pVec, new THREE.Vector3(sp.nx, sp.ny, sp.nz));
      } else if (nearest.sample) {
        createRootAt(nearest.sample.point, nearest.sample.normal);
      } else {
        const radial = new THREE.Vector3(pVec.x - grid.center.x, 0.25, pVec.z - grid.center.z).normalize();
        createRootAt(pVec, radial);
      }
    }
  } else {
    const count = Math.max(1, Math.min(16, Math.round(cfg.seedCount)));
    const baseBandMaxY = minY + Math.min(heightSpan * 0.18, 0.75);
    const lowSamples = grid.samples.filter((s) => s.point.y <= baseBandMaxY);
    const midBandMinY = minY + Math.min(heightSpan * 0.22, 0.85);
    const midBandMaxY = minY + Math.min(heightSpan * 0.68, 2.8);
    const midSamples = grid.samples.filter(
      (s) => s.point.y >= midBandMinY && s.point.y <= midBandMaxY
    );

    for (let i = 0; i < count; i++) {
      const isMidSeed =
        cfg.climbCanopy && midSamples.length > 0 && i >= Math.ceil(count * 0.6);
      const candidatePool = isMidSeed
        ? midSamples
        : lowSamples.length >= count
        ? lowSamples
        : grid.samples;

      const targetAngle = (i / count) * Math.PI * 2 + rand() * 0.45;
      const targetDirX = Math.cos(targetAngle);
      const targetDirZ = Math.sin(targetAngle);

      let chosen = candidatePool[0];
      let bestScore = -Infinity;
      const step = Math.max(1, Math.floor(candidatePool.length / 64));
      for (let idx = 0; idx < candidatePool.length; idx += step) {
        const s = candidatePool[idx];
        const dx = s.point.x - grid.center.x;
        const dz = s.point.z - grid.center.z;
        const radialLen = Math.hypot(dx, dz) + 1e-4;
        const align = (dx * targetDirX + dz * targetDirZ) / radialLen;
        const lowBonus = isMidSeed
          ? 0.4
          : (1.0 - THREE.MathUtils.clamp((s.point.y - minY) / heightSpan, 0, 1)) * 0.45;
        const score = align + lowBonus;
        if (score > bestScore) {
          bestScore = score;
          chosen = s;
        }
      }
      if (chosen) {
        createRootAt(chosen.point, chosen.normal);
      }
    }
  }

  const maxIters = Math.max(10, Math.min(220, Math.round(cfg.maxIterations)));
  const MAX_ROOTS = 42;
  const MAX_TOTAL_NODES = 2400;
  let totalNodes = roots.length;

  const upVec = new THREE.Vector3(0, 1, 0);
  const randVec = new THREE.Vector3();
  const adhesionVec = new THREE.Vector3();
  const moveVec = new THREE.Vector3();

  for (let iter = 0; iter < maxIters; iter++) {
    if (totalNodes >= MAX_TOTAL_NODES) break;
    const activeSnapshot = roots.length;

    for (let rIdx = 0; rIdx < activeSnapshot; rIdx++) {
      const root = roots[rIdx];
      if (!root.alive || root.nodes.length === 0) continue;
      if (totalNodes >= MAX_TOTAL_NODES) break;

      const tip = root.nodes[root.nodes.length - 1];
      const nearest = grid.findNearest(tip.pos, cfg.maxAdhesionDist);
      const hasAdhesion = nearest.sample !== null;
      const surfaceSample = nearest.sample;

      moveVec.copy(tip.primaryDir).multiplyScalar(cfg.primaryWeight);

      randVec.set((rand() - 0.5) * 2, (rand() - 0.5) * 2, (rand() - 0.5) * 2);
      if (randVec.lengthSq() > 1e-6) randVec.normalize();
      if (tip.climbing) {
        const tangRand = projectOntoTangentPlane(randVec, tip.normal);
        if (tangRand.lengthSq() > 1e-5) {
          tangRand.normalize();
          moveVec.addScaledVector(tangRand, cfg.randomWeight * 0.7);
        }
      } else {
        moveVec.addScaledVector(randVec, cfg.randomWeight * 0.55);
      }

      if (hasAdhesion && surfaceSample) {
        const targetPt = surfaceSample.point
          .clone()
          .addScaledVector(surfaceSample.normal, surfaceClearance);
        adhesionVec.subVectors(targetPt, tip.pos);
        const dist = adhesionVec.length();
        if (dist > 1e-4) {
          const proximityScale = THREE.MathUtils.clamp(dist / Math.max(0.05, cfg.ivySize), 0.15, 1.4);
          adhesionVec.normalize();
          moveVec.addScaledVector(adhesionVec, cfg.adhesionWeight * proximityScale);
        }
      }

      // Adhesion phototropism climb vs. free-hanging gravity droop
      if (tip.climbing && hasAdhesion && surfaceSample) {
        const upTangent = projectOntoTangentPlane(upVec, surfaceSample.normal);
        if (upTangent.lengthSq() > 1e-5) {
          upTangent.normalize();
          moveVec.addScaledVector(upTangent, 1.25 - cfg.gravityWeight * 0.18);
        } else {
          moveVec.y += 0.85 - cfg.gravityWeight * 0.2;
        }
      } else {
        moveVec.y -= cfg.gravityWeight * 1.15;
      }

      if (moveVec.lengthSq() < 1e-6) {
        moveVec.copy(tip.primaryDir);
      }
      moveVec.normalize();

      const nextPos = tip.pos.clone().addScaledVector(moveVec, cfg.ivySize);
      const nextNormal = tip.normal.clone();
      let climbing = false;
      let floatingLength = tip.floatingLength;

      const postHit = grid.findNearest(nextPos, cfg.ivySize * 1.55);
      if (postHit.sample) {
        const s = postHit.sample;
        nextNormal.lerp(s.normal, 0.65).normalize();
        const signedHeightAboveSurface = nextPos.clone().sub(s.point).dot(s.normal);
        const snapThreshold = Math.max(cfg.ivySize * 0.95, surfaceClearance * 2.5);
        if (postHit.dist < snapThreshold || signedHeightAboveSurface < surfaceClearance) {
          if (signedHeightAboveSurface < surfaceClearance) {
            nextPos.addScaledVector(s.normal, surfaceClearance - signedHeightAboveSurface);
          }
          climbing = true;
          floatingLength = 0;
        } else {
          floatingLength += cfg.ivySize;
        }
      } else {
        floatingLength += cfg.ivySize;
      }

      const actualDir = nextPos.clone().sub(tip.pos);
      if (actualDir.lengthSq() > 1e-6) {
        actualDir.normalize();
      } else {
        actualDir.copy(tip.primaryDir);
      }
      const nextPrimaryDir = tip.primaryDir
        .clone()
        .multiplyScalar(0.45)
        .addScaledVector(actualDir, 0.55)
        .normalize();

      const distFromRoot = tip.distFromRoot + nextPos.distanceTo(tip.pos);
      const newNode: IvyNode = {
        pos: nextPos,
        primaryDir: nextPrimaryDir,
        normal: nextNormal,
        floatingLength,
        climbing,
        distFromRoot,
        age: iter / maxIters,
      };
      root.nodes.push(newNode);
      totalNodes++;

      if (floatingLength > cfg.maxFloatLength || nextPos.y < minY - 0.12) {
        root.alive = false;
      }

      // Weight-based bifurcation along climbing nodes
      if (
        root.alive &&
        climbing &&
        root.nodes.length >= 4 &&
        root.parents < 3 &&
        roots.length < MAX_ROOTS &&
        totalNodes < MAX_TOTAL_NODES &&
        rand() < cfg.branchingProbability
      ) {
        const sideSign = rand() < 0.5 ? 1 : -1;
        const angle = sideSign * (0.65 + rand() * 0.55);
        const branchDir = nextPrimaryDir.clone().applyAxisAngle(nextNormal, angle).normalize();
        roots.push({
          alive: true,
          parents: root.parents + 1,
          nodes: [
            {
              pos: nextPos.clone(),
              primaryDir: branchDir,
              normal: nextNormal.clone(),
              floatingLength: 0,
              climbing: true,
              distFromRoot: distFromRoot * 0.5,
              age: newNode.age,
            },
          ],
        });
        totalNodes++;
      }
    }
  }

  return roots;
}

type NonFloralIvyOrnament =
  | 'umbel_berries'
  | 'spore_lanterns'
  | 'winged_samaras'
  | 'seed_pods'
  | 'thorn_rosettes';

function resolveIvyFlowerOrnament(type: IvyOrnamentType): Exclude<VineFlowerType, 'none'> | null {
  switch (type) {
    case 'hanging_wisteria':
      return 'wisteria_raceme';
    case 'blossom_clusters':
      return 'jasmine_star_clusters';
    case 'morning_glory_trumpet':
    case 'climbing_rose_rosette':
    case 'passionflower_corona':
    case 'bougainvillea_bracts':
    case 'orchid_cascade':
      return type;
    default:
      return null;
  }
}

function buildIvyOrnamentTemplate(
  type: NonFloralIvyOrnament,
  lod: PolygonLOD
): { mainGeo: THREE.BufferGeometry; stemPartGeo?: THREE.BufferGeometry } {
  const seg = lod === 'low' ? 0 : 1;

  if (type === 'umbel_berries') {
    const parts: THREE.BufferGeometry[] = [];
    const berryCount = lod === 'low' ? 5 : 7;
    const gAngle = 2.39996;
    for (let i = 0; i < berryCount; i++) {
      const a = i * gAngle;
      const rad = 0.018 + (i / berryCount) * 0.038;
      const bx = Math.cos(a) * rad;
      const bz = Math.sin(a) * rad;
      const by = 0.035 + (i % 2) * 0.015;
      const berry = new THREE.IcosahedronGeometry(0.014, seg);
      berry.translate(bx, by, bz);
      parts.push(ensureStandardAttributes(berry));
    }
    return { mainGeo: mergeSafe(parts)! };
  }

  if (type === 'spore_lanterns') {
    const parts: THREE.BufferGeometry[] = [];
    const cord = new THREE.CylinderGeometry(0.008, 0.004, 0.45, 4, 1);
    cord.translate(0, -0.22, 0);
    parts.push(ensureStandardAttributes(cord));

    const bulb = new THREE.IcosahedronGeometry(0.095, seg);
    bulb.scale(0.85, 1.35, 0.85);
    bulb.translate(0, -0.52, 0);
    parts.push(ensureStandardAttributes(bulb));

    const cap = new THREE.ConeGeometry(0.11, 0.09, 6);
    cap.translate(0, -0.4, 0);
    parts.push(ensureStandardAttributes(cap));
    return { mainGeo: mergeSafe(parts)! };
  }

  if (type === 'winged_samaras') {
    const parts: THREE.BufferGeometry[] = [];
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, 0);
    wingShape.quadraticCurveTo(0.1, 0.22, 0.04, 0.42);
    wingShape.quadraticCurveTo(-0.05, 0.3, 0, 0);
    for (const side of [-1, 1]) {
      const wg = new THREE.ShapeGeometry(wingShape, 2);
      wg.rotateZ(side * 0.46);
      wg.rotateY(side * 0.2);
      wg.translate(side * 0.02, -0.42, 0);
      parts.push(ensureStandardAttributes(wg));

      const seed = new THREE.IcosahedronGeometry(0.045, 0);
      seed.scale(0.75, 1.35, 0.75);
      seed.translate(side * 0.035, -0.05, 0);
      parts.push(ensureStandardAttributes(seed));
    }
    return { mainGeo: mergeSafe(parts)! };
  }

  if (type === 'seed_pods') {
    const parts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 2; i++) {
      const pod = new THREE.IcosahedronGeometry(0.068, seg);
      pod.scale(0.55, 2.3, 0.65);
      pod.rotateZ((i === 0 ? 1 : -1) * 0.28);
      pod.translate((i === 0 ? 1 : -1) * 0.05, -0.18, 0);
      parts.push(ensureStandardAttributes(pod));
    }
    return { mainGeo: mergeSafe(parts)! };
  }

  // thorn_rosettes
  const parts: THREE.BufferGeometry[] = [];
  const starCount = 7;
  for (let i = 0; i < starCount; i++) {
    const a = (i / starCount) * Math.PI * 2;
    const spike = new THREE.ConeGeometry(0.032, 0.24, 4);
    spike.rotateZ(-Math.PI * 0.36);
    spike.rotateY(a);
    spike.translate(Math.cos(a) * 0.06, 0.08, Math.sin(a) * 0.06);
    parts.push(ensureStandardAttributes(spike));
  }
  const heart = new THREE.IcosahedronGeometry(0.052, 0);
  heart.translate(0, 0.06, 0);
  parts.push(ensureStandardAttributes(heart));
  return { mainGeo: mergeSafe(parts)! };
}

function birthIvyGeometry(
  roots: IvyRoot[],
  cfg: ClimbingIvyConfig,
  lod: PolygonLOD,
  rand: () => number
): {
  stemGeo: THREE.BufferGeometry | null;
  foliageGeo: THREE.BufferGeometry | null;
  ornamentGeo: THREE.BufferGeometry | null;
} {
  const stemGeos: THREE.BufferGeometry[] = [];
  const foliageGeos: THREE.BufferGeometry[] = [];
  const ornamentGeos: THREE.BufferGeometry[] = [];

  const lodSegMult = lod === 'low' ? 1 : 2;
  const radSegs = lod === 'low' ? 5 : 7;

  // 1. Stems / Lianas across all 4 shapes
  for (let rIdx = 0; rIdx < roots.length; rIdx++) {
    const root = roots[rIdx];
    if (root.nodes.length < 2) continue;
    const pts = root.nodes.map((n) => n.pos);
    const parentScale = Math.pow(0.74, root.parents);
    const rBase = cfg.stemRadius * parentScale;
    const rTip = rBase * 0.24;
    const segs = Math.max(4, Math.min(42, root.nodes.length * lodSegMult));

    if (cfg.stemShape === 'ribbon_strap') {
      stemGeos.push(
        buildOrganicDeformedVineTube(pts, {
          rStart: rBase * 1.35,
          rEnd: rTip,
          tubularSegs: segs,
          radialSegs: radSegs,
          deformation: 0.45,
          colBaseHex: cfg.colorStem,
          colSecondaryHex: cfg.colorLeafBase,
          rand,
          ribbonScaleX: 1.45,
          ribbonScaleY: 0.32,
          phase: rIdx * 2.1,
        })
      );
    } else if (cfg.stemShape === 'twisted_braided') {
      const braidA: THREE.Vector3[] = [];
      const braidB: THREE.Vector3[] = [];
      for (let i = 0; i < root.nodes.length; i++) {
        const node = root.nodes[i];
        const tAngle = i * 1.15;
        const n = node.normal;
        const binorm = new THREE.Vector3().crossVectors(node.primaryDir, n).normalize();
        const offsetAmt = THREE.MathUtils.lerp(rBase, rTip, i / (root.nodes.length - 1)) * 0.72;
        const ca = Math.cos(tAngle) * offsetAmt;
        const sa = Math.sin(tAngle) * offsetAmt;
        braidA.push(node.pos.clone().addScaledVector(n, ca).addScaledVector(binorm, sa));
        braidB.push(node.pos.clone().addScaledVector(n, -ca).addScaledVector(binorm, -sa));
      }
      stemGeos.push(
        buildOrganicDeformedVineTube(braidA, {
          rStart: rBase * 0.68,
          rEnd: rTip * 0.8,
          tubularSegs: segs,
          radialSegs: Math.max(4, radSegs - 1),
          deformation: 0.65,
          colBaseHex: cfg.colorStem,
          colSecondaryHex: cfg.colorLeafBase,
          rand,
          phase: rIdx * 2.7,
        })
      );
      stemGeos.push(
        buildOrganicDeformedVineTube(braidB, {
          rStart: rBase * 0.64,
          rEnd: rTip * 0.75,
          tubularSegs: segs,
          radialSegs: Math.max(4, radSegs - 1),
          deformation: 0.65,
          colBaseHex: cfg.colorStem,
          colSecondaryHex: cfg.colorLeafBase,
          rand,
          phase: rIdx * 3.9 + 1.5,
        })
      );
    } else {
      stemGeos.push(
        buildOrganicDeformedVineTube(pts, {
          rStart: rBase,
          rEnd: rTip,
          tubularSegs: segs,
          radialSegs: radSegs,
          deformation: cfg.stemShape === 'thorny_tendril' ? 0.85 : 0.68,
          colBaseHex: cfg.colorStem,
          colSecondaryHex: cfg.colorLeafBase,
          rand,
          phase: rIdx * 2.5,
        })
      );

      if (cfg.stemShape === 'thorny_tendril') {
        for (let i = 2; i < root.nodes.length - 1; i += 2) {
          const node = root.nodes[i];
          const spineAngle = i * 2.1 + rIdx;
          const sideVec = new THREE.Vector3()
            .crossVectors(node.primaryDir, node.normal)
            .normalize();
          const dir = node.normal
            .clone()
            .multiplyScalar(0.7)
            .addScaledVector(sideVec, Math.sin(spineAngle) * 0.8)
            .normalize();
          const thorn = new THREE.ConeGeometry(rBase * 0.52, rBase * 3.8, 4);
          const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
          thorn.applyQuaternion(q);
          thorn.translate(node.pos.x, node.pos.y, node.pos.z);
          const stdThorn = ensureStandardAttributes(thorn);
          colorizeGeometryGradient(stdThorn, cfg.colorStem, cfg.colorOrnament, rand, 0.04);
          stemGeos.push(stdThorn);
        }
      }
    }
  }

  // 2. Sculpted 3D Vine Leaves (cached 3-variant templates + cap for fast performance)
  const MAX_IVY_LEAVES = lod === 'low' ? 700 : lod === 'high' ? 2200 : 1400;
  const leafRight = new THREE.Vector3();
  const leafUp = new THREE.Vector3();
  const leafForward = new THREE.Vector3();
  const rotMat = new THREE.Matrix4();

  if (cfg.leafShape !== 'none' && cfg.leafProbability > 0.01) {
    const leafTemplates: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 3; k++) {
      leafTemplates.push(
        buildSculptedVineLeaf(cfg.leafShape, cfg.colorLeafBase, cfg.colorLeafTip, lod, rand)
      );
    }

    let leavesCount = 0;
    for (let rIdx = 0; rIdx < roots.length && leavesCount < MAX_IVY_LEAVES; rIdx++) {
      const root = roots[rIdx];
      for (let i = 1; i < root.nodes.length && leavesCount < MAX_IVY_LEAVES; i++) {
        const node = root.nodes[i];
        const ageFactor = 1.0 - (i / root.nodes.length) * 0.25;
        if (rand() > cfg.leafProbability) continue;

        // In dense climbing ivy, climbing nodes produce shingled bilateral leaves (Hedera helix / Ficus pumila style)
        const subLeaves = node.climbing && rand() < 0.65 ? 2 : 1;
        for (let sl = 0; sl < subLeaves && leavesCount < MAX_IVY_LEAVES; sl++) {
          const sideFlip = sl === 0 ? ((i + rIdx) % 2 === 0 ? 1 : -1) : -((i + rIdx) % 2 === 0 ? 1 : -1);
          const leafScale = cfg.leafSize * ageFactor * (0.85 + rand() * 0.35);

          // Cling flat against the host surface with normal outward
          leafUp.copy(node.normal).multiplyScalar(0.88).add(new THREE.Vector3(0, 0.15, 0)).normalize();
          const sideVec = new THREE.Vector3().crossVectors(node.primaryDir, node.normal);
          leafForward
            .copy(node.primaryDir)
            .multiplyScalar(0.48)
            .addScaledVector(sideVec, sideFlip * (0.65 + rand() * 0.35));
          if (leafForward.lengthSq() < 1e-4) leafForward.set(0, 1, 0);
          leafForward.normalize();

          leafRight.crossVectors(leafUp, leafForward).normalize();
          if (leafRight.lengthSq() < 1e-4) {
            leafRight.set(1, 0, 0);
          }
          leafUp.crossVectors(leafForward, leafRight).normalize();

          rotMat.makeBasis(leafRight, leafUp, leafForward);

          const leafGeo = leafTemplates[(leavesCount + rIdx) % leafTemplates.length].clone();
          leafGeo.scale(leafScale, leafScale, leafScale);
          leafGeo.applyMatrix4(rotMat);

          const petioleOffset = node.normal
            .clone()
            .multiplyScalar(cfg.stemRadius * 1.08 + 0.008)
            .addScaledVector(sideVec, sideFlip * cfg.stemRadius * 0.85);

          leafGeo.translate(
            node.pos.x + petioleOffset.x,
            node.pos.y + petioleOffset.y,
            node.pos.z + petioleOffset.z
          );
          foliageGeos.push(leafGeo);
          leavesCount++;
        }
      }
    }
    leafTemplates.forEach((t) => t.dispose());
  }

  // 3. Sculpted Multi-Part 3D Flowers, Berries & Seeds (cached templates + cap)
  const MAX_IVY_ORNAMENTS = 110;
  const floralType = resolveIvyFlowerOrnament(cfg.ornamentType);
  if (cfg.ornamentType !== 'none' && cfg.ornamentDensity > 0.01) {
    let ornCount = 0;
    if (floralType) {
      const isHangingFlower =
        floralType === 'wisteria_raceme' || floralType === 'orchid_cascade';
      const centerColor = '#' + new THREE.Color(cfg.colorOrnament)
        .lerp(new THREE.Color('#fef08a'), 0.65)
        .getHexString();

      const flowerTemplates: THREE.BufferGeometry[] = [];
      for (let k = 0; k < 3; k++) {
        flowerTemplates.push(
          buildSculptedVineFlower(
            floralType,
            cfg.colorOrnament,
            centerColor,
            cfg.colorLeafBase,
            lod,
            rand
          )
        );
      }

      for (let rIdx = 0; rIdx < roots.length && ornCount < MAX_IVY_ORNAMENTS; rIdx++) {
        const root = roots[rIdx];
        for (let i = 3; i < root.nodes.length && ornCount < MAX_IVY_ORNAMENTS; i += 2) {
          if (rand() > cfg.ornamentDensity * 0.65) continue;
          const node = root.nodes[i];
          const scale = cfg.ornamentSize * (isHangingFlower ? 0.58 : 0.72) * (0.78 + rand() * 0.44);
          const ornGeo = flowerTemplates[(ornCount + rIdx) % flowerTemplates.length].clone();
          ornGeo.scale(scale, scale, scale);

          if (isHangingFlower) {
            ornGeo.rotateY(rand() * Math.PI * 2);
          } else {
            const outDir = node.normal.clone().add(new THREE.Vector3(0, 0.35, 0)).normalize();
            const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), outDir);
            ornGeo.applyQuaternion(q);
          }

          const outPush = node.normal.clone().multiplyScalar(cfg.stemRadius * 1.35 + 0.015);
          ornGeo.translate(
            node.pos.x + outPush.x,
            node.pos.y + outPush.y,
            node.pos.z + outPush.z
          );
          ornamentGeos.push(ornGeo);
          ornCount++;
        }
      }
      flowerTemplates.forEach((t) => t.dispose());
    } else {
      const ornTemplate = buildIvyOrnamentTemplate(
        cfg.ornamentType as NonFloralIvyOrnament,
        lod
      );
      const isHangingGravity =
        cfg.ornamentType === 'spore_lanterns' ||
        cfg.ornamentType === 'winged_samaras' ||
        cfg.ornamentType === 'seed_pods';

      const ornBaseCol = new THREE.Color(cfg.colorOrnament);
      const ornHiCol = ornBaseCol.clone().lerp(new THREE.Color('#ffffff'), 0.28);

      for (let rIdx = 0; rIdx < roots.length && ornCount < MAX_IVY_ORNAMENTS; rIdx++) {
        const root = roots[rIdx];
        for (let i = 3; i < root.nodes.length && ornCount < MAX_IVY_ORNAMENTS; i += 2) {
          if (rand() > cfg.ornamentDensity * 0.65) continue;
          const node = root.nodes[i];
          const scale = cfg.ornamentSize * (0.75 + rand() * 0.48);
          const ornGeo = ornTemplate.mainGeo.clone();
          ornGeo.scale(scale, scale, scale);

          if (isHangingGravity) {
            ornGeo.rotateY(rand() * Math.PI * 2);
          } else {
            const outDir = node.normal.clone().add(new THREE.Vector3(0, 0.35, 0)).normalize();
            const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), outDir);
            ornGeo.applyQuaternion(q);
          }

          const outPush = node.normal.clone().multiplyScalar(cfg.stemRadius * 1.4 + 0.018);
          ornGeo.translate(
            node.pos.x + outPush.x,
            node.pos.y + outPush.y,
            node.pos.z + outPush.z
          );
          colorizeGeometryGradient(
            ornGeo,
            '#' + ornBaseCol.getHexString(),
            '#' + ornHiCol.getHexString(),
            rand,
            0.07
          );
          ornamentGeos.push(ornGeo);
          ornCount++;
        }
      }
      ornTemplate.mainGeo.dispose();
    }
  }

  return {
    stemGeo: mergeSafe(stemGeos),
    foliageGeo: mergeSafe(foliageGeos),
    ornamentGeo: mergeSafe(ornamentGeos),
  };
}

/**
 * Generates mesh-crawling procedural ivy with spatial collision, adhesion, and gravity simulation
 * over the active host botanical mesh (`trunkGeos` and optionally `foliageGeos`).
 */
export function generateMeshCrawlingIvy(
  trunkGeos: THREE.BufferGeometry[],
  foliageGeos: THREE.BufferGeometry[],
  p: TreeParams,
  rand: () => number,
  lod: PolygonLOD = 'medium'
): {
  stemGeo: THREE.BufferGeometry | null;
  foliageGeo: THREE.BufferGeometry | null;
  ornamentGeo: THREE.BufferGeometry | null;
} {
  const cfg: ClimbingIvyConfig = {
    ...DEFAULT_IVY_CONFIG,
    ...(p.ivyConfig || {}),
  };
  if (!cfg.enabled) {
    return { stemGeo: null, foliageGeo: null, ornamentGeo: null };
  }

  const grid = buildSurfaceColliderGrid(
    trunkGeos,
    foliageGeos,
    cfg.climbCanopy,
    cfg.maxAdhesionDist
  );
  if (!grid) {
    return { stemGeo: null, foliageGeo: null, ornamentGeo: null };
  }

  const roots = simulateIvyGrowth(grid, cfg, rand);
  return birthIvyGeometry(roots, cfg, lod, rand);
}
