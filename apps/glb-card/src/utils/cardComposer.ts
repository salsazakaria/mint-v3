import type { CardState } from '../types/card';
import { BACKDROP_PRESETS, RARITY_PRESETS } from './cardPresets';

export interface DrawCardFrameParams {
  state: CardState;
  webglCanvas: HTMLCanvasElement | null;
  tiltX: number; // degrees, -16..16
  tiltY: number; // degrees, -16..16
  time?: number;
  includeFoil?: boolean;
}

const FONT_SANS = '"Geist Variable", "Geist", ui-sans-serif, system-ui, -apple-system, sans-serif';
const FONT_MONO = '"Geist Mono Variable", "Geist Mono", ui-monospace, SFMono-Regular, Menlo, monospace';

const LENTICULAR_COLORS = [
  '#38bdf8',
  '#a78bfa',
  '#f472b6',
  '#34d399',
  '#facc15',
  '#ffffff',
  '#60a5fa',
  '#fb7185',
];

function hash2D(gx: number, gy: number): number {
  let n = Math.imul(gx, 374761393) + Math.imul(gy, 668265263);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function truncateText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  const clean = text.trim();
  if (!clean) return '';
  if (ctx.measureText(clean).width <= maxWidth) return clean;
  let lo = 0;
  let hi = clean.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    const candidate = `${clean.slice(0, mid)}…`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      lo = mid;
    } else {
      hi = mid - 1;
    }
  }
  return lo > 0 ? `${clean.slice(0, lo)}…` : '…';
}

function drawMintMicroMark(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number
): void {
  ctx.save();
  roundRectPath(ctx, x, y, size, size, size * 0.22);
  ctx.fillStyle = '#f2412e';
  ctx.fill();

  const gridW = size * 0.56;
  const gridH = (gridW * 4) / 5;
  const ox = x + (size - gridW) / 2;
  const oy = y + (size - gridH) / 2;
  const cell = gridW / 5;

  const pixels: [number, number][] = [
    [0, 0], [0, 1], [0, 2], [0, 3],
    [1, 0],
    [2, 1], [2, 2], [2, 3],
    [3, 0],
    [4, 1], [4, 2], [4, 3],
  ];

  ctx.fillStyle = '#ffffff';
  for (const [col, row] of pixels) {
    ctx.fillRect(ox + col * cell, oy + row * cell, cell + 0.3, cell + 0.3);
  }
  ctx.restore();
}

/**
 * Renders the signature Lenticular optical effect:
 * 1. Vertical lenticular micro-lens ribbing
 * 2. Tilt-driven pixel-mosaic transition into deep midnight aurora + twinkling rainbow pixel glints
 * 3. Sharp diagonal prismatic light beam cutting across the lenticular grooves
 */
export function drawLenticularOverlay(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  params: { tiltX: number; tiltY: number; foilStrength: number }
): void {
  const { tiltX, tiltY, foilStrength } = params;
  if (foilStrength <= 0.005) return;

  const s = w / 1000;
  const normY = Math.max(-1, Math.min(1, tiltY / 16)); // horizontal tilt left (-1) to right (+1)
  const normX = Math.max(-1, Math.min(1, -tiltX / 16)); // vertical tilt
  const tiltMag = Math.min(1, Math.hypot(normY, normX * 0.7));

  // Aurora / night-mosaic intensity peaks when tilting left or steeply in either direction
  const leftPhase = Math.max(0, Math.min(1, (-normY - 0.08) / 0.65));
  const steepPhase = Math.max(0, Math.min(1, (tiltMag - 0.12) / 0.72));
  const mosaicIntensity = Math.max(leftPhase, steepPhase * 0.78) * foilStrength;

  // Prismatic diagonal beam sweeps prominently when tilting right/diagonally
  const beamIntensity = Math.min(1, 0.25 + tiltMag * 0.95) * foilStrength;

  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  // 1. Deep night-shift & aurora chromatic veil during lenticular phase flip
  if (mosaicIntensity > 0.04) {
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = `rgba(10, 12, 24, ${(0.36 * mosaicIntensity).toFixed(3)})`;
    ctx.fillRect(x, y, w, h);
    ctx.restore();

    // Sweeping northern-lights aurora ribbons in upper artwork zone
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const auroraShift = normY * w * 0.25;
    const auroraGrad = ctx.createLinearGradient(
      x + auroraShift,
      y + h * 0.08,
      x + w + auroraShift,
      y + h * 0.56
    );
    auroraGrad.addColorStop(0.0, 'rgba(56, 189, 248, 0)');
    auroraGrad.addColorStop(0.24, `rgba(52, 211, 153, ${(0.34 * mosaicIntensity).toFixed(3)})`);
    auroraGrad.addColorStop(0.48, `rgba(56, 189, 248, ${(0.30 * mosaicIntensity).toFixed(3)})`);
    auroraGrad.addColorStop(0.72, `rgba(167, 139, 250, ${(0.34 * mosaicIntensity).toFixed(3)})`);
    auroraGrad.addColorStop(1.0, 'rgba(244, 114, 182, 0)');
    ctx.fillStyle = auroraGrad;
    ctx.fillRect(x, y, w, h * 0.65);
    ctx.restore();
  }

  // 2. Angle-reactive Pixel Mosaic Confetti / Lenticular Dissolve Squares
  if (tiltMag > 0.03) {
    const cell = Math.max(6, Math.round(16 * s));
    const cols = Math.ceil(w / cell);
    const rows = Math.ceil(h / cell);
    // Wave front sweeps horizontally & vertically as the card tilts
    const waveFront = 0.5 + normY * 0.55 + normX * 0.22;

    ctx.save();
    ctx.globalCompositeOperation = 'screen';

    for (let gy = 0; gy < rows; gy++) {
      const ny = gy / rows;
      for (let gx = 0; gx < cols; gx++) {
        const nx = gx / cols;
        const h1 = hash2D(gx, gy);
        const h2 = hash2D(gx + 137, gy + 293);

        // Distance from sweeping lenticular transition wave
        const diagCoord = nx * 0.72 + ny * 0.28;
        const waveDist = Math.abs(diagCoord - waveFront);
        const inWave = waveDist < 0.24;

        // Higher pixel density along the transition frontier AND across the whole card in aurora phase
        const threshold = inWave
          ? 0.22 + mosaicIntensity * 0.28 + (1 - waveDist / 0.24) * 0.22
          : 0.03 + mosaicIntensity * 0.24;

        if (h1 > threshold) continue;

        // Twinkle phase shifts smoothly with tilt angle so pixels shimmer alive
        const twinkle =
          0.5 + 0.5 * Math.sin((normY * 9.5 + normX * 6.0) + h2 * Math.PI * 2);
        if (twinkle < 0.24) continue;

        const colorIdx = Math.floor(
          (h2 * LENTICULAR_COLORS.length + Math.abs(normY) * 3) % LENTICULAR_COLORS.length
        );
        const px = x + gx * cell;
        const py = y + gy * cell;

        // Slight size variation between crisp micro-pixels and full mosaic blocks
        const sizeScale = h2 > 0.72 ? 0.92 : h2 > 0.35 ? 0.66 : 0.44;
        const sz = cell * sizeScale;
        const offset = (cell - sz) * 0.5;

        const alpha = Math.min(
          0.92,
          (0.28 + twinkle * 0.64) * foilStrength * (inWave ? 1.0 : 0.78)
        );
        ctx.globalAlpha = alpha;
        ctx.fillStyle = LENTICULAR_COLORS[colorIdx];
        ctx.fillRect(px + offset, py + offset, sz, sz);
      }
    }
    ctx.restore();
  }

  // 3. Sharp Diagonal Prismatic Light Beam (classic lenticular glare slice)
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const beamCenter = (normY * 0.52 + normX * 0.24) * w;
  const beamGrad = ctx.createLinearGradient(
    x + beamCenter - w * 0.18,
    y,
    x + beamCenter + w * 0.78,
    y + h * 0.92
  );
  beamGrad.addColorStop(0.0, 'rgba(0,0,0,0)');
  beamGrad.addColorStop(0.36, 'rgba(56, 189, 248, 0)');
  beamGrad.addColorStop(0.43, `rgba(56, 189, 248, ${(0.42 * beamIntensity).toFixed(3)})`);
  beamGrad.addColorStop(0.47, `rgba(192, 132, 252, ${(0.56 * beamIntensity).toFixed(3)})`);
  beamGrad.addColorStop(0.50, `rgba(255, 255, 255, ${(0.88 * beamIntensity).toFixed(3)})`);
  beamGrad.addColorStop(0.535, `rgba(253, 224, 71, ${(0.52 * beamIntensity).toFixed(3)})`);
  beamGrad.addColorStop(0.575, `rgba(251, 113, 133, ${(0.38 * beamIntensity).toFixed(3)})`);
  beamGrad.addColorStop(0.64, 'rgba(0,0,0,0)');
  beamGrad.addColorStop(1.0, 'rgba(0,0,0,0)');

  ctx.fillStyle = beamGrad;
  ctx.fillRect(x, y, w, h);

  // Secondary chromatic bounce streak
  const bounceCenter = (-normY * 0.36 + normX * 0.18) * w;
  const bounceGrad = ctx.createLinearGradient(
    x + bounceCenter,
    y + h * 0.1,
    x + bounceCenter + w * 0.9,
    y + h
  );
  bounceGrad.addColorStop(0.0, 'rgba(0,0,0,0)');
  bounceGrad.addColorStop(0.44, `rgba(52, 211, 153, ${(0.22 * beamIntensity).toFixed(3)})`);
  bounceGrad.addColorStop(0.50, `rgba(167, 139, 250, ${(0.26 * beamIntensity).toFixed(3)})`);
  bounceGrad.addColorStop(0.56, 'rgba(0,0,0,0)');
  bounceGrad.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = bounceGrad;
  ctx.fillRect(x, y, w, h);
  ctx.restore();

  // 4. Crisp Vertical Lenticular Lens Micro-Grooves
  ctx.save();
  const ridgeStep = Math.max(3, Math.round(7 * s));
  const phaseShift = ((normY * 6 * s) % ridgeStep + ridgeStep) % ridgeStep;
  for (let rx = x - ridgeStep + phaseShift; rx < x + w + ridgeStep; rx += ridgeStep) {
    // Dark micro-groove edge
    ctx.fillStyle = `rgba(0, 0, 0, ${(0.22 * foilStrength).toFixed(3)})`;
    ctx.fillRect(rx, y, Math.max(1, 1.5 * s), h);
    // Bright specular cylindrical ridge highlight
    ctx.fillStyle = `rgba(255, 255, 255, ${(0.075 * foilStrength).toFixed(3)})`;
    ctx.fillRect(rx + Math.max(1, 1.5 * s), y, Math.max(1, 1.4 * s), h);
  }
  ctx.restore();

  ctx.restore();
}

export function drawBackdropPattern(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  backdropId: CardState['backdrop']
): void {
  const preset = BACKDROP_PRESETS[backdropId];
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  // Base vertical dark gradient
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, preset.baseTop);
  grad.addColorStop(0.55, preset.baseMid);
  grad.addColorStop(1, preset.baseBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w, h);

  // Subtle focused studio halo behind artwork
  const cx = x + w * 0.5;
  const cy = y + h * 0.39;
  const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, w * 0.58);
  halo.addColorStop(0, preset.haloColor);
  halo.addColorStop(0.55, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(x, y, w, h);

  const s = w / 1000;

  if (preset.pattern === 'studio') {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
    ctx.lineWidth = 1.4 * s;
    for (const r of [240 * s, 355 * s, 465 * s]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    const floorGrad = ctx.createLinearGradient(x, y + h * 0.56, x, y + h * 0.72);
    floorGrad.addColorStop(0, 'rgba(255, 255, 255, 0.032)');
    floorGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = floorGrad;
    ctx.beginPath();
    ctx.ellipse(cx, y + h * 0.61, w * 0.42, h * 0.055, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (preset.pattern === 'solar') {
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.11)';
    ctx.lineWidth = 1.5 * s;
    for (const r of [185 * s, 290 * s, 400 * s]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.045)';
    ctx.lineWidth = 2 * s;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 140 * s, cy + Math.sin(a) * 140 * s);
      ctx.lineTo(cx + Math.cos(a) * 620 * s, cy + Math.sin(a) * 620 * s);
      ctx.stroke();
    }
  } else if (preset.pattern === 'grid') {
    const horizonY = y + h * 0.52;
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.12)';
    ctx.lineWidth = 1.2 * s;
    for (let i = -8; i <= 8; i++) {
      ctx.beginPath();
      ctx.moveTo(cx + i * 28 * s, horizonY);
      ctx.lineTo(cx + i * 135 * s, y + h);
      ctx.stroke();
    }
    for (let row = 0; row < 10; row++) {
      const t = Math.pow(row / 9, 1.8);
      const gy = horizonY + t * (y + h - horizonY);
      ctx.strokeStyle = `rgba(56, 189, 248, ${0.05 + t * 0.11})`;
      ctx.beginPath();
      ctx.moveTo(x, gy);
      ctx.lineTo(x + w, gy);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(56, 189, 248, 0.022)';
    for (let sy = y; sy < horizonY; sy += 10 * s) {
      ctx.fillRect(x, sy, w, 1.5 * s);
    }
  } else if (preset.pattern === 'cosmos') {
    const neb = ctx.createRadialGradient(
      x + w * 0.72,
      y + h * 0.28,
      0,
      x + w * 0.72,
      y + h * 0.28,
      w * 0.45
    );
    neb.addColorStop(0, 'rgba(244, 114, 182, 0.11)');
    neb.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = neb;
    ctx.fillRect(x, y, w, h);

    let seed = 42197;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < 88; i++) {
      const sx = x + rand() * w;
      const sy = y + rand() * h * 0.78;
      const r = (0.8 + rand() * 2.0) * s;
      const alpha = 0.18 + rand() * 0.56;
      ctx.fillStyle =
        i % 7 === 0
          ? `rgba(196, 181, 253, ${alpha})`
          : i % 11 === 0
            ? `rgba(125, 211, 252, ${alpha})`
            : `rgba(255, 255, 255, ${alpha})`;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (preset.pattern === 'frost') {
    const step = 74 * s;
    ctx.strokeStyle = 'rgba(110, 231, 183, 0.065)';
    ctx.lineWidth = 1.2 * s;
    for (let gx = -h; gx < w + h; gx += step) {
      ctx.beginPath();
      ctx.moveTo(x + gx, y);
      ctx.lineTo(x + gx + h * 0.75, y + h);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(x + gx, y);
      ctx.lineTo(x + gx - h * 0.75, y + h);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(16, 185, 129, 0.15)';
    ctx.lineWidth = 1.5 * s;
    ctx.beginPath();
    ctx.arc(cx, cy, 310 * s, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

export function drawCardFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  params: DrawCardFrameParams
): void {
  const { state, webglCanvas, tiltX, tiltY, includeFoil = true } = params;
  const rarity = RARITY_PRESETS[state.rarity];
  const s = width / 1000;
  const outerRadius = 46 * s;
  const borderPad = 8 * s;
  const innerRadius = 38 * s;

  ctx.save();
  ctx.clearRect(0, 0, width, height);

  // 1. Outer rounded card frame with darker anodized metallic gradient
  roundRectPath(ctx, 0, 0, width, height, outerRadius);
  ctx.clip();

  const shiftX = (tiltY / 16) * width * 0.22;
  const shiftY = (-tiltX / 16) * height * 0.16;
  const borderGrad = ctx.createLinearGradient(
    shiftX,
    shiftY,
    width + shiftX,
    height + shiftY
  );
  borderGrad.addColorStop(0, rarity.borderStops[0]);
  borderGrad.addColorStop(0.34, rarity.borderStops[1]);
  borderGrad.addColorStop(0.68, rarity.borderStops[2]);
  borderGrad.addColorStop(1, rarity.borderStops[3]);
  ctx.fillStyle = borderGrad;
  ctx.fillRect(0, 0, width, height);

  // Deep shadow vignette on outer border for darker sleek finish
  const borderVignette = ctx.createLinearGradient(0, 0, 0, height);
  borderVignette.addColorStop(0, 'rgba(255,255,255,0.14)');
  borderVignette.addColorStop(0.18, 'rgba(0,0,0,0.28)');
  borderVignette.addColorStop(0.84, 'rgba(0,0,0,0.42)');
  borderVignette.addColorStop(1, 'rgba(255,255,255,0.08)');
  ctx.fillStyle = borderVignette;
  ctx.fillRect(0, 0, width, height);

  // 2. Inner card surface + darker Backdrop
  const ix = borderPad;
  const iy = borderPad;
  const iw = width - borderPad * 2;
  const ih = height - borderPad * 2;

  ctx.save();
  roundRectPath(ctx, ix, iy, iw, ih, innerRadius);
  ctx.clip();

  drawBackdropPattern(ctx, ix, iy, iw, ih, state.backdrop);

  // 3. Artwork Window (framed 3D WebGL viewport)
  const artX = ix + 28 * s;
  const artY = iy + 96 * s;
  const artW = iw - 56 * s;
  const artH = 794 * s;
  const artR = 24 * s;

  ctx.save();
  roundRectPath(ctx, artX, artY, artW, artH, artR);
  ctx.clip();

  const artBg = ctx.createRadialGradient(
    artX + artW * 0.5,
    artY + artH * 0.45,
    artW * 0.04,
    artX + artW * 0.5,
    artY + artH * 0.5,
    artW * 0.72
  );
  artBg.addColorStop(0, 'rgba(255, 255, 255, 0.025)');
  artBg.addColorStop(1, 'rgba(0, 0, 0, 0.56)');
  ctx.fillStyle = artBg;
  ctx.fillRect(artX, artY, artW, artH);

  if (webglCanvas && webglCanvas.width > 0 && webglCanvas.height > 0) {
    const srcAspect = webglCanvas.width / webglCanvas.height;
    const dstAspect = artW / artH;
    let drawW = artW;
    let drawH = artH;
    let drawX = artX;
    let drawY = artY;

    if (srcAspect > dstAspect) {
      drawH = artH;
      drawW = artH * srcAspect;
      drawX = artX - (drawW - artW) / 2;
    } else {
      drawW = artW;
      drawH = artW / srcAspect;
      drawY = artY - (drawH - artH) / 2;
    }

    ctx.drawImage(webglCanvas, drawX, drawY, drawW, drawH);
  }

  const innerShadow = ctx.createLinearGradient(artX, artY, artX, artY + artH);
  innerShadow.addColorStop(0, 'rgba(0,0,0,0.34)');
  innerShadow.addColorStop(0.14, 'rgba(0,0,0,0)');
  innerShadow.addColorStop(0.80, 'rgba(0,0,0,0)');
  innerShadow.addColorStop(1, 'rgba(0,0,0,0.56)');
  ctx.fillStyle = innerShadow;
  ctx.fillRect(artX, artY, artW, artH);
  ctx.restore();

  roundRectPath(ctx, artX, artY, artW, artH, artR);
  ctx.strokeStyle = rarity.innerStroke;
  ctx.lineWidth = 2 * s;
  ctx.stroke();

  const tickLen = 20 * s;
  const tickOffset = 10 * s;
  ctx.strokeStyle = rarity.cornerAccent;
  ctx.lineWidth = 2.5 * s;
  ctx.lineCap = 'round';
  const corners: [number, number, number, number][] = [
    [artX + tickOffset, artY + tickOffset, 1, 1],
    [artX + artW - tickOffset, artY + tickOffset, -1, 1],
    [artX + tickOffset, artY + artH - tickOffset, 1, -1],
    [artX + artW - tickOffset, artY + artH - tickOffset, -1, -1],
  ];
  for (const [cx0, cy0, dx, dy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx0, cy0 + dy * tickLen);
    ctx.lineTo(cx0, cy0);
    ctx.lineTo(cx0 + dx * tickLen, cy0);
    ctx.stroke();
  }

  // 4. Card Header Row (Badge + Serial)
  const headerY = iy + 30 * s;
  const pillH = 44 * s;
  const padX = 28 * s;

  const badgeText = (state.badge.trim() || rarity.name).toUpperCase();
  ctx.font = `600 ${20 * s}px ${FONT_MONO}`;
  const clampedBadge = truncateText(ctx, badgeText, 440 * s);
  const badgeW = Math.min(480 * s, ctx.measureText(clampedBadge).width + 44 * s);

  roundRectPath(ctx, ix + padX, headerY, badgeW, pillH, pillH / 2);
  ctx.fillStyle = rarity.badgeBg;
  ctx.fill();
  ctx.strokeStyle = rarity.badgeBorder;
  ctx.lineWidth = 1.6 * s;
  ctx.stroke();

  ctx.fillStyle = rarity.badgeText;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(clampedBadge, ix + padX + 22 * s, headerY + pillH / 2 + 0.5 * s);

  const serialText = state.serial.trim() || '#001 / 100';
  ctx.font = `500 ${20 * s}px ${FONT_MONO}`;
  const clampedSerial = truncateText(ctx, serialText, 300 * s);
  const serialW = Math.min(340 * s, ctx.measureText(clampedSerial).width + 40 * s);
  const serialX = ix + iw - padX - serialW;

  roundRectPath(ctx, serialX, headerY, serialW, pillH, pillH / 2);
  ctx.fillStyle = 'rgba(7, 7, 9, 0.90)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 1.5 * s;
  ctx.stroke();

  ctx.fillStyle = '#d9d9d9';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(clampedSerial, serialX + serialW / 2, headerY + pillH / 2 + 0.5 * s);

  // 5. Bottom Info Plate (Darker obsidian plate for high contrast)
  const plateX = ix + 28 * s;
  const plateY = artY + artH + 26 * s;
  const plateW = iw - 56 * s;
  const plateH = state.showWatermark ? 358 * s : 396 * s;
  const plateR = 22 * s;

  roundRectPath(ctx, plateX, plateY, plateW, plateH, plateR);
  ctx.fillStyle = 'rgba(5, 5, 7, 0.91)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.11)';
  ctx.lineWidth = 1.6 * s;
  ctx.stroke();

  ctx.save();
  roundRectPath(ctx, plateX + 28 * s, plateY, 84 * s, 3.5 * s, 2 * s);
  ctx.fillStyle = rarity.cornerAccent;
  ctx.fill();
  ctx.restore();

  const rawTitle = state.title.trim() || 'Untitled Artifact';
  const titleMaxW = plateW - 56 * s;
  let titleSize = 48 * s;
  ctx.font = `600 ${titleSize}px ${FONT_SANS}`;
  if (ctx.measureText(rawTitle).width > titleMaxW) {
    titleSize = 40 * s;
    ctx.font = `600 ${titleSize}px ${FONT_SANS}`;
  }
  const finalTitle = truncateText(ctx, rawTitle, titleMaxW);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(finalTitle, plateX + 28 * s, plateY + 26 * s);

  const rawSubtitle = state.subtitle.trim() || '3D Artifact';
  ctx.font = `400 ${24 * s}px ${FONT_SANS}`;
  const finalSubtitle = truncateText(ctx, rawSubtitle, titleMaxW);
  ctx.fillStyle = '#8e8e98';
  ctx.fillText(finalSubtitle, plateX + 28 * s, plateY + 86 * s);

  const divY = plateY + 138 * s;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 1.5 * s;
  ctx.beginPath();
  ctx.moveTo(plateX + 28 * s, divY);
  ctx.lineTo(plateX + plateW - 28 * s, divY);
  ctx.stroke();

  const chipGap = 16 * s;
  const chipTotalW = plateW - 56 * s;
  const chipW = (chipTotalW - chipGap * 2) / 3;
  const chipY = divY + 24 * s;
  const chipH = plateY + plateH - chipY - 24 * s;

  for (let i = 0; i < 3; i++) {
    const stat = state.stats[i];
    const cxChip = plateX + 28 * s + i * (chipW + chipGap);

    roundRectPath(ctx, cxChip, chipY, chipW, chipH, 16 * s);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.032)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.085)';
    ctx.lineWidth = 1.4 * s;
    ctx.stroke();

    const chipInnerW = chipW - 28 * s;

    ctx.font = `500 ${19 * s}px ${FONT_MONO}`;
    const labelText = truncateText(ctx, (stat.label || 'STAT').toUpperCase(), chipInnerW);
    ctx.fillStyle = '#75757d';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(labelText, cxChip + 16 * s, chipY + 20 * s);

    ctx.font = `600 ${32 * s}px ${FONT_SANS}`;
    const valueText = truncateText(ctx, stat.value || '—', chipInnerW);
    ctx.fillStyle = '#ffffff';
    ctx.textBaseline = 'bottom';
    ctx.fillText(valueText, cxChip + 16 * s, chipY + chipH - 18 * s);
  }

  // 6. Subtle Footer Watermark (Mint.gg)
  if (state.showWatermark) {
    const footerY = plateY + plateH + 22 * s;
    const markSize = 26 * s;
    const leftX = ix + 34 * s;
    drawMintMicroMark(ctx, leftX, footerY + 2 * s, markSize);

    ctx.font = `500 ${21 * s}px ${FONT_SANS}`;
    ctx.fillStyle = '#c8c8ce';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('Mint.gg', leftX + markSize + 12 * s, footerY + markSize / 2 + 2 * s);

    ctx.font = `400 ${18 * s}px ${FONT_MONO}`;
    ctx.fillStyle = '#63636b';
    ctx.textAlign = 'right';
    ctx.fillText(
      rarity.isLenticular ? 'LENTICULAR PRISM' : 'GLB COLLECTIBLE',
      ix + iw - 34 * s,
      footerY + markSize / 2 + 2 * s
    );
  }

  // 7. Procedural Holographic Foil OR Lenticular Pixel-Mosaic Prism Overlay
  const foilStrength = includeFoil ? Math.max(0, Math.min(1, state.foilIntensity / 100)) : 0;
  if (foilStrength > 0.005) {
    if (rarity.isLenticular) {
      drawLenticularOverlay(ctx, ix, iy, iw, ih, {
        tiltX,
        tiltY,
        foilStrength,
      });
    } else {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';

      const normX = Math.max(-1, Math.min(1, tiltY / 16));
      const normY = Math.max(-1, Math.min(1, -tiltX / 16));

      const bandShift = (normX * 0.42 + normY * 0.28) * width;
      const holoGrad = ctx.createLinearGradient(
        ix + bandShift - width * 0.35,
        iy,
        ix + bandShift + width * 1.15,
        iy + ih
      );
      holoGrad.addColorStop(0.0, 'rgba(0,0,0,0)');
      holoGrad.addColorStop(0.22, rarity.foilColors[0]);
      holoGrad.addColorStop(0.42, rarity.foilColors[1]);
      holoGrad.addColorStop(0.56, rarity.foilColors[2]);
      holoGrad.addColorStop(0.74, rarity.foilColors[3]);
      holoGrad.addColorStop(1.0, 'rgba(0,0,0,0)');

      ctx.globalAlpha = 0.18 * foilStrength;
      ctx.fillStyle = holoGrad;
      ctx.fillRect(ix, iy, iw, ih);

      const specOffset = (normX * 0.52 + normY * 0.32) * width;
      const specGrad = ctx.createLinearGradient(
        ix + specOffset,
        iy,
        ix + specOffset + width * 0.65,
        iy + height * 0.65
      );
      specGrad.addColorStop(0.0, 'rgba(255,255,255,0)');
      specGrad.addColorStop(0.45, 'rgba(255,255,255,0)');
      specGrad.addColorStop(0.50, 'rgba(255,255,255,0.68)');
      specGrad.addColorStop(0.55, 'rgba(255,255,255,0)');
      specGrad.addColorStop(1.0, 'rgba(255,255,255,0)');

      ctx.globalAlpha = 0.28 * foilStrength;
      ctx.fillStyle = specGrad;
      ctx.fillRect(ix, iy, iw, ih);

      const glareX = ix + iw * (0.5 + normX * 0.38);
      const glareY = iy + ih * (0.42 + normY * 0.34);
      const glare = ctx.createRadialGradient(
        glareX,
        glareY,
        0,
        glareX,
        glareY,
        width * 0.44
      );
      glare.addColorStop(0, 'rgba(255,255,255,0.36)');
      glare.addColorStop(0.35, 'rgba(255,255,255,0.08)');
      glare.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.globalAlpha = 0.34 * foilStrength;
      ctx.fillStyle = glare;
      ctx.fillRect(ix, iy, iw, ih);

      ctx.globalAlpha = 0.05 * foilStrength;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1 * s;
      const lineGap = 14 * s;
      for (let d = -ih; d < iw + ih; d += lineGap) {
        ctx.beginPath();
        ctx.moveTo(ix + d, iy);
        ctx.lineTo(ix + d - ih * 0.45, iy + ih);
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  ctx.restore(); // End inner clip

  roundRectPath(ctx, ix, iy, iw, ih, innerRadius);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 2 * s;
  ctx.stroke();

  roundRectPath(ctx, 1 * s, 1 * s, width - 2 * s, height - 2 * s, outerRadius);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 2 * s;
  ctx.stroke();

  ctx.restore();
}
