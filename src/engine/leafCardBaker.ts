import * as THREE from 'three';
import { LeafCardBakeConfig, TreeParams } from '../types/botany';
import {
  ensureStandardAttributes,
  generateFoliageCluster,
  FoliageGenOptions,
} from './foliageGenerator';

export const DEFAULT_LEAF_CARD_BAKE: LeafCardBakeConfig = {
  enabled: false,
  resolution: 512,
  cardTriangles: 4,
  cardScale: 1.15,
  alphaTest: 0.35,
  exportGlbWindWeights: true,
  windWeightChannel: 'custom_attr',
};

export interface BakedLeafCardAtlas {
  key: string;
  resolution: number;
  albedoTex: THREE.CanvasTexture;
  normalTex: THREE.CanvasTexture;
  roughnessTex: THREE.CanvasTexture;
  albedoDataUrl: string;
  normalDataUrl: string;
}

const atlasCache = new Map<string, BakedLeafCardAtlas>();
let sharedBakerRenderer: THREE.WebGLRenderer | null = null;

function getSharedBakerRenderer(size: number): THREE.WebGLRenderer | null {
  if (typeof document === 'undefined') return null;
  try {
    if (!sharedBakerRenderer) {
      sharedBakerRenderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        preserveDrawingBuffer: true,
        powerPreference: 'default',
      });
      sharedBakerRenderer.setPixelRatio(1);
      sharedBakerRenderer.outputColorSpace = THREE.SRGBColorSpace;
    }
    sharedBakerRenderer.setSize(size, size, false);
    return sharedBakerRenderer;
  } catch {
    return null;
  }
}

/**
 * Dilates RGB colors outward by 2 pixels into transparent alpha=0 borders so
 * bilinear filtering & mipmaps NEVER produce dark/white halos around Leaf Card cutout edges.
 */
function applyAlphaEdgeBleed(ctx: CanvasRenderingContext2D, size: number): void {
  const img = ctx.getImageData(0, 0, size, size);
  const data = img.data;
  const copy = new Uint8ClampedArray(data);
  const dirs = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ];

  for (let pass = 0; pass < 2; pass++) {
    const src = pass === 0 ? copy : new Uint8ClampedArray(data);
    for (let y = 1; y < size - 1; y++) {
      for (let x = 1; x < size - 1; x++) {
        const idx = (y * size + x) * 4;
        if (src[idx + 3] > 10) continue;
        let r = 0;
        let g = 0;
        let b = 0;
        let count = 0;
        for (const [dx, dy] of dirs) {
          const nIdx = ((y + dy) * size + (x + dx)) * 4;
          if (src[nIdx + 3] > 28) {
            r += src[nIdx];
            g += src[nIdx + 1];
            b += src[nIdx + 2];
            count++;
          }
        }
        if (count > 0) {
          data[idx] = Math.round(r / count);
          data[idx + 1] = Math.round(g / count);
          data[idx + 2] = Math.round(b / count);
        }
      }
    }
  }
  ctx.putImageData(img, 0, 0);
}

/**
 * Builds a lush botanical twig sprig (woody central stem + lateral forklets + fanned 3D foliage clusters)
 * specifically arranged for orthographic PBR Leaf Card baking.
 */
function buildBotanicalTwigForBaking(p: TreeParams): {
  woodGroup: THREE.Group;
  foliageGroup: THREE.Group;
} {
  const woodGroup = new THREE.Group();
  const foliageGroup = new THREE.Group();

  let s = 918273;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  const woodMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(p.colorTrunk || '#5c3c24'),
    roughness: 0.88,
    metalness: 0.02,
  });

  // Central tapered woody twig stem (y = -0.82 .. +0.72)
  const mainStem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.028, 1.54, 7, 1), woodMat);
  mainStem.position.set(0, -0.05, 0);
  woodGroup.add(mainStem);

  // Two lateral sub-twigs
  for (const side of [-1, 1]) {
    const sub = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.016, 0.68, 6, 1), woodMat);
    sub.position.set(side * 0.24, -0.05 + (side > 0 ? 0.08 : -0.08), 0);
    sub.rotation.z = -side * 0.72;
    woodGroup.add(sub);
  }

  const foliageOpts: FoliageGenOptions = {
    foliageType: p.foliageType,
    customElement: p.customElement,
    customLeaf: p.customLeaf,
    scale: 0.44,
    density: Math.max(3, p.leafDensity ?? 4),
    widthRatio: p.leafWidthRatio ?? 1.0,
    bend: p.leafBend ?? 0.28,
    petalOpenness: p.petalOpenness ?? p.customElement?.petalOpenness,
    colorMain: p.colorLeafMain,
    colorTip: p.colorLeafTip,
    colorFlower: p.colorFlower,
    season: p.season,
    lod: 'medium',
    needleLength: p.needleLength ?? 1.0,
    needleDensity: p.needleDensity ?? 1.0,
    fascicleCount: p.fascicleCount ?? 3,
    needleSpreadAngle: p.needleSpreadAngle ?? 0.55,
    pineConeDensity: p.pineConeDensity ?? 0,
    rand,
  };

  const leafMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.52,
    metalness: 0.03,
    side: THREE.DoubleSide,
  });

  // Arrange 9 lush clusters fanning out along the central stem & lateral twigs
  const placements: Array<{ x: number; y: number; z: number; rz: number; rx: number; sc: number }> = [
    { x: 0.0, y: 0.64, z: 0.03, rz: 0.0, rx: 0.14, sc: 0.92 },
    { x: -0.26, y: 0.42, z: 0.02, rz: 0.55, rx: 0.18, sc: 0.96 },
    { x: 0.26, y: 0.40, z: -0.01, rz: -0.55, rx: 0.16, sc: 0.96 },
    { x: -0.44, y: 0.10, z: 0.04, rz: 0.85, rx: 0.12, sc: 1.04 },
    { x: 0.44, y: 0.14, z: 0.02, rz: -0.82, rx: 0.15, sc: 1.04 },
    { x: -0.34, y: -0.26, z: -0.02, rz: 0.95, rx: 0.10, sc: 0.95 },
    { x: 0.34, y: -0.24, z: 0.03, rz: -0.92, rx: 0.14, sc: 0.95 },
    { x: 0.0, y: 0.16, z: 0.08, rz: 0.12, rx: 0.22, sc: 0.98 },
    { x: 0.0, y: -0.32, z: 0.05, rz: -0.15, rx: 0.18, sc: 0.86 },
  ];

  for (const pl of placements) {
    const geo = generateFoliageCluster({
      ...foliageOpts,
      scale: foliageOpts.scale * pl.sc,
    });
    if (!geo) continue;
    const mesh = new THREE.Mesh(geo, leafMat);
    mesh.position.set(pl.x, pl.y, pl.z);
    mesh.rotation.set(pl.rx, (rand() - 0.5) * 0.45, pl.rz);
    foliageGroup.add(mesh);
  }

  return { woodGroup, foliageGroup };
}

export function getLeafCardAtlasCacheKey(p: TreeParams): string {
  const res = p.leafCardBake?.resolution ?? 512;
  return [
    'lc_v1',
    p.presetId,
    p.foliageType,
    p.colorLeafMain,
    p.colorLeafTip,
    p.colorFlower,
    p.colorTrunk,
    p.season,
    res,
    p.customLeaf?.id || 'std',
    Math.round((p.leafWidthRatio ?? 1) * 10),
  ].join('|');
}

/**
 * Bakes the current species' 3D botanical sprig offscreen into a PBR Leaf Card Atlas
 * (Albedo+Alpha CanvasTexture, Tangent-Space NormalMap CanvasTexture, RoughnessMap CanvasTexture).
 */
export function getOrBakeLeafCardAtlas(p: TreeParams): BakedLeafCardAtlas | null {
  const key = getLeafCardAtlasCacheKey(p);
  const cached = atlasCache.get(key);
  if (cached) return cached;

  const size = p.leafCardBake?.resolution ?? 512;
  const renderer = getSharedBakerRenderer(size);
  if (!renderer || typeof document === 'undefined') return null;

  const scene = new THREE.Scene();
  const { woodGroup, foliageGroup } = buildBotanicalTwigForBaking(p);
  const root = new THREE.Group();
  root.add(woodGroup);
  root.add(foliageGroup);
  scene.add(root);

  // Auto-fit orthographic frustum tightly around the baked sprig with 8% margin
  const box = new THREE.Box3().setFromObject(root);
  const center = new THREE.Vector3();
  const bSize = new THREE.Vector3();
  box.getCenter(center);
  box.getSize(bSize);
  const halfExtent = Math.max(0.55, Math.max(bSize.x, bSize.y) * 0.56);

  const cam = new THREE.OrthographicCamera(
    center.x - halfExtent,
    center.x + halfExtent,
    center.y + halfExtent,
    center.y - halfExtent,
    0.05,
    20
  );
  cam.position.set(center.x, center.y, center.z + 5.0);
  cam.lookAt(center);

  // Balanced neutral studio lighting for clean Albedo baking (no harsh shadow artifacts)
  const amb = new THREE.AmbientLight(0xffffff, 1.35);
  const hemi = new THREE.HemisphereLight(0xf8fafc, 0x334155, 0.95);
  const keyLight = new THREE.DirectionalLight(0xfffbeb, 1.25);
  keyLight.position.set(2.2, 3.0, 4.5);
  const rimLight = new THREE.DirectionalLight(0xe0f2fe, 0.55);
  rimLight.position.set(-2.5, -1.2, 3.5);
  scene.add(amb, hemi, keyLight, rimLight);

  // PASS 1: Albedo + Alpha
  renderer.setClearColor(0x000000, 0);
  renderer.clear(true, true, true);
  renderer.render(scene, cam);

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const albedoCtx = albedoCanvas.getContext('2d')!;
  albedoCtx.clearRect(0, 0, size, size);
  albedoCtx.drawImage(renderer.domElement, 0, 0, size, size);
  applyAlphaEdgeBleed(albedoCtx, size);

  // PASS 2: Tangent-Space Normal Map
  const normalMat = new THREE.MeshNormalMaterial({ side: THREE.DoubleSide });
  const savedMats = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      savedMats.set(obj, obj.material);
      obj.material = normalMat;
    }
  });
  renderer.setClearColor(0x8080ff, 1);
  renderer.clear(true, true, true);
  renderer.render(scene, cam);

  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = size;
  normalCanvas.height = size;
  const normalCtx = normalCanvas.getContext('2d')!;
  normalCtx.fillStyle = '#8080ff';
  normalCtx.fillRect(0, 0, size, size);
  normalCtx.drawImage(renderer.domElement, 0, 0, size, size);

  // PASS 3: Roughness Map (derived from alpha & luminance)
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const roughCtx = roughCanvas.getContext('2d')!;
  const aImg = albedoCtx.getImageData(0, 0, size, size);
  const rImg = roughCtx.createImageData(size, size);
  for (let i = 0; i < aImg.data.length; i += 4) {
    const lum = (aImg.data[i] * 0.299 + aImg.data[i + 1] * 0.587 + aImg.data[i + 2] * 0.114) / 255;
    // Darker veins/stems slightly rougher (~0.82), brighter leaf blades slightly glossier (~0.48)
    const rVal = Math.round(THREE.MathUtils.clamp(0.84 - lum * 0.36, 0.38, 0.9) * 255);
    rImg.data[i] = rVal;
    rImg.data[i + 1] = rVal;
    rImg.data[i + 2] = rVal;
    rImg.data[i + 3] = 255;
  }
  roughCtx.putImageData(rImg, 0, 0);

  // Clean up temporary baking scene geometry & materials
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry?.dispose();
      const orig = savedMats.get(obj);
      if (Array.isArray(orig)) orig.forEach((m) => m.dispose());
      else orig?.dispose();
    }
  });
  normalMat.dispose();

  const albedoTex = new THREE.CanvasTexture(albedoCanvas);
  albedoTex.colorSpace = THREE.SRGBColorSpace;
  albedoTex.anisotropy = 4;
  albedoTex.needsUpdate = true;

  const normalTex = new THREE.CanvasTexture(normalCanvas);
  normalTex.colorSpace = THREE.NoColorSpace;
  normalTex.anisotropy = 4;
  normalTex.needsUpdate = true;

  const roughnessTex = new THREE.CanvasTexture(roughCanvas);
  roughnessTex.colorSpace = THREE.NoColorSpace;
  roughnessTex.needsUpdate = true;

  const atlas: BakedLeafCardAtlas = {
    key,
    resolution: size,
    albedoTex,
    normalTex,
    roughnessTex,
    albedoDataUrl: albedoCanvas.toDataURL('image/png'),
    normalDataUrl: normalCanvas.toDataURL('image/png'),
  };

  // Limit cache to 8 atlases to keep GPU memory tight
  if (atlasCache.size >= 8) {
    const oldestKey = atlasCache.keys().next().value;
    if (oldestKey) {
      const old = atlasCache.get(oldestKey);
      old?.albedoTex.dispose();
      old?.normalTex.dispose();
      old?.roughnessTex.dispose();
      atlasCache.delete(oldestKey);
    }
  }
  atlasCache.set(key, atlas);
  return atlas;
}

/**
 * Generates ultra-low-poly game-ready curved Leaf Card geometry:
 * - 4 tris: Crossed dual-plane card (visible from all 360° camera angles, zero flat collapse)
 * - 6 tris: 3-segment arched botanical sprig dome card (organic curved silhouette)
 */
export function buildCurvedLeafCardGeometry(
  scale: number,
  cardTriangles: 4 | 6 = 4
): THREE.BufferGeometry {
  const s = Math.max(0.18, scale * 0.85);
  const hw = s * 0.56;
  const h = s * 1.05;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  if (cardTriangles === 4) {
    // Plane A (slightly pitched in X/Y, 2 tris)
    positions.push(
      -hw, -0.08 * h, 0,
       hw, -0.08 * h, 0,
       hw,  0.92 * h, 0.08 * s,
      -hw,  0.92 * h, 0.08 * s
    );
    uvs.push(0, 0, 1, 0, 1, 1, 0, 1);
    indices.push(0, 1, 2, 0, 2, 3);

    // Plane B (crossed at 72 deg around Y axis, 2 tris -> total 4 tris!)
    const ang = 1.25;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    const base = 4;
    const ptsB: Array<[number, number, number]> = [
      [-hw, -0.08 * h, 0],
      [ hw, -0.08 * h, 0],
      [ hw,  0.92 * h, -0.06 * s],
      [-hw,  0.92 * h, -0.06 * s],
    ];
    for (const [x, y, z] of ptsB) {
      positions.push(x * ca - z * sa, y, x * sa + z * ca);
    }
    uvs.push(0, 0, 1, 0, 1, 1, 0, 1);
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  } else {
    // 6-triangle organic curved 3-strip arched sprig card (8 vertices, 6 triangles)
    const rows = [
      { v: 0.0, y: -0.06 * h, z: 0.0, w: hw * 0.78 },
      { v: 0.35, y: 0.28 * h, z: 0.14 * s, w: hw * 1.06 },
      { v: 0.72, y: 0.64 * h, z: 0.12 * s, w: hw * 1.02 },
      { v: 1.0, y: 0.96 * h, z: -0.05 * s, w: hw * 0.72 },
    ];
    for (const r of rows) {
      positions.push(-r.w, r.y, r.z, r.w, r.y, r.z);
      uvs.push(0, r.v, 1, r.v);
    }
    for (let i = 0; i < 3; i++) {
      const a = i * 2;
      const b = i * 2 + 1;
      const c = (i + 1) * 2 + 1;
      const d = (i + 1) * 2;
      indices.push(a, b, c, a, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  // Neutral white vertex colors so baked PBR Albedo texture displays at 100% fidelity
  const vCount = positions.length / 3;
  const cols = new Float32Array(vCount * 3).fill(1.0);
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  return ensureStandardAttributes(geo);
}

/**
 * Encodes SpeedTree / Unreal Engine / Unity standard Wind Weights directly into
 * the exported .GLB mesh vertices:
 *   R = Primary Trunk/Branch Sway  (height^1.55)
 *   G = Secondary Leaf Flutter     (tip radial distance, boosted on foliage meshes)
 *   B = Per-Branch Phase Variation (spatial hash for non-synchronized swaying)
 *
 * Always writes the glTF custom attribute `_WIND_WEIGHTS` (vec3).
 * When `channel === 'vertex_color'`, also writes directly into `color` (COLOR_0)
 * for plug-and-play compatibility with Unreal Engine & Unity vertex-color wind shaders.
 */
export function bakeGlbWindWeightsOnObject(
  root: THREE.Object3D,
  channel: 'custom_attr' | 'vertex_color' = 'custom_attr'
): void {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const minY = box.min.y;
  const totalH = Math.max(0.5, box.max.y - box.min.y);
  const center = new THREE.Vector3();
  const bSize = new THREE.Vector3();
  box.getCenter(center);
  box.getSize(bSize);
  const maxHorizR = Math.max(0.35, Math.hypot(bSize.x, bSize.z) * 0.5);

  const wp = new THREE.Vector3();

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.geometry) return;
    // Clone geometry so we never mutate the live viewport mesh
    const geo = obj.geometry.clone();
    obj.geometry = geo;
    const pos = geo.attributes.position;
    if (!pos) return;

    const isFoliage =
      obj.name.toLowerCase().includes('foliage') ||
      obj.name.toLowerCase().includes('leaf') ||
      obj.name.toLowerCase().includes('flower');

    const windArr = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      wp.fromBufferAttribute(pos, i).applyMatrix4(obj.matrixWorld);
      const hFrac = THREE.MathUtils.clamp((wp.y - minY) / totalH, 0, 1);
      const rFrac = THREE.MathUtils.clamp(
        Math.hypot(wp.x - center.x, wp.z - center.z) / maxHorizR,
        0,
        1
      );

      // R: Main branch sway (anchored 0 at roots, smooth 1.0 at canopy crown)
      const swayR = Math.pow(hFrac, 1.55);
      // G: High-frequency leaf flutter
      const flutterG = isFoliage
        ? THREE.MathUtils.clamp(0.35 + rFrac * 0.65, 0, 1)
        : THREE.MathUtils.clamp(rFrac * 0.42 * hFrac, 0, 0.55);
      // B: Per-branch spatial phase hash (0..1)
      const hx = Math.floor(wp.x * 1.4);
      const hy = Math.floor(wp.y * 1.4);
      const hz = Math.floor(wp.z * 1.4);
      const hashSin = Math.sin(hx * 12.9898 + hy * 78.233 + hz * 37.719) * 43758.5453;
      const phaseB = hashSin - Math.floor(hashSin);

      windArr[i * 3] = swayR;
      windArr[i * 3 + 1] = flutterG;
      windArr[i * 3 + 2] = phaseB;
    }

    // Standard glTF 2.0 custom vertex attribute (underscore-prefixed per glTF spec)
    geo.setAttribute('_WIND_WEIGHTS', new THREE.BufferAttribute(windArr, 3));

    if (channel === 'vertex_color') {
      geo.setAttribute('color', new THREE.BufferAttribute(windArr.slice(), 3));
    }
  });
}
