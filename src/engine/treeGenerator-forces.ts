/**
 * Spatial force calculations for branch growth.
 * 
 * Implements SpeedTree-style spatial forces including:
 * - Directional Wind (permanent growth bend)
 * - Phototropism (light seeking)
 * - Spatial Mesh Force Volume (attract/repel/prune)
 * - Local Curl (tip curling)
 * - Helical Twist
 * 
 * Extracted from treeGenerator.ts for modularity.
 */

import * as THREE from 'three';
import { evaluateMeshForceAtPoint } from '../utils/speedTreeCurves';

/** 
 * Applies SpeedTree-style Spatial Forces to a growing branch frame.
 * 
 * Forces applied (in order):
 * 1. Directional Wind - permanent growth bend along azimuth
 * 2. Phototropism - upward/downward world-space light seeking
 * 3. Spatial Mesh Force - sphere/dome/box/wall forces (attract/repel/prune)
 * 4. Local Curl - tip curling per level
 * 5. Twist - helical twist along the branch
 * 
 * Returns { pruned: boolean } if the branch should be pruned.
 */
export function applySpatialForcesToMatrix(
  mat: THREE.Matrix4,
  level: number,
  stepFrac: number,
  forces: { enabled: boolean; directionalWindStrength?: number; directionalWindAzimuthDeg?: number; phototropism?: number; meshForceEnabled?: number; shouldPrune?: boolean; steerVec?: THREE.Vector3 } | undefined
): { pruned: boolean } {
  if (!forces || !forces.enabled) return { pruned: false };

  const pos = new THREE.Vector3().setFromMatrixPosition(mat);
  const dir = new THREE.Vector3(0, 1, 0).transformDirection(mat).normalize();
  const steer = new THREE.Vector3();

  // 1. Directional Wind (permanent growth bend along azimuth, e.g. coastal wind-swept trees)
  if (forces.directionalWindStrength > 0.005) {
    const az = THREE.MathUtils.degToRad(forces.directionalWindAzimuthDeg ?? 35);
    const windGain = level === 0 ? 0.14 : 0.28 + stepFrac * 0.34;
    steer.x += Math.cos(az) * forces.directionalWindStrength * windGain;
    steer.z += Math.sin(az) * forces.directionalWindStrength * windGain;
  }

  // 2. Phototropism (upward/downward world-space light seeking)
  if (Math.abs(forces.phototropism) > 0.005) {
    const photoGain = level === 0 ? 0.08 : 0.24 + stepFrac * 0.22;
    steer.y += forces.phototropism * photoGain;
  }

  // 3. Spatial Mesh Force Volume (Sphere / Dome / Box / Wall -> Attract / Repel / Prune)
  if (forces.meshForceEnabled) {
    const mf = evaluateMeshForceAtPoint(pos, forces);
    if (mf.shouldPrune && (level > 0 || pos.y > 0.6)) {
      return { pruned: true };
    }
    if (mf.steerVec && mf.steerVec.lengthSq() > 1e-6) {
      steer.addScaledVector(mf.steerVec, level === 0 ? 0.35 : 0.85);
    }
  }

  if (steer.lengthSq() > 1e-6) {
    const targetDir = dir.clone().add(steer).normalize();
    const rotQ = new THREE.Quaternion().setFromUnitVectors(dir, targetDir);
    const rotMat = new THREE.Matrix4().makeRotationFromQuaternion(rotQ);
    // Apply world-space steering rotation around the current branch pivot (preserving translation)
    const savedPos = pos.clone();
    mat.setPosition(0, 0, 0);
    mat.premultiply(rotMat);
    mat.setPosition(savedPos);
  }

  // 4. Local Curl (tip curling) & Helical Twist
  if (level > 0 && Math.abs(forces.curlStrength) > 0.005) {
    mat.multiply(
      new THREE.Matrix4().makeRotationX(
        -forces.curlStrength * (0.12 + stepFrac * 0.42)
      )
    );
  }
  if (forces.twistStrength > 0.005) {
    mat.multiply(new THREE.Matrix4().makeRotationY(forces.twistStrength * 0.38));
  }

  return { pruned: false };
}