const fs = require('fs');
const filePath = 'C:/Users/josei/antigravity/Arborea-Studio-Pro-—-3D-Botanical-Modeler/src/App.tsx';
let code = fs.readFileSync(filePath, 'utf8');

// 1. Top bar button: make always visible
const oldTopBtn = `<button
            type="button"
            onClick={() => setIsOptimizerOpen(true)}
            title="Optimizar Malla: Reducción LOD de polígonos, soldadura y aceleración de FPS"
            className="px-2 py-1 rounded border border-amber-500/40 bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 text-[10.5px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors"
          >
            <span>⚡</span>
            <span className="hidden lg:inline">Optimizar Malla</span>
          </button>`;

const newTopBtn = `<button
            type="button"
            onClick={() => setIsOptimizerOpen(true)}
            title="Optimizar Malla: Reducción LOD de polígonos, soldadura y aceleración de FPS"
            className="px-2.5 py-1 rounded border border-amber-500/50 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors shadow-sm"
          >
            <span>⚡</span>
            <span>Optimizar Malla</span>
          </button>`;

const oldTopBtnCRLF = oldTopBtn.replace(/\n/g, '\r\n');
const newTopBtnCRLF = newTopBtn.replace(/\n/g, '\r\n');

if (code.includes(oldTopBtnCRLF)) {
  code = code.replace(oldTopBtnCRLF, newTopBtnCRLF);
} else if (code.includes(oldTopBtn)) {
  code = code.replace(oldTopBtn, newTopBtn);
}

// 2. Add button in Escena, LOD panel inside Card 5
const targetLOD = `<div className="grid grid-cols-3 gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => viewportRef.current?.exportGLB()}`;

const insertBtn = `<button
                      type="button"
                      onClick={() => setIsOptimizerOpen(true)}
                      title="Reducir triángulos con el optimizador botánico decimate y soldadura"
                      className="w-full py-2 px-3 rounded-lg border border-amber-500/60 bg-gradient-to-r from-amber-500/20 to-amber-600/30 hover:bg-amber-500/30 text-amber-300 hover:text-amber-200 font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer shadow transition-all my-1.5"
                    >
                      <span>⚡</span>
                      <span>Optimizar Malla (Decimate / Reducir 70%)</span>
                    </button>

                    <div className="grid grid-cols-3 gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => viewportRef.current?.exportGLB()}`;

const targetLODCRLF = targetLOD.replace(/\n/g, '\r\n');
const insertBtnCRLF = insertBtn.replace(/\n/g, '\r\n');

if (code.includes(targetLODCRLF)) {
  code = code.replace(targetLODCRLF, insertBtnCRLF);
} else if (code.includes(targetLOD)) {
  code = code.replace(targetLOD, insertBtn);
} else {
  console.error('targetLOD not found!');
  process.exit(1);
}

fs.writeFileSync(filePath, code, 'utf8');
console.log('SUCCESS: App.tsx updated with prominent Optimizar Malla buttons!');
