import * as THREE from 'three';
import { applySpeedTreeWeldNormalBlend, RealisticWoodLimbOptions } from '../sculptTreeBuilder';
import { BarkType } from '../../types/botany';

export interface RootButtressSpec {
  angleRad: number;
  strength: number;
  startHeight: number;
  reachRadius: number;
  spreadAngle: number;
}

export interface WeldedRootTubeStyle {
  colBaseHex: string;
  colSecondaryHex: string;
  roughnessAmt: number;
  barkType?: BarkType;
}

/**
 * 1. Calculates synchronized basal buttress angles, heights & reach so the trunk mesh
 * and its welded roots share the exact same fluted crests.
 */
export function createSynchronizedRootSpecs(
  rootCount: number,
  baseRadius: number,
  rootSpread: number,
  rand: () => number
): RootButtressSpec[] {
  const specs: RootButtressSpec[] = [];
  const count = Math.max(1, Math.min(12, Math.round(rootCount)));
  const baseSpin = rand() * Math.PI * 2;

  for (let i = 0; i < count; i++) {
    const angleRad = baseSpin + (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.52;
    // startHeight reparte los orígenes de raíz verticalmente cerca de la base del tronco,
    // igual que las ramas reparten sus orígenes en la copa pero concentrado en la zona basal.
    // Un poco más alto que el suelo para que se vea el cuello/collar de inserción.
    const startHeight = baseRadius * (0.25 + rand() * 0.85);
    // Las raíces son más cortas que las ramas, pero lo suficientemente largas para leerse como ramas.
    const reachRadius = Math.max(
      0.65,
      baseRadius * (1.65 + rootSpread * 1.85) * (0.90 + rand() * 0.32)
    );
    specs.push({
      angleRad,
      strength: 0.85 + rand() * 0.50,
      startHeight,
      reachRadius,
      spreadAngle: (rand() - 0.5) * 0.50,
    });
  }
  return specs;
}

/**
 * 2. Radial modifier applied inside the trunk vertex loop (t < 0.26):
 * Creates narrow, crisp buttress ribs aligned 1:1 with each root angle while pinching
 * the valleys BETWEEN roots inward (-0.28) so open green grass pockets remain clearly visible
 * between every pair of roots (no wide pancake/tent skirt!).
 */
export function evaluateTrunkButtressDeformation(
  t: number,
  worldAngleRad: number,
  baseRadius: number,
  specs: RootButtressSpec[]
): number {
  const maxT = 0.42; // Transición larga y gradual hacia arriba (elimina el escalón horizontal)
  if (t >= maxT || specs.length === 0) return 0;

  // Curva quintic smoothstep (derivada 0 tanto en t=0 como en t=maxT -> cero escalones)
  const u = 1.0 - THREE.MathUtils.clamp(t / maxT, 0, 1);
  const verticalFalloff = u * u * u * (u * (u * 6.0 - 15.0) + 10.0);

  let totalFlute = 0;
  for (const s of specs) {
    const dTheta = Math.atan2(
      Math.sin(worldAngleRad - s.angleRad),
      Math.cos(worldAngleRad - s.angleRad)
    );
    // Lóbulo ancho y redondeado (evita crestas picudas en dientes de sierra)
    const lobeWidth = 0.56 + verticalFalloff * 0.28;
    const lobe = Math.exp(-(dTheta * dTheta) / (2 * lobeWidth * lobeWidth));
    totalFlute += lobe * s.strength;
  }

  // Tope máximo suave para evitar pliegues extremos en troncos colosales (como el Ahuehuete/Tule).
  // El término negativo pinza los valles entre contrafuertes: el fuste se abre en crestas
  // musculares y se hunde entre ellas, como en la base de un árbol viejo.
  const cappedFlute = Math.min(1.65, totalFlute);
  const shapedFlute = cappedFlute * 0.65 - 0.10;
  return baseRadius * shapedFlute * verticalFalloff;
}

/**
 * Perfil radial de una raíz leñosa: conserva el grosor durante la primera mitad
 * (cordón carnoso) y se afina suavemente hacia una punta enterrada.
 */
function buildRootRadiusProfile(rStart: number, rEnd: number, count: number): number[] {
  const radii: number[] = [];
  for (let i = 0; i < count; i++) {
    const t = count <= 1 ? 1 : i / (count - 1);
    const taper = THREE.MathUtils.smoothstep(t, 0.35, 1.0);
    const r = THREE.MathUtils.lerp(rStart, rEnd, Math.pow(taper, 1.40));
    const basalSwell =
      1.0 + 0.08 * Math.sin(Math.PI * THREE.MathUtils.clamp((t - 0.05) / 0.50, 0, 1));
    radii.push(Math.max(0.004, r * basalSwell));
  }
  return radii;
}

function sampleRootRadiusProfile(radii: number[], t: number): number {
  if (radii.length === 0) return 0;
  const idxF = THREE.MathUtils.clamp(t, 0, 1) * (radii.length - 1);
  const i0 = Math.floor(idxF);
  const i1 = Math.min(radii.length - 1, i0 + 1);
  return THREE.MathUtils.lerp(radii[i0], radii[i1], idxF - i0);
}

/**
 * 3. Builds primary welded roots + underground secondary bifurcations emerging cleanly
 * from each individual buttress rib, leaving open ground valleys between roots.
 */
export function buildWeldedRootExtensions(
  baseOrigin: THREE.Vector3,
  baseRadius: number,
  specs: RootButtressSpec[],
  buildTubeFn: (pts: THREE.Vector3[], opts: RealisticWoodLimbOptions) => THREE.BufferGeometry,
  rand: () => number,
  thicknessMult = 1.0,
  agingLevel = 0,
  tubularSegs = 14,
  radialSegs = 8,
  tubeStyle: WeldedRootTubeStyle = {
    colBaseHex: '#4f3524',
    colSecondaryHex: '#75573e',
    roughnessAmt: 0.85,
    barkType: 'fissured',
  },
  applySpeedTreeWeldNormalBlendFn: (geo: THREE.BufferGeometry, center: THREE.Vector3, radius: number, axis: THREE.Vector3) => void
): THREE.BufferGeometry[] {
  const rootGeos: THREE.BufferGeometry[] = [];
  const effThick = THREE.MathUtils.clamp(thicknessMult, 0.3, 2.5);
  const { colBaseHex, colSecondaryHex, roughnessAmt, barkType } = tubeStyle;

  for (const s of specs) {
    const dirX = Math.cos(s.angleRad);
    const dirZ = Math.sin(s.angleRad);
    const perpX = -dirZ;
    const perpZ = dirX;

    // 1. La base se abre como la corona: cada raíz nace desde la SUPERFICIE del tronco
    // a su propia altura (como las ramas en la copa: unas más arriba, otras más abajo),
    // sale con collar de rama visible, cae en una rodilla y serpentea semienterrada.
    // startHeight reparte los orígenes verticalmente.
    const attachY = Math.max(0.08, s.startHeight * (0.75 + s.strength * 0.25));
    const swaySign = rand() > 0.5 ? 1 : -1;
    const waveAmp = baseRadius * (0.55 + agingLevel * 0.35) * swaySign;

    // Radio real de la corteza del tronco en el ángulo de salida (incluye contrafuerte).
    const buttressAtBase = evaluateTrunkButtressDeformation(0.02, s.angleRad, baseRadius, specs);
    const emergeR = baseRadius * 0.92 + buttressAtBase * 0.95;
    const gnarlWave = waveAmp * 1.20;

    // P0: sobre la SUPERFICIE del tronco en el punto de inserción (como el arranque de una rama)
    const p0 = new THREE.Vector3(
      baseOrigin.x + dirX * emergeR,
      baseOrigin.y + attachY,
      baseOrigin.z + dirZ * emergeR
    );

    // P1: justo fuera de la corteza, empezando a separarse del tronco (cuello visible)
    const p1 = new THREE.Vector3(
      baseOrigin.x + dirX * (emergeR * 1.18),
      baseOrigin.y + attachY * 0.88,
      baseOrigin.z + dirZ * (emergeR * 1.18)
    );

    // P2: rodilla exterior que cae al suelo (el "hombro" de la raíz, como el codo de una rama)
    const d2 = emergeR + baseRadius * 0.75;
    const p2 = new THREE.Vector3(
      baseOrigin.x + dirX * d2 + perpX * (gnarlWave * 0.35),
      baseOrigin.y + Math.max(0.08, attachY * 0.45),
      baseOrigin.z + dirZ * d2 + perpZ * (gnarlWave * 0.35)
    );

    // P3: primer serpenteo lateral a ras de suelo
    const d3 = emergeR + s.reachRadius * 0.45;
    const p3 = new THREE.Vector3(
      baseOrigin.x + dirX * d3 - perpX * (gnarlWave * 0.85),
      baseOrigin.y + 0.018 + Math.abs(Math.sin(s.angleRad * 2.5)) * 0.012,
      baseOrigin.z + dirZ * d3 - perpZ * (gnarlWave * 0.85)
    );

    // P4: segundo giro; el lomo asoma sobre la hierba
    const d4 = emergeR + s.reachRadius * 0.78;
    const p4 = new THREE.Vector3(
      baseOrigin.x + dirX * d4 + perpX * (gnarlWave * 1.10 + s.spreadAngle * d4 * 0.20),
      baseOrigin.y - 0.010 + Math.cos(s.angleRad * 3.1) * 0.008,
      baseOrigin.z + dirZ * d4 + perpZ * (gnarlWave * 1.10 + s.spreadAngle * d4 * 0.20)
    );

    // P5: se sumerge gradualmente en la tierra
    const d5 = emergeR + s.reachRadius * 0.95;
    const p5 = new THREE.Vector3(
      baseOrigin.x + dirX * d5 + perpX * (gnarlWave * 0.35 + s.spreadAngle * d5 * 0.30),
      baseOrigin.y - 0.050,
      baseOrigin.z + dirZ * d5 + perpZ * (gnarlWave * 0.35 + s.spreadAngle * d5 * 0.30)
    );

    // P6: punta ahusada enterrada 9 cm bajo el plano del suelo
    const d6 = emergeR + s.reachRadius * 1.15;
    const p6 = new THREE.Vector3(
      baseOrigin.x + dirX * d6 + perpX * (s.spreadAngle * d6 * 0.36),
      baseOrigin.y - 0.090,
      baseOrigin.z + dirZ * d6 + perpZ * (s.spreadAngle * d6 * 0.36)
    );

    const rootPts = [p0, p1, p2, p3, p4, p5, p6];
    const rootCurve = new THREE.CatmullRomCurve3(rootPts, false, 'centripetal', 0.5);

    // Radio ~40% del fuste, con perfil que conserva el grosor durante la primera mitad
    // (cordón carnoso) y se afina suavemente hacia la punta enterrada.
    const rOuter = Math.max(
      0.030,
      Math.min(baseRadius * 0.34, emergeR * 0.34) * s.strength * effThick
    );
    const rEnd = Math.max(0.005, rOuter * 0.08);
    const rootRadii = buildRootRadiusProfile(rOuter, rEnd, 12);

    const rootGeo = buildTubeFn(rootPts, {
      rStart: rOuter,
      rEnd,
      customRadii: rootRadii,
      tubularSegs: Math.max(14, Math.min(22, Math.round(tubularSegs * 0.9))),
      radialSegs: Math.max(10, Math.min(14, radialSegs)),
      roughnessAmt: roughnessAmt * 1.20,
      colBaseHex,
      colSecondaryHex,
      isTrunk: false,
      isRoot: true,
      // Misma membrana de unión que una rama: la raíz se abre desde la corteza con
      // un collar elíptico, no como un tubo enchufado.
      hasParentCollar: true,
      parentRadius: emergeR * 0.95,
      maxParentRadius: emergeR * 1.05,
      branchAngleRad: 1.15,
      parentWeld: {
        center: new THREE.Vector3(baseOrigin.x, baseOrigin.y + attachY, baseOrigin.z),
        radius: emergeR,
        axis: new THREE.Vector3(0, 1, 0),
      },
      rand,
      barkType,
    });

    applySpeedTreeWeldNormalBlendFn(
      rootGeo,
      new THREE.Vector3(baseOrigin.x, baseOrigin.y + attachY * 0.85, baseOrigin.z),
      emergeR * 1.55,
      new THREE.Vector3(0, 1, 0)
    );
    rootGeos.push(rootGeo);

    // 2. Dos bifurcaciones largas y curvas (no garras cortas): salen del costado del
    // cordón principal en puntos distintos y se entierran por separado.
    const addSubRoot = (
      forkT: number,
      side: number,
      lenFrac: number,
      radialSegsSub: number
    ) => {
      const forkPt = rootCurve.getPointAt(forkT);
      const forkTan = rootCurve.getTangentAt(forkT).normalize();
      const forkR = sampleRootRadiusProfile(rootRadii, forkT) * 0.92;
      const sideDir = new THREE.Vector3(perpX, 0, perpZ).multiplyScalar(side);
      const subDir = forkTan.clone().multiplyScalar(0.95).addScaledVector(sideDir, 0.45);
      subDir.y = 0;
      if (subDir.lengthSq() < 1e-5) subDir.copy(sideDir);
      subDir.normalize();
      const subPerp = new THREE.Vector3(-subDir.z, 0, subDir.x);
      const subLen = Math.max(baseRadius * 0.55, s.reachRadius * lenFrac);

      // Nace en el eje del cordón padre: el primer anillo queda oculto dentro de él.
      const sp0 = forkPt.clone();
      const sp1 = forkPt
        .clone()
        .addScaledVector(subDir, subLen * 0.26)
        .addScaledVector(sideDir, forkR * 0.25);
      sp1.y = Math.max(0.025, forkPt.y - 0.01);
      const sp2 = forkPt
        .clone()
        .addScaledVector(subDir, subLen * 0.54)
        .addScaledVector(subPerp, side * subLen * 0.05);
      sp2.y = 0.010 + Math.sin(s.angleRad * 3.7 + side) * 0.010;
      const sp3 = forkPt
        .clone()
        .addScaledVector(subDir, subLen * 0.80)
        .addScaledVector(subPerp, side * subLen * 0.03);
      sp3.y = -0.020;
      const sp4 = forkPt.clone().addScaledVector(subDir, subLen);
      sp4.y = -0.06;

      const subRStart = Math.max(0.010, forkR * 0.48);
      const subRadii = buildRootRadiusProfile(subRStart, 0.003, 10);
      const subGeo = buildTubeFn([sp0, sp1, sp2, sp3, sp4], {
        rStart: subRStart,
        rEnd: 0.003,
        customRadii: subRadii,
        tubularSegs: Math.max(8, Math.min(12, Math.round(tubularSegs * 0.55))),
        radialSegs: radialSegsSub,
        roughnessAmt: roughnessAmt * 1.12,
        colBaseHex,
        colSecondaryHex,
        isTrunk: false,
        isRoot: true,
        // Horquilla de raíz: mismo collar que una rama secundaria, para que la
        // bifurcación se lea como el resto de la corona y no como un pincho.
        hasParentCollar: true,
        parentRadius: forkR * 0.95,
        maxParentRadius: forkR * 1.05,
        branchAngleRad: 0.48,
        parentWeld: {
          center: forkPt.clone(),
          radius: forkR,
          axis: forkTan.clone(),
        },
        rand,
        barkType,
      });
      applySpeedTreeWeldNormalBlendFn(subGeo, forkPt, forkR * 1.6, forkTan);
      rootGeos.push(subGeo);
    };

    if (s.strength > 0.60 && s.reachRadius > baseRadius * 1.0) {
      addSubRoot(0.44 + rand() * 0.10, rand() > 0.5 ? 1 : -1, 0.62 + rand() * 0.22, 10);
    }
    if (s.strength > 0.98 && s.reachRadius > baseRadius * 1.25) {
      addSubRoot(0.58 + rand() * 0.12, rand() > 0.5 ? 1 : -1, 0.40 + rand() * 0.16, 8);
    }
  }

  return rootGeos;
}
