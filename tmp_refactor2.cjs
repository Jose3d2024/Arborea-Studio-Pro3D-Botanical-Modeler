const fs = require('fs');

// ===== Step 1: Fix rootSystem.ts imports =====
let rootSystemCode = fs.readFileSync('src/engine/roots/rootSystem.ts', 'utf8');
rootSystemCode = rootSystemCode.replace(
  "import * as THREE from 'three');\nimport { applySpeedTreeWeldNormalBlend, RealisticWoodLimbOptions, BarkType } from '../sculptTreeBuilder';",
  "import * as THREE from 'three';\nimport { applySpeedTreeWeldNormalBlend, RealisticWoodLimbOptions, BarkType } from '../sculptTreeBuilder';"
);
fs.writeFileSync('src/engine/roots/rootSystem.ts', rootSystemCode);
console.log('rootSystem.ts: unchanged (keeps import from ../sculptTreeBuilder)');

// ===== Step 2: Remove root code from sculptTreeBuilder.ts and add re-exports =====
let sculptCode = fs.readFileSync('src/engine/sculptTreeBuilder.ts', 'utf8');

// Find and remove the RootButtressSpec interface (lines 1893-1901) and the three functions
// RootButtressSpec starts at: export interface RootButtressSpec {
// find position
const rbi = sculptCode.indexOf('export interface RootButtressSpec');
const cei = sculptCode.indexOf('}', rbi + 1); // find the closing brace
// Actually, RootButtressSpec is from line 1893 to 1901 (9 lines including the closing }
// But there's also the rootButtressSpecs property at line 1888

// Let me just remove from the RootButtressSpec interface to the end of buildWeldedRootExtensions
// I'll find the start and end positions

// Start: export interface RootButtressSpec
const startIdx = sculptCode.indexOf('export interface RootButtressSpec');

// End: find the closing brace of buildWeldedRootExtensions
let braceCount = 0;
let endIdx = -1;
for (let i = startIdx; i < sculptCode.length; i++) {
  if (sculptCode[i] === '{') braceCount++;
  if (sculptCode[i] === '}') {
    braceCount--;
    if (braceCount === 0 && i > startIdx) {
      endIdx = i + 1;
      break;
    }
  }
}

if (endIdx > 0) {
  const afterEnd = sculptCode.substring(endIdx);
  sculptCode = sculptCode.substring(0, startIdx) + afterEnd;
  console.log('Removed ' + (startIdx - 0) + ' to ' + endIdx + ' chars (' + (endIdx - startIdx) + ' chars removed)');
} else {
  console.log('Could not find end of section');
}

// ===== Step 3: Add re-export statements after the import block =====
// The import block ends at: } from '../types/botany';
// I need to add the re-exports after this line

// Find the position after '} from '../types/botany';'
const typesImportEnd = sculptCode.indexOf("} from '../types/botany';");
if (typesImportEnd > 0) {
  const afterTypesImport = sculptCode.substring(typesImportEnd + "} from '../types/botany';".length);
  const reExports = `\n\nexport type { RootButtressSpec, WeldedRootTubeStyle } from './roots/rootSystem';\n\nexport { createSynchronizedRootSpecs, evaluateTrunkButtressDeformation, buildWeldedRootExtensions } from './roots/rootSystem';`;
  sculptCode = sculptCode.substring(0, typesImportEnd + "} from '../types/botany';".length) + reExports + afterTypesImport;
  console.log('Re-export statements added');
} else {
  console.log('Could not find types import end');
}

// ===== Step 4: Write the modified files =====
fs.writeFileSync('src/engine/sculptTreeBuilder.ts', sculptCode);
console.log('sculptTreeBuilder.ts updated');

// ===== Step 5: Verify =====
let checkSculpt = fs.readFileSync('src/engine/sculptTreeBuilder.ts', 'utf8');
console.log('Has RootButtressSpec re-export:', checkSculpt.includes('export type { RootButtressSpec}'));
console.log('Has createSynchronized re-export:', checkSculpt.includes('export { createSynchronizedRootSpecs'));
console.log('RootButtressSpec original still present:', checkSculpt.includes('export interface RootButtressSpec'));

// Check rootSystem.ts
let checkRoot = fs.readFileSync('src/engine/roots/rootSystem.ts', 'utf8');
console.log('rootSystem has RootButtressSpec:', checkRoot.includes('RootButtressSpec'));
console.log('rootSystem has createSynchronized:', checkRoot.includes('createSynchronizedRootSpecs'));
