import React, { useState, useRef } from 'react';
import { Camera, Upload, Sparkles, Check, Download, FolderDown, RefreshCw, X } from 'lucide-react';
import { generatePBRPackFromImage, CustomPBRMaterialPack } from '../engine/pbrTextureExtractor';
import { savePBRPackToIDB, exportPBRPackToLocalFolder } from '../engine/pbrTextureStorage';

interface Props {
  target: 'bark' | 'foliage';
  onMaterialCreated: (pack: CustomPBRMaterialPack) => void;
  onClose: () => void;
  showTempNotice: (msg: string) => void;
}

export const PhotoToPBRPackModal: React.FC<Props> = ({
  target,
  onMaterialCreated,
  onClose,
  showTempNotice,
}) => {
  const [file, setFile] = useState<File | null>(null);
  const [previewSrc, setPreviewSrc] = useState<string | null>(null);
  const [materialName, setMaterialName] = useState(
    target === 'bark' ? 'Corteza Fotográfica' : 'Hoja Fotográfica'
  );
  const [resolution, setResolution] = useState<512 | 1024>(512);
  const [normalStrength, setNormalStrength] = useState<number>(2.8);
  const [makeSeamless, setMakeSeamless] = useState<boolean>(true);
  const [autoCrop, setAutoCrop] = useState<boolean>(true);
  const [cropMargin, setCropMargin] = useState<number>(0.10);
  const [isProcessing, setIsProcessing] = useState(false);
  const [generatedPack, setGeneratedPack] = useState<CustomPBRMaterialPack | null>(null);
  const [packPreviewUrls, setPackPreviewUrls] = useState<{
    albedo: string;
    normal: string;
    roughness: string;
    ao: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const selected = e.target.files[0];
      setFile(selected);
      const url = URL.createObjectURL(selected);
      setPreviewSrc(url);
      setGeneratedPack(null);
      setPackPreviewUrls(null);
    }
  };

  const handleProcessPBR = async () => {
    if (!file && !previewSrc) return;
    setIsProcessing(true);
    try {
      const startT = performance.now();
      const pack = await generatePBRPackFromImage(file || (await fetch(previewSrc!).then(r => r.blob()).then(b => new File([b], 'sample.jpg'))), {
        name: materialName || 'Material PBR',
        target,
        resolution,
        normalStrength,
        makeSeamless,
        autoCropContent: autoCrop,
        innerCropMargin: cropMargin,
      });
      const endT = performance.now();

      await savePBRPackToIDB(pack);

      const urls = {
        albedo: URL.createObjectURL(pack.albedoBlob),
        normal: URL.createObjectURL(pack.normalBlob),
        roughness: URL.createObjectURL(pack.roughnessBlob),
        ao: URL.createObjectURL(pack.aoBlob),
      };

      setGeneratedPack(pack);
      setPackPreviewUrls(urls);
      showTempNotice(`¡Pack PBR extraído en ${Math.round(endT - startT)}ms y guardado en IndexedDB!`);
    } catch (err) {
      console.error(err);
      showTempNotice('Error al procesar la imagen PBR');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleApply = () => {
    if (generatedPack) {
      onMaterialCreated(generatedPack);
      onClose();
    }
  };

  const handleSaveToDisk = async () => {
    if (!generatedPack) return;
    try {
      await exportPBRPackToLocalFolder(generatedPack);
      showTempNotice('¡Mapas PBR exportados al equipo!');
    } catch {
      showTempNotice('No se pudo guardar la carpeta');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4">
      <div className="bg-[#0b131f] border border-emerald-500/40 rounded-2xl w-full max-w-2xl overflow-hidden shadow-2xl flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="p-4 border-b border-slate-800 bg-[#070c14] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-emerald-500/20 text-emerald-400 rounded-lg">
              <Camera className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                Generador PBR Instantáneo desde Foto (Single Image → 4 Mapas)
              </h2>
              <p className="text-xs text-slate-400">
                Convierte 1 sola foto en Albedo seamless, Normal Sobel, Roughness calibrado y AO en formato WebP ultraligero
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 flex-1 overflow-y-auto space-y-4">
          {/* File Picker / Preview */}
          {!previewSrc ? (
            <div
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-slate-700 hover:border-emerald-500/60 rounded-xl p-8 flex flex-col items-center justify-center gap-3 bg-slate-900/40 cursor-pointer transition-all group"
            >
              <div className="p-4 bg-emerald-500/10 text-emerald-400 rounded-full group-hover:scale-110 transition-transform">
                <Upload className="w-7 h-7" />
              </div>
              <div className="text-center">
                <span className="text-sm font-semibold text-slate-200 block">
                  Haz clic o arrastra una foto de {target === 'bark' ? 'corteza' : 'hoja'}
                </span>
                <span className="text-xs text-slate-500 mt-1 block">
                  Formatos soportados: JPG, PNG, WEBP. Se convertirá automáticamente a Seamless 512×512
                </span>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex gap-4 items-center bg-slate-900/60 p-3 rounded-xl border border-slate-800">
                <img
                  src={previewSrc}
                  alt="Original"
                  className="w-24 h-24 object-cover rounded-lg border border-slate-700"
                />
                <div className="flex-1 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-300">Foto Original Cargada</span>
                    <button
                      onClick={() => {
                        setFile(null);
                        setPreviewSrc(null);
                        setGeneratedPack(null);
                        setPackPreviewUrls(null);
                      }}
                      className="text-xs text-rose-400 hover:underline flex items-center gap-1"
                    >
                      Cambiar foto
                    </button>
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-400 block mb-1">Nombre del Material PBR</label>
                    <input
                      type="text"
                      value={materialName}
                      onChange={(e) => setMaterialName(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1 text-xs text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>
              </div>

              {/* Param Settings */}
              <div className="grid grid-cols-2 gap-3 bg-slate-900/40 p-3 rounded-xl border border-slate-800 text-xs">
                <div>
                  <label className="text-slate-400 block mb-1">Resolución del Pack</label>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setResolution(512)}
                      className={`flex-1 py-1 rounded text-center font-semibold cursor-pointer ${
                        resolution === 512
                          ? 'bg-emerald-500 text-slate-950 font-bold'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      512×512 (~50 KB)
                    </button>
                    <button
                      type="button"
                      onClick={() => setResolution(1024)}
                      className={`flex-1 py-1 rounded text-center font-semibold cursor-pointer ${
                        resolution === 1024
                          ? 'bg-emerald-500 text-slate-950 font-bold'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      1024×1024 (~140 KB)
                    </button>
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-slate-400 mb-1">
                    <span>Fuerza de Relieve (Normal)</span>
                    <span className="text-emerald-400 font-mono">{normalStrength.toFixed(1)}x</span>
                  </div>
                  <input
                    type="range"
                    min="1.0"
                    max="5.0"
                    step="0.2"
                    value={normalStrength}
                    onChange={(e) => setNormalStrength(parseFloat(e.target.value))}
                    className="w-full accent-emerald-500 cursor-pointer"
                  />
                </div>
              </div>

              {/* Toggles de Recorte y Seamless */}
              <div className="flex items-center justify-between gap-3 px-1 text-xs text-slate-300">
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={autoCrop}
                    onChange={(e) => setAutoCrop(e.target.checked)}
                    className="rounded accent-emerald-500 w-3.5 h-3.5"
                  />
                  <span>✂️ Auto-encuadre a corteza (descarta fondos blancos/vacíos)</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={makeSeamless}
                    onChange={(e) => setMakeSeamless(e.target.checked)}
                    className="rounded accent-emerald-500 w-3.5 h-3.5"
                  />
                  <span>🔄 Tileable sin costuras</span>
                </label>
              </div>

              {autoCrop && (
                <div className="bg-slate-900/60 p-2.5 rounded-xl border border-slate-800 text-xs space-y-1.5">
                  <div className="flex justify-between text-slate-300">
                    <span className="font-semibold text-emerald-400">🛡️ Margen interior seguro (Zoom útil a corteza)</span>
                    <span className="text-emerald-400 font-mono font-bold">{Math.round(cropMargin * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min="0.04"
                    max="0.30"
                    step="0.02"
                    value={cropMargin}
                    onChange={(e) => setCropMargin(parseFloat(e.target.value))}
                    className="w-full accent-emerald-500 cursor-pointer"
                  />
                  <span className="text-[10px] text-slate-400 block leading-relaxed">
                    Aisla únicamente la madera útil y descarta completamente cualquier fondo blanco, sombra o silueta del contorno.
                  </span>
                </div>
              )}

              {/* Action Button: Extract */}
              {!generatedPack && (
                <button
                  type="button"
                  onClick={handleProcessPBR}
                  disabled={isProcessing}
                  className="w-full py-2.5 bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-slate-950 font-bold text-sm rounded-xl flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 cursor-pointer transition-all disabled:opacity-50"
                >
                  {isProcessing ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" /> Extrayendo mapas PBR (&lt;80ms)...
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" /> Extraer 4 Mapas PBR y Generar Seamless
                    </>
                  )}
                </button>
              )}

              {/* Generated Maps View */}
              {packPreviewUrls && (
                <div className="space-y-2 pt-2 border-t border-slate-800">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
                      <Check className="w-4 h-4" /> Mapas PBR Extraídos con Éxito (WebP Optimizado)
                    </span>
                    <button
                      onClick={handleSaveToDisk}
                      className="text-xs bg-slate-800 hover:bg-slate-700 text-slate-200 px-2.5 py-1 rounded-lg border border-slate-700 flex items-center gap-1.5 cursor-pointer"
                    >
                      <FolderDown className="w-3.5 h-3.5 text-sky-400" /> Guardar en Carpeta PC
                    </button>
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    <div className="bg-slate-950 rounded-lg p-1.5 border border-slate-800 text-center">
                      <span className="text-[10px] text-emerald-400 font-mono block mb-1">1. Albedo</span>
                      <img src={packPreviewUrls.albedo} alt="Albedo" className="w-full h-20 object-cover rounded" />
                    </div>
                    <div className="bg-slate-950 rounded-lg p-1.5 border border-slate-800 text-center">
                      <span className="text-[10px] text-sky-400 font-mono block mb-1">2. Normal</span>
                      <img src={packPreviewUrls.normal} alt="Normal" className="w-full h-20 object-cover rounded" />
                    </div>
                    <div className="bg-slate-950 rounded-lg p-1.5 border border-slate-800 text-center">
                      <span className="text-[10px] text-amber-400 font-mono block mb-1">3. Roughness</span>
                      <img src={packPreviewUrls.roughness} alt="Roughness" className="w-full h-20 object-cover rounded" />
                    </div>
                    <div className="bg-slate-950 rounded-lg p-1.5 border border-slate-800 text-center">
                      <span className="text-[10px] text-purple-400 font-mono block mb-1">4. AO</span>
                      <img src={packPreviewUrls.ao} alt="AO" className="w-full h-20 object-cover rounded" />
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-800 bg-[#070c14] flex justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white bg-slate-800/80 hover:bg-slate-800 cursor-pointer"
          >
            Cerrar
          </button>
          {generatedPack && (
            <button
              type="button"
              onClick={handleApply}
              className="px-4 py-2 rounded-xl text-xs font-bold text-slate-950 bg-emerald-400 hover:bg-emerald-300 shadow-lg shadow-emerald-500/20 flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="w-4 h-4" /> Aplicar al Árbol en 3D
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
