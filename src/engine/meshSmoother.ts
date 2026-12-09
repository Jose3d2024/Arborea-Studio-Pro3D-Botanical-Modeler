import * as THREE from 'three';
import { ensureStandardAttributes } from './foliageGenerator';

function posKey(x: number, y: number, z: number): string {
  // 0.1 mm quantization prevents tiny FP drift while welding UV/color seams cleanly
  return `${Math.round(x * 1e4)}_${Math.round(y * 1e4)}_${Math.round(z * 1e4)}`;
}

/**
 * Recomputes true area-weighted smooth vertex normals welded by 3D vertex position
 * (handling both indexed and non-indexed geometries as well as UV/color seams).
 */
export function recomputeWeldedSmoothNormals(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const pos = geo.attributes.position;
  if (!pos || pos.count < 3) return geo;

  const index = geo.index;
  const triCount = index ? Math.floor(index.count / 3) : Math.floor(pos.count / 3);
  if (triCount === 0) return geo;

  const accum = new Map<string, [number, number, number]>();
  const vertKeys = new Array<string>(pos.count);

  for (let i = 0; i < pos.count; i++) {
    const k = posKey(pos.getX(i), pos.getY(i), pos.getZ(i));
    vertKeys[i] = k;
    if (!accum.has(k)) {
      accum.set(k, [0, 0, 0]);
    }
  }

  const p0 = new THREE.Vector3();
  const p1 = new THREE.Vector3();
  const p2 = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const fn = new THREE.Vector3();

  for (let t = 0; t < triCount; t++) {
    const i0 = index ? index.getX(t * 3) : t * 3;
    const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2;

    p0.fromBufferAttribute(pos, i0);
    p1.fromBufferAttribute(pos, i1);
    p2.fromBufferAttribute(pos, i2);

    e1.subVectors(p1, p0);
    e2.subVectors(p2, p0);
    fn.crossVectors(e1, e2); // magnitude == 2 * triangle area (area-weighted normal)

    const a0 = accum.get(vertKeys[i0]);
    const a1 = accum.get(vertKeys[i1]);
    const a2 = accum.get(vertKeys[i2]);
    if (a0) {
      a0[0] += fn.x;
      a0[1] += fn.y;
      a0[2] += fn.z;
    }
    if (a1) {
      a1[0] += fn.x;
      a1[1] += fn.y;
      a1[2] += fn.z;
    }
    if (a2) {
      a2[0] += fn.x;
      a2[1] += fn.y;
      a2[2] += fn.z;
    }
  }

  const normArr = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const sum = accum.get(vertKeys[i]);
    if (sum) {
      const len = Math.hypot(sum[0], sum[1], sum[2]);
      if (len > 1e-8) {
        normArr[i * 3] = sum[0] / len;
        normArr[i * 3 + 1] = sum[1] / len;
        normArr[i * 3 + 2] = sum[2] / len;
        continue;
      }
    }
    normArr[i * 3] = 0;
    normArr[i * 3 + 1] = 1;
    normArr[i * 3 + 2] = 0;
  }

  geo.setAttribute('normal', new THREE.BufferAttribute(normArr, 3));
  return geo;
}

function phongMidpoint(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  nax: number,
  nay: number,
  naz: number,
  nbx: number,
  nby: number,
  nbz: number,
  alpha: number
): [number, number, number] {
  const mx = 0.5 * (ax + bx);
  const my = 0.5 * (ay + by);
  const mz = 0.5 * (az + bz);

  // Project midpoint onto tangent planes at endpoints A and B (Phong tessellation)
  const da = (mx - ax) * nax + (my - ay) * nay + (mz - az) * naz;
  const db = (mx - bx) * nbx + (my - by) * nby + (mz - bz) * nbz;

  const pax = mx - da * nax;
  const pay = my - da * nay;
  const paz = mz - da * naz;

  const pbx = mx - db * nbx;
  const pby = my - db * nby;
  const pbz = mz - db * nbz;

  const qx = 0.5 * (pax + pbx);
  const qy = 0.5 * (pay + pby);
  const qz = 0.5 * (paz + pbz);

  return [
    mx + (qx - mx) * alpha,
    my + (qy - my) * alpha,
    mz + (qz - mz) * alpha,
  ];
}

/**
 * Performs 1..2 levels of curved 1->4 Phong tessellation subdivision
 * (smoothing faceted cylinders, elbows, domes, and rocks without shrinking thin twigs),
 * preserving UV and vertex colors and recomputing welded organic normals.
 */
export function subdivideSmoothPhong(
  inputGeo: THREE.BufferGeometry,
  levels: number,
  maxOutputTris = 220000,
  alpha = 0.65
): THREE.BufferGeometry {
  if (levels <= 0) {
    return recomputeWeldedSmoothNormals(inputGeo);
  }

  let current = ensureStandardAttributes(inputGeo.clone());
  recomputeWeldedSmoothNormals(current);

  const clampedLevels = Math.min(2, Math.max(1, Math.round(levels)));

  for (let pass = 0; pass < clampedLevels; pass++) {
    const pos = current.attributes.position;
    const norm = current.attributes.normal;
    const uv = current.attributes.uv;
    const col = current.attributes.color;
    if (!pos || !norm || !uv || !col) break;

    const triCount = Math.floor(pos.count / 3);
    if (triCount === 0 || triCount * 4 > maxOutputTris) break;

    const outVerts = triCount * 12; // 4 sub-triangles * 3 vertices
    const outPos = new Float32Array(outVerts * 3);
    const outNorm = new Float32Array(outVerts * 3);
    const outUv = new Float32Array(outVerts * 2);
    const outCol = new Float32Array(outVerts * 3);

    let o3 = 0;
    let o2 = 0;

    const writeTri = (
      pA: [number, number, number],
      nA: [number, number, number],
      uvA: [number, number],
      cA: [number, number, number],
      pB: [number, number, number],
      nB: [number, number, number],
      uvB: [number, number],
      cB: [number, number, number],
      pC: [number, number, number],
      nC: [number, number, number],
      uvC: [number, number],
      cC: [number, number, number]
    ) => {
      outPos[o3] = pA[0];
      outPos[o3 + 1] = pA[1];
      outPos[o3 + 2] = pA[2];
      outPos[o3 + 3] = pB[0];
      outPos[o3 + 4] = pB[1];
      outPos[o3 + 5] = pB[2];
      outPos[o3 + 6] = pC[0];
      outPos[o3 + 7] = pC[1];
      outPos[o3 + 8] = pC[2];

      outNorm[o3] = nA[0];
      outNorm[o3 + 1] = nA[1];
      outNorm[o3 + 2] = nA[2];
      outNorm[o3 + 3] = nB[0];
      outNorm[o3 + 4] = nB[1];
      outNorm[o3 + 5] = nB[2];
      outNorm[o3 + 6] = nC[0];
      outNorm[o3 + 7] = nC[1];
      outNorm[o3 + 8] = nC[2];

      outCol[o3] = cA[0];
      outCol[o3 + 1] = cA[1];
      outCol[o3 + 2] = cA[2];
      outCol[o3 + 3] = cB[0];
      outCol[o3 + 4] = cB[1];
      outCol[o3 + 5] = cB[2];
      outCol[o3 + 6] = cC[0];
      outCol[o3 + 7] = cC[1];
      outCol[o3 + 8] = cC[2];
      o3 += 9;

      outUv[o2] = uvA[0];
      outUv[o2 + 1] = uvA[1];
      outUv[o2 + 2] = uvB[0];
      outUv[o2 + 3] = uvB[1];
      outUv[o2 + 4] = uvC[0];
      outUv[o2 + 5] = uvC[1];
      o2 += 6;
    };

    const avgNorm = (
      a: [number, number, number],
      b: [number, number, number]
    ): [number, number, number] => {
      const nx = a[0] + b[0];
      const ny = a[1] + b[1];
      const nz = a[2] + b[2];
      const len = Math.hypot(nx, ny, nz) || 1;
      return [nx / len, ny / len, nz / len];
    };

    for (let t = 0; t < triCount; t++) {
      const i0 = t * 3;
      const i1 = t * 3 + 1;
      const i2 = t * 3 + 2;

      const p0: [number, number, number] = [pos.getX(i0), pos.getY(i0), pos.getZ(i0)];
      const p1: [number, number, number] = [pos.getX(i1), pos.getY(i1), pos.getZ(i1)];
      const p2: [number, number, number] = [pos.getX(i2), pos.getY(i2), pos.getZ(i2)];

      const n0: [number, number, number] = [norm.getX(i0), norm.getY(i0), norm.getZ(i0)];
      const n1: [number, number, number] = [norm.getX(i1), norm.getY(i1), norm.getZ(i1)];
      const n2: [number, number, number] = [norm.getX(i2), norm.getY(i2), norm.getZ(i2)];

      const uv0: [number, number] = [uv.getX(i0), uv.getY(i0)];
      const uv1: [number, number] = [uv.getX(i1), uv.getY(i1)];
      const uv2: [number, number] = [uv.getX(i2), uv.getY(i2)];

      const c0: [number, number, number] = [col.getX(i0), col.getY(i0), col.getZ(i0)];
      const c1: [number, number, number] = [col.getX(i1), col.getY(i1), col.getZ(i1)];
      const c2: [number, number, number] = [col.getX(i2), col.getY(i2), col.getZ(i2)];

      const p01 = phongMidpoint(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], n0[0], n0[1], n0[2], n1[0], n1[1], n1[2], alpha);
      const p12 = phongMidpoint(p1[0], p1[1], p1[2], p2[0], p2[1], p2[2], n1[0], n1[1], n1[2], n2[0], n2[1], n2[2], alpha);
      const p20 = phongMidpoint(p2[0], p2[1], p2[2], p0[0], p0[1], p0[2], n2[0], n2[1], n2[2], n0[0], n0[1], n0[2], alpha);

      const n01 = avgNorm(n0, n1);
      const n12 = avgNorm(n1, n2);
      const n20 = avgNorm(n2, n0);

      const uv01: [number, number] = [0.5 * (uv0[0] + uv1[0]), 0.5 * (uv0[1] + uv1[1])];
      const uv12: [number, number] = [0.5 * (uv1[0] + uv2[0]), 0.5 * (uv1[1] + uv2[1])];
      const uv20: [number, number] = [0.5 * (uv2[0] + uv0[0]), 0.5 * (uv2[1] + uv0[1])];

      const c01: [number, number, number] = [0.5 * (c0[0] + c1[0]), 0.5 * (c0[1] + c1[1]), 0.5 * (c0[2] + c1[2])];
      const c12: [number, number, number] = [0.5 * (c1[0] + c2[0]), 0.5 * (c1[1] + c2[1]), 0.5 * (c1[2] + c2[2])];
      const c20: [number, number, number] = [0.5 * (c2[0] + c0[0]), 0.5 * (c2[1] + c0[1]), 0.5 * (c2[2] + c0[2])];

      writeTri(p0, n0, uv0, c0, p01, n01, uv01, c01, p20, n20, uv20, c20);
      writeTri(p01, n01, uv01, c01, p1, n1, uv1, c1, p12, n12, uv12, c12);
      writeTri(p20, n20, uv20, c20, p12, n12, uv12, c12, p2, n2, uv2, c2);
      writeTri(p01, n01, uv01, c01, p12, n12, uv12, c12, p20, n20, uv20, c20);
    }

    const next = new THREE.BufferGeometry();
    next.setAttribute('position', new THREE.BufferAttribute(outPos, 3));
    next.setAttribute('normal', new THREE.BufferAttribute(outNorm, 3));
    next.setAttribute('uv', new THREE.BufferAttribute(outUv, 2));
    next.setAttribute('color', new THREE.BufferAttribute(outCol, 3));
    recomputeWeldedSmoothNormals(next);
    current.dispose();
    current = next;
  }

  return current;
}
