import React from 'react';
import { EcosystemBaseType } from '../types/botany';
import { ECOSYSTEM_BASE_META } from '../data/speciesCatalog';

interface EcosystemBaseSelectorProps {
  ecosystemBase: EcosystemBaseType;
  ecosystemBaseScale: number;
  showGroundDisk: boolean;
  includeBaseInExport?: boolean;
  onChangeBase: (base: EcosystemBaseType) => void;
  onChangeScale: (scale: number) => void;
  onToggleVisible: (visible: boolean) => void;
  onToggleIncludeExport?: (include: boolean) => void;
  compact?: boolean;
}

const ORDERED_BASES: EcosystemBaseType[] = [
  'auto',
  'aquatic_reef_seabed',
  'aquatic_sand_ripples',
  'aquatic_volcanic_reef',
  'aquatic_kelp_shoal',
  'temperate_forest',
  'mossy_forest_floor',
  'alpine_granite',
  'desert_dunes',
  'exoplanetary_crater',
  'clean_pedestal',
];

export const EcosystemBaseSelector: React.FC<EcosystemBaseSelectorProps> = ({
  ecosystemBase,
  ecosystemBaseScale,
  showGroundDisk,
  includeBaseInExport,
  onChangeBase,
  onChangeScale,
  onToggleVisible,
  onToggleIncludeExport,
  compact = false,
}) => {
  const activeMeta = ECOSYSTEM_BASE_META[ecosystemBase || 'auto'] || ECOSYSTEM_BASE_META.auto;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-cyan-300">
          🏝️ Base / Fondo del Visor 3D
        </span>
        <label className="flex items-center gap-1 text-[10px] text-slate-200 cursor-pointer">
          <span>Visible</span>
          <input
            type="checkbox"
            checked={showGroundDisk}
            onChange={(e) => onToggleVisible(e.target.checked)}
            className="accent-cyan-400 w-3.5 h-3.5 cursor-pointer"
          />
        </label>
      </div>

      <div className={`grid grid-cols-2 gap-1 ${compact ? 'max-h-48 overflow-y-auto pr-0.5' : ''}`}>
        {ORDERED_BASES.map((eb) => {
          const meta = ECOSYSTEM_BASE_META[eb];
          if (!meta) return null;
          const isCur = (ecosystemBase || 'auto') === eb;
          return (
            <button
              key={eb}
              type="button"
              onClick={() => {
                onToggleVisible(true);
                onChangeBase(eb);
              }}
              title={meta.description}
              className={`px-2 py-1 rounded border text-left flex items-center justify-between gap-1 text-[10px] cursor-pointer transition-all ${
                isCur
                  ? 'bg-cyan-950/75 border-cyan-400 text-cyan-100 font-semibold'
                  : 'bg-[#0b151d] border-slate-700/80 text-slate-300 hover:border-cyan-500/50'
              }`}
            >
              <span className="truncate">{meta.short}</span>
              <div className="flex items-center gap-0.5 shrink-0">
                <span
                  className="w-2 h-2 rounded-xs border border-white/25"
                  style={{ backgroundColor: meta.swatchA }}
                />
                <span
                  className="w-2 h-2 rounded-xs border border-white/25"
                  style={{ backgroundColor: meta.swatchB }}
                />
              </div>
            </button>
          );
        })}
      </div>

      <p className="text-[9.5px] text-slate-400 leading-snug">{activeMeta.description}</p>

      <div className="space-y-0.5">
        <div className="flex items-center justify-between text-[10px]">
          <span className="text-slate-300">Amplitud de la Base</span>
          <span className="font-mono text-cyan-300">{ecosystemBaseScale.toFixed(2)}×</span>
        </div>
        <input
          type="range"
          min={0.4}
          max={2.4}
          step={0.05}
          value={ecosystemBaseScale}
          onChange={(e) => onChangeScale(parseFloat(e.target.value))}
          className="w-full h-1.5 accent-cyan-400 cursor-pointer"
        />
      </div>

      {onToggleIncludeExport !== undefined && includeBaseInExport !== undefined && (
        <label className="flex items-center justify-between text-[10px] text-slate-300 cursor-pointer pt-0.5">
          <span>Incluir Base 3D al Exportar (.GLB / .OBJ)</span>
          <input
            type="checkbox"
            checked={includeBaseInExport}
            onChange={(e) => onToggleIncludeExport(e.target.checked)}
            className="accent-cyan-400 w-3.5 h-3.5 cursor-pointer"
          />
        </label>
      )}
    </div>
  );
};
