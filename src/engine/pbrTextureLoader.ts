import * as THREE from 'three';

export interface SpeciesTextureManifestEntry {
  scientificName: string;
  name?: string;
  category?: string;
  bark: string | null;
  foliage: string | null;
  barkLicense?: string;
  foliageLicense?: string;
}

export interface LoadedSpeciesPBRMaps {
  map: THREE.Texture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  aoMap: THREE.CanvasTexture;
}

let cachedManifest: Record<string, SpeciesTextureManifestEntry> | null = null;
let manifestPromise: Promise<Record<string, SpeciesTextureManifestEntry>> | null = null;

const pbrPackCache = new Map<string, Promise<LoadedSpeciesPBRMaps | null>>();

/**
 * Carga y cachea el manifiesto generado por scripts/downloadSpeciesTextures.mjs
 */
export async function loadSpeciesTextureManifest(): Promise<
  Record<string, SpeciesTextureManifestEntry>
> {
  if (cachedManifest) return cachedManifest;
  if (manifestPromise) return manifestPromise;

  manifestPromise = fetch('/textures/manifest.json')
    .then(async (res) => {
      if (!res.ok) return {};
      const data = (await res.json()) as Record<string, SpeciesTextureManifestEntry>;
      cachedManifest = data;
      return data;
    })
    .catch(() => {
      cachedManifest = {};
      return {};
    });

  return manifestPromise;
}

/**
 * Obtiene (o genera al vuelo y cachea) los 4 mapas PBR (Albedo, Normal, Roughness, AO)
 * a partir de la textura .webp descargada para una especie y canal ('bark' | 'foliage').
 */
export async function getSpeciesPBRMaps(
  speciesId: string,
  target: 'bark' | 'foliage',
  options?: {
    normalStrength?: number;
    makeSeamless?: boolean;
  }
): Promise<LoadedSpeciesPBRMaps | null> {
  if (!speciesId) return null;
  // Betula pendula (silver_birch) mantiene intacto su shader procedural blanco niveo de lenticelas
  if (speciesId === 'silver_birch' && target === 'bark') return null;

  const normalStrength = options?.normalStrength ?? (target === 'bark' ? 2.6 : 1.6);
  const makeSeamless = options?.makeSeamless ?? target === 'bark';
  const cacheKey = `${speciesId}::${target}::${normalStrength.toFixed(2)}::${makeSeamless ? 1 : 0}`;

  const existing = pbrPackCache.get(cacheKey);
  if (existing) return existing;

  const task = (async (): Promise<LoadedSpeciesPBRMaps | null> => {
    const manifest = await loadSpeciesTextureManifest();
    const entry = manifest[speciesId];
    const relUrl = target === 'bark' ? entry?.bark : entry?.foliage;
    if (!relUrl) return null;

    const img = await loadImageFromUrl(relUrl);
    if (!img) return null;

    const size = Math.min(1024, Math.max(256, img.naturalWidth || 512));
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;

    ctx.drawImage(img, 0, 0, size, size);
    let imgData = ctx.getImageData(0, 0, size, size);

    // Hacer tileable sin costuras para cortezas
    if (makeSeamless) {
      imgData = makeImageDataSeamless(imgData);
      ctx.putImageData(imgData, 0, 0);
    }

    // Auto-levels / De-lighting para eliminar fotos subexpuestas o con sombras de bosque
    let minL = 255;
    let maxL = 0;
    for (let i = 0; i < imgData.data.length; i += 4) {
      const lum = 0.299 * imgData.data[i] + 0.587 * imgData.data[i + 1] + 0.114 * imgData.data[i + 2];
      if (lum < minL) minL = lum;
      if (lum > maxL) maxL = lum;
    }
    const span = Math.max(40, maxL - minL);
    for (let i = 0; i < imgData.data.length; i += 4) {
      for (let c = 0; c < 3; c++) {
        const stretched = ((imgData.data[i + c] - minL) / span) * 235 + 15;
        imgData.data[i + c] = THREE.MathUtils.clamp(Math.round(stretched), 0, 255);
      }
    }
    ctx.putImageData(imgData, 0, 0);

    // 1. Albedo Texture (CanvasTexture ya procesado y tileable)
    const albedoCanvas = cloneCanvas(canvas);
    const map = new THREE.CanvasTexture(albedoCanvas);
    map.colorSpace = THREE.SRGBColorSpace;
    configureRepeatTexture(map);

    // 2. Matriz de altura normalizada [0..1] desde luminancia
    const data = imgData.data;
    const totalPixels = size * size;
    const heightMap = new Float32Array(totalPixels);
    for (let i = 0; i < totalPixels; i++) {
      const r = data[i * 4] / 255;
      const g = data[i * 4 + 1] / 255;
      const b = data[i * 4 + 2] / 255;
      heightMap[i] = 0.299 * r + 0.587 * g + 0.114 * b;
    }

    // 3. Normal Map (Filtro Sobel con envoltura periódica)
    const normalCanvas = document.createElement('canvas');
    normalCanvas.width = size;
    normalCanvas.height = size;
    const nCtx = normalCanvas.getContext('2d')!;
    const normalData = nCtx.createImageData(size, size);

    const sampleH = (x: number, y: number): number => {
      const wx = ((x % size) + size) % size;
      const wy = ((y % size) + size) % size;
      return heightMap[wy * size + wx];
    };

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const tl = sampleH(x - 1, y - 1);
        const t = sampleH(x, y - 1);
        const tr = sampleH(x + 1, y - 1);
        const l = sampleH(x - 1, y);
        const r = sampleH(x + 1, y);
        const bl = sampleH(x - 1, y + 1);
        const b = sampleH(x, y + 1);
        const br = sampleH(x + 1, y + 1);

        const dX = (tr + 2 * r + br - (tl + 2 * l + bl)) * normalStrength;
        const dY = (bl + 2 * b + br - (tl + 2 * t + tr)) * normalStrength;
        const invLen = 1.0 / Math.hypot(dX, dY, 1.0);

        const idx = (y * size + x) * 4;
        normalData.data[idx] = Math.round((-dX * invLen * 0.5 + 0.5) * 255);
        normalData.data[idx + 1] = Math.round((-dY * invLen * 0.5 + 0.5) * 255);
        normalData.data[idx + 2] = Math.round((1.0 * invLen * 0.5 + 0.5) * 255);
        normalData.data[idx + 3] = 255;
      }
    }
    nCtx.putImageData(normalData, 0, 0);
    const normalMap = new THREE.CanvasTexture(normalCanvas);
    configureRepeatTexture(normalMap);

    // 4. Roughness Map y Ambient Occlusion (AO)
    const roughCanvas = document.createElement('canvas');
    roughCanvas.width = size;
    roughCanvas.height = size;
    const rCtx = roughCanvas.getContext('2d')!;
    const roughData = rCtx.createImageData(size, size);

    const aoCanvas = document.createElement('canvas');
    aoCanvas.width = size;
    aoCanvas.height = size;
    const aCtx = aoCanvas.getContext('2d')!;
    const aoData = aCtx.createImageData(size, size);

    for (let i = 0; i < totalPixels; i++) {
      const h = heightMap[i];
      const roughVal =
        target === 'foliage'
          ? THREE.MathUtils.clamp(0.68 - h * 0.28, 0.32, 0.82)
          : THREE.MathUtils.clamp(0.95 - h * 0.34, 0.52, 0.96);

      const aoVal = THREE.MathUtils.clamp(0.35 + h * 0.65, 0.25, 1.0);

      const idx = i * 4;
      const rByte = Math.round(roughVal * 255);
      roughData.data[idx] = roughData.data[idx + 1] = roughData.data[idx + 2] = rByte;
      roughData.data[idx + 3] = 255;

      const aoByte = Math.round(aoVal * 255);
      aoData.data[idx] = aoData.data[idx + 1] = aoData.data[idx + 2] = aoByte;
      aoData.data[idx + 3] = 255;
    }

    rCtx.putImageData(roughData, 0, 0);
    const roughnessMap = new THREE.CanvasTexture(roughCanvas);
    configureRepeatTexture(roughnessMap);

    aCtx.putImageData(aoData, 0, 0);
    const aoMap = new THREE.CanvasTexture(aoCanvas);
    configureRepeatTexture(aoMap);

    return { map, normalMap, roughnessMap, aoMap };
  })();

  pbrPackCache.set(cacheKey, task);
  return task;
}

/**
 * Aplica los mapas PBR reales de la especie sobre un MeshStandardMaterial existente
 * (manteniendo intactos los uniforms y shaders personalizados como el Triplanar).
 */
export async function applySpeciesRealPBRToMaterial(
  material: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial,
  speciesId: string,
  target: 'bark' | 'foliage',
  options?: { normalStrength?: number; normalScale?: number }
): Promise<boolean> {
  const maps = await getSpeciesPBRMaps(speciesId, target, {
    normalStrength: options?.normalStrength,
  });
  if (!maps) return false;

  material.map = maps.map;
  material.normalMap = maps.normalMap;
  material.roughnessMap = maps.roughnessMap;
  material.aoMap = maps.aoMap;
  material.aoMapIntensity = target === 'bark' ? 0.75 : 0.55;
  if (target === 'bark') {
    material.color.setHex(0xffffff);
  }

  const ns = options?.normalScale ?? (target === 'bark' ? 1.8 : 1.1);
  material.normalScale.set(ns, ns);
  material.needsUpdate = true;
  return true;
}

function configureRepeatTexture(tex: THREE.Texture): void {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
}

function cloneCanvas(src: HTMLCanvasElement): HTMLCanvasElement {
  const copy = document.createElement('canvas');
  copy.width = src.width;
  copy.height = src.height;
  copy.getContext('2d')?.drawImage(src, 0, 0);
  return copy;
}

function makeImageDataSeamless(src: ImageData): ImageData {
  const w = src.width;
  const h = src.height;
  const out = new ImageData(w, h);
  const halfW = w >> 1;
  const halfH = h >> 1;

  for (let y = 0; y < h; y++) {
    // Distancia normalizada a los bordes superior/inferior con transicion suave
    const dy = Math.min(y, h - 1 - y) / (h * 0.5);
    const wy = THREE.MathUtils.smoothstep(dy, 0.0, 0.50);

    for (let x = 0; x < w; x++) {
      // Distancia normalizada a los bordes izquierdo/derecho con transicion suave
      const dx = Math.min(x, w - 1 - x) / (w * 0.5);
      const wx = THREE.MathUtils.smoothstep(dx, 0.0, 0.50);

      // Usar el minimo de ambos ejes para eliminar cualquier simetria diagonal o patron en 'X'
      const edgeWeight = Math.min(wx, wy);

      const ox = (x + halfW) % w;
      const oy = (y + halfH) % h;

      const idxOrig = (y * w + x) * 4;
      const idxOff = (oy * w + ox) * 4;

      for (let c = 0; c < 3; c++) {
        out.data[idxOrig + c] = Math.round(
          src.data[idxOrig + c] * edgeWeight + src.data[idxOff + c] * (1 - edgeWeight)
        );
      }
      out.data[idxOrig + 3] = src.data[idxOrig + 3];
    }
  }
  return out;
}

function loadImageFromUrl(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}
