const fs = require('fs');

// ===== Read files =====
let sculptCode = fs.readFileSync('src/engine/sculptTreeBuilder.ts', 'utf8');
let rootSystemCode = fs.readFileSync('src/engine/roots/rootSystem.ts', 'utf8');

// ===== Step 1: Remove root code from sculptTreeBuilder.ts =====
// Remove from 'export interface RootButtressSpec' to the end of 'buildWeldedRootExtensions'
// Find start
const startTag = 'export interface RootButtressSpec';
const startIdx = sculptCode.indexOf(startTag);

// Find end - the closing brace of buildWeldedRootExtensions
// I'll search for the pattern that marks the end
let braceCount = 0;
let endIdx = -1;
for (let i = startIdx; i < sculptCode.length; i++) {
  if (sculptCode[i] === '{') braceCount++;
  if (sculptCode[i] === '}') {
    braceCount--;
    if (braceCount === 0 && i > startIdx) {
      // Check if this is the end of buildWeldedRootExtensions
      // by looking ahead for 'return rootGeos;'
      const ahead = sculptCode.substring(i, Math.min(i + 50, sculptCode.length));
      if (ahead.includes('return rootGeos;')) {
        endIdx = i + 1;
        break;
      }
    }
  }
}

// If we didn't find the exact end, use a fallback position
if (endIdx < 0) {
  // Just use a generous fallback - end after the buildWelded function
  const fallbackIdx = sculptCode.indexOf('}: THREE.BufferGeometry[] {', startIdx);
  if (fallbackIdx > 0) {
    // Find the matching closing brace
    let bc = 0;
    for (let i = fallbackIdx; i < sculptCode.length; i++) {
      if (sculptCode[i] === '{') bc++;
      if (sculptCode[i] === '}') {
        bc--;
        if (bc === 0) {
          endIdx = i + 1;
          break;
        }
      }
    }
  }
}

if (endIdx < 0) {
  console.error('Could not find end position, using line-based approach');
  // Fallback: remove from RootButtressSpec to line 2200
  const lines = sculptCode.split('\n');
  let removeStart = 0;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].includes('export interface RootButtressSpec')) {
      removeStart = i;
      break;
    }
  }
  let removeEnd = 2200;
  if (removeEnd > lines.length) removeEnd = lines.length;
  const newLines = [...lines.slice(0, removeStart), ...lines.slice(removeEnd)];
  sculptCode = newLines.join('\n');
  console.log('Used fallback removal: removed lines ' + (removeStart+1) + ' to ' + removeEnd);
} else {
  const afterEnd = sculptCode.substring(endIdx);
  sculptCode = sculptCode.substring(0, startIdx) + afterEnd;
  console.log('Removed RootButtressSpec to buildWelded end (' + (endIdx - startIdx) + ' chars)');
}

// ===== Step 2: Add re-export statements after the types import =====
// Find the position after '} from '../types/botany';'
const typesImportMarker = "} from '../types/botany';";
const typesImportIdx = sculptCode.indexOf(typesImportMarker);
if (typesImportIdx > 0) {
  const afterTypesImport = sculptCode.substring(typesImportIdx + typesImportMarker.length);
  const reExports = `\n\nexport type { RootButtressSpec, WeldedRootTubeStyle } from './roots/rootSystem';\n\nexport { createSynchronizedRootSpecs, evaluateTrunkButtressDeformation, buildWeldedRootExtensions } from './roots/rootSystem';`;
  sculptCode = sculptCode.substring(0, typesImportIdx + typesImportMarker.length) + reExports + afterTypesImport;
  console.log('Added re-export statements');
} else {
  console.log('Could not find types import marker, trying alternative');
  // Try finding the import block end differently
  const altIdx = sculptCode.indexOf("from '../types/botany';");
  if (altIdx > 0) {
    const afterAlt = sculptCode.substring(altIdx + "from '../types/botany';".length);
    const reExports2 = `\n\nexport type { RootButtressSpec, WeldedRootTubeStyle } from './roots/rootSystem';\n\nexport { createSynchronizedRootSpecs, evaluateTrunkButtressDeformation, buildWeldedRootExtensions } from './roots/rootSystem';`;
    sculptCode = sculptCode.substring(0, altIdx + "from '../types/botany';".length) + reExports2 + afterAlt;
    console.log('Added re-exports using alternative marker');
  }
}

// ===== Step 3: Write modified sculptTreeBuilder.ts =====
fs.writeFileSync('src/engine/sculptTreeBuilder.ts', sculptCode);
console.log('sculptTreeBuilder.ts written');

// ===== Step 4: Verify rootSystem.ts is correct =====
// rootSystem.ts should have the functions and types, and import from sculptTreeBuilder
// which will re-export them. This creates the circular dependency but should work.

// ===== Step 5: Verify =====
let checkSculpt = fs.readFileSync('src/engine/sculptTreeBuilder.ts', 'utf8');
console.log('Has re-export type RootButtressSpec:', checkSculpt.includes('export type { RootButtressSpec}'));
console.log('Has re-export func createSynchronized:', checkSculpt.includes('export { createSynchronizedRootSpecs'));
console.log('RootButtressSpec original removed:', !checkSculpt.includes('export interface RootButtressSpec'));

// Check rootSystem.ts
let checkRoot = fs.readFileSync('src/engine/roots/rootSystem.ts', 'utf8');
console.log('rootSystem has RootButtressSpec:', checkRoot.includes('RootButtressSpec'));
console.log('rootSystem has createSynchronized:', checkRoot.includes('createSynchronizedRootSpecs'));
