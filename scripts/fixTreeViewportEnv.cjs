const fs = require('fs');
const filePath = 'C:/Users/josei/antigravity/Arborea-Studio-Pro-—-3D-Botanical-Modeler/src/components/TreeViewport.tsx';
let code = fs.readFileSync(filePath, 'utf8');

// Replace faulty createProceduralBotanicalEnvironment
const faultyHelper = /export function createProceduralBotanicalEnvironment\([\s\S]*?return renderTarget\.texture;\s*\}/;

const cleanHelper = `export function createProceduralBotanicalEnvironment(
  renderer: THREE.WebGLRenderer,
  skyHex = '#9ec5e8',
  groundHex = '#5c6642',
  sunHex = '#fff3db'
): THREE.Texture {
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  pmremGenerator.compileEquirectangularShader();

  const envScene = new THREE.Scene();

  const skyUpper = new THREE.Mesh(
    new THREE.SphereGeometry(60, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.5),
    new THREE.MeshBasicMaterial({ color: skyHex, side: THREE.BackSide })
  );
  const groundLower = new THREE.Mesh(
    new THREE.SphereGeometry(60, 32, 16, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5),
    new THREE.MeshBasicMaterial({ color: groundHex, side: THREE.BackSide })
  );
  const sunDisc = new THREE.Mesh(
    new THREE.SphereGeometry(4.5, 16, 16),
    new THREE.MeshBasicMaterial({ color: sunHex })
  );
  sunDisc.position.set(30, 34, 30);

  envScene.add(skyUpper);
  envScene.add(groundLower);
  envScene.add(sunDisc);

  const renderTarget = pmremGenerator.fromScene(envScene, 0.04);

  skyUpper.geometry.dispose();
  (skyUpper.material as THREE.Material).dispose();
  groundLower.geometry.dispose();
  (groundLower.material as THREE.Material).dispose();
  sunDisc.geometry.dispose();
  (sunDisc.material as THREE.Material).dispose();
  pmremGenerator.dispose();

  return renderTarget.texture;
}`;

if (!faultyHelper.test(code)) {
  console.error('faultyHelper not found!');
  process.exit(1);
}
code = code.replace(faultyHelper, cleanHelper);

// Now replace lines 700-705 with clean procedural env call in mount effect
const oldRoomEnv = `const pmremGenerator = new THREE.PMREMGenerator(renderer);
      const envRT = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
      scene.environment = envRT.texture;
      scene.environmentIntensity = 0.38;
      defaultRoomEnvTexRef.current = envRT.texture;
      pmremGenerator.dispose();`;

const newProcEnv = `const defaultProceduralEnvTex = createProceduralBotanicalEnvironment(
        renderer,
        '#9ec5e8',
        '#5c6642',
        '#fff3db'
      );
      scene.environment = defaultProceduralEnvTex;
      scene.environmentIntensity = 0.95;
      defaultRoomEnvTexRef.current = defaultProceduralEnvTex;
      lastEnvPresetRef.current = 'studio_day';`;

const oldRoomEnvCRLF = oldRoomEnv.replace(/\n/g, '\r\n');
const newProcEnvCRLF = newProcEnv.replace(/\n/g, '\r\n');

if (code.includes(oldRoomEnvCRLF)) {
  code = code.replace(oldRoomEnvCRLF, newProcEnvCRLF);
} else if (code.includes(oldRoomEnv)) {
  code = code.replace(oldRoomEnv, newProcEnv);
} else {
  console.warn('oldRoomEnv not found directly, checking regex');
  code = code.replace(/const pmremGenerator = new THREE\.PMREMGenerator\(renderer\);[\s\S]*?pmremGenerator\.dispose\(\);/, newProcEnv);
}

fs.writeFileSync(filePath, code, 'utf8');
console.log('SUCCESS: createProceduralBotanicalEnvironment cleanly replaced and wired!');
