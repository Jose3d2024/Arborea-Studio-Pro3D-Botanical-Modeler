import React, { useCallback, useEffect, useRef, useState } from 'react';
import { SculptBaseContourProfile } from '../types/botany';
import {
  SCULPT_CONTOUR_PRESETS,
  polygonToRadialContour,
} from '../engine/sculptTreeBuilder';

interface SculptContourPadProps {
  contour: SculptBaseContourProfile | null | undefined;
  targetLabel?: string;
  onChangeContour: (next: SculptBaseContourProfile | null) => void;
  onCreateTrunkFromContour: (contour: SculptBaseContourProfile) => void;
}

const PAD_SIZE = 204;
const PAD_HALF = PAD_SIZE / 2;
const BASE_RING_PX = PAD_SIZE * 0.27;

export const SculptContourPad: React.FC<SculptContourPadProps> = ({
  contour,
  targetLabel,
  onChangeContour,
  onCreateTrunkFromContour,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const strokePtsRef = useRef<Array<{ x: number; y: number }>>([]);
  const [isDrawing, setIsDrawing] = useState(false);

  const reliefScale = contour?.reliefScale ?? 1.05;
  const blendHeightFrac = contour?.blendHeightFrac ?? 0.82;

  const drawPad = useCallback(
    (activeStroke?: Array<{ x: number; y: number }>) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.clearRect(0, 0, PAD_SIZE, PAD_SIZE);
      ctx.fillStyle = '#091019';
      ctx.fillRect(0, 0, PAD_SIZE, PAD_SIZE);

      // Metric radial reference circles (0.5x, 1.0x base circle, 1.5x outer lobes)
      [0.5, 1.0, 1.5].forEach((mult, idx) => {
        ctx.beginPath();
        ctx.arc(PAD_HALF, PAD_HALF, BASE_RING_PX * mult, 0, Math.PI * 2);
        ctx.strokeStyle =
          idx === 1 ? 'rgba(52, 211, 153, 0.28)' : 'rgba(148, 163, 184, 0.14)';
        ctx.setLineDash(idx === 1 ? [4, 3] : [2, 4]);
        ctx.lineWidth = 1;
        ctx.stroke();
      });
      ctx.setLineDash([]);

      // Center pith crosshair
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(PAD_HALF - 7, PAD_HALF);
      ctx.lineTo(PAD_HALF + 7, PAD_HALF);
      ctx.moveTo(PAD_HALF, PAD_HALF - 7);
      ctx.lineTo(PAD_HALF, PAD_HALF + 7);
      ctx.stroke();

      // Draw active raw freehand trace OR compiled polar silhouette
      if (activeStroke && activeStroke.length >= 2) {
        ctx.beginPath();
        ctx.moveTo(activeStroke[0].x, activeStroke[0].y);
        for (let i = 1; i < activeStroke.length; i++) {
          ctx.lineTo(activeStroke[i].x, activeStroke[i].y);
        }
        ctx.closePath();
        ctx.fillStyle = 'rgba(180, 120, 62, 0.22)';
        ctx.fill();
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2.4;
        ctx.stroke();
        return;
      }

      const bins = contour?.radialProfile;
      if (bins && bins.length >= 16) {
        const n = bins.length;
        const traceClosedContour = (scaleMult: number) => {
          ctx.beginPath();
          for (let k = 0; k <= n; k++) {
            const idx = k % n;
            const theta = (idx / n) * Math.PI * 2;
            const mult = Math.max(0.2, 1.0 + (bins[idx] - 1.0) * reliefScale) * scaleMult;
            const radPx = Math.min(PAD_HALF - 6, BASE_RING_PX * mult);
            const px = PAD_HALF + Math.cos(theta) * radPx;
            const py = PAD_HALF - Math.sin(theta) * radPx;
            if (k === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
        };

        // Outer bark rim + warm wood interior cross-section preview
        traceClosedContour(1.0);
        ctx.fillStyle = 'rgba(120, 74, 38, 0.52)';
        ctx.fill();
        ctx.strokeStyle = '#d97706';
        ctx.lineWidth = 2.5;
        ctx.stroke();

        // Subtle inner cambium/sapwood ring echoes (purely visual cue on pad)
        traceClosedContour(0.84);
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.28)';
        ctx.lineWidth = 1;
        ctx.stroke();

        traceClosedContour(0.62);
        ctx.strokeStyle = 'rgba(180, 108, 48, 0.22)';
        ctx.lineWidth = 1;
        ctx.stroke();
      } else {
        // Default circular silhouette cue
        ctx.beginPath();
        ctx.arc(PAD_HALF, PAD_HALF, BASE_RING_PX, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(100, 116, 139, 0.14)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
    },
    [contour, reliefScale]
  );

  useEffect(() => {
    if (!isDrawing) drawPad();
  }, [drawPad, isDrawing]);

  const toCanvasCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / Math.max(1, rect.width)) * PAD_SIZE,
      y: ((e.clientY - rect.top) / Math.max(1, rect.height)) * PAD_SIZE,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = toCanvasCoords(e);
    strokePtsRef.current = [pt];
    setIsDrawing(true);
    drawPad(strokePtsRef.current);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const pt = toCanvasCoords(e);
    const pts = strokePtsRef.current;
    const prev = pts[pts.length - 1];
    if (!prev || Math.hypot(pt.x - prev.x, pt.y - prev.y) >= 3) {
      pts.push(pt);
      drawPad(pts);
    }
  };

  const commitStroke = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    setIsDrawing(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {}
    const pts = strokePtsRef.current;
    if (pts.length < 6) {
      drawPad();
      return;
    }
    const relPts = pts.map((p) => ({
      x: (p.x - PAD_HALF) / BASE_RING_PX,
      y: (p.y - PAD_HALF) / BASE_RING_PX,
    }));
    const radialProfile = polygonToRadialContour(relPts);
    const nextContour: SculptBaseContourProfile = {
      radialProfile,
      blendHeightFrac,
      reliefScale,
    };
    onChangeContour(nextContour);
  };

  const effectiveContour: SculptBaseContourProfile = contour?.radialProfile?.length
    ? contour
    : SCULPT_CONTOUR_PRESETS[0].profile;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2 text-[9.5px] text-slate-300">
        <span>
          Dibuja el contorno cerrado desde arriba alrededor de{' '}
          <span className="text-amber-300 font-semibold">+</span>
        </span>
        {targetLabel && (
          <span className="px-1.5 py-0.5 rounded bg-amber-950/80 border border-amber-500/40 text-amber-200 text-[8.5px] shrink-0">
            {targetLabel}
          </span>
        )}
      </div>

      <div className="flex justify-center">
        <canvas
          ref={canvasRef}
          width={PAD_SIZE}
          height={PAD_SIZE}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={commitStroke}
          onPointerCancel={commitStroke}
          className="rounded-lg border border-amber-500/40 cursor-crosshair touch-none shadow-inner bg-[#091019]"
          style={{ width: 196, height: 196 }}
          title="Dibuja el contorno multilobulado de la base del tronco"
        />
      </div>

      {/* Presets + Clear */}
      <div className="grid grid-cols-2 gap-1">
        {SCULPT_CONTOUR_PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() =>
              onChangeContour({
                ...p.profile,
                blendHeightFrac,
                reliefScale,
              })
            }
            className="py-1 px-1.5 rounded bg-[#0c141e] hover:bg-amber-950/50 border border-slate-700 hover:border-amber-400/70 text-[9px] text-slate-200 text-left truncate cursor-pointer transition-colors"
            title={p.label}
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* Depth & Vertical Blend sliders */}
      <div className="space-y-1.5 pt-0.5">
        <div className="space-y-0.5">
          <div className="flex items-center justify-between text-[10px]">
            <span className="text-slate-300">Profundidad de Lóbulos</span>
            <span className="font-mono text-amber-300">{reliefScale.toFixed(2)}×</span>
          </div>
          <input
            type="range"
            min={0.25}
            max={1.85}
            step={0.05}
            value={reliefScale}
            onChange={(e) => {
              const val = Number(e.target.value);
              onChangeContour({
                ...effectiveContour,
                reliefScale: val,
                blendHeightFrac,
              });
            }}
            className="w-full h-1.5 accent-amber-400 cursor-pointer"
          />
        </div>

        <div className="space-y-0.5">
          <div className="flex items-center justify-between text-[10px]">
            <span className="text-slate-300">Altura del Acanalado hacia Copa</span>
            <span className="font-mono text-amber-300">{Math.round(blendHeightFrac * 100)}%</span>
          </div>
          <input
            type="range"
            min={0.25}
            max={1.0}
            step={0.05}
            value={blendHeightFrac}
            onChange={(e) => {
              const val = Number(e.target.value);
              onChangeContour({
                ...effectiveContour,
                blendHeightFrac: val,
                reliefScale,
              });
            }}
            className="w-full h-1.5 accent-amber-400 cursor-pointer"
          />
        </div>
      </div>

      {/* Action buttons */}
      <div className="flex items-center gap-1.5 pt-1">
        <button
          type="button"
          onClick={() =>
            onCreateTrunkFromContour({
              ...effectiveContour,
              blendHeightFrac,
              reliefScale,
            })
          }
          className="flex-1 py-1.5 px-2 rounded bg-amber-600 hover:bg-amber-500 text-slate-950 text-[10px] font-bold cursor-pointer transition-colors"
        >
          🪵 Crear Tronco desde Silueta
        </button>
        {contour && (
          <button
            type="button"
            onClick={() => onChangeContour(null)}
            className="py-1.5 px-2 rounded bg-[#0c141e] hover:bg-rose-950/60 border border-slate-700 hover:border-rose-500/50 text-slate-300 hover:text-rose-200 text-[9.5px] cursor-pointer"
            title="Volver a tronco cilíndrico estándar"
          >
            Cilindro
          </button>
        )}
      </div>
    </div>
  );
};
