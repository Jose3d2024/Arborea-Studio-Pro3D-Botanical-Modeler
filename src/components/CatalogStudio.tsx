import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownToLine,
  CheckCircle2,
  FolderOpen,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  Save,
  Search,
  XCircle,
} from 'lucide-react';
import {
  CatalogRenderCategory,
  catalogFilename,
  renderCatalogSheet,
} from '../utils/catalogRenderer';

interface ManifestPart {
  id: string;
  category: CatalogRenderCategory;
  categoryLabel: string;
  label: string;
  description: string;
  idField: string;
  customElementParams: string[];
  defaults: Record<string, unknown>;
  constructor: { file: string; line: number; symbol: string } | null;
  render: { sheet: string; angles: string[]; size: number[] };
  usedBySpecies: { count: number; examples: string[] };
}

interface PartsManifest {
  schemaVersion: number;
  generatedAt: string;
  parts: ManifestPart[];
  categories: Record<
    CatalogRenderCategory,
    {
      label: string;
      typeName: string;
      idField: string;
      count: number;
      params: string[];
      renderSheetPattern: string;
    }
  >;
}

type EntryStatus = 'idle' | 'rendering' | 'saving' | 'saved' | 'error';

interface StatusInfo {
  status: EntryStatus;
  message?: string;
}

const CATEGORY_ORDER: CatalogRenderCategory[] = [
  'stem',
  'canopy',
  'surface',
  'hanging',
  'tip',
  'basal',
  'bark',
  'tonal',
];

const CATEGORY_ICON: Record<CatalogRenderCategory, string> = {
  stem: '🌳',
  canopy: '🌸',
  surface: '🪵',
  hanging: '🌿',
  tip: '💎',
  basal: '🌱',
  bark: '🪵',
  tonal: '🎨',
};

export function CatalogStudio() {
  const [manifest, setManifest] = useState<PartsManifest | null>(null);
  const [loadError, setLoadError] = useState('');
  const [category, setCategory] = useState<CatalogRenderCategory>('stem');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [preview, setPreview] = useState<string | null>(null);
  const [statuses, setStatuses] = useState<Record<string, StatusInfo>>({});
  const [batchRunning, setBatchRunning] = useState(false);
  const [batchLabel, setBatchLabel] = useState('');
  const [batchDone, setBatchDone] = useState(0);
  const [batchTotal, setBatchTotal] = useState(0);
  const [log, setLog] = useState<string[]>([]);
  const cancelRef = useRef(false);

  const appendLog = useCallback((line: string) => {
    setLog((prev) => [line, ...prev].slice(0, 60));
  }, []);

  const loadManifest = useCallback(async () => {
    setLoadError('');
    try {
      const res = await fetch('/api/catalog/manifest', { cache: 'no-store' });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string; hint?: string };
        throw new Error(
          body.error || `No se pudo cargar el manifiesto (HTTP ${res.status}). ${body.hint || ''}`
        );
      }
      const data = (await res.json()) as PartsManifest;
      setManifest(data);
      setStatuses({});
      const first = data.parts.find((p) => p.category === 'stem') || data.parts[0];
      if (first) {
        setSelectedId(first.id);
        setCategory(first.category);
      }
      appendLog(`Manifiesto cargado: ${data.parts.length} piezas (${new Date(data.generatedAt).toLocaleString()}).`);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : String(err));
    }
  }, [appendLog]);

  useEffect(() => {
    void loadManifest();
  }, [loadManifest]);

  const parts = manifest?.parts || [];

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return parts.filter((part) => {
      if (part.category !== category) return false;
      if (!q) return true;
      return (
        part.id.toLowerCase().includes(q) ||
        part.label.toLowerCase().includes(q) ||
        part.description.toLowerCase().includes(q)
      );
    });
  }, [parts, category, query]);

  const selectedPart = useMemo(
    () => parts.find((p) => p.id === selectedId) || null,
    [parts, selectedId]
  );

  const counts = useMemo(() => {
    const out: Record<string, { total: number; saved: number; error: number }> = {};
    for (const c of CATEGORY_ORDER) out[c] = { total: 0, saved: 0, error: 0 };
    for (const part of parts) {
      const bucket = out[part.category];
      if (!bucket) continue;
      bucket.total += 1;
      const st = statuses[`${part.category}:${part.id}`]?.status;
      if (st === 'saved') bucket.saved += 1;
      if (st === 'error') bucket.error += 1;
    }
    return out;
  }, [parts, statuses]);

  const renderOne = useCallback(
    async (part: ManifestPart, save: boolean): Promise<boolean> => {
      const key = `${part.category}:${part.id}`;
      setStatuses((prev) => ({ ...prev, [key]: { status: 'rendering' } }));
      try {
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
        const sheet = renderCatalogSheet(part.category, part.id, part.label);
        setPreview(sheet.dataUrl);
        setSelectedId(part.id);
        setCategory(part.category);

        if (save) {
          setStatuses((prev) => ({ ...prev, [key]: { status: 'saving' } }));
          const res = await fetch('/api/catalog/save-render', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              filename: catalogFilename(part.category, part.id),
              dataUrl: sheet.dataUrl,
            }),
          });
          if (!res.ok) {
            const body = (await res.json().catch(() => ({}))) as { error?: string };
            throw new Error(body.error || `Error al guardar (HTTP ${res.status})`);
          }
          setStatuses((prev) => ({ ...prev, [key]: { status: 'saved' } }));
          appendLog(`Guardado: renders/${catalogFilename(part.category, part.id)}`);
        } else {
          setStatuses((prev) => ({ ...prev, [key]: { status: 'idle' } }));
          appendLog(`Renderizado (sin guardar): ${part.category}/${part.id}`);
        }
        return true;
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        setStatuses((prev) => ({ ...prev, [key]: { status: 'error', message } }));
        appendLog(`ERROR ${part.category}/${part.id}: ${message}`);
        return false;
      }
    },
    [appendLog]
  );

  const runBatch = useCallback(
    async (list: ManifestPart[], label: string) => {
      if (batchRunning || list.length === 0) return;
      cancelRef.current = false;
      setBatchRunning(true);
      setBatchLabel(label);
      setBatchDone(0);
      setBatchTotal(list.length);
      appendLog(`Iniciando lote "${label}": ${list.length} piezas.`);

      let done = 0;
      for (const part of list) {
        if (cancelRef.current) {
          appendLog('Lote cancelado por el usuario.');
          break;
        }
        await renderOne(part, true);
        done += 1;
        setBatchDone(done);
        await new Promise<void>((resolve) => setTimeout(resolve, 40));
      }

      setBatchRunning(false);
      appendLog(`Lote "${label}" terminado: ${done}/${list.length}.`);
    },
    [appendLog, batchRunning, renderOne]
  );

  const downloadPreview = useCallback(() => {
    if (!preview || !selectedPart) return;
    const a = document.createElement('a');
    a.href = preview;
    a.download = catalogFilename(selectedPart.category, selectedPart.id);
    a.click();
  }, [preview, selectedPart]);

  if (loadError) {
    return (
      <div className="w-screen h-screen bg-[#0a0f16] text-slate-100 flex items-center justify-center p-8">
        <div className="max-w-xl w-full rounded-2xl border border-rose-500/40 bg-rose-950/30 p-6">
          <div className="flex items-center gap-2 text-rose-300 font-semibold">
            <XCircle className="w-5 h-5" />
            Catalog Studio no pudo cargar el manifiesto
          </div>
          <p className="mt-3 text-sm text-rose-100/90">{loadError}</p>
          <div className="mt-4 rounded-lg bg-black/30 border border-rose-500/20 p-3 text-xs font-mono text-rose-100/80">
            npm.cmd run catalog:export
          </div>
          <button
            onClick={() => void loadManifest()}
            className="mt-4 px-4 py-2 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-sm text-rose-100 flex items-center gap-2"
          >
            <RefreshCw className="w-4 h-4" /> Reintentar
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="w-screen h-screen overflow-hidden bg-[#0a0f16] text-slate-100 flex flex-col">
      <header className="shrink-0 border-b border-slate-800 bg-[#0d141d] px-4 py-3 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center">
            <FolderOpen className="w-5 h-5 text-emerald-300" />
          </div>
          <div>
            <h1 className="text-sm font-bold tracking-tight text-emerald-300">
              Catalog Studio · Parts Library
            </h1>
            <p className="text-[11px] text-slate-400">
              {manifest
                ? `${manifest.parts.length} piezas reales · 4 ángulos por hoja · 1024×1024 · docs/parts-library/renders`
                : 'Cargando manifiesto…'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => void loadManifest()}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs text-slate-200 flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Recargar manifiesto
          </button>
          <a
            href="/"
            className="px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-xs text-emerald-200"
          >
            Volver al estudio
          </a>
        </div>
      </header>

      <div className="flex-1 min-h-0 flex">
        <aside className="w-[380px] shrink-0 border-r border-slate-800 bg-[#0b111a] flex flex-col min-h-0">
          <div className="p-3 border-b border-slate-800 space-y-2">
            <div className="flex items-center gap-2 bg-[#0a1019] border border-slate-700 rounded-lg px-2.5 py-1.5">
              <Search className="w-3.5 h-3.5 text-slate-500" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar id, nombre o descripción…"
                className="bg-transparent outline-none text-xs text-slate-100 placeholder:text-slate-500 w-full"
              />
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {CATEGORY_ORDER.map((c) => {
                const count = counts[c] || { total: 0, saved: 0, error: 0 };
                const active = c === category;
                return (
                  <button
                    key={c}
                    onClick={() => {
                      setCategory(c);
                      const first = parts.find((p) => p.category === c);
                      if (first) setSelectedId(first.id);
                    }}
                    className={`rounded-lg border px-1.5 py-1.5 text-[10px] leading-tight transition-colors ${
                      active
                        ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-100'
                        : 'bg-[#101825] border-slate-700/80 text-slate-300 hover:border-emerald-400/40'
                    }`}
                    title={`${count.total} piezas · ${count.saved} guardadas`}
                  >
                    <div className="text-sm">{CATEGORY_ICON[c]}</div>
                    <div className="font-semibold">{c}</div>
                    <div className="text-[9px] text-slate-400">
                      {count.saved}/{count.total}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="px-3 py-2 border-b border-slate-800 flex items-center justify-between gap-2">
            <div className="text-[11px] text-slate-400">
              {filtered.length} en <span className="text-slate-200 font-semibold">{category}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => void runBatch(filtered, `${category} (${filtered.length})`)}
                disabled={batchRunning || filtered.length === 0}
                className="px-2 py-1 rounded-md bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 text-[10px] text-sky-200 disabled:opacity-40 flex items-center gap-1"
              >
                {batchRunning ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}
                Guardar categoría
              </button>
              <button
                onClick={() => void runBatch(parts, 'Todas las piezas')}
                disabled={batchRunning || parts.length === 0}
                className="px-2 py-1 rounded-md bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-[10px] text-emerald-200 disabled:opacity-40"
              >
                Todo
              </button>
            </div>
          </div>

          {batchRunning && (
            <div className="px-3 py-2 border-b border-slate-800 bg-sky-500/5">
              <div className="flex items-center justify-between text-[10px] text-sky-200 mb-1">
                <span className="truncate">{batchLabel}</span>
                <span>
                  {batchDone}/{batchTotal}
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-sky-400 transition-all"
                  style={{ width: `${batchTotal ? (batchDone / batchTotal) * 100 : 0}%` }}
                />
              </div>
              <button
                onClick={() => {
                  cancelRef.current = true;
                }}
                className="mt-1.5 text-[10px] text-rose-300 hover:text-rose-200"
              >
                Cancelar lote
              </button>
            </div>
          )}

          <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1">
            {filtered.map((part) => {
              const key = `${part.category}:${part.id}`;
              const st = statuses[key]?.status || 'idle';
              const active = selectedId === part.id;
              return (
                <button
                  key={key}
                  onClick={() => {
                    setSelectedId(part.id);
                    setPreview(null);
                  }}
                  className={`w-full text-left rounded-lg border px-2.5 py-2 transition-colors ${
                    active
                      ? 'bg-emerald-500/12 border-emerald-400/50'
                      : 'bg-[#0f1723] border-slate-800 hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-slate-100 truncate">
                      {part.label || part.id}
                    </span>
                    {st === 'saved' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    ) : st === 'error' ? (
                      <XCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                    ) : st === 'rendering' || st === 'saving' ? (
                      <Loader2 className="w-3.5 h-3.5 text-sky-400 animate-spin shrink-0" />
                    ) : null}
                  </div>
                  <div className="text-[10px] font-mono text-emerald-300/80 truncate">
                    {part.id}
                  </div>
                </button>
              );
            })}
            {filtered.length === 0 && (
              <div className="text-center text-xs text-slate-500 py-8">Sin resultados.</div>
            )}
          </div>
        </aside>

        <main className="flex-1 min-w-0 flex flex-col min-h-0">
          <div className="shrink-0 border-b border-slate-800 bg-[#0d141d] px-4 py-3">
            {selectedPart ? (
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1 basis-[420px]">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[10px] uppercase tracking-wider text-emerald-300 bg-emerald-500/10 border border-emerald-400/30 rounded px-1.5 py-0.5">
                      {selectedPart.category}
                    </span>
                    <h2 className="text-sm font-bold text-slate-100">
                      {selectedPart.label}
                    </h2>
                    <code className="text-[11px] text-emerald-300/90">{selectedPart.id}</code>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1 max-w-3xl">
                    {selectedPart.description}
                  </p>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 mt-1.5 text-[10px] text-slate-500">
                    <span>
                      <span className="text-slate-400">Campo:</span>{' '}
                      <code className="text-slate-300">{selectedPart.idField}</code>
                    </span>
                    <span className="min-w-0">
                      <span className="text-slate-400">Constructor:</span>{' '}
                      <code className="text-slate-300 break-all">
                        {selectedPart.constructor
                          ? `${selectedPart.constructor.symbol} @ ${selectedPart.constructor.file}:${selectedPart.constructor.line}`
                          : 'n/d'}
                      </code>
                    </span>
                    <span>
                      <span className="text-slate-400">Especies:</span>{' '}
                      {selectedPart.usedBySpecies.count}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  <button
                    onClick={() => void renderOne(selectedPart, false)}
                    disabled={batchRunning}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs text-slate-100 flex items-center gap-1.5 disabled:opacity-40"
                  >
                    <ImageIcon className="w-3.5 h-3.5" /> Renderizar
                  </button>
                  <button
                    onClick={() => void renderOne(selectedPart, true)}
                    disabled={batchRunning}
                    className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs flex items-center gap-1.5 disabled:opacity-40"
                  >
                    <Save className="w-3.5 h-3.5" /> Renderizar y guardar
                  </button>
                  <button
                    onClick={downloadPreview}
                    disabled={!preview}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs text-slate-100 flex items-center gap-1.5 disabled:opacity-40"
                    title="Descargar la hoja actual si el endpoint no está disponible"
                  >
                    <ArrowDownToLine className="w-3.5 h-3.5" /> PNG
                  </button>
                </div>
              </div>
            ) : (
              <div className="text-xs text-slate-500">Selecciona una pieza del catálogo.</div>
            )}
          </div>

          <div className="flex-1 min-h-0 overflow-auto p-4 flex items-center justify-center">
            {preview ? (
              <img
                src={preview}
                alt={selectedPart ? `${selectedPart.category}/${selectedPart.id}` : 'catalog sheet'}
                className="max-w-full max-h-full rounded-xl border border-slate-700 shadow-2xl bg-[#24303d]"
                style={{ imageRendering: 'auto' }}
              />
            ) : (
              <div className="text-center text-slate-500">
                <ImageIcon className="w-10 h-10 mx-auto mb-2 opacity-40" />
                <p className="text-sm">Pulsa «Renderizar» para generar la hoja de 4 ángulos.</p>
                <p className="text-[11px] mt-1 text-slate-600">
                  Fondo neutro #888888 en el tallo de soporte · cámara frontal, 3/4, cenital y detalle.
                </p>
              </div>
            )}
          </div>

          <div className="shrink-0 border-t border-slate-800 bg-[#0b111a] px-4 py-2 max-h-32 overflow-y-auto">
            <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-1">
              Registro
            </div>
            <div className="space-y-0.5 font-mono text-[10px] text-slate-400">
              {log.length === 0 && <div className="text-slate-600">Sin actividad todavía.</div>}
              {log.map((line, i) => (
                <div key={`${i}-${line}`} className="truncate">
                  {line}
                </div>
              ))}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
