import fs from 'node:fs';

const p = 'C:/Users/josei/antigravity/Arborea-Studio-Pro-—-3D-Botanical-Modeler/src/engine/treeGenerator.ts';
let code = fs.readFileSync(p, 'utf-8');

code = code.replace(
  'const folTex = p.customLeaf && p.representationStyle === \'botanical_leaves\'\n      ? getCustomLeafTextures(p.customLeaf, maxAnisotropy)\n      : getFoliageTextures(q.textureQuality, maxAnisotropy);',
  'const folTex = p.customLeaf && p.representationStyle === \'botanical_leaves\'\n      ? getCustomLeafTextures(p.customLeaf!, maxAnisotropy)\n      : getFoliageTextures(q.textureQuality, maxAnisotropy);'
);

// Alternativa por si hay \r\n
code = code.replace(
  'getCustomLeafTextures(p.customLeaf, maxAnisotropy)',
  'getCustomLeafTextures(p.customLeaf!, maxAnisotropy)'
);

fs.writeFileSync(p, code, 'utf-8');
console.log('TS_FIXED');
