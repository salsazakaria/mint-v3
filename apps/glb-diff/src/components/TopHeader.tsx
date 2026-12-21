import { Download, Grid3x3, HelpCircle, RotateCcw } from 'lucide-react'
import type { ShadingMode } from '../types/comparator'
import { MintHome } from './MintHome';

interface TopHeaderProps {
  shadingMode: ShadingMode
  onShadingModeChange: (mode: ShadingMode) => void
  wireframeEnabled: boolean
  onWireframeToggle: () => void
  onLoadDemoPair: () => void
  onExportCard: () => void
  onOpenGuide: () => void
  exporting: boolean
}

const SHADING_OPTIONS: { id: ShadingMode; label: string; keyHint: string }[] = [
  { id: 'pbr', label: 'PBR', keyHint: '1' },
  { id: 'clay', label: 'Clay', keyHint: '2' },
  { id: 'normals', label: 'Normals', keyHint: '3' },
]

export function TopHeader({
  shadingMode,
  onShadingModeChange,
  wireframeEnabled,
  onWireframeToggle,
  onLoadDemoPair,
  onExportCard,
  onOpenGuide,
  exporting,
}: TopHeaderProps) {
  return (
    <header className="relative z-30 flex h-12 shrink-0 items-center justify-between border-b border-line bg-ink px-3 md:px-5">
      {/* Left: Mint mark + GLB Diff title + 100% Client-Side pill */}
      <div className="flex shrink-0 items-center gap-2.5">
        <MintHome />
        <h1 className="truncate text-[14px] font-normal tracking-[-0.02em] text-white">
          GLB Diff
        </h1>
      </div>

      {/* Center: Shading Mode segmented control + Wireframe Overlay toggle */}
      <div className="flex items-center gap-2">
        <div
          className="seg"
          role="radiogroup"
          aria-label="Shading mode"
        >
          {SHADING_OPTIONS.map((opt) => {
            const active = shadingMode === opt.id
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={active}
                aria-selected={active}
                className="seg-btn"
                onClick={() => onShadingModeChange(opt.id)}
                title={`${opt.label} shading (${opt.keyHint})`}
              >
                <span>{opt.label}</span>
              </button>
            )
          })}
        </div>

        <button
          type="button"
          aria-pressed={wireframeEnabled}
          onClick={onWireframeToggle}
          title="Toggle Wireframe Overlay (W)"
          className={`inline-flex h-[34px] cursor-pointer items-center gap-1.5 rounded-full border px-3 text-[12px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
            wireframeEnabled
              ? 'border-[#3a3a3a] bg-[#262626] text-white shadow-[inset_0_0_0_1px_#333333]'
              : 'border-line-control bg-control text-muted hover:border-line-hover hover:bg-control-hover hover:text-white'
          }`}
        >
          <Grid3x3 className="size-3.5" strokeWidth={1.6} />
          <span className="hidden lg:inline">Wireframe</span>
        </button>
      </div>

      {/* Right: Guide button + Load Demo Pair + Export PNG Card (Primary white pill) */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onOpenGuide}
          aria-label="Open quick guide"
          title="What you can do in GLB Diff"
          className="inline-grid size-8 cursor-pointer place-items-center rounded-full border border-line-control bg-control text-muted transition-colors hover:border-line-hover hover:bg-control-hover hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          <HelpCircle className="size-3.5" strokeWidth={1.6} />
        </button>

        <button
          type="button"
          onClick={onLoadDemoPair}
          className="btn btn-secondary hidden sm:inline-flex"
          aria-label="Load demo pair"
          title="Reload built-in procedural Clean Topology vs. Melted Blob demo pair"
        >
          <RotateCcw className="size-3.5" strokeWidth={1.6} />
          <span className="hidden lg:inline">Load Demo Pair</span>
        </button>

        <button
          type="button"
          onClick={onExportCard}
          disabled={exporting}
          className="btn btn-primary disabled:opacity-60"
        >
          <Download className="size-3.5" strokeWidth={1.8} />
          <span>{exporting ? 'Exporting...' : <>Export<span className="hidden lg:inline"> PNG Card</span></>}</span>
        </button>
      </div>
    </header>
  )
}
