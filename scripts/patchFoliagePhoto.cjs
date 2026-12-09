const fs = require('fs');
const base = 'C:/Users/josei/antigravity/Arborea-Studio-Pro-—-3D-Botanical-Modeler/src/';
function patch(file, a, b) {
  let c = fs.readFileSync(base + file, 'utf8');
  const crlf = c.includes('\r\n');
  c = c.replace(/\r\n/g, '\n');
  if (!c.includes(a)) { console.error('NOT FOUND', file, a.slice(0, 60)); process.exit(1); }
  c = c.replace(a, b);
  if (crlf) c = c.replace(/\n/g, '\r\n');
  fs.writeFileSync(base + file, c);
}
patch('engine/treeGenerator.ts',
`    if (folMat instanceof THREE.MeshStandardMaterial) {
      applySpeciesRealPBRToMaterial(folMat, targetSpeciesId, 'foliage', {`,
`    // Las fotos de follaje (ramas enteras con fondo) NO se proyectan sobre hojas individuales:
    // solo se usan si el usuario aporta una hoja recortada con canal alfa.
    if (p.customLeafAlphaMap && folMat instanceof THREE.MeshStandardMaterial) {
      folMat.alphaTest = Math.max(folMat.alphaTest, 0.45);
      applySpeciesRealPBRToMaterial(folMat, targetSpeciesId, 'foliage', {`);
patch('types/botany.ts', '  leafCardBake?: LeafCardBakeConfig;', '  leafCardBake?: LeafCardBakeConfig;\n  /** true solo si la textura de follaje aportada es una hoja recortada con canal alfa */\n  customLeafAlphaMap?: boolean;');
console.log('ok');
