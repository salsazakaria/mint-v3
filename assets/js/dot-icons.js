/* ==========================================================================
   Mint — feature-card icons, drawn in the ring-field style
   --------------------------------------------------------------------------
   Same visual language as the cursor ring behind "Connect to your [agent]":
   every point of a shape is a small dash pointing away from the icon's centre,
   coloured by angle (white -> Mint red -> warm orange) with a soft shimmer.
     'w' points = the subject (full strength, every grid cell)
     'g' points = guides / hidden edges (dim, every other cell)

   Motion is slow and minimal: dashes breathe a fraction of a pixel, the
   colour sweep drifts, and each icon has one small idea of its own
   (cube's hidden edges pulse, set bobs, road flows, highlight orbits,
   playhead travels). Paused off-screen; reduced motion = one still frame.

   Usage:  <div data-dot-icon="models"></div>
   Icons:  models · packs · worlds · materials · media
   Grid:   64 x 44 cells. Icon functions receive (c, t) — t is seconds.
   ========================================================================== */
(() => {
  'use strict';

  const W = 64, H = 44;
  const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ring-field palette, swept around each icon by angle
  const PALETTE = [[255, 255, 255], [242, 65, 46], [255, 138, 76], [255, 255, 255]];
  const lerp = (a, b, k) => a + (b - a) * k;
  function paletteAt(v) {
    const n = PALETTE.length - 1, f = (((v % 1) + 1) % 1) * n, i = Math.floor(f), k = f - i;
    const a = PALETTE[i], b = PALETTE[Math.min(i + 1, n)];
    return [lerp(a[0], b[0], k) | 0, lerp(a[1], b[1], k) | 0, lerp(a[2], b[2], k) | 0];
  }
  const hash = (i) => { let x = (i * 2654435761) >>> 0; x ^= x >>> 15; x = Math.imul(x, 2246822519) >>> 0; x ^= x >>> 13; return (x >>> 0) / 4294967295; };

  function canvas() {
    const cells = new Map();          // "x,y" -> 'w' | 'g'  (white wins)
    const put = (x, y, tone) => {
      x = Math.round(x); y = Math.round(y);
      if (x < 0 || y < 0 || x >= W || y >= H) return;
      const k = x + ',' + y;
      if (tone === 'w' || !cells.has(k)) cells.set(k, tone);
    };
    // grey strokes keep every other dot so they read as dotted guides
    const path = (pts, tone) => {
      const seen = new Set(); let i = 0;
      for (const [x, y] of pts) {
        const k = Math.round(x) + ',' + Math.round(y);
        if (seen.has(k)) continue;
        seen.add(k);
        if (tone === 'w' || i % 2 === 0) put(x, y, tone);   // 'g' and 'g2' are dotted
        i++;
      }
    };
    const line = (x0, y0, x1, y1, tone = 'w') => {
      const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) || 1, pts = [];
      for (let i = 0; i <= n; i++) pts.push([x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n]);
      path(pts, tone);
    };
    const poly = (pts, tone = 'w', closed = false) => {
      for (let i = 0; i < pts.length - (closed ? 0 : 1); i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length];
        line(a[0], a[1], b[0], b[1], tone);
      }
    };
    const rect = (x, y, w, h, tone = 'w') => poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], tone, true);
    const fill = (x, y, w, h, tone = 'w') => { for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) put(x + i, y + j, tone); };
    const circle = (cx, cy, r, tone = 'w', a0 = 0, a1 = Math.PI * 2) => {
      const n = Math.ceil(Math.abs(a1 - a0) * r * 1.6), pts = [];
      for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
      path(pts, tone);
    };
    const ellipse = (cx, cy, rx, ry, tone = 'w', a0 = 0, a1 = Math.PI * 2) => {
      const n = Math.ceil(Math.abs(a1 - a0) * Math.max(rx, ry) * 1.6), pts = [];
      for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]); }
      path(pts, tone);
    };
    // cubic bezier
    const curve = (p0, p1, p2, p3, tone = 'w') => {
      const pts = [];
      for (let i = 0; i <= 80; i++) {
        const t = i / 80, u = 1 - t;
        pts.push([
          u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
          u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1],
        ]);
      }
      path(pts, tone);
    };
    return { cells, put, line, poly, rect, fill, circle, ellipse, curve };
  }

  const ICONS = {
    /* 3D Models: isometric wireframe cube. Hidden edges slowly pulse. */
    models(c, t) {
      const cx = 32, top = 5, w = 16, h = 9, d = 17;
      const T = [cx, top], L = [cx - w, top + h], R = [cx + w, top + h], C = [cx, top + 2 * h];
      const L2 = [L[0], L[1] + d], R2 = [R[0], R[1] + d], B = [cx, C[1] + d];
      c.poly([T, R, C, L], 'w', true);
      c.line(...L, ...L2); c.line(...R, ...R2); c.line(...C, ...B);
      c.line(...L2, ...B); c.line(...R2, ...B);
      const hid = 0.5 + 0.5 * Math.sin(t * 0.7) > 0.5 ? 'g' : 'g2';      // two grey levels
      c.line(cx, C[1] + d - 2 * h, cx, top + 2, hid);
      c.line(cx, C[1] + d - 2 * h, L2[0] + 1, L2[1] - 1, hid);
      c.line(cx, C[1] + d - 2 * h, R2[0] - 1, R2[1] - 1, hid);
      c.fill(cx - 1, top - 1, 2, 2);
    },

    /* 3D Asset Packs: sphere · cube · sphere on one ground. The set bobs gently. */
    packs(c, t) {
      c.line(4, 37, 60, 37, 'g');
      const bob = (k) => Math.round(Math.sin(t * 0.8 + k) * 0.9);
      const cx = 32, t0 = 18 + Math.min(0, bob(0)), w = 8, h = 4.5, d = 9;
      const T = [cx, t0], L = [cx - w, t0 + h], R = [cx + w, t0 + h], C = [cx, t0 + 2 * h];
      c.poly([T, R, C, L], 'w', true);
      c.line(...L, L[0], L[1] + d); c.line(...R, R[0], R[1] + d); c.line(...C, cx, C[1] + d);
      c.line(L[0], L[1] + d, cx, C[1] + d); c.line(R[0], R[1] + d, cx, C[1] + d);
      [[12, 1.7], [52, 3.4]].forEach(([sx, ph]) => {
        const sy = 30 + Math.min(0, bob(ph));
        c.circle(sx, sy, 6);
        c.ellipse(sx, sy, 6, 2, 'g', 0, Math.PI);
      });
      c.line(8, 9, 56, 9, 'g'); c.line(8, 9, 8, 13, 'g'); c.line(56, 9, 56, 13, 'g');
      c.fill(cx - 1, 8, 2, 2);
    },

    /* 3D Worlds: one-point road. The grid rows and centre line flow toward you. */
    worlds(c, t) {
      const vx = 32, vy = 13;
      c.line(2, vy, 62, vy);
      for (const o of [-62, -40, -22, 22, 40, 62]) c.line(vx, vy, vx + o, 43, 'g');
      // rows move from the horizon to the viewer, spacing grows with distance
      const phase = (t * 0.12) % 1;
      for (let k = 0; k < 4; k++) {
        const z = (k + phase) / 4;                                   // 0 far .. 1 near
        const yy = vy + 2 + Math.pow(z, 1.8) * 30;
        if (yy < 43) c.line(2, yy, 62, yy, 'g');
      }
      c.line(vx - 1, vy + 1, vx - 10, 43);
      c.line(vx + 1, vy + 1, vx + 10, 43);
      // dashed centre line, flowing
      for (let k = 0; k < 6; k++) {
        const z = (k + phase * 2) / 6 % 1;
        const y0 = vy + 3 + Math.pow(z, 1.6) * 28, len = 1 + z * 3;
        c.line(vx, y0, vx, Math.min(43, y0 + len));
      }
      c.fill(vx - 1, vy - 1, 2, 2);
    },

    /* Materials: shaded sphere + swatches. The highlight slowly orbits. */
    materials(c, t) {
      const cx = 23, cy = 22, r = 13;
      c.circle(cx, cy, r);
      const la = Math.PI * 1.25 + Math.sin(t * 0.35) * 0.35;           // light angle
      const lx = Math.cos(la), ly = Math.sin(la);
      for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) {
        const dx = x - cx, dy = y - cy, d2 = dx * dx + dy * dy;
        if (d2 >= (r - 1.5) * (r - 1.5)) continue;
        const shade = -(dx * lx + dy * ly) / r;                       // 1 = far from the light
        if (shade > 0.35 && x % 2 === 0 && y % 2 === 0) c.put(x, y, 'g');
        if (shade > 0.95 && (x + y) % 2 === 1 && x % 2 === 1) c.put(x, y, 'g');
      }
      c.circle(cx, cy, r - 4, 'w', la - 0.13 * Math.PI, la + 0.13 * Math.PI);
      c.fill(46, 9, 7, 7);
      c.rect(46, 19, 7, 7);
      c.rect(46, 29, 7, 7, 'g');
      c.line(40, 12, 44, 12, 'g'); c.line(40, 22, 44, 22, 'g'); c.line(40, 32, 44, 32, 'g');
    },

    /* Image, Audio, Video: waveform + playhead + frames. The playhead travels. */
    media(c, t) {
      c.line(4, 22, 60, 22, 'g');
      const hs = [2, 4, 7, 5, 10, 13, 9, 6, 11, 14, 8, 5, 9, 6, 3, 5, 2];
      const px = 8 + ((t * 2.2) % 49);                                // playhead x, slow
      hs.forEach((h, i) => {
        const x = 8 + i * 3, a = h / 1.4;
        c.line(x, 22 - a, x, 22 + a, x <= px ? 'w' : 'g');            // played = bright, ahead = dim
      });
      c.line(px, 6, px, 38);
      c.fill(px - 1, 4, 2, 2);
      const active = Math.min(3, Math.floor((px - 6) / 12));
      [6, 18, 30, 42].forEach((x, i) => c.rect(x, 35, 9, 6, i === active ? 'w' : 'g'));
    },
  };

  /* ---------- renderer: every point becomes a radial dash ---------- */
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

    const size = () => {
      const r = el.getBoundingClientRect();
      wpx = Math.max(1, r.width); hpx = wpx * H / W;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      cvs.width = Math.round(wpx * dpr); cvs.height = Math.round(hpx * dpr);
      cvs.style.width = wpx + 'px'; cvs.style.height = hpx + 'px';
    };

    const frame = (now) => {
      const t = (now - t0) / 1000;
      hover += (hoverT - hover) * 0.08;
      const c = canvas();
      draw(c, REDUCED ? 0 : t);
      const s = wpx / W;                                   // px per grid cell
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, cvs.width, cvs.height);
      const cx = W / 2, cy = H / 2;
      c.cells.forEach((tone, k) => {
        const comma = k.indexOf(',');
        const gx = +k.slice(0, comma), gy = +k.slice(comma + 1);
        let dx = gx - cx, dy = gy - cy; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
        const id = gx * 131 + gy * 977;
        const sh = 0.5 + 0.5 * Math.sin(t * 0.9 + hash(id) * 6.28);            // slow shimmer
        const breathe = Math.sin(t * 0.6 + hash(id + 7) * 6.28) * 0.12 * s;  // fraction of a px
        const x = (gx + 0.5) * s + dx * breathe, y = (gy + 0.5) * s + dy * breathe;
        const strong = tone === 'w';
        const len = s * (strong ? 0.95 : 0.7), wid = Math.max(1, s * (strong ? 0.34 : 0.28));
        const ang = Math.atan2(dy, dx) / (Math.PI * 2) + 0.5;
        const [r, g, b] = paletteAt(ang + t * 0.02 + (hash(id + 3) - 0.5) * 0.06);
        const base = strong ? 0.78 : tone === 'g2' ? 0.4 : 0.26;
        const a = Math.min(1, base * (0.8 + 0.2 * sh) + (strong ? 0 : hover * 0.18));
        ctx.setTransform(dx * dpr, dy * dpr, -dy * dpr, dx * dpr, x * dpr, y * dpr);
        ctx.fillStyle = `rgba(${r},${g},${b},${a.toFixed(3)})`;
        ctx.fillRect(-len / 2, -wid / 2, len, wid);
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
  window.MintDotIcons = { ICONS };
})();
