const fs = require('fs');

// ===== Step 1: Fix rootSystem.ts imports =====
let rootSystemCode = fs.readFileSync('src/engine/roots/rootSystem.ts', 'utf8');

rootSystemCode = rootSystemCode.replace(
  "import * as THREE from 'three');\nimport { applySpeedTreeWeldNormalBlend, RealisticWoodLimbOptions, BarkType } from '../sculptTreeBuilder';",
  "import * as THREE from 'three';\nimport { RealisticWoodLimbOptions, BarkType } from '../types/botany';\nimport { applySpeedTreeWeldNormalBlend } from './sculptTreeBuilder';"
);
fs.writeFileSync('src/engine/roots/rootSystem.ts', rootSystemCode);
console.log('rootSystem.ts imports updated');

// ===== Step 2: Remove functions from sculptTreeBuilder.ts =====
let sculptCode = fs.readFileSync('src/engine/sculptTreeBuilder.ts', 'utf8');

// Find locations
const rootButtressStart = sculptCode.indexOf('export interface RootButtressSpec');
const createSynchronizedStart = sculptCode.indexOf('export function createSynchronizedRootSpecs');
const evaluateTrunkStart = sculptCode.indexOf('export function evaluateTrunkButtressDeformation');
const buildWeldedStart = sculptCode.indexOf('export function buildWeldedRootExtensions');

// Find end of buildWeldedRootExtensions
let braceCount = 0;
let buildWeldedEnd = -1;
for (let i = buildWeldedStart; i < sculptCode.length; i++) {
  if (sculptCode[i] === '{') braceCount++;
  if (sculptCode[i] === '}') {
    braceCount--;
    if (braceCount === 0 && i > buildWeldedStart) {
      buildWeldedEnd = i + 1;
      break;
    }
  }
}

if (buildWeldedEnd > 0) {
  const afterBuildWelded = sculptCode.substring(buildWeldedEnd);
  sculptCode = sculptCode.substring(0, rootButtressStart) + afterBuildWelded;
  fs.writeFileSync('src/engine/sculptTreeBuilder.ts', sculptCode);
  console.log('Function/type definitions removed from sculptTreeBuilder.ts (' + (buildWeldedEnd - rootButtressStart) + ' chars removed)');
} else {
  console.log('Could not find buildWelded end');
}

// ===== Step 3: Add re-export statements =====
// The file uses \r\n line endings, so need to handle that
// Insert after the THREE import line
// Find the line "import * as THREE from 'three';"
const threeImportRegex = /^import \* as THREE from 'three';/m;
if (threeImportRegex.test(sculptCode)) {
  sculptCode = sculptCode.replace(
    /^import \* as THREE from 'three';/m,
    "import * as THREE from 'three';\n\nexport type { RootButtressSpec, WeldedRootTubeStyle } from './roots/rootSystem';\n\nexport { createSynchronizedRootSpecs, evaluateTrunkButtressDeformation, buildWeldedRootExtensions } from './roots/rootSystem';"
  );
  fs.writeFileSync('src/engine/sculptTreeBuilder.ts', sculptCode);
  console.log('Re-export statements added to sculptTreeBuilder.ts');
} else {
  console.log('Could not find THREE import line');
}

// Verify
let checkCode = fs.readFileSync('src/engine/sculptTreeBuilder.ts', 'utf8');
console.log('Has re-export type:', checkCode.includes('export type { RootButtressSpec'));
console.log('Has re-export func:', checkCode.includes('export { createSynchronizedRootSpecs'));
