import { ChevronDown, ChevronUp } from 'lucide-react'
import type { SlotState } from '../types/comparator'
import { dimensionDelta, ratioBadge } from '../engine/metricDiff'
import { formatBytes, formatDimensions, formatNumber } from '../engine/modelUtils'

interface MetricDiffBarProps {
  slotA: SlotState
  slotB: SlotState
  collapsed: boolean
  onToggleCollapse: () => void
}

interface MetricCellProps {
  label: string
  valueA: string
  valueB: string
  winner?: 'A' | 'B' | 'tie'
  delta?: string
  /** Phones: full-width last row, so long values (dimensions) don't truncate. */
  wide?: boolean
}

function MetricCell({
  label,
  valueA,
  valueB,
  winner = 'tie',
  delta,
  wide = false,
}: MetricCellProps) {
  return (
    <div className={`flex min-w-0 flex-col justify-between bg-ink px-3 py-2.5 transition-colors hover:bg-panel xl:px-3.5 ${wide ? 'order-last col-span-2 md:order-none md:col-span-1' : ''}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="truncate font-mono text-[10px] uppercase tracking-[0.1em] text-muted">
          {label}
        </span>
        {delta && (
          <span className="hidden shrink-0 rounded-full border border-line-strong bg-raised px-2 py-0.5 font-mono text-[10px] leading-none text-light xl:inline-block">
            {delta}
          </span>
        )}
      </div>

      <div className="mt-1.5 grid grid-cols-2 gap-1.5 xl:gap-2">
        {/* Value A */}
        <div
          className={`relative min-w-0 pl-2 ${
            winner === 'A' ? 'before:bg-white' : 'before:bg-line'
          } before:absolute before:inset-y-0.5 before:left-0 before:w-[2px]`}
        >
          <div className="font-mono text-[10px] leading-tight text-dim">A</div>
          <div
            className={`truncate font-mono text-[11px] leading-snug xl:text-[12px] ${
              winner === 'A' ? 'font-medium text-white' : 'text-light'
            }`}
            title={valueA}
          >
            {valueA}
          </div>
        </div>

        {/* Value B */}
        <div
          className={`relative min-w-0 pl-2 ${
            winner === 'B' ? 'before:bg-white' : 'before:bg-line'
          } before:absolute before:inset-y-0.5 before:left-0 before:w-[2px]`}
        >
          <div className="font-mono text-[10px] leading-tight text-dim">B</div>
          <div
            className={`truncate font-mono text-[11px] leading-snug xl:text-[12px] ${
              winner === 'B' ? 'font-medium text-white' : 'text-light'
            }`}
            title={valueB}
          >
            {valueB}
          </div>
        </div>
      </div>
    </div>
  )
}

export function MetricDiffBar({
  slotA,
  slotB,
  collapsed,
  onToggleCollapse,
}: MetricDiffBarProps) {
  const a = slotA.stats
  const b = slotB.stats

  const trisDiff =
    a && b ? ratioBadge(a.triangleCount, b.triangleCount, true) : undefined
  const partsDiff =
    a && b ? ratioBadge(a.meshCount, b.meshCount, false) : undefined
  const matsDiff =
    a && b ? ratioBadge(a.materialCount, b.materialCount, false) : undefined
  const sizeDiff =
    a && b ? ratioBadge(a.fileSizeBytes, b.fileSizeBytes, true) : undefined
  const dimsDiff = a && b ? dimensionDelta(a, b) : undefined

  return (
    <section
      aria-label="Model metric comparison"
      className="relative z-20 shrink-0 border-t border-line bg-ink"
    >
      {/* Compact Header Strip / Collapse Toggle */}
      <div className="flex h-8 items-center justify-between border-b border-line bg-panel px-3 md:px-5">
        <div className="flex min-w-0 items-center gap-3 font-mono text-[11px] text-muted">
          <span className="uppercase tracking-[0.1em] text-light">
            Topology Diff
          </span>
          {a && b && (
            <>
              <span className="text-line-strong">·</span>
              <span className="hidden truncate sm:inline">
                <span className="text-white">{slotA.label}</span>
                <span className="mx-1.5 text-dim">vs</span>
                <span className="text-white">{slotB.label}</span>
              </span>
              {collapsed && (
                <>
                  <span className="text-line-strong">·</span>
                  <span className="truncate text-light">
                    {formatNumber(a.triangleCount)} vs {formatNumber(b.triangleCount)} tris
                  </span>
                </>
              )}
            </>
          )}
        </div>

        <button
          type="button"
          onClick={onToggleCollapse}
          className="inline-flex h-6 cursor-pointer items-center gap-1 rounded-full px-2 font-mono text-[11px] text-muted transition-colors hover:bg-raised hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          aria-expanded={!collapsed}
        >
          <span>{collapsed ? 'Show metrics' : 'Collapse'}</span>
          {collapsed ? (
            <ChevronUp className="size-3.5" strokeWidth={1.6} />
          ) : (
            <ChevronDown className="size-3.5" strokeWidth={1.6} />
          )}
        </button>
      </div>

      {/* Expanded 5-Column Mint Hairline Metric Grid */}
      {!collapsed && (
        <div className="grid grid-cols-2 gap-px bg-line md:grid-cols-[0.95fr_0.95fr_0.75fr_2.05fr_0.95fr]">
          <MetricCell
            label="Triangles"
            valueA={a ? formatNumber(a.triangleCount) : '—'}
            valueB={b ? formatNumber(b.triangleCount) : '—'}
            winner={trisDiff?.winner}
            delta={trisDiff?.text}
          />
          <MetricCell
            label="Named Parts"
            valueA={
              a
                ? `${a.meshCount} ${a.meshCount === 1 ? 'mesh' : 'parts'}`
                : '—'
            }
            valueB={
              b
                ? `${b.meshCount} ${b.meshCount === 1 ? 'mesh' : 'parts'}`
                : '—'
            }
            winner={partsDiff?.winner}
            delta={partsDiff?.text}
          />
          <MetricCell
            label="Materials"
            valueA={a ? String(a.materialCount) : '—'}
            valueB={b ? String(b.materialCount) : '—'}
            winner={matsDiff?.winner}
            delta={
              a && b
                ? a.materialCount === b.materialCount
                  ? 'Equal'
                  : `${matsDiff?.winner} · ${Math.max(a.materialCount, b.materialCount)} mats`
                : undefined
            }
          />
          <MetricCell
            label="Dimensions (W×H×D)"
            valueA={a ? formatDimensions(a.dimensionsMeters) : '—'}
            valueB={b ? formatDimensions(b.dimensionsMeters) : '—'}
            delta={dimsDiff}
            wide
          />
          <MetricCell
            label="File Size"
            valueA={a ? formatBytes(a.fileSizeBytes) : '—'}
            valueB={b ? formatBytes(b.fileSizeBytes) : '—'}
            winner={sizeDiff?.winner}
            delta={sizeDiff?.text}
          />
        </div>
      )}
    </section>
  )
}
