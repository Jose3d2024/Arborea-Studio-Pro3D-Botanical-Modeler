import fs from 'node:fs';

// 1. Patch proceduralTextures.ts
let pt = fs.readFileSync('src/engine/proceduralTextures.ts', 'utf8');
const ptTarget = '  const key = `bark_pbr_v7_${barkType}_${quality}`;';
const ptRepl = '  const directCached = getCachedTextureSet(barkType);\n  if (directCached) return directCached;\n\n  const key = `bark_pbr_v7_${barkType}_${quality}`;';
if (pt.includes(ptTarget) && !pt.includes('const directCached = getCachedTextureSet(barkType);')) {
  pt = pt.replace(ptTarget, ptRepl);
  fs.writeFileSync('src/engine/proceduralTextures.ts', pt, 'utf8');
  console.log('Patched proceduralTextures.ts');
} else {
  console.log('proceduralTextures.ts already patched or target not found');
}
