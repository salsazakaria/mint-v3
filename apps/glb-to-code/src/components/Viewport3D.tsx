import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import {
  Grid3x3,
  RotateCcw,
  RefreshCw,
  Sun,
  Upload,
  Box,
} from 'lucide-react';
import { createDemoDeskLamp } from '../three/demoModel';
import { disposeObject3D, parseThreeScene } from '../three/sceneParser';
import type { LightingPreset, ParsedScene, SceneNode } from '../types/scene';

interface Viewport3DProps {
  loadRequest: {
    id: number;
    type: 'demo' | 'file';
    file?: File;
  };
  selectedMeshUuid: string | null;
  selectedNode: SceneNode | null;
  visibilityOverrides: Record<string, boolean>;
  onSceneLoaded: (scene: ParsedScene) => void;
  onSelectMesh: (uuid: string | null) => void;
  onDropFile: (file: File) => void;
  onError: (message: string) => void;
}

const LIGHTING_ORDER: LightingPreset[] = ['Studio', 'Soft', 'High Contrast'];

interface GlbInspectorDebugHandle {
  getSelectedMesh: () => { name: string; materialName: string | null } | null;
  getCamera: () => {
    position: [number, number, number];
    target: [number, number, number];
    near: number;
    far: number;
    fov: number;
  } | null;
  getModelInfo: () => {
    sizeMeters: { x: number; y: number; z: number };
    meshCount: number;
    materialCount: number;
    triangleCount: number;
    ndcBounds: {
      minX: number;
      maxX: number;
      minY: number;
      maxY: number;
      minZ: number;
      maxZ: number;
    };
  } | null;
  getMemory: () => { geometries: number; textures: number } | null;
}

declare global {
  interface Window {
    __glbInspectorDebug?: GlbInspectorDebugHandle;
  }
}

export function Viewport3D({
  loadRequest,
  selectedMeshUuid,
  selectedNode,
  visibilityOverrides,
  onSceneLoaded,
  onSelectMesh,
  onDropFile,
  onError,
}: Viewport3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [wireframe, setWireframe] = useState(false);
  const [showGrid, setShowGrid] = useState(true);
  const [autoRotate, setAutoRotate] = useState(false);
  const [lighting, setLighting] = useState<LightingPreset>('Studio');
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const dragDepthRef = useRef(0);
  const onDropFileRef = useRef(onDropFile);
  onDropFileRef.current = onDropFile;

  // Listen at window level so dragging a .glb anywhere over the window shows the overlay
  useEffect(() => {
    const hasFiles = (e: DragEvent) =>
      Array.from(e.dataTransfer?.types ?? []).includes('Files');

    const handleWindowDragEnter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepthRef.current += 1;
      setIsDraggingFile(true);
    };

    const handleWindowDragOver = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
    };

    const handleWindowDragLeave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (dragDepthRef.current === 0) {
        setIsDraggingFile(false);
      }
    };

    const handleWindowDrop = (e: DragEvent) => {
      e.preventDefault();
      dragDepthRef.current = 0;
      setIsDraggingFile(false);
      const file = e.dataTransfer?.files?.[0];
      if (file) {
        onDropFileRef.current(file);
      }
    };

    window.addEventListener('dragenter', handleWindowDragEnter);
    window.addEventListener('dragover', handleWindowDragOver);
    window.addEventListener('dragleave', handleWindowDragLeave);
    window.addEventListener('drop', handleWindowDrop);
    return () => {
      window.removeEventListener('dragenter', handleWindowDragEnter);
      window.removeEventListener('dragover', handleWindowDragOver);
      window.removeEventListener('dragleave', handleWindowDragLeave);
      window.removeEventListener('drop', handleWindowDrop);
    };
  }, []);

  // Refs to imperative Three.js objects
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const modelRef = useRef<THREE.Object3D | null>(null);
  const gridRef = useRef<THREE.GridHelper | null>(null);
  const selectionBoxRef = useRef<THREE.BoxHelper | null>(null);
  const selectionOutlineRef = useRef<THREE.LineSegments | null>(null);
  const lightsRef = useRef<{
    key: THREE.DirectionalLight;
    fill: THREE.DirectionalLight;
    rim: THREE.DirectionalLight;
    ambient: THREE.AmbientLight;
  } | null>(null);
  const baseCameraStateRef = useRef<{
    position: THREE.Vector3;
    target: THREE.Vector3;
    near: number;
    far: number;
  } | null>(null);
  const originalWireframeMapRef = useRef<Map<THREE.Material, boolean>>(new Map());
  const gltfLoaderRef = useRef<GLTFLoader | null>(null);
  const dracoLoaderRef = useRef<DRACOLoader | null>(null);
  const lastParsedSceneRef = useRef<ParsedScene | null>(null);
  const selectedNodeRef = useRef<SceneNode | null>(selectedNode);
  const wireframeRef = useRef(wireframe);
  const selectedUuidRef = useRef<string | null>(selectedMeshUuid);

  // Keep latest callbacks in refs so Three.js event listeners never go stale
  const onSelectMeshRef = useRef(onSelectMesh);
  const onSceneLoadedRef = useRef(onSceneLoaded);
  const onErrorRef = useRef(onError);
  onSelectMeshRef.current = onSelectMesh;
  onSceneLoadedRef.current = onSceneLoaded;
  onErrorRef.current = onError;
  wireframeRef.current = wireframe;
  selectedUuidRef.current = selectedMeshUuid;
  selectedNodeRef.current = selectedNode;

  const clearSelectionHelpers = () => {
    const scene = sceneRef.current;
    if (!scene) return;
    if (selectionBoxRef.current) {
      scene.remove(selectionBoxRef.current);
      selectionBoxRef.current.dispose();
      selectionBoxRef.current = null;
    }
    if (selectionOutlineRef.current) {
      scene.remove(selectionOutlineRef.current);
      selectionOutlineRef.current.geometry.dispose();
      (selectionOutlineRef.current.material as THREE.Material).dispose();
      selectionOutlineRef.current = null;
    }
  };

  const applyWireframeState = (enabled: boolean) => {
    const model = modelRef.current;
    if (!model) return;
    const origMap = originalWireframeMapRef.current;
    model.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of mats) {
          if (mat && 'wireframe' in mat) {
            const stdMat = mat as THREE.MeshStandardMaterial;
            if (!origMap.has(mat)) {
              origMap.set(mat, Boolean(stdMat.wireframe));
            }
            stdMat.wireframe = enabled ? true : Boolean(origMap.get(mat));
          }
        }
      }
    });
  };

  const rebuildGrid = (sizeMeters: number) => {
    const scene = sceneRef.current;
    if (!scene) return;
    if (gridRef.current) {
      scene.remove(gridRef.current);
      gridRef.current.geometry.dispose();
      const mats = Array.isArray(gridRef.current.material)
        ? gridRef.current.material
        : [gridRef.current.material];
      mats.forEach((m) => m.dispose());
      gridRef.current = null;
    }

    // Choose a clean meter grid extent based on model scale while preserving 1m (or 0.1m for tiny) clarity
    let gridSize = 4;
    let divisions = 40; // 0.1m subdivisions, 1m feel for small objects
    if (sizeMeters > 1.5 && sizeMeters <= 8) {
      gridSize = 12;
      divisions = 12; // exact 1m cells
    } else if (sizeMeters > 8) {
      const rounded = Math.ceil(sizeMeters * 2.5);
      gridSize = Math.max(20, rounded + (rounded % 2));
      divisions = Math.min(100, gridSize); // exact 1m cells
    } else {
      // For desk-scale objects (< 1.5m), show a 2m x 2m grid with 0.1m cells (10 per meter)
      gridSize = 2;
      divisions = 20;
    }

    const grid = new THREE.GridHelper(gridSize, divisions, 0x2c2c2c, 0x171717);
    grid.visible = showGrid;
    grid.position.y = 0;
    scene.add(grid);
    gridRef.current = grid;
  };

  const frameObject = (object: THREE.Object3D) => {
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!camera || !controls) return;

    object.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(object);
    if (box.isEmpty()) return;

    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    // Seat model cleanly on y = 0 if it floats or dips
    const minY = box.min.y;
    if (Math.abs(minY) > 1e-4) {
      object.position.y -= minY;
      object.updateMatrixWorld(true);
      box.setFromObject(object);
      box.getCenter(center);
    }

    const sphere = box.getBoundingSphere(new THREE.Sphere());
    const radius = Math.max(sphere.radius, 0.01);
    const maxDim = Math.max(size.x, size.y, size.z, 0.02);

    const vFov = THREE.MathUtils.degToRad(camera.fov);
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * Math.max(camera.aspect, 0.35));
    const limitingHalfFov = Math.min(vFov, hFov) / 2;
    const distance = (radius / Math.sin(limitingHalfFov)) * 1.18;

    const direction = new THREE.Vector3(0.72, 0.48, 0.92).normalize();
    const nextPos = center.clone().addScaledVector(direction, distance);

    const near = Math.max(0.001, distance * 0.02);
    const far = Math.max(distance * 40, maxDim * 40, 10);

    // Flush any residual OrbitControls damping/pan inertia before locking new target
    const prevDamping = controls.enableDamping;
    controls.enableDamping = false;
    controls.reset();
    camera.near = near;
    camera.far = far;
    camera.position.copy(nextPos);
    camera.updateProjectionMatrix();
    controls.target.copy(center);
    controls.minDistance = radius * 0.35;
    controls.maxDistance = Math.max(radius * 24, distance * 6);
    controls.update();
    controls.saveState();
    controls.enableDamping = prevDamping;

    baseCameraStateRef.current = {
      position: nextPos.clone(),
      target: center.clone(),
      near,
      far,
    };

    rebuildGrid(maxDim);
  };

  const handleResetCamera = () => {
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    const base = baseCameraStateRef.current;
    if (!camera || !controls || !base) return;
    const prevDamping = controls.enableDamping;
    controls.enableDamping = false;
    camera.position.copy(base.position);
    camera.near = base.near;
    camera.far = base.far;
    camera.updateProjectionMatrix();
    controls.target.copy(base.target);
    controls.update();
    controls.enableDamping = prevDamping;
  };

  // Mount Three.js engine once
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#090909');
    sceneRef.current = scene;

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 600;

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.01, 200);
    camera.position.set(0.45, 0.35, 0.55);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height, false);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // Zero-network studio IBL via RoomEnvironment
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.72;
    roomEnv.dispose();
    pmremGenerator.dispose();

    // Three-point studio rig
    const ambient = new THREE.AmbientLight(0xffffff, 0.2);
    const key = new THREE.DirectionalLight(0xffffff, 1.4);
    key.position.set(3, 5, 4);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);

    const fill = new THREE.DirectionalLight(0xdbe6ff, 0.45);
    fill.position.set(-4, 2, 2);

    const rim = new THREE.DirectionalLight(0xffffff, 0.65);
    rim.position.set(-2, 4, -4);

    scene.add(ambient, key, fill, rim);
    lightsRef.current = { key, fill, rim, ambient };

    // OrbitControls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.autoRotate = false;
    controls.autoRotateSpeed = 1.6;
    controlsRef.current = controls;

    // Raycaster pointer click detection (ignoring drags > 4px)
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let downX = 0;
    let downY = 0;
    let pointerActive = false;

    const handlePointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      downX = e.clientX;
      downY = e.clientY;
      pointerActive = true;
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (!pointerActive || e.button !== 0) return;
      pointerActive = false;
      const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
      if (dist > 4) return;

      const model = modelRef.current;
      if (!model) return;

      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(pointerNdc, camera);
      const intersects = raycaster.intersectObject(model, true);
      const visibleHit = intersects.find((hit) => {
        if (!(hit.object instanceof THREE.Mesh)) return false;
        // Walk ancestors to confirm full visibility
        let curr: THREE.Object3D | null = hit.object;
        while (curr) {
          if (!curr.visible) return false;
          curr = curr.parent;
        }
        return true;
      });

      if (visibleHit) {
        onSelectMeshRef.current(visibleHit.object.uuid);
      } else {
        onSelectMeshRef.current(null);
      }
    };

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);

    // ResizeObserver for smooth responsive canvas
    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(1, Math.floor(entry.contentRect.width));
        const h = Math.max(1, Math.floor(entry.contentRect.height));
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      }
    });
    resizeObserver.observe(container);

    // Shared GLTFLoader with local zero-network Draco & Meshopt decoders
    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath(`${import.meta.env.BASE_URL}decoders/draco/`);
    const gltfLoader = new GLTFLoader();
    gltfLoader.setDRACOLoader(dracoLoader);
    gltfLoader.setMeshoptDecoder(MeshoptDecoder);
    dracoLoaderRef.current = dracoLoader;
    gltfLoaderRef.current = gltfLoader;

    // Dev-only debug hook (completely tree-shaken in production builds)
    if (import.meta.env.DEV) {
      window.__glbInspectorDebug = {
        getSelectedMesh: () => {
          const node = selectedNodeRef.current;
          if (!node) return null;
          return {
            name: node.name,
            materialName: node.materialName,
          };
        },
        getCamera: () => {
          const cam = cameraRef.current;
          const ctrl = controlsRef.current;
          if (!cam || !ctrl) return null;
          return {
            position: [cam.position.x, cam.position.y, cam.position.z],
            target: [ctrl.target.x, ctrl.target.y, ctrl.target.z],
            near: cam.near,
            far: cam.far,
            fov: cam.fov,
          };
        },
        getModelInfo: () => {
          const model = modelRef.current;
          const cam = cameraRef.current;
          const parsed = lastParsedSceneRef.current;
          if (!model || !cam || !parsed) return null;

          model.updateMatrixWorld(true);
          cam.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(model);
          const size = new THREE.Vector3();
          box.getSize(size);

          const corners = [
            new THREE.Vector3(box.min.x, box.min.y, box.min.z),
            new THREE.Vector3(box.min.x, box.min.y, box.max.z),
            new THREE.Vector3(box.min.x, box.max.y, box.min.z),
            new THREE.Vector3(box.min.x, box.max.y, box.max.z),
            new THREE.Vector3(box.max.x, box.min.y, box.min.z),
            new THREE.Vector3(box.max.x, box.min.y, box.max.z),
            new THREE.Vector3(box.max.x, box.max.y, box.min.z),
            new THREE.Vector3(box.max.x, box.max.y, box.max.z),
          ];

          let minX = Infinity;
          let maxX = -Infinity;
          let minY = Infinity;
          let maxY = -Infinity;
          let minZ = Infinity;
          let maxZ = -Infinity;

          for (const c of corners) {
            c.project(cam);
            minX = Math.min(minX, c.x);
            maxX = Math.max(maxX, c.x);
            minY = Math.min(minY, c.y);
            maxY = Math.max(maxY, c.y);
            minZ = Math.min(minZ, c.z);
            maxZ = Math.max(maxZ, c.z);
          }

          return {
            sizeMeters: {
              x: Math.round(size.x * 1000) / 1000,
              y: Math.round(size.y * 1000) / 1000,
              z: Math.round(size.z * 1000) / 1000,
            },
            meshCount: parsed.stats.meshes,
            materialCount: parsed.stats.materials,
            triangleCount: parsed.stats.triangles,
            ndcBounds: {
              minX: Math.round(minX * 1000) / 1000,
              maxX: Math.round(maxX * 1000) / 1000,
              minY: Math.round(minY * 1000) / 1000,
              maxY: Math.round(maxY * 1000) / 1000,
              minZ: Math.round(minZ * 1000) / 1000,
              maxZ: Math.round(maxZ * 1000) / 1000,
            },
          };
        },
        getMemory: () => {
          const r = rendererRef.current;
          if (!r) return null;
          return {
            geometries: r.info.memory.geometries,
            textures: r.info.memory.textures,
          };
        },
      };
    }

    // Render loop
    let animId = 0;
    const animate = () => {
      animId = requestAnimationFrame(animate);
      controls.update();
      if (selectionBoxRef.current) {
        selectionBoxRef.current.update();
      }
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(animId);
      resizeObserver.disconnect();
      if (import.meta.env.DEV) {
        delete window.__glbInspectorDebug;
      }
      dracoLoader.dispose();
      dracoLoaderRef.current = null;
      gltfLoaderRef.current = null;
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      clearSelectionHelpers();
      if (modelRef.current) {
        scene.remove(modelRef.current);
        disposeObject3D(modelRef.current);
        modelRef.current = null;
      }
      if (gridRef.current) {
        scene.remove(gridRef.current);
        gridRef.current.geometry.dispose();
        const mats = Array.isArray(gridRef.current.material)
          ? gridRef.current.material
          : [gridRef.current.material];
        mats.forEach((m) => m.dispose());
        gridRef.current = null;
      }
      envTarget.dispose();
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Load Demo or GLB file when loadRequest changes
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    let cancelled = false;

    const mountModel = (
      newModel: THREE.Object3D,
      fileName: string,
      isDemo: boolean
    ) => {
      if (cancelled) {
        disposeObject3D(newModel);
        return;
      }

      clearSelectionHelpers();
      if (modelRef.current) {
        scene.remove(modelRef.current);
        disposeObject3D(modelRef.current);
        modelRef.current = null;
      }
      originalWireframeMapRef.current.clear();

      scene.add(newModel);
      modelRef.current = newModel;

      frameObject(newModel);
      applyWireframeState(wireframeRef.current);

      const parsed = parseThreeScene(newModel, fileName, isDemo);
      lastParsedSceneRef.current = parsed;
      onSceneLoadedRef.current(parsed);
    };

    if (loadRequest.type === 'demo') {
      const demoLamp = createDemoDeskLamp();
      mountModel(demoLamp, 'architect-desk-lamp.glb', true);
      return () => {
        cancelled = true;
      };
    }

    if (loadRequest.type === 'file' && loadRequest.file) {
      const file = loadRequest.file;
      const lowerName = file.name.toLowerCase();
      if (!lowerName.endsWith('.glb') && !lowerName.endsWith('.gltf')) {
        onErrorRef.current(
          `Unsupported file "${file.name}". Drop a binary .glb file to inspect it.`
        );
        return;
      }

      const loader = gltfLoaderRef.current ?? new GLTFLoader();
      file
        .arrayBuffer()
        .then((buffer) => {
          if (cancelled) return;
          loader.parse(
            buffer,
            '',
            (gltf) => {
              if (cancelled) {
                disposeObject3D(gltf.scene);
                return;
              }
              mountModel(gltf.scene, file.name, false);
            },
            (err) => {
              if (cancelled) return;
              const detail =
                err instanceof Error ? err.message : 'Invalid or corrupted GLB binary';
              onErrorRef.current(`Could not parse "${file.name}": ${detail}`);
            }
          );
        })
        .catch(() => {
          if (cancelled) return;
          onErrorRef.current(`Could not read "${file.name}" from disk.`);
        });
    }

    return () => {
      cancelled = true;
    };
  }, [loadRequest]);

  // Sync wireframe toggle
  useEffect(() => {
    applyWireframeState(wireframe);
  }, [wireframe]);

  // Sync grid visibility
  useEffect(() => {
    if (gridRef.current) {
      gridRef.current.visible = showGrid;
    }
  }, [showGrid]);

  // Sync auto-rotate
  useEffect(() => {
    if (controlsRef.current) {
      controlsRef.current.autoRotate = autoRotate;
    }
  }, [autoRotate]);

  // Sync lighting preset
  useEffect(() => {
    const scene = sceneRef.current;
    const renderer = rendererRef.current;
    const lights = lightsRef.current;
    if (!scene || !renderer || !lights) return;

    if (lighting === 'Studio') {
      scene.environmentIntensity = 0.72;
      renderer.toneMappingExposure = 1.08;
      lights.ambient.intensity = 0.2;
      lights.key.intensity = 1.4;
      lights.fill.intensity = 0.45;
      lights.rim.intensity = 0.65;
    } else if (lighting === 'Soft') {
      scene.environmentIntensity = 1.05;
      renderer.toneMappingExposure = 1.0;
      lights.ambient.intensity = 0.45;
      lights.key.intensity = 0.75;
      lights.fill.intensity = 0.7;
      lights.rim.intensity = 0.35;
    } else {
      // High Contrast
      scene.environmentIntensity = 0.32;
      renderer.toneMappingExposure = 1.24;
      lights.ambient.intensity = 0.05;
      lights.key.intensity = 2.4;
      lights.fill.intensity = 0.12;
      lights.rim.intensity = 1.35;
    }
  }, [lighting]);

  // Sync visibility overrides from Hierarchy Tree
  useEffect(() => {
    const model = modelRef.current;
    if (!model) return;
    model.traverse((obj) => {
      if (obj.uuid in visibilityOverrides) {
        obj.visible = visibilityOverrides[obj.uuid];
      }
    });
  }, [visibilityOverrides]);

  // Sync selection highlight in 3D
  useEffect(() => {
    const scene = sceneRef.current;
    const model = modelRef.current;
    clearSelectionHelpers();
    if (!scene || !model || !selectedMeshUuid) return;

    let targetMesh: THREE.Mesh | null = null;
    model.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.uuid === selectedMeshUuid) {
        targetMesh = obj;
      }
    });

    if (!targetMesh) return;

    const foundMesh = targetMesh as THREE.Mesh;
    foundMesh.updateMatrixWorld(true);

    // Crisp monochrome bounding box helper
    const boxHelper = new THREE.BoxHelper(foundMesh, 0xffffff);
    const boxMat = boxHelper.material as THREE.LineBasicMaterial;
    boxMat.transparent = true;
    boxMat.opacity = 0.65;
    scene.add(boxHelper);
    selectionBoxRef.current = boxHelper;

    // Subtle crisp edge highlight locked to the mesh's world matrix
    const edgesGeo = new THREE.EdgesGeometry(foundMesh.geometry, 28);
    const edgesMat = new THREE.LineBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.38,
      depthTest: true,
    });
    const edges = new THREE.LineSegments(edgesGeo, edgesMat);
    edges.matrixAutoUpdate = false;
    edges.matrix.copy(foundMesh.matrixWorld);
    scene.add(edges);
    selectionOutlineRef.current = edges;
  }, [selectedMeshUuid, visibilityOverrides]);

  const cycleLighting = () => {
    const idx = LIGHTING_ORDER.indexOf(lighting);
    const next = LIGHTING_ORDER[(idx + 1) % LIGHTING_ORDER.length];
    setLighting(next);
  };

  return (
    <div className="@container relative flex-1 min-w-0 h-full bg-ink overflow-hidden select-none">
      {/* Three.js Canvas Mount */}
      <div ref={containerRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {/* Top-Left Selected Part Badge */}
      {selectedNode && (
        <div
          className="absolute top-3 left-3 z-10 max-w-[min(20rem,calc(100%-24px))] rounded-[12px] bg-panel/92 backdrop-blur-md border border-line-strong px-3.5 py-2.5 mint-popover"
          aria-live="polite"
        >
          <div className="flex items-center gap-2">
            <Box className="w-3.5 h-3.5 text-white shrink-0" strokeWidth={1.5} />
            <span className="text-[13px] text-white font-mono truncate">
              {selectedNode.name}
            </span>
            {selectedNode.isUnnamed && (
              <span className="mint-tag px-1.5 py-0.5 rounded-full bg-raised border border-line-control text-dim">
                Unnamed
              </span>
            )}
          </div>

          <div className="mt-1.5 flex flex-col gap-0.5 text-[12px] text-muted">
            <div className="flex items-center justify-between gap-4">
              <span className="text-dim">Material</span>
              <span className="font-mono text-light truncate max-w-[170px]">
                {selectedNode.materialName ?? 'None'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-dim">Position</span>
              <span className="font-mono text-light">
                [{selectedNode.position.map((n) => n.toFixed(3)).join(', ')}]
              </span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-dim">Size</span>
              <span className="font-mono text-light">
                {selectedNode.boundingSize.map((n) => `${n.toFixed(2)}m`).join(' × ')}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Subtle corner hint when nothing is selected */}
      {!selectedNode && (
        <div className="pointer-events-none absolute top-4 left-4 z-10 flex items-center gap-2 rounded-full bg-panel/80 backdrop-blur-sm border border-line px-3 py-1.5 text-[12px] text-dim">
          <span>Click any mesh to inspect</span>
          <span>·</span>
          <span>Drop a .glb file anywhere</span>
        </div>
      )}

      {/* Bottom-Center Floating Toolbar */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 flex items-center gap-1 @[560px]:gap-1.5 max-w-[calc(100%-16px)] rounded-full bg-panel/90 backdrop-blur-md border border-line-strong p-1.5 mint-popover">
        <button
          type="button"
          onClick={handleResetCamera}
          className="mint-chip h-8 px-2.5 @[560px]:px-3"
          title="Reset camera framing"
          aria-label="Reset camera"
        >
          <RotateCcw className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
          <span className="hidden @[560px]:inline">Reset camera</span>
        </button>

        <button
          type="button"
          onClick={() => setWireframe((v) => !v)}
          data-active={wireframe}
          aria-pressed={wireframe}
          className="mint-chip h-8 px-2.5 @[560px]:px-3"
          title="Toggle wireframe overlay"
          aria-label="Wireframe"
        >
          <Box className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
          <span className="hidden @[560px]:inline">Wireframe</span>
        </button>

        <button
          type="button"
          onClick={() => setShowGrid((v) => !v)}
          data-active={showGrid}
          aria-pressed={showGrid}
          className="mint-chip h-8 px-2.5 @[560px]:px-3"
          title="Toggle metric floor grid"
          aria-label="Grid (1m)"
        >
          <Grid3x3 className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
          <span className="hidden @[560px]:inline">Grid (1m)</span>
        </button>

        <button
          type="button"
          onClick={() => setAutoRotate((v) => !v)}
          data-active={autoRotate}
          aria-pressed={autoRotate}
          className="mint-chip h-8 px-2.5 @[560px]:px-3"
          title="Toggle turntable auto-rotate"
          aria-label="Auto-rotate"
        >
          <RefreshCw className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
          <span className="hidden @[560px]:inline">Auto-rotate</span>
        </button>

        <div className="h-4 w-px bg-line mx-0.5 shrink-0" aria-hidden="true" />

        <button
          type="button"
          onClick={cycleLighting}
          className="mint-chip h-8 px-2.5 @[560px]:px-3"
          title="Cycle studio lighting preset"
        >
          <Sun className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
          <span>{lighting}</span>
        </button>
      </div>

      {/* Drag-and-Drop Overlay */}
      {isDraggingFile && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-ink/85 backdrop-blur-sm p-6">
          <div className="flex flex-col items-center justify-center rounded-[12px] border border-dashed border-line-hover bg-panel/95 px-10 py-8 text-center mint-popover">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-control border border-line-strong text-white mb-3">
              <Upload className="w-5 h-5" strokeWidth={1.5} />
            </div>
            <p className="text-[18px] text-white tracking-[-0.04em]">
              Drop your GLB model here
            </p>
            <p className="mt-1 text-[13px] text-muted">
              Parsed locally in your browser · zero files uploaded
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
