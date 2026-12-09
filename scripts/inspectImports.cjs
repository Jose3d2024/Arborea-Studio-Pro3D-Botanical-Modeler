const fs = require('fs');
const filePath = 'C:/Users/josei/antigravity/Arborea-Studio-Pro-—-3D-Botanical-Modeler/src/App.tsx';
const content = fs.readFileSync(filePath, 'utf8');
const lines = content.split('\n');
console.log(lines.slice(0, 100).join('\n'));
