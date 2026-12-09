import React from 'react';
import { Network, GitBranch, Layers, Sparkles, Compass } from 'lucide-react';

export type SpeedTreeNodeId = 'roots' | 'trunk' | 'branches' | 'leaves' | 'forces';

interface Props {
  activeNode: SpeedTreeNodeId;
  onSelectNode: (node: SpeedTreeNodeId) => void;
  branchCount?: number;
  leafType?: string;
  hasForces?: boolean;
}

export const SpeedTreeGenerationGraph: React.FC<Props> = ({
  activeNode,
  onSelectNode,
  branchCount = 4,
  leafType = 'Hojas',
  hasForces = false,
}) => {
  const nodes: { id: SpeedTreeNodeId; label: string; sub: string; icon: string; badge?: string }[] = [
    { id: 'roots', label: 'Raíces', sub: 'Basales & Aéreas', icon: '🌱' },
    { id: 'trunk', label: 'Tronco', sub: 'Eje & Base', icon: '🪵' },
    { id: 'branches', label: 'Ramas', sub: `${branchCount} por nivel`, icon: '🌿' },
    { id: 'leaves', label: 'Hojas', sub: leafType, icon: '🍃' },
    { id: 'forces', label: 'Fuerzas', sub: 'Viento / Imán', icon: '🧲', badge: hasForces ? 'ON' : undefined },
  ];

  return (
    <div className="bg-[#0b121c] border-b border-slate-800 p-2.5 flex flex-col gap-1.5 select-none shrink-0">
      <div className="flex items-center justify-between px-1">
        <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
          <Network className="w-3.5 h-3.5 text-emerald-400" />
          Grafo de Generación (SpeedTree Graph)
        </span>
        <span className="text-[9px] text-slate-500 font-mono">Jerarquía 3D</span>
      </div>

      <div className="flex items-center justify-between gap-1 overflow-x-auto studio-scroll py-1">
        {nodes.map((n, idx) => {
          const isSelected = activeNode === n.id;
          return (
            <React.Fragment key={n.id}>
              {idx > 0 && (
                <div className="w-2.5 h-[1.5px] bg-slate-700/80 shrink-0 self-center" />
              )}
              <button
                type="button"
                onClick={() => onSelectNode(n.id)}
                className={`relative px-2 py-1.5 rounded-lg border text-left flex items-center gap-1.5 shrink-0 transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-gradient-to-b from-emerald-500/25 to-teal-500/10 border-emerald-400 text-white shadow-md shadow-emerald-500/15 scale-[1.02]'
                    : 'bg-[#0f1826] border-slate-800 text-slate-300 hover:border-slate-700 hover:text-white'
                }`}
              >
                <span className="text-sm leading-none">{n.icon}</span>
                <div className="flex flex-col min-w-0">
                  <div className="flex items-center gap-1">
                    <span className="text-[11px] font-bold leading-tight">{n.label}</span>
                    {n.badge && (
                      <span className="text-[8px] bg-amber-500/20 text-amber-300 border border-amber-400/30 px-1 rounded font-mono">
                        {n.badge}
                      </span>
                    )}
                  </div>
                  <span className="text-[8.5px] text-slate-400 leading-none truncate max-w-[55px]">
                    {n.sub}
                  </span>
                </div>
              </button>
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};
