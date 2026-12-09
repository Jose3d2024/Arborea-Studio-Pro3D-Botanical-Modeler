import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Palette, Sparkles, Camera, Check, FolderDown, Layers } from 'lucide-react';
import { TreeParams } from '../types/botany';
import { getBarkCanvases, BarkPBRCanvases } from '../engine/proceduralTextures';
import { PhotoToPBRPackModal } from './PhotoToPBRPackModal';
import { CustomPBRMaterialPack } from '../engine/pbrTextureExtractor';

interface Props {
  params: TreeParams;
  onUpdateParam: <K extends keyof TreeParams>(key: K, value: TreeParams[K]) => void;
  showTempNotice: (msg: string) => void;
  isOpen: boolean;
  onToggleOpen: () => void;
}

export const SpeedTreeMaterialInspectorPane: React.FC<Props> = ({
  params,
  onUpdateParam,
  showTempNotice,
  isOpen,
  onToggleOpen,
}) => {
  const [activeTarget, setActiveTarget] = useState<'bark' | 'foliage'>('bark');
  const [showPhotoModal, setShowPhotoModal] = useState(false);

  // 3D Shader Ball Viewport
  const mountRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const sphereMeshRef = useRef<THREE.Mesh | null>(null);
  const materialRef = useRef<THREE.MeshStandardMaterial | null>(null);

  // Canvases
  const [canvases, setCanvases] = useState<BarkPBRCanvases | null>(null);
  const [thumbs, setThumbs] = useState<{ albedo: string; normal: string; roughness: string; ao: string }>({
    albedo: '',
    normal: '',
    roughness: '',
    ao: '',
  });

  useEffect(() => {
    const c = getBarkCanvases(params.barkType || 'birch_lenticels', 'med_512', params.colorTrunk, params.colorAccent);
    setCanvases(c);
    try {
      setThumbs({
        albedo: c.albedoCanvas.toDataURL(),
        normal: c.normalCanvas.toDataURL(),
        roughness: c.roughnessCanvas.toDataURL(),
        ao: c.displacementCanvas.toDataURL(),
      });
    } catch {
      // ignore
    }
  }, [params.barkType, params.colorTrunk, params.colorAccent]);

  // Three.js Shader Ball Init
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 260;
    const height = container.clientHeight || 150;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0c131d');
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(35, width / height, 0.1, 20);
    camera.position.set(0, 0, 3.2);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enableZoom = false;

    // Lights
    const hemi = new THREE.HemisphereLight('#ffffff', '#1e293b', 0.9);
    scene.add(hemi);

    const dir1 = new THREE.DirectionalLight('#ffffff', 2.0);
    dir1.position.set(2, 3, 3);
    scene.add(dir1);

    const dir2 = new THREE.DirectionalLight('#38bdf8', 1.0);
    dir2.position.set(-2, 1, -2);
    scene.add(dir2);

    // Shader Ball Mesh
    const mat = new THREE.MeshStandardMaterial({
      color: params.colorTrunk || '#5c3a21',
      roughness: params.barkRoughness ?? 0.8,
      metalness: 0.04,
    });
    materialRef.current = mat;

    const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.85, 48, 48), mat);
    scene.add(sphere);
    sphereMeshRef.current = sphere;

    let animId: number;
    const animate = () => {
      animId = requestAnimationFrame(animate);
      sphere.rotation.y += 0.006;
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
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', handleResize);
      renderer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Update shader ball material when textures change
  useEffect(() => {
    if (!materialRef.current || !canvases) return;
    const mat = materialRef.current;
    const makeTex = (c: HTMLCanvasElement, srgb = false) => {
      const t = new THREE.CanvasTexture(c);
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(1.5, 1.5);
      return t;
    };
    mat.map = makeTex(canvases.albedoCanvas, true);
    mat.normalMap = makeTex(canvases.normalCanvas);
    mat.roughnessMap = makeTex(canvases.roughnessCanvas);
    mat.roughness = params.barkRoughness ?? 0.85;
    mat.needsUpdate = true;
  }, [canvases, params.barkRoughness]);

  if (!isOpen) return null;

  return (
    <aside className="w-[285px] border-l border-slate-800 bg-[#0a1017] flex flex-col shrink-0 select-none z-20">
      {/* Header */}
      <div className="p-2.5 border-b border-slate-800 flex items-center justify-between bg-[#0d141e]">
        <div className="flex items-center gap-1.5">
          <Palette className="w-3.5 h-3.5 text-emerald-400" />
          <span className="text-[11px] font-bold text-white uppercase tracking-wider">
            Materiales PBR
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setActiveTarget('bark')}
            className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
              activeTarget === 'bark' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400 hover:text-white'
            }`}
          >
            🪵 Corteza
          </button>
          <button
            type="button"
            onClick={() => setActiveTarget('foliage')}
            className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
              activeTarget === 'foliage' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400 hover:text-white'
            }`}
          >
            🍃 Hojas
          </button>
        </div>
      </div>

      {/* 3D Shader Ball Viewport */}
      <div className="relative w-full h-[155px] bg-[#070c14] border-b border-slate-800 overflow-hidden">
        <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />
        <div className="absolute bottom-1.5 left-2 bg-slate-950/80 px-1.5 py-0.5 rounded border border-slate-800 text-[9px] text-emerald-300 font-mono">
          PBR Sphere Preview
        </div>
      </div>

      {/* 4 PBR Slots Visual Grid */}
      <div className="p-2.5 border-b border-slate-800 flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-bold text-slate-300 flex items-center gap-1">
            <Layers className="w-3 h-3 text-emerald-400" />
            Slots de Texturas PBR
          </span>
          <button
            type="button"
            onClick={() => setShowPhotoModal(true)}
            className="px-2 py-0.5 rounded bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-[9.5px] font-bold text-emerald-300 flex items-center gap-1 cursor-pointer transition-colors"
          >
            <Camera className="w-2.5 h-2.5" />
            📸 Desde Foto
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {/* Albedo */}
          <div className="bg-[#0f1724] border border-slate-800 rounded-lg p-1.5 flex flex-col items-center">
            <span className="text-[9px] font-bold text-emerald-400 font-mono mb-1">Color / Albedo</span>
            <div className="w-full h-14 bg-slate-950 rounded border border-slate-800 overflow-hidden">
              {thumbs.albedo && <img src={thumbs.albedo} alt="Albedo" className="w-full h-full object-cover" />}
            </div>
          </div>

          {/* Normal */}
          <div className="bg-[#0f1724] border border-slate-800 rounded-lg p-1.5 flex flex-col items-center">
            <span className="text-[9px] font-bold text-sky-400 font-mono mb-1">Normal Map</span>
            <div className="w-full h-14 bg-slate-950 rounded border border-slate-800 overflow-hidden">
              {thumbs.normal && <img src={thumbs.normal} alt="Normal" className="w-full h-full object-cover" />}
            </div>
          </div>

          {/* Roughness */}
          <div className="bg-[#0f1724] border border-slate-800 rounded-lg p-1.5 flex flex-col items-center">
            <span className="text-[9px] font-bold text-amber-400 font-mono mb-1">Roughness</span>
            <div className="w-full h-14 bg-slate-950 rounded border border-slate-800 overflow-hidden">
              {thumbs.roughness && <img src={thumbs.roughness} alt="Roughness" className="w-full h-full object-cover" />}
            </div>
          </div>

          {/* AO */}
          <div className="bg-[#0f1724] border border-slate-800 rounded-lg p-1.5 flex flex-col items-center">
            <span className="text-[9px] font-bold text-purple-400 font-mono mb-1">AO / Altura</span>
            <div className="w-full h-14 bg-slate-950 rounded border border-slate-800 overflow-hidden">
              {thumbs.ao && <img src={thumbs.ao} alt="AO" className="w-full h-full object-cover" />}
            </div>
          </div>
        </div>
      </div>

      {/* Material Quick Controls */}
      <div className="flex-1 overflow-y-auto studio-scroll p-3 space-y-3 text-xs">
        <div>
          <div className="flex justify-between text-slate-400 mb-1">
            <span>Rugosidad PBR</span>
            <span className="text-emerald-400 font-mono">{(params.barkRoughness ?? 0.8).toFixed(2)}</span>
          </div>
          <input
            type="range"
            min="0.1"
            max="1.0"
            step="0.05"
            value={params.barkRoughness ?? 0.8}
            onChange={(e) => onUpdateParam('barkRoughness', parseFloat(e.target.value))}
            className="w-full accent-emerald-500 cursor-pointer"
          />
        </div>

        <div>
          <div className="flex justify-between text-slate-400 mb-1">
            <span>Relieve Normal</span>
            <span className="text-sky-400 font-mono">{(params.barkNormalRelief ?? 1.0).toFixed(1)}x</span>
          </div>
          <input
            type="range"
            min="0.2"
            max="3.0"
            step="0.1"
            value={params.barkNormalRelief ?? 1.0}
            onChange={(e) => onUpdateParam('barkNormalRelief', parseFloat(e.target.value))}
            className="w-full accent-sky-500 cursor-pointer"
          />
        </div>

        <div>
          <div className="flex justify-between text-slate-400 mb-1">
            <span>Brillo / Humedad</span>
            <span className="text-amber-400 font-mono">{(params.wetnessGloss ?? 0.15).toFixed(2)}</span>
          </div>
          <input
            type="range"
            min="0.0"
            max="1.0"
            step="0.05"
            value={params.wetnessGloss ?? 0.15}
            onChange={(e) => onUpdateParam('wetnessGloss', parseFloat(e.target.value))}
            className="w-full accent-amber-500 cursor-pointer"
          />
        </div>

        <div className="pt-2 border-t border-slate-800">
          <label className="text-[10px] text-slate-400 block mb-1">Color Base del Tronco</label>
          <div className="flex items-center gap-2">
            <input
              type="color"
              value={params.colorTrunk || '#5c3a21'}
              onChange={(e) => onUpdateParam('colorTrunk', e.target.value)}
              className="w-8 h-8 rounded border border-slate-700 bg-transparent cursor-pointer"
            />
            <span className="font-mono text-slate-300 text-xs">{params.colorTrunk || '#5c3a21'}</span>
          </div>
        </div>
      </div>

      {/* Modal Photo to PBR */}
      {showPhotoModal && (
        <PhotoToPBRPackModal
          target={activeTarget}
          onClose={() => setShowPhotoModal(false)}
          showTempNotice={showTempNotice}
          onMaterialCreated={(pack) => {
            showTempNotice(`Pack PBR "${pack.name}" aplicado a la corteza`);
          }}
        />
      )}
    </aside>
  );
};
