import * as THREE from 'three';

/**
 * SpeedTree-style viewport tools for Arborea:
 *  1. Compute AO  -> per-vertex canopy ambient occlusion baked from a voxel density field
 *  2. Color Variation -> ±hue/brightness variation per leaf clump (breaks the plastic single-tone look)
 *  3. Render View Modes -> Standard | Scribed (wireframe) | AO | Albedo Check | Subsurface Check
 *
 * Everything is non-destructive: original vertex/instance colors and materials are stored in userData
 * and restored when switching back to Standard or re-baking with new settings.
 */

export type RenderViewMode = 'standard' | 'scribed' | 'ao' | 'albedo' | 'subsurface';

export const RENDER_VIEW_MODE_META: Record<RenderViewMode, { label: string; short: string; icon: string; hint: string }> = {
  standard: { label: 'Standard', short: 'Std', icon: '🌳', hint: 'Render PBR completo con luces, sombras y shaders' },
  scribed: { label: 'Scribed / Wireframe', short: 'Wire', icon: '🕸️', hint: 'Superficie blanca con alambre de topología (segmentos y soldaduras)' },
  ao: { label: 'AO (Oclusión)', short: 'AO', icon: '🌑', hint: 'Muestra solo la oclusión ambiental calculada por vértice' },
  albedo: { label: 'Albedo Check', short: 'Albedo', icon: '🎨', hint: 'Color base sin iluminación para revisar texturas y paletas' },
  subsurface: { label: 'Subsurface Check', short: 'SSS', icon: '🍃', hint: 'Visualiza la translucidez de hojas frente a la madera' },
};

export interface CanopyAOOptions {
  /** 0 = sin AO, 1 = AO completa */
  aoStrength: number;
  /** 0 .. 0.3 -> ±% variación de matiz/brillo por racimo de hojas */
  colorVariation: number;
  seed?: number;
}

export interface CanopyAOResult {
  ms: number;
  vertices: number;
  instances: number;
}

const BASE_COLOR_KEY = '__arbBaseColor';
const BASE_COLOR_ITEM_KEY = '__arbBaseColorItem';
const AO_COLOR_KEY = '__arbAOOnly';
const INST_BASE_KEY = '__arbInstBaseColor';
const INST_AO_KEY = '__arbInstAOOnly';

function firstMaterial(m: THREE.Material | THREE.Material[]): THREE.Material {
  return Array.isArray(m) ? m[0] : m;
}

function forEachMaterial(m: THREE.Material | THREE.Material[], fn: (mat: THREE.Material) => void) {
  if (Array.isArray(m)) m.forEach(fn);
  else if (m) fn(m);
}

export function isFoliageMesh(mesh: THREE.Mesh): boolean {
  const n = (mesh.name || '').toLowerCase();
  if (/trunk|branch|stem|root|wood|bark/.test(n) && !/leaf|foliage/.test(n)) return false;
  if (/foliage|leaf|leaves|canopy|flower|petal|needle|frond|blossom/.test(n)) return true;
  const mat = firstMaterial(mesh.material) as THREE.MeshStandardMaterial;
  return (mat?.alphaTest ?? 0) > 0.01;
}

function collectMeshes(group: THREE.Object3D): THREE.Mesh[] {
  const out: THREE.Mesh[] = [];
  group.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || m.userData.__arbOverlay) return;
    if (!m.geometry?.attributes?.position) return;
    out.push(m);
  });
  return out;
}

function hash3(x: number, y: number, z: number, seed: number): number {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647 + seed * 144665) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return ((h >>> 0) % 100000) / 100000;
}

/** Fibonacci hemisphere-weighted direction set (sky light comes mostly from above) */
function buildDirections(count: number): { dirs: THREE.Vector3[]; weights: number[] } {
  const dirs: THREE.Vector3[] = [];
  const weights: number[] = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const y = 1 - (i / (count - 1)) * 2;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const th = golden * i;
    dirs.push(new THREE.Vector3(Math.cos(th) * r, y, Math.sin(th) * r));
    weights.push(Math.max(0.06, 0.38 + 0.62 * y));
  }
  return { dirs, weights };
}

interface MeshSample {
  mesh: THREE.Mesh;
  world: Float32Array;
  normals: Float32Array | null;
  instanced: boolean;
}

/**
 * Bake canopy ambient occlusion + per-clump leaf color variation into vertex colors / instance colors.
 * Stores an AO-only copy for the "AO" render view mode.
 */
export function bakeCanopyAOAndColorVariation(group: THREE.Object3D, opts: CanopyAOOptions): CanopyAOResult {
  const t0 = performance.now();
  const strength = THREE.MathUtils.clamp(opts.aoStrength, 0, 1);
  const variation = THREE.MathUtils.clamp(opts.colorVariation, 0, 0.35);
  const seed = Math.floor(opts.seed ?? 1337);

  group.updateMatrixWorld(true);
  const meshes = collectMeshes(group);

  // Un-share geometries so per-mesh world-space AO never bleeds across meshes
  const geoUse = new Map<THREE.BufferGeometry, number>();
  for (const m of meshes) {
    if ((m as THREE.InstancedMesh).isInstancedMesh) continue;
    geoUse.set(m.geometry, (geoUse.get(m.geometry) ?? 0) + 1);
  }
  const seenShared = new Set<THREE.BufferGeometry>();
  for (const m of meshes) {
    if ((m as THREE.InstancedMesh).isInstancedMesh) continue;
    if ((geoUse.get(m.geometry) ?? 0) > 1) {
      if (seenShared.has(m.geometry)) m.geometry = m.geometry.clone();
      else seenShared.add(m.geometry);
    }
  }

  // ---------- Pass 1: world-space samples + bounds ----------
  const box = new THREE.Box3();
  const samples: MeshSample[] = [];
  const v = new THREE.Vector3();
  const nrm = new THREE.Vector3();
  const nMat = new THREE.Matrix3();
  const instMat = new THREE.Matrix4();
  const tmpMat = new THREE.Matrix4();
  let totalVerts = 0;
  let totalInstances = 0;

  for (const mesh of meshes) {
    const pos = mesh.geometry.attributes.position as THREE.BufferAttribute;
    const inst = (mesh as THREE.InstancedMesh).isInstancedMesh ? (mesh as THREE.InstancedMesh) : null;
    if (inst) {
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      const c = new THREE.Vector3();
      mesh.geometry.boundingBox!.getCenter(c);
      const world = new Float32Array(inst.count * 3);
      for (let i = 0; i < inst.count; i++) {
        inst.getMatrixAt(i, instMat);
        tmpMat.multiplyMatrices(mesh.matrixWorld, instMat);
        v.copy(c).applyMatrix4(tmpMat);
        world[i * 3] = v.x;
        world[i * 3 + 1] = v.y;
        world[i * 3 + 2] = v.z;
        box.expandByPoint(v);
      }
      totalInstances += inst.count;
      samples.push({ mesh, world, normals: null, instanced: true });
      continue;
    }
    if (pos.count < 9) {
      // Tiny shader warm-up meshes: keep them in the list (they still need a color attribute) but don't bound
      samples.push({ mesh, world: new Float32Array(pos.count * 3), normals: null, instanced: false });
      continue;
    }
    const nAttr = mesh.geometry.attributes.normal as THREE.BufferAttribute | undefined;
    nMat.getNormalMatrix(mesh.matrixWorld);
    const world = new Float32Array(pos.count * 3);
    const normals = nAttr ? new Float32Array(pos.count * 3) : null;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      world[i * 3] = v.x;
      world[i * 3 + 1] = v.y;
      world[i * 3 + 2] = v.z;
      box.expandByPoint(v);
      if (nAttr && normals) {
        nrm.fromBufferAttribute(nAttr, i).applyMatrix3(nMat).normalize();
        normals[i * 3] = nrm.x;
        normals[i * 3 + 1] = nrm.y;
        normals[i * 3 + 2] = nrm.z;
      }
    }
    totalVerts += pos.count;
    samples.push({ mesh, world, normals, instanced: false });
  }

  if (box.isEmpty()) {
    return { ms: performance.now() - t0, vertices: 0, instances: 0 };
  }

  // ---------- Pass 2: voxel density grid ----------
  const size = new THREE.Vector3();
  box.getSize(size);
  const maxDim = Math.max(size.x, size.y, size.z, 0.5);
  const RES = 40;
  const cell = maxDim / RES;
  const origin = box.min.clone().addScalar(-cell * 1.5);
  const nx = Math.min(64, Math.ceil(size.x / cell) + 3);
  const ny = Math.min(64, Math.ceil(size.y / cell) + 3);
  const nz = Math.min(64, Math.ceil(size.z / cell) + 3);
  const nCells = nx * ny * nz;
  const counts = new Float32Array(nCells);
  const cellIdx = (ix: number, iy: number, iz: number) => ix + nx * (iy + ny * iz);

  for (const s of samples) {
    const w = s.instanced ? 4 : 1;
    const arr = s.world;
    const n = arr.length / 3;
    if (!s.instanced && n < 9) continue;
    for (let i = 0; i < n; i++) {
      const ix = Math.floor((arr[i * 3] - origin.x) / cell);
      const iy = Math.floor((arr[i * 3 + 1] - origin.y) / cell);
      const iz = Math.floor((arr[i * 3 + 2] - origin.z) / cell);
      if (ix < 0 || iy < 0 || iz < 0 || ix >= nx || iy >= ny || iz >= nz) continue;
      counts[cellIdx(ix, iy, iz)] += w;
    }
  }

  let sumNZ = 0;
  let nNZ = 0;
  for (let i = 0; i < nCells; i++) {
    if (counts[i] > 0) {
      sumNZ += counts[i];
      nNZ++;
    }
  }
  const k = Math.max(2, (nNZ > 0 ? sumNZ / nNZ : 4) * 0.55);
  const occ = new Float32Array(nCells);
  for (let i = 0; i < nCells; i++) occ[i] = counts[i] > 0 ? 1 - Math.exp(-counts[i] / k) : 0;

  // ---------- Pass 3: per-cell sky visibility (ray-marched through occupancy) ----------
  const { dirs, weights } = buildDirections(18);
  let wSum = 0;
  for (const w of weights) wSum += w;
  const vis = new Float32Array(nCells);
  const groundY = box.min.y;
  const maxSteps = 16;
  const absorb = 0.5;
  for (let iz = 0; iz < nz; iz++) {
    for (let iy = 0; iy < ny; iy++) {
      for (let ix = 0; ix < nx; ix++) {
        const cx = origin.x + (ix + 0.5) * cell;
        const cy = origin.y + (iy + 0.5) * cell;
        const cz = origin.z + (iz + 0.5) * cell;
        let acc = 0;
        for (let d = 0; d < dirs.length; d++) {
          const dir = dirs[d];
          let T = 1;
          for (let st = 1; st <= maxSteps; st++) {
            const px = cx + dir.x * st * cell;
            const py = cy + dir.y * st * cell;
            const pz = cz + dir.z * st * cell;
            if (py < groundY) {
              T *= 0.42; // ground bounce is darker than open sky
              break;
            }
            const jx = Math.floor((px - origin.x) / cell);
            const jy = Math.floor((py - origin.y) / cell);
            const jz = Math.floor((pz - origin.z) / cell);
            if (jx < 0 || jy < 0 || jz < 0 || jx >= nx || jy >= ny || jz >= nz) break;
            const o = occ[cellIdx(jx, jy, jz)];
            if (o > 0) {
              T *= 1 - o * absorb;
              if (T < 0.03) break;
            }
          }
          acc += T * weights[d];
        }
        vis[cellIdx(ix, iy, iz)] = acc / wSum;
      }
    }
  }

  const sampleVis = (x: number, y: number, z: number): number => {
    const fx = (x - origin.x) / cell - 0.5;
    const fy = (y - origin.y) / cell - 0.5;
    const fz = (z - origin.z) / cell - 0.5;
    const x0 = THREE.MathUtils.clamp(Math.floor(fx), 0, nx - 2);
    const y0 = THREE.MathUtils.clamp(Math.floor(fy), 0, ny - 2);
    const z0 = THREE.MathUtils.clamp(Math.floor(fz), 0, nz - 2);
    const tx = THREE.MathUtils.clamp(fx - x0, 0, 1);
    const ty = THREE.MathUtils.clamp(fy - y0, 0, 1);
    const tz = THREE.MathUtils.clamp(fz - z0, 0, 1);
    const c000 = vis[cellIdx(x0, y0, z0)];
    const c100 = vis[cellIdx(x0 + 1, y0, z0)];
    const c010 = vis[cellIdx(x0, y0 + 1, z0)];
    const c110 = vis[cellIdx(x0 + 1, y0 + 1, z0)];
    const c001 = vis[cellIdx(x0, y0, z0 + 1)];
    const c101 = vis[cellIdx(x0 + 1, y0, z0 + 1)];
    const c011 = vis[cellIdx(x0, y0 + 1, z0 + 1)];
    const c111 = vis[cellIdx(x0 + 1, y0 + 1, z0 + 1)];
    const c00 = c000 + (c100 - c000) * tx;
    const c10 = c010 + (c110 - c010) * tx;
    const c01 = c001 + (c101 - c001) * tx;
    const c11 = c011 + (c111 - c011) * tx;
    const c0 = c00 + (c10 - c00) * ty;
    const c1 = c01 + (c11 - c01) * ty;
    return c0 + (c1 - c0) * tz;
  };

  const aoFromVis = (vv: number) => {
    // Remap so open-sky tips stay ~1.0 and deep crown interior drops to ~0.25
    const r = THREE.MathUtils.clamp((vv - 0.12) / 0.78, 0, 1);
    return Math.pow(r, 1.15);
  };

  const clump = Math.max(0.16, maxDim / 55);

  // ---------- Pass 4: write colors ----------
  const materialsNeedingVC = new Set<THREE.Material>();
  for (const s of samples) {
    const mesh = s.mesh;
    const foliage = isFoliageMesh(mesh);

    if (s.instanced) {
      const inst = mesh as THREE.InstancedMesh;
      const count = inst.count;
      let base = inst.userData[INST_BASE_KEY] as Float32Array | undefined;
      if (!base || base.length !== count * 3) {
        base = new Float32Array(count * 3);
        if (inst.instanceColor) base.set((inst.instanceColor.array as Float32Array).subarray(0, count * 3));
        else base.fill(1);
        inst.userData[INST_BASE_KEY] = base;
      }
      const aoOnly = new Float32Array(count * 3);
      const col = new THREE.Color();
      for (let i = 0; i < count; i++) {
        const x = s.world[i * 3];
        const y = s.world[i * 3 + 1];
        const z = s.world[i * 3 + 2];
        const ao = aoFromVis(sampleVis(x, y, z));
        aoOnly[i * 3] = aoOnly[i * 3 + 1] = aoOnly[i * 3 + 2] = ao;
        const aoMul = 1 - strength * (1 - ao);
        let r = base[i * 3] * aoMul;
        let g = base[i * 3 + 1] * aoMul;
        let b = base[i * 3 + 2] * aoMul;
        if (foliage && variation > 0) {
          const h1 = hash3(i, 7, 3, seed) * 2 - 1;
          const h2 = hash3(i, 11, 5, seed + 17) * 2 - 1;
          const bright = 1 + h1 * variation;
          r *= bright * (1 + h2 * variation * 0.8);
          g *= bright * (1 + h2 * variation * 0.15);
          b *= bright * (1 - h2 * variation * 0.6);
        }
        col.setRGB(r, g, b);
        inst.setColorAt(i, col);
      }
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.userData[INST_AO_KEY] = aoOnly;
      continue;
    }

    const geo = mesh.geometry;
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const count = pos.count;
    const existing = geo.attributes.color as THREE.BufferAttribute | undefined;
    let base = geo.userData[BASE_COLOR_KEY] as Float32Array | undefined;
    let item = (geo.userData[BASE_COLOR_ITEM_KEY] as number | undefined) ?? 3;
    if (!base || base.length !== count * item) {
      item = existing ? existing.itemSize : 3;
      base = new Float32Array(count * item);
      if (existing) {
        for (let i = 0; i < count; i++) {
          base[i * item] = existing.getX(i);
          base[i * item + 1] = existing.getY(i);
          base[i * item + 2] = existing.getZ(i);
          if (item === 4) base[i * item + 3] = existing.getW(i);
        }
      } else {
        base.fill(1);
      }
      geo.userData[BASE_COLOR_KEY] = base;
      geo.userData[BASE_COLOR_ITEM_KEY] = item;
    }

    const out = new Float32Array(count * item);
    const aoOnly = new Float32Array(count * 3);
    const tiny = count < 9;
    for (let i = 0; i < count; i++) {
      let ao = 1;
      if (!tiny) {
        let x = s.world[i * 3];
        let y = s.world[i * 3 + 1];
        let z = s.world[i * 3 + 2];
        if (s.normals) {
          x += s.normals[i * 3] * cell * 0.6;
          y += s.normals[i * 3 + 1] * cell * 0.6;
          z += s.normals[i * 3 + 2] * cell * 0.6;
        }
        ao = aoFromVis(sampleVis(x, y, z));
      }
      aoOnly[i * 3] = aoOnly[i * 3 + 1] = aoOnly[i * 3 + 2] = ao;
      const aoMul = 1 - strength * (1 - ao);
      let r = base[i * item] * aoMul;
      let g = base[i * item + 1] * aoMul;
      let b = base[i * item + 2] * aoMul;
      if (foliage && variation > 0 && !tiny) {
        const qx = Math.floor(s.world[i * 3] / clump);
        const qy = Math.floor(s.world[i * 3 + 1] / clump);
        const qz = Math.floor(s.world[i * 3 + 2] / clump);
        const h1 = hash3(qx, qy, qz, seed) * 2 - 1;
        const h2 = hash3(qz, qx, qy, seed + 31) * 2 - 1;
        const bright = 1 + h1 * variation;
        r *= bright * (1 + h2 * variation * 0.8);
        g *= bright * (1 + h2 * variation * 0.15);
        b *= bright * (1 - h2 * variation * 0.6);
      }
      out[i * item] = r;
      out[i * item + 1] = g;
      out[i * item + 2] = b;
      if (item === 4) out[i * item + 3] = base[i * item + 3];
    }
    geo.setAttribute('color', new THREE.BufferAttribute(out, item));
    geo.userData[AO_COLOR_KEY] = aoOnly;
    forEachMaterial(mesh.material, (mat) => materialsNeedingVC.add(mat));
  }

  // Enable vertex colors on every touched material (remember original state)
  for (const mat of materialsNeedingVC) {
    const m = mat as THREE.MeshStandardMaterial;
    if (!('vertexColors' in m)) continue;
    if (m.userData.__arbOrigVC === undefined) m.userData.__arbOrigVC = m.vertexColors;
    if (!m.vertexColors) {
      m.vertexColors = true;
      m.needsUpdate = true;
    }
  }
  // Safety net: any mesh using a vertexColors material must own a color attribute (avoids black meshes)
  for (const mesh of meshes) {
    let needs = false;
    forEachMaterial(mesh.material, (mat) => {
      if ((mat as THREE.MeshStandardMaterial).vertexColors) needs = true;
    });
    if (needs && !mesh.geometry.attributes.color) {
      const c = new Float32Array(mesh.geometry.attributes.position.count * 3).fill(1);
      mesh.geometry.setAttribute('color', new THREE.BufferAttribute(c, 3));
    }
  }

  group.userData.__arbAOBaked = true;
  return { ms: performance.now() - t0, vertices: totalVerts, instances: totalInstances };
}

// ---------------------------------------------------------------------------------------------
// Render View Modes (non-destructive material overrides)
// ---------------------------------------------------------------------------------------------

function makeAlphaOnly<T extends THREE.Material>(mat: T, tag: string): T {
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `#ifdef USE_MAP
        vec4 arbAlphaSample = texture2D( map, vMapUv );
        diffuseColor.a *= arbAlphaSample.a;
      #endif`
    );
  };
  mat.customProgramCacheKey = () => `arb_alpha_only_${tag}`;
  return mat;
}

function buildOverride(mode: RenderViewMode, src: THREE.Material, foliage: boolean): THREE.Material {
  const s = src as THREE.MeshStandardMaterial;
  const map = s.map ?? null;
  const alphaTest = s.alphaTest ?? 0;
  const side = s.side ?? THREE.FrontSide;
  const transparent = Boolean(s.transparent);
  const opacity = s.opacity ?? 1;

  if (mode === 'scribed') {
    return makeAlphaOnly(
      new THREE.MeshLambertMaterial({
        color: foliage ? '#f3f6f2' : '#eef1f5',
        map,
        alphaTest: alphaTest || (map && foliage ? 0.35 : 0),
        side,
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 1,
      }),
      'scribed'
    );
  }
  if (mode === 'ao') {
    return makeAlphaOnly(
      new THREE.MeshBasicMaterial({
        color: '#ffffff',
        vertexColors: true,
        map,
        alphaTest: alphaTest || (map && foliage ? 0.35 : 0),
        side,
      }),
      'ao'
    );
  }
  if (mode === 'albedo') {
    return new THREE.MeshBasicMaterial({
      color: s.color ? s.color.clone() : new THREE.Color('#ffffff'),
      map,
      vertexColors: Boolean(s.vertexColors),
      alphaTest,
      side,
      transparent,
      opacity,
    });
  }
  // subsurface
  if (foliage) {
    const tint = new THREE.Color('#b9f25e');
    if (s.color) tint.lerp(s.color, 0.35);
    tint.multiplyScalar(1.35);
    return new THREE.MeshBasicMaterial({
      color: tint,
      map,
      alphaTest: alphaTest || (map ? 0.35 : 0),
      side,
      transparent,
      opacity,
    });
  }
  return new THREE.MeshBasicMaterial({ color: '#141a22', side });
}

function restoreMesh(mesh: THREE.Mesh) {
  const ud = mesh.userData;
  if (ud.__arbWireOverlay) {
    const ov = ud.__arbWireOverlay as THREE.Mesh;
    mesh.remove(ov);
    forEachMaterial(ov.material, (m) => m.dispose());
    delete ud.__arbWireOverlay;
  }
  if (ud.__arbOrigMaterial) {
    mesh.material = ud.__arbOrigMaterial as THREE.Material | THREE.Material[];
    delete ud.__arbOrigMaterial;
  }
  if (ud.__arbSwappedColor) {
    mesh.geometry.setAttribute('color', ud.__arbSwappedColor as THREE.BufferAttribute);
    delete ud.__arbSwappedColor;
  }
  if (ud.__arbSwappedInstColor) {
    (mesh as THREE.InstancedMesh).instanceColor = ud.__arbSwappedInstColor as THREE.InstancedBufferAttribute;
    delete ud.__arbSwappedInstColor;
  }
  if (ud.__arbHadNoInstColor) {
    (mesh as THREE.InstancedMesh).instanceColor = null;
    delete ud.__arbHadNoInstColor;
  }
}

/** Apply (or clear with 'standard') a viewport render mode on the whole tree group */
export function applyRenderViewMode(group: THREE.Object3D, mode: RenderViewMode): void {
  // Dispose previous overrides
  const prev = (group.userData.__arbOverrideMats as THREE.Material[] | undefined) ?? [];
  const meshes = collectMeshes(group);
  for (const mesh of meshes) restoreMesh(mesh);
  prev.forEach((m) => m.dispose());
  group.userData.__arbOverrideMats = [];
  group.userData.__arbViewMode = mode;
  if (mode === 'standard') return;

  const cache = new Map<THREE.Material, { foliage: THREE.Material; wood: THREE.Material }>();
  const created: THREE.Material[] = [];
  const getOverride = (src: THREE.Material, foliage: boolean) => {
    let entry = cache.get(src);
    if (!entry) {
      entry = { foliage: null as unknown as THREE.Material, wood: null as unknown as THREE.Material };
      cache.set(src, entry);
    }
    const key = foliage ? 'foliage' : 'wood';
    if (!entry[key]) {
      entry[key] = buildOverride(mode, src, foliage);
      created.push(entry[key]);
    }
    return entry[key];
  };

  for (const mesh of meshes) {
    const foliage = isFoliageMesh(mesh);
    const orig = mesh.material;
    mesh.userData.__arbOrigMaterial = orig;
    mesh.material = Array.isArray(orig) ? orig.map((m) => getOverride(m, foliage)) : getOverride(orig, foliage);

    if (mode === 'ao') {
      const inst = (mesh as THREE.InstancedMesh).isInstancedMesh ? (mesh as THREE.InstancedMesh) : null;
      if (inst) {
        const aoArr = inst.userData[INST_AO_KEY] as Float32Array | undefined;
        if (aoArr && aoArr.length === inst.count * 3) {
          if (inst.instanceColor) inst.userData.__arbSwappedInstColor = inst.instanceColor;
          else inst.userData.__arbHadNoInstColor = true;
          inst.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(aoArr), 3);
        }
      } else {
        const aoArr = mesh.geometry.userData[AO_COLOR_KEY] as Float32Array | undefined;
        const cur = mesh.geometry.attributes.color as THREE.BufferAttribute | undefined;
        const count = mesh.geometry.attributes.position.count;
        if (cur) mesh.userData.__arbSwappedColor = cur;
        const arr = aoArr && aoArr.length === count * 3 ? aoArr : new Float32Array(count * 3).fill(1);
        mesh.geometry.setAttribute('color', new THREE.BufferAttribute(arr, 3));
      }
    }

    if (mode === 'scribed') {
      const wireMat = new THREE.MeshBasicMaterial({
        color: '#0b0f14',
        wireframe: true,
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
      });
      created.push(wireMat);
      let overlay: THREE.Mesh;
      const inst = (mesh as THREE.InstancedMesh).isInstancedMesh ? (mesh as THREE.InstancedMesh) : null;
      if (inst) {
        const im = new THREE.InstancedMesh(inst.geometry, wireMat, inst.count);
        im.instanceMatrix = inst.instanceMatrix;
        overlay = im;
      } else {
        overlay = new THREE.Mesh(mesh.geometry, wireMat);
      }
      overlay.userData.__arbOverlay = true;
      overlay.raycast = () => {};
      overlay.frustumCulled = mesh.frustumCulled;
      overlay.renderOrder = 2;
      mesh.add(overlay);
      mesh.userData.__arbWireOverlay = overlay;
    }
  }
  group.userData.__arbOverrideMats = created;
}
