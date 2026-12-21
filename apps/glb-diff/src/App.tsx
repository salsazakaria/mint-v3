import { useCallback, useEffect, useRef, useState } from 'react'
import { MetricDiffBar } from './components/MetricDiffBar'
import { SplitViewport } from './components/SplitViewport'
import { ToastStack } from './components/Toast'
import { TopHeader } from './components/TopHeader'
import { SiteNav } from './components/SiteNav';
import { WelcomeModal } from './components/WelcomeModal'
import { SplitViewportEngine } from './engine/SplitViewportEngine'
import type {
  ScaleMode,
  ShadingMode,
  SlotId,
  SlotState,
  ToastMessage,
} from './types/comparator'
import { exportComparisonCard } from './utils/exportComparisonCard'

const INITIAL_SLOT_A: SlotState = {
  id: 'A',
  label: 'Clean_Topology.glb',
  fileName: 'Clean_Topology.glb',
  stats: null,
  loading: false,
}

const INITIAL_SLOT_B: SlotState = {
  id: 'B',
  label: 'Melted_Blob.glb',
  fileName: 'Melted_Blob.glb',
  stats: null,
  loading: false,
}

const WELCOME_STORAGE_KEY = 'mint_glb_diff_welcome_seen'

function shouldShowWelcomeOnVisit(): boolean {
  try {
    return window.localStorage.getItem(WELCOME_STORAGE_KEY) !== '1'
  } catch {
    return true
  }
}

export function App() {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const engineRef = useRef<SplitViewportEngine | null>(null)
  const toastIdRef = useRef(1)

  const [slotA, setSlotA] = useState<SlotState>(INITIAL_SLOT_A)
  const [slotB, setSlotB] = useState<SlotState>(INITIAL_SLOT_B)
  const [shadingMode, setShadingMode] = useState<ShadingMode>('pbr')
  const [wireframeEnabled, setWireframeEnabled] = useState(false)
  const [scaleMode, setScaleMode] = useState<ScaleMode>('true')
  const [gridVisible, setGridVisible] = useState(true)
  const [autoRotate, setAutoRotate] = useState(false)
  const [metricsCollapsed, setMetricsCollapsed] = useState(false)
  const [welcomeOpen, setWelcomeOpen] = useState<boolean>(shouldShowWelcomeOnVisit)
  const [exporting, setExporting] = useState(false)
  const [toasts, setToasts] = useState<ToastMessage[]>([])

  const handleCloseWelcome = useCallback(() => {
    setWelcomeOpen(false)
    try {
      window.localStorage.setItem(WELCOME_STORAGE_KEY, '1')
    } catch {
      // Ignore storage failures in restricted contexts
    }
  }, [])

  const pushToast = useCallback(
    (kind: ToastMessage['kind'], title: string, detail?: string) => {
      const id = toastIdRef.current++
      setToasts((prev) => [...prev.slice(-2), { id, kind, title, detail }])
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id))
      }, 4800)
    },
    []
  )

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  // Initialize Three.js Split-Screen Engine + load built-in demo pair on startup
  useEffect(() => {
    const container = containerRef.current
    const canvas = canvasRef.current
    if (!container || !canvas) return

    const engine = new SplitViewportEngine(container, canvas)
    engineRef.current = engine

    if (import.meta.env.DEV) {
      window.__glbDiffDebug = {
        getCamera: () => engine.getDebugCamera(),
        setCamera: (pos, target) => engine.setDebugCamera(pos, target),
        getModelInfo: () => engine.getDebugModelInfo(),
        getMemory: () => engine.getDebugMemory(),
        getOriginalMaterialsRestored: () =>
          engine.getOriginalMaterialsRestored(),
      }
    }

    const { statsA, statsB } = engine.loadDemoPair()
    setSlotA({
      id: 'A',
      label: 'Clean_Topology.glb',
      fileName: 'Clean_Topology.glb',
      stats: statsA,
      loading: false,
    })
    setSlotB({
      id: 'B',
      label: 'Melted_Blob.glb',
      fileName: 'Melted_Blob.glb',
      stats: statsB,
      loading: false,
    })

    return () => {
      if (import.meta.env.DEV) {
        delete window.__glbDiffDebug
      }
      engine.dispose()
      engineRef.current = null
    }
  }, [])

  // Sync UI state -> Three.js engine
  useEffect(() => {
    engineRef.current?.setShadingMode(shadingMode)
  }, [shadingMode])

  useEffect(() => {
    engineRef.current?.setWireframeEnabled(wireframeEnabled)
  }, [wireframeEnabled])

  useEffect(() => {
    engineRef.current?.setScaleMode(scaleMode)
  }, [scaleMode])

  useEffect(() => {
    engineRef.current?.setGridVisible(gridVisible)
  }, [gridVisible])

  useEffect(() => {
    engineRef.current?.setAutoRotate(autoRotate)
  }, [autoRotate])

  // Keyboard shortcuts for rapid topology inspection
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (welcomeOpen) return
      const target = e.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return

      const key = e.key.toLowerCase()
      if (key === '1') setShadingMode('pbr')
      else if (key === '2') setShadingMode('clay')
      else if (key === '3') setShadingMode('normals')
      else if (key === 'w') setWireframeEnabled((v) => !v)
      else if (key === 'g') setGridVisible((v) => !v)
      else if (key === 'r') engineRef.current?.frameCamera()
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [welcomeOpen])

  const handleLoadDemoPair = useCallback(() => {
    const engine = engineRef.current
    if (!engine) return
    const { statsA, statsB } = engine.loadDemoPair()
    setSlotA({
      id: 'A',
      label: 'Clean_Topology.glb',
      fileName: 'Clean_Topology.glb',
      stats: statsA,
      loading: false,
    })
    setSlotB({
      id: 'B',
      label: 'Melted_Blob.glb',
      fileName: 'Melted_Blob.glb',
      stats: statsB,
      loading: false,
    })
    pushToast('info', 'Demo pair loaded', 'Clean_Topology.glb vs. Melted_Blob.glb')
  }, [pushToast])

  const handleFileDrop = useCallback(
    async (slotId: SlotId, file: File) => {
      const engine = engineRef.current
      if (!engine) return

      const setSlot = slotId === 'A' ? setSlotA : setSlotB
      setSlot((prev) => ({ ...prev, loading: true }))

      try {
        const stats = await engine.loadGLBFile(slotId, file)
        setSlot({
          id: slotId,
          label: file.name,
          fileName: file.name,
          stats,
          loading: false,
        })
      } catch (err) {
        // Keep existing model intact in that slot
        setSlot((prev) => ({ ...prev, loading: false }))
        const message =
          err instanceof Error
            ? err.message
            : 'Unable to load the dropped file as a valid GLB.'
        pushToast('error', `Slot ${slotId} load failed`, message)
      }
    },
    [pushToast]
  )

  const handleLabelChange = useCallback((slotId: SlotId, label: string) => {
    const setSlot = slotId === 'A' ? setSlotA : setSlotB
    setSlot((prev) => ({ ...prev, label }))
  }, [])

  const handleResetCamera = useCallback(() => {
    engineRef.current?.frameCamera()
  }, [])

  const handleExportCard = useCallback(async () => {
    const engine = engineRef.current
    if (!engine || exporting) return

    setExporting(true)
    try {
      const webglCanvas = engine.captureCanvasForExport()
      await exportComparisonCard({
        webglCanvas,
        slotA,
        slotB,
        shadingMode,
        wireframeEnabled,
        scaleMode,
      })
      pushToast(
        'info',
        'Comparison card exported',
        'Saved 1600×900 PNG as glb-comparison.png'
      )
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Could not render PNG card.'
      pushToast('error', 'Export failed', message)
    } finally {
      setExporting(false)
    }
  }, [
    exporting,
    slotA,
    slotB,
    shadingMode,
    wireframeEnabled,
    scaleMode,
    pushToast,
  ])

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-ink text-white">
      <SiteNav current="glb-diff" />
      <TopHeader
        shadingMode={shadingMode}
        onShadingModeChange={setShadingMode}
        wireframeEnabled={wireframeEnabled}
        onWireframeToggle={() => setWireframeEnabled((v) => !v)}
        onLoadDemoPair={handleLoadDemoPair}
        onExportCard={handleExportCard}
        onOpenGuide={() => setWelcomeOpen(true)}
        exporting={exporting}
      />

      <SplitViewport
        containerRef={containerRef}
        canvasRef={canvasRef}
        slotA={slotA}
        slotB={slotB}
        scaleMode={scaleMode}
        onScaleModeChange={setScaleMode}
        gridVisible={gridVisible}
        onGridToggle={() => setGridVisible((v) => !v)}
        autoRotate={autoRotate}
        onAutoRotateToggle={() => setAutoRotate((v) => !v)}
        onResetCamera={handleResetCamera}
        onFileDrop={handleFileDrop}
        onLabelChange={handleLabelChange}
      />

      <MetricDiffBar
        slotA={slotA}
        slotB={slotB}
        collapsed={metricsCollapsed}
        onToggleCollapse={() => setMetricsCollapsed((v) => !v)}
      />

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
      <WelcomeModal
        open={welcomeOpen}
        onClose={handleCloseWelcome}
        onUploadFiles={(files) => {
          if (files[0]) void handleFileDrop('A', files[0])
          if (files[1]) void handleFileDrop('B', files[1])
        }}
      />
    </div>
  )
}

export default App
