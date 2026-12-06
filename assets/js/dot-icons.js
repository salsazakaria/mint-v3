/* ==========================================================================
   Mint — feature-card icons in square pixels
   --------------------------------------------------------------------------
   Pixel rules (from the design reference):
     1. Straight lines (horizontal / vertical): square pixels with a gap
        between them, alternating LIGHT and GREY.
     2. 45° diagonals: square pixels that touch corner to corner (a stair),
        alternating LIGHT and GREY.
   Guides (ground lines, grids, hidden edges) use grey pixels only, every
   other position. Every icon is mirror-symmetric about its centre line
   (Materials keeps its sphere + swatches layout).

   Motion is slow and minimal: a faint shimmer on every pixel plus one small
   idea per icon (hidden edges pulse, set bobs, road flows, light swings,
   playhead travels). Paused off-screen; reduced motion = one still frame.

   Usage:  <div data-dot-icon="models"></div>
   Icons:  models · packs · worlds · materials · media
   Grid:   64 x 44 cells, centre line x = 32. Icon functions get (c, t).
   ========================================================================== */
(() => {
  'use strict';

  const W = 64, H = 44;
  const PX = 0.72;                       // pixel size as a share of one cell (gap = 0.28)
  const LIGHT = [217, 217, 217];         // #d9d9d9
  const GREY = [100, 100, 100];          // #646464
  const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hash = (i) => { let x = (i * 2654435761) >>> 0; x ^= x >>> 15; x = Math.imul(x, 2246822519) >>> 0; x ^= x >>> 13; return (x >>> 0) / 4294967295; };

  /* ---------- drawing core ---------- */
  function canvas() {
    // key -> { x, y, tone }  tone: 'L' light, 'D' grey (subject line), 'G' guide grey, 'F' fading guide
    const px = new Map();
    const put = (x, y, tone) => {
      const k = x.toFixed(2) + ',' + y.toFixed(2);
      const prev = px.get(k);
      if (!prev || ((prev.tone === 'G' || prev.tone === 'F') && tone !== 'G' && tone !== 'F')) px.set(k, { x, y, tone });
    };
    const parity = (x, y) => ((Math.round(x) + Math.round(y)) % 2 === 0 ? 'L' : 'D');

    // straight or 45° segment. kind: 's' subject (alternating) | 'g' guide (grey, sparse)
    const seg = (x0, y0, x1, y1, kind = 's') => {
      const dx = x1 - x0, dy = y1 - y0, adx = Math.abs(dx), ady = Math.abs(dy);
      if (adx > 0 && Math.abs(adx - ady) < 1e-6) {
        // rule 2: 45° — corner-touching stair, step = pixel size
        const n = Math.floor(adx / PX + 1e-6), sx = Math.sign(dx) * PX, sy = Math.sign(dy) * PX;
        for (let i = 0; i <= n; i++) {
          if (kind === 'g' || kind === 'h') { if (i % 2 === 0) put(x0 + sx * i, y0 + sy * i, kind === 'h' ? 'F' : 'G'); }
          else put(x0 + sx * i, y0 + sy * i, i % 2 === 0 ? 'L' : 'D');
        }
        return;
      }
      // rule 1 (and any other slope): one pixel per grid cell, with gaps
      const n = Math.max(adx, ady);
      const seen = new Set();
      for (let i = 0; i <= n; i++) {
        const x = Math.round(x0 + dx * i / (n || 1)), y = Math.round(y0 + dy * i / (n || 1));
        const k = x + ',' + y; if (seen.has(k)) continue; seen.add(k);
        if (kind === 'g' || kind === 'h') { if ((x + y) % 2 === 0) put(x, y, kind === 'h' ? 'F' : 'G'); }
        else put(x, y, parity(x, y));
      }
    };
    const circle = (cx, cy, r, kind = 's', a0 = 0, a1 = Math.PI * 2) => {
      const n = Math.ceil(Math.abs(a1 - a0) * r * 2), seen = new Set();
      for (let i = 0; i <= n; i++) {
        const a = a0 + (a1 - a0) * i / n;
        const x = Math.round(cx + Math.cos(a) * r), y = Math.round(cy + Math.sin(a) * r);
        const k = x + ',' + y; if (seen.has(k)) continue; seen.add(k);
        if (kind === 'g') { if ((x + y) % 2 === 0) put(x, y, 'G'); }
        else put(x, y, parity(x, y));
      }
    };
    const rect = (x, y, w, h, kind = 's') => { seg(x, y, x + w, y, kind); seg(x + w, y, x + w, y + h, kind); seg(x, y + h, x + w, y + h, kind); seg(x, y, x, y + h, kind); };
    const block = (x, y, w, h, tone = 'L') => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) put(x + i, y + j, tone); };
    const dot = (x, y, tone) => put(x, y, tone);
    return { px, seg, circle, rect, block, dot };
  }

  /* ---------- icons (mirror-symmetric about x = 32) ---------- */
  const ICONS = {
    /* 3D Models — a cube built only from verticals and 45° edges.
       Hidden back edges are guides and slowly fade in and out. */
    models(c, t) {
      const x = 32, w = 12, top = 4, d = 12;
      const T = [x, top], L = [x - w, top + w], R = [x + w, top + w], C = [x, top + 2 * w];
      c.seg(...T, ...L); c.seg(...T, ...R);                       // top face, mirrored pairs
      c.seg(...L, ...C); c.seg(...R, ...C);
      c.seg(L[0], L[1], L[0], L[1] + d); c.seg(R[0], R[1], R[0], R[1] + d); c.seg(C[0], C[1], C[0], C[1] + d);
      c.seg(L[0], L[1] + d, C[0], C[1] + d); c.seg(R[0], R[1] + d, C[0], C[1] + d);
      const Hd = [x, top + d];                                    // hidden corner under the top vertex
      c.seg(...Hd, x, top + 2, 'h');                              // 'h' = guide that slowly fades in and out
      c.seg(...Hd, L[0], L[1] + d, 'h'); c.seg(...Hd, R[0], R[1] + d, 'h');
    },

    /* 3D Asset Packs — sphere · cube · sphere on one ground, grouped.
       Each lifts by one pixel now and then, slightly out of step. */
    packs(c, t) {
      c.seg(4, 38, 60, 38, 'g');                                  // ground
      const lift = (ph) => (Math.sin(t * 0.7 + ph) > 0.4 ? -1 : 0);
      const x = 32, w = 7, d = 7, top = 38 - 2 * w - d - 1 + lift(0);
      const T = [x, top], L = [x - w, top + w], R = [x + w, top + w], C = [x, top + 2 * w];
      c.seg(...T, ...L); c.seg(...T, ...R); c.seg(...L, ...C); c.seg(...R, ...C);
      c.seg(L[0], L[1], L[0], L[1] + d); c.seg(R[0], R[1], R[0], R[1] + d); c.seg(C[0], C[1], C[0], C[1] + d);
      c.seg(L[0], L[1] + d, C[0], C[1] + d); c.seg(R[0], R[1] + d, C[0], C[1] + d);
      c.circle(12, 31 + lift(1.6), 6);                            // spheres, mirrored
      c.circle(52, 31 + lift(1.6), 6);
      c.seg(10, 8, 54, 8, 'g'); c.seg(10, 8, 10, 12, 'g'); c.seg(54, 8, 54, 12, 'g');   // bracket
    },

    /* 3D Worlds — one-point perspective: horizon, two 45° road edges,
       grid rows and centre dashes flowing slowly toward the viewer. */
    worlds(c, t) {
      const vx = 32, vy = 12;
      c.seg(2, vy, 62, vy);                                       // horizon
      c.seg(vx, vy, vx - 30, vy + 30);                            // road edges (45°)
      c.seg(vx, vy, vx + 30, vy + 30);
      const phase = (t * 0.1) % 1;
      for (let k = 0; k < 4; k++) {
        const z = (k + phase) / 4, yy = Math.round(vy + 3 + Math.pow(z, 1.7) * 28);
        if (yy < 43) c.seg(2, yy, 62, yy, 'g');
      }
      for (let k = 0; k < 5; k++) {
        const z = ((k + phase * 2) / 5) % 1;
        const y0 = Math.round(vy + 3 + Math.pow(z, 1.5) * 27), len = 1 + Math.round(z * 3);
        if (y0 + len <= 43) c.seg(vx, y0, vx, y0 + len);
      }
    },

    /* Materials — a shaded sphere with three swatches. The light slowly swings. */
    materials(c, t) {
      const cx = 23, cy = 22, r = 13;
      c.circle(cx, cy, r);
      const la = Math.PI * 1.25 + Math.sin(t * 0.3) * 0.35, lx = Math.cos(la), ly = Math.sin(la);
      for (let y = cy - r + 2; y <= cy + r - 2; y++) for (let x = cx - r + 2; x <= cx + r - 2; x++) {
        const dx = x - cx, dy = y - cy;
        if (dx * dx + dy * dy >= (r - 2) * (r - 2)) continue;
        const shade = -(dx * lx + dy * ly) / r;
        if (shade > 0.3 && x % 2 === 0 && y % 2 === 0) c.dot(x, y, 'G');
        if (shade > 0.8 && x % 2 === 1 && y % 2 === 1) c.dot(x, y, 'G');
      }
      c.circle(cx, cy, r - 4, 's', la - 0.14 * Math.PI, la + 0.14 * Math.PI);   // highlight
      c.block(46, 9, 7, 7, 'L');
      c.rect(46, 19, 6, 6);
      c.rect(46, 29, 6, 6, 'g');
      c.seg(40, 12, 44, 12, 'g'); c.seg(40, 22, 44, 22, 'g'); c.seg(40, 32, 44, 32, 'g');
    },

    /* Image, Audio, Video — mirrored waveform, travelling playhead, frames. */
    media(c, t) {
      c.seg(4, 22, 60, 22, 'g');
      const hs = [2, 4, 6, 9, 12, 8, 5, 10, 13, 10, 5, 8, 12, 9, 6, 4, 2];
      const ph = 8 + Math.round((t * 2) % 48);
      hs.forEach((h, i) => {
        const x = 8 + i * 3, a = Math.round(h / 1.5);
        c.seg(x, 22 - a, x, 22 + a, x <= ph ? 's' : 'g');
      });
      c.seg(ph, 5, ph, 39);
      c.block(ph - 1, 3, 3, 2, 'L');
      const active = Math.max(0, Math.min(3, Math.floor((ph - 4) / 14)));
      [5, 19, 33, 47].forEach((x, i) => c.rect(x, 34, 11, 6, i === active ? 's' : 'g'));
    },
  };

  /* ---------- renderer ---------- */
  function mount(el) {
    const draw = ICONS[el.dataset.dotIcon];
    if (!draw) return;
    const cvs = document.createElement('canvas');
    cvs.className = 'dot-icon';
    el.appendChild(cvs);
    const ctx = cvs.getContext('2d');
    const card = el.closest('.kind-card');
    let wpx = 0, hpx = 0, dpr = 1, visible = false, raf = 0, hover = 0, hoverT = 0;
    const t0 = performance.now() - hash(el.dataset.dotIcon.length * 31) * 9000;
    const COLS = W + 1;                                             // so the centre line x=32 lands mid-canvas

    const size = () => {
      const r = el.getBoundingClientRect();
      wpx = Math.max(1, r.width); hpx = wpx * H / COLS;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      cvs.width = Math.round(wpx * dpr); cvs.height = Math.round(hpx * dpr);
      cvs.style.width = wpx + 'px'; cvs.style.height = hpx + 'px';
    };

    const frame = (now) => {
      const t = REDUCED ? 0 : (now - t0) / 1000;
      hover += (hoverT - hover) * 0.08;
      const c = canvas();
      draw(c, t);
      const cell = (wpx / COLS) * dpr, sz = cell * PX;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, cvs.width, cvs.height);
      c.px.forEach((p) => {
        const id = Math.round(p.x * 7) * 131 + Math.round(p.y * 7) * 977;
        const sh = 0.5 + 0.5 * Math.sin(t * 0.8 + hash(id) * 6.28);      // slow shimmer
        let col, a;
        if (p.tone === 'L') { col = LIGHT; a = 0.88 + 0.12 * sh; }
        else if (p.tone === 'D') { col = GREY; a = 0.9 + 0.1 * sh; }
        else if (p.tone === 'F') { col = GREY; a = (0.15 + 0.55 * (0.5 + 0.5 * Math.sin(t * 0.6))) + hover * 0.2; }  // fading guide
        else { col = GREY; a = 0.55 + 0.15 * sh + hover * 0.3; }       // guides brighten on hover
        ctx.fillStyle = `rgba(${col[0]},${col[1]},${col[2]},${Math.min(1, a).toFixed(3)})`;
        const x = (p.x + 0.5) * cell - sz / 2, y = (p.y + 0.5) * cell - sz / 2;
        ctx.fillRect(x, y, sz, sz);
      });
      if (visible && !REDUCED) raf = requestAnimationFrame(frame);
    };

    size();
    frame(performance.now());
    new ResizeObserver(() => { size(); frame(performance.now()); }).observe(el);
    new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      cancelAnimationFrame(raf);
      if (visible && !REDUCED) raf = requestAnimationFrame(frame);
    }, { rootMargin: '100px' }).observe(el);
    if (card) {
      card.addEventListener('mouseenter', () => (hoverT = 1));
      card.addEventListener('mouseleave', () => (hoverT = 0));
    }
  }

  const boot = () => document.querySelectorAll('[data-dot-icon]').forEach(mount);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
  window.MintDotIcons = { ICONS, mount };   // mount(el): start an icon added after load (dashboard)
})();
