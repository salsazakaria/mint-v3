import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type * as THREE from 'three';
import { TopHeader } from './components/TopHeader';
import { SiteNav } from './components/SiteNav';
import { Viewport3D } from './components/Viewport3D';
import { DiagnosticsStrip } from './components/DiagnosticsStrip';
import { BriefComposer } from './components/BriefComposer';
import { ToastContainer } from './components/ToastContainer';
import { WelcomeModal } from './components/WelcomeModal';
import type {
  BriefOptions,
  SceneReport,
  ToastMessage,
  VisualAidsState,
} from './types/brief';
import { buildDemoCabinet } from './utils/demoCabinet';
import { analyzeScene, withPolyBudget } from './utils/briefAnalyzer';
import { generateBrief } from './utils/briefGenerator';
import { GlbLoadError, parseGlbFile } from './utils/glbLoader';

const DEFAULT_OPTIONS: BriefOptions = {
  format: 'agents',
  detailLevel: 'standard',
  pipeline: 'three-r3f',
  polyBudget: 15000,
  includeMaterialValues: false,
  includeCodeSnippet: true,
};

const DEFAULT_AIDS: VisualAidsState = {
  boundsBox: true,
  pivotAxes: true,
  grid: true,
  humanRef: false,
};

const WELCOME_STORAGE_KEY = 'mint-glb-brief:welcome-dismissed';

function readInitialWelcomeOpen(): boolean {
  try {
    return window.localStorage.getItem(WELCOME_STORAGE_KEY) !== '1';
  } catch {
    return true;
  }
}

export function App() {
  const [modelObject, setModelObject] = useState<THREE.Object3D | null>(null);
  const [baseReport, setBaseReport] = useState<SceneReport | null>(null);
  const [options, setOptions] = useState<BriefOptions>(DEFAULT_OPTIONS);
  const [visualAids, setVisualAids] = useState<VisualAidsState>(DEFAULT_AIDS);
  const [isLoading, setIsLoading] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [welcomeOpen, setWelcomeOpen] = useState<boolean>(readInitialWelcomeOpen);

  const handleCloseWelcome = useCallback(() => {
    setWelcomeOpen(false);
    try {
      window.localStorage.setItem(WELCOME_STORAGE_KEY, '1');
    } catch {
      // Ignore storage errors in restricted contexts
    }
  }, []);

  const activeModelRef = useRef<THREE.Object3D | null>(null);
  const toastCounterRef = useRef(0);

  const pushToast = useCallback(
    (kind: ToastMessage['kind'], title: string, description: string) => {
      toastCounterRef.current += 1;
      const id = toastCounterRef.current;
      setToasts((prev) => [...prev.slice(-2), { id, kind, title, description }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 7500);
    },
    [],
  );

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const replaceActiveModel = useCallback(
    (nextModel: THREE.Object3D, nextReport: SceneReport) => {
      activeModelRef.current = nextModel;
      setModelObject(nextModel);
      setBaseReport(nextReport);
    },
    [],
  );

  const loadDemoModel = useCallback(() => {
    const demo = buildDemoCabinet();
    const report = analyzeScene(demo.scene, {
      fileName: demo.fileName,
      fileSizeBytes: demo.fileSizeBytes,
      animations: demo.animations,
      polyBudget: DEFAULT_OPTIONS.polyBudget,
      isDemo: true,
    });
    replaceActiveModel(demo.scene, report);
  }, [replaceActiveModel]);

  // Load procedural Demo_Cabinet on startup (Viewport3D owns GPU disposal on swap/unmount)
  useEffect(() => {
    loadDemoModel();
  }, [loadDemoModel]);

  const handleUploadFile = useCallback(
    async (file: File) => {
      setIsLoading(true);
      try {
        const parsed = await parseGlbFile(file);
        const report = analyzeScene(parsed.scene, {
          fileName: parsed.fileName,
          fileSizeBytes: parsed.fileSizeBytes,
          animations: parsed.animations,
          polyBudget: options.polyBudget,
          isDemo: false,
        });
        replaceActiveModel(parsed.scene, report);
        if (report.isEmpty) {
          pushToast(
            'warn',
            'Empty scene detected',
            `"${file.name}" parsed without renderable mesh geometry (EMPTY_SCENE).`,
          );
        }
      } catch (err) {
        if (err instanceof GlbLoadError) {
          const title =
            err.code === 'COMPRESSED_UNSUPPORTED'
              ? 'Draco / Meshopt compression detected'
              : err.code === 'INVALID_FORMAT'
                ? 'Invalid file format'
                : err.code === 'TIMEOUT'
                  ? 'GLB parse timed out'
                  : 'Failed to parse .GLB';
          pushToast('error', title, err.message);
        } else {
          pushToast(
            'error',
            'Failed to load .GLB',
            err instanceof Error ? err.message : 'Unexpected parsing error.',
          );
        }
      } finally {
        setIsLoading(false);
      }
    },
    [options.polyBudget, pushToast, replaceActiveModel],
  );

  // Recompute diagnostics reactively when polyBudget changes
  const activeReport = useMemo(() => {
    if (!baseReport) return null;
    return withPolyBudget(baseReport, options.polyBudget);
  }, [baseReport, options.polyBudget]);

  // Generate brief live as report or tuning controls change
  const brief = useMemo(() => {
    if (!activeReport) {
      return {
        content: '// Loading scene...',
        approxTokens: 5,
        charCount: 19,
        suggestedFilename: 'CONTEXT.md',
      };
    }
    return generateBrief(activeReport, options);
  }, [activeReport, options]);

  const handleChangeOptions = useCallback((patch: Partial<BriefOptions>) => {
    setOptions((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleToggleAid = useCallback((key: keyof VisualAidsState) => {
    setVisualAids((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-ink text-muted">
      <SiteNav current="glb-brief" />
      <TopHeader
        report={activeReport}
        approxTokens={brief.approxTokens}
        onUploadFile={handleUploadFile}
        onLoadDemo={loadDemoModel}
        onOpenHelp={() => setWelcomeOpen(true)}
        isLoading={isLoading}
      />

      <main className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
        {/* Left Pane: Visual Audit Viewport + Diagnostics Strip */}
        <div className="w-full h-[54vh] md:h-auto md:w-[44%] md:min-w-[360px] shrink-0 flex flex-col border-b md:border-b-0 md:border-r border-line min-h-0">
          <Viewport3D
            modelObject={modelObject}
            report={activeReport}
            visualAids={visualAids}
            onToggleAid={handleToggleAid}
            onFileDrop={handleUploadFile}
            isLoading={isLoading}
          />
          <DiagnosticsStrip report={activeReport} />
        </div>

        {/* Right Pane: Brief Composer & Preview */}
        <BriefComposer
          options={options}
          brief={brief}
          onChangeOptions={handleChangeOptions}
        />
      </main>

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      <WelcomeModal
        open={welcomeOpen}
        onClose={handleCloseWelcome}
        onUploadFile={handleUploadFile}
      />
    </div>
  );
}

export default App;
