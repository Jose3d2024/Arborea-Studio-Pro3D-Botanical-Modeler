import fs from 'node:fs';

let content = fs.readFileSync('src/engine/treeGenerator.ts', 'utf8');

const regex = /roughnessMap:\s*barkTex\.roughnessMap,/;
if (regex.test(content) && !content.includes('aoMap: barkTex.displacementMap')) {
  content = content.replace(regex, `roughnessMap: barkTex.roughnessMap,\n    aoMap: barkTex.displacementMap || null,\n    aoMapIntensity: barkTex.displacementMap ? 1.0 : 0.0,`);
  fs.writeFileSync('src/engine/treeGenerator.ts', content, 'utf8');
  console.log('Successfully patched aoMap into barkMat in treeGenerator.ts');
} else {
  console.log('Already patched or not matched');
}
