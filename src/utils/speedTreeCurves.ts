import * as THREE from 'three';
import {
  CurveControlPoint,
  OrganTopologyConfig,
  SpeedTreeCurvesConfig,
  SpatialForcesConfig,
} from '../types/botany';

/**
 * Evaluates a normalized 0..1 parametric curve using Fritsch-Carlson monotone
 * cubic Hermite interpolation (guarantees C1 smoothness with zero ringing/overshoot,
 * identical to SpeedTree's Profile & Parent Curve editors).
 */
export function evaluateParametricCurve(
  rawPoints: CurveControlPoint[] | undefined,
  tInput: number
): number {
  const t = THREE.MathUtils.clamp(tInput, 0, 1);
  if (!rawPoints || rawPoints.length === 0) return 0.5;
  if (rawPoints.length === 1) return THREE.MathUtils.clamp(rawPoints[0].y, 0, 1);

  const pts = [...rawPoints].sort((a, b) => a.x - b.x);
  const n = pts.length;

  if (t <= pts[0].x) return THREE.MathUtils.clamp(pts[0].y, 0, 1);
  if (t >= pts[n - 1].x) return THREE.MathUtils.clamp(pts[n - 1].y, 0, 1);

  // Find segment index i where pts[i].x <= t <= pts[i+1].x
  let seg = 0;
  for (let i = 0; i < n - 1; i++) {
    if (t >= pts[i].x && t <= pts[i + 1].x) {
      seg = i;
      break;
    }
  }

  const dx: number[] = new Array(n - 1);
  const slope: number[] = new Array(n - 1);
  for (let i = 0; i < n - 1; i++) {
    dx[i] = Math.max(1e-5, pts[i + 1].x - pts[i].x);
    slope[i] = (pts[i + 1].y - pts[i].y) / dx[i];
  }

  const tangents: number[] = new Array(n);
  tangents[0] = slope[0];
  tangents[n - 1] = slope[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (slope[i - 1] * slope[i] <= 0) {
      tangents[i] = 0;
    } else {
      const w1 = 2 * dx[i] + dx[i - 1];
      const w2 = dx[i] + 2 * dx[i - 1];
      tangents[i] = (w1 + w2) / (w1 / slope[i - 1] + w2 / slope[i]);
    }
  }

  // Fritsch-Carlson monotonicity clamping
  for (let i = 0; i < n - 1; i++) {
    if (Math.abs(slope[i]) < 1e-6) {
      tangents[i] = 0;
      tangents[i + 1] = 0;
    } else {
      const a = tangents[i] / slope[i];
      const b = tangents[i + 1] / slope[i];
      const sq = a * a + b * b;
      if (sq > 9) {
        const tau = 3 / Math.sqrt(sq);
        tangents[i] = tau * a * slope[i];
        tangents[i + 1] = tau * b * slope[i];
      }
    }
  }

  const h = dx[seg];
  const u = THREE.MathUtils.clamp((t - pts[seg].x) / h, 0, 1);
  const u2 = u * u;
  const u3 = u2 * u;

  const h00 = 2 * u3 - 3 * u2 + 1;
  const h10 = u3 - 2 * u2 + u;
  const h01 = -2 * u3 + 3 * u2;
  const h11 = u3 - u2;

  const val =
    h00 * pts[seg].y +
    h10 * h * tangents[seg] +
    h01 * pts[seg + 1].y +
    h11 * h * tangents[seg + 1];

  return THREE.MathUtils.clamp(val, 0, 1);
}

export const DEFAULT_SPEEDTREE_CURVES: SpeedTreeCurvesConfig = {
  enabled: false,
  trunkRadiusProfile: [
    { x: 0.0, y: 1.0 },
    { x: 0.18, y: 0.78 },
    { x: 0.55, y: 0.56 },
    { x: 1.0, y: 0.24 },
  ],
  branchGravityProfile: [
    { x: 0.0, y: 0.52 },
    { x: 0.45, y: 0.50 },
    { x: 1.0, y: 0.48 },
  ],
  parentLengthCurve: [
    { x: 0.0, y: 0.72 },
    { x: 0.4, y: 0.85 },
    { x: 0.8, y: 0.55 },
    { x: 1.0, y: 0.28 },
  ],
  parentAngleCurve: [
    { x: 0.0, y: 0.75 },
    { x: 0.5, y: 0.58 },
    { x: 1.0, y: 0.34 },
  ],
};

export interface SpeedTreeCurvePreset {
  id: string;
  label: string;
  description: string;
  curves: Omit<SpeedTreeCurvesConfig, 'enabled'>;
}

export const SPEEDTREE_CURVE_PRESETS: SpeedTreeCurvePreset[] = [
  {
    id: 'abeto_conico',
    label: 'Abeto Cónico',
    description: 'Ramas largas y abiertas abajo, cónicas y cortas en el ápice',
    curves: {
      trunkRadiusProfile: [
        { x: 0.0, y: 1.0 },
        { x: 0.22, y: 0.76 },
        { x: 0.65, y: 0.44 },
        { x: 1.0, y: 0.12 },
      ],
      branchGravityProfile: [
        { x: 0.0, y: 0.40 },
        { x: 0.55, y: 0.36 },
        { x: 1.0, y: 0.66 },
      ],
      parentLengthCurve: [
        { x: 0.0, y: 1.0 },
        { x: 0.35, y: 0.78 },
        { x: 0.75, y: 0.40 },
        { x: 1.0, y: 0.12 },
      ],
      parentAngleCurve: [
        { x: 0.0, y: 0.88 },
        { x: 0.5, y: 0.64 },
        { x: 1.0, y: 0.25 },
      ],
    },
  },
  {
    id: 'cedro_tabular',
    label: 'Cedro Tabular',
    description: 'Copa en sombrilla plana con ramas superiores largas y horizontales',
    curves: {
      trunkRadiusProfile: [
        { x: 0.0, y: 1.0 },
        { x: 0.2, y: 0.74 },
        { x: 0.7, y: 0.62 },
        { x: 1.0, y: 0.42 },
      ],
      branchGravityProfile: [
        { x: 0.0, y: 0.48 },
        { x: 0.5, y: 0.54 },
        { x: 1.0, y: 0.62 },
      ],
      parentLengthCurve: [
        { x: 0.0, y: 0.22 },
        { x: 0.45, y: 0.52 },
        { x: 0.82, y: 0.96 },
        { x: 1.0, y: 0.84 },
      ],
      parentAngleCurve: [
        { x: 0.0, y: 0.55 },
        { x: 0.65, y: 0.84 },
        { x: 1.0, y: 0.92 },
      ],
    },
  },
  {
    id: 'sauce_lloron',
    label: 'Sauce Llorón',
    description: 'Ramas ascendentes en base que caen en cascada hacia el suelo',
    curves: {
      trunkRadiusProfile: [
        { x: 0.0, y: 1.0 },
        { x: 0.25, y: 0.82 },
        { x: 0.65, y: 0.60 },
        { x: 1.0, y: 0.28 },
      ],
      branchGravityProfile: [
        { x: 0.0, y: 0.74 },
        { x: 0.35, y: 0.34 },
        { x: 0.75, y: 0.10 },
        { x: 1.0, y: 0.04 },
      ],
      parentLengthCurve: [
        { x: 0.0, y: 0.65 },
        { x: 0.5, y: 0.96 },
        { x: 1.0, y: 0.72 },
      ],
      parentAngleCurve: [
        { x: 0.0, y: 0.62 },
        { x: 0.5, y: 0.52 },
        { x: 1.0, y: 0.38 },
      ],
    },
  },
  {
    id: 'secuoya_contrafuerte',
    label: 'Secuoya Contrafuerte',
    description: 'Base acampanada muy ancha, fuste cilíndrico alto y copa compacta',
    curves: {
      trunkRadiusProfile: [
        { x: 0.0, y: 1.0 },
        { x: 0.14, y: 0.62 },
        { x: 0.65, y: 0.52 },
        { x: 1.0, y: 0.16 },
      ],
      branchGravityProfile: [
        { x: 0.0, y: 0.38 },
        { x: 0.5, y: 0.44 },
        { x: 1.0, y: 0.58 },
      ],
      parentLengthCurve: [
        { x: 0.0, y: 0.18 },
        { x: 0.55, y: 0.68 },
        { x: 0.82, y: 0.52 },
        { x: 1.0, y: 0.18 },
      ],
      parentAngleCurve: [
        { x: 0.0, y: 0.78 },
        { x: 0.6, y: 0.68 },
        { x: 1.0, y: 0.35 },
      ],
    },
  },
  {
    id: 'lineal',
    label: 'Lineal',
    description: 'Restablecer curvas neutras lineales',
    curves: {
      trunkRadiusProfile: [
        { x: 0.0, y: 1.0 },
        { x: 0.5, y: 0.6 },
        { x: 1.0, y: 0.25 },
      ],
      branchGravityProfile: [
        { x: 0.0, y: 0.5 },
        { x: 0.5, y: 0.5 },
        { x: 1.0, y: 0.5 },
      ],
      parentLengthCurve: [
        { x: 0.0, y: 0.7 },
        { x: 0.5, y: 0.7 },
        { x: 1.0, y: 0.45 },
      ],
      parentAngleCurve: [
        { x: 0.0, y: 0.6 },
        { x: 0.5, y: 0.6 },
        { x: 1.0, y: 0.5 },
      ],
    },
  },
];

export const DEFAULT_SPATIAL_FORCES: SpatialForcesConfig = {
  enabled: false,
  directionalWindStrength: 0.0,
  directionalWindAzimuthDeg: 35,
  curlStrength: 0.0,
  twistStrength: 0.0,
  phototropism: 0.0,
  meshForceEnabled: false,
  meshForceShape: 'dome',
  meshForceMode: 'attract',
  meshForceStrength: 0.65,
  meshForcePosX: 0.0,
  meshForcePosY: 3.2,
  meshForcePosZ: 0.0,
  meshForceRadius: 2.6,
  meshForceShowGizmo: true,
};

export interface MeshForceSample {
  /** Signed distance (< 0 means inside volume, > 0 means outside volume) */
  signedDist: number;
  /** Outward surface normal from the volume */
  outwardNormal: THREE.Vector3;
  /** True when the growth tip should be pruned/terminated */
  shouldPrune: boolean;
  /** Steering world-space vector to apply to the growth direction */
  steerVec: THREE.Vector3;
}

/**
 * Evaluates a SpeedTree-style Spatial Mesh Force (Sphere, Dome, Box, or Wall)
 * at a given world position during procedural branch growth.
 */
export function evaluateMeshForceAtPoint(
  pos: THREE.Vector3,
  forces: SpatialForcesConfig
): MeshForceSample {
  const center = new THREE.Vector3(
    forces.meshForcePosX,
    forces.meshForcePosY,
    forces.meshForcePosZ
  );
  const R = Math.max(0.4, forces.meshForceRadius);
  const rel = pos.clone().sub(center);

  let signedDist = 0;
  const outwardNormal = new THREE.Vector3(0, 1, 0);

  if (forces.meshForceShape === 'sphere') {
    const d = rel.length();
    signedDist = d - R;
    if (d > 1e-4) outwardNormal.copy(rel).divideScalar(d);
  } else if (forces.meshForceShape === 'dome') {
    // Upper hemisphere dome sitting at y = center.y (topiary umbrella / canopy dome)
    const d = rel.length();
    if (rel.y >= 0) {
      signedDist = d - R;
      if (d > 1e-4) outwardNormal.copy(rel).divideScalar(d);
    } else {
      // Below the flat base plane of the dome
      const horiz = Math.hypot(rel.x, rel.z);
      if (horiz <= R) {
        signedDist = -rel.y;
        outwardNormal.set(0, -1, 0);
      } else {
        const edgeDist = Math.hypot(horiz - R, rel.y);
        signedDist = edgeDist;
        outwardNormal.set(rel.x / horiz, rel.y / Math.max(1e-4, edgeDist), rel.z / horiz).normalize();
      }
    }
  } else if (forces.meshForceShape === 'box') {
    const half = R * 0.85;
    const dx = Math.abs(rel.x) - half;
    const dy = Math.abs(rel.y) - half;
    const dz = Math.abs(rel.z) - half;
    const maxAxis = Math.max(dx, dy, dz);
    if (maxAxis < 0) {
      signedDist = maxAxis;
      if (dx >= dy && dx >= dz) outwardNormal.set(Math.sign(rel.x) || 1, 0, 0);
      else if (dy >= dx && dy >= dz) outwardNormal.set(0, Math.sign(rel.y) || 1, 0);
      else outwardNormal.set(0, 0, Math.sign(rel.z) || 1);
    } else {
      const ox = Math.max(0, dx);
      const oy = Math.max(0, dy);
      const oz = Math.max(0, dz);
      signedDist = Math.hypot(ox, oy, oz);
      outwardNormal
        .set(
          ox * (Math.sign(rel.x) || 1),
          oy * (Math.sign(rel.y) || 1),
          oz * (Math.sign(rel.z) || 1)
        )
        .normalize();
    }
  } else {
    // 'wall': vertical pruning/repel plane at x = center.x (for trees growing against a wall)
    // Branches approaching x >= center.x hit the wall; outwardNormal points toward -X (away from wall)
    signedDist = center.x - pos.x;
    outwardNormal.set(-1, 0, 0);
  }

  const strength = THREE.MathUtils.clamp(forces.meshForceStrength, 0, 1);
  const steerVec = new THREE.Vector3();
  let shouldPrune = false;

  if (forces.meshForceMode === 'prune') {
    if (forces.meshForceShape === 'wall') {
      shouldPrune = pos.x > center.x;
    } else {
      // Prune branches that exit the topiary envelope OR enter an obstacle?
      // For sphere/dome/box in 'prune' mode: prune branches that try to pierce the volume (obstacle pruning)
      shouldPrune = signedDist < 0;
    }
  } else if (forces.meshForceMode === 'attract') {
    // Magnet / Topiary attraction: gently pull outer branches inward toward the volume center
    const pullRadius = R * 2.2;
    if (signedDist > -R * 0.25 && signedDist < pullRadius) {
      const influence = Math.min(1, Math.max(0.15, (signedDist + R * 0.25) / pullRadius));
      steerVec.copy(outwardNormal).multiplyScalar(-strength * influence * 0.85);
    }
  } else if (forces.meshForceMode === 'repel') {
    // Repel obstacle: deflect branches smoothly away as they approach the surface
    const repelMargin = Math.max(0.45, R * 0.38);
    if (signedDist < repelMargin) {
      const urgency = THREE.MathUtils.clamp(1 - signedDist / repelMargin, 0.15, 1.4);
      steerVec.copy(outwardNormal).multiplyScalar(strength * urgency * 1.15);
    }
  }

  return { signedDist, outwardNormal, shouldPrune, steerVec };
}

export const DEFAULT_ORGAN_TOPOLOGY: OrganTopologyConfig = {
  enabled: false,
  curvatureOptimization: 0.35,
  trunkLengthMult: 1.0,
  trunkRadialMult: 1.0,
  branchLengthMult: 1.0,
  branchRadialMult: 1.0,
  twigLengthMult: 1.0,
  twigRadialMult: 1.0,
  foliageDetailMult: 1.0,
};

export interface OrganTopologyPreset {
  id: string;
  label: string;
  description: string;
  config: Omit<OrganTopologyConfig, 'enabled'>;
}

export const ORGAN_TOPOLOGY_PRESETS: OrganTopologyPreset[] = [
  {
    id: 'game_lowpoly',
    label: 'Juego (Opt 85%)',
    description: 'Elimina anillos en tramos rectos y optimiza ramillas para motores en tiempo real',
    config: {
      curvatureOptimization: 0.85,
      trunkLengthMult: 0.85,
      trunkRadialMult: 0.8,
      branchLengthMult: 0.75,
      branchRadialMult: 0.7,
      twigLengthMult: 0.55,
      twigRadialMult: 0.6,
      foliageDetailMult: 0.65,
    },
  },
  {
    id: 'balanced',
    label: 'Equilibrado (45%)',
    description: 'Ahorro adaptativo sin pérdida de silueta',
    config: {
      curvatureOptimization: 0.45,
      trunkLengthMult: 1.0,
      trunkRadialMult: 1.0,
      branchLengthMult: 1.0,
      branchRadialMult: 1.0,
      twigLengthMult: 0.85,
      twigRadialMult: 0.85,
      foliageDetailMult: 1.0,
    },
  },
  {
    id: 'cinema_closeup',
    label: 'Cine / Close-Up',
    description: 'Alta densidad longitudinal y radial en tronco y ramas principales',
    config: {
      curvatureOptimization: 0.15,
      trunkLengthMult: 1.65,
      trunkRadialMult: 1.75,
      branchLengthMult: 1.4,
      branchRadialMult: 1.35,
      twigLengthMult: 1.15,
      twigRadialMult: 1.1,
      foliageDetailMult: 1.25,
    },
  },
];
