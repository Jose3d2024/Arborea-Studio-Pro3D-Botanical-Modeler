const fs = require('fs');
const filePath = 'C:/Users/josei/antigravity/Arborea-Studio-Pro-—-3D-Botanical-Modeler/src/App.tsx';
const content = fs.readFileSync(filePath, 'utf8');
const lines = content.split('\n');
console.log('Line 2640 to 2648:');
for (let i = 2640; i < 2648; i++) {
  console.log(`${i+1}: ${lines[i]}`);
}
console.log('Line 3050 to 3060:');
for (let i = 3048; i < 3060; i++) {
  console.log(`${i+1}: ${lines[i]}`);
}
