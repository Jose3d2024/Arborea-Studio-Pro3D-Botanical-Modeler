import * as THREE from 'three';
import { generatePBRPackFromImage, CustomPBRMaterialPack } from './pbrTextureExtractor';

export interface SpeciesTextureManifestItem {
  scientificName: string;
  bark: string | null;
  foliage: string | null;
}

export type SpeciesTextureManifest = Record<string, SpeciesTextureManifestItem>;

let manifestCache: SpeciesTextureManifest | null = null;
const pbrPackCache = new Map<string, CustomPBRMaterialPack>();
const threeTextureCache = new Map<string, {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture;
  aoMap: THREE.Texture;
}>();

/** Carga el manifiesto de texturas reales descargadas si existe */
export async function getSpeciesTextureManifest(): Promise<SpeciesTextureManifest> {
  if (manifestCache) return manifestCache;
  try {
    const res = await fetch('/textures/manifest.json');
    if (!res.ok) return {};
    manifestCache = await res.json();
    return manifestCache || {};
  } catch {
    return {};
  }
}

/**
 * Carga la textura real WebP de una especie (corteza o follaje) y extrae al vuelo
 * los 4 mapas PBR en formato WebP / CanvasTexture
 */
export async function loadSpeciesPBRTextures(
  speciesId: string,
  target: 'bark' | 'foliage' = 'bark'
): Promise<{
  map: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture;
  aoMap: THREE.Texture;
} | null> {
  const cacheKey = `${speciesId}_${target}`;
  if (threeTextureCache.has(cacheKey)) {
    return threeTextureCache.get(cacheKey)!;
  }

  const manifest = await getSpeciesTextureManifest();
  const item = manifest[speciesId];
  if (!item) return null;

  const url = target === 'bark' ? item.bark : item.foliage;
  if (!url) return null;

  try {
    let pack = pbrPackCache.get(cacheKey);
    if (!pack) {
      const imgRes = await fetch(url);
      if (!imgRes.ok) return null;
      const blob = await imgRes.blob();
      const file = new File([blob], `${speciesId}_${target}.webp`, { type: 'image/webp' });

      pack = await generatePBRPackFromImage(file, {
        name: `${item.scientificName} ${target}`,
        target,
        resolution: 512,
        normalStrength: target === 'bark' ? 2.8 : 1.8,
        makeSeamless: target === 'bark',
      });
      pbrPackCache.set(cacheKey, pack);
    }

    const blobToTexture = (b: Blob, srgb = false): Promise<THREE.Texture> => {
      return new Promise((resolve, reject) => {
        const img = new Image();
        const objUrl = URL.createObjectURL(b);
        img.onload = () => {
          URL.revokeObjectURL(objUrl);
          const tex = new THREE.Texture(img);
          tex.needsUpdate = true;
          if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
          tex.wrapS = THREE.RepeatWrapping;
          tex.wrapT = THREE.RepeatWrapping;
          resolve(tex);
        };
        img.onerror = reject;
        img.src = objUrl;
      });
    };

    const [map, normalMap, roughnessMap, aoMap] = await Promise.all([
      blobToTexture(pack.albedoBlob, true),
      blobToTexture(pack.normalBlob),
      blobToTexture(pack.roughnessBlob),
      blobToTexture(pack.aoBlob),
    ]);

    const result = { map, normalMap, roughnessMap, aoMap };
    threeTextureCache.set(cacheKey, result);
    return result;
  } catch (err) {
    console.warn(`No se pudieron cargar texturas reales para ${speciesId}:`, err);
    return null;
  }
}
