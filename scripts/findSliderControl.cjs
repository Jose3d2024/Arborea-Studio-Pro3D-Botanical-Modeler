const fs = require('fs');
const filePath = 'C:/Users/josei/antigravity/Arborea-Studio-Pro-—-3D-Botanical-Modeler/src/App.tsx';
const content = fs.readFileSync(filePath, 'utf8');
const lines = content.split('\n');
for (let i = 0; i < lines.length; i++) {
  if (lines[i].includes('function SliderControl') || lines[i].includes('const SliderControl =')) {
    console.log(`SliderControl defined at line ${i+1}: ${lines[i]}`);
    break;
  }
}
