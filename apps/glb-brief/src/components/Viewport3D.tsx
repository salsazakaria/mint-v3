import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  Box,
  Compass,
  Grid3X3,
  RotateCcw,
  Upload,
  User,
} from 'lucide-react';
import type { SceneReport, VisualAidsState } from '../types/brief';
import {
  createHumanRefGroup,
  createPivotAxesGroup,
  disposeObject3D,
} from '../utils/threeHelpers';

interface Viewport3DProps {
  modelObject: THREE.Object3D | null;
  report: SceneReport | null;
  visualAids: VisualAidsState;
  onToggleAid: (key: keyof VisualAidsState) => void;
  onFileDrop: (file: File) => void;
  isLoading: boolean;
}

export function Viewport3D({
  modelObject,
  report,
  visualAids,
  onToggleAid,
  onFileDrop,
  isLoading,
}: Viewport3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const dragCounterRef = useRef(0);

  // Refs to live Three.js objects so we never recreate WebGLRenderer on model swaps
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const modelHolderRef = useRef<THREE.Group | null>(null);
  const mountedModelRef = useRef<THREE.Object3D | null>(null);
  const reportRef = useRef<SceneReport | null>(null);
  const boundsHelperRef = useRef<THREE.Box3Helper | null>(null);
  const pivotAxesRef = useRef<THREE.Group | null>(null);
  const gridRef = useRef<THREE.GridHelper | null>(null);
  const humanRefGroupRef = useRef<THREE.Group | null>(null);

  reportRef.current = report;

  const frameCameraRef = useRef<(includeHuman?: boolean) => void>(() => {});
  const modelBoxRef = useRef<THREE.Box3>(new THREE.Box3());
  const prevHumanRefVisible = useRef(false);

  // Mount Three.js engine once
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0b0b0b');
    sceneRef.current = scene;

    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.01, 200);
    camera.position.set(1.8, 1.35, 2.2);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // Zero-network local studio lighting via RoomEnvironment + PMREMGenerator
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    roomEnv.dispose();
    pmrem.dispose();

    // Subtle crisp key & rim lights for clean depth separation on matte surfaces
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.15);
    keyLight.position.set(3.5, 5.5, 4.0);
    scene.add(keyLight);

    const fillLight = new THREE.HemisphereLight(0xd4d4d8, 0x18181b, 0.35);
    scene.add(fillLight);

    // Controls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.075;
    controls.rotateSpeed = 0.78;
    controls.zoomSpeed = 0.9;
    controls.panSpeed = 0.8;
    controlsRef.current = controls;

    // Model holder group (never contains helpers)
    const modelHolder = new THREE.Group();
    modelHolder.name = '__ModelHolder__';
    scene.add(modelHolder);
    modelHolderRef.current = modelHolder;

    // 1m Grid on Y = 0
    const grid = new THREE.GridHelper(16, 16, 0x333333, 0x1a1a1a);
    grid.name = '__Helper_Grid_1m__';
    grid.position.y = 0;
    scene.add(grid);
    gridRef.current = grid;

    // Human reference silhouette (1.75m tall on Y = 0)
    const humanGroup = createHumanRefGroup();
    humanGroup.visible = false;
    scene.add(humanGroup);
    humanRefGroupRef.current = humanGroup;

    // Pivot / Axes helper at (0, 0, 0)
    const pivotAxes = createPivotAxesGroup(0.65);
    scene.add(pivotAxes);
    pivotAxesRef.current = pivotAxes;

    // ResizeObserver for crisp responsive viewport
    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(Math.floor(entry.contentRect.width), 1);
        const h = Math.max(Math.floor(entry.contentRect.height), 1);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(w, h, false);
      }
    });
    resizeObserver.observe(container);

    // Animation loop
    let rafId = 0;
    const renderLoop = () => {
      rafId = window.requestAnimationFrame(renderLoop);
      controls.update();
      renderer.render(scene, camera);
    };
    renderLoop();

    // Dev-only debug hook (dead-code eliminated in production builds)
    if (import.meta.env.DEV) {
      const computeNdcBounds = (obj: THREE.Object3D | null) => {
        if (!obj) return null;
        obj.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(obj);
        if (box.isEmpty()) return null;
        camera.updateMatrixWorld(true);
        camera.updateProjectionMatrix();

        const xs = [box.min.x, box.max.x];
        const ys = [box.min.y, box.max.y];
        const zs = [box.min.z, box.max.z];
        let minX = Infinity;
        let maxX = -Infinity;
        let minY = Infinity;
        let maxY = -Infinity;
        let minZ = Infinity;
        let maxZ = -Infinity;

        const corner = new THREE.Vector3();
        for (const x of xs) {
          for (const y of ys) {
            for (const z of zs) {
              corner.set(x, y, z).project(camera);
              if (corner.x < minX) minX = corner.x;
              if (corner.x > maxX) maxX = corner.x;
              if (corner.y < minY) minY = corner.y;
              if (corner.y > maxY) maxY = corner.y;
              if (corner.z < minZ) minZ = corner.z;
              if (corner.z > maxZ) maxZ = corner.z;
            }
          }
        }
        const r4 = (v: number) => Math.round(v * 10000) / 10000;
        const allInside =
          minX >= -1 &&
          maxX <= 1 &&
          minY >= -1 &&
          maxY <= 1 &&
          minZ >= -1 &&
          maxZ <= 1;
        return {
          minX: r4(minX),
          maxX: r4(maxX),
          minY: r4(minY),
          maxY: r4(maxY),
          minZ: r4(minZ),
          maxZ: r4(maxZ),
          allInside,
        };
      };

      (window as unknown as Record<string, unknown>).__glbBriefDebug = {
        getReport: () => reportRef.current,
        getCamera: () => ({
          position: [camera.position.x, camera.position.y, camera.position.z],
          target: [controls.target.x, controls.target.y, controls.target.z],
          near: camera.near,
          far: camera.far,
          fov: camera.fov,
        }),
        setCamera: (
          pos: [number, number, number],
          target: [number, number, number],
        ) => {
          camera.position.set(pos[0], pos[1], pos[2]);
          controls.target.set(target[0], target[1], target[2]);
          camera.updateMatrixWorld(true);
          controls.update();
          renderer.render(scene, camera);
        },
        getModelInfo: () => {
          const rep = reportRef.current;
          const obj = mountedModelRef.current;
          return {
            sizeMeters: rep?.dimensionsMeters ?? { x: 0, y: 0, z: 0 },
            minY: rep?.minY ?? 0,
            pivotOffset: rep?.pivotOffset ?? { x: 0, z: 0, distance: 0 },
            meshCount: rep?.meshCount ?? 0,
            materialCount: rep?.uniqueMaterialCount ?? 0,
            triangleCount: rep?.triangleCount ?? 0,
            ndcBounds: computeNdcBounds(obj),
          };
        },
        getMemory: () => ({
          geometries: renderer.info.memory.geometries,
          textures: renderer.info.memory.textures,
        }),
      };
    }

    return () => {
      if (import.meta.env.DEV) {
        delete (window as unknown as Record<string, unknown>).__glbBriefDebug;
      }
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      controls.dispose();

      if (boundsHelperRef.current) {
        scene.remove(boundsHelperRef.current);
        disposeObject3D(boundsHelperRef.current);
        boundsHelperRef.current = null;
      }
      if (pivotAxesRef.current) {
        scene.remove(pivotAxesRef.current);
        disposeObject3D(pivotAxesRef.current);
        pivotAxesRef.current = null;
      }
      if (gridRef.current) {
        scene.remove(gridRef.current);
        disposeObject3D(gridRef.current);
        gridRef.current = null;
      }
      if (humanRefGroupRef.current) {
        scene.remove(humanRefGroupRef.current);
        disposeObject3D(humanRefGroupRef.current);
        humanRefGroupRef.current = null;
      }
      if (mountedModelRef.current) {
        modelHolder.clear();
        disposeObject3D(mountedModelRef.current);
        mountedModelRef.current = null;
      } else if (modelHolderRef.current) {
        modelHolderRef.current.clear();
      }
      modelHolderRef.current = null;

      envRT.dispose();
      renderer.dispose();
      rendererRef.current = null;
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      sceneRef.current = null;
      cameraRef.current = null;
      controlsRef.current = null;
    };
  }, []);

  // Swap model, rebuild BoundsBox / PivotAxes scale, position HumanRef, and auto-frame camera
  useEffect(() => {
    const scene = sceneRef.current;
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    const modelHolder = modelHolderRef.current;
    if (!scene || !camera || !controls || !modelHolder) return;

    // Detach and immediately dispose previous model GPU buffers on swap
    const previousModel = mountedModelRef.current;
    modelHolder.clear();
    if (previousModel && previousModel !== modelObject) {
      disposeObject3D(previousModel);
    }
    mountedModelRef.current = modelObject;

    if (boundsHelperRef.current) {
      scene.remove(boundsHelperRef.current);
      disposeObject3D(boundsHelperRef.current);
      boundsHelperRef.current = null;
    }

    if (pivotAxesRef.current) {
      scene.remove(pivotAxesRef.current);
      disposeObject3D(pivotAxesRef.current);
      pivotAxesRef.current = null;
    }

    const box = new THREE.Box3();
    if (modelObject) {
      modelHolder.add(modelObject);
      modelHolder.updateMatrixWorld(true);
      box.setFromObject(modelObject);
    }

    const hasValidBounds =
      !box.isEmpty() &&
      Number.isFinite(box.min.x) &&
      Number.isFinite(box.max.x) &&
      Number.isFinite(box.min.y) &&
      Number.isFinite(box.max.y) &&
      Number.isFinite(box.min.z) &&
      Number.isFinite(box.max.z);

    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    const sphere = new THREE.Sphere();

    if (hasValidBounds) {
      box.getSize(size);
      box.getCenter(center);
      box.getBoundingSphere(sphere);

      // Emerald bounds wireframe box around model alone
      const helper = new THREE.Box3Helper(box, new THREE.Color('#10b981'));
      helper.name = '__Helper_BoundsBox__';
      helper.visible = visualAids.boundsBox;
      scene.add(helper);
      boundsHelperRef.current = helper;

      // Adapt origin pivot axes proportionally to model scale (including micro < 5cm assets)
      const actualSpan = Math.max(size.x, size.y, size.z, 0.005);
      const axesGroup = createPivotAxesGroup(actualSpan * 0.65);
      axesGroup.visible = visualAids.pivotAxes;
      scene.add(axesGroup);
      pivotAxesRef.current = axesGroup;

      // Adapt 1m grid size for large models while keeping 1m cells up to 40m
      const maxSpan = Math.max(actualSpan, 0.25);
      if (gridRef.current) {
        scene.remove(gridRef.current);
        disposeObject3D(gridRef.current);
      }
      const gridSpan = Math.min(Math.max(Math.ceil(maxSpan * 6), 12), 60);
      const evenSpan = gridSpan % 2 === 0 ? gridSpan : gridSpan + 1;
      const newGrid = new THREE.GridHelper(evenSpan, evenSpan, 0x333333, 0x1a1a1a);
      newGrid.position.y = 0;
      newGrid.visible = visualAids.grid;
      scene.add(newGrid);
      gridRef.current = newGrid;

      // Position 1.75m human silhouette beside model's max.x + padding on Y = 0
      if (humanRefGroupRef.current) {
        const padding = Math.max(0.45, Math.min(maxSpan * 0.22, 1.0));
        humanRefGroupRef.current.position.set(box.max.x + padding, 0, center.z);
        humanRefGroupRef.current.visible = visualAids.humanRef;
      }
    } else {
      const axesGroup = createPivotAxesGroup(0.65);
      axesGroup.visible = visualAids.pivotAxes;
      scene.add(axesGroup);
      pivotAxesRef.current = axesGroup;

      if (humanRefGroupRef.current) {
        humanRefGroupRef.current.position.set(0.9, 0, 0);
        humanRefGroupRef.current.visible = visualAids.humanRef;
      }
    }

    modelBoxRef.current.copy(box);

    const autoFrame = (includeHuman = false) => {
      if (!hasValidBounds) {
        camera.near = 0.01;
        camera.far = 200;
        camera.position.set(1.8, 1.35, 2.2);
        controls.target.set(0, 0.5, 0);
        controls.minDistance = 0.2;
        controls.maxDistance = 40;
        camera.updateProjectionMatrix();
        controls.update();
        return;
      }

      const frameBox = box.clone();
      if (includeHuman && humanRefGroupRef.current) {
        const hx = humanRefGroupRef.current.position.x;
        const hz = humanRefGroupRef.current.position.z;
        frameBox.expandByPoint(new THREE.Vector3(hx - 0.3, 0, hz - 0.3));
        frameBox.expandByPoint(new THREE.Vector3(hx + 0.4, 1.92, hz + 0.3));
      }

      const frameCenter = new THREE.Vector3();
      const frameSphere = new THREE.Sphere();
      frameBox.getCenter(frameCenter);
      frameBox.getBoundingSphere(frameSphere);

      const radius = Math.max(frameSphere.radius, 0.005);
      const fovRad = THREE.MathUtils.degToRad(camera.fov);
      const distance = (radius / Math.sin(fovRad / 2)) * 1.18;

      const viewDir = new THREE.Vector3(0.65, 0.38, 1.0).normalize();
      camera.position.copy(frameCenter).addScaledVector(viewDir, distance);
      camera.near = Math.max(radius / 500, 0.0005);
      camera.far = Math.max(radius * 250, 80);
      camera.updateProjectionMatrix();

      controls.target.copy(frameCenter);
      controls.minDistance = Math.max(radius * 0.12, 0.005);
      controls.maxDistance = Math.max(radius * 30, 10);
      controls.update();
    };

    frameCameraRef.current = autoFrame;
    autoFrame(visualAids.humanRef);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modelObject]);

  // Sync visibility toggles and auto-frame smoothly when Human Ref is toggled
  useEffect(() => {
    if (boundsHelperRef.current) {
      boundsHelperRef.current.visible = visualAids.boundsBox;
    }
    if (pivotAxesRef.current) {
      pivotAxesRef.current.visible = visualAids.pivotAxes;
    }
    if (gridRef.current) {
      gridRef.current.visible = visualAids.grid;
    }
    if (humanRefGroupRef.current) {
      humanRefGroupRef.current.visible = visualAids.humanRef;
    }
    if (prevHumanRefVisible.current !== visualAids.humanRef) {
      prevHumanRefVisible.current = visualAids.humanRef;
      frameCameraRef.current(visualAids.humanRef);
    }
  }, [visualAids]);

  // Drag-and-drop handlers
  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current += 1;
    setIsDragging(true);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'copy';
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current -= 1;
    if (dragCounterRef.current <= 0) {
      dragCounterRef.current = 0;
      setIsDragging(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current = 0;
    setIsDragging(false);

    const file = e.dataTransfer.files?.[0];
    if (file) {
      onFileDrop(file);
    }
  };

  const dims = report && !report.isEmpty ? report.dimensionsMeters : null;

  return (
    <div
      className="relative flex-1 min-h-0 bg-[#0b0b0b] select-none overflow-hidden"
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Three.js Canvas Mount */}
      <div ref={containerRef} className="h-full w-full cursor-grab active:cursor-grabbing" />

      {/* Top-left subtle spatial readout HUD */}
      {report && (
        <div className="pointer-events-none absolute top-3 left-3 flex flex-wrap items-center gap-1.5">
          {dims ? (
            <div className="glass rounded-full px-2.5 py-1 font-mono text-[11px] text-light flex items-center gap-2">
              <span className="text-dim">W×H×D</span>
              <span>
                {dims.x.toFixed(2)} × {dims.y.toFixed(2)} × {dims.z.toFixed(2)}m
              </span>
            </div>
          ) : null}
          <div className="glass rounded-full px-2.5 py-1 font-mono text-[11px] text-light flex items-center gap-2">
            <span>{report.triangleCount.toLocaleString()} tris</span>
            <span className="text-line-strong">·</span>
            <span>{report.meshCount} {report.meshCount === 1 ? 'mesh' : 'meshes'}</span>
          </div>
        </div>
      )}

      {/* Top-right studio badge */}
      <div className="pointer-events-none absolute top-3 right-3 hidden xl:flex items-center gap-1.5 rounded-full bg-ink/75 border border-line px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.1em] text-dim">
        RoomEnv · Y-Up
      </div>

      {/* Loading overlay */}
      {isLoading && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-ink/70 backdrop-blur-xs">
          <div className="glass rounded-xl px-4 py-3 flex items-center gap-3">
            <span className="dot-live" />
            <span className="font-mono text-xs text-white tracking-wide">
              Parsing .GLB locally...
            </span>
          </div>
        </div>
      )}

      {/* Full-pane Drag-and-Drop Overlay */}
      {isDragging && (
        <div className="absolute inset-2 z-30 flex flex-col items-center justify-center rounded-xl border border-dashed border-white/60 bg-ink/85 backdrop-blur-md transition-opacity">
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-control border border-line-strong mb-3">
            <Upload className="h-5 w-5 text-white" />
          </div>
          <p className="text-sm font-medium text-white">Drop .GLB to inspect locally</p>
          <p className="mt-1 font-mono text-[11px] text-muted">
            Zero upload · parsed in-memory via GLTFLoader
          </p>
        </div>
      )}

      {/* Floating bottom-center visual aid toolbar */}
      <div className="absolute bottom-3 left-1/2 z-10 -translate-x-1/2 max-w-[96%]">
        <div className="glass rounded-full p-1 flex items-center gap-0.5">
          <ToolbarButton
            label="Reset Camera"
            shortLabel="Reset"
            icon={<RotateCcw className="h-3.5 w-3.5 shrink-0" />}
            active={false}
            onClick={() => frameCameraRef.current(visualAids.humanRef)}
          />
          <span className="mx-0.5 h-4 w-px bg-line-control shrink-0" />
          <ToolbarButton
            label="Bounds Box"
            shortLabel="Bounds"
            icon={<Box className="h-3.5 w-3.5 shrink-0" />}
            active={visualAids.boundsBox}
            onClick={() => onToggleAid('boundsBox')}
          />
          <ToolbarButton
            label="Pivot / Axes"
            shortLabel="Pivot"
            icon={<Compass className="h-3.5 w-3.5 shrink-0" />}
            active={visualAids.pivotAxes}
            onClick={() => onToggleAid('pivotAxes')}
          />
          <ToolbarButton
            label="Grid (1m)"
            shortLabel="Grid 1m"
            icon={<Grid3X3 className="h-3.5 w-3.5 shrink-0" />}
            active={visualAids.grid}
            onClick={() => onToggleAid('grid')}
          />
          <ToolbarButton
            label="Human Ref (1.75m)"
            shortLabel="1.75m Ref"
            icon={<User className="h-3.5 w-3.5 shrink-0" />}
            active={visualAids.humanRef}
            onClick={() => onToggleAid('humanRef')}
          />
        </div>
      </div>
    </div>
  );
}

interface ToolbarButtonProps {
  label: string;
  shortLabel: string;
  icon: React.ReactNode;
  active: boolean;
  onClick: () => void;
}

function ToolbarButton({
  label,
  shortLabel,
  icon,
  active,
  onClick,
}: ToolbarButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      title={label}
      className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
        active
          ? 'bg-[#262626] text-white shadow-[inset_0_0_0_1px_#3a3a3a]'
          : 'text-muted hover:text-white hover:bg-[#181818]'
      }`}
    >
      {icon}
      <span className="hidden 2xl:inline">{label}</span>
      <span className="2xl:hidden">{shortLabel}</span>
    </button>
  );
}
