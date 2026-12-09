import React, { useRef, useState } from 'react';

export interface VisualPartProfileEditorProps {
  mode: 'spline' | 'lathe';
  values: number[];
  minVal: number;
  maxVal: number;
  presets: { label: string; pts: number[] }[];
  onChange: (nextValues: number[]) => void;
}

const SVG_W = 240;
const SVG_H = 188;
const CENTER_X = SVG_W / 2;
const TOP_Y = 16;
const BOT_Y = SVG_H - 18;
const SPAN_Y = BOT_Y - TOP_Y;
const MAX_HALF_W = 86;

export const VisualPartProfileEditor: React.FC<VisualPartProfileEditorProps> = ({
  mode,
  values,
  minVal,
  maxVal,
  presets,
  onChange,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [tool, setTool] = useState<'points' | 'draw'>('points');
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const isDrawingRef = useRef(false);
  const drawSamplesRef = useRef<{ t: number; val: number }[]>([]);

  const safeValues =
    Array.isArray(values) && values.length >= 4
      ? values
      : mode === 'spline'
        ? [0.14, 0.62, 0.98, 0.72, 0.94, 0.42, 0.08]
        : [0.16, 0.68, 0.88, 0.56, 0.78, 0.92];

  const count = safeValues.length;
  const isSpline = mode === 'spline';
  const accentStroke = isSpline ? '#34d399' : '#fbbf24';
  const accentFill = isSpline ? 'rgba(16, 185, 129, 0.24)' : 'rgba(245, 158, 11, 0.24)';
  const accentGlow = isSpline ? 'rgba(52, 211, 153, 0.45)' : 'rgba(251, 191, 36, 0.45)';

  const clampVal = (v: number) =>
    Number(Math.min(maxVal, Math.max(minVal, v)).toFixed(2));

  const valToHalfPx = (v: number) =>
    ((Math.min(maxVal, Math.max(minVal, v)) / maxVal) * MAX_HALF_W);

  const indexToY = (idx: number) =>
    BOT_Y - (idx / Math.max(1, count - 1)) * SPAN_Y;

  const clientToSvgCoords = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: CENTER_X, y: CENTER_X, t: 0.5, val: 0.5 };
    const rect = svg.getBoundingClientRect();
    const sx = ((clientX - rect.left) / Math.max(1, rect.width)) * SVG_W;
    const sy = ((clientY - rect.top) / Math.max(1, rect.height)) * SVG_H;
    const t = Math.min(1, Math.max(0, (BOT_Y - sy) / SPAN_Y));
    const halfPx = Math.abs(sx - CENTER_X);
    const rawVal = (halfPx / MAX_HALF_W) * maxVal;
    return {
      x: sx,
      y: sy,
      t,
      val: clampVal(rawVal),
    };
  };

  const updateSinglePoint = (idx: number, newVal: number) => {
    const next = [...safeValues];
    next[idx] = clampVal(newVal);
    onChange(next);
  };

  const handleSvgPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore pointer capture error
    }

    const pt = clientToSvgCoords(e.clientX, e.clientY);

    if (tool === 'draw') {
      isDrawingRef.current = true;
      drawSamplesRef.current = [{ t: pt.t, val: pt.val }];
      const nearestIdx = Math.min(
        count - 1,
        Math.max(0, Math.round(pt.t * (count - 1)))
      );
      setActiveIdx(nearestIdx);
      updateSinglePoint(nearestIdx, pt.val);
      return;
    }

    // In 'points' mode: find closest node (either by distance or vertical level)
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < count; i++) {
      const ny = indexToY(i);
      const half = valToHalfPx(safeValues[i]);
      const dRight = Math.hypot(pt.x - (CENTER_X + half), pt.y - ny);
      const dLeft = Math.hypot(pt.x - (CENTER_X - half), pt.y - ny);
      const d = Math.min(dRight, dLeft);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }

    setActiveIdx(bestIdx);
    updateSinglePoint(bestIdx, pt.val);
  };

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const pt = clientToSvgCoords(e.clientX, e.clientY);

    if (tool === 'draw' && isDrawingRef.current) {
      drawSamplesRef.current.push({ t: pt.t, val: pt.val });
      const next = [...safeValues];
      const samples = drawSamplesRef.current;
      if (samples.length >= 2) {
        const prev = samples[samples.length - 2];
        const curr = samples[samples.length - 1];
        const tMin = Math.min(prev.t, curr.t);
        const tMax = Math.max(prev.t, curr.t);
        for (let i = 0; i < count; i++) {
          const nodeT = i / Math.max(1, count - 1);
          if (nodeT >= tMin - 0.5 / count && nodeT <= tMax + 0.5 / count) {
            const span = Math.max(0.0001, curr.t - prev.t);
            const alpha = Math.min(1, Math.max(0, (nodeT - prev.t) / span));
            const interp = prev.val + (curr.val - prev.val) * alpha;
            next[i] = clampVal(interp);
          }
        }
        onChange(next);
      }
      return;
    }

    if (activeIdx !== null) {
      updateSinglePoint(activeIdx, pt.val);
    }
  };

  const handleSvgPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    isDrawingRef.current = false;
    drawSamplesRef.current = [];
    setActiveIdx(null);
  };

  const handleAddPoint = () => {
    if (count >= 12) return;
    const nextLen = count + 1;
    const next: number[] = [];
    for (let i = 0; i < nextLen; i++) {
      const u = (i / (nextLen - 1)) * (count - 1);
      const i0 = Math.floor(u);
      const i1 = Math.min(count - 1, i0 + 1);
      const f = u - i0;
      next.push(clampVal(safeValues[i0] * (1 - f) + safeValues[i1] * f));
    }
    onChange(next);
  };

  const handleRemovePoint = () => {
    if (count <= 4) return;
    const nextLen = count - 1;
    const next: number[] = [];
    for (let i = 0; i < nextLen; i++) {
      const u = (i / (nextLen - 1)) * (count - 1);
      const i0 = Math.floor(u);
      const i1 = Math.min(count - 1, i0 + 1);
      const f = u - i0;
      next.push(clampVal(safeValues[i0] * (1 - f) + safeValues[i1] * f));
    }
    onChange(next);
  };

  // Build smooth SVG path + polygon points
  const rightCoords = safeValues.map((v, idx) => ({
    x: CENTER_X + valToHalfPx(v),
    y: indexToY(idx),
    v,
    idx,
  }));
  const leftCoords = [...safeValues]
    .map((v, idx) => ({
      x: CENTER_X - valToHalfPx(v),
      y: indexToY(idx),
      v,
      idx,
    }))
    .reverse();

  const polygonPoints = [...rightCoords, ...leftCoords]
    .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(' ');

  return (
    <div className="space-y-2">
      {/* Toolbar: Mode switch + Add/Remove control nodes */}
      <div className="flex items-center justify-between gap-1 flex-wrap">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setTool('points')}
            className={`px-2 py-0.5 rounded text-[9px] font-semibold border cursor-pointer transition ${
              tool === 'points'
                ? isSpline
                  ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                  : 'bg-amber-500/25 border-amber-400 text-amber-200'
                : 'bg-[#080d14] border-slate-700 text-slate-400 hover:text-slate-200'
            }`}
            title="Arrastra cualquier punto del contorno para esculpir la anchura en ese nivel"
          >
            ✋ Editar por Puntos ({count})
          </button>
          <button
            type="button"
            onClick={() => setTool('draw')}
            className={`px-2 py-0.5 rounded text-[9px] font-semibold border cursor-pointer transition ${
              tool === 'draw'
                ? isSpline
                  ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                  : 'bg-amber-500/25 border-amber-400 text-amber-200'
                : 'bg-[#080d14] border-slate-700 text-slate-400 hover:text-slate-200'
            }`}
            title="Dibuja a mano alzada de abajo arriba para moldear todos los puntos de golpe"
          >
            ✏️ Trazar Silueta
          </button>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleRemovePoint}
            disabled={count <= 4}
            className="px-1.5 py-0.5 rounded text-[9px] font-mono bg-slate-800 hover:bg-slate-700 disabled:opacity-40 border border-slate-700 text-slate-200 cursor-pointer"
            title="Reducir número de puntos de control (mín. 4)"
          >
            −Pt
          </button>
          <button
            type="button"
            onClick={handleAddPoint}
            disabled={count >= 12}
            className="px-1.5 py-0.5 rounded text-[9px] font-mono bg-slate-800 hover:bg-slate-700 disabled:opacity-40 border border-slate-700 text-slate-200 cursor-pointer"
            title="Añadir más puntos de control (máx. 12)"
          >
            +Pt
          </button>
        </div>
      </div>

      {/* Interactive 2D Point Canvas + Quick Presets */}
      <div className="grid grid-cols-[1fr_92px] gap-2 items-stretch">
        <div className="relative bg-[#070b11] rounded-lg border border-slate-800 overflow-hidden select-none">
          <svg
            ref={svgRef}
            viewBox={`0 0 ${SVG_W} ${SVG_H}`}
            onPointerDown={handleSvgPointerDown}
            onPointerMove={handleSvgPointerMove}
            onPointerUp={handleSvgPointerUp}
            onPointerCancel={handleSvgPointerUp}
            className={`w-full h-44 touch-none ${
              tool === 'draw' ? 'cursor-crosshair' : 'cursor-ew-resize'
            }`}
          >
            {/* Horizontal level guide lines */}
            {safeValues.map((_, idx) => {
              const y = indexToY(idx);
              const isHighlighted = activeIdx === idx || hoverIdx === idx;
              return (
                <line
                  key={`grid-${idx}`}
                  x1={CENTER_X - MAX_HALF_W - 8}
                  y1={y}
                  x2={CENTER_X + MAX_HALF_W + 8}
                  y2={y}
                  stroke={isHighlighted ? accentStroke : '#162030'}
                  strokeOpacity={isHighlighted ? 0.55 : 0.75}
                  strokeWidth={isHighlighted ? 1 : 0.7}
                  strokeDasharray={isHighlighted ? 'none' : '2 3'}
                />
              );
            })}

            {/* Symmetry central axis */}
            <line
              x1={CENTER_X}
              y1={6}
              x2={CENTER_X}
              y2={SVG_H - 6}
              stroke="#334155"
              strokeWidth="1"
              strokeDasharray="3 3"
            />

            {/* Top / Bottom labels */}
            <text
              x={10}
              y={14}
              fill="#64748b"
              fontSize="8"
              fontFamily="monospace"
            >
              {isSpline ? 'PUNTA' : 'BORDE SUP.'}
            </text>
            <text
              x={10}
              y={SVG_H - 5}
              fill="#64748b"
              fontSize="8"
              fontFamily="monospace"
            >
              BASE
            </text>

            {/* Lathe horizontal ring ellipses to visualize 3D revolution */}
            {!isSpline &&
              rightCoords.map((pt) => (
                <ellipse
                  key={`ring-${pt.idx}`}
                  cx={CENTER_X}
                  cy={pt.y}
                  rx={Math.max(2, pt.x - CENTER_X)}
                  ry={Math.max(1.5, (pt.x - CENTER_X) * 0.14)}
                  fill="none"
                  stroke="#fbbf24"
                  strokeOpacity="0.28"
                  strokeWidth="0.9"
                />
              ))}

            {/* Spline leaf lateral veins */}
            {isSpline &&
              rightCoords.map((pt) => (
                <g key={`vein-${pt.idx}`} stroke="#34d399" strokeOpacity="0.28" strokeWidth="0.9">
                  <line x1={CENTER_X} y1={pt.y + 4} x2={pt.x} y2={pt.y} />
                  <line x1={CENTER_X} y1={pt.y + 4} x2={2 * CENTER_X - pt.x} y2={pt.y} />
                </g>
              ))}

            {/* Filled symmetrical profile */}
            <polygon
              points={polygonPoints}
              fill={accentFill}
              stroke={accentStroke}
              strokeWidth="1.8"
              strokeLinejoin="round"
            />

            {/* Interactive draggable control nodes on BOTH right and left sides */}
            {rightCoords.map((pt) => {
              const isAct = activeIdx === pt.idx;
              const isHov = hoverIdx === pt.idx;
              const lx = 2 * CENTER_X - pt.x;
              const rNode = isAct ? 6.2 : isHov ? 5.4 : 4.4;
              return (
                <g
                  key={`node-${pt.idx}`}
                  onPointerEnter={() => setHoverIdx(pt.idx)}
                  onPointerLeave={() => setHoverIdx((prev) => (prev === pt.idx ? null : prev))}
                >
                  {/* Horizontal caliper bar connecting left & right nodes when active/hovered */}
                  {(isAct || isHov) && (
                    <line
                      x1={lx}
                      y1={pt.y}
                      x2={pt.x}
                      y2={pt.y}
                      stroke={accentStroke}
                      strokeWidth="1.2"
                      strokeDasharray="2 2"
                    />
                  )}

                  {/* Left mirror control point */}
                  <circle
                    cx={lx}
                    cy={pt.y}
                    r={rNode}
                    fill={isAct ? '#ffffff' : accentStroke}
                    stroke="#060a10"
                    strokeWidth="1.5"
                  />

                  {/* Right primary control point */}
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={rNode + 2}
                    fill={accentGlow}
                    opacity={isAct || isHov ? 1 : 0}
                  />
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={rNode}
                    fill={isAct ? '#ffffff' : accentStroke}
                    stroke="#060a10"
                    strokeWidth="1.5"
                  />

                  {/* Point index & value badge */}
                  <text
                    x={Math.min(SVG_W - 26, pt.x + 8)}
                    y={pt.y + 3}
                    fill={isAct || isHov ? '#ffffff' : '#94a3b8'}
                    fontSize={isAct || isHov ? '9' : '7.5'}
                    fontWeight={isAct || isHov ? 'bold' : 'normal'}
                    fontFamily="monospace"
                  >
                    P{pt.idx + 1}:{pt.v.toFixed(2)}
                  </text>
                </g>
              );
            })}
          </svg>
          <div className="px-2 py-1 bg-[#0b111a] border-t border-slate-800/80 flex items-center justify-between text-[9px] text-slate-400">
            <span>
              {tool === 'points'
                ? '💡 Arrastra los puntos verdes/ámbar a izquierda o derecha'
                : '💡 Arrastra de base a punta para redibujar el perfil'}
            </span>
          </div>
        </div>

        {/* Right column: Presets */}
        <div className="flex flex-col justify-between gap-1 text-[9px]">
          <div className="text-[8.5px] font-semibold uppercase tracking-wider text-slate-400 px-0.5">
            Plantillas:
          </div>
          {presets.map((tpl) => (
            <button
              key={tpl.label}
              type="button"
              onClick={() => onChange([...tpl.pts])}
              className={`px-1.5 py-1.5 rounded border text-left font-medium transition cursor-pointer ${
                isSpline
                  ? 'bg-slate-800/90 hover:bg-emerald-950 border-slate-700 text-emerald-200'
                  : 'bg-slate-800/90 hover:bg-amber-950 border-slate-700 text-amber-200'
              }`}
            >
              {tpl.label}
            </button>
          ))}
        </div>
      </div>

      {/* Synchronized fine-tuning sliders below */}
      <div className="space-y-1 pt-0.5">
        <div className="flex items-center justify-between text-[9px] text-slate-400">
          <span>
            {isSpline
              ? 'Ajuste fino por punto (Base P1 → Punta):'
              : 'Ajuste fino de radios (Base P1 → Borde):'}
          </span>
          <span className="font-mono text-[8.5px] text-slate-500">
            {activeIdx !== null ? `Editando P${activeIdx + 1}` : `${count} nodos`}
          </span>
        </div>
        <div
          className="grid gap-1"
          style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
        >
          {safeValues.map((val, idx) => (
            <div
              key={idx}
              className={`flex flex-col items-center gap-0.5 p-0.5 rounded ${
                activeIdx === idx || hoverIdx === idx ? 'bg-slate-800/80' : ''
              }`}
              onPointerEnter={() => setHoverIdx(idx)}
              onPointerLeave={() => setHoverIdx((prev) => (prev === idx ? null : prev))}
            >
              <span className="text-[7.5px] font-mono text-slate-500">P{idx + 1}</span>
              <input
                type="range"
                min={minVal}
                max={maxVal}
                step={0.02}
                value={val}
                onChange={(e) => updateSinglePoint(idx, parseFloat(e.target.value))}
                className={`w-full cursor-pointer ${
                  isSpline ? 'accent-emerald-400' : 'accent-amber-400'
                }`}
                title={`Punto P${idx + 1}: ${val.toFixed(2)}`}
              />
              <span
                className={`text-[8px] font-mono ${
                  isSpline ? 'text-emerald-300' : 'text-amber-300'
                }`}
              >
                {val.toFixed(2)}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
