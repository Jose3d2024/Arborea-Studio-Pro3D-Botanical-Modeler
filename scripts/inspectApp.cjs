const fs = require('fs');
const filePath = 'C:/Users/josei/antigravity/Arborea-Studio-Pro-—-3D-Botanical-Modeler/src/App.tsx';
const content = fs.readFileSync(filePath, 'utf8');
const lines = content.split('\n');

for (let i = 0; i < lines.length; i++) {
  if (lines[i].includes('export default function App') || lines[i].includes('export function App') || lines[i].includes('function App(')) {
    console.log(`Found App at line ${i+1}: ${lines[i]}`);
    for (let j = i; j < i + 40; j++) {
      console.log(`${j+1}: ${lines[j]}`);
    }
    break;
  }
}
