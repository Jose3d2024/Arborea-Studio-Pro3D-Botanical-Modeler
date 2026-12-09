import React, { useState } from 'react';

export type WorkspacePhase =
  | 'catalog'
  | 'sculpt'
  | 'anatomy'
  | 'leaves'
  | 'vines'
  | 'shaders'
  | 'scene'
  | 'library';

export const WORKSPACE_PHASE_ORDER: WorkspacePhase[] = [
  'catalog',
  'sculpt',
  'anatomy',
  'leaves',
  'vines',
  'shaders',
  'scene',
  'library',
];

export interface PhaseMeta {
  shortLabel: string;
  icon: string;
  title: string;
  subtitle: string;
  badgeClass: string;
  borderAccent: string;
}

export const PHASE_META: Record<WorkspacePhase, PhaseMeta> = {
  catalog: {
    shortLabel: 'Especies',
    icon: '🌳',
    title: 'Especies e IA',
    subtitle: 'Explora catálogos, híbridos o genera desde imagen',
    badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    borderAccent: 'border-emerald-500/50',
  },
  sculpt: {
    shortLabel: 'Modelar 3D',
    icon: '✏️',
    title: 'Modelado 3D Directo',
    subtitle: 'Esculpe tronco, ramas, raíces, nodos, spline y poda',
    badgeClass: 'bg-amber-500/20 text-amber-200 border-amber-400/45',
    borderAccent: 'border-amber-400/50',
  },
  anatomy: {
    shortLabel: 'Anatomía',
    icon: '🧩',
    title: 'Anatomía y Estructura',
    subtitle: 'Piezas modulares, proporciones, copa y ramificación',
    badgeClass: 'bg-sky-500/20 text-sky-200 border-sky-400/45',
    borderAccent: 'border-sky-400/50',
  },
  leaves: {
    shortLabel: 'Hojas',
    icon: '🍃',
    title: 'Diseñador de Hojas 3D',
    subtitle: 'Silueta, simetría, curvatura, carnosidad y shaders de hoja',
    badgeClass: 'bg-lime-500/20 text-lime-200 border-lime-400/45',
    borderAccent: 'border-lime-400/50',
  },
  vines: {
    shortLabel: 'Trepadoras',
    icon: '🪴',
    title: 'Lianas e Hiedra 3D',
    subtitle: 'Enredaderas con física y crecimiento adherente sobre malla',
    badgeClass: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/45',
    borderAccent: 'border-emerald-400/50',
  },
  shaders: {
    shortLabel: 'Shaders',
    icon: '🎨',
    title: 'Shaders y Color PBR',
    subtitle: 'Modos GLSL, paletas multicolor, translucidez y brillo',
    badgeClass: 'bg-fuchsia-500/20 text-fuchsia-200 border-fuchsia-400/45',
    borderAccent: 'border-fuchsia-400/50',
  },
  scene: {
    shortLabel: 'Escena',
    icon: '📦',
    title: 'Escena, LOD y Exportar',
    subtitle: 'Base 3D, iluminación, viento, estilos de malla y exportación',
    badgeClass: 'bg-cyan-500/20 text-cyan-200 border-cyan-400/45',
    borderAccent: 'border-cyan-400/50',
  },
  library: {
    shortLabel: 'Biblioteca',
    icon: '📚',
    title: 'Biblioteca Local',
    subtitle: 'Tus modelos guardados, partes modulares y hojas propias',
    badgeClass: 'bg-amber-500/20 text-amber-200 border-amber-400/45',
    borderAccent: 'border-amber-400/50',
  },
};

export interface StudioPhaseWindowProps {
  phase: WorkspacePhase;
  isOpen: boolean;
  floating: boolean;
  width: number;
  pos: { x: number; y: number };
  containerRef: React.RefObject<HTMLDivElement | null>;
  onChangeWidth: (w: number) => void;
  onCommitWidth: (w: number) => void;
  onChangePos: (pos: { x: number; y: number }) => void;
  onResetPos: () => void;
  onToggleFloating: () => void;
  onClose: () => void;
  children: React.ReactNode;
}

export const StudioPhaseWindow: React.FC<StudioPhaseWindowProps> = ({
  phase,
  isOpen,
  floating,
  width,
  pos,
  containerRef,
  onChangeWidth,
  onCommitWidth,
  onChangePos,
  onResetPos,
  onToggleFloating,
  onClose,
  children,
}) => {
  const [isResizing, setIsResizing] = useState(false);

  if (!isOpen) return null;

  const meta = PHASE_META[phase];

  const handleTitlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!floating) return;
    if ((e.target as HTMLElement).closest('button')) return;
    const containerEl = containerRef.current;
    if (!containerEl) return;

    e.preventDefault();
    const containerRect = containerEl.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    const startPos = { ...pos };
    const winW = Math.min(width, 460);

    const onMove = (mv: PointerEvent) => {
      const maxX = Math.max(8, containerRect.width - Math.min(winW, containerRect.width - 16) - 8);
      const maxY = Math.max(8, containerRect.height - 64);
      const nextX = Math.round(Math.max(8, Math.min(maxX, startPos.x + (mv.clientX - startX))));
      const nextY = Math.round(Math.max(8, Math.min(maxY, startPos.y + (mv.clientY - startY))));
      onChangePos({ x: nextX, y: nextY });
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleResizePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = floating ? Math.min(width, 540) : width;
    let latestW = startW;
    const minW = 260;
    const maxW = floating ? 540 : 580;
    setIsResizing(true);

    const onMove = (mv: PointerEvent) => {
      latestW = Math.round(Math.max(minW, Math.min(maxW, startW + (mv.clientX - startX))));
      onChangeWidth(latestW);
    };

    const onUp = () => {
      setIsResizing(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      onCommitWidth(latestW);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const titlebar = (
    <div
      onPointerDown={handleTitlePointerDown}
      title={floating ? 'Arrastra desde aquí para mover esta ventana' : undefined}
      className={`px-2.5 py-2 bg-[#0b111a] border-b border-slate-800/90 flex items-center justify-between gap-2 shrink-0 select-none ${
        floating ? 'cursor-grab active:cursor-grabbing' : ''
      }`}
    >
      <div className="flex items-center gap-2 min-w-0">
        {floating && <span className="text-slate-500 text-xs leading-none shrink-0">⋮⋮</span>}
        <span
          className={`w-6 h-6 rounded-md border flex items-center justify-center text-xs shrink-0 ${meta.badgeClass}`}
        >
          {meta.icon}
        </span>
        <div className="min-w-0">
          <div className="text-[11.5px] font-bold text-slate-100 leading-tight truncate">
            {meta.title}
          </div>
          <div className="text-[9.5px] text-slate-400 leading-tight truncate">{meta.subtitle}</div>
        </div>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        {floating && (
          <button
            type="button"
            onClick={onResetPos}
            title="Restablecer posición de la ventana"
            className="w-6 h-6 rounded bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white text-[11px] flex items-center justify-center cursor-pointer"
          >
            ↺
          </button>
        )}
        <button
          type="button"
          onClick={onToggleFloating}
          title={floating ? 'Acoplar a la izquierda' : 'Flotar ventana sobre el visor 3D'}
          className="w-6 h-6 rounded bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-slate-200 hover:text-emerald-300 text-[11px] flex items-center justify-center cursor-pointer"
        >
          {floating ? '📌' : '❐'}
        </button>
        <button
          type="button"
          onClick={onClose}
          title="Ocultar ventana (Tecla H)"
          className="w-6 h-6 rounded bg-slate-800/90 hover:bg-rose-900/70 border border-slate-700 hover:border-rose-500/60 text-slate-300 hover:text-rose-200 text-[11px] flex items-center justify-center cursor-pointer"
        >
          ✕
        </button>
      </div>
    </div>
  );

  if (floating) {
    const floatW = Math.min(Math.max(260, width), 540);
    return (
      <div
        style={{
          left: `${pos.x}px`,
          top: `${pos.y}px`,
          width: `${floatW}px`,
          maxWidth: 'calc(100% - 16px)',
          maxHeight: 'calc(100% - 72px)',
        }}
        className={`absolute z-30 bg-[#0d1522]/95 backdrop-blur-md border ${meta.borderAccent} rounded-xl shadow-2xl flex flex-col overflow-hidden pointer-events-auto`}
      >
        {titlebar}
        <div className="flex-1 overflow-y-auto studio-scroll p-2.5 space-y-3">{children}</div>
        <div
          role="separator"
          aria-orientation="vertical"
          title="Arrastra para cambiar el ancho de la ventana"
          onPointerDown={handleResizePointerDown}
          className={`absolute top-9 right-0 bottom-0 w-1.5 cursor-col-resize transition-colors ${
            isResizing ? 'bg-emerald-400/70' : 'hover:bg-emerald-500/40'
          }`}
        />
      </div>
    );
  }

  return (
    <>
      <aside
        style={{ width: `${Math.max(260, Math.min(580, width))}px` }}
        className="shrink-0 h-full bg-[#0e151f] flex flex-col z-20 min-w-[260px] max-w-[580px] border-r border-slate-800/80"
      >
        {titlebar}
        <div className="flex-1 overflow-y-auto studio-scroll p-2.5 space-y-3">{children}</div>
      </aside>
      <div
        role="separator"
        aria-orientation="vertical"
        title="Arrastra para cambiar el ancho del panel izquierdo"
        onPointerDown={handleResizePointerDown}
        className={`w-1.5 shrink-0 h-full cursor-col-resize flex items-center justify-center transition-colors border-r border-slate-800/80 z-30 select-none ${
          isResizing ? 'bg-emerald-400/80' : 'bg-[#0b111a] hover:bg-emerald-500/55'
        }`}
      >
        <div className="w-0.5 h-10 rounded-full bg-slate-500/75" />
      </div>
    </>
  );
};
