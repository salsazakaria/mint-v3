/* ==========================================================================
   Mint — Dither engine
   --------------------------------------------------------------------------
   A tiny, dependency-free ordered-dither (Bayer 8x8) renderer. Two jobs:

   1. Animated dither canvases. A "scene" writes a brightness (0..1) per cell
      of a low-res grid; the engine thresholds it against the Bayer matrix and
      paints lit cells as pixels (upscaled crisp with image-rendering: pixelated).
      Only one scene is used now: `wave` (behind the GLB delivery card).

        <canvas data-dither="wave" data-cell="3" data-fps="24"></canvas>

      Options (data-attributes):
        data-dither   scene name (see SCENES)
        data-cell     CSS pixels per dither cell (default 3)
        data-color    lit-pixel colour (default #ffffff)
        data-accent   optional colour for the brightest cells
        data-fps      frame-rate cap (default 30)
        data-speed    time multiplier (default 1)
        data-static   render a single frame only

   2. Dissolve reveal. Any element with [data-dither-reveal="<cell px>"] is
      covered by a page-coloured veil that dissolves pixel by pixel when it
      scrolls into view (optional data-reveal-delay / data-reveal-duration, ms).

   Canvases pause off-screen; prefers-reduced-motion gives one still frame
   and skips the reveal.
   ========================================================================== */

(function () {
  'use strict';

  /* ---------- Bayer 8x8 threshold map, normalised to (0,1) ---------- */
  const B8 = [
     0, 32,  8, 40,  2, 34, 10, 42,
    48, 16, 56, 24, 50, 18, 58, 26,
    12, 44,  4, 36, 14, 46,  6, 38,
    60, 28, 52, 20, 62, 30, 54, 22,
     3, 35, 11, 43,  1, 33,  9, 41,
    51, 19, 59, 27, 49, 17, 57, 25,
    15, 47,  7, 39, 13, 45,  5, 37,
    63, 31, 55, 23, 61, 29, 53, 21,
  ].map((v) => (v + 0.5) / 64);

  const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- small math helpers ---------- */
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const smooth = (a, b, x) => {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  const hexToRgb = (hex) => {
    const h = hex.replace('#', '');
    const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };

  // Subtle "silk wave" field similar in spirit to Polar's grayscale photography.
  function waveValue(i, j, cols, rows, t, amp = 1) {
    const x = i / cols, y = j / rows;
    const f1 = Math.sin(x * 9 + Math.sin(y * 3.2 + t * 0.35) * 2.4 + t * 0.25);
    const f2 = Math.sin(x * 4.0 - y * 6.0 + Math.sin(x * 2.0 + t * 0.2) * 1.6 - t * 0.18);
    let v = 0.5 + 0.28 * f1 + 0.22 * f2;
    // diagonal light sweep
    v *= 0.35 + 0.65 * smooth(-0.2, 1.1, x * 0.9 + (1 - y) * 0.5);
    // contrast curve: keep the troughs black so only silky ridges catch light
    v = Math.pow(clamp(v, 0, 1), 2.6) * 1.6;
    return v * amp;
  }

  /* Scenes: (buf, cols, rows, t) => fill buf with brightness 0..1 per cell.
     To add one, write a function here and use data-dither="<name>". */
  const SCENES = {
    /* silk wave (behind the GLB delivery card) */
    wave(buf, cols, rows, t) {
      for (let j = 0; j < rows; j++)
        for (let i = 0; i < cols; i++) buf[j * cols + i] = waveValue(i, j, cols, rows, t, 0.62);
    },
  };

  /* ==========================================================================
     Renderer
     ========================================================================== */
  class DitherCanvas {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: true });
      this.scene = SCENES[canvas.dataset.dither];
      this.cell = parseFloat(canvas.dataset.cell || '3');
      // finer pixels on phones so small canvases keep enough detail
      if (window.innerWidth < 640) this.cell = Math.max(2, this.cell - 1);
      this.color = hexToRgb(canvas.dataset.color || '#ffffff');
      this.accent = canvas.dataset.accent ? hexToRgb(canvas.dataset.accent) : null;
      this.fps = parseFloat(canvas.dataset.fps || '30');
      this.static = canvas.hasAttribute('data-static') || REDUCED;
      this.speed = parseFloat(canvas.dataset.speed || '1');
      this.t0 = performance.now() - Math.random() * 4000;
      this.last = 0;
      this.visible = false;
      this.resize();
    }

    resize() {
      const r = this.canvas.getBoundingClientRect();
      const cols = Math.max(8, Math.floor(r.width / this.cell));
      const rows = Math.max(8, Math.floor(r.height / this.cell));
      if (cols === this.cols && rows === this.rows) return;
      this.cols = cols;
      this.rows = rows;
      this.canvas.width = cols;
      this.canvas.height = rows;
      this.buf = new Float32Array(cols * rows);
      this.img = this.ctx.createImageData(cols, rows);
      // pixel aspect correction (cells are square, so 1)
      this.aspectPx = 1;
      this.draw(performance.now(), true);
    }

    draw(now, force) {
      if (!this.scene) return;
      if (!force && now - this.last < 1000 / this.fps) return;
      this.last = now;
      const t = ((now - this.t0) / 1000) * this.speed;
      const { cols, rows, buf, img } = this;
      this.scene(buf, cols, rows, t, this.aspectPx);
      const d = img.data;
      const [r, g, b] = this.color;
      const acc = this.accent;
      for (let j = 0; j < rows; j++) {
        const by = (j & 7) << 3;
        for (let i = 0; i < cols; i++) {
          const k = j * cols + i;
          const v = buf[k];
          const p = k << 2;
          if (v > B8[by + (i & 7)]) {
            if (acc && v > 0.92) {
              d[p] = acc[0]; d[p + 1] = acc[1]; d[p + 2] = acc[2];
            } else {
              d[p] = r; d[p + 1] = g; d[p + 2] = b;
            }
            d[p + 3] = 255;
          } else {
            d[p + 3] = 0;
          }
        }
      }
      this.ctx.putImageData(img, 0, 0);
    }
  }

  /* ---------- one shared RAF loop for every canvas ---------- */
  const instances = [];
  function loop(now) {
    for (const inst of instances) if (inst.visible && !inst.static) inst.draw(now);
    requestAnimationFrame(loop);
  }

  function init(root = document) {
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const inst = e.target.__dither;
          if (!inst) continue;
          inst.visible = e.isIntersecting;
          if (e.isIntersecting) inst.draw(performance.now(), true);
        }
      },
      { rootMargin: '120px' }
    );
    root.querySelectorAll('canvas[data-dither]').forEach((c) => {
      if (c.__dither) return;
      const inst = new DitherCanvas(c);
      c.__dither = inst;
      instances.push(inst);
      io.observe(c);
    });
    const ro = new ResizeObserver((entries) => {
      for (const e of entries) e.target.__dither && e.target.__dither.resize();
    });
    instances.forEach((i) => ro.observe(i.canvas));
  }

  /* ==========================================================================
     Dither dissolve reveal
     Any element with [data-dither-reveal] gets a canvas overlay painted in the
     page background colour; when it scrolls into view the Bayer threshold
     sweeps from 0 → 1, dissolving the overlay pixel by pixel.
     ========================================================================== */
  function initReveal(root = document) {
    const els = root.querySelectorAll('[data-dither-reveal]');
    if (!els.length) return;
    const bg = getComputedStyle(document.documentElement).getPropertyValue('--color-ink').trim() || '#000';
    const [r, g, b] = hexToRgb(bg.startsWith('#') ? bg : '#000000');

    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          io.unobserve(e.target);
          run(e.target);
        }
      },
      { threshold: 0.2 }
    );

    els.forEach((el) => {
      if (REDUCED) return;
      const c = document.createElement('canvas');
      c.className = 'dither-veil';
      el.appendChild(c);
      const cell = parseFloat(el.dataset.ditherReveal || '6');
      const rect = el.getBoundingClientRect();
      c.width = Math.max(4, Math.ceil(rect.width / cell));
      c.height = Math.max(4, Math.ceil(rect.height / cell));
      const ctx = c.getContext('2d');
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(0, 0, c.width, c.height);
      el.__veil = { c, ctx };
      io.observe(el);
    });

    function run(el) {
      const v = el.__veil;
      if (!v) return;
      const { c, ctx } = v;
      const W = c.width, H = c.height;
      const img = ctx.createImageData(W, H);
      const d = img.data;
      const dur = parseFloat(el.dataset.revealDuration || '900');
      const delay = parseFloat(el.dataset.revealDelay || '0');
      const start = performance.now() + delay;
      function frame(now) {
        const p = clamp((now - start) / dur, 0, 1);
        // diagonal sweep + bayer threshold
        for (let j = 0; j < H; j++) {
          for (let i = 0; i < W; i++) {
            const k = (j * W + i) << 2;
            const sweep = (i / W) * 0.35 + (j / H) * 0.25;
            const th = B8[((j & 7) << 3) + (i & 7)] * 0.4 + sweep;
            const on = th > p * 1.6 - 0.2;
            d[k] = r; d[k + 1] = g; d[k + 2] = b; d[k + 3] = on ? 255 : 0;
          }
        }
        ctx.putImageData(img, 0, 0);
        if (p < 1) requestAnimationFrame(frame);
        else c.remove();
      }
      requestAnimationFrame(frame);
    }
  }

  window.MintDither = { init, initReveal, SCENES };

  document.addEventListener('DOMContentLoaded', () => {
    init();
    initReveal();
    requestAnimationFrame(loop);
  });
})();
