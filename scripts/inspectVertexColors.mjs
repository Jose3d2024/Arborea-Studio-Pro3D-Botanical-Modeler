import fs from 'node:fs';

const content = fs.readFileSync('src/engine/sculptTreeBuilder.ts', 'utf8');
const lines = content.split('\n');
lines.forEach((l, i) => {
  if (l.includes('cTrunk') || l.includes('colors.push') || l.includes('cFinal') || l.includes('colBaseHex') && l.includes('Color')) {
    console.log(`L${i+1}: ${l}`);
  }
});
