const fs = require('fs');
let code = fs.readFileSync('src/engine/pbrTextureLoader.ts', 'utf8');

const target = `    // Hacer tileable sin costuras para cortezas
    if (makeSeamless) {
      imgData = makeImageDataSeamless(imgData);
      ctx.putImageData(imgData, 0, 0);
    }`;

const replacement = `    // Hacer tileable sin costuras para cortezas
    if (makeSeamless) {
      imgData = makeImageDataSeamless(imgData);
      ctx.putImageData(imgData, 0, 0);
    }

    // Auto-levels / De-lighting para eliminar fotos subexpuestas o con sombras de bosque
    let minL = 255;
    let maxL = 0;
    for (let i = 0; i < imgData.data.length; i += 4) {
      const lum = 0.299 * imgData.data[i] + 0.587 * imgData.data[i + 1] + 0.114 * imgData.data[i + 2];
      if (lum < minL) minL = lum;
      if (lum > maxL) maxL = lum;
    }
    const span = Math.max(40, maxL - minL);
    for (let i = 0; i < imgData.data.length; i += 4) {
      for (let c = 0; c < 3; c++) {
        const stretched = ((imgData.data[i + c] - minL) / span) * 235 + 15;
        imgData.data[i + c] = THREE.MathUtils.clamp(Math.round(stretched), 0, 255);
      }
    }
    ctx.putImageData(imgData, 0, 0);`;

const targetCRLF = target.replace(/\n/g, '\r\n');
const replacementCRLF = replacement.replace(/\n/g, '\r\n');

if (code.includes(targetCRLF)) {
  code = code.replace(targetCRLF, replacementCRLF);
} else if (code.includes(target)) {
  code = code.replace(target, replacement);
}

fs.writeFileSync('src/engine/pbrTextureLoader.ts', code, 'utf8');
console.log('pbrTextureLoader.ts patched with Auto-Levels!');
