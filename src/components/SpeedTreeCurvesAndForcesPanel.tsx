import React, { useMemo, useState } from 'react';
import {
  BranchNodeOverride,
  GroveSimulationConfig,
  LeafCardBakeConfig,
  MeshForceMode,
  MeshForceShape,
  OrganTopologyConfig,
  ProceduralBranchNodeInfo,
  SelectiveSeedsConfig,
  SpatialForcesConfig,
  SpeedTreeCurvesConfig,
  TreeParams,
  TwigPhyllotaxis,
} from '../types/botany';
import {
  DEFAULT_ORGAN_TOPOLOGY,
  DEFAULT_SPATIAL_FORCES,
  DEFAULT_SPEEDTREE_CURVES,
  ORGAN_TOPOLOGY_PRESETS,
  SPEEDTREE_CURVE_PRESETS,
} from '../utils/speedTreeCurves';
import {
  DEFAULT_LEAF_CARD_BAKE,
  getOrBakeLeafCardAtlas,
} from '../engine/leafCardBaker';
import { DEFAULT_GROVE_SIM } from '../engine/groveSimulation';
import { CurveEditor } from './CurveEditor';

interface SpeedTreeCurvesAndForcesPanelProps {
  params: TreeParams;
  onUpdateCurves: (next: SpeedTreeCurvesConfig) => void;
  onUpdateForces: (next: SpatialForcesConfig) => void;
  onUpdateOrganTopology: (next: OrganTopologyConfig) => void;
  onUpdateLeafCardBake: (next: LeafCardBakeConfig) => void;
  onUpdateSelectiveSeeds: (next: SelectiveSeedsConfig) => void;
  onUpdateBranchOverrides: (next: Record<string, BranchNodeOverride>) => void;
  onUpdateGroveSim: (next: GroveSimulationConfig) => void;
  proceduralBranchNodes: ProceduralBranchNodeInfo[];
  selectedBranchId: string | null;
  branchPickMode: boolean;
  onToggleBranchPickMode: () => void;
  onSelectBranchId: (id: string | null) => void;
}

type CurveTabKey =
  | 'trunkRadiusProfile'
  | 'branchGravityProfile'
  | 'parentLengthCurve'
  | 'parentAngleCurve';

const CURVE_TABS: Array<{
  key: CurveTabKey;
  label: string;
  badge: string;
  accent: string;
  xLeft: string;
  xRight: string;
  yBot: string;
  yTop: string;
  hint: string;
}> = [
  {
    key: 'trunkRadiusProfile',
    label: 'Perfil Tronco',
    badge: 'Profile',
    accent: '#10b981',
    xLeft: 'Base 0.0',
    xRight: 'Ápice 1.0',
    yBot: 'Fino',
    yTop: 'Grueso',
    hint: 'Modula el grosor del tronco desde el contrafuerte basal hasta la punta.',
  },
  {
    key: 'branchGravityProfile',
    label: 'Gravedad Rama',
    badge: 'Profile',
    accent: '#38bdf8',
    xLeft: 'Origen 0.0',
    xRight: 'Punta 1.0',
    yBot: 'Caída',
    yTop: 'Elevación',
    hint: '0.5 = recta, <0.5 = caída tipo sauce llorón, >0.5 = puntas elevadas.',
  },
  {
    key: 'parentLengthCurve',
    label: 'Long. Padre',
    badge: 'Parent',
    accent: '#f59e0b',
    xLeft: 'Baja 0.0',
    xRight: 'Copa 1.0',
    yBot: 'Corta',
    yTop: 'Larga',
    hint: 'Controla la longitud de cada rama hija según la altura t donde nace.',
  },
  {
    key: 'parentAngleCurve',
    label: 'Ángulo Padre',
    badge: 'Parent',
    accent: '#a855f7',
    xLeft: 'Baja 0.0',
    xRight: 'Copa 1.0',
    yBot: 'Cerrado',
    yTop: 'Abierto',
    hint: 'Ajusta el ángulo de apertura de las ramas hijas según la altura t.',
  },
];

const MiniSlider: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  onChange: (v: number) => void;
}> = ({ label, value, min, max, step, unit = '', onChange }) => (
  <div className="space-y-0.5">
    <div className="flex items-center justify-between text-[10px]">
      <span className="text-slate-300">{label}</span>
      <span className="font-mono text-emerald-300">
        {value.toFixed(step < 0.1 ? 2 : step < 1 ? 1 : 0)}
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
      className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-emerald-400"
    />
  </div>
);

export const SpeedTreeCurvesAndForcesPanel: React.FC<SpeedTreeCurvesAndForcesPanelProps> = ({
  params,
  onUpdateCurves,
  onUpdateForces,
  onUpdateOrganTopology,
  onUpdateLeafCardBake,
  onUpdateSelectiveSeeds,
  onUpdateBranchOverrides,
  onUpdateGroveSim,
  proceduralBranchNodes,
  selectedBranchId,
  branchPickMode,
  onToggleBranchPickMode,
  onSelectBranchId,
}) => {
  const [activeCurveTab, setActiveCurveTab] = useState<CurveTabKey>('parentLengthCurve');
  const [activeOrganTab, setActiveOrganTab] = useState<'trunk' | 'branch' | 'twig' | 'foliage'>('trunk');

  const curves: SpeedTreeCurvesConfig = params.speedTreeCurves ?? DEFAULT_SPEEDTREE_CURVES;
  const forces: SpatialForcesConfig = params.spatialForces ?? DEFAULT_SPATIAL_FORCES;
  const orgTopo: OrganTopologyConfig = params.organTopology ?? DEFAULT_ORGAN_TOPOLOGY;
  const leafBake: LeafCardBakeConfig = params.leafCardBake ?? DEFAULT_LEAF_CARD_BAKE;
  const selSeeds: SelectiveSeedsConfig = params.selectiveSeeds ?? {
    trunkSeed: params.seed,
    branchesSeed: params.seed,
    foliageSeed: params.seed,
    lockTrunk: false,
    lockBranches: false,
    lockFoliage: false,
  };
  const branchOverrides = params.branchOverrides ?? {};
  const groveSim: GroveSimulationConfig = params.groveSim ?? DEFAULT_GROVE_SIM;
  const tabMeta = CURVE_TABS.find((t) => t.key === activeCurveTab) || CURVE_TABS[0];

  const patchGroveSim = (partial: Partial<GroveSimulationConfig>) => {
    onUpdateGroveSim({ ...groveSim, ...partial });
  };

  const bakedAtlasPreview = useMemo(() => {
    if (!leafBake.enabled) return null;
    return getOrBakeLeafCardAtlas(params);
  }, [
    leafBake.enabled,
    leafBake.resolution,
    params.presetId,
    params.foliageType,
    params.colorLeafMain,
    params.colorLeafTip,
    params.colorFlower,
    params.colorTrunk,
    params.season,
    params.customLeaf?.id,
  ]);

  const patchCurves = (partial: Partial<SpeedTreeCurvesConfig>) => {
    onUpdateCurves({ ...curves, ...partial });
  };

  const patchForces = (partial: Partial<SpatialForcesConfig>) => {
    onUpdateForces({ ...forces, ...partial });
  };

  const patchOrganTopo = (partial: Partial<OrganTopologyConfig>) => {
    onUpdateOrganTopology({ ...orgTopo, ...partial });
  };

  const patchLeafBake = (partial: Partial<LeafCardBakeConfig>) => {
    onUpdateLeafCardBake({ ...leafBake, ...partial });
  };

  const downloadDataUrl = (dataUrl: string, filename: string) => {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = filename;
    a.click();
  };

  const rollRandomSeed = () => Math.floor(1000 + Math.random() * 8999);

  const patchBranchOverride = (nodeId: string, partial: Partial<BranchNodeOverride>) => {
    const current = branchOverrides[nodeId] ?? { nodeId };
    onUpdateBranchOverrides({
      ...branchOverrides,
      [nodeId]: { ...current, ...partial, nodeId },
    });
  };

  const clearBranchOverride = (nodeId: string) => {
    const next = { ...branchOverrides };
    delete next[nodeId];
    onUpdateBranchOverrides(next);
  };

  const selectedOverride = selectedBranchId ? branchOverrides[selectedBranchId] : undefined;
  const overrideCount = Object.keys(branchOverrides).length;

  return (
    <>
      {/* 2B. CURVAS PARAMÉTRICAS SPEEDTREE (PROFILE & PARENT CURVES) */}
      <details className="bg-[#131d2b] border border-slate-800/90 rounded-lg overflow-hidden group">
        <summary className="px-3 py-2 bg-[#162130] cursor-pointer flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-cyan-300 select-none">
          <span className="flex items-center gap-1.5">
            <span>2B. Curvas Paramétricas</span>
            {curves.enabled && (
              <span className="px-1.5 py-0.2 rounded bg-cyan-500/20 border border-cyan-400/40 text-[9px] text-cyan-200">
                ON
              </span>
            )}
          </span>
          <span className="text-[10px] text-slate-400 group-open:rotate-180 transition-transform">
            ▾
          </span>
        </summary>

        <div className="p-2.5 space-y-2.5">
          <label className="flex items-center justify-between px-2 py-1.5 rounded bg-slate-900/70 border border-slate-800 cursor-pointer">
            <span className="text-[11px] font-medium text-slate-200">
              Activar Curvas Profile &amp; Parent
            </span>
            <input
              type="checkbox"
              checked={curves.enabled}
              onChange={(e) => patchCurves({ enabled: e.target.checked })}
              className="accent-cyan-400 w-3.5 h-3.5 cursor-pointer"
            />
          </label>

          {/* Presets rápidos de silueta SpeedTree */}
          <div className="space-y-1">
            <div className="text-[9px] uppercase tracking-wider text-slate-400 font-semibold">
              Presets de Silueta Botánica
            </div>
            <div className="flex flex-wrap gap-1">
              {SPEEDTREE_CURVE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  title={preset.description}
                  onClick={() =>
                    onUpdateCurves({
                      enabled: true,
                      ...preset.curves,
                    })
                  }
                  className="px-2 py-1 rounded text-[10px] font-medium bg-[#172436] hover:bg-cyan-500/20 border border-slate-700/80 hover:border-cyan-400/60 text-slate-200 transition"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Selector de curva activa */}
          <div className="grid grid-cols-2 gap-1">
            {CURVE_TABS.map((t) => {
              const isAct = activeCurveTab === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setActiveCurveTab(t.key)}
                  className={`px-2 py-1 rounded text-[10px] font-medium border text-left flex items-center justify-between transition ${
                    isAct
                      ? 'bg-slate-800 border-cyan-400/70 text-white'
                      : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <span className="truncate">{t.label}</span>
                  <span
                    className="text-[8px] px-1 rounded font-mono uppercase"
                    style={{
                      backgroundColor: `${t.accent}22`,
                      color: t.accent,
                    }}
                  >
                    {t.badge}
                  </span>
                </button>
              );
            })}
          </div>

          <CurveEditor
            points={curves[activeCurveTab]}
            accentColor={tabMeta.accent}
            xLabelLeft={tabMeta.xLeft}
            xLabelRight={tabMeta.xRight}
            yLabelBottom={tabMeta.yBot}
            yLabelTop={tabMeta.yTop}
            onChange={(nextPts) =>
              patchCurves({
                enabled: true,
                [activeCurveTab]: nextPts,
              } as Partial<SpeedTreeCurvesConfig>)
            }
          />
          {activeCurveTab === 'trunkRadiusProfile' && (
            <div className="p-2 rounded bg-slate-900/75 border border-emerald-500/25">
              <MiniSlider
                label="Ensanche Extra Base del Tronco (Contrafuerte)"
                value={Math.round((curves.basalFlareBoost ?? 0) * 100)}
                min={0}
                max={220}
                step={5}
                unit="%"
                onChange={(v) => patchCurves({ enabled: true, basalFlareBoost: v / 100 })}
              />
            </div>
          )}
          <p className="text-[10px] text-slate-400 leading-snug">{tabMeta.hint}</p>
        </div>
      </details>

      {/* 2C. FUERZAS ESPACIALES Y VOLÚMENES DE COLISIÓN / ATRACCIÓN */}
      <details className="bg-[#131d2b] border border-slate-800/90 rounded-lg overflow-hidden group">
        <summary className="px-3 py-2 bg-[#162130] cursor-pointer flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-amber-300 select-none">
          <span className="flex items-center gap-1.5">
            <span>2C. Fuerzas Espaciales 3D</span>
            {forces.enabled && (
              <span className="px-1.5 py-0.2 rounded bg-amber-500/20 border border-amber-400/40 text-[9px] text-amber-200">
                ON
              </span>
            )}
          </span>
          <span className="text-[10px] text-slate-400 group-open:rotate-180 transition-transform">
            ▾
          </span>
        </summary>

        <div className="p-2.5 space-y-2.5">
          <label className="flex items-center justify-between px-2 py-1.5 rounded bg-slate-900/70 border border-slate-800 cursor-pointer">
            <span className="text-[11px] font-medium text-slate-200">
              Activar Campo de Fuerzas
            </span>
            <input
              type="checkbox"
              checked={forces.enabled}
              onChange={(e) => patchForces({ enabled: e.target.checked })}
              className="accent-amber-400 w-3.5 h-3.5 cursor-pointer"
            />
          </label>

          <div className="space-y-2">
            <MiniSlider
              label="Viento Direccional (Crecimiento)"
              value={forces.directionalWindStrength}
              min={0}
              max={1}
              step={0.05}
              onChange={(v) => patchForces({ enabled: true, directionalWindStrength: v })}
            />
            {forces.directionalWindStrength > 0.01 && (
              <MiniSlider
                label="Dirección del Viento (Azimut)"
                value={forces.directionalWindAzimuthDeg}
                min={0}
                max={360}
                step={5}
                unit="°"
                onChange={(v) => patchForces({ enabled: true, directionalWindAzimuthDeg: v })}
              />
            )}
            <MiniSlider
              label="Fototropismo (Búsqueda de Luz)"
              value={forces.phototropism}
              min={-1}
              max={1}
              step={0.05}
              onChange={(v) => patchForces({ enabled: true, phototropism: v })}
            />
            <MiniSlider
              label="Curl (Rizado de Puntas)"
              value={forces.curlStrength}
              min={-1}
              max={1}
              step={0.05}
              onChange={(v) => patchForces({ enabled: true, curlStrength: v })}
            />
            <MiniSlider
              label="Twist (Torsión Helicoidal)"
              value={forces.twistStrength}
              min={0}
              max={1}
              step={0.05}
              onChange={(v) => patchForces({ enabled: true, twistStrength: v })}
            />
          </div>

          {/* Mesh Force / Volumen Espacial */}
          <div className="pt-2 border-t border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={forces.meshForceEnabled}
                  onChange={(e) =>
                    patchForces({
                      enabled: e.target.checked ? true : forces.enabled,
                      meshForceEnabled: e.target.checked,
                    })
                  }
                  className="accent-amber-400 w-3.5 h-3.5 cursor-pointer"
                />
                <span>Volumen 3D (Mesh Force)</span>
              </label>
              {forces.meshForceEnabled && (
                <label className="flex items-center gap-1 text-[10px] text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={forces.meshForceShowGizmo}
                    onChange={(e) => patchForces({ meshForceShowGizmo: e.target.checked })}
                    className="accent-emerald-400 w-3 h-3 cursor-pointer"
                  />
                  <span>Gizmo</span>
                </label>
              )}
            </div>

            {forces.meshForceEnabled && (
              <div className="space-y-2 pl-1">
                <div className="grid grid-cols-4 gap-1">
                  {(
                    [
                      { id: 'dome', label: 'Cúpula' },
                      { id: 'sphere', label: 'Esfera' },
                      { id: 'box', label: 'Caja' },
                      { id: 'wall', label: 'Muro' },
                    ] as Array<{ id: MeshForceShape; label: string }>
                  ).map((sh) => (
                    <button
                      key={sh.id}
                      type="button"
                      onClick={() => patchForces({ enabled: true, meshForceShape: sh.id })}
                      className={`py-1 rounded text-[10px] font-medium border transition ${
                        forces.meshForceShape === sh.id
                          ? 'bg-amber-500/20 border-amber-400/70 text-amber-200'
                          : 'bg-slate-900/70 border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {sh.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: 'attract', label: 'Atraer', color: 'emerald' },
                      { id: 'repel', label: 'Repeler', color: 'amber' },
                      { id: 'prune', label: 'Podar', color: 'rose' },
                    ] as Array<{ id: MeshForceMode; label: string; color: string }>
                  ).map((md) => {
                    const active = forces.meshForceMode === md.id;
                    const activeCls =
                      md.color === 'emerald'
                        ? 'bg-emerald-500/20 border-emerald-400/70 text-emerald-200'
                        : md.color === 'amber'
                        ? 'bg-amber-500/20 border-amber-400/70 text-amber-200'
                        : 'bg-rose-500/20 border-rose-400/70 text-rose-200';
                    return (
                      <button
                        key={md.id}
                        type="button"
                        onClick={() => patchForces({ enabled: true, meshForceMode: md.id })}
                        className={`py-1 rounded text-[10px] font-medium border transition ${
                          active
                            ? activeCls
                            : 'bg-slate-900/70 border-slate-800 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {md.label}
                      </button>
                    );
                  })}
                </div>

                <MiniSlider
                  label="Intensidad del Volumen"
                  value={forces.meshForceStrength}
                  min={0.1}
                  max={1}
                  step={0.05}
                  onChange={(v) => patchForces({ meshForceStrength: v })}
                />
                <MiniSlider
                  label="Radio / Tamaño"
                  value={forces.meshForceRadius}
                  min={0.8}
                  max={6.5}
                  step={0.1}
                  unit="m"
                  onChange={(v) => patchForces({ meshForceRadius: v })}
                />
                <MiniSlider
                  label="Posición X"
                  value={forces.meshForcePosX}
                  min={-5}
                  max={5}
                  step={0.1}
                  unit="m"
                  onChange={(v) => patchForces({ meshForcePosX: v })}
                />
                <MiniSlider
                  label="Altura Y"
                  value={forces.meshForcePosY}
                  min={0}
                  max={12}
                  step={0.2}
                  unit="m"
                  onChange={(v) => patchForces({ meshForcePosY: v })}
                />
                <MiniSlider
                  label="Posición Z"
                  value={forces.meshForcePosZ}
                  min={-5}
                  max={5}
                  step={0.1}
                  unit="m"
                  onChange={(v) => patchForces({ meshForcePosZ: v })}
                />
              </div>
            )}
          </div>
        </div>
      </details>

      {/* 2D. MULTIPLICADORES DE RESOLUCIÓN POR ÓRGANO + OPTIMIZACIÓN ADAPTATIVA POR CURVATURA */}
      <details className="bg-[#131d2b] border border-slate-800/90 rounded-lg overflow-hidden group">
        <summary className="px-3 py-2 bg-[#162130] cursor-pointer flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-violet-300 select-none">
          <span className="flex items-center gap-1.5">
            <span>2D. Resolución por Órgano</span>
            {orgTopo.enabled && (
              <span className="px-1.5 py-0.2 rounded bg-violet-500/20 border border-violet-400/40 text-[9px] text-violet-200">
                OPT {Math.round(orgTopo.curvatureOptimization * 100)}%
              </span>
            )}
          </span>
          <span className="text-[10px] text-slate-400 group-open:rotate-180 transition-transform">
            ▾
          </span>
        </summary>

        <div className="p-2.5 space-y-2.5">
          <label className="flex items-center justify-between px-2 py-1.5 rounded bg-slate-900/70 border border-slate-800 cursor-pointer">
            <span className="text-[11px] font-medium text-slate-200">
              Activar Multiplicadores y Optimización
            </span>
            <input
              type="checkbox"
              checked={orgTopo.enabled}
              onChange={(e) => patchOrganTopo({ enabled: e.target.checked })}
              className="accent-violet-400 w-3.5 h-3.5 cursor-pointer"
            />
          </label>

          {/* Presets rápidos de topología SpeedTree */}
          <div className="grid grid-cols-3 gap-1">
            {ORGAN_TOPOLOGY_PRESETS.map((pr) => (
              <button
                key={pr.id}
                type="button"
                title={pr.description}
                onClick={() => onUpdateOrganTopology({ enabled: true, ...pr.config })}
                className="px-1.5 py-1 rounded text-[10px] font-medium bg-[#172436] hover:bg-violet-500/20 border border-slate-700/80 hover:border-violet-400/60 text-slate-200 transition truncate"
              >
                {pr.label}
              </button>
            ))}
          </div>

          {/* Optimización Adaptativa por Curvatura (SpeedTree Optimization) */}
          <div className="p-2 rounded bg-slate-900/70 border border-violet-500/25 space-y-1">
            <MiniSlider
              label="Optimización por Curvatura"
              value={orgTopo.curvatureOptimization * 100}
              min={0}
              max={100}
              step={5}
              unit="%"
              onChange={(v) => patchOrganTopo({ enabled: true, curvatureOptimization: v / 100 })}
            />
            <p className="text-[9px] text-slate-400 leading-snug">
              Concentra anillos en curvas pronunciadas y elimina anillos redundantes en tramos rectos (−40% a −55% polígonos sin perder silueta).
            </p>
          </div>

          {/* Selector de órgano: Tronco / Ramas / Ramillas / Follaje */}
          <div className="grid grid-cols-4 gap-1">
            {(
              [
                { id: 'trunk', label: 'Tronco' },
                { id: 'branch', label: 'Ramas' },
                { id: 'twig', label: 'Ramillas' },
                { id: 'foliage', label: 'Follaje' },
              ] as const
            ).map((org) => (
              <button
                key={org.id}
                type="button"
                onClick={() => setActiveOrganTab(org.id)}
                className={`py-1 rounded text-[10px] font-medium border transition ${
                  activeOrganTab === org.id
                    ? 'bg-violet-500/25 border-violet-400/70 text-violet-100'
                    : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                {org.label}
              </button>
            ))}
          </div>

          {activeOrganTab === 'trunk' && (
            <div className="space-y-2">
              <MiniSlider
                label="Tronco · Segmentos Longitudinales (Length)"
                value={orgTopo.trunkLengthMult}
                min={0.4}
                max={2.2}
                step={0.05}
                unit="×"
                onChange={(v) => patchOrganTopo({ enabled: true, trunkLengthMult: v })}
              />
              <MiniSlider
                label="Tronco · Segmentos Radiales (Radial)"
                value={orgTopo.trunkRadialMult}
                min={0.4}
                max={2.2}
                step={0.05}
                unit="×"
                onChange={(v) => patchOrganTopo({ enabled: true, trunkRadialMult: v })}
              />
            </div>
          )}

          {activeOrganTab === 'branch' && (
            <div className="space-y-2">
              <MiniSlider
                label="Ramas · Segmentos Longitudinales (Length)"
                value={orgTopo.branchLengthMult}
                min={0.4}
                max={2.0}
                step={0.05}
                unit="×"
                onChange={(v) => patchOrganTopo({ enabled: true, branchLengthMult: v })}
              />
              <MiniSlider
                label="Ramas · Segmentos Radiales (Radial)"
                value={orgTopo.branchRadialMult}
                min={0.4}
                max={2.0}
                step={0.05}
                unit="×"
                onChange={(v) => patchOrganTopo({ enabled: true, branchRadialMult: v })}
              />
            </div>
          )}

          {activeOrganTab === 'twig' && (
            <div className="space-y-2">
              <MiniSlider
                label="Ramillas · Segmentos Longitudinales (Length)"
                value={orgTopo.twigLengthMult}
                min={0.4}
                max={1.8}
                step={0.05}
                unit="×"
                onChange={(v) => patchOrganTopo({ enabled: true, twigLengthMult: v })}
              />
              <MiniSlider
                label="Ramillas · Segmentos Radiales (Radial)"
                value={orgTopo.twigRadialMult}
                min={0.4}
                max={1.8}
                step={0.05}
                unit="×"
                onChange={(v) => patchOrganTopo({ enabled: true, twigRadialMult: v })}
              />
            </div>
          )}

          {activeOrganTab === 'foliage' && (
            <div className="space-y-2">
              <MiniSlider
                label="Follaje · Multiplicador de Detalle / Densidad"
                value={orgTopo.foliageDetailMult}
                min={0.35}
                max={1.6}
                step={0.05}
                unit="×"
                onChange={(v) => patchOrganTopo({ enabled: true, foliageDetailMult: v })}
              />
            </div>
          )}
        </div>
      </details>

      {/* 2E. LEAF CARDS PBR + TEXTURE BAKER + PESOS DE VIENTO (.GLB GAME STUDIO) */}
      <details className="bg-[#131d2b] border border-slate-800/90 rounded-lg overflow-hidden group">
        <summary className="px-3 py-2 bg-[#162130] cursor-pointer flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-teal-300 select-none">
          <span className="flex items-center gap-1.5">
            <span>2E. Leaf Cards PBR &amp; .GLB</span>
            {leafBake.enabled && (
              <span className="px-1.5 py-0.2 rounded bg-teal-500/20 border border-teal-400/40 text-[9px] text-teal-200">
                LOD {leafBake.cardTriangles}T
              </span>
            )}
          </span>
          <span className="text-[10px] text-slate-400 group-open:rotate-180 transition-transform">
            ▾
          </span>
        </summary>

        <div className="p-2.5 space-y-2.5">
          <button
            type="button"
            onClick={() => patchLeafBake({ enabled: !leafBake.enabled })}
            className={`w-full py-2 px-2.5 rounded-lg text-[11px] font-semibold border transition flex items-center justify-center gap-1.5 ${
              leafBake.enabled
                ? 'bg-teal-500/25 border-teal-400 text-teal-100 shadow-sm'
                : 'bg-[#172436] hover:bg-teal-500/15 border-teal-500/40 text-teal-200'
            }`}
          >
            <span>{leafBake.enabled ? '✓ Leaf Cards PBR Activo (Volver a 3D)' : '🔥 Hornear Ramilla a Leaf Cards PBR (LOD)'}</span>
          </button>

          {leafBake.enabled && (
            <div className="space-y-2">
              {/* Vista previa del Atlas PBR horneado (Albedo+Alpha y NormalMap) */}
              {bakedAtlasPreview && (
                <div className="grid grid-cols-2 gap-1.5">
                  <div className="rounded border border-slate-700/80 bg-[#0b121c] p-1 space-y-1">
                    <div
                      className="aspect-square rounded overflow-hidden flex items-center justify-center"
                      style={{
                        backgroundImage:
                          'linear-gradient(45deg, #1e293b 25%, transparent 25%), linear-gradient(-45deg, #1e293b 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #1e293b 75%), linear-gradient(-45deg, transparent 75%, #1e293b 75%)',
                        backgroundSize: '12px 12px',
                        backgroundPosition: '0 0, 0 6px, 6px -6px, -6px 0px',
                      }}
                    >
                      <img
                        src={bakedAtlasPreview.albedoDataUrl}
                        alt="Albedo + Alpha"
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        downloadDataUrl(
                          bakedAtlasPreview.albedoDataUrl,
                          `leafcard_${params.presetId}_albedo_${leafBake.resolution}.png`
                        )
                      }
                      className="w-full py-0.5 rounded bg-slate-800 hover:bg-teal-500/25 text-[9px] text-slate-200 font-medium"
                    >
                      ⬇ Albedo+Alpha.png
                    </button>
                  </div>

                  <div className="rounded border border-slate-700/80 bg-[#0b121c] p-1 space-y-1">
                    <div className="aspect-square rounded overflow-hidden bg-[#8080ff]">
                      <img
                        src={bakedAtlasPreview.normalDataUrl}
                        alt="Normal Map"
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        downloadDataUrl(
                          bakedAtlasPreview.normalDataUrl,
                          `leafcard_${params.presetId}_normal_${leafBake.resolution}.png`
                        )
                      }
                      className="w-full py-0.5 rounded bg-slate-800 hover:bg-teal-500/25 text-[9px] text-slate-200 font-medium"
                    >
                      ⬇ NormalMap.png
                    </button>
                  </div>
                </div>
              )}

              {/* Resolución del Atlas PBR */}
              <div className="space-y-1">
                <div className="text-[9px] uppercase tracking-wider text-slate-400 font-semibold">
                  Resolución Atlas PBR
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {([256, 512, 1024] as const).map((res) => (
                    <button
                      key={res}
                      type="button"
                      onClick={() => patchLeafBake({ resolution: res })}
                      className={`py-1 rounded text-[10px] font-mono border transition ${
                        leafBake.resolution === res
                          ? 'bg-teal-500/25 border-teal-400/70 text-teal-100'
                          : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {res}px
                    </button>
                  ))}
                </div>
              </div>

              {/* Topología de la Tarjeta */}
              <div className="grid grid-cols-2 gap-1">
                {(
                  [
                    { tris: 4 as const, label: '4 Tris (Cruzada 360°)' },
                    { tris: 6 as const, label: '6 Tris (Curva 3D)' },
                  ]
                ).map((opt) => (
                  <button
                    key={opt.tris}
                    type="button"
                    onClick={() => patchLeafBake({ cardTriangles: opt.tris })}
                    className={`py-1 rounded text-[10px] font-medium border transition ${
                      leafBake.cardTriangles === opt.tris
                        ? 'bg-teal-500/25 border-teal-400/70 text-teal-100'
                        : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <MiniSlider
                label="Escala de Tarjeta"
                value={leafBake.cardScale}
                min={0.6}
                max={1.8}
                step={0.05}
                unit="×"
                onChange={(v) => patchLeafBake({ cardScale: v })}
              />
              <MiniSlider
                label="Corte Alfa (Alpha Test)"
                value={leafBake.alphaTest}
                min={0.15}
                max={0.75}
                step={0.05}
                onChange={(v) => patchLeafBake({ alphaTest: v })}
              />
            </div>
          )}

          {/* Pesos de Viento en Vértices para exportación .GLB (Unreal / Unity / Godot) */}
          <div className="pt-2 border-t border-slate-800 space-y-1.5">
            <label className="flex items-center justify-between text-[10px] text-slate-200 cursor-pointer">
              <span className="font-semibold text-teal-200">
                Pesos de Viento en Vértices (.GLB)
              </span>
              <input
                type="checkbox"
                checked={leafBake.exportGlbWindWeights}
                onChange={(e) => patchLeafBake({ exportGlbWindWeights: e.target.checked })}
                className="accent-teal-400 w-3.5 h-3.5 cursor-pointer"
              />
            </label>
            {leafBake.exportGlbWindWeights && (
              <>
                <div className="grid grid-cols-2 gap-1">
                  <button
                    type="button"
                    onClick={() => patchLeafBake({ windWeightChannel: 'custom_attr' })}
                    className={`py-1 rounded text-[9px] font-medium border transition ${
                      leafBake.windWeightChannel === 'custom_attr'
                        ? 'bg-teal-500/20 border-teal-400/70 text-teal-100'
                        : 'bg-slate-900/60 border-slate-800 text-slate-400'
                    }`}
                  >
                    Atributo _WIND_WEIGHTS
                  </button>
                  <button
                    type="button"
                    onClick={() => patchLeafBake({ windWeightChannel: 'vertex_color' })}
                    className={`py-1 rounded text-[9px] font-medium border transition ${
                      leafBake.windWeightChannel === 'vertex_color'
                        ? 'bg-teal-500/20 border-teal-400/70 text-teal-100'
                        : 'bg-slate-900/60 border-slate-800 text-slate-400'
                    }`}
                  >
                    Vertex Color RGB (UE/Unity)
                  </button>
                </div>
                <p className="text-[9px] text-slate-400 leading-snug">
                  Al exportar <code className="text-teal-300">.GLB</code> guarda <strong className="text-rose-300">R</strong>=Balanceo Rama, <strong className="text-emerald-300">G</strong>=Aleteo Hoja y <strong className="text-sky-300">B</strong>=Fase.
                </p>
              </>
            )}
          </div>
        </div>
      </details>

      {/* 2F. SEMILLAS SELECTIVAS POR NIVEL Y EDICIÓN / PODA POR RAMA INDIVIDUAL */}
      <details className="bg-[#131d2b] border border-slate-800/90 rounded-lg overflow-hidden group">
        <summary className="px-3 py-2 bg-[#162130] cursor-pointer flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-sky-300 select-none">
          <span className="flex items-center gap-1.5">
            <span>2F. Semillas y Ramas (Nodos)</span>
            {(overrideCount > 0 || selSeeds.lockTrunk || selSeeds.lockBranches || selSeeds.lockFoliage) && (
              <span className="px-1.5 py-0.2 rounded bg-sky-500/20 border border-sky-400/40 text-[9px] text-sky-200">
                {overrideCount > 0 ? `${overrideCount} edit` : '🔒'}
              </span>
            )}
          </span>
          <span className="text-[10px] text-slate-400 group-open:rotate-180 transition-transform">
            ▾
          </span>
        </summary>

        <div className="p-2.5 space-y-2.5">
          {/* Bloqueo Selectivo de Semillas por Nivel (Tronco / Ramas / Follaje) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[9px] uppercase tracking-wider text-slate-400 font-semibold">
                Semillas Independientes por Nivel
              </span>
              <button
                type="button"
                onClick={() =>
                  onUpdateSelectiveSeeds({
                    ...selSeeds,
                    trunkSeed: selSeeds.lockTrunk ? selSeeds.trunkSeed ?? params.seed : rollRandomSeed(),
                    branchesSeed: selSeeds.lockBranches ? selSeeds.branchesSeed ?? params.seed : rollRandomSeed(),
                    foliageSeed: selSeeds.lockFoliage ? selSeeds.foliageSeed ?? params.seed : rollRandomSeed(),
                  })
                }
                className="px-1.5 py-0.5 rounded bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/40 text-[9px] text-sky-200 font-medium"
                title="Aleatoriza solo los niveles desbloqueados"
              >
                🎲 Tirar Libres
              </button>
            </div>

            {(
              [
                {
                  key: 'trunk' as const,
                  label: 'Tronco',
                  seed: selSeeds.trunkSeed ?? params.seed,
                  locked: selSeeds.lockTrunk,
                  toggleLock: () => onUpdateSelectiveSeeds({ ...selSeeds, lockTrunk: !selSeeds.lockTrunk }),
                  roll: () => onUpdateSelectiveSeeds({ ...selSeeds, trunkSeed: rollRandomSeed() }),
                },
                {
                  key: 'branches' as const,
                  label: 'Ramas',
                  seed: selSeeds.branchesSeed ?? params.seed,
                  locked: selSeeds.lockBranches,
                  toggleLock: () => onUpdateSelectiveSeeds({ ...selSeeds, lockBranches: !selSeeds.lockBranches }),
                  roll: () => onUpdateSelectiveSeeds({ ...selSeeds, branchesSeed: rollRandomSeed() }),
                },
                {
                  key: 'foliage' as const,
                  label: 'Follaje',
                  seed: selSeeds.foliageSeed ?? params.seed,
                  locked: selSeeds.lockFoliage,
                  toggleLock: () => onUpdateSelectiveSeeds({ ...selSeeds, lockFoliage: !selSeeds.lockFoliage }),
                  roll: () => onUpdateSelectiveSeeds({ ...selSeeds, foliageSeed: rollRandomSeed() }),
                },
              ]
            ).map((row) => (
              <div
                key={row.key}
                className="flex items-center justify-between px-2 py-1 rounded bg-slate-900/75 border border-slate-800 text-[10px]"
              >
                <span className="text-slate-200 font-medium">{row.label}</span>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono text-[10px] text-slate-400">#{row.seed}</span>
                  <button
                    type="button"
                    onClick={row.toggleLock}
                    title={row.locked ? 'Desbloquear semilla' : 'Bloquear semilla'}
                    className={`px-1.5 py-0.5 rounded border text-[10px] transition ${
                      row.locked
                        ? 'bg-amber-500/25 border-amber-400/70 text-amber-200'
                        : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {row.locked ? '🔒' : '🔓'}
                  </button>
                  <button
                    type="button"
                    disabled={row.locked}
                    onClick={row.roll}
                    title="Cambiar solo la semilla de este nivel"
                    className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-sky-500/25 border border-slate-700 text-[10px] text-slate-200 disabled:opacity-35 disabled:cursor-not-allowed"
                  >
                    🎲
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Edición / Poda por Nodo de Rama Individual */}
          <div className="pt-2 border-t border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[9px] uppercase tracking-wider text-slate-400 font-semibold">
                Edición / Poda por Rama Individual
              </span>
              {overrideCount > 0 && (
                <button
                  type="button"
                  onClick={() => onUpdateBranchOverrides({})}
                  className="text-[9px] text-rose-300 hover:text-rose-200 underline"
                >
                  Limpiar ({overrideCount})
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={onToggleBranchPickMode}
              className={`w-full py-1.5 px-2 rounded text-[10px] font-semibold border transition ${
                branchPickMode
                  ? 'bg-sky-500/30 border-sky-400 text-sky-100 animate-pulse'
                  : 'bg-[#172436] hover:bg-sky-500/15 border-sky-500/40 text-sky-200'
              }`}
            >
              {branchPickMode
                ? '🎯 Modo Selección Activo — Haz clic en una rama 3D'
                : '🎯 Seleccionar Rama en el Visor 3D'}
            </button>

            {proceduralBranchNodes.length > 0 && (
              <div className="max-h-24 overflow-y-auto flex flex-wrap gap-1 p-1 rounded bg-slate-950/70 border border-slate-800/80">
                {proceduralBranchNodes.slice(0, 24).map((nd) => {
                  const isSel = selectedBranchId === nd.nodeId;
                  const hasOv = Boolean(branchOverrides[nd.nodeId]);
                  return (
                    <button
                      key={nd.nodeId}
                      type="button"
                      onClick={() => onSelectBranchId(isSel ? null : nd.nodeId)}
                      className={`px-1.5 py-0.5 rounded text-[9px] font-mono border transition ${
                        nd.pruned
                          ? 'bg-rose-950/70 border-rose-500/60 text-rose-300 line-through'
                          : isSel
                          ? 'bg-sky-500/30 border-sky-400 text-white'
                          : hasOv
                          ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                          : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-sky-400/50'
                      }`}
                    >
                      {nd.nodeId}
                    </button>
                  );
                })}
              </div>
            )}

            {selectedBranchId && (
              <div className="p-2 rounded bg-slate-900/85 border border-sky-500/35 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-semibold text-sky-200 font-mono">
                    Nodo: {selectedBranchId}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        patchBranchOverride(selectedBranchId, {
                          pruned: !selectedOverride?.pruned,
                        })
                      }
                      className={`px-2 py-0.5 rounded text-[9px] font-semibold border ${
                        selectedOverride?.pruned
                          ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                          : 'bg-rose-500/20 border-rose-400/60 text-rose-200'
                      }`}
                    >
                      {selectedOverride?.pruned ? '↺ Restaurar' : '✂ Podar Rama'}
                    </button>
                    {selectedOverride && (
                      <button
                        type="button"
                        onClick={() => clearBranchOverride(selectedBranchId)}
                        className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-[9px] text-slate-300"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                </div>

                {!selectedOverride?.pruned && (
                  <div className="space-y-1.5">
                    <MiniSlider
                      label="Longitud de Rama"
                      value={selectedOverride?.lengthMult ?? 1.0}
                      min={0.25}
                      max={2.2}
                      step={0.05}
                      unit="×"
                      onChange={(v) => patchBranchOverride(selectedBranchId, { lengthMult: v })}
                    />
                    <MiniSlider
                      label="Grosor de Rama"
                      value={selectedOverride?.radiusMult ?? 1.0}
                      min={0.4}
                      max={1.8}
                      step={0.05}
                      unit="×"
                      onChange={(v) => patchBranchOverride(selectedBranchId, { radiusMult: v })}
                    />
                    <MiniSlider
                      label="Inclinación (Pitch)"
                      value={selectedOverride?.pitchDeg ?? 0}
                      min={-55}
                      max={55}
                      step={2}
                      unit="°"
                      onChange={(v) => patchBranchOverride(selectedBranchId, { pitchDeg: v })}
                    />
                    <MiniSlider
                      label="Giro Azimut (Yaw)"
                      value={selectedOverride?.yawDeg ?? 0}
                      min={-90}
                      max={90}
                      step={3}
                      unit="°"
                      onChange={(v) => patchBranchOverride(selectedBranchId, { yawDeg: v })}
                    />
                    <MiniSlider
                      label="Caída / Gravedad Extra"
                      value={selectedOverride?.droopDelta ?? 0}
                      min={-0.8}
                      max={0.8}
                      step={0.05}
                      onChange={(v) => patchBranchOverride(selectedBranchId, { droopDelta: v })}
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </details>

      {/* 2G. SIMULACIÓN BIO-BOTÁNICA (THE GROVE: TWIGS MODULARES, VOXEL LUZ & PESO DE COPA) */}
      <details className="bg-[#131d2b] border border-slate-800/90 rounded-lg overflow-hidden group">
        <summary className="px-3 py-2 bg-[#162130] cursor-pointer flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-lime-300 select-none">
          <span className="flex items-center gap-1.5">
            <span>2G. The Grove · Twigs &amp; Luz</span>
            {groveSim.enabled && (
              <span className="px-1.5 py-0.2 rounded bg-lime-500/20 border border-lime-400/40 text-[9px] text-lime-200">
                ON
              </span>
            )}
          </span>
          <span className="text-[10px] text-slate-400 group-open:rotate-180 transition-transform">
            ▾
          </span>
        </summary>

        <div className="p-2.5 space-y-2.5">
          <div className="flex items-center justify-between gap-1.5">
            <label className="flex-1 flex items-center justify-between px-2 py-1.5 rounded bg-slate-900/70 border border-slate-800 cursor-pointer">
              <span className="text-[10.5px] font-medium text-slate-200">
                Activar Simulación The Grove
              </span>
              <input
                type="checkbox"
                checked={groveSim.enabled}
                onChange={(e) => patchGroveSim({ enabled: e.target.checked })}
                className="accent-lime-400 w-3.5 h-3.5 cursor-pointer"
              />
            </label>
            <button
              type="button"
              title="Aplica Cepillo Pino + Despeje Interior (≥58%) + Curva J por peso"
              onClick={() =>
                onUpdateGroveSim({
                  enabled: true,
                  instancedTwigsEnabled: true,
                  twigLeafCount: 16,
                  twigPhyllotaxis: 'pine_brush',
                  twigScale: 1.2,
                  onlyOnTips: true,
                  favorBright: 0.55,
                  dropWeak: 0.55,
                  keepDeadShadedTwigs: true,
                  bendByWeight: 0.60,
                  shootUpwardLift: 0.72,
                })
              }
              className="px-2 py-1.5 rounded bg-emerald-950/80 hover:bg-emerald-800/70 border border-emerald-500/50 text-[10px] font-semibold text-emerald-200 whitespace-nowrap"
            >
              🌲 Preset Pino
            </button>
          </div>

          {/* 1. Twigs Modulares Pre-ensamblados (Instanced Twigs) */}
          <div className="space-y-1.5 p-2 rounded bg-slate-900/65 border border-lime-500/25">
            <label className="flex items-center justify-between text-[10px] font-semibold text-lime-200 cursor-pointer">
              <span>🌿 Twigs Modulares Pre-ensamblados</span>
              <input
                type="checkbox"
                checked={groveSim.instancedTwigsEnabled}
                onChange={(e) =>
                  patchGroveSim({
                    enabled: e.target.checked ? true : groveSim.enabled,
                    instancedTwigsEnabled: e.target.checked,
                  })
                }
                className="accent-lime-400 w-3.5 h-3.5 cursor-pointer"
              />
            </label>

            {groveSim.instancedTwigsEnabled && (
              <div className="space-y-1.5 pt-1">
                <div className="grid grid-cols-2 gap-1">
                  {(
                    [
                      { id: 'alternate' as TwigPhyllotaxis, label: 'Alterna' },
                      { id: 'opposite' as TwigPhyllotaxis, label: 'Opuesta' },
                      { id: 'whorled' as TwigPhyllotaxis, label: 'Verticilada' },
                      { id: 'pinnate_ash' as TwigPhyllotaxis, label: 'Fresno Pinnada' },
                      { id: 'pine_brush' as TwigPhyllotaxis, label: '🌲 Cepillo Pino' },
                    ]
                  ).map((ph) => (
                    <button
                      key={ph.id}
                      type="button"
                      onClick={() =>
                        patchGroveSim({
                          enabled: true,
                          twigPhyllotaxis: ph.id,
                          onlyOnTips: ph.id === 'pine_brush' ? true : groveSim.onlyOnTips,
                        })
                      }
                      className={`py-1 rounded text-[9.5px] font-medium border transition ${
                        ph.id === 'pine_brush' ? 'col-span-2' : ''
                      } ${
                        groveSim.twigPhyllotaxis === ph.id
                          ? 'bg-lime-500/25 border-lime-400/70 text-lime-100'
                          : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {ph.label}
                    </button>
                  ))}
                </div>
                <label className="flex items-center justify-between text-[10px] text-slate-300 cursor-pointer pt-0.5">
                  <span>Despejar interior (follaje solo en puntas ≥ 58%)</span>
                  <input
                    type="checkbox"
                    checked={groveSim.onlyOnTips ?? false}
                    onChange={(e) =>
                      patchGroveSim({
                        enabled: e.target.checked ? true : groveSim.enabled,
                        onlyOnTips: e.target.checked,
                      })
                    }
                    className="accent-lime-400 w-3 h-3 cursor-pointer"
                  />
                </label>
                <MiniSlider
                  label="Hojas / Flores por Ramilla (Twig)"
                  value={groveSim.twigLeafCount}
                  min={8}
                  max={20}
                  step={1}
                  onChange={(v) => patchGroveSim({ enabled: true, twigLeafCount: v })}
                />
                <MiniSlider
                  label="Escala de Ramilla Compuesta"
                  value={groveSim.twigScale}
                  min={0.6}
                  max={1.8}
                  step={0.05}
                  unit="×"
                  onChange={(v) => patchGroveSim({ enabled: true, twigScale: v })}
                />
              </div>
            )}
          </div>

          {/* 2. Voxel Grid de Luz (Favor Bright + Drop Weak) */}
          <div className="space-y-1.5 pt-1 border-t border-slate-800">
            <div className="text-[9px] uppercase tracking-wider text-amber-300/90 font-semibold">
              ☀ Voxel Grid de Luz (Sombra Interior)
            </div>
            <MiniSlider
              label="Favor Bright (Buscar Luz Abierta)"
              value={groveSim.favorBright}
              min={0}
              max={1}
              step={0.05}
              onChange={(v) => patchGroveSim({ enabled: true, favorBright: v })}
            />
            <MiniSlider
              label="Drop Weak (Despejar Sombra Interior)"
              value={groveSim.dropWeak}
              min={0}
              max={1}
              step={0.05}
              onChange={(v) => patchGroveSim({ enabled: true, dropWeak: v })}
            />
            <label className="flex items-center justify-between text-[10px] text-slate-300 cursor-pointer">
              <span>Convertir sombra interior en ramas secas</span>
              <input
                type="checkbox"
                checked={groveSim.keepDeadShadedTwigs}
                onChange={(e) => patchGroveSim({ keepDeadShadedTwigs: e.target.checked })}
                className="accent-amber-400 w-3 h-3 cursor-pointer"
              />
            </label>
          </div>

          {/* 3. Simulador de Peso de Copa (Bend by Weight) */}
          <div className="space-y-1.5 pt-1 border-t border-slate-800">
            <div className="text-[9px] uppercase tracking-wider text-sky-300/90 font-semibold">
              ⚖ Simulador de Peso de Copa
            </div>
            <MiniSlider
              label="Bend by Weight (Caída por Peso)"
              value={groveSim.bendByWeight}
              min={0}
              max={1}
              step={0.05}
              onChange={(v) => patchGroveSim({ enabled: true, bendByWeight: v })}
            />
            <MiniSlider
              label="Brotes al Cielo (Fototropismo Apical)"
              value={groveSim.shootUpwardLift}
              min={0}
              max={1}
              step={0.05}
              onChange={(v) => patchGroveSim({ enabled: true, shootUpwardLift: v })}
            />
          </div>
        </div>
      </details>
    </>
  );
};
