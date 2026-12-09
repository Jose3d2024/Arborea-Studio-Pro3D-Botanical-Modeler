const fs = require('fs');
const f = 'C:/Users/josei/antigravity/Arborea-Studio-Pro-—-3D-Botanical-Modeler/src/engine/proceduralTextures.ts';
let c = fs.readFileSync(f, 'utf8');
const crlf = c.includes('\r\n');
c = c.replace(/\r\n/g, '\n');
function rep(a, b) { if (!c.includes(a)) { console.error('NOT FOUND', a.slice(0, 60)); process.exit(1); } c = c.replace(a, b); }
rep('const key = `foliage_vein_v2_${quality}`;', 'const key = `foliage_vein_v3_${quality}`;');
rep('Math.pow(Math.abs(Math.sin(archV * Math.PI * 11)), 10) *', 'Math.pow(Math.abs(Math.sin(archV * Math.PI * 6)), 14) *');
rep('(1.0 - distMid * 0.42);\n      // Reticulated', '(1.0 - distMid * 0.55) * 0.7;\n      // Reticulated');
rep('const microVein = (1.0 - smoothstep(0.0, 0.14, retic.edge)) * 0.42;', 'const microVein = (1.0 - smoothstep(0.0, 0.10, retic.edge)) * 0.14;');
rep('const lum = Math.min(1, 0.74 + midrib * 0.20 + secVein * 0.12 + microVein * 0.06 + waxyCell * 0.6);', 'const lum = Math.min(1, 0.80 + midrib * 0.10 + secVein * 0.05 + microVein * 0.02 + waxyCell * 0.4);');
rep('const leafNormalStrength = 3.8;', 'const leafNormalStrength = 1.5;');
// leaf must not tile: clamp edges
rep("  map.colorSpace = THREE.SRGBColorSpace;\n  map.wrapS = THREE.RepeatWrapping;\n  map.wrapT = THREE.RepeatWrapping;\n  map.anisotropy = maxAnisotropy;\n\n  const normalMap = new THREE.CanvasTexture(normalCanvas);\n  normalMap.wrapS = THREE.RepeatWrapping;\n  normalMap.wrapT = THREE.RepeatWrapping;\n  normalMap.anisotropy = maxAnisotropy;\n\n  const result = { map, normalMap, roughnessMap: null };",
    "  map.colorSpace = THREE.SRGBColorSpace;\n  map.wrapS = THREE.ClampToEdgeWrapping;\n  map.wrapT = THREE.ClampToEdgeWrapping;\n  map.anisotropy = maxAnisotropy;\n\n  const normalMap = new THREE.CanvasTexture(normalCanvas);\n  normalMap.wrapS = THREE.ClampToEdgeWrapping;\n  normalMap.wrapT = THREE.ClampToEdgeWrapping;\n  normalMap.anisotropy = maxAnisotropy;\n\n  const result = { map, normalMap, roughnessMap: null };");
if (crlf) c = c.replace(/\n/g, '\r\n');
fs.writeFileSync(f, c);
console.log('ok');
