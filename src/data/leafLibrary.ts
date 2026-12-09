import {
  CustomLeafDesign,
  LeafCompoundMode,
  LeafMarginStyle,
  LeafProfilePoint,
  LeafShaderStyle,
  LeafVenationStyle,
  TreeParams,
} from '../types/botany';

export const CUSTOM_LEAF_STORAGE_KEY = 'arborea_custom_leaf_library_v1';

export const LEAF_SHADER_META: Record<
  LeafShaderStyle,
  {
    label: string;
    icon: string;
    description: string;
    defaultGloss: number;
    defaultTranslucency: number;
  }
> = {
  natural_matte: {
    label: 'Natural Mate',
    icon: '🍃',
    description: 'Acabado orgánico equilibrado con nervadura fina y variación tonal.',
    defaultGloss: 0.22,
    defaultTranslucency: 0.14,
  },
  glossy_waxy: {
    label: 'Cerosa Brillante',
    icon: '✨',
    description: 'Cutícula encerada de alto brillo especular tipo laurel o ficus.',
    defaultGloss: 0.78,
    defaultTranslucency: 0.12,
  },
  dewy_droplets: {
    label: 'Rocío / Gotas',
    icon: '💧',
    description: 'Microgotas de rocío húmedo con reflejos claros sobre la lámina.',
    defaultGloss: 0.85,
    defaultTranslucency: 0.18,
  },
  velvet_rugose: {
    label: 'Terciopelo Rugoso',
    icon: '🪶',
    description: 'Superficie aterciopelada con relieve profundo de venas impresas.',
    defaultGloss: 0.1,
    defaultTranslucency: 0.08,
  },
  variegated_marble: {
    label: 'Variegado Mármol',
    icon: '🤍',
    description: 'Sectores y salpicaduras crema/marfil mezcladas sobre clorofila.',
    defaultGloss: 0.42,
    defaultTranslucency: 0.16,
  },
  neon_veins: {
    label: 'Venas Neón',
    icon: '⚡',
    description: 'Nervio central y venas secundarias intensamente iluminadas en contraste.',
    defaultGloss: 0.35,
    defaultTranslucency: 0.22,
  },
  autumn_gradient: {
    label: 'Gradiente Otoñal',
    icon: '🍁',
    description: 'Transición cálida de cobrizo, ámbar y carmesí desde la base al ápice.',
    defaultGloss: 0.28,
    defaultTranslucency: 0.24,
  },
  polka_spotted: {
    label: 'Moteado Polka',
    icon: '🔵',
    description: 'Moteado celular contrastado en puntos y lunares distribuidos por la hoja.',
    defaultGloss: 0.36,
    defaultTranslucency: 0.15,
  },
  picotee_edge: {
    label: 'Borde Picotee',
    icon: '🎀',
    description: 'Margen delineado en un color contrastado alrededor de toda la lámina.',
    defaultGloss: 0.38,
    defaultTranslucency: 0.2,
  },
  backlit_translucent: {
    label: 'Translúcida Solar',
    icon: '☀️',
    description: 'Transmisión luminosa elevada ideal para brotes jóvenes y láminas finas.',
    defaultGloss: 0.32,
    defaultTranslucency: 0.72,
  },
  pruinose_frost: {
    label: 'Pruinosa / Escarcha',
    icon: '❄️',
    description: 'Pátina cerosa mate blanquecina característica de suculentas y jades.',
    defaultGloss: 0.18,
    defaultTranslucency: 0.46,
  },
  iridescent_tropical: {
    label: 'Iridiscente Azul',
    icon: '🦋',
    description: 'Reflejo estructural azul-esmeralda cambiante con el ángulo de cámara.',
    defaultGloss: 0.72,
    defaultTranslucency: 0.2,
  },
};

export const LEAF_MARGIN_META: Record<
  LeafMarginStyle,
  { label: string; description: string }
> = {
  entire: { label: 'Entero / Liso', description: 'Contorno limpio sin dientes.' },
  serrated: { label: 'Aserrado', description: 'Dientes finos inclinados hacia el ápice.' },
  doubly_serrated: { label: 'Doblemente Aserrado', description: 'Dientes mayores con micro-dientes.' },
  spiny_dentate: { label: 'Espinoso / Dentado', description: 'Puntas agudas marcadas tipo acebo.' },
  undulate: { label: 'Ondulado', description: 'Borde sinuoso de curvas suaves.' },
  sinuate_lobed: { label: 'Lobulado Redondeado', description: 'Lóbulos profundos romos tipo roble inglés.' },
  acutely_lobed: { label: 'Lobulado Agudo', description: 'Lóbulos profundos puntiagudos tipo roble rojo.' },
};

export const LEAF_VENATION_META: Record<
  LeafVenationStyle,
  { label: string; description: string }
> = {
  pinnate: { label: 'Pinnada / Arqueada', description: 'Nervio central con venas laterales curvas.' },
  palmate: { label: 'Palmeada', description: 'Nervios principales irradiando desde la base.' },
  parallel: { label: 'Paralela', description: 'Venas longitudinales paralelas tropicales.' },
  dichotomous: { label: 'Dicotómica (Ginkgo)', description: 'Venas abiertas en bifurcación de abanico.' },
  radial: { label: 'Radial (Peltada)', description: 'Irradiación 360° desde el centro de la lámina.' },
  rugose_net: { label: 'Reticulada Rugosa', description: 'Red venosa impresa en relieve profundo.' },
};

export const LEAF_COMPOUND_META: Record<LeafCompoundMode, string> = {
  simple: 'Simple (1 lámina)',
  pinnate_compound: 'Pinnada Compuesta',
  palmate_compound: 'Palmeada Compuesta',
  trifoliate: 'Trifoliada (3 folíolos)',
};

export const LEAF_CATEGORY_LABELS: Record<CustomLeafDesign['category'], string> = {
  user_custom: '★ Mis Hojas Diseñadas',
  temperate: '🍃 Templadas y Simples',
  lobed_special: '🍁 Lobuladas y Especiales',
  conifer_needles: '🌲 Pinos y Coníferas',
  palm_fronds: '🌴 Palmeras y Frondas',
  tropical_compound: '🌿 Tropicales y Compuestas',
  succulent_fleshy: '🌵 Carnosas y Suculentas',
};

export function createDefaultProfilePoints(): LeafProfilePoint[] {
  return [
    { v: 0.0, left: 0.05, right: 0.05 },
    { v: 0.125, left: 0.36, right: 0.36 },
    { v: 0.25, left: 0.72, right: 0.72 },
    { v: 0.375, left: 0.94, right: 0.94 },
    { v: 0.5, left: 0.96, right: 0.96 },
    { v: 0.625, left: 0.82, right: 0.82 },
    { v: 0.75, left: 0.58, right: 0.58 },
    { v: 0.875, left: 0.3, right: 0.3 },
    { v: 1.0, left: 0.0, right: 0.0 },
  ];
}

export function makeUniformProfile(widths: number[]): LeafProfilePoint[] {
  const n = Math.max(2, widths.length);
  return widths.map((w, i) => ({
    v: Number((i / (n - 1)).toFixed(4)),
    left: Number(w.toFixed(3)),
    right: Number(w.toFixed(3)),
  }));
}

export function makeAsymProfile(leftW: number[], rightW: number[]): LeafProfilePoint[] {
  const n = Math.max(2, Math.min(leftW.length, rightW.length));
  return Array.from({ length: n }, (_, i) => ({
    v: Number((i / (n - 1)).toFixed(4)),
    left: Number(leftW[i].toFixed(3)),
    right: Number(rightW[i].toFixed(3)),
  }));
}

export const DEFAULT_CUSTOM_LEAF_DESIGN: CustomLeafDesign = {
  id: 'leaf_preset_custom_base',
  name: 'Hoja Botánica Personalizada',
  category: 'temperate',
  description: 'Hoja ovada equilibrada con nervio central arqueado.',
  symmetric: true,
  profile: createDefaultProfilePoints(),
  aspectRatio: 0.62,
  asymmetry: 0.0,
  petioleLength: 0.14,
  marginStyle: 'entire',
  marginDepth: 0.14,
  marginFrequency: 7,
  lobeCount: 5,
  fenestrationCount: 0,
  fenestrationDepth: 0.45,
  compoundMode: 'simple',
  leafletPairs: 3,
  attachAngleDeg: 28,
  archBend: 0.28,
  crossCup: 0.22,
  twistDeg: 4,
  marginWave: 0.06,
  thickness: 0.0,
  venation: 'pinnate',
  shaderStyle: 'natural_matte',
  colorBase: '#1e5b2b',
  colorTip: '#65b741',
  colorVein: '#a3e635',
  colorEdge: '#4d7c0f',
  colorVariegation: '#fef3c7',
  colorVariation: 0.16,
  glossiness: 0.25,
  translucency: 0.15,
};

function preset(
  id: string,
  name: string,
  category: CustomLeafDesign['category'],
  description: string,
  patch: Partial<CustomLeafDesign>
): CustomLeafDesign {
  return {
    ...DEFAULT_CUSTOM_LEAF_DESIGN,
    ...patch,
    id,
    name,
    category,
    description,
    isBuiltin: true,
  };
}

export const LEAF_LIBRARY_PRESETS: CustomLeafDesign[] = [
  // ── TEMPLADAS Y SIMPLES (6) ────────────────────────────────────────────────
  preset('abedul_aserrada', 'Abedul Aserrada', 'temperate', 'Hoja ovada de dientes finos y punta acuminada.', {
    profile: makeUniformProfile([0.04, 0.48, 0.88, 0.96, 0.86, 0.68, 0.44, 0.2, 0.0]),
    aspectRatio: 0.66,
    marginStyle: 'doubly_serrated',
    marginDepth: 0.16,
    marginFrequency: 9,
    archBend: 0.24,
    venation: 'pinnate',
    shaderStyle: 'backlit_translucent',
    colorBase: '#27672e',
    colorTip: '#84cc16',
    colorVein: '#d9f99d',
    colorEdge: '#65a30d',
    glossiness: 0.3,
    translucency: 0.56,
  }),
  preset('haya_rugosa', 'Haya / Carpe Rugosa', 'temperate', 'Venas laterales profundas impresas y borde dentado.', {
    profile: makeUniformProfile([0.04, 0.42, 0.78, 0.96, 1.0, 0.86, 0.6, 0.28, 0.0]),
    aspectRatio: 0.6,
    marginStyle: 'serrated',
    marginDepth: 0.12,
    marginFrequency: 10,
    archBend: 0.22,
    crossCup: 0.28,
    marginWave: 0.18,
    venation: 'rugose_net',
    shaderStyle: 'velvet_rugose',
    colorBase: '#1f5129',
    colorTip: '#5a9c38',
    colorVein: '#a3e635',
    colorEdge: '#3f6212',
    glossiness: 0.14,
    translucency: 0.16,
  }),
  preset('laurel_encerado', 'Laurel Cerosa Brillante', 'temperate', 'Lámina coriácea lustrosa con reflejo húmedo y borde ondulado.', {
    profile: makeUniformProfile([0.04, 0.34, 0.68, 0.92, 0.96, 0.84, 0.62, 0.3, 0.0]),
    aspectRatio: 0.48,
    marginStyle: 'undulate',
    marginDepth: 0.09,
    marginFrequency: 6,
    archBend: 0.28,
    marginWave: 0.24,
    thickness: 0.14,
    venation: 'pinnate',
    shaderStyle: 'glossy_waxy',
    colorBase: '#113a22',
    colorTip: '#246b38',
    colorVein: '#86efac',
    colorEdge: '#166534',
    glossiness: 0.84,
    translucency: 0.08,
  }),
  preset('sauce_lanceolada', 'Sauce Llorón Lanceolada', 'temperate', 'Hoja larga y esbelta en hoz colgante.', {
    profile: makeUniformProfile([0.03, 0.35, 0.72, 0.95, 0.9, 0.7, 0.46, 0.2, 0.0]),
    aspectRatio: 0.22,
    asymmetry: 0.14,
    attachAngleDeg: 58,
    archBend: 0.72,
    crossCup: 0.16,
    twistDeg: 18,
    marginStyle: 'serrated',
    marginDepth: 0.06,
    marginFrequency: 12,
    venation: 'pinnate',
    shaderStyle: 'backlit_translucent',
    colorBase: '#2f6f35',
    colorTip: '#a3e635',
    colorVein: '#ecfccb',
    colorEdge: '#65a30d',
    glossiness: 0.26,
    translucency: 0.42,
  }),
  preset('olmo_oblicua', 'Olmo Oblicua Asimétrica', 'temperate', 'Base claramente desigual entre lóbulo izquierdo y derecho.', {
    symmetric: false,
    profile: makeAsymProfile(
      [0.08, 0.68, 0.96, 0.98, 0.86, 0.68, 0.45, 0.2, 0.0],
      [0.02, 0.24, 0.62, 0.84, 0.82, 0.66, 0.44, 0.2, 0.0]
    ),
    aspectRatio: 0.64,
    asymmetry: 0.12,
    marginStyle: 'doubly_serrated',
    marginDepth: 0.16,
    marginFrequency: 9,
    venation: 'pinnate',
    shaderStyle: 'natural_matte',
    colorBase: '#285e2b',
    colorTip: '#68a63c',
    colorVein: '#bef264',
    colorEdge: '#4d7c0f',
  }),
  preset('tilo_corazon', 'Tilo / Lila Acorazonada', 'temperate', 'Silueta acorazonada ancha con gotas de rocío matinal.', {
    profile: makeUniformProfile([0.05, 0.76, 1.02, 0.98, 0.84, 0.66, 0.44, 0.2, 0.0]),
    aspectRatio: 0.84,
    marginStyle: 'serrated',
    marginDepth: 0.09,
    marginFrequency: 9,
    crossCup: 0.26,
    venation: 'palmate',
    shaderStyle: 'dewy_droplets',
    colorBase: '#1b5328',
    colorTip: '#4ca64e',
    colorVein: '#bbf7d0',
    colorEdge: '#22c55e',
    glossiness: 0.78,
    translucency: 0.22,
  }),
  preset('olivo_plateada', 'Olivo Lanceolada Plateada', 'temperate', 'Hoja estrecha coriácea verde-oliva con pátina plateada mediterránea.', {
    profile: makeUniformProfile([0.04, 0.42, 0.82, 0.98, 0.96, 0.82, 0.58, 0.28, 0.0]),
    aspectRatio: 0.26,
    petioleLength: 0.10,
    marginStyle: 'entire',
    archBend: 0.18,
    crossCup: 0.18,
    thickness: 0.08,
    venation: 'pinnate',
    shaderStyle: 'pruinose_frost',
    colorBase: '#3e5438',
    colorTip: '#9eb394',
    colorVein: '#d1fae5',
    colorEdge: '#6b7f5e',
    glossiness: 0.28,
    translucency: 0.12,
  }),
  preset('eucalipto_falcada', 'Eucalipto Falcada en Hoz', 'temperate', 'Lámina larga curvada en hoz aromática con tono verde-glauco.', {
    symmetric: false,
    profile: makeAsymProfile(
      [0.04, 0.48, 0.88, 0.98, 0.84, 0.62, 0.40, 0.18, 0.0],
      [0.02, 0.26, 0.56, 0.74, 0.72, 0.58, 0.38, 0.18, 0.0]
    ),
    aspectRatio: 0.24,
    asymmetry: 0.28,
    attachAngleDeg: 52,
    archBend: 0.62,
    twistDeg: 22,
    marginStyle: 'entire',
    venation: 'pinnate',
    shaderStyle: 'pruinose_frost',
    colorBase: '#2b5e38',
    colorTip: '#7fb372',
    colorVein: '#bbf7d0',
    colorEdge: '#4d7c58',
    glossiness: 0.38,
    translucency: 0.22,
  }),
  preset('alamo_deltoide', 'Álamo / Chopo Deltoide', 'temperate', 'Hoja triangular ancha de peciolo largo y colorido dorado otoñal.', {
    profile: makeUniformProfile([0.06, 0.96, 1.0, 0.90, 0.74, 0.56, 0.38, 0.18, 0.0]),
    aspectRatio: 0.88,
    petioleLength: 0.28,
    marginStyle: 'serrated',
    marginDepth: 0.12,
    marginFrequency: 8,
    venation: 'palmate',
    shaderStyle: 'autumn_gradient',
    colorBase: '#65a30d',
    colorTip: '#fde047',
    colorVein: '#fef9c3',
    colorEdge: '#ca8a04',
    glossiness: 0.34,
    translucency: 0.32,
  }),

  // ── PINOS Y CONÍFERAS (5) ──────────────────────────────────────────────────
  preset('pino_fasciculo', 'Pino Piñonero / Silvestre (Fascículo)', 'conifer_needles', 'Ramillete en escobillón de largas acículas finas sobre brote leñoso.', {
    profile: makeUniformProfile([0.35, 0.95, 1.0, 0.95, 0.82, 0.66, 0.48, 0.25, 0.0]),
    aspectRatio: 0.08,
    petioleLength: 0.22,
    isNeedleSpray: true,
    lobeCount: 9,
    marginStyle: 'entire',
    attachAngleDeg: 34,
    archBend: 0.18,
    venation: 'parallel',
    shaderStyle: 'natural_matte',
    colorBase: '#234a1c',
    colorTip: '#78b83d',
    colorVein: '#7c4d2b',
    colorEdge: '#3f6212',
    glossiness: 0.24,
    translucency: 0.18,
  }),
  preset('pino_azul_glauco', 'Picea Azul / Cedro (Cepillo 360°)', 'conifer_needles', 'Agujas cortas rígidas azul-plateado dispuestas en cepillo o roseta.', {
    profile: makeUniformProfile([0.38, 0.95, 1.0, 0.92, 0.78, 0.60, 0.42, 0.20, 0.0]),
    aspectRatio: 0.09,
    petioleLength: 0.18,
    isNeedleSpray: true,
    lobeCount: 13,
    marginStyle: 'entire',
    attachAngleDeg: 42,
    archBend: 0.10,
    venation: 'parallel',
    shaderStyle: 'pruinose_frost',
    colorBase: '#1d4d5e',
    colorTip: '#93c5fd',
    colorVein: '#5c4438',
    colorEdge: '#60a5fa',
    glossiness: 0.30,
    translucency: 0.14,
  }),
  preset('abeto_pectinada', 'Abeto / Tejo (Ramilla Pectinada)', 'conifer_needles', 'Agujas planas dispuestas en peine doble a ambos lados de la ramilla.', {
    profile: makeUniformProfile([0.22, 0.78, 0.96, 1.0, 0.94, 0.80, 0.58, 0.30, 0.0]),
    aspectRatio: 0.16,
    petioleLength: 0.10,
    compoundMode: 'pinnate_compound',
    leafletPairs: 12,
    attachAngleDeg: 22,
    archBend: 0.12,
    crossCup: 0.10,
    venation: 'parallel',
    shaderStyle: 'natural_matte',
    colorBase: '#123824',
    colorTip: '#64b888',
    colorVein: '#6b4c35',
    colorEdge: '#15803d',
    glossiness: 0.34,
    translucency: 0.16,
  }),
  preset('taxodium_distichum', 'Ciprés de los Pantanos (Taxodium / Metasequoia)', 'conifer_needles', 'Ramillas dísticas colgantes con hojas lineares, blandas y verde tierno en pluma.', {
    profile: makeUniformProfile([0.18, 0.60, 0.92, 1.0, 0.90, 0.72, 0.50, 0.25, 0.0]),
    aspectRatio: 0.18,
    petioleLength: 0.04,
    compoundMode: 'pinnate_compound',
    leafletPairs: 14,
    attachAngleDeg: 55,
    archBend: 0.25,
    venation: 'parallel',
    shaderStyle: 'natural_matte',
    colorBase: '#1c4a2a',
    colorTip: '#74c476',
    colorVein: '#4a3525',
    colorEdge: '#238b45',
    glossiness: 0.22,
    translucency: 0.28,
  }),
  preset('cipres_escamas', 'Ciprés / Secuoya (Pluma Escuamiforme)', 'conifer_needles', 'Escamas imbricadas en abanico compacto verde oscuro aterciopelado.', {
    profile: makeUniformProfile([0.28, 0.74, 0.96, 1.0, 0.88, 0.70, 0.48, 0.24, 0.0]),
    aspectRatio: 0.24,
    petioleLength: 0.08,
    compoundMode: 'pinnate_compound',
    leafletPairs: 8,
    attachAngleDeg: 18,
    archBend: 0.16,
    venation: 'parallel',
    shaderStyle: 'natural_matte',
    colorBase: '#133317',
    colorTip: '#366b2f',
    colorVein: '#5c4b3b',
    colorEdge: '#1e4620',
    glossiness: 0.20,
    translucency: 0.10,
  }),
  preset('araucaria_escama', 'Araucaria / Escama Triangular Rígida', 'conifer_needles', 'Escama triangular gruesa, coriácea y punzante típica de araucarias.', {
    profile: makeUniformProfile([0.62, 0.94, 0.96, 0.84, 0.68, 0.50, 0.32, 0.14, 0.0]),
    aspectRatio: 0.48,
    petioleLength: 0.03,
    marginStyle: 'spiny_dentate',
    marginDepth: 0.10,
    marginFrequency: 4,
    archBend: -0.14,
    crossCup: 0.34,
    thickness: 0.28,
    venation: 'parallel',
    shaderStyle: 'glossy_waxy',
    colorBase: '#1a4722',
    colorTip: '#4ea854',
    colorVein: '#86efac',
    colorEdge: '#15803d',
    glossiness: 0.66,
    translucency: 0.08,
  }),

  // ── PALMERAS Y FRONDAS (4) ─────────────────────────────────────────────────
  preset('palma_pinnada_coco', 'Palma Pinnada (Cocotero / Datilera)', 'palm_fronds', 'Largo raquis arqueado con estrechos foliolos colgantes en pluma.', {
    profile: makeUniformProfile([0.08, 0.64, 0.96, 1.0, 0.88, 0.70, 0.48, 0.24, 0.0]),
    aspectRatio: 0.13,
    petioleLength: 0.20,
    compoundMode: 'pinnate_compound',
    leafletPairs: 12,
    attachAngleDeg: 48,
    archBend: 0.62,
    crossCup: 0.20,
    venation: 'parallel',
    shaderStyle: 'glossy_waxy',
    colorBase: '#2c5e1a',
    colorTip: '#84cc16',
    colorVein: '#a3e635',
    colorEdge: '#4d7c0f',
    glossiness: 0.56,
    translucency: 0.22,
  }),
  preset('palma_abanico', 'Palma en Abanico (Washingtonia / Sabal)', 'palm_fronds', 'Fronda palmeada plisada con largos segmentos radiales en abanico.', {
    profile: makeUniformProfile([0.10, 0.56, 0.88, 1.0, 0.92, 0.76, 0.54, 0.28, 0.0]),
    aspectRatio: 0.16,
    petioleLength: 0.32,
    compoundMode: 'palmate_compound',
    lobeCount: 9,
    attachAngleDeg: 32,
    archBend: 0.42,
    crossCup: 0.28,
    venation: 'parallel',
    shaderStyle: 'natural_matte',
    colorBase: '#285e24',
    colorTip: '#7cb83e',
    colorVein: '#bef264',
    colorEdge: '#4d7c0f',
    glossiness: 0.38,
    translucency: 0.18,
  }),
  preset('platanera_banana', 'Platanera / Banano Tropical', 'palm_fronds', 'Gran lámina oblonga con venas paralelas y rasgaduras marginales por viento.', {
    profile: makeUniformProfile([0.12, 0.76, 0.98, 1.02, 1.0, 0.94, 0.82, 0.54, 0.0]),
    aspectRatio: 0.44,
    petioleLength: 0.20,
    fenestrationCount: 4,
    fenestrationDepth: 0.46,
    marginStyle: 'undulate',
    marginDepth: 0.06,
    archBend: 0.48,
    crossCup: 0.26,
    venation: 'parallel',
    shaderStyle: 'backlit_translucent',
    colorBase: '#1a5c22',
    colorTip: '#84cc16',
    colorVein: '#ecfccb',
    colorEdge: '#4d7c0f',
    glossiness: 0.44,
    translucency: 0.46,
  }),
  preset('cica_palma_primitiva', 'Cícada / Palma Sagú Rígida', 'palm_fronds', 'Fronda coriácea arqueada de foliolos rígidos brillantes verde oscuro.', {
    profile: makeUniformProfile([0.12, 0.72, 0.96, 1.0, 0.88, 0.70, 0.48, 0.24, 0.0]),
    aspectRatio: 0.11,
    petioleLength: 0.16,
    compoundMode: 'pinnate_compound',
    leafletPairs: 10,
    attachAngleDeg: 34,
    archBend: 0.36,
    thickness: 0.16,
    venation: 'parallel',
    shaderStyle: 'glossy_waxy',
    colorBase: '#114223',
    colorTip: '#2e8544',
    colorVein: '#86efac',
    colorEdge: '#15803d',
    glossiness: 0.74,
    translucency: 0.12,
  }),
  preset('palma_datilera_phoenix', 'Palma Datilera / Canaria (Phoenix)', 'palm_fronds', 'Fronda plumosa erguida con numerosos foliolos estrechos en V glauco-verde.', {
    profile: makeUniformProfile([0.06, 0.54, 0.88, 1.0, 0.92, 0.74, 0.50, 0.22, 0.0]),
    aspectRatio: 0.10,
    petioleLength: 0.18,
    compoundMode: 'pinnate_compound',
    leafletPairs: 14,
    attachAngleDeg: 40,
    archBend: 0.50,
    crossCup: 0.30,
    thickness: 0.12,
    venation: 'parallel',
    shaderStyle: 'pruinose_frost',
    colorBase: '#2f6132',
    colorTip: '#89b856',
    colorVein: '#bef264',
    colorEdge: '#65a30d',
    glossiness: 0.42,
    translucency: 0.14,
  }),
  preset('palma_reina_syagrus', 'Palma Reina Colgante (Syagrus)', 'palm_fronds', 'Raquis largo esbelto con cintas foliares finas muy caídas en cortina.', {
    profile: makeUniformProfile([0.08, 0.62, 0.94, 1.0, 0.86, 0.66, 0.42, 0.18, 0.0]),
    aspectRatio: 0.09,
    petioleLength: 0.22,
    compoundMode: 'pinnate_compound',
    leafletPairs: 13,
    attachAngleDeg: 54,
    archBend: 0.78,
    crossCup: 0.16,
    venation: 'parallel',
    shaderStyle: 'glossy_waxy',
    colorBase: '#265c21',
    colorTip: '#7dc238',
    colorVein: '#a3e635',
    colorEdge: '#4d7c0f',
    glossiness: 0.52,
    translucency: 0.24,
  }),
  preset('palma_viajero_ravenala', 'Palma del Viajero (Ravenala)', 'palm_fronds', 'Pecíolo muy largo con amplia lámina rasgada en abanico plano bilateral.', {
    profile: makeUniformProfile([0.10, 0.70, 0.96, 1.0, 0.98, 0.90, 0.76, 0.48, 0.0]),
    aspectRatio: 0.38,
    petioleLength: 0.38,
    fenestrationCount: 3,
    fenestrationDepth: 0.38,
    marginStyle: 'undulate',
    marginDepth: 0.05,
    archBend: 0.36,
    crossCup: 0.22,
    venation: 'parallel',
    shaderStyle: 'glossy_waxy',
    colorBase: '#1d6b28',
    colorTip: '#86cc28',
    colorVein: '#d9f99d',
    colorEdge: '#4d7c0f',
    glossiness: 0.58,
    translucency: 0.34,
  }),

  // ── LOBULADAS Y ESPECIALES (7) ─────────────────────────────────────────────
  preset('roble_lobulado', 'Roble Común Sinuate-Lobulada', 'lobed_special', 'Lóbulos profundos redondeados característicos de Quercus.', {
    profile: makeUniformProfile([0.04, 0.36, 0.66, 0.84, 0.98, 0.92, 0.72, 0.42, 0.0]),
    aspectRatio: 0.56,
    marginStyle: 'sinuate_lobed',
    marginDepth: 0.38,
    marginFrequency: 5,
    archBend: 0.26,
    marginWave: 0.22,
    venation: 'pinnate',
    shaderStyle: 'natural_matte',
    colorBase: '#215426',
    colorTip: '#538d32',
    colorVein: '#a3b18a',
    colorEdge: '#3a5a40',
  }),
  preset('roble_rojo_otono', 'Roble Rojo de Otoño', 'lobed_special', 'Lóbulos agudos profundos con gradiente carmesí y ámbar.', {
    profile: makeUniformProfile([0.04, 0.42, 0.74, 0.92, 0.98, 0.88, 0.66, 0.36, 0.0]),
    aspectRatio: 0.64,
    marginStyle: 'acutely_lobed',
    marginDepth: 0.44,
    marginFrequency: 5,
    archBend: 0.3,
    twistDeg: 10,
    venation: 'pinnate',
    shaderStyle: 'autumn_gradient',
    colorBase: '#7c2d12',
    colorTip: '#dc2626',
    colorVein: '#fbbf24',
    colorEdge: '#f97316',
    glossiness: 0.32,
    translucency: 0.28,
  }),
  preset('arce_palmeado', 'Arce Palmeado 5 Puntas', 'lobed_special', 'Estrella palmeada de 5 lóbulos con nervios radiales y borde picotee.', {
    profile: makeUniformProfile([0.1, 0.65, 0.98, 0.96, 0.82, 0.64, 0.46, 0.24, 0.0]),
    aspectRatio: 1.05,
    petioleLength: 0.24,
    isPalmateStar: true,
    lobeCount: 5,
    marginStyle: 'serrated',
    marginDepth: 0.14,
    marginFrequency: 6,
    archBend: 0.22,
    venation: 'palmate',
    shaderStyle: 'picotee_edge',
    colorBase: '#991b1b',
    colorTip: '#ef4444',
    colorVein: '#fda4af',
    colorEdge: '#fbbf24',
    glossiness: 0.36,
    translucency: 0.34,
  }),
  preset('ginkgo_abanico', 'Ginkgo Biloba en Abanico', 'lobed_special', 'Abanico bilobulado con muesca central y venación dicotómica.', {
    profile: makeUniformProfile([0.04, 0.32, 0.56, 0.78, 0.94, 1.0, 0.98, 0.86, 0.0]),
    aspectRatio: 1.08,
    petioleLength: 0.32,
    isFanNotched: true,
    lobeCount: 2,
    marginStyle: 'undulate',
    marginDepth: 0.08,
    marginFrequency: 8,
    archBend: 0.18,
    crossCup: 0.14,
    venation: 'dichotomous',
    shaderStyle: 'autumn_gradient',
    colorBase: '#65a30d',
    colorTip: '#facc15',
    colorVein: '#fef08a',
    colorEdge: '#eab308',
    glossiness: 0.34,
    translucency: 0.42,
  }),
  preset('tulipero_silla', 'Tulipero 4 Lóbulos (Ápice Truncado)', 'lobed_special', 'Cuatro lóbulos laterales con ápice truncado en silla de montar.', {
    profile: makeUniformProfile([0.08, 0.68, 0.98, 0.72, 0.88, 0.96, 0.76, 0.48, 0.18]),
    aspectRatio: 0.94,
    petioleLength: 0.24,
    isFanNotched: true,
    marginStyle: 'entire',
    archBend: 0.2,
    venation: 'pinnate',
    shaderStyle: 'backlit_translucent',
    colorBase: '#2d7a36',
    colorTip: '#a3e635',
    colorVein: '#fef08a',
    colorEdge: '#84cc16',
    glossiness: 0.38,
    translucency: 0.48,
  }),
  preset('acebo_espinoso', 'Acebo Espinoso Lustroso', 'lobed_special', 'Borde ondulado rígido con púas espinosas y cutícula encerada.', {
    profile: makeUniformProfile([0.05, 0.45, 0.78, 0.88, 0.86, 0.78, 0.6, 0.32, 0.0]),
    aspectRatio: 0.62,
    marginStyle: 'spiny_dentate',
    marginDepth: 0.28,
    marginFrequency: 5,
    marginWave: 0.42,
    thickness: 0.22,
    venation: 'pinnate',
    shaderStyle: 'glossy_waxy',
    colorBase: '#0b3b1e',
    colorTip: '#166534',
    colorVein: '#86efac',
    colorEdge: '#dcfce7',
    glossiness: 0.9,
    translucency: 0.06,
  }),
  preset('sasafras_manopla', 'Sasafras Trilobulada / Manopla', 'lobed_special', 'Hoja polimórfica asimétrica con lóbulo pulgar lateral.', {
    symmetric: false,
    profile: makeAsymProfile(
      [0.06, 0.46, 0.72, 1.06, 0.7, 0.66, 0.48, 0.24, 0.0],
      [0.06, 0.42, 0.62, 0.68, 0.66, 0.58, 0.42, 0.22, 0.0]
    ),
    aspectRatio: 0.74,
    marginStyle: 'sinuate_lobed',
    marginDepth: 0.18,
    marginFrequency: 3,
    venation: 'palmate',
    shaderStyle: 'autumn_gradient',
    colorBase: '#3f7d20',
    colorTip: '#f59e0b',
    colorVein: '#fde047',
    colorEdge: '#ea580c',
    glossiness: 0.3,
    translucency: 0.28,
  }),

  // ── TROPICALES Y COMPUESTAS (7) ────────────────────────────────────────────
  preset('monstera_fenestrada', 'Monstera Fenestrada Tropical', 'tropical_compound', 'Gran lámina acorazonada con cortes marginales profundos.', {
    profile: makeUniformProfile([0.06, 0.76, 1.04, 1.0, 0.92, 0.8, 0.6, 0.34, 0.0]),
    aspectRatio: 0.88,
    petioleLength: 0.22,
    fenestrationCount: 3,
    fenestrationDepth: 0.54,
    marginStyle: 'entire',
    archBend: 0.34,
    crossCup: 0.16,
    venation: 'pinnate',
    shaderStyle: 'glossy_waxy',
    colorBase: '#114226',
    colorTip: '#1e7a41',
    colorVein: '#4ade80',
    colorEdge: '#15803d',
    glossiness: 0.76,
    translucency: 0.16,
  }),
  preset('caladium_venas_rosa', 'Caladium Acorazonado Venas Neón', 'tropical_compound', 'Corazón tropical aterciopelado con nervaduras rosa/neón vibrantes.', {
    profile: makeUniformProfile([0.06, 0.84, 1.06, 0.96, 0.82, 0.64, 0.42, 0.2, 0.0]),
    aspectRatio: 0.84,
    petioleLength: 0.22,
    marginStyle: 'undulate',
    marginDepth: 0.06,
    archBend: 0.38,
    crossCup: 0.2,
    venation: 'palmate',
    shaderStyle: 'neon_veins',
    colorBase: '#0d4a26',
    colorTip: '#16a34a',
    colorVein: '#f43f5e',
    colorEdge: '#fb7185',
    colorVariegation: '#fda4af',
    glossiness: 0.42,
    translucency: 0.28,
  }),
  preset('dieffenbachia_variegada', 'Dieffenbachia / Pothos Variegado', 'tropical_compound', 'Salpicaduras crema y marfil marmoladas sobre verde selva.', {
    profile: makeUniformProfile([0.05, 0.56, 0.92, 1.0, 0.92, 0.76, 0.52, 0.24, 0.0]),
    aspectRatio: 0.66,
    asymmetry: 0.08,
    archBend: 0.36,
    marginWave: 0.14,
    venation: 'parallel',
    shaderStyle: 'variegated_marble',
    colorBase: '#14532d',
    colorTip: '#22c55e',
    colorVein: '#fef9c3',
    colorEdge: '#166534',
    colorVariegation: '#fef3c7',
    glossiness: 0.58,
    translucency: 0.22,
  }),
  preset('nenufar_peltada', 'Peltada Orbicular (Capuchina / Nenúfar)', 'tropical_compound', 'Disco foliar redondo con peciolo central y venas radiales 360°.', {
    profile: makeUniformProfile([0.38, 0.72, 0.94, 1.02, 1.04, 1.0, 0.9, 0.68, 0.28]),
    aspectRatio: 1.05,
    petioleLength: 0.18,
    isPeltateRound: true,
    marginStyle: 'undulate',
    marginDepth: 0.05,
    archBend: 0.06,
    crossCup: 0.18,
    venation: 'radial',
    shaderStyle: 'dewy_droplets',
    colorBase: '#166534',
    colorTip: '#4ade80',
    colorVein: '#d9f99d',
    colorEdge: '#bef264',
    glossiness: 0.8,
    translucency: 0.2,
  }),
  preset('serbal_pinnada', 'Serbal / Acacia Pinnada Compuesta', 'tropical_compound', 'Raquis central con 4 pares aserrados y foliolo terminal.', {
    profile: makeUniformProfile([0.04, 0.42, 0.76, 0.94, 0.9, 0.74, 0.5, 0.24, 0.0]),
    aspectRatio: 0.42,
    compoundMode: 'pinnate_compound',
    leafletPairs: 4,
    marginStyle: 'serrated',
    marginDepth: 0.12,
    marginFrequency: 6,
    archBend: 0.32,
    venation: 'pinnate',
    shaderStyle: 'natural_matte',
    colorBase: '#1e6b2e',
    colorTip: '#65a30d',
    colorVein: '#d9f99d',
    colorEdge: '#4d7c0f',
    glossiness: 0.26,
    translucency: 0.24,
  }),
  preset('castano_palmeada', 'Castaño / Lupino Palmeada Compuesta', 'tropical_compound', 'Folíolos independientes en abanico radial desde un mismo peciolo.', {
    profile: makeUniformProfile([0.03, 0.3, 0.62, 0.88, 0.98, 0.86, 0.6, 0.28, 0.0]),
    aspectRatio: 0.38,
    petioleLength: 0.28,
    compoundMode: 'palmate_compound',
    leafletPairs: 3,
    lobeCount: 5,
    marginStyle: 'serrated',
    marginDepth: 0.1,
    archBend: 0.28,
    venation: 'pinnate',
    shaderStyle: 'iridescent_tropical',
    colorBase: '#0f4c3a',
    colorTip: '#10b981',
    colorVein: '#6ee7b7',
    colorEdge: '#047857',
    glossiness: 0.72,
    translucency: 0.2,
  }),
  preset('helecho_fronda', 'Helecho / Fronda Pinnatisecta', 'tropical_compound', 'Fronda arqueada multipinnada con pinnas esbeltas en cascada.', {
    profile: makeUniformProfile([0.04, 0.44, 0.8, 0.96, 0.86, 0.7, 0.48, 0.24, 0.0]),
    aspectRatio: 0.34,
    compoundMode: 'pinnate_compound',
    leafletPairs: 5,
    attachAngleDeg: 38,
    archBend: 0.56,
    crossCup: 0.15,
    venation: 'parallel',
    shaderStyle: 'backlit_translucent',
    colorBase: '#14532d',
    colorTip: '#84cc16',
    colorVein: '#d9f99d',
    colorEdge: '#4d7c0f',
    glossiness: 0.28,
    translucency: 0.54,
  }),

  // ── CARNOSAS Y SUCULENTAS (2) ──────────────────────────────────────────────
  preset('echeveria_carnosa', 'Echeveria Carnosa 3D (Gruesa)', 'succulent_fleshy', 'Hoja espatulada gruesa en sólido 3D con pátina pruinosa y punta rosa.', {
    profile: makeUniformProfile([0.16, 0.42, 0.62, 0.84, 0.98, 1.0, 0.82, 0.42, 0.0]),
    aspectRatio: 0.62,
    petioleLength: 0.04,
    marginStyle: 'entire',
    attachAngleDeg: 22,
    archBend: -0.22,
    crossCup: 0.42,
    thickness: 0.72,
    venation: 'parallel',
    shaderStyle: 'pruinose_frost',
    colorBase: '#648b84',
    colorTip: '#e18aaa',
    colorVein: '#cbd5e1',
    colorEdge: '#f43f5e',
    glossiness: 0.22,
    translucency: 0.48,
  }),
  preset('crassula_jade', 'Crassula Jade Gruesa', 'succulent_fleshy', 'Hoja ovalada suculenta maciza de grosor carnoso y borde rojo picotee.', {
    profile: makeUniformProfile([0.14, 0.54, 0.86, 1.0, 0.98, 0.86, 0.64, 0.32, 0.0]),
    aspectRatio: 0.76,
    petioleLength: 0.06,
    marginStyle: 'entire',
    attachAngleDeg: 24,
    archBend: 0.08,
    crossCup: 0.24,
    thickness: 0.82,
    venation: 'parallel',
    shaderStyle: 'picotee_edge',
    colorBase: '#2f6f44',
    colorTip: '#66b569',
    colorVein: '#a7f3d0',
    colorEdge: '#dc2626',
    glossiness: 0.58,
    translucency: 0.38,
  }),
  preset('agave_espada', 'Agave / Yuca Espada Espinosa', 'succulent_fleshy', 'Penca gruesa y rígida en espada acanalada con dientes marginales agudos.', {
    profile: makeUniformProfile([0.46, 0.88, 0.96, 0.86, 0.72, 0.56, 0.38, 0.18, 0.0]),
    aspectRatio: 0.24,
    petioleLength: 0.03,
    marginStyle: 'spiny_dentate',
    marginDepth: 0.16,
    marginFrequency: 8,
    attachAngleDeg: 18,
    archBend: -0.18,
    crossCup: 0.46,
    thickness: 0.68,
    venation: 'parallel',
    shaderStyle: 'pruinose_frost',
    colorBase: '#2d5c55',
    colorTip: '#84b8ad',
    colorVein: '#cbd5e1',
    colorEdge: '#991b1b',
    glossiness: 0.28,
    translucency: 0.32,
  }),
];

/**
 * Resolves the native botanical CustomLeafDesign corresponding to the currently active tree species/foliageType
 * so opening the Leaf Designer (Hojas) immediately displays the tree's real leaf shape and colors.
 */
export function resolveSpeciesDefaultLeafDesign(params: TreeParams): CustomLeafDesign {
  if (params.customLeaf) {
    return {
      ...params.customLeaf,
      profile: params.customLeaf.profile.map((pt) => ({ ...pt })),
    };
  }

  const pid = (params.presetId || '').toLowerCase();
  const fol = params.foliageType;
  let matchId = 'laurel_encerado';

  if (fol === 'needles_fascicle') {
    matchId = 'pino_fasciculo';
  } else if (fol === 'needles_radial' || fol === 'needles_rosette') {
    matchId = 'pino_azul_glauco';
  } else if (fol === 'needles_pectinate') {
    matchId = 'abeto_pectinada';
  } else if (fol === 'needles_scale') {
    matchId = pid.includes('araucaria') ? 'araucaria_escama' : 'cipres_escamas';
  } else if (fol === 'fronds_palmate' || pid.includes('fan') || pid.includes('abanico') || pid.includes('washingtonia')) {
    matchId = 'palma_abanico';
  } else if (pid.includes('traveler') || pid.includes('ravenala')) {
    matchId = 'palma_viajero_ravenala';
  } else if (fol === 'paddle_banana' || pid.includes('banana')) {
    matchId = 'platanera_banana';
  } else if (fol === 'fronds_pinnate' || params.engine === 'palm') {
    if (pid.includes('cycad') || pid.includes('sago')) {
      matchId = 'cica_palma_primitiva';
    } else if (pid.includes('phoenix') || pid.includes('date') || pid.includes('datilera')) {
      matchId = 'palma_datilera_phoenix';
    } else if (pid.includes('queen') || pid.includes('syagrus') || pid.includes('reina')) {
      matchId = 'palma_reina_syagrus';
    } else {
      matchId = 'palma_pinnada_coco';
    }
  } else if (fol === 'fronds_fern') {
    matchId = 'helecho_fronda';
  } else if (fol === 'bamboo_lance') {
    matchId = 'sauce_lanceolada';
  } else if (fol === 'succulent_rosette' || params.engine === 'rosette' || params.engine === 'cactus') {
    if (pid.includes('agave') || pid.includes('yucca') || pid.includes('dragon') || pid.includes('drago')) {
      matchId = 'agave_espada';
    } else if (pid.includes('jade') || pid.includes('crassula')) {
      matchId = 'crassula_jade';
    } else {
      matchId = 'echeveria_carnosa';
    }
  } else if (fol === 'broadleaf_ginkgo') {
    matchId = 'ginkgo_abanico';
  } else if (fol === 'broadleaf_palmate') {
    matchId = pid.includes('maple') || pid.includes('arce') || pid.includes('sweetgum')
      ? 'arce_palmeado'
      : 'castano_palmeada';
  } else if (fol === 'broadleaf_lobed') {
    if (pid.includes('maple') || pid.includes('arce')) {
      matchId = 'arce_palmeado';
    } else if (pid.includes('red') || pid.includes('rojo') || pid.includes('autumn')) {
      matchId = 'roble_rojo_otono';
    } else {
      matchId = 'roble_lobulado';
    }
  } else if (fol === 'broadleaf_heart') {
    matchId = pid.includes('poplar') || pid.includes('aspen') || pid.includes('alamo')
      ? 'alamo_deltoide'
      : 'tilo_corazon';
  } else if (fol === 'broadleaf_lanceolate' || fol === 'weeping_strands') {
    if (pid.includes('olive') || pid.includes('olivo')) {
      matchId = 'olivo_plateada';
    } else if (pid.includes('eucalyp') || pid.includes('gum')) {
      matchId = 'eucalipto_falcada';
    } else {
      matchId = 'sauce_lanceolada';
    }
  } else if (fol === 'broadleaf_ovate' || fol === 'blossom_clusters' || fol === 'berry_clusters') {
    if (pid.includes('birch') || pid.includes('abedul')) {
      matchId = 'abedul_aserrada';
    } else if (pid.includes('beech') || pid.includes('haya')) {
      matchId = 'haya_rugosa';
    } else if (pid.includes('baobab') || pid.includes('bottle')) {
      matchId = 'castano_palmeada';
    } else {
      matchId = 'laurel_encerado';
    }
  } else if (fol.startsWith('alien_')) {
    matchId = 'caladium_venas_rosa';
  }

  const base = LEAF_LIBRARY_PRESETS.find((l) => l.id === matchId) || DEFAULT_CUSTOM_LEAF_DESIGN;
  return {
    ...base,
    profile: base.profile.map((pt) => ({ ...pt })),
    colorBase: params.colorLeafMain || base.colorBase,
    colorTip: params.colorLeafTip || base.colorTip,
    colorEdge: params.colorFlower || base.colorEdge,
    ...(fol === 'needles_fascicle'
      ? { lobeCount: Math.max(6, Math.min(14, (params.fascicleCount || 3) * 3)) }
      : {}),
  };
}

/**
 * Interpolates half-width of the custom leaf profile at normalized position v in [0, 1].
 * Applies margin serrations/lobes and marginal fenestration notches consistently across 2D & 3D.
 */
export function sampleLeafSideWidth(
  leaf: CustomLeafDesign,
  vRaw: number,
  side: 'left' | 'right'
): number {
  const v = Math.max(0, Math.min(1, vRaw));
  const pts =
    leaf.profile && leaf.profile.length >= 2 ? leaf.profile : DEFAULT_CUSTOM_LEAF_DESIGN.profile;

  let baseW = 0;
  if (v <= pts[0].v) {
    baseW = leaf.symmetric ? pts[0].right : pts[0][side];
  } else if (v >= pts[pts.length - 1].v) {
    const last = pts[pts.length - 1];
    baseW = leaf.symmetric ? last.right : last[side];
  } else {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      if (v >= a.v && v <= b.v) {
        const span = Math.max(1e-5, b.v - a.v);
        const t = (v - a.v) / span;
        const smoothT = t * t * (3 - 2 * t);
        const wa = leaf.symmetric ? a.right : a[side];
        const wb = leaf.symmetric ? b.right : b[side];
        baseW = wa + (wb - wa) * smoothT;
        break;
      }
    }
  }

  // Margin modulation away from base stem and extreme apex tip
  const fade = Math.sin(v * Math.PI);
  const depth = Math.max(0, Math.min(0.65, leaf.marginDepth || 0));
  const freq = Math.max(2, leaf.marginFrequency || 7);

  if (fade > 0.04 && depth > 0.002 && leaf.marginStyle !== 'entire') {
    const phase = v * freq;
    const saw = phase - Math.floor(phase);
    let mod = 0;
    switch (leaf.marginStyle) {
      case 'serrated':
        mod = (saw * 2 - 1) * depth * 0.55;
        break;
      case 'doubly_serrated': {
        const sub = (phase * 2.0 - Math.floor(phase * 2.0)) * 2 - 1;
        mod = ((saw * 2 - 1) * 0.65 + sub * 0.35) * depth * 0.65;
        break;
      }
      case 'spiny_dentate': {
        const cusp = Math.pow(Math.abs(Math.sin(phase * Math.PI)), 2.2) * 2 - 1;
        mod = cusp * depth * 0.72;
        break;
      }
      case 'undulate':
        mod = Math.sin(phase * Math.PI * 2) * depth * 0.52;
        break;
      case 'sinuate_lobed': {
        const sinLobe = Math.sin(phase * Math.PI * 2);
        mod = (sinLobe >= 0 ? Math.pow(sinLobe, 0.7) : -Math.pow(-sinLobe, 0.7)) * depth * 0.85;
        break;
      }
      case 'acutely_lobed': {
        const tri = 1 - Math.abs((phase % 1) * 2 - 1) * 2;
        mod = tri * depth * 0.92;
        break;
      }
    }
    baseW = Math.max(0.01, baseW * (1 + mod * fade));
  }

  // Marginal fenestration splits (Monstera style notches along left/right edges)
  const fenCount = Math.max(0, Math.min(5, Math.round(leaf.fenestrationCount || 0)));
  if (fenCount > 0 && v > 0.16 && v < 0.88) {
    const fenDepth = Math.max(0.05, Math.min(0.75, leaf.fenestrationDepth || 0.45));
    const sideShift = side === 'left' ? 0.03 : 0.0;
    for (let f = 0; f < fenCount; f++) {
      const centerV = 0.25 + ((f + 0.5) / fenCount) * 0.56 + sideShift;
      const dist = Math.abs(v - centerV);
      const notchHalfSpan = 0.055;
      if (dist < notchHalfSpan) {
        const notchFactor = Math.cos((dist / notchHalfSpan) * Math.PI * 0.5);
        baseW *= 1 - fenDepth * Math.pow(notchFactor, 1.35);
      }
    }
  }

  return Math.max(0, baseW);
}

export function loadSavedCustomLeaves(): CustomLeafDesign[] {
  try {
    const raw = localStorage.getItem(CUSTOM_LEAF_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is CustomLeafDesign => Boolean(item && typeof item.id === 'string' && typeof item.name === 'string'))
      .map((item) => ({ ...DEFAULT_CUSTOM_LEAF_DESIGN, ...item, isBuiltin: false }));
  } catch {
    return [];
  }
}

export function saveCustomLeafToLibrary(leaf: CustomLeafDesign): CustomLeafDesign[] {
  const existing = loadSavedCustomLeaves();
  const cleanName = (leaf.name || 'Hoja Personalizada').trim().slice(0, 64);
  const toStore: CustomLeafDesign = {
    ...DEFAULT_CUSTOM_LEAF_DESIGN,
    ...leaf,
    id:
      leaf.id && !leaf.isBuiltin && leaf.id.startsWith('leaf_user_')
        ? leaf.id
        : `leaf_user_${Date.now()}_${Math.floor(Math.random() * 900 + 100)}`,
    name: cleanName,
    category: 'user_custom',
    isBuiltin: false,
    createdAt: leaf.createdAt || Date.now(),
  };
  const next = [toStore, ...existing.filter((e) => e.id !== toStore.id && e.name.toLowerCase() !== cleanName.toLowerCase())];
  try {
    localStorage.setItem(CUSTOM_LEAF_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore quota errors
  }
  return next;
}

export function deleteCustomLeafFromLibrary(id: string): CustomLeafDesign[] {
  const existing = loadSavedCustomLeaves();
  const next = existing.filter((e) => e.id !== id);
  try {
    localStorage.setItem(CUSTOM_LEAF_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

export function getAllLibraryLeaves(): CustomLeafDesign[] {
  return [...loadSavedCustomLeaves(), ...LEAF_LIBRARY_PRESETS];
}

const LEAF_PREVIEW_CACHE = new Map<string, string>();
const MAX_LEAF_PREVIEW_CACHE = 80;

export function sampleSpecialPolarMultiplier(
  leaf: CustomLeafDesign,
  uRaw: number,
  side: 'left' | 'right'
): number {
  const mults = leaf.polarContourMultipliers;
  if (!mults || mults.length < 2) return 1.0;
  const u = Math.max(0, Math.min(1, uRaw));
  const scaled = u * (mults.length - 1);
  const i0 = Math.min(mults.length - 1, Math.floor(scaled));
  const i1 = Math.min(mults.length - 1, i0 + 1);
  const frac = scaled - i0;
  const smoothF = frac * frac * (3 - 2 * frac);
  const w0 = leaf.symmetric ? mults[i0].right : mults[i0][side];
  const w1 = leaf.symmetric ? mults[i1].right : mults[i1][side];
  return Math.max(0.18, Math.min(1.85, w0 + (w1 - w0) * smoothF));
}

export function getSpecialPolarPoint2D(
  leaf: CustomLeafDesign,
  uSide: number,
  side: 'left' | 'right',
  cx: number,
  baseY: number,
  lenPx: number,
  widthFactor = 1.0,
  applyPolarScale = true
): { x: number; y: number; ox: number; oy: number } {
  const halfMaxPx = lenPx * Math.max(0.14, leaf.aspectRatio) * 0.5 * widthFactor;
  const scaleMult = applyPolarScale ? sampleSpecialPolarMultiplier(leaf, uSide, side) : 1.0;

  if (leaf.isPeltateRound) {
    const r = Math.min(lenPx * 0.44, halfMaxPx * 1.15);
    const centerY = baseY - lenPx * 0.52;
    const wave =
      leaf.marginStyle === 'undulate'
        ? 1 + Math.sin(uSide * Math.PI * Math.max(4, leaf.marginFrequency)) * (leaf.marginDepth || 0.08) * 0.45
        : 1;
    const ang = side === 'right' ? Math.PI * 0.5 - uSide * Math.PI : Math.PI * 0.5 + uSide * Math.PI;
    const rad = r * wave * scaleMult;
    return {
      x: cx + Math.cos(ang) * rad,
      y: centerY + Math.sin(ang) * rad * 0.94,
      ox: cx,
      oy: centerY,
    };
  }

  if (leaf.isPalmateStar) {
    const lobes = Math.max(3, Math.min(7, Math.round(leaf.lobeCount || 5)));
    const centerY = baseY - lenPx * 0.24;
    const t = side === 'right' ? 1.0 - uSide * 0.5 : uSide * 0.5;
    const ang = (t - 0.5) * Math.PI * 1.48;
    const lobePhase = Math.cos(t * lobes * Math.PI - Math.PI * 0.5);
    const lobeR = 0.46 + 0.54 * Math.pow(Math.max(0.05, Math.abs(Math.sin(t * lobes * Math.PI))), 0.62);
    const tooth =
      leaf.marginStyle !== 'entire'
        ? Math.sin(t * lobes * 6 * Math.PI) * (leaf.marginDepth || 0.12) * 0.35
        : 0;
    const rad =
      lenPx * 0.82 * (lobeR + tooth) * (1 - Math.abs(t - 0.5) * 0.28 + lobePhase * 0.02) * scaleMult;
    return {
      x: cx + Math.sin(ang) * rad * (widthFactor * 0.72),
      y: centerY - Math.cos(ang) * rad * 0.86,
      ox: cx,
      oy: centerY,
    };
  }

  // isFanNotched
  const t = side === 'right' ? 1.0 - uSide * 0.5 : uSide * 0.5;
  const ang = (t - 0.5) * 1.7;
  const notch = 1 - Math.exp(-Math.pow((t - 0.5) * 7.5, 2)) * 0.24;
  const r = lenPx * 0.9 * notch * scaleMult;
  return {
    x: cx + Math.sin(ang) * r * Math.max(0.65, leaf.aspectRatio * 0.95) * widthFactor,
    y: baseY - Math.cos(ang) * r * 0.92,
    ox: cx,
    oy: baseY,
  };
}

export interface LeafEditHandle2D {
  idx: number;
  u: number;
  side: 'left' | 'right';
  x: number;
  y: number;
  ox: number;
  oy: number;
  isEndpoint: boolean;
  mode: 'polar' | 'profile';
}

/**
 * Computes exact interactive 2D node handles aligned 1:1 with the rendered leaf contour
 * across simple, serrated/lobed/fenestrated, palmate star, fan-notched, peltate, and compound leaves.
 */
export function getLeafContourHandles2D(
  leaf: CustomLeafDesign,
  cx: number,
  bladeBaseY: number,
  lenPx: number
): LeafEditHandle2D[] {
  const handles: LeafEditHandle2D[] = [];
  if (leaf.isNeedleSpray) return handles;

  // Determine transform & target blade dimensions matching drawLeafDesignOnCanvas
  let targetCx = cx;
  let targetBaseY = bladeBaseY;
  let targetLenPx = lenPx;
  let targetWidthFactor = 1.0;
  let rotAng = 0;

  if (leaf.compoundMode === 'palmate_compound' || leaf.compoundMode === 'trifoliate') {
    const count =
      leaf.compoundMode === 'trifoliate' ? 3 : Math.max(5, Math.min(11, Math.round(leaf.lobeCount || 5)));
    targetLenPx = lenPx * 0.9;
    targetWidthFactor = count >= 8 ? 0.52 : 0.72;
  } else if (leaf.compoundMode === 'pinnate_compound') {
    const pairs = Math.max(2, Math.min(14, Math.round(leaf.leafletPairs || 4)));
    const pIdx = Math.floor(pairs / 2);
    const tP = (pIdx + 0.55) / (pairs + 0.9);
    const env = pairs >= 8 ? Math.sin(Math.pow(tP, 0.75) * Math.PI * 0.85 + 0.15) : 1.0 - (pIdx / (pairs + 1)) * 0.22;
    targetBaseY = bladeBaseY - tP * lenPx * 0.92;
    targetLenPx = lenPx * (pairs >= 8 ? 0.42 : 0.34) * env;
    targetWidthFactor = pairs >= 8 ? 0.62 : 0.75;
    rotAng = pairs >= 8 ? 1.15 - tP * 0.48 : 1.08;
  }

  const transformPt = (lx: number, ly: number): { x: number; y: number } => {
    if (Math.abs(rotAng) < 1e-4) return { x: lx, y: ly };
    const dx = lx - targetCx;
    const dy = ly - targetBaseY;
    const c = Math.cos(rotAng);
    const s = Math.sin(rotAng);
    return {
      x: targetCx + dx * c - dy * s,
      y: targetBaseY + dx * s + dy * c,
    };
  };

  if (leaf.isPalmateStar || leaf.isFanNotched || leaf.isPeltateRound) {
    const count = leaf.isPalmateStar
      ? Math.max(4, Math.min(7, Math.round(leaf.lobeCount || 5)) + 1)
      : 9;
    for (let i = 0; i < count; i++) {
      const u = count === 1 ? 0 : i / (count - 1);
      const pr = getSpecialPolarPoint2D(leaf, u, 'right', targetCx, targetBaseY, targetLenPx, targetWidthFactor, true);
      const tr = transformPt(pr.x, pr.y);
      const orPt = transformPt(pr.ox, pr.oy);
      handles.push({
        idx: i,
        u,
        side: 'right',
        x: tr.x,
        y: tr.y,
        ox: orPt.x,
        oy: orPt.y,
        isEndpoint: i === 0 || i === count - 1,
        mode: 'polar',
      });
      if (!leaf.symmetric && i > 0 && i < count - 1) {
        const pl = getSpecialPolarPoint2D(leaf, u, 'left', targetCx, targetBaseY, targetLenPx, targetWidthFactor, true);
        const tl = transformPt(pl.x, pl.y);
        handles.push({
          idx: i,
          u,
          side: 'left',
          x: tl.x,
          y: tl.y,
          ox: orPt.x,
          oy: orPt.y,
          isEndpoint: false,
          mode: 'polar',
        });
      }
    }
    return handles;
  }

  const halfMaxPx = targetLenPx * Math.max(0.14, leaf.aspectRatio) * 0.5 * targetWidthFactor;
  const asymShiftPx = (leaf.asymmetry || 0) * targetLenPx * 0.25;
  const pts = leaf.profile;
  pts.forEach((pt, idx) => {
    const yLocal = targetBaseY - pt.v * targetLenPx;
    const midX = targetCx + Math.sin(pt.v * Math.PI) * asymShiftPx;
    const xrLocal = midX + sampleLeafSideWidth(leaf, pt.v, 'right') * halfMaxPx;
    const tr = transformPt(xrLocal, yLocal);
    const originT = transformPt(midX, yLocal);
    handles.push({
      idx,
      u: pt.v,
      side: 'right',
      x: tr.x,
      y: tr.y,
      ox: originT.x,
      oy: originT.y,
      isEndpoint: idx === 0 || idx === pts.length - 1,
      mode: 'profile',
    });
    if (!leaf.symmetric && idx > 0 && idx < pts.length - 1) {
      const xlLocal = midX - sampleLeafSideWidth(leaf, pt.v, 'left') * halfMaxPx;
      const tl = transformPt(xlLocal, yLocal);
      handles.push({
        idx,
        u: pt.v,
        side: 'left',
        x: tl.x,
        y: tl.y,
        ox: originT.x,
        oy: originT.y,
        isEndpoint: false,
        mode: 'profile',
      });
    }
  });
  return handles;
}

function traceSingleBlade2D(
  ctx: CanvasRenderingContext2D,
  leaf: CustomLeafDesign,
  cx: number,
  baseY: number,
  lenPx: number,
  widthFactor = 1.0
): void {
  const halfMaxPx = lenPx * Math.max(0.14, leaf.aspectRatio) * 0.5 * widthFactor;
  const asymShiftPx = (leaf.asymmetry || 0) * lenPx * 0.25;

  if (leaf.isPeltateRound) {
    ctx.beginPath();
    const steps = 40;
    for (let i = 0; i <= steps; i++) {
      const a = i / steps;
      const side: 'left' | 'right' = a <= 0.5 ? 'right' : 'left';
      const uSide = a <= 0.5 ? a * 2 : (1 - a) * 2;
      const pt = getSpecialPolarPoint2D(leaf, uSide, side, cx, baseY, lenPx, widthFactor, true);
      if (i === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    }
    ctx.closePath();
    return;
  }

  if (leaf.isPalmateStar) {
    ctx.beginPath();
    ctx.moveTo(cx, baseY);
    const steps = 56;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const side: 'left' | 'right' = t <= 0.5 ? 'left' : 'right';
      const uSide = t <= 0.5 ? t * 2 : (1.0 - t) * 2;
      const pt = getSpecialPolarPoint2D(leaf, uSide, side, cx, baseY, lenPx, widthFactor, true);
      ctx.lineTo(pt.x, pt.y);
    }
    ctx.closePath();
    return;
  }

  if (leaf.isFanNotched) {
    ctx.beginPath();
    ctx.moveTo(cx, baseY);
    const steps = 36;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const side: 'left' | 'right' = t <= 0.5 ? 'left' : 'right';
      const uSide = t <= 0.5 ? t * 2 : (1.0 - t) * 2;
      const pt = getSpecialPolarPoint2D(leaf, uSide, side, cx, baseY, lenPx, widthFactor, true);
      ctx.lineTo(pt.x, pt.y);
    }
    ctx.closePath();
    return;
  }

  const samples = 44;
  ctx.beginPath();
  ctx.moveTo(cx, baseY);
  for (let i = 0; i <= samples; i++) {
    const v = i / samples;
    const rw = sampleLeafSideWidth(leaf, v, 'right') * halfMaxPx;
    const midX = cx + Math.sin(v * Math.PI) * asymShiftPx;
    ctx.lineTo(midX + rw, baseY - v * lenPx);
  }
  for (let i = samples; i >= 0; i--) {
    const v = i / samples;
    const lw = sampleLeafSideWidth(leaf, v, 'left') * halfMaxPx;
    const midX = cx + Math.sin(v * Math.PI) * asymShiftPx;
    ctx.lineTo(midX - lw, baseY - v * lenPx);
  }
  ctx.closePath();
}

function paintLeafBladeVisual(
  ctx: CanvasRenderingContext2D,
  leaf: CustomLeafDesign,
  cx: number,
  baseY: number,
  lenPx: number,
  widthFactor = 1.0
): void {
  ctx.save();
  traceSingleBlade2D(ctx, leaf, cx, baseY, lenPx, widthFactor);

  // Subtle 3D thickness edge depth shadow
  if ((leaf.thickness || 0) > 0.04) {
    ctx.save();
    ctx.translate(2.5, 3.2);
    ctx.fillStyle = 'rgba(2, 6, 23, 0.55)';
    ctx.fill();
    ctx.strokeStyle = leaf.colorEdge || leaf.colorBase;
    ctx.lineWidth = Math.max(1.5, leaf.thickness * 4.5);
    ctx.stroke();
    ctx.restore();
    traceSingleBlade2D(ctx, leaf, cx, baseY, lenPx, widthFactor);
  }

  const grad = ctx.createLinearGradient(cx, baseY, cx, baseY - lenPx);
  grad.addColorStop(0, leaf.colorBase);
  grad.addColorStop(1, leaf.colorTip);
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.save();
  ctx.clip();

  // Shader overlays
  if (leaf.shaderStyle === 'variegated_marble') {
    ctx.fillStyle = leaf.colorVariegation || '#fef3c7';
    ctx.globalAlpha = 0.72;
    const blobs = [
      [0.24, 0.34, 0.16, 0.24],
      [-0.22, 0.56, 0.2, 0.14],
      [0.14, 0.72, 0.12, 0.16],
    ];
    blobs.forEach(([bx, by, rx, ry]) => {
      ctx.beginPath();
      ctx.ellipse(cx + bx * lenPx * 0.5, baseY - by * lenPx, rx * lenPx * 0.5, ry * lenPx * 0.5, 0.4, 0, Math.PI * 2);
      ctx.fill();
    });
  } else if (leaf.shaderStyle === 'polka_spotted') {
    ctx.fillStyle = leaf.colorVariegation || '#f43f5e';
    ctx.globalAlpha = 0.85;
    for (let s = 0; s < 12; s++) {
      const a = s * 2.39996;
      const rad = ((s % 4) + 1) * lenPx * 0.065;
      const px = cx + Math.cos(a) * rad * 0.9;
      const py = baseY - (0.2 + (s / 12) * 0.65) * lenPx;
      ctx.beginPath();
      ctx.arc(px, py, lenPx * 0.032, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (leaf.shaderStyle === 'pruinose_frost') {
    ctx.fillStyle = 'rgba(226, 232, 240, 0.28)';
    ctx.fillRect(cx - lenPx, baseY - lenPx, lenPx * 2, lenPx);
  } else if (leaf.shaderStyle === 'iridescent_tropical') {
    const irGrad = ctx.createLinearGradient(cx - lenPx * 0.4, baseY - lenPx, cx + lenPx * 0.4, baseY);
    irGrad.addColorStop(0, 'rgba(56, 189, 248, 0.38)');
    irGrad.addColorStop(0.5, 'rgba(16, 185, 129, 0.12)');
    irGrad.addColorStop(1, 'rgba(139, 92, 246, 0.28)');
    ctx.fillStyle = irGrad;
    ctx.fillRect(cx - lenPx, baseY - lenPx, lenPx * 2, lenPx);
  } else if (leaf.shaderStyle === 'glossy_waxy' || leaf.shaderStyle === 'dewy_droplets') {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.beginPath();
    ctx.ellipse(cx - lenPx * 0.14, baseY - lenPx * 0.56, lenPx * 0.1, lenPx * 0.26, -0.35, 0, Math.PI * 2);
    ctx.fill();
  }

  // Venation pattern inside clipped blade
  ctx.globalAlpha = leaf.shaderStyle === 'neon_veins' ? 0.95 : 0.68;
  ctx.strokeStyle = leaf.colorVein || '#bef264';
  ctx.lineWidth = leaf.shaderStyle === 'neon_veins' ? 1.8 : 1.1;
  ctx.lineCap = 'round';
  const asymShiftPx = (leaf.asymmetry || 0) * lenPx * 0.25;

  if (leaf.venation === 'radial' || leaf.isPeltateRound) {
    const centerY = baseY - lenPx * 0.52;
    for (let r = 0; r < 8; r++) {
      const a = (r / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx, centerY);
      ctx.lineTo(cx + Math.cos(a) * lenPx * 0.38, centerY + Math.sin(a) * lenPx * 0.36);
      ctx.stroke();
    }
  } else if (leaf.venation === 'dichotomous' || leaf.isFanNotched) {
    for (let r = -3; r <= 3; r++) {
      const a = r * 0.23;
      ctx.beginPath();
      ctx.moveTo(cx, baseY);
      ctx.lineTo(cx + Math.sin(a) * lenPx * 0.78, baseY - Math.cos(a) * lenPx * 0.78);
      ctx.stroke();
    }
  } else if (leaf.venation === 'parallel') {
    for (let k = -2; k <= 2; k++) {
      ctx.beginPath();
      ctx.moveTo(cx + k * 2, baseY - 2);
      ctx.quadraticCurveTo(
        cx + k * lenPx * Math.max(0.08, leaf.aspectRatio * 0.14) + asymShiftPx,
        baseY - lenPx * 0.5,
        cx,
        baseY - lenPx * 0.94
      );
      ctx.stroke();
    }
  } else if (leaf.venation === 'palmate' || leaf.isPalmateStar) {
    [-0.78, -0.4, 0, 0.4, 0.78].forEach((a) => {
      ctx.beginPath();
      ctx.moveTo(cx, baseY - lenPx * 0.1);
      ctx.lineTo(cx + Math.sin(a) * lenPx * 0.45, baseY - lenPx * 0.1 - Math.cos(a) * lenPx * 0.62);
      ctx.stroke();
    });
  } else {
    // Pinnate / Rugose
    ctx.beginPath();
    ctx.moveTo(cx, baseY);
    ctx.quadraticCurveTo(cx + asymShiftPx, baseY - lenPx * 0.5, cx, baseY - lenPx * 0.96);
    ctx.stroke();
    const veinPairs = 6;
    const halfMaxPx = lenPx * Math.max(0.14, leaf.aspectRatio) * 0.44 * widthFactor;
    for (let i = 1; i <= veinPairs; i++) {
      const v = i / (veinPairs + 1.2);
      const vx = cx + Math.sin(v * Math.PI) * asymShiftPx;
      const vy = baseY - v * lenPx;
      const span = Math.sin(v * Math.PI) * halfMaxPx * 0.72;
      ctx.beginPath();
      ctx.moveTo(vx, vy);
      ctx.quadraticCurveTo(vx + span * 0.5, vy - lenPx * 0.04, vx + span, vy - lenPx * 0.11);
      ctx.moveTo(vx, vy);
      ctx.quadraticCurveTo(vx - span * 0.5, vy - lenPx * 0.04, vx - span, vy - lenPx * 0.11);
      ctx.stroke();
    }
  }

  // Dew drops overlay
  if (leaf.shaderStyle === 'dewy_droplets') {
    ctx.globalAlpha = 0.92;
    [
      [-0.12, 0.44, 3.2],
      [0.14, 0.64, 2.5],
      [-0.06, 0.74, 2.0],
    ].forEach(([dx, dy, r]) => {
      const px = cx + dx * lenPx;
      const py = baseY - dy * lenPx;
      ctx.fillStyle = 'rgba(224, 242, 254, 0.78)';
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(px - r * 0.3, py - r * 0.3, r * 0.35, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  ctx.restore();

  // Outer stroke / picotee edge highlight
  traceSingleBlade2D(ctx, leaf, cx, baseY, lenPx, widthFactor);
  ctx.strokeStyle =
    leaf.shaderStyle === 'picotee_edge'
      ? leaf.colorEdge || '#f43f5e'
      : 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = leaf.shaderStyle === 'picotee_edge' ? 2.4 : 1.0;
  ctx.stroke();
  ctx.restore();
}

export function drawLeafDesignOnCanvas(
  ctx: CanvasRenderingContext2D,
  leaf: CustomLeafDesign,
  w: number,
  h: number
): void {
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#090f18';
  ctx.fillRect(0, 0, w, h);

  const cx = w * 0.5;
  const petiolePx = Math.max(4, h * 0.14 * ((leaf.petioleLength || 0.14) / 0.2));
  const bladeBaseY = h - petiolePx - 8;
  const lenPx = Math.max(24, bladeBaseY - 12);

  // Petiole / woody shoot stem
  ctx.save();
  ctx.strokeStyle = leaf.isNeedleSpray ? leaf.colorVein || '#7c4d2b' : leaf.colorBase;
  ctx.lineWidth = Math.max(2, w * (leaf.isNeedleSpray ? 0.045 : 0.025));
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, h - 4);
  ctx.lineTo(cx, bladeBaseY + 2);
  ctx.stroke();
  ctx.restore();

  if (leaf.isNeedleSpray) {
    const count = Math.max(5, Math.min(15, Math.round(leaf.lobeCount || 9)));
    // Sheath collar at base of needle brush
    ctx.save();
    ctx.fillStyle = leaf.colorVein || '#8c5a32';
    ctx.beginPath();
    ctx.ellipse(cx, bladeBaseY, Math.max(3, w * 0.06), Math.max(4, h * 0.05), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    for (let i = 0; i < count; i++) {
      const frac = count === 1 ? 0 : i / (count - 1) - 0.5;
      const spread = (leaf.attachAngleDeg || 36) / 36;
      const ang = frac * 1.45 * Math.max(0.6, Math.min(1.3, spread));
      const subLen = lenPx * (0.98 - Math.abs(frac) * 0.26);
      const grad = ctx.createLinearGradient(0, 0, 0, -subLen);
      grad.addColorStop(0, leaf.colorBase);
      grad.addColorStop(1, leaf.colorTip);
      ctx.save();
      ctx.translate(cx, bladeBaseY);
      ctx.rotate(ang);
      ctx.fillStyle = grad;
      const hw = Math.max(1.2, w * Math.max(0.014, leaf.aspectRatio * 0.22));
      ctx.beginPath();
      ctx.moveTo(-hw, 0);
      ctx.lineTo(hw, 0);
      ctx.lineTo(0, -subLen);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    return;
  }

  if (leaf.compoundMode === 'palmate_compound' || leaf.compoundMode === 'trifoliate') {
    const count = leaf.compoundMode === 'trifoliate' ? 3 : Math.max(5, Math.min(11, Math.round(leaf.lobeCount || 5)));
    const originY = bladeBaseY;
    for (let i = 0; i < count; i++) {
      const frac = count === 1 ? 0 : i / (count - 1) - 0.5;
      const ang = frac * (leaf.compoundMode === 'trifoliate' ? 1.35 : count >= 8 ? 2.45 : 1.9);
      const subLen = lenPx * (0.9 - Math.abs(frac) * 0.34);
      ctx.save();
      ctx.translate(cx, originY);
      ctx.rotate(ang);
      paintLeafBladeVisual(ctx, leaf, 0, 0, subLen, count >= 8 ? 0.52 : 0.72);
      ctx.restore();
    }
    return;
  }

  if (leaf.compoundMode === 'pinnate_compound') {
    const pairs = Math.max(2, Math.min(14, Math.round(leaf.leafletPairs || 4)));
    ctx.save();
    ctx.strokeStyle = leaf.colorVein || '#84cc16';
    ctx.lineWidth = Math.max(1.5, w * 0.018);
    ctx.beginPath();
    ctx.moveTo(cx, bladeBaseY);
    ctx.lineTo(cx, bladeBaseY - lenPx * 0.90);
    ctx.stroke();
    ctx.restore();

    for (let p = 0; p < pairs; p++) {
      const tP = (p + 0.55) / (pairs + 0.9);
      const py = bladeBaseY - tP * lenPx * 0.92;
      const env = pairs >= 8 ? Math.sin(Math.pow(tP, 0.75) * Math.PI * 0.85 + 0.15) : 1.0 - (p / (pairs + 1)) * 0.22;
      const subLen = lenPx * (pairs >= 8 ? 0.42 : 0.34) * env;
      const rotAng = pairs >= 8 ? 1.15 - tP * 0.48 : 1.08;
      for (const dir of [-1, 1]) {
        ctx.save();
        ctx.translate(cx, py);
        ctx.rotate(dir * rotAng);
        paintLeafBladeVisual(ctx, leaf, 0, 0, subLen, pairs >= 8 ? 0.62 : 0.75);
        ctx.restore();
      }
    }
    ctx.save();
    ctx.translate(cx, bladeBaseY - lenPx * 0.82);
    paintLeafBladeVisual(ctx, leaf, 0, 0, lenPx * 0.24, pairs >= 8 ? 0.62 : 0.75);
    ctx.restore();
    return;
  }

  paintLeafBladeVisual(ctx, leaf, cx, bladeBaseY, lenPx, 1.0);
}

export function renderLeafPreviewDataUrl(leaf: CustomLeafDesign, size = 96): string {
  if (typeof document === 'undefined') return '';
  const polarKey = leaf.polarContourMultipliers
    ? leaf.polarContourMultipliers.map((m) => `${m.left.toFixed(2)},${m.right.toFixed(2)}`).join('|')
    : '';
  const cacheKey = `${leaf.id}:${size}:${leaf.shaderStyle}:${leaf.marginStyle}:${leaf.venation}:${leaf.compoundMode}:${leaf.symmetric ? 1 : 0}:${leaf.isNeedleSpray ? 1 : 0}:${leaf.lobeCount}:${leaf.leafletPairs}:${leaf.colorBase}:${leaf.colorTip}:${leaf.colorVein}:${leaf.colorEdge}:${leaf.colorVariegation}:${leaf.thickness.toFixed(2)}:${leaf.aspectRatio.toFixed(2)}:${leaf.fenestrationCount}:${leaf.profile.map((p) => `${p.left.toFixed(2)},${p.right.toFixed(2)}`).join('|')}:${polarKey}`;
  const hit = LEAF_PREVIEW_CACHE.get(cacheKey);
  if (hit) return hit;

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  drawLeafDesignOnCanvas(ctx, leaf, size, size);
  const url = canvas.toDataURL('image/png');
  if (LEAF_PREVIEW_CACHE.size >= MAX_LEAF_PREVIEW_CACHE) {
    const oldest = LEAF_PREVIEW_CACHE.keys().next().value;
    if (oldest) LEAF_PREVIEW_CACHE.delete(oldest);
  }
  LEAF_PREVIEW_CACHE.set(cacheKey, url);
  return url;
}
