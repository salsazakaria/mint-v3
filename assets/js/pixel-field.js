/* ==========================================================================
   Mint — cursor-reactive pixel field
   --------------------------------------------------------------------------
   Ported from the mint.gg v2 hero (mint-v2/js/hero-animation.js) and made
   reusable: any element with [data-pixel-field] gets its own field.

   A grid of dim square "pixels" lights up in white / Mint red around the
   cursor and leaves a fading trail. With no cursor over it (or on touch
   devices) it runs a slow ambient shimmer. Pauses off-screen and in hidden
   tabs; prefers-reduced-motion draws the idle grid only.

   Optional attributes:
     data-radius    cursor influence radius in px (default 170)
     data-red       share of cells that glow in the accent colour, 0..1 (default 0.28)
     data-accent    accent colour as "r,g,b" (default Mint red 242,65,46)
     data-cell      grid size in px (default 14, 12 on phones)
     data-strength  overall brightness, 0..1 (default 1); lower = subtler
   The footer uses small cells, a grey accent and low strength (B&W, subtle).
   ========================================================================== */
(() => {
  'use strict';

  const WHITE = [255, 255, 255];
  const RED = [242, 65, 46]; // #f2412e
  const DECAY = 0.955; // trail fade per frame

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia('(pointer: fine)').matches;

  // Deterministic per-cell hash so colours don't flicker
  const hash = (i) => {
    let x = (i * 2654435761) >>> 0;
    x ^= x >>> 15; x = Math.imul(x, 2246822519) >>> 0; x ^= x >>> 13;
    return (x >>> 0) / 4294967295;
  };

  function field(root) {
    const RADIUS = parseFloat(root.dataset.radius || '170');
    const RED_SHARE = parseFloat(root.dataset.red || '0.28');
    const ACCENT = root.dataset.accent ? root.dataset.accent.split(',').map(Number) : RED;
    const CELL = root.dataset.cell ? parseFloat(root.dataset.cell) : 0;
    const STRENGTH = parseFloat(root.dataset.strength || '1');

    const canvas = document.createElement('canvas');
    canvas.style.cssText = 'display:block;width:100%;height:100%';
    root.appendChild(canvas);
    const ctx = canvas.getContext('2d');

    let w = 0, h = 0, dpr = 1, cell = 14, cols = 0, rows = 0;
    let energy, tint, dotLayer;
    let running = false, visible = false, raf = 0;
    const pointer = { x: -9999, y: -9999, sx: -9999, sy: -9999, active: false };

    function resize() {
      const rect = root.getBoundingClientRect();
      w = Math.max(1, Math.round(rect.width));
      h = Math.max(1, Math.round(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      cell = CELL || (w < 768 ? 12 : 14);
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      cols = Math.ceil(w / cell) + 1;
      rows = Math.ceil(h / cell) + 1;
      energy = new Float32Array(cols * rows);
      tint = new Uint8Array(cols * rows);
      for (let i = 0; i < tint.length; i++) tint[i] = hash(i + 7) < RED_SHARE ? 1 : 0;

      // idle dot grid, drawn once
      dotLayer = document.createElement('canvas');
      dotLayer.width = canvas.width;
      dotLayer.height = canvas.height;
      const d = dotLayer.getContext('2d');
      d.scale(dpr, dpr);
      d.fillStyle = `rgba(255,255,255,${(0.07 * Math.max(0.55, STRENGTH)).toFixed(3)})`;
      const s = cell < 10 ? 1 : 2;
      for (let y = 0; y < rows; y++)
        for (let x = 0; x < cols; x++)
          d.fillRect(x * cell + (cell - s) / 2, y * cell + (cell - s) / 2, s, s);

      draw();
    }

    function update(t) {
      // smooth the cursor so the trail glides
      pointer.sx += (pointer.x - pointer.sx) * 0.18;
      pointer.sy += (pointer.y - pointer.sy) * 0.18;

      const r2 = RADIUS * RADIUS;
      const ambient = !pointer.active;
      const time = t * 0.00035;

      for (let y = 0; y < rows; y++) {
        const cy = y * cell + cell / 2;
        for (let x = 0; x < cols; x++) {
          const i = y * cols + x;
          const cx = x * cell + cell / 2;
          let e = energy[i] * DECAY;

          if (pointer.active) {
            const dx = cx - pointer.sx, dy = cy - pointer.sy;
            const dist2 = dx * dx + dy * dy;
            if (dist2 < r2) {
              const f = 1 - Math.sqrt(dist2) / RADIUS;
              // sparse, pixelated falloff: some cells near the edge stay off
              const jitter = hash(i) * 0.5;
              const v = f * f * (1.25 - jitter);
              if (v > e) e = v;
            }
          }

          if (ambient) {
            // two slow drifting waves give a gentle shimmer
            const n = Math.sin(cx * 0.012 + time * 3) * Math.cos(cy * 0.016 - time * 2)
                    + Math.sin((cx + cy) * 0.006 + time * 1.4);
            const v = Math.max(0, n - 1.15) * 0.6 * (hash(i + 3) > 0.45 ? 1 : 0);
            if (v > e) e = v;
          }

          energy[i] = e < 0.004 ? 0 : e;
        }
      }
    }

    function draw() {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (dotLayer) ctx.drawImage(dotLayer, 0, 0);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (!energy) return;
      for (let i = 0; i < energy.length; i++) {
        const e = energy[i];
        if (!e) continue;
        const x = (i % cols) * cell, y = ((i / cols) | 0) * cell;
        const level = Math.min(1, e);
        // quantise size so it reads as pixels, not blobs
        const min = cell < 10 ? 1 : 2;
        const size = Math.max(min, Math.round((min + level * (cell - 2 * min)) / min) * min);
        const [r, g, b] = tint[i] && level > 0.35 ? ACCENT : WHITE;
        ctx.fillStyle = `rgba(${r},${g},${b},${((0.08 + level * 0.82) * STRENGTH).toFixed(3)})`;
        ctx.fillRect(x + (cell - size) / 2, y + (cell - size) / 2, size, size);
      }
    }

    function frame(t) {
      update(t);
      draw();
      raf = requestAnimationFrame(frame);
    }
    function start() {
      if (running || reduceMotion || !visible || document.hidden) return;
      running = true;
      raf = requestAnimationFrame(frame);
    }
    function stop() {
      running = false;
      cancelAnimationFrame(raf);
    }

    // the field sits behind content, so track the pointer on window
    window.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' && finePointer) return;
      const rect = root.getBoundingClientRect();
      const x = e.clientX - rect.left, y = e.clientY - rect.top;
      const inside = x >= 0 && y >= 0 && x <= rect.width && y <= rect.height;
      if (inside && !pointer.active) { pointer.sx = x; pointer.sy = y; }
      pointer.x = x; pointer.y = y; pointer.active = inside;
    }, { passive: true });
    document.addEventListener('pointerleave', () => { pointer.active = false; });
    window.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') pointer.active = false; });

    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      visible ? start() : stop();
    }).observe(root);
    document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));

    let resizeTimer;
    new ResizeObserver(() => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(resize, 120);
    }).observe(root);

    resize();
  }

  const boot = () => document.querySelectorAll('[data-pixel-field]').forEach(field);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
