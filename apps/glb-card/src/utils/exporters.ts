import type { CardState } from '../types/card';
import { drawCardFrame } from './cardComposer';
import { escapeHtml, RARITY_PRESETS, sanitizeFilename } from './cardPresets';

export interface ExportCaptureBridge {
  renderFrameForExport: (override?: {
    tiltX: number;
    tiltY: number;
    spinOffsetY?: number;
  }) => HTMLCanvasElement | null;
  restoreAfterExport: () => void;
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/**
 * 1. Export high-resolution 1000 x 1400 PNG card
 */
export async function exportCardPng(
  state: CardState,
  bridge: ExportCaptureBridge,
  currentTilt: { x: number; y: number },
  foilSheenEnabled: boolean
): Promise<string> {
  const width = 1000;
  const height = 1400;
  const offscreen = document.createElement('canvas');
  offscreen.width = width;
  offscreen.height = height;
  const ctx = offscreen.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas context for PNG export.');
  }

  const webglCanvas = bridge.renderFrameForExport({
    tiltX: currentTilt.x,
    tiltY: currentTilt.y,
  });

  drawCardFrame(ctx, width, height, {
    state,
    webglCanvas,
    tiltX: currentTilt.x,
    tiltY: currentTilt.y,
    includeFoil: foilSheenEnabled,
  });

  const blob = await new Promise<Blob>((resolve, reject) => {
    offscreen.toBlob((result) => {
      if (result) resolve(result);
      else reject(new Error('Failed to encode PNG image.'));
    }, 'image/png');
  });

  const filename = `${sanitizeFilename(state.title)}-card.png`;
  triggerDownload(blob, filename);
  return filename;
}

export function getSupportedWebmMimes(): string[] {
  if (typeof window === 'undefined' || typeof MediaRecorder === 'undefined') {
    return [];
  }
  const candidateTypes = [
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  return candidateTypes.filter((type) => MediaRecorder.isTypeSupported(type));
}

export function getSupportedWebmMime(): string | null {
  return getSupportedWebmMimes()[0] ?? null;
}

/**
 * 2. Export 750 x 1050 @ 30fps, ~3.5s seamless WebM tilt animation loop
 */
export async function exportCardWebm(
  state: CardState,
  bridge: ExportCaptureBridge,
  foilSheenEnabled: boolean,
  onProgress: (percent: number) => void
): Promise<string> {
  if (typeof window === 'undefined' || typeof MediaRecorder === 'undefined') {
    throw new Error(
      'WebM recording is not supported in this browser (MediaRecorder unavailable).'
    );
  }

  const supportedMimes = getSupportedWebmMimes();
  if (supportedMimes.length === 0) {
    throw new Error(
      'This browser does not support WebM video codecs (VP9/VP8). Try Chrome, Edge, or Firefox.'
    );
  }

  const width = 750;
  const height = 1050;
  const fps = 30;
  const durationMs = 3500; // ~3.5s seamless loop
  const frameIntervalMs = 1000 / fps;

  const probeCanvas = document.createElement('canvas');
  if (typeof probeCanvas.captureStream !== 'function') {
    throw new Error('Canvas stream capture is not supported in this browser.');
  }

  const maxTilt = 14 * Math.max(0.25, state.tiltStrength / 100);

  // Phase 1: Pre-capture 3D spin keyframes into lightweight 2D canvases BEFORE MediaRecorder starts.
  // Eliminates WebGL ReadPixels stalls during video encoding while delivering smooth 360-degree spin.
  const spinFrames: HTMLCanvasElement[] = [];
  onProgress(2);

  try {
    const captureFrame = (progress: number): HTMLCanvasElement | null => {
      const theta = progress * Math.PI * 2;
      const tiltY = Math.sin(theta) * maxTilt;
      const tiltX = Math.sin(theta * 2) * (maxTilt * 0.58);
      const src = bridge.renderFrameForExport({ tiltX, tiltY, spinOffsetY: theta });
      if (!src || src.width === 0 || src.height === 0) return null;
      const snap = document.createElement('canvas');
      snap.width = src.width;
      snap.height = src.height;
      const sCtx = snap.getContext('2d');
      if (sCtx) {
        sCtx.drawImage(src, 0, 0);
      }
      return snap;
    };

    const probeStart = performance.now();
    const firstSnap = captureFrame(0);
    const singleFrameMs = performance.now() - probeStart;
    if (firstSnap) spinFrames.push(firstSnap);

    // 36 keyframes on fast GPUs (~120ms total); 12 keyframes on slow software WebGL (~1.5s total)
    const targetKeyframes = singleFrameMs > 60 ? 12 : 36;
    for (let k = 1; k < targetKeyframes; k++) {
      const snap = captureFrame(k / targetKeyframes);
      if (snap) spinFrames.push(snap);
      onProgress(Math.min(18, 2 + Math.round((k / targetKeyframes) * 16)));
    }
  } finally {
    bridge.restoreAfterExport();
  }

  // Phase 2: Pure 2D composite MediaRecorder loop (zero WebGL contention during encoding)
  const recordWithMime = async (
    mimeType: string,
    allowEarlyBail: boolean
  ): Promise<Blob> => {
    const recCanvas = document.createElement('canvas');
    recCanvas.width = width;
    recCanvas.height = height;
    const recCtx = recCanvas.getContext('2d');
    if (!recCtx || typeof recCanvas.captureStream !== 'function') {
      return new Blob([]);
    }

    const stream = recCanvas.captureStream(fps);
    const videoTrack = stream.getVideoTracks()[0] as
      | (MediaStreamTrack & { requestFrame?: () => void })
      | undefined;

    const recorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: 3_000_000,
    });

    const chunks: BlobPart[] = [];
    let totalBytes = 0;
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        chunks.push(ev.data);
        totalBytes += ev.data.size;
      }
    };

    const stopped = new Promise<void>((resolve, reject) => {
      recorder.onstop = () => resolve();
      recorder.onerror = () => reject(new Error('MediaRecorder failed while capturing video.'));
    });

    recorder.start(250);

    try {
      const startWall = performance.now();
      let lastDrawWall = -Infinity;

      while (true) {
        const now = await new Promise<number>((resolve) =>
          window.requestAnimationFrame((ts) => resolve(ts))
        );
        const elapsed = performance.now() - startWall;

        if (now - lastDrawWall < frameIntervalMs - 2 && elapsed < durationMs) {
          continue;
        }
        lastDrawWall = now;

        const progress = Math.min(1, elapsed / durationMs);
        const theta = progress * Math.PI * 2;

        // If software VP9 emits 0 bytes after ~1.8s, bail early so VP8 encodes cleanly in ~3.5s
        if (allowEarlyBail && elapsed > 1800 && totalBytes === 0) {
          break;
        }

        const tiltY = Math.sin(theta) * maxTilt;
        const tiltX = Math.sin(theta * 2) * (maxTilt * 0.58);
        const keyIdx =
          spinFrames.length > 0
            ? Math.floor(progress * spinFrames.length) % spinFrames.length
            : 0;
        const activeWebglSnap = spinFrames[keyIdx] ?? null;

        drawCardFrame(recCtx, width, height, {
          state,
          webglCanvas: activeWebglSnap,
          tiltX,
          tiltY,
          time: progress,
          includeFoil: foilSheenEnabled,
        });

        videoTrack?.requestFrame?.();
        onProgress(Math.min(99, 18 + Math.round(progress * 81)));

        if (progress >= 1 && (totalBytes > 0 || elapsed > 6000)) {
          break;
        }
      }

      if (recorder.state !== 'inactive') {
        recorder.stop();
      }
      await stopped;
    } finally {
      if (recorder.state !== 'inactive') {
        try {
          recorder.stop();
        } catch {
          // Ignore stop errors during cleanup
        }
      }
      stream.getTracks().forEach((track) => track.stop());
    }

    return new Blob(chunks, { type: mimeType });
  };

  let finalBlob: Blob | null = null;
  for (let idx = 0; idx < supportedMimes.length; idx++) {
    const mime = supportedMimes[idx];
    const hasFallback = idx < supportedMimes.length - 1;
    const allowEarlyBail = hasFallback && mime.includes('vp9');
    const blob = await recordWithMime(mime, allowEarlyBail);
    if (blob.size > 0) {
      finalBlob = blob;
      break;
    }
  }

  onProgress(100);

  if (!finalBlob || finalBlob.size === 0) {
    throw new Error('Recorded WebM file was empty. Please try again.');
  }

  const filename = `${sanitizeFilename(state.title)}-card.webm`;
  triggerDownload(finalBlob, filename);
  return filename;
}

/**
 * 3. Export Standalone Offline Holo HTML (<sanitized-title>-holo.html)
 * Embeds 1000 x 1400 PNG data URI + zero external links/CDNs + strict escapeHtml()
 */
export async function exportHoloHtml(
  state: CardState,
  bridge: ExportCaptureBridge,
  foilSheenEnabled: boolean
): Promise<string> {
  const width = 1000;
  const height = 1400;
  const offscreen = document.createElement('canvas');
  offscreen.width = width;
  offscreen.height = height;
  const ctx = offscreen.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas context for Holo HTML export.');
  }

  // Render crisp neutral card art so live CSS holographic glare glides organically
  const webglCanvas = bridge.renderFrameForExport({ tiltX: 0, tiltY: 0 });
  drawCardFrame(ctx, width, height, {
    state,
    webglCanvas,
    tiltX: 0,
    tiltY: 0,
    includeFoil: false,
  });

  const dataUri = offscreen.toDataURL('image/png');
  const rarity = RARITY_PRESETS[state.rarity];

  // Strictly escape EVERY user-editable string before templating
  const safeTitle = escapeHtml(state.title.trim() || 'Untitled Artifact');
  const safeSubtitle = escapeHtml(state.subtitle.trim() || '3D Artifact');
  const safeSerial = escapeHtml(state.serial.trim() || '#001 / 100');
  const safeBadge = escapeHtml(state.badge.trim() || rarity.name);
  const safeStats = state.stats.map((st) => ({
    label: escapeHtml(st.label.trim() || 'STAT'),
    value: escapeHtml(st.value.trim() || '—'),
  }));

  const maxTilt = Math.max(4, Math.min(16, (16 * state.tiltStrength) / 100));
  const foilOpacity = foilSheenEnabled
    ? Math.max(0, Math.min(1, state.foilIntensity / 100))
    : 0;
  const isLenticular = Boolean(rarity.isLenticular);

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${safeTitle} — ${safeBadge} Holo Card</title>
<style>
  :root {
    --mx: 50%;
    --my: 50%;
    --rx: 0deg;
    --ry: 0deg;
    --foil-opacity: ${foilOpacity.toFixed(2)};
    --glow: ${rarity.glowColor};
  }
  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    width: 100%;
    height: 100%;
    background: radial-gradient(circle at 50% 38%, #151518 0%, #090909 68%, #050505 100%);
    color: #ffffff;
    font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    overflow: hidden;
    -webkit-font-smoothing: antialiased;
  }
  .stage {
    width: 100%;
    height: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 20px;
    padding: 24px;
    perspective: 1100px;
  }
  .card-wrap {
    position: relative;
    height: min(76vh, 660px);
    aspect-ratio: 5 / 7;
    transform-style: preserve-3d;
    transform: rotateX(var(--rx)) rotateY(var(--ry));
    transition: transform 90ms ease-out;
    border-radius: 4.6% / 3.3%;
    cursor: pointer;
    user-select: none;
    box-shadow:
      0 32px 72px rgba(0, 0, 0, 0.78),
      0 0 64px var(--glow);
  }
  .card-img {
    display: block;
    width: 100%;
    height: 100%;
    border-radius: inherit;
    object-fit: cover;
    pointer-events: none;
  }
  .holo-sheen {
    position: absolute;
    inset: 0;
    border-radius: inherit;
    pointer-events: none;
    mix-blend-mode: screen;
    opacity: calc(var(--foil-opacity) * 0.38);
    background:
      radial-gradient(circle at var(--mx) var(--my), rgba(255, 255, 255, 0.44) 0%, rgba(255, 255, 255, 0.08) 26%, transparent 58%),
      linear-gradient(
        118deg,
        transparent 18%,
        ${rarity.foilColors[0]} 36%,
        ${rarity.foilColors[1]} 48%,
        ${rarity.foilColors[2]} 60%,
        ${rarity.foilColors[3]} 72%,
        transparent 88%
      );
    background-size: 100% 100%, 240% 240%;
    background-position: 0 0, var(--mx) var(--my);
  }
  .holo-etch {
    position: absolute;
    inset: 0;
    border-radius: inherit;
    pointer-events: none;
    mix-blend-mode: overlay;
    opacity: calc(var(--foil-opacity) * 0.16);
    background-image: repeating-linear-gradient(
      -35deg,
      rgba(255, 255, 255, 0.25) 0px,
      rgba(255, 255, 255, 0.25) 1px,
      transparent 1px,
      transparent 6px
    );
  }
  .lenticular-canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    border-radius: inherit;
    pointer-events: none;
  }
  .meta-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 10px 16px;
    font-size: 12px;
    color: #858585;
    padding: 8px 16px;
    border-radius: 9999px;
    background: rgba(17, 17, 17, 0.85);
    border: 1px solid #262626;
  }
  .meta-bar strong { color: #ffffff; font-weight: 600; }
  .pill {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 11px;
    color: #d9d9d9;
    padding: 2px 8px;
    border-radius: 9999px;
    background: #181818;
    border: 1px solid #2a2a2a;
  }
  .hint {
    font-size: 11px;
    color: #5c5c5c;
    letter-spacing: 0.04em;
  }
</style>
</head>
<body>
  <main class="stage" aria-label="${safeTitle} Interactive Holo Card">
    <div id="card" class="card-wrap" role="button" tabindex="0" aria-pressed="true" title="Click to toggle Auto-Sway">
      <img class="card-img" src="${dataUri}" alt="${safeTitle} — ${safeSubtitle} (${safeBadge}, ${safeSerial})" />
      ${
        isLenticular
          ? '<canvas id="lenticular" class="lenticular-canvas" width="500" height="700" aria-hidden="true"></canvas>'
          : '<div class="holo-sheen" aria-hidden="true"></div>\n      <div class="holo-etch" aria-hidden="true"></div>'
      }
    </div>
    <div class="meta-bar">
      <strong>${safeTitle}</strong>
      <span>${safeSubtitle}</span>
      <span class="pill">${safeBadge}</span>
      <span class="pill">${safeSerial}</span>
      <span class="pill">${safeStats[0].label}: ${safeStats[0].value}</span>
      <span class="pill">${safeStats[1].label}: ${safeStats[1].value}</span>
      <span class="pill">${safeStats[2].label}: ${safeStats[2].value}</span>
    </div>
    <div id="hint" class="hint">Move pointer to tilt · Click card to toggle Auto-Sway</div>
  </main>
<script>
(function () {
  var card = document.getElementById('card');
  var hint = document.getElementById('hint');
  var root = document.documentElement;
  var maxTilt = ${maxTilt.toFixed(2)};
  var foilStrength = ${foilOpacity.toFixed(2)};
  var isLenticular = ${isLenticular ? 'true' : 'false'};
  var lCanvas = document.getElementById('lenticular');
  var lCtx = lCanvas ? lCanvas.getContext('2d') : null;
  var lColors = ['#38bdf8','#a78bfa','#f472b6','#34d399','#facc15','#ffffff','#60a5fa','#fb7185'];
  function hash2D(gx, gy) {
    var n = Math.imul(gx, 374761393) + Math.imul(gy, 668265263);
    n = (n ^ (n >>> 13)) >>> 0;
    n = Math.imul(n, 1274126177) >>> 0;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }
  function drawLenticular(rx, ry) {
    if (!lCtx || !lCanvas || foilStrength <= 0.005) return;
    var w = lCanvas.width, h = lCanvas.height, s = w / 1000;
    lCtx.clearRect(0, 0, w, h);
    var normY = Math.max(-1, Math.min(1, ry / 16));
    var normX = Math.max(-1, Math.min(1, -rx / 16));
    var tiltMag = Math.min(1, Math.hypot(normY, normX * 0.7));
    var leftPhase = Math.max(0, Math.min(1, (-normY - 0.08) / 0.65));
    var steepPhase = Math.max(0, Math.min(1, (tiltMag - 0.12) / 0.72));
    var mosaic = Math.max(leftPhase, steepPhase * 0.78) * foilStrength;
    var beam = Math.min(1, 0.25 + tiltMag * 0.95) * foilStrength;
    if (mosaic > 0.04) {
      lCtx.save();
      lCtx.globalCompositeOperation = 'multiply';
      lCtx.fillStyle = 'rgba(10,12,24,' + (0.36 * mosaic).toFixed(3) + ')';
      lCtx.fillRect(0, 0, w, h);
      lCtx.restore();
      lCtx.save();
      lCtx.globalCompositeOperation = 'screen';
      var aShift = normY * w * 0.25;
      var aGrad = lCtx.createLinearGradient(aShift, h * 0.08, w + aShift, h * 0.56);
      aGrad.addColorStop(0, 'rgba(56,189,248,0)');
      aGrad.addColorStop(0.24, 'rgba(52,211,153,' + (0.34 * mosaic).toFixed(3) + ')');
      aGrad.addColorStop(0.48, 'rgba(56,189,248,' + (0.30 * mosaic).toFixed(3) + ')');
      aGrad.addColorStop(0.72, 'rgba(167,139,250,' + (0.34 * mosaic).toFixed(3) + ')');
      aGrad.addColorStop(1, 'rgba(244,114,182,0)');
      lCtx.fillStyle = aGrad;
      lCtx.fillRect(0, 0, w, h * 0.65);
      lCtx.restore();
    }
    if (tiltMag > 0.03) {
      var cell = Math.max(6, Math.round(16 * s));
      var cols = Math.ceil(w / cell), rows = Math.ceil(h / cell);
      var waveFront = 0.5 + normY * 0.55 + normX * 0.22;
      lCtx.save();
      lCtx.globalCompositeOperation = 'screen';
      for (var gy = 0; gy < rows; gy++) {
        var ny = gy / rows;
        for (var gx = 0; gx < cols; gx++) {
          var nx = gx / cols;
          var h1 = hash2D(gx, gy), h2 = hash2D(gx + 137, gy + 293);
          var waveDist = Math.abs(nx * 0.72 + ny * 0.28 - waveFront);
          var inWave = waveDist < 0.24;
          var th = inWave ? (0.22 + mosaic * 0.28 + (1 - waveDist / 0.24) * 0.22) : (0.03 + mosaic * 0.24);
          if (h1 > th) continue;
          var tw = 0.5 + 0.5 * Math.sin((normY * 9.5 + normX * 6.0) + h2 * Math.PI * 2);
          if (tw < 0.24) continue;
          var ci = Math.floor((h2 * lColors.length + Math.abs(normY) * 3) % lColors.length);
          var sz = cell * (h2 > 0.72 ? 0.92 : h2 > 0.35 ? 0.66 : 0.44);
          var off = (cell - sz) * 0.5;
          lCtx.globalAlpha = Math.min(0.92, (0.28 + tw * 0.64) * foilStrength * (inWave ? 1 : 0.78));
          lCtx.fillStyle = lColors[ci];
          lCtx.fillRect(gx * cell + off, gy * cell + off, sz, sz);
        }
      }
      lCtx.restore();
    }
    lCtx.save();
    lCtx.globalCompositeOperation = 'screen';
    var bC = (normY * 0.52 + normX * 0.24) * w;
    var bG = lCtx.createLinearGradient(bC - w * 0.18, 0, bC + w * 0.78, h * 0.92);
    bG.addColorStop(0, 'rgba(0,0,0,0)');
    bG.addColorStop(0.43, 'rgba(56,189,248,' + (0.42 * beam).toFixed(3) + ')');
    bG.addColorStop(0.47, 'rgba(192,132,252,' + (0.56 * beam).toFixed(3) + ')');
    bG.addColorStop(0.50, 'rgba(255,255,255,' + (0.88 * beam).toFixed(3) + ')');
    bG.addColorStop(0.535, 'rgba(253,224,71,' + (0.52 * beam).toFixed(3) + ')');
    bG.addColorStop(0.575, 'rgba(251,113,133,' + (0.38 * beam).toFixed(3) + ')');
    bG.addColorStop(0.64, 'rgba(0,0,0,0)');
    lCtx.fillStyle = bG;
    lCtx.fillRect(0, 0, w, h);
    lCtx.restore();
    var rStep = Math.max(3, Math.round(7 * s));
    var pShift = ((normY * 6 * s) % rStep + rStep) % rStep;
    for (var rxPos = -rStep + pShift; rxPos < w + rStep; rxPos += rStep) {
      lCtx.fillStyle = 'rgba(0,0,0,' + (0.22 * foilStrength).toFixed(3) + ')';
      lCtx.fillRect(rxPos, 0, Math.max(1, 1.5 * s), h);
      lCtx.fillStyle = 'rgba(255,255,255,' + (0.075 * foilStrength).toFixed(3) + ')';
      lCtx.fillRect(rxPos + Math.max(1, 1.5 * s), 0, Math.max(1, 1.4 * s), h);
    }
  }
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var autoSway = !reduced;
  var pointerActive = false;
  var targetRx = 0, targetRy = 0, curRx = 0, curRy = 0;
  var mx = 50, my = 50;

  function updateHint() {
    hint.textContent = (autoSway ? 'Auto-Sway ON' : 'Auto-Sway OFF') + ' · Move pointer to tilt · Click card to toggle';
    card.setAttribute('aria-pressed', autoSway ? 'true' : 'false');
  }
  updateHint();

  function applyPointer(clientX, clientY) {
    var rect = card.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    var nx = ((clientX - rect.left) / rect.width) * 2 - 1;
    var ny = ((clientY - rect.top) / rect.height) * 2 - 1;
    nx = Math.max(-1, Math.min(1, nx));
    ny = Math.max(-1, Math.min(1, ny));
    targetRy = nx * maxTilt;
    targetRx = -ny * maxTilt;
    mx = (nx * 0.5 + 0.5) * 100;
    my = (ny * 0.5 + 0.5) * 100;
  }

  card.addEventListener('pointerenter', function () { pointerActive = true; });
  card.addEventListener('pointermove', function (e) {
    pointerActive = true;
    applyPointer(e.clientX, e.clientY);
  });
  card.addEventListener('pointerleave', function () {
    pointerActive = false;
    targetRx = 0;
    targetRy = 0;
  });
  card.addEventListener('touchmove', function (e) {
    if (e.touches && e.touches[0]) {
      pointerActive = true;
      applyPointer(e.touches[0].clientX, e.touches[0].clientY);
    }
  }, { passive: true });
  card.addEventListener('touchend', function () {
    pointerActive = false;
    targetRx = 0;
    targetRy = 0;
  });
  card.addEventListener('click', function () {
    autoSway = !autoSway;
    updateHint();
  });
  card.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      autoSway = !autoSway;
      updateHint();
    }
  });

  function tick(now) {
    if (!pointerActive) {
      if (autoSway) {
        var t = now * 0.0011;
        targetRy = Math.sin(t) * (maxTilt * 0.72);
        targetRx = Math.sin(t * 2) * (maxTilt * 0.42);
        mx = 50 + (targetRy / maxTilt) * 38;
        my = 50 - (targetRx / maxTilt) * 34;
      } else {
        targetRx = 0;
        targetRy = 0;
        mx += (50 - mx) * 0.08;
        my += (50 - my) * 0.08;
      }
    }
    curRx += (targetRx - curRx) * 0.14;
    curRy += (targetRy - curRy) * 0.14;
    root.style.setProperty('--rx', curRx.toFixed(3) + 'deg');
    root.style.setProperty('--ry', curRy.toFixed(3) + 'deg');
    root.style.setProperty('--mx', mx.toFixed(2) + '%');
    root.style.setProperty('--my', my.toFixed(2) + '%');
    if (isLenticular) drawLenticular(curRx, curRy);
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
})();
</script>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const filename = `${sanitizeFilename(state.title)}-holo.html`;
  triggerDownload(blob, filename);
  return filename;
}
