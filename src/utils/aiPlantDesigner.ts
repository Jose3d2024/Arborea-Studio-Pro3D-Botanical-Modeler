import {
  DEFAULT_TREE_PARAMS,
  BACKGROUND_PRESETS,
  BARK_TYPE_META,
  TONAL_SHADER_META,
} from '../data/speciesCatalog';
import {
  CustomBotanicalElement,
  CustomSculptTreeConfig,
  EcosystemBaseType,
  GrowthEngine,
  PhotoSculptBlueprint,
  PhotoSculptInterval,
  PhotoSculptSlice,
  SculptControlPoint,
  SculptLimbNode,
  SpatialBranchCurve,
  SpatialFoliageNode,
  SpatialPlantBlueprint,
  SpeciesPreset,
  TreeParams,
} from '../types/botany';
import { DEFAULT_CUSTOM_ELEMENT } from '../engine/composedElementGenerator';
import { createBlankSculptConfig } from '../engine/sculptTreeBuilder';
import {
  buildPartsLibraryPayloadForAI,
  getUnifiedPartsLibrary,
  registerAiNovelPartsIfNew,
} from './partsLibrary';

export type AiProviderId =
  | 'cloud_default'
  | 'ollama'
  | 'lmstudio'
  | 'llamacpp_openai'
  | 'local_vision_offline';

export interface AiProviderConfig {
  provider: AiProviderId;
  endpointUrl: string;
  modelName: string;
  temperature: number;
  autoFallback: boolean;
}

export const AI_PROVIDER_META: Record<
  AiProviderId,
  {
    label: string;
    shortLabel: string;
    defaultEndpoint: string;
    defaultModel: string;
    suggestedModels: string[];
    description: string;
    helpHint: string;
  }
> = {
  cloud_default: {
    label: 'IA en Nube Integrada (Por Defecto)',
    shortLabel: 'IA Nube',
    defaultEndpoint: '',
    defaultModel: 'cloud-vision-3d',
    suggestedModels: ['cloud-vision-3d'],
    description:
      'Usa el motor multimodal del servidor con síntesis morfológica automática.',
    helpHint: 'No requiere instalar nada adicional en tu PC.',
  },
  ollama: {
    label: 'Ollama Local en tu PC (Puerto 11434)',
    shortLabel: 'Ollama Local',
    defaultEndpoint: 'http://127.0.0.1:11434',
    defaultModel: 'llama3.2-vision',
    suggestedModels: [
      'llama3.2-vision',
      'llava:latest',
      'llava-llama3',
      'qwen2.5-vl',
      'minicpm-v',
      'gemma3:12b',
      'bakllava',
      'moondream',
    ],
    description:
      'Conecta directamente con Ollama ejecutándose en tu ordenador para analizar la imagen con modelos de visión locales.',
    helpHint:
      'Ejecuta "ollama serve" y descarga un modelo con visión, ej: "ollama pull llama3.2-vision" o "ollama pull llava".',
  },
  lmstudio: {
    label: 'LM Studio Local (Servidor Puerto 1234)',
    shortLabel: 'LM Studio',
    defaultEndpoint: 'http://127.0.0.1:1234/v1',
    defaultModel: 'qwen2.5-vl-7b-instruct',
    suggestedModels: [
      'qwen2.5-vl-7b-instruct',
      'llava-v1.5-7b',
      'pixtral-12b',
      'minicpm-v-2_6',
      'gemma-3-12b-it',
    ],
    description:
      'Usa el servidor local de LM Studio (pestaña Developer / Local Server) con cualquier modelo VLM cargado.',
    helpHint:
      'En LM Studio activa "Start Server" (puerto 1234) y habilita CORS si usas el navegador.',
  },
  llamacpp_openai: {
    label: 'Llama.cpp / LocalAI / Jan / vLLM (OpenAI Local)',
    shortLabel: 'Llama.cpp / LocalAI',
    defaultEndpoint: 'http://127.0.0.1:8080/v1',
    defaultModel: 'llava-v1.6',
    suggestedModels: ['llava-v1.6', 'qwen2-vl', 'minicpm-v', 'default'],
    description:
      'Conecta con cualquier servidor local compatible con la ruta /v1/chat/completions (llama-server, LocalAI, Jan, KoboldCpp, TextGenWebUI).',
    helpHint: 'Asegúrate de iniciar llama-server con soporte multimodal (--mmproj).',
  },
  local_vision_offline: {
    label: 'Visión Computacional Local Offline (Instantáneo sin LLM)',
    shortLabel: 'Visión Offline',
    defaultEndpoint: '',
    defaultModel: 'pixel-morph-v2',
    suggestedModels: ['pixel-morph-v2'],
    description:
      'Analiza en milisegundos la silueta, espinosidad, apertura y paleta cromática directamente desde los píxeles en tu PC sin depender de servidores externos.',
    helpHint: 'Funciona 100% sin conexión a internet ni modelos pesados.',
  },
};

export function isVisionCapableModelName(modelName: string): boolean {
  return /vision|vl\b|qwen2\.?5?-?vl|qwen3-?vl|llava|bakllava|moondream|minicpm-?v|pixtral|gemma3|mistral-small3|internvl|cogvlm|llama4|granite3\.2-vision/i.test(
    modelName || ''
  );
}

const AI_CONFIG_STORAGE_KEY = 'arborea_ai_provider_config_v1';

export const DEFAULT_AI_PROVIDER_CONFIG: AiProviderConfig = {
  provider: 'cloud_default',
  endpointUrl: 'http://127.0.0.1:11434',
  modelName: 'llama3.2-vision',
  temperature: 0.3,
  autoFallback: true,
};

export function loadAiProviderConfig(): AiProviderConfig {
  try {
    const raw = localStorage.getItem(AI_CONFIG_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_AI_PROVIDER_CONFIG };
    const parsed = JSON.parse(raw);
    const provider: AiProviderId =
      parsed?.provider && AI_PROVIDER_META[parsed.provider as AiProviderId]
        ? (parsed.provider as AiProviderId)
        : 'cloud_default';
    const meta = AI_PROVIDER_META[provider];
    return {
      provider,
      endpointUrl:
        typeof parsed?.endpointUrl === 'string' && parsed.endpointUrl.trim()
          ? parsed.endpointUrl.trim()
          : meta.defaultEndpoint,
      modelName:
        typeof parsed?.modelName === 'string' && parsed.modelName.trim()
          ? parsed.modelName.trim()
          : meta.defaultModel,
      temperature:
        typeof parsed?.temperature === 'number' && Number.isFinite(parsed.temperature)
          ? Math.max(0, Math.min(1.2, parsed.temperature))
          : 0.3,
      autoFallback: parsed?.autoFallback !== false,
    };
  } catch {
    return { ...DEFAULT_AI_PROVIDER_CONFIG };
  }
}

export function saveAiProviderConfig(cfg: AiProviderConfig): void {
  try {
    localStorage.setItem(AI_CONFIG_STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Detects installed models in local Ollama / LM Studio / Llama.cpp:
 * Tries direct browser localhost connection first (works even if frontend is opened from remote preview),
 * then falls back to the local Express backend route `/api/ai/local-models`.
 */
export async function detectLocalAiModels(
  cfg: AiProviderConfig
): Promise<{ ok: boolean; models: string[]; message: string }> {
  if (cfg.provider === 'cloud_default' || cfg.provider === 'local_vision_offline') {
    const meta = AI_PROVIDER_META[cfg.provider];
    return {
      ok: true,
      models: meta.suggestedModels,
      message: `${meta.shortLabel} listo para usar.`,
    };
  }

  const base = (cfg.endpointUrl || AI_PROVIDER_META[cfg.provider].defaultEndpoint).replace(
    /\/+$/,
    ''
  );

  // 1. Try direct browser fetch to localhost (skip on HTTPS -> http:// to avoid Mixed Content delay)
  const isMixedContentBlocked =
    typeof window !== 'undefined' &&
    window.location?.protocol === 'https:' &&
    base.toLowerCase().startsWith('http://');

  if (!isMixedContentBlocked) {
    try {
      if (cfg.provider === 'ollama') {
        const r = await fetch(`${base}/api/tags`, { signal: AbortSignal.timeout(2500) });
        if (r.ok) {
          const data = await r.json();
          const models: string[] = Array.isArray(data?.models)
            ? data.models.map((m: any) => String(m.name || m.model || '')).filter(Boolean)
            : [];
          return {
            ok: true,
            models,
            message:
              models.length > 0
                ? `Conectado a Ollama (${models.length} modelos detectados)`
                : 'Conectado a Ollama (0 modelos instalados; ejecuta "ollama pull llama3.2-vision")',
          };
        }
      } else {
        const modelsUrl = base.endsWith('/v1') ? `${base}/models` : `${base}/v1/models`;
        const r = await fetch(modelsUrl, { signal: AbortSignal.timeout(2500) });
        if (r.ok) {
          const data = await r.json();
          const models: string[] = Array.isArray(data?.data)
            ? data.data.map((m: any) => String(m.id || '')).filter(Boolean)
            : [];
          return {
            ok: true,
            models,
            message: `Conectado al servidor local (${models.length} modelos detectados)`,
          };
        }
      }
    } catch {
      // Browser direct fetch may be blocked by CORS if OLLAMA_ORIGINS is not set; try backend proxy next
    }
  }

  // 2. Try via the Express backend proxy `/api/ai/local-models` (works with zero CORS when running locally on PC)
  try {
    const r = await fetch('/api/ai/local-models', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        provider: cfg.provider,
        endpointUrl: base,
      }),
    });
    const data = await r.json().catch(() => ({}));
    if (r.ok && data?.ok) {
      const models: string[] = Array.isArray(data.models) ? data.models : [];
      return {
        ok: true,
        models,
        message:
          models.length > 0
            ? `Conectado vía servidor local (${models.length} modelos detectados)`
            : 'Servidor local conectado.',
      };
    }
    return {
      ok: false,
      models: [],
      message:
        data?.error ||
        `No se detectó ${AI_PROVIDER_META[cfg.provider].shortLabel} en ${base}.`,
    };
  } catch (err: any) {
    return {
      ok: false,
      models: [],
      message:
        err?.message ||
        `No se pudo conectar con ${AI_PROVIDER_META[cfg.provider].shortLabel} en ${base}.`,
    };
  }
}

export type DetectedBotanicalArchetype =
  | 'umbel_bubble_flower'
  | 'mossy_deadwood_trunk'
  | 'fungi_umbel_colony'
  | 'flower_bud_stalk'
  | 'spiny_claw_rosette'
  | 'spiral_volute_vine'
  | 'gnarled_bonsai_cloud'
  | 'weeping_tree'
  | 'sympodial_broadleaf_tree';

/**
 * STAGE 1 PRIMARY MACRO-CATEGORIES (REINOS / TIPOS BOTÁNICOS)
 * The AI Species Creator FIRST distinguishes what kind of organism/object the photo represents,
 * and THEN narrows down the subfamily and allowed 3D anatomy strictly within that kingdom.
 */
export type BotanicalKingdomId =
  | 'flower'
  | 'succulent_cactus'
  | 'tree_bonsai'
  | 'herb_fern_plant'
  | 'fungus_mushroom'
  | 'coral_marine'
  | 'carnivorous_trap'
  | 'alien_crystal_xeno';

export interface BotanicalSubfamilyMeta {
  id: string;
  icon: string;
  label: string;
  tag: string;
  description: string;
}

export interface BotanicalKingdomMeta {
  id: BotanicalKingdomId;
  icon: string;
  label: string;
  shortLabel: string;
  description: string;
  allowedStems: string[];
  allowedCanopies: string[];
  defaultStem: string;
  defaultCanopy: string;
  defaultBark: string;
  defaultBase: EcosystemBaseType;
  subfamilies: BotanicalSubfamilyMeta[];
}

export const BOTANICAL_KINGDOM_CATALOG: Record<BotanicalKingdomId, BotanicalKingdomMeta> = {
  flower: {
    id: 'flower',
    icon: '🌸',
    label: 'Flor / Inflorescencia',
    shortLabel: 'Flor',
    description: 'Flores solitarias, orquídeas, umbelas esféricas, espigas florales, proteas y campánulas.',
    allowedStems: [
      'herbaceous_curved_stalk',
      'swollen_ovary_calyx_stem',
      'multi_stalk_umbel_colony',
      'spiral_volute_vine',
    ],
    allowedCanopies: [
      'lotus_magnolia_corolla_crown',
      'passionflower_filament_corona',
      'spotted_orchid_labellum_corolla',
      'spherical_bubble_umbel',
      'conical_floral_spike',
      'king_protea_crown',
      'hanging_bell_cluster',
      'radiating_floret_head',
      'heliconia_bract_candelabra',
      'giant_arum_spathe_spadix',
      'custom_flower_corolla',
    ],
    defaultStem: 'herbaceous_curved_stalk',
    defaultCanopy: 'lotus_magnolia_corolla_crown',
    defaultBark: 'smooth_ash',
    defaultBase: 'mossy_forest_floor',
    subfamilies: [
      {
        id: 'solitary_corolla',
        icon: '🌺',
        label: 'Corola / Loto / Pasiflora',
        tag: '[reino:flower][subfamilia:solitary_corolla]',
        description: 'Flor solitaria de pétalos abiertos en cáliz, loto, magnolia o pasiflora.',
      },
      {
        id: 'orchid_zygomorphic',
        icon: '🦋',
        label: 'Orquídea / Lirio Moteado',
        tag: '[reino:flower][subfamilia:orchid_zygomorphic]',
        description: 'Corola zigomorfa con labelo central y sépalos moteados.',
      },
      {
        id: 'spherical_umbel',
        icon: '🫧',
        label: 'Umbela Esférica / Allium',
        tag: '[reino:flower][subfamilia:spherical_umbel]',
        description: 'Esfera floral radiante 360° tipo diente de león, allium o burbujas.',
      },
      {
        id: 'conical_spike',
        icon: '🔥',
        label: 'Espiga / Antorcha Kniphofia',
        tag: '[reino:flower][subfamilia:conical_spike]',
        description: 'Inflorescencia cónica vertical densa de flósculos imbricados.',
      },
      {
        id: 'protea_crown',
        icon: '👑',
        label: 'Protea Rey / Brácteas',
        tag: '[reino:flower][subfamilia:protea_crown]',
        description: 'Corona escultórica de brácteas triangulares gruesas alrededor de un domo.',
      },
      {
        id: 'hanging_bell_raceme',
        icon: '🔔',
        label: 'Campánulas / Racimo Colgante',
        tag: '[reino:flower][subfamilia:hanging_bell_raceme]',
        description: 'Tallos arqueados con cálices y campanas florales péndulas.',
      },
      {
        id: 'heliconia_candelabra',
        icon: '🦜',
        label: 'Heliconia / Platanillo Péndulo',
        tag: '[reino:flower][subfamilia:heliconia_candelabra]',
        description: 'Inflorescencia tropical colgante en zigzag de brácteas escarlata con bordes amarillos.',
      },
    ],
  },
  succulent_cactus: {
    id: 'succulent_cactus',
    icon: '🪴',
    label: 'Suculenta / Caudex / Cactus',
    shortLabel: 'Suculenta / Cactus',
    description: 'Rosetas carnosas Echeveria, árboles caudex suculentos, agaves, aloes y cactus.',
    allowedStems: [
      'caudex_rosette_branch_tree',
      'rosette_cluster',
      'scaled_armored_caudex',
      'thorny_horn_crown',
      'baobab_pachycaul_bottle',
    ],
    allowedCanopies: [
      'succulent_fleshy_rosettes',
      'curled_horn_rosette',
      'spiny_crater_dragon_orb',
      'thorn_spur_clusters',
    ],
    defaultStem: 'rosette_cluster',
    defaultCanopy: 'succulent_fleshy_rosettes',
    defaultBark: 'cork_oak_quercus',
    defaultBase: 'desert_dunes',
    subfamilies: [
      {
        id: 'caudex_rosette_tree',
        icon: '🌳',
        label: 'Árbol Caudex de Rosetas',
        tag: '[reino:succulent_cactus][subfamilia:caudex_rosette_tree]',
        description: 'Tronco caudex grueso con brazos cortos coronados por rosetas carnosas.',
      },
      {
        id: 'fleshy_rosette',
        icon: '🪷',
        label: 'Roseta Echeveria / Dálmata',
        tag: '[reino:succulent_cactus][subfamilia:fleshy_rosette]',
        description: 'Roseta compacta de pétalos carnosos acucharados en espiral Fibonacci.',
      },
      {
        id: 'horned_agave_aloe',
        icon: '😈',
        label: 'Agave / Aloe / Cuernos',
        tag: '[reino:succulent_cactus][subfamilia:horned_agave_aloe]',
        description: 'Pencas cónicas arqueadas o espirales con puntas afiladas.',
      },
      {
        id: 'columnar_cactus',
        icon: '🌵',
        label: 'Cactus Columnar / Cardón',
        tag: '[reino:succulent_cactus][subfamilia:columnar_cactus]',
        description: 'Tallos columnares acanalados con areolas de espinas radiales.',
      },
      {
        id: 'globular_dragon_orb',
        icon: '🟢',
        label: 'Cactus Globular / Equinocactus',
        tag: '[reino:succulent_cactus][subfamilia:globular_dragon_orb]',
        description: 'Cuerpo esférico o abombado con costillas y corona espinosa.',
      },
    ],
  },
  tree_bonsai: {
    id: 'tree_bonsai',
    icon: '🌳',
    label: 'Árbol / Bonsái Leñoso',
    shortLabel: 'Árbol / Bonsái',
    description: 'Bonsáis de nubes, pinos/coníferas, arces japoneses, sauces llorones, glicinias y baobabs.',
    allowedStems: [
      'ebony_fluted_bonsai_arch',
      'gnarled_bonsai',
      'sympodial_tree',
      'weeping_willow',
      'baobab_pachycaul_bottle',
      'dichotomous_dragon_tree',
      'braided_helix_trunks',
      'strangler_root_cage',
      'hollow_ancient_snag',
      'colossal_tule_buttress_mega_trunk',
      'lepidodendron_scale_pillar',
    ],
    allowedCanopies: [
      'cloud_bonsai_pads',
      'conifer_needle_brushes',
      'palmate_maple_star_leaves',
      'hanging_bell_cluster',
      'custom_leaf_lamina',
      'pinnate_fern_palm_fronds',
      'prehistoric_strap_cycad_crown',
    ],
    defaultStem: 'ebony_fluted_bonsai_arch',
    defaultCanopy: 'cloud_bonsai_pads',
    defaultBark: 'fissured',
    defaultBase: 'alpine_granite',
    subfamilies: [
      {
        id: 'cloud_bonsai',
        icon: '🌳',
        label: 'Bonsái de Nubes / Ébano',
        tag: '[reino:tree_bonsai][subfamilia:cloud_bonsai]',
        description: 'Tronco escultural retorcido con almohadillas estratificadas de hojas.',
      },
      {
        id: 'conifer_pine_bonsai',
        icon: '🌲',
        label: 'Bonsái Pino / Enebro',
        tag: '[reino:tree_bonsai][subfamilia:conifer_pine_bonsai]',
        description: 'Conífera leñosa con abanicos densos de acículas y agujas.',
      },
      {
        id: 'palmate_maple_tree',
        icon: '🍁',
        label: 'Arce Japonés Palmeado',
        tag: '[reino:tree_bonsai][subfamilia:palmate_maple_tree]',
        description: 'Ramificación en capas horizontales con hojas estrelladas de 5–7 puntas.',
      },
      {
        id: 'weeping_wisteria_tree',
        icon: '🌸',
        label: 'Glicinia / Wisteria en Cascada',
        tag: '[reino:tree_bonsai][subfamilia:weeping_wisteria_tree]',
        description: 'Árbol o bonsái florido con racimos colgantes en cascada.',
      },
      {
        id: 'flowering_canopy_tree',
        icon: '🌺',
        label: 'Árbol Monumental en Floración',
        tag: '[reino:tree_bonsai][subfamilia:flowering_canopy_tree]',
        description: 'Árbol leñoso de tronco grueso musgoso y copa floral frondosa sin campanas colgantes.',
      },
      {
        id: 'weeping_willow_tree',
        icon: '🌿',
        label: 'Sauce Llorón en Cascada',
        tag: '[reino:tree_bonsai][subfamilia:weeping_willow_tree]',
        description: 'Copa arqueada con lianas y cortinas de follaje péndulo.',
      },
      {
        id: 'baobab_drago_tree',
        icon: '🍾',
        label: 'Baobab / Sangre de Drago',
        tag: '[reino:tree_bonsai][subfamilia:baobab_drago_tree]',
        description: 'Tronco botella pachycaul o ramificación dicotómica en parasol.',
      },
      {
        id: 'prehistoric_lepidodendron',
        icon: '🦴',
        label: 'Lepidodendron / Sigillaria',
        tag: '[reino:tree_bonsai][subfamilia:prehistoric_lepidodendron]',
        description: 'Licópodo arborescente escamoso del Carbonífero con copa dicotómica.',
      },
      {
        id: 'prehistoric_cycad_bennett',
        icon: '🦴',
        label: 'Cícada / Williamsonia Mesozoica',
        tag: '[reino:tree_bonsai][subfamilia:prehistoric_cycad_bennett]',
        description: 'Tronco acorazado con corona de hojas en cinta o conos florales jurásicos.',
      },
    ],
  },
  herb_fern_plant: {
    id: 'herb_fern_plant',
    icon: '🌿',
    label: 'Planta Foliar / Helecho / Arbusto',
    shortLabel: 'Planta / Helecho',
    description: 'Plantas ornamentales de hojas (Caladium, Monstera), helechos, palmeras, bambú y musgo.',
    allowedStems: [
      'herbaceous_curved_stalk',
      'creeping_rhizome_runners',
      'scaled_armored_caudex',
      'segmented_bamboo_equisetum',
      'serpentine_mossy_deadwood',
      'spiral_volute_vine',
      'prehistoric_monolith_spire',
    ],
    allowedCanopies: [
      'caladium_heart_leaf_cluster',
      'fenestrated_monstera_leaves',
      'pinnate_fern_palm_fronds',
      'stem_hugging_leaves',
      'moss_velvet_mantle',
      'custom_leaf_lamina',
      'custom_spline_leaf_crown',
      'whorled_calamites_plumes',
      'prehistoric_strap_cycad_crown',
    ],
    defaultStem: 'herbaceous_curved_stalk',
    defaultCanopy: 'caladium_heart_leaf_cluster',
    defaultBark: 'smooth_ash',
    defaultBase: 'mossy_forest_floor',
    subfamilies: [
      {
        id: 'caladium_heart_leaves',
        icon: '❤️',
        label: 'Caladium / Hojas Acorazonadas',
        tag: '[reino:herb_fern_plant][subfamilia:caladium_heart_leaves]',
        description: 'Mata tupida de grandes hojas acorazonadas con nervaduras marcadas.',
      },
      {
        id: 'monstera_fenestrated',
        icon: '🍃',
        label: 'Monstera / Hojas Tropicales',
        tag: '[reino:herb_fern_plant][subfamilia:monstera_fenestrated]',
        description: 'Planta tropical de láminas anchas fenestradas y peciolos arqueados.',
      },
      {
        id: 'fern_palm_fronds',
        icon: '🌿',
        label: 'Helecho / Palmera / Cícada',
        tag: '[reino:herb_fern_plant][subfamilia:fern_palm_fronds]',
        description: 'Corona radial de frondas pinnadas arqueadas.',
      },
      {
        id: 'bamboo_segmented',
        icon: '🎍',
        label: 'Bambú / Caña Segmentada',
        tag: '[reino:herb_fern_plant][subfamilia:bamboo_segmented]',
        description: 'Cañas anilladas verticales con penachos de hojas lanceoladas.',
      },
      {
        id: 'moss_deadwood',
        icon: '🪵',
        label: 'Musgo Briófito sobre Tronco',
        tag: '[reino:herb_fern_plant][subfamilia:moss_deadwood]',
        description: 'Madera serpentina cubierta por almohadillas densas de musgo.',
      },
      {
        id: 'prehistoric_calamites_equisetum',
        icon: '🦴',
        label: 'Calamites / Asterophyllites',
        tag: '[reino:herb_fern_plant][subfamilia:prehistoric_calamites_equisetum]',
        description: 'Equiseto gigante anillado del Paleozoico con verticilos de agujas.',
      },
      {
        id: 'prehistoric_pioneer_monolith',
        icon: '🦴',
        label: 'Prototaxites / Cooksonia Pionera',
        tag: '[reino:herb_fern_plant][subfamilia:prehistoric_pioneer_monolith]',
        description: 'Monolito fúngico devónico o ejes dicotómicos pioneros sin hojas.',
      },
    ],
  },
  fungus_mushroom: {
    id: 'fungus_mushroom',
    icon: '🍄',
    label: 'Hongo / Seta / Micelio',
    shortLabel: 'Hongo / Seta',
    description: 'Setas con sombrero y láminas, colonias de micenas, setas con velo de encaje y políporos.',
    allowedStems: [
      'multi_stalk_umbel_colony',
      'herbaceous_curved_stalk',
      'serpentine_mossy_deadwood',
    ],
    allowedCanopies: [
      'custom_fungi_cap',
      'lacy_veil_spiked_mushroom',
      'terraced_pagoda_caps',
      'curled_witchhat_mushroom_cap',
    ],
    defaultStem: 'multi_stalk_umbel_colony',
    defaultCanopy: 'custom_fungi_cap',
    defaultBark: 'smooth_ash',
    defaultBase: 'mossy_forest_floor',
    subfamilies: [
      {
        id: 'classic_gilled_cap',
        icon: '🍄',
        label: 'Seta Clásica con Láminas',
        tag: '[reino:fungus_mushroom][subfamilia:classic_gilled_cap]',
        description: 'Estípite carnoso con sombrero acampanado y laminillas radiales.',
      },
      {
        id: 'mycena_cluster_colony',
        icon: '✨',
        label: 'Colonia de Setas / Micenas',
        tag: '[reino:fungus_mushroom][subfamilia:mycena_cluster_colony]',
        description: 'Racimo de múltiples tallos esbeltos con sombreros luminosos o moteados.',
      },
      {
        id: 'lacy_veil_mushroom',
        icon: '🕸️',
        label: 'Seta con Velo de Encaje',
        tag: '[reino:fungus_mushroom][subfamilia:lacy_veil_mushroom]',
        description: 'Sombrero cónico con falda reticulada (indusio) y relieve espinoso.',
      },
      {
        id: 'tiered_pagoda_mushroom',
        icon: '🏯',
        label: 'Seta Pagoda en Pisos',
        tag: '[reino:fungus_mushroom][subfamilia:tiered_pagoda_mushroom]',
        description: 'Sombreros superpuestos en terrazas o conos rizados.',
      },
    ],
  },
  coral_marine: {
    id: 'coral_marine',
    icon: '🪸',
    label: 'Coral / Anémona / Flora Marina',
    shortLabel: 'Coral / Marino',
    description: 'Corales ramificados de arrecife, corales tubulares/esponjas y anémonas con tentáculos.',
    allowedStems: [
      'dichotomous_dragon_tree',
      'segmented_siphon_tubes',
      'scaled_armored_caudex',
      'mangrove_stilt_arch',
      'scifi_tendril_cradle',
    ],
    allowedCanopies: [
      'coral_clavaria_fingers',
      'crater_tentacle_anemone',
      'perforated_blossom_urn',
      'spiny_fenestrated_pods',
    ],
    defaultStem: 'dichotomous_dragon_tree',
    defaultCanopy: 'coral_clavaria_fingers',
    defaultBark: 'smooth_ash',
    defaultBase: 'aquatic_reef_seabed',
    subfamilies: [
      {
        id: 'branching_coral_fingers',
        icon: '🪸',
        label: 'Coral Ramificado de Arrecife',
        tag: '[reino:coral_marine][subfamilia:branching_coral_fingers]',
        description: 'Bifurcaciones calcáreas digitadas tipo Acropora o Clavaria.',
      },
      {
        id: 'tubular_siphon_coral',
        icon: '🧪',
        label: 'Coral Tubular / Esponja',
        tag: '[reino:coral_marine][subfamilia:tubular_siphon_coral]',
        description: 'Colonia de sifones y cilindros porosos abiertos en el ápice.',
      },
      {
        id: 'sea_anemone_tentacles',
        icon: '🪼',
        label: 'Anémona de Tentáculos',
        tag: '[reino:coral_marine][subfamilia:sea_anemone_tentacles]',
        description: 'Disco basal carnoso coronado por tentáculos radiales ondulantes.',
      },
    ],
  },
  carnivorous_trap: {
    id: 'carnivorous_trap',
    icon: '🪷',
    label: 'Planta Carnívora / Trampa',
    shortLabel: 'Carnívora',
    description: 'Trampas dentadas tipo Venus atrapamoscas, jarras Nepenthes/Sarracenia y Droseras.',
    allowedStems: [
      'herbaceous_curved_stalk',
      'spiral_volute_vine',
      'rosette_cluster',
      'scaled_armored_caudex',
    ],
    allowedCanopies: [
      'toothed_venus_jaw_trap',
      'carnivorous_nepenthes_pitchers',
      'crater_tentacle_anemone',
      'giant_arum_spathe_spadix',
    ],
    defaultStem: 'herbaceous_curved_stalk',
    defaultCanopy: 'toothed_venus_jaw_trap',
    defaultBark: 'smooth_ash',
    defaultBase: 'mossy_forest_floor',
    subfamilies: [
      {
        id: 'venus_jaw_trap',
        icon: '🦷',
        label: 'Venus Atrapamoscas Dentada',
        tag: '[reino:carnivorous_trap][subfamilia:venus_jaw_trap]',
        description: 'Valvas articuladas cóncavas con pestañas marginales soldadas al borde.',
      },
      {
        id: 'nepenthes_pitchers',
        icon: '🏺',
        label: 'Jarras Nepenthes / Sarracenia',
        tag: '[reino:carnivorous_trap][subfamilia:nepenthes_pitchers]',
        description: 'Ascidios tubulares con peristoma acanalado y opérculo superior.',
      },
      {
        id: 'sundew_tentacles',
        icon: '💧',
        label: 'Drosera / Tentáculos de Rocío',
        tag: '[reino:carnivorous_trap][subfamilia:sundew_tentacles]',
        description: 'Roseta glandular con filamentos coronados por gotas de mucílago.',
      },
    ],
  },
  alien_crystal_xeno: {
    id: 'alien_crystal_xeno',
    icon: '🔮',
    label: 'Cristal / Xenobotánica / Abisal',
    shortLabel: 'Cristal / Xeno',
    description: 'Geodas y prismas minerales, flora bioluminiscente abisal y cápsulas alienígenas.',
    allowedStems: [
      'thorny_horn_crown',
      'scifi_tendril_cradle',
      'scaled_armored_caudex',
      'segmented_siphon_tubes',
    ],
    allowedCanopies: [
      'crystal_prism_crown',
      'scifi_biolum_plasma_globes',
      'scifi_voronoi_ova_balloons',
      'spiny_fenestrated_pods',
      'spiny_crater_dragon_orb',
    ],
    defaultStem: 'thorny_horn_crown',
    defaultCanopy: 'crystal_prism_crown',
    defaultBark: 'smooth_ash',
    defaultBase: 'exoplanetary_crater',
    subfamilies: [
      {
        id: 'crystal_prism_geode',
        icon: '💎',
        label: 'Geoda / Prismas de Cristal',
        tag: '[reino:alien_crystal_xeno][subfamilia:crystal_prism_geode]',
        description: 'Agrupación radial de agujas de cuarzo y prismas minerales facetados.',
      },
      {
        id: 'biolum_plasma_globes',
        icon: '🔮',
        label: 'Orbes de Plasma Bioluminiscentes',
        tag: '[reino:alien_crystal_xeno][subfamilia:biolum_plasma_globes]',
        description: 'Cuna de zarcillos sosteniendo esferas translúcidas luminosas.',
      },
      {
        id: 'voronoi_ova_pods',
        icon: '🧬',
        label: 'Cápsulas Voronoi Fenestradas',
        tag: '[reino:alien_crystal_xeno][subfamilia:voronoi_ova_pods]',
        description: 'Vainas celulares reticuladas con núcleos internos brillantes.',
      },
    ],
  },
};

export const BOTANICAL_KINGDOM_LIST: BotanicalKingdomMeta[] = Object.values(BOTANICAL_KINGDOM_CATALOG);

/**
 * STAGE 1 AUTOMATIC CLASSIFIER:
 * Examines the 1024px Flood-Fill silhouette, 32 multi-interval slices, trunk/crown transition,
 * spikiness, island topology, and 5-color foreground palette (plus optional user notes)
 * to FIRST determine if the image is a Flower, Succulent/Cactus, Tree/Bonsai, Herb/Fern,
 * Fungus/Mushroom, Coral/Marine, Carnivorous Trap, or Alien/Crystal.
 */
export function detectBotanicalKingdomFromPhoto(
  vf: ImageVisionFeatures,
  bp: PhotoSculptBlueprint,
  userNotes = ''
): {
  kingdom: BotanicalKingdomId;
  subfamily: string;
  confidencePct: number;
  reason: string;
} {
  const notes = (userNotes || '').toLowerCase();

  // 1. Check explicit tags [reino:...] and [subfamilia:...] or legacy [familia:...]
  const kingdomTagMatch = notes.match(/\[reino:\s*([a-z0-9_]+)\]/i);
  const subTagMatch = notes.match(/\[subfamilia:\s*([a-z0-9_]+)\]/i);
  if (kingdomTagMatch && BOTANICAL_KINGDOM_CATALOG[kingdomTagMatch[1] as BotanicalKingdomId]) {
    const kId = kingdomTagMatch[1] as BotanicalKingdomId;
    const kMeta = BOTANICAL_KINGDOM_CATALOG[kId];
    const subId =
      subTagMatch && kMeta.subfamilies.some((s) => s.id === subTagMatch[1])
        ? subTagMatch[1]
        : 'auto';
    return {
      kingdom: kId,
      subfamily: subId,
      confidencePct: 100,
      reason: `Categoría seleccionada: ${kMeta.icon} ${kMeta.label}`,
    };
  }

  // Keyword detection from free-text notes
  if (/coral|an[eé]mona|arrecife|esponja marina|gorgonia|acropora|alga|kelp/.test(notes)) {
    const sub = /an[eé]mona|tent[aá]cul/.test(notes)
      ? 'sea_anemone_tentacles'
      : /tubo|sif[oó]n|esponja/.test(notes)
      ? 'tubular_siphon_coral'
      : 'branching_coral_fingers';
    return {
      kingdom: 'coral_marine',
      subfamily: sub,
      confidencePct: 98,
      reason: 'Detectado como Coral / Flora Marina por descripción.',
    };
  }
  if (/venus|atrapamoscas|carn[ií]vor|nepenthes|sarracenia|drosera|fauces/.test(notes)) {
    const sub = /nepenthes|jarra|sarracenia/.test(notes)
      ? 'nepenthes_pitchers'
      : /drosera|roc[ií]o/.test(notes)
      ? 'sundew_tentacles'
      : 'venus_jaw_trap';
    return {
      kingdom: 'carnivorous_trap',
      subfamily: sub,
      confidencePct: 98,
      reason: 'Detectado como Planta Carnívora / Trampa.',
    };
  }
  if (/seta|hongo|micelio|amanita|micena|espora|velo|pagoda|boletus/.test(notes)) {
    const sub = /velo|encaje|phallus/.test(notes)
      ? 'lacy_veil_mushroom'
      : /pagoda|pisos/.test(notes)
      ? 'tiered_pagoda_mushroom'
      : /colonia|racimo|micena/.test(notes)
      ? 'mycena_cluster_colony'
      : 'classic_gilled_cap';
    return {
      kingdom: 'fungus_mushroom',
      subfamily: sub,
      confidencePct: 98,
      reason: 'Detectado como Hongo / Seta.',
    };
  }
  if (/cristal|geoda|cuarzo|xeno|alien|plasma|voronoi/.test(notes)) {
    const sub = /plasma|orbe/.test(notes)
      ? 'biolum_plasma_globes'
      : /voronoi|vaina/.test(notes)
      ? 'voronoi_ova_pods'
      : 'crystal_prism_geode';
    return {
      kingdom: 'alien_crystal_xeno',
      subfamily: sub,
      confidencePct: 98,
      reason: 'Detectado como Cristal / Xenobotánica.',
    };
  }
  if (/suculenta|caudex|echeveria|graptopetalum|cactus|agave|aloe|d[aá]lmata|cuernos/.test(notes)) {
    const sub = /caudex|lavanda|[aá]rbol suculento/.test(notes)
      ? 'caudex_rosette_tree'
      : /cuerno|agave|aloe/.test(notes)
      ? 'horned_agave_aloe'
      : /columnar|card[oó]n|saguaro/.test(notes)
      ? 'columnar_cactus'
      : /globular|equinocactus/.test(notes)
      ? 'globular_dragon_orb'
      : 'fleshy_rosette';
    return {
      kingdom: 'succulent_cactus',
      subfamily: sub,
      confidencePct: 98,
      reason: 'Detectado como Suculenta / Caudex / Cactus.',
    };
  }
  if (/calamites|asterophyllites|equiseto|prototaxites|cooksonia|rhynia|alethopteris|dicroidium/.test(notes)) {
    const sub = /calamites|asterophyllites|equiseto/.test(notes)
      ? 'prehistoric_calamites_equisetum'
      : /prototaxites|cooksonia|rhynia/.test(notes)
      ? 'prehistoric_pioneer_monolith'
      : 'fern_palm_fronds';
    return {
      kingdom: 'herb_fern_plant',
      subfamily: sub,
      confidencePct: 98,
      reason: 'Detectado como Flora Prehistórica (Paleozoico/Triásico).',
    };
  }
  if (/lepidodendron|sigillaria|stigmaria|williamsonia|cycadeoidea|cordaites|glossopteris|bjuvia|tempskya|prehist/.test(notes)) {
    const sub = /lepidodendron|sigillaria|stigmaria/.test(notes)
      ? 'prehistoric_lepidodendron'
      : 'prehistoric_cycad_bennett';
    return {
      kingdom: 'tree_bonsai',
      subfamily: sub,
      confidencePct: 98,
      reason: 'Detectado como Árbol / Licópodo o Cícada Prehistórica.',
    };
  }
  if (/bons[aá]i|[aá]rbol|pino|enebro|arce|sauce|glicinia|wisteria|[eé]bano|baobab|drago/.test(notes)) {
    const sub = /glicinia|wisteria/.test(notes)
      ? 'weeping_wisteria_tree'
      : /sauce|llor[oó]n/.test(notes)
      ? 'weeping_willow_tree'
      : /pino|enebro|con[ií]fera/.test(notes)
      ? 'conifer_pine_bonsai'
      : /arce|palmatum/.test(notes)
      ? 'palmate_maple_tree'
      : /baobab|drago/.test(notes)
      ? 'baobab_drago_tree'
      : 'cloud_bonsai';
    return {
      kingdom: 'tree_bonsai',
      subfamily: sub,
      confidencePct: 98,
      reason: 'Detectado como Árbol / Bonsái Leñoso.',
    };
  }
  if (/caladium|monstera|helecho|palmera|c[ií]cada|bamb[uú]|musgo/.test(notes)) {
    const sub = /caladium|acorazonad/.test(notes)
      ? 'caladium_heart_leaves'
      : /monstera|fenestrad/.test(notes)
      ? 'monstera_fenestrated'
      : /bamb[uú]|ca[nñ]a/.test(notes)
      ? 'bamboo_segmented'
      : /musgo|bri[oó]fit/.test(notes)
      ? 'moss_deadwood'
      : 'fern_palm_fronds';
    return {
      kingdom: 'herb_fern_plant',
      subfamily: sub,
      confidencePct: 98,
      reason: 'Detectado como Planta Foliar / Helecho.',
    };
  }
  if (/heliconia|platanillo|ave del para[ií]so|strelitzia|p[eé]ndula|flor.*loto|loto|magnolia|pasiflora|orqu[ií]dea|umbela|burbuja|allium|kniphofia|antorcha|espiga|protea|camp[aá]nula|flor/.test(notes)) {
    const sub = /heliconia|platanillo|ave del para[ií]so|strelitzia|p[eé]ndula/.test(notes)
      ? 'heliconia_candelabra'
      : /kniphofia|antorcha|espiga/.test(notes)
      ? 'conical_spike'
      : /protea/.test(notes)
      ? 'protea_crown'
      : /orqu[ií]dea|labelo/.test(notes)
      ? 'orchid_zygomorphic'
      : /umbela|burbuja|allium|diente de le/.test(notes)
      ? 'spherical_umbel'
      : /camp[aá]nula|colgante/.test(notes)
      ? 'hanging_bell_raceme'
      : 'solitary_corolla';
    return {
      kingdom: 'flower',
      subfamily: sub,
      confidencePct: 98,
      reason: 'Detectado como Flor / Inflorescencia.',
    };
  }

  // 2. Pure Computer-Vision 1024px Flood-Fill + 32-Slice Hierarchical Classification
  const hexToRgb = (h: string) => {
    const clean = (h || '#22c55e').replace('#', '');
    return {
      r: parseInt(clean.slice(0, 2), 16) || 0,
      g: parseInt(clean.slice(2, 4), 16) || 0,
      b: parseInt(clean.slice(4, 6), 16) || 0,
    };
  };
  const cTrunkRgb = hexToRgb(vf.colorTrunk);
  const cMainRgb = hexToRgb(vf.colorLeafMain);
  const cTipRgb = hexToRgb(vf.colorLeafTip);
  const trunkLum = (cTrunkRgb.r * 0.299 + cTrunkRgb.g * 0.587 + cTrunkRgb.b * 0.114) / 255;
  const maxTrunkC = Math.max(cTrunkRgb.r, cTrunkRgb.g, cTrunkRgb.b);
  const minTrunkC = Math.min(cTrunkRgb.r, cTrunkRgb.g, cTrunkRgb.b);
  const trunkSat = maxTrunkC > 0 ? (maxTrunkC - minTrunkC) / maxTrunkC : 0;
  const isGreenTrunk = cTrunkRgb.g > cTrunkRgb.r + 14 && cTrunkRgb.g > cTrunkRgb.b + 10;
  const isWoodyTrunk = !vf.hasGreenBasalStem && !isGreenTrunk && trunkSat < 0.44 && trunkLum < 0.56;
  const isDarkEbonyTrunk = isWoodyTrunk && trunkLum < 0.27;
  const hasTrueWoodyTreeSilhouette =
    isWoodyTrunk &&
    (bp.stemTopFrac ?? 0.28) >= 0.22 &&
    vf.lowerWidthRatio <= 0.28 &&
    vf.upperWidthRatio >= 0.48;

  const isPinkOrVioletCanopy =
    (cMainRgb.r > cMainRgb.g + 18 && cMainRgb.b >= cMainRgb.g - 10) ||
    (cTipRgb.r > cTipRgb.g + 22 && cTipRgb.b >= cTipRgb.g - 10) ||
    vf.dominantHueCategory === 'violet';
  const hasLavenderCoolPetals =
    cTipRgb.b >= cTipRgb.g - 4 &&
    cMainRgb.b >= cMainRgb.g - 6 &&
    cMainRgb.r <= cMainRgb.b + 28 &&
    vf.dominantHueCategory !== 'green';

  // 0. Priority: Woody / Mossy Multi-Branch Tree (including flowering Jacaranda/Wisteria/Sakura) BEFORE flower/orchid/fungi
  const isSingleCenteredStalk =
    (bp.maxBranchColumns ?? 1) <= 1 &&
    !bp.hasMultiBranchGaps &&
    (bp.stemTopFrac ?? 0.28) >= 0.24 &&
    vf.lowerWidthRatio < 0.42;
  const looksLikeTranslucentFungiColony =
    (vf.translucencyScore ?? 0) >= 0.48 &&
    vf.edgeSpikiness < 0.26 &&
    vf.lowerWidthRatio <= 0.38 &&
    !vf.hasGreenBasalStem &&
    vf.upperCapIslands >= 2.1;
  // Detectar si el "azul" de la foto es en realidad cielo diurno (luminoso + fondo claro)
  const tipRgb = hexToRgb(vf.colorLeafTip);
  const accentRgb = hexToRgb(vf.colorAccent);
  const hasDaylightSky =
    !vf.isDarkSceneBg &&
    ((tipRgb.b > tipRgb.r + 20 && tipRgb.b > 170) ||
      (accentRgb.b > accentRgb.r + 20 && accentRgb.b > 170));

  // 0A. Solo tratar como cristal/seta translúcida si NO es una foto de exterior con cielo diurno
  const isTranslucentOrXeno =
    !hasDaylightSky &&
    vf.isDarkSceneBg &&
    ((vf.translucencyScore ?? 0) >= 0.48 || (vf.iridescentScore ?? 0) >= 0.58);

  if (isTranslucentOrXeno && !isWoodyTrunk) {
    const isFungi = vf.topDensityRatio >= 0.46 && vf.lowerWidthRatio <= 0.48 && !vf.hasGreenBasalStem;
    return {
      kingdom: isFungi ? 'fungus_mushroom' : 'alien_crystal_xeno',
      subfamily: isFungi ? 'mycena_cluster_colony' : 'crystal_prism_geode',
      confidencePct: 89,
      reason: isFungi
        ? 'Espécimen translúcido con sombrero superior (seta/hongo).'
        : 'Espécimen translúcido o iridiscente (cristal/flora exótica).',
    };
  }

  // 0B. Árbol/Bonsái multi-rama: EXIGE tronco leñoso real y base más estrecha que el ancho total
  const isWoodyMultiBranchTreePriority =
    !looksLikeTranslucentFungiColony &&
    !isTranslucentOrXeno &&
    isWoodyTrunk &&
    !vf.hasGreenBasalStem &&
    (bp.maxBranchColumns ?? 1) >= 2 &&
    bp.hasMultiBranchGaps &&
    vf.lowerWidthRatio <= 0.45;

  if (isWoodyMultiBranchTreePriority) {
    // 1. Baobab / Tronco botella vertical liso
    if (bp.aspectRatio >= 1.5 && vf.edgeSpikiness <= 0.12 && !isDarkEbonyTrunk) {
      return {
        kingdom: 'tree_bonsai',
        subfamily: 'baobab_drago_tree',
        confidencePct: 92,
        reason: 'Tronco botella paquicaule vertical con copa superior (Baobab / Adenium).',
      };
    }

    // 2. Bonsái de tronco oscuro (ébano)
    if (isDarkEbonyTrunk && !isPinkOrVioletCanopy && vf.dominantHueCategory !== 'violet') {
      const isAutumnMaple =
        vf.dominantHueCategory === 'crimson' ||
        (vf.dominantHueCategory === 'golden' && vf.edgeSpikiness >= 0.25);
      return {
        kingdom: 'tree_bonsai',
        subfamily: isAutumnMaple ? 'palmate_maple_tree' : 'cloud_bonsai',
        confidencePct: 94,
        reason: isAutumnMaple
          ? 'Bonsái leñoso de tronco oscuro con follaje otoñal/carmesí.'
          : 'Bonsái escultural de tronco oscuro acanalado con nubes de follaje.',
      };
    }

    // 3. Árbol en floración (violeta/rosa) vs árbol simpodial
    const hasFloweringCanopy =
      vf.dominantHueCategory === 'violet' || isPinkOrVioletCanopy;

    return {
      kingdom: 'tree_bonsai',
      subfamily: hasFloweringCanopy ? 'flowering_canopy_tree' : 'cloud_bonsai',
      confidencePct: 92,
      reason: hasFloweringCanopy
        ? 'Árbol leñoso multi-rama en floración (copa floral sobre tronco maderable).'
        : 'Árbol o bonsái leñoso multi-rama con copa frondosa.',
    };
  }

  // 1. Fungi / Mushroom colonies & caps (evaluated BEFORE trees so smooth/multi-color clusters aren't hijacked by bonsai)
  if (
    !hasDaylightSky &&
    !vf.hasGreenBasalStem &&
    vf.edgeSpikiness < 0.35 &&
    vf.dominantHueCategory !== 'green' &&
    (vf.detectedArchetype === 'fungi_umbel_colony' ||
      (vf.isMultiColorSpecimen &&
        (vf.isDarkSceneBg || vf.upperCapIslands >= 1.8 || (bp.maxBranchColumns ?? 1) >= 2)) ||
      (vf.isDarkSceneBg &&
        (vf.upperCapIslands >= 2.1 ||
          ((bp.maxBranchColumns ?? 1) >= 3 &&
            (bp.stemTopFrac ?? 0.28) >= 0.22 &&
            vf.lowerWidthRatio <= 0.36))) ||
      ((vf.translucencyScore ?? 0) >= 0.42 && (bp.stemTopFrac ?? 0.28) >= 0.16))
  ) {
    const isMultiMycena =
      (bp.maxBranchColumns ?? 1) >= 2 || vf.upperCapIslands >= 2.0 || vf.isMultiColorSpecimen;
    return {
      kingdom: 'fungus_mushroom',
      subfamily: isMultiMycena ? 'mycena_cluster_colony' : 'classic_gilled_cap',
      confidencePct: 92,
      reason: isMultiMycena
        ? 'Colonia de setas / hongos multicolores o translúcidos sobre múltiples estípites.'
        : 'Estípite basal con sombrero superior acampanado característico de Hongo / Seta.',
    };
  }

  // 2. Mossy deadwood trunk
  if (vf.detectedArchetype === 'mossy_deadwood_trunk') {
    return {
      kingdom: 'herb_fern_plant',
      subfamily: 'moss_deadwood',
      confidencePct: 90,
      reason: 'Tronco serpentino con cobertura briófita verde de musgo.',
    };
  }

  // 3. Spherical umbel / dandelion / allium bubble flower (no activar por falso iridescentScore en cielo diurno)
  if (vf.detectedArchetype === 'umbel_bubble_flower' || (!hasDaylightSky && vf.iridescentScore >= 0.48)) {
    return {
      kingdom: 'flower',
      subfamily: 'spherical_umbel',
      confidencePct: 92,
      reason: 'Tallo esbelto coronado por una inflorescencia esférica radial (umbela).',
    };
  }

  // 4. Coral / Marine branching or reef structures
  if (
    vf.dominantHueCategory === 'cyan' &&
    !vf.hasGreenBasalStem &&
    vf.edgeSpikiness >= 0.32 &&
    !isDarkEbonyTrunk
  ) {
    return {
      kingdom: 'coral_marine',
      subfamily: 'branching_coral_fingers',
      confidencePct: 88,
      reason: 'Bifurcación múltiple en abanico con cromatismo marino cian/arrecife.',
    };
  }

  // 5A. Roseta suculenta basal ancha con escapo floral alto (ej. Agave americana / Aloe en floración)
  if (
    !isDarkEbonyTrunk &&
    !hasTrueWoodyTreeSilhouette &&
    vf.dominantHueCategory !== 'crimson' &&
    (bp.stemTopFrac ?? 0.28) <= 0.28 &&
    vf.lowerWidthRatio >= 0.34 &&
    vf.upperWidthRatio <= Math.max(0.62, vf.lowerWidthRatio * 0.92) &&
    (vf.detectedArchetype === 'spiny_claw_rosette' ||
      vf.edgeSpikiness >= 0.20 ||
      (hasDaylightSky && vf.dominantHueCategory === 'golden' && vf.upperCapIslands >= 3.0)) &&
    (vf.dominantHueCategory === 'green' ||
      vf.dominantHueCategory === 'golden' ||
      vf.warmOrangeRatio >= 0.1 ||
      hasDaylightSky)
  ) {
    return {
      kingdom: 'succulent_cactus',
      subfamily: 'horned_agave_aloe',
      confidencePct: 91,
      reason: 'Roseta basal ancha de pencas radiales con escapo floral elevado (Agave / Aloe en floración).',
    };
  }

  // 5. Compact low-stem rosette / succulent / protea / leafy clump
  if (bp.aspectRatio <= 1.24 && (bp.stemTopFrac ?? 0.28) <= 0.24 && !hasTrueWoodyTreeSilhouette) {
    if (
      vf.dominantHueCategory === 'green' &&
      (vf.warmOrangeRatio >= 0.12 || cMainRgb.r > 95) &&
      vf.edgeSpikiness < 0.38
    ) {
      return {
        kingdom: 'herb_fern_plant',
        subfamily: 'caladium_heart_leaves',
        confidencePct: 88,
        reason: 'Mata foliar compacta de hojas anchas acorazonadas con nervaduras.',
      };
    }

    if (vf.detectedArchetype === 'spiny_claw_rosette') {
      return {
        kingdom: 'succulent_cactus',
        subfamily: 'horned_agave_aloe',
        confidencePct: 91,
        reason: 'Roseta suculenta de pencas cónicas puntiagudas dispuestas en espiral.',
      };
    }

    if (
      vf.dominantHueCategory === 'green' &&
      !isPinkOrVioletCanopy &&
      (vf.edgeSpikiness >= 0.34 || ((bp.maxBranchColumns ?? 1) >= 2 && bp.hasMultiBranchGaps))
    ) {
      return {
        kingdom: 'herb_fern_plant',
        subfamily: vf.edgeSpikiness >= 0.34 ? 'fern_palm_fronds' : 'caladium_heart_leaves',
        confidencePct: 90,
        reason: 'Mata foliar o helecho verde compacto con frondas / hojas desplegadas.',
      };
    }

    if (isPinkOrVioletCanopy && vf.capSpotVariance >= 0.24) {
      return {
        kingdom: 'succulent_cactus',
        subfamily: 'fleshy_rosette',
        confidencePct: 91,
        reason: 'Roseta suculenta compacta de hojas carnosas moteadas.',
      };
    }

    if (isPinkOrVioletCanopy && vf.edgeSpikiness >= 0.36) {
      return {
        kingdom: 'flower',
        subfamily: 'protea_crown',
        confidencePct: 89,
        reason: 'Corona floral radial de brácteas puntiagudas tipo Protea.',
      };
    }

    return {
      kingdom: 'succulent_cactus',
      subfamily: 'fleshy_rosette',
      confidencePct: 87,
      reason: 'Roseta compacta sin tronco alto compatible con Suculenta / Echeveria.',
    };
  }

  // 6. Tall spike, tropical flowers, and green-stemmed colorful blossoms
  if (
    bp.aspectRatio >= 1.45 &&
    (vf.warmOrangeRatio >= 0.18 || vf.dominantHueCategory === 'golden' || vf.dominantHueCategory === 'crimson') &&
    vf.upperWidthRatio <= 0.46
  ) {
    return {
      kingdom: 'flower',
      subfamily: 'conical_spike',
      confidencePct: 90,
      reason: 'Inflorescencia vertical esbelta en espiga cónica cálida.',
    };
  }

  if (
    (vf.dominantHueCategory === 'crimson' || vf.dominantHueCategory === 'golden') &&
    bp.aspectRatio >= 1.15 &&
    !hasTrueWoodyTreeSilhouette &&
    (vf.topDensityRatio <= 0.54 ||
      (vf.edgeSpikiness >= 0.26 && vf.upperWidthRatio <= 0.62 && vf.lowerWidthRatio >= 0.24))
  ) {
    return {
      kingdom: 'flower',
      subfamily: 'heliconia_candelabra',
      confidencePct: 91,
      reason: 'Inflorescencia tropical péndula en zigzag de brácteas cálidas (Heliconia).',
    };
  }

  if (
    vf.hasGreenBasalStem &&
    (vf.dominantHueCategory === 'crimson' ||
      vf.dominantHueCategory === 'violet' ||
      vf.dominantHueCategory === 'golden' ||
      isPinkOrVioletCanopy)
  ) {
    const sub =
      vf.capSpotVariance >= 0.25
        ? 'orchid_zygomorphic'
        : vf.edgeSpikiness >= 0.36
        ? 'protea_crown'
        : 'solitary_corolla';
    return {
      kingdom: 'flower',
      subfamily: sub,
      confidencePct: 91,
      reason: 'Tallo verde basal coronado por flor o brácteas de color vivo.',
    };
  }

  // 7. Genuine Woody Trees & Bonsai (only with woody trunk + elevated crown silhouette)
  const hasWoodyMultiBranchTree =
    vf.detectedArchetype === 'gnarled_bonsai_cloud' ||
    vf.detectedArchetype === 'weeping_tree' ||
    (hasTrueWoodyTreeSilhouette && (bp.maxBranchColumns ?? 1) >= 2 && bp.hasMultiBranchGaps);

  if (hasWoodyMultiBranchTree) {
    const isWeepingPinkWisteria =
      isPinkOrVioletCanopy &&
      !isDarkEbonyTrunk &&
      (bp.stemTopFrac ?? 0.28) >= 0.20 &&
      vf.upperWidthRatio >= 0.55;

    const isSucculentCaudex =
      !isWeepingPinkWisteria &&
      !isDarkEbonyTrunk &&
      hasLavenderCoolPetals &&
      (bp.stemTopFrac ?? 0.28) <= 0.24 &&
      vf.upperCapIslands >= 2.8 &&
      vf.warmOrangeRatio < 0.14;

    if (isSucculentCaudex) {
      return {
        kingdom: 'succulent_cactus',
        subfamily: 'caudex_rosette_tree',
        confidencePct: 93,
        reason: 'Tronco caudex grueso ramificado en brazos cortos con rosetas carnosas pastel/lavanda.',
      };
    }

    if (isWeepingPinkWisteria) {
      return {
        kingdom: 'tree_bonsai',
        subfamily: 'weeping_wisteria_tree',
        confidencePct: 92,
        reason: 'Tronco leñoso con copa ancha y racimos florales colgantes en cascada.',
      };
    }

    if (vf.dominantHueCategory === 'green' && vf.edgeSpikiness >= 0.34) {
      return {
        kingdom: 'tree_bonsai',
        subfamily: 'conifer_pine_bonsai',
        confidencePct: 94,
        reason: 'Estructura leñosa multi-rama con follaje verde acicular de pino/conífera.',
      };
    }

    if (
      (!isDarkEbonyTrunk && vf.warmOrangeRatio >= 0.22 && vf.edgeSpikiness >= 0.38) ||
      (vf.dominantHueCategory === 'crimson' && vf.edgeSpikiness >= 0.28)
    ) {
      return {
        kingdom: 'tree_bonsai',
        subfamily: 'palmate_maple_tree',
        confidencePct: 94,
        reason: 'Árbol/bonsái ramificado con follaje estrellado otoñal o carmesí (arce japonés).',
      };
    }

    if (
      vf.dominantHueCategory === 'green' &&
      !isDarkEbonyTrunk &&
      vf.trunkSCurve < 0.22
    ) {
      if (vf.edgeSpikiness >= 0.34) {
        return {
          kingdom: 'herb_fern_plant',
          subfamily: 'fern_palm_fronds',
          confidencePct: 89,
          reason: 'Frondas o ramas foliares arqueadas de clorofila dominante.',
        };
      }
      return {
        kingdom: 'tree_bonsai',
        subfamily: 'weeping_willow_tree',
        confidencePct: 90,
        reason: 'Tronco leñoso con ramas arqueadas y follaje verde en caída suave.',
      };
    }

    if (
      vf.dominantHueCategory === 'green' &&
      vf.edgeSpikiness < 0.34 &&
      (vf.lowerWidthRatio >= 0.36 || bp.aspectRatio <= 1.12)
    ) {
      return {
        kingdom: 'tree_bonsai',
        subfamily: 'weeping_willow_tree',
        confidencePct: 91,
        reason: 'Tronco leñoso con ramas arqueadas y follaje verde en caída suave.',
      };
    }

    if (isDarkEbonyTrunk || (vf.trunkSCurve >= 0.20 && vf.dominantHueCategory !== 'crimson')) {
      return {
        kingdom: 'tree_bonsai',
        subfamily: 'cloud_bonsai',
        confidencePct: 92,
        reason: 'Tronco leñoso oscuro o retorcido con ramas separadas y almohadillas tipo bonsái.',
      };
    }
  }

  // 8. Green herbaceous / fern / palm foliage plant
  if (vf.dominantHueCategory === 'green' && !isPinkOrVioletCanopy) {
    const sub =
      vf.edgeSpikiness >= 0.34
        ? 'fern_palm_fronds'
        : bp.aspectRatio >= 1.65
        ? 'bamboo_segmented'
        : 'caladium_heart_leaves';
    return {
      kingdom: 'herb_fern_plant',
      subfamily: sub,
      confidencePct: 88,
      reason: 'Planta herbácea / foliar de clorofila dominante.',
    };
  }

  // 9. Default non-green specimen: comprobar primero roseta exterior espinosa o cielo diurno dorado con múltiples islas
  if (
    hasDaylightSky &&
    !isPinkOrVioletCanopy &&
    ((vf.edgeSpikiness >= 0.22 && vf.lowerWidthRatio >= 0.32) ||
      (vf.dominantHueCategory === 'golden' &&
        vf.upperCapIslands >= 3.0 &&
        vf.lowerWidthRatio >= 0.5 &&
        bp.aspectRatio >= 1.15))
  ) {
    return {
      kingdom: 'succulent_cactus',
      subfamily: 'horned_agave_aloe',
      confidencePct: 87,
      reason: 'Roseta basal espinosa o escapo floral dorado en escena diurna exterior (Agave / Aloe).',
    };
  }

  return {
    kingdom: 'flower',
    subfamily:
      vf.capSpotVariance >= 0.26
        ? 'orchid_zygomorphic'
        : vf.edgeSpikiness >= 0.36
        ? 'protea_crown'
        : 'solitary_corolla',
    confidencePct: 86,
    reason: 'Tallo floral coronado por corola / pétalos diferenciados.',
  };
}

export interface ImageVisionFeatures {
  colorTrunk: string;
  colorLeafMain: string;
  colorLeafTip: string;
  colorFlower: string;
  colorAccent: string;
  aspectRatio: number;
  centerOpenness: number;
  topDensityRatio: number;
  edgeSpikiness: number;
  dominantHueCategory: 'green' | 'crimson' | 'violet' | 'golden' | 'cyan' | 'earthy';
  // Advanced 2D slice tomography & morphological measurements
  isDarkSceneBg: boolean;
  upperCapIslands: number;
  midStemIslands: number;
  vividClusterCount: number;
  capSpotVariance: number;
  trunkSCurve: number;
  upperWidthRatio: number;
  lowerWidthRatio: number;
  apexWidthRatio?: number;
  midBulgeRatio?: number;
  warmOrangeRatio: number;
  hasEnclosedCenterHole: boolean;
  iridescentScore: number;
  hasGreenBasalStem: boolean;
  silhouetteRadii: number[];
  colorUpper: string;
  colorLower: string;
  detectedArchetype: DetectedBotanicalArchetype;
  extractedMultiPalette?: string[];
  isMultiColorSpecimen?: boolean;
  translucencyScore?: number;
}

export interface PreparedPlantImage {
  previewDataUrl: string;
  imageBase64: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  fileName: string;
  visionFeatures: ImageVisionFeatures;
  photoSculptData: PhotoSculptBlueprint;
  debugMaskDataUrl?: string;
  debugColorGridDataUrl?: string;
  scanResolution?: string;
  foregroundCoveragePct?: number;
  /** Stage 1 Auto-Detected Primary Kingdom (Flor, Suculenta/Cactus, Árbol/Bonsái, Planta/Helecho, Hongo, Coral, Carnívora, Cristal) */
  detectedKingdom: BotanicalKingdomId;
  /** Stage 2 Auto-Detected Subfamily inside that Kingdom */
  detectedSubfamily: string;
  detectedConfidencePct: number;
  detectedKingdomReason: string;
}

export interface AiPlantDesignResult {
  identifiedName: string;
  scientificName: string;
  reasoningSummary: string;
  recommendedBase: EcosystemBaseType;
  recommendedBgId: string;
  backgroundHex: string;
  groundHex: string;
  params: TreeParams;
  createdElement: CustomBotanicalElement;
  createdPreset: SpeciesPreset;
  providerUsed?: string;
  detectedKingdom?: BotanicalKingdomId;
  detectedSubfamily?: string;
  partLibraryReport?: {
    newlySavedNames: string[];
    reusedNames: string[];
  };
}

const CUSTOM_ELEMENTS_STORAGE_KEY = 'arborea_custom_elements_v1';
const CUSTOM_SPECIES_STORAGE_KEY = 'arborea_custom_species_v1';

export function upgradeSynthesizedCustomElement(
  el: CustomBotanicalElement
): CustomBotanicalElement {
  const text = `${el.name || ''} ${el.scientificName || ''} ${el.description || ''}`.toLowerCase();
  const isLegacyCanopy =
    el.canopyElement === 'custom_flower_corolla' ||
    el.canopyElement === 'cloud_bonsai_pads' ||
    el.canopyElement === 'custom_leaf_lamina';

  const isBubbleUmbel =
    isLegacyCanopy &&
    (text.includes('burbuja') ||
      text.includes('sphaer') ||
      text.includes('diente de le') ||
      (text.includes('iridisc') && text.includes('esf')));

  if (isBubbleUmbel) {
    return {
      ...el,
      stemStructure: 'herbaceous_curved_stalk',
      canopyElement: 'spherical_bubble_umbel',
      surfaceElement: 'smooth_striated',
      hangingElement: 'hanging_pods_berries',
      synthesizedHeadTopology: 'spherical_umbel_rays',
      synthesizedTipPrimitive: 'iridescent_bubble',
      synthesizedBasalFoliage: 'long_grass_blades',
      stemCount: 1,
      trunkBentS: Math.max(0.32, el.trunkBentS ?? 0.36),
      umbelRayCount: el.umbelRayCount ?? 68,
      umbelSphereRatio: el.umbelSphereRatio ?? 0.96,
      tipBubbleScale: el.tipBubbleScale ?? 1.18,
      basalLeafCount: el.basalLeafCount ?? 16,
      basalLeafLength: el.basalLeafLength ?? 1.25,
      iridescentShift: el.iridescentShift ?? 0.92,
      aiNewPartsReport:
        el.aiNewPartsReport ||
        'Nuevas piezas 3D sintetizadas por IA: 1) Tallo herbáceo verde estriado en S, 2) Umbela esférica 360° de filamentos radiantes con burbujas iridiscentes multicolores y gotas de rocío, 3) Penacho basal de hojas herbáceas arqueadas.',
    };
  }

  const isMossyTrunk =
    el.canopyElement === 'custom_leaf_lamina' &&
    (text.includes('lignum') || text.includes('muñon') || text.includes('deadwood')) &&
    (text.includes('musgo') || text.includes('bryophyt')) &&
    !text.includes('floración') &&
    !text.includes('bonsái') &&
    !text.includes('bonsai');

  if (isMossyTrunk) {
    return {
      ...el,
      stemStructure: 'serpentine_mossy_deadwood',
      canopyElement: 'moss_velvet_mantle',
      surfaceElement: 'moss_lichen_bark',
      hangingElement: 'mycelial_fuzz',
      synthesizedHeadTopology: 'none',
      synthesizedTipPrimitive: 'bryophyte_moss_pad',
      synthesizedBasalFoliage: 'none',
      trunkBentS: Math.max(0.78, el.trunkBentS ?? 0.82),
      aiNewPartsReport:
        'Síntesis 3D de nuevas partes: 1) Tronco de madera envejecida en doble curva S serpentina con fibras helicoidales, 2) Muñones leñosos apicales y laterales desgastados sin hojas planas, 3) Manto de cojines y micro-filamentos de musgo briófito verde adheridos a las crestas de la corteza.',
    };
  }

  if (
    el.canopyElement === 'spotted_orchid_labellum_corolla' &&
    ((el.petalOpenness ?? 0.4) < 0.75 || (el.stemCount ?? 1) > 1)
  ) {
    return {
      ...el,
      stemStructure: 'herbaceous_curved_stalk',
      canopyElement: 'spotted_orchid_labellum_corolla',
      petalOpenness: Math.max(0.88, el.petalOpenness ?? 0.88),
      stemCount: 1,
    };
  }

  return el;
}

export function loadSavedCustomElements(): CustomBotanicalElement[] {
  try {
    const raw = localStorage.getItem(CUSTOM_ELEMENTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    let mutated = false;
    const upgraded = parsed.map((item: CustomBotanicalElement) => {
      const next = upgradeSynthesizedCustomElement(item);
      if (next !== item) mutated = true;
      return next;
    });
    if (mutated) {
      localStorage.setItem(CUSTOM_ELEMENTS_STORAGE_KEY, JSON.stringify(upgraded));
    }
    return upgraded;
  } catch {
    return [];
  }
}

function safePersistListWithQuotaFallback<T>(
  storageKey: string,
  items: T[],
  compactOlderItem?: (item: T) => T
): T[] {
  const tryWrite = (list: T[]): boolean => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(list));
      return true;
    } catch {
      return false;
    }
  };

  if (tryWrite(items)) return items;

  // QuotaExceededError fallback #1: trim history to 25 most recent items
  const trimmed25 = items.slice(0, 25);
  if (tryWrite(trimmed25)) return trimmed25;

  // QuotaExceededError fallback #2: compact bulky photoSculptData on older items (keep newest 6 intact)
  if (compactOlderItem) {
    const compacted = trimmed25.map((item, idx) => (idx < 6 ? item : compactOlderItem(item)));
    if (tryWrite(compacted)) return compacted;
    const compacted12 = compacted.slice(0, 12);
    if (tryWrite(compacted12)) return compacted12;
  }

  // Final fallback: keep newest 10 items
  const trimmed10 = items.slice(0, 10);
  tryWrite(trimmed10);
  return trimmed10;
}

export function saveCustomElementToApp(el: CustomBotanicalElement): CustomBotanicalElement[] {
  const upgradedEl = upgradeSynthesizedCustomElement(el);
  const existing = loadSavedCustomElements().filter((item) => item.id !== upgradedEl.id);
  const next = [upgradedEl, ...existing].slice(0, 60);
  return safePersistListWithQuotaFallback(CUSTOM_ELEMENTS_STORAGE_KEY, next, (item) => {
    const { photoSculptData: _dropped, ...rest } = item;
    return rest;
  });
}

export function deleteCustomElementFromApp(elementId: string, matchName?: string): CustomBotanicalElement[] {
  const existing = loadSavedCustomElements();
  const next = existing.filter(
    (item) => item.id !== elementId && (!matchName || item.name !== matchName)
  );
  try {
    localStorage.setItem(CUSTOM_ELEMENTS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return next;
}

export function loadSavedCustomSpecies(): SpeciesPreset[] {
  try {
    const raw = localStorage.getItem(CUSTOM_SPECIES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    let mutated = false;
    const upgraded = parsed.map((sp: SpeciesPreset) => {
      if (!sp?.params?.customElement) return sp;
      const nextEl = upgradeSynthesizedCustomElement(sp.params.customElement);
      const isOrchid = nextEl.canopyElement === 'spotted_orchid_labellum_corolla';
      const isOrchidOrFlower =
        isOrchid ||
        nextEl.canopyElement === 'custom_flower_corolla' ||
        Boolean(sp.name && /orqu[ií]dea/i.test(sp.name));
      const isGreenHex = (hex?: string) => {
        if (!hex || !/^#[0-9a-f]{6}$/i.test(hex)) return false;
        const r = parseInt(hex.slice(1, 3), 16);
        const g = parseInt(hex.slice(3, 5), 16);
        const b = parseInt(hex.slice(5, 7), 16);
        return g > r + 12 && g > b + 6;
      };
      const needsOrchidFix =
        isOrchidOrFlower &&
        (sp.params.showRoots !== false ||
          isGreenHex(sp.params.colorLeafMain) ||
          (sp.params.height ?? 0) > 1.8 ||
          nextEl.canopyElement !== 'spotted_orchid_labellum_corolla');
      if (nextEl !== sp.params.customElement || needsOrchidFix) {
        mutated = true;
        const isMoss = nextEl.canopyElement === 'moss_velvet_mantle';
        if (isOrchidOrFlower) {
          const fixGreen = isGreenHex(sp.params.colorLeafMain);
          const sanitizedEl: CustomBotanicalElement = {
            ...nextEl,
            stemStructure: 'herbaceous_curved_stalk',
            canopyElement: 'spotted_orchid_labellum_corolla',
            petalOpenness: 0.88,
            stemCount: 1,
            lobeCount: 5,
          };
          return {
            ...sp,
            params: {
              ...sp.params,
              height:
                sp.params.height && sp.params.height <= 1.8
                  ? sp.params.height
                  : 1.15,
              radius: Math.min(0.065, sp.params.radius || 0.055),
              showRoots: false,
              colorTrunk: '#2e6f23',
              colorLeafMain: fixGreen ? '#2b1638' : sp.params.colorLeafMain,
              colorLeafTip: fixGreen ? '#6b21a8' : sp.params.colorLeafTip,
              colorFlower: fixGreen ? '#eab308' : sp.params.colorFlower,
              colorAccent: fixGreen ? '#facc15' : sp.params.colorAccent,
              customElement: sanitizedEl,
            },
          };
        }
        return {
          ...sp,
          params: {
            ...sp.params,
            barkType: isMoss ? 'mossy_deadwood' : sp.params.barkType,
            colorTrunk: isMoss ? '#583e2a' : '#2e6f23',
            colorLeafMain: isMoss ? '#4a7c1d' : '#fb923c',
            colorLeafTip: isMoss ? '#7cb524' : '#f472b6',
            colorFlower: isMoss ? '#5c8f22' : '#c084fc',
            colorAccent: isMoss ? '#8ec435' : '#38bdf8',
            customElement: nextEl,
          },
        };
      }
      return sp;
    });
    if (mutated) {
      localStorage.setItem(CUSTOM_SPECIES_STORAGE_KEY, JSON.stringify(upgraded));
    }
    return upgraded;
  } catch {
    return [];
  }
}

export function saveCustomSpeciesToApp(preset: SpeciesPreset): SpeciesPreset[] {
  const existing = loadSavedCustomSpecies().filter((item) => item.id !== preset.id);
  const next = [preset, ...existing].slice(0, 60);
  return safePersistListWithQuotaFallback(CUSTOM_SPECIES_STORAGE_KEY, next, (sp) => {
    if (!sp.params?.customElement?.photoSculptData) return sp;
    const { photoSculptData: _dropped, ...restEl } = sp.params.customElement;
    return {
      ...sp,
      params: {
        ...sp.params,
        customElement: restEl,
      },
    };
  });
}

export function deleteCustomSpeciesFromApp(presetId: string): SpeciesPreset[] {
  const existing = loadSavedCustomSpecies().filter((item) => item.id !== presetId);
  try {
    localStorage.setItem(CUSTOM_SPECIES_STORAGE_KEY, JSON.stringify(existing));
  } catch {
    // ignore storage quota errors
  }
  return existing;
}

export type PartModuleType =
  | 'stem'
  | 'canopy'
  | 'surface'
  | 'hanging'
  | 'synthesizedTip'
  | 'basalFoliage';

export interface SavedPartModule {
  id: string;
  name: string;
  partType: PartModuleType;
  element: CustomBotanicalElement;
  createdAt: number;
}

const SAVED_PARTS_KEY = 'arborea_saved_parts_modules_v1';

export function loadSavedPartsModules(): SavedPartModule[] {
  try {
    const raw = localStorage.getItem(SAVED_PARTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function replaceSavedPartModules(next: SavedPartModule[]): SavedPartModule[] {
  try {
    localStorage.setItem(SAVED_PARTS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return next;
}

export function saveCustomPartModule(
  partName: string,
  partType: PartModuleType,
  element: CustomBotanicalElement
): SavedPartModule[] {
  try {
    const cleanName = partName.trim() || element.name || 'Parte Modular';
    const existing = loadSavedPartsModules().filter((p) => p.name !== cleanName);
    const newPart: SavedPartModule = {
      id: `part_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      name: cleanName,
      partType,
      element: {
        ...element,
        name: cleanName,
        aiNewPartsReport:
          element.aiNewPartsReport ||
          'Parte modular guardada en la biblioteca para reutilización con IA.',
      },
      createdAt: Date.now(),
    };
    const next = [newPart, ...existing].slice(0, 100);
    localStorage.setItem(SAVED_PARTS_KEY, JSON.stringify(next));
    return next;
  } catch (e) {
    console.error('Error guardando la parte modular en localStorage:', e);
    return loadSavedPartsModules();
  }
}

export function deleteSavedPartModule(partId: string): SavedPartModule[] {
  try {
    const next = loadSavedPartsModules().filter((p) => p.id !== partId);
    localStorage.setItem(SAVED_PARTS_KEY, JSON.stringify(next));
    return next;
  } catch {
    return loadSavedPartsModules();
  }
}

function rgbToHex(r: number, g: number, b: number): string {
  const clampByte = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clampByte(r), clampByte(g), clampByte(b)]
      .map((x) => x.toString(16).padStart(2, '0'))
      .join('')
  );
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      case b:
        h = (r - g) / d + 4;
        break;
    }
    h /= 6;
  }
  return [h * 360, s, l];
}

function extractVisionFeaturesFromCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number
): ImageVisionFeatures {
  const imgData = ctx.getImageData(0, 0, w, h).data;

  // 1. Sample border pixels (top, left, right margins) to detect background color & luminance
  const borderSamples: [number, number, number, number, number][] = []; // r, g, b, sat, lum
  const borderStep = Math.max(2, Math.floor(Math.min(w, h) / 40));
  for (let x = 0; x < w; x += borderStep) {
    for (const y of [2, Math.min(h - 1, Math.floor(h * 0.04))]) {
      const idx = (y * w + x) * 4;
      if (imgData[idx + 3] > 40) {
        const [, sat, lum] = rgbToHsl(imgData[idx], imgData[idx + 1], imgData[idx + 2]);
        borderSamples.push([imgData[idx], imgData[idx + 1], imgData[idx + 2], sat, lum]);
      }
    }
  }
  for (let y = 0; y < Math.floor(h * 0.7); y += borderStep) {
    for (const x of [2, Math.max(0, w - 3)]) {
      const idx = (y * w + x) * 4;
      if (imgData[idx + 3] > 40) {
        const [, sat, lum] = rgbToHsl(imgData[idx], imgData[idx + 1], imgData[idx + 2]);
        borderSamples.push([imgData[idx], imgData[idx + 1], imgData[idx + 2], sat, lum]);
      }
    }
  }

  let avgBorderLum = 0.85;
  let avgBorderR = 240;
  let avgBorderG = 240;
  let avgBorderB = 240;
  if (borderSamples.length > 0) {
    let sumL = 0,
      sumR = 0,
      sumG = 0,
      sumB = 0;
    for (const [r, g, b, , l] of borderSamples) {
      sumR += r;
      sumG += g;
      sumB += b;
      sumL += l;
    }
    avgBorderR = sumR / borderSamples.length;
    avgBorderG = sumG / borderSamples.length;
    avgBorderB = sumB / borderSamples.length;
    avgBorderLum = sumL / borderSamples.length;
  }

  // Also sample 4 corners + lateral midpoints cleanly so dark forests aren't fooled by one bright sky ray
  const anchorPts: [number, number][] = [
    [2, 2],
    [Math.max(0, w - 3), 2],
    [2, Math.max(0, h - 3)],
    [Math.max(0, w - 3), Math.max(0, h - 3)],
    [2, Math.floor(h * 0.5)],
    [Math.max(0, w - 3), Math.floor(h * 0.5)],
  ];
  let anchorLumSum = 0;
  let anchorLumCnt = 0;
  for (const [ax, ay] of anchorPts) {
    const aIdx = (ay * w + ax) * 4;
    if (imgData[aIdx + 3] > 40) {
      const [, , lum] = rgbToHsl(imgData[aIdx], imgData[aIdx + 1], imgData[aIdx + 2]);
      anchorLumSum += lum;
      anchorLumCnt++;
    }
  }
  const anchorEdgeAvgLum = anchorLumCnt > 0 ? anchorLumSum / anchorLumCnt : avgBorderLum;
  const isDarkSceneBg = avgBorderLum < 0.32 || anchorEdgeAvgLum < 0.22;

  const isPixelForeground = (r: number, g: number, b: number, a: number): boolean => {
    if (a < 60) return false;
    const [, sat, lum] = rgbToHsl(r, g, b);
    if (!isDarkSceneBg) {
      const isCheckerboardGrey = sat < 0.08 && lum > 0.7;
      const isNearWhite = lum > 0.9 && sat < 0.2;
      const distToBorder = Math.hypot(r - avgBorderR, g - avgBorderG, b - avgBorderB);
      if (isCheckerboardGrey || isNearWhite || (distToBorder < 26 && sat < 0.15)) {
        return false;
      }
      return true;
    } else {
      const distToBorder = Math.hypot(r - avgBorderR, g - avgBorderG, b - avgBorderB);
      if (lum < 0.05) return false;
      if (distToBorder < 34 && sat < 0.35 && lum < avgBorderLum + 0.1) return false;
      if (sat < 0.22 && lum < avgBorderLum + 0.06) return false;
      return true;
    }
  };

  let minX = w;
  let maxX = 0;
  let minY = h;
  let maxY = 0;

  const trunkSamples: [number, number, number][] = [];
  const woodBarkSamples: [number, number, number][] = [];
  const mossGreenSamples: [number, number, number][] = [];
  const lowerGreenSamples: [number, number, number][] = [];
  const leafMainSamples: [number, number, number][] = [];
  const leafTipSamples: [number, number, number][] = [];
  const accentSamples: [number, number, number][] = [];
  const darkSpotSamples: [number, number, number][] = [];

  // Hue-specific buckets in the upper crown so complementary iridescent colors never cancel out into beige!
  const upperWarmCoralSamples: [number, number, number][] = [];
  const upperPinkVioletSamples: [number, number, number][] = [];
  const upperCyanBlueSamples: [number, number, number][] = [];
  const upperZoneAllSamples: [number, number, number][] = [];
  const lowerZoneAllSamples: [number, number, number][] = [];

  let fgCount = 0;
  let centerMidCount = 0;
  let topHalfFg = 0;
  let botHalfFg = 0;
  let edgeTransitions = 0;

  let hueGreenVotes = 0;
  let hueCrimsonVotes = 0;
  let hueVioletVotes = 0;
  let hueGoldenVotes = 0;
  let hueCyanVotes = 0;
  let warmOrangePixels = 0;
  let luminousSatPixels = 0;
  const hueSectorSumR = new Array<number>(12).fill(0);
  const hueSectorSumG = new Array<number>(12).fill(0);
  const hueSectorSumB = new Array<number>(12).fill(0);
  const hueSectorCount = new Array<number>(12).fill(0);

  const step = Math.max(1, Math.floor(Math.min(w, h) / 96));

  const NUM_BANDS = 10;
  const bandFgRuns = new Array<number>(NUM_BANDS).fill(0);
  const bandVividRuns = new Array<number>(NUM_BANDS).fill(0);
  const bandMinX = new Array<number>(NUM_BANDS).fill(w);
  const bandMaxX = new Array<number>(NUM_BANDS).fill(0);
  const bandCentroidXSum = new Array<number>(NUM_BANDS).fill(0);
  const bandFgCount = new Array<number>(NUM_BANDS).fill(0);
  const bandSpotTransitions = new Array<number>(NUM_BANDS).fill(0);

  for (let y = 0; y < h; y += step) {
    let prevIsFg = false;
    let prevIsVivid = false;
    let currentFgRunLen = 0;
    let currentVividRunLen = 0;
    const bandIdx = Math.min(NUM_BANDS - 1, Math.floor((y / h) * NUM_BANDS));

    for (let x = 0; x < w; x += step) {
      const idx = (y * w + x) * 4;
      const r = imgData[idx];
      const g = imgData[idx + 1];
      const b = imgData[idx + 2];
      const a = imgData[idx + 3];

      const [hue, sat, lum] = rgbToHsl(r, g, b);
      const isFg = isPixelForeground(r, g, b, a);
      const isVivid = isFg && sat > 0.35 && lum > 0.25 && lum < 0.88;

      if (isFg !== prevIsFg) {
        edgeTransitions++;
        if (!isFg && currentFgRunLen >= 2) {
          bandFgRuns[bandIdx]++;
        }
        currentFgRunLen = 0;
        prevIsFg = isFg;
      }
      if (isFg) currentFgRunLen++;

      if (isVivid !== prevIsVivid) {
        if (!isVivid && currentVividRunLen >= 2) {
          bandVividRuns[bandIdx]++;
        }
        if (isFg && bandIdx <= 6) {
          bandSpotTransitions[bandIdx]++;
        }
        currentVividRunLen = 0;
        prevIsVivid = isVivid;
      }
      if (isVivid) currentVividRunLen++;

      if (!isFg) continue;

      fgCount++;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;

      if (x < bandMinX[bandIdx]) bandMinX[bandIdx] = x;
      if (x > bandMaxX[bandIdx]) bandMaxX[bandIdx] = x;
      bandCentroidXSum[bandIdx] += x / w;
      bandFgCount[bandIdx]++;

      const normX = x / w;
      const normY = y / h;
      if (normY < 0.56) topHalfFg++;
      else botHalfFg++;

      if (normX > 0.36 && normX < 0.64 && normY > 0.25 && normY < 0.68) {
        centerMidCount++;
      }

      // Collect upper-crown hue buckets (y < 0.65, central 76% width so bokeh forest edges don't dominate)
      if (normY < 0.66 && normX > 0.12 && normX < 0.88 && sat > 0.26 && lum > 0.22 && lum < 0.88) {
        if ((hue >= 345 || hue <= 52) && sat > 0.32) {
          upperWarmCoralSamples.push([r, g, b]);
        } else if (hue >= 255 && hue < 345 && sat > 0.26) {
          upperPinkVioletSamples.push([r, g, b]);
        } else if (hue >= 170 && hue < 255 && sat > 0.25) {
          upperCyanBlueSamples.push([r, g, b]);
        }
      }

      // Collect lower-half chlorophyll green stem/basal leaf samples
      if (normY >= 0.52 && hue >= 65 && hue <= 165 && sat > 0.22 && lum > 0.12 && lum < 0.70) {
        lowerGreenSamples.push([r, g, b]);
      }
      if (normY < 0.44 && sat > 0.14 && lum > 0.12 && lum < 0.90) {
        upperZoneAllSamples.push([r, g, b]);
      } else if (normY > 0.58 && sat > 0.12 && lum > 0.10 && lum < 0.85) {
        lowerZoneAllSamples.push([r, g, b]);
      }

      // Collect pure brown wood bark samples vs chlorophyll moss green samples
      if (hue >= 14 && hue <= 48 && sat >= 0.16 && sat <= 0.65 && lum >= 0.10 && lum <= 0.52) {
        woodBarkSamples.push([r, g, b]);
      } else if (hue >= 58 && hue <= 158 && sat >= 0.26 && lum >= 0.14 && lum <= 0.62) {
        mossGreenSamples.push([r, g, b]);
      }

      if (sat > 0.18) {
        if (hue >= 10 && hue <= 46 && sat > 0.38 && lum > 0.25) {
          warmOrangePixels++;
        }
        if (sat > 0.24 && lum > 0.14 && lum < 0.90) {
          const sec = Math.min(11, Math.floor((((hue % 360) + 360) % 360) / 30));
          hueSectorSumR[sec] += r;
          hueSectorSumG[sec] += g;
          hueSectorSumB[sec] += b;
          hueSectorCount[sec]++;
          if (sat > 0.36 && lum > 0.38) {
            luminousSatPixels++;
          }
        }
        if ((hue >= 335 || hue <= 18) && sat > 0.25) hueCrimsonVotes += 2;
        else if (hue > 18 && hue < 68 && lum > 0.28) hueGoldenVotes += 2.1;
        else if (hue >= 68 && hue <= 165) hueGreenVotes += 2;
        else if (hue >= 245 && hue < 335) hueVioletVotes += 2;
        else if (hue > 165 && hue < 245) hueCyanVotes += 1.8;
      }

      const isWoodyOrStalk =
        (sat < 0.38 && lum > 0.05 && lum < 0.48) ||
        (hue >= 12 && hue <= 48 && sat < 0.62 && lum < 0.46);

      // Ignore white-background anti-aliased fringe pixels (lum > 0.72 with moderate saturation) for foliage colors
      const isWhiteHaloFringe = !isDarkSceneBg && lum > 0.70 && sat < 0.52;

      if (isWoodyOrStalk && normY > 0.32) {
        trunkSamples.push([r, g, b]);
      } else if (isWoodyOrStalk && normY <= 0.55) {
        darkSpotSamples.push([r, g, b]);
        trunkSamples.push([r, g, b]);
      } else if (!isWhiteHaloFringe && sat > 0.42 && lum > 0.36 && lum <= 0.70) {
        leafTipSamples.push([r, g, b]);
        if (sat > 0.58) accentSamples.push([r, g, b]);
      } else if (!isWhiteHaloFringe && sat > 0.22 && lum <= 0.66) {
        leafMainSamples.push([r, g, b]);
      } else if (lum < 0.55) {
        trunkSamples.push([r, g, b]);
      }
    }
    if (currentFgRunLen >= 2) bandFgRuns[bandIdx]++;
    if (currentVividRunLen >= 2) bandVividRuns[bandIdx]++;
  }

  const avgColor = (
    arr: [number, number, number][],
    fallback: string
  ): string => {
    if (arr.length === 0) return fallback;
    let sr = 0;
    let sg = 0;
    let sb = 0;
    for (const [r, g, b] of arr) {
      sr += r;
      sg += g;
      sb += b;
    }
    return rgbToHex(sr / arr.length, sg / arr.length, sb / arr.length);
  };

  // Compute multi-hue iridescence score (high when warm coral/orange + cool cyan/blue or pink/violet coexist in upper head)
  const upperHueTotal = Math.max(
    1,
    upperWarmCoralSamples.length + upperPinkVioletSamples.length + upperCyanBlueSamples.length
  );
  const warmFrac = upperWarmCoralSamples.length / upperHueTotal;
  const pinkFrac = upperPinkVioletSamples.length / upperHueTotal;
  const cyanFrac = upperCyanBlueSamples.length / upperHueTotal;
  const activeHueBuckets =
    (upperWarmCoralSamples.length > 48 ? 1 : 0) +
    (upperPinkVioletSamples.length > 40 ? 1 : 0) +
    (upperCyanBlueSamples.length > 40 ? 1 : 0);

  const iridescentScore = Number(
    Math.min(
      1,
      activeHueBuckets >= 2
        ? 0.55 + Math.min(warmFrac, cyanFrac + pinkFrac) * 1.4
        : 0.08
    ).toFixed(2)
  );

  const hasGreenBasalStem = lowerGreenSamples.length > 24;

  let dominantHueCategory: ImageVisionFeatures['dominantHueCategory'] = 'green';
  const maxVotes = Math.max(
    hueGreenVotes,
    hueCrimsonVotes,
    hueVioletVotes,
    hueGoldenVotes,
    hueCyanVotes
  );
  if (maxVotes < 8) dominantHueCategory = 'earthy';
  else if (iridescentScore >= 0.55 && upperWarmCoralSamples.length > 20) dominantHueCategory = 'golden';
  else if (maxVotes === hueGoldenVotes) dominantHueCategory = 'golden';
  else if (maxVotes === hueCrimsonVotes) dominantHueCategory = 'crimson';
  else if (maxVotes === hueVioletVotes) dominantHueCategory = 'violet';
  else if (maxVotes === hueCyanVotes) dominantHueCategory = 'cyan';
  else dominantHueCategory = 'green';

  // If the image has an iridescent multi-hue head (like image_290829a3.png), pick each color from its pure hue bucket
  // instead of averaging orange + cyan into washed-out beige!
  const hasSignificantWoodAndMoss =
    woodBarkSamples.length > 25 && mossGreenSamples.length > 20 && iridescentScore < 0.45;

  let colorTrunk = hasSignificantWoodAndMoss
    ? avgColor(woodBarkSamples, '#583e2a')
    : hasGreenBasalStem && iridescentScore >= 0.48
    ? avgColor(lowerGreenSamples, '#2f6e24')
    : avgColor(woodBarkSamples.length > 15 ? woodBarkSamples : trunkSamples, '#4a3525');

  let colorLeafMain: string;
  let colorLeafTip: string;
  let colorFlower: string;
  let colorAccent: string;

  if (iridescentScore >= 0.52) {
    colorLeafMain = avgColor(upperWarmCoralSamples, '#f97316');
    colorFlower =
      upperPinkVioletSamples.length >= upperCyanBlueSamples.length
        ? avgColor(upperPinkVioletSamples, '#f472b6')
        : avgColor(upperWarmCoralSamples, '#fb7185');
    colorLeafTip = avgColor(upperPinkVioletSamples, '#f472b6');
    colorAccent = avgColor(upperCyanBlueSamples, '#38bdf8');
    if (hasGreenBasalStem) {
      colorTrunk = avgColor(lowerGreenSamples, '#2e6f21');
    }
  } else if (hasSignificantWoodAndMoss && dominantHueCategory === 'green') {
    colorTrunk = avgColor(woodBarkSamples, '#583e2a');
    colorLeafMain = avgColor(mossGreenSamples, '#4a7c1d');
    colorLeafTip = '#7cb524';
    colorFlower = '#5c8f22';
    colorAccent = '#8ec435';
  } else {
    colorLeafMain = avgColor(
      mossGreenSamples.length > leafMainSamples.length * 0.4 && dominantHueCategory === 'green'
        ? mossGreenSamples
        : leafMainSamples,
      dominantHueCategory === 'golden'
        ? '#d97706'
        : dominantHueCategory === 'crimson'
        ? '#881337'
        : dominantHueCategory === 'violet'
        ? '#6d28d9'
        : '#3f7a1d'
    );
    colorLeafTip = avgColor(
      leafTipSamples,
      dominantHueCategory === 'golden'
        ? '#f59e0b'
        : dominantHueCategory === 'crimson'
        ? '#dc2626'
        : dominantHueCategory === 'violet'
        ? '#c084fc'
        : '#7cb524'
    );
    colorFlower = avgColor(accentSamples, colorLeafTip);
    colorAccent =
      darkSpotSamples.length > 15
        ? avgColor(darkSpotSamples, '#291d18')
        : colorFlower;
  }

  const bboxW = Math.max(10, maxX - minX);
  const bboxH = Math.max(10, maxY - minY);
  const aspectRatio = Number((bboxH / bboxW).toFixed(2));
  const totalSampleCells = Math.max(1, (w / step) * (h / step));
  const centerOpenness = Number(
    Math.max(0, Math.min(1, 1 - centerMidCount / Math.max(1, fgCount * 0.22))).toFixed(2)
  );
  const topDensityRatio = Number(
    (topHalfFg / Math.max(1, topHalfFg + botHalfFg)).toFixed(2)
  );
  const edgeSpikiness = Number(
    Math.min(1, edgeTransitions / Math.max(1, totalSampleCells * 0.22)).toFixed(2)
  );

  const rowsPerBand = Math.max(1, Math.floor(h / step / NUM_BANDS));
  const avgRunsInBands = (startB: number, endB: number, arr: number[]) => {
    let sum = 0;
    let count = 0;
    for (let b = startB; b <= endB; b++) {
      sum += arr[b] / rowsPerBand;
      count++;
    }
    return count > 0 ? sum / count : 0;
  };

  const upperCapIslands = Number(
    Math.max(
      avgRunsInBands(1, 5, bandVividRuns),
      avgRunsInBands(1, 4, bandFgRuns) * 0.85
    ).toFixed(2)
  );
  const midStemIslands = Number(avgRunsInBands(4, 7, bandFgRuns).toFixed(2));
  const vividClusterCount = Math.round(
    Math.max(1, avgRunsInBands(1, 6, bandVividRuns) * 2.2)
  );

  const upperSpotScore =
    (bandSpotTransitions[1] +
      bandSpotTransitions[2] +
      bandSpotTransitions[3] +
      bandSpotTransitions[4] +
      bandSpotTransitions[5]) /
    Math.max(1, rowsPerBand * 5 * 4);
  const capSpotVariance = Number(Math.min(1, upperSpotScore).toFixed(2));

  let upperWidthSum = 0;
  let lowerWidthSum = 0;
  for (let b = 1; b <= 4; b++) {
    if (bandMaxX[b] > bandMinX[b]) upperWidthSum += (bandMaxX[b] - bandMinX[b]) / w;
  }
  for (let b = 6; b <= 8; b++) {
    if (bandMaxX[b] > bandMinX[b]) lowerWidthSum += (bandMaxX[b] - bandMinX[b]) / w;
  }
  const upperWidthRatio = Number((upperWidthSum / 4).toFixed(2));
  const lowerWidthRatio = Number((lowerWidthSum / 3).toFixed(2));

  const centroids: number[] = [];
  for (let b = 3; b <= 8; b++) {
    if (bandFgCount[b] > 4) {
      centroids.push(bandCentroidXSum[b] / bandFgCount[b]);
    }
  }
  let trunkSCurve = 0.15;
  if (centroids.length >= 3) {
    const minC = Math.min(...centroids);
    const maxC = Math.max(...centroids);
    trunkSCurve = Number(Math.min(1, (maxC - minC) * 2.4).toFixed(2));
  }

  const warmOrangeRatio = Number(
    (warmOrangePixels / Math.max(1, fgCount)).toFixed(2)
  );

  const hasEnclosedCenterHole =
    !isDarkSceneBg &&
    centerOpenness > 0.36 &&
    midStemIslands >= 1.6 &&
    midStemIslands <= 3.6 &&
    lowerWidthRatio < 0.48 &&
    warmOrangeRatio < 0.18 &&
    iridescentScore < 0.45;

  const totalHueSectorPixels = Math.max(
    1,
    hueSectorCount.reduce((acc, c) => acc + c, 0)
  );
  const rankedSectors = hueSectorCount
    .map((count, sec) => ({ sec, count }))
    .filter((item) => item.count >= Math.max(6, Math.round(totalHueSectorPixels * 0.03)))
    .sort((a, b) => b.count - a.count);

  const hexToHslNorm = (hex: string): [number, number, number] => {
    const clean = hex.replace('#', '');
    const r = parseInt(clean.slice(0, 2), 16) || 0;
    const g = parseInt(clean.slice(2, 4), 16) || 0;
    const b = parseInt(clean.slice(4, 6), 16) || 0;
    const [hDeg, s, l] = rgbToHsl(r, g, b);
    return [hDeg / 360, s, l];
  };

  const extractedMultiPalette: string[] = [];
  for (const item of rankedSectors) {
    if (extractedMultiPalette.length >= 6) break;
    const cHex = rgbToHex(
      hueSectorSumR[item.sec] / item.count,
      hueSectorSumG[item.sec] / item.count,
      hueSectorSumB[item.sec] / item.count
    );
    const [hA, , lA] = hexToHslNorm(cHex);
    const distinctFromExisting = extractedMultiPalette.every((prevHex) => {
      const [hB, , lB] = hexToHslNorm(prevHex);
      const dh = Math.min(Math.abs(hA - hB), 1 - Math.abs(hA - hB));
      return dh >= 0.075 || Math.abs(lA - lB) >= 0.22;
    });
    if (distinctFromExisting) {
      extractedMultiPalette.push(cHex);
    }
  }
  const isMultiColorSpecimen = extractedMultiPalette.length >= 3;
  const luminousRatio = luminousSatPixels / Math.max(1, fgCount);
  const translucencyScore = Number(
    Math.min(
      0.92,
      Math.max(
        0,
        (isDarkSceneBg ? 0.34 : 0.06) +
          luminousRatio * 0.55 +
          (iridescentScore >= 0.45 ? 0.22 : 0)
      )
    ).toFixed(2)
  );

  const isWoodyTrunkColor = (hex: string): boolean => {
    const clean = (hex || '#4b3b2c').replace('#', '');
    const r = parseInt(clean.slice(0, 2), 16) || 0;
    const g = parseInt(clean.slice(2, 4), 16) || 0;
    const b = parseInt(clean.slice(4, 6), 16) || 0;
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const sat = maxC > 0 ? (maxC - minC) / maxC : 0;
    const lum = (r * 0.299 + g * 0.587 + b * 0.114) / 255;
    const isGreen = g > r + 14 && g > b + 10;
    return !isGreen && sat < 0.44 && lum < 0.56;
  };

  // Deterministic botanical archetype classification from 2D tomography
  let detectedArchetype: DetectedBotanicalArchetype = 'sympodial_broadleaf_tree';

  if (
    activeHueBuckets === 3 &&
    iridescentScore >= 0.65 &&
    hasGreenBasalStem &&
    topDensityRatio >= 0.58 &&
    upperWidthRatio >= 0.50
  ) {
    detectedArchetype = 'umbel_bubble_flower';
  } else if (
    hasSignificantWoodAndMoss &&
    (dominantHueCategory === 'green' || dominantHueCategory === 'earthy') &&
    mossGreenSamples.length > 40 &&
    trunkSCurve >= 0.22 &&
    upperWidthRatio < 0.58 &&
    !hasEnclosedCenterHole
  ) {
    detectedArchetype = 'mossy_deadwood_trunk';
  } else if (
    edgeSpikiness > 0.28 &&
    topDensityRatio < 0.68 &&
    midStemIslands >= 2.1 &&
    !isDarkSceneBg
  ) {
    detectedArchetype = 'spiny_claw_rosette';
  } else if (
    !hasGreenBasalStem &&
    edgeSpikiness < 0.35 &&
    ((isDarkSceneBg && upperCapIslands >= 1.8 && dominantHueCategory !== 'green') ||
      (isMultiColorSpecimen && upperCapIslands >= 1.6))
  ) {
    detectedArchetype = 'fungi_umbel_colony';
  } else if (
    dominantHueCategory === 'violet' ||
    ((dominantHueCategory === 'crimson' || dominantHueCategory === 'golden') &&
      (hasGreenBasalStem || !isWoodyTrunkColor(colorTrunk) || (midStemIslands < 2.2 && upperWidthRatio < 0.68)))
  ) {
    detectedArchetype = 'flower_bud_stalk';
  } else if (
    hasEnclosedCenterHole &&
    (dominantHueCategory === 'green' || dominantHueCategory === 'earthy')
  ) {
    detectedArchetype = 'spiral_volute_vine';
  } else if (
    isWoodyTrunkColor(colorTrunk) &&
    !hasGreenBasalStem &&
    trunkSCurve > 0.26 &&
    upperWidthRatio > 0.52 &&
    lowerWidthRatio < 0.28
  ) {
    detectedArchetype = 'gnarled_bonsai_cloud';
  } else if (edgeSpikiness > 0.28 && topDensityRatio > 0.56 && upperWidthRatio > 0.55) {
    detectedArchetype = 'weeping_tree';
  } else {
    detectedArchetype = 'sympodial_broadleaf_tree';
  }

  const rawBandWidths = [8, 7, 5, 4, 3, 1].map((bIdx) =>
    bandMaxX[bIdx] > bandMinX[bIdx] ? (bandMaxX[bIdx] - bandMinX[bIdx]) / w : 0.2
  );
  const maxBandW = Math.max(0.15, ...rawBandWidths);
  const silhouetteRadii = rawBandWidths.map((bw) =>
    Number(Math.max(0.14, Math.min(1.08, (bw / maxBandW) * 0.96)).toFixed(2))
  );
  const apexBandW =
    bandMaxX[0] > bandMinX[0]
      ? (bandMaxX[0] - bandMinX[0]) / w
      : bandMaxX[1] > bandMinX[1]
      ? (bandMaxX[1] - bandMinX[1]) / w
      : 0.2;
  const midBandW =
    ((bandMaxX[4] > bandMinX[4] ? (bandMaxX[4] - bandMinX[4]) / w : 0.2) +
      (bandMaxX[5] > bandMinX[5] ? (bandMaxX[5] - bandMinX[5]) / w : 0.2)) *
    0.5;
  const apexWidthRatio = Number(
    Math.min(1.5, apexBandW / Math.max(0.08, upperWidthRatio)).toFixed(2)
  );
  const midBulgeRatio = Number(
    Math.min(2.2, midBandW / Math.max(0.08, lowerWidthRatio)).toFixed(2)
  );
  const colorUpper = avgColor(upperZoneAllSamples, colorLeafTip);
  const colorLower = avgColor(lowerZoneAllSamples, colorTrunk);

  return {
    colorTrunk,
    colorLeafMain,
    colorLeafTip,
    colorFlower,
    colorAccent,
    aspectRatio,
    centerOpenness,
    topDensityRatio,
    edgeSpikiness,
    dominantHueCategory,
    isDarkSceneBg,
    upperCapIslands,
    midStemIslands,
    vividClusterCount,
    capSpotVariance,
    trunkSCurve,
    upperWidthRatio,
    lowerWidthRatio,
    apexWidthRatio,
    midBulgeRatio,
    warmOrangeRatio,
    hasEnclosedCenterHole,
    iridescentScore,
    hasGreenBasalStem,
    silhouetteRadii,
    colorUpper,
    colorLower,
    detectedArchetype,
    extractedMultiPalette,
    isMultiColorSpecimen,
    translucencyScore,
  };
}


/**
 * Direct Image-to-3D Reconstruction Extractor (v2 — Border Flood-Fill + Multi-Interval Raycasting):
 * 1) Runs a 4-connected adaptive Flood-Fill BFS from all 4 image edges to remove sky gradients,
 *    studio shadows, and backgrounds WITHOUT punching holes inside the plant subject.
 * 2) Scans 16 vertical slices to extract MULTIPLE separated horizontal matter intervals per height
 *    (detecting cactus arms, bifurcated trunks, open branches, and gaps!).
 * 3) Samples a tight 16x16 foreground pixel color map to wrap exact photo colors onto 3D geometry.
 */
function extractPhotoSculptBlueprint(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  vf: ImageVisionFeatures
): PhotoSculptBlueprint {
  const imgData = ctx.getImageData(0, 0, w, h).data;

  // 1. Full HD native resolution up to 1024x1024 (1:1 pixel accuracy) for Border Flood-Fill & fine-stem/spine detection
  const GW = Math.min(1024, Math.max(48, w));
  const GH = Math.min(1024, Math.max(48, h));
  const gridR = new Float32Array(GW * GH);
  const gridG = new Float32Array(GW * GH);
  const gridB = new Float32Array(GW * GH);
  const gridA = new Uint8Array(GW * GH);

  for (let gy = 0; gy < GH; gy++) {
    const sy = Math.min(h - 1, Math.floor((gy / GH) * h));
    for (let gx = 0; gx < GW; gx++) {
      const sx = Math.min(w - 1, Math.floor((gx / GW) * w));
      const pIdx = (sy * w + sx) * 4;
      const gIdx = gy * GW + gx;
      gridR[gIdx] = imgData[pIdx];
      gridG[gIdx] = imgData[pIdx + 1];
      gridB[gIdx] = imgData[pIdx + 2];
      gridA[gIdx] = imgData[pIdx + 3];
    }
  }

  // Sample the 4 corners first (cleanest background anchors; avoid top/bottom midpoints where tall plants touch the frame!)
  const cornerCoords: [number, number][] = [
    [1, 1],
    [GW - 2, 1],
    [1, GH - 2],
    [GW - 2, GH - 2],
    [1, Math.floor(GH * 0.5)],
    [GW - 2, Math.floor(GH * 0.5)],
  ];
  const borderSeedsR: number[] = [];
  const borderSeedsG: number[] = [];
  const borderSeedsB: number[] = [];
  let borderEdgeLumSum = 0;
  for (const [sx, sy] of cornerCoords) {
    const cx = Math.max(0, Math.min(GW - 1, sx));
    const cy = Math.max(0, Math.min(GH - 1, sy));
    const idx = cy * GW + cx;
    if (gridA[idx] > 160) {
      const r = gridR[idx];
      const g = gridG[idx];
      const b = gridB[idx];
      borderSeedsR.push(r);
      borderSeedsG.push(g);
      borderSeedsB.push(b);
      borderEdgeLumSum += (r * 0.299 + g * 0.587 + b * 0.114) / 255;
    }
  }
  const borderEdgeAvgLum = borderSeedsR.length > 0 ? borderEdgeLumSum / borderSeedsR.length : 0.85;
  const isDarkEdgeBg = borderEdgeAvgLum < 0.22;
  const seedMaxRgb = isDarkEdgeBg ? 22 : 46;
  const bfsMaxRgb = isDarkEdgeBg ? 22 : 54;
  const bfsGradRgb = isDarkEdgeBg ? 28 : 92;
  const bfsNeighborLim = isDarkEdgeBg ? 10 : 13;
  const bfsNeighborJump = isDarkEdgeBg ? 14 : 20;

  // Returns both Euclidean RGB distance AND illumination-invariant chroma distance to the nearest border seed!
  // This lets smooth lighting gradients (bright->dark beige wall) pass while blocking hue shifts (green bokeh -> lavender petals)!
  const distToNearestBorderSeed = (r: number, g: number, b: number): { rgb: number; chroma: number } => {
    if (borderSeedsR.length === 0) return { rgb: 999, chroma: 999 };
    const lum = (r + g + b) / 3;
    const cr = r - lum;
    const cg = g - lum;
    const cb = b - lum;
    let bestRgb = 999;
    let bestChroma = 999;
    for (let k = 0; k < borderSeedsR.length; k++) {
      const sr = borderSeedsR[k];
      const sg = borderSeedsG[k];
      const sb = borderSeedsB[k];
      const dRgb = Math.hypot(r - sr, g - sg, b - sb);
      const sLum = (sr + sg + sb) / 3;
      const dChr = Math.hypot(cr - (sr - sLum), cg - (sg - sLum), cb - (sb - sLum));
      if (dRgb < bestRgb) {
        bestRgb = dRgb;
        bestChroma = dChr;
      }
    }
    return { rgb: bestRgb, chroma: bestChroma };
  };

  const pixelSat = (r: number, g: number, b: number): number => {
    const mx = Math.max(r, g, b);
    if (mx <= 1) return 0;
    const mn = Math.min(r, g, b);
    return (mx - mn) / mx;
  };

  const isBg = new Uint8Array(GW * GH);
  const queue = new Int32Array(GW * GH);
  let qHead = 0;
  let qTail = 0;

  // Seed perimeter pixels that belong to the background (skipping foreground petals/stems touching top/bottom frame)
  const seedBorderCell = (gx: number, gy: number) => {
    const idx = gy * GW + gx;
    if (isBg[idx]) return;
    if (gridA[idx] < 80) {
      isBg[idx] = 1;
      queue[qTail++] = idx;
      return;
    }
    const r = gridR[idx];
    const g = gridG[idx];
    const b = gridB[idx];
    const d = distToNearestBorderSeed(r, g, b);
    if (d.rgb <= seedMaxRgb && d.chroma <= 24) {
      isBg[idx] = 1;
      queue[qTail++] = idx;
    }
  };

  // Always seed the 4 corners first
  seedBorderCell(0, 0);
  seedBorderCell(GW - 1, 0);
  seedBorderCell(0, GH - 1);
  seedBorderCell(GW - 1, GH - 1);
  for (let x = 0; x < GW; x++) {
    seedBorderCell(x, 0);
    seedBorderCell(x, GH - 1);
  }
  for (let y = 1; y < GH - 1; y++) {
    seedBorderCell(0, y);
    seedBorderCell(GW - 1, y);
  }

  // Pass 1: Illumination-Gradient & Chroma-Locked BFS Flood-Fill
  // Absorbs smooth wall/sky brightness gradients (low chroma shift), stops cold on hue changes (e.g. lavender petals on green bokeh)!
  const dxArr = [-1, 1, 0, 0];
  const dyArr = [0, 0, -1, 1];

  while (qHead < qTail) {
    const cur = queue[qHead++];
    const cx = cur % GW;
    const cy = (cur - cx) / GW;
    const cr = gridR[cur];
    const cg = gridG[cur];
    const cb = gridB[cur];

    for (let d = 0; d < 4; d++) {
      const nx = cx + dxArr[d];
      const ny = cy + dyArr[d];
      if (nx < 0 || nx >= GW || ny < 0 || ny >= GH) continue;
      const nIdx = ny * GW + nx;
      if (isBg[nIdx]) continue;

      if (gridA[nIdx] < 80) {
        isBg[nIdx] = 1;
        queue[qTail++] = nIdx;
        continue;
      }

      const nr = gridR[nIdx];
      const ng = gridG[nIdx];
      const nb = gridB[nIdx];
      const dNeighbor = Math.hypot(nr - cr, ng - cg, nb - cb);
      const dist = distToNearestBorderSeed(nr, ng, nb);
      const sat = pixelSat(nr, ng, nb);

      if (
        (dNeighbor <= bfsNeighborLim && sat < 0.44 && dist.rgb <= bfsGradRgb && dist.chroma <= 26) ||
        (dNeighbor <= bfsNeighborJump && dist.rgb <= bfsMaxRgb && dist.chroma <= 22) ||
        (dist.rgb <= Math.min(24, seedMaxRgb) && dist.chroma <= 16)
      ) {
        isBg[nIdx] = 1;
        queue[qTail++] = nIdx;
      }
    }
  }

  // Pass 2: Clean enclosed background pockets trapped inside bonsai loops & between branches (strict chroma lock!)
  for (let y = 1; y < GH - 1; y++) {
    for (let x = 1; x < GW - 1; x++) {
      const idx = y * GW + x;
      if (isBg[idx]) continue;
      const r = gridR[idx];
      const g = gridG[idx];
      const b = gridB[idx];
      const sat = pixelSat(r, g, b);
      if (sat >= 0.40) continue;
      const dist = distToNearestBorderSeed(r, g, b);
      if (dist.rgb > 36 || dist.chroma > 18) continue;
      // Check local smoothness (4-neighbor max delta): walls/sky are smooth, bark/leaves have texture
      const idxL = idx - 1;
      const idxR = idx + 1;
      const idxU = idx - GW;
      const idxD = idx + GW;
      const gMax = Math.max(
        Math.hypot(r - gridR[idxL], g - gridG[idxL], b - gridB[idxL]),
        Math.hypot(r - gridR[idxR], g - gridG[idxR], b - gridB[idxR]),
        Math.hypot(r - gridR[idxU], g - gridG[idxU], b - gridB[idxU]),
        Math.hypot(r - gridR[idxD], g - gridG[idxD], b - gridB[idxD])
      );
      if (gMax <= 12) {
        isBg[idx] = 1;
      }
    }
  }

  // Find tight bounding box of the foreground subject in grid coordinates
  let minGX = GW;
  let maxGX = 0;
  let minGY = GH;
  let maxGY = 0;
  let fgCount = 0;
  for (let y = 0; y < GH; y++) {
    for (let x = 0; x < GW; x++) {
      if (!isBg[y * GW + x]) {
        if (x < minGX) minGX = x;
        if (x > maxGX) maxGX = x;
        if (y < minGY) minGY = y;
        if (y > maxGY) maxGY = y;
        fgCount++;
      }
    }
  }

  // Fallback if flood-fill ate too much (e.g., very low-contrast monochrome photo)
  if (fgCount < GW * GH * 0.03 || maxGX - minGX < GW * 0.08 || maxGY - minGY < GH * 0.08) {
    minGX = Math.floor(GW * 0.1);
    maxGX = Math.floor(GW * 0.9);
    minGY = Math.floor(GH * 0.06);
    maxGY = Math.floor(GH * 0.94);
    for (let y = minGY; y <= maxGY; y++) {
      for (let x = minGX; x <= maxGX; x++) {
        isBg[y * GW + x] = 0;
      }
    }
  }

  const cropGW = Math.max(4, maxGX - minGX);
  const cropGH = Math.max(4, maxGY - minGY);
  const aspectRatio = Number(
    Math.max(0.45, Math.min(2.6, (cropGH / GH * h) / Math.max(1, (cropGW / GW) * w))).toFixed(2)
  );

  // 2. High-Resolution Multi-Interval Raycasting across 32 vertical slices (bottom y=0 .. top y=1)
  const SLICE_COUNT = 32;
  const slices: PhotoSculptSlice[] = [];
  let maxBranchColumns = 1;
  let multiIntervalSlices = 0;
  const bandHalfH = Math.max(1, Math.min(4, Math.round(cropGH / (SLICE_COUNT * 2.5))));

  for (let s = 0; s < SLICE_COUNT; s++) {
    const yNorm = s / (SLICE_COUNT - 1);
    const gyCenter = Math.max(0, Math.min(GH - 1, Math.round(maxGY - yNorm * cropGH)));
    const gyStart = Math.max(minGY, gyCenter - bandHalfH);
    const gyEnd = Math.min(maxGY, gyCenter + bandHalfH);

    // Build a 1D foreground occupancy array across cropGW for this slice band
    const occ = new Uint8Array(cropGW + 1);
    for (let xx = 0; xx <= cropGW; xx++) {
      const gx = minGX + xx;
      let hits = 0;
      for (let yy = gyStart; yy <= gyEnd; yy++) {
        if (!isBg[yy * GW + gx]) hits++;
      }
      if (hits > 0) occ[xx] = 1;
    }

    // Bridge tiny 1px noise gaps
    for (let xx = 1; xx < cropGW; xx++) {
      if (!occ[xx] && occ[xx - 1] && occ[xx + 1]) occ[xx] = 1;
    }

    // Extract distinct horizontal matter intervals [start..end]
    const minRunPx = Math.max(2, Math.round(cropGW * 0.035));
    const intervals: PhotoSculptInterval[] = [];
    let runStart = -1;
    const flushInterval = (rs: number, re: number) => {
      if (re - rs + 1 < minRunPx) return;
      let ir = 0;
      let ig = 0;
      let ib = 0;
      let icnt = 0;
      for (let xx = rs; xx <= re; xx++) {
        const gIdx = gyCenter * GW + (minGX + xx);
        if (!isBg[gIdx]) {
          ir += gridR[gIdx];
          ig += gridG[gIdx];
          ib += gridB[gIdx];
          icnt++;
        }
      }
      const startN = Number((rs / cropGW - 0.5).toFixed(3));
      const endN = Number((re / cropGW - 0.5).toFixed(3));
      const cxN = Number(((startN + endN) * 0.5).toFixed(3));
      const hwN = Number(Math.max(0.025, (endN - startN) * 0.5).toFixed(3));
      const col =
        icnt > 0 ? rgbToHex(ir / icnt, ig / icnt, ib / icnt) : vf.colorLeafMain;
      intervals.push({ start: startN, end: endN, cx: cxN, hw: hwN, color: col });
    };

    for (let xx = 0; xx <= cropGW; xx++) {
      if (occ[xx]) {
        if (runStart === -1) runStart = xx;
      } else if (runStart !== -1) {
        flushInterval(runStart, xx - 1);
        runStart = -1;
      }
    }
    if (runStart !== -1) flushInterval(runStart, cropGW);

    if (intervals.length >= 2) {
      multiIntervalSlices++;
      if (intervals.length > maxBranchColumns) maxBranchColumns = Math.min(5, intervals.length);
    }

    const fallbackCol = yNorm < 0.3 ? vf.colorTrunk : yNorm > 0.72 ? vf.colorLeafTip : vf.colorLeafMain;
    const outerStart = intervals.length > 0 ? intervals[0].start : -0.18;
    const outerEnd = intervals.length > 0 ? intervals[intervals.length - 1].end : 0.18;
    const cx = Number(((outerStart + outerEnd) * 0.5).toFixed(3));
    const hw = Number(Math.max(0.035, Math.min(0.52, (outerEnd - outerStart) * 0.5)).toFixed(3));
    const primaryInterval =
      intervals.length > 0
        ? intervals.reduce((best, cur) => (cur.hw > best.hw ? cur : best), intervals[0])
        : null;
    const color = primaryInterval ? primaryInterval.color : fallbackCol;
    const edgeColor = intervals.length > 0 ? intervals[intervals.length - 1].color : color;

    slices.push({
      y: Number(yNorm.toFixed(3)),
      cx,
      hw,
      color,
      edgeColor,
      intervals: intervals.length > 0 ? intervals : [{ start: cx - hw, end: cx + hw, cx, hw, color }],
    });
  }

  // Detect stem-to-crown transition (proportional to SLICE_COUNT)
  let stemTopFrac = 0.26;
  const baseW = (slices[0].hw + slices[1].hw + slices[2].hw) / 3;
  const upperStart = Math.floor(SLICE_COUNT * 0.3);
  const upperEnd = Math.floor(SLICE_COUNT * 0.88);
  const upperMaxW = Math.max(...slices.slice(upperStart, upperEnd).map((sl) => sl.hw));
  if (baseW > upperMaxW * 0.62) {
    stemTopFrac = 0.14;
  } else {
    let bestJump = 0;
    let bestY = 0.34;
    const searchStart = Math.max(2, Math.floor(SLICE_COUNT * 0.12));
    const searchEnd = Math.min(SLICE_COUNT - 3, Math.floor(SLICE_COUNT * 0.65));
    for (let i = searchStart; i <= searchEnd; i++) {
      const jump = slices[i + 2].hw - slices[i - 2].hw;
      if (jump > bestJump) {
        bestJump = jump;
        bestY = slices[i].y;
      }
    }
    stemTopFrac = Number(Math.max(0.18, Math.min(0.62, bestY)).toFixed(2));
  }

  // 3. Sample a clean HD 32x32 foreground color map (only reading non-background flood-fill pixels!)
  const colorGridW = 32;
  const colorGridH = 32;
  const sampleWin = Math.max(2, Math.min(6, Math.round(Math.min(cropGW, cropGH) / (colorGridW * 1.8))));
  const colorGridHex: string[] = [];
  for (let gy = 0; gy < colorGridH; gy++) {
    const yNorm = (gy + 0.5) / colorGridH;
    const targetGY = Math.max(minGY, Math.min(maxGY, Math.round(maxGY - yNorm * cropGH)));
    const sliceRef = slices[Math.min(SLICE_COUNT - 1, Math.floor(yNorm * SLICE_COUNT))];
    for (let gx = 0; gx < colorGridW; gx++) {
      const xNorm = (gx + 0.5) / colorGridW;
      const targetGX = Math.max(minGX, Math.min(maxGX, Math.round(minGX + xNorm * cropGW)));
      let sr = 0;
      let sg = 0;
      let sb = 0;
      let cnt = 0;
      for (let dy = -sampleWin; dy <= sampleWin; dy++) {
        for (let dx = -sampleWin; dx <= sampleWin; dx++) {
          const sx = Math.max(minGX, Math.min(maxGX, targetGX + dx));
          const sy = Math.max(minGY, Math.min(maxGY, targetGY + dy));
          const idx = sy * GW + sx;
          if (!isBg[idx]) {
            sr += gridR[idx];
            sg += gridG[idx];
            sb += gridB[idx];
            cnt++;
          }
        }
      }
      colorGridHex.push(cnt > 0 ? rgbToHex(sr / cnt, sg / cnt, sb / cnt) : sliceRef.color);
    }
  }

  const isRadialLobes = vf.edgeSpikiness >= 0.24 || vf.upperCapIslands >= 1.55;
  const lobeCount = Math.max(
    5,
    Math.min(14, Math.round(6 + vf.edgeSpikiness * 12 + (vf.vividClusterCount >= 3 ? 2 : 0)))
  );

  const blueprint: PhotoSculptBlueprint = {
    aspectRatio,
    stemTopFrac,
    isRadialLobes,
    edgeSpikiness: vf.edgeSpikiness,
    lobeCount,
    maxBranchColumns,
    hasMultiBranchGaps: multiIntervalSlices >= Math.max(3, Math.round(SLICE_COUNT * 0.16)) && maxBranchColumns >= 2,
    photoEnvelopeStrength: 0.72,
    slices,
    colorGridW,
    colorGridH,
    colorGridHex,
  };

  // Optional visual diagnostic previews (Flood-Fill mask + 32 multi-interval slices + 32x32 color map)
  let debugMaskDataUrl: string | undefined;
  let debugColorGridDataUrl: string | undefined;
  const foregroundCoveragePct = Math.round((fgCount / Math.max(1, GW * GH)) * 100);
  if (typeof document !== 'undefined') {
    try {
      const mCanvas = document.createElement('canvas');
      const mW = 192;
      const mH = Math.max(96, Math.min(240, Math.round((GH / Math.max(1, GW)) * mW)));
      mCanvas.width = mW;
      mCanvas.height = mH;
      const mCtx = mCanvas.getContext('2d');
      if (mCtx) {
        const imgOut = mCtx.createImageData(mW, mH);
        for (let py = 0; py < mH; py++) {
          const gy = Math.min(GH - 1, Math.floor((py / mH) * GH));
          for (let px = 0; px < mW; px++) {
            const gx = Math.min(GW - 1, Math.floor((px / mW) * GW));
            const gIdx = gy * GW + gx;
            const oIdx = (py * mW + px) * 4;
            if (isBg[gIdx]) {
              // Dark slate-blue checkerboard tint for removed background
              const chk = ((px >> 3) + (py >> 3)) % 2 === 0 ? 18 : 28;
              imgOut.data[oIdx] = chk;
              imgOut.data[oIdx + 1] = chk + 8;
              imgOut.data[oIdx + 2] = chk + 24;
              imgOut.data[oIdx + 3] = 255;
            } else {
              imgOut.data[oIdx] = Math.round(gridR[gIdx]);
              imgOut.data[oIdx + 1] = Math.round(gridG[gIdx]);
              imgOut.data[oIdx + 2] = Math.round(gridB[gIdx]);
              imgOut.data[oIdx + 3] = 255;
            }
          }
        }
        mCtx.putImageData(imgOut, 0, 0);

        // Draw crop bounding box
        const bx = (minGX / GW) * mW;
        const by = (minGY / GH) * mH;
        const bw = (cropGW / GW) * mW;
        const bh = (cropGH / GH) * mH;
        mCtx.strokeStyle = 'rgba(148, 163, 184, 0.7)';
        mCtx.lineWidth = 1;
        mCtx.strokeRect(bx, by, bw, bh);

        // Draw 32 multi-interval raycast slices in bright emerald/cyan
        mCtx.lineWidth = 1.5;
        for (const sl of slices) {
          const sy = by + (1 - sl.y) * bh;
          const ivs = sl.intervals || [];
          mCtx.strokeStyle = ivs.length >= 2 ? '#22d3ee' : '#34d399';
          for (const iv of ivs) {
            const x1 = bx + (iv.start + 0.5) * bw;
            const x2 = bx + (iv.end + 0.5) * bw;
            mCtx.beginPath();
            mCtx.moveTo(x1, sy);
            mCtx.lineTo(x2, sy);
            mCtx.stroke();
          }
        }

        // Draw stemTopFrac transition line in amber
        const stemLineY = by + (1 - stemTopFrac) * bh;
        mCtx.strokeStyle = '#fbbf24';
        mCtx.lineWidth = 1.5;
        mCtx.beginPath();
        mCtx.moveTo(bx, stemLineY);
        mCtx.lineTo(bx + bw, stemLineY);
        mCtx.stroke();

        debugMaskDataUrl = mCanvas.toDataURL('image/png');
      }

      const cCanvas = document.createElement('canvas');
      cCanvas.width = colorGridW * 4;
      cCanvas.height = colorGridH * 4;
      const cCtx = cCanvas.getContext('2d');
      if (cCtx) {
        for (let gy = 0; gy < colorGridH; gy++) {
          for (let gx = 0; gx < colorGridW; gx++) {
            cCtx.fillStyle = colorGridHex[gy * colorGridW + gx] || '#22c55e';
            // Flip Y so top of plant is at top of preview
            cCtx.fillRect(gx * 4, (colorGridH - 1 - gy) * 4, 4, 4);
          }
        }
        debugColorGridDataUrl = cCanvas.toDataURL('image/png');
      }
    } catch {
      // ignore canvas debug preview errors
    }
  }

  // 4. Recalibrate true foreground-only 5-color palette, multi-color palette & archetype using the clean Flood-Fill mask!
  let trR = 0, trG = 0, trB = 0, trCnt = 0;
  let darkTrR = 0, darkTrG = 0, darkTrB = 0, darkTrCnt = 0;
  let lowGreenR = 0, lowGreenG = 0, lowGreenB = 0, lowGreenCnt = 0;
  const upperLavenderRose: { r: number; g: number; b: number; sat: number; lum: number }[] = [];
  const upperNonGreenFloral: { r: number; g: number; b: number; sat: number; lum: number }[] = [];
  const upperDarkVelvetPetal: { r: number; g: number; b: number; sat: number; lum: number }[] = [];
  const upperWarmSpotHighlight: { r: number; g: number; b: number; sat: number; lum: number }[] = [];
  const upperVivid: { r: number; g: number; b: number; sat: number; lum: number }[] = [];
  const upperAll: { r: number; g: number; b: number; sat: number; lum: number }[] = [];
  const fgHueSumR = new Array<number>(12).fill(0);
  const fgHueSumG = new Array<number>(12).fill(0);
  const fgHueSumB = new Array<number>(12).fill(0);
  const fgHueCnt = new Array<number>(12).fill(0);
  let fgLuminousVivid = 0;

  const palStep = Math.max(1, Math.floor(Math.min(cropGW, cropGH) / 96));
  for (let gy = minGY; gy <= maxGY; gy += palStep) {
    const yNorm = (maxGY - gy) / Math.max(1, cropGH);
    for (let gx = minGX; gx <= maxGX; gx += palStep) {
      const idx = gy * GW + gx;
      if (isBg[idx]) continue;
      const r = gridR[idx];
      const g = gridG[idx];
      const b = gridB[idx];
      const [hue, sat, lum] = rgbToHsl(r, g, b);
      const isChlorophyllGreen = hue >= 68 && hue <= 165 && g > r + 8 && g > b + 6;

      if (yNorm < 0.55 && isChlorophyllGreen && sat > 0.2 && lum > 0.12 && lum < 0.72) {
        lowGreenR += r;
        lowGreenG += g;
        lowGreenB += b;
        lowGreenCnt++;
      }

      if (yNorm >= 0.18 && sat > 0.24 && lum > 0.14 && lum < 0.94) {
        const sec = Math.min(11, Math.floor((((hue % 360) + 360) % 360) / 30));
        fgHueSumR[sec] += r;
        fgHueSumG[sec] += g;
        fgHueSumB[sec] += b;
        fgHueCnt[sec]++;
        if (sat > 0.36 && lum > 0.38) fgLuminousVivid++;
      }

      if (yNorm < 0.36) {
        trR += r; trG += g; trB += b; trCnt++;
        if (lum < 0.42 && sat < 0.52) {
          darkTrR += r; darkTrG += g; darkTrB += b; darkTrCnt++;
        }
      } else {
        upperAll.push({ r, g, b, sat, lum });
        // Distinguish lavender/lilac/rose petals (blue >= green - 3, red > green + 4) from brown bark (where green >> blue)!
        const isLavenderOrRose = b >= g - 3 && r >= g + 4 && lum > 0.26 && lum < 0.92;
        if (isLavenderOrRose) {
          upperLavenderRose.push({ r, g, b, sat: Math.max(sat, 0.52), lum });
        }
        // Detect dark velvet / gothic black-purple petals (like black Phalaenopsis orchids) in the upper half
        if (yNorm >= 0.45 && !isChlorophyllGreen && lum >= 0.04 && lum <= 0.26) {
          upperDarkVelvetPetal.push({ r, g, b, sat, lum });
        }
        // Detect warm golden/yellow/crimson/pink ocelli spots in the upper half
        if (
          yNorm >= 0.42 &&
          !isChlorophyllGreen &&
          sat >= 0.32 &&
          lum >= 0.34 &&
          (hue <= 64 || hue >= 270)
        ) {
          upperWarmSpotHighlight.push({ r, g, b, sat, lum });
        }
        if (yNorm >= 0.42 && !isChlorophyllGreen && (sat >= 0.26 || isLavenderOrRose || lum >= 0.78)) {
          upperNonGreenFloral.push({ r, g, b, sat: Math.max(sat, 0.4), lum });
        }
        if ((sat > 0.34 || isLavenderOrRose) && lum > 0.12 && lum < 0.92) {
          upperVivid.push({
            r,
            g,
            b,
            sat: isLavenderOrRose ? Math.max(sat, 0.52) : sat,
            lum,
          });
        }
      }
    }
  }

  const cleanPalette: Partial<ImageVisionFeatures> = {};
  if (darkTrCnt >= 8) {
    cleanPalette.colorTrunk = rgbToHex(darkTrR / darkTrCnt, darkTrG / darkTrCnt, darkTrB / darkTrCnt);
  } else if (trCnt >= 8) {
    cleanPalette.colorTrunk = rgbToHex(trR / trCnt, trG / trCnt, trB / trCnt);
  }

  const cleanTotalHuePx = Math.max(
    1,
    fgHueCnt.reduce((acc, c) => acc + c, 0)
  );
  const cleanRankedSectors = fgHueCnt
    .map((count, sec) => ({ sec, count }))
    .filter((item) => item.count >= Math.max(5, Math.round(cleanTotalHuePx * 0.025)))
    .sort((a, b) => b.count - a.count);

  const hexToHslNormClean = (hex: string): [number, number, number] => {
    const cl = hex.replace('#', '');
    const cr = parseInt(cl.slice(0, 2), 16) || 0;
    const cg = parseInt(cl.slice(2, 4), 16) || 0;
    const cb = parseInt(cl.slice(4, 6), 16) || 0;
    const [hDeg, s, l] = rgbToHsl(cr, cg, cb);
    return [hDeg / 360, s, l];
  };

  const cleanMultiPalette: string[] = [];
  for (const item of cleanRankedSectors) {
    if (cleanMultiPalette.length >= 6) break;
    const cHex = rgbToHex(
      fgHueSumR[item.sec] / item.count,
      fgHueSumG[item.sec] / item.count,
      fgHueSumB[item.sec] / item.count
    );
    const [hA, , lA] = hexToHslNormClean(cHex);
    const distinctFromExisting = cleanMultiPalette.every((prevHex) => {
      const [hB, , lB] = hexToHslNormClean(prevHex);
      const dh = Math.min(Math.abs(hA - hB), 1 - Math.abs(hA - hB));
      return dh >= 0.08 || Math.abs(lA - lB) >= 0.22;
    });
    if (distinctFromExisting) {
      cleanMultiPalette.push(cHex);
    }
  }

  let cleanIsMultiColor = cleanMultiPalette.length >= 3;
  if (!cleanIsMultiColor && cleanMultiPalette.length === 2 && cleanRankedSectors.length >= 2) {
    const [h0] = hexToHslNormClean(cleanMultiPalette[0]);
    const [h1] = hexToHslNormClean(cleanMultiPalette[1]);
    const sep = Math.min(Math.abs(h0 - h1), 1 - Math.abs(h0 - h1));
    if (sep >= 0.2 && cleanRankedSectors[1].count / cleanTotalHuePx >= 0.12) {
      cleanIsMultiColor = true;
    }
  }

  if (isDarkEdgeBg) {
    cleanPalette.isDarkSceneBg = true;
  }

  const isVioletOrPinkHex = (hex: string): boolean => {
    const cl = (hex || '').replace('#', '');
    if (cl.length < 6) return false;
    const r = parseInt(cl.slice(0, 2), 16) || 0;
    const g = parseInt(cl.slice(2, 4), 16) || 0;
    const b = parseInt(cl.slice(4, 6), 16) || 0;
    const [hDeg, sat] = rgbToHsl(r, g, b);
    return sat >= 0.14 && ((hDeg >= 245 && hDeg <= 355) || (r > g + 16 && b >= g - 6));
  };

  const lowerAvgHw =
    slices.slice(1, Math.max(4, Math.floor(SLICE_COUNT * 0.3))).reduce((s, sl) => s + sl.hw, 0) /
    Math.max(1, Math.floor(SLICE_COUNT * 0.3) - 1);
  const upperAvgHw =
    slices.slice(Math.floor(SLICE_COUNT * 0.55), SLICE_COUNT - 1).reduce((s, sl) => s + sl.hw, 0) /
    Math.max(1, SLICE_COUNT - 1 - Math.floor(SLICE_COUNT * 0.55));
  const lowerFullW = Math.min(1, lowerAvgHw * 2);
  const upperFullW = Math.min(1, upperAvgHw * 2);
  const isSingleCenteredStalk =
    maxBranchColumns <= 1 &&
    !blueprint.hasMultiBranchGaps &&
    stemTopFrac >= 0.24 &&
    lowerFullW < 0.42;
  const looksLikeTranslucentFungiColony =
    (vf.translucencyScore ?? 0) >= 0.48 &&
    vf.edgeSpikiness < 0.26 &&
    lowerFullW <= 0.38 &&
    vf.upperCapIslands >= 2.1;
  const isWoodyMultiBranchTree =
    !looksLikeTranslucentFungiColony &&
    ((maxBranchColumns >= 3 && blueprint.hasMultiBranchGaps) ||
      (lowerFullW >= 0.72 && upperFullW >= 0.75 && !isSingleCenteredStalk));

  // Detect dark velvet / black spotted flower (e.g. black Phalaenopsis orchid with golden spots and green basal leaves)
  const isDarkVelvetSpottedFlower =
    !isWoodyMultiBranchTree &&
    lowGreenCnt >= 12 &&
    upperDarkVelvetPetal.length >= 18 &&
    (upperWarmSpotHighlight.length >= 4 || upperNonGreenFloral.length >= 10);

  const hasDistinctUpperFlowerOverGreenBase =
    !isWoodyMultiBranchTree &&
    lowGreenCnt >= 14 &&
    upperNonGreenFloral.length >= 16 &&
    upperNonGreenFloral.length >= upperVivid.length * 0.25;

  const useLavenderOnlyPool =
    !cleanIsMultiColor &&
    upperLavenderRose.length >= 14 &&
    upperLavenderRose.length >= upperVivid.length * 0.42;

  const foliagePool = useLavenderOnlyPool
    ? upperLavenderRose
    : hasDistinctUpperFlowerOverGreenBase
    ? upperNonGreenFloral
    : upperVivid.length >= 16
    ? upperVivid
    : upperAll;
  if (useLavenderOnlyPool) {
    cleanPalette.dominantHueCategory = 'violet';
  }
  if (isDarkVelvetSpottedFlower) {
    cleanPalette.hasGreenBasalStem = true;
    cleanPalette.dominantHueCategory = 'violet';
    cleanPalette.capSpotVariance = Math.max(vf.capSpotVariance, 0.34);
    cleanPalette.colorTrunk = rgbToHex(
      lowGreenR / lowGreenCnt,
      lowGreenG / lowGreenCnt,
      lowGreenB / lowGreenCnt
    );
    const avgDark = (arr: typeof upperDarkVelvetPetal) => {
      const rr = arr.reduce((s, p) => s + p.r, 0) / arr.length;
      const gg = arr.reduce((s, p) => s + p.g, 0) / arr.length;
      const bb = arr.reduce((s, p) => s + p.b, 0) / arr.length;
      // Enrich dark velvet petal tone slightly toward deep royal purple-obsidian so 3D lighting & spots pop
      return rgbToHex(Math.max(28, rr * 1.15 + 12), Math.max(14, gg * 0.9), Math.max(42, bb * 1.25 + 18));
    };
    const spotPool =
      upperWarmSpotHighlight.length >= 4 ? upperWarmSpotHighlight : upperNonGreenFloral;
    const spotHex =
      spotPool.length > 0
        ? rgbToHex(
            spotPool.reduce((s, p) => s + p.r, 0) / spotPool.length,
            spotPool.reduce((s, p) => s + p.g, 0) / spotPool.length,
            spotPool.reduce((s, p) => s + p.b, 0) / spotPool.length
          )
        : '#eab308';
    cleanPalette.colorLeafMain = avgDark(upperDarkVelvetPetal);
    cleanPalette.colorLeafTip = '#581c87';
    cleanPalette.colorFlower = spotHex;
    cleanPalette.colorAccent = '#facc15';
    cleanPalette.isMultiColorSpecimen = false;
  } else if (hasDistinctUpperFlowerOverGreenBase) {
    cleanPalette.hasGreenBasalStem = true;
    cleanPalette.colorTrunk = rgbToHex(
      lowGreenR / lowGreenCnt,
      lowGreenG / lowGreenCnt,
      lowGreenB / lowGreenCnt
    );
    const byLum = [...upperNonGreenFloral].sort((a, b) => a.lum - b.lum);
    const bySat = [...upperNonGreenFloral].sort((a, b) => b.sat - a.sat);
    const avgSlice = (arr: typeof upperNonGreenFloral, a: number, b: number) => {
      const sub = arr.slice(a, Math.max(a + 1, b));
      const rr = sub.reduce((s, p) => s + p.r, 0) / sub.length;
      const gg = sub.reduce((s, p) => s + p.g, 0) / sub.length;
      const bb = sub.reduce((s, p) => s + p.b, 0) / sub.length;
      return rgbToHex(rr, gg, bb);
    };
    const n = byLum.length;
    cleanPalette.colorLeafMain = avgSlice(byLum, Math.floor(n * 0.12), Math.floor(n * 0.55));
    cleanPalette.colorLeafTip = avgSlice(byLum, Math.floor(n * 0.55), Math.floor(n * 0.92));
    cleanPalette.colorFlower = avgSlice(bySat, 0, Math.max(4, Math.floor(n * 0.28)));
    cleanPalette.colorAccent = avgSlice(byLum, Math.floor(n * 0.78), n);
    if (cleanPalette.dominantHueCategory === 'green') {
      cleanPalette.dominantHueCategory =
        upperWarmSpotHighlight.length >= upperLavenderRose.length ? 'crimson' : 'violet';
    }
  } else if (cleanIsMultiColor) {
    cleanPalette.extractedMultiPalette = cleanMultiPalette;
    cleanPalette.isMultiColorSpecimen = true;
    cleanPalette.colorLeafMain = cleanMultiPalette[0];
    cleanPalette.colorLeafTip = cleanMultiPalette[1];
    cleanPalette.colorFlower = cleanMultiPalette[2] || cleanMultiPalette[1];
    cleanPalette.colorAccent = cleanMultiPalette[3] || cleanMultiPalette[2] || cleanMultiPalette[1];
  } else if (foliagePool.length >= 10) {
    // Sort by luminance for deep main foliage vs bright tip/flower highlights
    const byLum = [...foliagePool].sort((a, b) => a.lum - b.lum);
    const bySat = [...foliagePool].sort((a, b) => b.sat - a.sat);
    const avgSlice = (arr: typeof foliagePool, a: number, b: number) => {
      const sub = arr.slice(a, Math.max(a + 1, b));
      const rr = sub.reduce((s, p) => s + p.r, 0) / sub.length;
      const gg = sub.reduce((s, p) => s + p.g, 0) / sub.length;
      const bb = sub.reduce((s, p) => s + p.b, 0) / sub.length;
      return rgbToHex(rr, gg, bb);
    };
    const n = byLum.length;
    cleanPalette.colorLeafMain = avgSlice(byLum, Math.floor(n * 0.15), Math.floor(n * 0.52));
    cleanPalette.colorLeafTip = avgSlice(byLum, Math.floor(n * 0.58), Math.floor(n * 0.88));
    cleanPalette.colorFlower = avgSlice(bySat, 0, Math.max(4, Math.floor(n * 0.22)));
    cleanPalette.colorAccent = avgSlice(byLum, Math.floor(n * 0.82), n);
  }

  if (isWoodyMultiBranchTree) {
    cleanPalette.hasGreenBasalStem = false;
    const effDomHue = cleanPalette.dominantHueCategory || vf.dominantHueCategory;
    const curTip = cleanPalette.colorLeafTip || vf.colorLeafTip;
    const curMain = cleanPalette.colorLeafMain || vf.colorLeafMain;
    const hasFloweringCanopy =
      effDomHue === 'violet' ||
      isVioletOrPinkHex(curTip) ||
      isVioletOrPinkHex(curMain) ||
      vf.vividClusterCount >= 3;

    if (hasFloweringCanopy) {
      if (isVioletOrPinkHex(curTip)) {
        cleanPalette.colorFlower = curTip;
        cleanPalette.colorLeafTip = '#65a30d';
      }
      if (isVioletOrPinkHex(curMain)) {
        if (!cleanPalette.colorFlower) cleanPalette.colorFlower = curMain;
        cleanPalette.colorLeafMain = '#2d5a27';
      }
    }

    // Ensure trunk keeps woody brown tone (e.g. colorLower) instead of green moss or floral hues
    if (vf.colorLower && !isVioletOrPinkHex(vf.colorLower)) {
      const lCl = vf.colorLower.replace('#', '');
      const lr = parseInt(lCl.slice(0, 2), 16) || 0;
      const lg = parseInt(lCl.slice(2, 4), 16) || 0;
      const lb = parseInt(lCl.slice(4, 6), 16) || 0;
      const lowerIsBrightGreen = lg > lr + 18 && lg > lb + 14;
      const curTr = (cleanPalette.colorTrunk || vf.colorTrunk || '').replace('#', '');
      const curTrG = parseInt(curTr.slice(2, 4), 16) || 0;
      const curTrR = parseInt(curTr.slice(0, 2), 16) || 0;
      const curTrB = parseInt(curTr.slice(4, 6), 16) || 0;
      const curTrIsGreen = curTrG > curTrR + 14 && curTrG > curTrB + 10;
      if (!lowerIsBrightGreen && (curTrIsGreen || isVioletOrPinkHex(cleanPalette.colorTrunk || '') || !cleanPalette.colorTrunk)) {
        cleanPalette.colorTrunk = vf.colorLower;
      } else if (curTrIsGreen && darkTrCnt === 0 && trCnt === 0) {
        cleanPalette.colorTrunk = '#71593e';
      }
    }
  }

  const cleanTranslucencyScore = Number(
    Math.min(
      0.92,
      Math.max(
        0,
        ((cleanPalette.isDarkSceneBg ?? vf.isDarkSceneBg) ? 0.36 : 0.06) +
          (fgLuminousVivid / Math.max(1, upperAll.length)) * 0.55 +
          (cleanIsMultiColor ? 0.14 : 0)
      )
    ).toFixed(2)
  );
  if (cleanTranslucencyScore >= 0.35) {
    cleanPalette.translucencyScore = Math.max(vf.translucencyScore ?? 0, cleanTranslucencyScore);
  }

  // Refine 2D archetype using the clean Flood-Fill lower vs upper silhouette & multi-branch topology!
  const cleanTrunkHex = (cleanPalette.colorTrunk || vf.colorTrunk || '#4b3b2c').replace('#', '');
  const ctR = parseInt(cleanTrunkHex.slice(0, 2), 16) || 0;
  const ctG = parseInt(cleanTrunkHex.slice(2, 4), 16) || 0;
  const ctB = parseInt(cleanTrunkHex.slice(4, 6), 16) || 0;
  const ctMax = Math.max(ctR, ctG, ctB);
  const ctMin = Math.min(ctR, ctG, ctB);
  const ctSat = ctMax > 0 ? (ctMax - ctMin) / ctMax : 0;
  const ctLum = (ctR * 0.299 + ctG * 0.587 + ctB * 0.114) / 255;
  const cleanTrunkWoody =
    !(ctG > ctR + 14 && ctG > ctB + 10) && ctSat < 0.44 && ctLum < 0.56;

  const hasBonsaiMultiBranchSilhouette =
    cleanTrunkWoody &&
    !(cleanPalette.hasGreenBasalStem ?? vf.hasGreenBasalStem) &&
    stemTopFrac >= 0.24 &&
    lowerAvgHw <= 0.21 &&
    upperAvgHw >= lowerAvgHw * 1.6 &&
    maxBranchColumns >= 2 &&
    multiIntervalSlices >= Math.max(4, Math.round(SLICE_COUNT * 0.16));
  const isSpikyAutumnBonsaiMisreadAsFungi =
    cleanTrunkWoody &&
    vf.detectedArchetype === 'fungi_umbel_colony' &&
    vf.edgeSpikiness >= 0.38 &&
    stemTopFrac >= 0.32 &&
    maxBranchColumns >= 3;
  const isMultiColorOrSmoothFungiColony =
    !isWoodyMultiBranchTree &&
    !(cleanPalette.hasGreenBasalStem ?? vf.hasGreenBasalStem) &&
    vf.edgeSpikiness < 0.35 &&
    vf.dominantHueCategory !== 'green' &&
    ((cleanIsMultiColor &&
      ((cleanPalette.isDarkSceneBg ?? vf.isDarkSceneBg) || vf.upperCapIslands >= 1.8 || maxBranchColumns >= 2)) ||
      ((cleanPalette.isDarkSceneBg ?? vf.isDarkSceneBg) &&
        (vf.upperCapIslands >= 2.1 ||
          (maxBranchColumns >= 3 && lowerAvgHw <= 0.36 && stemTopFrac >= 0.22))) ||
      ((cleanPalette.translucencyScore ?? vf.translucencyScore ?? 0) >= 0.4 &&
        (vf.upperCapIslands >= 1.7 || maxBranchColumns >= 2)));

  if (isMultiColorOrSmoothFungiColony) {
    cleanPalette.detectedArchetype = 'fungi_umbel_colony';
  } else if (isWoodyMultiBranchTree) {
    const floweringTree =
      (cleanPalette.dominantHueCategory || vf.dominantHueCategory) === 'violet' ||
      Boolean(cleanPalette.colorFlower && isVioletOrPinkHex(cleanPalette.colorFlower));
    cleanPalette.detectedArchetype = floweringTree ? 'weeping_tree' : 'sympodial_broadleaf_tree';
  } else if (
    isSpikyAutumnBonsaiMisreadAsFungi ||
    (hasBonsaiMultiBranchSilhouette &&
      (vf.detectedArchetype === 'sympodial_broadleaf_tree' ||
        vf.detectedArchetype === 'spiny_claw_rosette'))
  ) {
    cleanPalette.detectedArchetype = 'gnarled_bonsai_cloud';
  }

  return Object.assign(blueprint, {
    __debugMaskDataUrl: debugMaskDataUrl,
    __debugColorGridDataUrl: debugColorGridDataUrl,
    __foregroundCoveragePct: foregroundCoveragePct,
    __cleanPalette: cleanPalette,
  });
}

export async function preparePlantImageForAI(file: File): Promise<PreparedPlantImage> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Selecciona un archivo de imagen válido (JPG, PNG o WEBP).');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('No se pudo leer la imagen seleccionada.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('No se pudo decodificar la imagen seleccionada.'));
    image.src = rawDataUrl;
  });

  const maxDimension = 1024;
  let targetW = img.naturalWidth || img.width || 1024;
  let targetH = img.naturalHeight || img.height || 1024;

  if (targetW > maxDimension || targetH > maxDimension) {
    const ratio = Math.min(maxDimension / targetW, maxDimension / targetH);
    targetW = Math.max(64, Math.round(targetW * ratio));
    targetH = Math.max(64, Math.round(targetH * ratio));
  }

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('No se pudo preparar el lienzo de análisis de imagen.');
  }

  ctx.clearRect(0, 0, targetW, targetH);
  ctx.drawImage(img, 0, 0, targetW, targetH);
  const rawVisionFeatures = extractVisionFeaturesFromCanvas(ctx, targetW, targetH);
  const rawPhotoSculpt = extractPhotoSculptBlueprint(ctx, targetW, targetH, rawVisionFeatures) as PhotoSculptBlueprint & {
    __debugMaskDataUrl?: string;
    __debugColorGridDataUrl?: string;
    __foregroundCoveragePct?: number;
    __cleanPalette?: Partial<ImageVisionFeatures>;
  };
  const {
    __debugMaskDataUrl: debugMaskDataUrl,
    __debugColorGridDataUrl: debugColorGridDataUrl,
    __foregroundCoveragePct: foregroundCoveragePct,
    __cleanPalette: cleanPalette,
    ...photoSculptData
  } = rawPhotoSculpt;

  const visionFeatures: ImageVisionFeatures = {
    ...rawVisionFeatures,
    ...(cleanPalette || {}),
  };

  // Keep local Flood-Fill scan at full 1024px HD, while sending a fast 512px JPEG to the VLM (just like before when Cloud & Ollama responded in 4s without timeouts!)
  const sendMaxDim = 512;
  let sendW = targetW;
  let sendH = targetH;
  if (sendW > sendMaxDim || sendH > sendMaxDim) {
    const sRatio = Math.min(sendMaxDim / sendW, sendMaxDim / sendH);
    sendW = Math.max(64, Math.round(sendW * sRatio));
    sendH = Math.max(64, Math.round(sendH * sRatio));
  }
  const sendCanvas = document.createElement('canvas');
  sendCanvas.width = sendW;
  sendCanvas.height = sendH;
  const sendCtx = sendCanvas.getContext('2d')!;
  sendCtx.fillStyle = '#0f172a';
  sendCtx.fillRect(0, 0, sendW, sendH);
  sendCtx.drawImage(img, 0, 0, sendW, sendH);

  const outputMime: 'image/jpeg' = 'image/jpeg';
  const compressedDataUrl = sendCanvas.toDataURL(outputMime, 0.82);
  const base64Payload = compressedDataUrl.split(',')[1] || '';

  const stage1 = detectBotanicalKingdomFromPhoto(visionFeatures, photoSculptData, file.name);

  return {
    previewDataUrl: rawDataUrl,
    imageBase64: base64Payload,
    mimeType: outputMime,
    fileName: file.name.replace(/\.[^.]+$/, ''),
    visionFeatures,
    photoSculptData,
    debugMaskDataUrl,
    debugColorGridDataUrl,
    scanResolution: `${targetW}×${targetH}`,
    foregroundCoveragePct,
    detectedKingdom: stage1.kingdom,
    detectedSubfamily: stage1.subfamily,
    detectedConfidencePct: stage1.confidencePct,
    detectedKingdomReason: stage1.reason,
  };
}

/**
 * Direct Browser -> Local Ollama / LM Studio VLM Call:
 * Uses the 2-Stage Kingdom-First prompt so the LLM first identifies the Macro-Category
 * (Flor, Suculenta/Cactus, Árbol/Bonsái, Planta/Helecho, Hongo/Seta, Coral/Marino, Carnívora, Cristal/Xeno)
 * and only chooses stems & canopies allowed within that category!
 */
async function tryBrowserDirectLocalAiDesign(
  prepared: PreparedPlantImage,
  userNotes: string,
  aiConfig: AiProviderConfig,
  forceTryOllamaOnCloudFail = false,
  confirmedId?: SpeciesIdentificationPass | null
): Promise<{ result: any; providerUsed: string } | null> {
  const provider = forceTryOllamaOnCloudFail ? 'ollama' : aiConfig.provider;
  if (provider !== 'ollama' && provider !== 'lmstudio' && provider !== 'llamacpp_openai') {
    return null;
  }

  let fastBase64 = prepared.imageBase64;
  if (typeof document !== 'undefined') {
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const im = new Image();
        im.onload = () => resolve(im);
        im.onerror = reject;
        im.src = prepared.previewDataUrl;
      });
      const maxD = 384;
      const ratio = Math.min(1, maxD / Math.max(img.width || 384, img.height || 384));
      const c = document.createElement('canvas');
      c.width = Math.max(64, Math.round((img.width || 384) * ratio));
      c.height = Math.max(64, Math.round((img.height || 384) * ratio));
      const cx = c.getContext('2d');
      if (cx) {
        cx.fillStyle = '#0f172a';
        cx.fillRect(0, 0, c.width, c.height);
        cx.drawImage(img, 0, 0, c.width, c.height);
        fastBase64 = c.toDataURL('image/jpeg', 0.78).split(',')[1] || fastBase64;
      }
    } catch {
      // use prepared.imageBase64
    }
  }

  const vf = prepared.visionFeatures;
  const bp = prepared.photoSculptData;
  const hasExplicitKingdomTag = /\[reino:\s*[a-z0-9_]+\]/i.test(userNotes || '');
  const stage1Heuristic = detectBotanicalKingdomFromPhoto(vf, bp, userNotes);
  const effectiveStage1Kingdom: BotanicalKingdomId =
    !hasExplicitKingdomTag && confirmedId?.kingdom && BOTANICAL_KINGDOM_CATALOG[confirmedId.kingdom]
      ? confirmedId.kingdom
      : stage1Heuristic.kingdom;
  const stage1 = {
    ...stage1Heuristic,
    kingdom: effectiveStage1Kingdom,
  };

  const kMetaStage1 = BOTANICAL_KINGDOM_CATALOG[stage1.kingdom];
  const relevantLibraryParts = buildPartsLibraryPayloadForAI(
    10,
    kMetaStage1.allowedCanopies,
    kMetaStage1.allowedStems
  );
  const confirmedBlueprintHint = confirmedId
    ? mapIdentificationToModularBlueprint(confirmedId)
    : null;
  const confirmedIdBlock = confirmedId
    ? `\nIDENTIFICACIÓN CONFIRMADA (PASO 1):
- Especie: "${confirmedId.speciesCommon}" (${confirmedId.scientificName}), Reino="${confirmedId.kingdom}"
- Anatomía base sugerida: trunkShape="${confirmedId.trunkShape}" -> "${confirmedBlueprintHint?.stemStructure}", canopyType="${confirmedId.canopyType}" -> "${confirmedBlueprintHint?.canopyElement}", bark="${confirmedBlueprintHint?.barkType}", tonalMode="${confirmedBlueprintHint?.tonalMode}"
- Colores reales del sujeto: trunk=${confirmedId.trueColors.trunk}, foliageOrPetals=${confirmedId.trueColors.foliageOrPetals}, accent=${confirmedId.trueColors.accent}${
        confirmedId.canopyType === 'unique_shape'
          ? '\n- IMPORTANTE: El Paso 1 marcó "unique_shape": sintetiza una pieza NUEVA con "procedural_lathe_head" ("latheProfileRadii") o "custom_spline_leaf_crown" ("petalContourProfile").'
          : ''
      }`
    : '';

  const libraryPartsHint =
    relevantLibraryParts.length > 0
      ? `\nPIEZAS REUTILIZABLES DE LA BIBLIOTECA (úsalas si encajan):\n${relevantLibraryParts
          .map((p) => `- [${p.category}] "${p.name}": ${JSON.stringify(p.element)}`)
          .join('\n')}`
      : '';

  const validBarksStr =
    'birch_lenticels | amber_peeling_bark | paperbark_melaleuca | exfoliating_plates | bungeana_white_camouflage | plated_conifer | orange_fissure_pine | deep_fissured | ancient_crag_oak | stringybark_cedar | twisted_juniper_fibers | smooth_beech_lichen | lichen_crust_stone | eucalyptus_rainbow | mossy_deadwood | ceiba_spiny_bark | palm_ringed_bark | bamboo_culm | cactus_ribs | smooth_ash';

  const validShadersStr =
    'natural_botanical | bioluminescent_abyss | voronoi_cracked | iridescent_chitin | translucent_jelly | tri_tone_xenogradient | striated_banded | cel_concept_art | spectral_thermal | spotted_orchid_mottled | velvet_spore_dust | veined_vascular_rib | phosphor_mycelial_rim | freckled_polka_spots | jaguar_rosette_mottled | zebra_tiger_stripes | stained_glass_venation | marbled_polychrome_swirl | picotee_rimmed_petal | cosmic_speckled_dust | iridescent_dragon_scales | chlorophyll_variegated | caladium_neon_vein | dalmatian_ink_splatter | rainbow_umbel_spectrum | obsidian_gold_ember_rim | nebula_biolum_crystal | translucent_crystal_glass | biolum_translucent_fungi';

  const synthesisRule = `
REGLA DE PIEZAS NUEVAS VS BIBLIOTECA:
- Si la silueta encaja con una pieza nativa o de la biblioteca, reutilízala directamente.
- Si la forma de la flor/hoja/cáliz NO existe en la biblioteca, sintetiza una pieza NUEVA eligiendo:
  1) "canopyElement": "procedural_lathe_head", "synthesizedHeadTopology": "revolved_lathe_chalice" y añade "latheProfileRadii": [6 números entre 0.08 y 1.25 de base a ápice] (para cálices, setas raras, jarras, urnas).
  2) "canopyElement": "custom_spline_leaf_crown", "synthesizedHeadTopology": "spline_petal_corona" y añade "petalContourProfile": [7 números entre 0.05 y 1.25], "petalCupping": (-0.5..0.9), "petalTwistDeg": (0..65), "petalMarginWave": (0..0.4) (para hojas o pétalos con silueta única).`;

  const buildUnbiasedKingdomGuide = (): string =>
    BOTANICAL_KINGDOM_LIST.map(
      (k) =>
        `- "${k.id}" (${k.label}) | subfamilies: ${k.subfamilies.map((s) => s.id).join(', ')} | stems: ${k.allowedStems.slice(0, 5).join(', ')} | canopies: ${k.allowedCanopies.join(', ')}`
    ).join('\n');

  let promptText = '';
  if (hasExplicitKingdomTag) {
    const kMeta = kMetaStage1;
    const subIds = kMeta.subfamilies.map((s) => s.id).join(' | ');
    const allowedStemsStr = kMeta.allowedStems.join(' | ');
    const allowedCanopiesStr = kMeta.allowedCanopies.join(' | ');
    promptText = `PASO 1: El usuario eligió el REINO "${stage1.kingdom}" y SUBTIPO "${stage1.subfamily !== 'auto' ? stage1.subfamily : subIds}".
PASO 2: A partir de esa categoría (${kMeta.label}), elige ÚNICAMENTE piezas 3D compatibles o sintetiza una pieza nueva según la regla:${confirmedIdBlock}${libraryPartsHint}${synthesisRule}

Devuelve SOLO JSON válido:
{
  "kingdom": "${stage1.kingdom}",
  "subfamily": "${stage1.subfamily !== 'auto' ? stage1.subfamily : subIds}",
  "identifiedName": "Nombre descriptivo en español de la especie de la imagen",
  "scientificName": "Nombre científico",
  "reasoningSummary": "1º Qué tipo de organismo es (${kMeta.shortLabel}) y 2º su morfología",
  "recommendedBase": "${kMeta.defaultBase}",
  "recommendedBg": "dark_studio",
  "customElement": {
    "name": "Nombre parte",
    "stemStructure": "${allowedStemsStr}",
    "canopyElement": "${allowedCanopiesStr} | procedural_lathe_head | custom_spline_leaf_crown",
    "surfaceElement": "smooth_striated | moss_lichen_bark | fleshy_tubercles_warts | cactus_areole_spine_bursts | rhomboid_pinecone_scales | biolum_nodule_pustules | braided_vines | curved_thorns_spines | shelf_fungi_conks",
    "hangingElement": "none | weeping_filaments | aerial_root_curtains | mycelial_fuzz | curling_tendrils",
    "synthesizedHeadTopology": "none | spherical_umbel_rays | revolved_lathe_chalice | layered_petal_starburst | hanging_bell_raceme | spline_petal_corona",
    "synthesizedTipPrimitive": "none",
    "synthesizedBasalFoliage": "none | long_grass_blades | broad_rosette_leaves",
    "stemCount": ${bp.maxBranchColumns ?? 1},
    "lobeCount": ${bp.lobeCount ?? 7},
    "petalOpenness": 0.72
  },
  "params": {
    "barkType": "${validBarksStr}",
    "tonalMode": "${validShadersStr}",
    "emissiveIntensity": 0.0,
    "wetnessGloss": 0.35,
    "iridescenceAmount": 0.15,
    "patternScale": 1.15,
    "patternContrast": 0.8,
    "translucency": 0.0,
    "multiColorEnabled": false,
    "height": ${Number(Math.max(3.0, Math.min(6.0, bp.aspectRatio * 3.4)).toFixed(1))},
    "radius": 0.34,
    "colorTrunk": "${vf.colorTrunk}",
    "colorLeafMain": "${vf.colorLeafMain}",
    "colorLeafTip": "${vf.colorLeafTip}",
    "colorFlower": "${vf.colorFlower}",
    "colorAccent": "${vf.colorAccent}"
  }
}${userNotes ? `\nNotas del usuario: ${userNotes}` : ''}`;
  } else {
    promptText = `Observa la IMAGEN directamente. Identifica primero la especie u organismo real que aparece en la fotografía (flor, seta/hongo, suculenta/cactus, helecho/planta foliar, coral marino, planta carnívora, cristal/xeno o árbol/bonsái). NO devuelvas bonsái ni "cloud_bonsai_pads" salvo que la imagen muestre claramente un árbol leñoso en miniatura.

8 REINOS Y PIEZAS COMPATIBLES (elige primero el reino real y luego un subtipo + piezas de ese reino):
${buildUnbiasedKingdomGuide()}${confirmedIdBlock}${libraryPartsHint}${synthesisRule}

Devuelve SOLO JSON válido con esta estructura exacta:
{
  "kingdom": "flower | succulent_cactus | herb_fern_plant | fungus_mushroom | coral_marine | carnivorous_trap | alien_crystal_xeno | tree_bonsai",
  "subfamily": "id_exacto_del_subtipo_dentro_del_reino",
  "identifiedName": "Nombre real en español de la flor, seta, planta, coral o árbol de la foto",
  "scientificName": "Nombre científico real o aproximado",
  "reasoningSummary": "1º Qué organismo exacto se ve en la imagen y 2º su morfología",
  "recommendedBase": "mossy_forest_floor | desert_dunes | alpine_granite | temperate_forest | aquatic_reef_seabed | exoplanetary_crater",
  "recommendedBg": "dark_studio",
  "customElement": {
    "name": "Nombre de parte",
    "stemStructure": "tallo_compatible_del_reino",
    "canopyElement": "copa_o_flor_o_sombrero_compatible_del_reino | procedural_lathe_head | custom_spline_leaf_crown",
    "surfaceElement": "smooth_striated | moss_lichen_bark | fleshy_tubercles_warts | cactus_areole_spine_bursts | rhomboid_pinecone_scales | biolum_nodule_pustules | braided_vines | curved_thorns_spines | shelf_fungi_conks",
    "hangingElement": "none | weeping_filaments | aerial_root_curtains | mycelial_fuzz | curling_tendrils",
    "synthesizedHeadTopology": "none | spherical_umbel_rays | revolved_lathe_chalice | layered_petal_starburst | hanging_bell_raceme | spline_petal_corona",
    "synthesizedTipPrimitive": "none",
    "synthesizedBasalFoliage": "none | long_grass_blades | broad_rosette_leaves",
    "stemCount": ${bp.maxBranchColumns ?? 1},
    "lobeCount": ${bp.lobeCount ?? 7},
    "petalOpenness": 0.72
  },
  "params": {
    "barkType": "${validBarksStr}",
    "tonalMode": "${validShadersStr}",
    "emissiveIntensity": 0.0,
    "wetnessGloss": 0.35,
    "iridescenceAmount": 0.15,
    "patternScale": 1.15,
    "patternContrast": 0.8,
    "translucency": 0.0,
    "multiColorEnabled": false,
    "height": ${Number(Math.max(3.0, Math.min(6.0, bp.aspectRatio * 3.4)).toFixed(1))},
    "radius": 0.34,
    "colorTrunk": "${vf.colorTrunk}",
    "colorLeafMain": "${vf.colorLeafMain}",
    "colorLeafTip": "${vf.colorLeafTip}",
    "colorFlower": "${vf.colorFlower}",
    "colorAccent": "${vf.colorAccent}"
  }
}${userNotes ? `\nNotas del usuario: ${userNotes}` : ''}`;
  }

  const parseLooseJson = (raw: string): any | null => {
    const clean = raw
      .replace(/<think>[\s\S]*?<\/think>/gi, '')
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    const i0 = clean.indexOf('{');
    if (i0 === -1) return null;
    const i1 = clean.lastIndexOf('}');
    let sub = (i1 > i0 ? clean.slice(i0, i1 + 1) : clean.slice(i0))
      .replace(/,\s*([}\]])/g, '$1')
      .replace(/[\u0000-\u0019]+/g, ' ');
    try {
      return JSON.parse(sub);
    } catch {
      let braces = 0;
      let inS = false;
      for (let i = 0; i < sub.length; i++) {
        if (sub[i] === '"' && sub[i - 1] !== '\\') inS = !inS;
        if (!inS) {
          if (sub[i] === '{') braces++;
          else if (sub[i] === '}') braces--;
        }
      }
      if (inS) sub += '"';
      while (braces > 0) {
        sub += '}';
        braces--;
      }
      try {
        return JSON.parse(sub);
      } catch {
        return null;
      }
    }
  };

  try {
    if (provider === 'ollama') {
      const base = (aiConfig.endpointUrl || 'http://127.0.0.1:11434').replace(/\/+$/, '');
      let model = aiConfig.modelName || 'qwen2.5vl:3b';
      let hasVisionModelListInfo = false;

      // Query installed Ollama models and ALWAYS prefer a Vision-capable model over text-only models
      try {
        const tagsR = await fetch(`${base}/api/tags`, { signal: AbortSignal.timeout(2000) });
        if (tagsR.ok) {
          const tagsD = await tagsR.json();
          const list: string[] = Array.isArray(tagsD?.models)
            ? tagsD.models.map((m: any) => String(m.name || m.model || '')).filter(Boolean)
            : [];
          if (list.length > 0) {
            hasVisionModelListInfo = true;
            const exactOrPrefix = !forceTryOllamaOnCloudFail
              ? list.find((m) => m === model || m.startsWith(`${model}:`))
              : undefined;
            const preferredVision = list.find((m) => isVisionCapableModelName(m));
            if (exactOrPrefix && isVisionCapableModelName(exactOrPrefix)) {
              model = exactOrPrefix;
            } else if (preferredVision) {
              model = preferredVision;
            } else {
              model = exactOrPrefix || list[0];
            }
          }
        }
      } catch {
        // continue with configured model
      }

      const paletteOnlyHint = `\nReferencia neutra de paleta extraída de la foto (confía primero en lo que ves en la imagen): proporción=${bp.aspectRatio}, base=${vf.colorTrunk}, cuerpo=${vf.colorLeafMain}, punta=${vf.colorLeafTip}, flor=${vf.colorFlower}, acento=${vf.colorAccent}.`;
      const neutralTextContext = `${promptText}\n\nMEDICIONES NEUTRAS 2D (el modelo no soporta imagen directa):
- Proporción Alto/Ancho: ${bp.aspectRatio} (fin de tallo: ${Math.round((bp.stemTopFrac ?? 0.28) * 100)}%)
- Ramificación/Columnas: ${bp.maxBranchColumns ?? 1} columnas (${bp.hasMultiBranchGaps ? 'elementos separados con huecos' : 'silueta compacta'})
- Contorno: spikiness=${vf.edgeSpikiness}, islasSuperiores=${vf.upperCapIslands}, moteado=${vf.capSpotVariance}, talloVerdeBasal=${vf.hasGreenBasalStem ?? false}
- Paleta Extraída: base=${vf.colorTrunk}, principal=${vf.colorLeafMain}, punta=${vf.colorLeafTip}, flor=${vf.colorFlower}, acento=${vf.colorAccent} (tono=${vf.dominantHueCategory}, ratioNaranja=${vf.warmOrangeRatio}).`;

      const isQwen3Vl = /qwen3-?vl/i.test(model);

      const callOllama = async (sendImage: boolean, useJsonFormat: boolean, sendThinkFlag = true) => {
        const bodyObj: any = {
          model,
          stream: false,
          keep_alive: '15m',
          options: { temperature: aiConfig.temperature ?? 0.15, num_predict: 700, num_ctx: 4096 },
          messages: [
            sendImage
              ? {
                  role: 'user',
                  content: `${promptText}${paletteOnlyHint}`,
                  images: [fastBase64],
                }
              : {
                  role: 'user',
                  content: neutralTextContext,
                },
          ],
        };
        if (sendThinkFlag) bodyObj.think = false;
        if (useJsonFormat) bodyObj.format = 'json';
        return fetch(`${base}/api/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(55000),
          body: JSON.stringify(bodyObj),
        }).catch(() => null);
      };

      const shouldSendImage = !hasVisionModelListInfo || isVisionCapableModelName(model);
      let usedTextOnlyFallback = !shouldSendImage;
      // En qwen3-vl evitamos format:'json' en el primer intento para que no se bloquee con la imagen
      let r = await callOllama(shouldSendImage, !isQwen3Vl, true);

      if (r && !r.ok && (r.status === 400 || r.status === 500)) {
        const errText = await r.text().catch(() => '');
        const lowerErr = errText.toLowerCase();
        const unsupportedImg =
          lowerErr.includes('multimodal') ||
          lowerErr.includes('does not support image') ||
          lowerErr.includes('vision');
        if (shouldSendImage && !unsupportedImg) {
          r = await callOllama(true, false, false);
        }
        if (r && !r.ok && r.status === 400) {
          r = await callOllama(false, !isQwen3Vl, false);
          usedTextOnlyFallback = true;
        }
      }

      if (!r || !r.ok) return null;
      const d = await r.json();
      const rawReply =
        d?.message?.content || d?.response || d?.message?.thinking || '';
      const parsed = parseLooseJson(rawReply);
      if (parsed && (parsed.customElement || parsed.identifiedName || parsed.kingdom)) {
        return {
          result: parsed,
          providerUsed: usedTextOnlyFallback
            ? `Ollama Local (${model} · solo texto)`
            : `Ollama Local (${model} · Visión)`,
        };
      }
    } else {
      const base = (
        aiConfig.endpointUrl ||
        (provider === 'lmstudio' ? 'http://127.0.0.1:1234/v1' : 'http://127.0.0.1:8080/v1')
      ).replace(/\/+$/, '');
      const url = base.endsWith('/v1') ? `${base}/chat/completions` : `${base}/v1/chat/completions`;
      const model = aiConfig.modelName || 'local-vision-model';
      const r = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(55000),
        body: JSON.stringify({
          model,
          temperature: aiConfig.temperature ?? 0.25,
          max_tokens: 420,
          messages: [
            {
              role: 'user',
              content: [
                { type: 'text', text: promptText },
                { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${fastBase64}` } },
              ],
            },
          ],
        }),
      });
      if (!r.ok) return null;
      const d = await r.json();
      const parsed = parseLooseJson(d?.choices?.[0]?.message?.content || '');
      if (parsed && (parsed.customElement || parsed.identifiedName || parsed.kingdom)) {
        return { result: parsed, providerUsed: `LM Studio Directo (${model})` };
      }
    }
  } catch {
    return null;
  }
  return null;
}

export interface SpeciesIdentificationPass {
  speciesCommon: string;
  scientificName: string;
  kingdom: BotanicalKingdomId;
  trunkShape:
    | 'bottle_swollen'
    | 'gnarled_curved'
    | 'straight_tall'
    | 'multi_stalk'
    | 'rosette_no_trunk'
    | 'vine_spiral'
    | 'herbaceous_stalk';
  canopyType:
    | 'blossom_pads'
    | 'dense_leaves'
    | 'needles'
    | 'succulent_rosette'
    | 'mushroom_cap'
    | 'solitary_flower'
    | 'fronds'
    | 'coral_fingers'
    | 'unique_shape';
  trueColors: {
    trunk: string;
    foliageOrPetals: string;
    accent: string;
  };
  surfaceTraits?: string[];
  isTranslucent?: boolean;
  isSpotted?: boolean;
  isWeeping?: boolean;
  userEdited?: boolean;
  providerUsed?: string;
}

export const TRUNK_SHAPE_LABELS: Record<SpeciesIdentificationPass['trunkShape'], string> = {
  bottle_swollen: 'Tronco Botella / Baobab',
  gnarled_curved: 'Tronco Retorcido en S / Bonsái',
  straight_tall: 'Tronco Alto / Simpodial',
  multi_stalk: 'Múltiples Tallos / Colonia',
  rosette_no_trunk: 'Roseta Basal (Sin Tronco)',
  vine_spiral: 'Liana / Espiral Trepadora',
  herbaceous_stalk: 'Tallo Herbáceo Esbelto',
};

export const CANOPY_TYPE_LABELS: Record<SpeciesIdentificationPass['canopyType'], string> = {
  blossom_pads: 'Copa Floral Densa',
  dense_leaves: 'Nubes / Copa Frondosa',
  needles: 'Acículas / Agujas Conífera',
  succulent_rosette: 'Roseta Suculenta / Espinas',
  mushroom_cap: 'Sombrero Fúngico / Setas',
  solitary_flower: 'Flor / Corola Esculpida',
  fronds: 'Frondas / Helecho / Palma',
  coral_fingers: 'Coral / Pólipos Marinos',
  unique_shape: 'Forma Única (Sintetizar Nueva Pieza)',
};

const VALID_TRUNK_SHAPES = new Set<SpeciesIdentificationPass['trunkShape']>([
  'bottle_swollen',
  'gnarled_curved',
  'straight_tall',
  'multi_stalk',
  'rosette_no_trunk',
  'vine_spiral',
  'herbaceous_stalk',
]);

const VALID_CANOPY_TYPES = new Set<SpeciesIdentificationPass['canopyType']>([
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

function shiftHexLightness(hex: string, deltaL: number): string {
  const clean = (hex || '#888888').replace('#', '');
  const r = Math.max(0, Math.min(255, Math.round((parseInt(clean.slice(0, 2), 16) || 0) + deltaL * 255)));
  const g = Math.max(0, Math.min(255, Math.round((parseInt(clean.slice(2, 4), 16) || 0) + deltaL * 255)));
  const b = Math.max(0, Math.min(255, Math.round((parseInt(clean.slice(4, 6), 16) || 0) + deltaL * 255)));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

export function mapIdentificationToModularBlueprint(idPass: SpeciesIdentificationPass): {
  subfamily: string;
  stemStructure: string;
  canopyElement: string;
  surfaceElement: string;
  hangingElement: string;
  foliageType: string;
  barkType: string;
  tonalMode: string;
  radius: number;
  branchSpread: number;
  leafScale: number;
  showRoots: boolean;
  colors: {
    colorTrunk: string;
    colorLeafMain: string;
    colorLeafTip: string;
    colorFlower: string;
    colorAccent: string;
  };
  matchedLibraryPartName?: string;
  matchedLibraryPartPatch?: Partial<CustomBotanicalElement>;
} {
  const stemMap: Record<SpeciesIdentificationPass['trunkShape'], string> = {
    bottle_swollen: 'baobab_pachycaul_bottle',
    gnarled_curved: 'ebony_fluted_bonsai_arch',
    straight_tall: 'sympodial_tree',
    multi_stalk: 'multi_stalk_umbel_colony',
    rosette_no_trunk: 'rosette_cluster',
    vine_spiral: 'spiral_volute_vine',
    herbaceous_stalk: 'herbaceous_curved_stalk',
  };

  const canopyMap: Record<SpeciesIdentificationPass['canopyType'], string> = {
    blossom_pads: 'cloud_bonsai_pads',
    dense_leaves: 'cloud_bonsai_pads',
    needles: 'conifer_needle_brushes',
    succulent_rosette: 'succulent_fleshy_rosettes',
    mushroom_cap: 'custom_fungi_cap',
    solitary_flower: 'lotus_magnolia_corolla_crown',
    fronds: 'pinnate_fern_palm_fronds',
    coral_fingers: 'coral_clavaria_fingers',
    unique_shape: 'procedural_lathe_head',
  };

  const isExplicitBonsai = /bons[aá]i|[eé]bano/i.test(idPass.speciesCommon || '');
  const idTextLower = `${idPass.speciesCommon || ''} ${idPass.scientificName || ''}`.toLowerCase();
  const isBloomingAgaveOrAloe =
    idPass.kingdom === 'succulent_cactus' &&
    (/agave|aloe|yucca|pita|maguey/.test(idTextLower) || (idPass.surfaceTraits || []).some((t) => /flower|espiga/i.test(t))) &&
    (idPass.trunkShape === 'herbaceous_stalk' || idPass.trunkShape === 'straight_tall');
  const isAnemoneCoral =
    idPass.kingdom === 'coral_marine' &&
    idPass.canopyType !== 'coral_fingers' &&
    idPass.trunkShape !== 'multi_stalk' &&
    /an[eé]mona|tent[aá]culo|aseroe|actinia|medusa/.test(idTextLower);
  const isSiphonCoral =
    idPass.kingdom === 'coral_marine' && /sif[oó]n|tubo|esponja|aplysina/.test(idTextLower);
  const isTuberculateCoralColony =
    idPass.kingdom === 'coral_marine' && !isAnemoneCoral && !isSiphonCoral;

  const stemStructure = idPass.isWeeping
    ? 'weeping_willow'
    : isBloomingAgaveOrAloe
    ? 'herbaceous_curved_stalk'
    : isAnemoneCoral
    ? 'scaled_armored_caudex'
    : isTuberculateCoralColony &&
      (idPass.trunkShape === 'herbaceous_stalk' ||
        idPass.trunkShape === 'multi_stalk' ||
        idPass.trunkShape === 'straight_tall')
    ? 'multi_stalk_umbel_colony'
    : idPass.kingdom === 'coral_marine' && idPass.trunkShape === 'herbaceous_stalk'
    ? 'segmented_siphon_tubes'
    : idPass.trunkShape === 'gnarled_curved' && !isExplicitBonsai
    ? 'sympodial_tree'
    : stemMap[idPass.trunkShape] || 'sympodial_tree';

  const isExplicitCrystal =
    idPass.kingdom === 'alien_crystal_xeno' &&
    (idPass.canopyType !== 'unique_shape' || /cristal|geoda|cuarzo|mineral|prisma/i.test(idTextLower));

  const explicitCanopyFromName =
    idPass.kingdom === 'flower'
      ? /pasiflora|passiflora|pasionaria|filamentos/.test(idTextLower)
        ? 'passionflower_filament_corona'
        : /orqu[ií]dea|orchid|phalaenopsis|cattleya|dendrobium/.test(idTextLower)
        ? 'spotted_orchid_labellum_corolla'
        : /protea/.test(idTextLower)
        ? 'king_protea_crown'
        : /umbela|allium|diente de le|agapanto|burbuja/.test(idTextLower)
        ? 'spherical_bubble_umbel'
        : /heliconia|platanillo|ave del para|strelitzia/.test(idTextLower)
        ? 'heliconia_bract_candelabra'
        : /cala|alcatraz|aro|espatifilo|arum|titan/.test(idTextLower)
        ? 'giant_arum_spathe_spadix'
        : /camp[aá]nula|dedalera|fucsia|campana/.test(idTextLower)
        ? 'hanging_bell_cluster'
        : /espiga|kniphofia|tritoma|antorcha|lupino|lavanda/.test(idTextLower)
        ? 'conical_floral_spike'
        : undefined
      : undefined;

  // En árboles/bonsáis nunca usar procedural_lathe_head (cálices) como copa; respetar unique_shape salvo cristales explícitos
  let canopyElement =
    isExplicitCrystal
      ? 'crystal_prism_crown'
      : isAnemoneCoral
      ? 'crater_tentacle_anemone'
      : isSiphonCoral
      ? 'perforated_blossom_urn'
      : isBloomingAgaveOrAloe
      ? 'conical_floral_spike'
      : explicitCanopyFromName
      ? explicitCanopyFromName
      : idPass.kingdom === 'tree_bonsai' && idPass.canopyType === 'unique_shape'
      ? 'cloud_bonsai_pads'
      : canopyMap[idPass.canopyType] || 'cloud_bonsai_pads';
  let matchedLibraryPartName: string | undefined;
  let matchedLibraryPartPatch: Partial<CustomBotanicalElement> | undefined;

  // Coincidencia previa en Biblioteca Unificada de Partes (evitando palabras genéricas como "corona", "flor", "hoja")
  if (!explicitCanopyFromName && idPass.canopyType !== 'unique_shape') {
    const genericStopWords = new Set([
      'corona', 'floral', 'flor', 'flores', 'planta', 'especie', 'estrellada',
      'moteada', 'moteado', 'hoja', 'hojas', 'copa', 'tallo', 'tronco', 'arbol',
      'árbol', 'arbusto', 'verde', 'roja', 'rojo', 'amarilla', 'amarillo', 'azul',
      'blanco', 'blanca', 'botanica', 'botánica', 'radiata', 'americana',
    ]);
    const tokens = `${idPass.speciesCommon} ${idPass.scientificName}`
      .toLowerCase()
      .split(/[^a-záéíóúñ0-9]+/)
      .filter((t) => t.length >= 4 && !genericStopWords.has(t));
    if (tokens.length > 0) {
      const lib = getUnifiedPartsLibrary();
      const hit = lib.find(
        (entry) =>
          entry.category === 'canopy' &&
          entry.customElementPatch?.canopyElement &&
          tokens.some(
            (tok) =>
              entry.name.toLowerCase().includes(tok) ||
              (entry.sourceSpeciesName || '').toLowerCase().includes(tok)
          )
      );
      if (hit?.customElementPatch?.canopyElement) {
        const kAllowed = BOTANICAL_KINGDOM_CATALOG[idPass.kingdom]?.allowedCanopies || [];
        if (kAllowed.includes(hit.customElementPatch.canopyElement)) {
          canopyElement = hit.customElementPatch.canopyElement;
          matchedLibraryPartName = hit.name;
          matchedLibraryPartPatch = {
            synthesizedTipPrimitive: hit.customElementPatch.synthesizedTipPrimitive,
            synthesizedBasalFoliage: hit.customElementPatch.synthesizedBasalFoliage,
            branchSpread: hit.customElementPatch.branchSpread,
            padLayers: hit.customElementPatch.padLayers,
            lobeCount: hit.customElementPatch.lobeCount,
          };
        }
      }
    }
  }

  // Sincronizar subfamily real para TODOS los reinos de modo que diagnóstico y overrides no caigan en 'auto'
  const subfamily =
    idPass.kingdom === 'succulent_cactus'
      ? idPass.trunkShape === 'bottle_swollen'
        ? 'caudex_rosette_tree'
        : isBloomingAgaveOrAloe || /agave|aloe|yucca|cuerno/i.test(idTextLower)
        ? 'horned_agave_aloe'
        : /cactus|card[oó]n|saguaro|column/i.test(idTextLower)
        ? 'columnar_cactus'
        : 'fleshy_rosette'
      : idPass.kingdom === 'fungus_mushroom'
      ? idPass.trunkShape === 'multi_stalk'
        ? 'mycena_cluster_colony'
        : 'classic_gilled_cap'
      : idPass.kingdom === 'flower'
      ? canopyElement === 'spotted_orchid_labellum_corolla' ||
        /orqu[ií]dea|orchid|phalaenopsis|lirio/i.test(idTextLower)
        ? 'orchid_zygomorphic'
        : canopyElement === 'spherical_bubble_umbel'
        ? 'spherical_umbel'
        : canopyElement === 'conical_floral_spike'
        ? 'conical_spike'
        : canopyElement === 'king_protea_crown'
        ? 'protea_crown'
        : canopyElement === 'heliconia_bract_candelabra'
        ? 'heliconia_candelabra'
        : canopyElement === 'hanging_bell_cluster' || idPass.isWeeping
        ? 'hanging_bell_raceme'
        : 'solitary_corolla'
      : idPass.kingdom === 'herb_fern_plant'
      ? idPass.canopyType === 'fronds' || /helecho|palmera|fronda/i.test(idTextLower)
        ? 'fern_palm_fronds'
        : 'caladium_heart_leaves'
      : idPass.kingdom === 'coral_marine'
      ? canopyElement === 'crater_tentacle_anemone'
        ? 'sea_anemone_tentacles'
        : canopyElement === 'perforated_blossom_urn' || stemStructure === 'segmented_siphon_tubes'
        ? 'tubular_siphon_coral'
        : 'branching_coral_fingers'
      : idPass.kingdom === 'carnivorous_trap'
      ? /nepenthes|jarra|sarracenia/i.test(idTextLower)
        ? 'nepenthes_pitchers'
        : 'venus_jaw_trap'
      : idPass.kingdom === 'alien_crystal_xeno'
      ? 'crystal_prism_geode'
      : idPass.trunkShape === 'bottle_swollen'
      ? 'baobab_drago_tree'
      : idPass.isWeeping
      ? 'weeping_wisteria_tree'
      : idPass.canopyType === 'needles'
      ? 'conifer_pine_bonsai'
      : idPass.canopyType === 'blossom_pads'
      ? 'flowering_canopy_tree'
      : isExplicitBonsai || idPass.trunkShape === 'gnarled_curved'
      ? 'cloud_bonsai'
      : 'flowering_canopy_tree';

  // Filtro anti-cielo azul + gradiente de 3 tonos para evitar copas planas de un solo hex
  const rawMain = idPass.trueColors?.foliageOrPetals || '#3f7a1d';
  const rawAccent = idPass.trueColors?.accent || '#f472b6';
  const hexClean = rawMain.replace('#', '');
  const r = parseInt(hexClean.slice(0, 2), 16) || 0;
  const g = parseInt(hexClean.slice(2, 4), 16) || 0;
  const b = parseInt(hexClean.slice(4, 6), 16) || 0;
  const accClean = rawAccent.replace('#', '');
  const ar = parseInt(accClean.slice(0, 2), 16) || 0;
  const ag = parseInt(accClean.slice(2, 4), 16) || 0;
  const ab = parseInt(accClean.slice(4, 6), 16) || 0;
  const accentIsSky = ab > ar + 24 && ab > ag + 8 && ab > 168;
  const accentIsDullBackgroundGreen =
    idPass.kingdom === 'flower' && ag > ar + 8 && ag >= ab && Math.max(ar, ag, ab) < 125;
  const mainIsSkyBlue =
    idPass.kingdom !== 'coral_marine' &&
    idPass.kingdom !== 'alien_crystal_xeno' &&
    b > r + 24 &&
    b > g + 8 &&
    (idPass.kingdom === 'tree_bonsai' || b > 168);

  const fallbackMainHex =
    idPass.kingdom === 'succulent_cactus'
      ? '#5e8249'
      : idPass.kingdom === 'flower'
      ? '#e28aa3'
      : idPass.kingdom === 'fungus_mushroom'
      ? '#d98a4e'
      : '#4e7c38';
  const fallbackAccentHex =
    idPass.kingdom === 'succulent_cactus' && isBloomingAgaveOrAloe
      ? '#d6a642'
      : idPass.kingdom === 'flower'
      ? accentIsDullBackgroundGreen && !mainIsSkyBlue
        ? shiftHexLightness(rawMain, 0.22)
        : '#f5c2d1'
      : shiftHexLightness(fallbackMainHex, 0.16);

  const colorLeafMain = mainIsSkyBlue ? (!accentIsSky ? rawAccent : fallbackMainHex) : rawMain;
  const safeAccent = accentIsSky || accentIsDullBackgroundGreen ? fallbackAccentHex : rawAccent;
  const colorLeafTip = isBloomingAgaveOrAloe
    ? shiftHexLightness(colorLeafMain, 0.14)
    : colorLeafMain.toLowerCase() === safeAccent.toLowerCase() || mainIsSkyBlue
    ? shiftHexLightness(colorLeafMain, 0.16)
    : safeAccent;
  const colorFlower = isBloomingAgaveOrAloe
    ? safeAccent
    : mainIsSkyBlue && accentIsSky
    ? fallbackAccentHex
    : shiftHexLightness(colorLeafMain, 0.06);
  const colorAccent = isBloomingAgaveOrAloe
    ? shiftHexLightness(safeAccent, 0.08)
    : shiftHexLightness(colorLeafTip, 0.08);

  const traitsStr = (idPass.surfaceTraits || []).join(' ').toLowerCase();
  const hasNoMoss = traitsStr.includes('no_moss') || traitsStr.includes('sin_musgo');
  const surfaceElement = isBloomingAgaveOrAloe
    ? 'smooth_striated'
    : isAnemoneCoral || isTuberculateCoralColony
    ? 'fleshy_tubercles_warts'
    : traitsStr.includes('thorn') || traitsStr.includes('spine') || traitsStr.includes('espina')
    ? 'curved_thorns_spines'
      : (traitsStr.includes('moss') || traitsStr.includes('lichen') || traitsStr.includes('musgo')) && !hasNoMoss
      ? 'moss_lichen_bark'
      : idPass.trunkShape === 'gnarled_curved' || traitsStr.includes('braided')
      ? 'braided_vines'
      : 'smooth_striated';

  const hangingElement = idPass.isWeeping ? 'weeping_filaments' : 'none';

  const foliageType =
    idPass.canopyType === 'blossom_pads' ||
    (mainIsSkyBlue && idPass.kingdom === 'tree_bonsai') ||
    traitsStr.includes('flowers')
      ? 'blossom_clusters'
      : idPass.canopyType === 'needles'
      ? 'needles_fascicle'
      : idPass.isWeeping
      ? 'weeping_strands'
      : idPass.canopyType === 'dense_leaves'
      ? 'broadleaf_palmate'
      : 'ai_custom_element';

  const barkType =
    idPass.trunkShape === 'bottle_swollen'
      ? idPass.kingdom === 'alien_crystal_xeno'
        ? 'deep_fissured'
        : 'smooth_beech_lichen'
      : idPass.trunkShape === 'gnarled_curved'
      ? 'twisted_juniper_fibers'
      : idPass.kingdom === 'tree_bonsai'
      ? 'deep_fissured'
      : 'smooth_ash';

  const tonalMode = idPass.isTranslucent
    ? idPass.kingdom === 'fungus_mushroom'
      ? 'biolum_translucent_fungi'
      : 'translucent_crystal_glass'
    : canopyElement === 'passionflower_filament_corona'
    ? 'picotee_rimmed_petal'
    : idPass.kingdom === 'coral_marine'
    ? isAnemoneCoral
      ? 'bioluminescent_abyss'
      : 'velvet_spore_dust'
    : idPass.isSpotted &&
      idPass.kingdom !== 'tree_bonsai' &&
      canopyElement !== 'king_protea_crown'
    ? idPass.kingdom === 'succulent_cactus'
      ? 'dalmatian_ink_splatter'
      : 'spotted_orchid_mottled'
    : 'natural_botanical';

  return {
    subfamily,
    stemStructure,
    canopyElement,
    surfaceElement,
    hangingElement,
    foliageType,
    barkType,
    tonalMode,
    radius:
      idPass.trunkShape === 'bottle_swollen'
        ? 0.54
        : isAnemoneCoral
        ? 0.36
        : isTuberculateCoralColony
        ? 0.42
        : idPass.kingdom === 'flower'
        ? 0.06
        : idPass.trunkShape === 'rosette_no_trunk' || idPass.trunkShape === 'herbaceous_stalk' || isBloomingAgaveOrAloe
        ? 0.14
        : idPass.kingdom === 'tree_bonsai'
        ? 0.32
        : 0.18,
    branchSpread: idPass.trunkShape === 'bottle_swollen' ? 0.72 : 0.85,
    leafScale: isAnemoneCoral ? 1.12 : isTuberculateCoralColony ? 0.65 : idPass.trunkShape === 'bottle_swollen' ? 1.18 : 1.15,
    showRoots:
      idPass.trunkShape !== 'rosette_no_trunk' &&
      !isBloomingAgaveOrAloe &&
      (idPass.kingdom === 'tree_bonsai' || idPass.trunkShape === 'bottle_swollen'),
    colors: {
      colorTrunk: idPass.trueColors?.trunk || '#583e2a',
      colorLeafMain,
      colorLeafTip,
      colorFlower,
      colorAccent,
    },
    matchedLibraryPartName,
    matchedLibraryPartPatch: isBloomingAgaveOrAloe
      ? {
          synthesizedBasalFoliage: 'spiny_succulent_claws',
          synthesizedTipPrimitive: 'micro_floret_star',
          stemCount: 1,
          basalLeafCount: 24,
          basalLeafLength: 1.05,
          ...(matchedLibraryPartPatch || {}),
        }
      : canopyElement === 'procedural_lathe_head'
      ? {
          synthesizedHeadTopology: 'revolved_lathe_chalice',
          synthesizedTipPrimitive: 'micro_floret_star',
          latheProfileRadii: [0.22, 0.28, 0.42, 0.68, 0.96, 1.18],
          petalOpenness: 0.84,
          ...(matchedLibraryPartPatch || {}),
        }
      : matchedLibraryPartPatch,
  };
}

export function buildHeuristicIdentificationFromPrepared(
  prepared: PreparedPlantImage
): SpeciesIdentificationPass {
  const vf = prepared.visionFeatures;
  const k = prepared.detectedKingdom;
  const sub = prepared.detectedSubfamily;

  const isTallBloomingAgave =
    k === 'succulent_cactus' &&
    sub === 'horned_agave_aloe' &&
    prepared.photoSculptData.aspectRatio >= 1.25;

  let trunkShape: SpeciesIdentificationPass['trunkShape'] = 'straight_tall';
  if (sub === 'baobab_drago_tree') trunkShape = 'bottle_swollen';
  else if (sub === 'cloud_bonsai' || sub === 'palmate_maple_tree' || vf.detectedArchetype === 'gnarled_bonsai_cloud') {
    trunkShape = 'gnarled_curved';
  } else if (k === 'fungus_mushroom' || sub === 'multi_stalk_umbel_colony') {
    trunkShape = 'multi_stalk';
  } else if (isTallBloomingAgave) {
    trunkShape = 'herbaceous_stalk';
  } else if (
    (k === 'succulent_cactus' && sub !== 'caudex_rosette_tree' && sub !== 'columnar_cactus') ||
    k === 'alien_crystal_xeno'
  ) {
    trunkShape = 'rosette_no_trunk';
  } else if (k === 'flower' || k === 'herb_fern_plant' || k === 'carnivorous_trap') {
    trunkShape = 'herbaceous_stalk';
  }

  let canopyType: SpeciesIdentificationPass['canopyType'] = 'dense_leaves';
  if (sub === 'flowering_canopy_tree' || sub === 'weeping_wisteria_tree') canopyType = 'blossom_pads';
  else if (sub === 'conifer_pine_bonsai') canopyType = 'needles';
  else if (k === 'succulent_cactus') canopyType = 'succulent_rosette';
  else if (k === 'fungus_mushroom') canopyType = 'mushroom_cap';
  else if (k === 'flower' || k === 'carnivorous_trap') canopyType = 'solitary_flower';
  else if (sub === 'fern_palm_fronds' || k === 'herb_fern_plant') canopyType = 'fronds';
  else if (k === 'coral_marine') canopyType = 'coral_fingers';
  else if (k === 'alien_crystal_xeno') canopyType = 'unique_shape';

  const kMeta = BOTANICAL_KINGDOM_CATALOG[k];
  const subMeta = kMeta.subfamilies.find((s) => s.id === sub);

  const isSkyBlueHex = (hex: string) => {
    const clean = (hex || '').replace('#', '');
    const r = parseInt(clean.slice(0, 2), 16) || 0;
    const g = parseInt(clean.slice(2, 4), 16) || 0;
    const b = parseInt(clean.slice(4, 6), 16) || 0;
    return b > r + 22 && b > g + 8 && b > 168;
  };
  const hasDaylightSky =
    !vf.isDarkSceneBg &&
    (isSkyBlueHex(vf.colorLeafTip) || isSkyBlueHex(vf.colorAccent) || isSkyBlueHex(vf.colorFlower));

  const rawFoliageOrPetals =
    canopyType === 'blossom_pads' || k === 'flower' ? vf.colorFlower : vf.colorLeafMain;
  const cleanFoliageOrPetals =
    hasDaylightSky && k !== 'coral_marine' && k !== 'alien_crystal_xeno' && isSkyBlueHex(rawFoliageOrPetals)
      ? k === 'succulent_cactus'
        ? '#5e8249'
        : k === 'flower'
        ? '#e28aa3'
        : '#4e7c38'
      : rawFoliageOrPetals;
  const cleanAccent =
    hasDaylightSky && k !== 'coral_marine' && k !== 'alien_crystal_xeno' && isSkyBlueHex(vf.colorAccent)
      ? k === 'succulent_cactus'
        ? '#d6a642'
        : k === 'flower'
        ? '#f5c2d1'
        : '#7fa64b'
      : vf.colorAccent;

  return {
    speciesCommon: isTallBloomingAgave
      ? 'Agave en Floración'
      : subMeta
      ? subMeta.label
      : kMeta.shortLabel,
    scientificName: 'Botanica composita sp.',
    kingdom: k,
    trunkShape,
    canopyType,
    trueColors: {
      trunk: vf.colorTrunk,
      foliageOrPetals: cleanFoliageOrPetals,
      accent: cleanAccent,
    },
    surfaceTraits: canopyType === 'blossom_pads' ? ['flowers', 'no_moss'] : ['smooth_bark'],
    isTranslucent: !hasDaylightSky && vf.isDarkSceneBg && (vf.translucencyScore ?? 0) >= 0.48,
    isSpotted: !isTallBloomingAgave && vf.capSpotVariance >= 0.3,
    isWeeping: sub === 'weeping_willow_tree' || sub === 'weeping_wisteria_tree',
    providerUsed: 'Pre-escaneo Morfológico',
  };
}

function sanitizeSpeciesIdentificationPass(
  raw: any,
  fallback: SpeciesIdentificationPass,
  providerUsed: string
): SpeciesIdentificationPass {
  const isHex = (v: unknown): v is string =>
    typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v.trim());
  const kingdom: BotanicalKingdomId =
    typeof raw?.kingdom === 'string' && BOTANICAL_KINGDOM_CATALOG[raw.kingdom as BotanicalKingdomId]
      ? (raw.kingdom as BotanicalKingdomId)
      : fallback.kingdom;
  const trunkShape = VALID_TRUNK_SHAPES.has(raw?.trunkShape)
    ? (raw.trunkShape as SpeciesIdentificationPass['trunkShape'])
    : fallback.trunkShape;
  const canopyType = VALID_CANOPY_TYPES.has(raw?.canopyType)
    ? (raw.canopyType as SpeciesIdentificationPass['canopyType'])
    : fallback.canopyType;
  const tc = raw?.trueColors && typeof raw.trueColors === 'object' ? raw.trueColors : {};

  return {
    speciesCommon:
      typeof raw?.speciesCommon === 'string' && raw.speciesCommon.trim()
        ? raw.speciesCommon.trim().slice(0, 72)
        : fallback.speciesCommon,
    scientificName:
      typeof raw?.scientificName === 'string' && raw.scientificName.trim()
        ? raw.scientificName.trim().slice(0, 72)
        : fallback.scientificName,
    kingdom,
    trunkShape,
    canopyType,
    trueColors: {
      trunk: isHex(tc.trunk) ? tc.trunk.trim().toLowerCase() : fallback.trueColors.trunk,
      foliageOrPetals: isHex(tc.foliageOrPetals)
        ? tc.foliageOrPetals.trim().toLowerCase()
        : fallback.trueColors.foliageOrPetals,
      accent: isHex(tc.accent) ? tc.accent.trim().toLowerCase() : fallback.trueColors.accent,
    },
    surfaceTraits: Array.isArray(raw?.surfaceTraits)
      ? raw.surfaceTraits.filter((x: any) => typeof x === 'string').slice(0, 6)
      : fallback.surfaceTraits,
    isTranslucent:
      typeof raw?.isTranslucent === 'boolean' ? raw.isTranslucent : fallback.isTranslucent,
    isSpotted: typeof raw?.isSpotted === 'boolean' ? raw.isSpotted : fallback.isSpotted,
    isWeeping: typeof raw?.isWeeping === 'boolean' ? raw.isWeeping : fallback.isWeeping,
    providerUsed,
  };
}

function parseLooseJsonBlock(raw: string): any | null {
  const clean = (raw || '')
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  const i0 = clean.indexOf('{');
  if (i0 === -1) return null;
  const i1 = clean.lastIndexOf('}');
  let sub = (i1 > i0 ? clean.slice(i0, i1 + 1) : clean.slice(i0))
    .replace(/,\s*([}\]])/g, '$1')
    .replace(/[\u0000-\u0019]+/g, ' ');
  try {
    return JSON.parse(sub);
  } catch {
    let braces = 0;
    let inS = false;
    for (let i = 0; i < sub.length; i++) {
      if (sub[i] === '"' && sub[i - 1] !== '\\') inS = !inS;
      if (!inS) {
        if (sub[i] === '{') braces++;
        else if (sub[i] === '}') braces--;
      }
    }
    if (inS) sub += '"';
    while (braces > 0) {
      sub += '}';
      braces--;
    }
    try {
      return JSON.parse(sub);
    } catch {
      return null;
    }
  }
}

async function buildCompactPreviewBase64(prepared: PreparedPlantImage): Promise<string> {
  if (typeof document === 'undefined') return prepared.imageBase64;
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = reject;
      im.src = prepared.previewDataUrl;
    });
    const maxD = 384;
    const ratio = Math.min(1, maxD / Math.max(img.width || 384, img.height || 384));
    const c = document.createElement('canvas');
    c.width = Math.max(64, Math.round((img.width || 384) * ratio));
    c.height = Math.max(64, Math.round((img.height || 384) * ratio));
    const cx = c.getContext('2d');
    if (cx) {
      cx.fillStyle = '#0f172a';
      cx.fillRect(0, 0, c.width, c.height);
      cx.drawImage(img, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', 0.78).split(',')[1] || prepared.imageBase64;
    }
  } catch {
    // ignore resize failure
  }
  return prepared.imageBase64;
}

/**
 * Paso 1 Universal: Identificación botánica rápida (especie, forma física y 3 colores reales
 * ignorando cielo/rocas/fondo) antes de generar la geometría 3D.
 */
export async function identifySpeciesFirst(
  prepared: PreparedPlantImage,
  aiConfigOverride?: AiProviderConfig,
  userNotes = ''
): Promise<SpeciesIdentificationPass> {
  const aiConfig = aiConfigOverride || loadAiProviderConfig();
  const fallback = buildHeuristicIdentificationFromPrepared(prepared);

  if (aiConfig.provider === 'local_vision_offline') {
    return fallback;
  }

  const identifyPrompt = `Observa SOLO el espécimen botánico principal de la foto (ignora cielo, fondo o rocas).
Identifica la especie y su forma física devolviendo EXCLUSIVAMENTE este JSON compacto (sin texto extra):
{
  "speciesCommon": "Nombre común exacto en español (ej. Baobab en floración, Bonsái de Arce, Orquídea Tigre)",
  "scientificName": "Nombre científico",
  "kingdom": "tree_bonsai | flower | succulent_cactus | herb_fern_plant | fungus_mushroom | coral_marine | carnivorous_trap | alien_crystal_xeno",
  "trunkShape": "bottle_swollen | gnarled_curved | straight_tall | multi_stalk | rosette_no_trunk | vine_spiral | herbaceous_stalk",
  "canopyType": "blossom_pads | dense_leaves | needles | succulent_rosette | mushroom_cap | solitary_flower | fronds | coral_fingers | unique_shape",
  "trueColors": {
    "trunk": "#hex_real_tronco_o_tallo",
    "foliageOrPetals": "#hex_real_flores_o_hojas",
    "accent": "#hex_acento_real"
  },
  "surfaceTraits": ["smooth_bark | moss | thorns | flowers | no_moss"],
  "isTranslucent": false,
  "isSpotted": false,
  "isWeeping": false
}${userNotes ? `\nNota usuario: ${userNotes.trim()}` : ''}`;

  try {
    const fastBase64 = await buildCompactPreviewBase64(prepared);

    if (aiConfig.provider === 'ollama') {
      const base = (aiConfig.endpointUrl || 'http://127.0.0.1:11434').replace(/\/+$/, '');
      let model = aiConfig.modelName || 'qwen2.5vl:3b';
      try {
        const tagsR = await fetch(`${base}/api/tags`, { signal: AbortSignal.timeout(1800) });
        if (tagsR.ok) {
          const tagsD = await tagsR.json();
          const list: string[] = Array.isArray(tagsD?.models)
            ? tagsD.models.map((m: any) => String(m.name || m.model || '')).filter(Boolean)
            : [];
          if (list.length > 0) {
            const match = list.find((m) => m === model || m.startsWith(`${model}:`));
            const preferred = list.find((m) => isVisionCapableModelName(m));
            model = (match && isVisionCapableModelName(match) ? match : preferred || match || list[0]);
          }
        }
      } catch {
        // keep configured model
      }

      if (isVisionCapableModelName(model)) {
        const isQwen3Vl = /qwen3-?vl/i.test(model);
        const runCall = (useJson: boolean, sendThink: boolean) => {
          const bodyObj: any = {
            model,
            stream: false,
            keep_alive: '15m',
            options: { temperature: 0.1, num_predict: 280, num_ctx: 2048 },
            messages: [
              { role: 'user', content: identifyPrompt, images: [fastBase64] },
            ],
          };
          if (sendThink) bodyObj.think = false;
          if (useJson) bodyObj.format = 'json';
          return fetch(`${base}/api/chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: AbortSignal.timeout(45000),
            body: JSON.stringify(bodyObj),
          }).catch(() => null);
        };

        let r = await runCall(!isQwen3Vl, true);
        if (r && !r.ok && (r.status === 400 || r.status === 500)) {
          r = await runCall(false, false);
        }
        if (r && r.ok) {
          const d = await r.json();
          const parsed = parseLooseJsonBlock(
            d?.message?.content || d?.response || d?.message?.thinking || ''
          );
          if (parsed && (parsed.speciesCommon || parsed.kingdom || parsed.trunkShape)) {
            return sanitizeSpeciesIdentificationPass(parsed, fallback, `Ollama Paso 1 (${model})`);
          }
        }
      }
    } else if (aiConfig.provider === 'lmstudio' || aiConfig.provider === 'llamacpp_openai') {
      const base = (
        aiConfig.endpointUrl ||
        (aiConfig.provider === 'lmstudio' ? 'http://127.0.0.1:1234/v1' : 'http://127.0.0.1:8080/v1')
      ).replace(/\/+$/, '');
      const url = base.endsWith('/v1') ? `${base}/chat/completions` : `${base}/v1/chat/completions`;
      const model = aiConfig.modelName || 'local-vision-model';
      const r = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(25000),
        body: JSON.stringify({
          model,
          temperature: 0.15,
          max_tokens: 280,
          messages: [
            {
              role: 'user',
              content: [
                { type: 'text', text: identifyPrompt },
                { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${fastBase64}` } },
              ],
            },
          ],
        }),
      }).catch(() => null);
      if (r && r.ok) {
        const d = await r.json();
        const parsed = parseLooseJsonBlock(d?.choices?.[0]?.message?.content || '');
        if (parsed && (parsed.speciesCommon || parsed.kingdom)) {
          return sanitizeSpeciesIdentificationPass(parsed, fallback, `${aiConfig.provider} Paso 1 (${model})`);
        }
      }
    }

    // Cloud / backend fast identify endpoint (using compact 384px image for fast vision latency)
    const serverRes = await fetch('/api/ai/identify-species', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(55000),
      body: JSON.stringify({
        imageBase64: fastBase64,
        mimeType: 'image/jpeg',
        userNotes: userNotes.trim(),
        visionFeatures: prepared.visionFeatures,
        aiConfig,
      }),
    }).catch(() => null);
    if (serverRes && serverRes.ok) {
      const data = await serverRes.json().catch(() => null);
      if (data?.identification) {
        return sanitizeSpeciesIdentificationPass(
          data.identification,
          fallback,
          data.providerUsed || 'Cloud IA Paso 1'
        );
      }
    }
  } catch {
    // Graceful offline fallback
  }

  return fallback;
}

export async function identifySpeciesBeforeBuilding(
  prepared: PreparedPlantImage,
  aiConfigOverride?: AiProviderConfig,
  userNotes = ''
): Promise<{ identification: SpeciesIdentificationPass; providerUsed: string } | null> {
  const aiConfig = aiConfigOverride || loadAiProviderConfig();
  if (aiConfig.provider === 'local_vision_offline') return null;
  const identification = await identifySpeciesFirst(prepared, aiConfig, userNotes);
  return {
    identification,
    providerUsed: identification.providerUsed || aiConfig.provider,
  };
}

export async function designPlantFromImageWithAI(
  prepared: PreparedPlantImage,
  userNotes: string,
  aiConfigOverride?: AiProviderConfig,
  reconstructFromPhoto = true,
  confirmedIdentification?: SpeciesIdentificationPass | null
): Promise<AiPlantDesignResult> {
  const aiConfig = aiConfigOverride || loadAiProviderConfig();
  const hasExplicitKingdom = /\[reino:\s*[a-z0-9_]+\]/i.test(userNotes || '');

  // Paso 1 Universal: Identificar primero especie + forma física + 3 colores reales (salvo modo offline o ya confirmado por IA/usuario)
  const hasRealConfirmedId =
    Boolean(confirmedIdentification) &&
    (Boolean(confirmedIdentification?.userEdited) ||
      !String(confirmedIdentification?.providerUsed || '').startsWith('Pre-escaneo'));
  const activeIdPass: SpeciesIdentificationPass = hasRealConfirmedId
    ? confirmedIdentification!
    : aiConfig.provider === 'local_vision_offline'
    ? buildHeuristicIdentificationFromPrepared(prepared)
    : await identifySpeciesFirst(prepared, aiConfig, userNotes);

  const idCameFromAiOrUser =
    hasRealConfirmedId ||
    !String(activeIdPass.providerUsed || '').startsWith('Pre-escaneo');
  const effectiveUserNotes =
    idCameFromAiOrUser && !hasExplicitKingdom
      ? `[reino:${activeIdPass.kingdom}] Especie identificada: ${activeIdPass.speciesCommon} (${activeIdPass.scientificName}), tronco=${activeIdPass.trunkShape}, copa=${activeIdPass.canopyType}. ${userNotes}`.trim()
      : userNotes;

  const stage1Initial = detectBotanicalKingdomFromPhoto(
    prepared.visionFeatures,
    prepared.photoSculptData,
    effectiveUserNotes
  );
  const routedKingdom: BotanicalKingdomId =
    !hasExplicitKingdom && BOTANICAL_KINGDOM_CATALOG[activeIdPass.kingdom]
      ? activeIdPass.kingdom
      : stage1Initial.kingdom;
  const kMetaInitial = BOTANICAL_KINGDOM_CATALOG[routedKingdom];
  const unifiedLibraryParts = buildPartsLibraryPayloadForAI(
    12,
    kMetaInitial.allowedCanopies,
    kMetaInitial.allowedStems
  );

  // 1. If user selected Local AI (Ollama / LM Studio), try direct browser connection first (448px image, 4096 ctx)!
  if (
    aiConfig.provider === 'ollama' ||
    aiConfig.provider === 'lmstudio' ||
    aiConfig.provider === 'llamacpp_openai'
  ) {
    const directLocal = await tryBrowserDirectLocalAiDesign(
      prepared,
      effectiveUserNotes,
      aiConfig,
      false,
      activeIdPass
    );
    if (directLocal) {
      return finalizeAiPlantDesignPayload(
        directLocal.result,
        directLocal.providerUsed,
        prepared,
        effectiveUserNotes,
        aiConfig,
        reconstructFromPhoto,
        activeIdPass
      );
    }
  }

  const enrichedVisionFeatures = {
    ...prepared.visionFeatures,
    maxBranchColumns: prepared.photoSculptData.maxBranchColumns ?? 1,
    hasMultiBranchGaps: prepared.photoSculptData.hasMultiBranchGaps ?? false,
    stemTopFrac: prepared.photoSculptData.stemTopFrac ?? 0.28,
  };

  const backendTimeoutMs =
    aiConfig.provider === 'local_vision_offline'
      ? 12000
      : aiConfig.provider === 'cloud_default'
      ? 85000
      : 125000;

  let payload: any = null;
  try {
    const step2ImageBase64 =
      aiConfig.provider !== 'local_vision_offline'
        ? await buildCompactPreviewBase64(prepared)
        : prepared.imageBase64;
    const response = await fetch('/api/ai/design-plant', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(backendTimeoutMs),
      body: JSON.stringify({
        imageBase64: step2ImageBase64,
        mimeType: 'image/jpeg',
        userNotes: effectiveUserNotes.trim(),
        visionFeatures: enrichedVisionFeatures,
        aiConfig,
        customParts: unifiedLibraryParts,
        confirmedIdentification: activeIdPass,
      }),
    });
    payload = await response.json().catch(() => null);
  } catch {
    payload = null;
  }

  // 2. If Cloud or Server Ollama returned a fallback ("Síntesis Morfológica Local" or "Visión Local"),
  // automatically try the fast browser-direct Ollama path!
  if (
    payload &&
    typeof payload.providerUsed === 'string' &&
    (payload.providerUsed.includes('Cloud 4') ||
      payload.providerUsed.includes('Cloud 5') ||
      payload.providerUsed.includes('Cloud Timeout') ||
      payload.providerUsed.includes('Visión Local'))
  ) {
    const autoLocal = await tryBrowserDirectLocalAiDesign(
      prepared,
      effectiveUserNotes,
      aiConfig,
      true,
      activeIdPass
    );
    if (autoLocal) {
      payload = autoLocal;
    }
  }

  // 3. Si Step 2 no vino de un VLM real (error de red o Síntesis Morfológica Local / offline),
  // aplicar el Router Universal Paso 1→2 para preservar la especie/reino/partes del Paso 1.
  const isStep2UnconfirmedFallback =
    !payload ||
    !payload.result ||
    (typeof payload.providerUsed === 'string' &&
      (payload.providerUsed.includes('Síntesis Morfológica Local') ||
        payload.providerUsed.includes('Visión Local') ||
        payload.providerUsed === 'local_vision_offline'));

  if (isStep2UnconfirmedFallback) {
    const bpRouter = mapIdentificationToModularBlueprint(activeIdPass);
    payload = {
      providerUsed:
        aiConfig.provider === 'ollama'
          ? 'Router Universal Paso 1→2 (Ollama Local no completó Paso 2)'
          : 'Router Universal Paso 1→2',
      result: {
        _fromUniversalRouter: true,
        kingdom: activeIdPass.kingdom,
        subfamily: bpRouter.subfamily,
        identifiedName: activeIdPass.speciesCommon,
        scientificName: activeIdPass.scientificName,
        reasoningSummary: `Paso 1 (${activeIdPass.speciesCommon}) → Router Universal (${bpRouter.stemStructure} + ${bpRouter.canopyElement}${bpRouter.matchedLibraryPartName ? ` · Biblioteca: ${bpRouter.matchedLibraryPartName}` : ''}).`,
        customElement: {
          name: activeIdPass.speciesCommon,
          ...(bpRouter.matchedLibraryPartPatch || {}),
          stemStructure: bpRouter.stemStructure,
          canopyElement: bpRouter.canopyElement,
          surfaceElement: bpRouter.surfaceElement,
          hangingElement: bpRouter.hangingElement,
          branchSpread: bpRouter.branchSpread,
        },
        params: {
          engine: 'composed_custom',
          foliageType: bpRouter.foliageType,
          barkType: bpRouter.barkType,
          tonalMode: bpRouter.tonalMode,
          radius: bpRouter.radius,
          leafScale: bpRouter.leafScale,
          showRoots: bpRouter.showRoots,
          ...bpRouter.colors,
        },
      },
    };
  }

  return finalizeAiPlantDesignPayload(
    payload.result,
    payload.providerUsed,
    prepared,
    effectiveUserNotes,
    aiConfig,
    reconstructFromPhoto,
    activeIdPass
  );
}

function inferKingdomFromAiResult(res: any): BotanicalKingdomId | null {
  if (
    typeof res?.kingdom === 'string' &&
    BOTANICAL_KINGDOM_CATALOG[res.kingdom as BotanicalKingdomId]
  ) {
    return res.kingdom as BotanicalKingdomId;
  }

  const ce = res?.customElement || {};
  const canopy = typeof ce.canopyElement === 'string' ? ce.canopyElement : '';
  const stem = typeof ce.stemStructure === 'string' ? ce.stemStructure : '';

  const canopyKingdomMap: Record<string, BotanicalKingdomId> = {
    custom_fungi_cap: 'fungus_mushroom',
    lacy_veil_spiked_mushroom: 'fungus_mushroom',
    terraced_pagoda_caps: 'fungus_mushroom',
    curled_witchhat_mushroom_cap: 'fungus_mushroom',
    coral_clavaria_fingers: 'coral_marine',
    crater_tentacle_anemone: 'coral_marine',
    perforated_blossom_urn: 'coral_marine',
    toothed_venus_jaw_trap: 'carnivorous_trap',
    carnivorous_nepenthes_pitchers: 'carnivorous_trap',
    crystal_prism_crown: 'alien_crystal_xeno',
    scifi_biolum_plasma_globes: 'alien_crystal_xeno',
    scifi_voronoi_ova_balloons: 'alien_crystal_xeno',
    spiny_fenestrated_pods: 'alien_crystal_xeno',
    succulent_fleshy_rosettes: 'succulent_cactus',
    curled_horn_rosette: 'succulent_cactus',
    thorn_spur_clusters: 'succulent_cactus',
    spiny_crater_dragon_orb: 'succulent_cactus',
    lotus_magnolia_corolla_crown: 'flower',
    passionflower_filament_corona: 'flower',
    spotted_orchid_labellum_corolla: 'flower',
    spherical_bubble_umbel: 'flower',
    conical_floral_spike: 'flower',
    king_protea_crown: 'flower',
    heliconia_bract_candelabra: 'flower',
    giant_arum_spathe_spadix: 'flower',
    custom_flower_corolla: 'flower',
    radiating_floret_head: 'flower',
    dehiscent_seed_pods_coronas: 'flower',
    hanging_bell_cluster: 'flower',
    caladium_heart_leaf_cluster: 'herb_fern_plant',
    fenestrated_monstera_leaves: 'herb_fern_plant',
    pinnate_fern_palm_fronds: 'herb_fern_plant',
    moss_velvet_mantle: 'herb_fern_plant',
    whorled_calamites_plumes: 'herb_fern_plant',
    stem_hugging_leaves: 'herb_fern_plant',
    cloud_bonsai_pads: 'tree_bonsai',
    conifer_needle_brushes: 'tree_bonsai',
    palmate_maple_star_leaves: 'tree_bonsai',
    prehistoric_strap_cycad_crown: 'tree_bonsai',
  };
  if (canopy && canopyKingdomMap[canopy]) {
    return canopyKingdomMap[canopy];
  }

  const stemKingdomMap: Record<string, BotanicalKingdomId> = {
    caudex_rosette_branch_tree: 'succulent_cactus',
    rosette_cluster: 'succulent_cactus',
    serpentine_mossy_deadwood: 'herb_fern_plant',
    segmented_bamboo_equisetum: 'herb_fern_plant',
    prehistoric_monolith_spire: 'herb_fern_plant',
    creeping_rhizome_runners: 'herb_fern_plant',
    ebony_fluted_bonsai_arch: 'tree_bonsai',
    gnarled_bonsai: 'tree_bonsai',
    weeping_willow: 'tree_bonsai',
    sympodial_tree: 'tree_bonsai',
    baobab_pachycaul_bottle: 'tree_bonsai',
    braided_helix_trunks: 'tree_bonsai',
    strangler_root_cage: 'tree_bonsai',
    hollow_ancient_snag: 'tree_bonsai',
    colossal_tule_buttress_mega_trunk: 'tree_bonsai',
    lepidodendron_scale_pillar: 'tree_bonsai',
    swollen_ovary_calyx_stem: 'flower',
  };
  if (stem && stemKingdomMap[stem]) {
    return stemKingdomMap[stem];
  }

  const text = `${res?.identifiedName || ''} ${res?.scientificName || ''} ${res?.reasoningSummary || ''}`.toLowerCase();
  if (/seta|hongo|mushroom|fungi|micena|amanita|micelio/.test(text)) return 'fungus_mushroom';
  if (/coral|an[eé]mona|arrecife|esponja/.test(text)) return 'coral_marine';
  if (/carn[ií]vora|venus|nepenthes|drosera|sarracenia/.test(text)) return 'carnivorous_trap';
  if (/cristal|geoda|xeno|plasma|voronoi|prism/.test(text)) return 'alien_crystal_xeno';
  if (/suculenta|cactus|agave|aloe|echeveria|caudex/.test(text)) return 'succulent_cactus';
  if (/flor|flower|orqu[ií]dea|orchid|rosa|rose|lirio|lily|tulip|loto|lotus|magnolia|protea|heliconia|girasol|pasiflora|corola|umbela|camp[aá]nula/.test(text)) {
    return 'flower';
  }
  if (/helecho|fern|palmera|palm|monstera|caladium|bamb[uú]|bamboo|musgo|moss|hierba|herb|arbusto/.test(text)) {
    return 'herb_fern_plant';
  }
  if (/bons[aá]i|bonsai|[aá]rbol|tree|pino|pine|arce|maple|sauce|willow|roble|oak|enebro/.test(text)) {
    return 'tree_bonsai';
  }
  return null;
}

/**
 * Generates a full 3D SpatialPlantBlueprint (trunk, main branches, and foliage nodes)
 * directly from the 2D multi-interval flood-fill scan of the photo.
 */
export function extractSpatialBlueprintFromPhotoSculpt(
  prepared: PreparedPlantImage
): SpatialPlantBlueprint {
  const bp = prepared.photoSculptData;
  const vf = prepared.visionFeatures;
  const totalH = Math.max(2.8, Math.min(6.5, bp.aspectRatio * 3.8));
  const totalW = totalH / Math.max(0.48, Math.min(2.4, bp.aspectRatio));
  const stemTop = Math.max(0.18, Math.min(0.55, bp.stemTopFrac ?? 0.32));

  const branches: SpatialBranchCurve[] = [];
  const foliageNodes: SpatialFoliageNode[] = [];

  const sampleSlice = (yNorm: number) => {
    const sl = bp.slices;
    if (!sl || sl.length === 0) return { cx: 0, hw: 0.15, color: vf.colorTrunk };
    const fIdx = Math.max(0, Math.min(1, yNorm)) * (sl.length - 1);
    const i0 = Math.floor(fIdx);
    const i1 = Math.min(sl.length - 1, i0 + 1);
    const t = fIdx - i0;
    return {
      cx: (sl[i0]?.cx ?? 0) * (1 - t) + (sl[i1]?.cx ?? 0) * t,
      hw: (sl[i0]?.hw ?? 0.15) * (1 - t) + (sl[i1]?.hw ?? 0.15) * t,
      color: t < 0.5 ? sl[i0]?.color || vf.colorTrunk : sl[i1]?.color || vf.colorTrunk,
    };
  };

  // 1. Primary Trunk curve (from ground to stemTop)
  const trunkPts: [number, number, number][] = [];
  const trunkSteps = 6;
  for (let k = 0; k <= trunkSteps; k++) {
    const yN = (k / trunkSteps) * (stemTop * 1.05);
    const sl = sampleSlice(yN);
    const zLean = Math.sin((k / trunkSteps) * Math.PI) * totalW * 0.05;
    trunkPts.push([
      Number((sl.cx * totalW * 0.85).toFixed(3)),
      Number((yN * totalH).toFixed(3)),
      Number(zLean.toFixed(3)),
    ]);
  }
  const baseSl = sampleSlice(0.04);
  const neckSl = sampleSlice(stemTop);
  const rBase = Math.max(0.12, Math.min(totalW * 0.28, baseSl.hw * totalW * 0.45));
  const rNeck = Math.max(0.06, Math.min(totalW * 0.18, neckSl.hw * totalW * 0.38));

  branches.push({
    id: 'trunk_0',
    kind: 'trunk',
    points: trunkPts,
    rStart: Number(rBase.toFixed(3)),
    rEnd: Number(rNeck.toFixed(3)),
    barkColor: baseSl.color || vf.colorTrunk,
    gnarl: 0.25,
  });

  const apexTrunk = trunkPts[trunkPts.length - 1];
  const midTrunk = trunkPts[Math.max(0, trunkPts.length - 2)];

  // 2. Crown Branches (Central Bough, Left Bough, Right Bough)
  const topSl = sampleSlice(0.72);
  const crownSpread = Math.max(0.65, topSl.hw * totalW * 1.6);
  const branchRStart = rNeck * 0.78;
  const branchREnd = Math.max(0.025, rNeck * 0.24);

  // Branch 1: Apical central bough continuing upward
  branches.push({
    id: 'branch_1',
    kind: 'branch',
    parentIndex: 0,
    points: [
      apexTrunk,
      [apexTrunk[0] + crownSpread * 0.08, totalH * 0.72, 0.06 * totalW],
      [apexTrunk[0] + crownSpread * 0.04, totalH * 0.95, 0.02 * totalW],
    ],
    rStart: Number(branchRStart.toFixed(3)),
    rEnd: Number(branchREnd.toFixed(3)),
    barkColor: neckSl.color || vf.colorTrunk,
    gnarl: 0.28,
  });

  // Branch 2: Left bough fanning outward into +Z
  branches.push({
    id: 'branch_2',
    kind: 'branch',
    parentIndex: 0,
    points: [
      midTrunk,
      [apexTrunk[0] - crownSpread * 0.45, totalH * 0.58, 0.18 * crownSpread],
      [apexTrunk[0] - crownSpread * 0.82, totalH * 0.76, 0.08 * crownSpread],
    ],
    rStart: Number((branchRStart * 0.88).toFixed(3)),
    rEnd: Number(branchREnd.toFixed(3)),
    barkColor: neckSl.color || vf.colorTrunk,
    gnarl: 0.32,
  });

  // Branch 3: Right bough fanning outward into -Z
  branches.push({
    id: 'branch_3',
    kind: 'branch',
    parentIndex: 0,
    points: [
      midTrunk,
      [apexTrunk[0] + crownSpread * 0.45, totalH * 0.58, -0.18 * crownSpread],
      [apexTrunk[0] + crownSpread * 0.82, totalH * 0.76, -0.08 * crownSpread],
    ],
    rStart: Number((branchRStart * 0.88).toFixed(3)),
    rEnd: Number(branchREnd.toFixed(3)),
    barkColor: neckSl.color || vf.colorTrunk,
    gnarl: 0.32,
  });

  // 3. Foliage Nodes at branch tips & upper crown centroids
  const isFloral =
    (vf.colorFlower && vf.colorFlower !== '#ffffff' && vf.colorFlower !== '#000000') ||
    Boolean(vf.isMultiColorSpecimen);

  foliageNodes.push(
    {
      pos: [apexTrunk[0] + crownSpread * 0.04, totalH * 0.95, 0.02 * totalW],
      scale: 1.1,
      colorMain: vf.colorLeafMain,
      colorTip: vf.colorLeafTip,
      clusterType: isFloral ? 'flower' : 'leaves',
    },
    {
      pos: [apexTrunk[0] - crownSpread * 0.82, totalH * 0.76, 0.08 * crownSpread],
      scale: 0.95,
      colorMain: vf.colorLeafMain,
      colorTip: vf.colorLeafTip,
      clusterType: 'leaves',
    },
    {
      pos: [apexTrunk[0] + crownSpread * 0.82, totalH * 0.76, -0.08 * crownSpread],
      scale: 0.95,
      colorMain: vf.colorLeafMain,
      colorTip: vf.colorLeafTip,
      clusterType: 'leaves',
    },
    {
      pos: [apexTrunk[0] - crownSpread * 0.35, totalH * 0.84, -0.12 * crownSpread],
      scale: 0.85,
      colorMain: vf.colorLeafMain,
      colorTip: vf.colorLeafTip,
      clusterType: isFloral ? 'flower' : 'leaves',
    },
    {
      pos: [apexTrunk[0] + crownSpread * 0.35, totalH * 0.84, 0.12 * crownSpread],
      scale: 0.85,
      colorMain: vf.colorLeafMain,
      colorTip: vf.colorLeafTip,
      clusterType: isFloral ? 'flower' : 'leaves',
    }
  );

  return {
    identifiedName: prepared.fileName || 'Espécimen Reconstruido 3D',
    scientificName: 'Planta spatialis sp.',
    reasoningSummary: 'Reconstrucción 3D por esqueleto de ramas y nodos foliares espaciales.',
    branches,
    foliageNodes,
    leafShape: (bp.lobeCount || 1) >= 4 ? 'maple_palmate' : 'jasmine_compound',
    flowerType: isFloral ? 'climbing_rose_rosette' : undefined,
    colorTrunk: baseSl.color || vf.colorTrunk,
    colorLeafMain: vf.colorLeafMain,
    colorLeafTip: vf.colorLeafTip,
    colorFlower: vf.colorFlower,
    colorAccent: vf.colorAccent,
    barkType: 'fissured',
    tonalMode: 'natural_botanical',
  };
}

/**
 * Converts a SpatialPlantBlueprint directly into a native CustomSculptTreeConfig
 * for direct parametric rendering & live node editing in SculptTreeBuilder.
 */
export function convertSpatialBlueprintToSculptConfig(
  blueprint: SpatialPlantBlueprint,
  p?: Partial<TreeParams>
): CustomSculptTreeConfig {
  const config = createBlankSculptConfig();

  config.trunkColor = blueprint.colorTrunk || p?.colorTrunk || '#5c4033';
  config.trunkBarkType = blueprint.barkType || p?.barkType || 'fissured';

  const limbs: SculptLimbNode[] = [];
  const branchList = Array.isArray(blueprint.branches) ? blueprint.branches : [];

  branchList.forEach((b, idx) => {
    const isTrunk = b.kind === 'trunk' || (idx === 0 && !b.kind);
    const limbId = b.id || (isTrunk ? `trunk_${idx}` : `branch_${idx}`);

    let parentId: string | null = null;
    if (b.parentIndex !== undefined && b.parentIndex >= 0 && b.parentIndex < idx) {
      parentId = branchList[b.parentIndex].id || (b.parentIndex === 0 ? 'trunk_0' : `branch_${b.parentIndex}`);
    } else if (!isTrunk && limbs.length > 0) {
      parentId = limbs[0].id;
    }

    const rawPoints = Array.isArray(b.points) ? b.points : [];
    const points: SculptControlPoint[] = rawPoints.map((pt) => {
      if (Array.isArray(pt)) {
        return { x: pt[0], y: pt[1], z: pt[2] ?? 0 };
      }
      return { x: pt.x ?? 0, y: pt.y ?? 0, z: pt.z ?? 0 };
    });

    if (points.length < 2) {
      if (isTrunk) {
        points.push(
          { x: 0, y: 0, z: 0 },
          { x: 0, y: (p?.height || 4.5) * 0.5, z: 0 },
          { x: 0, y: (p?.height || 4.5), z: 0 }
        );
      } else {
        const parentLimb = limbs.find((l) => l.id === parentId) || limbs[0];
        const pMid = parentLimb?.points[Math.floor(parentLimb.points.length * 0.6)] || { x: 0, y: 2, z: 0 };
        const side = idx % 2 === 0 ? 1 : -1;
        points.push(
          { ...pMid },
          { x: pMid.x + side * 0.8, y: pMid.y + 0.8, z: pMid.z + 0.2 },
          { x: pMid.x + side * 1.5, y: pMid.y + 1.4, z: pMid.z + 0.4 }
        );
      }
    }

    limbs.push({
      id: limbId,
      kind: isTrunk ? 'trunk' : (b.kind || 'branch'),
      parentId,
      parentT: isTrunk ? 0 : 0.65,
      level: isTrunk ? 0 : 1,
      points,
      radiusStart: Math.max(0.02, b.rStart || (isTrunk ? (p?.radius || 0.32) : 0.12)),
      radiusEnd: Math.max(0.01, b.rEnd || (isTrunk ? (p?.radius || 0.32) * 0.55 : 0.04)),
      gnarl: typeof b.gnarl === 'number' ? b.gnarl : (p?.gnarl ?? 0.3),
      gravityWeight: 0.15,
      colorOverride: b.barkColor || config.trunkColor,
      allowLeaves: true,
      allowFlowers: true,
      allowSeeds: true,
      allowFruits: true,
    });
  });

  if (limbs.length === 0) {
    const H = p?.height || 4.5;
    const R = p?.radius || 0.32;
    limbs.push({
      id: 'trunk_0',
      kind: 'trunk',
      parentId: null,
      parentT: 0,
      level: 0,
      points: [
        { x: 0, y: 0, z: 0 },
        { x: 0.08, y: H * 0.35, z: 0.04 },
        { x: -0.05, y: H * 0.72, z: -0.02 },
        { x: 0.02, y: H, z: 0.02 },
      ],
      radiusStart: R,
      radiusEnd: R * 0.45,
      gnarl: 0.25,
      gravityWeight: 0.1,
      colorOverride: config.trunkColor,
      allowLeaves: true,
      allowFlowers: true,
      allowSeeds: true,
      allowFruits: true,
    });
  }

  config.limbs = limbs;

  // Layer configs
  config.leaves.enabled = true;
  config.leaves.shape = (blueprint.leafShape as any) || 'jasmine_compound';
  config.leaves.colorMain = blueprint.colorLeafMain || p?.colorLeafMain || '#2e7d32';
  config.leaves.colorTip = blueprint.colorLeafTip || p?.colorLeafTip || '#84cc16';
  config.leaves.tonalMode = blueprint.tonalMode || p?.tonalMode || 'natural_botanical';
  config.leaves.density = 0.75;
  config.leaves.scale = p?.leafScale || 1.0;

  const hasFlowers =
    Boolean(blueprint.flowerType) ||
    (blueprint.foliageNodes && blueprint.foliageNodes.some((n) => n.clusterType === 'flower')) ||
    Boolean(p?.colorFlower && p.colorFlower !== '#ffffff' && p.colorFlower !== '#000000');

  if (hasFlowers) {
    config.flowers.enabled = true;
    config.flowers.type = (blueprint.flowerType as any) || 'climbing_rose_rosette';
    config.flowers.colorPetal = blueprint.colorFlower || p?.colorFlower || '#f472b6';
    config.flowers.colorCenter = blueprint.colorAccent || p?.colorAccent || '#fde047';
    config.flowers.density = 0.65;
    config.flowers.scale = 0.85;
  }

  if (blueprint.fruitType && blueprint.fruitType !== 'none') {
    config.fruits.enabled = true;
    config.fruits.type = blueprint.fruitType;
    config.fruits.colorMain = p?.colorFlower || '#dc2626';
  }

  return config;
}

function sanitizeSynthesizedPartsAndShaders(
  rawCustomEl: any,
  aiParams: any,
  vf: ImageVisionFeatures,
  kMeta: BotanicalKingdomMeta
): void {
  const synthCompatibleCanopies = new Set([
    'procedural_lathe_head',
    'custom_spline_leaf_crown',
    'custom_flower_corolla',
    'custom_leaf_lamina',
  ]);
  const hasExplicitCuratedCanopy =
    typeof rawCustomEl.canopyElement === 'string' &&
    rawCustomEl.canopyElement.length > 0 &&
    !synthCompatibleCanopies.has(rawCustomEl.canopyElement);

  if (
    hasExplicitCuratedCanopy &&
    (rawCustomEl.synthesizedHeadTopology === 'revolved_lathe_chalice' ||
      rawCustomEl.synthesizedHeadTopology === 'spline_petal_corona')
  ) {
    rawCustomEl.synthesizedHeadTopology = 'none';
  }

  // 1. Validar síntesis paramétrica nueva (Lathe / Spline) sin pisar copas curadas explícitas
  if (
    !hasExplicitCuratedCanopy &&
    Array.isArray(rawCustomEl.latheProfileRadii) &&
    rawCustomEl.latheProfileRadii.length >= 4
  ) {
    rawCustomEl.latheProfileRadii = rawCustomEl.latheProfileRadii
      .slice(0, 8)
      .map((n: any) => Math.max(0.08, Math.min(1.45, Number(n) || 0.5)));
    if (!rawCustomEl.canopyElement) rawCustomEl.canopyElement = 'procedural_lathe_head';
    if (!rawCustomEl.stemStructure) rawCustomEl.stemStructure = kMeta.defaultStem;
    if (!rawCustomEl.synthesizedHeadTopology || rawCustomEl.synthesizedHeadTopology === 'none') {
      rawCustomEl.synthesizedHeadTopology = 'revolved_lathe_chalice';
    }
  }

  if (
    !hasExplicitCuratedCanopy &&
    Array.isArray(rawCustomEl.petalContourProfile) &&
    rawCustomEl.petalContourProfile.length >= 4
  ) {
    rawCustomEl.petalContourProfile = rawCustomEl.petalContourProfile
      .slice(0, 9)
      .map((n: any) => Math.max(0.04, Math.min(1.35, Number(n) || 0.45)));
    rawCustomEl.petalCupping = Math.max(-0.6, Math.min(0.95, Number(rawCustomEl.petalCupping ?? 0.35)));
    rawCustomEl.petalTwistDeg = Math.max(0, Math.min(90, Number(rawCustomEl.petalTwistDeg ?? 12)));
    rawCustomEl.petalMarginWave = Math.max(0, Math.min(0.48, Number(rawCustomEl.petalMarginWave ?? 0.14)));
    if (!rawCustomEl.canopyElement) rawCustomEl.canopyElement = 'custom_spline_leaf_crown';
    if (!rawCustomEl.stemStructure) rawCustomEl.stemStructure = kMeta.defaultStem;
    if (!rawCustomEl.synthesizedHeadTopology || rawCustomEl.synthesizedHeadTopology === 'none') {
      rawCustomEl.synthesizedHeadTopology = 'spline_petal_corona';
    }
  }

  // Corales/anémonas tuberculados opacos no deben convertirse en cristal blanco translúcido
  if (
    (rawCustomEl.canopyElement === 'coral_clavaria_fingers' ||
      rawCustomEl.canopyElement === 'crater_tentacle_anemone') &&
    aiParams.tonalMode === 'translucent_crystal_glass'
  ) {
    aiParams.tonalMode = 'velvet_spore_dust';
    aiParams.translucency = Math.min(0.16, Number(aiParams.translucency ?? 0));
  }
  if (
    rawCustomEl.canopyElement === 'coral_clavaria_fingers' &&
    rawCustomEl.surfaceElement === 'fleshy_tubercles_warts' &&
    aiParams.barkType === 'scifi_biolum_veins'
  ) {
    aiParams.barkType = 'deep_fissured';
  }

  // 2. Validar barkType contra BARK_TYPE_META (evita literales inventados por VLMs)
  if (!aiParams.barkType || !(aiParams.barkType in BARK_TYPE_META)) {
    aiParams.barkType = kMeta.defaultBark;
  }

  // 3. Validar tonalMode contra TONAL_SHADER_META y auto-seleccionar si el VLM lo dejó genérico
  if (!aiParams.tonalMode || !(aiParams.tonalMode in TONAL_SHADER_META)) {
    if ((vf.translucencyScore ?? 0) >= 0.52 && kMeta.id === 'fungus_mushroom') {
      aiParams.tonalMode = 'biolum_translucent_fungi';
    } else if (vf.iridescentScore >= 0.58) {
      aiParams.tonalMode = 'rainbow_umbel_spectrum';
    } else if (vf.capSpotVariance >= 0.3 && kMeta.id === 'flower') {
      aiParams.tonalMode = 'spotted_orchid_mottled';
    } else if (vf.capSpotVariance >= 0.3 && kMeta.id === 'succulent_cactus') {
      aiParams.tonalMode = 'dalmatian_ink_splatter';
    } else {
      aiParams.tonalMode = 'natural_botanical';
    }
  }

  // 4. Calibrar parámetros físicos del shader según el modo y la foto
  const mode = String(aiParams.tonalMode);
  const isBiolum = /biolum|nebula|phosphor|obsidian_gold/.test(mode);
  const isGlassOrJelly = /translucent|crystal|jelly/.test(mode);
  const isPatterned = /spotted|polka|jaguar|zebra|dalmatian|caladium|vein|picotee|variegated|voronoi/.test(mode);

  if (isBiolum) {
    aiParams.emissiveIntensity = Math.max(0.55, Number(aiParams.emissiveIntensity ?? 0.78));
  }
  if (isGlassOrJelly) {
    aiParams.translucency = Math.max(0.62, Number(aiParams.translucency ?? vf.translucencyScore ?? 0.74));
    aiParams.wetnessGloss = Math.max(0.72, Number(aiParams.wetnessGloss ?? 0.82));
    aiParams.refractionIOR = Number(aiParams.refractionIOR ?? (mode.includes('crystal') ? 1.5 : 1.38));
  }
  if (isPatterned) {
    aiParams.patternContrast = Math.max(0.78, Number(aiParams.patternContrast ?? 0.88));
    aiParams.patternScale = Number(aiParams.patternScale ?? 1.2);
  }
  if (vf.iridescentScore >= 0.45) {
    aiParams.iridescenceAmount = Math.max(0.45, Number(aiParams.iridescenceAmount ?? vf.iridescentScore));
  }
}

function finalizeAiPlantDesignPayload(
  res: any,
  providerUsedRaw: string | undefined,
  prepared: PreparedPlantImage,
  userNotes: string,
  aiConfig: AiProviderConfig,
  reconstructFromPhoto: boolean,
  confirmedIdentification?: SpeciesIdentificationPass | null
): AiPlantDesignResult {
  const payload = { providerUsed: providerUsedRaw };
  const aiParams = res.params || {};
  const rawCustomEl = res.customElement || {};

  const isLocalFallbackResult =
    typeof payload.providerUsed === 'string' &&
    (payload.providerUsed.includes('Síntesis Morfológica Local') ||
      payload.providerUsed.includes('Visión Local') ||
      payload.providerUsed === 'local_vision_offline');

  const vfNow = prepared.visionFeatures;
  const bpNow = prepared.photoSculptData;
  const notesLower = (userNotes || '').toLowerCase();

  // ─────────────────────────────────────────────────────────────────────────
  // STAGE 1: DETERMINE PRIMARY MACRO-CATEGORY (REINO / TIPO BOTÁNICO)
  // Respect explicit [reino:...], then confirmed Step-1 SpeciesIdentificationPass, then Step-2 VLM.
  // ─────────────────────────────────────────────────────────────────────────
  const hasExplicitKingdomTag = /\[reino:\s*[a-z0-9_]+\]/i.test(notesLower);
  const hasExplicitSubTag = /\[subfamilia:\s*[a-z0-9_]+\]/i.test(notesLower);
  const stage1 = detectBotanicalKingdomFromPhoto(vfNow, bpNow, userNotes);
  const photoAutoStage1 = detectBotanicalKingdomFromPhoto(vfNow, bpNow, '');

  const idBlueprint = confirmedIdentification
    ? mapIdentificationToModularBlueprint(confirmedIdentification)
    : null;
  const confirmedKingdom =
    confirmedIdentification?.kingdom && BOTANICAL_KINGDOM_CATALOG[confirmedIdentification.kingdom]
      ? confirmedIdentification.kingdom
      : null;

  const isPlaceholderAiResult =
    res?.identifiedName === 'Espécimen Modular IA' ||
    rawCustomEl?.canopyElement === 'photo_sculpted_reconstruction';
  const inferredAiKingdom =
    !isLocalFallbackResult && !isPlaceholderAiResult ? inferKingdomFromAiResult(res) : null;
  const activeKingdom: BotanicalKingdomId = hasExplicitKingdomTag
    ? stage1.kingdom
    : confirmedKingdom || inferredAiKingdom || stage1.kingdom;
  const kMeta = BOTANICAL_KINGDOM_CATALOG[activeKingdom];

  // ─────────────────────────────────────────────────────────────────────────
  // STAGE 2: RESOLVE SUBFAMILY STRICTLY WITHIN THE ACTIVE KINGDOM
  // ─────────────────────────────────────────────────────────────────────────
  let resolvedSubfamily = 'auto';
  if (hasExplicitSubTag && stage1.subfamily !== 'auto') {
    resolvedSubfamily = stage1.subfamily;
  } else if (idBlueprint && idBlueprint.subfamily !== 'auto') {
    resolvedSubfamily = idBlueprint.subfamily;
  } else if (
    !isLocalFallbackResult &&
    typeof res?.subfamily === 'string' &&
    kMeta.subfamilies.some((s) => s.id === res.subfamily)
  ) {
    resolvedSubfamily = res.subfamily;
  } else if (
    isLocalFallbackResult &&
    stage1.kingdom === activeKingdom &&
    stage1.subfamily !== 'auto'
  ) {
    resolvedSubfamily = stage1.subfamily;
  } else if (photoAutoStage1.kingdom === activeKingdom && photoAutoStage1.subfamily !== 'auto') {
    resolvedSubfamily = photoAutoStage1.subfamily;
  } else {
    // Pick the best subfamily inside activeKingdom using 1024px tomography metrics
    const hasMulti = (bpNow.maxBranchColumns ?? 1) >= 2 && bpNow.hasMultiBranchGaps;
    if (activeKingdom === 'flower') {
      const isPendulousHeliconia =
        (vfNow.dominantHueCategory === 'crimson' || vfNow.dominantHueCategory === 'golden') &&
        bpNow.aspectRatio >= 1.15 &&
        (vfNow.topDensityRatio <= 0.54 ||
          (vfNow.edgeSpikiness >= 0.26 && vfNow.upperWidthRatio <= 0.62 && vfNow.lowerWidthRatio >= 0.24));
      resolvedSubfamily =
        vfNow.iridescentScore >= 0.45 || vfNow.detectedArchetype === 'umbel_bubble_flower'
          ? 'spherical_umbel'
          : bpNow.aspectRatio >= 1.48 && vfNow.warmOrangeRatio >= 0.16 && vfNow.upperWidthRatio <= 0.46
          ? 'conical_spike'
          : isPendulousHeliconia
          ? 'heliconia_candelabra'
          : vfNow.edgeSpikiness >= 0.36 && bpNow.aspectRatio <= 1.25
          ? 'protea_crown'
          : vfNow.capSpotVariance >= 0.25
          ? 'orchid_zygomorphic'
          : 'solitary_corolla';
    } else if (activeKingdom === 'succulent_cactus') {
      resolvedSubfamily = hasMulti
        ? 'caudex_rosette_tree'
        : vfNow.detectedArchetype === 'spiny_claw_rosette' || vfNow.edgeSpikiness >= 0.38
        ? 'horned_agave_aloe'
        : bpNow.aspectRatio >= 1.55
        ? 'columnar_cactus'
        : 'fleshy_rosette';
    } else if (activeKingdom === 'tree_bonsai') {
      resolvedSubfamily =
        vfNow.dominantHueCategory === 'violet' && vfNow.upperWidthRatio >= 0.52
          ? 'weeping_wisteria_tree'
          : vfNow.dominantHueCategory === 'green' && vfNow.edgeSpikiness >= 0.34
          ? 'conifer_pine_bonsai'
          : (vfNow.warmOrangeRatio >= 0.22 && vfNow.edgeSpikiness >= 0.36) ||
            (vfNow.dominantHueCategory === 'crimson' && vfNow.edgeSpikiness >= 0.28)
          ? 'palmate_maple_tree'
          : vfNow.dominantHueCategory === 'green' &&
            vfNow.edgeSpikiness < 0.34 &&
            (vfNow.lowerWidthRatio >= 0.36 || bpNow.aspectRatio <= 1.12)
          ? 'weeping_willow_tree'
          : 'cloud_bonsai';
    } else if (activeKingdom === 'herb_fern_plant') {
      resolvedSubfamily =
        vfNow.detectedArchetype === 'mossy_deadwood_trunk'
          ? 'moss_deadwood'
          : vfNow.edgeSpikiness >= 0.36
          ? 'fern_palm_fronds'
          : bpNow.aspectRatio >= 1.65
          ? 'bamboo_segmented'
          : 'caladium_heart_leaves';
    } else if (activeKingdom === 'fungus_mushroom') {
      resolvedSubfamily =
        vfNow.edgeSpikiness >= 0.32
          ? 'lacy_veil_mushroom'
          : hasMulti || vfNow.upperCapIslands >= 2.2
          ? 'mycena_cluster_colony'
          : 'classic_gilled_cap';
    } else if (activeKingdom === 'coral_marine') {
      resolvedSubfamily = hasMulti
        ? 'branching_coral_fingers'
        : bpNow.aspectRatio >= 1.35
        ? 'tubular_siphon_coral'
        : 'sea_anemone_tentacles';
    } else if (activeKingdom === 'carnivorous_trap') {
      resolvedSubfamily =
        bpNow.aspectRatio >= 1.45 ? 'nepenthes_pitchers' : 'venus_jaw_trap';
    } else {
      resolvedSubfamily =
        vfNow.edgeSpikiness >= 0.34 ? 'crystal_prism_geode' : 'biolum_plasma_globes';
    }
  }

  const isDesaturatedHex = (hex?: string): boolean => {
    if (!hex || !/^#[0-9a-f]{6}$/i.test(hex)) return true;
    const r = parseInt(hex.slice(1, 3), 16) / 255;
    const g = parseInt(hex.slice(3, 5), 16) / 255;
    const b = parseInt(hex.slice(5, 7), 16) / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const l = (max + min) / 2;
    const d = max - min;
    const s = max === min ? 0 : l > 0.5 ? d / (2 - max - min) : d / (max + min);
    return s < 0.32 || (l > 0.72 && s < 0.48);
  };

  // Preserve confirmed Step-1 3-tone gradient palette (filtering sky blue on trees) & VLM-chosen colors
  const isValidHex = (h?: string): boolean => Boolean(h && /^#[0-9a-f]{6}$/i.test(h.trim()));
  const useVlmColors = !isLocalFallbackResult && isValidHex(aiParams.colorLeafMain);
  const idColors = confirmedIdentification?.trueColors;
  const routerColors = idBlueprint?.colors;
  const safeIdMain = routerColors?.colorLeafMain || idColors?.foliageOrPetals;

  if (!useVlmColors) {
    aiParams.colorTrunk = (routerColors?.colorTrunk || (idColors && isValidHex(idColors.trunk) ? idColors.trunk : vfNow.colorTrunk)) || aiParams.colorTrunk;
    aiParams.colorLeafMain =
      safeIdMain && isValidHex(safeIdMain)
        ? safeIdMain
        : isDesaturatedHex(vfNow.colorLeafMain) && !isDesaturatedHex(vfNow.colorFlower)
        ? vfNow.colorFlower
        : vfNow.colorLeafMain || aiParams.colorLeafMain;
    aiParams.colorLeafTip =
      (routerColors && isValidHex(routerColors.colorLeafTip) ? routerColors.colorLeafTip : null) ||
      (idColors && isValidHex(idColors.accent) ? idColors.accent : null) ||
      (isDesaturatedHex(vfNow.colorLeafTip) && !isDesaturatedHex(vfNow.colorUpper)
        ? vfNow.colorUpper
        : vfNow.colorLeafTip || aiParams.colorLeafTip);
    aiParams.colorFlower =
      (routerColors && isValidHex(routerColors.colorFlower) ? routerColors.colorFlower : null) ||
      (safeIdMain && isValidHex(safeIdMain) ? safeIdMain : vfNow.colorFlower) ||
      aiParams.colorFlower;
    aiParams.colorAccent =
      (routerColors && isValidHex(routerColors.colorAccent) ? routerColors.colorAccent : null) ||
      (idColors && isValidHex(idColors.accent) ? idColors.accent : vfNow.colorAccent) ||
      aiParams.colorAccent;
  } else {
    aiParams.colorTrunk = isValidHex(aiParams.colorTrunk)
      ? aiParams.colorTrunk
      : routerColors?.colorTrunk || idColors?.trunk || vfNow.colorTrunk;
    aiParams.colorLeafTip = isValidHex(aiParams.colorLeafTip)
      ? aiParams.colorLeafTip
      : routerColors?.colorLeafTip || idColors?.accent || vfNow.colorLeafTip;
    aiParams.colorFlower = isValidHex(aiParams.colorFlower)
      ? aiParams.colorFlower
      : routerColors?.colorFlower || safeIdMain || vfNow.colorFlower;
    aiParams.colorAccent = isValidHex(aiParams.colorAccent)
      ? aiParams.colorAccent
      : routerColors?.colorAccent || idColors?.accent || vfNow.colorAccent;
  }

  // Filter out dull background olive/moss green from accent/palette on non-green floral/xeno/chalice crowns
  const isDullBgGreenHex = (hex?: string): boolean => {
    if (!isValidHex(hex)) return false;
    const h = hex!.replace('#', '');
    const r = parseInt(h.slice(0, 2), 16) || 0;
    const g = parseInt(h.slice(2, 4), 16) || 0;
    const b = parseInt(h.slice(4, 6), 16) || 0;
    return g > r + 8 && g >= b && Math.max(r, g, b) < 130;
  };
  const isWarmOrVividFloralHead =
    (activeKingdom === 'flower' ||
      activeKingdom === 'alien_crystal_xeno' ||
      rawCustomEl.synthesizedHeadTopology === 'revolved_lathe_chalice' ||
      rawCustomEl.canopyElement === 'procedural_lathe_head') &&
    isValidHex(aiParams.colorLeafMain) &&
    !isDullBgGreenHex(aiParams.colorLeafMain);

  if (isWarmOrVividFloralHead && isDullBgGreenHex(aiParams.colorAccent)) {
    aiParams.colorAccent = isValidHex(aiParams.colorLeafTip) && !isDullBgGreenHex(aiParams.colorLeafTip)
      ? aiParams.colorLeafTip
      : shiftHexLightness(aiParams.colorFlower || aiParams.colorLeafMain, 0.22);
  }

  if (Array.isArray(aiParams.multiColorPalette)) {
    const cleanTrunkLow = (aiParams.colorTrunk || '').toLowerCase();
    const cleanedPalette = aiParams.multiColorPalette.filter((hex: string) => {
      if (!isValidHex(hex)) return false;
      const low = hex.trim().toLowerCase();
      if (isWarmOrVividFloralHead && (isDullBgGreenHex(low) || low === cleanTrunkLow)) {
        return false;
      }
      return true;
    });
    aiParams.multiColorPalette = cleanedPalette;
    if (
      rawCustomEl.synthesizedHeadTopology === 'revolved_lathe_chalice' ||
      rawCustomEl.canopyElement === 'procedural_lathe_head' ||
      cleanedPalette.length < 2
    ) {
      aiParams.multiColorEnabled = false;
    }
  }

  if (
    rawCustomEl.stemStructure === 'baobab_pachycaul_bottle' &&
    (rawCustomEl.synthesizedHeadTopology === 'revolved_lathe_chalice' ||
      rawCustomEl.canopyElement === 'procedural_lathe_head')
  ) {
    const hVal = Math.max(2.6, Number(aiParams.height || 4.1));
    aiParams.radius = Math.min(Number(aiParams.radius || 0.36), Math.max(0.28, hVal * 0.11));
    if (aiParams.barkType === 'ancient_crag_oak') {
      aiParams.barkType = 'deep_fissured';
    }
    if (rawCustomEl.surfaceElement === 'fleshy_tubercles_warts') {
      rawCustomEl.surfaceElement = 'smooth_striated';
    }
  }

  // Filter sky-blue tint out of tree_bonsai leaf/flower colors while preserving 3-tone gradient
  if (activeKingdom === 'tree_bonsai' && isValidHex(aiParams.colorLeafMain)) {
    const ch = aiParams.colorLeafMain.replace('#', '');
    const cr = parseInt(ch.slice(0, 2), 16) || 0;
    const cg = parseInt(ch.slice(2, 4), 16) || 0;
    const cb = parseInt(ch.slice(4, 6), 16) || 0;
    if (cb > cr + 25 && cb > cg + 10) {
      const pinkFallback =
        (routerColors && isValidHex(routerColors.colorLeafMain) ? routerColors.colorLeafMain : null) ||
        (isValidHex(aiParams.colorAccent) ? aiParams.colorAccent : null) ||
        (idColors && isValidHex(idColors.accent) ? idColors.accent : null) ||
        '#c96f98';
      const tipTone = shiftHexLightness(pinkFallback, 0.16);
      aiParams.colorLeafMain = pinkFallback;
      aiParams.colorFlower = shiftHexLightness(pinkFallback, 0.06);
      aiParams.colorLeafTip = tipTone;
      aiParams.colorAccent = shiftHexLightness(tipTone, 0.08);
      aiParams.foliageType = 'blossom_clusters';
    }
  }

  if (!isLocalFallbackResult) {
    sanitizeSynthesizedPartsAndShaders(rawCustomEl, aiParams, vfNow, kMeta);
  }

  const allKnownCanopies = new Set<string>([
    ...BOTANICAL_KINGDOM_LIST.flatMap((k) => k.allowedCanopies),
    'procedural_lathe_head',
    'custom_spline_leaf_crown',
    'photo_sculpted_reconstruction',
  ]);
  const allKnownStems = new Set<string>([
    ...BOTANICAL_KINGDOM_LIST.flatMap((k) => k.allowedStems),
    'segmented_siphon_tubes',
  ]);
  const hasValidAiParts =
    !isPlaceholderAiResult &&
    typeof rawCustomEl.canopyElement === 'string' &&
    allKnownCanopies.has(rawCustomEl.canopyElement) &&
    typeof rawCustomEl.stemStructure === 'string' &&
    allKnownStems.has(rawCustomEl.stemStructure);

  const isFromUniversalRouter = Boolean(
    res._fromUniversalRouter ||
      String(payload.providerUsed || '').includes('Router Universal')
  );

  // Only overwrite VLM anatomy with the deterministic template when the VLM did NOT return valid parts (or when running offline fallback),
  // and NEVER overwrite an already-mapped Universal Router Paso 1->2 payload!
  const shouldApplyHierarchicalBlueprint =
    !isFromUniversalRouter &&
    (isLocalFallbackResult || !hasValidAiParts);

  if (isFromUniversalRouter && !res.recommendedBase) {
    res.recommendedBase = kMeta.defaultBase;
  }

  if (shouldApplyHierarchicalBlueprint) {
    // Clean any synthesized bubble/chalice overrides before applying the Kingdom->Subfamily blueprint
    rawCustomEl.synthesizedHeadTopology = 'none';
    rawCustomEl.synthesizedTipPrimitive = 'none';
    rawCustomEl.synthesizedBasalFoliage = 'none';
    rawCustomEl.hangingElement = 'none';
    res.recommendedBase = kMeta.defaultBase;

    switch (`${activeKingdom}::${resolvedSubfamily}`) {
      // 1. FLOWER / INFLORESCENCE
      case 'flower::solitary_corolla':
        res.identifiedName = 'Corola Floral / Loto de Cáliz Abierto';
        res.scientificName = 'Nelumbo magnoliaeflora';
        rawCustomEl.stemStructure = 'swollen_ovary_calyx_stem';
        rawCustomEl.canopyElement = 'lotus_magnolia_corolla_crown';
        rawCustomEl.surfaceElement = 'smooth_striated';
        rawCustomEl.synthesizedBasalFoliage = 'broad_rosette_leaves';
        rawCustomEl.lobeCount = Math.max(6, bpNow.lobeCount || 8);
        rawCustomEl.petalOpenness = 0.76;
        aiParams.barkType = 'smooth_ash';
        aiParams.tonalMode = 'picotee_rimmed_petal';
        break;
      case 'flower::heliconia_candelabra':
        res.identifiedName = 'Heliconia Péndula / Candelabro Tropical';
        res.scientificName = 'Heliconia rostrata';
        rawCustomEl.stemStructure = 'herbaceous_curved_stalk';
        rawCustomEl.canopyElement = 'heliconia_bract_candelabra';
        rawCustomEl.surfaceElement = 'smooth_striated';
        rawCustomEl.synthesizedBasalFoliage = 'broad_rosette_leaves';
        rawCustomEl.petalOpenness = 0.68;
        aiParams.barkType = 'smooth_ash';
        aiParams.tonalMode = 'picotee_rimmed_petal';
        if (isDesaturatedHex(aiParams.colorTrunk)) aiParams.colorTrunk = '#2e6f21';
        if (isDesaturatedHex(aiParams.colorLeafMain)) aiParams.colorLeafMain = '#dc2626';
        if (isDesaturatedHex(aiParams.colorLeafTip)) aiParams.colorLeafTip = '#facc15';
        if (isDesaturatedHex(aiParams.colorFlower)) aiParams.colorFlower = '#ef4444';
        if (isDesaturatedHex(aiParams.colorAccent)) aiParams.colorAccent = '#84cc16';
        break;
      case 'flower::orchid_zygomorphic':
        res.identifiedName = 'Orquídea Moteada de Labelo Simétrico';
        res.scientificName = 'Phalaenopsis maculata';
        rawCustomEl.stemStructure = 'herbaceous_curved_stalk';
        rawCustomEl.canopyElement = 'spotted_orchid_labellum_corolla';
        rawCustomEl.surfaceElement = 'smooth_striated';
        rawCustomEl.synthesizedBasalFoliage = 'broad_rosette_leaves';
        rawCustomEl.petalOpenness = 0.88;
        rawCustomEl.stemCount = 1;
        rawCustomEl.lobeCount = 5;
        aiParams.barkType = 'smooth_ash';
        aiParams.tonalMode = 'spotted_orchid_mottled';
        aiParams.height = 1.15;
        aiParams.radius = 0.055;
        break;
      case 'flower::spherical_umbel':
        res.identifiedName = 'Umbela Esférica Radial (Allium / Diente de León)';
        res.scientificName = 'Allium sphaerocephalon';
        rawCustomEl.stemStructure = 'herbaceous_curved_stalk';
        rawCustomEl.canopyElement = 'spherical_bubble_umbel';
        rawCustomEl.surfaceElement = 'smooth_striated';
        rawCustomEl.synthesizedHeadTopology = 'spherical_umbel_rays';
        rawCustomEl.synthesizedTipPrimitive = 'iridescent_bubble';
        rawCustomEl.synthesizedBasalFoliage = 'long_grass_blades';
        aiParams.barkType = 'smooth_ash';
        aiParams.tonalMode = 'natural_botanical';
        break;
      case 'flower::conical_spike':
        res.identifiedName = 'Tritoma / Antorcha Escamosa (Kniphofia)';
        res.scientificName = 'Kniphofia uvaria';
        rawCustomEl.stemStructure = 'multi_stalk_umbel_colony';
        rawCustomEl.canopyElement = 'conical_floral_spike';
        rawCustomEl.surfaceElement = 'smooth_striated';
        rawCustomEl.synthesizedBasalFoliage = 'long_grass_blades';
        rawCustomEl.stemCount = Math.max(1, Math.min(6, bpNow.maxBranchColumns || 3));
        aiParams.barkType = 'smooth_ash';
        aiParams.tonalMode = 'natural_botanical';
        break;
      case 'flower::protea_crown':
        res.identifiedName = 'Protea Rey de Corona Escultórica';
        res.scientificName = 'Protea cynaroides';
        rawCustomEl.stemStructure = 'herbaceous_curved_stalk';
        rawCustomEl.canopyElement = 'king_protea_crown';
        rawCustomEl.surfaceElement = 'smooth_striated';
        aiParams.barkType = 'smooth_ash';
        aiParams.tonalMode = 'picotee_rimmed_petal';
        break;
      case 'flower::hanging_bell_raceme':
        res.identifiedName = 'Racimo Floral de Campánulas Péndulas';
        res.scientificName = 'Campanula pendula';
        rawCustomEl.stemStructure = 'herbaceous_curved_stalk';
        rawCustomEl.canopyElement = 'hanging_bell_cluster';
        rawCustomEl.surfaceElement = 'smooth_striated';
        rawCustomEl.synthesizedTipPrimitive = 'cupped_bell_calyx';
        rawCustomEl.synthesizedBasalFoliage = 'broad_rosette_leaves';
        aiParams.barkType = 'smooth_ash';
        aiParams.tonalMode = 'picotee_rimmed_petal';
        break;

      // 2. SUCCULENT / CAUDEX / CACTUS
      case 'succulent_cactus::caudex_rosette_tree':
        res.identifiedName = 'Árbol Caudex Suculento de Rosetas Lavanda';
        res.scientificName = 'Graptopetalum caudiciforme';
        rawCustomEl.stemStructure = 'caudex_rosette_branch_tree';
        rawCustomEl.canopyElement = 'succulent_fleshy_rosettes';
        rawCustomEl.surfaceElement = 'smooth_striated';
        rawCustomEl.stemCount = 6;
        rawCustomEl.lobeCount = 12;
        rawCustomEl.petalOpenness = 0.76;
        aiParams.barkType = 'cork_oak_quercus';
        aiParams.tonalMode = 'velvet_spore_dust';
        break;
      case 'succulent_cactus::fleshy_rosette':
        res.identifiedName =
          vfNow.capSpotVariance >= 0.24
            ? 'Suculenta Dálmata Rosa Moteada'
            : 'Roseta Suculenta Echeveria Carnosa';
        res.scientificName =
          vfNow.capSpotVariance >= 0.24 ? 'Echeveria maculata rosea' : 'Echeveria elegans';
        rawCustomEl.stemStructure = 'rosette_cluster';
        rawCustomEl.canopyElement = 'succulent_fleshy_rosettes';
        rawCustomEl.surfaceElement = 'smooth_striated';
        rawCustomEl.lobeCount = 12;
        aiParams.barkType = 'cork_oak_quercus';
        aiParams.tonalMode =
          vfNow.capSpotVariance >= 0.24 ? 'dalmatian_ink_splatter' : 'velvet_spore_dust';
        break;
      case 'succulent_cactus::horned_agave_aloe':
        if (bpNow.aspectRatio >= 1.2) {
          res.identifiedName = 'Agave en Floración';
          res.scientificName = 'Agave americana';
          rawCustomEl.stemStructure = 'herbaceous_curved_stalk';
          rawCustomEl.canopyElement = 'conical_floral_spike';
          rawCustomEl.surfaceElement = 'smooth_striated';
          rawCustomEl.synthesizedTipPrimitive = 'micro_floret_star';
          rawCustomEl.synthesizedBasalFoliage = 'spiny_succulent_claws';
          rawCustomEl.stemCount = 1;
          rawCustomEl.basalLeafCount = 24;
          rawCustomEl.basalLeafLength = 1.05;
          aiParams.barkType = 'smooth_ash';
          aiParams.tonalMode = 'natural_botanical';
          aiParams.colorLeafMain = '#5c7b77';
          aiParams.colorLeafTip = '#809f9b';
          aiParams.colorFlower = '#e5ba18';
          aiParams.colorAccent = '#f9ce2c';
        } else {
          res.identifiedName = 'Roseta Suculenta de Cuernos Espirales';
          res.scientificName = 'Echeveria cornuta';
          rawCustomEl.stemStructure = 'rosette_cluster';
          rawCustomEl.canopyElement = 'curled_horn_rosette';
          rawCustomEl.surfaceElement = 'armored_dragon_scales';
          aiParams.barkType = 'cork_oak_quercus';
          aiParams.tonalMode = 'obsidian_gold_ember_rim';
        }
        break;
      case 'succulent_cactus::columnar_cactus':
        res.identifiedName = 'Cactus Columnar Acanalado de Espinas';
        res.scientificName = 'Carnegiea echinata';
        rawCustomEl.stemStructure = 'thorny_horn_crown';
        rawCustomEl.canopyElement = 'thorn_spur_clusters';
        rawCustomEl.surfaceElement = 'cactus_areole_spine_bursts';
        aiParams.barkType = 'cactus_ribs';
        aiParams.tonalMode = 'natural_botanical';
        break;
      case 'succulent_cactus::globular_dragon_orb':
        res.identifiedName = 'Cactus Globular / Orbe Espinoso';
        res.scientificName = 'Echinocactus grusonii';
        rawCustomEl.stemStructure = 'scaled_armored_caudex';
        rawCustomEl.canopyElement = 'spiny_crater_dragon_orb';
        rawCustomEl.surfaceElement = 'cactus_areole_spine_bursts';
        aiParams.barkType = 'cactus_ribs';
        aiParams.tonalMode = 'natural_botanical';
        break;

      // 3. TREE / BONSAI
      case 'tree_bonsai::cloud_bonsai': {
        res.identifiedName = 'Bonsái de Ébano Acanalado y Copas de Nubes';
        res.scientificName = 'Ebenus tortuosa bonsai';
        rawCustomEl.stemStructure = 'ebony_fluted_bonsai_arch';
        rawCustomEl.canopyElement = 'cloud_bonsai_pads';
        rawCustomEl.surfaceElement = 'braided_vines';
        // Si la foto es vertical (H/W >= 1.25), compacta la apertura horizontal de las ramas
        rawCustomEl.branchSpread = bpNow.aspectRatio >= 1.25 ? 0.66 : 0.84;
        aiParams.barkType = 'twisted_juniper_fibers';
        aiParams.tonalMode = 'natural_botanical';
        aiParams.leafScale = 1.28;
        if (
          vfNow.dominantHueCategory === 'crimson' ||
          vfNow.dominantHueCategory === 'golden' ||
          vfNow.warmOrangeRatio >= 0.12
        ) {
          aiParams.foliageType = 'broadleaf_palmate';
          rawCustomEl.lobeCount = 5;
        } else if (vfNow.dominantHueCategory === 'green' && vfNow.edgeSpikiness >= 0.32) {
          aiParams.foliageType = 'needles_fascicle';
        } else if (vfNow.dominantHueCategory === 'green' && vfNow.lowerWidthRatio >= 0.34) {
          aiParams.foliageType = 'weeping_strands';
        } else {
          aiParams.foliageType = 'broadleaf_ovate';
        }
        break;
      }
      case 'tree_bonsai::conifer_pine_bonsai':
        res.identifiedName = 'Bonsái de Pino / Enebro sobre Roca';
        res.scientificName = 'Juniperus chinensis bonsai';
        rawCustomEl.stemStructure = 'ebony_fluted_bonsai_arch';
        rawCustomEl.canopyElement = 'conifer_needle_brushes';
        rawCustomEl.surfaceElement = 'moss_lichen_bark';
        aiParams.barkType = 'gnarled_olive_burl';
        aiParams.tonalMode = 'natural_botanical';
        aiParams.foliageType = 'needles_fascicle';
        break;
      case 'tree_bonsai::palmate_maple_tree':
        res.identifiedName = 'Bonsái de Arce Japonés Palmeado (Acer palmatum)';
        res.scientificName = 'Acer palmatum autumnale';
        rawCustomEl.stemStructure = 'gnarled_bonsai';
        rawCustomEl.canopyElement = 'palmate_maple_star_leaves';
        rawCustomEl.surfaceElement = 'moss_lichen_bark';
        rawCustomEl.lobeCount = 7;
        aiParams.barkType = 'fissured';
        aiParams.tonalMode = 'natural_botanical';
        aiParams.foliageType = 'broadleaf_palmate';
        break;
      case 'tree_bonsai::flowering_canopy_tree':
        res.identifiedName = 'Árbol Monumental en Floración';
        res.scientificName = 'Jacaranda / Tabebuia florens';
        rawCustomEl.stemStructure = 'sympodial_tree';
        rawCustomEl.canopyElement = 'cloud_bonsai_pads';
        rawCustomEl.surfaceElement = 'moss_lichen_bark';
        rawCustomEl.hangingElement = 'none';
        rawCustomEl.branchDroop = 0.14;
        aiParams.barkType = 'mossy_deadwood';
        aiParams.tonalMode = 'natural_botanical';
        aiParams.foliageType = 'blossom_clusters';
        // Si las flores violetas/rosas quedaron en colorLeafTip, pasarlas a colorFlower y colorLeafMain
        if (aiParams.colorLeafTip && aiParams.colorLeafTip !== '#65a30d') {
          aiParams.colorFlower = aiParams.colorLeafTip;
          aiParams.colorLeafMain = aiParams.colorLeafTip;
        }
        break;
      case 'tree_bonsai::weeping_wisteria_tree':
        res.identifiedName = 'Bonsái de Glicinia / Wisteria en Cascada';
        res.scientificName = 'Wisteria floribunda rosea';
        rawCustomEl.stemStructure = 'weeping_willow';
        rawCustomEl.canopyElement = 'hanging_bell_cluster';
        rawCustomEl.surfaceElement = 'smooth_striated';
        rawCustomEl.hangingElement = 'weeping_filaments';
        rawCustomEl.synthesizedTipPrimitive = 'cupped_bell_calyx';
        rawCustomEl.filamentCount = 26;
        rawCustomEl.filamentLength = 1.4;
        rawCustomEl.branchDroop = 0.62;
        aiParams.barkType = 'fissured';
        aiParams.tonalMode = 'picotee_rimmed_petal';
        aiParams.foliageType = 'blossom_clusters';
        break;
      case 'tree_bonsai::weeping_willow_tree':
        res.identifiedName = 'Sauce Llorón Bonsái en Cascada';
        res.scientificName = 'Salix babylonica bonsai';
        rawCustomEl.stemStructure = 'weeping_willow';
        rawCustomEl.canopyElement = 'cloud_bonsai_pads';
        rawCustomEl.surfaceElement = 'smooth_striated';
        rawCustomEl.hangingElement = 'weeping_filaments';
        rawCustomEl.filamentCount = 26;
        rawCustomEl.branchDroop = 0.65;
        aiParams.barkType = 'fissured';
        aiParams.tonalMode = 'natural_botanical';
        aiParams.foliageType = 'weeping_strands';
        break;
      case 'tree_bonsai::baobab_drago_tree':
        res.identifiedName = 'Árbol Pachycaul Baobab / Drago Escultórico';
        res.scientificName = 'Adansonia dracaena';
        rawCustomEl.stemStructure = 'baobab_pachycaul_bottle';
        rawCustomEl.canopyElement = 'cloud_bonsai_pads';
        rawCustomEl.surfaceElement = 'smooth_striated';
        aiParams.barkType = 'cork_oak_quercus';
        aiParams.tonalMode = 'natural_botanical';
        break;
      case 'tree_bonsai::prehistoric_lepidodendron':
        res.identifiedName = 'Lepidodendron Carbonífero (Árbol Escama)';
        res.scientificName = 'Lepidodendron aculeatum';
        rawCustomEl.stemStructure = 'lepidodendron_scale_pillar';
        rawCustomEl.canopyElement = 'prehistoric_strap_cycad_crown';
        rawCustomEl.surfaceElement = 'rhomboid_pinecone_scales';
        rawCustomEl.hangingElement = 'hanging_pods_berries';
        rawCustomEl.stemCount = 3;
        rawCustomEl.leafSerration = 0.78;
        rawCustomEl.petalOpenness = 0.35;
        aiParams.barkType = 'sequoia_ridge';
        aiParams.tonalMode = 'natural_botanical';
        aiParams.ecosystemBase = 'mossy_forest_floor';
        break;
      case 'tree_bonsai::prehistoric_cycad_bennett':
        res.identifiedName = 'Williamsonia / Cícada Acorazada Mesozoica';
        res.scientificName = 'Williamsonia gigas';
        rawCustomEl.stemStructure = 'scaled_armored_caudex';
        rawCustomEl.canopyElement = 'prehistoric_strap_cycad_crown';
        rawCustomEl.surfaceElement = 'armored_dragon_scales';
        rawCustomEl.lobeCount = 5;
        rawCustomEl.petalOpenness = 0.7;
        rawCustomEl.cupDepth = 0.45;
        aiParams.barkType = 'dragon_bark';
        aiParams.tonalMode = 'tri_tone_xenogradient';
        break;

      // 4. HERB / FERN / FOLIAGE PLANT
      case 'herb_fern_plant::caladium_heart_leaves':
        res.identifiedName = 'Caladium Acorazonado de Nervaduras Vivas';
        res.scientificName = 'Caladium bicolor';
        rawCustomEl.stemStructure = 'herbaceous_curved_stalk';
        rawCustomEl.canopyElement = 'caladium_heart_leaf_cluster';
        rawCustomEl.surfaceElement = 'smooth_striated';
        aiParams.barkType = 'smooth_ash';
        aiParams.tonalMode = 'caladium_neon_vein';
        break;
      case 'herb_fern_plant::monstera_fenestrated':
        res.identifiedName = 'Monstera Tropical de Hojas Fenestradas';
        res.scientificName = 'Monstera deliciosa';
        rawCustomEl.stemStructure = 'creeping_rhizome_runners';
        rawCustomEl.canopyElement = 'fenestrated_monstera_leaves';
        rawCustomEl.surfaceElement = 'smooth_striated';
        aiParams.barkType = 'smooth_ash';
        aiParams.tonalMode = 'natural_botanical';
        break;
      case 'herb_fern_plant::fern_palm_fronds':
        res.identifiedName = 'Helecho / Palmera de Corona Pinnada';
        res.scientificName = 'Cyathea pinnata';
        rawCustomEl.stemStructure = 'scaled_armored_caudex';
        rawCustomEl.canopyElement = 'pinnate_fern_palm_fronds';
        rawCustomEl.surfaceElement = 'rhomboid_pinecone_scales';
        aiParams.barkType = 'pine_plates';
        aiParams.tonalMode = 'natural_botanical';
        break;
      case 'herb_fern_plant::bamboo_segmented':
        res.identifiedName = 'Bambú Segmentado de Penachos Lanceolados';
        res.scientificName = 'Phyllostachys aurea';
        rawCustomEl.stemStructure = 'segmented_bamboo_equisetum';
        rawCustomEl.canopyElement = 'stem_hugging_leaves';
        rawCustomEl.surfaceElement = 'smooth_striated';
        aiParams.barkType = 'smooth_ash';
        aiParams.tonalMode = 'natural_botanical';
        break;
      case 'herb_fern_plant::moss_deadwood':
        res.identifiedName = 'Tronco Serpentino con Manto de Musgo Briófito';
        res.scientificName = 'Bryophyta lignicola';
        rawCustomEl.stemStructure = 'serpentine_mossy_deadwood';
        rawCustomEl.canopyElement = 'moss_velvet_mantle';
        rawCustomEl.surfaceElement = 'moss_lichen_bark';
        rawCustomEl.synthesizedTipPrimitive = 'bryophyte_moss_pad';
        aiParams.barkType = 'mossy_deadwood';
        aiParams.tonalMode = 'natural_botanical';
        break;
      case 'herb_fern_plant::prehistoric_calamites_equisetum':
        res.identifiedName = 'Calamites / Equiseto Arborescente Carbonífero';
        res.scientificName = 'Calamites striata';
        rawCustomEl.stemStructure = 'segmented_bamboo_equisetum';
        rawCustomEl.canopyElement = 'whorled_calamites_plumes';
        rawCustomEl.surfaceElement = 'smooth_striated';
        rawCustomEl.padLayers = 5;
        rawCustomEl.spiralArms = 5;
        aiParams.barkType = 'bamboo_culm';
        aiParams.tonalMode = 'natural_botanical';
        aiParams.ecosystemBase = 'mossy_forest_floor';
        break;
      case 'herb_fern_plant::prehistoric_pioneer_monolith':
        res.identifiedName = 'Monolito Devónico Prototaxites / Pionera Cooksonia';
        res.scientificName = 'Prototaxites loganii';
        rawCustomEl.stemStructure = 'prehistoric_monolith_spire';
        rawCustomEl.canopyElement = 'moss_velvet_mantle';
        rawCustomEl.surfaceElement = 'moss_lichen_bark';
        rawCustomEl.stemCount = 1;
        aiParams.barkType = 'lichen_stone';
        aiParams.tonalMode = 'mineral_sandstone_strata';
        aiParams.leafScale = 0.42;
        break;

      // 5. FUNGUS / MUSHROOM
      case 'fungus_mushroom::classic_gilled_cap':
        res.identifiedName = 'Seta de Sombrero Acampanado y Láminas Radiales';
        res.scientificName = 'Amanita silvatica';
        rawCustomEl.stemStructure = 'herbaceous_curved_stalk';
        rawCustomEl.canopyElement = 'custom_fungi_cap';
        rawCustomEl.surfaceElement = 'smooth_striated';
        aiParams.barkType = 'smooth_ash';
        aiParams.tonalMode = (vfNow.translucencyScore ?? 0) >= 0.45 ? 'biolum_translucent_fungi' : 'freckled_polka_spots';
        if ((vfNow.translucencyScore ?? 0) >= 0.45) {
          aiParams.translucency = vfNow.translucencyScore;
          aiParams.refractionIOR = 1.38;
          aiParams.subsurfaceThickness = 0.85;
          aiParams.wetnessGloss = 0.78;
        }
        break;
      case 'fungus_mushroom::mycena_cluster_colony': {
        res.identifiedName = 'Colonia de Setas / Micenas en Racimo';
        res.scientificName = 'Mycena chlorophos';
        rawCustomEl.stemStructure = 'multi_stalk_umbel_colony';
        rawCustomEl.canopyElement = 'custom_fungi_cap';
        rawCustomEl.surfaceElement = 'smooth_striated';
        rawCustomEl.stemCount = Math.max(3, Math.min(8, (bpNow.maxBranchColumns || 3) + 2));
        aiParams.barkType = 'smooth_ash';
        const multiCol = vfNow.isMultiColorSpecimen && (vfNow.extractedMultiPalette?.length ?? 0) >= 2;
        if (multiCol) {
          aiParams.multiColorEnabled = true;
          aiParams.multiColorPalette = vfNow.extractedMultiPalette;
          aiParams.multiColorVariation = 0.35;
        }
        const wantsTranslucent =
          (vfNow.translucencyScore ?? 0) >= 0.42 ||
          /transl[uú]cid|cristal|vidrio|gelatin|transparente|biolumin/.test(userNotes.toLowerCase());
        if (wantsTranslucent) {
          aiParams.translucency = Math.max(0.62, Math.min(0.88, vfNow.translucencyScore ?? 0.72));
          aiParams.refractionIOR = 1.38;
          aiParams.subsurfaceThickness = 0.85;
          aiParams.wetnessGloss = 0.78;
          aiParams.tonalMode = 'biolum_translucent_fungi';
        } else {
          aiParams.tonalMode = 'velvet_spore_dust';
        }
        if (vfNow.capSpotVariance < 0.24) {
          rawCustomEl.capSpotDensity = 0.0;
        }
        break;
      }
      case 'fungus_mushroom::lacy_veil_mushroom':
        res.identifiedName = 'Seta Imperial de Velo de Encaje y Púas';
        res.scientificName = 'Phallus indusiatus';
        rawCustomEl.stemStructure = 'multi_stalk_umbel_colony';
        rawCustomEl.canopyElement = 'lacy_veil_spiked_mushroom';
        rawCustomEl.surfaceElement = 'smooth_striated';
        rawCustomEl.synthesizedTipPrimitive = 'spotted_spore_dome';
        aiParams.barkType = 'smooth_ash';
        aiParams.tonalMode = 'freckled_polka_spots';
        break;
      case 'fungus_mushroom::tiered_pagoda_mushroom':
        res.identifiedName = 'Seta Pagoda Estratificada en Pisos';
        res.scientificName = 'Podoserpula miranda';
        rawCustomEl.stemStructure = 'multi_stalk_umbel_colony';
        rawCustomEl.canopyElement = 'terraced_pagoda_caps';
        rawCustomEl.surfaceElement = 'smooth_striated';
        aiParams.barkType = 'smooth_ash';
        aiParams.tonalMode = 'velvet_spore_dust';
        break;

      // 6. CORAL / MARINE
      case 'coral_marine::branching_coral_fingers':
        res.identifiedName = 'Coral Ramificado de Arrecife (Acropora / Clavaria)';
        res.scientificName = 'Acropora cervicornis';
        rawCustomEl.stemStructure = 'dichotomous_dragon_tree';
        rawCustomEl.canopyElement = 'coral_clavaria_fingers';
        rawCustomEl.surfaceElement = 'biolum_nodule_pustules';
        aiParams.barkType = 'smooth_ash';
        aiParams.tonalMode = 'natural_botanical';
        break;
      case 'coral_marine::tubular_siphon_coral':
        res.identifiedName = 'Colonia de Coral Tubular / Esponja de Sifones';
        res.scientificName = 'Aplysina fistularis';
        rawCustomEl.stemStructure = 'segmented_siphon_tubes';
        rawCustomEl.canopyElement = 'perforated_blossom_urn';
        rawCustomEl.surfaceElement = 'biolum_nodule_pustules';
        aiParams.barkType = 'smooth_ash';
        aiParams.tonalMode = 'natural_botanical';
        break;
      case 'coral_marine::sea_anemone_tentacles':
        res.identifiedName = 'Anémona Marina de Tentáculos Radiales';
        res.scientificName = 'Actinia equina';
        rawCustomEl.stemStructure = 'scaled_armored_caudex';
        rawCustomEl.canopyElement = 'crater_tentacle_anemone';
        rawCustomEl.surfaceElement = 'fleshy_tubercles_warts';
        aiParams.barkType = 'smooth_ash';
        aiParams.tonalMode = 'bioluminescent_abyss';
        break;

      // 7. CARNIVOROUS TRAP
      case 'carnivorous_trap::venus_jaw_trap':
        res.identifiedName = 'Venus Atrapamoscas de Fauces Dentadas';
        res.scientificName = 'Dionaea muscipula';
        rawCustomEl.stemStructure = 'herbaceous_curved_stalk';
        rawCustomEl.canopyElement = 'toothed_venus_jaw_trap';
        rawCustomEl.surfaceElement = 'smooth_striated';
        rawCustomEl.synthesizedBasalFoliage = 'broad_rosette_leaves';
        aiParams.barkType = 'smooth_ash';
        aiParams.tonalMode = 'natural_botanical';
        break;
      case 'carnivorous_trap::nepenthes_pitchers':
        res.identifiedName = 'Planta Carnívora de Jarras Colgantes (Nepenthes)';
        res.scientificName = 'Nepenthes rajah';
        rawCustomEl.stemStructure = 'spiral_volute_vine';
        rawCustomEl.canopyElement = 'carnivorous_nepenthes_pitchers';
        rawCustomEl.surfaceElement = 'smooth_striated';
        aiParams.barkType = 'smooth_ash';
        aiParams.tonalMode = 'spotted_orchid_mottled';
        break;
      case 'carnivorous_trap::sundew_tentacles':
        res.identifiedName = 'Drosera de Tentáculos Glandulares de Rocío';
        res.scientificName = 'Drosera capensis';
        rawCustomEl.stemStructure = 'rosette_cluster';
        rawCustomEl.canopyElement = 'crater_tentacle_anemone';
        rawCustomEl.surfaceElement = 'smooth_striated';
        rawCustomEl.synthesizedTipPrimitive = 'dewy_droplet';
        aiParams.barkType = 'smooth_ash';
        aiParams.tonalMode = 'picotee_rimmed_petal';
        break;

      // 8. ALIEN / CRYSTAL / XENO
      case 'alien_crystal_xeno::crystal_prism_geode':
        res.identifiedName = 'Geoda Botánica de Prismas de Cristal';
        res.scientificName = 'Crystallaria prismatica';
        rawCustomEl.stemStructure = 'thorny_horn_crown';
        rawCustomEl.canopyElement = 'crystal_prism_crown';
        rawCustomEl.surfaceElement = 'armored_dragon_scales';
        aiParams.barkType = 'smooth_ash';
        aiParams.tonalMode = 'nebula_biolum_crystal';
        break;
      case 'alien_crystal_xeno::biolum_plasma_globes':
        res.identifiedName = 'Flora Abisal de Orbes Bioluminiscentes';
        res.scientificName = 'Luminescens abyssalis';
        rawCustomEl.stemStructure = 'scifi_tendril_cradle';
        rawCustomEl.canopyElement = 'scifi_biolum_plasma_globes';
        rawCustomEl.surfaceElement = 'biolum_nodule_pustules';
        aiParams.barkType = 'smooth_ash';
        aiParams.tonalMode = 'bioluminescent_abyss';
        break;
      default:
        res.identifiedName = res.identifiedName || `${kMeta.shortLabel} (${resolvedSubfamily})`;
        rawCustomEl.stemStructure = kMeta.defaultStem;
        rawCustomEl.canopyElement = kMeta.defaultCanopy;
        aiParams.barkType = kMeta.defaultBark;
        aiParams.tonalMode = 'natural_botanical';
        break;
    }

    res.reasoningSummary = `1º Clasificación Primaria: ${kMeta.icon} ${kMeta.label} → 2º Subtipo: ${resolvedSubfamily}. ${stage1.reason}`;

    // Overlay universal anatomical router from confirmed Step-1 SpeciesIdentificationPass
    if (confirmedIdentification && idBlueprint && !hasExplicitSubTag) {
      res.identifiedName = confirmedIdentification.speciesCommon || res.identifiedName;
      res.scientificName = confirmedIdentification.scientificName || res.scientificName;
      if (
        confirmedIdentification.trunkShape === 'bottle_swollen' ||
        confirmedIdentification.trunkShape === 'rosette_no_trunk' ||
        confirmedIdentification.trunkShape === 'vine_spiral' ||
        confirmedIdentification.isWeeping ||
        confirmedIdentification.canopyType === 'unique_shape' ||
        Boolean(idBlueprint.matchedLibraryPartName)
      ) {
        rawCustomEl.stemStructure = idBlueprint.stemStructure as any;
        rawCustomEl.canopyElement = idBlueprint.canopyElement as any;
        rawCustomEl.surfaceElement = idBlueprint.surfaceElement as any;
        rawCustomEl.hangingElement = idBlueprint.hangingElement as any;
        aiParams.barkType = idBlueprint.barkType;
        aiParams.tonalMode = idBlueprint.tonalMode;
        aiParams.foliageType = idBlueprint.foliageType;
        aiParams.radius = idBlueprint.radius;
        if (
          confirmedIdentification.canopyType === 'unique_shape' &&
          confirmedIdentification.kingdom !== 'tree_bonsai'
        ) {
          rawCustomEl.synthesizedHeadTopology = 'revolved_lathe_chalice';
        }
      }
      res.reasoningSummary = `Paso 1 (${confirmedIdentification.speciesCommon}) → Router Universal (${rawCustomEl.stemStructure} + ${rawCustomEl.canopyElement}${idBlueprint.matchedLibraryPartName ? ` · Biblioteca: ${idBlueprint.matchedLibraryPartName}` : ''}).`;
    }
  }

  // Safety guard: trees/bonsais should never keep procedural_lathe_head chalices or spotted_orchid shader
  if (activeKingdom === 'tree_bonsai') {
    if (rawCustomEl.canopyElement === 'procedural_lathe_head') {
      rawCustomEl.canopyElement = 'cloud_bonsai_pads';
      rawCustomEl.synthesizedHeadTopology = 'none';
    }
    if (aiParams.tonalMode === 'spotted_orchid_mottled') {
      aiParams.tonalMode = 'natural_botanical';
    }
  }

  sanitizeSynthesizedPartsAndShaders(rawCustomEl, aiParams, vfNow, kMeta);

  const customElId = `el_ai_${Date.now()}_${Math.floor(Math.random() * 900 + 100)}`;
  const customPresetId = `ai_species_${Date.now()}_${Math.floor(Math.random() * 900 + 100)}`;

  const baseElement: CustomBotanicalElement = upgradeSynthesizedCustomElement({
    ...DEFAULT_CUSTOM_ELEMENT,
    ...rawCustomEl,
    id: customElId,
    name: res.identifiedName || 'Elemento Botánico IA',
    scientificName: res.scientificName || 'Botanica composita sp.',
    description:
      res.reasoningSummary ||
      'Elemento 3D generado en modo híbrido: esqueleto botánico IA + envolvente 3D y mapa cromático real de la foto.',
    createdAt: Date.now(),
    photoSculptData: {
      ...prepared.photoSculptData,
      photoEnvelopeStrength: reconstructFromPhoto ? 0.78 : 0.0,
    },
  });

  // Guard against false-positive hanging filaments on non-weeping bonsai/trees/flowers/succulents
  // Check only the species name + user notes + explicit weeping/vine/aerial-root stem structures
  const nameAndNotes = `${res.identifiedName || ''} ${res.scientificName || ''} ${userNotes || ''}`.toLowerCase();
  const allowsHangingFilaments =
    prepared.visionFeatures.detectedArchetype === 'weeping_tree' ||
    prepared.visionFeatures.detectedArchetype === 'spiral_volute_vine' ||
    baseElement.stemStructure === 'weeping_willow' ||
    baseElement.stemStructure === 'strangler_root_cage' ||
    baseElement.stemStructure === 'spiral_volute_vine' ||
    baseElement.canopyElement === 'lacy_veil_spiked_mushroom' ||
    baseElement.canopyElement === 'carnivorous_nepenthes_pitchers' ||
    /llor[oó]n|weeping|wisteria|glicinia|banyan|ficus|ra[ií]ces a[eé]reas|aerial root|zarcill|tendril|musgo espa[nñ]ol|spanish moss|velo|encaje|jarra|pitcher/.test(
      nameAndNotes
    );

  const sanitizedBaseElement: CustomBotanicalElement =
    !allowsHangingFilaments &&
    baseElement.hangingElement &&
    baseElement.hangingElement !== 'none'
      ? {
          ...baseElement,
          hangingElement: 'none',
          filamentCount: 0,
        }
      : baseElement;

  // HYBRID MODE: Let the VLM control real botanical anatomy (branches, needles, petals, spines, caps)
  // while injecting photoSculptData as a 3D bounding envelope + 32×32 real pixel color map!
  // Only fall back to pure 'photo_sculpted_reconstruction' if the VLM returned a generic placeholder.
  const isGenericFallbackCanopy =
    !sanitizedBaseElement.canopyElement ||
    sanitizedBaseElement.canopyElement === 'photo_sculpted_reconstruction' ||
    sanitizedBaseElement.canopyElement === 'custom_leaf_lamina' ||
    sanitizedBaseElement.canopyElement === 'custom_flower_corolla';

  const useDirectPhotoMesh =
    reconstructFromPhoto &&
    isGenericFallbackCanopy &&
    activeKingdom === 'flower' &&
    !hasValidAiParts &&
    !isFromUniversalRouter &&
    !isLocalFallbackResult;
  const sliceCountLabel = prepared.photoSculptData.slices.length;
  const colorGridLabel = `${prepared.photoSculptData.colorGridW}×${prepared.photoSculptData.colorGridH}`;

  const createdElement: CustomBotanicalElement = reconstructFromPhoto
    ? {
        ...sanitizedBaseElement,
        canopyElement: useDirectPhotoMesh
          ? 'photo_sculpted_reconstruction'
          : sanitizedBaseElement.canopyElement,
        lobeCount: sanitizedBaseElement.lobeCount || prepared.photoSculptData.lobeCount,
        petalOpenness: sanitizedBaseElement.petalOpenness ?? 0.68,
        photoSculptData: {
          ...prepared.photoSculptData,
          photoEnvelopeStrength: 0.78,
        },
        aiNewPartsReport: useDirectPhotoMesh
          ? `Reconstrucción 3D multi-intervalo desde la foto (Flood-Fill HD + ${sliceCountLabel} cortes + ${prepared.photoSculptData.maxBranchColumns ?? 1} columnas + mapa de color ${colorGridLabel}). ${sanitizedBaseElement.aiNewPartsReport || ''}`.trim()
          : `Modo Híbrido IA + Foto: esqueleto "${sanitizedBaseElement.stemStructure}" + copa "${sanitizedBaseElement.canopyElement}" moldeados por la envolvente 3D (${sliceCountLabel} cortes, ${prepared.photoSculptData.maxBranchColumns ?? 1} columnas) y color real ${colorGridLabel} en follaje. ${sanitizedBaseElement.aiNewPartsReport || ''}`.trim(),
      }
    : sanitizedBaseElement;

  const bgPreset =
    BACKGROUND_PRESETS.find((b) => b.id === res.recommendedBg) || BACKGROUND_PRESETS[0];

  const isMossResult =
    createdElement.canopyElement === 'moss_velvet_mantle' ||
    createdElement.stemStructure === 'serpentine_mossy_deadwood';

  // Preserve true dark/rich trunk color extracted from the clean Flood-Fill foreground (e.g., #262625 black ebony)
  const hexLum = (hex?: string): number => {
    if (!hex || !/^#[0-9a-f]{6}$/i.test(hex)) return 0.5;
    const r = parseInt(hex.slice(1, 3), 16) / 255;
    const g = parseInt(hex.slice(3, 5), 16) / 255;
    const b = parseInt(hex.slice(5, 7), 16) / 255;
    return r * 0.299 + g * 0.587 + b * 0.114;
  };
  const photoTrunkHex = prepared.visionFeatures.colorTrunk;
  const resolvedTrunkHex =
    reconstructFromPhoto &&
    photoTrunkHex &&
    hexLum(photoTrunkHex) < 0.28 &&
    hexLum(aiParams.colorTrunk) > hexLum(photoTrunkHex) + 0.12
      ? photoTrunkHex
      : aiParams.colorTrunk || photoTrunkHex || DEFAULT_TREE_PARAMS.colorTrunk;

  // Avoid pastel wash-out from generic gradient shaders (like tri_tone_xenogradient) when projecting real 32x32 photo colors
  const washedOutInHybrid =
    reconstructFromPhoto &&
    !aiParams.multiColorEnabled &&
    (aiParams.tonalMode === 'tri_tone_xenogradient' || aiParams.tonalMode === 'translucent_jelly');

  const notesLow = (userNotes || '').toLowerCase();
  const noteWantsMulti = /multicolor|varios colores|distintos colores|arco[ií]ris/.test(notesLow);
  const noteWantsTranslucent = /transl[uú]cid|cristal|vidrio|gelatin|transparente/.test(notesLow);
  const multiPaletteFinal =
    aiParams.multiColorPalette && aiParams.multiColorPalette.length >= 2
      ? aiParams.multiColorPalette
      : prepared.visionFeatures.extractedMultiPalette;
  const multiEnabledFinal =
    Boolean(aiParams.multiColorEnabled) ||
    noteWantsMulti ||
    (Boolean(prepared.visionFeatures.isMultiColorSpecimen) &&
      (createdElement.stemStructure === 'multi_stalk_umbel_colony' ||
        createdElement.canopyElement === 'custom_fungi_cap'));
  const translucencyFinal =
    aiParams.translucency !== undefined
      ? aiParams.translucency
      : noteWantsTranslucent
      ? 0.76
      : 0;

  const shouldHaveWoodyRoots =
    activeKingdom === 'tree_bonsai' ||
    createdElement.stemStructure === 'caudex_rosette_branch_tree' ||
    createdElement.stemStructure === 'baobab_pachycaul_bottle' ||
    createdElement.stemStructure === 'strangler_root_cage' ||
    createdElement.stemStructure === 'mangrove_stilt_arch';

  // Build the Spatial Plant Blueprint (skeletal curves + foliage nodes)
  const spatialBlueprint: SpatialPlantBlueprint =
    Array.isArray(res.branches) && res.branches.length > 0
      ? {
          identifiedName: res.identifiedName,
          scientificName: res.scientificName,
          reasoningSummary: res.reasoningSummary,
          branches: res.branches,
          foliageNodes: res.foliageNodes,
          leafShape: res.leafShape,
          flowerType: res.flowerType,
          colorTrunk: resolvedTrunkHex,
          colorLeafMain: aiParams.colorLeafMain || prepared.visionFeatures.colorLeafMain,
          colorLeafTip: aiParams.colorLeafTip || prepared.visionFeatures.colorLeafTip,
          colorFlower: aiParams.colorFlower || prepared.visionFeatures.colorFlower,
          colorAccent: aiParams.colorAccent || prepared.visionFeatures.colorAccent,
          barkType: aiParams.barkType,
          tonalMode: aiParams.tonalMode,
        }
      : extractSpatialBlueprintFromPhotoSculpt(prepared);

  const sculptConfig = convertSpatialBlueprintToSculptConfig(spatialBlueprint, {
    height: aiParams.height || prepared.photoSculptData.aspectRatio * 3.5,
    radius: aiParams.radius || 0.32,
    colorTrunk: resolvedTrunkHex,
    colorLeafMain: aiParams.colorLeafMain || prepared.visionFeatures.colorLeafMain,
    colorLeafTip: aiParams.colorLeafTip || prepared.visionFeatures.colorLeafTip,
    colorFlower: aiParams.colorFlower || prepared.visionFeatures.colorFlower,
    colorAccent: aiParams.colorAccent || prepared.visionFeatures.colorAccent,
    barkType: isMossResult ? 'mossy_deadwood' : aiParams.barkType,
    tonalMode: aiParams.tonalMode,
    leafScale: aiParams.leafScale || 1.0,
    gnarl: aiParams.gnarl ?? 0.35,
  });

  const isDirectWoodySculpt =
    activeKingdom === 'tree_bonsai' &&
    reconstructFromPhoto &&
    Boolean(
      aiParams.engine === 'custom_sculpt' ||
      (Array.isArray(res.branches) && res.branches.length > 0)
    );

  const resolvedEngine: GrowthEngine = isDirectWoodySculpt ? 'custom_sculpt' : 'composed_custom';

  const mergedParams: TreeParams = {
    ...DEFAULT_TREE_PARAMS,
    ...aiParams,
    customLeaf: null,
    showRoots: shouldHaveWoodyRoots,
    colorTrunk: resolvedTrunkHex,
    engine: resolvedEngine,
    sculptTree: sculptConfig,
    foliageType: aiParams.foliageType || 'ai_custom_element',
    tonalMode:
      useDirectPhotoMesh || washedOutInHybrid
        ? 'natural_botanical'
        : noteWantsTranslucent && aiParams.tonalMode === 'natural_botanical'
        ? 'translucent_crystal_glass'
        : aiParams.tonalMode || DEFAULT_TREE_PARAMS.tonalMode,
    multiColorEnabled: multiEnabledFinal,
    multiColorPalette:
      multiPaletteFinal && multiPaletteFinal.length >= 2
        ? multiPaletteFinal
        : DEFAULT_TREE_PARAMS.multiColorPalette,
    multiColorVariation: aiParams.multiColorVariation ?? 0.35,
    translucency: translucencyFinal,
    barkType: isMossResult ? 'mossy_deadwood' : aiParams.barkType || DEFAULT_TREE_PARAMS.barkType,
    radius:
      activeKingdom === 'flower'
        ? Number((aiParams.radius || 0.055).toFixed(3))
        : createdElement.canopyElement === 'crater_tentacle_anemone'
        ? Math.max(0.28, Math.min(0.42, Number(aiParams.radius || 0.36)))
        : aiParams.radius || DEFAULT_TREE_PARAMS.radius,
    height: reconstructFromPhoto
      ? Number(
          Math.max(
            activeKingdom === 'flower'
              ? 0.75
              : createdElement.canopyElement === 'crater_tentacle_anemone'
              ? 1.3
              : 2.6,
            Math.min(
              activeKingdom === 'flower'
                ? 1.6
                : createdElement.canopyElement === 'crater_tentacle_anemone'
                ? 1.9
                : 6.4,
              aiParams.height
                ? aiParams.height * 0.55 + prepared.photoSculptData.aspectRatio * (activeKingdom === 'flower' ? 1.15 : createdElement.canopyElement === 'crater_tentacle_anemone' ? 1.45 : 3.5) * 0.45
                : prepared.photoSculptData.aspectRatio * (activeKingdom === 'flower' ? 1.15 : createdElement.canopyElement === 'crater_tentacle_anemone' ? 1.45 : 3.5)
            )
          ).toFixed(1)
        )
      : aiParams.height || (activeKingdom === 'flower' ? 1.15 : DEFAULT_TREE_PARAMS.height),
    presetId: customPresetId,
    seed: Math.floor(1000 + Math.random() * 9000),
    representationStyle: 'botanical_leaves',
    customElement: createdElement,
  };

  const createdPreset: SpeciesPreset = {
    id: customPresetId,
    name: `${res.identifiedName} (IA)`,
    scientificName: res.scientificName || 'Botanica composita sp.',
    category: 'Creadas por IA & Combinación de Elementos',
    description:
      res.reasoningSummary ||
      'Especie diseñada por IA a partir de imagen mediante combinación de elementos 3D.',
    params: { ...mergedParams },
  };

  saveCustomElementToApp(createdElement);
  saveCustomSpeciesToApp(createdPreset);

  // Inspect every slot (canopy, stem, surface, hanging, tip, basal) against the Unified Parts Library
  // and automatically register any newly generated part that does not already exist!
  const partLibraryReport = registerAiNovelPartsIfNew(
    createdElement,
    mergedParams,
    res.identifiedName || createdElement.name || 'Espécimen IA'
  );

  return {
    identifiedName: res.identifiedName || 'Espécimen Botánico IA',
    scientificName: res.scientificName || 'Botanica composita sp.',
    reasoningSummary: res.reasoningSummary || '',
    recommendedBase: res.recommendedBase || kMeta.defaultBase || 'auto',
    recommendedBgId: bgPreset.id,
    backgroundHex: bgPreset.bg,
    groundHex: bgPreset.ground,
    params: mergedParams,
    createdElement,
    createdPreset,
    providerUsed: payload.providerUsed || AI_PROVIDER_META[aiConfig.provider].shortLabel,
    detectedKingdom: activeKingdom,
    detectedSubfamily: resolvedSubfamily,
    partLibraryReport,
  };
}

function createTextOnlyPreparedStub(
  description: string,
  colors?: Partial<ImageVisionFeatures>,
  kingdom: BotanicalKingdomId = 'tree_bonsai',
  subfamily = 'auto'
): PreparedPlantImage {
  const vf: ImageVisionFeatures = {
    colorTrunk: colors?.colorTrunk || '#583e2a',
    colorLeafMain: colors?.colorLeafMain || '#3f7a1d',
    colorLeafTip: colors?.colorLeafTip || '#7cb524',
    colorFlower: colors?.colorFlower || '#f472b6',
    colorAccent: colors?.colorAccent || '#facc15',
    aspectRatio: 1.25,
    centerOpenness: 0.35,
    topDensityRatio: 0.58,
    edgeSpikiness: 0.25,
    dominantHueCategory: 'green',
    isDarkSceneBg: false,
    upperCapIslands: 1.5,
    midStemIslands: 1.0,
    vividClusterCount: 2,
    capSpotVariance: 0.15,
    trunkSCurve: 0.2,
    upperWidthRatio: 0.65,
    lowerWidthRatio: 0.32,
    warmOrangeRatio: 0.05,
    hasEnclosedCenterHole: false,
    iridescentScore: 0.1,
    hasGreenBasalStem: false,
    silhouetteRadii: [0.3, 0.35, 0.6, 0.85, 0.9, 0.5],
    colorUpper: colors?.colorLeafTip || '#7cb524',
    colorLower: colors?.colorTrunk || '#583e2a',
    detectedArchetype: 'sympodial_broadleaf_tree',
  };

  const photoSculptData: PhotoSculptBlueprint = {
    aspectRatio: 1.25,
    stemTopFrac: 0.28,
    isRadialLobes: false,
    edgeSpikiness: 0.25,
    lobeCount: 7,
    maxBranchColumns: 1,
    hasMultiBranchGaps: false,
    photoEnvelopeStrength: 0,
    slices: [],
    colorGridW: 0,
    colorGridH: 0,
    colorGridHex: [],
  };

  return {
    previewDataUrl: '',
    imageBase64: '',
    mimeType: 'image/jpeg',
    fileName: description.slice(0, 40),
    visionFeatures: vf,
    photoSculptData,
    detectedKingdom: kingdom,
    detectedSubfamily: subfamily,
    detectedConfidencePct: 100,
    detectedKingdomReason: 'Generado directamente desde descripción textual con Gemini.',
  };
}

/**
 * Crea cualquier especie 3D directamente a partir de su nombre o descripción textual usando Gemini 2.5 Flash.
 * Reutiliza piezas existentes de la biblioteca o sintetiza nuevas (Lathe / Spline) y las guarda automáticamente.
 */
export async function designPlantFromTextWithAI(
  description: string,
  preferredKingdom?: BotanicalKingdomId | 'auto'
): Promise<AiPlantDesignResult> {
  const cleanDesc = (description || '').trim();
  if (cleanDesc.length < 2) {
    throw new Error('Describe la especie que quieres fabricar (ej. "Agave americana en floración amarilla").');
  }

  const kingdomGuide = BOTANICAL_KINGDOM_LIST.map(
    (k) =>
      `- "${k.id}" (${k.label}) | subfamilies: ${k.subfamilies.map((s) => s.id).join(', ')} | stems: ${k.allowedStems.join(', ')} | canopies: ${k.allowedCanopies.join(', ')}`
  ).join('\n');

  const kFilter =
    preferredKingdom && preferredKingdom !== 'auto'
      ? BOTANICAL_KINGDOM_CATALOG[preferredKingdom]
      : null;

  const customParts = buildPartsLibraryPayloadForAI(
    14,
    kFilter?.allowedCanopies,
    kFilter?.allowedStems
  );

  const userPrompt =
    preferredKingdom && preferredKingdom !== 'auto'
      ? `[reino:${preferredKingdom}] ${cleanDesc}`
      : cleanDesc;

  const response = await fetch('/api/ai/design-from-text', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(35000),
    body: JSON.stringify({
      description: userPrompt,
      kingdomGuide,
      customParts,
    }),
  });

  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.ok || !payload?.result) {
    throw new Error(payload?.error || 'Gemini no pudo generar la especie desde texto.');
  }

  const res = payload.result;
  const resolvedKingdom: BotanicalKingdomId =
    typeof res?.kingdom === 'string' && BOTANICAL_KINGDOM_CATALOG[res.kingdom as BotanicalKingdomId]
      ? (res.kingdom as BotanicalKingdomId)
      : preferredKingdom && preferredKingdom !== 'auto'
      ? preferredKingdom
      : 'tree_bonsai';
  const stubPrepared = createTextOnlyPreparedStub(
    cleanDesc,
    {
      colorTrunk: res?.params?.colorTrunk,
      colorLeafMain: res?.params?.colorLeafMain,
      colorLeafTip: res?.params?.colorLeafTip,
      colorFlower: res?.params?.colorFlower,
      colorAccent: res?.params?.colorAccent,
    },
    resolvedKingdom,
    typeof res?.subfamily === 'string' ? res.subfamily : 'auto'
  );

  const cloudCfg: AiProviderConfig = {
    ...loadAiProviderConfig(),
    provider: 'cloud_default',
  };

  return finalizeAiPlantDesignPayload(
    res,
    payload.providerUsed || 'Gemini 2.5 Flash (Texto → 3D)',
    stubPrepared,
    userPrompt,
    cloudCfg,
    false,
    null
  );
}
