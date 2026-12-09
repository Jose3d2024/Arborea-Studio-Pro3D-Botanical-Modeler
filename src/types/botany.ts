export type GrowthEngine =
  | 'sympodial'
  | 'monopodial'
  | 'palm'
  | 'weeping'
  | 'cactus'
  | 'bamboo'
  | 'rosette'
  | 'shrub'
  | 'alien_xenobotany'
  | 'moss_fungi_rock'
  | 'aquatic_coral_algae'
  | 'composed_custom'
  | 'custom_sculpt';

export type StemStructureType =
  | 'spiral_volute_vine'
  | 'gnarled_bonsai'
  | 'thorny_horn_crown'
  | 'sympodial_tree'
  | 'weeping_willow'
  | 'rosette_cluster'
  | 'multi_stalk_umbel_colony'
  | 'herbaceous_curved_stalk'
  | 'serpentine_mossy_deadwood'
  | 'strangler_root_cage'
  | 'baobab_pachycaul_bottle'
  | 'mangrove_stilt_arch'
  | 'dichotomous_dragon_tree'
  | 'braided_helix_trunks'
  | 'segmented_bamboo_equisetum'
  | 'hollow_ancient_snag'
  | 'creeping_rhizome_runners'
  | 'scifi_tendril_cradle'
  | 'scaled_armored_caudex'
  | 'segmented_siphon_tubes'
  | 'swollen_ovary_calyx_stem'
  | 'ebony_fluted_bonsai_arch'
  | 'caudex_rosette_branch_tree'
  | 'lepidodendron_scale_pillar'
  | 'prehistoric_monolith_spire'
  | 'colossal_tule_buttress_mega_trunk'
  | 'monumental_ficus_macrophylla';

export type CanopyElementType =
  | 'cloud_bonsai_pads'
  | 'stem_hugging_leaves'
  | 'thorn_spur_clusters'
  | 'custom_leaf_lamina'
  | 'custom_flower_corolla'
  | 'custom_fungi_cap'
  | 'spherical_bubble_umbel'
  | 'radiating_floret_head'
  | 'hanging_bell_cluster'
  | 'crystal_prism_crown'
  | 'procedural_lathe_head'
  | 'moss_velvet_mantle'
  | 'scifi_biolum_plasma_globes'
  | 'scifi_voronoi_ova_balloons'
  | 'fenestrated_monstera_leaves'
  | 'palmate_maple_star_leaves'
  | 'pinnate_fern_palm_fronds'
  | 'succulent_fleshy_rosettes'
  | 'conifer_needle_brushes'
  | 'lotus_magnolia_corolla_crown'
  | 'passionflower_filament_corona'
  | 'heliconia_bract_candelabra'
  | 'dehiscent_seed_pods_coronas'
  | 'carnivorous_nepenthes_pitchers'
  | 'custom_spline_leaf_crown'
  | 'conical_floral_spike'
  | 'terraced_pagoda_caps'
  | 'curled_witchhat_mushroom_cap'
  | 'spotted_orchid_labellum_corolla'
  | 'giant_arum_spathe_spadix'
  | 'toothed_venus_jaw_trap'
  | 'crater_tentacle_anemone'
  | 'coral_clavaria_fingers'
  | 'spiny_fenestrated_pods'
  | 'perforated_blossom_urn'
  | 'caladium_heart_leaf_cluster'
  | 'king_protea_crown'
  | 'curled_horn_rosette'
  | 'spiny_crater_dragon_orb'
  | 'lacy_veil_spiked_mushroom'
  | 'whorled_calamites_plumes'
  | 'prehistoric_strap_cycad_crown'
  | 'photo_sculpted_reconstruction';

export type SurfaceElementType =
  | 'braided_vines'
  | 'curved_thorns_spines'
  | 'moss_lichen_bark'
  | 'smooth_striated'
  | 'strangler_root_web'
  | 'rose_hooked_prickles'
  | 'cactus_areole_spine_bursts'
  | 'armored_dragon_scales'
  | 'shelf_fungi_conks'
  | 'biolum_nodule_pustules'
  | 'rhomboid_pinecone_scales'
  | 'fleshy_tubercles_warts';

export type HangingElementType =
  | 'weeping_filaments'
  | 'curling_tendrils'
  | 'mycelial_fuzz'
  | 'hanging_pods_berries'
  | 'aerial_root_curtains'
  | 'winged_samara_seeds'
  | 'tethered_scifi_lantern_globes'
  | 'spanish_moss_epiphyte_drapes'
  | 'thorny_barbed_whips'
  | 'none';

export type SynthesizedHeadTopology =
  | 'none'
  | 'spherical_umbel_rays'
  | 'revolved_lathe_chalice'
  | 'layered_petal_starburst'
  | 'hanging_bell_raceme'
  | 'crystal_spire_cluster'
  | 'spline_petal_corona';

export type SynthesizedTipPrimitive =
  | 'iridescent_bubble'
  | 'dewy_droplet'
  | 'micro_floret_star'
  | 'cupped_bell_calyx'
  | 'faceted_crystal_gem'
  | 'spotted_spore_dome'
  | 'lanceolate_blade'
  | 'bryophyte_moss_pad'
  | 'scifi_plasma_orb'
  | 'spiked_seed_burr'
  | 'winged_helicoid_seed'
  | 'crowned_pomegranate_pod'
  | 'recurved_thorn_claw'
  | 'feathery_pappus_plume'
  | 'sucker_tentacle_cup'
  | 'granulated_berry_cluster'
  | 'fuzzy_pom_floret_tuft'
  | 'none';

export type SynthesizedBasalFoliageType =
  | 'none'
  | 'long_grass_blades'
  | 'broad_rosette_leaves'
  | 'spiny_succulent_claws'
  | 'fern_fiddleheads'
  | 'baby_umbel_sprouts';

export interface CustomBotanicalElement {
  id: string;
  name: string;
  scientificName: string;
  description: string;
  createdAt: number;
  stemStructure: StemStructureType;
  canopyElement: CanopyElementType;
  surfaceElement: SurfaceElementType;
  hangingElement: HangingElementType;
  spiralTurns: number;
  spiralArms: number;
  thornDensity: number;
  thornLength: number;
  filamentCount: number;
  filamentLength: number;
  padLayers: number;
  lobeCount: number;
  cupDepth: number;
  // Parametric Custom Trunk, Branch, Cap, Leaf & Petal Morphology
  stemCount?: number;
  trunkBentS?: number;
  branchSpread?: number;
  branchDroop?: number;
  capDomeHeight?: number;
  capSpotDensity?: number;
  gillCount?: number;
  petalOpenness?: number;
  leafSerration?: number;
  // Generative AI New Part Synthesis Blueprint (when existing parts are not enough)
  synthesizedHeadTopology?: SynthesizedHeadTopology;
  synthesizedTipPrimitive?: SynthesizedTipPrimitive;
  synthesizedBasalFoliage?: SynthesizedBasalFoliageType;
  umbelRayCount?: number;
  umbelSphereRatio?: number;
  tipBubbleScale?: number;
  basalLeafCount?: number;
  basalLeafLength?: number;
  iridescentShift?: number;
  latheProfileRadii?: number[];
  petalContourProfile?: number[];
  petalCupping?: number;
  petalTwistDeg?: number;
  petalMarginWave?: number;
  aiNewPartsReport?: string;
  /** Direct 2D-to-3D Silhouette & Pixel Color-Map Reconstruction Blueprint extracted from user reference photo */
  photoSculptData?: PhotoSculptBlueprint;
}

export interface PhotoSculptInterval {
  /** Normalized horizontal start -0.5 .. +0.5 */
  start: number;
  /** Normalized horizontal end -0.5 .. +0.5 */
  end: number;
  /** Center X of this branch/column interval */
  cx: number;
  /** Half-width of this branch/column interval */
  hw: number;
  /** Dominant hex color inside this specific branch/column */
  color: string;
}

export interface PhotoSculptSlice {
  /** Normalized vertical coordinate 0 (base) .. 1 (apex) */
  y: number;
  /** Normalized horizontal centerline offset -0.5 .. +0.5 */
  cx: number;
  /** Normalized half-width 0.02 .. 0.55 */
  hw: number;
  /** Dominant hex color at this slice */
  color: string;
  /** Edge/outer hex color at this slice */
  edgeColor: string;
  /** Separated horizontal matter intervals (detects bifurcated trunks, cactus arms & open gaps) */
  intervals?: PhotoSculptInterval[];
}

export interface PhotoSculptBlueprint {
  aspectRatio: number;
  stemTopFrac: number;
  isRadialLobes: boolean;
  edgeSpikiness: number;
  lobeCount: number;
  maxBranchColumns?: number;
  hasMultiBranchGaps?: boolean;
  /** Strength (0..1) of bounding envelope & color-map projection in Hybrid VLM+Photo mode */
  photoEnvelopeStrength?: number;
  slices: PhotoSculptSlice[];
  /** Compact 16x16 foreground color map (row-major from y=0 bottom to y=15 top, x=0 left to x=15 right) */
  colorGridW: number;
  colorGridH: number;
  colorGridHex: string[];
}

export type AlienArchetype =
  | 'mega_mushroom_terraced'
  | 'spiral_fiddlehead_tentacle'
  | 'carnivorous_pitcher_colony'
  | 'fenestrated_coral_spire'
  | 'cracked_ova_cluster'
  | 'star_flower_caudex'
  | 'azure_spore_chimneys'
  | 'sap_fissure_baobab'
  | 'spiky_mace_sentinel'
  | 'crimson_coral_plume'
  | 'biolum_crater_mounds'
  | 'albino_crystal_palm';

export type MossFungiArchetype =
  | 'velvet_moss_sporophytes'
  | 'star_moss_polytrichum'
  | 'sphagnum_bog_pillow'
  | 'amanita_muscaria_moss'
  | 'biolum_mycena_colony'
  | 'turkey_tail_bracket'
  | 'golden_enoki_cluster'
  | 'pixie_cup_lichen'
  | 'morel_sponge_moss'
  | 'coral_fungus_ramaria'
  | 'chanterelle_golden_moss'
  | 'puffball_birds_nest';

export type AquaticArchetype =
  | 'staghorn_acropora'
  | 'brain_coral_boulder'
  | 'gorgonian_sea_fan'
  | 'tube_sponge_cluster'
  | 'giant_kelp_forest'
  | 'bull_kelp_whip'
  | 'sea_anemone_tentacles'
  | 'plate_montipora_whorl'
  | 'pillar_organ_pipe_coral'
  | 'red_seaweed_dulse'
  | 'bladder_wrack_sargassum'
  | 'seagrass_posidonia_meadow'
  | 'sun_coral_tubastraea'
  | 'star_favia_boulder'
  | 'table_acropora_bush'
  | 'pectinia_lettuce_coral';

export type TonalShaderMode =
  | 'natural_botanical'
  | 'bioluminescent_abyss'
  | 'voronoi_cracked'
  | 'iridescent_chitin'
  | 'translucent_jelly'
  | 'tri_tone_xenogradient'
  | 'striated_banded'
  | 'cel_concept_art'
  | 'spectral_thermal'
  | 'spotted_orchid_mottled'
  | 'velvet_spore_dust'
  | 'veined_vascular_rib'
  | 'phosphor_mycelial_rim'
  | 'freckled_polka_spots'
  | 'jaguar_rosette_mottled'
  | 'zebra_tiger_stripes'
  | 'stained_glass_venation'
  | 'marbled_polychrome_swirl'
  | 'picotee_rimmed_petal'
  | 'cosmic_speckled_dust'
  | 'iridescent_dragon_scales'
  | 'chlorophyll_variegated'
  | 'caladium_neon_vein'
  | 'dalmatian_ink_splatter'
  | 'rainbow_umbel_spectrum'
  | 'obsidian_gold_ember_rim'
  | 'nebula_biolum_crystal'
  | 'translucent_crystal_glass'
  | 'biolum_translucent_fungi';

/**
 * 3D botanical crown representation styles
 */
export type RepresentationStyle =
  | 'botanical_leaves'      // Detailed 3D botanical leaves, needles, fronds & blossoms
  | 'metaball_isosurface'   // Volumetric Marching Cubes Iso-Surface Metaball canopy
  | 'geodesic_clusters'     // Subdivided Geodesic / Perlin-displaced sphere clusters
  | 'fibonacci_phyllotaxis' // Golden-angle Fibonacci spiral leaf domes
  | 'tiered_plates'         // Horizontal stratified architectural canopy discs/plates
  | 'architectural_envelope'// Parametric BIM Crown Envelope + internal branch skeleton
  | 'voxel_grid';           // Volumetric 3D Voxel grid canopy

/**
 * Crown Envelope Shapes
 */
export type CrownEnvelopeShape =
  | 'spherical'
  | 'conical'
  | 'hemispherical'
  | 'cylindrical'
  | 'tapered_cylinder'
  | 'flame'
  | 'umbrella'
  | 'inverse_conical';

export type FoliageType =
  | 'needles_fascicle'
  | 'needles_pectinate'
  | 'needles_radial'
  | 'needles_scale'
  | 'needles_rosette'
  | 'broadleaf_lobed'
  | 'broadleaf_palmate'
  | 'broadleaf_ovate'
  | 'broadleaf_lanceolate'
  | 'broadleaf_ginkgo'
  | 'broadleaf_heart'
  | 'fronds_pinnate'
  | 'fronds_palmate'
  | 'fronds_fern'
  | 'paddle_banana'
  | 'bamboo_lance'
  | 'weeping_strands'
  | 'blossom_clusters'
  | 'berry_clusters'
  | 'succulent_rosette'
  | 'alien_umbrella_caps'
  | 'alien_pitcher_traps'
  | 'alien_spore_bulbs'
  | 'alien_tentacle_coils'
  | 'ai_custom_element'
  | 'canopy_volume'
  | 'none';

export type LeafMarginStyle =
  | 'entire'
  | 'serrated'
  | 'doubly_serrated'
  | 'spiny_dentate'
  | 'undulate'
  | 'sinuate_lobed'
  | 'acutely_lobed';

export type LeafVenationStyle =
  | 'pinnate'
  | 'palmate'
  | 'parallel'
  | 'dichotomous'
  | 'radial'
  | 'rugose_net';

export type LeafCompoundMode =
  | 'simple'
  | 'pinnate_compound'
  | 'palmate_compound'
  | 'trifoliate';

export type LeafShaderStyle =
  | 'natural_matte'
  | 'glossy_waxy'
  | 'dewy_droplets'
  | 'velvet_rugose'
  | 'variegated_marble'
  | 'neon_veins'
  | 'autumn_gradient'
  | 'polka_spotted'
  | 'picotee_edge'
  | 'backlit_translucent'
  | 'pruinose_frost'
  | 'iridescent_tropical';

export interface LeafProfilePoint {
  v: number;
  left: number;
  right: number;
}

export interface CustomLeafDesign {
  id: string;
  name: string;
  category:
    | 'temperate'
    | 'lobed_special'
    | 'conifer_needles'
    | 'palm_fronds'
    | 'tropical_compound'
    | 'succulent_fleshy'
    | 'user_custom';
  description?: string;
  isBuiltin?: boolean;
  createdAt?: number;
  symmetric: boolean;
  profile: LeafProfilePoint[];
  polarContourMultipliers?: Array<{ left: number; right: number }>;
  aspectRatio: number;
  asymmetry: number;
  petioleLength: number;
  marginStyle: LeafMarginStyle;
  marginDepth: number;
  marginFrequency: number;
  lobeCount: number;
  isPalmateStar?: boolean;
  isFanNotched?: boolean;
  isPeltateRound?: boolean;
  isNeedleSpray?: boolean;
  fenestrationCount: number;
  fenestrationDepth: number;
  compoundMode: LeafCompoundMode;
  leafletPairs: number;
  attachAngleDeg: number;
  archBend: number;
  crossCup: number;
  twistDeg: number;
  marginWave: number;
  thickness: number;
  venation: LeafVenationStyle;
  shaderStyle: LeafShaderStyle;
  colorBase: string;
  colorTip: string;
  colorVein: string;
  colorEdge: string;
  colorVariegation: string;
  colorVariation: number;
  glossiness: number;
  translucency: number;
}

export type BarkType =
  // Curated High-Realism Botanical PBR Bark Shaders (from reference images)
  | 'birch_lenticels'
  | 'amber_peeling_bark'
  | 'paperbark_melaleuca'
  | 'exfoliating_plates'
  | 'bungeana_white_camouflage'
  | 'plated_conifer'
  | 'orange_fissure_pine'
  | 'deep_fissured'
  | 'ancient_crag_oak'
  | 'stringybark_cedar'
  | 'twisted_juniper_fibers'
  | 'ficus_elephant_bark'
  | 'smooth_beech_lichen'
  | 'lichen_crust_stone'
  | 'eucalyptus_rainbow'
  | 'mossy_deadwood'
  | 'ceiba_spiny_bark'
  // Legacy Aliases (preserved for backwards compatibility with saved models)
  | 'fissured'
  | 'pine_plates'
  | 'birch_paper'
  | 'smooth_ash'
  | 'palm_rings'
  | 'palm_ringed_bark'
  | 'bamboo_culm'
  | 'cactus_ribs'
  | 'fibrous_redwood'
  | 'cork_oak_quercus'
  | 'gnarled_olive_burl'
  | 'dragon_scales_cycad'
  | 'strangler_vine_lattice'
  | 'scifi_biolum_veins'
  | 'volcanic_magma_crust'
  | 'armored_scale_bark'
  | 'braided_fibrous_bark'
  | 'tule_ancient_cypress';

export type PolygonLOD = 'low' | 'medium' | 'high' | 'ultra';
export type ShaderQuality = 'unlit' | 'lambert' | 'pbr_standard' | 'pbr_subsurface';
export type TextureQuality = 'none' | 'low_256' | 'med_512' | 'high_1024';
export type SeasonMode = 'spring' | 'summer' | 'autumn' | 'winter';
export type CactusSubType = 'saguaro' | 'organ_pipe' | 'opuntia' | 'barrel' | 'candelabra';
export type ViewportShadingMode = 'lit' | 'wireframe' | 'normals' | 'clay' | 'xray_canopy' | 'scribed' | 'ao' | 'albedo' | 'subsurface';
export type EcosystemBaseType =
  | 'auto'
  | 'temperate_forest'
  | 'alpine_granite'
  | 'desert_dunes'
  | 'mossy_forest_floor'
  | 'aquatic_reef_seabed'
  | 'aquatic_sand_ripples'
  | 'aquatic_volcanic_reef'
  | 'aquatic_kelp_shoal'
  | 'exoplanetary_crater'
  | 'clean_pedestal';

export interface TreeParams {
  id?: string;
  useRealTextures?: boolean;
  presetId: string;
  seed: number;
  engine: GrowthEngine;
  customElement?: CustomBotanicalElement;
  alienArchetype?: AlienArchetype;
  mossFungiArchetype?: MossFungiArchetype;
  aquaticArchetype?: AquaticArchetype;
  rockScale?: number;
  rockRoughness?: number;
  mossCoverage?: number;
  // Representation & Crown Envelope
  representationStyle: RepresentationStyle;
  crownShape: CrownEnvelopeShape;
  canopyOpacity: number;
  metaballThreshold: number;
  metaballResolution: number;
  clusterNoise: number;
  clusterFlatten: number;
  smoothShading: boolean;
  // Granular Polygon Topology Overrides
  radialSegments: number;
  curveSteps: number;
  subdivisionDetail: number;
  // Trunk & Branch Architecture
  levels: number;
  height: number;
  trunkClearHeight: number;
  crownWidthRatio: number;
  radius: number;
  taper: number;
  flare: number;
  // Roots System (Downward Ground-Hugging & Arching Buttress/Stilt Roots)
  showRoots: boolean;
  rootCount: number;
  rootLength: number;
  rootThickness: number;
  rootArch: number;
  // Branching & Tropism
  angle: number;
  decay: number;
  noise: number;
  gravity: number;
  apicalDominance: number;
  gnarl: number;
  branchCount: number;
  trunkSplitHeight: number;
  pruneRatio: number;
  /** Global organic chaos: natural elbows (kinks), helical twist & phototropic lift on branches (0..1) */
  branchChaos?: number;
  /** Global branching asymmetry: staggered angles, lengths & curvatures on secondary forks (0..1) */
  branchAsymmetry?: number;
  /** Global extra gnarled tertiary twigs sprouting from secondary branches (0..1) */
  tertiaryTwigs?: number;
  /** Global trunk/limb fluting depth & organic bark swells (0..1) */
  trunkFlutingDepth?: number;
  // Foliage & Leaves
  foliageType: FoliageType;
  leafScale: number;
  leafDensity: number;
  leafWidthRatio: number;
  leafBend: number;
  petalOpenness?: number;
  customLeaf?: CustomLeafDesign | null;
  hideTrunk?: boolean;
  hideCanopy?: boolean;
  // Bark, Palette & Xenobotanical Shaders / Tonalities
  barkType: BarkType;
  barkRoughness: number;
  barkNormalRelief?: number;
  foliageNormalRelief?: number;
  colorTrunk: string;
  colorLeafMain: string;
  colorLeafTip: string;
  colorFlower: string;
  colorAccent?: string;
  tonalMode?: TonalShaderMode;
  emissiveIntensity?: number;
  iridescenceAmount?: number;
  patternScale?: number;
  patternContrast?: number;
  wetnessGloss?: number;
  hueShift?: number;
  translucency?: number;
  refractionIOR?: number;
  subsurfaceThickness?: number;
  multiColorEnabled?: boolean;
  multiColorPalette?: string[];
  multiColorVariation?: number;
  // Conifer / Needle Specifics
  needleLength: number;
  needleDensity: number;
  fascicleCount: number;
  needleSpreadAngle: number;
  pineConeDensity: number;
  whorlBranches: number;
  // Cactus & Succulent Specifics
  cactusSubType: CactusSubType;
  cactusRibs: number;
  ribDepth: number;
  armCount: number;
  armSpread: number;
  armHeightMin: number;
  armElbowCurve: number;
  subArmProb: number;
  spineDensity: number;
  spineLength: number;
  spinesPerAreole: number;
  colorSpine: string;
  cactusFlowerCount: number;
  // Environment, Solar Path & Wind
  season: SeasonMode;
  windEnabled: boolean;
  windStrength: number;
  windTurbulence: number;
  windDirectionDeg?: number;
  sunElevation: number;
  sunAzimuth: number;
  // Interactive 3D Sculpted Tree Studio (from scratch or converted preset)
  sculptTree?: CustomSculptTreeConfig;
  // Interactive Freehand Sculpting / Vine / Shade-Pruning Extensions
  freehandSplinePts?: FreehandSplinePoint[];
  trimmedPruneSpheres?: TrimmedPruneSphere[];
  shadePruning?: number;
  trunkSplitCount?: number;
  proportionalSteps?: number;
  brokenDeadBranches?: number;
  vineEnabled?: boolean;
  vineStyle?: ProceduralVineStyle;
  vineCount?: number;
  vineGravityDroop?: number;
  vineTrunkAdhesion?: number;
  vineFoliageDensity?: number;
  vineColor?: string;
  vineLeafShape?: IvyLeafShape;
  vineLeafScale?: number;
  vineLeafTipColor?: string;
  vineStemColor?: string;
  vineStemSecondaryColor?: string;
  vineBarkType?: BarkType;
  vineRootDeformation?: number;
  vineFlowerType?: VineFlowerType;
  vineFlowerDensity?: number;
  vineFlowerScale?: number;
  vineFlowerColor?: string;
  vineFlowerCenterColor?: string;
  // Mesh-crawling climbing ivy 3D extension
  ivyConfig?: ClimbingIvyConfig;
  // SpeedTree-style Parametric Curves (Profile & Parent Curves), Spatial Forces, Per-Organ Topology, Leaf Card Baker & Node Overrides
  speedTreeCurves?: SpeedTreeCurvesConfig;
  spatialForces?: SpatialForcesConfig;
  organTopology?: OrganTopologyConfig;
  leafCardBake?: LeafCardBakeConfig;
  /** true solo si la textura de follaje aportada es una hoja recortada con canal alfa */
  customLeafAlphaMap?: boolean;
  selectiveSeeds?: SelectiveSeedsConfig;
  branchOverrides?: Record<string, BranchNodeOverride>;
  /** The Grove Bio-Botanical Simulation: Modular Instanced Twigs, Light Voxel Grid & Bend by Weight */
  groveSim?: GroveSimulationConfig;
  aging?: TreeAgingConfig;
}

export interface TreeAgingConfig {
  enabled: boolean;
  /** Master aging slider: 0.0 (Joven) -> 0.5 (Maduro) -> 1.0 (Milenario / Veterano) */
  level: number;
  brokenBranchesRatio?: number;
  knotsDensity?: number;
  barkDeterioration?: number;
  deadwoodTips?: number;
  /** Hanging aerial prop-roots from horizontal limbs (Ficus / Banyan style, 0..1) */
  adventitiousRoots?: number;
}

export type TwigPhyllotaxis = 'alternate' | 'opposite' | 'whorled' | 'pinnate_ash' | 'pine_brush';

export interface GroveSimulationConfig {
  enabled: boolean;
  /** Replace loose individual leaves with pre-assembled curved woody shoot + 8-20 leaves Twig Assets */
  instancedTwigsEnabled: boolean;
  twigLeafCount: number; // 8..20
  twigPhyllotaxis: TwigPhyllotaxis;
  twigScale: number; // 0.6..1.8
  /** Keep inner crown branches (level 0/1 & t < 0.58) completely bare so backlit branch skeleton shows through */
  onlyOnTips?: boolean;
  /** Voxel Light Grid: steer branches toward brighter open sky (0..1) */
  favorBright: number;
  /** Voxel Light Grid: shed foliage or self-prune heavily shaded interior branches (0..1) */
  dropWeak: number;
  /** When true, shaded interior branches keep bare dead wood instead of disappearing completely */
  keepDeadShadedTwigs: boolean;
  /** Biomechanical cantilever droop under foliage weight (0..1) */
  bendByWeight: number;
  /** Upward phototropic lift on young terminal shoots (0..1) */
  shootUpwardLift: number;
}

export interface SelectiveSeedsConfig {
  trunkSeed?: number;
  branchesSeed?: number;
  foliageSeed?: number;
  lockTrunk: boolean;
  lockBranches: boolean;
  lockFoliage: boolean;
}

export interface BranchNodeOverride {
  nodeId: string;
  pruned?: boolean;
  lengthMult?: number;
  radiusMult?: number;
  pitchDeg?: number;
  yawDeg?: number;
  droopDelta?: number;
}

export interface ProceduralBranchNodeInfo {
  nodeId: string;
  level: number;
  label: string;
  startPos: [number, number, number];
  midPos: [number, number, number];
  endPos: [number, number, number];
  radius: number;
  pruned: boolean;
}

export interface LeafCardBakeConfig {
  /** Replace 3D foliage clusters with baked PBR 4-6 tri Leaf Cards (Game LOD) */
  enabled: boolean;
  /** Baked PBR atlas resolution */
  resolution: 256 | 512 | 1024;
  /** 4 tris (crossed dual-plane) or 6 tris (curved arched sprig card) */
  cardTriangles: 4 | 6;
  /** Scale multiplier for baked cards */
  cardScale: number;
  /** Alpha cutout threshold */
  alphaTest: number;
  /** Bake SpeedTree/Unreal-style wind weights (R=Sway, G=Flutter, B=Phase) into exported .GLB */
  exportGlbWindWeights: boolean;
  /** Where to store wind weights on .GLB export */
  windWeightChannel: 'custom_attr' | 'vertex_color';
}

export interface OrganTopologyConfig {
  enabled: boolean;
  /** Curvature-adaptive ring optimization: 0 = uniform rings, 1 = aggressive removal on straight segments */
  curvatureOptimization: number;
  trunkLengthMult: number;
  trunkRadialMult: number;
  branchLengthMult: number;
  branchRadialMult: number;
  twigLengthMult: number;
  twigRadialMult: number;
  foliageDetailMult: number;
}

export interface CurveControlPoint {
  /** Normalized domain 0.0 -> 1.0 (t along limb or parent height) */
  x: number;
  /** Normalized value 0.0 -> 1.0 */
  y: number;
}

export interface SpeedTreeCurvesConfig {
  enabled: boolean;
  /** Profile Curve: Trunk radius taper profile along its own length t (0=base .. 1=apex) */
  trunkRadiusProfile: CurveControlPoint[];
  /** Extra basal trunk widening / buttress flare multiplier (0.0 = normal .. 2.2 = +220% monumental base) */
  basalFlareBoost?: number;
  /** Profile Curve: Branch gravity/droop along branch length (0.5=neutral, <0.5=droop, >0.5=lift) */
  branchGravityProfile: CurveControlPoint[];
  /** Parent Curve: Child branch length multiplier by parent height t (0=bottom .. 1=top) */
  parentLengthCurve: CurveControlPoint[];
  /** Parent Curve: Child branch opening angle multiplier by parent height t (0=bottom .. 1=top) */
  parentAngleCurve: CurveControlPoint[];
}

export type MeshForceShape = 'sphere' | 'dome' | 'box' | 'wall';
export type MeshForceMode = 'attract' | 'repel' | 'prune';

export interface SpatialForcesConfig {
  enabled: boolean;
  /** Permanent directional wind force bending growth along azimuth (0..1) */
  directionalWindStrength: number;
  /** Wind azimuth in degrees (0..360) */
  directionalWindAzimuthDeg: number;
  /** Progressive tip curl / organic hook on branches (-1..1) */
  curlStrength: number;
  /** Helical twist around branch axis (0..1) */
  twistStrength: number;
  /** Phototropism / upward light-seeking force (-1..1) */
  phototropism: number;
  /** Spatial Mesh Force Volume (Topiary Magnet, Repel Obstacle, or Pruning Wall/Dome) */
  meshForceEnabled: boolean;
  meshForceShape: MeshForceShape;
  meshForceMode: MeshForceMode;
  meshForceStrength: number;
  meshForcePosX: number;
  meshForcePosY: number;
  meshForcePosZ: number;
  meshForceRadius: number;
  meshForceShowGizmo: boolean;
}

export type IvyStemShape =
  | 'smooth_cylindrical'
  | 'twisted_braided'
  | 'thorny_tendril'
  | 'ribbon_strap';

export type IvyLeafShape =
  | 'english_ivy_5lobe'
  | 'heart_cordate'
  | 'grape_vine_lobed'
  | 'morning_glory_ivy'
  | 'passionfruit_trilobe'
  | 'jasmine_compound'
  | 'maple_palmate'
  | 'monstera_fenestrated'
  | 'fern_pinna'
  | 'lanceolate_willow'
  | 'ginkgo_fan'
  | 'none';

export type VineFlowerType =
  | 'none'
  | 'wisteria_raceme'
  | 'morning_glory_trumpet'
  | 'climbing_rose_rosette'
  | 'passionflower_corona'
  | 'bougainvillea_bracts'
  | 'jasmine_star_clusters'
  | 'clematis_star_bloom'
  | 'orchid_cascade';

export type IvyOrnamentType =
  | 'none'
  | 'umbel_berries'
  | 'blossom_clusters'
  | 'hanging_wisteria'
  | 'morning_glory_trumpet'
  | 'climbing_rose_rosette'
  | 'passionflower_corona'
  | 'bougainvillea_bracts'
  | 'orchid_cascade'
  | 'spore_lanterns'
  | 'winged_samaras'
  | 'seed_pods'
  | 'thorn_rosettes';

export interface IvySeedPoint {
  /** Local tree-space X coordinate */
  x: number;
  /** Local tree-space Y coordinate */
  y: number;
  /** Local tree-space Z coordinate */
  z: number;
  /** Optional outward surface normal X */
  nx?: number;
  /** Optional outward surface normal Y */
  ny?: number;
  /** Optional outward surface normal Z */
  nz?: number;
}

export interface ClimbingIvyConfig {
  enabled: boolean;
  presetId?: string;
  seedPoints?: IvySeedPoint[];
  seedCount: number;
  climbCanopy: boolean;
  maxIterations: number;
  ivySize: number;
  primaryWeight: number;
  randomWeight: number;
  gravityWeight: number;
  adhesionWeight: number;
  maxAdhesionDist: number;
  branchingProbability: number;
  maxFloatLength: number;
  stemShape: IvyStemShape;
  stemRadius: number;
  leafShape: IvyLeafShape;
  leafProbability: number;
  leafSize: number;
  ornamentType: IvyOrnamentType;
  ornamentDensity: number;
  ornamentSize: number;
  tonalMode: TonalShaderMode;
  barkType: BarkType;
  colorStem: string;
  colorLeafBase: string;
  colorLeafTip: string;
  colorOrnament: string;
  glowIntensity: number;
  glossiness: number;
  iridescence: number;
}

export interface FreehandSplinePoint {
  /** Horizontal offset X relative to tree height (-0.85 .. +0.85) */
  x: number;
  /** Normalized height fraction (0 = ground base .. 1 = trunk apex) */
  y: number;
  /** Horizontal offset Z relative to tree height (-0.85 .. +0.85) */
  z: number;
}

export interface TrimmedPruneSphere {
  /** World-space 3D center X */
  x: number;
  /** World-space 3D center Y */
  y: number;
  /** World-space 3D center Z */
  z: number;
  /** World-space brush radius */
  r: number;
}

export type ProceduralVineStyle =
  | 'climbing_ivy'
  | 'hanging_catenary_lianas'
  | 'strangler_banyan_web'
  | 'flowering_wisteria_vines';

export type HdriEnvironmentId =
  | 'none'
  | 'temperate_forest'
  | 'misty_rainforest'
  | 'golden_desert'
  | 'red_canyon'
  | 'alpine_mountains'
  | 'sunset_mountains'
  | 'coral_seabed'
  | 'abyssal_ocean';

export interface StudioLightingConfig {
  preset: 'studio_day' | 'golden_hour' | 'misty_forest' | 'overcast_soft';
  sunIntensity: number; // 0.5 .. 4.0 (default: 2.4)
  sunElevationDeg: number; // 10 .. 85° (default: 48°)
  sunAzimuthDeg: number; // 0 .. 360° (default: 42°)
  fillBounceIntensity: number; // 0.2 .. 2.2 (default: 1.15 — levanta sombras bajo la copa)
  exposure: number; // 0.6 .. 1.8 (default: 1.15)
}

export const STUDIO_LIGHTING_PRESETS: Record<
  StudioLightingConfig['preset'],
  {
    name: string;
    icon: string;
    desc: string;
    config: StudioLightingConfig;
    skyHex: string;
    groundHex: string;
    sunHex: string;
    rimHex: string;
    /** Fondo de cielo del visor cuando el preset de atmósfera está activo */
    atmosphereBgHex: string;
    /** Color de niebla suave del preset */
    atmosphereFogHex: string;
    /** Densidad de niebla exponencial del preset */
    fogDensity: number;
  }
> = {
  studio_day: {
    name: 'Día Claro',
    icon: '☀️',
    desc: 'Sol cálido 2.4, cielo azul + rebote hierba 1.15, exposición 1.15',
    config: {
      preset: 'studio_day',
      sunIntensity: 2.4,
      sunElevationDeg: 48,
      sunAzimuthDeg: 42,
      fillBounceIntensity: 1.15,
      exposure: 1.15,
    },
    skyHex: '#cfe6ff',
    groundHex: '#6e6448',
    sunHex: '#fff3db',
    rimHex: '#b8dcff',
    atmosphereBgHex: '#9ec4e8',
    atmosphereFogHex: '#b8d6f0',
    fogDensity: 0.008,
  },
  golden_hour: {
    name: 'Hora Dorada',
    icon: '🌅',
    desc: 'Sol rasante 18° naranja dorado (#ffae52), rebote cálido 1.0, exposición 1.22',
    config: {
      preset: 'golden_hour',
      sunIntensity: 2.8,
      sunElevationDeg: 18,
      sunAzimuthDeg: 65,
      fillBounceIntensity: 1.0,
      exposure: 1.22,
    },
    skyHex: '#ffd8a8',
    groundHex: '#8c5836',
    sunHex: '#ffae52',
    rimHex: '#ffc078',
    atmosphereBgHex: '#d99b66',
    atmosphereFogHex: '#e6b27e',
    fogDensity: 0.010,
  },
  misty_forest: {
    name: 'Bosque Brumoso',
    icon: '🌫️',
    desc: 'Luz difusa alta (fill: 1.55), sol suave 1.4, niebla atmosférica sutil',
    config: {
      preset: 'misty_forest',
      sunIntensity: 1.4,
      sunElevationDeg: 55,
      sunAzimuthDeg: 30,
      fillBounceIntensity: 1.55,
      exposure: 1.18,
    },
    skyHex: '#d4e5f7',
    groundHex: '#4d5940',
    sunHex: '#e8f0fe',
    rimHex: '#c0d6ec',
    atmosphereBgHex: '#7d9186',
    atmosphereFogHex: '#94a89d',
    fogDensity: 0.018,
  },
  overcast_soft: {
    name: 'Nublado / Estudio PBR',
    icon: '☁️',
    desc: 'Luz envolvente neutra ideal para inspeccionar texturas y normales sin sombras duras',
    config: {
      preset: 'overcast_soft',
      sunIntensity: 1.2,
      sunElevationDeg: 75,
      sunAzimuthDeg: 45,
      fillBounceIntensity: 1.65,
      exposure: 1.10,
    },
    skyHex: '#e2e8f0',
    groundHex: '#64748b',
    sunHex: '#ffffff',
    rimHex: '#cbd5e1',
    atmosphereBgHex: '#3b424d',
    atmosphereFogHex: '#464f5c',
    fogDensity: 0.006,
  },
};

export interface QualitySettings {
  lightingConfig?: StudioLightingConfig;
  /** Si true, el preset de atmósfera controla scene.background y scene.fog; el fondo manual lo desactiva */
  atmosphereSky?: boolean;
  polygonLod: PolygonLOD;
  meshDensity: number; // Continuous slider from 0.15 (Low-Poly) to 2.20 (Max Organic Vertices)
  meshSmoothLevel?: 0 | 1 | 2; // Curved Phong subdivision smoothing passes (0 = off, 1 = 4x, 2 = 16x)
  shaderQuality: ShaderQuality;
  textureQuality: TextureQuality;
  viewportMode: ViewportShadingMode;
  backgroundColor: string;
  groundColor: string;
  hdriEnvironment?: HdriEnvironmentId;
  hdriBlurriness?: number;
  hdriExposure?: number;
  hdriRotationDeg?: number;
  showGroundDisk: boolean;
  ecosystemBase: EcosystemBaseType;
  ecosystemBaseScale?: number;
  includeBaseInExport?: boolean;
  showGrid: boolean;
  showCompassSolar: boolean;
  shadowsEnabled?: boolean;
  shadowIntensity?: number;
  showDimensions: boolean;
  showScaleRef: boolean;
  autoRotate: boolean;
}

export interface SpeciesPreset {
  id: string;
  name: string;
  scientificName: string;
  category: string;
  description: string;
  params: Partial<TreeParams>;
}

export interface TonalPalettePreset {
  id: string;
  name: string;
  badge: string;
  tonalMode: TonalShaderMode;
  colorTrunk: string;
  colorLeafMain: string;
  colorLeafTip: string;
  colorFlower: string;
  colorAccent: string;
  emissiveIntensity: number;
  iridescenceAmount: number;
  patternScale: number;
  patternContrast: number;
  wetnessGloss: number;
  translucency?: number;
  refractionIOR?: number;
  multiColorEnabled?: boolean;
  multiColorPalette?: string[];
}

export interface BackgroundPreset {
  id: string;
  name: string;
  bg: string;
  ground: string;
}

export interface MeshStats {
  triangles: number;
  vertices: number;
  trunkTriangles: number;
  foliageTriangles: number;
  crownDiameterM: number;
  treeHeightM: number;
  drawCalls: number;
  generationTimeMs: number;
}

export type SculptLimbKind = 'trunk' | 'branch' | 'twig' | 'root';

export interface SculptControlPoint {
  x: number;
  y: number;
  z: number;
}

export type SculptLimbArchetype =
  | 'wood'
  | 'palm'
  | 'bamboo'
  | 'tule_fluted'
  | 'cactus';

export type SculptRootStyle =
  | 'auto'
  | 'buttress_wood'
  | 'palm_fibrous'
  | 'stilt_arch';

export interface SculptBaseContourProfile {
  /** Radial multipliers sampled uniformly around [0, 2*PI) relative to base radius (1.0 = circular) */
  radialProfile: number[];
  /** Optional 2D normalized top-down polygon preview points in [-1..1] */
  previewPolygon?: Array<{ x: number; y: number }>;
  /** Height fraction (0.25..1.0) over which basal silhouette blends into upper trunk */
  blendHeightFrac?: number;
  /** Depth multiplier for lobes & valleys (0.3..1.8) */
  reliefScale?: number;
}

export type SculptLeafShape =
  | Exclude<IvyLeafShape, 'none'>
  | 'conifer_needles'
  | 'conifer_scales'
  | 'broadleaf_oak_lobed'
  | 'broadleaf_ovate'
  | 'palm_pinnate_coconut'
  | 'palm_date_phoenix'
  | 'palm_fan_washingtonia'
  | 'palm_queen_syagrus'
  | 'palm_travelers_ravenala'
  | 'palm_cycad_stiff'
  | 'palm_banana_musa'
  | 'bamboo_culm_spray'
  | 'succulent_rosette_agave';

export interface SculptLimbNode {
  id: string;
  kind: SculptLimbKind;
  parentId: string | null;
  parentT: number;
  level: number;
  points: SculptControlPoint[];
  radiusStart: number;
  radiusEnd: number;
  gnarl: number;
  gravityWeight: number;
  limbArchetype?: SculptLimbArchetype;
  baseContour?: SculptBaseContourProfile;
  barkTypeOverride?: BarkType;
  colorOverride?: string;
  secondaryColorOverride?: string;
  leafShapeOverride?: SculptLeafShape;
  leafTonalModeOverride?: TonalShaderMode;
  leafColorMainOverride?: string;
  leafColorTipOverride?: string;
  allowLeaves?: boolean;
  allowFlowers?: boolean;
  allowSeeds?: boolean;
  allowFruits?: boolean;
}

export type SculptSeedType =
  | 'none'
  | 'winged_samaras'
  | 'pine_cones'
  | 'hanging_pods'
  | 'dandelion_pappus'
  | 'acorns_nuts';

export type SculptFruitType =
  | 'none'
  | 'apple_pome'
  | 'berry_clusters'
  | 'hanging_drupes'
  | 'pomegranate_crowned'
  | 'citrus_globes'
  | 'exotic_lantern_pods';

export interface SculptLeafLayerConfig {
  enabled: boolean;
  shape: SculptLeafShape;
  density: number;
  scale: number;
  colorMain: string;
  colorTip: string;
  variation: number;
  tonalMode: TonalShaderMode;
  translucency: number;
  glossiness: number;
  gravityDroop: number;
  onlyOnTips: boolean;
  minBranchLevel: number;
}

export interface SculptFlowerLayerConfig {
  enabled: boolean;
  type: Exclude<VineFlowerType, 'none'>;
  density: number;
  scale: number;
  colorPetal: string;
  colorCenter: string;
  variation: number;
  tonalMode: TonalShaderMode;
  translucency: number;
  glossiness: number;
  gravityDroop: number;
  minBranchLevel: number;
}

export interface SculptSeedLayerConfig {
  enabled: boolean;
  type: Exclude<SculptSeedType, 'none'>;
  density: number;
  scale: number;
  colorMain: string;
  colorAccent: string;
  variation: number;
  tonalMode: TonalShaderMode;
  glossiness: number;
  gravityDroop: number;
  minBranchLevel: number;
}

export interface SculptFruitLayerConfig {
  enabled: boolean;
  type: Exclude<SculptFruitType, 'none'>;
  density: number;
  scale: number;
  colorMain: string;
  colorHighlight: string;
  variation: number;
  tonalMode: TonalShaderMode;
  translucency: number;
  glossiness: number;
  gravityDroop: number;
  minBranchLevel: number;
}

export interface ManualWoodKnot {
  id: string;
  limbId: string;
  t: number;          // 0..1 position along limb
  angleRad: number;   // 0..2PI radial angle around limb cross-section
  radius: number;     // Scale of knot (0.2..2.0)
  depth: number;      // Cavity/scar crater depth (0..1)
  type?: 'callus_scar' | 'branch_stub' | 'hollow_cavity'; // Tipo anatómico de nudo
  stubLength?: number; // Longitud del tocón o muñón sobresaliente (0..1.5)
}

export interface WoodKnotConfig {
  enabled: boolean;
  density: number;      // 0..1 (automatic knots density)
  size: number;         // 0.2..2.0 (overall knot scale)
  holeDepth: number;    // 0..1 (0 = solid burl bump, 1 = deep dark hollow scar)
  stubLength?: number;  // 0..1 (longitud de tocones / muñones de poda sobresalientes)
  knotType?: 'callus_scar' | 'branch_stub' | 'hollow_cavity';
  manualKnots?: ManualWoodKnot[];
}

export interface VeteranTrunkConfig {
  treeAge?: number;              // 0..1 (0 = joven/esbelto, 0.5 = maduro, 1 = milenario/veterano)
  lenticelsIntensity?: number;   // 0..1 (poros y rayas transversales de intercambio gaseoso)
  fissureDepth?: number;         // 0..1 (grietas y fisuras profundas por engrosamiento de corteza)
  barkPeeling?: number;          // 0..1 (placas o escamas desprendidas exfoliantes)
  defensiveSpines?: number;      // 0..1 (espinas / aguijones cónicos protectores en corteza)
  leafScars?: number;            // 0..1 (cicatrices foliares de inserción de ramas/hojas caídas)
  resinExudation?: number;       // 0..1 (gotas y lágrimas viscosas de resina/savia ámbar)
  adventitiousRoots?: number;    // 0..1 (raicillas aéreas adventicias que brotan del fuste)
  lichenCoverage?: number;       // 0..1 (costras planas o ramificadas de líquenes)
  mossCoverage?: number;         // 0..1 (capas aterciopeladas de musgos y hepáticas basales)
  bracketFungi?: number;         // 0..1 (hongos yesqueros / setas de madera en forma de repisa)
  hollowTrunkCavity?: number;    // 0..1 (ahuecamiento interno / cavidad de madera podrida)
}

export type SurfaceSculptMode = 'add' | 'subtract' | 'smooth' | 'set';

export interface SurfaceSculptStamp {
  id: string;
  limbId: string;
  /** Relative position 0..1 along limb centerline (survives height/thickness/LOD changes!) */
  t: number;
  /** Radial angle 0..2PI in Parallel-Transport frame */
  angleRad: number;
  /** Physical brush radius in meters */
  radiusM: number;
  /** Inner falloff ratio 0.15..0.95 */
  falloff: number;
  mode: SurfaceSculptMode;
  /** Displacement strength (0.05..1.0) */
  strength: number;
}

export interface LocalDetailZone {
  id: string;
  limbId: string;
  t: number;
  angleRad: number;
  radiusM: number;
  /** Subdivision intensity (1..2) */
  level: 1 | 2;
}

export interface CustomSculptTreeConfig {
  limbs: SculptLimbNode[];
  activeLimbArchetype?: SculptLimbArchetype;
  activeBaseContour?: SculptBaseContourProfile | null;
  rootsEnabled: boolean;
  rootStyle?: SculptRootStyle;
  autoRootsCount: number;
  rootBarkType: BarkType;
  rootColor: string;
  rootColorVariation: number;
  rootLength: number;
  rootThickness: number;
  rootDeformation: number;
  trunkBarkType: BarkType;
  trunkColor: string;
  trunkSecondaryColor: string;
  trunkRoughness: number;
  trunkVariation: number;
  branchTaper: number;
  gravityStrength: number;
  windDirectionDeg: number;
  windStaticBend: number;
  autoSubTwigsDensity: number;
  leaves: SculptLeafLayerConfig;
  flowers: SculptFlowerLayerConfig;
  seeds: SculptSeedLayerConfig;
  fruits: SculptFruitLayerConfig;
  knots?: WoodKnotConfig;
  veteranTrunk?: VeteranTrunkConfig;
  /** Non-destructive SpeedTree v9 parametric surface sculpting stamps */
  surfaceSculptStamps?: SurfaceSculptStamp[];
  /** Local painted detail-vertex zones (Paint Feature Vertices) */
  detailZones?: LocalDetailZone[];
  /** Keep sculpted detail zones protected even when switching to Low/Medium LOD */
  preserveSculptInLod?: boolean;
  sourcePresetId?: string;
  sourcePresetName?: string;
}

export interface SpatialBranchCurve {
  id?: string;
  kind?: SculptLimbKind;
  parentIndex?: number;
  points: Array<[number, number, number] | { x: number; y: number; z: number }>;
  rStart: number;
  rEnd: number;
  barkColor?: string;
  gnarl?: number;
}

export interface SpatialFoliageNode {
  pos: [number, number, number] | { x: number; y: number; z: number };
  scale?: number;
  colorMain?: string;
  colorTip?: string;
  clusterType?: 'leaves' | 'flower' | 'fruit' | 'succulent_pad' | 'seed';
}

export interface SpatialPlantBlueprint {
  identifiedName?: string;
  scientificName?: string;
  reasoningSummary?: string;
  branches: SpatialBranchCurve[];
  foliageNodes?: SpatialFoliageNode[];
  leafShape?: SculptLeafShape;
  flowerType?: Exclude<VineFlowerType, 'none'>;
  fruitType?: SculptFruitType;
  seedType?: SculptSeedType;
  barkType?: BarkType;
  tonalMode?: TonalShaderMode;
  colorTrunk?: string;
  colorLeafMain?: string;
  colorLeafTip?: string;
  colorFlower?: string;
  colorAccent?: string;
}
