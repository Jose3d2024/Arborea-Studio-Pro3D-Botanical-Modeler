import React, { useState, useEffect, useRef } from 'react';
import { 
  X, Upload, RotateCw, Check, Sun, Eye, Layers, SlidersHorizontal, 
  Sparkles, Palette, Download, Wand2, RefreshCw
} from 'lucide-react';
import { adjustTextureColors, AlbedoColorAdjustments } from '../utils/textureColorUtils';

export type PBRMapType = 'albedo' | 'normal' | 'roughness' | 'displacement';

interface PBRMapEditorModalProps {
  mapType: PBRMapType;
  title: string;
  sourceCanvas: HTMLCanvasElement | null;
  onClose: () => void;
  onApply: (canvas: HTMLCanvasElement, dataUrl: string) => void;
}

export const PBRMapEditorModal: React.FC<PBRMapEditorModalProps> = ({
  mapType,
  title,
  sourceCanvas,
  onClose,
  onApply,
}) => {
  const [tintColor, setTintColor] = useState<string>('#38bdf8');
  const [tintAmount, setTintAmount] = useState<number>(0);
  const [hueShift, setHueShift] = useState<number>(0);
  const [saturation, setSaturation] = useState<number>(1);
  const [brightness, setBrightness] = useState<number>(1);
  const [contrast, setContrast] = useState<number>(1);
  const [invert, setInvert] = useState<boolean>(false);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Render adjusted canvas in real time
  useEffect(() => {
    if (!sourceCanvas || !previewCanvasRef.current) return;
    const dest = previewCanvasRef.current;
    dest.width = sourceCanvas.width;
    dest.height = sourceCanvas.height;
    const dCtx = dest.getContext('2d');
    if (!dCtx) return;

    dCtx.drawImage(sourceCanvas, 0, 0);

    const adjustments: AlbedoColorAdjustments = {
      tintColor: tintAmount > 0 ? tintColor : undefined,
      tintAmount,
      hueShift,
      saturation,
      brightness,
      contrast,
      invert,
    };

    // Apply adjustments directly on pixel data
    const imgData = dCtx.getImageData(0, 0, dest.width, dest.height);
    const data = imgData.data;

    // Fast inline adjustment
    for (let i = 0; i < data.length; i += 4) {
      let r = data[i];
      let g = data[i + 1];
      let b = data[i + 2];

      if (invert) {
        r = 255 - r;
        g = 255 - g;
        b = 255 - b;
      }

      // Brightness & contrast
      if (brightness !== 1) {
        r = Math.min(255, Math.max(0, r * brightness));
        g = Math.min(255, Math.max(0, g * brightness));
        b = Math.min(255, Math.max(0, b * brightness));
      }

      if (contrast !== 1) {
        r = Math.min(255, Math.max(0, (r - 128) * contrast + 128));
        g = Math.min(255, Math.max(0, (g - 128) * contrast + 128));
        b = Math.min(255, Math.max(0, (b - 128) * contrast + 128));
      }

      // Tint color
      if (tintAmount > 0 && mapType === 'albedo') {
        const tr = parseInt(tintColor.slice(1, 3), 16) || 255;
        const tg = parseInt(tintColor.slice(3, 5), 16) || 255;
        const tb = parseInt(tintColor.slice(5, 7), 16) || 255;
        r = Math.round(r * (1 - tintAmount) + tr * tintAmount);
        g = Math.round(g * (1 - tintAmount) + tg * tintAmount);
        b = Math.round(b * (1 - tintAmount) + tb * tintAmount);
      }

      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
    }

    dCtx.putImageData(imgData, 0, 0);
  }, [sourceCanvas, tintColor, tintAmount, hueShift, saturation, brightness, contrast, invert, mapType]);

  const handleApply = () => {
    if (!previewCanvasRef.current) return;
    const finalCanvas = document.createElement('canvas');
    finalCanvas.width = previewCanvasRef.current.width;
    finalCanvas.height = previewCanvasRef.current.height;
    finalCanvas.getContext('2d')?.drawImage(previewCanvasRef.current, 0, 0);
    onApply(finalCanvas, finalCanvas.toDataURL('image/png'));
    onClose();
  };

  const handleUploadImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        if (!sourceCanvas) return;
        const sCtx = sourceCanvas.getContext('2d');
        if (!sCtx) return;
        sourceCanvas.width = img.width;
        sourceCanvas.height = img.height;
        sCtx.drawImage(img, 0, 0);
        // Force refresh
        setBrightness((v) => v + 0.0001);
      };
      img.src = ev.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fadeIn">
      <div className="relative w-full max-w-2xl bg-[#0c141f] border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800 bg-[#101b2a]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
              <Layers className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                Editor de Mapa PBR: <span className="text-emerald-400 uppercase font-mono text-xs">{title}</span>
              </h3>
              <p className="text-[11px] text-slate-400">
                Ajuste directo de niveles, tinte, contraste e importación de texturas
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

        {/* Content */}
        <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-5 max-h-[75vh] overflow-y-auto custom-scrollbar">
          {/* Canvas Preview */}
          <div className="flex flex-col items-center justify-center bg-[#070c13] border border-slate-800 rounded-xl p-3 min-h-[260px] relative overflow-hidden">
            <canvas
              ref={previewCanvasRef}
              className="max-h-[250px] max-w-full rounded shadow-lg object-contain border border-slate-700/60"
            />
            <div className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-black/70 backdrop-blur-sm text-[10px] font-mono text-slate-300 border border-slate-800">
              {sourceCanvas ? `${sourceCanvas.width} × ${sourceCanvas.height} px` : 'Sin textura'}
            </div>
          </div>

          {/* Tools & Sliders */}
          <div className="space-y-3">
            {/* Upload image button */}
            <label className="flex items-center justify-center gap-2 w-full py-2 rounded-lg bg-slate-800/80 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 cursor-pointer transition-colors">
              <Upload className="w-3.5 h-3.5 text-emerald-400" />
              <span>Reemplazar por imagen externa...</span>
              <input type="file" accept="image/*" onChange={handleUploadImage} className="hidden" />
            </label>

            {mapType === 'albedo' && (
              <div className="p-2.5 rounded-lg bg-[#111a27] border border-slate-800 space-y-2">
                <span className="text-[11px] font-semibold text-slate-300 block">Tinte de Color (Albedo Tint)</span>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={tintColor}
                    onChange={(e) => setTintColor(e.target.value)}
                    className="w-7 h-7 rounded border-0 bg-transparent cursor-pointer"
                  />
                  <div className="flex-1 space-y-1">
                    <div className="flex justify-between text-[10px] text-slate-400">
                      <span>Intensidad tinte</span>
                      <span>{Math.round(tintAmount * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      value={tintAmount}
                      onChange={(e) => setTintAmount(Number(e.target.value))}
                      className="w-full accent-emerald-500 cursor-pointer"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Brightness */}
            <div className="p-2.5 rounded-lg bg-[#111a27] border border-slate-800 space-y-1.5">
              <div className="flex justify-between text-xs text-slate-300 font-medium">
                <span>Brillo / Exposición</span>
                <span className="font-mono text-emerald-400">{(brightness * 100).toFixed(0)}%</span>
              </div>
              <input
                type="range"
                min={0.2}
                max={2.5}
                step={0.05}
                value={brightness}
                onChange={(e) => setBrightness(Number(e.target.value))}
                className="w-full accent-emerald-500 cursor-pointer"
              />
            </div>

            {/* Contrast */}
            <div className="p-2.5 rounded-lg bg-[#111a27] border border-slate-800 space-y-1.5">
              <div className="flex justify-between text-xs text-slate-300 font-medium">
                <span>Contraste</span>
                <span className="font-mono text-emerald-400">{(contrast * 100).toFixed(0)}%</span>
              </div>
              <input
                type="range"
                min={0.2}
                max={2.5}
                step={0.05}
                value={contrast}
                onChange={(e) => setContrast(Number(e.target.value))}
                className="w-full accent-emerald-500 cursor-pointer"
              />
            </div>

            {/* Invert */}
            <label className="flex items-center justify-between p-2.5 rounded-lg bg-[#111a27] border border-slate-800 text-xs text-slate-300 cursor-pointer hover:border-slate-700">
              <span>Invertir Valores (Invert Map)</span>
              <input
                type="checkbox"
                checked={invert}
                onChange={(e) => setInvert(e.target.checked)}
                className="accent-emerald-500 w-4 h-4 cursor-pointer"
              />
            </label>

            {/* Reset button */}
            <button
              type="button"
              onClick={() => {
                setTintAmount(0);
                setBrightness(1);
                setContrast(1);
                setInvert(false);
              }}
              className="w-full py-1.5 text-center text-[11px] text-slate-400 hover:text-slate-200 underline cursor-pointer"
            >
              Restablecer ajustes de este mapa
            </button>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 px-5 py-3 border-t border-slate-800 bg-[#101b2a]">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-lg border border-slate-700 text-slate-300 hover:bg-slate-800 text-xs font-semibold cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleApply}
            className="px-4 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-lg shadow-emerald-500/20"
          >
            <Check className="w-3.5 h-3.5" />
            Aplicar Cambios al Mapa
          </button>
        </div>
      </div>
    </div>
  );
};
