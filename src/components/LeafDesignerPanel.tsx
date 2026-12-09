import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CustomLeafDesign,
  LeafCompoundMode,
  LeafMarginStyle,
  LeafProfilePoint,
  LeafShaderStyle,
  LeafVenationStyle,
} from '../types/botany';
import {
  DEFAULT_CUSTOM_LEAF_DESIGN,
  LEAF_COMPOUND_META,
  LEAF_MARGIN_META,
  LEAF_SHADER_META,
  LEAF_VENATION_META,
  LeafEditHandle2D,
  drawLeafDesignOnCanvas,
  getLeafContourHandles2D,
  renderLeafPreviewDataUrl,
  sampleLeafSideWidth,
} from '../data/leafLibrary';

interface LeafDesignerPanelProps {
  activeLeaf: CustomLeafDesign | null | undefined;
  speciesLeaf?: CustomLeafDesign | null;
  isAppliedToTree: boolean;
  libraryLeaves: CustomLeafDesign[];
  onApplyLeafToTree: (leaf: CustomLeafDesign) => void;
  onClearLeafFromTree: () => void;
  onSaveLeafToLibrary: (leaf: CustomLeafDesign) => void;
  onDeleteLeafFromLibrary: (id: string) => void;
  initialDraftLeaf?: CustomLeafDesign | null;
}

const PALETTE_PRESETS: Array<{
  label: string;
  colorBase: string;
  colorTip: string;
  colorVein: string;
  colorEdge: string;
  colorVariegation: string;
}> = [
  {
    label: 'Bosque',
    colorBase: '#1a4f25',
    colorTip: '#5eb840',
    colorVein: '#a3e635',
    colorEdge: '#3f6212',
    colorVariegation: '#fef3c7',
  },
  {
    label: 'Otoño',
    colorBase: '#7c2d12',
    colorTip: '#ea580c',
    colorVein: '#fde047',
    colorEdge: '#dc2626',
    colorVariegation: '#fed7aa',
  },
  {
    label: 'Neón',
    colorBase: '#0d4a26',
    colorTip: '#16a34a',
    colorVein: '#f43f5e',
    colorEdge: '#fb7185',
    colorVariegation: '#fda4af',
  },
  {
    label: 'Mármol',
    colorBase: '#14532d',
    colorTip: '#22c55e',
    colorVein: '#fef9c3',
    colorEdge: '#15803d',
    colorVariegation: '#fef3c7',
  },
  {
    label: 'Pruinosa',
    colorBase: '#648b84',
    colorTip: '#e18aaa',
    colorVein: '#cbd5e1',
    colorEdge: '#f43f5e',
    colorVariegation: '#e2e8f0',
  },
  {
    label: 'Abisal',
    colorBase: '#0f4c3a',
    colorTip: '#06b6d4',
    colorVein: '#67e8f9',
    colorEdge: '#38bdf8',
    colorVariegation: '#c084fc',
  },
];

const CANVAS_SIZE = 236;

export const LeafDesignerPanel: React.FC<LeafDesignerPanelProps> = ({
  activeLeaf,
  speciesLeaf,
  isAppliedToTree,
  libraryLeaves,
  onApplyLeafToTree,
  onClearLeafFromTree,
  onSaveLeafToLibrary,
  onDeleteLeafFromLibrary,
  initialDraftLeaf,
}) => {
  const [draft, setDraft] = useState<CustomLeafDesign>(() => ({
    ...DEFAULT_CUSTOM_LEAF_DESIGN,
    ...(initialDraftLeaf || activeLeaf || speciesLeaf || {}),
  }));
  const [leafName, setLeafName] = useState<string>(() =>
    (initialDraftLeaf || activeLeaf || speciesLeaf)?.name || 'Mi Hoja Botánica'
  );
  const [canvasTool, setCanvasTool] = useState<'nodes' | 'draw'>('nodes');
  const [libFilter, setLibFilter] = useState<
    | 'all'
    | 'user_custom'
    | 'temperate'
    | 'lobed_special'
    | 'conifer_needles'
    | 'palm_fronds'
    | 'tropical_compound'
    | 'succulent_fleshy'
  >('all');
  const [liveSync, setLiveSync] = useState<boolean>(true);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragNodeRef = useRef<LeafEditHandle2D | null>(null);
  const drawnPtsRef = useRef<Array<{ x: number; y: number }>>([]);
  const isDrawingRef = useRef<boolean>(false);
  const syncTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (initialDraftLeaf) {
      setDraft({ ...DEFAULT_CUSTOM_LEAF_DESIGN, ...initialDraftLeaf });
      setLeafName(initialDraftLeaf.name || 'Hoja Editada');
    } else if (activeLeaf) {
      setDraft({ ...DEFAULT_CUSTOM_LEAF_DESIGN, ...activeLeaf });
      setLeafName(activeLeaf.name || 'Hoja Personalizada');
    } else if (speciesLeaf) {
      setDraft({ ...DEFAULT_CUSTOM_LEAF_DESIGN, ...speciesLeaf });
      setLeafName(speciesLeaf.name || 'Hoja de Especie');
    }
  }, [initialDraftLeaf, activeLeaf, speciesLeaf]);

  const updateDraft = useCallback(
    (patch: Partial<CustomLeafDesign>, immediateApply = false) => {
      setDraft((prev) => {
        const next: CustomLeafDesign = { ...prev, ...patch };
        if (liveSync && (isAppliedToTree || immediateApply)) {
          if (syncTimerRef.current !== null) {
            window.clearTimeout(syncTimerRef.current);
          }
          if (immediateApply) {
            onApplyLeafToTree(next);
          } else {
            syncTimerRef.current = window.setTimeout(() => {
              syncTimerRef.current = null;
              onApplyLeafToTree(next);
            }, 110);
          }
        }
        return next;
      });
    },
    [liveSync, isAppliedToTree, onApplyLeafToTree]
  );

  useEffect(() => {
    return () => {
      if (syncTimerRef.current !== null) {
        window.clearTimeout(syncTimerRef.current);
      }
    };
  }, []);

  // Geometry metrics mapping between LeafProfilePoint & interactive 236x236 Canvas
  const canvasLayout = useMemo(() => {
    const petiolePx = Math.max(8, CANVAS_SIZE * 0.14 * ((draft.petioleLength || 0.14) / 0.2));
    const bladeBaseY = CANVAS_SIZE - petiolePx - 8;
    const lenPx = Math.max(40, bladeBaseY - 12);
    const halfMaxPx = lenPx * Math.max(0.14, draft.aspectRatio) * 0.5;
    const asymShiftPx = (draft.asymmetry || 0) * lenPx * 0.25;
    return { cx: CANVAS_SIZE * 0.5, bladeBaseY, lenPx, halfMaxPx, asymShiftPx };
  }, [draft.petioleLength, draft.aspectRatio, draft.asymmetry]);

  // Paint live 2D canvas + node handles + active draw stroke
  const redrawInteractiveCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    drawLeafDesignOnCanvas(ctx, draft, CANVAS_SIZE, CANVAS_SIZE);

    const { cx, bladeBaseY, lenPx, halfMaxPx, asymShiftPx } = canvasLayout;

    // Subtle symmetry guide axis
    ctx.save();
    ctx.strokeStyle = draft.symmetric
      ? 'rgba(52, 211, 153, 0.28)'
      : 'rgba(251, 191, 36, 0.28)';
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx, CANVAS_SIZE - 4);
    ctx.lineTo(cx, 6);
    ctx.stroke();
    ctx.restore();

    // Draw contour nodes aligned 1:1 with the rendered leaf silhouette (simple, lobed, palmate star, fan, peltate, or compound)
    if (canvasTool === 'nodes') {
      const handles = getLeafContourHandles2D(draft, cx, bladeBaseY, lenPx);
      handles.forEach((h) => {
        ctx.save();
        ctx.fillStyle = h.side === 'right' ? '#34d399' : '#fbbf24';
        ctx.strokeStyle = '#090f18';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.isEndpoint ? 4.2 : 5.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      });
    }

    // Active freehand contour draw preview
    if (canvasTool === 'draw' && drawnPtsRef.current.length >= 2) {
      ctx.save();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(drawnPtsRef.current[0].x, drawnPtsRef.current[0].y);
      for (let i = 1; i < drawnPtsRef.current.length; i++) {
        ctx.lineTo(drawnPtsRef.current[i].x, drawnPtsRef.current[i].y);
      }
      ctx.stroke();
      ctx.restore();
    }
  }, [draft, canvasLayout, canvasTool]);

  useEffect(() => {
    redrawInteractiveCanvas();
  }, [redrawInteractiveCanvas]);

  const toCanvasLocal = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const scaleX = CANVAS_SIZE / Math.max(1, rect.width);
    const scaleY = CANVAS_SIZE / Math.max(1, rect.height);
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = toCanvasLocal(e);

    if (canvasTool === 'draw') {
      isDrawingRef.current = true;
      drawnPtsRef.current = [pt];
      redrawInteractiveCanvas();
      return;
    }

    const { cx, bladeBaseY, lenPx } = canvasLayout;
    const handles = getLeafContourHandles2D(draft, cx, bladeBaseY, lenPx);
    let best: { handle: LeafEditHandle2D; dist: number } | null = null;
    for (const h of handles) {
      const d = Math.hypot(pt.x - h.x, pt.y - h.y);
      if (d < 16 && (!best || d < best.dist)) {
        best = { handle: h, dist: d };
      }
    }

    if (best) {
      dragNodeRef.current = best.handle;
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = toCanvasLocal(e);

    if (canvasTool === 'draw' && isDrawingRef.current) {
      const last = drawnPtsRef.current[drawnPtsRef.current.length - 1];
      if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) >= 4) {
        drawnPtsRef.current.push(pt);
        redrawInteractiveCanvas();
      }
      return;
    }

    const drag = dragNodeRef.current;
    if (!drag) return;
    const { cx, bladeBaseY, lenPx } = canvasLayout;

    if (drag.mode === 'polar') {
      const polarCount = draft.isPalmateStar
        ? Math.max(4, Math.min(7, Math.round(draft.lobeCount || 5)) + 1)
        : 9;
      const baseHandles = getLeafContourHandles2D(
        { ...draft, polarContourMultipliers: undefined },
        cx,
        bladeBaseY,
        lenPx
      );
      const baseH = baseHandles.find((h) => h.idx === drag.idx && h.side === drag.side);
      const baseDist = baseH ? Math.hypot(baseH.x - baseH.ox, baseH.y - baseH.oy) : 24;
      const curDist = Math.hypot(pt.x - drag.ox, pt.y - drag.oy);
      const mult = Number(Math.max(0.22, Math.min(1.85, curDist / Math.max(8, baseDist))).toFixed(3));
      const baseMults =
        draft.polarContourMultipliers && draft.polarContourMultipliers.length === polarCount
          ? draft.polarContourMultipliers
          : Array.from({ length: polarCount }, () => ({ left: 1.0, right: 1.0 }));
      const nextMults = baseMults.map((m, idx) => {
        if (idx !== drag.idx) return m;
        if (draft.symmetric) return { left: mult, right: mult };
        return drag.side === 'left' ? { ...m, left: mult } : { ...m, right: mult };
      });
      updateDraft({ polarContourMultipliers: nextMults });
      return;
    }

    const p = draft.profile[drag.idx];
    if (!p) return;

    let targetLenPx = lenPx;
    let targetWidthFactor = 1.0;
    if (draft.compoundMode === 'palmate_compound' || draft.compoundMode === 'trifoliate') {
      const count =
        draft.compoundMode === 'trifoliate' ? 3 : Math.max(5, Math.min(11, Math.round(draft.lobeCount || 5)));
      targetLenPx = lenPx * 0.9;
      targetWidthFactor = count >= 8 ? 0.52 : 0.72;
    } else if (draft.compoundMode === 'pinnate_compound') {
      const pairs = Math.max(2, Math.min(14, Math.round(draft.leafletPairs || 4)));
      const pIdx = Math.floor(pairs / 2);
      const tP = (pIdx + 0.55) / (pairs + 0.9);
      const env = pairs >= 8 ? Math.sin(Math.pow(tP, 0.75) * Math.PI * 0.85 + 0.15) : 1.0 - (pIdx / (pairs + 1)) * 0.22;
      targetLenPx = lenPx * (pairs >= 8 ? 0.42 : 0.34) * env;
      targetWidthFactor = pairs >= 8 ? 0.62 : 0.75;
    }
    const targetHalfMaxPx = targetLenPx * Math.max(0.14, draft.aspectRatio) * 0.5 * targetWidthFactor;
    const rawCur = drag.side === 'left' ? p.left : p.right;
    const renderedCur = sampleLeafSideWidth(draft, p.v, drag.side);
    const marginMult = rawCur > 0.02 && renderedCur > 0.01 ? renderedCur / rawCur : 1.0;
    const curSpanPx =
      draft.compoundMode === 'pinnate_compound'
        ? Math.hypot(pt.x - drag.ox, pt.y - drag.oy)
        : Math.abs(pt.x - drag.ox);
    const distNorm = Math.max(0, Math.min(1.25, curSpanPx / Math.max(8, targetHalfMaxPx * marginMult)));
    const val = Number(distNorm.toFixed(3));
    const nextProfile: LeafProfilePoint[] = draft.profile.map((item, idx) => {
      if (idx !== drag.idx) return item;
      if (draft.symmetric) {
        return { ...item, left: val, right: val };
      }
      return drag.side === 'left'
        ? { ...item, left: val }
        : { ...item, right: val };
    });
    updateDraft({
      profile: nextProfile,
    });
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    if (canvasTool === 'draw' && isDrawingRef.current) {
      isDrawingRef.current = false;
      const stroke = drawnPtsRef.current;
      drawnPtsRef.current = [];
      if (stroke.length >= 4) {
        const { cx, bladeBaseY, lenPx, halfMaxPx, asymShiftPx } = canvasLayout;
        const leftSamples = new Array<number>(9).fill(0);
        const rightSamples = new Array<number>(9).fill(0);
        const hasLeft = new Array<boolean>(9).fill(false);
        const hasRight = new Array<boolean>(9).fill(false);

        stroke.forEach((sp) => {
          const v = Math.max(0, Math.min(1, (bladeBaseY - sp.y) / Math.max(10, lenPx)));
          const station = Math.min(8, Math.max(0, Math.round(v * 8)));
          const midX = cx + Math.sin((station / 8) * Math.PI) * asymShiftPx;
          const dx = sp.x - midX;
          const norm = Math.max(0, Math.min(1.18, Math.abs(dx) / Math.max(8, halfMaxPx)));
          if (dx >= 0) {
            rightSamples[station] = Math.max(rightSamples[station], norm);
            hasRight[station] = true;
          } else {
            leftSamples[station] = Math.max(leftSamples[station], norm);
            hasLeft[station] = true;
          }
        });

        const nextProfile: LeafProfilePoint[] = draft.profile.map((orig, idx) => {
          const fallback = idx === 8 ? 0 : orig.right;
          if (draft.symmetric) {
            const w = hasRight[idx]
              ? rightSamples[idx]
              : hasLeft[idx]
              ? leftSamples[idx]
              : fallback;
            return { v: orig.v, left: Number(w.toFixed(3)), right: Number(w.toFixed(3)) };
          }
          const lw = hasLeft[idx] ? leftSamples[idx] : orig.left;
          const rw = hasRight[idx] ? rightSamples[idx] : orig.right;
          return { v: orig.v, left: Number(lw.toFixed(3)), right: Number(rw.toFixed(3)) };
        });

        updateDraft(
          {
            profile: nextProfile,
            polarContourMultipliers: undefined,
            isPalmateStar: false,
            isFanNotched: false,
            isPeltateRound: false,
          },
          true
        );
      }
      redrawInteractiveCanvas();
      return;
    }

    if (dragNodeRef.current) {
      dragNodeRef.current = null;
      if (liveSync && isAppliedToTree) {
        onApplyLeafToTree(draft);
      }
    }
  };

  const filteredLib = useMemo(() => {
    if (libFilter === 'all') return libraryLeaves;
    return libraryLeaves.filter((l) => l.category === libFilter);
  }, [libraryLeaves, libFilter]);

  const handleLoadPreset = (leaf: CustomLeafDesign) => {
    const cloned: CustomLeafDesign = {
      ...DEFAULT_CUSTOM_LEAF_DESIGN,
      ...leaf,
      profile: leaf.profile.map((pt) => ({ ...pt })),
    };
    setDraft(cloned);
    setLeafName(cloned.name);
    onApplyLeafToTree(cloned);
  };

  return (
    <div className="flex flex-col gap-2.5 text-slate-200">
      {/* Header & Apply / Save Controls */}
      <div className="bg-[#131d2b] border border-emerald-500/40 rounded-lg p-2.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
              🍃 Diseñador Universal de Hojas
            </div>
            <div className="text-[9.5px] text-slate-400">
              Funciona en todas las especies, presets y constructor 3D
            </div>
          </div>
          <label className="flex items-center gap-1 text-[10px] text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={liveSync}
              onChange={(e) => setLiveSync(e.target.checked)}
              className="accent-emerald-500"
            />
            <span>En vivo</span>
          </label>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => onApplyLeafToTree({ ...draft, name: leafName.trim() || draft.name })}
            className={`px-2 py-1.5 rounded text-[11px] font-bold border cursor-pointer transition-colors ${
              isAppliedToTree
                ? 'bg-emerald-500 text-slate-950 border-emerald-300'
                : 'bg-emerald-600/80 hover:bg-emerald-500 text-white border-emerald-400'
            }`}
          >
            {isAppliedToTree ? '✓ Aplicada en 3D' : '🌿 Aplicar a Especie'}
          </button>
          <button
            type="button"
            onClick={() => {
              onClearLeafFromTree();
              if (speciesLeaf) {
                setDraft({ ...DEFAULT_CUSTOM_LEAF_DESIGN, ...speciesLeaf });
                setLeafName(speciesLeaf.name);
              }
            }}
            disabled={!isAppliedToTree}
            className={`px-2 py-1.5 rounded text-[11px] font-medium border transition-colors ${
              isAppliedToTree
                ? 'bg-[#1a2434] hover:bg-rose-950/60 border-slate-700 hover:border-rose-400/60 text-slate-200 cursor-pointer'
                : 'bg-[#0e1520] border-slate-800 text-slate-500 cursor-not-allowed'
            }`}
          >
            ↩️ Hoja Original
          </button>
        </div>

        <div className="flex items-center gap-1.5 pt-1 border-t border-slate-800/80">
          <input
            type="text"
            value={leafName}
            onChange={(e) => setLeafName(e.target.value)}
            placeholder="Nombre de hoja para guardar..."
            className="flex-1 min-w-0 bg-[#0b1119] border border-slate-700 rounded px-2 py-1 text-[11px] text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
          />
          <button
            type="button"
            onClick={() => {
              const cleanName = leafName.trim() || draft.name || 'Hoja Personalizada';
              const nextLeaf = { ...draft, name: cleanName };
              setDraft(nextLeaf);
              onSaveLeafToLibrary(nextLeaf);
            }}
            className="px-2.5 py-1 rounded bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/60 text-amber-200 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
          >
            💾 Guardar
          </button>
        </div>
      </div>

      {/* Interactive 2D Contour Canvas */}
      <div className="bg-[#111926] border border-slate-800 rounded-lg p-2.5 space-y-2">
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => setCanvasTool('nodes')}
            className={`px-2 py-0.5 rounded text-[10px] font-semibold border cursor-pointer ${
              canvasTool === 'nodes'
                ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                : 'bg-[#0b1119] border-slate-700 text-slate-300'
            }`}
          >
            🔘 Nodos
          </button>
          <button
            type="button"
            onClick={() => setCanvasTool('draw')}
            className={`px-2 py-0.5 rounded text-[10px] font-semibold border cursor-pointer ${
              canvasTool === 'draw'
                ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                : 'bg-[#0b1119] border-slate-700 text-slate-300'
            }`}
          >
            ✏️ Dibujar
          </button>
          <button
            type="button"
            onClick={() => {
              const nextSym = !draft.symmetric;
              const syncedProfile = nextSym
                ? draft.profile.map((pt) => ({ ...pt, left: pt.right }))
                : draft.profile;
              const syncedPolar =
                nextSym && draft.polarContourMultipliers
                  ? draft.polarContourMultipliers.map((m) => ({ left: m.right, right: m.right }))
                  : draft.polarContourMultipliers;
              updateDraft({
                symmetric: nextSym,
                profile: syncedProfile,
                polarContourMultipliers: syncedPolar,
              });
            }}
            className={`px-2 py-0.5 rounded text-[10px] font-semibold border cursor-pointer ${
              draft.symmetric
                ? 'bg-violet-500/25 border-violet-400 text-violet-200'
                : 'bg-amber-500/20 border-amber-400/60 text-amber-200'
            }`}
          >
            🪞 Simetría: {draft.symmetric ? 'ON' : 'OFF'}
          </button>
          <button
            type="button"
            onClick={() => {
              const targetLeaf = speciesLeaf || DEFAULT_CUSTOM_LEAF_DESIGN;
              setDraft({ ...DEFAULT_CUSTOM_LEAF_DESIGN, ...targetLeaf });
              setLeafName(targetLeaf.name);
            }}
            className="ml-auto px-2 py-0.5 rounded text-[10px] bg-[#0b1119] hover:bg-slate-800 border border-slate-700 text-slate-300 cursor-pointer"
          >
            ↺ Reset
          </button>
        </div>

        <div className="flex flex-col items-center">
          <canvas
            ref={canvasRef}
            width={CANVAS_SIZE}
            height={CANVAS_SIZE}
            onPointerDown={handleCanvasPointerDown}
            onPointerMove={handleCanvasPointerMove}
            onPointerUp={handleCanvasPointerUp}
            onPointerCancel={handleCanvasPointerUp}
            className={`w-[228px] h-[228px] rounded-lg border border-slate-700/90 touch-none ${
              canvasTool === 'draw' ? 'cursor-crosshair' : 'cursor-grab'
            }`}
          />
          <div className="text-[9.5px] text-slate-400 mt-1 text-center">
            {canvasTool === 'nodes'
              ? draft.symmetric
                ? 'Arrastra los puntos verdes para esculpir la silueta simétrica'
                : 'Arrastra puntos verdes (der.) o ámbar (izq.) libremente'
              : 'Dibuja un contorno libre con el ratón sobre el lienzo'}
          </div>
        </div>
      </div>

      {/* Section 1: Library Presets */}
      <details open className="bg-[#111926] border border-slate-800/90 rounded-lg overflow-hidden group">
        <summary className="px-2.5 py-2 bg-[#162133] cursor-pointer flex items-center justify-between text-[11px] font-semibold text-amber-200 select-none">
          <span>📚 Biblioteca de Hojas ({libraryLeaves.length})</span>
          <span className="text-[10px] text-slate-400 group-open:rotate-180 transition-transform">▾</span>
        </summary>
        <div className="p-2 space-y-2">
          <div className="flex flex-wrap gap-1">
            {(
              [
                { id: 'all', label: 'Todas' },
                { id: 'user_custom', label: '★ Guardadas' },
                { id: 'temperate', label: 'Templadas' },
                { id: 'lobed_special', label: 'Lobuladas' },
                { id: 'conifer_needles', label: '🌲 Pinos / Coníferas' },
                { id: 'palm_fronds', label: '🌴 Palmeras' },
                { id: 'tropical_compound', label: 'Tropicales' },
                { id: 'succulent_fleshy', label: 'Carnosas 3D' },
              ] as const
            ).map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setLibFilter(pill.id)}
                className={`px-1.5 py-0.5 rounded text-[9.5px] font-medium border cursor-pointer ${
                  libFilter === pill.id
                    ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                    : 'bg-[#0b1119] border-slate-700 text-slate-400 hover:text-slate-200'
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-1.5 max-h-56 overflow-y-auto pr-0.5">
            {filteredLib.map((leaf) => {
              const previewUrl = renderLeafPreviewDataUrl(leaf, 88);
              const isSelected = draft.id === leaf.id;
              return (
                <div
                  key={leaf.id}
                  onClick={() => handleLoadPreset(leaf)}
                  title={`${leaf.name}: ${leaf.description || ''}`}
                  className={`relative group/leaf rounded border p-1 flex flex-col items-center gap-1 cursor-pointer transition-all ${
                    isSelected
                      ? 'bg-emerald-500/20 border-emerald-400'
                      : 'bg-[#0b1119] border-slate-800 hover:border-emerald-400/60'
                  }`}
                >
                  {!leaf.isBuiltin && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteLeafFromLibrary(leaf.id);
                      }}
                      title="Eliminar hoja guardada"
                      className="absolute top-0.5 right-0.5 w-4 h-4 rounded bg-rose-950/90 hover:bg-rose-700 text-rose-200 text-[9px] flex items-center justify-center opacity-0 group-hover/leaf:opacity-100 cursor-pointer"
                    >
                      ✕
                    </button>
                  )}
                  {previewUrl && (
                    <img
                      src={previewUrl}
                      alt={leaf.name}
                      className="w-12 h-12 rounded bg-[#090f18] object-contain"
                    />
                  )}
                  <span className="text-[9px] text-center text-slate-200 leading-tight line-clamp-2">
                    {leaf.name}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </details>

      {/* Section 2: Morphology, Margins, Fenestrations & Compound */}
      <details open className="bg-[#111926] border border-slate-800/90 rounded-lg overflow-hidden group">
        <summary className="px-2.5 py-2 bg-[#162133] cursor-pointer flex items-center justify-between text-[11px] font-semibold text-emerald-300 select-none">
          <span>📐 Forma, Márgenes, Lóbulos y Compuesta</span>
          <span className="text-[10px] text-slate-400 group-open:rotate-180 transition-transform">▾</span>
        </summary>
        <div className="p-2.5 space-y-2 text-[10px]">
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-0.5">
              <div className="flex justify-between text-slate-300">
                <span>Ancho / Largo</span>
                <span className="text-emerald-300 font-mono">{draft.aspectRatio.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={0.16}
                max={1.55}
                step={0.02}
                value={draft.aspectRatio}
                onChange={(e) => updateDraft({ aspectRatio: Number(e.target.value) })}
                className="w-full accent-emerald-400"
              />
            </label>
            <label className="space-y-0.5">
              <div className="flex justify-between text-slate-300">
                <span>Asimetría / Curva</span>
                <span className="text-emerald-300 font-mono">{draft.asymmetry.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={-0.45}
                max={0.45}
                step={0.02}
                value={draft.asymmetry}
                onChange={(e) => updateDraft({ asymmetry: Number(e.target.value) })}
                className="w-full accent-emerald-400"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <span className="text-slate-400 block mb-0.5">Margen / Dientes</span>
              <select
                value={draft.marginStyle}
                onChange={(e) => updateDraft({ marginStyle: e.target.value as LeafMarginStyle })}
                className="w-full bg-[#0b1119] border border-slate-700 rounded px-1.5 py-1 text-[10px] text-slate-200"
              >
                {(Object.keys(LEAF_MARGIN_META) as LeafMarginStyle[]).map((ms) => (
                  <option key={ms} value={ms}>
                    {LEAF_MARGIN_META[ms].label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <span className="text-slate-400 block mb-0.5">Arquitectura Compuesta</span>
              <select
                value={draft.compoundMode}
                onChange={(e) => updateDraft({ compoundMode: e.target.value as LeafCompoundMode })}
                className="w-full bg-[#0b1119] border border-slate-700 rounded px-1.5 py-1 text-[10px] text-slate-200"
              >
                {(Object.keys(LEAF_COMPOUND_META) as LeafCompoundMode[]).map((cm) => (
                  <option key={cm} value={cm}>
                    {LEAF_COMPOUND_META[cm]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {draft.marginStyle !== 'entire' && (
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-0.5">
                <div className="flex justify-between text-slate-300">
                  <span>Profundidad Diente</span>
                  <span className="text-emerald-300 font-mono">{Math.round(draft.marginDepth * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.02}
                  max={0.55}
                  step={0.02}
                  value={draft.marginDepth}
                  onChange={(e) => updateDraft({ marginDepth: Number(e.target.value) })}
                  className="w-full accent-emerald-400"
                />
              </label>
              <label className="space-y-0.5">
                <div className="flex justify-between text-slate-300">
                  <span>Frecuencia</span>
                  <span className="text-emerald-300 font-mono">{draft.marginFrequency}</span>
                </div>
                <input
                  type="range"
                  min={2}
                  max={14}
                  step={1}
                  value={draft.marginFrequency}
                  onChange={(e) => updateDraft({ marginFrequency: Number(e.target.value) })}
                  className="w-full accent-emerald-400"
                />
              </label>
            </div>
          )}

          <div className="grid grid-cols-2 gap-1">
            <button
              type="button"
              onClick={() =>
                updateDraft({
                  isPalmateStar: !draft.isPalmateStar,
                  isFanNotched: false,
                  isPeltateRound: false,
                  isNeedleSpray: false,
                })
              }
              className={`px-1.5 py-1 rounded border text-[9.5px] cursor-pointer ${
                draft.isPalmateStar
                  ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200 font-semibold'
                  : 'bg-[#0b1119] border-slate-700 text-slate-300'
              }`}
            >
              🍁 Palmeada
            </button>
            <button
              type="button"
              onClick={() =>
                updateDraft({
                  isFanNotched: !draft.isFanNotched,
                  isPalmateStar: false,
                  isPeltateRound: false,
                  isNeedleSpray: false,
                })
              }
              className={`px-1.5 py-1 rounded border text-[9.5px] cursor-pointer ${
                draft.isFanNotched
                  ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200 font-semibold'
                  : 'bg-[#0b1119] border-slate-700 text-slate-300'
              }`}
            >
              🪭 Abanico
            </button>
            <button
              type="button"
              onClick={() =>
                updateDraft({
                  isPeltateRound: !draft.isPeltateRound,
                  isPalmateStar: false,
                  isFanNotched: false,
                  isNeedleSpray: false,
                })
              }
              className={`px-1.5 py-1 rounded border text-[9.5px] cursor-pointer ${
                draft.isPeltateRound
                  ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200 font-semibold'
                  : 'bg-[#0b1119] border-slate-700 text-slate-300'
              }`}
            >
              🪷 Peltada
            </button>
            <button
              type="button"
              onClick={() =>
                updateDraft({
                  isNeedleSpray: !draft.isNeedleSpray,
                  isPalmateStar: false,
                  isFanNotched: false,
                  isPeltateRound: false,
                  compoundMode: 'simple',
                })
              }
              className={`px-1.5 py-1 rounded border text-[9.5px] cursor-pointer ${
                draft.isNeedleSpray
                  ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200 font-semibold'
                  : 'bg-[#0b1119] border-slate-700 text-slate-300'
              }`}
            >
              🌲 Acículas / Pino
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-0.5">
              <div className="flex justify-between text-slate-300">
                <span>Fenestraciones / Cortes</span>
                <span className="text-emerald-300 font-mono">{draft.fenestrationCount}</span>
              </div>
              <input
                type="range"
                min={0}
                max={5}
                step={1}
                value={draft.fenestrationCount}
                onChange={(e) => updateDraft({ fenestrationCount: Number(e.target.value) })}
                className="w-full accent-emerald-400"
              />
            </label>
            <label className="space-y-0.5">
              <div className="flex justify-between text-slate-300">
                <span>Peciolo (Tallo)</span>
                <span className="text-emerald-300 font-mono">{Math.round(draft.petioleLength * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={0.4}
                step={0.02}
                value={draft.petioleLength}
                onChange={(e) => updateDraft({ petioleLength: Number(e.target.value) })}
                className="w-full accent-emerald-400"
              />
            </label>
          </div>

          {(draft.compoundMode === 'pinnate_compound' ||
            draft.compoundMode === 'palmate_compound' ||
            draft.isPalmateStar ||
            draft.isNeedleSpray) && (
            <label className="space-y-0.5 block">
              <div className="flex justify-between text-slate-300">
                <span>
                  {draft.compoundMode === 'pinnate_compound'
                    ? 'Pares de Folíolos'
                    : draft.isNeedleSpray
                    ? 'Agujas por Brote'
                    : 'Lóbulos / Puntas'}
                </span>
                <span className="text-emerald-300 font-mono">
                  {draft.compoundMode === 'pinnate_compound' ? draft.leafletPairs : draft.lobeCount}
                </span>
              </div>
              <input
                type="range"
                min={draft.compoundMode === 'pinnate_compound' ? 2 : 3}
                max={draft.compoundMode === 'pinnate_compound' ? 14 : draft.isNeedleSpray ? 15 : 11}
                step={1}
                value={draft.compoundMode === 'pinnate_compound' ? draft.leafletPairs : draft.lobeCount}
                onChange={(e) =>
                  updateDraft(
                    draft.compoundMode === 'pinnate_compound'
                      ? { leafletPairs: Number(e.target.value) }
                      : { lobeCount: Number(e.target.value) }
                  )
                }
                className="w-full accent-emerald-400"
              />
            </label>
          )}
        </div>
      </details>

      {/* Section 3: 3D Angle, Curvature & Fleshiness / Thickness */}
      <details open className="bg-[#111926] border border-cyan-500/35 rounded-lg overflow-hidden group">
        <summary className="px-2.5 py-2 bg-[#152233] cursor-pointer flex items-center justify-between text-[11px] font-semibold text-cyan-300 select-none">
          <span>🌀 Ángulo, Curvatura 3D y Grosor / Carnosidad</span>
          <span className="text-[10px] text-slate-400 group-open:rotate-180 transition-transform">▾</span>
        </summary>
        <div className="p-2.5 space-y-2 text-[10px]">
          <label className="space-y-0.5 block bg-[#0c1420] border border-cyan-500/30 rounded p-2">
            <div className="flex justify-between items-center text-cyan-200 font-semibold">
              <span>🌵 Grosor / Carnosidad 3D</span>
              <span className="font-mono">
                {Math.round(draft.thickness * 100)}% (
                {draft.thickness > 0.03 ? 'Sólido 3D' : 'Hoja fina'})
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={draft.thickness}
              onChange={(e) => updateDraft({ thickness: Number(e.target.value) })}
              className="w-full accent-cyan-400"
            />
          </label>

          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-0.5">
              <div className="flex justify-between text-slate-300">
                <span>Ángulo Inserción</span>
                <span className="text-cyan-300 font-mono">{Math.round(draft.attachAngleDeg)}°</span>
              </div>
              <input
                type="range"
                min={-35}
                max={85}
                step={2}
                value={draft.attachAngleDeg}
                onChange={(e) => updateDraft({ attachAngleDeg: Number(e.target.value) })}
                className="w-full accent-cyan-400"
              />
            </label>
            <label className="space-y-0.5">
              <div className="flex justify-between text-slate-300">
                <span>Curvatura / Arco</span>
                <span className="text-cyan-300 font-mono">{draft.archBend.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={-0.75}
                max={1.15}
                step={0.04}
                value={draft.archBend}
                onChange={(e) => updateDraft({ archBend: Number(e.target.value) })}
                className="w-full accent-cyan-400"
              />
            </label>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            <label className="space-y-0.5">
              <div className="flex justify-between text-slate-300">
                <span>Pliegue V</span>
                <span className="text-cyan-300 font-mono">{draft.crossCup.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={-0.5}
                max={0.85}
                step={0.03}
                value={draft.crossCup}
                onChange={(e) => updateDraft({ crossCup: Number(e.target.value) })}
                className="w-full accent-cyan-400"
              />
            </label>
            <label className="space-y-0.5">
              <div className="flex justify-between text-slate-300">
                <span>Torsión</span>
                <span className="text-cyan-300 font-mono">{Math.round(draft.twistDeg)}°</span>
              </div>
              <input
                type="range"
                min={-60}
                max={60}
                step={2}
                value={draft.twistDeg}
                onChange={(e) => updateDraft({ twistDeg: Number(e.target.value) })}
                className="w-full accent-cyan-400"
              />
            </label>
            <label className="space-y-0.5">
              <div className="flex justify-between text-slate-300">
                <span>Onda Borde</span>
                <span className="text-cyan-300 font-mono">{draft.marginWave.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.04}
                value={draft.marginWave}
                onChange={(e) => updateDraft({ marginWave: Number(e.target.value) })}
                className="w-full accent-cyan-400"
              />
            </label>
          </div>
        </div>
      </details>

      {/* Section 4: Coloring, Venation & 12 Leaf Shaders */}
      <details open className="bg-[#111926] border border-violet-500/35 rounded-lg overflow-hidden group">
        <summary className="px-2.5 py-2 bg-[#1a1830] cursor-pointer flex items-center justify-between text-[11px] font-semibold text-violet-300 select-none">
          <span>🎨 Color, Nervadura y Shaders de Hoja (12)</span>
          <span className="text-[10px] text-slate-400 group-open:rotate-180 transition-transform">▾</span>
        </summary>
        <div className="p-2.5 space-y-2 text-[10px]">
          <div className="grid grid-cols-5 gap-1">
            {(
              [
                { key: 'colorBase', label: 'Base' },
                { key: 'colorTip', label: 'Punta' },
                { key: 'colorVein', label: 'Nervio' },
                { key: 'colorEdge', label: 'Borde' },
                { key: 'colorVariegation', label: 'Mancha' },
              ] as const
            ).map((c) => (
              <label key={c.key} className="flex flex-col items-center gap-0.5 bg-[#0b1119] p-1 rounded border border-slate-800">
                <span className="text-[8.5px] text-slate-400">{c.label}</span>
                <input
                  type="color"
                  value={draft[c.key]}
                  onChange={(e) => updateDraft({ [c.key]: e.target.value })}
                  className="w-7 h-5 rounded border-0 bg-transparent cursor-pointer"
                />
              </label>
            ))}
          </div>

          <div className="flex flex-wrap gap-1">
            {PALETTE_PRESETS.map((pal) => (
              <button
                key={pal.label}
                type="button"
                onClick={() =>
                  updateDraft({
                    colorBase: pal.colorBase,
                    colorTip: pal.colorTip,
                    colorVein: pal.colorVein,
                    colorEdge: pal.colorEdge,
                    colorVariegation: pal.colorVariegation,
                  })
                }
                className="px-1.5 py-0.5 rounded bg-[#0b1119] hover:bg-slate-800 border border-slate-700 text-[9.5px] text-slate-200 flex items-center gap-1 cursor-pointer"
              >
                <span
                  className="w-2.5 h-2.5 rounded-full inline-block border border-white/25"
                  style={{ background: `linear-gradient(135deg, ${pal.colorBase}, ${pal.colorTip})` }}
                />
                {pal.label}
              </button>
            ))}
          </div>

          <div>
            <span className="text-slate-400 block mb-0.5">Patrón de Nervadura</span>
            <select
              value={draft.venation}
              onChange={(e) => updateDraft({ venation: e.target.value as LeafVenationStyle })}
              className="w-full bg-[#0b1119] border border-slate-700 rounded px-2 py-1 text-[10px] text-slate-200"
            >
              {(Object.keys(LEAF_VENATION_META) as LeafVenationStyle[]).map((vs) => (
                <option key={vs} value={vs}>
                  {LEAF_VENATION_META[vs].label} — {LEAF_VENATION_META[vs].description}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <span className="text-slate-400 block">Shader Superficial de Hoja</span>
            <div className="grid grid-cols-3 gap-1">
              {(Object.keys(LEAF_SHADER_META) as LeafShaderStyle[]).map((sh) => {
                const meta = LEAF_SHADER_META[sh];
                const active = draft.shaderStyle === sh;
                return (
                  <button
                    key={sh}
                    type="button"
                    title={meta.description}
                    onClick={() =>
                      updateDraft({
                        shaderStyle: sh,
                        glossiness: meta.defaultGloss,
                        translucency: meta.defaultTranslucency,
                      })
                    }
                    className={`px-1.5 py-1 rounded border text-left text-[9.5px] truncate cursor-pointer ${
                      active
                        ? 'bg-violet-500/30 border-violet-400 text-violet-100 font-semibold'
                        : 'bg-[#0b1119] border-slate-800 text-slate-300 hover:border-violet-400/50'
                    }`}
                  >
                    {meta.icon} {meta.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            <label className="space-y-0.5">
              <div className="flex justify-between text-slate-300">
                <span>Brillo</span>
                <span className="text-violet-300 font-mono">{Math.round(draft.glossiness * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={draft.glossiness}
                onChange={(e) => updateDraft({ glossiness: Number(e.target.value) })}
                className="w-full accent-violet-400"
              />
            </label>
            <label className="space-y-0.5">
              <div className="flex justify-between text-slate-300">
                <span>Translúc.</span>
                <span className="text-violet-300 font-mono">{Math.round(draft.translucency * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={draft.translucency}
                onChange={(e) => updateDraft({ translucency: Number(e.target.value) })}
                className="w-full accent-violet-400"
              />
            </label>
            <label className="space-y-0.5">
              <div className="flex justify-between text-slate-300">
                <span>Variación</span>
                <span className="text-violet-300 font-mono">{Math.round(draft.colorVariation * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={0.55}
                step={0.02}
                value={draft.colorVariation}
                onChange={(e) => updateDraft({ colorVariation: Number(e.target.value) })}
                className="w-full accent-violet-400"
              />
            </label>
          </div>
        </div>
      </details>
    </div>
  );
};
