import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type DragEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Orbit, RotateCcw, Sparkles, Upload, Waves } from 'lucide-react';
import type { CardState, ModelStats, StageSettings } from '../types/card';
import {
  BACKDROP_PRESETS,
  clampTilt,
  mapPointerToTilt,
  RARITY_PRESETS,
} from '../utils/cardPresets';
import { drawBackdropPattern, drawLenticularOverlay } from '../utils/cardComposer';
import { buildDemoAegisCore, DEMO_MODEL_FILENAME } from '../utils/demoModel';
import {
  computeNdcBounds,
  disposeObject3D,
  frameAndAnalyzeModel,
  parseGlbFile,
  type NdcBounds,
} from '../utils/modelFraming';
import { MintLogo } from './MintLogo';

export interface CardStageHandle {
  loadGlbFile: (file: File) => Promise<void>;
  loadDemoModel: () => void;
  resetView: () => void;
  renderFrameForExport: (override?: {
    tiltX: number;
    tiltY: number;
    spinOffsetY?: number;
  }) => HTMLCanvasElement | null;
  restoreAfterExport: () => void;
  getCurrentTilt: () => { x: number; y: number };
  setDeterministicTilt: (rx: number, ry: number) => void;
  getNdcBounds: () => NdcBounds;
  getMemory: () => { geometries: number; textures: number };
}

interface CardStageProps {
  cardState: CardState;
  stageSettings: StageSettings;
  onToggleAutoSway: () => void;
  onToggleOrbitMode: () => void;
  onToggleFoilSheen: () => void;
  onModelLoaded: (info: { filename: string; stats: ModelStats; isDemo: boolean }) => void;
  onError: (message: string) => void;
  isExporting: boolean;
}

export const CardStage = forwardRef<CardStageHandle, CardStageProps>(function CardStage(
  {
    cardState,
    stageSettings,
    onToggleAutoSway,
    onToggleOrbitMode,
    onToggleFoilSheen,
    onModelLoaded,
    onError,
    isExporting,
  },
  ref
) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const backdropCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const lenticularCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const cardTransformRef = useRef<HTMLDivElement | null>(null);
  const foilOverlayRef = useRef<HTMLDivElement | null>(null);
  const specOverlayRef = useRef<HTMLDivElement | null>(null);

  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [isLoadingFile, setIsLoadingFile] = useState(false);

  // Mutable Three.js & animation refs to avoid React re-render overhead at 60fps
  const threeRef = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    pmrem: THREE.PMREMGenerator;
    envRT: THREE.WebGLRenderTarget;
    modelRoot: THREE.Group | null;
    baseDistance: number;
    boundingRadius: number;
    idleSpinY: number;
    savedSpinY: number;
    savedCamPos: THREE.Vector3;
    savedTarget: THREE.Vector3;
    isExportLocked: boolean;
  } | null>(null);

  const tiltRef = useRef({
    pointerActive: false,
    deterministic: false,
    targetX: 0,
    targetY: 0,
    curX: 0,
    curY: 0,
    mx: 50,
    my: 50,
  });

  const latestPropsRef = useRef({
    cardState,
    stageSettings,
    isExporting,
  });
  latestPropsRef.current = { cardState, stageSettings, isExporting };

  const onModelLoadedRef = useRef(onModelLoaded);
  onModelLoadedRef.current = onModelLoaded;

  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;
  const loadSeqRef = useRef(0);

  const mountModel = useCallback(
    (source: THREE.Object3D, filename: string, isDemo: boolean) => {
      const ctx = threeRef.current;
      if (!ctx) return;

      if (ctx.modelRoot) {
        ctx.scene.remove(ctx.modelRoot);
        disposeObject3D(ctx.modelRoot);
        ctx.modelRoot = null;
      }

      const framed = frameAndAnalyzeModel(source, ctx.camera);
      ctx.modelRoot = framed.pivot;
      ctx.baseDistance = framed.baseDistance;
      ctx.boundingRadius = framed.boundingRadius;
      ctx.idleSpinY = 0;
      ctx.scene.add(framed.pivot);

      const { modelZoom, modelYOffset } = latestPropsRef.current.cardState;
      const dist = framed.baseDistance / Math.max(0.6, Math.min(1.6, modelZoom));
      ctx.camera.position.set(0, framed.boundingRadius * 0.14, dist);
      ctx.controls.target.set(0, 0, 0);
      ctx.controls.minDistance = framed.boundingRadius * 0.8;
      ctx.controls.maxDistance = framed.baseDistance * 3.5;
      ctx.controls.update();

      framed.pivot.position.y = modelYOffset * framed.boundingRadius * 1.1;
      ctx.renderer.render(ctx.scene, ctx.camera);

      onModelLoadedRef.current({
        filename,
        stats: framed.stats,
        isDemo,
      });
    },
    []
  );

  const resetCameraAndTilt = useCallback(() => {
    const ctx = threeRef.current;
    if (ctx && ctx.modelRoot) {
      const { modelZoom, modelYOffset } = latestPropsRef.current.cardState;
      const dist = ctx.baseDistance / Math.max(0.6, Math.min(1.6, modelZoom));
      ctx.camera.position.set(0, ctx.boundingRadius * 0.14, dist);
      ctx.controls.target.set(0, 0, 0);
      ctx.controls.update();
      ctx.idleSpinY = 0;
      ctx.modelRoot.rotation.set(0, 0, 0);
      ctx.modelRoot.position.set(0, modelYOffset * ctx.boundingRadius * 1.1, 0);
    }
    tiltRef.current.pointerActive = false;
    tiltRef.current.deterministic = false;
    tiltRef.current.targetX = 0;
    tiltRef.current.targetY = 0;
    tiltRef.current.curX = 0;
    tiltRef.current.curY = 0;
    tiltRef.current.mx = 50;
    tiltRef.current.my = 50;
  }, []);

  // Draw procedural backdrop canvas whenever backdrop changes
  useEffect(() => {
    const canvas = backdropCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    drawBackdropPattern(ctx, 0, 0, canvas.width, canvas.height, cardState.backdrop);
  }, [cardState.backdrop]);

  // Sync OrbitControls enabled state cleanly when switching Card Tilt vs Model Orbit
  useEffect(() => {
    const ctx = threeRef.current;
    if (!ctx) return;
    ctx.controls.enabled = stageSettings.orbitMode;
    if (stageSettings.orbitMode) {
      tiltRef.current.pointerActive = false;
      tiltRef.current.deterministic = false;
      tiltRef.current.targetX = 0;
      tiltRef.current.targetY = 0;
    }
  }, [stageSettings.orbitMode]);

  // Sync Model Zoom & Y-Offset sliders immediately
  useEffect(() => {
    const ctx = threeRef.current;
    if (!ctx || !ctx.modelRoot) return;
    ctx.modelRoot.position.y = cardState.modelYOffset * ctx.boundingRadius * 1.1;

    const currentDir = ctx.camera.position.clone().sub(ctx.controls.target);
    if (currentDir.lengthSq() < 1e-6) {
      currentDir.set(0, ctx.boundingRadius * 0.14, ctx.baseDistance);
    }
    const targetDist = ctx.baseDistance / Math.max(0.6, Math.min(1.6, cardState.modelZoom));
    currentDir.normalize().multiplyScalar(targetDist);
    ctx.camera.position.copy(ctx.controls.target).add(currentDir);
    ctx.controls.update();
  }, [cardState.modelZoom, cardState.modelYOffset]);

  // Mount Three.js WebGLRenderer, RoomEnvironment, OrbitControls, ResizeObserver, & RAF loop
  useEffect(() => {
    const container = viewportRef.current;
    if (!container) return;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    // 100% local procedural studio IBL via RoomEnvironment + PMREMGenerator (zero external HDRIs)
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    roomEnv.dispose();

    // Subtle directional key + cool rim fill to accentuate specular bevels
    const keyLight = new THREE.DirectionalLight('#ffffff', 1.35);
    keyLight.position.set(3.5, 5.0, 4.5);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#c4d9ff', 0.65);
    rimLight.position.set(-4.0, 2.5, -3.5);
    scene.add(rimLight);

    const rect = container.getBoundingClientRect();
    const initW = Math.max(1, Math.round(rect.width));
    const initH = Math.max(1, Math.round(rect.height));

    const camera = new THREE.PerspectiveCamera(36, initW / initH, 0.01, 200);
    renderer.setSize(initW, initH, false);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.enableZoom = true;
    controls.enabled = latestPropsRef.current.stageSettings.orbitMode;

    threeRef.current = {
      renderer,
      scene,
      camera,
      controls,
      pmrem,
      envRT,
      modelRoot: null,
      baseDistance: 3,
      boundingRadius: 1,
      idleSpinY: 0,
      savedSpinY: 0,
      savedCamPos: new THREE.Vector3(),
      savedTarget: new THREE.Vector3(),
      isExportLocked: false,
    };

    // Load procedural Demo_Aegis_Core on cold startup
    mountModel(buildDemoAegisCore(), DEMO_MODEL_FILENAME, true);

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(1, Math.round(entry.contentRect.width));
        const h = Math.max(1, Math.round(entry.contentRect.height));
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(w, h, false);
      }
    });
    resizeObserver.observe(container);

    let rafId = 0;
    let lastTime = performance.now();

    const animate = (now: number) => {
      rafId = window.requestAnimationFrame(animate);
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const ctx = threeRef.current;
      if (!ctx || ctx.isExportLocked) return;

      const { cardState: cs, stageSettings: ss } = latestPropsRef.current;
      const maxTilt = clampTilt((16 * cs.tiltStrength) / 100, 16);
      const tilt = tiltRef.current;

      // Compute card tilt targets
      if (ss.orbitMode) {
        tilt.deterministic = false;
        tilt.targetX = 0;
        tilt.targetY = 0;
        tilt.mx += (50 - tilt.mx) * 0.1;
        tilt.my += (50 - tilt.my) * 0.1;
      } else if (tilt.deterministic) {
        tilt.curX = tilt.targetX;
        tilt.curY = tilt.targetY;
      } else if (!tilt.pointerActive) {
        if (ss.autoSway && maxTilt > 0.1) {
          const t = now * 0.0011;
          tilt.targetY = clampTilt(Math.sin(t) * maxTilt * 0.72, 16);
          tilt.targetX = clampTilt(Math.sin(t * 2) * maxTilt * 0.44, 16);
          tilt.mx = 50 + (tilt.targetY / Math.max(maxTilt, 0.001)) * 38;
          tilt.my = 50 - (tilt.targetX / Math.max(maxTilt, 0.001)) * 34;
        } else {
          tilt.targetX = 0;
          tilt.targetY = 0;
          tilt.mx += (50 - tilt.mx) * 0.08;
          tilt.my += (50 - tilt.my) * 0.08;
        }
      }

      if (!tilt.deterministic) {
        const damping = 1 - Math.exp(-11 * dt);
        tilt.curX += (tilt.targetX - tilt.curX) * damping;
        tilt.curY += (tilt.targetY - tilt.curY) * damping;
      }

      // Apply 3D transform to card DOM node
      if (cardTransformRef.current) {
        cardTransformRef.current.style.transform = `perspective(1100px) rotateX(${tilt.curX.toFixed(
          3
        )}deg) rotateY(${tilt.curY.toFixed(3)}deg)`;
      }

      // Sync holographic foil OR live lenticular pixel-mosaic canvas overlay
      const foilAlpha = ss.foilSheen ? Math.max(0, Math.min(1, cs.foilIntensity / 100)) : 0;
      const isLenticular = Boolean(RARITY_PRESETS[cs.rarity].isLenticular);

      if (isLenticular) {
        if (foilOverlayRef.current) foilOverlayRef.current.style.opacity = '0';
        if (specOverlayRef.current) specOverlayRef.current.style.opacity = '0';
        const lCanvas = lenticularCanvasRef.current;
        if (lCanvas) {
          const lCtx = lCanvas.getContext('2d');
          if (lCtx) {
            lCtx.clearRect(0, 0, lCanvas.width, lCanvas.height);
            if (foilAlpha > 0.005) {
              drawLenticularOverlay(lCtx, 0, 0, lCanvas.width, lCanvas.height, {
                tiltX: tilt.curX,
                tiltY: tilt.curY,
                foilStrength: foilAlpha,
              });
            }
          }
        }
      } else {
        if (foilOverlayRef.current) {
          foilOverlayRef.current.style.opacity = (foilAlpha * 0.24).toFixed(3);
          foilOverlayRef.current.style.backgroundPosition = `${tilt.mx.toFixed(1)}% ${tilt.my.toFixed(1)}%`;
        }
        if (specOverlayRef.current) {
          specOverlayRef.current.style.opacity = (foilAlpha * 0.26).toFixed(3);
          specOverlayRef.current.style.background = `radial-gradient(circle at ${tilt.mx.toFixed(
            1
          )}% ${tilt.my.toFixed(1)}%, rgba(255,255,255,0.42) 0%, rgba(255,255,255,0.08) 26%, transparent 56%)`;
        }
      }

      // Independent slow idle spin on model + subtle inner parallax synced to card tilt
      if (ctx.modelRoot) {
        if (!ss.orbitMode) {
          ctx.idleSpinY += dt * 0.36;
          const parallaxY = THREE.MathUtils.degToRad(tilt.curY * 0.75);
          const parallaxX = THREE.MathUtils.degToRad(-tilt.curX * 0.55);
          ctx.modelRoot.rotation.y = ctx.idleSpinY + parallaxY;
          ctx.modelRoot.rotation.x = parallaxX;
        } else {
          ctx.modelRoot.rotation.x += (0 - ctx.modelRoot.rotation.x) * 0.12;
        }
      }

      if (ss.orbitMode) {
        ctx.controls.update();
      }

      ctx.renderer.render(ctx.scene, ctx.camera);
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      controls.dispose();
      if (threeRef.current?.modelRoot) {
        scene.remove(threeRef.current.modelRoot);
        disposeObject3D(threeRef.current.modelRoot);
      }
      envRT.dispose();
      pmrem.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      threeRef.current = null;
    };
  }, [mountModel]);

  const handleLoadGlbFile = useCallback(
    async (file: File) => {
      const seq = ++loadSeqRef.current;
      setIsLoadingFile(true);
      try {
        const parsedScene = await parseGlbFile(file);
        if (seq !== loadSeqRef.current) {
          disposeObject3D(parsedScene);
          return;
        }
        mountModel(parsedScene, file.name, false);
      } catch (err) {
        if (seq === loadSeqRef.current) {
          onErrorRef.current(
            err instanceof Error ? err.message : 'Could not load the selected .glb file.'
          );
        }
      } finally {
        if (seq === loadSeqRef.current) {
          setIsLoadingFile(false);
        }
      }
    },
    [mountModel]
  );

  useImperativeHandle(
    ref,
    () => ({
      loadGlbFile: handleLoadGlbFile,
      loadDemoModel: () => {
        mountModel(buildDemoAegisCore(), DEMO_MODEL_FILENAME, true);
      },
      resetView: resetCameraAndTilt,
      getCurrentTilt: () => ({ x: tiltRef.current.curX, y: tiltRef.current.curY }),
      setDeterministicTilt: (rx: number, ry: number) => {
        const clampedRx = clampTilt(rx, 16);
        const clampedRy = clampTilt(ry, 16);
        const tilt = tiltRef.current;
        tilt.pointerActive = false;
        tilt.deterministic = true;
        tilt.targetX = clampedRx;
        tilt.targetY = clampedRy;
        tilt.curX = clampedRx;
        tilt.curY = clampedRy;
        tilt.mx = Math.max(0, Math.min(100, 50 + (clampedRy / 16) * 42));
        tilt.my = Math.max(0, Math.min(100, 50 - (clampedRx / 16) * 42));

        if (cardTransformRef.current) {
          cardTransformRef.current.style.transform = `perspective(1100px) rotateX(${clampedRx.toFixed(
            3
          )}deg) rotateY(${clampedRy.toFixed(3)}deg)`;
        }
        const { cardState: cs, stageSettings: ss } = latestPropsRef.current;
        const foilAlpha = ss.foilSheen
          ? Math.max(0, Math.min(1, cs.foilIntensity / 100))
          : 0;
        const isLenticular = Boolean(RARITY_PRESETS[cs.rarity].isLenticular);
        if (isLenticular && lenticularCanvasRef.current) {
          const lCtx = lenticularCanvasRef.current.getContext('2d');
          if (lCtx) {
            lCtx.clearRect(
              0,
              0,
              lenticularCanvasRef.current.width,
              lenticularCanvasRef.current.height
            );
            if (foilAlpha > 0.005) {
              drawLenticularOverlay(
                lCtx,
                0,
                0,
                lenticularCanvasRef.current.width,
                lenticularCanvasRef.current.height,
                { tiltX: clampedRx, tiltY: clampedRy, foilStrength: foilAlpha }
              );
            }
          }
        } else {
          if (foilOverlayRef.current) {
            foilOverlayRef.current.style.opacity = (foilAlpha * 0.24).toFixed(3);
            foilOverlayRef.current.style.backgroundPosition = `${tilt.mx.toFixed(
              1
            )}% ${tilt.my.toFixed(1)}%`;
          }
          if (specOverlayRef.current) {
            specOverlayRef.current.style.opacity = (foilAlpha * 0.26).toFixed(3);
            specOverlayRef.current.style.background = `radial-gradient(circle at ${tilt.mx.toFixed(
              1
            )}% ${tilt.my.toFixed(
              1
            )}%, rgba(255,255,255,0.42) 0%, rgba(255,255,255,0.08) 26%, transparent 56%)`;
          }
        }
        const ctx = threeRef.current;
        if (ctx && ctx.modelRoot && !ss.orbitMode) {
          ctx.modelRoot.rotation.y = ctx.idleSpinY + THREE.MathUtils.degToRad(clampedRy * 0.75);
          ctx.modelRoot.rotation.x = THREE.MathUtils.degToRad(-clampedRx * 0.55);
          ctx.renderer.render(ctx.scene, ctx.camera);
        }
      },
      getNdcBounds: () => {
        const ctx = threeRef.current;
        if (!ctx || !ctx.modelRoot) {
          return { minX: 0, maxX: 0, minY: 0, maxY: 0, minZ: 0, maxZ: 0 };
        }
        return computeNdcBounds(ctx.modelRoot, ctx.camera);
      },
      getMemory: () => {
        const ctx = threeRef.current;
        if (!ctx) return { geometries: 0, textures: 0 };
        return {
          geometries: ctx.renderer.info.memory.geometries,
          textures: ctx.renderer.info.memory.textures,
        };
      },
      renderFrameForExport: (override) => {
        const ctx = threeRef.current;
        if (!ctx) return null;

        if (override?.spinOffsetY !== undefined) {
          if (!ctx.isExportLocked) {
            ctx.isExportLocked = true;
            ctx.savedSpinY = ctx.idleSpinY;
            ctx.savedCamPos.copy(ctx.camera.position);
            ctx.savedTarget.copy(ctx.controls.target);
          }
          if (ctx.modelRoot) {
            const pY = THREE.MathUtils.degToRad((override.tiltY ?? 0) * 0.75);
            const pX = THREE.MathUtils.degToRad(-(override.tiltX ?? 0) * 0.55);
            ctx.modelRoot.rotation.y = ctx.savedSpinY + override.spinOffsetY + pY;
            ctx.modelRoot.rotation.x = pX;
          }
        } else if (ctx.modelRoot && override) {
          // Instant single-frame render for PNG / HTML export
          const pY = THREE.MathUtils.degToRad(override.tiltY * 0.75);
          const pX = THREE.MathUtils.degToRad(-override.tiltX * 0.55);
          ctx.modelRoot.rotation.y = ctx.idleSpinY + pY;
          ctx.modelRoot.rotation.x = pX;
        }

        ctx.renderer.render(ctx.scene, ctx.camera);
        return ctx.renderer.domElement;
      },
      restoreAfterExport: () => {
        const ctx = threeRef.current;
        if (!ctx) return;
        if (ctx.isExportLocked) {
          ctx.idleSpinY = ctx.savedSpinY;
          ctx.camera.position.copy(ctx.savedCamPos);
          ctx.controls.target.copy(ctx.savedTarget);
          ctx.controls.update();
          ctx.isExportLocked = false;
        }
      },
    }),
    [handleLoadGlbFile, mountModel, resetCameraAndTilt]
  );

  // Pointer handlers for Card Tilt mode
  const handleCardPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (stageSettings.orbitMode || isExporting) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const nx = Math.max(-1, Math.min(1, ((e.clientX - rect.left) / rect.width) * 2 - 1));
    const ny = Math.max(-1, Math.min(1, ((e.clientY - rect.top) / rect.height) * 2 - 1));
    const maxTilt = clampTilt((16 * cardState.tiltStrength) / 100, 16);
    const { rx, ry } = mapPointerToTilt(nx, ny, maxTilt);

    tiltRef.current.pointerActive = true;
    tiltRef.current.deterministic = false;
    tiltRef.current.targetY = ry;
    tiltRef.current.targetX = rx;
    tiltRef.current.mx = (nx * 0.5 + 0.5) * 100;
    tiltRef.current.my = (ny * 0.5 + 0.5) * 100;
  };

  const handleCardPointerLeave = () => {
    tiltRef.current.pointerActive = false;
    tiltRef.current.deterministic = false;
    tiltRef.current.targetX = 0;
    tiltRef.current.targetY = 0;
  };

  // Drag-and-drop handlers on left stage pane
  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!isDraggingFile) setIsDraggingFile(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    setIsDraggingFile(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleLoadGlbFile(file);
    }
  };

  const rarity = RARITY_PRESETS[cardState.rarity];
  const backdrop = BACKDROP_PRESETS[cardState.backdrop];
  const badgeText = (cardState.badge.trim() || rarity.name).toUpperCase();
  const serialText = cardState.serial.trim() || '#001 / 100';
  const titleText = cardState.title.trim() || 'Untitled Artifact';
  const subtitleText = cardState.subtitle.trim() || '3D Artifact';

  const borderGradientCss = `linear-gradient(135deg, ${rarity.borderStops[0]} 0%, ${rarity.borderStops[1]} 34%, ${rarity.borderStops[2]} 68%, ${rarity.borderStops[3]} 100%)`;
  const foilGradientCss = `linear-gradient(118deg, transparent 15%, ${rarity.foilColors[0]} 34%, ${rarity.foilColors[1]} 47%, ${rarity.foilColors[2]} 60%, ${rarity.foilColors[3]} 73%, transparent 90%)`;

  return (
    <section
      className="relative flex flex-1 flex-col items-center justify-center overflow-hidden bg-ink select-none"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      aria-label="Interactive 3D Card Stage"
    >
      {/* Subtle monochrome studio radial background & Mint architectural ticks */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 44%, rgba(255,255,255,0.045) 0%, rgba(13,13,13,0.4) 48%, #090909 100%)',
        }}
      />
      <div className="pointer-events-none absolute inset-6 border border-line/50 rounded-xl">
        <span className="absolute -top-1.5 -left-1.5 font-mono text-[10px] text-dim">+</span>
        <span className="absolute -top-1.5 -right-1.5 font-mono text-[10px] text-dim">+</span>
        <span className="absolute -bottom-1.5 -left-1.5 font-mono text-[10px] text-dim">+</span>
        <span className="absolute -bottom-1.5 -right-1.5 font-mono text-[10px] text-dim">+</span>
      </div>

      {/* Subtle mode status indicator top-left of stage (lg+ only: on narrower stages the card reaches the top and covers it) */}
      <div className="pointer-events-none absolute top-9 left-10 z-10 hidden items-center gap-2 font-mono text-[11px] tracking-[0.08em] uppercase text-muted lg:flex">
        <span>{stageSettings.orbitMode ? 'MODEL ORBIT · DRAG TO SPIN' : 'CARD TILT · MOVE POINTER'}</span>
        <span className="text-dim">·</span>
        <span className="text-dim">5:7 RATIO</span>
      </div>

      {/* Centered 5:7 Collectible Card */}
      <div className="relative z-10 flex items-center justify-center px-6 pb-16 pt-4 h-full w-full">
        <div
          ref={cardTransformRef}
          onPointerMove={handleCardPointerMove}
          onPointerLeave={handleCardPointerLeave}
          className="relative aspect-[5/7] h-full max-h-[min(74vh,640px)] max-w-[min(86vw,460px)] will-change-transform"
          style={{
            borderRadius: '4.6% / 3.3%',
            padding: '0.75%',
            background: borderGradientCss,
            boxShadow: `0 32px 72px -12px rgba(0,0,0,0.88), 0 0 60px -10px ${rarity.glowColor}`,
            transformStyle: 'preserve-3d',
            cursor: stageSettings.orbitMode ? 'grab' : 'default',
          }}
        >
          {/* Inner card body */}
          <div
            className="relative flex h-full w-full flex-col overflow-hidden"
            style={{
              borderRadius: '4.0% / 2.85%',
              background: backdrop.previewCss,
              border: '1px solid rgba(255,255,255,0.15)',
            }}
          >
            {/* Procedural backdrop canvas matching export compositor 1:1 */}
            <canvas
              ref={backdropCanvasRef}
              width={500}
              height={700}
              className="pointer-events-none absolute inset-0 h-full w-full object-cover"
              aria-hidden="true"
            />

            {/* Header Row: Badge & Serial */}
            <div className="relative z-20 flex items-center justify-between gap-2 px-[3%] pt-[3%] pb-[2%]">
              <span
                className="truncate max-w-[54%] rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold tracking-[0.06em] uppercase"
                style={{
                  background: rarity.badgeBg,
                  border: `1px solid ${rarity.badgeBorder}`,
                  color: rarity.badgeText,
                }}
              >
                {badgeText}
              </span>
              <span className="truncate max-w-[42%] rounded-full border border-white/15 bg-black/75 px-2.5 py-0.5 font-mono text-[10px] font-medium text-light">
                {serialText}
              </span>
            </div>

            {/* 3D WebGL Artwork Window */}
            <div className="relative z-10 mx-[3%] flex-1 min-h-0">
              <div
                className="relative h-full w-full overflow-hidden rounded-[12px]"
                style={{
                  border: `1px solid ${rarity.innerStroke}`,
                  background:
                    'radial-gradient(circle at 50% 45%, rgba(255,255,255,0.025) 0%, rgba(0,0,0,0.56) 100%)',
                }}
              >
                <div ref={viewportRef} className="h-full w-full" />

                {/* Corner architectural brackets */}
                <span
                  className="pointer-events-none absolute top-2 left-2 h-3 w-3 border-t-2 border-l-2 rounded-tl-[2px]"
                  style={{ borderColor: rarity.cornerAccent }}
                />
                <span
                  className="pointer-events-none absolute top-2 right-2 h-3 w-3 border-t-2 border-r-2 rounded-tr-[2px]"
                  style={{ borderColor: rarity.cornerAccent }}
                />
                <span
                  className="pointer-events-none absolute bottom-2 left-2 h-3 w-3 border-b-2 border-l-2 rounded-bl-[2px]"
                  style={{ borderColor: rarity.cornerAccent }}
                />
                <span
                  className="pointer-events-none absolute bottom-2 right-2 h-3 w-3 border-b-2 border-r-2 rounded-br-[2px]"
                  style={{ borderColor: rarity.cornerAccent }}
                />

                {isLoadingFile && (
                  <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/70 backdrop-blur-xs">
                    <span className="font-mono text-xs tracking-[0.08em] uppercase text-white">
                      Parsing GLB...
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Bottom Info Plate */}
            <div className="relative z-20 mx-[3%] mt-[2.4%] rounded-[12px] border border-white/11 bg-[#050507]/92 px-3 pt-2.5 pb-2.5 backdrop-blur-xs">
              <div
                className="mb-1.5 h-[2px] w-10 rounded-full"
                style={{ backgroundColor: rarity.cornerAccent }}
              />
              <div className="truncate text-[18px] leading-tight font-semibold tracking-[-0.03em] text-white">
                {titleText}
              </div>
              <div className="mt-0.5 truncate text-[11px] text-zinc-400">
                {subtitleText}
              </div>

              <div className="mt-2.5 grid grid-cols-3 gap-1.5 border-t border-white/8 pt-2">
                {cardState.stats.map((stat, idx) => (
                  <div
                    key={idx}
                    className="min-w-0 rounded-[8px] border border-white/8 bg-white/[0.03] px-2 py-1.5"
                  >
                    <div className="truncate font-mono text-[9px] tracking-[0.06em] uppercase text-muted">
                      {stat.label || 'STAT'}
                    </div>
                    <div className="mt-0.5 truncate text-[13px] font-semibold tracking-[-0.02em] text-white">
                      {stat.value || '—'}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Footer Watermark */}
            {cardState.showWatermark ? (
              <div className="relative z-20 flex items-center justify-between px-[3.8%] py-[2%]">
                <div className="flex items-center gap-1.5">
                  <MintLogo size={14} />
                  <span className="text-[10px] font-medium text-light">Mint.gg</span>
                </div>
                <span className="font-mono text-[9px] tracking-[0.08em] uppercase text-dim">
                  {rarity.isLenticular ? 'LENTICULAR PRISM' : 'GLB COLLECTIBLE'}
                </span>
              </div>
            ) : (
              <div className="h-[2.6%]" />
            )}

            {/* Dynamic Lenticular Canvas Overlay (pixel mosaic + aurora + vertical micro-ridges + prismatic beam) */}
            {rarity.isLenticular && (
              <canvas
                ref={lenticularCanvasRef}
                width={500}
                height={700}
                className="pointer-events-none absolute inset-0 z-30 h-full w-full"
                aria-hidden="true"
              />
            )}

            {/* Dynamic Holographic Foil Overlay (standard rarities) */}
            <div
              ref={foilOverlayRef}
              className="pointer-events-none absolute inset-0 z-30 transition-opacity duration-150"
              style={{
                mixBlendMode: 'screen',
                backgroundImage: foilGradientCss,
                backgroundSize: '240% 240%',
                opacity:
                  !rarity.isLenticular && stageSettings.foilSheen
                    ? (cardState.foilIntensity / 100) * 0.24
                    : 0,
              }}
            />
            <div
              ref={specOverlayRef}
              className="pointer-events-none absolute inset-0 z-30 transition-opacity duration-150"
              style={{
                mixBlendMode: 'screen',
                opacity:
                  !rarity.isLenticular && stageSettings.foilSheen
                    ? (cardState.foilIntensity / 100) * 0.26
                    : 0,
              }}
            />
            {!rarity.isLenticular && (
              <div
                className="pointer-events-none absolute inset-0 z-30"
                style={{
                  mixBlendMode: 'overlay',
                  opacity: stageSettings.foilSheen
                    ? (cardState.foilIntensity / 100) * 0.12
                    : 0,
                  backgroundImage:
                    'repeating-linear-gradient(-35deg, rgba(255,255,255,0.22) 0px, rgba(255,255,255,0.22) 1px, transparent 1px, transparent 6px)',
                }}
              />
            )}
          </div>
        </div>
      </div>

      {/* Floating Bottom-Center Stage Control Bar (Mint v3 pill dock) */}
      <div
        className="absolute bottom-6 left-1/2 z-20 flex max-w-[calc(100%-24px)] -translate-x-1/2 items-center gap-1 rounded-full border border-line-control bg-raised/90 p-1.5 backdrop-blur-md"
        role="toolbar"
        aria-label="Stage Controls"
      >
        <button
          type="button"
          onClick={onToggleAutoSway}
          aria-pressed={stageSettings.autoSway}
          className={`btn h-8 px-2.5 lg:px-3 text-xs ${
            stageSettings.autoSway ? 'btn-ghost-active' : 'btn-secondary border-transparent bg-transparent'
          }`}
        >
          <Waves className="h-3.5 w-3.5" />
          <span>Auto-Sway</span>
        </button>

        <button
          type="button"
          onClick={onToggleOrbitMode}
          aria-pressed={stageSettings.orbitMode}
          className={`btn h-8 px-2.5 lg:px-3 text-xs ${
            stageSettings.orbitMode ? 'btn-ghost-active' : 'btn-secondary border-transparent bg-transparent'
          }`}
        >
          <Orbit className="h-3.5 w-3.5" />
          <span>Model Orbit</span>
        </button>

        <button
          type="button"
          onClick={onToggleFoilSheen}
          aria-pressed={stageSettings.foilSheen}
          className={`btn h-8 px-2.5 lg:px-3 text-xs ${
            stageSettings.foilSheen ? 'btn-ghost-active' : 'btn-secondary border-transparent bg-transparent'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span>Foil Sheen</span>
        </button>

        <div className="mx-0.5 h-4 w-px bg-line-strong" aria-hidden="true" />

        <button
          type="button"
          onClick={resetCameraAndTilt}
          className="btn h-8 px-2.5 lg:px-3 text-xs btn-secondary border-transparent bg-transparent text-light hover:text-white"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Reset View</span>
        </button>
      </div>

      {/* Full-pane Drag-and-Drop Overlay for .glb files */}
      {isDraggingFile && (
        <div className="absolute inset-4 z-40 flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/60 bg-ink/90 backdrop-blur-md">
          <div className="flex h-12 w-12 items-center justify-center rounded-full border border-line-strong bg-raised">
            <Upload className="h-5 w-5 text-white" />
          </div>
          <p className="mt-4 text-lg font-normal tracking-[-0.03em] text-white">
            Drop .GLB model to frame
          </p>
          <p className="mt-1 font-mono text-xs tracking-[0.06em] uppercase text-muted">
            Processed locally · Zero upload
          </p>
        </div>
      )}
    </section>
  );
});
