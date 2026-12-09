# Arborea Studio Pro — Referencia Compacta para Gem (IA → 3D & Híbridos)

Este documento resume las definiciones exactas de [src/types/botany.ts](src/types/botany.ts), [src/data/speciesCatalog.ts](src/data/speciesCatalog.ts), [src/engine/vineBotanyPrimitives.ts](src/engine/vineBotanyPrimitives.ts), [src/engine/composedElementGenerator.ts](src/engine/composedElementGenerator.ts), [src/utils/aiPlantDesigner.ts](src/utils/aiPlantDesigner.ts) y [src/utils/hybridSpeciesSynthesizer.ts](src/utils/hybridSpeciesSynthesizer.ts) para evitar inventar identificadores y optimizar el mapeo IA → 3D sin necesidad de subir archivos de +400 KB al Gem.

---

## 1. Arquitectura IA → 3D ([src/utils/aiPlantDesigner.ts](src/utils/aiPlantDesigner.ts))

1. **Extracción visual (`extractVisionFeaturesFromCanvas` + `extractPhotoSculptBlueprint`)**:
   - Separa fondo (incluidos fondos oscuros con `isDarkEdgeBg` / `seedMaxRgb`) del sujeto y genera `PhotoSculptBlueprint` (`aspectRatio`, `stemTopFrac`, `isRadialLobes`, `edgeSpikiness`, `lobeCount`, `maxBranchColumns`, `hasMultiBranchGaps`, `slices[]`, `colorGridHex`).
2. **Clasificador Jerárquico (Paso 1)**: `detectBotanicalKingdomFromPhoto` devuelve `{ kingdom, subfamily, confidencePct, reason }`.
3. **Mapeo a Anatomía 3D (Paso 2)**: `switch (\`${kingdom}::${subfamily}\`)` asigna `CustomBotanicalElement` (`rawCustomEl`) + `aiParams` (`TreeParams`), incluyendo `barkType`, `tonalMode`, `foliageType` y colores (`colorTrunk`, `colorLeafMain`, `colorLeafTip`, `colorFlower`, `colorAccent`).
4. **Modo Híbrido IA + Foto**: proyecta la anatomía IA (`stemStructure` + `canopyElement`) dentro de la envolvente 3D (`photoSculptData`, controlada por `photoEnvelopeStrength`) y aplica el mapa cromático real de la foto al follaje.

---

## 2. Reinos y Subfamilias IA (`BOTANICAL_KINGDOM_CATALOG`)

| Reino (`kingdom`) | Subfamilias (`subfamily`) |
| :--- | :--- |
| `flower` | `solitary_corolla`, `orchid_zygomorphic`, `spherical_umbel`, `conical_spike`, `protea_crown`, `hanging_bell_raceme`, `heliconia_candelabra` |
| `succulent_cactus` | `caudex_rosette_tree`, `fleshy_rosette`, `horned_agave_aloe`, `columnar_cactus`, `globular_dragon_orb` |
| `tree_bonsai` | `cloud_bonsai`, `conifer_pine_bonsai`, `palmate_maple_tree`, `weeping_wisteria_tree`, `flowering_canopy_tree`, `weeping_willow_tree`, `baobab_drago_tree`, `prehistoric_lepidodendron`, `prehistoric_cycad_bennett` |
| `herb_fern_plant` | `caladium_heart_leaves`, `monstera_fenestrated`, `fern_palm_fronds`, `bamboo_segmented`, `moss_deadwood`, `prehistoric_calamites_equisetum`, `prehistoric_pioneer_monolith` |
| `fungus_mushroom` | `classic_gilled_cap`, `mycena_cluster_colony`, `lacy_veil_mushroom`, `tiered_pagoda_mushroom` |
| `coral_marine` | `branching_coral_fingers`, `tubular_siphon_coral`, `sea_anemone_tentacles` |
| `carnivorous_trap` | `venus_jaw_trap`, `nepenthes_pitchers`, `sundew_tentacles` |
| `alien_crystal_xeno` | `crystal_prism_geode`, `biolum_plasma_globes`, `voronoi_ova_pods` |

---

## 3. Motores de Crecimiento (`GrowthEngine`)
`sympodial`, `monopodial`, `palm`, `weeping`, `cactus`, `bamboo`, `rosette`, `shrub`, `alien_xenobotany`, `moss_fungi_rock`, `aquatic_coral_algae`, `composed_custom`, `custom_sculpt`.

---

## 4. Piezas Modulares de `CustomBotanicalElement` ([src/data/speciesCatalog.ts](src/data/speciesCatalog.ts))

### 4.1 `stemStructure: StemStructureType` (25)
- `herbaceous_curved_stalk`: Tallo herbáceo curvado + roseta basal (flor / umbela / allium)
- `multi_stalk_umbel_colony`: Colonia de tallos esbeltos & domos (hongos / umbelas)
- `sympodial_tree`: Tronco & ramas bifurcadas en Y (árbol simpodial)
- `gnarled_bonsai`: Tronco retorcido en S con pisos horizontales (bonsái)
- `weeping_willow`: Ramas arqueadas en cascada péndula (sauce llorón)
- `thorny_horn_crown`: Corona radial de astas / garras carnosas espinosas
- `spiral_volute_vine`: Liana / tronco en espiral con volutas rizadas
- `rosette_cluster`: Colonia / roseta basal multicaule
- `serpentine_mossy_deadwood`: Tronco leñoso serpenteante doble-S con muñones rotos
- `strangler_root_cage`: Enredadera de raíces estranguladoras / jaula banyan
- `baobab_pachycaul_bottle`: Tronco paquicaule abombado (baobab / caudex botella)
- `mangrove_stilt_arch`: Raíces zanco arqueadas / manglar aéreo
- `dichotomous_dragon_tree`: Ramificación dicotómica en paraguas (drago / candelabro)
- `braided_helix_trunks`: Doble / triple tronco trenzado en hélice ADN
- `segmented_bamboo_equisetum`: Tallo articulado con anillos y verticilos radiales
- `hollow_ancient_snag`: Tronco ancestral acanalado con contrafuertes
- `creeping_rhizome_runners`: Rizoma rastrero horizontal con brotes verticales
- `scifi_tendril_cradle`: Cuna xenobotánica de tentáculos y pedúnculos sci-fi
- `scaled_armored_caudex`: Estípite / caudex escamoso blindado
- `segmented_siphon_tubes`: Sifones / chimeneas tubulares anilladas
- `swollen_ovary_calyx_stem`: Tallo con bulbo ovárico panzudo & estambres laterales
- `ebony_fluted_bonsai_arch`: Arco bonsái acanalado de ébano (tronco en bucle)
- `caudex_rosette_branch_tree`: Árbol suculento caudex con brazos de rosetas
- `lepidodendron_scale_pillar`: Pilar escamoso dicotómico & rizomas *Stigmaria*
- `prehistoric_monolith_spire`: Monolito fúngico / ejes dicotómicos pioneros

### 4.2 `canopyElement: CanopyElementType` (43)
- `spherical_bubble_umbel`: Esfera / umbela radial de burbujas iridiscentes
- `custom_fungi_cap`: Domos / sombreros fúngicos con motas, láminas y filamentos
- `custom_flower_corolla`: Corolas / capullos florales 3D con pétalos y estambres
- `radiating_floret_head`: Cabezuela / estrella multi-pétalo (protea / girasol)
- `hanging_bell_cluster`: Racimo de campanas / farolillos acampanados colgantes
- `crystal_prism_crown`: Corona de prismas / cristales translúcidos
- `procedural_lathe_head`: Cáliz / odre / sombrero esculpido por revolución IA (`latheProfileRadii`)
- `custom_leaf_lamina`: Láminas foliares 3D esculpidas y nervadas a medida
- `cloud_bonsai_pads`: Nubes / almohadillas densas estratificadas (con `foliageType === 'blossom_clusters'`, combina hojas `jasmine_compound` + flores `jasmine_star_clusters` y `climbing_rose_rosette`)
- `thorn_spur_clusters`: Racimos de bulbos / esporas / flores entre espinas
- `stem_hugging_leaves`: Hojas adheridas a lo largo del tallo / espiral
- `moss_velvet_mantle`: Manto de musgo briófito y muñones leñosos (sin hojas)
- `scifi_biolum_plasma_globes`: Globos sci-fi de plasma bioluminiscente con anillos
- `scifi_voronoi_ova_balloons`: Globos / aerostatos celulares Voronoi flotantes
- `fenestrated_monstera_leaves`: Hojas fenestradas / perforadas tropicales (*Monstera*)
- `palmate_maple_star_leaves`: Hojas palmadas de 5–7 puntas nervadas (arce / ricino)
- `pinnate_fern_palm_fronds`: Frondas pinnadas arqueadas (helecho / palmera / cycas)
- `succulent_fleshy_rosettes`: Rosetas de pencas suculentas carnosas con espinas
- `conifer_needle_brushes`: Escobillas de acículas / agujas de pino y piñas leñosas
- `lotus_magnolia_corolla_crown`: Corona imperial de pétalos acopados y receptáculo de semillas
- `passionflower_filament_corona`: Corona radial de filamentos y pétalos (pasiflora / xeno)
- `heliconia_bract_candelabra`: Corona de brácteas escalonadas en quilla
- `dehiscent_seed_pods_coronas`: Cápsulas de semillas abiertas, piñas y vainas
- `carnivorous_nepenthes_pitchers`: Odres / trampas carnívoras con peristoma y opérculo
- `custom_spline_leaf_crown`: Hoja / pétalo esculpido por curva spline (`petalContourProfile`)
- `conical_floral_spike`: Espiga floral cónica densa de brácteas imbricadas
- `terraced_pagoda_caps`: Setas / domos escalonados en torre pagoda luminosa
- `curled_witchhat_mushroom_cap`: Seta campana con ápice en rizo espiral y verrugas 3D
- `spotted_orchid_labellum_corolla`: Corola orquídea moteada con labelo rizado y zarcillos
- `giant_arum_spathe_spadix`: Espata plisada gigante con espádice central (árum)
- `toothed_venus_jaw_trap`: Trampa / fauces dentadas con pestañas marginales
- `crater_tentacle_anemone`: Anémona / cráter cóncavo con corona de tentáculos
- `coral_clavaria_fingers`: Dedos carnosos coralinos ramificados
- `spiny_fenestrated_pods`: Vainas ovoides con ocelos y aguijones radiales
- `perforated_blossom_urn`: Urna / bulbo fenestrado con costillas y filamentos
- `caladium_heart_leaf_cluster`: Hojas corazón *Caladium* / *Alocasia* con espatas
- `king_protea_crown`: Corona *Protea* rey (brácteas esculpidas + domo)
- `curled_horn_rosette`: Roseta suculenta de cuernos espirales curvos
- `spiny_crater_dragon_orb`: Orbe dragón espinoso con cráter de estambres
- `lacy_veil_spiked_mushroom`: Seta espinosa con velo de encaje colgante
- `whorled_calamites_plumes`: Verticilos / penachos anillados (*Calamites* & equisetos)
- `prehistoric_strap_cycad_crown`: Corona prehistórica de cintas, cícadas & conos florales
- `photo_sculpted_reconstruction`: Reconstrucción 3D directa desde foto (silueta + color real)

### 4.3 `surfaceElement: SurfaceElementType` (12)
`braided_vines`, `curved_thorns_spines`, `moss_lichen_bark`, `smooth_striated`, `strangler_root_web`, `rose_hooked_prickles`, `cactus_areole_spine_bursts`, `armored_dragon_scales`, `shelf_fungi_conks`, `biolum_nodule_pustules`, `rhomboid_pinecone_scales`, `fleshy_tubercles_warts`.

### 4.4 `hangingElement: HangingElementType` (10)
`curling_tendrils`, `weeping_filaments`, `mycelial_fuzz`, `hanging_pods_berries`, `aerial_root_curtains`, `winged_samara_seeds`, `tethered_scifi_lantern_globes`, `spanish_moss_epiphyte_drapes`, `thorny_barbed_whips`, `none`.

### 4.5 Síntesis Generativa Extra (`synthesizedHeadTopology`, `synthesizedTipPrimitive`, `synthesizedBasalFoliage`)
- **`synthesizedHeadTopology`**: `none`, `spherical_umbel_rays`, `revolved_lathe_chalice`, `layered_petal_starburst`, `hanging_bell_raceme`, `crystal_spire_cluster`, `spline_petal_corona`.
- **`synthesizedTipPrimitive`**: `iridescent_bubble`, `dewy_droplet`, `micro_floret_star`, `cupped_bell_calyx`, `faceted_crystal_gem`, `spotted_spore_dome`, `lanceolate_blade`, `bryophyte_moss_pad`, `scifi_plasma_orb`, `spiked_seed_burr`, `winged_helicoid_seed`, `crowned_pomegranate_pod`, `recurved_thorn_claw`, `feathery_pappus_plume`, `sucker_tentacle_cup`, `granulated_berry_cluster`, `fuzzy_pom_floret_tuft`, `none`.
- **`synthesizedBasalFoliage`**: `long_grass_blades`, `broad_rosette_leaves`, `spiny_succulent_claws`, `fern_fiddleheads`, `baby_umbel_sprouts`, `none`.

### 4.6 Perillas Numéricas Clave de `CustomBotanicalElement`
`spiralTurns`, `spiralArms`, `thornDensity`, `thornLength`, `filamentCount`, `filamentLength`, `padLayers`, `lobeCount`, `cupDepth`, `stemCount`, `trunkBentS`, `branchSpread`, `branchDroop`, `capDomeHeight`, `capSpotDensity`, `gillCount`, `petalOpenness`, `leafSerration`, `umbelRayCount`, `umbelSphereRatio`, `tipBubbleScale`, `basalLeafCount`, `basalLeafLength`, `iridescentShift`, `latheProfileRadii`, `petalContourProfile`, `petalCupping`, `petalTwistDeg`, `petalMarginWave`.

---

## 5. Cortezas, Follaje Estándar, Flores/Hojas Esculpidas y Shaders

### 5.1 `BarkType` (16 PBR curados + aliases)
- **Curados (`CURATED_BARK_TYPES`)**: `birch_lenticels`, `amber_peeling_bark`, `paperbark_melaleuca`, `exfoliating_plates`, `bungeana_white_camouflage`, `plated_conifer`, `orange_fissure_pine`, `deep_fissured`, `ancient_crag_oak`, `stringybark_cedar`, `twisted_juniper_fibers`, `smooth_beech_lichen`, `lichen_crust_stone`, `eucalyptus_rainbow`, `mossy_deadwood`, `ceiba_spiny_bark`.
- **Aliases legados**: `fissured`, `pine_plates`, `birch_paper`, `smooth_ash`, `palm_rings`, `palm_ringed_bark`, `bamboo_culm`, `cactus_ribs`, `fibrous_redwood`, `cork_oak_quercus`, `gnarled_olive_burl`, `dragon_scales_cycad`, `strangler_vine_lattice`, `scifi_biolum_veins`.

### 5.2 `FoliageType`
- **Coníferas**: `needles_fascicle`, `needles_pectinate`, `needles_radial`, `needles_scale`, `needles_rosette`.
- **Frondosos**: `broadleaf_lobed`, `broadleaf_palmate`, `broadleaf_ovate`, `broadleaf_lanceolate`, `broadleaf_ginkgo`, `broadleaf_heart`.
- **Tropicales/Bambú**: `fronds_pinnate`, `fronds_palmate`, `fronds_fern`, `paddle_banana`, `bamboo_lance`.
- **Especiales/IA**: `weeping_strands`, `blossom_clusters`, `berry_clusters`, `succulent_rosette`, `alien_umbrella_caps`, `alien_pitcher_traps`, `alien_spore_bulbs`, `alien_tentacle_coils`, `ai_custom_element`, `canopy_volume`, `none`.

### 5.3 Primitivas Esculpidas ([src/engine/vineBotanyPrimitives.ts](src/engine/vineBotanyPrimitives.ts))
- **`IvyLeafShape`**: `english_ivy_5lobe`, `heart_cordate`, `grape_vine_lobed`, `morning_glory_ivy`, `passionfruit_trilobe`, `jasmine_compound`, `maple_palmate`, `monstera_fenestrated`, `fern_pinna`, `lanceolate_willow`, `ginkgo_fan`, `none`.
- **`VineFlowerType`**: `none`, `wisteria_raceme`, `morning_glory_trumpet`, `climbing_rose_rosette`, `passionflower_corona`, `bougainvillea_bracts`, `jasmine_star_clusters`, `clematis_star_bloom`, `orchid_cascade`.

### 5.4 `TonalShaderMode` (29 modos)
`natural_botanical`, `bioluminescent_abyss`, `voronoi_cracked`, `iridescent_chitin`, `translucent_jelly`, `tri_tone_xenogradient`, `striated_banded`, `cel_concept_art`, `spectral_thermal`, `spotted_orchid_mottled`, `velvet_spore_dust`, `veined_vascular_rib`, `phosphor_mycelial_rim`, `freckled_polka_spots`, `jaguar_rosette_mottled`, `zebra_tiger_stripes`, `stained_glass_venation`, `marbled_polychrome_swirl`, `picotee_rimmed_petal`, `cosmic_speckled_dust`, `iridescent_dragon_scales`, `chlorophyll_variegated`, `caladium_neon_vein`, `dalmatian_ink_splatter`, `rainbow_umbel_spectrum`, `obsidian_gold_ember_rim`, `nebula_biolum_crystal`, `translucent_crystal_glass`, `biolum_translucent_fungi`.

---

## 6. Reglas Prácticas para el Gem al Sugerir Cambios en `aiPlantDesigner.ts`
- Respetar exactamente los literales de este documento (nunca inventar valores fuera de las listas).
- En árboles leñosos con copa florida densa (p. ej. Jacaranda, Tabebuia, Cerezo), usar `tree_bonsai::flowering_canopy_tree` (`sympodial_tree` + `cloud_bonsai_pads` + `moss_lichen_bark` + `hangingElement = 'none'` + `blossom_clusters`), reservando `tree_bonsai::weeping_wisteria_tree` únicamente para racimos verdaderamente colgantes en cascada.
- Si los tonos florales quedan clasificados como `colorLeafTip` en árboles leñosos en floración (distinto de `'#65a30d'`), propagarlos a `colorFlower` y `colorLeafMain`.
- Para híbridos nuevos, las identidades se sintetizan e inventan con `inventHybridSpeciesName` en [src/utils/hybridSpeciesSynthesizer.ts](src/utils/hybridSpeciesSynthesizer.ts).
