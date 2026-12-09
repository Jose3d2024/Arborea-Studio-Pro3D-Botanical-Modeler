const fs = require('fs');
let code = fs.readFileSync('src/engine/sculptTreeBuilder.ts', 'utf8');
const startIdx = code.indexOf('export interface RootButtressSpec');
const endIdx = code.indexOf('return rootGeos;\n}');
const target = code.substring(startIdx, endIdx + 'return rootGeos;\n}'.length);
code = code.replace(target, '\nexport type { RootButtressSpec, WeldedRootTubeStyle } from "./roots/rootSystem";\nexport { createSynchronizedRootSpecs, evaluateTrunkButtressDeformation, buildWeldedRootExtensions } from "./roots/rootSystem";\n');
fs.writeFileSync('src/engine/sculptTreeBuilder.ts', code);
console.log('Done');
