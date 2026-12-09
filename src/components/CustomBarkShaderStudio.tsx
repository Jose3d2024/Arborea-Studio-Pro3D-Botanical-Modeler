import React, { useEffect, useRef, useState, useMemo } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  Layers, Palette, Sparkles, Sun, Eye, Maximize2, RotateCw,
  Sliders, Save, Download, Upload, Check, FolderOpen, ArrowLeft,
  SlidersHorizontal, RefreshCw, ZoomIn, ZoomOut, Image as ImageIcon,
  HelpCircle, Box, Flame, Droplets, Camera, Search, Globe
} from 'lucide-react';
import { BarkType, TreeParams } from '../types/botany';
import { BARK_TYPE_META, CURATED_BARK_TYPES, SPECIES_CATALOG } from '../data/speciesCatalog';
import { loadSpeciesTextureManifest, getSpeciesPBRMaps } from '../engine/pbrTextureLoader';
import {
  getBarkTextures,
  getBarkCanvases,
  BarkPBRCanvases,
  ProceduralTextureSet,
  registerCustomBarkTextures
} from '../engine/proceduralTextures';
import { PBRMapEditorModal, PBRMapType } from './PBRMapEditorModal';
import { PhotoToPBRPackModal } from './PhotoToPBRPackModal';
import { CustomPBRMaterialPack } from '../engine/pbrTextureExtractor';

interface Props {
  params: TreeParams;
  onUpdateParam: <K extends keyof TreeParams>(key: K, value: TreeParams[K]) => void;
  onCloseStudio: () => void;
  showTempNotice: (msg: string) => void;
}

export interface CustomSavedBarkShader {
  id: string;
  name: string;
  baseBarkType: BarkType;
  colorTrunk: string;
  colorSecondary: string;
  roughness: number;
  relief: number;
  patternScale: number;
  patternContrast: number;
  wetness: number;
  iridescence: number;
  emissive: number;
  hueShift: number;
  timestamp: number;
}

const LOCAL_STORAGE_KEY = 'arborea_custom_bark_shaders_v1';

const CURATED_BARK_PRESET_DEFAULTS: Partial<
  Record<
    BarkType,
    {
      colorTrunk: string;
      colorSecondary: string;
      roughness: number;
      relief: number;
      patternScale: number;
    }
  >
> = {
  birch_lenticels: { colorTrunk: '#f1f5f9', colorSecondary: '#1e293b', roughness: 0.65, relief: 0.85, patternScale: 1.2 },
  amber_peeling_bark: { colorTrunk: '#9a3412', colorSecondary: '#ea580c', roughness: 0.38, relief: 0.90, patternScale: 1.3 },
  paperbark_melaleuca: { colorTrunk: '#e2e8f0', colorSecondary: '#38bdf8', roughness: 0.58, relief: 1.05, patternScale: 1.25 },
  exfoliating_plates: { colorTrunk: '#78716c', colorSecondary: '#ca8a04', roughness: 0.68, relief: 1.15, patternScale: 1.35 },
  bungeana_white_camouflage: { colorTrunk: '#d6d3d1', colorSecondary: '#65a30d', roughness: 0.62, relief: 1.00, patternScale: 1.4 },
  plated_conifer: { colorTrunk: '#573318', colorSecondary: '#291709', roughness: 0.88, relief: 1.35, patternScale: 1.5 },
  orange_fissure_pine: { colorTrunk: '#422006', colorSecondary: '#f97316', roughness: 0.82, relief: 1.45, patternScale: 1.4 },
  deep_fissured: { colorTrunk: '#3b2518', colorSecondary: '#1c100a', roughness: 0.92, relief: 1.55, patternScale: 1.6 },
  ancient_crag_oak: { colorTrunk: '#44372c', colorSecondary: '#1e293b', roughness: 0.90, relief: 1.60, patternScale: 1.5 },
  stringybark_cedar: { colorTrunk: '#6e472e', colorSecondary: '#3d2414', roughness: 0.78, relief: 1.25, patternScale: 1.4 },
  twisted_juniper_fibers: { colorTrunk: '#5a3d28', colorSecondary: '#2d1c10', roughness: 0.80, relief: 1.30, patternScale: 1.5 },
  smooth_beech_lichen: { colorTrunk: '#8c8075', colorSecondary: '#eab308', roughness: 0.42, relief: 0.95, patternScale: 1.35 },
  lichen_crust_stone: { colorTrunk: '#52525b', colorSecondary: '#84cc16', roughness: 0.72, relief: 1.20, patternScale: 1.4 },
  eucalyptus_rainbow: { colorTrunk: '#22c55e', colorSecondary: '#f97316', roughness: 0.45, relief: 0.80, patternScale: 1.3 },
  mossy_deadwood: { colorTrunk: '#332920', colorSecondary: '#65a30d', roughness: 0.88, relief: 1.35, patternScale: 1.45 },
  ceiba_spiny_bark: { colorTrunk: '#4d7c0f', colorSecondary: '#3f6212', roughness: 0.65, relief: 1.40, patternScale: 1.2 },
  smooth_ash: { colorTrunk: '#a1a1aa', colorSecondary: '#71717a', roughness: 0.48, relief: 0.75, patternScale: 1.1 },
  palm_ringed_bark: { colorTrunk: '#785d47', colorSecondary: '#4a3525', roughness: 0.85, relief: 1.25, patternScale: 1.3 },
  bamboo_culm: { colorTrunk: '#84cc16', colorSecondary: '#65a30d', roughness: 0.32, relief: 0.65, patternScale: 1.0 },
  cactus_ribs: { colorTrunk: '#166534', colorSecondary: '#15803d', roughness: 0.52, relief: 1.50, patternScale: 1.2 },
  scifi_biolum_veins: { colorTrunk: '#0f172a', colorSecondary: '#38bdf8', roughness: 0.55, relief: 1.20, patternScale: 1.3 },
  volcanic_magma_crust: { colorTrunk: '#18181b', colorSecondary: '#ef4444', roughness: 0.92, relief: 1.65, patternScale: 1.5 },
};

function buildOrganicTrunkGeometry(): THREE.BufferGeometry {
  const geom = new THREE.CylinderGeometry(0.55, 0.72, 2.8, 128, 96, false);
  const pos = geom.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const angle = Math.atan2(z, x);
    const radius = Math.hypot(x, z);

    // Costillas longitudinales botánicas suaves (fluting natural de corteza)
    const ribs =
      Math.sin(angle * 5.0 + y * 0.8) * 0.035 +
      Math.sin(angle * 9.0 - y * 1.5) * 0.018 +
      Math.cos(angle * 14.0 + y * 2.2) * 0.008;

    // Ensanchamiento basal suave tipo contrafuerte
    const flare = y < -0.8 ? Math.pow((-y - 0.8) / 0.6, 2.0) * 0.08 : 0;

    const newR = radius + ribs + flare;
    pos.setX(i, Math.cos(angle) * newR);
    pos.setZ(i, Math.sin(angle) * newR);
  }
  geom.computeVertexNormals();
  return geom;
}

export const CustomBarkShaderStudio: React.FC<Props> = ({
  params,
  onUpdateParam,
  onCloseStudio,
  showTempNotice,
}) => {
  // Active bark type
  const [selectedBark, setSelectedBark] = useState<BarkType>(params.barkType || 'birch_lenticels');
  
  // Material parameter sliders
  const [colorTrunk, setColorTrunk] = useState<string>(params.colorTrunk || '#5c3a21');
  const [colorSecondary, setColorSecondary] = useState<string>(params.colorAccent || '#38bdf8');
  const [roughness, setRoughness] = useState<number>(params.barkRoughness ?? 0.85);
  const [relief, setRelief] = useState<number>(params.barkNormalRelief ?? 1.0);
  const [patternScale, setPatternScale] = useState<number>(params.patternScale ?? 1.0);
  const [patternContrast, setPatternContrast] = useState<number>(params.patternContrast ?? 0.55);
  const [wetness, setWetness] = useState<number>(params.wetnessGloss ?? 0.15);
  const [iridescence, setIridescence] = useState<number>(params.iridescenceAmount ?? 0.0);
  const isInitialEmissiveBark = params.barkType === 'scifi_biolum_veins' || params.barkType === 'volcanic_magma_crust';
  const [emissive, setEmissive] = useState<number>(isInitialEmissiveBark ? (params.emissiveIntensity ?? 0.35) : 0.0);
  const [hueShift, setHueShift] = useState<number>(params.hueShift ?? 0);

  // Mesh view mode: Cylinder trunk piece vs Shader Sphere
  const [previewMeshType, setPreviewMeshType] = useState<'TRUNK' | 'SPHERE' | 'FLAT'>('TRUNK');

  // Canvases of current PBR maps for inspection & editing
  const [canvases, setCanvases] = useState<BarkPBRCanvases | null>(null);
  const [mapThumbnails, setMapThumbnails] = useState<{
    albedo: string;
    normal: string;
    roughness: string;
    displacement: string;
  }>({ albedo: '', normal: '', roughness: '', displacement: '' });
  const [activeEditingMap, setActiveEditingMap] = useState<PBRMapType | null>(null);
  const [showPhotoPBRModal, setShowPhotoPBRModal] = useState(false);
  const [customPbrSet, setCustomPbrSet] = useState<ProceduralTextureSet | null>(null);
  const [customPackMeta, setCustomPackMeta] = useState<{ id: string; name: string } | null>(null);

  // Real downloaded species textures browser
  const [libraryTab, setLibraryTab] = useState<'presets' | 'real_species'>('real_species');
  const [realSpeciesSearch, setRealSpeciesSearch] = useState('');
  const [realSpeciesList, setRealSpeciesList] = useState<Array<{ id: string; name: string; scientificName: string; barkUrl: string }>>([]);
  const [loadingRealSpeciesId, setLoadingRealSpeciesId] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    loadSpeciesTextureManifest().then((manifest) => {
      if (!alive || !manifest) return;
      const catalogMap = new Map(SPECIES_CATALOG.map((s) => [s.id, s]));
      const list: Array<{ id: string; name: string; scientificName: string; barkUrl: string }> = [];
      for (const [id, entry] of Object.entries(manifest)) {
        if (!entry?.bark) continue;
        const sp = catalogMap.get(id);
        list.push({
          id,
          name: sp?.name || entry.name || id.replace(/_/g, ' '),
          scientificName: entry.scientificName || sp?.scientificName || '',
          barkUrl: entry.bark,
        });
      }
      list.sort((a, b) => a.name.localeCompare(b.name, 'es'));
      setRealSpeciesList(list);
    });
    return () => {
      alive = false;
    };
  }, []);

  const filteredRealSpecies = useMemo(() => {
    const q = realSpeciesSearch.trim().toLowerCase();
    if (!q) return realSpeciesList;
    return realSpeciesList.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.scientificName.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q)
    );
  }, [realSpeciesList, realSpeciesSearch]);

  // Saved custom shaders list
  const [savedShaders, setSavedShaders] = useState<CustomSavedBarkShader[]>(() => {
    try {
      const stored = localStorage.getItem(LOCAL_STORAGE_KEY);
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  const [newShaderName, setNewShaderName] = useState('');

  // 3D Viewport container
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const trunkMeshRef = useRef<THREE.Mesh | null>(null);
  const currentMaterialRef = useRef<THREE.MeshStandardMaterial | null>(null);

  // Refresh PBR canvases when procedural bark type or colors change
  useEffect(() => {
    if (customPbrSet) return;
    const pbrCanvases = getBarkCanvases(selectedBark, 'med_512', colorTrunk, colorSecondary);
    setCanvases({ ...pbrCanvases });

    try {
      setMapThumbnails({
        albedo: pbrCanvases.albedoCanvas.toDataURL(),
        normal: pbrCanvases.normalCanvas.toDataURL(),
        roughness: pbrCanvases.roughnessCanvas.toDataURL(),
        displacement: pbrCanvases.displacementCanvas.toDataURL(),
      });
    } catch (e) {
      console.warn('Could not generate canvas dataURLs:', e);
    }
  }, [selectedBark, colorTrunk, colorSecondary, customPbrSet]);

  // Setup Three.js scene for the 3D Trunk Chunk
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth;
    const height = container.clientHeight;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0a1017');
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 50);
    camera.position.set(0, 1.2, 4.2);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.target.set(0, 0, 0);
    controlsRef.current = controls;

    // Studio Lighting
    const hemiLight = new THREE.HemisphereLight('#f8fafc', '#1e293b', 0.85);
    scene.add(hemiLight);

    const dirLight = new THREE.DirectionalLight('#ffffff', 2.2);
    dirLight.position.set(3, 5, 4);
    scene.add(dirLight);

    const rimLight = new THREE.DirectionalLight('#f8fafc', 0.85);
    rimLight.position.set(-4, 3, -3);
    scene.add(rimLight);

    // Initial Mesh: Trunk Cylinder with organic taper & radial segments
    const geom = buildOrganicTrunkGeometry();
    geom.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.85,
      metalness: 0.02,
    });
    currentMaterialRef.current = mat;

    const mesh = new THREE.Mesh(geom, mat);
    scene.add(mesh);
    trunkMeshRef.current = mesh;

    let animId = 0;
    const animate = () => {
      animId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const handleResize = () => {
      if (!container || !renderer || !camera) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      cancelAnimationFrame(animId);
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement) {
        renderer.domElement.parentElement.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Update geometry when preview mesh type changes
  useEffect(() => {
    if (!trunkMeshRef.current) return;
    const mesh = trunkMeshRef.current;
    mesh.geometry.dispose();

    if (previewMeshType === 'TRUNK') {
      mesh.geometry = buildOrganicTrunkGeometry();
    } else if (previewMeshType === 'SPHERE') {
      mesh.geometry = new THREE.SphereGeometry(1.25, 96, 64);
    } else {
      mesh.geometry = new THREE.PlaneGeometry(2.4, 2.4, 96, 96);
    }
    mesh.geometry.computeVertexNormals();
  }, [previewMeshType]);

  // Update Live 3D Material whenever any PBR shader parameter changes
  useEffect(() => {
    if (!currentMaterialRef.current) return;
    const mat = currentMaterialRef.current;

    let activeTex = customPbrSet;
    if (!activeTex) {
      activeTex = getBarkTextures(selectedBark, 'high_1024', 4, colorTrunk, colorSecondary);
    }

    // Aplicar tinte botánico de corteza seleccionado
    mat.color.set(colorTrunk);
    mat.map = activeTex.map;
    mat.normalMap = activeTex.normalMap;
    mat.roughnessMap = activeTex.roughnessMap;
    mat.aoMap = activeTex.displacementMap || null;
    mat.aoMapIntensity = 1.25;

    const repeatY = previewMeshType === 'TRUNK' ? patternScale * 1.5 : patternScale;
    if (activeTex.map) {
      activeTex.map.repeat.set(patternScale, repeatY);
      activeTex.map.needsUpdate = true;
    }
    if (activeTex.normalMap) {
      activeTex.normalMap.repeat.set(patternScale, repeatY);
      activeTex.normalMap.needsUpdate = true;
      mat.normalScale.set(2.2 * relief, 2.2 * relief);
    }
    if (activeTex.roughnessMap) {
      activeTex.roughnessMap.repeat.set(patternScale, repeatY);
      activeTex.roughnessMap.needsUpdate = true;
    }
    // Desplazamiento 3D real de vértices para corteza física táctil
    if (activeTex.displacementMap) {
      activeTex.displacementMap.repeat.set(patternScale, repeatY);
      activeTex.displacementMap.needsUpdate = true;
      mat.displacementMap = activeTex.displacementMap;
      mat.displacementScale = 0.045 * relief;
      mat.displacementBias = -0.022 * relief;
    } else {
      mat.displacementMap = null;
    }

    mat.roughness = roughness;
    mat.metalness = iridescence > 0 ? iridescence * 0.4 : 0.02;

    if (emissive > 0) {
      mat.emissive = new THREE.Color(colorSecondary);
      mat.emissiveIntensity = emissive;
    } else {
      mat.emissive.setHex(0x000000);
      mat.emissiveIntensity = 0;
    }

    mat.needsUpdate = true;
  }, [customPbrSet, selectedBark, colorTrunk, colorSecondary, roughness, relief, patternScale, patternContrast, wetness, iridescence, emissive, hueShift, previewMeshType]);

  // Apply shader directly to the botanical model
  const handleApplyToWholeTree = () => {
    const effectiveBark = customPackMeta ? (`custom_photo_${customPackMeta.id}` as BarkType) : selectedBark;
    onUpdateParam('barkType', effectiveBark);
    onUpdateParam('colorTrunk', colorTrunk);
    onUpdateParam('colorAccent', colorSecondary);
    onUpdateParam('barkRoughness', roughness);
    onUpdateParam('barkNormalRelief', relief);
    onUpdateParam('patternScale', patternScale);
    onUpdateParam('patternContrast', patternContrast);
    onUpdateParam('wetnessGloss', wetness);
    onUpdateParam('iridescenceAmount', iridescence);
    onUpdateParam('emissiveIntensity', emissive);
    onUpdateParam('hueShift', hueShift);

    showTempNotice(`Shader "${customPackMeta?.name || BARK_TYPE_META[selectedBark]?.label || selectedBark}" aplicado a todo el espécimen`);
  };

  // Save customized shader to local library
  
  const handleSelectCuratedBark = (bKey: BarkType) => {
    setCustomPbrSet(null);
    setCustomPackMeta(null);
    setSelectedBark(bKey);
    setEmissive(bKey === 'scifi_biolum_veins' || bKey === 'volcanic_magma_crust' ? 0.65 : 0);

    const d = CURATED_BARK_PRESET_DEFAULTS[bKey];
    if (d) {
      setColorTrunk(d.colorTrunk);
      setColorSecondary(d.colorSecondary);
      setRoughness(d.roughness);
      setRelief(d.relief);
      setPatternScale(d.patternScale);
    }
    onUpdateParam('barkType', bKey);
    onUpdateParam('useRealTextures', false);
    if (d) {
      onUpdateParam('colorTrunk', d.colorTrunk);
      onUpdateParam('colorAccent', d.colorSecondary);
      onUpdateParam('barkRoughness', d.roughness);
      onUpdateParam('barkNormalRelief', d.relief);
      onUpdateParam('patternScale', d.patternScale);
    }
  };

  const handleSelectRealSpeciesBark = async (item: { id: string; name: string; scientificName: string; barkUrl: string }) => {
    setLoadingRealSpeciesId(item.id);
    try {
      const maps = await getSpeciesPBRMaps(item.id, 'bark', {
        normalStrength: 2.6,
        makeSeamless: true,
      });
      if (!maps) {
        showTempNotice(`No se pudo cargar la textura real de "${item.name}"`);
        return;
      }
      const albC = maps.map.image as HTMLCanvasElement;
      const normC = maps.normalMap.image as HTMLCanvasElement;
      const roughC = maps.roughnessMap.image as HTMLCanvasElement;
      const aoC = maps.aoMap.image as HTMLCanvasElement;

      const newCanvases: BarkPBRCanvases = {
        albedoCanvas: albC,
        normalCanvas: normC,
        roughnessCanvas: roughC,
        displacementCanvas: aoC,
      };

      const customKey = `custom_photo_species_${item.id}`;
      const pbrTexSet: ProceduralTextureSet = {
        map: maps.map as THREE.CanvasTexture,
        normalMap: maps.normalMap,
        roughnessMap: maps.roughnessMap,
        displacementMap: maps.aoMap,
      };

      registerCustomBarkTextures(customKey, pbrTexSet, newCanvases);
      setCanvases(newCanvases);
      setMapThumbnails({
        albedo: albC.toDataURL(),
        normal: normC.toDataURL(),
        roughness: roughC.toDataURL(),
        displacement: aoC.toDataURL(),
      });
      setCustomPbrSet(pbrTexSet);
      setCustomPackMeta({ id: `species_${item.id}`, name: item.name });
      setSelectedBark(customKey as BarkType);
      setColorTrunk('#ffffff');
      setEmissive(0);
      setRoughness(0.86);
      setRelief(1.15);
      showTempNotice(`Textura real de "${item.name}" cargada (4 mapas PBR)`);
    } finally {
      setLoadingRealSpeciesId(null);
    }
  };

  const handleSaveToLibrary = () => {
    const name = newShaderName.trim() || `Shader ${BARK_TYPE_META[selectedBark]?.label.split('.')[1]?.trim() || 'Corteza'}`;
    const newEntry: CustomSavedBarkShader = {
      id: 'shader_' + Date.now().toString(36),
      name,
      baseBarkType: selectedBark,
      colorTrunk,
      colorSecondary,
      roughness,
      relief,
      patternScale,
      patternContrast,
      wetness,
      iridescence,
      emissive,
      hueShift,
      timestamp: Date.now(),
    };

    const updated = [newEntry, ...savedShaders];
    setSavedShaders(updated);
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(updated));
    } catch (_) {}
    setNewShaderName('');
    showTempNotice(`Shader "${name}" guardado en tu biblioteca local`);
  };

  const handleLoadSavedShader = (entry: CustomSavedBarkShader) => {
    setSelectedBark(entry.baseBarkType);
    setColorTrunk(entry.colorTrunk);
    setColorSecondary(entry.colorSecondary);
    setRoughness(entry.roughness);
    setRelief(entry.relief);
    setPatternScale(entry.patternScale);
    setPatternContrast(entry.patternContrast);
    setWetness(entry.wetness);
    setIridescence(entry.iridescence);
    setEmissive(entry.emissive);
    setHueShift(entry.hueShift);

    onUpdateParam('barkType', entry.baseBarkType);
    onUpdateParam('useRealTextures', false);
    onUpdateParam('colorTrunk', entry.colorTrunk);
    onUpdateParam('colorAccent', entry.colorSecondary);
    onUpdateParam('barkRoughness', entry.roughness);
    onUpdateParam('barkNormalRelief', entry.relief);
    onUpdateParam('patternScale', entry.patternScale);
    onUpdateParam('patternContrast', entry.patternContrast);
    onUpdateParam('wetnessGloss', entry.wetness);
    onUpdateParam('iridescenceAmount', entry.iridescence);
    onUpdateParam('emissiveIntensity', entry.emissive);
    onUpdateParam('hueShift', entry.hueShift);

    showTempNotice(`Shader "${entry.name}" cargado y aplicado al espécimen`);
  };

  const handleDeleteSavedShader = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const updated = savedShaders.filter((s) => s.id !== id);
    setSavedShaders(updated);
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(updated));
    } catch (_) {}
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-[#070c14] text-slate-100 overflow-hidden relative animate-fadeIn">
      {/* Top Header Bar */}
      <header className="h-12 border-b border-slate-800 bg-[#0c1420] px-4 flex items-center justify-between z-10 shrink-0">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onCloseStudio}
            className="px-2.5 py-1.5 rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-emerald-400" />
            <span>Volver al Árbol</span>
          </button>
          <div className="h-4 w-px bg-slate-700" />
          <div className="flex items-center gap-2">
            <span className="text-base">🪵</span>
            <div>
              <h2 className="text-xs font-bold text-slate-100 flex items-center gap-2">
                Estudio Avanzado de Shaders & Texturas PBR
                <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-500/40">
                  PBR Material Lab
                </span>
              </h2>
              <p className="text-[10px] text-slate-400">
                Inspecciona y edita cada mapa (Albedo, Normal, Roughness, Displacement) sobre un trozo de tronco en 3D
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleApplyToWholeTree}
            className="px-4 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-lg shadow-emerald-500/20 transition-all"
          >
            <Check className="w-3.5 h-3.5" />
            <span>Aplicar a Todo el Espécimen</span>
          </button>
        </div>
      </header>

      {/* Main 3-Column Studio Workspace */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Column: Shader Library & Presets */}
        <div className="w-80 border-r border-slate-800/90 bg-[#0a111a] flex flex-col shrink-0 overflow-hidden">
          <div className="p-2.5 border-b border-slate-800 bg-[#0e1622] space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                <FolderOpen className="w-3.5 h-3.5 text-emerald-400" />
                Biblioteca de Cortezas
              </span>
              <span className="text-[10px] font-mono text-slate-400">
                {libraryTab === 'real_species' ? `${filteredRealSpecies.length} reales` : `${CURATED_BARK_TYPES.length} presets`}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1 bg-[#080d14] p-0.5 rounded-lg border border-slate-800">
              <button
                type="button"
                onClick={() => setLibraryTab('real_species')}
                className={`py-1 px-2 rounded-md text-[10.5px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition-all ${
                  libraryTab === 'real_species'
                    ? 'bg-emerald-500 text-slate-950 font-bold shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Globe className="w-3 h-3" />
                <span>Reales ({realSpeciesList.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setLibraryTab('presets')}
                className={`py-1 px-2 rounded-md text-[10.5px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition-all ${
                  libraryTab === 'presets'
                    ? 'bg-emerald-500 text-slate-950 font-bold shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Sparkles className="w-3 h-3" />
                <span>Presets ({CURATED_BARK_TYPES.length})</span>
              </button>
            </div>
            {libraryTab === 'real_species' && (
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={realSpeciesSearch}
                  onChange={(e) => setRealSpeciesSearch(e.target.value)}
                  placeholder="Buscar especie real o nombre científico..."
                  className="w-full bg-[#090f17] border border-slate-700 rounded-lg pl-8 pr-2.5 py-1.5 text-[11px] text-slate-200 placeholder:text-slate-500 outline-none focus:border-emerald-400"
                />
              </div>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-1 custom-scrollbar">
            {libraryTab === 'real_species' ? (
              filteredRealSpecies.length === 0 ? (
                <div className="p-4 text-center text-xs text-slate-400">
                  {realSpeciesList.length === 0
                    ? 'Cargando catálogo de cortezas reales (/textures/manifest.json)...'
                    : 'No hay especies que coincidan con la búsqueda.'}
                </div>
              ) : (
                filteredRealSpecies.map((item) => {
                  const isSelected = customPackMeta?.id === `species_${item.id}`;
                  const isLoading = loadingRealSpeciesId === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectRealSpeciesBark(item)}
                      className={`w-full text-left p-1.5 rounded-xl border text-xs transition-all cursor-pointer flex items-center gap-2.5 ${
                        isSelected
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-100 shadow-sm'
                          : 'bg-[#101926] border-slate-800/80 text-slate-300 hover:border-slate-600 hover:text-white'
                      }`}
                    >
                      <img
                        src={item.barkUrl}
                        alt={item.name}
                        loading="lazy"
                        className="w-11 h-11 rounded-lg object-cover border border-slate-700/80 shrink-0 bg-slate-900"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-[11.5px] leading-tight line-clamp-1">
                          {item.name}
                        </div>
                        <div className="text-[10px] italic text-slate-400 line-clamp-1">
                          {item.scientificName}
                        </div>
                        <div className="text-[9px] font-mono text-emerald-400/90 mt-0.5">
                          {isLoading ? 'Generando 4 mapas PBR...' : 'Foto Real .WebP → PBR'}
                        </div>
                      </div>
                    </button>
                  );
                })
              )
            ) : (
              <>
            {CURATED_BARK_TYPES.map((bKey) => {
              const meta = BARK_TYPE_META[bKey];
              const isSelected = selectedBark === bKey;
              return (
                <button
                  key={bKey}
                  type="button"
                  onClick={() => handleSelectCuratedBark(bKey)}
                  className={`w-full text-left p-2 rounded-xl border text-xs transition-all cursor-pointer flex flex-col gap-0.5 ${
                    isSelected
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200 shadow-sm'
                      : 'bg-[#101926] border-slate-800/80 text-slate-300 hover:border-slate-700 hover:text-white'
                  }`}
                >
                  <span className="font-semibold line-clamp-1">{meta?.label || bKey}</span>
                  <span className="text-[10px] text-slate-400">{meta?.group || 'Corteza PBR'}</span>
                </button>
              );
            })}

              </>
            )}

            {/* Custom Saved Shaders Section */}
            {savedShaders.length > 0 && (
              <div className="pt-3 border-t border-slate-800/80 mt-2">
                <span className="text-[11px] font-bold text-fuchsia-300 px-1 mb-1 block uppercase tracking-wider">
                  Mis Shaders Creados ({savedShaders.length})
                </span>
                <div className="space-y-1">
                  {savedShaders.map((item) => (
                    <div
                      key={item.id}
                      onClick={() => handleLoadSavedShader(item)}
                      className="group p-2 rounded-xl bg-[#131722] border border-fuchsia-500/30 hover:border-fuchsia-400 flex items-center justify-between text-xs cursor-pointer"
                    >
                      <div>
                        <div className="font-semibold text-fuchsia-200">{item.name}</div>
                        <div className="text-[10px] text-slate-400">{item.baseBarkType}</div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => handleDeleteSavedShader(item.id, e)}
                        className="opacity-0 group-hover:opacity-100 p-1 text-rose-400 hover:text-rose-300 hover:bg-rose-500/20 rounded cursor-pointer transition-opacity"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Save New Shader Bar */}
          <div className="p-2.5 border-t border-slate-800 bg-[#0e1622] space-y-1.5">
            <span className="text-[10px] text-slate-400 block">Guardar Shader Personalizado</span>
            <div className="flex gap-1.5">
              <input
                type="text"
                placeholder="Nombre del shader..."
                value={newShaderName}
                onChange={(e) => setNewShaderName(e.target.value)}
                className="flex-1 bg-[#090f17] border border-slate-700 rounded px-2 py-1 text-xs text-slate-200 outline-none focus:border-emerald-400"
              />
              <button
                type="button"
                onClick={handleSaveToLibrary}
                className="px-2.5 py-1 rounded bg-fuchsia-600 hover:bg-fuchsia-500 text-white font-semibold text-xs flex items-center gap-1 cursor-pointer"
              >
                <Save className="w-3 h-3" />
                <span>Guardar</span>
              </button>
            </div>
          </div>
        </div>

        {/* Center Column: Interactive 3D Trunk Chunk Viewport */}
        <div className="flex-1 flex flex-col relative overflow-hidden bg-[#0a1017]">
          {/* Top Controls Overlay on 3D Viewport */}
          <div className="absolute top-3 left-3 z-10 flex items-center gap-2 bg-[#090f17]/85 backdrop-blur-md border border-slate-800 rounded-xl p-1 shadow-xl">
            <button
              type="button"
              onClick={() => setPreviewMeshType('TRUNK')}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                previewMeshType === 'TRUNK'
                  ? 'bg-emerald-500 text-slate-950 font-bold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              🪵 Tronco Cilindro
            </button>
            <button
              type="button"
              onClick={() => setPreviewMeshType('SPHERE')}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                previewMeshType === 'SPHERE'
                  ? 'bg-emerald-500 text-slate-950 font-bold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              🔮 Esfera Shader Ball
            </button>
            <button
              type="button"
              onClick={() => setPreviewMeshType('FLAT')}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                previewMeshType === 'FLAT'
                  ? 'bg-emerald-500 text-slate-950 font-bold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              📐 Plano 2D
            </button>
          </div>

          <div className="absolute top-3 right-3 z-10 bg-[#090f17]/85 backdrop-blur-md border border-slate-800 rounded-xl px-3 py-1.5 shadow-xl text-right">
            <span className="text-[10px] text-slate-400 block uppercase font-mono">Shader Activo</span>
            <span className="text-xs font-bold text-emerald-300">
              {customPackMeta ? `📸 ${customPackMeta.name} (Real PBR)` : (BARK_TYPE_META[selectedBark]?.label.split('.')[1]?.trim() || selectedBark)}
            </span>
          </div>

          {/* 3D Canvas Mount */}
          <div ref={mountRef} className="flex-1 w-full h-full cursor-grab active:cursor-grabbing" />

          {/* Bottom Bar inside 3D Viewport: Inspection of PBR Texture Maps */}
          <div className="h-44 border-t border-slate-800 bg-[#0c141f]/95 backdrop-blur-md p-3 flex flex-col gap-2 shrink-0 z-10">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-emerald-400" />
                Mapas PBR que forman este Shader (Haz clic en cualquiera para retocarlo o reemplazarlo)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowPhotoPBRModal(true)}
                  className="px-2.5 py-1 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-slate-950 font-bold text-xs rounded-lg flex items-center gap-1.5 shadow-md shadow-emerald-500/20 cursor-pointer transition-all"
                >
                  <Camera className="w-3.5 h-3.5 text-slate-950" />
                  <span>📸 Crear PBR desde Foto</span>
                </button>
                <span className="text-[10px] text-slate-400">Resolución: 512 × 512 PBR Tileable</span>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-3 flex-1">
              {/* Albedo Map */}
              <div
                onClick={() => setActiveEditingMap('albedo')}
                className="group relative bg-[#09111c] border border-emerald-500/30 hover:border-emerald-400 rounded-xl p-2 flex flex-col items-center justify-center cursor-pointer transition-all shadow-lg hover:shadow-emerald-500/20 hover:scale-[1.02]"
              >
                <div className="w-full flex items-center justify-between mb-1 px-1">
                  <span className="text-[10px] font-bold text-emerald-400 uppercase font-mono">
                    1. Albedo / Color
                  </span>
                  <span className="text-[9px] text-emerald-300/80 bg-emerald-500/20 px-1 rounded">RGB</span>
                </div>
                <div className="w-full h-20 rounded-lg border border-slate-700/80 overflow-hidden bg-slate-950 flex items-center justify-center relative shadow-inner">
                  {mapThumbnails.albedo ? (
                    <img
                      src={mapThumbnails.albedo}
                      alt="Albedo"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-1 text-slate-500">
                      <ImageIcon className="w-4 h-4" />
                      <span className="text-[9px]">Cargando...</span>
                    </div>
                  )}
                  <div className="absolute inset-0 bg-emerald-500/0 group-hover:bg-emerald-500/10 transition-colors flex items-center justify-center">
                    <span className="opacity-0 group-hover:opacity-100 bg-slate-900/90 border border-emerald-400/80 text-emerald-200 text-[10px] font-bold px-2 py-0.5 rounded shadow transition-opacity flex items-center gap-1">
                      <SlidersHorizontal className="w-3 h-3 text-emerald-400" /> Editar
                    </span>
                  </div>
                </div>
              </div>

              {/* Normal Map */}
              <div
                onClick={() => setActiveEditingMap('normal')}
                className="group relative bg-[#09111c] border border-sky-500/30 hover:border-sky-400 rounded-xl p-2 flex flex-col items-center justify-center cursor-pointer transition-all shadow-lg hover:shadow-sky-500/20 hover:scale-[1.02]"
              >
                <div className="w-full flex items-center justify-between mb-1 px-1">
                  <span className="text-[10px] font-bold text-sky-400 uppercase font-mono">
                    2. Normal / Relieve
                  </span>
                  <span className="text-[9px] text-sky-300/80 bg-sky-500/20 px-1 rounded">Tangent</span>
                </div>
                <div className="w-full h-20 rounded-lg border border-slate-700/80 overflow-hidden bg-slate-950 flex items-center justify-center relative shadow-inner">
                  {mapThumbnails.normal ? (
                    <img
                      src={mapThumbnails.normal}
                      alt="Normal"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-1 text-slate-500">
                      <ImageIcon className="w-4 h-4" />
                      <span className="text-[9px]">Cargando...</span>
                    </div>
                  )}
                  <div className="absolute inset-0 bg-sky-500/0 group-hover:bg-sky-500/10 transition-colors flex items-center justify-center">
                    <span className="opacity-0 group-hover:opacity-100 bg-slate-900/90 border border-sky-400/80 text-sky-200 text-[10px] font-bold px-2 py-0.5 rounded shadow transition-opacity flex items-center gap-1">
                      <SlidersHorizontal className="w-3 h-3 text-sky-400" /> Editar
                    </span>
                  </div>
                </div>
              </div>

              {/* Roughness Map */}
              <div
                onClick={() => setActiveEditingMap('roughness')}
                className="group relative bg-[#09111c] border border-amber-500/30 hover:border-amber-400 rounded-xl p-2 flex flex-col items-center justify-center cursor-pointer transition-all shadow-lg hover:shadow-amber-500/20 hover:scale-[1.02]"
              >
                <div className="w-full flex items-center justify-between mb-1 px-1">
                  <span className="text-[10px] font-bold text-amber-400 uppercase font-mono">
                    3. Rugosidad (Rough)
                  </span>
                  <span className="text-[9px] text-amber-300/80 bg-amber-500/20 px-1 rounded">Gloss</span>
                </div>
                <div className="w-full h-20 rounded-lg border border-slate-700/80 overflow-hidden bg-slate-950 flex items-center justify-center relative shadow-inner">
                  {mapThumbnails.roughness ? (
                    <img
                      src={mapThumbnails.roughness}
                      alt="Roughness"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-1 text-slate-500">
                      <ImageIcon className="w-4 h-4" />
                      <span className="text-[9px]">Cargando...</span>
                    </div>
                  )}
                  <div className="absolute inset-0 bg-amber-500/0 group-hover:bg-amber-500/10 transition-colors flex items-center justify-center">
                    <span className="opacity-0 group-hover:opacity-100 bg-slate-900/90 border border-amber-400/80 text-amber-200 text-[10px] font-bold px-2 py-0.5 rounded shadow transition-opacity flex items-center gap-1">
                      <SlidersHorizontal className="w-3 h-3 text-amber-400" /> Editar
                    </span>
                  </div>
                </div>
              </div>

              {/* Displacement / Height Map */}
              <div
                onClick={() => setActiveEditingMap('displacement')}
                className="group relative bg-[#09111c] border border-purple-500/30 hover:border-purple-400 rounded-xl p-2 flex flex-col items-center justify-center cursor-pointer transition-all shadow-lg hover:shadow-purple-500/20 hover:scale-[1.02]"
              >
                <div className="w-full flex items-center justify-between mb-1 px-1">
                  <span className="text-[10px] font-bold text-purple-400 uppercase font-mono">
                    4. Altura / Disp
                  </span>
                  <span className="text-[9px] text-purple-300/80 bg-purple-500/20 px-1 rounded">Height</span>
                </div>
                <div className="w-full h-20 rounded-lg border border-slate-700/80 overflow-hidden bg-slate-950 flex items-center justify-center relative shadow-inner">
                  {mapThumbnails.displacement ? (
                    <img
                      src={mapThumbnails.displacement}
                      alt="Height"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-1 text-slate-500">
                      <ImageIcon className="w-4 h-4" />
                      <span className="text-[9px]">Cargando...</span>
                    </div>
                  )}
                  <div className="absolute inset-0 bg-purple-500/0 group-hover:bg-purple-500/10 transition-colors flex items-center justify-center">
                    <span className="opacity-0 group-hover:opacity-100 bg-slate-900/90 border border-purple-400/80 text-purple-200 text-[10px] font-bold px-2 py-0.5 rounded shadow transition-opacity flex items-center gap-1">
                      <SlidersHorizontal className="w-3 h-3 text-purple-400" /> Editar
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: PBR Parameter Controls & Shading Modifiers */}
        <div className="w-80 border-l border-slate-800/90 bg-[#0a111a] p-4 flex flex-col gap-4 shrink-0 overflow-y-auto custom-scrollbar">
          <div className="flex items-center justify-between border-b border-slate-800 pb-2">
            <span className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
              <Sliders className="w-3.5 h-3.5 text-emerald-400" />
              Parámetros Físicos del Shader
            </span>
          </div>

          {/* Color Pickers */}
          <div className="space-y-2 p-3 rounded-xl bg-[#101926] border border-slate-800">
            <span className="text-[11px] font-semibold text-slate-300 block">Pigmentación Botánica</span>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <span className="text-[10px] text-slate-400 block mb-1">Color Base / Tronco</span>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={colorTrunk}
                    onChange={(e) => setColorTrunk(e.target.value)}
                    className="w-8 h-8 rounded border-0 bg-transparent cursor-pointer"
                  />
                  <span className="text-xs font-mono text-slate-300">{colorTrunk}</span>
                </div>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 block mb-1">Color Vetas / Magma / Liquen</span>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={colorSecondary}
                    onChange={(e) => setColorSecondary(e.target.value)}
                    className="w-8 h-8 rounded border-0 bg-transparent cursor-pointer"
                  />
                  <span className="text-xs font-mono text-slate-300">{colorSecondary}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Sliders */}
          <div className="space-y-3 p-3 rounded-xl bg-[#101926] border border-slate-800">
            {/* Roughness */}
            <div className="space-y-1">
              <div className="flex justify-between text-xs text-slate-300">
                <span>Rugosidad PBR</span>
                <span className="font-mono text-emerald-400">{roughness.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={0.05}
                max={1.0}
                step={0.02}
                value={roughness}
                onChange={(e) => setRoughness(Number(e.target.value))}
                className="w-full accent-emerald-500 cursor-pointer"
              />
            </div>

            {/* Normal Relief */}
            <div className="space-y-1">
              <div className="flex justify-between text-xs text-slate-300">
                <span>Relieve Normal / Profundidad</span>
                <span className="font-mono text-emerald-400">{relief.toFixed(2)}×</span>
              </div>
              <input
                type="range"
                min={0}
                max={3.5}
                step={0.05}
                value={relief}
                onChange={(e) => setRelief(Number(e.target.value))}
                className="w-full accent-emerald-500 cursor-pointer"
              />
            </div>

            {/* Pattern Scale */}
            <div className="space-y-1">
              <div className="flex justify-between text-xs text-slate-300">
                <span>Escala de Vetas / Repetición</span>
                <span className="font-mono text-emerald-400">{patternScale.toFixed(2)}×</span>
              </div>
              <input
                type="range"
                min={0.25}
                max={3.0}
                step={0.05}
                value={patternScale}
                onChange={(e) => setPatternScale(Number(e.target.value))}
                className="w-full accent-emerald-500 cursor-pointer"
              />
            </div>

            {/* Wetness / Gloss */}
            <div className="space-y-1">
              <div className="flex justify-between text-xs text-slate-300">
                <span>Humedad / Brillo Satinado</span>
                <span className="font-mono text-emerald-400">{wetness.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={0}
                max={1.0}
                step={0.05}
                value={wetness}
                onChange={(e) => setWetness(Number(e.target.value))}
                className="w-full accent-emerald-500 cursor-pointer"
              />
            </div>

            {/* Iridescence */}
            <div className="space-y-1">
              <div className="flex justify-between text-xs text-slate-300">
                <span>Iridiscencia / Reflejo Arcoíris</span>
                <span className="font-mono text-emerald-400">{iridescence.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={0}
                max={1.0}
                step={0.05}
                value={iridescence}
                onChange={(e) => setIridescence(Number(e.target.value))}
                className="w-full accent-emerald-500 cursor-pointer"
              />
            </div>

            {/* Emissivity */}
            <div className="space-y-1">
              <div className="flex justify-between text-xs text-slate-300">
                <span>Emisividad (Bioluminiscencia / Magma)</span>
                <span className="font-mono text-emerald-400">{emissive.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={0}
                max={3.0}
                step={0.1}
                value={emissive}
                onChange={(e) => setEmissive(Number(e.target.value))}
                className="w-full accent-emerald-500 cursor-pointer"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Modal for retweaking individual PBR maps */}
      {activeEditingMap && (
        <PBRMapEditorModal
          mapType={activeEditingMap}
          title={
            activeEditingMap === 'albedo'
              ? 'Albedo / Color Base'
              : activeEditingMap === 'normal'
              ? 'Normal Map / Relieve'
              : activeEditingMap === 'roughness'
              ? 'Mapa de Rugosidad (Roughness)'
              : 'Mapa de Desplazamiento (Height)'
          }
          sourceCanvas={
            activeEditingMap === 'albedo'
              ? canvases?.albedoCanvas || null
              : activeEditingMap === 'normal'
              ? canvases?.normalCanvas || null
              : activeEditingMap === 'roughness'
              ? canvases?.roughnessCanvas || null
              : canvases?.displacementCanvas || null
          }
          onClose={() => setActiveEditingMap(null)}
          onApply={(updatedCanvas, dataUrl) => {
            if (!canvases) return;
            const updated = { ...canvases };
            if (activeEditingMap === 'albedo') updated.albedoCanvas = updatedCanvas;
            if (activeEditingMap === 'normal') updated.normalCanvas = updatedCanvas;
            if (activeEditingMap === 'roughness') updated.roughnessCanvas = updatedCanvas;
            if (activeEditingMap === 'displacement') updated.displacementCanvas = updatedCanvas;
            setCanvases(updated);
            if (activeEditingMap) {
              setMapThumbnails((prev) => ({ ...prev, [activeEditingMap]: dataUrl }));
            }

            // Update live Three.js material with modified canvas texture
            const repeatY = previewMeshType === 'TRUNK' ? patternScale * 1.5 : patternScale;
            const newTex = new THREE.CanvasTexture(updatedCanvas);
            if (activeEditingMap === 'albedo') newTex.colorSpace = THREE.SRGBColorSpace;
            newTex.wrapS = THREE.RepeatWrapping;
            newTex.wrapT = THREE.RepeatWrapping;
            newTex.repeat.set(patternScale, repeatY);
            newTex.needsUpdate = true;

            if (currentMaterialRef.current) {
              if (activeEditingMap === 'albedo') currentMaterialRef.current.map = newTex;
              if (activeEditingMap === 'normal') currentMaterialRef.current.normalMap = newTex;
              if (activeEditingMap === 'roughness') currentMaterialRef.current.roughnessMap = newTex;
              if (activeEditingMap === 'displacement') currentMaterialRef.current.aoMap = newTex;
              currentMaterialRef.current.needsUpdate = true;
            }

            if (customPbrSet) {
              const updatedSet = { ...customPbrSet };
              if (activeEditingMap === 'albedo') updatedSet.map = newTex;
              if (activeEditingMap === 'normal') updatedSet.normalMap = newTex;
              if (activeEditingMap === 'roughness') updatedSet.roughnessMap = newTex;
              if (activeEditingMap === 'displacement') updatedSet.displacementMap = newTex;
              setCustomPbrSet(updatedSet);
              if (customPackMeta) {
                registerCustomBarkTextures(`custom_photo_${customPackMeta.id}`, updatedSet, updated);
              }
            }

            showTempNotice(`Mapa "${activeEditingMap}" actualizado en vivo`);
          }}
        />
      )}

      {/* Modal de Generación PBR desde 1 Fotografía */}
      {showPhotoPBRModal && (
        <PhotoToPBRPackModal
          target="bark"
          onClose={() => setShowPhotoPBRModal(false)}
          showTempNotice={showTempNotice}
          onMaterialCreated={async (pack) => {
            // Convertir blobs a canvases para previsualización inmediata
            const blobToCanvas = (blob: Blob): Promise<HTMLCanvasElement> => {
              return new Promise((resolve) => {
                const img = new Image();
                img.onload = () => {
                  const c = document.createElement('canvas');
                  c.width = img.width;
                  c.height = img.height;
                  const ctx = c.getContext('2d')!;
                  ctx.drawImage(img, 0, 0);
                  resolve(c);
                };
                img.src = URL.createObjectURL(blob);
              });
            };

            const [albC, normC, roughC, aoC] = await Promise.all([
              blobToCanvas(pack.albedoBlob),
              blobToCanvas(pack.normalBlob),
              blobToCanvas(pack.roughnessBlob),
              blobToCanvas(pack.aoBlob),
            ]);

            const newCanvases: BarkPBRCanvases = {
              albedoCanvas: albC,
              normalCanvas: normC,
              roughnessCanvas: roughC,
              displacementCanvas: aoC,
            };

            setCanvases(newCanvases);
            setMapThumbnails({
              albedo: albC.toDataURL(),
              normal: normC.toDataURL(),
              roughness: roughC.toDataURL(),
              displacement: aoC.toDataURL(),
            });

            // Registrar texturas en el registro global para que el árbol las use
            const customKey = `custom_photo_${pack.id}`;
            const makeTex = (c: HTMLCanvasElement, srgb = false) => {
              const t = new THREE.CanvasTexture(c);
              if (srgb) t.colorSpace = THREE.SRGBColorSpace;
              t.wrapS = THREE.RepeatWrapping;
              t.wrapT = THREE.RepeatWrapping;
              t.repeat.set(patternScale, patternScale);
              t.needsUpdate = true;
              return t;
            };

            const pbrTexSet: ProceduralTextureSet = {
              map: makeTex(albC, true),
              normalMap: makeTex(normC),
              roughnessMap: makeTex(roughC),
              displacementMap: makeTex(aoC),
            };

            registerCustomBarkTextures(customKey, pbrTexSet, newCanvases);
            setCustomPbrSet(pbrTexSet);
            setCustomPackMeta({ id: pack.id, name: pack.name });
            setSelectedBark(customKey as any);
            setEmissive(0);

            // Actualizar material 3D en vivo en el visor de estudio
            if (currentMaterialRef.current) {
              currentMaterialRef.current.color.setHex(0xffffff);
              currentMaterialRef.current.emissive.setHex(0x000000);
              currentMaterialRef.current.emissiveIntensity = 0; // Neutralizar color base para ver la foto real pura
              currentMaterialRef.current.map = pbrTexSet.map;
              currentMaterialRef.current.normalMap = pbrTexSet.normalMap;
              currentMaterialRef.current.normalScale.set(1.4 * relief, 1.4 * relief);
              currentMaterialRef.current.roughnessMap = pbrTexSet.roughnessMap;
              currentMaterialRef.current.roughness = 0.9;
              currentMaterialRef.current.aoMap = pbrTexSet.displacementMap || null;
              currentMaterialRef.current.aoMapIntensity = 1.0;
              currentMaterialRef.current.needsUpdate = true;
            }

            showTempNotice(`¡Textura PBR "${pack.name}" aplicada en tiempo real!`);
          }}
        />
      )}
    </div>
  );
};
