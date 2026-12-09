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
  TreeParams,
} from '../types/botany';
import { DEFAULT_TREE_PARAMS } from '../data/speciesCatalog';
import { buildBotanicalMaterials, generateProceduralTree } from '../engine/treeGenerator';
import {
  buildIsolatedHangingPreviewGroup,
  buildIsolatedSurfacePreviewGroup,
  buildIsolatedTipPreviewGroup,
} from '../engine/composedElementGenerator';
import { PartThumbKind } from '../components/BotanicalVisualThumb';

const THUMB_W = 168;
const THUMB_H = 126;
const DB_NAME = 'arborea_thumb_cache_v1';
const STORE_NAME = 'thumbs';
const APP_BOOT_MS = typeof performance !== 'undefined' ? performance.now() : 0;
const STARTUP_GRACE_MS = 1800;

let offscreenRenderer: THREE.WebGLRenderer | null = null;
let offscreenScene: THREE.Scene | null = null;
let offscreenCamera: THREE.PerspectiveCamera | null = null;

const memoryThumbCache = new Map<string, string>();
const MAX_MEMORY_THUMBS = 1500;

function setMemoryThumb(key: string, url: string): void {
  if (memoryThumbCache.has(key)) {
    memoryThumbCache.delete(key);
  }
  memoryThumbCache.set(key, url);
  while (memoryThumbCache.size > MAX_MEMORY_THUMBS) {
    const oldestKey = memoryThumbCache.keys().next().value;
    if (!oldestKey) break;
    memoryThumbCache.delete(oldestKey);
  }
}
const dirtyThumbKeys = new Set<string>();
const REAL_THUMB_LEGACY_PREFIX = 'arborea_real3d_thumbs';

let idbHydrationStarted = false;
let idbHydrated = false;
let idbPromise: Promise<IDBDatabase | null> | null = null;

let lastUserInteractionMs = 0;

export function markUserInteraction(): void {
  lastUserInteractionMs = performance.now();
}

export function isUserInteracting(cooldownMs = 750): boolean {
  return performance.now() - lastUserInteractionMs < cooldownMs;
}

function openThumbDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (idbPromise) return idbPromise;
  idbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return idbPromise;
}

function hydrateThumbsFromIdb(): void {
  if (idbHydrationStarted) return;
  idbHydrationStarted = true;
  if (typeof window === 'undefined') return;

  // Clean legacy multi-MB localStorage caches once on idle so localStorage stays lightweight
  window.setTimeout(() => {
    try {
      const staleKeys: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith(REAL_THUMB_LEGACY_PREFIX)) {
          staleKeys.push(k);
        }
      }
      staleKeys.forEach((k) => localStorage.removeItem(k));
    } catch {
      // ignore storage errors
    }
  }, 1500);

  openThumbDb()
    .then((db) => {
      if (!db) { idbHydrated = true; return; }
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const keysReq = store.getAllKeys();
        const valsReq = store.getAll();
        tx.oncomplete = () => {
          const keys = keysReq.result;
          const vals = valsReq.result;
          if (Array.isArray(keys) && Array.isArray(vals)) {
            for (let i = 0; i < keys.length; i++) {
              const k = String(keys[i] || '');
              const v = vals[i];
              if (k && typeof v === 'string' && v.startsWith('data:image/') && !memoryThumbCache.has(k)) {
                setMemoryThumb(k, v);
              }
            }
          }
          idbHydrated = true;
        };
        tx.onerror = () => { idbHydrated = true; };
        tx.onabort = () => { idbHydrated = true; };
      } catch {
        idbHydrated = true;
      }
    })
    .catch(() => {
      idbHydrated = true;
    });
}

function putDirtyThumbsToIdb(entries: Array<[string, string]>): void {
  if (entries.length === 0) return;
  openThumbDb()
    .then((db) => {
      if (!db) return;
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        for (const [k, v] of entries) {
          store.put(v, k);
        }
      } catch {
        // ignore IDB write errors
      }
    })
    .catch(() => {
      // ignore
    });
}

function loadPersistedThumbs(): void {
  hydrateThumbsFromIdb();
}

let persistTimer: number | null = null;
function schedulePersistThumbs(delayMs = 2200): void {
  if (persistTimer !== null) {
    window.clearTimeout(persistTimer);
  }
  persistTimer = window.setTimeout(() => {
    persistTimer = null;
    if (dirtyThumbKeys.size === 0) return;
    const entries: Array<[string, string]> = [];
    for (const k of dirtyThumbKeys) {
      const val = memoryThumbCache.get(k);
      if (val) entries.push([k, val]);
    }
    dirtyThumbKeys.clear();
    putDirtyThumbsToIdb(entries);
  }, delayMs);
}

function getOffscreenRig(): {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
} | null {
  try {
    if (!offscreenRenderer) {
      const canvas = document.createElement('canvas');
      canvas.width = THUMB_W;
      canvas.height = THUMB_H;
      offscreenRenderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: false,
        preserveDrawingBuffer: true,
        powerPreference: 'default',
      });
      offscreenRenderer.setSize(THUMB_W, THUMB_H, false);
      offscreenRenderer.setPixelRatio(1);
      offscreenRenderer.outputColorSpace = THREE.SRGBColorSpace;
      offscreenRenderer.toneMapping = THREE.ACESFilmicToneMapping;
      offscreenRenderer.toneMappingExposure = 1.15;
    }

    if (!offscreenScene) {
      offscreenScene = new THREE.Scene();
      const ambient = new THREE.AmbientLight(0xffffff, 0.72);
      offscreenScene.add(ambient);

      const hemi = new THREE.HemisphereLight(0xf1f5f9, 0x64748b, 1.35);
      offscreenScene.add(hemi);

      const key = new THREE.DirectionalLight(0xfffbeb, 2.45);
      key.position.set(8, 12, 9);
      offscreenScene.add(key);

      const rim = new THREE.DirectionalLight(0x93c5fd, 1.35);
      rim.position.set(-9, 6, -8);
      offscreenScene.add(rim);
    }

    if (!offscreenCamera) {
      offscreenCamera = new THREE.PerspectiveCamera(36, THUMB_W / THUMB_H, 0.1, 140);
    }

    return {
      renderer: offscreenRenderer,
      scene: offscreenScene,
      camera: offscreenCamera,
    };
  } catch {
    return null;
  }
}

function disposeGroupMeshes(group: THREE.Object3D): void {
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry?.dispose();
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => m.dispose());
      } else {
        obj.material?.dispose();
      }
    }
  });
}

const THUMB_QUALITY: QualitySettings = {
  polygonLod: 'medium',
  meshDensity: 0.68,
  shaderQuality: 'pbr_standard',
  textureQuality: 'low_256',
  viewportMode: 'lit',
  backgroundColor: '#0a111a',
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

export function getCachedReal3DThumb(cacheKey: string): string | undefined {
  loadPersistedThumbs();
  return memoryThumbCache.get(cacheKey);
}

/**
 * Renders an authentic 3D miniature snapshot of any botanical TreeParams using Three.js.
 */
export function renderReal3DThumbnail(
  cacheKey: string,
  params: TreeParams,
  bgHex = '#0a111a',
  focusMode: 'full' | 'crown' | 'trunk' | 'base' = 'full'
): string | null {
  loadPersistedThumbs();
  const existing = memoryThumbCache.get(cacheKey);
  if (existing) return existing;

  const rig = getOffscreenRig();
  if (!rig) return null;
  const { renderer, scene, camera } = rig;

  let group: THREE.Group | null = null;
  try {
    scene.background = new THREE.Color(bgHex);
    const windUniform = { value: 0 };
    const safeParams: TreeParams = {
      ...DEFAULT_TREE_PARAMS,
      ...params,
      windEnabled: false,
      tonalMode: 'natural_botanical',
      wetnessGloss: 0.15,
      iridescenceAmount: 0.0,
    };

    const res = generateProceduralTree(safeParams, THUMB_QUALITY, windUniform, 1);
    group = res.group;
    scene.add(group);

    const box = new THREE.Box3().setFromObject(group);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    if (box.isEmpty()) {
      size.set(3, 5, 3);
      center.set(0, 2.5, 0);
    } else {
      box.getSize(size);
      box.getCenter(center);
    }

    let lookY = center.y;
    let frameH = Math.max(1.2, size.y);
    let frameW = Math.max(1.2, Math.max(size.x, size.z));

    if (focusMode === 'crown') {
      lookY = box.min.y + size.y * 0.68;
      frameH = Math.max(1.0, size.y * 0.58);
      frameW = Math.max(1.0, frameW * 0.85);
    } else if (focusMode === 'trunk') {
      lookY = box.min.y + size.y * 0.35;
      frameH = Math.max(1.0, size.y * 0.55);
      frameW = Math.max(0.8, frameW * 0.55);
    } else if (focusMode === 'base') {
      lookY = box.min.y + size.y * 0.22;
      frameH = Math.max(1.0, size.y * 0.45);
      frameW = Math.max(1.0, frameW * 0.72);
    }

    const vFovRad = THREE.MathUtils.degToRad(camera.fov);
    const hFovRad = 2 * Math.atan(Math.tan(vFovRad * 0.5) * camera.aspect);
    const distV = (frameH * 1.18 * 0.5) / Math.tan(vFovRad * 0.5);
    const distH = (frameW * 1.18 * 0.5) / Math.tan(hFovRad * 0.5);
    const dist = Math.max(1.8, distV, distH);

    camera.position.set(center.x + dist * 0.64, lookY + frameH * 0.14, center.z + dist * 0.82);
    camera.lookAt(center.x, lookY, center.z);
    camera.updateMatrixWorld();

    renderer.render(scene, camera);

    const canvas = renderer.domElement;
    let url = '';
    try {
      url = canvas.toDataURL('image/webp', 0.84);
      if (!url.startsWith('data:image/webp')) {
        url = canvas.toDataURL('image/png');
      }
    } catch {
      url = canvas.toDataURL('image/png');
    }

    if (url) {
      setMemoryThumb(cacheKey, url);
      dirtyThumbKeys.add(cacheKey);
      schedulePersistThumbs(250);
    }
    return url || null;
  } catch {
    return null;
  } finally {
    if (group) {
      scene.remove(group);
      disposeGroupMeshes(group);
    }
  }
}

function renderIsolatedGroupThumbnail(
  cacheKey: string,
  group: THREE.Group,
  bgHex = '#090f18',
  fillViewport = false
): string | null {
  const rig = getOffscreenRig();
  if (!rig) {
    disposeGroupMeshes(group);
    return null;
  }
  const { renderer, scene, camera } = rig;
  try {
    scene.background = new THREE.Color(bgHex);
    scene.add(group);

    if (fillViewport) {
      camera.position.set(0, 0, 1.5);
      camera.lookAt(0, 0, 0);
      camera.updateMatrixWorld();
    } else {
      const box = new THREE.Box3().setFromObject(group);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      if (box.isEmpty()) {
        size.set(1.2, 1.4, 1.2);
        center.set(0, 0.7, 0);
      } else {
        box.getSize(size);
        box.getCenter(center);
      }

      const frameH = Math.max(0.65, size.y);
      const frameW = Math.max(0.65, Math.max(size.x, size.z));
      const vFovRad = THREE.MathUtils.degToRad(camera.fov);
      const hFovRad = 2 * Math.atan(Math.tan(vFovRad * 0.5) * camera.aspect);
      const distV = (frameH * 1.15 * 0.5) / Math.tan(vFovRad * 0.5);
      const distH = (frameW * 1.15 * 0.5) / Math.tan(hFovRad * 0.5);
      const dist = Math.max(0.68, distV, distH);

      camera.position.set(center.x + dist * 0.58, center.y + frameH * 0.12, center.z + dist * 0.82);
      camera.lookAt(center.x, center.y, center.z);
      camera.updateMatrixWorld();
    }

    renderer.render(scene, camera);

    const canvas = renderer.domElement;
    let url = '';
    try {
      url = canvas.toDataURL('image/webp', 0.84);
      if (!url.startsWith('data:image/webp')) {
        url = canvas.toDataURL('image/png');
      }
    } catch {
      url = canvas.toDataURL('image/png');
    }

    if (url) {
      setMemoryThumb(cacheKey, url);
      dirtyThumbKeys.add(cacheKey);
      schedulePersistThumbs(250);
    }
    return url || null;
  } catch {
    return null;
  } finally {
    scene.remove(group);
    disposeGroupMeshes(group);
  }
}

export function getPartThumbCacheKey(
  kind: PartThumbKind,
  value: string,
  colors?: {
    trunk?: string;
    main?: string;
    tip?: string;
    flower?: string;
    accent?: string;
  }
): string {
  if (kind === 'tip') return `part_tip_v8_${value}`;
  if (kind === 'bark') return `part_bark_swatch_v11_${value}`;
  const colT = colors?.trunk || '#7c5333';
  const colM = colors?.main || '#22c55e';
  const colF = colors?.flower || '#f472b6';
  return `part_iso_v12_${kind}_${value}_${colT}_${colM}_${colF}`;
}

function getSignatureBarkPreviewHex(barkType: string, fallbackTrunk: string): string {
  switch (barkType) {
    case 'birch_paper':
      return '#f1f5f9';
    case 'cactus_ribs':
    case 'bamboo_culm':
      return '#65a30d';
    case 'volcanic_magma_crust':
      return '#443632';
    case 'scifi_biolum_veins':
      return '#1e293b';
    case 'eucalyptus_rainbow':
      return '#b8afa6';
    case 'cork_oak_quercus':
      return '#916c4d';
    case 'smooth_ash':
      return '#94a3b8';
    case 'fibrous_redwood':
      return '#94432e';
    case 'palm_rings':
    case 'palm_ringed_bark':
      return '#8c8378';
    case 'mossy_deadwood':
      return '#6d7c49';
    case 'dragon_scales_cycad':
      return '#6b5542';
    case 'strangler_vine_lattice':
      return '#7c5a3a';
    case 'gnarled_olive_burl':
      return '#7d6e5d';
    case 'armored_scale_bark':
      return '#574e47';
    case 'braided_fibrous_bark':
      return '#865c3b';
    default:
      return fallbackTrunk || '#8b5e3c';
  }
}

/**
 * Renders a real 3D preview of an individual modular part (stem, canopy, surface, hanging, tip, basal, bark).
 */
export function renderReal3DPartThumbnail(
  kind: PartThumbKind,
  value: string,
  colors?: {
    trunk?: string;
    main?: string;
    tip?: string;
    flower?: string;
    accent?: string;
  }
): string | null {
  const colT = colors?.trunk || '#7c5333';
  const colM = colors?.main || '#22c55e';
  const colTip = colors?.tip || '#86efac';
  const colF = colors?.flower || '#f472b6';
  const colA = colors?.accent || '#38bdf8';

  // v10 cache key: aligned across PartVisualThumb and macro preview builders
  const key = getPartThumbCacheKey(kind, value, {
    trunk: colT,
    main: colM,
    tip: colTip,
    flower: colF,
    accent: colA,
  });
  const cached = getCachedReal3DThumb(key);
  if (cached) return cached;

  const partStudioBg = '#2c3a4f';

  // Ensure trunk/stem previews stay clearly distinguishable against the studio backdrop even for dark ebony wood
  const liftDarkHex = (hex: string, minLuma: number): string => {
    const c = new THREE.Color(hex);
    const luma = c.r * 0.299 + c.g * 0.587 + c.b * 0.114;
    if (luma < minLuma) {
      c.lerp(new THREE.Color('#c7ad8d'), Math.min(0.75, (minLuma - luma) / Math.max(0.15, 0.72 - luma)));
    }
    return '#' + c.getHexString();
  };
  const previewTrunkHex =
    kind === 'stem' || kind === 'surface' ? liftDarkHex(colT, 0.42) : colT;

  const partPalette = {
    trunk: previewTrunkHex,
    main: colM,
    tip: colTip,
    flower: colF,
    accent: colA,
  };

  if (kind === 'tip') {
    const tipGroup = buildIsolatedTipPreviewGroup(value, partPalette);
    return renderIsolatedGroupThumbnail(key, tipGroup, partStudioBg);
  }

  if (kind === 'surface') {
    const surfaceGroup = buildIsolatedSurfacePreviewGroup(value as SurfaceElementType, partPalette);
    return renderIsolatedGroupThumbnail(key, surfaceGroup, partStudioBg);
  }

  if (kind === 'hanging') {
    const hangingGroup = buildIsolatedHangingPreviewGroup(value as HangingElementType, partPalette);
    return renderIsolatedGroupThumbnail(key, hangingGroup, partStudioBg);
  }

  if (kind === 'bark') {
    // Full-bleed gently curved bark swatch so the texture & normal relief fill 100% of the card
    const swatchGeo = new THREE.PlaneGeometry(3.8, 3.8, 24, 24);
    const posAttr = swatchGeo.getAttribute('position');
    const colArr = new Float32Array(posAttr.count * 3);
    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const y = posAttr.getY(i);
      const curveZ = -0.06 * Math.pow(x / 1.9, 2);
      posAttr.setZ(i, curveZ);
      const vShade = 0.94 + ((y + 1.9) / 3.8) * 0.06;
      colArr[i * 3] = vShade;
      colArr[i * 3 + 1] = vShade;
      colArr[i * 3 + 2] = vShade;
    }
    swatchGeo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
    swatchGeo.computeVertexNormals();

    const barkParams: TreeParams = {
      ...DEFAULT_TREE_PARAMS,
      barkType: value as BarkType,
      colorTrunk: '#ffffff',
      colorAccent: '#ffffff',
      tonalMode: 'natural_botanical',
      wetnessGloss: 0.14,
      iridescenceAmount: 0,
      translucency: 0,
    };
    const { barkMaterial, foliageMaterial } = buildBotanicalMaterials(
      barkParams,
      { ...THUMB_QUALITY, textureQuality: 'med_512' },
      { value: 0 },
      4
    );
    foliageMaterial.dispose();

    const barkMesh = new THREE.Mesh(swatchGeo, barkMaterial);
    const barkGroup = new THREE.Group();
    barkGroup.add(barkMesh);
    return renderIsolatedGroupThumbnail(key, barkGroup, '#0b111b', true);
  }

  const baseCustom = {
    id: key,
    name: value,
    scientificName: 'Botanica modularis',
    description: '',
    createdAt: 0,
    stemStructure: (kind === 'stem'
      ? value
      : 'herbaceous_curved_stalk') as StemStructureType,
    canopyElement: (kind === 'canopy'
      ? value
      : 'custom_leaf_lamina') as CanopyElementType,
    surfaceElement: 'smooth_striated' as SurfaceElementType,
    hangingElement: 'none' as HangingElementType,
    synthesizedTipPrimitive: 'none' as SynthesizedTipPrimitive,
    synthesizedBasalFoliage: (kind === 'basal' ? value : 'none') as SynthesizedBasalFoliageType,
    spiralTurns: 1.35,
    spiralArms: 5,
    stemCount:
      kind === 'stem'
        ? value === 'herbaceous_curved_stalk'
          ? 1
          : 5
        : 1,
    thornDensity: 0.0,
    thornLength: 0.8,
    filamentCount: 0,
    filamentLength: 1.5,
    padLayers: 5,
    lobeCount: 6,
    cupDepth: 0.45,
  };

  const partParams: TreeParams = {
    ...DEFAULT_TREE_PARAMS,
    engine: 'composed_custom',
    foliageType: 'ai_custom_element',
    barkType: kind === 'stem' ? 'smooth_ash' : 'fissured',
    representationStyle: 'botanical_leaves',
    height:
      kind === 'canopy'
        ? 2.4
        : kind === 'basal'
        ? 1.8
        : 4.4,
    radius:
      kind === 'canopy'
        ? 0.22
        : 0.36,
    leafScale: 1.15,
    branchCount: 4,
    levels: 3,
    showRoots: kind === 'stem',
    colorTrunk: previewTrunkHex,
    colorLeafMain: colM,
    colorLeafTip: colTip,
    colorFlower: colF,
    colorAccent: colA,
    customElement: baseCustom,
  };

  // Build the 3D group and strip non-target meshes so ONLY the specific part is shown in macro!
  const windUniform = { value: 0 };
  const res = generateProceduralTree(partParams, THUMB_QUALITY, windUniform, 1);
  const isoGroup = res.group;

  const trunkChild = isoGroup.getObjectByName('Trunk_And_Branches') as THREE.Mesh | undefined;
  const foliageChild = isoGroup.getObjectByName('Foliage_And_Canopy') as THREE.Mesh | undefined;

  if (kind === 'stem' && foliageChild) {
    // For Stem thumbnails: remove ALL foliage/flowers/caps so ONLY the bare 3D trunk/stems show!
    isoGroup.remove(foliageChild);
    foliageChild.geometry?.dispose();
  } else if ((kind === 'canopy' || kind === 'basal') && trunkChild && foliageChild) {
    // For Canopy / Flower / Basal Foliage thumbnails: remove the trunk/stalk so ONLY the part frames in macro!
    isoGroup.remove(trunkChild);
    trunkChild.geometry?.dispose();
  }

  return renderIsolatedGroupThumbnail(key, isoGroup, partStudioBg);
}

type PartQueueJob = {
  kind: PartThumbKind;
  value: string;
  colors?: {
    trunk?: string;
    main?: string;
    tip?: string;
    flower?: string;
    accent?: string;
  };
  onDone: (url: string | null) => void;
};

const partThumbQueue: PartQueueJob[] = [];
let partQueueTimer: number | null = null;
let partQueueIdleId: number | null = null;

function schedulePartQueueTick(delayMs: number): void {
  if (partQueueTimer !== null) {
    window.clearTimeout(partQueueTimer);
    partQueueTimer = null;
  }
  partQueueTimer = window.setTimeout(() => {
    partQueueTimer = null;
    if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
      partQueueIdleId = (window as unknown as {
        requestIdleCallback: (cb: () => void, opts?: { timeout: number }) => number;
      }).requestIdleCallback(() => {
        partQueueIdleId = null;
        flushNextPartJob();
      }, { timeout: 350 });
    } else {
      flushNextPartJob();
    }
  }, delayMs);
}

function flushNextPartJob(): void {
  partQueueTimer = null;
  if (partThumbQueue.length === 0) return;
  const elapsedBoot = (typeof performance !== 'undefined' ? performance.now() : STARTUP_GRACE_MS) - APP_BOOT_MS;
  if (elapsedBoot < STARTUP_GRACE_MS) {
    schedulePartQueueTick(Math.max(180, Math.round(STARTUP_GRACE_MS - elapsedBoot)));
    return;
  }
  if (isUserInteracting(900)) {
    schedulePartQueueTick(450);
    return;
  }
  if (!idbHydrated) {
    loadPersistedThumbs();
    schedulePartQueueTick(120);
    return;
  }
  const job = partThumbQueue.shift();
  if (!job) return;
  const preCached = memoryThumbCache.get(getPartThumbCacheKey(job.kind, job.value, job.colors));
  if (preCached) {
    job.onDone(preCached);
    if (partThumbQueue.length > 0) schedulePartQueueTick(10);
    return;
  }
  const url = renderReal3DPartThumbnail(job.kind, job.value, job.colors);
  job.onDone(url);
  if (partThumbQueue.length > 0) {
    schedulePartQueueTick(160);
  }
}

/**
 * Queues real-3D part thumbnail renders sequentially so opening a Part Picker
 * with 16+ options never blocks the main UI thread.
 */
export function enqueueReal3DPartThumbnail(
  kind: PartThumbKind,
  value: string,
  colors: {
    trunk?: string;
    main?: string;
    tip?: string;
    flower?: string;
    accent?: string;
  },
  onDone: (url: string | null) => void
): () => void {
  const job: PartQueueJob = { kind, value, colors, onDone };
  partThumbQueue.push(job);
  if (partQueueTimer === null && partQueueIdleId === null) {
    const elapsedBoot = (typeof performance !== 'undefined' ? performance.now() : STARTUP_GRACE_MS) - APP_BOOT_MS;
    const waitMs = elapsedBoot < STARTUP_GRACE_MS ? Math.round(STARTUP_GRACE_MS - elapsedBoot) : 60;
    schedulePartQueueTick(waitMs);
  }
  return () => {
    const idx = partThumbQueue.indexOf(job);
    if (idx !== -1) partThumbQueue.splice(idx, 1);
  };
}

/**
 * Purges all cached real-3D thumbnails (memory + IndexedDB + legacy localStorage + pending queue + offscreen WebGL rig).
 */
export function clearAllReal3DThumbCaches(): void {
  partThumbQueue.length = 0;
  if (partQueueTimer !== null) {
    window.clearTimeout(partQueueTimer);
    partQueueTimer = null;
  }
  if (partQueueIdleId !== null && typeof window !== 'undefined' && 'cancelIdleCallback' in window) {
    (window as unknown as { cancelIdleCallback: (id: number) => void }).cancelIdleCallback(partQueueIdleId);
    partQueueIdleId = null;
  }
  if (persistTimer !== null) {
    window.clearTimeout(persistTimer);
    persistTimer = null;
  }
  memoryThumbCache.clear();
  dirtyThumbKeys.clear();
  try {
    const toRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(REAL_THUMB_LEGACY_PREFIX)) {
        toRemove.push(k);
      }
    }
    toRemove.forEach((k) => localStorage.removeItem(k));
  } catch {
    // ignore storage access issues
  }
  openThumbDb()
    .then((db) => {
      if (!db) return;
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).clear();
      } catch {
        // ignore
      }
    })
    .catch(() => {
      // ignore
    });
  if (offscreenScene?.environment) {
    offscreenScene.environment.dispose();
  }
  if (offscreenRenderer) {
    offscreenRenderer.dispose();
  }
  offscreenRenderer = null;
  offscreenScene = null;
  offscreenCamera = null;
}
