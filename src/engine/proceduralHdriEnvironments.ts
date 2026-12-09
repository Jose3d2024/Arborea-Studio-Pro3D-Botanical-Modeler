import * as THREE from 'three';
import { EcosystemBaseType, HdriEnvironmentId } from '../types/botany';

export interface HdriEnvironmentMeta {
  id: HdriEnvironmentId;
  label: string;
  short: string;
  icon: string;
  category: 'studio' | 'forest' | 'desert' | 'mountains' | 'underwater';
  description: string;
  skyTop: string;
  skyHorizon: string;
  groundHex: string;
  fogHex: string;
  fogDensity: number;
  sunHex: string;
  hemiSkyHex: string;
  hemiGroundHex: string;
  recommendedBase: EcosystemBaseType;
  previewGradient: string;
}

export const HDRI_ENVIRONMENT_ORDER: HdriEnvironmentId[] = [
  'none',
  'temperate_forest',
  'misty_rainforest',
  'golden_desert',
  'red_canyon',
  'alpine_mountains',
  'sunset_mountains',
  'coral_seabed',
  'abyssal_ocean',
];

export const HDRI_ENVIRONMENT_META: Record<HdriEnvironmentId, HdriEnvironmentMeta> = {
  none: {
    id: 'none',
    label: 'Color Sólido de Estudio',
    short: 'Estudio Sólido',
    icon: '🎨',
    category: 'studio',
    description: 'Fondo de color sólido personalizable con iluminación neutra de estudio.',
    skyTop: '#0c131d',
    skyHorizon: '#101824',
    groundHex: '#101824',
    fogHex: '#0c131d',
    fogDensity: 0.014,
    sunHex: '#fffbeb',
    hemiSkyHex: '#bae6fd',
    hemiGroundHex: '#1e293b',
    recommendedBase: 'auto',
    previewGradient: 'linear-gradient(180deg, #0c131d 0%, #162234 55%, #0e1724 100%)',
  },
  temperate_forest: {
    id: 'temperate_forest',
    label: 'Bosque Templado Soleado (HDRI 360°)',
    short: 'Bosque Frondoso',
    icon: '🌲',
    category: 'forest',
    description: 'Claro soleado entre hayas, robles y abetos con rayos de sol filtrados y sotobosque musgoso.',
    skyTop: '#2b5e8c',
    skyHorizon: '#a8d5ba',
    groundHex: '#25391e',
    fogHex: '#698f72',
    fogDensity: 0.0085,
    sunHex: '#fff3c4',
    hemiSkyHex: '#b8e4c9',
    hemiGroundHex: '#2b3e22',
    recommendedBase: 'temperate_forest',
    previewGradient: 'linear-gradient(180deg, #2b5e8c 0%, #99cfa8 50%, #2d4c24 62%, #1d2f18 100%)',
  },
  misty_rainforest: {
    id: 'misty_rainforest',
    label: 'Selva / Bosque Nuboso (HDRI 360°)',
    short: 'Bosque Nuboso',
    icon: '🌿',
    category: 'forest',
    description: 'Dosel tropical húmedo envuelto en bruma esmeralda con haces de luz cenital y helechos.',
    skyTop: '#1d4d4f',
    skyHorizon: '#7ab8a8',
    groundHex: '#142b23',
    fogHex: '#4f8074',
    fogDensity: 0.011,
    sunHex: '#e6fffa',
    hemiSkyHex: '#8be0cb',
    hemiGroundHex: '#173026',
    recommendedBase: 'mossy_forest_floor',
    previewGradient: 'linear-gradient(180deg, #1d4d4f 0%, #7ab8a8 52%, #1e4234 64%, #10241c 100%)',
  },
  golden_desert: {
    id: 'golden_desert',
    label: 'Desierto de Dunas Doradas (HDRI 360°)',
    short: 'Desierto Dunas',
    icon: '🏜️',
    category: 'desert',
    description: 'Horizonte abierto de dunas saharianas cálidas bajo sol dorado y cielo despejado.',
    skyTop: '#2b6cb0',
    skyHorizon: '#fbd38d',
    groundHex: '#c08446',
    fogHex: '#d6a66c',
    fogDensity: 0.0065,
    sunHex: '#fff5d6',
    hemiSkyHex: '#fde6b8',
    hemiGroundHex: '#9c6334',
    recommendedBase: 'desert_dunes',
    previewGradient: 'linear-gradient(180deg, #2b6cb0 0%, #fbd38d 52%, #d6944e 62%, #8c5326 100%)',
  },
  red_canyon: {
    id: 'red_canyon',
    label: 'Desierto Rojo y Mesetas (HDRI 360°)',
    short: 'Cañón Rojo',
    icon: '🪨',
    category: 'desert',
    description: 'Cañones y mesetas de arenisca rojiza al atardecer con reflejos cobrizos cálidos.',
    skyTop: '#3b234a',
    skyHorizon: '#f69363',
    groundHex: '#7d3422',
    fogHex: '#b85c3c',
    fogDensity: 0.0075,
    sunHex: '#ffcca8',
    hemiSkyHex: '#f8a978',
    hemiGroundHex: '#632719',
    recommendedBase: 'desert_dunes',
    previewGradient: 'linear-gradient(180deg, #3b234a 0%, #f69363 50%, #9e3f27 62%, #592014 100%)',
  },
  alpine_mountains: {
    id: 'alpine_mountains',
    label: 'Cordillera y Montañas Alpinas (HDRI 360°)',
    short: 'Montañas Alpinas',
    icon: '🏔️',
    category: 'mountains',
    description: 'Cumbres nevadas de granito de alta montaña, cielo azul limpio y bruma de valle.',
    skyTop: '#16427a',
    skyHorizon: '#bae6fd',
    groundHex: '#334155',
    fogHex: '#8db4d4',
    fogDensity: 0.006,
    sunHex: '#ffffff',
    hemiSkyHex: '#cde9ff',
    hemiGroundHex: '#3b4a5e',
    recommendedBase: 'alpine_granite',
    previewGradient: 'linear-gradient(180deg, #16427a 0%, #bae6fd 48%, #64748b 60%, #273240 100%)',
  },
  sunset_mountains: {
    id: 'sunset_mountains',
    label: 'Cumbres al Atardecer Boreal (HDRI 360°)',
    short: 'Montañas Ocaso',
    icon: '🌄',
    category: 'mountains',
    description: 'Picos montañosos bañados en luz púrpura y ámbar crepuscular con niebla baja.',
    skyTop: '#1d1b38',
    skyHorizon: '#f59e7a',
    groundHex: '#262336',
    fogHex: '#7a596e',
    fogDensity: 0.0075,
    sunHex: '#ffd1a6',
    hemiSkyHex: '#f2a88d',
    hemiGroundHex: '#2b2438',
    recommendedBase: 'alpine_granite',
    previewGradient: 'linear-gradient(180deg, #1d1b38 0%, #f59e7a 50%, #4b3b54 62%, #1e1826 100%)',
  },
  coral_seabed: {
    id: 'coral_seabed',
    label: 'Fondo del Mar y Arrecife (HDRI 360°)',
    short: 'Fondo del Mar',
    icon: '🌊',
    category: 'underwater',
    description: 'Entorno submarino 360° con cáusticas solares en la superficie, agua turquesa y lecho arenoso.',
    skyTop: '#38bdf8',
    skyHorizon: '#065f73',
    groundHex: '#154e59',
    fogHex: '#074e61',
    fogDensity: 0.013,
    sunHex: '#7dd3fc',
    hemiSkyHex: '#67e8f9',
    hemiGroundHex: '#0c3b47',
    recommendedBase: 'aquatic_reef_seabed',
    previewGradient: 'linear-gradient(180deg, #38bdf8 0%, #08677d 52%, #0a4654 68%, #072c36 100%)',
  },
  abyssal_ocean: {
    id: 'abyssal_ocean',
    label: 'Fosa Abisal Bioluminiscente (HDRI 360°)',
    short: 'Abismo Marino',
    icon: '🪼',
    category: 'underwater',
    description: 'Profundidad oceánica azul cobalto con destellos bioluminiscentes y relieves volcánicos.',
    skyTop: '#0d3b66',
    skyHorizon: '#05192d',
    groundHex: '#030d18',
    fogHex: '#05182b',
    fogDensity: 0.014,
    sunHex: '#38bdf8',
    hemiSkyHex: '#22d3ee',
    hemiGroundHex: '#061326',
    recommendedBase: 'aquatic_reef_seabed',
    previewGradient: 'linear-gradient(180deg, #0d3b66 0%, #062038 52%, #041221 100%)',
  },
};

interface CachedHdriEntry {
  backgroundTex: THREE.CanvasTexture;
  envMapRT: THREE.WebGLRenderTarget;
}

const HDRI_CACHE = new Map<HdriEnvironmentId, CachedHdriEntry>();

/**
 * Periodic seamless height function over angle theta in [0, 2*PI].
 */
function periodicRidge(theta: number, seedOffset: number, sharpness = 1.0): number {
  const s1 = Math.sin(theta * 2 + seedOffset * 1.3);
  const s2 = Math.sin(theta * 5 - seedOffset * 2.1) * 0.48;
  const s3 = Math.cos(theta * 9 + seedOffset * 3.7) * 0.24;
  const s4 = Math.sin(theta * 17 + seedOffset * 5.3) * 0.12;
  const s5 = Math.cos(theta * 31 - seedOffset * 7.9) * 0.06;
  const raw = (s1 + s2 + s3 + s4 + s5) * 0.5 + 0.5;
  return Math.pow(Math.max(0.01, Math.min(1, raw)), sharpness);
}

function drawSunAndGodRays(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  sunU: number,
  sunV: number,
  sunColor: string,
  haloColor: string,
  rayOpacity: number,
  rayCount: number
) {
  const sx = sunU * w;
  const sy = sunV * h;

  // Outer atmospheric halo
  const halo = ctx.createRadialGradient(sx, sy, 4, sx, sy, w * 0.28);
  halo.addColorStop(0, sunColor);
  halo.addColorStop(0.18, haloColor);
  halo.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, w, h);

  // Volumetric sun shafts
  if (rayOpacity > 0.005) {
    ctx.save();
    for (let i = 0; i < rayCount; i++) {
      const angle = (i / rayCount) * Math.PI - Math.PI * 0.05;
      if (Math.sin(angle) < 0.05) continue;
      const spread = 0.025 + (i % 3) * 0.012;
      const len = h * 0.65;
      const grad = ctx.createLinearGradient(sx, sy, sx + Math.cos(angle) * len, sy + Math.sin(angle) * len);
      grad.addColorStop(0, `rgba(255, 250, 220, ${rayOpacity})`);
      grad.addColorStop(1, 'rgba(255, 250, 220, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + Math.cos(angle - spread) * len, sy + Math.sin(angle - spread) * len);
      ctx.lineTo(sx + Math.cos(angle + spread) * len, sy + Math.sin(angle + spread) * len);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // Bright HDR solar core
  const core = ctx.createRadialGradient(sx, sy, 1, sx, sy, w * 0.024);
  core.addColorStop(0, '#ffffff');
  core.addColorStop(0.5, sunColor);
  core.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(sx, sy, w * 0.026, 0, Math.PI * 2);
  ctx.fill();
}

function drawForestPanorama(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  isMistyRainforest: boolean
) {
  const horizonY = h * 0.52;

  // 1. Sky dome gradient
  const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
  if (isMistyRainforest) {
    skyGrad.addColorStop(0, '#133a3d');
    skyGrad.addColorStop(0.45, '#35746c');
    skyGrad.addColorStop(1, '#9cd4c3');
  } else {
    skyGrad.addColorStop(0, '#1e4d7b');
    skyGrad.addColorStop(0.5, '#5994b3');
    skyGrad.addColorStop(1, '#c7e8c9');
  }
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, w, horizonY + 8);

  // 2. Ground understory gradient
  const groundGrad = ctx.createLinearGradient(0, horizonY, 0, h);
  if (isMistyRainforest) {
    groundGrad.addColorStop(0, '#2c5949');
    groundGrad.addColorStop(0.28, '#19382c');
    groundGrad.addColorStop(1, '#0b1c15');
  } else {
    groundGrad.addColorStop(0, '#3d5e2e');
    groundGrad.addColorStop(0.3, '#28401e');
    groundGrad.addColorStop(1, '#14210f');
  }
  ctx.fillStyle = groundGrad;
  ctx.fillRect(0, horizonY, w, h - horizonY);

  // 3. Sun & filtered canopy light rays
  drawSunAndGodRays(
    ctx,
    w,
    h,
    0.32,
    0.26,
    isMistyRainforest ? '#e6fff7' : '#fff6cc',
    isMistyRainforest ? 'rgba(139, 224, 203, 0.42)' : 'rgba(255, 236, 168, 0.45)',
    isMistyRainforest ? 0.14 : 0.11,
    14
  );

  // 4. Three seamless 360° layers of distant-to-near forest canopy & tree silhouettes
  const layers = isMistyRainforest
    ? [
        { baseH: h * 0.14, amp: h * 0.08, colTop: '#3e7366', colBot: '#295247', seed: 1.2, freq: 18 },
        { baseH: h * 0.19, amp: h * 0.11, colTop: '#295948', colBot: '#183b2e', seed: 3.4, freq: 28 },
        { baseH: h * 0.24, amp: h * 0.13, colTop: '#1b4031', colBot: '#11291f', seed: 6.1, freq: 42 },
      ]
    : [
        { baseH: h * 0.12, amp: h * 0.07, colTop: '#568567', colBot: '#3b6148', seed: 1.5, freq: 16 },
        { baseH: h * 0.17, amp: h * 0.09, colTop: '#3b6938', colBot: '#254723', seed: 4.1, freq: 26 },
        { baseH: h * 0.22, amp: h * 0.12, colTop: '#284d22', colBot: '#183015', seed: 7.3, freq: 38 },
      ];

  layers.forEach((layer, lIdx) => {
    const lg = ctx.createLinearGradient(0, horizonY - layer.baseH - layer.amp, 0, horizonY + 22);
    lg.addColorStop(0, layer.colTop);
    lg.addColorStop(1, layer.colBot);
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.moveTo(0, horizonY + 20);
    const steps = 320;
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const theta = u * Math.PI * 2;
      const crown = periodicRidge(theta, layer.seed, 1.15);
      const spire = Math.abs(Math.sin(theta * layer.freq + layer.seed)) * 0.34;
      const y = horizonY - (layer.baseH * 0.45 + (crown * 0.72 + spire * 0.28) * layer.amp);
      ctx.lineTo(u * w, y);
    }
    ctx.lineTo(w, horizonY + 20);
    ctx.closePath();
    ctx.fill();

    // Subtle vertical tree trunks in the foreground forest ring
    if (lIdx === 2) {
      ctx.fillStyle = isMistyRainforest ? 'rgba(15, 34, 27, 0.55)' : 'rgba(32, 26, 18, 0.5)';
      const trunkCount = 36;
      for (let t = 0; t < trunkCount; t++) {
        const u = ((t + 0.35 * Math.sin(t * 4.7)) / trunkCount) % 1;
        const tx = u * w;
        const tw = 2 + (t % 3) * 1.5;
        const th = h * (0.14 + (t % 5) * 0.025);
        ctx.fillRect(tx, horizonY - th * 0.7, tw, th);
      }
    }

    // Atmospheric mist band between forest layers
    const mist = ctx.createLinearGradient(0, horizonY - 28, 0, horizonY + 24);
    mist.addColorStop(0, 'rgba(255,255,255,0)');
    mist.addColorStop(
      0.5,
      isMistyRainforest ? 'rgba(165, 224, 208, 0.26)' : 'rgba(195, 232, 198, 0.16)'
    );
    mist.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = mist;
    ctx.fillRect(0, horizonY - 28, w, 52);
  });

  // 5. Dappled mossy forest floor patches in lower hemisphere
  for (let i = 0; i < 65; i++) {
    const px = ((i * 173.3) % w);
    const py = horizonY + 14 + ((i * 97.1) % (h - horizonY - 24));
    const rx = 24 + (i % 5) * 16;
    const ry = 6 + (i % 4) * 4;
    ctx.fillStyle =
      i % 2 === 0
        ? isMistyRainforest
          ? 'rgba(72, 148, 118, 0.14)'
          : 'rgba(122, 178, 78, 0.15)'
        : 'rgba(16, 30, 18, 0.18)';
    ctx.beginPath();
    ctx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawDesertPanorama(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  isRedCanyon: boolean
) {
  const horizonY = h * 0.52;

  // 1. Sky gradient
  const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
  if (isRedCanyon) {
    skyGrad.addColorStop(0, '#2c1a3b');
    skyGrad.addColorStop(0.45, '#9c4544');
    skyGrad.addColorStop(0.82, '#eb8657');
    skyGrad.addColorStop(1, '#fbd09e');
  } else {
    skyGrad.addColorStop(0, '#1e5799');
    skyGrad.addColorStop(0.5, '#6ba3c7');
    skyGrad.addColorStop(0.85, '#f2cf94');
    skyGrad.addColorStop(1, '#fde6b8');
  }
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, w, horizonY + 6);

  // 2. Desert ground hemisphere
  const groundGrad = ctx.createLinearGradient(0, horizonY, 0, h);
  if (isRedCanyon) {
    groundGrad.addColorStop(0, '#b55336');
    groundGrad.addColorStop(0.4, '#85351f');
    groundGrad.addColorStop(1, '#471b10');
  } else {
    groundGrad.addColorStop(0, '#dead6a');
    groundGrad.addColorStop(0.4, '#b87f3d');
    groundGrad.addColorStop(1, '#6e451b');
  }
  ctx.fillStyle = groundGrad;
  ctx.fillRect(0, horizonY, w, h - horizonY);

  // 3. Desert sun
  drawSunAndGodRays(
    ctx,
    w,
    h,
    0.24,
    isRedCanyon ? 0.36 : 0.24,
    isRedCanyon ? '#ffd5ad' : '#fff8dc',
    isRedCanyon ? 'rgba(246, 135, 85, 0.45)' : 'rgba(251, 211, 141, 0.45)',
    0.06,
    8
  );

  // 4. Seamless 360° dunes or flat-topped sandstone mesas/buttes
  const layers = isRedCanyon
    ? [
        { baseH: h * 0.08, amp: h * 0.09, colTop: '#c45b3f', colBot: '#8f3924', seed: 0.9, mesa: true },
        { baseH: h * 0.05, amp: h * 0.07, colTop: '#9e3e26', colBot: '#6e2817', seed: 2.8, mesa: true },
      ]
    : [
        { baseH: h * 0.05, amp: h * 0.06, colTop: '#e6b877', colBot: '#c78f4a', seed: 1.1, mesa: false },
        { baseH: h * 0.03, amp: h * 0.05, colTop: '#cf9653', colBot: '#a66f32', seed: 3.6, mesa: false },
      ];

  layers.forEach((layer) => {
    const lg = ctx.createLinearGradient(0, horizonY - layer.baseH - layer.amp, 0, horizonY + 18);
    lg.addColorStop(0, layer.colTop);
    lg.addColorStop(1, layer.colBot);
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.moveTo(0, horizonY + 18);
    const steps = 280;
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const theta = u * Math.PI * 2;
      let profile = periodicRidge(theta, layer.seed, layer.mesa ? 0.75 : 1.3);
      if (layer.mesa) {
        // Quantize/flatten peaks into tabular sandstone mesas & canyons
        profile = Math.min(0.82, Math.round(profile * 5.5) / 5.5);
      }
      const y = horizonY - (layer.baseH * 0.4 + profile * layer.amp);
      ctx.lineTo(u * w, y);
    }
    ctx.lineTo(w, horizonY + 18);
    ctx.closePath();
    ctx.fill();
  });

  // 5. Heat shimmer / dust horizon glow
  const haze = ctx.createLinearGradient(0, horizonY - 18, 0, horizonY + 24);
  haze.addColorStop(0, 'rgba(255,255,255,0)');
  haze.addColorStop(0.5, isRedCanyon ? 'rgba(246, 160, 114, 0.25)' : 'rgba(253, 230, 184, 0.28)');
  haze.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, horizonY - 18, w, 42);
}

function drawMountainsPanorama(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  isSunset: boolean
) {
  const horizonY = h * 0.53;

  // 1. Sky dome
  const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
  if (isSunset) {
    skyGrad.addColorStop(0, '#181630');
    skyGrad.addColorStop(0.45, '#593b63');
    skyGrad.addColorStop(0.8, '#d47366');
    skyGrad.addColorStop(1, '#f7ba86');
  } else {
    skyGrad.addColorStop(0, '#103566');
    skyGrad.addColorStop(0.5, '#3b79b8');
    skyGrad.addColorStop(1, '#cbe7fc');
  }
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, w, horizonY + 8);

  // 2. Alpine ground / valley floor
  const groundGrad = ctx.createLinearGradient(0, horizonY, 0, h);
  if (isSunset) {
    groundGrad.addColorStop(0, '#3d314a');
    groundGrad.addColorStop(0.35, '#251e30');
    groundGrad.addColorStop(1, '#120f1a');
  } else {
    groundGrad.addColorStop(0, '#4c6173');
    groundGrad.addColorStop(0.35, '#2f3e4d');
    groundGrad.addColorStop(1, '#19222b');
  }
  ctx.fillStyle = groundGrad;
  ctx.fillRect(0, horizonY, w, h - horizonY);

  // 3. Sun disk
  drawSunAndGodRays(
    ctx,
    w,
    h,
    0.72,
    isSunset ? 0.37 : 0.22,
    isSunset ? '#ffd6a8' : '#ffffff',
    isSunset ? 'rgba(245, 145, 115, 0.45)' : 'rgba(186, 230, 253, 0.42)',
    isSunset ? 0.09 : 0.05,
    10
  );

  // 4. Two seamless 360° mountain ranges with snow caps
  const ranges = isSunset
    ? [
        {
          baseH: h * 0.1,
          amp: h * 0.16,
          rockTop: '#8c6278',
          rockBot: '#46324d',
          snowHex: '#fad2b8',
          seed: 1.7,
        },
        {
          baseH: h * 0.06,
          amp: h * 0.12,
          rockTop: '#5c415c',
          rockBot: '#2e2236',
          snowHex: '#e09f87',
          seed: 4.5,
        },
      ]
    : [
        {
          baseH: h * 0.11,
          amp: h * 0.17,
          rockTop: '#7893ab',
          rockBot: '#465a6e',
          snowHex: '#f1f5f9',
          seed: 2.1,
        },
        {
          baseH: h * 0.06,
          amp: h * 0.12,
          rockTop: '#51677a',
          rockBot: '#2d3b47',
          snowHex: '#dbeafe',
          seed: 5.2,
        },
      ];

  ranges.forEach((rng, idx) => {
    const steps = 320;
    const pts: Array<{ x: number; y: number; ridge: number }> = [];
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const theta = u * Math.PI * 2;
      const r1 = periodicRidge(theta, rng.seed, 1.45);
      const crag = Math.abs(Math.sin(theta * 14 + rng.seed)) * 0.22;
      const ridge = Math.min(1, r1 * 0.84 + crag);
      const y = horizonY - (rng.baseH * 0.35 + ridge * rng.amp);
      pts.push({ x: u * w, y, ridge });
    }

    // Rock body
    const rg = ctx.createLinearGradient(0, horizonY - rng.baseH - rng.amp, 0, horizonY + 14);
    rg.addColorStop(0, rng.rockTop);
    rg.addColorStop(1, rng.rockBot);
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.moveTo(0, horizonY + 14);
    pts.forEach((p) => ctx.lineTo(p.x, p.y));
    ctx.lineTo(w, horizonY + 14);
    ctx.closePath();
    ctx.fill();

    // Snow line on high peaks
    ctx.fillStyle = rng.snowHex;
    ctx.beginPath();
    ctx.moveTo(0, horizonY);
    pts.forEach((p) => {
      const snowDepth = p.ridge > 0.52 ? (p.ridge - 0.52) * rng.amp * 0.55 : 0;
      ctx.lineTo(p.x, p.y + snowDepth);
    });
    for (let i = pts.length - 1; i >= 0; i--) {
      ctx.lineTo(pts[i].x, pts[i].y);
    }
    ctx.closePath();
    ctx.fill();

    if (idx === 0) {
      const valleyMist = ctx.createLinearGradient(0, horizonY - 26, 0, horizonY + 18);
      valleyMist.addColorStop(0, 'rgba(255,255,255,0)');
      valleyMist.addColorStop(
        0.5,
        isSunset ? 'rgba(242, 168, 141, 0.22)' : 'rgba(205, 233, 255, 0.25)'
      );
      valleyMist.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = valleyMist;
      ctx.fillRect(0, horizonY - 26, w, 44);
    }
  });
}

function drawUnderwaterPanorama(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  isAbyssal: boolean
) {
  const horizonY = h * 0.54;

  // 1. Underwater column gradient (surface caustic window at top -> deep ocean at horizon)
  const waterGrad = ctx.createLinearGradient(0, 0, 0, horizonY + 20);
  if (isAbyssal) {
    waterGrad.addColorStop(0, '#134e7a');
    waterGrad.addColorStop(0.35, '#092947');
    waterGrad.addColorStop(1, '#041224');
  } else {
    waterGrad.addColorStop(0, '#67e8f9');
    waterGrad.addColorStop(0.24, '#0ea5e9');
    waterGrad.addColorStop(0.65, '#07596e');
    waterGrad.addColorStop(1, '#063c49');
  }
  ctx.fillStyle = waterGrad;
  ctx.fillRect(0, 0, w, horizonY + 20);

  // 2. Benthic seabed gradient
  const bedGrad = ctx.createLinearGradient(0, horizonY, 0, h);
  if (isAbyssal) {
    bedGrad.addColorStop(0, '#051629');
    bedGrad.addColorStop(1, '#020812');
  } else {
    bedGrad.addColorStop(0, '#0d5463');
    bedGrad.addColorStop(0.45, '#0a3a45');
    bedGrad.addColorStop(1, '#062229');
  }
  ctx.fillStyle = bedGrad;
  ctx.fillRect(0, horizonY, w, h - horizonY);

  // 3. Descending underwater solar caustic light shafts across 360°
  const rayCount = isAbyssal ? 14 : 26;
  for (let i = 0; i < rayCount; i++) {
    const u = (i + 0.5) / rayCount;
    const topX = u * w;
    const tilt = Math.sin(u * Math.PI * 2) * 45;
    const rayW = 14 + (i % 4) * 10;
    const rayH = h * (isAbyssal ? 0.52 : 0.72);
    const rg = ctx.createLinearGradient(topX, 0, topX + tilt, rayH);
    rg.addColorStop(
      0,
      isAbyssal ? 'rgba(56, 189, 248, 0.14)' : 'rgba(165, 243, 252, 0.26)'
    );
    rg.addColorStop(
      0.5,
      isAbyssal ? 'rgba(34, 211, 238, 0.05)' : 'rgba(56, 189, 248, 0.11)'
    );
    rg.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.moveTo(topX - rayW * 0.4, 0);
    ctx.lineTo(topX + rayW * 0.4, 0);
    ctx.lineTo(topX + tilt + rayW * 1.4, rayH);
    ctx.lineTo(topX + tilt - rayW * 1.4, rayH);
    ctx.closePath();
    ctx.fill();
  }

  // 4. Distant 360° coral reef / seamount silhouettes
  const reefLayers = isAbyssal
    ? [
        { baseH: h * 0.09, amp: h * 0.11, col: '#071f36', seed: 1.9 },
        { baseH: h * 0.05, amp: h * 0.08, col: '#041221', seed: 4.4 },
      ]
    : [
        { baseH: h * 0.08, amp: h * 0.1, col: '#084b5c', seed: 1.4 },
        { baseH: h * 0.05, amp: h * 0.08, col: '#063542', seed: 3.9 },
      ];

  reefLayers.forEach((layer) => {
    ctx.fillStyle = layer.col;
    ctx.beginPath();
    ctx.moveTo(0, horizonY + 18);
    const steps = 260;
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const theta = u * Math.PI * 2;
      const ridge = periodicRidge(theta, layer.seed, 1.1);
      const coralHeads = Math.abs(Math.sin(theta * 22 + layer.seed)) * 0.25;
      const y = horizonY - (layer.baseH * 0.35 + (ridge * 0.78 + coralHeads * 0.22) * layer.amp);
      ctx.lineTo(u * w, y);
    }
    ctx.lineTo(w, horizonY + 18);
    ctx.closePath();
    ctx.fill();
  });

  // 5. Caustic web ripples or bioluminescent plankton motes
  const moteCount = isAbyssal ? 85 : 55;
  for (let i = 0; i < moteCount; i++) {
    const px = (i * 139.7) % w;
    const py = ((i * 83.3) % (h * 0.85)) + h * 0.08;
    const r = isAbyssal ? 1.5 + (i % 3) * 1.4 : 10 + (i % 5) * 8;
    if (isAbyssal) {
      ctx.fillStyle =
        i % 3 === 0
          ? 'rgba(34, 211, 238, 0.55)'
          : i % 3 === 1
          ? 'rgba(168, 85, 247, 0.45)'
          : 'rgba(52, 211, 153, 0.5)';
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    } else if (py > horizonY) {
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.14)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(px, py, r, r * 0.28, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

function buildEquirectangularHdriCanvas(id: HdriEnvironmentId): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  switch (id) {
    case 'temperate_forest':
      drawForestPanorama(ctx, canvas.width, canvas.height, false);
      break;
    case 'misty_rainforest':
      drawForestPanorama(ctx, canvas.width, canvas.height, true);
      break;
    case 'golden_desert':
      drawDesertPanorama(ctx, canvas.width, canvas.height, false);
      break;
    case 'red_canyon':
      drawDesertPanorama(ctx, canvas.width, canvas.height, true);
      break;
    case 'alpine_mountains':
      drawMountainsPanorama(ctx, canvas.width, canvas.height, false);
      break;
    case 'sunset_mountains':
      drawMountainsPanorama(ctx, canvas.width, canvas.height, true);
      break;
    case 'coral_seabed':
      drawUnderwaterPanorama(ctx, canvas.width, canvas.height, false);
      break;
    case 'abyssal_ocean':
      drawUnderwaterPanorama(ctx, canvas.width, canvas.height, true);
      break;
    default:
      ctx.fillStyle = '#0c131d';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      break;
  }

  return canvas;
}

export function getOrBuildHdriEnvironment(
  renderer: THREE.WebGLRenderer,
  id: HdriEnvironmentId
): { backgroundTex: THREE.CanvasTexture; envMapTex: THREE.Texture } | null {
  if (id === 'none') return null;

  const existing = HDRI_CACHE.get(id);
  if (existing) {
    return {
      backgroundTex: existing.backgroundTex,
      envMapTex: existing.envMapRT.texture,
    };
  }

  const canvas = buildEquirectangularHdriCanvas(id);
  const backgroundTex = new THREE.CanvasTexture(canvas);
  backgroundTex.mapping = THREE.EquirectangularReflectionMapping;
  backgroundTex.colorSpace = THREE.SRGBColorSpace;
  backgroundTex.wrapS = THREE.RepeatWrapping;
  backgroundTex.wrapT = THREE.ClampToEdgeWrapping;
  backgroundTex.needsUpdate = true;

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envMapRT = pmrem.fromEquirectangular(backgroundTex);
  pmrem.dispose();

  HDRI_CACHE.set(id, { backgroundTex, envMapRT });
  return {
    backgroundTex,
    envMapTex: envMapRT.texture,
  };
}

export function clearHdriEnvironmentCache(): void {
  HDRI_CACHE.forEach((entry) => {
    entry.backgroundTex.dispose();
    entry.envMapRT.dispose();
  });
  HDRI_CACHE.clear();
}
