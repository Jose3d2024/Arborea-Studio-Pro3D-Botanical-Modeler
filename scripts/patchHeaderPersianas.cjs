const fs = require('fs');
const filePath = 'C:/Users/josei/antigravity/Arborea-Studio-Pro-—-3D-Botanical-Modeler/src/App.tsx';
let content = fs.readFileSync(filePath, 'utf8');

// 1. Add state in App() if not present
if (!content.includes('const [openTopMenu, setOpenTopMenu] = useState')) {
  const target = `  const [isOptimizerOpen, setIsOptimizerOpen] = useState(false);`;
  const addition = `  const [isOptimizerOpen, setIsOptimizerOpen] = useState(false);
  const [openTopMenu, setOpenTopMenu] = useState<'phases' | 'view' | 'lighting' | 'mesh' | 'file' | null>(null);
  const topMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      if (topMenuRef.current && !topMenuRef.current.contains(e.target as Node)) {
        setOpenTopMenu(null);
      }
    };
    window.addEventListener('pointerdown', handlePointerDown);
    return () => window.removeEventListener('pointerdown', handlePointerDown);
  }, []);`;

  if (!content.includes(target)) {
    console.error('Target state declaration not found!');
    process.exit(1);
  }
  content = content.replace(target, addition);
  console.log('Added openTopMenu state & click-outside listener.');
}

// 2. Locate header bounds
const headerStartIdx = content.indexOf('{/* Single-Row Clean Studio Phase Header */}');
if (headerStartIdx === -1) {
  console.error('headerStartIdx not found!');
  process.exit(1);
}

const headerEndMarker = '{/* Clean Studio Phase Workspace: Dockable/Floating Active Phase Window + Unobstructed 3D Viewport */}';
const headerEndIdx = content.indexOf(headerEndMarker);
if (headerEndIdx === -1) {
  console.error('headerEndMarker not found!');
  process.exit(1);
}

const newHeader = `{/* Top Navigation Bar with Categorized Collapsible Persianas (No Horizontal Scroll) */}
      {!isCaptureMode && (
      <header ref={topMenuRef} className="shrink-0 bg-[#0d141d] border-b border-slate-800/80 px-2.5 py-1.5 flex items-center justify-between gap-2 z-40 relative select-none">
        {/* Left: Brand + Active Phase Window Toggle */}
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="font-bold tracking-tight text-xs text-emerald-400 whitespace-nowrap">
            Arborea Pro
          </span>
          <button
            type="button"
            onClick={() => setSidebarOpen((prev) => !prev)}
            className={\`px-2 py-1 rounded text-[10.5px] font-medium flex items-center gap-1 cursor-pointer border whitespace-nowrap transition-colors \${
              sidebarOpen
                ? 'bg-slate-800/90 hover:bg-slate-700 text-emerald-300 border-slate-700/80'
                : 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 border-emerald-500/45'
            }\`}
            title="Mostrar / Ocultar ventana de fase activa (Tecla H)"
          >
            {sidebarOpen ? (
              <>
                <PanelLeftClose className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Ocultar</span>
              </>
            ) : (
              <>
                <PanelLeftOpen className="w-3.5 h-3.5" />
                <span>{PHASE_META[activePhase].shortLabel}</span>
              </>
            )}
          </button>
        </div>

        {/* Center: Categorized Menus with Dropdown Persianas (Auto-close upon option click) */}
        <div className="flex items-center gap-1.5">
          {/* Persiana 1: Fases de Trabajo */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenTopMenu(openTopMenu === 'phases' ? null : 'phases')}
              className={\`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer border transition-all \${
                openTopMenu === 'phases'
                  ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200 shadow-sm'
                  : 'bg-[#080d14] border-slate-800 hover:border-slate-700 text-slate-200 hover:text-white'
              }\`}
              title="Fases de Trabajo 3D: Especies, Modelar, Anatomía, Hojas, Shaders..."
            >
              <span className="text-[12px] leading-none">{PHASE_META[activePhase].icon}</span>
              <span>Fase: <strong className="text-emerald-300">{PHASE_META[activePhase].shortLabel}</strong></span>
              <span className="text-[9px] text-slate-400">▾</span>
            </button>

            {openTopMenu === 'phases' && (
              <div className="absolute left-0 top-full mt-1.5 w-[310px] bg-[#0c1420]/98 backdrop-blur-md border border-emerald-500/50 rounded-xl p-2 shadow-2xl z-50">
                <div className="flex items-center justify-between pb-1.5 mb-1.5 border-b border-slate-800 px-1">
                  <div className="text-[10.5px] font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                    <span>🌳</span> Fases de Modelado
                  </div>
                  <span className="text-[9.5px] text-slate-400">8 Fases Disponibles</span>
                </div>
                <div className="grid grid-cols-1 gap-1">
                  {WORKSPACE_PHASE_ORDER.map((p) => {
                    const meta = PHASE_META[p];
                    const isCurrent = activePhase === p;
                    return (
                      <button
                        key={p}
                        type="button"
                        onClick={() => {
                          selectPhase(p);
                          setOpenTopMenu(null);
                        }}
                        className={\`w-full px-2.5 py-1.5 rounded-lg text-left flex items-center justify-between cursor-pointer transition-all \${
                          isCurrent
                            ? 'bg-emerald-500/25 border border-emerald-400/80 text-emerald-100 font-bold shadow-sm'
                            : 'hover:bg-slate-800/80 text-slate-300 hover:text-white border border-transparent'
                        }\`}
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-sm leading-none">{meta.icon}</span>
                          <div>
                            <div className="text-[11.5px] font-semibold leading-tight">{meta.shortLabel}</div>
                            <div className="text-[9.5px] text-slate-400 leading-tight">{meta.subtitle}</div>
                          </div>
                        </div>
                        {isCurrent && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500 text-slate-950 font-bold uppercase tracking-wide">
                            Activa
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Persiana 2: Modo de Vista / Shading */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenTopMenu(openTopMenu === 'view' ? null : 'view')}
              className={\`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer border transition-all \${
                openTopMenu === 'view'
                  ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200 shadow-sm'
                  : 'bg-[#080d14] border-slate-800 hover:border-slate-700 text-slate-200 hover:text-white'
              }\`}
              title="Modo de vista y sombreado 3D (Estándar PBR, Wireframe, AO, Albedo, SSS)"
            >
              <span>{RENDER_VIEW_MODE_META[renderViewMode].icon}</span>
              <span>Vista: <strong className="text-emerald-300">{RENDER_VIEW_MODE_META[renderViewMode].short}</strong></span>
              <span className="text-[9px] text-slate-400">▾</span>
            </button>

            {openTopMenu === 'view' && (
              <div className="absolute left-0 top-full mt-1.5 w-[300px] bg-[#0c1420]/98 backdrop-blur-md border border-emerald-500/50 rounded-xl p-2 shadow-2xl z-50">
                <div className="flex items-center justify-between pb-1.5 mb-1.5 border-b border-slate-800 px-1">
                  <div className="text-[10.5px] font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                    <span>👁️</span> Modos de Renderizado
                  </div>
                  <span className="text-[9.5px] text-slate-400">SpeedTree Lab</span>
                </div>
                <div className="space-y-1">
                  {(Object.keys(RENDER_VIEW_MODE_META) as RenderViewMode[]).map((mode) => {
                    const meta = RENDER_VIEW_MODE_META[mode];
                    const isCurrent = renderViewMode === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => {
                          setRenderViewMode(mode);
                          viewportRef.current?.setRenderViewMode?.(mode);
                          showTempNotice(\`Modo de vista: \${meta.label}\`);
                          setOpenTopMenu(null);
                        }}
                        className={\`w-full px-2.5 py-1.5 rounded-lg text-left flex items-center justify-between cursor-pointer transition-all \${
                          isCurrent
                            ? 'bg-emerald-500/25 border border-emerald-400/80 text-emerald-100 font-bold shadow-sm'
                            : 'hover:bg-slate-800/80 text-slate-300 hover:text-white border border-transparent'
                        }\`}
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-sm leading-none">{meta.icon}</span>
                          <div>
                            <div className="text-[11.5px] font-semibold leading-tight">{meta.label}</div>
                            <div className="text-[9.5px] text-slate-400 leading-tight">{meta.hint}</div>
                          </div>
                        </div>
                        {isCurrent && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500 text-slate-950 font-bold uppercase tracking-wide">
                            Activo
                          </span>
                        )}
                      </button>
                    );
                  })}

                  <div className="pt-2 border-t border-slate-800/80 mt-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const res = viewportRef.current?.computeCanopyAO?.(0.85, 0.14);
                        if (res) showTempNotice(\`AO computado: \${res.vertices} vértices en \${Math.round(res.ms)}ms\`);
                        setOpenTopMenu(null);
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-indigo-500/25 hover:bg-indigo-500/40 text-indigo-200 border border-indigo-400/50 text-[11px] font-bold flex items-center justify-between cursor-pointer transition-colors shadow-sm"
                    >
                      <div className="flex items-center gap-1.5">
                        <span>⚡</span>
                        <span>Compute AO en Vértices</span>
                      </div>
                      <span className="text-[9px] bg-indigo-400/30 text-indigo-100 px-1.5 py-0.5 rounded font-mono">
                        GPU
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Persiana 3: Luz & Bioma */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenTopMenu(openTopMenu === 'lighting' ? null : 'lighting')}
              className={\`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer border transition-all \${
                openTopMenu === 'lighting'
                  ? 'bg-amber-500/25 border-amber-400 text-amber-200 shadow-sm'
                  : 'bg-[#080d14] border-slate-800 hover:border-slate-700 text-slate-200 hover:text-white'
              }\`}
              title="Panel de Iluminación Botánica PBR, Sol 3D, Sombras y Base de Bioma"
            >
              <span>☀️</span>
              <span>Luz &amp; Bioma</span>
              <span className="text-[9px] text-slate-400">▾</span>
            </button>

            {openTopMenu === 'lighting' && (
              <div className="absolute left-0 lg:left-auto top-full mt-1.5 w-[350px] max-h-[85vh] overflow-y-auto studio-scroll bg-[#0b131d]/98 backdrop-blur-md border border-amber-500/50 rounded-xl p-3 shadow-2xl z-50 space-y-3">
                <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                  <span className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                    <span>☀️</span> Iluminación Botánica &amp; Bioma
                  </span>
                  <button
                    type="button"
                    onClick={() => setOpenTopMenu(null)}
                    className="text-slate-400 hover:text-white p-1 rounded hover:bg-slate-800 text-xs cursor-pointer"
                  >
                    ✕
                  </button>
                </div>

                {/* Quick Toggles */}
                <div className="grid grid-cols-2 gap-2 bg-[#080d14] p-1.5 rounded-lg border border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      const next = !(quality.shadowsEnabled ?? true);
                      updateQuality('shadowsEnabled', next);
                      showTempNotice(next ? 'Sombras 3D activadas' : 'Sombras 3D desactivadas');
                    }}
                    className={\`px-2 py-1.5 rounded text-[10.5px] font-semibold flex items-center justify-between border cursor-pointer transition-colors \${
                      quality.shadowsEnabled ?? true
                        ? 'bg-amber-500/20 border-amber-400/60 text-amber-200'
                        : 'bg-[#121c2c] border-slate-700 text-slate-400 hover:text-slate-200'
                    }\`}
                  >
                    <span>🌓 Sombras 3D</span>
                    <span className="text-[10px] font-bold">{quality.shadowsEnabled ?? true ? 'ON' : 'OFF'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      updateQuality('showCompassSolar', !quality.showCompassSolar);
                    }}
                    className={\`px-2 py-1.5 rounded text-[10.5px] font-semibold flex items-center justify-between border cursor-pointer transition-colors \${
                      quality.showCompassSolar
                        ? 'bg-amber-500/20 border-amber-400/60 text-amber-200'
                        : 'bg-[#121c2c] border-slate-700 text-slate-400 hover:text-slate-200'
                    }\`}
                  >
                    <span>🧭 Gizmo Sol</span>
                    <span className="text-[10px] font-bold">{quality.showCompassSolar ? 'ON' : 'OFF'}</span>
                  </button>
                </div>

                {/* 4 Presets 1-Click */}
                <div>
                  <span className="text-[10px] font-semibold text-slate-400 block mb-1.5 uppercase tracking-wider">
                    Presets de Atmósfera (1-Clic)
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(Object.keys(STUDIO_LIGHTING_PRESETS) as (keyof typeof STUDIO_LIGHTING_PRESETS)[]).map((pKey) => {
                      const preset = STUDIO_LIGHTING_PRESETS[pKey];
                      const active = (quality.lightingConfig?.preset ?? 'studio_day') === pKey;
                      return (
                        <button
                          key={pKey}
                          type="button"
                          onClick={() => {
                            const newCfg = { ...preset.config };
                            updateQuality('lightingConfig', newCfg);
                            updateParam('sunElevation', newCfg.sunElevationDeg);
                            updateParam('sunAzimuth', newCfg.sunAzimuthDeg);
                          }}
                          className={\`p-2 rounded-lg border text-left flex flex-col gap-0.5 cursor-pointer transition-all \${
                            active
                              ? 'bg-amber-500/25 border-amber-400 text-amber-100 font-semibold shadow-sm'
                              : 'bg-[#101926] border-slate-800 text-slate-300 hover:border-slate-700 hover:text-white'
                          }\`}
                          title={preset.desc}
                        >
                          <div className="text-[11px] flex items-center gap-1">
                            <span>{preset.icon}</span>
                            <span>{preset.name}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Sliders */}
                <div className="space-y-2 pt-1 border-t border-slate-800/80">
                  <SliderControl
                    label="Intensidad Solar"
                    value={quality.lightingConfig?.sunIntensity ?? 2.4}
                    min={0.5}
                    max={4.0}
                    step={0.1}
                    unit="×"
                    onChange={(v) => {
                      const cur = quality.lightingConfig ?? STUDIO_LIGHTING_PRESETS.studio_day.config;
                      updateQuality('lightingConfig', { ...cur, sunIntensity: v });
                    }}
                  />
                  <SliderControl
                    label="Rebote / Relleno Bajo Copa"
                    value={quality.lightingConfig?.fillBounceIntensity ?? 1.15}
                    min={0.2}
                    max={2.2}
                    step={0.05}
                    unit="×"
                    onChange={(v) => {
                      const cur = quality.lightingConfig ?? STUDIO_LIGHTING_PRESETS.studio_day.config;
                      updateQuality('lightingConfig', { ...cur, fillBounceIntensity: v });
                    }}
                  />
                  <SliderControl
                    label="Exposición Cinematográfica"
                    value={quality.lightingConfig?.exposure ?? 1.15}
                    min={0.6}
                    max={1.8}
                    step={0.02}
                    unit="×"
                    onChange={(v) => {
                      const cur = quality.lightingConfig ?? STUDIO_LIGHTING_PRESETS.studio_day.config;
                      updateQuality('lightingConfig', { ...cur, exposure: v });
                    }}
                  />
                  <div className="grid grid-cols-2 gap-2 pt-0.5">
                    <SliderControl
                      label="Elevación Sol"
                      value={quality.lightingConfig?.sunElevationDeg ?? params.sunElevation ?? 48}
                      min={10}
                      max={85}
                      step={1}
                      unit="°"
                      onChange={(v) => {
                        const cur = quality.lightingConfig ?? STUDIO_LIGHTING_PRESETS.studio_day.config;
                        updateQuality('lightingConfig', { ...cur, sunElevationDeg: v });
                        updateParam('sunElevation', v);
                      }}
                    />
                    <SliderControl
                      label="Acimut Sol"
                      value={quality.lightingConfig?.sunAzimuthDeg ?? params.sunAzimuth ?? 42}
                      min={0}
                      max={360}
                      step={2}
                      unit="°"
                      onChange={(v) => {
                        const cur = quality.lightingConfig ?? STUDIO_LIGHTING_PRESETS.studio_day.config;
                        updateQuality('lightingConfig', { ...cur, sunAzimuthDeg: v });
                        updateParam('sunAzimuth', v);
                      }}
                    />
                  </div>
                </div>

                {/* Base Terreno */}
                <div className="pt-2 border-t border-slate-800/80">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
                      🏝️ Base / Fondo de Terreno 3D
                    </span>
                    <span className="text-[10px] text-slate-400">
                      {quality.showGroundDisk ? (ECOSYSTEM_BASE_META[quality.ecosystemBase || 'auto']?.short || 'Auto') : 'Oculta'}
                    </span>
                  </div>
                  <EcosystemBaseSelector
                    ecosystemBase={quality.ecosystemBase || 'auto'}
                    ecosystemBaseScale={quality.ecosystemBaseScale ?? 1.0}
                    showGroundDisk={quality.showGroundDisk}
                    includeBaseInExport={quality.includeBaseInExport ?? true}
                    onChangeBase={(eb) => {
                      updateQuality('showGroundDisk', true);
                      updateQuality('ecosystemBase', eb);
                    }}
                    onChangeScale={(sc) => updateQuality('ecosystemBaseScale', sc)}
                    onToggleVisible={(vis) => updateQuality('showGroundDisk', vis)}
                    onToggleIncludeExport={(inc) => updateQuality('includeBaseInExport', inc)}
                    compact
                  />
                </div>
              </div>
            )}
          </div>

          {/* Persiana 4: Malla & LOD */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenTopMenu(openTopMenu === 'mesh' ? null : 'mesh')}
              className={\`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer border transition-all \${
                openTopMenu === 'mesh'
                  ? 'bg-cyan-500/25 border-cyan-400 text-cyan-200 shadow-sm'
                  : 'bg-[#080d14] border-slate-800 hover:border-slate-700 text-slate-200 hover:text-white'
              }\`}
              title="Herramientas de Malla, LOD, Subdivisión y Optimización de Polígonos"
            >
              <span>⚡</span>
              <span>Malla &amp; LOD</span>
              <span className="text-[9px] text-slate-400">▾</span>
            </button>

            {openTopMenu === 'mesh' && (
              <div className="absolute left-0 sm:left-auto top-full mt-1.5 w-[310px] bg-[#0c1420]/98 backdrop-blur-md border border-cyan-500/50 rounded-xl p-2.5 shadow-2xl z-50 space-y-1.5">
                <div className="flex items-center justify-between pb-1.5 border-b border-slate-800 px-1">
                  <div className="text-[10.5px] font-bold uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
                    <span>⚡</span> Malla &amp; Herramientas
                  </div>
                  <span className="text-[9.5px] text-slate-400">Geometría 3D</span>
                </div>

                {/* Optimizar Malla */}
                <button
                  type="button"
                  onClick={() => {
                    setIsOptimizerOpen(true);
                    setOpenTopMenu(null);
                  }}
                  className="w-full px-3 py-2 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-400/60 text-left flex items-center justify-between cursor-pointer transition-all shadow-sm group"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-base">⚡</span>
                    <div>
                      <div className="text-xs font-bold text-amber-100 group-hover:text-white">Optimizar Malla 3D</div>
                      <div className="text-[9.5px] text-amber-300/80">Reducción LOD 70% &amp; soldar raíces</div>
                    </div>
                  </div>
                  <span className="text-[9.5px] font-bold bg-amber-500/40 text-amber-200 px-1.5 py-0.5 rounded">
                    LOD
                  </span>
                </button>

                {/* Suavizar Malla */}
                <button
                  type="button"
                  onClick={() => {
                    const cur = quality.meshSmoothLevel ?? 0;
                    const next = ((cur + 1) % 3) as 0 | 1 | 2;
                    if (next > 0 && !params.smoothShading) {
                      updateParam('smoothShading', true);
                    }
                    updateQuality('meshSmoothLevel', next);
                    setOpenTopMenu(null);
                  }}
                  className="w-full px-3 py-2 rounded-lg bg-slate-800/80 hover:bg-slate-700/80 text-slate-200 border border-slate-700/80 text-left flex items-center justify-between cursor-pointer transition-all group"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-base">✨</span>
                    <div>
                      <div className="text-xs font-bold group-hover:text-white">Suavizar Malla</div>
                      <div className="text-[9.5px] text-slate-400">Subdivisión Curva de Superficie</div>
                    </div>
                  </div>
                  <span className={\`text-[9.5px] font-bold px-2 py-0.5 rounded \${
                    (quality.meshSmoothLevel ?? 0) === 0
                      ? 'bg-slate-700 text-slate-300'
                      : quality.meshSmoothLevel === 1
                      ? 'bg-emerald-500/30 text-emerald-200 border border-emerald-400/40'
                      : 'bg-indigo-500/30 text-indigo-200 border border-indigo-400/40'
                  }\`}>
                    {(quality.meshSmoothLevel ?? 0) === 0
                      ? 'Original'
                      : quality.meshSmoothLevel === 1
                      ? 'Suave ×1'
                      : 'Ultra ×2'}
                  </span>
                </button>

                {/* Encuadrar */}
                <button
                  type="button"
                  onClick={() => {
                    viewportRef.current?.setCameraPreset('overview');
                    setOpenTopMenu(null);
                  }}
                  className="w-full px-3 py-1.5 rounded-lg hover:bg-slate-800/90 text-slate-300 hover:text-white border border-transparent text-left flex items-center justify-between cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-2">
                    <Maximize2 className="w-4 h-4 text-emerald-400" />
                    <div>
                      <div className="text-xs font-semibold">Encuadrar Modelo</div>
                      <div className="text-[9.5px] text-slate-400">Centra la cámara en el espécimen</div>
                    </div>
                  </div>
                  <span className="text-[9.5px] font-mono text-slate-400">Tecla F</span>
                </button>

                {/* Deshacer / Rehacer */}
                <div className="grid grid-cols-2 gap-1.5 pt-1.5 border-t border-slate-800/80">
                  <button
                    type="button"
                    onClick={() => {
                      handleUndo();
                      setOpenTopMenu(null);
                    }}
                    disabled={!historyMeta.canUndo}
                    className={\`px-2 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 border transition-colors \${
                      historyMeta.canUndo
                        ? 'bg-[#121c2c] border-slate-700 text-slate-200 hover:bg-slate-700 cursor-pointer'
                        : 'bg-[#0e1522] border-slate-800/70 text-slate-600 cursor-not-allowed'
                    }\`}
                  >
                    <span>↩️</span>
                    <span>Deshacer</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleRedo();
                      setOpenTopMenu(null);
                    }}
                    disabled={!historyMeta.canRedo}
                    className={\`px-2 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 border transition-colors \${
                      historyMeta.canRedo
                        ? 'bg-[#121c2c] border-slate-700 text-slate-200 hover:bg-slate-700 cursor-pointer'
                        : 'bg-[#0e1522] border-slate-800/70 text-slate-600 cursor-not-allowed'
                    }\`}
                  >
                    <span>↪️</span>
                    <span>Rehacer</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right: Quick Undo/Redo + Persiana 5: Archivo & Exportar */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleUndo}
            disabled={!historyMeta.canUndo}
            title="Deshacer último cambio (Ctrl+Z)"
            className={\`px-1.5 py-1 rounded text-[10.5px] font-medium border transition-colors \${
              historyMeta.canUndo
                ? 'bg-[#121c2c] border-slate-700 text-slate-200 hover:border-sky-400/60 hover:text-white cursor-pointer'
                : 'bg-[#0e1522] border-slate-800/70 text-slate-600 cursor-not-allowed'
            }\`}
          >
            ↩️
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={!historyMeta.canRedo}
            title="Rehacer cambio deshecho (Ctrl+Y / Ctrl+Shift+Z)"
            className={\`px-1.5 py-1 rounded text-[10.5px] font-medium border transition-colors \${
              historyMeta.canRedo
                ? 'bg-[#121c2c] border-slate-700 text-slate-200 hover:border-sky-400/60 hover:text-white cursor-pointer'
                : 'bg-[#0e1522] border-slate-800/70 text-slate-600 cursor-not-allowed'
            }\`}
          >
            ↪️
          </button>

          {/* Persiana 5: Archivo & Exportar */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenTopMenu(openTopMenu === 'file' ? null : 'file')}
              className={\`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer border transition-all \${
                openTopMenu === 'file'
                  ? 'bg-emerald-500 text-slate-950 font-bold shadow-md'
                  : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
              }\`}
              title="Guardar espécimen y exportar en formatos 3D (.GLB, .OBJ, .PNG)"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Archivo</span>
              <span className="text-[9px]">▾</span>
            </button>

            {openTopMenu === 'file' && (
              <div className="absolute right-0 top-full mt-1.5 w-[260px] bg-[#0c1420]/98 backdrop-blur-md border border-emerald-500/50 rounded-xl p-2 shadow-2xl z-50 space-y-1.5">
                <div className="flex items-center justify-between pb-1.5 border-b border-slate-800 px-1">
                  <div className="text-[10.5px] font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                    <span>📥</span> Archivo &amp; Exportación
                  </div>
                  <span className="text-[9.5px] text-slate-400">3D</span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    handleSaveNewLocalModel();
                    setOpenTopMenu(null);
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 border border-emerald-500/40 font-semibold text-xs flex items-center justify-between cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-2">
                    <Save className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Guardar en Biblioteca</span>
                  </div>
                  <span className="text-[9.5px] font-mono text-emerald-300">Local</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    viewportRef.current?.exportGLB();
                    setOpenTopMenu(null);
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700/80 text-slate-200 text-xs flex items-center justify-between cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-2">
                    <Download className="w-3.5 h-3.5 text-sky-400" />
                    <span>Exportar Malla .GLB</span>
                  </div>
                  <span className="text-[9.5px] font-mono bg-sky-500/20 text-sky-300 px-1 rounded">3D</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    viewportRef.current?.exportOBJ();
                    setOpenTopMenu(null);
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-800 text-slate-200 text-xs flex items-center justify-between cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-2">
                    <Download className="w-3.5 h-3.5 text-indigo-400" />
                    <span>Exportar Malla .OBJ</span>
                  </div>
                  <span className="text-[9.5px] font-mono text-slate-400">CAD</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    viewportRef.current?.captureSnapshot();
                    setOpenTopMenu(null);
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-800 text-slate-200 text-xs flex items-center justify-between cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-2">
                    <Camera className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Capturar Imagen .PNG</span>
                  </div>
                  <span className="text-[9.5px] font-mono text-slate-400">HD</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>
      )}

      `;

content = content.slice(0, headerStartIdx) + newHeader + content.slice(headerEndIdx);
fs.writeFileSync(filePath, content, 'utf8');
console.log('Successfully patched App.tsx with categorized collapsible persianas!');
