import * as THREE from 'three';
import type { RootButtressSpec, WeldedRootTubeStyle } from './roots/rootSystem';
import {
  BarkType,
  CurveControlPoint,
  CustomSculptTreeConfig,
  IvyLeafShape,
  LocalDetailZone,
  PolygonLOD,
  SculptBaseContourProfile,
  SculptControlPoint,
  SculptFruitType,
  SculptLeafShape,
  SculptLimbArchetype,
  SculptLimbKind,
  SculptLimbNode,
  SculptRootStyle,
  SculptSeedType,
  SurfaceSculptStamp,
  TonalShaderMode,
  TreeParams,
  VeteranTrunkConfig,
  VineFlowerType,
} from '../types/botany';
export type { RootButtressSpec } from './roots/rootSystem';
import { ensureStandardAttributes, colorizeGeometryGradient } from './foliageGenerator';
import { isBarkWithIntrinsicColor } from './proceduralTextures';
import {
  VINE_LEAF_SHAPE_META,
  buildOrganicDeformedVineTube,
  buildSculptedVineFlower,
  buildSculptedVineLeaf,
} from './vineBotanyPrimitives';
import { generateComposedBotanicalGeometry } from './composedElementGenerator';
import { buildCustomLeafGeometry } from './customLeafBuilder';
import { CanopyNode, evaluateCrownEnvelopeRatio } from './volumetricCanopy';
import { evaluateParametricCurve } from '../utils/speedTreeCurves';

export const SCULPT_ROOT_STYLE_META: Record<SculptRootStyle, { label: string }> = {
  auto: { label: '✨ Automático (Según Especie del Tronco)' },
  buttress_wood: { label: '🌳 Raíces Tabulares / Leñosas' },
  palm_fibrous: { label: '🌴 Cepellón Fibroso de Palmera (Adventicias)' },
  stilt_arch: { label: '🕸️ Raíces Zanco / Aéreas (Manglar / Pandanus)' },
};

const CONTOUR_BINS = 72;

export function buildPresetRadialContour(
  lobeCount: number,
  valleyDepth: number,
  asymmetry = 0.12,
  phase = 0.25
): number[] {
  const bins: number[] = [];
  for (let k = 0; k < CONTOUR_BINS; k++) {
    const theta = (k / CONTOUR_BINS) * Math.PI * 2;
    const primary = Math.cos(theta * lobeCount + phase + Math.sin(theta * 2) * asymmetry * 1.4);
    const harmonic = Math.cos(theta * (lobeCount * 2 - 1) - phase * 1.3) * 0.24;
    const bulge = Math.sin(theta * 3 + 0.7) * asymmetry;
    const shaped = primary >= 0 ? Math.pow(primary, 0.75) : -Math.pow(-primary, 1.35);
    const r = 1.0 + (shaped * 0.72 + harmonic + bulge) * valleyDepth;
    bins.push(Number(THREE.MathUtils.clamp(r, 0.24, 2.25).toFixed(3)));
  }
  return bins;
}

export const SCULPT_CONTOUR_PRESETS: Array<{
  id: string;
  label: string;
  profile: SculptBaseContourProfile;
}> = [
  {
    id: 'tule_star',
    label: '⭐ Tule / Ciprés (8 Lóbulos)',
    profile: {
      radialProfile: buildPresetRadialContour(8, 0.44, 0.14, 0.2),
      blendHeightFrac: 0.82,
      reliefScale: 1.05,
    },
  },
  {
    id: 'ceiba_buttress',
    label: '🏛️ Ceiba / Tabular (5 Contrabuertes)',
    profile: {
      radialProfile: buildPresetRadialContour(5, 0.56, 0.16, 0.5),
      blendHeightFrac: 0.65,
      reliefScale: 1.15,
    },
  },
  {
    id: 'strangler_folds',
    label: '🌀 Estrangulador / Pliegues (11 Flancos)',
    profile: {
      radialProfile: buildPresetRadialContour(11, 0.38, 0.18, 0.9),
      blendHeightFrac: 0.94,
      reliefScale: 1.0,
    },
  },
  {
    id: 'organic_burl',
    label: '🪵 Orgánico Asimétrico',
    profile: {
      radialProfile: buildPresetRadialContour(4, 0.34, 0.35, 1.1),
      blendHeightFrac: 0.75,
      reliefScale: 0.95,
    },
  },
];

/**
 * Converts a closed 2D top-down polygon (coordinates around center (0,0))
 * into a smooth 72-bin polar radial multiplier table [0, 2*PI).
 */
export function polygonToRadialContour(
  points: Array<{ x: number; y: number }>,
  numBins = CONTOUR_BINS
): number[] {
  if (!points || points.length < 3) {
    return Array.from({ length: numBins }, () => 1.0);
  }
  const closed = [...points, points[0]];
  const rawBins: number[] = new Array(numBins).fill(0);
  const hitFlags: boolean[] = new Array(numBins).fill(false);

  for (let k = 0; k < numBins; k++) {
    const theta = (k / numBins) * Math.PI * 2;
    const dx = Math.cos(theta);
    // Pad canvas Y points downward (+Z); theta sin corresponds to -Y on pad so orientation matches 3D viewer!
    const dy = -Math.sin(theta);
    let maxDist = 0;

    for (let i = 0; i < closed.length - 1; i++) {
      const x1 = closed[i].x;
      const y1 = closed[i].y;
      const x2 = closed[i + 1].x;
      const y2 = closed[i + 1].y;
      const sx = x2 - x1;
      const sy = y2 - y1;
      const denom = dx * sy - dy * sx;
      if (Math.abs(denom) < 1e-6) continue;
      const t = (x1 * sy - y1 * sx) / denom;
      const u = (x1 * dy - y1 * dx) / denom;
      if (t > 1e-4 && u >= -0.02 && u <= 1.02) {
        if (t > maxDist) maxDist = t;
      }
    }
    if (maxDist > 1e-4) {
      rawBins[k] = maxDist;
      hitFlags[k] = true;
    }
  }

  // Fill any unhit ray angles by angular neighbor interpolation
  const anyHit = hitFlags.some(Boolean);
  if (!anyHit) {
    return Array.from({ length: numBins }, () => 1.0);
  }
  for (let k = 0; k < numBins; k++) {
    if (!hitFlags[k]) {
      let fwd = 1;
      while (fwd < numBins && !hitFlags[(k + fwd) % numBins]) fwd++;
      let bwd = 1;
      while (bwd < numBins && !hitFlags[(k - bwd + numBins) % numBins]) bwd++;
      const rF = rawBins[(k + fwd) % numBins];
      const rB = rawBins[(k - bwd + numBins) % numBins];
      rawBins[k] = (rF * bwd + rB * fwd) / Math.max(1, fwd + bwd);
    }
  }

  // Normalize so mean radius = 1.0 (Grosor Base controls overall physical trunk size)
  const meanR = rawBins.reduce((a, b) => a + b, 0) / numBins;
  const norm = rawBins.map((v) => v / Math.max(0.05, meanR));

  // One light circular smoothing pass removes jitter without blunting deep fluted bays
  return norm.map((_, k) => {
    const prev = norm[(k - 1 + numBins) % numBins];
    const curr = norm[k];
    const next = norm[(k + 1) % numBins];
    return Number(THREE.MathUtils.clamp(prev * 0.18 + curr * 0.64 + next * 0.18, 0.22, 2.35).toFixed(3));
  });
}

function samplePolarContour(radialProfile: number[], theta: number): number {
  const n = radialProfile.length;
  if (n === 0) return 1.0;
  let normTheta = theta % (Math.PI * 2);
  if (normTheta < 0) normTheta += Math.PI * 2;
  const f = (normTheta / (Math.PI * 2)) * n;
  const i0 = Math.floor(f) % n;
  const i1 = (i0 + 1) % n;
  const frac = f - Math.floor(f);
  return THREE.MathUtils.lerp(radialProfile[i0], radialProfile[i1], frac);
}

export const SCULPT_LEAF_SHAPE_META: Record<
  SculptLeafShape,
  { label: string; group: 'palms' | 'broadleaf' | 'conifers' | 'tropical' }
> = {
  palm_pinnate_coconut: {
    label: '1. 🌴 Palma Pinnada Arqueada (Cocotero / Cocos)',
    group: 'palms',
  },
  palm_date_phoenix: {
    label: '2. 🌴 Palma Datilera / Canaria Plumosa (Phoenix)',
    group: 'palms',
  },
  palm_fan_washingtonia: {
    label: '3. 🌴 Palma en Abanico Costapalmada (Washingtonia / Sabal)',
    group: 'palms',
  },
  palm_queen_syagrus: {
    label: '4. 🌴 Palma Reina Colgante en Cortina (Syagrus)',
    group: 'palms',
  },
  palm_travelers_ravenala: {
    label: '5. 🌴 Palma del Viajero / Ave del Paraíso (Ravenala)',
    group: 'palms',
  },
  palm_cycad_stiff: {
    label: '6. 🌴 Cícada / Palma Sagú Coriácea Rígida (Cycas)',
    group: 'palms',
  },
  palm_banana_musa: {
    label: '7. 🍌 Hoja Ancha de Platanera / Banano (Musa)',
    group: 'palms',
  },
  broadleaf_oak_lobed: {
    label: '8. 🌳 Hoja Lobulada de Roble / Encina (Quercus)',
    group: 'broadleaf',
  },
  broadleaf_ovate: {
    label: '9. 🌳 Hoja Ovalada Aserrada (Haya / Abedul / Álamo)',
    group: 'broadleaf',
  },
  english_ivy_5lobe: { label: `10. ${VINE_LEAF_SHAPE_META.english_ivy_5lobe.label.replace(/^\d+\.\s*/, '')}`, group: 'broadleaf' },
  heart_cordate: { label: `11. ${VINE_LEAF_SHAPE_META.heart_cordate.label.replace(/^\d+\.\s*/, '')}`, group: 'broadleaf' },
  grape_vine_lobed: { label: `12. ${VINE_LEAF_SHAPE_META.grape_vine_lobed.label.replace(/^\d+\.\s*/, '')}`, group: 'broadleaf' },
  morning_glory_ivy: { label: `13. ${VINE_LEAF_SHAPE_META.morning_glory_ivy.label.replace(/^\d+\.\s*/, '')}`, group: 'broadleaf' },
  passionfruit_trilobe: { label: `14. ${VINE_LEAF_SHAPE_META.passionfruit_trilobe.label.replace(/^\d+\.\s*/, '')}`, group: 'broadleaf' },
  jasmine_compound: { label: `15. ${VINE_LEAF_SHAPE_META.jasmine_compound.label.replace(/^\d+\.\s*/, '')}`, group: 'broadleaf' },
  maple_palmate: { label: `16. ${VINE_LEAF_SHAPE_META.maple_palmate.label.replace(/^\d+\.\s*/, '')}`, group: 'broadleaf' },
  lanceolate_willow: { label: `17. ${VINE_LEAF_SHAPE_META.lanceolate_willow.label.replace(/^\d+\.\s*/, '')}`, group: 'broadleaf' },
  ginkgo_fan: { label: `18. ${VINE_LEAF_SHAPE_META.ginkgo_fan.label.replace(/^\d+\.\s*/, '')}`, group: 'broadleaf' },
  monstera_fenestrated: { label: `19. ${VINE_LEAF_SHAPE_META.monstera_fenestrated.label.replace(/^\d+\.\s*/, '')}`, group: 'tropical' },
  fern_pinna: { label: `20. ${VINE_LEAF_SHAPE_META.fern_pinna.label.replace(/^\d+\.\s*/, '')}`, group: 'tropical' },
  bamboo_culm_spray: {
    label: '21. 🎋 Follaje Plumoso en Ramillete (Bambú)',
    group: 'tropical',
  },
  succulent_rosette_agave: {
    label: '22. 🌵 Pencas Carnosas en Espada (Agave / Yuca / Aloe)',
    group: 'tropical',
  },
  conifer_needles: {
    label: '23. 🌲 Acículas / Agujas de Conífera (Abeto / Pino)',
    group: 'conifers',
  },
  conifer_scales: {
    label: '24. 🌲 Escamas Imbricadas de Conífera (Ciprés / Secuoya)',
    group: 'conifers',
  },
};

export const SCULPT_SEED_TYPE_META: Record<
  Exclude<SculptSeedType, 'none'>,
  { label: string; defaultMain: string; defaultAccent: string }
> = {
  winged_samaras: {
    label: '1. Sámaras Aladas (Arce / Fresno)',
    defaultMain: '#a3a83b',
    defaultAccent: '#d97706',
  },
  pine_cones: {
    label: '2. Piñas Leñosas / Estróbilos Escamosos',
    defaultMain: '#6b4226',
    defaultAccent: '#b4783e',
  },
  hanging_pods: {
    label: '3. Vainas Colgantes / Legumbres',
    defaultMain: '#4d7c0f',
    defaultAccent: '#ca8a04',
  },
  dandelion_pappus: {
    label: '4. Vilanos Plumosos / Estrellas de Dispersión',
    defaultMain: '#e2e8f0',
    defaultAccent: '#fef08a',
  },
  acorns_nuts: {
    label: '5. Bellotas / Avellanas con Cúpula',
    defaultMain: '#784824',
    defaultAccent: '#b48a3e',
  },
};

export const SCULPT_FRUIT_TYPE_META: Record<
  Exclude<SculptFruitType, 'none'>,
  { label: string; defaultMain: string; defaultHighlight: string }
> = {
  apple_pome: {
    label: '1. Pomos / Manzanas con Pedúnculo y Cáliz',
    defaultMain: '#dc2626',
    defaultHighlight: '#fde047',
  },
  berry_clusters: {
    label: '2. Racimos de Bayas Silvestres / Uvas',
    defaultMain: '#581c87',
    defaultHighlight: '#a855f7',
  },
  hanging_drupes: {
    label: '3. Drupas / Cerezas Pareadas Colgantes',
    defaultMain: '#be123c',
    defaultHighlight: '#fb7185',
  },
  pomegranate_crowned: {
    label: '4. Granadas / Frutos Coronados Costillados',
    defaultMain: '#9f1239',
    defaultHighlight: '#f97316',
  },
  citrus_globes: {
    label: '5. Cítricos / Naranjas & Limones con Hojita',
    defaultMain: '#ea580c',
    defaultHighlight: '#facc15',
  },
  exotic_lantern_pods: {
    label: '6. Cápsulas / Faroles Exóticos Costillados',
    defaultMain: '#d97706',
    defaultHighlight: '#fef08a',
  },
};

export interface ResolvedSculptLimb {
  id: string;
  kind: SculptLimbKind;
  level: number;
  parentId: string | null;
  points: THREE.Vector3[];
  curve: THREE.CatmullRomCurve3;
  radiusStart: number;
  radiusEnd: number;
}

export interface SculptWoodBucket {
  key: string;
  meshName: 'Trunk_And_Branches' | 'Sculpt_Roots';
  barkType: BarkType;
  colorHex: string;
  secondaryHex: string;
  roughness: number;
  geos: THREE.BufferGeometry[];
}

export interface SculptFoliageBucket {
  key: string;
  meshName: 'Sculpt_Leaves' | 'Sculpt_Flowers' | 'Sculpt_Seeds' | 'Sculpt_Fruits';
  tonalMode: TonalShaderMode;
  colorMain: string;
  colorTip: string;
  translucency: number;
  glossiness: number;
  geos: THREE.BufferGeometry[];
}

export interface GeneratedSculptTreeGeometries {
  trunkGeos: THREE.BufferGeometry[];
  rootGeos: THREE.BufferGeometry[];
  leafGeos: THREE.BufferGeometry[];
  flowerGeos: THREE.BufferGeometry[];
  seedGeos: THREE.BufferGeometry[];
  fruitGeos: THREE.BufferGeometry[];
  woodBuckets?: SculptWoodBucket[];
  foliageBuckets?: SculptFoliageBucket[];
  resolvedLimbs: ResolvedSculptLimb[];
  canopyNodes: CanopyNode[];
}

function seededRand(seedVal: number): () => number {
  let s = Math.abs(Math.floor(seedVal || 1)) % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function createBlankSculptConfig(): CustomSculptTreeConfig {
  return {
    limbs: [],
    activeLimbArchetype: 'wood',
    rootsEnabled: true,
    rootStyle: 'auto',
    autoRootsCount: 5,
    rootBarkType: 'fissured',
    rootColor: '#4f3524',
    rootColorVariation: 0.28,
    rootLength: 1.15,
    rootThickness: 1.0,
    rootDeformation: 0.45,
    trunkBarkType: 'fissured',
    trunkColor: '#5c4033',
    trunkSecondaryColor: '#75573e',
    trunkRoughness: 0.84,
    trunkVariation: 0.36,
    branchTaper: 0.65,
    gravityStrength: 0.15,
    windDirectionDeg: 30,
    windStaticBend: 0.0,
    autoSubTwigsDensity: 0.65,
    leaves: {
      enabled: true,
      shape: 'jasmine_compound',
      density: 0.85,
      scale: 0.85,
      colorMain: '#2e7d32',
      colorTip: '#84cc16',
      variation: 0.28,
      tonalMode: 'natural_botanical',
      translucency: 0.14,
      glossiness: 0.26,
      gravityDroop: 0.12,
      onlyOnTips: true,
      minBranchLevel: 2,
    },
    flowers: {
      enabled: false,
      type: 'climbing_rose_rosette',
      density: 0.45,
      scale: 0.72,
      colorPetal: '#f472b6',
      colorCenter: '#fde047',
      variation: 0.25,
      tonalMode: 'natural_botanical',
      translucency: 0.22,
      glossiness: 0.34,
      gravityDroop: 0.1,
      minBranchLevel: 1,
    },
    seeds: {
      enabled: false,
      type: 'winged_samaras',
      density: 0.42,
      scale: 0.75,
      colorMain: '#a3a83b',
      colorAccent: '#d97706',
      variation: 0.25,
      tonalMode: 'natural_botanical',
      glossiness: 0.22,
      gravityDroop: 0.48,
      minBranchLevel: 1,
    },
    fruits: {
      enabled: false,
      type: 'apple_pome',
      density: 0.4,
      scale: 0.75,
      colorMain: '#dc2626',
      colorHighlight: '#fde047',
      variation: 0.24,
      tonalMode: 'natural_botanical',
      translucency: 0.08,
      glossiness: 0.48,
      gravityDroop: 0.82,
      minBranchLevel: 1,
    },
    knots: {
      enabled: true,
      density: 0.45,
      size: 0.85,
      holeDepth: 0.65,
      stubLength: 0.45,
      knotType: 'callus_scar',
      manualKnots: [],
    },
    veteranTrunk: {
      treeAge: 0.45,
      lenticelsIntensity: 0.35,
      fissureDepth: 0.45,
      barkPeeling: 0.25,
      defensiveSpines: 0.0,
      leafScars: 0.30,
      resinExudation: 0.20,
      adventitiousRoots: 0.0,
      lichenCoverage: 0.35,
      mossCoverage: 0.40,
      bracketFungi: 0.0,
      hollowTrunkCavity: 0.0,
    },
  };
}

export function createStarterSculptConfig(): CustomSculptTreeConfig {
  const base = createBlankSculptConfig();
  const trunkId = 'limb_starter_trunk';
  const branchIds = [
    'limb_starter_b1',
    'limb_starter_b2',
    'limb_starter_b3',
    'limb_starter_b4',
  ];
  const limbs: SculptLimbNode[] = [
    {
      id: trunkId,
      kind: 'trunk',
      parentId: null,
      parentT: 0,
      level: 0,
      points: [
        { x: 0, y: 0, z: 0 },
        { x: -0.14, y: 1.05, z: 0.08 },
        { x: 0.16, y: 2.25, z: -0.06 },
        { x: 0.04, y: 3.35, z: 0.04 },
      ],
      radiusStart: 0.26,
      radiusEnd: 0.1,
      gnarl: 0.32,
      gravityWeight: 0,
    },
    {
      id: branchIds[0],
      kind: 'branch',
      parentId: trunkId,
      parentT: 0.56,
      level: 1,
      points: [
        { x: 0.05, y: 1.82, z: -0.02 },
        { x: -0.68, y: 2.25, z: 0.38 },
        { x: -1.36, y: 2.68, z: 0.72 },
      ],
      radiusStart: 0.11,
      radiusEnd: 0.042,
      gnarl: 0.34,
      gravityWeight: 0,
    },
    {
      id: branchIds[1],
      kind: 'branch',
      parentId: trunkId,
      parentT: 0.72,
      level: 1,
      points: [
        { x: 0.12, y: 2.4, z: -0.04 },
        { x: 0.72, y: 2.86, z: -0.45 },
        { x: 1.42, y: 3.32, z: -0.78 },
      ],
      radiusStart: 0.095,
      radiusEnd: 0.036,
      gnarl: 0.34,
      gravityWeight: 0,
    },
    {
      id: branchIds[2],
      kind: 'branch',
      parentId: trunkId,
      parentT: 0.84,
      level: 1,
      points: [
        { x: 0.09, y: 2.82, z: 0.0 },
        { x: -0.45, y: 3.35, z: -0.62 },
        { x: -0.98, y: 3.88, z: -1.12 },
      ],
      radiusStart: 0.085,
      radiusEnd: 0.032,
      gnarl: 0.3,
      gravityWeight: 0,
    },
    {
      id: branchIds[3],
      kind: 'branch',
      parentId: trunkId,
      parentT: 0.96,
      level: 1,
      points: [
        { x: 0.05, y: 3.22, z: 0.03 },
        { x: 0.38, y: 3.85, z: 0.56 },
        { x: 0.78, y: 4.42, z: 0.92 },
      ],
      radiusStart: 0.078,
      radiusEnd: 0.028,
      gnarl: 0.28,
      gravityWeight: 0,
    },
    {
      id: 'limb_starter_tw1',
      kind: 'twig',
      parentId: branchIds[0],
      parentT: 0.6,
      level: 2,
      points: [
        { x: -0.78, y: 2.34, z: 0.42 },
        { x: -1.16, y: 2.66, z: -0.05 },
        { x: -1.55, y: 2.95, z: -0.42 },
      ],
      radiusStart: 0.038,
      radiusEnd: 0.015,
      gnarl: 0.25,
      gravityWeight: 0,
    },
    {
      id: 'limb_starter_tw2',
      kind: 'twig',
      parentId: branchIds[1],
      parentT: 0.58,
      level: 2,
      points: [
        { x: 0.82, y: 2.94, z: -0.48 },
        { x: 1.24, y: 3.24, z: 0.14 },
        { x: 1.62, y: 3.55, z: 0.62 },
      ],
      radiusStart: 0.036,
      radiusEnd: 0.014,
      gnarl: 0.25,
      gravityWeight: 0,
    },
    {
      id: 'limb_starter_tw3',
      kind: 'twig',
      parentId: branchIds[2],
      parentT: 0.62,
      level: 2,
      points: [
        { x: -0.56, y: 3.46, z: -0.72 },
        { x: 0.06, y: 3.88, z: -0.96 },
        { x: 0.58, y: 4.22, z: -1.12 },
      ],
      radiusStart: 0.032,
      radiusEnd: 0.012,
      gnarl: 0.25,
      gravityWeight: 0,
    },
    {
      id: 'limb_starter_tw4',
      kind: 'twig',
      parentId: branchIds[3],
      parentT: 0.64,
      level: 2,
      points: [
        { x: 0.48, y: 3.98, z: 0.65 },
        { x: -0.04, y: 4.35, z: 0.92 },
        { x: -0.52, y: 4.65, z: 1.08 },
      ],
      radiusStart: 0.03,
      radiusEnd: 0.012,
      gnarl: 0.25,
      gravityWeight: 0,
    },
  ];
  return {
    ...base,
    limbs,
    autoSubTwigsDensity: 0.35,
  };
}

/**
 * Starter editable sculpted Mega-Trunk (Árbol del Tule / Ahuehuete style):
 * Colossal wide deeply-fluted trunk base with woody burl knots, fused cathedral ribs & spreading boughs.
 */
export function createMegaTuleSculptConfig(): CustomSculptTreeConfig {
  const base = createBlankSculptConfig();
  const trunkId = 'limb_tule_mega_trunk';
  const branchConfigs = [
    { id: 'limb_tule_b1', yaw: 0.25, len: 3.8, startY: 3.9, endY: 6.4, r0: 0.56, r1: 0.16 },
    { id: 'limb_tule_b2', yaw: 1.35, len: 4.1, startY: 4.2, endY: 6.8, r0: 0.52, r1: 0.15 },
    { id: 'limb_tule_b3', yaw: 2.45, len: 3.9, startY: 3.8, endY: 6.3, r0: 0.55, r1: 0.16 },
    { id: 'limb_tule_b4', yaw: 3.55, len: 4.3, startY: 4.4, endY: 7.0, r0: 0.50, r1: 0.14 },
    { id: 'limb_tule_b5', yaw: 4.65, len: 3.7, startY: 4.0, endY: 6.5, r0: 0.54, r1: 0.15 },
    { id: 'limb_tule_b6', yaw: 5.55, len: 3.6, startY: 4.5, endY: 7.1, r0: 0.48, r1: 0.14 },
  ];

  const limbs: SculptLimbNode[] = [
    {
      id: trunkId,
      kind: 'trunk',
      parentId: null,
      parentT: 0,
      level: 0,
      points: [
        { x: 0, y: 0, z: 0 },
        { x: 0.12, y: 1.5, z: -0.06 },
        { x: -0.08, y: 3.2, z: 0.10 },
        { x: 0.05, y: 5.2, z: -0.04 },
      ],
      radiusStart: 1.55,
      radiusEnd: 0.78,
      gnarl: 0.42,
      gravityWeight: 0.05,
      limbArchetype: 'tule_fluted',
      barkTypeOverride: 'stringybark_cedar',
      colorOverride: '#a38e78',
      secondaryColorOverride: '#bfab95',
    },
  ];

  branchConfigs.forEach((b, idx) => {
    const tAttach = THREE.MathUtils.clamp(b.startY / 5.2, 0.55, 0.94);
    const sx = Math.cos(b.yaw) * 0.55;
    const sz = Math.sin(b.yaw) * 0.55;
    limbs.push({
      id: b.id,
      kind: 'branch',
      parentId: trunkId,
      parentT: Number(tAttach.toFixed(2)),
      level: 1,
      points: [
        { x: sx, y: b.startY, z: sz },
        {
          x: Math.cos(b.yaw + 0.12) * b.len * 0.55,
          y: THREE.MathUtils.lerp(b.startY, b.endY, 0.58),
          z: Math.sin(b.yaw + 0.12) * b.len * 0.55,
        },
        {
          x: Math.cos(b.yaw - 0.08) * b.len,
          y: b.endY,
          z: Math.sin(b.yaw - 0.08) * b.len,
        },
      ],
      radiusStart: b.r0,
      radiusEnd: b.r1,
      gnarl: 0.36,
      gravityWeight: 0.12,
    });

    const twYaw = b.yaw + (idx % 2 === 0 ? 0.38 : -0.38);
    const twStart = {
      x: Math.cos(b.yaw + 0.12) * b.len * 0.58,
      y: THREE.MathUtils.lerp(b.startY, b.endY, 0.62),
      z: Math.sin(b.yaw + 0.12) * b.len * 0.58,
    };
    limbs.push({
      id: `${b.id}_tw`,
      kind: 'twig',
      parentId: b.id,
      parentT: 0.58,
      level: 2,
      points: [
        twStart,
        {
          x: twStart.x + Math.cos(twYaw) * 1.15,
          y: twStart.y + 0.85,
          z: twStart.z + Math.sin(twYaw) * 1.15,
        },
        {
          x: twStart.x + Math.cos(twYaw) * 2.15,
          y: twStart.y + 1.45,
          z: twStart.z + Math.sin(twYaw) * 2.15,
        },
      ],
      radiusStart: Number((b.r0 * 0.38).toFixed(3)),
      radiusEnd: 0.04,
      gnarl: 0.32,
      gravityWeight: 0.18,
    });
  });

  return {
    ...base,
    limbs,
    rootsEnabled: true,
    autoRootsCount: 10,
    rootBarkType: 'stringybark_cedar',
    rootColor: '#8f7b67',
    rootLength: 1.55,
    rootThickness: 1.35,
    rootDeformation: 0.62,
    trunkBarkType: 'stringybark_cedar',
    trunkColor: '#a38e78',
    trunkSecondaryColor: '#bfab95',
    trunkRoughness: 0.88,
    trunkVariation: 0.52,
    autoSubTwigsDensity: 0.72,
    knots: {
      enabled: true,
      density: 0.75,
      size: 1.25,
      holeDepth: 0.72,
      stubLength: 0.55,
      knotType: 'callus_scar',
      manualKnots: [
        { id: 'tule_burl_1', limbId: trunkId, t: 0.32, angleRad: 0.45, radius: 1.35, depth: 0.35, type: 'callus_scar' },
        { id: 'tule_burl_2', limbId: trunkId, t: 0.44, angleRad: 2.35, radius: 1.15, depth: 0.45, type: 'branch_stub' },
        { id: 'tule_burl_3', limbId: trunkId, t: 0.24, angleRad: 4.25, radius: 1.25, depth: 0.80, type: 'hollow_cavity' },
      ],
    },
    veteranTrunk: {
      treeAge: 0.92,
      lenticelsIntensity: 0.25,
      fissureDepth: 0.95,
      barkPeeling: 0.65,
      defensiveSpines: 0.0,
      leafScars: 0.35,
      resinExudation: 0.15,
      adventitiousRoots: 0.35,
      lichenCoverage: 0.52,
      mossCoverage: 0.48,
      bracketFungi: 0.25,
      hollowTrunkCavity: 0.35,
    },
    leaves: {
      ...base.leaves,
      enabled: true,
      shape: 'conifer_needles',
      density: 1.15,
      scale: 1.22,
      colorMain: '#2d572c',
      colorTip: '#8eb84e',
    },
  };
}

/**
 * Resolves hierarchical parent anchoring + gravity + wind deformation across all sculpted limbs.
 * Ensures child branches remain welded to parent curves whenever trunk nodes or physics move.
 */
export function resolveDeformedSculptLimbs(
  config: CustomSculptTreeConfig
): Map<string, ResolvedSculptLimb> {
  const resolved = new Map<string, ResolvedSculptLimb>();
  if (!config.limbs || config.limbs.length === 0) return resolved;

  // Sort parent-first: trunks (0) -> branches (1) -> twigs (2+) -> roots
  const ordered = [...config.limbs].sort((a, b) => {
    const aRoot = a.kind === 'root' ? 1 : 0;
    const bRoot = b.kind === 'root' ? 1 : 0;
    if (aRoot !== bRoot) return aRoot - bRoot;
    return (a.level ?? 0) - (b.level ?? 0);
  });

  const windRad = ((config.windDirectionDeg ?? 30) * Math.PI) / 180;
  const windDirX = Math.cos(windRad);
  const windDirZ = Math.sin(windRad);
  const windBend = THREE.MathUtils.clamp(config.windStaticBend ?? 0, -1.2, 1.8);
  const globalGrav = THREE.MathUtils.clamp(config.gravityStrength ?? 0.15, -1.2, 1.8);
  const taper = THREE.MathUtils.clamp(config.branchTaper ?? 0.65, 0.1, 1.0);

  for (const limb of ordered) {
    const rawPts = limb.points && limb.points.length >= 2
      ? limb.points.map((pt) => new THREE.Vector3(pt.x, pt.y, pt.z))
      : [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 1.0, 0)];

    // Maintain exact physical attachment to parent limb point with branch collar embed
    let r0 = Math.max(0.012, limb.radiusStart || 0.12);
    if (limb.parentId) {
      const parent = resolved.get(limb.parentId);
      if (parent) {
        const ptT = THREE.MathUtils.clamp(limb.parentT ?? 0.5, 0.0, 1.0);
        const anchorPos = parent.curve.getPointAt(ptT);
        const parentRad = THREE.MathUtils.lerp(parent.radiusStart, parent.radiusEnd, Math.pow(ptT, 0.85));

        // Leonardo da Vinci's Pipe Model: daughter limb diameter cannot exceed parent diameter at the joint
        const isTipFork = ptT >= 0.85;
        const maxAllowedR0 = isTipFork ? parentRad * 0.90 : parentRad * 0.72;
        if (r0 > maxAllowedR0) {
          const ratio = maxAllowedR0 / r0;
          r0 = maxAllowedR0;
          if (limb.radiusEnd) {
            limb.radiusEnd = Math.max(0.006, limb.radiusEnd * ratio);
          }
        }

        const outDir =
          rawPts.length >= 2
            ? rawPts[1].clone().sub(rawPts[0]).normalize()
            : new THREE.Vector3(0, 1, 0);

        const parentTan = parent.curve.getTangentAt(ptT).normalize();

        // Tip forks embed along parent tangent inside the crotch; lateral branches start at the parent centerline
        const sunkenBase = isTipFork
          ? anchorPos.clone().addScaledVector(parentTan, -parentRad * 0.28)
          : anchorPos.clone().addScaledVector(outDir, -parentRad * 0.12);

        const delta = sunkenBase.sub(rawPts[0]);
        for (const p of rawPts) {
          p.add(delta);
        }
      }
    }

    let approxLen = 0;
    for (let i = 1; i < rawPts.length; i++) {
      approxLen += rawPts[i].distanceTo(rawPts[i - 1]);
    }
    approxLen = Math.max(0.2, approxLen);

    const n = rawPts.length;
    const isRoot = limb.kind === 'root';
    const isTrunk = limb.kind === 'trunk';
    const limbGrav = globalGrav + (limb.gravityWeight ?? 0);

    const deformedPts = rawPts.map((pt, i) => {
      const u = n > 1 ? i / (n - 1) : 0;
      const out = pt.clone();
      if (!isRoot) {
        const gravScale = isTrunk ? 0.14 : 0.38;
        const windScale = isTrunk ? 0.24 : 0.48;
        const bendPow = u * u;
        out.y = Math.max(0.02 * (i === 0 ? 0 : 1), out.y - limbGrav * bendPow * approxLen * gravScale);
        if (Math.abs(windBend) > 0.002) {
          const heightWeight = THREE.MathUtils.clamp(out.y * 0.35 + u, 0.25, 1.4);
          out.x += windDirX * windBend * bendPow * approxLen * windScale * heightWeight * 0.72;
          out.z += windDirZ * windBend * bendPow * approxLen * windScale * heightWeight * 0.72;
        }
      } else {
        if (i === n - 1) {
          out.y = Math.min(-0.02, out.y);
        } else if (i > 0) {
          out.y = Math.max(-0.04, out.y);
        }
      }
      return out;
    });

    // Guard against degenerate zero-length duplicate points before CatmullRomCurve3
    const cleanCurvePts: THREE.Vector3[] = [deformedPts[0].clone()];
    for (let i = 1; i < deformedPts.length; i++) {
      if (deformedPts[i].distanceToSquared(cleanCurvePts[cleanCurvePts.length - 1]) > 1e-5) {
        cleanCurvePts.push(deformedPts[i].clone());
      }
    }
    if (cleanCurvePts.length < 2) {
      cleanCurvePts.push(deformedPts[0].clone().add(new THREE.Vector3(0, 0.08, 0)));
    }

    const rEndRaw = Math.max(0.008, limb.radiusEnd || r0 * (1 - taper * 0.58));
    // Maintain realistic botanical wood thickness (anti-horn protection: never collapse to zero)
    const r1 = THREE.MathUtils.clamp(Math.min(rEndRaw * (1.18 - taper * 0.35), r0 * 0.92), 0.008, r0 * 0.96);

    resolved.set(limb.id, {
      id: limb.id,
      kind: limb.kind,
      level: limb.level ?? 0,
      parentId: limb.parentId ?? null,
      points: deformedPts,
      curve: new THREE.CatmullRomCurve3(cleanCurvePts),
      radiusStart: r0,
      radiusEnd: r1,
    });
  }

  return resolved;
}

function buildCapDome(
  center: THREE.Vector3,
  radius: number,
  colorHex: string,
  rand: () => number
): THREE.BufferGeometry {
  const cap = new THREE.IcosahedronGeometry(Math.max(0.006, radius * 0.94), 1);
  cap.scale(1, 0.45, 1);
  cap.translate(center.x, center.y, center.z);
  const std = ensureStandardAttributes(cap);
  const cDark = '#' + new THREE.Color(colorHex).multiplyScalar(0.78).getHexString();
  colorizeGeometryGradient(std, cDark, colorHex, rand, 0.04);
  return std;
}

function buildConiferNeedleTuft(
  colMain: string,
  colTip: string,
  lod: PolygonLOD,
  rand: () => number
): THREE.BufferGeometry {
  const count = lod === 'low' ? 5 : 7;
  const parts: THREE.BufferGeometry[] = [];
  for (let k = 0; k < count; k++) {
    const yaw = ((k / Math.max(1, count - 1)) - 0.5) * 1.25 + (rand() - 0.5) * 0.12;
    const pitch = -0.2 + (k % 2) * 0.18;
    const len = 0.68 + (k % 3) * 0.12;
    const needle = new THREE.CylinderGeometry(0.005, 0.016, len, 3, 1);
    needle.translate(0, len * 0.5, 0);
    needle.rotateX(Math.PI * 0.5 + pitch);
    needle.rotateY(yaw);
    const nStd = ensureStandardAttributes(needle);
    colorizeGeometryGradient(nStd, colMain, colTip, rand, 0.05);
    parts.push(nStd);
  }
  const merged = new THREE.BufferGeometry();
  const totalCount = parts.reduce((acc, g) => acc + g.attributes.position.count, 0);
  const pos = new Float32Array(totalCount * 3);
  const nrm = new Float32Array(totalCount * 3);
  const uvs = new Float32Array(totalCount * 2);
  const col = new Float32Array(totalCount * 3);
  let vOff = 0;
  for (const part of parts) {
    const c = part.attributes.position.count;
    pos.set(part.attributes.position.array as Float32Array, vOff * 3);
    nrm.set(part.attributes.normal.array as Float32Array, vOff * 3);
    uvs.set(part.attributes.uv.array as Float32Array, vOff * 2);
    col.set(part.attributes.color.array as Float32Array, vOff * 3);
    vOff += c;
    part.dispose();
  }
  merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  merged.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return merged;
}

function mergeSimpleParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const stdParts = parts.map((g) => ensureStandardAttributes(g));
  const total = stdParts.reduce((acc, g) => acc + g.attributes.position.count, 0);
  const pos = new Float32Array(total * 3);
  const nrm = new Float32Array(total * 3);
  const uvs = new Float32Array(total * 2);
  const col = new Float32Array(total * 3);
  let vOff = 0;
  for (const g of stdParts) {
    const c = g.attributes.position.count;
    pos.set(g.attributes.position.array as Float32Array, vOff * 3);
    nrm.set(g.attributes.normal.array as Float32Array, vOff * 3);
    uvs.set(g.attributes.uv.array as Float32Array, vOff * 2);
    col.set(g.attributes.color.array as Float32Array, vOff * 3);
    vOff += c;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return out;
}

/**
 * Dense fibrous palm adventitious root-bole ("cepejón de raicillas fibrosas") + dark root boss collar.
 */
export function buildSculptPalmFibrousRootBole(
  basePos: THREE.Vector3,
  baseRadius: number,
  rand: () => number,
  opts: {
    countMult?: number;
    lenMult?: number;
    thickMult?: number;
    baseHex?: string;
    tipHex?: string;
  } = {}
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const countMult = THREE.MathUtils.clamp(opts.countMult ?? 1.0, 0.25, 2.2);
  const lenMult = THREE.MathUtils.clamp(opts.lenMult ?? 1.0, 0.35, 2.6);
  const thickMult = THREE.MathUtils.clamp(opts.thickMult ?? 1.0, 0.35, 2.2);

  const cCollarDark = new THREE.Color(opts.baseHex || '#2a1f18').lerp(new THREE.Color('#18110c'), 0.55);
  const cMid = new THREE.Color(opts.baseHex || '#4a3829');
  const cTip = new THREE.Color(opts.tipHex || '#75614c');

  // Compact dark damp root-boss collar hugging the palm base
  const bossH = Math.max(0.12, Math.min(0.32, baseRadius * 0.95));
  const boss = new THREE.CylinderGeometry(baseRadius * 0.96, baseRadius * 1.18, bossH, 16, 2);
  boss.translate(basePos.x, basePos.y + bossH * 0.42, basePos.z);
  const bossStd = ensureStandardAttributes(boss);
  colorizeGeometryGradient(
    bossStd,
    '#' + cCollarDark.getHexString(),
    '#' + cMid.getHexString(),
    rand,
    0.05
  );
  parts.push(bossStd);

  // Sinuous interwoven fibrous adventitious rootlets
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const rootCount = Math.max(24, Math.round(135 * countMult));

  for (let i = 0; i < rootCount; i++) {
    const angle = (i / rootCount) * Math.PI * 2 + (rand() - 0.5) * 0.34;
    const hTier = rand();
    const startY = basePos.y + 0.03 + hTier * Math.max(0.14, baseRadius * 0.68);
    const startR = baseRadius * (0.86 + hTier * 0.16);

    const p0 = new THREE.Vector3(
      basePos.x + Math.cos(angle) * startR,
      startY,
      basePos.z + Math.sin(angle) * startR
    );
    const reach = baseRadius * (1.85 + (1 - hTier) * 1.15 + rand() * 0.55) * lenMult;
    const sway1 = (rand() - 0.5) * 0.36;
    const sway2 = (rand() - 0.5) * 0.45;

    const r1 = THREE.MathUtils.lerp(startR, reach, 0.35);
    const p1 = new THREE.Vector3(
      basePos.x + Math.cos(angle + sway1) * r1,
      basePos.y + (startY - basePos.y) * 0.58 + (rand() - 0.5) * 0.02,
      basePos.z + Math.sin(angle + sway1) * r1
    );
    const r2 = THREE.MathUtils.lerp(startR, reach, 0.70);
    const p2 = new THREE.Vector3(
      basePos.x + Math.cos(angle + sway2) * r2,
      basePos.y + 0.02 + (startY - basePos.y) * 0.18 + (rand() - 0.5) * 0.015,
      basePos.z + Math.sin(angle + sway2) * r2
    );
    const p3 = new THREE.Vector3(
      basePos.x + Math.cos(angle + sway2 * 1.15) * reach,
      basePos.y - 0.035,
      basePos.z + Math.sin(angle + sway2 * 1.15) * reach
    );

    const pts = [p0, p1, p2, p3];
    const radii = [
      Math.max(0.008, baseRadius * 0.048 * thickMult),
      Math.max(0.006, baseRadius * 0.034 * thickMult),
      Math.max(0.004, baseRadius * 0.020 * thickMult),
      0.002,
    ];
    const cols = [cCollarDark, cMid, cMid, cTip];
    const sideDir = new THREE.Vector3(-Math.sin(angle), 0, Math.cos(angle));
    const upDir = new THREE.Vector3(0, 1, 0);
    const baseIdx = positions.length / 3;

    for (let ring = 0; ring < 4; ring++) {
      for (let s = 0; s < 3; s++) {
        const a = (s / 3) * Math.PI * 2 + ring * 0.45;
        const off = sideDir.clone().multiplyScalar(Math.cos(a)).addScaledVector(upDir, Math.sin(a));
        const v = pts[ring].clone().addScaledVector(off, radii[ring]);
        positions.push(v.x, v.y, v.z);
        uvs.push(s / 3, ring / 3);
        colors.push(cols[ring].r, cols[ring].g, cols[ring].b);
      }
    }
    for (let seg = 0; seg < 3; seg++) {
      for (let s = 0; s < 3; s++) {
        const next = (s + 1) % 3;
        const a = baseIdx + seg * 3 + s;
        const b = baseIdx + (seg + 1) * 3 + s;
        const c = baseIdx + (seg + 1) * 3 + next;
        const d = baseIdx + seg * 3 + next;
        indices.push(a, b, c, a, c, d);
      }
    }
  }

  const fibGeo = new THREE.BufferGeometry();
  fibGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  fibGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  fibGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  fibGeo.setIndex(indices);
  fibGeo.computeVertexNormals();
  parts.push(ensureStandardAttributes(fibGeo));

  return mergeSimpleParts(parts);
}

/**
 * Aerial prop/stilt roots ("raíces zanco") for Socratea palms, Pandanus, and Mangroves.
 */
function buildSculptStiltArchRoots(
  trunkCurve: THREE.CatmullRomCurve3,
  baseRadius: number,
  rand: () => number,
  opts: {
    count: number;
    lenMult: number;
    thickMult: number;
    colBaseHex: string;
    colSecondaryHex: string;
    barkType: BarkType;
  }
): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  const stiltCount = Math.max(4, Math.min(18, Math.round(opts.count * 2.2)));
  const lenMult = THREE.MathUtils.clamp(opts.lenMult, 0.4, 2.8);
  const thickMult = THREE.MathUtils.clamp(opts.thickMult, 0.4, 2.0);
  const basePt = trunkCurve.getPointAt(0);

  for (let i = 0; i < stiltCount; i++) {
    const tAttach = THREE.MathUtils.clamp(0.06 + (i % 3) * 0.055 + rand() * 0.04, 0.05, 0.28);
    const origin = trunkCurve.getPointAt(tAttach);
    const ang = (i / stiltCount) * Math.PI * 2 + (rand() - 0.5) * 0.22;
    const radialReach = baseRadius * (2.6 + rand() * 1.4) * lenMult;
    const outX = Math.cos(ang);
    const outZ = Math.sin(ang);

    const p0 = new THREE.Vector3(origin.x + outX * baseRadius * 0.45, origin.y, origin.z + outZ * baseRadius * 0.45);
    const p1 = new THREE.Vector3(
      origin.x + outX * radialReach * 0.52,
      Math.max(basePt.y + 0.16, origin.y * 0.72),
      origin.z + outZ * radialReach * 0.52
    );
    const p2 = new THREE.Vector3(
      basePt.x + outX * radialReach * 0.88,
      Math.max(basePt.y + 0.06, origin.y * 0.25),
      basePt.z + outZ * radialReach * 0.88
    );
    const p3 = new THREE.Vector3(
      basePt.x + outX * radialReach,
      basePt.y - 0.06,
      basePt.z + outZ * radialReach
    );

    out.push(
      buildRealisticWoodLimbTube([p0, p1, p2, p3], {
        rStart: Math.max(0.015, baseRadius * 0.22 * thickMult),
        rEnd: Math.max(0.008, baseRadius * 0.08 * thickMult),
        tubularSegs: 10,
        radialSegs: 6,
        roughnessAmt: 0.35,
        colBaseHex: opts.colBaseHex,
        colSecondaryHex: opts.colSecondaryHex,
        isTrunk: false,
        hasParentCollar: true,
        isRoot: true,
        rand,
        barkType: opts.barkType,
      })
    );
  }
  return out;
}

/**
 * Compact fibrous brown/green crownshaft & petiole sheath collar at a palm stipe apex.
 */
function buildSculptPalmCrownHeart(
  apexPos: THREE.Vector3,
  apexDir: THREE.Vector3,
  apexRadius: number,
  rand: () => number
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const r = Math.max(0.06, apexRadius);
  const up = new THREE.Vector3(0, 1, 0);
  const quat = new THREE.Quaternion().setFromUnitVectors(up, apexDir.clone().normalize());

  const heart = new THREE.CylinderGeometry(r * 0.72, r * 1.06, r * 1.9, 10, 2);
  heart.translate(0, r * 0.55, 0);
  const hStd = ensureStandardAttributes(heart);
  colorizeGeometryGradient(hStd, '#785a3a', '#4d6c29', rand, 0.06);
  parts.push(hStd);

  // Overlapping fibrous petiole sheath scales around the collar
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const scale = new THREE.ConeGeometry(r * 0.38, r * 1.25, 4);
    scale.scale(1.0, 1.0, 0.35);
    scale.translate(0, r * 0.65, r * 0.78);
    scale.rotateX(0.32);
    scale.rotateY(a);
    const sStd = ensureStandardAttributes(scale);
    colorizeGeometryGradient(sStd, '#5c3f26', '#9a734a', rand, 0.06);
    parts.push(sStd);
  }

  const merged = mergeSimpleParts(parts);
  merged.applyMatrix4(new THREE.Matrix4().compose(apexPos, quat, new THREE.Vector3(1, 1, 1)));
  return merged;
}

function addLeafQuad(
  positions: number[],
  uvs: number[],
  colors: number[],
  indices: number[],
  p0: THREE.Vector3,
  p1: THREE.Vector3,
  p2: THREE.Vector3,
  p3: THREE.Vector3,
  c0: THREE.Color,
  c1: THREE.Color
): void {
  const baseIdx = positions.length / 3;
  positions.push(
    p0.x, p0.y, p0.z,
    p1.x, p1.y, p1.z,
    p2.x, p2.y, p2.z,
    p3.x, p3.y, p3.z
  );
  uvs.push(0, 0, 1, 0, 1, 1, 0, 1);
  colors.push(c0.r, c0.g, c0.b, c0.r, c0.g, c0.b, c1.r, c1.g, c1.b, c1.r, c1.g, c1.b);
  indices.push(baseIdx, baseIdx + 1, baseIdx + 2, baseIdx, baseIdx + 2, baseIdx + 3);
}

/**
 * Builds an individual 3D palm frond oriented from (0,0,0) -> +Z with natural arch and gravity droop.
 */
function buildSculptedPalmFrond(
  variant: 'coconut' | 'phoenix' | 'washingtonia' | 'queen' | 'ravenala' | 'cycad' | 'banana',
  colMain: string,
  colTip: string,
  lod: PolygonLOD,
  rand: () => number
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const cMain = new THREE.Color(colMain || '#2c641f');
  const cTip = new THREE.Color(colTip || '#84cc16');
  const cRachis = cMain.clone().lerp(new THREE.Color('#8c7026'), 0.48);

  if (variant === 'washingtonia') {
    const petLen = 0.62;
    const petSegs = 4;
    const petPts: THREE.Vector3[] = [];
    for (let s = 0; s <= petSegs; s++) {
      const u = s / petSegs;
      petPts.push(new THREE.Vector3(0, Math.sin(u * Math.PI * 0.7) * 0.08 - u * u * 0.06, u * petLen));
    }
    for (let s = 0; s < petSegs; s++) {
      const w0 = 0.022 * (1 - (s / petSegs) * 0.35);
      const w1 = 0.022 * (1 - ((s + 1) / petSegs) * 0.35);
      addLeafQuad(
        positions, uvs, colors, indices,
        new THREE.Vector3(-w0, petPts[s].y, petPts[s].z),
        new THREE.Vector3(w0, petPts[s].y, petPts[s].z),
        new THREE.Vector3(w1, petPts[s + 1].y, petPts[s + 1].z),
        new THREE.Vector3(-w1, petPts[s + 1].y, petPts[s + 1].z),
        cRachis,
        cMain
      );
    }

    const fanOrigin = petPts[petSegs];
    const rays = lod === 'low' ? 11 : 17;
    const rayLen = 0.76;
    for (let r = 0; r < rays; r++) {
      const rt = r / (rays - 1) - 0.5;
      const yaw = rt * 2.35;
      const accordionY = (r % 2 === 0 ? 1 : -1) * 0.045;
      const dir = new THREE.Vector3(
        Math.sin(yaw) * 0.92,
        accordionY + (0.08 - Math.abs(rt) * 0.24),
        Math.cos(yaw)
      ).normalize();
      const side = new THREE.Vector3(dir.z, 0, -dir.x).normalize();
      const rLen = rayLen * (1.0 - Math.abs(rt) * 0.35);
      const p0 = fanOrigin.clone();
      const pMid = fanOrigin.clone().addScaledVector(dir, rLen * 0.58);
      pMid.y += 0.03;
      const pTip = fanOrigin.clone().addScaledVector(dir, rLen);
      pTip.y -= 0.14 + Math.abs(rt) * 0.12;
      const w0 = 0.028;
      const wM = 0.048;
      const cRayTip = cMain.clone().lerp(cTip, 0.72 + Math.abs(rt) * 0.22);
      addLeafQuad(
        positions, uvs, colors, indices,
        p0.clone().addScaledVector(side, -w0),
        p0.clone().addScaledVector(side, w0),
        pMid.clone().addScaledVector(side, wM),
        pMid.clone().addScaledVector(side, -wM),
        cMain,
        cMain.clone().lerp(cRayTip, 0.45)
      );
      addLeafQuad(
        positions, uvs, colors, indices,
        pMid.clone().addScaledVector(side, -wM),
        pMid.clone().addScaledVector(side, wM),
        pTip.clone().addScaledVector(side, 0.005),
        pTip.clone().addScaledVector(side, -0.005),
        cMain.clone().lerp(cRayTip, 0.45),
        cRayTip
      );
    }
  } else if (variant === 'ravenala' || variant === 'banana') {
    const totalLen = variant === 'ravenala' ? 1.65 : 1.45;
    const startFrac = variant === 'ravenala' ? 0.34 : 0.16;
    const rows = 9;
    const maxHalfW = variant === 'ravenala' ? 0.28 : 0.32;
    const droop = variant === 'ravenala' ? 0.24 : 0.38;

    const rPts: THREE.Vector3[] = [];
    for (let s = 0; s <= rows; s++) {
      const f = s / rows;
      rPts.push(new THREE.Vector3(0, Math.sin(f * Math.PI * 0.75) * 0.14 - Math.pow(f, 1.8) * droop, f * totalLen));
    }
    for (let s = 0; s < rows; s++) {
      const f0 = s / rows;
      const f1 = (s + 1) / rows;
      const w0 = f0 < startFrac ? 0.018 : Math.max(0.014, maxHalfW * Math.sin(((f0 - startFrac) / (1 - startFrac)) * Math.PI));
      const w1 = f1 < startFrac ? 0.018 : Math.max(0.014, maxHalfW * Math.sin(((f1 - startFrac) / (1 - startFrac)) * Math.PI));
      // Add wind-torn splits between rows on outer lamina
      const splitGap = s % 2 === 1 && f0 > startFrac + 0.12 ? 0.84 : 1.0;
      const cA = cMain.clone().lerp(cTip, f0 * 0.65);
      const cB = cMain.clone().lerp(cTip, f1 * 0.75);
      const yLift0 = f0 < startFrac ? 0 : w0 * 0.28;
      const yLift1 = f1 < startFrac ? 0 : w1 * 0.28;
      for (const side of [-1, 1]) {
        const p0In = rPts[s];
        const p1In = rPts[s + 1];
        const p0Out = new THREE.Vector3(side * w0 * splitGap, rPts[s].y + yLift0, rPts[s].z);
        const p1Out = new THREE.Vector3(side * w1 * splitGap, rPts[s + 1].y + yLift1, rPts[s + 1].z);
        addLeafQuad(
          positions, uvs, colors, indices,
          side < 0 ? p0Out : p0In,
          side < 0 ? p0In : p0Out,
          side < 0 ? p1In : p1Out,
          side < 0 ? p1Out : p1In,
          cA,
          cB
        );
      }
    }
  } else {
    // Pinnate palms: Coconut, Phoenix Date, Syagrus Queen, Stiff Cycad
    const isPhoenix = variant === 'phoenix';
    const isQueen = variant === 'queen';
    const isCycad = variant === 'cycad';
    const frondLen = isCycad ? 1.05 : isPhoenix ? 1.38 : 1.48;
    const archRise = isCycad ? 0.10 : isPhoenix ? 0.22 : 0.16;
    const tipDrop = isCycad ? 0.12 : isQueen ? 0.56 : isPhoenix ? 0.26 : 0.42;
    const segs = lod === 'low' ? 7 : 10;

    const rachisPts: THREE.Vector3[] = [];
    for (let s = 0; s <= segs; s++) {
      const u = s / segs;
      rachisPts.push(
        new THREE.Vector3(
          0,
          Math.sin(u * Math.PI * 0.85) * archRise - Math.pow(u, 1.85) * tipDrop,
          u * frondLen
        )
      );
    }

    for (let s = 0; s < segs; s++) {
      const u = s / segs;
      const w0 = 0.022 * (1 - u * 0.82);
      const w1 = 0.022 * (1 - ((s + 1) / segs) * 0.82);
      addLeafQuad(
        positions, uvs, colors, indices,
        new THREE.Vector3(-w0, rachisPts[s].y, rachisPts[s].z),
        new THREE.Vector3(w0, rachisPts[s].y, rachisPts[s].z),
        new THREE.Vector3(w1, rachisPts[s + 1].y, rachisPts[s + 1].z),
        new THREE.Vector3(-w1, rachisPts[s + 1].y, rachisPts[s + 1].z),
        u < 0.25 ? cRachis : cMain,
        cMain
      );
    }

    const leafletPairs = lod === 'low' ? 12 : isPhoenix ? 22 : 18;
    for (let p = 0; p < leafletPairs; p++) {
      const u = 0.13 + (p / (leafletPairs - 1)) * 0.85;
      const fIdx = Math.min(segs - 1, Math.floor(u * segs));
      const lt = u * segs - fIdx;
      const rootPt = rachisPts[fIdx].clone().lerp(rachisPts[fIdx + 1], lt);
      const fwd = new THREE.Vector3().subVectors(rachisPts[fIdx + 1], rachisPts[fIdx]).normalize();
      const env = Math.sin(Math.pow((u - 0.08) / 0.92, 0.76) * Math.PI);
      const leafletLen = frondLen * (isCycad ? 0.18 : isQueen ? 0.30 : 0.26) * Math.max(0.20, env);
      const leafletW = isCycad ? 0.022 : isQueen ? 0.018 : 0.024;

      for (const side of [-1, 1]) {
        const yVec = isPhoenix
          ? (p % 2 === 0 ? 0.42 : 0.16) - u * 0.18
          : isCycad
          ? 0.24 - u * 0.08
          : -(0.28 + env * 0.25);
        const sideDir = new THREE.Vector3(
          side * (0.82 - u * 0.24),
          yVec,
          0.46 + u * 0.34
        ).normalize();
        const droopMid = isPhoenix || isCycad ? 0.02 : -leafletLen * 0.14;
        const droopTip = isPhoenix || isCycad ? -leafletLen * 0.08 : -leafletLen * (isQueen ? 0.56 : 0.44);
        const midPt = rootPt.clone().addScaledVector(sideDir, leafletLen * 0.52).add(new THREE.Vector3(0, droopMid, 0));
        const tipPt = rootPt.clone().addScaledVector(sideDir, leafletLen).add(new THREE.Vector3(0, droopTip, 0));
        const cPinnaTip = cMain.clone().lerp(cTip, 0.55 + (rand() - 0.5) * 0.15);

        addLeafQuad(
          positions, uvs, colors, indices,
          rootPt.clone().addScaledVector(fwd, -leafletW * 0.5),
          rootPt.clone().addScaledVector(fwd, leafletW * 0.5),
          midPt.clone().addScaledVector(fwd, leafletW * 0.35),
          midPt.clone().addScaledVector(fwd, -leafletW * 0.35),
          cMain,
          cMain.clone().lerp(cPinnaTip, 0.5)
        );
        addLeafQuad(
          positions, uvs, colors, indices,
          midPt.clone().addScaledVector(fwd, -leafletW * 0.35),
          midPt.clone().addScaledVector(fwd, leafletW * 0.35),
          tipPt.clone().addScaledVector(fwd, 0.004),
          tipPt.clone().addScaledVector(fwd, -0.004),
          cMain.clone().lerp(cPinnaTip, 0.5),
          cPinnaTip
        );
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
 * Unified builder for ALL 24 botanical foliage shapes available in Sculpt Mode (oriented along +Z).
 */
function buildSculptLeafGeometryByShape(
  shape: SculptLeafShape,
  colMain: string,
  colTip: string,
  lod: PolygonLOD,
  rand: () => number
): THREE.BufferGeometry {
  switch (shape) {
    case 'palm_pinnate_coconut':
      return buildSculptedPalmFrond('coconut', colMain, colTip, lod, rand);
    case 'palm_date_phoenix':
      return buildSculptedPalmFrond('phoenix', colMain, colTip, lod, rand);
    case 'palm_fan_washingtonia':
      return buildSculptedPalmFrond('washingtonia', colMain, colTip, lod, rand);
    case 'palm_queen_syagrus':
      return buildSculptedPalmFrond('queen', colMain, colTip, lod, rand);
    case 'palm_travelers_ravenala':
      return buildSculptedPalmFrond('ravenala', colMain, colTip, lod, rand);
    case 'palm_cycad_stiff':
      return buildSculptedPalmFrond('cycad', colMain, colTip, lod, rand);
    case 'palm_banana_musa':
      return buildSculptedPalmFrond('banana', colMain, colTip, lod, rand);
    case 'conifer_needles':
      return buildConiferNeedleTuft(colMain, colTip, lod, rand);
    case 'conifer_scales': {
      const parts: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 6; i++) {
        const yaw = ((i / 5) - 0.5) * 1.15;
        const sc = new THREE.ConeGeometry(0.11, 0.42, 4);
        sc.scale(1.25, 1.0, 0.25);
        sc.translate(0, 0.21, 0);
        sc.rotateX(Math.PI * 0.5 + (i % 2 === 0 ? -0.15 : 0.12));
        sc.rotateY(yaw);
        const sStd = ensureStandardAttributes(sc);
        colorizeGeometryGradient(sStd, colMain, colTip, rand, 0.05);
        parts.push(sStd);
      }
      return mergeSimpleParts(parts);
    }
    case 'bamboo_culm_spray': {
      const parts: THREE.BufferGeometry[] = [];
      const bladeCount = lod === 'low' ? 4 : 6;
      for (let i = 0; i < bladeCount; i++) {
        const b = buildSculptedVineLeaf('lanceolate_willow', colMain, colTip, lod, rand);
        const yaw = ((i / Math.max(1, bladeCount - 1)) - 0.5) * 1.35;
        b.scale(0.65, 0.65, 0.92);
        b.rotateX(-0.18 + (i % 2) * 0.25);
        b.rotateY(yaw);
        parts.push(b);
      }
      return mergeSimpleParts(parts);
    }
    case 'succulent_rosette_agave': {
      const parts: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 3; i++) {
        const blade = new THREE.ConeGeometry(0.14, 0.85, 4, 3);
        blade.scale(1.25, 1.0, 0.35);
        blade.translate(0, 0.42, 0);
        blade.rotateX(Math.PI * 0.5 + (i - 1) * 0.22);
        blade.rotateY((i - 1) * 0.36);
        const std = ensureStandardAttributes(blade);
        colorizeGeometryGradient(std, colMain, colTip, rand, 0.05);
        parts.push(std);
      }
      return mergeSimpleParts(parts);
    }
    case 'broadleaf_oak_lobed':
      return buildSculptedVineLeaf('english_ivy_5lobe', colMain, colTip, lod, rand);
    case 'broadleaf_ovate':
      return buildSculptedVineLeaf('heart_cordate', colMain, colTip, lod, rand);
    default:
      return buildSculptedVineLeaf(shape as Exclude<IvyLeafShape, 'none'>, colMain, colTip, lod, rand);
  }
}

function buildSculptedSeedPrimitive(
  seedType: Exclude<SculptSeedType, 'none'>,
  colMain: string,
  colAccent: string,
  lod: PolygonLOD,
  rand: () => number
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const seg = lod === 'low' ? 6 : 8;

  if (seedType === 'winged_samaras') {
    for (const side of [-1, 1]) {
      const nut = new THREE.SphereGeometry(0.055, seg, 5);
      nut.scale(1.2, 0.85, 0.72);
      nut.translate(side * 0.04, -0.06, 0);
      const nStd = ensureStandardAttributes(nut);
      colorizeGeometryGradient(nStd, colAccent, colMain, rand, 0.05);
      parts.push(nStd);

      const wing = new THREE.BoxGeometry(0.28, 0.085, 0.014, 4, 1, 1);
      wing.translate(side * 0.17, -0.1, 0);
      wing.rotateZ(side * -0.46);
      const wStd = ensureStandardAttributes(wing);
      colorizeGeometryGradient(wStd, colMain, colAccent, rand, 0.06);
      parts.push(wStd);
    }
    const stem = new THREE.CylinderGeometry(0.01, 0.012, 0.09, 4, 1);
    stem.translate(0, -0.02, 0);
    const sStd = ensureStandardAttributes(stem);
    colorizeGeometryGradient(sStd, colAccent, colMain, rand, 0.03);
    parts.push(sStd);
  } else if (seedType === 'pine_cones') {
    const layers = lod === 'low' ? 4 : 5;
    const core = new THREE.CylinderGeometry(0.03, 0.075, 0.34, seg, 2);
    core.translate(0, -0.17, 0);
    const cStd = ensureStandardAttributes(core);
    colorizeGeometryGradient(cStd, colMain, colAccent, rand, 0.05);
    parts.push(cStd);
    for (let l = 0; l < layers; l++) {
      const t = l / Math.max(1, layers - 1);
      const ringR = THREE.MathUtils.lerp(0.05, 0.11, Math.sin(t * Math.PI * 0.85 + 0.25));
      const scalesInRing = 5;
      for (let k = 0; k < scalesInRing; k++) {
        const ang = (k / scalesInRing) * Math.PI * 2 + l * 0.62;
        const sc = new THREE.ConeGeometry(0.042, 0.09, 4, 1);
        sc.rotateX(Math.PI * 0.65);
        sc.translate(0, 0, ringR * 0.72);
        sc.rotateY(ang);
        sc.translate(0, -0.05 - t * 0.24, 0);
        const sStd = ensureStandardAttributes(sc);
        colorizeGeometryGradient(sStd, colMain, colAccent, rand, 0.05);
        parts.push(sStd);
      }
    }
  } else if (seedType === 'hanging_pods') {
    for (let b = 0; b < 2; b++) {
      const offX = (b - 0.5) * 0.09;
      const pod = new THREE.SphereGeometry(0.065, seg, 8);
      pod.scale(0.68, 2.5, 0.58);
      pod.rotateZ((b - 0.5) * 0.24);
      pod.translate(offX, -0.18 - b * 0.03, (b - 0.5) * 0.03);
      const pStd = ensureStandardAttributes(pod);
      colorizeGeometryGradient(pStd, colAccent, colMain, rand, 0.06);
      parts.push(pStd);
    }
  } else if (seedType === 'dandelion_pappus') {
    const rayCount = lod === 'low' ? 10 : 14;
    const hub = new THREE.IcosahedronGeometry(0.05, 1);
    hub.translate(0, -0.02, 0);
    const hStd = ensureStandardAttributes(hub);
    colorizeGeometryGradient(hStd, colAccent, colMain, rand, 0.04);
    parts.push(hStd);
    for (let i = 0; i < rayCount; i++) {
      const phi = Math.acos(1 - (2 * (i + 0.5)) / rayCount);
      const theta = i * 2.39996;
      const dir = new THREE.Vector3(
        Math.sin(phi) * Math.cos(theta),
        Math.cos(phi),
        Math.sin(phi) * Math.sin(theta)
      ).normalize();
      const ray = new THREE.CylinderGeometry(0.004, 0.008, 0.22, 3, 1);
      ray.translate(0, 0.11, 0);
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      ray.applyQuaternion(q);
      ray.translate(0, -0.02, 0);
      const rStd = ensureStandardAttributes(ray);
      colorizeGeometryGradient(rStd, colAccent, colMain, rand, 0.03);
      parts.push(rStd);
    }
  } else {
    // acorns_nuts: cupped scaly capule + glossy ovoid nut
    for (let k = 0; k < 2; k++) {
      const dx = (k - 0.5) * 0.12;
      const cap = new THREE.SphereGeometry(0.088, seg, 5, 0, Math.PI * 2, 0, Math.PI * 0.52);
      cap.translate(dx, -0.08, 0);
      const cStd = ensureStandardAttributes(cap);
      colorizeGeometryGradient(cStd, colMain, colAccent, rand, 0.05);
      parts.push(cStd);

      const nut = new THREE.SphereGeometry(0.075, seg, 6);
      nut.scale(0.92, 1.35, 0.92);
      nut.translate(dx, -0.16, 0);
      const nStd = ensureStandardAttributes(nut);
      colorizeGeometryGradient(nStd, colAccent, colMain, rand, 0.04);
      parts.push(nStd);
    }
  }

  return mergeSimpleParts(parts);
}

function buildSculptedFruitPrimitive(
  fruitType: Exclude<SculptFruitType, 'none'>,
  colMain: string,
  colHighlight: string,
  lod: PolygonLOD,
  rand: () => number
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const seg = lod === 'low' ? 8 : 12;

  const addPedicel = (x = 0, len = 0.1, z = 0) => {
    const stem = new THREE.CylinderGeometry(0.01, 0.015, len, 4, 1);
    stem.translate(x, -len * 0.5, z);
    const sStd = ensureStandardAttributes(stem);
    colorizeGeometryGradient(sStd, '#4a3525', '#654321', rand, 0.03);
    parts.push(sStd);
  };

  if (fruitType === 'berry_clusters') {
    addPedicel(0, 0.08, 0);
    const berryCount = lod === 'low' ? 6 : 9;
    for (let i = 0; i < berryCount; i++) {
      const f = i / Math.max(1, berryCount - 1);
      const ang = i * 2.39996;
      const radOut = 0.055 * (1 - f * 0.55);
      const b = new THREE.IcosahedronGeometry(0.056 * (1.05 - f * 0.3), 1);
      b.translate(Math.cos(ang) * radOut, -0.08 - f * 0.22, Math.sin(ang) * radOut);
      const bStd = ensureStandardAttributes(b);
      colorizeGeometryGradient(bStd, colMain, colHighlight, rand, 0.06);
      parts.push(bStd);
    }
  } else if (fruitType === 'hanging_drupes') {
    for (const side of [-1, 1]) {
      const ped = new THREE.CylinderGeometry(0.008, 0.01, 0.22, 4, 1);
      ped.translate(0, -0.11, 0);
      ped.rotateZ(side * 0.28);
      const pStd = ensureStandardAttributes(ped);
      colorizeGeometryGradient(pStd, '#3f6212', '#65a30d', rand, 0.04);
      parts.push(pStd);

      const drupe = new THREE.SphereGeometry(0.082, seg, 8);
      drupe.scale(1.0, 1.08, 0.96);
      drupe.translate(side * 0.065, -0.25, 0);
      const dStd = ensureStandardAttributes(drupe);
      colorizeGeometryGradient(dStd, colMain, colHighlight, rand, 0.05);
      parts.push(dStd);
    }
  } else if (fruitType === 'pomegranate_crowned') {
    addPedicel(0, 0.08, 0);
    const orb = new THREE.SphereGeometry(0.16, seg, 10);
    const pos = orb.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const a = Math.atan2(z, x);
      const rib = 1 + Math.cos(a * 6) * 0.07;
      pos.setX(i, x * rib);
      pos.setZ(i, z * rib);
    }
    orb.computeVertexNormals();
    orb.translate(0, -0.22, 0);
    const oStd = ensureStandardAttributes(orb);
    colorizeGeometryGradient(oStd, colMain, colHighlight, rand, 0.05);
    parts.push(oStd);

    const crown = new THREE.CylinderGeometry(0.048, 0.032, 0.055, 6, 1);
    crown.translate(0, -0.39, 0);
    const cStd = ensureStandardAttributes(crown);
    colorizeGeometryGradient(cStd, colMain, '#ca8a04', rand, 0.03);
    parts.push(cStd);
  } else if (fruitType === 'citrus_globes') {
    addPedicel(0, 0.08, 0);
    const citrus = new THREE.SphereGeometry(0.155, seg, 8);
    citrus.scale(1.02, 0.92, 1.02);
    citrus.translate(0, -0.2, 0);
    const cStd = ensureStandardAttributes(citrus);
    colorizeGeometryGradient(cStd, colMain, colHighlight, rand, 0.04);
    parts.push(cStd);

    const tinyLeaf = buildSculptedVineLeaf('lanceolate_willow', '#15803d', '#84cc16', 'low', rand);
    tinyLeaf.scale(0.18, 0.18, 0.18);
    tinyLeaf.rotateX(-0.35);
    tinyLeaf.translate(0, -0.06, 0.02);
    parts.push(tinyLeaf);
  } else if (fruitType === 'exotic_lantern_pods') {
    addPedicel(0, 0.1, 0);
    const ribs = 6;
    for (let r = 0; r < ribs; r++) {
      const ang = (r / ribs) * Math.PI * 2;
      const ribGeo = new THREE.SphereGeometry(0.13, seg, 7);
      ribGeo.scale(0.32, 1.45, 0.42);
      ribGeo.translate(Math.cos(ang) * 0.055, -0.24, Math.sin(ang) * 0.055);
      const rStd = ensureStandardAttributes(ribGeo);
      colorizeGeometryGradient(rStd, colMain, colHighlight, rand, 0.06);
      parts.push(rStd);
    }
  } else {
    // apple_pome
    addPedicel(0, 0.09, 0);
    const pome = new THREE.SphereGeometry(0.16, seg, 8);
    pome.scale(1.04, 0.96, 1.04);
    pome.translate(0, -0.21, 0);
    const pStd = ensureStandardAttributes(pome);
    colorizeGeometryGradient(pStd, colMain, colHighlight, rand, 0.06);
    parts.push(pStd);

    const calyx = new THREE.ConeGeometry(0.025, 0.035, 5, 1);
    calyx.rotateX(Math.PI);
    calyx.translate(0, -0.37, 0);
    const cStd = ensureStandardAttributes(calyx);
    colorizeGeometryGradient(cStd, '#4a3525', '#365314', rand, 0.03);
    parts.push(cStd);
  }

  return mergeSimpleParts(parts);
}

interface LimbAnchorPoint {
  pos: THREE.Vector3;
  tangent: THREE.Vector3;
  normal: THREE.Vector3;
  level: number;
  isTip: boolean;
  limb: SculptLimbNode;
  /** Normalised position along the owning limb (0 = base, 1 = tip) */
  t?: number;
  /** Local wood radius at this anchor so ornaments can sit on the bark surface */
  radius?: number;
}

function jitterColorHex(baseHex: string, amount: number, rand: () => number): string {
  if (amount <= 0.01) return baseHex;
  const c = new THREE.Color(baseHex);
  c.offsetHSL((rand() - 0.5) * amount * 0.14, (rand() - 0.5) * amount * 0.2, (rand() - 0.5) * amount * 0.25);
  return '#' + c.getHexString();
}

export interface WoodKnotSpec {
  t: number;          // 0..1 position along tube
  angleRad: number;   // 0..2PI radial angle
  radius: number;     // 0.2..2.0 knot scale
  depth: number;      // 0..1 hollow depth / scar
  type?: 'callus_scar' | 'branch_stub' | 'hollow_cavity';
  stubLength?: number;
}

export interface ChildBranchSocket {
  t: number;
  dir: THREE.Vector3;
  radius: number;
}

export interface ParentWeldInfo {
  center: THREE.Vector3;
  axis: THREE.Vector3;
  radius: number;
}

export interface RealisticWoodLimbOptions {
  rStart: number;
  rEnd: number;
  tubularSegs: number;
  radialSegs: number;
  roughnessAmt: number;
  colBaseHex: string;
  colSecondaryHex: string;
  isTrunk: boolean;
  hasParentCollar: boolean;
  maxParentRadius?: number;
  /** Radius of parent branch/trunk at insertion point for angled collar fitting */
  parentRadius?: number;
  /** Insertion angle between parent axis and daughter branch (radians) */
  branchAngleRad?: number;
  /** True for apical/codominant continuations at a trunk tip so radius matches 1.00x parent with zero horizontal step */
  isLeaderContinuation?: boolean;
  /** True for any child branch emerging from the tip fork of a parent limb */
  isTipFork?: boolean;
  parentWeld?: ParentWeldInfo;
  hasChildrenAtTip?: boolean;
  /** Skip apical dome taper/cap when a snapped/cut wood cap is attached separately */
  hasCleanCutTip?: boolean;
  /** Emit per-vertex `aWeldInv` attribute (1 at weld ring -> 0 at t=0.28) so GPU bark displacement fades out at joints */
  emitWeldMask?: boolean;
  isRoot?: boolean;
  rand: () => number;
  knots?: WoodKnotSpec[];
  childSockets?: ChildBranchSocket[];
  uvVOffset?: number;
  uvUOffset?: number;
  barkType?: BarkType;
  patternScale?: number;
  limbArchetype?: SculptLimbArchetype;
  veteranTrunk?: VeteranTrunkConfig;
  /** Optional explicit radius samples along t=0..1 (overrides rStart->rEnd taper, used for ringed palm stipes) */
  customRadii?: number[];
  radiusProfileCurve?: CurveControlPoint[];
  /** Extra basal trunk widening (0.0 .. 2.2 -> up to +220% wider lower trunk base) */
  basalFlareBoost?: number;
  /** SpeedTree Curvature-Adaptive Ring Optimization (0 = uniform, 1 = aggressive removal on straight sections) */
  curvatureOptimization?: number;
  /** Non-destructive SpeedTree v9 parametric surface sculpting stamps */
  surfaceSculptStamps?: SurfaceSculptStamp[];
  /** Local painted detail-vertex zones (Paint Feature Vertices) */
  detailZones?: LocalDetailZone[];
  /** Protect sculpted detail zones even at Low/Medium LOD */
  preserveSculptInLod?: boolean;
  /** Synchronized SpeedTree basal root buttress specs aligned 1:1 with welded roots */
  rootButtressSpecs?: RootButtressSpec[];
  /** Custom user-drawn basal cross-section silhouette contour */
  baseContour?: SculptBaseContourProfile;
}


/**
 * 1. Calculates synchronized basal buttress angles, heights & reach so the trunk mesh
 * and its welded roots share the exact same fluted crests.
 */
export function createSynchronizedRootSpecs(
  rootCount: number,
  baseRadius: number,
  rootSpread: number,
  rand: () => number
): RootButtressSpec[] {
  const specs: RootButtressSpec[] = [];
  const count = Math.max(1, Math.min(12, Math.round(rootCount)));
  const baseSpin = rand() * Math.PI * 2;

  for (let i = 0; i < count; i++) {
    const angleRad = baseSpin + (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.52;
    specs.push({
      angleRad,
      strength: 0.80 + rand() * 0.45,
      startHeight: baseRadius * (1.8 + rand() * 1.2),
      reachRadius: Math.max(
        0.65,
        baseRadius * (3.6 + rootSpread * 3.2) * (0.90 + rand() * 0.32)
      ),
      spreadAngle: (rand() - 0.5) * 0.50,
    });
  }
  return specs;
}

/**
 * 2. Radial modifier applied inside the trunk vertex loop (t < 0.26):
 * Creates narrow, crisp buttress ribs aligned 1:1 with each root angle while pinching
 * the valleys BETWEEN roots inward (-0.28) so open green grass pockets remain clearly visible
 * between every pair of roots (no wide pancake/tent skirt!).
 */
export function evaluateTrunkButtressDeformation(
  t: number,
  worldAngleRad: number,
  baseRadius: number,
  specs: RootButtressSpec[]
): number {
  const maxT = 0.42; // Transición larga y gradual hacia arriba (elimina el escalón horizontal)
  if (t >= maxT || specs.length === 0) return 0;

  // Curva quintic smoothstep (derivada 0 tanto en t=0 como en t=maxT -> cero escalones)
  const u = 1.0 - THREE.MathUtils.clamp(t / maxT, 0, 1);
  const verticalFalloff = u * u * u * (u * (u * 6.0 - 15.0) + 10.0);

  let totalFlute = 0;
  for (const s of specs) {
    const dTheta = Math.atan2(
      Math.sin(worldAngleRad - s.angleRad),
      Math.cos(worldAngleRad - s.angleRad)
    );
    // Lóbulo ancho y redondeado (evita crestas picudas en dientes de sierra)
    const lobeWidth = 0.56 + verticalFalloff * 0.28;
    const lobe = Math.exp(-(dTheta * dTheta) / (2 * lobeWidth * lobeWidth));
    totalFlute += lobe * s.strength;
  }

  // Tope máximo suave para evitar pliegues extremos en troncos colosales (como el Ahuehuete/Tule).
  // El término negativo pinza los valles entre contrafuertes: el fuste se abre en crestas
  // musculares y se hunde entre ellas, como en la base de un árbol viejo.
  const cappedFlute = Math.min(1.65, totalFlute);
  const shapedFlute = cappedFlute * 0.50 - 0.20;
  return baseRadius * shapedFlute * verticalFalloff;
}


/**
 * Perfil radial de una raíz leñosa: conserva el grosor durante la primera mitad
 * (cordón carnoso) y se afina suavemente hacia una punta enterrada.
 */
function buildRootRadiusProfile(rStart: number, rEnd: number, count: number): number[] {
  const radii: number[] = [];
  for (let i = 0; i < count; i++) {
    const t = count <= 1 ? 1 : i / (count - 1);
    const taper = THREE.MathUtils.smoothstep(t, 0.35, 1.0);
    const r = THREE.MathUtils.lerp(rStart, rEnd, Math.pow(taper, 1.40));
    const basalSwell =
      1.0 + 0.08 * Math.sin(Math.PI * THREE.MathUtils.clamp((t - 0.05) / 0.50, 0, 1));
    radii.push(Math.max(0.004, r * basalSwell));
  }
  return radii;
}

function sampleRootRadiusProfile(radii: number[], t: number): number {
  if (radii.length === 0) return 0;
  const idxF = THREE.MathUtils.clamp(t, 0, 1) * (radii.length - 1);
  const i0 = Math.floor(idxF);
  const i1 = Math.min(radii.length - 1, i0 + 1);
  return THREE.MathUtils.lerp(radii[i0], radii[i1], idxF - i0);
}

/**
 * 3. Builds primary welded roots + underground secondary bifurcations emerging cleanly
 * from each individual buttress rib, leaving open ground valleys between roots.
 */
export function buildWeldedRootExtensions(
  baseOrigin: THREE.Vector3,
  baseRadius: number,
  specs: RootButtressSpec[],
  buildTubeFn: (pts: THREE.Vector3[], opts: RealisticWoodLimbOptions) => THREE.BufferGeometry,
  rand: () => number,
  thicknessMult = 1.0,
  agingLevel = 0,
  tubularSegs = 14,
  radialSegs = 8,
  tubeStyle: WeldedRootTubeStyle = {
    colBaseHex: '#4f3524',
    colSecondaryHex: '#75573e',
    roughnessAmt: 0.85,
    barkType: 'fissured',
  }
): THREE.BufferGeometry[] {
  const rootGeos: THREE.BufferGeometry[] = [];
  const effThick = THREE.MathUtils.clamp(thicknessMult, 0.3, 2.5);
  const { colBaseHex, colSecondaryHex, roughnessAmt, barkType } = tubeStyle;

  for (const s of specs) {
    const dirX = Math.cos(s.angleRad);
    const dirZ = Math.sin(s.angleRad);
    const perpX = -dirZ;
    const perpZ = dirX;

    // 1. La base se abre como la corona: la raíz nace del eje del tronco a una altura
    // visible baja, sale por la corteza con collar de rama, cae en una rodilla y
    // serpentea semienterrada. Nada de trepar por dentro del contrafuerte.
    const attachY = Math.max(
      0.14,
      baseRadius * (0.62 + agingLevel * 0.38) * s.strength
    );
    const swaySign = rand() > 0.5 ? 1 : -1;
    const waveAmp = baseRadius * (0.55 + agingLevel * 0.35) * swaySign;

    // Radio real de la corteza del tronco en el ángulo de salida (incluye contrafuerte).
    const buttressAtBase = evaluateTrunkButtressDeformation(0.02, s.angleRad, baseRadius, specs);
    const emergeR = baseRadius * 0.92 + buttressAtBase * 0.95;
    const gnarlWave = waveAmp * 1.20;

    // P0: núcleo del tronco a la altura de inserción (oculto, como el arranque de una rama)
    const p0 = new THREE.Vector3(
      baseOrigin.x + dirX * (baseRadius * 0.10),
      baseOrigin.y + attachY,
      baseOrigin.z + dirZ * (baseRadius * 0.10)
    );

    // P1: salida por la piel de la corteza, apenas por debajo del punto de anclaje
    const p1 = new THREE.Vector3(
      baseOrigin.x + dirX * (emergeR * 0.96),
      baseOrigin.y + attachY * 0.82,
      baseOrigin.z + dirZ * (emergeR * 0.96)
    );

    // P2: rodilla exterior que cae al suelo (el "hombro" de la raíz)
    const d2 = emergeR + baseRadius * 0.42;
    const p2 = new THREE.Vector3(
      baseOrigin.x + dirX * d2 + perpX * (gnarlWave * 0.18),
      baseOrigin.y + Math.max(0.05, attachY * 0.30),
      baseOrigin.z + dirZ * d2 + perpZ * (gnarlWave * 0.18)
    );

    // P3: primer serpenteo lateral a ras de suelo
    const d3 = emergeR + s.reachRadius * 0.30;
    const p3 = new THREE.Vector3(
      baseOrigin.x + dirX * d3 - perpX * (gnarlWave * 0.55),
      baseOrigin.y + 0.014 + Math.abs(Math.sin(s.angleRad * 2.5)) * 0.010,
      baseOrigin.z + dirZ * d3 - perpZ * (gnarlWave * 0.55)
    );

    // P4: segundo giro; el lomo asoma sobre la hierba
    const d4 = emergeR + s.reachRadius * 0.58;
    const p4 = new THREE.Vector3(
      baseOrigin.x + dirX * d4 + perpX * (gnarlWave * 0.80 + s.spreadAngle * d4 * 0.18),
      baseOrigin.y - 0.012 + Math.cos(s.angleRad * 3.1) * 0.008,
      baseOrigin.z + dirZ * d4 + perpZ * (gnarlWave * 0.80 + s.spreadAngle * d4 * 0.18)
    );

    // P5: se sumerge gradualmente en la tierra
    const d5 = emergeR + s.reachRadius * 0.82;
    const p5 = new THREE.Vector3(
      baseOrigin.x + dirX * d5 + perpX * (gnarlWave * 0.28 + s.spreadAngle * d5 * 0.30),
      baseOrigin.y - 0.045,
      baseOrigin.z + dirZ * d5 + perpZ * (gnarlWave * 0.28 + s.spreadAngle * d5 * 0.30)
    );

    // P6: punta ahusada enterrada 8.5 cm bajo el plano del suelo
    const d6 = emergeR + s.reachRadius;
    const p6 = new THREE.Vector3(
      baseOrigin.x + dirX * d6 + perpX * (s.spreadAngle * d6 * 0.36),
      baseOrigin.y - 0.085,
      baseOrigin.z + dirZ * d6 + perpZ * (s.spreadAngle * d6 * 0.36)
    );

    const rootPts = [p0, p1, p2, p3, p4, p5, p6];
    const rootCurve = new THREE.CatmullRomCurve3(rootPts, false, 'centripetal', 0.5);

    // Radio ~40% del fuste, con perfil que conserva el grosor durante la primera mitad
    // (cordón carnoso) y se afina suavemente hacia la punta enterrada.
    const rOuter = Math.max(
      0.030,
      Math.min(baseRadius * 0.34, emergeR * 0.34) * s.strength * effThick
    );
    const rEnd = Math.max(0.005, rOuter * 0.08);
    const rootRadii = buildRootRadiusProfile(rOuter, rEnd, 12);

    const rootGeo = buildTubeFn(rootPts, {
      rStart: rOuter,
      rEnd,
      customRadii: rootRadii,
      tubularSegs: Math.max(14, Math.min(22, Math.round(tubularSegs * 0.9))),
      radialSegs: Math.max(10, Math.min(14, radialSegs)),
      roughnessAmt: roughnessAmt * 1.20,
      colBaseHex,
      colSecondaryHex,
      isTrunk: false,
      isRoot: true,
      // Misma membrana de unión que una rama: la raíz se abre desde la corteza con
      // un collar elíptico, no como un tubo enchufado.
      hasParentCollar: true,
      parentRadius: emergeR * 0.95,
      maxParentRadius: emergeR * 1.05,
      branchAngleRad: 1.15,
      parentWeld: {
        center: new THREE.Vector3(baseOrigin.x, baseOrigin.y + attachY, baseOrigin.z),
        radius: emergeR,
        axis: new THREE.Vector3(0, 1, 0),
      },
      rand,
      barkType,
    });

    applySpeedTreeWeldNormalBlend(
      rootGeo,
      new THREE.Vector3(baseOrigin.x, baseOrigin.y + attachY * 0.85, baseOrigin.z),
      emergeR * 1.55,
      new THREE.Vector3(0, 1, 0)
    );
    rootGeos.push(rootGeo);

    // 2. Dos bifurcaciones largas y curvas (no garras cortas): salen del costado del
    // cordón principal en puntos distintos y se entierran por separado.
    const addSubRoot = (
      forkT: number,
      side: number,
      lenFrac: number,
      radialSegsSub: number
    ) => {
      const forkPt = rootCurve.getPointAt(forkT);
      const forkTan = rootCurve.getTangentAt(forkT).normalize();
      const forkR = sampleRootRadiusProfile(rootRadii, forkT) * 0.92;
      const sideDir = new THREE.Vector3(perpX, 0, perpZ).multiplyScalar(side);
      const subDir = forkTan.clone().multiplyScalar(0.95).addScaledVector(sideDir, 0.45);
      subDir.y = 0;
      if (subDir.lengthSq() < 1e-5) subDir.copy(sideDir);
      subDir.normalize();
      const subPerp = new THREE.Vector3(-subDir.z, 0, subDir.x);
      const subLen = Math.max(baseRadius * 0.55, s.reachRadius * lenFrac);

      // Nace en el eje del cordón padre: el primer anillo queda oculto dentro de él.
      const sp0 = forkPt.clone();
      const sp1 = forkPt
        .clone()
        .addScaledVector(subDir, subLen * 0.26)
        .addScaledVector(sideDir, forkR * 0.25);
      sp1.y = Math.max(0.025, forkPt.y - 0.01);
      const sp2 = forkPt
        .clone()
        .addScaledVector(subDir, subLen * 0.54)
        .addScaledVector(subPerp, side * subLen * 0.05);
      sp2.y = 0.010 + Math.sin(s.angleRad * 3.7 + side) * 0.010;
      const sp3 = forkPt
        .clone()
        .addScaledVector(subDir, subLen * 0.80)
        .addScaledVector(subPerp, side * subLen * 0.03);
      sp3.y = -0.020;
      const sp4 = forkPt.clone().addScaledVector(subDir, subLen);
      sp4.y = -0.06;

      const subRStart = Math.max(0.010, forkR * 0.48);
      const subRadii = buildRootRadiusProfile(subRStart, 0.003, 10);
      const subGeo = buildTubeFn([sp0, sp1, sp2, sp3, sp4], {
        rStart: subRStart,
        rEnd: 0.003,
        customRadii: subRadii,
        tubularSegs: Math.max(8, Math.min(12, Math.round(tubularSegs * 0.55))),
        radialSegs: radialSegsSub,
        roughnessAmt: roughnessAmt * 1.12,
        colBaseHex,
        colSecondaryHex,
        isTrunk: false,
        isRoot: true,
        // Horquilla de raíz: mismo collar que una rama secundaria, para que la
        // bifurcación se lea como el resto de la corona y no como un pincho.
        hasParentCollar: true,
        parentRadius: forkR * 0.95,
        maxParentRadius: forkR * 1.05,
        branchAngleRad: 0.48,
        parentWeld: {
          center: forkPt.clone(),
          radius: forkR,
          axis: forkTan.clone(),
        },
        rand,
        barkType,
      });
      applySpeedTreeWeldNormalBlend(subGeo, forkPt, forkR * 1.6, forkTan);
      rootGeos.push(subGeo);
    };

    if (s.strength > 0.60 && s.reachRadius > baseRadius * 1.0) {
      addSubRoot(0.44 + rand() * 0.10, rand() > 0.5 ? 1 : -1, 0.62 + rand() * 0.22, 10);
    }
    if (s.strength > 0.98 && s.reachRadius > baseRadius * 1.25) {
      addSubRoot(0.58 + rand() * 0.12, rand() > 0.5 ? 1 : -1, 0.40 + rand() * 0.16, 8);
    }
  }

  return rootGeos;
}

/**
 * SpeedTree-style Curvature-Adaptive Longitudinal Ring Sampling:
 * Concentrates rings around bends/curves and removes redundant intermediate rings on
 * straight stretches — reducing branch polygon count by 40-55% while preserving exact silhouette.
 */
export function computeAdaptiveCurveSamples(
  curve: THREE.CatmullRomCurve3,
  maxSegs: number,
  optimization: number,
  preserveCollarZone: boolean,
  preserveTValues: number[] = []
): number[] {
  const segs = Math.max(3, Math.round(maxSegs));
  const opt = THREE.MathUtils.clamp(optimization, 0, 1);

  if (opt <= 0.01 || segs <= 4) {
    const uniform: number[] = [];
    for (let i = 0; i <= segs; i++) uniform.push(i / segs);
    return uniform;
  }

  const samples: number[] = [0];
  let lastKeptT = 0;
  let prevTan = curve.getTangentAt(0).normalize();
  let accumAngle = 0;

  // Higher optimization raises the turning-angle threshold and allows longer straight spans
  const angleThresh = opt * 0.22;
  // Limitar maxStraightSpan para que los anillos superiores no se estiren en tiras gigantes
  const maxStraightSpan = THREE.MathUtils.lerp(1 / segs, 0.12, opt);
  // En la base/collar no meter un anillo en cada paso microscópico, espaciarlos progresivamente
  const collarMinSpan = THREE.MathUtils.lerp(1 / segs, 0.042, opt);

  for (let i = 1; i < segs; i++) {
    const t = i / segs;
    const curTan = curve.getTangentAt(t).normalize();
    const dot = THREE.MathUtils.clamp(prevTan.dot(curTan), -1, 1);
    accumAngle += Math.acos(dot);
    prevTan = curTan;

    const inCollar = preserveCollarZone && t <= 0.26 && (t - lastKeptT >= collarMinSpan);
    const nearTip = i >= segs - 2;
    let nearFeature = false;
    for (let f = 0; f < preserveTValues.length; f++) {
      if (Math.abs(t - preserveTValues[f]) < 0.08) {
        nearFeature = true;
        break;
      }
    }

    if (
      inCollar ||
      nearTip ||
      nearFeature ||
      accumAngle >= angleThresh ||
      t - lastKeptT >= maxStraightSpan
    ) {
      samples.push(t);
      lastKeptT = t;
      accumAngle = 0;
    }
  }

  samples.push(1.0);
  return samples;
}

/**
 * SpeedTree-style Normal Blending for branch-to-parent junctions:
 * Smoothly blends branch vertex normals near the fork toward the parent cylinder's
 * outward radial normal so PBR lighting and World-Space Triplanar bark projections
 * flow continuously across the junction without a visible seam or dark crease.
 */
export function applySpeedTreeWeldNormalBlend(
  branchGeo: THREE.BufferGeometry,
  parentCenterAtOrigin: THREE.Vector3,
  blendLengthWorld: number,
  parentAxis?: THREE.Vector3
): void {
  const pos = branchGeo.attributes.position;
  const norm = branchGeo.attributes.normal;
  if (!pos || !norm || blendLengthWorld <= 1e-4) return;

  const axis =
    parentAxis && parentAxis.lengthSq() > 1e-6
      ? parentAxis.clone().normalize()
      : null;

  const vPos = new THREE.Vector3();
  const vNorm = new THREE.Vector3();
  const rel = new THREE.Vector3();
  const parentSurfaceNormal = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    vPos.fromBufferAttribute(pos, i);
    const dist = vPos.distanceTo(parentCenterAtOrigin);

    if (dist < blendLengthWorld) {
      const t = THREE.MathUtils.clamp(dist / blendLengthWorld, 0, 1);
      const inv = 1.0 - t;
      const blendWeight = inv * inv * (3.0 - 2.0 * inv);

      rel.subVectors(vPos, parentCenterAtOrigin);
      if (axis) {
        const axialProj = rel.dot(axis);
        parentSurfaceNormal.copy(rel).addScaledVector(axis, -axialProj);
      } else {
        parentSurfaceNormal.copy(rel);
        parentSurfaceNormal.y *= 0.25;
      }

      if (parentSurfaceNormal.lengthSq() < 1e-8) continue;
      parentSurfaceNormal.normalize();

      vNorm.fromBufferAttribute(norm, i);
      vNorm.lerp(parentSurfaceNormal, blendWeight).normalize();
      norm.setXYZ(i, vNorm.x, vNorm.y, vNorm.z);
    }
  }
  norm.needsUpdate = true;
}

/**
 * Calcula una curva de rama con salida perpendicular desde el interior del tronco
 * (Socket Snapping) para evitar cortes, huecos o bordes pegados en la horquilla.
 */
export function buildSmoothBranchSocketPoints(
  parentCurve: THREE.CatmullRomCurve3,
  parentT: number,
  parentRadiusAtT: number,
  rawBranchPoints: THREE.Vector3[]
): THREE.Vector3[] {
  if (rawBranchPoints.length < 2) return rawBranchPoints;

  const clampedT = THREE.MathUtils.clamp(parentT, 0.02, 0.98);
  const coreOrigin = parentCurve.getPointAt(clampedT);
  const firstExterior = rawBranchPoints[1].clone();

  // Dirección de salida desde el eje central del tronco hacia el exterior
  const exitDir = new THREE.Vector3().subVectors(firstExterior, coreOrigin);
  if (exitDir.lengthSq() < 1e-6) exitDir.set(1, 0.2, 0);
  exitDir.normalize();

  // Punto intermedio justo en la piel de la corteza del tronco (garantiza salida limpia sin huecos)
  const barkExitPoint = coreOrigin.clone().addScaledVector(exitDir, parentRadiusAtT * 0.92);

  // Evitar duplicar puntos si rawBranchPoints[1] ya está demasiado cerca de barkExitPoint
  const rest =
    firstExterior.distanceTo(barkExitPoint) < parentRadiusAtT * 0.25 && rawBranchPoints.length > 2
      ? rawBranchPoints.slice(2)
      : rawBranchPoints.slice(1);

  return [coreOrigin, barkExitPoint, ...rest];
}

/**
 * Calcula el radio y el estiramiento elíptico en la axila (collar de rama)
 * según el ángulo de unión con el tronco padre para lograr horquillas orgánicas sin cortes.
 */
export function computeAngledBranchCollarScale(
  t: number,                // 0.0 en el eje del padre -> 1.0 en la punta de la rama
  theta: number,            // Ángulo alrededor de la sección de la rama [0..2π]
  baseRadius: number,       // Radio normal de la rama tras el collar
  parentRadius: number,     // Radio del tronco/rama padre en el punto de unión
  branchAngleRad: number    // Ángulo entre el eje del padre y la rama hija (en radianes)
): { radialMult: number; axialEllipseBoost: number } {
  const collarSpan = 0.28; // Primer 28% de la longitud de la rama forma la membrana de unión
  if (t >= collarSpan || parentRadius <= 0) {
    return { radialMult: 1.0, axialEllipseBoost: 0.0 };
  }

  // Curva cóncava suave (1 en t=0 -> 0 en t=0.28 con derivada suave)
  const u = 1.0 - t / collarSpan;
  const flareCurve = Math.pow(u, 2.4);

  // Cuanto más cerrado es el ángulo (ej. 30° vs 80°), más se alarga la membrana en la axila
  const sinA = Math.max(0.45, Math.sin(Math.abs(branchAngleRad)));
  const angleFactor = THREE.MathUtils.clamp(1.0 / sinA, 1.0, 2.05);

  // 1. Ensanchamiento radial general del collar (topado al 90% del padre para no sobresalir por los lados)
  const desiredBaseMult = 1.0 + 0.42 * flareCurve * (0.75 + 0.25 * angleFactor);
  const maxAllowedMult = Math.max(1.0, (parentRadius * 0.90) / Math.max(1e-4, baseRadius));
  const radialMult = Math.min(desiredBaseMult, maxAllowedMult);

  // 2. Estiramiento elíptico en el plano de la horquilla (theta = 0 y PI son arriba/abajo de la axila)
  // cos(theta)^2 es máximo en la parte superior/inferior de la unión y 0 en los costados
  const crotchAlign = Math.cos(theta) * Math.cos(theta);
  const axialEllipseBoost = flareCurve * (angleFactor - 0.85) * 0.48 * crotchAlign;

  return { radialMult, axialEllipseBoost };
}

/**
 * Builds realistic botanical tree wood tubes with:
 * 1. Elliptical Branch Collar swelling (+52% cubic smoothstep + 24% vertical stretch) where child limbs emerge.
 * 2. Local Parent Bulge around child sockets so parent wood visibly embraces emerging branches.
 * 3. Basal root flare & buttresses on trunk bases (+45%).
 * 4. Natural longitudinal bark fissures, direct-sculpted knots, and smooth apical dome closing.
 */
export function buildRealisticWoodLimbTube(
  points: THREE.Vector3[],
  opts: RealisticWoodLimbOptions
): THREE.BufferGeometry {
  const cleanPts: THREE.Vector3[] = [points[0].clone()];
  for (let i = 1; i < points.length; i++) {
    if (points[i].distanceToSquared(cleanPts[cleanPts.length - 1]) > 1e-5) {
      cleanPts.push(points[i].clone());
    }
  }
  if (cleanPts.length < 2) {
    cleanPts.push(points[0].clone().add(new THREE.Vector3(0, 0.08, 0)));
  }

  const isApexFork = Boolean(opts.isLeaderContinuation || opts.isTipFork);
  const parentCapFactor = opts.isLeaderContinuation ? 1.0 : opts.isTipFork ? 0.98 : 0.92;
  const effRStart =
    opts.hasParentCollar && opts.maxParentRadius
      ? Math.min(opts.rStart, opts.maxParentRadius * parentCapFactor)
      : opts.rStart;
  const effREnd = Math.min(effRStart * 1.25, opts.rEnd);

  const curve = new THREE.CatmullRomCurve3(cleanPts, false, 'centripetal', 0.5);
  const limbLength = Math.max(0.25, curve.getLength());
  const avgLimbR = Math.max(0.03, (effRStart + effREnd) * 0.5);
  const uvMetricTileSize = 0.45 * (opts.patternScale ?? 1.0);
  const uvRepeatX = Math.max(1, Math.round((2 * Math.PI * avgLimbR) / uvMetricTileSize));
  const uvRepeatY = Math.max(0.2, limbLength / uvMetricTileSize);
  const uvUStart = opts.uvUOffset ?? 0;
  const uvVStart = opts.uvVOffset ?? 0;
  const hasKnots = Boolean(opts.knots && opts.knots.length > 0);
  const hasSockets = Boolean(opts.childSockets && opts.childSockets.length > 0);
  const hasDetailZones = Boolean(opts.detailZones && opts.detailZones.length > 0);
  const hasSculptStamps = Boolean(opts.surfaceSculptStamps && opts.surfaceSculptStamps.length > 0);
  const hasBaseContour = Boolean(
    opts.isTrunk && opts.baseContour?.radialProfile && opts.baseContour.radialProfile.length >= 16
  );
  const protectSculpt = opts.preserveSculptInLod ?? true;
  // Boost tubular & radial subdivision whenever wood knots, child branch sockets, painted detail zones, or base silhouette contours are present
  const baseTSegs = Math.max(
    hasBaseContour ? 24 : hasKnots ? (opts.isTrunk ? 48 : 28) : hasSockets ? (opts.isTrunk ? 32 : 20) : 6,
    opts.tubularSegs
  );
  const preserveFeatureTs: number[] = [];
  if (opts.knots) {
    for (const k of opts.knots) preserveFeatureTs.push(k.t);
  }
  if (opts.childSockets) {
    for (const cs of opts.childSockets) preserveFeatureTs.push(cs.t);
  }
  const baseSamples = computeAdaptiveCurveSamples(
    curve,
    baseTSegs,
    opts.curvatureOptimization ?? 0,
    opts.hasParentCollar || opts.isTrunk,
    preserveFeatureTs
  );

  // SpeedTree v9 Paint Feature Vertices: insert dense local rings ONLY inside painted detail zones
  // (and optionally around sculpted stamps when preserveSculptInLod is enabled) without bloating the rest of the tree!
  const localExtraTs: number[] = [];
  if (hasDetailZones && opts.detailZones) {
    for (const dz of opts.detailZones) {
      const spanT = Math.min(0.22, (dz.radiusM * 1.15) / limbLength);
      const subRings = dz.level >= 2 ? 12 : 8;
      for (let k = 0; k <= subRings; k++) {
        const st = THREE.MathUtils.clamp(dz.t - spanT + (k / subRings) * (spanT * 2), 0.005, 0.995);
        localExtraTs.push(st);
      }
    }
  }
  if (hasSculptStamps && opts.surfaceSculptStamps) {
    const subRings = protectSculpt ? 6 : 3;
    const seenRingBuckets = new Set<number>();
    for (const stmp of opts.surfaceSculptStamps) {
      const spanT = Math.min(0.18, (stmp.radiusM * 1.1) / limbLength);
      for (let k = 0; k <= subRings; k++) {
        const st = THREE.MathUtils.clamp(stmp.t - spanT + (k / subRings) * (spanT * 2), 0.005, 0.995);
        const bucket = Math.round(st * 160);
        if (!seenRingBuckets.has(bucket)) {
          seenRingBuckets.add(bucket);
          localExtraTs.push(st);
        }
      }
    }
  }

  const tSamples = (() => {
    if (localExtraTs.length === 0) return baseSamples;
    const merged = [...baseSamples, ...localExtraTs].sort((a, b) => a - b);
    const deduped: number[] = [merged[0]];
    for (let i = 1; i < merged.length; i++) {
      if (merged[i] - deduped[deduped.length - 1] > 0.004) {
        deduped.push(merged[i]);
      }
    }
    if (deduped[deduped.length - 1] < 0.999) deduped.push(1.0);
    return deduped;
  })();

  const tSegs = tSamples.length - 1;
  const minRadial = opts.isTrunk ? 8 : opts.hasParentCollar ? 6 : 5;
  const detailRadialFloor = hasDetailZones
    ? opts.isTrunk
      ? 32
      : 20
    : hasSculptStamps && protectSculpt
    ? opts.isTrunk
      ? 24
      : 16
    : minRadial;
  const rSegs = Math.max(
    hasBaseContour ? 72 : hasKnots ? (opts.isTrunk ? 24 : 14) : hasSockets ? (opts.isTrunk ? 18 : 12) : minRadial,
    detailRadialFloor,
    opts.radialSegs
  );
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const weldInv: number[] = [];
  const emitWeldMask = Boolean(opts.emitWeldMask);
  const isWeldedLimb = Boolean(opts.parentWeld || opts.isRoot);
  const indices: number[] = [];

  const cBase = new THREE.Color(opts.colBaseHex);
  const cSec = new THREE.Color(opts.colSecondaryHex);
  const cKnotHeart = new THREE.Color('#382a1e');
  const tmpCol = new THREE.Color();

  const baseFloorY = curve.getPointAt(0).y;
  let prevTangent = opts.isTrunk
    ? new THREE.Vector3(0, 1, 0)
    : curve.getTangentAt(0).normalize();
  let normal = new THREE.Vector3(0, 0, 1);
  if (Math.abs(prevTangent.dot(normal)) > 0.9) normal.set(1, 0, 0);
  normal.crossVectors(prevTangent, normal).normalize();

  const phaseOffset = opts.rand() * Math.PI * 2;
  const ridgeFreq = opts.isTrunk ? (opts.rStart >= 0.55 ? 12 : 8) : 6;

  // Precompute SpeedTree Skin Welding reference frame (parent axis & branch exit direction)
  const parentWeld = opts.parentWeld;
  const weldAxis =
    parentWeld && parentWeld.axis.lengthSq() > 1e-6
      ? parentWeld.axis.clone().normalize()
      : null;
  const weldExitDir = parentWeld
    ? curve
        .getPointAt(Math.min(0.25, 1 / Math.max(1, tSegs)))
        .clone()
        .sub(parentWeld.center)
    : null;
  if (weldExitDir && weldAxis) {
    weldExitDir.addScaledVector(weldAxis, -weldExitDir.dot(weldAxis));
    if (weldExitDir.lengthSq() > 1e-6) {
      weldExitDir.normalize();
    } else {
      weldExitDir.set(0, 0, 0);
    }
  }
  const tmpWeldRel = new THREE.Vector3();
  const tmpWeldRad = new THREE.Vector3();

  for (let i = 0; i <= tSegs; i++) {
    const t = tSamples[i];
    const pt = curve.getPointAt(t);
    const rawTan = curve.getTangentAt(t).normalize();
    // Anchor trunk base cross-section parallel to the horizontal ground surface at t=0,
    // smoothly rotating into the trunk lean over t = 0..0.38 so wide/contoured bases never float.
    const tan = opts.isTrunk
      ? new THREE.Vector3(0, 1, 0)
          .lerp(rawTan, THREE.MathUtils.smoothstep(t, 0.0, 0.38))
          .normalize()
      : rawTan;
    const rotAxis = new THREE.Vector3().crossVectors(prevTangent, tan);
    if (rotAxis.lengthSq() > 1e-8) {
      rotAxis.normalize();
      const angle = Math.acos(THREE.MathUtils.clamp(prevTangent.dot(tan), -1, 1));
      normal.applyAxisAngle(rotAxis, angle).normalize();
    }
    const binormal = new THREE.Vector3().crossVectors(tan, normal).normalize();
    prevTangent = tan;

    // Botanical conic taper (or customRadii / SpeedTree Profile Curve override) + smooth concave branch collar + basal flare
    let baseR =
      opts.customRadii && opts.customRadii.length >= 2
        ? (() => {
            const idxF = THREE.MathUtils.clamp(t, 0, 1) * (opts.customRadii!.length - 1);
            const i0 = Math.floor(idxF);
            const i1 = Math.min(opts.customRadii!.length - 1, i0 + 1);
            return Math.max(0.004, THREE.MathUtils.lerp(opts.customRadii![i0], opts.customRadii![i1], idxF - i0));
          })()
        : opts.radiusProfileCurve && opts.radiusProfileCurve.length >= 2
        ? Math.max(
            0.004,
            effRStart *
              THREE.MathUtils.clamp(evaluateParametricCurve(opts.radiusProfileCurve, t), 0.04, 1.5)
          )
        : THREE.MathUtils.lerp(effRStart, effREnd, Math.pow(t, 0.85));

    // User-controlled monumental basal trunk widening (works seamlessly with both Profile Curves and synchronized roots)
    if (opts.isTrunk && (opts.basalFlareBoost ?? 0) > 0.005 && t < 0.36) {
      const bf = Math.pow(1 - t / 0.36, 2.2);
      baseR *= 1.0 + bf * (opts.basalFlareBoost ?? 0);
    }
    const hasSyncRootButtresses = Boolean(opts.isTrunk && opts.rootButtressSpecs && opts.rootButtressSpecs.length > 0);
    let verticalStretch = 1.0;
    if (opts.isRoot && t < 0.14) {
      // Tapered entry: 0.35 * rOuter at t=0 (deep inside trunk core) -> 1.00 * rOuter at t=0.14 (buttress skin)
      const rk = t / 0.14;
      const smoothEntry = rk * rk * (3 - 2 * rk);
      baseR *= THREE.MathUtils.lerp(0.35, 1.0, smoothEntry);
      verticalStretch = 1.0 + smoothEntry * 0.14;
    } else if (opts.isRoot && t < 0.38) {
      // Smooth concave buttress swell right as the root exits the trunk flank
      const rk = 1 - (t - 0.14) / 0.24;
      const smoothRk = rk * rk * (3 - 2 * rk);
      verticalStretch = 1.0 + smoothRk * 0.22;
      baseR *= 1.0 + smoothRk * 0.10;
    } else if (
      opts.isTrunk &&
      !hasSyncRootButtresses &&
      t < 0.22 &&
      !(opts.radiusProfileCurve && opts.radiusProfileCurve.length >= 2)
    ) {
      const flareT = 1 - t / 0.22;
      baseR *= 1 + flareT * flareT * 0.45;
    } else if (opts.hasParentCollar && t < 0.32) {
      if (i === 0 && !parentWeld) {
        // Fallback tuck when parentWeld info is absent
        baseR *= isApexFork ? 0.92 : 0.82;
      }
    }

    // Terminal apex smoothing:
    // Limbs with child branches at the tip tuck smoothly into the fork crotch so no horizontal stump lip protrudes
    // Only true terminal limbs that end in empty air taper down to an apical dome
    if (!opts.isRoot && !opts.hasCleanCutTip) {
      if (opts.hasChildrenAtTip) {
        if (i === tSegs) {
          baseR *= 0.74;
        } else if (i === tSegs - 1) {
          baseR *= 0.91;
        } else if (tSegs >= 16 && i === tSegs - 2) {
          baseR *= 0.97;
        }
      } else {
        // True terminal branch: apical dome smoothing without sharp needle horn
        if (i === tSegs) {
          baseR *= 0.42;
        } else if (i === tSegs - 1) {
          baseR *= 0.76;
        } else if (i === tSegs - 2) {
          baseR *= 0.92;
        }
      }
    }

    const isPalmArch = opts.limbArchetype === 'palm';
    const isBambooArch = opts.limbArchetype === 'bamboo';
    const isCactusArch = opts.limbArchetype === 'cactus';
    const isTuleArch = opts.limbArchetype === 'tule_fluted';
    const megaTrunkFluteMult = opts.isTrunk && (isTuleArch || opts.rStart >= 0.55) ? 1.6 : 1.0;
    const archRoughAtten = isPalmArch ? 0.25 : isBambooArch ? 0.10 : 1.0;
    const barkDepth =
      opts.roughnessAmt *
      archRoughAtten *
      (opts.isTrunk ? 0.14 * megaTrunkFluteMult : opts.isRoot ? 0.18 : 0.06) *
      (1 - t * (opts.isTrunk && (isTuleArch || opts.rStart >= 0.55) ? 0.42 : 0.65));

    // Structural palm leaf-scar rings & bamboo jointed internode rings
    let archetypeRingScale = 1.0;
    if (opts.isTrunk && isPalmArch) {
      const ringCount = 26;
      const ringPhase = (t * ringCount) % 1;
      // Stepped petiole leaf-scar lip
      archetypeRingScale = 1.0 + (ringPhase < 0.22 ? 0.085 * Math.sin((ringPhase / 0.22) * Math.PI) : -0.025 * ringPhase);
    } else if (opts.isTrunk && isBambooArch) {
      const segsBamboo = 8;
      const nodePhase = (t * segsBamboo) % 1;
      const nearNode = Math.min(nodePhase, 1 - nodePhase);
      archetypeRingScale = nearNode < 0.09 ? 1.0 + (1 - nearNode / 0.09) * 0.16 : 0.96 + Math.sin(nodePhase * Math.PI) * 0.03;
    }

    for (let j = 0; j <= rSegs; j++) {
      const u = j / rSegs;
      const theta = j === rSegs ? 0 : u * Math.PI * 2;

      const cactusFlute = isCactusArch && opts.isTrunk ? Math.pow(Math.abs(Math.cos(theta * 5)), 0.75) * 0.24 - 0.10 : 0;

      // Realistic longitudinal bark fissures (running along the branch axis, NO helical screw distortion)
      const longitudinalNoise =
        Math.sin(theta * ridgeFreq + phaseOffset + t * 0.8) * 0.6 +
        Math.cos(theta * (ridgeFreq * 2 - 1) - t * 1.2) * 0.4;

      // Veteran age & botanical structures influence on bark
      const vtFissureMult = 1.0 + (opts.veteranTrunk?.fissureDepth ?? 0) * 1.6;
      const effectiveLongitudinalNoise = longitudinalNoise * vtFissureMult + cactusFlute / Math.max(0.05, barkDepth);

      const vtAge = opts.veteranTrunk?.treeAge ?? 0.5;
      const buttressExtent = 0.25 + vtAge * 0.15;
      const hasSyncButtresses = Boolean(opts.isTrunk && opts.rootButtressSpecs && opts.rootButtressSpecs.length > 0);
      const rootButtress =
        opts.isTrunk && !hasSyncButtresses && t < buttressExtent
          ? Math.max(0, Math.cos(theta * 5 + phaseOffset)) * (1 - t / buttressExtent) * (0.32 + vtAge * 0.28)
          : 0;

      // Wood Knots / Burls deformation & anatomical callus/heartwood carving variables
      let knotDisp = 0;
      let knotHeartMask = 0;
      let knotRimMask = 0;
      let knotIsCrater = false;
      let knotRingWave = 0;
      let knotDarken = 0;
      let knotLipOut = 0;

      // Ancient hollow trunk cavity carving
      let hollowTrunkIndent = 0;
      if (opts.isTrunk && (opts.veteranTrunk?.hollowTrunkCavity ?? 0) > 0.15) {
        const hCav = opts.veteranTrunk!.hollowTrunkCavity!;
        if (t > 0.14 && t < 0.62) {
          const tHollowDist = Math.abs(t - 0.36) / 0.24;
          if (tHollowDist < 1.0) {
            let dAng = Math.abs(theta - 0.25);
            while (dAng > Math.PI) dAng = Math.abs(dAng - Math.PI * 2);
            if (dAng < 0.88) {
              const cavityFactor = (1 - tHollowDist) * (1 - dAng / 0.88) * hCav;
              hollowTrunkIndent = cavityFactor * 0.58 * baseR;
              knotDarken = Math.max(knotDarken, cavityFactor * 0.98);
              knotHeartMask = Math.max(knotHeartMask, cavityFactor * 0.98);
              knotIsCrater = true;
            }
          }
        }
      }

      if (opts.knots && opts.knots.length > 0) {
        for (const knot of opts.knots) {
          let dTheta = Math.abs(theta - knot.angleRad);
          while (dTheta > Math.PI) dTheta = Math.abs(dTheta - Math.PI * 2);

          // True isotropic physical arc-length distance on the cylinder surface (1.75:1 vertical oval scar)
          const arcY = (t - knot.t) * limbLength;
          const arcX = dTheta * Math.max(0.04, baseR);
          const physDist = Math.hypot(arcX, arcY / 1.75);
          const knotScale = Math.max(0.35, knot.radius);
          const knotPhysR = Math.max(0.07, knotScale * baseR * (opts.isTrunk ? 0.68 : 0.58));

          if (physDist < knotPhysR * 2.3) {
            const uKnot = physDist / knotPhysR; // 0 = center, 1 = callus lip, 2.3 = smooth blend to trunk
            const kType =
              knot.type ||
              (knot.depth > 0.65
                ? 'hollow_cavity'
                : knot.stubLength && knot.stubLength > 0.12
                ? 'branch_stub'
                : 'callus_scar');

            // 1. Subtle supportive trunk swell/pocket underneath the high-res conformal knot mesh
            // (The high-res 28x14 conformal knot patch provides crisp organic relief & anatomical colors,
            //  while trunk vertices gently indent under hollow_cavity so the trunk wall never blocks the pit.)
            let rimProfile = 0;
            let centerProfile = 0;
            if (kType === 'hollow_cavity') {
              if (uKnot < 0.90) {
                const cosBell = Math.cos((uKnot / 0.90) * Math.PI * 0.5);
                centerProfile = -0.78 * Math.min(1.4, knotScale) * Math.max(0.5, knot.depth) * cosBell;
              }
            } else if (kType === 'branch_stub') {
              rimProfile = Math.exp(-Math.pow((uKnot - 1.0) / 0.45, 2)) * 0.28 * Math.min(1.4, knotScale);
              if (uKnot < 0.85) {
                centerProfile = 0.18 * Math.min(1.4, knotScale) * Math.cos((uKnot / 0.85) * Math.PI * 0.5);
              }
            } else {
              // Callus scar: gentle smooth trunk swell behind the high-res conformal callus patch
              if (uKnot < 1.35) {
                rimProfile = Math.exp(-Math.pow((uKnot - 0.85) / 0.55, 2)) * 0.16 * Math.min(1.4, knotScale);
              }
            }

            const disp = (rimProfile + centerProfile) * baseR * 0.65;
            knotDisp += disp;
            if (rimProfile > 0.05) {
              knotLipOut = Math.max(knotLipOut, rimProfile * baseR * 0.65);
              knotRimMask = Math.max(knotRimMask, Math.min(1, rimProfile * 1.4));
            }

            // Darken trunk pocket directly behind hollow_cavity so no bright trunk pixels bleed through
            if (uKnot < 0.85 && kType === 'hollow_cavity') {
              const heartFactor = Math.pow(1 - uKnot / 0.85, 0.75);
              knotHeartMask = Math.max(knotHeartMask, heartFactor);
              knotDarken = Math.max(knotDarken, heartFactor);
              knotIsCrater = true;
            }
          }
        }
      }

      const radialDir = normal
        .clone()
        .multiplyScalar(Math.cos(theta))
        .addScaledVector(binormal, Math.sin(theta));

      // Synchronized SpeedTree fluted buttress crests aligned 1:1 with welded root world angles
      const syncButtressDisp =
        hasSyncButtresses && opts.rootButtressSpecs
          ? evaluateTrunkButtressDeformation(
              t,
              Math.atan2(radialDir.z, radialDir.x),
              baseR,
              opts.rootButtressSpecs
            )
          : 0;

      // Local Parent Bulge around child branch sockets (wood visibly pushes out to embrace daughter branches)
      let parentBulge = 0;
      let socketCrotchAO = 0;
      if (opts.childSockets && opts.childSockets.length > 0) {
        for (const sock of opts.childSockets) {
          const dtM = Math.abs(t - sock.t) * limbLength;
          const sockRange = Math.max(0.08, sock.radius * 2.2);
          if (dtM < sockRange) {
            const align = radialDir.dot(sock.dir);
            if (align > 0.12) {
              const tWeight = 1.0 - dtM / sockRange;
              const smoothT = tWeight * tWeight * (3 - 2 * tWeight);
              const angWeight = Math.pow((align - 0.12) / 0.88, 1.35);
              parentBulge = Math.max(parentBulge, smoothT * angWeight * sock.radius * 0.34);
              // Subtle bark-ridge AO right above the emerging daughter branch
              if (t > sock.t && dtM < sock.radius * 1.15) {
                socketCrotchAO = Math.max(socketCrotchAO, smoothT * angWeight * 0.16);
              }
            }
          }
        }
      }

      // Non-destructive SpeedTree v9 Freehand Surface Sculpting (Add / Subtract / Smooth / Set)
      let surfaceSculptDisp = 0;
      let sculptSmoothAtten = 1.0;
      if (opts.surfaceSculptStamps && opts.surfaceSculptStamps.length > 0) {
        const refSculptR = THREE.MathUtils.clamp(baseR, 0.06, 0.65);
        for (const stamp of opts.surfaceSculptStamps) {
          const brushR = Math.max(0.04, stamp.radiusM);
          const arcY = (t - stamp.t) * limbLength;
          if (Math.abs(arcY) >= brushR) continue;
          let dTheta = Math.abs(theta - stamp.angleRad);
          while (dTheta > Math.PI) dTheta = Math.abs(dTheta - Math.PI * 2);
          const arcX = dTheta * Math.max(0.035, baseR);
          const physDist = Math.hypot(arcX, arcY);
          if (physDist < brushR) {
            const u = physDist / brushR;
            const inner = THREE.MathUtils.clamp(stamp.falloff, 0.1, 0.92);
            let w = 1.0;
            if (u <= inner) {
              const ui = u / inner;
              w = 1.0 - 0.12 * ui * ui;
            } else {
              const uo = THREE.MathUtils.clamp((u - inner) / Math.max(0.05, 1.0 - inner), 0, 1);
              const inv = 1.0 - uo;
              w = inv * inv * (3 - 2 * inv) * 0.88;
            }
            const str = THREE.MathUtils.clamp(stamp.strength, 0.05, 1.0);
            if (stamp.mode === 'add') {
              surfaceSculptDisp += w * str * refSculptR * 0.52;
            } else if (stamp.mode === 'subtract') {
              surfaceSculptDisp -= w * str * refSculptR * 0.48;
            } else if (stamp.mode === 'set') {
              const targetH = str * refSculptR * 0.55;
              surfaceSculptDisp = THREE.MathUtils.lerp(surfaceSculptDisp, targetH, w);
            } else if (stamp.mode === 'smooth') {
              surfaceSculptDisp *= 1.0 - w * str * 0.68;
              sculptSmoothAtten *= 1.0 - w * str * 0.55;
            }
          }
        }
      }

      // Roots: pronounced longitudinal wood-grain cords (5 broad lobes + finer strands)
      // matching the grooved, rope-like surface of old exposed surface roots.
      const rootGroove = opts.isRoot ? Math.sin(theta * 5 + phaseOffset) : 0;
      const rootFluting = opts.isRoot
        ? rootGroove * 0.24 * (1 - t * 0.30) +
          Math.sin(theta * 10 - phaseOffset * 0.7) * 0.060 +
          Math.sin(t * 22 + phaseOffset) * 0.05
        : 0;

      // Custom drawn basal cross-section silhouette extrusion (e.g. Tule/Ceiba multi-lobed outline)
      let contourMult = 1.0;
      let contourValleyAO = 0.0;
      if (hasBaseContour && opts.baseContour) {
        const rawSample = samplePolarContour(opts.baseContour.radialProfile, theta);
        const relScale = THREE.MathUtils.clamp(opts.baseContour.reliefScale ?? 1.0, 0.25, 2.0);
        const blendH = THREE.MathUtils.clamp(opts.baseContour.blendHeightFrac ?? 0.80, 0.22, 1.0);
        const hFrac = blendH >= 0.96 ? t * 0.25 : Math.min(1.0, t / blendH);
        const smoothVert = 1.0 - hFrac * hFrac * (3.0 - 2.0 * hFrac) * (blendH >= 0.96 ? 0.35 : 0.85);
        contourMult = Math.max(0.20, 1.0 + (rawSample - 1.0) * relScale * smoothVert);
        if (rawSample < 0.92) {
          contourValleyAO = THREE.MathUtils.clamp((0.92 - rawSample) * 1.45 * smoothVert, 0, 0.42);
        }
      }

      let r = Math.max(
        0.003,
        baseR *
          archetypeRingScale *
          contourMult *
          (1 + effectiveLongitudinalNoise * barkDepth * sculptSmoothAtten + rootButtress + rootFluting) +
          syncButtressDisp +
          knotDisp +
          surfaceSculptDisp +
          parentBulge -
          hollowTrunkIndent
      );
      // Raíces: apenas más anchas que altas; la base debe leerse como una rama
      // redonda que recién se aplasta al llegar al suelo.
      if (opts.isRoot) r *= 1.05;

      let axilLiftX = 0;
      let axilLiftY = 0;
      let axilLiftZ = 0;

      if (opts.hasParentCollar) {
        if (opts.isLeaderContinuation) {
          // Continuación líder: transición 100% continua desde el radio exacto del padre (sin abultamiento ni pellizco)
          if (opts.maxParentRadius && t < 0.25) {
            const blend = t / 0.25;
            r = THREE.MathUtils.lerp(opts.maxParentRadius, r, blend);
          }
        } else {
          // Rama lateral o bifurcación abierta: ensanchamiento basal orgánico + membrana cóncava superior
          const pRad = opts.parentRadius ?? opts.parentWeld?.radius ?? opts.maxParentRadius ?? (baseR * 1.5);
          const bAngle = opts.branchAngleRad ?? 0.85;
          const collar = computeAngledBranchCollarScale(t, theta, baseR, pRad, bAngle);

          // Dirección axial del tronco padre (por defecto +Y)
          const pAxis =
            opts.parentWeld?.axis && opts.parentWeld.axis.lengthSq() > 1e-4
              ? opts.parentWeld.axis
              : new THREE.Vector3(0, 1, 0);

          // Cuánto mira este vértice hacia la axila superior (1.0 arriba, 0.0 lados, -1.0 abajo)
          const axilDot = radialDir.dot(pAxis);
          const collarSpan = 0.32;
          const uCollar = t < collarSpan ? Math.pow(1.0 - t / collarSpan, 2.2) : 0.0;

          // 1. Base más ancha en toda la unión + membrana extra en la parte superior (rellena el corte en V)
          const upperWebBoost = Math.max(0, axilDot) * uCollar * 0.52;
          const lowerShoulderBoost = Math.max(0, -axilDot) * uCollar * 0.22;
          r *= collar.radialMult + collar.axialEllipseBoost + upperWebBoost + lowerShoulderBoost;

          // 2. Deslizar suavemente la membrana superior hacia arriba por el tronco padre
          if (uCollar > 0 && axilDot > 0) {
            const webClimb = Math.pow(axilDot, 1.5) * uCollar * Math.min(pRad * 0.55, baseR * 0.85);
            axilLiftX = pAxis.x * webClimb;
            axilLiftY = pAxis.y * webClimb;
            axilLiftZ = pAxis.z * webClimb;
          }

          // 3. Topar solo el ancho lateral (|axilDot| cercano a 0) para que no sobresalga por los costados del tronco
          if (opts.maxParentRadius && t < collarSpan) {
            const lateralFactor = 1.0 - Math.abs(axilDot); // 1 en costados, 0 arriba/abajo
            const lateralCap = THREE.MathUtils.lerp(0.86, 0.95, t / collarSpan);
            const verticalCap = THREE.MathUtils.lerp(1.18, 1.02, t / collarSpan);
            const effCap = THREE.MathUtils.lerp(verticalCap, lateralCap, lateralFactor);
            r = Math.min(r, opts.maxParentRadius * effCap);
          }
        }
      }

      // Apply elliptical vertical stretch + axil web climb so the branch base merges smoothly into the trunk
      let vx = pt.x + radialDir.x * r + axilLiftX;
      let vy: number;
      if (opts.isRoot && t > 0.30) {
        // La primera mitad (tronco -> rodilla) se mantiene redonda como una rama.
        // A partir de la rodilla el vientre se aplasta contra el suelo y el lomo asoma.
        const flattenBlend = THREE.MathUtils.smoothstep(t, 0.30, 0.62);
        const lowerSquash = THREE.MathUtils.lerp(1.0, 0.50, flattenBlend);
        const upperCrest = THREE.MathUtils.lerp(1.0, 1.06, flattenBlend);
        const yScale = (radialDir.y < 0 ? lowerSquash : upperCrest) * 0.92;
        vy = pt.y + radialDir.y * r * verticalStretch * yScale + axilLiftY;
      } else {
        vy = pt.y + radialDir.y * r * verticalStretch + axilLiftY;
      }
      let vz = pt.z + radialDir.z * r + axilLiftZ;
      if (opts.isTrunk && baseFloorY <= 0.2) {
        if (i === 0) {
          vy = Math.min(vy, baseFloorY - 0.025);
        } else {
          vy = Math.max(vy, baseFloorY - 0.02 + Math.min(0.05, t * 0.25));
        }
      }

      // SpeedTree Skin Welding: project base ring smoothly onto parent contour without horizontal pinching
      const weldWindow = isApexFork ? 0.24 : 0.22;
      if (parentWeld && weldAxis && t < weldWindow) {
        const tNormW = t / weldWindow;
        const invW = 1 - tNormW;
        const weldWeight = invW * invW * (3 - 2 * invW);
        const targetSkinR = parentWeld.radius * (opts.isLeaderContinuation ? 1.0 : opts.isTipFork ? 0.97 : 0.92);
        tmpWeldRel.set(
          vx - parentWeld.center.x,
          vy - parentWeld.center.y,
          vz - parentWeld.center.z
        );
        const axialProj = tmpWeldRel.dot(weldAxis);
        tmpWeldRad.copy(tmpWeldRel).addScaledVector(weldAxis, -axialProj);
        const radDist = tmpWeldRad.length();
        if (radDist > 1e-5) {
          const exitDot =
            weldExitDir && weldExitDir.lengthSq() > 0.5
              ? (tmpWeldRad.dot(weldExitDir) / radDist)
              : 1.0;
          let weldedDist = radDist;
          if (isApexFork) {
            if (radDist > targetSkinR * 1.02) {
              weldedDist = THREE.MathUtils.lerp(radDist, targetSkinR, weldWeight * 0.85);
            } else if (exitDot > 0.0) {
              const flareBias = Math.min(1, exitDot);
              weldedDist = THREE.MathUtils.lerp(radDist, targetSkinR, weldWeight * flareBias * 0.72);
            } else {
              weldedDist = Math.min(radDist, targetSkinR * 0.94);
            }
          } else {
            if (radDist > targetSkinR) {
              weldedDist = THREE.MathUtils.lerp(radDist, targetSkinR, weldWeight);
            } else if (exitDot > 0.1) {
              const flareBias = Math.min(1, (exitDot - 0.1) / 0.9);
              weldedDist = THREE.MathUtils.lerp(radDist, targetSkinR, weldWeight * flareBias * 0.65);
            } else {
              weldedDist = Math.min(radDist, targetSkinR * 0.85);
            }
          }
          const scaleFactor = weldedDist / radDist;
          vx = parentWeld.center.x + weldAxis.x * axialProj + tmpWeldRad.x * scaleFactor;
          vy = parentWeld.center.y + weldAxis.y * axialProj + tmpWeldRad.y * scaleFactor;
          vz = parentWeld.center.z + weldAxis.z * axialProj + tmpWeldRad.z * scaleFactor;
        }
      }

      positions.push(vx, vy, vz);
      if (emitWeldMask) {
        const wk = THREE.MathUtils.clamp(t / 0.28, 0, 1);
        weldInv.push(isWeldedLimb && !isApexFork ? 1 - wk * wk * (3 - 2 * wk) : 0);
      }
      uvs.push(uvUStart + u * uvRepeatX, uvVStart + t * uvRepeatY);

      const hasIntrinsic = isBarkWithIntrinsicColor(opts.barkType);
      if (hasIntrinsic) {
        // Uniform neutral vertexColors matching parent trunk without abrupt seam jumps
        let ao = THREE.MathUtils.clamp(0.96 + longitudinalNoise * 0.025, 0.93, 1.0);
        if (pt.y < 0.25 && (opts.isTrunk || opts.isRoot)) {
          const clampedY = Math.max(0, pt.y);
          ao *= THREE.MathUtils.clamp(0.90 + clampedY * 0.40, 0.90, 1.0);
        } else if (opts.hasParentCollar && t < 0.25 && !isApexFork) {
          const collarK = (1 - t / 0.25) * Math.min(1, t / 0.05);
          const upperFoldBias = Math.max(0, radialDir.y);
          ao *= 1.0 - collarK * upperFoldBias * 0.06;
        }
        if (socketCrotchAO > 0.01) {
          ao *= 1.0 - Math.min(0.12, socketCrotchAO);
        }
        if (contourValleyAO > 0.01) {
          ao *= 1.0 - contourValleyAO * 0.72;
        }
        tmpCol.setRGB(ao, ao, ao);

        if (opts.isRoot) {
          // Raíces viejas semienterradas: madera más oscura y terrosa que la corteza aérea.
          // El degradado se aclara hacia la punta para que el cordón no parezca uniforme.
          const tipLift = THREE.MathUtils.lerp(
            0.44,
            0.82,
            THREE.MathUtils.smoothstep(t, 0.06, 0.62)
          );
          tmpCol.multiply(
            new THREE.Color(0.96 * tipLift, 0.88 * tipLift, 0.74 * tipLift)
          );
        }

        // Nudo limpio: mezcla suave directa de corteza a madera oscura, sin anillo claro "ojo".
        // El callus ya no se pinta con #d4aa78 ni con highlight anular; solo un oscurecimiento progresivo.
        if (knotHeartMask > 0.02) {
          const blendAmt = knotHeartMask * (knotIsCrater ? 0.90 : 0.62);
          tmpCol.lerp(cKnotHeart, Math.min(0.92, blendAmt));
        }
      } else {
        // Deep crevices are darker and weathered, ridges are highlighted
        const creviceShade = THREE.MathUtils.clamp(0.54 + longitudinalNoise * 0.34, 0, 1);
        tmpCol.copy(cBase).lerp(cSec, creviceShade);

        // Natural weathered charcoal scar color + callus ring browning
        if (knotDarken > 0.02) {
          const cCharcoal = new THREE.Color('#1f150e');
          const ringTone = THREE.MathUtils.clamp(knotDarken + knotRingWave, 0, 1);
          tmpCol.lerp(cCharcoal, ringTone * 0.88);
        } else if (knotLipOut > 0.001) {
          const cBurl = new THREE.Color(opts.colSecondaryHex).multiplyScalar(0.75);
          tmpCol.lerp(cBurl, Math.min(0.5, knotLipOut / (0.35 * Math.max(0.01, baseR))));
        }

        // Subtle soil ambient occlusion near base collar (applied uniformly to both trunk and roots)
        if (pt.y < 0.25 && (opts.isTrunk || opts.isRoot)) {
          const clampedY = Math.max(0, pt.y);
          tmpCol.multiplyScalar(0.84 + clampedY * 0.64);
        }
        if (contourValleyAO > 0.01) {
          tmpCol.multiplyScalar(1.0 - contourValleyAO * 0.65);
        }

        // Basal velvet moss on shaded side and lower trunk
        if (opts.veteranTrunk?.mossCoverage && opts.isTrunk && t < 0.35) {
          const mossAmt = opts.veteranTrunk.mossCoverage;
          const northFacing = Math.max(0, -Math.cos(theta));
          const mossFactor = (1 - t / 0.35) * northFacing * mossAmt;
          if (mossFactor > 0.05) {
            const cMoss = new THREE.Color('#3f6212');
            tmpCol.lerp(cMoss, mossFactor * 0.75);
          }
        }

        // Lichen crusts on bark
        if (opts.veteranTrunk?.lichenCoverage && !opts.isRoot) {
          const lichenAmt = opts.veteranTrunk.lichenCoverage;
          const lichenNoise = Math.sin(theta * 7 + t * 14) * Math.cos(theta * 3 - t * 8);
          if (lichenNoise > 0.35) {
            const cLichen = new THREE.Color('#eab308');
            tmpCol.lerp(cLichen, (lichenNoise - 0.35) * 1.5 * lichenAmt * 0.7);
          }
        }
      }

      // Darken the root grain valleys so the longitudinal cords read clearly even under flat light.
      if (opts.isRoot) {
        tmpCol.multiplyScalar(0.86 + rootGroove * 0.14);
      }

      colors.push(
        THREE.MathUtils.clamp(tmpCol.r, 0, 1),
        THREE.MathUtils.clamp(tmpCol.g, 0, 1),
        THREE.MathUtils.clamp(tmpCol.b, 0, 1)
      );
    }
  }

  // Quads connecting adjacent rings
  for (let i = 0; i < tSegs; i++) {
    for (let j = 0; j < rSegs; j++) {
      const a = i * (rSegs + 1) + j;
      const b = (i + 1) * (rSegs + 1) + j;
      const c = (i + 1) * (rSegs + 1) + (j + 1);
      const d = i * (rSegs + 1) + (j + 1);
      indices.push(a, d, b, b, d, c);
    }
  }

  // Compute body-quad vertex normals FIRST so buried endcaps never bend boundary ring normals into +/-Y creases
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  if (emitWeldMask) geo.setAttribute('aWeldInv', new THREE.Float32BufferAttribute(weldInv, 1));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  // Weld normals across the u=0 / u=1 UV seam on body rings
  const bodyNormAttr = geo.attributes.normal as THREE.BufferAttribute | undefined;
  const ringStride = rSegs + 1;
  const lastRingStart = tSegs * ringStride;
  if (bodyNormAttr) {
    for (let i = 0; i <= tSegs; i++) {
      const idx0 = i * ringStride;
      const idx1 = idx0 + rSegs;
      const nx = bodyNormAttr.getX(idx0) + bodyNormAttr.getX(idx1);
      const ny = bodyNormAttr.getY(idx0) + bodyNormAttr.getY(idx1);
      const nz = bodyNormAttr.getZ(idx0) + bodyNormAttr.getZ(idx1);
      const len = Math.hypot(nx, ny, nz) || 1;
      bodyNormAttr.setXYZ(idx0, nx / len, ny / len, nz / len);
      bodyNormAttr.setXYZ(idx1, nx / len, ny / len, nz / len);
    }
  }
  const savedRing0 = bodyNormAttr
    ? Array.from({ length: ringStride }, (_, j) => [
        bodyNormAttr.getX(j),
        bodyNormAttr.getY(j),
        bodyNormAttr.getZ(j),
      ])
    : null;
  const savedLastRing = bodyNormAttr
    ? Array.from({ length: ringStride }, (_, j) => [
        bodyNormAttr.getX(lastRingStart + j),
        bodyNormAttr.getY(lastRingStart + j),
        bodyNormAttr.getZ(lastRingStart + j),
      ])
    : null;

  // Close apex with a smooth rounded dome vertex along the tangent
  const tipTan = curve.getTangentAt(1.0).normalize();
  const domeDist = opts.hasChildrenAtTip ? Math.max(0.008, opts.rEnd * 0.28) : Math.max(0.006, opts.rEnd * 0.25);
  const tipApex = curve.getPointAt(1.0).clone().addScaledVector(tipTan, domeDist);
  const tipApexIdx = positions.length / 3;
  const tipIsBuried = curve.getPointAt(1.0).y < -0.02;
  positions.push(tipApex.x, tipApex.y, tipApex.z);
  if (emitWeldMask) weldInv.push(0);
  uvs.push(uvUStart + 0.5 * uvRepeatX, uvVStart + uvRepeatY);
  const apexCol = isBarkWithIntrinsicColor(opts.barkType) ? new THREE.Color(0.95, 0.95, 0.95) : cBase;
  colors.push(
    THREE.MathUtils.clamp(apexCol.r, 0, 1),
    THREE.MathUtils.clamp(apexCol.g, 0, 1),
    THREE.MathUtils.clamp(apexCol.b, 0, 1)
  );
  // Buried tips (below ground) or clean-cut broken limbs (capped by buildCleanCutWoodCap) skip the apical dome
  if (!tipIsBuried && !opts.hasCleanCutTip) {
    for (let j = 0; j < rSegs; j++) {
      indices.push(lastRingStart + j, lastRingStart + j + 1, tipApexIdx);
    }
  }

  // Seal branch base rings (non-root) with a compact rounded cap so even steep/curved forks never expose a black hollow interior.
  let baseApexIdx = -1;
  const baseTan = curve.getTangentAt(0).normalize();
  if (opts.hasParentCollar && !opts.isRoot) {
    const baseApex = curve.getPointAt(0).clone().addScaledVector(baseTan, -Math.max(0.005, opts.rStart * 0.2));
    baseApexIdx = positions.length / 3;
    positions.push(baseApex.x, baseApex.y, baseApex.z);
    if (emitWeldMask) weldInv.push(0);
    uvs.push(uvUStart + 0.5 * uvRepeatX, uvVStart);
    const baseColVal = isBarkWithIntrinsicColor(opts.barkType)
      ? new THREE.Color(0.95, 0.95, 0.95)
      : cBase;
    colors.push(
      THREE.MathUtils.clamp(baseColVal.r, 0, 1),
      THREE.MathUtils.clamp(baseColVal.g, 0, 1),
      THREE.MathUtils.clamp(baseColVal.b, 0, 1)
    );
    for (let j = 0; j < rSegs; j++) {
      indices.push(j, baseApexIdx, j + 1);
    }
  }

  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  if (emitWeldMask) geo.setAttribute('aWeldInv', new THREE.Float32BufferAttribute(weldInv, 1));
  geo.setIndex(indices);

  const finalNormals = new Float32Array(positions.length);
  if (bodyNormAttr) {
    finalNormals.set(bodyNormAttr.array as Float32Array);
  }
  finalNormals[tipApexIdx * 3] = tipTan.x;
  finalNormals[tipApexIdx * 3 + 1] = tipTan.y;
  finalNormals[tipApexIdx * 3 + 2] = tipTan.z;
  if (baseApexIdx >= 0) {
    finalNormals[baseApexIdx * 3] = -baseTan.x;
    finalNormals[baseApexIdx * 3 + 1] = -baseTan.y;
    finalNormals[baseApexIdx * 3 + 2] = -baseTan.z;
  }
  if (savedRing0 && (opts.hasParentCollar || opts.isTrunk)) {
    for (let j = 0; j < ringStride; j++) {
      finalNormals[j * 3] = savedRing0[j][0];
      finalNormals[j * 3 + 1] = savedRing0[j][1];
      finalNormals[j * 3 + 2] = savedRing0[j][2];
    }
  }
  if (savedLastRing && opts.hasChildrenAtTip) {
    for (let j = 0; j < ringStride; j++) {
      const idx = (lastRingStart + j) * 3;
      finalNormals[idx] = savedLastRing[j][0];
      finalNormals[idx + 1] = savedLastRing[j][1];
      finalNormals[idx + 2] = savedLastRing[j][2];
    }
  }
  geo.setAttribute('normal', new THREE.BufferAttribute(finalNormals, 3));
  if (opts.parentWeld) {
    const weldFactor = opts.isTrunk ? 1.8 : 1.25;
    const blendLen = Math.max(
      opts.parentWeld.radius * 2.0,
      opts.parentWeld.radius + effRStart * weldFactor,
      effRStart * 2.0
    );
    applySpeedTreeWeldNormalBlend(
      geo,
      opts.parentWeld.center,
      blendLen,
      opts.parentWeld.axis
    );
  }
  return geo;
}

/**
 * Builds a clean, beveled exposed-wood cut cap for snapped/broken branches:
 * - Never protrudes outside the bark (max radius 0.97 * tipRadius).
 * - Separate vertices for crisp hard-crease normals and sapwood -> heartwood gradient.
 */
export function buildCleanCutWoodCap(
  tipCenter: THREE.Vector3,
  branchTangent: THREE.Vector3,
  tipRadius: number,
  radialSegs: number,
  rand: () => number
): THREE.BufferGeometry {
  const segs = Math.max(8, radialSegs);
  // Align cut plane flush with the branch's exact end ring (no tilted gap or overhanging white collar)
  const cutNormal = branchTangent.clone().normalize();

  const ref = Math.abs(cutNormal.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const uAxis = new THREE.Vector3().crossVectors(cutNormal, ref).normalize();
  const vAxis = new THREE.Vector3().crossVectors(cutNormal, uAxis).normalize();

  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const cSapwood = new THREE.Color('#b0895a');
  const cHeartwood = new THREE.Color('#5c3d24');
  const rBase = Math.max(0.006, tipRadius);

  const centerOffset = (rand() - 0.5) * rBase * 0.12;
  positions.push(
    tipCenter.x + cutNormal.x * centerOffset,
    tipCenter.y + cutNormal.y * centerOffset,
    tipCenter.z + cutNormal.z * centerOffset
  );
  uvs.push(0.5, 0.5);
  colors.push(cHeartwood.r, cHeartwood.g, cHeartwood.b);

  const rings = [
    { rMult: 0.58, col: cHeartwood.clone().lerp(cSapwood, 0.45), zLift: centerOffset * 0.5, wobbleAmp: 0.04 },
    { rMult: 0.99, col: cSapwood, zLift: 0, wobbleAmp: 0.0 },
  ];

  for (let rIdx = 0; rIdx < rings.length; rIdx++) {
    const ring = rings[rIdx];
    for (let j = 0; j <= segs; j++) {
      const a = (j / segs) * Math.PI * 2;
      const wobble = 1 + Math.sin(a * 3 + tipCenter.x * 9) * ring.wobbleAmp;
      const r = rBase * ring.rMult * wobble;
      const zShift = ring.zLift + (rIdx === 0 ? Math.sin(a * 2) * rBase * 0.03 : 0);

      const px = tipCenter.x + (uAxis.x * Math.cos(a) + vAxis.x * Math.sin(a)) * r + cutNormal.x * zShift;
      const py = tipCenter.y + (uAxis.y * Math.cos(a) + vAxis.y * Math.sin(a)) * r + cutNormal.y * zShift;
      const pz = tipCenter.z + (uAxis.z * Math.cos(a) + vAxis.z * Math.sin(a)) * r + cutNormal.z * zShift;

      positions.push(px, py, pz);
      uvs.push(0.5 + Math.cos(a) * 0.5 * ring.rMult, 0.5 + Math.sin(a) * 0.5 * ring.rMult);
      colors.push(ring.col.r, ring.col.g, ring.col.b);
    }
  }

  const stride = segs + 1;
  for (let j = 0; j < segs; j++) {
    indices.push(0, 1 + j, 1 + j + 1);
  }
  for (let j = 0; j < segs; j++) {
    const a = 1 + j;
    const b = 1 + stride + j;
    const c = 1 + stride + j + 1;
    const d = 1 + j + 1;
    indices.push(a, b, c, a, c, d);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function setGeometryColor(geo: THREE.BufferGeometry, color: THREE.Color | string): void {
  const c = typeof color === 'string' ? new THREE.Color(color) : color;
  const count = geo.attributes.position.count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

/**
 * Generates true 3D high-relief botanical meshes for:
 * 1. Healed callus scar rings (Rodetes cicatriciales con madera concéntrica).
 * 2. Protruding broken/pruned branch stubs (Tocones o muñones de poda con fractura astillada).
 * 3. Ancient deep hollow rot cavities (Cráteres huecos / ojos de madera añeja de vejez).
 * 4. Shelf bracket fungi (Setas de madera / yesqueros tipo Fomes fomentarius / Ganoderma).
 * 5. Amber viscous resin tears (Gotas y exudaciones de savia ámbar).
 * 6. Defensive sharp bark thorns (Espinas cónicas protectoras).
 * 7. Peeling bark flakes (Placas de corteza desprendidas exfoliantes).
 */
export function buildSculptedWoodKnotAndVeterancyMeshes(
  res: ResolvedSculptLimb,
  raw: SculptLimbNode,
  knots: WoodKnotSpec[],
  config: CustomSculptTreeConfig,
  lod: PolygonLOD,
  rand: () => number,
  profileOpts?: {
    /** Optional explicit radius samples along t=0..1 (overrides rStart->rEnd taper, used for ringed palm stipes) */
  customRadii?: number[];
  radiusProfileCurve?: CurveControlPoint[];
    basalFlareBoost?: number;
    hasSyncButtresses?: boolean;
  }
): THREE.BufferGeometry[] {
  const outGeos: THREE.BufferGeometry[] = [];
  const isTrunk = res.kind === 'trunk';
  const cTrunkBase = new THREE.Color(config.trunkColor || '#5c4033');
  const cTrunkSec = new THREE.Color(config.trunkSecondaryColor || '#75573e');

  const evalLimbRadiusAt = (sampleT: number): number => {
    let r =
      isTrunk && profileOpts?.radiusProfileCurve && profileOpts.radiusProfileCurve.length >= 2
        ? Math.max(
            0.004,
            res.radiusStart *
              THREE.MathUtils.clamp(evaluateParametricCurve(profileOpts.radiusProfileCurve, sampleT), 0.04, 1.5)
          )
        : THREE.MathUtils.lerp(res.radiusStart, res.radiusEnd, Math.pow(sampleT, 0.85));
    if (isTrunk && (profileOpts?.basalFlareBoost ?? 0) > 0.005 && sampleT < 0.36) {
      const bf = Math.pow(1 - sampleT / 0.36, 2.2);
      r *= 1.0 + bf * (profileOpts?.basalFlareBoost ?? 0);
    }
    if (
      isTrunk &&
      !profileOpts?.hasSyncButtresses &&
      sampleT < 0.22 &&
      !(profileOpts?.radiusProfileCurve && profileOpts.radiusProfileCurve.length >= 2)
    ) {
      const flareT = 1 - sampleT / 0.22;
      r *= 1 + flareT * flareT * 0.45;
    }
    return Math.max(0.015, r);
  };

  // 1. SCULPT 3D WOOD KNOTS (Anatomical knots on limb surface)
  if (knots && knots.length > 0) {
    // Helper: Parallel-Transport frame identical to buildRealisticWoodLimbTube & TreeViewport click raycaster
    const sampleParallelFrameAt = (targetT: number) => {
      const steps = 32;
      let prevTan = res.curve.getTangentAt(0).normalize();
      let fNorm = new THREE.Vector3(0, 0, 1);
      if (Math.abs(prevTan.dot(fNorm)) > 0.9) fNorm.set(1, 0, 0);
      fNorm.crossVectors(prevTan, fNorm).normalize();
      for (let s = 1; s <= steps; s++) {
        const curT = (s / steps) * targetT;
        const curTan = res.curve.getTangentAt(curT).normalize();
        const axis = new THREE.Vector3().crossVectors(prevTan, curTan);
        if (axis.lengthSq() > 1e-8) {
          axis.normalize();
          const ang = Math.acos(THREE.MathUtils.clamp(prevTan.dot(curTan), -1, 1));
          fNorm.applyAxisAngle(axis, ang).normalize();
        }
        prevTan = curTan;
      }
      const fBinorm = new THREE.Vector3().crossVectors(prevTan, fNorm).normalize();
      return { norm: fNorm, binorm: fBinorm };
    };

    const limbLen = Math.max(0.25, res.curve.getLength());

    for (let kIdx = 0; kIdx < knots.length; kIdx++) {
      const knot = knots[kIdx];
      const t = THREE.MathUtils.clamp(knot.t, 0.06, 0.94);
      const curvePt = res.curve.getPointAt(t);
      const curveTan = res.curve.getTangentAt(t).normalize();
      const { norm, binorm } = sampleParallelFrameAt(t);

      const radialDir = norm
        .clone()
        .multiplyScalar(Math.cos(knot.angleRad))
        .addScaledVector(binorm, Math.sin(knot.angleRad))
        .normalize();

      const limbR = evalLimbRadiusAt(t);
      const surfacePt = curvePt.clone().addScaledVector(radialDir, limbR * 0.98);
      const knotScale = Math.max(0.35, knot.radius);
      const kRad = Math.max(0.055, knotScale * limbR * (isTrunk ? 0.54 : 0.44));
      const kType =
        knot.type ||
        (knot.depth > 0.65
          ? 'hollow_cavity'
          : knot.stubLength && knot.stubLength > 0.12
          ? 'branch_stub'
          : 'callus_scar');

      if (kType === 'branch_stub') {
        // 🪵 TOCÓN O MUÑÓN DE PODA: Embedded 65% deep into the trunk + flared +45% basal bark collar + splintered dark tip
        const protrudeLen = Math.max(0.09, (knot.stubLength ?? 0.45) * knotScale * limbR * 1.25);
        const embedDepth = limbR * 0.65;
        const totalStubLen = protrudeLen + embedDepth;
        const nSegs = lod === 'low' ? 12 : 18;
        const hSegs = 8;

        const stubGeo = new THREE.CylinderGeometry(kRad * 0.68, kRad * 0.94, totalStubLen, nSegs, hSegs, false);
        const posAttr = stubGeo.attributes.position;
        const colArr = new Float32Array(posAttr.count * 3);
        const cPith = new THREE.Color('#1f1108');
        const cSapwood = new THREE.Color('#d49a5a');

        for (let i = 0; i < posAttr.count; i++) {
          let lx = posAttr.getX(i);
          let ly = posAttr.getY(i);
          let lz = posAttr.getZ(i);
          const normH = THREE.MathUtils.clamp((ly + totalStubLen * 0.5) / totalStubLen, 0, 1);
          const surfaceNorm = embedDepth / totalStubLen;
          const relFromSurface = (normH - surfaceNorm) / Math.max(0.05, 1 - surfaceNorm);

          // +45% smoothstep flared bark collar around the base where the stub exits the trunk
          if (relFromSurface > -0.15 && relFromSurface < 0.34) {
            const collarPhase = 1.0 - Math.abs((relFromSurface - 0.05) / 0.29);
            const s = THREE.MathUtils.clamp(collarPhase, 0, 1);
            const smoothCollar = s * s * (3 - 2 * s);
            const flareMult = 1.0 + smoothCollar * 0.45;
            lx *= flareMult;
            lz *= flareMult;
          }

          const isTipCutFace = normH > 0.92;
          if (isTipCutFace) {
            const ang = Math.atan2(lz, lx);
            const rFrac = Math.min(1, Math.hypot(lx, lz) / Math.max(0.005, kRad * 0.68));
            const splinter = (Math.sin(ang * 5.0) * 0.5 + (rand() - 0.5)) * protrudeLen * 0.16;
            ly += splinter;
            // Concentric growth rings: dark heartwood pith in center -> warm amber sapwood on outer cut rim
            const ringWave = 0.5 + 0.5 * Math.sin(rFrac * 18.0);
            const tipCol = cPith.clone().lerp(cSapwood, Math.pow(rFrac, 0.85) * 0.78 + ringWave * 0.16);
            colArr[i * 3] = tipCol.r;
            colArr[i * 3 + 1] = tipCol.g;
            colArr[i * 3 + 2] = tipCol.b;
          } else {
            const sideAO = 0.92 + normH * 0.08;
            colArr[i * 3] = sideAO;
            colArr[i * 3 + 1] = sideAO;
            colArr[i * 3 + 2] = sideAO;
          }
          posAttr.setXYZ(i, lx, ly, lz);
        }
        stubGeo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
        stubGeo.computeVertexNormals();

        const qY = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), radialDir);
        stubGeo.applyQuaternion(qY);
        const centerOffset = (protrudeLen - embedDepth) * 0.5;
        stubGeo.translate(
          surfacePt.x + radialDir.x * centerOffset,
          surfacePt.y + radialDir.y * centerOffset,
          surfacePt.z + radialDir.z * centerOffset
        );
        // SpeedTree normal blending at the stub base collar so it fuses seamlessly with the trunk
        applySpeedTreeWeldNormalBlend(stubGeo, curvePt, limbR + kRad * 1.4, curveTan);
        outGeos.push(ensureStandardAttributes(stubGeo));
      } else {
        // 🪵 HIGH-RESOLUTION CONFORMAL SCULPTED KNOT PATCH (Callo / Cráter):
        // 28×14 dense polar grid wrapped directly onto the trunk cylinder surface with buried outer skirt,
        // SpeedTree normal blending along the border (zero floating gap), bold 3D organic relief,
        // and high-contrast anatomical colors (bark swell -> warm amber callus -> dark ringed heartwood / pitch crater).
        const isCrater = kType === 'hollow_cavity';
        const angSegs = lod === 'low' ? 18 : 28;
        const radRings = lod === 'low' ? 9 : 14;
        const patchR = Math.max(0.085, knotScale * limbR * (isTrunk ? 0.72 : 0.60));
        const ovalY = 1.75; // Anatomical 1.75:1 vertical oval wood scar proportion
        const maxDeltaTheta = Math.min(Math.PI * 0.44, patchR / Math.max(0.045, limbR));
        const depthFactor = THREE.MathUtils.clamp(knot.depth ?? 0.65, 0.3, 1.3);
        const seed = kIdx * 2.17 + knot.t * 17.3 + knot.angleRad * 3.1;

        const positions: number[] = [];
        const uvs: number[] = [];
        const colors: number[] = [];
        const indices: number[] = [];
        const vertRhos: number[] = [];
        const vertTrunkDirs: THREE.Vector3[] = [];

        const evalKnotVertex = (rho: number, phi: number) => {
          const wobble =
            1.0 +
            0.10 * Math.sin(phi * 3.0 + seed) +
            0.06 * Math.cos(phi * 5.0 - seed * 1.3) +
            0.035 * Math.sin(phi * 7.0 + seed * 0.7);
          const dTheta = Math.cos(phi) * rho * maxDeltaTheta * wobble;
          const dY = Math.sin(phi) * rho * patchR * ovalY * wobble;

          const sT = THREE.MathUtils.clamp(t + dY / limbLen, 0.01, 0.99);
          const sAng = knot.angleRad + dTheta;
          const sPt = res.curve.getPointAt(sT);
          const sR = evalLimbRadiusAt(sT);
          const sDir = norm
            .clone()
            .multiplyScalar(Math.cos(sAng))
            .addScaledVector(binorm, Math.sin(sAng))
            .normalize();

          // 3D Anatomical relief relative to trunk cylinder surface (sR)
          let relief = 0;
          if (isCrater) {
            // Low-profile weathered outer bark rim peaking at rho ≈ 0.66
            const rimBell = Math.exp(-Math.pow((rho - 0.66) / 0.18, 2));
            const rimCracks =
              (Math.sin(phi * 9.0 + seed) * 0.5 + Math.cos(phi * 13.0 - seed) * 0.5) * 0.03 * patchR;
            relief += rimBell * (0.19 * patchR) + rimBell * rimCracks;

            // Deep hollow cavity plunging steeply inward for rho < 0.55
            if (rho < 0.55) {
              const uC = rho / 0.55;
              const bowlDepth = Math.min(patchR * 0.62, sR * 0.58) * depthFactor;
              relief -= Math.pow(Math.cos(uC * Math.PI * 0.5), 0.72) * bowlDepth;
            }
          } else {
            // Callo de cicatrización: subtle low-relief healing callus lip peaking at rho ≈ 0.58
            const lipBell = Math.exp(-Math.pow((rho - 0.58) / 0.22, 2));
            const lipFolds = (0.5 + 0.5 * Math.sin(phi * 11.0 + seed)) * 0.03 * patchR;
            relief += lipBell * (0.21 * patchR) + lipBell * lipFolds;

            // Central dark wooden scar eye with subtle concentric growth-ring ripples
            if (rho < 0.46) {
              const uE = rho / 0.46;
              const eyeDip = Math.cos(uE * Math.PI * 0.5) * 0.20 * patchR * depthFactor;
              const ringRipples = Math.sin(rho * 30.0) * 0.016 * patchR * (1 - uE);
              relief += 0.06 * patchR * (1 - uE) - eyeDip + ringRipples;
            }
          }

          // Bury outer skirt (rho > 0.80) cleanly inside the trunk surface so ZERO floating gap ever appears
          if (rho > 0.80) {
            const skirtT = (rho - 0.80) / 0.20;
            const smoothSkirt = skirtT * skirtT * (3 - 2 * skirtT);
            relief = THREE.MathUtils.lerp(relief, -sR * 0.10, smoothSkirt);
          }

          const finalR = Math.max(0.008, sR + relief);
          const pos = sPt.clone().addScaledVector(sDir, finalR);

          // Harmonized bark-matching vertex color: outer lip keeps natural bark (10% warmer/darker),
          // reserving dark inner wood (#4a3728 -> #2b1e16) smoothly for the sunken center (rho < 0.55)
          let cr = 0.96;
          let cg = 0.96;
          let cb = 0.96;

          const uFade = THREE.MathUtils.clamp(rho / 0.55, 0, 1);
          const smoothCenter = 1.0 - uFade * uFade * (3 - 2 * uFade);
          if (isCrater) {
            if (rho < 0.55) {
              cr = THREE.MathUtils.lerp(0.88, 0.12, smoothCenter);
              cg = THREE.MathUtils.lerp(0.86, 0.08, smoothCenter);
              cb = THREE.MathUtils.lerp(0.84, 0.05, smoothCenter);
            } else if (rho < 0.78) {
              const uRim = (rho - 0.55) / 0.23;
              cr = THREE.MathUtils.lerp(0.88, 0.96, uRim);
              cg = THREE.MathUtils.lerp(0.86, 0.96, uRim);
              cb = THREE.MathUtils.lerp(0.84, 0.96, uRim);
            }
          } else {
            if (rho < 0.55) {
              const rings = 0.5 + 0.5 * Math.sin(uFade * 16.0);
              const centerR = THREE.MathUtils.lerp(0.19, 0.34, rings * 0.4 + uFade * 0.4);
              const centerG = THREE.MathUtils.lerp(0.13, 0.24, rings * 0.4 + uFade * 0.4);
              const centerB = THREE.MathUtils.lerp(0.09, 0.17, rings * 0.4 + uFade * 0.4);
              cr = THREE.MathUtils.lerp(0.88, centerR, smoothCenter);
              cg = THREE.MathUtils.lerp(0.86, centerG, smoothCenter);
              cb = THREE.MathUtils.lerp(0.84, centerB, smoothCenter);
            } else if (rho < 0.78) {
              const uRim = (rho - 0.55) / 0.23;
              cr = THREE.MathUtils.lerp(0.88, 0.96, uRim);
              cg = THREE.MathUtils.lerp(0.86, 0.96, uRim);
              cb = THREE.MathUtils.lerp(0.84, 0.96, uRim);
            }
          }

          positions.push(pos.x, pos.y, pos.z);
          uvs.push(0.5 + Math.cos(phi) * rho * 0.5, 0.5 + Math.sin(phi) * rho * 0.5);
          colors.push(cr, cg, cb);
          vertRhos.push(rho);
          vertTrunkDirs.push(sDir);
        };

        // Vertex 0: center of knot eye/cavity
        evalKnotVertex(0, 0);

        // Concentric rings 1..radRings
        for (let rIdx = 1; rIdx <= radRings; rIdx++) {
          const rho = rIdx / radRings;
          for (let aIdx = 0; aIdx < angSegs; aIdx++) {
            const phi = (aIdx / angSegs) * Math.PI * 2;
            evalKnotVertex(rho, phi);
          }
        }

        // Center triangle fan (counter-clockwise outward-facing)
        for (let aIdx = 0; aIdx < angSegs; aIdx++) {
          const nextA = (aIdx + 1) % angSegs;
          indices.push(0, 1 + aIdx, 1 + nextA);
        }

        // Concentric ring quads (counter-clockwise outward-facing)
        for (let rIdx = 1; rIdx < radRings; rIdx++) {
          const currStart = 1 + (rIdx - 1) * angSegs;
          const nextStart = 1 + rIdx * angSegs;
          for (let aIdx = 0; aIdx < angSegs; aIdx++) {
            const nextA = (aIdx + 1) % angSegs;
            const a = currStart + aIdx;
            const b = nextStart + aIdx;
            const c = nextStart + nextA;
            const d = currStart + nextA;
            indices.push(a, b, c, a, c, d);
          }
        }

        const knotGeo = new THREE.BufferGeometry();
        knotGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        knotGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        knotGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
        knotGeo.setIndex(indices);
        knotGeo.computeVertexNormals();

        // SpeedTree Normal Blending along the outer bark skirt (rho > 0.72) so lighting melts invisibly into trunk
        const kNormAttr = knotGeo.attributes.normal;
        const tmpN = new THREE.Vector3();
        for (let vi = 0; vi < vertRhos.length; vi++) {
          const rho = vertRhos[vi];
          if (rho > 0.72) {
            const bw = THREE.MathUtils.clamp((rho - 0.72) / 0.24, 0, 1);
            const smoothBW = bw * bw * (3 - 2 * bw);
            tmpN.fromBufferAttribute(kNormAttr, vi);
            tmpN.lerp(vertTrunkDirs[vi], smoothBW).normalize();
            kNormAttr.setXYZ(vi, tmpN.x, tmpN.y, tmpN.z);
          }
        }
        kNormAttr.needsUpdate = true;
        outGeos.push(ensureStandardAttributes(knotGeo));
      }
    }
  }

  // 2. BOTANICAL VETERAN TRUNK STRUCTURES (Age, Senescence & Natural Wood Defects)
  if (isTrunk && config.veteranTrunk) {
    const vt = config.veteranTrunk;
    const age = vt.treeAge ?? 0.5;

    // 🍄 HONGOS YESQUEROS / SETAS DE MADERA EN FORMA DE REPISA (Fomes fomentarius / Ganoderma)
    const fungiIntensity = vt.bracketFungi ?? (age > 0.6 ? (age - 0.6) * 1.8 : 0);
    if (fungiIntensity > 0.05) {
      const count = Math.max(3, Math.round(fungiIntensity * 9.5));
      for (let f = 0; f < count; f++) {
        const ft = THREE.MathUtils.clamp(0.28 + (f / (count + 0.5)) * 0.48 + (rand() - 0.5) * 0.05, 0.26, 0.80);
        const fPt = res.curve.getPointAt(ft);
        const fTan = res.curve.getTangentAt(ft).normalize();
        const fAngle = (f * 2.4 + rand() * 0.5) % (Math.PI * 2);

        let fNorm = new THREE.Vector3(0, 0, 1);
        if (Math.abs(fTan.dot(fNorm)) > 0.9) fNorm.set(1, 0, 0);
        fNorm.crossVectors(fTan, fNorm).normalize();
        const fBinorm = new THREE.Vector3().crossVectors(fTan, fNorm).normalize();
        const fRadDir = fNorm.clone().multiplyScalar(Math.cos(fAngle)).addScaledVector(fBinorm, Math.sin(fAngle)).normalize();

        const horizDir = new THREE.Vector3(fRadDir.x, 0, fRadDir.z);
        if (horizDir.lengthSq() < 0.05) continue;
        horizDir.normalize();

        const limbR = evalLimbRadiusAt(ft);
        const shelfW = Math.max(0.11, limbR * 0.52 * (0.8 + rand() * 0.5));
        const shelfH = shelfW * 0.35;

        const shelf = new THREE.CylinderGeometry(
          shelfW,
          shelfW * 0.76,
          shelfH,
          12,
          1,
          false,
          -Math.PI * 0.5,
          Math.PI
        );
        const qHoriz = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), horizDir);
        shelf.applyQuaternion(qHoriz);
        const shelfPos = fPt.clone().addScaledVector(horizDir, limbR * 0.82);
        shelf.translate(shelfPos.x, shelfPos.y, shelfPos.z);

        const shelfPosAttr = shelf.attributes.position;
        const shelfCols = new Float32Array(shelfPosAttr.count * 3);
        const cFungiInner = new THREE.Color('#4a3728');
        const cFungiOchre = new THREE.Color('#a87538');
        const cFungiMargin = new THREE.Color('#ece1cb');
        for (let i = 0; i < shelfPosAttr.count; i++) {
          const py = shelfPosAttr.getY(i);
          const isTop = py >= shelfPos.y + shelfH * 0.15;
          const tone = isTop
            ? (i % 3 === 0 ? cFungiMargin : (i % 2 === 0 ? cFungiOchre : cFungiInner))
            : new THREE.Color('#cbba9e');
          shelfCols[i * 3] = tone.r;
          shelfCols[i * 3 + 1] = tone.g;
          shelfCols[i * 3 + 2] = tone.b;
        }
        shelf.setAttribute('color', new THREE.BufferAttribute(shelfCols, 3));
        shelf.computeVertexNormals();
        outGeos.push(ensureStandardAttributes(shelf));
      }
    }

    // 💧 EXUDACIONES DE RESINA / SAVIA ÁMBAR (Viscous amber resin drops)
    const resinIntensity = vt.resinExudation ?? (age > 0.35 ? (age - 0.35) * 0.7 : 0);
    if (resinIntensity > 0.05) {
      const dropCount = Math.max(2, Math.round(resinIntensity * 8));
      for (let d = 0; d < dropCount; d++) {
        const dt = THREE.MathUtils.clamp(0.25 + (d / (dropCount + 0.5)) * 0.55 + (rand() - 0.5) * 0.06, 0.18, 0.85);
        const dPt = res.curve.getPointAt(dt);
        const dTan = res.curve.getTangentAt(dt).normalize();
        const dAngle = (d * 1.9 + rand() * 0.7) % (Math.PI * 2);

        let dNorm = new THREE.Vector3(0, 0, 1);
        if (Math.abs(dTan.dot(dNorm)) > 0.9) dNorm.set(1, 0, 0);
        dNorm.crossVectors(dTan, dNorm).normalize();
        const dBinorm = new THREE.Vector3().crossVectors(dTan, dNorm).normalize();
        const dRadDir = dNorm.clone().multiplyScalar(Math.cos(dAngle)).addScaledVector(dBinorm, Math.sin(dAngle)).normalize();

        const limbR = evalLimbRadiusAt(dt);
        const dropR = Math.max(0.016, limbR * 0.075 * (0.8 + rand() * 0.5));
        const drop = new THREE.SphereGeometry(dropR, 8, 6);
        drop.scale(0.65, 1.85, 0.65);
        const dropPos = dPt.clone().addScaledVector(dRadDir, limbR * 0.95);
        dropPos.y -= dropR * 0.8;
        drop.translate(dropPos.x, dropPos.y, dropPos.z);
        setGeometryColor(drop, new THREE.Color('#d97706'));
        outGeos.push(ensureStandardAttributes(drop));
      }
    }

    // 🌵 ESPINAS O AGUIJONES DEFENSIVOS (Defensive conical bark thorns)
    const spineIntensity = vt.defensiveSpines ?? 0;
    if (spineIntensity > 0.05) {
      const spineCount = Math.max(6, Math.round(spineIntensity * 22));
      for (let s = 0; s < spineCount; s++) {
        const st = THREE.MathUtils.clamp(0.18 + (s / (spineCount + 0.5)) * 0.65 + (rand() - 0.5) * 0.05, 0.12, 0.88);
        const sPt = res.curve.getPointAt(st);
        const sTan = res.curve.getTangentAt(st).normalize();
        const sAngle = (s * 2.15 + rand() * 0.4) % (Math.PI * 2);

        let sNorm = new THREE.Vector3(0, 0, 1);
        if (Math.abs(sTan.dot(sNorm)) > 0.9) sNorm.set(1, 0, 0);
        sNorm.crossVectors(sTan, sNorm).normalize();
        const sBinorm = new THREE.Vector3().crossVectors(sTan, sNorm).normalize();
        const sRadDir = sNorm.clone().multiplyScalar(Math.cos(sAngle)).addScaledVector(sBinorm, Math.sin(sAngle)).normalize();

        const limbR = evalLimbRadiusAt(st);
        const spineR = Math.max(0.014, limbR * 0.055);
        const spineH = spineR * 2.8;

        const spine = new THREE.ConeGeometry(spineR, spineH, 6);
        const qSpine = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), sRadDir);
        spine.applyQuaternion(qSpine);
        const spinePos = sPt.clone().addScaledVector(sRadDir, limbR * 0.90 + spineH * 0.42);
        spine.translate(spinePos.x, spinePos.y, spinePos.z);

        const spinePosAttr = spine.attributes.position;
        const spineCols = new Float32Array(spinePosAttr.count * 3);
        const cSpineBase = new THREE.Color('#382214');
        const cSpineTip = new THREE.Color('#b45309');
        for (let i = 0; i < spinePosAttr.count; i++) {
          const pt = new THREE.Vector3(spinePosAttr.getX(i), spinePosAttr.getY(i), spinePosAttr.getZ(i));
          const f = THREE.MathUtils.clamp(pt.clone().sub(sPt).dot(sRadDir) / (limbR + spineH), 0, 1);
          const c = cSpineBase.clone().lerp(cSpineTip, f);
          spineCols[i * 3] = c.r;
          spineCols[i * 3 + 1] = c.g;
          spineCols[i * 3 + 2] = c.b;
        }
        spine.setAttribute('color', new THREE.BufferAttribute(spineCols, 3));
        spine.computeVertexNormals();
        outGeos.push(ensureStandardAttributes(spine));
      }
    }

    // 🍂 PLACAS O ESCAMAS DESPRENDIDAS (Peeling bark plates)
    const peelIntensity = vt.barkPeeling ?? (age > 0.55 ? (age - 0.55) * 1.2 : 0);
    if (peelIntensity > 0.05) {
      const peelCount = Math.max(3, Math.round(peelIntensity * 9));
      for (let p = 0; p < peelCount; p++) {
        const ptT = THREE.MathUtils.clamp(0.2 + (p / (peelCount + 0.5)) * 0.6 + (rand() - 0.5) * 0.06, 0.15, 0.85);
        const pPt = res.curve.getPointAt(ptT);
        const pTan = res.curve.getTangentAt(ptT).normalize();
        const pAngle = (p * 2.6 + rand() * 0.5) % (Math.PI * 2);

        let pNorm = new THREE.Vector3(0, 0, 1);
        if (Math.abs(pTan.dot(pNorm)) > 0.9) pNorm.set(1, 0, 0);
        pNorm.crossVectors(pTan, pNorm).normalize();
        const pBinorm = new THREE.Vector3().crossVectors(pTan, pNorm).normalize();
        const pRadDir = pNorm.clone().multiplyScalar(Math.cos(pAngle)).addScaledVector(pBinorm, Math.sin(pAngle)).normalize();

        const limbR = evalLimbRadiusAt(ptT);
        const plateW = Math.max(0.06, limbR * 0.32);
        const plateH = plateW * 1.6;

        const plate = new THREE.PlaneGeometry(plateW, plateH, 2, 2);
        const qPlate = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), pRadDir);
        plate.applyQuaternion(qPlate);
        const platePos = plate.attributes.position;
        for (let i = 0; i < platePos.count; i++) {
          const vx = platePos.getX(i);
          const vy = platePos.getY(i);
          const vz = platePos.getZ(i);
          const curl = (Math.abs(vx) + Math.abs(vy)) * 0.12;
          platePos.setXYZ(i, vx + pRadDir.x * curl, vy + pRadDir.y * curl, vz + pRadDir.z * curl);
        }
        const centerPos = pPt.clone().addScaledVector(pRadDir, limbR * 0.94);
        plate.translate(centerPos.x, centerPos.y, centerPos.z);
        setGeometryColor(plate, cTrunkSec.clone().multiplyScalar(0.92));
        plate.computeVertexNormals();
        outGeos.push(ensureStandardAttributes(plate));
      }
    }
  }

  return outGeos;
}

export function generateCustomSculptTreeGeometries(
  config: CustomSculptTreeConfig,
  p: TreeParams,
  lod: PolygonLOD,
  densityFactor: number,
  rand: () => number
): GeneratedSculptTreeGeometries {
  const trunkGeos: THREE.BufferGeometry[] = [];
  const rootGeos: THREE.BufferGeometry[] = [];
  const leafGeos: THREE.BufferGeometry[] = [];
  const flowerGeos: THREE.BufferGeometry[] = [];
  const seedGeos: THREE.BufferGeometry[] = [];
  const fruitGeos: THREE.BufferGeometry[] = [];
  const canopyNodes: CanopyNode[] = [];

  const resolvedMap = resolveDeformedSculptLimbs(config);
  const resolvedLimbs = Array.from(resolvedMap.values());
  if (resolvedLimbs.length === 0) {
    return {
      trunkGeos,
      rootGeos,
      leafGeos,
      flowerGeos,
      seedGeos,
      fruitGeos,
      resolvedLimbs,
      canopyNodes,
    };
  }

  const lodSegMult = lod === 'low' ? 0.6 : lod === 'medium' ? 0.85 : lod === 'high' ? 1.0 : 1.25;
  const radialSegBase = Math.max(5, Math.round((p.radialSegments || 10) * lodSegMult));
  const limbMapById = new Map<string, SculptLimbNode>(config.limbs.map((l) => [l.id, l]));
  const hasChildMap = new Set<string>();
  const hasTipChildMap = new Set<string>();
  config.limbs.forEach((l) => {
    if (l.parentId && l.kind !== 'root') {
      hasChildMap.add(l.parentId);
      if ((l.parentT ?? 0.5) >= 0.82) {
        hasTipChildMap.add(l.parentId);
      }
    }
  });

  // Calculate natural full-tree height across all non-root limbs so converted presets keep heightScale ≈ 1.0 (no 2.4x stretch!)
  let naturalTrunkHeight = 0;
  let naturalTrunkRadius = 0;
  resolvedLimbs.forEach((res) => {
    if (res.kind === 'trunk' && res.radiusStart > naturalTrunkRadius) {
      naturalTrunkRadius = res.radiusStart;
    }
    if (res.kind !== 'root') {
      res.points.forEach((pt) => {
        if (pt.y > naturalTrunkHeight) naturalTrunkHeight = pt.y;
      });
    }
  });
  if (naturalTrunkHeight < 0.5) naturalTrunkHeight = 5.0;
  if (naturalTrunkRadius <= 0) naturalTrunkRadius = 0.35;

  // Live scaling parameters driven by TreeParams p (so sliders directly modify trees created desde cero)
  const effHeight = p.height > 0 ? p.height : naturalTrunkHeight;
  const heightScale = effHeight / naturalTrunkHeight;
  const effRadius = p.radius > 0 ? p.radius : naturalTrunkRadius;
  const radiusScale = effRadius / naturalTrunkRadius;
  const widthScale = radiusScale * (1.0 + (heightScale - 1.0) * 0.15);

  const rootsVisible = (p.showRoots ?? true) && config.rootsEnabled;
  const effRootCount = p.rootCount !== undefined ? p.rootCount : (config.autoRootsCount ?? 5);
  const effRootLenMult = (p.rootLength ?? 1.2) * (config.rootLength ?? 1.0);
  const effRootThickMult = (p.rootThickness ?? 1.0) * (config.rootThickness ?? 1.0);
  const effLeafScale = (p.leafScale ?? 1.0);

  const effTrunkBark: BarkType = config.trunkBarkType || p.barkType || 'fissured';
  const effRootBark: BarkType = config.rootBarkType || p.barkType || 'fissured';

  const woodBucketsMap = new Map<string, SculptWoodBucket>();
  const foliageBucketsMap = new Map<string, SculptFoliageBucket>();

  const pushWoodBucket = (
    meshName: 'Trunk_And_Branches' | 'Sculpt_Roots',
    barkType: BarkType,
    colorHex: string,
    secondaryHex: string,
    roughness: number,
    geo: THREE.BufferGeometry
  ) => {
    if (meshName === 'Sculpt_Roots') rootGeos.push(geo);
    else trunkGeos.push(geo);

    const key = `${meshName}::${barkType}::${colorHex.toLowerCase()}::${secondaryHex.toLowerCase()}`;
    let bucket = woodBucketsMap.get(key);
    if (!bucket) {
      bucket = { key, meshName, barkType, colorHex, secondaryHex, roughness, geos: [] };
      woodBucketsMap.set(key, bucket);
    }
    bucket.geos.push(geo);
  };

  const pushFoliageBucket = (
    meshName: 'Sculpt_Leaves' | 'Sculpt_Flowers' | 'Sculpt_Seeds' | 'Sculpt_Fruits',
    tonalMode: TonalShaderMode,
    colorMain: string,
    colorTip: string,
    translucency: number,
    glossiness: number,
    geo: THREE.BufferGeometry
  ) => {
    if (meshName === 'Sculpt_Leaves') leafGeos.push(geo);
    else if (meshName === 'Sculpt_Flowers') flowerGeos.push(geo);
    else if (meshName === 'Sculpt_Seeds') seedGeos.push(geo);
    else fruitGeos.push(geo);

    const key = `${meshName}::${tonalMode}::${colorMain.toLowerCase()}::${colorTip.toLowerCase()}`;
    let bucket = foliageBucketsMap.get(key);
    if (!bucket) {
      bucket = { key, meshName, tonalMode, colorMain, colorTip, translucency, glossiness, geos: [] };
      foliageBucketsMap.set(key, bucket);
    }
    bucket.geos.push(geo);
  };

  const inferArchetypeFromLimb = (limb: SculptLimbNode | undefined, bk: BarkType): SculptLimbArchetype => {
    if (limb?.limbArchetype) return limb.limbArchetype;
    if (bk === 'palm_ringed_bark' || bk === 'palm_rings') return 'palm';
    if (bk === 'bamboo_culm') return 'bamboo';
    if (bk === 'cactus_ribs') return 'cactus';
    return 'wood';
  };

  const scaledResolvedLimbs: ResolvedSculptLimb[] = [];
  const scaledLimbById = new Map<string, ResolvedSculptLimb>();
  const childSocketsByParent = new Map<string, ChildBranchSocket[]>();
  const uvVOffsetByLimb = new Map<string, number>();
  const rootSpecsByTrunkId = new Map<string, RootButtressSpec[]>();
  const trunkRootStyleByTrunkId = new Map<string, Exclude<SculptRootStyle, 'auto'>>();
  const allAnchors: LimbAnchorPoint[] = [];

  // Pass A: Pre-scale limbs, apply Socket Snapping on daughter branches, collect Parent Bulges & inherited UV vStart
  resolvedLimbs.forEach((res) => {
    const raw = limbMapById.get(res.id);
    if (!raw) return;

    let scaledPoints = res.points.map((pt) =>
      res.kind === 'root'
        ? new THREE.Vector3(pt.x * effRootLenMult, pt.y * effRootLenMult, pt.z * effRootLenMult)
        : new THREE.Vector3(pt.x * widthScale, pt.y * heightScale, pt.z * widthScale)
    );
    const scaledRStart = res.radiusStart * (res.kind === 'root' ? effRootThickMult : radiusScale);
    const scaledREnd = Math.max(
      0.008,
      res.radiusEnd * (res.kind === 'root' ? effRootThickMult : radiusScale)
    );

    if (res.parentId && res.kind !== 'root') {
      const parentLimb = scaledLimbById.get(res.parentId);
      if (parentLimb) {
        const parentT = THREE.MathUtils.clamp(raw.parentT ?? 0.5, 0.04, 0.96);
        const parentRAtT = THREE.MathUtils.lerp(
          parentLimb.radiusStart,
          parentLimb.radiusEnd,
          Math.pow(parentT, 0.85)
        );
        // Socket Snapping: anchor branch core inside parent axis with perpendicular bark exit point
        scaledPoints = buildSmoothBranchSocketPoints(
          parentLimb.curve,
          parentT,
          parentRAtT,
          scaledPoints
        );

        // Register socket on parent limb so parent wood bulges organically around the emerging branch
        const coreOrigin = scaledPoints[0];
        const barkExit = scaledPoints[1] || coreOrigin.clone().add(new THREE.Vector3(1, 0, 0));
        const exitDir = new THREE.Vector3().subVectors(barkExit, coreOrigin);
        if (exitDir.lengthSq() > 1e-6) {
          exitDir.normalize();
          const list = childSocketsByParent.get(res.parentId) || [];
          list.push({ t: parentT, dir: exitDir, radius: scaledRStart });
          childSocketsByParent.set(res.parentId, list);
        }

        // Inherit continuous UV vStart from parent limb (compensating socket embed length so bark aligns right at exit)
        const parentVStart = uvVOffsetByLimb.get(res.parentId) ?? 0;
        const parentLen = Math.max(0.25, parentLimb.curve.getLength());
        const socketLen = scaledPoints.length >= 2 ? scaledPoints[0].distanceTo(scaledPoints[1]) : parentRAtT * 0.92;
        uvVOffsetByLimb.set(res.id, parentVStart + (parentT * parentLen - socketLen * 0.5) * 0.8);
      }
    }

    const scaledCurve = new THREE.CatmullRomCurve3(
      scaledPoints.length >= 2
        ? scaledPoints
        : [scaledPoints[0], scaledPoints[0].clone().add(new THREE.Vector3(0, 0.1, 0))]
    );
    const scaledRes: ResolvedSculptLimb = {
      id: res.id,
      kind: res.kind,
      level: res.level,
      parentId: res.parentId,
      points: scaledPoints,
      curve: scaledCurve,
      radiusStart: scaledRStart,
      radiusEnd: scaledREnd,
    };
    scaledResolvedLimbs.push(scaledRes);
    scaledLimbById.set(res.id, scaledRes);
  });

  // 1. Build sculpted wooden tubes (trunk / branch / twig / drawn roots)
  scaledResolvedLimbs.forEach((scaledRes) => {
    const res = scaledRes;
    const raw = limbMapById.get(res.id);
    if (!raw) return;

    const scaledPoints = scaledRes.points;
    const scaledCurve = scaledRes.curve;
    const scaledRStart = scaledRes.radiusStart;
    const scaledREnd = scaledRes.radiusEnd;

    if (res.kind === 'root') {
      if (!rootsVisible) return;
      const limbRootBark = raw.barkTypeOverride || effRootBark;
      const limbRootSec = raw.secondaryColorOverride || config.trunkSecondaryColor;
      const rootCol = raw.colorOverride || jitterColorHex(config.rootColor, config.rootColorVariation ?? 0.25, rand);
      const segs = Math.max(8, Math.round(12 * lodSegMult));
      const rootGeo = buildRealisticWoodLimbTube(scaledPoints, {
        rStart: scaledRStart * (config.rootThickness || 1.0),
        rEnd: Math.max(0.010, scaledREnd * (config.rootThickness || 1.0)),
        tubularSegs: segs,
        radialSegs: Math.max(5, radialSegBase - 2),
        roughnessAmt: Math.max(config.rootDeformation ?? 0.45, raw.gnarl ?? 0.3),
        colBaseHex: rootCol,
        colSecondaryHex: limbRootSec,
        isTrunk: false,
        hasParentCollar: true,
        isRoot: true,
        rand,
        barkType: limbRootBark,
      });
      pushWoodBucket('Sculpt_Roots', limbRootBark, rootCol, limbRootSec, config.trunkRoughness ?? 0.84, rootGeo);
      return;
    }

    const limbBark: BarkType = raw.barkTypeOverride || effTrunkBark;
    const limbArch: SculptLimbArchetype = inferArchetypeFromLimb(raw, limbBark);
    const limbColorHex = raw.colorOverride || config.trunkColor;
    const limbSecCol = raw.secondaryColorOverride || config.trunkSecondaryColor;
    const baseCol = raw.colorOverride
      ? raw.colorOverride
      : jitterColorHex(config.trunkColor, (config.trunkVariation ?? 0.35) * 0.4, rand);
    const orgTopo = p.organTopology?.enabled ? p.organTopology : undefined;
    const lenMult = !orgTopo
      ? 1.0
      : res.kind === 'trunk'
      ? orgTopo.trunkLengthMult
      : res.kind === 'branch'
      ? orgTopo.branchLengthMult
      : orgTopo.twigLengthMult;
    const radMult = !orgTopo
      ? 1.0
      : res.kind === 'trunk'
      ? orgTopo.trunkRadialMult
      : res.kind === 'branch'
      ? orgTopo.branchRadialMult
      : orgTopo.twigRadialMult;
    const isMegaSculptTrunk = res.kind === 'trunk' && scaledRStart >= 0.55;
    const tubeSegs = Math.max(
      4,
      Math.round(
        (res.kind === 'trunk'
          ? Math.max(isMegaSculptTrunk ? 26 : 12, Math.round((isMegaSculptTrunk ? 28 : 18) * lodSegMult))
          : res.kind === 'branch'
          ? Math.max(8, Math.round(13 * lodSegMult))
          : Math.max(6, Math.round(9 * lodSegMult))) * lenMult
      )
    );
    const rSegs = Math.max(
      5,
      Math.round(
        (res.kind === 'trunk'
          ? Math.max(isMegaSculptTrunk ? (scaledRStart >= 0.9 ? 36 : 26) : 12, radialSegBase)
          : res.kind === 'branch'
          ? Math.max(10, radialSegBase - 1)
          : Math.max(8, radialSegBase - 2)) * radMult
      )
    );

    const isTrunk = res.kind === 'trunk';
    const hasParentCollar = Boolean(res.parentId && !isTrunk);
    const parentScaledLimb = res.parentId ? scaledLimbById.get(res.parentId) : undefined;
    const clampedParentT = THREE.MathUtils.clamp(raw.parentT ?? 0.5, 0.04, 0.96);
    const parentRadiusAtFork = parentScaledLimb
      ? THREE.MathUtils.lerp(
          parentScaledLimb.radiusStart,
          parentScaledLimb.radiusEnd,
          Math.pow(clampedParentT, 0.85)
        )
      : undefined;
    const parentWeld: ParentWeldInfo | undefined =
      hasParentCollar && parentScaledLimb && parentRadiusAtFork !== undefined
        ? {
            center: parentScaledLimb.curve.getPointAt(clampedParentT).clone(),
            axis: parentScaledLimb.curve.getTangentAt(clampedParentT).clone().normalize(),
            radius: parentRadiusAtFork,
          }
        : undefined;

    // Collect manual & automatic wood knots for this limb
    const limbKnots: WoodKnotSpec[] = [];
    if (config.knots?.manualKnots && config.knots.manualKnots.length > 0) {
      for (const mk of config.knots.manualKnots) {
        if (mk.limbId === res.id) {
          limbKnots.push({
            t: mk.t,
            angleRad: mk.angleRad,
            radius: mk.radius * radiusScale,
            depth: mk.depth,
            type: mk.type ?? config.knots.knotType,
            stubLength: (mk.stubLength ?? config.knots.stubLength ?? 0.45) * radiusScale,
          });
        }
      }
    }

    if (config.knots?.enabled && (config.knots.density ?? 0.45) > 0.05) {
      const knotSizeScale = (config.knots.size ?? 0.85) * radiusScale;
      const knotHoleDepth = config.knots.holeDepth ?? 0.65;
      const density = config.knots.density ?? 0.45;

      if (isTrunk) {
        const maxAutoTrunkKnots = Math.max(1, Math.round(3 * density));
        for (let k = 0; k < maxAutoTrunkKnots; k++) {
          const kt = THREE.MathUtils.clamp(
            0.24 + (k / (maxAutoTrunkKnots + 0.4)) * 0.55 + (rand() - 0.5) * 0.08,
            0.15,
            0.85
          );
          const kAngle = (k * 2.39996 + rand() * 0.6) % (Math.PI * 2);
          const kRad = (0.75 + rand() * 0.35) * knotSizeScale;
          const kDepth = (0.55 + rand() * 0.35) * knotHoleDepth;
          const autoType: 'callus_scar' | 'branch_stub' | 'hollow_cavity' =
            kDepth > 0.72 ? 'hollow_cavity' : (k % 2 === 1 ? 'branch_stub' : 'callus_scar');
          limbKnots.push({
            t: kt,
            angleRad: kAngle,
            radius: kRad,
            depth: kDepth,
            type: autoType,
            stubLength: (config.knots.stubLength ?? 0.45) * radiusScale,
          });
        }
      } else if (res.kind === 'branch' && density > 0.25) {
        if (rand() < density * 0.7) {
          const kt = THREE.MathUtils.clamp(0.18 + rand() * 0.5, 0.15, 0.8);
          const kAngle = rand() * Math.PI * 2;
          const kRad = (0.45 + rand() * 0.3) * knotSizeScale;
          const kDepth = (0.4 + rand() * 0.35) * knotHoleDepth;
          limbKnots.push({
            t: kt,
            angleRad: kAngle,
            radius: kRad,
            depth: kDepth,
            type: config.knots.knotType ?? 'callus_scar',
            stubLength: (config.knots.stubLength ?? 0.35) * radiusScale,
          });
        }
      }
    }

    if (res.kind === 'trunk' && rootsVisible && effRootCount > 0) {
      const cfgRootStyle = config.rootStyle || 'auto';
      const resolvedRootStyle: Exclude<SculptRootStyle, 'auto'> | null =
        cfgRootStyle !== 'auto'
          ? cfgRootStyle
          : limbArch === 'palm'
          ? 'palm_fibrous'
          : limbArch === 'bamboo' || limbArch === 'cactus'
          ? null
          : 'buttress_wood';
      if (resolvedRootStyle) {
        trunkRootStyleByTrunkId.set(res.id, resolvedRootStyle);
        if (resolvedRootStyle === 'buttress_wood') {
          rootSpecsByTrunkId.set(
            res.id,
            createSynchronizedRootSpecs(
              Math.max(1, Math.min(12, Math.round(effRootCount))),
              scaledRStart,
              THREE.MathUtils.clamp(effRootLenMult, 0.35, 3.5),
              rand
            )
          );
        }
      }
    }

    const tubeGeo = buildRealisticWoodLimbTube(scaledPoints, {
      rStart: scaledRStart,
      rEnd: scaledREnd,
      tubularSegs: limbArch === 'palm' || limbArch === 'bamboo' ? Math.max(24, tubeSegs) : tubeSegs,
      radialSegs: limbArch === 'cactus' ? Math.max(20, rSegs) : rSegs,
      roughnessAmt: config.trunkRoughness ?? 0.84,
      colBaseHex: baseCol,
      colSecondaryHex: limbSecCol,
      isTrunk,
      hasParentCollar,
      isTipFork: hasParentCollar && clampedParentT >= 0.88,
      maxParentRadius: parentRadiusAtFork,
      parentWeld,
      hasChildrenAtTip: hasTipChildMap.has(res.id),
      emitWeldMask: true,
      rand,
      knots: limbArch === 'palm' || limbArch === 'bamboo' || limbArch === 'cactus' ? [] : limbKnots,
      childSockets: childSocketsByParent.get(res.id),
      uvVOffset: uvVOffsetByLimb.get(res.id) ?? 0,
      barkType: limbBark,
      limbArchetype: limbArch,
      veteranTrunk: limbArch === 'palm' || limbArch === 'bamboo' ? undefined : config.veteranTrunk,
      radiusProfileCurve:
        isTrunk && p.speedTreeCurves?.enabled ? p.speedTreeCurves.trunkRadiusProfile : undefined,
      basalFlareBoost:
        isTrunk && p.speedTreeCurves?.enabled ? (p.speedTreeCurves.basalFlareBoost ?? 0) : 0,
      curvatureOptimization: orgTopo?.curvatureOptimization ?? 0,
      surfaceSculptStamps: config.surfaceSculptStamps?.filter((s) => s.limbId === res.id),
      detailZones: config.detailZones?.filter((z) => z.limbId === res.id),
      preserveSculptInLod: config.preserveSculptInLod ?? true,
      rootButtressSpecs: isTrunk ? rootSpecsByTrunkId.get(res.id) : undefined,
      baseContour: isTrunk ? raw.baseContour : undefined,
    });
    pushWoodBucket('Trunk_And_Branches', limbBark, limbColorHex, limbSecCol, config.trunkRoughness ?? 0.84, tubeGeo);

    // Build true 3D high-relief botanical wood knots & veteran structures
    const extraWoodMeshes =
      limbArch === 'palm' || limbArch === 'bamboo' || limbArch === 'cactus'
        ? []
        : buildSculptedWoodKnotAndVeterancyMeshes(
            scaledRes,
            raw,
            limbKnots,
            config,
            lod,
            rand,
            isTrunk
              ? {
                  radiusProfileCurve: p.speedTreeCurves?.enabled ? p.speedTreeCurves.trunkRadiusProfile : undefined,
                  basalFlareBoost: p.speedTreeCurves?.enabled ? (p.speedTreeCurves.basalFlareBoost ?? 0) : 0,
                  hasSyncButtresses: Boolean(rootSpecsByTrunkId.get(res.id)?.length),
                }
              : undefined
          );
    extraWoodMeshes.forEach((em) =>
      pushWoodBucket('Trunk_And_Branches', limbBark, limbColorHex, limbSecCol, config.trunkRoughness ?? 0.84, em)
    );

    // Automatic crown twigs fan: Every terminal branch without children splits into fine leafy twigs
    const isTerminalLimb = !hasChildMap.has(res.id) && res.kind !== 'trunk';
    const subTwigDensity = THREE.MathUtils.clamp(config.autoSubTwigsDensity ?? 0.65, 0, 1);
    const allowAutoSubTwigs =
      limbArch !== 'palm' &&
      limbArch !== 'cactus' &&
      ((subTwigDensity > 0.05 && res.kind === 'branch') || isTerminalLimb);

    if (allowAutoSubTwigs) {
      const subCount = isTerminalLimb ? 3 : Math.max(2, Math.round(4 * subTwigDensity));
      const windRad = ((config.windDirectionDeg ?? 30) * Math.PI) / 180;
      const windBend = THREE.MathUtils.clamp(config.windStaticBend ?? 0, -1.0, 1.5);
      for (let st = 0; st < subCount; st++) {
        const ptT = THREE.MathUtils.lerp(
          isTerminalLimb ? 0.72 : 0.45,
          0.96,
          subCount > 1 ? st / (subCount - 1) : 0.8
        );
        const origin = scaledCurve.getPointAt(ptT);
        const tangent = scaledCurve.getTangentAt(ptT).normalize();
        const yaw = st * 2.39996 + rand() * 0.4;
        const sideDir = new THREE.Vector3(
          Math.cos(yaw) * 0.78 + tangent.x * 0.42,
          0.38 - (config.gravityStrength || 0) * 0.25 + (rand() - 0.5) * 0.15,
          Math.sin(yaw) * 0.78 + tangent.z * 0.42
        ).normalize();
        const len = Math.max(0.35, scaledCurve.getLength() * (isTerminalLimb ? 0.38 : 0.32));
        const mid = origin.clone().addScaledVector(sideDir, len * 0.52);
        mid.y -= (config.gravityStrength || 0) * len * 0.12;
        mid.x += Math.cos(windRad) * windBend * len * 0.15;
        mid.z += Math.sin(windRad) * windBend * len * 0.15;

        const tip = origin.clone().addScaledVector(sideDir, len);
        tip.y -= (config.gravityStrength || 0) * len * 0.28;
        tip.x += Math.cos(windRad) * windBend * len * 0.35;
        tip.z += Math.sin(windRad) * windBend * len * 0.35;

        const rSub0 = Math.max(0.012, THREE.MathUtils.lerp(scaledRStart, scaledREnd, ptT) * 0.48);
        const rSub1 = Math.max(0.008, rSub0 * 0.38);

        const subGeo = buildRealisticWoodLimbTube([origin, mid, tip], {
          rStart: rSub0,
          rEnd: rSub1,
          tubularSegs: 6,
          radialSegs: Math.max(4, radialSegBase - 3),
          roughnessAmt: (config.trunkRoughness ?? 0.84) * 0.5,
          colBaseHex: baseCol,
          colSecondaryHex: limbSecCol,
          isTrunk: false,
          hasParentCollar: true,
          rand,
          barkType: limbBark,
        });
        pushWoodBucket('Trunk_And_Branches', limbBark, limbColorHex, limbSecCol, config.trunkRoughness ?? 0.84, subGeo);

        const syntheticTwigNode: SculptLimbNode = {
          ...raw,
          id: `${res.id}_autotwig_${st}`,
          level: Math.max(2, (raw.level ?? 0) + 1),
          kind: 'twig',
        };
        const subDir = tip.clone().sub(mid).normalize();
        allAnchors.push({
          pos: tip,
          tangent: subDir,
          normal: new THREE.Vector3(0, 1, 0),
          level: syntheticTwigNode.level,
          isTip: true,
          limb: syntheticTwigNode,
          radius: rSub1,
          t: 1.0,
        });
        allAnchors.push({
          pos: mid,
          tangent: subDir,
          normal: new THREE.Vector3(0, 1, 0),
          level: syntheticTwigNode.level,
          isTip: false,
          limb: syntheticTwigNode,
          radius: rSub0,
          t: 0.5,
        });
        canopyNodes.push({
          position: tip.clone(),
          radius: Math.max(0.35, len * 0.75 * (config.leaves.scale || 1) * effLeafScale),
          direction: subDir.clone(),
        });
      }
    }

    // Palm trunks get fibrous crown heart collar + 16 arched 3D crown fronds radiating from apex
    const lenM = Math.max(0.3, scaledCurve.getLength());
    if (res.kind === 'trunk' && limbArch === 'palm' && !hasChildMap.has(res.id)) {
      const palmApexPos = scaledCurve.getPointAt(1.0);
      const palmApexTan = scaledCurve.getTangentAt(1.0).normalize();

      const heartGeo = buildSculptPalmCrownHeart(palmApexPos, palmApexTan, scaledREnd, rand);
      pushWoodBucket('Trunk_And_Branches', limbBark, limbColorHex, limbSecCol, config.trunkRoughness ?? 0.84, heartGeo);

      const palmLeafShape: SculptLeafShape =
        raw.leafShapeOverride ||
        (config.leaves.shape.startsWith('palm_') ? config.leaves.shape : 'palm_pinnate_coconut');
      const isTravelers = palmLeafShape === 'palm_travelers_ravenala';
      const frondFanCount = isTravelers ? 10 : 16;

      for (let pf = 0; pf < frondFanCount; pf++) {
        const tierFrac = pf / frondFanCount; // 0 = upper young crown -> 1 = lower mature outer fronds
        const yaw = isTravelers
          ? (pf % 2 === 0 ? 0 : Math.PI) + (rand() - 0.5) * 0.06
          : pf * 2.39996323 + (rand() - 0.5) * 0.18;
        const elev = isTravelers
          ? 0.25 + (Math.floor(pf / 2) / Math.max(1, Math.ceil(frondFanCount / 2))) * 1.1
          : tierFrac < 0.35
          ? 0.62 + (rand() - 0.5) * 0.14
          : tierFrac < 0.75
          ? 0.16 + (rand() - 0.5) * 0.14
          : -0.18 + (rand() - 0.5) * 0.10;
        const horiz = Math.cos(elev);
        const frondDir = new THREE.Vector3(
          Math.cos(yaw) * horiz,
          Math.sin(elev),
          Math.sin(yaw) * horiz
        ).normalize();
        const anchorLift = scaledREnd * (0.45 + (1 - tierFrac) * 0.85);
        const syntheticPalmFrond: SculptLimbNode = {
          ...raw,
          id: `${res.id}_palm_crown_${pf}`,
          level: 2,
          kind: 'twig',
          leafShapeOverride: palmLeafShape,
        };
        allAnchors.push({
          pos: palmApexPos
            .clone()
            .addScaledVector(palmApexTan, anchorLift)
            .add(new THREE.Vector3(Math.cos(yaw) * scaledREnd * 0.22, 0, Math.sin(yaw) * scaledREnd * 0.22)),
          tangent: frondDir,
          normal: new THREE.Vector3(0, 1, 0),
          level: 2,
          isTip: true,
          limb: syntheticPalmFrond,
          t: 1.0,
          radius: Math.max(0.08, scaledREnd * 0.85),
        });
      }
      canopyNodes.push({
        position: palmApexPos.clone(),
        radius: Math.max(1.2, lenM * 0.38 * (config.leaves.scale || 1) * effLeafScale),
        direction: palmApexTan,
      });
    } else {
      // Collect ornament/foliage attachment points along the drawn limb
      const stepSamples = Math.max(3, Math.min(12, Math.round(lenM * (res.kind === 'trunk' ? 2.2 : 4.2))));
      const upVec = new THREE.Vector3(0, 1, 0);
      for (let s = 1; s <= stepSamples; s++) {
        const t = s / stepSamples;
        const pos = scaledCurve.getPointAt(t);
        const tan = scaledCurve.getTangentAt(t).normalize();
        const nrm = new THREE.Vector3().crossVectors(tan, upVec);
        if (nrm.lengthSq() < 1e-4) nrm.set(1, 0, 0);
        else nrm.normalize();
        const isTip = s === stepSamples;
        allAnchors.push({
          pos,
          tangent: tan,
          normal: nrm,
          level: res.level,
          isTip,
          limb: raw,
          t,
          radius: THREE.MathUtils.lerp(scaledRStart, scaledREnd, t),
        });
        if (isTip) {
          canopyNodes.push({
            position: pos.clone(),
            radius: Math.max(0.32, lenM * 0.28 * (config.leaves.scale || 1) * effLeafScale),
            direction: tan.clone(),
          });
        }
      }
    }
  });

  // 2. SpeedTree Synchronized Buttress, Fibrous Palm Root-Bole, or Aerial Stilt Arch Roots
  if (rootsVisible && effRootCount > 0) {
    const trunks = scaledResolvedLimbs.filter((l) => l.kind === 'trunk');
    const thickScale = THREE.MathUtils.clamp(effRootThickMult, 0.35, 2.5);
    const rootDef = THREE.MathUtils.clamp(config.rootDeformation ?? 0.45, 0.05, 1.0);
    // Roots need enough radial rings to resolve the 5 longitudinal cords (not a 6-sided prism).
    const rootRadialSegs = Math.min(16, Math.max(12, radialSegBase + 4));
    const rootTubularSegs = Math.min(18, Math.max(12, Math.round(12 * lodSegMult)));

    trunks.forEach((tr) => {
      const style = trunkRootStyleByTrunkId.get(tr.id);
      if (!style) return;
      const rawTr = limbMapById.get(tr.id);
      const trRootBark: BarkType = rawTr?.barkTypeOverride || effRootBark;
      const trRootColBase: string = rawTr?.colorOverride || config.rootColor;
      const trSecCol: string = rawTr?.secondaryColorOverride || config.trunkSecondaryColor;
      const basePt = tr.curve.getPointAt(0);

      if (style === 'palm_fibrous') {
        const palmRootGeo = buildSculptPalmFibrousRootBole(basePt, tr.radiusStart, rand, {
          countMult: Math.max(0.45, effRootCount / 5) * lodSegMult,
          lenMult: THREE.MathUtils.clamp(effRootLenMult, 0.4, 2.5),
          thickMult: thickScale,
          baseHex: trRootColBase,
          tipHex: trSecCol,
        });
        pushWoodBucket('Sculpt_Roots', 'fibrous_redwood', trRootColBase, trSecCol, 0.88, palmRootGeo);
        return;
      }

      if (style === 'stilt_arch') {
        const stiltRoots = buildSculptStiltArchRoots(tr.curve, tr.radiusStart, rand, {
          count: effRootCount,
          lenMult: effRootLenMult,
          thickMult: thickScale,
          colBaseHex: trRootColBase,
          colSecondaryHex: trSecCol,
          barkType: trRootBark,
        });
        stiltRoots.forEach((sg) =>
          pushWoodBucket('Sculpt_Roots', trRootBark, trRootColBase, trSecCol, config.trunkRoughness ?? 0.84, sg)
        );
        return;
      }

      const specs = rootSpecsByTrunkId.get(tr.id);
      if (!specs || specs.length === 0) return;
      const weldedRoots = buildWeldedRootExtensions(
        basePt,
        tr.radiusStart,
        specs,
        (pts, tubeOpts) => {
          const rCol = jitterColorHex(trRootColBase, config.rootColorVariation ?? 0.28, rand);
          return buildRealisticWoodLimbTube(pts, {
            ...tubeOpts,
            colBaseHex: rCol,
            colSecondaryHex: trSecCol,
            barkType: trRootBark,
          });
        },
        rand,
        thickScale,
        0,
        rootTubularSegs,
        rootRadialSegs,
        {
          colBaseHex: trRootColBase,
          colSecondaryHex: trSecCol,
          roughnessAmt: rootDef,
          barkType: trRootBark,
        }
      );
      weldedRoots.forEach((rg) =>
        pushWoodBucket('Sculpt_Roots', trRootBark, trRootColBase, trSecCol, config.trunkRoughness ?? 0.84, rg)
      );
    });
  }

  // Helper to filter anchors by layer level, branch toggle, and soft cap for smooth 60fps performance
  const selectAnchorsForLayer = (
    layerKey: 'allowLeaves' | 'allowFlowers' | 'allowSeeds' | 'allowFruits',
    minLevel: number,
    onlyTips: boolean,
    density: number,
    maxInstances: number,
    outerOnly = false
  ): LimbAnchorPoint[] => {
    const isOrnament =
      layerKey === 'allowFlowers' || layerKey === 'allowSeeds' || layerKey === 'allowFruits';

    // 1. Candidate anchor extraction
    let candidates = allAnchors.filter((a) => {
      if (a.limb[layerKey] === false) return false;
      if (onlyTips && !a.isTip) return false;

      if (isOrnament) {
        // Exclude root limbs completely from flowers, fruits, and seeds
        if (a.limb.kind === 'root') return false;
        // Never allow flowers, fruits, or seeds directly on the trunk (level 0)
        if (a.limb.kind === 'trunk' || a.level === 0) return false;
        // On level 1 primary branches, never spawn inside the trunk crotch (t < 0.35)
        if (a.limb.kind === 'branch' && (a.t ?? 0) < 0.35 && !a.isTip) return false;
        return true;
      }

      return a.level >= minLevel;
    });

    if (layerKey === 'allowLeaves') {
      const hasTwigsOrTips = allAnchors.some(
        (a) => a.limb.kind === 'twig' || a.level >= 2 || a.isTip
      );
      if (hasTwigsOrTips) {
        // Direct 90% of foliage to the outer twigs and apical tips, keeping thick bare trunks clear
        const outerLeaves = allAnchors.filter(
          (a) =>
            a.limb.allowLeaves !== false &&
            (a.limb.kind === 'twig' ||
              a.level >= 2 ||
              (a.isTip && a.limb.kind !== 'trunk') ||
              (a.t ?? 0) >= 0.62)
        );
        if (outerLeaves.length > 0) candidates = outerLeaves;
      }
    }

    if (candidates.length === 0) {
      candidates = allAnchors.filter(
        (a) =>
          a.limb[layerKey] !== false &&
          a.limb.kind !== 'root' &&
          (isOrnament ? a.limb.kind !== 'trunk' && a.level > 0 : true)
      );
    }
    if (candidates.length === 0) {
      // Fallback: outer half of non-root limbs
      candidates = allAnchors.filter(
        (a) => a.limb.kind !== 'root' && ((a.t ?? 0) >= 0.4 || a.isTip)
      );
    }
    if (candidates.length === 0) return [];

    // Outer reach: prefer outer half of limbs and fine twigs
    if (outerOnly) {
      const outer = candidates.filter(
        (a) => (a.t ?? 1) >= 0.4 || a.isTip || a.limb.kind === 'twig'
      );
      if (outer.length > 0) candidates = outer;
    }

    // 2. Uniform round-robin distribution across ALL qualifying branches
    // Group candidate anchors per owning branch so every branch receives its fair share
    const groups = new Map<string, LimbAnchorPoint[]>();
    for (const a of candidates) {
      const branchKey = a.limb.id.replace(/_autotwig_\d+$/, '');
      const arr = groups.get(branchKey) || [];
      arr.push(a);
      groups.set(branchKey, arr);
    }

    const groupList = Array.from(groups.values());
    // Shuffle anchors within each limb group
    for (const g of groupList) {
      for (let i = g.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [g[i], g[j]] = [g[j], g[i]];
      }
    }
    // Shuffle the limb groups themselves
    for (let i = groupList.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [groupList[i], groupList[j]] = [groupList[j], groupList[i]];
    }

    const effDensity = THREE.MathUtils.clamp(density * densityFactor, 0.05, 2.5);

    if (isOrnament) {
      // Ensure EVERY branch in the canopy receives balanced ornaments!
      const perBranch = Math.max(1, Math.round(effDensity * 4.2));
      const out: LimbAnchorPoint[] = [];
      for (let pass = 0; pass < perBranch; pass++) {
        for (const g of groupList) {
          if (out.length >= maxInstances) break;
          out.push(g[pass % g.length]);
        }
        if (out.length >= maxInstances) break;
      }
      return out;
    }

    // Interleave across limbs in round-robin sequence: [limb0, limb1, limb2, limb0, limb1...]
    const interleaved: LimbAnchorPoint[] = [];
    const maxLen = groupList.reduce((m, g) => Math.max(m, g.length), 0);
    for (let k = 0; k < maxLen; k++) {
      for (const g of groupList) {
        if (k < g.length) interleaved.push(g[k]);
      }
    }

    const want = Math.max(
      1,
      Math.min(
        maxInstances,
        Math.round(candidates.length * THREE.MathUtils.clamp(effDensity * 0.72, 0.05, 2.0))
      )
    );

    const out: LimbAnchorPoint[] = [];
    for (let i = 0; i < want; i++) {
      out.push(interleaved[i % interleaved.length]);
    }
    return out;
  };

  // Places an ornament on the bark SURFACE at an angle around the limb (not on its axis),
  // with a small slide along the limb so repeated picks never overlap.
  const surfaceAnchorPos = (
    a: LimbAnchorPoint,
    idx: number,
    reach: number
  ): { pos: THREE.Vector3; out: THREE.Vector3; lateral: THREE.Vector3 } => {
    const tan = a.tangent.clone().normalize();
    const ref = Math.abs(tan.y) > 0.92 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const n1 = new THREE.Vector3().crossVectors(tan, ref).normalize();
    const n2 = new THREE.Vector3().crossVectors(tan, n1).normalize();
    const phi = idx * 2.39996 + (rand() - 0.5) * 1.5;
    const out = n1.multiplyScalar(Math.cos(phi)).addScaledVector(n2, Math.sin(phi)).normalize();
    const lateral = new THREE.Vector3().crossVectors(tan, out).normalize();
    const r = Math.max(0.022, (a.radius ?? 0.04)) * reach;
    const slide = (rand() - 0.5) * 0.16;
    const pos = a.pos.clone().addScaledVector(out, r).addScaledVector(tan, slide);
    return { pos, out, lateral };
  };

  const upAxis = new THREE.Vector3(0, 1, 0);
  const plusZ = new THREE.Vector3(0, 0, 1);
  const downAxis = new THREE.Vector3(0, -1, 0);

  // 3. Independent LEAVES layer (supports per-limb independent foliage shaders & shapes!)
  if (config.leaves.enabled) {
    const lCfg = config.leaves;
    const anchors = selectAnchorsForLayer(
      'allowLeaves',
      lCfg.minBranchLevel ?? 1,
      Boolean(lCfg.onlyOnTips),
      lCfg.density ?? 0.85,
      lod === 'low' ? 380 : lod === 'medium' ? 680 : lod === 'high' ? 1050 : 1500
    );

    const effScale = THREE.MathUtils.clamp((lCfg.scale ?? 0.85) * effLeafScale, 0.15, 4.5) * 0.56;
    const droopW = THREE.MathUtils.clamp((lCfg.gravityDroop ?? 0.12) + (config.gravityStrength || 0) * 0.28, -0.5, 1.2);
    const leafTmplCache = new Map<string, THREE.BufferGeometry[]>();

    anchors.forEach((a, idx) => {
      const lTonal: TonalShaderMode = a.limb.leafTonalModeOverride || lCfg.tonalMode || 'natural_botanical';
      const lShape = a.limb.leafShapeOverride || lCfg.shape;
      const lMain = a.limb.leafColorMainOverride || lCfg.colorMain;
      const lTip = a.limb.leafColorTipOverride || lCfg.colorTip;
      const tmplKey = `${lShape}::${lMain}::${lTip}`;

      let templates = leafTmplCache.get(tmplKey);
      if (!templates) {
        templates = [];
        for (let v = 0; v < 3; v++) {
          if (p.customLeaf && !a.limb.leafShapeOverride) {
            templates.push(buildCustomLeafGeometry(p.customLeaf, 0.72, lod, rand));
          } else {
            const cM = jitterColorHex(lMain, lCfg.variation ?? 0.25, rand);
            const cT = jitterColorHex(lTip, lCfg.variation ?? 0.25, rand);
            templates.push(buildSculptLeafGeometryByShape(lShape, cM, cT, lod, rand));
          }
        }
        leafTmplCache.set(tmplKey, templates);
      }

      const clone = templates[idx % templates.length].clone();
      const isPalmAnchor = a.limb.id.includes('_palm_crown_');
      const ang = idx * 2.399963 + (rand() - 0.5) * 0.45;
      const dir = isPalmAnchor
        ? a.tangent.clone().normalize()
        : new THREE.Vector3(
            Math.cos(ang) * 0.72 + a.tangent.x * 0.35,
            0.35 - droopW * 0.65 + (rand() - 0.5) * 0.25,
            Math.sin(ang) * 0.72 + a.tangent.z * 0.35
          ).normalize();
      const palmRadiusMult = isPalmAnchor ? THREE.MathUtils.clamp((a.radius || 0.14) / 0.14, 0.85, 2.2) : 1.0;
      const sc =
        effScale *
        (isPalmAnchor ? 2.65 * palmRadiusMult : 1.0) *
        (1.0 + (rand() - 0.5) * (lCfg.variation ?? 0.25) * (isPalmAnchor ? 0.2 : 0.55));
      let mat: THREE.Matrix4;
      if (isPalmAnchor) {
        // Explicit world-skyward orthonormal basis so 360-deg fronds arch & droop uniformly under gravity
        const fwd = dir.clone().normalize();
        const right = new THREE.Vector3().crossVectors(upAxis, fwd);
        if (right.lengthSq() < 1e-4) right.set(1, 0, 0);
        else right.normalize();
        const up = new THREE.Vector3().crossVectors(fwd, right).normalize();
        mat = new THREE.Matrix4().makeBasis(right, up, fwd);
      } else {
        const q = new THREE.Quaternion().setFromUnitVectors(plusZ, dir);
        mat = new THREE.Matrix4().makeRotationFromQuaternion(q);
        mat.multiply(new THREE.Matrix4().makeRotationZ((rand() - 0.5) * 0.5));
      }
      mat.scale(new THREE.Vector3(sc, sc, sc));
      const { pos: lPos } = isPalmAnchor ? { pos: a.pos.clone() } : surfaceAnchorPos(a, idx, 1.08);
      mat.setPosition(lPos.x, lPos.y, lPos.z);
      clone.applyMatrix4(mat);
      pushFoliageBucket(
        'Sculpt_Leaves',
        lTonal,
        lMain,
        lTip,
        lCfg.translucency,
        lCfg.glossiness,
        clone
      );
    });
    leafTmplCache.forEach((arr) => arr.forEach((t) => t.dispose()));
  }

  // 4. Independent FLOWERS layer
  if (config.flowers.enabled) {
    const fCfg = config.flowers;
    const tmplCount = 3;
    const flowerTemplates: THREE.BufferGeometry[] = [];
    for (let v = 0; v < tmplCount; v++) {
      const cP = jitterColorHex(fCfg.colorPetal, fCfg.variation ?? 0.25, rand);
      const cC = jitterColorHex(fCfg.colorCenter, fCfg.variation ?? 0.2, rand);
      flowerTemplates.push(
        buildSculptedVineFlower(fCfg.type, cP, cC, config.leaves.colorMain || '#2e7d32', lod, rand)
      );
    }

    const anchors = selectAnchorsForLayer(
      'allowFlowers',
      fCfg.minBranchLevel ?? 1,
      false,
      fCfg.density ?? 0.45,
      lod === 'low' ? 36 : 72,
      true
    );

    const effScale = THREE.MathUtils.clamp((fCfg.scale ?? 0.72) * effLeafScale, 0.15, 4.5) * 0.68;
    const isRaceme = fCfg.type === 'wisteria_raceme' || fCfg.type === 'orchid_cascade';
    const droopW = THREE.MathUtils.clamp((fCfg.gravityDroop ?? 0.1) + (config.gravityStrength || 0) * 0.25, -0.4, 1.2);

    anchors.forEach((a, idx) => {
      const clone = flowerTemplates[idx % flowerTemplates.length].clone();
      const sc = effScale * (1.0 + (rand() - 0.5) * (fCfg.variation ?? 0.2) * 0.45);
      const mat = new THREE.Matrix4();

      // Ensure flowers sit strictly outside the wooden branch with an authentic pedicel stem
      const barkRad = Math.max(0.024, (a.radius ?? 0.04) * 1.45);
      const flowerClearance = Math.max(0.065, sc * 0.26);
      const { pos: attachPt, out: fOut, lateral: fLat } = surfaceAnchorPos(a, idx, 1.0);

      if (isRaceme) {
        const hangPt = attachPt.clone().addScaledVector(fOut, barkRad + 0.04);
        hangPt.y -= 0.02;
        mat.makeRotationY(idx * 2.39996 + rand() * 0.4);
        mat.scale(new THREE.Vector3(sc, sc, sc));
        mat.setPosition(hangPt.x, hangPt.y, hangPt.z);
      } else {
        // Point flower outward from branch surface normal, tilting gently upward toward the light
        const aim = fOut
          .clone()
          .multiplyScalar(0.72)
          .add(new THREE.Vector3(0, 0.65 - droopW * 0.42, 0))
          .normalize();

        const fPos = attachPt.clone().addScaledVector(fOut, barkRad + flowerClearance);
        fPos.addScaledVector(fLat, (rand() - 0.5) * barkRad * 0.4);

        // Slender green botanical pedicel stem connecting the branch bark to the flower
        const pedicelLen = barkRad * 0.4 + flowerClearance;
        const pedGeo = new THREE.CylinderGeometry(0.005 * sc, 0.008 * sc, pedicelLen, 4, 1);
        pedGeo.translate(0, pedicelLen * 0.5, 0);
        const qPed = new THREE.Quaternion().setFromUnitVectors(upAxis, aim);
        const mPed = new THREE.Matrix4().makeRotationFromQuaternion(qPed);
        mPed.setPosition(attachPt.x, attachPt.y, attachPt.z);
        pedGeo.applyMatrix4(mPed);
        const pedStd = ensureStandardAttributes(pedGeo);
        colorizeGeometryGradient(pedStd, '#2e6f21', '#4d7c0f', rand, 0.03);
        trunkGeos.push(pedStd);

        mat.makeRotationFromQuaternion(qPed);
        mat.scale(new THREE.Vector3(sc, sc, sc));
        mat.setPosition(fPos.x, fPos.y, fPos.z);
      }
      clone.applyMatrix4(mat);
      flowerGeos.push(clone);
    });
    flowerTemplates.forEach((t) => t.dispose());
  }

  // 5. Independent SEEDS layer
  if (config.seeds.enabled) {
    const sCfg = config.seeds;
    const tmplCount = 3;
    const seedTemplates: THREE.BufferGeometry[] = [];
    for (let v = 0; v < tmplCount; v++) {
      const cM = jitterColorHex(sCfg.colorMain, sCfg.variation ?? 0.25, rand);
      const cA = jitterColorHex(sCfg.colorAccent, sCfg.variation ?? 0.25, rand);
      seedTemplates.push(buildSculptedSeedPrimitive(sCfg.type, cM, cA, lod, rand));
    }

    const anchors = selectAnchorsForLayer(
      'allowSeeds',
      sCfg.minBranchLevel ?? 1,
      false,
      sCfg.density ?? 0.42,
      lod === 'low' ? 32 : 64,
      true
    );

    const effScale = THREE.MathUtils.clamp((sCfg.scale ?? 0.75) * effLeafScale, 0.15, 4.5) * 0.85;
    const droopW = THREE.MathUtils.clamp(sCfg.gravityDroop ?? 0.48, 0, 1);

    anchors.forEach((a, idx) => {
      const clone = seedTemplates[idx % seedTemplates.length].clone();
      const sc = effScale * (1.0 + (rand() - 0.5) * (sCfg.variation ?? 0.25) * 0.4);
      const barkRad = Math.max(0.024, (a.radius ?? 0.04) * 1.35);
      const { pos: attachPt, out: sOut, lateral: sLat } = surfaceAnchorPos(a, idx, 1.0);

      const aimDown = new THREE.Vector3(
        sOut.x * (1 - droopW) * 0.5 + (rand() - 0.5) * 0.18,
        -0.88,
        sOut.z * (1 - droopW) * 0.5 + (rand() - 0.5) * 0.18
      ).normalize();

      const seedClearance = Math.max(0.04, sc * 0.14);
      const sPos = attachPt.clone().addScaledVector(sOut, barkRad + seedClearance);
      sPos.addScaledVector(sLat, (rand() - 0.5) * barkRad * 0.5);

      const q = new THREE.Quaternion().setFromUnitVectors(downAxis, aimDown);
      const mat = new THREE.Matrix4().makeRotationFromQuaternion(q);
      mat.multiply(new THREE.Matrix4().makeRotationY(idx * 2.39996));
      mat.scale(new THREE.Vector3(sc, sc, sc));
      mat.setPosition(sPos.x, sPos.y, sPos.z);
      clone.applyMatrix4(mat);
      seedGeos.push(clone);
    });
    seedTemplates.forEach((t) => t.dispose());
  }

  // 6. Independent FRUITS layer
  if (config.fruits.enabled) {
    const frCfg = config.fruits;
    const tmplCount = 3;
    const fruitTemplates: THREE.BufferGeometry[] = [];
    for (let v = 0; v < tmplCount; v++) {
      const cM = jitterColorHex(frCfg.colorMain, frCfg.variation ?? 0.24, rand);
      const cH = jitterColorHex(frCfg.colorHighlight, frCfg.variation ?? 0.2, rand);
      fruitTemplates.push(buildSculptedFruitPrimitive(frCfg.type, cM, cH, lod, rand));
    }

    const anchors = selectAnchorsForLayer(
      'allowFruits',
      frCfg.minBranchLevel ?? 1,
      false,
      frCfg.density ?? 0.4,
      lod === 'low' ? 24 : 54,
      true
    );

    const effScale = THREE.MathUtils.clamp((frCfg.scale ?? 0.75) * effLeafScale, 0.15, 4.5) * 0.92;
    const hangGrav = THREE.MathUtils.clamp(frCfg.gravityDroop ?? 0.82, 0.1, 1.0);

    anchors.forEach((a, idx) => {
      const clone = fruitTemplates[idx % fruitTemplates.length].clone();
      const sc = effScale * (1.0 + (rand() - 0.5) * (frCfg.variation ?? 0.24) * 0.4);

      const barkRad = Math.max(0.024, (a.radius ?? 0.04) * 1.35);
      const { pos: attachPt, out: frOut, lateral: frLat } = surfaceAnchorPos(a, idx, 1.0);

      // Realistic peduncle drop with organic variation in hanging length
      const peduncleLen = Math.max(0.055, sc * (0.16 + rand() * 0.16));
      const hangSwing = (rand() - 0.5) * 0.22;
      const aimDown = new THREE.Vector3(
        frOut.x * (1.0 - hangGrav) * 0.45 + hangSwing,
        -1.0,
        frOut.z * (1.0 - hangGrav) * 0.45 + hangSwing
      ).normalize();

      const frPos = attachPt.clone().addScaledVector(frOut, barkRad * 0.35 + peduncleLen * 0.35);
      frPos.y -= peduncleLen;
      frPos.addScaledVector(frLat, (rand() - 0.5) * barkRad * 0.6);

      // Realistic slender botanical peduncle stem connecting the bark to the fruit!
      const peduncleGeo = new THREE.CylinderGeometry(0.005 * sc, 0.007 * sc, peduncleLen, 4, 1);
      peduncleGeo.translate(0, -peduncleLen * 0.5, 0);
      const qPed = new THREE.Quaternion().setFromUnitVectors(downAxis, aimDown);
      const mPed = new THREE.Matrix4().makeRotationFromQuaternion(qPed);
      mPed.setPosition(attachPt.x, attachPt.y, attachPt.z);
      peduncleGeo.applyMatrix4(mPed);
      const pStd = ensureStandardAttributes(peduncleGeo);
      colorizeGeometryGradient(pStd, '#3f6212', '#65a30d', rand, 0.03);
      trunkGeos.push(pStd);

      const q = new THREE.Quaternion().setFromUnitVectors(downAxis, aimDown);
      const mat = new THREE.Matrix4().makeRotationFromQuaternion(q);
      mat.scale(new THREE.Vector3(sc, sc, sc));
      mat.setPosition(frPos.x, frPos.y, frPos.z);
      clone.applyMatrix4(mat);
      fruitGeos.push(clone);
    });
    fruitTemplates.forEach((t) => t.dispose());
  }

  // Populate remaining flower/seed/fruit buckets when enabled
  if (flowerGeos.length > 0) {
    flowerGeos.forEach((fg) =>
      pushFoliageBucket(
        'Sculpt_Flowers',
        config.flowers.tonalMode,
        config.flowers.colorPetal,
        config.flowers.colorCenter,
        config.flowers.translucency,
        config.flowers.glossiness,
        fg
      )
    );
  }
  if (seedGeos.length > 0) {
    seedGeos.forEach((sg) =>
      pushFoliageBucket(
        'Sculpt_Seeds',
        config.seeds.tonalMode,
        config.seeds.colorMain,
        config.seeds.colorAccent,
        0.04,
        config.seeds.glossiness,
        sg
      )
    );
  }
  if (fruitGeos.length > 0) {
    fruitGeos.forEach((fg) =>
      pushFoliageBucket(
        'Sculpt_Fruits',
        config.fruits.tonalMode,
        config.fruits.colorMain,
        config.fruits.colorHighlight,
        config.fruits.translucency,
        config.fruits.glossiness,
        fg
      )
    );
  }

  return {
    trunkGeos,
    rootGeos,
    leafGeos,
    flowerGeos,
    seedGeos,
    fruitGeos,
    woodBuckets: Array.from(woodBucketsMap.values()),
    foliageBuckets: Array.from(foliageBucketsMap.values()),
    resolvedLimbs: scaledResolvedLimbs,
    canopyNodes,
  };
}

function mapPresetFoliageToSculptLayers(
  p: TreeParams,
  base: CustomSculptTreeConfig
): void {
  const tonal: TonalShaderMode = p.tonalMode || 'natural_botanical';
  base.leaves.colorMain = p.colorLeafMain || '#2e7d32';
  base.leaves.colorTip = p.colorLeafTip || '#84cc16';
  base.leaves.tonalMode = tonal;
  base.leaves.translucency = p.translucency ?? 0.14;
  base.leaves.glossiness = p.wetnessGloss ?? 0.26;
  base.leaves.scale = THREE.MathUtils.clamp((p.leafScale || 1.0) * 0.85, 0.4, 2.2);

  base.flowers.colorPetal = p.colorFlower || p.colorLeafTip || '#f472b6';
  base.flowers.colorCenter = p.colorAccent || '#fde047';
  base.flowers.tonalMode = tonal;

  base.fruits.colorMain = p.colorFlower || '#dc2626';
  base.fruits.colorHighlight = p.colorAccent || '#fde047';
  base.fruits.tonalMode = tonal;

  base.seeds.colorMain = p.colorTrunk || '#784824';
  base.seeds.colorAccent = p.colorAccent || p.colorLeafTip || '#ca8a04';

  const ft = p.foliageType;
  const pidLower = (p.presetId || '').toLowerCase();
  if (ft === 'needles_scale') {
    base.leaves.shape = 'conifer_scales';
    base.seeds.enabled = (p.pineConeDensity ?? 0) > 0.15;
    base.seeds.type = 'pine_cones';
  } else if (ft.startsWith('needles_')) {
    base.leaves.shape = 'conifer_needles';
    base.seeds.enabled = (p.pineConeDensity ?? 0) > 0.15;
    base.seeds.type = 'pine_cones';
  } else if (ft === 'broadleaf_palmate') {
    base.leaves.shape = 'maple_palmate';
  } else if (ft === 'broadleaf_ginkgo') {
    base.leaves.shape = 'ginkgo_fan';
  } else if (ft === 'broadleaf_heart') {
    base.leaves.shape = 'heart_cordate';
  } else if (ft === 'broadleaf_lobed') {
    base.leaves.shape = 'broadleaf_oak_lobed';
  } else if (ft === 'broadleaf_ovate') {
    base.leaves.shape = 'broadleaf_ovate';
  } else if (ft === 'bamboo_lance') {
    base.leaves.shape = 'bamboo_culm_spray';
  } else if (ft === 'broadleaf_lanceolate' || ft === 'weeping_strands') {
    base.leaves.shape = 'lanceolate_willow';
    if (ft === 'weeping_strands') base.leaves.gravityDroop = 0.72;
  } else if (ft === 'fronds_palmate') {
    base.leaves.shape = 'palm_fan_washingtonia';
  } else if (ft === 'paddle_banana') {
    base.leaves.shape = pidLower.includes('traveler') || pidLower.includes('ravenala')
      ? 'palm_travelers_ravenala'
      : 'palm_banana_musa';
  } else if (ft === 'fronds_pinnate') {
    base.leaves.shape = pidLower.includes('phoenix') || pidLower.includes('date') || pidLower.includes('datilera')
      ? 'palm_date_phoenix'
      : pidLower.includes('queen') || pidLower.includes('syagrus') || pidLower.includes('reina')
      ? 'palm_queen_syagrus'
      : pidLower.includes('cycad') || pidLower.includes('cica')
      ? 'palm_cycad_stiff'
      : 'palm_pinnate_coconut';
  } else if (ft === 'fronds_fern') {
    base.leaves.shape = 'fern_pinna';
  } else if (ft === 'succulent_rosette') {
    base.leaves.shape = 'succulent_rosette_agave';
  } else if (ft === 'blossom_clusters') {
    base.leaves.shape = 'jasmine_compound';
    base.flowers.enabled = true;
    base.flowers.type = p.engine === 'weeping' ? 'wisteria_raceme' : 'climbing_rose_rosette';
    base.flowers.density = 0.72;
  } else if (ft === 'berry_clusters') {
    base.leaves.shape = 'jasmine_compound';
    base.fruits.enabled = true;
    base.fruits.type = 'berry_clusters';
    base.fruits.density = 0.65;
  } else if (ft === 'none') {
    base.leaves.enabled = false;
  }

  // Adjust from composed_custom canopy archetypes when converting complex presets
  if (p.engine === 'composed_custom' && p.customElement) {
    const c = p.customElement.canopyElement;
    if (c === 'conifer_needle_brushes') {
      base.leaves.shape = 'conifer_needles';
      base.seeds.enabled = true;
      base.seeds.type = 'pine_cones';
    } else if (c === 'palmate_maple_star_leaves') {
      base.leaves.shape = 'maple_palmate';
    } else if (c === 'fenestrated_monstera_leaves') {
      base.leaves.shape = 'monstera_fenestrated';
    } else if (c === 'pinnate_fern_palm_fronds' || c === 'prehistoric_strap_cycad_crown') {
      base.leaves.shape = 'fern_pinna';
      base.leaves.scale = Math.max(1.05, base.leaves.scale);
    } else if (c === 'whorled_calamites_plumes') {
      base.leaves.shape = 'lanceolate_willow';
      base.leaves.minBranchLevel = 0;
    } else if (c === 'caladium_heart_leaf_cluster') {
      base.leaves.shape = 'heart_cordate';
    } else if (c === 'hanging_bell_cluster') {
      if (p.engine !== 'composed_custom') {
        base.flowers.enabled = true;
        base.flowers.type = 'wisteria_raceme';
        base.flowers.density = 0.75;
      }
    } else if (
      c === 'lotus_magnolia_corolla_crown' ||
      c === 'spotted_orchid_labellum_corolla' ||
      c === 'custom_flower_corolla' ||
      c === 'passionflower_filament_corona'
    ) {
      if (p.engine !== 'composed_custom') {
        base.flowers.enabled = true;
        base.flowers.type =
          c === 'passionflower_filament_corona'
            ? 'passionflower_corona'
            : c === 'spotted_orchid_labellum_corolla'
            ? 'orchid_cascade'
            : 'clematis_star_bloom';
        base.flowers.density = 0.72;
      }
      base.leaves.minBranchLevel = 0;
    } else if (c === 'dehiscent_seed_pods_coronas') {
      base.seeds.enabled = true;
      base.seeds.type = 'hanging_pods';
    }
  }
}

/**
 * Converts ANY catalog preset into a fully editable 3D sculpted skeleton + materials + layers.
 */
export function extractSculptConfigFromPreset(
  p: TreeParams,
  _lod: PolygonLOD,
  presetName?: string
): CustomSculptTreeConfig {
  const rand = seededRand(p.seed || 42);
  const cfg = createBlankSculptConfig();
  cfg.sourcePresetId = p.presetId;
  cfg.sourcePresetName = presetName || p.presetId;
  cfg.trunkBarkType = p.barkType || 'fissured';
  cfg.trunkColor = p.colorTrunk || '#5c4033';
  cfg.trunkSecondaryColor =
    '#' + new THREE.Color(cfg.trunkColor).offsetHSL(0.015, -0.05, 0.11).getHexString();
  cfg.trunkRoughness = p.barkRoughness ?? 0.84;
  cfg.trunkVariation = THREE.MathUtils.clamp((p.gnarl ?? 0.35) * 0.85, 0.15, 0.9);
  cfg.rootsEnabled = p.showRoots !== false;
  cfg.autoRootsCount = Math.max(0, Math.min(10, Math.round(p.rootCount ?? 5)));
  cfg.rootBarkType = p.barkType || 'fissured';
  cfg.rootColor = p.colorTrunk || '#4f3524';
  cfg.rootLength = p.rootLength ?? 1.15;
  cfg.rootThickness = p.rootThickness ?? 1.0;
  cfg.gravityStrength = THREE.MathUtils.clamp(-(p.gravity ?? 0.05) * 0.35 + (p.engine === 'weeping' ? 0.35 : 0.12), -0.8, 1.2);
  cfg.windDirectionDeg = p.windDirectionDeg ?? 30;
  cfg.autoSubTwigsDensity = 0.65;
  cfg.leaves.minBranchLevel = 1;
  cfg.leaves.onlyOnTips = true;
  cfg.leaves.density = 0.85;
  cfg.flowers.minBranchLevel = 1;
  cfg.fruits.minBranchLevel = 1;
  cfg.seeds.minBranchLevel = 1;

  mapPresetFoliageToSculptLayers(p, cfg);

  const limbs: SculptLimbNode[] = [];
  let idCounter = 1;
  const nextId = (prefix: string) => `${prefix}_${idCounter++}`;

  if (p.engine === 'composed_custom') {
    const composedRes = generateComposedBotanicalGeometry(p, 'low', 0.65, rand);
    const curves = composedRes.skeletonCurves || [];
    // Dispose temporary generated geometries cleanly to prevent WebGL/heap waste
    composedRes.bodyGeometries.forEach((g) => g.dispose());
    composedRes.detailGeometries.forEach((g) => g.dispose());

    const maxCurves = Math.min(curves.length, 52);
    const createdMeta: { id: string; curve: THREE.CatmullRomCurve3; level: number }[] = [];

    for (let i = 0; i < maxCurves; i++) {
      const entry = curves[i];
      const startPt = entry.curve.getPointAt(0);
      let parentId: string | null = null;
      let parentT = 0;
      let bestDist = Infinity;
      let level = i === 0 ? 0 : 1;

      for (const prev of createdMeta) {
        const samples = 14;
        for (let s = 0; s <= samples; s++) {
          const st = s / samples;
          const dist = prev.curve.getPointAt(st).distanceTo(startPt);
          if (dist < bestDist) {
            bestDist = dist;
            if (dist < Math.max(0.75, (p.radius || 0.25) * 3.5)) {
              parentId = prev.id;
              parentT = st;
              level = Math.min(2, prev.level + 1);
            }
          }
        }
      }

      if (i > 0 && !parentId && createdMeta.length > 0) {
        parentId = createdMeta[0].id;
        parentT = 0.65;
        level = 1;
      }

      const ptCount = level === 0 ? 5 : 3;
      const pts: SculptControlPoint[] = [];
      for (let k = 0; k < ptCount; k++) {
        const vec = entry.curve.getPointAt(k / (ptCount - 1));
        pts.push({
          x: Number(vec.x.toFixed(3)),
          y: Number(vec.y.toFixed(3)),
          z: Number(vec.z.toFixed(3)),
        });
      }

      const id = nextId(level === 0 ? 'trunk' : level === 1 ? 'branch' : 'twig');
      const kind: SculptLimbKind = level === 0 ? 'trunk' : level === 1 ? 'branch' : 'twig';
      limbs.push({
        id,
        kind,
        parentId,
        parentT,
        level,
        points: pts,
        radiusStart: Math.max(0.012, Number(entry.rStart.toFixed(3))),
        radiusEnd: Math.max(0.006, Number(entry.rEnd.toFixed(3))),
        gnarl: p.gnarl ?? 0.3,
        gravityWeight: 0,
      });
      createdMeta.push({ id, curve: entry.curve, level });
    }
  } else if (p.engine === 'palm') {
    cfg.activeLimbArchetype = 'palm';
    cfg.rootStyle = 'palm_fibrous';
    const H = Math.max(2.0, p.height || 5.5);
    const trunkId = nextId('trunk');
    const curvePts: SculptControlPoint[] = [
      { x: 0, y: 0, z: 0 },
      { x: p.gnarl * 0.45, y: H * 0.35, z: p.gnarl * 0.2 },
      { x: p.gnarl * 0.85, y: H * 0.72, z: -p.gnarl * 0.15 },
      { x: p.gnarl * 0.95, y: H, z: 0 },
    ];
    limbs.push({
      id: trunkId,
      kind: 'trunk',
      parentId: null,
      parentT: 0,
      level: 0,
      points: curvePts,
      radiusStart: p.radius || 0.26,
      radiusEnd: (p.radius || 0.26) * 0.58,
      gnarl: p.gnarl ?? 0.25,
      gravityWeight: 0,
      limbArchetype: 'palm',
      barkTypeOverride: cfg.trunkBarkType,
      colorOverride: cfg.trunkColor,
      secondaryColorOverride: cfg.trunkSecondaryColor,
      leafShapeOverride: cfg.leaves.shape,
      leafTonalModeOverride: cfg.leaves.tonalMode,
      leafColorMainOverride: cfg.leaves.colorMain,
      leafColorTipOverride: cfg.leaves.colorTip,
    });
  } else if (p.engine === 'bamboo') {
    const H = Math.max(2.0, p.height || 5.0);
    const culms = Math.max(3, Math.min(7, p.branchCount + 2));
    for (let c = 0; c < culms; c++) {
      const ang = (c / culms) * Math.PI * 2;
      const dist = c === 0 ? 0 : (p.radius || 0.2) * 2.2;
      const lean = H * 0.14;
      limbs.push({
        id: nextId('trunk'),
        kind: 'trunk',
        parentId: null,
        parentT: 0,
        level: 0,
        points: [
          { x: Math.cos(ang) * dist, y: 0, z: Math.sin(ang) * dist },
          { x: Math.cos(ang) * (dist + lean * 0.35), y: H * 0.48, z: Math.sin(ang) * (dist + lean * 0.35) },
          { x: Math.cos(ang) * (dist + lean), y: H * (0.78 + (c % 2) * 0.18), z: Math.sin(ang) * (dist + lean) },
        ],
        radiusStart: (p.radius || 0.22) * 0.45,
        radiusEnd: (p.radius || 0.22) * 0.22,
        gnarl: 0.12,
        gravityWeight: 0,
      });
    }
    cfg.leaves.minBranchLevel = 0;
  } else {
    // Trace sympodial / monopodial / weeping / shrub / generic tree skeleton cleanly (capped ~52 limbs)
    const H = Math.max(2.0, p.height || 6.0);
    const maxTraceLevel = Math.min(2, Math.max(1, (p.levels || 3) - 1));
    const branchAngleRad = ((p.angle || 36) * Math.PI) / 180;
    const stems = p.engine === 'shrub' ? Math.max(3, Math.min(5, p.branchCount + 1)) : 1;
    const GOLDEN_ANGLE = 2.39996323;

    const traceBranch = (
      mat: THREE.Matrix4,
      level: number,
      length: number,
      rad: number,
      parentId: string | null,
      parentT: number
    ) => {
      if (limbs.length >= 52) return;
      const steps = level === 0 ? 4 : 3;
      const stepLen = length / steps;
      const currMat = mat.clone();
      const pts: SculptControlPoint[] = [];
      const pStart = new THREE.Vector3().setFromMatrixPosition(currMat);
      pts.push({ x: Number(pStart.x.toFixed(3)), y: Number(pStart.y.toFixed(3)), z: Number(pStart.z.toFixed(3)) });

      const curveStr = (p.gnarl ?? 0.3) * 0.28 + (p.noise ?? 0.15) * 0.22;
      const childSpawns: { mat: THREE.Matrix4; t: number; rad: number }[] = [];

      for (let s = 0; s < steps; s++) {
        currMat.multiply(new THREE.Matrix4().makeTranslation(0, stepLen, 0));
        currMat.multiply(
          new THREE.Matrix4().makeRotationFromEuler(
            new THREE.Euler(
              (rand() - 0.5) * curveStr,
              (rand() - 0.5) * curveStr * 0.4,
              (rand() - 0.5) * curveStr
            )
          )
        );
        const pt = new THREE.Vector3().setFromMatrixPosition(currMat);
        pts.push({ x: Number(pt.x.toFixed(3)), y: Number(pt.y.toFixed(3)), z: Number(pt.z.toFixed(3)) });

        if (level < maxTraceLevel && s >= Math.floor(steps * (p.trunkSplitHeight || 0.35)) && s < steps - 1 && limbs.length < 44) {
          const sMat = currMat.clone();
          sMat.multiply(new THREE.Matrix4().makeRotationY(s * GOLDEN_ANGLE + rand() * 0.8));
          sMat.multiply(new THREE.Matrix4().makeRotationZ(branchAngleRad * 0.92));
          childSpawns.push({ mat: sMat, t: (s + 1) / steps, rad: rad * 0.52 });
        }
      }

      const id = nextId(level === 0 ? 'trunk' : level === 1 ? 'branch' : 'twig');
      const kind: SculptLimbKind = level === 0 ? 'trunk' : level === 1 ? 'branch' : 'twig';
      const endRad = Math.max(0.008, rad * (level === 0 ? 0.55 : 0.45));

      limbs.push({
        id,
        kind,
        parentId,
        parentT,
        level,
        points: pts,
        radiusStart: Math.max(0.012, Number(rad.toFixed(3))),
        radiusEnd: Number(endRad.toFixed(3)),
        gnarl: p.gnarl ?? 0.3,
        gravityWeight: level > 0 && p.engine === 'weeping' ? 0.45 : 0,
      });

      if (level < maxTraceLevel && limbs.length < 50) {
        for (const sp of childSpawns) {
          const posNow = new THREE.Vector3().setFromMatrixPosition(sp.mat);
          const normH = THREE.MathUtils.clamp((posNow.y - H * 0.2) / Math.max(0.5, H * 0.8), 0, 1);
          const envS = 0.65 + evaluateCrownEnvelopeRatio(p.crownShape || 'spherical', normH) * 0.5;
          traceBranch(sp.mat, level + 1, length * (p.decay || 0.72) * 0.85 * envS, sp.rad, id, sp.t);
        }

        const children = Math.max(2, Math.min(4, p.branchCount || 3));
        const baseSpin = rand() * Math.PI * 2;
        for (let i = 0; i < children && limbs.length < 52; i++) {
          const cMat = currMat.clone();
          cMat.multiply(new THREE.Matrix4().makeRotationY(baseSpin + (i / children) * Math.PI * 2 + (rand() - 0.5) * 0.3));
          cMat.multiply(new THREE.Matrix4().makeRotationZ(branchAngleRad * (i === 0 ? 0.38 : 0.85)));
          // Leonardo da Vinci's pipe model: leader continues upward at 0.82, laterals at 0.55
          const childRad = i === 0 ? endRad * 0.82 : endRad * (0.62 / Math.sqrt(Math.max(1, children - 1)));
          traceBranch(
            cMat,
            level + 1,
            length * (p.decay || 0.72) * (i === 0 ? 1.05 : 0.88),
            childRad,
            id,
            1.0
          );
        }
      }
    };

    for (let st = 0; st < stems; st++) {
      const stMat = new THREE.Matrix4();
      if (stems > 1) {
        stMat.multiply(new THREE.Matrix4().makeRotationY((st / stems) * Math.PI * 2));
        stMat.multiply(new THREE.Matrix4().makeRotationZ(0.24));
      }
      traceBranch(stMat, 0, H * (p.engine === 'shrub' ? 0.38 : 0.46), (p.radius || 0.28) * (p.engine === 'shrub' ? 0.65 : 1), null, 0);
    }

    // Apply existing freehand spline offset onto the primary trunk if the preset used one
    if (p.freehandSplinePts && p.freehandSplinePts.length >= 2 && limbs.length > 0 && limbs[0].kind === 'trunk') {
      const sCurve = new THREE.CatmullRomCurve3(
        p.freehandSplinePts.map((pt) => new THREE.Vector3(pt.x * H, pt.y * H, pt.z * H))
      );
      const tLimb = limbs[0];
      tLimb.points = tLimb.points.map((_, idx) => {
        const u = idx / Math.max(1, tLimb.points.length - 1);
        const v = sCurve.getPointAt(THREE.MathUtils.clamp(u * 0.55, 0, 1));
        return { x: Number(v.x.toFixed(3)), y: Number(v.y.toFixed(3)), z: Number(v.z.toFixed(3)) };
      });
    }
  }

  if (limbs.length === 0) {
    return createStarterSculptConfig();
  }

  // Freeze initial per-limb shaders on converted presets so drawing extra trunks never alters converted ones
  const frozenArch: SculptLimbArchetype =
    p.engine === 'palm'
      ? 'palm'
      : p.engine === 'bamboo'
      ? 'bamboo'
      : p.engine === 'cactus'
      ? 'cactus'
      : 'wood';
  cfg.activeLimbArchetype = frozenArch;
  cfg.limbs = limbs.map((l) => ({
    ...l,
    limbArchetype: l.limbArchetype || frozenArch,
    barkTypeOverride: l.barkTypeOverride || (l.kind === 'root' ? cfg.rootBarkType : cfg.trunkBarkType),
    colorOverride: l.colorOverride || (l.kind === 'root' ? cfg.rootColor : cfg.trunkColor),
    secondaryColorOverride: l.secondaryColorOverride || cfg.trunkSecondaryColor,
    leafTonalModeOverride: l.leafTonalModeOverride || cfg.leaves.tonalMode,
    leafColorMainOverride: l.leafColorMainOverride || cfg.leaves.colorMain,
    leafColorTipOverride: l.leafColorTipOverride || cfg.leaves.colorTip,
  }));
  return cfg;
}
