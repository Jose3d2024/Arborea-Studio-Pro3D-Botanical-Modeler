import React, { useState } from 'react';
import {
  Layers,
  Sparkles,
  ShieldCheck,
  Check,
  X,
  Loader2,
  Sliders,
} from 'lucide-react';
import { OptimizeBotanicalOptions, OptimizationStats } from '../engine/botanicalMeshOptimizer';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  currentTris: number;
  currentVerts: number;
  onOptimize: (options: OptimizeBotanicalOptions) => Promise<OptimizationStats | null>;
}

type ReductionPreset = 'light' | 'balanced' | 'game_lod' | 'mobile_ultra';

const REDUCTION_PRESETS: Record<ReductionPreset, { ratio: number; label: string; desc: string }> = {
  light: {
    ratio: 0.70,
    label: 'Ligero · -30%',
    desc: 'Conserva máxima fidelidad orgánica, micro-detalles y curvaturas.',
  },
  balanced: {
    ratio: 0.50,
    label: 'Equilibrado · -50%',
    desc: 'Excelente balance para renders en tiempo real y vista interactiva.',
  },
  game_lod: {
    ratio: 0.25,
    label: 'LOD Juego · -75%',
    desc: 'Ideal para motores gráficos (Unreal, Unity, Godot) como LOD1/LOD2.',
  },
  mobile_ultra: {
    ratio: 0.10,
    label: 'Ultra Low · -90%',
    desc: 'Optimización agresiva para dispositivos móviles, WebGL masivo o VR.',
  },
};

export const BotanicalOptimizerModal: React.FC<Props> = ({
  isOpen,
  onClose,
  currentTris,
  currentVerts,
  onOptimize,
}) => {
  const [preset, setPreset] = useState<ReductionPreset>('balanced');
  const [customRatio, setCustomRatio] = useState<number>(50);
  const [useCustom, setUseCustom] = useState<boolean>(false);
  const [preserveBorders, setPreserveBorders] = useState<boolean>(true);
  const [preserveUVs, setPreserveUVs] = useState<boolean>(true);
  const [smoothNormals, setSmoothNormals] = useState<boolean>(true);
  const [optimizeBase, setOptimizeBase] = useState<boolean>(false);
  const [maxError, setMaxError] = useState<number>(0.02);

  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [lastStats, setLastStats] = useState<OptimizationStats | null>(null);

  if (!isOpen) return null;

  const effectiveRatio = useCustom ? (100 - customRatio) / 100 : REDUCTION_PRESETS[preset].ratio;
  const estimatedTargetTris = Math.round(currentTris * effectiveRatio);

  const handleExecute = async () => {
    setIsProcessing(true);
    try {
      const stats = await onOptimize({
        ratio: effectiveRatio,
        maxError,
        preserveBorders,
        preserveUVs,
        smoothNormals,
        optimizeBase,
      });
      if (stats) {
        setLastStats(stats);
      }
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fadeIn">
      <div className="relative w-full max-w-lg bg-[#0e1622] border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800 bg-[#121c2b]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
              <Layers className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                Optimizador de Mallas Botánicas
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                  Meshopt WASM
                </span>
              </h3>
              <p className="text-[11px] text-slate-400">
                Decimation inteligente preservando siluetas, atlas UV y bordes de hojas
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto custom-scrollbar">
          {/* Status summary */}
          <div className="grid grid-cols-2 gap-2 p-3 rounded-xl bg-[#090f17] border border-slate-800">
            <div>
              <span className="text-[10px] text-slate-400 block uppercase font-mono tracking-wider">Malla Actual</span>
              <span className="text-sm font-bold text-slate-200 font-mono">
                {currentTris.toLocaleString()} <span className="text-[11px] font-normal text-slate-400">tris</span>
              </span>
              <span className="text-[10px] text-slate-500 block">
                {currentVerts.toLocaleString()} vértices
              </span>
            </div>
            <div>
              <span className="text-[10px] text-emerald-400 block uppercase font-mono tracking-wider">Objetivo Estimado</span>
              <span className="text-sm font-bold text-emerald-300 font-mono">
                ~{estimatedTargetTris.toLocaleString()} <span className="text-[11px] font-normal text-emerald-400/80">tris</span>
              </span>
              <span className="text-[10px] text-emerald-500/80 block">
                -{Math.round((1 - effectiveRatio) * 100)}% reducción estimada
              </span>
            </div>
          </div>

          {/* Preset Buttons */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-300 flex items-center justify-between">
              <span>Perfiles de Reducción</span>
              {useCustom && (
                <button
                  type="button"
                  onClick={() => setUseCustom(false)}
                  className="text-[10px] text-emerald-400 hover:underline cursor-pointer"
                >
                  Usar presets
                </button>
              )}
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {(Object.keys(REDUCTION_PRESETS) as ReductionPreset[]).map((key) => {
                const item = REDUCTION_PRESETS[key];
                const active = !useCustom && preset === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setPreset(key);
                      setUseCustom(false);
                    }}
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                      active
                        ? 'bg-emerald-500/20 border-emerald-400 text-slate-100 shadow-sm'
                        : 'bg-[#121c2b] border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div className="text-xs font-bold text-emerald-300">{item.label}</div>
                    <div className="text-[10px] text-slate-400 mt-0.5 line-clamp-1">{item.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom Slider */}
          <div className="p-3 rounded-xl bg-[#121c2b] border border-slate-800 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-300 font-medium flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5 text-emerald-400" />
                Porcentaje de reducción manual
              </span>
              <span className="font-mono font-bold text-emerald-400">-{customRatio}%</span>
            </div>
            <input
              type="range"
              min={5}
              max={95}
              step={5}
              value={customRatio}
              onChange={(e) => {
                setCustomRatio(Number(e.target.value));
                setUseCustom(true);
              }}
              className="w-full accent-emerald-500 cursor-pointer"
            />
            <div className="flex justify-between text-[10px] text-slate-500 font-mono">
              <span>-5% (Sutil)</span>
              <span>-50% (Medio)</span>
              <span>-95% (Extremo)</span>
            </div>
          </div>

          {/* Botanical Protections */}
          <div className="space-y-2 pt-1">
            <span className="text-xs font-semibold text-slate-300 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              Protecciones Botánicas Inteligentes
            </span>
            <div className="grid grid-cols-1 gap-1.5">
              <label className="flex items-center justify-between p-2 rounded-lg bg-[#121c2b] border border-slate-800/80 text-xs text-slate-300 cursor-pointer hover:border-slate-700">
                <div>
                  <span className="font-medium block">Preservar Silueta y Bordes de Hojas</span>
                  <span className="text-[10px] text-slate-400">LockBorder: evita que las tarjetas de hojas y pétalos se encojan</span>
                </div>
                <input
                  type="checkbox"
                  checked={preserveBorders}
                  onChange={(e) => setPreserveBorders(e.target.checked)}
                  className="accent-emerald-500 w-4 h-4 ml-2"
                />
              </label>

              <label className="flex items-center justify-between p-2 rounded-lg bg-[#121c2b] border border-slate-800/80 text-xs text-slate-300 cursor-pointer hover:border-slate-700">
                <div>
                  <span className="font-medium block">Proteger Costuras y Mapeo UV</span>
                  <span className="text-[10px] text-slate-400">Ponderación de atributos para que las texturas no se desfasen</span>
                </div>
                <input
                  type="checkbox"
                  checked={preserveUVs}
                  onChange={(e) => setPreserveUVs(e.target.checked)}
                  className="accent-emerald-500 w-4 h-4 ml-2"
                />
              </label>

              <label className="flex items-center justify-between p-2 rounded-lg bg-[#121c2b] border border-slate-800/80 text-xs text-slate-300 cursor-pointer hover:border-slate-700">
                <div>
                  <span className="font-medium block">Recalcular Normales Suaves Orgánicas</span>
                  <span className="text-[10px] text-slate-400">Elimina faceteado en troncos curvos y ramas</span>
                </div>
                <input
                  type="checkbox"
                  checked={smoothNormals}
                  onChange={(e) => setSmoothNormals(e.target.checked)}
                  className="accent-emerald-500 w-4 h-4 ml-2"
                />
              </label>

              <label className="flex items-center justify-between p-2 rounded-lg bg-[#121c2b] border border-slate-800/80 text-xs text-slate-300 cursor-pointer hover:border-slate-700">
                <div>
                  <span className="font-medium block">Optimizar también Base del Ecosistema</span>
                  <span className="text-[10px] text-slate-400">Aplica reducción al terreno/disco si está visible</span>
                </div>
                <input
                  type="checkbox"
                  checked={optimizeBase}
                  onChange={(e) => setOptimizeBase(e.target.checked)}
                  className="accent-emerald-500 w-4 h-4 ml-2"
                />
              </label>
            </div>
          </div>

          {/* Report of last run */}
          {lastStats && (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs space-y-1">
              <div className="font-bold text-emerald-300 flex items-center gap-1.5">
                <Check className="w-4 h-4" />
                ¡Optimización completada con éxito! (-{lastStats.reductionPercentage}%)
              </div>
              <div className="text-[11px] text-slate-300 flex justify-between pt-1">
                <span>Triángulos: {lastStats.originalTris.toLocaleString()} → <strong className="text-emerald-300">{lastStats.optimizedTris.toLocaleString()}</strong></span>
                <span className="text-slate-400">{lastStats.durationMs} ms</span>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 px-5 py-3 border-t border-slate-800 bg-[#121c2b]">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-lg border border-slate-700 text-slate-300 hover:bg-slate-800 text-xs font-semibold cursor-pointer"
          >
            Cerrar
          </button>
          <button
            type="button"
            onClick={handleExecute}
            disabled={isProcessing}
            className="px-4 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-bold text-xs flex items-center gap-2 cursor-pointer shadow-lg shadow-emerald-500/20"
          >
            {isProcessing ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Optimizando Mallas...
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" />
                Aplicar Optimización
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
