import fs from 'node:fs';

const filePath = 'C:/Users/josei/antigravity/Arborea-Studio-Pro-—-3D-Botanical-Modeler/src/App.tsx';
let txt = fs.readFileSync(filePath, 'utf-8');

// 1. Añadir barra de modos en header
const navClose = '</nav>';
const viewModeBar = `</nav>

        {/* SpeedTree Quick Render Modes */}
        <div className="flex items-center gap-1 bg-[#090f18] border border-slate-800 rounded-lg p-0.5 px-1.5">
          {(Object.keys(RENDER_VIEW_MODE_META) as RenderViewMode[]).map((mode) => {
            const meta = RENDER_VIEW_MODE_META[mode];
            const isAct = renderViewMode === mode;
            return (
              <button
                key={mode}
                type="button"
                onClick={() => {
                  setRenderViewMode(mode);
                  showTempNotice(\`Modo de vista: \${meta.label}\`);
                }}
                title={meta.hint}
                className={\`px-2 py-0.5 rounded text-[10.5px] font-semibold flex items-center gap-1 cursor-pointer transition-colors \${
                  isAct
                    ? 'bg-emerald-500 text-slate-950 font-bold shadow-sm'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/80'
                }\`}
              >
                <span>{meta.icon}</span>
                <span className="hidden md:inline">{meta.short}</span>
              </button>
            );
          })}
          <div className="w-[1px] h-3.5 bg-slate-800 mx-0.5" />
          <button
            type="button"
            onClick={() => {
              const res = viewportRef.current?.computeCanopyAO?.(0.85, 0.14);
              if (res) showTempNotice(\`AO computado: \${res.vertices} vértices en \${Math.round(res.ms)}ms\`);
            }}
            title="SpeedTree Compute AO: Calcula oclusión ambiental y variación de color en vértices"
            className="px-2 py-0.5 rounded bg-indigo-500/20 hover:bg-indigo-500/35 text-indigo-200 border border-indigo-400/40 text-[10.5px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
          >
            <span>⚡ Compute AO</span>
          </button>
        </div>`;

if (!txt.includes('SpeedTree Quick Render Modes')) {
  txt = txt.replace(navClose, viewModeBar);
}

// 2. Conectar renderViewMode a <TreeViewport>
const vpTarget = `<TreeViewport
            ref={viewportRef}
            params={params}
            quality={quality}`;

const vpReplacement = `<TreeViewport
            ref={viewportRef}
            params={params}
            quality={quality}
            renderViewMode={renderViewMode}
            onRenderViewModeChange={setRenderViewMode}`;

if (txt.includes(vpTarget) && !txt.includes('renderViewMode={renderViewMode}')) {
  txt = txt.replace(vpTarget, vpReplacement);
}

// 3. Añadir botón toggle de Materiales PBR en la barra superior derecha
const exportButtonSnippet = `<button
            type="button"
            onClick={() => handleSaveNewLocalModel()}`;

const toggleMatButton = `<button
            type="button"
            onClick={() => setMaterialsPaneOpen((prev) => !prev)}
            className={\`px-2 py-1 rounded border text-[10.5px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors \${
              materialsPaneOpen
                ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-300'
                : 'bg-[#121c2c] border-slate-700 text-slate-400 hover:text-white'
            }\`}
            title="Mostrar / Ocultar panel de materiales PBR (Columna Derecha)"
          >
            <span>🎨</span>
            <span className="hidden xl:inline">Materiales</span>
          </button>

          <button
            type="button"
            onClick={() => handleSaveNewLocalModel()}`;

if (txt.includes(exportButtonSnippet) && !txt.includes('setMaterialsPaneOpen')) {
  txt = txt.replace(exportButtonSnippet, toggleMatButton);
}

// 4. Insertar SpeedTreeGenerationGraph arriba en el contenedor de fase Anatomy y SpeedTreeMaterialInspectorPane en la columna derecha
const studioPhaseOpen = `<StudioPhaseWindow
          phase={activePhase}`;

const graphInjection = `{/* SpeedTree Generation Hierarchy Graph */}
            {activePhase === 'anatomy' && (
              <SpeedTreeGenerationGraph
                activeNode={speedTreeNode}
                onSelectNode={(node) => setSpeedTreeNode(node)}
                branchCount={params.branchCount}
                leafType={params.foliageType}
                hasForces={Boolean(params.spatialForces?.enabled)}
              />
            )}

            <StudioPhaseWindow
          phase={activePhase}`;

if (txt.includes(studioPhaseOpen) && !txt.includes('SpeedTree Generation Hierarchy Graph')) {
  txt = txt.replace(studioPhaseOpen, graphInjection);
}

// 5. Insertar panel derecho SpeedTreeMaterialInspectorPane después de </main>
const mainClose = `</main>
          </>
        )}
      </div>`;

const rightPaneInjection = `</main>

            {/* Right Column: SpeedTree PBR Material Inspector Pane */}
            <SpeedTreeMaterialInspectorPane
              params={params}
              onUpdateParam={updateParam}
              showTempNotice={showTempNotice}
              isOpen={materialsPaneOpen}
              onToggleOpen={() => setMaterialsPaneOpen((v) => !v)}
            />
          </>
        )}
      </div>`;

if (txt.includes(mainClose) && !txt.includes('SpeedTreeMaterialInspectorPane')) {
  txt = txt.replace(mainClose, rightPaneInjection);
}

fs.writeFileSync(filePath, txt, 'utf-8');
console.log('APP_PATCHED_SUCCESSFULLY');
