import fs from 'fs';
let code = fs.readFileSync('src/components/CustomBarkShaderStudio.tsx', 'utf8');

const target = `            setCustomPackMeta({ id: pack.id, name: pack.name });
            setSelectedBark(customKey as any);`;

const repl = `            setCustomPackMeta({ id: pack.id, name: pack.name });
            setSelectedBark(customKey as any);
            setEmissive(0);`;

const targetCRLF = target.replace(/\n/g, '\r\n');
const replCRLF = repl.replace(/\n/g, '\r\n');

if (code.includes(targetCRLF)) {
  code = code.replace(targetCRLF, replCRLF);
} else if (code.includes(target)) {
  code = code.replace(target, repl);
}

// And in the material update:
code = code.replace(
  'currentMaterialRef.current.color.setHex(0xffffff);',
  'currentMaterialRef.current.color.setHex(0xffffff);\n              currentMaterialRef.current.emissive.setHex(0x000000);\n              currentMaterialRef.current.emissiveIntensity = 0;'
);

fs.writeFileSync('src/components/CustomBarkShaderStudio.tsx', code, 'utf8');
console.log('CustomBarkShaderStudio updated!');
