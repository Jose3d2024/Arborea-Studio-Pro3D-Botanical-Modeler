/**
 * Generates docs/parts-library/parts_manifest.json from the real type unions,
 * curated metadata and procedural builders shipped with Arborea Studio Pro.
 *
 * Run with:  npm.cmd run catalog:export
 *
 * The manifest is the single source of truth for any AI that wants to:
 *   1) compose a new species from existing part IDs, or
 *   2) program a brand-new part and register it in the library.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  BARK_TYPE_META,
  CANOPY_ELEMENT_META,
  CURATED_BARK_TYPES,
  HANGING_ELEMENT_META,
  SPECIES_CATALOG,
  STEM_STRUCTURE_META,
  SURFACE_ELEMENT_META,
  SYNTHESIZED_BASAL_META,
  SYNTHESIZED_TIP_META,
  TONAL_PALETTE_PRESETS,
  TONAL_SHADER_META,
} from '../src/data/speciesCatalog';
import { DEFAULT_CUSTOM_ELEMENT } from '../src/engine/composedElementGenerator';
import type {
  BarkType,
  CanopyElementType,
  HangingElementType,
  StemStructureType,
  SurfaceElementType,
  SynthesizedBasalFoliageType,
  SynthesizedTipPrimitive,
  TonalShaderMode,
} from '../src/types/botany';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BOTANY_PATH = path.join(ROOT, 'src', 'types', 'botany.ts');
const OUT_DIR = path.join(ROOT, 'docs', 'parts-library');
const OUT_FILE = path.join(OUT_DIR, 'parts_manifest.json');

const ENGINE_FILES = {
  composed: path.join(ROOT, 'src', 'engine', 'composedElementGenerator.ts'),
  tree: path.join(ROOT, 'src', 'engine', 'treeGenerator.ts'),
  textures: path.join(ROOT, 'src', 'engine', 'proceduralTextures.ts'),
  aiDesigner: path.join(ROOT, 'src', 'utils', 'aiPlantDesigner.ts'),
} as const;

type CategoryId =
  | 'stem'
  | 'canopy'
  | 'surface'
  | 'hanging'
  | 'tip'
  | 'basal'
  | 'bark'
  | 'tonal';

interface CategoryConfig {
  id: CategoryId;
  typeName: string;
  idField: keyof typeof DEFAULT_CUSTOM_ELEMENT | 'barkType' | 'tonalMode';
  renderKind: 'stem' | 'canopy' | 'surface' | 'hanging' | 'tip' | 'basal' | 'bark' | 'tonal';
  params: string[];
  engineFiles: Array<keyof typeof ENGINE_FILES>;
}

const CATEGORIES: CategoryConfig[] = [
  {
    id: 'stem',
    typeName: 'StemStructureType',
    idField: 'stemStructure',
    renderKind: 'stem',
    params: [
      'stemCount',
      'spiralTurns',
      'spiralArms',
      'trunkBentS',
      'branchSpread',
      'branchDroop',
      'thornDensity',
      'thornLength',
    ],
    engineFiles: ['composed'],
  },
  {
    id: 'canopy',
    typeName: 'CanopyElementType',
    idField: 'canopyElement',
    renderKind: 'canopy',
    params: [
      'synthesizedHeadTopology',
      'petalContourProfile',
      'latheProfileRadii',
      'petalCupping',
      'petalTwistDeg',
      'petalMarginWave',
      'petalOpenness',
      'lobeCount',
      'cupDepth',
      'padLayers',
      'umbelRayCount',
      'umbelSphereRatio',
      'tipBubbleScale',
      'capDomeHeight',
      'capSpotDensity',
      'gillCount',
    ],
    engineFiles: ['composed'],
  },
  {
    id: 'surface',
    typeName: 'SurfaceElementType',
    idField: 'surfaceElement',
    renderKind: 'surface',
    params: ['thornDensity', 'thornLength'],
    engineFiles: ['composed'],
  },
  {
    id: 'hanging',
    typeName: 'HangingElementType',
    idField: 'hangingElement',
    renderKind: 'hanging',
    params: ['filamentCount', 'filamentLength'],
    engineFiles: ['composed'],
  },
  {
    id: 'tip',
    typeName: 'SynthesizedTipPrimitive',
    idField: 'synthesizedTipPrimitive',
    renderKind: 'tip',
    params: ['tipBubbleScale', 'iridescentShift'],
    engineFiles: ['composed'],
  },
  {
    id: 'basal',
    typeName: 'SynthesizedBasalFoliageType',
    idField: 'synthesizedBasalFoliage',
    renderKind: 'basal',
    params: ['basalLeafCount', 'basalLeafLength'],
    engineFiles: ['composed'],
  },
  {
    id: 'bark',
    typeName: 'BarkType',
    idField: 'barkType',
    renderKind: 'bark',
    params: [
      'barkScale',
      'barkRoughness',
      'barkNormalStrength',
      'colorTrunk',
      'wetnessGloss',
    ],
    engineFiles: ['textures', 'tree'],
  },
  {
    id: 'tonal',
    typeName: 'TonalShaderMode',
    idField: 'tonalMode',
    renderKind: 'tonal',
    params: [
      'colorTrunk',
      'colorLeafMain',
      'colorLeafTip',
      'colorFlower',
      'colorAccent',
      'emissiveIntensity',
      'iridescenceAmount',
      'patternScale',
      'patternContrast',
      'wetnessGloss',
    ],
    engineFiles: ['tree', 'textures'],
  },
];

const CATEGORY_LABELS: Record<CategoryId, string> = {
  stem: 'Estructura de tallo / tronco',
  canopy: 'Copa / órgano terminal',
  surface: 'Revestimiento superficial',
  hanging: 'Elemento colgante / aéreo',
  tip: 'Primitiva terminal',
  basal: 'Follaje basal / cuello',
  bark: 'Corteza procedural PBR',
  tonal: 'Modo tonal / shader global',
};

const CATEGORY_HINTS: Record<CategoryId, string> = {
  stem: 'Define la silueta del eje principal, el número de brotes, la curvatura y la ramificación. Es la base sobre la que se ensambla la copa.',
  canopy: 'Geometría que remata ramas y puntas: hojas, flores, frutos, cápsulas, setas o coronas. Aporta el rasgo visual dominante de la especie.',
  surface: 'Añade espinas, escamas, lianas, musgo o nódulos directamente sobre el tronco y las ramas.',
  hanging: 'Filamentos, raíces aéreas, vainas, semillas o faroles suspendidos bajo las ramas; aporta verticalidad y lectura de humedad.',
  tip: 'Micro-geometría repetida en puntas de hojas, flores y semillas. Suele ser pequeña pero define el detalle cercano.',
  basal: 'Rosetas, matas de hierba y brotes que cubren el cuello del tallo y conectan la planta con el suelo.',
  bark: 'Shader PBR de corteza con color, fisuras, placas y normales. Se aplica a tronco y ramas sin cambiar la topología.',
  tonal: 'Shader global que redefine paleta, emisión, iridiscencia y patrones de toda la planta; útil para especies alienígenas o de laboratorio.',
};

function extractUnion(typeName: string): string[] {
  const src = fs.readFileSync(BOTANY_PATH, 'utf8');
  const match = src.match(new RegExp(`export type ${typeName}\\s*=([\\s\\S]*?);`));
  if (!match) {
    throw new Error(`No se encontró el union ${typeName} en ${BOTANY_PATH}`);
  }
  const values: string[] = [];
  for (const hit of match[1].matchAll(/'([^']+)'/g)) {
    if (!values.includes(hit[1])) values.push(hit[1]);
  }
  return values;
}

function humanize(id: string): string {
  return id
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function findConstructor(
  category: CategoryConfig,
  id: string
): { file: string; line: number; symbol: string } | null {
  for (const key of category.engineFiles) {
    const abs = ENGINE_FILES[key];
    if (!fs.existsSync(abs)) continue;
    const lines = fs.readFileSync(abs, 'utf8').split(/\r?\n/);
    const quoted = new RegExp(`['"]${id}['"]`);
    const objectKey = new RegExp(`\\b${id}\\s*:`);
    const hitIndex = lines.findIndex((line, index) => {
      if (key === 'composed' && index < 60) return false; // DEFAULT_CUSTOM_ELEMENT defaults
      const trimmed = line.trim();
      if (trimmed.startsWith('//') || trimmed.startsWith('*')) return false;
      return quoted.test(line) || objectKey.test(line);
    });
    if (hitIndex === -1) continue;

    for (let i = hitIndex; i >= 0; i--) {
      const fn = lines[i].match(/^(?:export\s+)?function\s+([A-Za-z0-9_]+)/);
      if (fn) {
        return {
          file: path.relative(ROOT, abs).replace(/\\/g, '/'),
          line: hitIndex + 1,
          symbol: fn[1],
        };
      }
      const arrow = lines[i].match(
        /^(?:export\s+)?const\s+([A-Za-z0-9_]+)(?:\s*:[^=]+)?\s*=/
      );
      if (arrow && arrow[1] !== 'DEFAULT_CUSTOM_ELEMENT') {
        return {
          file: path.relative(ROOT, abs).replace(/\\/g, '/'),
          line: hitIndex + 1,
          symbol: arrow[1],
        };
      }
    }

    return {
      file: path.relative(ROOT, abs).replace(/\\/g, '/'),
      line: hitIndex + 1,
      symbol: '(top-level)',
    };
  }
  return null;
}

function buildSpeciesUsageIndex(): Map<string, { count: number; examples: string[] }> {
  const index = new Map<string, { count: number; examples: string[] }>();
  const push = (key: string, speciesName: string) => {
    if (!key) return;
    const current = index.get(key) || { count: 0, examples: [] };
    current.count += 1;
    if (current.examples.length < 4 && !current.examples.includes(speciesName)) {
      current.examples.push(speciesName);
    }
    index.set(key, current);
  };

  for (const species of SPECIES_CATALOG) {
    const el = species.params?.customElement;
    if (!el) continue;
    push(el.stemStructure, species.name);
    push(el.canopyElement, species.name);
    push(el.surfaceElement, species.name);
    push(el.hangingElement, species.name);
    push(el.synthesizedTipPrimitive || '', species.name);
    push(el.synthesizedBasalFoliage || '', species.name);
    push(species.params?.barkType || '', species.name);
    push(species.params?.tonalMode || '', species.name);
  }
  return index;
}

function metaLabel(category: CategoryId, id: string): string {
  let raw = '';
  try {
    switch (category) {
      case 'stem':
        raw = STEM_STRUCTURE_META[id as StemStructureType]?.label || '';
        break;
      case 'canopy':
        raw = CANOPY_ELEMENT_META[id as CanopyElementType]?.label || '';
        break;
      case 'surface':
        raw = SURFACE_ELEMENT_META[id as SurfaceElementType]?.label || '';
        break;
      case 'hanging':
        raw = HANGING_ELEMENT_META[id as HangingElementType]?.label || '';
        break;
      case 'tip':
        raw = SYNTHESIZED_TIP_META[id as SynthesizedTipPrimitive]?.label || '';
        break;
      case 'basal':
        raw = SYNTHESIZED_BASAL_META[id as SynthesizedBasalFoliageType]?.label || '';
        break;
      case 'bark':
        raw = BARK_TYPE_META[id as BarkType]?.label || '';
        break;
      case 'tonal':
        raw = TONAL_SHADER_META[id as TonalShaderMode]?.label || '';
        break;
    }
  } catch {
    raw = '';
  }
  return raw.replace(/^\d+\.\s*✨?\s*/, '').trim();
}

function tonalDescription(id: string): string {
  const meta = TONAL_SHADER_META[id as TonalShaderMode];
  if (meta?.description) return meta.description;
  const preset = TONAL_PALETTE_PRESETS.find((p) => p.tonalMode === id);
  if (preset?.badge) return preset.badge;
  return humanize(id);
}

function defaultsFor(category: CategoryId, id: string): Record<string, unknown> {
  switch (category) {
    case 'stem':
      return { stemStructure: id };
    case 'canopy':
      return { canopyElement: id };
    case 'surface':
      return { surfaceElement: id };
    case 'hanging':
      return { hangingElement: id };
    case 'tip':
      return { synthesizedTipPrimitive: id };
    case 'basal':
      return { synthesizedBasalFoliage: id };
    case 'bark':
      return { barkType: id };
    case 'tonal':
      return { tonalMode: id };
  }
}

function main(): void {
  const speciesUsage = buildSpeciesUsageIndex();
  const parts: Array<Record<string, unknown>> = [];
  const categorySummary: Record<string, unknown> = {};

  for (const category of CATEGORIES) {
    const ids = extractUnion(category.typeName).filter((id) => id !== 'none');
    categorySummary[category.id] = {
      label: CATEGORY_LABELS[category.id],
      typeName: category.typeName,
      idField: category.idField,
      count: ids.length,
      params: category.params,
      renderSheetPattern: `renders/${category.id}_<id>.png`,
    };

    for (const id of ids) {
      const label = metaLabel(category.id, id);
      const usage = speciesUsage.get(id);
      const description =
        category.id === 'tonal'
          ? tonalDescription(id)
          : `${CATEGORY_LABELS[category.id]} «${label || humanize(id)}» (${id}). ${CATEGORY_HINTS[category.id]}`;

      parts.push({
        id,
        category: category.id,
        categoryLabel: CATEGORY_LABELS[category.id],
        label: label || humanize(id),
        description,
        idField: category.idField,
        customElementParams: category.params,
        defaults: defaultsFor(category.id, id),
        constructor: findConstructor(category, id),
        render: {
          sheet: `renders/${category.id}_${id}.png`,
          angles: ['front', 'three_quarter_superior', 'zenital', 'close_detail'],
          size: [1024, 1024],
        },
        usedBySpecies: usage || { count: 0, examples: [] },
      });
    }
  }

  const manifest = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    app: 'Arborea Studio Pro — 3D Botanical Modeler',
    purpose:
      'Catálogo técnico y visual de todas las partes botánicas procedurales. Permite a cualquier IA componer especies nuevas con IDs reales o programar y registrar una parte nueva.',
    sources: {
      typeUnions: 'src/types/botany.ts',
      metadata: 'src/data/speciesCatalog.ts',
      composedAssembler: 'src/engine/composedElementGenerator.ts',
      materialsAndBark: 'src/engine/treeGenerator.ts',
      proceduralBarkTextures: 'src/engine/proceduralTextures.ts',
      aiDesigner: 'src/utils/aiPlantDesigner.ts',
      spec: 'docs/parts-library/AI_PART_BUILDER_SPEC.md',
    },
    renderContract: {
      folder: 'docs/parts-library/renders',
      filename: '<categoria>_<id>.png',
      canvas: '1024x1024',
      grid: '2x2',
      angles: [
        { slot: 0, name: 'Frontal', azimuthDeg: 0, elevationDeg: 8, zoom: 1 },
        { slot: 1, name: '3/4 superior', azimuthDeg: 42, elevationDeg: 28, zoom: 1 },
        {
          slot: 2,
          name: 'Cenital / lateral',
          azimuthDeg: 95,
          elevationDeg: '62 en copas; 12 lateral en tallos, superficies y colgantes',
          zoom: 1,
        },
        {
          slot: 3,
          name: 'Detalle cercano',
          azimuthDeg: -25,
          elevationDeg: 12,
          zoom: '1.05 sobre el 65% superior de la pieza',
        },
      ],
      neutralSupport: '#888888 smooth_ash stem',
      background: '#24303d',
      labels: 'ID + categoría + nombre del ángulo impresos en la hoja',
    },
    registrationChecklist: [
      {
        step: 1,
        file: 'src/types/botany.ts',
        action: 'Añadir el nuevo string literal al union correcto (StemStructureType, CanopyElementType, SurfaceElementType, HangingElementType, SynthesizedTipPrimitive, SynthesizedBasalFoliageType, BarkType o TonalShaderMode).',
      },
      {
        step: 2,
        file: 'src/engine/composedElementGenerator.ts',
        action: 'Crear buildNombrePieza(...) que devuelva THREE.BufferGeometry (o THREE.Group para previews aislados) y conectarlo en el despachador correspondiente: buildCustomElementFoliageCluster, applySurfaceElementGeometries, applyHangingElementGeometries, buildSynthesizedTipPrimitive o buildSynthesizedBasalFoliage.',
      },
      {
        step: 3,
        file: 'src/engine/composedElementGenerator.ts',
        action: 'Verificar que generateComposedBotanicalGeometry ensambla la pieza en el grupo correcto y con el materialIndex correcto (0 corteza, 1 hoja/pétalo, 2 acento/flor).',
      },
      {
        step: 4,
        file: 'src/utils/aiPlantDesigner.ts',
        action: 'Permitir que el diseñador IA proponga el nuevo ID en su esquema/prompt y en la validación de elementos.',
      },
      {
        step: 5,
        file: 'scripts/exportPartsCatalog.ts + docs/parts-library/parts_manifest.json',
        action: 'Ejecutar npm.cmd run catalog:export para regenerar el manifiesto con el nuevo ID y su constructor.',
      },
      {
        step: 6,
        file: 'docs/parts-library/renders/',
        action: 'Abrir http://localhost:3000/?catalogRender=1 y renderizar/guardar la hoja de 4 ángulos de la nueva pieza.',
      },
    ],
    categories: categorySummary,
    parts,
  };

  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.mkdirSync(path.join(OUT_DIR, 'renders'), { recursive: true });
  fs.writeFileSync(OUT_FILE, JSON.stringify(manifest, null, 2), 'utf8');

  const curatedBarks = new Set(CURATED_BARK_TYPES);
  const lines = [
    `Manifiesto generado: ${path.relative(ROOT, OUT_FILE)}`,
    `Total de piezas: ${parts.length}`,
    ...CATEGORIES.map((c) => {
      const count = (categorySummary[c.id] as { count: number }).count;
      return `  - ${c.id}: ${count}`;
    }),
    `  - barks curadas para el selector: ${curatedBarks.size}`,
    '',
    'Siguiente paso: abre http://localhost:3000/?catalogRender=1 para generar las hojas PNG.',
  ];
  console.log(lines.join('\n'));
}

main();
