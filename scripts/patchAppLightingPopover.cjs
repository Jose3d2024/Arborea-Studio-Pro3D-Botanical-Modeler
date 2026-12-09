const fs = require('fs');
const filePath = 'C:/Users/josei/antigravity/Arborea-Studio-Pro-—-3D-Botanical-Modeler/src/App.tsx';
let code = fs.readFileSync(filePath, 'utf8');

// 1. Add imports to App.tsx
const oldImport = "  EcosystemBaseType,\r\n  SpeciesPreset,";
const oldImportLF = "  EcosystemBaseType,\n  SpeciesPreset,";
const newImport = `  EcosystemBaseType,
  SpeciesPreset,
  StudioLightingConfig,
  STUDIO_LIGHTING_PRESETS,`;

if (code.includes(oldImport)) {
  code = code.replace(oldImport, newImport);
} else if (code.includes(oldImportLF)) {
  code = code.replace(oldImportLF, newImport);
} else {
  console.error('Failed to patch imports in App.tsx');
  process.exit(1);
}

// 2. Add lightingConfig to DEFAULT_QUALITY
const oldDefQ = "  autoRotate: false,\r\n};";
const oldDefQLF = "  autoRotate: false,\n};";
const newDefQ = `  autoRotate: false,
  lightingConfig: {
    preset: 'studio_day',
    sunIntensity: 2.4,
    sunElevationDeg: 48,
    sunAzimuthDeg: 42,
    fillBounceIntensity: 1.15,
    exposure: 1.15,
  },
};`;

if (code.includes(oldDefQ)) {
  code = code.replace(oldDefQ, newDefQ);
} else if (code.includes(oldDefQLF)) {
  code = code.replace(oldDefQLF, newDefQ);
} else {
  console.error('Failed to patch DEFAULT_QUALITY in App.tsx');
  process.exit(1);
}

// 3. Replace the Sol 3D button with the floating popover
const oldBtnPattern = /<button\s+type="button"\s+onClick=\{\(\)\s*=>\s*\{\s*const next = !quality\.showCompassSolar;[\s\S]*?<\/button>/;

const newPopover = `<details className="relative">
            <summary
              title="Panel de Iluminación Botánica PBR: Presets, Sol, Rebote bajo copa y Exposición"
              className="list-none px-2.5 py-1 rounded border text-[11px] font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap select-none transition-colors bg-amber-500/20 border-amber-400/60 text-amber-200 hover:bg-amber-500/30"
            >
              <span>☀️</span>
              <span className="font-semibold">Sol 3D &amp; Luz</span>
            </summary>
            <div className="absolute left-0 lg:right-0 lg:left-auto top-full mt-1.5 w-[330px] bg-[#0b131d]/95 backdrop-blur-md border border-amber-500/40 rounded-xl p-3 shadow-2xl z-50 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                <span className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                  <span>☀️</span> Iluminación Botánica PBR
                </span>
                <label className="flex items-center gap-1.5 text-[10.5px] text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={quality.showCompassSolar}
                    onChange={(e) => updateQuality('showCompassSolar', e.target.checked)}
                    className="accent-amber-500 w-3.5 h-3.5"
                  />
                  <span>Gizmo Sol 3D</span>
                </label>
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

              {/* 4 Essential Sliders */}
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
            </div>
          </details>`;

if (!oldBtnPattern.test(code)) {
  console.error('Failed to match oldBtnPattern in App.tsx');
  process.exit(1);
}

code = code.replace(oldBtnPattern, newPopover);
fs.writeFileSync(filePath, code, 'utf8');
console.log('SUCCESS: App.tsx updated with Sol 3D popover!');
