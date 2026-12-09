const fs = require('fs');
const f = 'C:/Users/josei/antigravity/Arborea-Studio-Pro-—-3D-Botanical-Modeler/src/engine/foliageGenerator.ts';
let c = fs.readFileSync(f, 'utf8');
const crlf = c.includes('\r\n');
c = c.replace(/\r\n/g, '\n');
const a = `  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return ensureStandardAttributes(geo);
}
`;
const idx = c.indexOf(a, c.indexOf('function createContouredLeafBlade('));
if (idx < 0) { console.error('not found'); process.exit(1); }
const b = `  // Palmate / ginkgo: remap UVs to the exact leaf bounding box so the procedural
  // venation texture (midrib at u=0.5, base v=0 -> apex v=1) fits edge to edge.
  if (shapeType === 'palmate' || shapeType === 'ginkgo') {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (let i = 0; i < positions.length; i += 3) {
      minX = Math.min(minX, positions[i]);
      maxX = Math.max(maxX, positions[i]);
      minY = Math.min(minY, positions[i + 1]);
      maxY = Math.max(maxY, positions[i + 1]);
    }
    const spanX = Math.max(1e-6, maxX - minX);
    const spanY = Math.max(1e-6, maxY - minY);
    const cx = (minX + maxX) * 0.5;
    const halfSpan = Math.max(spanX * 0.5, 1e-6);
    for (let i = 0, j = 0; i < positions.length; i += 3, j += 2) {
      uvs[j] = 0.5 + (positions[i] - cx) / (halfSpan * 2);
      uvs[j + 1] = (positions[i + 1] - minY) / spanY;
    }
  }

` + a;
c = c.slice(0, idx) + b + c.slice(idx + a.length);
if (crlf) c = c.replace(/\n/g, '\r\n');
fs.writeFileSync(f, c);
console.log('ok');
