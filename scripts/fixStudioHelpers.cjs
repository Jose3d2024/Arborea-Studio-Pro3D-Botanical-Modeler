const fs = require('fs');
const filePath = 'C:/Users/josei/antigravity/Arborea-Studio-Pro-—-3D-Botanical-Modeler/src/components/CustomBarkShaderStudio.tsx';
let code = fs.readFileSync(filePath, 'utf8');

const target = "const LOCAL_STORAGE_KEY = 'arborea_custom_bark_shaders_v1';";

const helperCode = `const LOCAL_STORAGE_KEY = 'arborea_custom_bark_shaders_v1';

const CURATED_BARK_PRESET_DEFAULTS: Record<
  BarkType,
  {
    colorTrunk: string;
    colorSecondary: string;
    roughness: number;
    relief: number;
    patternScale: number;
  }
> = {
  birch_lenticels: { colorTrunk: '#f1f5f9', colorSecondary: '#1e293b', roughness: 0.65, relief: 0.85, patternScale: 1.2 },
  amber_peeling_bark: { colorTrunk: '#9a3412', colorSecondary: '#ea580c', roughness: 0.38, relief: 0.90, patternScale: 1.3 },
  paperbark_melaleuca: { colorTrunk: '#e2e8f0', colorSecondary: '#38bdf8', roughness: 0.58, relief: 1.05, patternScale: 1.25 },
  exfoliating_plates: { colorTrunk: '#78716c', colorSecondary: '#ca8a04', roughness: 0.68, relief: 1.15, patternScale: 1.35 },
  bungeana_white_camouflage: { colorTrunk: '#d6d3d1', colorSecondary: '#65a30d', roughness: 0.62, relief: 1.00, patternScale: 1.4 },
  plated_conifer: { colorTrunk: '#573318', colorSecondary: '#291709', roughness: 0.88, relief: 1.35, patternScale: 1.5 },
  orange_fissure_pine: { colorTrunk: '#422006', colorSecondary: '#f97316', roughness: 0.82, relief: 1.45, patternScale: 1.4 },
  deep_fissured: { colorTrunk: '#3b2518', colorSecondary: '#1c100a', roughness: 0.92, relief: 1.55, patternScale: 1.6 },
  ancient_crag_oak: { colorTrunk: '#44372c', colorSecondary: '#1e293b', roughness: 0.90, relief: 1.60, patternScale: 1.5 },
  stringybark_cedar: { colorTrunk: '#6e472e', colorSecondary: '#3d2414', roughness: 0.78, relief: 1.25, patternScale: 1.4 },
  twisted_juniper_fibers: { colorTrunk: '#5a3d28', colorSecondary: '#2d1c10', roughness: 0.80, relief: 1.30, patternScale: 1.5 },
  smooth_beech_lichen: { colorTrunk: '#8c8075', colorSecondary: '#eab308', roughness: 0.42, relief: 0.95, patternScale: 1.35 },
  lichen_crust_stone: { colorTrunk: '#52525b', colorSecondary: '#84cc16', roughness: 0.72, relief: 1.20, patternScale: 1.4 },
  eucalyptus_rainbow: { colorTrunk: '#22c55e', colorSecondary: '#f97316', roughness: 0.45, relief: 0.80, patternScale: 1.3 },
  mossy_deadwood: { colorTrunk: '#332920', colorSecondary: '#65a30d', roughness: 0.88, relief: 1.35, patternScale: 1.45 },
  ceiba_spiny_bark: { colorTrunk: '#4d7c0f', colorSecondary: '#3f6212', roughness: 0.65, relief: 1.40, patternScale: 1.2 },
  smooth_ash: { colorTrunk: '#a1a1aa', colorSecondary: '#71717a', roughness: 0.48, relief: 0.75, patternScale: 1.1 },
  palm_ringed_bark: { colorTrunk: '#785d47', colorSecondary: '#4a3525', roughness: 0.85, relief: 1.25, patternScale: 1.3 },
  bamboo_culm: { colorTrunk: '#84cc16', colorSecondary: '#65a30d', roughness: 0.32, relief: 0.65, patternScale: 1.0 },
  cactus_ribs: { colorTrunk: '#166534', colorSecondary: '#15803d', roughness: 0.52, relief: 1.50, patternScale: 1.2 },
  scifi_biolum_veins: { colorTrunk: '#0f172a', colorSecondary: '#38bdf8', roughness: 0.55, relief: 1.20, patternScale: 1.3 },
  volcanic_magma_crust: { colorTrunk: '#18181b', colorSecondary: '#ef4444', roughness: 0.92, relief: 1.65, patternScale: 1.5 },
};

function buildOrganicTrunkGeometry(): THREE.BufferGeometry {
  const geom = new THREE.CylinderGeometry(0.55, 0.72, 2.8, 128, 96, false);
  const pos = geom.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const angle = Math.atan2(z, x);
    const radius = Math.hypot(x, z);

    // Costillas longitudinales botánicas suaves (fluting natural de corteza)
    const ribs =
      Math.sin(angle * 5.0 + y * 0.8) * 0.035 +
      Math.sin(angle * 9.0 - y * 1.5) * 0.018 +
      Math.cos(angle * 14.0 + y * 2.2) * 0.008;

    // Ensanchamiento basal suave tipo contrafuerte
    const flare = y < -0.8 ? Math.pow((-y - 0.8) / 0.6, 2.0) * 0.08 : 0;

    const newR = radius + ribs + flare;
    pos.setX(i, Math.cos(angle) * newR);
    pos.setZ(i, Math.sin(angle) * newR);
  }
  geom.computeVertexNormals();
  return geom;
}`;

code = code.replace(target, helperCode);
fs.writeFileSync(filePath, code, 'utf8');
console.log('SUCCESS: CURATED_BARK_PRESET_DEFAULTS and buildOrganicTrunkGeometry inserted!');
