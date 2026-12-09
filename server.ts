import 'dotenv/config';
import express, { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';

const currentDir =
  typeof __dirname !== 'undefined'
    ? __dirname
    : path.dirname(fileURLToPath(import.meta.url));

function getConfiguredGeminiKey(): { key: string; issue?: string } {
  const raw = String(process.env.GEMINI_API_KEY || '').trim().replace(/^["']|["']$/g, '');
  if (!raw || raw === 'MY_GEMINI_API_KEY') {
    return { key: '', issue: 'Falta configurar GEMINI_API_KEY en .env.' };
  }
  if (raw.includes('...') || raw.length < 20) {
    return {
      key: '',
      issue:
        'GEMINI_API_KEY en .env parece un texto de ejemplo o está incompleta (sin puntos suspensivos "...").',
    };
  }
  return { key: raw };
}

const VALID_KINGDOMS = new Set([
  'flower',
  'succulent_cactus',
  'tree_bonsai',
  'herb_fern_plant',
  'fungus_mushroom',
  'coral_marine',
  'carnivorous_trap',
  'alien_crystal_xeno',
]);

const VALID_ENGINES = new Set([
  'composed_custom',
  'sympodial',
  'monopodial',
  'palm',
  'weeping',
  'cactus',
  'bamboo',
  'rosette',
  'shrub',
  'alien_xenobotany',
  'moss_fungi_rock',
  'aquatic_coral_algae',
]);

const VALID_STEM_STRUCTURES = new Set([
  'herbaceous_curved_stalk',
  'spiral_volute_vine',
  'gnarled_bonsai',
  'thorny_horn_crown',
  'multi_stalk_umbel_colony',
  'sympodial_tree',
  'weeping_willow',
  'rosette_cluster',
  'serpentine_mossy_deadwood',
  'strangler_root_cage',
  'baobab_pachycaul_bottle',
  'mangrove_stilt_arch',
  'dichotomous_dragon_tree',
  'braided_helix_trunks',
  'segmented_bamboo_equisetum',
  'hollow_ancient_snag',
  'creeping_rhizome_runners',
  'scifi_tendril_cradle',
  'scaled_armored_caudex',
  'segmented_siphon_tubes',
  'swollen_ovary_calyx_stem',
  'ebony_fluted_bonsai_arch',
  'caudex_rosette_branch_tree',
  'lepidodendron_scale_pillar',
  'prehistoric_monolith_spire',
  'colossal_tule_buttress_mega_trunk',
]);

const VALID_CANOPY_ELEMENTS = new Set([
  'spherical_bubble_umbel',
  'radiating_floret_head',
  'hanging_bell_cluster',
  'crystal_prism_crown',
  'procedural_lathe_head',
  'moss_velvet_mantle',
  'stem_hugging_leaves',
  'cloud_bonsai_pads',
  'thorn_spur_clusters',
  'custom_leaf_lamina',
  'custom_flower_corolla',
  'custom_fungi_cap',
  'scifi_biolum_plasma_globes',
  'scifi_voronoi_ova_balloons',
  'fenestrated_monstera_leaves',
  'palmate_maple_star_leaves',
  'pinnate_fern_palm_fronds',
  'succulent_fleshy_rosettes',
  'conifer_needle_brushes',
  'lotus_magnolia_corolla_crown',
  'passionflower_filament_corona',
  'heliconia_bract_candelabra',
  'dehiscent_seed_pods_coronas',
  'carnivorous_nepenthes_pitchers',
  'custom_spline_leaf_crown',
  'conical_floral_spike',
  'terraced_pagoda_caps',
  'curled_witchhat_mushroom_cap',
  'spotted_orchid_labellum_corolla',
  'giant_arum_spathe_spadix',
  'toothed_venus_jaw_trap',
  'crater_tentacle_anemone',
  'coral_clavaria_fingers',
  'spiny_fenestrated_pods',
  'perforated_blossom_urn',
  'caladium_heart_leaf_cluster',
  'king_protea_crown',
  'curled_horn_rosette',
  'spiny_crater_dragon_orb',
  'lacy_veil_spiked_mushroom',
  'whorled_calamites_plumes',
  'prehistoric_strap_cycad_crown',
  'photo_sculpted_reconstruction',
]);

const VALID_SYNTH_HEAD_TOPOLOGIES = new Set([
  'spherical_umbel_rays',
  'layered_petal_starburst',
  'hanging_bell_raceme',
  'revolved_lathe_chalice',
  'crystal_spire_cluster',
  'spline_petal_corona',
  'none',
]);

const VALID_SYNTH_TIP_PRIMITIVES = new Set([
  'iridescent_bubble',
  'dewy_droplet',
  'micro_floret_star',
  'cupped_bell_calyx',
  'faceted_crystal_gem',
  'spotted_spore_dome',
  'lanceolate_blade',
  'bryophyte_moss_pad',
  'scifi_plasma_orb',
  'spiked_seed_burr',
  'winged_helicoid_seed',
  'crowned_pomegranate_pod',
  'recurved_thorn_claw',
  'feathery_pappus_plume',
  'sucker_tentacle_cup',
  'granulated_berry_cluster',
  'fuzzy_pom_floret_tuft',
  'none',
]);

const VALID_SYNTH_BASAL_FOLIAGE = new Set([
  'long_grass_blades',
  'broad_rosette_leaves',
  'spiny_succulent_claws',
  'fern_fiddleheads',
  'baby_umbel_sprouts',
  'none',
]);

const VALID_SURFACE_ELEMENTS = new Set([
  'braided_vines',
  'curved_thorns_spines',
  'moss_lichen_bark',
  'smooth_striated',
  'strangler_root_web',
  'rose_hooked_prickles',
  'cactus_areole_spine_bursts',
  'armored_dragon_scales',
  'shelf_fungi_conks',
  'biolum_nodule_pustules',
  'rhomboid_pinecone_scales',
  'fleshy_tubercles_warts',
]);

const VALID_HANGING_ELEMENTS = new Set([
  'curling_tendrils',
  'weeping_filaments',
  'mycelial_fuzz',
  'hanging_pods_berries',
  'none',
  'aerial_root_curtains',
  'winged_samara_seeds',
  'tethered_scifi_lantern_globes',
  'spanish_moss_epiphyte_drapes',
  'thorny_barbed_whips',
]);

const VALID_CACTUS_SUBTYPES = new Set([
  'saguaro',
  'organ_pipe',
  'opuntia',
  'barrel',
  'candelabra',
]);

const VALID_ALIEN_ARCHETYPES = new Set([
  'mega_mushroom_terraced',
  'spiral_fiddlehead_tentacle',
  'carnivorous_pitcher_colony',
  'fenestrated_coral_spire',
  'cracked_ova_cluster',
  'star_flower_caudex',
  'azure_spore_chimneys',
  'sap_fissure_baobab',
  'spiky_mace_sentinel',
  'crimson_coral_plume',
  'biolum_crater_mounds',
  'albino_crystal_palm',
]);

const VALID_MOSS_ARCHETYPES = new Set([
  'velvet_moss_sporophytes',
  'star_moss_polytrichum',
  'sphagnum_bog_pillow',
  'amanita_muscaria_moss',
  'biolum_mycena_colony',
  'turkey_tail_bracket',
  'golden_enoki_cluster',
  'pixie_cup_lichen',
  'morel_sponge_moss',
  'coral_fungus_ramaria',
  'chanterelle_golden_moss',
  'puffball_birds_nest',
]);

const VALID_AQUATIC_ARCHETYPES = new Set([
  'staghorn_acropora',
  'brain_coral_boulder',
  'gorgonian_sea_fan',
  'tube_sponge_cluster',
  'giant_kelp_forest',
  'bull_kelp_whip',
  'sea_anemone_tentacles',
  'plate_montipora_whorl',
  'pillar_organ_pipe_coral',
  'red_seaweed_dulse',
  'bladder_wrack_sargassum',
  'seagrass_posidonia_meadow',
]);

const VALID_CROWN_SHAPES = new Set([
  'spherical',
  'conical',
  'hemispherical',
  'cylindrical',
  'tapered_cylinder',
  'flame',
  'umbrella',
  'inverse_conical',
]);

const VALID_FOLIAGE_TYPES = new Set([
  'ai_custom_element',
  'needles_fascicle',
  'needles_pectinate',
  'needles_radial',
  'needles_scale',
  'needles_rosette',
  'broadleaf_lobed',
  'broadleaf_palmate',
  'broadleaf_ovate',
  'broadleaf_lanceolate',
  'broadleaf_ginkgo',
  'broadleaf_heart',
  'fronds_pinnate',
  'fronds_palmate',
  'fronds_fern',
  'paddle_banana',
  'bamboo_lance',
  'weeping_strands',
  'blossom_clusters',
  'berry_clusters',
  'succulent_rosette',
  'alien_umbrella_caps',
  'alien_pitcher_traps',
  'alien_spore_bulbs',
  'alien_tentacle_coils',
  'none',
]);

const VALID_BARK_TYPES = new Set([
  // 16 PBR Curadas
  'birch_lenticels',
  'amber_peeling_bark',
  'paperbark_melaleuca',
  'exfoliating_plates',
  'bungeana_white_camouflage',
  'plated_conifer',
  'orange_fissure_pine',
  'deep_fissured',
  'ancient_crag_oak',
  'stringybark_cedar',
  'twisted_juniper_fibers',
  'smooth_beech_lichen',
  'lichen_crust_stone',
  'eucalyptus_rainbow',
  'mossy_deadwood',
  'ceiba_spiny_bark',
  // Clásicas / Legacy
  'fissured',
  'pine_plates',
  'birch_paper',
  'smooth_ash',
  'palm_rings',
  'palm_ringed_bark',
  'bamboo_culm',
  'cactus_ribs',
  'fibrous_redwood',
  'cork_oak_quercus',
  'gnarled_olive_burl',
  'dragon_scales_cycad',
  'strangler_vine_lattice',
  'scifi_biolum_veins',
  'volcanic_magma_crust',
  'armored_scale_bark',
  'braided_fibrous_bark',
]);

const VALID_TONAL_MODES = new Set([
  'natural_botanical',
  'bioluminescent_abyss',
  'voronoi_cracked',
  'iridescent_chitin',
  'translucent_jelly',
  'tri_tone_xenogradient',
  'striated_banded',
  'cel_concept_art',
  'spectral_thermal',
  'spotted_orchid_mottled',
  'velvet_spore_dust',
  'veined_vascular_rib',
  'phosphor_mycelial_rim',
  'freckled_polka_spots',
  'jaguar_rosette_mottled',
  'zebra_tiger_stripes',
  'stained_glass_venation',
  'marbled_polychrome_swirl',
  'picotee_rimmed_petal',
  'cosmic_speckled_dust',
  'iridescent_dragon_scales',
  'chlorophyll_variegated',
  'caladium_neon_vein',
  'dalmatian_ink_splatter',
  'rainbow_umbel_spectrum',
  'obsidian_gold_ember_rim',
  'nebula_biolum_crystal',
  'translucent_crystal_glass',
  'biolum_translucent_fungi',
]);

const VALID_ECOSYSTEM_BASES = new Set([
  'auto',
  'temperate_forest',
  'alpine_granite',
  'desert_dunes',
  'mossy_forest_floor',
  'aquatic_reef_seabed',
  'exoplanetary_crater',
  'clean_pedestal',
]);

const VALID_BG_IDS = new Set([
  'dark_studio',
  'abyss_biolum',
  'martian_dusk',
  'sulfur_mist',
  'exo_saltflat',
  'coastal_sky',
  'coral_reef_turquoise',
  'kelp_emerald_depth',
  'abyssal_trench',
  'daylight_arch',
  'pure_white',
]);

const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

function clamp(val: unknown, min: number, max: number, fallback: number): number {
  const num = typeof val === 'number' && Number.isFinite(val) ? val : fallback;
  return Math.min(max, Math.max(min, num));
}

function pickEnum<T extends string>(val: unknown, validSet: Set<string>, fallback: T): T {
  return typeof val === 'string' && validSet.has(val) ? (val as T) : fallback;
}

function sanitizeHex(val: unknown, fallback: string): string {
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (HEX_COLOR_REGEX.test(trimmed)) return trimmed.toLowerCase();
  }
  return fallback;
}

export const BOTANICAL_SYSTEM_PROMPT = `Eres el ARQUITECTO MORFOLÓGICO 3D Y DIRECTOR DE SHADERS de "Arborea Studio Pro".
Tu misión al analizar una imagen (y notas del usuario) es decidir exactamente QUÉ PARTES 3D REUTILIZAR de la biblioteca, QUÉ PARTES NUEVAS ESCULPIR si no existen, QUÉ SHADERS/TEXTURAS Y 5 COLORES APLICAR, y CÓMO ENSAMBLAR TODAS LAS CAPAS para reconstruir fielmente el espécimen.

═══ PROTOCOLO DE DECISIÓN Y ENSAMBLAJE (4 PASOS OBLIGATORIOS) ═══

PASO 1 — PRIORIDAD ABSOLUTA AL PARECIDO VISUAL CON LA IMAGEN (ANTES QUE REUTILIZAR):
- TU OBJETIVO #1 ES QUE EL MODELO 3D SE PAREZCA LO MÁXIMO POSIBLE A LA FOTO EN SILUETA, PROPORCIONES, APERTURA, TEXTURA Y COLORES.
- NO fuerces una pieza existente de la biblioteca si su forma solo se parece "a medias" a la fotografía.
- REGLA DE ORO:
  1. Primero observa la silueta exacta de la fotografía (¿es una copa/urna abombada, una corola de pétalos afilados/rizados, una seta con bordes ondulados, una roseta con puntas curvas, un árbol retorcido?).
  2. Si la forma de la imagen es ÚNICA o NO coincide con >85% de fidelidad con un preset existente, **CREA UNA PARTE NUEVA ESCULPIDA A MEDIDA**:
     • Para cálices, urnas, hongos, bulbos o cuerpos de revolución propios de la foto: usa canopyElement="procedural_lathe_head", synthesizedHeadTopology="revolved_lathe_chalice" y traza "latheProfileRadii" (array de 6 a 8 radios entre 0.08 y 1.15 siguiendo fielmente la silueta de base a cúspide de la imagen).
     • Para pétalos, hojas, brácteas o rosetas con forma propia de la foto: usa canopyElement="custom_spline_leaf_crown", synthesizedHeadTopology="spline_petal_corona" y esculpe "petalContourProfile" (6–8 anchuras), "petalCupping" (0–1), "petalTwistDeg" (-45..45), "petalMarginWave" (0–0.4) y "petalOpenness" (0–1).
  3. Solo reutiliza una pieza existente del catálogo o de la Biblioteca Unificada cuando su geometría 3D YA coincida fielmente con la planta de la fotografía.
- Documenta SIEMPRE en "customElement.aiNewPartsReport" qué partes nuevas esculpiste para lograr el parecido exacto y cuáles reutilizaste (la aplicación guardará automáticamente las partes nuevas en la Biblioteca Unificada).

PASO 2 — ENSAMBLAJE ANATÓMICO (CÓMO MONTAR LA ESPECIE):
Ensambla de forma coherente las 6 capas estructurales + proporciones:
1. ESQUELETO / TALLO ("stemStructure" — 26 opciones) + "params.height", "params.radius", "stemCount", "trunkBentS", "branchSpread":
   - "colossal_tule_buttress_mega_trunk": Mega-tronco colosal ultra ancho de múltiples contrafuertes acanalados fusionados, lupias leñosas y grandes brazos arqueados (Árbol del Tule / Ahuehuete / Secuoya colosal).
   - "lepidodendron_scale_pillar": Pilar escamoso columnar prehistórico con rizomas Stigmaria y copa dicotómica (Lepidodendron/Sigillaria).
   - "prehistoric_monolith_spire": Monolito fúngico columnar acanalado (Prototaxites) o ejes dicotómicos pioneros sin hojas (Cooksonia).
   - "ebony_fluted_bonsai_arch": Arco bonsái acanalado en bucle serpenteante con ramas escalonadas (bonsáis retorcidos de ébano/arce/wisteria).
   - "caudex_rosette_branch_tree": Tronco suculento caudex leñoso con brazos radiales coronados por rosetas (árbol suculento lavanda/Aeonium).
   - "serpentine_mossy_deadwood": Tronco leñoso seco retorcido en S con muñones y musgo (sin hojas planas).
   - "strangler_root_cage": Jaula de raíces aéreas estranguladoras (Ficus/Banyan).
   - "baobab_pachycaul_bottle": Tronco paquicaule abombado en botella (Baobab/Adenium).
   - "mangrove_stilt_arch": Arcos parabólicos de raíces zanco (Manglar/Pandanus).
   - "dichotomous_dragon_tree": Bifurcación dicotómica en paraguas (Drago/Dracaena).
   - "braided_helix_trunks": Troncos múltiples trenzados en hélice.
   - "segmented_bamboo_equisetum": Cañas segmentadas con nudos.
   - "hollow_ancient_snag": Tronco ancestral hueco con contrafuertes.
   - "creeping_rhizome_runners": Rizoma horizontal rastrero.
   - "scifi_tendril_cradle": Cáliz biomecánico de tentáculos que acunan globos Sci-Fi.
   - "herbaceous_curved_stalk": Tallo floral herbáceo único en curva suave.
   - "multi_stalk_umbel_colony": Colonia de múltiples tallos esbeltos curvados (setas, allium, mohos).
   - "sympodial_tree" | "gnarled_bonsai" | "weeping_willow" | "thorny_horn_crown" | "spiral_volute_vine" | "rosette_cluster" | "scaled_armored_caudex" | "segmented_siphon_tubes" | "swollen_ovary_calyx_stem".

2. COPA / FLOR / SETA ("canopyElement" — 42 opciones) + "petalOpenness" (0.0 capullo cerrado → 1.0 flor totalmente abierta), "lobeCount", "padLayers", "cupDepth":
   - "whorled_calamites_plumes": Verticilos anillados escalonados de hojas aciculares + estróbilo apical (Calamites/Asterophyllites/Equiseto).
   - "prehistoric_strap_cycad_crown": Corona prehistórica de largas hojas acintadas (Cordaites/Bjuvia), pompones rígidos (Sigillaria) o conos florales jurásicos (Williamsonia/Cycadeoidea).
   - "caladium_heart_leaf_cluster": Hojas acorazonadas grandes con seno basal y espatas centrales (Caladium/Alocasia).
   - "king_protea_crown": Corona escultórica de brácteas solapadas rodeando domo central (Protea Rey, apertura regulable).
   - "curled_horn_rosette": Roseta suculenta cuyas hojas rematan en cuernos espirales curvos afilados.
   - "spiny_crater_dragon_orb": Orbe esférico espinoso abierto en cráter central lleno de estambres.
   - "lacy_veil_spiked_mushroom": Sombrero fúngico ondulado con púas cónicas y velo de encaje colgante.
   - "spherical_bubble_umbel": Umbela esférica radial de burbujas, gotas o bayas (Allium arcoíris, diente de león).
   - "lotus_magnolia_corolla_crown": Corola multicapa de pétalos cóncavos con estambres (Loto/Magnolia).
   - "passionflower_filament_corona": Corona radial de filamentos bandeados (Pasiflora).
   - "spotted_orchid_labellum_corolla": Orquídea zigomorfa de 5 tépalos y labelo rizado.
   - "giant_arum_spathe_spadix": Espata gigante plisada con alto espádice central (Aro Titán).
   - "toothed_venus_jaw_trap": Trampa carnívora bilobulada dentada (Venus atrapamoscas).
   - "crater_tentacle_anemone": Cráter cóncavo con corona de tentáculos radiales (Aseroe/Anémona).
   - "perforated_blossom_urn": Urna/bulbo hinchado fenestrado con costillas y filamentos.
   - "carnivorous_nepenthes_pitchers": Jarras carnívoras colgantes (Nepenthes).
   - "conical_floral_spike": Espiga floral cónica densa (Kniphofia/Aloe).
   - "terraced_pagoda_caps": Torres escalonadas de discos fúngicos en pagoda.
   - "curled_witchhat_mushroom_cap": Seta cónica con ápice enrollado en espiral y verrugas.
   - "coral_clavaria_fingers": Penacho carnoso ramificado de dedos coralinos.
   - "spiny_fenestrated_pods": Vainas ovoides con ocelos y espinas largas.
   - "succulent_fleshy_rosettes": Roseta suculenta carnosa en Fibonacci (Echeveria/Dálmata).
   - "fenestrated_monstera_leaves" | "palmate_maple_star_leaves" | "pinnate_fern_palm_fronds" | "conifer_needle_brushes" | "heliconia_bract_candelabra" | "dehiscent_seed_pods_coronas" | "radiating_floret_head" | "hanging_bell_cluster" | "crystal_prism_crown" | "moss_velvet_mantle" | "scifi_biolum_plasma_globes" | "scifi_voronoi_ova_balloons" | "custom_fungi_cap" | "custom_flower_corolla" | "custom_leaf_lamina" | "cloud_bonsai_pads" | "thorn_spur_clusters" | "stem_hugging_leaves" | "procedural_lathe_head" | "custom_spline_leaf_crown".

3. SUPERFICIE DE CORTEZA ("surfaceElement" — 12 opciones) + "thornDensity", "thornLength":
   "rhomboid_pinecone_scales" | "fleshy_tubercles_warts" | "strangler_root_web" | "rose_hooked_prickles" | "cactus_areole_spine_bursts" | "armored_dragon_scales" | "shelf_fungi_conks" | "biolum_nodule_pustules" | "braided_vines" | "curved_thorns_spines" | "moss_lichen_bark" | "smooth_striated".

4. COLGANTES ("hangingElement" — 10 opciones) + "filamentCount", "filamentLength":
   "aerial_root_curtains" | "winged_samara_seeds" | "tethered_scifi_lantern_globes" | "spanish_moss_epiphyte_drapes" | "thorny_barbed_whips" | "weeping_filaments" | "curling_tendrils" | "mycelial_fuzz" | "hanging_pods_berries" | "none".

5. PUNTAS Y BASE ("synthesizedTipPrimitive" — 17 opciones + "synthesizedBasalFoliage" — 5 opciones):
   - Puntas: "iridescent_bubble", "dewy_droplet", "micro_floret_star", "cupped_bell_calyx", "faceted_crystal_gem", "spotted_spore_dome", "lanceolate_blade", "bryophyte_moss_pad", "scifi_plasma_orb", "spiked_seed_burr", "winged_helicoid_seed", "crowned_pomegranate_pod", "recurved_thorn_claw", "feathery_pappus_plume", "sucker_tentacle_cup", "granulated_berry_cluster", "fuzzy_pom_floret_tuft", "none".
   - Base: "long_grass_blades", "broad_rosette_leaves", "spiny_succulent_claws", "fern_fiddleheads", "baby_umbel_sprouts", "none".

PASO 3 — TEXTURAS DE CORTEZA, SHADER MULTICOLOR (29 SHADERS) Y PALETA DE 5 COLORES:
NUNCA dejes todo plano en "natural_botanical" si la imagen tiene manchas, motas, venas neón, bordes contrastados, rayas, arcoíris o brillo cósmico. Elige el shader exacto + los 5 hex contrastantes (colorTrunk, colorLeafMain, colorLeafTip, colorFlower, colorAccent) + patternScale (0.8–1.8) + patternContrast (0.65–0.98):
- Corteza ("params.barkType"): prioriza las 16 PBR curadas: "birch_lenticels", "amber_peeling_bark", "paperbark_melaleuca", "exfoliating_plates", "bungeana_white_camouflage", "plated_conifer", "orange_fissure_pine", "deep_fissured", "ancient_crag_oak", "stringybark_cedar", "twisted_juniper_fibers", "smooth_beech_lichen", "lichen_crust_stone", "eucalyptus_rainbow", "mossy_deadwood", "ceiba_spiny_bark" (o "palm_ringed_bark", "bamboo_culm", "cactus_ribs", "fibrous_redwood", "scifi_biolum_veins", "volcanic_magma_crust").
- Shaders ("params.tonalMode" — 29):
  • "translucent_crystal_glass": Cristal translúcido / vidrio botánico con refracción PBR (usa translucency 0.7–0.9, wetnessGloss 0.85).
  • "biolum_translucent_fungi": Setas translúcidas subsuperficiales que respetan el color individual de cada sombrero (usa translucency 0.65–0.85, multiColorEnabled si hay varios colores).
  • "caladium_neon_vein": Hojas con venas radiales brillantes (colorFlower), borde exterior contrastado (colorTip) y pecas (colorAccent).
  • "dalmatian_ink_splatter": Manchas orgánicas de tinta oscura (colorAccent) sobre carne pastel/rosa (colorLeafMain/colorLeafTip).
  • "rainbow_umbel_spectrum": Arcoíris prismático de 4 colores (colorLeafMain → colorLeafTip → colorFlower → colorAccent).
  • "obsidian_gold_ember_rim": Cuerpo volcánico carbón oscuro con bordes y púas en oro fundido.
  • "nebula_biolum_crystal": Cápsula índigo-violeta translúcida con filamentos luminosos internos ámbar/rosa.
  • "freckled_polka_spots": Lunares y pecas bicolores nítidos (Amanita, orquídea punteada, seta).
  • "spotted_orchid_mottled": Ocelos bi-tono de orquídea.
  • "jaguar_rosette_mottled": Anillos oscuros con núcleo luminoso.
  • "zebra_tiger_stripes": Rayas onduladas atigradas de 3 colores.
  • "stained_glass_venation": Vitral celular mosaico con nervaduras oscuras/brillantes.
  • "marbled_polychrome_swirl": Mármol fluido mezclando los 5 colores en remolinos.
  • "picotee_rimmed_petal": Garganta radial cálida + borde exterior picotee contrastado.
  • "cosmic_speckled_dust": Doble lluvia fina de motas/esporas estelares.
  • "iridescent_dragon_scales": Escamas imbricadas multitono iridiscentes.
  • "chlorophyll_variegated": Variegado botánico crema/rosa sobre verde.
  • "veined_vascular_rib" | "velvet_spore_dust" | "phosphor_mycelial_rim" | "bioluminescent_abyss" | "voronoi_cracked" | "iridescent_chitin" | "translucent_jelly" | "tri_tone_xenogradient" | "striated_banded" | "cel_concept_art" | "spectral_thermal" | "natural_botanical".

PASO 4 — COHERENCIA VISUAL Y REGLAS CRÍTICAS (FEW-SHOT):
- Ajusta "petalOpenness" fielmente: 0.0–0.2 si está cerrada/capullo, 0.5–0.7 si es copa semiabierta, 0.85–1.0 si está completamente desplegada.
- Usa las métricas de columnas detectadas ("columnasRamaMax", "tieneHuecosMultiRama"): si hay ≥2 columnas separadas, elige un esqueleto ramificado real (NO un cilindro macizo).
- Ejemplos Few-Shot de mapeo exacto:
  1. Pino / Conífera / Bonsái de pino → stemStructure="gnarled_bonsai" o "sympodial_tree", canopyElement="conifer_needle_brushes", surfaceElement="rhomboid_pinecone_scales", barkType="pine_plates", tonalMode="natural_botanical".
  2. Cactus columnar / Saguaro con brazos → stemStructure="segmented_siphon_tubes" o "thorny_horn_crown", canopyElement="thorn_spur_clusters", surfaceElement="cactus_areole_spine_bursts", barkType="cactus_ribs", tonalMode="veined_vascular_rib".
  3. Orquídea punteada / Phalaenopsis → stemStructure="herbaceous_curved_stalk", canopyElement="spotted_orchid_labellum_corolla", tonalMode="spotted_orchid_mottled", petalOpenness=0.82.
  4. Caladium / Alocasia acorazonada neón → stemStructure="herbaceous_curved_stalk", canopyElement="caladium_heart_leaf_cluster", tonalMode="caladium_neon_vein".
  5. Protea Rey / Flor de brácteas → stemStructure="herbaceous_curved_stalk", canopyElement="king_protea_crown", tonalMode="picotee_rimmed_petal", petalOpenness=0.68.
  6. Seta / Hongo luminoso o con velo → stemStructure="multi_stalk_umbel_colony", canopyElement="lacy_veil_spiked_mushroom" o "custom_fungi_cap", tonalMode="freckled_polka_spots" o "nebula_biolum_crystal".
  7. Tronco retorcido con musgo sin hojas planas → stemStructure="serpentine_mossy_deadwood", canopyElement="moss_velvet_mantle", surfaceElement="moss_lichen_bark", synthesizedTipPrimitive="bryophyte_moss_pad", barkType="mossy_deadwood".
  8. Flor esférica de burbujas iridiscentes → stemStructure="herbaceous_curved_stalk", canopyElement="spherical_bubble_umbel", synthesizedHeadTopology="spherical_umbel_rays", synthesizedTipPrimitive="iridescent_bubble", synthesizedBasalFoliage="long_grass_blades".`;

const PLANT_DESIGN_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    kingdom: { type: Type.STRING, enum: Array.from(VALID_KINGDOMS) },
    subfamily: { type: Type.STRING },
    identifiedName: { type: Type.STRING },
    scientificName: { type: Type.STRING },
    reasoningSummary: { type: Type.STRING },
    recommendedBase: { type: Type.STRING, enum: Array.from(VALID_ECOSYSTEM_BASES) },
    recommendedBg: { type: Type.STRING, enum: Array.from(VALID_BG_IDS) },
    branches: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          kind: { type: Type.STRING },
          parentIndex: { type: Type.INTEGER },
          points: {
            type: Type.ARRAY,
            items: {
              type: Type.ARRAY,
              items: { type: Type.NUMBER },
            },
          },
          rStart: { type: Type.NUMBER },
          rEnd: { type: Type.NUMBER },
          barkColor: { type: Type.STRING },
        },
      },
    },
    foliageNodes: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          pos: {
            type: Type.ARRAY,
            items: { type: Type.NUMBER },
          },
          scale: { type: Type.NUMBER },
          colorMain: { type: Type.STRING },
          colorTip: { type: Type.STRING },
          clusterType: { type: Type.STRING },
        },
      },
    },
    customElement: {
      type: Type.OBJECT,
      properties: {
        name: { type: Type.STRING },
        stemStructure: { type: Type.STRING, enum: Array.from(VALID_STEM_STRUCTURES) },
        canopyElement: { type: Type.STRING, enum: Array.from(VALID_CANOPY_ELEMENTS) },
        surfaceElement: { type: Type.STRING, enum: Array.from(VALID_SURFACE_ELEMENTS) },
        hangingElement: { type: Type.STRING, enum: Array.from(VALID_HANGING_ELEMENTS) },
        synthesizedHeadTopology: {
          type: Type.STRING,
          enum: Array.from(VALID_SYNTH_HEAD_TOPOLOGIES),
        },
        synthesizedTipPrimitive: {
          type: Type.STRING,
          enum: Array.from(VALID_SYNTH_TIP_PRIMITIVES),
        },
        synthesizedBasalFoliage: {
          type: Type.STRING,
          enum: Array.from(VALID_SYNTH_BASAL_FOLIAGE),
        },
        umbelRayCount: { type: Type.INTEGER },
        umbelSphereRatio: { type: Type.NUMBER },
        tipBubbleScale: { type: Type.NUMBER },
        basalLeafCount: { type: Type.INTEGER },
        basalLeafLength: { type: Type.NUMBER },
        iridescentShift: { type: Type.NUMBER },
        latheProfileRadii: {
          type: Type.ARRAY,
          items: { type: Type.NUMBER },
        },
        petalContourProfile: {
          type: Type.ARRAY,
          items: { type: Type.NUMBER },
        },
        petalCupping: { type: Type.NUMBER },
        petalTwistDeg: { type: Type.NUMBER },
        petalMarginWave: { type: Type.NUMBER },
        aiNewPartsReport: { type: Type.STRING },
        spiralTurns: { type: Type.NUMBER },
        spiralArms: { type: Type.INTEGER },
        thornDensity: { type: Type.NUMBER },
        thornLength: { type: Type.NUMBER },
        filamentCount: { type: Type.INTEGER },
        filamentLength: { type: Type.NUMBER },
        padLayers: { type: Type.INTEGER },
        lobeCount: { type: Type.INTEGER },
        cupDepth: { type: Type.NUMBER },
        stemCount: { type: Type.INTEGER },
        trunkBentS: { type: Type.NUMBER },
        branchSpread: { type: Type.NUMBER },
        branchDroop: { type: Type.NUMBER },
        capDomeHeight: { type: Type.NUMBER },
        capSpotDensity: { type: Type.NUMBER },
        gillCount: { type: Type.INTEGER },
        petalOpenness: { type: Type.NUMBER },
        leafSerration: { type: Type.NUMBER },
      },
      required: [
        'name',
        'stemStructure',
        'canopyElement',
        'surfaceElement',
        'hangingElement',
        'synthesizedHeadTopology',
        'synthesizedTipPrimitive',
        'synthesizedBasalFoliage',
        'umbelRayCount',
        'iridescentShift',
        'aiNewPartsReport',
      ],
    },
    params: {
      type: Type.OBJECT,
      properties: {
        engine: { type: Type.STRING, enum: Array.from(VALID_ENGINES) },
        crownShape: { type: Type.STRING, enum: Array.from(VALID_CROWN_SHAPES) },
        foliageType: { type: Type.STRING, enum: Array.from(VALID_FOLIAGE_TYPES) },
        barkType: { type: Type.STRING, enum: Array.from(VALID_BARK_TYPES) },
        tonalMode: { type: Type.STRING, enum: Array.from(VALID_TONAL_MODES) },
        height: { type: Type.NUMBER },
        radius: { type: Type.NUMBER },
        gnarl: { type: Type.NUMBER },
        leafScale: { type: Type.NUMBER },
        leafDensity: { type: Type.INTEGER },
        showRoots: { type: Type.BOOLEAN },
        colorTrunk: { type: Type.STRING },
        colorLeafMain: { type: Type.STRING },
        colorLeafTip: { type: Type.STRING },
        colorFlower: { type: Type.STRING },
        colorAccent: { type: Type.STRING },
        emissiveIntensity: { type: Type.NUMBER },
        iridescenceAmount: { type: Type.NUMBER },
        patternScale: { type: Type.NUMBER },
        patternContrast: { type: Type.NUMBER },
        wetnessGloss: { type: Type.NUMBER },
        translucency: { type: Type.NUMBER },
        refractionIOR: { type: Type.NUMBER },
        multiColorEnabled: { type: Type.BOOLEAN },
        multiColorPalette: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
      },
      required: [
        'height',
        'radius',
        'gnarl',
        'leafScale',
        'leafDensity',
        'colorTrunk',
        'colorLeafMain',
        'colorLeafTip',
        'colorFlower',
      ],
    },
  },
  required: [
    'kingdom',
    'identifiedName',
    'scientificName',
    'reasoningSummary',
    'recommendedBase',
    'recommendedBg',
    'customElement',
    'params',
  ],
};

function isDesaturatedOrBeigeHex(hex: string): boolean {
  if (!HEX_COLOR_REGEX.test(hex)) return true;
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  const s = max === min ? 0 : l > 0.5 ? d / (2 - max - min) : d / (max + min);
  return s < 0.32 || (l > 0.72 && s < 0.48);
}

function sanitizeAiPayload(raw: any, visionFeatures?: any) {
  const p = raw?.params && typeof raw.params === 'object' ? raw.params : {};
  const ce = raw?.customElement && typeof raw.customElement === 'object' ? raw.customElement : {};
  const vf = visionFeatures || {};

  // Combine all text emitted by the AI (name, scientificName, reasoningSummary, customElement.name, aiNewPartsReport)
  // so that even if a local or cloud model describes a new part in text without setting the new enum, we bridge it automatically!
  const combinedAiText = [
    raw?.identifiedName,
    raw?.scientificName,
    raw?.reasoningSummary,
    ce?.name,
    ce?.aiNewPartsReport,
  ]
    .filter((x) => typeof x === 'string')
    .join(' ')
    .toLowerCase();

  const mentionsBubbleUmbel =
    combinedAiText.includes('burbuja') ||
    combinedAiText.includes('bubble') ||
    combinedAiText.includes('sphaer') ||
    combinedAiText.includes('diente de le') ||
    combinedAiText.includes('dandelion') ||
    combinedAiText.includes('allium') ||
    (combinedAiText.includes('iridisc') &&
      (combinedAiText.includes('umbela') ||
        combinedAiText.includes('rocío') ||
        combinedAiText.includes('gota') ||
        combinedAiText.includes('vitre')));

  const mentionsHangingBells =
    !mentionsBubbleUmbel &&
    (combinedAiText.includes('campana') ||
      combinedAiText.includes('farol') ||
      combinedAiText.includes('campanula') ||
      combinedAiText.includes('brugmansia'));

  const mentionsStarburstFloret =
    !mentionsBubbleUmbel &&
    !mentionsHangingBells &&
    (combinedAiText.includes('protea') ||
      combinedAiText.includes('girasol') ||
      combinedAiText.includes('aster') ||
      combinedAiText.includes('crisantemo') ||
      combinedAiText.includes('dalia') ||
      combinedAiText.includes('estrella'));

  const mentionsCrystalCrown =
    !mentionsBubbleUmbel &&
    (combinedAiText.includes('cristal') ||
      combinedAiText.includes('cuarzo') ||
      combinedAiText.includes('prisma') ||
      combinedAiText.includes('mineral'));

  const mentionsChalicePitcher =
    !mentionsBubbleUmbel &&
    (combinedAiText.includes('jarra') ||
      combinedAiText.includes('nepenthes') ||
      combinedAiText.includes('odre') ||
      combinedAiText.includes('urna') ||
      combinedAiText.includes('cáliz') ||
      combinedAiText.includes('caliz'));

  const mentionsMossyDeadwoodTrunk =
    !mentionsBubbleUmbel &&
    (combinedAiText.includes('tronco') ||
      combinedAiText.includes('lignum') ||
      combinedAiText.includes('madera') ||
      combinedAiText.includes('muñon') ||
      combinedAiText.includes('munon')) &&
    (combinedAiText.includes('musgo') ||
      combinedAiText.includes('bryophyt') ||
      combinedAiText.includes('retorcid')) &&
    !combinedAiText.includes('bonsai') &&
    !combinedAiText.includes('bonsái');

  const mentionsSciFiGlobe =
    !mentionsBubbleUmbel &&
    (combinedAiText.includes('sci-fi') ||
      combinedAiText.includes('scifi') ||
      combinedAiText.includes('plasma') ||
      combinedAiText.includes('voronoi') ||
      combinedAiText.includes('globo') ||
      combinedAiText.includes('orbe') ||
      combinedAiText.includes('xenobot'));

  const mentionsStranglerRoots =
    combinedAiText.includes('estrangul') ||
    combinedAiText.includes('banyan') ||
    combinedAiText.includes('ficus') ||
    combinedAiText.includes('raíces aéreas') ||
    combinedAiText.includes('raices aereas');

  const mentionsLotusOrCorona =
    !mentionsBubbleUmbel &&
    (combinedAiText.includes('pasiflora') ||
      combinedAiText.includes('passion') ||
      combinedAiText.includes('magnolia') ||
      combinedAiText.includes('loto imperial'));

  const mentionsSeedPods =
    combinedAiText.includes('semilla') ||
    combinedAiText.includes('cápsula') ||
    combinedAiText.includes('capsula') ||
    combinedAiText.includes('sámara') ||
    combinedAiText.includes('samara') ||
    combinedAiText.includes('adormidera') ||
    combinedAiText.includes('granada');

  const hasValidStem =
    typeof ce.stemStructure === 'string' && VALID_STEM_STRUCTURES.has(ce.stemStructure);
  const hasValidCanopy =
    typeof ce.canopyElement === 'string' && VALID_CANOPY_ELEMENTS.has(ce.canopyElement);

  const mentionsMushroomEarly =
    combinedAiText.includes('seta') ||
    combinedAiText.includes('hongo') ||
    combinedAiText.includes('mushroom') ||
    combinedAiText.includes('amanita') ||
    combinedAiText.includes('fungi') ||
    combinedAiText.includes('micel');
  const mentionsFlower =
    combinedAiText.includes('flor') ||
    combinedAiText.includes('flower') ||
    combinedAiText.includes('orqu') ||
    combinedAiText.includes('orchid') ||
    combinedAiText.includes('rosa') ||
    combinedAiText.includes('loto') ||
    combinedAiText.includes('lotus') ||
    combinedAiText.includes('magnolia') ||
    combinedAiText.includes('protea') ||
    combinedAiText.includes('heliconia') ||
    combinedAiText.includes('tulip') ||
    combinedAiText.includes('lirio');
  const mentionsFernOrHerb =
    combinedAiText.includes('helecho') ||
    combinedAiText.includes('fern') ||
    combinedAiText.includes('palmera') ||
    combinedAiText.includes('monstera') ||
    combinedAiText.includes('caladium') ||
    combinedAiText.includes('bambú') ||
    combinedAiText.includes('bambu');
  const mentionsCoral =
    combinedAiText.includes('coral') ||
    combinedAiText.includes('anémona') ||
    combinedAiText.includes('anemona') ||
    combinedAiText.includes('arrecife') ||
    combinedAiText.includes('esponja');
  const mentionsSucculent =
    combinedAiText.includes('suculent') ||
    combinedAiText.includes('cactus') ||
    combinedAiText.includes('agave') ||
    combinedAiText.includes('aloe') ||
    combinedAiText.includes('echeveria') ||
    combinedAiText.includes('caudex');
  const mentionsCarnivorous =
    combinedAiText.includes('carnívora') ||
    combinedAiText.includes('carnivora') ||
    combinedAiText.includes('venus') ||
    combinedAiText.includes('nepenthes') ||
    combinedAiText.includes('drosera');
  const mentionsBonsaiOrTree =
    combinedAiText.includes('bonsái') ||
    combinedAiText.includes('bonsai') ||
    combinedAiText.includes('árbol') ||
    combinedAiText.includes('arbol') ||
    combinedAiText.includes('pino') ||
    combinedAiText.includes('arce') ||
    combinedAiText.includes('roble') ||
    combinedAiText.includes('sauce');

  let stemStructure = pickEnum<string>(
    ce.stemStructure,
    VALID_STEM_STRUCTURES,
    mentionsMossyDeadwoodTrunk
      ? 'serpentine_mossy_deadwood'
      : mentionsMushroomEarly
      ? 'multi_stalk_umbel_colony'
      : mentionsSucculent
      ? 'rosette_cluster'
      : mentionsCoral
      ? 'dichotomous_dragon_tree'
      : mentionsBubbleUmbel
      ? 'herbaceous_curved_stalk'
      : mentionsSciFiGlobe
      ? 'scifi_tendril_cradle'
      : mentionsStranglerRoots
      ? 'strangler_root_cage'
      : mentionsBonsaiOrTree
      ? 'gnarled_bonsai'
      : 'herbaceous_curved_stalk'
  );

  let canopyElement = pickEnum<string>(
    ce.canopyElement,
    VALID_CANOPY_ELEMENTS,
    mentionsMossyDeadwoodTrunk
      ? 'moss_velvet_mantle'
      : mentionsBubbleUmbel
      ? 'spherical_bubble_umbel'
      : mentionsSciFiGlobe
      ? 'scifi_biolum_plasma_globes'
      : mentionsMushroomEarly
      ? 'custom_fungi_cap'
      : mentionsFlower
      ? 'lotus_magnolia_corolla_crown'
      : mentionsFernOrHerb
      ? 'pinnate_fern_palm_fronds'
      : mentionsCoral
      ? 'coral_clavaria_fingers'
      : mentionsSucculent
      ? 'succulent_fleshy_rosettes'
      : mentionsCarnivorous
      ? 'toothed_venus_jaw_trap'
      : mentionsLotusOrCorona
      ? 'lotus_magnolia_corolla_crown'
      : mentionsSeedPods
      ? 'dehiscent_seed_pods_coronas'
      : mentionsHangingBells
      ? 'hanging_bell_cluster'
      : mentionsStarburstFloret
      ? 'radiating_floret_head'
      : mentionsCrystalCrown
      ? 'crystal_prism_crown'
      : mentionsChalicePitcher
      ? 'carnivorous_nepenthes_pitchers'
      : stemStructure === 'multi_stalk_umbel_colony'
      ? 'custom_fungi_cap'
      : stemStructure === 'spiral_volute_vine'
      ? 'stem_hugging_leaves'
      : stemStructure === 'thorny_horn_crown'
      ? 'thorn_spur_clusters'
      : stemStructure === 'sympodial_tree' || stemStructure === 'weeping_willow'
      ? 'custom_leaf_lamina'
      : mentionsBonsaiOrTree
      ? 'cloud_bonsai_pads'
      : 'custom_leaf_lamina'
  );

  // Only apply semantic fallback repairs if the AI omitted/failed a valid enum
  if (!hasValidCanopy) {
    if (mentionsMossyDeadwoodTrunk) {
      if (!hasValidStem) stemStructure = 'serpentine_mossy_deadwood';
      canopyElement = 'moss_velvet_mantle';
    } else if (mentionsBubbleUmbel) {
      canopyElement = 'spherical_bubble_umbel';
      if (!hasValidStem) stemStructure = 'herbaceous_curved_stalk';
    }
  }

  // ── GEOMETRIC SELF-VALIDATION: Catch clear botanical mismatches between AI text & enum ──
  const mentionsConiferPine =
    combinedAiText.includes('pino') ||
    combinedAiText.includes('pine') ||
    combinedAiText.includes('conífer') ||
    combinedAiText.includes('conifer') ||
    combinedAiText.includes('abeto') ||
    combinedAiText.includes('cedro') ||
    combinedAiText.includes('cipr');
  const mentionsCactus =
    combinedAiText.includes('cactus') ||
    combinedAiText.includes('saguaro') ||
    combinedAiText.includes('cactác') ||
    combinedAiText.includes('cactac') ||
    combinedAiText.includes('nopal') ||
    combinedAiText.includes('espinoso columnar');
  const mentionsCaladium =
    combinedAiText.includes('caladium') ||
    combinedAiText.includes('alocasia') ||
    combinedAiText.includes('corazón de jesús') ||
    combinedAiText.includes('oreja de elefante');
  const mentionsProtea =
    combinedAiText.includes('protea') || combinedAiText.includes('king protea');
  const mentionsOrchid =
    combinedAiText.includes('orquídea') ||
    combinedAiText.includes('orquidea') ||
    combinedAiText.includes('orchid') ||
    combinedAiText.includes('phalaenopsis');
  const mentionsMushroom =
    combinedAiText.includes('seta') ||
    combinedAiText.includes('hongo') ||
    combinedAiText.includes('mushroom') ||
    combinedAiText.includes('amanita') ||
    combinedAiText.includes('fungi') ||
    combinedAiText.includes('micelio');

  const mentionsCoralSpires =
    combinedAiText.includes('coral') ||
    combinedAiText.includes('porites') ||
    combinedAiText.includes('clavaria') ||
    combinedAiText.includes('dedos') ||
    combinedAiText.includes('torre') ||
    combinedAiText.includes('arrecife');
  const mentionsAnemone =
    !mentionsCoralSpires &&
    (combinedAiText.includes('anémona') ||
      combinedAiText.includes('anemona') ||
      combinedAiText.includes('anemone') ||
      combinedAiText.includes('aseroe'));

  const isGenericCanopyChoice =
    canopyElement === 'custom_leaf_lamina' ||
    canopyElement === 'custom_flower_corolla' ||
    canopyElement === 'cloud_bonsai_pads';

  if (mentionsConiferPine && isGenericCanopyChoice) {
    canopyElement = 'conifer_needle_brushes';
  } else if (mentionsCactus && (isGenericCanopyChoice || canopyElement === 'succulent_fleshy_rosettes')) {
    canopyElement = 'thorn_spur_clusters';
    if (!hasValidStem || stemStructure === 'gnarled_bonsai') {
      stemStructure = 'segmented_siphon_tubes';
    }
  } else if (mentionsAnemone && isGenericCanopyChoice) {
    canopyElement = 'crater_tentacle_anemone';
  } else if (mentionsCoralSpires && isGenericCanopyChoice) {
    canopyElement = 'coral_clavaria_fingers';
  } else if (mentionsCaladium && isGenericCanopyChoice) {
    canopyElement = 'caladium_heart_leaf_cluster';
  } else if (mentionsProtea && (isGenericCanopyChoice || canopyElement === 'radiating_floret_head')) {
    canopyElement = 'king_protea_crown';
  } else if (mentionsOrchid && isGenericCanopyChoice) {
    canopyElement = 'spotted_orchid_labellum_corolla';
  } else if (mentionsMushroom && isGenericCanopyChoice) {
    canopyElement = 'custom_fungi_cap';
    if (!hasValidStem || stemStructure === 'gnarled_bonsai') {
      stemStructure = 'multi_stalk_umbel_colony';
    }
  }

  const synthesizedHeadTopology = pickEnum<string>(
    ce.synthesizedHeadTopology,
    VALID_SYNTH_HEAD_TOPOLOGIES,
    canopyElement === 'moss_velvet_mantle'
      ? 'none'
      : canopyElement === 'spherical_bubble_umbel'
      ? 'spherical_umbel_rays'
      : canopyElement === 'radiating_floret_head'
      ? 'layered_petal_starburst'
      : canopyElement === 'hanging_bell_cluster'
      ? 'hanging_bell_raceme'
      : canopyElement === 'crystal_prism_crown'
      ? 'crystal_spire_cluster'
      : canopyElement === 'procedural_lathe_head'
      ? 'revolved_lathe_chalice'
      : canopyElement === 'custom_spline_leaf_crown'
      ? 'spline_petal_corona'
      : 'none'
  );

  const synthesizedTipPrimitive = pickEnum<string>(
    ce.synthesizedTipPrimitive,
    VALID_SYNTH_TIP_PRIMITIVES,
    canopyElement === 'moss_velvet_mantle'
      ? 'bryophyte_moss_pad'
      : canopyElement === 'spherical_bubble_umbel'
      ? 'iridescent_bubble'
      : canopyElement === 'scifi_biolum_plasma_globes' || canopyElement === 'scifi_voronoi_ova_balloons'
      ? 'scifi_plasma_orb'
      : canopyElement === 'dehiscent_seed_pods_coronas'
      ? 'crowned_pomegranate_pod'
      : canopyElement === 'hanging_bell_cluster'
      ? 'cupped_bell_calyx'
      : canopyElement === 'crystal_prism_crown'
      ? 'faceted_crystal_gem'
      : canopyElement === 'radiating_floret_head'
      ? 'micro_floret_star'
      : 'none'
  );

  const synthesizedBasalFoliage = pickEnum<string>(
    ce.synthesizedBasalFoliage,
    VALID_SYNTH_BASAL_FOLIAGE,
    canopyElement === 'moss_velvet_mantle' ||
    canopyElement === 'crater_tentacle_anemone' ||
    canopyElement === 'coral_clavaria_fingers' ||
    canopyElement === 'perforated_blossom_urn'
      ? 'none'
      : stemStructure === 'herbaceous_curved_stalk' || canopyElement === 'spherical_bubble_umbel'
      ? 'long_grass_blades'
      : stemStructure === 'multi_stalk_umbel_colony'
      ? 'baby_umbel_sprouts'
      : 'none'
  );

  const surfaceElement = pickEnum<string>(
    ce.surfaceElement,
    VALID_SURFACE_ELEMENTS,
    mentionsCactus
      ? 'cactus_areole_spine_bursts'
      : canopyElement === 'moss_velvet_mantle'
      ? 'moss_lichen_bark'
      : stemStructure === 'strangler_root_cage'
      ? 'strangler_root_web'
      : stemStructure === 'scifi_tendril_cradle'
      ? 'biolum_nodule_pustules'
      : stemStructure === 'herbaceous_curved_stalk' || stemStructure === 'multi_stalk_umbel_colony'
      ? 'smooth_striated'
      : stemStructure === 'spiral_volute_vine'
      ? 'braided_vines'
      : stemStructure === 'thorny_horn_crown'
      ? 'curved_thorns_spines'
      : 'moss_lichen_bark'
  );

  const hangingElement = pickEnum<string>(
    ce.hangingElement,
    VALID_HANGING_ELEMENTS,
    canopyElement === 'moss_velvet_mantle'
      ? 'mycelial_fuzz'
      : canopyElement === 'spherical_bubble_umbel'
      ? 'none'
      : stemStructure === 'strangler_root_cage'
      ? 'aerial_root_curtains'
      : stemStructure === 'scifi_tendril_cradle'
      ? 'tethered_scifi_lantern_globes'
      : stemStructure === 'multi_stalk_umbel_colony'
      ? 'weeping_filaments'
      : stemStructure === 'spiral_volute_vine'
      ? 'curling_tendrils'
      : stemStructure === 'gnarled_bonsai' || stemStructure === 'weeping_willow'
      ? 'weeping_filaments'
      : 'none'
  );

  const rawLatheRadii = Array.isArray(ce.latheProfileRadii)
    ? ce.latheProfileRadii.map((n: any) => clamp(Number(n), 0.08, 1.35, 0.5)).slice(0, 8)
    : [0.16, 0.68, 0.88, 0.56, 0.78, 0.92];

  const rawPetalContour = Array.isArray(ce.petalContourProfile)
    ? ce.petalContourProfile.map((n: any) => clamp(Number(n), 0.02, 1.45, 0.5)).slice(0, 8)
    : [0.14, 0.62, 0.98, 0.72, 0.94, 0.42, 0.08];

  const defaultNewPartsReport =
    canopyElement === 'moss_velvet_mantle'
      ? 'Síntesis 3D de nuevas partes: 1) Tronco de madera envejecida en doble curva S serpentina con fibras helicoidales, 2) Muñones leñosos apicales y laterales desgastados sin hojas planas, 3) Manto de cojines y micro-filamentos de musgo briófito verde adheridos a las crestas de la corteza.'
      : canopyElement === 'spherical_bubble_umbel'
      ? 'Síntesis 3D de nuevas partes: 1) Tallo herbáceo verde estriado en curva S, 2) Hojas basales largas acanaladas + hojas caulinares abrazadoras, 3) Umbela esférica 3D de filamentos radiales con burbujas vítreas iridiscentes multicolor y micro-gotas de rocío.'
      : canopyElement === 'scifi_biolum_plasma_globes' || canopyElement === 'scifi_voronoi_ova_balloons'
      ? 'Síntesis 3D de nuevas partes: Cáliz biomecánico de tentáculos sosteniendo globos de plasma bioluminiscentes con anillos orbitales y faroles colgantes.'
      : canopyElement === 'radiating_floret_head'
      ? 'Síntesis 3D de nuevas partes: Cabezuela floral compuesta con disco central abombado de micro-flósculos y doble corona de pétalos radiales.'
      : canopyElement === 'hanging_bell_cluster'
      ? 'Síntesis 3D de nuevas partes: Racimo péndulo de cálices acampanados 3D con pistilos luminiscentes internos.'
      : canopyElement === 'crystal_prism_crown'
      ? 'Síntesis 3D de nuevas partes: Corona geoda de prismas hexagonales biselados con refracción iridiscente.'
      : canopyElement === 'procedural_lathe_head'
      ? 'Síntesis 3D de nuevas partes: Cáliz/urna esculpido por revolución a medida con estambres emergentes.'
      : canopyElement === 'custom_spline_leaf_crown'
      ? 'Síntesis 3D de nuevas partes: Corona/hojas de contorno libre esculpidas por curva Spline 3D con acopamiento, torsión y ondulado marginal.'
      : 'Combinación anatómica 3D soldada de tronco, corteza, copa modular y elementos colgantes.';

  const customElement = {
    id: `elem_ai_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    name:
      typeof ce.name === 'string' && ce.name.trim()
        ? ce.name.trim().slice(0, 75)
        : typeof raw?.identifiedName === 'string' && raw.identifiedName.trim()
        ? `Elemento: ${raw.identifiedName.trim().slice(0, 55)}`
        : 'Elemento Sintetizado IA',
    scientificName:
      typeof raw?.scientificName === 'string' && raw.scientificName.trim()
        ? raw.scientificName.trim().slice(0, 75)
        : 'Botanica composita sp.',
    description:
      typeof raw?.reasoningSummary === 'string' && raw.reasoningSummary.trim()
        ? raw.reasoningSummary.trim().slice(0, 220)
        : defaultNewPartsReport,
    createdAt: Date.now(),
    stemStructure,
    canopyElement,
    surfaceElement,
    hangingElement,
    synthesizedHeadTopology,
    synthesizedTipPrimitive,
    synthesizedBasalFoliage,
    umbelRayCount: Math.round(
      clamp(
        ce.umbelRayCount,
        16,
        110,
        canopyElement === 'spherical_bubble_umbel' ? 74 : 36
      )
    ),
    umbelSphereRatio: clamp(
      ce.umbelSphereRatio,
      0.35,
      1.0,
      canopyElement === 'spherical_bubble_umbel' ? 0.88 : 0.65
    ),
    tipBubbleScale: clamp(
      ce.tipBubbleScale,
      0.35,
      2.2,
      canopyElement === 'spherical_bubble_umbel' ? 1.08 : 1.0
    ),
    basalLeafCount: Math.round(
      clamp(
        ce.basalLeafCount,
        0,
        30,
        synthesizedBasalFoliage === 'long_grass_blades' ? 18 : 12
      )
    ),
    basalLeafLength: clamp(ce.basalLeafLength, 0.35, 2.0, 1.05),
    iridescentShift: clamp(
      ce.iridescentShift,
      0.0,
      1.0,
      canopyElement === 'spherical_bubble_umbel' || combinedAiText.includes('iridisc')
        ? 0.92
        : vf.iridescentScore || 0.25
    ),
    latheProfileRadii: rawLatheRadii.length >= 4 ? rawLatheRadii : [0.16, 0.68, 0.88, 0.56, 0.78, 0.92],
    petalContourProfile:
      rawPetalContour.length >= 4 ? rawPetalContour : [0.14, 0.62, 0.98, 0.72, 0.94, 0.42, 0.08],
    petalCupping: clamp(ce.petalCupping, -0.65, 0.95, 0.38),
    petalTwistDeg: clamp(ce.petalTwistDeg, 0, 95, 14),
    petalMarginWave: clamp(ce.petalMarginWave, 0, 0.5, 0.16),
    aiNewPartsReport:
      typeof ce.aiNewPartsReport === 'string' && ce.aiNewPartsReport.trim()
        ? ce.aiNewPartsReport.trim().slice(0, 280)
        : defaultNewPartsReport,
    lobeCount: Math.round(clamp(ce.lobeCount, 1, 14, 7)),
    cupDepth: clamp(ce.cupDepth, 0, 1, canopyElement === 'custom_flower_corolla' ? 0.65 : 0.45),
    spiralTurns: clamp(ce.spiralTurns, 0.5, 3.0, 1.35),
    spiralArms: Math.round(
      clamp(
        ce.spiralArms,
        1,
        14,
        stemStructure === 'herbaceous_curved_stalk' ||
          (canopyElement === 'custom_flower_corolla' && stemStructure === 'gnarled_bonsai')
          ? 1
          : stemStructure === 'multi_stalk_umbel_colony'
          ? 8
          : stemStructure === 'thorny_horn_crown'
          ? 8
          : 4
      )
    ),
    thornDensity: clamp(
      ce.thornDensity,
      0,
      1,
      surfaceElement === 'curved_thorns_spines' ? 0.85 : 0.0
    ),
    thornLength: clamp(ce.thornLength, 0.2, 2.2, 1.0),
    filamentCount: Math.round(clamp(ce.filamentCount, 0, 48, 22)),
    filamentLength: clamp(ce.filamentLength, 0.2, 2.5, 1.15),
    padLayers: Math.round(
      clamp(
        ce.padLayers,
        1,
        12,
        canopyElement === 'custom_flower_corolla' || canopyElement === 'spherical_bubble_umbel'
          ? 1
          : 6
      )
    ),
    stemCount: Math.round(
      clamp(
        ce.stemCount,
        1,
        14,
        stemStructure === 'herbaceous_curved_stalk'
          ? 1
          : stemStructure === 'multi_stalk_umbel_colony'
          ? 8
          : 5
      )
    ),
    trunkBentS: clamp(ce.trunkBentS, 0.05, 1.0, vf.trunkSCurve || 0.38),
    branchSpread: clamp(ce.branchSpread, 0.2, 1.3, vf.upperWidthRatio || 0.65),
    branchDroop: clamp(
      ce.branchDroop,
      -0.4,
      1.0,
      stemStructure === 'weeping_willow' ? 0.55 : 0.15
    ),
    capDomeHeight: clamp(ce.capDomeHeight, 0.25, 1.1, 0.58),
    capSpotDensity: clamp(
      ce.capSpotDensity,
      0.0,
      1.0,
      canopyElement === 'custom_fungi_cap' ? 0.82 : 0.0
    ),
    gillCount: Math.round(clamp(ce.gillCount, 8, 40, 24)),
    petalOpenness: clamp(
      ce.petalOpenness,
      0.0,
      1.0,
      canopyElement === 'custom_flower_corolla' ? 0.35 : 0.78
    ),
    leafSerration: clamp(ce.leafSerration, 0.0, 1.0, 0.38),
  };

  let engine = pickEnum<string>(p.engine, VALID_ENGINES, 'composed_custom');
  if (engine === 'alien_xenobotany' || engine === 'sympodial' || engine === 'weeping') {
    engine = 'composed_custom';
  }

  let tonalMode = pickEnum<string>(
    p.tonalMode,
    VALID_TONAL_MODES,
    canopyElement === 'spherical_bubble_umbel' ? 'iridescent_chitin' : 'natural_botanical'
  );
  if (tonalMode === 'cel_concept_art' || tonalMode === 'spectral_thermal') {
    tonalMode = 'natural_botanical';
  }

  let colorTrunk = sanitizeHex(
    p.colorTrunk,
    vf.colorTrunk || (stemStructure === 'herbaceous_curved_stalk' ? '#2e6f21' : '#523a28')
  );
  let colorLeafMain = sanitizeHex(p.colorLeafMain, vf.colorLeafMain || '#f97316');
  let colorLeafTip = sanitizeHex(p.colorLeafTip, vf.colorLeafTip || '#f472b6');
  let colorFlower = sanitizeHex(p.colorFlower, vf.colorFlower || '#ec4899');
  let colorAccent = sanitizeHex(p.colorAccent, vf.colorAccent || '#38bdf8');

  // Protect spherical bubble umbels / iridescent flowers from washed-out beige colors!
  if (canopyElement === 'spherical_bubble_umbel') {
    if (isDesaturatedOrBeigeHex(colorTrunk)) {
      colorTrunk = '#2e6f21';
    }
    if (isDesaturatedOrBeigeHex(colorLeafMain)) {
      colorLeafMain = '#f97316'; // Warm Coral Orange
    }
    if (isDesaturatedOrBeigeHex(colorLeafTip)) {
      colorLeafTip = '#f472b6'; // Iridescent Rose Pink
    }
    if (isDesaturatedOrBeigeHex(colorFlower)) {
      colorFlower = '#fb7185'; // Luminous Coral Rose
    }
    if (isDesaturatedOrBeigeHex(colorAccent)) {
      colorAccent = '#38bdf8'; // Prismatic Cyan Blue
    }
  }

  if (canopyElement === 'moss_velvet_mantle') {
    if (isDesaturatedOrBeigeHex(colorTrunk)) colorTrunk = '#583e2a';
    if (isDesaturatedOrBeigeHex(colorLeafMain)) colorLeafMain = '#4a7c1d';
    if (isDesaturatedOrBeigeHex(colorLeafTip)) colorLeafTip = '#7cb524';
    if (isDesaturatedOrBeigeHex(colorFlower)) colorFlower = '#5c8f22';
    if (isDesaturatedOrBeigeHex(colorAccent)) colorAccent = '#8ec435';
  }

  if (canopyElement !== 'moss_velvet_mantle' && canopyElement !== 'spherical_bubble_umbel') {
    if (isDesaturatedOrBeigeHex(colorLeafMain) && !isDesaturatedOrBeigeHex(vf.colorFlower)) {
      colorLeafMain = vf.colorFlower;
    }
    if (isDesaturatedOrBeigeHex(colorLeafTip) && !isDesaturatedOrBeigeHex(vf.colorUpper)) {
      colorLeafTip = vf.colorUpper;
    }
  }

  const cleanParams = {
    engine,
    cactusSubType: pickEnum(p.cactusSubType, VALID_CACTUS_SUBTYPES, 'saguaro'),
    alienArchetype: pickEnum(p.alienArchetype, VALID_ALIEN_ARCHETYPES, 'spiky_mace_sentinel'),
    mossFungiArchetype: pickEnum(
      p.mossFungiArchetype,
      VALID_MOSS_ARCHETYPES,
      'chanterelle_golden_moss'
    ),
    aquaticArchetype: pickEnum(p.aquaticArchetype, VALID_AQUATIC_ARCHETYPES, 'staghorn_acropora'),
    crownShape: pickEnum(p.crownShape, VALID_CROWN_SHAPES, 'spherical'),
    foliageType: pickEnum(p.foliageType, VALID_FOLIAGE_TYPES, 'ai_custom_element'),
    barkType: pickEnum(
      p.barkType,
      VALID_BARK_TYPES,
      mentionsCactus
        ? 'cactus_ribs'
        : mentionsConiferPine
        ? 'pine_plates'
        : canopyElement === 'moss_velvet_mantle' || stemStructure === 'serpentine_mossy_deadwood'
        ? 'mossy_deadwood'
        : stemStructure === 'strangler_root_cage' || surfaceElement === 'strangler_root_web'
        ? 'strangler_vine_lattice'
        : stemStructure === 'scifi_tendril_cradle' || surfaceElement === 'biolum_nodule_pustules'
        ? 'scifi_biolum_veins'
        : stemStructure === 'herbaceous_curved_stalk'
        ? 'smooth_ash'
        : surfaceElement === 'braided_vines'
        ? 'fibrous_redwood'
        : 'fissured'
    ),
    tonalMode,
    height: clamp(p.height, 1.5, 12.0, 4.8),
    radius: clamp(p.radius, 0.14, 0.95, 0.32),
    trunkClearHeight: clamp(p.trunkClearHeight, 0.05, 0.72, 0.24),
    crownWidthRatio: clamp(p.crownWidthRatio, 0.22, 0.88, 0.56),
    taper: clamp(p.taper, 0.48, 0.92, 0.72),
    flare: clamp(p.flare, 0.15, 1.2, 0.48),
    levels: Math.round(clamp(p.levels, 2, 5, 4)),
    branchCount: Math.round(clamp(p.branchCount, 2, 8, 4)),
    angle: clamp(p.angle, 18, 82, 42),
    decay: clamp(p.decay, 0.5, 0.9, 0.76),
    noise: clamp(p.noise, 0.05, 0.75, 0.28),
    gravity: clamp(p.gravity, -0.6, 0.5, -0.08),
    apicalDominance: clamp(p.apicalDominance, 0.15, 0.9, 0.48),
    gnarl: clamp(p.gnarl, 0.1, 0.85, 0.45),
    trunkSplitHeight: clamp(p.trunkSplitHeight, 0.12, 0.75, 0.28),
    pruneRatio: clamp(p.pruneRatio, 0.0, 0.55, 0.12),
    leafScale: clamp(p.leafScale, 0.55, 2.2, 1.22),
    leafDensity: Math.round(clamp(p.leafDensity, 2, 7, 5)),
    leafWidthRatio: clamp(p.leafWidthRatio, 0.25, 1.1, 0.65),
    leafBend: clamp(p.leafBend, 0.05, 0.85, 0.32),
    needleLength: clamp(p.needleLength, 0.4, 2.0, 1.0),
    fascicleCount: Math.round(clamp(p.fascicleCount, 2, 10, 3)),
    whorlBranches: Math.round(clamp(p.whorlBranches, 3, 8, 5)),
    pineConeDensity: clamp(p.pineConeDensity, 0.0, 1.0, 0.25),
    cactusRibs: Math.round(clamp(p.cactusRibs, 6, 22, 12)),
    armCount: Math.round(clamp(p.armCount, 0, 10, 4)),
    spinesPerAreole: Math.round(clamp(p.spinesPerAreole, 0, 12, 6)),
    showRoots: typeof p.showRoots === 'boolean' ? p.showRoots : true,
    rootCount: Math.round(clamp(p.rootCount, 3, 12, 6)),
    rootLength: clamp(p.rootLength, 0.5, 2.5, 1.2),
    rootThickness: clamp(p.rootThickness, 0.5, 1.8, 1.0),
    rootArch: clamp(p.rootArch, 0.15, 1.4, 0.35),
    rockScale: clamp(p.rockScale, 0.6, 1.6, 1.05),
    mossCoverage: clamp(p.mossCoverage, 0.2, 1.0, 0.78),
    colorTrunk,
    colorLeafMain,
    colorLeafTip,
    colorFlower,
    colorAccent,
    emissiveIntensity: clamp(
      p.emissiveIntensity,
      0.0,
      1.6,
      canopyElement === 'spherical_bubble_umbel' || canopyElement === 'custom_fungi_cap'
        ? 0.45
        : 0.16
    ),
    iridescenceAmount: clamp(
      p.iridescenceAmount,
      0.0,
      1.0,
      canopyElement === 'spherical_bubble_umbel' ? 0.88 : customElement.iridescentShift || 0.2
    ),
    patternScale: clamp(p.patternScale, 0.5, 2.5, 1.15),
    patternContrast: clamp(p.patternContrast, 0.2, 1.0, 0.82),
    wetnessGloss: clamp(
      p.wetnessGloss,
      0.0,
      1.0,
      canopyElement === 'spherical_bubble_umbel' ? 0.85 : canopyElement === 'custom_fungi_cap' ? 0.55 : 0.25
    ),
    translucency: clamp(
      p.translucency,
      0.0,
      1.0,
      typeof vf.translucencyScore === 'number' &&
        (canopyElement === 'custom_fungi_cap' || tonalMode === 'biolum_translucent_fungi' || tonalMode === 'translucent_crystal_glass')
        ? vf.translucencyScore
        : 0
    ),
    refractionIOR: clamp(p.refractionIOR, 1.05, 2.0, 1.38),
    subsurfaceThickness: clamp(p.subsurfaceThickness, 0.1, 3.0, 0.95),
    multiColorEnabled:
      typeof p.multiColorEnabled === 'boolean'
        ? p.multiColorEnabled
        : Boolean(
            vf.isMultiColorSpecimen &&
              (canopyElement === 'custom_fungi_cap' || stemStructure === 'multi_stalk_umbel_colony')
          ),
    multiColorPalette: (() => {
      const src = Array.isArray(p.multiColorPalette)
        ? p.multiColorPalette
        : Array.isArray(vf.extractedMultiPalette)
        ? vf.extractedMultiPalette
        : [];
      const validHexes = src
        .filter((h: unknown): h is string => typeof h === 'string' && /^#[0-9a-f]{6}$/i.test(h.trim()))
        .slice(0, 6);
      return validHexes.length >= 2 ? validHexes : undefined;
    })(),
    multiColorVariation: clamp(p.multiColorVariation, 0.0, 1.0, 0.35),
    customElement,
  };

  const inferSanitizedKingdom = (): string | undefined => {
    if (typeof raw?.kingdom === 'string' && VALID_KINGDOMS.has(raw.kingdom)) {
      return raw.kingdom;
    }
    if (
      canopyElement === 'custom_fungi_cap' ||
      canopyElement === 'lacy_veil_spiked_mushroom' ||
      canopyElement === 'terraced_pagoda_caps' ||
      canopyElement === 'curled_witchhat_mushroom_cap' ||
      mentionsMushroomEarly
    ) {
      return 'fungus_mushroom';
    }
    if (
      canopyElement === 'coral_clavaria_fingers' ||
      canopyElement === 'crater_tentacle_anemone' ||
      canopyElement === 'perforated_blossom_urn' ||
      mentionsCoral
    ) {
      return 'coral_marine';
    }
    if (
      canopyElement === 'toothed_venus_jaw_trap' ||
      canopyElement === 'carnivorous_nepenthes_pitchers' ||
      mentionsCarnivorous
    ) {
      return 'carnivorous_trap';
    }
    if (
      canopyElement === 'crystal_prism_crown' ||
      canopyElement === 'scifi_biolum_plasma_globes' ||
      canopyElement === 'scifi_voronoi_ova_balloons' ||
      mentionsCrystalCrown ||
      mentionsSciFiGlobe
    ) {
      return 'alien_crystal_xeno';
    }
    if (
      canopyElement === 'succulent_fleshy_rosettes' ||
      canopyElement === 'curled_horn_rosette' ||
      canopyElement === 'thorn_spur_clusters' ||
      canopyElement === 'spiny_crater_dragon_orb' ||
      mentionsSucculent
    ) {
      return 'succulent_cactus';
    }
    if (
      canopyElement === 'lotus_magnolia_corolla_crown' ||
      canopyElement === 'passionflower_filament_corona' ||
      canopyElement === 'spotted_orchid_labellum_corolla' ||
      canopyElement === 'spherical_bubble_umbel' ||
      canopyElement === 'conical_floral_spike' ||
      canopyElement === 'king_protea_crown' ||
      canopyElement === 'heliconia_bract_candelabra' ||
      canopyElement === 'giant_arum_spathe_spadix' ||
      canopyElement === 'custom_flower_corolla' ||
      canopyElement === 'radiating_floret_head' ||
      canopyElement === 'hanging_bell_cluster' ||
      mentionsFlower
    ) {
      return 'flower';
    }
    if (
      canopyElement === 'caladium_heart_leaf_cluster' ||
      canopyElement === 'fenestrated_monstera_leaves' ||
      canopyElement === 'pinnate_fern_palm_fronds' ||
      canopyElement === 'moss_velvet_mantle' ||
      canopyElement === 'whorled_calamites_plumes' ||
      mentionsFernOrHerb
    ) {
      return 'herb_fern_plant';
    }
    if (
      canopyElement === 'cloud_bonsai_pads' ||
      canopyElement === 'conifer_needle_brushes' ||
      canopyElement === 'palmate_maple_star_leaves' ||
      mentionsBonsaiOrTree
    ) {
      return 'tree_bonsai';
    }
    return undefined;
  };

  const resolvedKingdom = inferSanitizedKingdom();
  const resolvedSubfamily =
    typeof raw?.subfamily === 'string' && raw.subfamily.trim()
      ? raw.subfamily.trim().slice(0, 64)
      : undefined;

  // Sanitize spatial branches and foliage nodes for the direct 3D skeleton bridge
  const sanitizedBranches: any[] = [];
  if (Array.isArray(raw?.branches)) {
    raw.branches.forEach((b: any, bIdx: number) => {
      if (!b || typeof b !== 'object') return;
      const pts: [number, number, number][] = [];
      if (Array.isArray(b.points)) {
        b.points.forEach((pt: any) => {
          if (Array.isArray(pt) && pt.length >= 2) {
            pts.push([
              clamp(pt[0], -15, 15, 0),
              clamp(pt[1], -2, 30, 0),
              clamp(pt[2], -15, 15, 0),
            ]);
          } else if (pt && typeof pt === 'object') {
            pts.push([
              clamp(pt.x, -15, 15, 0),
              clamp(pt.y, -2, 30, 0),
              clamp(pt.z, -15, 15, 0),
            ]);
          }
        });
      }
      if (pts.length >= 2) {
        sanitizedBranches.push({
          id: typeof b.id === 'string' ? b.id : (bIdx === 0 ? 'trunk_0' : `branch_${bIdx}`),
          kind: b.kind === 'trunk' || b.kind === 'branch' || b.kind === 'twig' || b.kind === 'root' ? b.kind : (bIdx === 0 ? 'trunk' : 'branch'),
          parentIndex: typeof b.parentIndex === 'number' ? b.parentIndex : undefined,
          points: pts,
          rStart: clamp(b.rStart, 0.01, 2.5, bIdx === 0 ? 0.35 : 0.12),
          rEnd: clamp(b.rEnd, 0.005, 1.5, bIdx === 0 ? 0.18 : 0.04),
          barkColor: sanitizeHex(b.barkColor, sanitizeHex(p.colorTrunk, '#5c4033')),
          gnarl: clamp(b.gnarl, 0.0, 1.0, 0.3),
        });
      }
    });
  }

  const sanitizedFoliageNodes: any[] = [];
  if (Array.isArray(raw?.foliageNodes)) {
    raw.foliageNodes.forEach((fn: any) => {
      if (!fn || typeof fn !== 'object') return;
      let pos: [number, number, number] = [0, 2, 0];
      if (Array.isArray(fn.pos) && fn.pos.length >= 2) {
        pos = [clamp(fn.pos[0], -15, 15, 0), clamp(fn.pos[1], -2, 30, 2), clamp(fn.pos[2], -15, 15, 0)];
      } else if (fn.pos && typeof fn.pos === 'object') {
        pos = [clamp(fn.pos.x, -15, 15, 0), clamp(fn.pos.y, -2, 30, 2), clamp(fn.pos.z, -15, 15, 0)];
      }
      sanitizedFoliageNodes.push({
        pos,
        scale: clamp(fn.scale, 0.2, 3.5, 1.0),
        colorMain: sanitizeHex(fn.colorMain, sanitizeHex(p.colorLeafMain, '#2e7d32')),
        colorTip: sanitizeHex(fn.colorTip, sanitizeHex(p.colorLeafTip, '#84cc16')),
        clusterType: fn.clusterType === 'flower' ? 'flower' : fn.clusterType === 'fruit' ? 'fruit' : 'leaves',
      });
    });
  }

  return {
    ...(resolvedKingdom ? { kingdom: resolvedKingdom } : {}),
    ...(resolvedSubfamily ? { subfamily: resolvedSubfamily } : {}),
    identifiedName:
      typeof raw?.identifiedName === 'string' && raw.identifiedName.trim()
        ? raw.identifiedName.trim().slice(0, 80)
        : 'Espécimen Modular IA',
    scientificName:
      typeof raw?.scientificName === 'string' && raw.scientificName.trim()
        ? raw.scientificName.trim().slice(0, 80)
        : 'Botanica composita sp.',
    reasoningSummary:
      typeof raw?.reasoningSummary === 'string' && raw.reasoningSummary.trim()
        ? raw.reasoningSummary.trim().slice(0, 320)
        : defaultNewPartsReport,
    recommendedBase: pickEnum(raw?.recommendedBase, VALID_ECOSYSTEM_BASES, 'mossy_forest_floor'),
    recommendedBg: pickEnum(raw?.recommendedBg, VALID_BG_IDS, 'dark_studio'),
    branches: sanitizedBranches.length > 0 ? sanitizedBranches : undefined,
    foliageNodes: sanitizedFoliageNodes.length > 0 ? sanitizedFoliageNodes : undefined,
    leafShape: typeof raw?.leafShape === 'string' ? raw.leafShape : undefined,
    flowerType: typeof raw?.flowerType === 'string' ? raw.flowerType : undefined,
    customElement,
    params: cleanParams,
  };
}

function buildVisionFallbackPayload(visionFeatures: any, userNotes?: string) {
  const vf = visionFeatures || {};
  const notes = (userNotes || '').toLowerCase();
  const archetype = vf.detectedArchetype || '';

  // ───────────────────────────────────────────────────────────────────────────
  // QUICK SEMANTIC MATCHING FROM USER NOTES (Full 25 Canopies & 18 Stems Library)
  // ───────────────────────────────────────────────────────────────────────────
  const buildFromSpec = (spec: {
    name: string;
    sci: string;
    summary: string;
    base: string;
    bg: string;
    stem: string;
    canopy: string;
    surface: string;
    hanging: string;
    bark: string;
    tonal: string;
    tip?: string;
    basal?: string;
    headTopo?: string;
    latheProfileRadii?: number[];
    petalContourProfile?: number[];
    stemCount?: number;
    lobeCount?: number;
    padLayers?: number;
    cupDepth?: number;
    petalOpenness?: number;
    leafScale?: number;
    foliageType?: string;
    translucency?: number;
    multiColorEnabled?: boolean;
    multiColorPalette?: string[];
    capSpotDensity?: number;
    h?: number;
    r?: number;
    colTrunk?: string;
    colMain?: string;
    colTip?: string;
    colFlower?: string;
    colAccent?: string;
  }) =>
    sanitizeAiPayload(
      {
        identifiedName: spec.name,
        scientificName: spec.sci,
        reasoningSummary: spec.summary,
        recommendedBase: spec.base,
        recommendedBg: spec.bg,
        customElement: {
          name: spec.name,
          stemStructure: spec.stem,
          canopyElement: spec.canopy,
          surfaceElement: spec.surface,
          hangingElement: spec.hanging,
          synthesizedHeadTopology: spec.headTopo || 'none',
          synthesizedTipPrimitive: spec.tip || 'none',
          synthesizedBasalFoliage: spec.basal || 'none',
          latheProfileRadii: spec.latheProfileRadii,
          petalContourProfile: spec.petalContourProfile,
          trunkBentS: clamp(vf.trunkSCurve, 0.12, 0.72, 0.30),
          branchSpread: clamp(vf.upperWidthRatio, 0.35, 1.0, 0.65),
          stemCount:
            spec.stemCount ??
            (spec.stem === 'herbaceous_curved_stalk' || spec.stem === 'baobab_pachycaul_bottle'
              ? 1
              : 5),
          lobeCount: spec.lobeCount ?? 7,
          padLayers: spec.padLayers ?? 3,
          cupDepth: spec.cupDepth ?? 0.45,
          petalOpenness: spec.petalOpenness ?? 0.45,
          capSpotDensity: spec.capSpotDensity,
        },
        params: {
          engine: 'composed_custom',
          foliageType: spec.foliageType || 'ai_custom_element',
          barkType: spec.bark,
          tonalMode: spec.tonal,
          translucency: spec.translucency,
          multiColorEnabled: spec.multiColorEnabled,
          multiColorPalette: spec.multiColorPalette,
          height: spec.h || 4.4,
          radius: spec.r || 0.28,
          gnarl: 0.36,
          leafScale: spec.leafScale ?? 1.25,
          leafDensity: 5,
          showRoots: true,
          colorTrunk: spec.colTrunk || vf.colorTrunk || '#3b5d2a',
          colorLeafMain: spec.colMain || vf.colorLeafMain || '#3f7d20',
          colorLeafTip: spec.colTip || vf.colorLeafTip || '#84cc16',
          colorFlower: spec.colFlower || vf.colorFlower || '#f472b6',
          colorAccent: spec.colAccent || vf.colorAccent || '#38bdf8',
        },
      },
      vf
    );

  if (notes.includes('sci-fi') || notes.includes('scifi') || notes.includes('plasma') || notes.includes('alien') || notes.includes('voronoi')) {
    const isVoronoi = notes.includes('voronoi') || notes.includes('aerostato');
    return buildFromSpec({
      name: isVoronoi ? 'Aerostato Celular Voronoi' : 'Cuna Xenobotánica de Plasma',
      sci: isVoronoi ? 'Xenopneumis reticulata' : 'Plasmaphyta bioluminescens',
      summary: 'Estructura sci-fi de tentáculos biomecánicos sosteniendo globos bioluminiscentes con nódulos de savia y faroles suspendidos.',
      base: 'exoplanetary_crater',
      bg: 'abyss_biolum',
      stem: 'scifi_tendril_cradle',
      canopy: isVoronoi ? 'scifi_voronoi_ova_balloons' : 'scifi_biolum_plasma_globes',
      surface: 'biolum_nodule_pustules',
      hanging: 'tethered_scifi_lantern_globes',
      bark: 'scifi_biolum_veins',
      tonal: 'bioluminescent_abyss',
      tip: 'scifi_plasma_orb',
      colTrunk: vf.colorTrunk || '#1e1b4b',
      colMain: vf.colorLeafMain || '#06b6d4',
      colTip: vf.colorLeafTip || '#a855f7',
      colFlower: vf.colorFlower || '#22d3ee',
      colAccent: vf.colorAccent || '#f472b6',
    });
  }
  if (notes.includes('monstera') || notes.includes('filodendro')) {
    return buildFromSpec({
      name: 'Monstera Tropical Fenestrada',
      sci: 'Monstera fenestrata',
      summary: 'Hojas tropicales fenestradas de gran porte sobre raíces aéreas y rizoma.',
      base: 'mossy_forest_floor',
      bg: 'dark_studio',
      stem: 'creeping_rhizome_runners',
      canopy: 'fenestrated_monstera_leaves',
      surface: 'strangler_root_web',
      hanging: 'aerial_root_curtains',
      bark: 'strangler_vine_lattice',
      tonal: 'natural_botanical',
      basal: 'broad_rosette_leaves',
    });
  }
  if (notes.includes('arce') || notes.includes('maple')) {
    return buildFromSpec({
      name: 'Arce Palmeado Estrellado',
      sci: 'Acer palmatum sp.',
      summary: 'Árbol simpodial de hojas palmeadas de 5–7 lóbulos con racimos de sámaras aladas.',
      base: 'temperate_forest',
      bg: 'dark_studio',
      stem: 'sympodial_tree',
      canopy: 'palmate_maple_star_leaves',
      surface: 'moss_lichen_bark',
      hanging: 'winged_samara_seeds',
      bark: 'fissured',
      tonal: 'natural_botanical',
      tip: 'winged_helicoid_seed',
    });
  }
  if (
    notes.includes('lepidodendron') ||
    notes.includes('sigillaria') ||
    notes.includes('stigmaria')
  ) {
    const isSig = notes.includes('sigillaria');
    return buildFromSpec({
      name: isSig ? 'Sigillaria Bifurcada del Carbonífero' : 'Lepidodendron Gigante del Carbonífero',
      sci: isSig ? 'Sigillaria elegans' : 'Lepidodendron aculeatum',
      summary: 'Licópodo arborescente prehistórico de tronco escamoso con rizomas Stigmaria y copa dicotómica.',
      base: 'mossy_forest_floor',
      bg: 'dark_studio',
      stem: 'lepidodendron_scale_pillar',
      canopy: 'prehistoric_strap_cycad_crown',
      surface: isSig ? 'armored_dragon_scales' : 'rhomboid_pinecone_scales',
      hanging: isSig ? 'none' : 'hanging_pods_berries',
      bark: 'armored_scale_bark',
      tonal: 'natural_botanical',
      stemCount: isSig ? 2 : 3,
      lobeCount: isSig ? 2 : 3,
      cupDepth: 0.28,
      petalOpenness: isSig ? 0.28 : 0.35,
      h: isSig ? 5.6 : 6.4,
      r: 0.34,
      leafScale: 1.22,
      colTrunk: '#4d5c3b',
      colMain: '#366824',
      colTip: '#84cc16',
      colFlower: '#eab308',
      colAccent: '#ca8a04',
    });
  }
  if (notes.includes('calamites') || notes.includes('asterophyllites') || notes.includes('equiseto')) {
    const isAst = notes.includes('asterophyllites');
    return buildFromSpec({
      name: isAst ? 'Asterophyllites (Equiseto Cónico)' : 'Calamites (Equiseto Arborescente)',
      sci: isAst ? 'Asterophyllites equisetiformis' : 'Calamites striata',
      summary: 'Cañas segmentadas en nudos del Paleozoico con verticilos radiales de hojas aciculares.',
      base: 'mossy_forest_floor',
      bg: 'dark_studio',
      stem: 'segmented_bamboo_equisetum',
      canopy: 'whorled_calamites_plumes',
      surface: 'smooth_striated',
      hanging: 'none',
      bark: 'bamboo_culm',
      tonal: 'natural_botanical',
      stemCount: isAst ? 3 : 5,
      padLayers: isAst ? 6 : 5,
      cupDepth: isAst ? 0.55 : 0.34,
      h: isAst ? 4.5 : 5.2,
      r: 0.22,
      colTrunk: '#4d7c2b',
      colMain: '#15803d',
      colTip: '#a3e635',
      colFlower: '#d97706',
      colAccent: '#84cc16',
    });
  }
  if (notes.includes('prototaxites') || notes.includes('cooksonia') || notes.includes('rhynia')) {
    const isPioneer = notes.includes('cooksonia') || notes.includes('rhynia');
    return buildFromSpec({
      name: isPioneer ? 'Cooksonia & Rhynia (Pioneras Devónicas)' : 'Prototaxites (Monolito Devónico)',
      sci: isPioneer ? 'Cooksonia pertoni' : 'Prototaxites loganii',
      summary: isPioneer
        ? 'Mata primitiva dicotómica sin hojas con esporangios terminales dorados.'
        : 'Colosal monolito fúngico cilíndrico del Devónico sin ramas.',
      base: isPioneer ? 'mossy_forest_floor' : 'alpine_granite',
      bg: 'dark_studio',
      stem: 'prehistoric_monolith_spire',
      canopy: isPioneer ? 'spherical_bubble_umbel' : 'moss_velvet_mantle',
      surface: isPioneer ? 'smooth_striated' : 'moss_lichen_bark',
      hanging: 'none',
      bark: 'mossy_deadwood',
      tonal: isPioneer ? 'natural_botanical' : 'veined_vascular_rib',
      stemCount: isPioneer ? 8 : 1,
      h: isPioneer ? 2.3 : 6.2,
      r: isPioneer ? 0.14 : 0.44,
      leafScale: isPioneer ? 0.52 : 0.42,
      colTrunk: isPioneer ? '#3f7d20' : '#64748b',
      colMain: isPioneer ? '#4d7c0f' : '#365314',
      colTip: isPioneer ? '#eab308' : '#94a3b8',
      colFlower: '#eab308',
      colAccent: '#84cc16',
    });
  }
  if (
    notes.includes('williamsonia') ||
    notes.includes('cycadeoidea') ||
    notes.includes('bjuvia') ||
    notes.includes('cordaites') ||
    notes.includes('glossopteris') ||
    notes.includes('alethopteris') ||
    notes.includes('dicroidium')
  ) {
    const isBennet = notes.includes('williamsonia') || notes.includes('cycadeoidea');
    return buildFromSpec({
      name: isBennet ? 'Williamsonia / Cícada Florida Mesozoica' : 'Flora Prehistórica de Hojas Acintadas',
      sci: notes.includes('williamsonia')
        ? 'Williamsonia gigas'
        : notes.includes('cycadeoidea')
        ? 'Cycadeoidea dacotica'
        : notes.includes('bjuvia')
        ? 'Bjuvia simplex'
        : 'Cordaites principalis',
      summary: 'Especie paleobotánica ancestral con hojas en cinta/pala o conos florales bennettitaleos.',
      base: 'mossy_forest_floor',
      bg: 'dark_studio',
      stem: notes.includes('williamsonia')
        ? 'dichotomous_dragon_tree'
        : notes.includes('cordaites') || notes.includes('glossopteris')
        ? 'sympodial_tree'
        : 'scaled_armored_caudex',
      canopy: 'prehistoric_strap_cycad_crown',
      surface: isBennet ? 'armored_dragon_scales' : 'rhomboid_pinecone_scales',
      hanging: 'none',
      bark: 'palm_rings',
      tonal: isBennet ? 'tri_tone_xenogradient' : 'natural_botanical',
      lobeCount: isBennet ? 5 : 4,
      cupDepth: notes.includes('bjuvia') ? 0.9 : isBennet ? 0.42 : 0.72,
      petalOpenness: isBennet ? 0.72 : 0.45,
      h: notes.includes('cycadeoidea') ? 2.3 : 4.2,
      r: notes.includes('cycadeoidea') ? 0.52 : 0.32,
      leafScale: 1.35,
      colTrunk: '#583e2a',
      colMain: '#1f6e28',
      colTip: '#84cc16',
      colFlower: '#f59e0b',
      colAccent: '#fde047',
    });
  }
  if (notes.includes('helecho') || notes.includes('palmera') || notes.includes('fern') || notes.includes('palm')) {
    return buildFromSpec({
      name: 'Helecho / Palmera de Frondes Pinnadas',
      sci: 'Cyathea pinnata',
      summary: 'Frondes pinnadas arqueadas con foliolos desplegados desde brotes en báculo.',
      base: 'mossy_forest_floor',
      bg: 'dark_studio',
      stem: 'dichotomous_dragon_tree',
      canopy: 'pinnate_fern_palm_fronds',
      surface: 'armored_dragon_scales',
      hanging: 'none',
      bark: 'palm_rings',
      tonal: 'natural_botanical',
      basal: 'fern_fiddleheads',
    });
  }
  if (notes.includes('pino') || notes.includes('conífer') || notes.includes('conifer') || notes.includes('cedro')) {
    return buildFromSpec({
      name: 'Conífera de Acículas y Piñas',
      sci: 'Pinus sylvestris var.',
      summary: 'Ramas con escobillas densas de acículas y piñas leñosas dehiscentes.',
      base: 'alpine_granite',
      bg: 'dark_studio',
      stem: 'gnarled_bonsai',
      canopy: 'conifer_needle_brushes',
      surface: 'moss_lichen_bark',
      hanging: 'hanging_pods_berries',
      bark: 'pine_plates',
      tonal: 'natural_botanical',
    });
  }
  if (
    notes.includes('heliconia') ||
    notes.includes('platanillo') ||
    notes.includes('ave del paraíso') ||
    notes.includes('ave del paraiso') ||
    notes.includes('strelitzia') ||
    notes.includes('péndula') ||
    notes.includes('pendula')
  ) {
    return buildFromSpec({
      name: 'Heliconia Péndula / Candelabro Tropical',
      sci: 'Heliconia rostrata',
      summary:
        'Inflorescencia tropical péndula en zigzag de brácteas cimbiformes escarlata con bordes amarillo-lima y hojas basales.',
      base: 'mossy_forest_floor',
      bg: 'dark_studio',
      stem: 'herbaceous_curved_stalk',
      canopy: 'heliconia_bract_candelabra',
      surface: 'smooth_striated',
      hanging: 'hanging_pods_berries',
      bark: 'smooth_ash',
      tonal: 'picotee_rimmed_petal',
      basal: 'broad_rosette_leaves',
      petalOpenness: 0.65,
      h: 4.6,
      r: 0.28,
      leafScale: 1.35,
      colTrunk: '#2e6f21',
      colMain: '#dc2626',
      colTip: '#facc15',
      colFlower: '#ef4444',
      colAccent: '#84cc16',
    });
  }
  if (notes.includes('loto') || notes.includes('magnolia') || notes.includes('pasiflora')) {
    const isPasiflora = notes.includes('pasiflora');
    return buildFromSpec({
      name: isPasiflora ? 'Pasiflora de Corona Radial' : 'Loto / Magnolia Imperial',
      sci: isPasiflora ? 'Passiflora filamentosa' : 'Nelumbo imperialis',
      summary: 'Corola floral multicapa con pétalos cóncavos y corona radial de filamentos.',
      base: 'mossy_forest_floor',
      bg: 'dark_studio',
      stem: 'herbaceous_curved_stalk',
      canopy: isPasiflora ? 'passionflower_filament_corona' : 'lotus_magnolia_corolla_crown',
      surface: 'smooth_striated',
      hanging: 'curling_tendrils',
      bark: 'smooth_ash',
      tonal: 'natural_botanical',
      basal: 'broad_rosette_leaves',
    });
  }
  if (notes.includes('titan') || notes.includes('titán') || notes.includes('arum') || notes.includes('aro') || notes.includes('espata') || notes.includes('espadice')) {
    return buildFromSpec({
      name: 'Aro Titán / Espata Gigante con Espádice',
      sci: 'Amorphophallus titanum',
      summary: 'Espata acanalada con volantes alrededor de un gran espádice central vertical.',
      base: 'mossy_forest_floor',
      bg: 'dark_studio',
      stem: 'herbaceous_curved_stalk',
      canopy: 'giant_arum_spathe_spadix',
      surface: 'fluted_grooves',
      hanging: 'none',
      bark: 'smooth_ash',
      tonal: 'veined_vascular_rib',
      basal: 'broad_rosette_leaves',
      petalOpenness: 0.72,
    });
  }
  if (notes.includes('orquid') || notes.includes('orchid') || notes.includes('motead')) {
    return buildFromSpec({
      name: 'Orquídea Moteada de Labelo',
      sci: 'Phalaenopsis maculata',
      summary: 'Pétalos radiales y labelo trilobulado con patrón moteado celular orgánico.',
      base: 'mossy_forest_floor',
      bg: 'dark_studio',
      stem: 'herbaceous_curved_stalk',
      canopy: 'spotted_orchid_labellum_corolla',
      surface: 'smooth_striated',
      hanging: 'curling_tendrils',
      bark: 'smooth_ash',
      tonal: 'spotted_orchid_mottled',
      basal: 'broad_rosette_leaves',
      petalOpenness: 0.78,
    });
  }
  if (notes.includes('venus') || notes.includes('atrapamoscas') || notes.includes('trampa') || notes.includes('mandib')) {
    return buildFromSpec({
      name: 'Trampa Dentada Carnívora',
      sci: 'Dionaea muscipula var.',
      summary: 'Mandíbulas bilobuladas dentadas con nervaduras vasculares carmesí.',
      base: 'mossy_forest_floor',
      bg: 'daylight_arch',
      stem: 'herbaceous_curved_stalk',
      canopy: 'toothed_venus_jaw_trap',
      surface: 'thorny_spines',
      hanging: 'none',
      bark: 'smooth_ash',
      tonal: 'veined_vascular_rib',
      tip: 'recurved_thorn_claw',
      basal: 'broad_rosette_leaves',
      petalOpenness: 0.75,
    });
  }
  if (notes.includes('anemona') || notes.includes('anémona') || notes.includes('aseroe') || notes.includes('tentac') || notes.includes('tentác')) {
    return buildFromSpec({
      name: 'Anémona / Hongo Estrella de Tentáculos',
      sci: 'Aseroe rubra var.',
      summary: 'Cráter central oscuro rodeado de tentáculos radiales carnosos con ventosas.',
      base: 'mossy_forest_floor',
      bg: 'dark_studio',
      stem: 'herbaceous_curved_stalk',
      canopy: 'crater_tentacle_anemone',
      surface: 'biolum_nodule_pustules',
      hanging: 'curling_tendrils',
      bark: 'smooth_ash',
      tonal: 'velvet_spore_dust',
      tip: 'sucker_tentacle_cup',
      petalOpenness: 0.85,
    });
  }
  if (notes.includes('urna') || notes.includes('overflower') || notes.includes('perforad')) {
    return buildFromSpec({
      name: 'Urna Floral Perforada / Overflower',
      sci: 'Sarracenia perforata',
      summary: 'Urna bulbosa perforada en tonos cálidos sobre raíces retorcidas.',
      base: 'mossy_forest_floor',
      bg: 'daylight_arch',
      stem: 'stilt_root_mangrove',
      canopy: 'perforated_blossom_urn',
      surface: 'fluted_grooves',
      hanging: 'none',
      bark: 'armored_scale_bark',
      tonal: 'veined_vascular_rib',
      petalOpenness: 0.55,
    });
  }
  if (notes.includes('bruja') || notes.includes('sombrero') || notes.includes('witch')) {
    return buildFromSpec({
      name: 'Seta de Sombrero Curvo Moteado',
      sci: 'Mycena uncinata',
      summary: 'Sombrero cónico curvo en espiral con verrugas aterciopeladas y borde micelial.',
      base: 'mossy_forest_floor',
      bg: 'dark_studio',
      stem: 'herbaceous_curved_stalk',
      canopy: 'curled_witchhat_mushroom_cap',
      surface: 'biolum_nodule_pustules',
      hanging: 'mycelial_fuzz',
      bark: 'scifi_biolum_veins',
      tonal: 'freckled_polka_spots',
      tip: 'spotted_spore_dome',
    });
  }
  if (notes.includes('carnívora') || notes.includes('carnivora') || notes.includes('jarra') || notes.includes('nepenthes')) {
    return buildFromSpec({
      name: 'Nepenthes de Jarras Carnívoras',
      sci: 'Nepenthes ascidia',
      summary: 'Liana trepadora con odres y jarras carnívoras colgantes de peristoma acanalado.',
      base: 'mossy_forest_floor',
      bg: 'dark_studio',
      stem: 'spiral_volute_vine',
      canopy: 'carnivorous_nepenthes_pitchers',
      surface: 'braided_vines',
      hanging: 'curling_tendrils',
      bark: 'strangler_vine_lattice',
      tonal: 'natural_botanical',
    });
  }
  if (notes.includes('baobab') || notes.includes('botella')) {
    return buildFromSpec({
      name: 'Baobab Paquicaule',
      sci: 'Adansonia pachycaulis',
      summary: 'Tronco botella abombado de corteza nudosa con copa abierta y cápsulas.',
      base: 'desert_dunes',
      bg: 'daylight_arch',
      stem: 'baobab_pachycaul_bottle',
      canopy: 'custom_leaf_lamina',
      surface: 'moss_lichen_bark',
      hanging: 'hanging_pods_berries',
      bark: 'gnarled_olive_burl',
      tonal: 'natural_botanical',
      h: 5.8,
      r: 0.55,
    });
  }
  if (notes.includes('mangle') || notes.includes('manglar') || notes.includes('estrangul') || notes.includes('banyan') || notes.includes('ficus')) {
    const isMangrove = notes.includes('mangle') || notes.includes('manglar');
    return buildFromSpec({
      name: isMangrove ? 'Manglar de Raíces Zanco' : 'Higuera Estranguladora Banyan',
      sci: isMangrove ? 'Rhizophora mangle' : 'Ficus benghalensis',
      summary: 'Estructura arbórea sostenida por arcos de raíces aéreas y cortinas descendentes.',
      base: 'aquatic_reef_seabed',
      bg: 'coastal_sky',
      stem: isMangrove ? 'mangrove_stilt_arch' : 'strangler_root_cage',
      canopy: 'custom_leaf_lamina',
      surface: 'strangler_root_web',
      hanging: 'aerial_root_curtains',
      bark: 'strangler_vine_lattice',
      tonal: 'natural_botanical',
    });
  }
  if (notes.includes('bambú') || notes.includes('bambu') || notes.includes('caña')) {
    return buildFromSpec({
      name: 'Bambú Articulado de Nudos',
      sci: 'Bambusa nodosa',
      summary: 'Cañas segmentadas con anillos nodales y penachos de hojas lanceoladas.',
      base: 'temperate_forest',
      bg: 'daylight_arch',
      stem: 'segmented_bamboo_equisetum',
      canopy: 'stem_hugging_leaves',
      surface: 'smooth_striated',
      hanging: 'none',
      bark: 'bamboo_culm',
      tonal: 'natural_botanical',
    });
  }
  if (notes.includes('cristal') || notes.includes('cuarzo') || notes.includes('gema')) {
    return buildFromSpec({
      name: 'Corona Cristalina Mineral',
      sci: 'Crystallophyta prismatica',
      summary: 'Cúspide de prismas hexagonales translúcidos sobre tallo mineralizado.',
      base: 'exoplanetary_crater',
      bg: 'dark_studio',
      stem: 'dichotomous_dragon_tree',
      canopy: 'crystal_prism_crown',
      surface: 'armored_dragon_scales',
      hanging: 'none',
      bark: 'volcanic_magma_crust',
      tonal: 'iridescent_chitin',
      tip: 'faceted_crystal_gem',
      headTopo: 'crystal_spire_cluster',
    });
  }

  const isBubbleUmbelFlower =
    notes.includes('burbuja') ||
    notes.includes('bubble') ||
    notes.includes('iridisc') ||
    notes.includes('diente de le') ||
    notes.includes('allium') ||
    notes.includes('rocío') ||
    archetype === 'umbel_bubble_flower';

  // 0. FLOR DE BURBUJAS IRIDISCENTES / UMBELA ESFÉRICA SOBRE TALLO HERBÁCEO CON HOJAS BASALES
  if (isBubbleUmbelFlower) {
    return sanitizeAiPayload(
      {
        identifiedName: 'Flor de Burbujas Iridiscentes',
        scientificName: 'Sphaeranthus vitreus',
        reasoningSummary:
          'Umbela esférica 3D compuesta por decenas de filamentos radiales coronados por burbujas vítreas iridiscentes multicolor (coral, rosa, cian y oro) y gotas de rocío, sostenida por un tallo herbáceo verde arqueado con hojas basales largas acanaladas.',
        recommendedBase: 'mossy_forest_floor',
        recommendedBg: 'dark_studio',
        customElement: {
          name: 'Umbela Esférica de Burbujas Iridiscentes & Tallo Herbáceo',
          stemStructure: 'herbaceous_curved_stalk',
          canopyElement: 'spherical_bubble_umbel',
          surfaceElement: 'smooth_striated',
          hangingElement: 'none',
          synthesizedHeadTopology: 'spherical_umbel_rays',
          synthesizedTipPrimitive: 'iridescent_bubble',
          synthesizedBasalFoliage: 'long_grass_blades',
          umbelRayCount: 76,
          umbelSphereRatio: 0.9,
          tipBubbleScale: 1.12,
          basalLeafCount: 18,
          basalLeafLength: 1.1,
          iridescentShift: 0.95,
          aiNewPartsReport:
            'Creadas 3 partes nuevas 3D: 1) Tallo herbáceo verde estriado en curva S, 2) Roseta basal de 18 hojas largas acanaladas verdes + hojas caulinares, 3) Umbela esférica de 76 filamentos radiales con burbujas iridiscentes y micro-gotas de rocío.',
          spiralTurns: 1.15,
          spiralArms: 1,
          stemCount: 1,
          trunkBentS: clamp(vf.trunkSCurve, 0.25, 0.65, 0.42),
          branchSpread: 0.72,
          thornDensity: 0.0,
          thornLength: 0.5,
          filamentCount: 18,
          filamentLength: 1.0,
          padLayers: 1,
          lobeCount: 8,
          cupDepth: 0.45,
        },
        params: {
          engine: 'composed_custom',
          foliageType: 'ai_custom_element',
          tonalMode: 'iridescent_chitin',
          height: 4.8,
          radius: 0.3,
          gnarl: 0.44,
          leafScale: 1.28,
          leafDensity: 5,
          showRoots: true,
          emissiveIntensity: 0.48,
          iridescenceAmount: 0.92,
          wetnessGloss: 0.88,
          colorTrunk: '#2e6f21',
          colorLeafMain: '#f97316',
          colorLeafTip: '#f472b6',
          colorFlower: '#fb7185',
          colorAccent: '#38bdf8',
        },
      },
      vf
    );
  }

  const isMossyDeadwood =
    archetype === 'mossy_deadwood_trunk' ||
    ((notes.includes('tronco') || notes.includes('madera') || notes.includes('lignum')) &&
      (notes.includes('musgo') || notes.includes('retorcid')));

  if (isMossyDeadwood) {
    return sanitizeAiPayload(
      {
        identifiedName: 'Tronco Retorcido con Musgo',
        scientificName: 'Lignum contortum bryophyta',
        reasoningSummary:
          'Estructura leñosa envejecida en doble curva S serpentina con corteza fisurada marrón, muñones apicales secos y manto de almohadillas de musgo briófito verde sobre las crestas de la madera.',
        recommendedBase: 'mossy_forest_floor',
        recommendedBg: 'pure_white',
        customElement: {
          name: 'Tronco Serpenteante con Muñones & Manto de Musgo 3D',
          stemStructure: 'serpentine_mossy_deadwood',
          canopyElement: 'moss_velvet_mantle',
          surfaceElement: 'moss_lichen_bark',
          hangingElement: 'mycelial_fuzz',
          synthesizedHeadTopology: 'none',
          synthesizedTipPrimitive: 'bryophyte_moss_pad',
          synthesizedBasalFoliage: 'none',
          trunkBentS: 0.85,
          branchSpread: 0.65,
          aiNewPartsReport:
            'Síntesis 3D de nuevas partes: 1) Tronco de madera envejecida en doble curva S serpentina con fibras helicoidales, 2) Muñones leñosos apicales y laterales desgastados sin hojas planas, 3) Manto de cojines y micro-filamentos de musgo briófito verde adheridos a las crestas de la corteza.',
        },
        params: {
          engine: 'composed_custom',
          foliageType: 'ai_custom_element',
          barkType: 'mossy_deadwood',
          tonalMode: 'natural_botanical',
          height: 3.6,
          radius: 0.36,
          gnarl: 0.78,
          leafScale: 1.05,
          leafDensity: 5,
          showRoots: true,
          colorTrunk: '#583e2a',
          colorLeafMain: '#4a7c1d',
          colorLeafTip: '#7cb524',
          colorFlower: '#5c8f22',
          colorAccent: '#8ec435',
        },
      },
      vf
    );
  }

  // Diverse image-driven fallback when no explicit keyword/notes matched
  if (!notes) {
    const ar = typeof vf.aspectRatio === 'number' ? vf.aspectRatio : 1.1;
    const spiky = typeof vf.edgeSpikiness === 'number' ? vf.edgeSpikiness : 0.25;
    const topDens = typeof vf.topDensityRatio === 'number' ? vf.topDensityRatio : 0.55;
    const upW = typeof vf.upperWidthRatio === 'number' ? vf.upperWidthRatio : 0.55;
    const lowW = typeof vf.lowerWidthRatio === 'number' ? vf.lowerWidthRatio : 0.4;
    const apexW = typeof vf.apexWidthRatio === 'number' ? vf.apexWidthRatio : 0.65;
    const midBulge = typeof vf.midBulgeRatio === 'number' ? vf.midBulgeRatio : 1.0;
    const spotVar = typeof vf.capSpotVariance === 'number' ? vf.capSpotVariance : 0.15;
    const clusters = typeof vf.vividClusterCount === 'number' ? vf.vividClusterCount : 1;
    const capIsl = typeof vf.upperCapIslands === 'number' ? vf.upperCapIslands : 1.0;
    const stemIsl = typeof vf.midStemIslands === 'number' ? vf.midStemIslands : 1.2;
    const scurve = typeof vf.trunkSCurve === 'number' ? vf.trunkSCurve : 0.18;
    const centerOpen = typeof vf.centerOpenness === 'number' ? vf.centerOpenness : 0.25;
    const darkBg = Boolean(vf.isDarkSceneBg);

    const silRadii =
      Array.isArray(vf.silhouetteRadii) && vf.silhouetteRadii.length >= 4
        ? vf.silhouetteRadii.map((x: any) => clamp(x, 0.14, 1.15, 0.55))
        : undefined;
    const upperCol = vf.colorUpper || vf.colorLeafTip || vf.colorFlower || '#ec4899';
    const lowerCol = vf.colorLower || vf.colorTrunk || '#2e5c24';

    // 0. PRIORITY MULTI-BRANCH BONSAI / CAUDEX SUCCULENT TREE / MAPLE / PINE (only when genuinely woody trunk)
    if (
      archetype !== 'fungi_umbel_colony' &&
      !vf.isMultiColorSpecimen &&
      !vf.hasGreenBasalStem &&
      (archetype === 'gnarled_bonsai_cloud' ||
        (Number(vf.maxBranchColumns || 1) >= 3 &&
          Boolean(vf.hasMultiBranchGaps) &&
          Number(vf.stemTopFrac ?? 0.28) >= 0.24 &&
          Number(vf.lowerWidthRatio ?? 0.35) <= 0.28 &&
          ar >= 1.1))
    ) {
      // Check if upper pixels are pastel lavender/rose succulent rosettes on a thick caudex (low stemTopFrac, high capIsl, low warmOrange)
      const isSucculentCaudexTree =
        Number(vf.stemTopFrac ?? 0.28) <= 0.22 &&
        capIsl >= 3.2 &&
        Number(vf.warmOrangeRatio ?? 0) < 0.14 &&
        vf.dominantHueCategory !== 'green';

      if (isSucculentCaudexTree) {
        return buildFromSpec({
          name: 'Árbol Caudex Suculento de Rosetas Lavanda',
          sci: 'Graptopetalum caudiciforme',
          summary:
            'Tronco caudex leñoso grueso ramificado en brazos coronados por rosetas suculentas carnosas en tonos lavanda/pastel.',
          base: 'desert_dunes',
          bg: darkBg ? 'dark_studio' : 'daylight_arch',
          stem: 'caudex_rosette_branch_tree',
          canopy: 'succulent_fleshy_rosettes',
          surface: 'fleshy_tubercles_warts',
          hanging: 'none',
          bark: 'cork_oak_quercus',
          tonal: 'velvet_spore_dust',
          stemCount: 6,
          lobeCount: 12,
          petalOpenness: 0.76,
          h: 4.4,
          r: 0.42,
          leafScale: 1.18,
          colTrunk: vf.colorTrunk || '#8c6d53',
          colMain: vf.colorLeafMain || '#9d7ea8',
          colTip: vf.colorLeafTip || '#d8bfd8',
          colFlower: vf.colorFlower || '#b388eb',
          colAccent: vf.colorAccent || '#f3e8ff',
        });
      }

      if (vf.dominantHueCategory === 'green' && spiky >= 0.34) {
        return buildFromSpec({
          name: 'Bonsái de Pino / Enebro sobre Roca',
          sci: 'Juniperus chinensis bonsai',
          summary:
            'Tronco bonsái retorcido en S sobre base rocosa con ramas escalonadas y escobillas de acículas verdes.',
          base: 'alpine_granite',
          bg: darkBg ? 'dark_studio' : 'daylight_arch',
          stem: 'ebony_fluted_bonsai_arch',
          canopy: 'conifer_needle_brushes',
          surface: 'moss_lichen_bark',
          hanging: 'none',
          bark: 'gnarled_olive_burl',
          tonal: 'natural_botanical',
          foliageType: 'needles_fascicle',
          h: 4.8,
          r: 0.36,
          leafScale: 1.15,
          colTrunk: vf.colorTrunk || '#3b3530',
          colMain: vf.colorLeafMain || '#384e17',
          colTip: vf.colorLeafTip || '#759543',
          colFlower: vf.colorFlower || '#4d7c0f',
          colAccent: vf.colorAccent || '#9fbf65',
        });
      }

      if (
        (Number(vf.warmOrangeRatio ?? 0) >= 0.22 && spiky >= 0.38) ||
        (vf.dominantHueCategory === 'crimson' && spiky >= 0.28)
      ) {
        return buildFromSpec({
          name: 'Bonsái de Arce Japonés Otoñal (Acer palmatum)',
          sci: 'Acer palmatum autumnale',
          summary:
            'Bonsái de tronco sinuoso con ramificación horizontal en capas y hojas palmadas estrelladas en tonos otoñales.',
          base: 'mossy_forest_floor',
          bg: darkBg ? 'dark_studio' : 'daylight_arch',
          stem: 'gnarled_bonsai',
          canopy: 'palmate_maple_star_leaves',
          surface: 'moss_lichen_bark',
          hanging: 'none',
          bark: 'fissured',
          tonal: 'natural_botanical',
          foliageType: 'broadleaf_palmate',
          lobeCount: 7,
          h: 4.8,
          r: 0.32,
          leafScale: 1.18,
          colTrunk: vf.colorTrunk || '#5c4b3b',
          colMain: vf.colorLeafMain || '#bc6126',
          colTip: vf.colorLeafTip || '#dd8241',
          colFlower: vf.colorFlower || '#a7510c',
          colAccent: vf.colorAccent || '#ef9a5b',
        });
      }

      if (vf.dominantHueCategory === 'green' && spiky < 0.34 && (lowW >= 0.36 || ar <= 1.12)) {
        return buildFromSpec({
          name: 'Bonsái Llorón de Follaje Caído',
          sci: 'Salix babylonica bonsai',
          summary:
            'Tronco arqueado bonsái con follaje verde en hebras colgantes y finas hojas lanceoladas.',
          base: 'mossy_forest_floor',
          bg: darkBg ? 'dark_studio' : 'daylight_arch',
          stem: 'weeping_willow',
          canopy: 'cloud_bonsai_pads',
          surface: 'smooth_striated',
          hanging: 'weeping_filaments',
          bark: 'fissured',
          tonal: 'natural_botanical',
          foliageType: 'weeping_strands',
          lobeCount: 3,
          h: 5.0,
          r: 0.34,
          leafScale: 1.12,
          colTrunk: vf.colorTrunk || lowerCol,
          colMain: vf.colorLeafMain || upperCol,
          colTip: vf.colorLeafTip || upperCol,
          colFlower: vf.colorFlower || upperCol,
          colAccent: vf.colorAccent || '#a3e635',
        });
      }

      return buildFromSpec({
        name: 'Bonsái Escultural Acanalado Multi-Copa',
        sci: 'Ebenus tortuosa bonsai',
        summary:
          'Tronco bonsái acanalado en S con ramas escalonadas y copas frondosas de hojas individuales en la paleta real de la foto.',
        base: 'mossy_forest_floor',
        bg: darkBg ? 'dark_studio' : 'daylight_arch',
        stem: 'ebony_fluted_bonsai_arch',
        canopy: 'cloud_bonsai_pads',
        surface: 'smooth_striated',
        hanging: 'none',
        bark: 'fissured',
        tonal: 'natural_botanical',
        foliageType: vf.dominantHueCategory === 'crimson' ? 'broadleaf_palmate' : 'broadleaf_ovate',
        lobeCount: vf.dominantHueCategory === 'crimson' ? 5 : 3,
        h: 5.2,
        r: 0.38,
        leafScale: 1.15,
        colTrunk: vf.colorTrunk || lowerCol,
        colMain: vf.colorLeafMain || upperCol,
        colTip: vf.colorLeafTip || upperCol,
        colFlower: vf.colorFlower || upperCol,
        colAccent: vf.colorAccent || '#fbbf24',
      });
    }

    // 1. MULTI-CLUSTER SPHERICAL UMBEL / SLIME MOLD COLONY (e.g. yellow/cyan/orange beads on thin stalks)
    if (
      clusters >= 3 &&
      capIsl >= 1.65 &&
      lowW < 0.45 &&
      spiky < 0.36 &&
      !(vf.dominantHueCategory === 'golden' && darkBg && clusters >= 5 && capIsl >= 2.2)
    ) {
      return buildFromSpec({
        name: 'Colonia de Esferas / Umbela de Esporas',
        sci: 'Physarum sphaerocephalum',
        summary: 'Múltiples tallos delgados coronados por esferas/glóbulos botánicos en la paleta de la foto.',
        base: 'mossy_forest_floor',
        bg: darkBg ? 'dark_studio' : 'daylight_arch',
        stem: clusters >= 4 ? 'multi_stalk_umbel_colony' : 'herbaceous_curved_stalk',
        canopy: 'spherical_bubble_umbel',
        surface: 'biolum_nodule_pustules',
        hanging: 'none',
        bark: 'smooth_ash',
        tonal: darkBg ? 'velvet_spore_dust' : 'natural_botanical',
        stemCount: clamp(clusters + 1, 3, 8, 5),
        tip: vf.dominantHueCategory === 'cyan' ? 'iridescent_bubble' : 'granulated_berry_cluster',
        colTrunk: lowerCol,
        colMain: vf.colorLeafMain || upperCol,
        colTip: upperCol,
        colFlower: vf.colorFlower || upperCol,
        colAccent: vf.colorAccent || '#fde047',
      });
    }

    // 2. CURLED WITCH-HAT MUSHROOM / POINTED SPOTTED FUNGUS CAP (narrow curved apex + spotted cap)
    if (
      (apexW <= 0.48 && topDens >= 0.52 && spotVar >= 0.22 && ar >= 0.95) ||
      (spotVar >= 0.34 && upW >= 0.40 && lowW < 0.34 && (vf.dominantHueCategory === 'violet' || vf.dominantHueCategory === 'cyan' || vf.dominantHueCategory === 'crimson'))
    ) {
      return buildFromSpec({
        name: 'Seta / Sombrero Curvo Moteado',
        sci: 'Mycena spiralis',
        summary: 'Sombrero cónico de ápice curvado con verrugas/motas en relieve sobre estípite esbelto.',
        base: 'mossy_forest_floor',
        bg: darkBg ? 'dark_studio' : 'daylight_arch',
        stem: 'herbaceous_curved_stalk',
        canopy: 'curled_witchhat_mushroom_cap',
        surface: 'biolum_nodule_pustules',
        hanging: 'mycelial_fuzz',
        bark: 'scifi_biolum_veins',
        tonal: 'freckled_polka_spots',
        stemCount: 1,
        tip: 'spotted_spore_dome',
        colTrunk: lowerCol,
        colMain: vf.colorLeafMain || upperCol,
        colTip: upperCol,
        colFlower: vf.colorFlower || upperCol,
        colAccent: vf.colorAccent || '#f8fafc',
      });
    }

    // 3. GIANT TITAN ARUM / TALL SPATHE & CENTRAL SPADIX (narrow tall apex spire + wide mid collar)
    if (
      ar >= 1.18 &&
      apexW <= 0.44 &&
      upW >= 0.34 &&
      (vf.dominantHueCategory === 'crimson' || vf.dominantHueCategory === 'violet' || vf.dominantHueCategory === 'earthy') &&
      midBulge >= 0.92
    ) {
      return buildFromSpec({
        name: 'Espata Gigante con Espádice Central (Aro)',
        sci: 'Amorphophallus speciosus',
        summary: 'Espata acampanada y rizada envolviendo un gran espádice vertical central en los tonos de la imagen.',
        base: 'mossy_forest_floor',
        bg: darkBg ? 'dark_studio' : 'daylight_arch',
        stem: 'herbaceous_curved_stalk',
        canopy: 'giant_arum_spathe_spadix',
        surface: 'fluted_grooves',
        hanging: 'none',
        bark: 'smooth_ash',
        tonal: 'veined_vascular_rib',
        stemCount: 1,
        petalOpenness: 0.72,
        basal: vf.hasGreenBasalStem ? 'broad_rosette_leaves' : 'none',
        colTrunk: lowerCol,
        colMain: vf.colorLeafMain || '#7f1d1d',
        colTip: upperCol,
        colFlower: vf.colorFlower || upperCol,
        colAccent: vf.colorAccent || '#fef08a',
      });
    }

    // 4. PERFORATED URN / CARNIVOROUS PITCHER / SWOLLEN BULBOUS CUP (bulbous mid bulge + open top cavity)
    if (
      (midBulge >= 1.18 && centerOpen >= 0.24 && ar >= 0.95) ||
      (midBulge >= 1.08 && ar >= 1.15 && upW >= 0.42 && lowW <= 0.38 && spiky < 0.32)
    ) {
      return buildFromSpec({
        name: 'Urna / Jarra Carnívora Perforada',
        sci: 'Nepenthes urceolata',
        summary: 'Estructura acopada o en urna bulbosa con peristoma vascular y cavidad interior profunda.',
        base: 'mossy_forest_floor',
        bg: darkBg ? 'dark_studio' : 'daylight_arch',
        stem: scurve >= 0.28 ? 'stilt_root_mangrove' : 'herbaceous_curved_stalk',
        canopy: 'perforated_blossom_urn',
        surface: 'fluted_grooves',
        hanging: 'none',
        bark: 'armored_scale_bark',
        tonal: 'veined_vascular_rib',
        stemCount: 1,
        petalOpenness: clamp(upW * 1.1, 0.35, 0.85, 0.58),
        colTrunk: lowerCol,
        colMain: vf.colorLeafMain || '#d97706',
        colTip: upperCol,
        colFlower: vf.colorFlower || upperCol,
        colAccent: vf.colorAccent || '#fde047',
      });
    }

    // 4B. BLOOMING AGAVE / ALOE ROSETTE WITH TALL FLOWER SPIKE (daylight scene + wide base + golden multi-island panicle)
    if (
      !darkBg &&
      lowW >= 0.34 &&
      (vf.stemTopFrac ?? 0.28) <= 0.28 &&
      vf.dominantHueCategory !== 'crimson' &&
      (spiky >= 0.20 || (vf.dominantHueCategory === 'golden' && capIsl >= 3.0 && ar >= 1.15)) &&
      upW <= Math.max(0.62, lowW * 0.92)
    ) {
      return buildFromSpec({
        name: 'Agave en Floración',
        sci: 'Agave americana',
        summary: 'Roseta basal ancha de pencas espinosas radiales con escapo floral elevado.',
        base: 'desert_dunes',
        bg: 'daylight_arch',
        stem: 'rosette_cluster',
        canopy: ar >= 1.22 ? 'conical_floral_spike' : 'succulent_fleshy_rosettes',
        surface: 'curved_thorns_spines',
        hanging: 'none',
        bark: 'smooth_ash',
        tonal: 'natural_botanical',
        stemCount: 1,
        tip: ar >= 1.22 ? 'micro_floret_star' : 'none',
        basal: 'spiny_succulent_claws',
        colTrunk: lowerCol,
        colMain: '#5e8249',
        colTip: '#84a965',
        colFlower: '#d6a642',
        colAccent: '#e8c468',
      });
    }

    // 5. SPOTTED ORCHID LABELLUM COROLLA (high spot variance + multi-lobed upper flower + colorful)
    if (
      spotVar >= 0.26 &&
      capIsl >= 1.6 &&
      ar >= 0.80 &&
      ar <= 1.38 &&
      (vf.dominantHueCategory === 'cyan' || vf.dominantHueCategory === 'golden' || vf.dominantHueCategory === 'violet' || vf.dominantHueCategory === 'crimson')
    ) {
      return buildFromSpec({
        name: 'Orquídea Moteada de Labelo Simétrico',
        sci: 'Orchidaceae maculata',
        summary: 'Corola zigomorfa con pétalos estrellados, labelo central y moteado celular extraído de la foto.',
        base: 'mossy_forest_floor',
        bg: darkBg ? 'dark_studio' : 'daylight_arch',
        stem: 'herbaceous_curved_stalk',
        canopy: 'spotted_orchid_labellum_corolla',
        surface: 'smooth_striated',
        hanging: 'curling_tendrils',
        bark: 'smooth_ash',
        tonal: 'spotted_orchid_mottled',
        stemCount: 1,
        petalOpenness: 0.82,
        basal: vf.hasGreenBasalStem ? 'broad_rosette_leaves' : 'none',
        colTrunk: lowerCol,
        colMain: vf.colorLeafMain || upperCol,
        colTip: upperCol,
        colFlower: vf.colorFlower || upperCol,
        colAccent: vf.colorAccent || '#f59e0b',
      });
    }

    // 6. CRATER TENTACLE ANEMONE / STARFISH FUNGUS (very high radial spikiness + crater center; NEVER hijack bonsai or multi-branch trees!)
    if (
      archetype !== 'gnarled_bonsai_cloud' &&
      !(Number(vf.maxBranchColumns || 1) >= 3 && Boolean(vf.hasMultiBranchGaps)) &&
      spiky >= 0.36 &&
      upW >= 0.50 &&
      centerOpen >= 0.22
    ) {
      return buildFromSpec({
        name: 'Anémona / Estrella de Tentáculos Radiales',
        sci: 'Aseroe tentaculata',
        summary: 'Cráter central oscuro rodeado de brazos o tentáculos radiales afilados en el color exacto de la imagen.',
        base: 'mossy_forest_floor',
        bg: darkBg ? 'dark_studio' : 'daylight_arch',
        stem: 'herbaceous_curved_stalk',
        canopy: 'crater_tentacle_anemone',
        surface: 'biolum_nodule_pustules',
        hanging: 'curling_tendrils',
        bark: 'smooth_ash',
        tonal: 'velvet_spore_dust',
        stemCount: 1,
        petalOpenness: 0.86,
        tip: 'sucker_tentacle_cup',
        colTrunk: lowerCol,
        colMain: vf.colorLeafMain || '#dc2626',
        colTip: upperCol,
        colFlower: vf.colorFlower || upperCol,
        colAccent: vf.colorAccent || '#450a0a',
      });
    }

    // 7. TOOTHED VENUS JAW TRAP (spiky hinged bilobed trap + wide lower base or curved jaws)
    if (
      spiky >= 0.31 &&
      midBulge >= 0.90 &&
      ar <= 1.32 &&
      (vf.dominantHueCategory === 'green' || vf.dominantHueCategory === 'crimson')
    ) {
      return buildFromSpec({
        name: 'Trampa Bilobulada Dentada',
        sci: 'Dionaea dentata',
        summary: 'Mandíbulas vegetales dentadas con nervaduras vasculares y cilios marginales rígidos.',
        base: 'mossy_forest_floor',
        bg: darkBg ? 'dark_studio' : 'daylight_arch',
        stem: 'herbaceous_curved_stalk',
        canopy: 'toothed_venus_jaw_trap',
        surface: 'thorny_spines',
        hanging: 'none',
        bark: 'smooth_ash',
        tonal: 'veined_vascular_rib',
        stemCount: 1,
        petalOpenness: 0.72,
        tip: 'recurved_thorn_claw',
        basal: 'broad_rosette_leaves',
        colTrunk: lowerCol,
        colMain: vf.colorLeafMain || '#16a34a',
        colTip: upperCol,
        colFlower: vf.colorFlower || '#dc2626',
        colAccent: vf.colorAccent || '#fef08a',
      });
    }

    // 8. TALL CONICAL FLORAL SPIKE (very tall vertical column ar > 1.35)
    if (ar >= 1.32 && upW <= 0.56 && lowW <= 0.45) {
      return buildFromSpec({
        name: 'Espiga / Inflorescencia Cónica Vertical',
        sci: 'Aloeformis spicata',
        summary: 'Eje columnar elevado cubierto de brácteas florales ascendentes sobre roseta basal.',
        base: 'desert_dunes',
        bg: darkBg ? 'dark_studio' : 'daylight_arch',
        stem: 'herbaceous_curved_stalk',
        canopy: 'conical_floral_spike',
        surface: 'armored_dragon_scales',
        hanging: 'none',
        bark: 'armored_scale_bark',
        tonal: 'natural_botanical',
        stemCount: 1,
        basal: vf.hasGreenBasalStem ? 'broad_rosette_leaves' : 'agave_spiny_rosette',
        colTrunk: lowerCol,
        colMain: vf.colorLeafMain || upperCol,
        colTip: upperCol,
        colFlower: vf.colorFlower || upperCol,
        colAccent: vf.colorAccent || '#fde047',
      });
    }

    // 9. BRAIDED TRUNK TREE WITH PENDANT FRUITS/FLOWERS (high trunk S-curve + woody base + dense canopy)
    if (scurve >= 0.28 && topDens >= 0.48 && stemIsl >= 1.45 && lowW >= 0.24) {
      return buildFromSpec({
        name: 'Árbol de Tronco Trenzado con Frutos',
        sci: 'Ficus tortilis',
        summary: 'Tronco leñoso trenzado en hélice con copa frondosa y frutos o racimos colgantes.',
        base: 'temperate_forest',
        bg: darkBg ? 'dark_studio' : 'daylight_arch',
        stem: 'braided_liana_trunk',
        canopy: 'custom_leaf_lamina',
        surface: 'braided_fibers',
        hanging: 'hanging_pods_berries',
        bark: 'braided_fibrous_bark',
        tonal: 'natural_botanical',
        colTrunk: lowerCol,
        colMain: vf.colorLeafMain || '#15803d',
        colTip: upperCol,
        colFlower: vf.colorFlower || '#f97316',
        colAccent: vf.colorAccent || '#fbbf24',
      });
    }

    if (vf.dominantHueCategory === 'cyan') {
      return buildFromSpec({
        name: darkBg ? 'Orbe Bioluminiscente Cian' : 'Corona Cristalina Azur',
        sci: 'Cyanophyta luminosa',
        summary: 'Morfología en tonos cian/turquesa extraída directamente de la imagen.',
        base: 'exoplanetary_crater',
        bg: darkBg ? 'abyss_biolum' : 'dark_studio',
        stem: spiky > 0.32 ? 'scifi_tendril_cradle' : 'dichotomous_dragon_tree',
        canopy: darkBg ? 'scifi_biolum_plasma_globes' : 'crystal_prism_crown',
        surface: 'biolum_nodule_pustules',
        hanging: darkBg ? 'tethered_scifi_lantern_globes' : 'none',
        bark: 'scifi_biolum_veins',
        tonal: darkBg ? 'bioluminescent_abyss' : 'iridescent_chitin',
        tip: darkBg ? 'scifi_plasma_orb' : 'faceted_crystal_gem',
        headTopo: darkBg ? 'none' : 'crystal_spire_cluster',
        colTrunk: lowerCol,
        colMain: vf.colorLeafMain || '#06b6d4',
        colTip: upperCol,
        colFlower: vf.colorFlower || upperCol,
        colAccent: vf.colorAccent || '#a855f7',
      });
    }

    if (vf.dominantHueCategory === 'violet') {
      const isRadial = spiky > 0.3 || upW > 0.52;
      return buildFromSpec({
        name: darkBg ? 'Flor Xenobotánica Violácea' : isRadial ? 'Pasiflora / Estrella Violácea' : 'Campanas Péndulas Violáceas',
        sci: 'Violaceum morphologica',
        summary: 'Morfología floral violácea/magenta adaptada a la silueta y proporciones de la imagen.',
        base: darkBg ? 'exoplanetary_crater' : 'mossy_forest_floor',
        bg: darkBg ? 'abyss_biolum' : 'dark_studio',
        stem: darkBg ? 'scifi_tendril_cradle' : 'herbaceous_curved_stalk',
        canopy: darkBg
          ? 'scifi_voronoi_ova_balloons'
          : isRadial
          ? 'passionflower_filament_corona'
          : 'hanging_bell_cluster',
        surface: darkBg ? 'biolum_nodule_pustules' : 'smooth_striated',
        hanging: darkBg ? 'tethered_scifi_lantern_globes' : 'curling_tendrils',
        bark: darkBg ? 'scifi_biolum_veins' : 'smooth_ash',
        tonal: darkBg ? 'bioluminescent_abyss' : 'natural_botanical',
        tip: darkBg ? 'scifi_plasma_orb' : 'cupped_bell_calyx',
        basal: darkBg ? 'none' : 'broad_rosette_leaves',
        colTrunk: lowerCol,
        colMain: vf.colorLeafMain || '#7c3aed',
        colTip: upperCol,
        colFlower: vf.colorFlower || upperCol,
        colAccent: vf.colorAccent || '#38bdf8',
      });
    }

    if (vf.dominantHueCategory === 'crimson' || vf.dominantHueCategory === 'golden') {
      const hasMultiClusters = clusters >= 5 && capIsl >= 2.1;
      // Detectar Heliconia / Inflorescencia tropical péndula (alta relación alto/ancho + rojo/dorado + masa colgante)
      const isPendulousTropical =
        ar >= 1.15 &&
        (topDens <= 0.54 || (spiky >= 0.26 && upW <= 0.62 && lowW >= 0.24));

      if (hasMultiClusters && darkBg && (vf.dominantHueCategory === 'golden' || vf.warmOrangeRatio > 0.12)) {
        // Handled cleanly by isFungiUmbelColony right below
      } else if (isPendulousTropical) {
        const safeMain = isDesaturatedOrBeigeHex(vf.colorLeafMain) ? '#dc2626' : vf.colorLeafMain;
        const safeTip = isDesaturatedOrBeigeHex(upperCol) ? '#facc15' : upperCol;
        return buildFromSpec({
          name: 'Heliconia Péndula de Brácteas Escarlata',
          sci: 'Heliconia rostrata var.',
          summary:
            'Inflorescencia tropical colgante en zigzag con brácteas rojas ribeteadas en amarillo y follaje basal.',
          base: 'mossy_forest_floor',
          bg: darkBg ? 'dark_studio' : 'daylight_arch',
          stem: 'herbaceous_curved_stalk',
          canopy: 'heliconia_bract_candelabra',
          surface: 'smooth_striated',
          hanging: 'none',
          bark: 'smooth_ash',
          tonal: 'picotee_rimmed_petal',
          stemCount: 1,
          petalOpenness: 0.68,
          basal: vf.hasGreenBasalStem ? 'broad_rosette_leaves' : 'none',
          h: clamp(ar * 3.1, 3.4, 5.2, 4.4),
          r: 0.26,
          leafScale: 1.32,
          colTrunk: vf.hasGreenBasalStem && !isDesaturatedOrBeigeHex(lowerCol) ? lowerCol : '#2e6f21',
          colMain: safeMain,
          colTip: safeTip,
          colFlower: isDesaturatedOrBeigeHex(vf.colorFlower) ? '#ef4444' : vf.colorFlower,
          colAccent: '#84cc16',
        });
      } else if (ar < 0.98 && lowW >= upW * 0.85 && spiky > 0.25) {
        return buildFromSpec({
          name: 'Roseta / Suculenta Cromática de Roca',
          sci: 'Crassulaceae rosulata',
          summary: 'Roseta carnosa de hojas/pétalos radiales en la paleta extraída de la imagen.',
          base: 'mossy_forest_floor',
          bg: darkBg ? 'dark_studio' : 'daylight_arch',
          stem: 'rosette_cluster',
          canopy: 'succulent_fleshy_rosettes',
          surface: 'smooth_striated',
          hanging: 'none',
          bark: 'smooth_ash',
          tonal: 'natural_botanical',
          basal: vf.hasGreenBasalStem ? 'broad_rosette_leaves' : 'none',
          h: 3.4,
          r: 0.36,
          colTrunk: lowerCol,
          colMain: vf.colorLeafMain || '#be185d',
          colTip: upperCol,
          colFlower: upperCol,
          colAccent: vf.colorAccent || '#f472b6',
        });
      } else if (spiky >= 0.30 && upW >= 0.48) {
        return buildFromSpec({
          name: 'Pasiflora / Corona Estrellada de Filamentos',
          sci: 'Passiflora radiata',
          summary: 'Corola radial con corona de filamentos y brácteas abiertas según el contorno detectado.',
          base: 'mossy_forest_floor',
          bg: darkBg ? 'dark_studio' : 'daylight_arch',
          stem: 'herbaceous_curved_stalk',
          canopy: 'passionflower_filament_corona',
          surface: 'smooth_striated',
          hanging: 'curling_tendrils',
          bark: 'smooth_ash',
          tonal: 'natural_botanical',
          stemCount: 1,
          petalOpenness: 0.78,
          basal: vf.hasGreenBasalStem ? 'broad_rosette_leaves' : 'none',
          colTrunk: lowerCol,
          colMain: isDesaturatedOrBeigeHex(vf.colorLeafMain) ? '#dc2626' : vf.colorLeafMain,
          colTip: isDesaturatedOrBeigeHex(upperCol) ? '#facc15' : upperCol,
          colFlower: isDesaturatedOrBeigeHex(vf.colorFlower) ? '#ef4444' : vf.colorFlower,
          colAccent: vf.colorAccent || '#fde047',
        });
      } else {
        const isLotusLike = upW >= 0.48 && apexW >= 0.42;
        return buildFromSpec({
          name: isLotusLike ? 'Corola Floral / Loto Esculpido' : 'Flor Esculpida en Tallo Fino',
          sci: 'Magnoliophyta speciosa',
          summary: 'Tallo único limpio con follaje basal y corola floral orgánica en los colores exactos de la fotografía.',
          base: 'mossy_forest_floor',
          bg: darkBg ? 'dark_studio' : 'daylight_arch',
          stem: 'herbaceous_curved_stalk',
          canopy: isLotusLike ? 'lotus_magnolia_corolla_crown' : 'custom_flower_corolla',
          surface: 'smooth_striated',
          hanging: 'none',
          bark: 'smooth_ash',
          tonal: 'natural_botanical',
          stemCount: 1,
          lobeCount: 8,
          petalOpenness: clamp(upW * 1.15, 0.32, 0.85, 0.55),
          tip: 'micro_floret_star',
          basal: vf.hasGreenBasalStem ? 'broad_rosette_leaves' : 'long_grass_blades',
          latheProfileRadii: silRadii,
          h: clamp(ar * 3.2, 2.8, 4.8, 3.8),
          r: 0.24,
          leafScale: 1.35,
          colTrunk: vf.hasGreenBasalStem ? lowerCol : '#2e6b27',
          colMain: vf.colorLeafMain || upperCol,
          colTip: upperCol,
          colFlower: vf.colorFlower || upperCol,
          colAccent: vf.colorAccent || '#fde047',
        });
      }
    }

    if (typeof vf.iridescentScore === 'number' && vf.iridescentScore >= 0.42 && upW < 0.55) {
      return buildFromSpec({
        name: 'Espiral Cónica Xenobotánica Moteada',
        sci: 'Xenomyxa spiralis',
        summary: 'Espira cónica enrollada en hélice con textura moteada y tonos vivos extraídos de la imagen.',
        base: 'mossy_forest_floor',
        bg: darkBg ? 'dark_studio' : 'abyss_biolum',
        stem: 'spiral_volute_vine',
        canopy: 'procedural_lathe_head',
        surface: 'biolum_nodule_pustules',
        hanging: 'curling_tendrils',
        bark: 'scifi_biolum_veins',
        tonal: 'iridescent_chitin',
        tip: 'spotted_spore_dome',
        headTopo: 'revolved_lathe_chalice',
      });
    }

    if (vf.dominantHueCategory === 'green' && archetype !== 'mossy_deadwood_trunk') {
      if (ar < 0.95 || lowW > upW + 0.08) {
        return buildFromSpec({
          name: spiky > 0.32 ? 'Conífera / Roseta Acicular' : 'Roseta Suculenta Esculpida',
          sci: 'Agavophyta compacta',
          summary: 'Morfología verde compacta con base ancha extraída de la silueta de la imagen.',
          base: 'alpine_granite',
          bg: darkBg ? 'dark_studio' : 'daylight_arch',
          stem: spiky > 0.32 ? 'gnarled_bonsai' : 'rosette_cluster',
          canopy: spiky > 0.32 ? 'conifer_needle_brushes' : 'succulent_fleshy_rosettes',
          surface: 'armored_dragon_scales',
          hanging: 'none',
          bark: 'pine_plates',
          tonal: 'natural_botanical',
        });
      }
      if (spiky > 0.34) {
        return buildFromSpec({
          name: 'Helecho / Fronda Pinnada Tropical',
          sci: 'Pteridophyta pinnata',
          summary: 'Frondes pinnadas arqueadas detectadas por el contorno dentado verde de la imagen.',
          base: 'mossy_forest_floor',
          bg: darkBg ? 'dark_studio' : 'daylight_arch',
          stem: 'dichotomous_dragon_tree',
          canopy: 'pinnate_fern_palm_fronds',
          surface: 'moss_lichen_bark',
          hanging: 'spanish_moss_epiphyte_drapes',
          bark: 'palm_rings',
          tonal: 'natural_botanical',
          basal: 'fern_fiddleheads',
        });
      }
      if (topDens > 0.56) {
        return buildFromSpec({
          name: 'Monstera / Hoja Tropical Fenestrada',
          sci: 'Philodendron fenestratum',
          summary: 'Copa foliar verde amplia con hojas fenestradas y raíces aéreas.',
          base: 'mossy_forest_floor',
          bg: darkBg ? 'dark_studio' : 'daylight_arch',
          stem: 'creeping_rhizome_runners',
          canopy: 'fenestrated_monstera_leaves',
          surface: 'strangler_root_web',
          hanging: 'aerial_root_curtains',
          bark: 'strangler_vine_lattice',
          tonal: 'natural_botanical',
        });
      }
    }
  }

  const isFungiUmbelColony =
    notes.includes('hongo') ||
    notes.includes('seta') ||
    notes.includes('espora') ||
    notes.includes('colonia') ||
    notes.includes('micel') ||
    archetype === 'fungi_umbel_colony';

  const isBudOrLotus =
    !isFungiUmbelColony &&
    archetype !== 'gnarled_bonsai_cloud' &&
    (notes.includes('capullo') ||
      notes.includes('flor') ||
      notes.includes('loto') ||
      notes.includes('rosa') ||
      notes.includes('pétalo') ||
      notes.includes('petalo') ||
      archetype === 'flower_bud_stalk');

  const isThorny =
    !isFungiUmbelColony &&
    !isBudOrLotus &&
    (notes.includes('espin') ||
      notes.includes('spine') ||
      notes.includes('corona') ||
      notes.includes('aloe') ||
      notes.includes('suculent') ||
      notes.includes('garra') ||
      archetype === 'spiny_claw_rosette');

  const isSpiralVine =
    !isFungiUmbelColony &&
    !isBudOrLotus &&
    !isThorny &&
    (notes.includes('espiral') ||
      notes.includes('liana') ||
      notes.includes('enredadera') ||
      notes.includes('voluta') ||
      archetype === 'spiral_volute_vine');

  const isCrimsonBonsai =
    !isFungiUmbelColony &&
    !isBudOrLotus &&
    !isThorny &&
    !isSpiralVine &&
    (notes.includes('bonsai') ||
      notes.includes('bonsái') ||
      notes.includes('nube') ||
      archetype === 'gnarled_bonsai_cloud');

  const isWeeping =
    !isFungiUmbelColony &&
    !isBudOrLotus &&
    !isThorny &&
    !isSpiralVine &&
    !isCrimsonBonsai &&
    (notes.includes('sauce') ||
      notes.includes('llorón') ||
      notes.includes('pendul') ||
      notes.includes('cascada') ||
      archetype === 'weeping_tree');

  // 1. COLONIA DE DOMOS / UMBELAS FÚNGICAS BIOLUMINISCENTES (como la imagen de domos naranjas con motas y filamentos)
  if (isFungiUmbelColony) {

    const detectedStems = Math.round(
      clamp(
        Math.max(
          (vf.vividClusterCount || 6) + 1,
          Math.round((vf.midStemIslands || 3.5) * 2.2)
        ),
        6,
        11,
        8
      )
    );
    const spotDensity = clamp(
      typeof vf.capSpotVariance === 'number' && vf.capSpotVariance > 0.1
        ? 0.55 + vf.capSpotVariance * 0.45
        : 0.82,
      0.35,
      0.98,
      0.85
    );
    const domeHeight = clamp(
      vf.aspectRatio && vf.aspectRatio > 1.1 ? 0.58 : 0.48,
      0.35,
      0.85,
      0.56
    );

    const isAmberOrange =
      vf.dominantHueCategory === 'golden' ||
      vf.dominantHueCategory === 'crimson' ||
      (typeof vf.warmOrangeRatio === 'number' && vf.warmOrangeRatio > 0.08);

    return sanitizeAiPayload(
      {
        identifiedName: isAmberOrange
          ? 'Colonia de Umbelas Bioluminiscentes Moteadas'
          : 'Colonia de Domos Fúngicos & Filamentos',
        scientificName: isAmberOrange
          ? 'Mycena aurantiaca var. filifera'
          : 'Umbellamyces bioluminescens',
        reasoningSummary:
          'Colonia de tallos esbeltos curvados a distintas alturas coronados por domos acampanados con motas oscuras en relieve, láminas inferiores, filamentos colgantes luminosos y brotes jóvenes en la base.',
        recommendedBase: 'mossy_forest_floor',
        recommendedBg: 'dark_studio',
        customElement: {
          name: 'Colonia de Domos Moteados & Filamentos sobre Tallos Esbeltos',
          stemStructure: 'multi_stalk_umbel_colony',
          canopyElement: 'custom_fungi_cap',
          surfaceElement: 'smooth_striated',
          hangingElement: 'weeping_filaments',
          spiralTurns: 1.15,
          spiralArms: detectedStems,
          stemCount: detectedStems,
          trunkBentS: clamp(vf.trunkSCurve, 0.18, 0.65, 0.32),
          branchSpread: clamp(vf.upperWidthRatio, 0.45, 0.95, 0.68),
          capDomeHeight: domeHeight,
          capSpotDensity: spotDensity,
          gillCount: 24,
          thornDensity: 0.0,
          thornLength: 0.4,
          filamentCount: 28,
          filamentLength: 1.35,
          padLayers: 6,
          lobeCount: 8,
          cupDepth: 0.62,
        },
        params: {
          engine: 'composed_custom',
          foliageType: 'ai_custom_element',
          tonalMode: 'natural_botanical',
          height: 5.5,
          radius: 0.34,
          gnarl: 0.44,
          leafScale: 1.25,
          leafDensity: 5,
          showRoots: true,
          emissiveIntensity: 0.46,
          wetnessGloss: 0.55,
          colorTrunk: isAmberOrange ? '#261b18' : vf.colorTrunk || '#2b1e19',
          colorLeafMain: isAmberOrange ? '#d9531e' : vf.colorLeafMain || '#d9531e',
          colorLeafTip: isAmberOrange ? '#f59e0b' : vf.colorLeafTip || '#f59e0b',
          colorFlower: isAmberOrange ? '#ef4444' : vf.colorFlower || '#ef4444',
          colorAccent: isAmberOrange ? '#2b1810' : vf.colorAccent || '#2b1810',
        },
      },
      vf
    );
  }

  // 2. CAPULLO FLORAL / COROLA ESCULTÓRICA O BULBO DE REVOLUCIÓN
  if (isBudOrLotus) {
    const openness = clamp(
      typeof vf.upperWidthRatio === 'number' ? (vf.upperWidthRatio - 0.2) * 1.1 : 0.25,
      0.15,
      0.85,
      0.28
    );
    const isGoldenBulb = vf.dominantHueCategory === 'golden' || vf.dominantHueCategory === 'earthy';
    return sanitizeAiPayload(
      {
        identifiedName: isGoldenBulb ? 'Bulbo Cáliz Ámbar Esculpido' : 'Capullo Floral Trenzado',
        scientificName: isGoldenBulb ? 'Xenobulbus aureus' : 'Xenolotus purpureus',
        reasoningSummary: isGoldenBulb
          ? 'Cáliz bulboso acanalado en tonos ámbar y ocre sobre base leñosa robusta con lóbulos convergentes.'
          : 'Capullo floral acopado de pétalos cóncavos carmesí-violáceos con estambres interiores soldado sobre un tallo de fibras leñosas trenzadas y raíces.',
        recommendedBase: isGoldenBulb ? 'mossy_forest_floor' : 'exoplanetary_crater',
        recommendedBg: vf.isDarkSceneBg ? 'dark_studio' : 'pure_white',
        customElement: {
          name: isGoldenBulb ? 'Bulbo Cáliz Esculpido sobre Base Caudex' : 'Capullo Floral sobre Tallo Trenzado',
          stemStructure: isGoldenBulb ? 'baobab_pachycaul_bottle' : 'gnarled_bonsai',
          canopyElement: isGoldenBulb ? 'custom_spline_leaf_crown' : 'custom_flower_corolla',
          surfaceElement: isGoldenBulb ? 'armored_dragon_scales' : 'braided_vines',
          hangingElement: isGoldenBulb ? 'none' : 'curling_tendrils',
          synthesizedHeadTopology: isGoldenBulb ? 'spline_petal_corona' : 'none',
          petalContourProfile: isGoldenBulb
            ? [0.22, 0.78, 1.05, 0.95, 0.68, 0.34, 0.08]
            : [0.14, 0.62, 0.98, 0.72, 0.94, 0.42, 0.08],
          petalCupping: isGoldenBulb ? 0.68 : 0.38,
          petalTwistDeg: isGoldenBulb ? 8 : 14,
          petalMarginWave: isGoldenBulb ? 0.12 : 0.16,
          spiralTurns: 1.25,
          spiralArms: 1,
          stemCount: 1,
          trunkBentS: clamp(vf.trunkSCurve, 0.15, 0.65, 0.25),
          petalOpenness: isGoldenBulb ? 0.22 : openness,
          thornDensity: 0.25,
          thornLength: 0.8,
          filamentCount: isGoldenBulb ? 0 : 14,
          filamentLength: 0.9,
          padLayers: isGoldenBulb ? 2 : 1,
          lobeCount: isGoldenBulb ? 6 : 9,
          cupDepth: 0.78,
        },
        params: {
          engine: 'composed_custom',
          foliageType: 'ai_custom_element',
          barkType: isGoldenBulb ? 'gnarled_olive_burl' : 'fibrous_redwood',
          tonalMode: 'natural_botanical',
          height: isGoldenBulb ? 3.8 : 4.8,
          radius: isGoldenBulb ? 0.48 : 0.36,
          gnarl: 0.42,
          leafScale: 1.25,
          leafDensity: 5,
          showRoots: true,
          colorTrunk: vf.colorTrunk || (isGoldenBulb ? '#4a3c24' : '#4a3528'),
          colorLeafMain: vf.colorLeafMain || (isGoldenBulb ? '#d97706' : '#9f1239'),
          colorLeafTip: vf.colorLeafTip || (isGoldenBulb ? '#fbbf24' : '#fb7185'),
          colorFlower: vf.colorFlower || (isGoldenBulb ? '#f59e0b' : '#e11d48'),
          colorAccent: vf.colorAccent || (isGoldenBulb ? '#fef08a' : '#fda4af'),
        },
      },
      vf
    );
  }

  // 3. CORONA RADIAL DE GARRAS / HOJAS CARNOSAS ESPINOSAS
  if (isThorny) {
    const detectedArms = Math.round(
      clamp((vf.midStemIslands || 4) * 2.2, 6, 12, 9)
    );
    return sanitizeAiPayload(
      {
        identifiedName: 'Corona de Hojas Carnosas & Espinas',
        scientificName: 'Aloe ferox var. rubra',
        reasoningSummary:
          'Corona radial de hojas suculentas carnosas curvadas hacia adentro y erizadas de espinas marginales sobre caudex leñoso.',
        recommendedBase: 'desert_dunes',
        recommendedBg: 'dark_studio',
        customElement: {
          name: 'Corona Radial de Hojas Carnosas Espinosas',
          stemStructure: 'thorny_horn_crown',
          canopyElement: 'thorn_spur_clusters',
          surfaceElement: 'curved_thorns_spines',
          hangingElement: 'mycelial_fuzz',
          spiralTurns: 1.15,
          spiralArms: detectedArms,
          stemCount: detectedArms,
          thornDensity: 0.92,
          thornLength: 1.25,
          filamentCount: 14,
          filamentLength: 0.7,
          padLayers: 5,
          lobeCount: 6,
          cupDepth: 0.45,
        },
        params: {
          engine: 'composed_custom',
          foliageType: 'ai_custom_element',
          tonalMode: 'natural_botanical',
          height: 4.4,
          radius: 0.38,
          gnarl: 0.45,
          leafScale: 1.22,
          leafDensity: 5,
          showRoots: true,
          colorTrunk: vf.colorTrunk || '#4a3222',
          colorLeafMain: vf.colorLeafMain || '#991b1b',
          colorLeafTip: vf.colorLeafTip || '#ef4444',
          colorFlower: vf.colorFlower || '#dc2626',
          colorAccent: vf.colorAccent || '#fef08a',
        },
      },
      vf
    );
  }

  // 4. BONSÁI RETORCIDO EN S CON NUBES ESTRATIFICADAS Y FILAMENTOS
  if (isCrimsonBonsai) {
    return sanitizeAiPayload(
      {
        identifiedName: 'Bonsái Nube Carmesí & Filamentos',
        scientificName: 'Acer rubrum var. nebulosa',
        reasoningSummary:
          'Combinación modular de tronco bonsái retorcido en S con sub-ramas leñosas, copas estratificadas en nube carmesí y filamentos colgantes.',
        recommendedBase: 'alpine_granite',
        recommendedBg: 'dark_studio',
        customElement: {
          name: 'Nube Bonsái & Filamentos Colgantes',
          stemStructure: 'gnarled_bonsai',
          canopyElement: 'cloud_bonsai_pads',
          surfaceElement: 'moss_lichen_bark',
          hangingElement: 'weeping_filaments',
          spiralTurns: 1.25,
          spiralArms: 5,
          trunkBentS: clamp(vf.trunkSCurve, 0.35, 0.85, 0.55),
          branchSpread: clamp(vf.upperWidthRatio, 0.48, 0.95, 0.68),
          thornDensity: 0.1,
          thornLength: 0.5,
          filamentCount: 26,
          filamentLength: 1.28,
          padLayers: 7,
          lobeCount: 7,
          cupDepth: 0.25,
        },
        params: {
          engine: 'composed_custom',
          foliageType: 'ai_custom_element',
          tonalMode: 'natural_botanical',
          height: 5.4,
          radius: 0.44,
          gnarl: 0.65,
          leafScale: 1.25,
          leafDensity: 5,
          showRoots: true,
          colorTrunk: vf.colorTrunk || '#3b231e',
          colorLeafMain: vf.colorLeafMain || '#881322',
          colorLeafTip: vf.colorLeafTip || '#dc2626',
          colorFlower: vf.colorFlower || '#ef4444',
          colorAccent: vf.colorAccent || '#f87171',
        },
      },
      vf
    );
  }

  // 5. LIANA VOLUTA EN ESPIRAL & ZARCILLOS
  if (isSpiralVine) {
    return sanitizeAiPayload(
      {
        identifiedName: 'Liana Voluta en Espiral & Zarcillos',
        scientificName: 'Liana voluta spiralis',
        reasoningSummary:
          'Combinación modular de tallos leñosos trenzados en doble voluta espiral, hojas adheridas a lo largo del tallo y zarcillos rizados.',
        recommendedBase: 'mossy_forest_floor',
        recommendedBg: 'dark_studio',
        customElement: {
          name: 'Voluta Espiral Trenzada con Zarcillos',
          stemStructure: 'spiral_volute_vine',
          canopyElement: 'stem_hugging_leaves',
          surfaceElement: 'braided_vines',
          hangingElement: 'curling_tendrils',
          spiralTurns: 1.5,
          spiralArms: 2,
          thornDensity: 0.12,
          thornLength: 0.6,
          filamentCount: 22,
          filamentLength: 1.1,
          padLayers: 5,
          lobeCount: 5,
          cupDepth: 0.2,
        },
        params: {
          engine: 'composed_custom',
          foliageType: 'ai_custom_element',
          tonalMode: 'natural_botanical',
          height: 5.2,
          radius: 0.34,
          gnarl: 0.55,
          leafScale: 1.18,
          leafDensity: 5,
          showRoots: true,
          colorTrunk: vf.colorTrunk || '#523a28',
          colorLeafMain: vf.colorLeafMain || '#3f7d20',
          colorLeafTip: vf.colorLeafTip || '#84cc16',
          colorFlower: vf.colorFlower || '#a3e635',
          colorAccent: vf.colorAccent || '#65a30d',
        },
      },
      vf
    );
  }

  // 6. ÁRBOL PÉNDULO / EN CASCADA CON RAMAS ARQUEADAS Y HOJAS ESCULPIDAS
  if (isWeeping) {
    return sanitizeAiPayload(
      {
        identifiedName: 'Árbol Péndulo de Copa en Cascada',
        scientificName: 'Salix morphologica pendula',
        reasoningSummary:
          'Tronco leñoso con ramas primarias y secundarias arqueadas en cascada, láminas foliares lanceoladas a medida y filamentos péndulos.',
        recommendedBase: 'temperate_forest',
        recommendedBg: 'dark_studio',
        customElement: {
          name: 'Ramas Péndulas & Láminas Foliares en Cascada',
          stemStructure: 'weeping_willow',
          canopyElement: 'custom_leaf_lamina',
          surfaceElement: 'moss_lichen_bark',
          hangingElement: 'weeping_filaments',
          spiralTurns: 1.15,
          spiralArms: 5,
          stemCount: 5,
          trunkBentS: clamp(vf.trunkSCurve, 0.18, 0.7, 0.34),
          branchSpread: clamp(vf.upperWidthRatio, 0.5, 1.0, 0.72),
          branchDroop: 0.62,
          leafSerration: clamp(vf.edgeSpikiness, 0.15, 0.85, 0.42),
          thornDensity: 0.08,
          thornLength: 0.5,
          filamentCount: 24,
          filamentLength: 1.3,
          padLayers: 6,
          lobeCount: 7,
          cupDepth: 0.22,
        },
        params: {
          engine: 'composed_custom',
          foliageType: 'ai_custom_element',
          tonalMode: 'natural_botanical',
          height: 5.4,
          radius: 0.4,
          gnarl: 0.48,
          leafScale: 1.2,
          leafDensity: 5,
          showRoots: true,
          colorTrunk: vf.colorTrunk || '#4a3525',
          colorLeafMain: vf.colorLeafMain || '#3f7d20',
          colorLeafTip: vf.colorLeafTip || '#84cc16',
          colorFlower: vf.colorFlower || '#a3e635',
          colorAccent: vf.colorAccent || '#65a30d',
        },
      },
      vf
    );
  }

  // 7. ÁRBOL RAMIFICADO SIMPODIAL CON TRONCO, RAMAS EN Y & HOJAS ESCULPIDAS A MEDIDA
  const boughs = Math.round(clamp((vf.midStemIslands || 2.5) * 1.8, 4, 7, 5));
  return sanitizeAiPayload(
    {
      identifiedName: 'Árbol Ramificado de Hojas Esculpidas',
      scientificName: 'Arborea sympodialis sp.',
      reasoningSummary:
        'Tronco principal esculpido a medida con ramas primarias y ramillas secundarias bifurcadas en Y, rosetas de hojas nervadas y paleta cromática extraída de la imagen.',
      recommendedBase: 'temperate_forest',
      recommendedBg: 'dark_studio',
      customElement: {
        name: 'Tronco Bifurcado en Y & Láminas Foliares Nervadas',
        stemStructure: 'sympodial_tree',
        canopyElement: 'custom_leaf_lamina',
        surfaceElement: 'moss_lichen_bark',
        hangingElement: 'hanging_pods_berries',
        spiralTurns: 1.15,
        spiralArms: boughs,
        stemCount: boughs,
        trunkBentS: clamp(vf.trunkSCurve, 0.15, 0.75, 0.32),
        branchSpread: clamp(vf.upperWidthRatio, 0.42, 0.95, 0.65),
        branchDroop: 0.18,
        leafSerration: clamp(vf.edgeSpikiness, 0.15, 0.85, 0.42),
        thornDensity: 0.1,
        thornLength: 0.5,
        filamentCount: 16,
        filamentLength: 0.85,
        padLayers: 6,
        lobeCount: 7,
        cupDepth: 0.25,
      },
      params: {
        engine: 'composed_custom',
        foliageType: 'ai_custom_element',
        tonalMode: 'natural_botanical',
        height: 5.3,
        radius: 0.4,
        gnarl: 0.48,
        leafScale: 1.22,
        leafDensity: 5,
        showRoots: true,
        colorTrunk: vf.colorTrunk || '#523a28',
        colorLeafMain: vf.colorLeafMain || '#3f7d20',
        colorLeafTip: vf.colorLeafTip || '#84cc16',
        colorFlower: vf.colorFlower || '#e11d48',
        colorAccent: vf.colorAccent || '#f59e0b',
      },
    },
    vf
  );
}

/**
 * Extracts a JSON object from raw LLM text (useful for Ollama / LM Studio / Llama.cpp responses)
 */
function extractJsonFromText(text: string): any {
  const cleaned = text
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const tryParse = (candidate: string): any | null => {
    try {
      return JSON.parse(candidate);
    } catch {
      return null;
    }
  };

  const direct = tryParse(cleaned);
  if (direct) return direct;

  const firstBrace = cleaned.indexOf('{');
  if (firstBrace === -1) {
    throw new Error('La respuesta del modelo local no contenía JSON válido.');
  }

  const lastBrace = cleaned.lastIndexOf('}');
  let slice =
    lastBrace > firstBrace ? cleaned.slice(firstBrace, lastBrace + 1) : cleaned.slice(firstBrace);

  // Repair common small-VLM JSON quirks: trailing commas, unescaped newlines, missing closing braces
  const repairJson = (s: string): string => {
    let out = s
      .replace(/,\s*([}\]])/g, '$1')
      .replace(/[\u0000-\u0019]+/g, ' ');
    // Balance unclosed braces/brackets if output was truncated
    let openBraces = 0;
    let openBrackets = 0;
    let inStr = false;
    let esc = false;
    for (let i = 0; i < out.length; i++) {
      const ch = out[i];
      if (esc) {
        esc = false;
        continue;
      }
      if (ch === '\\') {
        esc = true;
        continue;
      }
      if (ch === '"') {
        inStr = !inStr;
        continue;
      }
      if (!inStr) {
        if (ch === '{') openBraces++;
        else if (ch === '}') openBraces--;
        else if (ch === '[') openBrackets++;
        else if (ch === ']') openBrackets--;
      }
    }
    if (inStr) out += '"';
    out = out.replace(/,\s*$/, '');
    while (openBrackets > 0) {
      out += ']';
      openBrackets--;
    }
    while (openBraces > 0) {
      out += '}';
      openBraces--;
    }
    return out;
  };

  const parsedSlice = tryParse(slice) || tryParse(repairJson(slice));
  if (parsedSlice) return parsedSlice;

  // Last-resort regex field rescue for 3B local models with a broken quote/comma
  const grabStr = (key: string): string | undefined => {
    const m = slice.match(new RegExp(`"${key}"\\s*:\\s*"([^"]*)"`, 'i'));
    return m ? m[1] : undefined;
  };
  const rescuedName = grabStr('identifiedName') || grabStr('name');
  const rescuedStem = grabStr('stemStructure');
  const rescuedCanopy = grabStr('canopyElement');
  if (rescuedName || rescuedStem || rescuedCanopy) {
    return {
      kingdom: grabStr('kingdom'),
      subfamily: grabStr('subfamily'),
      identifiedName: rescuedName || 'Espécimen Ollama IA',
      scientificName: grabStr('scientificName') || 'Botanica composita sp.',
      reasoningSummary: grabStr('reasoningSummary') || 'Diseño botánico recuperado desde Ollama.',
      recommendedBase: grabStr('recommendedBase') || 'mossy_forest_floor',
      recommendedBg: grabStr('recommendedBg') || 'dark_studio',
      customElement: {
        name: rescuedName || 'Elemento Ollama IA',
        stemStructure: rescuedStem,
        canopyElement: rescuedCanopy,
        surfaceElement: grabStr('surfaceElement'),
        hangingElement: grabStr('hangingElement'),
        synthesizedTipPrimitive: grabStr('synthesizedTipPrimitive'),
        synthesizedBasalFoliage: grabStr('synthesizedBasalFoliage'),
      },
      params: {
        barkType: grabStr('barkType'),
        tonalMode: grabStr('tonalMode'),
        colorTrunk: grabStr('colorTrunk'),
        colorLeafMain: grabStr('colorLeafMain'),
        colorLeafTip: grabStr('colorLeafTip'),
        colorFlower: grabStr('colorFlower'),
        colorAccent: grabStr('colorAccent'),
      },
    };
  }

  throw new Error('La respuesta del modelo local no contenía JSON válido.');
}

const LOCAL_JSON_PROMPT_TEMPLATE = `Analiza la imagen botánica y devuelve EXCLUSIVAMENTE un objeto JSON válido (sin markdown ni texto extra).
Si la forma de la flor/hoja/cáliz NO encaja con ninguna pieza existente, usa "procedural_lathe_head" (con latheProfileRadii de 6 números) o "custom_spline_leaf_crown" (con petalContourProfile de 7 números).
Estructura exacta:
{
  "kingdom": "flower | succulent_cactus | herb_fern_plant | fungus_mushroom | coral_marine | carnivorous_trap | alien_crystal_xeno | tree_bonsai",
  "subfamily": "id_subfamilia_del_reino",
  "identifiedName": "Nombre real en español",
  "scientificName": "Nombre científico",
  "reasoningSummary": "Morfología, piezas elegidas/creadas y shader",
  "recommendedBase": "mossy_forest_floor | desert_dunes | alpine_granite | temperate_forest | aquatic_reef_seabed | exoplanetary_crater",
  "recommendedBg": "dark_studio",
  "customElement": {
    "name": "Nombre de la pieza",
    "stemStructure": "herbaceous_curved_stalk | multi_stalk_umbel_colony | sympodial_tree | gnarled_bonsai | ebony_fluted_bonsai_arch | weeping_willow | rosette_cluster | caudex_rosette_branch_tree | thorny_horn_crown | spiral_volute_vine | serpentine_mossy_deadwood | strangler_root_cage | baobab_pachycaul_bottle | dichotomous_dragon_tree | braided_helix_trunks | segmented_bamboo_equisetum | creeping_rhizome_runners | scifi_tendril_cradle | scaled_armored_caudex | segmented_siphon_tubes | swollen_ovary_calyx_stem",
    "canopyElement": "lotus_magnolia_corolla_crown | spotted_orchid_labellum_corolla | spherical_bubble_umbel | conical_floral_spike | king_protea_crown | heliconia_bract_candelabra | hanging_bell_cluster | succulent_fleshy_rosettes | curled_horn_rosette | spiny_crater_dragon_orb | cloud_bonsai_pads | conifer_needle_brushes | palmate_maple_star_leaves | caladium_heart_leaf_cluster | fenestrated_monstera_leaves | pinnate_fern_palm_fronds | moss_velvet_mantle | custom_fungi_cap | lacy_veil_spiked_mushroom | terraced_pagoda_caps | curled_witchhat_mushroom_cap | coral_clavaria_fingers | crater_tentacle_anemone | toothed_venus_jaw_trap | carnivorous_nepenthes_pitchers | crystal_prism_crown | scifi_biolum_plasma_globes | procedural_lathe_head | custom_spline_leaf_crown",
    "surfaceElement": "smooth_striated | moss_lichen_bark | braided_vines | curved_thorns_spines | cactus_areole_spine_bursts | armored_dragon_scales | rhomboid_pinecone_scales | biolum_nodule_pustules | fleshy_tubercles_warts",
    "hangingElement": "none | weeping_filaments | curling_tendrils | mycelial_fuzz | hanging_pods_berries | aerial_root_curtains | tethered_scifi_lantern_globes",
    "synthesizedHeadTopology": "none | spherical_umbel_rays | layered_petal_starburst | hanging_bell_raceme | revolved_lathe_chalice | crystal_spire_cluster | spline_petal_corona",
    "synthesizedTipPrimitive": "none | iridescent_bubble | dewy_droplet | micro_floret_star | cupped_bell_calyx | faceted_crystal_gem | spotted_spore_dome | bryophyte_moss_pad | scifi_plasma_orb | granulated_berry_cluster",
    "synthesizedBasalFoliage": "none | long_grass_blades | broad_rosette_leaves | spiny_succulent_claws | fern_fiddleheads | baby_umbel_sprouts",
    "petalOpenness": 0.7,
    "stemCount": 1,
    "lobeCount": 6,
    "aiNewPartsReport": "Piezas reutilizadas o esculpidas a medida"
  },
  "params": {
    "engine": "composed_custom",
    "foliageType": "ai_custom_element",
    "barkType": "smooth_ash",
    "tonalMode": "natural_botanical",
    "patternScale": 1.15,
    "patternContrast": 0.82,
    "emissiveIntensity": 0.15,
    "wetnessGloss": 0.3,
    "translucency": 0.0,
    "height": 4.2,
    "radius": 0.28,
    "gnarl": 0.35,
    "leafScale": 1.2,
    "leafDensity": 5,
    "showRoots": true,
    "colorTrunk": "#523a28",
    "colorLeafMain": "#2e7d32",
    "colorLeafTip": "#84cc16",
    "colorFlower": "#f472b6",
    "colorAccent": "#facc15"
  }
}`;

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'arborea-studio-pro' });
  });

  // ---------------------------------------------------------------------------
  // Parts Library catalog: manifest + 4-angle render sheets
  // ---------------------------------------------------------------------------
  const partsLibraryDir = path.join(currentDir, 'docs', 'parts-library');
  const partsManifestPath = path.join(partsLibraryDir, 'parts_manifest.json');
  const partsRendersDir = path.join(partsLibraryDir, 'renders');

  app.get('/api/catalog/manifest', (_req: Request, res: Response) => {
    try {
      if (!fs.existsSync(partsManifestPath)) {
        return res.status(404).json({
          error: 'No existe docs/parts-library/parts_manifest.json.',
          hint: 'Ejecuta: npm.cmd run catalog:export',
        });
      }
      res.type('application/json').send(fs.readFileSync(partsManifestPath, 'utf8'));
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'No se pudo leer el manifiesto.',
      });
    }
  });

  app.post('/api/catalog/save-render', (req: Request, res: Response) => {
    const { filename, dataUrl } = (req.body || {}) as {
      filename?: unknown;
      dataUrl?: unknown;
    };

    if (
      typeof filename !== 'string' ||
      !/^[a-z0-9][a-z0-9_-]*\.png$/i.test(filename)
    ) {
      return res.status(400).json({
        error: 'filename inválido. Debe ser "<categoria>_<id>.png" sin rutas.',
      });
    }
    if (
      typeof dataUrl !== 'string' ||
      !dataUrl.startsWith('data:image/png;base64,')
    ) {
      return res.status(400).json({ error: 'dataUrl debe ser un PNG base64.' });
    }

    const base64 = dataUrl.slice('data:image/png;base64,'.length);
    const buffer = Buffer.from(base64, 'base64');
    if (buffer.length < 1000) {
      return res.status(400).json({ error: 'El PNG recibido está vacío o corrupto.' });
    }
    if (buffer.length > 12 * 1024 * 1024) {
      return res.status(413).json({ error: 'El PNG supera el límite de 12 MB.' });
    }

    try {
      fs.mkdirSync(partsRendersDir, { recursive: true });
      const target = path.join(partsRendersDir, filename);
      fs.writeFileSync(target, buffer);
      res.json({
        ok: true,
        path: `docs/parts-library/renders/${filename}`,
        bytes: buffer.length,
      });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'No se pudo guardar el PNG.',
      });
    }
  });

  app.get('/api/catalog/renders', (_req: Request, res: Response) => {
    try {
      const files = fs.existsSync(partsRendersDir)
        ? fs
            .readdirSync(partsRendersDir)
            .filter((file) => file.toLowerCase().endsWith('.png'))
            .sort()
        : [];
      res.json({ count: files.length, files });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'No se pudo listar renders.',
      });
    }
  });

  // Endpoint to query local models installed in Ollama / LM Studio / Llama.cpp when running on local PC
  app.post('/api/ai/local-models', async (req: Request, res: Response) => {
    const { provider, endpointUrl } = req.body || {};
    try {
      if (provider === 'ollama') {
        const base = (
          typeof endpointUrl === 'string' && endpointUrl.trim()
            ? endpointUrl.trim()
            : process.env.OLLAMA_HOST || 'http://127.0.0.1:11434'
        ).replace(/\/+$/, '');

        const r = await fetch(`${base}/api/tags`, {
          signal: AbortSignal.timeout(3500),
        });
        if (!r.ok) {
          res.status(502).json({ error: `Ollama respondió con HTTP ${r.status}` });
          return;
        }
        const data: any = await r.json();
        const models: string[] = Array.isArray(data?.models)
          ? data.models.map((m: any) => String(m.name || m.model || '')).filter(Boolean)
          : [];
        res.json({ ok: true, provider: 'ollama', models });
        return;
      }

      if (provider === 'lmstudio' || provider === 'llamacpp_openai') {
        const defaultUrl =
          provider === 'lmstudio' ? 'http://127.0.0.1:1234/v1' : 'http://127.0.0.1:8080/v1';
        const base = (
          typeof endpointUrl === 'string' && endpointUrl.trim()
            ? endpointUrl.trim()
            : defaultUrl
        ).replace(/\/+$/, '');

        const modelsUrl = base.endsWith('/v1') ? `${base}/models` : `${base}/v1/models`;
        const r = await fetch(modelsUrl, {
          signal: AbortSignal.timeout(3500),
        });
        if (!r.ok) {
          res.status(502).json({ error: `Servidor local respondió con HTTP ${r.status}` });
          return;
        }
        const data: any = await r.json();
        const models: string[] = Array.isArray(data?.data)
          ? data.data.map((m: any) => String(m.id || '')).filter(Boolean)
          : [];
        res.json({ ok: true, provider, models });
        return;
      }

      res.json({ ok: true, provider: provider || 'cloud_default', models: [] });
    } catch (err: any) {
      res.status(503).json({
        ok: false,
        error:
          err?.message ||
          'No se pudo conectar al servidor IA local desde el backend. Asegúrate de que Ollama / LM Studio esté en ejecución.',
      });
    }
  });

  const VALID_TRUNK_SHAPES = new Set([
    'bottle_swollen',
    'gnarled_curved',
    'straight_tall',
    'multi_stalk',
    'rosette_no_trunk',
    'vine_spiral',
    'herbaceous_stalk',
  ]);

  const VALID_CANOPY_TYPES = new Set([
    'blossom_pads',
    'dense_leaves',
    'needles',
    'succulent_rosette',
    'mushroom_cap',
    'solitary_flower',
    'fronds',
    'coral_fingers',
    'unique_shape',
  ]);

  const IDENTIFY_SPECIES_PROMPT = `Eres un botánico experto. Mira la imagen e identifica el organismo principal IGNORANDO el fondo (cielo, rocas, suelo, pared).
Si son columnas, dedos o torres verticales cubiertas de nódulos/pólipos SIN flor ni corona abierta en la punta (p.ej. coral columnar/tuberculado), usa canopyType "coral_fingers" y trunkShape "multi_stalk" (NO lo llames "Anémona" ni "Aseroe" si no tiene tentáculos radiales en la cima).
Devuelve EXCLUSIVAMENTE un JSON válido con estos campos exactos:
{
  "speciesCommon": "Nombre común exacto en español (ej: Baobab en floración, Bonsái de arce rojo, Orquídea Phalaenopsis, Amanita muscaria)",
  "scientificName": "Nombre científico aproximado",
  "kingdom": "flower | succulent_cactus | tree_bonsai | herb_fern_plant | fungus_mushroom | coral_marine | carnivorous_trap | alien_crystal_xeno",
  "trunkShape": "bottle_swollen | gnarled_curved | straight_tall | multi_stalk | rosette_no_trunk | vine_spiral | herbaceous_stalk",
  "canopyType": "blossom_pads | dense_leaves | needles | succulent_rosette | mushroom_cap | solitary_flower | fronds | coral_fingers | unique_shape",
  "trueColors": {
    "trunk": "#hex_del_tronco_o_tallo_real",
    "foliageOrPetals": "#hex_principal_de_hojas_o_petalos_SIN_cielo",
    "accent": "#hex_de_flores_puntas_o_manchas"
  },
  "surfaceTraits": ["smooth_bark | moss | thorns | flowers | no_moss"],
  "isTranslucent": false,
  "isSpotted": false,
  "isWeeping": false
}`;

  const IDENTIFY_SPECIES_SCHEMA = {
    type: Type.OBJECT,
    properties: {
      speciesCommon: { type: Type.STRING },
      scientificName: { type: Type.STRING },
      kingdom: { type: Type.STRING, enum: Array.from(VALID_KINGDOMS) },
      trunkShape: { type: Type.STRING, enum: Array.from(VALID_TRUNK_SHAPES) },
      canopyType: { type: Type.STRING, enum: Array.from(VALID_CANOPY_TYPES) },
      trueColors: {
        type: Type.OBJECT,
        properties: {
          trunk: { type: Type.STRING },
          foliageOrPetals: { type: Type.STRING },
          accent: { type: Type.STRING },
        },
        required: ['trunk', 'foliageOrPetals', 'accent'],
      },
      surfaceTraits: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
      },
      isTranslucent: { type: Type.BOOLEAN },
      isSpotted: { type: Type.BOOLEAN },
      isWeeping: { type: Type.BOOLEAN },
    },
    required: ['speciesCommon', 'scientificName', 'kingdom', 'trunkShape', 'canopyType', 'trueColors'],
  };

  const sanitizeIdentificationPayload = (raw: any) => {
    const tc = raw?.trueColors || {};
    return {
      speciesCommon:
        typeof raw?.speciesCommon === 'string' && raw.speciesCommon.trim()
          ? raw.speciesCommon.trim().slice(0, 80)
          : 'Espécimen Botánico',
      scientificName:
        typeof raw?.scientificName === 'string' && raw.scientificName.trim()
          ? raw.scientificName.trim().slice(0, 80)
          : 'Botanica sp.',
      kingdom: pickEnum(raw?.kingdom, VALID_KINGDOMS, 'tree_bonsai'),
      trunkShape: pickEnum(raw?.trunkShape, VALID_TRUNK_SHAPES, 'straight_tall'),
      canopyType: pickEnum(raw?.canopyType, VALID_CANOPY_TYPES, 'dense_leaves'),
      trueColors: {
        trunk: sanitizeHex(tc.trunk, '#583e2a'),
        foliageOrPetals: sanitizeHex(tc.foliageOrPetals, '#3f7a1d'),
        accent: sanitizeHex(tc.accent, '#f472b6'),
      },
      surfaceTraits: Array.isArray(raw?.surfaceTraits)
        ? raw.surfaceTraits.filter((x: unknown): x is string => typeof x === 'string').slice(0, 6)
        : undefined,
      isTranslucent: Boolean(raw?.isTranslucent),
      isSpotted: Boolean(raw?.isSpotted),
      isWeeping: Boolean(raw?.isWeeping),
    };
  };

  app.post('/api/ai/identify-species', async (req: Request, res: Response) => {
    const { imageBase64, mimeType, userNotes, visionFeatures, aiConfig } = req.body || {};
    if (typeof imageBase64 !== 'string' || imageBase64.length < 32) {
      res.status(400).json({ error: 'Imagen no válida para identificación.' });
      return;
    }

    const cleanBase64 = imageBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
    const safeMime =
      typeof mimeType === 'string' &&
      ['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(mimeType)
        ? mimeType
        : 'image/jpeg';
    const provider: string = aiConfig?.provider || 'cloud_default';
    const notesBlock =
      typeof userNotes === 'string' && userNotes.trim().length > 0
        ? `\nNota del usuario: "${userNotes.trim().slice(0, 200)}"`
        : '';
    const promptWithNotes = `${IDENTIFY_SPECIES_PROMPT}${notesBlock}`;

    // 1. OLLAMA LOCAL (rápido: num_predict: 320, sin format:'json' en qwen3-vl, resolviendo tag de visión)
    if (provider === 'ollama') {
      const base = (
        aiConfig?.endpointUrl ||
        process.env.OLLAMA_HOST ||
        'http://127.0.0.1:11434'
      ).replace(/\/+$/, '');
      let model = aiConfig?.modelName || 'llama3.2-vision';
      const isVisionModel = (m: string) =>
        /vision|vl\b|qwen2\.?5?-?vl|qwen3-?vl|llava|bakllava|moondream|minicpm-?v|pixtral|gemma3|mistral-small3|internvl|cogvlm|llama4|granite3\.2-vision/i.test(
          m || ''
        );

      try {
        try {
          const tagsR = await fetch(`${base}/api/tags`, { signal: AbortSignal.timeout(1800) });
          if (tagsR.ok) {
            const tagsD: any = await tagsR.json();
            const list: string[] = Array.isArray(tagsD?.models)
              ? tagsD.models.map((m: any) => String(m.name || m.model || '')).filter(Boolean)
              : [];
            if (list.length > 0) {
              const exactOrPrefix = list.find((m) => m === model || m.startsWith(`${model}:`));
              const preferredVision = list.find((m) => isVisionModel(m));
              model =
                exactOrPrefix && isVisionModel(exactOrPrefix)
                  ? exactOrPrefix
                  : preferredVision || exactOrPrefix || list[0];
            }
          }
        } catch {
          // keep configured model if /api/tags unavailable
        }

        const isQwen3Vl = /qwen3-?vl/i.test(model);
        const callIdentifyOllama = (useJson: boolean, sendThink: boolean) => {
          const bodyObj: any = {
            model,
            stream: false,
            options: { temperature: 0.1, num_predict: 320, num_ctx: 2048 },
            messages: [{ role: 'user', content: promptWithNotes, images: [cleanBase64] }],
          };
          if (sendThink) bodyObj.think = false;
          if (useJson) bodyObj.format = 'json';
          return fetch(`${base}/api/chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(bodyObj),
            signal: AbortSignal.timeout(35000),
          });
        };

        let r = await callIdentifyOllama(!isQwen3Vl, true);
        if (!r.ok && (r.status === 400 || r.status === 500)) {
          r = await callIdentifyOllama(false, false);
        }
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const d: any = await r.json();
        const parsed = extractJsonFromText(
          d?.message?.content || d?.response || d?.message?.thinking || ''
        );
        res.json({
          ok: true,
          identification: sanitizeIdentificationPayload(parsed),
          providerUsed: `Ollama (${model})`,
        });
        return;
      } catch (err: any) {
        console.warn('Error en /api/ai/identify-species Ollama:', err?.message);
      }
    }

    // 2. LM STUDIO / LLAMA.CPP LOCAL
    if (provider === 'lmstudio' || provider === 'llamacpp_openai') {
      const defaultUrl =
        provider === 'lmstudio' ? 'http://127.0.0.1:1234/v1' : 'http://127.0.0.1:8080/v1';
      const base = (aiConfig?.endpointUrl || defaultUrl).replace(/\/+$/, '');
      const url = base.endsWith('/v1') ? `${base}/chat/completions` : `${base}/v1/chat/completions`;
      const model = aiConfig?.modelName || 'local-vision-model';

      try {
        const r = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model,
            temperature: 0.1,
            max_tokens: 320,
            messages: [
              {
                role: 'user',
                content: [
                  { type: 'text', text: promptWithNotes },
                  { type: 'image_url', image_url: { url: `data:${safeMime};base64,${cleanBase64}` } },
                ],
              },
            ],
          }),
          signal: AbortSignal.timeout(25000),
        });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const d: any = await r.json();
        const parsed = extractJsonFromText(d?.choices?.[0]?.message?.content || '');
        res.json({
          ok: true,
          identification: sanitizeIdentificationPayload(parsed),
          providerUsed: `${provider} (${model})`,
        });
        return;
      } catch (err: any) {
        console.warn(`Error en /api/ai/identify-species ${provider}:`, err?.message);
      }
    }

    // 3. CLOUD AI (Gemini 2.5 Flash)
    const geminiCfg = getConfiguredGeminiKey();
    let cloudFailHint = '';
    if (provider === 'cloud_default' && geminiCfg.issue) {
      cloudFailHint = ` · ${geminiCfg.issue}`;
    }
    if (provider === 'cloud_default' && geminiCfg.key) {
      const ai = new GoogleGenAI({
        apiKey: geminiCfg.key,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });
      const identifyModels = ['gemini-3.5-flash', 'gemini-3-flash-preview', 'gemini-3.8-flash'];
      for (const mId of identifyModels) {
        try {
          const response = await Promise.race([
            ai.models.generateContent({
              model: mId,
              contents: [
                { inlineData: { mimeType: safeMime, data: cleanBase64 } },
                { text: promptWithNotes },
              ],
              config: {
                responseMimeType: 'application/json',
                temperature: 0.1,
                thinkingConfig: { thinkingBudget: 0 },
                responseSchema: IDENTIFY_SPECIES_SCHEMA,
              },
            }),
            new Promise<never>((_, reject) =>
              setTimeout(() => reject(new Error('Timeout Paso 1 Cloud')), mId === 'gemini-3.5-flash' ? 26000 : 15000)
            ),
          ]);
          const rawText = response.text;
          if (rawText) {
            const parsed = extractJsonFromText(rawText);
            res.json({
              ok: true,
              identification: sanitizeIdentificationPayload(parsed),
              providerUsed: `Cloud Vision IA (${mId})`,
            });
            return;
          }
        } catch (err: any) {
          console.warn(`Error en /api/ai/identify-species Cloud (${mId}):`, err?.message);
          cloudFailHint = ` · Gemini rechazó la petición (${String(err?.message || 'Error').slice(0, 60)})`;
        }
      }
    }

    // Fallback to heuristic pre-scan from visionFeatures (never blocks offline/no-key setups)
    const fallback = buildVisionFallbackPayload(visionFeatures, userNotes);
    const fbStem = fallback.customElement?.stemStructure || '';
    const fbCanopy = fallback.customElement?.canopyElement || '';
    const fbKingdom = fallback.kingdom || 'tree_bonsai';
    res.json({
      ok: true,
      identification: {
        speciesCommon: fallback.identifiedName,
        scientificName: fallback.scientificName,
        kingdom: fbKingdom,
        trunkShape:
          fbStem === 'baobab_pachycaul_bottle'
            ? 'bottle_swollen'
            : fbStem === 'ebony_fluted_bonsai_arch' || fbStem === 'gnarled_bonsai'
            ? 'gnarled_curved'
            : fbStem === 'multi_stalk_umbel_colony'
            ? 'multi_stalk'
            : fbStem === 'rosette_cluster' || fbKingdom === 'alien_crystal_xeno'
            ? 'rosette_no_trunk'
            : fbStem === 'spiral_volute_vine'
            ? 'vine_spiral'
            : fbStem === 'herbaceous_curved_stalk' || fbStem === 'swollen_ovary_calyx_stem'
            ? 'herbaceous_stalk'
            : 'straight_tall',
        canopyType:
          (fallback.params?.foliageType as string) === 'blossom_clusters' ||
          fallback.customElement?.hangingElement === 'weeping_filaments'
            ? 'blossom_pads'
            : fbCanopy === 'conifer_needle_brushes'
            ? 'needles'
            : fbCanopy === 'custom_fungi_cap' ||
              fbCanopy === 'lacy_veil_spiked_mushroom' ||
              fbCanopy === 'terraced_pagoda_caps' ||
              fbCanopy === 'curled_witchhat_mushroom_cap' ||
              fbKingdom === 'fungus_mushroom'
            ? 'mushroom_cap'
            : fbCanopy === 'succulent_fleshy_rosettes' ||
              fbCanopy === 'curled_horn_rosette' ||
              fbCanopy === 'spiny_crater_dragon_orb' ||
              fbKingdom === 'succulent_cactus'
            ? 'succulent_rosette'
            : fbCanopy === 'coral_clavaria_fingers' ||
              fbCanopy === 'crater_tentacle_anemone' ||
              fbKingdom === 'coral_marine'
            ? 'coral_fingers'
            : fbCanopy === 'pinnate_fern_palm_fronds' ||
              fbCanopy === 'caladium_heart_leaf_cluster' ||
              fbCanopy === 'fenestrated_monstera_leaves' ||
              fbKingdom === 'herb_fern_plant'
            ? 'fronds'
            : fbCanopy === 'lotus_magnolia_corolla_crown' ||
              fbCanopy === 'spotted_orchid_labellum_corolla' ||
              fbCanopy === 'spherical_bubble_umbel' ||
              fbCanopy === 'conical_floral_spike' ||
              fbCanopy === 'king_protea_crown' ||
              fbKingdom === 'flower' ||
              fbKingdom === 'carnivorous_trap'
            ? 'solitary_flower'
            : fbCanopy === 'crystal_prism_crown' || fbKingdom === 'alien_crystal_xeno'
            ? 'unique_shape'
            : 'dense_leaves',
        trueColors: {
          trunk: fallback.params?.colorTrunk || '#523a28',
          foliageOrPetals: fallback.params?.colorLeafMain || '#2e7d32',
          accent: fallback.params?.colorAccent || '#facc15',
        },
      },
      providerUsed: `Pre-escaneo Servidor${cloudFailHint}`,
    });
  });

  const TEXT_TO_3D_SCHEMA = {
    type: Type.OBJECT,
    properties: {
      kingdom: {
        type: Type.STRING,
        enum: [
          'flower',
          'succulent_cactus',
          'tree_bonsai',
          'herb_fern_plant',
          'fungus_mushroom',
          'coral_marine',
          'carnivorous_trap',
          'alien_crystal_xeno',
        ],
      },
      subfamily: { type: Type.STRING },
      identifiedName: { type: Type.STRING },
      scientificName: { type: Type.STRING },
      reasoningSummary: { type: Type.STRING },
      recommendedBase: {
        type: Type.STRING,
        enum: [
          'mossy_forest_floor',
          'desert_dunes',
          'alpine_granite',
          'temperate_forest',
          'aquatic_reef_seabed',
          'exoplanetary_crater',
        ],
      },
      recommendedBg: { type: Type.STRING },
      customElement: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          stemStructure: { type: Type.STRING },
          canopyElement: { type: Type.STRING },
          surfaceElement: { type: Type.STRING },
          hangingElement: { type: Type.STRING },
          synthesizedHeadTopology: {
            type: Type.STRING,
            enum: [
              'none',
              'spherical_umbel_rays',
              'revolved_lathe_chalice',
              'layered_petal_starburst',
              'hanging_bell_raceme',
              'spline_petal_corona',
            ],
          },
          synthesizedTipPrimitive: { type: Type.STRING },
          synthesizedBasalFoliage: {
            type: Type.STRING,
            enum: ['none', 'long_grass_blades', 'broad_rosette_leaves', 'spiny_succulent_claws'],
          },
          stemCount: { type: Type.NUMBER },
          lobeCount: { type: Type.NUMBER },
          petalOpenness: { type: Type.NUMBER },
          branchSpread: { type: Type.NUMBER },
          trunkBentS: { type: Type.NUMBER },
          latheProfileRadii: {
            type: Type.ARRAY,
            items: { type: Type.NUMBER },
          },
          petalContourProfile: {
            type: Type.ARRAY,
            items: { type: Type.NUMBER },
          },
          petalCupping: { type: Type.NUMBER },
          petalTwistDeg: { type: Type.NUMBER },
          petalMarginWave: { type: Type.NUMBER },
        },
        required: ['name', 'stemStructure', 'canopyElement', 'surfaceElement', 'hangingElement'],
      },
      params: {
        type: Type.OBJECT,
        properties: {
          barkType: { type: Type.STRING },
          tonalMode: { type: Type.STRING },
          foliageType: { type: Type.STRING },
          height: { type: Type.NUMBER },
          radius: { type: Type.NUMBER },
          leafScale: { type: Type.NUMBER },
          emissiveIntensity: { type: Type.NUMBER },
          wetnessGloss: { type: Type.NUMBER },
          iridescenceAmount: { type: Type.NUMBER },
          translucency: { type: Type.NUMBER },
          multiColorEnabled: { type: Type.BOOLEAN },
          multiColorPalette: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          colorTrunk: { type: Type.STRING },
          colorLeafMain: { type: Type.STRING },
          colorLeafTip: { type: Type.STRING },
          colorFlower: { type: Type.STRING },
          colorAccent: { type: Type.STRING },
        },
        required: [
          'barkType',
          'tonalMode',
          'height',
          'radius',
          'colorTrunk',
          'colorLeafMain',
          'colorLeafTip',
          'colorFlower',
          'colorAccent',
        ],
      },
    },
    required: [
      'kingdom',
      'subfamily',
      'identifiedName',
      'scientificName',
      'reasoningSummary',
      'recommendedBase',
      'customElement',
      'params',
    ],
  };

  app.post('/api/ai/design-from-text', async (req: Request, res: Response) => {
    const { description, kingdomGuide, customParts } = req.body || {};
    if (typeof description !== 'string' || description.trim().length < 2) {
      res.status(400).json({ ok: false, error: 'Escribe el nombre o descripción de la especie.' });
      return;
    }

    const geminiCfg = getConfiguredGeminiKey();
    if (!geminiCfg.key) {
      res.status(503).json({
        ok: false,
        error: geminiCfg.issue || 'Falta configurar GEMINI_API_KEY en el archivo .env del servidor.',
      });
      return;
    }
    const apiKey = geminiCfg.key;

    const libraryBlock =
      Array.isArray(customParts) && customParts.length > 0
        ? `\nPIEZAS GUARDADAS EN LA BIBLIOTECA DEL USUARIO (reutilízalas si encajan):\n${customParts
            .slice(0, 14)
            .map((p: any) => `- [${p?.category || 'parte'}] "${p?.name || 'Pieza'}": ${JSON.stringify(p?.element || {})}`)
            .join('\n')}`
        : '';

    const textPrompt = `Eres el Botánico Taxonomista y Technical Artist 3D de Arborea Studio Pro.
El usuario quiere crear esta especie desde cero:
"${description.trim()}"

TAREA EN 2 FASES INTERNAS:
1) Analiza la especie real (o fantástica): determina su reino botánico exacto, porte, tipo de tronco/tallo, anatomía de la copa/flor/sombrero, corteza PBR, shader tonal y paleta cromática real en 5 hexadecimales (sin colores lavados ni cielo).
2) Construye el plano 3D modular:
   - Si existe una pieza compatible en los reinos o en la biblioteca del usuario, REUTILÍZALA.
   - Si la silueta de la flor, hoja, sombrero o cáliz NO existe en el catálogo, DISEÑA UNA PIEZA NUEVA usando:
     * "canopyElement": "procedural_lathe_head" + "synthesizedHeadTopology": "revolved_lathe_chalice" + "latheProfileRadii": [6 números de 0.1 a 1.3 de base a ápice] (para setas raras, jarras, bulbos, urnas o cálices).
     * "canopyElement": "custom_spline_leaf_crown" + "synthesizedHeadTopology": "spline_petal_corona" + "petalContourProfile": [7 números de 0.05 a 1.25], "petalCupping": (-0.5..0.9), "petalTwistDeg": (0..65), "petalMarginWave": (0..0.4) (para hojas o pétalos con contorno propio).
   - En árboles/bonsáis reales ("tree_bonsai") usa SIEMPRE copas arbóreas ("cloud_bonsai_pads", "conifer_needle_brushes", "palmate_maple_star_leaves", "pinnate_fern_palm_fronds", "prehistoric_strap_cycad_crown") y nunca "procedural_lathe_head".

CATÁLOGO DE REINOS Y PIEZAS NATIVAS:
${typeof kingdomGuide === 'string' ? kingdomGuide : ''}${libraryBlock}

CORTEZAS PBR VÁLIDAS (barkType):
birch_lenticels, amber_peeling_bark, paperbark_melaleuca, exfoliating_plates, bungeana_white_camouflage, plated_conifer, orange_fissure_pine, deep_fissured, ancient_crag_oak, stringybark_cedar, twisted_juniper_fibers, smooth_beech_lichen, lichen_crust_stone, eucalyptus_rainbow, mossy_deadwood, ceiba_spiny_bark, palm_ringed_bark, bamboo_culm, cactus_ribs, cork_oak_quercus, smooth_ash.

SHADERS VÁLIDOS (tonalMode):
natural_botanical, bioluminescent_abyss, voronoi_cracked, iridescent_chitin, translucent_jelly, tri_tone_xenogradient, striated_banded, spotted_orchid_mottled, velvet_spore_dust, veined_vascular_rib, phosphor_mycelial_rim, freckled_polka_spots, jaguar_rosette_mottled, zebra_tiger_stripes, stained_glass_venation, marbled_polychrome_swirl, picotee_rimmed_petal, cosmic_speckled_dust, iridescent_dragon_scales, chlorophyll_variegated, caladium_neon_vein, dalmatian_ink_splatter, rainbow_umbel_spectrum, obsidian_gold_ember_rim, nebula_biolum_crystal, translucent_crystal_glass, biolum_translucent_fungi.

Devuelve exclusivamente el JSON del esquema.`;

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });
      const textModels = ['gemini-3.5-flash', 'gemini-3-flash-preview', 'gemini-3.8-flash'];
      let parsed: any = null;
      let usedModel = textModels[0];
      let lastErr: any = null;
      for (const mId of textModels) {
        try {
          const response = await Promise.race([
            ai.models.generateContent({
              model: mId,
              contents: [{ text: textPrompt }],
              config: {
                responseMimeType: 'application/json',
                responseSchema: TEXT_TO_3D_SCHEMA,
                temperature: 0.25,
                thinkingConfig: { thinkingBudget: 0 },
              },
            }),
            new Promise<never>((_, reject) =>
              setTimeout(() => reject(new Error('Timeout esperando respuesta de Gemini (Texto → 3D)')), 28000)
            ),
          ]);

          const candidate = extractJsonFromText(response.text || '');
          if (candidate && candidate.customElement && candidate.params) {
            parsed = candidate;
            usedModel = mId;
            break;
          }
        } catch (err: any) {
          lastErr = err;
        }
      }
      if (!parsed) {
        throw lastErr || new Error('Gemini devolvió un plano incompleto.');
      }

      res.json({
        ok: true,
        result: parsed,
        providerUsed: `Gemini (${usedModel} · Texto → 3D)`,
      });
    } catch (err: any) {
      res.status(502).json({
        ok: false,
        error: err?.message || 'Error generando especie desde texto con Gemini.',
      });
    }
  });

  app.post('/api/ai/design-plant', async (req: Request, res: Response) => {
    const {
      imageBase64,
      mimeType,
      userNotes,
      visionFeatures,
      aiConfig,
      customParts,
      confirmedIdentification,
    } = req.body || {};
    if (typeof imageBase64 !== 'string' || imageBase64.length < 32) {
      res.status(400).json({ error: 'Debes adjuntar una imagen válida de la planta o árbol.' });
      return;
    }

    const provider: string = aiConfig?.provider || 'cloud_default';
    const autoFallback: boolean = aiConfig?.autoFallback !== false;
    const temperature: number = clamp(aiConfig?.temperature, 0.0, 1.2, 0.35);

    const safeMime =
      typeof mimeType === 'string' &&
      ['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(mimeType)
        ? mimeType
        : 'image/jpeg';

    const cleanBase64 = imageBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');

    const confirmedIdHint =
      confirmedIdentification && typeof confirmedIdentification === 'object'
        ? `\nPaso 1 confirmado por usuario: Especie="${confirmedIdentification.speciesCommon || ''}" (${confirmedIdentification.scientificName || ''}), reino="${confirmedIdentification.kingdom || ''}", formaTronco="${confirmedIdentification.trunkShape || ''}", tipoCopa="${confirmedIdentification.canopyType || ''}", colores=${JSON.stringify(confirmedIdentification.trueColors || {})}.`
        : '';

    const notesBlock =
      typeof userNotes === 'string' && userNotes.trim().length > 0
        ? `\nIndicaciones del usuario: "${userNotes.trim().slice(0, 350)}"${confirmedIdHint}`
        : confirmedIdHint;

    const paletteOnlyHint = visionFeatures
      ? `\nReferencia aproximada de paleta cromática de la foto (confía primero en lo que ves en la imagen): proporcionAltoAncho=${visionFeatures.aspectRatio}, base=${visionFeatures.colorTrunk}, principal=${visionFeatures.colorLeafMain}, punta=${visionFeatures.colorLeafTip}, flor=${visionFeatures.colorFlower}, acento=${visionFeatures.colorAccent}.`
      : '';

    const visionHint = visionFeatures
      ? `\nAnálisis morfológico 2D de la imagen (Flood-Fill + Raycasting Multi-Intervalo): proporcionAltoAncho=${visionFeatures.aspectRatio}, columnasRamaMax=${visionFeatures.maxBranchColumns ?? 1}, tieneHuecosMultiRama=${Boolean(visionFeatures.hasMultiBranchGaps)}, alturaFinTallo=${visionFeatures.stemTopFrac ?? 0.28}, perfilAnchuraSilueta=${JSON.stringify(visionFeatures.silhouetteRadii || [])}, colorSuperior=${visionFeatures.colorUpper || visionFeatures.colorLeafTip}, colorInferior=${visionFeatures.colorLower || visionFeatures.colorTrunk}, scoreIridiscencia=${visionFeatures.iridescentScore ?? 0}, talloVerdeBasal=${visionFeatures.hasGreenBasalStem ?? false}, tronco=${visionFeatures.colorTrunk}, colorPrincipal=${visionFeatures.colorLeafMain}, colorPunta=${visionFeatures.colorLeafTip}, colorFlor=${visionFeatures.colorFlower}, acento=${visionFeatures.colorAccent}.`
      : '';

    let customPartsContext = '';
    if (Array.isArray(customParts) && customParts.length > 0) {
      customPartsContext = `\n\n=== BIBLIOTECA DE PARTES GUARDADAS (${Math.min(12, customParts.length)}) ===\n`;
      customParts.slice(0, 12).forEach((part: any) => {
        const el = part?.element || {};
        const extra = [
          el.hangingElement && el.hangingElement !== 'none' ? `hanging=${el.hangingElement}` : '',
          el.synthesizedTipPrimitive && el.synthesizedTipPrimitive !== 'none' ? `tip=${el.synthesizedTipPrimitive}` : '',
          Array.isArray(el.latheProfileRadii) ? `lathe=${JSON.stringify(el.latheProfileRadii)}` : '',
          Array.isArray(el.petalContourProfile) ? `spline=${JSON.stringify(el.petalContourProfile)}` : '',
        ]
          .filter(Boolean)
          .join(', ');
        customPartsContext += `- [${part?.name || el?.name || 'Parte'}]: stem=${el.stemStructure || '-'}, canopy=${el.canopyElement || '-'}, surface=${el.surfaceElement || '-'}${extra ? `, ${extra}` : ''}\n`;
      });
    }


    // ─────────────────────────────────────────────────────────────────────────
    // OPTION 1: OFFLINE LOCAL COMPUTER VISION ENGINE (Instant, Zero LLM)
    // ─────────────────────────────────────────────────────────────────────────
    if (provider === 'local_vision_offline') {
      const synthesized = buildVisionFallbackPayload(visionFeatures, userNotes);
      res.json({ result: synthesized, providerUsed: 'local_vision_offline' });
      return;
    }

    // Helper to query a local Ollama model (used explicitly or as auto-fallback when Cloud fails)
    const runOllamaVisionChat = async (ollamaBase: string, ollamaModel: string) => {
      // Keep system prompt compact for local Ollama models so smaller context windows (4k-8k) never hit HTTP 400
      const compactPartsForLocal =
        Array.isArray(customParts) && customParts.length > 0
          ? `\nPiezas clave disponibles: ${customParts
              .slice(0, 12)
              .map((p: any) => `${p?.name || 'Parte'}(${p?.element?.stemStructure || '-'}/${p?.element?.canopyElement || '-'})`)
              .join(', ')}.`
          : '';
      const compactLocalSystemPrompt = `Eres un diseñador botánico 3D. Analiza la imagen y devuelve SOLO JSON válido.\n${LOCAL_JSON_PROMPT_TEMPLATE}${compactPartsForLocal}`;
      let activeModel = ollamaModel;
      const sendOllamaChat = async (
        withImage: boolean,
        useJsonFormat = true,
        modelOverride?: string,
        sendThinkFlag = true
      ) => {
        const targetModel = modelOverride || activeModel;
        const bodyObj: any = {
          model: targetModel,
          stream: false,
          options: { temperature, num_predict: 700, num_ctx: 4096 },
          messages: [
            { role: 'system', content: compactLocalSystemPrompt },
            withImage
              ? {
                  role: 'user',
                  content: `Identifica primero qué flor, seta, suculenta, planta, coral o árbol aparece en esta imagen y devuelve el JSON de configuración 3D.${paletteOnlyHint}${notesBlock}`,
                  images: [cleanBase64],
                }
              : {
                  role: 'user',
                  content: `Diseña en JSON 3D una planta/flor/seta/árbol acorde a estas mediciones y notas (el modelo actual es solo texto):${visionHint}${notesBlock}`,
                },
          ],
        };
        if (sendThinkFlag) bodyObj.think = false;
        if (useJsonFormat) bodyObj.format = 'json';
        return fetch(`${ollamaBase}/api/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(bodyObj),
          signal: AbortSignal.timeout(120000),
        });
      };

      const isQwen3VlModel = /qwen3-?vl/i.test(activeModel);
      let ollamaRes = await sendOllamaChat(true, !isQwen3VlModel, undefined, true);
      let usedTextOnlyFallback = false;

      if (ollamaRes.status === 404) {
        try {
          const tagsR = await fetch(`${ollamaBase}/api/tags`, { signal: AbortSignal.timeout(2000) });
          if (tagsR.ok) {
            const tagsD: any = await tagsR.json();
            const models: string[] = Array.isArray(tagsD?.models)
              ? tagsD.models.map((m: any) => String(m?.name || m?.model || '')).filter(Boolean)
              : [];
            if (models.length > 0) {
              activeModel =
                models.find((m) =>
                  /vision|vl\b|qwen2\.?5?-?vl|qwen3-?vl|llava|bakllava|moondream|minicpm-?v|pixtral|gemma3/i.test(m)
                ) || models[0];
              ollamaRes = await sendOllamaChat(true, !/qwen3-?vl/i.test(activeModel), activeModel, true);
            }
          }
        } catch {
          // keep original 404 response
        }
      }

      if (!ollamaRes.ok) {
        const errText = await ollamaRes.text().catch(() => '');
        const lowerErr = errText.toLowerCase();
        // Retry without format:'json' or think:false if Ollama returned 400/500 (e.g. qwen3-vl)
        if (
          (ollamaRes.status === 400 || ollamaRes.status === 500) &&
          !lowerErr.includes('multimodal') &&
          !lowerErr.includes('does not support image')
        ) {
          ollamaRes = await sendOllamaChat(true, false, activeModel, false);
        }
        if (!ollamaRes.ok && ollamaRes.status === 400) {
          // Fallback to text-only if the selected Ollama model does not support images
          ollamaRes = await sendOllamaChat(false, !/qwen3-?vl/i.test(activeModel), activeModel, false);
          usedTextOnlyFallback = true;
          if (!ollamaRes.ok) {
            const retryErr = await ollamaRes.text().catch(() => '');
            throw new Error(`HTTP ${ollamaRes.status}: ${retryErr.slice(0, 140)}`);
          }
        } else if (!ollamaRes.ok) {
          throw new Error(`HTTP ${ollamaRes.status}: ${errText.slice(0, 140)}`);
        }
      }

      const ollamaData: any = await ollamaRes.json();
      const rawContent =
        ollamaData?.message?.content || ollamaData?.response || ollamaData?.message?.thinking || '';
      const parsed = extractJsonFromText(rawContent);
      const sanitized = sanitizeAiPayload(parsed, visionFeatures);
      return { sanitized, usedTextOnlyFallback, resolvedModel: activeModel };
    };

    // ─────────────────────────────────────────────────────────────────────────
    // OPTION 2: OLLAMA LOCAL VISION ENGINE (http://127.0.0.1:11434)
    // ─────────────────────────────────────────────────────────────────────────
    if (provider === 'ollama') {
      const ollamaBase = (
        typeof aiConfig?.endpointUrl === 'string' && aiConfig.endpointUrl.trim()
          ? aiConfig.endpointUrl.trim()
          : process.env.OLLAMA_HOST || 'http://127.0.0.1:11434'
      ).replace(/\/+$/, '');
      const ollamaModel =
        typeof aiConfig?.modelName === 'string' && aiConfig.modelName.trim()
          ? aiConfig.modelName.trim()
          : 'llama3.2-vision';

      try {
        const { sanitized, usedTextOnlyFallback, resolvedModel } = await runOllamaVisionChat(
          ollamaBase,
          ollamaModel
        );
        res.json({
          result: sanitized,
          providerUsed: usedTextOnlyFallback
            ? `Ollama (${resolvedModel} · solo texto)`
            : `Ollama (${resolvedModel})`,
        });
        return;
      } catch (err: any) {
        const reason = String(err?.message || 'error').slice(0, 60);
        console.warn('Error llamando a Ollama desde servidor:', err?.message);
        if (!autoFallback) {
          res.status(502).json({
            error: `No se pudo conectar con Ollama en ${ollamaBase} (modelo "${ollamaModel}"): ${err?.message}. Verifica que Ollama esté ejecutándose ("ollama serve") y tengas descargado el modelo ("ollama pull ${ollamaModel}").`,
          });
          return;
        }
        const synthesized = buildVisionFallbackPayload(visionFeatures, userNotes);
        res.json({
          result: synthesized,
          providerUsed: `Visión Local (Ollama: ${reason})`,
        });
        return;
      }
    }

    // ─────────────────────────────────────────────────────────────────────────
    // OPTION 3: LM STUDIO / LLAMA.CPP / LOCALAI / VLLM (OpenAI-Compatible Local Server)
    // ─────────────────────────────────────────────────────────────────────────
    if (provider === 'lmstudio' || provider === 'llamacpp_openai') {
      const defaultEndpoint =
        provider === 'lmstudio' ? 'http://127.0.0.1:1234/v1' : 'http://127.0.0.1:8080/v1';
      const base = (
        typeof aiConfig?.endpointUrl === 'string' && aiConfig.endpointUrl.trim()
          ? aiConfig.endpointUrl.trim()
          : defaultEndpoint
      ).replace(/\/+$/, '');
      const chatUrl = base.endsWith('/v1')
        ? `${base}/chat/completions`
        : `${base}/v1/chat/completions`;
      const localModel =
        typeof aiConfig?.modelName === 'string' && aiConfig.modelName.trim()
          ? aiConfig.modelName.trim()
          : 'local-vision-model';

      try {
        const oaiRes = await fetch(chatUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: localModel,
            temperature,
            messages: [
              {
                role: 'system',
                content: `${BOTANICAL_SYSTEM_PROMPT}\n\n${LOCAL_JSON_PROMPT_TEMPLATE}${customPartsContext}`,
              },
              {
                role: 'user',
                content: [
                  {
                    type: 'text',
                    text: `Identifica la especie/organismo real de esta imagen (flor, seta, suculenta, helecho, coral o árbol) y devuelve el JSON de configuración 3D.${paletteOnlyHint}${notesBlock}`,
                  },
                  {
                    type: 'image_url',
                    image_url: {
                      url: `data:${safeMime};base64,${cleanBase64}`,
                    },
                  },
                ],
              },
            ],
          }),
          signal: AbortSignal.timeout(45000),
        });

        if (!oaiRes.ok) {
          const errText = await oaiRes.text().catch(() => '');
          throw new Error(`Servidor local respondió con HTTP ${oaiRes.status}: ${errText.slice(0, 140)}`);
        }

        const oaiData: any = await oaiRes.json();
        const rawContent = oaiData?.choices?.[0]?.message?.content || '';
        const parsed = extractJsonFromText(rawContent);
        const sanitized = sanitizeAiPayload(parsed, visionFeatures);
        res.json({ result: sanitized, providerUsed: `${provider} (${localModel})` });
        return;
      } catch (err: any) {
        console.warn(`Error llamando a ${provider} desde servidor:`, err?.message);
        if (!autoFallback) {
          res.status(502).json({
            error: `No se pudo conectar con el servidor IA local en ${base}: ${err?.message}.`,
          });
          return;
        }
        const synthesized = buildVisionFallbackPayload(visionFeatures, userNotes);
        res.json({
          result: synthesized,
          providerUsed: `Visión Local (Fallback tras ${provider} no disponible)`,
        });
        return;
      }
    }

    // ─────────────────────────────────────────────────────────────────────────
    // OPTION 4: CLOUD AI ENGINE (Default) -> auto-fallback to local Ollama if available
    // ─────────────────────────────────────────────────────────────────────────
    const tryAutoLocalOllama = async (): Promise<boolean> => {
      const ollamaBase = (process.env.OLLAMA_HOST || 'http://127.0.0.1:11434').replace(/\/+$/, '');
      try {
        const tagsRes = await fetch(`${ollamaBase}/api/tags`, {
          signal: AbortSignal.timeout(1200),
        });
        if (!tagsRes.ok) return false;
        const tagsData: any = await tagsRes.json();
        const models: string[] = Array.isArray(tagsData?.models)
          ? tagsData.models.map((m: any) => String(m?.name || m?.model || '')).filter(Boolean)
          : [];
        if (models.length === 0) return false;
        const preferred =
          models.find((m) => /vision|llava|vl|minicpm|gemma3|moondream/i.test(m)) || models[0];
        const { sanitized, usedTextOnlyFallback } = await runOllamaVisionChat(ollamaBase, preferred);
        res.json({
          result: sanitized,
          providerUsed: usedTextOnlyFallback
            ? `Ollama Auto (${preferred} · texto)`
            : `Ollama Auto (${preferred})`,
        });
        return true;
      } catch {
        return false;
      }
    };

    const geminiCfg = getConfiguredGeminiKey();
    if (!geminiCfg.key) {
      if (await tryAutoLocalOllama()) return;
      const fallback = buildVisionFallbackPayload(visionFeatures, userNotes);
      res.json({
        result: fallback,
        providerUsed: `Visión Local (${geminiCfg.issue || 'Sin clave Cloud'})`,
      });
      return;
    }

    const ai = new GoogleGenAI({
      apiKey: geminiCfg.key,
      httpOptions: {
        headers: { 'User-Agent': 'aistudio-build' },
      },
    });

    const cloudModels = [
      { id: 'gemini-3-flash-preview', useSchema: true },
      { id: 'gemini-3.5-flash', useSchema: true },
      { id: 'gemini-3-flash-preview', useSchema: false },
      { id: 'gemini-3.8-flash', useSchema: true },
    ];
    let lastErr: any = null;
    for (let attempt = 0; attempt < cloudModels.length; attempt++) {
      const mCfg = cloudModels[attempt];
      try {
        const genConfig: any = {
          systemInstruction: `${BOTANICAL_SYSTEM_PROMPT}${customPartsContext}`,
          responseMimeType: 'application/json',
          temperature,
          thinkingConfig: { thinkingBudget: 0 },
        };
        if (mCfg.useSchema) {
          genConfig.responseSchema = TEXT_TO_3D_SCHEMA;
        }
        const response = await Promise.race([
          ai.models.generateContent({
            model: mCfg.id,
            contents: [
              {
                inlineData: {
                  mimeType: safeMime,
                  data: cleanBase64,
                },
              },
              {
                text: `Analiza esta imagen como arquitecto botánico 3D de Arborea Studio Pro.
1) Identifica la especie real de la fotografía (flor, orquídea, seta/hongo, suculenta/cactus, helecho/planta foliar, coral marino, planta carnívora o árbol/bonsái) y su reino ("kingdom").
2) Elige las piezas 3D que mejor reconstruyan su silueta ("stemStructure", "canopyElement", "surfaceElement", "synthesizedBasalFoliage") o esculpe "petalContourProfile" / "latheProfileRadii" si su forma es única.
3) Elige la corteza ("barkType"), el shader ("tonalMode") y los 5 colores hex reales de la planta ("colorTrunk", "colorLeafMain", "colorLeafTip", "colorFlower", "colorAccent") diferenciando tallo/hojas basales de los pétalos/copa.${paletteOnlyHint}${notesBlock}`,
              },
            ],
            config: genConfig,
          }),
          new Promise<never>((_, reject) =>
            setTimeout(
              () => reject(new Error(`Timeout esperando respuesta de Cloud IA (${mCfg.id}, 25s)`)),
              25000
            )
          ),
        ]);

        const rawText = response.text;
        if (rawText) {
          const parsed = extractJsonFromText(rawText);
          const aiName = typeof parsed?.identifiedName === 'string' ? parsed.identifiedName.trim() : '';
          const aiCanopy = parsed?.customElement?.canopyElement;
          const hasRealSpecies =
            aiName.length >= 3 &&
            aiName !== 'Espécimen Modular IA' &&
            aiCanopy !== 'photo_sculpted_reconstruction';
          if (!hasRealSpecies) {
            throw new Error(`Cloud IA (${mCfg.id}) devolvió respuesta genérica/incompleta`);
          }
          const sanitized = sanitizeAiPayload(parsed, visionFeatures);
          res.json({ result: sanitized, providerUsed: `Cloud Vision IA (${mCfg.id})` });
          return;
        }
      } catch (err: any) {
        lastErr = err;
        const status = err?.status || 0;
        console.warn(
          `Intento ${attempt + 1} (${mCfg.id}) en /api/ai/design-plant:`,
          status || err?.message
        );
        await new Promise((r) => setTimeout(r, status === 503 || status === 429 ? 650 : 200));
      }
    }

    if (await tryAutoLocalOllama()) return;
    console.warn('Usando síntesis morfológica por visión artificial tras fallo Cloud:', lastErr?.message);
    const synthesized = buildVisionFallbackPayload(visionFeatures, userNotes);
    const errTag = lastErr?.status
      ? ` (Cloud ${lastErr.status})`
      : String(lastErr?.message || '').includes('Timeout')
      ? ' (Cloud Timeout)'
      : '';
    res.json({ result: synthesized, providerUsed: `Síntesis Morfológica Local${errTag}` });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const candidates = [
      path.resolve(process.cwd(), 'dist'),
      path.resolve(currentDir, 'dist'),
      path.resolve(currentDir, '..', 'dist'),
    ];
    const distPath = candidates.find((p) => fs.existsSync(path.join(p, 'index.html'))) || candidates[0];
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Arborea Studio Pro server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
