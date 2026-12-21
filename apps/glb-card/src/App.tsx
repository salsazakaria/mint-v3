import { useCallback, useEffect, useRef, useState } from 'react';
import { CardCustomizer } from './components/CardCustomizer';
import { CardStage, type CardStageHandle } from './components/CardStage';
import { ToastStack } from './components/ToastStack';
import { TopHeader } from './components/TopHeader';
import { SiteNav } from './components/SiteNav';
import { WelcomeModal } from './components/WelcomeModal';
import type {
  BackdropId,
  CardState,
  ModelStats,
  RarityId,
  StageSettings,
  ToastMessage,
} from './types/card';
import {
  createStatsFromModel,
  deriveTitleFromFilename,
  RARITY_PRESETS,
} from './utils/cardPresets';
import { DEMO_MODEL_FILENAME } from './utils/demoModel';
import {
  exportCardPng,
  exportCardWebm,
  exportHoloHtml,
  getSupportedWebmMime,
} from './utils/exporters';
import type { NdcBounds } from './utils/modelFraming';

interface GlbCardDebugApi {
  getCardState: () => {
    title: string;
    subtitle: string;
    serial: string;
    rarity: RarityId;
    backdrop: BackdropId;
    stats: CardState['stats'];
    tilt: { rx: number; ry: number };
    mode: 'orbit' | 'tilt';
    foilIntensity: number;
  };
  setTilt: (rx: number, ry: number) => void;
  getModelInfo: () => {
    sizeMeters: { x: number; y: number; z: number; max: number };
    triangleCount: number;
    meshCount: number;
    ndcBounds: NdcBounds;
  };
  getMemory: () => { geometries: number; textures: number };
  getExportCapabilities: () => { supportedWebMMime: string | null };
}

declare global {
  interface Window {
    __glbCardDebug?: GlbCardDebugApi;
  }
}

function getInitialAutoSway(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return true;
  return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

const INITIAL_CARD_STATE: CardState = {
  rarity: 'lenticular',
  backdrop: 'obsidian',
  foilIntensity: RARITY_PRESETS.lenticular.defaultFoil,
  tiltStrength: 78,
  modelZoom: 1.0,
  modelYOffset: 0,
  title: 'Aegis Core',
  subtitle: 'Procedural 3D Artifact',
  serial: '#001 / 100',
  badge: RARITY_PRESETS.lenticular.name,
  stats: [
    { label: 'TRIS', value: '—' },
    { label: 'PARTS', value: '—' },
    { label: 'SIZE', value: '—' },
  ],
  showWatermark: true,
};

export default function App() {
  const stageRef = useRef<CardStageHandle | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const toastIdRef = useRef(1);

  const [isWelcomeOpen, setIsWelcomeOpen] = useState<boolean>(true);
  const [cardState, setCardState] = useState<CardState>(INITIAL_CARD_STATE);
  const [stageSettings, setStageSettings] = useState<StageSettings>(() => ({
    autoSway: getInitialAutoSway(),
    orbitMode: false,
    foilSheen: true,
  }));

  const [activeFilename, setActiveFilename] = useState<string>(DEMO_MODEL_FILENAME);
  const [isDemoModel, setIsDemoModel] = useState<boolean>(true);
  const [modelStats, setModelStats] = useState<ModelStats | null>(null);

  const [exportingType, setExportingType] = useState<'png' | 'webm' | 'html' | null>(null);
  const [webmProgress, setWebmProgress] = useState<number>(0);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const debugStateRef = useRef({ cardState, stageSettings, modelStats });
  debugStateRef.current = { cardState, stageSettings, modelStats };

  useEffect(() => {
    if (!import.meta.env.DEV) return;

    window.__glbCardDebug = {
      getCardState: () => {
        const { cardState: cs, stageSettings: ss } = debugStateRef.current;
        const tilt = stageRef.current?.getCurrentTilt() ?? { x: 0, y: 0 };
        return {
          title: cs.title,
          subtitle: cs.subtitle,
          serial: cs.serial,
          rarity: cs.rarity,
          backdrop: cs.backdrop,
          stats: cs.stats,
          tilt: { rx: tilt.x, ry: tilt.y },
          mode: ss.orbitMode ? 'orbit' : 'tilt',
          foilIntensity: cs.foilIntensity,
        };
      },
      setTilt: (rx: number, ry: number) => {
        stageRef.current?.setDeterministicTilt(rx, ry);
      },
      getModelInfo: () => {
        const stats = debugStateRef.current.modelStats;
        const ndcBounds = stageRef.current?.getNdcBounds() ?? {
          minX: 0,
          maxX: 0,
          minY: 0,
          maxY: 0,
          minZ: 0,
          maxZ: 0,
        };
        return {
          sizeMeters: {
            x: stats?.dimensionsMeters.x ?? 0,
            y: stats?.dimensionsMeters.y ?? 0,
            z: stats?.dimensionsMeters.z ?? 0,
            max: stats?.maxDimMeters ?? 0,
          },
          triangleCount: stats?.triangleCount ?? 0,
          meshCount: stats?.meshCount ?? 0,
          ndcBounds,
        };
      },
      getMemory: () => {
        return stageRef.current?.getMemory() ?? { geometries: 0, textures: 0 };
      },
      getExportCapabilities: () => ({
        supportedWebMMime: getSupportedWebmMime(),
      }),
    };

    return () => {
      delete window.__glbCardDebug;
    };
  }, []);

  const isExporting = exportingType !== null;

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (type: ToastMessage['type'], message: string, durationMs = 5200) => {
      const id = toastIdRef.current++;
      setToasts((prev) => [...prev.slice(-2), { id, type, message }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, durationMs);
    },
    []
  );

  // Sync prefers-reduced-motion media query changes
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handler = (ev: MediaQueryListEvent) => {
      if (ev.matches) {
        setStageSettings((prev) => ({ ...prev, autoSway: false }));
      }
    };
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const handleCardPatch = useCallback((patch: Partial<CardState>) => {
    setCardState((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleSelectRarity = useCallback((rarity: RarityId) => {
    setCardState((prev) => {
      const prevPresetName = RARITY_PRESETS[prev.rarity].name;
      const nextPreset = RARITY_PRESETS[rarity];
      const shouldSyncBadge =
        !prev.badge.trim() || prev.badge.trim() === prevPresetName;
      return {
        ...prev,
        rarity,
        foilIntensity: nextPreset.defaultFoil,
        badge: shouldSyncBadge ? nextPreset.name : prev.badge,
      };
    });
  }, []);

  const handleSelectBackdrop = useCallback((backdrop: BackdropId) => {
    setCardState((prev) => ({ ...prev, backdrop }));
  }, []);

  const handleUpdateStat = useCallback(
    (index: 0 | 1 | 2, field: 'label' | 'value', value: string) => {
      setCardState((prev) => {
        const nextStats = [...prev.stats] as CardState['stats'];
        nextStats[index] = { ...nextStats[index], [field]: value };
        return { ...prev, stats: nextStats };
      });
    },
    []
  );

  const handleModelLoaded = useCallback(
    ({
      filename,
      stats,
      isDemo,
    }: {
      filename: string;
      stats: ModelStats;
      isDemo: boolean;
    }) => {
      setActiveFilename(filename);
      setIsDemoModel(isDemo);
      setModelStats(stats);

      const autoStats = createStatsFromModel(stats);
      setCardState((prev) => ({
        ...prev,
        title: isDemo ? 'Aegis Core' : deriveTitleFromFilename(filename),
        subtitle: isDemo ? 'Procedural 3D Artifact' : '3D Artifact',
        stats: autoStats,
      }));

      if (!isDemo) {
        pushToast('success', `Loaded ${filename} locally.`);
      }
    },
    [pushToast]
  );

  const handleAutoFillStats = useCallback(() => {
    if (!modelStats) return;
    setCardState((prev) => ({
      ...prev,
      stats: createStatsFromModel(modelStats),
    }));
    pushToast('info', 'Stat chips synced from active GLB geometry.');
  }, [modelStats, pushToast]);

  const handleUploadFile = useCallback((file: File) => {
    void stageRef.current?.loadGlbFile(file);
  }, []);

  const handleLoadDemo = useCallback(() => {
    stageRef.current?.loadDemoModel();
    pushToast('info', 'Loaded built-in Demo_Aegis_Core.glb.');
  }, [pushToast]);

  const handleExportPng = useCallback(async () => {
    if (isExporting || !stageRef.current) return;
    setExportingType('png');
    try {
      const tilt = stageRef.current.getCurrentTilt();
      const savedName = await exportCardPng(
        cardState,
        stageRef.current,
        tilt,
        stageSettings.foilSheen
      );
      pushToast('success', `Saved ${savedName} (1000 × 1400 PNG).`);
    } catch (err) {
      pushToast(
        'error',
        err instanceof Error ? err.message : 'Failed to export PNG.'
      );
    } finally {
      setExportingType(null);
    }
  }, [cardState, isExporting, pushToast, stageSettings.foilSheen]);

  const handleExportWebm = useCallback(async () => {
    if (isExporting || !stageRef.current) return;
    setExportingType('webm');
    setWebmProgress(0);
    try {
      const savedName = await exportCardWebm(
        cardState,
        stageRef.current,
        stageSettings.foilSheen,
        (pct) => setWebmProgress(pct)
      );
      pushToast('success', `Saved ${savedName} (3.5s WebM loop).`);
    } catch (err) {
      pushToast(
        'error',
        err instanceof Error ? err.message : 'Failed to record WebM loop.'
      );
    } finally {
      setExportingType(null);
      setWebmProgress(0);
    }
  }, [cardState, isExporting, pushToast, stageSettings.foilSheen]);

  const handleExportHtml = useCallback(async () => {
    if (isExporting || !stageRef.current) return;
    setExportingType('html');
    try {
      const savedName = await exportHoloHtml(
        cardState,
        stageRef.current,
        stageSettings.foilSheen
      );
      pushToast('success', `Saved ${savedName} (offline interactive Holo card).`);
    } catch (err) {
      pushToast(
        'error',
        err instanceof Error ? err.message : 'Failed to export Holo HTML.'
      );
    } finally {
      setExportingType(null);
    }
  }, [cardState, isExporting, pushToast, stageSettings.foilSheen]);

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-ink text-white">
      <SiteNav current="glb-card" />
      <TopHeader
        filename={activeFilename}
        isDemo={isDemoModel}
        isExporting={isExporting}
        exportingType={exportingType}
        webmProgress={webmProgress}
        fileInputRef={fileInputRef}
        onUploadFile={handleUploadFile}
        onLoadDemo={handleLoadDemo}
        onExportPng={() => void handleExportPng()}
        onExportWebm={() => void handleExportWebm()}
        onExportHtml={() => void handleExportHtml()}
        onOpenHelp={() => setIsWelcomeOpen(true)}
      />

      <main className="flex min-h-0 flex-1 overflow-hidden">
        <CardStage
          ref={stageRef}
          cardState={cardState}
          stageSettings={stageSettings}
          onToggleAutoSway={() =>
            setStageSettings((prev) => ({ ...prev, autoSway: !prev.autoSway }))
          }
          onToggleOrbitMode={() =>
            setStageSettings((prev) => ({ ...prev, orbitMode: !prev.orbitMode }))
          }
          onToggleFoilSheen={() =>
            setStageSettings((prev) => ({ ...prev, foilSheen: !prev.foilSheen }))
          }
          onModelLoaded={handleModelLoaded}
          onError={(msg) => pushToast('error', msg)}
          isExporting={isExporting}
        />

        <CardCustomizer
          state={cardState}
          onChange={handleCardPatch}
          onSelectRarity={handleSelectRarity}
          onSelectBackdrop={handleSelectBackdrop}
          onUpdateStat={handleUpdateStat}
          onAutoFillStats={handleAutoFillStats}
        />
      </main>

      <ToastStack toasts={toasts} onDismiss={dismissToast} />

      <WelcomeModal
        isOpen={isWelcomeOpen}
        onClose={() => setIsWelcomeOpen(false)}
        onUploadClick={() => fileInputRef.current?.click()}
      />
    </div>
  );
}
