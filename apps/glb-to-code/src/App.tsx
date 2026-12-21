import { useCallback, useMemo, useState } from 'react';
import { AlertCircle, X } from 'lucide-react';
import { TopHeader } from './components/TopHeader';
import { SiteNav } from './components/SiteNav';
import { HierarchyPanel } from './components/HierarchyPanel';
import { Viewport3D } from './components/Viewport3D';
import { CodePanel } from './components/CodePanel';
import { WelcomeDialog } from './components/WelcomeDialog';
import type { ParsedScene } from './types/scene';

const WELCOME_STORAGE_KEY = 'mint_glb_welcome_seen';

interface LoadRequest {
  id: number;
  type: 'demo' | 'file';
  file?: File;
}

export function App() {
  const [loadRequest, setLoadRequest] = useState<LoadRequest>({
    id: 1,
    type: 'demo',
  });
  const [parsedScene, setParsedScene] = useState<ParsedScene | null>(null);
  const [selectedMeshUuid, setSelectedMeshUuid] = useState<string | null>(null);
  const [visibilityOverrides, setVisibilityOverrides] = useState<
    Record<string, boolean>
  >({});
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showWelcome, setShowWelcome] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(WELCOME_STORAGE_KEY) !== '1';
    } catch {
      return true;
    }
  });

  const handleCloseWelcome = useCallback(() => {
    setShowWelcome(false);
    try {
      window.localStorage.setItem(WELCOME_STORAGE_KEY, '1');
    } catch {
      // ignore storage errors in private browsing
    }
  }, []);

  const handleOpenWelcome = useCallback(() => {
    setShowWelcome(true);
  }, []);

  const handleSceneLoaded = useCallback((scene: ParsedScene) => {
    setParsedScene(scene);
    setSelectedMeshUuid(null);
    setVisibilityOverrides({});
    setErrorMessage(null);
  }, []);

  const handleUploadFile = useCallback((file: File) => {
    setErrorMessage(null);
    setShowWelcome(false);
    try {
      window.localStorage.setItem(WELCOME_STORAGE_KEY, '1');
    } catch {
      // ignore storage errors
    }
    setLoadRequest((prev) => ({
      id: prev.id + 1,
      type: 'file',
      file,
    }));
  }, []);

  const handleLoadDemo = useCallback(() => {
    setErrorMessage(null);
    setLoadRequest((prev) => ({
      id: prev.id + 1,
      type: 'demo',
    }));
  }, []);

  const handleToggleVisibility = useCallback(
    (uuid: string, nextVisible: boolean) => {
      setVisibilityOverrides((prev) => ({
        ...prev,
        [uuid]: nextVisible,
      }));
    },
    []
  );

  const handleError = useCallback((message: string) => {
    setErrorMessage(message);
  }, []);

  const selectedNode = useMemo(() => {
    if (!parsedScene || !selectedMeshUuid) return null;
    return parsedScene.meshes.find((m) => m.uuid === selectedMeshUuid) ?? null;
  }, [parsedScene, selectedMeshUuid]);

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-ink text-muted">
      {/* Compact Top Header (h-12) */}
      <SiteNav current="glb-to-code" />
      <TopHeader
        parsedScene={parsedScene}
        onUploadFile={handleUploadFile}
        onLoadDemo={handleLoadDemo}
        onOpenHelp={handleOpenWelcome}
      />

      {/* 3-Pane IDE Body */}
      <main className="flex-1 min-h-0 flex overflow-hidden relative">
        {/* Left Pane: Scene Hierarchy & Materials */}
        <HierarchyPanel
          parsedScene={parsedScene}
          selectedMeshUuid={selectedMeshUuid}
          visibilityOverrides={visibilityOverrides}
          onSelectMesh={setSelectedMeshUuid}
          onToggleVisibility={handleToggleVisibility}
        />

        {/* Center Pane: Interactive 3D Viewport */}
        <Viewport3D
          loadRequest={loadRequest}
          selectedMeshUuid={selectedMeshUuid}
          selectedNode={selectedNode}
          visibilityOverrides={visibilityOverrides}
          onSceneLoaded={handleSceneLoaded}
          onSelectMesh={setSelectedMeshUuid}
          onDropFile={handleUploadFile}
          onError={handleError}
        />

        {/* Right Pane: Live Code Generator */}
        <CodePanel
          parsedScene={parsedScene}
          selectedMeshUuid={selectedMeshUuid}
        />

        {/* Dismissible Error Toast */}
        {errorMessage && (
          <div
            role="alert"
            className="fixed bottom-16 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2.5 max-w-md rounded-[12px] bg-panel border border-line-strong px-4 py-2.5 mint-popover"
          >
            <AlertCircle
              className="w-4 h-4 shrink-0 text-[#ff8a7a]"
              strokeWidth={1.6}
            />
            <span className="text-[13px] text-[#ff8a7a] leading-snug">
              {errorMessage}
            </span>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              className="ml-1 inline-flex h-6 w-6 items-center justify-center rounded-full text-muted hover:text-white hover:bg-raised shrink-0"
              aria-label="Dismiss error"
            >
              <X className="w-3.5 h-3.5" strokeWidth={1.6} />
            </button>
          </div>
        )}
        {/* Welcome / Quick-Start Modal */}
        <WelcomeDialog
          open={showWelcome}
          onClose={handleCloseWelcome}
          onUploadFile={handleUploadFile}
        />
      </main>
    </div>
  );
}

export default App;
