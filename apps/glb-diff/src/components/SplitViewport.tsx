import { useRef, useState } from 'react'
import {
  Grid2x2,
  Layers,
  Pencil,
  RefreshCw,
  RotateCcw,
  Ruler,
  Upload,
} from 'lucide-react'
import type { ScaleMode, SlotId, SlotState } from '../types/comparator'

interface SplitViewportProps {
  containerRef: React.RefObject<HTMLDivElement | null>
  canvasRef: React.RefObject<HTMLCanvasElement | null>
  slotA: SlotState
  slotB: SlotState
  scaleMode: ScaleMode
  onScaleModeChange: (mode: ScaleMode) => void
  gridVisible: boolean
  onGridToggle: () => void
  autoRotate: boolean
  onAutoRotateToggle: () => void
  onResetCamera: () => void
  onFileDrop: (slot: SlotId, file: File) => void
  onLabelChange: (slot: SlotId, label: string) => void
}

interface SlotCornerHeaderProps {
  slot: SlotState
  align: 'left' | 'right'
  onLabelChange: (label: string) => void
  onSelectFile: (file: File) => void
}

function SlotCornerHeader({
  slot,
  align,
  onLabelChange,
  onSelectFile,
}: SlotCornerHeaderProps) {
  const inputRef = useRef<HTMLInputElement | null>(null)
  const [editing, setEditing] = useState(false)
  const [showParts, setShowParts] = useState(false)

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      onSelectFile(file)
      e.target.value = ''
    }
  }

  return (
    <div
      className={`pointer-events-auto absolute top-3 z-20 flex flex-col gap-1.5 ${
        align === 'left' ? 'left-3 items-start' : 'right-3 items-end'
      }`}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="glass-pill flex items-center gap-1.5 rounded-full py-1 pl-1.5 pr-1.5">
        {/* Slot A / B mono badge */}
        <span className="inline-grid size-6 shrink-0 place-items-center rounded-full border border-line-strong bg-raised font-mono text-[11px] font-medium text-white">
          {slot.id}
        </span>

        {/* Editable model label */}
        {editing ? (
          <input
            type="text"
            value={slot.label}
            autoFocus
            maxLength={48}
            aria-label={`Model ${slot.id} label`}
            onChange={(e) => onLabelChange(e.target.value)}
            onBlur={() => setEditing(false)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === 'Escape') {
                setEditing(false)
              }
            }}
            className="h-6 w-24 rounded-md border border-dim bg-control px-2 font-mono text-[12px] text-white outline-none sm:w-36 md:w-44"
          />
        ) : (
          <button
            type="button"
            onClick={() => setEditing(true)}
            title="Click to rename label for PNG export"
            className="group inline-flex h-6 max-w-[96px] cursor-text items-center gap-1.5 rounded-full px-2 font-mono text-[12px] text-light transition-colors hover:bg-control-hover hover:text-white sm:max-w-[150px] md:max-w-[210px]"
          >
            <span className="truncate">{slot.label}</span>
            <Pencil
              className="size-3 shrink-0 text-dim transition-colors group-hover:text-light"
              strokeWidth={1.6}
            />
          </button>
        )}

        {/* Parts badge / quick inspector */}
        {slot.stats && (
          <button
            type="button"
            onClick={() => setShowParts((v) => !v)}
            title="Inspect named meshes"
            className={`hidden h-6 cursor-pointer items-center gap-1 rounded-full border px-2 font-mono text-[11px] transition-colors md:inline-flex ${
              showParts
                ? 'border-line-hover bg-[#262626] text-white'
                : 'border-line-control bg-field text-muted hover:border-line-hover hover:text-white'
            }`}
          >
            <Layers className="size-3" strokeWidth={1.5} />
            <span>{slot.stats.meshCount}</span>
          </button>
        )}

        <span className="h-3.5 w-px bg-line-control" aria-hidden="true" />

        {/* Upload .GLB trigger */}
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={slot.loading}
          aria-label={`Upload .GLB for model ${slot.id}`}
          className="inline-flex h-6 cursor-pointer items-center gap-1.5 rounded-full border border-line-control bg-control px-2.5 text-[11px] font-semibold tracking-[-0.01em] text-white transition-colors hover:border-line-hover hover:bg-control-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-50"
        >
          <Upload className="size-3" strokeWidth={1.7} />
          {/* phones: icon only, so the A and B pills don't overlap */}
          <span className="hidden sm:inline">{slot.loading ? 'Loading...' : 'Upload .GLB'}</span>
        </button>

        <input
          ref={inputRef}
          type="file"
          accept=".glb,.gltf"
          className="hidden"
          onChange={handleFileChange}
        />
      </div>

      {/* Expandable Named Parts Drawer */}
      {showParts && slot.stats && (
        <div className="glass-pill w-56 rounded-lg p-2.5 text-left">
          <div className="mb-1.5 flex items-center justify-between border-b border-line pb-1.5">
            <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted">
              Named Meshes ({slot.stats.meshCount})
            </span>
            <button
              type="button"
              onClick={() => setShowParts(false)}
              className="cursor-pointer font-mono text-[10px] text-dim hover:text-white"
            >
              Close
            </button>
          </div>
          <ul className="max-h-36 space-y-1 overflow-y-auto pr-1 font-mono text-[11px] text-light">
            {slot.stats.partNames.slice(0, 40).map((name, idx) => (
              <li
                key={`${name}-${idx}`}
                className="flex items-center gap-2 truncate rounded px-1.5 py-0.5 hover:bg-raised"
              >
                <span className="text-[10px] text-dim">
                  {String(idx + 1).padStart(2, '0')}
                </span>
                <span className="truncate">{name}</span>
              </li>
            ))}
            {slot.stats.partNames.length > 40 && (
              <li className="px-1.5 pt-1 text-[10px] text-muted">
                +{slot.stats.partNames.length - 40} more meshes
              </li>
            )}
          </ul>
        </div>
      )}
    </div>
  )
}

export function SplitViewport({
  containerRef,
  canvasRef,
  slotA,
  slotB,
  scaleMode,
  onScaleModeChange,
  gridVisible,
  onGridToggle,
  autoRotate,
  onAutoRotateToggle,
  onResetCamera,
  onFileDrop,
  onLabelChange,
}: SplitViewportProps) {
  const [dragSide, setDragSide] = useState<SlotId | null>(null)
  const dragDepthRef = useRef(0)

  const resolveSide = (clientX: number): SlotId => {
    const rect = containerRef.current?.getBoundingClientRect()
    if (!rect) return 'A'
    return clientX < rect.left + rect.width / 2 ? 'A' : 'B'
  }

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault()
    dragDepthRef.current += 1
    setDragSide(resolveSide(e.clientX))
  }

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'copy'
    const nextSide = resolveSide(e.clientX)
    if (nextSide !== dragSide) {
      setDragSide(nextSide)
    }
  }

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault()
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1)
    if (dragDepthRef.current === 0) {
      setDragSide(null)
    }
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    dragDepthRef.current = 0
    const side = resolveSide(e.clientX)
    setDragSide(null)

    const files = Array.from(e.dataTransfer.files)
    if (files.length === 0) return

    // If user drops two files at once, populate A and B simultaneously
    if (files.length >= 2) {
      onFileDrop('A', files[0])
      onFileDrop('B', files[1])
      return
    }

    onFileDrop(side, files[0])
  }

  return (
    <main
      ref={containerRef}
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className="relative flex-1 overflow-hidden bg-ink select-none"
      aria-label="Synchronized split-screen 3D viewport"
    >
      {/* Single WebGL Canvas rendering Scene A (left) & Scene B (right) */}
      <canvas
        ref={canvasRef}
        className="block h-full w-full cursor-grab active:cursor-grabbing"
      />

      {/* Center 1px Mint hairline divider + subtle top/bottom crosshair ticks */}
      <div
        className="pointer-events-none absolute inset-y-0 left-1/2 z-10 w-px -translate-x-1/2 bg-line"
        aria-hidden="true"
      >
        <span className="absolute -left-[4px] top-3 h-px w-[9px] bg-line-strong" />
        <span className="absolute -left-[4px] bottom-3 h-px w-[9px] bg-line-strong" />
      </div>

      {/* Drag-over Drop Zone Highlight — Left (Slot A) */}
      <div
        className={`corner-frame pointer-events-none absolute inset-y-0 left-0 z-10 flex w-1/2 items-center justify-center transition-colors duration-150 ${
          dragSide === 'A'
            ? 'is-active bg-white/[0.04]'
            : 'bg-transparent'
        }`}
      >
        {dragSide === 'A' && (
          <div className="glass-pill flex flex-col items-center gap-1.5 rounded-xl px-5 py-3.5 text-center">
            <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-muted">
              Slot A
            </span>
            <span className="text-[14px] font-medium text-white">
              Drop .GLB to inspect on left
            </span>
          </div>
        )}
      </div>

      {/* Drag-over Drop Zone Highlight — Right (Slot B) */}
      <div
        className={`corner-frame pointer-events-none absolute inset-y-0 right-0 z-10 flex w-1/2 items-center justify-center transition-colors duration-150 ${
          dragSide === 'B'
            ? 'is-active bg-white/[0.04]'
            : 'bg-transparent'
        }`}
      >
        {dragSide === 'B' && (
          <div className="glass-pill flex flex-col items-center gap-1.5 rounded-xl px-5 py-3.5 text-center">
            <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-muted">
              Slot B
            </span>
            <span className="text-[14px] font-medium text-white">
              Drop .GLB to inspect on right
            </span>
          </div>
        )}
      </div>

      {/* Per-Side Corner Controls (Editable Label + Upload .GLB) */}
      <SlotCornerHeader
        slot={slotA}
        align="left"
        onLabelChange={(label) => onLabelChange('A', label)}
        onSelectFile={(file) => onFileDrop('A', file)}
      />
      <SlotCornerHeader
        slot={slotB}
        align="right"
        onLabelChange={(label) => onLabelChange('B', label)}
        onSelectFile={(file) => onFileDrop('B', file)}
      />

      {/* Subtle corner drag-drop hint */}
      <div className="pointer-events-none absolute bottom-3 left-3 z-10 hidden font-mono text-[11px] text-dim lg:block">
        Drag to orbit · Scroll to zoom · Drop .GLB on either half
      </div>

      {/* Floating Bottom-Center Studio Toolbar */}
      <div
        className="pointer-events-auto absolute bottom-3 left-1/2 z-20 flex max-w-[calc(100%-1.5rem)] -translate-x-1/2 items-center gap-1.5 rounded-full glass-pill px-2 py-1.5"
        onPointerDown={(e) => e.stopPropagation()}
      >
        {/* Scale Mode segmented toggle */}
        <div
          className="inline-flex shrink-0 items-center rounded-full border border-line bg-ink p-0.5"
          role="radiogroup"
          aria-label="Scale alignment mode"
        >
          <button
            type="button"
            role="radio"
            aria-checked={scaleMode === 'true'}
            onClick={() => onScaleModeChange('true')}
            title="Preserves real-world meter dimensions"
            className={`inline-flex h-6 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full px-2.5 text-[11px] font-medium transition-colors ${
              scaleMode === 'true'
                ? 'bg-[#262626] text-white shadow-[inset_0_0_0_1px_#333333]'
                : 'text-muted hover:text-white'
            }`}
          >
            <Ruler className="size-3 shrink-0" strokeWidth={1.6} />
            <span>True Scale (1:1)</span>
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={scaleMode === 'normalized'}
            onClick={() => onScaleModeChange('normalized')}
            title="Scales both models to 1.0m largest dimension for geometry comparison"
            className={`inline-flex h-6 cursor-pointer items-center whitespace-nowrap rounded-full px-2.5 text-[11px] font-medium transition-colors ${
              scaleMode === 'normalized'
                ? 'bg-[#262626] text-white shadow-[inset_0_0_0_1px_#333333]'
                : 'text-muted hover:text-white'
            }`}
          >
            Normalized Fit
          </button>
        </div>

        <span className="h-4 w-px shrink-0 bg-line-control" aria-hidden="true" />

        {/* Grid (1m) Toggle */}
        <button
          type="button"
          aria-pressed={gridVisible}
          onClick={onGridToggle}
          title="Toggle 1m reference floor grid (G)"
          className={`inline-flex h-7 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
            gridVisible
              ? 'bg-[#262626] text-white shadow-[inset_0_0_0_1px_#333333]'
              : 'text-muted hover:bg-control-hover hover:text-white'
          }`}
        >
          <Grid2x2 className="size-3.5 shrink-0" strokeWidth={1.6} />
          <span className="hidden sm:inline">Grid (1m)</span>
        </button>

        {/* Auto-Rotate Toggle */}
        <button
          type="button"
          aria-pressed={autoRotate}
          onClick={onAutoRotateToggle}
          title="Toggle synchronized turntable auto-rotate"
          className={`inline-flex h-7 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
            autoRotate
              ? 'bg-[#262626] text-white shadow-[inset_0_0_0_1px_#333333]'
              : 'text-muted hover:bg-control-hover hover:text-white'
          }`}
        >
          <RefreshCw
            className={`size-3.5 shrink-0 ${autoRotate ? 'animate-spin' : ''}`}
            style={autoRotate ? { animationDuration: '5s' } : undefined}
            strokeWidth={1.6}
          />
          <span className="hidden sm:inline">Auto-Rotate</span>
        </button>

        {/* Reset Camera */}
        <button
          type="button"
          onClick={onResetCamera}
          title="Reset camera framing (R)"
          className="inline-flex h-7 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-[11px] font-medium text-muted transition-colors hover:bg-control-hover hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          <RotateCcw className="size-3.5 shrink-0" strokeWidth={1.6} />
          <span className="hidden sm:inline">Reset</span>
        </button>
      </div>
    </main>
  )
}
