import React, { useRef, useState } from 'react';
import { CurveControlPoint } from '../types/botany';
import { evaluateParametricCurve } from '../utils/speedTreeCurves';

interface CurveEditorProps {
  points: CurveControlPoint[];
  onChange: (nextPoints: CurveControlPoint[]) => void;
  accentColor?: string;
  xLabelLeft?: string;
  xLabelRight?: string;
  yLabelTop?: string;
  yLabelBottom?: string;
  height?: number;
}

const PAD_X = 12;
const PAD_Y = 10;
const VB_W = 240;

export const CurveEditor: React.FC<CurveEditorProps> = ({
  points,
  onChange,
  accentColor = '#10b981',
  xLabelLeft = '0.0',
  xLabelRight = '1.0',
  yLabelTop = '1.0',
  yLabelBottom = '0.0',
  height = 112,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const sortedPts = [...points].sort((a, b) => a.x - b.x);
  const plotW = VB_W - PAD_X * 2;
  const plotH = height - PAD_Y * 2;

  const toSvgX = (x: number) => PAD_X + x * plotW;
  const toSvgY = (y: number) => PAD_Y + (1 - y) * plotH;

  const clientToNormalized = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0.5, y: 0.5 };
    const rect = svg.getBoundingClientRect();
    const relX = ((clientX - rect.left) / Math.max(1, rect.width)) * VB_W;
    const relY = ((clientY - rect.top) / Math.max(1, rect.height)) * height;
    const nx = Math.max(0, Math.min(1, (relX - PAD_X) / plotW));
    const ny = Math.max(0, Math.min(1, 1 - (relY - PAD_Y) / plotH));
    return { x: nx, y: ny };
  };

  // Sample 48 points along the monotone cubic Hermite spline for crisp SVG rendering
  const samples = 48;
  let pathD = '';
  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const y = evaluateParametricCurve(sortedPts, t);
    const sx = toSvgX(t).toFixed(2);
    const sy = toSvgY(y).toFixed(2);
    pathD += i === 0 ? `M ${sx} ${sy}` : ` L ${sx} ${sy}`;
  }
  const fillD = `${pathD} L ${toSvgX(1).toFixed(2)} ${toSvgY(0).toFixed(2)} L ${toSvgX(0).toFixed(2)} ${toSvgY(0).toFixed(2)} Z`;

  const handlePointerDownPoint = (idx: number, e: React.PointerEvent<SVGCircleElement>) => {
    e.stopPropagation();
    (e.currentTarget as SVGCircleElement).setPointerCapture(e.pointerId);
    setDraggingIdx(idx);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (draggingIdx === null) return;
    const { x, y } = clientToNormalized(e.clientX, e.clientY);
    const next = sortedPts.map((pt) => ({ ...pt }));
    const isFirst = draggingIdx === 0;
    const isLast = draggingIdx === next.length - 1;

    if (isFirst) {
      next[0].x = 0;
      next[0].y = Number(y.toFixed(3));
    } else if (isLast) {
      next[next.length - 1].x = 1;
      next[next.length - 1].y = Number(y.toFixed(3));
    } else {
      const minX = next[draggingIdx - 1].x + 0.04;
      const maxX = next[draggingIdx + 1].x - 0.04;
      next[draggingIdx].x = Number(Math.max(minX, Math.min(maxX, x)).toFixed(3));
      next[draggingIdx].y = Number(y.toFixed(3));
    }
    onChange(next);
  };

  const handlePointerUp = () => {
    if (draggingIdx !== null) setDraggingIdx(null);
  };

  const handleBackgroundClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (draggingIdx !== null) return;
    if (sortedPts.length >= 6) return;
    const { x, y } = clientToNormalized(e.clientX, e.clientY);
    if (x < 0.05 || x > 0.95) return;
    // Avoid adding on top of an existing control point
    if (sortedPts.some((p) => Math.abs(p.x - x) < 0.06)) return;
    const next = [...sortedPts, { x: Number(x.toFixed(3)), y: Number(y.toFixed(3)) }].sort(
      (a, b) => a.x - b.x
    );
    onChange(next);
  };

  const handleDoubleClickPoint = (idx: number, e: React.MouseEvent<SVGCircleElement>) => {
    e.stopPropagation();
    if (idx === 0 || idx === sortedPts.length - 1 || sortedPts.length <= 2) return;
    const next = sortedPts.filter((_, i) => i !== idx);
    setHoverIdx(null);
    setDraggingIdx(null);
    onChange(next);
  };

  const activeIdx = draggingIdx ?? hoverIdx;
  const activePt = activeIdx !== null ? sortedPts[activeIdx] : null;
  const gradId = `st-curve-grad-${accentColor.replace('#', '')}`;

  return (
    <div className="space-y-1 select-none">
      <div className="relative rounded-lg border border-slate-700/80 bg-slate-950/90 overflow-hidden shadow-inner">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${VB_W} ${height}`}
          className="w-full block cursor-crosshair touch-none"
          style={{ height }}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onClick={handleBackgroundClick}
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={accentColor} stopOpacity="0.34" />
              <stop offset="100%" stopColor={accentColor} stopOpacity="0.03" />
            </linearGradient>
          </defs>

          {/* Grid lines */}
          {[0, 0.25, 0.5, 0.75, 1].map((g) => (
            <React.Fragment key={g}>
              <line
                x1={toSvgX(g)}
                y1={toSvgY(0)}
                x2={toSvgX(g)}
                y2={toSvgY(1)}
                stroke="#1e293b"
                strokeWidth={g === 0.5 ? 1 : 0.7}
                strokeDasharray={g === 0 || g === 1 ? undefined : '2 3'}
              />
              <line
                x1={toSvgX(0)}
                y1={toSvgY(g)}
                x2={toSvgX(1)}
                y2={toSvgY(g)}
                stroke="#1e293b"
                strokeWidth={g === 0.5 ? 1 : 0.7}
                strokeDasharray={g === 0 || g === 1 ? undefined : '2 3'}
              />
            </React.Fragment>
          ))}

          {/* Area fill under curve */}
          <path d={fillD} fill={`url(#${gradId})`} />

          {/* Smooth Hermite curve */}
          <path
            d={pathD}
            fill="none"
            stroke={accentColor}
            strokeWidth="2.2"
            strokeLinecap="round"
          />

          {/* Control points */}
          {sortedPts.map((pt, idx) => {
            const cx = toSvgX(pt.x);
            const cy = toSvgY(pt.y);
            const isActive = activeIdx === idx;
            return (
              <g key={idx}>
                {isActive && (
                  <circle
                    cx={cx}
                    cy={cy}
                    r={8}
                    fill={accentColor}
                    fillOpacity="0.22"
                    pointerEvents="none"
                  />
                )}
                <circle
                  cx={cx}
                  cy={cy}
                  r={isActive ? 5.2 : 4.2}
                  fill={isActive ? '#ffffff' : '#0f172a'}
                  stroke={accentColor}
                  strokeWidth="2"
                  className="cursor-grab active:cursor-grabbing"
                  onPointerDown={(e) => handlePointerDownPoint(idx, e)}
                  onPointerEnter={() => setHoverIdx(idx)}
                  onPointerLeave={() => setHoverIdx(null)}
                  onDoubleClick={(e) => handleDoubleClickPoint(idx, e)}
                  onClick={(e) => e.stopPropagation()}
                />
              </g>
            );
          })}
        </svg>

        {/* Live numeric badge */}
        <div className="pointer-events-none absolute top-1 right-1.5 px-1.5 py-0.5 rounded bg-slate-900/85 border border-slate-800 text-[9px] font-mono text-slate-300">
          {activePt
            ? `t:${activePt.x.toFixed(2)} · v:${activePt.y.toFixed(2)}`
            : `${sortedPts.length} pts · Clic añade · 2xClic borra`}
        </div>
      </div>

      <div className="flex items-center justify-between text-[9px] text-slate-500 px-0.5 font-mono">
        <span>{xLabelLeft}</span>
        <span className="text-slate-600">{yLabelBottom} → {yLabelTop}</span>
        <span>{xLabelRight}</span>
      </div>
    </div>
  );
};
