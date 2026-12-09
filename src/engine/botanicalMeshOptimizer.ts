import * as THREE from 'three';
import { MeshoptSimplifier } from 'meshoptimizer';

export interface OptimizeBotanicalOptions {
  /** Target triangle ratio between 0.02 (98% reduction) and 0.95 (5% reduction). Default: 0.5 */
  ratio?: number;
  /** Maximum relative geometric deviation error (0.01 to 0.15). Default: 0.02 */
  maxError?: number;
  /**
   * If true, locks border edges. Crucial for leaf cards, single-sided petal meshes,
   * fronds, and foliage clusters to prevent silhouette erosion. Default: true
   */
  preserveBorders?: boolean;
  /**
   * If true, prioritizes preserving UV seam continuity and coordinates. Default: true
   */
  preserveUVs?: boolean;
  /**
   * Recalculate smooth normals after decimation. Default: true
   */
  smoothNormals?: boolean;
  /**
   * Also optimize the ecosystem ground base if present in the group. Default: false
   */
  optimizeBase?: boolean;
}

export interface OptimizationStats {
  originalTris: number;
  originalVerts: number;
  optimizedTris: number;
  optimizedVerts: number;
  reductionPercentage: number;
  meshesProcessed: number;
  durationMs: number;
}

/**
 * Optimizes a single THREE.BufferGeometry using Meshoptimizer WASM.
 * Accurately respects UV coordinates, vertex colors, aWeldInv masks and foliage silhouettes.
 */
export async function optimizeBufferGeometry(
  geometry: THREE.BufferGeometry,
  options: OptimizeBotanicalOptions = {}
): Promise<THREE.BufferGeometry> {
  const {
    ratio = 0.5,
    maxError = 0.02,
    preserveBorders = true,
    preserveUVs = true,
    smoothNormals = true,
  } = options;

  // Initialize Meshopt WASM if needed
  try {
    if ((MeshoptSimplifier as any).ready) {
      await (MeshoptSimplifier as any).ready;
    }
  } catch (err) {
    console.warn('[BotanicalMeshOptimizer] MeshoptSimplifier.ready warning:', err);
  }

  let geo = geometry;
  if (!geo.index) {
    const tempGeo = geo.clone();
    const pos = tempGeo.getAttribute('position');
    if (!pos || pos.count === 0) return geometry;
    const indices = new Uint32Array(pos.count);
    for (let i = 0; i < pos.count; i++) indices[i] = i;
    tempGeo.setIndex(new THREE.BufferAttribute(indices, 1));
    geo = tempGeo;
  }

  const posAttr = geo.getAttribute('position') as THREE.BufferAttribute;
  const uvAttr = geo.getAttribute('uv') as THREE.BufferAttribute | undefined;
  const colorAttr = geo.getAttribute('color') as THREE.BufferAttribute | undefined;
  const aWeldInvAttr = geo.getAttribute('aWeldInv') as THREE.BufferAttribute | undefined;
  const normalAttr = geo.getAttribute('normal') as THREE.BufferAttribute | undefined;
  const idxAttr = geo.getIndex()!;

  if (!posAttr || posAttr.count < 3 || !idxAttr || idxAttr.count < 3) {
    return geometry;
  }

  const posArray = new Float32Array(posAttr.array);
  const indexArray = new Uint32Array(idxAttr.array);
  const targetIndexCount = Math.max(12, Math.floor((indexArray.length * Math.max(0.01, Math.min(0.99, ratio))) / 3) * 3);

  if (indexArray.length <= targetIndexCount) {
    return geometry;
  }

  const flags: string[] = [];
  if (preserveBorders) {
    flags.push('LockBorder');
  }

  let simplifiedIndices: Uint32Array | null = null;

  // Multi-attribute simplification for botanicals with UV textures (bark maps, leaf card atlases)
  if (preserveUVs && uvAttr && uvAttr.count > 0 && typeof (MeshoptSimplifier as any).simplifyWithAttributes === 'function') {
    const uvArray = new Float32Array(uvAttr.array);
    // Weight UV preservation strongly (1.5) so leaf veins and atlas borders do not slip
    const weights = [1.5, 1.5];
    const attempts = [
      { err: maxError, flags },
      { err: Math.min(0.12, maxError * 2), flags },
      { err: Math.min(0.25, maxError * 4), flags },
      // Fallback with open borders if locked border prevented reaching target
      { err: Math.min(0.20, maxError * 3), flags: [] },
    ];

    for (const att of attempts) {
      try {
        const [resIdx] = (MeshoptSimplifier as any).simplifyWithAttributes(
          indexArray,
          posArray,
          3,
          uvArray,
          2,
          weights,
          null,
          targetIndexCount,
          att.err,
          att.flags
        );
        if (resIdx && resIdx.length < indexArray.length && resIdx.length >= 12) {
          simplifiedIndices = resIdx;
          if (resIdx.length <= targetIndexCount * 1.15) break;
        }
      } catch (_) {}
    }
  }

  // Standard positional simplification
  if (!simplifiedIndices) {
    const attempts = [
      { err: maxError, flags },
      { err: Math.min(0.12, maxError * 2.5), flags },
      { err: Math.min(0.30, maxError * 5.0), flags: [] },
      { err: 0.60, flags: [] },
    ];

    for (const att of attempts) {
      try {
        const [resIdx] = (MeshoptSimplifier as any).simplify(
          indexArray,
          posArray,
          3,
          targetIndexCount,
          att.err,
          att.flags
        );
        if (resIdx && resIdx.length < indexArray.length && resIdx.length >= 12) {
          simplifiedIndices = resIdx;
          if (resIdx.length <= targetIndexCount * 1.15) break;
        }
      } catch (_) {}
    }
  }

  if (!simplifiedIndices || simplifiedIndices.length === 0 || simplifiedIndices.length >= indexArray.length) {
    return geometry; // Could not reduce further within acceptable quality
  }

  // Remap and compact used vertices to purge orphaned vertices and shrink memory footprint
  const finalIndices = simplifiedIndices;
  const usedVerts = new Set<number>();
  for (let i = 0; i < finalIndices.length; i++) {
    usedVerts.add(finalIndices[i]);
  }

  const oldToNew = new Map<number, number>();
  const compactedPositions: number[] = [];
  const compactedUVs: number[] = [];
  const compactedColors: number[] = [];
  const compactedWeldInv: number[] = [];
  const compactedNormals: number[] = [];

  const sortedVerts = Array.from(usedVerts).sort((a, b) => a - b);

  for (const oldIdx of sortedVerts) {
    oldToNew.set(oldIdx, compactedPositions.length / 3);
    compactedPositions.push(
      posArray[oldIdx * 3],
      posArray[oldIdx * 3 + 1],
      posArray[oldIdx * 3 + 2]
    );

    if (uvAttr) {
      compactedUVs.push(
        uvAttr.getX(oldIdx),
        uvAttr.getY(oldIdx)
      );
    }

    if (colorAttr) {
      compactedColors.push(
        colorAttr.getX(oldIdx),
        colorAttr.getY(oldIdx),
        colorAttr.getZ(oldIdx)
      );
    }

    if (aWeldInvAttr) {
      compactedWeldInv.push(aWeldInvAttr.getX(oldIdx));
    }

    if (normalAttr && !smoothNormals) {
      compactedNormals.push(
        normalAttr.getX(oldIdx),
        normalAttr.getY(oldIdx),
        normalAttr.getZ(oldIdx)
      );
    }
  }

  const remappedIndices = new Uint32Array(finalIndices.length);
  for (let i = 0; i < finalIndices.length; i++) {
    remappedIndices[i] = oldToNew.get(finalIndices[i]) ?? 0;
  }

  const resultGeo = new THREE.BufferGeometry();
  resultGeo.setAttribute('position', new THREE.Float32BufferAttribute(compactedPositions, 3));

  if (uvAttr && compactedUVs.length > 0) {
    resultGeo.setAttribute('uv', new THREE.Float32BufferAttribute(compactedUVs, 2));
  }

  // CRITICAL: Preserve vertex colors! Without this attribute, materials with vertexColors: true turn 100% pitch black
  if (colorAttr && compactedColors.length > 0) {
    resultGeo.setAttribute('color', new THREE.Float32BufferAttribute(compactedColors, 3));
  } else {
    // If original lacked color attribute, fill neutral white so vertexColors shader doesn't sample undefined black
    const defaultWhite = new Float32Array((compactedPositions.length / 3) * 3).fill(1.0);
    resultGeo.setAttribute('color', new THREE.BufferAttribute(defaultWhite, 3));
  }

  // Preserve procedural weld mask for GPU vertex displacement
  if (aWeldInvAttr && compactedWeldInv.length > 0) {
    resultGeo.setAttribute('aWeldInv', new THREE.Float32BufferAttribute(compactedWeldInv, 1));
  } else {
    // Provide a safe zeroed aWeldInv so custom botanical vertex shaders don't crash or read garbage
    const zeroWeld = new Float32Array(compactedPositions.length / 3).fill(0.0);
    resultGeo.setAttribute('aWeldInv', new THREE.BufferAttribute(zeroWeld, 1));
  }

  if (compactedNormals.length > 0) {
    resultGeo.setAttribute('normal', new THREE.Float32BufferAttribute(compactedNormals, 3));
  }

  resultGeo.setIndex(new THREE.BufferAttribute(remappedIndices, 1));

  if (smoothNormals || !normalAttr) {
    resultGeo.computeVertexNormals();
  }

  return resultGeo;
}

/**
 * Optimizes an entire botanical Three.js hierarchy (Object3D or Group).
 * Recursively decimates all meshes while preserving botanical materials,
 * transforms, and hierarchy.
 */
export async function optimizeBotanicalTree(
  root: THREE.Object3D,
  options: OptimizeBotanicalOptions = {}
): Promise<{ root: THREE.Object3D; stats: OptimizationStats }> {
  const startTime = performance.now();

  let originalTris = 0;
  let originalVerts = 0;
  let optimizedTris = 0;
  let optimizedVerts = 0;
  let meshesProcessed = 0;

  const targetMeshes: THREE.Mesh[] = [];

  root.traverse((child) => {
    if (child instanceof THREE.Mesh && child.geometry) {
      if (!options.optimizeBase && (child.name.includes('EcosystemBase') || child.name.includes('GroundDisk'))) {
        return;
      }
      targetMeshes.push(child);
      const pos = child.geometry.getAttribute('position');
      const idx = child.geometry.getIndex();
      if (pos) {
        originalVerts += pos.count;
        originalTris += idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
      }
    }
  });

  for (const mesh of targetMeshes) {
    // Foliage cards are usually open borders; trunk and limbs may be semi-closed
    const isFoliage = mesh.name.toLowerCase().includes('foliage') ||
                      mesh.name.toLowerCase().includes('leaf') ||
                      mesh.name.toLowerCase().includes('canopy') ||
                      mesh.name.toLowerCase().includes('flower');

    const meshOptions: OptimizeBotanicalOptions = {
      ...options,
      preserveBorders: isFoliage ? true : (options.preserveBorders ?? true),
    };

    const newGeo = await optimizeBufferGeometry(mesh.geometry, meshOptions);
    if (newGeo !== mesh.geometry) {
      mesh.geometry.dispose();
      mesh.geometry = newGeo;

      // Ensure material knows the geometry updated attributes and triggers shader re-evaluation if needed
      if (mesh.material) {
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => {
            m.needsUpdate = true;
          });
        } else {
          mesh.material.needsUpdate = true;
        }
      }

      meshesProcessed++;
    }

    const pos = mesh.geometry.getAttribute('position');
    const idx = mesh.geometry.getIndex();
    if (pos) {
      optimizedVerts += pos.count;
      optimizedTris += idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
    }
  }

  const durationMs = Math.round(performance.now() - startTime);
  const reductionPercentage = originalTris > 0
    ? Math.round(((originalTris - optimizedTris) / originalTris) * 100)
    : 0;

  return {
    root,
    stats: {
      originalTris,
      originalVerts,
      optimizedTris,
      optimizedVerts,
      reductionPercentage,
      meshesProcessed,
      durationMs,
    },
  };
}
