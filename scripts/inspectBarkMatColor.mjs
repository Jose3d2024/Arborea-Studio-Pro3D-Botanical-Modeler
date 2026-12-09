import fs from 'node:fs';

const content = fs.readFileSync('src/engine/treeGenerator.ts', 'utf8');
const lines = content.split('\n');
lines.forEach((l, i) => {
  if (l.includes('barkMat') && (l.includes('MeshStandardMaterial') || l.includes('MeshPhysicalMaterial') || l.includes('color'))) {
    console.log(`L${i+1}: ${l}`);
  }
});
