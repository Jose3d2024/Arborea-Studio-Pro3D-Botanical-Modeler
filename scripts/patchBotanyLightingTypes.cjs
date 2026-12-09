const fs = require('fs');
const filePath = 'C:/Users/josei/antigravity/Arborea-Studio-Pro-—-3D-Botanical-Modeler/src/types/botany.ts';
let code = fs.readFileSync(filePath, 'utf8');

const target = 'export interface QualitySettings {';

const insertBlock = `export interface StudioLightingConfig {
  preset: 'studio_day' | 'golden_hour' | 'misty_forest' | 'overcast_soft';
  sunIntensity: number; // 0.5 .. 4.0 (default: 2.4)
  sunElevationDeg: number; // 10 .. 85° (default: 48°)
  sunAzimuthDeg: number; // 0 .. 360° (default: 42°)
  fillBounceIntensity: number; // 0.2 .. 2.2 (default: 1.15 — levanta sombras bajo la copa)
  exposure: number; // 0.6 .. 1.8 (default: 1.15)
}

export const STUDIO_LIGHTING_PRESETS: Record<
  StudioLightingConfig['preset'],
  {
    name: string;
    icon: string;
    desc: string;
    config: StudioLightingConfig;
    skyHex: string;
    groundHex: string;
    sunHex: string;
    rimHex: string;
  }
> = {
  studio_day: {
    name: 'Día Claro',
    icon: '☀️',
    desc: 'Sol cálido 2.4, cielo azul + rebote hierba 1.15, exposición 1.15',
    config: {
      preset: 'studio_day',
      sunIntensity: 2.4,
      sunElevationDeg: 48,
      sunAzimuthDeg: 42,
      fillBounceIntensity: 1.15,
      exposure: 1.15,
    },
    skyHex: '#cfe6ff',
    groundHex: '#6e6448',
    sunHex: '#fff3db',
    rimHex: '#b8dcff',
  },
  golden_hour: {
    name: 'Hora Dorada',
    icon: '🌅',
    desc: 'Sol rasante 18° naranja dorado (#ffae52), rebote cálido 1.0, exposición 1.22',
    config: {
      preset: 'golden_hour',
      sunIntensity: 2.8,
      sunElevationDeg: 18,
      sunAzimuthDeg: 65,
      fillBounceIntensity: 1.0,
      exposure: 1.22,
    },
    skyHex: '#ffd8a8',
    groundHex: '#8c5836',
    sunHex: '#ffae52',
    rimHex: '#ffc078',
  },
  misty_forest: {
    name: 'Bosque Brumoso',
    icon: '🌫️',
    desc: 'Luz difusa alta (fill: 1.55), sol suave 1.4, niebla atmosférica sutil',
    config: {
      preset: 'misty_forest',
      sunIntensity: 1.4,
      sunElevationDeg: 55,
      sunAzimuthDeg: 30,
      fillBounceIntensity: 1.55,
      exposure: 1.18,
    },
    skyHex: '#d4e5f7',
    groundHex: '#4d5940',
    sunHex: '#e8f0fe',
    rimHex: '#c0d6ec',
  },
  overcast_soft: {
    name: 'Nublado / Estudio PBR',
    icon: '☁️',
    desc: 'Luz envolvente neutra ideal para inspeccionar texturas y normales sin sombras duras',
    config: {
      preset: 'overcast_soft',
      sunIntensity: 1.2,
      sunElevationDeg: 75,
      sunAzimuthDeg: 45,
      fillBounceIntensity: 1.65,
      exposure: 1.10,
    },
    skyHex: '#e2e8f0',
    groundHex: '#64748b',
    sunHex: '#ffffff',
    rimHex: '#cbd5e1',
  },
};

export interface QualitySettings {
  lightingConfig?: StudioLightingConfig;`;

if (!code.includes(target)) {
  console.error('Target not found in botany.ts');
  process.exit(1);
}

code = code.replace(target, insertBlock);
fs.writeFileSync(filePath, code, 'utf8');
console.log('SUCCESS: StudioLightingConfig added to botany.ts');
