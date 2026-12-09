import fs from 'node:fs';

const p = 'C:/Users/josei/antigravity/Arborea-Studio-Pro-—-3D-Botanical-Modeler/src/engine/treeGenerator.ts';
let code = fs.readFileSync(p, 'utf-8');

const marker = "if (q.viewportMode === 'clay')";
const idx = code.indexOf(marker);
console.log('Marker found at:', idx);

const insertionPoint = code.indexOf('return { barkMaterial: clayBark, foliageMaterial: clayFoliage };', idx);
const endBrace = code.indexOf('}', insertionPoint);

const speedTreeModes = `

  // SpeedTree View Modes direct support
  if (q.viewportMode === 'scribed') {
    const scribedBark = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      roughness: 0.95,
      metalness: 0.0,
      wireframe: true,
      side: THREE.DoubleSide,
    });
    const scribedFol = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.95,
      metalness: 0.0,
      wireframe: true,
      side: THREE.DoubleSide,
    });
    return { barkMaterial: scribedBark, foliageMaterial: scribedFol };
  }

  if (q.viewportMode === 'albedo') {
    const albBark = new THREE.MeshBasicMaterial({
      map: getBarkTextures(p.barkType || 'fissured', q.textureQuality, maxAnisotropy, p.colorTrunk, p.colorAccent).map,
      vertexColors: true,
      side: THREE.DoubleSide,
    });
    const folTex = p.customLeaf && p.representationStyle === 'botanical_leaves'
      ? getCustomLeafTextures(p.customLeaf, maxAnisotropy)
      : getFoliageTextures(q.textureQuality, maxAnisotropy);
    const albFol = new THREE.MeshBasicMaterial({
      map: folTex.map,
      vertexColors: true,
      transparent: isTranslucentCanopy,
      opacity: effectiveOpacity,
      side: THREE.DoubleSide,
    });
    return { barkMaterial: albBark, foliageMaterial: albFol };
  }

  if (q.viewportMode === 'ao') {
    const aoMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      vertexColors: true,
      side: THREE.DoubleSide,
    });
    return { barkMaterial: aoMat, foliageMaterial: aoMat.clone() };
  }

  if (q.viewportMode === 'subsurface') {
    const sssBark = new THREE.MeshBasicMaterial({
      color: '#1a2430',
      side: THREE.FrontSide,
    });
    const sssFol = new THREE.MeshBasicMaterial({
      color: '#a3e635',
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
    });
    return { barkMaterial: sssBark, foliageMaterial: sssFol };
  }`;

code = code.slice(0, endBrace + 1) + speedTreeModes + code.slice(endBrace + 1);
fs.writeFileSync(p, code, 'utf-8');
console.log('SUCCESSFULLY_INJECTED_INTO_TREE_GENERATOR');
