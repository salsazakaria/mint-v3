import type { ModelStats } from '../types/comparator'
import { formatNumber } from './modelUtils'

export interface RatioDelta {
  winner: 'A' | 'B' | 'tie'
  text: string
}

export function ratioBadge(
  a: number,
  b: number,
  lowerIsBetter: boolean
): RatioDelta {
  if (a === b) return { winner: 'tie', text: 'Equal' }
  const minVal = Math.min(a, b)
  const maxVal = Math.max(a, b)
  const winner: 'A' | 'B' = lowerIsBetter
    ? a < b
      ? 'A'
      : 'B'
    : a > b
      ? 'A'
      : 'B'

  if (minVal === 0) {
    return { winner, text: `${winner} +${formatNumber(maxVal)}` }
  }

  const ratio = maxVal / minVal
  if (ratio >= 1.5) {
    return {
      winner,
      text: lowerIsBetter
        ? `${winner} · ${ratio.toFixed(1)}× lighter`
        : `${winner} · ${ratio.toFixed(1)}× more`,
    }
  }
  const pct = Math.round(((maxVal - minVal) / maxVal) * 100)
  return {
    winner,
    text: lowerIsBetter ? `${winner} −${pct}%` : `${winner} +${pct}%`,
  }
}

export function dimensionDelta(a: ModelStats, b: ModelStats): string {
  const maxA = Math.max(
    a.dimensionsMeters.width,
    a.dimensionsMeters.height,
    a.dimensionsMeters.depth,
    1e-4
  )
  const maxB = Math.max(
    b.dimensionsMeters.width,
    b.dimensionsMeters.height,
    b.dimensionsMeters.depth,
    1e-4
  )
  const ratio = Math.max(maxA, maxB) / Math.min(maxA, maxB)
  if (ratio < 1.03) return 'Matched scale'
  return `${ratio.toFixed(2)}× scale diff`
}
