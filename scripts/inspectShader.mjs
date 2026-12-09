import fs from 'node:fs';

const content = fs.readFileSync('src/engine/treeGenerator.ts', 'utf8');
const lines = content.split('\n');
lines.forEach((l, i) => {
  if (l.includes('uTriplanarScale') || l.includes('function attachBotanicalShader') || l.includes('birch_lenticels') || l.includes('colorTrunk') && l.includes('THREE.Color')) {
    console.log(`L${i+1}: ${l}`);
  }
});
