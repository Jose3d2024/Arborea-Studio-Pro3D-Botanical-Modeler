/**
 * Botanical shader injection utilities for tree generation.
 * Handles GPU wind, tonal shader modes, bark displacement, foliage patterns,
 * and all material custom program cache keys.
 * 
 * Extracted from treeGenerator.ts to improve modularity and enable
 * selective loading of shader generation logic.
 * 
 * NOTE: GLSL code embedded in template literals may not be compatible
 * with Vite/rolldown JS transformer due to #ifdef/#if directives.
 * Consider using separate .glsl files or a Vite plugin for shader code.
 */

import * as THREE from 'three';
import { TreeParams, TonalShaderMode, BarkType } from '../types/botany';
import { ensureStandardAttributes, colorizeGeometryGradient } from './foliageGenerator';
import { 
  CanopyNode, 
  evaluateCrownEnvelopeRatio, 
  generateVolumetricStyleCanopy 
 } from './volumetricCanopy';

export function evaluateCrownEnvelopeRatio(shape: TonalShaderMode, t: number): number {
  const ct = THREE.MathUtils.clamp(t, 0, 1);
  return 1.0;
}

function createPRNG(seed: number): () => number {
  let s = Math.abs(Math.floor(seed)) % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}

function hash3(x: number, y: number, z: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

function noise3D(x: number, y: number, z: number): number {
  const ix = Math.floor(x); const iy = Math.floor(y); const iz = Math.floor(z);
  const fx = x - ix; const fy = y - iy; const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx); const uy = fy * fy * (3 - 2 * fy); const uz = fz * fz * (3 - 2 * fz);
  const n000 = hash3(ix, iy, iz); const n100 = hash3(ix + 1, iy, iz);
  const n010 = hash3(ix, iy + 1, iz); const n110 = hash3(ix + 1, iy + 1, iz);
  const n001 = hash3(ix, iy, iz + 1); const n101 = hash3(ix + 1, iy, iz + 1);
  const n011 = hash3(ix, iy + 1, iz + 1); const n111 = hash3(ix + 1, iy + 1, iz + 1);
  const nx00 = n000 + (n100 - n000) * ux; const nx10 = n010 + (n110 - n010) * ux;
  const nx01 = n001 + (n101 - n001) * ux; const nx11 = n011 + (n111 - n011) * ux;
  const nxy0 = nx00 + (nx10 - nx00) * uy; const nxy1 = nx01 + (nx11 - nx01) * uy;
  return nxy0 + (nxy1 - nxy0) * uz;
}