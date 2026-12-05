/* ==========================================================================
   Mint — square-dot line icons
   --------------------------------------------------------------------------
   Polar-style minimal diagrams, drawn entirely from square dots on a grid:
     white dots  = the subject (solid strokes, every grid cell)
     grey dots   = guides, hidden edges, ground lines (every other cell)
   Rendered as crisp SVG <rect>s.

   Usage:  <div data-dot-icon="models"></div>
   Icons:  models · packs · worlds · materials · media

   Grid is 64 x 44 cells. To add an icon, write a function that calls the
   drawing helpers below (line, rect, fill, circle, curve) and add it to ICONS.
   ========================================================================== */
(() => {
  'use strict';

  const W = 64, H = 44;
  const WHITE = '#e8e8e8', GREY = '#5f5f5f';
  const DOT_W = 0.62, DOT_G = 0.52;   // dot size as a share of one cell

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
        if (tone === 'w' || i % 2 === 0) put(x, y, tone);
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
    /* 3D Models: a true isometric wireframe cube, mirrored on the centre line.
       Visible edges white; hidden edges grey; marker on the top vertex. */
    models(c) {
      const cx = 32, top = 5, w = 16, h = 9, d = 17;            // half-width, iso rise, edge height
      const T = [cx, top], L = [cx - w, top + h], R = [cx + w, top + h], C = [cx, top + 2 * h];
      const L2 = [L[0], L[1] + d], R2 = [R[0], R[1] + d], B = [cx, C[1] + d];
      c.poly([T, R, C, L], 'w', true);                           // top face
      c.line(...L, ...L2); c.line(...R, ...R2); c.line(...C, ...B); // front verticals
      c.line(...L2, ...B); c.line(...R2, ...B);                  // bottom front edges
      // hidden back corner sits behind the front corner: grey edges up and out
      c.line(cx, C[1] + d - 2 * h + 0, cx, top + 2, 'g');        // hidden vertical (up to the top)
      c.line(cx, C[1] + d - 2 * h, L2[0] + 1, L2[1] - 1, 'g');   // hidden bottom-left
      c.line(cx, C[1] + d - 2 * h, R2[0] - 1, R2[1] - 1, 'g');   // hidden bottom-right
      c.fill(cx - 1, top - 1, 2, 2);                             // vertex marker
    },

    /* 3D Asset Packs: a set of three on one ground line, mirrored:
       sphere · cube · sphere, grouped by a bracket with a centre marker. */
    packs(c) {
      c.line(4, 37, 60, 37, 'g');                                // ground
      // centre cube (iso)
      const cx = 32, t = 18, w = 8, h = 4.5, d = 9;            // sits on the ground line
      const T = [cx, t], L = [cx - w, t + h], R = [cx + w, t + h], C = [cx, t + 2 * h];
      c.poly([T, R, C, L], 'w', true);
      c.line(...L, L[0], L[1] + d); c.line(...R, R[0], R[1] + d); c.line(...C, cx, C[1] + d);
      c.line(L[0], L[1] + d, cx, C[1] + d); c.line(R[0], R[1] + d, cx, C[1] + d);
      // spheres either side, with a grey equator
      for (const sx of [12, 52]) {
        c.circle(sx, 30, 6);
        c.ellipse(sx, 30, 6, 2, 'g', 0, Math.PI);
      }
      // bracket
      c.line(8, 9, 56, 9, 'g'); c.line(8, 9, 8, 13, 'g'); c.line(56, 9, 56, 13, 'g');
      c.fill(cx - 1, 8, 2, 2);
    },

    /* 3D Worlds: one-point perspective, mirrored on the vanishing point:
       white horizon and road edges, grey ground grid and centre line. */
    worlds(c) {
      const vx = 32, vy = 13;
      c.line(2, vy, 62, vy);                                     // horizon
      for (const o of [-62, -40, -22, 22, 40, 62]) c.line(vx, vy, vx + o, 43, 'g');   // grid rays
      for (const yy of [17, 22, 29, 39]) c.line(2, yy, 62, yy, 'g');                    // grid rows
      c.line(vx - 1, vy + 1, vx - 10, 43);                       // road edges
      c.line(vx + 1, vy + 1, vx + 10, 43);
      c.line(vx, vy + 3, vx, 43, 'g');                           // centre line
      c.fill(vx - 1, vy - 1, 2, 2);                              // vanishing point
    },

    /* Materials — a shaded sphere plus a column of swatches */
    materials(c) {
      const cx = 23, cy = 22, r = 13;
      c.circle(cx, cy, r);
      // hatch shading on the shadow side, grey dots inside the sphere
      for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) {
        const dx = x - cx, dy = y - cy;
        const d2 = dx * dx + dy * dy;
        // shadow crescent: even grey dot screen, denser toward the lower right
        if (d2 < (r - 1.5) * (r - 1.5) && dx + dy > r * 0.35 && x % 2 === 0 && y % 2 === 0) c.put(x, y, 'g');
        if (d2 < (r - 1.5) * (r - 1.5) && dx + dy > r * 0.95 && (x + y) % 2 === 1 && x % 2 === 1) c.put(x, y, 'g');
      }
      c.circle(cx, cy, r - 4, 'w', Math.PI * 1.12, Math.PI * 1.38);  // highlight
      c.fill(46, 9, 7, 7);                                        // swatches
      c.rect(46, 19, 7, 7);
      c.rect(46, 29, 7, 7, 'g');
      c.line(40, 12, 44, 12, 'g'); c.line(40, 22, 44, 22, 'g'); c.line(40, 32, 44, 32, 'g');
    },

    /* Image, Audio, Video — a waveform with a playhead and a frame strip */
    media(c) {
      c.line(4, 22, 60, 22, 'g');                                 // timeline
      const hs = [2, 4, 7, 5, 10, 13, 9, 6, 11, 14, 8, 5, 9, 6, 3, 5, 2];
      hs.forEach((h, i) => { const x = 8 + i * 3; c.line(x, 22 - h / 1.4, x, 22 + h / 1.4); });
      c.line(38, 6, 38, 38);                                      // playhead
      c.fill(37, 4, 2, 2);
      // frame strip
      [6, 18, 30, 42].forEach((x) => c.rect(x, 33 + 2, 9, 6, x === 30 ? 'w' : 'g'));
    },
  };

  function render(el) {
    const draw = ICONS[el.dataset.dotIcon];
    if (!draw) return;
    const c = canvas();
    draw(c);
    let rects = '';
    c.cells.forEach((tone, k) => {
      const [x, y] = k.split(',').map(Number);
      const s = tone === 'w' ? DOT_W : DOT_G;
      const o = (1 - s) / 2;
      rects += `<rect x="${(x + o).toFixed(2)}" y="${(y + o).toFixed(2)}" width="${s}" height="${s}" class="${tone === 'w' ? 'dw' : 'dg'}"/>`;
    });
    el.innerHTML = `<svg class="dot-icon" viewBox="0 0 ${W} ${H}" role="img" aria-hidden="true">${rects}</svg>`;
  }

  const boot = () => document.querySelectorAll('[data-dot-icon]').forEach(render);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
  window.MintDotIcons = { ICONS, render };
})();
