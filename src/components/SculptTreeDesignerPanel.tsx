import React, { useMemo, useState } from 'react';
import {
  BarkType,
  CustomSculptTreeConfig,
  EcosystemBaseType,
  SculptBaseContourProfile,
  SculptFruitType,
  SculptLeafShape,
  SculptLimbArchetype,
  SculptLimbNode,
  SculptRootStyle,
  SculptSeedType,
  SurfaceSculptMode,
  TonalShaderMode,
  VineFlowerType,
} from '../types/botany';
import { BARK_TYPE_META, CURATED_BARK_TYPES, TONAL_SHADER_META } from '../data/speciesCatalog';
import { EcosystemBaseSelector } from './EcosystemBaseSelector';
import { PartVisualThumb } from './BotanicalVisualThumb';
import { SculptContourPad } from './SculptContourPad';
import { FreehandToolMode } from './TreeViewport';
import { getBarkTextures } from '../engine/proceduralTextures';
import {
  SCULPT_FRUIT_TYPE_META,
  SCULPT_LEAF_SHAPE_META,
  SCULPT_ROOT_STYLE_META,
  SCULPT_SEED_TYPE_META,
} from '../engine/sculptTreeBuilder';

const LEAF_SHAPE_GROUPS: Array<{ id: 'palms' | 'broadleaf' | 'tropical' | 'conifers'; label: string }> = [
  { id: 'palms', label: '🌴 Palmeras y Frondas Tropicales' },
  { id: 'broadleaf', label: '🌳 Frondosas, Roble y Trepadoras' },
  { id: 'tropical', label: '🌿 Bambú, Helechos & Suculentas' },
  { id: 'conifers', label: '🌲 Coníferas (Acículas y Escamas)' },
];

function renderSculptLeafShapeOptgroups() {
  const keys = Object.keys(SCULPT_LEAF_SHAPE_META) as SculptLeafShape[];
  return LEAF_SHAPE_GROUPS.map((grp) => (
    <optgroup key={grp.id} label={grp.label}>
      {keys
        .filter((k) => SCULPT_LEAF_SHAPE_META[k].group === grp.id)
        .map((k) => (
          <option key={k} value={k}>
            {SCULPT_LEAF_SHAPE_META[k].label}
          </option>
        ))}
    </optgroup>
  ));
}
import { VINE_FLOWER_TYPE_META } from '../engine/vineBotanyPrimitives';

interface CompactSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  onChange: (val: number) => void;
}

const CompactSlider: React.FC<CompactSliderProps> = ({
  label,
  value,
  min,
  max,
  step,
  unit = '',
  onChange,
}) => (
  <div className="space-y-0.5">
    <div className="flex items-center justify-between text-[10px]">
      <span className="text-slate-300">{label}</span>
      <span className="font-mono text-emerald-300">
        {Number(value).toFixed(step < 0.05 ? 2 : step < 1 ? 2 : 0)}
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
      className="w-full accent-emerald-400 cursor-pointer h-1.5"
    />
  </div>
);

interface SculptTreeDesignerPanelProps {
  sculptConfig: CustomSculptTreeConfig;
  isActiveEngine: boolean;
  freehandTool: FreehandToolMode;
  onSetFreehandTool: (tool: FreehandToolMode) => void;
  selectedLimbId: string | null;
  onSelectLimb: (limbId: string | null) => void;
  focusActiveLimbOnly?: boolean;
  onToggleFocusMode?: (val: boolean) => void;
  sculptBrushRadius: number;
  onChangeBrushRadius: (r: number) => void;
  windEnabled: boolean;
  windStrength: number;
  windTurbulence: number;
  onChangeWindAnim: (patch: {
    windEnabled?: boolean;
    windStrength?: number;
    windTurbulence?: number;
  }) => void;
  onStartFromScratch: () => void;
  onLoadStarterTemplate: () => void;
  onLoadMegaTuleTemplate?: () => void;
  onConvertCurrentPreset: () => void;
  onUpdateConfig: (patch: Partial<CustomSculptTreeConfig>) => void;
  onUpdateLimb: (limbId: string, patch: Partial<SculptLimbNode>) => void;
  onDeleteLimb: (limbId: string) => void;
  onCreateTrunkFromContour?: (contour: SculptBaseContourProfile) => void;
  hasCustomLeafActive?: boolean;
  customLeafName?: string;
  onOpenLeafDesigner?: () => void;
  onClearCustomLeaf?: () => void;
  surfaceSculptMode?: SurfaceSculptMode;
  surfaceSculptRadius?: number;
  surfaceSculptFalloff?: number;
  surfaceSculptStrength?: number;
  onChangeSurfaceSculpt?: (patch: {
    mode?: SurfaceSculptMode;
    radius?: number;
    falloff?: number;
    strength?: number;
  }) => void;
  ecosystemBase?: EcosystemBaseType;
  ecosystemBaseScale?: number;
  showGroundDisk?: boolean;
  includeBaseInExport?: boolean;
  onChangeEcosystemBase?: (patch: {
    ecosystemBase?: EcosystemBaseType;
    ecosystemBaseScale?: number;
    showGroundDisk?: boolean;
    includeBaseInExport?: boolean;
  }) => void;
  barkNormalRelief?: number;
  onChangeTextureRelief?: (patch: { barkNormalRelief?: number; foliageNormalRelief?: number }) => void;
}

function getTonalShaderPreviewStyle(
  mode: TonalShaderMode,
  cMain: string,
  cTip: string,
  cFlow: string,
  cAccent: string
): React.CSSProperties {
  switch (mode) {
    case 'bioluminescent_abyss':
      return {
        background: `radial-gradient(circle at 50% 50%, ${cTip}, ${cMain} 55%, #07111e 100%)`,
        boxShadow: `inset 0 0 8px ${cTip}`,
      };
    case 'voronoi_cracked':
      return {
        background: `repeating-linear-gradient(60deg, ${cMain} 0 4px, #111827 4px 6px), repeating-linear-gradient(-60deg, ${cTip}88 0 4px, transparent 4px 6px)`,
        backgroundBlendMode: 'screen',
      };
    case 'iridescent_chitin':
      return {
        background: `linear-gradient(135deg, #22d3ee, #a855f7 45%, #ec4899 75%, ${cTip})`,
      };
    case 'translucent_jelly':
      return {
        background: `radial-gradient(circle at 30% 25%, #ffffffaa, ${cTip}bb 35%, ${cMain}aa 85%)`,
      };
    case 'tri_tone_xenogradient':
      return {
        background: `linear-gradient(0deg, ${cMain} 0%, ${cFlow} 50%, ${cTip} 100%)`,
      };
    case 'striated_banded':
      return {
        background: `repeating-linear-gradient(12deg, ${cMain} 0 4px, ${cTip} 4px 7px, ${cFlow} 7px 10px)`,
      };
    case 'cel_concept_art':
      return {
        background: `linear-gradient(135deg, ${cTip} 0 38%, ${cMain} 38% 76%, #0f172a 76% 100%)`,
      };
    case 'spectral_thermal':
      return {
        background: 'linear-gradient(135deg, #311068 0%, #c026d3 35%, #f97316 70%, #fde047 100%)',
      };
    case 'spotted_orchid_mottled':
    case 'freckled_polka_spots':
    case 'dalmatian_ink_splatter':
      return {
        backgroundColor: cMain,
        backgroundImage: `radial-gradient(${mode === 'dalmatian_ink_splatter' ? '#0f172a' : cFlow} 22%, transparent 25%), radial-gradient(${cTip} 18%, transparent 21%)`,
        backgroundSize: '12px 12px',
        backgroundPosition: '0 0, 6px 6px',
      };
    case 'jaguar_rosette_mottled':
      return {
        backgroundColor: cMain,
        backgroundImage: `radial-gradient(circle, ${cTip} 20%, #1e1b18 22% 40%, transparent 43%)`,
        backgroundSize: '14px 14px',
      };
    case 'zebra_tiger_stripes':
    case 'veined_vascular_rib':
    case 'caladium_neon_vein':
      return {
        background: `repeating-linear-gradient(125deg, ${cMain} 0 4px, ${cTip} 4px 6px, ${cFlow} 6px 9px)`,
      };
    case 'velvet_spore_dust':
    case 'cosmic_speckled_dust':
      return {
        background: `radial-gradient(circle at 30% 35%, ${cTip}cc, transparent 40%), radial-gradient(circle at 72% 68%, ${cFlow}cc, transparent 35%), ${cMain}`,
      };
    case 'phosphor_mycelial_rim':
      return {
        background: `radial-gradient(circle, #0b1220 45%, ${cTip} 95%)`,
      };
    case 'stained_glass_venation':
      return {
        background: `conic-gradient(from 30deg, ${cMain}, ${cTip}, ${cFlow}, ${cAccent}, ${cMain})`,
      };
    case 'marbled_polychrome_swirl':
    case 'rainbow_umbel_spectrum':
      return {
        background: `linear-gradient(120deg, ${cMain} 0%, ${cTip} 33%, ${cFlow} 66%, ${cAccent} 100%)`,
      };
    case 'picotee_rimmed_petal':
      return {
        background: `radial-gradient(circle, ${cMain} 48%, ${cFlow} 78%, ${cTip} 100%)`,
      };
    case 'iridescent_dragon_scales':
      return {
        background: `repeating-linear-gradient(135deg, ${cMain} 0 5px, ${cTip} 5px 8px), linear-gradient(90deg, #0ea5e955, #a855f755)`,
      };
    case 'chlorophyll_variegated':
      return {
        background: `linear-gradient(115deg, ${cMain} 0 48%, #fef3c7 48% 68%, ${cTip} 68% 100%)`,
      };
    case 'obsidian_gold_ember_rim':
      return {
        background: 'radial-gradient(circle, #111827 42%, #d97706 78%, #fde047 100%)',
      };
    case 'nebula_biolum_crystal':
      return {
        background: 'radial-gradient(circle at 40% 40%, #f472b6, #6366f1 50%, #0f172a 100%)',
      };
    case 'translucent_crystal_glass':
      return {
        background: `linear-gradient(135deg, #ffffffdd 0%, ${cTip}aa 38%, #38bdf899 75%, ${cMain}bb 100%)`,
        boxShadow: 'inset 0 0 6px #ffffff88',
      };
    case 'biolum_translucent_fungi':
      return {
        background: `radial-gradient(circle at 50% 65%, ${cTip}, ${cFlow}aa 55%, ${cMain}bb 100%)`,
      };
    case 'natural_botanical':
    default:
      return {
        background: `linear-gradient(135deg, ${cMain} 0%, ${cTip} 100%)`,
      };
  }
}

type LayerSubTab = 'leaves' | 'flowers' | 'seeds' | 'fruits';
type InitialShaderTab = 'bark' | 'tonal';

export const SculptTreeDesignerPanel: React.FC<SculptTreeDesignerPanelProps> = ({
  sculptConfig,
  isActiveEngine,
  freehandTool,
  onSetFreehandTool,
  selectedLimbId,
  onSelectLimb,
  focusActiveLimbOnly = true,
  onToggleFocusMode,
  sculptBrushRadius,
  onChangeBrushRadius,
  windEnabled,
  windStrength,
  windTurbulence,
  onChangeWindAnim,
  onStartFromScratch,
  onLoadStarterTemplate,
  onLoadMegaTuleTemplate,
  onConvertCurrentPreset,
  onUpdateConfig,
  onUpdateLimb,
  onDeleteLimb,
  onCreateTrunkFromContour,
  hasCustomLeafActive,
  customLeafName,
  onOpenLeafDesigner,
  onClearCustomLeaf,
  surfaceSculptMode = 'add',
  surfaceSculptRadius = 0.28,
  surfaceSculptFalloff = 0.55,
  surfaceSculptStrength = 0.45,
  onChangeSurfaceSculpt,
  ecosystemBase = 'auto',
  ecosystemBaseScale = 1.0,
  showGroundDisk = true,
  includeBaseInExport = false,
  onChangeEcosystemBase,
  barkNormalRelief = 1.0,
  onChangeTextureRelief,
}) => {
  const [layerTab, setLayerTab] = useState<LayerSubTab>('leaves');
  const [shaderPickerTab, setShaderPickerTab] = useState<InitialShaderTab>('bark');
  const [showShaderGallery, setShowShaderGallery] = useState<boolean>(true);
  const [syncShaderAllLayers, setSyncShaderAllLayers] = useState<boolean>(true);

  const limbs = sculptConfig.limbs || [];
  const trunkCount = limbs.filter((l) => l.kind === 'trunk').length;
  const branchCount = limbs.filter((l) => l.kind === 'branch').length;
  const twigCount = limbs.filter((l) => l.kind === 'twig').length;
  const rootLimbCount = limbs.filter((l) => l.kind === 'root').length;

  const selectedLimb = limbs.find((l) => l.id === selectedLimbId) || null;

  const barkMapPreviews = useMemo(() => {
    if (!showShaderGallery || shaderPickerTab !== 'bark') return null;
    try {
      const texSet = getBarkTextures(
        sculptConfig.trunkBarkType,
        'low_256',
        1,
        sculptConfig.trunkColor,
        sculptConfig.trunkSecondaryColor
      );
      const toUrl = (tex: { image?: unknown } | null): string | null => {
        const img = tex?.image as HTMLCanvasElement | undefined;
        if (!img || typeof img.toDataURL !== 'function') return null;
        try {
          return img.toDataURL('image/png');
        } catch {
          return null;
        }
      };
      return {
        albedo: toUrl(texSet.map),
        normal: toUrl(texSet.normalMap),
        roughness: toUrl(texSet.roughnessMap),
      };
    } catch {
      return null;
    }
  }, [
    showShaderGallery,
    shaderPickerTab,
    sculptConfig.trunkBarkType,
    sculptConfig.trunkColor,
    sculptConfig.trunkSecondaryColor,
  ]);

  return (
    <div className="flex flex-col gap-3">
      {/* 1. QUICK ACTIONS & CONVERSION */}
      <div className="bg-[#121e2b] border border-emerald-500/40 rounded-lg p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
            🎨 Constructor 3D Desde Cero
          </span>
          <span
            className={`text-[9px] font-mono px-1.5 py-0.5 rounded border ${
              isActiveEngine
                ? 'bg-emerald-950/90 border-emerald-400/50 text-emerald-300'
                : 'bg-slate-800 border-slate-600 text-slate-300'
            }`}
          >
            {isActiveEngine ? 'ACTIVO' : 'LISTO'}
          </span>
        </div>

        <p className="text-[10px] text-slate-300 leading-relaxed">
          Dibuja troncos, ramas, ramitas sobre ramas y raíces directamente en el visor 3D, o convierte cualquier especie del catálogo para editar sus partes. Mantén <span className="text-amber-300 font-semibold">[Espacio]</span> mientras dibujas para rotar la cámara 3D.
        </p>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={onStartFromScratch}
            className="px-2 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-slate-950 text-[10px] font-bold cursor-pointer transition-colors"
          >
            ✨ Nuevo Desde Cero
          </button>
          <button
            type="button"
            onClick={onConvertCurrentPreset}
            className="px-2 py-1.5 rounded bg-sky-900/70 hover:bg-sky-800 border border-sky-400/50 text-sky-100 text-[10px] font-semibold cursor-pointer transition-colors"
          >
            🔧 Editar Preset 3D
          </button>
        </div>
        <button
          type="button"
          onClick={onLoadStarterTemplate}
          className="w-full px-2 py-1 rounded bg-[#182536] hover:bg-[#1e2f44] border border-slate-700 text-slate-200 text-[10px] font-medium cursor-pointer transition-colors"
        >
          🌳 Cargar Plantilla Base Editable (Tronco + 4 Ramas)
        </button>

        {onLoadMegaTuleTemplate && (
          <button
            type="button"
            onClick={onLoadMegaTuleTemplate}
            className="w-full px-2 py-1.5 rounded bg-amber-950/50 hover:bg-amber-900/60 border border-amber-500/50 text-amber-200 text-[10px] font-semibold cursor-pointer transition-colors"
          >
            🏛️ Cargar Mega-Tronco Colosal (Árbol del Tule · Ø 3.1m)
          </button>
        )}

        <div className="grid grid-cols-4 gap-1 pt-1 text-center">
          <div className="bg-[#0c141e] rounded p-1 border border-slate-800">
            <div className="text-[11px] font-bold text-sky-300">{trunkCount}</div>
            <div className="text-[9px] text-slate-400">Troncos</div>
          </div>
          <div className="bg-[#0c141e] rounded p-1 border border-slate-800">
            <div className="text-[11px] font-bold text-emerald-300">{branchCount}</div>
            <div className="text-[9px] text-slate-400">Ramas</div>
          </div>
          <div className="bg-[#0c141e] rounded p-1 border border-slate-800">
            <div className="text-[11px] font-bold text-lime-300">{twigCount}</div>
            <div className="text-[9px] text-slate-400">Ramitas</div>
          </div>
          <div className="bg-[#0c141e] rounded p-1 border border-slate-800">
            <div className="text-[11px] font-bold text-amber-300">
              {sculptConfig.rootsEnabled ? rootLimbCount + (sculptConfig.autoRootsCount || 0) : 0}
            </div>
            <div className="text-[9px] text-slate-400">Raíces</div>
          </div>
        </div>
      </div>

      {/* 1B. VISUAL SHADER & BARK PICKER BEFORE/WHILE DRAWING FROM SCRATCH */}
      <div className="bg-[#131e2c] border border-cyan-500/35 rounded-lg p-3 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
            🎨 Shaders de Creación (Desde 0)
          </span>
          <button
            type="button"
            onClick={() => setShowShaderGallery((v) => !v)}
            className="px-2 py-0.5 rounded bg-[#0c141e] hover:bg-[#182436] border border-slate-700 text-[9px] text-slate-300 cursor-pointer"
          >
            {showShaderGallery ? 'Ocultar vista ▲' : 'Elegir visual ▼'}
          </button>
        </div>

        <p className="text-[9px] text-slate-400 leading-snug">
          Elige aquí el tipo de tronco y shader para el <span className="text-emerald-300 font-semibold">próximo trazo</span>; los ya dibujados mantienen el suyo y puedes editarlos al seleccionarlos.
        </p>

        {/* Per-stroke Species/Trunk Archetype quick strip */}
        <div className="space-y-1">
          <div className="text-[9px] font-semibold uppercase tracking-wide text-amber-300/90">
            Tipo de Tronco / Especie a Dibujar
          </div>
          <div className="grid grid-cols-5 gap-1">
            {(
              [
                { id: 'wood', label: '🌳', title: 'Tronco Leñoso Estándar', bark: 'fissured', color: '#5c4033' },
                { id: 'palm', label: '🌴', title: 'Estípite de Palmera Anillado', bark: 'palm_ringed_bark', color: '#7a634b' },
                { id: 'bamboo', label: '🎋', title: 'Caña de Bambú con Nudos', bark: 'bamboo_culm', color: '#5c8236' },
                { id: 'tule_fluted', label: '🏛️', title: 'Mega-Tronco Acanalado', bark: 'stringybark_cedar', color: '#9e8974' },
                { id: 'cactus', label: '🌵', title: 'Tallo de Cactus Acanalado', bark: 'cactus_ribs', color: '#4c7a34' },
              ] as const
            ).map((arch) => {
              const curArch = sculptConfig.activeLimbArchetype || 'wood';
              const active = curArch === arch.id;
              return (
                <button
                  key={arch.id}
                  type="button"
                  title={arch.title}
                  onClick={() =>
                    onUpdateConfig({
                      activeLimbArchetype: arch.id,
                      trunkBarkType: arch.bark as BarkType,
                      rootBarkType: arch.bark as BarkType,
                      trunkColor: arch.color,
                      rootColor: arch.color,
                      leaves:
                        arch.id === 'palm'
                          ? {
                              ...sculptConfig.leaves,
                              shape: sculptConfig.leaves.shape.startsWith('palm_')
                                ? sculptConfig.leaves.shape
                                : 'palm_pinnate_coconut',
                            }
                          : arch.id === 'bamboo'
                          ? { ...sculptConfig.leaves, shape: 'bamboo_culm_spray' }
                          : arch.id === 'cactus'
                          ? { ...sculptConfig.leaves, shape: 'succulent_rosette_agave' }
                          : sculptConfig.leaves,
                    })
                  }
                  className={`py-1 rounded border text-[12px] cursor-pointer transition-all flex flex-col items-center leading-tight ${
                    active
                      ? 'bg-emerald-500/25 border-emerald-400 text-emerald-100 shadow-sm'
                      : 'bg-[#0c141e] border-slate-800 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  <span>{arch.label}</span>
                  <span className="text-[7px] truncate max-w-full px-0.5">
                    {arch.id === 'wood'
                      ? 'Árbol'
                      : arch.id === 'palm'
                      ? 'Palmera'
                      : arch.id === 'bamboo'
                      ? 'Bambú'
                      : arch.id === 'tule_fluted'
                      ? 'Tule'
                      : 'Cactus'}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="space-y-0.5 pt-1">
            <label className="block text-[9px] font-semibold uppercase tracking-wide text-emerald-300/90">
              Tipo de Hoja / Palma para Próximo Trazo
            </label>
            <select
              value={sculptConfig.leaves.shape}
              onChange={(e) =>
                onUpdateConfig({
                  leaves: {
                    ...sculptConfig.leaves,
                    shape: e.target.value as SculptLeafShape,
                  },
                })
              }
              className="w-full bg-[#0a111a] border border-slate-700 rounded px-2 py-1 text-[10px] text-slate-200"
            >
              {renderSculptLeafShapeOptgroups()}
            </select>
          </div>
        </div>

        {/* Active Bark + Tonal Shader Visual Summary */}
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => {
              setShaderPickerTab('bark');
              setShowShaderGallery(true);
            }}
            className={`flex items-center gap-1.5 p-1.5 rounded border text-left cursor-pointer transition-colors ${
              shaderPickerTab === 'bark' && showShaderGallery
                ? 'bg-amber-950/35 border-amber-400/70'
                : 'bg-[#0d1520] border-slate-800 hover:border-slate-600'
            }`}
          >
            <span className="w-8 h-8 rounded overflow-hidden border border-slate-500/70 shrink-0 block">
              <PartVisualThumb
                kind="bark"
                value={sculptConfig.trunkBarkType}
                colorTrunk={sculptConfig.trunkColor}
                colorMain={sculptConfig.leaves.colorMain}
                colorTip={sculptConfig.leaves.colorTip}
                fillContainer
              />
            </span>
            <div className="min-w-0">
              <div className="text-[8px] uppercase text-amber-300/90 font-semibold">Corteza 3D</div>
              <div className="text-[9px] text-slate-200 font-medium truncate">
                {(BARK_TYPE_META[sculptConfig.trunkBarkType]?.label || sculptConfig.trunkBarkType).replace(/^\d+\.\s*🌟?\s*/, '')}
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setShaderPickerTab('tonal');
              setShowShaderGallery(true);
            }}
            className={`flex items-center gap-1.5 p-1.5 rounded border text-left cursor-pointer transition-colors ${
              shaderPickerTab === 'tonal' && showShaderGallery
                ? 'bg-cyan-950/35 border-cyan-400/70'
                : 'bg-[#0d1520] border-slate-800 hover:border-slate-600'
            }`}
          >
            <span
              className="w-[30px] h-[30px] rounded border border-slate-500/70 shrink-0"
              style={getTonalShaderPreviewStyle(
                sculptConfig.leaves.tonalMode,
                sculptConfig.leaves.colorMain,
                sculptConfig.leaves.colorTip,
                sculptConfig.flowers.colorPetal,
                sculptConfig.flowers.colorCenter
              )}
            />
            <div className="min-w-0">
              <div className="text-[8px] uppercase text-cyan-300/90 font-semibold">Shader Hojas</div>
              <div className="text-[9px] text-slate-200 font-medium truncate">
                {TONAL_SHADER_META[sculptConfig.leaves.tonalMode]?.short || sculptConfig.leaves.tonalMode}
              </div>
            </div>
          </button>
        </div>

        {showShaderGallery && (
          <div className="space-y-2 pt-1 border-t border-slate-800/80">
            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={() => setShaderPickerTab('bark')}
                className={`py-1 rounded text-[10px] font-semibold border cursor-pointer transition-colors ${
                  shaderPickerTab === 'bark'
                    ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                    : 'bg-[#0c141e] border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                🪵 Corteza Tronco ({CURATED_BARK_TYPES.length})
              </button>
              <button
                type="button"
                onClick={() => setShaderPickerTab('tonal')}
                className={`py-1 rounded text-[10px] font-semibold border cursor-pointer transition-colors ${
                  shaderPickerTab === 'tonal'
                    ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                    : 'bg-[#0c141e] border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                ✨ Shaders Tonal ({Object.keys(TONAL_SHADER_META).length})
              </button>
            </div>

            {shaderPickerTab === 'bark' ? (
              <div className="space-y-2">
                <div className="grid grid-cols-3 gap-1.5 max-h-56 overflow-y-auto pr-1">
                  {CURATED_BARK_TYPES.map((bk) => {
                    const active = sculptConfig.trunkBarkType === bk;
                    const shortLabel = (BARK_TYPE_META[bk]?.label || bk)
                      .replace(/^\d+\.\s*🌟?\s*/, '')
                      .split('(')[0]
                      .trim();
                    return (
                      <button
                        key={bk}
                        type="button"
                        onClick={() =>
                          onUpdateConfig({
                            trunkBarkType: bk,
                            rootBarkType: bk,
                          })
                        }
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData('application/x-arborea-shader', JSON.stringify({ kind: 'bark', value: bk }));
                          e.dataTransfer.effectAllowed = 'copy';
                        }}
                        title={(BARK_TYPE_META[bk]?.label || bk) + ' — clic o arrastra al árbol 3D'}
                        className={`relative overflow-hidden h-20 rounded-lg border text-left cursor-pointer transition-all group ${
                          active
                            ? 'border-amber-400 ring-1 ring-amber-400/70 shadow-md'
                            : 'border-slate-700/80 hover:border-slate-400'
                        }`}
                      >
                        <PartVisualThumb
                          kind="bark"
                          value={bk}
                          colorTrunk={sculptConfig.trunkColor}
                          colorMain={sculptConfig.leaves.colorMain}
                          colorTip={sculptConfig.leaves.colorTip}
                          fillContainer
                          className="absolute inset-0 w-full h-full object-cover"
                        />
                        <span className="absolute inset-x-0 bottom-0 px-1.5 py-1 bg-gradient-to-t from-slate-950/95 via-slate-950/75 to-transparent text-[8.5px] font-semibold leading-tight text-slate-100 line-clamp-2">
                          {shortLabel}
                        </span>
                        {active && (
                          <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-amber-400 shadow" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Inspector de Parámetros y Mapas PBR del Shader de Corteza Seleccionado */}
                <div className="bg-[#0b121c] border border-amber-500/30 rounded-lg p-2 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[9.5px] font-semibold uppercase tracking-wider text-amber-300 truncate">
                      🎛️ {(BARK_TYPE_META[sculptConfig.trunkBarkType]?.label || sculptConfig.trunkBarkType).replace(/^\d+\.\s*🌟?\s*/, '')}
                    </span>
                    <span className="text-[8.5px] font-mono text-slate-400 shrink-0">PBR 3 Mapas</span>
                  </div>

                  {barkMapPreviews && (
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { label: 'Albedo / Color', url: barkMapPreviews.albedo, tag: 'MAP' },
                          { label: 'Normal / Relieve', url: barkMapPreviews.normal, tag: 'NRM' },
                          { label: 'Roughness', url: barkMapPreviews.roughness, tag: 'RGH' },
                        ] as const
                      ).map((m) => (
                        <div
                          key={m.tag}
                          className="bg-[#0f1826] border border-slate-800 rounded overflow-hidden"
                        >
                          <div className="relative h-11 w-full bg-slate-950">
                            {m.url ? (
                              <img
                                src={m.url}
                                alt={m.label}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-[8px] text-slate-500">
                                N/A
                              </div>
                            )}
                            <span className="absolute top-0.5 right-0.5 px-1 rounded bg-slate-950/80 text-[7px] font-mono text-amber-300">
                              {m.tag}
                            </span>
                          </div>
                          <div className="px-1 py-0.5 text-[8px] text-slate-300 truncate text-center">
                            {m.label}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-1.5">
                    <label className="flex items-center justify-between text-[9px] text-slate-300 bg-[#0e1520] px-2 py-1 rounded border border-slate-800">
                      <span>Color Madera</span>
                      <input
                        type="color"
                        value={sculptConfig.trunkColor}
                        onChange={(e) =>
                          onUpdateConfig({ trunkColor: e.target.value, rootColor: e.target.value })
                        }
                        className="w-5 h-3.5 bg-transparent border-0 cursor-pointer"
                      />
                    </label>
                    <label className="flex items-center justify-between text-[9px] text-slate-300 bg-[#0e1520] px-2 py-1 rounded border border-slate-800">
                      <span>Veta / Grieta</span>
                      <input
                        type="color"
                        value={sculptConfig.trunkSecondaryColor}
                        onChange={(e) => onUpdateConfig({ trunkSecondaryColor: e.target.value })}
                        className="w-5 h-3.5 bg-transparent border-0 cursor-pointer"
                      />
                    </label>
                  </div>

                  <div className="space-y-1.5 pt-0.5">
                    <CompactSlider
                      label="Rugosidad de Corteza"
                      value={sculptConfig.trunkRoughness}
                      min={0.1}
                      max={1}
                      step={0.05}
                      onChange={(v) => onUpdateConfig({ trunkRoughness: v })}
                    />
                    {onChangeTextureRelief && (
                      <CompactSlider
                        label="Relieve 3D / Mapa Normal"
                        value={barkNormalRelief}
                        min={0}
                        max={3.5}
                        step={0.05}
                        unit="×"
                        onChange={(v) => onChangeTextureRelief({ barkNormalRelief: v })}
                      />
                    )}
                    <CompactSlider
                      label="Variación y Nudos Orgánicos"
                      value={sculptConfig.trunkVariation}
                      min={0}
                      max={1}
                      step={0.05}
                      onChange={(v) => onUpdateConfig({ trunkVariation: v })}
                    />
                    <CompactSlider
                      label="Conicidad / Afinamiento"
                      value={sculptConfig.branchTaper}
                      min={0.1}
                      max={1}
                      step={0.05}
                      onChange={(v) => onUpdateConfig({ branchTaper: v })}
                    />
                    <CompactSlider
                      label="Auto-Ramitas Finas"
                      value={sculptConfig.autoSubTwigsDensity}
                      min={0}
                      max={1}
                      step={0.05}
                      onChange={(v) => onUpdateConfig({ autoSubTwigsDensity: v })}
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-1.5">
                <label className="flex items-center justify-between text-[9px] text-slate-300 cursor-pointer px-1">
                  <span>Aplicar a todas las capas (hojas, flores, frutos)</span>
                  <input
                    type="checkbox"
                    checked={syncShaderAllLayers}
                    onChange={(e) => setSyncShaderAllLayers(e.target.checked)}
                    className="accent-cyan-400"
                  />
                </label>
                <div className="grid grid-cols-3 gap-1.5 max-h-48 overflow-y-auto pr-1">
                  {(Object.keys(TONAL_SHADER_META) as TonalShaderMode[]).map((tm) => {
                    const meta = TONAL_SHADER_META[tm];
                    const active = sculptConfig.leaves.tonalMode === tm;
                    const autoTranslucent =
                      tm === 'translucent_crystal_glass'
                        ? 0.72
                        : tm === 'biolum_translucent_fungi' || tm === 'translucent_jelly' || tm === 'nebula_biolum_crystal'
                        ? 0.52
                        : undefined;
                    return (
                      <button
                        key={tm}
                        type="button"
                        onClick={() => {
                          const nextTrans = autoTranslucent ?? sculptConfig.leaves.translucency;
                          if (syncShaderAllLayers) {
                            onUpdateConfig({
                              leaves: { ...sculptConfig.leaves, tonalMode: tm, translucency: nextTrans },
                              flowers: { ...sculptConfig.flowers, tonalMode: tm, translucency: autoTranslucent ?? sculptConfig.flowers.translucency },
                              seeds: { ...sculptConfig.seeds, tonalMode: tm },
                              fruits: { ...sculptConfig.fruits, tonalMode: tm, translucency: autoTranslucent ?? sculptConfig.fruits.translucency },
                            });
                          } else {
                            onUpdateConfig({
                              leaves: { ...sculptConfig.leaves, tonalMode: tm, translucency: nextTrans },
                            });
                          }
                        }}
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData('application/x-arborea-shader', JSON.stringify({ kind: 'tonal', value: tm }));
                          e.dataTransfer.effectAllowed = 'copy';
                        }}
                        title={`${meta.label}: ${meta.description}`}
                        className={`flex flex-col items-center p-1 rounded border text-center cursor-pointer transition-all ${
                          active
                            ? 'bg-cyan-500/20 border-cyan-400 shadow-sm'
                            : 'bg-[#0c141e] border-slate-800 hover:border-slate-500'
                        }`}
                      >
                        <span
                          className="w-full h-6 rounded border border-slate-600/60"
                          style={getTonalShaderPreviewStyle(
                            tm,
                            sculptConfig.leaves.colorMain,
                            sculptConfig.leaves.colorTip,
                            sculptConfig.flowers.colorPetal,
                            sculptConfig.flowers.colorCenter
                          )}
                        />
                        <span className="mt-1 text-[8px] leading-tight text-slate-200 line-clamp-2">
                          {meta.short}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <label className="flex items-center justify-between text-[9px] text-slate-300 bg-[#0e1520] px-2 py-1 rounded border border-slate-800">
                    <span>Hoja Base</span>
                    <input
                      type="color"
                      value={sculptConfig.leaves.colorMain}
                      onChange={(e) =>
                        onUpdateConfig({
                          leaves: { ...sculptConfig.leaves, colorMain: e.target.value },
                        })
                      }
                      className="w-5 h-3.5 bg-transparent border-0 cursor-pointer"
                    />
                  </label>
                  <label className="flex items-center justify-between text-[9px] text-slate-300 bg-[#0e1520] px-2 py-1 rounded border border-slate-800">
                    <span>Hoja Punta</span>
                    <input
                      type="color"
                      value={sculptConfig.leaves.colorTip}
                      onChange={(e) =>
                        onUpdateConfig({
                          leaves: { ...sculptConfig.leaves, colorTip: e.target.value },
                        })
                      }
                      className="w-5 h-3.5 bg-transparent border-0 cursor-pointer"
                    />
                  </label>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 2. 3D DRAWING TOOLS & LIMB INSPECTOR */}
      <div className="bg-[#151e2c] border border-slate-800/80 rounded-lg p-3 space-y-2.5">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-sky-300">
          ✏️ Pinceles de Dibujo y Edición 3D
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {(
            [
              { id: 'sculpt_trunk', label: '🪵 Dibujar Tronco', tone: 'sky' },
              { id: 'sculpt_branch', label: '🌿 Rama / Ramita', tone: 'emerald' },
              { id: 'sculpt_root', label: '🌱 Dibujar Raíz', tone: 'amber' },
              { id: 'wood_knot', label: '🪵 Colocar Nudo', tone: 'amber' },
              { id: 'sculpt_edit', label: '✋ Mover Nodos 3D', tone: 'violet' },
            ] as const
          ).map((tool) => {
            const active = freehandTool === tool.id;
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => onSetFreehandTool(active ? 'none' : tool.id)}
                className={`px-2 py-1.5 rounded text-[10px] font-semibold border cursor-pointer transition-colors ${
                  active
                    ? 'bg-emerald-500 text-slate-950 border-emerald-300 shadow-sm'
                    : 'bg-[#0e1520] border-slate-700 text-slate-200 hover:border-emerald-400/60'
                }`}
              >
                {tool.label}
              </button>
            );
          })}
        </div>

        <CompactSlider
          label="Grosor Base del Trazo"
          value={Math.min(sculptBrushRadius, 3.5)}
          min={0.04}
          max={3.5}
          step={0.02}
          unit="m"
          onChange={onChangeBrushRadius}
        />

        {limbs.length > 0 && (
          <div className="space-y-1.5 pt-1 border-t border-slate-800">
            <label className="block text-[10px] text-slate-400">
              Seleccionar extremidad para editar sus sliders:
            </label>
            <select
              value={selectedLimbId || ''}
              onChange={(e) => {
                const v = e.target.value || null;
                onSelectLimb(v);
                if (v) onSetFreehandTool('sculpt_edit');
              }}
              className="w-full bg-[#0e1520] border border-slate-700 rounded px-2 py-1 text-[10px] text-slate-200"
            >
              <option value="">-- Ninguna seleccionada --</option>
              {limbs.map((l, idx) => (
                <option key={l.id} value={l.id}>
                  {idx + 1}. {l.kind === 'trunk' ? '🪵 Tronco' : l.kind === 'root' ? '🌱 Raíz' : l.kind === 'branch' ? `🌿 Rama Nv.${l.level}` : `🍃 Ramita Nv.${l.level}`} (r={l.radiusStart.toFixed(2)}m)
                </option>
              ))}
            </select>
            {onToggleFocusMode && (
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <span className="text-[10px] text-slate-400">Modo Foco:</span>
                <button
                  type="button"
                  onClick={() => onToggleFocusMode(!focusActiveLimbOnly)}
                  className={`px-2 py-0.5 rounded text-[10px] font-semibold border cursor-pointer transition-colors ${
                    focusActiveLimbOnly
                      ? 'bg-violet-900/60 border-violet-500 text-violet-200'
                      : 'bg-slate-800 border-slate-600 text-slate-300'
                  }`}
                  title={
                    focusActiveLimbOnly
                      ? 'Solo muestra puntos interactivos de la rama activa/tocada'
                      : 'Muestra puntos de todas las ramas a la vez'
                  }
                >
                  {focusActiveLimbOnly ? '🎯 Solo rama activa' : '🌐 Ver todas'}
                </button>
              </div>
            )}
          </div>
        )}

        {selectedLimb && (
          <div className="bg-[#0d1520] border border-amber-500/40 rounded p-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold text-amber-300">
                Editando {selectedLimb.kind.toUpperCase()} (Nv.{selectedLimb.level})
              </span>
              <button
                type="button"
                onClick={() => onDeleteLimb(selectedLimb.id)}
                className="px-1.5 py-0.5 rounded bg-rose-950/90 hover:bg-rose-900 border border-rose-500/50 text-rose-200 text-[9px] font-semibold cursor-pointer"
              >
                🗑️ Eliminar
              </button>
            </div>
            {(() => {
              const parentLimb = selectedLimb.parentId ? limbs.find((l) => l.id === selectedLimb.parentId) : null;
              const maxAllowedRadius = parentLimb
                ? Number(Math.max(0.04, parentLimb.radiusStart * 0.88).toFixed(2))
                : selectedLimb.kind === 'trunk'
                ? 3.6
                : 0.95;
              const maxEndRadius = selectedLimb.kind === 'trunk' ? 2.8 : 0.65;
              return (
                <>
                  <CompactSlider
                    label="Grosor Base"
                    value={Math.min(selectedLimb.radiusStart, maxAllowedRadius)}
                    min={0.01}
                    max={maxAllowedRadius}
                    step={0.01}
                    unit="m"
                    onChange={(v) => onUpdateLimb(selectedLimb.id, { radiusStart: v })}
                  />
                  <CompactSlider
                    label="Grosor Punta"
                    value={Math.min(selectedLimb.radiusEnd, maxEndRadius)}
                    min={0.004}
                    max={maxEndRadius}
                    step={0.005}
                    unit="m"
                    onChange={(v) => onUpdateLimb(selectedLimb.id, { radiusEnd: v })}
                  />
                </>
              );
            })()}
            <CompactSlider
              label="Deformación / Gnarl Local"
              value={selectedLimb.gnarl}
              min={0}
              max={1}
              step={0.05}
              onChange={(v) => onUpdateLimb(selectedLimb.id, { gnarl: v })}
            />
            <CompactSlider
              label="Gravedad Propia de esta Rama"
              value={selectedLimb.gravityWeight}
              min={-0.8}
              max={1.2}
              step={0.05}
              onChange={(v) => onUpdateLimb(selectedLimb.id, { gravityWeight: v })}
            />
            <div className="flex items-center gap-2 pt-0.5">
              <span className="text-[10px] text-slate-400">Color propio:</span>
              <input
                type="color"
                value={selectedLimb.colorOverride || sculptConfig.trunkColor}
                onChange={(e) => onUpdateLimb(selectedLimb.id, { colorOverride: e.target.value })}
                className="w-6 h-5 bg-transparent border-0 cursor-pointer"
              />
              <span className="text-[10px] text-slate-400">Veta:</span>
              <input
                type="color"
                value={selectedLimb.secondaryColorOverride || sculptConfig.trunkSecondaryColor}
                onChange={(e) => onUpdateLimb(selectedLimb.id, { secondaryColorOverride: e.target.value })}
                className="w-6 h-5 bg-transparent border-0 cursor-pointer"
              />
              {(selectedLimb.colorOverride || selectedLimb.secondaryColorOverride) && (
                <button
                  type="button"
                  onClick={() =>
                    onUpdateLimb(selectedLimb.id, {
                      colorOverride: undefined,
                      secondaryColorOverride: undefined,
                    })
                  }
                  className="text-[9px] text-slate-400 hover:text-white underline cursor-pointer"
                >
                  Restaurar
                </button>
              )}
            </div>

            {/* Per-Limb Independent Structure & Shaders */}
            <div className="pt-1.5 border-t border-slate-800 space-y-1.5">
              <div className="space-y-0.5">
                <label className="block text-[9px] text-amber-300/90 font-semibold">
                  Estructura / Especie de esta Extremidad
                </label>
                <select
                  value={selectedLimb.limbArchetype || 'wood'}
                  onChange={(e) => {
                    const arch = e.target.value as SculptLimbArchetype;
                    const defaultBark: Partial<Record<SculptLimbArchetype, BarkType>> = {
                      palm: 'palm_ringed_bark',
                      bamboo: 'bamboo_culm',
                      cactus: 'cactus_ribs',
                      tule_fluted: 'stringybark_cedar',
                      wood: selectedLimb.barkTypeOverride || sculptConfig.trunkBarkType,
                    };
                    const defaultLeaf: Partial<Record<SculptLimbArchetype, SculptLeafShape>> = {
                      palm: selectedLimb.leafShapeOverride?.startsWith('palm_')
                        ? selectedLimb.leafShapeOverride
                        : 'palm_pinnate_coconut',
                      bamboo: 'bamboo_culm_spray',
                      cactus: 'succulent_rosette_agave',
                      tule_fluted: selectedLimb.leafShapeOverride || sculptConfig.leaves.shape,
                      wood: selectedLimb.leafShapeOverride || sculptConfig.leaves.shape,
                    };
                    onUpdateLimb(selectedLimb.id, {
                      limbArchetype: arch,
                      barkTypeOverride: defaultBark[arch],
                      leafShapeOverride: defaultLeaf[arch],
                    });
                  }}
                  className="w-full bg-[#0a111a] border border-slate-700 rounded px-2 py-1 text-[10px] text-slate-200"
                >
                  <option value="wood">🌳 Tronco / Rama Leñosa</option>
                  <option value="palm">🌴 Estípite de Palmera Anillado</option>
                  <option value="bamboo">🎋 Caña de Bambú con Nudos</option>
                  <option value="tule_fluted">🏛️ Mega-Tronco Acanalado (Tule)</option>
                  <option value="cactus">🌵 Tallo de Cactus Acanalado</option>
                </select>
              </div>

              <div className="space-y-0.5">
                <label className="block text-[9px] text-amber-300/90 font-semibold">
                  Shader / Corteza Propia (solo esta pieza)
                </label>
                <select
                  value={selectedLimb.barkTypeOverride || sculptConfig.trunkBarkType}
                  onChange={(e) =>
                    onUpdateLimb(selectedLimb.id, { barkTypeOverride: e.target.value as BarkType })
                  }
                  className="w-full bg-[#0a111a] border border-slate-700 rounded px-2 py-1 text-[10px] text-slate-200"
                >
                  {CURATED_BARK_TYPES.map((bk) => (
                    <option key={bk} value={bk}>
                      {BARK_TYPE_META[bk]?.label || bk}
                    </option>
                  ))}
                </select>
              </div>

              {selectedLimb.kind !== 'root' && (
                <div className="space-y-1">
                  <div className="space-y-0.5">
                    <label className="block text-[9px] text-emerald-300/90 font-semibold">
                      Tipo de Hoja / Palma (solo esta rama/tronco)
                    </label>
                    <select
                      value={selectedLimb.leafShapeOverride || sculptConfig.leaves.shape}
                      onChange={(e) =>
                        onUpdateLimb(selectedLimb.id, {
                          leafShapeOverride: e.target.value as SculptLeafShape,
                        })
                      }
                      className="w-full bg-[#0a111a] border border-slate-700 rounded px-2 py-1 text-[10px] text-slate-200"
                    >
                      {renderSculptLeafShapeOptgroups()}
                    </select>
                  </div>
                  <label className="block text-[9px] text-cyan-300/90 font-semibold">
                    Shader Tonal de Hojas (solo esta rama/tronco)
                  </label>
                  <select
                    value={selectedLimb.leafTonalModeOverride || sculptConfig.leaves.tonalMode}
                    onChange={(e) =>
                      onUpdateLimb(selectedLimb.id, {
                        leafTonalModeOverride: e.target.value as TonalShaderMode,
                      })
                    }
                    className="w-full bg-[#0a111a] border border-slate-700 rounded px-2 py-1 text-[10px] text-slate-200"
                  >
                    {(Object.keys(TONAL_SHADER_META) as TonalShaderMode[]).map((tm) => (
                      <option key={tm} value={tm}>
                        {TONAL_SHADER_META[tm].label}
                      </option>
                    ))}
                  </select>
                  <div className="grid grid-cols-2 gap-1.5">
                    <label className="flex items-center justify-between text-[9px] text-slate-300 bg-[#0a111a] px-2 py-0.5 rounded border border-slate-800">
                      <span>Hoja Base</span>
                      <input
                        type="color"
                        value={selectedLimb.leafColorMainOverride || sculptConfig.leaves.colorMain}
                        onChange={(e) =>
                          onUpdateLimb(selectedLimb.id, { leafColorMainOverride: e.target.value })
                        }
                        className="w-5 h-3.5 bg-transparent border-0 cursor-pointer"
                      />
                    </label>
                    <label className="flex items-center justify-between text-[9px] text-slate-300 bg-[#0a111a] px-2 py-0.5 rounded border border-slate-800">
                      <span>Hoja Punta</span>
                      <input
                        type="color"
                        value={selectedLimb.leafColorTipOverride || sculptConfig.leaves.colorTip}
                        onChange={(e) =>
                          onUpdateLimb(selectedLimb.id, { leafColorTipOverride: e.target.value })
                        }
                        className="w-5 h-3.5 bg-transparent border-0 cursor-pointer"
                      />
                    </label>
                  </div>
                </div>
              )}
            </div>
            {selectedLimb.kind !== 'root' && (
              <div className="grid grid-cols-2 gap-1 pt-1 text-[10px]">
                {(
                  [
                    { key: 'allowLeaves', label: '🍃 Hojas' },
                    { key: 'allowFlowers', label: '🌸 Flores' },
                    { key: 'allowSeeds', label: '🌰 Semillas' },
                    { key: 'allowFruits', label: '🍎 Frutos' },
                  ] as const
                ).map((chk) => (
                  <label key={chk.key} className="flex items-center gap-1 text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedLimb[chk.key] !== false}
                      onChange={(e) =>
                        onUpdateLimb(selectedLimb.id, { [chk.key]: e.target.checked })
                      }
                      className="accent-emerald-400"
                    />
                    {chk.label}
                  </label>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 2B. TOP-DOWN BASE SILHOUETTE CONTOUR DRAWER FOR TRUNK EXTRUSION */}
      <details open className="bg-[#151e2c] border border-amber-500/40 rounded-lg p-3 space-y-2">
        <summary className="text-[11px] font-semibold uppercase tracking-wider text-amber-300 cursor-pointer select-none flex items-center justify-between">
          <span>📐 Silueta Base del Tronco (Contorno 2D)</span>
          <span className="text-[9px] px-1.5 py-0.2 rounded bg-amber-950/80 border border-amber-500/40 text-amber-200">
            {(selectedLimb?.kind === 'trunk' ? selectedLimb.baseContour : sculptConfig.activeBaseContour)
              ? 'ACTIVA'
              : 'CÍRCULO'}
          </span>
        </summary>
        <SculptContourPad
          contour={
            selectedLimb?.kind === 'trunk'
              ? selectedLimb.baseContour
              : sculptConfig.activeBaseContour
          }
          targetLabel={
            selectedLimb?.kind === 'trunk' ? 'Tronco Activo' : 'Próximo Tronco'
          }
          onChangeContour={(nextContour) => {
            onUpdateConfig({ activeBaseContour: nextContour });
            if (selectedLimb?.kind === 'trunk') {
              onUpdateLimb(selectedLimb.id, { baseContour: nextContour || undefined });
            }
          }}
          onCreateTrunkFromContour={(contour) => {
            onUpdateConfig({ activeBaseContour: contour });
            onCreateTrunkFromContour?.(contour);
          }}
        />
      </details>

      {/* 3. TRUNK, BRANCHES & ROOTS STRUCTURE + TEXTURES */}
      <details open className="bg-[#151e2c] border border-slate-800/80 rounded-lg p-3 space-y-2.5">
        <summary className="text-[11px] font-semibold uppercase tracking-wider text-amber-300 cursor-pointer select-none">
          🪵 Tronco, Ramas y Raíces (Opcional)
        </summary>

        <div className="space-y-2 pt-1">
          <div className="space-y-1">
            <label className="block text-[10px] text-slate-400">Textura / Corteza Tronco y Ramas</label>
            <select
              value={sculptConfig.trunkBarkType}
              onChange={(e) => onUpdateConfig({ trunkBarkType: e.target.value as BarkType })}
              className="w-full bg-[#0e1520] border border-slate-700 rounded px-2 py-1 text-[10px] text-slate-200"
            >
              {CURATED_BARK_TYPES.map((bk) => (
                <option key={bk} value={bk}>
                  {BARK_TYPE_META[bk]?.label || bk}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="flex items-center justify-between text-[10px] text-slate-300 bg-[#0e1520] px-2 py-1 rounded border border-slate-800">
              <span>Madera</span>
              <input
                type="color"
                value={sculptConfig.trunkColor}
                onChange={(e) => onUpdateConfig({ trunkColor: e.target.value })}
                className="w-6 h-4 bg-transparent border-0 cursor-pointer"
              />
            </label>
            <label className="flex items-center justify-between text-[10px] text-slate-300 bg-[#0e1520] px-2 py-1 rounded border border-slate-800">
              <span>Veta / Tono 2</span>
              <input
                type="color"
                value={sculptConfig.trunkSecondaryColor}
                onChange={(e) => onUpdateConfig({ trunkSecondaryColor: e.target.value })}
                className="w-6 h-4 bg-transparent border-0 cursor-pointer"
              />
            </label>
          </div>

          <CompactSlider
            label="Variación y Nudos Orgánicos"
            value={sculptConfig.trunkVariation}
            min={0}
            max={1}
            step={0.05}
            onChange={(v) => onUpdateConfig({ trunkVariation: v })}
          />
          <CompactSlider
            label="Rugosidad de Corteza"
            value={sculptConfig.trunkRoughness}
            min={0.1}
            max={1}
            step={0.05}
            onChange={(v) => onUpdateConfig({ trunkRoughness: v })}
          />
          {onChangeTextureRelief && (
            <CompactSlider
              label="Relieve 3D / Profundidad Textura"
              value={barkNormalRelief}
              min={0}
              max={3.5}
              step={0.05}
              unit="×"
              onChange={(v) => onChangeTextureRelief({ barkNormalRelief: v })}
            />
          )}
          <CompactSlider
            label="Conicidad / Afinamiento de Ramas"
            value={sculptConfig.branchTaper}
            min={0.1}
            max={1}
            step={0.05}
            onChange={(v) => onUpdateConfig({ branchTaper: v })}
          />
          <CompactSlider
            label="Auto-Ramitas Finas en Puntas"
            value={sculptConfig.autoSubTwigsDensity}
            min={0}
            max={1}
            step={0.05}
            onChange={(v) => onUpdateConfig({ autoSubTwigsDensity: v })}
          />

          <div className="pt-2 border-t border-slate-800 space-y-2">
            <label className="flex items-center justify-between text-[11px] font-semibold text-amber-200 cursor-pointer">
              <span>🌱 Incluir Raíces en el Tronco</span>
              <input
                type="checkbox"
                checked={sculptConfig.rootsEnabled}
                onChange={(e) => onUpdateConfig({ rootsEnabled: e.target.checked })}
                className="accent-amber-400"
              />
            </label>

            {sculptConfig.rootsEnabled && (
              <div className="space-y-2 pl-1 border-l-2 border-amber-500/40">
                <div className="space-y-1">
                  <label className="block text-[10px] text-amber-200 font-semibold">Estilo de Raíces en Tronco</label>
                  <select
                    value={sculptConfig.rootStyle || 'auto'}
                    onChange={(e) => onUpdateConfig({ rootStyle: e.target.value as SculptRootStyle })}
                    className="w-full bg-[#0e1520] border border-slate-700 rounded px-2 py-1 text-[10px] text-slate-200"
                  >
                    {(Object.keys(SCULPT_ROOT_STYLE_META) as SculptRootStyle[]).map((rs) => (
                      <option key={rs} value={rs}>
                        {SCULPT_ROOT_STYLE_META[rs].label}
                      </option>
                    ))}
                  </select>
                </div>
                <CompactSlider
                  label="Raíces Automáticas en Base"
                  value={sculptConfig.autoRootsCount}
                  min={0}
                  max={12}
                  step={1}
                  onChange={(v) => onUpdateConfig({ autoRootsCount: v })}
                />
                <CompactSlider
                  label="Longitud de Raíces"
                  value={sculptConfig.rootLength}
                  min={0.4}
                  max={2.4}
                  step={0.05}
                  unit="×"
                  onChange={(v) => onUpdateConfig({ rootLength: v })}
                />
                <CompactSlider
                  label="Grosor de Raíces"
                  value={sculptConfig.rootThickness}
                  min={0.4}
                  max={2.0}
                  step={0.05}
                  unit="×"
                  onChange={(v) => onUpdateConfig({ rootThickness: v })}
                />
                <CompactSlider
                  label="Deformidad y Serpenteo de Raíz"
                  value={sculptConfig.rootDeformation}
                  min={0.05}
                  max={1.0}
                  step={0.05}
                  onChange={(v) => onUpdateConfig({ rootDeformation: v })}
                />
                <div className="space-y-1">
                  <label className="block text-[10px] text-slate-400">Textura de Raíces</label>
                  <select
                    value={sculptConfig.rootBarkType}
                    onChange={(e) => onUpdateConfig({ rootBarkType: e.target.value as BarkType })}
                    className="w-full bg-[#0e1520] border border-slate-700 rounded px-2 py-1 text-[10px] text-slate-200"
                  >
                    {CURATED_BARK_TYPES.map((bk) => (
                      <option key={bk} value={bk}>
                        {BARK_TYPE_META[bk]?.label || bk}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2 items-center">
                  <label className="flex items-center justify-between text-[10px] text-slate-300 bg-[#0e1520] px-2 py-1 rounded border border-slate-800">
                    <span>Color Raíz</span>
                    <input
                      type="color"
                      value={sculptConfig.rootColor}
                      onChange={(e) => onUpdateConfig({ rootColor: e.target.value })}
                      className="w-6 h-4 bg-transparent border-0 cursor-pointer"
                    />
                  </label>
                  <CompactSlider
                    label="Variación Tonal"
                    value={sculptConfig.rootColorVariation}
                    min={0}
                    max={0.8}
                    step={0.05}
                    onChange={(v) => onUpdateConfig({ rootColorVariation: v })}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </details>

      {/* 3A. SPEEDTREE v9 FREEHAND SURFACE SCULPTING & PAINT FEATURE VERTICES */}
      <details open className="bg-[#151e2c] border border-emerald-500/35 rounded-lg p-3 space-y-2.5">
        <summary className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300 cursor-pointer select-none flex items-center justify-between">
          <span>🖌 Esculpido Libre 3D &amp; Subdivisión Local</span>
          <span className="text-[9.5px] px-1.5 py-0.2 rounded bg-emerald-950/80 border border-emerald-500/40 text-emerald-200">
            {(sculptConfig.surfaceSculptStamps?.length || 0) + (sculptConfig.detailZones?.length || 0)} trazos
          </span>
        </summary>

        <div className="space-y-2 pt-1">
          {/* 4 Modos de Pincel de Esculpido + Pincel de Subdivisión Local (Paint Feature Vertices) */}
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() =>
                onSetFreehandTool(freehandTool === 'surface_sculpt' ? 'none' : 'surface_sculpt')
              }
              className={`py-1.5 px-2 rounded text-[10px] font-semibold border transition cursor-pointer ${
                freehandTool === 'surface_sculpt'
                  ? 'bg-emerald-500 text-slate-950 border-emerald-300 shadow-sm'
                  : 'bg-[#0e1520] hover:bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
              }`}
            >
              {freehandTool === 'surface_sculpt' ? '✓ Pincel Esculpido ON' : '🖌 Pincel Esculpir 3D'}
            </button>
            <button
              type="button"
              onClick={() =>
                onSetFreehandTool(freehandTool === 'paint_detail' ? 'none' : 'paint_detail')
              }
              className={`py-1.5 px-2 rounded text-[10px] font-semibold border transition cursor-pointer ${
                freehandTool === 'paint_detail'
                  ? 'bg-violet-500 text-white border-violet-300 shadow-sm'
                  : 'bg-[#0e1520] hover:bg-violet-500/15 border-violet-500/40 text-violet-200'
              }`}
            >
              {freehandTool === 'paint_detail' ? '✓ Subdividiendo Zona' : '✦ Subdividir Zona'}
            </button>
          </div>

          {/* Modos Add / Subtract / Smooth / Set */}
          <div className="grid grid-cols-4 gap-1">
            {(
              [
                { id: 'add' as const, label: '+ Añadir', cls: 'bg-emerald-500/25 border-emerald-400 text-emerald-100' },
                { id: 'subtract' as const, label: '− Hundir', cls: 'bg-rose-500/25 border-rose-400 text-rose-100' },
                { id: 'smooth' as const, label: '≈ Suave', cls: 'bg-sky-500/25 border-sky-400 text-sky-100' },
                { id: 'set' as const, label: '═ Fijo', cls: 'bg-amber-500/25 border-amber-400 text-amber-100' },
              ]
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  onChangeSurfaceSculpt?.({ mode: m.id });
                  if (freehandTool !== 'surface_sculpt') onSetFreehandTool('surface_sculpt');
                }}
                className={`py-1 rounded text-[9.5px] font-semibold border transition cursor-pointer ${
                  surfaceSculptMode === m.id && freehandTool === 'surface_sculpt'
                    ? m.cls
                    : 'bg-[#0e1520] border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <CompactSlider
            label="Radio del Pincel (Aro Exterior)"
            value={surfaceSculptRadius}
            min={0.08}
            max={0.85}
            step={0.02}
            unit="m"
            onChange={(v) => onChangeSurfaceSculpt?.({ radius: v })}
          />
          <CompactSlider
            label="Caída / Falloff (Aro Interior)"
            value={surfaceSculptFalloff}
            min={0.15}
            max={0.90}
            step={0.05}
            onChange={(v) => onChangeSurfaceSculpt?.({ falloff: v })}
          />
          <CompactSlider
            label="Intensidad / Altura"
            value={surfaceSculptStrength}
            min={0.08}
            max={1.0}
            step={0.04}
            onChange={(v) => onChangeSurfaceSculpt?.({ strength: v })}
          />

          <label className="flex items-center justify-between text-[10px] text-slate-300 bg-[#0e1520] px-2 py-1.5 rounded border border-slate-800 cursor-pointer">
            <span>Proteger Esculpido en LOD Bajo/Medio</span>
            <input
              type="checkbox"
              checked={sculptConfig.preserveSculptInLod ?? true}
              onChange={(e) => onUpdateConfig({ preserveSculptInLod: e.target.checked })}
              className="accent-emerald-400 w-3.5 h-3.5 cursor-pointer"
            />
          </label>

          <p className="text-[9.5px] text-slate-400 leading-snug">
            Pinta primero con <strong className="text-violet-300">✦ Subdividir Zona</strong> para añadir polígonos solo donde esculpes. Mantén <strong className="text-amber-300">Shift</strong> al pintar para invertir Añadir/Hundir.
          </p>

          {((sculptConfig.surfaceSculptStamps?.length || 0) > 0 ||
            (sculptConfig.detailZones?.length || 0) > 0) && (
            <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-slate-800/80 text-[10px]">
              <span className="text-slate-400">
                Bultos: <strong className="text-emerald-300">{sculptConfig.surfaceSculptStamps?.length || 0}</strong> · Subdiv: <strong className="text-violet-300">{sculptConfig.detailZones?.length || 0}</strong>
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    const st = sculptConfig.surfaceSculptStamps || [];
                    if (st.length > 0) {
                      onUpdateConfig({ surfaceSculptStamps: st.slice(0, -1) });
                    }
                  }}
                  className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[9.5px]"
                >
                  ↶ Deshacer
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateConfig({ surfaceSculptStamps: [], detailZones: [] })
                  }
                  className="px-1.5 py-0.5 rounded bg-rose-950/70 hover:bg-rose-900/80 border border-rose-500/40 text-rose-200 text-[9.5px]"
                >
                  Limpiar
                </button>
              </div>
            </div>
          )}
        </div>
      </details>

      {/* 3B. WOOD KNOTS & BURLS (PROCEDURAL & MANUAL 3D PLACEMENT) */}
      <details open className="bg-[#151e2c] border border-slate-800/80 rounded-lg p-3 space-y-2.5">
        <summary className="text-[11px] font-semibold uppercase tracking-wider text-amber-300 cursor-pointer select-none flex items-center justify-between">
          <span>🪵 Nudos y Cicatrices de Madera (Burls)</span>
          <span className="text-[9.5px] px-1.5 py-0.2 rounded bg-amber-950/80 border border-amber-600/50 text-amber-200">
            {sculptConfig.knots?.enabled ?? true ? 'ACTIVO' : 'OFF'}
          </span>
        </summary>

        <div className="space-y-2 pt-1">
          <label className="flex items-center justify-between text-[10px] text-slate-300 bg-[#0e1520] px-2 py-1.5 rounded border border-slate-800">
            <span>Esculpir Nudos en Corteza y Horquillas</span>
            <input
              type="checkbox"
              checked={sculptConfig.knots?.enabled ?? true}
              onChange={(e) =>
                onUpdateConfig({
                  knots: {
                    enabled: e.target.checked,
                    density: sculptConfig.knots?.density ?? 0.45,
                    size: sculptConfig.knots?.size ?? 0.85,
                    holeDepth: sculptConfig.knots?.holeDepth ?? 0.65,
                    manualKnots: sculptConfig.knots?.manualKnots ?? [],
                  },
                })
              }
              className="rounded accent-amber-500"
            />
          </label>

          {(sculptConfig.knots?.enabled ?? true) && (
            <div className="space-y-2 pt-1 border-t border-slate-800/60">
              <CompactSlider
                label="Densidad de Nudos Automáticos"
                value={sculptConfig.knots?.density ?? 0.45}
                min={0}
                max={1}
                step={0.05}
                onChange={(v) =>
                  onUpdateConfig({
                    knots: {
                      ...(sculptConfig.knots || { enabled: true, size: 0.85, holeDepth: 0.65 }),
                      density: v,
                    },
                  })
                }
              />
              <CompactSlider
                label="Tamaño / Escala del Bulto"
                value={sculptConfig.knots?.size ?? 0.85}
                min={0.2}
                max={2.0}
                step={0.05}
                unit="×"
                onChange={(v) =>
                  onUpdateConfig({
                    knots: {
                      ...(sculptConfig.knots || { enabled: true, density: 0.45, holeDepth: 0.65 }),
                      size: v,
                    },
                  })
                }
              />
              <CompactSlider
                label="Profundidad de Cicatriz / Hueco"
                value={sculptConfig.knots?.holeDepth ?? 0.65}
                min={0}
                max={1.0}
                step={0.05}
                onChange={(v) =>
                  onUpdateConfig({
                    knots: {
                      ...(sculptConfig.knots || { enabled: true, density: 0.45, size: 0.85 }),
                      holeDepth: v,
                    },
                  })
                }
              />

              <div className="space-y-1">
                <span className="text-[10px] text-slate-400 font-medium">Tipo Anatómico de Nudo</span>
                <div className="grid grid-cols-3 gap-1">
                  {[
                    { id: 'callus_scar', label: '🍩 Callo' },
                    { id: 'branch_stub', label: '🪵 Muñón' },
                    { id: 'hollow_cavity', label: '🕳️ Cráter' },
                  ].map((kt) => {
                    const isSel = (sculptConfig.knots?.knotType ?? 'callus_scar') === kt.id;
                    return (
                      <button
                        key={kt.id}
                        type="button"
                        onClick={() =>
                          onUpdateConfig({
                            knots: {
                              ...(sculptConfig.knots || { enabled: true, density: 0.45, size: 0.85, holeDepth: 0.65 }),
                              knotType: kt.id as any,
                            },
                          })
                        }
                        className={`py-1 px-1.5 rounded text-[9.5px] font-medium border text-center transition-colors ${
                          isSel
                            ? 'bg-amber-600/90 text-white border-amber-400 shadow-sm'
                            : 'bg-[#0e1520] border-slate-700 text-slate-300 hover:border-amber-500/50'
                        }`}
                      >
                        {kt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {(sculptConfig.knots?.knotType === 'branch_stub' || (sculptConfig.knots?.stubLength ?? 0.45) > 0.1) && (
                <CompactSlider
                  label="Longitud de Tocón / Muñón"
                  value={sculptConfig.knots?.stubLength ?? 0.45}
                  min={0.1}
                  max={1.5}
                  step={0.05}
                  unit="×"
                  onChange={(v) =>
                    onUpdateConfig({
                      knots: {
                        ...(sculptConfig.knots || { enabled: true, density: 0.45, size: 0.85, holeDepth: 0.65 }),
                        stubLength: v,
                      },
                    })
                  }
                />
              )}

              <div className="pt-1 flex flex-col gap-1.5">
                <button
                  type="button"
                  onClick={() => onSetFreehandTool(freehandTool === 'wood_knot' ? 'none' : 'wood_knot')}
                  className={`w-full py-1.5 px-2 rounded text-[10px] font-semibold border cursor-pointer flex items-center justify-center gap-1.5 transition-colors ${
                    freehandTool === 'wood_knot'
                      ? 'bg-amber-500 text-slate-950 border-amber-300 shadow-sm'
                      : 'bg-[#0e1520] border-slate-700 text-amber-200 hover:border-amber-400/60'
                  }`}
                >
                  <span>🪵</span>
                  <span>{freehandTool === 'wood_knot' ? 'Colocando Nudo... Clic en Tronco/Rama' : 'Colocar Nudo Manual (Clic 3D)'}</span>
                </button>

                {(sculptConfig.knots?.manualKnots?.length ?? 0) > 0 && (
                  <div className="flex items-center justify-between bg-[#0e1520] px-2 py-1 rounded border border-slate-800 text-[9.5px]">
                    <span className="text-slate-300">
                      Nudos manuales: <strong className="text-amber-300">{sculptConfig.knots?.manualKnots?.length}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateConfig({
                          knots: {
                            ...(sculptConfig.knots || { enabled: true, density: 0.45, size: 0.85, holeDepth: 0.65 }),
                            manualKnots: [],
                          },
                        })
                      }
                      className="text-rose-400 hover:text-rose-300 underline cursor-pointer"
                    >
                      Limpiar
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </details>

      {/* 3C. TREE AGE & BOTANICAL STRUCTURES (EDAD DEL ÁRBOL & DESPERFECTOS DEL PASO DE LOS AÑOS) */}
      <details open className="bg-[#151e2c] border border-slate-800/80 rounded-lg p-3 space-y-2.5">
        <summary className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300 cursor-pointer select-none flex items-center justify-between">
          <span>🌳 Edad del Árbol & Desperfectos</span>
          <span className="text-[9.5px] px-1.5 py-0.2 rounded bg-emerald-950/80 border border-emerald-600/50 text-emerald-200">
            {sculptConfig.veteranTrunk?.treeAge !== undefined ? `${Math.round((sculptConfig.veteranTrunk.treeAge) * 100)}%` : 'MADURO'}
          </span>
        </summary>

        <div className="space-y-2.5 pt-1">
          {/* Quick presets for age */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10px] text-slate-400">
              <span>Etapa de Vida</span>
              <span className="text-emerald-300 font-mono text-[9.5px]">
                {(() => {
                  const a = sculptConfig.veteranTrunk?.treeAge ?? 0.5;
                  if (a < 0.25) return '🌱 Joven / Esbelto';
                  if (a < 0.65) return '🌳 Maduro / Vigoroso';
                  if (a < 0.85) return '🪵 Centenario / Rugoso';
                  return '🪓 Milenario / Ahuecado';
                })()}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1">
              {[
                {
                  label: '🌱 Joven',
                  cfg: { treeAge: 0.1, lenticelsIntensity: 0.3, fissureDepth: 0.1, barkPeeling: 0.05, defensiveSpines: 0, leafScars: 0.1, resinExudation: 0, adventitiousRoots: 0, lichenCoverage: 0.05, mossCoverage: 0.1, bracketFungi: 0, hollowTrunkCavity: 0 },
                },
                {
                  label: '🌳 Adulto',
                  cfg: { treeAge: 0.5, lenticelsIntensity: 0.45, fissureDepth: 0.45, barkPeeling: 0.25, defensiveSpines: 0.1, leafScars: 0.35, resinExudation: 0.2, adventitiousRoots: 0.1, lichenCoverage: 0.3, mossCoverage: 0.35, bracketFungi: 0.1, hollowTrunkCavity: 0.15 },
                },
                {
                  label: '🪵 Centenario',
                  cfg: { treeAge: 0.78, lenticelsIntensity: 0.6, fissureDepth: 0.75, barkPeeling: 0.55, defensiveSpines: 0.2, leafScars: 0.5, resinExudation: 0.45, adventitiousRoots: 0.35, lichenCoverage: 0.6, mossCoverage: 0.65, bracketFungi: 0.4, hollowTrunkCavity: 0.45 },
                },
                {
                  label: '🪓 Milenario',
                  cfg: { treeAge: 1.0, lenticelsIntensity: 0.7, fissureDepth: 0.95, barkPeeling: 0.8, defensiveSpines: 0.3, leafScars: 0.7, resinExudation: 0.7, adventitiousRoots: 0.6, lichenCoverage: 0.85, mossCoverage: 0.9, bracketFungi: 0.8, hollowTrunkCavity: 0.85 },
                },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() =>
                    onUpdateConfig({
                      veteranTrunk: {
                        ...(sculptConfig.veteranTrunk || {}),
                        ...preset.cfg,
                      },
                    })
                  }
                  className="py-1 px-1 rounded text-[9.5px] font-medium bg-[#0e1520] hover:bg-slate-800 border border-slate-700 hover:border-emerald-500/60 text-slate-300 transition-colors text-center"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <CompactSlider
            label="Edad General del Árbol (Senescencia)"
            value={sculptConfig.veteranTrunk?.treeAge ?? 0.5}
            min={0}
            max={1}
            step={0.05}
            onChange={(v) =>
              onUpdateConfig({
                veteranTrunk: {
                  ...(sculptConfig.veteranTrunk || {}),
                  treeAge: v,
                },
              })
            }
          />

          <div className="space-y-2 pt-1 border-t border-slate-800/60">
            <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide">
              Estructuras Propias del Árbol
            </span>

            <CompactSlider
              label="Lenticelas (Poros / Rayas transversales)"
              value={sculptConfig.veteranTrunk?.lenticelsIntensity ?? 0.3}
              min={0}
              max={1}
              step={0.05}
              onChange={(v) =>
                onUpdateConfig({
                  veteranTrunk: {
                    ...(sculptConfig.veteranTrunk || {}),
                    lenticelsIntensity: v,
                  },
                })
              }
            />

            <CompactSlider
              label="Grietas y Fisuras Profundas"
              value={sculptConfig.veteranTrunk?.fissureDepth ?? 0.45}
              min={0}
              max={1}
              step={0.05}
              onChange={(v) =>
                onUpdateConfig({
                  veteranTrunk: {
                    ...(sculptConfig.veteranTrunk || {}),
                    fissureDepth: v,
                  },
                })
              }
            />

            <CompactSlider
              label="Placas o Escamas Desprendidas"
              value={sculptConfig.veteranTrunk?.barkPeeling ?? 0.25}
              min={0}
              max={1}
              step={0.05}
              onChange={(v) =>
                onUpdateConfig({
                  veteranTrunk: {
                    ...(sculptConfig.veteranTrunk || {}),
                    barkPeeling: v,
                  },
                })
              }
            />

            <CompactSlider
              label="Espinas o Aguijones Defensivos"
              value={sculptConfig.veteranTrunk?.defensiveSpines ?? 0}
              min={0}
              max={1}
              step={0.05}
              onChange={(v) =>
                onUpdateConfig({
                  veteranTrunk: {
                    ...(sculptConfig.veteranTrunk || {}),
                    defensiveSpines: v,
                  },
                })
              }
            />

            <CompactSlider
              label="Exudaciones de Resina / Savia Ámbar"
              value={sculptConfig.veteranTrunk?.resinExudation ?? 0.15}
              min={0}
              max={1}
              step={0.05}
              onChange={(v) =>
                onUpdateConfig({
                  veteranTrunk: {
                    ...(sculptConfig.veteranTrunk || {}),
                    resinExudation: v,
                  },
                })
              }
            />

            <CompactSlider
              label="Hongos Yesqueros en Repisa (Fomes / Ganoderma)"
              value={sculptConfig.veteranTrunk?.bracketFungi ?? 0.15}
              min={0}
              max={1}
              step={0.05}
              onChange={(v) =>
                onUpdateConfig({
                  veteranTrunk: {
                    ...(sculptConfig.veteranTrunk || {}),
                    bracketFungi: v,
                  },
                })
              }
            />

            <CompactSlider
              label="Cavidad Hueca / Tronco Hueco de Vejez"
              value={sculptConfig.veteranTrunk?.hollowTrunkCavity ?? 0.2}
              min={0}
              max={1}
              step={0.05}
              onChange={(v) =>
                onUpdateConfig({
                  veteranTrunk: {
                    ...(sculptConfig.veteranTrunk || {}),
                    hollowTrunkCavity: v,
                  },
                })
              }
            />

            <CompactSlider
              label="Musgos y Hepáticas Basales"
              value={sculptConfig.veteranTrunk?.mossCoverage ?? 0.3}
              min={0}
              max={1}
              step={0.05}
              onChange={(v) =>
                onUpdateConfig({
                  veteranTrunk: {
                    ...(sculptConfig.veteranTrunk || {}),
                    mossCoverage: v,
                  },
                })
              }
            />

            <CompactSlider
              label="Líquenes en Corteza"
              value={sculptConfig.veteranTrunk?.lichenCoverage ?? 0.3}
              min={0}
              max={1}
              step={0.05}
              onChange={(v) =>
                onUpdateConfig({
                  veteranTrunk: {
                    ...(sculptConfig.veteranTrunk || {}),
                    lichenCoverage: v,
                  },
                })
              }
            />
          </div>
        </div>
      </details>
      <div className="bg-[#151e2c] border border-slate-800/80 rounded-lg p-3 space-y-2.5">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-lime-300">
          🌿 Capas Combinables (Texturas & Sliders)
        </div>

        <div className="grid grid-cols-4 gap-1">
          {(
            [
              { id: 'leaves', label: '🍃 Hojas', on: sculptConfig.leaves.enabled },
              { id: 'flowers', label: '🌸 Flores', on: sculptConfig.flowers.enabled },
              { id: 'seeds', label: '🌰 Semillas', on: sculptConfig.seeds.enabled },
              { id: 'fruits', label: '🍎 Frutos', on: sculptConfig.fruits.enabled },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setLayerTab(t.id)}
              className={`px-1 py-1.5 rounded text-[9.5px] font-semibold border cursor-pointer flex flex-col items-center gap-0.5 transition-colors ${
                layerTab === t.id
                  ? 'bg-[#1c2c3e] border-emerald-400 text-white'
                  : 'bg-[#0e1520] border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              <span>{t.label}</span>
              <span
                className={`text-[8px] px-1 rounded ${
                  t.on ? 'bg-emerald-500/25 text-emerald-300' : 'bg-slate-800 text-slate-500'
                }`}
              >
                {t.on ? 'ON' : 'OFF'}
              </span>
            </button>
          ))}
        </div>

        {/* LEAVES LAYER */}
        {layerTab === 'leaves' && (
          <div className="space-y-2 pt-1">
            {onOpenLeafDesigner && (
              <div className="bg-[#0d1924] border border-emerald-500/35 rounded p-2 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-semibold text-emerald-300 truncate">
                    {hasCustomLeafActive
                      ? `🍃 Activa: ${customLeafName || 'Hoja Personalizada'}`
                      : '🍃 Usa tu propio diseño 3D de hoja'}
                  </span>
                  {hasCustomLeafActive && onClearCustomLeaf && (
                    <button
                      type="button"
                      onClick={onClearCustomLeaf}
                      className="text-[9px] text-rose-300 hover:text-rose-200 underline cursor-pointer shrink-0"
                    >
                      Quitar
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={onOpenLeafDesigner}
                  className="w-full py-1 rounded bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/50 text-emerald-200 text-[10px] font-semibold cursor-pointer"
                >
                  ✏️ Abrir Diseñador de Hojas
                </button>
              </div>
            )}

            <label className="flex items-center justify-between text-[11px] font-semibold text-emerald-300 cursor-pointer">
              <span>Activar Hojas en Árbol</span>
              <input
                type="checkbox"
                checked={sculptConfig.leaves.enabled}
                onChange={(e) =>
                  onUpdateConfig({
                    leaves: { ...sculptConfig.leaves, enabled: e.target.checked },
                  })
                }
                className="accent-emerald-400"
              />
            </label>

            <div className="space-y-1">
              <label className="block text-[10px] text-slate-400">Tipo de Hoja / Palma / Acícula</label>
              <select
                value={sculptConfig.leaves.shape}
                onChange={(e) =>
                  onUpdateConfig({
                    leaves: {
                      ...sculptConfig.leaves,
                      shape: e.target.value as CustomSculptTreeConfig['leaves']['shape'],
                    },
                  })
                }
                className="w-full bg-[#0e1520] border border-slate-700 rounded px-2 py-1 text-[10px] text-slate-200"
              >
                {renderSculptLeafShapeOptgroups()}
              </select>
            </div>

            <div className="space-y-1">
              <label className="block text-[10px] text-slate-400">Textura / Shader de Hojas</label>
              <select
                value={sculptConfig.leaves.tonalMode}
                onChange={(e) =>
                  onUpdateConfig({
                    leaves: { ...sculptConfig.leaves, tonalMode: e.target.value as TonalShaderMode },
                  })
                }
                className="w-full bg-[#0e1520] border border-slate-700 rounded px-2 py-1 text-[10px] text-slate-200"
              >
                {(Object.keys(TONAL_SHADER_META) as TonalShaderMode[]).map((tm) => (
                  <option key={tm} value={tm}>
                    {TONAL_SHADER_META[tm].label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="flex items-center justify-between text-[10px] text-slate-300 bg-[#0e1520] px-2 py-1 rounded border border-slate-800">
                <span>Base</span>
                <input
                  type="color"
                  value={sculptConfig.leaves.colorMain}
                  onChange={(e) =>
                    onUpdateConfig({
                      leaves: { ...sculptConfig.leaves, colorMain: e.target.value },
                    })
                  }
                  className="w-6 h-4 bg-transparent border-0 cursor-pointer"
                />
              </label>
              <label className="flex items-center justify-between text-[10px] text-slate-300 bg-[#0e1520] px-2 py-1 rounded border border-slate-800">
                <span>Punta</span>
                <input
                  type="color"
                  value={sculptConfig.leaves.colorTip}
                  onChange={(e) =>
                    onUpdateConfig({
                      leaves: { ...sculptConfig.leaves, colorTip: e.target.value },
                    })
                  }
                  className="w-6 h-4 bg-transparent border-0 cursor-pointer"
                />
              </label>
            </div>

            <CompactSlider
              label="Densidad de Hojas"
              value={sculptConfig.leaves.density}
              min={0.1}
              max={1.6}
              step={0.05}
              unit="×"
              onChange={(v) =>
                onUpdateConfig({ leaves: { ...sculptConfig.leaves, density: v } })
              }
            />
            <CompactSlider
              label="Tamaño de Hoja"
              value={sculptConfig.leaves.scale}
              min={0.25}
              max={2.4}
              step={0.05}
              unit="×"
              onChange={(v) =>
                onUpdateConfig({ leaves: { ...sculptConfig.leaves, scale: v } })
              }
            />
            <CompactSlider
              label="Variación de Tamaño y Color"
              value={sculptConfig.leaves.variation}
              min={0}
              max={1}
              step={0.05}
              onChange={(v) =>
                onUpdateConfig({ leaves: { ...sculptConfig.leaves, variation: v } })
              }
            />
            <CompactSlider
              label="Caída por Gravedad"
              value={sculptConfig.leaves.gravityDroop}
              min={-0.3}
              max={1}
              step={0.05}
              onChange={(v) =>
                onUpdateConfig({ leaves: { ...sculptConfig.leaves, gravityDroop: v } })
              }
            />
            <CompactSlider
              label="Translucidez PBR"
              value={sculptConfig.leaves.translucency}
              min={0}
              max={1}
              step={0.05}
              onChange={(v) =>
                onUpdateConfig({ leaves: { ...sculptConfig.leaves, translucency: v } })
              }
            />
            <CompactSlider
              label="Brillo / Cerificado"
              value={sculptConfig.leaves.glossiness}
              min={0}
              max={1}
              step={0.05}
              onChange={(v) =>
                onUpdateConfig({ leaves: { ...sculptConfig.leaves, glossiness: v } })
              }
            />
            <div className="flex items-center justify-between gap-2 pt-1 text-[10px]">
              <select
                value={sculptConfig.leaves.minBranchLevel}
                onChange={(e) =>
                  onUpdateConfig({
                    leaves: { ...sculptConfig.leaves, minBranchLevel: Number(e.target.value) },
                  })
                }
                className="bg-[#0e1520] border border-slate-700 rounded px-1.5 py-1 text-slate-200"
              >
                <option value={0}>Todo el árbol</option>
                <option value={1}>Ramas y Ramitas</option>
                <option value={2}>Solo Ramitas Exteriores</option>
              </select>
              <label className="flex items-center gap-1 text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sculptConfig.leaves.onlyOnTips}
                  onChange={(e) =>
                    onUpdateConfig({
                      leaves: { ...sculptConfig.leaves, onlyOnTips: e.target.checked },
                    })
                  }
                  className="accent-emerald-400"
                />
                Solo en puntas
              </label>
            </div>
          </div>
        )}

        {/* FLOWERS LAYER */}
        {layerTab === 'flowers' && (
          <div className="space-y-2 pt-1">
            <label className="flex items-center justify-between text-[11px] font-semibold text-pink-300 cursor-pointer">
              <span>Activar Flores 3D</span>
              <input
                type="checkbox"
                checked={sculptConfig.flowers.enabled}
                onChange={(e) =>
                  onUpdateConfig({
                    flowers: { ...sculptConfig.flowers, enabled: e.target.checked },
                  })
                }
                className="accent-pink-400"
              />
            </label>

            <div className="space-y-1">
              <label className="block text-[10px] text-slate-400">Especie de Flor 3D</label>
              <select
                value={sculptConfig.flowers.type}
                onChange={(e) => {
                  const t = e.target.value as Exclude<VineFlowerType, 'none'>;
                  const meta = VINE_FLOWER_TYPE_META[t];
                  onUpdateConfig({
                    flowers: {
                      ...sculptConfig.flowers,
                      enabled: true,
                      type: t,
                      colorPetal: meta.defaultPetal,
                      colorCenter: meta.defaultCenter,
                    },
                  });
                }}
                className="w-full bg-[#0e1520] border border-slate-700 rounded px-2 py-1 text-[10px] text-slate-200"
              >
                {(Object.keys(VINE_FLOWER_TYPE_META) as VineFlowerType[])
                  .filter((k): k is Exclude<VineFlowerType, 'none'> => k !== 'none')
                  .map((k) => (
                    <option key={k} value={k}>
                      {VINE_FLOWER_TYPE_META[k].label}
                    </option>
                  ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="block text-[10px] text-slate-400">Textura / Shader de Pétalos</label>
              <select
                value={sculptConfig.flowers.tonalMode}
                onChange={(e) =>
                  onUpdateConfig({
                    flowers: {
                      ...sculptConfig.flowers,
                      tonalMode: e.target.value as TonalShaderMode,
                    },
                  })
                }
                className="w-full bg-[#0e1520] border border-slate-700 rounded px-2 py-1 text-[10px] text-slate-200"
              >
                {(Object.keys(TONAL_SHADER_META) as TonalShaderMode[]).map((tm) => (
                  <option key={tm} value={tm}>
                    {TONAL_SHADER_META[tm].label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="flex items-center justify-between text-[10px] text-slate-300 bg-[#0e1520] px-2 py-1 rounded border border-slate-800">
                <span>Pétalos</span>
                <input
                  type="color"
                  value={sculptConfig.flowers.colorPetal}
                  onChange={(e) =>
                    onUpdateConfig({
                      flowers: { ...sculptConfig.flowers, colorPetal: e.target.value },
                    })
                  }
                  className="w-6 h-4 bg-transparent border-0 cursor-pointer"
                />
              </label>
              <label className="flex items-center justify-between text-[10px] text-slate-300 bg-[#0e1520] px-2 py-1 rounded border border-slate-800">
                <span>Centro</span>
                <input
                  type="color"
                  value={sculptConfig.flowers.colorCenter}
                  onChange={(e) =>
                    onUpdateConfig({
                      flowers: { ...sculptConfig.flowers, colorCenter: e.target.value },
                    })
                  }
                  className="w-6 h-4 bg-transparent border-0 cursor-pointer"
                />
              </label>
            </div>

            <CompactSlider
              label="Cantidad de Flores"
              value={sculptConfig.flowers.density}
              min={0.1}
              max={1.5}
              step={0.05}
              unit="×"
              onChange={(v) =>
                onUpdateConfig({ flowers: { ...sculptConfig.flowers, density: v } })
              }
            />
            <CompactSlider
              label="Tamaño Floral"
              value={sculptConfig.flowers.scale}
              min={0.25}
              max={2.4}
              step={0.05}
              unit="×"
              onChange={(v) =>
                onUpdateConfig({ flowers: { ...sculptConfig.flowers, scale: v } })
              }
            />
            <CompactSlider
              label="Variación de Color / Escala"
              value={sculptConfig.flowers.variation}
              min={0}
              max={1}
              step={0.05}
              onChange={(v) =>
                onUpdateConfig({ flowers: { ...sculptConfig.flowers, variation: v } })
              }
            />
            <CompactSlider
              label="Caída por Gravedad"
              value={sculptConfig.flowers.gravityDroop}
              min={-0.3}
              max={1}
              step={0.05}
              onChange={(v) =>
                onUpdateConfig({ flowers: { ...sculptConfig.flowers, gravityDroop: v } })
              }
            />
            <CompactSlider
              label="Translucidez / Seda"
              value={sculptConfig.flowers.translucency}
              min={0}
              max={1}
              step={0.05}
              onChange={(v) =>
                onUpdateConfig({ flowers: { ...sculptConfig.flowers, translucency: v } })
              }
            />
          </div>
        )}

        {/* SEEDS LAYER */}
        {layerTab === 'seeds' && (
          <div className="space-y-2 pt-1">
            <label className="flex items-center justify-between text-[11px] font-semibold text-amber-300 cursor-pointer">
              <span>Activar Semillas / Piñas</span>
              <input
                type="checkbox"
                checked={sculptConfig.seeds.enabled}
                onChange={(e) =>
                  onUpdateConfig({
                    seeds: { ...sculptConfig.seeds, enabled: e.target.checked },
                  })
                }
                className="accent-amber-400"
              />
            </label>

            <div className="space-y-1">
              <label className="block text-[10px] text-slate-400">Tipo de Semilla 3D</label>
              <select
                value={sculptConfig.seeds.type}
                onChange={(e) => {
                  const t = e.target.value as Exclude<SculptSeedType, 'none'>;
                  const meta = SCULPT_SEED_TYPE_META[t];
                  onUpdateConfig({
                    seeds: {
                      ...sculptConfig.seeds,
                      enabled: true,
                      type: t,
                      colorMain: meta.defaultMain,
                      colorAccent: meta.defaultAccent,
                    },
                  });
                }}
                className="w-full bg-[#0e1520] border border-slate-700 rounded px-2 py-1 text-[10px] text-slate-200"
              >
                {(
                  Object.keys(SCULPT_SEED_TYPE_META) as Array<Exclude<SculptSeedType, 'none'>>
                ).map((k) => (
                  <option key={k} value={k}>
                    {SCULPT_SEED_TYPE_META[k].label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="block text-[10px] text-slate-400">Textura / Shader de Semillas</label>
              <select
                value={sculptConfig.seeds.tonalMode}
                onChange={(e) =>
                  onUpdateConfig({
                    seeds: { ...sculptConfig.seeds, tonalMode: e.target.value as TonalShaderMode },
                  })
                }
                className="w-full bg-[#0e1520] border border-slate-700 rounded px-2 py-1 text-[10px] text-slate-200"
              >
                {(Object.keys(TONAL_SHADER_META) as TonalShaderMode[]).map((tm) => (
                  <option key={tm} value={tm}>
                    {TONAL_SHADER_META[tm].label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="flex items-center justify-between text-[10px] text-slate-300 bg-[#0e1520] px-2 py-1 rounded border border-slate-800">
                <span>Principal</span>
                <input
                  type="color"
                  value={sculptConfig.seeds.colorMain}
                  onChange={(e) =>
                    onUpdateConfig({
                      seeds: { ...sculptConfig.seeds, colorMain: e.target.value },
                    })
                  }
                  className="w-6 h-4 bg-transparent border-0 cursor-pointer"
                />
              </label>
              <label className="flex items-center justify-between text-[10px] text-slate-300 bg-[#0e1520] px-2 py-1 rounded border border-slate-800">
                <span>Acento</span>
                <input
                  type="color"
                  value={sculptConfig.seeds.colorAccent}
                  onChange={(e) =>
                    onUpdateConfig({
                      seeds: { ...sculptConfig.seeds, colorAccent: e.target.value },
                    })
                  }
                  className="w-6 h-4 bg-transparent border-0 cursor-pointer"
                />
              </label>
            </div>

            <CompactSlider
              label="Densidad de Semillas"
              value={sculptConfig.seeds.density}
              min={0.1}
              max={1.5}
              step={0.05}
              unit="×"
              onChange={(v) =>
                onUpdateConfig({ seeds: { ...sculptConfig.seeds, density: v } })
              }
            />
            <CompactSlider
              label="Tamaño"
              value={sculptConfig.seeds.scale}
              min={0.25}
              max={2.4}
              step={0.05}
              unit="×"
              onChange={(v) =>
                onUpdateConfig({ seeds: { ...sculptConfig.seeds, scale: v } })
              }
            />
            <CompactSlider
              label="Variación"
              value={sculptConfig.seeds.variation}
              min={0}
              max={1}
              step={0.05}
              onChange={(v) =>
                onUpdateConfig({ seeds: { ...sculptConfig.seeds, variation: v } })
              }
            />
            <CompactSlider
              label="Caída por Gravedad"
              value={sculptConfig.seeds.gravityDroop}
              min={0}
              max={1}
              step={0.05}
              onChange={(v) =>
                onUpdateConfig({ seeds: { ...sculptConfig.seeds, gravityDroop: v } })
              }
            />
          </div>
        )}

        {/* FRUITS LAYER */}
        {layerTab === 'fruits' && (
          <div className="space-y-2 pt-1">
            <label className="flex items-center justify-between text-[11px] font-semibold text-rose-300 cursor-pointer">
              <span>Activar Frutos 3D</span>
              <input
                type="checkbox"
                checked={sculptConfig.fruits.enabled}
                onChange={(e) =>
                  onUpdateConfig({
                    fruits: { ...sculptConfig.fruits, enabled: e.target.checked },
                  })
                }
                className="accent-rose-400"
              />
            </label>

            <div className="space-y-1">
              <label className="block text-[10px] text-slate-400">Tipo de Fruto 3D</label>
              <select
                value={sculptConfig.fruits.type}
                onChange={(e) => {
                  const t = e.target.value as Exclude<SculptFruitType, 'none'>;
                  const meta = SCULPT_FRUIT_TYPE_META[t];
                  onUpdateConfig({
                    fruits: {
                      ...sculptConfig.fruits,
                      enabled: true,
                      type: t,
                      colorMain: meta.defaultMain,
                      colorHighlight: meta.defaultHighlight,
                    },
                  });
                }}
                className="w-full bg-[#0e1520] border border-slate-700 rounded px-2 py-1 text-[10px] text-slate-200"
              >
                {(
                  Object.keys(SCULPT_FRUIT_TYPE_META) as Array<Exclude<SculptFruitType, 'none'>>
                ).map((k) => (
                  <option key={k} value={k}>
                    {SCULPT_FRUIT_TYPE_META[k].label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="block text-[10px] text-slate-400">Textura / Shader de Piel</label>
              <select
                value={sculptConfig.fruits.tonalMode}
                onChange={(e) =>
                  onUpdateConfig({
                    fruits: { ...sculptConfig.fruits, tonalMode: e.target.value as TonalShaderMode },
                  })
                }
                className="w-full bg-[#0e1520] border border-slate-700 rounded px-2 py-1 text-[10px] text-slate-200"
              >
                {(Object.keys(TONAL_SHADER_META) as TonalShaderMode[]).map((tm) => (
                  <option key={tm} value={tm}>
                    {TONAL_SHADER_META[tm].label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="flex items-center justify-between text-[10px] text-slate-300 bg-[#0e1520] px-2 py-1 rounded border border-slate-800">
                <span>Fruto</span>
                <input
                  type="color"
                  value={sculptConfig.fruits.colorMain}
                  onChange={(e) =>
                    onUpdateConfig({
                      fruits: { ...sculptConfig.fruits, colorMain: e.target.value },
                    })
                  }
                  className="w-6 h-4 bg-transparent border-0 cursor-pointer"
                />
              </label>
              <label className="flex items-center justify-between text-[10px] text-slate-300 bg-[#0e1520] px-2 py-1 rounded border border-slate-800">
                <span>Reflejo</span>
                <input
                  type="color"
                  value={sculptConfig.fruits.colorHighlight}
                  onChange={(e) =>
                    onUpdateConfig({
                      fruits: { ...sculptConfig.fruits, colorHighlight: e.target.value },
                    })
                  }
                  className="w-6 h-4 bg-transparent border-0 cursor-pointer"
                />
              </label>
            </div>

            <CompactSlider
              label="Cantidad de Frutos"
              value={sculptConfig.fruits.density}
              min={0.1}
              max={1.5}
              step={0.05}
              unit="×"
              onChange={(v) =>
                onUpdateConfig({ fruits: { ...sculptConfig.fruits, density: v } })
              }
            />
            <CompactSlider
              label="Tamaño de Frutos"
              value={sculptConfig.fruits.scale}
              min={0.25}
              max={2.4}
              step={0.05}
              unit="×"
              onChange={(v) =>
                onUpdateConfig({ fruits: { ...sculptConfig.fruits, scale: v } })
              }
            />
            <CompactSlider
              label="Variación de Color"
              value={sculptConfig.fruits.variation}
              min={0}
              max={1}
              step={0.05}
              onChange={(v) =>
                onUpdateConfig({ fruits: { ...sculptConfig.fruits, variation: v } })
              }
            />
            <CompactSlider
              label="Peso / Gravedad"
              value={sculptConfig.fruits.gravityDroop}
              min={0.1}
              max={1}
              step={0.05}
              onChange={(v) =>
                onUpdateConfig({ fruits: { ...sculptConfig.fruits, gravityDroop: v } })
              }
            />
            <CompactSlider
              label="Brillo / Jugosidad"
              value={sculptConfig.fruits.glossiness}
              min={0}
              max={1}
              step={0.05}
              onChange={(v) =>
                onUpdateConfig({ fruits: { ...sculptConfig.fruits, glossiness: v } })
              }
            />
          </div>
        )}
      </div>

      {/* 5. PHYSICS: GRAVITY & DIRECTIONAL WIND */}
      <details open className="bg-[#151e2c] border border-slate-800/80 rounded-lg p-3 space-y-2.5">
        <summary className="text-[11px] font-semibold uppercase tracking-wider text-cyan-300 cursor-pointer select-none">
          🌬️ Física: Gravedad y Viento 3D
        </summary>
        <div className="space-y-2 pt-1">
          <CompactSlider
            label="Gravedad Estructural (-Arriba / +Caída Llorona)"
            value={sculptConfig.gravityStrength}
            min={-1.0}
            max={1.5}
            step={0.05}
            onChange={(v) => onUpdateConfig({ gravityStrength: v })}
          />
          <CompactSlider
            label="Inclinación Permanente por Viento"
            value={sculptConfig.windStaticBend}
            min={-0.6}
            max={1.5}
            step={0.05}
            onChange={(v) => onUpdateConfig({ windStaticBend: v })}
          />
          <CompactSlider
            label="Dirección del Viento (Brújula)"
            value={sculptConfig.windDirectionDeg}
            min={0}
            max={360}
            step={5}
            unit="°"
            onChange={(v) => onUpdateConfig({ windDirectionDeg: v })}
          />

          <div className="pt-2 border-t border-slate-800 space-y-2">
            <label className="flex items-center justify-between text-[11px] font-semibold text-cyan-200 cursor-pointer">
              <span>🌬️ Viento Animado en Vivo</span>
              <input
                type="checkbox"
                checked={windEnabled}
                onChange={(e) => onChangeWindAnim({ windEnabled: e.target.checked })}
                className="accent-cyan-400"
              />
            </label>
            <CompactSlider
              label="Fuerza de Oscilación"
              value={windStrength}
              min={0}
              max={2.2}
              step={0.05}
              unit="×"
              onChange={(v) => onChangeWindAnim({ windStrength: v, windEnabled: v > 0.02 })}
            />
            <CompactSlider
              label="Ráfagas / Turbulencia"
              value={windTurbulence}
              min={0}
              max={1.5}
              step={0.05}
              onChange={(v) => onChangeWindAnim({ windTurbulence: v })}
            />
          </div>
        </div>
      </details>

      {onChangeEcosystemBase && (
        <details open className="bg-[#121c2c] border border-cyan-500/35 rounded-lg overflow-hidden group">
          <summary className="px-3 py-2 bg-[#162438] cursor-pointer flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-cyan-300 select-none">
            <span>🏝️ Base / Fondo 3D (Arrecife, Arena, Bosque)</span>
            <span className="text-[10px] text-slate-400 group-open:rotate-180 transition-transform">
              ▾
            </span>
          </summary>
          <div className="p-3 bg-[#0f1722]">
            <EcosystemBaseSelector
              ecosystemBase={ecosystemBase}
              ecosystemBaseScale={ecosystemBaseScale}
              showGroundDisk={showGroundDisk}
              includeBaseInExport={includeBaseInExport}
              onChangeBase={(eb) =>
                onChangeEcosystemBase({ showGroundDisk: true, ecosystemBase: eb })
              }
              onChangeScale={(sc) => onChangeEcosystemBase({ ecosystemBaseScale: sc })}
              onToggleVisible={(vis) => onChangeEcosystemBase({ showGroundDisk: vis })}
              onToggleIncludeExport={(inc) =>
                onChangeEcosystemBase({ includeBaseInExport: inc })
              }
              compact
            />
          </div>
        </details>
      )}
    </div>
  );
};
