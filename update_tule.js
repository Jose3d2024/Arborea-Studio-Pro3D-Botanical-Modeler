const fs = require('fs');

// 1. Update speciesCatalog.ts
let catalog = fs.readFileSync('src/data/speciesCatalog.ts', 'utf8');
catalog = catalog.replace('leafScale: 0.78,', 'leafScale: 0.82,');
catalog = catalog.replace("colorLeafMain: '#2b5e22'", "colorLeafMain: '#1b3d16'");
fs.writeFileSync('src/data/speciesCatalog.ts', catalog, 'utf8');

// 2. Update composedElementGenerator.ts
let gen = fs.readFileSync('src/engine/composedElementGenerator.ts', 'utf8');
gen = gen.replace('pos: new THREE.Vector3(0, H * 0.88, 0),', 'pos: new THREE.Vector3(0, H * 0.78, 0),');
gen = gen.replace('pos: new THREE.Vector3(Math.cos(ang) * H * 0.05, H * 0.80, Math.sin(ang) * H * 0.05),', 'pos: new THREE.Vector3(Math.cos(ang) * H * 0.05, H * 0.72, Math.sin(ang) * H * 0.05),');
fs.writeFileSync('src/engine/composedElementGenerator.ts', gen, 'utf8');

console.log('Successfully updated both files!');
