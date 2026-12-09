const fs = require('fs');
let code = fs.readFileSync('src/engine/sculptTreeBuilder.ts', 'utf8');
const startIdx = code.indexOf('export interface RootButtressSpec');
const endIdx = code.indexOf('return rootGeos;\n}');
const target = code.substring(startIdx, endIdx + 17);
const replacement = `export type { RootButtressSpec, WeldedRootTubeStyle } from './roots/rootSystem';\nexport { createSynchronizedRootSpecs, evaluateTrunkButtressDeformation, buildWeldedRootExtensions } from './roots/rootSystem';`;
code = code.replace(target, replacement);
fs.writeFileSync('src/engine/sculptTreeBuilder.ts', code);
console.log('OK');
