import fs from 'fs';
let code = fs.readFileSync('src/engine/pbrTextureLoader.ts', 'utf8');

const target = `  material.aoMapIntensity = target === 'bark' ? 0.75 : 0.55;`;
const replacement = `  material.aoMapIntensity = target === 'bark' ? 0.75 : 0.55;
  if (target === 'bark') {
    material.color.setHex(0xffffff);
  }`;

const targetCRLF = target.replace(/\n/g, '\r\n');
const replacementCRLF = replacement.replace(/\n/g, '\r\n');

if (code.includes(targetCRLF)) {
  code = code.replace(targetCRLF, replacementCRLF);
} else if (code.includes(target)) {
  code = code.replace(target, replacement);
}

fs.writeFileSync('src/engine/pbrTextureLoader.ts', code, 'utf8');
console.log('pbrTextureLoader material.color updated!');
