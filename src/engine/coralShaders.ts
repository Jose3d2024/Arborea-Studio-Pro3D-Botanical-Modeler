import * as THREE from 'three';
import { AquaticArchetype, TreeParams } from '../types/botany';

const CALCAREOUS_CORAL_ARCHETYPES = new Set<AquaticArchetype>([
  'staghorn_acropora',
  'gorgonian_sea_fan',
  'pectinia_lettuce_coral',
  'table_acropora_bush',
  'brain_coral_boulder',
  'plate_montipora_whorl',
  'pillar_organ_pipe_coral',
  'sun_coral_tubastraea',
  'star_favia_boulder',
]);

export function isCalcareousCoralParams(p: TreeParams): boolean {
  if (p.engine !== 'aquatic_coral_algae') return false;
  return CALCAREOUS_CORAL_ARCHETYPES.has(p.aquaticArchetype || 'staghorn_acropora');
}

/**
 * Attaches the specialized GPU Calcareous Reef Coral PBR shader:
 * - Procedural 3D tubular corallite cells (elevated calcareous rim + central polyp pore crater)
 * - Tri-tone apical calcification gradient driven by vCoralTipMask (uv.y: 0=base -> 1=growing tip)
 * - Automatic distinction of Reef Limestone Rock Base (uv.y < -0.25) & Basal Orange Sponge (uv.y > 1.5)
 * - Wet underwater glossiness + subtle subsurface scattering glow at growing calcified tips
 */
export function attachCalcareousCoralShader(
  material: THREE.Material,
  p: TreeParams,
  timeUniform: { value: number }
): void {
  if (
    !(
      material instanceof THREE.MeshStandardMaterial ||
      material instanceof THREE.MeshPhysicalMaterial
    )
  ) {
    return;
  }

  const arch: AquaticArchetype = p.aquaticArchetype || 'staghorn_acropora';
  const heightNorm = THREE.MathUtils.clamp(p.height || 1.6, 0.9, 4.5);
  const patScale = p.patternScale ?? 2.2;
  const baseCoraliteScale =
    arch === 'gorgonian_sea_fan'
      ? 68.0
      : arch === 'pectinia_lettuce_coral'
      ? 54.0
      : arch === 'table_acropora_bush'
      ? 58.0
      : 44.0;
  const effCoraliteScale = baseCoraliteScale * (1.85 / heightNorm) * (patScale / 2.2);

  const colBase = new THREE.Color(p.colorTrunk || '#0c3b78');
  const colMid = new THREE.Color(p.colorLeafMain || '#1d63b8');
  const colTip = new THREE.Color(p.colorLeafTip || '#e6d5b8');
  // Brain coral uses colorAccent for deep valleys, so keep basal reef sponge warm coral-orange
  const spongeHex = arch === 'brain_coral_boulder' ? '#ea580c' : (p.colorAccent || '#ea580c');
  const colSponge = new THREE.Color(spongeHex);
  const translucency = THREE.MathUtils.clamp(p.translucency ?? 0.38, 0.0, 1.0);
  const wetness = THREE.MathUtils.clamp(p.wetnessGloss ?? 0.74, 0.1, 1.0);
  const isGorgonian = arch === 'gorgonian_sea_fan' ? 1.0 : 0.0;
  const isLettuce = arch === 'pectinia_lettuce_coral' ? 1.0 : 0.0;
  const isBrainCoral = arch === 'brain_coral_boulder' ? 1.0 : 0.0;
  const coralRelief = THREE.MathUtils.clamp(
    ((p.barkNormalRelief ?? 1.0) + (p.foliageNormalRelief ?? 1.0)) * 0.5,
    0.0,
    3.5
  );

  material.customProgramCacheKey = () =>
    `coral_pbr_v3_${arch}_${heightNorm.toFixed(1)}_${(p.patternScale ?? 2).toFixed(1)}`;

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = timeUniform;
    shader.uniforms.uCoraliteScale = { value: effCoraliteScale };
    shader.uniforms.uColorBase = { value: colBase };
    shader.uniforms.uColorMid = { value: colMid };
    shader.uniforms.uColorTip = { value: colTip };
    shader.uniforms.uColorSponge = { value: colSponge };
    shader.uniforms.uCoralTranslucency = { value: translucency };
    shader.uniforms.uCoralWetness = { value: wetness };
    shader.uniforms.uIsGorgonian = { value: isGorgonian };
    shader.uniforms.uIsLettuce = { value: isLettuce };
    shader.uniforms.uIsBrainCoral = { value: isBrainCoral };
    shader.uniforms.uCoralRelief = { value: coralRelief };

    shader.vertexShader =
      `
      uniform float uTime;
      uniform float uIsGorgonian;
      varying vec3 vCoralWorldPos;
      varying vec3 vCoralObjNormal;
      varying float vCoralTipMask;
      ` + shader.vertexShader;

    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      vCoralObjNormal = normalize(objectNormal);
      vCoralTipMask = uv.y;
      if (uIsGorgonian > 0.5 && uv.y >= 0.0 && uv.y <= 1.2) {
        float surge = sin(uTime * 1.35 + position.y * 1.4 + position.x * 1.8) * 0.018 * clamp(uv.y, 0.0, 1.0);
        transformed.z += surge;
      }
      vCoralWorldPos = transformed;
      `
    );

    shader.fragmentShader =
      `
      uniform float uCoraliteScale;
      uniform vec3 uColorBase;
      uniform vec3 uColorMid;
      uniform vec3 uColorTip;
      uniform vec3 uColorSponge;
      uniform float uCoralTranslucency;
      uniform float uCoralWetness;
      uniform float uIsGorgonian;
      uniform float uIsLettuce;
      uniform float uIsBrainCoral;
      uniform float uCoralRelief;
      varying vec3 vCoralWorldPos;
      varying vec3 vCoralObjNormal;
      varying float vCoralTipMask;
      ` + shader.fragmentShader;

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <map_fragment>',
        `
        float coralBumpH = 0.0;
        if (vCoralTipMask < -0.25) {
          // Porous reef limestone rock base
          vec3 rp = vCoralWorldPos * (14.0);
          vec3 rCell = fract(rp) - 0.5;
          vec3 rId = floor(rp);
          vec3 rRnd = fract(sin(vec3(
            dot(rId, vec3(127.1, 311.7, 74.7)),
            dot(rId, vec3(269.5, 183.3, 246.1)),
            dot(rId, vec3(113.5, 271.9, 124.6))
          )) * 43758.5453) - 0.5;
          float rd = length(rCell - rRnd * 0.42);
          float pit = 1.0 - smoothstep(0.06, 0.24, rd);
          float macroRock = sin(vCoralWorldPos.x * 9.0 + cos(vCoralWorldPos.z * 8.5)) * cos(vCoralWorldPos.y * 11.0);
          vec3 rockCol = mix(vec3(0.24, 0.27, 0.30), vec3(0.42, 0.44, 0.46), macroRock * 0.35 + 0.5);
          rockCol *= (1.0 - pit * clamp(0.46 * max(0.35, uCoralRelief), 0.1, 0.72));
          coralBumpH = macroRock * 0.45 - pit * 1.15;
          diffuseColor.rgb = rockCol;
        } else if (vCoralTipMask > 1.5) {
          // Basal encrusting orange reef sponge with ostia pores
          vec3 sp = vCoralWorldPos * 32.0;
          vec3 sCell = fract(sp) - 0.5;
          vec3 sId = floor(sp);
          vec3 sRnd = fract(sin(vec3(
            dot(sId, vec3(127.1, 311.7, 74.7)),
            dot(sId, vec3(269.5, 183.3, 246.1)),
            dot(sId, vec3(113.5, 271.9, 124.6))
          )) * 43758.5453) - 0.5;
          float sd = length(sCell - sRnd * 0.38);
          float pore = 1.0 - smoothstep(0.05, 0.19, sd);
          float rim = smoothstep(0.32, 0.18, sd) * smoothstep(0.08, 0.16, sd);
          vec3 spCol = mix(uColorSponge * 0.72, uColorSponge * 1.18 + 0.05, rim * 0.65);
          spCol *= (1.0 - pore * 0.48);
          coralBumpH = rim * 0.85 - pore * 1.05;
          diffuseColor.rgb = spCol;
        } else {
          // Calcareous Coral Colony: 3D Tubular Corallites + Apical Calcification Tips
          vec3 cp = vCoralWorldPos * uCoraliteScale;
          vec3 cell = fract(cp) - 0.5;
          vec3 id = floor(cp);
          vec3 rnd = fract(sin(vec3(
            dot(id, vec3(127.1, 311.7, 74.7)),
            dot(id, vec3(269.5, 183.3, 246.1)),
            dot(id, vec3(113.5, 271.9, 124.6))
          )) * 43758.5453) - 0.5;
          float d = length(cell - rnd * 0.44);

          // Corallite crater rim at d=0.22 + dark central polyp pore d<0.10
          float rim = smoothstep(0.36, 0.20, d) * smoothstep(0.06, 0.16, d);
          float pore = 1.0 - smoothstep(0.04, 0.14, d);

          float tipT = clamp(vCoralTipMask, 0.0, 1.0);
          if (uIsBrainCoral > 0.5) {
            // Brain Coral (Diploria labyrinthiformis): crisp perpendicular septal ribs & deep dark sulcus valleys
            vec3 bp = vCoralWorldPos * (uCoraliteScale * 0.42);
            float septa = 0.5 + 0.5 * sin(bp.x * 2.6 + bp.y * 2.2 + sin(bp.z * 1.9) * 1.6) * cos(bp.z * 2.6 - bp.y * 1.8);
            float valleyAO = smoothstep(0.06, 0.42, tipT);
            vec3 wallCol = mix(uColorBase, uColorMid, smoothstep(0.18, 0.72, tipT));
            #ifdef USE_COLOR
              wallCol = mix(wallCol, vColor.rgb, 0.65);
            #endif
            vec3 crestCol = mix(wallCol, uColorTip, smoothstep(0.66, 0.96, tipT));
            crestCol *= (0.86 + septa * clamp(0.28 * max(0.3, uCoralRelief), 0.05, 0.55));
            crestCol *= (0.34 + 0.66 * valleyAO);
            coralBumpH = septa * 0.65 + tipT * 0.95;
            diffuseColor.rgb = crestCol;
          } else {
            float tipCalcification = smoothstep(0.68, 0.98, tipT);
            vec3 gradCol = mix(uColorBase, uColorMid, smoothstep(0.12, 0.72, tipT));
            #ifdef USE_COLOR
              gradCol = mix(gradCol, vColor.rgb, 0.32);
            #endif
            vec3 finalCoralCol = mix(gradCol, uColorTip, tipCalcification);

            if (uIsLettuce > 0.5) {
              // Finer foliar striation ridges on Pectinia folia
              float stria = 0.5 + 0.5 * sin((vCoralWorldPos.x + vCoralWorldPos.z) * 42.0 + vCoralWorldPos.y * 18.0);
              finalCoralCol = mix(finalCoralCol * 0.90, finalCoralCol * 1.16, stria * 0.45);
              coralBumpH = stria * 0.45 + rim * 0.55 - pore * 0.5;
            } else {
              coralBumpH = rim * 0.95 - pore * 1.15;
            }

            float verrucaeBoost = (uIsGorgonian > 0.5 ? 0.55 : 0.78) * clamp(max(0.25, uCoralRelief), 0.25, 1.8);
            finalCoralCol = mix(finalCoralCol, finalCoralCol * 1.28 + 0.06, rim * verrucaeBoost);
            finalCoralCol *= (1.0 - pore * clamp((uIsGorgonian > 0.5 ? 0.32 : 0.42) * max(0.3, uCoralRelief), 0.1, 0.72));

            diffuseColor.rgb = finalCoralCol;
          }
        }
        `
      )
      .replace(
        '#include <normal_fragment_maps>',
        `
        #include <normal_fragment_maps>
        if (uCoralRelief > 0.01) {
          vec3 cDPosX = dFdx(vViewPosition);
          vec3 cDPosY = dFdy(vViewPosition);
          vec3 cR1 = cross(cDPosY, normal);
          vec3 cR2 = cross(normal, cDPosX);
          float cDet = dot(cDPosX, cR1);
          float cDBx = dFdx(coralBumpH);
          float cDBy = dFdy(coralBumpH);
          vec3 cSurfGrad = sign(cDet) * (cDBx * cR1 + cDBy * cR2);
          normal = normalize(abs(cDet) * normal - (uCoralRelief * 0.032) * cSurfGrad);
        }
        `
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `
        float roughnessFactor = roughness;
        if (vCoralTipMask < -0.25) {
          roughnessFactor = 0.88;
        } else if (vCoralTipMask > 1.5) {
          roughnessFactor = 0.62;
        } else if (uIsBrainCoral > 0.5) {
          roughnessFactor = mix(0.76, 0.52, clamp(vCoralTipMask, 0.0, 1.0));
        } else {
          float tipCalcRough = smoothstep(0.68, 0.98, clamp(vCoralTipMask, 0.0, 1.0));
          roughnessFactor = mix(0.46, 0.24, tipCalcRough * clamp(uCoralWetness, 0.2, 1.0));
        }
        `
      )
      .replace(
        '#include <lights_fragment_end>',
        `
        #include <lights_fragment_end>
        if (vCoralTipMask >= -0.2 && vCoralTipMask <= 1.4 && uCoralTranslucency > 0.02) {
          float ndotvCoral = clamp(abs(dot(normalize(vNormal), normalize(vViewPosition))), 0.0, 1.0);
          float rimCoral = pow(1.0 - ndotvCoral, 1.75);
          float tipGlowMask = smoothstep(0.55, 1.0, clamp(vCoralTipMask, 0.0, 1.0));
          vec3 sssCol = mix(uColorMid, uColorTip, 0.55 + 0.45 * tipGlowMask);
          reflectedLight.indirectDiffuse += sssCol * uCoralTranslucency * (0.18 + 0.35 * rimCoral + 0.28 * tipGlowMask);
        }
        `
      );
  };
}
