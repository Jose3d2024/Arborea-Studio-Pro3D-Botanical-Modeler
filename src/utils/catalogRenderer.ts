import * as THREE from 'three';
import {
  BarkType,
  CanopyElementType,
  HangingElementType,
  QualitySettings,
  StemStructureType,
  SurfaceElementType,
  SynthesizedBasalFoliageType,
  SynthesizedTipPrimitive,
  TonalShaderMode,
  TreeParams,
} from '../types/botany';
import { DEFAULT_TREE_PARAMS } from '../data/speciesCatalog';
import {
  DEFAULT_CUSTOM_ELEMENT,
  buildIsolatedTipPreviewGroup,
} from '../engine/composedElementGenerator';
import {
  buildBotanicalMaterials,
  generateProceduralTree,
} from '../engine/treeGenerator';

export type CatalogRenderCategory =
  | 'stem'
  | 'canopy'
  | 'surface'
  | 'hanging'
  | 'tip'
  | 'basal'
  | 'bark'
  | 'tonal';

interface CatalogRig {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  root: THREE.Group;
}

const TILE = 512;
const SHEET = 1024;
const BG = '#24303d';
const SUPPORT = '#8a8a8a';

const CATALOG_QUALITY: QualitySettings = {
  polygonLod: 'medium',
  meshDensity: 0.72,
  shaderQuality: 'pbr_standard',
  textureQuality: 'med_512',
  viewportMode: 'lit',
  backgroundColor: BG,
  groundColor: '#101824',
  showGroundDisk: false,
  ecosystemBase: 'clean_pedestal',
  ecosystemBaseScale: 1.0,
  includeBaseInExport: false,
  showGrid: false,
  showCompassSolar: false,
  showDimensions: false,
  showScaleRef: false,
  autoRotate: false,
};

const ANGLE_LABELS = ['FRONTAL', '3/4 SUPERIOR', 'CENITAL / LATERAL', 'DETALLE CERCANO'];

let rig: CatalogRig | null = null;

function getRig(): CatalogRig {
  if (rig) return rig;

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: false,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  });
  renderer.setSize(TILE, TILE, false);
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.22;
  renderer.setClearColor(new THREE.Color(BG), 1);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(BG);

  const ambient = new THREE.AmbientLight(0xffffff, 0.72);
  scene.add(ambient);
  scene.add(new THREE.HemisphereLight(0xf4f7fb, 0x5c6b7a, 1.35));

  const key = new THREE.DirectionalLight(0xfff6e8, 2.85);
  key.position.set(6, 9, 7);
  scene.add(key);

  const fill = new THREE.DirectionalLight(0xcfe2ff, 1.15);
  fill.position.set(-7, 4, 6);
  scene.add(fill);

  const rim = new THREE.DirectionalLight(0x9ec9ff, 1.35);
  rim.position.set(-5, 5, -8);
  scene.add(rim);

  const root = new THREE.Group();
  scene.add(root);

  const camera = new THREE.PerspectiveCamera(34, 1, 0.03, 250);

  rig = { renderer, scene, camera, root };
  return rig;
}

function disposeObject(object: THREE.Object3D): void {
  object.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    child.geometry?.dispose();
    if (Array.isArray(child.material)) {
      child.material.forEach((mat) => mat.dispose());
    } else {
      child.material?.dispose();
    }
  });
}

function baseCustomElement(
  category: CatalogRenderCategory,
  id: string
): typeof DEFAULT_CUSTOM_ELEMENT {
  return {
    ...DEFAULT_CUSTOM_ELEMENT,
    id: `catalog_${category}_${id}`,
    name: id,
    scientificName: 'Catalogus partium',
    description: `Catálogo aislado de ${category}: ${id}`,
    createdAt: 0,
    stemStructure:
      category === 'stem'
        ? (id as StemStructureType)
        : category === 'hanging' || category === 'surface'
        ? 'sympodial_tree'
        : 'herbaceous_curved_stalk',
    canopyElement:
      category === 'canopy'
        ? (id as CanopyElementType)
        : category === 'hanging'
        ? 'custom_leaf_lamina'
        : 'custom_leaf_lamina',
    surfaceElement:
      category === 'surface' ? (id as SurfaceElementType) : 'smooth_striated',
    hangingElement:
      category === 'hanging' ? (id as HangingElementType) : 'none',
    synthesizedTipPrimitive:
      category === 'tip' ? (id as SynthesizedTipPrimitive) : 'none',
    synthesizedBasalFoliage:
      category === 'basal' ? (id as SynthesizedBasalFoliageType) : 'none',
    spiralTurns: 1.3,
    spiralArms: 3,
    thornDensity: 0,
    thornLength: 0.7,
    filamentCount: 10,
    filamentLength: 1.0,
    padLayers: 5,
    lobeCount: 6,
    cupDepth: 0.42,
    stemCount: category === 'stem' ? 5 : 1,
  };
}

function applyNeutralSupportMaterial(group: THREE.Group): void {
  const trunk = group.getObjectByName('Trunk_And_Branches') as THREE.Mesh | undefined;
  if (!trunk) return;
  const previous = trunk.material;
  if (Array.isArray(previous)) previous.forEach((mat) => mat.dispose());
  else previous?.dispose();
  trunk.material = new THREE.MeshStandardMaterial({
    color: SUPPORT,
    roughness: 0.82,
    metalness: 0.03,
  });
}

function buildProceduralGroup(
  category: CatalogRenderCategory,
  id: string
): THREE.Group {
  const element = baseCustomElement(category, id);

  const common: TreeParams = {
    ...DEFAULT_TREE_PARAMS,
    seed: 20261202,
    engine: 'composed_custom',
    foliageType: 'ai_custom_element',
    representationStyle: 'botanical_leaves',
    barkType: 'smooth_ash' as BarkType,
    colorTrunk: SUPPORT,
    colorLeafMain: '#79b86a',
    colorLeafTip: '#b6dd8b',
    colorFlower: '#d9a0bd',
    colorAccent: '#7cc4d6',
    tonalMode: 'natural_botanical' as TonalShaderMode,
    windEnabled: false,
    wetnessGloss: 0.16,
    iridescenceAmount: 0,
    canopyOpacity: 1,
    leafScale: 1.1,
    branchCount: 4,
    levels: 3,
    showRoots: false,
    customElement: element,
  };

  const params: TreeParams = { ...common };

  if (category === 'stem') {
    params.height = 4.6;
    params.radius = 0.34;
    params.showRoots = true;
    params.leafScale = 0.8;
    params.branchCount = 4;
  } else if (category === 'canopy') {
    params.height = 1.25;
    params.radius = 0.08;
    params.levels = 1;
    params.branchCount = 2;
    params.leafScale = 1.45;
  } else if (category === 'basal') {
    params.height = 1.2;
    params.radius = 0.16;
    params.leafScale = 1.0;
    params.showRoots = false;
  } else if (category === 'surface') {
    params.height = 3.4;
    params.radius = 0.38;
    params.showRoots = true;
    params.branchCount = 3;
    params.levels = 2;
  } else if (category === 'hanging') {
    params.height = 3.3;
    params.radius = 0.24;
    params.branchCount = 4;
    params.levels = 3;
    params.leafScale = 0.8;
    params.canopyOpacity = 0.42;
  }

  const result = generateProceduralTree(params, CATALOG_QUALITY, { value: 0 }, 4);
  const group = result.group;

  // Aísla la pieza: tallo/bark tests sin copa; superficies sin follaje.
  if (category === 'stem' || category === 'surface') {
    const foliage = group.getObjectByName('Foliage_And_Canopy');
    if (foliage) {
      group.remove(foliage);
      disposeObject(foliage);
    }
  }

  // El tallo de soporte es neutro (#888888) salvo cuando la propia pieza es
  // una superficie de corteza y necesita conservar sus colores.
  if (category !== 'surface') {
    applyNeutralSupportMaterial(group);
  }

  return group;
}

function buildBarkGroup(barkType: string): THREE.Group {
  const geometry = new THREE.CylinderGeometry(0.52, 0.64, 3.4, 64, 24, false);
  // The bark material uses vertexColors; without a white color attribute the
  // missing attribute is read as black and the whole sample renders dark.
  const whiteColors = new Float32Array(geometry.attributes.position.count * 3).fill(1);
  geometry.setAttribute('color', new THREE.BufferAttribute(whiteColors, 3));
  geometry.computeVertexNormals();

  const params: TreeParams = {
    ...DEFAULT_TREE_PARAMS,
    barkType: barkType as BarkType,
    colorTrunk: '#ffffff',
    colorAccent: '#ffffff',
    tonalMode: 'natural_botanical',
    wetnessGloss: 0.14,
    iridescenceAmount: 0,
    translucency: 0,
  };
  const { barkMaterial, foliageMaterial } = buildBotanicalMaterials(
    params,
    { ...CATALOG_QUALITY, textureQuality: 'high_1024' },
    { value: 0 },
    4
  );
  foliageMaterial.dispose();

  const group = new THREE.Group();
  group.add(new THREE.Mesh(geometry, barkMaterial));
  return group;
}

function buildTonalGroup(tonalMode: string): THREE.Group {
  const element = baseCustomElement('canopy', 'cloud_bonsai_pads');
  const params: TreeParams = {
    ...DEFAULT_TREE_PARAMS,
    seed: 20261202,
    engine: 'composed_custom',
    foliageType: 'ai_custom_element',
    representationStyle: 'botanical_leaves',
    barkType: 'smooth_ash' as BarkType,
    colorTrunk: '#7c6a58',
    colorLeafMain: '#5f9e58',
    colorLeafTip: '#a9d37f',
    colorFlower: '#dc9fbe',
    colorAccent: '#6fc1d1',
    tonalMode: tonalMode as TonalShaderMode,
    windEnabled: false,
    wetnessGloss: 0.2,
    iridescenceAmount: 0.2,
    canopyOpacity: 1,
    leafScale: 1.05,
    branchCount: 5,
    levels: 3,
    height: 3.3,
    radius: 0.26,
    showRoots: false,
    customElement: {
      ...element,
      stemStructure: 'sympodial_tree',
      canopyElement: 'cloud_bonsai_pads',
      lobeCount: 7,
    },
  };
  return generateProceduralTree(params, CATALOG_QUALITY, { value: 0 }, 4).group;
}

function buildCatalogGroup(
  category: CatalogRenderCategory,
  id: string
): THREE.Group {
  if (category === 'tip') {
    return buildIsolatedTipPreviewGroup(id, {
      trunk: SUPPORT,
      main: '#79b86a',
      tip: '#b6dd8b',
      flower: '#d9a0bd',
      accent: '#7cc4d6',
    });
  }
  if (category === 'bark') return buildBarkGroup(id);
  if (category === 'tonal') return buildTonalGroup(id);
  return buildProceduralGroup(category, id);
}

function frameBox(
  camera: THREE.PerspectiveCamera,
  box: THREE.Box3,
  azimuthDeg: number,
  elevationDeg: number,
  zoom: number,
  padding = 1.25
): void {
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const span = Math.max(size.y, size.x, size.z);
  const radius = Math.max(0.22, span * 0.5);

  const fov = THREE.MathUtils.degToRad(camera.fov);
  const dist = (radius / Math.sin(fov * 0.5)) * padding / Math.max(0.2, zoom);
  const az = THREE.MathUtils.degToRad(azimuthDeg);
  const el = THREE.MathUtils.degToRad(elevationDeg);

  camera.position.set(
    center.x + dist * Math.cos(el) * Math.sin(az),
    center.y + dist * Math.sin(el),
    center.z + dist * Math.cos(el) * Math.cos(az)
  );
  camera.lookAt(center);
  camera.updateMatrixWorld();
}

function drawTileLabel(
  ctx: CanvasRenderingContext2D,
  index: number,
  x: number,
  y: number
): void {
  ctx.save();
  ctx.fillStyle = 'rgba(8, 15, 24, 0.72)';
  ctx.fillRect(x + 14, y + 14, 176, 30);
  ctx.strokeStyle = 'rgba(148, 197, 255, 0.38)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 14.5, y + 14.5, 176, 30);
  ctx.fillStyle = '#bfe3ff';
  ctx.font = '600 13px "Segoe UI", Arial, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${index + 1} · ${ANGLE_LABELS[index]}`, x + 26, y + 29);
  ctx.restore();
}

function composeSheet(
  tiles: HTMLCanvasElement[],
  category: CatalogRenderCategory,
  id: string,
  label: string
): string {
  const sheet = document.createElement('canvas');
  sheet.width = SHEET;
  sheet.height = SHEET;
  const ctx = sheet.getContext('2d');
  if (!ctx) throw new Error('No 2D context for catalog sheet');

  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, SHEET, SHEET);

  for (let i = 0; i < 4; i++) {
    const x = (i % 2) * TILE;
    const y = Math.floor(i / 2) * TILE;
    if (tiles[i]) ctx.drawImage(tiles[i], x, y, TILE, TILE);
    drawTileLabel(ctx, i, x, y);
  }

  ctx.strokeStyle = 'rgba(170, 206, 240, 0.22)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(TILE, 0);
  ctx.lineTo(TILE, SHEET);
  ctx.moveTo(0, TILE);
  ctx.lineTo(SHEET, TILE);
  ctx.stroke();

  // Footer band with the canonical ID used by the manifest. ID and category
  // label sit on separate lines so long IDs never collide with the label.
  const footerH = 60;
  ctx.fillStyle = 'rgba(7, 13, 21, 0.86)';
  ctx.fillRect(0, SHEET - footerH, SHEET, footerH);
  ctx.strokeStyle = 'rgba(110, 231, 183, 0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, SHEET - footerH);
  ctx.lineTo(SHEET, SHEET - footerH);
  ctx.stroke();

  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#6ee7b7';
  ctx.font = '700 24px "Segoe UI", Arial, sans-serif';
  ctx.fillText(id, 24, SHEET - 38);

  ctx.fillStyle = '#9fb4c8';
  ctx.font = '500 13px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(
    `${category.toUpperCase()} · ${label || id} · Arborea Parts Library`,
    SHEET - 24,
    SHEET - 16
  );
  ctx.textAlign = 'left';

  return sheet.toDataURL('image/png');
}

export interface CatalogSheetResult {
  dataUrl: string;
  width: number;
  height: number;
  category: CatalogRenderCategory;
  id: string;
}

/**
 * Renders one part as a 1024x1024 contact sheet with four angles:
 * frontal, 3/4 superior, cenital/lateral and close detail.
 */
export function renderCatalogSheet(
  category: CatalogRenderCategory,
  id: string,
  label = ''
): CatalogSheetResult {
  const { renderer, scene, camera, root } = getRig();

  while (root.children.length > 0) {
    root.remove(root.children[0]);
  }

  let group: THREE.Group | null = null;
  try {
    group = buildCatalogGroup(category, id);
    root.add(group);

    // Para copas y follaje basal, encuadra el órgano y no todo el tallo de soporte.
    const frameObject =
      category === 'canopy' || category === 'basal'
        ? group.getObjectByName('Foliage_And_Canopy') || group
        : group;

    const box = new THREE.Box3().setFromObject(frameObject);
    if (box.isEmpty()) {
      box.set(
        new THREE.Vector3(-0.5, 0, -0.5),
        new THREE.Vector3(0.5, 1, 0.5)
      );
    }

    const size = box.getSize(new THREE.Vector3());
    const detailBox = new THREE.Box3(
      new THREE.Vector3(
        box.min.x + size.x * 0.18,
        box.min.y + size.y * 0.28,
        box.min.z + size.z * 0.18
      ),
      new THREE.Vector3(
        box.max.x - size.x * 0.18,
        box.max.y,
        box.max.z - size.z * 0.18
      )
    );
    const lateralCategory =
      category === 'stem' || category === 'surface' || category === 'hanging';
    const thirdElevation = lateralCategory ? 12 : 62;
    const thirdZoom = lateralCategory ? 1 : 0.86;
    const framePadding = category === 'basal' ? 1.7 : 1.25;
    const detailZoom = category === 'basal' ? 0.86 : 1.05;

    const angles: Array<[number, number, number, THREE.Box3]> = [
      [0, 8, 1, box],
      [42, 28, 1, box],
      [95, thirdElevation, thirdZoom, box],
      [-25, 12, detailZoom, detailBox],
    ];

    const tiles: HTMLCanvasElement[] = [];
    for (const [az, el, zoom, targetBox] of angles) {
      frameBox(camera, targetBox, az, el, zoom, framePadding);
      renderer.render(scene, camera);
      const tile = document.createElement('canvas');
      tile.width = TILE;
      tile.height = TILE;
      const tileCtx = tile.getContext('2d');
      if (tileCtx) {
        tileCtx.drawImage(renderer.domElement, 0, 0, TILE, TILE);
      }
      tiles.push(tile);
    }

    return {
      dataUrl: composeSheet(tiles, category, id, label),
      width: SHEET,
      height: SHEET,
      category,
      id,
    };
  } finally {
    if (group) {
      root.remove(group);
      disposeObject(group);
    }
  }
}

export function catalogFilename(
  category: CatalogRenderCategory,
  id: string
): string {
  return `${category}_${id}.png`;
}
