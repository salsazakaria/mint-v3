import type { ScaleMode, ShadingMode, SlotState } from '../types/comparator'
import { formatBytes, formatDimensions, formatNumber } from '../engine/modelUtils'

export interface ExportCardParams {
  webglCanvas: HTMLCanvasElement
  slotA: SlotState
  slotB: SlotState
  shadingMode: ShadingMode
  wireframeEnabled: boolean
  scaleMode: ScaleMode
}

const SHADING_LABELS: Record<ShadingMode, string> = {
  pbr: 'PBR',
  clay: 'Clay',
  normals: 'Normals',
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
}

/**
 * Draws the exact Mint 5×4 pixel "m" inside its #f2412e rounded tile.
 */
function drawMintLogoTile(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  radius: number
) {
  ctx.save()
  ctx.fillStyle = '#f2412e'
  drawRoundedRect(ctx, x, y, size, size, radius)
  ctx.fill()

  // 5×4 pixel "m" cells (column, row)
  const cells: [number, number][] = [
    [0, 0],
    [0, 1],
    [0, 2],
    [0, 3],
    [1, 0],
    [2, 1],
    [2, 2],
    [2, 3],
    [3, 0],
    [4, 1],
    [4, 2],
    [4, 3],
  ]

  const unit = size * 0.115
  const totalW = unit * 5
  const totalH = unit * 4
  const ox = x + (size - totalW) / 2
  const oy = y + (size - totalH) / 2

  ctx.fillStyle = '#ffffff'
  for (const [cx, cy] of cells) {
    ctx.fillRect(
      Math.round(ox + cx * unit),
      Math.round(oy + cy * unit),
      Math.ceil(unit),
      Math.ceil(unit)
    )
  }
  ctx.restore()
}

function drawCrosshair(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.save()
  ctx.strokeStyle = '#3a3a3a'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(x - 5, y)
  ctx.lineTo(x + 5, y)
  ctx.moveTo(x, y - 5)
  ctx.lineTo(x, y + 5)
  ctx.stroke()
  ctx.restore()
}

function drawCroppedHalf(
  ctx: CanvasRenderingContext2D,
  source: HTMLCanvasElement,
  srcX: number,
  srcW: number,
  srcH: number,
  dstX: number,
  dstY: number,
  dstW: number,
  dstH: number
) {
  const srcAspect = srcW / Math.max(srcH, 1)
  const dstAspect = dstW / Math.max(dstH, 1)

  let cropX = srcX
  let cropY = 0
  let cropW = srcW
  let cropH = srcH

  if (srcAspect > dstAspect) {
    // Source is wider than target pane: center-crop horizontally
    cropW = srcH * dstAspect
    cropX = srcX + (srcW - cropW) / 2
  } else {
    // Source is taller than target pane: center-crop vertically
    cropH = srcW / dstAspect
    cropY = (srcH - cropH) / 2
  }

  ctx.drawImage(source, cropX, cropY, cropW, cropH, dstX, dstY, dstW, dstH)
}

function truncateText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text
  let lo = 0
  let hi = text.length
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2)
    if (ctx.measureText(`${text.slice(0, mid)}…`).width <= maxWidth) {
      lo = mid
    } else {
      hi = mid - 1
    }
  }
  return `${text.slice(0, Math.max(1, lo))}…`
}

export async function exportComparisonCard({
  webglCanvas,
  slotA,
  slotB,
  shadingMode,
  wireframeEnabled,
  scaleMode,
}: ExportCardParams): Promise<void> {
  if (document.fonts?.ready) {
    await document.fonts.ready
  }

  const W = 1600
  const H = 900
  const HEADER_H = 68
  const FOOTER_H = 164
  const WATERMARK_H = 38
  const VIEW_Y = HEADER_H
  const VIEW_H = H - HEADER_H - FOOTER_H
  const HALF_W = W / 2

  const offscreen = document.createElement('canvas')
  offscreen.width = W
  offscreen.height = H
  const ctx = offscreen.getContext('2d')
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas context for PNG export.')
  }

  const sansFont = '"Geist Variable", "Geist", system-ui, sans-serif'
  const monoFont = '"Geist Mono Variable", "Geist Mono", ui-monospace, monospace'

  // Base ink ground
  ctx.fillStyle = '#090909'
  ctx.fillRect(0, 0, W, H)

  // 1. Draw live WebGL split-screen frame into left & right panes
  const srcHalfW = webglCanvas.width / 2
  const srcH = webglCanvas.height
  drawCroppedHalf(ctx, webglCanvas, 0, srcHalfW, srcH, 0, VIEW_Y, HALF_W, VIEW_H)
  drawCroppedHalf(
    ctx,
    webglCanvas,
    srcHalfW,
    srcHalfW,
    srcH,
    HALF_W,
    VIEW_Y,
    HALF_W,
    VIEW_H
  )

  // Subtle top vignette behind floating slot pills
  const topGrad = ctx.createLinearGradient(0, VIEW_Y, 0, VIEW_Y + 96)
  topGrad.addColorStop(0, 'rgba(9, 9, 9, 0.72)')
  topGrad.addColorStop(1, 'rgba(9, 9, 9, 0)')
  ctx.fillStyle = topGrad
  ctx.fillRect(0, VIEW_Y, W, 96)

  // 2. Top Header Bar (Mint brand book aesthetic)
  ctx.fillStyle = '#090909'
  ctx.fillRect(0, 0, W, HEADER_H)

  drawMintLogoTile(ctx, 28, 19, 30, 7)

  ctx.fillStyle = '#ffffff'
  ctx.font = `400 20px ${sansFont}`
  ctx.textBaseline = 'middle'
  ctx.fillText('Mint', 70, HEADER_H / 2)

  ctx.fillStyle = '#2a2a2a'
  ctx.fillRect(124, 22, 1, 24)

  ctx.fillStyle = '#d9d9d9'
  ctx.font = `400 17px ${sansFont}`
  ctx.fillText('GLB Comparator & Topology Diff', 142, HEADER_H / 2)

  // Active shading + scale tags on right of header
  const shadingBadgeText = wireframeEnabled
    ? `${SHADING_LABELS[shadingMode]} + Wireframe`
    : SHADING_LABELS[shadingMode]
  const scaleBadgeText =
    scaleMode === 'true' ? 'True Scale 1:1' : 'Normalized Fit'

  const drawHeaderPill = (text: string, rightEdgeX: number): number => {
    ctx.font = `400 12px ${monoFont}`
    const tw = ctx.measureText(text).width
    const padX = 14
    const pw = tw + padX * 2
    const ph = 28
    const px = rightEdgeX - pw
    const py = (HEADER_H - ph) / 2

    ctx.fillStyle = '#111111'
    drawRoundedRect(ctx, px, py, pw, ph, 999)
    ctx.fill()
    ctx.strokeStyle = '#2a2a2a'
    ctx.lineWidth = 1
    ctx.stroke()

    ctx.fillStyle = '#d9d9d9'
    ctx.textBaseline = 'middle'
    ctx.fillText(text, px + padX, HEADER_H / 2)
    return px - 10
  }

  const nextX = drawHeaderPill(scaleBadgeText.toUpperCase(), W - 28)
  drawHeaderPill(shadingBadgeText.toUpperCase(), nextX)

  // 3. Slot Label Pills inside each half of the viewport
  const drawSlotPill = (slot: SlotState, startX: number) => {
    const py = VIEW_Y + 20
    const ph = 34
    ctx.font = `400 14px ${monoFont}`
    const labelText = truncateText(ctx, slot.label, 380)
    const labelW = ctx.measureText(labelText).width
    const pw = 42 + labelW + 18

    ctx.fillStyle = 'rgba(13, 13, 13, 0.88)'
    drawRoundedRect(ctx, startX, py, pw, ph, 999)
    ctx.fill()
    ctx.strokeStyle = '#262626'
    ctx.lineWidth = 1
    ctx.stroke()

    // Circular A / B badge
    ctx.fillStyle = '#141414'
    ctx.beginPath()
    ctx.arc(startX + 18, py + ph / 2, 11, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#333333'
    ctx.stroke()

    ctx.fillStyle = '#ffffff'
    ctx.font = `500 11px ${monoFont}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(slot.id, startX + 18, py + ph / 2 + 0.5)

    ctx.textAlign = 'left'
    ctx.fillStyle = '#ffffff'
    ctx.font = `400 14px ${monoFont}`
    ctx.fillText(labelText, startX + 38, py + ph / 2 + 0.5)
  }

  drawSlotPill(slotA, 24)
  drawSlotPill(slotB, HALF_W + 24)

  // 4. Bottom Stats Footer Strip
  const FOOTER_Y = H - FOOTER_H
  ctx.fillStyle = '#0d0d0d'
  ctx.fillRect(0, FOOTER_Y, W, FOOTER_H)

  const STATS_H = FOOTER_H - WATERMARK_H

  const drawSideStats = (
    slot: SlotState,
    other: SlotState,
    offsetX: number
  ) => {
    const s = slot.stats
    const o = other.stats
    const cols = [
      {
        label: 'TRIANGLES',
        value: s ? formatNumber(s.triangleCount) : '—',
        winner: Boolean(s && o && s.triangleCount < o.triangleCount),
      },
      {
        label: 'PARTS',
        value: s ? `${s.meshCount} ${s.meshCount === 1 ? 'mesh' : 'parts'}` : '—',
        winner: Boolean(s && o && s.meshCount > o.meshCount),
      },
      {
        label: 'MATERIALS',
        value: s ? String(s.materialCount) : '—',
        winner: Boolean(s && o && s.materialCount > o.materialCount),
      },
      {
        label: 'DIMENSIONS',
        value: s ? formatDimensions(s.dimensionsMeters) : '—',
        winner: false,
      },
      {
        label: 'FILE SIZE',
        value: s ? formatBytes(s.fileSizeBytes) : '—',
        winner: Boolean(s && o && s.fileSizeBytes < o.fileSizeBytes),
      },
    ]

    const padX = 28
    const innerW = HALF_W - padX * 2
    // Wider column for Dimensions
    const weights = [1.05, 0.9, 0.78, 1.52, 0.85]
    const totalW = weights.reduce((acc, w) => acc + w, 0)

    let cursorX = offsetX + padX
    const labelY = FOOTER_Y + 34
    const valueY = FOOTER_Y + 68

    cols.forEach((col, i) => {
      const colW = (innerW * weights[i]) / totalW

      // Subtle white winner indicator bar (Mint .bench-row pattern)
      ctx.fillStyle = col.winner ? '#ffffff' : '#262626'
      ctx.fillRect(cursorX, FOOTER_Y + 26, 2, 54)

      ctx.fillStyle = '#858585'
      ctx.font = `400 11px ${monoFont}`
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText(col.label, cursorX + 12, labelY)

      ctx.fillStyle = col.winner ? '#ffffff' : '#d9d9d9'
      ctx.font = `${col.winner ? 500 : 400} 16px ${monoFont}`
      const fittedVal = truncateText(ctx, col.value, colW - 18)
      ctx.fillText(fittedVal, cursorX + 12, valueY)

      cursorX += colW
    })

    // Triangle delta summary pill on winning side
    if (s && o && s.triangleCount < o.triangleCount && s.triangleCount > 0) {
      const ratio = o.triangleCount / s.triangleCount
      if (ratio >= 1.25) {
        const badge = `${ratio.toFixed(1)}× FEWER TRIANGLES`
        ctx.font = `400 11px ${monoFont}`
        const bw = ctx.measureText(badge).width + 20
        const bx = offsetX + HALF_W - padX - bw
        const by = FOOTER_Y + 94

        ctx.fillStyle = '#141414'
        drawRoundedRect(ctx, bx, by, bw, 22, 999)
        ctx.fill()
        ctx.strokeStyle = '#333333'
        ctx.stroke()

        ctx.fillStyle = '#ffffff'
        ctx.fillText(badge, bx + 10, by + 11.5)
      }
    }
  }

  drawSideStats(slotA, slotB, 0)
  drawSideStats(slotB, slotA, HALF_W)

  // 5. Bottom Watermark Bar
  const WM_Y = FOOTER_Y + STATS_H
  ctx.fillStyle = '#090909'
  ctx.fillRect(0, WM_Y, W, WATERMARK_H)

  ctx.fillStyle = '#5c5c5c'
  ctx.font = `400 11px ${monoFont}`
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText(
    '[ SYNCHRONIZED CAMERA ]   [ TOPOLOGY DIFF ]',
    28,
    WM_Y + WATERMARK_H / 2
  )

  // Right: Compared with Mint.gg watermark
  ctx.textAlign = 'right'
  ctx.fillStyle = '#858585'
  ctx.font = `400 12px ${monoFont}`
  ctx.fillText('Compared with Mint.gg', W - 28, WM_Y + WATERMARK_H / 2)
  ctx.textAlign = 'left'

  // 6. Crisp 1px Mint Hairlines & Brand-Book Crosshairs
  ctx.fillStyle = '#212121'
  ctx.fillRect(0, HEADER_H, W, 1) // below header
  ctx.fillRect(0, FOOTER_Y, W, 1) // above footer
  ctx.fillRect(0, WM_Y, W, 1) // above watermark bar
  ctx.fillRect(HALF_W, HEADER_H, 1, VIEW_H + STATS_H) // center vertical divider

  drawCrosshair(ctx, HALF_W + 0.5, HEADER_H + 0.5)
  drawCrosshair(ctx, HALF_W + 0.5, FOOTER_Y + 0.5)
  drawCrosshair(ctx, HALF_W + 0.5, WM_Y + 0.5)

  // 7. Trigger PNG Download (`glb-comparison.png`)
  const blob = await new Promise<Blob | null>((resolve) =>
    offscreen.toBlob(resolve, 'image/png', 1.0)
  )
  if (!blob) {
    throw new Error('Failed to encode PNG comparison card.')
  }

  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'glb-comparison.png'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
