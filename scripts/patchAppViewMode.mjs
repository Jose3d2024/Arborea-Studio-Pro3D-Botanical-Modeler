import fs from 'fs';
let code = fs.readFileSync('src/App.tsx', 'utf8');

const target = `                onClick={() => {
                  setRenderViewMode(mode);
                  updateQuality('viewportMode', mode === 'standard' ? 'lit' : mode);
                  viewportRef.current?.setRenderViewMode?.(mode);
                  showTempNotice(\`Modo de vista: \${meta.label}\`);
                }}`;

const repl = `                onClick={() => {
                  setRenderViewMode(mode);
                  viewportRef.current?.setRenderViewMode?.(mode);
                  showTempNotice(\`Modo de vista: \${meta.label}\`);
                }}`;

const targetCRLF = target.replace(/\n/g, '\r\n');
const replCRLF = repl.replace(/\n/g, '\r\n');

if (code.includes(targetCRLF)) {
  code = code.replace(targetCRLF, replCRLF);
} else if (code.includes(target)) {
  code = code.replace(target, repl);
}

fs.writeFileSync('src/App.tsx', code, 'utf8');
console.log('App.tsx updated!');
