const fs = require('fs');
const filePath = 'C:/Users/josei/antigravity/Arborea-Studio-Pro-—-3D-Botanical-Modeler/src/App.tsx';
const content = fs.readFileSync(filePath, 'utf8');
const lines = content.split('\n');
for (let i = 0; i < lines.length; i++) {
  if (lines[i].includes('SliderControl')) {
    console.log(`Line ${i+1}: ${lines[i]}`);
    if (i < 300) {
      // imports or definitions early on
    }
  }
}
