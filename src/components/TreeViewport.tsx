import React, { useEffect, useRef, useState, useImperativeHandle, forwardRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { OBJExporter } from 'three/examples/jsm/exporters/OBJExporter.js';
import {
  TreeParams,
  QualitySettings,
  MeshStats,
  FreehandSplinePoint,
  TrimmedPruneSphere,
  IvySeedPoint,
  SculptLimbNode,
  SculptLimbKind,
  SculptControlPoint,
  ManualWoodKnot,
  ProceduralBranchNodeInfo,
  SurfaceSculptMode,
  SurfaceSculptStamp,
  LocalDetailZone,
  StudioLightingConfig,
  STUDIO_LIGHTING_PRESETS,
} from '../types/botany';
import { generateProceduralTree, buildBotanicalMaterials } from '../engine/treeGenerator';
import { generateEcosystemBaseGroup } from '../engine/ecosystemBaseGenerator';
import { ResolvedSculptLimb } from '../engine/sculptTreeBuilder';
import { bakeGlbWindWeightsOnObject } from '../engine/leafCardBaker';
import { optimizeBotanicalTree, OptimizeBotanicalOptions, OptimizationStats } from '../engine/botanicalMeshOptimizer';
import { buildOrganicDeformedVineTube } from '../engine/vineBotanyPrimitives';
import { markUserInteraction } from '../utils/real3DThumbRenderer';
import {
  getOrBuildHdriEnvironment,
  HDRI_ENVIRONMENT_META,
} from '../engine/proceduralHdriEnvironments';
import { RenderViewMode, applyRenderViewMode, bakeCanopyAOAndColorVariation, CanopyAOResult } from '../engine/canopyAOBaker';

export type CameraPreset = 'overview' | 'front' | 'crown' | 'trunk' | 'top';
export type ViewportHitPart = 'trunk' | 'canopy' | 'roots' | 'ecosystem_base';
export type FreehandToolMode =
  | 'none'
  | 'spline_draw'
  | 'trim_brush'
  | 'ivy_seed'
  | 'sculpt_trunk'
  | 'sculpt_branch'
  | 'sculpt_root'
  | 'sculpt_edit'
  | 'wood_knot'
  | 'surface_sculpt'
  | 'paint_detail';

export interface TreeViewportHandle {
  computeCanopyAO: (strength?: number, variation?: number) => CanopyAOResult | null;
  setRenderViewMode: (mode: RenderViewMode) => void;
  exportGLB: () => void;
  exportOBJ: () => void;
  captureSnapshot: () => void;
  captureThumbnail: (width?: number, height?: number) => string;
  setCameraPreset: (preset: CameraPreset) => void;
  optimizeTreeMesh: (options?: OptimizeBotanicalOptions) => Promise<OptimizationStats | null>;
}

export interface CaptureReadyInfo {
  presetId: string;
  speciesFound: boolean;
  stats: MeshStats;
  timestamp: number;
}

declare global {
  interface Window {
    __ARBOREA_CAPTURE_READY__?: boolean;
    __ARBOREA_CAPTURE_INFO__?: CaptureReadyInfo;
  }
}

interface TreeViewportProps {
  renderViewMode?: RenderViewMode;
  onRenderViewModeChange?: (mode: RenderViewMode) => void;
  params: TreeParams;
  quality: QualitySettings;
  onStatsUpdate: (stats: MeshStats) => void;
  onPartClick?: (part: ViewportHitPart) => void;
  selectedPart?: ViewportHitPart | null;
  onBackgroundClick?: () => void;
  freehandTool?: FreehandToolMode;
  trimBrushRadiusM?: number;
  onFreehandSplineChange?: (pts: FreehandSplinePoint[]) => void;
  onAddTrimSphere?: (sp: TrimmedPruneSphere) => void;
  onAddIvySeedPoint?: (pt: IvySeedPoint) => void;
  onAddWoodKnot?: (knot: ManualWoodKnot) => void;
  onRemoveWoodKnot?: (knotId: string) => void;
  selectedSculptLimbId?: string | null;
  sculptFocusActiveLimbOnly?: boolean;
  sculptBrushRadius?: number;
  onAddSculptLimb?: (limb: SculptLimbNode) => void;
  onSelectSculptLimb?: (limbId: string | null) => void;
  onUpdateSculptLimbPoint?: (
    limbId: string,
    pointIndex: number,
    pos: SculptControlPoint,
    isFinal: boolean
  ) => void;
  isCanvasBlank?: boolean;
  cacheVersion?: number;
  captureMode?: boolean;
  requestedSpeciesFound?: boolean;
  onDropShader?: (
    hitPart: ViewportHitPart | null,
    shaderKind: string,
    shaderId: string
  ) => void;
  selectedProceduralBranchId?: string | null;
  proceduralBranchPickMode?: boolean;
  onSelectProceduralBranch?: (nodeId: string | null) => void;
  onProceduralBranchNodesReady?: (nodes: ProceduralBranchNodeInfo[]) => void;
  surfaceSculptMode?: SurfaceSculptMode;
  surfaceSculptRadius?: number;
  surfaceSculptFalloff?: number;
  surfaceSculptStrength?: number;
  onAddSurfaceSculptStamp?: (stamp: SurfaceSculptStamp) => void;
  onAddLocalDetailZone?: (zone: LocalDetailZone) => void;
}

const _targetCamPos = new THREE.Vector3();
const _targetLookAt = new THREE.Vector3();

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.05, size / 2, size / 2, size * 0.48);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.68)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.25)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a Studio Compass Rose & Metric Polar Grid on HTML5 Canvas
 */
function createCompassRoseTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;
  const maxR = size * 0.46;

  ctx.clearRect(0, 0, size, size);

  // Concentric distance rings (2m, 4m, 6m, 8m)
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
  ctx.lineWidth = 2;
  for (let r = 1; r <= 4; r++) {
    const rad = (r / 4) * maxR;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Degree ticks around outer compass ring
  for (let deg = 0; deg < 360; deg += 15) {
    const ang = (deg * Math.PI) / 180;
    const isMajor = deg % 90 === 0;
    const isMed = deg % 45 === 0;
    const rIn = maxR * (isMajor ? 0.91 : isMed ? 0.94 : 0.965);
    ctx.strokeStyle = isMajor ? 'rgba(52, 211, 153, 0.75)' : 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = isMajor ? 3 : 1.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * rIn, cy + Math.sin(ang) * rIn);
    ctx.lineTo(cx + Math.cos(ang) * maxR, cy + Math.sin(ang) * maxR);
    ctx.stroke();
  }

  // Crosshair axes
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(cx - maxR, cy);
  ctx.lineTo(cx + maxR, cy);
  ctx.moveTo(cx, cy - maxR);
  ctx.lineTo(cx, cy + maxR);
  ctx.stroke();

  // Cardinal Labels (N, S, E, O)
  ctx.font = 'bold 34px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.fillStyle = '#34d399';
  ctx.fillText('N', cx, cy - maxR - 24);
  ctx.fillStyle = 'rgba(226, 232, 240, 0.65)';
  ctx.fillText('S', cx, cy + maxR + 24);
  ctx.fillText('E', cx + maxR + 24, cy);
  ctx.fillText('O', cx - maxR - 24, cy);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createHumanScaleReference(): THREE.Group {
  const refGroup = new THREE.Group();
  refGroup.name = 'HumanScaleReference_1_8m';
  const mat = new THREE.MeshStandardMaterial({
    color: '#38bdf8',
    roughness: 0.4,
    metalness: 0.2,
    transparent: true,
    opacity: 0.78,
  });

  const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.88, 10), mat);
  legs.position.y = 0.44;
  refGroup.add(legs);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.12, 0.62, 10), mat);
  torso.position.y = 1.19;
  refGroup.add(torso);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), mat);
  head.position.y = 1.66;
  refGroup.add(head);

  const baseRing = new THREE.Mesh(
    new THREE.RingGeometry(0.28, 0.32, 24),
    new THREE.MeshBasicMaterial({ color: '#38bdf8', side: THREE.DoubleSide })
  );
  baseRing.rotation.x = -Math.PI / 2;
  baseRing.position.y = 0.02;
  refGroup.add(baseRing);

  refGroup.position.set(2.6, 0, 0.6);
  return refGroup;
}

export function createProceduralBotanicalEnvironment(
  renderer: THREE.WebGLRenderer,
  skyHex = '#9ec5e8',
  groundHex = '#5c6642',
  sunHex = '#fff3db'
): THREE.Texture {
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  pmremGenerator.compileEquirectangularShader();

  const envScene = new THREE.Scene();

  const skyUpper = new THREE.Mesh(
    new THREE.SphereGeometry(60, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.5),
    new THREE.MeshBasicMaterial({ color: skyHex, side: THREE.BackSide })
  );
  const groundLower = new THREE.Mesh(
    new THREE.SphereGeometry(60, 32, 16, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5),
    new THREE.MeshBasicMaterial({ color: groundHex, side: THREE.BackSide })
  );
  const sunDisc = new THREE.Mesh(
    new THREE.SphereGeometry(4.5, 16, 16),
    new THREE.MeshBasicMaterial({ color: sunHex })
  );
  sunDisc.position.set(30, 34, 30);

  envScene.add(skyUpper);
  envScene.add(groundLower);
  envScene.add(sunDisc);

  const renderTarget = pmremGenerator.fromScene(envScene, 0.04);

  skyUpper.geometry.dispose();
  (skyUpper.material as THREE.Material).dispose();
  groundLower.geometry.dispose();
  (groundLower.material as THREE.Material).dispose();
  sunDisc.geometry.dispose();
  (sunDisc.material as THREE.Material).dispose();
  pmremGenerator.dispose();

  return renderTarget.texture;
}

export const TreeViewport = forwardRef<TreeViewportHandle, TreeViewportProps>(
  (
    {
      params,
      quality,
      renderViewMode = 'standard',
      onRenderViewModeChange,
      onStatsUpdate,
      onPartClick,
      selectedPart,
      onBackgroundClick,
      freehandTool = 'none',
      trimBrushRadiusM = 0.85,
      onFreehandSplineChange,
      onAddTrimSphere,
      onAddIvySeedPoint,
      onAddWoodKnot,
      onRemoveWoodKnot,
      selectedSculptLimbId = null,
      sculptFocusActiveLimbOnly = true,
      sculptBrushRadius = 0.24,
      onAddSculptLimb,
      onSelectSculptLimb,
      onUpdateSculptLimbPoint,
      isCanvasBlank = false,
      cacheVersion = 0,
      captureMode = false,
      requestedSpeciesFound = true,
      onDropShader,
      selectedProceduralBranchId = null,
      proceduralBranchPickMode = false,
      onSelectProceduralBranch,
      onProceduralBranchNodesReady,
      surfaceSculptMode = 'add',
      surfaceSculptRadius = 0.28,
      surfaceSculptFalloff = 0.55,
      surfaceSculptStrength = 0.45,
      onAddSurfaceSculptStamp,
      onAddLocalDetailZone,
    },
    ref
  ) => {
    const mountRef = useRef<HTMLDivElement>(null);
    const captureModeRef = useRef(captureMode);
    captureModeRef.current = captureMode;
    const requestedSpeciesFoundRef = useRef(requestedSpeciesFound);
    requestedSpeciesFoundRef.current = requestedSpeciesFound;
    const meshForceGizmoRef = useRef<THREE.Group | null>(null);
    const branchHighlightGizmoRef = useRef<THREE.Group | null>(null);
    const brushRingGizmoRef = useRef<THREE.Group | null>(null);
    const lastSurfaceStampMsRef = useRef<number>(0);
    const lastSculptHitPosRef = useRef<THREE.Vector3 | null>(null);
    const proceduralBranchPickModeRef = useRef(proceduralBranchPickMode);
    proceduralBranchPickModeRef.current = proceduralBranchPickMode;
    const onSelectProceduralBranchRef = useRef(onSelectProceduralBranch);
    onSelectProceduralBranchRef.current = onSelectProceduralBranch;
    const onProceduralBranchNodesReadyRef = useRef(onProceduralBranchNodesReady);
    onProceduralBranchNodesReadyRef.current = onProceduralBranchNodesReady;
    const freehandCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const isDrawingFreehandRef = useRef<boolean>(false);
    const drawnScreenPtsRef = useRef<{ x: number; y: number }[]>([]);
    const lastTrimEmitTimeRef = useRef<number>(0);
    const lastSculptEmitMsRef = useRef<number>(0);
    const [isSpaceOrbiting, setIsSpaceOrbiting] = useState(false);
    const [isRightMouseOrbiting, setIsRightMouseOrbiting] = useState(false);
    const isRightMouseOrbitingRef = useRef(false);
    const lastRightMousePosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
    const isPanningRef = useRef(false);
    const lastPanMousePosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
    const [isDraggingNode, setIsDraggingNode] = useState(false);
    const redrawOverlayRef = useRef<(() => void) | null>(null);
    const lockedPlaneRef = useRef<THREE.Plane | null>(null);
    const activeBranchSnapRef = useRef<{
      limb: ResolvedSculptLimb;
      t: number;
      worldPos: THREE.Vector3;
      screenPos: { x: number; y: number };
      radiusAtT: number;
    } | null>(null);
    const hoverSnapRef = useRef<{
      limb: ResolvedSculptLimb;
      t: number;
      worldPos: THREE.Vector3;
      screenPos: { x: number; y: number };
      radiusAtT: number;
    } | null>(null);
    const hoverEditNodeRef = useRef<{ limbId: string; pointIdx: number } | null>(null);
    const draggingEditNodeRef = useRef<{
      limbId: string;
      pointIdx: number;
      plane: THREE.Plane;
      rawOffset: THREE.Vector3;
      previewScreenPos?: { x: number; y: number };
    } | null>(null);
    const onPartClickRef = useRef(onPartClick);
    onPartClickRef.current = onPartClick;
    const onBackgroundClickRef = useRef(onBackgroundClick);
    onBackgroundClickRef.current = onBackgroundClick;
    const selectedPartRef = useRef(selectedPart);
    selectedPartRef.current = selectedPart;

    const sceneRef = useRef<THREE.Scene | null>(null);
    const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
    const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
    const controlsRef = useRef<OrbitControls | null>(null);
    const defaultRoomEnvTexRef = useRef<THREE.Texture | null>(null);
    const lastEnvPresetRef = useRef<string>('');
    const hemiLightRef = useRef<THREE.HemisphereLight | null>(null);
    const rimLightRef = useRef<THREE.DirectionalLight | null>(null);
    const treeGroupRef = useRef<THREE.Group | null>(null);
    const liveStrokeGroupRef = useRef<THREE.Group | null>(null);
    const selectionOutlineGroupRef = useRef<THREE.Group | null>(null);
    const dirLightRef = useRef<THREE.DirectionalLight | null>(null);
    const gridGroupRef = useRef<THREE.Group | null>(null);
    const ecosystemBaseGroupRef = useRef<THREE.Group | null>(null);
    const contactShadowRef = useRef<THREE.Mesh | null>(null);
    const floorShadowCatcherRef = useRef<THREE.Mesh | null>(null);
    const gridHelperRef = useRef<THREE.GridHelper | null>(null);
    const compassGroupRef = useRef<THREE.Group | null>(null);
    const sunIndicatorRef = useRef<THREE.Mesh | null>(null);
    const sunRayLineRef = useRef<THREE.Line | null>(null);
    const dimensionsGroupRef = useRef<THREE.Group | null>(null);
    const scaleRefGroup = useRef<THREE.Group | null>(null);
    const windUniformRef = useRef<{ value: number }>({ value: 0 });
    const camTransitionActiveRef = useRef<boolean>(false);
    const needsRenderRef = useRef<boolean>(true);
    const hasBuiltOnceRef = useRef<boolean>(false);
    const lastBuiltPresetRef = useRef<string>('');
    const prevTreeParamsRef = useRef<TreeParams | null>(null);
    const lastCacheVersionRef = useRef<number>(0);
    const lastEcoDimRef = useRef<{ h: number; d: number; preset: string; engine: string }>({
      h: 0,
      d: 0,
      preset: '',
      engine: '',
    });
    const [ecoMetricsVersion, setEcoMetricsVersion] = useState(0);

  const renderViewModeRef = useRef<RenderViewMode>(renderViewMode);
  renderViewModeRef.current = renderViewMode;

  useEffect(() => {
    renderViewModeRef.current = renderViewMode;
    if (treeGroupRef.current) {
      applyRenderViewMode(treeGroupRef.current, renderViewMode);
      needsRenderRef.current = true;
      if (rendererRef.current && sceneRef.current && cameraRef.current) {
        rendererRef.current.render(sceneRef.current, cameraRef.current);
      }
    }
  }, [renderViewMode]);

    const requestViewportRender = () => {
      needsRenderRef.current = true;
    };

    const paramsRef = useRef(params);
    paramsRef.current = params;
    const qualityRef = useRef(quality);
    qualityRef.current = quality;

    const lastFramedPresetRef = useRef<string>('');
    const treeBoundsRef = useRef<{
      height: number;
      radius: number;
      centerY: number;
      centerX?: number;
      centerZ?: number;
    }>({
      height: 6,
      radius: 3,
      centerY: 3,
    });

    const computeIdealCameraFrame = (preset: CameraPreset) => {
      const bounds = treeBoundsRef.current;
      const height = Number.isFinite(bounds.height) && bounds.height > 0 ? bounds.height : 4.5;
      const radius = Number.isFinite(bounds.radius) && bounds.radius > 0 ? bounds.radius : 2.2;
      const centerX = Number.isFinite(bounds.centerX) ? (bounds.centerX as number) : 0;
      const centerY = Number.isFinite(bounds.centerY) ? bounds.centerY : height * 0.48;
      const centerZ = Number.isFinite(bounds.centerZ) ? (bounds.centerZ as number) : 0;
      const cam = cameraRef.current;
      const vFovRad = THREE.MathUtils.degToRad(cam?.fov || 42);
      const aspect = Math.max(0.5, cam?.aspect || 1.35);
      const hFovRad = 2 * Math.atan(Math.tan(vFovRad * 0.5) * aspect);

      const requiredVertDist = (Math.max(height * 1.28, 3.2) * 0.5) / Math.tan(vFovRad * 0.5);
      const requiredHorizDist = (Math.max(radius * 2.5, 3.2) * 0.5) / Math.tan(hFovRad * 0.5);
      const dist = Math.max(requiredVertDist, requiredHorizDist);

      if (preset === 'overview') {
        _targetCamPos.set(centerX + dist * 0.68, centerY + height * 0.12, centerZ + dist * 0.86);
        _targetLookAt.set(centerX, centerY * 0.94, centerZ);
      } else if (preset === 'front') {
        _targetCamPos.set(centerX, centerY, centerZ + dist * 1.08);
        _targetLookAt.set(centerX, centerY * 0.96, centerZ);
      } else if (preset === 'crown') {
        _targetCamPos.set(centerX + dist * 0.42, height * 0.72, centerZ + dist * 0.48);
        _targetLookAt.set(centerX, height * 0.65, centerZ);
      } else if (preset === 'trunk') {
        _targetCamPos.set(centerX + dist * 0.35, height * 0.24, centerZ + dist * 0.42);
        _targetLookAt.set(centerX, height * 0.2, centerZ);
      } else if (preset === 'top') {
        _targetCamPos.set(centerX + 0.05, dist * 1.32 + height * 0.5, centerZ + 0.05);
        _targetLookAt.set(centerX, centerY * 0.5, centerZ);
      }
      camTransitionActiveRef.current = true;
      needsRenderRef.current = true;
    };

    useImperativeHandle(ref, () => ({
      computeCanopyAO: (strength = 0.85, variation = 0.12) => {
        if (!treeGroupRef.current) return null;
        const res = bakeCanopyAOAndColorVariation(treeGroupRef.current, {
          aoStrength: strength,
          colorVariation: variation,
          seed: paramsRef.current.seed,
        });
        needsRenderRef.current = true;
        return res;
      },
      setRenderViewMode: (mode: RenderViewMode) => {
        renderViewModeRef.current = mode;
        if (!treeGroupRef.current) return;
        applyRenderViewMode(treeGroupRef.current, mode);
        needsRenderRef.current = true;
        if (rendererRef.current && sceneRef.current && cameraRef.current) {
          rendererRef.current.render(sceneRef.current, cameraRef.current);
        }
      },
      exportGLB: () => {
        if (!treeGroupRef.current) return;
        const exporter = new GLTFExporter();
        let exportRoot: THREE.Object3D = treeGroupRef.current;
        if (
          qualityRef.current.includeBaseInExport &&
          qualityRef.current.showGroundDisk &&
          ecosystemBaseGroupRef.current
        ) {
          const combined = new THREE.Group();
          combined.name = `Arborea_WithEcosystem_${paramsRef.current.presetId}`;
          combined.add(treeGroupRef.current.clone());
          combined.add(ecosystemBaseGroupRef.current.clone());
          exportRoot = combined;
        }
        const bakeCfg = paramsRef.current.leafCardBake;
        if (bakeCfg?.exportGlbWindWeights ?? true) {
          if (exportRoot === treeGroupRef.current) {
            exportRoot = treeGroupRef.current.clone();
          }
          bakeGlbWindWeightsOnObject(
            exportRoot,
            bakeCfg?.windWeightChannel ?? 'custom_attr'
          );
        }
        exporter.parse(
          exportRoot,
          (gltf) => {
            const blob =
              gltf instanceof ArrayBuffer
                ? new Blob([gltf], { type: 'application/octet-stream' })
                : new Blob([JSON.stringify(gltf)], { type: 'application/json' });
            const link = document.createElement('a');
            link.href = URL.createObjectURL(blob);
            link.download = `arborea_${paramsRef.current.presetId}_${paramsRef.current.seed}.glb`;
            link.click();
            URL.revokeObjectURL(link.href);
          },
          (err) => console.error('GLB Export Error:', err),
          { binary: true }
        );
      },
      exportOBJ: () => {
        if (!treeGroupRef.current) return;
        const exporter = new OBJExporter();
        let exportRoot: THREE.Object3D = treeGroupRef.current;
        if (
          qualityRef.current.includeBaseInExport &&
          qualityRef.current.showGroundDisk &&
          ecosystemBaseGroupRef.current
        ) {
          const combined = new THREE.Group();
          combined.add(treeGroupRef.current.clone());
          combined.add(ecosystemBaseGroupRef.current.clone());
          exportRoot = combined;
        }
        const objText = exporter.parse(exportRoot);
        const blob = new Blob([objText], { type: 'text/plain' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = `arborea_${paramsRef.current.presetId}_${paramsRef.current.seed}.obj`;
        link.click();
        URL.revokeObjectURL(link.href);
      },
      captureSnapshot: () => {
        if (!rendererRef.current || !sceneRef.current || !cameraRef.current) return;
        rendererRef.current.render(sceneRef.current, cameraRef.current);
        const dataUrl = rendererRef.current.domElement.toDataURL('image/png');
        const link = document.createElement('a');
        link.href = dataUrl;
        link.download = `arborea_${paramsRef.current.presetId}_${paramsRef.current.seed}.png`;
        link.click();
      },
      captureThumbnail: (width = 280, height = 190) => {
        if (!rendererRef.current || !sceneRef.current || !cameraRef.current) return '';
        rendererRef.current.render(sceneRef.current, cameraRef.current);
        const srcCanvas = rendererRef.current.domElement;
        const thumbCanvas = document.createElement('canvas');
        thumbCanvas.width = width;
        thumbCanvas.height = height;
        const ctx = thumbCanvas.getContext('2d');
        if (!ctx) return '';

        const srcW = Math.max(1, srcCanvas.width);
        const srcH = Math.max(1, srcCanvas.height);
        const targetAspect = width / height;
        const srcAspect = srcW / srcH;

        let sx = 0;
        let sy = 0;
        let sw = srcW;
        let sh = srcH;

        if (srcAspect > targetAspect) {
          sw = srcH * targetAspect;
          sx = (srcW - sw) * 0.5;
        } else {
          sh = srcW / targetAspect;
          sy = (srcH - sh) * 0.5;
        }

        ctx.drawImage(srcCanvas, sx, sy, sw, sh, 0, 0, width, height);
        return thumbCanvas.toDataURL('image/jpeg', 0.88);
      },
      optimizeTreeMesh: async (options?: OptimizeBotanicalOptions): Promise<OptimizationStats | null> => {
        if (!treeGroupRef.current) return null;
        try {
          const res = await optimizeBotanicalTree(treeGroupRef.current, options);
          needsRenderRef.current = true;
          let totalVerts = 0;
          let totalTris = 0;
          let foliageTris = 0;
          let branchesCount = 0;
          let leavesCount = 0;
          treeGroupRef.current.traverse((child) => {
            if (child instanceof THREE.Mesh && child.geometry) {
              const pos = child.geometry.getAttribute('position');
              const idx = child.geometry.getIndex();
              if (pos) {
                totalVerts += pos.count;
                const tris = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
                totalTris += tris;
                const n = child.name.toLowerCase();
                if (n.includes('foliage') || n.includes('leaf') || n.includes('canopy')) {
                  foliageTris += tris;
                  leavesCount += Math.max(1, Math.floor(tris / 2));
                } else if (n.includes('trunk') || n.includes('branch')) {
                  branchesCount++;
                }
              }
            }
          });
          onStatsUpdate({
            triangles: totalTris,
            vertices: totalVerts,
            foliageTriangles: foliageTris,
            trunkTriangles: Math.max(0, totalTris - foliageTris),
            crownDiameterM: 0,
            treeHeightM: 0,
            drawCalls: 1,
            generationTimeMs: res.stats.durationMs,
          });
          return res.stats;
        } catch (err) {
          console.error('[TreeViewport] Error optimizing tree mesh:', err);
          return null;
        }
      },
      setCameraPreset: (preset: CameraPreset) => {
        computeIdealCameraFrame(preset);
      },
    }));

    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      const isSoftwareGl = (() => {
        const gl = document.createElement('canvas').getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      })();

      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#0c131d');
      scene.fog = new THREE.FogExp2('#0c131d', 0.014);
      sceneRef.current = scene;

      const camera = new THREE.PerspectiveCamera(
        42,
        container.clientWidth / Math.max(1, container.clientHeight),
        0.1,
        180
      );
      camera.position.set(8.8, 5.4, 10.2);
      cameraRef.current = camera;

      const renderer = new THREE.WebGLRenderer({
        antialias: captureModeRef.current ? true : !isSoftwareGl,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: captureModeRef.current,
      });
      renderer.setSize(container.clientWidth, container.clientHeight);
      renderer.setPixelRatio(
        captureModeRef.current
          ? Math.min(window.devicePixelRatio || 1, 2)
          : isSoftwareGl
          ? 1
          : Math.min(window.devicePixelRatio, 1.5)
      );
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      renderer.shadowMap.enabled = qualityRef.current.shadowsEnabled ?? true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      container.appendChild(renderer.domElement);
      rendererRef.current = renderer;

      const defaultProceduralEnvTex = createProceduralBotanicalEnvironment(
        renderer,
        '#9ec5e8',
        '#5c6642',
        '#fff3db'
      );
      scene.environment = defaultProceduralEnvTex;
      scene.environmentIntensity = 0.95;
      defaultRoomEnvTexRef.current = defaultProceduralEnvTex;
      lastEnvPresetRef.current = 'studio_day';

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.06;
      controls.maxPolarAngle = Math.PI * 0.52;
      controls.minDistance = 1.2;
      controls.maxDistance = 52;
      controls.target.set(0, 2.8, 0);
      controls.screenSpacePanning = true;
      controls.enablePan = true;
      controls.panSpeed = 1.0;
      controls.mouseButtons = {
        LEFT: THREE.MOUSE.ROTATE,
        MIDDLE: THREE.MOUSE.PAN,
        RIGHT: THREE.MOUSE.PAN,
      };
      controls.addEventListener('change', requestViewportRender);
      controls.addEventListener('start', () => {
        camTransitionActiveRef.current = false;
        markUserInteraction();
        requestViewportRender();
      });
      controls.addEventListener('change', () => {
        redrawOverlayRef.current?.();
      });
      controlsRef.current = controls;

      const preventContextMenu = (ev: MouseEvent) => ev.preventDefault();
      renderer.domElement.addEventListener('contextmenu', preventContextMenu);

      // 3-Point Botanical Lighting: Bounce Fill + Warm Sun + Translucency Rim
      const hemiLight = new THREE.HemisphereLight('#cfe6ff', '#6e6448', 1.15);
      scene.add(hemiLight);
      hemiLightRef.current = hemiLight;

      const dirLight = new THREE.DirectionalLight('#fff3db', 2.4);
      dirLight.position.set(9, 14, 10);
      dirLight.target.position.set(0, 1.0, 0);
      scene.add(dirLight.target);
      dirLight.castShadow = qualityRef.current.shadowsEnabled ?? true;
      dirLight.shadow.mapSize.set(2048, 2048);
      dirLight.shadow.camera.left = -9.5;
      dirLight.shadow.camera.right = 9.5;
      dirLight.shadow.camera.top = 11.5;
      dirLight.shadow.camera.bottom = -9.5;
      dirLight.shadow.camera.near = 0.5;
      dirLight.shadow.camera.far = 48;
      dirLight.shadow.bias = -0.0004;
      dirLight.shadow.normalBias = 0.03;
      dirLight.shadow.radius = 2.0;
      dirLight.shadow.intensity = qualityRef.current.shadowIntensity ?? 0.88;
      scene.add(dirLight);
      dirLightRef.current = dirLight;

      const rimLight = new THREE.DirectionalLight('#b8dcff', 0.75);
      rimLight.position.set(-9, 10, -10);
      scene.add(rimLight);
      rimLightRef.current = rimLight;

      // Ground Ecosystem Base Container & Grid Group
      const gridGroup = new THREE.Group();
      const ecosystemBaseHolder = new THREE.Group();
      ecosystemBaseHolder.name = 'EcosystemBaseHolder';
      gridGroup.add(ecosystemBaseHolder);
      ecosystemBaseGroupRef.current = ecosystemBaseHolder;

      const grid = new THREE.GridHelper(16, 16, '#1e293b', '#172030');
      grid.position.y = 0.025;
      gridGroup.add(grid);
      gridHelperRef.current = grid;

      // Studio Floor Real-Time Shadow Catcher (catches tree shadows extending beyond the terrain island onto the floor grid)
      const floorShadowCatcher = new THREE.Mesh(
        new THREE.CircleGeometry(18, 64),
        new THREE.ShadowMaterial({
          color: '#020617',
          opacity: 0.52 * (qualityRef.current.shadowIntensity ?? 0.88),
          transparent: true,
          depthWrite: false,
        })
      );
      floorShadowCatcher.rotation.x = -Math.PI / 2;
      floorShadowCatcher.position.y = 0.004;
      floorShadowCatcher.receiveShadow = true;
      floorShadowCatcher.visible = qualityRef.current.shadowsEnabled ?? true;
      gridGroup.add(floorShadowCatcher);
      floorShadowCatcherRef.current = floorShadowCatcher;

      const contactShadowTex = createContactShadowTexture();
      const contactShadowPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(2.2, 2.2),
        new THREE.MeshBasicMaterial({
          map: contactShadowTex,
          transparent: true,
          depthWrite: false,
          opacity: 0.16,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        })
      );
      contactShadowPlane.rotation.x = -Math.PI / 2;
      contactShadowPlane.position.y = 0.002;
      gridGroup.add(contactShadowPlane);
      contactShadowRef.current = contactShadowPlane;
      scene.add(gridGroup);
      gridGroupRef.current = gridGroup;

      // Studio Compass Rose & Solar Path Group
      const compassGroup = new THREE.Group();
      const compassTex = createCompassRoseTexture(Math.min(4, renderer.capabilities.getMaxAnisotropy()));
      const compassPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(17.5, 17.5),
        new THREE.MeshBasicMaterial({
          map: compassTex,
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        })
      );
      compassPlane.rotation.x = -Math.PI / 2;
      compassPlane.position.y = 0.02;
      compassGroup.add(compassPlane);

      // Sun Indicator Orb & Ray Line
      const sunOrb = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 16, 12),
        new THREE.MeshBasicMaterial({ color: '#fde047' })
      );
      compassGroup.add(sunOrb);
      sunIndicatorRef.current = sunOrb;

      const rayGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(5, 8, 5),
      ]);
      const rayLine = new THREE.Line(
        rayGeo,
        new THREE.LineDashedMaterial({
          color: '#facc15',
          dashSize: 0.35,
          gapSize: 0.2,
          transparent: true,
          opacity: 0.45,
        })
      );
      rayLine.computeLineDistances();
      compassGroup.add(rayLine);
      sunRayLineRef.current = rayLine;

      scene.add(compassGroup);
      compassGroupRef.current = compassGroup;

      // 3D Architectural Dimensions Guide Group (Crown Ring + Height Pole)
      const dimGroup = new THREE.Group();
      dimGroup.visible = false;
      scene.add(dimGroup);
      dimensionsGroupRef.current = dimGroup;

      // 1.80m Human Scale Reference
      const humanScale = createHumanScaleReference();
      humanScale.visible = qualityRef.current.showScaleRef;
      scene.add(humanScale);
      scaleRefGroup.current = humanScale;

      const startTimeMs = performance.now();
      let lastTimeMs = startTimeMs;
      let frameId = 0;

      function afterDraw(cb: () => void) {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      }

      function tick() {
        const nowMs = performance.now();
        if (typeof document !== 'undefined' && document.hidden && !captureModeRef.current) {
          lastTimeMs = nowMs;
          if (isSoftwareGl) {
            afterDraw(tick);
          } else {
            frameId = requestAnimationFrame(tick);
          }
          return;
        }
        const dt = Math.min(0.1, Math.max(0, (nowMs - lastTimeMs) / 1000));
        const elapsed = (nowMs - startTimeMs) / 1000;
        lastTimeMs = nowMs;

        if (
          paramsRef.current.windEnabled ||
          paramsRef.current.tonalMode === 'bioluminescent_abyss'
        ) {
          windUniformRef.current.value = elapsed;
        }

        if (qualityRef.current.autoRotate && treeGroupRef.current) {
          treeGroupRef.current.rotation.y += dt * 0.35;
        }

        if (
          !Number.isFinite(camera.position.x) ||
          !Number.isFinite(camera.position.y) ||
          !Number.isFinite(camera.position.z)
        ) {
          camera.position.set(8.8, 5.4, 10.2);
        }
        if (
          !Number.isFinite(controls.target.x) ||
          !Number.isFinite(controls.target.y) ||
          !Number.isFinite(controls.target.z)
        ) {
          controls.target.set(0, 2.2, 0);
        }

        if (
          camTransitionActiveRef.current &&
          Number.isFinite(_targetCamPos.x) &&
          Number.isFinite(_targetLookAt.y)
        ) {
          camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetCamPos.x, 6, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetCamPos.y, 6, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetCamPos.z, 6, dt);

          controls.target.x = THREE.MathUtils.damp(controls.target.x, _targetLookAt.x, 6, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetLookAt.y, 6, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, _targetLookAt.z, 6, dt);

          if (camera.position.distanceToSquared(_targetCamPos) < 0.01) {
            camTransitionActiveRef.current = false;
          }
        }

        const continuousAnim = Boolean(
          paramsRef.current.windEnabled ||
            paramsRef.current.tonalMode === 'bioluminescent_abyss' ||
            qualityRef.current.autoRotate ||
            camTransitionActiveRef.current
        );
        if (continuousAnim) {
          needsRenderRef.current = true;
        }

        controls.update();
        if (needsRenderRef.current) {
          needsRenderRef.current = false;
          renderer.render(scene, camera);
        }

        if (isSoftwareGl) {
          afterDraw(tick);
        } else {
          frameId = requestAnimationFrame(tick);
        }
      }

      tick();

      const handleResize = () => {
        if (!container || !renderer || !camera) return;
        const w = Math.max(1, container.clientWidth);
        const h = Math.max(1, container.clientHeight);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        if (captureModeRef.current && treeGroupRef.current && controlsRef.current) {
          computeIdealCameraFrame('overview');
          camera.position.copy(_targetCamPos);
          controlsRef.current.target.copy(_targetLookAt);
          controlsRef.current.update();
          camTransitionActiveRef.current = false;
        }
        requestViewportRender();
      };
      window.addEventListener('resize', handleResize);
      const resizeObserver = new ResizeObserver(() => handleResize());
      resizeObserver.observe(container);

      const raycaster = new THREE.Raycaster();
      const pointerNdc = new THREE.Vector2();
      let pointerDownX = 0;
      let pointerDownY = 0;

      const handlePointerDown = (e: PointerEvent) => {
        if (e.button !== 0) return;
        pointerDownX = e.clientX;
        pointerDownY = e.clientY;
      };

      const handlePointerUp = (e: PointerEvent) => {
        if (e.button !== 0 || !onPartClickRef.current) return;
        const dx = e.clientX - pointerDownX;
        const dy = e.clientY - pointerDownY;
        if (dx * dx + dy * dy > 25) return; // Ignore orbit/pan drags

        const rect = renderer.domElement.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointerNdc, camera);

        const targets: THREE.Object3D[] = [];
        if (treeGroupRef.current) targets.push(treeGroupRef.current);
        if (ecosystemBaseGroupRef.current && ecosystemBaseGroupRef.current.visible) {
          targets.push(ecosystemBaseGroupRef.current);
        }
        if (targets.length === 0) return;

        const hits = raycaster.intersectObjects(targets, true);
        if (hits.length === 0) {
          onBackgroundClickRef.current?.();
          return;
        }

        const hit = hits[0];
        let isBaseHit = false;
        let cur: THREE.Object3D | null = hit.object;
        while (cur) {
          if (cur === ecosystemBaseGroupRef.current) {
            isBaseHit = true;
            break;
          }
          cur = cur.parent;
        }

        if (isBaseHit) {
          if (selectedPartRef.current !== null) {
            onBackgroundClickRef.current?.();
          } else {
            onPartClickRef.current('ecosystem_base');
          }
          return;
        }

        // SpeedTree Individual Procedural Branch Node Picking (click a branch in 3D to edit/prune it)
        if (proceduralBranchPickModeRef.current && treeGroupRef.current) {
          const nodes = (treeGroupRef.current.userData?.proceduralBranchNodes ||
            []) as ProceduralBranchNodeInfo[];
          if (nodes.length > 0) {
            const hp = hit.point;
            let bestNode: ProceduralBranchNodeInfo | null = null;
            let bestDistSq = Infinity;
            const seg = new THREE.Line3();
            const closest = new THREE.Vector3();
            for (const nd of nodes) {
              if (nd.pruned) continue;
              const p0 = new THREE.Vector3(...nd.startPos);
              const pm = new THREE.Vector3(...nd.midPos);
              const p1 = new THREE.Vector3(...nd.endPos);
              seg.set(p0, pm);
              seg.closestPointToPoint(hp, true, closest);
              const d1 = closest.distanceToSquared(hp);
              seg.set(pm, p1);
              seg.closestPointToPoint(hp, true, closest);
              const d2 = closest.distanceToSquared(hp);
              // Slight preference for actual branches (level >= 1) over main trunk when close
              const score = Math.min(d1, d2) * (nd.level === 0 ? 1.35 : 1.0);
              if (score < bestDistSq) {
                bestDistSq = score;
                bestNode = nd;
              }
            }
            if (bestNode) {
              onSelectProceduralBranchRef.current?.(bestNode.nodeId);
              return;
            }
          }
        }

        const pNow = paramsRef.current;
        const hNow = Math.max(1.5, treeBoundsRef.current.height || pNow.height || 4);
        const lowBandY = Math.max(0.45, hNow * 0.16);
        const hitName = hit.object.name || '';
        const noRootsEngine = ['moss_fungi_rock', 'aquatic_coral_algae', 'cactus', 'rosette', 'bamboo'].includes(
          pNow.engine
        );

        let detectedPart: ViewportHitPart;
        if (hitName === 'Trunk_And_Branches') {
          if (hit.point.y <= lowBandY && pNow.showRoots && !noRootsEngine) {
            detectedPart = 'roots';
          } else {
            detectedPart = 'trunk';
          }
        } else {
          const hasHangingOrBasal =
            pNow.engine === 'composed_custom' &&
            ((pNow.customElement?.hangingElement && pNow.customElement.hangingElement !== 'none') ||
              (pNow.customElement?.synthesizedBasalFoliage && pNow.customElement.synthesizedBasalFoliage !== 'none'));
          if (hit.point.y <= lowBandY && hasHangingOrBasal) {
            detectedPart = 'roots';
          } else {
            detectedPart = 'canopy';
          }
        }

        if (selectedPartRef.current === detectedPart) {
          onBackgroundClickRef.current?.();
        } else {
          onPartClickRef.current(detectedPart);
        }
      };

      renderer.domElement.addEventListener('pointerdown', handlePointerDown);
      renderer.domElement.addEventListener('pointerup', handlePointerUp);

      return () => {
        renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
        renderer.domElement.removeEventListener('pointerup', handlePointerUp);
        renderer.domElement.removeEventListener('contextmenu', preventContextMenu);
        window.removeEventListener('resize', handleResize);
        resizeObserver.disconnect();
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        controls.removeEventListener('change', requestViewportRender);
        controls.dispose();
        defaultRoomEnvTexRef.current?.dispose();
        compassTex.dispose();
        contactShadowTex.dispose();
        renderer.dispose();
        if (container.contains(renderer.domElement)) {
          container.removeChild(renderer.domElement);
        }
      };
    }, []);

    // SpeedTree v9 3D Double-Ring Surface Brush Gizmo (outer radius + inner falloff ring aligned to bark normal)
    useEffect(() => {
      const scene = sceneRef.current;
      if (!scene) return;

      const clearBrushGizmo = () => {
        if (brushRingGizmoRef.current) {
          brushRingGizmoRef.current.traverse((obj) => {
            if (obj instanceof THREE.Line || obj instanceof THREE.Mesh) {
              obj.geometry?.dispose();
              const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
              mats.forEach((m) => m?.dispose());
            }
          });
          scene.remove(brushRingGizmoRef.current);
          brushRingGizmoRef.current = null;
        }
      };

      clearBrushGizmo();

      if (freehandTool === 'surface_sculpt' || freehandTool === 'paint_detail') {
        const g = new THREE.Group();
        g.name = 'SpeedTree_SurfaceBrush_DoubleRing';
        g.visible = false;

        const colorHex =
          freehandTool === 'paint_detail'
            ? '#a855f7'
            : surfaceSculptMode === 'add'
            ? '#10b981'
            : surfaceSculptMode === 'subtract'
            ? '#f43f5e'
            : surfaceSculptMode === 'smooth'
            ? '#38bdf8'
            : '#f59e0b';

        const makeRing = (rad: number, opacity: number) => {
          const pts: THREE.Vector3[] = [];
          const segs = 40;
          for (let i = 0; i <= segs; i++) {
            const a = (i / segs) * Math.PI * 2;
            pts.push(new THREE.Vector3(Math.cos(a) * rad, Math.sin(a) * rad, 0.012));
          }
          const geo = new THREE.BufferGeometry().setFromPoints(pts);
          const mat = new THREE.LineBasicMaterial({
            color: colorHex,
            transparent: true,
            opacity,
            depthTest: false,
          });
          const line = new THREE.Line(geo, mat);
          line.renderOrder = 20;
          return line;
        };

        const outerR = Math.max(0.05, surfaceSculptRadius);
        const innerR = outerR * THREE.MathUtils.clamp(surfaceSculptFalloff, 0.15, 0.92);
        g.add(makeRing(outerR, 0.95));
        g.add(makeRing(innerR, 0.55));

        // Center normal indicator dot
        const dotGeo = new THREE.SphereGeometry(Math.max(0.014, outerR * 0.06), 10, 8);
        const dotMat = new THREE.MeshBasicMaterial({
          color: colorHex,
          depthTest: false,
          transparent: true,
          opacity: 0.9,
        });
        const dot = new THREE.Mesh(dotGeo, dotMat);
        dot.position.set(0, 0, 0.014);
        dot.renderOrder = 21;
        g.add(dot);

        scene.add(g);
        brushRingGizmoRef.current = g;
      }

      requestViewportRender();
      return () => {
        clearBrushGizmo();
      };
    }, [freehandTool, surfaceSculptMode, surfaceSculptRadius, surfaceSculptFalloff]);

    // SpeedTree Selected Procedural Branch 3D Highlight Overlay
    useEffect(() => {
      const scene = sceneRef.current;
      if (!scene) return;

      const clearHighlight = () => {
        if (branchHighlightGizmoRef.current) {
          branchHighlightGizmoRef.current.traverse((obj) => {
            if (obj instanceof THREE.Mesh || obj instanceof THREE.Line) {
              obj.geometry?.dispose();
              const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
              mats.forEach((m) => m?.dispose());
            }
          });
          scene.remove(branchHighlightGizmoRef.current);
          branchHighlightGizmoRef.current = null;
        }
      };

      clearHighlight();

      if (selectedProceduralBranchId && treeGroupRef.current) {
        const nodes = (treeGroupRef.current.userData?.proceduralBranchNodes ||
          []) as ProceduralBranchNodeInfo[];
        const target = nodes.find((n) => n.nodeId === selectedProceduralBranchId);
        if (target) {
          const g = new THREE.Group();
          g.name = 'SpeedTree_SelectedBranch_Highlight';
          const curve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(...target.startPos),
            new THREE.Vector3(...target.midPos),
            new THREE.Vector3(...target.endPos),
          ]);
          const tubeR = Math.max(0.035, target.radius * 1.18);
          const tubeGeo = new THREE.TubeGeometry(curve, 16, tubeR, 10, false);
          const tubeMat = new THREE.MeshBasicMaterial({
            color: target.pruned ? '#ef4444' : '#22d3ee',
            transparent: true,
            opacity: 0.42,
            wireframe: true,
            depthTest: false,
          });
          const tubeMesh = new THREE.Mesh(tubeGeo, tubeMat);
          tubeMesh.renderOrder = 10;
          g.add(tubeMesh);

          const sphereGeo = new THREE.SphereGeometry(Math.max(0.06, tubeR * 1.35), 12, 10);
          const sphereMat = new THREE.MeshBasicMaterial({
            color: target.pruned ? '#f87171' : '#67e8f9',
            depthTest: false,
            transparent: true,
            opacity: 0.9,
          });
          const midHandle = new THREE.Mesh(sphereGeo, sphereMat);
          midHandle.position.set(...target.midPos);
          midHandle.renderOrder = 11;
          g.add(midHandle);

          scene.add(g);
          branchHighlightGizmoRef.current = g;
        }
      }

      requestViewportRender();
      return () => {
        clearHighlight();
      };
    }, [selectedProceduralBranchId, params.branchOverrides, params.seed, params.selectiveSeeds]);

    // SpeedTree Spatial Mesh Force 3D Gizmo Preview (Sphere / Dome / Box / Wall)
    useEffect(() => {
      const scene = sceneRef.current;
      if (!scene) return;

      const clearGizmo = () => {
        if (meshForceGizmoRef.current) {
          meshForceGizmoRef.current.traverse((obj) => {
            if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments) {
              obj.geometry?.dispose();
              const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
              mats.forEach((m) => m?.dispose());
            }
          });
          scene.remove(meshForceGizmoRef.current);
          meshForceGizmoRef.current = null;
        }
      };

      clearGizmo();

      const forces = params.spatialForces;
      if (forces?.enabled && forces.meshForceEnabled && forces.meshForceShowGizmo) {
        const group = new THREE.Group();
        group.name = 'SpeedTree_MeshForce_Gizmo';
        const R = Math.max(0.4, forces.meshForceRadius);
        const colorHex =
          forces.meshForceMode === 'attract'
            ? '#10b981'
            : forces.meshForceMode === 'repel'
            ? '#f59e0b'
            : '#ef4444';

        let geom: THREE.BufferGeometry;
        if (forces.meshForceShape === 'sphere') {
          geom = new THREE.SphereGeometry(R, 24, 16);
        } else if (forces.meshForceShape === 'dome') {
          geom = new THREE.SphereGeometry(R, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.5);
        } else if (forces.meshForceShape === 'box') {
          geom = new THREE.BoxGeometry(R * 1.7, R * 1.7, R * 1.7);
        } else {
          // Vertical pruning/repel wall plane perpendicular to X
          geom = new THREE.PlaneGeometry(R * 2.6, R * 2.6);
          geom.rotateY(Math.PI * 0.5);
        }

        const fillMat = new THREE.MeshBasicMaterial({
          color: colorHex,
          transparent: true,
          opacity: 0.11,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const fillMesh = new THREE.Mesh(geom, fillMat);
        fillMesh.renderOrder = 2;
        group.add(fillMesh);

        const wireGeo = new THREE.WireframeGeometry(geom);
        const wireMat = new THREE.LineBasicMaterial({
          color: colorHex,
          transparent: true,
          opacity: 0.52,
          depthWrite: false,
        });
        const wireLines = new THREE.LineSegments(wireGeo, wireMat);
        wireLines.renderOrder = 3;
        group.add(wireLines);

        group.position.set(forces.meshForcePosX, forces.meshForcePosY, forces.meshForcePosZ);
        scene.add(group);
        meshForceGizmoRef.current = group;
      }

      requestViewportRender();
      return () => {
        clearGizmo();
      };
    }, [params.spatialForces]);

    // Effect A: Instant Visual, HDRI 360°, Lighting & Overlay Sync (< 0.1ms once cached, zero tree rebuild)
    useEffect(() => {
      const scene = sceneRef.current;
      const renderer = rendererRef.current;
      if (!scene) return;

      const shadowsOn = quality.shadowsEnabled ?? true;
      const shIntensity = THREE.MathUtils.clamp(quality.shadowIntensity ?? 0.88, 0.1, 1.0);
      const hdriId = quality.hdriEnvironment || 'none';
      const hdriMeta = HDRI_ENVIRONMENT_META[hdriId] || HDRI_ENVIRONMENT_META.none;

      if (hdriId !== 'none' && renderer) {
        const hdri = getOrBuildHdriEnvironment(renderer, hdriId);
        if (hdri) {
          scene.background = hdri.backgroundTex;
          scene.environment = hdri.envMapTex;
          scene.backgroundBlurriness = THREE.MathUtils.clamp(
            quality.hdriBlurriness ?? 0.04,
            0,
            0.75
          );
          const exp = THREE.MathUtils.clamp(quality.hdriExposure ?? 1.15, 0.35, 2.4);
          renderer.toneMappingExposure = exp;
          scene.backgroundIntensity = exp * 0.92;
          scene.environmentIntensity = shadowsOn ? exp * 0.52 : exp * 0.85;
          const rotRad = THREE.MathUtils.degToRad(quality.hdriRotationDeg ?? 0);
          scene.backgroundRotation.set(0, rotRad, 0);
          scene.environmentRotation.set(0, rotRad, 0);
        }
        if (scene.fog instanceof THREE.FogExp2) {
          scene.fog.color.set(hdriMeta.fogHex);
          scene.fog.density = hdriMeta.fogDensity;
        }
        if (hemiLightRef.current) {
          hemiLightRef.current.color.set(hdriMeta.hemiSkyHex);
          hemiLightRef.current.groundColor.set(hdriMeta.hemiGroundHex);
          hemiLightRef.current.intensity = shadowsOn ? 0.56 : 1.05;
        }
        if (dirLightRef.current) {
          dirLightRef.current.color.set(hdriMeta.sunHex);
          dirLightRef.current.intensity = shadowsOn ? 3.6 : 2.65;
        }
      } else {
        const cfg = quality.lightingConfig;
        const presetKey = cfg?.preset || 'studio_day';
        const presetInfo = STUDIO_LIGHTING_PRESETS[presetKey] || STUDIO_LIGHTING_PRESETS.studio_day;
        const useAtmosphereSky = quality.atmosphereSky !== false;
        const bgHex = useAtmosphereSky
          ? presetInfo.atmosphereBgHex
          : quality.backgroundColor || '#0c131d';
        const fogHex = useAtmosphereSky ? presetInfo.atmosphereFogHex : bgHex;
        const fogDensity = useAtmosphereSky ? presetInfo.fogDensity : 0.014;
        const bgCol = new THREE.Color(bgHex);
        scene.background = bgCol;
        scene.backgroundBlurriness = 0;
        scene.backgroundIntensity = 1.0;
        scene.environmentIntensity = shadowsOn ? 0.85 : 1.10;
        scene.backgroundRotation.set(0, 0, 0);
        scene.environmentRotation.set(0, 0, 0);

        const sunIntensity = cfg?.sunIntensity ?? 2.4;
        const fillBounce = cfg?.fillBounceIntensity ?? 1.15;
        const exposure = cfg?.exposure ?? 1.15;

        // Regenerar entorno procedural si cambia el preset lumínico
        if (renderer && (!defaultRoomEnvTexRef.current || lastEnvPresetRef.current !== presetKey)) {
          defaultRoomEnvTexRef.current?.dispose();
          const newEnv = createProceduralBotanicalEnvironment(
            renderer,
            presetInfo.skyHex,
            presetInfo.groundHex,
            presetInfo.sunHex
          );
          defaultRoomEnvTexRef.current = newEnv;
          lastEnvPresetRef.current = presetKey;
        }
        if (defaultRoomEnvTexRef.current) {
          scene.environment = defaultRoomEnvTexRef.current;
        }
        if (renderer) {
          renderer.toneMapping = THREE.ACESFilmicToneMapping;
          renderer.toneMappingExposure = exposure;
        }
        if (scene.fog instanceof THREE.FogExp2) {
          scene.fog.color.set(fogHex);
          scene.fog.density = fogDensity;
        }
        if (hemiLightRef.current) {
          hemiLightRef.current.color.set(presetInfo.skyHex);
          hemiLightRef.current.groundColor.set(presetInfo.groundHex);
          hemiLightRef.current.intensity = fillBounce;
        }
        if (dirLightRef.current) {
          dirLightRef.current.color.set(presetInfo.sunHex);
          dirLightRef.current.intensity = sunIntensity;
          dirLightRef.current.shadow.bias = -0.0004;
          dirLightRef.current.shadow.normalBias = 0.03;
        }
        if (rimLightRef.current) {
          rimLightRef.current.color.set(presetInfo.rimHex);
          rimLightRef.current.intensity = 0.75 * (sunIntensity / 2.4);
        }
      }

      if (renderer) {
        renderer.shadowMap.enabled = shadowsOn;
        renderer.shadowMap.needsUpdate = true;
      }

      if (gridHelperRef.current) {
        gridHelperRef.current.visible = quality.showGrid;
      }

      if (floorShadowCatcherRef.current) {
        floorShadowCatcherRef.current.visible = shadowsOn && !isCanvasBlank;
        const shMat = floorShadowCatcherRef.current.material;
        if (shMat instanceof THREE.ShadowMaterial) {
          shMat.opacity = 0.54 * shIntensity;
        }
      }

      const cfgL = quality.lightingConfig;
      const sunElev = cfgL?.sunElevationDeg ?? params.sunElevation ?? 48;
      const sunAzim = cfgL?.sunAzimuthDeg ?? params.sunAzimuth ?? 42;
      const elevRad = THREE.MathUtils.degToRad(sunElev);
      const azimRad = THREE.MathUtils.degToRad(sunAzim);
      const lightDist = 18;
      const sunX = Math.cos(elevRad) * Math.sin(azimRad);
      const sunY = Math.max(0.12, Math.sin(elevRad));
      const sunZ = Math.cos(elevRad) * Math.cos(azimRad);

      if (dirLightRef.current) {
        const dl = dirLightRef.current;
        dl.castShadow = shadowsOn;
        dl.shadow.intensity = shIntensity;
        const targetY = Math.max(1.0, (params.height || 5.0) * 0.45);
        dl.target.position.set(0, targetY, 0);
        dl.position.set(sunX * lightDist, sunY * lightDist + targetY * 0.35, sunZ * lightDist);
        dl.target.updateMatrixWorld();
        dl.shadow.camera.updateProjectionMatrix();
        dl.shadow.needsUpdate = true;
      }

      if (rimLightRef.current) {
        const rl = rimLightRef.current;
        const targetY = Math.max(1.0, (params.height || 5.0) * 0.45);
        rl.position.set(-sunX * lightDist, sunY * lightDist * 0.75 + targetY * 0.35, -sunZ * lightDist);
      }

      const visualDist = 8.2;
      if (sunIndicatorRef.current) {
        sunIndicatorRef.current.position.set(sunX * visualDist, sunY * visualDist, sunZ * visualDist);
      }
      if (sunRayLineRef.current) {
        sunRayLineRef.current.geometry.setFromPoints([
          new THREE.Vector3(0, 0.05, 0),
          new THREE.Vector3(sunX * visualDist, sunY * visualDist, sunZ * visualDist),
        ]);
        sunRayLineRef.current.computeLineDistances();
      }

      if (compassGroupRef.current) {
        compassGroupRef.current.visible = quality.showCompassSolar;
      }
      if (scaleRefGroup.current) {
        scaleRefGroup.current.visible = quality.showScaleRef;
      }
      if (dimensionsGroupRef.current) {
        dimensionsGroupRef.current.visible = quality.showDimensions;
      }

      requestViewportRender();
    }, [
      quality.backgroundColor,
      quality.hdriEnvironment,
      quality.hdriBlurriness,
      quality.hdriExposure,
      quality.hdriRotationDeg,
      quality.showGrid,
      quality.showCompassSolar,
      quality.shadowsEnabled,
      quality.shadowIntensity,
      quality.showScaleRef,
      quality.showDimensions,
      quality.autoRotate,
      params.sunElevation,
      params.sunAzimuth,
      params.windEnabled,
      isCanvasBlank,
      cacheVersion,
    ]);

    // Effect B: Debounced Procedural Tree Geometry Rebuild
    useEffect(() => {
      const scene = sceneRef.current;
      const renderer = rendererRef.current;
      if (!scene || !renderer) return;

      if (isCanvasBlank) {
        if (treeGroupRef.current) {
          const oldGroup = treeGroupRef.current;
          scene.remove(oldGroup);
          oldGroup.traverse((obj) => {
            if (obj instanceof THREE.Mesh) {
              obj.geometry?.dispose();
              if (Array.isArray(obj.material)) {
                obj.material.forEach((m) => m.dispose());
              } else {
                obj.material?.dispose();
              }
            }
          });
          treeGroupRef.current = null;
        }
        const clearHelperGroup = (g: THREE.Group | null) => {
          if (!g) return;
          while (g.children.length > 0) {
            const ch = g.children[0];
            g.remove(ch);
            if (ch instanceof THREE.Mesh || ch instanceof THREE.Line) {
              ch.geometry?.dispose();
              if (Array.isArray(ch.material)) {
                ch.material.forEach((m) => m.dispose());
              } else {
                ch.material?.dispose();
              }
            }
          }
        };
        clearHelperGroup(dimensionsGroupRef.current);
        clearHelperGroup(selectionOutlineGroupRef.current);
        if (contactShadowRef.current) {
          contactShadowRef.current.visible = false;
        }
        prevTreeParamsRef.current = null;
        lastBuiltPresetRef.current = '';
        onStatsUpdate({
          vertices: 0,
          triangles: 0,
          trunkTriangles: 0,
          foliageTriangles: 0,
          crownDiameterM: 0,
          treeHeightM: 0,
          drawCalls: 0,
          generationTimeMs: 0,
        });
        requestViewportRender();
        return;
      }

      // Skip unnecessary geometry rebuild when only sun angle moved & shadePruning is off
      const prev = prevTreeParamsRef.current;
      const isPresetSwitch = params.presetId !== lastBuiltPresetRef.current;
      const cacheChanged = cacheVersion !== lastCacheVersionRef.current;
      lastCacheVersionRef.current = cacheVersion;
      if (
        prev &&
        prev !== params &&
        !isPresetSwitch &&
        !cacheChanged &&
        (params.shadePruning ?? 0) <= 0.01
      ) {
        const sunOnlyChanged =
          (prev.sunElevation !== params.sunElevation || prev.sunAzimuth !== params.sunAzimuth) &&
          Object.keys({ ...prev, ...params }).every((k) => {
            if (k === 'sunElevation' || k === 'sunAzimuth') return true;
            return (prev as unknown as Record<string, unknown>)[k] ===
              (params as unknown as Record<string, unknown>)[k];
          });
        if (sunOnlyChanged) {
          prevTreeParamsRef.current = params;
          return;
        }
      }

      const rebuildTree = () => {
        window.__ARBOREA_CAPTURE_READY__ = false;
        if (mountRef.current) {
          mountRef.current.setAttribute('data-capture-ready', 'false');
        }
        prevTreeParamsRef.current = params;
        hasBuiltOnceRef.current = true;
        lastBuiltPresetRef.current = params.presetId;

        const oldGroup = treeGroupRef.current;

        const maxAniso = Math.min(4, renderer.capabilities.getMaxAnisotropy());
        const { group, stats } = generateProceduralTree(
          params,
          quality,
          windUniformRef.current,
          maxAniso
        );
        scene.add(group);
        treeGroupRef.current = group;
        bakeCanopyAOAndColorVariation(group, { aoStrength: 0.78, colorVariation: 0.12, seed: params.seed });
        if (renderViewModeRef.current && renderViewModeRef.current !== 'standard') { applyRenderViewMode(group, renderViewModeRef.current); }
        onProceduralBranchNodesReadyRef.current?.(
          (group.userData?.proceduralBranchNodes as ProceduralBranchNodeInfo[]) || []
        );

        // Clear any temporary live 3D drawing stroke now that the committed tree group is in the scene
        if (liveStrokeGroupRef.current) {
          const lg = liveStrokeGroupRef.current;
          while (lg.children.length > 0) {
            const ch = lg.children[0];
            lg.remove(ch);
            if (ch instanceof THREE.Mesh) {
              ch.geometry?.dispose();
            }
          }
        }

        if (oldGroup) {
          scene.remove(oldGroup);
          oldGroup.traverse((obj) => {
            if (obj instanceof THREE.Mesh) {
              obj.geometry?.dispose();
            }
          });
        }

        if (contactShadowRef.current) {
          contactShadowRef.current.visible = true;
          const shadowScale = THREE.MathUtils.clamp(stats.crownDiameterM * 0.22, 0.5, 1.8);
          contactShadowRef.current.scale.set(shadowScale, shadowScale, 1);
        }

        const safeH = Number.isFinite(stats.treeHeightM) ? stats.treeHeightM : params.height;
        const safeD = Number.isFinite(stats.crownDiameterM)
          ? stats.crownDiameterM
          : params.height * 0.7;
        const actualH = Math.max(2.0, safeH);
        const actualR = Math.max(1.2, safeD * 0.5);
        if (captureModeRef.current) {
          group.updateMatrixWorld(true);
          const fitBox = new THREE.Box3().setFromObject(group);
          if (!fitBox.isEmpty()) {
            const boxSize = new THREE.Vector3();
            const boxCenter = new THREE.Vector3();
            fitBox.getSize(boxSize);
            fitBox.getCenter(boxCenter);
            treeBoundsRef.current = {
              height: Math.max(0.8, boxSize.y),
              radius: Math.max(0.6, Math.hypot(boxSize.x, boxSize.z) * 0.5),
              centerY: boxCenter.y,
              centerX: boxCenter.x,
              centerZ: boxCenter.z,
            };
          } else {
            treeBoundsRef.current = {
              height: actualH,
              radius: actualR,
              centerY: actualH * 0.48,
            };
          }
        } else {
          treeBoundsRef.current = {
            height: actualH,
            radius: actualR,
            centerY: actualH * 0.48,
          };
        }

        if (dirLightRef.current) {
          const dl = dirLightRef.current;
          const halfExt = THREE.MathUtils.clamp(
            Math.max(6.5, actualR * 2.1, actualH * 1.15),
            6.5,
            18.0
          );
          dl.target.position.set(0, Math.min(2.2, actualH * 0.25), 0);
          dl.target.updateMatrixWorld();
          dl.shadow.camera.left = -halfExt;
          dl.shadow.camera.right = halfExt;
          dl.shadow.camera.top = halfExt * 1.15;
          dl.shadow.camera.bottom = -halfExt;
          dl.shadow.camera.near = 0.5;
          dl.shadow.camera.far = Math.max(46, 18 + halfExt * 2.2);
          dl.shadow.camera.updateProjectionMatrix();
          dl.shadow.needsUpdate = true;
        }

        if (lastFramedPresetRef.current !== params.presetId || captureModeRef.current) {
          const isFirstLoad = lastFramedPresetRef.current === '';
          lastFramedPresetRef.current = params.presetId;
          computeIdealCameraFrame('overview');
          if ((isFirstLoad || captureModeRef.current) && cameraRef.current && controlsRef.current) {
            cameraRef.current.position.copy(_targetCamPos);
            controlsRef.current.target.copy(_targetLookAt);
            controlsRef.current.update();
            camTransitionActiveRef.current = false;
          }
        }

        // Update 3D Architectural Dimension Bounding Ring & Height Pole
        if (dimensionsGroupRef.current) {
          const dimG = dimensionsGroupRef.current;
          while (dimG.children.length > 0) {
            const ch = dimG.children[0];
            dimG.remove(ch);
            if (ch instanceof THREE.Mesh || ch instanceof THREE.Line) {
              ch.geometry?.dispose();
              if (Array.isArray(ch.material)) {
                ch.material.forEach((m) => m.dispose());
              } else {
                ch.material?.dispose();
              }
            }
          }
          dimG.visible = quality.showDimensions;

          if (quality.showDimensions) {
            const crownR = Math.max(0.5, stats.crownDiameterM * 0.5);
            const treeH = Math.max(1.0, stats.treeHeightM);

            const footRing = new THREE.Mesh(
              new THREE.RingGeometry(crownR - 0.03, crownR + 0.03, 48),
              new THREE.MeshBasicMaterial({ color: '#10b981', side: THREE.DoubleSide })
            );
            footRing.rotation.x = -Math.PI / 2;
            footRing.position.y = 0.03;
            dimG.add(footRing);

            const polePts = [
              new THREE.Vector3(-crownR - 0.45, 0, 0),
              new THREE.Vector3(-crownR - 0.45, treeH, 0),
              new THREE.Vector3(0, treeH, 0),
            ];
            const poleLine = new THREE.Line(
              new THREE.BufferGeometry().setFromPoints(polePts),
              new THREE.LineBasicMaterial({ color: '#38bdf8' })
            );
            dimG.add(poleLine);
          }
        }

        // Only trigger Ecosystem Base rebuild when bounding size changed (preset/engine already triggers Effect C)
        const prevEco = lastEcoDimRef.current;
        const presetOrEngineChanged =
          prevEco.preset !== params.presetId || prevEco.engine !== params.engine;
        const dimsChanged =
          Math.abs(prevEco.h - safeH) > 0.15 || Math.abs(prevEco.d - safeD) > 0.15;
        if (presetOrEngineChanged || dimsChanged) {
          lastEcoDimRef.current = {
            h: safeH,
            d: safeD,
            preset: params.presetId,
            engine: params.engine,
          };
          if (!presetOrEngineChanged) {
            setEcoMetricsVersion((v) => v + 1);
          }
        }

        onStatsUpdate(stats);
        requestViewportRender();
        window.requestAnimationFrame(() => {
          redrawOverlayRef.current?.();
          // Dispose old materials after the new frame has rendered so Three.js WebGLPrograms
          // retains the compiled GPU shader program (usedTimes > 0) with 0ms recompilation!
          if (oldGroup) {
            oldGroup.traverse((obj) => {
              if (obj instanceof THREE.Mesh) {
                if (Array.isArray(obj.material)) {
                  obj.material.forEach((m) => m.dispose());
                } else {
                  obj.material?.dispose();
                }
              }
            });
          }
          window.requestAnimationFrame(() => {
            if (captureModeRef.current && rendererRef.current && sceneRef.current && cameraRef.current) {
              if (controlsRef.current) {
                computeIdealCameraFrame('overview');
                cameraRef.current.position.copy(_targetCamPos);
                controlsRef.current.target.copy(_targetLookAt);
                controlsRef.current.update();
                camTransitionActiveRef.current = false;
              }
              rendererRef.current.render(sceneRef.current, cameraRef.current);
            }
            window.__ARBOREA_CAPTURE_INFO__ = {
              presetId: params.presetId,
              speciesFound: requestedSpeciesFoundRef.current,
              stats,
              timestamp: Date.now(),
            };
            window.__ARBOREA_CAPTURE_READY__ = true;
            if (mountRef.current) {
              mountRef.current.setAttribute('data-capture-ready', 'true');
            }
          });
        });
      };

      if (!hasBuiltOnceRef.current || isPresetSwitch || params.engine === 'custom_sculpt') {
        rebuildTree();
        return;
      }

      const timerId = window.setTimeout(rebuildTree, 40);
      return () => {
        window.clearTimeout(timerId);
      };
    }, [
      params,
      quality.polygonLod,
      quality.meshDensity,
      quality.meshSmoothLevel,
      quality.shaderQuality,
      quality.textureQuality,
      quality.showDimensions,
      isCanvasBlank,
      cacheVersion,
      onStatsUpdate,
    ]);

    // Effect C: Decoupled Ecosystem Terrain Base Rebuild
    useEffect(() => {
      const holder = ecosystemBaseGroupRef.current;
      if (!holder) return;

      while (holder.children.length > 0) {
        const ch = holder.children[0];
        holder.remove(ch);
        ch.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry?.dispose();
            if (Array.isArray(obj.material)) {
              obj.material.forEach((m) => m.dispose());
            } else {
              obj.material?.dispose();
            }
          }
        });
      }

      holder.visible = quality.showGroundDisk ?? true;
      if (holder.visible) {
        const h = treeBoundsRef.current.height;
        const r = treeBoundsRef.current.radius;
        const newBase = generateEcosystemBaseGroup(
          quality.ecosystemBase || 'auto',
          paramsRef.current,
          quality,
          h,
          Math.max(1.2, r)
        );
        holder.add(newBase);
      }

      requestViewportRender();
    }, [
      quality.showGroundDisk,
      quality.ecosystemBase,
      quality.ecosystemBaseScale,
      quality.groundColor,
      quality.shaderQuality,
      quality.textureQuality,
      quality.viewportMode,
      ecoMetricsVersion,
      cacheVersion,
      params.presetId,
      params.engine,
      params.colorTrunk,
      params.colorLeafMain,
      params.colorAccent,
    ]);

    // Red 3D Selection Contour Outline around the currently selected plant part
    useEffect(() => {
      const scene = sceneRef.current;
      if (!scene) return;

      if (!selectionOutlineGroupRef.current) {
        const g = new THREE.Group();
        g.name = 'Selection_Red_Outline_Group';
        selectionOutlineGroupRef.current = g;
        scene.add(g);
      }

      const outlineGroup = selectionOutlineGroupRef.current;
      while (outlineGroup.children.length > 0) {
        const ch = outlineGroup.children[0];
        outlineGroup.remove(ch);
        if (ch instanceof THREE.Mesh) {
          if (Array.isArray(ch.material)) {
            ch.material.forEach((m) => m.dispose());
          } else {
            ch.material?.dispose();
          }
        }
      }

      if (!selectedPart) {
        requestViewportRender();
        return;
      }

      const matchedMeshes: THREE.Mesh[] = [];
      if (selectedPart === 'ecosystem_base') {
        ecosystemBaseGroupRef.current?.traverse((obj) => {
          if (obj instanceof THREE.Mesh && obj.visible) matchedMeshes.push(obj);
        });
      } else {
        treeGroupRef.current?.traverse((obj) => {
          if (!(obj instanceof THREE.Mesh) || !obj.visible) return;
          if (selectedPart === 'canopy' && obj.name !== 'Trunk_And_Branches') {
            matchedMeshes.push(obj);
          } else if (
            (selectedPart === 'trunk' || selectedPart === 'roots') &&
            obj.name === 'Trunk_And_Branches'
          ) {
            matchedMeshes.push(obj);
          }
        });
      }

      if (matchedMeshes.length === 0) return;

      const hNow = Math.max(1.5, treeBoundsRef.current.height || params.height || 4);
      const outlineWidth = THREE.MathUtils.clamp(hNow * 0.0095, 0.014, 0.055);
      const maxYCut = selectedPart === 'roots' ? Math.max(0.65, hNow * 0.24) : 9999.0;

      matchedMeshes.forEach((srcMesh) => {
        srcMesh.updateWorldMatrix(true, false);
        const vertCount = srcMesh.geometry?.attributes?.position?.count ?? 0;
        const skipBacksideHull = selectedPart === 'canopy' || vertCount > 240000;

        if (!skipBacksideHull) {
          // 1. Solid BackSide Red Silhouette Contour (expanded along normals for trunks/roots/solid parts)
          const hullMat = new THREE.ShaderMaterial({
            uniforms: {
              uOutlineWidth: { value: outlineWidth },
              uMaxY: { value: maxYCut },
            },
            vertexShader: `
              uniform float uOutlineWidth;
              varying float vWorldY;
              void main() {
                vec3 displaced = position + normalize(normal) * uOutlineWidth;
                vec4 wp = modelMatrix * vec4(displaced, 1.0);
                vWorldY = wp.y;
                gl_Position = projectionMatrix * viewMatrix * wp;
              }
            `,
            fragmentShader: `
              uniform float uMaxY;
              varying float vWorldY;
              void main() {
                if (vWorldY > uMaxY) discard;
                gl_FragColor = vec4(1.0, 0.12, 0.22, 0.95);
              }
            `,
            side: THREE.BackSide,
            transparent: true,
            depthWrite: false,
          });

          const hullMesh = new THREE.Mesh(srcMesh.geometry, hullMat);
          hullMesh.applyMatrix4(srcMesh.matrixWorld);
          hullMesh.renderOrder = 25;
          hullMesh.raycast = () => {};
          outlineGroup.add(hullMesh);
        }

        // 2. Crisp Red Fresnel Rim Glow (ensures thin double-sided petals/leaves show a bright red border)
        const rimMat = new THREE.ShaderMaterial({
          uniforms: {
            uMaxY: { value: maxYCut },
          },
          vertexShader: `
            varying vec3 vNormView;
            varying vec3 vViewPos;
            varying float vWorldY;
            void main() {
              vec4 wp = modelMatrix * vec4(position, 1.0);
              vWorldY = wp.y;
              vec4 mv = viewMatrix * wp;
              vViewPos = -mv.xyz;
              vNormView = normalize(normalMatrix * normal);
              gl_Position = projectionMatrix * mv;
            }
          `,
          fragmentShader: `
            uniform float uMaxY;
            varying vec3 vNormView;
            varying vec3 vViewPos;
            varying float vWorldY;
            void main() {
              if (vWorldY > uMaxY) discard;
              float ndv = abs(dot(normalize(vNormView), normalize(vViewPos)));
              float rim = pow(clamp(1.0 - ndv, 0.0, 1.0), 1.85);
              if (rim < 0.22) discard;
              gl_FragColor = vec4(1.0, 0.16, 0.26, clamp(rim * 1.15, 0.0, 0.92));
            }
          `,
          side: THREE.DoubleSide,
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        });

        const rimMesh = new THREE.Mesh(srcMesh.geometry, rimMat);
        rimMesh.applyMatrix4(srcMesh.matrixWorld);
        rimMesh.renderOrder = 26;
        rimMesh.raycast = () => {};
        outlineGroup.add(rimMesh);
      });
      requestViewportRender();
    }, [selectedPart, params, quality]);

    // Convert 2D viewport screen coordinate (px, py) into a 3D world point on the camera-facing plane through (0, y, 0)
    const screenToWorldOnTreePlane = (
      clientX: number,
      clientY: number,
      tryRaycastMeshFirst: boolean
    ): THREE.Vector3 | null => {
      const canvas = freehandCanvasRef.current;
      const cam = cameraRef.current;
      if (!canvas || !cam) return null;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;

      const ndc = new THREE.Vector2(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1
      );
      const raycaster = new THREE.Raycaster();
      raycaster.setFromCamera(ndc, cam);

      if (tryRaycastMeshFirst && treeGroupRef.current) {
        const hits = raycaster.intersectObject(treeGroupRef.current, true);
        if (hits.length > 0) {
          return hits[0].point.clone();
        }
      }

      const camDir = new THREE.Vector3();
      cam.getWorldDirection(camDir);
      // Use vertical plane facing the camera through origin (0, centerY, 0)
      const planeNormal = new THREE.Vector3(camDir.x, 0, camDir.z);
      if (planeNormal.lengthSq() < 0.001) {
        planeNormal.set(0, 0, 1);
      } else {
        planeNormal.normalize();
      }
      const plane = new THREE.Plane(planeNormal, 0);
      const hitPt = new THREE.Vector3();
      const ok = raycaster.ray.intersectPlane(plane, hitPt);
      return ok ? hitPt : null;
    };

    const getResolvedLimbs = (): ResolvedSculptLimb[] => {
      const ud = treeGroupRef.current?.userData;
      if (ud && Array.isArray(ud.resolvedSculptLimbs)) {
        return ud.resolvedSculptLimbs as ResolvedSculptLimb[];
      }
      return [];
    };

    const projectWorldToScreen = (worldPt: THREE.Vector3): { x: number; y: number } | null => {
      const canvas = freehandCanvasRef.current;
      const cam = cameraRef.current;
      if (!canvas || !cam) return null;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      const ndc = worldPt.clone().project(cam);
      if (ndc.z < -1 || ndc.z > 1) return null;
      return {
        x: (ndc.x * 0.5 + 0.5) * rect.width,
        y: (-ndc.y * 0.5 + 0.5) * rect.height,
      };
    };

    const buildCameraPlaneThrough = (worldPt: THREE.Vector3): THREE.Plane => {
      const cam = cameraRef.current;
      const nrm = new THREE.Vector3(0, 0, 1);
      if (cam) {
        cam.getWorldDirection(nrm);
        nrm.negate();
      }
      if (nrm.lengthSq() < 1e-4) nrm.set(0, 0, 1);
      return new THREE.Plane().setFromNormalAndCoplanarPoint(nrm.normalize(), worldPt);
    };

    const screenToPlane = (
      clientX: number,
      clientY: number,
      plane: THREE.Plane
    ): THREE.Vector3 | null => {
      const canvas = freehandCanvasRef.current;
      const cam = cameraRef.current;
      if (!canvas || !cam) return null;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      const ndc = new THREE.Vector2(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1
      );
      const raycaster = new THREE.Raycaster();
      raycaster.setFromCamera(ndc, cam);
      const out = new THREE.Vector3();
      return raycaster.ray.intersectPlane(plane, out) ? out : null;
    };

    const findNearestLimbSnap = (
      localX: number,
      localY: number,
      allowedKinds: SculptLimbKind[],
      maxDistPx = 44,
      maxT = 1.0
    ): {
      limb: ResolvedSculptLimb;
      t: number;
      worldPos: THREE.Vector3;
      screenPos: { x: number; y: number };
      radiusAtT: number;
    } | null => {
      const limbs = getResolvedLimbs().filter((l) => allowedKinds.includes(l.kind));
      let bestDist = maxDistPx;
      let best: {
        limb: ResolvedSculptLimb;
        t: number;
        worldPos: THREE.Vector3;
        screenPos: { x: number; y: number };
        radiusAtT: number;
      } | null = null;
      const samples = 16;
      for (const limb of limbs) {
        for (let s = 0; s <= samples; s++) {
          const t = (s / samples) * maxT;
          const wp = limb.curve.getPointAt(t);
          const sp = projectWorldToScreen(wp);
          if (!sp) continue;
          const d = Math.hypot(sp.x - localX, sp.y - localY);
          if (d < bestDist) {
            bestDist = d;
            const rHere = THREE.MathUtils.lerp(limb.radiusStart, limb.radiusEnd, t);
            best = { limb, t, worldPos: wp, screenPos: sp, radiusAtT: rHere };
          }
        }
      }
      return best;
    };

    const findNearestEditControlNodeAnyLimb = (
      localX: number,
      localY: number,
      preferredLimbId: string | null | undefined,
      maxDistPx = 24
    ): {
      limbId: string;
      pointIdx: number;
      worldPos: THREE.Vector3;
      rawOffset: THREE.Vector3;
    } | null => {
      const limbs = getResolvedLimbs();
      const rawLimbs = paramsRef.current.sculptTree?.limbs || [];
      const computeRawOffset = (limbId: string, idx: number, deformedPt: THREE.Vector3) => {
        const rawLimb = rawLimbs.find((rl) => rl.id === limbId);
        const rawPt = rawLimb?.points?.[idx];
        if (!rawPt) return new THREE.Vector3(0, 0, 0);
        return new THREE.Vector3(
          rawPt.x - deformedPt.x,
          rawPt.y - deformedPt.y,
          rawPt.z - deformedPt.z
        );
      };

      const scanLimbs = (subset: ResolvedSculptLimb[], limitPx: number) => {
        let bestLimb: ResolvedSculptLimb | null = null;
        let bestIdx = -1;
        let bestDist = limitPx;
        let bestPos: THREE.Vector3 | null = null;
        for (const l of subset) {
          for (let idx = 0; idx < l.points.length; idx++) {
            const pt = l.points[idx];
            const sp = projectWorldToScreen(pt);
            if (!sp) continue;
            const d = Math.hypot(sp.x - localX, sp.y - localY);
            if (d < bestDist) {
              bestDist = d;
              bestLimb = l;
              bestIdx = idx;
              bestPos = pt.clone();
            }
          }
        }
        if (bestLimb && bestIdx >= 0 && bestPos) {
          return {
            limbId: bestLimb.id,
            pointIdx: bestIdx,
            worldPos: bestPos,
            rawOffset: computeRawOffset(bestLimb.id, bestIdx, bestPos),
          };
        }
        return null;
      };

      if (preferredLimbId) {
        const preferred = limbs.filter((l) => l.id === preferredLimbId);
        const prefHit = scanLimbs(preferred, maxDistPx);
        if (prefHit) return prefHit;
      }
      return scanLimbs(
        limbs.filter((l) => l.id !== preferredLimbId),
        Math.min(22, maxDistPx)
      );
    };

    const raycastTreeSurfaceHit = (clientX: number, clientY: number): IvySeedPoint | null => {
      const canvas = freehandCanvasRef.current;
      const cam = cameraRef.current;
      if (!canvas || !cam) return null;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;

      const ndc = new THREE.Vector2(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1
      );
      const raycaster = new THREE.Raycaster();
      raycaster.setFromCamera(ndc, cam);

      if (treeGroupRef.current) {
        const hits = raycaster.intersectObject(treeGroupRef.current, true);
        const hostHit =
          hits.find((h) => !h.object.name.startsWith('Ivy_Generator_')) || hits[0];
        if (hostHit) {
          const nrm = new THREE.Vector3(0, 1, 0);
          if (hostHit.face) {
            const normalMatrix = new THREE.Matrix3().getNormalMatrix(hostHit.object.matrixWorld);
            nrm.copy(hostHit.face.normal).applyMatrix3(normalMatrix).normalize();
          } else {
            nrm.set(hostHit.point.x, 0.25, hostHit.point.z).normalize();
          }
          return {
            x: Number(hostHit.point.x.toFixed(3)),
            y: Number(hostHit.point.y.toFixed(3)),
            z: Number(hostHit.point.z.toFixed(3)),
            nx: Number(nrm.x.toFixed(3)),
            ny: Number(nrm.y.toFixed(3)),
            nz: Number(nrm.z.toFixed(3)),
          };
        }
      }

      const fallbackPt = screenToWorldOnTreePlane(clientX, clientY, false);
      if (!fallbackPt) return null;
      const outNrm = new THREE.Vector3(fallbackPt.x, 0.25, fallbackPt.z);
      if (outNrm.lengthSq() < 1e-4) outNrm.set(0, 1, 0);
      else outNrm.normalize();
      return {
        x: Number(fallbackPt.x.toFixed(3)),
        y: Number(Math.max(0.05, fallbackPt.y).toFixed(3)),
        z: Number(fallbackPt.z.toFixed(3)),
        nx: Number(outNrm.x.toFixed(3)),
        ny: Number(outNrm.y.toFixed(3)),
        nz: Number(outNrm.z.toFixed(3)),
      };
    };

    const redrawFreehandOverlay = (cursorPos?: { x: number; y: number }) => {
      const canvas = freehandCanvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(1, Math.round(rect.width));
      const h = Math.max(1, Math.round(rect.height));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, w, h);

      if (freehandTool === 'spline_draw') {
        const pts = drawnScreenPtsRef.current;
        if (pts.length >= 2) {
          ctx.save();
          ctx.strokeStyle = '#34d399';
          ctx.lineWidth = 3.5;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.shadowColor = 'rgba(16, 185, 129, 0.85)';
          ctx.shadowBlur = 10;
          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          for (let i = 1; i < pts.length; i++) {
            ctx.lineTo(pts[i].x, pts[i].y);
          }
          ctx.stroke();

          // Draw Bézier control handles along the stroke
          const handleStep = Math.max(1, Math.floor(pts.length / 5));
          ctx.fillStyle = '#a7f3d0';
          for (let i = 0; i < pts.length; i += handleStep) {
            ctx.beginPath();
            ctx.arc(pts[i].x, pts[i].y, 4.5, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
        if (cursorPos) {
          ctx.save();
          ctx.strokeStyle = 'rgba(52, 211, 153, 0.85)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(cursorPos.x, cursorPos.y, 10, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      } else if (freehandTool === 'trim_brush' && cursorPos) {
        ctx.save();
        const pxRadius = Math.max(18, Math.min(95, Math.round(trimBrushRadiusM * 38)));
        ctx.strokeStyle = isDrawingFreehandRef.current ? '#f43f5e' : 'rgba(251, 113, 133, 0.85)';
        ctx.fillStyle = isDrawingFreehandRef.current
          ? 'rgba(244, 63, 94, 0.22)'
          : 'rgba(244, 63, 94, 0.10)';
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.arc(cursorPos.x, cursorPos.y, pxRadius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else if (freehandTool === 'ivy_seed' && cursorPos) {
        ctx.save();
        ctx.strokeStyle = '#84cc16';
        ctx.fillStyle = 'rgba(132, 204, 22, 0.18)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cursorPos.x, cursorPos.y, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Crosshair ticks & center seed dot
        ctx.fillStyle = '#bef264';
        ctx.beginPath();
        ctx.arc(cursorPos.x, cursorPos.y, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(cursorPos.x - 19, cursorPos.y);
        ctx.lineTo(cursorPos.x - 7, cursorPos.y);
        ctx.moveTo(cursorPos.x + 7, cursorPos.y);
        ctx.lineTo(cursorPos.x + 19, cursorPos.y);
        ctx.moveTo(cursorPos.x, cursorPos.y - 19);
        ctx.lineTo(cursorPos.x, cursorPos.y - 7);
        ctx.moveTo(cursorPos.x, cursorPos.y + 7);
        ctx.lineTo(cursorPos.x, cursorPos.y + 19);
        ctx.stroke();
        ctx.restore();
      } else if (freehandTool === 'wood_knot' && cursorPos) {
        ctx.save();
        ctx.strokeStyle = '#f59e0b';
        ctx.fillStyle = 'rgba(217, 119, 6, 0.22)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cursorPos.x, cursorPos.y, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Inner concentric knot growth ring
        ctx.strokeStyle = 'rgba(180, 83, 9, 0.75)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(cursorPos.x, cursorPos.y, 7, 0, Math.PI * 2);
        ctx.stroke();
        // Core dark scar dot
        ctx.fillStyle = '#451a03';
        ctx.beginPath();
        ctx.arc(cursorPos.x, cursorPos.y, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Visual 2D/3D screen overlay badges for placed knots
      const manualKnots = paramsRef.current.sculptTree?.knots?.manualKnots || [];
      if (manualKnots.length > 0 && (freehandTool === 'wood_knot' || freehandTool === 'sculpt_edit')) {
        const limbs = getResolvedLimbs();
        manualKnots.forEach((mk, idx) => {
          const limb = limbs.find((l) => l.id === mk.limbId);
          if (!limb || limb.points.length < 2) return;
          const curve = new THREE.CatmullRomCurve3(
            limb.points.map((p) => new THREE.Vector3(p.x, p.y, p.z))
          );
          const t = THREE.MathUtils.clamp(mk.t, 0.05, 0.95);
          const pt = curve.getPointAt(t);
          const tan = curve.getTangentAt(t).normalize();
          let norm = new THREE.Vector3(0, 0, 1);
          if (Math.abs(tan.dot(norm)) > 0.9) norm.set(1, 0, 0);
          norm.crossVectors(tan, norm).normalize();
          const binorm = new THREE.Vector3().crossVectors(tan, norm).normalize();
          const radialDir = norm
            .clone()
            .multiplyScalar(Math.cos(mk.angleRad))
            .addScaledVector(binorm, Math.sin(mk.angleRad))
            .normalize();
          const limbR = THREE.MathUtils.lerp(limb.radiusStart, limb.radiusEnd, t);
          const worldPos = pt.clone().addScaledVector(radialDir, limbR * 1.04);
          const sp = projectWorldToScreen(worldPos);
          if (!sp) return;

          const isHovered = cursorPos && Math.hypot(cursorPos.x - sp.x, cursorPos.y - sp.y) < 18;

          ctx.save();
          // Outer glowing halo
          ctx.strokeStyle = isHovered ? '#fef08a' : '#f59e0b';
          ctx.fillStyle = isHovered ? 'rgba(245, 158, 11, 0.45)' : 'rgba(217, 119, 6, 0.25)';
          ctx.lineWidth = isHovered ? 2.5 : 1.8;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, isHovered ? 15 : 12, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // Concentric growth ring
          ctx.strokeStyle = isHovered ? '#fbbf24' : 'rgba(180, 83, 9, 0.85)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, isHovered ? 8 : 6, 0, Math.PI * 2);
          ctx.stroke();

          // Core dark wood dot
          ctx.fillStyle = '#451a03';
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, 3, 0, Math.PI * 2);
          ctx.fill();

          // Badge tag
          const knotTypeIcon =
            mk.type === 'branch_stub'
              ? '🪵 Muñón'
              : mk.type === 'hollow_cavity'
              ? '🕳️ Cráter'
              : '🍩 Callo';
          const label = `${knotTypeIcon} #${idx + 1}${isHovered ? ' ✕' : ''}`;
          ctx.font = 'bold 9.5px sans-serif';
          const tW = ctx.measureText(label).width;
          const bX = sp.x - tW / 2 - 6;
          const bY = sp.y - 28;
          ctx.fillStyle = isHovered ? 'rgba(185, 28, 28, 0.95)' : 'rgba(15, 23, 42, 0.92)';
          ctx.strokeStyle = isHovered ? '#fca5a5' : '#f59e0b';
          ctx.lineWidth = 1;
          ctx.beginPath();
          if (typeof (ctx as any).roundRect === 'function') {
            (ctx as any).roundRect(bX, bY, tW + 12, 17, 8);
          } else {
            ctx.rect(bX, bY, tW + 12, 17);
          }
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = isHovered ? '#fef2f2' : '#fef3c7';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(label, sp.x, bY + 8.5);

          ctx.restore();
        });
      }

      if (
        freehandTool === 'sculpt_trunk' ||
        freehandTool === 'sculpt_branch' ||
        freehandTool === 'sculpt_root' ||
        freehandTool === 'sculpt_edit'
      ) {
        const limbs = getResolvedLimbs();
        const strokeCol =
          freehandTool === 'sculpt_trunk'
            ? '#38bdf8'
            : freehandTool === 'sculpt_root'
            ? '#f59e0b'
            : '#34d399';

        const getLimbTheme = (kind: SculptLimbKind, level = 0) => {
          switch (kind) {
            case 'trunk':
              return {
                label: 'Tronco',
                icon: '🪵',
                color: '#38bdf8', // Azul cielo / cian brillante
                border: '#0284c7',
                text: '#082f49',
                glow: 'rgba(56, 189, 248, 0.45)',
                lineCol: 'rgba(56, 189, 248, 0.65)',
                shortCode: 'T',
              };
            case 'root':
              return {
                label: 'Raíz',
                icon: '🌱',
                color: '#f59e0b', // Ámbar / naranja cálido
                border: '#b45309',
                text: '#451a03',
                glow: 'rgba(245, 158, 11, 0.45)',
                lineCol: 'rgba(245, 158, 11, 0.65)',
                shortCode: 'Z',
              };
            case 'twig':
              return {
                label: `Ramilla Nv.${level || 2}`,
                icon: '🍃',
                color: '#a3e635', // Lima brillante
                border: '#4d7c0f',
                text: '#1a2e05',
                glow: 'rgba(163, 230, 53, 0.45)',
                lineCol: 'rgba(163, 230, 53, 0.65)',
                shortCode: 'r',
              };
            case 'branch':
            default:
              return {
                label: `Rama Nv.${level || 1}`,
                icon: '🌿',
                color: level <= 1 ? '#34d399' : '#10b981', // Verde esmeralda vivo
                border: '#065f46',
                text: '#064e3b',
                glow: 'rgba(52, 211, 153, 0.45)',
                lineCol: 'rgba(52, 211, 153, 0.65)',
                shortCode: 'R',
              };
          }
        };

        const activeHoverLimb =
          freehandTool === 'sculpt_edit' && hoverSnapRef.current
            ? hoverSnapRef.current.limb
            : null;

        const hasSelection = Boolean(
          selectedSculptLimbId && limbs.some((l) => l.id === selectedSculptLimbId)
        );

        // Draw interactive skeleton curves & distinctive color-coded nodes
        limbs.forEach((limb) => {
          const isSelected = limb.id === selectedSculptLimbId;
          const isHovered = activeHoverLimb?.id === limb.id;
          const theme = getLimbTheme(limb.kind, limb.level);
          const screenPts: { x: number; y: number }[] = [];
          const segs = 14;
          for (let s = 0; s <= segs; s++) {
            const sp = projectWorldToScreen(limb.curve.getPointAt(s / segs));
            if (sp) screenPts.push(sp);
          }
          if (screenPts.length >= 2) {
            ctx.save();
            if (isSelected) {
              ctx.strokeStyle = '#fbbf24';
              ctx.lineWidth = 3.6;
              ctx.setLineDash([]);
            } else if (isHovered) {
              ctx.strokeStyle = theme.color;
              ctx.lineWidth = 2.8;
              ctx.setLineDash([5, 3]);
            } else {
              ctx.strokeStyle = theme.lineCol;
              ctx.lineWidth = sculptFocusActiveLimbOnly && hasSelection ? 1.3 : 1.8;
              ctx.setLineDash(sculptFocusActiveLimbOnly && hasSelection ? [3, 4] : [4, 4]);
            }
            ctx.beginPath();
            ctx.moveTo(screenPts[0].x, screenPts[0].y);
            for (let i = 1; i < screenPts.length; i++) {
              ctx.lineTo(screenPts[i].x, screenPts[i].y);
            }
            ctx.stroke();
            ctx.restore();
          }

          if (freehandTool === 'sculpt_edit') {
            // Focus Mode: In focus mode, ONLY render the control points of the selected limb (or hovered limb)!
            // If no limb is selected, render points of all limbs, each in its distinct category color!
            const shouldRenderPoints =
              !sculptFocusActiveLimbOnly || !hasSelection || isSelected || isHovered;

            if (shouldRenderPoints) {
              limb.points.forEach((pt, idx) => {
                const sp = projectWorldToScreen(pt);
                if (!sp) return;
                const isActiveDrag =
                  draggingEditNodeRef.current?.limbId === limb.id &&
                  draggingEditNodeRef.current?.pointIdx === idx;
                const isHoverNode =
                  hoverEditNodeRef.current?.limbId === limb.id &&
                  hoverEditNodeRef.current?.pointIdx === idx;
                const isBaseAnchor = idx === 0 && Boolean(limb.parentId);

                const pointRadius = isSelected
                  ? isHoverNode || isActiveDrag
                    ? 11
                    : isBaseAnchor
                    ? 7.0
                    : 8.5
                  : isHovered || isHoverNode
                  ? 8.0
                  : 6.0;

                ctx.save();
                // Outer glow / halo ring
                if (isSelected || isHoverNode || isActiveDrag) {
                  ctx.strokeStyle = isActiveDrag
                    ? '#38bdf8'
                    : isSelected
                    ? '#fbbf24'
                    : '#f8fafc';
                  ctx.lineWidth = isSelected ? 2.4 : 1.8;
                  ctx.beginPath();
                  ctx.arc(sp.x, sp.y, pointRadius + 4, 0, Math.PI * 2);
                  ctx.stroke();
                } else if (isHovered) {
                  ctx.strokeStyle = theme.glow;
                  ctx.lineWidth = 1.5;
                  ctx.beginPath();
                  ctx.arc(sp.x, sp.y, pointRadius + 3, 0, Math.PI * 2);
                  ctx.stroke();
                }

                // Node circle filled with distinctive limb-kind color (never white/gray identical dots!)
                ctx.fillStyle = isActiveDrag
                  ? '#38bdf8'
                  : isBaseAnchor
                  ? isSelected
                    ? '#cbd5e1'
                    : 'rgba(203, 213, 225, 0.85)'
                  : theme.color;

                ctx.strokeStyle = isBaseAnchor ? '#334155' : theme.border;
                ctx.lineWidth = isSelected ? 2.2 : 1.6;
                ctx.beginPath();
                ctx.arc(sp.x, sp.y, pointRadius, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();

                // Inner circle for parent anchor point
                if (isBaseAnchor) {
                  ctx.fillStyle = theme.color;
                  ctx.beginPath();
                  ctx.arc(sp.x, sp.y, pointRadius * 0.45, 0, Math.PI * 2);
                  ctx.fill();
                } else if (isSelected || isHovered || pointRadius >= 6.5) {
                  // Bold node number / code inside the point (e.g. T0, T1 for trunk, R0, R1 for branch, Z0 for root)
                  ctx.fillStyle = theme.text;
                  ctx.font = 'bold 9.5px sans-serif';
                  ctx.textAlign = 'center';
                  ctx.textBaseline = 'middle';
                  ctx.fillText(`${theme.shortCode}${idx}`, sp.x, sp.y);
                }
                ctx.restore();
              });

              // Informative Floating Badge above the active selected limb
              if (isSelected && limb.points.length >= 2) {
                const midIdx = Math.floor(limb.points.length / 2);
                const midSp = projectWorldToScreen(limb.points[midIdx]);
                if (midSp) {
                  ctx.save();
                  const labelText = `${theme.icon} ${theme.label} · ${limb.points.length} nodos (ø ${(limb.radiusStart * 2).toFixed(2)}m)`;
                  ctx.font = 'bold 10px sans-serif';
                  const textW = ctx.measureText(labelText).width;
                  const badgeX = midSp.x - textW / 2 - 8;
                  const badgeY = midSp.y - 28;
                  ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
                  ctx.strokeStyle = '#fbbf24';
                  ctx.lineWidth = 1.5;
                  ctx.beginPath();
                  if (typeof (ctx as any).roundRect === 'function') {
                    (ctx as any).roundRect(badgeX, badgeY, textW + 16, 20, 10);
                  } else {
                    ctx.rect(badgeX, badgeY, textW + 16, 20);
                  }
                  ctx.fill();
                  ctx.stroke();
                  ctx.fillStyle = '#fbbf24';
                  ctx.textAlign = 'center';
                  ctx.textBaseline = 'middle';
                  ctx.fillText(labelText, midSp.x, badgeY + 10);
                  ctx.restore();
                }
              }
            }
          }
        });

        // Floating tooltip when hovering another limb in sculpt_edit
        if (
          freehandTool === 'sculpt_edit' &&
          activeHoverLimb &&
          activeHoverLimb.id !== selectedSculptLimbId
        ) {
          const hTheme = getLimbTheme(activeHoverLimb.kind, activeHoverLimb.level);
          const hPos = hoverSnapRef.current!.screenPos;
          ctx.save();
          const tipText = `👉 Clic para activar ${hTheme.icon} ${hTheme.label}`;
          ctx.font = 'bold 10px sans-serif';
          const tW = ctx.measureText(tipText).width;
          ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
          ctx.strokeStyle = hTheme.color;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          if (typeof (ctx as any).roundRect === 'function') {
            (ctx as any).roundRect(hPos.x - tW / 2 - 8, hPos.y - 30, tW + 16, 20, 10);
          } else {
            ctx.rect(hPos.x - tW / 2 - 8, hPos.y - 30, tW + 16, 20);
          }
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#f8fafc';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(tipText, hPos.x, hPos.y - 20);
          ctx.restore();
        }

        // Live target indicator while actively dragging a node
        if (freehandTool === 'sculpt_edit' && draggingEditNodeRef.current?.previewScreenPos) {
          const psp = draggingEditNodeRef.current.previewScreenPos;
          ctx.save();
          ctx.strokeStyle = '#38bdf8';
          ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(psp.x, psp.y, 9, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }

        // Snap indicator when hovering to draw branches/twigs or roots
        const snap = activeBranchSnapRef.current || hoverSnapRef.current;
        if (snap && (freehandTool === 'sculpt_branch' || freehandTool === 'sculpt_root')) {
          ctx.save();
          ctx.strokeStyle = strokeCol;
          ctx.fillStyle = freehandTool === 'sculpt_root' ? 'rgba(245, 158, 11, 0.25)' : 'rgba(52, 211, 153, 0.25)';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(snap.screenPos.x, snap.screenPos.y, 11, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          const label =
            freehandTool === 'sculpt_root'
              ? '🌱 Raíz desde base'
              : snap.limb.level === 0
              ? '🌿 Desde Tronco → Rama Nv.1'
              : snap.limb.level === 1
              ? '🌿 Desde Rama → Sub-rama Nv.2'
              : `🌿 Desde Nv.${snap.limb.level} → Ramita Nv.${snap.limb.level + 1}`;
          ctx.font = 'bold 11px sans-serif';
          const tw = ctx.measureText(label).width + 12;
          ctx.fillStyle = 'rgba(11, 19, 32, 0.9)';
          ctx.fillRect(snap.screenPos.x + 14, snap.screenPos.y - 12, tw, 22);
          ctx.strokeStyle = strokeCol;
          ctx.lineWidth = 1;
          ctx.strokeRect(snap.screenPos.x + 14, snap.screenPos.y - 12, tw, 22);
          ctx.fillStyle = '#e2e8f0';
          ctx.textBaseline = 'middle';
          ctx.fillText(label, snap.screenPos.x + 20, snap.screenPos.y - 1);
          ctx.restore();
        }

        // Active hand-drawn limb stroke
        const pts = drawnScreenPtsRef.current;
        if (pts.length >= 2) {
          ctx.save();
          ctx.strokeStyle = strokeCol;
          ctx.lineWidth = 4;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.shadowColor = strokeCol;
          ctx.shadowBlur = 10;
          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          for (let i = 1; i < pts.length; i++) {
            ctx.lineTo(pts[i].x, pts[i].y);
          }
          ctx.stroke();
          ctx.restore();
        }

        if (cursorPos && freehandTool !== 'sculpt_edit') {
          ctx.save();
          ctx.strokeStyle = strokeCol;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(cursorPos.x, cursorPos.y, 9, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }
    };
    redrawOverlayRef.current = redrawFreehandOverlay;

    useEffect(() => {
      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.code === 'Space') {
          const tag = (e.target as HTMLElement | null)?.tagName;
          if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
          if (freehandTool !== 'none') e.preventDefault();
          setIsSpaceOrbiting(true);
        }
      };
      const handleKeyUp = (e: KeyboardEvent) => {
        if (e.code === 'Space') {
          setIsSpaceOrbiting(false);
        }
      };
      window.addEventListener('keydown', handleKeyDown);
      window.addEventListener('keyup', handleKeyUp);
      return () => {
        window.removeEventListener('keydown', handleKeyDown);
        window.removeEventListener('keyup', handleKeyUp);
      };
    }, [freehandTool]);

    useEffect(() => {
      hoverSnapRef.current = null;
      activeBranchSnapRef.current = null;
      if (
        freehandTool !== 'sculpt_edit' ||
        (draggingEditNodeRef.current &&
          draggingEditNodeRef.current.limbId !== selectedSculptLimbId)
      ) {
        draggingEditNodeRef.current = null;
        setIsDraggingNode(false);
      }
      if (freehandTool !== 'sculpt_edit') {
        hoverEditNodeRef.current = null;
      }
      redrawOverlayRef.current?.();
    }, [freehandTool, selectedSculptLimbId]);

    useEffect(() => {
      redrawOverlayRef.current?.();
    }, [params.sculptTree]);

    const clearLiveStrokeGroup = () => {
      const lg = liveStrokeGroupRef.current;
      if (!lg) return;
      while (lg.children.length > 0) {
        const ch = lg.children[0];
        lg.remove(ch);
        if (ch instanceof THREE.Mesh) {
          ch.geometry?.dispose();
        }
      }
    };

    const getSharedLiveBarkMaterial = (): THREE.Material => {
      const sculptCfg = paramsRef.current.sculptTree;
      const built = buildBotanicalMaterials(
        {
          ...paramsRef.current,
          barkType: sculptCfg?.trunkBarkType || paramsRef.current.barkType || 'fissured',
          barkRoughness: sculptCfg?.trunkRoughness ?? paramsRef.current.barkRoughness ?? 0.84,
          colorTrunk: sculptCfg?.trunkColor || paramsRef.current.colorTrunk || '#5c4033',
          colorAccent: sculptCfg?.trunkSecondaryColor || paramsRef.current.colorAccent,
          tonalMode: 'natural_botanical',
        },
        quality,
        windUniformRef.current,
        4
      );
      built.foliageMaterial.dispose();
      return built.barkMaterial;
    };

    const updateLiveSculptStroke3D = (
      canvasEl: HTMLCanvasElement,
      currentLocalPt?: { x: number; y: number }
    ) => {
      const scene = sceneRef.current;
      if (!scene) return;
      if (
        freehandTool !== 'sculpt_trunk' &&
        freehandTool !== 'sculpt_branch' &&
        freehandTool !== 'sculpt_root'
      ) {
        return;
      }

      const basePts = drawnScreenPtsRef.current;
      const rawScreen =
        currentLocalPt &&
        basePts.length > 0 &&
        Math.hypot(
          currentLocalPt.x - basePts[basePts.length - 1].x,
          currentLocalPt.y - basePts[basePts.length - 1].y
        ) > 1.5
          ? [...basePts, currentLocalPt]
          : basePts;

      if (rawScreen.length < 2) return;

      const rect = canvasEl.getBoundingClientRect();
      const plane = lockedPlaneRef.current || new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
      const SAMPLE_N = Math.min(7, Math.max(3, rawScreen.length));
      const worldSamples: THREE.Vector3[] = [];
      for (let i = 0; i < SAMPLE_N; i++) {
        const u = i / Math.max(1, SAMPLE_N - 1);
        const fIdx = u * (rawScreen.length - 1);
        const i0 = Math.floor(fIdx);
        const i1 = Math.min(rawScreen.length - 1, i0 + 1);
        const frac = fIdx - i0;
        const sx = THREE.MathUtils.lerp(rawScreen[i0].x, rawScreen[i1].x, frac);
        const sy = THREE.MathUtils.lerp(rawScreen[i0].y, rawScreen[i1].y, frac);
        const wp = screenToPlane(rect.left + sx, rect.top + sy, plane);
        if (wp) worldSamples.push(wp);
      }
      if (worldSamples.length < 2) return;

      if (!liveStrokeGroupRef.current) {
        const lg = new THREE.Group();
        lg.name = 'Live_Sculpt_Stroke_3D_Preview';
        scene.add(lg);
        liveStrokeGroupRef.current = lg;
      }
      clearLiveStrokeGroup();

      const snap = activeBranchSnapRef.current;
      const brushScale = Math.max(0.35, (sculptBrushRadius || 0.24) / 0.24);
      const sculptCfg = paramsRef.current.sculptTree;
      const colTrunk = sculptCfg?.trunkColor || paramsRef.current.colorTrunk || '#5c4033';
      const colSec =
        sculptCfg?.trunkSecondaryColor ||
        '#' + new THREE.Color(colTrunk).offsetHSL(0.015, -0.05, 0.11).getHexString();
      const colRoot = sculptCfg?.rootColor || colTrunk;
      const barkMat = getSharedLiveBarkMaterial();

      let sSeed = 1337;
      const fastRand = () => {
        sSeed = (sSeed * 16807) % 2147483647;
        return (sSeed - 1) / 2147483646;
      };

      if (freehandTool === 'sculpt_trunk' || (freehandTool === 'sculpt_branch' && !snap)) {
        if (worldSamples[0].y > worldSamples[worldSamples.length - 1].y + 0.25) {
          worldSamples.reverse();
        }
        worldSamples[0].y = 0;
        for (let i = 1; i < worldSamples.length; i++) {
          worldSamples[i].y = Math.max(0.02, worldSamples[i].y);
        }
        const span = worldSamples[worldSamples.length - 1].distanceTo(worldSamples[0]);
        if (span < 0.08) return;

        const rStart = THREE.MathUtils.clamp(sculptBrushRadius || 0.24, 0.06, 3.5);
        const rEnd = Math.max(0.025, rStart * 0.36);
        const tubeGeo = buildOrganicDeformedVineTube(worldSamples, {
          rStart,
          rEnd,
          tubularSegs: 14,
          radialSegs: 8,
          deformation: 0.24,
          colBaseHex: colTrunk,
          colSecondaryHex: colSec,
          secondaryBlend: 0.26,
          rand: fastRand,
          flareEnd: true,
        });
        const mesh = new THREE.Mesh(tubeGeo, barkMat);
        mesh.castShadow = quality.shaderQuality !== 'unlit';
        mesh.receiveShadow = quality.shaderQuality !== 'unlit';
        liveStrokeGroupRef.current.add(mesh);

        // Live basal roots emerging as you draw the trunk upward (adapts to Palm vs Buttress vs Stilt!)
        if (
          (sculptCfg?.rootsEnabled ?? true) &&
          (sculptCfg?.autoRootsCount ?? 5) > 0 &&
          span >= 0.32
        ) {
          const activeArch =
            sculptCfg?.activeLimbArchetype ||
            (sculptCfg?.trunkBarkType === 'palm_ringed_bark' || sculptCfg?.trunkBarkType === 'palm_rings'
              ? 'palm'
              : sculptCfg?.trunkBarkType === 'bamboo_culm'
              ? 'bamboo'
              : sculptCfg?.trunkBarkType === 'cactus_ribs'
              ? 'cactus'
              : 'wood');
          const cfgRootStyle = sculptCfg?.rootStyle || 'auto';
          const previewRootStyle =
            cfgRootStyle !== 'auto'
              ? cfgRootStyle
              : activeArch === 'palm'
              ? 'palm_fibrous'
              : activeArch === 'bamboo' || activeArch === 'cactus'
              ? null
              : 'buttress_wood';

          const basePt = worldSamples[0];
          const rThick = sculptCfg?.rootThickness ?? 1.0;

          if (previewRootStyle === 'palm_fibrous') {
            const fibCount = 20;
            const lenM = Math.max(0.28, rStart * 2.2 * (sculptCfg?.rootLength ?? 1.15));
            for (let r = 0; r < fibCount; r++) {
              const ang = (r / fibCount) * Math.PI * 2 + (fastRand() - 0.5) * 0.25;
              const cA = Math.cos(ang);
              const sA = Math.sin(ang);
              const p0 = new THREE.Vector3(basePt.x + cA * rStart * 0.88, 0.14, basePt.z + sA * rStart * 0.88);
              const p1 = new THREE.Vector3(basePt.x + cA * lenM * 0.65, 0.05, basePt.z + sA * lenM * 0.65);
              const p2 = new THREE.Vector3(basePt.x + cA * lenM, -0.02, basePt.z + sA * lenM);
              const fibGeo = buildOrganicDeformedVineTube([p0, p1, p2], {
                rStart: Math.max(0.008, rStart * 0.05 * rThick),
                rEnd: 0.003,
                tubularSegs: 4,
                radialSegs: 4,
                deformation: 0.25,
                colBaseHex: colRoot,
                colSecondaryHex: colSec,
                secondaryBlend: 0.2,
                rand: fastRand,
              });
              liveStrokeGroupRef.current.add(new THREE.Mesh(fibGeo, barkMat));
            }
          } else if (previewRootStyle === 'stilt_arch') {
            const stCount = Math.min(12, Math.max(4, Math.round((sculptCfg?.autoRootsCount ?? 5) * 2)));
            const rLenBase = Math.max(0.42, rStart * 3.0 * (sculptCfg?.rootLength ?? 1.15));
            for (let r = 0; r < stCount; r++) {
              const ang = (r / stCount) * Math.PI * 2 + (fastRand() - 0.5) * 0.2;
              const cA = Math.cos(ang);
              const sA = Math.sin(ang);
              const startY = Math.min(span * 0.35, Math.max(0.28, rStart * (1.4 + (r % 2) * 0.9)));
              const p0 = new THREE.Vector3(basePt.x + cA * rStart * 0.55, startY, basePt.z + sA * rStart * 0.55);
              const p1 = new THREE.Vector3(basePt.x + cA * rLenBase * 0.55, startY * 0.65, basePt.z + sA * rLenBase * 0.55);
              const p2 = new THREE.Vector3(basePt.x + cA * rLenBase, -0.04, basePt.z + sA * rLenBase);
              const stGeo = buildOrganicDeformedVineTube([p0, p1, p2], {
                rStart: Math.max(0.015, rStart * 0.2 * rThick),
                rEnd: Math.max(0.008, rStart * 0.08 * rThick),
                tubularSegs: 5,
                radialSegs: 5,
                deformation: 0.25,
                colBaseHex: colRoot,
                colSecondaryHex: colSec,
                secondaryBlend: 0.24,
                rand: fastRand,
              });
              liveStrokeGroupRef.current.add(new THREE.Mesh(stGeo, barkMat));
            }
          } else if (previewRootStyle === 'buttress_wood') {
            const rCount = Math.min(8, Math.max(1, Math.round(sculptCfg?.autoRootsCount ?? 5)));
            const rLenBase = Math.max(0.45, rStart * 3.8 * (sculptCfg?.rootLength ?? 1.15));
            for (let r = 0; r < rCount; r++) {
              const ang = (r / rCount) * Math.PI * 2 + (fastRand() - 0.5) * 0.25;
              const cA = Math.cos(ang);
              const sA = Math.sin(ang);
              const p0 = new THREE.Vector3(
                basePt.x + cA * rStart * 0.35,
                Math.min(0.18, span * 0.15),
                basePt.z + sA * rStart * 0.35
              );
              const p1 = new THREE.Vector3(
                basePt.x + cA * rLenBase * 0.48,
                0.05,
                basePt.z + sA * rLenBase * 0.48
              );
              const p2 = new THREE.Vector3(
                basePt.x + cA * rLenBase,
                -0.04,
                basePt.z + sA * rLenBase
              );
              const rootGeo = buildOrganicDeformedVineTube([p0, p1, p2], {
                rStart: Math.max(0.02, rStart * 0.4 * rThick),
                rEnd: Math.max(0.008, rStart * 0.07 * rThick),
                tubularSegs: 6,
                radialSegs: 5,
                deformation: 0.35,
                colBaseHex: colRoot,
                colSecondaryHex: colSec,
                secondaryBlend: 0.24,
                rand: fastRand,
              });
              const rMesh = new THREE.Mesh(rootGeo, barkMat);
              liveStrokeGroupRef.current.add(rMesh);
            }
          }
        }
      } else if (freehandTool === 'sculpt_branch' && snap) {
        worldSamples[0].copy(snap.worldPos);
        const span = worldSamples[worldSamples.length - 1].distanceTo(worldSamples[0]);
        if (span < 0.06) return;
        const rStart = THREE.MathUtils.clamp(
          snap.radiusAtT * 0.68 * brushScale,
          0.012,
          Math.max(0.02, snap.radiusAtT * 0.92)
        );
        const rEnd = Math.max(0.005, rStart * 0.35);
        const bGeo = buildOrganicDeformedVineTube(worldSamples, {
          rStart,
          rEnd,
          tubularSegs: 11,
          radialSegs: 7,
          deformation: 0.25,
          colBaseHex: colTrunk,
          colSecondaryHex: colSec,
          secondaryBlend: 0.26,
          rand: fastRand,
        });
        const bMesh = new THREE.Mesh(bGeo, barkMat);
        bMesh.castShadow = quality.shaderQuality !== 'unlit';
        bMesh.receiveShadow = quality.shaderQuality !== 'unlit';
        liveStrokeGroupRef.current.add(bMesh);
      } else if (freehandTool === 'sculpt_root') {
        const origin = snap ? snap.worldPos.clone() : new THREE.Vector3(0, 0.14, 0);
        const rootPts = worldSamples.map((v, idx) => {
          const u = idx / Math.max(1, worldSamples.length - 1);
          if (idx === 0) return new THREE.Vector3(origin.x, Math.max(0.06, origin.y), origin.z);
          const archY =
            idx === worldSamples.length - 1 ? -0.04 : Math.max(0.01, origin.y * (1 - u) * 0.72);
          return new THREE.Vector3(v.x, archY, v.z);
        });
        const rBase = snap ? snap.radiusAtT * 0.48 : 0.12;
        const rStart = THREE.MathUtils.clamp(rBase * brushScale, 0.02, 0.4);
        const rGeo = buildOrganicDeformedVineTube(rootPts, {
          rStart,
          rEnd: Math.max(0.008, rStart * 0.18),
          tubularSegs: 9,
          radialSegs: 6,
          deformation: 0.38,
          colBaseHex: colRoot,
          colSecondaryHex: colSec,
          secondaryBlend: 0.26,
          rand: fastRand,
          flareEnd: true,
        });
        const rMesh = new THREE.Mesh(rGeo, barkMat);
        liveStrokeGroupRef.current.add(rMesh);
      }

      requestViewportRender();
    };

    const emitSurfaceBrushAt = (
      clientX: number,
      clientY: number,
      shiftKey: boolean,
      isDragMove: boolean
    ) => {
      const now = performance.now();
      if (isDragMove && now - lastSurfaceStampMsRef.current <= 85) return;
      const hit = raycastTreeSurfaceHit(clientX, clientY);
      const cfg = paramsRef.current.sculptTree;
      if (!hit || !cfg) return;

      const hitPos = new THREE.Vector3(hit.x, hit.y, hit.z);
      if (isDragMove && lastSculptHitPosRef.current) {
        const minStep = Math.max(0.025, surfaceSculptRadius * 0.25);
        if (hitPos.distanceTo(lastSculptHitPosRef.current) < minStep && now - lastSurfaceStampMsRef.current <= 240) {
          return;
        }
      }

      lastSurfaceStampMsRef.current = now;
      lastSculptHitPosRef.current = hitPos.clone();

      const resolvedLimbs = getResolvedLimbs();
      const limbsToSearch =
        resolvedLimbs.length > 0
          ? resolvedLimbs
          : cfg.limbs
              .filter((l) => l.kind !== 'root' && l.points && l.points.length >= 2)
              .map((l) => ({
                id: l.id,
                kind: l.kind,
                curve: new THREE.CatmullRomCurve3(l.points.map((p) => new THREE.Vector3(p.x, p.y, p.z))),
              }));

      let bestLimbId = limbsToSearch[0]?.id || 'trunk_1';
      let bestT = 0.5;
      let bestAngleRad = 0;
      let bestDistSq = Infinity;

      for (const limb of limbsToSearch) {
        if (limb.kind === 'root') continue;
        const curve = limb.curve;
        const SAMPLES = 56;
        let prevTan = curve.getTangentAt(0).normalize();
        let frameNormal = new THREE.Vector3(0, 0, 1);
        if (Math.abs(prevTan.dot(frameNormal)) > 0.9) frameNormal.set(1, 0, 0);
        frameNormal.crossVectors(prevTan, frameNormal).normalize();

        let prevPt = curve.getPointAt(0);
        let prevFrameN = frameNormal.clone();
        for (let s = 1; s <= SAMPLES; s++) {
          const t1 = s / SAMPLES;
          const t0 = (s - 1) / SAMPLES;
          const pt1 = curve.getPointAt(t1);
          const tan1 = curve.getTangentAt(t1).normalize();
          const rotAxis = new THREE.Vector3().crossVectors(prevTan, tan1);
          if (rotAxis.lengthSq() > 1e-8) {
            rotAxis.normalize();
            const angRot = Math.acos(THREE.MathUtils.clamp(prevTan.dot(tan1), -1, 1));
            frameNormal.applyAxisAngle(rotAxis, angRot).normalize();
          }

          const seg = pt1.clone().sub(prevPt);
          const segLenSq = seg.lengthSq();
          const frac =
            segLenSq > 1e-8
              ? THREE.MathUtils.clamp(hitPos.clone().sub(prevPt).dot(seg) / segLenSq, 0, 1)
              : 0;
          const projPt = prevPt.clone().lerp(pt1, frac);
          const dSq = projPt.distanceToSquared(hitPos);
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            bestLimbId = limb.id;
            bestT = THREE.MathUtils.lerp(t0, t1, frac);
            const tanInterp = prevTan.clone().lerp(tan1, frac).normalize();
            const normInterp = prevFrameN.clone().lerp(frameNormal, frac).normalize();
            normInterp.addScaledVector(tanInterp, -normInterp.dot(tanInterp)).normalize();
            const frameBinorm = new THREE.Vector3().crossVectors(tanInterp, normInterp).normalize();
            const toHit = hitPos.clone().sub(projPt);
            bestAngleRad = Math.atan2(toHit.dot(frameBinorm), toHit.dot(normInterp));
            if (bestAngleRad < 0) bestAngleRad += Math.PI * 2;
          }

          prevPt = pt1;
          prevTan = tan1;
          prevFrameN = frameNormal.clone();
        }
      }

      if (freehandTool === 'paint_detail' && onAddLocalDetailZone) {
        onAddLocalDetailZone({
          id: `dz_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
          limbId: bestLimbId,
          t: THREE.MathUtils.clamp(bestT, 0.02, 0.98),
          angleRad: bestAngleRad,
          radiusM: Math.max(0.08, surfaceSculptRadius),
          level: shiftKey ? 2 : 1,
        });
      } else if (freehandTool === 'surface_sculpt' && onAddSurfaceSculptStamp) {
        const effMode: SurfaceSculptMode = shiftKey
          ? surfaceSculptMode === 'add'
            ? 'subtract'
            : 'add'
          : surfaceSculptMode;
        onAddSurfaceSculptStamp({
          id: `sc_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
          limbId: bestLimbId,
          t: THREE.MathUtils.clamp(bestT, 0.02, 0.98),
          angleRad: bestAngleRad,
          radiusM: Math.max(0.06, surfaceSculptRadius),
          falloff: THREE.MathUtils.clamp(surfaceSculptFalloff, 0.15, 0.92),
          mode: effMode,
          strength: THREE.MathUtils.clamp(surfaceSculptStrength, 0.05, 1.0),
        });
      }
    };

    const handleFreehandPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (freehandTool === 'none') return;
      const isPan = e.button === 1 || (e.button === 2 && (e.shiftKey || e.ctrlKey));
      if (isPan) {
        e.preventDefault();
        e.stopPropagation();
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {}
        isPanningRef.current = true;
        lastPanMousePosRef.current = { x: e.clientX, y: e.clientY };
        return;
      }
      if (e.button === 2) {
        e.preventDefault();
        e.stopPropagation();
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {}
        isRightMouseOrbitingRef.current = true;
        setIsRightMouseOrbiting(true);
        lastRightMousePosRef.current = { x: e.clientX, y: e.clientY };
        return;
      }
      if (e.button !== 0) return;
      e.stopPropagation();
      e.currentTarget.setPointerCapture(e.pointerId);
      isDrawingFreehandRef.current = true;
      const rect = e.currentTarget.getBoundingClientRect();
      const localPt = { x: e.clientX - rect.left, y: e.clientY - rect.top };

      if (freehandTool === 'spline_draw') {
        drawnScreenPtsRef.current = [localPt];
        redrawFreehandOverlay(localPt);
      } else if (freehandTool === 'trim_brush') {
        redrawFreehandOverlay(localPt);
        const worldPt = screenToWorldOnTreePlane(e.clientX, e.clientY, true);
        if (worldPt && onAddTrimSphere) {
          lastTrimEmitTimeRef.current = performance.now();
          onAddTrimSphere({
            x: Number(worldPt.x.toFixed(2)),
            y: Number(worldPt.y.toFixed(2)),
            z: Number(worldPt.z.toFixed(2)),
            r: trimBrushRadiusM,
          });
        }
      } else if (freehandTool === 'ivy_seed') {
        redrawFreehandOverlay(localPt);
        const hitSeed = raycastTreeSurfaceHit(e.clientX, e.clientY);
        if (hitSeed && onAddIvySeedPoint) {
          onAddIvySeedPoint(hitSeed);
        }
      } else if (freehandTool === 'wood_knot') {
        redrawFreehandOverlay(localPt);
        const cfg = paramsRef.current.sculptTree;
        const manualKnots = cfg?.knots?.manualKnots || [];

        // Check if clicking near an existing knot marker to delete it
        if (manualKnots.length > 0 && onRemoveWoodKnot) {
          const limbs = getResolvedLimbs();
          let clickedKnotId: string | null = null;
          for (const mk of manualKnots) {
            const limb = limbs.find((l) => l.id === mk.limbId);
            if (!limb || limb.points.length < 2) continue;
            const curve = new THREE.CatmullRomCurve3(
              limb.points.map((p) => new THREE.Vector3(p.x, p.y, p.z))
            );
            const pt = curve.getPointAt(mk.t);
            const tan = curve.getTangentAt(mk.t).normalize();
            let norm = new THREE.Vector3(0, 0, 1);
            if (Math.abs(tan.dot(norm)) > 0.9) norm.set(1, 0, 0);
            norm.crossVectors(tan, norm).normalize();
            const binorm = new THREE.Vector3().crossVectors(tan, norm).normalize();
            const radialDir = norm
              .clone()
              .multiplyScalar(Math.cos(mk.angleRad))
              .addScaledVector(binorm, Math.sin(mk.angleRad))
              .normalize();
            const limbR = THREE.MathUtils.lerp(limb.radiusStart, limb.radiusEnd, mk.t);
            const worldPos = pt.clone().addScaledVector(radialDir, limbR * 1.04);
            const sp = projectWorldToScreen(worldPos);
            if (sp && Math.hypot(sp.x - localPt.x, sp.y - localPt.y) < 18) {
              clickedKnotId = mk.id;
              break;
            }
          }
          if (clickedKnotId) {
            onRemoveWoodKnot(clickedKnotId);
            return;
          }
        }

        const hit = raycastTreeSurfaceHit(e.clientX, e.clientY);
        if (hit && onAddWoodKnot && paramsRef.current.sculptTree) {
          const cfg = paramsRef.current.sculptTree;
          const hitPos = new THREE.Vector3(hit.x, hit.y, hit.z);
          const resolvedLimbs = getResolvedLimbs();

          let bestLimbId = resolvedLimbs[0]?.id || cfg.limbs[0]?.id || 'trunk_1';
          let bestT = 0.5;
          let bestAngleRad = 0;
          let bestDistSq = Infinity;
          let isTrunk = true;

          // Match against the ACTUAL resolved/scaled 3D limbs using the EXACT SAME Parallel-Transport frame
          // as buildRealisticWoodLimbTube so the knot lands 100% pixel-exact under the cursor!
          const limbsToSearch =
            resolvedLimbs.length > 0
              ? resolvedLimbs
              : cfg.limbs
                  .filter((l) => l.kind !== 'root' && l.points && l.points.length >= 2)
                  .map((l) => ({
                    id: l.id,
                    kind: l.kind,
                    curve: new THREE.CatmullRomCurve3(
                      l.points.map((p) => new THREE.Vector3(p.x, p.y, p.z))
                    ),
                  }));

          for (const limb of limbsToSearch) {
            if (limb.kind === 'root') continue;
            const curve = limb.curve;
            const SAMPLES = 48;

            // Parallel-transport frame identical to buildRealisticWoodLimbTube
            let prevTan = curve.getTangentAt(0).normalize();
            let frameNormal = new THREE.Vector3(0, 0, 1);
            if (Math.abs(prevTan.dot(frameNormal)) > 0.9) frameNormal.set(1, 0, 0);
            frameNormal.crossVectors(prevTan, frameNormal).normalize();

            for (let s = 0; s <= SAMPLES; s++) {
              const t = s / SAMPLES;
              const pt = curve.getPointAt(t);
              const tan = curve.getTangentAt(t).normalize();
              const rotAxis = new THREE.Vector3().crossVectors(prevTan, tan);
              if (rotAxis.lengthSq() > 1e-8) {
                rotAxis.normalize();
                const angle = Math.acos(THREE.MathUtils.clamp(prevTan.dot(tan), -1, 1));
                frameNormal.applyAxisAngle(rotAxis, angle).normalize();
              }
              const frameBinormal = new THREE.Vector3().crossVectors(tan, frameNormal).normalize();
              prevTan = tan;

              const dSq = pt.distanceToSquared(hitPos);
              if (dSq < bestDistSq) {
                bestDistSq = dSq;
                bestLimbId = limb.id;
                bestT = t;
                isTrunk = limb.kind === 'trunk';

                const rel = hitPos.clone().sub(pt);
                const xn = rel.dot(frameNormal);
                const zb = rel.dot(frameBinormal);
                let a = Math.atan2(zb, xn);
                if (a < 0) a += Math.PI * 2;
                bestAngleRad = a;
              }
            }
          }

          const knotScale = cfg.knots?.size ?? 1.0;
          const knotDepth = cfg.knots?.holeDepth ?? 0.72;
          const knotType = cfg.knots?.knotType ?? 'callus_scar';
          const stubLen = cfg.knots?.stubLength ?? 0.55;

          onAddWoodKnot({
            id: `knot_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
            limbId: bestLimbId,
            t: THREE.MathUtils.clamp(bestT, 0.06, 0.94),
            angleRad: bestAngleRad,
            radius: (isTrunk ? 1.05 : 0.78) * knotScale,
            depth: knotDepth,
            type: knotType,
            stubLength: stubLen,
          });
        }
      } else if (freehandTool === 'surface_sculpt' || freehandTool === 'paint_detail') {
        lastSculptHitPosRef.current = null;
        emitSurfaceBrushAt(e.clientX, e.clientY, e.shiftKey, false);
      } else if (freehandTool === 'sculpt_trunk') {
        const groundPt = screenToPlane(e.clientX, e.clientY, new THREE.Plane(new THREE.Vector3(0, 1, 0), 0));
        const anchor = groundPt
          ? new THREE.Vector3(
              THREE.MathUtils.clamp(groundPt.x, -3.5, 3.5),
              0,
              THREE.MathUtils.clamp(groundPt.z, -3.5, 3.5)
            )
          : new THREE.Vector3(0, 0, 0);
        lockedPlaneRef.current = buildCameraPlaneThrough(anchor);
        drawnScreenPtsRef.current = [localPt];
        redrawFreehandOverlay(localPt);
      } else if (freehandTool === 'sculpt_branch') {
        const snap = findNearestLimbSnap(localPt.x, localPt.y, ['trunk', 'branch', 'twig'], 54, 1.0);
        activeBranchSnapRef.current = snap;
        const anchor = snap ? snap.worldPos.clone() : new THREE.Vector3(0, 0, 0);
        lockedPlaneRef.current = buildCameraPlaneThrough(anchor);
        drawnScreenPtsRef.current = [snap ? snap.screenPos : localPt];
        redrawFreehandOverlay(localPt);
      } else if (freehandTool === 'sculpt_root') {
        const snap = findNearestLimbSnap(localPt.x, localPt.y, ['trunk'], 60, 0.25);
        activeBranchSnapRef.current = snap;
        lockedPlaneRef.current = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.02);
        drawnScreenPtsRef.current = [snap ? snap.screenPos : localPt];
        redrawFreehandOverlay(localPt);
      } else if (freehandTool === 'sculpt_edit') {
        const hitNode = findNearestEditControlNodeAnyLimb(
          localPt.x,
          localPt.y,
          selectedSculptLimbId,
          26
        );
        if (hitNode) {
          draggingEditNodeRef.current = {
            limbId: hitNode.limbId,
            pointIdx: hitNode.pointIdx,
            plane: buildCameraPlaneThrough(hitNode.worldPos),
            rawOffset: hitNode.rawOffset,
            previewScreenPos: localPt,
          };
          setIsDraggingNode(true);
          if (hitNode.limbId !== selectedSculptLimbId) {
            onSelectSculptLimb?.(hitNode.limbId);
          }
          redrawFreehandOverlay(localPt);
          return;
        }
        // Click anywhere on or near a limb curve (within 36px) to immediately activate that limb!
        const snap = findNearestLimbSnap(localPt.x, localPt.y, ['trunk', 'branch', 'twig', 'root'], 36, 1.0);
        if (snap) {
          onSelectSculptLimb?.(snap.limb.id);
        } else {
          // If clicking far away into empty space, deselect so user can see all limbs
          onSelectSculptLimb?.(null);
        }
        isDrawingFreehandRef.current = false;
        setIsDraggingNode(false);
        redrawFreehandOverlay(localPt);
      }
    };

    const handleFreehandPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (freehandTool === 'none') return;
      if (isPanningRef.current && controlsRef.current) {
        const dx = e.clientX - lastPanMousePosRef.current.x;
        const dy = e.clientY - lastPanMousePosRef.current.y;
        lastPanMousePosRef.current = { x: e.clientX, y: e.clientY };
        if (dx !== 0 || dy !== 0) {
          camTransitionActiveRef.current = false;
          markUserInteraction();
          (controlsRef.current as any).pan(dx, dy);
          controlsRef.current.update();
          requestViewportRender();
          redrawFreehandOverlay();
        }
        return;
      }
      if (isRightMouseOrbitingRef.current && controlsRef.current) {
        const dx = e.clientX - lastRightMousePosRef.current.x;
        const dy = e.clientY - lastRightMousePosRef.current.y;
        lastRightMousePosRef.current = { x: e.clientX, y: e.clientY };
        if (dx !== 0 || dy !== 0) {
          const elemH = rendererRef.current?.domElement.clientHeight || window.innerHeight;
          const factor = (2 * Math.PI) / Math.max(200, elemH);
          camTransitionActiveRef.current = false;
          markUserInteraction();
          controlsRef.current.rotateLeft(dx * factor);
          controlsRef.current.rotateUp(dy * factor);
          controlsRef.current.update();
          requestViewportRender();
          redrawFreehandOverlay();
        }
        return;
      }
      const rect = e.currentTarget.getBoundingClientRect();
      const localPt = { x: e.clientX - rect.left, y: e.clientY - rect.top };

      // Update SpeedTree v9 3D Double-Ring Brush Gizmo position & surface normal alignment on hover/drag
      if (
        (freehandTool === 'surface_sculpt' || freehandTool === 'paint_detail') &&
        brushRingGizmoRef.current &&
        cameraRef.current &&
        rendererRef.current &&
        treeGroupRef.current
      ) {
        const rRect = rendererRef.current.domElement.getBoundingClientRect();
        const ndcX = ((e.clientX - rRect.left) / Math.max(1, rRect.width)) * 2 - 1;
        const ndcY = -((e.clientY - rRect.top) / Math.max(1, rRect.height)) * 2 + 1;
        const rc = new THREE.Raycaster();
        rc.setFromCamera(new THREE.Vector2(ndcX, ndcY), cameraRef.current);
        const hits = rc.intersectObject(treeGroupRef.current, true);
        const woodHit = hits.find((h) => !h.object.name.toLowerCase().includes('foliage')) || hits[0];
        if (woodHit && woodHit.face) {
          const worldNormal = woodHit.face.normal
            .clone()
            .transformDirection(woodHit.object.matrixWorld)
            .normalize();
          brushRingGizmoRef.current.position.copy(woodHit.point);
          const qAlign = new THREE.Quaternion().setFromUnitVectors(
            new THREE.Vector3(0, 0, 1),
            worldNormal
          );
          brushRingGizmoRef.current.quaternion.copy(qAlign);
          brushRingGizmoRef.current.visible = true;
        } else {
          brushRingGizmoRef.current.visible = false;
        }
        requestViewportRender();
      }

      if (!isDrawingFreehandRef.current) {
        if (freehandTool === 'sculpt_branch') {
          hoverSnapRef.current = findNearestLimbSnap(localPt.x, localPt.y, ['trunk', 'branch', 'twig'], 54, 1.0);
        } else if (freehandTool === 'sculpt_root') {
          hoverSnapRef.current = findNearestLimbSnap(localPt.x, localPt.y, ['trunk'], 60, 0.25);
        } else if (freehandTool === 'sculpt_edit') {
          const hoverHit = findNearestEditControlNodeAnyLimb(
            localPt.x,
            localPt.y,
            selectedSculptLimbId,
            24
          );
          hoverEditNodeRef.current = hoverHit
            ? { limbId: hoverHit.limbId, pointIdx: hoverHit.pointIdx }
            : null;

          if (!hoverHit) {
            // Find nearest limb curve for hover tooltip & preview
            hoverSnapRef.current = findNearestLimbSnap(
              localPt.x,
              localPt.y,
              ['trunk', 'branch', 'twig', 'root'],
              32,
              1.0
            );
          } else {
            hoverSnapRef.current = null;
          }
        } else {
          hoverSnapRef.current = null;
          hoverEditNodeRef.current = null;
        }
        redrawFreehandOverlay(localPt);
        return;
      }

      if (freehandTool === 'surface_sculpt' || freehandTool === 'paint_detail') {
        emitSurfaceBrushAt(e.clientX, e.clientY, e.shiftKey, true);
        return;
      }

      if (freehandTool === 'sculpt_edit' && draggingEditNodeRef.current) {
        const drag = draggingEditNodeRef.current;
        drag.previewScreenPos = localPt;
        const now = performance.now();
        if (now - lastSculptEmitMsRef.current >= 35) {
          const wp = screenToPlane(e.clientX, e.clientY, drag.plane);
          if (wp && onUpdateSculptLimbPoint) {
            const rawTarget = wp.clone().add(drag.rawOffset);
            lastSculptEmitMsRef.current = now;
            onUpdateSculptLimbPoint(
              drag.limbId,
              drag.pointIdx,
              {
                x: Number(rawTarget.x.toFixed(3)),
                y: Number(Math.max(-0.08, rawTarget.y).toFixed(3)),
                z: Number(rawTarget.z.toFixed(3)),
              },
              false
            );
          }
        }
        redrawFreehandOverlay(localPt);
        return;
      }

      if (
        freehandTool === 'spline_draw' ||
        freehandTool === 'sculpt_trunk' ||
        freehandTool === 'sculpt_branch' ||
        freehandTool === 'sculpt_root'
      ) {
        const pts = drawnScreenPtsRef.current;
        const last = pts[pts.length - 1];
        if (!last || Math.hypot(localPt.x - last.x, localPt.y - last.y) >= 6) {
          pts.push(localPt);
        }
        if (
          freehandTool === 'sculpt_trunk' ||
          freehandTool === 'sculpt_branch' ||
          freehandTool === 'sculpt_root'
        ) {
          updateLiveSculptStroke3D(e.currentTarget, localPt);
        }
        redrawFreehandOverlay(localPt);
      } else if (freehandTool === 'trim_brush') {
        redrawFreehandOverlay(localPt);
        const now = performance.now();
        if (now - lastTrimEmitTimeRef.current >= 70) {
          const worldPt = screenToWorldOnTreePlane(e.clientX, e.clientY, true);
          if (worldPt && onAddTrimSphere) {
            lastTrimEmitTimeRef.current = now;
            onAddTrimSphere({
              x: Number(worldPt.x.toFixed(2)),
              y: Number(worldPt.y.toFixed(2)),
              z: Number(worldPt.z.toFixed(2)),
              r: trimBrushRadiusM,
            });
          }
        }
      }
    };

    const handleFreehandPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (isPanningRef.current) {
        isPanningRef.current = false;
        try {
          e.currentTarget.releasePointerCapture(e.pointerId);
        } catch {}
        return;
      }
      if (isRightMouseOrbitingRef.current) {
        isRightMouseOrbitingRef.current = false;
        setIsRightMouseOrbiting(false);
        try {
          e.currentTarget.releasePointerCapture(e.pointerId);
        } catch {}
        return;
      }
      if (!isDrawingFreehandRef.current) return;
      isDrawingFreehandRef.current = false;
      lastSculptHitPosRef.current = null;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore pointer capture release error
      }

      if (freehandTool === 'sculpt_edit' && draggingEditNodeRef.current) {
        const drag = draggingEditNodeRef.current;
        const wp = screenToPlane(e.clientX, e.clientY, drag.plane);
        draggingEditNodeRef.current = null;
        setIsDraggingNode(false);
        if (wp && onUpdateSculptLimbPoint) {
          const rawTarget = wp.clone().add(drag.rawOffset);
          onUpdateSculptLimbPoint(
            drag.limbId,
            drag.pointIdx,
            {
              x: Number(rawTarget.x.toFixed(3)),
              y: Number(Math.max(-0.08, rawTarget.y).toFixed(3)),
              z: Number(rawTarget.z.toFixed(3)),
            },
            true
          );
        }
        redrawFreehandOverlay();
        return;
      }

      if (
        (freehandTool === 'sculpt_trunk' ||
          freehandTool === 'sculpt_branch' ||
          freehandTool === 'sculpt_root') &&
        drawnScreenPtsRef.current.length >= 2 &&
        onAddSculptLimb
      ) {
        let committed = false;
        const rect = e.currentTarget.getBoundingClientRect();
        const rawScreen = drawnScreenPtsRef.current;
        const plane = lockedPlaneRef.current || new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
        const SAMPLE_N = freehandTool === 'sculpt_trunk' ? 8 : 6;
        const worldSamples: THREE.Vector3[] = [];
        for (let i = 0; i < SAMPLE_N; i++) {
          const u = i / Math.max(1, SAMPLE_N - 1);
          const fIdx = u * (rawScreen.length - 1);
          const i0 = Math.floor(fIdx);
          const i1 = Math.min(rawScreen.length - 1, i0 + 1);
          const frac = fIdx - i0;
          const sx = THREE.MathUtils.lerp(rawScreen[i0].x, rawScreen[i1].x, frac);
          const sy = THREE.MathUtils.lerp(rawScreen[i0].y, rawScreen[i1].y, frac);
          const wp = screenToPlane(rect.left + sx, rect.top + sy, plane);
          if (wp) worldSamples.push(wp);
        }

        const snap = activeBranchSnapRef.current;
        activeBranchSnapRef.current = null;
        lockedPlaneRef.current = null;

        if (worldSamples.length >= 2) {
          const brushScale = Math.max(0.35, (sculptBrushRadius || 0.24) / 0.24);
          if (freehandTool === 'sculpt_trunk' || (freehandTool === 'sculpt_branch' && !snap)) {
            // Preserve exact drawing order; only reverse if the user drew from top to bottom
            if (worldSamples[0].y > worldSamples[worldSamples.length - 1].y + 0.25) {
              worldSamples.reverse();
            }
            worldSamples[0].y = 0;
            const span = worldSamples[worldSamples.length - 1].distanceTo(worldSamples[0]);
            if (span >= 0.28) {
              const rStart = Number(THREE.MathUtils.clamp(sculptBrushRadius || 0.24, 0.06, 3.5).toFixed(3));
              committed = true;
              onAddSculptLimb({
                id: `sculpt_${Date.now().toString(36)}_${Math.floor(Math.random() * 999)}`,
                kind: 'trunk',
                parentId: null,
                parentT: 0,
                level: 0,
                points: worldSamples.map((v) => ({
                  x: Number(v.x.toFixed(3)),
                  y: Number(Math.max(0, v.y).toFixed(3)),
                  z: Number(v.z.toFixed(3)),
                })),
                radiusStart: rStart,
                radiusEnd: Number(Math.max(0.025, rStart * 0.36).toFixed(3)),
                gnarl: 0.28,
                gravityWeight: 0,
              });
            }
          } else if (freehandTool === 'sculpt_branch' && snap) {
            worldSamples[0].copy(snap.worldPos);
            const span = worldSamples[worldSamples.length - 1].distanceTo(worldSamples[0]);
            if (span >= 0.16) {
              const nextLevel = snap.limb.level + 1;
              const isForkTip = snap.t >= 0.85;
              const maxRatio = isForkTip ? 0.88 : 0.70;
              const rStart = Number(
                THREE.MathUtils.clamp(snap.radiusAtT * 0.62 * brushScale, 0.012, snap.radiusAtT * maxRatio).toFixed(3)
              );
              committed = true;
              onAddSculptLimb({
                id: `sculpt_${Date.now().toString(36)}_${Math.floor(Math.random() * 999)}`,
                kind: nextLevel >= 2 ? 'twig' : 'branch',
                parentId: snap.limb.id,
                parentT: Number(snap.t.toFixed(3)),
                level: nextLevel,
                points: worldSamples.map((v, idx) => ({
                  x: Number(v.x.toFixed(3)),
                  y: Number(Math.max(idx === 0 ? 0 : 0.08, v.y).toFixed(3)),
                  z: Number(v.z.toFixed(3)),
                })),
                radiusStart: rStart,
                radiusEnd: Number(Math.max(0.005, rStart * 0.35).toFixed(3)),
                gnarl: 0.3,
                gravityWeight: 0,
              });
            }
          } else if (freehandTool === 'sculpt_root') {
            const origin = snap ? snap.worldPos.clone() : new THREE.Vector3(0, 0.14, 0);
            const rootPts = worldSamples.map((v, idx) => {
              const u = idx / Math.max(1, worldSamples.length - 1);
              if (idx === 0) return { x: Number(origin.x.toFixed(3)), y: Number(Math.max(0.06, origin.y).toFixed(3)), z: Number(origin.z.toFixed(3)) };
              const archY = idx === worldSamples.length - 1 ? -0.04 : Math.max(0.01, origin.y * (1 - u) * 0.72);
              return { x: Number(v.x.toFixed(3)), y: Number(archY.toFixed(3)), z: Number(v.z.toFixed(3)) };
            });
            const rBase = snap ? snap.radiusAtT * 0.48 : 0.12;
            const rStart = Number(THREE.MathUtils.clamp(rBase * brushScale, 0.02, 0.4).toFixed(3));
            committed = true;
            onAddSculptLimb({
              id: `sculpt_${Date.now().toString(36)}_${Math.floor(Math.random() * 999)}`,
              kind: 'root',
              parentId: snap ? snap.limb.id : null,
              parentT: snap ? Number(snap.t.toFixed(3)) : 0,
              level: 0,
              points: rootPts,
              radiusStart: rStart,
              radiusEnd: Number(Math.max(0.008, rStart * 0.18).toFixed(3)),
              gnarl: 0.42,
              gravityWeight: 0,
            });
          }
        }
        if (!committed) {
          clearLiveStrokeGroup();
          requestViewportRender();
        }
        drawnScreenPtsRef.current = [];
        redrawFreehandOverlay();
        return;
      }

      clearLiveStrokeGroup();

      if (freehandTool === 'spline_draw' && drawnScreenPtsRef.current.length >= 3) {
        const rect = e.currentTarget.getBoundingClientRect();
        const rawScreen = drawnScreenPtsRef.current;
        // Sample 5 evenly spaced points along the drawn curve and project to 3D tree plane
        const SAMPLE_N = 5;
        const worldSamples: THREE.Vector3[] = [];
        for (let i = 0; i < SAMPLE_N; i++) {
          const idx = Math.min(
            rawScreen.length - 1,
            Math.round((i / (SAMPLE_N - 1)) * (rawScreen.length - 1))
          );
          const sp = rawScreen[idx];
          const wp = screenToWorldOnTreePlane(rect.left + sp.x, rect.top + sp.y, false);
          if (wp) worldSamples.push(wp);
        }

        if (worldSamples.length >= 2 && onFreehandSplineChange) {
          // Sort from lowest Y (base) to highest Y (apex) and normalize relative to first point & tree height
          worldSamples.sort((a, b) => a.y - b.y);
          const basePt = worldSamples[0].clone();
          const topPt = worldSamples[worldSamples.length - 1].clone();
          const spanY = Math.max(1.2, topPt.y - basePt.y, params.height * 0.65);

          const normalizedPts: FreehandSplinePoint[] = worldSamples.map((wp, idx) => {
            if (idx === 0) return { x: 0, y: 0, z: 0 };
            const yNorm = THREE.MathUtils.clamp((wp.y - basePt.y) / spanY, 0.05, 1.0);
            const xNorm = THREE.MathUtils.clamp((wp.x - basePt.x) / spanY, -0.82, 0.82);
            const zNorm = THREE.MathUtils.clamp((wp.z - basePt.z) / spanY, -0.82, 0.82);
            return {
              x: Number(xNorm.toFixed(3)),
              y: Number(yNorm.toFixed(3)),
              z: Number(zNorm.toFixed(3)),
            };
          });
          onFreehandSplineChange(normalizedPts);
        }
      }

      if (drawnScreenPtsRef.current.length <= 2 && selectedPartRef.current !== null) {
        onBackgroundClickRef.current?.();
      }
      drawnScreenPtsRef.current = [];
      redrawFreehandOverlay();
    };

    const handleFreehandWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
      e.preventDefault();
      e.stopPropagation();
      const controls = controlsRef.current;
      if (controls && controls.enabled !== false && controls.enableZoom !== false) {
        camTransitionActiveRef.current = false;
        markUserInteraction();
        const zoomScale = Math.pow(0.95, controls.zoomSpeed || 1.0);
        if (e.deltaY < 0) {
          controls.dollyIn(zoomScale);
        } else if (e.deltaY > 0) {
          controls.dollyOut(zoomScale);
        }
        controls.update();
        requestViewportRender();
        redrawFreehandOverlay();
      }
    };

    const handleDropCanvas = (e: React.DragEvent) => {
      e.preventDefault();
      const barkId = e.dataTransfer.getData('application/arborea-bark');
      const shaderKind = e.dataTransfer.getData('application/arborea-shader-kind') || (barkId ? 'bark' : '');
      const shaderId = barkId || e.dataTransfer.getData('application/arborea-shader-id') || e.dataTransfer.getData('text/plain');
      if (!shaderId) return;

      let hitPart: ViewportHitPart | null = null;
      const cam = cameraRef.current;
      const canvas = rendererRef.current?.domElement;
      if (canvas && cam && treeGroupRef.current) {
        const rect = canvas.getBoundingClientRect();
        const ndc = new THREE.Vector2(
          ((e.clientX - rect.left) / rect.width) * 2 - 1,
          -((e.clientY - rect.top) / rect.height) * 2 + 1
        );
        const raycaster = new THREE.Raycaster();
        raycaster.setFromCamera(ndc, cam);
        const hits = raycaster.intersectObject(treeGroupRef.current, true);
        if (hits.length > 0) {
          const hitObj = hits[0].object;
          const objName = (hitObj.name || '').toLowerCase();
          if (objName.includes('root')) {
            hitPart = 'roots';
          } else if (
            objName.includes('foliage') ||
            objName.includes('leav') ||
            objName.includes('canopy') ||
            objName.includes('flower')
          ) {
            hitPart = 'canopy';
          } else {
            hitPart = 'trunk';
          }
        }
      }

      if (onDropShader) {
        onDropShader(hitPart, shaderKind, shaderId);
      }
    };

    return (
      <div
        onContextMenu={(e) => e.preventDefault()}
        onDragOver={(e) => {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
        }}
        onDrop={handleDropCanvas}
        className="w-full h-full relative overflow-hidden select-none"
      >
        <div ref={mountRef} className="w-full h-full" />
        {freehandTool !== 'none' && (
          <canvas
            ref={freehandCanvasRef}
            onContextMenu={(e) => e.preventDefault()}
            onDragOver={(e) => {
              e.preventDefault();
              e.dataTransfer.dropEffect = 'copy';
            }}
            onDrop={handleDropCanvas}
            onWheel={handleFreehandWheel}
            onPointerDown={handleFreehandPointerDown}
            onPointerMove={handleFreehandPointerMove}
            onPointerUp={handleFreehandPointerUp}
            onPointerCancel={handleFreehandPointerUp}
            className={`absolute inset-0 w-full h-full z-20 ${
              isSpaceOrbiting ? 'pointer-events-none' : ''
            } ${
              isRightMouseOrbiting
                ? 'cursor-grabbing'
                : freehandTool === 'sculpt_edit'
                ? isDraggingNode
                  ? 'cursor-grabbing'
                  : 'cursor-grab'
                : freehandTool === 'spline_draw' ||
                  freehandTool === 'ivy_seed' ||
                  freehandTool === 'wood_knot' ||
                  freehandTool === 'sculpt_trunk' ||
                  freehandTool === 'sculpt_branch' ||
                  freehandTool === 'sculpt_root'
                ? 'cursor-crosshair'
                : 'cursor-cell'
            }`}
          />
        )}
      </div>
    );
  }
);
