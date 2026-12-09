/**
 * LOD multipliers, tonal mode indices, and utility constants for tree generation.
 * 
 * Extracted from treeGenerator.ts to enable selective imports and
 * reduce bundle size when only constant definitions are needed.
 */

import * as THREE from 'three';

/** LOKI Multiplier lookup by polygon level */
export const LOD_MULTIPLIER: Record<THREE.PolygonLOD, number> = {
  low: 0.55,
  medium: 0.85,
  high: 1.0,
  ultra: 1.35,
};

/** Tonal shader mode index lookup - maps TonalShaderMode to integer index */
export const TONAL_MODE_INDEX: Record<TonalShaderMode, number> = {
  natural_botanical: 0,
  bioluminescent_abyss: 1,
  voronoi_cracked: 2,
  iridescent_chitin: 3,
  translucent_jelly: 4,
  tri_tone_xenogradient: 5,
  striated_banded: 6,
  cel_concept_art: 7,
  spectral_thermal: 8,
  spotted_orchid_mottled: 9,
  velvet_spore_dust: 10,
  veined_vascular_rib: 11,
  phosphor_mycelial_rim: 12,
  freckled_polka_spots: 13,
  jaguar_rosette_mottled: 14,
  zebra_tiger_stripes: 15,
  stained_glass_venation: 16,
  marbled_polychrome_swirl: 17,
  picotee_rimmed_petal: 18,
  cosmic_speckled_dust: 19,
  iridescent_dragon_scales: 20,
  chlorophyll_variegated: 21,
  caladium_neon_vein: 22,
  dalmatian_ink_splatter: 23,
  rainbow_umbel_spectrum: 24,
  obsidian_gold_ember_rim: 25,
  nebula_biolum_crystal: 26,
  translucent_crystal_glass: 27,
  biolum_translucent_fungi: 28,
};

/**
 * Resolves effective translucency considering both explicit translucency
 * and mode-specific minimums.
 * 
 * @param p - Tree parameters containing tonalMode and translucency
 * @returns Clamped translucency value in range [0, 1]
 */
export function resolveEffectiveTranslucency(p: { tonalMode?: TonalShaderMode; translucency?: number }): number {
  const mode = p.tonalMode || 'natural_botanical';
  const modeMin =
    mode === 'translucent_crystal_glass'
      ? 0.80
      : mode === 'biolum_translucent_fungi'
      ? 0.68
      : mode === 'translucent_jelly'
      ? 0.52
      : 0;
  return THREE.MathUtils.clamp(Math.max(p.translucency ?? 0, modeMin), 0, 1);
}

/** Creates a PRNG from a seed value */
export function createPRNG(seed: number): () => number {
  let s = Math.abs(Math.floor(seed)) % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** Shifts the hue of a hex color by a given number of degrees */
export function shiftColorHue(hex: string, degShift = 0): string {
  if (!degShift || Math.abs(degShift) < 0.5) return hex;
  const c = new THREE.Color(hex);
  c.offsetHSL(degShift / 360, 0, 0);
  return '#' + c.getHexString();
}