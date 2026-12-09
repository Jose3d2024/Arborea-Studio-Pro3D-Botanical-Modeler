import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ensureStandardAttributes } from './foliageGenerator';
import { recomputeWeldedSmoothNormals } from './meshSmoother';

/**
 * Deforms a calcareous coral geometry (Acropora / Pocillopora / Gorgonia) adding
 * 3D cellular verrucae/corallites on the surface and painting base -> mid -> calcified tip gradient.
 * Welds smooth normals before and after vertex displacement so the mesh stays silky smooth (never faceted).
 */
export function applyCoralliteSurfaceRelief(
  geo: THREE.BufferGeometry,
  options: {
    verrucaAmplitude: number;
    verrucaFrequency: number;
    colorBase: string;
    colorMid: string;
    colorTip: string;
    preserveExistingUv?: boolean;
  }
): THREE.BufferGeometry {
  const std = ensureStandardAttributes(geo);
  // Ensure vertices sharing a 3D position share the exact same smooth normal before displacing
  recomputeWeldedSmoothNormals(std);
  const pos = std.attributes.position;
  const norm = std.attributes.normal;
  if (!pos || !norm) return std;

  std.computeBoundingBox();
  const minY = std.boundingBox?.min.y ?? 0;
  const maxY = Math.max(minY + 0.05, std.boundingBox?.max.y ?? 1);
  const spanY = maxY - minY;

  const cBase = new THREE.Color(options.colorBase);
  const cMid = new THREE.Color(options.colorMid);
  const cTip = new THREE.Color(options.colorTip);
  const tmpCol = new THREE.Color();
  const colors = new Float32Array(pos.count * 3);
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  const freq = options.verrucaFrequency;

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    n.fromBufferAttribute(norm, i).normalize();

    const hNorm = THREE.MathUtils.clamp((v.y - minY) / spanY, 0, 1);
    const cell1 = Math.sin(v.x * freq) * Math.cos(v.y * freq * 1.15) * Math.sin(v.z * freq);
    const cell2 = Math.cos((v.x + v.z) * freq * 1.7 + v.y * freq * 0.9);
    const coralliteBump = Math.max(0, cell1 * 0.65 + cell2 * 0.35);

    if (options.verrucaAmplitude > 0 && hNorm > 0.08) {
      const disp = Math.pow(coralliteBump, 1.6) * options.verrucaAmplitude;
      v.addScaledVector(n, disp);
      pos.setXYZ(i, v.x, v.y, v.z);
    }

    if (hNorm < 0.65) {
      tmpCol.copy(cBase).lerp(cMid, hNorm / 0.65);
    } else {
      tmpCol.copy(cMid).lerp(cTip, (hNorm - 0.65) / 0.35);
    }
    tmpCol.offsetHSL(0, 0, (coralliteBump - 0.3) * 0.14);

    colors[i * 3] = tmpCol.r;
    colors[i * 3 + 1] = tmpCol.g;
    colors[i * 3 + 2] = tmpCol.b;
  }

  pos.needsUpdate = true;
  std.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return recomputeWeldedSmoothNormals(std);
}

/**
 * Builds a porous calcareous reef rock base with smooth welded organic relief, craters,
 * and coralline algae patches (all vertices stay uv.y = -1.0 so rasterization never
 * interpolates through coral tip gradient range).
 */
export function buildReefRockBaseMesh(
  radius: number,
  _spongeColorHex = '#ea580c',
  markCoralShaderUv = true
): THREE.BufferGeometry {
  const raw = new THREE.IcosahedronGeometry(radius, 4);
  raw.deleteAttribute('normal');
  const rock = mergeVertices(raw, 1e-4);
  raw.dispose();
  rock.scale(1.36, 0.42, 1.26);
  const std = ensureStandardAttributes(rock);
  const pos = std.attributes.position;
  const uv = std.attributes.uv;
  const v = new THREE.Vector3();
  const colors = new Float32Array(pos.count * 3);

  const cRockDark = new THREE.Color('#3b3730');
  const cRockLight = new THREE.Color('#8c8270');
  const cAlgae = new THREE.Color('#4d5e36');
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n1 = Math.sin(v.x * 5.2 + v.z * 4.6) * Math.cos(v.y * 6.5);
    const craters = Math.pow(Math.abs(Math.sin(v.x * 10.5) * Math.cos(v.z * 10.5)), 1.5);
    const disp = 1 + n1 * 0.09 - craters * 0.06;
    v.multiplyScalar(disp);
    if (v.y < 0) v.y *= 0.25; // Flat bottom seated flush on seabed
    pos.setXYZ(i, v.x, v.y, v.z);

    tmp.copy(cRockDark).lerp(cRockLight, THREE.MathUtils.clamp(n1 * 0.5 + 0.5, 0, 1));
    if (v.y > radius * 0.14 && craters > 0.52) tmp.lerp(cAlgae, 0.42);
    if (markCoralShaderUv && uv) uv.setY(i, -1.0);

    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  pos.needsUpdate = true;
  if (uv) uv.needsUpdate = true;
  std.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return recomputeWeldedSmoothNormals(std);
}
