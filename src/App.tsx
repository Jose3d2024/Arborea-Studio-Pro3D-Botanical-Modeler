import { CatalogStudio } from './components/CatalogStudio';
import { SpeedTreeGenerationGraph, SpeedTreeNodeId } from './components/SpeedTreeGenerationGraph';
import { SpeedTreeMaterialInspectorPane } from './components/SpeedTreeMaterialInspectorPane';
import { RenderViewMode, RENDER_VIEW_MODE_META } from './engine/canopyAOBaker';
import React, { useState, useRef, useCallback, useEffect } from 'react';
import {
  Trees,
  Sliders,
  Shuffle,
  Wind,
  Flower2,
  Camera,
  Box,
  PanelLeftClose,
  PanelLeftOpen,
  Maximize2,
  Palette,
  Orbit,
  Bookmark,
  Save,
  Download,
  Upload,
  Trash2,
  Copy,
  RefreshCw,
  Check,
  HardDrive,
  Sprout,
  Grid3X3,
  Dna,
  Sparkles,
  Waves,
  ImagePlus,
  Wand2,
  X,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import {
  TreeParams,
  QualitySettings,
  MeshStats,
  FoliageType,
  BarkType,
  GrowthEngine,
  RepresentationStyle,
  CrownEnvelopeShape,
  PolygonLOD,
  CactusSubType,
  AlienArchetype,
  MossFungiArchetype,
  AquaticArchetype,
  TonalShaderMode,
  TonalPalettePreset,
  BackgroundPreset,
  EcosystemBaseType,
  SpeciesPreset,
  StudioLightingConfig,
  STUDIO_LIGHTING_PRESETS,
  CustomBotanicalElement,
  StemStructureType,
  CanopyElementType,
  SurfaceElementType,
  HangingElementType,
  SynthesizedTipPrimitive,
  SynthesizedBasalFoliageType,
  ProceduralVineStyle,
  ClimbingIvyConfig,
  IvyStemShape,
  IvyLeafShape,
  IvyOrnamentType,
  IvySeedPoint,
  VineFlowerType,
  CustomSculptTreeConfig,
  SculptLimbNode,
  SculptControlPoint,
  ManualWoodKnot,
  CustomLeafDesign,
  HdriEnvironmentId,
  ProceduralBranchNodeInfo,
  SurfaceSculptMode,
  SurfaceSculptStamp,
  LocalDetailZone,
} from './types/botany';
import { SpeedTreeCurvesAndForcesPanel } from './components/SpeedTreeCurvesAndForcesPanel';
import {
  SPECIES_CATALOG,
  DEFAULT_TREE_PARAMS,
  REPRESENTATION_STYLE_META,
  CROWN_SHAPE_META,
  FOLIAGE_TYPE_META,
  BARK_TYPE_META,
  CURATED_BARK_TYPES,
  ENGINE_META,
  ALIEN_ARCHETYPE_META,
  MOSS_FUNGI_ARCHETYPE_META,
  AQUATIC_ARCHETYPE_META,
  TONAL_SHADER_META,
  TONAL_PALETTE_PRESETS,
  BACKGROUND_PRESETS,
  ECOSYSTEM_BASE_META,
  STEM_STRUCTURE_META,
  CANOPY_ELEMENT_META,
  SURFACE_ELEMENT_META,
  HANGING_ELEMENT_META,
  SYNTHESIZED_TIP_META,
  SYNTHESIZED_BASAL_META,
} from './data/speciesCatalog';
import {
  TreeViewport,
  TreeViewportHandle,
  CameraPreset,
  ViewportHitPart,
  FreehandToolMode,
} from './components/TreeViewport';
import { SculptTreeDesignerPanel } from './components/SculptTreeDesignerPanel';
import { LeafDesignerPanel } from './components/LeafDesignerPanel';
import { BotanicalOptimizerModal } from './components/BotanicalOptimizerModal';
import { CustomBarkShaderStudio } from './components/CustomBarkShaderStudio';
import { OptimizeBotanicalOptions, OptimizationStats } from './engine/botanicalMeshOptimizer';
import { Zap } from 'lucide-react';
import { VisualPartProfileEditor } from './components/VisualPartProfileEditor';
import { EcosystemBaseSelector } from './components/EcosystemBaseSelector';
import {
  StudioPhaseWindow,
  WorkspacePhase,
  WORKSPACE_PHASE_ORDER,
  PHASE_META,
} from './components/StudioPhaseWindow';
import {
  getAllLibraryLeaves,
  loadSavedCustomLeaves,
  saveCustomLeafToLibrary,
  deleteCustomLeafFromLibrary,
  resolveSpeciesDefaultLeafDesign,
} from './data/leafLibrary';
import { clearCustomLeafTextureCache } from './engine/customLeafBuilder';
import {
  HDRI_ENVIRONMENT_META,
  HDRI_ENVIRONMENT_ORDER,
  clearHdriEnvironmentCache,
} from './engine/proceduralHdriEnvironments';
import {
  createBlankSculptConfig,
  createMegaTuleSculptConfig,
  createStarterSculptConfig,
  extractSculptConfigFromPreset,
} from './engine/sculptTreeBuilder';
import { FREEHAND_SPLINE_PRESETS } from './engine/sculptingVineTools';
import {
  VINE_FLOWER_TYPE_META,
  VINE_LEAF_SHAPE_META,
} from './engine/vineBotanyPrimitives';
import {
  DEFAULT_IVY_CONFIG,
  IVY_STYLE_PRESETS,
  IVY_LEAF_SHAPE_META,
  IVY_ORNAMENT_META,
  IVY_STEM_SHAPE_META,
} from './engine/climbingIvyEngine';
import { PartVisualThumb, PartThumbKind } from './components/BotanicalVisualThumb';
import {
  clearAllReal3DThumbCaches,
  getCachedReal3DThumb,
  isUserInteracting,
  markUserInteraction,
  renderReal3DThumbnail,
} from './utils/real3DThumbRenderer';
import { clearProceduralTextureCache } from './engine/proceduralTextures';
import {
  clearMiniaturePreviewCache,
  SavedBotanicalModel,
  loadSavedModelsFromStorage,
  saveModelsToStorage,
  generateMiniaturePreviewDataUrl,
  downloadModelJson,
  downloadEntireLibraryJson,
  parseImportedModelsJson,
} from './utils/localModelLibrary';
import {
  synthesizeHybridSpecies,
  inventHybridSpeciesName,
} from './utils/hybridSpeciesSynthesizer';
import {
  getUnifiedPartsLibrary,
  deduplicateUnifiedPartsLibrary,
  getPartSubGroup,
  UnifiedPartCategory,
  UnifiedPartEntry,
  applyUnifiedPartToTreeParams,
} from './utils/partsLibrary';
import {
  PreparedPlantImage,
  preparePlantImageForAI,
  identifySpeciesFirst,
  buildHeuristicIdentificationFromPrepared,
  designPlantFromImageWithAI,
  designPlantFromTextWithAI,
  AiPlantDesignResult,
  SpeciesIdentificationPass,
  TRUNK_SHAPE_LABELS,
  CANOPY_TYPE_LABELS,
  loadSavedCustomElements,
  saveCustomElementToApp,
  loadSavedCustomSpecies,
  saveCustomSpeciesToApp,
  deleteCustomSpeciesFromApp,
  AiProviderId,
  AiProviderConfig,
  AI_PROVIDER_META,
  loadAiProviderConfig,
  saveAiProviderConfig,
  detectLocalAiModels,
  isVisionCapableModelName,
  SavedPartModule,
  loadSavedPartsModules,
  saveCustomPartModule,
  deleteSavedPartModule,
  deleteCustomElementFromApp,
  BotanicalKingdomId,
  BOTANICAL_KINGDOM_CATALOG,
  BOTANICAL_KINGDOM_LIST,
} from './utils/aiPlantDesigner';

const CATEGORIES = [
  'Todas',
  'Flora Prehistórica (Paleozoico & Mesozoico)',
  'Creadas por IA & Combinación de Elementos',
  'Mundo Acuático (Corales & Algas)',
  'Musgos, Líquenes & Hongos (Roca 3D)',
  'Xenobotánica & Extraterrestres',
  'Frondosos & Planifolios',
  'Coníferas & Aciculares',
  'Ornamentales & Floración',
  'Palmeras & Tropicales',
  'Sabana & Zonas Áridas',
  'Norteamérica & Bosques Templados',
  'Otoño & Follaje Cromático',
  'Cactáceas & Suculentas',
];

const cleanPartName = (raw: string) => (raw || '').replace(/^\d+\.\s*✨?\s*/, '').split('(')[0].trim();

const DEFAULT_QUALITY: QualitySettings = {
  polygonLod: 'high',
  meshDensity: 1.0,
  meshSmoothLevel: 0,
  shaderQuality: 'pbr_subsurface',
  textureQuality: 'med_512',
  viewportMode: 'lit',
  backgroundColor: '#0c131d',
  groundColor: '#101824',
  atmosphereSky: true,
  hdriEnvironment: 'none',
  hdriBlurriness: 0.04,
  hdriExposure: 1.15,
  hdriRotationDeg: 0,
  showGroundDisk: true,
  ecosystemBase: 'auto',
  ecosystemBaseScale: 1.0,
  includeBaseInExport: true,
  showGrid: true,
  showCompassSolar: false,
  shadowsEnabled: true,
  shadowIntensity: 0.88,
  showDimensions: false,
  showScaleRef: false,
  autoRotate: false,
  lightingConfig: {
    preset: 'studio_day',
    sunIntensity: 2.4,
    sunElevationDeg: 48,
    sunAzimuthDeg: 42,
    fillBounceIntensity: 1.15,
    exposure: 1.15,
  },
};

interface SliderControlProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  onChange: (v: number) => void;
}

const SliderControl: React.FC<SliderControlProps> = ({
  label,
  value,
  min,
  max,
  step,
  unit = '',
  onChange,
}) => (
  <div className="flex flex-col gap-1">
    <div className="flex items-center justify-between text-[11px]">
      <span className="text-slate-300 font-medium truncate pr-2">{label}</span>
      <span className="font-mono text-emerald-400 tabular-nums shrink-0">
        {Number.isInteger(step) ? value : value.toFixed(step < 0.05 ? 2 : 1)}
        {unit}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(parseFloat(e.target.value))}
      className="studio-slider"
    />
  </div>
);

const speciesThumbKey = (sp: { id: string; params: unknown }): string => {
  // Params hash in the key: any preset change automatically invalidates its stale cached thumbnail
  const str = JSON.stringify(sp.params ?? {});
  let h = 5381;
  for (let i = 0; i < str.length; i++) h = ((h * 33) ^ str.charCodeAt(i)) >>> 0;
  const eng = (sp.params as { engine?: string } | undefined)?.engine;
  const tag = eng === 'aquatic_coral_algae' ? 'species_v10_aq_' : 'species_v8_';
  return tag + sp.id + '_' + h.toString(36);
};

interface InitialUrlLaunchConfig {
  speciesParam: string;
  captureMode: boolean;
  matchedSpecies: SpeciesPreset;
  speciesFound: boolean;
}

function resolveInitialUrlLaunchConfig(): InitialUrlLaunchConfig {
  const fallback = SPECIES_CATALOG[0];
  if (typeof window === 'undefined') {
    return {
      speciesParam: '',
      captureMode: false,
      matchedSpecies: fallback,
      speciesFound: true,
    };
  }
  const urlParams = new URLSearchParams(window.location.search);
  const speciesParam = (urlParams.get('species') || '').trim();
  const captureRaw = (urlParams.get('capture') || '').trim().toLowerCase();
  const captureMode = captureRaw === '1' || captureRaw === 'true';

  if (!speciesParam) {
    return {
      speciesParam: '',
      captureMode,
      matchedSpecies: fallback,
      speciesFound: true,
    };
  }

  const lower = speciesParam.toLowerCase();
  const matched =
    SPECIES_CATALOG.find((s) => s.id === speciesParam) ||
    SPECIES_CATALOG.find((s) => s.id.toLowerCase() === lower) ||
    SPECIES_CATALOG.find((s) => s.name.toLowerCase() === lower);

  return {
    speciesParam,
    captureMode,
    matchedSpecies: matched || fallback,
    speciesFound: Boolean(matched),
  };
}

function StudioApp() {
  const [initialUrlConfig] = useState<InitialUrlLaunchConfig>(() =>
    resolveInitialUrlLaunchConfig()
  );
  const isCaptureMode = initialUrlConfig.captureMode;

  const [params, setParams] = useState<TreeParams>(() => ({
    ...DEFAULT_TREE_PARAMS,
    ...initialUrlConfig.matchedSpecies.params,
    hideTrunk: false,
    hideCanopy: false,
    ...(initialUrlConfig.captureMode ? { windEnabled: false } : {}),
    presetId: initialUrlConfig.matchedSpecies.id,
  }));
  const [isOptimizerOpen, setIsOptimizerOpen] = useState(false);
  const [openTopMenu, setOpenTopMenu] = useState<'phases' | 'view' | 'lighting' | 'mesh' | 'file' | null>(null);
  const topMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      if (topMenuRef.current && !topMenuRef.current.contains(e.target as Node)) {
        setOpenTopMenu(null);
      }
    };
    window.addEventListener('pointerdown', handlePointerDown);
    return () => window.removeEventListener('pointerdown', handlePointerDown);
  }, []);
  const [quality, setQuality] = useState<QualitySettings>(() => ({
    ...DEFAULT_QUALITY,
    ...(initialUrlConfig.captureMode ? { autoRotate: false } : {}),
  }));
  const [isCanvasBlank, setIsCanvasBlank] = useState<boolean>(false);
  const [cacheVersion, setCacheVersion] = useState<number>(0);

  type HistorySnapshot = {
    params: TreeParams;
    quality: QualitySettings;
    isCanvasBlank: boolean;
  };
  const historyStackRef = useRef<HistorySnapshot[]>([
    { params, quality, isCanvasBlank },
  ]);
  const historyIndexRef = useRef<number>(0);
  const isApplyingHistoryRef = useRef<boolean>(false);
  const lastHistoryPushMsRef = useRef<number>(0);
  const [historyMeta, setHistoryMeta] = useState<{
    canUndo: boolean;
    canRedo: boolean;
  }>({ canUndo: false, canRedo: false });
  const [selectedCategory, setSelectedCategory] = useState<string>('Todas');
  const [prehistoricEraFilter, setPrehistoricEraFilter] = useState<'all' | 'paleozoic' | 'mesozoic'>('all');
  const [speciesSearchQuery, setSpeciesSearchQuery] = useState<string>('');
  const [activePhase, setActivePhase] = useState<WorkspacePhase>('anatomy');
  const [speedTreeNode, setSpeedTreeNode] = useState<SpeedTreeNodeId>('trunk');
  const [renderViewMode, setRenderViewMode] = useState<RenderViewMode>('standard');
  const [materialsPaneOpen, setMaterialsPaneOpen] = useState<boolean>(true);
  const [librarySubTab, setLibrarySubTab] = useState<'models' | 'parts'>('models');
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() => !initialUrlConfig.captureMode);
  const [sidebarWidth, setSidebarWidth] = useState<number>(() => {
    try {
      const raw = Number(localStorage.getItem('arborea_sidebar_width_v1'));
      if (Number.isFinite(raw) && raw >= 260 && raw <= 580) return raw;
    } catch {
      // ignore storage read error
    }
    return 355;
  });
  const [phaseWindowFloating, setPhaseWindowFloating] = useState<boolean>(() => {
    try {
      return localStorage.getItem('arborea_phase_floating_v1') === '1';
    } catch {
      return false;
    }
  });
  const [phaseWindowPos, setPhaseWindowPos] = useState<{ x: number; y: number }>({ x: 14, y: 54 });
  const workspaceContainerRef = useRef<HTMLDivElement | null>(null);
  const [swapperPos, setSwapperPos] = useState<{ x: number; y: number } | null>(null);

  const selectPhase = useCallback(
    (phase: WorkspacePhase, opts?: { openWindow?: boolean; keepTool?: boolean }) => {
      setActivePhase(phase);
      if (opts?.openWindow !== false) {
        setSidebarOpen(true);
      }
      if (!opts?.keepTool && phase !== 'sculpt' && phase !== 'vines') {
        setFreehandTool('none');
      }
    },
    []
  );

  const handleTogglePhaseFloating = useCallback(() => {
    setPhaseWindowFloating((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('arborea_phase_floating_v1', next ? '1' : '0');
      } catch {
        // ignore storage write error
      }
      return next;
    });
  }, []);
  const [stats, setStats] = useState<MeshStats>({
    vertices: 0,
    triangles: 0,
    trunkTriangles: 0,
    foliageTriangles: 0,
    crownDiameterM: 4.2,
    treeHeightM: 6.5,
    drawCalls: 2,
    generationTimeMs: 0,
  });

  // Local Model Library State
  const [savedModels, setSavedModels] = useState<SavedBotanicalModel[]>(() =>
    loadSavedModelsFromStorage()
  );
  const [activeSavedModelId, setActiveSavedModelId] = useState<string | null>(null);
  const [customModelName, setCustomModelName] = useState<string>('');
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [livePresetThumbs, setLivePresetThumbs] = useState<Record<string, string>>({});
  const [activeHybridInfo, setActiveHybridInfo] = useState<{
    name: string;
    scientificName?: string;
    lineage: string;
  } | null>(null);

  // AI Image-to-3D Botanical Designer State & Local AI Provider Configuration (Ollama, LM Studio, etc.)
  const [aiModalOpen, setAiModalOpen] = useState<boolean>(false);
  const [aiConfigTabOpen, setAiConfigTabOpen] = useState<boolean>(false);
  const [aiProviderConfig, setAiProviderConfig] = useState<AiProviderConfig>(() =>
    loadAiProviderConfig()
  );
  const [detectedLocalModels, setDetectedLocalModels] = useState<string[]>([]);
  const [aiDetectStatus, setAiDetectStatus] = useState<{
    loading: boolean;
    ok?: boolean;
    message?: string;
  }>({ loading: false });
  const [aiPreparedImage, setAiPreparedImage] = useState<PreparedPlantImage | null>(null);
  const [aiIdentification, setAiIdentification] = useState<SpeciesIdentificationPass | null>(null);
  const [aiIdentifying, setAiIdentifying] = useState<boolean>(false);
  const latestAiUploadPreviewRef = useRef<string>('');
  const [aiSelectedKingdom, setAiSelectedKingdom] = useState<BotanicalKingdomId | 'auto'>('auto');
  const [aiSelectedSubfamily, setAiSelectedSubfamily] = useState<string>('auto');
  const [aiUserNotes, setAiUserNotes] = useState<string>('');
  const [aiDirectPhotoSculpt, setAiDirectPhotoSculpt] = useState<boolean>(true);
  const [aiLoading, setAiLoading] = useState<boolean>(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [textSpeciesPrompt, setTextSpeciesPrompt] = useState<string>('');
  const [isGeneratingText, setIsGeneratingText] = useState<boolean>(false);
  const [activeAiDesignInfo, setActiveAiDesignInfo] = useState<{
    name: string;
    scientificName: string;
    summary: string;
    previewDataUrl: string;
    providerUsed?: string;
    detectedKingdom?: BotanicalKingdomId;
    detectedSubfamily?: string;
  } | null>(null);
  const [showAiStep2Inspector, setShowAiStep2Inspector] = useState<boolean>(false);
  const [freehandTool, setFreehandTool] = useState<FreehandToolMode>('none');
  const [trimBrushRadiusM, setTrimBrushRadiusM] = useState<number>(0.85);
  const [selectedSculptLimbId, setSelectedSculptLimbId] = useState<string | null>(null);
  const [proceduralBranchNodes, setProceduralBranchNodes] = useState<ProceduralBranchNodeInfo[]>([]);
  const [selectedProceduralBranchId, setSelectedProceduralBranchId] = useState<string | null>(null);
  const [proceduralBranchPickMode, setProceduralBranchPickMode] = useState<boolean>(false);
  const [surfaceSculptMode, setSurfaceSculptMode] = useState<SurfaceSculptMode>('add');
  const [surfaceSculptRadius, setSurfaceSculptRadius] = useState<number>(0.28);
  const [surfaceSculptFalloff, setSurfaceSculptFalloff] = useState<number>(0.55);
  const [surfaceSculptStrength, setSurfaceSculptStrength] = useState<number>(0.45);
  const [sculptFocusActiveLimb, setSculptFocusActiveLimb] = useState<boolean>(true);
  const [sculptBrushRadius, setSculptBrushRadius] = useState<number>(0.24);

  // Permanent AI-created custom elements & custom species saved in the app
  const [customElements, setCustomElements] = useState<CustomBotanicalElement[]>(() =>
    loadSavedCustomElements()
  );
  const [savedPartModules, setSavedPartModules] = useState<SavedPartModule[]>(() =>
    loadSavedPartsModules()
  );
  const [newPartNameInput, setNewPartNameInput] = useState<string>('');
  const [partSearchQuery, setPartSearchQuery] = useState<string>('');
  const [partCategoryFilter, setPartCategoryFilter] = useState<'all' | 'novel' | UnifiedPartCategory>('all');
  const [swapperSubCat, setSwapperSubCat] = useState<UnifiedPartCategory>('canopy');
  const [swapperQuery, setSwapperQuery] = useState<string>('');
  const [activePartPicker, setActivePartPicker] = useState<PartThumbKind | null>(null);
  const [showBarkParamsEditor, setShowBarkParamsEditor] = useState<boolean>(false);
  const [customSpeciesList, setCustomSpeciesList] = useState<SpeciesPreset[]>(() =>
    loadSavedCustomSpecies()
  );
  const [savedCustomLeaves, setSavedCustomLeaves] = useState<CustomLeafDesign[]>(() =>
    loadSavedCustomLeaves()
  );
  const [leafEditorDraft, setLeafEditorDraft] = useState<CustomLeafDesign | null>(null);

  const allLibraryLeaves = React.useMemo(
    () => getAllLibraryLeaves(),
    [savedCustomLeaves]
  );

  const speciesDefaultLeaf = React.useMemo(
    () => resolveSpeciesDefaultLeafDesign(params),
    [
      params.presetId,
      params.foliageType,
      params.engine,
      params.colorLeafMain,
      params.colorLeafTip,
      params.colorFlower,
      params.fascicleCount,
      params.customLeaf,
    ]
  );

  const unifiedParts = React.useMemo(
    () => getUnifiedPartsLibrary(),
    [savedPartModules, customSpeciesList, savedCustomLeaves]
  );

  const filteredUnifiedParts = React.useMemo(() => {
    const q = partSearchQuery.trim().toLowerCase();
    return unifiedParts.filter((part) => {
      if (partCategoryFilter === 'novel') {
        if (part.source !== 'ai_generated' && part.source !== 'user_saved') return false;
      } else if (partCategoryFilter !== 'all') {
        if (part.category !== partCategoryFilter) return false;
      }
      if (!q) return true;
      return (
        part.name.toLowerCase().includes(q) ||
        part.description.toLowerCase().includes(q) ||
        (part.subGroup || '').toLowerCase().includes(q) ||
        (part.sourceSpeciesName || '').toLowerCase().includes(q) ||
        part.thumbValue.toLowerCase().includes(q)
      );
    });
  }, [unifiedParts, partSearchQuery, partCategoryFilter]);
  const [hiddenSpeciesIds, setHiddenSpeciesIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('arborea_hidden_species_v1');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  // Merge user's saved AI species into the full catalog, filtering out deleted/hidden ones
  const allCatalogSpecies = React.useMemo(() => {
    const hiddenSet = new Set(hiddenSpeciesIds);
    const existingIds = new Set(SPECIES_CATALOG.map((s) => s.id));
    const uniqueCustom = customSpeciesList.filter((s) => !existingIds.has(s.id));
    return [...uniqueCustom, ...SPECIES_CATALOG].filter((s) => !hiddenSet.has(s.id));
  }, [customSpeciesList, hiddenSpeciesIds]);

  // Progressive True 3D Thumbnail Renderer (throttled & strictly gated to visible catalog tabs)
  useEffect(() => {
    let cancelled = false;

    // 1. Hydrate any already cached 3D thumbnails immediately
    const preCached: Record<string, string> = {};
    allCatalogSpecies.forEach((sp) => {
      const hit = getCachedReal3DThumb(speciesThumbKey(sp));
      if (hit) preCached[sp.id] = hit;
    });
    if (Object.keys(preCached).length > 0) {
      setLivePresetThumbs((prev) => ({ ...preCached, ...prev }));
    }

    const isCatalogTab = activePhase === 'catalog' && sidebarOpen;
    if (!isCatalogTab) return;

    // 2. Render ONLY species belonging to the visible filter, coalescing state updates into batches
    const qNorm = speciesSearchQuery.trim().toLowerCase();
    const matchesVisibleTab = (sp: SpeciesPreset) => {
      if (selectedCategory !== 'Todas' && sp.category !== selectedCategory) return false;
      if (selectedCategory === 'Flora Prehistórica (Paleozoico & Mesozoico)') {
        if (prehistoricEraFilter === 'paleozoic' && !sp.description.includes('[Paleozoico')) {
          return false;
        }
        if (prehistoricEraFilter === 'mesozoic' && !sp.description.includes('[Mesozoico')) {
          return false;
        }
      }
      if (
        qNorm &&
        !sp.name.toLowerCase().includes(qNorm) &&
        !sp.scientificName.toLowerCase().includes(qNorm) &&
        !sp.description.toLowerCase().includes(qNorm) &&
        !sp.category.toLowerCase().includes(qNorm)
      ) {
        return false;
      }
      return true;
    };

    const queue = allCatalogSpecies.filter(
      (sp) => matchesVisibleTab(sp) && !getCachedReal3DThumb(speciesThumbKey(sp))
    );
    if (queue.length === 0) return;

    let idx = 0;
    let pendingBatch: Record<string, string> = {};
    let timerId: number | null = null;
    let idleId: number | null = null;

    const flushBatch = () => {
      if (!cancelled && Object.keys(pendingBatch).length > 0) {
        const batch = pendingBatch;
        pendingBatch = {};
        setLivePresetThumbs((prev) => ({ ...prev, ...batch }));
      }
    };

    const scheduleStep = (delayMs: number) => {
      if (cancelled) return;
      timerId = window.setTimeout(() => {
        timerId = null;
        if (cancelled) return;
        if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
          idleId = (window as unknown as {
            requestIdleCallback: (cb: () => void, opts?: { timeout: number }) => number;
          }).requestIdleCallback(() => {
            idleId = null;
            step();
          }, { timeout: 400 });
        } else {
          step();
        }
      }, delayMs);
    };

    const step = () => {
      if (cancelled || idx >= queue.length) {
        flushBatch();
        return;
      }
      if (isUserInteracting(900)) {
        scheduleStep(450);
        return;
      }
      const sp = queue[idx++];
      const isAquatic = sp.category === 'Mundo Acuático (Corales & Algas)';
      const isAlien = sp.category === 'Xenobotánica & Extraterrestres';
      const isMoss = sp.category === 'Musgos, Líquenes & Hongos (Roca 3D)';
      const bgHex = isAquatic ? '#062c38' : isAlien ? '#120d24' : isMoss ? '#0c1914' : '#0a111a';
      const url = renderReal3DThumbnail(
        speciesThumbKey(sp),
        { ...DEFAULT_TREE_PARAMS, ...sp.params, presetId: sp.id },
        bgHex,
        'full'
      );
      if (url && !cancelled) {
        pendingBatch[sp.id] = url;
        if (Object.keys(pendingBatch).length >= 4 || idx >= queue.length) {
          flushBatch();
        }
      }
      if (!cancelled && idx < queue.length) {
        scheduleStep(180);
      } else {
        flushBatch();
      }
    };

    scheduleStep(1200);
    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
      if (idleId !== null && typeof window !== 'undefined' && 'cancelIdleCallback' in window) {
        (window as unknown as { cancelIdleCallback: (id: number) => void }).cancelIdleCallback(idleId);
      }
    };
  }, [allCatalogSpecies, activePhase, sidebarOpen, selectedCategory, prehistoricEraFilter, speciesSearchQuery]);

  const viewportRef = useRef<TreeViewportHandle | null>(null);
  const mainViewportRef = useRef<HTMLElement | null>(null);
  const swapperPanelRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const aiFileInputRef = useRef<HTMLInputElement | null>(null);
  const trunkSectionRef = useRef<HTMLDetailsElement | null>(null);
  const canopySectionRef = useRef<HTMLDetailsElement | null>(null);
  const rootsSectionRef = useRef<HTMLDetailsElement | null>(null);
  const baseSectionRef = useRef<HTMLDivElement | null>(null);
  const [highlightedPart, setHighlightedPart] = useState<ViewportHitPart | null>(null);
  const deleteSelectedPartRef = useRef<(() => boolean) | null>(null);

  const currentSpecies =
    allCatalogSpecies.find((s) => s.id === params.presetId) || allCatalogSpecies[0] || SPECIES_CATALOG[0];

  const handleRemoveSpecies = useCallback(
    (sp: SpeciesPreset, e: React.MouseEvent) => {
      e.stopPropagation();
      const isCustom = customSpeciesList.some((c) => c.id === sp.id);
      if (isCustom) {
        const nextCustom = deleteCustomSpeciesFromApp(sp.id);
        setCustomSpeciesList(nextCustom);
      } else {
        setHiddenSpeciesIds((prev) => {
          if (prev.includes(sp.id)) return prev;
          const next = [...prev, sp.id];
          try {
            localStorage.setItem('arborea_hidden_species_v1', JSON.stringify(next));
          } catch {
            // ignore storage errors
          }
          return next;
        });
      }
      if (params.presetId === sp.id) {
        const fallback = allCatalogSpecies.find((s) => s.id !== sp.id) || SPECIES_CATALOG[0];
        if (fallback) {
          setParams((prev) => ({
            ...DEFAULT_TREE_PARAMS,
            ...fallback.params,
            presetId: fallback.id,
            sunElevation: prev.sunElevation,
            sunAzimuth: prev.sunAzimuth,
          }));
        }
      }
      setSaveNotice(`Especie "${sp.name}" eliminada`);
      window.setTimeout(() => setSaveNotice(null), 2200);
    },
    [customSpeciesList, allCatalogSpecies, params.presetId]
  );

  const showTempNotice = useCallback((msg: string) => {
    setSaveNotice(msg);
    window.setTimeout(() => {
      setSaveNotice((prev) => (prev === msg ? null : prev));
    }, 2600);
  }, []);

  const handleRunOptimization = useCallback(
    async (options: OptimizeBotanicalOptions): Promise<OptimizationStats | null> => {
      if (!viewportRef.current) return null;
      const stats = await viewportRef.current.optimizeTreeMesh(options);
      if (stats) {
        showTempNotice(`Optimización completada: -${stats.reductionPercentage}% polígonos (${stats.originalTris.toLocaleString()} a ${stats.optimizedTris.toLocaleString()})`);
      }
      return stats;
    },
    [showTempNotice]
  );

  useEffect(() => {
    const stack = historyStackRef.current;
    const idx = historyIndexRef.current;
    const currentTop = stack[idx];
    if (
      currentTop &&
      currentTop.params === params &&
      currentTop.quality === quality &&
      currentTop.isCanvasBlank === isCanvasBlank
    ) {
      isApplyingHistoryRef.current = false;
      return;
    }
    if (isApplyingHistoryRef.current) {
      isApplyingHistoryRef.current = false;
      return;
    }

    const now = Date.now();
    const shouldCoalesce =
      now - lastHistoryPushMsRef.current < 400 &&
      idx > 0 &&
      currentTop &&
      currentTop.params.presetId === params.presetId &&
      currentTop.isCanvasBlank === isCanvasBlank;

    let nextStack: HistorySnapshot[];
    let nextIdx: number;
    if (shouldCoalesce) {
      nextStack = stack.slice(0, idx);
      nextStack.push({ params, quality, isCanvasBlank });
      nextIdx = nextStack.length - 1;
    } else {
      nextStack = stack.slice(0, idx + 1);
      nextStack.push({ params, quality, isCanvasBlank });
      if (nextStack.length > 40) {
        nextStack = nextStack.slice(nextStack.length - 40);
      }
      nextIdx = nextStack.length - 1;
    }
    lastHistoryPushMsRef.current = now;
    historyStackRef.current = nextStack;
    historyIndexRef.current = nextIdx;
    setHistoryMeta({
      canUndo: nextIdx > 0,
      canRedo: nextIdx < nextStack.length - 1,
    });
  }, [params, quality, isCanvasBlank]);

  const handleUndo = useCallback(() => {
    const idx = historyIndexRef.current;
    if (idx <= 0) return;
    const targetIdx = idx - 1;
    const snap = historyStackRef.current[targetIdx];
    if (!snap) return;
    isApplyingHistoryRef.current = true;
    historyIndexRef.current = targetIdx;
    setParams(snap.params);
    setQuality(snap.quality);
    setIsCanvasBlank(snap.isCanvasBlank);
    setHistoryMeta({
      canUndo: targetIdx > 0,
      canRedo: targetIdx < historyStackRef.current.length - 1,
    });
    showTempNotice('Deshecho (Ctrl+Z)');
  }, [showTempNotice]);

  const handleRedo = useCallback(() => {
    const stack = historyStackRef.current;
    const idx = historyIndexRef.current;
    if (idx >= stack.length - 1) return;
    const targetIdx = idx + 1;
    const snap = stack[targetIdx];
    if (!snap) return;
    isApplyingHistoryRef.current = true;
    historyIndexRef.current = targetIdx;
    setParams(snap.params);
    setQuality(snap.quality);
    setIsCanvasBlank(snap.isCanvasBlank);
    setHistoryMeta({
      canUndo: targetIdx > 0,
      canRedo: targetIdx < stack.length - 1,
    });
    showTempNotice('Rehecho (Ctrl+Y)');
  }, [showTempNotice]);

  const handleClearCanvas = useCallback(() => {
    markUserInteraction();
    setHighlightedPart(null);
    setFreehandTool('none');
    setActiveAiDesignInfo(null);
    setActiveHybridInfo(null);
    setActiveSavedModelId(null);
    setParams((prev) => ({
      ...prev,
      freehandSplinePts: [],
      trimmedPruneSpheres: [],
      vineEnabled: false,
      ivyConfig: {
        ...DEFAULT_IVY_CONFIG,
        enabled: false,
        seedPoints: [],
      },
    }));
    setIsCanvasBlank(true);
    showTempNotice('Lienzo limpiado (Ctrl+Z para deshacer)');
  }, [showTempNotice]);

  const handleClearCache = useCallback(() => {
    clearAllReal3DThumbCaches();
    clearProceduralTextureCache();
    clearCustomLeafTextureCache();
    clearHdriEnvironmentCache();
    clearMiniaturePreviewCache();
    setLivePresetThumbs({});
    setCacheVersion((v) => v + 1);
    showTempNotice('Caché de miniaturas, HDRI y texturas 3D limpiada');
  }, [showTempNotice]);

  const handleApplyCustomLeaf = useCallback(
    (leaf: CustomLeafDesign) => {
      const clonedLeaf: CustomLeafDesign = {
        ...leaf,
        profile: leaf.profile.map((pt) => ({ ...pt })),
      };
      setParams((prev) => {
        if (prev.customLeaf?.id !== clonedLeaf.id) {
          showTempNotice(`Hoja "${clonedLeaf.name}" aplicada al espécimen 3D`);
        }
        return {
          ...prev,
          customLeaf: clonedLeaf,
        };
      });
    },
    [showTempNotice]
  );

  const handleClearCustomLeaf = useCallback(() => {
    setParams((prev) => ({
      ...prev,
      customLeaf: null,
    }));
    showTempNotice('Hoja personalizada quitada; usando hoja nativa de la especie');
  }, [showTempNotice]);

  const handleSaveCustomLeaf = useCallback(
    (leaf: CustomLeafDesign) => {
      const next = saveCustomLeafToLibrary(leaf);
      setSavedCustomLeaves(next);
      showTempNotice(`Hoja "${leaf.name}" guardada en la Biblioteca (🍃 Hojas)`);
    },
    [showTempNotice]
  );

  const handleDeleteCustomLeaf = useCallback(
    (id: string) => {
      const next = deleteCustomLeafFromLibrary(id);
      setSavedCustomLeaves(next);
      showTempNotice('Hoja guardada eliminada de la Biblioteca');
    },
    [showTempNotice]
  );

  const handleOpenLeafInDesigner = useCallback(
    (leaf: CustomLeafDesign) => {
      setLeafEditorDraft({
        ...leaf,
        profile: leaf.profile.map((pt) => ({ ...pt })),
      });
      selectPhase('leaves');
    },
    [selectPhase]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement ||
        e.target instanceof HTMLTextAreaElement
      )
        return;
      if ((e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'Z')) {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || e.key === 'Y')) {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (e.key === 'Escape') {
        setHighlightedPart(null);
        setSelectedProceduralBranchId(null);
        setProceduralBranchPickMode(false);
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (deleteSelectedPartRef.current?.()) {
          e.preventDefault();
        }
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        setSidebarOpen((prev) => !prev);
      } else if (e.key === 'f' || e.key === 'F') {
        viewportRef.current?.setCameraPreset('overview');
      } else if (e.key === 'g' || e.key === 'G') {
        setQuality((prev) => ({ ...prev, showGrid: !prev.showGrid }));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo]);

  useEffect(() => {
    if (!highlightedPart) return;
    const onGlobalPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      // Keep selection when interacting inside the floating Swapper panel
      if (swapperPanelRef.current && swapperPanelRef.current.contains(target)) {
        return;
      }
      // If clicking directly on the 3D WebGL/Freehand canvas, TreeViewport's raycaster handles hit/deselect
      if (
        mainViewportRef.current &&
        mainViewportRef.current.contains(target) &&
        target.tagName === 'CANVAS'
      ) {
        return;
      }
      // Clicking anywhere else on screen deselects the active 3D part
      setHighlightedPart(null);
    };
    window.addEventListener('pointerdown', onGlobalPointerDown, true);
    return () => window.removeEventListener('pointerdown', onGlobalPointerDown, true);
  }, [highlightedPart]);

  const handleViewportPartClick = useCallback(
    (part: ViewportHitPart) => {
      setSidebarOpen(true);
      setHighlightedPart(part);
      setSwapperQuery('');
      if (part === 'canopy') {
        setLeafEditorDraft(null);
      }
      setSwapperSubCat(
        part === 'canopy'
          ? 'canopy'
          : part === 'trunk'
          ? 'stem'
          : part === 'roots'
          ? 'hanging'
          : 'basal'
      );

      if (part === 'ecosystem_base') {
        selectPhase('scene');
        showTempNotice('Base del Ecosistema seleccionada en el visor');
        window.setTimeout(() => {
          baseSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 60);
        return;
      }

      if (!['sculpt', 'shaders', 'leaves'].includes(activePhase)) {
        selectPhase('anatomy');
      } else {
        setSidebarOpen(true);
      }
      const labels: Record<Exclude<ViewportHitPart, 'ecosystem_base'>, string> = {
        trunk: 'Tronco / Tallos / Roca',
        canopy: 'Copa / Flores / Hojas',
        roots: 'Raíces / Filamentos / Espinas',
      };
      showTempNotice(`Parte seleccionada: ${labels[part]}`);

      window.setTimeout(() => {
        const targetRef =
          part === 'canopy'
            ? canopySectionRef.current || trunkSectionRef.current
            : part === 'roots'
            ? rootsSectionRef.current || trunkSectionRef.current
            : trunkSectionRef.current;
        if (targetRef) {
          targetRef.open = true;
          targetRef.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      }, 60);
    },
    [showTempNotice, activePhase, selectPhase]
  );

  const updateParam = useCallback(<K extends keyof TreeParams>(key: K, value: TreeParams[K]) => {
    markUserInteraction();
    setIsCanvasBlank(false);
    setParams((prev) => {
      const next: TreeParams = { ...prev, [key]: value };
      if (prev.engine === 'custom_sculpt' && prev.sculptTree) {
        const sc = { ...prev.sculptTree };
        if (key === 'barkType') {
          sc.trunkBarkType = value as BarkType;
          sc.rootBarkType = value as BarkType;
        } else if (key === 'barkRoughness') {
          sc.trunkRoughness = Number(value);
        } else if (key === 'colorTrunk') {
          sc.trunkColor = String(value);
        } else if (key === 'showRoots') {
          sc.rootsEnabled = Boolean(value);
        } else if (key === 'rootCount') {
          sc.autoRootsCount = Number(value);
        } else if (key === 'rootLength') {
          sc.rootLength = Number(value);
        } else if (key === 'rootThickness') {
          sc.rootThickness = Number(value);
        } else if (key === 'leafScale') {
          sc.leaves = { ...sc.leaves, scale: Number(value) };
        }
        next.sculptTree = sc;
      }
      return next;
    });
  }, []);

  const handleAssignBarkShader = useCallback(
    (barkId: BarkType, targetPart?: 'trunk' | 'roots' | 'canopy' | null) => {
      const meta = BARK_TYPE_META[barkId];
      const label = meta ? cleanPartName(meta.label) : barkId;
      markUserInteraction();
      setIsCanvasBlank(false);

      const part = targetPart || highlightedPart;
      const isRoots = part === 'roots';

      setParams((prev) => {
        const next: TreeParams = {
          ...prev,
          barkType: barkId,
        };
        if (prev.sculptTree) {
          next.sculptTree = {
            ...prev.sculptTree,
            trunkBarkType: isRoots ? prev.sculptTree.trunkBarkType : barkId,
            rootBarkType: isRoots ? barkId : (prev.sculptTree.rootBarkType || barkId),
          };
        }
        return next;
      });

      showTempNotice(
        isRoots
          ? `🪵 Shader de corteza "${label}" aplicado a raíces`
          : `✨ Shader de corteza "${label}" aplicado a tronco y ramas`
      );
    },
    [highlightedPart, markUserInteraction, showTempNotice]
  );

  const handleDropShader = useCallback(
    (hitPart: ViewportHitPart | null, shaderKind: string, shaderId: string) => {
      if (shaderKind === 'bark' || Object.prototype.hasOwnProperty.call(BARK_TYPE_META, shaderId)) {
        handleAssignBarkShader(shaderId as BarkType, hitPart === 'roots' ? 'roots' : 'trunk');
      } else if (shaderKind === 'tonal' || Object.prototype.hasOwnProperty.call(TONAL_SHADER_META, shaderId)) {
        updateParam('tonalMode', shaderId as TonalShaderMode);
        showTempNotice(`✨ Shader tonal "${shaderId}" aplicado a la especie`);
      }
    },
    [handleAssignBarkShader, updateParam, showTempNotice]
  );

  const handleSaveCurrentSpeciesToCatalog = useCallback(() => {
    markUserInteraction();
    const existingPreset = allCatalogSpecies.find((s) => s.id === params.presetId);
    const isHybrid = Boolean(activeHybridInfo) || params.presetId.startsWith('hybrid_');

    let defaultName = activeAiDesignInfo?.name || existingPreset?.name || 'Especie Personalizada';
    let defaultSci = activeAiDesignInfo?.scientificName || existingPreset?.scientificName || 'Botanica nova';

    if (isHybrid && !activeAiDesignInfo) {
      const takenNames = [
        ...allCatalogSpecies.map((s) => s.name),
        ...savedModels.map((m) => m.name),
      ];
      const existingHybridCollision =
        !activeHybridInfo?.name ||
        allCatalogSpecies.some(
          (s) => s.name.trim().toLowerCase() === activeHybridInfo.name.trim().toLowerCase()
        );
      const invented = inventHybridSpeciesName({
        params,
        existingNames: takenNames,
      });
      defaultName = existingHybridCollision ? invented.name : activeHybridInfo!.name;
      defaultSci = existingHybridCollision
        ? invented.scientificName
        : activeHybridInfo?.scientificName || invented.scientificName;
    }

    const chosenName = window.prompt(
      isHybrid
        ? 'Nombre inventado para guardar esta nueva especie híbrida en tu Catálogo (IA / Creadas):'
        : 'Nombre para guardar esta especie en tu Catálogo (IA / Creadas):',
      defaultName
    );
    if (!chosenName || !chosenName.trim()) return;

    let thumbUrl = activeAiDesignInfo?.previewDataUrl;
    try {
      const shot = viewportRef.current?.captureThumbnail(280, 190);
      if (shot) thumbUrl = shot;
    } catch {
      // fallback
    }

    const finalName = chosenName.trim();
    const newId = `custom_created_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const savedPreset: SpeciesPreset = {
      id: newId,
      name: finalName,
      scientificName: defaultSci,
      category: 'Creadas por IA & Combinación de Elementos',
      description: isHybrid && activeHybridInfo?.lineage
        ? `Nueva especie híbrida (${activeHybridInfo.lineage}). Motor: ${params.engine}. Shaders: ${params.tonalMode}.`
        : `Especie botánica guardada desde el visor. Motor: ${params.engine}. Shaders: ${params.tonalMode}.`,
      params: {
        ...params,
        presetId: newId,
      },
    };

    const updated = saveCustomSpeciesToApp(savedPreset);
    setCustomSpeciesList(updated);
    setSelectedCategory('Creadas por IA & Combinación de Elementos');
    setCustomModelName(finalName);
    if (isHybrid) {
      setActiveHybridInfo((prev) => ({
        name: finalName,
        scientificName: defaultSci,
        lineage: prev?.lineage || 'Especie Híbrida Generativa',
      }));
    }
    setParams((prev) => ({ ...prev, presetId: newId }));
    showTempNotice(`💾 ¡Especie "${savedPreset.name}" (${defaultSci}) guardada en Catálogo!`);
  }, [activeAiDesignInfo, activeHybridInfo, allCatalogSpecies, savedModels, params, viewportRef, markUserInteraction, showTempNotice]);

  const updateQuality = useCallback(
    <K extends keyof QualitySettings>(key: K, value: QualitySettings[K]) => {
      markUserInteraction();
      setQuality((prev) => ({ ...prev, [key]: value }));
    },
    []
  );

  const updateIvyConfig = useCallback((patch: Partial<ClimbingIvyConfig>) => {
    markUserInteraction();
    setIsCanvasBlank(false);
    setParams((prev) => ({
      ...prev,
      ivyConfig: {
        ...DEFAULT_IVY_CONFIG,
        ...(prev.ivyConfig || {}),
        ...patch,
      },
    }));
  }, []);

  const normalizeLegacyPresetId = (id: string | undefined): string => {
    if (id && allCatalogSpecies.some((s) => s.id === id)) return id;
    return allCatalogSpecies[0]?.id || 'silver_birch';
  };

  const selectSpeciesPreset = (presetId: string) => {
    const resolvedId = normalizeLegacyPresetId(presetId);
    const found = allCatalogSpecies.find((s) => s.id === resolvedId);
    if (found) {
      setIsCanvasBlank(false);
      setActiveSavedModelId(null);
      setActiveHybridInfo(null);
      setActiveAiDesignInfo(null);
      setLeafEditorDraft(null);
      setCustomModelName(found.name.split(' (')[0]);
      setParams((prev) => ({
        ...DEFAULT_TREE_PARAMS,
        ...found.params,
        hideTrunk: false,
        hideCanopy: false,
        presetId: found.id,
        seed: prev.seed,
        sunElevation: prev.sunElevation,
        sunAzimuth: prev.sunAzimuth,
        representationStyle: found.params.representationStyle || 'botanical_leaves',
      }));
    }
  };

  // Capture live 3D thumbnail and save as a new model in Local Library
  const handleSaveNewLocalModel = useCallback(() => {
    const capturedThumb =
      viewportRef.current?.captureThumbnail(280, 190) ||
      generateMiniaturePreviewDataUrl(params, quality.backgroundColor, quality.groundColor);

    const isHybrid = Boolean(activeHybridInfo) || params.presetId.startsWith('hybrid_');
    let resolvedName = customModelName.trim();
    let resolvedSci = activeAiDesignInfo
      ? activeAiDesignInfo.scientificName
      : currentSpecies.scientificName;

    if (isHybrid && !activeAiDesignInfo) {
      const alreadySavedInLocal =
        !resolvedName ||
        savedModels.some(
          (m) => m.name.trim().toLowerCase() === resolvedName.toLowerCase()
        );
      const invented = inventHybridSpeciesName({
        params,
        existingNames: [
          ...allCatalogSpecies.map((s) => s.name),
          ...savedModels.map((m) => m.name),
        ],
      });
      if (alreadySavedInLocal) {
        resolvedName = invented.name;
        resolvedSci = invented.scientificName;
      } else {
        resolvedName = resolvedName || activeHybridInfo?.name || invented.name;
        resolvedSci = activeHybridInfo?.scientificName || invented.scientificName;
      }
    }

    const baseName =
      resolvedName ||
      (activeAiDesignInfo
        ? activeAiDesignInfo.name
        : activeHybridInfo
        ? activeHybridInfo.name
        : `${currentSpecies.name.split(' (')[0]} #${params.seed}`);

    const newEntry: SavedBotanicalModel = {
      id: `local_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      name: baseName,
      scientificName: resolvedSci,
      category: activeAiDesignInfo
        ? 'Diseño IA desde Imagen'
        : isHybrid
        ? 'Híbrido Generativo'
        : currentSpecies.category,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      thumbnailDataUrl: capturedThumb,
      params: { ...params },
      backgroundColor: quality.backgroundColor,
      groundColor: quality.groundColor,
      stats: {
        triangles: stats.triangles,
        treeHeightM: stats.treeHeightM,
        crownDiameterM: stats.crownDiameterM,
      },
    };

    setSavedModels((prev) => {
      const next = [newEntry, ...prev];
      saveModelsToStorage(next);
      return next;
    });
    setActiveSavedModelId(newEntry.id);
    setCustomModelName('');
    showTempNotice(`Guardado "${newEntry.name}" en Biblioteca Local`);
  }, [
    customModelName,
    activeAiDesignInfo,
    activeHybridInfo,
    allCatalogSpecies,
    savedModels,
    currentSpecies,
    params,
    quality.backgroundColor,
    quality.groundColor,
    stats,
    showTempNotice,
  ]);

  // Overwrite an existing saved model with current 3D params and fresh WebGL thumbnail
  const handleUpdateSavedModel = useCallback(
    (targetId: string) => {
      const capturedThumb =
        viewportRef.current?.captureThumbnail(280, 190) ||
        generateMiniaturePreviewDataUrl(params, quality.backgroundColor, quality.groundColor);

      setSavedModels((prev) => {
        const next = prev.map((m) => {
          if (m.id !== targetId) return m;
          return {
            ...m,
            name: customModelName.trim() ? customModelName.trim() : m.name,
            updatedAt: Date.now(),
            thumbnailDataUrl: capturedThumb,
            params: { ...params },
            backgroundColor: quality.backgroundColor,
            groundColor: quality.groundColor,
            stats: {
              triangles: stats.triangles,
              treeHeightM: stats.treeHeightM,
              crownDiameterM: stats.crownDiameterM,
            },
          };
        });
        saveModelsToStorage(next);
        return next;
      });
      showTempNotice('Modelo y miniatura 3D actualizados en local');
    },
    [customModelName, params, quality.backgroundColor, quality.groundColor, stats, showTempNotice]
  );

  // Load a saved model from Local Library into the 3D Studio
  const handleLoadSavedModel = useCallback(
    (model: SavedBotanicalModel) => {
      setIsCanvasBlank(false);
      setParams({
        ...DEFAULT_TREE_PARAMS,
        ...model.params,
        presetId: normalizeLegacyPresetId(model.params.presetId),
      });
      setQuality((prev) => ({
        ...prev,
        atmosphereSky: false,
        backgroundColor: model.backgroundColor || prev.backgroundColor,
        groundColor: model.groundColor || prev.groundColor,
      }));
      setActiveSavedModelId(model.id);
      setActiveHybridInfo(null);
      setActiveAiDesignInfo(null);
      setCustomModelName(model.name);
      showTempNotice(`Cargado: ${model.name}`);
    },
    [showTempNotice]
  );

  // Duplicate a saved model
  const handleDuplicateSavedModel = useCallback(
    (model: SavedBotanicalModel, e: React.MouseEvent) => {
      e.stopPropagation();
      const copy: SavedBotanicalModel = {
        ...model,
        id: `local_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
        name: `${model.name} (Copia)`,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      setSavedModels((prev) => {
        const next = [copy, ...prev];
        saveModelsToStorage(next);
        return next;
      });
      showTempNotice(`Duplicado: ${copy.name}`);
    },
    [showTempNotice]
  );

  // Delete a saved model from Local Library
  const handleDeleteSavedModel = useCallback(
    (id: string, e: React.MouseEvent) => {
      e.stopPropagation();
      setSavedModels((prev) => {
        const next = prev.filter((m) => m.id !== id);
        saveModelsToStorage(next);
        return next;
      });
      if (activeSavedModelId === id) {
        setActiveSavedModelId(null);
      }
      showTempNotice('Modelo eliminado de la biblioteca local');
    },
    [activeSavedModelId, showTempNotice]
  );

  // Import .json / .arborea.json models from local disk
  const handleImportFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = String(reader.result || '');
        const imported = parseImportedModelsJson(text);
        if (imported.length > 0) {
          setSavedModels((prev) => {
            const next = [...imported, ...prev];
            saveModelsToStorage(next);
            return next;
          });
          handleLoadSavedModel(imported[0]);
          showTempNotice(`${imported.length} modelo(s) importado(s) desde disco`);
        }
      } catch (err) {
        console.warn('Error importing JSON model library:', err);
        showTempNotice('Archivo JSON no válido');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const applyTonalPalette = (pal: TonalPalettePreset) => {
    setIsCanvasBlank(false);
    setParams((prev) => ({
      ...prev,
      tonalMode: pal.tonalMode,
      colorTrunk: pal.colorTrunk,
      colorLeafMain: pal.colorLeafMain,
      colorLeafTip: pal.colorLeafTip,
      colorFlower: pal.colorFlower,
      colorAccent: pal.colorAccent,
      emissiveIntensity: pal.emissiveIntensity,
      iridescenceAmount: pal.iridescenceAmount,
      patternScale: pal.patternScale,
      patternContrast: pal.patternContrast,
      wetnessGloss: pal.wetnessGloss,
      hueShift: 0,
      translucency: pal.translucency ?? 0,
      refractionIOR: pal.refractionIOR ?? prev.refractionIOR ?? 1.38,
      multiColorEnabled: pal.multiColorEnabled ?? false,
      multiColorPalette: pal.multiColorPalette ? [...pal.multiColorPalette] : prev.multiColorPalette,
    }));
  };

  const randomizePolychromeMottledStyle = () => {
    const mottledShaders: TonalShaderMode[] = [
      'spotted_orchid_mottled',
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
      'veined_vascular_rib',
      'phosphor_mycelial_rim',
      'voronoi_cracked',
      'iridescent_chitin',
    ];
    const palA =
      TONAL_PALETTE_PRESETS[Math.floor(Math.random() * TONAL_PALETTE_PRESETS.length)];
    const palB =
      TONAL_PALETTE_PRESETS[Math.floor(Math.random() * TONAL_PALETTE_PRESETS.length)];
    const shaderPick =
      Math.random() < 0.45
        ? palA.tonalMode === 'natural_botanical'
          ? mottledShaders[Math.floor(Math.random() * mottledShaders.length)]
          : palA.tonalMode
        : mottledShaders[Math.floor(Math.random() * mottledShaders.length)];
    setIsCanvasBlank(false);
    setParams((prev) => ({
      ...prev,
      tonalMode: shaderPick,
      colorTrunk: palA.colorTrunk,
      colorLeafMain: palA.colorLeafMain,
      colorLeafTip: palB.colorLeafTip,
      colorFlower: palB.colorFlower,
      colorAccent: palA.colorAccent === palA.colorLeafMain ? palB.colorAccent : palA.colorAccent,
      patternScale: Number((0.85 + Math.random() * 0.85).toFixed(2)),
      patternContrast: Number((0.72 + Math.random() * 0.25).toFixed(2)),
      emissiveIntensity: Number((0.18 + Math.random() * 0.55).toFixed(2)),
      iridescenceAmount: Number((0.15 + Math.random() * 0.55).toFixed(2)),
      hueShift: Math.round((Math.random() - 0.5) * 40),
    }));
    showTempNotice(`Combinación aplicada: ${TONAL_SHADER_META[shaderPick].short}`);
  };

  const applyBackgroundPreset = (bgPreset: BackgroundPreset) => {
    setQuality((prev) => ({
      ...prev,
      hdriEnvironment: 'none',
      atmosphereSky: false,
      backgroundColor: bgPreset.bg,
      groundColor: bgPreset.ground,
    }));
  };

  const applyHdriEnvironment = (hdriId: HdriEnvironmentId, syncBase = false) => {
    const meta = HDRI_ENVIRONMENT_META[hdriId] || HDRI_ENVIRONMENT_META.none;
    setQuality((prev) => ({
      ...prev,
      hdriEnvironment: hdriId,
      ...(hdriId !== 'none'
        ? {
            groundColor: meta.groundHex,
            ...(syncBase && meta.recommendedBase !== 'auto'
              ? { ecosystemBase: meta.recommendedBase, showGroundDisk: true }
              : {}),
          }
        : {}),
    }));
    showTempNotice(
      hdriId === 'none'
        ? 'Fondo cambiado a Color Sólido de Estudio'
        : `Panorama HDRI 360° activo: ${meta.short}`
    );
  };

  const randomizeSeed = () => {
    updateParam('seed', Math.floor(1000 + Math.random() * 9000));
  };

  const generateHybridVegetation = () => {
    const hybrid = synthesizeHybridSpecies(params.presetId);
    setIsCanvasBlank(false);
    setActiveSavedModelId(null);
    setActiveAiDesignInfo(null);
    setActiveHybridInfo({
      name: hybrid.hybridName,
      scientificName: hybrid.scientificName,
      lineage: hybrid.lineageSummary,
    });
    setCustomModelName(hybrid.hybridName);
    setParams((prev) => ({
      ...hybrid.params,
      presetId: `hybrid_${hybrid.params.seed}_${Date.now()}`,
      sunElevation: prev.sunElevation,
      sunAzimuth: prev.sunAzimuth,
      representationStyle: hybrid.params.representationStyle || 'botanical_leaves',
    }));
    showTempNotice(`Nuevo híbrido: ${hybrid.hybridName} (${hybrid.scientificName})`);
  };

  const runStep1Identification = useCallback(
    async (prepared: PreparedPlantImage, notesOverride?: string) => {
      latestAiUploadPreviewRef.current = prepared.previewDataUrl;
      const heuristicSeed = buildHeuristicIdentificationFromPrepared(prepared);
      setAiIdentification(heuristicSeed);
      if (aiProviderConfig.provider === 'local_vision_offline') {
        setAiIdentifying(false);
        return;
      }
      setAiIdentifying(true);
      try {
        const idPass = await identifySpeciesFirst(prepared, aiProviderConfig, notesOverride || '');
        if (latestAiUploadPreviewRef.current === prepared.previewDataUrl) {
          setAiIdentification(idPass);
        }
      } finally {
        if (latestAiUploadPreviewRef.current === prepared.previewDataUrl) {
          setAiIdentifying(false);
        }
      }
    },
    [aiProviderConfig]
  );

  const handleSelectAiImageFile = async (file: File | undefined | null) => {
    if (!file) return;
    setAiError(null);
    try {
      const prepared = await preparePlantImageForAI(file);
      setAiPreparedImage(prepared);
      // STAGE 1: Leave kingdom in 'auto' so Vision AI inspects the image freely unless user picks a category
      setAiSelectedKingdom('auto');
      setAiSelectedSubfamily('auto');
      void runStep1Identification(prepared);
    } catch (err: any) {
      setAiError(err?.message || 'No se pudo procesar la imagen seleccionada.');
    }
  };

  const updateAiConfig = useCallback((patch: Partial<AiProviderConfig>) => {
    setAiProviderConfig((prev) => {
      const next = { ...prev, ...patch };
      saveAiProviderConfig(next);
      return next;
    });
  }, []);

  const handleSelectAiProvider = useCallback((provider: AiProviderId) => {
    const meta = AI_PROVIDER_META[provider];
    setAiProviderConfig((prev) => {
      const next: AiProviderConfig = {
        ...prev,
        provider,
        endpointUrl: meta.defaultEndpoint || prev.endpointUrl,
        modelName: meta.defaultModel || prev.modelName,
      };
      saveAiProviderConfig(next);
      return next;
    });
    setDetectedLocalModels([]);
    setAiDetectStatus({ loading: false });
  }, []);

  const handleDetectLocalModels = useCallback(async () => {
    setAiDetectStatus({ loading: true, message: 'Buscando modelos locales...' });
    const res = await detectLocalAiModels(aiProviderConfig);
    setDetectedLocalModels(res.models);
    if (res.ok && res.models.length > 0 && !res.models.includes(aiProviderConfig.modelName)) {
      const preferredModel = res.models.find((m) => isVisionCapableModelName(m)) || res.models[0];
      updateAiConfig({ modelName: preferredModel });
    }
    setAiDetectStatus({
      loading: false,
      ok: res.ok,
      message: res.message,
    });
  }, [aiProviderConfig, updateAiConfig]);

  const applyDesignedBotanicalModel = (
    designed: AiPlantDesignResult,
    previewDataUrl = '',
    fallbackKingdom?: BotanicalKingdomId,
    fallbackSubfamily?: string
  ) => {
    // Refresh permanent custom elements, species & auto-saved modular parts lists
    setCustomElements(loadSavedCustomElements());
    setCustomSpeciesList(loadSavedCustomSpecies());
    setSavedPartModules(loadSavedPartsModules());

    setIsCanvasBlank(false);
    setActiveSavedModelId(null);
    setActiveHybridInfo(null);
    setActiveAiDesignInfo({
      name: designed.identifiedName,
      scientificName: designed.scientificName,
      summary: designed.reasoningSummary,
      previewDataUrl,
      providerUsed: designed.providerUsed,
      detectedKingdom:
        designed.detectedKingdom ||
        (aiSelectedKingdom !== 'auto' ? aiSelectedKingdom : fallbackKingdom),
      detectedSubfamily:
        designed.detectedSubfamily ||
        (aiSelectedSubfamily !== 'auto' ? aiSelectedSubfamily : fallbackSubfamily),
    });
    setCustomModelName(designed.identifiedName);
    setParams((prev) => ({
      ...designed.params,
      sunElevation: prev.sunElevation,
      sunAzimuth: prev.sunAzimuth,
    }));
    setQuality((prev) => ({
      ...prev,
      ecosystemBase: designed.recommendedBase,
      showGroundDisk: true,
      atmosphereSky: false,
      backgroundColor: designed.backgroundHex,
      groundColor: designed.groundHex,
    }));
    setAiModalOpen(false);
    selectPhase(designed.params.engine === 'custom_sculpt' ? 'sculpt' : 'anatomy');
    const newCount = designed.partLibraryReport?.newlySavedNames.length ?? 0;
    const reusedCount = designed.partLibraryReport?.reusedNames.length ?? 0;
    const partsNote =
      newCount > 0
        ? ` (+${newCount} parte${newCount > 1 ? 's' : ''} nueva${newCount > 1 ? 's' : ''} en Biblioteca)`
        : reusedCount > 0
        ? ` (${reusedCount} parte${reusedCount > 1 ? 's' : ''} reutilizada${reusedCount > 1 ? 's' : ''} de Biblioteca)`
        : '';
    showTempNotice(
      `Elemento "${designed.identifiedName}" creado con ${designed.providerUsed || 'IA'}${partsNote}`
    );
    window.setTimeout(() => {
      viewportRef.current?.setCameraPreset('overview');
      const thumb =
        viewportRef.current?.captureThumbnail(280, 190) ||
        previewDataUrl;
      const autoSavedEntry: SavedBotanicalModel = {
        id: `local_ai_${Date.now()}`,
        name: designed.identifiedName,
        scientificName: designed.scientificName,
        category: 'Creadas por IA & Combinación de Elementos',
        createdAt: Date.now(),
        updatedAt: Date.now(),
        thumbnailDataUrl: thumb,
        params: { ...designed.params },
        backgroundColor: designed.backgroundHex,
        groundColor: designed.groundHex,
        stats: {
          triangles: stats.triangles,
          treeHeightM: stats.treeHeightM,
          crownDiameterM: stats.crownDiameterM,
        },
      };
      setSavedModels((prev) => {
        const next = [autoSavedEntry, ...prev];
        saveModelsToStorage(next);
        return next;
      });
    }, 220);
  };

  const handleCreateFromText = async () => {
    if (!textSpeciesPrompt.trim() || isGeneratingText || aiLoading) return;
    setIsGeneratingText(true);
    setAiError(null);
    try {
      const designed = await designPlantFromTextWithAI(textSpeciesPrompt, aiSelectedKingdom);
      applyDesignedBotanicalModel(designed, '');
    } catch (err: any) {
      setAiError(err?.message || 'Error creando especie desde texto con Gemini.');
    } finally {
      setIsGeneratingText(false);
    }
  };

  const handleRunAiPlantDesign = async () => {
    if (!aiPreparedImage || aiLoading || isGeneratingText) return;
    setAiLoading(true);
    setAiError(null);
    try {
      // Only lock [reino:...] / [subfamilia:...] when the user explicitly selects a category instead of 'auto'
      const hierarchyTag =
        aiSelectedKingdom !== 'auto'
          ? `[reino:${aiSelectedKingdom}]${
              aiSelectedSubfamily !== 'auto' ? `[subfamilia:${aiSelectedSubfamily}]` : ''
            }`
          : '';
      const combinedNotes = `${hierarchyTag} ${aiUserNotes}`.trim();
      const confirmedStep1ForDesign =
        !aiIdentifying &&
        aiIdentification &&
        (Boolean(aiIdentification.userEdited) ||
          !String(aiIdentification.providerUsed || '').startsWith('Pre-escaneo'))
          ? aiIdentification
          : null;
      const designed = await designPlantFromImageWithAI(
        aiPreparedImage,
        combinedNotes,
        aiProviderConfig,
        aiDirectPhotoSculpt,
        confirmedStep1ForDesign
      );
      applyDesignedBotanicalModel(
        designed,
        aiPreparedImage.previewDataUrl,
        aiPreparedImage.detectedKingdom,
        aiPreparedImage.detectedSubfamily
      );
    } catch (err: any) {
      setAiError(
        err?.message || 'Error al analizar la imagen con IA. Inténtalo de nuevo.'
      );
    } finally {
      setAiLoading(false);
    }
  };

  const inferDefaultCustomElement = useCallback((p: TreeParams): CustomBotanicalElement => {
    if (p.customElement) return p.customElement;
    const stemStructure: StemStructureType =
      p.engine === 'weeping'
        ? 'weeping_willow'
        : p.engine === 'palm'
        ? 'herbaceous_curved_stalk'
        : p.engine === 'bamboo'
        ? 'segmented_bamboo_equisetum'
        : p.engine === 'rosette'
        ? 'rosette_cluster'
        : p.engine === 'cactus'
        ? 'thorny_horn_crown'
        : 'sympodial_tree';
    const canopyElement: CanopyElementType =
      p.engine === 'palm'
        ? 'pinnate_fern_palm_fronds'
        : p.engine === 'rosette'
        ? 'succulent_fleshy_rosettes'
        : p.foliageType === 'blossom_clusters'
        ? 'custom_flower_corolla'
        : p.foliageType === 'alien_umbrella_caps'
        ? 'custom_fungi_cap'
        : p.foliageType === 'fronds_pinnate' || p.foliageType === 'fronds_palmate' || p.foliageType === 'fronds_fern'
        ? 'pinnate_fern_palm_fronds'
        : 'custom_leaf_lamina';
    const hangingElement: HangingElementType =
      p.engine === 'weeping' || p.foliageType === 'weeping_strands' ? 'weeping_filaments' : 'none';
    return {
      id: `elem_custom_${Date.now()}`,
      name: `Elemento Modular #${p.seed}`,
      scientificName: 'Botanica modularis sp.',
      description: 'Combinación modular de tallo, copa, superficie y filamentos.',
      createdAt: Date.now(),
      stemStructure,
      canopyElement,
      surfaceElement: 'smooth_striated',
      hangingElement,
      lobeCount: 6,
      cupDepth: 0.45,
      spiralTurns: 1.25,
      spiralArms: Math.max(2, p.branchCount || 5),
      stemCount: Math.max(2, p.branchCount || 5),
      trunkBentS: 0.25,
      branchSpread: 0.65,
      branchDroop: p.engine === 'weeping' ? 0.55 : 0.15,
      capDomeHeight: 0.56,
      capSpotDensity: 0.45,
      gillCount: 20,
      petalOpenness: 0.4,
      leafSerration: 0.35,
      thornDensity: p.engine === 'cactus' ? 0.75 : 0.1,
      thornLength: 0.9,
      filamentCount: hangingElement === 'none' ? 8 : 24,
      filamentLength: 1.2,
      padLayers: 6,
    };
  }, []);

  const updateCustomPart = useCallback(
    (patch: Partial<CustomBotanicalElement>) => {
      setIsCanvasBlank(false);
      setParams((prev) => {
        const base = inferDefaultCustomElement(prev);
        const touchesCanopyShape =
          patch.canopyElement !== undefined ||
          patch.petalContourProfile !== undefined ||
          patch.latheProfileRadii !== undefined ||
          patch.synthesizedHeadTopology !== undefined;
        return {
          ...prev,
          engine: 'composed_custom',
          foliageType:
            prev.engine === 'composed_custom' && prev.foliageType
              ? prev.foliageType
              : 'ai_custom_element',
          ...(touchesCanopyShape ? { customLeaf: undefined } : {}),
          customElement: {
            ...base,
            ...patch,
          },
        };
      });
    },
    [inferDefaultCustomElement]
  );

  const ensureSculptConfigForParams = useCallback(
    (p: TreeParams): CustomSculptTreeConfig => {
      if (p.engine === 'custom_sculpt' && p.sculptTree) {
        return p.sculptTree;
      }
      const preset = allCatalogSpecies.find((s) => s.id === p.presetId);
      return extractSculptConfigFromPreset(p, quality.polygonLod, preset?.name);
    },
    [allCatalogSpecies, quality.polygonLod]
  );

  const handleStartSculptFromScratch = useCallback(() => {
    markUserInteraction();
    setHighlightedPart(null);
    setIsCanvasBlank(false);
    setSelectedSculptLimbId(null);
    setActiveAiDesignInfo(null);
    setParams((prev) => {
      const blank = createBlankSculptConfig();
      const prevSculpt = prev.engine === 'custom_sculpt' ? prev.sculptTree : undefined;
      const preservedSculpt = prevSculpt
        ? {
            ...blank,
            activeLimbArchetype: prevSculpt.activeLimbArchetype || 'wood',
            trunkBarkType: prevSculpt.trunkBarkType,
            trunkColor: prevSculpt.trunkColor,
            trunkSecondaryColor: prevSculpt.trunkSecondaryColor,
            rootBarkType: prevSculpt.rootBarkType,
            rootColor: prevSculpt.rootColor,
            trunkVariation: prevSculpt.trunkVariation,
            trunkRoughness: prevSculpt.trunkRoughness,
            leaves: {
              ...blank.leaves,
              tonalMode: prevSculpt.leaves.tonalMode,
              colorMain: prevSculpt.leaves.colorMain,
              colorTip: prevSculpt.leaves.colorTip,
              translucency: prevSculpt.leaves.translucency,
            },
            flowers: {
              ...blank.flowers,
              tonalMode: prevSculpt.flowers.tonalMode,
              colorPetal: prevSculpt.flowers.colorPetal,
              colorCenter: prevSculpt.flowers.colorCenter,
              translucency: prevSculpt.flowers.translucency,
            },
            seeds: {
              ...blank.seeds,
              tonalMode: prevSculpt.seeds.tonalMode,
            },
            fruits: {
              ...blank.fruits,
              tonalMode: prevSculpt.fruits.tonalMode,
              translucency: prevSculpt.fruits.translucency,
            },
          }
        : blank;
      return {
        ...prev,
        presetId: `custom_sculpt_blank_${Date.now().toString(36)}`,
        engine: 'custom_sculpt',
        foliageType: 'none',
        barkType: preservedSculpt.trunkBarkType,
        colorTrunk: preservedSculpt.trunkColor,
        tonalMode: preservedSculpt.leaves.tonalMode,
        vineEnabled: false,
        ivyConfig: prev.ivyConfig ? { ...prev.ivyConfig, enabled: false } : undefined,
        trimmedPruneSpheres: [],
        freehandSplinePts: [],
        sculptTree: preservedSculpt,
      };
    });
    selectPhase('sculpt', { keepTool: true });
    setFreehandTool('sculpt_trunk');
    showTempNotice('Modo Desde Cero activo: elige shader o dibuja el tronco en el visor 3D');
  }, [showTempNotice, selectPhase]);

  const handleLoadStarterSculptTemplate = useCallback(() => {
    markUserInteraction();
    setHighlightedPart(null);
    const starter = createStarterSculptConfig();
    setIsCanvasBlank(false);
    setSelectedSculptLimbId(starter.limbs[0]?.id || null);
    setParams((prev) => ({
      ...prev,
      presetId: `custom_sculpt_starter_${Date.now().toString(36)}`,
      engine: 'custom_sculpt',
      foliageType: 'none',
      barkType: starter.trunkBarkType,
      colorTrunk: starter.trunkColor,
      tonalMode: starter.leaves.tonalMode,
      vineEnabled: false,
      trimmedPruneSpheres: [],
      freehandSplinePts: [],
      sculptTree: starter,
    }));
    selectPhase('sculpt', { keepTool: true });
    setFreehandTool('sculpt_edit');
    showTempNotice('Plantilla base 3D cargada: añade ramas o mueve nodos');
  }, [showTempNotice, selectPhase]);

  const handleLoadMegaTuleSculptTemplate = useCallback(() => {
    markUserInteraction();
    setHighlightedPart(null);
    const mega = createMegaTuleSculptConfig();
    setIsCanvasBlank(false);
    setSelectedSculptLimbId(mega.limbs[0]?.id || null);
    setParams((prev) => ({
      ...prev,
      presetId: `custom_sculpt_mega_tule_${Date.now().toString(36)}`,
      engine: 'custom_sculpt',
      foliageType: 'none',
      barkType: mega.trunkBarkType,
      colorTrunk: mega.trunkColor,
      tonalMode: mega.leaves.tonalMode,
      vineEnabled: false,
      trimmedPruneSpheres: [],
      freehandSplinePts: [],
      sculptTree: mega,
    }));
    selectPhase('sculpt', { keepTool: true });
    setFreehandTool('sculpt_edit');
    showTempNotice('🏛️ Mega-Tronco Colosal del Tule cargado en el visor 3D');
  }, [showTempNotice, selectPhase]);

  const handleConvertPresetToSculpt = useCallback(() => {
    markUserInteraction();
    setHighlightedPart(null);
    setIsCanvasBlank(false);
    const preset = allCatalogSpecies.find((s) => s.id === params.presetId);
    const extracted = extractSculptConfigFromPreset(params, quality.polygonLod, preset?.name);
    setSelectedSculptLimbId(extracted.limbs[0]?.id || null);
    setParams((prev) => ({
      ...prev,
      presetId: prev.presetId.startsWith('custom_sculpt_')
        ? prev.presetId
        : `custom_sculpt_${prev.presetId}_${Date.now().toString(36)}`,
      engine: 'custom_sculpt',
      trimmedPruneSpheres: [],
      freehandSplinePts: [],
      sculptTree: extracted,
    }));
    selectPhase('sculpt', { keepTool: true });
    setFreehandTool('sculpt_edit');
    showTempNotice('Preset convertido a esqueleto 3D editable');
  }, [params, allCatalogSpecies, quality.polygonLod, showTempNotice, selectPhase]);

  const activateSculptTool = useCallback(
    (tool: FreehandToolMode) => {
      if (tool.startsWith('sculpt_') && params.engine !== 'custom_sculpt') {
        handleConvertPresetToSculpt();
      }
      if (tool === 'sculpt_edit' && !selectedSculptLimbId) {
        const curLimbs = params.sculptTree?.limbs;
        if (curLimbs && curLimbs.length > 0) {
          setSelectedSculptLimbId(curLimbs[0].id);
        }
      }
      setFreehandTool(tool);
    },
    [params.engine, params.sculptTree?.limbs, selectedSculptLimbId, handleConvertPresetToSculpt]
  );

  const handleUpdateSculptConfig = useCallback(
    (patch: Partial<CustomSculptTreeConfig>) => {
      setIsCanvasBlank(false);
      setParams((prev) => {
        const patchKeys = Object.keys(patch);
        const isVeteranOrKnotsOnly =
          prev.engine !== 'custom_sculpt' &&
          patchKeys.length > 0 &&
          patchKeys.every((k) => k === 'veteranTrunk' || k === 'knots');
        if (isVeteranOrKnotsOnly) {
          const baseSculpt = prev.sculptTree || createBlankSculptConfig();
          return {
            ...prev,
            sculptTree: {
              ...baseSculpt,
              ...patch,
            },
          };
        }
        const cur = ensureSculptConfigForParams(prev);
        const nextSculpt: CustomSculptTreeConfig = {
          ...cur,
          ...patch,
        };
        // Per-limb overrides (frozen when a preset is converted) take priority over the
        // global config in the builder, so propagate explicit shader choices to every limb.
        const touchesLimbShader =
          patch.trunkBarkType !== undefined ||
          patch.rootBarkType !== undefined ||
          patch.trunkColor !== undefined ||
          patch.rootColor !== undefined ||
          patch.trunkSecondaryColor !== undefined ||
          patch.leaves?.tonalMode !== undefined ||
          patch.leaves?.colorMain !== undefined ||
          patch.leaves?.colorTip !== undefined;
        if (touchesLimbShader && !patch.limbs && Array.isArray(nextSculpt.limbs)) {
          nextSculpt.limbs = nextSculpt.limbs.map((l) => {
            const isRoot = l.kind === 'root';
            const nl: SculptLimbNode = { ...l };
            if (isRoot) {
              if (patch.rootBarkType !== undefined) nl.barkTypeOverride = patch.rootBarkType;
              if (patch.rootColor !== undefined) nl.colorOverride = patch.rootColor;
            } else {
              if (patch.trunkBarkType !== undefined) nl.barkTypeOverride = patch.trunkBarkType;
              if (patch.trunkColor !== undefined) nl.colorOverride = patch.trunkColor;
            }
            if (patch.trunkSecondaryColor !== undefined) nl.secondaryColorOverride = patch.trunkSecondaryColor;
            if (patch.leaves?.tonalMode !== undefined) nl.leafTonalModeOverride = patch.leaves.tonalMode;
            if (patch.leaves?.colorMain !== undefined) nl.leafColorMainOverride = patch.leaves.colorMain;
            if (patch.leaves?.colorTip !== undefined) nl.leafColorTipOverride = patch.leaves.colorTip;
            return nl;
          });
        }
        return {
          ...prev,
          engine: 'custom_sculpt',
          barkType: patch.trunkBarkType ?? prev.barkType,
          colorTrunk: patch.trunkColor ?? prev.colorTrunk,
          tonalMode: patch.leaves?.tonalMode ?? prev.tonalMode,
          sculptTree: nextSculpt,
          windDirectionDeg: patch.windDirectionDeg ?? prev.windDirectionDeg,
        };
      });
    },
    [ensureSculptConfigForParams]
  );

  const measureSculptNaturalExtent = useCallback((limbs: SculptLimbNode[]) => {
    let naturalHeight = 0;
    let naturalRadius = 0;
    limbs.forEach((l) => {
      if (l.kind === 'trunk' && l.radiusStart > naturalRadius) naturalRadius = l.radiusStart;
      if (l.kind !== 'root') {
        l.points.forEach((pt) => {
          if (pt.y > naturalHeight) naturalHeight = pt.y;
        });
      }
    });
    return {
      naturalHeight: naturalHeight < 0.5 ? 5.0 : naturalHeight,
      naturalRadius: naturalRadius <= 0 ? 0.35 : naturalRadius,
    };
  }, []);

  const syncSculptTreeParams = useCallback(
    (prev: TreeParams, cur: CustomSculptTreeConfig, nextLimbs: SculptLimbNode[]): TreeParams => {
      const oldExt = measureSculptNaturalExtent(cur.limbs);
      const newExt = measureSculptNaturalExtent(nextLimbs);
      const radiusMult = prev.radius > 0 ? prev.radius / oldExt.naturalRadius : 1.0;
      const heightMult = prev.height > 0 ? prev.height / oldExt.naturalHeight : 1.0;
      const hasAnyTrunks = nextLimbs.some((l) => l.kind === 'trunk');
      return {
        ...prev,
        engine: 'custom_sculpt',
        ...(hasAnyTrunks
          ? {
              radius: Number(Math.max(0.05, newExt.naturalRadius * radiusMult).toFixed(3)),
              height: Number(Math.max(0.4, newExt.naturalHeight * heightMult).toFixed(2)),
            }
          : {}),
        sculptTree: {
          ...cur,
          limbs: nextLimbs,
        },
      };
    },
    [measureSculptNaturalExtent]
  );

  const handleAddSculptLimb = useCallback(
    (newLimb: SculptLimbNode) => {
      markUserInteraction();
      setIsCanvasBlank(false);
      setSelectedSculptLimbId(newLimb.id);
      setParams((prev) => {
        const cur = ensureSculptConfigForParams(prev);
        const existingTrunks = cur.limbs.filter((l) => l.kind === 'trunk');
        const parentLimb = newLimb.parentId ? cur.limbs.find((l) => l.id === newLimb.parentId) : undefined;
        const toolArch =
          cur.activeLimbArchetype ||
          (cur.trunkBarkType === 'palm_ringed_bark' || cur.trunkBarkType === 'palm_rings'
            ? 'palm'
            : cur.trunkBarkType === 'bamboo_culm'
            ? 'bamboo'
            : cur.trunkBarkType === 'cactus_ribs'
            ? 'cactus'
            : 'wood');

        // Freeze independent shaders & structural archetype onto each drawn limb so choosing a new shader
        // later NEVER mutates previously created trunks/branches already in the 3D viewport!
        const stampedLimb: SculptLimbNode = {
          ...newLimb,
          limbArchetype: newLimb.limbArchetype || parentLimb?.limbArchetype || toolArch,
          baseContour:
            newLimb.baseContour ||
            (newLimb.kind === 'trunk' ? cur.activeBaseContour || undefined : undefined),
          barkTypeOverride:
            newLimb.barkTypeOverride ||
            parentLimb?.barkTypeOverride ||
            (newLimb.kind === 'root' ? cur.rootBarkType : cur.trunkBarkType),
          colorOverride:
            newLimb.colorOverride ||
            parentLimb?.colorOverride ||
            (newLimb.kind === 'root' ? cur.rootColor : cur.trunkColor),
          secondaryColorOverride:
            newLimb.secondaryColorOverride ||
            parentLimb?.secondaryColorOverride ||
            cur.trunkSecondaryColor,
          leafShapeOverride:
            newLimb.leafShapeOverride ||
            parentLimb?.leafShapeOverride ||
            ((newLimb.limbArchetype || toolArch) === 'palm'
              ? cur.leaves.shape.startsWith('palm_')
                ? cur.leaves.shape
                : 'palm_pinnate_coconut'
              : (newLimb.limbArchetype || toolArch) === 'bamboo'
              ? 'bamboo_culm_spray'
              : (newLimb.limbArchetype || toolArch) === 'cactus'
              ? 'succulent_rosette_agave'
              : cur.leaves.shape),
          leafTonalModeOverride:
            newLimb.leafTonalModeOverride ||
            parentLimb?.leafTonalModeOverride ||
            cur.leaves.tonalMode,
          leafColorMainOverride:
            newLimb.leafColorMainOverride ||
            parentLimb?.leafColorMainOverride ||
            cur.leaves.colorMain,
          leafColorTipOverride:
            newLimb.leafColorTipOverride ||
            parentLimb?.leafColorTipOverride ||
            cur.leaves.colorTip,
        };

        // Case A: First trunk drawn from scratch -> adopt its drawn height & radius so heightScale === 1.0 (zero stretch!)
        if (existingTrunks.length === 0 && stampedLimb.kind === 'trunk') {
          const maxDrawnY = Math.max(0.5, ...stampedLimb.points.map((pt) => pt.y));
          return {
            ...prev,
            engine: 'custom_sculpt',
            height: Number(maxDrawnY.toFixed(2)),
            radius: Number(Math.max(0.05, stampedLimb.radiusStart).toFixed(3)),
            sculptTree: {
              ...cur,
              limbs: [...cur.limbs, stampedLimb],
            },
          };
        }

        // Case B: Adding limbs onto an existing sculpt tree -> convert world-space drawn points back into
        // the tree's local space AND keep p.radius / p.height synced so thicker trunks NEVER shrink existing ones!
        const oldExt = measureSculptNaturalExtent(cur.limbs);
        const effHeight = prev.height > 0 ? prev.height : oldExt.naturalHeight;
        const heightScale = effHeight / oldExt.naturalHeight;
        const effRadius = prev.radius > 0 ? prev.radius : oldExt.naturalRadius;
        const radiusScale = effRadius / oldExt.naturalRadius;
        const widthScale = radiusScale * (1.0 + (heightScale - 1.0) * 0.15);
        const effRootLenMult = (prev.rootLength ?? 1.2) * (cur.rootLength ?? 1.0);
        const effRootThickMult = (prev.rootThickness ?? 1.0) * (cur.rootThickness ?? 1.0);

        const invLimb: SculptLimbNode =
          stampedLimb.kind === 'root'
            ? {
                ...stampedLimb,
                points: stampedLimb.points.map((pt) => ({
                  x: Number((pt.x / Math.max(0.05, effRootLenMult)).toFixed(3)),
                  y: Number((pt.y / Math.max(0.05, effRootLenMult)).toFixed(3)),
                  z: Number((pt.z / Math.max(0.05, effRootLenMult)).toFixed(3)),
                })),
                radiusStart: Number((stampedLimb.radiusStart / Math.max(0.05, effRootThickMult)).toFixed(3)),
                radiusEnd: Number((stampedLimb.radiusEnd / Math.max(0.05, effRootThickMult)).toFixed(3)),
              }
            : {
                ...stampedLimb,
                points: stampedLimb.points.map((pt) => ({
                  x: Number((pt.x / Math.max(0.05, widthScale)).toFixed(3)),
                  y: Number((pt.y / Math.max(0.05, heightScale)).toFixed(3)),
                  z: Number((pt.z / Math.max(0.05, widthScale)).toFixed(3)),
                })),
                radiusStart: Number((stampedLimb.radiusStart / Math.max(0.05, radiusScale)).toFixed(3)),
                radiusEnd: Number((stampedLimb.radiusEnd / Math.max(0.05, radiusScale)).toFixed(3)),
              };

        return syncSculptTreeParams(prev, cur, [...cur.limbs, invLimb]);
      });
      if (newLimb.kind === 'trunk') {
        showTempNotice('Tronco dibujado: cambia a 🌿 Rama / Ramita para añadir ramas');
      } else if (newLimb.kind === 'root') {
        showTempNotice('Raíz añadida al tronco');
      } else {
        showTempNotice(`${newLimb.kind === 'twig' ? 'Ramita' : 'Rama'} Nv.${newLimb.level} añadida`);
      }
    },
    [ensureSculptConfigForParams, measureSculptNaturalExtent, syncSculptTreeParams]
  );

  const handleUpdateSculptLimb = useCallback(
    (limbId: string, patch: Partial<SculptLimbNode>) => {
      setParams((prev) => {
        const cur = ensureSculptConfigForParams(prev);
        const nextLimbs = cur.limbs.map((l) => (l.id === limbId ? { ...l, ...patch } : l));
        return syncSculptTreeParams(prev, cur, nextLimbs);
      });
    },
    [ensureSculptConfigForParams, syncSculptTreeParams]
  );

  const handleUpdateSculptLimbPoint = useCallback(
    (limbId: string, pointIndex: number, pos: SculptControlPoint, _isFinal: boolean) => {
      setParams((prev) => {
        const cur = ensureSculptConfigForParams(prev);
        return {
          ...prev,
          engine: 'custom_sculpt',
          sculptTree: {
            ...cur,
            limbs: cur.limbs.map((l) => {
              if (l.id !== limbId) return l;
              if (pointIndex === 0 && l.parentId) {
                const parentLimb = cur.limbs.find((pLimb) => pLimb.id === l.parentId);
                if (parentLimb && parentLimb.points.length >= 2) {
                  let bestT = l.parentT ?? 0.5;
                  let bestDistSq = Infinity;
                  let bestAnchor = pos;
                  const segs = parentLimb.points.length - 1;
                  for (let seg = 0; seg < segs; seg++) {
                    const a = parentLimb.points[seg];
                    const b = parentLimb.points[seg + 1];
                    const abx = b.x - a.x;
                    const aby = b.y - a.y;
                    const abz = b.z - a.z;
                    const abLenSq = Math.max(1e-6, abx * abx + aby * aby + abz * abz);
                    const rawProj =
                      ((pos.x - a.x) * abx + (pos.y - a.y) * aby + (pos.z - a.z) * abz) /
                      abLenSq;
                    const localU = Math.max(0, Math.min(1, rawProj));
                    const cand = {
                      x: a.x + abx * localU,
                      y: a.y + aby * localU,
                      z: a.z + abz * localU,
                    };
                    const dx = cand.x - pos.x;
                    const dy = cand.y - pos.y;
                    const dz = cand.z - pos.z;
                    const dSq = dx * dx + dy * dy + dz * dz;
                    if (dSq < bestDistSq) {
                      bestDistSq = dSq;
                      bestT = Math.max(0.04, Math.min(0.98, (seg + localU) / segs));
                      bestAnchor = cand;
                    }
                  }
                  const oldBase = l.points[0] || bestAnchor;
                  const shiftX = bestAnchor.x - oldBase.x;
                  const shiftY = bestAnchor.y - oldBase.y;
                  const shiftZ = bestAnchor.z - oldBase.z;
                  const shiftedPts = l.points.map((pt, idx) =>
                    idx === 0
                      ? bestAnchor
                      : {
                          x: Number((pt.x + shiftX).toFixed(3)),
                          y: Number(Math.max(-0.08, pt.y + shiftY).toFixed(3)),
                          z: Number((pt.z + shiftZ).toFixed(3)),
                        }
                  );
                  return {
                    ...l,
                    parentT: Number(bestT.toFixed(3)),
                    points: shiftedPts,
                  };
                }
              }
              const nextPts = l.points.map((pt, idx) => (idx === pointIndex ? pos : pt));
              return { ...l, points: nextPts };
            }),
          },
        };
      });
    },
    [ensureSculptConfigForParams]
  );

  const handleDeleteSculptLimb = useCallback(
    (limbId: string) => {
      setParams((prev) => {
        const cur = ensureSculptConfigForParams(prev);
        const toDelete = new Set<string>([limbId]);
        let added = true;
        while (added) {
          added = false;
          for (const l of cur.limbs) {
            if (l.parentId && toDelete.has(l.parentId) && !toDelete.has(l.id)) {
              toDelete.add(l.id);
              added = true;
            }
          }
        }
        const nextLimbs = cur.limbs.filter((l) => !toDelete.has(l.id));
        return syncSculptTreeParams(prev, cur, nextLimbs);
      });
      if (selectedSculptLimbId === limbId) {
        setSelectedSculptLimbId(null);
      }
      showTempNotice('Extremidad eliminada junto con sus sub-ramas');
    },
    [ensureSculptConfigForParams, syncSculptTreeParams, selectedSculptLimbId]
  );

  const handleDeleteSelectedPart = useCallback((): boolean => {
    markUserInteraction();
    if (params.engine === 'custom_sculpt' && selectedSculptLimbId) {
      handleDeleteSculptLimb(selectedSculptLimbId);
      setHighlightedPart(null);
      return true;
    }
    if (selectedProceduralBranchId) {
      const targetId = selectedProceduralBranchId;
      setParams((prev) => {
        const prevMap = prev.branchOverrides || {};
        const prevNode = prevMap[targetId] || { nodeId: targetId };
        return {
          ...prev,
          branchOverrides: {
            ...prevMap,
            [targetId]: {
              ...prevNode,
              pruned: true,
            },
          },
        };
      });
      setSelectedProceduralBranchId(null);
      showTempNotice('Rama eliminada (Ctrl+Z para deshacer)');
      return true;
    }
    if (!highlightedPart) return false;

    const part = highlightedPart;
    setParams((prev) => {
      if (part === 'canopy') {
        return {
          ...prev,
          foliageType: 'none',
          hideCanopy: true,
          customLeaf: null,
          sculptTree: prev.sculptTree
            ? {
                ...prev.sculptTree,
                leaves: { ...prev.sculptTree.leaves, enabled: false },
                flowers: { ...prev.sculptTree.flowers, enabled: false },
                seeds: { ...prev.sculptTree.seeds, enabled: false },
                fruits: { ...prev.sculptTree.fruits, enabled: false },
              }
            : prev.sculptTree,
        };
      }
      if (part === 'trunk') {
        return {
          ...prev,
          hideTrunk: true,
        };
      }
      if (part === 'roots') {
        return {
          ...prev,
          showRoots: false,
          rootCount: 0,
          customElement: prev.customElement
            ? {
                ...prev.customElement,
                hangingElement: 'none',
                synthesizedBasalFoliage: 'none',
              }
            : prev.customElement,
          sculptTree: prev.sculptTree
            ? {
                ...prev.sculptTree,
                rootsEnabled: false,
                limbs: prev.sculptTree.limbs.filter((l) => l.kind !== 'root'),
              }
            : prev.sculptTree,
        };
      }
      if (part === 'ecosystem_base') {
        return {
          ...prev,
          ecosystemBase: 'none',
        };
      }
      return prev;
    });
    setHighlightedPart(null);
    const labelMap: Record<ViewportHitPart, string> = {
      canopy: 'Copa / Hojas eliminadas',
      trunk: 'Tronco eliminado',
      roots: 'Raíces / Base eliminadas',
      ecosystem_base: 'Terreno / Base 3D eliminado',
    };
    showTempNotice(`${labelMap[part]} (Ctrl+Z para deshacer)`);
    return true;
  }, [
    markUserInteraction,
    params.engine,
    selectedSculptLimbId,
    selectedProceduralBranchId,
    highlightedPart,
    handleDeleteSculptLimb,
    showTempNotice,
  ]);
  deleteSelectedPartRef.current = handleDeleteSelectedPart;

  const handleAddWoodKnot = useCallback(
    (knot: ManualWoodKnot) => {
      setParams((prev) => {
        const cur = ensureSculptConfigForParams(prev);
        const curKnots = cur.knots || {
          enabled: true,
          density: 0.45,
          size: 0.85,
          holeDepth: 0.65,
          manualKnots: [],
        };
        const existing = curKnots.manualKnots || [];
        return {
          ...prev,
          engine: 'custom_sculpt',
          sculptTree: {
            ...cur,
            knots: {
              ...curKnots,
              enabled: true,
              manualKnots: [...existing.slice(-24), knot],
            },
          },
        };
      });
      showTempNotice('🪵 Nudo de madera esculpido en la rama');
    },
    [ensureSculptConfigForParams]
  );

  const handleRemoveWoodKnot = useCallback(
    (knotId: string) => {
      setParams((prev) => {
        const cur = ensureSculptConfigForParams(prev);
        if (!cur.knots?.manualKnots) return prev;
        return {
          ...prev,
          engine: 'custom_sculpt',
          sculptTree: {
            ...cur,
            knots: {
              ...cur.knots,
              manualKnots: cur.knots.manualKnots.filter((k) => k.id !== knotId),
            },
          },
        };
      });
      showTempNotice('🗑️ Nudo eliminado');
    },
    [ensureSculptConfigForParams]
  );

  const prehistoricPresets = allCatalogSpecies.filter(
    (s) => s.category === 'Flora Prehistórica (Paleozoico & Mesozoico)'
  );

  const speciesQueryNorm = speciesSearchQuery.trim().toLowerCase();
  const filteredSpecies = allCatalogSpecies.filter((s) => {
    if (selectedCategory !== 'Todas' && s.category !== selectedCategory) return false;
    if (selectedCategory === 'Flora Prehistórica (Paleozoico & Mesozoico)') {
      if (prehistoricEraFilter === 'paleozoic' && !s.description.includes('[Paleozoico')) {
        return false;
      }
      if (prehistoricEraFilter === 'mesozoic' && !s.description.includes('[Mesozoico')) {
        return false;
      }
    }
    if (
      speciesQueryNorm &&
      !s.name.toLowerCase().includes(speciesQueryNorm) &&
      !s.scientificName.toLowerCase().includes(speciesQueryNorm) &&
      !s.description.toLowerCase().includes(speciesQueryNorm) &&
      !s.category.toLowerCase().includes(speciesQueryNorm)
    ) {
      return false;
    }
    return true;
  });

  const underwaterBgPresets = BACKGROUND_PRESETS.filter((b) =>
    ['coral_reef_turquoise', 'kelp_emerald_depth', 'abyssal_trench'].includes(b.id)
  );

  const tonalModeNow: TonalShaderMode =
    params.engine === 'custom_sculpt'
      ? params.sculptTree?.leaves?.tonalMode || params.tonalMode || 'natural_botanical'
      : params.tonalMode || 'natural_botanical';

  return (
    <div className="w-screen h-screen overflow-hidden bg-[#0a0f16] text-slate-100 flex flex-col select-none">
      {/* Hidden File Input for Local Disk JSON Import */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,.arborea.json"
        onChange={handleImportFileChange}
        className="hidden"
      />

      {/* Hidden File Input for AI Plant Image Upload */}
      <input
        ref={aiFileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) {
            handleSelectAiImageFile(f);
            setAiModalOpen(true);
          }
          e.target.value = '';
        }}
        className="hidden"
      />

      {/* Top Navigation Bar with Categorized Collapsible Persianas (No Horizontal Scroll) */}
      {!isCaptureMode && (
      <header ref={topMenuRef} className="shrink-0 bg-[#0d141d] border-b border-slate-800/80 px-2.5 py-1.5 flex items-center justify-between gap-2 z-40 relative select-none">
        {/* Left: Brand + Active Phase Window Toggle */}
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="font-bold tracking-tight text-xs text-emerald-400 whitespace-nowrap">
            Arborea Pro
          </span>
          <button
            type="button"
            onClick={() => setSidebarOpen((prev) => !prev)}
            className={`px-2 py-1 rounded text-[10.5px] font-medium flex items-center gap-1 cursor-pointer border whitespace-nowrap transition-colors ${
              sidebarOpen
                ? 'bg-slate-800/90 hover:bg-slate-700 text-emerald-300 border-slate-700/80'
                : 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 border-emerald-500/45'
            }`}
            title="Mostrar / Ocultar ventana de fase activa (Tecla H)"
          >
            {sidebarOpen ? (
              <>
                <PanelLeftClose className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Ocultar</span>
              </>
            ) : (
              <>
                <PanelLeftOpen className="w-3.5 h-3.5" />
                <span>{PHASE_META[activePhase].shortLabel}</span>
              </>
            )}
          </button>
        </div>

        {/* Center: Categorized Menus with Dropdown Persianas (Auto-close upon option click) */}
        <div className="flex items-center gap-1.5">
          {/* Persiana 1: Fases de Trabajo */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenTopMenu(openTopMenu === 'phases' ? null : 'phases')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer border transition-all ${
                openTopMenu === 'phases'
                  ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200 shadow-sm'
                  : 'bg-[#080d14] border-slate-800 hover:border-slate-700 text-slate-200 hover:text-white'
              }`}
              title="Fases de Trabajo 3D: Especies, Modelar, Anatomía, Hojas, Shaders..."
            >
              <span className="text-[12px] leading-none">{PHASE_META[activePhase].icon}</span>
              <span>Fase: <strong className="text-emerald-300">{PHASE_META[activePhase].shortLabel}</strong></span>
              <span className="text-[9px] text-slate-400">▾</span>
            </button>

            {openTopMenu === 'phases' && (
              <div className="absolute left-0 top-full mt-1.5 w-[310px] bg-[#0c1420]/98 backdrop-blur-md border border-emerald-500/50 rounded-xl p-2 shadow-2xl z-50">
                <div className="flex items-center justify-between pb-1.5 mb-1.5 border-b border-slate-800 px-1">
                  <div className="text-[10.5px] font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                    <span>🌳</span> Fases de Modelado
                  </div>
                  <span className="text-[9.5px] text-slate-400">8 Fases Disponibles</span>
                </div>
                <div className="grid grid-cols-1 gap-1">
                  {WORKSPACE_PHASE_ORDER.map((p) => {
                    const meta = PHASE_META[p];
                    const isCurrent = activePhase === p;
                    return (
                      <button
                        key={p}
                        type="button"
                        onClick={() => {
                          selectPhase(p);
                          setOpenTopMenu(null);
                        }}
                        className={`w-full px-2.5 py-1.5 rounded-lg text-left flex items-center justify-between cursor-pointer transition-all ${
                          isCurrent
                            ? 'bg-emerald-500/25 border border-emerald-400/80 text-emerald-100 font-bold shadow-sm'
                            : 'hover:bg-slate-800/80 text-slate-300 hover:text-white border border-transparent'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-sm leading-none">{meta.icon}</span>
                          <div>
                            <div className="text-[11.5px] font-semibold leading-tight">{meta.shortLabel}</div>
                            <div className="text-[9.5px] text-slate-400 leading-tight">{meta.subtitle}</div>
                          </div>
                        </div>
                        {isCurrent && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500 text-slate-950 font-bold uppercase tracking-wide">
                            Activa
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Persiana 2: Modo de Vista / Shading */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenTopMenu(openTopMenu === 'view' ? null : 'view')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer border transition-all ${
                openTopMenu === 'view'
                  ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200 shadow-sm'
                  : 'bg-[#080d14] border-slate-800 hover:border-slate-700 text-slate-200 hover:text-white'
              }`}
              title="Modo de vista y sombreado 3D (Estándar PBR, Wireframe, AO, Albedo, SSS)"
            >
              <span>{RENDER_VIEW_MODE_META[renderViewMode].icon}</span>
              <span>Vista: <strong className="text-emerald-300">{RENDER_VIEW_MODE_META[renderViewMode].short}</strong></span>
              <span className="text-[9px] text-slate-400">▾</span>
            </button>

            {openTopMenu === 'view' && (
              <div className="absolute left-0 top-full mt-1.5 w-[300px] bg-[#0c1420]/98 backdrop-blur-md border border-emerald-500/50 rounded-xl p-2 shadow-2xl z-50">
                <div className="flex items-center justify-between pb-1.5 mb-1.5 border-b border-slate-800 px-1">
                  <div className="text-[10.5px] font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                    <span>👁️</span> Modos de Renderizado
                  </div>
                  <span className="text-[9.5px] text-slate-400">SpeedTree Lab</span>
                </div>
                <div className="space-y-1">
                  {(Object.keys(RENDER_VIEW_MODE_META) as RenderViewMode[]).map((mode) => {
                    const meta = RENDER_VIEW_MODE_META[mode];
                    const isCurrent = renderViewMode === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => {
                          setRenderViewMode(mode);
                          viewportRef.current?.setRenderViewMode?.(mode);
                          showTempNotice(`Modo de vista: ${meta.label}`);
                          setOpenTopMenu(null);
                        }}
                        className={`w-full px-2.5 py-1.5 rounded-lg text-left flex items-center justify-between cursor-pointer transition-all ${
                          isCurrent
                            ? 'bg-emerald-500/25 border border-emerald-400/80 text-emerald-100 font-bold shadow-sm'
                            : 'hover:bg-slate-800/80 text-slate-300 hover:text-white border border-transparent'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-sm leading-none">{meta.icon}</span>
                          <div>
                            <div className="text-[11.5px] font-semibold leading-tight">{meta.label}</div>
                            <div className="text-[9.5px] text-slate-400 leading-tight">{meta.hint}</div>
                          </div>
                        </div>
                        {isCurrent && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500 text-slate-950 font-bold uppercase tracking-wide">
                            Activo
                          </span>
                        )}
                      </button>
                    );
                  })}

                  <div className="pt-2 border-t border-slate-800/80 mt-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const res = viewportRef.current?.computeCanopyAO?.(0.85, 0.14);
                        if (res) showTempNotice(`AO computado: ${res.vertices} vértices en ${Math.round(res.ms)}ms`);
                        setOpenTopMenu(null);
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-indigo-500/25 hover:bg-indigo-500/40 text-indigo-200 border border-indigo-400/50 text-[11px] font-bold flex items-center justify-between cursor-pointer transition-colors shadow-sm"
                    >
                      <div className="flex items-center gap-1.5">
                        <span>⚡</span>
                        <span>Compute AO en Vértices</span>
                      </div>
                      <span className="text-[9px] bg-indigo-400/30 text-indigo-100 px-1.5 py-0.5 rounded font-mono">
                        GPU
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Persiana 3: Luz & Bioma */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenTopMenu(openTopMenu === 'lighting' ? null : 'lighting')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer border transition-all ${
                openTopMenu === 'lighting'
                  ? 'bg-amber-500/25 border-amber-400 text-amber-200 shadow-sm'
                  : 'bg-[#080d14] border-slate-800 hover:border-slate-700 text-slate-200 hover:text-white'
              }`}
              title="Panel de Iluminación Botánica PBR, Sol 3D, Sombras y Base de Bioma"
            >
              <span>☀️</span>
              <span>Luz &amp; Bioma</span>
              <span className="text-[9px] text-slate-400">▾</span>
            </button>

            {openTopMenu === 'lighting' && (
              <div className="absolute left-0 lg:left-auto top-full mt-1.5 w-[350px] max-h-[85vh] overflow-y-auto studio-scroll bg-[#0b131d]/98 backdrop-blur-md border border-amber-500/50 rounded-xl p-3 shadow-2xl z-50 space-y-3">
                <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                  <span className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                    <span>☀️</span> Iluminación Botánica &amp; Bioma
                  </span>
                  <button
                    type="button"
                    onClick={() => setOpenTopMenu(null)}
                    className="text-slate-400 hover:text-white p-1 rounded hover:bg-slate-800 text-xs cursor-pointer"
                  >
                    ✕
                  </button>
                </div>

                {/* Quick Toggles */}
                <div className="grid grid-cols-2 gap-2 bg-[#080d14] p-1.5 rounded-lg border border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      const next = !(quality.shadowsEnabled ?? true);
                      updateQuality('shadowsEnabled', next);
                      showTempNotice(next ? 'Sombras 3D activadas' : 'Sombras 3D desactivadas');
                    }}
                    className={`px-2 py-1.5 rounded text-[10.5px] font-semibold flex items-center justify-between border cursor-pointer transition-colors ${
                      quality.shadowsEnabled ?? true
                        ? 'bg-amber-500/20 border-amber-400/60 text-amber-200'
                        : 'bg-[#121c2c] border-slate-700 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <span>🌓 Sombras 3D</span>
                    <span className="text-[10px] font-bold">{quality.shadowsEnabled ?? true ? 'ON' : 'OFF'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      updateQuality('showCompassSolar', !quality.showCompassSolar);
                    }}
                    className={`px-2 py-1.5 rounded text-[10.5px] font-semibold flex items-center justify-between border cursor-pointer transition-colors ${
                      quality.showCompassSolar
                        ? 'bg-amber-500/20 border-amber-400/60 text-amber-200'
                        : 'bg-[#121c2c] border-slate-700 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <span>🧭 Gizmo Sol</span>
                    <span className="text-[10px] font-bold">{quality.showCompassSolar ? 'ON' : 'OFF'}</span>
                  </button>
                </div>

                {/* 4 Presets 1-Click */}
                <div>
                  <span className="text-[10px] font-semibold text-slate-400 block mb-1.5 uppercase tracking-wider">
                    Presets de Atmósfera (1-Clic)
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(Object.keys(STUDIO_LIGHTING_PRESETS) as (keyof typeof STUDIO_LIGHTING_PRESETS)[]).map((pKey) => {
                      const preset = STUDIO_LIGHTING_PRESETS[pKey];
                      const active = (quality.lightingConfig?.preset ?? 'studio_day') === pKey;
                      return (
                        <button
                          key={pKey}
                          type="button"
                          onClick={() => {
                            const newCfg = { ...preset.config };
                            updateQuality('lightingConfig', newCfg);
                            updateQuality('atmosphereSky', true);
                            updateQuality('backgroundColor', preset.atmosphereBgHex);
                            updateParam('sunElevation', newCfg.sunElevationDeg);
                            updateParam('sunAzimuth', newCfg.sunAzimuthDeg);
                          }}
                          className={`p-2 rounded-lg border text-left flex flex-col gap-0.5 cursor-pointer transition-all ${
                            active
                              ? 'bg-amber-500/25 border-amber-400 text-amber-100 font-semibold shadow-sm'
                              : 'bg-[#101926] border-slate-800 text-slate-300 hover:border-slate-700 hover:text-white'
                          }`}
                          title={preset.desc}
                        >
                          <div className="text-[11px] flex items-center gap-1">
                            <span>{preset.icon}</span>
                            <span>{preset.name}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Sliders */}
                <div className="space-y-2 pt-1 border-t border-slate-800/80">
                  <SliderControl
                    label="Intensidad Solar"
                    value={quality.lightingConfig?.sunIntensity ?? 2.4}
                    min={0.5}
                    max={4.0}
                    step={0.1}
                    unit="×"
                    onChange={(v) => {
                      const cur = quality.lightingConfig ?? STUDIO_LIGHTING_PRESETS.studio_day.config;
                      updateQuality('lightingConfig', { ...cur, sunIntensity: v });
                    }}
                  />
                  <SliderControl
                    label="Rebote / Relleno Bajo Copa"
                    value={quality.lightingConfig?.fillBounceIntensity ?? 1.15}
                    min={0.2}
                    max={2.2}
                    step={0.05}
                    unit="×"
                    onChange={(v) => {
                      const cur = quality.lightingConfig ?? STUDIO_LIGHTING_PRESETS.studio_day.config;
                      updateQuality('lightingConfig', { ...cur, fillBounceIntensity: v });
                    }}
                  />
                  <SliderControl
                    label="Exposición Cinematográfica"
                    value={quality.lightingConfig?.exposure ?? 1.15}
                    min={0.6}
                    max={1.8}
                    step={0.02}
                    unit="×"
                    onChange={(v) => {
                      const cur = quality.lightingConfig ?? STUDIO_LIGHTING_PRESETS.studio_day.config;
                      updateQuality('lightingConfig', { ...cur, exposure: v });
                    }}
                  />
                  <div className="grid grid-cols-2 gap-2 pt-0.5">
                    <SliderControl
                      label="Elevación Sol"
                      value={quality.lightingConfig?.sunElevationDeg ?? params.sunElevation ?? 48}
                      min={10}
                      max={85}
                      step={1}
                      unit="°"
                      onChange={(v) => {
                        const cur = quality.lightingConfig ?? STUDIO_LIGHTING_PRESETS.studio_day.config;
                        updateQuality('lightingConfig', { ...cur, sunElevationDeg: v });
                        updateParam('sunElevation', v);
                      }}
                    />
                    <SliderControl
                      label="Acimut Sol"
                      value={quality.lightingConfig?.sunAzimuthDeg ?? params.sunAzimuth ?? 42}
                      min={0}
                      max={360}
                      step={2}
                      unit="°"
                      onChange={(v) => {
                        const cur = quality.lightingConfig ?? STUDIO_LIGHTING_PRESETS.studio_day.config;
                        updateQuality('lightingConfig', { ...cur, sunAzimuthDeg: v });
                        updateParam('sunAzimuth', v);
                      }}
                    />
                  </div>
                </div>

                {/* Base Terreno */}
                <div className="pt-2 border-t border-slate-800/80">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
                      🏝️ Base / Fondo de Terreno 3D
                    </span>
                    <span className="text-[10px] text-slate-400">
                      {quality.showGroundDisk ? (ECOSYSTEM_BASE_META[quality.ecosystemBase || 'auto']?.short || 'Auto') : 'Oculta'}
                    </span>
                  </div>
                  <EcosystemBaseSelector
                    ecosystemBase={quality.ecosystemBase || 'auto'}
                    ecosystemBaseScale={quality.ecosystemBaseScale ?? 1.0}
                    showGroundDisk={quality.showGroundDisk}
                    includeBaseInExport={quality.includeBaseInExport ?? true}
                    onChangeBase={(eb) => {
                      updateQuality('showGroundDisk', true);
                      updateQuality('ecosystemBase', eb);
                    }}
                    onChangeScale={(sc) => updateQuality('ecosystemBaseScale', sc)}
                    onToggleVisible={(vis) => updateQuality('showGroundDisk', vis)}
                    onToggleIncludeExport={(inc) => updateQuality('includeBaseInExport', inc)}
                    compact
                  />
                </div>
              </div>
            )}
          </div>

          {/* Persiana 4: Malla & LOD */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenTopMenu(openTopMenu === 'mesh' ? null : 'mesh')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer border transition-all ${
                openTopMenu === 'mesh'
                  ? 'bg-cyan-500/25 border-cyan-400 text-cyan-200 shadow-sm'
                  : 'bg-[#080d14] border-slate-800 hover:border-slate-700 text-slate-200 hover:text-white'
              }`}
              title="Herramientas de Malla, LOD, Subdivisión y Optimización de Polígonos"
            >
              <span>⚡</span>
              <span>Malla &amp; LOD</span>
              <span className="text-[9px] text-slate-400">▾</span>
            </button>

            {openTopMenu === 'mesh' && (
              <div className="absolute left-0 sm:left-auto top-full mt-1.5 w-[310px] bg-[#0c1420]/98 backdrop-blur-md border border-cyan-500/50 rounded-xl p-2.5 shadow-2xl z-50 space-y-1.5">
                <div className="flex items-center justify-between pb-1.5 border-b border-slate-800 px-1">
                  <div className="text-[10.5px] font-bold uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
                    <span>⚡</span> Malla &amp; Herramientas
                  </div>
                  <span className="text-[9.5px] text-slate-400">Geometría 3D</span>
                </div>

                {/* Optimizar Malla */}
                <button
                  type="button"
                  onClick={() => {
                    setIsOptimizerOpen(true);
                    setOpenTopMenu(null);
                  }}
                  className="w-full px-3 py-2 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-400/60 text-left flex items-center justify-between cursor-pointer transition-all shadow-sm group"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-base">⚡</span>
                    <div>
                      <div className="text-xs font-bold text-amber-100 group-hover:text-white">Optimizar Malla 3D</div>
                      <div className="text-[9.5px] text-amber-300/80">Reducción LOD 70% &amp; soldar raíces</div>
                    </div>
                  </div>
                  <span className="text-[9.5px] font-bold bg-amber-500/40 text-amber-200 px-1.5 py-0.5 rounded">
                    LOD
                  </span>
                </button>

                {/* Suavizar Malla */}
                <button
                  type="button"
                  onClick={() => {
                    const cur = quality.meshSmoothLevel ?? 0;
                    const next = ((cur + 1) % 3) as 0 | 1 | 2;
                    if (next > 0 && !params.smoothShading) {
                      updateParam('smoothShading', true);
                    }
                    updateQuality('meshSmoothLevel', next);
                    setOpenTopMenu(null);
                  }}
                  className="w-full px-3 py-2 rounded-lg bg-slate-800/80 hover:bg-slate-700/80 text-slate-200 border border-slate-700/80 text-left flex items-center justify-between cursor-pointer transition-all group"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-base">✨</span>
                    <div>
                      <div className="text-xs font-bold group-hover:text-white">Suavizar Malla</div>
                      <div className="text-[9.5px] text-slate-400">Subdivisión Curva de Superficie</div>
                    </div>
                  </div>
                  <span className={`text-[9.5px] font-bold px-2 py-0.5 rounded ${
                    (quality.meshSmoothLevel ?? 0) === 0
                      ? 'bg-slate-700 text-slate-300'
                      : quality.meshSmoothLevel === 1
                      ? 'bg-emerald-500/30 text-emerald-200 border border-emerald-400/40'
                      : 'bg-indigo-500/30 text-indigo-200 border border-indigo-400/40'
                  }`}>
                    {(quality.meshSmoothLevel ?? 0) === 0
                      ? 'Original'
                      : quality.meshSmoothLevel === 1
                      ? 'Suave ×1'
                      : 'Ultra ×2'}
                  </span>
                </button>

                {/* Encuadrar */}
                <button
                  type="button"
                  onClick={() => {
                    viewportRef.current?.setCameraPreset('overview');
                    setOpenTopMenu(null);
                  }}
                  className="w-full px-3 py-1.5 rounded-lg hover:bg-slate-800/90 text-slate-300 hover:text-white border border-transparent text-left flex items-center justify-between cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-2">
                    <Maximize2 className="w-4 h-4 text-emerald-400" />
                    <div>
                      <div className="text-xs font-semibold">Encuadrar Modelo</div>
                      <div className="text-[9.5px] text-slate-400">Centra la cámara en el espécimen</div>
                    </div>
                  </div>
                  <span className="text-[9.5px] font-mono text-slate-400">Tecla F</span>
                </button>

                {/* Deshacer / Rehacer */}
                <div className="grid grid-cols-2 gap-1.5 pt-1.5 border-t border-slate-800/80">
                  <button
                    type="button"
                    onClick={() => {
                      handleUndo();
                      setOpenTopMenu(null);
                    }}
                    disabled={!historyMeta.canUndo}
                    className={`px-2 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 border transition-colors ${
                      historyMeta.canUndo
                        ? 'bg-[#121c2c] border-slate-700 text-slate-200 hover:bg-slate-700 cursor-pointer'
                        : 'bg-[#0e1522] border-slate-800/70 text-slate-600 cursor-not-allowed'
                    }`}
                  >
                    <span>↩️</span>
                    <span>Deshacer</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleRedo();
                      setOpenTopMenu(null);
                    }}
                    disabled={!historyMeta.canRedo}
                    className={`px-2 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 border transition-colors ${
                      historyMeta.canRedo
                        ? 'bg-[#121c2c] border-slate-700 text-slate-200 hover:bg-slate-700 cursor-pointer'
                        : 'bg-[#0e1522] border-slate-800/70 text-slate-600 cursor-not-allowed'
                    }`}
                  >
                    <span>↪️</span>
                    <span>Rehacer</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right: Quick Undo/Redo + Persiana 5: Archivo & Exportar */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleUndo}
            disabled={!historyMeta.canUndo}
            title="Deshacer último cambio (Ctrl+Z)"
            className={`px-1.5 py-1 rounded text-[10.5px] font-medium border transition-colors ${
              historyMeta.canUndo
                ? 'bg-[#121c2c] border-slate-700 text-slate-200 hover:border-sky-400/60 hover:text-white cursor-pointer'
                : 'bg-[#0e1522] border-slate-800/70 text-slate-600 cursor-not-allowed'
            }`}
          >
            ↩️
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={!historyMeta.canRedo}
            title="Rehacer cambio deshecho (Ctrl+Y / Ctrl+Shift+Z)"
            className={`px-1.5 py-1 rounded text-[10.5px] font-medium border transition-colors ${
              historyMeta.canRedo
                ? 'bg-[#121c2c] border-slate-700 text-slate-200 hover:border-sky-400/60 hover:text-white cursor-pointer'
                : 'bg-[#0e1522] border-slate-800/70 text-slate-600 cursor-not-allowed'
            }`}
          >
            ↪️
          </button>

          {/* Persiana 5: Archivo & Exportar */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenTopMenu(openTopMenu === 'file' ? null : 'file')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer border transition-all ${
                openTopMenu === 'file'
                  ? 'bg-emerald-500 text-slate-950 font-bold shadow-md'
                  : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
              }`}
              title="Guardar espécimen y exportar en formatos 3D (.GLB, .OBJ, .PNG)"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Archivo</span>
              <span className="text-[9px]">▾</span>
            </button>

            {openTopMenu === 'file' && (
              <div className="absolute right-0 top-full mt-1.5 w-[260px] bg-[#0c1420]/98 backdrop-blur-md border border-emerald-500/50 rounded-xl p-2 shadow-2xl z-50 space-y-1.5">
                <div className="flex items-center justify-between pb-1.5 border-b border-slate-800 px-1">
                  <div className="text-[10.5px] font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                    <span>📥</span> Archivo &amp; Exportación
                  </div>
                  <span className="text-[9.5px] text-slate-400">3D</span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    handleSaveNewLocalModel();
                    setOpenTopMenu(null);
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 border border-emerald-500/40 font-semibold text-xs flex items-center justify-between cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-2">
                    <Save className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Guardar en Biblioteca</span>
                  </div>
                  <span className="text-[9.5px] font-mono text-emerald-300">Local</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    viewportRef.current?.exportGLB();
                    setOpenTopMenu(null);
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700/80 text-slate-200 text-xs flex items-center justify-between cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-2">
                    <Download className="w-3.5 h-3.5 text-sky-400" />
                    <span>Exportar Malla .GLB</span>
                  </div>
                  <span className="text-[9.5px] font-mono bg-sky-500/20 text-sky-300 px-1 rounded">3D</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    viewportRef.current?.exportOBJ();
                    setOpenTopMenu(null);
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-800 text-slate-200 text-xs flex items-center justify-between cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-2">
                    <Download className="w-3.5 h-3.5 text-indigo-400" />
                    <span>Exportar Malla .OBJ</span>
                  </div>
                  <span className="text-[9.5px] font-mono text-slate-400">CAD</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    viewportRef.current?.captureSnapshot();
                    setOpenTopMenu(null);
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-800 text-slate-200 text-xs flex items-center justify-between cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-2">
                    <Camera className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Capturar Imagen .PNG</span>
                  </div>
                  <span className="text-[9.5px] font-mono text-slate-400">HD</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>
      )}

      {/* Clean Studio Phase Workspace: Dockable/Floating Active Phase Window + Unobstructed 3D Viewport */}
      <div
        ref={workspaceContainerRef}
        className="flex-1 flex overflow-hidden relative"
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes('application/x-arborea-shader')) {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'copy';
          }
        }}
        onDrop={(e) => {
          const raw = e.dataTransfer.getData('application/x-arborea-shader');
          if (!raw) return;
          e.preventDefault();
          try {
            const d = JSON.parse(raw) as { kind: 'bark' | 'tonal'; value: string };
            if (d.kind === 'bark') {
              handleUpdateSculptConfig({ trunkBarkType: d.value as BarkType, rootBarkType: d.value as BarkType });
              showTempNotice('Corteza aplicada al árbol');
            } else if (d.kind === 'tonal') {
              const cur = ensureSculptConfigForParams(params);
              handleUpdateSculptConfig({ leaves: { ...cur.leaves, tonalMode: d.value as TonalShaderMode } });
              showTempNotice('Shader de hojas aplicado');
            }
          } catch {
            /* ignore malformed drop */
          }
        }}
      >
        {(activePhase as string) === 'shaders' ? (
          <CustomBarkShaderStudio
            params={params}
            onUpdateParam={(key, value) => {
              updateParam(key, value);
              if (params.engine === 'custom_sculpt') {
                if (key === 'barkType') {
                  handleUpdateSculptConfig({ trunkBarkType: value as BarkType, rootBarkType: value as BarkType });
                } else if (key === 'colorTrunk') {
                  handleUpdateSculptConfig({ trunkColor: value as string, rootColor: value as string });
                }
              }
            }}
            onCloseStudio={() => selectPhase('anatomy')}
            showTempNotice={showTempNotice}
          />
        ) : (
          <>
            {!isCaptureMode && (
              <BotanicalOptimizerModal
                isOpen={isOptimizerOpen}
                onClose={() => setIsOptimizerOpen(false)}
                currentTris={stats.triangles}
                currentVerts={stats.vertices}
                onOptimize={handleRunOptimization}
              />
            )}
        {!isCaptureMode && (
        <StudioPhaseWindow
          phase={activePhase}
          isOpen={sidebarOpen}
          floating={phaseWindowFloating}
          width={sidebarWidth}
          pos={phaseWindowPos}
          containerRef={workspaceContainerRef}
          onChangeWidth={setSidebarWidth}
          onCommitWidth={(w) => {
            try {
              localStorage.setItem('arborea_sidebar_width_v1', String(w));
            } catch {
              // ignore storage write error
            }
          }}
          onChangePos={setPhaseWindowPos}
          onResetPos={() => setPhaseWindowPos({ x: 14, y: 54 })}
          onToggleFloating={handleTogglePhaseFloating}
          onClose={() => setSidebarOpen(false)}
        >
          {/* Compact 1-Line Active AI Banner in Catalog or Anatomy */}
          {activeAiDesignInfo && (activePhase === 'catalog' || activePhase === 'anatomy') && (
            <div className="rounded bg-[#13222e] border border-emerald-500/40 text-[11px] overflow-hidden">
              <div className="px-2 py-1 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <img
                    src={activeAiDesignInfo.previewDataUrl}
                    alt={activeAiDesignInfo.name}
                    className="w-7 h-7 rounded object-cover border border-emerald-400/40 shrink-0 bg-slate-950"
                  />
                  <div className="min-w-0">
                    <div className="font-semibold text-emerald-200 truncate text-[11px]">
                      {activeAiDesignInfo.name}
                    </div>
                    <div className="text-[9px] text-slate-400 truncate">
                      {activeAiDesignInfo.providerUsed ? `${activeAiDesignInfo.providerUsed} · ` : ''}
                      {activeAiDesignInfo.scientificName}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={handleSaveCurrentSpeciesToCatalog}
                    className="px-1.5 py-0.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-[10px] cursor-pointer flex items-center gap-0.5"
                    title="Guardar esta especie en tu catálogo (categoría IA / Creadas)"
                  >
                    💾 Guardar
                  </button>
                  {activePhase === 'catalog' && (
                    <button
                      type="button"
                      onClick={() => selectPhase('anatomy')}
                      className="px-1.5 py-0.5 rounded bg-emerald-500 text-slate-950 font-semibold text-[10px] cursor-pointer"
                    >
                      Anatomía
                    </button>
                  )}
                      <button
                        onClick={() => setShowAiStep2Inspector((v) => !v)}
                        title="Inspeccionar qué piezas, shaders y colores decidió la IA (Paso 2)"
                        className={`px-1.5 py-0.5 rounded text-[10px] cursor-pointer border transition-colors ${
                          showAiStep2Inspector
                            ? 'bg-cyan-500/25 border-cyan-400 text-cyan-200 font-semibold'
                            : 'bg-slate-800 hover:bg-slate-700 text-cyan-300 border-slate-700'
                        }`}
                      >
                        🔬 IA
                      </button>
                      <button
                        onClick={() => setAiModalOpen(true)}
                        className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-emerald-300 text-[10px] cursor-pointer border border-slate-700"
                      >
                        Foto
                      </button>
                    </div>
                  </div>

                  {showAiStep2Inspector && params.customElement && (
                    <div className="px-2 py-2 border-t border-cyan-500/30 bg-[#09111c] space-y-1.5 text-[10px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold uppercase tracking-wider text-[9px] text-cyan-300">
                          🔬 Diagnóstico Paso 2 — Decisión IA
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const el = params.customElement;
                            const step2Json = {
                              name: activeAiDesignInfo.name,
                              scientificName: activeAiDesignInfo.scientificName,
                              providerUsed: activeAiDesignInfo.providerUsed,
                              classificationHierarchy: {
                                stage1Kingdom: activeAiDesignInfo.detectedKingdom,
                                stage2Subfamily: activeAiDesignInfo.detectedSubfamily,
                              },
                              parts: {
                                stemStructure: el?.stemStructure,
                                canopyElement: el?.canopyElement,
                                surfaceElement: el?.surfaceElement,
                                hangingElement: el?.hangingElement,
                                synthesizedHeadTopology: el?.synthesizedHeadTopology,
                                synthesizedTipPrimitive: el?.synthesizedTipPrimitive,
                                synthesizedBasalFoliage: el?.synthesizedBasalFoliage,
                              },
                              shaders: {
                                barkType: params.barkType,
                                tonalMode: params.tonalMode,
                                translucency: params.translucency,
                                multiColorEnabled: params.multiColorEnabled,
                              },
                              colors: {
                                colorTrunk: params.colorTrunk,
                                colorLeafMain: params.colorLeafMain,
                                colorLeafTip: params.colorLeafTip,
                                colorFlower: params.colorFlower,
                                colorAccent: params.colorAccent,
                                multiColorPalette: params.multiColorEnabled
                                  ? params.multiColorPalette
                                  : undefined,
                              },
                              geometry: {
                                height: params.height,
                                radius: params.radius,
                                leafScale: params.leafScale,
                                stemCount: el?.stemCount,
                                lobeCount: el?.lobeCount,
                                padLayers: el?.padLayers,
                                petalOpenness: el?.petalOpenness,
                                latheProfileRadii: el?.latheProfileRadii,
                                petalContourProfile: el?.petalContourProfile,
                              },
                            };
                            navigator.clipboard?.writeText(JSON.stringify(step2Json, null, 2));
                            setSaveNotice('JSON Paso 2 copiado al portapapeles.');
                            setTimeout(() => setSaveNotice(null), 2200);
                          }}
                          className="px-1.5 py-0.5 rounded bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-[9px] text-cyan-200 cursor-pointer"
                        >
                          Copiar JSON
                        </button>
                      </div>

                      {activeAiDesignInfo.detectedKingdom && (
                        <div className="bg-violet-950/40 border border-violet-500/35 rounded px-2 py-1 text-[9px] flex items-center justify-between gap-1">
                          <span className="text-violet-200 font-semibold truncate">
                            1º Reino:{' '}
                            {BOTANICAL_KINGDOM_CATALOG[activeAiDesignInfo.detectedKingdom]?.icon}{' '}
                            {BOTANICAL_KINGDOM_CATALOG[activeAiDesignInfo.detectedKingdom]?.shortLabel}
                          </span>
                          <span className="text-emerald-300 font-mono truncate">
                            → 2º {activeAiDesignInfo.detectedSubfamily || 'auto'}
                          </span>
                        </div>
                      )}

                      <div className="grid grid-cols-2 gap-1 font-mono text-[9px]">
                        <div className="bg-[#0e1928] px-1.5 py-0.5 rounded border border-slate-800 truncate">
                          <span className="text-slate-500">stem: </span>
                          <span className="text-emerald-300">{params.customElement.stemStructure}</span>
                        </div>
                        <div className="bg-[#0e1928] px-1.5 py-0.5 rounded border border-slate-800 truncate">
                          <span className="text-slate-500">canopy: </span>
                          <span className="text-amber-300">{params.customElement.canopyElement}</span>
                        </div>
                        <div className="bg-[#0e1928] px-1.5 py-0.5 rounded border border-slate-800 truncate">
                          <span className="text-slate-500">surface: </span>
                          <span className="text-slate-200">{params.customElement.surfaceElement}</span>
                        </div>
                        <div className="bg-[#0e1928] px-1.5 py-0.5 rounded border border-slate-800 truncate">
                          <span className="text-slate-500">hanging: </span>
                          <span className="text-slate-200">{params.customElement.hangingElement}</span>
                        </div>
                        <div className="bg-[#0e1928] px-1.5 py-0.5 rounded border border-slate-800 truncate">
                          <span className="text-slate-500">tip: </span>
                          <span className="text-violet-300">{params.customElement.synthesizedTipPrimitive || 'none'}</span>
                        </div>
                        <div className="bg-[#0e1928] px-1.5 py-0.5 rounded border border-slate-800 truncate">
                          <span className="text-slate-500">basal: </span>
                          <span className="text-lime-300">{params.customElement.synthesizedBasalFoliage || 'none'}</span>
                        </div>
                        <div className="bg-[#0e1928] px-1.5 py-0.5 rounded border border-slate-800 truncate">
                          <span className="text-slate-500">bark: </span>
                          <span className="text-slate-200">{params.barkType}</span>
                        </div>
                        <div className="bg-[#0e1928] px-1.5 py-0.5 rounded border border-slate-800 truncate">
                          <span className="text-slate-500">shader: </span>
                          <span className="text-sky-300">{params.tonalMode}</span>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1 text-[9px]">
                        {(
                          [
                            ['Tr', params.colorTrunk],
                            ['Mn', params.colorLeafMain],
                            ['Tp', params.colorLeafTip],
                            ['Fl', params.colorFlower],
                            ['Ac', params.colorAccent],
                          ] as const
                        ).map(([lbl, hex]) => (
                          <span
                            key={lbl}
                            className="inline-flex items-center gap-1 bg-[#0e1928] border border-slate-800 rounded px-1 py-0.5 font-mono"
                          >
                            <span
                              className="w-2 h-2 rounded-sm border border-white/25"
                              style={{ backgroundColor: hex }}
                            />
                            <span className="text-slate-400">{lbl}</span>
                            <span className="text-slate-200">{hex}</span>
                          </span>
                        ))}
                      </div>

                      {(params.multiColorEnabled || (params.translucency ?? 0) > 0.05) && (
                        <div className="flex flex-wrap items-center gap-1.5 text-[9px]">
                          {params.multiColorEnabled && (
                            <span className="inline-flex items-center gap-1 bg-cyan-950/60 border border-cyan-500/40 rounded px-1.5 py-0.5 text-cyan-200 font-medium">
                              <span>🌈 Multicolor</span>
                              {(params.multiColorPalette || []).slice(0, 6).map((hx, idx) => (
                                <span
                                  key={idx}
                                  className="w-2 h-2 rounded-full border border-white/30"
                                  style={{ backgroundColor: hx }}
                                />
                              ))}
                            </span>
                          )}
                          {(params.translucency ?? 0) > 0.05 && (
                            <span className="inline-flex items-center gap-1 bg-sky-950/60 border border-sky-500/40 rounded px-1.5 py-0.5 text-sky-200 font-mono">
                              💎 Translúcido {Math.round((params.translucency ?? 0) * 100)}%
                            </span>
                          )}
                        </div>
                      )}

                      <div className="text-[9px] text-slate-400 font-mono">
                        H:{params.height}m · R:{params.radius} · stems:{params.customElement.stemCount ?? 1} · lobes:{params.customElement.lobeCount ?? 5} · open:{Math.round((params.customElement.petalOpenness ?? 0.6) * 100)}%
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* FASE BIBLIOTECA: MODELOS LOCALES vs PARTES Y HOJAS */}
              {activePhase === 'library' && (
                <div className="flex flex-col gap-2.5">
                  <div className="grid grid-cols-2 gap-1.5 bg-[#0b111a] p-1 rounded-lg border border-slate-800/90">
                    <button
                      type="button"
                      onClick={() => setLibrarySubTab('models')}
                      className={`px-2 py-1.5 rounded-md text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                        librarySubTab === 'models'
                          ? 'bg-emerald-500 text-slate-950 shadow-sm'
                          : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
                      }`}
                    >
                      <span>🔖 Modelos Locales ({savedModels.length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setLibrarySubTab('parts')}
                      className={`px-2 py-1.5 rounded-md text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                        librarySubTab === 'parts'
                          ? 'bg-amber-400 text-slate-950 shadow-sm'
                          : 'text-amber-200 hover:text-white hover:bg-slate-800/70'
                      }`}
                    >
                      <span>✨ Partes y Hojas ({unifiedParts.length})</span>
                    </button>
                  </div>

                  {librarySubTab === 'models' ? (
                <div className="flex flex-col gap-2.5">
                  <div className="bg-[#131f2e] border border-emerald-500/35 rounded-lg p-2 space-y-1.5">
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={customModelName}
                        onChange={(e) => setCustomModelName(e.target.value)}
                        placeholder={`${currentSpecies.name.split(' (')[0]} #${params.seed}`}
                        className="flex-1 min-w-0 bg-[#0b1119] border border-slate-700 rounded px-2 py-1 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
                      />
                      <button
                        onClick={handleSaveNewLocalModel}
                        className="px-2.5 py-1 rounded bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-[11px] flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        <Camera className="w-3 h-3" />
                        Guardar
                      </button>
                      {activeSavedModelId && (
                        <button
                          onClick={() => handleUpdateSavedModel(activeSavedModelId)}
                          title="Sobrescribir modelo activo con la vista actual"
                          className="px-2 py-1 rounded bg-sky-500/20 hover:bg-sky-500/30 border border-sky-500/40 text-sky-300 text-[11px] font-medium flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          <RefreshCw className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between px-0.5">
                      <span className="text-[11px] font-semibold text-slate-300">
                        Mis Modelos Guardados ({savedModels.length})
                      </span>
                      <div className="flex items-center gap-1.5 text-[10px]">
                        <button
                          onClick={() => downloadEntireLibraryJson(savedModels)}
                          className="text-emerald-400 hover:underline cursor-pointer"
                        >
                          Exportar .JSON
                        </button>
                        <span className="text-slate-600">·</span>
                        <button
                          onClick={() => fileInputRef.current?.click()}
                          className="text-sky-400 hover:underline cursor-pointer"
                        >
                          Importar .JSON
                        </button>
                      </div>
                    </div>

                    {savedModels.length === 0 ? (
                      <div className="bg-[#141d2b] border border-slate-800 rounded-lg p-6 text-center space-y-2">
                        <p className="text-xs text-slate-300 font-medium">
                          Tu biblioteca local está vacía.
                        </p>
                        <p className="text-[11px] text-slate-400">
                          Personaliza cualquier árbol, roca con musgo u hongo y pulsa «Guardar» para almacenar el modelo con su miniatura 3D.
                        </p>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-2">
                        {savedModels.map((model) => {
                          const isSelected = activeSavedModelId === model.id;
                          const isAlien =
                            model.category === 'Xenobotánica & Extraterrestres' ||
                            model.params.engine === 'alien_xenobotany';

                          return (
                            <div
                              key={model.id}
                              onClick={() => handleLoadSavedModel(model)}
                              className={`group rounded-lg border overflow-hidden transition-all cursor-pointer flex flex-col justify-between ${
                                isSelected
                                  ? 'bg-emerald-950/40 border-emerald-400 shadow-md'
                                  : isAlien
                                  ? 'bg-[#161527] border-purple-500/35 hover:border-purple-400/70'
                                  : 'bg-[#141d2b] border-slate-800/90 hover:border-slate-600'
                              }`}
                            >
                              <div className="relative w-full h-24 bg-[#090e15] overflow-hidden border-b border-slate-800/80">
                                <img
                                  src={model.thumbnailDataUrl}
                                  alt={model.name}
                                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                                />
                                <div className="absolute bottom-1 left-1.5 right-1.5 flex items-center justify-between text-[9px] font-mono text-slate-300 bg-slate-950/75 px-1.5 py-0.5 rounded">
                                  <span>H {model.stats?.treeHeightM ?? model.params.height}m</span>
                                  <span>·</span>
                                  <span>
                                    {Math.round((model.stats?.triangles || 42000) / 1000)}k tris
                                  </span>
                                </div>
                              </div>

                              <div className="p-2 flex flex-col gap-1">
                                <div className="font-semibold text-[11px] text-slate-100 leading-tight truncate">
                                  {model.name}
                                </div>
                                <div className="flex items-center justify-between pt-1 border-t border-slate-800/80 gap-1">
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleLoadSavedModel(model);
                                      selectPhase(
                                        model.params.engine === 'custom_sculpt'
                                          ? 'sculpt'
                                          : 'anatomy'
                                      );
                                    }}
                                    className="flex-1 py-0.5 rounded bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 font-semibold text-[10px] text-center cursor-pointer"
                                    title="Cargar modelo y abrir su ventana de edición"
                                  >
                                    Editar 3D
                                  </button>

                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      downloadModelJson(model);
                                    }}
                                    title="Descargar este modelo (.arborea.json)"
                                    className="p-1 rounded bg-slate-800/90 hover:bg-slate-700 text-emerald-400 cursor-pointer"
                                  >
                                    <Download className="w-3 h-3" />
                                  </button>

                                  <button
                                    onClick={(e) => handleDuplicateSavedModel(model, e)}
                                    title="Duplicar modelo"
                                    className="p-1 rounded bg-slate-800/90 hover:bg-slate-700 text-slate-300 cursor-pointer"
                                  >
                                    <Copy className="w-3 h-3" />
                                  </button>

                                  <button
                                    onClick={(e) => handleDeleteSavedModel(model.id, e)}
                                    title="Eliminar de la biblioteca local"
                                    className="p-1 rounded bg-slate-800/90 hover:bg-rose-950 text-rose-400 cursor-pointer"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
                  ) : (
                <div className="flex flex-col gap-2.5">
                  <div className="bg-[#131f2e] border border-amber-500/35 rounded-lg p-2.5 space-y-2">
                    <div className="flex items-center justify-between gap-1.5 flex-wrap">
                      <span className="text-[11px] font-semibold text-amber-200 flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        Biblioteca de Partes ({unifiedParts.length})
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            const { removedCount, remaining } = deduplicateUnifiedPartsLibrary();
                            setSavedPartModules(remaining);
                            setSaveNotice(
                              removedCount > 0
                                ? `🧹 Se eliminaron ${removedCount} partes repetidas de la biblioteca.`
                                : '✅ No hay partes repetidas en la biblioteca.'
                            );
                            setTimeout(() => setSaveNotice(null), 3000);
                          }}
                          title="Eliminar partes duplicadas o que ya existen en el catálogo nativo"
                          className="px-2 py-0.5 rounded bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-200 text-[10px] font-semibold cursor-pointer"
                        >
                          🧹 Limpiar Repetidas
                        </button>
                        <button
                          onClick={() => setAiModalOpen(true)}
                          className="px-2 py-0.5 rounded bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-200 text-[10px] font-semibold cursor-pointer"
                        >
                          + Foto
                        </button>
                      </div>
                    </div>
                    <p className="text-[10px] text-slate-400 leading-snug">
                      Contiene todas las partes nativas, extraídas de especies, shaders e inventadas por IA. La IA busca aquí antes de crear partes nuevas, guarda las inéditas que genera y los Híbridos toman sus piezas de esta biblioteca.
                    </p>
                    <input
                      type="text"
                      value={partSearchQuery}
                      onChange={(e) => setPartSearchQuery(e.target.value)}
                      placeholder="Buscar parte, especie o shader..."
                      className="w-full bg-[#0b1119] border border-slate-700 rounded px-2 py-1 text-[11px] text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
                    />
                    <div className="flex flex-wrap gap-1">
                      {(
                        [
                          { id: 'all', label: 'Todas' },
                          { id: 'novel', label: `✨ IA/User (${savedPartModules.length + savedCustomLeaves.length})` },
                          { id: 'leaf', label: `🍃 Hojas (${allLibraryLeaves.length})` },
                          { id: 'canopy', label: 'Copas/Flores' },
                          { id: 'stem', label: 'Tallos' },
                          { id: 'surface', label: 'Superficies' },
                          { id: 'hanging', label: 'Colgantes' },
                          { id: 'tip', label: 'Puntas' },
                          { id: 'basal', label: 'Base' },
                          { id: 'bark', label: 'Cortezas' },
                          { id: 'shader', label: 'Shaders' },
                        ] as const
                      ).map((pill) => (
                        <button
                          key={pill.id}
                          type="button"
                          onClick={() => setPartCategoryFilter(pill.id)}
                          className={`px-1.5 py-0.5 rounded text-[10px] font-medium border transition cursor-pointer ${
                            partCategoryFilter === pill.id
                              ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                              : 'bg-[#0d1520] border-slate-700/80 text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {pill.label}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-1.5 pt-1 border-t border-slate-800/80">
                      <input
                        type="text"
                        value={newPartNameInput}
                        onChange={(e) => setNewPartNameInput(e.target.value)}
                        placeholder="Guardar parte actual como..."
                        className="flex-1 min-w-0 bg-[#0b1119] border border-slate-700 rounded px-2 py-1 text-[11px] text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                      />
                      <button
                        onClick={() => {
                          const currentElem: CustomBotanicalElement = {
                            ...inferDefaultCustomElement(params),
                            ...(params.customElement || {}),
                          };
                          const autoLabel = `${STEM_STRUCTURE_META[currentElem.stemStructure]?.label.split(' ')[0] || 'Parte'} + ${CANOPY_ELEMENT_META[currentElem.canopyElement]?.label.split(' ')[0] || 'Copa'} #${params.seed}`;
                          const finalName = newPartNameInput.trim() || autoLabel;
                          const toSave: CustomBotanicalElement = {
                            ...currentElem,
                            id: `elem_user_${Date.now()}`,
                            name: finalName,
                            createdAt: Date.now(),
                          };
                          const updated = saveCustomElementToApp(toSave);
                          setCustomElements(updated);
                          const updatedModules = saveCustomPartModule(finalName, 'canopy', toSave);
                          setSavedPartModules(updatedModules);
                          setNewPartNameInput('');
                          updateParam('engine', 'composed_custom');
                          updateParam('foliageType', 'ai_custom_element');
                          updateParam('customElement', toSave);
                          showTempNotice(`Parte "${finalName}" guardada en la Biblioteca`);
                        }}
                        className="px-2 py-1 rounded bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/50 text-amber-200 text-[10px] font-semibold cursor-pointer shrink-0"
                      >
                        + Guardar actual
                      </button>
                    </div>
                    <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-slate-800/80">
                      <button
                        type="button"
                        onClick={() => selectPhase('leaves')}
                        className="flex-1 px-2 py-1 rounded bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/50 text-emerald-200 text-[10px] font-semibold cursor-pointer flex items-center justify-center gap-1"
                      >
                        <span>🍃 Abrir Diseñador de Hojas y Shaders</span>
                      </button>
                      {params.customLeaf && (
                        <button
                          type="button"
                          onClick={handleClearCustomLeaf}
                          className="px-2 py-1 rounded bg-slate-800 hover:bg-rose-900/60 border border-slate-700 text-slate-300 text-[10px] cursor-pointer shrink-0"
                          title={`Quitar hoja activa (${params.customLeaf.name})`}
                        >
                          ✕ Hoja
                        </button>
                      )}
                    </div>
                  </div>

                  {filteredUnifiedParts.length === 0 ? (
                    <div className="bg-[#141d2b] border border-slate-800 rounded-lg p-6 text-center space-y-2">
                      <p className="text-xs text-slate-300 font-medium">
                        No hay partes que coincidan con el filtro actual.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setPartSearchQuery('');
                          setPartCategoryFilter('all');
                        }}
                        className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] cursor-pointer"
                      >
                        Mostrar todas las partes ({unifiedParts.length})
                      </button>
                    </div>
                  ) : (
                    (() => {
                      const catBadge: Record<UnifiedPartCategory, string> = {
                        stem: 'Tallo',
                        canopy: 'Copa/Flor',
                        leaf: 'Hoja',
                        surface: 'Superficie',
                        hanging: 'Colgante',
                        tip: 'Punta',
                        basal: 'Base',
                        bark: 'Corteza',
                        shader: 'Shader',
                      };
                      const groupsMap = new Map<string, typeof filteredUnifiedParts>();
                      for (const pItem of filteredUnifiedParts) {
                        const gKey = pItem.subGroup || catBadge[pItem.category] || 'Otros';
                        if (!groupsMap.has(gKey)) groupsMap.set(gKey, []);
                        groupsMap.get(gKey)!.push(pItem);
                      }
                      const groupedList = Array.from(groupsMap.entries());
                      const expandByDefault =
                        partSearchQuery.trim().length > 0 || partCategoryFilter !== 'all';

                      return (
                        <div className="space-y-2">
                          {groupedList.map(([groupTitle, groupItems], gIdx) => (
                            <details
                              key={groupTitle}
                              open={expandByDefault || gIdx < 2}
                              className="bg-[#111926] border border-slate-800/90 rounded-lg overflow-hidden group"
                            >
                              <summary className="px-2.5 py-2 bg-[#162133] cursor-pointer flex items-center justify-between text-[11px] font-semibold text-amber-200 select-none hover:bg-[#1b2940]">
                                <span className="truncate">{groupTitle}</span>
                                <span className="flex items-center gap-1.5 shrink-0">
                                  <span className="px-1.5 py-0.2 rounded bg-slate-900/90 text-emerald-300 text-[9px] font-mono">
                                    {groupItems.length}
                                  </span>
                                  <span className="text-[10px] text-slate-400 group-open:rotate-180 transition-transform">
                                    ▾
                                  </span>
                                </span>
                              </summary>
                              <div className="p-2 grid grid-cols-2 gap-2">
                                {groupItems.map((part) => {
                                  const sourceTag =
                                    part.source === 'ai_generated'
                                      ? '✨ IA'
                                      : part.source === 'user_saved'
                                      ? '★ User'
                                      : null;

                                  return (
                                    <div
                                      key={part.id}
                                      onClick={() => {
                                        setParams((prev) =>
                                          applyUnifiedPartToTreeParams(
                                            prev,
                                            part,
                                            inferDefaultCustomElement(prev)
                                          )
                                        );
                                        showTempNotice(
                                          `${catBadge[part.category]} "${part.name}" aplicada al modelo 3D`
                                        );
                                      }}
                                      title={`${part.name} — Haz clic para aplicar al 3D`}
                                      className="relative group/card rounded-lg border p-1.5 flex flex-col items-center gap-1.5 transition-all cursor-pointer bg-[#141d2b] border-slate-800/90 hover:border-emerald-400/75 hover:bg-[#182538]"
                                    >
                                      {sourceTag && (
                                        <span className="absolute top-1 left-1 z-10 px-1 py-0.2 rounded bg-amber-500/25 border border-amber-400/40 text-amber-200 text-[8px] font-bold">
                                          {sourceTag}
                                        </span>
                                      )}
                                      {part.customLeafDesign && (
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            handleOpenLeafInDesigner(part.customLeafDesign!);
                                          }}
                                          className={`absolute top-1 ${
                                            part.savedModuleId || part.savedLeafId ? 'right-7' : 'right-1'
                                          } z-10 w-5 h-5 rounded bg-sky-950/90 hover:bg-sky-700 border border-sky-400/40 text-sky-200 text-[10px] flex items-center justify-center opacity-0 group-hover/card:opacity-100 transition-opacity cursor-pointer`}
                                          title="Editar forma, color, grosor y shader en el Diseñador de Hojas"
                                        >
                                          ✏️
                                        </button>
                                      )}
                                      {(part.savedModuleId || part.savedLeafId) && (
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            if (part.savedLeafId) {
                                              handleDeleteCustomLeaf(part.savedLeafId);
                                              return;
                                            }
                                            const nextModules = deleteSavedPartModule(
                                              part.savedModuleId!
                                            );
                                            setSavedPartModules(nextModules);
                                            if (part.customElementPatch?.id) {
                                              setCustomElements(
                                                deleteCustomElementFromApp(
                                                  part.customElementPatch.id,
                                                  part.name
                                                )
                                              );
                                            }
                                            showTempNotice(
                                              `Parte "${part.name}" borrada de la Biblioteca`
                                            );
                                          }}
                                          className="absolute top-1 right-1 z-10 w-5 h-5 rounded bg-rose-950/85 hover:bg-rose-700 border border-rose-500/40 text-rose-200 flex items-center justify-center opacity-0 group-hover/card:opacity-100 transition-opacity cursor-pointer"
                                          title="Eliminar esta parte guardada"
                                        >
                                          <Trash2 className="w-2.5 h-2.5" />
                                        </button>
                                      )}
                                      <div className="w-full aspect-square rounded-md bg-[#0a1019] border border-slate-800/80 flex items-center justify-center overflow-hidden p-1">
                                        {part.previewDataUrl ? (
                                          <img
                                            src={part.previewDataUrl}
                                            alt={part.name}
                                            className="w-full h-full object-contain"
                                            loading="lazy"
                                          />
                                        ) : part.thumbKind ? (
                                          <PartVisualThumb
                                            kind={part.thumbKind}
                                            value={part.thumbValue}
                                            colorTrunk={part.palette.trunk}
                                            colorMain={part.palette.main}
                                            colorTip={part.palette.tip}
                                            colorFlower={part.palette.flower}
                                            colorAccent={part.palette.accent}
                                            size={88}
                                          />
                                        ) : (
                                          <div
                                            className="w-16 h-16 rounded-full border border-white/20 shadow-inner"
                                            style={{
                                              background: `radial-gradient(circle at 30% 30%, ${part.palette.tip} 0%, ${part.palette.main} 45%, ${part.palette.flower} 75%, ${part.palette.accent} 100%)`,
                                            }}
                                          />
                                        )}
                                      </div>
                                      <div className="w-full text-center px-0.5">
                                        <div className="font-semibold text-[10px] text-slate-100 leading-tight line-clamp-2 group-hover/card:text-emerald-200">
                                          {part.name}
                                        </div>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </details>
                          ))}
                        </div>
                      );
                    })()
                  )}
                </div>
                  )}
                </div>
              )}

              {/* FASE ESPECIES: CATÁLOGO UNIFICADO (BÚSQUEDA + REINO/CATEGORÍA + PREHISTORIA + ACUÁTICAS) */}
              {activePhase === 'catalog' && (() => {
                const categoryPillLabel: Record<string, string> = {
                  'Todas': `Todas (${allCatalogSpecies.length})`,
                  'Flora Prehistórica (Paleozoico & Mesozoico)': '🦴 Prehistóricas',
                  'Creadas por IA & Combinación de Elementos': '✨ IA / Creadas',
                  'Mundo Acuático (Corales & Algas)': '🌊 Acuáticas',
                  'Musgos, Líquenes & Hongos (Roca 3D)': '🍄 Musgos / Setas',
                  'Xenobotánica & Extraterrestres': '👽 Xenobotánica',
                  'Frondosos & Planifolios': '🌳 Frondosos',
                  'Coníferas & Aciculares': '🌲 Coníferas',
                  'Ornamentales & Floración': '🌸 Ornamentales',
                  'Palmeras & Tropicales': '🌴 Tropicales',
                  'Sabana & Zonas Áridas': '🏜️ Sabana & Áridas',
                  'Norteamérica & Bosques Templados': '🍁 Norteamérica',
                  'Otoño & Follaje Cromático': '🍂 Otoño',
                  'Cactáceas & Suculentas': '🌵 Cactáceas',
                  'Bonsái & Escultóricos': '🎋 Bonsái',
                };
                const isPrehistoricCat =
                  selectedCategory === 'Flora Prehistórica (Paleozoico & Mesozoico)';
                const isAquaticCat = selectedCategory === 'Mundo Acuático (Corales & Algas)';

                return (
                  <div className="flex flex-col gap-2.5">
                    <div className="bg-[#131d2b] border border-slate-800 rounded-lg p-2 space-y-2">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={speciesSearchQuery}
                          onChange={(e) => setSpeciesSearchQuery(e.target.value)}
                          placeholder="Buscar especie, nombre científico..."
                          className="flex-1 min-w-0 bg-[#0b1119] border border-slate-700 rounded px-2 py-1 text-[11px] text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
                        />
                        {speciesSearchQuery && (
                          <button
                            type="button"
                            onClick={() => setSpeciesSearchQuery('')}
                            className="px-1.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] cursor-pointer"
                            title="Limpiar búsqueda"
                          >
                            ✕
                          </button>
                        )}
                        {hiddenSpeciesIds.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setHiddenSpeciesIds([]);
                              try {
                                localStorage.removeItem('arborea_hidden_species_v1');
                              } catch {
                                // ignore
                              }
                              showTempNotice('Especies ocultas restauradas');
                            }}
                            className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[10px] text-amber-300 font-medium cursor-pointer shrink-0"
                            title="Restaurar especies eliminadas del catálogo"
                          >
                            Restaurar ({hiddenSpeciesIds.length})
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={handleSaveCurrentSpeciesToCatalog}
                          className="px-2 py-1 rounded bg-emerald-600/35 hover:bg-emerald-600/55 border border-emerald-400/50 text-[10px] text-emerald-200 font-semibold cursor-pointer shrink-0 flex items-center gap-1"
                          title="Guardar la especie botánica del visor en el catálogo (IA / Creadas)"
                        >
                          💾 Guardar
                        </button>
                      </div>

                      <div className="flex flex-wrap gap-1">
                        {CATEGORIES.map((cat) => {
                          const active = selectedCategory === cat;
                          return (
                            <button
                              key={cat}
                              type="button"
                              onClick={() => {
                                setSelectedCategory(cat);
                                if (cat !== 'Flora Prehistórica (Paleozoico & Mesozoico)') {
                                  setPrehistoricEraFilter('all');
                                }
                              }}
                              className={`px-1.5 py-0.5 rounded text-[10px] font-medium border cursor-pointer transition-colors ${
                                active
                                  ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200 font-semibold'
                                  : 'bg-[#0c131d] border-slate-700/80 text-slate-400 hover:text-slate-200'
                              }`}
                            >
                              {categoryPillLabel[cat] || cat}
                            </button>
                          );
                        })}
                      </div>

                      {isPrehistoricCat && (
                        <div className="grid grid-cols-3 gap-1 pt-1.5 border-t border-slate-800/80">
                          {(
                            [
                              { id: 'all', label: `Todas (${prehistoricPresets.length})` },
                              {
                                id: 'paleozoic',
                                label: `Paleozoico (${prehistoricPresets.filter((s) => s.description.includes('[Paleozoico')).length})`,
                              },
                              {
                                id: 'mesozoic',
                                label: `Mesozoico (${prehistoricPresets.filter((s) => s.description.includes('[Mesozoico')).length})`,
                              },
                            ] as const
                          ).map((eraBtn) => (
                            <button
                              key={eraBtn.id}
                              type="button"
                              onClick={() => setPrehistoricEraFilter(eraBtn.id)}
                              className={`px-1.5 py-1 rounded text-[10px] font-medium border cursor-pointer transition-colors ${
                                prehistoricEraFilter === eraBtn.id
                                  ? 'bg-amber-950/90 border-amber-400 text-amber-200'
                                  : 'bg-[#0e141d] border-slate-700/80 text-slate-400 hover:border-amber-500/40 hover:text-slate-200'
                              }`}
                            >
                              {eraBtn.label}
                            </button>
                          ))}
                        </div>
                      )}

                      {isAquaticCat && (
                        <div className="grid grid-cols-3 gap-1 pt-1.5 border-t border-slate-800/80">
                          {underwaterBgPresets.map((bgp) => {
                            const activeBg =
                              quality.backgroundColor.toLowerCase() === bgp.bg.toLowerCase();
                            return (
                              <button
                                key={bgp.id}
                                type="button"
                                onClick={() => applyBackgroundPreset(bgp)}
                                className={`px-1.5 py-1 rounded border text-[10px] flex items-center justify-between gap-1 cursor-pointer transition-all ${
                                  activeBg
                                    ? 'bg-cyan-500/25 border-cyan-400 text-cyan-200 font-semibold'
                                    : 'bg-[#081922] border-slate-700/80 text-slate-300 hover:border-cyan-500/50'
                                }`}
                              >
                                <span className="truncate">{bgp.name}</span>
                                <span
                                  className="w-2.5 h-2.5 rounded-xs border border-white/30 shrink-0"
                                  style={{ backgroundColor: bgp.bg }}
                                />
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {filteredSpecies.length === 0 ? (
                      <div className="bg-[#141d2b] border border-slate-800 rounded-lg p-6 text-center space-y-2">
                        <p className="text-xs text-slate-300 font-medium">
                          No hay especies que coincidan con el filtro actual.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setSpeciesSearchQuery('');
                            setSelectedCategory('Todas');
                            setPrehistoricEraFilter('all');
                          }}
                          className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] cursor-pointer"
                        >
                          Mostrar todas las especies ({allCatalogSpecies.length})
                        </button>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-2">
                        {filteredSpecies.map((sp) => {
                          const isSelected = sp.id === params.presetId && !activeSavedModelId;
                          const isAquatic = sp.category === 'Mundo Acuático (Corales & Algas)';
                          const isAlien = sp.category === 'Xenobotánica & Extraterrestres';
                          const isMoss = sp.category === 'Musgos, Líquenes & Hongos (Roca 3D)';
                          const isPrehistoric = sp.category === 'Flora Prehistórica (Paleozoico & Mesozoico)';
                          const thumbUrl =
                            livePresetThumbs[sp.id] ||
                            generateMiniaturePreviewDataUrl(
                              sp.params,
                              isAquatic ? '#062c38' : isAlien ? '#120d24' : isMoss ? '#0c1914' : isPrehistoric ? '#0b1410' : '#0c131d',
                              isAquatic ? '#083b4a' : isAlien ? '#1d1536' : isMoss ? '#14261d' : isPrehistoric ? '#172419' : '#101824',
                              sp.id
                            );

                          return (
                            <div
                              key={sp.id}
                              role="button"
                              tabIndex={0}
                              onClick={() => selectSpeciesPreset(sp.id)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  selectSpeciesPreset(sp.id);
                                }
                              }}
                              className={`group text-left rounded-lg border overflow-hidden transition-all cursor-pointer flex flex-col justify-between ${
                                isSelected
                                  ? 'bg-emerald-950/50 border-emerald-500/80 shadow-sm'
                                  : isAquatic
                                  ? 'bg-[#0c202c] border-cyan-500/30 hover:border-cyan-400/60'
                                  : isMoss
                                  ? 'bg-[#11221c] border-lime-500/30 hover:border-lime-400/60'
                                  : isAlien
                                  ? 'bg-[#171528] border-purple-500/30 hover:border-purple-400/60'
                                  : isPrehistoric
                                  ? 'bg-[#131710] border-amber-500/30 hover:border-amber-400/60'
                                  : 'bg-[#151e2c] border-slate-800/80 hover:border-slate-700'
                              }`}
                            >
                              <div className="relative w-full h-20 bg-[#090e15] border-b border-slate-800/80 overflow-hidden">
                                <img
                                  src={thumbUrl}
                                  alt={sp.name}
                                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                                />
                                <button
                                  onClick={(e) => handleRemoveSpecies(sp, e)}
                                  title="Eliminar esta especie del catálogo"
                                  className="absolute top-1.5 left-1.5 p-1 rounded bg-slate-950/85 hover:bg-rose-900 border border-slate-700 hover:border-rose-400 text-slate-300 hover:text-rose-200 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                                <div className="absolute top-1.5 right-1.5 flex items-center gap-0.5 bg-slate-950/80 px-1 py-0.5 rounded border border-slate-800">
                                  <span
                                    className="w-2 h-2 rounded-xs"
                                    style={{ backgroundColor: sp.params.colorTrunk || '#78350f' }}
                                  />
                                  <span
                                    className="w-2 h-2 rounded-xs"
                                    style={{ backgroundColor: sp.params.colorLeafMain || '#15803d' }}
                                  />
                                  <span
                                    className="w-2 h-2 rounded-xs"
                                    style={{ backgroundColor: sp.params.colorLeafTip || '#84cc16' }}
                                  />
                                </div>
                              </div>

                              <div className="p-2 flex flex-col gap-1">
                                <div className="font-semibold text-[11px] text-slate-100 leading-tight line-clamp-1">
                                  {sp.name}
                                </div>
                                <div className="text-[10px] italic text-slate-400 leading-tight truncate">
                                  {sp.scientificName}
                                </div>

                                <div className="flex items-center justify-between pt-1 border-t border-slate-800/80 text-[10px]">
                                  <span
                                    className={`truncate ${
                                      isAquatic
                                        ? 'text-cyan-300 font-medium'
                                        : isMoss
                                        ? 'text-lime-300 font-medium'
                                        : isAlien
                                        ? 'text-purple-300 font-medium'
                                        : isPrehistoric
                                        ? 'text-amber-300 font-medium'
                                        : 'text-emerald-400'
                                    }`}
                                  >
                                    {isAquatic
                                      ? 'Arrecife / Marino 3D'
                                      : isMoss
                                      ? 'Roca 3D + Briófitos'
                                      : sp.params.tonalMode &&
                                        sp.params.tonalMode !== 'natural_botanical'
                                      ? TONAL_SHADER_META[sp.params.tonalMode].short
                                      : sp.params.representationStyle &&
                                        sp.params.representationStyle !== 'botanical_leaves'
                                      ? REPRESENTATION_STYLE_META[sp.params.representationStyle].short
                                      : FOLIAGE_TYPE_META[sp.params.foliageType || 'broadleaf_ovate']
                                          .badge}
                                  </span>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* FASE SHADERS: MODOS GLSL, 5 COLORES, MULTICOLOR POR PIEZA, TRANSLUCIDEZ PBR Y PALETAS */}
              {activePhase === 'shaders' && (
                <div className="flex flex-col gap-3">
                  {/* Card 1: GLSL Shaders + 5 Pigments + Surface Parameters */}
                  <div className="bg-[#151e2c] border border-fuchsia-500/35 rounded-lg p-3 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-fuchsia-300 flex items-center gap-1.5">
                        <Palette className="w-3.5 h-3.5 text-fuchsia-400" />
                        Shaders Orgánicos ({Object.keys(TONAL_SHADER_META).length} Modos GLSL)
                      </span>
                      <button
                        type="button"
                        onClick={randomizePolychromeMottledStyle}
                        title="Combinar aleatoriamente 5 colores vivos + shader moteado/vetado"
                        className="px-2 py-1 rounded bg-gradient-to-r from-fuchsia-600 to-emerald-600 hover:from-fuchsia-500 hover:to-emerald-500 text-[10px] font-bold text-white shrink-0 cursor-pointer shadow"
                      >
                        🎲 Mezclar
                      </button>
                    </div>

                    <select
                      value={tonalModeNow}
                      onChange={(e) =>
                        updateParam('tonalMode', e.target.value as TonalShaderMode)
                      }
                      className="w-full bg-[#0e151f] border border-fuchsia-500/45 rounded px-2 py-1.5 text-xs text-fuchsia-200 font-medium cursor-pointer"
                    >
                      {(Object.keys(TONAL_SHADER_META) as TonalShaderMode[]).map((tm) => (
                        <option key={tm} value={tm}>
                          {TONAL_SHADER_META[tm].short} — {TONAL_SHADER_META[tm].label}
                        </option>
                      ))}
                    </select>
                    <p className="text-[10px] text-slate-400 leading-relaxed">
                      {TONAL_SHADER_META[tonalModeNow].description}
                    </p>

                    <div className="grid grid-cols-5 gap-1.5 pt-0.5">
                      {[
                        { label: 'Tronco', key: 'colorTrunk' as const, val: params.colorTrunk },
                        { label: 'Cuerpo', key: 'colorLeafMain' as const, val: params.colorLeafMain },
                        { label: 'Punta', key: 'colorLeafTip' as const, val: params.colorLeafTip },
                        { label: 'Centro', key: 'colorFlower' as const, val: params.colorFlower },
                        {
                          label: 'Motas',
                          key: 'colorAccent' as const,
                          val: params.colorAccent || params.colorFlower,
                        },
                      ].map((cp) => (
                        <label
                          key={cp.key}
                          className="flex flex-col items-center gap-1 text-[9.5px] text-slate-300 cursor-pointer"
                        >
                          <span className="truncate">{cp.label}</span>
                          <input
                            type="color"
                            value={cp.val}
                            onChange={(e) => updateParam(cp.key, e.target.value)}
                            className="w-full h-6 rounded cursor-pointer bg-transparent border border-slate-700"
                          />
                        </label>
                      ))}
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <SliderControl
                        label="Escala Motas / Venas"
                        value={params.patternScale ?? 1.0}
                        min={0.25}
                        max={3.0}
                        step={0.05}
                        unit="×"
                        onChange={(v) => updateParam('patternScale', v)}
                      />
                      <SliderControl
                        label="Contraste Patrón"
                        value={params.patternContrast ?? 0.55}
                        min={0}
                        max={1.0}
                        step={0.05}
                        onChange={(v) => updateParam('patternContrast', v)}
                      />
                    </div>

                    <SliderControl
                      label="Rotación de Matiz / Tonalidad Global (Hue)"
                      value={params.hueShift ?? 0}
                      min={-180}
                      max={180}
                      step={5}
                      unit="°"
                      onChange={(v) => updateParam('hueShift', v)}
                    />
                    <SliderControl
                      label="Intensidad Bioluminiscente / Emisiva"
                      value={params.emissiveIntensity ?? 0.25}
                      min={0}
                      max={2.5}
                      step={0.05}
                      onChange={(v) => updateParam('emissiveIntensity', v)}
                    />
                    <SliderControl
                      label="Iridiscencia / Cambio Angular"
                      value={params.iridescenceAmount ?? 0.2}
                      min={0}
                      max={1.0}
                      step={0.05}
                      onChange={(v) => updateParam('iridescenceAmount', v)}
                    />
                    <SliderControl
                      label="Humedad / Brillo Mucílago (Clearcoat)"
                      value={params.wetnessGloss ?? 0.2}
                      min={0}
                      max={1.0}
                      step={0.05}
                      onChange={(v) => updateParam('wetnessGloss', v)}
                    />

                    <div className="pt-2 border-t border-fuchsia-500/25 space-y-2">
                      <div className="text-[10.5px] font-semibold uppercase tracking-wider text-emerald-300">
                        🏔️ Relieve y Profundidad de Texturas (Normal Map &amp; 3D)
                      </div>
                      <SliderControl
                        label="Relieve Corteza / Tronco / Roca"
                        value={params.barkNormalRelief ?? 1.0}
                        min={0}
                        max={3.5}
                        step={0.05}
                        unit="×"
                        onChange={(v) => updateParam('barkNormalRelief', v)}
                      />
                      <SliderControl
                        label="Relieve Hojas / Pétalos / Corales"
                        value={params.foliageNormalRelief ?? 1.0}
                        min={0}
                        max={3.5}
                        step={0.05}
                        unit="×"
                        onChange={(v) => updateParam('foliageNormalRelief', v)}
                      />
                    </div>
                  </div>

                  {/* Card 2: Multi-Color Per Instance (Mushrooms, Flowers, Canopy) */}
                  <div className="bg-[#101927] border border-cyan-500/35 rounded-lg p-3 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <label className="flex items-center gap-1.5 text-[11px] font-semibold text-cyan-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(params.multiColorEnabled)}
                          onChange={(e) => updateParam('multiColorEnabled', e.target.checked)}
                          className="rounded border-slate-600 accent-cyan-400 w-3.5 h-3.5"
                        />
                        <span>🌈 Color Distinto por Seta / Flor / Copa</span>
                      </label>
                      <div className="flex items-center gap-1 shrink-0">
                        {[
                          {
                            label: 'Biol.',
                            cols: ['#22d3ee', '#f59e0b', '#ec4899', '#a855f7', '#34d399', '#fb7185'],
                          },
                          {
                            label: 'Bosque',
                            cols: ['#10b981', '#84cc16', '#facc15', '#f97316', '#06b6d4', '#a78bfa'],
                          },
                          {
                            label: 'Coral',
                            cols: ['#f43f5e', '#fb923c', '#fde047', '#ec4899', '#38bdf8', '#c084fc'],
                          },
                          {
                            label: 'Otoño',
                            cols: ['#dc2626', '#ea580c', '#d97706', '#eab308', '#991b1b', '#fb7185'],
                          },
                        ].map((arm) => (
                          <button
                            key={arm.label}
                            type="button"
                            onClick={() => {
                              setIsCanvasBlank(false);
                              setParams((prev) => ({
                                ...prev,
                                multiColorEnabled: true,
                                multiColorPalette: arm.cols,
                              }));
                              showTempNotice(`Armonía multicolor "${arm.label}" aplicada`);
                            }}
                            className="px-1.5 py-0.5 rounded bg-slate-800/90 hover:bg-cyan-500/25 border border-slate-700 text-[9px] text-slate-200 cursor-pointer"
                          >
                            {arm.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-6 gap-1.5">
                      {(
                        params.multiColorPalette && params.multiColorPalette.length >= 2
                          ? params.multiColorPalette
                          : ['#22d3ee', '#f59e0b', '#ec4899', '#a855f7', '#34d399', '#fb7185']
                      )
                        .slice(0, 6)
                        .map((hexCol, cIdx, arr) => (
                          <input
                            key={cIdx}
                            type="color"
                            value={hexCol}
                            title={`Tono instancia #${cIdx + 1}`}
                            onChange={(e) => {
                              const nextPal = [...arr];
                              nextPal[cIdx] = e.target.value;
                              setIsCanvasBlank(false);
                              setParams((prev) => ({
                                ...prev,
                                multiColorEnabled: true,
                                multiColorPalette: nextPal,
                              }));
                            }}
                            className="w-full h-6 rounded cursor-pointer bg-transparent border border-slate-700"
                          />
                        ))}
                    </div>

                    <SliderControl
                      label="Variación Tonal entre Piezas"
                      value={params.multiColorVariation ?? 0.35}
                      min={0}
                      max={1.0}
                      step={0.05}
                      onChange={(v) => updateParam('multiColorVariation', v)}
                    />
                  </div>

                  {/* Card 3: Physical PBR Translucency & Refraction */}
                  <div className="bg-[#101927] border border-sky-500/35 rounded-lg p-3 space-y-2.5">
                    <div className="flex items-center justify-between gap-1 flex-wrap">
                      <span className="text-[11px] font-semibold text-sky-200">
                        💎 Material Translúcido &amp; Refracción PBR
                      </span>
                      <div className="flex items-center gap-1">
                        {[
                          {
                            label: 'Opaco',
                            mode: 'natural_botanical' as TonalShaderMode,
                            tr: 0,
                            ior: 1.38,
                            wet: 0.2,
                          },
                          {
                            label: '🍄 Seta',
                            mode: 'biolum_translucent_fungi' as TonalShaderMode,
                            tr: 0.72,
                            ior: 1.36,
                            wet: 0.78,
                          },
                          {
                            label: '💎 Cristal',
                            mode: 'translucent_crystal_glass' as TonalShaderMode,
                            tr: 0.86,
                            ior: 1.52,
                            wet: 0.92,
                          },
                          {
                            label: '💧 Gel',
                            mode: 'translucent_jelly' as TonalShaderMode,
                            tr: 0.62,
                            ior: 1.4,
                            wet: 0.88,
                          },
                        ].map((preset) => (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() => {
                              setIsCanvasBlank(false);
                              setParams((prev) => ({
                                ...prev,
                                tonalMode: preset.mode,
                                translucency: preset.tr,
                                refractionIOR: preset.ior,
                                wetnessGloss: preset.wet,
                              }));
                            }}
                            className={`px-1.5 py-0.5 rounded border text-[9.5px] cursor-pointer ${
                              Math.abs((params.translucency ?? 0) - preset.tr) < 0.08 &&
                              params.tonalMode === preset.mode
                                ? 'bg-sky-500/30 border-sky-400 text-sky-100 font-semibold'
                                : 'bg-slate-800/90 border-slate-700 text-slate-300 hover:border-sky-400/60'
                            }`}
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <SliderControl
                      label="Translucidez / Transmisión PBR"
                      value={params.translucency ?? 0}
                      min={0}
                      max={1.0}
                      step={0.05}
                      onChange={(v) => updateParam('translucency', v)}
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <SliderControl
                        label="Refracción (IOR)"
                        value={params.refractionIOR ?? 1.38}
                        min={1.05}
                        max={2.0}
                        step={0.02}
                        onChange={(v) => updateParam('refractionIOR', v)}
                      />
                      <SliderControl
                        label="Grosor Subsup."
                        value={params.subsurfaceThickness ?? 0.95}
                        min={0.15}
                        max={2.5}
                        step={0.05}
                        onChange={(v) => updateParam('subsurfaceThickness', v)}
                      />
                    </div>
                  </div>

                  {/* Card 4: Curated One-Click Multi-Color & Mottled Tonal Palettes */}
                  <div className="bg-[#151e2c] border border-slate-800/80 rounded-lg p-3 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                        {TONAL_PALETTE_PRESETS.length} Tonalidades y Moteados (1 Clic)
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 max-h-80 overflow-y-auto studio-scroll pr-0.5">
                      {TONAL_PALETTE_PRESETS.map((pal) => (
                        <button
                          key={pal.id}
                          type="button"
                          onClick={() => applyTonalPalette(pal)}
                          className="p-2 rounded border border-slate-800 bg-[#0e151f] hover:border-emerald-500/60 text-left flex flex-col gap-1 cursor-pointer transition-all"
                        >
                          <div className="text-[11px] font-semibold text-slate-100 truncate">
                            {pal.name}
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-[9px] text-emerald-400 truncate">
                              {pal.badge}
                            </span>
                            <div className="flex items-center gap-0.5">
                              <span
                                className="w-2 h-2 rounded-xs"
                                style={{ backgroundColor: pal.colorTrunk }}
                              />
                              <span
                                className="w-2 h-2 rounded-xs"
                                style={{ backgroundColor: pal.colorLeafMain }}
                              />
                              <span
                                className="w-2 h-2 rounded-xs"
                                style={{ backgroundColor: pal.colorLeafTip }}
                              />
                              <span
                                className="w-2 h-2 rounded-xs"
                                style={{ backgroundColor: pal.colorFlower }}
                              />
                              <span
                                className="w-2 h-2 rounded-xs"
                                style={{ backgroundColor: pal.colorAccent }}
                              />
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* FASE MODELAR 3D: CONSTRUCTOR DESDE CERO + HERRAMIENTAS RÁPIDAS SOBRE PRESETS */}
              {activePhase === 'sculpt' && (
                <div className="flex flex-col gap-3">
                  <SculptTreeDesignerPanel
                    sculptConfig={params.sculptTree ?? createBlankSculptConfig()}
                    isActiveEngine={params.engine === 'custom_sculpt'}
                    freehandTool={freehandTool}
                    onSetFreehandTool={activateSculptTool}
                    selectedLimbId={selectedSculptLimbId}
                    onSelectLimb={setSelectedSculptLimbId}
                    focusActiveLimbOnly={sculptFocusActiveLimb}
                    onToggleFocusMode={setSculptFocusActiveLimb}
                    sculptBrushRadius={sculptBrushRadius}
                    onChangeBrushRadius={setSculptBrushRadius}
                    windEnabled={params.windEnabled}
                    windStrength={params.windStrength}
                    windTurbulence={params.windTurbulence}
                    onChangeWindAnim={(patch) => {
                      setParams((prev) => ({
                        ...prev,
                        ...patch,
                      }));
                    }}
                    onStartFromScratch={handleStartSculptFromScratch}
                    onLoadStarterTemplate={handleLoadStarterSculptTemplate}
                    onLoadMegaTuleTemplate={handleLoadMegaTuleSculptTemplate}
                    onConvertCurrentPreset={handleConvertPresetToSculpt}
                    onUpdateConfig={handleUpdateSculptConfig}
                    onUpdateLimb={handleUpdateSculptLimb}
                    onDeleteLimb={handleDeleteSculptLimb}
                    onCreateTrunkFromContour={(contour) => {
                      const trunkR = Math.max(0.75, Math.min(3.5, sculptBrushRadius || 0.95));
                      const trunkH = Math.max(4.6, trunkR * 3.8);
                      const hasExistingTrunks = (params.sculptTree?.limbs || []).some((l) => l.kind === 'trunk');
                      const offX = hasExistingTrunks ? (Math.random() - 0.5) * 1.4 : 0;
                      const offZ = hasExistingTrunks ? (Math.random() - 0.5) * 1.4 : 0;
                      handleUpdateSculptConfig({ activeBaseContour: contour });
                      handleAddSculptLimb({
                        id: `sculpt_contour_${Date.now().toString(36)}`,
                        kind: 'trunk',
                        parentId: null,
                        parentT: 0,
                        level: 0,
                        points: [
                          { x: Number(offX.toFixed(2)), y: 0, z: Number(offZ.toFixed(2)) },
                          { x: Number((offX + 0.08).toFixed(2)), y: Number((trunkH * 0.35).toFixed(2)), z: Number((offZ - 0.05).toFixed(2)) },
                          { x: Number((offX - 0.05).toFixed(2)), y: Number((trunkH * 0.72).toFixed(2)), z: Number((offZ + 0.06).toFixed(2)) },
                          { x: Number((offX + 0.03).toFixed(2)), y: Number(trunkH.toFixed(2)), z: Number(offZ.toFixed(2)) },
                        ],
                        radiusStart: Number(trunkR.toFixed(2)),
                        radiusEnd: Number((trunkR * 0.36).toFixed(2)),
                        gnarl: 0.28,
                        gravityWeight: 0,
                        limbArchetype: 'tule_fluted',
                        baseContour: contour,
                      });
                    }}
                    hasCustomLeafActive={Boolean(params.customLeaf)}
                    customLeafName={params.customLeaf?.name}
                    onOpenLeafDesigner={() => selectPhase('leaves')}
                    onClearCustomLeaf={handleClearCustomLeaf}
                    surfaceSculptMode={surfaceSculptMode}
                    surfaceSculptRadius={surfaceSculptRadius}
                    surfaceSculptFalloff={surfaceSculptFalloff}
                    surfaceSculptStrength={surfaceSculptStrength}
                    onChangeSurfaceSculpt={(patch) => {
                      if (patch.mode !== undefined) setSurfaceSculptMode(patch.mode);
                      if (patch.radius !== undefined) setSurfaceSculptRadius(patch.radius);
                      if (patch.falloff !== undefined) setSurfaceSculptFalloff(patch.falloff);
                      if (patch.strength !== undefined) setSurfaceSculptStrength(patch.strength);
                    }}
                    ecosystemBase={quality.ecosystemBase || 'auto'}
                    ecosystemBaseScale={quality.ecosystemBaseScale ?? 1.0}
                    showGroundDisk={quality.showGroundDisk}
                    includeBaseInExport={quality.includeBaseInExport ?? true}
                    onChangeEcosystemBase={(patch) => {
                      if (patch.showGroundDisk !== undefined) {
                        updateQuality('showGroundDisk', patch.showGroundDisk);
                      }
                      if (patch.ecosystemBase !== undefined) {
                        updateQuality('ecosystemBase', patch.ecosystemBase);
                      }
                      if (patch.ecosystemBaseScale !== undefined) {
                        updateQuality('ecosystemBaseScale', patch.ecosystemBaseScale);
                      }
                      if (patch.includeBaseInExport !== undefined) {
                        updateQuality('includeBaseInExport', patch.includeBaseInExport);
                      }
                    }}
                    barkNormalRelief={params.barkNormalRelief ?? 1.0}
                    onChangeTextureRelief={(patch) => {
                      if (patch.barkNormalRelief !== undefined) {
                        updateParam('barkNormalRelief', patch.barkNormalRelief);
                      }
                      if (patch.foliageNormalRelief !== undefined) {
                        updateParam('foliageNormalRelief', patch.foliageNormalRelief);
                      }
                    }}
                  />

                  {params.engine !== 'custom_sculpt' && (
                    <details className="bg-[#121c2c] border border-cyan-500/35 rounded-lg overflow-hidden group">
                      <summary className="px-3 py-2 bg-[#162438] cursor-pointer flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-cyan-300 select-none">
                        <span>Herramientas Rápidas sobre Presets (Spline &amp; Poda 3D)</span>
                        <span className="text-[10px] text-slate-400 group-open:rotate-180 transition-transform">
                          ▾
                        </span>
                      </summary>
                      <div className="p-2.5 space-y-3">
                        {/* A. Freehand Mode Spline Drawing & Presets */}
                        <div className="bg-[#0d1624] border border-emerald-500/30 rounded-lg p-2 space-y-2">
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
                              ✏️ Modo Mano Alzada (Freehand Spline)
                            </span>
                            {(params.freehandSplinePts?.length ?? 0) >= 2 && (
                              <button
                                type="button"
                                onClick={() => {
                                  updateParam('freehandSplinePts', []);
                                  setFreehandTool('none');
                                  showTempNotice('Curva Spline restablecida a vertical');
                                }}
                                className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[9px] text-amber-300 border border-slate-700 cursor-pointer"
                              >
                                Reset Spline
                              </button>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setFreehandTool((prev) =>
                                prev === 'spline_draw' ? 'none' : 'spline_draw'
                              )
                            }
                            className={`w-full py-1.5 px-2.5 rounded-md text-[11px] font-semibold border cursor-pointer transition-colors flex items-center justify-center gap-1.5 ${
                              freehandTool === 'spline_draw'
                                ? 'bg-emerald-500 text-slate-950 border-emerald-300 shadow-sm'
                                : 'bg-[#132032] text-emerald-200 border-emerald-500/40 hover:bg-emerald-500/20'
                            }`}
                          >
                            {freehandTool === 'spline_draw'
                              ? '🟢 Dibujando Tronco en Visor 3D (Arrastra el ratón)...'
                              : '✏️ Dibujar Curva de Tronco a Mano Alzada en el Visor'}
                          </button>
                          <div className="grid grid-cols-3 gap-1">
                            {FREEHAND_SPLINE_PRESETS.map((spPreset) => {
                              const isActive =
                                spPreset.points.length === 0
                                  ? !params.freehandSplinePts || params.freehandSplinePts.length === 0
                                  : JSON.stringify(params.freehandSplinePts) ===
                                    JSON.stringify(spPreset.points);
                              return (
                                <button
                                  key={spPreset.id}
                                  type="button"
                                  title={spPreset.description}
                                  onClick={() => {
                                    updateParam('freehandSplinePts', spPreset.points);
                                    showTempNotice(`Spline: ${spPreset.label}`);
                                  }}
                                  className={`px-1.5 py-1 rounded text-[9.5px] font-medium border cursor-pointer truncate ${
                                    isActive
                                      ? 'bg-emerald-500/30 border-emerald-400 text-emerald-100 font-semibold'
                                      : 'bg-[#131d2c] border-slate-700/80 text-slate-300 hover:border-emerald-400/50'
                                  }`}
                                >
                                  {spPreset.icon} {spPreset.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* B. Interactive Trim Brush & Solar Shade Pruning */}
                        <div className="bg-[#0d1624] border border-rose-500/30 rounded-lg p-2 space-y-2">
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-rose-300">
                              ✂️ Poda Interactiva &amp; Sombra Interior
                            </span>
                            {(params.trimmedPruneSpheres?.length ?? 0) > 0 && (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateParam(
                                      'trimmedPruneSpheres',
                                      (params.trimmedPruneSpheres || []).slice(0, -1)
                                    )
                                  }
                                  className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[9px] text-slate-200 border border-slate-700 cursor-pointer"
                                >
                                  ↩️ Deshacer
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    updateParam('trimmedPruneSpheres', []);
                                    showTempNotice('Copa restaurada');
                                  }}
                                  className="px-1.5 py-0.5 rounded bg-rose-950/80 hover:bg-rose-900 text-[9px] text-rose-200 border border-rose-500/40 cursor-pointer"
                                >
                                  Restaurar ({params.trimmedPruneSpheres?.length})
                                </button>
                              </div>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setFreehandTool((prev) =>
                                prev === 'trim_brush' ? 'none' : 'trim_brush'
                              )
                            }
                            className={`w-full py-1.5 px-2.5 rounded-md text-[11px] font-semibold border cursor-pointer transition-colors flex items-center justify-center gap-1.5 ${
                              freehandTool === 'trim_brush'
                                ? 'bg-rose-500 text-white border-rose-300 shadow-sm'
                                : 'bg-[#1b1525] text-rose-200 border-rose-500/40 hover:bg-rose-500/20'
                            }`}
                          >
                            {freehandTool === 'trim_brush'
                              ? '🔴 Pincel de Poda Activo (Pasa el ratón por las ramas)...'
                              : '✂️ Activar Pincel de Poda (Trim Brush) en el Visor 3D'}
                          </button>
                          {freehandTool === 'trim_brush' && (
                            <SliderControl
                              label="Radio del Pincel de Poda 3D"
                              value={trimBrushRadiusM}
                              min={0.35}
                              max={2.2}
                              step={0.05}
                              unit="m"
                              onChange={(v) => setTrimBrushRadiusM(v)}
                            />
                          )}
                          <SliderControl
                            label="☀️ Poda por Sombra Interior (Shade Pruning)"
                            value={Math.round((params.shadePruning ?? 0) * 100)}
                            min={0}
                            max={85}
                            step={5}
                            unit="%"
                            onChange={(v) => updateParam('shadePruning', Number((v / 100).toFixed(2)))}
                          />
                          <SliderControl
                            label="🪵 Ramas Secas / Desgajadas (Deadwood Jin)"
                            value={Math.round((params.brokenDeadBranches ?? 0) * 100)}
                            min={0}
                            max={70}
                            step={5}
                            unit="%"
                            onChange={(v) =>
                              updateParam('brokenDeadBranches', Number((v / 100).toFixed(2)))
                            }
                          />
                          <SliderControl
                            label="🔱 Bifurcación de Tronco (Trunk Splitting)"
                            value={params.trunkSplitCount ?? 1}
                            min={1}
                            max={4}
                            step={1}
                            onChange={(v) => updateParam('trunkSplitCount', v)}
                          />
                          <SliderControl
                            label="📐 Pasos Proporcionales en Pisos (Whorls)"
                            value={Math.round((params.proportionalSteps ?? 0) * 100)}
                            min={0}
                            max={100}
                            step={5}
                            unit="%"
                            onChange={(v) =>
                              updateParam('proportionalSteps', Number((v / 100).toFixed(2)))
                            }
                          />
                        </div>
                      </div>
                    </details>
                  )}
                </div>
              )}

              {/* FASE HOJAS: DISEÑADOR DE HOJAS 3D Y SHADERS DE HOJA */}
              {activePhase === 'leaves' && (
                <LeafDesignerPanel
                  activeLeaf={params.customLeaf}
                  speciesLeaf={speciesDefaultLeaf}
                  isAppliedToTree={Boolean(params.customLeaf)}
                  libraryLeaves={allLibraryLeaves}
                  onApplyLeafToTree={handleApplyCustomLeaf}
                  onClearLeafFromTree={handleClearCustomLeaf}
                  onSaveLeafToLibrary={handleSaveCustomLeaf}
                  onDeleteLeafFromLibrary={handleDeleteCustomLeaf}
                  initialDraftLeaf={leafEditorDraft}
                />
              )}

              {/* FASE ANATOMÍA: PIEZAS MODULARES Y SLIDERS ESTRUCTURALES */}
              {activePhase === 'anatomy' && (
                <div className="flex flex-col gap-2.5">
                  {/* 1. PARTES MODULARES DEL OBJETO (7 CAPAS) Y ELEMENTOS GUARDADOS */}
                  <details open className="bg-[#131d2b] border border-emerald-500/40 rounded-lg overflow-hidden group">
                    <summary className="px-3 py-2 bg-[#162334] cursor-pointer flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-emerald-400 select-none">
                      <span>1. Piezas Modulares del Objeto ({customElements.length} IA)</span>
                      <span className="text-[10px] text-slate-400 group-open:rotate-180 transition-transform">▾</span>
                    </summary>
                    <div className="p-2.5 space-y-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          setLibrarySubTab('parts');
                          selectPhase('library');
                        }}
                        className="w-full py-1 px-2 rounded bg-[#0d141d] hover:bg-amber-950/40 border border-amber-500/35 text-[10px] text-amber-200 font-medium flex items-center justify-between cursor-pointer"
                      >
                        <span className="flex items-center gap-1.5">
                          <Sparkles className="w-3 h-3 text-amber-400" />
                          Ver tarjetas visuales de Partes guardadas ({savedPartModules.length})
                        </span>
                        <span className="text-amber-400">Abrir →</span>
                      </button>

                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={newPartNameInput}
                          onChange={(e) => setNewPartNameInput(e.target.value)}
                          placeholder="Nombre opcional para guardar parte..."
                          className="flex-1 min-w-0 bg-[#0d141d] border border-slate-700 rounded px-2 py-1 text-[10px] text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
                        />
                        <button
                          onClick={() => {
                            const currentElem: CustomBotanicalElement = params.customElement || {
                              id: `elem_custom_${Date.now()}`,
                              name: `Elemento Modular #${params.seed}`,
                              scientificName: 'Botanica modularis sp.',
                              description: 'Combinación personalizada de tallo, superficie, copa y filamentos.',
                              createdAt: Date.now(),
                              stemStructure: 'multi_stalk_umbel_colony',
                              canopyElement: 'custom_fungi_cap',
                              surfaceElement: 'smooth_striated',
                              hangingElement: 'weeping_filaments',
                              lobeCount: 6,
                              cupDepth: 0.45,
                              spiralTurns: 1.35,
                              spiralArms: 8,
                              stemCount: 8,
                              trunkBentS: 0.32,
                              branchSpread: 0.65,
                              branchDroop: 0.18,
                              capDomeHeight: 0.56,
                              capSpotDensity: 0.85,
                              gillCount: 24,
                              petalOpenness: 0.35,
                              leafSerration: 0.4,
                              thornDensity: 0.15,
                              thornLength: 0.9,
                              filamentCount: 24,
                              filamentLength: 1.2,
                              padLayers: 6,
                            };
                            const autoLabel = `${STEM_STRUCTURE_META[currentElem.stemStructure]?.label.split(' ')[0] || 'Parte'} + ${CANOPY_ELEMENT_META[currentElem.canopyElement]?.label.split(' ')[0] || 'Copa'} #${params.seed}`;
                            const finalName = newPartNameInput.trim() || autoLabel;
                            const toSave: CustomBotanicalElement = {
                              ...currentElem,
                              id: `elem_user_${Date.now()}`,
                              name: finalName,
                              createdAt: Date.now(),
                            };
                            const updated = saveCustomElementToApp(toSave);
                            setCustomElements(updated);
                            const updatedModules = saveCustomPartModule(finalName, 'canopy', toSave);
                            setSavedPartModules(updatedModules);
                            setNewPartNameInput('');
                            updateParam('engine', 'composed_custom');
                            updateParam('foliageType', 'ai_custom_element');
                            updateParam('customElement', toSave);
                            showTempNotice(`Parte "${finalName}" guardada en biblioteca IA`);
                          }}
                          className="px-2 py-1 rounded bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/50 text-emerald-200 text-[10px] font-semibold cursor-pointer shrink-0"
                        >
                          + Guardar Parte
                        </button>
                      </div>

                      {(() => {
                        const cleanPartName = (raw: string) =>
                          raw.replace(/^\d+\.\s*✨?\s*/, '').split('(')[0].trim();

                        const inferred = inferDefaultCustomElement(params);
                        const curStem = inferred.stemStructure;
                        const curCanopy = inferred.canopyElement;
                        const curSurface = inferred.surfaceElement;
                        const curHanging = inferred.hangingElement;
                        const curTip = inferred.synthesizedTipPrimitive || 'none';
                        const curBasal = inferred.synthesizedBasalFoliage || 'none';
                        const curBark = params.barkType;

                        const slots: Array<{
                          kind: PartThumbKind;
                          title: string;
                          value: string;
                          label: string;
                          fullWidth?: boolean;
                        }> = [
                          {
                            kind: 'stem',
                            title: 'Tallo / Tronco',
                            value: curStem,
                            label: cleanPartName(STEM_STRUCTURE_META[curStem]?.label || curStem),
                          },
                          {
                            kind: 'canopy',
                            title: 'Copa / Flor',
                            value: curCanopy,
                            label: cleanPartName(CANOPY_ELEMENT_META[curCanopy]?.label || curCanopy),
                          },
                          {
                            kind: 'surface',
                            title: 'Superficie',
                            value: curSurface,
                            label: cleanPartName(SURFACE_ELEMENT_META[curSurface]?.label || curSurface),
                          },
                          {
                            kind: 'hanging',
                            title: 'Colgantes',
                            value: curHanging,
                            label: cleanPartName(HANGING_ELEMENT_META[curHanging]?.label || curHanging),
                          },
                          {
                            kind: 'tip',
                            title: 'Puntas',
                            value: curTip,
                            label: cleanPartName(SYNTHESIZED_TIP_META[curTip]?.label || curTip),
                          },
                          {
                            kind: 'basal',
                            title: 'Base',
                            value: curBasal,
                            label: cleanPartName(SYNTHESIZED_BASAL_META[curBasal]?.label || curBasal),
                          },
                          {
                            kind: 'bark',
                            title: 'Shader Corteza',
                            value: curBark,
                            label: cleanPartName(BARK_TYPE_META[curBark]?.label || curBark),
                            fullWidth: true,
                          },
                        ];

                        const pickerOptions: Record<
                          PartThumbKind,
                          Array<{ id: string; label: string }>
                        > = {
                          stem: (Object.keys(STEM_STRUCTURE_META) as StemStructureType[]).map((k) => ({
                            id: k,
                            label: cleanPartName(STEM_STRUCTURE_META[k].label),
                          })),
                          canopy: (Object.keys(CANOPY_ELEMENT_META) as CanopyElementType[]).map((k) => ({
                            id: k,
                            label: cleanPartName(CANOPY_ELEMENT_META[k].label),
                          })),
                          surface: (Object.keys(SURFACE_ELEMENT_META) as SurfaceElementType[]).map((k) => ({
                            id: k,
                            label: cleanPartName(SURFACE_ELEMENT_META[k].label),
                          })),
                          hanging: (Object.keys(HANGING_ELEMENT_META) as HangingElementType[]).map((k) => ({
                            id: k,
                            label: cleanPartName(HANGING_ELEMENT_META[k].label),
                          })),
                          tip: (Object.keys(SYNTHESIZED_TIP_META) as SynthesizedTipPrimitive[]).map((k) => ({
                            id: k,
                            label: cleanPartName(SYNTHESIZED_TIP_META[k].label),
                          })),
                          basal: (Object.keys(SYNTHESIZED_BASAL_META) as SynthesizedBasalFoliageType[]).map((k) => ({
                            id: k,
                            label: cleanPartName(SYNTHESIZED_BASAL_META[k].label),
                          })),
                          bark: CURATED_BARK_TYPES.map((k) => ({
                            id: k,
                            label: cleanPartName(BARK_TYPE_META[k].label),
                          })),
                        };

                        const activeSlot = slots.find((s) => s.kind === activePartPicker);

                        return (
                          <div className="space-y-2">
                            <div className="grid grid-cols-2 gap-1.5">
                              {slots.map((slot) => {
                                const isOpen = activePartPicker === slot.kind;
                                if (slot.kind === 'bark') {
                                  return (
                                    <button
                                      key={slot.kind}
                                      onClick={() =>
                                        setActivePartPicker(isOpen ? null : slot.kind)
                                      }
                                      className={`col-span-2 relative overflow-hidden rounded-md border text-left transition-all cursor-pointer h-14 ${
                                        isOpen
                                          ? 'border-emerald-400 ring-1 ring-emerald-400/70'
                                          : 'border-slate-700/80 hover:border-emerald-500/60'
                                      }`}
                                      title={`Elegir ${slot.title} y editar sus parámetros`}
                                    >
                                      <PartVisualThumb
                                        kind="bark"
                                        value={slot.value}
                                        colorTrunk={params.colorTrunk}
                                        colorMain={params.colorLeafMain}
                                        colorTip={params.colorLeafTip}
                                        colorFlower={params.colorFlower}
                                        colorAccent={params.colorAccent}
                                        fillContainer={true}
                                        className="absolute inset-0 w-full h-full object-cover"
                                      />
                                      <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/60 to-black/35" />
                                      <div className="relative z-10 h-full px-2.5 flex items-center justify-between gap-2">
                                        <div className="min-w-0 flex-1">
                                          <div className="text-[9px] uppercase tracking-wider text-emerald-300/90 font-semibold">
                                            {slot.title}
                                          </div>
                                          <div className="text-[10.5px] text-white font-semibold truncate drop-shadow">
                                            {slot.label}
                                          </div>
                                        </div>
                                        <span className="text-[10px] text-emerald-200 bg-black/50 px-1.5 py-0.5 rounded border border-emerald-500/35 shrink-0">
                                          {isOpen ? '▴ Cerrar' : '🎛️ Editar ▾'}
                                        </span>
                                      </div>
                                    </button>
                                  );
                                }
                                return (
                                  <button
                                    key={slot.kind}
                                    onClick={() =>
                                      setActivePartPicker(isOpen ? null : slot.kind)
                                    }
                                    className={`${
                                      slot.fullWidth ? 'col-span-2' : ''
                                    } flex items-center gap-2 p-1.5 rounded-md border text-left transition-colors cursor-pointer ${
                                      isOpen
                                        ? 'bg-emerald-950/60 border-emerald-400'
                                        : 'bg-[#0d141d] border-slate-700/80 hover:border-emerald-500/50'
                                    }`}
                                    title={`Elegir ${slot.title} visualmente`}
                                  >
                                    <PartVisualThumb
                                      kind={slot.kind}
                                      value={slot.value}
                                      colorTrunk={params.colorTrunk}
                                      colorMain={params.colorLeafMain}
                                      colorTip={params.colorLeafTip}
                                      colorFlower={params.colorFlower}
                                      colorAccent={params.colorAccent}
                                      size={32}
                                    />
                                    <div className="min-w-0 flex-1">
                                      <div className="text-[9px] uppercase tracking-wider text-slate-400 font-semibold">
                                        {slot.title}
                                      </div>
                                      <div className="text-[10px] text-slate-100 font-medium truncate">
                                        {slot.label}
                                      </div>
                                    </div>
                                    <span className="text-[10px] text-slate-400 shrink-0">
                                      {isOpen ? '▴' : '▾'}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>

                            {activePartPicker && activeSlot && (
                              <div className="bg-[#0a1018] border border-emerald-500/45 rounded-lg p-2 space-y-2">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[10px] font-semibold text-emerald-300">
                                    Elige {activeSlot.title} ({pickerOptions[activePartPicker].length})
                                  </span>
                                  <div className="flex items-center gap-2">
                                    {activePartPicker === 'bark' && (
                                      <button
                                        onClick={() => setShowBarkParamsEditor((v) => !v)}
                                        className={`text-[9.5px] px-1.5 py-0.5 rounded border cursor-pointer transition-colors ${
                                          showBarkParamsEditor
                                            ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                                            : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:text-white'
                                        }`}
                                        title="Mostrar u ocultar parámetros del shader de corteza"
                                      >
                                        🎛️ Parámetros
                                      </button>
                                    )}
                                    <button
                                      onClick={() => setActivePartPicker(null)}
                                      className="text-[10px] text-slate-400 hover:text-white cursor-pointer"
                                    >
                                      Cerrar ✕
                                    </button>
                                  </div>
                                </div>
                                <div className="space-y-2 max-h-64 overflow-y-auto studio-scroll pr-0.5">
                                  {(() => {
                                    const subMap = new Map<string, Array<{ id: string; label: string }>>();
                                    for (const opt of pickerOptions[activePartPicker]) {
                                      const gTitle = getPartSubGroup(activePartPicker, opt.id);
                                      if (!subMap.has(gTitle)) subMap.set(gTitle, []);
                                      subMap.get(gTitle)!.push(opt);
                                    }
                                    return Array.from(subMap.entries()).map(([gTitle, opts]) => (
                                      <div key={gTitle} className="space-y-1">
                                        <div className="text-[9px] font-semibold uppercase tracking-wider text-emerald-300/90 px-1 pt-0.5 flex items-center justify-between border-b border-slate-800/80 pb-0.5">
                                          <span>{gTitle}</span>
                                          <span className="text-slate-500 font-mono">{opts.length}</span>
                                        </div>
                                        <div className={`grid ${activePartPicker === 'bark' ? 'grid-cols-2 gap-1.5' : 'grid-cols-3 gap-1.5'}`}>
                                          {opts.map((opt) => {
                                            const selected = activeSlot.value === opt.id;
                                            if (activePartPicker === 'bark') {
                                              return (
                                                <button
                                                  key={opt.id}
                                                  draggable={true}
                                                  onDragStart={(e) => {
                                                    e.dataTransfer.setData('application/arborea-bark', opt.id);
                                                    e.dataTransfer.setData('application/arborea-shader-kind', 'bark');
                                                    e.dataTransfer.setData('application/arborea-shader-id', opt.id);
                                                    e.dataTransfer.setData('application/arborea-shader-label', opt.label);
                                                    e.dataTransfer.setData('text/plain', opt.id);
                                                    e.dataTransfer.effectAllowed = 'copy';
                                                  }}
                                                  onClick={() => {
                                                    handleAssignBarkShader(opt.id as BarkType);
                                                    setShowBarkParamsEditor(true);
                                                  }}
                                                  className={`relative overflow-hidden h-20 rounded-md border text-left cursor-pointer transition-all group ${
                                                    selected
                                                      ? 'border-emerald-400 ring-2 ring-emerald-400/70 shadow-lg shadow-emerald-950/60'
                                                      : 'border-slate-700/80 hover:border-emerald-500/70'
                                                  }`}
                                                  title={`${opt.label} — Clic para aplicar y editar parámetros`}
                                                >
                                                  <PartVisualThumb
                                                    kind="bark"
                                                    value={opt.id}
                                                    colorTrunk={params.colorTrunk}
                                                    colorMain={params.colorLeafMain}
                                                    colorTip={params.colorLeafTip}
                                                    colorFlower={params.colorFlower}
                                                    colorAccent={params.colorAccent}
                                                    fillContainer={true}
                                                    className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                                  />
                                                  <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/40 to-transparent" />
                                                  {selected && (
                                                    <span className="absolute top-1 right-1 z-10 text-[8.5px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/90 text-slate-950 shadow">
                                                      Activo
                                                    </span>
                                                  )}
                                                  <span className="relative z-10 flex items-end h-full p-1.5 text-[9.5px] font-medium leading-tight text-white drop-shadow line-clamp-2">
                                                    {opt.label}
                                                  </span>
                                                </button>
                                              );
                                            }
                                            return (
                                              <button
                                                key={opt.id}
                                                draggable={true}
                                                onDragStart={(e) => {
                                                  e.dataTransfer.setData('application/arborea-bark', opt.id);
                                                  e.dataTransfer.setData('application/arborea-shader-kind', activePartPicker || 'bark');
                                                  e.dataTransfer.setData('application/arborea-shader-id', opt.id);
                                                  e.dataTransfer.setData('application/arborea-shader-label', opt.label);
                                                  e.dataTransfer.setData('text/plain', opt.id);
                                                  e.dataTransfer.effectAllowed = 'copy';
                                                }}
                                                onClick={() => {
                                                  if (activePartPicker === 'stem') {
                                                    updateCustomPart({ stemStructure: opt.id as StemStructureType });
                                                  } else if (activePartPicker === 'canopy') {
                                                    const nextCanopy = opt.id as CanopyElementType;
                                                    updateCustomPart({
                                                      canopyElement: nextCanopy,
                                                      synthesizedHeadTopology:
                                                        nextCanopy === 'procedural_lathe_head'
                                                          ? 'revolved_lathe_chalice'
                                                          : nextCanopy === 'custom_spline_leaf_crown'
                                                          ? 'spline_petal_corona'
                                                          : 'none',
                                                    });
                                                  } else if (activePartPicker === 'surface') {
                                                    updateCustomPart({ surfaceElement: opt.id as SurfaceElementType });
                                                  } else if (activePartPicker === 'hanging') {
                                                    updateCustomPart({ hangingElement: opt.id as HangingElementType });
                                                  } else if (activePartPicker === 'tip') {
                                                    updateCustomPart({ synthesizedTipPrimitive: opt.id as SynthesizedTipPrimitive });
                                                  } else if (activePartPicker === 'basal') {
                                                    updateCustomPart({ synthesizedBasalFoliage: opt.id as SynthesizedBasalFoliageType });
                                                  } else if (activePartPicker === 'bark') {
                                                    handleAssignBarkShader(opt.id as BarkType);
                                                  }
                                                }}
                                                className={`flex flex-col items-center gap-1 p-1.5 rounded border text-center cursor-pointer transition-colors ${
                                                  selected
                                                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                                                    : 'bg-[#111926] border-slate-800 hover:border-slate-600 text-slate-300'
                                                }`}
                                                title={opt.label}
                                              >
                                                <PartVisualThumb
                                                  kind={activePartPicker}
                                                  value={opt.id}
                                                  colorTrunk={params.colorTrunk}
                                                  colorMain={params.colorLeafMain}
                                                  colorTip={params.colorLeafTip}
                                                  colorFlower={params.colorFlower}
                                                  colorAccent={params.colorAccent}
                                                  size={38}
                                                />
                                                <span className="text-[9px] leading-tight line-clamp-2 w-full">
                                                  {opt.label}
                                                </span>
                                              </button>
                                            );
                                          })}
                                        </div>
                                      </div>
                                    ));
                                  })()}
                                </div>

                                {activePartPicker === 'bark' && showBarkParamsEditor && (
                                  <div className="pt-2 border-t border-emerald-500/35 space-y-2">
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="text-[10px] font-semibold text-emerald-300 truncate">
                                        🎛️ Parámetros: {activeSlot.label}
                                      </span>
                                      <button
                                        onClick={() => setShowBarkParamsEditor(false)}
                                        className="text-[9.5px] text-slate-400 hover:text-white cursor-pointer shrink-0"
                                      >
                                        Ocultar
                                      </button>
                                    </div>

                                    <div className="grid grid-cols-2 gap-2">
                                      <label className="flex items-center justify-between gap-2 bg-[#111926] border border-slate-800 rounded px-2 py-1 text-[10px] text-slate-300 cursor-pointer">
                                        <span>Color Base</span>
                                        <input
                                          type="color"
                                          value={params.colorTrunk}
                                          onChange={(e) => updateParam('colorTrunk', e.target.value)}
                                          className="w-7 h-5 rounded cursor-pointer bg-transparent border border-slate-700"
                                        />
                                      </label>
                                      <label className="flex items-center justify-between gap-2 bg-[#111926] border border-slate-800 rounded px-2 py-1 text-[10px] text-slate-300 cursor-pointer">
                                        <span>Color Fisuras / Musgo</span>
                                        <input
                                          type="color"
                                          value={params.colorAccent || params.colorFlower}
                                          onChange={(e) => updateParam('colorAccent', e.target.value)}
                                          className="w-7 h-5 rounded cursor-pointer bg-transparent border border-slate-700"
                                        />
                                      </label>
                                    </div>

                                    <div>
                                      <div className="text-[9.5px] text-slate-400 mb-0.5">Modo Tonal GLSL</div>
                                      <select
                                        value={tonalModeNow}
                                        onChange={(e) =>
                                          updateParam('tonalMode', e.target.value as TonalShaderMode)
                                        }
                                        className="w-full bg-[#0e151f] border border-slate-700 rounded px-2 py-1 text-[10.5px] text-emerald-200 cursor-pointer"
                                      >
                                        {(Object.keys(TONAL_SHADER_META) as TonalShaderMode[]).map((tm) => (
                                          <option key={tm} value={tm}>
                                            {TONAL_SHADER_META[tm].short} — {TONAL_SHADER_META[tm].label}
                                          </option>
                                        ))}
                                      </select>
                                    </div>

                                    <div className="grid grid-cols-2 gap-2">
                                      <SliderControl
                                        label="Rugosidad PBR"
                                        value={params.barkRoughness ?? 0.85}
                                        min={0.05}
                                        max={1.0}
                                        step={0.05}
                                        onChange={(v) => updateParam('barkRoughness', v)}
                                      />
                                      <SliderControl
                                        label="Relieve Normal / 3D"
                                        value={params.barkNormalRelief ?? 1.0}
                                        min={0}
                                        max={3.5}
                                        step={0.05}
                                        unit="×"
                                        onChange={(v) => updateParam('barkNormalRelief', v)}
                                      />
                                      <SliderControl
                                        label="Escala Patrón / Vetas"
                                        value={params.patternScale ?? 1.0}
                                        min={0.25}
                                        max={3.0}
                                        step={0.05}
                                        unit="×"
                                        onChange={(v) => updateParam('patternScale', v)}
                                      />
                                      <SliderControl
                                        label="Contraste Patrón"
                                        value={params.patternContrast ?? 0.55}
                                        min={0}
                                        max={1.0}
                                        step={0.05}
                                        onChange={(v) => updateParam('patternContrast', v)}
                                      />
                                      <SliderControl
                                        label="Humedad / Brillo"
                                        value={params.wetnessGloss ?? 0.2}
                                        min={0}
                                        max={1.0}
                                        step={0.05}
                                        onChange={(v) => updateParam('wetnessGloss', v)}
                                      />
                                      <SliderControl
                                        label="Iridiscencia"
                                        value={params.iridescenceAmount ?? 0.2}
                                        min={0}
                                        max={1.0}
                                        step={0.05}
                                        onChange={(v) => updateParam('iridescenceAmount', v)}
                                      />
                                      <SliderControl
                                        label="Emisividad"
                                        value={params.emissiveIntensity ?? 0}
                                        min={0}
                                        max={2.5}
                                        step={0.05}
                                        onChange={(v) => updateParam('emissiveIntensity', v)}
                                      />
                                      <SliderControl
                                        label="Matiz (Hue)"
                                        value={params.hueShift ?? 0}
                                        min={-180}
                                        max={180}
                                        step={5}
                                        unit="°"
                                        onChange={(v) => updateParam('hueShift', v)}
                                      />
                                    </div>
                                  </div>
                                )}
                              </div>
                            )}

                            {/* Quick Bonsai / Canopy Leaf Type Selector */}
                            {params.engine === 'composed_custom' &&
                              (curCanopy === 'cloud_bonsai_pads' || curCanopy === 'custom_leaf_lamina') && (
                                <div className="bg-[#0d141d] border border-emerald-500/35 rounded-md p-2 space-y-1">
                                  <div className="flex items-center justify-between text-[10px]">
                                    <span className="font-semibold text-emerald-300">
                                      🍃 Tipo de Hoja en Copa / Bonsái
                                    </span>
                                    <span className="text-[9px] text-slate-400">
                                      {curCanopy === 'cloud_bonsai_pads' ? 'Ramillos 3D' : 'Láminas'}
                                    </span>
                                  </div>
                                  <select
                                    value={params.foliageType}
                                    onChange={(e) =>
                                      updateParam('foliageType', e.target.value as FoliageType)
                                    }
                                    className="w-full bg-[#131d2b] border border-slate-700 rounded px-2 py-1 text-[10px] text-slate-100 cursor-pointer"
                                  >
                                    <option value="broadleaf_ovate">
                                      Ramillo Fino Bonsái (Compuesto)
                                    </option>
                                    <option value="broadleaf_palmate">
                                      Arce Japonés Palmeado (5 Puntas)
                                    </option>
                                    <option value="weeping_strands">
                                      Sauce Llorón / Hojas Colgantes
                                    </option>
                                    <option value="needles_fascicle">
                                      Acículas de Pino / Enebro
                                    </option>
                                    <option value="broadleaf_lanceolate">
                                      Hoja Lanceolada Esbelta
                                    </option>
                                    <option value="broadleaf_heart">
                                      Hoja Cordiforme / Corazón
                                    </option>
                                    <option value="broadleaf_ginkgo">
                                      Abanico Bilobulado (Ginkgo)
                                    </option>
                                    <option value="fronds_fern">
                                      Fronda Pinnada / Helecho
                                    </option>
                                    <option value="blossom_clusters">
                                      Ramillete con Flores 3D
                                    </option>
                                    <option value="ai_custom_element">
                                      Automático según Lóbulos
                                    </option>
                                  </select>
                                </div>
                              )}

                            {/* Live Flower / Bud Openness Quick-Slider in Section 1 */}
                            {([
                              'custom_flower_corolla',
                              'radiating_floret_head',
                              'lotus_magnolia_corolla_crown',
                              'passionflower_filament_corona',
                              'heliconia_bract_candelabra',
                              'custom_spline_leaf_crown',
                              'hanging_bell_cluster',
                              'succulent_fleshy_rosettes',
                              'dehiscent_seed_pods_coronas',
                              'procedural_lathe_head',
                              'conical_floral_spike',
                              'spotted_orchid_labellum_corolla',
                              'giant_arum_spathe_spadix',
                              'toothed_venus_jaw_trap',
                              'crater_tentacle_anemone',
                              'perforated_blossom_urn',
                              'caladium_heart_leaf_cluster',
                              'king_protea_crown',
                              'curled_horn_rosette',
                              'spiny_crater_dragon_orb',
                              'curled_witchhat_mushroom_cap',
                              'spherical_bubble_umbel',
                            ].includes(curCanopy) ||
                              params.foliageType === 'blossom_clusters' ||
                              curTip === 'micro_floret_star' ||
                              curTip === 'cupped_bell_calyx') && (
                              <div className="bg-[#0b1522] border border-pink-500/35 rounded-lg p-2 space-y-1.5 shadow-sm">
                                <div className="flex items-center justify-between">
                                  <span className="text-[10px] font-semibold text-pink-300 flex items-center gap-1.5">
                                    <span>🌸</span> Apertura de Flor / Capullo
                                  </span>
                                  <span className="text-[10px] font-mono text-pink-200 font-bold">
                                    {Math.round(
                                      (params.customElement?.petalOpenness ?? params.petalOpenness ?? 0.65) * 100
                                    )}%
                                  </span>
                                </div>
                                <input
                                  type="range"
                                  min={0}
                                  max={100}
                                  step={2}
                                  value={Math.round(
                                    (params.customElement?.petalOpenness ?? params.petalOpenness ?? 0.65) * 100
                                  )}
                                  onChange={(e) => {
                                    const val = Number((Number(e.target.value) / 100).toFixed(2));
                                    updateCustomPart({ petalOpenness: val });
                                    updateParam('petalOpenness', val);
                                  }}
                                  className="w-full accent-pink-500 cursor-pointer h-1.5 bg-slate-700 rounded-lg"
                                />
                                <div className="grid grid-cols-3 gap-1">
                                  {[
                                    { label: 'Capullo (0%)', val: 0 },
                                    { label: 'Copa (50%)', val: 0.5 },
                                    { label: 'Abierta (100%)', val: 1 },
                                  ].map((preset) => {
                                    const cur = params.customElement?.petalOpenness ?? params.petalOpenness ?? 0.65;
                                    const active = Math.abs(cur - preset.val) < 0.08;
                                    return (
                                      <button
                                        key={preset.label}
                                        type="button"
                                        onClick={() => {
                                          updateCustomPart({ petalOpenness: preset.val });
                                          updateParam('petalOpenness', preset.val);
                                        }}
                                        className={`px-1.5 py-0.5 rounded text-[9px] font-medium transition border cursor-pointer ${
                                          active
                                            ? 'bg-pink-500/30 border-pink-400 text-pink-200 font-bold'
                                            : 'bg-[#131f2e] border-slate-700/70 text-slate-300 hover:border-pink-400/50'
                                        }`}
                                      >
                                        {preset.label}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })()}

                      {params.customElement?.aiNewPartsReport && (
                        <div className="bg-emerald-950/40 border border-emerald-500/30 rounded px-2 py-1.5 text-[10px] text-emerald-200/90 leading-snug">
                          <span className="font-semibold text-emerald-300">Síntesis IA → 3D: </span>
                          {params.customElement.aiNewPartsReport}
                        </div>
                      )}
                    </div>
                  </details>

                  {/* 1B. CREADOR VISUAL DE NUEVAS PARTES (PERFIL REVOLUCIÓN & CURVA SPLINE PARA IA) */}
                  <details className="bg-[#131d2b] border border-amber-500/40 rounded-lg overflow-hidden group">
                    <summary className="px-3 py-2 bg-[#1a2232] cursor-pointer flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-amber-300 select-none">
                      <span className="flex items-center gap-1.5">
                        <Wand2 className="w-3.5 h-3.5 text-amber-400" />
                        Creador Visual de Nuevas Partes (IA)
                      </span>
                      <span className="text-[10px] text-slate-400 group-open:rotate-180 transition-transform">▾</span>
                    </summary>
                    <div className="p-2.5 space-y-2.5">
                      <p className="text-[10px] text-slate-400 leading-snug">
                        Esculpe una silueta 3D nueva por <strong className="text-amber-200">Revolución</strong> o <strong className="text-emerald-200">Curva Spline</strong> y guárdala para que la IA la reutilice.
                      </p>

                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          onClick={() =>
                            updateCustomPart({
                              canopyElement: 'procedural_lathe_head',
                              synthesizedHeadTopology: 'revolved_lathe_chalice',
                              latheProfileRadii:
                                params.customElement?.latheProfileRadii?.length &&
                                params.customElement.latheProfileRadii.length >= 4
                                  ? params.customElement.latheProfileRadii
                                  : [0.16, 0.68, 0.88, 0.56, 0.78, 0.92],
                            })
                          }
                          className={`py-1 px-2 rounded text-[10px] font-semibold border cursor-pointer ${
                            params.customElement?.canopyElement === 'procedural_lathe_head'
                              ? 'bg-amber-500 text-slate-950 border-amber-400'
                              : 'bg-[#0d141d] text-amber-200 border-amber-500/35 hover:border-amber-400'
                          }`}
                        >
                          Modo Revolución 3D
                        </button>
                        <button
                          onClick={() =>
                            updateCustomPart({
                              canopyElement: 'custom_spline_leaf_crown',
                              synthesizedHeadTopology: 'spline_petal_corona',
                              petalContourProfile:
                                params.customElement?.petalContourProfile?.length &&
                                params.customElement.petalContourProfile.length >= 4
                                  ? params.customElement.petalContourProfile
                                  : [0.14, 0.62, 0.98, 0.72, 0.94, 0.42, 0.08],
                            })
                          }
                          className={`py-1 px-2 rounded text-[10px] font-semibold border cursor-pointer ${
                            params.customElement?.canopyElement === 'custom_spline_leaf_crown'
                              ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                              : 'bg-[#0d141d] text-emerald-200 border-emerald-500/35 hover:border-emerald-400'
                          }`}
                        >
                          Modo Hoja / Pétalo Spline
                        </button>
                      </div>

                      {params.customElement?.canopyElement === 'custom_spline_leaf_crown' ? (
                        <div className="space-y-2 bg-[#0d141d] border border-emerald-500/30 rounded p-2">
                          <VisualPartProfileEditor
                            mode="spline"
                            values={
                              Array.isArray(params.customElement?.petalContourProfile) &&
                              params.customElement.petalContourProfile.length >= 4
                                ? params.customElement.petalContourProfile
                                : [0.14, 0.62, 0.98, 0.72, 0.94, 0.42, 0.08]
                            }
                            minVal={0.04}
                            maxVal={1.35}
                            presets={[
                              { label: 'Orquídea', pts: [0.16, 0.75, 1.15, 0.62, 1.08, 0.52, 0.1] },
                              { label: 'Lanza', pts: [0.08, 0.42, 0.72, 0.68, 0.48, 0.24, 0.04] },
                              { label: 'Corazón', pts: [0.22, 0.95, 1.12, 0.88, 0.56, 0.26, 0.05] },
                              { label: 'Garra', pts: [0.45, 0.65, 0.48, 0.34, 0.22, 0.12, 0.03] },
                            ]}
                            onChange={(nextPts) =>
                              updateCustomPart({
                                canopyElement: 'custom_spline_leaf_crown',
                                synthesizedHeadTopology: 'spline_petal_corona',
                                petalContourProfile: nextPts,
                              })
                            }
                          />

                          <SliderControl
                            label="Acopamiento / Concavidad"
                            value={params.customElement?.petalCupping ?? 0.38}
                            min={-0.6}
                            max={0.95}
                            step={0.05}
                            onChange={(v) => updateCustomPart({ petalCupping: v })}
                          />
                          <SliderControl
                            label="Torsión Helicoidal"
                            value={params.customElement?.petalTwistDeg ?? 14}
                            min={0}
                            max={90}
                            step={2}
                            unit="°"
                            onChange={(v) => updateCustomPart({ petalTwistDeg: v })}
                          />
                          <SliderControl
                            label="Ondulación del Borde"
                            value={params.customElement?.petalMarginWave ?? 0.16}
                            min={0}
                            max={0.5}
                            step={0.02}
                            onChange={(v) => updateCustomPart({ petalMarginWave: v })}
                          />
                        </div>
                      ) : (
                        <div className="space-y-2 bg-[#0d141d] border border-amber-500/30 rounded p-2">
                          <VisualPartProfileEditor
                            mode="lathe"
                            values={
                              Array.isArray(params.customElement?.latheProfileRadii) &&
                              params.customElement.latheProfileRadii.length >= 4
                                ? params.customElement.latheProfileRadii
                                : [0.16, 0.68, 0.88, 0.56, 0.78, 0.92]
                            }
                            minVal={0.08}
                            maxVal={1.3}
                            presets={[
                              { label: 'Cáliz', pts: [0.16, 0.68, 0.88, 0.56, 0.78, 0.92] },
                              { label: 'Cono Espira', pts: [0.95, 0.76, 0.58, 0.4, 0.24, 0.1] },
                              { label: 'Campana', pts: [0.98, 0.74, 0.52, 0.42, 0.34, 0.14] },
                              { label: 'Odre / Bulbo', pts: [0.22, 0.92, 1.05, 0.78, 0.42, 0.55] },
                            ]}
                            onChange={(nextRadii) =>
                              updateCustomPart({
                                canopyElement: 'procedural_lathe_head',
                                synthesizedHeadTopology: 'revolved_lathe_chalice',
                                latheProfileRadii: nextRadii,
                              })
                            }
                          />
                        </div>
                      )}

                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={newPartNameInput}
                          onChange={(e) => setNewPartNameInput(e.target.value)}
                          placeholder="Nombre de esta nueva parte..."
                          className="flex-1 min-w-0 bg-[#0d141d] border border-slate-700 rounded px-2 py-1 text-[10px] text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                        />
                        <button
                          onClick={() => {
                            const currentElem: CustomBotanicalElement = params.customElement || {
                              id: `elem_custom_${Date.now()}`,
                              name: `Parte Revolución #${params.seed}`,
                              scientificName: 'Botanica modularis sp.',
                              description: 'Silueta esculpida con el Creador Visual de Partes.',
                              createdAt: Date.now(),
                              stemStructure: 'herbaceous_curved_stalk',
                              canopyElement: 'procedural_lathe_head',
                              surfaceElement: 'smooth_striated',
                              hangingElement: 'none',
                              synthesizedHeadTopology: 'revolved_lathe_chalice',
                              latheProfileRadii: [0.16, 0.68, 0.88, 0.56, 0.78, 0.92],
                              lobeCount: 6,
                              cupDepth: 0.45,
                              spiralTurns: 1.25,
                              spiralArms: 6,
                              stemCount: 1,
                              trunkBentS: 0.25,
                              branchSpread: 0.55,
                              branchDroop: 0.15,
                              capDomeHeight: 0.56,
                              capSpotDensity: 0.5,
                              gillCount: 20,
                              petalOpenness: 0.45,
                              leafSerration: 0.35,
                              thornDensity: 0.1,
                              thornLength: 0.8,
                              filamentCount: 12,
                              filamentLength: 1.0,
                              padLayers: 6,
                            };
                            const isSpline = currentElem.canopyElement === 'custom_spline_leaf_crown';
                            const finalName =
                              newPartNameInput.trim() ||
                              `${isSpline ? 'Hoja Spline' : 'Cáliz Revolución'} #${params.seed}`;
                            const toSave: CustomBotanicalElement = {
                              ...currentElem,
                              id: `elem_user_${Date.now()}`,
                              name: finalName,
                              createdAt: Date.now(),
                            };
                            setCustomElements(saveCustomElementToApp(toSave));
                            setSavedPartModules(saveCustomPartModule(finalName, 'canopy', toSave));
                            setNewPartNameInput('');
                            updateParam('engine', 'composed_custom');
                            updateParam('foliageType', 'ai_custom_element');
                            updateParam('customElement', toSave);
                            showTempNotice(`Nueva parte "${finalName}" guardada para la IA`);
                          }}
                          className="px-2.5 py-1 rounded bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/50 text-amber-200 text-[10px] font-semibold cursor-pointer shrink-0"
                        >
                          + Guardar para IA
                        </button>
                      </div>
                    </div>
                  </details>

                  {/* 2, 3 y 4: SLIDERS CONTEXTUALES — SOLO LOS ÚTILES PARA LA ESPECIE EN EL VISOR */}
                  {(() => {
                    const isComposed = params.engine === 'composed_custom';
                    const isPalm = params.engine === 'palm';
                    const isCactus = params.engine === 'cactus';
                    const isConifer = params.engine === 'monopodial';
                    const isMossFungiEngine = params.engine === 'moss_fungi_rock';
                    const isAquatic = params.engine === 'aquatic_coral_algae';
                    const isTreeLike = ['sympodial', 'monopodial', 'weeping', 'palm', 'shrub', 'bamboo'].includes(params.engine);

                    const stem = params.customElement?.stemStructure || 'multi_stalk_umbel_colony';
                    const canopy = params.customElement?.canopyElement || 'custom_fungi_cap';
                    const surface = params.customElement?.surfaceElement || 'smooth_striated';
                    const hanging = params.customElement?.hangingElement || 'none';
                    const basal = params.customElement?.synthesizedBasalFoliage || 'none';
                    const headTopo = params.customElement?.synthesizedHeadTopology || 'none';

                    const showMultiStemSlider =
                      isComposed && !['herbaceous_curved_stalk', 'baobab_pachycaul_bottle'].includes(stem);
                    const showSCurveSlider =
                      isComposed && !['rosette_cluster', 'segmented_bamboo_equisetum'].includes(stem);
                    const showBranchSpreadSlider =
                      isComposed && !['rosette_cluster', 'creeping_rhizome_runners'].includes(stem);
                    const showDroopSlider =
                      isComposed && ['weeping_willow', 'sympodial_tree', 'mangrove_stilt_arch', 'dichotomous_dragon_tree'].includes(stem);
                    const showSpiralSlider =
                      isComposed && (stem === 'spiral_volute_vine' || stem === 'braided_helix_trunks' || surface === 'braided_vines' || hanging === 'curling_tendrils');
                    const showGnarlSlider =
                      isTreeLike || (isComposed && !['herbaceous_curved_stalk', 'segmented_bamboo_equisetum'].includes(stem));

                    const showFungiSliders =
                      isComposed &&
                      ['custom_fungi_cap', 'curled_witchhat_mushroom_cap', 'terraced_pagoda_caps'].includes(canopy);
                    const showUmbelOrSciFiSliders =
                      isComposed &&
                      (canopy === 'spherical_bubble_umbel' ||
                        headTopo === 'spherical_umbel_rays' ||
                        canopy === 'scifi_biolum_plasma_globes' ||
                        canopy === 'scifi_voronoi_ova_balloons');
                    const showBasalSliders = isComposed && basal !== 'none';
                    const tipPrim = params.customElement?.synthesizedTipPrimitive ?? 'none';
                    const showFlowerOpennessSlider =
                      params.foliageType === 'blossom_clusters' ||
                      (isComposed &&
                        ([
                          'custom_flower_corolla',
                          'radiating_floret_head',
                          'lotus_magnolia_corolla_crown',
                          'passionflower_filament_corona',
                          'heliconia_bract_candelabra',
                          'custom_spline_leaf_crown',
                          'hanging_bell_cluster',
                          'succulent_fleshy_rosettes',
                          'dehiscent_seed_pods_coronas',
                          'procedural_lathe_head',
                          'conical_floral_spike',
                          'spotted_orchid_labellum_corolla',
                          'giant_arum_spathe_spadix',
                          'toothed_venus_jaw_trap',
                          'crater_tentacle_anemone',
                          'perforated_blossom_urn',
                        ].includes(canopy) ||
                          headTopo === 'spline_petal_corona' ||
                          tipPrim === 'micro_floret_star' ||
                          tipPrim === 'cupped_bell_calyx'));
                    const showFlowerSliders =
                      isComposed &&
                      ([
                        'custom_flower_corolla',
                        'radiating_floret_head',
                        'lotus_magnolia_corolla_crown',
                        'passionflower_filament_corona',
                        'heliconia_bract_candelabra',
                        'custom_spline_leaf_crown',
                        'hanging_bell_cluster',
                        'crystal_prism_crown',
                        'succulent_fleshy_rosettes',
                        'dehiscent_seed_pods_coronas',
                        'conical_floral_spike',
                        'spotted_orchid_labellum_corolla',
                        'giant_arum_spathe_spadix',
                        'toothed_venus_jaw_trap',
                        'crater_tentacle_anemone',
                        'perforated_blossom_urn',
                      ].includes(canopy) ||
                        headTopo === 'spline_petal_corona');
                    const showLeafShapeSliders =
                      (isTreeLike && params.foliageType !== 'none') ||
                      (isComposed &&
                        [
                          'custom_leaf_lamina',
                          'stem_hugging_leaves',
                          'fenestrated_monstera_leaves',
                          'palmate_maple_star_leaves',
                          'pinnate_fern_palm_fronds',
                          'custom_spline_leaf_crown',
                        ].includes(canopy));
                    const showPadLayerSlider =
                      isComposed &&
                      [
                        'cloud_bonsai_pads',
                        'succulent_fleshy_rosettes',
                        'lotus_magnolia_corolla_crown',
                        'custom_spline_leaf_crown',
                        'conical_floral_spike',
                        'terraced_pagoda_caps',
                        'spiny_fenestrated_pods',
                      ].includes(canopy);

                    const showFilamentSliders =
                      isComposed &&
                      (hanging !== 'none' || canopy === 'custom_fungi_cap' || canopy === 'passionflower_filament_corona');
                    const showThornSliders =
                      isComposed &&
                      (['curved_thorns_spines', 'rose_hooked_prickles', 'cactus_areole_spine_bursts'].includes(surface) ||
                        canopy === 'thorn_spur_clusters' ||
                        stem === 'thorny_horn_crown' ||
                        hanging === 'thorny_barbed_whips');

                    const showRootsControls =
                      !['moss_fungi_rock', 'aquatic_coral_algae', 'cactus', 'rosette', 'bamboo'].includes(params.engine);
                    const showSection4 = showFilamentSliders || showThornSliders || showRootsControls;

                    return (
                      <>
                        {/* 2. SLIDERS DE TRONCO, TALLOS Y RAMAS / ROCA */}
                        <details
                          ref={trunkSectionRef}
                          open
                          className={`bg-[#131d2b] border rounded-lg overflow-hidden group transition-all ${
                            highlightedPart === 'trunk'
                              ? 'border-emerald-400 ring-2 ring-emerald-400/70 shadow-lg'
                              : 'border-slate-800/90'
                          }`}
                        >
                          <summary className="px-3 py-2 bg-[#162130] cursor-pointer flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-emerald-400 select-none">
                            <span>
                              {isMossFungiEngine
                                ? '2. Roca 3D, Musgo y Colonia'
                                : isAquatic
                                ? '2. Arrecife, Corales y Frondas'
                                : '2. Tronco, Tallos y Ramas'}
                            </span>
                            <span className="text-[10px] text-slate-400 group-open:rotate-180 transition-transform">▾</span>
                          </summary>
                          <div className="p-2.5 space-y-2">
                            {!isMossFungiEngine && (
                              <>
                                <SliderControl
                                  label="Altura Total del Espécimen"
                                  value={params.height}
                                  min={1.5}
                                  max={22}
                                  step={0.2}
                                  unit="m"
                                  onChange={(v) => updateParam('height', v)}
                                />
                                <SliderControl
                                  label="Grosor de Tronco / Tallos"
                                  value={params.radius}
                                  min={0.08}
                                  max={1.8}
                                  step={0.02}
                                  unit="m"
                                  onChange={(v) => updateParam('radius', v)}
                                />
                              </>
                            )}
                            {isTreeLike && (
                              <>
                                <SliderControl
                                  label="Nº de Ramas por Nivel"
                                  value={params.branchCount}
                                  min={2}
                                  max={9}
                                  step={1}
                                  onChange={(v) => updateParam('branchCount', v)}
                                />
                                <SliderControl
                                  label="Ángulo de Ramificación"
                                  value={params.angle}
                                  min={15}
                                  max={82}
                                  step={1}
                                  unit="°"
                                  onChange={(v) => updateParam('angle', v)}
                                />
                              </>
                            )}
                            {isCactus && (
                              <>
                                <SliderControl
                                  label="Costillas del Cactus"
                                  value={params.cactusRibs}
                                  min={6}
                                  max={24}
                                  step={1}
                                  onChange={(v) => updateParam('cactusRibs', v)}
                                />
                                <SliderControl
                                  label="Brazos del Cactus"
                                  value={params.armCount}
                                  min={0}
                                  max={10}
                                  step={1}
                                  onChange={(v) => updateParam('armCount', v)}
                                />
                                <SliderControl
                                  label="Espinas por Aréola"
                                  value={params.spinesPerAreole}
                                  min={0}
                                  max={14}
                                  step={1}
                                  onChange={(v) => updateParam('spinesPerAreole', v)}
                                />
                              </>
                            )}
                            {isMossFungiEngine && (
                              <>
                                <SliderControl
                                  label="Escala de Roca Base"
                                  value={params.rockScale ?? 1.0}
                                  min={0.5}
                                  max={1.8}
                                  step={0.05}
                                  unit="×"
                                  onChange={(v) => updateParam('rockScale', v)}
                                />
                                <SliderControl
                                  label="Rugosidad & Estratos de Roca"
                                  value={params.rockRoughness ?? 0.65}
                                  min={0.15}
                                  max={1.3}
                                  step={0.05}
                                  onChange={(v) => updateParam('rockRoughness', v)}
                                />
                                <SliderControl
                                  label="Cobertura de Musgo"
                                  value={params.mossCoverage ?? 0.75}
                                  min={0.1}
                                  max={1}
                                  step={0.05}
                                  onChange={(v) => updateParam('mossCoverage', v)}
                                />
                                <SliderControl
                                  label="Cantidad de Hongos / Esporofitos"
                                  value={params.branchCount}
                                  min={1}
                                  max={12}
                                  step={1}
                                  onChange={(v) => updateParam('branchCount', v)}
                                />
                              </>
                            )}
                            {isAquatic && (
                              <>
                                <SliderControl
                                  label="Ramas / Tubos / Frondas"
                                  value={params.branchCount}
                                  min={2}
                                  max={10}
                                  step={1}
                                  onChange={(v) => updateParam('branchCount', v)}
                                />
                                <SliderControl
                                  label="Tamaño de Pólipos / Frondas"
                                  value={params.leafScale}
                                  min={0.5}
                                  max={2.2}
                                  step={0.05}
                                  unit="×"
                                  onChange={(v) => updateParam('leafScale', v)}
                                />
                                <SliderControl
                                  label="Escala de Roca Arrecifal"
                                  value={params.rockScale ?? 1.0}
                                  min={0.5}
                                  max={1.8}
                                  step={0.05}
                                  unit="×"
                                  onChange={(v) => updateParam('rockScale', v)}
                                />
                                <SliderControl
                                  label="Ondulación Corriente Marina"
                                  value={params.gnarl}
                                  min={0}
                                  max={0.8}
                                  step={0.05}
                                  onChange={(v) => updateParam('gnarl', v)}
                                />
                              </>
                            )}
                            {showMultiStemSlider && (
                              <SliderControl
                                label="Nº de Tallos / Ramas Principales"
                                value={params.customElement?.stemCount ?? params.customElement?.spiralArms ?? 6}
                                min={1}
                                max={12}
                                step={1}
                                onChange={(v) => updateCustomPart({ stemCount: v, spiralArms: v })}
                              />
                            )}
                            {showSCurveSlider && (
                              <SliderControl
                                label="Curvatura en S del Tronco / Tallo"
                                value={params.customElement?.trunkBentS ?? 0.35}
                                min={0}
                                max={1}
                                step={0.05}
                                onChange={(v) => updateCustomPart({ trunkBentS: v })}
                              />
                            )}
                            {showBranchSpreadSlider && (
                              <SliderControl
                                label="Apertura / Extensión de Ramas"
                                value={params.customElement?.branchSpread ?? 0.65}
                                min={0.15}
                                max={1.2}
                                step={0.05}
                                onChange={(v) => {
                                  updateParam('angle', Math.round(18 + v * 52));
                                  updateCustomPart({ branchSpread: v });
                                }}
                              />
                            )}
                            {showDroopSlider && (
                              <SliderControl
                                label="Caída Péndula de Ramas"
                                value={params.customElement?.branchDroop ?? Math.max(0, -params.gravity)}
                                min={0}
                                max={1}
                                step={0.05}
                                onChange={(v) => {
                                  updateParam('gravity', -v * 0.55);
                                  updateCustomPart({ branchDroop: v });
                                }}
                              />
                            )}
                            {showSpiralSlider && (
                              <SliderControl
                                label="Vueltas de Espiral / Voluta"
                                value={params.customElement?.spiralTurns ?? 1.35}
                                min={0.4}
                                max={2.6}
                                step={0.05}
                                onChange={(v) => updateCustomPart({ spiralTurns: v })}
                              />
                            )}
                            {showGnarlSlider && !isPalm && (
                              <SliderControl
                                label="Torsión / Nudosidad de Corteza"
                                value={params.gnarl}
                                min={0}
                                max={1}
                                step={0.05}
                                onChange={(v) => updateParam('gnarl', v)}
                              />
                            )}
                            {!isPalm && (
                              <div className="mt-1.5 pt-2 border-t border-slate-800/80 space-y-1.5">
                                <div className="text-[10px] font-semibold uppercase tracking-wider text-emerald-400/90">
                                  Ramas Naturales y Caos Orgánico (Global)
                                </div>
                                <SliderControl
                                  label="Caos y Codos en Ramas (Kinks)"
                                  value={params.branchChaos ?? 0}
                                  min={0}
                                  max={1}
                                  step={0.05}
                                  onChange={(v) => updateParam('branchChaos', v)}
                                />
                                <SliderControl
                                  label="Asimetría de Bifurcaciones"
                                  value={params.branchAsymmetry ?? 0}
                                  min={0}
                                  max={1}
                                  step={0.05}
                                  onChange={(v) => updateParam('branchAsymmetry', v)}
                                />
                                <SliderControl
                                  label="Ramas Terciarias Retorcidas"
                                  value={params.tertiaryTwigs ?? 0}
                                  min={0}
                                  max={1}
                                  step={0.05}
                                  onChange={(v) => updateParam('tertiaryTwigs', v)}
                                />
                                <SliderControl
                                  label="Acanalado Profundo del Tronco"
                                  value={params.trunkFlutingDepth ?? 0}
                                  min={0}
                                  max={1}
                                  step={0.05}
                                  onChange={(v) => updateParam('trunkFlutingDepth', v)}
                                />
                              </div>
                            )}
                            {isPalm && (
                              <>
                                <SliderControl
                                  label="Curvatura del Estípite (Arco Costero)"
                                  value={params.noise}
                                  min={0}
                                  max={1.2}
                                  step={0.05}
                                  onChange={(v) => updateParam('noise', v)}
                                />
                                <SliderControl
                                  label="Contracurva en S del Tronco"
                                  value={params.gnarl}
                                  min={0}
                                  max={1}
                                  step={0.05}
                                  onChange={(v) => updateParam('gnarl', v)}
                                />
                                <SliderControl
                                  label="Dirección de Inclinación"
                                  value={params.angle}
                                  min={0}
                                  max={360}
                                  step={5}
                                  unit="°"
                                  onChange={(v) => updateParam('angle', v)}
                                />
                              </>
                            )}
                          </div>
                        </details>

                        {/* 2B, 2C, 2D, 2E & 2F. SPEEDTREE STUDIO: CURVAS, FUERZAS, TOPOLOGÍA, LEAF CARDS PBR Y NODOS */}
                        {!isMossFungiEngine && !isAquatic && !isCactus && (
                          <SpeedTreeCurvesAndForcesPanel
                            params={params}
                            onUpdateCurves={(next) => updateParam('speedTreeCurves', next)}
                            onUpdateForces={(next) => updateParam('spatialForces', next)}
                            onUpdateOrganTopology={(next) => updateParam('organTopology', next)}
                            onUpdateLeafCardBake={(next) => updateParam('leafCardBake', next)}
                            onUpdateSelectiveSeeds={(next) => updateParam('selectiveSeeds', next)}
                            onUpdateBranchOverrides={(next) => updateParam('branchOverrides', next)}
                            onUpdateGroveSim={(next) => updateParam('groveSim', next)}
                            proceduralBranchNodes={proceduralBranchNodes}
                            selectedBranchId={selectedProceduralBranchId}
                            branchPickMode={proceduralBranchPickMode}
                            onToggleBranchPickMode={() => setProceduralBranchPickMode((v) => !v)}
                            onSelectBranchId={(id) => {
                              setSelectedProceduralBranchId(id);
                              if (id) setProceduralBranchPickMode(false);
                            }}
                          />
                        )}

                        {/* 2H. ENVEJECIMIENTO DEL ÁRBOL (TREE AGING / VETERANIZATION) */}
                        {!isMossFungiEngine && !isAquatic && !isCactus && (
                          <div className="p-3 rounded-lg bg-[#131d2b] border border-amber-500/30 space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="text-base leading-none">🪵</span>
                                <div className="min-w-0">
                                  <h4 className="text-[11px] font-semibold uppercase tracking-wider text-amber-300 truncate">
                                    Envejecimiento del Árbol
                                  </h4>
                                  <p className="text-[10px] text-slate-400 truncate">
                                    Ramas rotas, nudos, liquen y corteza veterana
                                  </p>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  updateParam('aging', {
                                    ...params.aging,
                                    enabled: !params.aging?.enabled,
                                    level: params.aging?.level ?? 0.55,
                                  })
                                }
                                className={`px-2.5 py-1 rounded text-[11px] font-semibold transition shrink-0 ${
                                  params.aging?.enabled
                                    ? 'bg-amber-600 text-white shadow-sm shadow-amber-500/30'
                                    : 'bg-slate-800 text-slate-400 hover:text-slate-200 border border-slate-700'
                                }`}
                              >
                                {params.aging?.enabled ? 'Activo' : 'Activar'}
                              </button>
                            </div>

                            {params.aging?.enabled && (
                              <div className="space-y-2 pt-2 border-t border-slate-800/80">
                                <div className="flex justify-between text-[11px]">
                                  <span className="text-slate-300">Edad / Deterioro</span>
                                  <span className="font-mono text-amber-400">
                                    {Math.round((params.aging.level ?? 0.55) * 100)}% ·{' '}
                                    {(params.aging.level ?? 0.55) < 0.3
                                      ? 'Joven'
                                      : (params.aging.level ?? 0.55) < 0.65
                                      ? 'Maduro'
                                      : (params.aging.level ?? 0.55) < 0.88
                                      ? 'Anciano'
                                      : 'Milenario'}
                                  </span>
                                </div>
                                <input
                                  type="range"
                                  min={0}
                                  max={1}
                                  step={0.02}
                                  value={params.aging.level ?? 0.55}
                                  onChange={(e) =>
                                    updateParam('aging', {
                                      ...params.aging,
                                      enabled: true,
                                      level: parseFloat(e.target.value),
                                    })
                                  }
                                  className="studio-slider w-full accent-amber-500"
                                />
                                <div className="flex justify-between text-[9px] text-slate-500 px-0.5">
                                  <span>Joven</span>
                                  <span>Maduro</span>
                                  <span>Anciano</span>
                                  <span>Milenario</span>
                                </div>
                                <details className="pt-1">
                                  <summary className="text-[10px] text-slate-400 hover:text-amber-300 cursor-pointer select-none">
                                    Ajuste fino (ramas rotas, nudos, corteza, cima)
                                  </summary>
                                  <div className="pt-2 space-y-1.5">
                                    <SliderControl
                                      label="Ramas Rotas / Tocones"
                                      value={params.aging.brokenBranchesRatio ?? 1.0}
                                      min={0}
                                      max={1.8}
                                      step={0.05}
                                      onChange={(v) =>
                                        updateParam('aging', {
                                          ...params.aging,
                                          enabled: true,
                                          level: params.aging?.level ?? 0.55,
                                          brokenBranchesRatio: v,
                                        })
                                      }
                                    />
                                    <SliderControl
                                      label="Nudos & Huecos"
                                      value={params.aging.knotsDensity ?? 1.0}
                                      min={0}
                                      max={1.8}
                                      step={0.05}
                                      onChange={(v) =>
                                        updateParam('aging', {
                                          ...params.aging,
                                          enabled: true,
                                          level: params.aging?.level ?? 0.55,
                                          knotsDensity: v,
                                        })
                                      }
                                    />
                                    <SliderControl
                                      label="Deterioro Corteza & Liquen"
                                      value={params.aging.barkDeterioration ?? 1.0}
                                      min={0}
                                      max={1.4}
                                      step={0.05}
                                      onChange={(v) =>
                                        updateParam('aging', {
                                          ...params.aging,
                                          enabled: true,
                                          level: params.aging?.level ?? 0.55,
                                          barkDeterioration: v,
                                        })
                                      }
                                    />
                                    <SliderControl
                                      label="Puntas Secas (Stag-heading)"
                                      value={params.aging.deadwoodTips ?? 1.0}
                                      min={0}
                                      max={1.6}
                                      step={0.05}
                                      onChange={(v) =>
                                        updateParam('aging', {
                                          ...params.aging,
                                          enabled: true,
                                          level: params.aging?.level ?? 0.55,
                                          deadwoodTips: v,
                                        })
                                      }
                                    />
                                  </div>
                                </details>
                              </div>
                            )}
                          </div>
                        )}

                        {/* 3. SLIDERS CONTEXTUALES DE COPA, FLORES U HOJAS */}
                        {!isCactus && !isAquatic && (
                          <details
                            ref={canopySectionRef}
                            open
                            className={`bg-[#131d2b] border rounded-lg overflow-hidden group transition-all ${
                              highlightedPart === 'canopy'
                                ? 'border-emerald-400 ring-2 ring-emerald-400/70 shadow-lg'
                                : 'border-slate-800/90'
                            }`}
                          >
                            <summary className="px-3 py-2 bg-[#162130] cursor-pointer flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-emerald-400 select-none">
                              <span>3. Copa, Flores y Hojas</span>
                              <span className="text-[10px] text-slate-400 group-open:rotate-180 transition-transform">▾</span>
                            </summary>
                            <div className="p-2.5 space-y-2">
                              <div className="bg-[#0d1824] border border-emerald-500/35 rounded-md p-2 flex items-center justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="text-[10px] font-semibold text-emerald-300 truncate">
                                    {params.customLeaf
                                      ? `🍃 Hoja activa: ${params.customLeaf.name}`
                                      : '🍃 Hoja Personalizada & Shaders 3D'}
                                  </div>
                                  <div className="text-[9px] text-slate-400 truncate">
                                    {params.customLeaf
                                      ? `Grosor ${(params.customLeaf.thickness * 100).toFixed(0)}% · ${params.customLeaf.symmetric ? 'Simétrica' : 'Asimétrica'} · Aplicada a esta especie`
                                      : 'Diseña silueta, simetría, ángulo, carnosidad y shader'}
                                  </div>
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => selectPhase('leaves')}
                                    className="px-2 py-1 rounded bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/50 text-emerald-200 text-[10px] font-semibold cursor-pointer whitespace-nowrap"
                                  >
                                    {params.customLeaf ? '✏️ Editar' : '🍃 Diseñar Hoja'}
                                  </button>
                                  {params.customLeaf && (
                                    <button
                                      type="button"
                                      onClick={handleClearCustomLeaf}
                                      className="px-1.5 py-1 rounded bg-slate-800 hover:bg-rose-900/60 border border-slate-700 text-slate-300 text-[10px] cursor-pointer"
                                      title="Quitar hoja personalizada"
                                    >
                                      ✕
                                    </button>
                                  )}
                                </div>
                              </div>
                              {showFlowerOpennessSlider && (
                                <div className="bg-[#0d1824] border border-pink-500/30 rounded-md p-2 space-y-1.5">
                                  <SliderControl
                                    label="Apertura de Flor / Capullo"
                                    value={Math.round(
                                      (isComposed
                                        ? params.customElement?.petalOpenness ??
                                          (canopy === 'lotus_magnolia_corolla_crown' ||
                                          canopy === 'radiating_floret_head' ||
                                          canopy === 'passionflower_filament_corona'
                                            ? 0.82
                                            : 0.55)
                                        : params.petalOpenness ?? 0.68) * 100
                                    )}
                                    min={0}
                                    max={100}
                                    step={2}
                                    unit="%"
                                    onChange={(pct) => {
                                      const v = Number((pct / 100).toFixed(2));
                                      if (isComposed) {
                                        updateCustomPart({ petalOpenness: v });
                                      } else {
                                        updateParam('petalOpenness', v);
                                      }
                                    }}
                                  />
                                  <div className="grid grid-cols-3 gap-1">
                                    {[
                                      { label: 'Capullo (0%)', val: 0 },
                                      { label: 'Copa (50%)', val: 0.5 },
                                      { label: 'Abierta (100%)', val: 1 },
                                    ].map((preset) => {
                                      const cur = isComposed
                                        ? params.customElement?.petalOpenness ?? 0.55
                                        : params.petalOpenness ?? 0.68;
                                      const active = Math.abs(cur - preset.val) < 0.06;
                                      return (
                                        <button
                                          key={preset.label}
                                          type="button"
                                          onClick={() =>
                                            isComposed
                                              ? updateCustomPart({ petalOpenness: preset.val })
                                              : updateParam('petalOpenness', preset.val)
                                          }
                                          className={`px-1.5 py-1 rounded text-[10px] font-medium transition border ${
                                            active
                                              ? 'bg-pink-500/20 border-pink-400/70 text-pink-200'
                                              : 'bg-[#131f2e] border-slate-700/70 text-slate-300 hover:border-pink-400/40'
                                          }`}
                                        >
                                          {preset.label}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}
                              <SliderControl
                                label="Tamaño de Copa / Flor / Hoja"
                                value={params.leafScale}
                                min={0.35}
                                max={2.6}
                                step={0.05}
                                unit="×"
                                onChange={(v) => updateParam('leafScale', v)}
                              />
                              <SliderControl
                                label="Densidad de Copa / Follaje"
                                value={params.leafDensity}
                                min={1}
                                max={8}
                                step={1}
                                onChange={(v) => updateParam('leafDensity', v)}
                              />
                              {isConifer && (
                                <>
                                  <SliderControl
                                    label="Longitud de Acículas"
                                    value={params.needleLength}
                                    min={0.4}
                                    max={2.0}
                                    step={0.05}
                                    unit="×"
                                    onChange={(v) => updateParam('needleLength', v)}
                                  />
                                  <SliderControl
                                    label="Densidad de Piñas"
                                    value={params.pineConeDensity}
                                    min={0}
                                    max={1}
                                    step={0.05}
                                    onChange={(v) => updateParam('pineConeDensity', v)}
                                  />
                                </>
                              )}
                              {showUmbelOrSciFiSliders && (
                                <>
                                  <SliderControl
                                    label="Radios de Umbela Esférica"
                                    value={params.customElement?.umbelRayCount ?? 64}
                                    min={16}
                                    max={110}
                                    step={2}
                                    onChange={(v) => updateCustomPart({ umbelRayCount: v })}
                                  />
                                  <SliderControl
                                    label="Esfericidad 3D de Umbela"
                                    value={params.customElement?.umbelSphereRatio ?? 0.94}
                                    min={0.25}
                                    max={1.0}
                                    step={0.02}
                                    onChange={(v) => updateCustomPart({ umbelSphereRatio: v })}
                                  />
                                  <SliderControl
                                    label="Tamaño de Burbujas / Orbes"
                                    value={params.customElement?.tipBubbleScale ?? 1.15}
                                    min={0.4}
                                    max={2.2}
                                    step={0.05}
                                    unit="×"
                                    onChange={(v) => updateCustomPart({ tipBubbleScale: v })}
                                  />
                                  <SliderControl
                                    label="Iridiscencia Multicolor"
                                    value={params.customElement?.iridescentShift ?? 0.85}
                                    min={0}
                                    max={1}
                                    step={0.05}
                                    onChange={(v) => updateCustomPart({ iridescentShift: v })}
                                  />
                                </>
                              )}
                              {showBasalSliders && (
                                <>
                                  <SliderControl
                                    label="Nº Hojas Basales"
                                    value={params.customElement?.basalLeafCount ?? 14}
                                    min={0}
                                    max={28}
                                    step={1}
                                    onChange={(v) => updateCustomPart({ basalLeafCount: v })}
                                  />
                                  <SliderControl
                                    label="Longitud Hojas Basales"
                                    value={params.customElement?.basalLeafLength ?? 1.15}
                                    min={0.4}
                                    max={2.2}
                                    step={0.05}
                                    unit="×"
                                    onChange={(v) => updateCustomPart({ basalLeafLength: v })}
                                  />
                                </>
                              )}
                              {showFungiSliders && (
                                <>
                                  <SliderControl
                                    label="Abombamiento de Domo / Sombrero"
                                    value={params.customElement?.capDomeHeight ?? 0.62}
                                    min={0.15}
                                    max={1.25}
                                    step={0.05}
                                    onChange={(v) => updateCustomPart({ capDomeHeight: v })}
                                  />
                                  <SliderControl
                                    label="Motas / Verrugas 3D en Sombrero"
                                    value={params.customElement?.capSpotDensity ?? 0.65}
                                    min={0}
                                    max={1}
                                    step={0.05}
                                    onChange={(v) => updateCustomPart({ capSpotDensity: v })}
                                  />
                                  <SliderControl
                                    label="Nº de Laminillas Inferiores"
                                    value={params.customElement?.gillCount ?? 22}
                                    min={8}
                                    max={36}
                                    step={2}
                                    onChange={(v) => updateCustomPart({ gillCount: v })}
                                  />
                                </>
                              )}
                              {showFlowerSliders && (
                                <>
                                  <SliderControl
                                    label="Nº de Pétalos / Lóbulos"
                                    value={params.customElement?.lobeCount ?? 6}
                                    min={3}
                                    max={12}
                                    step={1}
                                    onChange={(v) => updateCustomPart({ lobeCount: v })}
                                  />
                                  <SliderControl
                                    label="Concavidad de Copa / Flor"
                                    value={params.customElement?.cupDepth ?? 0.45}
                                    min={0.05}
                                    max={0.95}
                                    step={0.05}
                                    onChange={(v) => updateCustomPart({ cupDepth: v })}
                                  />
                                </>
                              )}
                              {showPadLayerSlider && (
                                <SliderControl
                                  label="Capas / Niveles de Copa"
                                  value={params.customElement?.padLayers ?? 6}
                                  min={2}
                                  max={12}
                                  step={1}
                                  onChange={(v) => updateCustomPart({ padLayers: v })}
                                />
                              )}
                              {showLeafShapeSliders && (
                                <>
                                  {isComposed && (
                                    <SliderControl
                                      label="Aserrado de Borde de Hoja"
                                      value={params.customElement?.leafSerration ?? 0.35}
                                      min={0}
                                      max={1}
                                      step={0.05}
                                      onChange={(v) => updateCustomPart({ leafSerration: v })}
                                    />
                                  )}
                                  <SliderControl
                                    label="Ancho de Lámina Foliar"
                                    value={params.leafWidthRatio}
                                    min={0.2}
                                    max={1.2}
                                    step={0.05}
                                    onChange={(v) => updateParam('leafWidthRatio', v)}
                                  />
                                  <SliderControl
                                    label="Curvatura / Arco de Hoja"
                                    value={params.leafBend}
                                    min={0}
                                    max={0.9}
                                    step={0.05}
                                    onChange={(v) => updateParam('leafBend', v)}
                                  />
                                </>
                              )}
                            </div>
                          </details>
                        )}

                        {/* 4. SLIDERS CONTEXTUALES DE FILAMENTOS, ESPINAS Y RAÍCES */}
                        {showSection4 && (
                        <details
                          ref={rootsSectionRef}
                          open
                          className={`bg-[#131d2b] border rounded-lg overflow-hidden group transition-all ${
                            highlightedPart === 'roots'
                              ? 'border-emerald-400 ring-2 ring-emerald-400/70 shadow-lg'
                              : 'border-slate-800/90'
                          }`}
                        >
                          <summary className="px-3 py-2 bg-[#162130] cursor-pointer flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-emerald-400 select-none">
                            <span>
                              4.{' '}
                              {[
                                showFilamentSliders ? 'Filamentos' : '',
                                showThornSliders ? 'Espinas' : '',
                                showRootsControls ? 'Raíces' : '',
                              ]
                                .filter(Boolean)
                                .join(', ')}
                            </span>
                            <span className="text-[10px] text-slate-400 group-open:rotate-180 transition-transform">▾</span>
                          </summary>
                          <div className="p-2.5 space-y-2">
                            {showFilamentSliders && (
                              <>
                                <SliderControl
                                  label="Cantidad de Filamentos / Zarcillos"
                                  value={params.customElement?.filamentCount ?? 22}
                                  min={0}
                                  max={48}
                                  step={2}
                                  onChange={(v) => updateCustomPart({ filamentCount: v })}
                                />
                                <SliderControl
                                  label="Longitud de Filamentos Colgantes"
                                  value={params.customElement?.filamentLength ?? 1.15}
                                  min={0.2}
                                  max={2.5}
                                  step={0.05}
                                  unit="×"
                                  onChange={(v) => updateCustomPart({ filamentLength: v })}
                                />
                              </>
                            )}
                            {showThornSliders && (
                              <>
                                <SliderControl
                                  label="Densidad de Espinas / Aguijones"
                                  value={params.customElement?.thornDensity ?? 0.2}
                                  min={0}
                                  max={1}
                                  step={0.05}
                                  onChange={(v) => updateCustomPart({ thornDensity: v })}
                                />
                                <SliderControl
                                  label="Longitud de Espinas"
                                  value={params.customElement?.thornLength ?? 0.85}
                                  min={0.2}
                                  max={2.2}
                                  step={0.05}
                                  unit="×"
                                  onChange={(v) => updateCustomPart({ thornLength: v })}
                                />
                              </>
                            )}
                            {showRootsControls && (
                              <>
                                <div className="pt-1 border-t border-slate-800/80 flex items-center justify-between">
                                  <span className="text-[11px] text-slate-300">Raíces Superficiales Visibles</span>
                                  <input
                                    type="checkbox"
                                    checked={params.showRoots}
                                    onChange={(e) => updateParam('showRoots', e.target.checked)}
                                    className="accent-emerald-400 cursor-pointer"
                                  />
                                </div>
                                {params.showRoots && (
                                  <>
                                    <SliderControl
                                      label="Número de Raíces Principales"
                                      value={params.rootCount ?? 5}
                                      min={2}
                                      max={14}
                                      step={1}
                                      onChange={(v) => updateParam('rootCount', v)}
                                    />
                                    <SliderControl
                                      label="Extensión Radial de Raíces"
                                      value={params.rootLength ?? 1.2}
                                      min={0.6}
                                      max={4.5}
                                      step={0.1}
                                      unit="m"
                                      onChange={(v) => updateParam('rootLength', v)}
                                    />
                                    <SliderControl
                                      label="Grosor de Raíces"
                                      value={params.rootThickness ?? 1.0}
                                      min={0.25}
                                      max={1.5}
                                      step={0.05}
                                      unit="×"
                                      onChange={(v) => updateParam('rootThickness', v)}
                                    />
                                  </>
                                )}
                              </>
                            )}
                          </div>
                        </details>
                        )}
                      </>
                    );
                  })()}

                  {/* 5. ARQUITECTURA AVANZADA (MOTOR, CONICIDAD, GRAVEDAD, RAÍCES Y CORTEZA) */}
                  <details className="bg-[#131d2b] border border-slate-800/90 rounded-lg overflow-hidden group">
                    <summary className="px-3 py-2 bg-[#162130] cursor-pointer flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-emerald-400 select-none">
                      <span>5. Arquitectura Avanzada (Motor, Raíces y Corteza)</span>
                      <span className="text-[10px] text-slate-400 group-open:rotate-180 transition-transform">▾</span>
                    </summary>
                    <div className="p-2.5 space-y-3">
                      <div className="bg-[#0d1624] border border-emerald-500/35 rounded-lg p-2.5 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[10.5px] font-semibold uppercase tracking-wider text-emerald-400">
                            Sistema Radicular (Cuello Radicular)
                          </span>
                          <label className="flex items-center gap-1.5 text-xs text-slate-200 cursor-pointer">
                            <span>Mostrar</span>
                            <input
                              type="checkbox"
                              checked={params.showRoots}
                              onChange={(e) => updateParam('showRoots', e.target.checked)}
                              className="accent-emerald-500 w-4 h-4"
                            />
                          </label>
                        </div>

                        {params.showRoots && (
                          <>
                            <SliderControl
                              label="Cantidad de Raíces Principales"
                              value={params.rootCount ?? 5}
                              min={1}
                              max={16}
                              step={1}
                              onChange={(v) => updateParam('rootCount', v)}
                            />
                            <SliderControl
                              label="Extensión / Tamaño de Raíces"
                              value={params.rootLength ?? 1.2}
                              min={0.3}
                              max={3.5}
                              step={0.1}
                              unit="×"
                              onChange={(v) => updateParam('rootLength', v)}
                            />
                            <SliderControl
                              label="Grosor / Tablares de Raíz"
                              value={params.rootThickness ?? 1.0}
                              min={0.3}
                              max={2.2}
                              step={0.05}
                              unit="×"
                              onChange={(v) => updateParam('rootThickness', v)}
                            />
                            <SliderControl
                              label="Altura de Arranque (Superficial ↔ Zanco)"
                              value={params.rootArch ?? 0.35}
                              min={0.1}
                              max={2.0}
                              step={0.05}
                              unit="×"
                              onChange={(v) => updateParam('rootArch', v)}
                            />
                          </>
                        )}
                      </div>

                      <div className="bg-[#0d1624] border border-slate-800/80 rounded-lg p-2.5 space-y-2.5">
                        <div className="text-[10.5px] font-semibold uppercase tracking-wider text-emerald-400">
                          Motor de Crecimiento &amp; Fuste Principal
                        </div>

                        <select
                          value={params.engine}
                          onChange={(e) => updateParam('engine', e.target.value as GrowthEngine)}
                          className="w-full bg-[#0e151f] border border-slate-700 rounded px-2 py-1.5 text-xs text-slate-200"
                        >
                          {(Object.keys(ENGINE_META) as GrowthEngine[]).map((eng) => (
                            <option key={eng} value={eng}>
                              {ENGINE_META[eng].label}
                            </option>
                          ))}
                        </select>

                        <SliderControl
                          label="Altura Base"
                          value={params.height}
                          min={1.2}
                          max={14}
                          step={0.2}
                          unit="m"
                          onChange={(v) => updateParam('height', v)}
                        />
                        <SliderControl
                          label="Radio Basal del Tronco"
                          value={params.radius}
                          min={0.08}
                          max={1.2}
                          step={0.02}
                          unit="m"
                          onChange={(v) => updateParam('radius', v)}
                        />
                        <SliderControl
                          label="Conicidad (Taper)"
                          value={params.taper}
                          min={0.45}
                          max={0.95}
                          step={0.02}
                          onChange={(v) => updateParam('taper', v)}
                        />
                        <SliderControl
                          label="Ensanchamiento Cuello (Buttress Flare)"
                          value={params.flare}
                          min={0.0}
                          max={1.5}
                          step={0.05}
                          onChange={(v) => updateParam('flare', v)}
                        />
                      </div>

                      <div className="bg-[#0d1624] border border-slate-800/80 rounded-lg p-2.5 space-y-2.5">
                        <div className="text-[10.5px] font-semibold uppercase tracking-wider text-emerald-400">
                          Ramificación, Dominancia &amp; Corteza
                        </div>
                        <SliderControl
                          label="Órdenes de Ramificación"
                          value={params.levels}
                          min={1}
                          max={5}
                          step={1}
                          onChange={(v) => updateParam('levels', v)}
                        />
                        <SliderControl
                          label="Ramas por Nodo"
                          value={params.branchCount}
                          min={1}
                          max={8}
                          step={1}
                          onChange={(v) => updateParam('branchCount', v)}
                        />
                        <SliderControl
                          label="Ángulo de Inserción"
                          value={params.angle}
                          min={12}
                          max={85}
                          step={1}
                          unit="°"
                          onChange={(v) => updateParam('angle', v)}
                        />
                        <SliderControl
                          label="Dominancia Apical (Guía Central)"
                          value={params.apicalDominance}
                          min={0.1}
                          max={0.95}
                          step={0.05}
                          onChange={(v) => updateParam('apicalDominance', v)}
                        />
                        <SliderControl
                          label="Gravitropismo (Péndulo ↔ Erecto)"
                          value={params.gravity}
                          min={-0.65}
                          max={0.65}
                          step={0.02}
                          onChange={(v) => updateParam('gravity', v)}
                        />
                        <SliderControl
                          label="Torsión / Nudosidad (Gnarl)"
                          value={params.gnarl}
                          min={0}
                          max={0.85}
                          step={0.02}
                          onChange={(v) => updateParam('gnarl', v)}
                        />

                        <select
                          value={params.barkType}
                          onChange={(e) => updateParam('barkType', e.target.value as BarkType)}
                          className="w-full bg-[#0e151f] border border-slate-700 rounded px-2 py-1.5 text-xs text-slate-200"
                        >
                          {CURATED_BARK_TYPES.map((bt) => (
                            <option key={bt} value={bt}>
                              {BARK_TYPE_META[bt].label}
                            </option>
                          ))}
                        </select>
                        <SliderControl
                          label="Relieve Textura Corteza / Tronco"
                          value={params.barkNormalRelief ?? 1.0}
                          min={0}
                          max={3.5}
                          step={0.05}
                          unit="×"
                          onChange={(v) => updateParam('barkNormalRelief', v)}
                        />
                      </div>
                    </div>
                  </details>
                </div>
              )}

              {/* FASE TREPADORAS: LIANAS CON FÍSICA + HIEDRA ADHERENTE 3D */}
              {activePhase === 'vines' && (
                <div className="flex flex-col gap-3">
                  <details open className="bg-[#121c2c] border border-lime-500/40 rounded-lg overflow-hidden group">
                    <summary className="px-3 py-2 bg-[#162724] cursor-pointer flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-lime-300 select-none">
                      <span>1. Lianas y Trepadoras con Física</span>
                      <span className="text-[10px] text-slate-400 group-open:rotate-180 transition-transform">▾</span>
                    </summary>
                    <div className="p-2.5 space-y-2.5">
                      {/* C. Physics-Based Vine & Root Generator */}
                      <div className="bg-[#0d1624] border border-lime-500/35 rounded-lg p-2 space-y-2">
                        <label className="flex items-center justify-between text-[11px] font-semibold text-lime-300 cursor-pointer">
                          <span>🌿 Generador de Lianas y Trepadoras con Física</span>
                          <input
                            type="checkbox"
                            checked={Boolean(params.vineEnabled)}
                            onChange={(e) => updateParam('vineEnabled', e.target.checked)}
                            className="accent-lime-400 w-4 h-4"
                          />
                        </label>
                        {params.vineEnabled && (() => {
                          const curStyle = params.vineStyle || 'climbing_ivy';
                          const defaultLeafShape: IvyLeafShape =
                            curStyle === 'strangler_banyan_web'
                              ? 'monstera_fenestrated'
                              : curStyle === 'hanging_catenary_lianas'
                              ? 'heart_cordate'
                              : curStyle === 'flowering_wisteria_vines'
                              ? 'jasmine_compound'
                              : 'english_ivy_5lobe';
                          const activeLeafShape = params.vineLeafShape || defaultLeafShape;
                          const activeFlowerType: VineFlowerType =
                            params.vineFlowerType !== undefined
                              ? params.vineFlowerType
                              : curStyle === 'flowering_wisteria_vines'
                              ? 'wisteria_raceme'
                              : 'none';
                          const flowerMeta = VINE_FLOWER_TYPE_META[activeFlowerType];
                          return (
                            <div className="space-y-2.5 pt-1.5 border-t border-slate-800">
                              <div className="grid grid-cols-2 gap-1">
                                {(
                                  [
                                    ['climbing_ivy', '🍃 Hiedra Trepadora'],
                                    ['hanging_catenary_lianas', '🌴 Lianas Catenaria'],
                                    ['strangler_banyan_web', '🌳 Raíces Banyan'],
                                    ['flowering_wisteria_vines', '🌸 Lianas Floridas'],
                                  ] as [ProceduralVineStyle, string][]
                                ).map(([vStyle, vLabel]) => (
                                  <button
                                    key={vStyle}
                                    type="button"
                                    onClick={() =>
                                      setParams((prev) => ({
                                        ...prev,
                                        vineStyle: vStyle,
                                        ...(vStyle === 'flowering_wisteria_vines' &&
                                        (prev.vineFlowerType ?? 'none') === 'none'
                                          ? { vineFlowerType: 'wisteria_raceme' as VineFlowerType }
                                          : {}),
                                        ...(vStyle === 'strangler_banyan_web' && !prev.vineBarkType
                                          ? { vineBarkType: 'strangler_vine_lattice' as BarkType }
                                          : {}),
                                      }))
                                    }
                                    className={`px-2 py-1 rounded text-[10px] font-medium border cursor-pointer text-left truncate ${
                                      curStyle === vStyle
                                        ? 'bg-lime-500/25 border-lime-400 text-lime-100 font-semibold'
                                        : 'bg-[#121c2b] border-slate-700 text-slate-300 hover:border-lime-400/50'
                                    }`}
                                  >
                                    {vLabel}
                                  </button>
                                ))}
                              </div>

                              {/* 1) Raíces, Tallos & Deformidad Orgánica */}
                              <div className="bg-[#111b2a] border border-slate-700/80 rounded p-2 space-y-1.5">
                                <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-300">
                                  1. Raíces, Tallos & Deformidad Orgánica
                                </div>
                                <SliderControl
                                  label="Cantidad de Lianas / Raíces"
                                  value={params.vineCount ?? 6}
                                  min={2}
                                  max={16}
                                  step={1}
                                  onChange={(v) => updateParam('vineCount', v)}
                                />
                                <SliderControl
                                  label="Caída por Gravedad (Catenaria)"
                                  value={params.vineGravityDroop ?? 0.65}
                                  min={0.0}
                                  max={1.5}
                                  step={0.05}
                                  unit="×"
                                  onChange={(v) => updateParam('vineGravityDroop', v)}
                                />
                                <SliderControl
                                  label="Adhesión Helicoidal al Tronco"
                                  value={Math.round((params.vineTrunkAdhesion ?? 0.78) * 100)}
                                  min={15}
                                  max={100}
                                  step={5}
                                  unit="%"
                                  onChange={(v) =>
                                    updateParam('vineTrunkAdhesion', Number((v / 100).toFixed(2)))
                                  }
                                />
                                <SliderControl
                                  label="Deformidad / Nudosidad de Raíces y Tallos"
                                  value={params.vineRootDeformation ?? 0.8}
                                  min={0.0}
                                  max={1.5}
                                  step={0.05}
                                  unit="×"
                                  onChange={(v) => updateParam('vineRootDeformation', v)}
                                />
                                <div className="space-y-1">
                                  <label className="text-[10px] text-slate-300 block">
                                    Corteza / Textura de Raíces y Lianas
                                  </label>
                                  <select
                                    value={
                                      params.vineBarkType ||
                                      (curStyle === 'strangler_banyan_web'
                                        ? 'strangler_vine_lattice'
                                        : 'mossy_deadwood')
                                    }
                                    onChange={(e) =>
                                      updateParam('vineBarkType', e.target.value as BarkType)
                                    }
                                    className="w-full bg-[#131d2d] border border-slate-700 rounded px-2 py-1 text-[10px] text-slate-200 focus:border-lime-400 outline-none"
                                  >
                                    {CURATED_BARK_TYPES.map((bKey) => (
                                      <option key={bKey} value={bKey}>
                                        {BARK_TYPE_META[bKey].label}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                <div className="grid grid-cols-2 gap-2 pt-0.5">
                                  <label className="flex items-center justify-between text-[10px] text-slate-300">
                                    <span>Tallo / Raíz:</span>
                                    <input
                                      type="color"
                                      value={
                                        params.vineStemColor ||
                                        (curStyle === 'strangler_banyan_web'
                                          ? '#5c4028'
                                          : '#4a3a26')
                                      }
                                      onChange={(e) =>
                                        updateParam('vineStemColor', e.target.value)
                                      }
                                      className="w-10 h-5 rounded cursor-pointer bg-transparent border border-slate-700"
                                    />
                                  </label>
                                  <label className="flex items-center justify-between text-[10px] text-slate-300">
                                    <span>Musgo / Grieta:</span>
                                    <input
                                      type="color"
                                      value={
                                        params.vineStemSecondaryColor ||
                                        (curStyle === 'strangler_banyan_web'
                                          ? '#3d5a2b'
                                          : '#354f24')
                                      }
                                      onChange={(e) =>
                                        updateParam('vineStemSecondaryColor', e.target.value)
                                      }
                                      className="w-10 h-5 rounded cursor-pointer bg-transparent border border-slate-700"
                                    />
                                  </label>
                                </div>
                              </div>

                              {/* 2) Hojas de Enredadera (11 Especies) */}
                              <div className="bg-[#111b2a] border border-slate-700/80 rounded p-2 space-y-1.5">
                                <div className="text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
                                  2. Hojas de Enredadera (11 Especies)
                                </div>
                                <select
                                  value={activeLeafShape}
                                  onChange={(e) =>
                                    updateParam('vineLeafShape', e.target.value as IvyLeafShape)
                                  }
                                  className="w-full bg-[#131d2d] border border-slate-700 rounded px-2 py-1 text-[10px] text-slate-200 focus:border-emerald-400 outline-none"
                                >
                                  {(
                                    Object.entries(VINE_LEAF_SHAPE_META) as [
                                      IvyLeafShape,
                                      { label: string },
                                    ][]
                                  ).map(([lKey, lMeta]) => (
                                    <option key={lKey} value={lKey}>
                                      {lMeta.label}
                                    </option>
                                  ))}
                                </select>
                                {activeLeafShape !== 'none' && (
                                  <>
                                    <SliderControl
                                      label="Densidad de Hojas en Liana"
                                      value={params.vineFoliageDensity ?? 0.85}
                                      min={0.0}
                                      max={1.5}
                                      step={0.05}
                                      unit="×"
                                      onChange={(v) => updateParam('vineFoliageDensity', v)}
                                    />
                                    <SliderControl
                                      label="Tamaño de Hojas"
                                      value={params.vineLeafScale ?? 1.0}
                                      min={0.4}
                                      max={2.0}
                                      step={0.05}
                                      unit="×"
                                      onChange={(v) => updateParam('vineLeafScale', v)}
                                    />
                                    <div className="grid grid-cols-2 gap-2 pt-0.5">
                                      <label className="flex items-center justify-between text-[10px] text-slate-300">
                                        <span>Hoja Base:</span>
                                        <input
                                          type="color"
                                          value={params.vineColor || '#2d6a3e'}
                                          onChange={(e) =>
                                            updateParam('vineColor', e.target.value)
                                          }
                                          className="w-10 h-5 rounded cursor-pointer bg-transparent border border-slate-700"
                                        />
                                      </label>
                                      <label className="flex items-center justify-between text-[10px] text-slate-300">
                                        <span>Hoja Punta:</span>
                                        <input
                                          type="color"
                                          value={params.vineLeafTipColor || '#66bb6a'}
                                          onChange={(e) =>
                                            updateParam('vineLeafTipColor', e.target.value)
                                          }
                                          className="w-10 h-5 rounded cursor-pointer bg-transparent border border-slate-700"
                                        />
                                      </label>
                                    </div>
                                  </>
                                )}
                              </div>

                              {/* 3) Flores 3D Acompañantes (con las Hojas) */}
                              <div className="bg-[#111b2a] border border-slate-700/80 rounded p-2 space-y-1.5">
                                <div className="text-[10px] font-semibold uppercase tracking-wider text-pink-300">
                                  3. Flores 3D Acompañantes (con las Hojas)
                                </div>
                                <select
                                  value={activeFlowerType}
                                  onChange={(e) => {
                                    const ft = e.target.value as VineFlowerType;
                                    const meta = VINE_FLOWER_TYPE_META[ft];
                                    setParams((prev) => ({
                                      ...prev,
                                      vineFlowerType: ft,
                                      vineFlowerColor: meta.defaultPetal,
                                      vineFlowerCenterColor: meta.defaultCenter,
                                    }));
                                  }}
                                  className="w-full bg-[#131d2d] border border-slate-700 rounded px-2 py-1 text-[10px] text-slate-200 focus:border-pink-400 outline-none"
                                >
                                  {(
                                    Object.entries(VINE_FLOWER_TYPE_META) as [
                                      VineFlowerType,
                                      { label: string; defaultPetal: string; defaultCenter: string },
                                    ][]
                                  ).map(([fKey, fMeta]) => (
                                    <option key={fKey} value={fKey}>
                                      {fMeta.label}
                                    </option>
                                  ))}
                                </select>
                                {activeFlowerType !== 'none' && (
                                  <>
                                    <SliderControl
                                      label="Densidad de Flores"
                                      value={params.vineFlowerDensity ?? 0.65}
                                      min={0.1}
                                      max={1.5}
                                      step={0.05}
                                      unit="×"
                                      onChange={(v) => updateParam('vineFlowerDensity', v)}
                                    />
                                    <SliderControl
                                      label="Tamaño de Flores"
                                      value={params.vineFlowerScale ?? 1.0}
                                      min={0.4}
                                      max={2.0}
                                      step={0.05}
                                      unit="×"
                                      onChange={(v) => updateParam('vineFlowerScale', v)}
                                    />
                                    <div className="grid grid-cols-2 gap-2 pt-0.5">
                                      <label className="flex items-center justify-between text-[10px] text-slate-300">
                                        <span>Pétalos:</span>
                                        <input
                                          type="color"
                                          value={params.vineFlowerColor || flowerMeta.defaultPetal}
                                          onChange={(e) =>
                                            updateParam('vineFlowerColor', e.target.value)
                                          }
                                          className="w-10 h-5 rounded cursor-pointer bg-transparent border border-slate-700"
                                        />
                                      </label>
                                      <label className="flex items-center justify-between text-[10px] text-slate-300">
                                        <span>Centro / Garg.:</span>
                                        <input
                                          type="color"
                                          value={
                                            params.vineFlowerCenterColor ||
                                            flowerMeta.defaultCenter
                                          }
                                          onChange={(e) =>
                                            updateParam('vineFlowerCenterColor', e.target.value)
                                          }
                                          className="w-10 h-5 rounded cursor-pointer bg-transparent border border-slate-700"
                                        />
                                      </label>
                                    </div>
                                  </>
                                )}
                              </div>
                            </div>
                          );
                        })()}
                      </div>
                    </div>
                  </details>

                  {/* 2. ENREDADERA ADHERENTE 3D (HIEDRA SOBRE MALLA) */}
                  {(() => {
                    const ivy = { ...DEFAULT_IVY_CONFIG, ...(params.ivyConfig || {}) };
                    const seedPts = ivy.seedPoints || [];
                    return (
                      <details
                        open
                        className="bg-[#121c2c] border border-lime-500/40 rounded-lg overflow-hidden group"
                      >
                        <summary className="px-3 py-2 bg-[#162724] cursor-pointer flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-lime-300 select-none">
                          <span>2. Enredadera Adherente 3D (Hiedra sobre Malla)</span>
                          <span className="text-[10px] text-slate-400 group-open:rotate-180 transition-transform">▾</span>
                        </summary>
                        <div className="p-2.5 space-y-2.5">
                          {/* Enable Toggle */}
                          <label className="flex items-center justify-between bg-[#0d1624] border border-lime-500/35 rounded-lg px-2.5 py-2 text-[11px] font-semibold text-lime-200 cursor-pointer">
                            <span>🪴 Activar Hiedra Adherente 3D sobre especie actual</span>
                            <input
                              type="checkbox"
                              checked={ivy.enabled}
                              onChange={(e) => {
                                const on = e.target.checked;
                                updateIvyConfig({ enabled: on });
                                if (!on && freehandTool === 'ivy_seed') {
                                  setFreehandTool('none');
                                }
                              }}
                              className="accent-lime-400 w-4 h-4 cursor-pointer"
                            />
                          </label>

                          {/* 6 Style Presets */}
                          <div className="space-y-1">
                            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                              Estilos Preconfigurados de Hiedra
                            </div>
                            <div className="grid grid-cols-2 gap-1">
                              {IVY_STYLE_PRESETS.map((preset) => (
                                <button
                                  key={preset.id}
                                  type="button"
                                  onClick={() => {
                                    updateIvyConfig(preset.config);
                                    showTempNotice(`Estilo Hiedra: ${preset.label}`);
                                  }}
                                  className={`px-2 py-1.5 rounded text-[10px] border text-left cursor-pointer transition-colors flex items-center justify-between gap-1 ${
                                    ivy.enabled && ivy.presetId === preset.id
                                      ? 'bg-lime-500/25 border-lime-400 text-lime-100 font-semibold'
                                      : 'bg-[#0e1726] border-slate-700 text-slate-300 hover:border-lime-500/50'
                                  }`}
                                >
                                  <span className="truncate">{preset.label}</span>
                                  <span className="text-[8px] px-1 py-0.5 rounded bg-slate-800 text-lime-300 shrink-0">
                                    {preset.badge}
                                  </span>
                                </button>
                              ))}
                            </div>
                          </div>

                          {ivy.enabled && (
                            <>
                              {/* Seed Placement */}
                              <div className="bg-[#0d1624] border border-slate-700/80 rounded-lg p-2 space-y-2">
                                <div className="flex items-center justify-between text-[10px]">
                                  <span className="font-semibold uppercase tracking-wider text-emerald-300">
                                    Semillas de Brote ({seedPts.length > 0 ? `${seedPts.length} clic 3D` : `${ivy.seedCount} auto`})
                                  </span>
                                  {seedPts.length > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        updateIvyConfig({ seedPoints: [] });
                                        showTempNotice('Semillas manuales borradas (modo automático)');
                                      }}
                                      className="px-1.5 py-0.5 rounded bg-rose-950/70 hover:bg-rose-900 border border-rose-500/40 text-rose-200 text-[9px] cursor-pointer"
                                    >
                                      Limpiar semillas
                                    </button>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setFreehandTool((prev) =>
                                      prev === 'ivy_seed' ? 'none' : 'ivy_seed'
                                    )
                                  }
                                  className={`w-full py-1.5 px-2.5 rounded-md text-[11px] font-semibold border cursor-pointer transition-colors flex items-center justify-center gap-1.5 ${
                                    freehandTool === 'ivy_seed'
                                      ? 'bg-lime-500 text-slate-950 border-lime-300 shadow-sm'
                                      : 'bg-[#132220] text-lime-200 border-lime-500/40 hover:bg-lime-500/20'
                                  }`}
                                >
                                  {freehandTool === 'ivy_seed'
                                    ? '🌱 Modo Siembra Activo — Haz clic en la malla 3D'
                                    : '🌱 Sembrar Hiedra en Malla (Clic 3D)'}
                                </button>
                                <label className="flex items-center justify-between text-[10px] text-slate-300 cursor-pointer">
                                  <span>Trepar también sobre copa, flores y hojas</span>
                                  <input
                                    type="checkbox"
                                    checked={ivy.climbCanopy}
                                    onChange={(e) =>
                                      updateIvyConfig({ climbCanopy: e.target.checked })
                                    }
                                    className="accent-lime-400 cursor-pointer"
                                  />
                                </label>
                                {seedPts.length === 0 && (
                                  <SliderControl
                                    label="Brotes Automáticos en Base"
                                    value={ivy.seedCount}
                                    min={1}
                                    max={10}
                                    step={1}
                                    onChange={(v) => updateIvyConfig({ seedCount: v })}
                                  />
                                )}
                              </div>

                              {/* Stem, Leaf & Flower/Seed Morphology */}
                              <div className="bg-[#0d1624] border border-slate-700/80 rounded-lg p-2 space-y-2">
                                <div className="text-[10px] font-semibold uppercase tracking-wider text-lime-300">
                                  Morfología: Tallos, Hojas & Flores / Semillas
                                </div>
                                <div className="grid grid-cols-2 gap-1">
                                  {(
                                    Object.entries(IVY_STEM_SHAPE_META) as [
                                      IvyStemShape,
                                      { label: string; desc: string },
                                    ][]
                                  ).map(([sKey, sMeta]) => (
                                    <button
                                      key={sKey}
                                      type="button"
                                      title={sMeta.desc}
                                      onClick={() => updateIvyConfig({ stemShape: sKey })}
                                      className={`px-2 py-1 rounded text-[10px] border text-left truncate cursor-pointer ${
                                        ivy.stemShape === sKey
                                          ? 'bg-emerald-500/25 border-emerald-400 text-emerald-100 font-semibold'
                                          : 'bg-[#121c2b] border-slate-700 text-slate-300 hover:border-emerald-500/50'
                                      }`}
                                    >
                                      {sMeta.label}
                                    </button>
                                  ))}
                                </div>
                                <SliderControl
                                  label="Grosor de Liana / Tallo"
                                  value={ivy.stemRadius}
                                  min={0.01}
                                  max={0.07}
                                  step={0.002}
                                  unit="m"
                                  onChange={(v) => updateIvyConfig({ stemRadius: v })}
                                />

                                <div className="space-y-1 pt-1 border-t border-slate-800/80">
                                  <label className="text-[10px] text-slate-300 block">
                                    Forma de Hoja de Hiedra
                                  </label>
                                  <select
                                    value={ivy.leafShape}
                                    onChange={(e) =>
                                      updateIvyConfig({
                                        leafShape: e.target.value as IvyLeafShape,
                                      })
                                    }
                                    className="w-full bg-[#131d2d] border border-slate-700 rounded px-2 py-1 text-[11px] text-slate-200 focus:border-lime-400 outline-none"
                                  >
                                    {(
                                      Object.entries(IVY_LEAF_SHAPE_META) as [
                                        IvyLeafShape,
                                        { label: string },
                                      ][]
                                    ).map(([lKey, lMeta]) => (
                                      <option key={lKey} value={lKey}>
                                        {lMeta.label}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                {ivy.leafShape !== 'none' && (
                                  <>
                                    <SliderControl
                                      label="Densidad de Hojas"
                                      value={Math.round(ivy.leafProbability * 100)}
                                      min={5}
                                      max={100}
                                      step={5}
                                      unit="%"
                                      onChange={(v) =>
                                        updateIvyConfig({
                                          leafProbability: Number((v / 100).toFixed(2)),
                                        })
                                      }
                                    />
                                    <SliderControl
                                      label="Tamaño de Hoja"
                                      value={ivy.leafSize}
                                      min={0.06}
                                      max={0.42}
                                      step={0.01}
                                      unit="m"
                                      onChange={(v) => updateIvyConfig({ leafSize: v })}
                                    />
                                  </>
                                )}

                                <div className="space-y-1 pt-1 border-t border-slate-800/80">
                                  <label className="text-[10px] text-slate-300 block">
                                    Flores, Bayas & Semillas
                                  </label>
                                  <select
                                    value={ivy.ornamentType}
                                    onChange={(e) =>
                                      updateIvyConfig({
                                        ornamentType: e.target.value as IvyOrnamentType,
                                      })
                                    }
                                    className="w-full bg-[#131d2d] border border-slate-700 rounded px-2 py-1 text-[11px] text-slate-200 focus:border-lime-400 outline-none"
                                  >
                                    {(
                                      Object.entries(IVY_ORNAMENT_META) as [
                                        IvyOrnamentType,
                                        { label: string },
                                      ][]
                                    ).map(([oKey, oMeta]) => (
                                      <option key={oKey} value={oKey}>
                                        {oMeta.label}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                {ivy.ornamentType !== 'none' && (
                                  <>
                                    <SliderControl
                                      label="Densidad de Flores / Semillas"
                                      value={Math.round(ivy.ornamentDensity * 100)}
                                      min={5}
                                      max={100}
                                      step={5}
                                      unit="%"
                                      onChange={(v) =>
                                        updateIvyConfig({
                                          ornamentDensity: Number((v / 100).toFixed(2)),
                                        })
                                      }
                                    />
                                    <SliderControl
                                      label="Escala de Flores / Semillas"
                                      value={ivy.ornamentSize}
                                      min={0.4}
                                      max={2.0}
                                      step={0.05}
                                      unit="×"
                                      onChange={(v) => updateIvyConfig({ ornamentSize: v })}
                                    />
                                  </>
                                )}
                              </div>

                              {/* Independent Shader & Color Controls */}
                              <div className="bg-[#0d1624] border border-slate-700/80 rounded-lg p-2 space-y-2">
                                <div className="text-[10px] font-semibold uppercase tracking-wider text-purple-300">
                                  Shader & Material Independiente
                                </div>
                                <div className="space-y-1">
                                  <label className="text-[10px] text-slate-300 block">
                                    Shader Tonal de Hojas y Flores (Ivy)
                                  </label>
                                  <select
                                    value={ivy.tonalMode}
                                    onChange={(e) =>
                                      updateIvyConfig({
                                        tonalMode: e.target.value as TonalShaderMode,
                                      })
                                    }
                                    className="w-full bg-[#131d2d] border border-slate-700 rounded px-2 py-1 text-[11px] text-slate-200 focus:border-purple-400 outline-none"
                                  >
                                    {(
                                      Object.entries(TONAL_SHADER_META) as [
                                        TonalShaderMode,
                                        { label: string; short: string; description: string },
                                      ][]
                                    ).map(([tKey, tMeta]) => (
                                      <option key={tKey} value={tKey}>
                                        {tMeta.label}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                <div className="space-y-1">
                                  <label className="text-[10px] text-slate-300 block">
                                    Shader / Textura del Tallo (Ivy)
                                  </label>
                                  <select
                                    value={ivy.barkType}
                                    onChange={(e) =>
                                      updateIvyConfig({
                                        barkType: e.target.value as BarkType,
                                      })
                                    }
                                    className="w-full bg-[#131d2d] border border-slate-700 rounded px-2 py-1 text-[11px] text-slate-200 focus:border-purple-400 outline-none"
                                  >
                                    {CURATED_BARK_TYPES.map((bKey) => (
                                      <option key={bKey} value={bKey}>
                                        {BARK_TYPE_META[bKey].label}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                <div className="grid grid-cols-4 gap-1.5 pt-1">
                                  <label className="flex flex-col items-center gap-0.5 text-[9px] text-slate-300">
                                    <span>Tallo</span>
                                    <input
                                      type="color"
                                      value={ivy.colorStem}
                                      onChange={(e) =>
                                        updateIvyConfig({ colorStem: e.target.value })
                                      }
                                      className="w-full h-5 rounded cursor-pointer bg-transparent border border-slate-700"
                                    />
                                  </label>
                                  <label className="flex flex-col items-center gap-0.5 text-[9px] text-slate-300">
                                    <span>Hoja Base</span>
                                    <input
                                      type="color"
                                      value={ivy.colorLeafBase}
                                      onChange={(e) =>
                                        updateIvyConfig({ colorLeafBase: e.target.value })
                                      }
                                      className="w-full h-5 rounded cursor-pointer bg-transparent border border-slate-700"
                                    />
                                  </label>
                                  <label className="flex flex-col items-center gap-0.5 text-[9px] text-slate-300">
                                    <span>Hoja Punta</span>
                                    <input
                                      type="color"
                                      value={ivy.colorLeafTip}
                                      onChange={(e) =>
                                        updateIvyConfig({ colorLeafTip: e.target.value })
                                      }
                                      className="w-full h-5 rounded cursor-pointer bg-transparent border border-slate-700"
                                    />
                                  </label>
                                  <label className="flex flex-col items-center gap-0.5 text-[9px] text-slate-300">
                                    <span>Flor / Semilla</span>
                                    <input
                                      type="color"
                                      value={ivy.colorOrnament}
                                      onChange={(e) =>
                                        updateIvyConfig({ colorOrnament: e.target.value })
                                      }
                                      className="w-full h-5 rounded cursor-pointer bg-transparent border border-slate-700"
                                    />
                                  </label>
                                </div>
                                <SliderControl
                                  label="Brillo Emisivo / Biolum (Ivy)"
                                  value={ivy.glowIntensity}
                                  min={0}
                                  max={2}
                                  step={0.05}
                                  onChange={(v) => updateIvyConfig({ glowIntensity: v })}
                                />
                                <SliderControl
                                  label="Humedad / Brillo Ceroso"
                                  value={ivy.glossiness}
                                  min={0}
                                  max={1}
                                  step={0.05}
                                  onChange={(v) => updateIvyConfig({ glossiness: v })}
                                />
                                <SliderControl
                                  label="Iridiscencia Película Delgada"
                                  value={ivy.iridescence}
                                  min={0}
                                  max={1}
                                  step={0.05}
                                  onChange={(v) => updateIvyConfig({ iridescence: v })}
                                />
                              </div>

                              {/* Growth Physics Controls */}
                              <details className="bg-[#0d1624] border border-slate-700/80 rounded-lg overflow-hidden">
                                <summary className="px-2.5 py-1.5 cursor-pointer text-[10px] font-semibold uppercase tracking-wider text-sky-300 select-none flex items-center justify-between">
                                  <span>Física de Crecimiento sobre Malla</span>
                                  <span className="text-slate-400">▾</span>
                                </summary>
                                <div className="p-2 space-y-2 border-t border-slate-800/80">
                                  <SliderControl
                                    label="Longitud / Iteraciones"
                                    value={ivy.maxIterations}
                                    min={15}
                                    max={130}
                                    step={2}
                                    onChange={(v) => updateIvyConfig({ maxIterations: v })}
                                  />
                                  <SliderControl
                                    label="Tamaño de Paso (ivySize)"
                                    value={ivy.ivySize}
                                    min={0.06}
                                    max={0.28}
                                    step={0.01}
                                    unit="m"
                                    onChange={(v) => updateIvyConfig({ ivySize: v })}
                                  />
                                  <SliderControl
                                    label="Adhesión a la Malla"
                                    value={ivy.adhesionWeight}
                                    min={0.1}
                                    max={2.5}
                                    step={0.05}
                                    onChange={(v) => updateIvyConfig({ adhesionWeight: v })}
                                  />
                                  <SliderControl
                                    label="Radio Máx. de Atracción"
                                    value={ivy.maxAdhesionDist}
                                    min={0.25}
                                    max={1.8}
                                    step={0.05}
                                    unit="m"
                                    onChange={(v) => updateIvyConfig({ maxAdhesionDist: v })}
                                  />
                                  <SliderControl
                                    label="Gravedad / Caída Péndula"
                                    value={ivy.gravityWeight}
                                    min={0}
                                    max={2}
                                    step={0.05}
                                    onChange={(v) => updateIvyConfig({ gravityWeight: v })}
                                  />
                                  <SliderControl
                                    label="Inercia Direccional (Primary)"
                                    value={ivy.primaryWeight}
                                    min={0.1}
                                    max={1.5}
                                    step={0.05}
                                    onChange={(v) => updateIvyConfig({ primaryWeight: v })}
                                  />
                                  <SliderControl
                                    label="Meandro Aleatorio (Random)"
                                    value={ivy.randomWeight}
                                    min={0}
                                    max={2}
                                    step={0.05}
                                    onChange={(v) => updateIvyConfig({ randomWeight: v })}
                                  />
                                  <SliderControl
                                    label="Probabilidad de Bifurcación"
                                    value={Math.round(ivy.branchingProbability * 100)}
                                    min={0}
                                    max={45}
                                    step={2}
                                    unit="%"
                                    onChange={(v) =>
                                      updateIvyConfig({
                                        branchingProbability: Number((v / 100).toFixed(2)),
                                      })
                                    }
                                  />
                                  <SliderControl
                                    label="Máx. Longitud Flotante sin Apoyo"
                                    value={ivy.maxFloatLength}
                                    min={0.2}
                                    max={2.2}
                                    step={0.05}
                                    unit="m"
                                    onChange={(v) => updateIvyConfig({ maxFloatLength: v })}
                                  />
                                </div>
                              </details>
                            </>
                          )}
                        </div>
                      </details>
                    );
                  })()}
                </div>
              )}

              {/* FASE ESCENA: BASE 3D, FONDO, AYUDAS DEL VISOR, ILUMINACIÓN, ESTILOS Y EXPORTACIÓN */}
              {activePhase === 'scene' && (
                <div className="flex flex-col gap-3">
                  {/* Card 1: Integrated 3D Ecosystem Bases */}
                  <div
                    ref={baseSectionRef}
                    className={`bg-[#11202b] border rounded-lg p-3 space-y-3 transition-all ${
                      highlightedPart === 'ecosystem_base'
                        ? 'border-cyan-400 ring-2 ring-cyan-400/70 shadow-lg'
                        : 'border-cyan-500/40'
                    }`}
                  >
                    <EcosystemBaseSelector
                      ecosystemBase={quality.ecosystemBase || 'auto'}
                      ecosystemBaseScale={quality.ecosystemBaseScale ?? 1.0}
                      showGroundDisk={quality.showGroundDisk}
                      includeBaseInExport={quality.includeBaseInExport ?? true}
                      onChangeBase={(eb) => {
                        updateQuality('showGroundDisk', true);
                        updateQuality('ecosystemBase', eb);
                      }}
                      onChangeScale={(v) => updateQuality('ecosystemBaseScale', v)}
                      onToggleVisible={(vis) => updateQuality('showGroundDisk', vis)}
                      onToggleIncludeExport={(inc) => updateQuality('includeBaseInExport', inc)}
                    />
                  </div>

                  {/* Card 2A: 360° HDRI Panoramic Environments (Forests, Deserts, Mountains, Seabed) */}
                  <div className="bg-[#111c2b] border border-emerald-500/45 rounded-lg p-3 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
                        🌅 Fondos Panorámicos HDRI 360° (IBL)
                      </span>
                      <span className="text-[9.5px] font-mono text-emerald-400">
                        {HDRI_ENVIRONMENT_META[quality.hdriEnvironment || 'none'].short}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5">
                      {HDRI_ENVIRONMENT_ORDER.map((hdriId) => {
                        const meta = HDRI_ENVIRONMENT_META[hdriId];
                        const isCur = (quality.hdriEnvironment || 'none') === hdriId;
                        return (
                          <button
                            key={hdriId}
                            type="button"
                            onClick={() => applyHdriEnvironment(hdriId, false)}
                            title={meta.description}
                            className={`rounded-lg border overflow-hidden text-left transition-all cursor-pointer flex flex-col ${
                              isCur
                                ? 'border-emerald-400 ring-1 ring-emerald-400/70 bg-emerald-950/60'
                                : 'border-slate-700/80 bg-[#0b131e] hover:border-emerald-500/50'
                            }`}
                          >
                            <div
                              className="w-full h-9 relative flex items-center justify-between px-1.5 border-b border-slate-800/80"
                              style={{ background: meta.previewGradient }}
                            >
                              <span className="text-xs drop-shadow">{meta.icon}</span>
                              {hdriId !== 'none' && (
                                <span className="px-1 py-0.2 rounded bg-slate-950/75 text-[8px] font-mono text-emerald-300">
                                  360°
                                </span>
                              )}
                            </div>
                            <div className="px-1.5 py-1">
                              <div className="text-[10px] font-semibold text-slate-100 leading-tight truncate">
                                {meta.short}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    <p className="text-[10px] text-slate-400 leading-relaxed">
                      {HDRI_ENVIRONMENT_META[quality.hdriEnvironment || 'none'].description}
                    </p>

                    {(quality.hdriEnvironment || 'none') !== 'none' && (
                      <div className="space-y-2 pt-1.5 border-t border-slate-800/90">
                        <SliderControl
                          label="Exposición / Luz Ambiental HDRI"
                          value={quality.hdriExposure ?? 1.15}
                          min={0.4}
                          max={2.2}
                          step={0.05}
                          unit="×"
                          onChange={(v) => updateQuality('hdriExposure', v)}
                        />
                        <SliderControl
                          label="Desenfoque de Fondo (DOF)"
                          value={quality.hdriBlurriness ?? 0.04}
                          min={0.0}
                          max={0.6}
                          step={0.02}
                          onChange={(v) => updateQuality('hdriBlurriness', v)}
                        />
                        <SliderControl
                          label="Rotación Horizontal Panorama 360°"
                          value={quality.hdriRotationDeg ?? 0}
                          min={0}
                          max={360}
                          step={5}
                          unit="°"
                          onChange={(v) => updateQuality('hdriRotationDeg', v)}
                        />
                        <button
                          type="button"
                          onClick={() =>
                            applyHdriEnvironment(quality.hdriEnvironment || 'none', true)
                          }
                          className="w-full py-1 px-2 rounded bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/45 text-cyan-200 text-[10px] font-semibold cursor-pointer"
                        >
                          🌍 Sincronizar Base 3D con este Bioma HDRI
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Card 2B: Solid Studio Background, Grid & Viewport Helpers */}
                  <div className="bg-[#151e2c] border border-slate-800/80 rounded-lg p-3 space-y-2.5">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                      Color de Fondo Sólido, Rejilla y Ayudas
                    </div>

                    <div className="grid grid-cols-2 gap-1.5">
                      {BACKGROUND_PRESETS.map((bgp) => {
                        const isCurrent =
                          (quality.hdriEnvironment || 'none') === 'none' &&
                          quality.backgroundColor.toLowerCase() === bgp.bg.toLowerCase();
                        return (
                          <button
                            key={bgp.id}
                            type="button"
                            onClick={() => applyBackgroundPreset(bgp)}
                            className={`px-2 py-1.5 rounded border text-left flex items-center justify-between gap-2 text-[11px] cursor-pointer transition-all ${
                              isCurrent
                                ? 'bg-emerald-950/60 border-emerald-400 text-emerald-300 font-semibold'
                                : 'bg-[#0e151f] border-slate-700/80 text-slate-300 hover:border-slate-500'
                            }`}
                          >
                            <span className="truncate">{bgp.name}</span>
                            <span
                              className="w-4 h-4 rounded-sm border border-white/30 shrink-0"
                              style={{ backgroundColor: bgp.bg }}
                            />
                          </button>
                        );
                      })}
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-0.5">
                      <div className="flex items-center justify-between bg-[#0e151f] border border-slate-700/80 rounded px-2 py-1">
                        <span className="text-[11px] text-slate-300">Fondo Libre</span>
                        <input
                          type="color"
                          value={quality.backgroundColor}
                          onChange={(e) => {
                            updateQuality('hdriEnvironment', 'none');
                            updateQuality('atmosphereSky', false);
                            updateQuality('backgroundColor', e.target.value);
                          }}
                          className="w-7 h-5 rounded cursor-pointer bg-transparent"
                        />
                      </div>
                      <div className="flex items-center justify-between bg-[#0e151f] border border-slate-700/80 rounded px-2 py-1">
                        <span className="text-[11px] text-slate-300">Color Suelo CAD</span>
                        <input
                          type="color"
                          value={quality.groundColor}
                          onChange={(e) => updateQuality('groundColor', e.target.value)}
                          className="w-7 h-5 rounded cursor-pointer bg-transparent"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5 pt-1 border-t border-slate-800/80">
                      <label className="flex items-center justify-between text-xs text-slate-300 cursor-pointer">
                        <span>Mostrar Rejilla del Suelo (Tecla G)</span>
                        <input
                          type="checkbox"
                          checked={quality.showGrid}
                          onChange={(e) => updateQuality('showGrid', e.target.checked)}
                          className="accent-emerald-500 w-4 h-4"
                        />
                      </label>
                      <label className="flex items-center justify-between text-xs text-slate-300 cursor-pointer">
                        <span>Malla de Alambre (Wireframe)</span>
                        <input
                          type="checkbox"
                          checked={quality.viewportMode === 'wireframe'}
                          onChange={(e) =>
                            updateQuality('viewportMode', e.target.checked ? 'wireframe' : 'lit')
                          }
                          className="accent-emerald-500 w-4 h-4"
                        />
                      </label>
                      <label className="flex items-center justify-between text-xs text-slate-300 cursor-pointer">
                        <span>Rosa de los Vientos y Sol</span>
                        <input
                          type="checkbox"
                          checked={quality.showCompassSolar}
                          onChange={(e) => updateQuality('showCompassSolar', e.target.checked)}
                          className="accent-emerald-500 w-4 h-4"
                        />
                      </label>
                      <label className="flex items-center justify-between text-xs text-slate-300 cursor-pointer">
                        <span>Cotas de Altura y Diámetro</span>
                        <input
                          type="checkbox"
                          checked={quality.showDimensions}
                          onChange={(e) => updateQuality('showDimensions', e.target.checked)}
                          className="accent-emerald-500 w-4 h-4"
                        />
                      </label>
                      <label className="flex items-center justify-between text-xs text-slate-300 cursor-pointer">
                        <span>Mostrar Raíces 3D</span>
                        <input
                          type="checkbox"
                          checked={params.showRoots}
                          onChange={(e) => updateParam('showRoots', e.target.checked)}
                          className="accent-emerald-500 w-4 h-4"
                        />
                      </label>
                    </div>
                  </div>

                  {/* Card 3: Sun Lighting, Real Shadows & Animated Wind */}
                  <div className="bg-[#151e2c] border border-slate-800/80 rounded-lg p-3 space-y-2.5">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-300">
                      Iluminación Solar, Sombras y Viento
                    </div>

                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          updateQuality('shadowsEnabled', !(quality.shadowsEnabled ?? true))
                        }
                        className={`px-2 py-1.5 rounded border text-[11px] font-semibold cursor-pointer flex items-center justify-between transition-all ${
                          quality.shadowsEnabled ?? true
                            ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                            : 'bg-[#0e151f] border-slate-700 text-slate-400'
                        }`}
                      >
                        <span>🌓 Sombras 3D</span>
                        <span className="font-mono text-[10px]">
                          {quality.shadowsEnabled ?? true ? 'ON' : 'OFF'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          updateQuality('showCompassSolar', !quality.showCompassSolar)
                        }
                        className={`px-2 py-1.5 rounded border text-[11px] font-semibold cursor-pointer flex items-center justify-between transition-all ${
                          quality.showCompassSolar
                            ? 'bg-yellow-500/25 border-yellow-400 text-yellow-200'
                            : 'bg-[#0e151f] border-slate-700 text-slate-400'
                        }`}
                      >
                        <span>☀️ Bola Sol 3D</span>
                        <span className="font-mono text-[10px]">
                          {quality.showCompassSolar ? 'ON' : 'OFF'}
                        </span>
                      </button>
                    </div>

                    {(quality.shadowsEnabled ?? true) && (
                      <SliderControl
                        label="Intensidad de Sombras Proyectadas"
                        value={Math.round((quality.shadowIntensity ?? 0.88) * 100)}
                        min={15}
                        max={100}
                        step={5}
                        unit="%"
                        onChange={(v) =>
                          updateQuality('shadowIntensity', Number((v / 100).toFixed(2)))
                        }
                      />
                    )}

                    <SliderControl
                      label="Elevación Solar"
                      value={params.sunElevation}
                      min={10}
                      max={88}
                      step={1}
                      unit="°"
                      onChange={(v) => updateParam('sunElevation', v)}
                    />
                    <SliderControl
                      label="Acimut Solar (Brújula)"
                      value={params.sunAzimuth}
                      min={0}
                      max={360}
                      step={2}
                      unit="°"
                      onChange={(v) => updateParam('sunAzimuth', v)}
                    />

                    <div className="flex items-center justify-between pt-1">
                      <span className="text-xs text-slate-300 flex items-center gap-1.5">
                        <Wind className="w-3.5 h-3.5 text-emerald-400" /> Animación de Viento
                      </span>
                      <input
                        type="checkbox"
                        checked={params.windEnabled}
                        onChange={(e) => updateParam('windEnabled', e.target.checked)}
                        className="accent-emerald-500 w-4 h-4 cursor-pointer"
                      />
                    </div>
                  </div>

                  {/* Card 4: 7 3D Representation Styles & Envelope */}
                  <div className="bg-[#151e2c] border border-slate-800/80 rounded-lg p-3 space-y-2.5">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                      7 Estilos de Representación 3D &amp; Envolvente
                    </div>
                    {(Object.keys(REPRESENTATION_STYLE_META) as RepresentationStyle[]).map((st) => {
                      const info = REPRESENTATION_STYLE_META[st];
                      const active = params.representationStyle === st;
                      return (
                        <button
                          key={st}
                          type="button"
                          onClick={() => updateParam('representationStyle', st)}
                          className={`w-full text-left p-2 rounded border transition-all cursor-pointer flex items-center justify-between gap-2 ${
                            active
                              ? 'bg-emerald-950/60 border-emerald-500'
                              : 'bg-[#0e151f] border-slate-800 hover:border-slate-700'
                          }`}
                        >
                          <div>
                            <div className="text-xs font-semibold text-slate-100">{info.short}</div>
                            <div className="text-[10px] text-slate-400 line-clamp-1">
                              {info.description}
                            </div>
                          </div>
                        </button>
                      );
                    })}

                    <select
                      value={params.crownShape}
                      onChange={(e) =>
                        updateParam('crownShape', e.target.value as CrownEnvelopeShape)
                      }
                      className="w-full bg-[#0e151f] border border-slate-700 rounded px-2 py-1.5 text-xs text-slate-200"
                    >
                      {(Object.keys(CROWN_SHAPE_META) as CrownEnvelopeShape[]).map((sh) => (
                        <option key={sh} value={sh}>
                          {CROWN_SHAPE_META[sh].label}
                        </option>
                      ))}
                    </select>

                    <SliderControl
                      label="Opacidad de Copa (Rayos X)"
                      value={params.canopyOpacity}
                      min={0.2}
                      max={1.0}
                      step={0.05}
                      onChange={(v) => updateParam('canopyOpacity', v)}
                    />
                  </div>

                  {/* Card 5: Vertex Density / LOD & Direct Export */}
                  <div className="bg-[#132229] border border-emerald-500/40 rounded-lg p-3 space-y-3">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                      Densidad de Vértices / LOD &amp; Exportación
                    </div>

                    <SliderControl
                      label="Densidad de Vértices (Low Polígonos ↔ Máx)"
                      value={quality.meshDensity}
                      min={0.2}
                      max={2.0}
                      step={0.05}
                      unit="×"
                      onChange={(v) => updateQuality('meshDensity', v)}
                    />

                    <div className="grid grid-cols-4 gap-1">
                      {(['low', 'medium', 'high', 'ultra'] as PolygonLOD[]).map((lod) => (
                        <button
                          key={lod}
                          type="button"
                          onClick={() => updateQuality('polygonLod', lod)}
                          className={`py-1 rounded border text-[11px] font-mono uppercase cursor-pointer ${
                            quality.polygonLod === lod
                              ? 'bg-emerald-500 text-slate-950 font-bold border-emerald-400'
                              : 'bg-[#0e151f] text-slate-300 border-slate-700'
                          }`}
                        >
                          {lod}
                        </button>
                      ))}
                    </div>

                    <SliderControl
                      label="Segmentos Radiales Tronco / Tallo"
                      value={params.radialSegments}
                      min={4}
                      max={32}
                      step={1}
                      onChange={(v) => updateParam('radialSegments', v)}
                    />

                    <label className="flex items-center justify-between text-xs text-slate-300 cursor-pointer pt-0.5">
                      <span>Normales Suavizadas Orgánicas (Smooth Shading)</span>
                      <input
                        type="checkbox"
                        checked={params.smoothShading}
                        onChange={(e) => updateParam('smoothShading', e.target.checked)}
                        className="accent-emerald-500 w-4 h-4"
                      />
                    </label>

                    <div className="space-y-1.5 pt-0.5 border-t border-slate-700/60">
                      <div className="flex items-center justify-between text-[11px] text-emerald-300 font-medium">
                        <span>✨ Suavizar Malla (Subdivisión Curva)</span>
                        <span className="font-mono text-[10px] text-slate-400">
                          {(quality.meshSmoothLevel ?? 0) === 0
                            ? 'Original'
                            : quality.meshSmoothLevel === 1
                            ? 'Suave ×1 (4× tris)'
                            : 'Máximo ×2 (16× tris)'}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-1">
                        {(
                          [
                            { lvl: 0, label: 'Original' },
                            { lvl: 1, label: '✨ Suave ×1' },
                            { lvl: 2, label: '✨ Ultra ×2' },
                          ] as { lvl: 0 | 1 | 2; label: string }[]
                        ).map((opt) => {
                          const active = (quality.meshSmoothLevel ?? 0) === opt.lvl;
                          return (
                            <button
                              key={opt.lvl}
                              type="button"
                              onClick={() => {
                                if (opt.lvl > 0 && !params.smoothShading) {
                                  updateParam('smoothShading', true);
                                }
                                updateQuality('meshSmoothLevel', opt.lvl);
                              }}
                              className={`py-1 px-1.5 rounded border text-[10.5px] font-medium cursor-pointer transition-colors ${
                                active
                                  ? 'bg-emerald-500 text-slate-950 font-bold border-emerald-400'
                                  : 'bg-[#0e151f] text-slate-300 border-slate-700 hover:border-emerald-500/50'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setIsOptimizerOpen(true)}
                      title="Reducir triángulos con el optimizador botánico decimate y soldadura"
                      className="w-full py-2 px-3 rounded-lg border border-amber-500/60 bg-gradient-to-r from-amber-500/20 to-amber-600/30 hover:bg-amber-500/30 text-amber-300 hover:text-amber-200 font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer shadow transition-all my-1.5"
                    >
                      <span>⚡</span>
                      <span>Optimizar Malla (Decimate / Reducir 70%)</span>
                    </button>

                    <div className="grid grid-cols-3 gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => viewportRef.current?.exportGLB()}
                        className="py-1.5 rounded bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-[11px] cursor-pointer"
                      >
                        .GLB
                      </button>
                      <button
                        type="button"
                        onClick={() => viewportRef.current?.exportOBJ()}
                        className="py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-semibold text-[11px] cursor-pointer"
                      >
                        .OBJ
                      </button>
                      <button
                        type="button"
                        onClick={() => viewportRef.current?.captureSnapshot()}
                        className="py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-semibold text-[11px] flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Camera className="w-3 h-3 text-emerald-400" /> PNG
                      </button>
                    </div>
                  </div>
                </div>
              )}
        </StudioPhaseWindow>
        )}

        {/* Right 3D Viewport Pane — Clean & Unobstructed (Contextual Action Bar sits inside) */}
        <main ref={mainViewportRef} className="flex-1 h-full relative overflow-hidden">
          <TreeViewport
            ref={viewportRef}
            params={params}
            quality={quality}
            renderViewMode={renderViewMode}
            onRenderViewModeChange={setRenderViewMode}
            onStatsUpdate={setStats}
            isCanvasBlank={isCanvasBlank}
            cacheVersion={cacheVersion}
            captureMode={isCaptureMode}
            requestedSpeciesFound={initialUrlConfig.speciesFound}
            onPartClick={handleViewportPartClick}
            selectedPart={highlightedPart}
            onBackgroundClick={() => setHighlightedPart(null)}
            onDropShader={handleDropShader}
            selectedProceduralBranchId={selectedProceduralBranchId}
            proceduralBranchPickMode={proceduralBranchPickMode}
            onSelectProceduralBranch={(nodeId) => {
              setSelectedProceduralBranchId(nodeId);
              if (nodeId) {
                setProceduralBranchPickMode(false);
                showTempNotice(`Rama seleccionada: ${nodeId}`);
              }
            }}
            onProceduralBranchNodesReady={setProceduralBranchNodes}
            surfaceSculptMode={surfaceSculptMode}
            surfaceSculptRadius={surfaceSculptRadius}
            surfaceSculptFalloff={surfaceSculptFalloff}
            surfaceSculptStrength={surfaceSculptStrength}
            onAddSurfaceSculptStamp={(stamp: SurfaceSculptStamp) => {
              setParams((prev) => {
                const sc = prev.sculptTree;
                if (!sc) return prev;
                return {
                  ...prev,
                  sculptTree: {
                    ...sc,
                    surfaceSculptStamps: [...(sc.surfaceSculptStamps || []).slice(-2400), stamp],
                  },
                };
              });
            }}
            onAddLocalDetailZone={(zone: LocalDetailZone) => {
              setParams((prev) => {
                const sc = prev.sculptTree;
                if (!sc) return prev;
                return {
                  ...prev,
                  sculptTree: {
                    ...sc,
                    detailZones: [...(sc.detailZones || []).slice(-300), zone],
                  },
                };
              });
            }}
            freehandTool={freehandTool}
            trimBrushRadiusM={trimBrushRadiusM}
            selectedSculptLimbId={selectedSculptLimbId}
            sculptFocusActiveLimbOnly={sculptFocusActiveLimb}
            sculptBrushRadius={sculptBrushRadius}
            onAddSculptLimb={handleAddSculptLimb}
            onSelectSculptLimb={setSelectedSculptLimbId}
            onUpdateSculptLimbPoint={handleUpdateSculptLimbPoint}
            onFreehandSplineChange={(pts) => {
              updateParam('freehandSplinePts', pts);
              showTempNotice('Curva Spline aplicada a mano alzada');
            }}
            onAddTrimSphere={(sp) => {
              setParams((prev) => ({
                ...prev,
                trimmedPruneSpheres: [...(prev.trimmedPruneSpheres || []).slice(-35), sp],
              }));
            }}
            onAddIvySeedPoint={(pt: IvySeedPoint) => {
              setParams((prev) => {
                const cur = { ...DEFAULT_IVY_CONFIG, ...(prev.ivyConfig || {}) };
                return {
                  ...prev,
                  ivyConfig: {
                    ...cur,
                    enabled: true,
                    seedPoints: [...(cur.seedPoints || []).slice(-15), pt],
                  },
                };
              });
              showTempNotice('Semilla de hiedra sembrada en la malla 3D');
            }}
            onAddWoodKnot={handleAddWoodKnot}
            onRemoveWoodKnot={handleRemoveWoodKnot}
          />

          {/* Clean Phase-Exclusive Contextual Action Bar (Shows ONLY tools for the active phase) */}
          {!isCaptureMode && (
          <div className="pointer-events-none absolute top-2.5 left-0 right-0 flex justify-center z-25 px-3">
            <div className="pointer-events-auto flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#0b1320]/90 backdrop-blur-md border border-slate-700/80 shadow-xl max-w-full overflow-x-auto studio-scroll text-[10.5px]">
              {activePhase === 'catalog' && (
                <>
                  <button
                    type="button"
                    onClick={randomizeSeed}
                    className="px-2 py-0.5 rounded-full bg-slate-800/90 hover:bg-slate-700 text-emerald-300 border border-slate-700 font-mono flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    title="Nueva semilla aleatoria dentro de esta especie"
                  >
                    🎲 #{params.seed}
                  </button>
                  <button
                    type="button"
                    onClick={generateHybridVegetation}
                    className="px-2.5 py-0.5 rounded-full bg-indigo-500/20 hover:bg-indigo-500/35 text-indigo-200 border border-indigo-400/50 font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    title="Crear un nuevo modelo híbrido combinando rasgos de distintas especies"
                  >
                    🧬 Híbrido
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAiConfigTabOpen(false);
                      setAiModalOpen(true);
                    }}
                    className="px-2.5 py-0.5 rounded-full bg-emerald-500/25 hover:bg-emerald-500/40 text-emerald-100 border border-emerald-400/60 font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    title="Subir imagen de una planta, árbol, hongo o flor para diseñarlo en 3D con IA"
                  >
                    📷 IA → 3D
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAiConfigTabOpen(true);
                      setAiModalOpen(true);
                    }}
                    className="px-2 py-0.5 rounded-full bg-slate-800/90 hover:bg-slate-700 text-violet-200 border border-violet-400/45 font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    title="Configurar motor IA local o en la nube"
                  >
                    ⚙️ {AI_PROVIDER_META[aiProviderConfig.provider].shortLabel}
                  </button>
                  <button
                    type="button"
                    onClick={handleClearCanvas}
                    className="px-2 py-0.5 rounded-full bg-slate-800/90 hover:bg-amber-900/50 text-amber-300 border border-slate-700 font-medium cursor-pointer whitespace-nowrap"
                    title="Vaciar el lienzo 3D actual"
                  >
                    🧹 Vaciar
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveCurrentSpeciesToCatalog}
                    className="px-2.5 py-0.5 rounded-full bg-emerald-600/35 hover:bg-emerald-600/55 text-emerald-200 border border-emerald-400/60 font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap shadow-sm shadow-emerald-950/40"
                    title="Guardar la especie botánica actual directamente en tu catálogo local (IA / Creadas)"
                  >
                    💾 Guardar Especie
                  </button>
                </>
              )}

              {activePhase === 'sculpt' && (
                <>
                  <button
                    type="button"
                    onClick={() => setFreehandTool('none')}
                    className={`px-2.5 py-0.5 rounded-full font-medium border cursor-pointer whitespace-nowrap ${
                      freehandTool === 'none'
                        ? 'bg-sky-500/25 border-sky-400 text-sky-100 font-semibold'
                        : 'bg-[#121c2c] border-slate-700 text-slate-300 hover:text-white'
                    }`}
                  >
                    🖱️ Cámara
                  </button>
                  <button
                    type="button"
                    onClick={handleStartSculptFromScratch}
                    className="px-2.5 py-0.5 rounded-full font-semibold bg-emerald-600/85 hover:bg-emerald-500 text-slate-950 border border-emerald-300 cursor-pointer whitespace-nowrap"
                    title="Empezar árbol completamente desde cero en el visor 3D"
                  >
                    ✨ Desde Cero
                  </button>
                  {params.engine !== 'custom_sculpt' ? (
                    <>
                      <button
                        type="button"
                        onClick={handleConvertPresetToSculpt}
                        className="px-2.5 py-0.5 rounded-full font-semibold bg-sky-600/80 hover:bg-sky-500 text-white border border-sky-300 cursor-pointer whitespace-nowrap"
                        title="Convertir este preset en esqueleto 3D editable"
                      >
                        🔧 Editar Preset 3D
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setFreehandTool((prev) =>
                            prev === 'spline_draw' ? 'none' : 'spline_draw'
                          )
                        }
                        className={`px-2 py-0.5 rounded-full font-medium border cursor-pointer whitespace-nowrap ${
                          freehandTool === 'spline_draw'
                            ? 'bg-emerald-500 text-slate-950 border-emerald-300 font-bold'
                            : 'bg-[#121c2c] border-slate-700 text-emerald-300 hover:border-emerald-400/60'
                        }`}
                      >
                        ✏️ Spline
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setFreehandTool((prev) =>
                            prev === 'trim_brush' ? 'none' : 'trim_brush'
                          )
                        }
                        className={`px-2 py-0.5 rounded-full font-medium border cursor-pointer whitespace-nowrap ${
                          freehandTool === 'trim_brush'
                            ? 'bg-rose-500 text-white border-rose-300 font-bold'
                            : 'bg-[#121c2c] border-slate-700 text-rose-300 hover:border-rose-400/60'
                        }`}
                      >
                        ✂️ Podar
                      </button>
                      {((params.freehandSplinePts?.length ?? 0) >= 2 ||
                        (params.trimmedPruneSpheres?.length ?? 0) > 0) && (
                        <button
                          type="button"
                          onClick={() => {
                            setParams((prev) => ({
                              ...prev,
                              freehandSplinePts: [],
                              trimmedPruneSpheres: [],
                            }));
                            setFreehandTool('none');
                            showTempNotice('Spline y poda restablecidos');
                          }}
                          className="px-2 py-0.5 rounded-full font-medium bg-amber-950/80 hover:bg-amber-900 border border-amber-500/50 text-amber-200 cursor-pointer whitespace-nowrap"
                        >
                          🔄 Reset
                        </button>
                      )}
                    </>
                  ) : (
                    <>
                      {(
                        [
                          { id: 'sculpt_trunk', label: '🪵 Tronco' },
                          { id: 'sculpt_branch', label: '🌿 Rama' },
                          { id: 'sculpt_root', label: '🌱 Raíz' },
                          { id: 'wood_knot', label: '🪵 Nudo' },
                          { id: 'surface_sculpt', label: '🖌 Esculpir' },
                          { id: 'paint_detail', label: '✦ Subdividir' },
                          { id: 'sculpt_edit', label: '✋ Nodos' },
                        ] as const
                      ).map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() =>
                            activateSculptTool(freehandTool === t.id ? 'none' : t.id)
                          }
                          className={`px-2.5 py-0.5 rounded-full font-medium border cursor-pointer whitespace-nowrap ${
                            freehandTool === t.id
                              ? 'bg-amber-400 text-slate-950 border-amber-200 font-bold'
                              : 'bg-[#121c2c] border-slate-700 text-amber-200 hover:border-amber-400/60'
                          }`}
                        >
                          {t.label}
                        </button>
                      ))}
                      {freehandTool === 'sculpt_edit' && (
                        <button
                          type="button"
                          onClick={() => setSculptFocusActiveLimb((prev) => !prev)}
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border cursor-pointer whitespace-nowrap transition-all shadow-sm ${
                            sculptFocusActiveLimb
                              ? 'bg-violet-600 text-white border-violet-400'
                              : 'bg-[#0f172a] text-slate-300 border-slate-600 hover:border-violet-400'
                          }`}
                          title={
                            sculptFocusActiveLimb
                              ? 'Modo Foco: Solo rama activa (haz clic en cualquier rama para activarla)'
                              : 'Modo Completo: Ver puntos de todas las ramas a la vez'
                          }
                        >
                          {sculptFocusActiveLimb ? '🎯 Solo rama activa' : '🌐 Ver todas'}
                        </button>
                      )}
                    </>
                  )}
                </>
              )}

              {activePhase === 'anatomy' && (
                <>
                  <button
                    type="button"
                    onClick={randomizeSeed}
                    className="px-2 py-0.5 rounded-full bg-slate-800/90 hover:bg-slate-700 text-emerald-300 border border-slate-700 font-mono cursor-pointer whitespace-nowrap"
                    title="Variar semilla aleatoria"
                  >
                    🎲 #{params.seed}
                  </button>
                  <button
                    type="button"
                    onClick={() => updateParam('showRoots', !params.showRoots)}
                    className={`px-2 py-0.5 rounded-full font-medium border cursor-pointer whitespace-nowrap ${
                      params.showRoots
                        ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200 font-semibold'
                        : 'bg-[#121c2c] border-slate-700 text-slate-300'
                    }`}
                  >
                    🌱 Raíces {params.showRoots ? 'ON' : 'OFF'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLibrarySubTab('parts');
                      selectPhase('library');
                    }}
                    className="px-2.5 py-0.5 rounded-full bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/50 text-amber-200 font-semibold cursor-pointer whitespace-nowrap"
                  >
                    🧩 Partes ({unifiedParts.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setProceduralBranchPickMode((v) => !v)}
                    className={`px-2.5 py-0.5 rounded-full font-semibold border cursor-pointer whitespace-nowrap ${
                      proceduralBranchPickMode
                        ? 'bg-amber-400 text-slate-950 border-amber-200'
                        : 'bg-[#121c2c] border-slate-700 text-amber-200 hover:border-amber-400/60'
                    }`}
                    title="Activa este selector y haz clic en una rama del 3D para seleccionarla y poder eliminarla o editarla"
                  >
                    {proceduralBranchPickMode ? '🎯 Clic en rama…' : '🎯 Elegir Rama'}
                  </button>
                  <span className="px-2 py-0.5 text-[10px] text-slate-400 hidden md:inline whitespace-nowrap">
                    💡 Clic en tronco, copa o raíz en el 3D para sustituir o eliminar
                  </span>
                </>
              )}

              {activePhase === 'leaves' && (
                <>
                  <button
                    type="button"
                    onClick={() => viewportRef.current?.setCameraPreset('overview')}
                    className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/50 text-emerald-200 font-semibold cursor-pointer whitespace-nowrap"
                  >
                    🎯 Encuadrar
                  </button>
                  {params.customLeaf ? (
                    <>
                      <span className="px-2.5 py-0.5 rounded-full bg-lime-500/20 border border-lime-400/50 text-lime-200 font-semibold whitespace-nowrap">
                        🍃 {params.customLeaf.name}
                      </span>
                      <button
                        type="button"
                        onClick={handleClearCustomLeaf}
                        className="px-2 py-0.5 rounded-full bg-rose-950/85 hover:bg-rose-800 border border-rose-500/45 text-rose-200 font-medium cursor-pointer whitespace-nowrap"
                      >
                        ✕ Quitar Hoja
                      </button>
                    </>
                  ) : (
                    <span className="px-2 py-0.5 text-[10px] text-slate-300 whitespace-nowrap">
                      Diseña la silueta y pulsa «Aplicar» en el panel
                    </span>
                  )}
                </>
              )}

              {activePhase === 'vines' && (
                <>
                  <button
                    type="button"
                    onClick={() => setFreehandTool('none')}
                    className={`px-2 py-0.5 rounded-full font-medium border cursor-pointer whitespace-nowrap ${
                      freehandTool === 'none'
                        ? 'bg-sky-500/25 border-sky-400 text-sky-100 font-semibold'
                        : 'bg-[#121c2c] border-slate-700 text-slate-300 hover:text-white'
                    }`}
                  >
                    🖱️ Cámara
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !params.vineEnabled;
                      updateParam('vineEnabled', next);
                      showTempNotice(
                        next
                          ? 'Lianas y trepadoras con física activadas'
                          : 'Lianas desactivadas'
                      );
                    }}
                    className={`px-2.5 py-0.5 rounded-full font-medium border cursor-pointer whitespace-nowrap ${
                      params.vineEnabled
                        ? 'bg-lime-500/30 border-lime-400 text-lime-100 font-semibold'
                        : 'bg-[#121c2c] border-slate-700 text-lime-300 hover:border-lime-400/60'
                    }`}
                  >
                    🌿 Lianas {params.vineEnabled ? 'ON' : 'OFF'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !(params.ivyConfig?.enabled ?? false);
                      updateIvyConfig({ enabled: next });
                      if (!next && freehandTool === 'ivy_seed') {
                        setFreehandTool('none');
                      }
                      showTempNotice(
                        next
                          ? 'Enredadera 3D activada sobre la malla'
                          : 'Enredadera 3D desactivada'
                      );
                    }}
                    className={`px-2.5 py-0.5 rounded-full font-medium border cursor-pointer whitespace-nowrap ${
                      params.ivyConfig?.enabled
                        ? 'bg-emerald-500/35 border-emerald-400 text-emerald-100 font-semibold'
                        : 'bg-[#121c2c] border-slate-700 text-emerald-300 hover:border-emerald-400/60'
                    }`}
                  >
                    🪴 Hiedra {params.ivyConfig?.enabled ? 'ON' : 'OFF'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!params.ivyConfig?.enabled) {
                        updateIvyConfig({ enabled: true });
                      }
                      setFreehandTool((prev) => (prev === 'ivy_seed' ? 'none' : 'ivy_seed'));
                    }}
                    className={`px-2.5 py-0.5 rounded-full font-medium border cursor-pointer whitespace-nowrap ${
                      freehandTool === 'ivy_seed'
                        ? 'bg-lime-500 text-slate-950 border-lime-300 font-bold'
                        : 'bg-[#121c2c] border-slate-700 text-lime-300 hover:border-lime-400/60'
                    }`}
                  >
                    🌱 Sembrar Clic
                  </button>
                  {(params.ivyConfig?.seedPoints?.length ?? 0) > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        updateIvyConfig({ seedPoints: [] });
                        showTempNotice('Semillas manuales de hiedra limpiadas');
                      }}
                      className="px-2 py-0.5 rounded-full font-medium bg-lime-950/80 hover:bg-lime-900 border border-lime-500/50 text-lime-200 cursor-pointer whitespace-nowrap"
                    >
                      🌱×{params.ivyConfig?.seedPoints?.length} ✕
                    </button>
                  )}
                </>
              )}

              {activePhase === 'shaders' && (
                <>
                  <button
                    type="button"
                    onClick={randomizePolychromeMottledStyle}
                    className="px-2.5 py-0.5 rounded-full bg-gradient-to-r from-fuchsia-600/85 to-emerald-600/85 hover:from-fuchsia-500 hover:to-emerald-500 text-white font-semibold cursor-pointer whitespace-nowrap"
                  >
                    🎲 Mezclar 5 Colores
                  </button>
                  <button
                    type="button"
                    onClick={() => updateParam('multiColorEnabled', !params.multiColorEnabled)}
                    className={`px-2.5 py-0.5 rounded-full font-medium border cursor-pointer whitespace-nowrap ${
                      params.multiColorEnabled
                        ? 'bg-cyan-500/25 border-cyan-400 text-cyan-100 font-semibold'
                        : 'bg-[#121c2c] border-slate-700 text-slate-300'
                    }`}
                  >
                    🌈 Multicolor {params.multiColorEnabled ? 'ON' : 'OFF'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateQuality(
                        'viewportMode',
                        quality.viewportMode === 'wireframe' ? 'lit' : 'wireframe'
                      )
                    }
                    className={`px-2.5 py-0.5 rounded-full font-medium border cursor-pointer whitespace-nowrap ${
                      quality.viewportMode === 'wireframe'
                        ? 'bg-amber-500/25 border-amber-400 text-amber-200 font-semibold'
                        : 'bg-[#121c2c] border-slate-700 text-slate-300'
                    }`}
                  >
                    🔲 {quality.viewportMode === 'wireframe' ? 'Sólido' : 'Alambre'}
                  </button>
                </>
              )}

              {activePhase === 'scene' && (
                <>
                  {(
                    [
                      { id: 'temperate_forest', label: '🌲 Bosque' },
                      { id: 'golden_desert', label: '🏜️ Desierto' },
                      { id: 'alpine_mountains', label: '🏔️ Montañas' },
                      { id: 'coral_seabed', label: '🌊 Fondo Mar' },
                      { id: 'none', label: '🎨 Sólido' },
                    ] as { id: HdriEnvironmentId; label: string }[]
                  ).map((hBtn) => {
                    const activeHdri = (quality.hdriEnvironment || 'none') === hBtn.id;
                    return (
                      <button
                        key={hBtn.id}
                        type="button"
                        onClick={() => applyHdriEnvironment(hBtn.id, false)}
                        className={`px-2 py-0.5 rounded-full font-medium border cursor-pointer whitespace-nowrap ${
                          activeHdri
                            ? 'bg-emerald-500/30 border-emerald-400 text-emerald-100 font-semibold'
                            : 'bg-[#121c2c] border-slate-700 text-slate-300 hover:border-emerald-400/50'
                        }`}
                      >
                        {hBtn.label}
                      </button>
                    );
                  })}
                  <span className="text-slate-700">|</span>
                  {(
                    [
                      { id: 'overview', label: 'Perspectiva' },
                      { id: 'front', label: 'Frontal' },
                      { id: 'top', label: 'Planta' },
                    ] as { id: CameraPreset; label: string }[]
                  ).map((cam) => (
                    <button
                      key={cam.id}
                      type="button"
                      onClick={() => viewportRef.current?.setCameraPreset(cam.id)}
                      className="px-2 py-0.5 rounded-full bg-[#121c2c] hover:bg-emerald-500/20 border border-slate-700 hover:border-emerald-400/50 text-slate-200 hover:text-emerald-200 cursor-pointer whitespace-nowrap"
                    >
                      {cam.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      updateQuality('shadowsEnabled', !(quality.shadowsEnabled ?? true))
                    }
                    className={`px-2 py-0.5 rounded-full font-medium border cursor-pointer whitespace-nowrap ${
                      quality.shadowsEnabled ?? true
                        ? 'bg-amber-500/25 border-amber-400 text-amber-100 font-semibold'
                        : 'bg-[#121c2c] border-slate-700 text-slate-400'
                    }`}
                  >
                    🌓 Sombras {quality.shadowsEnabled ?? true ? 'ON' : 'OFF'}
                  </button>
                  <button
                    type="button"
                    onClick={() => updateQuality('showCompassSolar', !quality.showCompassSolar)}
                    className={`px-2 py-0.5 rounded-full font-medium border cursor-pointer whitespace-nowrap ${
                      quality.showCompassSolar
                        ? 'bg-yellow-500/25 border-yellow-400 text-yellow-100 font-semibold'
                        : 'bg-[#121c2c] border-slate-700 text-slate-400'
                    }`}
                  >
                    ☀️ Sol 3D {quality.showCompassSolar ? 'ON' : 'OFF'}
                  </button>
                  <button
                    type="button"
                    onClick={() => updateQuality('showGrid', !quality.showGrid)}
                    className={`px-2 py-0.5 rounded-full font-medium border cursor-pointer whitespace-nowrap ${
                      quality.showGrid
                        ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200 font-semibold'
                        : 'bg-[#121c2c] border-slate-700 text-slate-400'
                    }`}
                  >
                    Rejilla
                  </button>
                  <button
                    type="button"
                    onClick={() => updateParam('windEnabled', !params.windEnabled)}
                    className={`px-2 py-0.5 rounded-full font-medium border cursor-pointer whitespace-nowrap ${
                      params.windEnabled
                        ? 'bg-cyan-500/25 border-cyan-400 text-cyan-100 font-semibold'
                        : 'bg-[#121c2c] border-slate-700 text-slate-400'
                    }`}
                  >
                    🌬️ Viento
                  </button>
                </>
              )}

              {activePhase === 'library' && (
                <>
                  <button
                    type="button"
                    onClick={handleSaveNewLocalModel}
                    className="px-2.5 py-0.5 rounded-full bg-emerald-500/25 hover:bg-emerald-500/40 border border-emerald-400/60 text-emerald-100 font-semibold cursor-pointer whitespace-nowrap"
                  >
                    💾 Guardar Modelo
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadEntireLibraryJson(savedModels)}
                    className="px-2 py-0.5 rounded-full bg-[#121c2c] hover:bg-slate-800 border border-slate-700 text-slate-200 cursor-pointer whitespace-nowrap"
                  >
                    📤 Exportar JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-2 py-0.5 rounded-full bg-[#121c2c] hover:bg-slate-800 border border-slate-700 text-sky-200 cursor-pointer whitespace-nowrap"
                  >
                    📥 Importar JSON
                  </button>
                  <button
                    type="button"
                    onClick={handleClearCache}
                    className="px-2 py-0.5 rounded-full bg-[#121c2c] hover:bg-rose-950/70 border border-slate-700 hover:border-rose-500/50 text-slate-300 hover:text-rose-200 cursor-pointer whitespace-nowrap"
                  >
                    🗑️ Limpiar Caché
                  </button>
                </>
              )}
            </div>
          </div>
          )}

          {!isCaptureMode && saveNotice && (
            <div className="pointer-events-none absolute bottom-3 left-3 z-35">
              <div className="px-3 py-1.5 rounded-lg bg-emerald-950/95 border border-emerald-500/60 text-emerald-200 text-xs flex items-center gap-1.5 font-medium shadow-xl">
                <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>{saveNotice}</span>
              </div>
            </div>
          )}

          {/* Floating Selected Part / Branch Action Pill with Delete button */}
          {(() => {
            const activeLimb =
              params.engine === 'custom_sculpt' && selectedSculptLimbId
                ? params.sculptTree?.limbs?.find((l) => l.id === selectedSculptLimbId) || null
                : null;
            if (!highlightedPart && !selectedProceduralBranchId && !activeLimb) return null;

            const selLabel = activeLimb
              ? activeLimb.kind === 'trunk'
                ? 'Tronco 3D seleccionado'
                : activeLimb.kind === 'root'
                ? 'Raíz 3D seleccionada'
                : activeLimb.kind === 'branch'
                ? `Rama Nv.${activeLimb.level} seleccionada`
                : `Ramita Nv.${activeLimb.level} seleccionada`
              : selectedProceduralBranchId
              ? `Rama seleccionada (${selectedProceduralBranchId})`
              : highlightedPart === 'canopy'
              ? 'Copa / Hojas seleccionadas'
              : highlightedPart === 'trunk'
              ? 'Tronco / Tallo seleccionado'
              : highlightedPart === 'roots'
              ? 'Raíces / Base seleccionadas'
              : 'Base de Ecosistema 3D seleccionada';

            return (
              <div className="pointer-events-auto absolute bottom-3 left-1/2 -translate-x-1/2 z-30 bg-[#0d1522]/95 backdrop-blur-md border border-rose-500/60 rounded-full px-3 py-1.5 shadow-2xl flex items-center gap-2.5 text-[11px]">
                <span className="w-2 h-2 rounded-full bg-rose-400 animate-pulse shrink-0" />
                <span className="font-semibold text-slate-100 whitespace-nowrap">{selLabel}</span>
                <button
                  type="button"
                  onClick={() => handleDeleteSelectedPart()}
                  className="px-2.5 py-0.5 rounded-full bg-red-600 hover:bg-red-500 text-white font-bold border border-red-400/70 cursor-pointer whitespace-nowrap transition-colors"
                  title="Eliminar parte seleccionada (Supr / Delete)"
                >
                  🗑️ Eliminar [Supr]
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setHighlightedPart(null);
                    setSelectedProceduralBranchId(null);
                    setSelectedSculptLimbId(null);
                  }}
                  className="px-1.5 py-0.5 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-600 cursor-pointer text-[10px]"
                  title="Deseleccionar (Esc)"
                >
                  ✕
                </button>
              </div>
            );
          })()}

          {isCanvasBlank && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center z-20">
              <div className="pointer-events-auto bg-[#0b1320]/90 backdrop-blur-md border border-slate-700/80 rounded-xl px-4 py-3 shadow-2xl flex flex-col items-center gap-2 text-center">
                <div className="text-xs font-semibold text-slate-200">
                  Lienzo 3D vacío
                </div>
                <div className="text-[10px] text-slate-400 max-w-[240px]">
                  Elige cualquier especie del catálogo, ajusta un parámetro o restaura el modelo anterior.
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={handleStartSculptFromScratch}
                    className="px-2.5 py-1 rounded bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[10px] font-bold cursor-pointer"
                  >
                    ✨ Diseñar Árbol Desde Cero
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsCanvasBlank(false)}
                    className="px-2.5 py-1 rounded bg-emerald-500/25 hover:bg-emerald-500/35 border border-emerald-400/60 text-emerald-200 text-[10px] font-semibold cursor-pointer"
                  >
                    🌳 Restaurar Especie
                  </button>
                  {historyMeta.canUndo && (
                    <button
                      type="button"
                      onClick={handleUndo}
                      className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 text-[10px] font-medium cursor-pointer"
                    >
                      ↩️ Deshacer
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {freehandTool.startsWith('sculpt_') && (
            <div className="pointer-events-none absolute bottom-14 left-3 z-25 bg-[#0b1320]/90 backdrop-blur-md border border-emerald-500/45 rounded-lg px-3 py-1.5 shadow-lg text-[10px] text-slate-200 flex items-center gap-2">
              <span className="font-bold text-emerald-300">
                {freehandTool === 'sculpt_trunk'
                  ? '🪵 Arrastra desde el suelo hacia arriba para dibujar el tronco'
                  : freehandTool === 'sculpt_branch'
                  ? '🌿 Arrastra desde cualquier tronco o rama para sacar ramas o ramitas'
                  : freehandTool === 'sculpt_root'
                  ? '🌱 Arrastra desde la base del tronco hacia afuera para dibujar una raíz'
                  : '✋ Haz clic en una rama y arrastra sus nodos numerados para deformar en 3D'}
              </span>
              <span className="text-slate-600">|</span>
              <span className="text-amber-300 font-semibold">[Espacio] = Rotar Cámara 3D</span>
            </div>
          )}

          {/* Floating Right-Docked Visual Part Replacement Window (Opens when clicking any 3D part!) */}
          {highlightedPart && (() => {
            const curEl = inferDefaultCustomElement(params);
            const subTabs: Array<{ cat: UnifiedPartCategory; label: string }> =
              highlightedPart === 'canopy'
                ? [
                    { cat: 'canopy', label: '🌿 Copas / Flores' },
                    { cat: 'leaf', label: '🍃 Hojas' },
                    { cat: 'tip', label: '✨ Puntas' },
                    { cat: 'shader', label: '🎨 Shaders' },
                  ]
                : highlightedPart === 'trunk'
                ? [
                    { cat: 'stem', label: '🌳 Tallos / Troncos' },
                    { cat: 'surface', label: '🌵 Superficies' },
                    { cat: 'bark', label: '🪵 Cortezas' },
                  ]
                : [
                    { cat: 'hanging', label: '🍃 Colgantes' },
                    { cat: 'basal', label: '🌱 Base / Raíz' },
                  ];

            const activeCat = subTabs.some((t) => t.cat === swapperSubCat)
              ? swapperSubCat
              : subTabs[0].cat;

            const qNorm = swapperQuery.trim().toLowerCase();
            const matchingParts = unifiedParts.filter(
              (pItem) =>
                pItem.category === activeCat &&
                (!qNorm ||
                  pItem.name.toLowerCase().includes(qNorm) ||
                  (pItem.subGroup || '').toLowerCase().includes(qNorm))
            );

            const isPartCurrentlyActive = (pItem: UnifiedPartEntry): boolean => {
              if (pItem.category === 'canopy') {
                return curEl.canopyElement === pItem.customElementPatch?.canopyElement;
              }
              if (pItem.category === 'stem') {
                return curEl.stemStructure === pItem.customElementPatch?.stemStructure;
              }
              if (pItem.category === 'surface') {
                return curEl.surfaceElement === pItem.customElementPatch?.surfaceElement;
              }
              if (pItem.category === 'hanging') {
                return curEl.hangingElement === pItem.customElementPatch?.hangingElement;
              }
              if (pItem.category === 'tip') {
                return curEl.synthesizedTipPrimitive === pItem.customElementPatch?.synthesizedTipPrimitive;
              }
              if (pItem.category === 'basal') {
                return curEl.synthesizedBasalFoliage === pItem.customElementPatch?.synthesizedBasalFoliage;
              }
              if (pItem.category === 'bark') {
                return params.barkType === pItem.barkType;
              }
              if (pItem.category === 'shader') {
                return params.tonalMode === pItem.tonalMode;
              }
              if (pItem.category === 'leaf') {
                return Boolean(
                  params.customLeaf &&
                    pItem.customLeafDesign &&
                    params.customLeaf.id === pItem.customLeafDesign.id
                );
              }
              return false;
            };

            const grouped = new Map<string, UnifiedPartEntry[]>();
            for (const item of matchingParts) {
              const gName = item.subGroup || 'General';
              if (!grouped.has(gName)) grouped.set(gName, []);
              grouped.get(gName)!.push(item);
            }

            return (
              <div
                ref={swapperPanelRef}
                style={
                  swapperPos
                    ? { left: `${swapperPos.x}px`, top: `${swapperPos.y}px` }
                    : { top: '52px', right: '12px' }
                }
                className="absolute w-76 h-[min(78%,560px)] max-h-[calc(100%-56px)] bg-[#0b1320]/95 backdrop-blur-md border-2 border-rose-500/80 rounded-xl shadow-2xl z-30 pointer-events-auto flex flex-col overflow-hidden"
              >
                {/* Draggable Header */}
                <div
                  onPointerDown={(e) => {
                    if ((e.target as HTMLElement).closest('button')) return;
                    const mainEl = mainViewportRef.current;
                    const panelEl = swapperPanelRef.current;
                    if (!mainEl || !panelEl) return;
                    e.preventDefault();
                    const mainRect = mainEl.getBoundingClientRect();
                    const panelRect = panelEl.getBoundingClientRect();
                    const startX = e.clientX;
                    const startY = e.clientY;
                    const startLeft = panelRect.left - mainRect.left;
                    const startTop = panelRect.top - mainRect.top;
                    const panelW = panelRect.width || 304;

                    const onMove = (mv: PointerEvent) => {
                      const nextX = Math.round(
                        Math.max(
                          8,
                          Math.min(
                            Math.max(8, mainRect.width - panelW - 8),
                            startLeft + (mv.clientX - startX)
                          )
                        )
                      );
                      const nextY = Math.round(
                        Math.max(
                          8,
                          Math.min(
                            Math.max(8, mainRect.height - 80),
                            startTop + (mv.clientY - startY)
                          )
                        )
                      );
                      setSwapperPos({ x: nextX, y: nextY });
                    };
                    const onUp = () => {
                      window.removeEventListener('pointermove', onMove);
                      window.removeEventListener('pointerup', onUp);
                    };
                    window.addEventListener('pointermove', onMove);
                    window.addEventListener('pointerup', onUp);
                  }}
                  title="Arrastra desde aquí para mover esta ventana"
                  className="px-3 py-2 bg-[#131f31] border-b border-slate-800 flex items-center justify-between gap-2 cursor-grab active:cursor-grabbing select-none"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-slate-400 text-xs leading-none shrink-0">⋮⋮</span>
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse shrink-0" />
                    <span className="text-[11px] font-bold text-rose-200 truncate">
                      Sustituir:{' '}
                      {highlightedPart === 'canopy'
                        ? 'Copa / Flor'
                        : highlightedPart === 'trunk'
                        ? 'Tronco / Tallo'
                        : 'Raíces / Base'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {swapperPos && (
                      <button
                        type="button"
                        onClick={() => setSwapperPos(null)}
                        title="Volver a la esquina derecha"
                        className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[10px] text-slate-300 border border-slate-600 cursor-pointer"
                      >
                        ↺
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDeleteSelectedPart()}
                      className="px-2 py-0.5 rounded bg-red-600/90 hover:bg-red-500 text-[10px] font-bold text-white border border-red-400/60 cursor-pointer"
                      title="Eliminar esta parte de la especie (Supr · reversible con Ctrl+Z)"
                    >
                      🗑️ Eliminar
                    </button>
                    <button
                      type="button"
                      onClick={() => setHighlightedPart(null)}
                      className="px-2 py-0.5 rounded bg-rose-950/80 hover:bg-rose-800 text-[10px] text-rose-200 border border-rose-500/40 cursor-pointer"
                      title="Cerrar selector visual (o pulsa en el fondo)"
                    >
                      Cerrar ✕
                    </button>
                  </div>
                </div>

                {/* Sub-category tabs + quick Search */}
                <div className="p-2 bg-[#0e1726] border-b border-slate-800/90 space-y-1.5">
                  <div className="grid grid-cols-3 gap-1">
                    {subTabs.map((tab) => (
                      <button
                        key={tab.cat}
                        type="button"
                        onClick={() => setSwapperSubCat(tab.cat)}
                        className={`px-1.5 py-1 rounded text-[10px] font-semibold cursor-pointer truncate border transition-colors ${
                          activeCat === tab.cat
                            ? 'bg-rose-500/25 border-rose-400 text-rose-200'
                            : 'bg-[#142033] border-slate-700/80 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    value={swapperQuery}
                    onChange={(e) => setSwapperQuery(e.target.value)}
                    placeholder={`Buscar en ${subTabs.find((t) => t.cat === activeCat)?.label || 'partes'} (${matchingParts.length})...`}
                    className="w-full bg-[#090f18] border border-slate-700 rounded px-2 py-1 text-[10px] text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-rose-400"
                  />
                </div>

                {/* Scrollable Visual 3D Part Grid grouped by Subtype */}
                <div className="flex-1 overflow-y-auto studio-scroll p-2 space-y-2.5">
                  {Array.from(grouped.entries()).map(([groupTitle, items]) => (
                    <div key={groupTitle} className="space-y-1.5">
                      <div className="px-1.5 py-0.5 rounded bg-[#152236] text-[10px] font-semibold text-amber-200 flex items-center justify-between">
                        <span className="truncate">{groupTitle}</span>
                        <span className="text-[9px] font-mono text-emerald-300">{items.length}</span>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {items.map((part) => {
                          const isActive = isPartCurrentlyActive(part);
                          return (
                            <div
                              key={part.id}
                              onClick={() => {
                                setParams((prev) =>
                                  applyUnifiedPartToTreeParams(
                                    prev,
                                    part,
                                    inferDefaultCustomElement(prev)
                                  )
                                );
                                showTempNotice(`Sustituida por "${part.name}"`);
                              }}
                              className={`relative rounded-lg border p-1.5 flex flex-col items-center gap-1 cursor-pointer transition-all ${
                                isActive
                                  ? 'bg-rose-950/40 border-rose-400 ring-1 ring-rose-400/60'
                                  : 'bg-[#131d2b] border-slate-800 hover:border-emerald-400/75 hover:bg-[#172436]'
                              }`}
                            >
                              {isActive && (
                                <span className="absolute top-1 right-1 z-10 px-1 py-0.2 rounded bg-rose-500 text-white text-[8px] font-bold">
                                  ✓ Activa
                                </span>
                              )}
                              <div className="w-full aspect-square rounded bg-[#253245] border border-slate-600/80 flex items-center justify-center overflow-hidden p-0.5">
                                {part.previewDataUrl ? (
                                  <img
                                    src={part.previewDataUrl}
                                    alt={part.name}
                                    className="w-full h-full object-contain"
                                    loading="lazy"
                                  />
                                ) : part.thumbKind ? (
                                  <PartVisualThumb
                                    kind={part.thumbKind}
                                    value={part.thumbValue}
                                    colorTrunk={part.thumbKind === 'stem' ? part.palette.trunk || params.colorTrunk : params.colorTrunk || part.palette.trunk}
                                    colorMain={params.colorLeafMain || part.palette.main}
                                    colorTip={params.colorLeafTip || part.palette.tip}
                                    colorFlower={params.colorFlower || part.palette.flower}
                                    colorAccent={params.colorAccent || part.palette.accent}
                                    size={78}
                                  />
                                ) : (
                                  <div
                                    className="w-14 h-14 rounded-full border border-white/20 shadow-inner"
                                    style={{
                                      background: `radial-gradient(circle at 30% 30%, ${part.palette.tip} 0%, ${part.palette.main} 45%, ${part.palette.flower} 75%, ${part.palette.accent} 100%)`,
                                    }}
                                  />
                                )}
                              </div>
                              <div className="w-full text-center font-semibold text-[10px] text-slate-100 leading-tight line-clamp-2">
                                {part.name}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}

          {/* Compact Telemetry Badge at Bottom-Right Corner */}
          {!isCaptureMode && (
          <div className="absolute bottom-2.5 right-3 pointer-events-none z-20">
            <div className="pointer-events-auto bg-[#0e151f] border border-slate-800/90 rounded-lg px-3 py-1.5 flex items-center gap-2 text-xs shadow-md">
              <span className="font-semibold text-slate-100">
                {activeAiDesignInfo
                  ? activeAiDesignInfo.name
                  : activeHybridInfo
                  ? activeHybridInfo.name
                  : currentSpecies.name}
              </span>
              <span className="text-slate-600">·</span>
              <span className="text-emerald-400 font-medium">
                {TONAL_SHADER_META[tonalModeNow].short}
              </span>
              <span className="text-slate-600">·</span>
              <span className="font-mono text-sky-400 tabular-nums">
                H {stats.treeHeightM}m × Ø {stats.crownDiameterM}m
              </span>
              <span className="text-slate-600">·</span>
              <span className="font-mono text-slate-300 tabular-nums">
                <button
                type="button"
                onClick={() => setIsOptimizerOpen(true)}
                title="Haga clic para optimizar y reducir polígonos de esta malla"
                className="hover:underline hover:text-emerald-300 transition-colors cursor-pointer flex items-center gap-1"
              >
                <Zap className="w-3 h-3 text-emerald-400" />
                <span>{stats.triangles.toLocaleString()} tris ({stats.vertices.toLocaleString()} verts)</span>
              </button>
              </span>
            </div>
          </div>
          )}
        </main>
          </>
        )}
      </div>

      {/* AI Image-to-3D Botanical Designer & Local AI Provider Configuration Modal */}
      {aiModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 flex items-center justify-center p-4"
          onClick={() => !aiLoading && setAiModalOpen(false)}
        >
          <div
            className="w-full max-w-xl bg-[#0f1723] border border-emerald-500/45 rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-[#131e2e] border-b border-slate-800 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-emerald-500/20 border border-emerald-400/50 flex items-center justify-center">
                  <Wand2 className="w-4 h-4 text-emerald-300" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-100">
                    Diseñador Botánico IA & Configuración de Motor (Local / Nube)
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    Motor activo:{' '}
                    <span className="text-emerald-300 font-semibold">
                      {AI_PROVIDER_META[aiProviderConfig.provider].label}
                    </span>
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setAiConfigTabOpen((prev) => !prev)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer border transition-colors ${
                    aiConfigTabOpen
                      ? 'bg-violet-500 text-slate-950 border-violet-400'
                      : 'bg-slate-800/90 hover:bg-slate-700 text-violet-200 border-violet-400/40'
                  }`}
                >
                  <HardDrive className="w-3.5 h-3.5" />
                  {aiConfigTabOpen ? 'Ver Subida de Imagen' : 'Configuración IA (Ollama / Local)'}
                </button>
                <button
                  onClick={() => !aiLoading && setAiModalOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                  title="Cerrar"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-4 space-y-3.5 overflow-y-auto studio-scroll">
              {/* PANEL DE CONFIGURACIÓN DE PROVEEDOR IA (Ollama, LM Studio, Llama.cpp, Offline, Nube) */}
              {aiConfigTabOpen && (
                <div className="bg-[#0b121c] border border-violet-500/45 rounded-xl p-3.5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-violet-300 flex items-center gap-1.5">
                      <HardDrive className="w-3.5 h-3.5 text-violet-400" />
                      Configuración de Motor IA (Ejecución en PC Local o Nube)
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-violet-500/20 text-violet-200 border border-violet-500/35">
                      Guardado en tu navegador
                    </span>
                  </div>

                  {/* Selector de Proveedor IA */}
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-slate-300 block">
                      1. Selecciona con qué IA quieres que funcione la aplicación:
                    </label>
                    <div className="grid grid-cols-1 gap-1.5">
                      {(Object.keys(AI_PROVIDER_META) as AiProviderId[]).map((provId) => {
                        const meta = AI_PROVIDER_META[provId];
                        const isSelected = aiProviderConfig.provider === provId;
                        return (
                          <button
                            key={provId}
                            type="button"
                            onClick={() => handleSelectAiProvider(provId)}
                            className={`w-full text-left p-2.5 rounded-lg border transition-all cursor-pointer flex items-start justify-between gap-2 ${
                              isSelected
                                ? 'bg-violet-950/60 border-violet-400 shadow-xs'
                                : 'bg-[#111926] border-slate-800 hover:border-slate-700'
                            }`}
                          >
                            <div className="space-y-0.5">
                              <div className="text-xs font-semibold text-slate-100 flex items-center gap-1.5">
                                <span
                                  className={`w-2 h-2 rounded-full ${
                                    isSelected ? 'bg-emerald-400' : 'bg-slate-600'
                                  }`}
                                />
                                {meta.label}
                              </div>
                              <p className="text-[10px] text-slate-400 leading-snug">
                                {meta.description}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Opciones específicas para motores locales (Ollama, LM Studio, Llama.cpp / LocalAI) */}
                  {(aiProviderConfig.provider === 'ollama' ||
                    aiProviderConfig.provider === 'lmstudio' ||
                    aiProviderConfig.provider === 'llamacpp_openai') && (
                    <div className="space-y-2.5 pt-2 border-t border-slate-800/90">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between">
                          <label className="text-[11px] font-medium text-slate-300">
                            2. URL del Servidor Local ({AI_PROVIDER_META[aiProviderConfig.provider].shortLabel}):
                          </label>
                          <button
                            type="button"
                            onClick={handleDetectLocalModels}
                            disabled={aiDetectStatus.loading}
                            className="px-2 py-0.5 rounded bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/50 text-emerald-200 text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
                          >
                            <RefreshCw
                              className={`w-3 h-3 ${aiDetectStatus.loading ? 'animate-spin' : ''}`}
                            />
                            Detectar Modelos en mi PC
                          </button>
                        </div>
                        <input
                          type="text"
                          value={aiProviderConfig.endpointUrl}
                          onChange={(e) => updateAiConfig({ endpointUrl: e.target.value })}
                          placeholder={AI_PROVIDER_META[aiProviderConfig.provider].defaultEndpoint}
                          className="w-full bg-[#131d2b] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-emerald-300 focus:outline-none focus:border-emerald-500"
                        />
                      </div>

                      {aiDetectStatus.message && (
                        <div
                          className={`px-2.5 py-1.5 rounded text-[11px] border flex items-center gap-1.5 ${
                            aiDetectStatus.ok
                              ? 'bg-emerald-950/60 border-emerald-500/50 text-emerald-200'
                              : 'bg-amber-950/60 border-amber-500/50 text-amber-200'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5 shrink-0" />
                          <span>{aiDetectStatus.message}</span>
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div className="space-y-1">
                          <label className="text-[11px] font-medium text-slate-300 block">
                            3. Modelos Sugeridos / Detectados:
                          </label>
                          <select
                            value={
                              (detectedLocalModels.length > 0
                                ? detectedLocalModels
                                : AI_PROVIDER_META[aiProviderConfig.provider].suggestedModels
                              ).includes(aiProviderConfig.modelName)
                                ? aiProviderConfig.modelName
                                : 'custom'
                            }
                            onChange={(e) => {
                              if (e.target.value !== 'custom') {
                                updateAiConfig({ modelName: e.target.value });
                              }
                            }}
                            className="w-full bg-[#131d2b] border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-200"
                          >
                            {(detectedLocalModels.length > 0
                              ? detectedLocalModels
                              : AI_PROVIDER_META[aiProviderConfig.provider].suggestedModels
                            ).map((mName) => (
                              <option key={mName} value={mName}>
                                {mName}
                              </option>
                            ))}
                            <option value="custom">Otro modelo personalizado...</option>
                          </select>
                        </div>

                        <div className="space-y-1">
                          <label className="text-[11px] font-medium text-slate-300 block">
                            Nombre exacto del modelo:
                          </label>
                          <input
                            type="text"
                            value={aiProviderConfig.modelName}
                            onChange={(e) => updateAiConfig({ modelName: e.target.value })}
                            placeholder="Ej: llama3.2-vision, llava, qwen2.5-vl..."
                            className="w-full bg-[#131d2b] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-slate-100 focus:outline-none focus:border-emerald-500"
                          />
                        </div>
                      </div>

                      <div className="text-[10px] text-slate-400 bg-[#111926] border border-slate-800 rounded p-2">
                        💡 {AI_PROVIDER_META[aiProviderConfig.provider].helpHint}
                      </div>
                    </div>
                  )}

                  {/* Temperatura y Fallback */}
                  <div className="pt-2 border-t border-slate-800/90 space-y-2">
                    <SliderControl
                      label="Temperatura Creativa del Modelo IA"
                      value={aiProviderConfig.temperature}
                      min={0.0}
                      max={1.0}
                      step={0.05}
                      onChange={(v) => updateAiConfig({ temperature: v })}
                    />

                    <label className="flex items-center justify-between text-xs text-slate-300 cursor-pointer pt-1">
                      <span>
                        Respaldo morfológico automático si el servidor local está apagado
                      </span>
                      <input
                        type="checkbox"
                        checked={aiProviderConfig.autoFallback}
                        onChange={(e) => updateAiConfig({ autoFallback: e.target.checked })}
                        className="accent-emerald-500 w-4 h-4"
                      />
                    </label>
                  </div>
                </div>
              )}

              {/* Gemini Text-to-3D Generator (no photo needed) */}
              <div className="rounded-xl border border-emerald-500/35 bg-[#0a1420] p-3 space-y-2 text-left">
                <label className="text-xs font-semibold text-emerald-300 block">
                  ✨ Crear cualquier especie por descripción (Gemini 2.5 Flash · Sin foto)
                </label>
                <textarea
                  rows={2}
                  value={textSpeciesPrompt}
                  onChange={(e) => setTextSpeciesPrompt(e.target.value)}
                  disabled={isGeneratingText || aiLoading}
                  placeholder='Ej: "Agave americana en floración amarilla con roseta azulada" o "Seta bioluminiscente azul con velo de encaje"'
                  className="w-full rounded-lg bg-[#070d15] border border-slate-700 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-400 resize-none"
                />
                <button
                  type="button"
                  disabled={isGeneratingText || aiLoading || !textSpeciesPrompt.trim()}
                  onClick={handleCreateFromText}
                  className="w-full rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-semibold text-xs py-2 transition cursor-pointer disabled:cursor-not-allowed flex items-center justify-center gap-1.5"
                >
                  {isGeneratingText
                    ? 'Diseñando especie y piezas 3D con Gemini...'
                    : '✨ Describir y Fabricar 3D con Gemini'}
                </button>
              </div>

              {/* Drag & Drop / Click File Zone */}
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const dropped = e.dataTransfer.files?.[0];
                  if (dropped) handleSelectAiImageFile(dropped);
                }}
                onClick={() => !aiLoading && aiFileInputRef.current?.click()}
                className="border-2 border-dashed border-slate-700 hover:border-emerald-400/70 rounded-xl bg-[#0a1019] p-4 transition-colors cursor-pointer flex flex-col items-center justify-center gap-2 text-center"
              >
                {aiPreparedImage ? (
                  <div className="flex items-center gap-3.5 w-full text-left">
                    <img
                      src={aiPreparedImage.previewDataUrl}
                      alt="Imagen subida"
                      className="w-24 h-24 rounded-lg object-cover border border-emerald-500/40 shrink-0 bg-slate-900"
                    />
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="text-xs font-semibold text-emerald-300">
                        Imagen lista para análisis botánico 3D
                      </div>
                      <p className="text-[11px] text-slate-400 leading-snug">
                        Se analizará con{' '}
                        <strong className="text-violet-300">
                          {AI_PROVIDER_META[aiProviderConfig.provider].shortLabel}
                          {aiProviderConfig.provider === 'ollama' ||
                          aiProviderConfig.provider === 'lmstudio' ||
                          aiProviderConfig.provider === 'llamacpp_openai'
                            ? ` (${aiProviderConfig.modelName})`
                            : ''}
                        </strong>
                        .
                      </p>
                      <span className="inline-block text-[11px] text-sky-400 underline">
                        Cambiar imagen o arrastrar otra...
                      </span>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="w-10 h-10 rounded-full bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center">
                      <ImagePlus className="w-5 h-5 text-emerald-300" />
                    </div>
                    <div className="text-xs font-semibold text-slate-200">
                      Haz clic para subir o arrastra aquí una imagen
                    </div>
                    <p className="text-[11px] text-slate-400 max-w-sm">
                      Admite fotos reales, láminas botánicas o bocetos de árboles, pinos, cactus, palmeras, musgos, setas, corales o algas (JPG, PNG, WEBP).
                    </p>
                  </>
                )}
              </div>

              {/* Interactive Step 1 Identification Card (Universal 2-Step Pipeline: Identify first -> Build 3D next) */}
              {aiPreparedImage && aiIdentification && (
                <div className="bg-[#08131d] border border-emerald-500/45 rounded-lg p-2.5 space-y-2 text-left">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="text-[10.5px] font-semibold text-emerald-300 flex items-center gap-1.5">
                      <span>
                        {aiIdentifying ? '⏳' : '✨'} Paso 1: Identificación Botánica Universal
                      </span>
                      {aiIdentification.providerUsed && !aiIdentifying && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/35 text-[9px] text-emerald-200 font-normal">
                          {aiIdentification.providerUsed}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={aiIdentifying || aiLoading}
                      onClick={() => void runStep1Identification(aiPreparedImage, aiUserNotes)}
                      className="px-2 py-0.5 rounded bg-emerald-500/20 hover:bg-emerald-500/35 disabled:opacity-50 border border-emerald-400/40 text-[10px] font-medium text-emerald-200 cursor-pointer"
                    >
                      {aiIdentifying ? 'Identificando...' : '🔄 Re-identificar'}
                    </button>
                  </div>

                  <div className="text-[11px] text-slate-200 bg-[#0d1826] border border-slate-700/80 rounded px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      Detectado:{' '}
                      <strong className="text-emerald-200">
                        {aiIdentification.speciesCommon}
                      </strong>{' '}
                      <span className="text-slate-400 italic">
                        ({aiIdentification.scientificName})
                      </span>{' '}
                      · {TRUNK_SHAPE_LABELS[aiIdentification.trunkShape]} ·{' '}
                      {CANOPY_TYPE_LABELS[aiIdentification.canopyType]}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[10.5px]">
                    <div>
                      <label className="text-[9.5px] text-slate-400 block mb-0.5">
                        Especie detectada (editable)
                      </label>
                      <input
                        type="text"
                        value={aiIdentification.speciesCommon}
                        onChange={(e) =>
                          setAiIdentification((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  speciesCommon: e.target.value,
                                  userEdited: true,
                                  providerUsed: 'Editado por usuario',
                                }
                              : prev
                          )
                        }
                        className="w-full bg-[#0d1522] border border-slate-700 rounded px-2 py-1 text-xs text-slate-100 focus:outline-none focus:border-emerald-400"
                      />
                    </div>
                    <div>
                      <label className="text-[9.5px] text-slate-400 block mb-0.5">
                        Reino botánico
                      </label>
                      <select
                        value={aiIdentification.kingdom}
                        onChange={(e) =>
                          setAiIdentification((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  kingdom: e.target.value as BotanicalKingdomId,
                                  userEdited: true,
                                  providerUsed: 'Editado por usuario',
                                }
                              : prev
                          )
                        }
                        className="w-full bg-[#0d1522] border border-slate-700 rounded px-2 py-1 text-xs text-slate-100 focus:outline-none focus:border-emerald-400"
                      >
                        {BOTANICAL_KINGDOM_LIST.map((k) => (
                          <option key={k.id} value={k.id}>
                            {k.icon} {k.shortLabel}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-[9.5px] text-slate-400 block mb-0.5">
                        Forma de tronco / tallo
                      </label>
                      <select
                        value={aiIdentification.trunkShape}
                        onChange={(e) =>
                          setAiIdentification((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  trunkShape: e.target.value as SpeciesIdentificationPass['trunkShape'],
                                  userEdited: true,
                                  providerUsed: 'Editado por usuario',
                                }
                              : prev
                          )
                        }
                        className="w-full bg-[#0d1522] border border-slate-700 rounded px-2 py-1 text-xs text-slate-100 focus:outline-none focus:border-emerald-400"
                      >
                        {Object.entries(TRUNK_SHAPE_LABELS).map(([k, lbl]) => (
                          <option key={k} value={k}>
                            {lbl}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-[9.5px] text-slate-400 block mb-0.5">
                        Tipo de copa / flor
                      </label>
                      <select
                        value={aiIdentification.canopyType}
                        onChange={(e) =>
                          setAiIdentification((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  canopyType: e.target.value as SpeciesIdentificationPass['canopyType'],
                                  userEdited: true,
                                  providerUsed: 'Editado por usuario',
                                }
                              : prev
                          )
                        }
                        className="w-full bg-[#0d1522] border border-slate-700 rounded px-2 py-1 text-xs text-slate-100 focus:outline-none focus:border-emerald-400"
                      >
                        {Object.entries(CANOPY_TYPE_LABELS).map(([k, lbl]) => (
                          <option key={k} value={k}>
                            {lbl}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[10px]">
                    <span className="text-slate-400">Colores reales del sujeto:</span>
                    {(
                      [
                        ['trunk', 'Tronco'],
                        ['foliageOrPetals', 'Copa/Flor'],
                        ['accent', 'Acento'],
                      ] as const
                    ).map(([field, label]) => (
                      <label
                        key={field}
                        className="flex items-center gap-1 bg-[#0d1522] border border-slate-700 rounded px-1.5 py-0.5 cursor-pointer"
                      >
                        <input
                          type="color"
                          value={aiIdentification.trueColors[field]}
                          onChange={(e) =>
                            setAiIdentification((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    userEdited: true,
                                    providerUsed: 'Editado por usuario',
                                    trueColors: {
                                      ...prev.trueColors,
                                      [field]: e.target.value,
                                    },
                                  }
                                : prev
                            )
                          }
                          className="w-4 h-4 p-0 border-0 bg-transparent cursor-pointer"
                        />
                        <span className="text-slate-300">{label}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {/* Step 1 Visual Diagnostic Inspector: see EXACTLY what the 2D scanner extracted BEFORE sending to AI */}
              {aiPreparedImage && (
                <div className="bg-[#090f18] border border-cyan-500/35 rounded-lg p-2.5 space-y-2 text-left">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-cyan-300">
                      🔬 Diagnóstico Paso 1: Datos Extraídos de la Foto ({aiPreparedImage.scanResolution || 'HD'})
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        const diagPayload = {
                          scanResolution: aiPreparedImage.scanResolution,
                          foregroundCoveragePct: aiPreparedImage.foregroundCoveragePct,
                          stage1Classification: {
                            detectedKingdom: aiPreparedImage.detectedKingdom,
                            detectedSubfamily: aiPreparedImage.detectedSubfamily,
                            confidencePct: aiPreparedImage.detectedConfidencePct,
                            reason: aiPreparedImage.detectedKingdomReason,
                            activeKingdom:
                              aiSelectedKingdom === 'auto'
                                ? aiPreparedImage?.detectedKingdom || 'flower'
                                : aiSelectedKingdom,
                            activeSubfamily: aiSelectedSubfamily,
                          },
                          visionFeatures: aiPreparedImage.visionFeatures,
                          photoSculptSummary: {
                            aspectRatio: aiPreparedImage.photoSculptData.aspectRatio,
                            stemTopFrac: aiPreparedImage.photoSculptData.stemTopFrac,
                            maxBranchColumns: aiPreparedImage.photoSculptData.maxBranchColumns,
                            hasMultiBranchGaps: aiPreparedImage.photoSculptData.hasMultiBranchGaps,
                            isRadialLobes: aiPreparedImage.photoSculptData.isRadialLobes,
                            lobeCount: aiPreparedImage.photoSculptData.lobeCount,
                            slicesCount: aiPreparedImage.photoSculptData.slices.length,
                            colorGrid: `${aiPreparedImage.photoSculptData.colorGridW}x${aiPreparedImage.photoSculptData.colorGridH}`,
                          },
                        };
                        navigator.clipboard?.writeText(JSON.stringify(diagPayload, null, 2));
                      }}
                      className="px-2 py-0.5 rounded bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-[10px] font-medium text-cyan-200 cursor-pointer"
                    >
                      Copiar JSON
                    </button>
                  </div>

                  {/* Stage 1 Auto-Detection Banner */}
                  <div className="bg-emerald-950/35 border border-emerald-500/40 rounded-md px-2.5 py-1.5 flex flex-col gap-0.5">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-semibold text-emerald-200">
                        1º Detectado: {BOTANICAL_KINGDOM_CATALOG[aiPreparedImage.detectedKingdom].icon}{' '}
                        {BOTANICAL_KINGDOM_CATALOG[aiPreparedImage.detectedKingdom].label}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-[9px] font-mono text-emerald-200">
                        {aiPreparedImage.detectedConfidencePct}% confianza
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-300">
                      {aiPreparedImage.detectedKingdomReason}
                    </div>
                  </div>

                  {/* 3-Column Visual Comparison: Original vs Flood-Fill+32 Slices vs 32x32 Color Map */}
                  <div className="grid grid-cols-3 gap-2">
                    <div className="bg-[#0d1522] rounded p-1 border border-slate-800 text-center">
                      <img
                        src={aiPreparedImage.previewDataUrl}
                        alt="Original"
                        className="w-full h-24 object-contain rounded bg-slate-950"
                      />
                      <div className="text-[9px] text-slate-400 mt-1">Foto Original</div>
                    </div>
                    <div className="bg-[#0d1522] rounded p-1 border border-slate-800 text-center">
                      {aiPreparedImage.debugMaskDataUrl ? (
                        <img
                          src={aiPreparedImage.debugMaskDataUrl}
                          alt="Máscara Flood-Fill y 32 Cortes"
                          className="w-full h-24 object-contain rounded bg-slate-950"
                        />
                      ) : (
                        <div className="w-full h-24 flex items-center justify-center text-[10px] text-slate-500">N/A</div>
                      )}
                      <div className="text-[9px] text-emerald-300 mt-1">
                        Flood-Fill + {aiPreparedImage.photoSculptData.slices.length} Cortes
                      </div>
                    </div>
                    <div className="bg-[#0d1522] rounded p-1 border border-slate-800 text-center">
                      {aiPreparedImage.debugColorGridDataUrl ? (
                        <img
                          src={aiPreparedImage.debugColorGridDataUrl}
                          alt="Mapa cromático 32x32"
                          style={{ imageRendering: 'pixelated' }}
                          className="w-full h-24 object-contain rounded bg-slate-950"
                        />
                      ) : (
                        <div className="w-full h-24 flex items-center justify-center text-[10px] text-slate-500">N/A</div>
                      )}
                      <div className="text-[9px] text-amber-300 mt-1">
                        Color {aiPreparedImage.photoSculptData.colorGridW}×{aiPreparedImage.photoSculptData.colorGridH}
                      </div>
                    </div>
                  </div>

                  {/* Key Extracted Morphological Metrics */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[10px]">
                    <div className="bg-[#0e1726] px-2 py-1 rounded border border-slate-800">
                      <span className="text-slate-500 block">Arquetipo 2D</span>
                      <span className="text-slate-200 font-semibold truncate block">
                        {aiPreparedImage.visionFeatures.detectedArchetype}
                      </span>
                    </div>
                    <div className="bg-[#0e1726] px-2 py-1 rounded border border-slate-800">
                      <span className="text-slate-500 block">Sujeto / Fondo</span>
                      <span className="text-emerald-300 font-semibold">
                        {aiPreparedImage.foregroundCoveragePct ?? '?'}% primer plano
                      </span>
                    </div>
                    <div className="bg-[#0e1726] px-2 py-1 rounded border border-slate-800">
                      <span className="text-slate-500 block">Columnas / Ramas</span>
                      <span className="text-cyan-300 font-semibold">
                        {aiPreparedImage.photoSculptData.maxBranchColumns ?? 1} cols ·{' '}
                        {aiPreparedImage.photoSculptData.hasMultiBranchGaps ? 'Multi-rama' : 'Compacto'}
                      </span>
                    </div>
                    <div className="bg-[#0e1726] px-2 py-1 rounded border border-slate-800">
                      <span className="text-slate-500 block">Fin Tallo / Ratio</span>
                      <span className="text-amber-300 font-semibold">
                        {Math.round((aiPreparedImage.photoSculptData.stemTopFrac ?? 0.28) * 100)}% · H/W{' '}
                        {aiPreparedImage.photoSculptData.aspectRatio}
                      </span>
                    </div>
                  </div>

                  {/* 5 Extracted Palette Swatches */}
                  <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                    {(
                      [
                        ['Tronco', aiPreparedImage.visionFeatures.colorTrunk],
                        ['Principal', aiPreparedImage.visionFeatures.colorLeafMain],
                        ['Punta', aiPreparedImage.visionFeatures.colorLeafTip],
                        ['Flor', aiPreparedImage.visionFeatures.colorFlower],
                        ['Acento', aiPreparedImage.visionFeatures.colorAccent],
                      ] as const
                    ).map(([label, hex]) => (
                      <div
                        key={label}
                        className="flex items-center gap-1 bg-[#0e1726] border border-slate-800 rounded px-1.5 py-0.5"
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-sm border border-white/20 shrink-0"
                          style={{ backgroundColor: hex }}
                        />
                        <span className="text-slate-400">{label}:</span>
                        <span className="font-mono text-slate-200">{hex}</span>
                      </div>
                    ))}
                  </div>
                  <div className="text-[9px] text-slate-500 leading-snug">
                    Leyenda máscara: <span className="text-emerald-300">verde</span> = 1 bloque,{' '}
                    <span className="text-cyan-300">cian</span> = ramas separadas detectadas,{' '}
                    <span className="text-amber-300">amarillo</span> = corte tallo/copa.
                  </div>
                </div>
              )}

              {/* Direct Photo-to-3D Reconstruction vs Catalog Assembly Toggle */}
              <div className="bg-[#0a1019] border border-emerald-500/35 rounded-lg p-2.5 space-y-1.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
                  Modo de Generación 3D
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setAiDirectPhotoSculpt(true)}
                    className={`px-2 py-1.5 rounded text-[11px] font-semibold border cursor-pointer transition-colors text-left ${
                      aiDirectPhotoSculpt
                        ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                        : 'bg-[#111926] border-slate-700 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    🎯 Modo Híbrido Fiel a Foto
                    <div className="text-[9px] font-normal text-slate-300/80 mt-0.5">
                      Anatomía IA + envolvente 32 cortes + color 32×32
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAiDirectPhotoSculpt(false)}
                    className={`px-2 py-1.5 rounded text-[11px] font-semibold border cursor-pointer transition-colors text-left ${
                      !aiDirectPhotoSculpt
                        ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                        : 'bg-[#111926] border-slate-700 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    🧩 Piezas del Catálogo IA
                    <div className="text-[9px] font-normal text-slate-300/80 mt-0.5">
                      Ensambla partes modulares existentes + shaders
                    </div>
                  </button>
                </div>
              </div>

              {/* TWO-STAGE HIERARCHICAL CLASSIFICATION: 1º REINO / TIPO PRINCIPAL -> 2º SUBTIPO / FAMILIA */}
              <div className="bg-[#0a1019] border border-violet-500/40 rounded-lg p-2.5 space-y-2.5">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-violet-300">
                      1º ¿De qué se trata la imagen? (Reino / Categoría Principal)
                    </div>
                    {aiPreparedImage && (
                      <span className="text-[9px] text-emerald-300 font-medium">
                        Pre-escaneo: {BOTANICAL_KINGDOM_CATALOG[aiPreparedImage.detectedKingdom].icon}{' '}
                        {BOTANICAL_KINGDOM_CATALOG[aiPreparedImage.detectedKingdom].shortLabel}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setAiSelectedKingdom('auto');
                      setAiSelectedSubfamily('auto');
                    }}
                    className={`w-full px-2.5 py-1.5 rounded-lg text-left border cursor-pointer transition-all flex items-center justify-between gap-2 ${
                      aiSelectedKingdom === 'auto'
                        ? 'bg-emerald-500/25 border-emerald-400 text-emerald-100 shadow-sm'
                        : 'bg-[#111927] border-slate-700/80 text-slate-300 hover:border-emerald-400/50'
                    }`}
                  >
                    <span className="text-xs font-semibold">
                      ✨ Automático (Detectar Especie con IA Visión)
                    </span>
                    {aiPreparedImage && (
                      <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-[9px] font-medium text-emerald-200 shrink-0">
                        Pre-escaneo: {BOTANICAL_KINGDOM_CATALOG[aiPreparedImage.detectedKingdom].icon}{' '}
                        {BOTANICAL_KINGDOM_CATALOG[aiPreparedImage.detectedKingdom].shortLabel}
                      </span>
                    )}
                  </button>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    {BOTANICAL_KINGDOM_LIST.map((kMeta) => {
                      const isSelected = aiSelectedKingdom === kMeta.id;
                      const isAutoDetected = aiPreparedImage?.detectedKingdom === kMeta.id;
                      return (
                        <button
                          key={kMeta.id}
                          type="button"
                          onClick={() => {
                            setAiSelectedKingdom(kMeta.id);
                            setAiSelectedSubfamily('auto');
                          }}
                          className={`px-2 py-1.5 rounded-lg text-left border cursor-pointer transition-all flex flex-col justify-between ${
                            isSelected
                              ? 'bg-violet-500/30 border-violet-400 text-violet-100 shadow-sm'
                              : 'bg-[#111927] border-slate-700/80 text-slate-300 hover:border-violet-400/50'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xs font-semibold truncate">
                              {kMeta.icon} {kMeta.shortLabel}
                            </span>
                            {isAutoDetected && (
                              <span className="px-1 py-0.2 rounded bg-emerald-500/25 border border-emerald-400/50 text-[8px] font-bold text-emerald-200 shrink-0">
                                AUTO
                              </span>
                            )}
                          </div>
                          <div className="text-[8.5px] text-slate-400 line-clamp-1 mt-0.5">
                            {kMeta.subfamilies.map((s) => s.label.split(' ')[0]).join(' · ')}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* STAGE 2: Subtypes strictly belonging to the selected Kingdom */}
                {aiSelectedKingdom === 'auto' ? (
                  <div className="pt-2 border-t border-slate-800/90 text-[10px] text-slate-300 bg-emerald-950/20 rounded-md px-2.5 py-2 border border-emerald-500/25">
                    La IA Visión analizará la fotografía libremente para identificar la especie exacta, reino y subtipo (puedes pulsar cualquier categoría arriba solo si deseas forzarla).
                  </div>
                ) : (
                  <div className="pt-2 border-t border-slate-800/90 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
                        2º Subtipo / Morfología dentro de «{BOTANICAL_KINGDOM_CATALOG[aiSelectedKingdom].label}»
                      </div>
                      <span className="text-[9px] text-slate-400">
                        Restringe tallos, copas y cortezas a este grupo
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => setAiSelectedSubfamily('auto')}
                        className={`px-2.5 py-1 rounded-md text-[10px] font-semibold border cursor-pointer transition-colors ${
                          aiSelectedSubfamily === 'auto'
                            ? 'bg-emerald-500/30 border-emerald-400 text-emerald-100'
                            : 'bg-[#121b2a] border-slate-700/80 text-slate-300 hover:border-emerald-400/50'
                        }`}
                      >
                        ✨ Auto dentro de {BOTANICAL_KINGDOM_CATALOG[aiSelectedKingdom].shortLabel}
                        {aiPreparedImage &&
                          aiPreparedImage.detectedKingdom === aiSelectedKingdom &&
                          aiPreparedImage.detectedSubfamily !== 'auto' && (
                            <span className="ml-1 text-emerald-300 font-normal">
                              (
                              {BOTANICAL_KINGDOM_CATALOG[aiSelectedKingdom].subfamilies.find(
                                (s) => s.id === aiPreparedImage.detectedSubfamily
                              )?.label || aiPreparedImage.detectedSubfamily}
                              )
                            </span>
                          )}
                      </button>

                      {BOTANICAL_KINGDOM_CATALOG[aiSelectedKingdom].subfamilies.map((sub) => {
                        const isSubSelected = aiSelectedSubfamily === sub.id;
                        return (
                          <button
                            key={sub.id}
                            type="button"
                            title={sub.description}
                            onClick={() => setAiSelectedSubfamily(sub.id)}
                            className={`px-2.5 py-1 rounded-md text-[10px] font-medium border cursor-pointer transition-colors ${
                              isSubSelected
                                ? 'bg-emerald-500/30 border-emerald-400 text-emerald-100 font-semibold'
                                : 'bg-[#121b2a] border-slate-700/80 text-slate-300 hover:border-emerald-400/50'
                            }`}
                          >
                            {sub.icon} {sub.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Optional Refinement Notes */}
              <div className="space-y-1">
                <label className="text-[11px] font-medium text-slate-300 block">
                  Indicaciones opcionales para el diseño 3D (opcional):
                </label>
                <textarea
                  value={aiUserNotes}
                  onChange={(e) => setAiUserNotes(e.target.value)}
                  disabled={aiLoading}
                  rows={2}
                  placeholder="Ej: haz el tronco más retorcido, enfatiza las flores rosas, o añade base de arrecife..."
                  className="w-full bg-[#0a1019] border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500 resize-none"
                />
              </div>

              {aiError && (
                <div className="p-2.5 rounded-lg bg-rose-950/60 border border-rose-500/50 text-rose-200 text-xs flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{aiError}</span>
                </div>
              )}
            </div>

            <div className="px-4 py-3 bg-[#131e2e] border-t border-slate-800 flex items-center justify-between gap-2">
              <button
                onClick={() => aiFileInputRef.current?.click()}
                disabled={aiLoading}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Upload className="w-3.5 h-3.5 text-sky-400" />
                Elegir Archivo
              </button>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => !aiLoading && setAiModalOpen(false)}
                  disabled={aiLoading}
                  className="px-3 py-1.5 rounded-lg text-slate-300 hover:bg-slate-800 text-xs font-medium cursor-pointer disabled:opacity-50"
                >
                  Cerrar
                </button>
                <button
                  onClick={handleRunAiPlantDesign}
                  disabled={!aiPreparedImage || aiLoading}
                  className="px-4 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed shadow-sm"
                >
                  {aiLoading ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Analizando con {AI_PROVIDER_META[aiProviderConfig.provider].shortLabel}...
                    </>
                  ) : (
                    <>
                      <Wand2 className="w-3.5 h-3.5" />
                      Diseñar 3D ({AI_PROVIDER_META[aiProviderConfig.provider].shortLabel})
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Hidden entry point for the parts catalog.
 * Open http://localhost:3000/?catalogRender=1 to render the 4-angle sheets.
 */
export default function App() {
  const catalogMode =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('catalogRender') === '1';
  return catalogMode ? <CatalogStudio /> : <StudioApp />;
}
