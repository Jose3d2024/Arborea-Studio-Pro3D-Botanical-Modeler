/**
 * Main tree generation module for Arborea Studio Pro.
 * 
 * This module re-exports all functionality from the modular sub-files:
 * - treeGenerator-constants.ts: LOD multipliers, tonal mode indices, utilities
 * - treeGenerator-forces.ts: Spatial force calculations
 * - treeGenerator-trunk.ts: Trunk segment creation, root systems
 * - treeGenerator-shaders.ts: Botanical shader injection
 * 
 * This maintains backward compatibility while enabling selective imports
 * and better code organization.
 */

import * as THREE from 'three';
import type { TreeParams } from '../types/botany';
import type { QualitySettings, MeshStats } from '../types/botany';
import type { PolygonLOD } from '../types/botany';
import type { TonalShaderMode } from '../types/botany';
import type { BarkType } from '../types/botany';
import type { SpatialForcesConfig } from '../types/botany';
import type { ProceduralBranchNodeInfo } from '../types/botany';

import { ensureStandardAttributes } from './foliageGenerator';
import { generateCactusGeometry, mergeSafe } from './cactusGenerator';
import { generateAlienFloraGeometry, computeTwistFreeFrames } from './alienFloraGenerator';
import { generateMossFungiGeometry } from './mossFungiGenerator';
import { generateAquaticGeometry } from './aquaticGenerator';
import { attachCalcareousCoralShader, isCalcareousCoralParams } from './coralShaders';
import { recomputeWeldedSmoothNormals, subdivideSmoothPhong } from './meshSmoother';
import { generateComposedBotanicalGeometry } from './composedElementGenerator';
import {
  applyCustomLeafMaterialProps,
  buildCustomLeafCluster,
  buildCustomLeafGeometry,
  getCustomLeafTextures,
} from './customLeafBuilder';
import { getBarkTextures, getFoliageTextures, isBarkWithIntrinsicColor } from './proceduralTextures';
import { CURATED_BARK_TYPES } from '../data/speciesCatalog';
import { applySpeciesRealPBRToMaterial } from './pbrTextureLoader';
import {
  CanopyNode,
  evaluateCrownEnvelopeRatio,
  generateVolumetricStyleCanopy,
} from './volumetricCanopy';
import {
  applyFreehandSplineDeformation,
  applyPruningAndShadeCulling,
  generatePhysicsVines,
} from './sculptingVineTools';
import {
  buildCleanCutWoodCap,
  buildRealisticWoodLimbTube,
  buildSculptedWoodKnotAndVeterancyMeshes,
  buildWeldedRootExtensions,
  createBlankSculptConfig,
  createSynchronizedRootSpecs,
  generateCustomSculptTreeGeometries,
  GeneratedSculptTreeGeometries,
  ParentWeldInfo,
  RootButtressSpec,
  WoodKnotSpec,
} from './sculptTreeBuilder';
import { DEFAULT_IVY_CONFIG, generateMeshCrawlingIvy } from './climbingIvyEngine';
import {
  evaluateMeshForceAtPoint,
  evaluateParametricCurve,
} from '../utils/speedTreeCurves';
import {
  buildCurvedLeafCardGeometry,
  getOrBakeLeafCardAtlas,
} from './leafCardBaker';
import {
  buildModularTwigVariants,
  CanopyLightVoxelGrid,
  computeBendByWeightSteering,
} from './groveSimulation';

/** Re-export LOD multipliers */
export { LOD_MULTIPLIER } from './treeGenerator-constants';
/** Re-export tonal mode index lookup */
export { TONAL_MODE_INDEX } from './treeGenerator-constants';
/** Re-export effective translucency resolver */
export { resolveEffectiveTranslucency } from './treeGenerator-constants';
/** Re-export PRNG creator */
export { createPRNG } from './treeGenerator-constants';
/** Re-export hue shifter */
export { shiftColorHue } from './treeGenerator-constants';

/** Re-export spatial forces */
export { applySpatialForcesToMatrix } from './treeGenerator-forces';
/** Re-export trunk segment creator */
export type { GeneratedTreeResult };
export { createTrunkSegment, createRootTube } from './treeGenerator-trunk';
/** Re-export shader attachment */
export { attachBotanicalShader } from './treeGenerator-trunk';

/** Type alias for tree generation result */
export interface GeneratedTreeResult {
  group: THREE.Group;
  stats: MeshStats;
}

/** Convenience re-exports from constants */
export type { TonalShaderMode, PolygonLOD, BarkType, SpatialForcesConfig, ProceduralBranchNodeInfo };

/**
 * Default profile points for leaf creation.
 * 
 * Used as the default profile when creating custom leaves.
 * Defines 9 control points from base (v=0) to apex (v=1).
 */
export const DEFAULT_TREE_PROFILE_POINTS = [
  { v: 0.0, left: 0.05, right: 0.05 },
  { v: 0.125, left: 0.36, right: 0.36 },
  { v: 0.25, left: 0.72, right: 0.72 },
  { v: 0.375, left: 0.94, right: 0.94 },
  { v: 0.5, left: 0.96, right: 0.96 },
  { v: 0.625, left: 0.82, right: 0.82 },
  { v: 0.75, left: 0.58, right: 0.58 },
  { v: 0.875, left: 0.3, right: 0.3 },
  { v: 1.0, left: 0.0, right: 0.0 },
];

export default {
  applySpatialForcesToMatrix,
  createTrunkSegment,
  createRootTube,
  attachBotanicalShader,
  LOD_MULTIPLIER,
  TONAL_MODE_INDEX,
  resolveEffectiveTranslucency,
  createPRNG,
  shiftColorHue,
  DEFAULT_TREE_PROFILE_POINTS,
};